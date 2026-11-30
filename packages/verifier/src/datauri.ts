/**
 * Browser-safe sources (no Node, no database): payloads behind the TAR's on-chain dataUri. Used by the CLI and by
 * the public browser verifier (apps/web-verifier), so both run the same verification code.
 */
import type { PayloadSource, ProfileSource } from "./types";

/** What the dataUri sources need from a TAR reader (createTarReader satisfies it). */
export interface DataUriReader {
  totalVersions(): Promise<number>;
  getChecksum(version: number): Promise<string>;
  dataUri(version: number): Promise<string>;
}

/**
 * Follows the on-chain pointer: dataUri() -> one JSON document with every version's payload (the public mirror on
 * testnet, the log server locally). The host is untrusted; the verifier re-hashes every payload against the chain.
 *
 * A version anchored seconds ago may not be on the host yet (the mirror is uploaded right after the anchor and public
 * objects are cached for a few seconds), so a missing version triggers a few cache-busting re-fetches before it is
 * reported missing. A payload that is still absent after that is a real `payload_missing`.
 */
export function dataUriPayloadSource(reader: Pick<DataUriReader, "dataUri">, opts: { retryDelaysMs?: number[] } = {}): PayloadSource {
  const retryDelaysMs = opts.retryDelaysMs ?? [2_000, 5_000, 10_000];
  let cache: Map<number, unknown> | null = null;
  let retriesLeft = [...retryDelaysMs];
  let uri = "dataUri";
  const load = async (bust: boolean) => {
    const map = new Map<number, unknown>();
    try {
      const url = bust ? `${uri}${uri.includes("?") ? "&" : "?"}t=${Date.now()}` : uri;
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000), ...(bust ? { cache: "no-store" as const } : {}) });
      if (res.ok) {
        const body = (await res.json()) as { versions?: { version: number; payload: unknown }[] };
        for (const v of body.versions ?? []) map.set(v.version, v.payload);
      }
    } catch {
      // unreachable payload host = missing payloads, reported by the verifier
    }
    return map;
  };
  return {
    get name() {
      return uri;
    },
    async getPayload(version) {
      if (!cache) {
        uri = await reader.dataUri(0);
        cache = await load(false);
      }
      while (!cache.has(version) && retriesLeft.length > 0) {
        await new Promise((r) => setTimeout(r, retriesLeft.shift()));
        const fresh = await load(true);
        if (fresh.size >= cache.size) cache = fresh;
      }
      return cache.get(version) ?? null;
    },
  };
}

/** The TAR profile + root schema behind their own on-chain dataUri (all public on testnet). */
export function dataUriProfileSource(reader: (tarId: string) => DataUriReader): ProfileSource {
  const readers = new Map<string, DataUriReader>();
  const chain = (tarId: string): DataUriReader => {
    let r = readers.get(tarId);
    if (!r) readers.set(tarId, (r = reader(tarId)));
    return r;
  };
  return {
    name: "profile dataUri",
    chain,
    getPayload: (tarId, version) => dataUriPayloadSource(chain(tarId), { retryDelaysMs: [] }).getPayload(version),
  };
}

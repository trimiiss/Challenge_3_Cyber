import type { ChainSource } from "./types";

/**
 * Same ChainSource, but the first totalVersions() call starts reading every checksum in parallel (bounded), so the
 * verifier's in-order walk does not pay one RPC round trip per TAR version. Values are exactly what the chain
 * returns; only the timing changes. `onProgress` reports (done, total).
 */
export function prefetchingChain(chain: ChainSource, opts: { concurrency?: number; onProgress?: (done: number, total: number) => void } = {}): ChainSource {
  const concurrency = opts.concurrency ?? 8;
  const cache = new Map<number, Promise<string>>();
  let total: Promise<number> | null = null;
  return {
    tarId: chain.tarId,
    chainId: chain.chainId,
    totalVersions() {
      total ??= chain.totalVersions().then((n) => {
        let next = 0;
        let done = 0;
        const worker = async () => {
          while (next < n) {
            const v = next++;
            if (!cache.has(v)) cache.set(v, chain.getChecksum(v));
            await cache.get(v)!.catch(() => undefined);
            opts.onProgress?.(++done, n);
          }
        };
        void Promise.all(Array.from({ length: Math.min(concurrency, n) }, worker));
        return n;
      });
      return total;
    },
    getChecksum(v) {
      if (!cache.has(v)) cache.set(v, chain.getChecksum(v));
      return cache.get(v)!;
    },
  };
}

/** Maps with at most `limit` promises in flight, results in input order. */
export async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  }));
  return out;
}

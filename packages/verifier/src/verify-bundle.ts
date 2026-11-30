import { fromHex, inclusionProofSteps, toHex } from "@vula/merkle";
import { PROOF_BUNDLE_TYPE, eventLeafHash, parseEvent, parseProofBundle, type ProofBundle, type VulaEvent } from "@vula/core";
import { verifyCheckpoints } from "./verify-log";
import type { ChainSource, Finding, PayloadSource, ProfileSource } from "./types";
import type { ProofStep, VerifyEventReport } from "./verify-event";

export type BundleStatus = "included" | "not_included" | "invalid_bundle" | "anchor_not_authentic" | "bundle_mismatch";

export interface BundleReport {
  ok: boolean;
  status: BundleStatus;
  message: string;
  tarId: string | null;
  chainId: number | null;
  /** TAR versions 0..tarVersion that passed every verify-log part-A check (checksum, signature, links, consistency). */
  checkpointsVerified: number;
  anchor: { version: number; treeSize: number; rootHash: string; issuedAt: string; onchainChecksum: string } | null;
  leafIndex: number | null;
  event: VulaEvent | null;
  leafHash: string | null;
  steps: ProofStep[];
  computedRoot: string | null;
  findings: Finding[];
}

export interface VerifyBundleOptions {
  /** Must read the TAR the bundle names (the caller builds it from bundle.tarId). */
  chain: ChainSource;
  payloads: PayloadSource;
  profile?: ProfileSource;
  trustedPublicKey?: string;
}

/**
 * Verifies a portable Vula proof (an event + its inclusion proof) with nothing but the chain:
 *   1. walks TAR versions 0..tarVersion from the chain exactly like verify-log part A (payload checksum, profile,
 *      Ed25519 signature, seq, prev link, RFC 6962 consistency), so the anchored root is authentic
 *   2. the bundle's treeSize/rootHash must equal that anchored checkpoint (a bundle cannot bring its own root)
 *   3. recomputes the leaf hash from the event CONTENT and hashes it up the proof path to the anchored root
 */
export async function verifyProofBundle(input: unknown, opts: VerifyBundleOptions): Promise<BundleReport> {
  const empty: BundleReport = {
    ok: false, status: "invalid_bundle", message: "", tarId: null, chainId: null, checkpointsVerified: 0, anchor: null,
    leafIndex: null, event: null, leafHash: null, steps: [], computedRoot: null, findings: [],
  };
  let b: ProofBundle;
  let event: VulaEvent;
  try {
    b = parseProofBundle(input);
  } catch (e) {
    return { ...empty, message: `not a ${PROOF_BUNDLE_TYPE} v1: ${firstIssue(e)}` };
  }
  try {
    event = parseEvent(b.event);
  } catch (e) {
    return { ...empty, tarId: b.tarId, leafIndex: b.leafIndex, message: `the bundle's event is not a valid Vula event: ${firstIssue(e)}` };
  }
  if (opts.chain.tarId.toLowerCase() !== b.tarId.toLowerCase()) {
    return { ...empty, tarId: b.tarId, message: `verifier reads ${opts.chain.tarId}, but the bundle is for ${b.tarId}` };
  }

  // Only versions 0..tarVersion matter: later ones cannot change an already anchored root.
  const upTo: ChainSource = {
    tarId: opts.chain.tarId,
    chainId: opts.chain.chainId,
    totalVersions: async () => Math.min(await opts.chain.totalVersions(), b.tarVersion + 1),
    getChecksum: (v) => opts.chain.getChecksum(v),
  };
  const { total, authentic, findings } = await verifyCheckpoints({ ...opts, chain: upTo });
  const base = {
    ...empty, tarId: b.tarId, chainId: opts.chain.chainId, checkpointsVerified: authentic.length, leafIndex: b.leafIndex,
    event, leafHash: toHex(eventLeafHash(event)), findings,
  };
  const cp = authentic.find((a) => a.version === b.tarVersion);
  if (!cp) {
    const why = total <= b.tarVersion
      ? `the TAR has only ${total} version(s) on-chain; version ${b.tarVersion} does not exist`
      : findings.find((f) => f.severity === "critical")?.message ?? `TAR version ${b.tarVersion} did not verify`;
    return { ...base, status: "anchor_not_authentic", message: `Cannot trust the anchor: ${why}` };
  }
  const anchor = {
    version: cp.version, treeSize: cp.payload.treeSize, rootHash: cp.payload.rootHash, issuedAt: cp.payload.issuedAt,
    onchainChecksum: (await opts.chain.getChecksum(cp.version)).toLowerCase(),
  };
  if (cp.payload.treeSize !== b.treeSize || cp.payload.rootHash !== b.rootHash) {
    return {
      ...base, anchor, status: "bundle_mismatch",
      message: `The bundle claims tree ${b.treeSize} / root ${b.rootHash.slice(0, 16)}…, but TAR version ${cp.version} anchored tree ${cp.payload.treeSize} / root ${cp.payload.rootHash.slice(0, 16)}…`,
    };
  }

  const leaf = eventLeafHash(event);
  const raw = inclusionProofSteps(leaf, b.leafIndex, cp.payload.treeSize, b.proof.map(fromHex));
  if (!raw) {
    return { ...base, anchor, status: "not_included", message: `The proof has the wrong shape for leaf ${b.leafIndex} in a tree of ${cp.payload.treeSize}` };
  }
  const steps = raw.map((s, i) => ({ level: i + 1, sibling: toHex(s.sibling), side: s.side, parent: toHex(s.parent) }));
  const computedRoot = steps.at(-1)?.parent ?? toHex(leaf);
  const ok = computedRoot === cp.payload.rootHash;
  return {
    ...base, anchor, steps, computedRoot, ok, status: ok ? "included" : "not_included",
    message: ok
      ? `Event ${event.action} ${event.target ?? ""} is leaf ${b.leafIndex} of the ${cp.payload.treeSize} events anchored as TAR version ${cp.version}`
      : `Hashing this event up its proof path gives ${computedRoot.slice(0, 16)}…, not the root anchored in TAR version ${cp.version} (${cp.payload.rootHash.slice(0, 16)}…): the event was changed`,
    findings: ok ? findings : [...findings, {
      code: "inclusion_failed", severity: "critical", layer: "log-vs-chain", version: cp.version, index: b.leafIndex,
      message: `Leaf ${b.leafIndex} does not prove into the root anchored in TAR version ${cp.version}`,
    }],
  };
}

/** The portable proof for a successful verify-event (null if the event is not included). */
export function proofBundleFromReport(r: Pick<VerifyEventReport, "ok" | "tarId" | "anchor" | "index" | "event" | "proof">): ProofBundle | null {
  if (!r.ok || !r.anchor || r.index === null || !r.event) return null;
  return {
    "@type": PROOF_BUNDLE_TYPE, v: 1, tarId: r.tarId, tarVersion: r.anchor.version, treeSize: r.anchor.treeSize,
    rootHash: r.anchor.rootHash, leafIndex: r.index, event: r.event, proof: r.proof, issuedAt: r.anchor.issuedAt,
  };
}

function firstIssue(e: unknown): string {
  const issues = (e as { issues?: { path: (string | number)[]; message: string }[] }).issues;
  if (issues?.[0]) return `${issues[0].path.join(".") || "(root)"}: ${issues[0].message}`;
  return (e as Error).message;
}

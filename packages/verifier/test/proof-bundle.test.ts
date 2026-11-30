import { describe, expect, it } from "vitest";
import { appAuditEvent, checkpointChecksum, signCheckpoint, type ProofBundle } from "@vula/core";
import { toHex } from "@vula/merkle";
import { proofBundleFromReport, verifyEvent, verifyProofBundle } from "../src/index";
import { LOG_TAR, buildWorld, sources, type World } from "./world";

/** The bundle the log would hand out for leaf `i` against TAR version `v`. */
function bundle(w: World, i: number, v = 2): ProofBundle {
  const cp = w.checkpoints[v]!;
  return {
    "@type": "VulaInclusionProof", v: 1, tarId: LOG_TAR, tarVersion: v, treeSize: cp.treeSize, rootHash: cp.rootHash,
    leafIndex: i, event: structuredClone(w.events[i]), proof: w.tree.inclusionProof(i, cp.treeSize).map(toHex), issuedAt: cp.issuedAt,
  };
}

const check = (w: World, b: unknown) => {
  const { chain, payloads } = sources(w);
  return verifyProofBundle(b, { chain, payloads });
};

describe("portable proof bundle (VulaInclusionProof): event + inclusion proof, checked against the chain only", () => {
  it("every leaf of every anchored version verifies", async () => {
    const w = buildWorld();
    for (const v of [0, 1, 2]) {
      for (let i = 0; i < w.checkpoints[v]!.treeSize; i++) {
        const r = await check(w, bundle(w, i, v));
        expect(r.status, `v${v} leaf ${i}`).toBe("included");
        expect(r.checkpointsVerified).toBe(v + 1); // only versions 0..v are walked
        expect(r.anchor?.onchainChecksum).toBe(w.chainChecksums[v]);
      }
    }
  });

  it("a bundle exported from verify-event round-trips", async () => {
    const w = buildWorld();
    const { chain, payloads, leaves } = sources(w);
    const ev = await verifyEvent({ chain, payloads, leaves, selector: { index: 5 } });
    const b = proofBundleFromReport(ev)!;
    expect(b).toMatchObject({ tarVersion: 2, leafIndex: 5 });
    expect((await check(w, JSON.parse(JSON.stringify(b)))).ok).toBe(true);
    expect(proofBundleFromReport({ ...ev, ok: false })).toBeNull();
  });

  it("editing the event (grade 6 -> 10) breaks the proof", async () => {
    const w = buildWorld();
    const b = bundle(w, 0);
    b.event = appAuditEvent({ ...w.audit[0]!, new_row: { ...w.audit[0]!.new_row!, grade: 10 } }, 1, new Date(w.events[0]!.capturedAt));
    const r = await check(w, b);
    expect(r).toMatchObject({ ok: false, status: "not_included" });
    expect(r.computedRoot).not.toBe(w.checkpoints[2]!.rootHash);
    expect(r.findings.map((f) => f.code)).toContain("inclusion_failed");
  });

  it("a wrong index or a tampered proof node fails", async () => {
    const w = buildWorld();
    expect((await check(w, { ...bundle(w, 3), leafIndex: 4 })).ok).toBe(false);
    const b = bundle(w, 3);
    b.proof[0] = b.proof[0]!.replace(/^./, (c) => (c === "0" ? "1" : "0"));
    expect((await check(w, b)).status).toBe("not_included");
  });

  it("a bundle cannot bring its own root: forged rootHash/treeSize = bundle_mismatch", async () => {
    const w = buildWorld();
    const r = await check(w, { ...bundle(w, 1), rootHash: "ab".repeat(32) });
    expect(r.status).toBe("bundle_mismatch");
    expect((await check(w, { ...bundle(w, 1), treeSize: 12 })).status).toBe("bundle_mismatch");
  });

  it("the anchor must be authentic on-chain: tampered payload store or unknown version fail", async () => {
    const w = buildWorld();
    (w.payloadStore[1] as { issuedAt: string }).issuedAt = "2030-01-01T00:00:00.000Z";
    const r = await check(w, bundle(w, 6, 2));
    expect(r.status).toBe("anchor_not_authentic");
    expect(r.checkpointsVerified).toBe(1);
    const w2 = buildWorld();
    expect((await check(w2, { ...bundle(w2, 0), tarVersion: 7 })).status).toBe("anchor_not_authentic");
  });

  it("a re-signed checkpoint with another key fails even if its checksum were on-chain", async () => {
    const w = buildWorld();
    const other = buildWorld();
    const forged = signCheckpoint({ ...w.checkpoints[2]!, signature: undefined } as never, other.signer);
    w.payloadStore[2] = forged;
    w.chainChecksums[2] = `0x${checkpointChecksum(forged)}`;
    expect((await check(w, bundle(w, 2))).status).toBe("anchor_not_authentic");
  });

  it("malformed input = invalid_bundle, and a bundle for another TAR is refused", async () => {
    const w = buildWorld();
    expect((await check(w, { hello: 1 })).status).toBe("invalid_bundle");
    expect((await check(w, { ...bundle(w, 0), leafIndex: 99 })).status).toBe("invalid_bundle");
    expect((await check(w, { ...bundle(w, 0), event: { v: 1 } })).status).toBe("invalid_bundle");
    expect((await check(w, { ...bundle(w, 0), tarId: "urn:tar:eip155.31337:" + "1".repeat(40) })).status).toBe("invalid_bundle");
  });
});

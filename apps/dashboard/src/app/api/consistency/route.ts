import { createTarReader } from "@vula/compellio";
import { eventLeafHash, jcsSha256, parseCheckpoint, parseEvent } from "@vula/core";
import { MerkleTree, consistencyProofTrace, fromHex, toHex, type Hash } from "@vula/merkle";
import { auditorDb, resolveTarId } from "@vula/verifier/run";
import { dataUriPayloadSource, dbLeafSource } from "@vula/verifier/sources";
import { requireAuditor } from "@/lib/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * RFC 9162 §2.1.4 consistency proof between two anchored checkpoints: is TAR version `to` an append-only extension
 * of TAR version `from`? Both roots come from payloads re-hashed against the on-chain checksums. For consecutive
 * versions the proof is the one anchored inside the newer payload; otherwise it is computed from the stored leaves
 * (untrusted: it only passes if it reproduces BOTH anchored roots).
 */
export async function GET(req: Request) {
  const user = await requireAuditor(req);
  if (user instanceof Response) return user;
  const q = new URL(req.url).searchParams;
  const from = Number(q.get("from"));
  const to = Number(q.get("to"));
  try {
    const sql = auditorDb();
    const { tarId } = await resolveTarId(sql);
    const reader = createTarReader({ rpcUrl: process.env.CHAIN_RPC_URL || "http://localhost:8545", tarId });
    const total = await reader.totalVersions();
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to <= from || to >= total) {
      return Response.json({ error: `need 0 ≤ from < to < ${total} (TAR versions on-chain)` }, { status: 400 });
    }
    const payloads = dataUriPayloadSource(reader);
    const side = async (v: number) => {
      const raw = await payloads.getPayload(v);
      if (!raw) throw new Error(`payload of TAR version ${v} not found at ${payloads.name}`);
      const onchainChecksum = (await reader.getChecksum(v)).toLowerCase();
      const p = parseCheckpoint(raw);
      return { p, onchainChecksum, checksumOk: `0x${jcsSha256(raw)}` === onchainChecksum };
    };
    const [a, b] = [await side(from), await side(to)];

    let proof: string[];
    let proofSource: string;
    if (to === from + 1) {
      proof = b.p.consistencyProof;
      proofSource = `anchored inside the TAR version ${to} payload (signed, its SHA-256 is on-chain)`;
    } else {
      const leaves = (await dbLeafSource(sql).getLeaves()).sort((x, y) => x.index - y.index);
      const hashes: Hash[] = [];
      for (const l of leaves) {
        if (l.index !== hashes.length || hashes.length >= b.p.treeSize) break;
        try {
          hashes.push(eventLeafHash(parseEvent(l.event)));
        } catch {
          hashes.push(l.leafHash);
        }
      }
      if (hashes.length < b.p.treeSize) {
        return Response.json({ error: `stored log has ${hashes.length} contiguous leaves, TAR version ${to} anchored ${b.p.treeSize}: cannot compute a proof (run verify-log)` }, { status: 409 });
      }
      proof = new MerkleTree(hashes).consistencyProof(a.p.treeSize, b.p.treeSize).map(toHex);
      proofSource = "computed now from Vula's stored leaves (untrusted: it must reproduce both anchored roots)";
    }

    const tr = consistencyProofTrace(a.p.treeSize, b.p.treeSize, fromHex(a.p.rootHash), fromHex(b.p.rootHash), proof.map(fromHex));
    const view = (v: number, s: typeof a) => ({
      version: v, treeSize: s.p.treeSize, rootHash: s.p.rootHash, issuedAt: s.p.issuedAt, onchainChecksum: s.onchainChecksum, checksumOk: s.checksumOk,
    });
    return Response.json({
      tarId,
      from: view(from, a),
      to: view(to, b),
      proofSource,
      ok: tr.ok && a.checksumOk && b.checksumOk,
      reason: !a.checksumOk || !b.checksumOk ? "a payload does not match its on-chain checksum" : tr.reason ?? null,
      seededWithOldRoot: tr.seededWithOldRoot,
      steps: tr.steps.map((s) => ({ hash: toHex(s.hash), role: s.role })),
      rebuiltOld: tr.rebuiltOld ? toHex(tr.rebuiltOld) : null,
      rebuiltNew: tr.rebuiltNew ? toHex(tr.rebuiltNew) : null,
    });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}

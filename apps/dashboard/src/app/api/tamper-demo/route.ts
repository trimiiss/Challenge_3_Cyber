import { anchoredGradeLeaf, findAttack, insiderDb, restoreLeaf } from "@vula/attacks";
import { createTarReader, explorerTxUrl } from "@vula/compellio";
import type { VulaEvent } from "@vula/core";
import { auditorDb, runVerifyLog } from "@vula/verifier/run";
import { reportFindings } from "@vula/verifier/sources";
import { isDemoMode, requireAuditor } from "@/lib/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The leaf as it was before the live tamper (kept in this server process for "Undo"). */
let original: { index: number; event: VulaEvent } | null = null;

/**
 * The demo's key moment: compare the root anchored ON-CHAIN with the root Vula's database reproduces NOW.
 *   GET                         verify, no change (baseline: both roots equal)
 *   POST {action: "tamper"}     insider edits one sealed grade row in vula.leaves (attack 4), then verify
 *   POST {action: "restore"}    put the row back as captured, then verify again
 * Demo mode only. Findings become alerts, which the dashboard receives over Supabase Realtime.
 */
export async function GET(req: Request) {
  const user = await requireAuditor(req);
  if (user instanceof Response) return user;
  if (!isDemoMode()) return Response.json({ error: "demo mode is off" }, { status: 403 });
  try {
    return Response.json(await compare(null, "verify"));
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}

export async function POST(req: Request) {
  const user = await requireAuditor(req);
  if (user instanceof Response) return user;
  if (!isDemoMode()) return Response.json({ error: "demo mode is off" }, { status: 403 });
  const { action } = (await req.json().catch(() => ({}))) as { action?: string };
  try {
    if (action === "tamper") {
      if (original) return Response.json({ error: `leaf ${original.index} is already tampered: undo first` }, { status: 409 });
      const sql = insiderDb();
      const before = await anchoredGradeLeaf(sql);
      const done = await findAttack("4").run(sql);
      original = before;
      const t0 = Date.now();
      return Response.json(await compare(done, "tamper", t0));
    }
    if (action === "restore") {
      if (!original) return Response.json({ error: "nothing to undo in this dashboard session (pnpm demo:reset restores everything)" }, { status: 409 });
      await restoreLeaf(insiderDb(), original);
      const done = `restored leaf ${original.index} exactly as captured`;
      original = null;
      return Response.json(await compare(done, "restore"));
    }
    return Response.json({ error: "action must be tamper | restore" }, { status: 400 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 409 });
  }
}

async function compare(done: string | null, action: "verify" | "tamper" | "restore", t0 = Date.now()) {
  const report = await runVerifyLog();
  const raised = action === "tamper" ? await reportFindings(auditorDb(), report.findings, "dashboard tamper demo") : 0;
  // The checkpoint to show: where the edited leaf was sealed (first broken), otherwise the newest one.
  const authentic = report.checkpoints.filter((c) => c.rootHash);
  const target = report.firstBroken ? report.checkpoints.find((c) => c.version === report.firstBroken!.version) : authentic.at(-1);
  if (!target || target.rootHash === undefined) {
    return { action, done, ok: report.ok, tamperActive: !!original, comparison: null, findings: report.findings.filter((f) => f.severity !== "info") };
  }
  const mismatch = report.findings.find((f) => f.code === "root_mismatch" && f.version === target.version);
  const truncated = report.findings.find((f) => f.code === "log_truncated" && f.version === target.version);
  const localRoot = mismatch ? String((mismatch.details as { recomputed: string }).recomputed) : truncated ? null : target.rootHash;
  const reader = createTarReader({ rpcUrl: process.env.CHAIN_RPC_URL || "http://localhost:8545", tarId: report.tarId });
  const onchainChecksum = await reader.getChecksum(target.version);
  const rows = await auditorDb()<{ tx_hash: string | null }[]>`
    select tx_hash from vula.checkpoints where tar_version = ${target.version} and status = 'anchored'`;
  const txHash = rows[0]?.tx_hash ?? null;
  const altered = report.findings.find((f) => f.code === "leaf_altered");
  return {
    action,
    done,
    ok: report.ok,
    tamperActive: !!original,
    verifiedInMs: Date.now() - t0,
    alertsRaised: raised,
    comparison: {
      tarId: report.tarId,
      chainId: report.chainId,
      version: target.version,
      treeSize: target.treeSize,
      issuedAt: target.issuedAt,
      onchainChecksum,
      anchoredRoot: target.rootHash,
      localRoot,
      match: localRoot === target.rootHash,
      txHash,
      explorer: txHash ? explorerTxUrl(report.chainId, txHash) : null,
      storedLeaves: report.storedLeaves,
    },
    leaf: altered ? { index: altered.index, changes: (altered.details as { changes?: unknown[] } | undefined)?.changes ?? [] } : original ? { index: original.index, changes: [] } : null,
    firstBroken: report.firstBroken,
    findings: report.findings.filter((f) => f.severity !== "info"),
  };
}

#!/usr/bin/env tsx
/**
 * vula: the auditor's CLI (CLAUDE.md §7.5).
 *   vula verify-log   chain vs log: every TAR version, signatures, consistency proofs, stored leaves vs anchored roots
 *                     (--chain-only: the anchored checkpoints alone, for outsiders: no database, no .env)
 *   vula reconcile    log vs source: captured events vs what Supabase holds today
 *   vula verify-event inclusion proof of one event against the latest anchored root, with the proof path
 *                     (--bundle: export it as a portable Vula proof for the browser verifier)
 *   vula watch        both, every N seconds; new findings become dashboard alerts
 *   vula keygen       new Ed25519 checkpoint signing key
 * Exit code ≠ 0 on any critical finding. --json for machine output.
 */
import { Command } from "commander";
import { generateSigningKey } from "@vula/core";
import { reportFindings } from "@vula/verifier/sources";
import type { ChainOnlyReport, Finding, ReconcileReport, VerifyEventReport, VerifyLogReport } from "@vula/verifier";
import { readFileSync, writeFileSync } from "node:fs";
import { proofBundleFromReport } from "@vula/verifier";
import {
  auditorDb,
  closeAuditorDb,
  parseEventSelector,
  runReconcile,
  runVerifyCti,
  runVerifyEvent,
  runVerifyLog,
  runVerifyLogChainOnly,
  type AuditOptions,
  type CtiOptions,
  type CtiReport,
} from "@vula/verifier/run";

const ICON = { critical: "❌", warning: "⚠️ ", info: "ℹ️ " } as const;

function printFindings(findings: Finding[]): void {
  if (findings.length === 0) return;
  console.log("\n  Findings");
  for (const f of findings) {
    console.log(`  ${ICON[f.severity]} [${f.code}] ${f.message}`);
    const changes = (f.details?.changes as { path: string; before: unknown; after: unknown }[] | undefined) ?? [];
    for (const c of changes.slice(0, 6)) console.log(`        ${c.path}: ${JSON.stringify(c.before)} → ${JSON.stringify(c.after)}`);
  }
}

function printVerifyLog(r: VerifyLogReport & { pinned: boolean; payloadSource: string }): void {
  console.log("\nVula verify-log  (trust anchor: the chain)");
  console.log(`  TAR       ${r.tarId}  (chain ${r.chainId}, ${r.totalVersions} versions)${r.pinned ? "" : "  ⚠️  id read from vula.config (untrusted): pin it with --tar / VULA_TAR_ID"}`);
  console.log(`  signer    ${r.signerPublicKey ?? "?"}`);
  if (r.profile) {
    console.log(`  profile   ${r.profile.tarId}  ${r.profile.ok ? "✅ VulaCheckpoint TAR profile" : "❌ not a valid VulaCheckpoint TAR profile"}`);
    if (r.profile.rootSchemaTarId) console.log(`            root asset schema ${r.profile.rootSchemaTarId}`);
  }
  console.log(`  payloads  ${r.payloadSource}`);
  console.log(`  leaves    ${r.storedLeaves} stored, ${r.anchoredTreeSize} anchored, ${r.unanchoredLeaves} pending\n`);
  for (const c of r.checkpoints) {
    const failed = c.checks.filter((x) => !x.ok).map((x) => x.name);
    console.log(`  ${c.ok ? "✅" : "❌"} v${c.version}  seq ${c.seq ?? "?"}  size ${String(c.treeSize ?? "?").padEnd(6)} root ${c.rootHash?.slice(0, 16) ?? "?"}…  ${failed.join("; ")}`);
  }
  printFindings(r.findings);
  console.log(
    r.ok
      ? `\nRESULT ✅ log verified against ${r.totalVersions} anchored checkpoints (${r.anchoredTreeSize} events)\n`
      : `\nRESULT ❌ first broken checkpoint: TAR version ${r.firstBroken?.version ?? "?"}: ${r.firstBroken?.reason ?? "see findings"}\n`,
  );
}

function printChainOnly(r: ChainOnlyReport & { payloadSource: string; rpcUrl: string }): void {
  console.log("\nVula verify-log --chain-only  (trust anchor: the chain; no database, no credentials)");
  console.log(`  TAR       ${r.tarId}  (chain ${r.chainId}, ${r.totalVersions} versions)`);
  console.log(`  rpc       ${r.rpcUrl}`);
  console.log(`  signer    ${r.signerPublicKey ?? "?"}`);
  if (r.profile) {
    console.log(`  profile   ${r.profile.tarId}  ${r.profile.ok ? "✅ VulaCheckpoint TAR profile" : "❌ not a valid VulaCheckpoint TAR profile"}`);
    if (r.profile.rootSchemaTarId) console.log(`            root asset schema ${r.profile.rootSchemaTarId}`);
  }
  console.log(`  payloads  ${r.payloadSource}\n`);
  for (const c of r.checkpoints) {
    const failed = c.checks.filter((x) => !x.ok).map((x) => x.name);
    console.log(`  ${c.ok ? "✅" : "❌"} v${c.version}  seq ${c.seq ?? "?"}  size ${String(c.treeSize ?? "?").padEnd(6)} root ${c.rootHash?.slice(0, 16) ?? "?"}…  ${failed.join("; ")}`);
  }
  printFindings(r.findings);
  console.log(
    r.ok
      ? `\nRESULT ✅ chain-only: ${r.verifiedVersions} checkpoints verified append-only (${r.anchoredTreeSize} events anchored); stored leaves not checked (needs auditor access)\n`
      : `\nRESULT ❌ chain-only: first broken checkpoint: TAR version ${r.firstBroken?.version ?? "?"}: ${r.firstBroken?.reason ?? "see findings"} (${r.verifiedVersions} of ${r.totalVersions} checkpoints verified; stored leaves not checked)\n`,
  );
}

function printReconcile(r: ReconcileReport): void {
  console.log("\nVula reconcile  (source system vs captured log)");
  console.log(`  captured ${r.capturedEvents} events, source has ${r.sourceRows} audit rows, ${r.pendingRows} not collected yet`);
  printFindings(r.findings);
  const n = r.findings.filter((f) => f.severity === "critical").length;
  console.log(r.ok ? "\nRESULT ✅ source matches the captured log\n" : `\nRESULT ❌ ${n} tampering finding(s) in the source system\n`);
}

function printVerifyEvent(r: VerifyEventReport & { pinned: boolean; anchorTx: { txHash: string; explorer: string | null } | null }): void {
  console.log("\nVula verify-event  (trust anchor: the chain)");
  console.log(`  TAR       ${r.tarId}  (chain ${r.chainId})${r.pinned ? "" : "  ⚠️  id read from vula.config (untrusted): pin it with --tar / VULA_TAR_ID"}`);
  if (r.event) {
    console.log(`  event     leaf ${r.index}: ${r.event.source}:${r.event.sourceId}  ${r.event.action} ${r.event.target ?? ""}  at ${r.event.occurredAt}  by ${r.event.actor ?? "?"}`);
    console.log(`  leaf hash ${r.leafHash}   = SHA-256(0x00 || JCS(event))`);
  }
  if (r.anchor) {
    console.log(`  anchored  TAR version ${r.anchor.version} (seq ${r.anchor.seq}), tree size ${r.anchor.treeSize}, root ${r.anchor.rootHash}`);
    if (r.anchorTx) console.log(`            tx ${r.anchorTx.explorer ?? r.anchorTx.txHash}`);
  }
  if (r.firstSealedIn) console.log(`  sealed    since TAR version ${r.firstSealedIn.version} (${r.firstSealedIn.issuedAt})`);
  if (r.steps.length) {
    console.log(`\n  Proof path (${r.steps.length} hashes, leaf -> root, RFC 9162 §2.1.3)`);
    console.log(`     leaf    ${r.leafHash}`);
    for (const s of r.steps) {
      const formula = s.side === "left" ? "H(0x01 ‖ sibling ‖ node)" : "H(0x01 ‖ node ‖ sibling)";
      console.log(`  ${String(s.level).padStart(2)}. sibling ${s.sibling}  (${s.side.padEnd(5)})  -> ${s.parent}  ${formula}`);
    }
    console.log(`     root    ${r.computedRoot}  ${r.ok ? "= anchored root ✅" : `≠ anchored ${r.anchor?.rootHash} ❌`}`);
  }
  for (const c of r.changes ?? []) console.log(`        ${c.path}: ${JSON.stringify(c.before)} → ${JSON.stringify(c.after)}`);
  console.log(r.ok ? `\nRESULT ✅ ${r.message}\n` : `\nRESULT ❌ [${r.status}] ${r.message}\n`);
}

function printVerifyCti(r: CtiReport): void {
  console.log(`\nVula verify-cti  (shared threat intel from ${r.server}, trust anchor: the chain)`);
  if (r.entries.length === 0) console.log("  nothing shared yet");
  const skipped = r.entries.filter((e) => e.skipped);
  for (const e of r.entries.filter((x) => !x.skipped)) {
    const o = e.object as { name?: string; x_vula_severity?: string; x_vula_log_id?: string } | null;
    console.log(`\n  ${e.ok ? "✅" : "❌"} ${e.objectId}`);
    if (o?.name) console.log(`     ${o.name}  [${o.x_vula_severity ?? "?"}] on log ${o.x_vula_log_id ?? "?"}`);
    console.log(`     TAR ${e.tarId} version ${e.version ?? "-"}  (shared ${e.dateAdded})`);
    console.log(`     ${e.ok ? "" : `[${e.step}] `}${e.reason}`);
  }
  if (skipped.length) console.log(`\n  ⏭️  ${skipped.length} incident(s) registered on another chain than ${r.chainId}, not verifiable with this RPC (skipped)`);
  const checked = r.entries.length - skipped.length;
  const bad = r.entries.filter((e) => !e.ok && !e.skipped).length;
  if (r.ok) console.log(`\nRESULT ✅ ${checked} shared incident(s) verified on chain ${r.chainId}\n`);
  else if (checked === 0) console.log(`\nRESULT ❌ no shared incident on chain ${r.chainId} to verify\n`);
  else console.log(`\nRESULT ❌ ${bad} of ${checked} shared incident(s) failed\n`);
}

const program = new Command().name("vula").description("Vula auditor CLI: verify a tamper-evident log from the chain");

program
  .command("verify-log")
  .description("verify the log against the TAR anchored on-chain")
  .option("--tar <id>", "TAR id to audit (default: VULA_TAR_ID)")
  .option("--rpc <url>", "chain JSON-RPC URL (default: CHAIN_RPC_URL)")
  .option("--chain-only", "outsider mode: only --tar + --rpc; checks every anchored checkpoint, opens no database connection")
  .option("--payloads <source>", "where to fetch checkpoint payloads: datauri (on-chain pointer) | db", "datauri")
  .option("--pubkey <base64>", "pin the expected checkpoint signing key")
  .option("--no-batches", "do not download batches to pinpoint altered leaves")
  .option("--json", "machine-readable output")
  .option("--report", "write findings to vula.alerts (dashboard)")
  .action(async (o: AuditOptions & { json?: boolean; report?: boolean; chainOnly?: boolean }) => {
    if (o.chainOnly) {
      if (o.report) throw new Error("--report writes to the database; it cannot be combined with --chain-only");
      if (o.payloads === "db") throw new Error("--payloads db reads the database; --chain-only always follows the on-chain dataUri");
      const r = await runVerifyLogChainOnly(o);
      if (o.json) console.log(JSON.stringify(r, null, 2));
      else printChainOnly(r);
      process.exitCode = r.ok ? 0 : 1;
      return;
    }
    const r = await runVerifyLog(o);
    if (o.report) await reportFindings(auditorDb(), r.findings, "vula verify-log");
    if (o.json) console.log(JSON.stringify(r, null, 2));
    else printVerifyLog(r);
    process.exitCode = r.ok ? 0 : 1;
  });

program
  .command("reconcile")
  .description("compare captured events with the source system (Supabase)")
  .option("--source <name>", "source system", "supabase")
  .option("--json", "machine-readable output")
  .option("--report", "write findings to vula.alerts (dashboard)")
  .action(async (o: { json?: boolean; report?: boolean }) => {
    const r = await runReconcile();
    if (o.report) await reportFindings(auditorDb(), r.findings, "vula reconcile");
    if (o.json) console.log(JSON.stringify(r, null, 2));
    else printReconcile(r);
    process.exitCode = r.ok ? 0 : 1;
  });

program
  .command("verify-event")
  .description("prove that one event is included in the log anchored on-chain (prints the proof path)")
  .option("--id <leafIndex|sourceId>", "leaf index (e.g. 37), or source id (e.g. app_audit:123, auth:<uuid>, #123)")
  .option("--event <file>", "a JSON file holding a copy of the event to prove (e.g. exported earlier)")
  .option("--tar <id>", "TAR id to audit (default: VULA_TAR_ID)")
  .option("--rpc <url>", "chain JSON-RPC URL (default: CHAIN_RPC_URL)")
  .option("--payloads <source>", "datauri | db", "datauri")
  .option("--pubkey <base64>", "pin the expected checkpoint signing key")
  .option("--json", "machine-readable output")
  .option("--bundle <file>", "write a portable Vula proof (event + inclusion proof) that anyone can check with only a chain RPC, e.g. in the browser verifier")
  .action(async (o: AuditOptions & { id?: string; event?: string; json?: boolean; bundle?: string }) => {
    if (!o.id && !o.event) throw new Error("pass --id <leafIndex|sourceId> or --event <file>");
    const selector = o.event ? { event: JSON.parse(readFileSync(o.event, "utf8")) as unknown } : parseEventSelector(o.id!);
    const r = await runVerifyEvent(selector, o);
    if (o.json) console.log(JSON.stringify(r, null, 2));
    else printVerifyEvent(r);
    if (o.bundle) {
      const b = proofBundleFromReport(r);
      if (b) {
        writeFileSync(o.bundle, `${JSON.stringify(b, null, 2)}\n`);
        if (!o.json) console.log(`Vula proof written to ${o.bundle} (verify it with only a chain RPC: browser verifier, tab "Verify one event")\n`);
      } else if (!o.json) console.log("No Vula proof written: the event is not included in an anchored checkpoint.\n");
    }
    process.exitCode = r.ok ? 0 : 1;
  });

program
  .command("verify-cti")
  .description("partner view: verify every tampering incident shared through Compellio's BCBCTI, from the chain")
  .option("--bcbcti <url>", "BCBCTI TAXII 2.1 server (default: BCBCTI_URL)")
  .option("--registry <url>", "untrusted host of the TAR payloads (default: BCBCTI_REGISTRY_URL)")
  .option("--rpc <url>", "chain JSON-RPC URL (default: CHAIN_RPC_URL)")
  .option("--json", "machine-readable output")
  .action(async (o: CtiOptions & { json?: boolean }) => {
    const r = await runVerifyCti(o);
    if (o.json) console.log(JSON.stringify(r, null, 2));
    else printVerifyCti(r);
    process.exitCode = r.ok ? 0 : 1;
  });

program
  .command("watch")
  .description("run verify-log + reconcile periodically and raise dashboard alerts on new findings")
  .option("--interval <seconds>", "seconds between runs", "60")
  .option("--tar <id>", "TAR id to audit")
  .action(async (o: { interval: string; tar?: string }) => {
    const every = Number(o.interval) * 1000;
    for (;;) {
      try {
        const [v, c] = [await runVerifyLog({ tar: o.tar }), await runReconcile()];
        const n = (await reportFindings(auditorDb(), v.findings, "vula watch")) + (await reportFindings(auditorDb(), c.findings, "vula watch"));
        console.log(`[watch] ${new Date().toISOString()} verify-log ${v.ok ? "✅" : "❌"} reconcile ${c.ok ? "✅" : "❌"}  ${n} new alert(s)`);
      } catch (e) {
        console.error(`[watch] ${(e as Error).message}`);
      }
      await new Promise((r) => setTimeout(r, every));
    }
  });

program
  .command("keygen")
  .description("generate an Ed25519 checkpoint signing key (put it in VULA_SIGNING_KEY)")
  .action(() => {
    const k = generateSigningKey();
    console.log(`VULA_SIGNING_KEY=${k.privateKey}\n# public key: ${k.publicKey}`);
  });

try {
  await program.parseAsync();
} catch (e) {
  console.error(`vula: ${(e as Error).message}`);
  process.exitCode = 2;
} finally {
  await closeAuditorDb();
}

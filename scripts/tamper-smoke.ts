/**
 * The live tamper demo end to end, against the running dashboard (demo mode):
 *   baseline (on-chain root = recomputed root) -> edit one sealed grade row -> roots differ + alert over Realtime
 *   -> undo -> roots equal again. Plus the consistency-proof API (consecutive and first -> latest).
 *   pnpm tamper:smoke
 */
import { createClient } from "@supabase/supabase-js";
import { loadEnv } from "@vula/db";

loadEnv();
const BASE = process.env.DASHBOARD_URL || "http://localhost:3000";
const sb = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
const { data, error } = await sb.auth.signInWithPassword({ email: process.env.AUDITOR_EMAIL!, password: process.env.AUDITOR_PASSWORD! });
if (error || !data.session) throw new Error(`auditor sign-in failed: ${error?.message}`);
const h = { authorization: `Bearer ${data.session.access_token}`, "content-type": "application/json" };

let failures = 0;
const check = (name: string, ok: boolean, detail = "") => {
  console.log(`  ${ok ? "✅" : "❌"} ${name} ${detail}`);
  if (!ok) failures++;
};
interface Demo { ok: boolean; error?: string; tamperActive: boolean; leaf: { index: number; changes: { path: string; before: unknown; after: unknown }[] } | null;
  comparison: { version: number; anchoredRoot: string; localRoot: string | null; match: boolean; onchainChecksum: string } | null }
const demo = async (action?: "tamper" | "restore"): Promise<Demo> =>
  (await fetch(`${BASE}/api/tamper-demo`, action ? { method: "POST", headers: h, body: JSON.stringify({ action }) } : { headers: h })).json() as Promise<Demo>;

const alerts: { kind: string; at: number }[] = [];
let t0 = Date.now();
await new Promise<void>((resolve, reject) => {
  sb.channel("tamper-smoke")
    .on("postgres_changes", { event: "INSERT", schema: "vula", table: "alerts" }, (p) => alerts.push({ kind: (p.new as { kind: string }).kind, at: Date.now() - t0 }))
    .subscribe((s) => (s === "SUBSCRIBED" ? resolve() : s === "CHANNEL_ERROR" ? reject(new Error(s)) : undefined));
});

console.log("\nVula tamper demo smoke\n");
const base = await demo();
check("baseline: on-chain root = recomputed root", base.comparison?.match === true,
  `(TAR v${base.comparison?.version}, root ${base.comparison?.anchoredRoot.slice(0, 16)}…, on-chain checksum ${base.comparison?.onchainChecksum.slice(0, 14)}…)${base.error ?? ""}`);

t0 = Date.now();
const bad = await demo("tamper");
check("tamper: roots differ", bad.comparison?.match === false,
  `(anchored ${bad.comparison?.anchoredRoot.slice(0, 16)}… vs local ${bad.comparison?.localRoot?.slice(0, 16)}…)${bad.error ?? ""}`);
const change = bad.leaf?.changes.find((c) => c.path.endsWith("grade"));
check("tamper: the altered field is pinpointed", !!change, change ? `(leaf ${bad.leaf?.index} ${change.path}: ${String(change.before)} → ${String(change.after)})` : "");
for (let i = 0; i < 20 && !alerts.some((a) => a.kind === "root_mismatch"); i++) await new Promise((r) => setTimeout(r, 500));
const rt = alerts.find((a) => a.kind === "root_mismatch");
check("tamper: root_mismatch alert arrived over Realtime", !!rt, rt ? `(${(rt.at / 1000).toFixed(1)} s after the click)` : "");
check("second tamper is refused until undo", !!(await demo("tamper")).error);

const fixed = await demo("restore");
check("undo: roots equal again", fixed.comparison?.match === true && fixed.ok, fixed.error ?? "");

const cps = (await (await fetch(`${BASE}/api/checkpoints`, { headers: h })).json()) as { tar_version: number | null; status: string }[];
const latest = Math.max(...cps.filter((c) => c.status === "anchored").map((c) => c.tar_version ?? 0));
for (const [a, b] of [[latest - 1, latest], [0, latest]] as const) {
  const r = (await (await fetch(`${BASE}/api/consistency?from=${a}&to=${b}`, { headers: h })).json()) as { ok?: boolean; error?: string; steps?: unknown[]; proofSource?: string };
  check(`consistency v${a} → v${b}`, r.ok === true, `(${r.steps?.length ?? 0} proof nodes, ${r.proofSource?.split(" (")[0] ?? r.error})`);
}

console.log(failures === 0 ? "\nTamper smoke ✅\n" : `\nTamper smoke ❌ ${failures} failure(s)\n`);
process.exitCode = failures === 0 ? 0 : 1;
await sb.removeAllChannels();

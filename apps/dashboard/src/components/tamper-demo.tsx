"use client";
import { CheckCircle2, Circle, ExternalLink, Loader2, RotateCcw, ShieldCheck, Skull, XCircle } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { api, DEMO_MODE, supabase } from "@/lib/client";
import { cn, short } from "@/lib/utils";
import { useSession } from "./auth";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Mono } from "./ui";

interface Comparison {
  tarId: string; chainId: number; version: number; treeSize?: number; issuedAt?: string;
  onchainChecksum: string; anchoredRoot: string; localRoot: string | null; match: boolean;
  txHash: string | null; explorer: string | null; storedLeaves: number;
}
interface DemoResult {
  action: "verify" | "tamper" | "restore";
  done: string | null;
  ok: boolean;
  tamperActive: boolean;
  verifiedInMs?: number;
  comparison: Comparison | null;
  leaf: { index?: number; changes: { path: string; before: unknown; after: unknown }[] } | null;
  findings: { code: string; message: string; severity: string }[];
}

type StepState = "idle" | "run" | "ok" | "bad";

/**
 * The demo moment, on one card: an insider edits ONE sealed row, the verifier recomputes the Merkle root from
 * Vula's database and puts it next to the root anchored on-chain. Red the moment they differ; the alert arrives
 * over Supabase Realtime.
 */
export function TamperDemo() {
  const session = useSession();
  const [busy, setBusy] = useState<string | null>(null);
  const [r, setR] = useState<DemoResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [steps, setSteps] = useState<StepState[]>(["idle", "idle", "idle", "idle"]);
  const [alertMs, setAlertMs] = useState<number | null>(null);
  const clickedAt = useRef<number>(0);
  const waitingAlert = useRef(false);

  // Step 4: the alert row arriving over Realtime (not from the HTTP response).
  useEffect(() => {
    const sb = supabase();
    const ch = sb.channel("tamper-demo-alerts").on("postgres_changes", { event: "INSERT", schema: "vula", table: "alerts" }, (msg) => {
      const kind = (msg.new as { kind?: string }).kind;
      if (waitingAlert.current && (kind === "root_mismatch" || kind === "leaf_altered")) {
        waitingAlert.current = false;
        setAlertMs(Date.now() - clickedAt.current);
        setSteps((s) => [s[0]!, s[1]!, s[2]!, "ok"]);
      }
    });
    ch.subscribe();
    return () => void sb.removeChannel(ch);
  }, []);

  async function call(action: "verify" | "tamper" | "restore") {
    setBusy(action);
    setError(null);
    setAlertMs(null);
    clickedAt.current = Date.now();
    if (action === "tamper") {
      waitingAlert.current = true;
      setSteps(["run", "idle", "idle", "idle"]);
    } else setSteps(["idle", "run", "idle", "idle"]);
    try {
      const res = action === "verify"
        ? await api<DemoResult>(session, "/api/tamper-demo")
        : await api<DemoResult>(session, "/api/tamper-demo", { method: "POST", body: JSON.stringify({ action }) });
      setR(res);
      const match = res.comparison?.match ?? res.ok;
      setSteps((s) => [action === "tamper" ? "ok" : "idle", "ok", match ? "ok" : "bad", action === "tamper" ? (s[3] === "ok" ? "ok" : "run") : "idle"]);
    } catch (e) {
      waitingAlert.current = false;
      setError((e as Error).message);
      setSteps(["idle", "idle", "idle", "idle"]);
    }
    setBusy(null);
  }

  if (!DEMO_MODE) return null;
  const c = r?.comparison;
  const bad = c ? !c.match : r ? !r.ok : false;

  return (
    <Card className={cn("transition-colors", bad && "border-bad/70 shadow-bad/20")}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Skull className="h-4 w-4" /> Live tamper demo · on-chain root vs. Vula&apos;s database</CardTitle>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => call("verify")} disabled={!!busy}>
            {busy === "verify" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />} Verify now
          </Button>
          <Button variant="danger" onClick={() => call("tamper")} disabled={!!busy || r?.tamperActive}>
            {busy === "tamper" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Skull className="h-4 w-4" />} Edit one sealed grade row
          </Button>
          {r?.tamperActive && (
            <Button variant="ghost" onClick={() => call("restore")} disabled={!!busy}>
              {busy === "restore" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />} Undo
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <ol className="grid gap-2 text-sm md:grid-cols-4">
          <Step state={steps[0]!} n={1} text="Insider (postgres rights) edits one sealed row in vula.leaves and fixes its hash" />
          <Step state={steps[1]!} n={2} text="Verifier rebuilds the Merkle tree from the stored leaves" />
          <Step state={steps[2]!} n={3} text="Compares with the root anchored on-chain (TAR checksum)" />
          <Step state={steps[3]!} n={4} text={`Alert pushed over Supabase Realtime${alertMs !== null ? ` · ${(alertMs / 1000).toFixed(1)} s after the click` : ""}`} />
        </ol>

        {error && <p className="text-sm text-bad">{error}</p>}
        {!r && !error && <p className="text-sm text-muted">Click <b className="text-ink">Verify now</b> for the baseline (both roots equal), then <b className="text-bad">Edit one sealed grade row</b>.</p>}

        {c && (
          <div className="grid items-stretch gap-3 lg:grid-cols-[1fr_auto_1fr]">
            <RootPanel
              title={`On-chain · TAR version ${c.version}`}
              sub={`${c.treeSize?.toLocaleString() ?? "?"} events sealed ${c.issuedAt ? new Date(c.issuedAt).toLocaleTimeString() : ""}`}
              root={c.anchoredRoot}
              tone="anchor"
              foot={
                <>
                  <div>checksum on-chain <Mono>{short(c.onchainChecksum, 12, 8)}</Mono> = SHA-256(JCS(checkpoint))</div>
                  {c.explorer
                    ? <a href={c.explorer} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">anchoring tx <Mono>{short(c.txHash, 10, 6)}</Mono><ExternalLink className="h-3 w-3" /></a>
                    : <div>anchoring tx <Mono>{short(c.txHash, 10, 6)}</Mono></div>}
                </>
              }
            />
            <div className={cn("flex items-center justify-center text-5xl font-black", c.match ? "text-ok" : "text-bad")}>{c.match ? "=" : "≠"}</div>
            <RootPanel
              key={`${c.localRoot}-${r?.action}`}
              title="Recomputed now from Vula's database"
              sub={`${c.storedLeaves.toLocaleString()} stored leaves · leaves 0..${(c.treeSize ?? 1) - 1} re-hashed`}
              root={c.localRoot ?? "(leaves missing: log truncated)"}
              tone={c.match ? "ok" : "bad"}
              foot={<div>{c.match ? "✅ identical to the anchored root" : "❌ does NOT reproduce the anchored root: the log was tampered with"}</div>}
            />
          </div>
        )}

        {r && (r.done || r.leaf?.changes.length || !r.ok) && (
          <div className={cn("space-y-2 rounded-lg border p-3 text-sm", bad ? "border-bad/50 bg-bad/5" : "border-line bg-panel-2")}>
            {r.done && <div className="text-muted"><span className="font-semibold text-ink">{r.action === "tamper" ? "☠ insider:" : "↺"}</span> {r.done}</div>}
            {(r.leaf?.changes ?? []).slice(0, 3).map((ch, i) => (
              <div key={i} className="font-mono text-xs">leaf #{r.leaf?.index} {ch.path}: <span className="text-ok">{JSON.stringify(ch.before)}</span> → <span className="text-bad">{JSON.stringify(ch.after)}</span></div>
            ))}
            {!r.ok && (
              <div className="flex flex-wrap gap-1.5">
                {r.findings.filter((f) => f.severity === "critical").slice(0, 4).map((f, i) => <Badge key={i} tone="bad" title={f.message}>{f.code}</Badge>)}
                <span className="text-muted">verify-log ❌ in {((r.verifiedInMs ?? 0) / 1000).toFixed(1)} s</span>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Step({ state, n, text }: { state: StepState; n: number; text: string }) {
  const icon = state === "run" ? <Loader2 className="h-4 w-4 animate-spin text-brand" /> : state === "ok" ? <CheckCircle2 className="h-4 w-4 text-ok" /> : state === "bad" ? <XCircle className="h-4 w-4 text-bad" /> : <Circle className="h-4 w-4 text-muted" />;
  return (
    <li className={cn("flex gap-2 rounded-lg border px-3 py-2", state === "bad" ? "border-bad/60 bg-bad/10" : state === "ok" ? "border-ok/30" : "border-line")}>
      <span className="mt-0.5 shrink-0">{icon}</span>
      <span className={state === "idle" ? "text-muted" : ""}><b className="mr-1">{n}.</b>{text}</span>
    </li>
  );
}

function RootPanel({ title, sub, root, tone, foot }: { title: string; sub: string; root: string; tone: "anchor" | "ok" | "bad"; foot: ReactNode }) {
  return (
    <div className={cn(
      "flex flex-col gap-2 rounded-xl border-2 p-4",
      tone === "anchor" && "border-brand/60 bg-brand/5",
      tone === "ok" && "border-ok/60 bg-ok/5",
      tone === "bad" && "flash-in border-bad bg-bad/10",
    )}>
      <div className="text-xs font-semibold uppercase tracking-wider text-muted">{title}</div>
      <div className="text-xs text-muted">{sub}</div>
      <div className={cn("break-all font-mono text-lg font-semibold leading-snug", tone === "bad" ? "text-bad" : tone === "ok" ? "text-ok" : "text-ink")}>{root}</div>
      <div className="mt-auto space-y-1 text-xs text-muted">{foot}</div>
    </div>
  );
}

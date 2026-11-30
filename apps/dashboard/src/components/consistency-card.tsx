"use client";
import { GitCompareArrows, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { cn, short } from "@/lib/utils";
import { useSession } from "./auth";
import { Button, Card, CardContent, CardHeader, CardTitle, Mono } from "./ui";

interface Side { version: number; treeSize: number; rootHash: string; issuedAt: string; onchainChecksum: string; checksumOk: boolean }
interface Result {
  from: Side; to: Side; proofSource: string; ok: boolean; reason: string | null; seededWithOldRoot: boolean;
  steps: { hash: string; role: "seed" | "both" | "new" }[]; rebuiltOld: string | null; rebuiltNew: string | null;
}

/** "No history rewriting", shown: the RFC 6962 consistency proof between two anchored checkpoints. */
export function ConsistencyCard({ versions }: { versions: number[] }) {
  const session = useSession();
  const latest = versions.length ? Math.max(...versions) : null;
  const [from, setFrom] = useState<number | null>(null);
  const [to, setTo] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(a: number, b: number) {
    setFrom(a);
    setTo(b);
    setBusy(true);
    setError(null);
    try {
      setR(await api<Result>(session, `/api/consistency?from=${a}&to=${b}`));
    } catch (e) {
      setError((e as Error).message);
      setR(null);
    }
    setBusy(false);
  }

  useEffect(() => {
    if (latest !== null && latest > 0 && from === null) void run(latest - 1, latest);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latest]);

  if (latest === null || latest < 1) return null;
  const sorted = [...versions].sort((a, b) => a - b);
  const select = (value: number | null, set: (v: number) => void) => (
    <select value={value ?? ""} onChange={(e) => set(Number(e.target.value))} className="rounded-md border border-line bg-panel-2 px-2 py-1 font-mono text-sm">
      {sorted.map((v) => <option key={v} value={v}>v{v}</option>)}
    </select>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><GitCompareArrows className="h-4 w-4" /> Append-only proof between two anchored checkpoints · RFC 6962 consistency</CardTitle>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {select(from, setFrom)} <span className="text-muted">→</span> {select(to, setTo)}
          <Button variant="outline" disabled={busy || from === null || to === null || from >= to} onClick={() => run(from!, to!)}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Prove
          </Button>
          <Button variant="ghost" disabled={busy} onClick={() => run(latest - 1, latest)}>last two</Button>
          <Button variant="ghost" disabled={busy} onClick={() => run(0, latest)}>first → latest</Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {error && <p className="text-bad">{error}</p>}
        {r && (
          <>
            <p className="text-muted">
              Proves that the {r.to.treeSize.toLocaleString()} events anchored in <b className="text-ink">v{r.to.version}</b> contain, unchanged and in the same order,
              the {r.from.treeSize.toLocaleString()} events anchored in <b className="text-ink">v{r.from.version}</b>. Proof: {r.proofSource}.
            </p>
            <div className="grid gap-3 lg:grid-cols-[1fr_1.3fr_1fr]">
              <RootCol title={`Old · v${r.from.version} · ${r.from.treeSize} events`} side={r.from} rebuilt={r.rebuiltOld} />
              <div className="space-y-1.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">Proof nodes · {r.steps.length}{r.seededWithOldRoot ? " (old root is the start)" : ""}</div>
                {r.steps.map((s, i) => (
                  <div key={i} className="flex items-center gap-2 rounded-md border border-line px-2 py-1">
                    <span className={cn("w-24 shrink-0 text-[11px] font-bold uppercase", s.role === "seed" ? "text-brand" : s.role === "both" ? "text-ok" : "text-warn")}>
                      {s.role === "seed" ? "start" : s.role === "both" ? "old + new" : "new only"}
                    </span>
                    <Mono className="text-xs">{short(s.hash, 14, 8)}</Mono>
                  </div>
                ))}
                <div className="text-xs text-muted">old + new = shared history, hashed into both roots · new only = appended events</div>
              </div>
              <RootCol title={`New · v${r.to.version} · ${r.to.treeSize} events`} side={r.to} rebuilt={r.rebuiltNew} />
            </div>
            <div className={cn("rounded-lg px-4 py-2.5 font-semibold", r.ok ? "bg-ok/10 text-ok" : "bg-bad/10 text-bad")}>
              {r.ok ? `✅ v${r.to.version} is an append-only extension of v${r.from.version}: no event was rewritten, dropped or reordered` : `❌ Inconsistent: ${r.reason}`}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function RootCol({ title, side, rebuilt }: { title: string; side: Side; rebuilt: string | null }) {
  const match = rebuilt === side.rootHash;
  return (
    <div className="space-y-2">
      <div className="text-xs font-semibold uppercase tracking-wider text-muted">{title}</div>
      <div className="rounded-md border border-brand/50 bg-brand/5 px-3 py-2">
        <div className="text-[11px] uppercase tracking-wider text-muted">anchored root</div>
        <Mono className="text-xs">{short(side.rootHash, 18, 10)}</Mono>
        <div className={cn("mt-1 text-[11px]", side.checksumOk ? "text-muted" : "text-bad")}>
          on-chain checksum <Mono>{short(side.onchainChecksum, 10, 6)}</Mono> {side.checksumOk ? "✓" : "✗ payload mismatch"}
        </div>
      </div>
      <div className={cn("rounded-md border px-3 py-2", match ? "border-ok/60 bg-ok/5" : "border-bad bg-bad/10")}>
        <div className="text-[11px] uppercase tracking-wider text-muted">rebuilt from proof {match ? "✓" : "✗"}</div>
        <Mono className="text-xs">{short(rebuilt, 18, 10)}</Mono>
      </div>
    </div>
  );
}

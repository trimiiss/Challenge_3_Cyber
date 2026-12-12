"use client";
import { Activity, Anchor, Database, ExternalLink, HeartPulse, Link2, ShieldAlert, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { AlertsFeed } from "@/components/alerts-feed";
import { AttackPanel } from "@/components/attack-panel";
import { TamperDemo } from "@/components/tamper-demo";
import { useLive } from "@/components/live";
import { Badge, Card, CardContent, CardHeader, CardTitle, Mono } from "@/components/ui";
import { ago, cn, short } from "@/lib/utils";

interface Overview {
  counts: { leaves: number; audit: number; auth: number; heartbeats: number; last_captured: string | null };
  checkpoints: { total: number; anchored: number; pending: number };
  lastAnchored: { seq: number; tree_size: number; root: string; tar_version: number; tx_hash: string; anchored_at: string; explorer: string | null } | null;
  tar: { tarId: string; chainId: number; address: string; explorer: string | null; createdAt: string } | null;
  profile: { tarId: string; rootSchemaTarId: string; address: string; explorer: string | null } | null;
  alerts: { critical: number; warning: number };
  logServer: { treeSize: number; unanchoredLeaves: number; halted: string | null; pending: { seq: number; attempts: number; error: string } | null; heartbeat: { gapOpen: boolean; lastHeartbeatAt: string | null } } | null;
  chainRpc: string;
  registryMode: string;
  hosted: boolean;
}

const CHAINS: Record<number, string> = { 31337: "Hardhat (local)", 127823: "Etherlink Shadownet" };

export default function OverviewPage() {
  const { data, error } = useLive<Overview>("/api/overview", ["checkpoints", "alerts"], 10_000);
  if (error) return <p className="text-bad">{error}</p>;
  if (!data) return <p className="text-muted">Loading…</p>;
  const ls = data.logServer;
  const healthy = !!ls && !ls.halted && !ls.heartbeat.gapOpen && !ls.pending;

  const tampered = data.alerts.critical > 0;
  const viewer = data.hosted && !ls;

  return (
    <div className="space-y-6">
      <IntegrityBanner
        tampered={tampered}
        critical={data.alerts.critical}
        last={data.lastAnchored}
        chain={data.tar ? CHAINS[data.tar.chainId] ?? `EIP-155 ${data.tar.chainId}` : null}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={<Database className="h-5 w-5" />} label="Events sealed" value={data.counts.leaves.toLocaleString()}
          sub={`${data.counts.audit} audit · ${data.counts.auth} auth · ${data.counts.heartbeats} heartbeats`} />
        <Kpi icon={<Activity className="h-5 w-5" />} label="Merkle tree size" value={(ls?.treeSize ?? data.counts.leaves).toLocaleString()}
          sub={ls ? `${ls.unanchoredLeaves} waiting for next checkpoint` : viewer ? "leaves stored in the database" : "log server offline"} />
        <Kpi icon={<Anchor className="h-5 w-5" />} label="Last anchored checkpoint"
          value={data.lastAnchored ? `#${data.lastAnchored.seq}` : "—"}
          sub={data.lastAnchored ? `TAR v${data.lastAnchored.tar_version} · ${data.lastAnchored.tree_size} events · ${ago(data.lastAnchored.anchored_at)}` : "none yet"}
          link={data.lastAnchored?.explorer ?? undefined} />
        <Kpi icon={<HeartPulse className="h-5 w-5" />} label="Health"
          value={viewer ? "Hosted viewer" : healthy ? "Healthy" : ls?.heartbeat.gapOpen ? "Collector silent" : ls?.halted ? "Halted" : ls?.pending ? "Anchor retrying" : "Log server offline"}
          tone={viewer ? undefined : healthy ? "ok" : "bad"}
          sub={ls ? `heartbeat ${ago(ls.heartbeat.lastHeartbeatAt)} · ${data.alerts.critical} critical alerts (24 h)` : viewer ? `log server not running here · ${data.alerts.critical} critical alerts (24 h)` : "start the log server"} />
      </div>

      <TamperDemo />

      <div className="grid gap-6 xl:grid-cols-[1fr_440px]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Link2 className="h-4 w-4" /> Compellio TAR (trust anchor)</CardTitle>
              <Badge tone="info">Registry API: {data.registryMode}</Badge>
            </CardHeader>
            <CardContent className="grid gap-x-8 gap-y-3 text-sm md:grid-cols-2">
              <Field label="TAR id"><Mono>{data.tar?.tarId ?? "created at first checkpoint"}</Mono></Field>
              <Field label="Chain">{data.tar ? `${CHAINS[data.tar.chainId] ?? "EVM"} (EIP-155 ${data.tar.chainId})` : "—"}</Field>
              <Field label="TAR contract">
                {data.tar?.explorer ? <a className="inline-flex items-center gap-1 text-brand hover:underline" href={data.tar.explorer} target="_blank" rel="noreferrer"><Mono>{data.tar.address}</Mono><ExternalLink className="h-3 w-3" /></a> : <Mono>{data.tar?.address ?? "—"}</Mono>}
              </Field>
              <Field label="Versions anchored">{data.checkpoints.anchored} {data.checkpoints.pending > 0 && <Badge tone="warn">{data.checkpoints.pending} pending</Badge>}</Field>
              <Field label="Latest root"><Mono>{short(data.lastAnchored?.root, 24, 8)}</Mono></Field>
              <Field label="Latest tx">
                {data.lastAnchored?.explorer ? <a className="text-brand hover:underline" href={data.lastAnchored.explorer} target="_blank" rel="noreferrer"><Mono>{short(data.lastAnchored.tx_hash, 14, 8)}</Mono></a> : <Mono>{short(data.lastAnchored?.tx_hash, 14, 8)}</Mono>}
              </Field>
              <Field label="TAR profile (@context)">
                {data.profile?.explorer ? <a className="inline-flex items-center gap-1 text-brand hover:underline" href={data.profile.explorer} target="_blank" rel="noreferrer" title={data.profile.tarId}><Mono>VulaCheckpoint · {short(data.profile.address, 10, 6)}</Mono><ExternalLink className="h-3 w-3" /></a> : <Mono>{data.profile ? `VulaCheckpoint · ${short(data.profile.address, 10, 6)}` : "registered before the first checkpoint"}</Mono>}
              </Field>
              <Field label="Profile root schema"><Mono>{short(data.profile?.rootSchemaTarId, 24, 8)}</Mono></Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Two independent detection layers</CardTitle></CardHeader>
            <CardContent className="grid gap-4 text-sm md:grid-cols-2">
              <Layer n="1" title="Source vs log · vula reconcile" text="Events Vula captured that are now missing or changed in Supabase: evidence tampering in the source system." />
              <Layer n="2" title="Log vs chain · vula verify-log" text="Vula's own stored leaves no longer reproduce the roots anchored on-chain: the log itself was tampered with. The chain is the only trust anchor." />
            </CardContent>
          </Card>

          <AttackPanel />
        </div>
        <AlertsFeed />
      </div>
    </div>
  );
}

function Kpi({ icon, label, value, sub, tone, link }: { icon: ReactNode; label: string; value: string; sub: string; tone?: "ok" | "bad"; link?: string }) {
  return (
    <Card className="group relative">
      <div className={cn("absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent to-transparent", tone === "bad" ? "via-bad/70" : tone === "ok" ? "via-ok/70" : "via-brand/60")} />
      <CardContent className="py-5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-muted">{label}</span>
          <span className={cn("flex h-9 w-9 items-center justify-center rounded-xl ring-1 ring-inset", tone === "bad" ? "bg-bad/10 text-bad ring-bad/25" : tone === "ok" ? "bg-ok/10 text-ok ring-ok/25" : "bg-brand/10 text-brand ring-brand/20")}>{icon}</span>
        </div>
        <div className={cn("mt-2 text-3xl font-bold tracking-tight tabular-nums", tone === "ok" && "text-ok", tone === "bad" && "text-bad")}>{value}</div>
        <div className="mt-1.5 flex items-center gap-1 text-[13px] text-muted">
          <span className="truncate">{sub}</span>
          {link && <a href={link} target="_blank" rel="noreferrer" className="shrink-0 text-brand hover:brightness-125" title="Block explorer"><ExternalLink className="h-3.5 w-3.5" /></a>}
        </div>
      </CardContent>
    </Card>
  );
}

function IntegrityBanner({ tampered, critical, last, chain }: { tampered: boolean; critical: number; last: Overview["lastAnchored"]; chain: string | null }) {
  return (
    <div className={cn(
      "relative overflow-hidden rounded-2xl border p-6 md:p-7",
      tampered ? "border-bad/50 bg-linear-to-br from-bad/15 via-panel to-panel" : "border-ok/30 bg-linear-to-br from-ok/10 via-panel to-panel",
    )}>
      <div className={cn("absolute -top-24 -right-24 h-72 w-72 rounded-full blur-3xl", tampered ? "bg-bad/20" : "bg-brand/15")} />
      <div className="relative flex flex-wrap items-center gap-6">
        <span className={cn("flex h-16 w-16 items-center justify-center rounded-2xl ring-1 ring-inset", tampered ? "bg-bad/15 text-bad ring-bad/40" : "bg-ok/15 text-ok ring-ok/30")}>
          {tampered ? <ShieldAlert className="h-8 w-8" /> : <ShieldCheck className="h-8 w-8" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted">
            <span className={cn("pulse-dot", tampered ? "text-bad" : "text-ok")} /> Audit trail integrity
          </div>
          <div className={cn("mt-1 text-2xl font-bold tracking-tight md:text-3xl", tampered && "text-bad")}>
            {tampered ? `Tampering detected · ${critical} critical alert${critical === 1 ? "" : "s"} in 24 h` : "Sealed and anchored on-chain"}
          </div>
          <p className="mt-1 text-sm text-muted">
            {tampered
              ? "The verifier found records that no longer match what was anchored on-chain. See the alerts for the exact rows."
              : "Every captured event is in a Merkle tree whose signed root is a version of a Compellio TAR. Nobody, admins included, can change it unnoticed."}
          </p>
        </div>
        {last && (
          <div className="grid shrink-0 grid-cols-2 gap-x-8 gap-y-2 rounded-xl border border-line bg-bg/40 px-5 py-3 text-sm">
            <div><div className="text-xs text-muted">Latest TAR version</div><div className="font-semibold">v{last.tar_version}</div></div>
            <div><div className="text-xs text-muted">Anchored</div><div className="font-semibold">{ago(last.anchored_at)}</div></div>
            <div><div className="text-xs text-muted">Chain</div><div className="font-semibold">{chain ?? "—"}</div></div>
            <div><div className="text-xs text-muted">Root</div>
              {last.explorer
                ? <a href={last.explorer} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline"><Mono>{short(last.root, 8, 4)}</Mono><ExternalLink className="h-3 w-3" /></a>
                : <Mono>{short(last.root, 8, 4)}</Mono>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wider text-muted">{label}</div>
      <div className="mt-0.5 break-all">{children}</div>
    </div>
  );
}

function Layer({ n, title, text }: { n: string; title: string; text: string }) {
  return (
    <div className="rounded-xl border border-line bg-panel-2/70 p-4">
      <div className="flex items-center gap-2 font-semibold"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand/15 text-xs text-brand">{n}</span>{title}</div>
      <p className="mt-2 text-muted">{text}</p>
    </div>
  );
}

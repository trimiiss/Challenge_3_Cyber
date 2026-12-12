"use client";
import { Activity, Anchor, Bell, FlaskConical, LayoutDashboard, LogOut, ScanSearch, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { supabase } from "@/lib/client";
import { cn } from "@/lib/utils";
import { AuthGate, useSession } from "./auth";

const NAV = [
  { href: "/", label: "Overview", icon: LayoutDashboard, desc: "Integrity status of the audit log, anchored on-chain" },
  { href: "/events", label: "Live events", icon: Activity, desc: "Every captured event, sealed as a Merkle leaf" },
  { href: "/checkpoints", label: "Checkpoints", icon: Anchor, desc: "Signed checkpoints, one Compellio TAR version each" },
  { href: "/verify", label: "Verify", icon: ScanSearch, desc: "Prove a single event is in the anchored log" },
  { href: "/alerts", label: "Alerts", icon: Bell, desc: "Tampering detected by the verifier, in real time" },
  { href: "/attacks", label: "Attack lab", icon: FlaskConical, desc: "Run scripted insider attacks and watch them get caught" },
];

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const page = NAV.find((n) => n.href === path) ?? NAV[0]!;
  return (
    <AuthGate>
      <div className="flex min-h-screen">
        <Sidebar path={path} />
        <div className="min-w-0 flex-1">
          <TopBar title={page.label} desc={page.desc} />
          <main className="rise mx-auto max-w-[1440px] px-4 py-6 md:px-8">{children}</main>
        </div>
      </div>
    </AuthGate>
  );
}

function Logo({ compact }: { compact?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-3">
      <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-linear-to-br from-brand to-brand-2 shadow-lg shadow-brand/20">
        <ShieldCheck className="h-5 w-5 text-bg" strokeWidth={2.5} />
      </span>
      {!compact && (
        <span className="leading-tight">
          <span className="block text-lg font-bold tracking-tight">Vula</span>
          <span className="block text-[11px] font-medium uppercase tracking-[0.14em] text-muted">Audit seal</span>
        </span>
      )}
    </Link>
  );
}

function Sidebar({ path }: { path: string }) {
  const session = useSession();
  const email = session.user.email ?? "";
  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-panel/60 backdrop-blur-xl lg:flex">
      <div className="px-5 pt-6 pb-8"><Logo /></div>
      <nav className="flex-1 space-y-1 px-3">
        <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted/70">Monitor</div>
        {NAV.map((n) => {
          const active = path === n.href;
          return (
            <Link
              key={n.href}
              href={n.href}
              className={cn(
                "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted transition hover:bg-white/[0.04] hover:text-ink",
                active && "bg-linear-to-r from-brand/15 to-transparent text-ink",
              )}
            >
              {active && <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-r bg-brand" />}
              <n.icon className={cn("h-[18px] w-[18px]", active ? "text-brand" : "text-muted group-hover:text-ink")} />
              {n.label}
            </Link>
          );
        })}
      </nav>
      <div className="m-3 rounded-xl border border-line bg-panel-2/70 p-3">
        <div className="flex items-center gap-2 text-xs text-muted">
          <span className="pulse-dot text-ok" /> Trust anchor
        </div>
        <div className="mt-1 text-sm font-semibold">Etherlink · Compellio TAR</div>
        <div className="mt-0.5 text-xs text-muted">Roots verified straight from the chain</div>
      </div>
      <div className="flex items-center gap-3 border-t border-line px-4 py-4">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-2/20 text-sm font-bold text-brand-2">
          {email.slice(0, 1).toUpperCase() || "A"}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{email}</div>
          <div className="text-xs text-muted">{email === process.env.NEXT_PUBLIC_AUDITOR_EMAIL ? "Auditor" : "Signed in"}</div>
        </div>
        <button onClick={() => supabase().auth.signOut()} className="rounded-md p-1.5 text-muted hover:bg-white/5 hover:text-ink" title="Sign out">
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </aside>
  );
}

function TopBar({ title, desc }: { title: string; desc: string }) {
  const path = usePathname();
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-bg/75 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1440px] items-center gap-4 px-4 py-4 md:px-8">
        <div className="lg:hidden"><Logo compact /></div>
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight md:text-2xl">{title}</h1>
          <p className="hidden truncate text-sm text-muted md:block">{desc}</p>
        </div>
        <div className="ml-auto hidden items-center gap-2 rounded-full border border-line bg-panel/80 px-3 py-1.5 text-xs font-medium text-muted sm:flex">
          <span className="pulse-dot text-ok" /> Live · Supabase Realtime
        </div>
        <button onClick={() => supabase().auth.signOut()} className="rounded-md p-1.5 text-muted hover:bg-white/5 hover:text-ink lg:hidden" title="Sign out">
          <LogOut className="h-4 w-4" />
        </button>
      </div>
      {/* Mobile / tablet nav */}
      <nav className="flex gap-1 overflow-x-auto px-4 pb-3 lg:hidden">
        {NAV.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            className={cn("flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-muted", path === n.href && "bg-brand/15 text-ink")}
          >
            <n.icon className="h-4 w-4" /> {n.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

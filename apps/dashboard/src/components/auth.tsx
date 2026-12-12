"use client";
import type { Session } from "@supabase/supabase-js";
import { CheckCircle2, Eye, EyeOff, Lock, Mail, ShieldAlert, ShieldCheck } from "lucide-react";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/lib/client";
import { Button, Card, CardContent } from "./ui";
import { cn } from "@/lib/utils";

const SessionContext = createContext<Session | null>(null);
export const useSession = () => useContext(SessionContext)!;

/** Everything behind Supabase Auth: the API routes additionally require the auditor role. */
export function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (session === undefined) return <div className="p-10 text-muted">Loading…</div>;
  if (!session) return <Login />;
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}

function Login() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState(process.env.NEXT_PUBLIC_AUDITOR_EMAIL ?? "");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const up = mode === "up";

  function switchTo(next: "in" | "up") {
    setMode(next);
    setEmail(next === "up" ? "" : process.env.NEXT_PUBLIC_AUDITOR_EMAIL ?? "");
    setPassword("");
    setError(null);
    setNotice(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    if (up) {
      const { data, error } = await supabase().auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
      if (error) setError(error.message);
      else if (!data.session) setNotice("Account created. Open the confirmation link we emailed you, then sign in.");
    } else {
      const { error } = await supabase().auth.signInWithPassword({ email, password });
      if (error) setError(error.message);
    }
    setBusy(false);
  }

  const input = "w-full rounded-xl border border-line bg-panel-2/80 py-2.5 pr-11 pl-10 outline-none transition placeholder:text-muted/50 focus:border-brand focus:ring-4 focus:ring-brand/10";
  const icon = "pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted";
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.15fr_1fr]">
      {/* Hero */}
      <section className="relative hidden flex-col justify-between gap-10 overflow-hidden border-r border-line p-12 lg:flex">
        <div className="absolute -top-40 -left-40 h-130 w-130 rounded-full bg-brand/10 blur-3xl" />
        <div className="absolute right-0 -bottom-40 h-105 w-105 rounded-full bg-brand-2/10 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-linear-to-br from-brand to-brand-2 shadow-lg shadow-brand/20">
            <ShieldCheck className="h-5 w-5 text-bg" strokeWidth={2.5} />
          </span>
          <span className="text-xl font-bold tracking-tight">Vula</span>
        </div>
        <div className="relative max-w-xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-panel/70 px-3 py-1 text-xs font-medium text-muted">
            <span className="pulse-dot text-ok" /> Anchored on Etherlink via the Compellio Registry API
          </div>
          <h1 className="text-5xl leading-[1.05] font-bold tracking-tight">
            Audit logs that even <span className="text-gradient">admins can&apos;t rewrite.</span>
          </h1>
          <p className="mt-5 text-lg text-muted">
            The log&apos;s Merkle root is signed and sealed as a new version of a Compellio TAR. Edit or delete a record and the
            verifier proves it from the chain.
          </p>
          <Example />
          <ChainStrip />
        </div>
        <div className="relative text-xs text-muted">BlockJump Open Innovation 2026 · Challenge 03 · Cybersecurity</div>
      </section>

      {/* Form */}
      <section className="flex items-center justify-center px-6 py-16">
        <div className="rise w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <ShieldCheck className="h-9 w-9 text-brand" />
            <span className="text-2xl font-bold tracking-tight">Vula</span>
          </div>
          <h2 className="text-3xl font-bold tracking-tight">{up ? "Create your account" : "Welcome back"}</h2>
          <p className="mt-1.5 text-sm text-muted">{up ? "New accounts get read-only access to the sealed audit trail." : "Sign in to inspect the sealed audit trail."}</p>

          <div className="mt-6 grid grid-cols-2 gap-1 rounded-xl border border-line bg-panel/80 p-1 text-sm font-semibold">
            {(["in", "up"] as const).map((m) => (
              <button key={m} type="button" onClick={() => switchTo(m)} className={cn("rounded-lg py-2 text-muted transition hover:text-ink", mode === m && "bg-brand/15 text-ink ring-1 ring-brand/30 ring-inset")}>
                {m === "in" ? "Sign in" : "Sign up"}
              </button>
            ))}
          </div>

          <Card className="mt-4">
            <CardContent className="py-6">
              <form onSubmit={submit} className="space-y-4">
                <label className="block text-sm">
                  <span className="font-medium text-muted">Email</span>
                  <span className="relative mt-1.5 block">
                    <Mail className={icon} />
                    <input className={input} value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" placeholder="you@company.com" required />
                  </span>
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-muted">Password</span>
                  <span className="relative mt-1.5 block">
                    <Lock className={icon} />
                    <input className={input} value={password} onChange={(e) => setPassword(e.target.value)} type={show ? "text" : "password"} autoComplete={up ? "new-password" : "current-password"} minLength={up ? 8 : undefined} placeholder={up ? "At least 8 characters" : "••••••••"} required />
                    <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute top-1/2 right-3 -translate-y-1/2 text-muted hover:text-ink">
                      {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </span>
                </label>
                {error && <p className="rounded-lg border border-bad/30 bg-bad/10 px-3 py-2 text-sm text-bad">{error}</p>}
                {notice && <p className="rounded-lg border border-ok/30 bg-ok/10 px-3 py-2 text-sm text-ok">{notice}</p>}
                <Button className="w-full py-2.5" disabled={busy}>{busy ? "Please wait…" : up ? "Create account" : "Sign in"}</Button>
              </form>
            </CardContent>
          </Card>
          <p className="mt-4 text-center text-xs text-muted">
            {up ? "Running attacks needs the demo auditor account." : "Testing the project? The demo login is in the GitHub README."}
          </p>
        </div>
      </section>
    </div>
  );
}

/** Illustration (not live data): what a caught edit looks like. */
function Example() {
  return (
    <div className="glass mt-8 rounded-2xl border border-line p-4 text-sm">
      <div className="mb-3 text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">Example · an insider edits a grade</div>
      <div className="flex items-center gap-3">
        <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" />
        <span className="flex-1">Sealed on-chain</span>
        <span className="font-mono text-ok">grade 6</span>
      </div>
      <div className="mt-2 flex items-center gap-3 rounded-lg bg-bad/10 px-2 py-1.5 -mx-2">
        <ShieldAlert className="h-4 w-4 shrink-0 text-bad" />
        <span className="flex-1">Database now says · root mismatch</span>
        <span className="font-mono text-bad">grade 10</span>
      </div>
    </div>
  );
}

/** Illustration of the flow (no real data): events → Merkle root → signed checkpoint → TAR version on-chain. */
function ChainStrip() {
  const steps = [
    { k: "events", v: "captured" },
    { k: "Merkle root", v: "RFC 6962" },
    { k: "checkpoint", v: "Ed25519 signed" },
    { k: "TAR version", v: "on-chain" },
  ];
  return (
    <div className="mt-10 flex flex-wrap items-center gap-2">
      {steps.map((s, i) => (
        <div key={s.k} className="flex items-center gap-2">
          <div className="rounded-lg border border-brand/30 bg-brand/5 px-3 py-2 font-mono text-xs">
            <div className="text-brand">{s.k}</div>
            <div className="text-muted">{s.v}</div>
          </div>
          {i < steps.length - 1 && <div className="h-px w-5 bg-linear-to-r from-brand/60 to-brand-2/60" />}
        </div>
      ))}
    </div>
  );
}

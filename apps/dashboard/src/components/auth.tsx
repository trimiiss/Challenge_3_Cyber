"use client";
import type { Session } from "@supabase/supabase-js";
import { ShieldCheck } from "lucide-react";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/lib/client";
import { Button, Card, CardContent } from "./ui";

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
  const [email, setEmail] = useState(process.env.NEXT_PUBLIC_AUDITOR_EMAIL ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase().auth.signInWithPassword({ email, password });
    if (error) setError(error.message);
    setBusy(false);
  }

  const input = "mt-1.5 w-full rounded-xl border border-line bg-panel-2/80 px-3.5 py-2.5 outline-none transition placeholder:text-muted/50 focus:border-brand focus:ring-4 focus:ring-brand/10";
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      {/* Hero */}
      <section className="relative hidden flex-col justify-between overflow-hidden border-r border-line p-12 lg:flex">
        <div className="absolute -top-40 -left-40 h-[520px] w-[520px] rounded-full bg-brand/10 blur-3xl" />
        <div className="absolute -bottom-40 right-0 h-[420px] w-[420px] rounded-full bg-brand-2/10 blur-3xl" />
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
          <h1 className="text-5xl font-bold leading-[1.05] tracking-tight">
            Audit logs that even <span className="text-gradient">admins can&apos;t rewrite.</span>
          </h1>
          <p className="mt-5 text-lg text-muted">
            Every few minutes the log&apos;s Merkle root is signed and sealed as a new version of a Compellio TAR. Delete, edit, reorder or
            backdate a record, and the verifier proves it from the chain alone.
          </p>
          <div className="mt-10 grid grid-cols-3 gap-3">
            {[
              { k: "RFC 6962", v: "Merkle tree" },
              { k: "Ed25519", v: "Signed checkpoints" },
              { k: "On-chain", v: "Single trust anchor" },
            ].map((f) => (
              <div key={f.k} className="glass rounded-xl border border-line p-4">
                <div className="font-mono text-sm font-semibold text-brand">{f.k}</div>
                <div className="mt-1 text-sm text-muted">{f.v}</div>
              </div>
            ))}
          </div>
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
          <h2 className="text-2xl font-semibold tracking-tight">Auditor sign-in</h2>
          <p className="mt-1 text-sm text-muted">Read-only access to the sealed audit trail.</p>
          <Card className="mt-6">
            <CardContent className="py-6">
              <form onSubmit={submit} className="space-y-4">
                <label className="block text-sm">
                  <span className="font-medium text-muted">Email</span>
                  <input className={input} value={email} onChange={(e) => setEmail(e.target.value)} type="email" required />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-muted">Password</span>
                  <input className={input} value={password} onChange={(e) => setPassword(e.target.value)} type="password" placeholder="••••••••" required />
                </label>
                {error && <p className="rounded-lg border border-bad/30 bg-bad/10 px-3 py-2 text-sm text-bad">{error}</p>}
                <Button className="w-full py-2.5" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
              </form>
            </CardContent>
          </Card>
          <p className="mt-4 text-center text-xs text-muted">Secured by Supabase Auth · auditor role required</p>
        </div>
      </section>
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

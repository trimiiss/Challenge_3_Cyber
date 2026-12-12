// Server-side only (imported from route handlers).
import { createClient } from "@supabase/supabase-js";
import { auditorDb } from "@vula/verifier/run";

/**
 * Every API route requires a Supabase Auth session. Auditor / admin: everything. A self-registered account (no role
 * row) is a read-only viewer: GET routes and routes that pass `readOnly`, never attacks or anything that writes.
 * Other roles (professor, service) are refused.
 */
export async function requireAuditor(req: Request, { readOnly = req.method === "GET" } = {}): Promise<{ id: string; email: string } | Response> {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ error: "sign in required" }, { status: 401 });
  const sb = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data.user) return Response.json({ error: "invalid session" }, { status: 401 });
  const rows = await auditorDb()<{ role: string }[]>`select role from app.roles where user_id = ${data.user.id}`;
  const role = rows[0]?.role;
  const allowed = role ? ["auditor", "admin"].includes(role) : readOnly;
  if (!allowed) return Response.json({ error: role ? "auditor role required" : "read-only account: sign in as the demo auditor to run this" }, { status: 403 });
  return { id: data.user.id, email: data.user.email ?? "" };
}

export const isDemoMode = () => (process.env.VULA_DEMO_MODE ?? "1") === "1";

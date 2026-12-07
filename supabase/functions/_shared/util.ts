// Shared helpers for Tally's server functions.
// Each function checks the caller's sign-in itself (verify_jwt is off in config.toml),
// and talks to the database directly as the server, so it never needs a secret key in the app.
import postgres from "npm:postgres@3.4.9";

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(o: unknown, status = 200): Response {
  return new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

let _sql: ReturnType<typeof postgres> | null = null;
export function db() {
  if (!_sql) _sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2, idle_timeout: 20 });
  return _sql;
}

export type User = { id: string; email: string };

/* Ask the auth server who this access token belongs to. The app sends its publishable key as apikey. */
const SIGNUPS_CLOSED = "2026-12-07T06:00:00Z";
export async function userOf(req: Request): Promise<User | null> {
  const auth = req.headers.get("Authorization") || "";
  if (!/^Bearer\s+\S+/i.test(auth)) return null;
  const apikey = req.headers.get("apikey") || Deno.env.get("SUPABASE_ANON_KEY") || "";
  const r = await fetch(Deno.env.get("SUPABASE_URL") + "/auth/v1/user", { headers: { apikey, Authorization: auth } });
  if (!r.ok) return null;
  const u = await r.json();
  if (!u || !u.id) return null;
  /* Only accounts that existed when sign-ups closed can use the functions (the app no longer creates accounts).
     To let someone new in later, add their email to the TALLY_ALLOWED_EMAILS function secret (comma separated). */
  const allow = (Deno.env.get("TALLY_ALLOWED_EMAILS") || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  const listed = allow.includes(String(u.email || "").toLowerCase()), early = !!u.created_at && Date.parse(u.created_at) < Date.parse(SIGNUPS_CLOSED);
  if (!listed && !early) return null;
  return { id: u.id, email: u.email || "" };
}

/* yyyy-mm-dd in a time zone */
export function dayIn(tz: string, d: Date | number = Date.now()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(d));
  } catch {
    return new Date(d).toISOString().slice(0, 10);
  }
}
export function shortIn(tz: string, d: Date | number): string {
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric" }).format(new Date(d));
  } catch {
    return new Date(d).toISOString().slice(5, 10);
  }
}
export async function tzOf(uid: string): Promise<string> {
  const rows = await db()`select tz from public.docs where user_id = ${uid}`;
  return (rows[0] && rows[0].tz) || "America/New_York";
}

/* the hourly jobs send x-tally-tick: the key the database keeps in Vault (migration 20261207010000),
   or a TICK_KEY function secret if one is set */
let _tickKey: string | null = null;
export async function tickOk(req: Request): Promise<boolean> {
  const got = req.headers.get("x-tally-tick") || "";
  if (!got) return false;
  if (_tickKey == null) {
    _tickKey = Deno.env.get("TICK_KEY") || "";
    if (!_tickKey) {
      try { const r = await db()`select decrypted_secret as k from vault.decrypted_secrets where name = 'tally_tick_key'`; _tickKey = (r[0] && r[0].k) || ""; } catch { _tickKey = ""; }
    }
  }
  const want = _tickKey;
  if (!want || got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

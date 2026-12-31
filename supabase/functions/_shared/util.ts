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
  /* a query itself is capped by the postgres role's statement_timeout (migration 20261231200000) */
  if (!_sql) _sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2, idle_timeout: 20, connect_timeout: 10, max_lifetime: 600 });
  return _sql;
}

/* One line of JSON per event, so Supabase's log search can filter on it. Never put names, balances or tokens in it. */
export function log(level: "info" | "warn" | "error", event: string, more: Record<string, unknown> = {}) {
  const line = JSON.stringify({ level, event, at: new Date().toISOString(), ...more });
  if (level === "error") console.error(line); else if (level === "warn") console.warn(line); else console.log(line);
}
export const why = (e: unknown) => String((e as Error)?.message || e).replace(/https?:\/\/\S+/g, "(link)").slice(0, 200);

/* Every call to another company goes through here: it always ends. The limit covers the answer's body too. */
export class Slow extends Error {}
export async function fetchT(url: string, ms: number, init: RequestInit = {}): Promise<Response> {
  const who = (() => { try { return new URL(url).hostname; } catch { return "the server"; } })();
  try { return await fetch(url, { ...init, signal: AbortSignal.timeout(ms) }); }
  catch (e) {
    if ((e as Error)?.name === "TimeoutError") throw new Slow(who + " didn’t answer in " + Math.round(ms / 1000) + " seconds.");
    throw new Error("Couldn’t reach " + who + ".");
  }
}
export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/* 1st retry about base ms, then double each time, spread out by up to half so retries don't land together */
export const backoff = (n: number, base: number, cap: number) => Math.min(cap, base * 2 ** (n - 1)) * (0.75 + Math.random() * 0.5);

export type User = { id: string; email: string };

/* Ask the auth server who this access token belongs to. The app sends its publishable key as apikey. */
const SIGNUPS_CLOSED = "2026-12-07T06:00:00Z";
export async function userOf(req: Request): Promise<User | null> {
  const auth = req.headers.get("Authorization") || "";
  if (!/^Bearer\s+\S+/i.test(auth)) return null;
  const apikey = req.headers.get("apikey") || Deno.env.get("SUPABASE_ANON_KEY") || "";
  const r = await fetchT(Deno.env.get("SUPABASE_URL") + "/auth/v1/user", 8000, { headers: { apikey, Authorization: auth } });
  /* only a real "no" means signed out; a busy or broken sign-in server is a "try again" */
  if (r.status === 429 || r.status >= 500) { await r.body?.cancel(); throw new Error("Tally’s sign-in server is busy. Try again in a minute."); }
  if (!r.ok) { await r.body?.cancel(); return null; }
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
let _tickKey = "";
export async function tickOk(req: Request): Promise<boolean> {
  const got = req.headers.get("x-tally-tick") || "";
  if (!got) return false;
  /* kept only once it's really been read: a database hiccup here used to turn away every later run too */
  if (!_tickKey) _tickKey = Deno.env.get("TICK_KEY") || (await db()`select decrypted_secret as k from vault.decrypted_secrets where name = 'tally_tick_key'`)[0]?.k || "";
  const want = _tickKey;
  if (!want || got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

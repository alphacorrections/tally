// Pulling from SimpleFIN, shared by the bank function (when the app asks) and the push function
// (the server's own check every few hours, so it can say when the bank has new transactions).
// SimpleFIN asks apps to stay under 24 requests a day, so results are cached for 2 hours
// and a forced refresh is allowed at most every 15 minutes.
import { backoff, db, dayIn, fetchT, log, tzOf, why } from "./util.ts";

const HOUR = 3600_000;

// deno-lint-ignore no-explicit-any
export async function pull(uid: string, force: boolean, ms = 45_000): Promise<any> {
  const sql = db();
  const rows = await sql`select access_url, cache, cached_at, pulled_at, fails, retry_at from public.bank_links where user_id = ${uid}`;
  if (!rows.length) return { ok: true, connected: false };
  const row = rows[0], now = Date.now();
  const fresh = row.cache && row.cached_at && now - new Date(row.cached_at).getTime() < 2 * HOUR;
  const recent = row.pulled_at && now - new Date(row.pulled_at).getTime() < 15 * 60_000;
  if (fresh && (!force || recent)) return { ...row.cache, cached: true };

  /* SimpleFIN is slow or down: leave it alone until retry_at (5 minutes, then 10, 20… up to 2 hours) and keep
     showing the last numbers. Each failure counts, so opening the app over and over can't use up the daily limit. */
  const lastGood = (msg: string) => (row.cache ? { ...row.cache, cached: true, stale: true, warn: msg } : { ok: false, error: msg });
  const failed = async (msg: string) => {
    const n = (row.fails || 0) + 1, next = new Date(now + backoff(n, 5 * 60_000, 2 * HOUR));
    await sql`update public.bank_links set fails = ${n}, retry_at = ${next} where user_id = ${uid}`;
    log("warn", "simplefin_failed", { fails: n, retry_at: next.toISOString(), why: msg });
    return lastGood(msg + " Showing the last numbers it sent.");
  };
  if (row.retry_at && new Date(row.retry_at).getTime() > now) return lastGood("SimpleFIN isn’t answering right now. Tally will try again shortly.");

  const m = /^(https):\/\/([^:/@]+):([^@]+)@(.+)$/.exec(row.access_url);
  if (!m) return { ok: false, error: "Saved bank link looks wrong. Reconnect." };
  const base = m[1] + "://" + m[4].replace(/\/$/, "");
  const start = Math.floor((now - 45 * 24 * HOUR) / 1000);
  // deno-lint-ignore no-explicit-any
  let r: Response, j: any = null;
  const t0 = Date.now();
  try {
    r = await fetchT(base + "/accounts?version=2&start-date=" + start, ms, {
      headers: { Authorization: "Basic " + btoa(decodeURIComponent(m[2]) + ":" + decodeURIComponent(m[3])) },
    });
    if (r.ok) j = await r.json();
  } catch (e) { return await failed(e instanceof SyntaxError ? "SimpleFIN sent something Tally couldn’t read." : /TimeoutError|aborted/i.test(String(e)) ? "SimpleFIN is too slow right now." : why(e)); }
  log("info", "simplefin", { ms: Date.now() - t0, status: r.status });
  if (r.status === 402) return { ok: false, error: "SimpleFIN subscription needs payment." };
  if (r.status === 403) return { ok: false, error: "SimpleFIN turned this connection off. Reconnect with a new token." };
  if (r.status >= 300) return await failed("SimpleFIN said " + r.status + ".");
  // deno-lint-ignore no-explicit-any
  const arr = (x: unknown): any[] => (Array.isArray(x) ? x.filter((y) => y && typeof y === "object") : []);
  if (!j || !Array.isArray(j.accounts)) return await failed("SimpleFIN sent something Tally couldn’t read.");
  const tz = await tzOf(uid), conns: Record<string, string> = {};
  // deno-lint-ignore no-explicit-any
  arr(j.connections).forEach((c: any) => { conns[c.conn_id] = c.name || c.org_url || ""; });
  const day = (t: number) => (t ? dayIn(tz, t * 1000) : "");
  const out = {
    ok: true, connected: true, at: new Date().toISOString(),
    // deno-lint-ignore no-explicit-any
    errors: arr(j.errlist).map((e: any) => e.msg || e.code).concat(Array.isArray(j.errors) ? j.errors : []),
    // deno-lint-ignore no-explicit-any
    accounts: arr(j.accounts).filter((a: any) => a.id && isFinite(+a.balance)).map((a: any) => ({
      id: a.id, name: a.name, conn: conns[a.conn_id] || (a.org && a.org.name) || "",
      bal: +a.balance, avail: a["available-balance"] != null ? +a["available-balance"] : null, date: day(a["balance-date"]),
      // deno-lint-ignore no-explicit-any
      hold: arr(a.holdings).filter((h: any) => h.symbol).slice(0, 60).map((h: any) => ({ sym: String(h.symbol).slice(0, 12), name: String(h.description || "").slice(0, 40) })),
      // deno-lint-ignore no-explicit-any
      txns: arr(a.transactions).filter((t: any) => !t.pending && t.id && isFinite(+t.amount) && (+t.transacted_at || +t.posted))
        // SimpleFIN doesn't promise oldest-first: sort so the newest 120 are the ones kept
        .sort((p: any, q: any) => (+(p.transacted_at || p.posted) || 0) - (+(q.transacted_at || q.posted) || 0))
        .slice(-120).map((t: any) => ({
        id: t.id, date: day(t.transacted_at || t.posted), amt: +t.amount, desc: String(t.description || "").slice(0, 70),
      })),
    })),
  };
  await sql`update public.bank_links set cache = ${sql.json(out)}, cached_at = now(), pulled_at = now(), fails = 0, retry_at = null where user_id = ${uid}`;
  return out;
}


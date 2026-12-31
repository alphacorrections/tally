// Push notifications and the icon badge.
//
// How a notification gets to a phone:
//   1. This function puts a row in push_queue for the device, then sends it an empty Web Push "wake up".
//   2. The app's service worker wakes, asks this function for its queue ({action:"pull"}), and shows it.
// Sending an empty push needs only a signed token (VAPID), so there is no message encryption to get wrong,
// and nothing about your money travels through Apple's or Google's push servers.
//
// The signing key pair is made here the first time and kept in push_keys. No secret to set by hand.
// Called every hour by pg_cron ({"tick":true}) to send reminders at each person's chosen hour.
import { backoff, cors, dayIn, db, fetchT, json, log, Slow, tickOk, userOf, wait, why } from "../_shared/util.ts";
import { billEvents } from "../_shared/bills.ts";
import { cardPayAmt } from "../_shared/cards.ts";
import { pull } from "../_shared/simplefin.ts";
import { bankNews, newTxns } from "../_shared/banknews.ts";
import { lessonNote } from "../_shared/learn.ts";
import { planNote } from "../_shared/plans.ts";

const b64u = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const enc = (s: string) => new TextEncoder().encode(s);
const CONTACT = Deno.env.get("PUSH_CONTACT") || "https://alphacorrections.github.io/tally/";

let _keys: { pub: string; key: CryptoKey } | null = null;
async function keys() {
  if (_keys) return _keys;
  const sql = db();
  let rows = await sql`select pub, priv from public.push_keys where id = 1`;
  if (!rows.length) {
    const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const pub = b64u(await crypto.subtle.exportKey("raw", kp.publicKey)), priv = await crypto.subtle.exportKey("jwk", kp.privateKey);
    await sql`insert into public.push_keys (id, pub, priv) values (1, ${pub}, ${sql.json(priv as never)}) on conflict (id) do nothing`;
    rows = await sql`select pub, priv from public.push_keys where id = 1`;
  }
  const key = await crypto.subtle.importKey("jwk", rows[0].priv, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  _keys = { pub: rows[0].pub, key };
  return _keys;
}

/* Wake one device. true = delivered to the push service; false = that device is gone (row removed). */
async function wake(endpoint: string): Promise<boolean> {
  const k = await keys(), sql = db();
  let aud = "";
  try { aud = new URL(endpoint).origin; } catch { await sql`delete from public.push_subs where endpoint = ${endpoint}`; return false; }
  if (!/^https:\/\//.test(endpoint)) { await sql`delete from public.push_subs where endpoint = ${endpoint}`; return false; }
  const head = b64u(enc(JSON.stringify({ typ: "JWT", alg: "ES256" }))), claims = b64u(enc(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: CONTACT })));
  const sig = b64u(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k.key, enc(head + "." + claims)));
  let status = 0;
  for (let i = 1; i <= 3; i++) {
    try {
      const r = await fetchT(endpoint, 8000, { method: "POST", headers: { Authorization: "vapid t=" + head + "." + claims + "." + sig + ", k=" + k.pub, TTL: "86400", Urgency: "normal", "Content-Length": "0" } });
      status = r.status; await r.body?.cancel();
    } catch (e) {
      status = 0;
      if (e instanceof Slow) break; /* it may have gone through: a second wake would find nothing to show */
    }
    if ((status && status !== 429 && status < 500) || i === 3) break;
    await wait(backoff(i, 500, 4000));
  }
  if (status < 200 || status >= 300) log("warn", "push_not_accepted", { service: aud, status });
  if (status === 404 || status === 410) { await sql`delete from public.push_subs where endpoint = ${endpoint}`; return false; }
  if (status >= 200 && status < 300) { await sql`update public.push_subs set last_ok = now(), fails = 0 where endpoint = ${endpoint}`; return true; }
  await sql`update public.push_subs set fails = fails + 1 where endpoint = ${endpoint}`;
  await sql`delete from public.push_subs where endpoint = ${endpoint} and fails >= 12`;
  return false;
}

type Note = { title: string; body: string; tag: string; url: string; badge?: number | null };
/* Queue a note for every device a person has, then wake them. Returns how many devices were reached.
   With a key (for example "due:2026-11-21") it goes out once: the "sent" mark and the queued notes are saved in one
   statement, so a run that dies partway can neither lose the note nor send it twice. A note whose wake-up didn't
   go through keeps woke_at empty, and the next hourly run wakes that phone again (rewake). */
async function notify(uid: string, n: Note, key: string | null = null): Promise<{ first: boolean; ok: number }> {
  const sql = db();
  const rows = await sql`
    with mark as (insert into public.push_sent (user_id, key) select ${uid}::uuid, ${key}::text where ${key}::text is not null on conflict do nothing returning 1),
         go as (select 1 where ${key}::text is null or exists (select 1 from mark)),
         q as (insert into public.push_queue (endpoint, title, body, tag, url, badge)
               select s.endpoint, ${n.title.slice(0, 120)}, ${n.body.slice(0, 300)}, ${n.tag.slice(0, 60)}, ${n.url.slice(0, 200)}, ${n.badge ?? null}::int
                 from public.push_subs s, go where s.user_id = ${uid} returning id, endpoint)
    select (select count(*) from go)::int as first, (select coalesce(json_agg(json_build_object('id', id, 'ep', endpoint)), '[]') from q) as q`;
  if (!rows[0].first) return { first: false, ok: 0 };
  let ok = 0;
  await Promise.all(rows[0].q.map(async (x: { id: number; ep: string }) => {
    if (!(await wake(x.ep))) return;
    ok++; await sql`update public.push_queue set woke_at = now() where id = ${x.id}`;
  }));
  return { first: true, ok };
}
async function once(uid: string, key: string, n: Note): Promise<boolean> { return (await notify(uid, n, key)).first; }

/* Phones whose last wake-up didn't go through and that still have something waiting. */
async function rewake() {
  const sql = db();
  const eps = await sql`select distinct endpoint from public.push_queue where woke_at is null and fetched_at is null and created_at between now() - interval '12 hours' and now() - interval '3 minutes'`;
  await Promise.all(eps.map(async (x) => { if (await wake(x.endpoint)) await sql`update public.push_queue set woke_at = now() where endpoint = ${x.endpoint} and woke_at is null`; }));
  return eps.length;
}

/* "Your bank updated": SimpleFIN refreshes from banks about once a day, and the app only asks it when it's opened.
   So every 4 hours the server pulls on its own, compares with the last pull, and sends a note when there are new
   posted transactions: that's when the numbers in Tally are worth checking. Between 9 PM and 8 AM the note waits
   for the morning, and it's dropped if the app pulled in the meantime (you've already seen them). */
// deno-lint-ignore no-explicit-any
async function bankCheck(uid: string, hr: number): Promise<boolean> {
  const sql = db(), rows = await sql`select cache, pulled_at, checked_at, news from public.bank_links where user_id = ${uid}`;
  if (!rows.length) return false;
  const row = rows[0], awake = hr >= 8 && hr < 21;
  // deno-lint-ignore no-explicit-any
  let list: any[] = (row.news && Array.isArray(row.news.list)) ? row.news.list : [];
  if (list.length && row.pulled_at && row.checked_at && new Date(row.pulled_at).getTime() > new Date(row.checked_at).getTime() + 60_000) list = []; /* the app pulled since */
  /* claimed in one step, so two runs at once can't both ask SimpleFIN */
  const mine = await sql`update public.bank_links set checked_at = now() where user_id = ${uid} and (checked_at is null or checked_at < now() - interval '3 hours 55 minutes') returning 1`;
  if (mine.length) {
    try {
      const r = await pull(uid, true, 90_000); /* nobody is waiting on this one, and a slow bank can take over a minute */
      if (r && r.ok && !r.cached) { const seen = new Set(list.map((t) => t.acct + "|" + t.id)); newTxns(row.cache, r).forEach((t) => { if (!seen.has(t.acct + "|" + t.id)) list.push(t); }); }
    } catch (e) { log("error", "bank_check", { why: why(e) }); }
    await sql`update public.bank_links set checked_at = now() where user_id = ${uid}`;
  }
  const news = bankNews(list.slice(-60));
  if (!news || !awake) { await sql`update public.bank_links set news = ${list.length ? sql.json({ list: list.slice(-60) }) : null} where user_id = ${uid}`; return false; }
  await sql`update public.bank_links set news = null where user_id = ${uid}`;
  const key = "bank:" + list.map((t) => t.id).sort().join(",").slice(0, 180);
  return await once(uid, key, { title: news.title, body: news.body, tag: "bank", url: "#" });
}

// ---- what is due, worked out from a person's saved Tally data ----
const P = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const iso = (d: Date) => d.toISOString().slice(0, 10);
const clamp = (y: number, m: number, day: number) => { const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return new Date(Date.UTC(y, m, Math.min(day, last))); };
const fmt = (n: number) => "$" + Math.round(n).toLocaleString("en-US");
const dow = (d: Date) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long" }).format(d);
type Ev = { d: string; t: string; a: number | null; kind: "bill" | "card" | "stmt" };
// deno-lint-ignore no-explicit-any
export function events(s: any, from: string, days: number): Ev[] {
  const start = P(from), end = new Date(start.getTime() + days * 864e5), out: Ev[] = [];
  for (let k = 0; k <= 1; k++) {
    const base = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + k, 1)), y = base.getUTCFullYear(), mo = base.getUTCMonth();
    // deno-lint-ignore no-explicit-any
    (Array.isArray(s.cards) ? s.cards : []).forEach((c: any) => {
      if (!c || c.off) return;
      if (c.stmtDay) out.push({ d: iso(clamp(y, mo, +c.stmtDay)), t: c.name, a: null, kind: "stmt" });
      if (c.dueDay) {
        const dd = clamp(y, mo, +c.dueDay), st = ((s.statements || {})[iso(dd).slice(0, 7)] || {})[c.id];
        if (!(st && st.st === "paid")) out.push({ d: iso(dd), t: c.name + " payment", a: cardPayAmt(c, st), kind: "card" });
      }
    });
  }
  /* bills and one-time expenses, with start/end dates, amount changes and "this month only" amounts */
  billEvents(s, from, iso(end)).forEach((e) => out.push({ d: e.d, t: e.name, a: e.a, kind: "bill" }));
  const seen: Record<string, boolean> = {};
  return out.filter((e) => e.d >= from && e.d < iso(end) && !seen[e.d + e.kind + e.t] && (seen[e.d + e.kind + e.t] = true)).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
}
const list = (ev: Ev[]) => ev.map((e) => e.t + (e.a ? " " + fmt(e.a) : "")).join(" · ");
const total = (ev: Ev[]) => ev.reduce((t, e) => t + (e.a || 0), 0);

function localNow(tz: string) {
  let wd = 0, hr = 0;
  try {
    const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "numeric", hour12: false }).formatToParts(new Date());
    wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.find((x) => x.type === "weekday")!.value);
    hr = +p.find((x) => x.type === "hour")!.value % 24;
  } catch { /* fall back to Sunday midnight */ }
  return { wd, hr };
}

/* A reminder is due from its hour until 4 hours later, so a missed or failed run is caught up by the next one.
   once() keeps it from going out twice. */
const LATE = 4;
const due = (hr: number, at: number) => hr >= at && hr < at + LATE;

/* The hourly run. Reminders first, everyone at the same time; the bank check, the slow part, comes after,
   so a bank that hangs can't hold up anyone's reminder. Each kind of note fails on its own. */
// deno-lint-ignore no-explicit-any
async function remindersFor(p: any, bad: string[]): Promise<number> {
  const sql = db(), s = p.state || {}, pref = (s.profile && s.profile.push) || {};
  let sent = 0;
  if (pref.on === false) return 0;
  const step = async (name: string, f: () => Promise<void>) => { try { await f(); } catch (e) { bad.push(name); log("error", "reminder_failed", { kind: name, why: why(e) }); } };
  const note = async (key: string, n: Note) => { if (await once(p.user_id, key, n)) sent++; };
  const tz = p.tz || "America/New_York", today = dayIn(tz);
  /* once a day: the first run in the window that works closes it, even with nothing to say, so something
     added at 10 doesn't set off the 8 o'clock note. A run that fails leaves it open for the next hour. */
  const daily = (name: string, f: () => Promise<void>) => step(name, async () => {
    const k = "ran:" + name + ":" + today;
    if ((await sql`select 1 from public.push_sent where user_id = ${p.user_id} and key = ${k}`).length) return;
    await f();
    await sql`insert into public.push_sent (user_id, key) values (${p.user_id}, ${k}) on conflict do nothing`;
  });
  const now = localNow(tz), hour = pref.hour == null ? 9 : +pref.hour;
  const tomorrow = iso(new Date(P(today).getTime() + 864e5));
  let ev: Ev[] = [];
  await step("dates", () => { ev = events(s, today, 4); return Promise.resolve(); });
  const pay = (d: string) => ev.filter((e) => e.d === d && e.kind !== "stmt"), badge = pay(today).length + pay(tomorrow).length;
  if (due(now.hr, hour)) {
    if (pref.due !== false) await daily("due", async () => {
      const t0 = pay(today), t1 = pay(tomorrow);
      if (!t0.length && !t1.length) return;
      const title = t1.length ? "Due tomorrow: " + (total(t1) ? fmt(total(t1)) : t1.length + (t1.length > 1 ? " bills" : " bill")) : "Due today: " + (total(t0) ? fmt(total(t0)) : t0.length + (t0.length > 1 ? " bills" : " bill"));
      const body = (t1.length ? list(t1) : "") + (t0.length ? (t1.length ? "\nToday: " : "") + list(t0) : "");
      await note("due:" + today, { title, body, tag: "due", url: "#bills", badge });
    });
    if (pref.stmt !== false) await daily("stmt", async () => {
      const in2 = iso(new Date(P(today).getTime() + 2 * 864e5));
      for (const e of ev.filter((x) => x.kind === "stmt" && x.d === in2)) {
        await note("stmt:" + e.t + ":" + e.d, { title: e.t + " statement closes " + dow(P(e.d)), body: "What you owe that day is what gets reported. Paying it down before then helps your credit score.", tag: "stmt", url: "#cards", badge });
      }
    });
  }
  /* morning to-dos from Together: all of yours (and either-of-you ones) if Morning to-dos is on,
     otherwise only the ones set to remind every morning */
  const todoNow = due(now.hr, pref.todoHour == null ? 8 : +pref.todoHour), eveNow = due(now.hr, pref.learnHour == null ? 19 : +pref.learnHour);
  // deno-lint-ignore no-explicit-any
  let sp: any[] = [];
  if (todoNow || eveNow) await step("together", async () => { sp = await sql`select s.state, m.person from public.space_members m join public.spaces s on s.id = m.space_id where m.user_id = ${p.user_id} limit 1`; });
  /* the daily lesson from Learning (your own subjects and Together's), at the person's evening hour (7 PM unless they changed it) */
  if (eveNow && pref.learn !== false) await daily("learn", async () => {
    const ln = lessonNote(sp.length ? sp[0].state : {}, today, p.state); /* Together's subjects and the person's own */
    if (ln) await note("learn:" + today, { title: ln.title, body: ln.body, tag: "learn", url: ln.url, badge });
  });
  /* calendar entries set to remind: that morning, and the evening before */
  if (sp.length && pref.plans !== false) for (const w of [todoNow ? "today" as const : null, eveNow ? "tomorrow" as const : null]) {
    if (w) await daily("plans-" + w, async () => {
      const pn = planNote(sp[0].state, sp[0].person, w === "today" ? today : tomorrow, w);
      if (pn) await note(pn.key, { title: pn.title, body: pn.body, tag: "plan", url: "#together/plans", badge });
    });
  }
  if (todoNow && sp.length) await daily("todo", async () => {
    const st = sp[0].state || {}, me = sp[0].person;
    // deno-lint-ignore no-explicit-any
    const open = (Array.isArray(st.todo) ? st.todo : []).filter((x: any) => x && !x.del && !x.done && x.text && (!x.who || x.who === me));
    // deno-lint-ignore no-explicit-any
    const pick = (pref.todos === true ? open : open.filter((x: any) => x.daily))
      // deno-lint-ignore no-explicit-any
      .map((x: any) => ({ t: String(x.text).slice(0, 80), due: /^\d{4}-\d\d-\d\d$/.test(x.due || "") ? x.due : "", daily: !!x.daily }))
      .sort((a: { due: string; daily: boolean }, b: { due: string; daily: boolean }) => (a.due && !b.due ? -1 : !a.due && b.due ? 1 : a.due !== b.due ? (a.due < b.due ? -1 : 1) : a.daily === b.daily ? 0 : a.daily ? -1 : 1));
    if (!pick.length) return;
    const when = (d: string) => (!d ? "" : d < today ? " (was due " + P(d).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) + ")" : d === today ? " (today)" : d === tomorrow ? " (tomorrow)" : "");
    const title = pick.length === 1 ? "To-do: " + pick[0].t : pick.length + " to-dos for today";
    const body = pick.slice(0, 6).map((x: { t: string; due: string }) => "• " + x.t + when(x.due)).join("\n") + (pick.length > 6 ? "\nand " + (pick.length - 6) + " more" : "");
    await note("todo:" + today, { title, body, tag: "todo", url: "#together", badge });
  });
  const rm = (s.profile && s.profile.remind) || {};
  if (pref.checkin !== false && rm.on !== false && now.wd === (rm.day == null ? 0 : +rm.day) && due(now.hr, rm.hour == null ? 9 : +rm.hour)) await daily("checkin", async () => {
    const wk = events(s, today, 7).filter((e) => e.kind !== "stmt");
    await note("checkin:" + today, { title: "Time to check in", body: "About a minute: confirm balances and plan the week." + (wk.length ? " " + wk.length + " due in the next 7 days" + (total(wk) ? ", " + fmt(total(wk)) : "") + "." : ""), tag: "checkin", url: "#checkin", badge: badge + 1 });
  });
  return sent;
}
async function tick() {
  const sql = db(), t0 = Date.now(), bad: string[] = [];
  const people = await sql`select d.user_id, d.state, d.tz from public.docs d where exists (select 1 from public.push_subs s where s.user_id = d.user_id)`;
  let again = 0;
  try { again = await rewake(); } catch (e) { bad.push("rewake"); log("error", "rewake", { why: why(e) }); }
  let sent = (await Promise.all(people.map((p) => remindersFor(p, bad)))).reduce((a, b) => a + b, 0);
  /* on record before the slow part starts, so the health check can tell reminders went out */
  await sql`insert into public.job_runs (job, ok, ms, detail) values ('push', ${!bad.length}, ${Date.now() - t0}, ${sql.json({ sent, again, bad })})`;
  await sql`delete from public.push_queue where created_at < now() - interval '3 days'`;
  await sql`delete from public.push_sent where at < now() - interval '45 days'`;
  await sql`delete from public.job_runs where at < now() - interval '14 days'`;
  await Promise.all(people.map(async (p) => {
    const pref = (p.state && p.state.profile && p.state.profile.push) || {};
    if (pref.on === false || pref.bank === false) return;
    try { if (await bankCheck(p.user_id, localNow(p.tz || "America/New_York").hr)) sent++; } catch (e) { bad.push("bank"); log("error", "bank_check", { why: why(e) }); }
  }));
  log(bad.length ? "error" : "info", "push_tick", { ms: Date.now() - t0, sent, again, bad });
  return { ok: true, sent };
}

/* For the outside health check (.github/workflows/health.yml): are the hourly jobs alive, and are phones picking up?
   Counts and ages only, nothing about anyone's money, so it needs no sign-in. */
async function health() {
  const r = (await db()`
    select (select extract(epoch from now() - max(at)) / 60 from public.job_runs where job = 'push') as push_min,
           (select extract(epoch from now() - max(at)) / 60 from public.job_runs where job = 'remind') as remind_min,
           (select count(*) from (select ok from public.job_runs where job = 'push' order by at desc limit 3) x where not ok) as push_bad,
           (select count(*) from (select ok from public.job_runs where job = 'remind' order by at desc limit 3) x where not ok) as remind_bad,
           (select count(*) from public.bank_links where fails >= 4) as banks_failing,
           (select count(distinct endpoint) from public.push_queue where fetched_at is null and created_at < now() - interval '24 hours') as phones_quiet`)[0];
  const n = (x: unknown) => (x == null ? null : Math.round(Number(x))), problems: string[] = [];
  if (r.push_min == null || r.push_min > 130) problems.push("The hourly notification job hasn’t finished in over 2 hours.");
  if (r.remind_min == null || r.remind_min > 130) problems.push("The hourly email job hasn’t finished in over 2 hours.");
  if (+r.push_bad >= 3) problems.push("The last 3 notification runs each had an error.");
  if (+r.remind_bad >= 3) problems.push("The last 3 email runs each had an error.");
  if (+r.banks_failing) problems.push("A bank connection has failed 4 or more times in a row.");
  return { ok: !problems.length, problems, push_min: n(r.push_min), remind_min: n(r.remind_min), phones_quiet: n(r.phones_quiet) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const b = await req.json().catch(() => ({})), sql = db();
    if (b.tick) { if (!(await tickOk(req))) return json({ ok: false }, 401); const r = await tick(); return json({ ok: r.ok, sent: r.sent }); }

    if (b.action === "health") { const h = await health(); return json(h, h.ok ? 200 : 503); }

    /* A device asking what to show. The endpoint address is long and unguessable, and only that device has it. */
    if (b.action === "pull") {
      const ep = String(b.endpoint || "");
      if (!ep) return json({ ok: false, items: [] });
      const rows = await sql`update public.push_queue set fetched_at = now() where endpoint = ${ep} and fetched_at is null and created_at > now() - interval '2 days' returning id, title, body, tag, url, badge`;
      rows.sort((x, y) => Number(x.id) - Number(y.id));
      const last = rows.filter((r) => r.badge != null).pop();
      return json({ ok: true, items: rows.map((r) => ({ title: r.title, body: r.body, tag: r.tag, url: r.url })), badge: last ? last.badge : null });
    }

    const user = await userOf(req);
    if (!user) return json({ ok: false, error: "Sign in again." }, 401);
    if (b.action === "key") return json({ ok: true, key: (await keys()).pub });
    if (b.action === "sub") {
      const ep = String(b.endpoint || "");
      if (!/^https:\/\/[^\s]{20,1000}$/.test(ep)) return json({ ok: false, error: "That doesn’t look like a notification address." });
      await sql`insert into public.push_subs (endpoint, user_id, ua) values (${ep}, ${user.id}, ${String(b.ua || "").slice(0, 200)})
                on conflict (endpoint) do update set user_id = excluded.user_id, ua = excluded.ua, fails = 0`;
      return json({ ok: true });
    }
    if (b.action === "unsub") { await sql`delete from public.push_subs where endpoint = ${String(b.endpoint || "")} and user_id = ${user.id}`; return json({ ok: true }); }
    if (b.action === "status") {
      const n = await sql`select count(*)::int as n from public.push_subs where user_id = ${user.id}`;
      const mine = b.endpoint ? await sql`select 1 from public.push_subs where endpoint = ${String(b.endpoint)} and user_id = ${user.id}` : [];
      return json({ ok: true, devices: n[0].n, here: mine.length > 0 });
    }
    if (b.action === "test") {
      const { ok: n } = await notify(user.id, { title: "Tally notifications are on", body: "This is what a reminder looks like. You pick which ones you get in Settings.", tag: "test", url: "", badge: null });
      return json(n ? { ok: true, devices: n } : { ok: false, error: "No device could be reached. Turn notifications off and on again on this phone." });
    }
    /* Someone changed something in a shared space: tell the other people in it, right away. */
    if (b.action === "together") {
      const sid = String(b.sid || ""), what = String(b.what || "").replace(/\s+/g, " ").trim().slice(0, 180);
      if (!sid || !what) return json({ ok: false });
      const mem = await sql`select user_id from public.space_members where space_id = ${sid}`;
      if (!mem.some((m) => m.user_id === user.id)) return json({ ok: false, error: "Not your space." }, 403);
      let n = 0;
      for (const m of mem) {
        if (m.user_id === user.id) continue;
        const d = await sql`select state from public.docs where user_id = ${m.user_id}`, pref = (d[0] && d[0].state && d[0].state.profile && d[0].state.profile.push) || {};
        if (pref.on === false || pref.together === false) continue;
        n += (await notify(m.user_id, { title: "Together", body: what, tag: "together", url: /^#together(\/[a-z0-9]+){0,2}$/.test(String(b.url || "")) ? String(b.url) : "#together", badge: null })).ok;
      }
      return json({ ok: true, devices: n });
    }
    return json({ ok: false, error: "Unknown request." });
  } catch (e) {
    log("error", "push", { why: why(e) });
    return json({ ok: false, error: why(e) });
  }
});

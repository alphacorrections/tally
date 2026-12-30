// The Almanac link. Tally's Settings makes a code; Almanac sends that code here and gets due dates back.
// The code can only read dates, names and amounts of what's due. It can't change anything or see anything else.
//   signed in:  {action:"new"} -> the code, shown once   {action:"off"}   {action:"status"}
//   with code:  {code:"..."}   -> { ok, items }
import { cors, dayIn, db, json, tzOf, userOf } from "../_shared/util.ts";
import { dueList } from "../_shared/due.ts";

const ABC = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // no I, L, O or U, so it's hard to misread
const clean = (s: unknown) => String(s ?? "").toUpperCase().replace(/O/g, "0").replace(/[IL]/g, "1").replace(/[^0-9A-Z]/g, "");
async function hash(code: string): Promise<string> {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("almanac:" + code));
  return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const b = await req.json().catch(() => ({})), sql = db();
    if (b.code != null) {
      const code = clean(b.code);
      const rows = code.length === 20 ? await sql`update public.almanac_links set used_at = now() where hash = ${await hash(code)} returning user_id` : [];
      if (!rows.length) return json({ ok: false, gone: true, error: "That code doesn’t work. Make a new one in Tally’s Settings." });
      const uid = rows[0].user_id, doc = await sql`select state from public.docs where user_id = ${uid}`, day = dayIn(await tzOf(uid));
      const end = new Date(Date.parse(day + "T00:00:00Z") + 120 * 864e5).toISOString().slice(0, 10);
      return json({ ok: true, items: dueList(doc[0] && doc[0].state, day.slice(0, 7) + "-01", end) });
    }
    const user = await userOf(req);
    if (!user) return json({ ok: false, error: "Sign in again." }, 401);
    if (b.action === "new") {
      const code = Array.from(crypto.getRandomValues(new Uint8Array(20)), (x) => ABC[x & 31]).join(""), h = await hash(code);
      await sql`insert into public.almanac_links (user_id, hash) values (${user.id}, ${h})
                on conflict (user_id) do update set hash = excluded.hash, made_at = now(), used_at = null`;
      return json({ ok: true, code: code.replace(/(.{4})(?=.)/g, "$1-") });
    }
    if (b.action === "off") { await sql`delete from public.almanac_links where user_id = ${user.id}`; return json({ ok: true, on: false }); }
    if (b.action === "status") { const r = await sql`select used_at from public.almanac_links where user_id = ${user.id}`; return json({ ok: true, on: r.length > 0, used: (r[0] && r[0].used_at) || null }); }
    return json({ ok: false, error: "Unknown request." });
  } catch (e) {
    console.error("almanac", e);
    return json({ ok: false, error: "Something went wrong on the server. Try again." });
  }
});

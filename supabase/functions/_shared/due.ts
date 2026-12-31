// What Almanac is allowed to see: a date, a name and an amount for each bill, one-time expense and
// card payment. No balances, accounts, income, limits or transactions.
// deno-lint-ignore-file no-explicit-any
import { billEvents } from "./bills.ts";
import { cardPayAmt } from "./cards.ts";

export type Due = { id: string; d: string; name: string; a: number | null; kind: "bill" | "card"; paid?: boolean };
const YMD = /^\d{4}-\d\d-\d\d$/;

/* due dates from (inclusive) to (exclusive), soonest first */
export function dueList(s: any, from: string, to: string): Due[] {
  const out: Due[] = [];
  if (!s || !YMD.test(from) || !YMD.test(to) || from >= to) return out;
  billEvents(s, from, to).forEach((e) => out.push({ id: "", d: e.d, name: e.name, a: e.a, kind: "bill" }));
  for (let y = +from.slice(0, 4), m = +from.slice(5, 7), i = 0; i < 14; i++, m++) {
    if (m > 12) { m = 1; y++; }
    const ym = y + "-" + String(m).padStart(2, "0"), last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    if (ym + "-01" >= to) break;
    (Array.isArray(s.cards) ? s.cards.filter(Boolean) : []).forEach((c: any) => {
      if (!c || c.off || !(+c.dueDay > 0)) return;
      const d = ym + "-" + String(Math.min(+c.dueDay, last)).padStart(2, "0"); if (d < from || d >= to) return;
      const st = ((s.statements || {})[ym] || {})[c.id];
      out.push({ id: "", d, name: String(c.name || "Card") + " payment", a: cardPayAmt(c, st), kind: "card", ...(st && st.st === "paid" ? { paid: true } : {}) });
    });
  }
  out.sort((p, q) => (p.d < q.d ? -1 : p.d > q.d ? 1 : p.name < q.name ? -1 : p.name > q.name ? 1 : 0));
  // A steady id, so something ticked off in Almanac stays ticked: the day and the name, numbered if there are two alike.
  const n: Record<string, number> = {};
  return out.slice(0, 400).map((x) => {
    const base = x.d + "." + x.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
    n[base] = (n[base] || 0) + 1;
    return { ...x, name: x.name.slice(0, 80), id: base + (n[base] > 1 ? "." + n[base] : "") };
  });
}

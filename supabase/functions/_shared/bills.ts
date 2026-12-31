// When bills come due, the way the app works it out (src/app1.js billLive, billAmtOn, customDates;
// src/app4.js eventsBetween wrapper), so reminders match what you see in Tally:
// a bill's start and end dates, amount changes from a date on, "this month only" amounts (0 skips),
// and one-time money going out.
// deno-lint-ignore-file no-explicit-any

export type BillEv = { d: string; name: string; a: number | null; yearly: boolean; once?: boolean };

const P = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const iso = (d: Date) => d.toISOString().slice(0, 10);
const clamp = (y: number, m: number, day: number) => { const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return new Date(Date.UTC(y, m, Math.min(Math.max(1, day), last))); };
const YMD = /^\d{4}-\d\d-\d\d$/;

export function billChanges(b: any): { from: string; amount: number }[] {
  return (Array.isArray(b.changes) ? b.changes : []).filter((c: any) => c && YMD.test(c.from || "")).sort((x: any, y: any) => (x.from < y.from ? -1 : x.from > y.from ? 1 : 0));
}
export function billAmtOn(b: any, d: string): number {
  let a = +b.amount || 0;
  billChanges(b).forEach((c) => { if (c.from <= d) a = +c.amount || 0; });
  return a;
}
export function billLive(b: any, d: string): boolean {
  return (!b.start || d >= b.start) && (!b.end || d <= b.end);
}
/* the amount on a date: null when the bill isn't running then or is skipped that month */
export function billOn(b: any, d: string): number | null | undefined {
  if (b.off || !billLive(b, d)) return undefined;
  const o = b.once && typeof b.once === "object" ? b.once[d.slice(0, 7)] : null;
  if (o != null && o !== "") return +o > 0 ? +o : undefined; /* 0 = skipped this month */
  const a = billAmtOn(b, d);
  return a > 0 ? a : null;
}
/* the dates a bill falls on, from (inclusive) to (exclusive) */
export function billDates(b: any, from: string, to: string): string[] {
  const out: string[] = [], start = P(from), end = P(to);
  if (b.freq === "c") {
    if (!b.next || !YMD.test(b.next)) return out;
    const a = P(b.next), n = Math.max(1, +b.n || 1), day = a.getUTCDate();
    for (let i = -400; i < 400; i++) {
      const d = b.unit === "w" ? new Date(a.getTime() + 7 * n * i * 864e5) : clamp(a.getUTCFullYear(), a.getUTCMonth() + n * i, day);
      if (d >= end) break;
      if (d >= start) out.push(iso(d));
    }
    return out;
  }
  if (!b.day) return out;
  for (let k = -1; k <= 13; k++) {
    const base = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + k, 1)), y = base.getUTCFullYear(), mo = base.getUTCMonth();
    if (b.freq === "y" && !(b.month && +b.month - 1 === mo)) continue;
    const d = clamp(y, mo, +b.day);
    if (d >= start && d < end) out.push(iso(d));
    if (base > end) break;
  }
  return out;
}
/* every bill and one-time expense from (inclusive) to (exclusive) */
export function billEvents(s: any, from: string, to: string): BillEv[] {
  const out: BillEv[] = [];
  (Array.isArray(s.bills) ? s.bills.filter(Boolean) : []).forEach((b: any) => {
    billDates(b, from, to).forEach((d) => {
      const a = billOn(b, d);
      if (a === undefined) return;
      out.push({ d, name: String(b.name || "Bill"), a, yearly: b.freq === "y" });
    });
  });
  (Array.isArray(s.oneoffs) ? s.oneoffs.filter(Boolean) : []).forEach((x: any) => {
    if (!x || x.dir === "in" || !YMD.test(x.date || "") || !(+x.amount > 0)) return;
    if (x.date >= from && x.date < to) out.push({ d: x.date, name: String(x.name || "One-time"), a: +x.amount, yearly: false, once: true });
  });
  return out.sort((p, q) => (p.d < q.d ? -1 : p.d > q.d ? 1 : 0));
}

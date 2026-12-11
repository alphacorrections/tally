// Calendar reminders for Together: entries with "remind" on get a note that morning and the evening before.
// Pure, so it can be tested. Repeats follow the app: w, 2w, m (clamped to the month's last day), y.
// deno-lint-ignore-file no-explicit-any
export type PlanNote = { title: string; body: string; key: string };

const P = (s: string) => new Date(s + "T00:00:00Z");
const days = (a: string, b: string) => Math.round((P(b).getTime() - P(a).getTime()) / 864e5);
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

export function occursOn(x: any, date: string): boolean {
  if (!x || !/^\d{4}-\d\d-\d\d$/.test(x.date || "")) return false;
  if (!x.rep) return x.date === date;
  if (date < x.date) return false;
  const gap = days(x.date, date), a = P(x.date), d = P(date);
  if (x.rep === "w") return gap % 7 === 0;
  if (x.rep === "2w") return gap % 14 === 0;
  const want = (y: number, m: number) => Math.min(a.getUTCDate(), lastDay(y, m));
  if (x.rep === "m") return d.getUTCDate() === want(d.getUTCFullYear(), d.getUTCMonth());
  if (x.rep === "y") return d.getUTCMonth() === a.getUTCMonth() && d.getUTCDate() === want(d.getUTCFullYear(), d.getUTCMonth());
  return false;
}

export function planNote(state: any, me: string, date: string, when: "today" | "tomorrow"): PlanNote | null {
  const list = (Array.isArray(state && state.plans) ? state.plans : [])
    .filter((x: any) => x && !x.del && x.remind && x.title && (!x.who || x.who === me) && occursOn(x, date))
    .sort((a: any, b: any) => String(a.time || "99").localeCompare(String(b.time || "99")));
  if (!list.length) return null;
  const tm = (t: string) => { const m = /^(\d\d):(\d\d)$/.exec(t || ""); if (!m) return ""; const h = +m[1]; return (h % 12 || 12) + (m[2] === "00" ? "" : ":" + m[2]) + (h < 12 ? " AM" : " PM"); };
  const lead = when === "today" ? "Today: " : "Tomorrow: ";
  if (list.length === 1) {
    const x = list[0];
    return { title: lead + String(x.title).slice(0, 80), body: [tm(x.time), String(x.note || "").slice(0, 160)].filter(Boolean).join(" · ") || (when === "today" ? "On your shared calendar." : "On your shared calendar for tomorrow."), key: "plan:" + when + ":" + date };
  }
  return { title: lead + list.length + " things on the calendar", body: list.slice(0, 6).map((x: any) => "• " + String(x.title).slice(0, 70) + (tm(x.time) ? " (" + tm(x.time) + ")" : "")).join("\n"), key: "plan:" + when + ":" + date };
}

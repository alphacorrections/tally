// What's new from the bank since the last pull: posted transactions whose ids weren't there before.
// Pure, so it can be tested. The first pull after connecting says nothing (everything would be "new").
// deno-lint-ignore-file no-explicit-any
export type BankNews = { n: number; title: string; body: string };

const fmt = (n: number) => (n < 0 ? "−" : "+") + "$" + Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: n % 1 && Math.abs(n) < 100 ? 2 : 0, minimumFractionDigits: n % 1 && Math.abs(n) < 100 ? 2 : 0 });
const name = (d: string) => String(d || "").replace(/\s+/g, " ").trim().slice(0, 28) || "Transaction";

export function newTxns(before: any, after: any): any[] {
  if (!before || !Array.isArray(before.accounts) || !after || !Array.isArray(after.accounts)) return [];
  const seen = new Set<string>();
  for (const a of before.accounts) for (const t of a.txns || []) seen.add(a.id + "|" + t.id);
  const out: any[] = [];
  for (const a of after.accounts) for (const t of a.txns || []) if (!seen.has(a.id + "|" + t.id) && +t.amt) out.push({ ...t, acct: a.name });
  return out;
}

export function bankNews(list: any[]): BankNews | null {
  if (!list.length) return null;
  const ins = list.filter((t) => +t.amt > 0).sort((a, b) => b.amt - a.amt), outs = list.filter((t) => +t.amt < 0).sort((a, b) => a.amt - b.amt);
  const parts: string[] = [];
  if (ins.length) parts.push("In: " + ins.slice(0, 2).map((t) => name(t.desc) + " " + fmt(+t.amt)).join(", "));
  if (outs.length) parts.push("Biggest out: " + outs.slice(0, 2).map((t) => name(t.desc) + " " + fmt(+t.amt)).join(", "));
  return { n: list.length, title: list.length === 1 ? "Your bank updated: 1 new transaction" : "Your bank updated: " + list.length + " new transactions", body: parts.join("\n") + "\nOpen Tally to see where you stand." };
}

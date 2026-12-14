import { bankNews, newTxns } from "./banknews.ts";

function eq(a: unknown, b: unknown, msg: string) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(msg + ": " + JSON.stringify(a) + " != " + JSON.stringify(b)); }
const A = (txns: unknown[]) => ({ accounts: [{ id: "chk", name: "Checking", txns }] });

Deno.test("only transactions that weren't there before", () => {
  const before = A([{ id: "1", amt: -50, desc: "Shell" }]), after = A([{ id: "1", amt: -50, desc: "Shell" }, { id: "2", amt: -120.5, desc: "VERIZON WIRELESS" }, { id: "3", amt: 1900, desc: "ACME PAYROLL" }]);
  eq(newTxns(before, after).map((t) => t.id), ["2", "3"], "new ids");
  eq(newTxns(null, after), [], "first pull after connecting says nothing");
  eq(newTxns(after, after), [], "nothing new");
});

Deno.test("the note", () => {
  const n = bankNews([{ id: "2", amt: -120.5, desc: "VERIZON WIRELESS" }, { id: "3", amt: 1900, desc: "ACME PAYROLL" }, { id: "4", amt: -1650, desc: "RENT  CLOCKTOWER" }, { id: "5", amt: -4.25, desc: "Dunkin" }])!;
  eq(n.title, "Your bank updated: 4 new transactions", "title");
  eq(n.body, "In: ACME PAYROLL +$1,900\nBiggest out: RENT CLOCKTOWER −$1,650, VERIZON WIRELESS −$121\nOpen Tally to see where you stand.", "body");
  eq(bankNews([]), null, "nothing new, no note");
  eq(bankNews([{ id: "9", amt: -4.25, desc: "Dunkin" }])!.title, "Your bank updated: 1 new transaction", "one");
  eq(bankNews([{ id: "9", amt: -4.25, desc: "Dunkin" }])!.body.startsWith("Biggest out: Dunkin −$4.25"), true, "small amounts keep cents");
});

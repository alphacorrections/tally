import { dueList } from "./due.ts";
const eq = (a: unknown, b: unknown, m: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(m + "\n got " + JSON.stringify(a) + "\nwant " + JSON.stringify(b)); };
const S = {
  profile: { name: "Kev", pay: 930 }, accounts: [{ id: "a", name: "Checking", bal: 5000 }],
  bills: [{ id: "r", name: "Rent", amount: 1200, day: 31, freq: "m", account: "Checking" }, { id: "x", name: "Old gym", amount: 20, day: 5, freq: "m", off: true }, { id: "p", name: "Phone", amount: 45, day: 5, freq: "m", once: { "2027-01": 60 } }],
  oneoffs: [{ id: "o", dir: "out", name: "Car repair", amount: 300, date: "2027-01-05" }, { id: "i", dir: "in", name: "Bonus", amount: 900, date: "2027-01-05" }],
  cards: [{ id: "c", name: "Chase", dueDay: 31, limit: 9000 }, { id: "g", name: "Gone", dueDay: 3, off: true }],
  statements: { "2026-12": { c: { amt: 210, st: "paid" } }, "2027-02": { c: { amt: 99 } } },
};
Deno.test("bills, one-time expenses and card payments, with short months", () => {
  eq(dueList(S, "2026-12-29", "2027-03-01").map((x) => [x.d, x.name, x.a, x.kind, !!x.paid]), [
    ["2026-12-31", "Chase payment", 210, "card", true], ["2026-12-31", "Rent", 1200, "bill", false],
    ["2027-01-05", "Car repair", 300, "bill", false], ["2027-01-05", "Phone", 60, "bill", false],
    ["2027-01-31", "Chase payment", null, "card", false], ["2027-01-31", "Rent", 1200, "bill", false],
    ["2027-02-05", "Phone", 45, "bill", false], ["2027-02-28", "Chase payment", 99, "card", false], ["2027-02-28", "Rent", 1200, "bill", false],
  ], "due list");
});
Deno.test("nothing but due dates gets out", () => {
  const j = JSON.stringify(dueList(S, "2026-12-01", "2027-06-01"));
  for (const w of ["Checking", "5000", "930", "9000", "Bonus", "900,", "Gone", "Old gym", "Kev"]) if (j.includes(w)) throw new Error("leaked " + w);
  for (const x of dueList(S, "2026-12-01", "2027-06-01")) for (const k of Object.keys(x)) if (!["id", "d", "name", "a", "kind", "paid"].includes(k)) throw new Error("extra field " + k);
});
Deno.test("ids are steady and never repeat", () => {
  const two = { bills: [{ name: "Loan", amount: 1, day: 5, freq: "m" }, { name: "Loan", amount: 2, day: 5, freq: "m" }] }, a = dueList(two, "2027-01-01", "2027-02-01");
  eq(a.map((x) => x.id), ["2027-01-05.loan", "2027-01-05.loan.2"], "ids");
  eq(dueList(S, "2027-01-01", "2027-01-10").map((x) => x.id), ["2027-01-05.car-repair", "2027-01-05.phone"], "same ids in another window");
  eq(dueList(null, "2027-01-01", "2027-02-01"), [], "no data"); eq(dueList(S, "junk", "2027-02-01"), [], "bad date");
});

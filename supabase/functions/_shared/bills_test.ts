// deno test supabase/functions/_shared/
import { billEvents } from "./bills.ts";

function assertEquals(a: unknown, b: unknown) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error("Expected " + JSON.stringify(b) + ", got " + JSON.stringify(a));
}

Deno.test("reminders follow bill end dates, skipped months, changes and one-time items", () => {
  const s = {
    bills: [
      { name: "Gym", amount: 40, day: 10, freq: "m", end: "2026-11-10" },             // ended last month
      { name: "Netflix", amount: 15.49, day: 12, freq: "m", once: { "2026-12": 0 } }, // skipped this month only
      { name: "Rent", amount: 1700, day: 15, freq: "m", changes: [{ from: "2026-12-15", amount: 1750 }] }, // new amount from today
      { name: "Paused", amount: 9, day: 11, freq: "m", off: true },
      { name: "Cleaner", amount: 80, freq: "c", unit: "w", n: 2, next: "2026-12-01" },
    ],
    oneoffs: [
      { dir: "out", name: "Car repair", amount: 420, date: "2026-12-16" },
      { dir: "in", name: "Bonus", amount: 1000, date: "2026-12-16" },
    ],
  };
  const ev = billEvents(s, "2026-12-08", "2026-12-20").map((e) => e.d + " " + e.name + " " + e.a);
  assertEquals(ev, ["2026-12-15 Rent 1750", "2026-12-15 Cleaner 80", "2026-12-16 Car repair 420"]);
  const jan = billEvents(s, "2027-01-01", "2027-01-20").map((e) => e.d + " " + e.name + " " + e.a);
  assertEquals(jan.includes("2027-01-12 Netflix 15.49"), true); // back the next month
  assertEquals(jan.some((e) => e.includes("Gym")), false);
});

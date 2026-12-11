import { occursOn, planNote } from "./plans.ts";

function eq(a: unknown, b: unknown, msg: string) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(msg + ": " + JSON.stringify(a) + " != " + JSON.stringify(b)); }

Deno.test("repeats match the app", () => {
  eq(occursOn({ date: "2026-12-14" }, "2026-12-14"), true, "one-off on the day"); eq(occursOn({ date: "2026-12-14" }, "2026-12-15"), false, "one-off other day");
  eq(occursOn({ date: "2026-12-01", rep: "w" }, "2026-12-15"), true, "weekly"); eq(occursOn({ date: "2026-12-01", rep: "w" }, "2026-12-16"), false, "weekly off day");
  eq(occursOn({ date: "2026-12-01", rep: "2w" }, "2026-12-15"), true, "every 2 weeks"); eq(occursOn({ date: "2026-12-01", rep: "2w" }, "2026-12-08"), false, "off week");
  eq(occursOn({ date: "2026-01-31", rep: "m" }, "2026-02-28"), true, "monthly clamps to the last day"); eq(occursOn({ date: "2026-01-31", rep: "m" }, "2026-03-31"), true, "monthly"); eq(occursOn({ date: "2026-01-31", rep: "m" }, "2026-03-30"), false, "monthly other day");
  eq(occursOn({ date: "2024-02-29", rep: "y" }, "2027-02-28"), true, "yearly leap day"); eq(occursOn({ date: "2026-12-18", rep: "y" }, "2027-12-18"), true, "yearly");
  eq(occursOn({ date: "2026-12-18", rep: "w" }, "2026-12-11"), false, "before it starts");
});

Deno.test("only entries with remind on, for me or both", () => {
  const st = { plans: [
    { id: "a", title: "Portuguese-only day at home", date: "2026-12-14", remind: true, note: "Picked at random" },
    { id: "b", title: "Dinner", date: "2026-12-14" },
    { id: "c", title: "Dentist", date: "2026-12-14", time: "09:30", remind: true, who: "p2" },
    { id: "d", title: "Gone", date: "2026-12-14", remind: true, del: true },
  ] };
  const mine = planNote(st, "p1", "2026-12-14", "today")!;
  eq(mine.title, "Today: Portuguese-only day at home", "title"); eq(mine.body, "Picked at random", "body"); eq(mine.key, "plan:today:2026-12-14", "key");
  const theirs = planNote(st, "p2", "2026-12-14", "tomorrow")!;
  eq(theirs.title, "Tomorrow: 2 things on the calendar", "two"); eq(theirs.body, "• Dentist (9:30 AM)\n• Portuguese-only day at home", "list, timed first");
  eq(planNote(st, "p1", "2026-12-15", "today"), null, "nothing that day");
});

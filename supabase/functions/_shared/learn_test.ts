import { lessonNote } from "./learn.ts";

function eq(a: unknown, b: unknown, msg: string) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(msg + ": " + JSON.stringify(a) + " != " + JSON.stringify(b)); }
const T = { id: "labc", name: "American Sign Language", mins: 5 };

Deno.test("no topics, no note", () => { eq(lessonNote({}, "2026-12-11"), null, "empty"); eq(lessonNote({ learn: [{ ...T, paused: true }], lessons: [] }, "2026-12-11"), null, "paused"); eq(lessonNote({ learn: [{ ...T, del: true }] }, "2026-12-11"), null, "deleted"); });

Deno.test("today's lesson", () => {
  const n = lessonNote({ learn: [T], lessons: [{ id: "a", topic: "labc", n: 1, title: "The alphabet A to E", open: "2026-12-11" }] }, "2026-12-11")!;
  eq(n.title, "Today’s lesson: American Sign Language", "title"); eq(n.body, "Lesson 1: The alphabet A to E. About 5 minutes, together.", "body"); eq(n.url, "#together/learn/labc", "url");
});

Deno.test("a lesson that has been waiting says so", () => {
  const n = lessonNote({ learn: [T], lessons: [{ topic: "labc", n: 1, title: "A", done: "2026-12-08" }, { topic: "labc", n: 2, title: "Greetings", open: "2026-12-09" }] }, "2026-12-11")!;
  eq(n.title, "Still waiting: American Sign Language", "title"); eq(n.body.startsWith("Lesson 2: Greetings"), true, "body");
});

Deno.test("done today: nothing more today", () => {
  eq(lessonNote({ learn: [T], lessons: [{ topic: "labc", n: 1, title: "A", done: "2026-12-11" }, { topic: "labc", n: 2, title: "B", open: "2026-12-12" }] }, "2026-12-11"), null, "next opens tomorrow");
  eq(lessonNote({ learn: [T], lessons: [{ topic: "labc", n: 1, title: "A", done: "2026-12-11" }] }, "2026-12-11"), null, "next not made yet");
});

Deno.test("next lesson not made yet, on a later day", () => {
  const n = lessonNote({ learn: [T], lessons: [{ topic: "labc", n: 1, title: "A", done: "2026-12-09" }] }, "2026-12-11")!;
  eq(n.body, "Open Tally to get your next lesson.", "body");
});

Deno.test("two topics in one note; deleted lessons ignored", () => {
  const n = lessonNote({ learn: [T, { id: "lxyz", name: "Guitar", mins: 5 }], lessons: [{ topic: "labc", n: 1, title: "A", del: true }, { topic: "labc", n: 2, title: "B", open: "2026-12-10" }, { topic: "lxyz", n: 4, title: "G chord", open: "2026-12-11" }] }, "2026-12-11")!;
  eq(n.title, "2 lessons today", "title"); eq(n.body, "• American Sign Language: Lesson 2: B\n• Guitar: Lesson 4: G chord", "body"); eq(n.url, "#together/learn", "url");
});

// The daily lesson note for Learning. Pure, so it can be tested.
// Subjects live in two places: the Together doc (learned with a partner) and a person's own Tally data
// (learned alone). `state` is the Together doc; `mine`, when given, is the person's own doc.
// A topic's current lesson is its first one not marked done. A lesson made after you finish one
// opens the next day ("open"), so finishing today's never triggers another note the same day.
// deno-lint-ignore-file no-explicit-any
export type LessonNote = { title: string; body: string; url: string };

const arr = (x: any) => (Array.isArray(x) ? x : []);

export function lessonNote(state: any, today: string, mine?: any): LessonNote | null {
  const out: { id: string; name: string; n: number; title: string; late: boolean; mins: number; solo: boolean }[] = [];
  for (const [st, solo] of [[mine || {}, true], [state || {}, false]] as [any, boolean][]) for (const t of arr(st.learn)) {
    if (!t || t.del || t.paused || !t.name || !t.id) continue;
    const ls = arr(st.lessons).filter((l: any) => l && !l.del && l.topic === t.id).sort((a: any, b: any) => (+a.n || 0) - (+b.n || 0));
    const cur = ls.find((l: any) => !l.done), mins = +t.mins || 5;
    if (cur) {
      if (cur.open && String(cur.open) > today) continue; // today's is done; this one opens tomorrow
      out.push({ id: String(t.id), name: String(t.name).slice(0, 50), n: +cur.n || 0, title: String(cur.title || "").slice(0, 80), late: !!cur.open && String(cur.open) < today, mins, solo });
    } else {
      const last = ls.map((l: any) => String(l.done || "").slice(0, 10)).sort().pop() || "";
      if (last === today) continue; // done today, the next one isn't made yet
      out.push({ id: String(t.id), name: String(t.name).slice(0, 50), n: 0, title: "", late: false, mins, solo });
    }
  }
  if (!out.length) return null;
  const line = (x: (typeof out)[number]) => (x.n ? "Lesson " + x.n + (x.title ? ": " + x.title : "") : "Your next lesson is ready to load");
  if (out.length === 1) {
    const x = out[0];
    return { title: (x.late ? "Still waiting: " : "Today’s lesson: ") + x.name, body: x.n ? line(x) + ". About " + x.mins + " minutes" + (x.solo ? "." : ", together.") : "Open Tally to get your next lesson.", url: (x.solo ? "#learn/" : "#together/learn/") + (/^[a-z0-9]+$/.test(x.id) ? x.id : "") };
  }
  return { title: out.length + " lessons today", body: out.slice(0, 5).map((x) => "• " + x.name + ": " + line(x)).join("\n"), url: out.some((x) => x.solo) ? "#learn" : "#together/learn" };
}

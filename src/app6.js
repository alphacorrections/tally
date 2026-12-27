/* ====================================================================
   Learning: on your own (the Learn page, from the home screen) and together (Together › book tab)
   Tell Tally what you want to learn. It plans a course and gives one short lesson a day, with a note
   each evening. The next lesson unlocks when you mark today's done, and
   arrives the next day, so nothing piles up. Past lessons stay listed under each subject.
   Shared data (Together doc): learn (subjects, with the course outline) and lessons. A lesson's id is
   built from its subject and number, so two phones making the same lesson can't create two.
   ==================================================================== */
TP.icons.book = '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11M9 8h6"/>';
var LEARN = null, LEARNTRY = {}, LADD = 'us';
/* A subject lives in one of two places (Kevin, Dec 24: Learn is its own part of the app, Together's is separate).
   'us': the Together doc (learn, lessons, lessonqr), shared by the two of you.
   'me': your own Tally data (S.learn, S.lessons, S.lessonqr), saved with your account; no partner needed.
   Lookups by id search both, so a lesson that finishes writing after you have moved to another page still lands in
   the right place. learnOn() means Together's Learning is available. */
function learnOn() { return typeof SH !== 'undefined' && SH.on() && SH.doc && shLive('people').length; }
function lrnMine(k) { if (!Array.isArray(S[k])) S[k] = []; return S[k]; }
function lrnList(sc) { return sc === 'me' ? lrnMine('learn').slice() : learnOn() ? shLive('learn') : []; }
function lrnAll() { return lrnList('me').concat(lrnList('us')); }
function lrnHas(k, id) { return lrnMine(k).some(function (x) { return x.id === id; }); }
function learnScope(t) { return t && lrnHas('learn', t.id) ? 'me' : 'us'; }
function lessonScope(l) { return l && (lrnHas('lessons', l.id) || lrnHas('learn', l.topic)) ? 'me' : 'us'; }
function lrnHere() { return VIEW === 'learn' ? 'me' : 'us'; }
function lrnBy() { try { return (SH.cfg && SH.cfg.me) || 'me'; } catch (e) { return 'me'; } }
function lrnPeople(sc) { if (sc === 'us') { try { return [shMe().name, shThem().name]; } catch (e) {} } return [S.profile.name || 'Me']; }
function lrnQr(sc) { return sc === 'me' ? lrnMine('lessonqr').slice() : learnOn() ? shLive('lessonqr') : []; }
function learnById(id) { return lrnAll().filter(function (t) { return t.id === id; })[0] || null; }
function lessonsOf(tid) { return (lrnHas('learn', tid) ? lrnMine('lessons') : learnOn() ? shLive('lessons') : []).filter(function (l) { return l.topic === tid; }).sort(function (a, b) { return (+a.n || 0) - (+b.n || 0); }); }
function lessonById(id) { return lrnMine('lessons').filter(function (l) { return l.id === id; })[0] || (learnOn() ? shLive('lessons').filter(function (l) { return l.id === id; })[0] : null) || null; }
/* Save one item. sc says where it belongs; left out, the item decides (a subject by its id, a lesson by its subject,
   a quiz answer by its lesson). Your own lists hold no "deleted" markers: a deleted item is simply removed. */
function lrnTouch(kind, item, sc) {
  if (!sc) sc = kind === 'learn' ? learnScope(item) : kind === 'lessons' ? lessonScope(item) : lessonScope(lessonById(item.lesson) || { id: item.lesson, topic: '' });
  if (sc !== 'me') { shTouch(kind, item); return; }
  item.upd = new Date().toISOString();
  var arr = lrnMine(kind), i = arr.map(function (x) { return x.id; }).indexOf(item.id);
  if (item.del) { if (i >= 0) arr.splice(i, 1); } else if (i >= 0) arr[i] = item; else arr.push(item);
  save(true); learnSoloSoon(); /* quiet: every caller repaints what it changed itself. A full render here jumped the page to the top and wiped a question being typed. */
}
/* So your partner can see what you are learning on your own: each of your own subjects leaves one line in the
   Together doc (its name and how many lessons are done, nothing else). Kept in step after every change. */
var LSOLO = 0;
function learnSoloSoon() { clearTimeout(LSOLO); LSOLO = setTimeout(function () { try { learnSoloSync(); } catch (e) {} }, 400); }
function learnSoloSync() {
  if (!learnOn()) return; var me = SH.cfg.me, want = {}, have = {};
  lrnMine('learn').forEach(function (t) { var st = learnState(t); want[('so' + me + '_' + t.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40)] = { name: t.name, n: st.done.length, total: st.total, paused: !!t.paused }; });
  ((SH.doc && SH.doc.solo) || []).forEach(function (x) { if (x.by === me) have[x.id] = x; });
  Object.keys(want).forEach(function (id) { var w = want[id], h = have[id]; if (!h || h.del || h.name !== w.name || h.n !== w.n || h.total !== w.total || !!h.paused !== w.paused) shTouch('solo', { id: id, by: me, name: w.name, n: w.n, total: w.total, paused: w.paused }); });
  Object.keys(have).forEach(function (id) { if (!want[id] && !have[id].del) shTouch('solo', { id: id, by: me, del: true }); });
}
function learnState(t) {
  var ls = lessonsOf(t.id), td = today(), cur = ls.filter(function (l) { return !l.done; })[0] || null, done = ls.filter(function (l) { return l.done; });
  var days = {}; done.forEach(function (l) { days[String(l.done).slice(0, 10)] = 1; });
  var streak = 0, d = days[td] ? td : addDays(td, -1); while (days[d]) { streak++; d = addDays(d, -1); }
  return { ls: ls, cur: cur, open: !!cur && (!cur.open || cur.open <= td), done: done, doneToday: !!days[td], streak: streak, next: (done.length ? +done[done.length - 1].n : 0) + 1, total: Math.max((t.plan || []).length, ls.length) };
}
function learnPush(what, id, tab) { try { if (SH.cloud() && CLOUD.on() && SH.cfg.sid) CLOUD.fn('push', { action: 'together', sid: SH.cfg.sid, what: what, url: '#together/' + (tab || 'learn') + (id ? '/' + id : '') }).catch(function () {}); } catch (e) {} }

/* ---------- the tab ---------- */
var _together50 = PAGES.together;
PAGES.together = function () {
  var h = _together50.apply(this, arguments); if (!learnOn()) return h;
  var tab = '<button role="tab" aria-label="Learning" title="Learning" aria-selected="' + (SHV === 'learn') + '" class="mtab' + (SHV === 'learn' ? ' on' : '') + '" data-act="shTab" data-a="learn">' + TP.svg('book') + '</button>';
  h = h.replace(/(<div class="seg shtabs" role="tablist">[\s\S]*?)(<\/div>)/, function (m, a, b) { return (SHV === 'learn' ? a.replace(/ class="on"/g, ' class=""').replace(/class="mtab on"/g, 'class="mtab"').replace(/aria-selected="true"/g, 'aria-selected="false"') : a) + tab + b; });
  if (SHV !== 'learn') return h;
  var at = h.indexOf('<div class="seg shtabs"'), end = h.indexOf('</div>', at) + 6, t = LEARN && learnById(LEARN);
  if (t && learnScope(t) !== 'us') t = null;
  return h.slice(0, end) + (t ? learnTopicPage(t) : learnPage('us'));
};
var _shTab50 = ACT.shTab;
ACT.shTab = function (d) { if (d.a !== 'learn') LEARN = null; return _shTab50.apply(this, arguments); };
var _goHash50 = goHash;
goHash = function (h) { var own = /^#?learn(?:\/([a-z0-9]+))?$/.exec(String(h || '')); if (own) { try { closeSheet(); } catch (e) {} LEARN = own[1] || null; VIEW = 'learn'; render(); window.scrollTo(0, 0); return; }
  var m = /^#?together\/learn(?:\/([a-z0-9]+))?$/.exec(String(h || '')); if (m) { try { closeSheet(); } catch (e) {} SHV = 'learn'; LEARN = m[1] || null; VIEW = 'together'; render(); window.scrollTo(0, 0); if (SH.on()) SH.pull(); return; } return _goHash50.apply(this, arguments); };
/* open a subject where it lives, or a list: data-a "me" or "us" picks the list, else the page you are on decides */
ACT.learnGo = function (d) {
  closeSheet(); var t = d.id && learnById(d.id), sc = t ? learnScope(t) : d.a === 'me' || d.a === 'us' ? d.a : lrnHere();
  LEARN = t ? t.id : null; if (sc === 'me') VIEW = 'learn'; else { SHV = 'learn'; VIEW = 'together'; }
  render(); window.scrollTo(0, 0);
};
/* Learn, on your own: its own page, reached from the home screen */
PAGES.learn = function () {
  var t = LEARN && learnById(LEARN); if (t && learnScope(t) !== 'me') t = null;
  return topBar('Learn', 'One short lesson a day', 'home') + (t ? learnTopicPage(t) : learnPage('me'));
};

function learnDedupe(sc) {
  var by = {}, n = 0; lrnList(sc || 'us').forEach(function (t) { (by[t.name.toLowerCase().trim()] = by[t.name.toLowerCase().trim()] || []).push(t); });
  Object.keys(by).forEach(function (k) { var g = by[k]; if (g.length < 2) return;
    g.sort(function (a, b) { var da = learnState(a).done.length, db = learnState(b).done.length; return db - da || ((a.addedAt || '') < (b.addedAt || '') ? -1 : 1); });
    g.slice(1).forEach(function (t) { if (learnState(t).done.length) return; lessonsOf(t.id).forEach(function (l) { lessonDrop(l, sc || 'us'); }); t.del = true; lrnTouch('learn', t, sc || 'us'); if (LEARN === t.id) LEARN = g[0].id; n++; }); });
  return n;
}
/* A deleted lesson only needs to say "deleted": keep its id, subject and number and drop the text, so the shared
   doc doesn't carry dead lessons around. Only ever done to items already deleted. */
function lessonDrop(l, sc) { sc = sc === 'me' || sc === 'us' ? sc : lessonScope(l); lrnQr(sc).forEach(function (a) { if (a.lesson === l.id) lrnTouch('lessonqr', { id: a.id, lesson: l.id, del: true }, sc); }); lrnTouch('lessons', { id: l.id, topic: l.topic, n: l.n, del: true }, sc); }
function learnSlim() {
  if (!learnOn()) return 0; var n = 0;
  ((SH.doc && SH.doc.lessons) || []).slice().forEach(function (l) { if (l.del && (l.items || l.quiz || l.intro != null || l.title != null || l.practice || l.qa)) { shTouch('lessons', { id: l.id, topic: l.topic, n: l.n, del: true }); n++; } });
  return n;
}
var _pull61 = SH.pull;
SH.pull = function () { var r = _pull61.apply(this, arguments); if (r && r.then) r.then(function () { setTimeout(function () { try { learnSlim(); } catch (e) {} }, 0); }); return r; };
function learnHourTxt() { var p = S.profile.push || {}, x = p.learnHour == null ? 19 : +p.learnHour; return (x % 12 || 12) + (x < 12 ? ' AM' : ' PM'); }
function learnPage(sc) {
  sc = sc === 'me' ? 'me' : 'us'; try { learnDedupe(sc); } catch (e) {}
  var me = sc === 'me', list = lrnList(sc).sort(function (a, b) { return (a.addedAt || '') < (b.addedAt || '') ? -1 : 1; }), p = S.profile.push || {}, noteOn = typeof PUSH !== 'undefined' && PUSH.ok && PUSH.ok() && PUSH.here && PUSH.here() && p.learn !== false;
  var row = function (t) {
    var s = learnState(t), sub = t.paused ? 'Paused' : s.cur && s.open ? 'Today: Lesson ' + s.cur.n + (s.cur.title ? ', ' + s.cur.title : '') : s.doneToday ? 'Done today ✓ Next one tomorrow' : s.cur ? 'Next lesson ' + shortDate(s.cur.open) : 'Next lesson ready to load';
    return '<button class="tp-row" data-act="learnGo" data-id="' + t.id + '"><span class="tp-tile">' + TP.svg('book') + '</span><span class="tp-t"><b>' + esc(t.name) + '</b><span>' + esc(sub) + (s.streak > 1 ? ' · ' + s.streak + ' days in a row' : '') + '</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>';
  };
  var h = '<div class="glass pad tp-rise"><b>' + (me ? 'Learn something on your own' : 'Learn something together') + '</b><p class="small muted" style="margin:4px 0 0">' + (me ? 'One short lesson a day, just for you. ' : 'One short lesson a day to practise with each other. ') + (noteOn ? 'Your daily lesson note comes at ' + learnHourTxt() + '.' : 'Turn on notifications (Settings) to get the daily lesson note at ' + learnHourTxt() + '.') + ' The next lesson unlocks when you mark today’s done.</p></div>';
  if (list.length) h += '<div class="glass mt">' + list.map(row).join('') + '</div>';
  h += '<button class="tp-btn tp-block mt" data-act="learnAdd">+ Learn something new</button>';
  /* the other half: from your own page, what the two of you are learning; from Together's, what each of you is learning alone */
  var on = learnOn(), them = ''; try { if (on) them = shThem().name; } catch (e) {}
  if (me) {
    var ours = on ? lrnList('us') : [];
    if (ours.length) h += '<div class="tp-sect"><span>Together' + (them ? ' with ' + esc(them) : '') + '</span></div><div class="glass">' + ours.map(row).join('') + '</div>';
    else if (on) h += '<button class="tp-btn tp-ghost tp-block mt" data-act="learnGo" data-a="us">Learn something together' + (them ? ' with ' + esc(them) : '') + '</button>';
  } else {
    var mine = lrnList('me'), theirs = ((SH.doc && SH.doc.solo) || []).filter(function (x) { return !x.del && x.by !== SH.cfg.me && x.name; });
    if (mine.length || theirs.length) h += '<div class="tp-sect"><span>On your own</span></div><div class="glass">' + mine.map(row).join('') +
      theirs.map(function (x) { return '<div class="tp-row static"><span class="tp-tile">' + TP.svg('book') + '</span><span class="tp-t"><b>' + esc(shPerson(x.by).name || them || 'Partner') + ': ' + esc(x.name) + '</b><span>' + (x.paused ? 'Paused · ' : '') + (+x.n || 0) + ' of about ' + (+x.total || 0) + ' lessons done</span></span></div>'; }).join('') + '</div>';
    else h += '<button class="tp-btn tp-ghost tp-block mt" data-act="learnGo" data-a="me">Learn something on your own</button>';
  }
  return h;
}

/* ---------- the teaching method ----------
   Follows the /teach skill (adapted from Matt Pocock's MIT-licensed skill, github.com/mattpocock/skills):
   - a mission: why you're learning and what you want to be able to do; every lesson ties back to it
   - trusted resources and communities found by web search, not from the model's memory
   - short lessons with one win, then effortful practice: a quiz that brings back earlier lessons
   - learning records: what you've shown you know, what you got wrong, what you already knew
   - a cheat sheet built from the lessons, and follow-up questions answered by the teacher */
function learnMission(t) { var m = t.mission || {}; return { why: m.why || '', wantToBeAbleTo: m.want || '', successLooksLike: t.success || [], leaveOutOrHowWeLikeToBeTaught: t.note || '' }; }
function learnLinks(a, n) { return (Array.isArray(a) ? a : []).filter(function (x) { return x && x.title && /^https?:\/\/[^\s"<>]+$/.test(x.url || ''); }).slice(0, n).map(function (x) { return { title: String(x.title).slice(0, 90), url: String(x.url).slice(0, 300), use: String(x.use || x.why || '').slice(0, 200) }; }); }
function learnTxt(a, k, n) { return (Array.isArray(a) ? a : []).map(function (x) { return String(x == null ? '' : x).slice(0, n); }).filter(Boolean).slice(0, k); }

/* ---------- adding a subject: the mission first, then the course plan and lesson 1 ---------- */
ACT.learnAdd = function (d) {
  var sc = LADD = lrnHere(), me = sc === 'me';
  var have = lrnList(sc).map(function (t) { return t.name.toLowerCase(); }), ideas = (me ? ['Piano', 'Archery', 'Spanish', 'Guitar chords', 'Chess openings', 'Drawing'] : ['American Sign Language', 'Spanish', 'Portuguese', 'Guitar chords', 'Cooking basics', 'Wine tasting']).filter(function (x) { return have.indexOf(x.toLowerCase()) < 0; });
  sheet(sxHead('Learn something new') + textField('ln_name', 'What do you want to learn?', (d && d.a) || '', 'e.g. American Sign Language') +
    '<div class="chips trchips">' + ideas.slice(0, 5).map(function (x) { return '<button type="button" class="chip" data-act="learnPick" data-a="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div>' +
    textField('ln_why', me ? 'Why do you want to learn it?' : 'Why do you two want to learn it?', '', me ? 'e.g. play at a family party, a trip in May, for fun' : 'e.g. to talk with a Deaf friend, a trip in May, family') +
    textField('ln_want', 'What do you want to be able to do?', '', 'e.g. hold a 5-minute conversation, order dinner') +
    '<label class="tp-label">Where are you starting?</label>' + seg('ln_level', [['new', 'Total beginners'], ['some', 'Know the basics'], ['more', 'Some experience']], 'new') +
    '<label class="tp-label">Lesson length</label>' + seg('ln_mins', [['5', 'About 5 min'], ['10', '10 min'], ['15', '15 min']], '5') +
    textField('ln_note', 'Anything to leave out, or how you like to learn? (optional)', '', 'e.g. skip grammar terms, lots of games') +
    '<p class="small muted">Your “why” steers every lesson. Tally searches for trusted sources, plans about 30 lessons and gives you one a day.</p><div class="acts">' + aiBusyBtn('lplan', me ? 'Plan my course' : 'Plan our course', 'learnAddGo', { busy: 'Planning… about 30 seconds' }) + '</div><p class="small muted" id="ln_wait" hidden>Finding trusted sources and planning your lessons. Keep this open; lesson 1 follows right after.</p>');
};
ACT.learnPick = function (d) { var el = document.getElementById('ln_name'); if (el) el.value = d.a; };
function learnLevelTxt(l) { return { 'new': 'total beginners', some: 'know the basics', more: 'some experience' }[l] || 'total beginners'; }
ACT.learnAddGo = function () {
  var name = val('ln_name').trim().slice(0, 60), level = val('ln_level') || 'new', mins = +val('ln_mins') || 5, note = val('ln_note').trim().slice(0, 200), why = val('ln_why').trim().slice(0, 240), want = val('ln_want').trim().slice(0, 240);
  if (!name) { toast('What do you want to learn?'); return; }
  if (!why) { toast('Say why you want to learn it. It steers every lesson.'); var w = document.getElementById('ln_why'); if (w) w.focus(); return; }
  var sc = LADD === 'me' ? 'me' : 'us'; if (sc === 'us' && !learnOn()) sc = 'me';
  if (lrnList(sc).some(function (t) { return t.name.toLowerCase() === name.toLowerCase(); })) { toast('That one’s already on your list.'); return; }
  if (AIB.lplan) return;
  aiGate(function () { var wt = document.getElementById('ln_wait'); if (wt) wt.hidden = false; aiRun('lplan', aiTask('learnplan', { subject: name, mission: { why: why, wantToBeAbleTo: want, leaveOutOrHowWeLikeToBeTaught: note }, startingAs: learnLevelTxt(level), minutesADay: mins, people: lrnPeople(sc) }), function (j) {
    var r = j.data || {}, plan = learnTxt(r.lessons, 40, 90);
    if (!plan.length) { rerender(); toast('The course plan didn’t come back. Try again.'); return; }
    var dup = lrnList(sc).filter(function (x) { return x.name.toLowerCase() === name.toLowerCase(); })[0]; if (dup) { closeSheet(); LEARN = dup.id; rerender(); return; }
    var t = { id: 'l' + uid(), name: name, level: level, note: note, mins: mins, mission: { why: why, want: want }, success: learnTxt(r.success, 3, 160), res: learnLinks(r.resources, 5), comm: learnLinks(r.communities, 3), gaps: String(r.gaps || '').slice(0, 200), records: [], known: [],
      kind: /^(sign|spoken|skill|knowledge)$/.test(r.kind || '') ? r.kind : 'knowledge', lang: /^[a-z]{2,3}(-[A-Za-z0-9]{2,4})?$/.test(r.lang || '') ? r.lang : '', about: String(r.about || '').slice(0, 300), plan: plan, by: lrnBy(), addedAt: new Date().toISOString() };
    lrnTouch('learn', t, sc); closeSheet(); LEARN = t.id; if (sc === 'us') SHV = 'learn'; rerender();
    if (sc === 'us') learnPush(shMe().name + ' started ' + name + ' in Learning. Lesson 1 is ready.', t.id);
    learnMake(t, 1, today());
  }); });
};
/* a subject started before missions existed, or a mission that changed */
ACT.learnMission = function (d) {
  var t = learnById(d.id); if (!t) return; var m = t.mission || {};
  sheet(sxHead('Why you’re learning ' + t.name) + textField('lm_why', learnScope(t) === 'me' ? 'Why do you want to learn it?' : 'Why do you two want to learn it?', m.why || '', 'e.g. to talk with a Deaf friend, a trip in May') + textField('lm_want', 'What do you want to be able to do?', m.want || '', 'e.g. hold a 5-minute conversation') + textField('lm_note', 'Anything to leave out, or how you like to learn?', t.note || '', 'e.g. skip grammar terms, lots of games') +
    '<p class="small muted">Lessons from here on follow this. ' + (t.res && t.res.length ? '' : 'Tally also searches for trusted sources and communities.') + '</p><div class="acts">' + aiBusyBtn('lres' + t.id, 'Save', 'learnMissionGo', { id: t.id, busy: 'Finding sources…' }) + '</div>');
};
ACT.learnMissionGo = function (d) {
  var t = learnById(d.id); if (!t) return; var why = val('lm_why').trim().slice(0, 240); if (!why) { toast('Say why you want to learn it.'); return; }
  var changed = !t.mission || t.mission.why !== why || t.mission.want !== val('lm_want').trim().slice(0, 240);
  t.mission = { why: why, want: val('lm_want').trim().slice(0, 240) }; t.note = val('lm_note').trim().slice(0, 200);
  if (changed && t.mission.why) { t.records = (t.records || []).concat([{ n: learnState(t).next - 1, title: 'Mission set', text: 'Why: ' + why + (t.mission.want ? ' Want to: ' + t.mission.want : ''), at: today() }]).slice(-40); }
  lrnTouch('learn', t);
  var fin = function () { closeSheet(); rerender(); toast('Saved. Lessons from here on follow it.'); };
  if (!changed && t.res && t.res.length) { fin(); return; }
  aiGate(function () { aiRun('lres' + t.id, aiTask('learnres', { subject: t.name, mission: learnMission(t), startedAs: learnLevelTxt(t.level), people: lrnPeople(learnScope(t)) }), function (j) {
    var r = j.data || {}, t2 = learnById(t.id); if (t2) { var su = learnTxt(r.success, 3, 160), re = learnLinks(r.resources, 5), co = learnLinks(r.communities, 3); if (su.length) t2.success = su; if (re.length) t2.res = re; if (co.length) t2.comm = co; t2.gaps = String(r.gaps || '').slice(0, 200); lrnTouch('learn', t2); }
    fin();
  }); });
};

/* ---------- making a lesson ---------- */
function learnMake(t, n, open) {
  var key = 'lmk' + t.id; if (AIB[key]) return Promise.resolve(); var lid = ('n' + t.id + '_' + n).slice(0, 40); if (lessonById(lid)) return Promise.resolve();
  AIB[key] = true; LEARNTRY[t.id + ':' + n] = true; rerender();
  var past = lessonsOf(t.id), recent = past.slice(-10), feels = past.filter(function (l) { return l.feel; }).slice(-3).map(function (l) { return 'Lesson ' + l.n + ': ' + ({ easy: 'too easy', ok: 'just right', hard: 'hard' }[l.feel] || l.feel); });
  var missed = []; recent.forEach(function (l) { lessonTally(l).missed.forEach(function (q) { missed.push({ lesson: l.n, question: q }); }); });
  return aiTask('lesson', { subject: t.name, mission: learnMission(t), startedAs: learnLevelTxt(t.level), minutes: t.mins || 5, kind: t.kind, lessonNumber: n, title: (t.plan || [])[n - 1] || '', outline: (t.plan || []).slice(0, 40),
    trustedResources: (t.res || []).map(function (x) { return { title: x.title, url: x.url }; }), covered: past.slice(-30).map(function (l) { return { n: l.n, title: l.title, learned: (l.items || []).map(function (i) { return i.term; }) }; }),
    quizQuestionsTheyGotWrong: missed.slice(-10), quizScores: recent.map(function (l) { var sc = lessonTally(l).score; return sc ? 'Lesson ' + l.n + ': ' + sc.right + ' of ' + sc.of : ''; }).filter(Boolean).slice(-4), alreadyKnow: (t.known || []).slice(-30), learningRecords: (t.records || []).slice(-12).map(function (x) { return x.text; }), howRecentLessonsFelt: feels, people: lrnPeople(learnScope(t)) }).then(function (j) {
    AIB[key] = false; var r = j.data || {}, S1 = function (x, k) { return String(x == null ? '' : x).slice(0, k); };
    var items = (Array.isArray(r.items) ? r.items : []).filter(function (i) { return i && i.term; }).slice(0, 8).map(function (i) { return { term: S1(i.term, 80), how: S1(i.how, 400), watch: S1(i.watch, 80), say: S1(i.say, 120) }; });
    var quiz = (Array.isArray(r.quiz) ? r.quiz : []).filter(function (q) { return q && q.q && Array.isArray(q.options) && q.options.length >= 2 && q.options.length <= 5 && +q.answer >= 0 && +q.answer < q.options.length && Math.floor(+q.answer) === +q.answer; }).slice(0, 8).map(function (q) { return { q: S1(q.q, 200), options: q.options.map(function (o) { return S1(o, 90); }), answer: +q.answer, why: S1(q.why, 240) }; });
    if (!items.length && !quiz.length && !learnTxt(r.review, 8, 200).length) { rerender(); return; }
    var src = learnLinks([r.source], 1)[0] || null, t2 = learnById(t.id);
    if (!lessonById(lid) && t2) {
      lrnTouch('lessons', { id: lid, topic: t.id, n: n, title: S1(r.title || (t.plan || [])[n - 1] || 'Lesson ' + n, 90), win: S1(r.win, 200), intro: S1(r.intro, 400), items: items, practice: learnTxt(r.practice, 5, 240), quiz: quiz, review: learnTxt(r.review, 8, 200), source: src, srcs: (j.sources || []).filter(function (x) { return x && /^https?:\/\//.test(x.url || ''); }).slice(0, 3).map(function (x) { return { title: S1(x.title || x.url, 80), url: S1(x.url, 300) }; }), tip: S1(r.tip, 300), open: open, done: '', at: new Date().toISOString() });
      if (r.record && r.record.text) { t2.records = (t2.records || []).concat([{ n: n - 1, title: S1(r.record.title || 'Learned', 80), text: S1(r.record.text, 400), at: today() }]).slice(-40); lrnTouch('learn', t2); }
    }
    rerender();
  }, function (e) { AIB[key] = false; LEARNERR = (e && e.message) || 'Couldn’t get the lesson.'; rerender(); });
}
var LEARNERR = '';
/* keep a lesson waiting: today's if there's none, or tomorrow's once today's is done. One try per lesson per visit. */
function learnEnsure(t) {
  if (t.paused) return; var s = learnState(t); if (s.cur || AIB['lmk' + t.id] || LEARNTRY[t.id + ':' + s.next]) return;
  try { if (!CLOUD.on() || !S.profile.aiOk) return; } catch (e) { return; }
  setTimeout(function () { var t2 = learnById(t.id); if (t2 && !learnState(t2).cur) learnMake(t2, s.next, s.doneToday ? addDays(today(), 1) : today()); }, 0);
}
ACT.learnGet = function (d) { var t = learnById(d.id); if (!t) return; aiGate(function () { var s = learnState(t); LEARNERR = ''; delete LEARNTRY[t.id + ':' + s.next]; if (!s.cur) learnMake(t, s.next, d.a === 'now' || !s.doneToday ? today() : addDays(today(), 1)); }); };
ACT.learnNow = function (d) { var t = learnById(d.id); if (!t) return; var s = learnState(t); if (s.cur) { s.cur.open = today(); lrnTouch('lessons', s.cur); rerender(); } else ACT.learnGet({ id: t.id, a: 'now' }); };

/* ---------- a subject's page ---------- */
function learnTopicPage(t) {
  var s = learnState(t), key = 'lmk' + t.id, m = t.mission || {}, nItems = s.ls.reduce(function (k, l) { return k + (l.done || (s.cur === l && s.open) ? (l.items || []).length : 0); }, 0);
  var h = '<button class="chip mt" data-act="learnGo">‹ All subjects</button><div class="glass pad tp-rise"><div class="flex" style="justify-content:space-between;flex-wrap:nowrap"><span><b class="trtitle">' + esc(t.name) + '</b><span class="small muted" style="display:block">' + esc([s.done.length + ' of about ' + s.total + ' lessons done', s.streak > 1 ? s.streak + ' days in a row' : '', t.paused ? 'Paused' : ''].filter(Boolean).join(' · ')) + '</span></span><button class="ibtn" data-act="learnMenu" data-id="' + t.id + '" aria-label="Subject options">' + TP.svg('more') + '</button></div>' +
    (s.total ? '<div class="trbar"><i style="width:' + Math.min(100, s.done.length / s.total * 100).toFixed(1) + '%"></i></div>' : '');
  if (m.why) h += '<div class="lsmission"><span class="small muted">Your why</span><div>' + esc(m.why) + '</div>' + ((t.success || []).length ? '<span class="small muted">You’ll be able to</span><ul>' + t.success.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : m.want ? '<span class="small muted">You want to</span><div>' + esc(m.want) + '</div>' : '') + '</div>';
  else h += '<div class="lsmission"><div class="small">Say why you’re learning this and lessons get tied to it, with trusted sources to learn from.</div><button class="tp-btn tp-sm mt" data-act="learnMission" data-id="' + t.id + '">Add your why</button></div>';
  h += '<div class="flex lstools">' + (nItems ? '<button class="chip" data-act="learnSheet" data-id="' + t.id + '" data-a="cheat">Cheat sheet (' + nItems + ')</button>' : '') + ((t.res || []).length || (t.comm || []).length ? '<button class="chip" data-act="learnSheet" data-id="' + t.id + '" data-a="src">Trusted sources</button>' : '') + ((t.records || []).length || (t.known || []).length ? '<button class="chip" data-act="learnSheet" data-id="' + t.id + '" data-a="rec">What you’ve learned</button>' : '') + '</div></div>';
  learnEnsure(t);
  if (s.cur && s.open) h += '<div class="tp-sect"><span>' + (s.cur.open && s.cur.open < today() ? 'Waiting for you' : 'Today’s lesson') + '</span></div>' + lessonHtml(t, s.cur, true);
  else if (s.cur) h += '<div class="glass pad mt lsdone"><b>Done for today ✓</b><p class="small" style="margin:4px 0 10px">Lesson ' + esc(s.cur.n) + (s.cur.title ? ', ' + esc(s.cur.title) + ',' : '') + ' comes tomorrow.</p><button class="tp-btn tp-ghost tp-sm" data-act="learnNow" data-id="' + t.id + '">Do it now</button></div>';
  else if (AIB[key]) h += '<div class="glass pad mt"><span class="tp-mk tp-sm"></span> Writing lesson ' + s.next + ' and checking it against your sources…</div>';
  else if (s.next > s.total && s.total) h += '<div class="glass pad mt"><b>You finished the course.</b><p class="small" style="margin:4px 0 10px">All ' + s.total + ' lessons done. You can keep going with new lessons that build on them.</p><button class="tp-btn tp-sm" data-act="learnGet" data-id="' + t.id + '" data-a="now">Keep going</button></div>';
  else h += '<div class="glass pad mt">' + (s.doneToday ? '<b>Done for today ✓</b><p class="small" style="margin:4px 0 10px">The next lesson comes tomorrow.</p>' : '<p class="small" style="margin:0 0 10px">' + (LEARNERR ? esc(LEARNERR) : 'Lesson ' + s.next + ' is ready to load.') + '</p>') + '<button class="tp-btn tp-sm' + (s.doneToday ? ' tp-ghost' : '') + '" data-act="learnGet" data-id="' + t.id + '" data-a="now">' + (s.doneToday ? 'Do the next one now' : 'Get lesson ' + s.next) + '</button></div>';
  if (s.done.length) h += '<div class="tp-sect"><span>Past lessons</span></div><div class="glass">' + s.done.slice().reverse().map(function (l) { return '<button class="tp-row" data-act="lessonOpen" data-id="' + l.id + '"><span class="lsnum">' + esc(l.n) + '</span><span class="tp-t"><b>' + esc(l.title) + '</b><span>' + esc([shortDate(String(l.done).slice(0, 10)), (function (sc) { return sc ? 'quiz ' + sc.right + '/' + sc.of : ''; })(lessonTally(l).score), { easy: 'felt easy', ok: 'felt right', hard: 'felt hard' }[l.feel] || '', (l.items || []).length ? (l.items || []).map(function (i) { return i.term; }).slice(0, 4).join(', ') : 'review'].filter(Boolean).join(' · ')) + '</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>'; }).join('') + '</div>';
  var from = s.cur ? +s.cur.n : s.next - 1, up = (t.plan || []).slice(from, from + 30);
  if (up.length) h += '<details class="glass pad mt lsplan"><summary><b>What’s coming</b> <span class="small muted">' + up.length + ' more planned</span></summary><ol class="small" start="' + (from + 1) + '">' + up.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol></details>';
  return h;
}
function lessonHtml(t, l, live) {
  var yt = function (q) { return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q); }, known = t.known || [], qr = lessonAnswers(l), solo = learnScope(t) === 'me';
  var h = '<div class="glass pad lesson" id="ls_' + l.id + '"><div class="lshead"><span class="lsnum">' + esc(l.n) + '</span><b>' + esc(l.title) + '</b></div>' + (l.win ? '<div class="lswin"><span class="small muted">Today’s win</span>' + esc(l.win) + '</div>' : '') + (l.intro ? '<p class="small" style="margin:8px 0 4px">' + esc(l.intro) + '</p>' : '');
  h += (l.items || []).map(function (i, k) {
    var w = i.watch || (t.kind === 'sign' ? t.name + ' sign for ' + i.term : ''), kn = known.indexOf(i.term) >= 0;
    return '<div class="lsitem"><b>' + esc(i.term) + '</b><p>' + esc(i.how) + '</p><div class="flex">' + (w ? '<a class="chip" href="' + esc(yt(w)) + '" target="_blank" rel="noopener">▶ Watch it</a>' : '') + (i.say && t.lang ? '<button class="chip" data-act="lessonSay" data-id="' + l.id + '" data-a="' + k + '">🔊 Hear it</button>' : '') + (live || kn ? '<button class="chip' + (kn ? ' on' : '') + '" data-act="lessonKnow" data-id="' + l.id + '" data-a="' + k + '">' + (kn ? '✓ Knew this' : solo ? 'I knew this' : 'We knew this') + '</button>' : '') + '</div></div>';
  }).join('');
  if (l.practice && l.practice.length) h += '<label class="tp-label">' + (solo ? 'Practise' : 'Practise together') + '</label><ol class="lsol">' + l.practice.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>';
  if (l.quiz && l.quiz.length) h += '<label class="tp-label">Quiz, from memory</label>' + l.quiz.map(function (q, k) {
    var got = qr[k], ans = got != null;
    return '<div class="lsq"><div class="lsqq">' + (k + 1) + '. ' + esc(q.q) + '</div><div class="lsqo">' + q.options.map(function (o, i) { return '<button class="lsopt' + (ans ? (i === q.answer ? ' right' : i === got ? ' wrong' : ' dim') : '') + '"' + (ans ? ' disabled' : ' data-act="lessonQuiz" data-id="' + l.id + '" data-a="' + k + '" data-b="' + i + '"') + '>' + esc(o) + '</button>'; }).join('') + '</div>' + (ans ? '<div class="small lsqw">' + (got === q.answer ? '✓ ' : '✕ ') + esc(q.why || '') + '</div>' : '') + '</div>';
  }).join('');
  if (l.review && l.review.length) h += '<label class="tp-label">' + ((l.items || []).length ? 'Quick review' : 'Review') + '</label><ul class="lsol">' + l.review.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
  if (l.tip) h += '<div class="solid small" style="margin-top:8px"><b>Tip:</b> ' + esc(l.tip) + '</div>';
  if (l.source) h += '<p class="small" style="margin:10px 0 0"><b>Go deeper:</b> <a href="' + esc(l.source.url) + '" target="_blank" rel="noopener">' + esc(l.source.title) + '</a>' + (l.source.use ? '. ' + esc(l.source.use) : '') + '</p>';
  if (l.srcs && l.srcs.length) h += '<p class="small muted" style="margin:6px 0 0">Checked against: ' + l.srcs.map(function (x) { return '<a href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.title) + '</a>'; }).join(', ') + '</p>';
  if (t.kind === 'sign') h += '<p class="small muted" style="margin:8px 0 0">Written descriptions of signs are a guide. Watch the video for the exact handshape and movement.</p>';
  h += '<div class="lsask"><label class="tp-label" for="la_' + l.id + '">Stuck or curious? Ask about this lesson</label>' + (l.qa || []).map(function (x) { return '<div class="lsqa"><b>' + esc(x.q) + '</b><p>' + esc(x.a) + (x.src ? ' <a href="' + esc(x.src.url) + '" target="_blank" rel="noopener">' + esc(x.src.title) + '</a>' : '') + '</p></div>'; }).join('') +
    '<div class="flex" style="flex-wrap:nowrap"><input class="tp-input" id="la_' + l.id + '" placeholder="e.g. Is this sign the same everywhere?" maxlength="200">' + aiBusyBtn('lask' + l.id, 'Ask', 'lessonAsk', { id: l.id }) + '</div></div>';
  if (live) {
    var left = (l.quiz || []).filter(function (q, k) { return qr[k] == null; }).length;
    h += '<div class="lsfeel"><b>Done? How did it feel?</b><div class="flex">' + [['easy', 'Too easy'], ['ok', 'Just right'], ['hard', 'Hard']].map(function (f) { return '<button class="tp-btn tp-sm' + (f[0] === 'ok' ? '' : ' tp-ghost') + '" data-act="lessonDone" data-id="' + l.id + '" data-a="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div><span class="small muted">' + (left ? 'Try the quiz first: ' + left + ' question' + (left === 1 ? '' : 's') + ' left. ' : '') + (solo ? 'One tap marks it done. ' : 'One tap marks it done for both of you. ') + 'The next lesson adjusts to how it felt and what you missed.</span></div>';
  }
  return h + '</div>';
}
ACT.lessonSay = function (d) { var l = lessonById(d.id), t = l && learnById(l.topic), i = l && (l.items || [])[+d.a]; if (!i || !t) return; try { var u = new SpeechSynthesisUtterance(i.say); u.lang = t.lang; u.rate = 0.85; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { toast('This phone can’t read that aloud.'); } };
/* repaint a lesson where it's showing: on the page, or in the past-lesson sheet */
function lessonRepaint(l) { var t = learnById(l.topic), el = document.getElementById('ls_' + l.id); if (!t || !el) { rerender(); return; } var inSheet = !!(el.closest && el.closest('#sheet')), ask = document.getElementById('la_' + l.id), keep = ask ? ask.value : ''; if (!inSheet) { rerender(); ask = document.getElementById('la_' + l.id); if (ask && keep) ask.value = keep; return; } el.outerHTML = lessonHtml(t, l, false); ask = document.getElementById('la_' + l.id); if (ask && keep) ask.value = keep; }
/* Quiz answers are their own shared items, one per question, so a tap never rewrites the lesson itself: a phone that
   hasn't yet heard the lesson was marked done can't undo that. Lessons from before this kept answers on the lesson
   (l.qr); those still count. */
function lessonAnswers(l) { var out = {}, old = l.qr || {}; Object.keys(old).forEach(function (k) { out[k] = old[k]; }); lrnQr(lessonScope(l)).forEach(function (a) { if (a.lesson === l.id && out[a.k] == null) out[a.k] = a.pick; }); return out; }
function lessonTally(l) { var qr = lessonAnswers(l), right = 0, of = 0, missed = []; (l.quiz || []).forEach(function (q, k) { if (qr[k] == null) return; of++; if (qr[k] === q.answer) right++; else missed.push(q.q); }); return { score: of ? { right: right, of: of } : null, missed: missed.slice(0, 6) }; }
function lessonScore(l) { var x = lessonTally(l); l.score = x.score; l.missed = x.missed; }
ACT.lessonQuiz = function (d) {
  var l = lessonById(d.id), k = +d.a; if (!l || !(l.quiz || [])[k] || lessonAnswers(l)[k] != null) return;
  lrnTouch('lessonqr', { id: (l.id + '_q' + k).slice(0, 40), lesson: l.id, k: k, pick: +d.b, by: lrnBy() }, lessonScope(l));
  if (l.done) { var was = JSON.stringify([l.score || null, l.missed || []]); lessonScore(l); if (JSON.stringify([l.score || null, l.missed || []]) !== was) lrnTouch('lessons', l); }
  lessonRepaint(l);
};
ACT.lessonKnow = function (d) { var l = lessonById(d.id), t = l && learnById(l.topic), i = l && (l.items || [])[+d.a]; if (!i || !t) return; t.known = t.known || []; var k = t.known.indexOf(i.term); if (k >= 0) t.known.splice(k, 1); else t.known = t.known.concat([i.term]).slice(-60); lrnTouch('learn', t); lessonRepaint(l); if (k < 0) toast('Noted. Lessons won’t teach “' + i.term + '” as new.'); };
ACT.lessonAsk = function (d) {
  var l = lessonById(d.id), t = l && learnById(l.topic), el = document.getElementById('la_' + d.id), q = el ? el.value.trim().slice(0, 200) : ''; if (!l || !t) return; if (!q) { toast('Type your question first.'); return; }
  aiGate(function () { var key = 'lask' + l.id; AIB[key] = true; lessonRepaint(l);
    aiTask('lessonask', { subject: t.name, mission: learnMission(t), startedAs: learnLevelTxt(t.level), lesson: { number: l.n, title: l.title, taught: (l.items || []).map(function (i) { return { term: i.term, how: i.how }; }) }, communities: (t.comm || []).map(function (c) { return { title: c.title, url: c.url }; }), question: q, people: lrnPeople(learnScope(t)), askedBy: lrnPeople(learnScope(t))[0] }).then(function (j) {
      AIB[key] = false; var r = j.data || {}, l2 = lessonById(l.id); if (!l2) return; var a = String(r.answer || '').slice(0, 900); if (!a) { lessonRepaint(l2); toast('No answer came back. Try again.'); return; }
      l2.qa = (l2.qa || []).concat([{ q: q, a: a, by: lrnBy(), src: learnLinks([r.source], 1)[0] || null }]).slice(-8); lrnTouch('lessons', l2); var box = document.getElementById('la_' + l.id); if (box) box.value = ''; lessonRepaint(l2);
    }, function (e) { AIB[key] = false; lessonRepaint(l); toast(e.message); });
  });
};
ACT.lessonDone = function (d) {
  var l = lessonById(d.id), t = l && learnById(l.topic); if (!l || !t || l.done) return;
  l.done = today(); l.doneBy = lrnBy(); l.feel = /^(easy|ok|hard)$/.test(d.a) ? d.a : 'ok'; lessonScore(l); lrnTouch('lessons', l); rerender();
  var s = learnState(t); toast('Lesson ' + l.n + ' done' + (l.score ? ', quiz ' + l.score.right + ' of ' + l.score.of : '') + (s.streak > 1 ? '. ' + s.streak + ' days in a row.' : '.') + ' The next one comes tomorrow.');
  try { if (CLOUD.on() && S.profile.aiOk && !s.cur) learnMake(t, s.next, addDays(today(), 1)); } catch (e) {}
};
ACT.lessonOpen = function (d) { var l = lessonById(d.id), t = l && learnById(l.topic); if (!l || !t) return; sheet(sxHead('Lesson ' + l.n) + lessonHtml(t, l, false)); };
/* the reference side: a cheat sheet from the lessons, the trusted sources, and the learning records */
ACT.learnSheet = function (d) {
  var t = learnById(d.id); if (!t) return; var s = learnState(t), yt = function (q) { return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q); };
  if (d.a === 'cheat') {
    var ls = s.ls.filter(function (l) { return (l.done || (s.cur === l && s.open)) && (l.items || []).length; });
    sheet(sxHead(t.name + ' cheat sheet') + '<input class="tp-input" id="lc_q" placeholder="Find…" autocomplete="off" style="margin-bottom:10px">' + ls.map(function (l) { return '<div class="lcgrp"><label class="tp-label">' + l.n + '. ' + esc(l.title) + '</label>' + l.items.map(function (i) { var w = i.watch || (t.kind === 'sign' ? t.name + ' sign for ' + i.term : ''); return '<div class="lcrow" data-find="' + esc((i.term + ' ' + i.how).toLowerCase()) + '"><b>' + esc(i.term) + '</b> ' + esc(i.how) + (w ? ' <a href="' + esc(yt(w)) + '" target="_blank" rel="noopener">▶</a>' : '') + '</div>'; }).join('') + '</div>'; }).join('') + '<p class="small muted">Everything from the lessons you’ve done, in one place.</p>');
    return;
  }
  if (d.a === 'src') {
    var row = function (x) { return '<div class="lcrow"><a href="' + esc(x.url) + '" target="_blank" rel="noopener"><b>' + esc(x.title) + '</b></a>' + (x.use ? '<br>' + esc(x.use) : '') + '</div>'; };
    sheet(sxHead('Trusted sources') + ((t.res || []).length ? '<label class="tp-label">To learn from</label>' + t.res.map(row).join('') : '') + ((t.comm || []).length ? '<label class="tp-label">People to practise with and ask</label>' + t.comm.map(row).join('') : '') + (t.gaps ? '<p class="small muted">Not found yet: ' + esc(t.gaps) + '</p>' : '') + '<p class="small muted">Found by web search when the course was planned. Lessons are checked against these.</p>');
    return;
  }
  sheet(sxHead('What you’ve learned') + ((t.records || []).length ? t.records.slice().reverse().map(function (r) { return '<div class="lcrow"><b>' + esc(r.title) + '</b>' + (r.n ? ' <span class="small muted">after lesson ' + r.n + '</span>' : '') + '<br>' + esc(r.text) + '</div>'; }).join('') : '') + ((t.known || []).length ? '<label class="tp-label">Already knew</label><p class="small">' + esc(t.known.join(', ')) + '</p>' : '') + '<p class="small muted">Records are added when you show you’ve got something: quiz results, a mistake corrected, or things you already knew. They steer what comes next.</p>');
};
document.addEventListener('input', function (e) { var el = e.target; if (!el || el.id !== 'lc_q') return; var q = el.value.toLowerCase().trim(); Array.prototype.forEach.call(document.querySelectorAll('.lcrow[data-find]'), function (r) { r.style.display = !q || r.getAttribute('data-find').indexOf(q) >= 0 ? '' : 'none'; }); });
ACT.learnMenu = function (d) {
  var t = learnById(d.id); if (!t) return; var me = learnScope(t) === 'me', them = ''; try { if (learnOn()) them = shThem().name; } catch (e) {}
  var move = me ? (learnOn() ? '<button class="tp-btn tp-ghost" data-act="learnMove" data-id="' + t.id + '" data-label="Learn it together' + (them ? ' with ' + esc(them) : '') + '">Learn it together' + (them ? ' with ' + esc(them) : '') + '</button>' : '') : '<button class="tp-btn tp-ghost" data-act="learnMove" data-id="' + t.id + '" data-label="Move to just me">Move to just me</button>';
  sheet(sxHead(t.name) + '<div class="small muted" style="margin-bottom:10px">' + esc('Started as ' + learnLevelTxt(t.level) + ' · about ' + (t.mins || 5) + ' minutes a day' + (t.note ? ' · ' + t.note : '')) + '</div>' +
    '<div class="acts" style="flex-wrap:wrap"><button class="tp-btn tp-ghost" data-act="learnMission" data-id="' + t.id + '">' + (t.mission && t.mission.why ? (me ? 'Change my why' : 'Change our why') : (me ? 'Add my why' : 'Add our why')) + '</button><button class="tp-btn tp-ghost" data-act="learnPause" data-id="' + t.id + '">' + (t.paused ? 'Resume daily lessons' : 'Pause daily lessons') + '</button>' + move + '<button class="tp-btn tp-ghost" data-act="learnDel" data-id="' + t.id + '" data-label="Delete subject">Delete subject</button></div><p class="small muted">Pausing stops the daily note for this subject. Your past lessons stay.' +
    (me ? (learnOn() ? ' Learning it together moves the subject, its lessons and your progress into Together.' : '') : ' Moving it to just you takes the subject, its lessons and the progress out of Together for both of you and into your own Learn.') + '</p>');
};
ACT.learnPause = function (d) { var t = learnById(d.id); if (!t) return; t.paused = !t.paused; lrnTouch('learn', t); closeSheet(); rerender(); toast(t.paused ? 'Paused. No daily note for ' + t.name + '.' : 'Back on. Daily lessons for ' + t.name + '.'); };
ACT.learnDel = function (d, el) { armDelete(el, function () { var t = learnById(d.id); if (!t) return; var sc = learnScope(t); lessonsOf(t.id).forEach(function (l) { lessonDrop(l, sc); }); t.del = true; lrnTouch('learn', t, sc); LEARN = null; closeSheet(); rerender(); toast('Deleted ' + t.name + '.'); }); };
/* move a subject between your own Learn and Together, with its lessons, quiz answers and progress. The copies are
   written first and the originals removed after, so nothing is lost if this stops halfway. */
ACT.learnMove = function (d, el) { armDelete(el, function () {
  var t = learnById(d.id); if (!t) return; var from = learnScope(t), to = from === 'me' ? 'us' : 'me';
  if (to === 'us' && !learnOn()) { toast('Link with your partner in Together first.'); return; }
  if (lrnList(to).some(function (x) { return x.name.toLowerCase() === t.name.toLowerCase(); })) { toast((to === 'us' ? 'Together already has ' : 'You already have ') + t.name + '.'); return; }
  var cp = function (x) { var c = JSON.parse(JSON.stringify(x)); delete c.del; return c; };
  var ls = lessonsOf(t.id), ids = {}; ls.forEach(function (l) { ids[l.id] = 1; });
  var qr = lrnQr(from).filter(function (a) { return ids[a.lesson]; }), t2 = cp(t); t2.by = lrnBy();
  lrnTouch('learn', t2, to); ls.forEach(function (l) { lrnTouch('lessons', cp(l), to); }); qr.forEach(function (a) { lrnTouch('lessonqr', cp(a), to); });
  ls.forEach(function (l) { lessonDrop(l, from); }); var gone = cp(t); gone.del = true; lrnTouch('learn', gone, from);
  closeSheet(); LEARN = t2.id; if (to === 'me') VIEW = 'learn'; else { VIEW = 'together'; SHV = 'learn'; }
  render(); window.scrollTo(0, 0); learnSoloSoon();
  if (to === 'us') { toast(t.name + ' is in Together now.'); try { learnPush(shMe().name + ' shared ' + t.name + ' in Learning.', t2.id); } catch (e) {} }
  else toast(t.name + ' is yours alone now.');
}); };

/* ---------- Home: today's lesson, until it's done ---------- */
var _home50 = PAGES.home;
PAGES.home = function () {
  var h = _home50.apply(this, arguments);
  var due = lrnAll().filter(function (t) { return !t.paused; }).map(function (t) { return { t: t, s: learnState(t) }; }).filter(function (x) { return x.s.cur && x.s.open; });
  if (!due.length) return h;
  var card = due.slice(0, 3).map(function (x) { return '<button class="glass pad lshome" data-act="learnGo" data-id="' + x.t.id + '"><span class="tp-tile">' + TP.svg('book') + '</span><span class="grow"><b>' + (x.s.cur.open && x.s.cur.open < today() ? 'Lesson waiting: ' : 'Today’s lesson: ') + esc(x.t.name) + '</b><span class="small muted" style="display:block">Lesson ' + esc(x.s.cur.n) + (x.s.cur.title ? ': ' + esc(x.s.cur.title) : '') + ' · about ' + esc(x.t.mins || 5) + ' min</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>'; }).join('');
  var at = h.indexOf('<div class="tp-sect"><span>Checking forecast'); return at >= 0 ? h.slice(0, at) + card + h.slice(at) : card + h;
};


/* ====================================================================
   Random days each month (Together › Calendar)
   "Portuguese-only day at home", a no-spend day, a date night: say how many a month and Tally picks the
   days. They go on the shared calendar with "Remind us" on, so you both get a note the evening before
   and that morning. Picks come from the set's id and the month, so both phones land on the same days.
   ==================================================================== */
function randRng(str) { var h = 1779033703 ^ str.length; for (var i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; } var a = h >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function randDays(set, ym, after) {
  var y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1, last = new Date(y, m + 1, 0).getDate(), all = [], ok = function (d) { var w = parseD(d).getDay(); return set.days === 'wd' ? w >= 1 && w <= 5 : set.days === 'we' ? w === 0 || w === 6 : true; };
  for (var i = 1; i <= last; i++) { var d = ym + '-' + pad(i); if (ok(d)) all.push(d); }
  var cand = all.filter(function (d) { return d > after; }); if (!cand.length) return [];
  var want = Math.min(cand.length, cand.length === all.length ? set.n : Math.max(1, Math.round(set.n * cand.length / all.length)));
  var rnd = randRng(set.id + ':' + ym + ':' + (set.salt || 0)), sh = cand.slice(); for (var k = sh.length - 1; k > 0; k--) { var j = Math.floor(rnd() * (k + 1)), tmp = sh[k]; sh[k] = sh[j]; sh[j] = tmp; }
  var out = []; sh.forEach(function (d) { if (out.length < want && !out.some(function (o) { return Math.abs(daysBetween(o, d)) <= 1; })) out.push(d); });
  sh.forEach(function (d) { if (out.length < want && out.indexOf(d) < 0) out.push(d); }); /* not enough spread-out days left */
  return out.sort();
}
function randPlans(set, from) { return shLive('plans').filter(function (p) { return p.rand === set.id && (!from || p.date >= from); }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }); }
function randEnsure() {
  if (!learnOn()) return; var td = today(), ym = td.slice(0, 7), next = ymd(new Date(parseD(td).getFullYear(), parseD(td).getMonth() + 1, 1)).slice(0, 7), made = 0;
  shLive('rand').forEach(function (set) {
    if (set.off) return; var months = [ym].concat(+td.slice(8) >= 24 ? [next] : []), ch = false; set.months = set.months || {};
    months.forEach(function (mo) {
      if (set.months[mo + ':' + (set.salt || 0)]) return; var after = mo === ym ? td : addDays(mo + '-01', -1);
      randDays(set, mo, after).forEach(function (d) { var id = ('p' + set.id + d.replace(/-/g, '').slice(2) + (set.salt || '')).slice(0, 40); if (!shLive('plans').some(function (p) { return p.id === id; })) { shTouch('plans', { id: id, by: set.by, addedAt: new Date().toISOString(), title: set.title, date: d, time: '', who: '', rep: '', note: 'Picked at random by Tally.', remind: true, rand: set.id }); made++; } });
      set.months[mo + ':' + (set.salt || 0)] = 1; ch = true;
    });
    if (ch) shTouch('rand', set);
  });
  return made;
}
setTimeout(function () { try { if (randEnsure()) rerender(); } catch (e) {} }, 7000);
function randHtml() {
  var sets = shLive('rand'), td = today();
  var h = '<div class="tp-sect"><span>Random days each month</span><span class="sp"></span><button data-act="randAdd">+ Add</button></div>';
  if (!sets.length) return h + '<div class="glass pad"><p class="small" style="margin:0 0 10px">Like a Portuguese-only day at home, a no-spend day or a surprise date night. Say how many a month and Tally picks the days, puts them on the calendar and reminds you both.</p><button class="tp-btn tp-sm" data-act="randAdd">Set one up</button></div>';
  return h + '<div class="glass">' + sets.map(function (s) { var up = randPlans(s, td).slice(0, 8); return '<button class="tp-row" data-act="randOpen" data-id="' + s.id + '"><span class="tp-tile">🎲</span><span class="tp-t"><b>' + esc(s.title) + '</b><span>' + esc(s.off ? 'Paused' : s.n + ' a month' + (s.days === 'wd' ? ', weekdays' : s.days === 'we' ? ', weekends' : '') + (up.length ? ' · next: ' + up.map(function (p) { return shortDate(p.date); }).join(', ') : '')) + '</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>'; }).join('') + '</div>';
}
ACT.randAdd = function () {
  sheet(sxHead('Random days each month') + textField('rd_title', 'What happens on those days?', '', 'e.g. Portuguese-only day at home') +
    '<div class="chips trchips">' + ['Portuguese-only day at home', 'No-spend day', 'Date night', 'Phone-free evening'].map(function (x) { return '<button type="button" class="chip" data-act="randPick" data-a="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div>' +
    '<label class="tp-label">How many a month?</label>' + seg('rd_n', [['2', '2'], ['3', '3'], ['4', '4'], ['6', '6'], ['8', '8']], '4') +
    '<label class="tp-label">Which days can it pick?</label>' + seg('rd_days', [['any', 'Any day'], ['wd', 'Weekdays'], ['we', 'Weekends']], 'any') +
    '<p class="small muted">Tally picks new days every month, spread out, and adds them to your shared calendar. You both get a notification the evening before and that morning.</p><div class="acts"><button class="tp-btn" data-act="randSave">Pick our days</button></div>');
};
ACT.randPick = function (d) { var el = document.getElementById('rd_title'); if (el) el.value = d.a; };
ACT.randSave = function () {
  var title = val('rd_title').trim().slice(0, 80); if (!title) { toast('What happens on those days?'); return; }
  var set = { id: 'r' + uid(), title: title, n: +val('rd_n') || 4, days: val('rd_days') || 'any', months: {}, salt: 0, by: SH.cfg.me, addedAt: new Date().toISOString() };
  shTouch('rand', set); randEnsure(); closeSheet(); rerender();
  var got = randPlans(set, today());
  toast(got.length ? 'Picked ' + got.map(function (p) { return shortDate(p.date); }).join(', ') + '. They’re on the calendar.' : 'Nothing left to pick this month. Next month’s days get picked near the end of this one.');
  learnPush(shMe().name + ' set up random days: ' + title + (got.length ? ' (' + got.map(function (p) { return shortDate(p.date); }).join(', ') + ')' : '') + '.', '', 'plans');
};
ACT.randOpen = function (d) {
  var s = shLive('rand').filter(function (x) { return x.id === d.id; })[0]; if (!s) return; var up = randPlans(s, today());
  sheet(sxHead(s.title) + '<p class="small muted" style="margin-top:0">' + s.n + ' a month' + (s.days === 'wd' ? ', weekdays only' : s.days === 'we' ? ', weekends only' : '') + '. New days are picked near the end of each month.</p>' +
    (up.length ? '<div class="glass">' + up.map(function (p) { return '<div class="tp-row static"><span class="tp-t"><b>' + dowDate(p.date) + '</b></span></div>'; }).join('') + '</div>' : '<div class="empty">No days left this month.</div>') +
    '<div class="acts" style="flex-wrap:wrap"><button class="tp-btn tp-ghost" data-act="randDel" data-id="' + s.id + '" data-label="Delete">Delete</button><button class="tp-btn tp-ghost" data-act="randOff" data-id="' + s.id + '">' + (s.off ? 'Resume' : 'Pause') + '</button><button class="tp-btn" data-act="randAgain" data-id="' + s.id + '">Pick different days</button></div>');
};
function randClear(s) { randPlans(s, addDays(today(), 1)).forEach(function (p) { p.del = true; shTouch('plans', p); }); }
ACT.randAgain = function (d) { var s = shLive('rand').filter(function (x) { return x.id === d.id; })[0]; if (!s) return; randClear(s); s.salt = (+s.salt || 0) + 1; s.off = false; shTouch('rand', s); randEnsure(); closeSheet(); rerender(); var got = randPlans(s, addDays(today(), 1)); toast(got.length ? 'New days: ' + got.map(function (p) { return shortDate(p.date); }).join(', ') + '.' : 'No days left to pick this month.'); };
ACT.randOff = function (d) { var s = shLive('rand').filter(function (x) { return x.id === d.id; })[0]; if (!s) return; s.off = !s.off; if (s.off) randClear(s); else { s.salt = (+s.salt || 0) + 1; } shTouch('rand', s); if (!s.off) randEnsure(); closeSheet(); rerender(); toast(s.off ? 'Paused. The days ahead came off the calendar.' : 'Back on.'); };
ACT.randDel = function (d, el) { armDelete(el, function () { var s = shLive('rand').filter(function (x) { return x.id === d.id; })[0]; if (!s) return; randClear(s); s.del = true; shTouch('rand', s); closeSheet(); rerender(); toast('Deleted. The days ahead came off the calendar.'); }); };

/* ====================================================================
   Together's tab bar: one row of seven, icon over label, everyday things first and the fun ones after a divider.
   Rebuilt here, last, from the tabs the earlier layers made, so their counts carry over.
   ==================================================================== */
TP.icons.cart = '<path d="M3 4h2.5l2.2 11h10.6L20 7H7"/><circle cx="9.5" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>';
var TGTABS = [['money', 'Money', 'receipt'], ['plans', 'Calendar', 'calendar'], ['shop', 'Shop', 'cart'], ['todo', 'To-do', 'check'], ['music', 'Music', 'music'], ['trips', 'Trips', 'plane'], ['learn', 'Learn', 'book']];
var _together51 = PAGES.together;
PAGES.together = function () {
  var h = _together51.apply(this, arguments), at = h.indexOf('<div class="seg shtabs" role="tablist">'); if (at < 0) return h;
  var end = h.indexOf('</div>', at) + 6, old = h.slice(at, end), cnt = {}, has = {};
  old.replace(/<button role="tab"[^>]*data-a="([a-z]+)"[^>]*>([\s\S]*?)<\/button>/g, function (m, a, inner) { has[a] = 1; var c = /<i class="cnt">([^<]*)<\/i>/.exec(inner); if (c) cnt[a] = c[1]; return m; });
  try { var due = shLive('learn').filter(function (t) { if (t.paused) return false; var s = learnState(t); return s.cur && s.open; }).length; if (due) cnt.learn = due; } catch (e) {}
  var nav = '<div class="tgnav" role="tablist">' + TGTABS.filter(function (t) { return has[t[0]]; }).map(function (t, i, list) {
    var on = SHV === t[0] || (t[0] === 'money' && !list.some(function (x) { return x[0] === SHV; }));
    return (t[0] === 'music' || (t[0] === 'trips' && !has.music) || (t[0] === 'learn' && !has.music && !has.trips) ? '<i class="tgsep"></i>' : '') + '<button role="tab" aria-selected="' + on + '" class="' + (on ? 'on' : '') + '" data-act="shTab" data-a="' + t[0] + '"><span class="tgic">' + TP.svg(t[2]) + (cnt[t[0]] ? '<i class="cnt">' + esc(cnt[t[0]]) + '</i>' : '') + '</span><span class="tglb">' + t[1] + '</span></button>';
  }).join('') + '</div>';
  h = h.slice(0, at) + nav + h.slice(end);
  if (SHV === 'plans') h += randHtml();
  return h;
};
var _goHash51 = goHash;
goHash = function (h) { var m = /^#?together\/(plans|shop|todo|money)$/.exec(String(h || '')); if (m) { try { closeSheet(); } catch (e) {} SHV = m[1]; VIEW = 'together'; render(); window.scrollTo(0, 0); if (SH.on()) SH.pull(); return; } return _goHash51.apply(this, arguments); };

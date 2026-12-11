/* ====================================================================
   Learning (Together › book tab)
   Tell Tally what the two of you want to learn. It plans a course and gives one short lesson a day to
   practise together, with a note each evening. The next lesson unlocks when you mark today's done, and
   arrives the next day, so nothing piles up. Past lessons stay listed under each subject.
   Shared data (Together doc): learn (subjects, with the course outline) and lessons. A lesson's id is
   built from its subject and number, so two phones making the same lesson can't create two.
   ==================================================================== */
TP.icons.book = '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11M9 8h6"/>';
var LEARN = null, LEARNTRY = {};
function learnOn() { return typeof SH !== 'undefined' && SH.on() && SH.doc && shLive('people').length; }
function learnById(id) { return shLive('learn').filter(function (t) { return t.id === id; })[0] || null; }
function lessonsOf(tid) { return shLive('lessons').filter(function (l) { return l.topic === tid; }).sort(function (a, b) { return (+a.n || 0) - (+b.n || 0); }); }
function lessonById(id) { return shLive('lessons').filter(function (l) { return l.id === id; })[0] || null; }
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
  return h.slice(0, end) + (t ? learnTopicPage(t) : learnPage());
};
var _shTab50 = ACT.shTab;
ACT.shTab = function (d) { if (d.a !== 'learn') LEARN = null; return _shTab50.apply(this, arguments); };
var _goHash50 = goHash;
goHash = function (h) { var m = /^#?together\/learn(?:\/([a-z0-9]+))?$/.exec(String(h || '')); if (m) { try { closeSheet(); } catch (e) {} SHV = 'learn'; LEARN = m[1] || null; VIEW = 'together'; render(); window.scrollTo(0, 0); if (SH.on()) SH.pull(); return; } return _goHash50.apply(this, arguments); };
ACT.learnGo = function (d) { closeSheet(); SHV = 'learn'; LEARN = d.id || null; VIEW = 'together'; render(); window.scrollTo(0, 0); };

function learnHourTxt() { var p = S.profile.push || {}, x = p.learnHour == null ? 19 : +p.learnHour; return (x % 12 || 12) + (x < 12 ? ' AM' : ' PM'); }
function learnPage() {
  var list = shLive('learn').sort(function (a, b) { return (a.addedAt || '') < (b.addedAt || '') ? -1 : 1; }), p = S.profile.push || {}, noteOn = typeof PUSH !== 'undefined' && PUSH.ok && PUSH.ok() && PUSH.here && PUSH.here() && p.learn !== false;
  var h = '<div class="glass pad tp-rise"><b>Learn something together</b><p class="small muted" style="margin:4px 0 0">One short lesson a day to practise with each other. ' + (noteOn ? 'Your daily lesson note comes at ' + learnHourTxt() + '.' : 'Turn on notifications (Settings) to get the daily lesson note at ' + learnHourTxt() + '.') + ' The next lesson unlocks when you mark today’s done.</p></div>';
  if (list.length) h += '<div class="glass mt">' + list.map(function (t) {
    var s = learnState(t), sub = t.paused ? 'Paused' : s.cur && s.open ? 'Today: Lesson ' + s.cur.n + (s.cur.title ? ', ' + s.cur.title : '') : s.doneToday ? 'Done today ✓ Next one tomorrow' : s.cur ? 'Next lesson ' + shortDate(s.cur.open) : 'Next lesson ready to load';
    return '<button class="tp-row" data-act="learnGo" data-id="' + t.id + '"><span class="tp-tile">' + TP.svg('book') + '</span><span class="tp-t"><b>' + esc(t.name) + '</b><span>' + esc(sub) + (s.streak > 1 ? ' · ' + s.streak + ' days in a row' : '') + '</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>';
  }).join('') + '</div>';
  return h + '<button class="tp-btn tp-block mt" data-act="learnAdd">+ Learn something new</button>';
}

/* ---------- adding a subject: plan the course, then the first lesson ---------- */
ACT.learnAdd = function (d) {
  var have = shLive('learn').map(function (t) { return t.name.toLowerCase(); }), ideas = ['American Sign Language', 'Spanish', 'Portuguese', 'Guitar chords', 'Cooking basics', 'Wine tasting'].filter(function (x) { return have.indexOf(x.toLowerCase()) < 0; });
  sheet(sxHead('Learn something new') + textField('ln_name', 'What do you want to learn?', (d && d.a) || '', 'e.g. American Sign Language') +
    '<div class="chips trchips">' + ideas.slice(0, 5).map(function (x) { return '<button type="button" class="chip" data-act="learnPick" data-a="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div>' +
    '<label class="tp-label">Where are you starting?</label>' + seg('ln_level', [['new', 'Total beginners'], ['some', 'Know the basics'], ['more', 'Some experience']], 'new') +
    '<label class="tp-label">Lesson length</label>' + seg('ln_mins', [['5', 'About 5 min'], ['10', '10 min'], ['15', '15 min']], '5') +
    textField('ln_note', 'Anything to focus on? (optional)', '', 'e.g. everyday conversation, signs for travel') +
    '<p class="small muted">Tally plans about 30 lessons and gives you one a day. Lessons come from Claude, so treat them as a guide and check the videos it links.</p><div class="acts">' + aiBusyBtn('lplan', 'Plan our course', 'learnAddGo') + '</div>');
};
ACT.learnPick = function (d) { var el = document.getElementById('ln_name'); if (el) el.value = d.a; };
function learnLevelTxt(l) { return { 'new': 'total beginners', some: 'know the basics', more: 'some experience' }[l] || 'total beginners'; }
ACT.learnAddGo = function () {
  var name = val('ln_name').trim().slice(0, 60), level = val('ln_level') || 'new', mins = +val('ln_mins') || 5, note = val('ln_note').trim().slice(0, 200);
  if (!name) { toast('What do you want to learn?'); return; }
  if (shLive('learn').some(function (t) { return t.name.toLowerCase() === name.toLowerCase(); })) { toast('That one’s already on your list.'); return; }
  aiGate(function () { aiRun('lplan', aiTask('learnplan', { subject: name, startingAs: learnLevelTxt(level), focus: note, minutesADay: mins, people: [shMe().name, shThem().name] }), function (j) {
    var r = j.data || {}, plan = (Array.isArray(r.lessons) ? r.lessons : []).map(function (x) { return String(x).slice(0, 90); }).filter(Boolean).slice(0, 40);
    if (!plan.length) { rerender(); toast('The course plan didn’t come back. Try again.'); return; }
    var t = { id: 'l' + uid(), name: name, level: level, note: note, mins: mins, kind: /^(sign|spoken|skill|knowledge)$/.test(r.kind || '') ? r.kind : 'knowledge', lang: /^[a-z]{2,3}(-[A-Za-z0-9]{2,4})?$/.test(r.lang || '') ? r.lang : '', about: String(r.about || '').slice(0, 300), plan: plan, by: SH.cfg.me, addedAt: new Date().toISOString() };
    shTouch('learn', t); closeSheet(); LEARN = t.id; SHV = 'learn'; rerender();
    learnPush(shMe().name + ' started ' + name + ' in Learning. Lesson 1 is ready.', t.id); learnMake(t, 1, today());
  }); });
};

/* ---------- making a lesson ---------- */
function learnMake(t, n, open) {
  var key = 'lmk' + t.id; if (AIB[key]) return Promise.resolve(); var lid = ('n' + t.id + '_' + n).slice(0, 40); if (lessonById(lid)) return Promise.resolve();
  AIB[key] = true; LEARNTRY[t.id + ':' + n] = true; rerender();
  var past = lessonsOf(t.id), feels = past.filter(function (l) { return l.feel; }).slice(-3).map(function (l) { return 'Lesson ' + l.n + ': ' + ({ easy: 'too easy', ok: 'just right', hard: 'hard' }[l.feel] || l.feel); });
  return aiTask('lesson', { subject: t.name, startedAs: learnLevelTxt(t.level), focus: t.note || '', minutes: t.mins || 5, kind: t.kind, lessonNumber: n, title: (t.plan || [])[n - 1] || '', outline: (t.plan || []).slice(0, 40), covered: past.slice(-30).map(function (l) { return { n: l.n, title: l.title, learned: (l.items || []).map(function (i) { return i.term; }) }; }), howRecentLessonsFelt: feels, people: [shMe().name, shThem().name] }).then(function (j) {
    AIB[key] = false; var r = j.data || {}, S1 = function (x, n) { return String(x == null ? '' : x).slice(0, n); }, L = function (a, k, n) { return (Array.isArray(a) ? a : []).map(function (x) { return S1(x, n); }).filter(Boolean).slice(0, k); };
    var items = (Array.isArray(r.items) ? r.items : []).filter(function (i) { return i && i.term; }).slice(0, 8).map(function (i) { return { term: S1(i.term, 80), how: S1(i.how, 400), watch: S1(i.watch, 80), say: S1(i.say, 120) }; });
    if (!items.length && !L(r.review, 8, 200).length) { rerender(); return; }
    if (!lessonById(lid) && learnById(t.id)) shTouch('lessons', { id: lid, topic: t.id, n: n, title: S1(r.title || (t.plan || [])[n - 1] || 'Lesson ' + n, 90), intro: S1(r.intro, 400), items: items, practice: L(r.practice, 5, 240), review: L(r.review, 8, 200), tip: S1(r.tip, 300), open: open, done: '', at: new Date().toISOString() });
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
ACT.learnNow = function (d) { var t = learnById(d.id); if (!t) return; var s = learnState(t); if (s.cur) { s.cur.open = today(); shTouch('lessons', s.cur); rerender(); } else ACT.learnGet({ id: t.id, a: 'now' }); };

/* ---------- a subject's page ---------- */
function learnTopicPage(t) {
  var s = learnState(t), key = 'lmk' + t.id, h = '<button class="chip mt" data-act="learnGo">‹ All subjects</button><div class="glass pad tp-rise"><div class="flex" style="justify-content:space-between;flex-wrap:nowrap"><span><b class="trtitle">' + esc(t.name) + '</b><span class="small muted" style="display:block">' + esc([s.done.length + ' of about ' + s.total + ' lessons done', s.streak > 1 ? s.streak + ' days in a row' : '', t.paused ? 'Paused' : ''].filter(Boolean).join(' · ')) + '</span></span><button class="ibtn" data-act="learnMenu" data-id="' + t.id + '" aria-label="Subject options">' + TP.svg('more') + '</button></div>' +
    (s.total ? '<div class="trbar"><i style="width:' + Math.min(100, s.done.length / s.total * 100).toFixed(1) + '%"></i></div>' : '') + (t.about ? '<p class="small muted" style="margin:8px 0 0">' + esc(t.about) + '</p>' : '') + '</div>';
  learnEnsure(t);
  if (s.cur && s.open) h += '<div class="tp-sect"><span>' + (s.cur.open && s.cur.open < today() ? 'Waiting for you' : 'Today’s lesson') + '</span></div>' + lessonHtml(t, s.cur, true);
  else if (s.cur) h += '<div class="glass pad mt lsdone"><b>Done for today ✓</b><p class="small" style="margin:4px 0 10px">Lesson ' + s.cur.n + (s.cur.title ? ', ' + esc(s.cur.title) + ',' : '') + ' comes tomorrow.</p><button class="tp-btn tp-ghost tp-sm" data-act="learnNow" data-id="' + t.id + '">Do it now</button></div>';
  else if (AIB[key]) h += '<div class="glass pad mt"><span class="tp-mk tp-sm"></span> Writing lesson ' + s.next + '…</div>';
  else if (s.next > s.total && s.total) h += '<div class="glass pad mt"><b>You finished the course.</b><p class="small" style="margin:4px 0 10px">All ' + s.total + ' lessons done. You can keep going with new lessons that build on them.</p><button class="tp-btn tp-sm" data-act="learnGet" data-id="' + t.id + '" data-a="now">Keep going</button></div>';
  else h += '<div class="glass pad mt">' + (s.doneToday ? '<b>Done for today ✓</b><p class="small" style="margin:4px 0 10px">The next lesson comes tomorrow.</p>' : '<p class="small" style="margin:0 0 10px">' + (LEARNERR ? esc(LEARNERR) : 'Lesson ' + s.next + ' is ready to load.') + '</p>') + '<button class="tp-btn tp-sm' + (s.doneToday ? ' tp-ghost' : '') + '" data-act="learnGet" data-id="' + t.id + '" data-a="now">' + (s.doneToday ? 'Do the next one now' : 'Get lesson ' + s.next) + '</button></div>';
  if (s.done.length) h += '<div class="tp-sect"><span>Past lessons</span></div><div class="glass">' + s.done.slice().reverse().map(function (l) { return '<button class="tp-row" data-act="lessonOpen" data-id="' + l.id + '"><span class="lsnum">' + l.n + '</span><span class="tp-t"><b>' + esc(l.title) + '</b><span>' + esc([shortDate(String(l.done).slice(0, 10)), { easy: 'felt easy', ok: 'felt right', hard: 'felt hard' }[l.feel] || '', (l.items || []).length ? (l.items || []).map(function (i) { return i.term; }).slice(0, 4).join(', ') : 'review'].filter(Boolean).join(' · ')) + '</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>'; }).join('') + '</div>';
  var from = s.cur ? +s.cur.n : s.next - 1, up = (t.plan || []).slice(from, from + 30);
  if (up.length) h += '<details class="glass pad mt lsplan"><summary><b>What’s coming</b> <span class="small muted">' + up.length + ' more planned</span></summary><ol class="small" start="' + (from + 1) + '">' + up.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol></details>';
  return h;
}
function lessonHtml(t, l, live) {
  var yt = function (q) { return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q); };
  var h = '<div class="glass pad lesson"><div class="lshead"><span class="lsnum">' + l.n + '</span><b>' + esc(l.title) + '</b></div>' + (l.intro ? '<p class="small" style="margin:8px 0 4px">' + esc(l.intro) + '</p>' : '');
  h += (l.items || []).map(function (i, k) {
    var w = i.watch || (t.kind === 'sign' ? t.name + ' sign for ' + i.term : '');
    return '<div class="lsitem"><b>' + esc(i.term) + '</b><p>' + esc(i.how) + '</p><div class="flex">' + (w ? '<a class="chip" href="' + esc(yt(w)) + '" target="_blank" rel="noopener">▶ Watch it</a>' : '') + (i.say && t.lang ? '<button class="chip" data-act="lessonSay" data-id="' + l.id + '" data-a="' + k + '">🔊 Hear it</button>' : '') + '</div></div>';
  }).join('');
  if (l.practice && l.practice.length) h += '<label class="tp-label">Practise together</label><ol class="lsol">' + l.practice.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>';
  if (l.review && l.review.length) h += '<label class="tp-label">' + ((l.items || []).length ? 'Quick review' : 'Review') + '</label><ul class="lsol">' + l.review.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
  if (l.tip) h += '<div class="solid small" style="margin-top:8px"><b>Tip:</b> ' + esc(l.tip) + '</div>';
  if (t.kind === 'sign') h += '<p class="small muted" style="margin:8px 0 0">Written descriptions of signs are a guide. Watch the video for the exact handshape and movement.</p>';
  if (live) h += '<div class="lsfeel"><b>Done? How did it feel?</b><div class="flex">' + [['easy', 'Too easy'], ['ok', 'Just right'], ['hard', 'Hard']].map(function (f) { return '<button class="tp-btn tp-sm' + (f[0] === 'ok' ? '' : ' tp-ghost') + '" data-act="lessonDone" data-id="' + l.id + '" data-a="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div><span class="small muted">One tap marks it done for both of you. The next lesson adjusts to how it felt.</span></div>';
  return h + '</div>';
}
ACT.lessonSay = function (d) { var l = lessonById(d.id), t = l && learnById(l.topic), i = l && (l.items || [])[+d.a]; if (!i || !t) return; try { var u = new SpeechSynthesisUtterance(i.say); u.lang = t.lang; u.rate = 0.85; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { toast('This phone can’t read that aloud.'); } };
ACT.lessonDone = function (d) {
  var l = lessonById(d.id), t = l && learnById(l.topic); if (!l || !t || l.done) return;
  l.done = today(); l.doneBy = SH.cfg.me; l.feel = /^(easy|ok|hard)$/.test(d.a) ? d.a : 'ok'; shTouch('lessons', l); rerender();
  var s = learnState(t); toast('Lesson ' + l.n + ' done' + (s.streak > 1 ? '. ' + s.streak + ' days in a row.' : '.') + ' The next one comes tomorrow.');
  try { if (CLOUD.on() && S.profile.aiOk && !s.cur) learnMake(t, s.next, addDays(today(), 1)); } catch (e) {}
};
ACT.lessonOpen = function (d) { var l = lessonById(d.id), t = l && learnById(l.topic); if (!l || !t) return; sheet(sxHead('Lesson ' + l.n) + lessonHtml(t, l, false)); };
ACT.learnMenu = function (d) {
  var t = learnById(d.id); if (!t) return;
  sheet(sxHead(t.name) + '<div class="small muted" style="margin-bottom:10px">' + esc('Started as ' + learnLevelTxt(t.level) + ' · about ' + (t.mins || 5) + ' minutes a day' + (t.note ? ' · focus: ' + t.note : '')) + '</div>' +
    '<div class="acts" style="flex-wrap:wrap"><button class="tp-btn tp-ghost" data-act="learnPause" data-id="' + t.id + '">' + (t.paused ? 'Resume daily lessons' : 'Pause daily lessons') + '</button><button class="tp-btn tp-ghost" data-act="learnDel" data-id="' + t.id + '" data-label="Delete subject">Delete subject</button></div><p class="small muted">Pausing stops the daily note for this subject. Your past lessons stay.</p>');
};
ACT.learnPause = function (d) { var t = learnById(d.id); if (!t) return; t.paused = !t.paused; shTouch('learn', t); closeSheet(); rerender(); toast(t.paused ? 'Paused. No daily note for ' + t.name + '.' : 'Back on. Daily lessons for ' + t.name + '.'); };
ACT.learnDel = function (d, el) { armDelete(el, function () { var t = learnById(d.id); if (!t) return; lessonsOf(t.id).forEach(function (l) { l.del = true; shTouch('lessons', l); }); t.del = true; shTouch('learn', t); LEARN = null; closeSheet(); rerender(); toast('Deleted ' + t.name + '.'); }); };

/* ---------- Home: today's lesson, until it's done ---------- */
var _home50 = PAGES.home;
PAGES.home = function () {
  var h = _home50.apply(this, arguments); if (!learnOn()) return h;
  var due = shLive('learn').filter(function (t) { return !t.paused; }).map(function (t) { return { t: t, s: learnState(t) }; }).filter(function (x) { return x.s.cur && x.s.open; });
  if (!due.length) return h;
  var card = due.slice(0, 3).map(function (x) { return '<button class="glass pad lshome" data-act="learnGo" data-id="' + x.t.id + '"><span class="tp-tile">' + TP.svg('book') + '</span><span class="grow"><b>' + (x.s.cur.open && x.s.cur.open < today() ? 'Lesson waiting: ' : 'Today’s lesson: ') + esc(x.t.name) + '</b><span class="small muted" style="display:block">Lesson ' + x.s.cur.n + (x.s.cur.title ? ': ' + esc(x.s.cur.title) : '') + ' · about ' + (x.t.mins || 5) + ' min</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>'; }).join('');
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
      randDays(set, mo, after).forEach(function (d) { var id = ('p' + set.id + d.slice(5).replace('-', '') + (set.salt || '')).slice(0, 40); if (!shLive('plans').some(function (p) { return p.id === id; })) { shTouch('plans', { id: id, by: set.by, addedAt: new Date().toISOString(), title: set.title, date: d, time: '', who: '', rep: '', note: 'Picked at random by Tally.', remind: true, rand: set.id }); made++; } });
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

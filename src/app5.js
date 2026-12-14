/* ====================================================================
   Dream trips (Together › plane tab)
   From "someday" to booked to back home: each of you says how you like to travel, Tally blends it
   and deals out places to swipe on; matches land on a Someday list. A trip then gets research, a
   ready date from your own forecast, flexible dates, price watch, a booking checklist, confirmations
   read into the calendar, which card to use, a packing list, trip mode while you're away, and a recap.
   Shared data (Together doc): trips, tripans (one per person), tripdeck, tripswipe (one per person per
   card), triprate (one per person per trip), tripmeta (the blended suggestions). Each person's own
   writes are separate items so two phones never overwrite each other's answers.
   ==================================================================== */
var TRIP = null, TQ = null, TDECK = { i: 0 }, TCONF = null, TRIPX = {};
function tripsOn() { return typeof SH !== 'undefined' && SH.on() && SH.doc && shLive('people').length; }
function tripById(id) { return shLive('trips').filter(function (t) { return t.id === id; })[0] || null; }
function tripSave(t) { shTouch('trips', t); }
function tripPush(what, id) { try { if (SH.cloud() && CLOUD.on() && SH.cfg.sid) CLOUD.fn('push', { action: 'together', sid: SH.cfg.sid, what: what, url: '#together/trips' + (id ? '/' + id : '') }).catch(function () {}); } catch (e) {} }
function tripAns(pid) { return shLive('tripans').filter(function (a) { return a.who === pid; })[0] || null; }
function monthsTxt(a) { a = (Array.isArray(a) ? a : []).map(Number).filter(function (m) { return m >= 1 && m <= 12; }); if (!a.length) return ''; a.sort(function (x, y) { return x - y; }); var runs = [], s = a[0], p = a[0]; for (var i = 1; i <= a.length; i++) { if (a[i] === p + 1) { p = a[i]; continue; } runs.push(s === p ? MON[s - 1] : MON[s - 1] + '–' + MON[p - 1]); s = p = a[i]; } return runs.join(', '); }
function tripPhase(t) { var td = today(); if (!t.start) return 'someday'; if (t.end && t.end < td) return 'past'; if (t.start <= td) return 'now'; return 'soon'; }
function tripDays(t) { return t.start ? daysBetween(today(), t.start) : null; }
function tripGoalOf(t) { return t.goal ? shLive('goals').filter(function (g) { return g.id === t.goal; })[0] || null : null; }
function tripHave(g) { return g ? sumAmt(shLive('contrib').filter(function (c) { return c.goal === g.id; })) : 0; }
function tripTarget(t) { var g = tripGoalOf(t); return g && +g.target ? +g.target : (t.bset && +t.budget) || (t.res && t.res.cost && +t.res.cost.total) || +t.budget || 0; }
function tripPast() { return shLive('trips').filter(function (t) { return tripPhase(t) === 'past'; }).map(function (t) { var r = shLive('triprate').filter(function (x) { return x.trip === t.id; }); return { dest: t.dest || t.title, ratings: r.filter(function (x) { return x.stars > 0; }).map(function (x) { return { who: shPerson(x.who).name, stars: x.stars, again: x.again, note: x.note }; }) }; }).slice(-8); }
/* research can come back with an empty months list: fall back to the card's months */
function tripMonths(t, kind) { var r = t.res || {}, a = kind === 'cheap' ? r.cheapMonths : r.bestMonths; return a && a.length ? a : kind === 'cheap' ? [] : (t.months || []); }
/* Packing items and bookings are their own shared lists, one item each, so two phones ticking different things
   never overwrite each other. Older trips kept them on the trip itself (t.pack, t.bookings). Those are moved once,
   with ids built from the trip id and position so both phones make the same items, stamped with the trip's own
   creation time so any real tick since then is newer. The old lists stay on the trip, unused. */
function tripRaw(list, tid) { return ((SH.doc && SH.doc[list]) || []).filter(function (x) { return x.trip === tid; }); }
function tripByO(a, b) { return (+a.o || 0) - (+b.o || 0); }
function tripOldPack(t) { return (t.pack || []).map(function (x, i) { return { id: (t.id + '_k' + i).slice(0, 40), trip: t.id, o: i, name: x.name, cat: x.cat, buy: !!x.buy, done: !!x.done, sent: !!x.sent }; }); }
function tripOldBooks(t) { return (t.bookings || []).map(function (x, i) { return { id: (t.id + '_b' + i).slice(0, 40), trip: t.id, o: i, kind: x.kind, title: x.title, date: x.date, time: x.time, endDate: x.endDate, conf: x.conf, address: x.address, note: x.note }; }); }
function tripPackOf(t) { var raw = tripRaw('trippack', t.id); return raw.length ? raw.filter(function (x) { return !x.del; }).sort(tripByO) : tripOldPack(t); }
function tripBooksOf(t) { var raw = tripRaw('tripbook', t.id); return raw.length ? raw.filter(function (x) { return !x.del; }).sort(tripByO) : tripOldBooks(t); }
function tripMove(t) {
  if (!t || !SH.doc) return 0; var n = 0, stamp = t.addedAt || '2026-01-01T00:00:00.000Z';
  [['trippack', tripOldPack], ['tripbook', tripOldBooks]].forEach(function (m) { if (tripRaw(m[0], t.id).length) return; var arr = SH.doc[m[0]] = SH.doc[m[0]] || []; m[1](t).forEach(function (x) { x.upd = stamp; arr.push(x); n++; }); });
  if (n) { SH.keep(); SH.sync(); } return n;
}
/* a Someday trip made from a deck card. Its id comes from the card, so both phones make the same one. */
function tripFromCard(c, src, again) {
  var tid = ('m' + c.id).slice(0, 40), was = ((SH.doc && SH.doc.trips) || []).filter(function (t) { return t.id === tid; })[0];
  if (was && (!was.del || !again)) return null; /* already there, or deleted on purpose: don't bring it back */
  return tripNew(c.dest, { id: tid, nights: c.nights, budget: c.high ? Math.round((c.low + c.high) / 2) : 0, months: c.months, wiki: c.wiki, src: src });
}
/* both said Yep on different phones before syncing: neither saw the other's swipe, so make the trip now */
function tripMatchSync() { if (!tripsOn()) return 0; var n = 0; tripMatches().forEach(function (c) { if (tripFromCard(c, 'match')) n++; }); return n; }
function tripFrom() { var a = tripAns(SH.cfg.me); return (a && a.ans && a.ans.from) || ((S.goals.filter(function (g) { return g.trip && g.trip.from; }).pop() || {}).trip || {}).from || ''; }

/* ---------- the tab ---------- */
var _together40 = PAGES.together;
PAGES.together = function () {
  var h = _together40.apply(this, arguments); if (!tripsOn()) return h;
  var tab = '<button role="tab" aria-label="Trips" title="Trips" aria-selected="' + (SHV === 'trips') + '" class="mtab' + (SHV === 'trips' ? ' on' : '') + '" data-act="shTab" data-a="trips">' + TP.svg('plane') + '</button>';
  h = h.replace(/(<div class="seg shtabs" role="tablist">[\s\S]*?)(<\/div>)/, function (m, a, b) { return (SHV === 'trips' ? a.replace(/ class="on"/g, ' class=""').replace(/class="mtab on"/g, 'class="mtab"').replace(/aria-selected="true"/g, 'aria-selected="false"') : a) + tab + b; });
  if (SHV !== 'trips') return h;
  var at = h.indexOf('<div class="seg shtabs"'), end = h.indexOf('</div>', at) + 6;
  setTimeout(function () { var t = TRIP && tripById(TRIP), n = t ? tripMove(t) : 0; tripAfterSync(n); }, 0);
  return h.slice(0, end) + (TRIP && tripById(TRIP) ? tripPage(tripById(TRIP)) : tripsPage());
};
var _shTab40 = ACT.shTab;
ACT.shTab = function (d) { if (d.a !== 'trips') TRIP = null; return _shTab40.apply(this, arguments); };
var _goHash40 = goHash;
goHash = function (h) { var m = /^#?together\/trips(?:\/([a-z0-9]+))?$/.exec(String(h || '')); if (m) { try { closeSheet(); } catch (e) {} SHV = 'trips'; TRIP = m[1] || null; VIEW = 'together'; render(); window.scrollTo(0, 0); if (SH.on()) SH.pull(); return; } return _goHash40.apply(this, arguments); };
ACT.tripGo = function (d) { closeSheet(); SHV = 'trips'; TRIP = d.id || null; VIEW = 'together'; render(); window.scrollTo(0, 0); };

function tripsPage() {
  var me = shMe(), th = shThem(), am = tripAns(me.id), at = tripAns(th.id), meta = shLive('tripmeta').filter(function (x) { return x.id === 'blend'; })[0], all = shLive('trips');
  var h = '<div class="glass pad tp-rise trq"><b>How you each like to travel</b><div class="trwho">' + [[me, am], [th, at]].map(function (p) { return '<span class="chip' + (p[1] ? ' on' : '') + '">' + (p[1] ? '✓ ' : '') + esc(p[0].name) + '</span>'; }).join('') + '</div>' +
    '<p class="small muted" style="margin:6px 0 10px">' + (am && at ? 'You’ve both answered. Tally uses this for suggestions, the swipe deck and trip research.' : am ? esc(th.name) + ' hasn’t answered yet. Answer on your own phones so neither of you just goes along.' : 'Eight quick questions, answered on your own phone. ' + (at ? esc(th.name) + ' already did.' : '')) + '</p>' +
    '<div class="flex"><button class="tp-btn tp-sm' + (am ? ' tp-ghost' : '') + '" data-act="tqStart">' + (am ? 'Change my answers' : 'Answer the questions') + '</button>' + (am || at ? aiBusyBtn('tblend', meta ? 'New suggestions' : 'Suggest trips for us', 'tripBlend', { ghost: !!meta }) : '') + '</div></div>';
  if (meta && meta.res) h += tripBlendHtml(meta.res);
  /* swipe */
  var deck = tripDeckLeft(), matches = tripMatches();
  h += '<div class="glass pad trdeckcta"><div class="flex" style="justify-content:space-between;flex-wrap:nowrap"><span><b>Swipe on places</b><span class="small muted" style="display:block">You each swipe on your own. Places you both like go on Someday.</span></span>' +
    (deck.length ? '<button class="tp-btn tp-sm" data-act="tdOpen">Swipe ' + deck.length + '</button>' : aiBusyBtn('tdeck', 'Deal 10 places', 'tdDeal')) + '</div>' + (matches.length ? '<p class="small" style="margin:8px 0 0">♥ You both said yep to ' + esc(matches.slice(-4).map(function (c) { return c.dest; }).join(', ')) + '</p>' : '') + tripMaybeHtml() + '</div>';
  /* the list */
  var sec = function (title, list, empty) { if (!list.length && !empty) return ''; return '<div class="tp-sect"><span>' + title + '</span></div>' + (list.length ? '<div class="glass">' + list.map(tripRow).join('') + '</div>' : '<div class="glass"><div class="empty">' + empty + '</div></div>'); };
  var soon = all.filter(function (t) { var p = tripPhase(t); return p === 'now' || p === 'soon'; }).sort(function (a, b) { return a.start < b.start ? -1 : 1; });
  var some = all.filter(function (t) { return tripPhase(t) === 'someday'; }).sort(function (a, b) { return (b.addedAt || '') > (a.addedAt || '') ? 1 : -1; });
  var past = all.filter(function (t) { return tripPhase(t) === 'past'; }).sort(function (a, b) { return a.start < b.start ? 1 : -1; });
  h += '<button class="tp-btn tp-block mt" data-act="tripAdd">+ Add a trip</button>';
  h += sec('Coming up', soon, '') + sec('Someday', some, 'Places you both like from the swipe deck or suggestions land here. Or add one yourself.') + sec('Been there', past, '');
  return h;
}
function tripMaybeHtml() { var m = tripMaybes(); if (!m.length) return ''; return '<label class="tp-label" style="margin-top:10px">Maybe later · tap one to move it to Someday</label><div class="chips trchips">' + m.slice(-12).map(function (c) { return '<button class="chip" data-act="tripMaybeAdd" data-id="' + c.id + '">' + esc(c.dest) + '</button>'; }).join('') + '</div>'; }
function tripRow(t) {
  var p = tripPhase(t), d = tripDays(t), g = tripGoalOf(t), tg = tripTarget(t), have = tripHave(g), sub = [];
  if (p === 'now') sub.push('Happening now'); else if (p === 'soon') sub.push(d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : 'In ' + d + ' days · ' + shortDate(t.start)); else if (p === 'past') sub.push(shortDate(t.start) + ', ' + parseD(t.start).getFullYear());
  else if (tripMonths(t, 'best').length) sub.push('Best ' + monthsTxt(tripMonths(t, 'best')));
  if (tg) sub.push(g ? money(have) + ' of ' + money(tg) : 'About ' + money(tg));
  return '<button class="tp-row" data-act="tripGo" data-id="' + t.id + '"><span class="tp-tile">' + TP.svg('plane') + '</span><span class="tp-t"><b>' + esc(t.title || t.dest) + '</b><span>' + esc(sub.join(' · ')) + '</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>';
}
function tripBlendHtml(r) {
  var h = '<div class="glass pad"><b>What you both want</b><p class="small" style="margin:4px 0 8px">' + esc(r.together || '') + '</p>';
  (r.differ || []).slice(0, 4).forEach(function (x) { h += '<div class="trdiff small"><b>' + esc(x.topic || '') + '</b> ' + esc(shMe().name) + ': ' + esc(x.a || '') + ' · ' + esc(shThem().name) + ': ' + esc(x.b || '') + (x.bridge ? '<br><span class="muted">' + esc(x.bridge) + '</span>' : '') + '</div>'; });
  h += (r.picks || []).slice(0, 5).map(function (p, i) {
    var have = shLive('trips').some(function (t) { return (t.dest || '').toLowerCase() === String(p.dest || '').toLowerCase(); });
    return '<div class="trpick"><div class="flex" style="justify-content:space-between;flex-wrap:nowrap"><b>' + esc(p.dest || '') + '</b>' + (+p.costFor2 ? '<span class="small muted">about ' + money(+p.costFor2) + '</span>' : '') + '</div><div class="small">' + esc(p.why || '') + '</div><div class="small muted">' + esc([p.bestMonths ? 'Best ' + p.bestMonths : '', p.nights ? p.nights + ' nights' : '', p.note || ''].filter(Boolean).join(' · ')) + '</div>' +
      (have ? '<span class="small muted">On your list</span>' : '<button class="tp-btn tp-ghost tp-sm" data-act="tripFromPick" data-a="' + i + '">Add to Someday</button>') + '</div>';
  }).join('');
  return h + '</div>';
}

/* ---------- 1. the interview ---------- */
var TQV = [['beach', 'Beach'], ['hike', 'Mountains and hiking'], ['city', 'Cities'], ['food', 'Food and drink'], ['night', 'Nightlife'], ['culture', 'History and culture'], ['nature', 'Nature and wildlife'], ['music', 'Music and shows'], ['road', 'Road trips'], ['rest', 'Spa and rest'], ['adv', 'Adventure'], ['town', 'Small towns']];
ACT.tqStart = function () {
  var a = (tripAns(SH.cfg.me) || {}).ans || {}; TQ = { vibe: (a.vibe || []).slice() };
  sheet(sxHead('How you like to travel') + '<p class="small muted" style="margin-top:0">Just your own answers. ' + esc(shThem().name) + ' answers on their phone, and Tally blends the two.</p>' +
    '<label class="tp-label">Pace</label>' + seg('tq_pace', [['slow', 'Slow and easy'], ['mix', 'Bit of both'], ['full', 'Pack it in']], a.pace || 'mix') +
    '<label class="tp-label">What you love (pick any)</label><div class="chips trchips">' + TQV.map(function (v) { return '<button type="button" class="chip' + (TQ.vibe.indexOf(v[0]) >= 0 ? ' on' : '') + '" data-act="tqChip" data-a="' + v[0] + '">' + v[1] + '</button>'; }).join('') + '</div>' +
    '<label class="tp-label">Where you stay</label>' + seg('tq_stay', [['budget', 'Cheap and fine'], ['mid', 'Comfortable'], ['treat', 'Treat ourselves']], a.stay || 'mid') +
    '<label class="tp-label">How far you’d fly</label>' + seg('tq_fly', [['drive', 'Drive only'], ['3', 'Up to 3 h'], ['7', 'Up to 7 h'], ['any', 'Anywhere']], a.fly || '7') +
    '<label class="tp-label">Usual trip length</label>' + seg('tq_len', [['wknd', '2–3 nights'], ['week', '4–7 nights'], ['long', '8+ nights']], a.len || 'week') +
    '<div class="fgrid">' + moneyField('tq_budget', 'Comfortable cost for both of you', a.budget || '', 'For a usual trip, everything in') + textField('tq_from', 'Leaving from', a.from || tripFrom(), 'e.g. Boston (BOS)') + '</div>' +
    textField('tq_must', 'Must-dos', a.must || '', 'e.g. a great meal, live music, ocean swim') + textField('tq_deal', 'Dealbreakers', a.deal || '', 'e.g. long layovers, cold, big crowds') + textField('tq_dream', 'One place you’ve always wanted to go', a.dream || '', 'e.g. Japan in cherry blossom season') +
    '<div class="acts"><button class="tp-btn" data-act="tqSave">Save my answers</button></div>');
};
ACT.tqChip = function (d, el) { if (!TQ) return; var i = TQ.vibe.indexOf(d.a); if (i >= 0) TQ.vibe.splice(i, 1); else TQ.vibe.push(d.a); el.classList.toggle('on', i < 0); };
ACT.tqSave = function () {
  if (!TQ) return; var me = SH.cfg.me, first = !tripAns(me);
  var ans = { pace: val('tq_pace'), vibe: TQ.vibe.slice(0, 12), stay: val('tq_stay'), fly: val('tq_fly'), len: val('tq_len'), budget: Math.max(0, Math.round(num(val('tq_budget')))), from: val('tq_from').trim().slice(0, 60), must: val('tq_must').trim().slice(0, 200), deal: val('tq_deal').trim().slice(0, 200), dream: val('tq_dream').trim().slice(0, 120) };
  shTouch('tripans', { id: 'ans_' + me, who: me, ans: ans, at: new Date().toISOString() }); TQ = null; closeSheet(); rerender();
  toast(tripAns(shThem().id) ? 'Saved. Tap “Suggest trips for us” to see what fits you both.' : 'Saved. ' + shThem().name + ' gets a nudge to answer too.');
  if (first) tripPush(shMe().name + ' answered the trip questions. Your turn: Together › Trips.');
};
function tqLabel(a) {
  if (!a) return null; var v = function (l, k) { var x = l.filter(function (o) { return o[0] === k; })[0]; return x ? x[1] : k; };
  return { pace: v([['slow', 'slow and easy'], ['mix', 'a bit of both'], ['full', 'pack it in']], a.pace), loves: (a.vibe || []).map(function (k) { return v(TQV, k); }), stay: v([['budget', 'cheap and fine'], ['mid', 'comfortable'], ['treat', 'treat ourselves']], a.stay), maxFlight: v([['drive', 'drive only'], ['3', 'up to 3 hours'], ['7', 'up to 7 hours'], ['any', 'anywhere']], a.fly), tripLength: v([['wknd', '2–3 nights'], ['week', '4–7 nights'], ['long', '8+ nights']], a.len), comfortableCostForTwo: a.budget || null, mustDos: a.must, dealbreakers: a.deal, dreamPlace: a.dream };
}
function tripCouple() { var me = shMe(), th = shThem(); return { people: [{ name: me.name, answers: tqLabel((tripAns(me.id) || {}).ans) }, { name: th.name, answers: tqLabel((tripAns(th.id) || {}).ans) }], leavingFrom: tripFrom(), pastTrips: tripPast() }; }
ACT.tripBlend = function () { aiGate(function () {
  aiRun('tblend', aiTask('tripblend', tripCouple()), function (j) { var r = j.data || {}; shTouch('tripmeta', { id: 'blend', res: { together: String(r.together || '').slice(0, 400), differ: (r.differ || []).slice(0, 4), picks: (r.picks || []).slice(0, 5) }, at: new Date().toISOString(), by: SH.cfg.me }); rerender(); });
}); };
ACT.tripFromPick = function (d) { var meta = shLive('tripmeta').filter(function (x) { return x.id === 'blend'; })[0], p = meta && meta.res && (meta.res.picks || [])[+d.a]; if (!p) return; var t = tripNew(p.dest, { nights: +p.nights || 0, budget: Math.round(num(p.costFor2)), src: 'suggested' }); toast(p.dest + ' is on Someday.'); tripPush(shMe().name + ' added ' + p.dest + ' to your Someday trips.', t.id); rerender(); };
function tripNew(dest, o) { o = o || {}; var t = { id: 't' + uid(), title: String(dest).slice(0, 60), dest: String(dest).slice(0, 80), from: o.from || tripFrom(), start: o.start || '', end: o.end || '', nights: o.nights || 0, budget: o.budget || 0, months: o.months || [], wiki: o.wiki || '', src: o.src || 'added', by: SH.cfg.me, addedAt: new Date().toISOString() }; if (o.id) t.id = o.id; tripSave(t); return t; }

/* ---------- 2. the swipe deck ---------- */
function tripDeckLeft() { var me = SH.cfg.me, seen = {}; shLive('tripswipe').forEach(function (s) { if (s.who === me) seen[s.card] = 1; }); return shLive('tripdeck').filter(function (c) { return !seen[c.id]; }).sort(function (a, b) { return (a.at || '') < (b.at || '') ? -1 : 1; }); }
/* a maybe pair: both of you would go, but at least one said maybe (not a priority) */
function tripMaybes() { var by = {}; shLive('tripswipe').forEach(function (s) { (by[s.card] = by[s.card] || {})[s.who] = s.v; }); var me = shMe().id, th = shThem().id, have = {}; shLive('trips').forEach(function (t) { have[(t.dest || '').toLowerCase()] = 1; });
  return shLive('tripdeck').filter(function (c) { var v = by[c.id]; return v && v[me] != null && v[th] != null && v[me] >= 0 && v[th] >= 0 && !(v[me] > 0 && v[th] > 0) && !have[c.dest.toLowerCase()]; }); }
ACT.tripMaybeAdd = function (d) { var c = shLive('tripdeck').filter(function (x) { return x.id === d.id; })[0]; if (!c) return; tripFromCard(c, 'maybe', true); toast(c.dest + ' moved to Someday.'); rerender(); };
function tripMatches() { var by = {}; shLive('tripswipe').forEach(function (s) { if (s.v > 0) (by[s.card] = by[s.card] || {})[s.who] = 1; }); var me = shMe().id, th = shThem().id; return shLive('tripdeck').filter(function (c) { return by[c.id] && by[c.id][me] && by[c.id][th]; }); }
ACT.tdDeal = function () { aiGate(function () {
  var skip = ((SH.doc && SH.doc.tripdeck) || []).map(function (c) { return c.dest; }).filter(Boolean).concat(shLive('trips').map(function (t) { return t.dest; })).slice(-60), x = tripCouple(); x.skip = skip;
  aiRun('tdeck', aiTask('tripdeck', x), function (j) {
    var at = new Date().toISOString(), n = 0; ((j.data || {}).cards || []).slice(0, 10).forEach(function (c, i) { if (!c || !c.dest) return; n++; shTouch('tripdeck', { id: 'k' + uid(), dest: String(c.dest).slice(0, 70), blurb: String(c.blurb || '').slice(0, 140), vibe: (c.vibe || []).slice(0, 3).map(function (v) { return String(v).slice(0, 24); }), months: (c.bestMonths || []).map(Number).filter(function (m) { return m >= 1 && m <= 12; }), cheap: (c.cheapMonths || []).map(Number).filter(function (m) { return m >= 1 && m <= 12; }), nights: +c.nights || 0, low: Math.round(num(c.low)), high: Math.round(num(c.high)), at: at.slice(0, 20) + String(100 + i),
      wiki: String(c.wiki || '').slice(0, 90), why: (Array.isArray(c.for) ? c.for : []).slice(0, 2).map(function (f) { return { name: String((f && f.name) || '').slice(0, 30), why: String((f && f.why) || '').slice(0, 160) }; }).filter(function (f) { return f.why; }),
      hl: (c.highlights || []).slice(0, 3).map(function (x) { return String(x).slice(0, 120); }), go: String(c.getThere || '').slice(0, 80), wx: String(c.weather || '').slice(0, 90), day: Math.round(num(c.perDayFor2)), warn: String(c.watchOut || '').slice(0, 140) }); });
    rerender(); if (n) { ACT.tdOpen(); tripPush(shMe().name + ' dealt ' + n + ' new places to swipe on in Trips.'); }
  });
}); };
ACT.tdOpen = function () { tdPaint(); };
function tdPaint() {
  var left = tripDeckLeft(), c = left[0];
  if (!c) { sheet(sxHead('Swipe on places') + '<div class="empty">That’s the deck. ' + (tripMatches().length ? 'Your matches are on Someday.' : 'Matches show up once ' + esc(shThem().name) + ' swipes too.') + '</div><div class="acts">' + aiBusyBtn('tdeck', 'Deal 10 more', 'tdDeal') + '</div>'); return; }
  sheet(sxHead('Swipe on places') + '<p class="small muted" style="margin-top:0">' + left.length + ' to go. Right for yep, left for nope, up for maybe (you’d go, but it’s not a priority). ' + esc(shThem().name) + ' won’t see your answers, only the matches.</p>' +
    '<div class="trcard" id="trcard" data-id="' + c.id + '"><div class="trcard-in"><div class="trpics" id="trpics">' + tdPicsHtml(c) + '</div><div class="trbody"><div class="trdest">' + esc(c.dest) + '</div><p>' + esc(c.blurb) + '</p><div class="trtags">' + (c.vibe || []).map(function (v) { return '<span class="chip">' + esc(v) + '</span>'; }).join('') + '</div>' +
    (c.why && c.why.length ? '<div class="trfor">' + c.why.map(function (f) { return '<div><b>' + esc(f.name) + '</b> ' + esc(f.why) + '</div>'; }).join('') + '</div>' : '') +
    (c.hl && c.hl.length ? '<ul class="trhl">' + c.hl.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
    '<div class="trabout" id="trabout">' + tdAboutHtml(c) + '</div>' +
    (c.go ? '<div class="kv"><span>Getting there</span><b>' + esc(c.go) + '</b></div>' : '') + (c.wx ? '<div class="kv"><span>Weather</span><b>' + esc(c.wx) + '</b></div>' : '') +
    '<div class="kv"><span>Best months</span><b>' + esc(monthsTxt(c.months) || '—') + '</b></div>' + (c.cheap && c.cheap.length ? '<div class="kv"><span>Cheapest</span><b>' + esc(monthsTxt(c.cheap)) + '</b></div>' : '') +
    (c.high ? '<div class="kv"><span>For two' + (c.nights ? ', ' + c.nights + ' nights' : '') + '</span><b>' + money(c.low) + '–' + money(c.high) + '</b></div>' : '') + (c.day ? '<div class="kv"><span>Spending money a day, for two</span><b>' + money(c.day) + '</b></div>' : '') +
    (c.warn ? '<p class="trwarn">Heads up: ' + esc(c.warn) + '</p>' : '') + '</div><span class="trstamp yes">YEP</span><span class="trstamp no">NOPE</span><span class="trstamp maybe">MAYBE</span></div></div>' +
    '<div class="trswipe"><span class="trbw"><button class="trbtn no" data-act="tdVote" data-a="-1" aria-label="Nope">✕</button>Nope</span><span class="trbw"><button class="trbtn maybe" data-act="tdVote" data-a="0" aria-label="Maybe">?</button>Maybe</span><span class="trbw"><button class="trbtn yes" data-act="tdVote" data-a="1" aria-label="Yep">♥</button>Yep</span></div>');
  tdDrag(); tdPicsLoad(c); if (left[1]) tdPics(left[1]).catch(function () {});
}
function tdDrag() {
  var el = document.getElementById('trcard'); if (!el) return; var x0 = null, y0 = 0, dx = 0, dy = 0;
  var onPic = false;
  el.addEventListener('pointerdown', function (e) { x0 = e.clientX; y0 = e.clientY; dx = dy = 0; onPic = !!(e.target.closest && e.target.closest('#trpics') && !e.target.closest('a')); try { el.setPointerCapture(e.pointerId); } catch (x) {} el.style.transition = 'none'; });
  el.addEventListener('pointermove', function (e) { if (x0 == null) return; dx = e.clientX - x0; dy = Math.min(0, e.clientY - y0); var upish = dy < -40 && Math.abs(dx) < 60; el.style.transform = 'translate(' + dx + 'px,' + dy + 'px) rotate(' + dx / 18 + 'deg)'; el.classList.toggle('lean-yes', !upish && dx > 40); el.classList.toggle('lean-no', !upish && dx < -40); el.classList.toggle('lean-maybe', upish); });
  var up = function (e) { if (x0 == null) return; var tap = Math.abs(dx) < 8 && Math.abs(dy) < 8, cx = e && e.clientX; x0 = null; el.style.transition = '';
    if (tap) { el.style.transform = ''; if (onPic) tdPicStep(cx); return; }
    if (onPic && dy < -80 && Math.abs(dx) < 70) tdVote(0); else if (Math.abs(dx) > 90) tdVote(dx > 0 ? 1 : -1); else { el.style.transform = ''; el.classList.remove('lean-yes', 'lean-no', 'lean-maybe'); } };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', function () { x0 = null; el.style.transition = ''; el.style.transform = ''; el.classList.remove('lean-yes', 'lean-no', 'lean-maybe'); });
}
ACT.tdVote = function (d) { tdVote(+d.a); };
function tdVote(v) {
  var el = document.getElementById('trcard'); if (!el) return; var id = el.getAttribute('data-id'), c = shLive('tripdeck').filter(function (x) { return x.id === id; })[0]; if (!c) return;
  var me = SH.cfg.me; shTouch('tripswipe', { id: (id + '_' + me).slice(0, 40), card: id, who: me, v: v > 0 ? 1 : v < 0 ? -1 : 0 });
  var th = shLive('tripswipe').filter(function (s) { return s.card === id && s.who === shThem().id; })[0];
  el.style.transform = v === 0 ? 'translateY(-420px)' : 'translateX(' + (v > 0 ? 420 : -420) + 'px) rotate(' + (v > 0 ? 20 : -20) + 'deg)'; el.style.opacity = '0';
  setTimeout(function () {
    if (v > 0 && th && th.v > 0) {
      var tid = ('m' + id).slice(0, 40); tripFromCard(c, 'match');
      toast('♥ It’s a match: you both want ' + c.dest + '. It’s on Someday.'); tripPush('♥ Trip match: you and ' + shMe().name + ' both want ' + c.dest + '.', tid);
    } else if (v >= 0 && th && th.v >= 0) toast(c.dest + ' goes on Maybe later: you’d both go, but it’s not a top pick.');
    else if (v < 0 && th && th.v < 0) shTouch('tripdeck', { id: c.id, dest: c.dest, del: true });
    tdPaint();
  }, 220);
}

/* ---------- adding and editing a trip ---------- */
ACT.tripAdd = function () {
  sheet(sxHead('Add a trip') + textField('ta_dest', 'Where', '', 'e.g. Lisbon, Portugal') + '<div class="fgrid">' + textField('ta_from', 'Leaving from', tripFrom(), 'e.g. Boston (BOS)') + textField('ta_n', 'Nights', '', 'e.g. 5') + textField('ta_s', 'Start (optional)', '', '', 'date') + textField('ta_e', 'End (optional)', '', '', 'date') + '</div>' +
    '<p class="small muted">No dates yet is fine. It goes on Someday, and Tally can find the cheapest dates later.</p><div class="acts"><button class="tp-btn" data-act="tripAddGo">Add</button></div>');
};
ACT.tripAddGo = function () {
  var dest = val('ta_dest').trim(); if (!dest) { toast('Where to?'); return; } var s = val('ta_s'), e = val('ta_e'); if (s && e && e < s) { toast('The end is before the start.'); return; }
  var t = tripNew(dest, { from: val('ta_from').trim(), start: s, end: e || (s ? addDays(s, Math.max(1, Math.round(num(val('ta_n'))) || 3)) : ''), nights: Math.round(num(val('ta_n'))) || (s && e ? daysBetween(s, e) : 0) });
  closeSheet(); TRIP = t.id; rerender(); tripPush(shMe().name + ' added a trip: ' + dest + '.', t.id);
};
ACT.tripEdit = function (d) {
  var t = tripById(d.id); if (!t) return;
  sheet(sxHead('Edit trip') + textField('te_title', 'Name', t.title || '', 'e.g. Lisbon anniversary') + textField('te_dest', 'Where', t.dest || '', '') + '<div class="fgrid">' + textField('te_from', 'Leaving from', t.from || '', '') + textField('te_n', 'Nights', t.nights || '', '') + textField('te_s', 'Start', t.start || '', '', 'date') + textField('te_e', 'End', t.end || '', '', 'date') + moneyField('te_b', 'Budget for both of you', t.budget || '', 'Blank uses the research estimate') + moneyField('te_pre', 'Paid before the trip', t.prepaid || '', 'Flights, deposits: for the recap') + '</div>' +
    '<div class="acts"><button class="tp-btn tp-ghost" data-act="tripDel" data-id="' + t.id + '" data-label="Delete this trip">Delete</button><button class="tp-btn" data-act="tripEditGo" data-id="' + t.id + '">Save</button></div>');
};
ACT.tripEditGo = function (d) {
  var t = tripById(d.id); if (!t) return; var s = val('te_s'), e = val('te_e'); if (s && e && e < s) { toast('The end is before the start.'); return; }
  var was = { start: t.start, end: t.end, name: t.title || t.dest }, oldB = Math.round(+t.budget || 0), newB = Math.round(num(val('te_b')));
  t.title = val('te_title').trim().slice(0, 60) || t.dest; t.dest = val('te_dest').trim().slice(0, 80) || t.dest; t.from = val('te_from').trim().slice(0, 60); t.nights = Math.round(num(val('te_n'))) || (s && e ? daysBetween(s, e) : t.nights); t.start = s; t.end = e || (s ? addDays(s, Math.max(1, t.nights || 3)) : ''); t.prepaid = Math.round(num(val('te_pre')));
  /* the budget box is prefilled with a rough guess; only a number you changed counts as your budget */
  if (newB !== oldB) { t.budget = newB; t.bset = newB > 0; }
  tripCalSync(t, was); tripSave(t); closeSheet(); rerender();
  var g = tripGoalOf(t); /* a trip fund keeps its own target: ask before changing it */
  if (newB !== oldB && newB > 0 && g && Math.round(+g.target || 0) !== newB) sheet(sxHead('Change the trip fund too?') + '<p class="small" style="margin-top:0">Your trip fund’s target is <b>' + money(+g.target || 0) + '</b>. The budget is now <b>' + money(newB) + '</b>.</p><div class="acts"><button class="tp-btn tp-ghost" data-act="close">Keep ' + money(+g.target || 0) + '</button><button class="tp-btn" data-act="tripGoalFollow" data-id="' + t.id + '">Change to ' + money(newB) + '</button></div>');
};
ACT.tripGoalFollow = function (d) { var t = tripById(d.id), g = t && tripGoalOf(t); if (!g || !(+t.budget > 0)) { closeSheet(); return; } g.target = Math.round(+t.budget); shTouch('goals', g); closeSheet(); rerender(); toast('Trip fund target is now ' + money(g.target) + '.'); };
/* The trip's two calendar entries ("Leave for", "Home from") are remembered on the trip (t.calIds), so a change of
   dates or name moves them instead of adding a second pair. Entries you deleted yourself are not brought back. */
function tripCalSync(t, was) {
  if (!t.cal && !(t.calIds && t.calIds.length)) return; var nm = t.title || t.dest, live = shLive('plans'), ids = (t.calIds || []).slice(0, 2), w = was || {};
  var find = function (i, title, date) { var p = ids[i] && live.filter(function (x) { return x.id === ids[i]; })[0]; if (p || ids[i]) return p || null; p = live.filter(function (x) { return x.title === title && x.date === date; })[0]; if (p) ids[i] = p.id; return p || null; };
  var leave = find(0, 'Leave for ' + (w.name || nm), w.start || t.start), home = find(1, 'Home from ' + (w.name || nm), w.end || t.end);
  var put = function (p, title, date) { if (!p) return; if (!date) { p.del = true; shTouch('plans', p); return; } if (p.title !== title || p.date !== date) { p.title = title; p.date = date; shTouch('plans', p); } };
  put(leave, 'Leave for ' + nm, t.start); put(home, 'Home from ' + nm, t.end && t.end !== t.start ? t.end : '');
  if (t.start && t.end && t.end !== t.start && !home && !ids[1] && leave) { var id = 'p' + uid(); shTouch('plans', { id: id, by: SH.cfg.me, addedAt: new Date().toISOString(), title: 'Home from ' + nm, date: t.end, time: '', who: '', rep: '', note: '' }); ids[1] = id; }
  t.calIds = ids; if (!t.start) { t.cal = false; t.calIds = []; }
}
ACT.tripDel = function (d, el) { armDelete(el, function () { var t = tripById(d.id); if (!t) return; t.del = true; tripSave(t); TRIP = null; closeSheet(); rerender(); toast('Trip deleted.'); }); };

/* ---------- the trip page ---------- */
function tripPage(t) {
  var p = tripPhase(t), d = tripDays(t), h = '<button class="chip mt" data-act="tripGo">‹ All trips</button><div class="glass pad tp-rise trhead"><div class="flex" style="justify-content:space-between;flex-wrap:nowrap"><span><b class="trtitle">' + esc(t.title || t.dest) + '</b><span class="small muted" style="display:block">' + esc([t.dest !== t.title ? t.dest : '', t.start ? shortDate(t.start) + (t.end ? ' to ' + shortDate(t.end) : '') : 'No dates yet', t.from ? 'from ' + t.from : ''].filter(Boolean).join(' · ')) + '</span></span><button class="ibtn" data-act="tripEdit" data-id="' + t.id + '" aria-label="Edit trip">' + TP.svg('pencil') + '</button></div>' +
    (p === 'soon' ? '<div class="trcount"><b>' + d + '</b> day' + (d === 1 ? '' : 's') + ' to go</div>' : p === 'now' ? '<div class="trcount"><b>Day ' + (daysBetween(t.start, today()) + 1) + '</b> of ' + (daysBetween(t.start, t.end || t.start) + 1) + '</div>' : '') + '</div>';
  if (p === 'now') h += tripModeHtml(t, true);
  if (p === 'past') h += tripRecapHtml(t);
  if (p !== 'past') h += tripMoneyHtml(t) + tripDatesHtml(t);
  h += tripResearchHtml(t);
  if (p !== 'past') h += tripWatchHtml(t) + tripChecklistHtml(t);
  h += tripBookingsHtml(t);
  if (p !== 'past') h += tripCardHtml(t) + tripPackHtml(t);
  return h;
}
function trChk(act, id, a, on, label) { return '<button class="chk' + (on ? ' on' : '') + '" data-act="' + act + '" data-id="' + esc(id) + '"' + (a !== '' ? ' data-a="' + a + '"' : '') + ' aria-label="' + (on ? 'Untick: ' : 'Tick: ') + esc(label) + '">' + (on ? TP.svg('check') : '') + '</button>'; }
function trSect(title, right) { return '<div class="tp-sect"><span>' + title + '</span>' + (right ? '<span class="sp"></span>' + right : '') + '</div>'; }

/* research */
function tripResearchHtml(t) {
  var r = t.res, key = 'tres' + t.id;
  if (!r) return trSect('Research') + '<div class="glass pad"><p class="small" style="margin-top:0">Current costs, the best and cheapest months, entry rules, and ideas picked for what you each like.</p>' + aiBusyBtn(key, 'Research this trip', 'tripResearch', { id: t.id }) + '</div>';
  var ul = function (a) { return a && a.length ? '<ul class="small trul">' + a.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : ''; };
  return trSect('Research', '<button data-act="tripResearch" data-id="' + t.id + '"' + (AIB[key] ? ' disabled' : '') + '>' + (AIB[key] ? 'Working…' : 'Refresh') + '</button>') + '<div class="glass pad"><p class="small" style="margin-top:0">' + esc(r.summary || '') + '</p>' +
    (r.bestMonths && r.bestMonths.length ? '<div class="kv"><span>Best months</span><b>' + esc(monthsTxt(r.bestMonths)) + '</b></div>' : '') + (r.cheapMonths && r.cheapMonths.length ? '<div class="kv"><span>Cheapest</span><b>' + esc(monthsTxt(r.cheapMonths)) + '</b></div>' : '') + (r.monthsNote ? '<p class="small muted" style="margin:2px 0 8px">' + esc(r.monthsNote) + '</p>' : '') +
    (r.entry ? '<div class="solid small" style="margin:6px 0">' + esc(r.entry) + '</div>' : '') +
    (r.cost && r.cost.total ? '<div class="kv"><span><b>About, for both of you</b></span><b>' + money(r.cost.total) + '</b></div>' + (r.cost.items || []).map(function (x) { return '<div class="kv small"><span>' + esc(x.label) + '</span><span>' + money(x.amount) + '</span></div>'; }).join('') + (r.cost.note ? '<p class="small muted">' + esc(r.cost.note) + '</p>' : '') : '') +
    (r.ideas && r.ideas.length ? '<label class="tp-label">Ideas for you two</label>' + ul(r.ideas) : '') + (r.travel && r.travel.length ? '<label class="tp-label">Getting there and around</label>' + ul(r.travel) : '') + (r.tips && r.tips.length ? '<label class="tp-label">Spend less</label>' + ul(r.tips) : '') + (r.whenToBook ? '<p class="small"><b>When to book:</b> ' + esc(r.whenToBook) + '</p>' : '') +
    ((t.sources || []).some(function (s) { return s && /^https?:\/\//i.test(s.url || ''); }) ? '<p class="small muted">Sources: ' + t.sources.filter(function (s) { return s && /^https?:\/\//i.test(s.url || ''); }).map(function (s) { return '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.title) + '</a>'; }).join(', ') + '</p>' : '') + '<p class="small muted mb0">From a web search on ' + shortDate(t.resAt || today()) + '. Check prices before you book.</p></div>';
}
ACT.tripResearch = function (d) { var t = tripById(d.id); if (!t) return; aiGate(function () {
  var x = tripCouple(); x.trip = { dest: t.dest, from: t.from, start: t.start, end: t.end, nights: t.nights || null, budget: t.budget || null };
  aiRun('tres' + t.id, aiTask('tripresearch', x), function (j) {
    var r = j.data || {}, t2 = tripById(t.id); if (!t2) return; var mo = function (a) { return (a || []).map(Number).filter(function (m) { return m >= 1 && m <= 12; }); }, L = function (a, n) { return (Array.isArray(a) ? a : []).map(function (s) { return String(s).slice(0, 240); }).filter(Boolean).slice(0, n); };
    t2.res = { summary: String(r.summary || '').slice(0, 400), bestMonths: mo(r.bestMonths), cheapMonths: mo(r.cheapMonths), monthsNote: String(r.monthsNote || '').slice(0, 200), international: !!r.international, entry: String(r.entry || '').slice(0, 240), cost: { total: Math.max(0, Math.round(num(r.cost && r.cost.total))), items: ((r.cost && r.cost.items) || []).filter(function (i) { return i && i.label; }).slice(0, 8).map(function (i) { return { label: String(i.label).slice(0, 40), amount: Math.max(0, Math.round(num(i.amount))) }; }), note: String((r.cost && r.cost.note) || '').slice(0, 200) }, ideas: L(r.ideas, 7), travel: L(r.travel, 4), tips: L(r.tips, 3), whenToBook: String(r.whenToBook || '').slice(0, 200) };
    t2.sources = learnLinks(j.sources, 5); t2.resAt = today(); tripSave(t2); rerender();
  });
}); };

/* 3. money: the shared fund and "when can we go?" from your own forecast */
function tripReady(t) {
  var tg = tripTarget(t); if (!tg) return null; var g = tripGoalOf(t), have = tripHave(g), left = Math.max(0, tg - have), mine = r2(left / 2);
  var f = forecast(365), fl = floorOf('spend'), days = f.days, n = days.length, suf = new Array(n), m = Infinity;
  for (var i = n - 1; i >= 0; i--) { m = Math.min(m, days[i].chk - fl); suf[i] = m; }
  var ready = null; if (mine <= 0) ready = today(); else for (var k = 0; k < n; k++) if (suf[k] >= mine) { ready = days[k].d; break; }
  var by = t.start || null, pays = by ? paydaysBetween(addDays(today(), 1), by).length : 0;
  return { target: tg, have: have, left: left, mine: mine, ready: ready, perPay: by && pays ? Math.ceil(mine / pays) : 0, pays: pays, by: by };
}
function tripMoneyHtml(t) {
  var g = tripGoalOf(t), tg = tripTarget(t), h = trSect('Money');
  if (!tg) return h + '<div class="glass pad"><p class="small" style="margin:0">Research the trip or set a budget (edit ✎) to see when you can afford it.</p></div>';
  var have = tripHave(g), pct = Math.min(100, have / tg * 100);
  h += '<div class="glass pad">' + (g ? '<div class="flex" style="justify-content:space-between"><b>Trip fund</b><span><b>' + money(have) + '</b> <span class="small muted">of ' + money(tg) + '</span></span></div><div class="trbar"><i style="width:' + pct.toFixed(1) + '%"></i></div><div class="flex mt"><button class="tp-btn tp-sm" data-act="shContrib" data-id="' + g.id + '">Add money</button></div>' :
    '<div class="flex" style="justify-content:space-between"><span>About <b>' + money(tg) + '</b> for both of you</span><button class="tp-btn tp-sm" data-act="tripFund" data-id="' + t.id + '">Start a trip fund</button></div>');
  var r = tripReady(t), mo = tripMonths(t, 'best'), ch = tripMonths(t, 'cheap');
  if (r) {
    h += '<div class="trready"><b>When can we go?</b>';
    if (r.left <= 0) h += '<p class="small" style="margin:4px 0 0">The fund covers it. Book when the price is right.</p>';
    else {
      h += '<p class="small" style="margin:4px 0 0">Your half is <b>' + money(r.mine) + '</b>. ' + (r.ready ? (r.ready === today() ? 'You could put that in today and stay above your checking cushion.' : 'Your forecast can spare it by <b>' + shortDate(r.ready) + (parseD(r.ready).getFullYear() !== parseD(today()).getFullYear() ? ', ' + parseD(r.ready).getFullYear() : '') + '</b> without going under your cushion.') : 'Your forecast doesn’t have that much to spare in the next year. A smaller trip, more time, or cutting a bill would change that.') + '</p>';
      if (r.perPay) h += '<p class="small" style="margin:4px 0 0">To have it by ' + shortDate(r.by) + ': <b>' + money(r.perPay) + '</b> from each of your ' + r.pays + ' paycheck' + (r.pays === 1 ? '' : 's') + ' between now and then.</p>';
      var win = tripWindow(r.ready, mo, ch); if (win) h += '<p class="small" style="margin:4px 0 0">' + win + '</p>';
      h += '<p class="small muted" style="margin:6px 0 0">From your own forecast. ' + esc(shThem().name) + '’s phone works out their half from theirs.</p>';
    }
    h += '</div>';
  }
  return h + '</div>';
}
function tripWindow(ready, best, cheap) {
  if (!ready || !best || !best.length) return ''; var d = parseD(ready), y = d.getFullYear(), mth = d.getMonth() + 1, pick = function (list) { for (var i = 0; i < 24; i++) { var m = ((mth - 1 + i) % 12) + 1; if (list.indexOf(m) >= 0) return { m: m, y: y + Math.floor((mth - 1 + i) / 12) }; } return null; };
  var both = best.filter(function (m) { return cheap.indexOf(m) >= 0; }), w = pick(both.length ? both : best); if (!w) return '';
  return 'Earliest good window after that: <b>' + MONTHS[w.m - 1] + ' ' + w.y + '</b>' + (both.length ? ' (good weather and cheaper)' : '') + '.';
}
ACT.tripFund = function (d) { var t = tripById(d.id); if (!t) return; var tg = tripTarget(t); if (!tg) return; var g = { id: 'g' + uid(), name: 'Trip: ' + (t.title || t.dest), target: tg, due: t.start || '' }; shTouch('goals', g); t.goal = g.id; tripSave(t); rerender(); toast('Trip fund started. You can both add money to it.'); };

/* 4. dates: flexible search, and the travel days on the calendar */
function tripDatesHtml(t) {
  var key = 'tdates' + t.id, h = trSect('Dates');
  if (t.opts && t.opts.list && t.opts.list.length) {
    var busy = tripBusy();
    h += '<div class="glass">' + t.opts.list.map(function (o, i) { var clash = busy.filter(function (b) { return b.d >= o.depart && b.d <= o.ret; }); return '<div class="tp-row static"><span class="tp-t"><b>' + shortDate(o.depart) + ' to ' + shortDate(o.ret) + (o.fare ? ' · ' + money(o.fare) + ' each' : '') + '</b><span>' + esc(o.note || '') + (clash.length ? ' · <span class="neg">Clashes with ' + esc(clash[0].t) + '</span>' : '') + '</span></span><button class="tp-btn tp-ghost tp-sm" data-act="tripUseDates" data-id="' + t.id + '" data-a="' + i + '">Use</button></div>'; }).join('') + '</div>' + (t.opts.note ? '<p class="small muted">' + esc(t.opts.note) + '</p>' : '');
  }
  if (t.start) h += '<div class="glass pad"><div class="flex" style="justify-content:space-between"><span><b>' + dowDate(t.start) + '</b>' + (t.end ? ' to ' + dowDate(t.end) : '') + '</span></div><div class="flex mt">' + (t.cal ? '<span class="small muted">On your calendar</span>' : '<button class="tp-btn tp-sm" data-act="tripCal" data-id="' + t.id + '">Add travel days to the calendar</button>') + '<button class="tp-btn tp-ghost tp-sm" data-act="tripFind" data-id="' + t.id + '">Find cheaper dates</button></div></div>';
  else h += '<div class="glass pad"><p class="small" style="margin-top:0">Pick a window and Tally finds the cheapest dates, skipping days already on your calendar.</p><button class="tp-btn tp-sm" data-act="tripFind" data-id="' + t.id + '"' + (AIB[key] ? ' disabled' : '') + '>' + (AIB[key] ? 'Working…' : 'Find the best dates') + '</button></div>';
  return h;
}
function tripBusy() { return shAgenda(today(), addDays(today(), 400)).map(function (e) { return { d: e.d, t: e.x.title }; }); }
ACT.tripFind = function (d) {
  var t = tripById(d.id); if (!t) return; var mo = tripMonths(t, 'cheap')[0] || tripMonths(t, 'best')[0] || 0, s = today(), y = parseD(s).getFullYear();
  if (mo) { var cand = y + '-' + pad(mo) + '-01'; if (cand < s) cand = (y + 1) + '-' + pad(mo) + '-01'; s = cand; }
  sheet(sxHead('Find the best dates') + '<div class="fgrid">' + textField('tf_a', 'Earliest', s, '', 'date') + textField('tf_b', 'Latest', addDays(s, 60), '', 'date') + textField('tf_n', 'Nights', t.nights || 4, '') + textField('tf_from', 'Leaving from', t.from || tripFrom(), '') + '</div><div class="acts"><button class="tp-btn" data-act="tripFindGo" data-id="' + t.id + '">Search fares</button></div>');
};
ACT.tripFindGo = function (d) {
  var t = tripById(d.id); if (!t) return; var a = val('tf_a'), b = val('tf_b'), n = Math.max(1, Math.round(num(val('tf_n'))) || 4), from = val('tf_from').trim();
  if (!a || !b || b < a) { toast('Pick a window: earliest before latest.'); return; } if (!from) { toast('Where are you leaving from?'); return; }
  t.from = from; t.nights = n; tripSave(t); closeSheet();
  aiGate(function () { aiRun('tdates' + t.id, aiTask('tripdates', { from: from, to: t.dest, window: { start: a, end: b }, nights: n, travelers: 2, busy: tripBusy().filter(function (x) { return x.d >= a && x.d <= b; }).slice(0, 30) }), function (j) {
    var r = j.data || {}, ok = function (x) { return /^\d{4}-\d\d-\d\d$/.test(x || ''); }, t2 = tripById(t.id); if (!t2) return;
    t2.opts = { list: (r.options || []).filter(function (o) { return o && ok(o.depart) && ok(o.ret) && o.ret > o.depart; }).slice(0, 5).map(function (o) { return { depart: o.depart, ret: o.ret, fare: num(o.fare) > 0 ? Math.round(num(o.fare)) : 0, note: String(o.note || '').slice(0, 140) }; }), note: String(r.note || '').slice(0, 200), at: today() };
    tripSave(t2); rerender(); if (!t2.opts.list.length) toast('No dates came back for that window. Try a wider one.');
  }); });
};
ACT.tripUseDates = function (d) { var t = tripById(d.id), o = t && t.opts && t.opts.list[+d.a]; if (!o) return; var was = { start: t.start, end: t.end, name: t.title || t.dest }; t.start = o.depart; t.end = o.ret; t.nights = daysBetween(o.depart, o.ret); if (o.fare) { t.fare = t.fare || {}; t.fare.log = (t.fare.log || []).concat([{ d: today(), p: o.fare }]).slice(-20); } delete t.opts; tripCalSync(t, was); tripSave(t); rerender(); toast('Dates set: ' + shortDate(o.depart) + ' to ' + shortDate(o.ret) + '.'); };
ACT.tripCal = function (d) {
  var t = tripById(d.id); if (!t || !t.start) return; var now = new Date().toISOString(), nm = t.title || t.dest, a = 'p' + uid(), b = '';
  shTouch('plans', { id: a, by: SH.cfg.me, addedAt: now, title: 'Leave for ' + nm, date: t.start, time: '', who: '', rep: '', note: 'Trip: Together › Trips' });
  if (t.end && t.end !== t.start) { b = 'p' + uid(); shTouch('plans', { id: b, by: SH.cfg.me, addedAt: now, title: 'Home from ' + nm, date: t.end, time: '', who: '', rep: '', note: '' }); }
  t.cal = true; t.calIds = [a, b]; tripSave(t); rerender(); toast('Added to the calendar.');
};

/* 5. price watch: flights and a place to stay, with targets */
function tripWatchHtml(t) {
  var f = t.fare || {}, s = t.stay || {}, fl = (f.log || []).slice(-1)[0], sl = (s.log || []).slice(-1)[0], low = function (log) { return log && log.length ? Math.min.apply(null, log.map(function (x) { return x.p; })) : 0; };
  var row = function (kind, lbl, last, lo, target, unit) { return '<div class="trwatch"><div class="flex" style="justify-content:space-between;flex-wrap:nowrap"><b>' + lbl + '</b><span>' + (last ? '<b>' + money(last.p) + '</b> <span class="small muted">' + unit + ', ' + shortDate(last.d) + '</span>' : '<span class="small muted">Not checked yet</span>') + '</span></div><div class="small muted">' + [lo ? 'Lowest seen ' + money(lo) : '', target ? 'Alert at ' + money(target) + ' or less' : 'No alert set', last && last.n ? last.n : ''].filter(Boolean).map(esc).join(' · ') + '</div></div>'; };
  var h = trSect('Price watch') + '<div class="glass pad">';
  if (!t.start || !t.from) return h + '<p class="small" style="margin:0">Set dates and where you leave from, and Tally watches flight and lodging prices, and tells you both when they drop below your targets.</p></div>';
  h += row('fare', 'Flights', fl, low(f.log), f.target, 'each') + row('stay', 'Place to stay', sl, low(s.log), s.target, 'a night');
  return h + '<div class="flex mt">' + aiBusyBtn('twatch' + t.id, 'Check now', 'tripWatchNow', { id: t.id }) + '<button class="tp-btn tp-ghost tp-sm" data-act="tripTargets" data-id="' + t.id + '">Set alerts</button></div><p class="small muted mb0">Tally checks about once a week when either of you opens the app.</p></div>';
}
ACT.tripTargets = function (d) { var t = tripById(d.id); if (!t) return; sheet(sxHead('Price alerts') + '<div class="fgrid">' + moneyField('tt_f', 'Flight, per person', (t.fare || {}).target || '', 'Alert at or below') + moneyField('tt_s', 'Lodging, per night', (t.stay || {}).target || '', 'Alert at or below') + '</div>' + seg('tt_style', [['budget', 'Budget'], ['mid', 'Mid-range'], ['nice', 'Nice']], (t.stay || {}).style || 'mid') + '<div class="acts"><button class="tp-btn" data-act="tripTargetsGo" data-id="' + t.id + '">Save</button></div>'); };
ACT.tripTargetsGo = function (d) { var t = tripById(d.id); if (!t) return; t.fare = t.fare || {}; t.stay = t.stay || {}; t.fare.target = Math.round(num(val('tt_f'))); t.stay.target = Math.round(num(val('tt_s'))); t.stay.style = val('tt_style'); tripSave(t); closeSheet(); rerender(); toast('Alerts saved for both of you.'); };
ACT.tripWatchNow = function (d) { aiGate(function () { tripWatch(d.id, false); }); };
function tripWatch(id, quiet) {
  var t = tripById(id); if (!t || !t.start || !t.from) return Promise.resolve(); var key = 'twatch' + id; if (AIB[key]) return Promise.resolve(); AIB[key] = true; if (!quiet) rerender();
  var fare = aiTask('fare', { from: t.from, to: t.dest, depart: t.start, returnDate: t.end || addDays(t.start, t.nights || 4), travelers: 2 }).then(function (j) { return j.data || {}; }, function () { return {}; });
  var stay = aiTask('stay', { place: t.dest, checkin: t.start, checkout: t.end || addDays(t.start, t.nights || 4), guests: 2, style: (t.stay || {}).style || 'mid' }).then(function (j) { return j.data || {}; }, function () { return {}; });
  return Promise.all([fare, stay]).then(function (r) {
    AIB[key] = false; var t2 = tripById(id); if (!t2) return; var hits = [];
    var add = function (k, price, note) { if (!(num(price) > 0)) return; var o = t2[k] = t2[k] || {}; var p = Math.round(num(price)); o.log = (o.log || []).concat([{ d: today(), p: p, n: String(note || '').slice(0, 120) }]).slice(-20); if (o.target && p <= o.target && o.hit !== p) { o.hit = p; hits.push((k === 'fare' ? 'Flights to ' + t2.dest + ': ' + money(p) + ' each' : 'Stay in ' + t2.dest + ': ' + money(p) + ' a night') + ', under your ' + money(o.target) + ' alert'); } };
    add('fare', r[0].price, [r[0].airline, r[0].stops].filter(Boolean).join(', ')); add('stay', r[1].perNight, r[1].where);
    t2.watchAt = today(); tripSave(t2); rerender();
    if (hits.length) { toast('Price drop! ' + hits.join('. ') + '.'); tripPush('✈ Price drop: ' + hits.join('. ') + '.', id); }
    else if (!quiet) toast(num(r[0].price) > 0 || num(r[1].perNight) > 0 ? 'Prices updated.' : 'Couldn’t find current prices for those dates.');
  });
}
/* weekly, on open: one trip a day at most, only for dated trips still ahead */
function tripAutoWatch() {
  try { if (!tripsOn() || !CLOUD.on() || !S.profile.aiOk || S.profile.tripWatchDay === today()) return; } catch (e) { return; }
  var due = shLive('trips').filter(function (t) { return tripPhase(t) === 'soon' && t.from && (!t.watchAt || daysBetween(t.watchAt, today()) >= 7); })[0];
  if (!due) return; S.profile.tripWatchDay = today(); save(true);
  due.watchAt = today(); tripSave(due); /* claimed on the shared trip first, so the other phone skips it */
  tripWatch(due.id, true);
}
setTimeout(tripAutoWatch, 9000);

/* 6. booking checklist: to-dos with dates, shared, with morning reminders */
function tripTodos(t) { return shLive('todo').filter(function (x) { return x.trip === t.id; }).sort(function (a, b) { return (a.done ? 1 : 0) - (b.done ? 1 : 0) || ((a.due || '9') < (b.due || '9') ? -1 : 1); }); }
function tripChecklistHtml(t) {
  var list = tripTodos(t), key = 'tcheck' + t.id, h = trSect('Booking checklist');
  if (!list.length) return h + '<div class="glass pad"><p class="small" style="margin-top:0">Book flights by X, free cancellation ends Y, passport check: each one a shared to-do with a date and a morning reminder.</p>' + (t.start ? aiBusyBtn(key, 'Make the checklist', 'tripChecklist', { id: t.id }) : '<span class="small muted">Set dates first.</span>') + '</div>';
  return h + '<div class="glass">' + list.map(function (x) { var late = !x.done && x.due && x.due < today(); return '<div class="tp-row static chkrow' + (x.done ? ' done trdone' : '') + '">' + trChk('todoDone', x.id, '', x.done, x.text) + '<span class="tp-t"><b>' + esc(x.text) + '</b><span' + (late ? ' class="neg"' : '') + '>' + (x.due ? (late ? 'Was due ' : 'By ') + shortDate(x.due) : '') + (x.why ? ' · ' + esc(x.why) : '') + '</span></span></div>'; }).join('') + '</div>';
}
ACT.tripChecklist = function (d) { var t = tripById(d.id); if (!t) return; aiGate(function () {
  aiRun('tcheck' + t.id, aiTask('tripcheck', { dest: t.dest, from: t.from, start: t.start, end: t.end, international: t.res ? t.res.international : null, entry: t.res ? t.res.entry : '', done: tripBooksOf(t).map(function (b) { return b.kind + ': ' + b.title; }) }), function (j) {
    var now = new Date().toISOString(), td = today(), n = 0;
    ((j.data || {}).items || []).slice(0, 10).forEach(function (x) { if (!x || !x.text) return; var due = /^\d{4}-\d\d-\d\d$/.test(x.due || '') ? (x.due < td ? td : x.due) : ''; shTouch('todo', { id: 'd' + uid(), text: String(x.text).slice(0, 100), why: String(x.why || '').slice(0, 120), who: '', due: due, done: false, daily: true, trip: t.id, by: SH.cfg.me, addedAt: now }); n++; });
    rerender(); toast(n ? n + ' to-dos added, each with a morning reminder. They’re in To-do too.' : 'No checklist came back. Try again.');
  });
}); };

/* 7. confirmations: paste or screenshot, read into the calendar */
function tripBookingsHtml(t) {
  var b = tripBooksOf(t), h = trSect('Bookings', '<button data-act="tripConf" data-id="' + t.id + '">+ Add</button>');
  if (!b.length) return h + '<div class="glass pad"><p class="small" style="margin-top:0">Paste a confirmation email or pick a screenshot. Tally pulls out the times, confirmation numbers and addresses, and puts them on your calendar.</p><button class="tp-btn tp-sm" data-act="tripConf" data-id="' + t.id + '">Add a confirmation</button></div>';
  return h + '<div class="glass">' + b.map(function (x) { return '<div class="tp-row static"><span class="tp-t"><b>' + esc(x.title) + '</b><span>' + esc([x.date ? dowDate(x.date) + (x.time ? ' ' + timeTxt(x.time) : '') : '', x.conf ? 'Conf. ' + x.conf : '', x.address, x.note].filter(Boolean).join(' · ')) + '</span></span></div>'; }).join('') + '</div>';
}
ACT.tripConf = function (d) { TCONF = { id: d.id, img: '' }; tconfPaint(); };
function tconfPaint() {
  var c = TCONF; if (!c) return;
  if (c.items) { sheet(sxHead('Found in the confirmation') + (c.items.length ? '<div class="glass">' + c.items.map(function (x, i) { return '<label class="tp-row static" for="tc_' + i + '"><input type="checkbox" class="tick" id="tc_' + i + '" checked><span class="tp-t"><b>' + esc(x.title) + '</b><span>' + esc([x.date ? dowDate(x.date) : '', timeTxt(x.time), x.conf ? 'Conf. ' + x.conf : '', x.note].filter(Boolean).join(' · ')) + '</span></span></label>'; }).join('') + '</div><div class="acts"><button class="tp-btn" data-act="tconfAdd">Add to the trip and calendar</button></div>' : '<div class="empty">Nothing with a date came out of that. Try the full email text, or a clearer screenshot.</div><div class="acts"><button class="tp-btn" data-act="tripConf" data-id="' + c.id + '">Try again</button></div>')); return; }
  sheet(sxHead('Add a confirmation') + '<label class="tp-label" for="tc_text">Paste the confirmation</label><textarea class="tp-input" id="tc_text" rows="6" placeholder="Paste the email text here"></textarea>' +
    '<label class="tp-label">Or a screenshot</label><label class="tp-btn tp-ghost tp-sm trfile">' + (c.img ? '✓ Screenshot ready' : 'Choose a screenshot') + '<input type="file" accept="image/*" id="tc_img" hidden></label>' +
    '<p class="small muted">Only what’s in it gets used. Nothing is booked or changed.</p><div class="acts">' + aiBusyBtn('tconf', 'Read it', 'tconfGo') + '</div>');
  var inp = document.getElementById('tc_img'); if (inp) inp.addEventListener('change', function () { var f = inp.files && inp.files[0]; if (!f) return; imgShrink(f, 1600).then(function (u) { if (!TCONF) return; var keep = val('tc_text'); TCONF.img = u; tconfPaint(); var ta = document.getElementById('tc_text'); if (ta) ta.value = keep; }).catch(function () { toast('Couldn’t read that picture.'); }); });
}
function imgShrink(f, max) {
  return new Promise(function (res, rej) { var u = URL.createObjectURL(f), im = new Image(); im.onload = function () { var k = Math.min(1, max / Math.max(im.width, im.height)), cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u); res(cv.toDataURL('image/jpeg', 0.85)); }; im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('bad image')); }; im.src = u; });
}
ACT.tconfGo = function () {
  var c = TCONF; if (!c) return; var text = val('tc_text').trim(); if (!text && !c.img) { toast('Paste the confirmation or pick a screenshot.'); return; } var t = tripById(c.id);
  aiGate(function () { aiRun('tconf', aiTask('confirm', { text: text, image: c.img || undefined, trip: t ? t.dest + (t.start ? ', ' + t.start + ' to ' + t.end : '') : '' }), function (j) {
    if (TCONF !== c) return; var ok = function (x) { return /^\d{4}-\d\d-\d\d$/.test(x || ''); };
    c.items = ((j.data || {}).items || []).filter(function (x) { return x && x.title && ok(x.date); }).slice(0, 8).map(function (x) { return { kind: String(x.kind || 'other').slice(0, 10), title: String(x.title).slice(0, 80), date: x.date, time: /^\d\d:\d\d$/.test(x.time || '') ? x.time : '', endDate: ok(x.endDate) ? x.endDate : '', conf: String(x.conf || '').slice(0, 30), address: String(x.address || '').slice(0, 120), note: String(x.note || '').slice(0, 160) }; });
    tconfPaint();
  }); });
};
ACT.tconfAdd = function () {
  var c = TCONF, t = c && tripById(c.id); if (!t || !c.items) return; var now = new Date().toISOString(), n = 0; tripMove(t);
  var o0 = tripBooksOf(t).reduce(function (m, x) { return Math.max(m, +x.o || 0); }, -1) + 1;
  c.items.forEach(function (x, i) { if (!checked('tc_' + i)) return; n++; shTouch('tripbook', { id: 'b' + uid(), trip: t.id, o: o0 + i, kind: x.kind, title: x.title, date: x.date, time: x.time, endDate: x.endDate, conf: x.conf, address: x.address, note: x.note }); shTouch('plans', { id: 'p' + uid(), by: SH.cfg.me, addedAt: now, title: x.title, date: x.date, time: x.time, who: '', rep: '', note: [x.conf ? 'Confirmation ' + x.conf : '', x.address, x.note].filter(Boolean).join(' · ').slice(0, 300) }); });
  if (!n) { toast('Tick at least one.'); return; } TCONF = null; closeSheet(); rerender(); toast('Added ' + n + ' to the trip and the calendar.');
};

/* 8. which card to pay with: only your own cards, never a new one */
function tripCardHtml(t) {
  var mine = (S.profile.tripCards || {})[t.id], cards = S.cards.filter(function (c) { return !c.off; }), h = trSect('Which card to book with');
  if (!cards.length) return '';
  if (!mine) return h + '<div class="glass pad"><p class="small" style="margin-top:0">Tally checks your own cards for foreign transaction fees, trip insurance and travel points. Just for you; ' + esc(shThem().name) + ' checks theirs.</p>' + aiBusyBtn('tcard' + t.id, 'Check my cards', 'tripCard', { id: t.id }) + '</div>';
  return h + '<div class="glass pad"><b>' + esc(mine.pick) + '</b><p class="small" style="margin:4px 0">' + esc(mine.why) + '</p>' + (mine.avoid ? '<p class="small muted" style="margin:4px 0">' + esc(mine.avoid) + '</p>' : '') + (mine.note ? '<p class="small muted" style="margin:4px 0">' + esc(mine.note) + '</p>' : '') + '<p class="small muted mb0">Just for you. Check your card’s terms before you rely on a benefit.</p></div>';
}
ACT.tripCard = function (d) { var t = tripById(d.id); if (!t) return; aiGate(function () {
  var cards = S.cards.filter(function (c) { return !c.off; }).map(function (c) { return { name: c.name, perks: [c.perk, c.note].filter(Boolean).join('; ').slice(0, 160) }; });
  aiRun('tcard' + t.id, aiTask('cardpick', { trip: t.dest, international: t.res ? t.res.international : null, cards: cards }), function (j) { var r = j.data || {}; S.profile.tripCards = S.profile.tripCards || {}; S.profile.tripCards[t.id] = { pick: String(r.pick || '').slice(0, 60), why: String(r.why || '').slice(0, 300), avoid: String(r.avoid || '').slice(0, 200), note: String(r.note || '').slice(0, 200) }; save(true); rerender(); });
}); };

/* 9. packing: a list on the trip, things to buy go to the shopping list */
function tripPackHtml(t) {
  var p = tripPackOf(t), key = 'tpack' + t.id, h = trSect('Packing', p.length ? '<button data-act="tripPack" data-id="' + t.id + '"' + (AIB[key] ? ' disabled' : '') + '>' + (AIB[key] ? 'Working…' : 'Redo') + '</button>' : '');
  if (!p.length) return h + '<div class="glass pad"><p class="small" style="margin-top:0">A list made from the weather and what you’re doing. Things you’ll need to buy can go on the shopping list.</p>' + (t.start ? aiBusyBtn(key, 'Make a packing list', 'tripPack', { id: t.id }) : '<span class="small muted">Set dates first.</span>') + '</div>';
  var cats = {}, done = p.filter(function (x) { return x.done; }).length, buy = p.filter(function (x) { return x.buy && !x.done && !x.sent; }).length; p.forEach(function (x, i) { (cats[x.cat] = cats[x.cat] || []).push([x, i]); });
  return h + (t.weather ? '<p class="small muted" style="margin:0 2px 8px">' + esc(t.weather) + '</p>' : '') + '<div class="glass pad"><div class="flex" style="justify-content:space-between"><span class="small muted">' + done + ' of ' + p.length + ' packed</span>' + (buy ? '<button class="tp-btn tp-ghost tp-sm" data-act="tripPackBuy" data-id="' + t.id + '">Add ' + buy + ' to shopping</button>' : '') + '</div>' +
    Object.keys(cats).map(function (k) { return '<label class="tp-label">' + esc(k) + '</label>' + cats[k].map(function (a) { var x = a[0]; return '<div class="trpack chkrow' + (x.done ? ' trdone' : '') + '">' + trChk('tripPackTick', x.id, t.id, x.done, x.name) + '<span>' + esc(x.name) + (x.buy ? ' <span class="small muted">· to buy' + (x.sent ? ', on the list' : '') + '</span>' : '') + '</span></div>'; }).join(''); }).join('') + '</div>';
}
ACT.tripPack = function (d) { var t = tripById(d.id); if (!t) return; aiGate(function () {
  var r = t.res || {}; aiRun('tpack' + t.id, aiTask('packing', { dest: t.dest, start: t.start, end: t.end, plans: (r.ideas || []).slice(0, 5), bookings: tripBooksOf(t).map(function (b) { return b.title; }).slice(0, 6) }), function (j) {
    var t2 = tripById(t.id); if (!t2) return; var cats = ['Clothes', 'Toiletries', 'Gear', 'Documents', 'Tech', 'Other'];
    var items = ((j.data || {}).items || []).filter(function (x) { return x && x.name; }).slice(0, 40); if (!items.length) { rerender(); toast('No packing list came back. Try again.'); return; }
    tripMove(t2); tripRaw('trippack', t2.id).forEach(function (x) { if (!x.del) shTouch('trippack', { id: x.id, trip: t2.id, del: true }); }); /* a redo replaces the list */
    items.forEach(function (x, i) { shTouch('trippack', { id: 'k' + uid(), trip: t2.id, o: i, name: String(x.name).slice(0, 50), cat: cats.indexOf(x.cat) >= 0 ? x.cat : 'Other', buy: !!x.buy, done: false }); });
    t2.weather = String((j.data || {}).weather || '').slice(0, 160); tripSave(t2); rerender();
  });
}); };
ACT.tripPackTick = function (d) { var t = tripById(d.a); if (!t) return; tripMove(t); var x = tripPackOf(t).filter(function (i) { return i.id === d.id; })[0]; if (!x) return; x.done = !x.done; shTouch('trippack', x); rerender(); };
ACT.tripPackBuy = function (d) {
  var t = tripById(d.id); if (!t) return; var now = new Date().toISOString(), n = 0, have = shLive('shop');
  tripMove(t); tripPackOf(t).forEach(function (x) { if (!x.buy || x.done || x.sent) return; var old = have.filter(function (i) { return i.name.toLowerCase() === x.name.toLowerCase(); })[0]; if (old) { old.got = false; old.addedAt = now; shTouch('shop', old); } else shTouch('shop', { id: 'i' + uid(), name: x.name, qty: '', got: false, n: 0, by: SH.cfg.me, addedAt: now, store: '', sec: guessSec(x.name) }); x.sent = true; shTouch('trippack', x); n++; });
  rerender(); toast(n + ' added to the shopping list.');
};

/* 10. trip mode: while you're away */
function tripSpent(t) {
  var to = t.end && t.end < today() ? t.end : today(), ex = S.profile.tripx || {};
  var mine = everyday(t.start, to).filter(function (x) { return +x.amt > 0 && !ex[x.id]; });
  var shared = shLive('exp').filter(function (e) { return e.date >= t.start && e.date <= to; });
  return { list: mine, mine: sumAmt(mine), shared: shared, sharedT: sumAmt(shared) };
}
function tripModeHtml(t, full) {
  var tg = tripTarget(t), pre = +t.prepaid || 0, sp = tripSpent(t), half = tg ? Math.max(0, (tg - pre) / 2) : 0, daysLeft = Math.max(1, daysBetween(today(), t.end || today()) + 1), left = r2(half - sp.mine), perDay = left / daysLeft;
  var h = (full ? trSect('Trip mode') : '') + '<div class="glass pad trmode"><div class="flex" style="justify-content:space-between;flex-wrap:nowrap"><span><b>' + (full ? 'You’ve spent' : esc(t.title || t.dest) + ': day ' + (daysBetween(t.start, today()) + 1)) + '</b>' + (full ? '' : '<span class="small muted" style="display:block">You’ve spent ' + money(sp.mine) + '</span>') + '</span>' + (full ? '<b class="disp">' + money(sp.mine) + '</b>' : '') + '</div>';
  if (half) h += '<div class="trbar"><i class="' + (left < 0 ? 'over' : '') + '" style="width:' + Math.min(100, sp.mine / half * 100).toFixed(1) + '%"></i></div><p class="small" style="margin:6px 0 0">' + (left >= 0 ? '<b>' + money(perDay) + '</b> a day left for you' + (daysLeft > 1 ? ' for the next ' + daysLeft + ' days' : ' today') + ' (your half of ' + money(tg - pre) + ' after what was paid ahead).' : 'You’re <b>' + money(-left) + '</b> over your half of the budget.') + '</p>';
  else h += '<p class="small muted" style="margin:6px 0 0">Set a budget on the trip (✎) to see what’s left each day.</p>';
  if (sp.sharedT) h += '<p class="small" style="margin:6px 0 0">Shared expenses logged: ' + money(sp.sharedT) + ' (' + [shMe(), shThem()].map(function (p) { return esc(p.name) + ' paid ' + money(sumAmt(sp.shared.filter(function (e) { return e.payer === p.id; }))); }).join(', ') + ')</p>';
  if (full) {
    h += '<div class="flex mt"><button class="tp-btn tp-sm" data-act="shExp">+ Shared expense</button>' + (sp.list.length ? '<button class="tp-btn tp-ghost tp-sm" data-act="tripTx" data-id="' + t.id + '">' + (TRIPX[t.id] ? 'Hide' : 'See') + ' my ' + sp.list.length + ' charges</button>' : '') + '</div>';
    if (TRIPX[t.id]) { var ex = S.profile.tripx || {}; h += '<div class="trtx">' + everyday(t.start, t.end && t.end < today() ? t.end : today()).filter(function (x) { return +x.amt > 0; }).map(function (x) { return '<div class="trpack chkrow' + (ex[x.id] ? ' trdone' : '') + '">' + trChk('tripTxTick', x.id, '', !ex[x.id], x.note || 'charge') + '<span>' + esc(shortDate(x.date) + ' · ' + (x.note || x.cat || 'Charge')) + ' <b>' + money(x.amt) + '</b></span></div>'; }).join('') + '<p class="small muted">Untick anything that wasn’t part of the trip.</p></div>'; }
  } else h += '<button class="tp-btn tp-ghost tp-sm mt" data-act="tripGo" data-id="' + t.id + '">Open the trip</button>';
  return h + '</div>';
}
ACT.tripTx = function (d) { TRIPX[d.id] = !TRIPX[d.id]; rerender(); };
ACT.tripTxTick = function (d) { var ex = S.profile.tripx = S.profile.tripx || {}; if (ex[d.id]) delete ex[d.id]; else ex[d.id] = 1; save(true); rerender(); };

/* 11. the recap */
function tripRecapHtml(t) {
  var me = SH.cfg.me, rs = shLive('triprate').filter(function (x) { return x.trip === t.id; }), mine = rs.filter(function (x) { return x.who === me; })[0], sp = tripSpent(t), est = tripTarget(t);
  var spentAll = (+t.prepaid || 0) + rs.reduce(function (s, x) { return s + (x.who === me ? 0 : +x.spent || 0); }, 0) + sp.mine, both = rs.some(function (x) { return x.who !== me && x.spent != null; });
  var h = trSect('How it went') + '<div class="glass pad"><div class="kv"><span>Estimated</span><b>' + (est ? money(est) : '—') + '</b></div><div class="kv"><span>Actual' + (both ? '' : ' so far') + '</span><b>' + money(spentAll) + '</b></div>' +
    '<p class="small muted" style="margin:4px 0 8px">' + (+t.prepaid ? money(t.prepaid) + ' paid ahead, plus ' : '') + 'your ' + money(sp.mine) + ' on the trip' + (both ? ', plus ' + esc(shThem().name) + '’s.' : '. ' + esc(shThem().name) + '’s part shows once they open this recap.') + (est && both ? ' ' + (spentAll <= est ? money(est - spentAll) + ' under the estimate.' : money(spentAll - est) + ' over the estimate.') : '') + '</p>';
  h += rs.filter(function (x) { return x.stars > 0; }).map(function (x) { return '<div class="trrate"><b>' + esc(shPerson(x.who).name) + '</b> ' + '★★★★★'.slice(0, x.stars || 0) + '<span class="muted">' + '★★★★★'.slice(0, 5 - (x.stars || 0)) + '</span> · ' + esc({ yes: 'would go again', maybe: 'maybe again', no: 'once was enough' }[x.again] || '') + (x.note ? '<br><span class="small">' + esc(x.note) + '</span>' : '') + '</div>'; }).join('');
  h += '<div class="flex mt"><button class="tp-btn tp-sm' + (mine && mine.stars ? ' tp-ghost' : '') + '" data-act="tripRate" data-id="' + t.id + '">' + (mine && mine.stars ? 'Change my rating' : 'Rate the trip') + '</button></div>';
  var songs = typeof shLive === 'function' ? shLive('songs') : [], sg = t.song && songs.filter(function (s) { return s.id === t.song; })[0];
  h += '<div class="trsong"><label class="tp-label" for="tr_song">The song from this trip</label>' + (sg ? '<button class="tp-row" data-act="songGo" data-id="' + sg.id + '"><span class="tp-tile">' + TP.svg('music') + '</span><span class="tp-t"><b>' + esc(sg.title) + '</b><span>Open the song</span></span></button>' : '') +
    (songs.length ? '<select class="tp-input" id="tr_song" data-id="' + t.id + '"><option value="">' + (sg ? 'Change…' : 'Pick a song…') + '</option>' + songs.map(function (s) { return '<option value="' + s.id + '">' + esc(s.title) + '</option>'; }).join('') + '</select>' : '<p class="small muted">Make a song in the music tab and you can pin it here.</p>') + '</div>';
  /* keep my own trip spending on my rating, so the recap can add up both phones */
  if (mine && mine.spent !== sp.mine) { mine.spent = sp.mine; setTimeout(function () { shTouch('triprate', mine); }, 0); }
  else if (!mine && rs.length < 2) setTimeout(function () { if (!shLive('triprate').some(function (x) { return x.trip === t.id && x.who === me; })) shTouch('triprate', { id: (t.id + '_' + me).slice(0, 40), trip: t.id, who: me, stars: 0, again: '', note: '', spent: sp.mine }); }, 0);
  return h + '</div>';
}
ACT.tripRate = function (d) {
  var t = tripById(d.id); if (!t) return; var me = SH.cfg.me, r = shLive('triprate').filter(function (x) { return x.trip === t.id && x.who === me; })[0] || {};
  sheet(sxHead('Rate ' + (t.title || t.dest)) + '<label class="tp-label">Stars</label>' + seg('tr_st', [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5']], String(r.stars || 4)) + '<label class="tp-label">Go again?</label>' + seg('tr_ag', [['yes', 'Yes'], ['maybe', 'Maybe'], ['no', 'Once was enough']], r.again || 'yes') + textField('tr_note', 'Best part, or what to skip next time', r.note || '', '') + '<div class="acts"><button class="tp-btn" data-act="tripRateGo" data-id="' + t.id + '">Save</button></div>');
};
ACT.tripRateGo = function (d) { var t = tripById(d.id); if (!t) return; var me = SH.cfg.me; shTouch('triprate', { id: (t.id + '_' + me).slice(0, 40), trip: t.id, who: me, stars: +val('tr_st') || 0, again: val('tr_ag'), note: val('tr_note').trim().slice(0, 200), spent: tripSpent(t).mine }); closeSheet(); rerender(); toast('Saved. Future suggestions take this into account.'); };
document.addEventListener('change', function (e) { var el = e.target; if (!el || el.id !== 'tr_song') return; var t = tripById(el.getAttribute('data-id')); if (!t || !el.value) return; t.song = el.value; tripSave(t); rerender(); });

/* 12. Home: a countdown to the next trip, or trip mode while you're away */
var _home40 = PAGES.home;
PAGES.home = function () {
  var h = _home40.apply(this, arguments); if (!tripsOn()) return h;
  var all = shLive('trips'), now = all.filter(function (t) { return tripPhase(t) === 'now'; })[0], card = '';
  if (now) card = tripModeHtml(now, false);
  else {
    var next = all.filter(function (t) { return tripPhase(t) === 'soon' && tripDays(t) <= 365; }).sort(function (a, b) { return a.start < b.start ? -1 : 1; })[0];
    if (next) { var g = tripGoalOf(next), tg = tripTarget(next), have = tripHave(g), d = tripDays(next);
      card = '<button class="glass pad trhome" data-act="tripGo" data-id="' + next.id + '"><span class="trhome-n"><b>' + d + '</b><span>day' + (d === 1 ? '' : 's') + '</span></span><span class="grow"><b>' + esc(next.title || next.dest) + '</b><span class="small muted" style="display:block">' + shortDate(next.start) + (g && tg ? ' · ' + money(have) + ' of ' + money(tg) + ' saved' : '') + '</span>' + (g && tg ? '<span class="trbar"><i style="width:' + Math.min(100, have / tg * 100).toFixed(1) + '%"></i></span>' : '') + '</span></button>'; }
  }
  if (!card) return h;
  var at = h.indexOf('<div class="tp-sect"><span>Checking forecast'); return at >= 0 ? h.slice(0, at) + card + h.slice(at) : card + h;
};


/* ---------- photos and a short "about" for places, from Wikipedia ----------
   Wikipedia's API allows apps to load it directly. Photos are its free-licensed images, credited with a link to the article.
   Looked up once per place and kept on this phone. */
var TDIMG = (function () { try { return JSON.parse(localStorage.getItem('tally.tdimg') || '{}') || {}; } catch (e) { return {}; } })(), TDPIC = { i: 0, key: '' };
function tdKey(c) { return String(c.wiki || c.dest || '').toLowerCase().trim(); }
function tdPics(c) {
  var key = tdKey(c); if (!key) return Promise.resolve(null); var hit = TDIMG[key]; if (hit && (hit.at || 0) > Date.now() - 30 * 864e5) return Promise.resolve(hit);
  if (tdPics.p[key]) return tdPics.p[key];
  var W = 'https://en.wikipedia.org/w/api.php?format=json&formatversion=2&origin=*&action=query&', q = c.wiki ? 'titles=' + encodeURIComponent(c.wiki) + '&redirects=1' : 'generator=search&gsrlimit=1&gsrsearch=' + encodeURIComponent(c.dest);
  var get = function (u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error('wiki ' + r.status); return r.json(); }); };
  var run = get(W + q + '&prop=pageimages|extracts|images|info&inprop=url&exintro=1&explaintext=1&exsentences=3&piprop=thumbnail&pithumbsize=900&imlimit=50').then(function (j) {
    var pg = ((j.query && j.query.pages) || []).filter(function (x) { return !x.missing; })[0];
    if (!pg && c.wiki) return tdPics({ dest: c.dest }); if (!pg) return null;
    var bad = /(map|flag|locator|location|coat[_ ]of|seal|logo|icon|symbol|emblem|banner|signature|diagram|chart|graph|commons-|wiki|edit-|question|ambox|padlock|disambig|\.svg$|\.gif$|\.tif|\.ogg|\.webm|\.pdf)/i;
    var files = (pg.images || []).map(function (x) { return x.title; }).filter(function (t) { return /\.(jpe?g|png)$/i.test(t) && !bad.test(t) && t !== 'File:' + pg.pageimage; }).slice(0, 8);
    var out = { title: pg.title, url: pg.fullurl || ('https://en.wikipedia.org/wiki/' + encodeURIComponent(pg.title)), about: String(pg.extract || '').slice(0, 420), pics: pg.thumbnail ? [pg.thumbnail.source] : [], at: Date.now() };
    if (!files.length) return out;
    return get(W + 'titles=' + files.map(encodeURIComponent).join('|') + '&prop=imageinfo&iiprop=url|size&iiurlwidth=900').then(function (j2) {
      ((j2.query && j2.query.pages) || []).forEach(function (f) { var ii = f.imageinfo && f.imageinfo[0]; if (ii && ii.thumburl && (ii.width || 0) >= 500 && (ii.width || 0) >= (ii.height || 0) * 0.6 && out.pics.indexOf(ii.thumburl) < 0) out.pics.push(ii.thumburl); });
      out.pics = out.pics.slice(0, 6); return out;
    }, function () { return out; });
  }).then(function (r) { delete tdPics.p[key]; if (r) { TDIMG[key] = r; var ks = Object.keys(TDIMG); if (ks.length > 80) ks.sort(function (a, b) { return TDIMG[a].at - TDIMG[b].at; }).slice(0, ks.length - 80).forEach(function (k) { delete TDIMG[k]; }); try { localStorage.setItem('tally.tdimg', JSON.stringify(TDIMG)); } catch (e) {} } return r; }, function (e) { delete tdPics.p[key]; throw e; });
  return (tdPics.p[key] = run);
}
tdPics.p = {};
function tdPicsHtml(c) {
  var r = TDIMG[tdKey(c)], key = tdKey(c); if (TDPIC.key !== key) TDPIC = { i: 0, key: key };
  if (!r) return '<div class="trpic-empty"><span class="tp-mk tp-sm"></span></div>';
  if (!r.pics.length) return '<div class="trpic-empty">' + TP.svg('plane') + '</div>';
  var i = Math.min(TDPIC.i, r.pics.length - 1);
  return '<img src="' + esc(r.pics[i]) + '" alt="' + esc(c.dest) + '" draggable="false" referrerpolicy="no-referrer">' + (r.pics.length > 1 ? '<div class="trdots">' + r.pics.map(function (x, k) { return '<i class="' + (k === i ? 'on' : '') + '"></i>'; }).join('') + '</div>' : '') +
    '<a class="trcredit" href="' + esc(r.url) + '" target="_blank" rel="noopener">Wikipedia</a>';
}
function tdAboutHtml(c) { var r = TDIMG[tdKey(c)]; return r && r.about ? '<p class="small">' + esc(r.about) + ' <a href="' + esc(r.url) + '" target="_blank" rel="noopener">More</a></p>' : ''; }
function tdPicsLoad(c) {
  var paint = function () { var el = document.getElementById('trcard'); if (!el || el.getAttribute('data-id') !== c.id) return; var p = document.getElementById('trpics'), a = document.getElementById('trabout'); if (p) p.innerHTML = tdPicsHtml(c); if (a) a.innerHTML = tdAboutHtml(c); };
  if (TDIMG[tdKey(c)]) return; tdPics(c).then(function (r) { if (!r) TDIMG[tdKey(c)] = { pics: [], about: '', url: '', at: Date.now() }; paint(); }, function () { TDIMG[tdKey(c)] = { pics: [], about: '', url: '', at: 0 }; paint(); });
}
function tdPicStep(x) {
  var el = document.getElementById('trcard'), c = el && shLive('tripdeck').filter(function (d) { return d.id === el.getAttribute('data-id'); })[0], r = c && TDIMG[tdKey(c)]; if (!r || r.pics.length < 2) return;
  var box = document.getElementById('trpics').getBoundingClientRect(), back = x != null && x < box.left + box.width / 3;
  TDPIC.i = (TDPIC.i + (back ? r.pics.length - 1 : 1)) % r.pics.length; document.getElementById('trpics').innerHTML = tdPicsHtml(c);
}
/* the same picture at the top of a trip */
var _tripPage41 = tripPage;
tripPage = function (t) {
  var h = _tripPage41(t), c = { dest: t.dest, wiki: t.wiki || '' }, r = TDIMG[tdKey(c)];
  if (!r) { tdPics(c).then(function (x) { if (x && x.pics.length && SHV === 'trips' && TRIP === t.id) rerender(); }).catch(function () {}); return h; }
  if (!r.pics.length) return h;
  return h.replace('<div class="glass pad tp-rise trhead">', '<div class="trbanner tp-rise"><img src="' + esc(r.pics[0]) + '" alt="" referrerpolicy="no-referrer"><a class="trcredit" href="' + esc(r.url) + '" target="_blank" rel="noopener">Wikipedia</a></div><div class="glass pad tp-rise trhead">');
};


/* ---------- after the shared doc changes, and when Trips opens ----------
   Makes the Someday trip for a match neither phone saw at swipe time, and shrinks deck cards nobody needs:
   ones you both said Nope to, and deleted ones still carrying their text. A stub keeps the place name so it
   isn't dealt again. Nothing that is still in use is ever shrunk. */
function tripSlim() {
  if (!tripsOn()) return 0; var n = 0, by = {}, me = shMe().id, th = shThem().id; shLive('tripswipe').forEach(function (s) { (by[s.card] = by[s.card] || {})[s.who] = s.v; });
  ((SH.doc && SH.doc.tripdeck) || []).slice().forEach(function (c) { var v = by[c.id] || {}, fat = c.blurb != null || c.vibe || c.why || c.hl || c.months; if (c.del ? fat : (v[me] < 0 && v[th] < 0)) { shTouch('tripdeck', { id: c.id, dest: c.dest, del: true }); n++; } });
  return n;
}
function tripAfterSync(extra) { try { var n = (extra || 0) + tripMatchSync() + tripSlim(); if (n && VIEW === 'together' && SHV === 'trips') rerender(); } catch (e) {} }
var _pull60 = SH.pull;
SH.pull = function () { var r = _pull60.apply(this, arguments); if (r && r.then) r.then(function () { setTimeout(tripAfterSync, 0); }); return r; };

/* Tally — core: helpers, state, sync, charts. No numbers live in this file; data stays in the browser (and your own Google Sheet if you connect one). */
'use strict';
var APP_VERSION = '2026.12.31.2';
var LS_STATE = 'tally.state.v1', LS_UI = 'tally.ui', LS_SYNC = 'tally.sync', LS_META = 'tally.meta', LS_MKT = 'tally.market';

/* ---------- storage (safe) ---------- */
var MEM = {};
function lsGet(k) { try { var v = localStorage.getItem(k); return v == null ? null : JSON.parse(v); } catch (e) { return MEM[k] == null ? null : MEM[k]; } }
function lsSet(k, v) { MEM[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
/* every request has an end: a server that never answers becomes an ordinary "try again" instead of a spinner */
function fetchT(url, opts, ms) {
  var ac = window.AbortController ? new AbortController() : null, t, o = opts || {}; if (ac) o.signal = ac.signal;
  var slow = new Promise(function (_, no) { t = setTimeout(function () { no(new Error('No answer from the server. Try again.')); if (ac) ac.abort(); }, ms || 20000); });
  return { go: function (read) { return Promise.race([fetch(url, o).then(read), slow]).then(function (v) { clearTimeout(t); return v; }, function (e) { clearTimeout(t); throw e; }); } };
}
function lsDel(k) { delete MEM[k]; try { localStorage.removeItem(k); } catch (e) {} }

/* ---------- small helpers ---------- */
function $(s, el) { return (el || document).querySelector(s); }
function $all(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function num(v) { if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }
function r2(n) { return Math.round((+n || 0) * 100) / 100; }
function money(n, cents) {
  n = +n || 0; var neg = n < 0; n = Math.abs(n);
  return (neg ? '−$' : '$') + n.toLocaleString('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
}
function moneyK(n) { var a = Math.abs(n); if (a >= 1000) return (n < 0 ? '−' : '') + '$' + (a / 1000).toFixed(a >= 10000 || a % 1000 === 0 ? 0 : 1) + 'K'; return money(n); }
function signed(n) { return (n >= 0 ? '+' : '') + money(n); }
function uid() { return Math.random().toString(36).slice(2, 9); }
var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function pad(n) { return (n < 10 ? '0' : '') + n; }
function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function parseD(s) { var p = String(s).split('-'); return new Date(+p[0], (+p[1] || 1) - 1, +p[2] || 1); }
function today() { return ymd(new Date()); }
function longDate(s) { var d = parseD(s); return MONTHS[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear(); }
function shortDate(s) { var d = parseD(s); return MON[d.getMonth()] + ' ' + d.getDate(); }
function dowDate(s) { var d = parseD(s); return DOW[d.getDay()] + ', ' + MONTHS[d.getMonth()] + ' ' + d.getDate(); }
function daysBetween(a, b) { return Math.round((parseD(b) - parseD(a)) / 86400000); }
function addDays(s, n) { var d = parseD(s); d.setDate(d.getDate() + n); return ymd(d); }
function ymOf(s) { return String(s).slice(0, 7); }
function clampDay(y, m, day) { var last = new Date(y, m + 1, 0).getDate(); return new Date(y, m, Math.min(Math.max(1, day), last)); }
function ordinal(n) { n = +n; var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }

/* ---------- icons (kit set + a few more) ---------- */
var TP = {
  icons: {
    doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    check: '<path d="M5 12l5 5 9-10"/>',
    chev: '<path d="M9 6l6 6-6 6"/>',
    back: '<path d="M15 6l-6 6 6 6"/>',
    home: '<path d="M3 11l9-8 9 8v10H3z"/><path d="M9 21v-6h6v6"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>',
    card: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6 15h4"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    palette: '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-.8-1.6-.8-2.6c0-1 .8-1.9 2-1.9H17a4 4 0 0 0 4-4c0-4.2-4-7.5-9-7.5z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7" r="1"/>',
    plane: '<path d="M21 3L3 10l7 3 3 7z"/><path d="M10 13l5-5"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    spark: '<path d="M12 3l2.2 6.3L20 12l-5.8 2.7L12 21l-2.2-6.3L4 12l5.8-2.7z"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    cloud: '<path d="M7 18a4 4 0 0 1-.6-8A6 6 0 0 1 18 9.5a4.2 4.2 0 0 1-.5 8.5z"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
    piggy: '<path d="M4 12a7 6 0 0 1 14-1h2v4h-2a7 6 0 0 1-2 2v3h-3v-2h-3v2H7v-3a6 6 0 0 1-3-5z"/><circle cx="15" cy="11" r=".6"/>'
  },
  svg: function (name, w) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (w || 1.9) +
      '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (TP.icons[name] || '') + '</svg>';
  },
  busy: function (on, title, text) {
    var el = document.getElementById('tpBusy');
    if (!el) {
      el = document.createElement('div'); el.id = 'tpBusy'; el.className = 'tp-busy'; el.style.display = 'none';
      el.innerHTML = '<div class="tp-bx"><span class="tp-mk"></span><b></b><p></p><div class="tp-flow"></div></div>';
      document.body.appendChild(el);
    }
    if (on) { el.querySelector('b').textContent = title || 'Working'; el.querySelector('p').textContent = text || 'This takes a few seconds.'; el.style.display = ''; }
    else el.style.display = 'none';
  },
  loading: function (text) { return '<div class="tp-loading"><span class="tp-mk"></span><span>' + esc(text || 'Loading…') + '</span><div class="tp-flow"></div></div>'; },
  done: function (title, text) {
    return '<div class="tp-done"><svg class="tp-tick" viewBox="0 0 80 80"><circle cx="40" cy="40" r="36"/><path d="M24 41l11 11 21-23"/></svg>' +
      '<h3>' + esc(title || 'Done') + '</h3><p>' + esc(text || '') + '</p></div>';
  },
  fill: function (barEl, pct) {
    var i = barEl.querySelector('i'); if (!i) return; i.style.width = '0%';
    barEl.classList.toggle('tp-full', pct >= 100);
    setTimeout(function () { i.style.width = Math.max(0, Math.min(100, pct)) + '%'; }, 120);
  }
};

/* ---------- look: 4 palettes x light/dark ---------- */
var PALS = [
  { id: 'forest', name: 'Forest + gold', a: '#0B2A1E', b: '#1E6B4A', dot: '#E9C46A', sw: '#2E8B5E' },
  { id: 'plum', name: 'Plum + mint', a: '#1C0D33', b: '#5B32A0', dot: '#45D6B4', sw: '#7B4FC4' },
  { id: 'sunset', name: 'Charcoal + sunset', a: '#1A1716', b: '#8A3A16', dot: '#FFB85C', sw: '#D9632B' },
  { id: 'teal', name: 'Teal + sand', a: '#05221F', b: '#12807A', dot: '#E8CF9A', sw: '#12A39A' }
];
var UI = lsGet(LS_UI) || { pal: 'forest', mode: 'dark' };
function resolvedMode() {
  if (UI.mode === 'light' || UI.mode === 'dark') return UI.mode;
  return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
function applyLook() {
  var de = document.documentElement;
  de.setAttribute('data-pal', UI.pal || 'forest');
  de.setAttribute('data-theme', resolvedMode());
  var meta = $('meta[name=theme-color]'); if (meta) meta.setAttribute('content', getComputedStyle(de).getPropertyValue('--g1').trim() || '#0B2A1E');
}
function setLook(pal, mode) { if (pal) UI.pal = pal; if (mode) UI.mode = mode; lsSet(LS_UI, UI); applyLook(); }
if (window.matchMedia) { try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () { applyLook(); if (window.render) render(); }); } catch (e) {} }

/* ---------- state ---------- */
function blankState() {
  return { v: 2, updatedAt: '', profile: { name: '', weekStart: 1, pay: { amt: '', every: 7, next: '' }, remind: { on: true, day: 0, hour: 9 }, funPct: 10 }, accounts: [], cards: [], bills: [], weeks: [], statements: {}, snaps: [], txns: [], incomes: [], goals: [], watch: [], topics: [], ideas: [], affirm: [], affirmOn: true };
}
/* before anything damaged is replaced, the copy on this phone is set aside once, exactly as it was */
function keepBroken() { try { var raw = localStorage.getItem(LS_STATE); if (raw && !localStorage.getItem('tally.state.broken')) localStorage.setItem('tally.state.broken', raw); } catch (e) {} }
function normalize(s) {
  var b = blankState(); s = s || {};
  /* a list that isn't a list, or a hole in one, would crash every screen that reads it */
  Object.keys(b).forEach(function (k) {
    if (s[k] == null) s[k] = b[k];
    else if (Array.isArray(b[k])) { if (!Array.isArray(s[k])) { keepBroken(); s[k] = b[k]; } else if (s[k].some(function (x) { return x == null; })) s[k] = s[k].filter(function (x) { return x != null; }); }
    else if (typeof b[k] === 'object' && (typeof s[k] !== 'object' || Array.isArray(s[k]))) { keepBroken(); s[k] = b[k]; }
  });
  if (!s.profile) s.profile = { name: '', weekStart: 1 };
  if (s.profile.weekStart == null) s.profile.weekStart = 1;
  if (!s.profile.pay) s.profile.pay = { amt: '', every: 7, next: '' };
  if (!s.profile.remind) s.profile.remind = { on: true, day: 0, hour: 9 };
  s.cards.forEach(function (c) { if (c.color == null) c.color = ''; });
  s.v = 2;
  s.weeks.sort(function (a, c) { return a.date < c.date ? -1 : a.date > c.date ? 1 : 0; });
  s.snaps.sort(function (a, c) { return a.date < c.date ? -1 : a.date > c.date ? 1 : 0; });
  return s;
}
try { JSON.parse(localStorage.getItem(LS_STATE)); } catch (e) { keepBroken(); }
var S = normalize(lsGet(LS_STATE));
var META = lsGet(LS_META) || { dirty: false, lastSync: '' };
function save(quiet) {
  S.updatedAt = new Date().toISOString();
  /* phone out of room: drop the copies Tally can download again, then try once more */
  var kept = lsSet(LS_STATE, S); if (!kept) { [LS_MKT, 'tally.bank'].forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} }); kept = lsSet(LS_STATE, S); }
  META.dirty = true; lsSet(LS_META, META);
  if (!kept) noRoom();
  Sync.schedule();
  if (!quiet && window.render) render();
}

function noRoom() {
  if (Date.now() - (noRoom.at || 0) < 60000 || !window.toast) return; noRoom.at = Date.now();
  toast(CLOUD.on() ? 'This phone is out of storage, so Tally can’t keep a copy here. Leave Tally open until it says it’s synced, then free up space.' : 'This phone is out of storage. That change will be lost when Tally closes. Free up space, then make it again.');
}

/* ---------- derived numbers ---------- */
function acctsOf(kind) { return S.accounts.filter(function (a) { return a.kind === kind; }); }
function snapSum(s, kinds) {
  if (!s) return 0; var t = 0;
  S.accounts.forEach(function (a) { if (kinds.indexOf(a.kind) >= 0 && s.bal && s.bal[a.id] != null && !(a.closed && a.closedAt && s.date >= a.closedAt)) t += +s.bal[a.id] || 0; });
  return r2(t);
}
function snapSpend(s) { return r2(snapSum(s, ['spend']) - (s && s.cc ? +s.cc : 0)); }
function snapCash(s) { return snapSum(s, ['spend', 'save']); }
function snapNet(s) { return r2(snapSum(s, ['spend', 'save', 'invest', 'retire']) - snapSum(s, ['loan']) - (s && s.cc ? +s.cc : 0)); }
/* loans are accounts of kind 'loan'; their balance is the amount still owed, kept as a positive number */
function loansOwed() { var t = 0; S.accounts.forEach(function (a) { if (!a.closed && a.kind === 'loan') t += acctBal(a.id); }); return r2(t); }
function lastSnap() { return S.snaps.length ? S.snaps[S.snaps.length - 1] : null; }
function snapOnOrBefore(date) { var r = null; for (var i = 0; i < S.snaps.length; i++) { if (S.snaps[i].date <= date) r = S.snaps[i]; else break; } return r; }
function snapOnOrAfter(date) { for (var i = 0; i < S.snaps.length; i++) if (S.snaps[i].date >= date) return S.snaps[i]; return null; }
function snapTime(sn) { return sn.at || sn.date + 'T23:59:59'; }
/* purchases logged after a balance was recorded move that balance until the next check-in */
function txnsAfter(src, sn) { var t0 = sn ? snapTime(sn) : ''; return (S.txns || []).filter(function (x) { return x.src === src && (x.at || x.date) > t0; }); }
function sumAmt(l) { return r2(l.reduce(function (t, x) { return t + (+x.amt || 0); }, 0)); }
function acctBal(id) { for (var i = S.snaps.length - 1; i >= 0; i--) { var b = S.snaps[i].bal; if (b && b[id] != null) return r2((+b[id] || 0) - sumAmt(txnsAfter('a:' + id, S.snaps[i]))); } return r2(-sumAmt(txnsAfter('a:' + id, null))); }
function weekStartOf(dateStr) { var d = parseD(dateStr), ws = +S.profile.weekStart || 0; var diff = (d.getDay() - ws + 7) % 7; d.setDate(d.getDate() - diff); return ymd(d); }
function weekSpare(w) { return r2((+w.payroll || 0) + (+w.other || 0) - (+w.out || 0) - (+w.invest || 0)); }
function realWeeks() { return S.weeks.filter(function (w) { return !w.planned; }); }
/* check-ins are dated by the day you did them; the latest one in the last 7 days is "this week" */
function ckDay(w) { return w.ckDate || (w.period && w.period.to) || w.date; }
function lastCheckin() { var a = S.weeks.filter(function (w) { return w.app && !w.planned; }).sort(function (x, y) { return ckDay(x) < ckDay(y) ? -1 : 1; }); return a[a.length - 1] || null; }
function checkinDue() { var l = lastCheckin(); return !l || daysBetween(ckDay(l), today()) >= 6; }
function thisWeek() { var l = lastCheckin(); if (l && daysBetween(ckDay(l), today()) < 7) return l; var k = weekStartOf(today()), o = S.weeks.filter(function (w) { return !w.planned && !w.app && weekStartOf(w.date) === k; }); return o[0] || null; }
function flows(from, to) {
  var f = { payroll: 0, other: 0, transfer: 0, out: 0, invest: 0, n: 0 };
  realWeeks().forEach(function (w) { if (w.date >= from && w.date <= to) { f.payroll += +w.payroll || 0; f.other += +w.other || 0; f.transfer += +w.transfer || 0; f.out += +w.out || 0; f.invest += +w.invest || 0; f.n++; } });
  f.inc = r2(f.payroll + f.other); f.left = r2(f.inc - f.out - f.invest);
  Object.keys(f).forEach(function (k) { f[k] = r2(f[k]); });
  return f;
}
function billMonthly(b) { var a = +b.amount || 0, n = Math.max(1, +b.n || 1); if (b.freq === 'y') return a / 12; if (b.freq === 'c') return b.unit === 'w' ? a * 52 / 12 / n : a / n; return a; }
/* bills can change: start on a date, stop after a last payment, or change amount from a date on */
function billById(id) { for (var i = 0; i < S.bills.length; i++) if (S.bills[i].id === id) return S.bills[i]; return null; }
function billChanges(b) { return (b.changes || []).filter(function (c) { return c && /^\d{4}-\d\d-\d\d$/.test(c.from || ''); }).sort(function (x, y) { return x.from < y.from ? -1 : x.from > y.from ? 1 : 0; }); }
function billAmtOn(b, d) { var a = +b.amount || 0; billChanges(b).forEach(function (c) { if (c.from <= d) a = +c.amount || 0; }); return a; }
function billLive(b, d) { return (!b.start || d >= b.start) && (!b.end || d <= b.end); }
function billNow(b) { var td = today(); return !b.off && billLive(b, td); }
function monthlyBills() { var t = 0, td = today(); S.bills.forEach(function (b) { if (b.off || !billLive(b, td)) return; t += billMonthly({ amount: billAmtOn(b, td), freq: b.freq, n: b.n, unit: b.unit }); }); return r2(t); }
function billEveryLabel(b) { var n = +b.n || 1; if (b.freq !== 'c') return b.freq === 'y' ? 'Once a year' : 'Every month'; return b.unit === 'w' ? (n === 1 ? 'Every week' : n === 2 ? 'Every 2 weeks' : 'Every ' + n + ' weeks') : (n === 1 ? 'Every month' : 'Every ' + n + ' months'); }
/* dates of a custom-schedule bill between from and to (inclusive), stepping from its anchor date */
function customDates(b, from, to) {
  if (!b.next) return [];
  var n = Math.max(1, +b.n || 1), a = parseD(b.next), day = a.getDate(), out = [], i, d;
  var at = function (k) { if (b.unit === 'w') return ymd(new Date(a.getFullYear(), a.getMonth(), a.getDate() + 7 * n * k)); return ymd(clampDay(a.getFullYear(), a.getMonth() + n * k, day)); };
  var span = b.unit === 'w' ? 7 * n : 28 * n, k0 = Math.floor(daysBetween(b.next, from) / span) - 2;
  for (i = k0; i < k0 + 400; i++) { d = at(i); if (d > to) break; if (d >= from) out.push(d); }
  return out;
}
function nextBillDate(b, from) { if (b.freq === 'c') return customDates(b, from, addDays(from, 800))[0] || null; return null; }

/* goals */
function goalNow(g) {
  if (g.kind === 'payoff') return Math.max(0, (+g.target || 0) - goalOwed(g));
  if (g.acct) return acctBal(g.acct);
  return +g.manual || 0;
}
/* a payoff goal can follow a card's balance (kept current by your bank) or a number you type */
function goalOwed(g) { var c = g.card ? byId(S.cards, g.card) : null; return c ? Math.max(0, cardBal(c)) : (+g.manual || 0); }
function goalPct(g) { var t = +g.target || 0; return t > 0 ? Math.max(0, Math.min(100, goalNow(g) / t * 100)) : 0; }
function goalLeft(g) { return Math.max(0, (+g.target || 0) - goalNow(g)); }
function monthsUntil(dateStr) { if (!dateStr) return null; var a = new Date(), b = parseD(dateStr); return Math.max(0, (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) + (b.getDate() >= a.getDate() ? 0 : -1) + 1); }
function goalPace(g) { if (+g.monthly > 0) return goalLeft(g) > 0 ? r2(Math.min(+g.monthly, goalLeft(g))) : 0; var m = monthsUntil(g.due); if (!m) return null; return r2(goalLeft(g) / m); }
/* with a set monthly amount: the month it's done, and what's still left on the target date (e.g. when a 0% offer ends) */
function goalFinish(g) {
  var left = goalLeft(g), m = +g.monthly; if (!(m > 0) || !(left > 0)) return null;
  var n = Math.ceil(left / m), d = new Date(); d = new Date(d.getFullYear(), d.getMonth() + n, 1);
  var atDue = g.due ? Math.max(0, r2(left - m * (monthsUntil(g.due) || 0))) : null;
  return { months: n, date: ymd(d), atDue: atDue };
}
/* average monthly change of an account over the last n days of snapshots */
function recentPace(acctId, days) {
  var last = lastSnap(); if (!last) return 0;
  var from = snapOnOrBefore(addDays(last.date, -(days || 180))) || S.snaps[0];
  if (!from || from.date === last.date) return 0;
  var a = from.bal && from.bal[acctId] != null ? +from.bal[acctId] : 0, b = last.bal && last.bal[acctId] != null ? +last.bal[acctId] : acctBal(acctId);
  var mo = daysBetween(from.date, last.date) / 30.44; return mo > 0 ? r2((b - a) / mo) : 0;
}

/* reminders: statement closes, payment due, bills */
function eventsBetween(from, to) {
  var out = [], a = parseD(from), b = parseD(to);
  for (var y = a.getFullYear(), m = a.getMonth(); new Date(y, m, 1) <= b; m++) {
    if (m > 11) { m = 0; y++; }
    var ym = y + '-' + pad(m + 1);
    S.cards.forEach(function (c) {
      if (c.off) return;
      var st = (S.statements[ym] || {})[c.id];
      if (c.dueDay) out.push({ date: ymd(clampDay(y, m, +c.dueDay)), type: 'due', title: c.name + ' payment due', card: c.id, ym: ym, amt: st ? (st.plan != null && st.plan !== '' ? +st.plan : +st.amt || 0) : null, full: st ? +st.amt || 0 : null, st: st ? st.st : '' });
      if (c.stmtDay) out.push({ date: ymd(clampDay(y, m, +c.stmtDay)), type: 'stmt', title: c.name + ' statement closes', card: c.id, ym: ym });
    });
    S.bills.forEach(function (bl) {
      if (bl.off || !bl.day || bl.freq === 'c') return;
      if (bl.freq === 'y') { if (+bl.month === m + 1) out.push({ date: ymd(clampDay(y, m, +bl.day)), type: 'bill', title: billShow(bl.name) + ' (yearly)', amt: +bl.amount || 0, bill: bl.id }); }
      else out.push({ date: ymd(clampDay(y, m, +bl.day)), type: 'bill', title: billShow(bl.name), amt: +bl.amount || 0, sub: bl.account, bill: bl.id });
    });
  }
  S.bills.forEach(function (bl) { if (bl.off || bl.freq !== 'c') return; customDates(bl, from, to).forEach(function (d) { out.push({ date: d, type: 'bill', title: billShow(bl.name), amt: +bl.amount || 0, sub: bl.account, bill: bl.id }); }); });
  /* other recurring income: same schedule options as bills */
  (S.incomes || []).forEach(function (x) {
    if (x.off) return; var mk = function (d) { return { date: d, type: 'inc', title: x.name, amt: +x.amount || 0, to: x.to || '', inc: x.id }; };
    if (x.freq === 'c') customDates(x, from, to).forEach(function (d) { out.push(mk(d)); });
    else if (x.day) { var a2 = parseD(from), b2 = parseD(to); for (var yy = a2.getFullYear(), mm = a2.getMonth(); new Date(yy, mm, 1) <= b2; mm++) { if (mm > 11) { mm = 0; yy++; } if (x.freq !== 'y' || +x.month === mm + 1) out.push(mk(ymd(clampDay(yy, mm, +x.day)))); } }
  });
  out = out.filter(function (e) { if (e.type !== 'bill' || !e.bill) return true; var b = billById(e.bill); if (!b) return true; if (!billLive(b, e.date)) return false; e.amt = billAmtOn(b, e.date); return true; });
  return out.filter(function (e) { return e.date >= from && e.date <= to; }).sort(function (p, q) { return p.date < q.date ? -1 : p.date > q.date ? 1 : 0; });
}

/* ---------- affirmations ---------- */
var SAY = [
  'Money is a tool. You decide what it builds.',
  'A number on a screen is information, not a verdict.',
  'You looked. Most people don’t. That’s the hard part done.',
  'One loud month doesn’t undo years of quiet progress.',
  'Spending on people you love is the plan working, not failing.',
  'Every number here can be changed. That’s the point of looking.',
  'Savings dipping to cover real life is savings doing its job.',
  'Small, boring, automatic. That’s how it gets built.',
  'Curiosity beats guilt. What did this week teach you?',
  'You don’t need a perfect month. You need the next good decision.',
  'Debt with a plan is a schedule, not a weight.',
  'Past you tracked this so present you could relax a little.',
  'A budget is permission to spend on what matters.',
  'Slow is fine. Slow still arrives.',
  'Tell the money where to go, then go live your week.',
  'A surprise bill is a line item you haven’t named yet.',
  'Comparing to last month is useful. Comparing to other people isn’t.',
  'Rest is allowed. The plan keeps working while you do.',
  'You’ve handled every hard month so far.',
  'Try a number. Slide it around. Nothing here breaks.'
];
function proofLines() {
  var out = [], first = S.snaps[0], last = lastSnap();
  if (first && last && first !== last) {
    var d = snapNet(last) - snapNet(first);
    if (d > 0) out.push('You’re up ' + money(d) + ' since ' + longDate(first.date) + '. That happened one week at a time.');
    var yStart = snapOnOrAfter(last.date.slice(0, 4) + '-01-01');
    if (yStart && yStart !== last) {
      var r = snapSum(last, ['retire', 'invest']) - snapSum(yStart, ['retire', 'invest']);
      if (r > 500) out.push('Your investments and retirement grew ' + money(r) + ' this year, mostly while you did other things.');
    }
  }
  var n = realWeeks().length; if (n >= 8) out.push(n + ' check-ins logged. Showing up is the skill.');
  return out;
}
function sayFor(offset) {
  var pool = (S.affirm || []).concat(SAY).concat(proofLines());
  var d = new Date(), seed = d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate() + (offset || 0);
  return pool[seed % pool.length];
}

/* ---------- Tally account (Supabase): sign in with a code from your email; your data is a private row only you can read ---------- */
var LS_CLOUD = 'tally.cloud', LS_SHEET_OLD = 'tally.sync.sheet';
var CLOUD = {
  url: 'https://xklfnsqypmsqvcernpwq.supabase.co', key: 'sb_publishable_uO6MhxRpVJETKLdhIbuaLg_ZB6WW1Wk',
  s: lsGet(LS_CLOUD) || null, _ref: null,
  on: function () { return !!(this.s && this.s.rt); },
  email: function () { return (this.s && this.s.email) || ''; },
  keep: function () { lsSet(LS_CLOUD, this.s); },
  raw: function (method, path, body, at, prefer, ms) {
    var h = { apikey: this.key, 'Content-Type': 'application/json' }; if (at) h.Authorization = 'Bearer ' + at; if (prefer) h.Prefer = prefer;
    return fetchT(this.url + path, { method: method, headers: h, body: body == null ? undefined : JSON.stringify(body) }, ms).go(function (r) {
      return r.text().then(function (t) {
        var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
        if (!r.ok) { var e2 = new Error((j && (j.msg || j.message || j.error_description || j.error)) || ('Error ' + r.status)); e2.status = r.status; e2.code = j && (j.error_code || j.code); throw e2; }
        return j;
      });
    });
  },
  sendCode: function (email) { return this.raw('POST', '/auth/v1/otp', { email: email, create_user: false }); }, /* only existing accounts can sign in */
  verify: function (email, code) { var self = this; return self.raw('POST', '/auth/v1/verify', { type: 'email', email: email, token: code }).then(function (j) { self.take(j); return j; }); },
  take: function (j) {
    var o = this.s || {};
    this.s = { at: j.access_token, rt: j.refresh_token, exp: j.expires_at ? j.expires_at * 1000 : Date.now() + (+j.expires_in || 3600) * 1000, email: (j.user && j.user.email) || o.email || '', uid: (j.user && j.user.id) || o.uid || '' };
    this.lost = false; this.keep();
  },
  /* a fresh access token; refreshes are shared so two calls never spend the same refresh token */
  token: function () {
    var self = this; if (!self.on()) return Promise.reject(new Error('Not signed in'));
    var other = lsGet(LS_CLOUD); if (other && other.rt && other.rt !== self.s.rt && other.exp > self.s.exp) self.s = other; /* another tab refreshed */
    if (self.s.exp - Date.now() > 90000) return Promise.resolve(self.s.at);
    if (!self._ref) self._ref = self.raw('POST', '/auth/v1/token?grant_type=refresh_token', { refresh_token: self.s.rt }).then(function (j) { self._ref = null; self.take(j); return self.s.at; }, function (e) {
      self._ref = null;
      /* only a real "no" signs you out. "Too many requests" or a timeout is a reason to try later, not to need a new code. */
      if (e.status === 400 || e.status === 401 || e.status === 403) { self.lost = true; self.s.rt = ''; self.keep(); e.message = 'Signed out. Sign in again in Settings.'; }
      throw e;
    });
    return self._ref;
  },
  api: function (method, path, body, prefer, ms) { var self = this; return self.token().then(function (at) { return self.raw(method, path, body, at, prefer, ms); }); },
  rpc: function (fn, args) { return this.api('POST', '/rest/v1/rpc/' + fn, args || {}); },
  fn: function (name, body) { return this.api('POST', '/functions/v1/' + name, body || {}, null, name === 'assistant' || name === 'bank' ? 150000 : 30000); }, /* these two can be slow and still work */
  signOut: function () { var at = this.s && this.s.at, em = this.email(); if (at) this.raw('POST', '/auth/v1/logout', {}, at).catch(function () {}); this.s = { email: em }; this.keep(); }
};
function tzName() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York'; } catch (e) { return 'America/New_York'; } }
function appUrl() { return /^https:/.test(location.href) ? location.href.split('#')[0].split('?')[0] : ''; }

/* ---------- sync: your Tally account, or (older setup) your own Google Sheet through a small Apps Script ---------- */
var Sync = {
  cfg: lsGet(LS_SYNC) || { url: '', key: '' },
  status: 'off', msg: '', timer: null,
  sheet: function () { return !CLOUD.on() && !!(this.cfg.url && this.cfg.key); },
  on: function () { return CLOUD.on() || !!(this.cfg.url && this.cfg.key); },
  set: function (st, msg) { this.status = st; this.msg = msg || ''; if (window.paintSync) paintSync(); },
  get: function (params) {
    var q = Object.keys(params).map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
    return fetch(this.cfg.url + (this.cfg.url.indexOf('?') >= 0 ? '&' : '?') + q, { redirect: 'follow' }).then(function (r) { return r.json(); });
  },
  pull: function () {
    if (CLOUD.on()) return CLOUD.api('GET', '/rest/v1/docs?select=state,updated_at').then(function (rows) { return { ok: true, state: rows && rows[0] ? rows[0].state : null }; });
    return this.get({ action: 'load', key: this.cfg.key }).then(function (j) { if (!j.ok) throw new Error(j.error || 'Sheet said no'); return j; });
  },
  /* pulled: this device has loaded your account at least once since signing in; nothing is saved to the account before that.
     blocked: two versions are waiting for you to pick one; nothing is saved until you do. */
  pulled: false, blocked: false,
  push: function () {
    var self = this;
    if (!self.on()) return Promise.resolve();
    if (CLOUD.on() && !self.pulled) { self.set('bad', 'Not loaded from your account yet'); return Promise.resolve(); }
    if (self.blocked) { self.set('bad', 'Two versions: pick one'); return Promise.resolve(); }
    self.set('busy');
    var sent = S.updatedAt; clearTimeout(self.again);
    META.tried = [].concat(META.tried || [], sent).slice(-12); lsSet(LS_META, META); /* if an answer gets lost on the way back, start() knows that copy is our own */
    /* saved only if the account still holds the copy this device last saw (META.lastSync) */
    var keep = !!self.keepNext, go = CLOUD.on() ? CLOUD.rpc('doc_save', { doc: S, stamp: S.updatedAt || '', prev: META.lastSync || '', tz: tzName(), app_url: appUrl(), keep: keep })
      : fetch(self.cfg.url, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'save', key: self.cfg.key, state: S, appUrl: appUrl() }) }).then(function (r) { return r.json(); });
    return go
      .then(function (j) {
        if (CLOUD.on() && j && j.ok === false) { self.set('busy'); return self.start(); } /* changed on another device: pull first, never overwrite */
        if (!j || !j.ok) throw new Error((j && j.error) || 'Save failed');
        if (keep) self.keepNext = false;
        META.lastSync = sent; if (S.updatedAt === sent) { META.dirty = false; META.tried = []; } lsSet(LS_META, META); self.tries = 0; self.set('ok');
      }).catch(function (e) {
        if (CLOUD.on() && !META.dirty && META.lastSync === S.updatedAt) { self.set('ok'); return; } /* an old try gave up after a newer one already saved everything */
        self.set('bad', e.message || 'Offline');
        /* try again by itself: about 5 seconds, then 10, 20… up to 5 minutes, spread out so two phones don't land together */
        if (!CLOUD.on() || e.status === 400 || e.status === 401 || e.status === 403) return;
        self.tries = Math.min(7, (self.tries || 0) + 1);
        self.again = setTimeout(function () { if (META.dirty && self.status === 'bad' && !self.blocked) self.push(); }, Math.min(300000, 5000 * Math.pow(2, self.tries - 1)) * (0.75 + Math.random() * 0.5));
      });
  },
  schedule: function () {
    var self = this; if (!self.on()) return;
    clearTimeout(self.timer); self.set('busy');
    self.timer = setTimeout(function () { self.push(); }, 1500);
  },
  start: function () {
    var self = this; if (!self.on()) { self.set('off'); return Promise.resolve(); }
    self.set('busy');
    var p = self.pull().then(function (j) {
      if (CLOUD.on()) self.pulled = true; self.pullErr = '';
      var remote = j.state;
      if (!remote || !remote.updatedAt) { if (S.profile.name) return self.push(); self.set('ok'); return; }
      if ([].concat(META.tried || []).indexOf(remote.updatedAt) >= 0) META.lastSync = remote.updatedAt; /* our own save, whose answer never made it back */
      if (remote.updatedAt === S.updatedAt) { META.dirty = false; META.lastSync = remote.updatedAt; lsSet(LS_META, META); self.set('ok'); return; }
      if (!S.profile.name || (!META.dirty && remote.updatedAt !== META.lastSync) || (!META.dirty && remote.updatedAt > S.updatedAt)) { self.adopt(remote); return; }
      if (remote.updatedAt === META.lastSync) return self.push();
      /* both sides changed since the last sync: ask, and save nothing until you pick */
      self.blocked = true; self.set('bad', 'Two versions: pick one');
      if (window.askConflict) askConflict(remote);
    }).catch(function (e) { self.pullErr = e.message || 'Offline'; self.set('bad', e.message || 'Offline'); });
    /* the pull in flight, so bank data waits for it (see BANK.refresh) */
    self._pulling = p; p.then(function () { if (self._pulling === p) self._pulling = null; });
    return p;
  },
  adopt: function (remote) {
    this.blocked = false;
    S = normalize(remote); lsSet(LS_STATE, S);
    META.dirty = false; META.lastSync = S.updatedAt; lsSet(LS_META, META);
    this.set('ok'); if (window.render) render();
  },
  inbox: function () {
    var self = this; if (!self.sheet()) return Promise.reject(new Error('Reading bank emails needs the Google Sheet'));
    return self.get({ action: 'inbox', key: self.cfg.key }).then(function (j) { if (!j.ok) throw new Error(j.error || 'No inbox data'); return j.items || []; });
  },
  market: function (force) {
    var self = this, cache = lsGet(LS_MKT);
    var want = S.watch.map(function (w) { return w.sym; }).join(',') + '|' + S.topics.join(',');
    if (!force && cache && cache.want === want && Date.now() - cache.at < 30 * 60000) return Promise.resolve(cache.data);
    var args = { symbols: S.watch.map(function (w) { return w.sym; }).join(','), topics: S.topics.join('|') };
    return (CLOUD.on() ? CLOUD.fn('market', args) : self.get({ action: 'market', key: self.cfg.key, symbols: args.symbols, topics: args.topics }))
      .then(function (j) { if (!j.ok) throw new Error(j.error || 'No market data'); lsSet(LS_MKT, { at: Date.now(), want: want, data: j }); return j; });
  }
};

/* ---------- charts: thin lines, one axis, legend + end labels, crosshair tooltip ---------- */
var CH = {};
function niceStep(range, n) { var raw = range / n, p = Math.pow(10, Math.floor(Math.log10(raw || 1))), f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }
/* series: [{name, color:'var(--c1)', dash:bool, pts:[{t:ms, y:number}]}], opts:{zero:bool, ref:{y,label}} */
function lineChart(id, series, opts) {
  opts = opts || {};
  series = series.filter(function (s) { return s.pts.length > 0; });
  if (!series.length) return '<div class="empty">Nothing to chart yet.</div>';
  var narrow = window.innerWidth < 560, W = narrow ? 350 : 640, H = opts.h || (narrow ? 210 : 240), L = 42, R = 12, T = 14, B = 24;
  var xs = [], ys = [];
  series.forEach(function (s) { s.pts.forEach(function (p) { xs.push(p.t); ys.push(p.y); }); });
  if (opts.ref) ys.push(opts.ref.y);
  var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs); if (x1 === x0) x1 = x0 + 86400000;
  var lo = opts.zero ? Math.min(0, Math.min.apply(null, ys)) : Math.min.apply(null, ys), hi = Math.max.apply(null, ys);
  if (hi === lo) hi = lo + 1;
  var step = niceStep(hi - lo, 4); lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
  var X = function (t) { return L + (t - x0) / (x1 - x0) * (W - L - R); }, Y = function (v) { return T + (1 - (v - lo) / (hi - lo)) * (H - T - B); };
  var g = '';
  for (var v = lo; v <= hi + step / 2; v += step) g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '"/>';
  var yl = '';
  for (v = lo; v <= hi + step / 2; v += step) yl += '<text x="' + (L - 7) + '" y="' + (Y(v) + 3.5).toFixed(1) + '" text-anchor="end">' + (opts.pct ? (+v.toFixed(2)) + '%' : opts.num ? String(Math.round(v)) : moneyK(v)) + '</text>';
  /* x ticks: years if span > 18 months, else months */
  var xl = '', d0 = new Date(x0), d1 = new Date(x1), spanM = (d1.getFullYear() - d0.getFullYear()) * 12 + d1.getMonth() - d0.getMonth();
  var every = spanM > 30 ? 12 : spanM > 14 ? 6 : spanM > 7 ? 2 : 1;
  var c = new Date(d0.getFullYear(), d0.getMonth() + 1, 1);
  if ((x1 - x0) / 864e5 <= 62) { /* a month or two: a date each week, from the first day */
    for (var wt = x0; wt <= x1 - 2 * 864e5; wt += 7 * 864e5) { var wd = new Date(wt); xl += '<text x="' + X(wt).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="' + (wt === x0 ? 'start' : 'middle') + '">' + MON[wd.getMonth()] + ' ' + wd.getDate() + '</text>'; }
    c = new Date(d1.getTime() + 864e5);
  }
  while (c <= d1) {
    var mi = c.getFullYear() * 12 + c.getMonth();
    if (mi % every === 0) { var lab = every >= 12 ? String(c.getFullYear()) : MON[c.getMonth()] + (c.getMonth() === 0 || spanM > 14 ? ' ’' + String(c.getFullYear()).slice(2) : ''); xl += '<text x="' + X(+c).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + lab + '</text>'; }
    c = new Date(c.getFullYear(), c.getMonth() + 1, 1);
  }
  var lines = '', ends = '';
  series.forEach(function (s) {
    var dd = s.pts.map(function (p, i) { return (i ? 'L' : 'M') + X(p.t).toFixed(1) + ' ' + Y(p.y).toFixed(1); }).join('');
    lines += '<path class="ln' + (s.dash ? ' dash' : ' draw') + '" d="' + dd + '" style="stroke:' + s.color + '"/>';
    var lp = s.pts[s.pts.length - 1];
    ends += '<circle class="dot" r="4" cx="' + X(lp.t).toFixed(1) + '" cy="' + Y(lp.y).toFixed(1) + '" style="fill:' + s.color + '"/>';
  });
  var mark = '';
  if (opts.mark) mark = '<circle class="ping" r="5" cx="' + X(opts.mark.t).toFixed(1) + '" cy="' + Y(opts.mark.y).toFixed(1) + '" style="stroke:var(--hi)"/><circle class="dot" r="5" cx="' + X(opts.mark.t).toFixed(1) + '" cy="' + Y(opts.mark.y).toFixed(1) + '" style="fill:var(--hi)"/>';
  if (opts.mark && opts.mark.label) { var mx = X(opts.mark.t), my = Y(opts.mark.y), below = my < H - B - 22; mark += '<text class="mlab" x="' + Math.max(L + 4, Math.min(W - R - 4, mx)).toFixed(1) + '" y="' + (below ? my + 20 : my - 11).toFixed(1) + '" text-anchor="' + (mx < L + 60 ? 'start' : mx > W - R - 60 ? 'end' : 'middle') + '">' + esc(opts.mark.label) + '</text>'; }
  var ref = '';
  if (opts.ref) ref = '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(opts.ref.y).toFixed(1) + '" y2="' + Y(opts.ref.y).toFixed(1) + '" style="stroke:var(--tp-ink2);stroke-dasharray:2 4;stroke-width:1"/>' +
    (opts.ref.label ? '<text x="' + (L + 4) + '" y="' + (Y(opts.ref.y) - 5).toFixed(1) + '">' + esc(opts.ref.label) + '</text>' : '');
  var legend = series.length > 1 ? '<div class="legend">' + series.map(function (s) { return '<span><i class="' + (s.dash ? 'dash' : '') + '" style="background:' + s.color + ';color:' + s.color + '"></i>' + esc(s.name) + '</span>'; }).join('') + '</div>' : '';
  CH[id] = { series: series, X: X, Y: Y, W: W, H: H, L: L, R: R, T: T, B: B, x0: x0, x1: x1, fmt: opts.fmt, num: opts.num };
  return legend + '<div class="chart" id="' + id + '" data-chart="' + id + '"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(opts.label || 'Line chart') + '">' +
    '<g class="grid">' + g + '</g>' + yl + xl + ref + lines + ends + mark +
    '<line class="cross" y1="' + T + '" y2="' + (H - B) + '" x1="' + L + '" x2="' + L + '"/><g class="hov"></g>' +
    '<rect x="' + L + '" y="' + T + '" width="' + (W - L - R) + '" height="' + (H - T - B) + '" fill="transparent"/></svg><div class="tip" style="display:none"></div></div>';
}
function bindCharts(root) {
  $all('[data-chart]', root).forEach(function (el) {
    var c = CH[el.getAttribute('data-chart')]; if (!c || el._bound) return; el._bound = true;
    var svg = $('svg', el), cross = $('.cross', el), hov = $('.hov', el), tip = $('.tip', el);
    function move(ev) {
      var rc = svg.getBoundingClientRect(), px = (ev.clientX - rc.left) / rc.width * c.W;
      var t = c.x0 + (Math.max(c.L, Math.min(c.W - c.R, px)) - c.L) / (c.W - c.L - c.R) * (c.x1 - c.x0);
      /* nearest point on the first series decides the date */
      var best = null;
      c.series.forEach(function (s) { s.pts.forEach(function (p) { if (!best || Math.abs(p.t - t) < Math.abs(best.t - t)) best = p; }); });
      if (!best) return;
      var rows = '', dots = '';
      c.series.forEach(function (s) {
        var near = null; s.pts.forEach(function (p) { if (!near || Math.abs(p.t - best.t) < Math.abs(near.t - best.t)) near = p; });
        if (!near || Math.abs(near.t - best.t) > 20 * 86400000) return;
        rows += '<div><i style="background:' + s.color + '"></i>' + esc(s.name) + ': <b>' + (typeof c.fmt === 'function' ? c.fmt(near.y) : c.num ? Math.round(near.y) : money(near.y)) + '</b></div>';
        dots += '<circle class="dot" r="5" cx="' + c.X(near.t).toFixed(1) + '" cy="' + c.Y(near.y).toFixed(1) + '" style="fill:' + s.color + '"/>';
      });
      var cx = c.X(best.t); cross.setAttribute('x1', cx); cross.setAttribute('x2', cx); cross.classList.add('on'); hov.innerHTML = dots;
      var d = new Date(best.t);
      tip.innerHTML = '<div style="opacity:.75">' + (c.fmt === 'month' ? MONTHS[d.getMonth()] + ' ' + d.getFullYear() : MON[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear()) + '</div>' + rows + (best.note ? '<div style="opacity:.75">' + esc(best.note) + '</div>' : '');
      tip.style.display = '';
      var left = cx / c.W * rc.width; left = Math.max(70, Math.min(rc.width - 70, left));
      tip.style.left = left + 'px'; tip.style.top = (c.T / c.H * rc.height + 14) + 'px';
    }
    function leave() { tip.style.display = 'none'; cross.classList.remove('on'); hov.innerHTML = ''; }
    svg.addEventListener('pointermove', move); svg.addEventListener('pointerleave', leave); svg.addEventListener('pointercancel', leave);
    /* touch: press and slide sideways to scrub; no text selection or copy menu */
    svg.addEventListener('pointerdown', function (ev) { if (ev.pointerType !== 'mouse') { ev.preventDefault(); try { svg.setPointerCapture(ev.pointerId); } catch (e) {} } move(ev); });
    el.addEventListener('contextmenu', function (ev) { ev.preventDefault(); }); el.addEventListener('selectstart', function (ev) { ev.preventDefault(); });
  });
}
/* tiny sparkline for fare logs */
function spark(vals, color) {
  if (vals.length < 2) return '';
  var W = 120, H = 30, lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals); if (hi === lo) hi = lo + 1;
  var d = vals.map(function (v, i) { return (i ? 'L' : 'M') + (i / (vals.length - 1) * (W - 6) + 3).toFixed(1) + ' ' + (H - 4 - (v - lo) / (hi - lo) * (H - 8)).toFixed(1); }).join('');
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" aria-hidden="true"><path d="' + d + '" fill="none" stroke="' + (color || 'var(--c1)') + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}

/* ---------- calendar file (.ics) for any calendar app ---------- */
function icsRule(day) {
  day = +day;
  if (day >= 31) return 'FREQ=MONTHLY;BYMONTHDAY=-1';
  if (day === 30) return 'FREQ=MONTHLY;BYMONTHDAY=28,29,30;BYSETPOS=-1';
  if (day === 29) return 'FREQ=MONTHLY;BYMONTHDAY=28,29;BYSETPOS=-1';
  return 'FREQ=MONTHLY;BYMONTHDAY=' + day;
}
function buildICS(withBills) {
  var now = new Date(), stamp = now.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  var out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tally//Money reminders//EN', 'CALSCALE:GREGORIAN'];
  function ev(id, title, day, desc, alarmHoursBefore) {
    var first = clampDay(now.getFullYear(), now.getMonth(), +day); if (ymd(first) < today()) first = clampDay(now.getFullYear(), now.getMonth() + 1, +day);
    var next = new Date(first); next.setDate(next.getDate() + 1);
    out.push('BEGIN:VEVENT', 'UID:tally-' + id + '@tally', 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + ymd(first).replace(/-/g, ''), 'DTEND;VALUE=DATE:' + ymd(next).replace(/-/g, ''),
      'RRULE:' + icsRule(day), 'SUMMARY:' + title.replace(/[,;]/g, ' '), 'DESCRIPTION:' + desc.replace(/[,;]/g, ' '), 'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + title.replace(/[,;]/g, ' '), 'TRIGGER:-PT' + alarmHoursBefore + 'H', 'END:VALARM',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + title.replace(/[,;]/g, ' '), 'TRIGGER:PT9H', 'END:VALARM', 'END:VEVENT');
  }
  S.cards.forEach(function (c) {
    if (c.off) return;
    if (c.dueDay) ev('due-' + c.id, c.name + ' payment due', c.dueDay, 'Pay the statement balance. Reminder from Tally.', 63);
    if (c.stmtDay) ev('stmt-' + c.id, c.name + ' statement closes', c.stmtDay, 'The balance on this day is what gets reported. Reminder from Tally.', 39);
  });
  if (withBills) S.bills.forEach(function (b) { if (!b.off && b.day && b.freq !== 'y') ev('bill-' + b.id, b.name + ' due', b.day, 'Bill reminder from Tally.', 15); });
  out.push('END:VCALENDAR');
  return out.join('\r\n');
}
function download(name, text, type) {
  var a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json' })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

/* ---------- sample data (so you can look around before entering anything) ---------- */
function sampleState() {
  var s = blankState(); s.profile = { name: 'Alex', weekStart: 1, sample: true };
  s.accounts = [{ id: 'checking', name: 'Checking', kind: 'spend' }, { id: 'savings', name: 'Savings', kind: 'save' }, { id: 'invest', name: 'Brokerage', kind: 'invest' }, { id: 'retire', name: '401(k)', kind: 'retire' }];
  s.cards = [{ id: 'c1', name: 'Everyday Visa', stmtDay: 12, dueDay: 8, perk: '2% everything', use: 'Groceries, gas' }, { id: 'c2', name: 'Travel card', stmtDay: 24, dueDay: 20, perk: '3x flights and hotels', use: 'Trips' }];
  s.bills = [{ id: 'b1', name: 'Rent', day: 1, account: 'Checking', amount: 1400, freq: 'm' }, { id: 'b2', name: 'Phone', day: 9, account: 'Everyday Visa', amount: 65, freq: 'm' }, { id: 'b3', name: 'Car insurance', day: 15, month: 3, account: 'Checking', amount: 900, freq: 'y' }];
  var d = parseD(weekStartOf(today())), sv = 6200, ch = 1800, iv = 3100, rt = 14800;
  var rows = [];
  for (var i = 39; i >= 0; i--) {
    var w = new Date(d); w.setDate(w.getDate() - i * 7);
    var pay = 980 + (i % 4 === 0 ? 240 : 0), out = 640 + ((i * 37) % 9) * 55 + (i % 4 === 1 ? 1400 : 0);
    rows.push({ id: uid(), date: ymd(w), payroll: pay, other: i % 6 === 2 ? 150 : 0, transfer: 0, invest: i % 4 === 3 ? 100 : 0, out: out, note: i === 12 ? 'Vet visit' : '' });
    sv += i % 2 ? 120 : 60; ch = 900 + ((i * 53) % 11) * 140; iv += 35 + (i % 4 === 3 ? 100 : 0); rt += 150;
    if (i % 2 === 0) s.snaps.push({ date: ymd(w), bal: { checking: ch, savings: r2(sv), invest: iv, retire: rt }, cc: 300 + ((i * 29) % 7) * 110, score: String(720 + (40 - i) % 14), note: '' });
  }
  s.weeks = rows;
  var ym = today().slice(0, 7); s.statements[ym] = { c1: { amt: 812.4, st: '' }, c2: { amt: 240, st: 'paid' } };
  s.goals = [{ id: 'g1', name: 'Emergency fund', kind: 'save', target: 12000, acct: 'savings', due: addDays(today(), 400), note: '' },
    { id: 'g2', name: 'Lisbon in the spring', kind: 'trip', target: 2600, manual: 900, due: addDays(today(), 170), note: '', trip: { from: 'BOS', to: 'LIS', depart: addDays(today(), 170), ret: addDays(today(), 178), fare: 620, points: 48000, log: [{ d: addDays(today(), -30), p: 742 }, { d: addDays(today(), -16), p: 698 }, { d: addDays(today(), -3), p: 655 }] } }];
  s.watch = [{ sym: 'VTI', label: 'US total market' }, { sym: 'VXUS', label: 'International' }]; s.topics = ['mortgage rates'];
  s.ideas = [{ id: uid(), text: 'Move streaming to the card with the best perk', diff: '$5/mo', done: false }];
  s.profile.pay = { amt: 1050, every: 14, next: addDays(weekStartOf(today()), 2) };
  s.profile.remind = { on: true, day: 0, hour: 9 };
  s.accounts[1].floor = 3000;
  s.cards[0].limit = 6000; s.cards[0].color = 'navy'; s.cards[1].limit = 10000; s.cards[1].color = 'gold';
  var ls = s.snaps[s.snaps.length - 1]; ls.cards = { c1: 812.4, c2: 240 };
  s.weeks.slice(-3).forEach(function (w, i) { w.app = true; w.spendCash = 180 + i * 40; w.spendCards = 260 + i * 30; w.spendTotal = w.spendCash + w.spendCards; w.cats = { Groceries: 160, 'Eating out': 90 }; w.plan = { spend: 420, save: 150 }; });
  return normalize(s);
}


/* ---------- coach: your own rules + arithmetic. No opinions about what to buy. ---------- */
function appWeeks() { return realWeeks().filter(function (w) { return w.app; }); }
function suggestSplit(spare) {
  var jobs = {}, left = Math.max(0, spare), last = lastSnap(), save = last ? snapSum(last, ['save']) : 0, fl = +S.profile.floor || 0;
  var put = function (label, amt) { amt = Math.max(0, Math.min(left, Math.round(amt))); if (amt > 0) { jobs[label] = (jobs[label] || 0) + amt; left -= amt; } };
  if (fl && save < fl) put('Buffer for surprises', fl - save);
  S.goals.forEach(function (g) { if (g.kind === 'payoff' && goalPct(g) < 100) { var p = goalPace(g); put(g.name, p != null ? p / 4.33 : left * 0.25); } });
  put('Fun money', spare * (S.profile.funPct == null ? 10 : +S.profile.funPct) / 100);
  var savers = S.goals.filter(function (g) { return g.kind !== 'payoff' && goalPct(g) < 100; });
  savers.forEach(function (g) { var p = goalPace(g); if (p != null) put(g.name, p / 4.33); });
  if (left > 0) put(savers.length ? savers[0].name : 'Buffer for surprises', left);
  return jobs;
}
function coach() {
  var out = [], td = today(), last = lastSnap();
  /* next 7 days: spending accounts + money coming in vs. bills and card payments due (same math as the calendar) */
  if (last) {
    var end = addDays(td, 7), due = dueBetween(td, end), cash = billCash(), inPay = paydaysBetween(td, end).length * netPay((S.profile.pay || {}).amt), inOther = incomeBetween(td, end).total, have = r2(cash + inPay + inOther), est = due.list.filter(function (x) { return x.e.type === 'due' && x.e.amt == null; }).length;
    var tail = est ? ' ' + est + ' card payment' + (est > 1 ? 's are' : ' is') + ' estimated from the balance; add the statement for a sharper number.' : '';
    if (due.total > 0) {
      if (have >= due.total) out.push({ p: 3, tone: 'ok', title: 'The next 7 days are covered', text: money(due.total) + ' in bills and card payments is due. You have ' + money(cash) + ' in spending accounts' + (inPay + inOther ? ' plus ' + money(inPay + inOther) + ' coming in' : '') + '.' + tail });
      else out.push({ p: 0, tone: 'warn', title: 'Next 7 days: short by ' + money(due.total - have), text: money(due.total) + ' is due by ' + shortDate(end) + '. You have ' + money(cash) + ' in spending accounts' + (inPay + inOther ? ' plus ' + money(inPay + inOther) + ' coming in' : '') + '. Move the difference from savings before the first due date.' + tail, act: 'go', a: 'calendar' });
    }
  }
  /* savings cushion: set per savings account */
  var sv = S.accounts.filter(function (a) { return !a.closed && a.kind === 'save'; }), fl = 0, sb = 0;
  sv.forEach(function (a) { fl += +a.floor || 0; sb += acctBal(a.id); });
  if (sv.length && !fl) out.push({ p: 1, tone: 'todo', title: 'Set a savings cushion', text: 'The balance ' + sv[0].name + ' shouldn’t drop below. Tally then shows how much room you have above it.', act: 'acctEdit', id: sv[0].id });
  else if (fl && last) out.push(sb < fl ? { p: 0, tone: 'warn', title: 'Savings is ' + money(fl - sb) + ' under your cushion', text: 'Your cushion is ' + money(fl) + '. Refill it before extra goals.', act: 'go', a: 'accounts' } : { p: 4, tone: 'ok', title: money(sb - fl) + ' of room above your cushion', text: 'Savings is ' + money(sb) + '. Your cushion is ' + money(fl) + '.' });
  var closing = eventsBetween(td, addDays(td, 3)).filter(function (e) { return e.type === 'stmt'; });
  if (closing.length) out.push({ p: 2, tone: 'info', title: closing.map(function (e) { return e.title.replace(' statement closes', ''); }).join(' and ') + ': statement closes ' + (closing[0].date === td ? 'today' : dowDate(closing[0].date)), text: 'The balance on closing day is the one reported to the credit bureaus. A payment before then lowers it.' });
  S.goals.forEach(function (g) {
    if (goalPct(g) >= 100 || !g.due) return; var pace = goalPace(g), d = parseD(g.due), when = MON[d.getMonth()] + ' ' + d.getFullYear();
    if (g.kind === 'payoff') { var m = monthsUntil(g.due), fin = goalFinish(g);
      if (fin) { if (fin.atDue) out.push({ p: m <= 3 ? 1 : 3, tone: m <= 3 ? 'warn' : 'info', title: g.name + ': ' + money(fin.atDue) + ' still owed on ' + shortDate(g.due), text: 'At ' + money(+g.monthly) + ' a month it’s paid off around ' + MON[parseD(fin.date).getMonth()] + ' ' + parseD(fin.date).getFullYear() + '. If ' + shortDate(g.due) + ' is when a 0% offer ends, interest starts on what’s left then. Clearing it in time takes ' + money(goalLeft(g) / Math.max(1, m)) + ' a month.', act: 'goalEdit', id: g.id }); }
      else out.push({ p: m <= 3 ? 1 : 3, tone: m <= 3 ? 'warn' : 'info', title: g.name + ': ' + money(goalOwed(g)) + ' left, ' + m + (m === 1 ? ' month' : ' months'), text: money(pace) + ' a month clears it by ' + when + '.', act: 'goalEdit', id: g.id }); }
    else if (g.acct) { var rp = Math.max(0, recentPace(g.acct, 180)); if (rp < pace * 0.8) out.push({ p: 2, tone: 'info', title: g.name + ' needs ' + money(pace) + ' a month. Lately: ' + money(rp), text: 'That’s to make ' + when + '. Three levers: more each month, a later date, or a smaller target. Slide them in What if.', act: 'playGoal', id: g.id }); else out.push({ p: 5, tone: 'ok', title: g.name + ' is on pace', text: money(rp) + ' a month lately. ' + money(pace) + ' needed for ' + when + '.' }); }
  });
  var aw = appWeeks(), lw = aw[aw.length - 1];
  if (lw && lw.gap != null && Math.abs(lw.gap) > 50) out.push({ p: 1, tone: 'info', title: 'Last check-in: ' + money(Math.abs(lw.gap)) + (lw.gap < 0 ? ' left that isn’t logged' : ' more than logged'), text: (lw.gap < 0 ? 'Your balances dropped more than the check-in explains. Usually debit, cash, or Venmo spending. Add it to that week so the picture stays true.' : 'Your balances rose more than the check-in explains. A refund, interest, or income you didn’t enter.'), act: 'weekEdit', id: lw.id });
  if (aw.length < 4) out.push({ p: 2, tone: 'todo', title: 'Building your baseline: ' + aw.length + ' of 4 check-ins', text: 'Advice sharpens after four weeks logged here.' + (S.profile.imported ? ' History from your old sheet is treated as rough.' : ''), act: 'go', a: 'checkin' });
  if (S.bills.some(function (b) { return b.freq === 'y' && !b.off && !b.month; })) out.push({ p: 3, tone: 'todo', title: 'A yearly bill has no month', text: 'Set it and Tally warns you the month before.', act: 'go', a: 'bills' });
  out.sort(function (a, b) { return a.p - b.p; });
  return out.slice(0, 6);
}


/* ---------- money tips (rotate daily) ---------- */
var TIPS = [
  'Cash-advance and "send cash" card offers charge a fee up front, usually 3 to 5%. That fee alone often costs more than a year of savings interest.',
  'The balance on your statement closing day is what gets reported to the credit bureaus. Paying before it closes lowers it.',
  'Under 30% of each card’s limit is the usual guideline for credit scores. Under 10% is better.',
  'A 0% promo is only free if it’s paid off before the promo ends. Divide the balance by the months left.',
  'Yearly bills feel like surprises. Divide each by 12 and set that aside monthly.',
  'Pay yourself first: move savings the day the paycheck lands, before spending starts.',
  'An employer 401(k) match is part of your pay. Contribute at least enough to get all of it.',
  'Selling stocks to cover a short month can trigger taxes. Savings exists for that job.',
  'Two subscriptions that do the same thing is the easiest money to find.',
  'A high-yield savings account and a 1-year CD usually differ by well under 1%. Liquidity is worth something too.',
  'Before a mortgage application, avoid opening new credit. New accounts and hard pulls show up for about a year.',
  'Points are worth the most when transferred to travel partners, and the least as statement credits.'
];
function tipFor(offset) { var d = new Date(), seed = d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate() + (offset || 0) * 7; return TIPS[seed % TIPS.length]; }

/* ---------- v2 engine: paydays, safe to spend, runway, check-in math ---------- */
function nextPayday(from) {
  var p = S.profile.pay || {}; from = from || today();
  if (!p.next) return null;
  var d = p.next, every = +p.every || 7, guard = 0;
  if (every === 15) { /* twice a month: 15th and last day */
    var x = parseD(from), y = x.getFullYear(), m = x.getMonth();
    var c1 = ymd(clampDay(y, m, 15)), c2 = ymd(new Date(y, m + 1, 0));
    return from <= c1 ? c1 : from <= c2 ? c2 : ymd(clampDay(y, m + 1, 15));
  }
  if (every === 30) { var day = parseD(p.next).getDate(), f = parseD(from), cand = ymd(clampDay(f.getFullYear(), f.getMonth(), day)); return cand >= from ? cand : ymd(clampDay(f.getFullYear(), f.getMonth() + 1, day)); }
  while (d < from && guard++ < 1000) d = addDays(d, every);
  while (addDays(d, -every) >= from && guard++ < 2000) d = addDays(d, -every);
  return d;
}
function paydaysBetween(from, to) {
  var out = [], d = nextPayday(from), guard = 0;
  while (d && d <= to && guard++ < 2000) { out.push(d); d = nextPayday(addDays(d, 1)); } /* 60 used to cut weekly pay off after ~14 months */
  return out;
}
function cardBal(c) { for (var i = S.snaps.length - 1; i >= 0; i--) { var cb = S.snaps[i].cards; if (cb && cb[c.id] != null) return r2((+cb[c.id] || 0) + sumAmt(txnsAfter('c:' + c.id, S.snaps[i]))); } return r2((+c.bal || 0) + sumAmt(txnsAfter('c:' + c.id, null))); }
/* Which way a balance last moved, for the little arrow beside it (Kevin, Dec 24). cur is the number on screen.
   Walks back through the check-ins to the last one that held a different number. Nothing if the number has not
   moved in the last 14 days, so an account nobody has touched for a month carries no stale arrow. */
function balTrend(kind, id, cur) {
  var key = kind === 'c' ? 'cards' : 'bal', seen = today();
  for (var i = S.snaps.length - 1; i >= 0; i--) {
    var m = S.snaps[i][key]; if (!m || m[id] == null) continue; var v = +m[id] || 0;
    if (Math.abs(v - cur) < 0.5) { seen = S.snaps[i].date; continue; }
    if (daysBetween(seen, today()) > 14) return null;
    return { diff: r2(cur - v), since: S.snaps[i].date, up: cur > v };
  }
  return null;
}
function trendWords(t) { return (t.up ? 'Up ' : 'Down ') + money(Math.abs(t.diff)) + ' since ' + shortDate(t.since); }
/* the arrow itself. Green when the move is good for you and red when it is not: for money you have, up is good;
   for money you owe (cards, loans), down is good. The arrow always points the way the number went. */
function trendMark(kind, id, cur, owed) {
  var t = balTrend(kind, id, cur); if (!t) return '';
  var w = trendWords(t);
  return '<i class="trend ' + ((owed ? !t.up : t.up) ? 'good' : 'bad') + '" role="img" aria-label="' + w + '" title="' + w + '"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="' + (t.up ? 'M6 10V2.5M2.5 6 6 2.5 9.5 6' : 'M6 2v7.5M2.5 6 6 9.5 9.5 6') + '"/></svg></i>';
}
function trendTxt(kind, id, cur) { var t = balTrend(kind, id, cur); return t ? (t.up ? ' ↑' : ' ↓') : ''; }
/* card cycle: which statement a charge on `date` lands on, and when that is due */
function cardCloseOnOrAfter(c, date) { if (!c.stmtDay) return null; var d = parseD(date), x = ymd(clampDay(d.getFullYear(), d.getMonth(), +c.stmtDay)); return x >= date ? x : ymd(clampDay(d.getFullYear(), d.getMonth() + 1, +c.stmtDay)); }
function cardLastClose(c, date) { if (!c.stmtDay) return null; var d = parseD(date), x = ymd(clampDay(d.getFullYear(), d.getMonth(), +c.stmtDay)); return x <= date ? x : ymd(clampDay(d.getFullYear(), d.getMonth() - 1, +c.stmtDay)); }
function cardDueAfter(c, close) { if (!c.dueDay || !close) return null; var d = parseD(close), x = ymd(clampDay(d.getFullYear(), d.getMonth(), +c.dueDay)); return x > close ? x : ymd(clampDay(d.getFullYear(), d.getMonth() + 1, +c.dueDay)); }
function cardCycleFor(c, date) { var close = cardCloseOnOrAfter(c, date); return { close: close, due: cardDueAfter(c, close) }; }
function chargesSince(c, date) { return (S.txns || []).filter(function (x) { return x.src === 'c:' + c.id && x.date > date; }); }
function cardsOwed() { var t = 0; S.cards.forEach(function (c) { if (!c.off) t += cardBal(c); }); return r2(t); }
/* a bill marked "paid from" a card is already inside that card's statement, so it never leaves checking on its own */
function incToSpend(e) { var a = S.accounts.filter(function (x) { return x.id === e.to; })[0]; return !a || a.kind === 'spend'; }
function incomeBetween(from, to) { var t = 0, list = []; eventsBetween(from, to).forEach(function (e) { if (e.type === 'inc' && e.amt) { list.push(e); if (incToSpend(e)) t += e.amt; } }); return { total: r2(t), list: list }; }
function incMonthly(x) { return billMonthly({ amount: x.amount, freq: x.freq, n: x.n, unit: x.unit }); }
/* a bill or one-time expense paid from a savings account: it comes out of savings, not checking */
function billFromSave(e) { return e.type === 'bill' && !!e.sub && S.accounts.some(function (a) { return !a.closed && a.kind === 'save' && a.name === e.sub; }); }
function billOnCard(e) { return e.type === 'bill' && !!e.sub && S.cards.some(function (c) { return c.name === e.sub; }); }
/* statements already billed but not paid, due from today up to (not including) `before` */
function pendingStmts(c, before) {
  var t = 0, td = today();
  Object.keys(S.statements).forEach(function (ym) { var st = S.statements[ym][c.id]; if (!st || st.st === 'paid' || !c.dueDay) return; var d = ymd(clampDay(+ym.slice(0, 4), +ym.slice(5) - 1, +c.dueDay)); if (d >= td && d < before) t += +st.amt || 0; });
  return r2(t);
}
/* What a card payment will be. No guessing about spending you haven't done yet:
   walk the card's due dates from today, starting from today's balance.
   - Statement entered: you pay your plan-to-pay amount (or the statement); that comes off the balance.
   - Statement closed but not entered: the balance minus charges logged since it closed.
   - Next statement still open: whatever is left on the card.
   - Anything after that: nothing yet. It fills in as you update balances and statements. */
/* "learned card spending" (forecast full screen only): while FCL is set, each statement that hasn't closed yet
   also gets the card's usual new spending for the part of that statement period after today, times FCL.m */
var FCL = null;
function cardSpendWindow() {
  var td = today(), bf = typeof bankFrom === 'function' ? bankFrom() : null, from = addDays(td, -90);
  if (bf && bf > from) from = bf; return { from: from, n: Math.max(1, daysBetween(from, td)) };
}
/* a card's usual new spending a month; cat (optional) scales each category, e.g. { 'Eating out': 0.5 } */
function cardMonthlySpend(c, cat) {
  var w = cardSpendWindow(); if (w.n < 20) return 0; /* too little history to learn from */
  var td = today(), bl = [0, 0, 0], t = 0, first = null;
  chargesSince(c, w.from).forEach(function (x) { var k = x.cat || 'Other', fx = cat && cat[k] != null ? +cat[k] : 1, a = (+x.amt || 0) * fx; t += a; bl[Math.min(2, Math.floor(daysBetween(x.date, td) / 30))] += a; if (!first || x.date < first) first = x.date; });
  if (!first) return 0;
  var span = daysBetween(first, td) + 1; /* how far back this card's own purchases go */
  /* with three months of this card's purchases, a typical month is the middle one, so one big month (holidays, a
     trip) doesn't set the pace. A card with less history (new, or you only began logging) has empty blocks, and
     the middle of [x, 0, 0] is 0: average over the days it has instead, at least 30 so a brand-new card isn't blown up. */
  if (w.n >= 85 && span >= 61) { bl.sort(function (p, q) { return p - q; }); return r2(Math.max(0, bl[1]) * 30.4 / 30); }
  return r2(Math.max(0, t) * 30.4 / Math.max(30, Math.min(w.n, span)));
}
/* total of each 30-day stretch across your cards, newest first (for showing where "usual" comes from) */
function cardSpendBlocks() {
  var td = today(), bl = [0, 0, 0], w = cardSpendWindow();
  S.cards.forEach(function (c) { if (c.off) return; chargesSince(c, w.from).forEach(function (x) { bl[Math.min(2, Math.floor(daysBetween(x.date, td) / 30))] += +x.amt || 0; }); });
  return w.n >= 85 ? bl.map(r2) : null;
}
/* usual monthly card spending by category, across your cards */
function cardSpendByCat() {
  var w = cardSpendWindow(), out = {}; if (w.n < 20) return out;
  S.cards.forEach(function (c) { if (c.off) return; chargesSince(c, w.from).forEach(function (x) { var k = x.cat || 'Other'; out[k] = (out[k] || 0) + (+x.amt || 0); }); });
  /* scale the categories so they add up to the typical month used for the forecast */
  var mean = 0, typ = 0; Object.keys(out).forEach(function (k) { out[k] = Math.max(0, out[k]) * 30.4 / w.n; mean += out[k]; });
  S.cards.forEach(function (c) { if (!c.off) typ += cardMonthlySpend(c); });
  var fx = mean > 0 ? typ / mean : 1; Object.keys(out).forEach(function (k) { out[k] = r2(out[k] * fx); });
  return out;
}
function cardDueInfo(e) {
  var c = S.cards.filter(function (x) { return x.id === e.card; })[0]; if (!c) return { amt: 0, est: true };
  var td = today(), left = cardBal(c), res = { amt: 0, est: true, why: 'none' };
  var rate = FCL && FCL.m ? (FCL.r[c.id] != null ? FCL.r[c.id] : (FCL.r[c.id] = cardMonthlySpend(c, FCL.cat))) * FCL.m : 0;
  eventsBetween(td, e.date).filter(function (x) { return x.type === 'due' && x.card === c.id; }).forEach(function (x) {
    var r;
    if (rate) { var cl = cardLastClose(c, addDays(x.date, -1)); if (cl && cl >= td) { var pc = cardLastClose(c, addDays(cl, -1)), st = pc && pc > td ? pc : td; left = r2(left + rate * Math.max(0, daysBetween(st, cl)) / 30.4); } }
    var fixed = +c.fixedPay || 0, hasPlan = x.full != null && x.amt !== x.full;
    if (fixed > 0 && !hasPlan) { r = { amt: x.st === 'paid' ? 0 : r2(Math.min(fixed, Math.max(0, left))), est: x.amt == null, why: 'fixed' }; left = r2(Math.max(0, left - r.amt)); }
    else if (x.amt != null) { r = { amt: x.st === 'paid' ? 0 : +x.amt || 0, est: false }; left = r2(Math.max(0, left - r.amt)); }
    else {
      var close = cardLastClose(c, addDays(x.date, -1));
      if (close && close < td) { r = { amt: r2(Math.max(0, left - sumAmt(chargesSince(c, close)))), est: true, why: 'closed' }; left = r2(left - r.amt); }
      else { r = { amt: r2(Math.max(0, left)), est: true, why: left > 0 ? 'balance' : 'none' }; left = 0; }
    }
    if (x.date === e.date) res = r;
  });
  return res;
}
/* month the balance hits zero when paying a set amount each month (no new charges) */
function payoffMonth(c) { var f = +c.fixedPay || 0, b = cardBal(c); if (!f || !b) return null; var n = Math.ceil(b / f); var nd = c.dueDay ? (function () { var t = parseD(today()), x = ymd(clampDay(t.getFullYear(), t.getMonth(), +c.dueDay)); return x < today() ? ymd(clampDay(t.getFullYear(), t.getMonth() + 1, +c.dueDay)) : x; })() : today(); var z = parseD(nd); z = new Date(z.getFullYear(), z.getMonth() + n - 1, 1); return { months: n, label: MON[z.getMonth()] + ' ' + z.getFullYear() }; }
function cardDueAmt(e) { return cardDueInfo(e).amt; }
/* a bill due soon that your bank already shows paid (up to 12 days early) */
function billPaidAhead(e) {
  if (!e || e.type !== 'bill' || !e.bill || typeof billCharge !== 'function') return false;
  var b = S.bills.filter(function (x) { return x.id === e.bill; })[0], td = today(); if (!b || daysBetween(td, e.date) > 12) return false;
  /* look back less than one interval (a weekly bill's last charge isn't this one), and never count
     a charge from on or before the previous due date (+2 days for one that posted late) */
  var n = Math.max(1, +b.n || 1), iv = b.freq === 'c' ? (b.unit === 'w' ? 7 * n : 28 * n) : b.freq === 'y' ? 365 : 28, from = addDays(e.date, -Math.min(12, iv - 3));
  var pd = parseD(e.date), prev = b.freq === 'c' ? customDates(b, addDays(e.date, -400), addDays(e.date, -1)).pop() : b.freq === 'y' ? null : ymd(clampDay(pd.getFullYear(), pd.getMonth() - 1, +b.day || pd.getDate()));
  if (prev && addDays(prev, 3) > from) from = addDays(prev, 3);
  if (from > td) return false;
  try { return !!billCharge(b, from, td); } catch (x) { return false; }
}
/* everyday spending for the forecast: your own weekly number if you set one, else what left your
   checking-type accounts in the last 4 weeks per your bank (not bills, card payments or transfers),
   else your recent check-ins. Card purchases aren't here: they show up when you pay the card. */
function fcDaily() {
  var td = today(), mine = +((S.profile.fc || {}).week) || 0; if (mine > 0) return { daily: mine / 7, src: 'yours' };
  var bf = typeof bankFrom === 'function' ? bankFrom() : null, cash = {}; S.accounts.forEach(function (a) { if (!a.closed && a.kind === 'spend') cash['a:' + a.id] = 1; });
  var fed = Object.keys(cash).some(function (k) { return typeof bankFed === 'function' && bankFed(k); });
  if (bf && fed && daysBetween(bf, td) >= 13) {
    var from = addDays(td, -27) > bf ? addDays(td, -27) : bf, n = daysBetween(from, td) + 1;
    var t = sumAmt((S.txns || []).filter(function (x) { return x.date >= from && x.date <= td && cash[x.src] && !isBillTxn(x); }));
    return { daily: Math.max(0, t) / n, src: 'bank', days: n };
  }
  var aw = appWeeks().slice(-4).filter(function (w) { return w.spendCash != null; }).map(function (w) { return (+w.spendCash || 0) / (w.period ? Math.max(1, daysBetween(w.period.from, w.period.to) + 1) : 7); }).sort(function (a, b) { return a - b; });
  if (!aw.length) return { daily: 0, src: '' };
  var mid = aw.length % 2 ? aw[(aw.length - 1) / 2] : (aw[aw.length / 2 - 1] + aw[aw.length / 2]) / 2;
  return { daily: mid, src: 'checkins' };
}
/* bills paid from checking that came due in the last 10 days but haven't shown up in your bank yet:
   they're still coming out. Only with a bank feed on checking (otherwise Tally can't see what posted),
   and not once you've said it's paid (bill.paid['YYYY-MM']). */
function billsUnposted(td) {
  td = td || today();
  if (!S.accounts.some(function (a) { return !a.closed && a.kind === 'spend' && bankFed('a:' + a.id); })) return [];
  var fed = billAccts().map(function (a) { return 'a:' + a.id; });
  return eventsBetween(addDays(td, -10), addDays(td, -1)).filter(function (e) {
    if (e.type !== 'bill' || !e.amt || billOnCard(e) || billFromSave(e)) return false;
    if (e.once) { /* one-time money going out (a Venmo, a check): counted until checking shows a charge that size */
      var x = (S.oneoffs || []).filter(function (o) { return o.id === e.once; })[0]; if (!x || x.posted) return false;
      return !(S.txns || []).some(function (t) { return fed.indexOf(t.src) >= 0 && t.date >= addDays(e.date, -3) && t.date <= td && Math.abs(+t.amt - e.amt) <= 0.01; }) && !(S.moves || []).some(function (t) { return fed.indexOf(t.src) >= 0 && t.date >= addDays(e.date, -3) && t.date <= td && Math.abs(+t.amt - e.amt) <= 0.01; });
    }
    if (!e.bill) return false;
    var b = billById(e.bill); if (!b || (b.paid && b.paid[e.date.slice(0, 7)])) return false;
    try { return !billCharge(b, addDays(e.date, -5), td); } catch (x) { return false; }
  });
}
function dueBetween(from, to) {
  var t = 0, list = [];
  if (from === today()) billsUnposted(from).forEach(function (e) { t += e.amt; list.push({ e: e, amt: e.amt, late: true }); });
  eventsBetween(from, to).forEach(function (e) {
    if (e.type === 'due') { var a = cardDueAmt(e); if (a > 0) { t += a; list.push({ e: e, amt: a }); } }
    else if (e.type === 'bill' && e.amt && !billOnCard(e) && !billFromSave(e) && !billPaidAhead(e)) { t += e.amt; list.push({ e: e, amt: e.amt }); }
  });
  return { total: r2(t), list: list };
}
/* the money bills actually come out of: your bank-linked checking. Cash, Venmo or Cash App you track by hand
   isn't counted in the forecast (rent can't come out of it). With no bank link, all spending accounts count. */
function billAccts() { var all = S.accounts.filter(function (a) { return !a.closed && a.kind === 'spend'; }), fed = all.filter(function (a) { return bankFed('a:' + a.id); }); return fed.length ? fed : all; }
function billCash() { var t = 0; billAccts().forEach(function (a) { t += acctBal(a.id); }); return r2(t); }
function spendCash() { var t = 0; S.accounts.forEach(function (a) { if (!a.closed && a.kind === 'spend') t += acctBal(a.id); }); return r2(t); }
function liveNet() { var t = 0; S.accounts.forEach(function (a) { if (!a.closed) t += (a.kind === 'loan' ? -1 : 1) * acctBal(a.id); }); return r2(t - cardsOwed()); }
function appWeeks() { return realWeeks().filter(function (w) { return w.app; }); }
function avgWeeklySpend() {
  /* With a bank link, go by real purchases over the last four weeks (cards and accounts, bills left out), the way the
     Home limit counts them. Check-in totals come from balance changes: they include bills, and one wrong balance
     (a bank that was behind, a number typed late) throws the average off for a month. */
  var bf = typeof bankFrom === 'function' ? bankFrom() : null, td = today();
  if (bf && typeof BANK !== 'undefined' && BANK.on() && daysBetween(bf, td) >= 13) { var from = addDays(td, -27) > bf ? addDays(td, -27) : bf; return r2(Math.max(0, sumAmt(everyday(from, td))) / (daysBetween(from, td) + 1) * 7); }
  var aw = appWeeks().slice(-4).filter(function (w) { return w.spendTotal != null; });
  var dd = aw.reduce(function (t, w) { return t + (w.period ? Math.max(1, daysBetween(w.period.from, w.period.to) + 1) : 7); }, 0);
  if (aw.length && dd) return r2(aw.reduce(function (t, w) { return t + (+w.spendTotal || 0); }, 0) / dd * 7);
  if (!aw.length) return null;
  var t = 0; aw.forEach(function (w) { t += +w.spendTotal || 0; }); return r2(t / aw.length);
}
function currentPlan() { var tw = thisWeek(); return tw && tw.plan ? tw.plan : null; }
/* auto-save: a % of each paycheck your bank moves to a savings account on payday */
function autoSave() { var a = (S.profile.pay || {}).auto; if (!a || !(+a.pct > 0)) return null; var acct = S.accounts.filter(function (x) { return x.id === a.to; })[0]; if (!acct || acct.closed || acct.kind === 'spend') return null; return { pct: +a.pct, to: acct.id, name: acct.name }; }
function autoSaveOf(amt) { var a = autoSave(); return a ? r2((+amt || 0) * a.pct / 100) : 0; }
function netPay(amt) { return r2((+amt || 0) - autoSaveOf(amt)); }
function safeToSpend() {
  /* Window: today through the day before the first payday at least 7 days out, so bills
     due right after a payday still count. Paychecks inside the window are added. */
  var td = today(), np = nextPayday(td), end, pays = 0, cash = billCash();
  if (np) { var p = np, g = 0; while (daysBetween(td, p) < 7 && g++ < 10) { var n2 = nextPayday(addDays(p, 1)); if (!n2 || n2 === p) break; p = n2; } end = addDays(p, -1); pays = r2(paydaysBetween(td, end).length * netPay((S.profile.pay || {}).amt)); }
  else end = addDays(td, 13);
  var due = dueBetween(td, end), other = incomeBetween(td, end).total; pays = r2(pays + other);
  var room = r2(cash + pays - due.total - floorOf('spend'));
  var plan = currentPlan(), w = plan ? thisWeek() : null, spent = plan ? planSpent(w) : 0, planLeft = plan ? r2(Math.max(0, (+plan.spend || 0) - spent)) : null;
  var val = plan ? Math.min(planLeft, room) : room;
  return { value: r2(Math.max(val, Math.min(room, 0))), room: room, cash: cash, pays: pays, due: due, payday: np, end: end, plan: plan, spent: spent, planLeft: planLeft, days: Math.max(1, daysBetween(td, end) + 1) };
}
/* what you've spent since the check-in that set this week's plan: bank purchases and ones you logged, on cards or accounts */
function planSpent(w) { if (!w) return 0; var t0 = w.at || (ckDay(w) + 'T23:59:59'), td = today(); return sumAmt((S.txns || []).filter(function (x) { return (x.at || x.date + 'T12:00:00') > t0 && x.date <= td; })); }
/* ---------- spending limit: what's left of take-home pay after bills and goals, per week or month ---------- */
function payMonthly() { var p = S.profile.pay || {}; return r2(netPay(p.amt) * ({ 7: 52 / 12, 14: 26 / 12, 15: 2, 30: 1 }[+p.every] || 0)); }
function autoMonthly() { var p = S.profile.pay || {}; return r2(autoSaveOf(p.amt) * ({ 7: 52 / 12, 14: 26 / 12, 15: 2, 30: 1 }[+p.every] || 0)); }
function incMonthly() { var t = 0; (S.incomes || []).forEach(function (x) { if (!x.off) t += billMonthly(x); }); return r2(t); }
/* each goal with a date needs (what's left) / (months to go); money auto-saved into a goal's account counts toward it */
function goalsMonthly() {
  var out = [];
  S.goals.forEach(function (g) { var p = goalPace(g); if (p && p > 0) out.push({ name: g.name, amt: r2(p), due: g.due }); });
  return out;
}
function spendLimit() {
  /* money auto-saved on payday already goes toward goals, so it comes off what the goals still need */
  var L = S.profile.limit || {}, inc = r2(payMonthly() + incMonthly()), bills = monthlyBills(), goals = goalsMonthly(), need = r2(goals.reduce(function (t, x) { return t + x.amt; }, 0)), covered = r2(Math.min(need, autoMonthly())), gsum = r2(need - covered);
  var auto = r2(inc - bills - gsum), custom = +L.week > 0 ? +L.week : 0, month = custom ? r2(custom * 52 / 12) : auto;
  return { inc: inc, pay: payMonthly(), other: incMonthly(), auto: autoMonthly(), bills: bills, goals: goals, goalsNeed: need, autoCovers: covered, goalsTotal: gsum, autoLimit: auto, custom: custom, month: month, week: r2(month * 12 / 52), ok: custom > 0 || (inc > 0 && auto > 0) };
}
/* bills you pay by card show up as card purchases; leave them out so they aren't counted against the limit twice */
function isBillTxn(x) {
  var n = String(x.note || '').toLowerCase(); if (!n) return false; var k = typeof mkey === 'function' ? mkey(x) : '';
  return S.bills.some(function (b) { if (b.off) return false; if (b.mkey) return b.mkey === k; var w = String(b.name || '').toLowerCase().split(/[^a-z0-9]+/).filter(function (t) { return t.length >= 4; })[0]; return w && n.indexOf(w) >= 0 && Math.abs((+x.amt || 0) - (+b.amount || 0)) <= Math.max(2, (+b.amount || 0) * 0.15); });
}
function everyday(from, to) { return (S.txns || []).filter(function (x) { return x.date >= from && x.date <= to && !isBillTxn(x); }); }
function floorOf(kind) { var t = 0; S.accounts.forEach(function (a) { if (!a.closed && a.kind === kind && a.floor) t += +a.floor || 0; }); return t; }
/* average of a card's recent statements, used for due dates far enough ahead that no statement exists yet */
function cardTypicalStmt(c) {
  var v = Object.keys(S.statements).sort().reverse().map(function (ym) { var st = S.statements[ym][c.id]; return st ? +st.amt || 0 : null; }).filter(function (x) { return x != null; }).slice(0, 6);
  return v.length ? r2(v.reduce(function (a, b) { return a + b; }, 0) / v.length) : 0;
}
/* day-by-day forecast of spending accounts (checking) and savings, from today to today+days */
function forecast(days) {
  var td = today(), chk = billCash(), sav = 0;
  S.accounts.forEach(function (a) { if (!a.closed && a.kind === 'save') sav += acctBal(a.id); });
  var fd = fcDaily(), daily = fd.daily;
  var gross = +(S.profile.pay || {}).amt || 0, pay = netPay(gross), auto = autoSaveOf(gross), plan = currentPlan(), weekly = plan ? +plan.save || 0 : 0;
  var end = addDays(td, days), paydays = paydaysBetween(addDays(td, 1), end), evs = eventsBetween(addDays(td, 1), end), firstDue = {};
  /* bills and card payments due today that haven't left checking yet come off today's balance
     (same rule as "before next payday": a bill your bank already shows paid is skipped) */
  var start0 = r2(chk), steps = [], ev0 = [];
  dueBetween(td, td).list.forEach(function (x) { chk -= x.amt; var st0 = { d: td, label: x.e.type === 'due' ? x.e.title.replace(' payment due', ' payment') : x.late ? x.e.title + ' (due ' + shortDate(x.e.date) + ', not posted yet)' : x.e.title, amt: -x.amt, today: true }; if (x.e.type === 'due') st0.card = x.e.card; /* a card payment, told by its card and not by its name */ steps.push(st0); ev0.push(x.e); });
  var out = [{ d: td, chk: r2(chk), sav: r2(sav), ev: ev0 }], low = { d: td, y: r2(chk) }, ws = +S.profile.weekStart || 0;
  for (var i = 1; i <= days; i++) {
    var d = addDays(td, i), dc = -daily, dsv = 0, ev = [];
    if (paydays.indexOf(d) >= 0 && gross) { dc += pay; dsv += auto; steps.push({ d: d, label: auto ? 'Payday, after auto-save' : 'Payday', amt: pay }); ev.push({ type: 'pay', title: 'Payday', amt: pay }); }
    if (weekly && parseD(d).getDay() === ws) { dc -= weekly; dsv += weekly; steps.push({ d: d, label: 'To savings (your weekly plan)', amt: -weekly, save: true }); }
    evs.forEach(function (e) {
      if (e.date !== d) return;
      if (e.type === 'inc' && e.amt) { var toChk = incToSpend(e); if (toChk) dc += e.amt; else dsv += e.amt; var sti = { d: d, label: e.title, amt: e.amt }; if (!toChk) sti.save = true; /* lands in savings, not checking */ steps.push(sti); ev.push(e); return; }
      if (e.type === 'bill' && e.amt) { if (billPaidAhead(e)) { steps.push({ d: d, label: e.title, amt: 0, paid: true, was: e.amt }); } else if (billFromSave(e)) { dsv -= e.amt; steps.push({ d: d, label: e.title + ' (from ' + e.sub + ')', amt: -e.amt, save: true, fromSave: true }); } else if (!billOnCard(e)) { dc -= e.amt; steps.push({ d: d, label: e.title, amt: -e.amt }); } ev.push(e); }
      else if (e.type === 'due') {
        var inf = cardDueInfo(e), a = inf.amt, est = inf.est;
        if (a) { dc -= a; steps.push({ d: d, label: e.title.replace(' payment due', ' payment'), amt: -a, card: e.card }); }
        ev.push({ type: 'due', title: e.title, amt: a, est: est || e.amt == null, card: e.card, ym: e.ym, st: e.st });
      } else ev.push(e);
    });
    chk += dc; sav += dsv;
    out.push({ d: d, chk: r2(chk), sav: r2(sav), ev: ev });
    if (i <= 30 && r2(chk) < low.y) low = { d: d, y: r2(chk) };
  }
  return { days: out, steps: steps, low: low, daily: r2(daily), dsrc: fd.src, ddays: fd.days, weekly: weekly, auto: auto, start0: start0 };
}
function runway(days, f0) {
  var n = days || 30, f = f0 || forecast(n), dd = f.days.slice(0, n + 1); /* a longer ready-made forecast is trimmed to the first n days */
  return { pts: dd.map(function (x) { return { d: x.d, y: x.chk }; }), days: dd, start0: f.start0, low: f.low, steps: f.steps.filter(function (s) { return s.d <= addDays(today(), days || 30); }), daily: f.daily, dsrc: f.dsrc, ddays: f.ddays, floor: floorOf('spend') };
}

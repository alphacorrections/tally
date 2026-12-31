/* Tally — Together: a shared space for two people (shared bills, who paid, paybacks, shared goals).
   With accounts: a row in "spaces" that only its two members can read; saves merge on the server.
   Older setup: its own hidden tab of the owner's Sheet, opened with a key that can't reach personal data. */
var LS_SHARED = 'tally.shared', LS_SHDOC = 'tally.shared.doc';
TP.icons.people = '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.6"/><path d="M15.5 14.2c3 .2 5.5 2.6 5.5 5.8"/>';
var SH = {
  cfg: lsGet(LS_SHARED) || null, doc: shClean(lsGet(LS_SHDOC) || null), status: 'off', msg: '', timer: null,
  on: function () { var c = this.cfg; return !!(c && c.me && (c.cloud ? c.sid && CLOUD.on() : c.url && c.key)); },
  cloud: function () { return !!(this.cfg && this.cfg.cloud); },
  get: function (params) { var c = this.cfg, q = Object.keys(params).map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&'); return fetch(c.url + (c.url.indexOf('?') >= 0 ? '&' : '?') + q, { redirect: 'follow' }).then(function (r) { return r.json(); }); },
  post: function (body) { return fetch(this.cfg.url, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) }).then(function (r) { return r.json(); }); },
  keep: function () { lsSet(LS_SHDOC, this.doc); },
  pull: function () {
    var self = this; if (!self.on()) return Promise.resolve();
    self.status = 'busy';
    var get = self.cloud() ? CLOUD.api('GET', '/rest/v1/spaces?id=eq.' + encodeURIComponent(self.cfg.sid) + '&select=state').then(function (rows) { if (!rows || !rows[0]) throw new Error('You’re not in this shared space anymore'); return { ok: true, state: rows[0].state }; }) : self.get({ action: 'sload', key: self.cfg.key });
    return get.then(function (j) {
      if (!j.ok) throw new Error(j.error || 'Shared space didn’t answer');
      var before = JSON.stringify(self.doc || {});
      self.doc = shMerge(self.doc, j.state); self.keep(); self.status = 'ok';
      if (JSON.stringify(self.doc) !== before && (VIEW === 'together' || VIEW === 'home')) rerender();
      if (j.state && JSON.stringify(shStrip(self.doc)) !== JSON.stringify(shStrip(j.state))) return self.push();
    }).catch(function (e) { self.status = 'bad'; self.msg = e.message || 'Offline'; });
  },
  push: function () {
    var self = this; if (!self.on() || !self.doc) return Promise.resolve();
    self.doc.updatedAt = new Date().toISOString(); self.keep();
    if (self.cloud()) return CLOUD.rpc('space_save', { sid: self.cfg.sid, doc: self.doc }).then(function (st) {
      var before = JSON.stringify(shStrip(self.doc)); self.doc = shMerge(self.doc, st); self.keep(); self.status = 'ok';
      if (JSON.stringify(shStrip(self.doc)) !== before && (VIEW === 'together' || VIEW === 'home')) rerender();
    }).catch(function (e) { self.status = 'bad'; self.msg = e.message || 'Offline'; });
    return self.post({ action: 'ssave', key: self.cfg.key, state: self.doc }).then(function (j) { if (!j.ok) throw new Error(j.error || 'Save failed'); self.status = 'ok'; })
      .catch(function (e) { self.status = 'bad'; self.msg = e.message || 'Offline'; });
  },
  /* pull first, merge, then push, so two phones editing at once both keep their changes */
  sync: function () { var self = this; clearTimeout(self.timer); self.timer = setTimeout(function () { if (self.cloud()) self.push(); else self.pull().then(function () { return self.push(); }); }, 900); }
};
function shStrip(d) { if (!d) return null; var c = JSON.parse(JSON.stringify(d)); delete c.updatedAt; return c; }
function shBlank() { return { v: 1, updatedAt: '', people: [], exp: [], bills: [], goals: [], contrib: [], settle: [], todo: [], shop: [], plans: [], stores: [] }; }
/* shared items come from another device: drop any whose id isn't plain letters, digits, _ or - (ids go into attributes) */
function shClean(d) { if (!d) return d; Object.keys(d).forEach(function (k) { if (Array.isArray(d[k])) d[k] = d[k].filter(function (x) { return x && typeof x === 'object' && typeof x.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(x.id); }); }); return d; }
function shMerge(a, b) { return shClean(shMerge0(a, b)); }
function shMerge0(a, b) {
  if (!a) return b ? JSON.parse(JSON.stringify(b)) : null; if (!b) return a;
  var out = shBlank(), keys = {};
  Object.keys(out).concat(Object.keys(a), Object.keys(b)).forEach(function (k) { if (Array.isArray(out[k]) || Array.isArray(a[k]) || Array.isArray(b[k])) keys[k] = 1; });
  Object.keys(keys).forEach(function (k) {
    var m = {}; (a[k] || []).concat(b[k] || []).forEach(function (x) { var o = m[x.id]; if (!o || (x.upd || '') > (o.upd || '')) m[x.id] = x; });
    out[k] = Object.keys(m).map(function (id) { return m[id]; });
  });
  out.exp.sort(function (x, y) { return x.date < y.date ? -1 : 1; });
  return out;
}
function shLive(k) { return SH.doc ? (SH.doc[k] || []).filter(function (x) { return !x.del; }) : []; }
function shPerson(id) { if (id === 'joint') return { id: 'joint', name: typeof jointName === 'function' ? jointName() : 'Shared card' }; return shLive('people').filter(function (p) { return p.id === id; })[0] || { id: id, name: '?' }; }
function shMe() { return shPerson(SH.cfg.me); }
function shThem() { return shLive('people').filter(function (p) { return p.id !== SH.cfg.me; })[0] || { id: '', name: 'Partner' }; }
function shTouch(list, item) { item.upd = new Date().toISOString(); var arr = SH.doc[list] = SH.doc[list] || []; var i = arr.map(function (x) { return x.id; }).indexOf(item.id); if (i >= 0) arr[i] = item; else arr.push(item); SH.keep(); SH.sync(); }
function payerShare(x) { if (x.payer === 'joint') return 1; /* paid from the shared card: nobody owes */ return x.split === 'pct' ? Math.max(0, Math.min(100, +x.pct || 0)) / 100 : x.split === 'other' ? 0 : x.split === 'solo' ? 1 : 0.5; }
/* positive: they owe me. negative: I owe them */
function shNet() {
  var me = SH.cfg.me, n = 0;
  shLive('exp').forEach(function (x) { var owed = (+x.amt || 0) * (1 - payerShare(x)); n += x.payer === me ? owed : -owed; });
  shLive('settle').forEach(function (x) { n += x.from === me ? +x.amt || 0 : -(+x.amt || 0); });
  return r2(n);
}
function shBillDue(b, from) { if (!b.day) return null; var f = parseD(from), d = ymd(clampDay(f.getFullYear(), f.getMonth(), +b.day)); return d < from ? ymd(clampDay(f.getFullYear(), f.getMonth() + 1, +b.day)) : d; }
function shBillLogged(b, ym) { return shLive('exp').some(function (x) { return x.bill === b.id && x.date.slice(0, 7) === ym; }); }
function splitLabel(x) { var p = esc(shPerson(x.payer).name); return x.split === 'other' ? 'All ' + (x.payer === SH.cfg.me ? esc(shThem().name) + '’s' : 'yours') : x.split === 'solo' ? 'Not split' : x.split === 'pct' ? p + ' ' + (+x.pct) + '% / ' + (100 - +x.pct) + '%' : '50/50'; }

/* ---------- page ---------- */
function togetherPage() {
  var h = topBar('Together', SH.on() && SH.doc ? shLive('people').map(function (p) { return p.name; }).join(' & ') : 'A shared space for two', 'home');
  if (!SH.on() || !SH.doc || !shLive('people').length) return h + togetherSetup();
  var me = shMe(), them = shThem(), net = shNet(), td = today();
  var nShop = shLive('shop').filter(function (x) { return !x.got; }).length, nTodo = shLive('todo').filter(function (x) { return !x.done; }).length;
  var nPlan = shLive('plans').filter(function (x) { return x.date >= td && x.date <= addDays(td, 7); }).length;
  h += '<div class="seg shtabs" role="tablist">' + [['money', 'Money', 0], ['plans', 'Calendar', nPlan], ['shop', 'Shopping', nShop], ['todo', 'To-do', nTodo]].map(function (t) { return '<button role="tab" aria-selected="' + (SHV === t[0]) + '" class="' + (SHV === t[0] ? 'on' : '') + '" data-act="shTab" data-a="' + t[0] + '">' + t[1] + (t[2] ? '<i class="cnt">' + t[2] + '</i>' : '') + '</button>'; }).join('') + '</div>';
  if (SHV === 'plans') return h + plansPage();
  if (SHV === 'shop') return h + shopPage();
  if (SHV === 'todo') return h + todoPage();
  h += '<div class="glass hero tp-rise"><span class="label">' + (Math.abs(net) < 0.5 ? 'All square' : net > 0 ? esc(them.name) + ' owes you' : 'You owe ' + esc(them.name)) + '</span><div class="big" data-count="' + Math.abs(net) + '">' + money(Math.abs(net)) + '</div>' +
    '<div class="flex mt"><button class="tp-btn tp-sm" data-act="shExp">+ Shared expense</button>' + (Math.abs(net) >= 0.5 ? '<button class="tp-btn tp-ghost tp-sm" data-act="shSettle">Record a payback</button>' : '') + '</div>' +
    (SH.status === 'bad' ? '<div class="tp-err">Couldn’t sync: ' + esc(SH.msg) + '. Changes are saved here and will send later.</div>' : '') + '</div>';
  /* this month */
  var ym = td.slice(0, 7), mx = shLive('exp').filter(function (x) { return x.date.slice(0, 7) === ym && x.split !== 'solo'; }), tot = sumAmt(mx);
  if (mx.length) { var paid = {}; mx.forEach(function (x) { paid[x.payer] = (paid[x.payer] || 0) + (+x.amt || 0); });
    h += '<div class="glass pad"><div class="flex" style="justify-content:space-between"><b>' + MONTHS[parseD(td).getMonth()] + ' shared spending</b><b class="disp">' + money(tot) + '</b></div><div class="split" style="margin-top:10px">' + [me, them].filter(function (p) { return paid[p.id]; }).map(function (p, i) { return '<i style="flex:' + paid[p.id] + ';background:' + (i ? 'var(--c2)' : 'var(--c1)') + '"></i>'; }).join('') + '</div><div class="legend4">' + [me, them].map(function (p, i) { return '<span><i style="background:' + (i ? 'var(--c2)' : 'var(--c1)') + '"></i>' + esc(p.name) + ' paid<b>' + money(paid[p.id] || 0) + '</b></span>'; }).join('') + (paid.joint ? '<span><i style="background:var(--tp-ink3)"></i>' + esc(shPerson('joint').name) + '<b>' + money(paid.joint) + '</b></span>' : '') + '</div></div>'; }
  /* bills */
  var bills = shLive('bills').slice().sort(function (a, b) { return (shBillDue(a, td) || '9') < (shBillDue(b, td) || '9') ? -1 : 1; });
  h += '<div class="tp-sect"><span>Shared bills</span><span class="sp"></span><button data-act="shBill">+ Add</button></div><div class="glass">' + (bills.length ? bills.map(function (b) {
    var due = shBillDue(b, td), cur = shBillLogged(b, ym), prevDue = ymd(clampDay(parseD(td).getFullYear(), parseD(td).getMonth(), +b.day)), lateUnlogged = prevDue <= td && !cur;
    return '<div class="tp-row static">' + dateBox(lateUnlogged ? prevDue : due) + '<span class="tp-t"><b>' + esc(b.name) + '</b><span>' + money(+b.amt) + ' · ' + esc(shPerson(b.payer).name) + ' usually pays · ' + splitLabel(b) + '</span></span>' + (cur ? '<span class="tp-pill tp-ok">Logged</span>' : '<button class="chip" data-act="shBillLog" data-id="' + b.id + '">Log it</button>') + '<button class="ibtn sm" data-act="shBill" data-id="' + b.id + '" aria-label="Edit ' + esc(b.name) + '">' + TP.svg('pencil') + '</button></div>';
  }).join('') : '<div class="empty">Rent, utilities, streaming, groceries you split. Add each once; log it when it’s paid.</div>') + '</div>';
  /* goals */
  var gs = shLive('goals');
  h += '<div class="tp-sect"><span>Shared goals</span><span class="sp"></span><button data-act="shGoal">+ Add</button></div>';
  h += gs.length ? gs.map(function (g) {
    var cs = shLive('contrib').filter(function (c) { return c.goal === g.id; }), by = {}; cs.forEach(function (c) { by[c.who] = (by[c.who] || 0) + (+c.amt || 0); }); var have = sumAmt(cs), pct = g.target ? Math.min(100, have / g.target * 100) : 0;
    return '<div class="glass pad"><div class="flex" style="flex-wrap:nowrap"><span class="grow"><b style="font-size:16px">' + esc(g.name) + '</b><span class="bigsum" style="display:block">' + money(have) + ' <span class="small muted">of ' + money(+g.target || 0) + '</span></span></span>' + ring(pct) + '</div>' +
      '<div class="split" style="margin:8px 0 4px">' + [me, them].filter(function (p) { return by[p.id]; }).map(function (p, i) { return '<i style="flex:' + by[p.id] + ';background:' + (p.id === me.id ? 'var(--c1)' : 'var(--c2)') + '"></i>'; }).join('') + (g.target > have ? '<i style="flex:' + (g.target - have) + ';background:var(--tp-line2)"></i>' : '') + '</div>' +
      '<div class="legend4">' + [me, them].map(function (p) { return '<span><i style="background:' + (p.id === me.id ? 'var(--c1)' : 'var(--c2)') + '"></i>' + esc(p.name) + '<b>' + money(by[p.id] || 0) + '</b></span>'; }).join('') + '</div>' +
      (g.due && have < g.target ? '<p class="small muted mb0">' + money((g.target - have) / Math.max(1, monthsUntil(g.due))) + ' a month between you makes ' + MON[parseD(g.due).getMonth()] + ' ' + parseD(g.due).getFullYear() + ' (' + money((g.target - have) / Math.max(1, monthsUntil(g.due)) / 2) + ' each).</p>' : '') +
      '<div class="flex mt"><button class="tp-btn tp-sm" data-act="shContrib" data-id="' + g.id + '">Add money</button><button class="tp-btn tp-ghost tp-sm" data-act="shGoal" data-id="' + g.id + '">Edit</button>' + tripBtn(g, 'tog') + noteBtn('goals', g.id, g.name, 1) + '</div>' + tripLine(g) + '</div>';
  }).join('') : '<div class="glass"><div class="empty">A trip, furniture, a move. Each of you adds money and you both see the progress.</div></div>';
  /* history */
  var hist = shLive('exp').map(function (x) { return { t: 'e', x: x, d: x.date }; }).concat(shLive('settle').map(function (x) { return { t: 's', x: x, d: x.date }; }), shLive('contrib').map(function (x) { return { t: 'c', x: x, d: x.date }; })).sort(function (a, b) { return a.d < b.d ? 1 : -1; }).slice(0, 40);
  h += '<div class="tp-sect"><span>Recent</span></div><div class="glass">' + (hist.length ? hist.map(function (r) {
    var x = r.x;
    if (r.t === 's') return '<button class="tp-row" data-act="shSettle" data-id="' + x.id + '">' + dateBox(x.date) + '<span class="tp-t"><b>' + esc(shPerson(x.from).name) + ' paid back ' + esc(shPerson(x.to).name) + '</b><span>' + esc(x.note || 'Payback') + '</span></span><span class="amt">' + money(+x.amt, 1) + '</span></button>';
    if (r.t === 'c') { var g = shLive('goals').filter(function (gg) { return gg.id === x.goal; })[0]; return '<button class="tp-row" data-act="shContrib" data-cid="' + x.id + '" data-id="' + x.goal + '">' + dateBox(x.date) + '<span class="tp-t"><b>' + esc(shPerson(x.who).name) + ' added to ' + esc(g ? g.name : 'a goal') + '</b><span>Shared goal</span></span><span class="amt up">+' + money(+x.amt, 1) + '</span></button>'; }
    var other = r2((+x.amt || 0) * (1 - payerShare(x)));
    return '<button class="tp-row" data-act="shExp" data-id="' + x.id + '">' + dateBox(x.date) + '<span class="tp-t"><b>' + esc(x.note || x.cat || 'Shared expense') + '</b><span>' + (x.payer === 'joint' ? 'Paid from ' + esc(shPerson('joint').name) + ' · shared, nobody owes' : esc(shPerson(x.payer).name) + ' paid · ' + splitLabel(x)) + (other ? ' · ' + (x.payer === SH.cfg.me ? esc(shThem().name) + ' owes ' : 'you owe ') + money(other, 1) : '') + '</span></span><span class="amt">' + money(+x.amt, 1) + '</span></button>';
  }).join('') : '<div class="empty">Shared expenses and paybacks show up here for both of you.</div>') + '</div>';
  /* invite / settings */
  if (!SH.cloud() && CLOUD.on()) h += '<div class="glass pad"><b>Move Together to your account</b><p class="small muted">Right now this space lives in your Google Sheet. Moving it keeps everything here and gives you an invite code for ' + esc(them.name) + ' to join with her own account.</p><div id="sh_err"></div><button class="tp-btn tp-sm" data-act="shMove">Move it</button></div>';
  var code = SH.cloud() && SH.cfg.invite ? SH.cfg.invite : '';
  h += '<div class="tp-sect"><span>Space settings</span></div><div class="glass pad">' +
    (code ? '<p class="small" style="margin-top:0">' + esc(them.name) + ' hasn’t joined yet. In Tally she signs in, opens Together, and types this code:</p><div class="invcode">' + esc(code.slice(0, 4) + ' ' + code.slice(4)) + '</div>' : '') +
    '<div class="flex">' + (SH.cfg.owner && (!SH.cloud() || code) ? '<button class="tp-btn tp-sm" data-act="shInvite">Copy invite ' + (code ? 'link' : 'link for ' + esc(them.name)) + '</button>' : '') + '<button class="tp-btn tp-ghost tp-sm" data-act="shNames">Names</button><button class="tp-btn tp-ghost tp-sm" data-act="shLeave">' + (SH.cloud() ? 'Leave this space' : 'Disconnect this device') + '</button></div><p class="small muted mb0">Only what you add here is shared. Your own accounts, cards, and spending stay private.</p></div>';
  return h;
}
function togetherSetup() {
  var h = '<div class="glass hero tp-rise"><span class="label">Together</span><div class="disp" style="font-size:24px;font-weight:700;line-height:1.25;margin:6px 0 8px">One place for what you two share.</div><div class="heroSub">Shared bills, who paid, paybacks, and shared goals. Neither of you sees the other’s accounts.</div></div>';
  if (CLOUD.on()) return h + '<div class="glass pad"><b>Got an invite code?</b><p class="small muted">The one your partner sent you, 8 letters and numbers.</p>' + textField('sh_code', 'Invite code', SH.pending || '', 'ABCD 2345') + '<div id="sh_jerr"></div><button class="tp-btn tp-block mt" data-act="shJoin">Join</button></div>' +
    '<div class="glass pad"><b>Or start a shared space</b><p class="small muted">You get an invite code to send your partner. They join with their own account.</p>' + textField('sh_me', 'Your name', S.profile.name || '', '') + textField('sh_them', 'Their name', '', 'e.g. Fernanda') + '<div id="sh_err"></div><button class="tp-btn tp-block mt" data-act="shStart">Start it</button></div>';
  if (!Sync.on()) return h + '<div class="glass pad"><b>Sign in first</b><p class="small muted mb0">Together needs an account so the two of you can see the same space. Settings › Your account. It takes a minute and there’s no password.</p><button class="tp-btn tp-sm mt" data-act="go" data-a="settings">Go to Settings</button></div>';
  return h + '<div class="glass pad"><b>Start a shared space</b><p class="small muted">It lives in a separate, hidden tab of your Sheet with its own key. The invite link only opens that tab.</p>' + textField('sh_me', 'Your name', S.profile.name || '', '') + textField('sh_them', 'Their name', '', 'e.g. Fernanda') + '<div id="sh_err"></div><button class="tp-btn tp-block mt" data-act="shStart">Start it</button><p class="small muted mb0">Needs the latest Sheet script (it adds the shared tab and key).</p></div>';
}
PAGES.together = togetherPage;

/* ---------- Together lists: shopping and to-dos, shared live between you two ---------- */
var SHV = 'money';
function whoName(id) { return id === SH.cfg.me ? 'You' : shPerson(id).name; }
/* timestamps are saved in UTC; compare them by your own local day */
function localDay(iso) { if (!iso) return ''; if (!/T.*(Z|[+-]\d\d:?\d\d)$/.test(iso)) return iso.slice(0, 10); var d = new Date(iso); return isNaN(d) ? iso.slice(0, 10) : ymd(d); }
function agoTxt(iso) { if (!iso) return ''; var d = localDay(iso), td = today(), n = daysBetween(d, td); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 7 ? DOW[parseD(d).getDay()] : shortDate(d); }
/* shared calendar: dates you both add (dinners, trips, appointments), by day */
function timeTxt(t) { if (!t || !/^\d{1,2}:\d\d$/.test(String(t))) return ''; var p = t.split(':'), hh = +p[0], mm = p[1] || '00'; return (hh % 12 || 12) + (mm !== '00' ? ':' + mm : '') + (hh < 12 ? 'am' : 'pm'); }
function shAgenda(from, to) {
  var out = [];
  shLive('plans').forEach(function (x) { if (x.date >= from && x.date <= to) out.push({ k: 'plan', d: x.date, t: x.time || '', x: x }); });
  return out.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : (a.t || '99') < (b.t || '99') ? -1 : 1; });
}
function plansPage() {
  var td = today(), list = shAgenda(td, addDays(td, 90)), h = '<button class="tp-btn tp-block tp-rise" data-act="planEdit">+ Add to the calendar</button>';
  if (!list.length) h += '<div class="glass mt"><div class="empty">Dinners, trips, appointments, visits: anything you both want to remember. Add one and it shows up on both your phones.</div></div>';
  var byD = {}; list.forEach(function (e) { (byD[e.d] = byD[e.d] || []).push(e); });
  Object.keys(byD).forEach(function (d) {
    var n = daysBetween(td, d), head = n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : dowDate(d);
    h += '<div class="tp-sect"><span>' + esc(head) + '</span>' + (n > 1 && n < 7 ? '<span class="sp"></span><span class="small muted">in ' + n + ' days</span>' : '') + '</div><div class="glass">' + byD[d].map(function (e) {
      var x = e.x;
      if (e.k === 'plan') return '<button class="tp-row" data-act="planEdit" data-id="' + x.id + '"><span class="tp-tile cd-plan">' + TP.svg('calendar') + '</span><span class="tp-t"><b>' + esc(x.title) + '</b><span>' + esc([timeTxt(x.time), x.who ? (x.who === SH.cfg.me ? 'You' : shPerson(x.who).name) : 'Both of you', x.note || ''].filter(Boolean).join(' · ')) + '</span></span></button>';
      if (e.k === 'todo') return '<button class="tp-row" data-act="todoEdit" data-id="' + x.id + '"><span class="tp-tile">' + TP.svg('check') + '</span><span class="tp-t"><b>' + esc(x.text) + '</b><span>To-do · ' + esc(x.who ? (x.who === SH.cfg.me ? 'You' : shPerson(x.who).name) : 'Either of you') + '</span></span></button>';
      return '<div class="tp-row static"><span class="tp-tile">' + TP.svg('receipt') + '</span><span class="tp-t"><b>' + esc(x.name) + '</b><span>Shared bill · ' + money(+x.amt) + ' · ' + esc(shPerson(x.payer).name) + ' usually pays</span></span></div>';
    }).join('') + '</div>';
  });
  var past = shLive('plans').filter(function (x) { return x.date < td; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 10);
  if (past.length) h += '<details class="glass pad donebox"><summary>Past · ' + past.length + '</summary>' + past.map(function (x) { return '<button class="tp-row" data-act="planEdit" data-id="' + x.id + '" style="padding-left:0;padding-right:0">' + dateBox(x.date) + '<span class="tp-t"><b>' + esc(x.title) + '</b><span>' + esc(timeTxt(x.time) || shortDate(x.date)) + '</span></span></button>'; }).join('') + '</details>';
  return h + '<p class="small muted">These also show on your own calendar (the calendar button on Tally’s Home).</p>';
}
ACT.planEdit = function (d) {
  var x = d.id ? shLive('plans').filter(function (p) { return p.id === d.id; })[0] : { date: (d && d.date) || today(), who: '' }, me = shMe(), th = shThem(); if (!x) return;
  sheet(sxHead(d.id ? 'Edit' : 'Add to the calendar') + textField('pl_title', 'What', x.title || '', 'e.g. Dinner with Sam, flight to Lisbon') + '<div class="fgrid">' + textField('pl_date', 'Date', x.date || today(), '', 'date') + textField('pl_time', 'Time (optional)', x.time || '', '', 'time') + '</div>' +
    '<label class="tp-label">Who</label>' + seg('pl_who', [['', 'Both'], [me.id, me.name], [th.id, th.name]], x.who || '') + '<label class="tp-label">Repeats</label><div class="kindseg">' + seg('pl_rep', [['', 'Never'], ['w', 'Weekly'], ['2w', 'Every 2 weeks'], ['m', 'Monthly'], ['y', 'Yearly']], x.rep || '') + '</div>' + textField('pl_note', 'Note', x.note || '', 'Where, what to bring, confirmation #') + '<label class="tp-opt" for="pl_remind"><input type="checkbox" id="pl_remind"' + (x.remind ? ' checked' : '') + '><span><b>Remind us</b><span>A notification that morning and the evening before.</span></span></label><div id="pl_err"></div>' +
    '<div class="acts">' + (d.id ? '<button class="tp-btn tp-danger" data-act="shDel" data-list="plans" data-id="' + x.id + '" data-label="Delete">Delete</button>' : '') + '<button class="tp-btn" data-act="planSave"' + (d.id ? ' data-id="' + x.id + '"' : '') + '>Save</button></div>');
};
ACT.planSave = function (d) {
  var t = val('pl_title').trim(), dt = val('pl_date'); if (!t || !dt) { document.getElementById('pl_err').innerHTML = '<div class="tp-err">Add what and when.</div>'; return; }
  var x = d.id ? shLive('plans').filter(function (p) { return p.id === d.id; })[0] : { id: 'p' + uid(), by: SH.cfg.me, addedAt: new Date().toISOString() };
  x.title = t; x.date = dt; x.time = val('pl_time'); x.who = val('pl_who') || ''; x.rep = val('pl_rep') || ''; x.note = val('pl_note').trim(); x.remind = checked('pl_remind'); shTouch('plans', x); closeSheet(); rerender();
};
/* ---------- shopping by store: each store walks its sections in its own order ---------- */
var SECS = ['Produce', 'Bakery', 'Deli', 'Meat & seafood', 'Dairy & eggs', 'Frozen', 'Pantry', 'Snacks', 'Drinks', 'Household', 'Personal care', 'Pets', 'Other'];
var SEC_WORDS = [
  ['Produce', /apple|banana|berr|grape|lemon|lime|orange|avocado|tomato|potato|onion|garlic|lettuce|spinach|kale|salad|pepper|carrot|celery|cucumber|broccoli|cilantro|basil|parsley|herb|mushroom|zucchini|squash|corn|fruit|veg|ginger|jalape|scallion|peach|pear|melon|mango|pineapple/],
  ['Bakery', /bread|bagel|bun|roll|tortilla|muffin|croissant|sourdough|pita|cake|donut|baguette/],
  ['Deli', /deli|turkey slic|ham|salami|prosciutto|hummus|rotisserie|sliced cheese/],
  ['Meat & seafood', /chicken|beef|steak|pork|bacon|sausage|ground|salmon|shrimp|fish|tuna steak|lamb|turkey|meat/],
  ['Dairy & eggs', /milk|egg|cheese|yogurt|butter|cream|sour cream|half and half|creamer|cottage|oat milk|almond milk/],
  ['Frozen', /frozen|ice cream|pizza|ice\b|popsicle|waffle/],
  ['Snacks', /chip|cracker|cookie|pretzel|popcorn|nuts|almond|bar\b|bars\b|candy|chocolate|snack|jerky/],
  ['Drinks', /water|seltzer|soda|juice|coffee|tea|beer|wine|kombucha|sparkling|gatorade|drink|la croix/],
  ['Household', /paper towel|toilet|tissue|detergent|soap|dish|trash|bag|foil|wrap|sponge|clean|bleach|napkin|battery|light bulb/],
  ['Personal care', /shampoo|conditioner|toothpaste|toothbrush|floss|deodorant|razor|lotion|sunscreen|vitamin|medicine|advil|tylenol|band.?aid|tampon|pad\b/],
  ['Pets', /dog|cat|litter|pet|treats|kibble/],
  ['Pantry', /rice|pasta|bean|flour|sugar|oil|vinegar|sauce|spice|salt|cereal|oat|peanut butter|jam|honey|soup|broth|can|canned|syrup|ketchup|mustard|mayo|salsa|granola|noodle/]
];
function guessSec(name) { var n = String(name || '').toLowerCase(); for (var i = 0; i < SEC_WORDS.length; i++) if (SEC_WORDS[i][1].test(n)) return SEC_WORDS[i][0]; return 'Other'; }
/* typical walk-throughs; reorder any of them to match your store */
var STORE_DEFAULTS = [
  { id: 'shaws', name: 'Shaw’s', order: ['Produce', 'Bakery', 'Deli', 'Meat & seafood', 'Pantry', 'Snacks', 'Drinks', 'Household', 'Personal care', 'Pets', 'Dairy & eggs', 'Frozen', 'Other'] },
  { id: 'costco', name: 'Costco', order: ['Household', 'Personal care', 'Pets', 'Snacks', 'Drinks', 'Pantry', 'Bakery', 'Produce', 'Meat & seafood', 'Deli', 'Dairy & eggs', 'Frozen', 'Other'] }
];
var SHOP = { store: '' };
function shStores() { var l = shLive('stores'); return l.length ? l.slice().sort(function (a, b) { return (a.pos || 0) - (b.pos || 0); }) : STORE_DEFAULTS; }
function shStore(id) { return shStores().filter(function (x) { return x.id === id; })[0] || null; }
function ensureStores() { if (!shLive('stores').length) STORE_DEFAULTS.forEach(function (st, i) { shTouch('stores', { id: st.id, name: st.name, order: st.order.slice(), pos: i }); }); }
function secOf(x) { return x.sec || guessSec(x.name); }
function shopRow(x, showStore) {
  var st = x.store ? shStore(x.store) : null;
  return '<div class="tp-row static chkrow"><button class="chk" data-act="shopGot" data-id="' + x.id + '" aria-label="Got ' + esc(x.name) + '"></button><button class="tp-t chkt" data-act="shopEdit" data-id="' + x.id + '"><b>' + esc(x.name) + (x.qty ? ' <em>× ' + esc(x.qty) + '</em>' : '') + '</b><span>' + esc([showStore ? (st ? st.name : 'Any store') : '', whoName(x.by) + ' added ' + agoTxt(x.addedAt), x.note || ''].filter(Boolean).join(' · ')) + '</span></button>' + noteBtn('shop', x.id, x.name) + '</div>';
}
/* items for the picked store (plus ones for any store), grouped by section in that store's order */
function shopGroups(need) {
  var st = SHOP.store ? shStore(SHOP.store) : null, order = st ? st.order : SECS;
  var list = st ? need.filter(function (x) { return !x.store || x.store === st.id; }) : need, groups = {};
  list.forEach(function (x) { var k = secOf(x); (groups[k] = groups[k] || []).push(x); });
  var keys = order.filter(function (k) { return groups[k]; }).concat(Object.keys(groups).filter(function (k) { return order.indexOf(k) < 0; }));
  return { st: st, n: list.length, html: keys.map(function (k) { return '<div class="secname">' + esc(k) + '</div>' + groups[k].map(function (x) { return shopRow(x, !st); }).join(''); }).join('') };
}
/* you buy this on a rhythm, and it's been about that long */
function shopDue(x) { var h = x.hist || []; if (h.length < 3) return false; var g = 0; for (var i = 1; i < h.length; i++) g += daysBetween(h[i - 1], h[i]); g /= (h.length - 1); return g >= 2 && daysBetween(h[h.length - 1], today()) >= g * 0.9; }
function shopPage() {
  var items = shLive('shop'), need = items.filter(function (x) { return !x.got; }).sort(function (a, b) { return (a.addedAt || '') < (b.addedAt || '') ? -1 : 1; }), td = today();
  var gotToday = items.filter(function (x) { return x.got && localDay(x.gotAt) === td; });
  var usual = items.filter(function (x) { return x.got && localDay(x.gotAt) !== td; }).sort(function (a, b) { return (shopDue(b) ? 1 : 0) - (shopDue(a) ? 1 : 0) || (b.n || 0) - (a.n || 0) || ((b.gotAt || '') > (a.gotAt || '') ? 1 : -1); }).slice(0, 16);
  var h = '<div class="glass pad tp-rise"><div class="addline"><input class="tp-input" id="sh_new" placeholder="Add to the list" autocomplete="off" enterkeyhint="done" aria-label="Add to the shopping list"><button class="tp-btn" data-act="shopAdd">Add</button></div><p class="small muted mb0">Add a few at once with commas: milk, eggs, coffee</p></div>';
  var stores = shStores(), G = shopGroups(need);
  h = '<div class="chips scrollx shopstores">' + [['', 'All stores', need.length]].concat(stores.map(function (st) { return [st.id, st.name, need.filter(function (x) { return !x.store || x.store === st.id; }).length]; })).map(function (o) { return '<button class="chip' + (SHOP.store === o[0] ? ' on' : '') + '" data-act="shopStore" data-a="' + esc(o[0]) + '">' + esc(o[1]) + (o[2] ? ' <em>' + o[2] + '</em>' : '') + '</button>'; }).join('') + '<button class="chip" data-act="storesEdit">Edit stores</button></div>' + h.replace('placeholder="Add to the list"', 'placeholder="' + (G.st ? 'Add for ' + esc(G.st.name) : 'Add to the list') + '"');
  h += '<div class="tp-sect"><span>' + (G.st ? 'At ' + esc(G.st.name) : 'Need') + (G.n ? ' · ' + G.n : '') + '</span><span class="sp"></span><span class="small muted">' + (G.st ? 'in aisle order' : 'by section') + '</span></div><div class="glass">' + (G.n ? G.html : '<div class="empty">' + (G.st ? 'Nothing for ' + esc(G.st.name) + '.' : 'Nothing on the list. Add something, or tap a usual below when you run out.') + '</div>') + '</div>' +
    (G.st && need.length > G.n ? '<p class="small muted">' + (need.length - G.n) + ' more for other stores.</p>' : '');
  if (gotToday.length) h += '<div class="tp-sect"><span>Got today · ' + gotToday.length + '</span></div><div class="glass">' + gotToday.map(function (x) { return '<div class="tp-row static chkrow done"><button class="chk on" data-act="shopGot" data-id="' + x.id + '" aria-label="Put ' + esc(x.name) + ' back on the list">' + TP.svg('check') + '</button><span class="tp-t"><b>' + esc(x.name) + '</b><span>' + esc(whoName(x.gotBy) + ' got it') + '</span></span></div>'; }).join('') +
    '<button class="tp-row" data-act="shopLog"><span class="tp-tile">' + TP.svg('receipt') + '</span><span class="tp-t"><b>Log the receipt as a shared expense</b><span>Then the split and who owes whom stay right</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button></div>';
  if (usual.length) h += '<div class="tp-sect"><span>Out of something?</span><span class="sp"></span><span class="small muted">tap to add back</span></div><div class="chips usual">' + usual.map(function (x) { return '<button class="chip' + (shopDue(x) ? ' duechip' : '') + '" data-act="shopAgain" data-id="' + x.id + '">+ ' + esc(x.name) + (shopDue(x) ? ' <em>probably out</em>' : '') + '</button>'; }).join('') + '</div>';
  return h + '<p class="small muted">Both of you see changes within a few seconds while this screen is open.</p>';
}
function todoPage() {
  var items = shLive('todo'), open = items.filter(function (x) { return !x.done; }).sort(function (a, b) { return (a.due || '9') < (b.due || '9') ? -1 : (a.due || '9') > (b.due || '9') ? 1 : (a.addedAt || '') < (b.addedAt || '') ? -1 : 1; }), td = today();
  var done = items.filter(function (x) { return x.done; }).sort(function (a, b) { return (b.doneAt || '') > (a.doneAt || '') ? 1 : -1; }).slice(0, 12);
  var h = '<div class="glass pad tp-rise"><div class="addline"><input class="tp-input" id="td_new" placeholder="Add a to-do or a plan" autocomplete="off" enterkeyhint="done" aria-label="Add a to-do"><button class="tp-btn" data-act="todoAdd">Add</button></div><p class="small muted mb0">Tap one to set who’s on it and a date.</p></div>';
  var row = function (x) {
    var late = x.due && x.due < td && !x.done, sub = [x.who ? (x.who === SH.cfg.me ? 'You' : shPerson(x.who).name) : 'Either of you'].concat(x.due ? [(late ? 'was due ' : 'by ') + shortDate(x.due)] : [], x.daily ? ['reminds every morning'] : [], x.note ? [x.note] : []).join(' · ');
    return '<div class="tp-row static chkrow' + (x.done ? ' done' : '') + '"><button class="chk' + (x.done ? ' on' : '') + '" data-act="todoDone" data-id="' + x.id + '" aria-label="' + (x.done ? 'Not done: ' : 'Done: ') + esc(x.text) + '">' + (x.done ? TP.svg('check') : '') + '</button><button class="tp-t chkt" data-act="todoEdit" data-id="' + x.id + '"><b>' + esc(x.text) + '</b><span' + (late ? ' class="late"' : '') + '>' + esc(x.done ? whoName(x.doneBy) + ' did it ' + agoTxt(x.doneAt) : sub) + '</span></button>' + noteBtn('todo', x.id, x.text) + '</div>';
  };
  h += '<div class="tp-sect"><span>To do' + (open.length ? ' · ' + open.length : '') + '</span></div><div class="glass">' + (open.length ? open.map(row).join('') : '<div class="empty">Chores, errands, plans, things to book. Either of you can add and check off.</div>') + '</div>';
  if (done.length) h += '<details class="glass pad donebox"><summary>Done · ' + done.length + '</summary>' + done.map(row).join('') + '</details>';
  return h;
}
function shAddMany(list, raw, make) {
  var names = String(raw || '').split(/[,\n]/).map(function (x) { return x.trim(); }).filter(Boolean); if (!names.length) return 0;
  names.forEach(function (n) { shTouch(list, make(n)); }); return names.length;
}
ACT.shTab = function (d) { SHV = d.a; render(); if (SH.on()) SH.pull(); };
ACT.shopAdd = function () {
  var el = document.getElementById('sh_new'), now = new Date().toISOString();
  var n = shAddMany('shop', el && el.value, function (name) {
    var old = shLive('shop').filter(function (x) { return x.name.toLowerCase() === name.toLowerCase(); })[0];
    if (old) { old.got = false; old.addedAt = now; old.by = SH.cfg.me; if (SHOP.store) old.store = SHOP.store; return old; }
    var m = /^(\d+)\s*x?\s+(.+)$/i.exec(name), nm = m ? m[2] : name; return { id: 'i' + uid(), name: nm, qty: m ? m[1] : '', got: false, n: 0, by: SH.cfg.me, addedAt: now, store: SHOP.store || '', sec: guessSec(nm) };
  });
  if (n) { rerender(); var e2 = document.getElementById('sh_new'); if (e2) e2.focus(); }
};
ACT.shopGot = function (d) { var x = shLive('shop').filter(function (i) { return i.id === d.id; })[0]; if (!x) return; if (x.got) { x.got = false; x.n = Math.max(0, (x.n || 1) - 1); } else { x.got = true; x.gotAt = new Date().toISOString(); x.gotBy = SH.cfg.me; x.n = (x.n || 0) + 1; x.hist = (x.hist || []).concat([today()]).slice(-6); } shTouch('shop', x); rerender(); };
ACT.shopAgain = function (d) { var x = shLive('shop').filter(function (i) { return i.id === d.id; })[0]; if (!x) return; x.got = false; x.addedAt = new Date().toISOString(); x.by = SH.cfg.me; shTouch('shop', x); rerender(); toast(x.name + ' is back on the list'); };
ACT.shopEdit = function (d) { var x = shLive('shop').filter(function (i) { return i.id === d.id; })[0]; if (!x) return; sheet(sxHead('Edit item') + '<div class="fgrid">' + textField('se_name', 'Item', x.name) + textField('se_qty', 'How many', x.qty || '', 'e.g. 2') + '</div>' + textField('se_note', 'Note', x.note || '', 'Brand, size') +
    '<label class="tp-label">Store</label>' + seg('se_store', [['', 'Any']].concat(shStores().map(function (st) { return [st.id, st.name]; })), x.store || '') +
    '<div><label class="tp-label" for="se_sec">Section</label><select class="tp-input" id="se_sec">' + SECS.map(function (k) { return '<option' + (secOf(x) === k ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select></div><div class="acts"><button class="tp-btn tp-danger" data-act="shDel" data-list="shop" data-id="' + x.id + '" data-label="Delete">Delete</button><button class="tp-btn" data-act="shopSave" data-id="' + x.id + '">Save</button></div>'); };
ACT.shopSave = function (d) { var x = shLive('shop').filter(function (i) { return i.id === d.id; })[0]; if (!x) return; x.name = val('se_name').trim() || x.name; x.qty = val('se_qty').trim(); x.note = val('se_note').trim(); x.store = val('se_store') || ''; x.sec = val('se_sec') || secOf(x); shTouch('shop', x); closeSheet(); rerender(); };
ACT.shopStore = function (d) { SHOP.store = d.a; rerender(); };
/* stores: rename, add, and put sections in the order you walk them */
var SED = null;
function storesSheet() {
  var l = SED;
  sheet(sxHead('Stores') + '<p class="small muted">Put sections in the order you walk the store. Items then show up in that order when you pick the store.</p>' +
    l.map(function (st, i) { return '<details class="glass pad storebox"' + (st.open ? ' open' : '') + '><summary><b>' + esc(st.name) + '</b></summary>' + textField('sn_' + i, 'Name', st.name) +
      '<div class="secorder">' + st.order.map(function (k, j) { return '<div class="secline"><span>' + (j + 1) + '. ' + esc(k) + '</span><button class="ibtn sm" data-act="secMove" data-i="' + i + '" data-j="' + j + '" data-d="-1" aria-label="Move ' + esc(k) + ' up"' + (j ? '' : ' disabled') + '>↑</button><button class="ibtn sm" data-act="secMove" data-i="' + i + '" data-j="' + j + '" data-d="1" aria-label="Move ' + esc(k) + ' down"' + (j < st.order.length - 1 ? '' : ' disabled') + '>↓</button></div>'; }).join('') + '</div>' +
      (l.length > 1 ? '<button class="tp-btn tp-ghost tp-sm mt" data-act="storeDel" data-i="' + i + '">Remove ' + esc(st.name) + '</button>' : '') + '</details>'; }).join('') +
    '<button class="tp-btn tp-ghost tp-block mt" data-act="storeAdd">+ Add a store</button><div class="acts"><button class="tp-btn" data-act="storesSave">Save</button></div>');
}
function sedKeep() { SED.forEach(function (st, i) { var e = document.getElementById('sn_' + i); if (e) st.name = e.value.trim() || st.name; var dt = document.querySelectorAll('.storebox')[i]; if (dt) st.open = dt.open; }); }
ACT.storesEdit = function () { SED = shStores().map(function (st) { return { id: st.id, name: st.name, order: st.order.slice(), pos: st.pos, open: SHOP.store === st.id }; }); storesSheet(); };
ACT.secMove = function (d) { sedKeep(); var st = SED[+d.i], j = +d.j, k = j + +d.d; if (k < 0 || k >= st.order.length) return; var t = st.order[j]; st.order[j] = st.order[k]; st.order[k] = t; st.open = true; storesSheet(); };
ACT.storeAdd = function () { sedKeep(); SED.push({ id: 'st' + uid(), name: 'New store', order: SECS.slice(), open: true }); storesSheet(); };
ACT.storeDel = function (d) { sedKeep(); var st = SED.splice(+d.i, 1)[0]; st.del = true; SED.removed = (SED.removed || []).concat([st]); storesSheet(); };
ACT.storesSave = function () {
  sedKeep(); ensureStores();
  SED.forEach(function (st, i) { shTouch('stores', { id: st.id, name: st.name, order: st.order, pos: i }); });
  (SED.removed || []).forEach(function (st) { shTouch('stores', { id: st.id, name: st.name, order: st.order, pos: 99, del: true }); if (SHOP.store === st.id) SHOP.store = ''; });
  SED = null; closeSheet(); rerender(); toast('Stores saved for both of you');
};
ACT.shopLog = function () { var g = shLive('shop').filter(function (x) { return x.got && localDay(x.gotAt) === today() && x.gotBy === SH.cfg.me; }); SHX = { payer: SH.cfg.me, split: 'half', date: today(), cat: 'Groceries', note: 'Groceries' + (g.length ? ' (' + g.slice(0, 4).map(function (x) { return x.name; }).join(', ') + (g.length > 4 ? '…' : '') + ')' : ''), src: ((S.profile.last || {}).src) || ((srcList()[0] || {}).id) }; shExpSheet(); };
ACT.todoAdd = function () {
  var el = document.getElementById('td_new'), now = new Date().toISOString();
  var n = shAddMany('todo', el && el.value, function (t) { return { id: 'd' + uid(), text: t, who: '', due: '', done: false, by: SH.cfg.me, addedAt: now }; });
  if (n) { rerender(); var e2 = document.getElementById('td_new'); if (e2) e2.focus(); }
};
ACT.todoDone = function (d) { var x = shLive('todo').filter(function (i) { return i.id === d.id; })[0]; if (!x) return; x.done = !x.done; if (x.done) { x.doneAt = new Date().toISOString(); x.doneBy = SH.cfg.me; } shTouch('todo', x); rerender(); };
ACT.todoEdit = function (d) { var x = shLive('todo').filter(function (i) { return i.id === d.id; })[0], me = shMe(), th = shThem(); if (!x) return; sheet(sxHead('Edit to-do') + textField('te_text', 'What', x.text) + '<label class="tp-label">Who’s on it</label>' + seg('te_who', [['', 'Either'], [me.id, me.name], [th.id, th.name]], x.who || '') + textField('te_due', 'By', x.due || '', '', 'date') + textField('te_note', 'Note', x.note || '', 'Details, links, where') + '<label class="tp-opt"><input type="checkbox" id="te_daily"' + (x.daily ? ' checked' : '') + '><span><b>Remind every morning</b><span>A phone notification each morning until it’s done, for whoever’s on it (both of you if it’s either). Needs notifications on in Settings.</span></span></label>' + '<div class="acts"><button class="tp-btn tp-danger" data-act="shDel" data-list="todo" data-id="' + x.id + '" data-label="Delete">Delete</button><button class="tp-btn" data-act="todoSave" data-id="' + x.id + '">Save</button></div>'); };
ACT.todoSave = function (d) { var x = shLive('todo').filter(function (i) { return i.id === d.id; })[0]; if (!x) return; x.text = val('te_text').trim() || x.text; x.who = val('te_who') || ''; x.due = val('te_due'); x.note = val('te_note').trim(); var dl = document.getElementById('te_daily'); x.daily = !!(dl && dl.checked); shTouch('todo', x); closeSheet(); rerender(); };
document.addEventListener('keydown', function (e) { if (e.key !== 'Enter') return; if (e.target.id === 'sh_new') { e.preventDefault(); ACT.shopAdd(); } if (e.target.id === 'td_new') { e.preventDefault(); ACT.todoAdd(); } });
/* while Together is open, pick up the other person's changes every 15 seconds (not while typing) */
setInterval(function () { if (VIEW === 'together' && !document.hidden && SH.on() && !(document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) && !document.getElementById('sheet')) SH.pull(); }, 15000);

/* ---------- forms ---------- */
var SHX = null;
function shSplitFields(x) {
  return '<label class="tp-label">Split</label>' + seg('sx_split', [['half', '50/50'], ['pct', 'Custom'], ['other', 'All theirs'], ['solo', 'Don’t split']], x.split || 'half') +
    '<div id="sx_pctbox"' + (x.split === 'pct' ? '' : ' hidden') + '>' + textField('sx_pct', 'Payer’s share, %', x.pct || 60, '60', 'number') + '</div><p class="small muted" id="sx_hint"></p>';
}
function shExpSheet() {
  var x = SHX, me = shMe(), them = shThem(), srcs = srcList();
  sheet(sxHead(x.id ? 'Edit shared expense' : 'Shared expense') + '<div class="money qamt"><input class="tp-input" id="sx_amt" inputmode="decimal" placeholder="0.00" value="' + esc(x.amt || '') + '" aria-label="Amount"></div>' +
    textField('sx_note', 'What for', x.note || '', 'e.g. Groceries, Dinner out') +
    '<label class="tp-label">Who paid</label>' + seg('sx_payer', [[me.id, me.name], [them.id, them.name]].concat((typeof jointOn === 'function' && jointOn()) || x.payer === 'joint' ? [['joint', shPerson('joint').name]] : []), x.payer || me.id) + shSplitFields(x) +
    '<label class="tp-label">Category</label><div class="chips">' + CATS.map(function (c) { return '<button class="chip' + (x.cat === c ? ' on' : '') + '" data-act="sxCat" data-a="' + esc(c) + '">' + c + '</button>'; }).join('') + '</div>' +
    textField('sx_date', 'Date', x.date || today(), '', 'date') +
    (!x.id && srcs.length ? '<div id="sx_mine"' + ((x.payer || me.id) === me.id ? '' : ' hidden') + '><label class="tp-opt mt"><input type="checkbox" id="sx_log" checked><span><b>Also add it to my spending</b><span>Takes the full amount off the card or account you used.</span></span></label><div class="chips qsrc">' + srcs.map(function (o) { return '<button class="chip' + (x.src === o.id ? ' on' : '') + '" data-act="sxSrc" data-a="' + o.id + '"><i style="background:' + o.dot + '"></i>' + esc(o.name) + '</button>'; }).join('') + '</div></div>' : '') +
    '<div id="sx_err"></div><div class="acts">' + (x.id ? '<button class="tp-btn tp-danger" data-act="shDel" data-list="exp" data-id="' + x.id + '" data-label="Delete">Delete</button>' : '') + '<button class="tp-btn" data-act="shExpSave">Save</button></div>');
  shHint();
}
function shKeepForm() { if (!SHX) return; ['amt', 'note', 'date', 'pct'].forEach(function (k) { var e = document.getElementById('sx_' + k); if (e) SHX[k] = e.value; }); var p = document.getElementById('sx_payer'), s = document.getElementById('sx_split'); if (p) SHX.payer = p.value; if (s) SHX.split = s.value; }
function shHint() {
  var el = document.getElementById('sx_hint'); if (!el) return;
  var a = num(val('sx_amt')), payer = val('sx_payer'), x = { split: val('sx_split'), pct: val('sx_pct') }, owed = r2(a * (1 - payerShare(x))), other = payer === SH.cfg.me ? shThem() : shMe();
  el.textContent = payer === 'joint' ? 'Paid from ' + shPerson('joint').name + '. It counts toward your shared spending, and nobody owes anything.' : a ? (owed ? other.name + ' owes ' + shPerson(payer).name + ' ' + money(owed, 1) + '.' : 'Nobody owes anything on this one.') : '';
  var sf = document.getElementById('sx_split'); if (sf) { var sg = document.querySelector('[data-seg="sx_split"]'), lb = sg && sg.previousElementSibling; if (sg) sg.hidden = payer === 'joint'; if (lb && lb.classList.contains('tp-label')) lb.hidden = payer === 'joint'; }
  var pb = document.getElementById('sx_pctbox'); if (pb) pb.hidden = x.split !== 'pct';
  var mine = document.getElementById('sx_mine'); if (mine) mine.hidden = payer !== SH.cfg.me;
}
ACT.shStart = function () {
  var a = val('sh_me').trim(), b = val('sh_them').trim(); if (!a || !b) { document.getElementById('sh_err').innerHTML = '<div class="tp-err">Type both names.</div>'; return; }
  if (CLOUD.on()) {
    var t = new Date().toISOString(), doc = shBlank(); doc.people = [{ id: 'p1', name: a, upd: t }, { id: 'p2', name: b, upd: t }]; doc.updatedAt = t;
    TP.busy(true, 'Setting up', 'Making your shared space.');
    return CLOUD.rpc('space_create', { doc: doc, me: 'p1' }).then(function (j) { shTake(j); TP.busy(false); rerender(); toast('Shared space ready. Send ' + b + ' the invite code.'); })
      .catch(function (e) { TP.busy(false); document.getElementById('sh_err').innerHTML = '<div class="tp-err">' + esc(e.message) + '</div>'; });
  }
  TP.busy(true, 'Setting up', 'Making the shared tab in your Sheet.');
  Sync.get({ action: 'sharedKey', key: Sync.cfg.key }).then(function (j) {
    if (!j.ok) throw new Error(j.error === 'Unknown action' || !j.key ? 'Update the Sheet script first (it adds the shared tab).' : j.error);
    SH.cfg = { url: Sync.cfg.url, key: j.key, me: 'p1', owner: true }; lsSet(LS_SHARED, SH.cfg);
    return SH.get({ action: 'sload', key: j.key });
  }).then(function (j) {
    if (j.state && (j.state.people || []).length) { SH.doc = j.state; }
    else { SH.doc = shBlank(); var t = new Date().toISOString(); SH.doc.people = [{ id: 'p1', name: a, upd: t }, { id: 'p2', name: b, upd: t }]; }
    SH.keep(); return SH.push();
  }).then(function () { TP.busy(false); rerender(); toast('Shared space ready. Copy the invite link at the bottom.'); })
    .catch(function (e) { TP.busy(false); SH.cfg = null; lsDel(LS_SHARED); document.getElementById('sh_err').innerHTML = '<div class="tp-err">' + esc(e.message || 'Couldn’t reach your Sheet') + '</div>'; });
};
function shTake(j) { var same = SH.cfg && (SH.cfg.sid === j.id || !SH.cfg.cloud); SH.cfg = { cloud: true, sid: j.id, me: j.person, owner: !!j.owner, invite: j.invite || '' }; lsSet(LS_SHARED, SH.cfg); SH.doc = shMerge(same ? SH.doc : null, j.state) || shBlank(); SH.keep(); SH.status = 'ok'; }
function shInviteLink() { if (SH.cloud()) return appUrl() + '#invite=' + SH.cfg.invite; return ''; var t = shThem(); return location.href.split('#')[0].split('?')[0] + '#join=' + btoa(JSON.stringify({ u: SH.cfg.url, k: SH.cfg.key, p: t.id })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
ACT.shInvite = function () { var l = shInviteLink(); if (!l) { toast('Move Together to your account first, then invite.'); return; } var done = function () { toast('Invite link copied. Send it to ' + shThem().name + ' privately. It only opens the shared space.'); }; if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(l).then(done, function () { prompt('Copy this link', l); }); else prompt('Copy this link', l); };
ACT.shLeave = function (d, el) { var cl = SH.cloud(), sid = cl && SH.cfg.sid; el.setAttribute('data-label', cl ? 'Leave this space' : 'Disconnect this device'); armDelete(el, function () { if (cl) CLOUD.rpc('space_leave', { sid: sid }).catch(function () {}); SH.cfg = null; SH.doc = null; lsDel(LS_SHARED); lsDel(LS_SHDOC); rerender(); }); };
ACT.sheetClose = function () { closeSheet(); };
ACT.shJoin = function () {
  var c = (val('sh_code') || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase(), box = document.getElementById('sh_jerr');
  if (c.length !== 8) { box.innerHTML = '<div class="tp-err">The code is 8 letters and numbers.</div>'; return; }
  TP.busy(true, 'Joining', 'Connecting you to the shared space.');
  CLOUD.rpc('space_join', { code: c }).then(function (j) { TP.busy(false); SH.pending = ''; lsDel(LS_INVITE); shTake(j); rerender(); toast('You’re in. This is your shared space with ' + shThem().name + '.'); })
    .catch(function (e) { TP.busy(false); box.innerHTML = '<div class="tp-err">' + esc(e.message) + '</div>'; });
};
ACT.shMove = function () {
  if (!SH.doc) return; TP.busy(true, 'Moving Together', 'Copying your shared space to your account.');
  var doc = JSON.parse(JSON.stringify(SH.doc)); doc.updatedAt = new Date().toISOString();
  CLOUD.rpc('space_create', { doc: doc, me: SH.cfg.me || 'p1' }).then(function (j) { TP.busy(false); shTake(j); rerender(); toast('Moved. Send ' + shThem().name + ' the invite code.'); })
    .catch(function (e) { TP.busy(false); document.getElementById('sh_err').innerHTML = '<div class="tp-err">' + esc(e.message) + '</div>'; });
};
ACT.shNames = function () { var me = shMe(), th = shThem(); sheet(sxHead('Names') + textField('sn_a', 'You', me.name) + textField('sn_b', 'Them', th.name) + '<div class="acts"><button class="tp-btn" data-act="shNamesSave">Save</button></div>'); };
ACT.shNamesSave = function () { var me = shMe(), th = shThem(); me.name = val('sn_a').trim() || me.name; th.name = val('sn_b').trim() || th.name; shTouch('people', me); shTouch('people', th); closeSheet(); rerender(); };
ACT.shExp = function (d) { var x = d.id ? shLive('exp').filter(function (e) { return e.id === d.id; })[0] : null; SHX = x ? JSON.parse(JSON.stringify(x)) : { payer: SH.cfg.me, split: 'half', date: today(), cat: '', src: ((S.profile.last || {}).src) || ((srcList()[0] || {}).id) }; shExpSheet(); };
ACT.sxCat = function (d) { shKeepForm(); SHX.cat = d.a; shExpSheet(); };
ACT.sxSrc = function (d) { shKeepForm(); SHX.src = d.a; shExpSheet(); };
ACT.shExpSave = function () {
  shKeepForm(); var a = r2(num(SHX.amt)); if (!(a > 0)) { document.getElementById('sx_err').innerHTML = '<div class="tp-err">Type the amount.</div>'; return; }
  var x = { id: SHX.id || 'e' + uid(), amt: a, note: (SHX.note || '').trim(), payer: SHX.payer, split: SHX.split || 'half', pct: SHX.split === 'pct' ? Math.max(0, Math.min(100, num(SHX.pct))) : '', cat: SHX.cat || 'Other', date: SHX.date || today(), bill: SHX.bill || '', by: SH.cfg.me };
  var alsoMine = !SHX.id && x.payer === SH.cfg.me && checked('sx_log') && SHX.src;
  shTouch('exp', x);
  if (alsoMine) { S.txns = S.txns || []; S.txns.push({ id: 't' + uid(), at: x.date === today() ? new Date().toISOString() : x.date + 'T12:00:00', date: x.date, amt: a, src: SHX.src, cat: x.cat, note: (x.note || 'Shared') + ' (shared)', shared: x.id }); save(true); }
  SHX = null; closeSheet(); rerender(); toast('Saved to Together' + (alsoMine ? ' and your spending' : '') + '.');
};
ACT.shDel = function (d, el) { armDelete(el, function () { var it = (SH.doc[d.list] || []).filter(function (x) { return x.id === d.id; })[0]; if (it) { it.del = true; shTouch(d.list, it); } closeSheet(); rerender(); }); };
ACT.shSettle = function (d) {
  var x = d.id ? shLive('settle').filter(function (s) { return s.id === d.id; })[0] : null, net = shNet(), me = shMe(), th = shThem();
  var from = x ? x.from : (net > 0 ? th.id : me.id);
  sheet(sxHead(x ? 'Edit payback' : 'Record a payback') + '<label class="tp-label">Who paid</label>' + seg('st_from', [[th.id, th.name + ' paid me'], [me.id, 'I paid ' + th.name]], from) +
    moneyField('st_amt2', 'Amount', x ? x.amt : Math.abs(net)) + textField('st_note', 'Note', x ? x.note : '', 'e.g. Venmo') + textField('st_date', 'Date', x ? x.date : today(), '', 'date') +
    '<div class="acts">' + (x ? '<button class="tp-btn tp-danger" data-act="shDel" data-list="settle" data-id="' + x.id + '" data-label="Delete">Delete</button>' : '') + '<button class="tp-btn" data-act="shSettleSave"' + (x ? ' data-id="' + x.id + '"' : '') + '>Save</button></div>');
};
ACT.shSettleSave = function (d) { var a = r2(num(val('st_amt2'))); if (!(a > 0)) return; var from = val('st_from'), to = from === SH.cfg.me ? shThem().id : SH.cfg.me; shTouch('settle', { id: d.id || 's' + uid(), from: from, to: to, amt: a, note: val('st_note').trim(), date: val('st_date') || today() }); closeSheet(); rerender(); };
ACT.shBill = function (d) {
  var b = d.id ? shLive('bills').filter(function (x) { return x.id === d.id; })[0] : { payer: SH.cfg.me, split: 'half' }, me = shMe(), th = shThem(); SHX = JSON.parse(JSON.stringify(b));
  sheet(sxHead(d.id ? 'Edit shared bill' : 'Shared bill') + '<div class="fgrid">' + textField('sb_name', 'Name', b.name || '', 'e.g. Rent') + moneyField('sb_amt', 'Amount', b.amt) + '</div><label class="tp-label">Usually paid by</label>' + seg('sx_payer', [[me.id, me.name], [th.id, th.name]], b.payer) + shSplitFields(b) +
    '<label class="tp-label">Due on day</label>' + dayGrid('sb_day', b.day) + '<div class="acts">' + (d.id ? '<button class="tp-btn tp-danger" data-act="shDel" data-list="bills" data-id="' + d.id + '" data-label="Delete">Delete</button>' : '') + '<button class="tp-btn" data-act="shBillSave"' + (d.id ? ' data-id="' + d.id + '"' : '') + '>Save</button></div>');
};
ACT.shBillSave = function (d) { var n = val('sb_name').trim(); if (!n) return; shTouch('bills', { id: d.id || 'b' + uid(), name: n, amt: r2(num(val('sb_amt'))), payer: val('sx_payer'), split: val('sx_split') || 'half', pct: val('sx_split') === 'pct' ? num(val('sx_pct')) : '', day: +val('sb_day') || '' }); closeSheet(); rerender(); };
ACT.shBillLog = function (d) { var b = shLive('bills').filter(function (x) { return x.id === d.id; })[0]; if (!b) return; var td = today(), due = ymd(clampDay(parseD(td).getFullYear(), parseD(td).getMonth(), +b.day || parseD(td).getDate())); SHX = { amt: b.amt, note: b.name, payer: b.payer, split: b.split, pct: b.pct, cat: 'Other', date: due <= td ? due : td, bill: b.id, src: ((S.profile.last || {}).src) || ((srcList()[0] || {}).id) }; shExpSheet(); };
ACT.shGoal = function (d) { var g = d.id ? shLive('goals').filter(function (x) { return x.id === d.id; })[0] : {}; sheet(sxHead(d.id ? 'Edit shared goal' : 'Shared goal') + textField('sg_name', 'Name', g.name || '', 'e.g. Trip to Lisbon') + '<div class="fgrid">' + moneyField('sg_t', 'Target', g.target) + textField('sg_due', 'By', g.due || '', '', 'date') + '</div><div class="acts">' + (d.id ? '<button class="tp-btn tp-danger" data-act="shDel" data-list="goals" data-id="' + d.id + '" data-label="Delete">Delete</button>' : '') + '<button class="tp-btn" data-act="shGoalSave"' + (d.id ? ' data-id="' + d.id + '"' : '') + '>Save</button></div>'); };
ACT.shGoalSave = function (d) { var n = val('sg_name').trim(); if (!n) return; shTouch('goals', { id: d.id || 'g' + uid(), name: n, target: r2(num(val('sg_t'))), due: val('sg_due') }); closeSheet(); rerender(); };
ACT.shContrib = function (d) { var c = d.cid ? shLive('contrib').filter(function (x) { return x.id === d.cid; })[0] : null, me = shMe(), th = shThem(); sheet(sxHead(c ? 'Edit contribution' : 'Add money') + '<label class="tp-label">Who</label>' + seg('sc_who', [[me.id, me.name], [th.id, th.name]], c ? c.who : me.id) + moneyField('sc_amt', 'Amount', c ? c.amt : '') + textField('sc_date', 'Date', c ? c.date : today(), '', 'date') + '<div class="acts">' + (c ? '<button class="tp-btn tp-danger" data-act="shDel" data-list="contrib" data-id="' + c.id + '" data-label="Delete">Delete</button>' : '') + '<button class="tp-btn" data-act="shContribSave" data-goal="' + d.id + '"' + (c ? ' data-id="' + c.id + '"' : '') + '>Save</button></div>'); };
ACT.shContribSave = function (d) { var a = r2(num(val('sc_amt'))); if (!(a > 0)) return; shTouch('contrib', { id: d.id || 'c' + uid(), goal: d.goal, who: val('sc_who'), amt: a, date: val('sc_date') || today() }); closeSheet(); rerender(); };
document.addEventListener('input', function (e) { if (/^sx_/.test(e.target.id || '')) shHint(); });
document.addEventListener('click', function (e) { var b = e.target.closest ? e.target.closest('[data-act=seg]') : null; if (b && /^sx_/.test(b.getAttribute('data-id') || '')) setTimeout(shHint, 0); });

/* ---------- joining from an invite link ---------- */
var LS_INVITE = 'tally.invite';
SH.pending = lsGet(LS_INVITE) || '';
(function () {
  var m = /#invite=([A-Za-z0-9]{8})/.exec(location.hash || ''); if (!m) return;
  SH.pending = m[1].toUpperCase(); lsSet(LS_INVITE, SH.pending); SH.fromLink = true;
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; }
})();
function shInviteNote() {
  var c = SH.pending; if (!c || !SH.fromLink) return; SH.fromLink = false;
  sheet(sxHead('You’re invited to Together') + '<p>Your invite code:</p><div class="invcode">' + esc(c.slice(0, 4) + ' ' + c.slice(4)) + '</div>' +
    (CLOUD.on() ? '<p class="small muted">Joining now…</p>' : '<p class="small">Sign in first. You’ll join automatically right after.</p><p class="small muted">Use Tally from your Home Screen icon? Open it there, sign in, go to Together, and type this code. Links open in Safari, which keeps a separate sign-in.</p>') +
    '<div class="acts"><button class="tp-btn" data-act="sheetClose">OK</button></div>');
}
function shBoot() {
  if (CLOUD.on() && (!SH.cfg || SH.cloud())) {
    if (SH.pending && !(SH.cfg && SH.cfg.sid)) {
      shInviteNote();
      return CLOUD.rpc('space_join', { code: SH.pending }).then(function (j) { SH.pending = ''; lsDel(LS_INVITE); closeSheet(); shTake(j); if (S.profile.name) { VIEW = 'together'; render(); } toast('You’re in. This is your shared space with ' + shThem().name + '.'); })
        .catch(function (e) { closeSheet(); toast('Couldn’t join: ' + e.message); });
    }
    return CLOUD.rpc('space_mine', {}).then(function (j) { if (j && j.id) { var had = JSON.stringify(SH.doc || null); shTake(j); if (SH.pending) { SH.pending = ''; lsDel(LS_INVITE); } if (JSON.stringify(SH.doc) !== had && (VIEW === 'together' || VIEW === 'home')) rerender(); } else if (SH.cloud()) { SH.cfg = null; SH.doc = null; lsDel(LS_SHARED); lsDel(LS_SHDOC); } })
      .catch(function (e) { SH.status = 'bad'; SH.msg = e.message || 'Offline'; });
  }
  shInviteNote();
  if (!SH.on()) return;
  SH.pull().then(function () {
    if (SH.joined) {
      SH.joined = false;
      if (!S.profile.name && SH.doc) { S.profile.name = shMe().name; S.accounts = S.accounts.length ? S.accounts : [{ id: 'checking', name: 'Checking', kind: 'spend' }, { id: 'savings', name: 'Savings', kind: 'save' }]; save(true); }
      VIEW = 'together'; render(); toast('You’re in. This is your shared space with ' + shThem().name + '.');
    }
  });
}

/* ---------- hooks into the rest of the app ---------- */
function shTileSub() { var td = today(), np = shLive('plans').filter(function (x) { return x.date >= td; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; })[0]; var n = shLive('shop').filter(function (x) { return !x.got; }).length, t = shLive('todo').filter(function (x) { return !x.done; }).length, out = []; if (np && daysBetween(td, np.date) <= 7) out.push((np.date === td ? 'Today: ' : DOW[parseD(np.date).getDay()].slice(0, 3) + ': ') + np.title); if (n) out.push(n + ' on the shopping list'); if (t) out.push(t + ' to-do' + (t > 1 ? 's' : '')); return out.length ? out.join(' · ') : 'Shared bills, paybacks, goals, lists'; }
/* Home tile */
var _home = PAGES.home;
PAGES.home = function () {
  var h = _home();
  if (SH.on() && SH.doc && shLive('people').length) {
    var net = shNet(), th = shThem(), tile = '<button class="glass tp-row cta" data-act="go" data-a="together"><span class="tp-tile">' + TP.svg('people') + '</span><span class="tp-t"><b>' + (Math.abs(net) < 0.5 ? 'Together · all square with ' + esc(th.name) : net > 0 ? esc(th.name) + ' owes you ' + money(net) : 'You owe ' + esc(th.name) + ' ' + money(-net)) + '</b><span>' + esc(shTileSub()) + '</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>';
    var at = h.indexOf('<div class="tp-sect"><span>Goals</span>'); h = at >= 0 ? h.slice(0, at) + tile + h.slice(at) : h + tile;
  }
  return h;
};
/* paybacks show up in the weekly check-in */
var _ckInit = ckInit;
ckInit = function () {
  _ckInit();
  if (!SH.on() || !SH.doc) return;
  shLive('settle').filter(function (x) { return x.date >= CK.from && x.date <= CK.to; }).forEach(function (x) {
    if (x.to === SH.cfg.me) CK.inc.push({ label: 'Paid back by ' + shPerson(x.from).name, amt: +x.amt, kind: 'other' });
    else if (x.from === SH.cfg.me) { var k = 'shs' + x.id; CK.known.push({ k: k, label: 'Paid back ' + shPerson(x.to).name, date: x.date, amt: +x.amt, card: '' }); CK.paid[k] = true; }
  });
};
window.addEventListener('focus', function () { if (SH.on() && (VIEW === 'together' || VIEW === 'home')) SH.pull(); });

/* ---------- calendar: dates pinned on a month grid, actual vs. expected balances per week ---------- */
var CAL = { ym: null, sel: null };
function calWeekBal(ws, we, fc) {
  var td = today();
  if (we < td) { var sn = snapOnOrBefore(we); if (!sn || sn.date < ws) return null; return { kind: 'actual', chk: snapSum(sn, ['spend']), sav: snapSum(sn, ['save']), d: sn.date }; }
  var tgt = we, row = fc.days.filter(function (x) { return x.d === tgt; })[0] || fc.days[fc.days.length - 1];
  if (!row || row.d < td) return null;
  return { kind: we >= td && ws <= td ? 'now' : 'expected', chk: row.chk, sav: row.sav, d: row.d };
}
function calendarPage() {
  var td = today(), ym = CAL.ym || td.slice(0, 7); CAL.ym = ym;
  var y = +ym.slice(0, 4), m = +ym.slice(5) - 1, first = new Date(y, m, 1), last = new Date(y, m + 1, 0), ws = +S.profile.weekStart || 0;
  var gStart = addDays(ymd(first), -((first.getDay() - ws + 7) % 7)), gEnd = addDays(ymd(last), (ws + 6 - last.getDay() + 7) % 7);
  var horizon = Math.max(1, daysBetween(td, gEnd)), fc = forecast(Math.min(400, Math.max(35, horizon)));
  var evs = eventsBetween(gStart, gEnd), byDay = {};
  evs.forEach(function (e) { (byDay[e.date] = byDay[e.date] || []).push(e); });
  paydaysBetween(gStart, gEnd).forEach(function (d) { (byDay[d] = byDay[d] || []).push({ type: 'pay', title: 'Payday', amt: netPay((S.profile.pay || {}).amt) }); });
  (S.txns || []).forEach(function (x) { if (x.date >= gStart && x.date <= gEnd) (byDay[x.date] = byDay[x.date] || []).push({ type: 'txn', title: x.note || x.cat, amt: x.amt }); });
  if (SH.on() && SH.doc) shLive('plans').forEach(function (x) { if (x.date >= gStart && x.date <= gEnd) (byDay[x.date] = byDay[x.date] || []).push({ type: 'plan', title: x.title, sub: timeTxt(x.time) }); });
  var h = topBar('Calendar', MONTHS[m] + ' ' + y, 'home');
  h += '<div class="flex calnav"><button class="ibtn" data-act="calMove" data-v="-1" aria-label="Previous month">' + TP.svg('back') + '</button><b class="disp grow" style="text-align:center;font-size:18px">' + MONTHS[m] + ' ' + y + '</b>' + (ym !== td.slice(0, 7) ? '<button class="chip" data-act="calToday">Today</button>' : '') + '<button class="ibtn" data-act="calMove" data-v="1" aria-label="Next month"><span style="display:inline-block;transform:scaleX(-1)">' + TP.svg('back') + '</span></button></div>';
  h += '<div class="glass cal tp-rise"><div class="calhead">' + [0, 1, 2, 3, 4, 5, 6].map(function (i) { return '<span>' + DOW[(ws + i) % 7].slice(0, 2) + '</span>'; }).join('') + '</div>';
  for (var wk = gStart; wk <= gEnd; wk = addDays(wk, 7)) {
    var we = addDays(wk, 6);
    h += '<div class="calrow">';
    for (var i = 0; i < 7; i++) {
      var d = addDays(wk, i), list = byDay[d] || [], cls = 'calday' + (d.slice(0, 7) !== ym ? ' out' : '') + (d === td ? ' today' : '') + (d === CAL.sel ? ' sel' : '') + (d < td ? ' past' : '');
      var dots = {}; list.forEach(function (e) { dots[e.type] = 1; });
      h += '<button class="' + cls + '" data-act="calSel" data-a="' + d + '" aria-label="' + esc(longDate(d) + (list.length ? ', ' + list.length + ' item' + (list.length > 1 ? 's' : '') : '')) + '"><b>' + parseD(d).getDate() + '</b><span class="cdots">' + ['plan', 'pay', 'inc', 'stmt', 'due', 'bill', 'txn'].filter(function (t) { return dots[t]; }).map(function (t) { return '<i class="cd-' + t + '"></i>'; }).join('') + '</span></button>';
    }
    var wb = calWeekBal(wk, we, fc);
    h += '</div>' + (wb ? '<div class="calbal ' + (wb.kind === 'actual' ? 'act' : 'exp') + '"><span>' + (wb.kind === 'actual' ? 'Actual ' + shortDate(wb.d) : wb.kind === 'now' ? 'Expected by ' + shortDate(we) : 'Expected ' + shortDate(we)) + '</span><b>Checking ' + money(wb.chk) + '</b><b>Savings ' + money(wb.sav) + '</b></div>' : '');
  }
  h += '<div class="callegend"><span><i class="cd-pay"></i>Payday</span><span><i class="cd-inc"></i>Other income</span><span><i class="cd-stmt"></i>Statement closes</span><span><i class="cd-due"></i>Card due</span><span><i class="cd-bill"></i>Bill</span><span><i class="cd-txn"></i>Logged purchase</span>' + (SH.on() && SH.doc ? '<span><i class="cd-plan"></i>Together plan</span>' : '') + '</div>';
  h += '<div class="callegend"><span class="act">Actual: from a check-in</span><span class="exp">Expected: paydays, bills, card payments' + (fc.weekly ? ', ' + money(fc.weekly) + '/wk to savings' : '') + (fc.daily ? ', ~' + money(fc.daily * 7) + '/wk spending' : '') + '</span></div></div>';
  CAL.byDay = byDay; CAL.fc = fc;
  h += '<p class="small muted" style="text-align:center;margin:10px 0 0">Tap a day to see what’s on it.</p>';
  return h;
}
/* one day's items, shown in a pop-up when you tap the day */
function calDay(sd, byDay, fc) {
  var td = today();
  var sl = byDay[sd] || [], frow = fc.days.filter(function (x) { return x.d === sd; })[0];
  var h = '<div class="glass calpop">';
  h += sl.length ? sl.map(function (e) {
    var amt = e.type === 'due' ? cardDueAmt(e) : e.amt, label = { inc: (e.once ? 'One-time income' : 'Income') + (byId(S.accounts, e.to) ? ' into ' + byId(S.accounts, e.to).name : ''), pay: 'Paycheck to spending', stmt: 'Statement closes; this balance is reported', due: e.amt == null ? ({ closed: 'Estimated: balance on the closed statement', balance: 'Estimated: what\u2019s left on the card after earlier payments', none: 'Nothing charged for this one yet' }[cardDueInfo(e).why] || 'Estimated') + ' \u00b7 tap to enter it' : 'Card payment', bill: (e.once ? 'One-time' : e.onceAmt ? (e.amt ? 'This month only' : 'Skipped this month') + ' · usually ' + money(e.was, 1) : 'Bill') + (e.sub ? ' from ' + e.sub : ''), txn: 'Logged purchase', plan: 'Together' + (e.sub ? ' · ' + e.sub : '') }[e.type] || '';
    var inner = '<span class="tp-tile cdt cd-' + e.type + '">' + TP.svg({ inc: 'piggy', pay: 'piggy', stmt: 'doc', due: 'card', bill: 'receipt', txn: 'chart', plan: 'people' }[e.type] || 'calendar') + '</span><span class="tp-t"><b>' + esc(e.title) + '</b><span>' + esc(label) + '</span></span>' + (amt ? '<span class="amt' + (e.type === 'pay' || e.type === 'inc' ? ' up' : '') + '">' + (e.type === 'pay' || e.type === 'inc' ? '+' : '') + money(amt, 1) + '</span>' : '');
    return e.type === 'due' ? '<button class="tp-row" data-act="stmt" data-card="' + e.card + '" data-ym="' + e.ym + '">' + inner + '</button>' : e.once ? '<button class="tp-row" data-act="onceEdit" data-id="' + e.once + '">' + inner + '</button>' : e.type === 'bill' && e.bill && sd >= td ? '<button class="tp-row" data-act="billMonth" data-id="' + e.bill + '" data-date="' + e.date + '">' + inner + '</button>' : '<div class="tp-row static">' + inner + '</div>';
  }).join('') : '<div class="empty">Nothing scheduled.</div>';
  if (frow && sd >= td) h += '<div class="tp-row static calfoot"><span class="tp-t"><b>Expected end of day</b><span>Checking ' + money(frow.chk) + ' · Savings ' + money(frow.sav) + '</span></span></div>';
  h += '</div>';
  if (sd >= td) h += '<div class="flex mt" style="justify-content:center"><button class="chip" data-act="onceEdit" data-date="' + sd + '">+ One-time money on this day</button></div>';
  return h;
}
PAGES.calendar = calendarPage;
ACT.calMove = function (d) { var y = +CAL.ym.slice(0, 4), m = +CAL.ym.slice(5) - 1 + +d.v, x = new Date(y, m, 1); CAL.ym = x.getFullYear() + '-' + pad(x.getMonth() + 1); CAL.sel = null; rerender(); };
ACT.calToday = function () { CAL.ym = null; CAL.sel = null; rerender(); };
ACT.calSel = function (d) { CAL.sel = d.a; rerender(); sheet(sxHead(dowDate(d.a)) + calDay(d.a, CAL.byDay || {}, CAL.fc || forecast(35))); };

/* ---------- bank connection (SimpleFIN through your account's server, or the older Sheet script) ---------- */
var LS_BANK = 'tally.bank';
var BANK = {
  data: lsGet(LS_BANK) || null, busy: false, err: '',
  on: function () { var b = S.profile.bank; return !!(b && b.on && (CLOUD.on() ? b.cloud : Sync.sheet())); },
  /* one door for both setups: get (balances + transactions), claim (a setup token), off */
  call: function (action, extra) {
    var body = Object.assign({ action: action }, extra || {});
    if (CLOUD.on()) return CLOUD.fn('bank', body);
    if (action === 'get') return Sync.get({ action: 'bank', key: Sync.cfg.key, force: body.force ? '1' : '0' });
    return fetch(Sync.cfg.url, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: action === 'claim' ? 'bankClaim' : 'bankOff', key: Sync.cfg.key, token: body.token }) }).then(function (r) { return r.json(); });
  },
  /* after signing in: if another device already moved the bank link to the account, use it */
  afterSignIn: function () {
    var b = S.profile.bank, self = this; if (!CLOUD.on() || !b || !b.on || b.cloud) return;
    self.call('get', { force: false }).then(function (j) { if (j && j.ok && j.connected) { var was = b.cloud; b.cloud = true; self.data = j; lsSet(LS_BANK, j); if (!was) save(true); self.apply(); } }).catch(function () {});
  },
  refresh: function (force) {
    var self = this; if (!self.on() || self.busy) return Promise.resolve();
    /* the server keeps its own 2-hour cache and limits real bank pulls, so asking it is cheap: check on every open
       or return to the app (at most every 5 minutes), so balances, the forecast and the calendar follow the bank */
    if (!force && self.lastAsk && Date.now() - self.lastAsk < 5 * 60000) return Promise.resolve();
    self.lastAsk = Date.now();
    self.busy = true; self.err = '';
    return self.call('get', { force: !!force }).then(function (j) {
      self.busy = false;
      if (!j.ok) { self.err = j.error || 'Bank refresh failed'; return; }
      if (!j.connected) { self.err = CLOUD.on() ? 'Your bank isn’t connected to your account yet.' : 'Not connected in your Sheet script.'; return; }
      self.data = j; lsSet(LS_BANK, j);
      /* wait for the account pull first, so bank numbers never land on a copy that's about to be replaced */
      return (Sync._pulling || Promise.resolve()).then(function () { if (Sync.blocked || (CLOUD.on() && !Sync.pulled)) return; self.apply(); if (j.warn) self.err = j.warn; });
    }).catch(function (e) { self.busy = false; self.err = e.message || 'Offline'; });
  },
  map: function () { return (S.profile.bank && S.profile.bank.map) || {}; },
  /* balances into today's snapshot, then new transactions into Spending */
  apply: function () {
    var d = this.data, mp = this.map(); if (!d || !d.accounts) return;
    S = normalize(S); var before = JSON.stringify(S); /* save only if the bank actually changed something */
    var td = today(), sn = S.snaps.filter(function (x) { return x.date === td; })[0], changed = false;
    if (!sn) { var l = lastSnap(); sn = { date: td, bal: l ? JSON.parse(JSON.stringify(l.bal || {})) : {}, cards: l && l.cards ? JSON.parse(JSON.stringify(l.cards)) : {}, cc: null, score: '', note: 'From your bank', auto: 'bank' }; Object.keys(sn.bal).forEach(function (k) { sn.bal[k] = acctBal(k); }); S.cards.forEach(function (c) { if (sn.cards[c.id] != null) sn.cards[c.id] = cardBal(c); }); S.snaps.push(sn); }
    /* several bank accounts can feed one Tally account: add them up */
    var sums = {};
    d.accounts = d.accounts.filter(function (a) { return a && a.id && isFinite(+a.bal) && a.bal != null; }); d.accounts.forEach(function (a) { if (!Array.isArray(a.txns)) a.txns = []; });
    d.accounts.forEach(function (a) { var t = mp[a.id]; if (!t || t.indexOf('new:') === 0) return; sums[t] = r2((sums[t] || 0) + (t.indexOf('c:') === 0 || isLoanSrc(t) ? Math.abs(a.bal) : a.bal)); });
    Object.keys(sums).forEach(function (t) {
      if (typedHolds(t)) return; /* you typed this after the bank last sent numbers for it: yours stays until the bank catches up */
      if (t.indexOf('a:') === 0) { if (sn.bal[t.slice(2)] !== sums[t] || !sn.src || sn.src[t.slice(2)] !== 'bank') { sn.bal[t.slice(2)] = sums[t]; sn.src = sn.src || {}; sn.src[t.slice(2)] = 'bank'; changed = true; } }
      else if (t.indexOf('c:') === 0) { sn.cards = sn.cards || {}; if (sn.cards[t.slice(2)] !== sums[t]) { sn.cards[t.slice(2)] = sums[t]; changed = true; } }
    });
    S.accounts.forEach(function (x) { if (x.closed) delete sn.bal[x.id]; });
    if (changed) { sn.at = new Date().toISOString(); sn.cc = r2(Object.keys(sn.cards || {}).reduce(function (t, k) { var c = byId(S.cards, k); return t + (c && !c.off ? +sn.cards[k] || 0 : 0); }, 0)); }
    var added = this.importTxns();
    S = normalize(S); var moved = JSON.stringify(S) !== before; if (moved) save(true);
    /* redraw so balances, the forecast and the calendar show the new numbers, but never under someone's typing */
    var ae = document.activeElement, typing = ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName);
    if (VIEW !== 'checkin' && moved && !typing && !document.querySelector('.tp-sheet')) rerender();
    if (added) toast(added + ' new purchase' + (added > 1 ? 's' : '') + ' from your bank');
  },
  importTxns: function (d0, since0) {
    var d = d0 || this.data, mp = this.map(), added = 0, since = since0 || (S.profile.bank && S.profile.bank.since) || addDays(today(), -45);
    S.txns = S.txns || [];
    var have = {}; S.txns.forEach(function (x) { if (x.ext) have[x.ext] = 1; });
    d.accounts.forEach(function (a) {
      var src = mp[a.id]; if (!src) return;
      (Array.isArray(a.txns) ? a.txns : []).forEach(function (t) {
        var key = a.id + ':' + t.id; if (have[key] || t.amt >= 0 || t.date < since) return;
        if (bankSkip(t.desc, src)) return;
        var amt = r2(-t.amt);
        /* already logged by hand? link it instead of adding a second copy */
        var twin = S.txns.filter(function (x) { return !x.ext && x.src === src && Math.abs(+x.amt - amt) < 0.01 && Math.abs(daysBetween(x.date, t.date)) <= 3; })[0];
        if (twin) { twin.ext = key; twin.bankDesc = t.desc; return; }
        S.txns.push({ id: 't' + uid(), ext: key, at: t.date + 'T12:00:00', date: t.date, amt: amt, src: src, cat: guessCat(t.desc), note: cleanDesc(t.desc), bank: true });
        added++;
      });
    });
    return added;
  },
  /* several bank accounts can feed one Tally account (two checkings at one bank, plus one at another): add them up,
     the same way apply() does, and date the total by the oldest of them. Filling them one by one let the last
     bank in the list win, so a $0 account at one bank hid the money at the other. */
  fillCheckin: function () {
    if (!CK || !this.data) return; var mp = this.map(), sums = {}, old = {}, td = today();
    this.data.accounts.forEach(function (a) {
      var t = mp[a.id]; if (!t || t.indexOf('new:') === 0) return;
      sums[t] = r2((sums[t] || 0) + (t.indexOf('c:') === 0 || isLoanSrc(t) ? Math.abs(a.bal) : a.bal));
      var d = a.date || td; if (!old[t] || d < old[t]) old[t] = d;
    });
    Object.keys(sums).forEach(function (t) {
      var card = t.indexOf('c:') === 0, id = t.slice(2), k = card ? 'c_' + id : id; if (CK.src[k] === 'typed') return;
      var held = typedHolds(t); if (held) { CK.src[k] = 'Your number from ' + shortDate(held) + ' (bank is at ' + shortDate(old[t]) + ')'; return; }
      if (card) CK.cards[id] = sums[t]; else if (t.indexOf('a:') === 0) CK.bal[id] = sums[t]; else return;
      CK.src[k] = 'From bank ' + shortDate(old[t]);
    });
  }
};
function bankSkip(desc, src) {
  var d = String(desc || '').toLowerCase();
  if (/payment\s*(thank|received)|autopay|auto pay|epay|online payment|transfer|xfer|to savings|from savings|round ?up|interest charge|credit card pmt|card payment/.test(d)) return true;
  if (src.indexOf('a:') === 0 && /amex|american express|capital one|chase card|chase credit|barclay|synchrony|carecredit|discover|citi card|crd epay|card pymt/.test(d)) return true;
  return false;
}
/* Credit-union style lines: "DB DEBIT - 12-22-2026, SHOP NAME   CITY   ST,AUTH# 123" and
   "WITHDRAWAL POS 1216 1543 099028 SHOP T-1532   CITY ST". The shop is the first column after the prefix. Read the
   plain way, the date stayed in the name (so no two visits to one shop matched) or everything after the first
   number was cut and the purchase was saved as just "Withdrawal". */
function cuShop(d) {
  var s = String(d || ''), m = /^\s*DB\s+(?:DEBIT|CRDT|CREDIT)\s*-\s*[\dXx]{1,2}-[\dXx]{1,2}-\d{4},?\s*(.*)$/i.exec(s) || /^\s*WITHDRAWAL\s+POS\s+(?:\d+\s+)*(.*)$/i.exec(s);
  if (m) return m[1].split(/\s{2,}/)[0].replace(/,?\s*AUTH#.*$/i, '').replace(/\s+[A-Z]-?\d{3,}$/i, '').trim() || 'Card purchase';
  return /^\s*WITHDRAWAL\s+ATM\b/i.test(s) ? 'ATM withdrawal' : '';
}
function cleanDesc(d) { var cu = cuShop(d); if (cu === 'ATM withdrawal' || cu === 'Card purchase') return cu; if (cu) d = cu; return String(d || '').replace(/\s{2,}/g, ' ').replace(/\b(pos|debit|purchase|card|recurring|sq \*|tst\*|pp\*)\b\s*/ig, '').replace(/\s#\d+.*$/, '').replace(/\s\d{3,}.*$/, '').replace(/\*/g, ' ').replace(/\s{2,}/g, ' ').trim().replace(/\b([A-Z])([A-Z]+)\b/g, function (m, a, b) { return a + b.toLowerCase(); }).slice(0, 40) || 'Purchase'; }
function guessCat(desc) {
  var d = String(desc || '').toLowerCase(), rules = [
    ['Groceries', /market basket|whole foods|hannaford|shaw'?s|stop ?& ?shop|trader joe|aldi|price chopper|wegmans|costco|bj'?s|grocery|instacart|sprouts|big y/],
    ['Eating out', /doordash|uber ?eats|grubhub|mcdonald|starbucks|dunkin|chipotle|restaurant|pizza|cafe|coffee|grill|taco|burger|wendy|chick-fil|panera|sushi|kitchen|tavern|pub\b|bar\b|bistro|diner/],
    ['Gas', /shell|exxon|mobil|sunoco|irving|gulf|citgo|cumberland|speedway|circle k|bp\b|gas|fuel/],
    ['Travel', /jetblue|delta|united|american air|southwest|spirit|airbnb|hotel|marriott|hilton|expedia|booking\.com|lyft|uber(?! ?eats)|parking|toll|ez ?pass/],
    ['Shopping', /amazon|amzn|target|walmart|best buy|etsy|ebay|home depot|lowe'?s|tj ?maxx|marshalls|kohl|apple\.com|nike/],
    ['Fun', /spotify|netflix|hulu|disney|hbo|max\.com|youtube|ticketmaster|stubhub|steam|playstation|xbox|nintendo|movie|cinema|amc |regal/],
    ['Pets', /chewy|petco|petsmart|vet\b|veterinar|animal/],
    ['Health', /cvs|walgreens|rite aid|pharmacy|dental|dentist|clinic|medical|hospital|optom|gym|ymca|crunch|planet fitness/],
    ['Venmo / split', /venmo|cash app|cashapp|zelle|paypal/]
  ];
  for (var i = 0; i < rules.length; i++) if (rules[i][1].test(d)) return rules[i][0];
  return 'Other';
}
function isLoanSrc(t) { var a = t && t.indexOf('a:') === 0 ? byId(S.accounts, t.slice(2)) : null; return !!(a && a.kind === 'loan'); }
function bankGuessMap(a) {
  var n = (a.name + ' ' + a.conn).toLowerCase(), best = '', score = 0;
  var test = function (id, name, extra) { var words = (name + ' ' + (extra || '')).toLowerCase().split(/[^a-z0-9]+/).filter(function (w) { return w.length > 2; }), sc = 0; words.forEach(function (w) { if (n.indexOf(w) >= 0) sc++; }); if (sc > score) { score = sc; best = id; } };
  S.cards.forEach(function (c) { test('c:' + c.id, c.name, c.match); });
  S.accounts.filter(function (x) { return !x.closed; }).forEach(function (x) { test('a:' + x.id, x.name, x.match); });
  if (!best && a.bal < 0) return ''; return best;
}
function bankSettings() {
  var b = S.profile.bank || {}, d = BANK.data, h = '<div class="tp-sect"><span>Bank connection</span></div><div class="glass pad">';
  if (!Sync.on()) return h + '<p class="small muted mb0">Sign in first (Your account, at the top of Settings). The bank link is kept on the server with your account, not on your phone.</p></div>';
  if (!BANK.on()) return h + (b.on && CLOUD.on() ? '<p class="small" style="margin-top:0"><b>Move your bank link to your account.</b> It’s in your Google Sheet right now. In SimpleFIN, make a new setup token (Apps › New connection) and paste it here. Your matches are kept.</p>' : '') + '<p class="small" style="margin-top:0">Pull balances and transactions from your banks through <b>SimpleFIN Bridge</b> ($15/yr, read-only: it can’t move money).</p><ol class="small" style="padding-left:18px;margin:0 0 10px"><li>At bridge.simplefin.org, connect your banks.</li><li>Under <b>Apps</b>, choose <b>New connection</b> and copy the setup token.</li><li>Paste it here. It’s used once, then thrown away.</li></ol>' + textField('bk_tok', 'Setup token', '', 'Long code from SimpleFIN') + '<div id="bk_err"></div><button class="tp-btn tp-sm mt" data-act="bankConnect">Connect</button>' + (CLOUD.on() ? '' : '<p class="small muted mb0">Needs the latest Sheet script.</p>') + '</div>';
  var mp = BANK.map(), opts = [['', 'Skip this one'], ['new:acct', '+ Add as a new account'], ['new:card', '+ Add as a new card'], ['new:loan', '+ Add as a new loan']].concat(S.accounts.filter(function (x) { return !x.closed; }).map(function (x) { return ['a:' + x.id, x.name]; }), S.cards.filter(function (c) { return !c.off; }).map(function (c) { return ['c:' + c.id, c.name + ' (card)']; }));
  h += '<div class="flex" style="justify-content:space-between;align-items:center"><span class="small">' + (d && d.at ? 'Updated ' + new Date(d.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Not refreshed yet') + '</span><button class="tp-btn tp-sm" data-act="bankRefresh">' + (BANK.busy ? 'Refreshing…' : 'Refresh now') + '</button></div>';
  if (BANK.err) h += '<div class="tp-err">' + esc(BANK.err) + '</div>';
  var berr = ((d && d.errors) || []).filter(function (e) { return !/recommended range|may be capped/i.test(String(e)); }); /* a notice about long history pulls, not a problem */
  if (berr.length) h += '<div class="tp-err">SimpleFIN: ' + esc(berr.join('; ')) + '</div>';
  if (d && d.accounts) h += '<label class="tp-label">Match each bank account to Tally</label>' + d.accounts.map(function (a) { var cur = mp[a.id] != null ? mp[a.id] : ''; return '<div class="bkrow"><span><b>' + esc(a.name) + '</b><span class="small muted">' + esc(a.conn) + ' · ' + money(a.bal, 1) + '</span></span><select class="tp-input" data-bkmap="' + esc(a.id) + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === cur ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></div>'; }).join('') + '<button class="tp-btn tp-sm mt" data-act="bankMapSave">Save matches</button>';
  if (CLOUD.on()) h += '<div class="tp-row static" style="padding-left:0;padding-right:0"><span class="tp-t"><b>Older history</b><span>' + (b.histFrom ? 'Purchases go back to ' + shortDate(b.histFrom) + ' (' + parseD(b.histFrom).getFullYear() + '). That’s as far as your banks share.' : 'Bring in up to a year of past purchases, as far back as each bank shares. Run it once.') + '</span></span><button class="tp-btn tp-ghost tp-sm" data-act="bankHistory">' + (b.histFrom ? 'Run again' : 'Bring it in') + '</button></div>';
  h += '<p class="small muted">Checks your bank each time you open or come back to Tally, and when you check in. Banks usually send new transactions about once a day. Purchases come into Spending with a category guess you can change. Card payments and transfers are skipped.</p><button class="tp-btn tp-ghost tp-sm" data-act="bankOff" data-label="Disconnect bank">Disconnect bank</button></div>';
  return h;
}
function bankConnected(j) {
  var old = S.profile.bank || {}, om = old.map || {}, mp = {}; (j.accounts || []).forEach(function (a) { mp[a.id] = om[a.id] != null ? om[a.id] : bankGuessMap(a); });
  S.profile.bank = { on: true, cloud: CLOUD.on(), map: mp, since: old.since || addDays(today(), -30) }; BANK.data = j; lsSet(LS_BANK, j); save(true);
  if (Object.keys(om).length) { BANK.apply(); rerender(); toast('Bank connected. Your matches are kept.'); return; }
  rerender(); toast('Connected ' + (j.accounts || []).length + ' accounts. Check the matches, then Save matches.');
}
/* the claim can succeed even when the phone gives up waiting (the first bank pull is slow), so check before calling it a failure */
function bankCheck(errMsg) {
  TP.busy(true, 'Checking the connection', 'Your banks can take a minute the first time.');
  return BANK.call('get', { force: false }).then(function (j) {
    TP.busy(false);
    if (j.ok && j.connected && j.accounts) return bankConnected(j);
    if (j.ok && j.connected) { var o = S.profile.bank || {}; S.profile.bank = { on: true, cloud: CLOUD.on(), map: o.map || {}, since: o.since || addDays(today(), -30) }; save(true); rerender(); toast('Connected. Tap Refresh now in a minute to load your accounts.'); return; }
    document.getElementById('bk_err').innerHTML = '<div class="tp-err">' + esc(j.error || errMsg || 'Not connected yet') + '</div>';
  }).catch(function () { TP.busy(false); document.getElementById('bk_err').innerHTML = '<div class="tp-err">' + esc(errMsg || 'Couldn’t reach the server') + (CLOUD.on() ? '. Try again in a minute.' : '. Check that the Sheet script is updated and deployed as a new version.') + '</div>'; });
}
ACT.bankConnect = function () {
  var t = val('bk_tok').trim(); if (!t) return;
  TP.busy(true, 'Connecting your banks', 'Claiming the token with SimpleFIN. The first pull can take a minute.');
  BANK.call('claim', { token: t }).then(function (j) {
    TP.busy(false);
    if (!j.ok) { if (/already used/.test(j.error || '')) return bankCheck(j.error); document.getElementById('bk_err').innerHTML = '<div class="tp-err">' + esc(j.error === 'Unknown action' ? 'Update the Sheet script first.' : j.error) + '</div>'; return; }
    if (j.accounts) bankConnected(j); else bankCheck();
  }).catch(function (e) { TP.busy(false); bankCheck(e.message); });
};
ACT.bankMapSave = function () {
  var mp = {}, made = 0, accts = (BANK.data && BANK.data.accounts) || [];
  $all('[data-bkmap]').forEach(function (sel) {
    var id = sel.getAttribute('data-bkmap'), v = sel.value, a = accts.filter(function (x) { return x.id === id; })[0] || { name: 'Account', conn: '' };
    if (v === 'new:loan') { var nl = { id: 'a' + uid(), name: a.name, kind: 'loan', match: '' }; S.accounts.push(nl); v = 'a:' + nl.id; made++; }
    else if (v === 'new:acct') { var nm = a.name, low = (a.name + ' ' + a.conn).toLowerCase(), kind = /saving|reserve|money market|hysa/.test(low) ? 'save' : /401|ira|roth|retire/.test(low) ? 'retire' : /brokerage|invest|stock|robo|etf|crypto|robinhood|fidelity|schwab|vanguard|webull|acorns|betterment|wealthfront/.test(low) ? 'invest' : 'spend', na = { id: 'a' + uid(), name: nm, kind: kind, match: '' }; S.accounts.push(na); v = 'a:' + na.id; made++; }
    else if (v === 'new:card') { var nc = { id: 'k' + uid(), name: a.name, color: 'charcoal', perk: '', use: '', stmtDay: '', dueDay: '', limit: '', match: '' }; S.cards.push(nc); v = 'c:' + nc.id; made++; }
    mp[id] = v;
  });
  if (made) toast('Added ' + made + '. For a new card, open it on the Cards tab to set its statement and due days.'); S.profile.bank.map = mp; save(true); BANK.apply(); toast('Saved. Balances updated from your bank.'); };
ACT.bankHistory = function () {
  TP.busy(true, 'Bringing in older purchases', 'Going back 90 days at a time. This can take a minute.');
  BANK.call('history', { days: 365 }).then(function (j) {
    TP.busy(false);
    if (!j || !j.ok) { toast(j && j.error || 'Couldn’t get older history'); return; }
    if (!j.from) { toast('Your banks didn’t share anything older.'); return; }
    var b = S.profile.bank, added = BANK.importTxns(j, j.from);
    b.histFrom = j.from; b.histAt = new Date().toISOString(); if (!b.since || j.from < b.since) b.since = j.from;
    save(true); rerender(); toast('Added ' + added + ' older purchase' + (added === 1 ? '' : 's') + ', back to ' + shortDate(j.from) + ' ' + parseD(j.from).getFullYear() + '.');
  }).catch(function (e) { TP.busy(false); toast(e.message || 'Couldn’t get older history'); });
};
ACT.bankRefresh = function () { BANK.refresh(true).then(function () { rerender(); if (BANK.err) toast(BANK.err); else if (BANK.data && BANK.data.cached) toast('Nothing new yet. Tally can ask your bank again about 15 minutes after the last pull. A bank you just added in SimpleFIN can take a few minutes to appear.'); }); rerender(); };
ACT.bankOff = function (d, el) { armDelete(el, function () { BANK.call('off').catch(function () {}); S.profile.bank = { on: false }; BANK.data = null; lsDel(LS_BANK); save(true); rerender(); }); };

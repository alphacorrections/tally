/* Tally v2 — pages, flows, actions, boot */
var ACC_VIEW = 'cash', ACC_VIEWS = { cash: { tab: 'Cash', label: 'Spending accounts', kinds: ['spend'] }, save: { tab: 'Savings', label: 'Savings', kinds: ['save'] }, inv: { tab: 'Investing', label: 'Investing + retirement', kinds: ['invest', 'retire'] }, net: { tab: 'Net worth', label: 'Net worth' } };
var VIEW = 'home', NW_RANGE = 'year', CARD_YEAR = null, SAY_OFF = 0, TIP_OFF = 0, WIZ = { step: 1, name: '', how: 'fresh', ws: 1 };
var CK = null, CW = null, INBOX = null, INBOX_ERR = '';
var PLAY = { save: 500, side: 0, cut: 0, apy: 3.75, goal: '', b_amt: 1000, b_fee: 100, b_apr: 4.99, b_mo: 6, b_apy: 3.75, c_amt: 3000, c_apr: 28.49, c_pay: 300 };
var NAV = [{ id: 'home', name: 'Home', icon: 'home' }, { id: 'spending', name: 'Spending', icon: 'chart' }, { id: 'accounts', name: 'Accounts', icon: 'bank' }, { id: 'cards', name: 'Cards', icon: 'card' }, { id: 'bills', name: 'Bills', icon: 'receipt' }, { id: 'checkin', plus: 1 }];
TP.icons.bank = '<path d="M3 9l9-5 9 5M5 9v9M10 9v9M14 9v9M19 9v9M3 20h18"/>';
TP.icons.compass = '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>';
TP.icons.close = '<path d="M6 6l12 12M18 6L6 18"/>';
var CARD_COLORS = { navy: ['#1B3A8A', '#2F6FD6'], gold: ['#B8913A', '#E7CD7C', 1], charcoal: ['#2E3238', '#7D8594'], red: ['#7A1F1F', '#C2453D'], blue: ['#0F3F7A', '#3C7DC4'], green: ['#14513A', '#3FA06E'], purple: ['#3D1E6D', '#8E5BE0'], silver: ['#9AA3AE', '#DCE1E6', 1] };
var CATS = ['Groceries', 'Eating out', 'Gas', 'Travel', 'Shopping', 'Fun', 'Pets', 'Health', 'Venmo / split', 'Other'];
var RWD_CATS = ['Groceries', 'Eating out', 'Gas', 'Travel', 'Shopping', 'Fun'];
/* rewards per category: what you typed on the card, or read from its "what it earns" text */
function parseRewards(t) {
  var r = {}, map = [[/grocer|supermarket|whole foods|market/i, ['Groceries']], [/food|dining|restaurant/i, ['Eating out']], [/\bfood\b/i, ['Groceries']], [/gas|fuel/i, ['Gas']], [/travel|flight|airline|hotel|jetblue|delta|united/i, ['Travel']], [/amazon|online|shopping|retail/i, ['Shopping']], [/entertain|stream|concert|ticket/i, ['Fun']], [/everything|all purchases|other/i, ['*']]];
  String(t || '').split(/[,;\u00b7]/).forEach(function (part) { var m = part.match(/(\d+(?:\.\d+)?)\s*(%|x)/i); if (!m) return; var v = +m[1]; map.forEach(function (k) { if (k[0].test(part)) k[1].forEach(function (c) { if (!(r[c] >= v)) r[c] = v; }); }); });
  return r;
}
function cardRewards(c) { return c.rewards && Object.keys(c.rewards).length ? c.rewards : parseRewards(c.perk); }
function rateFor(c, cat) { var r = cardRewards(c); return r[cat] != null && r[cat] !== '' ? +r[cat] : (r['*'] != null && r['*'] !== '' ? +r['*'] : 0); }
function rewardUnit(c) { return c.runit === 'x' ? 'x' : '%'; }
var GOAL_LBL = { save: ['Target', 'Saved so far'], payoff: ['Balance when you started', 'Still owed'], trip: ['Trip budget', 'Saved so far'] };
var KIND_NAME = { spend: 'Spending', save: 'Savings', invest: 'Investing', retire: 'Retirement', loan: 'Loan' };

/* ---------- helpers ---------- */
function val(id) { var e = document.getElementById(id); return e ? e.value : ''; }
function checked(id) { var e = document.getElementById(id); return !!(e && e.checked); }
function toast(msg) { $all('.toast').forEach(function (o) { o.remove(); }); var t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg; document.body.appendChild(t); t.addEventListener('click', function () { t.remove(); }); setTimeout(function () { t.remove(); }, Math.max(2800, Math.min(12000, String(msg || '').length * 70))); }
function byId(list, id) { return list.filter(function (x) { return x.id === id; })[0] || null; }
function moneyField(id, label, v, hint) {
  return '<div><label class="tp-label" for="' + id + '">' + esc(label) + '</label><div class="money"><input class="tp-input" id="' + id + '" inputmode="decimal" autocomplete="off" value="' + (v || v === 0 ? esc(v) : '') + '" placeholder="0"></div>' + (hint ? '<div class="small muted" style="margin-top:3px">' + esc(hint) + '</div>' : '') + '</div>';
}
function textField(id, label, v, ph, type) {
  return '<div><label class="tp-label" for="' + id + '">' + esc(label) + '</label><input class="tp-input" id="' + id + '" type="' + (type || 'text') + '" value="' + esc(v == null ? '' : v) + '" placeholder="' + esc(ph || '') + '"></div>';
}
function seg(id, opts, cur) { return '<div class="seg" data-seg="' + id + '">' + opts.map(function (o) { return '<button type="button" data-act="seg" data-id="' + id + '" data-v="' + esc(o[0]) + '" class="' + (String(cur) === String(o[0]) ? 'on' : '') + '">' + esc(o[1]) + '</button>'; }).join('') + '</div><input type="hidden" id="' + id + '" value="' + esc(cur) + '">'; }
function dayGrid(id, cur, other) {
  var h = '<div class="daygrid" data-grid="' + id + '">';
  for (var d = 1; d <= 31; d++) h += '<button type="button" data-act="day" data-id="' + id + '" data-v="' + d + '" aria-label="Day ' + d + '" class="' + (+cur === d ? 'on' : (+other === d ? 'other' : '')) + '">' + d + '</button>';
  return h + '</div><input type="hidden" id="' + id + '" value="' + esc(cur || '') + '">';
}
function sheet(html) {
  closeSheet();
  var s = document.createElement('div'); s.className = 'tp-sheet'; s.id = 'sheet';
  s.innerHTML = '<div class="tp-sx" role="dialog" aria-modal="true">' + html + '</div>';
  s.addEventListener('click', function (e) { if (e.target === s) closeSheet(); });
  document.body.appendChild(s);
}
function closeSheet() { var s = document.getElementById('sheet'); if (s) s.remove(); }
function sxHead(title, step, of) {
  return '<div class="sxhead"><button class="ibtn" data-act="close" aria-label="Close">' + TP.svg('close') + '</button>' + (of ? '<span class="stepdots">' + Array.apply(null, Array(of)).map(function (_, i) { return '<i class="' + (i < step ? 'on' : '') + '"></i>'; }).join('') + '</span><span class="small muted">' + step + ' of ' + of + '</span>' : '<span class="grow"></span>') + '</div><h3>' + esc(title) + '</h3>';
}
function pillDays(n, paid) {
  if (paid) return '<span class="tp-pill tp-ok">Paid</span>';
  if (n < 0) return '<span class="tp-pill tp-bad">' + (-n) + (n === -1 ? ' day ago' : ' days ago') + '</span>';
  if (n === 0) return '<span class="tp-pill tp-bad">Today</span>';
  if (n <= 3) return '<span class="tp-pill tp-warn">In ' + n + (n === 1 ? ' day' : ' days') + '</span>';
  return '<span class="tp-pill tp-plain">In ' + n + ' days</span>';
}
function dateBox(d) { var x = parseD(d), n = daysBetween(today(), d); return '<span class="datebox"><b>' + x.getDate() + '</b>' + (n < 7 && n >= 0 ? DOW[x.getDay()] : MON[x.getMonth()]) + '</span>'; }
function cardFace(c) { var k = CARD_COLORS[c.color] || CARD_COLORS.charcoal; return { style: 'background:linear-gradient(120deg,' + k[0] + ',' + k[1] + ')', lt: !!k[2] }; }
function ring(pct, size) { size = size || 62; var r = size / 2 - 5, C = 2 * Math.PI * r, f = Math.max(0, Math.min(100, pct)) / 100 * C; return '<svg class="ring" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" aria-hidden="true"><circle class="bgc" cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '"/><circle class="fg" cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" stroke-dasharray="' + f.toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')"/></svg>'; }
function firstGoal() { return S.goals.filter(function (g) { return g.kind === 'save'; })[0] || null; }
function goalLine(g) {
  if (goalPct(g) >= 100) return 'Done.';
  var pace = goalPace(g), rp = g.acct ? Math.max(0, recentPace(g.acct, 180)) : null, fin = goalFinish(g);
  if (fin) { var fd = parseD(fin.date); return money(+g.monthly) + '/mo · ' + (g.kind === 'payoff' ? 'paid off' : 'done') + ' around ' + MON[fd.getMonth()] + ' ' + fd.getFullYear() + (fin.atDue ? '. ' + money(fin.atDue) + ' still left on ' + shortDate(g.due) + '.' : '.'); }
  if (g.due && pace != null) return money(pace) + '/mo makes ' + MON[parseD(g.due).getMonth()] + ' ' + parseD(g.due).getFullYear() + (rp != null ? '. Lately ' + money(rp) + '/mo.' : '.');
  return rp != null ? 'Lately ' + money(rp) + ' a month.' : '';
}
function syncLine() { var l = lastSnap(); return (l ? 'Balances as of ' + shortDate(l.date) : 'No balances yet') + (Sync.on() ? '' : ' · this device only'); }
function paidFromField(id, cur) {
  var accts = S.accounts.filter(function (a) { return !a.closed && (a.kind === 'spend' || a.kind === 'save'); }).map(function (a) { return a.name; });
  var cards = S.cards.filter(function (c) { return !c.off; }).map(function (c) { return c.name; });
  var known = accts.concat(cards).some(function (n) { return n === cur; });
  var opt = function (n) { return '<option value="' + esc(n) + '"' + (n === cur ? ' selected' : '') + '>' + esc(n) + '</option>'; };
  return '<div><label class="tp-label" for="' + id + '">Paid from</label><select class="tp-input" id="' + id + '"><option value="">Not set</option>' +
    (accts.length ? '<optgroup label="Accounts">' + accts.map(opt).join('') + '</optgroup>' : '') +
    (cards.length ? '<optgroup label="Cards">' + cards.map(opt).join('') + '</optgroup>' : '') +
    (cur && !known ? '<optgroup label="Saved before">' + opt(cur) + '</optgroup>' : '') + '</select></div>';
}
function limitUse() { var o = 0, l = 0; S.cards.forEach(function (c) { if (!c.off && +c.limit) { o += cardBal(c); l += +c.limit; } }); return l ? Math.round(o / l * 100) : null; }
function nextYearly(b, td) { if (!b.month) return null; var y = +td.slice(0, 4), d = ymd(clampDay(y, b.month - 1, +b.day || 1)); return d < td ? ymd(clampDay(y + 1, b.month - 1, +b.day || 1)) : d; }
function nextDueDate(dueDay, from) { if (!dueDay) return null; var f = parseD(from), d = ymd(clampDay(f.getFullYear(), f.getMonth(), +dueDay)); return d < from ? ymd(clampDay(f.getFullYear(), f.getMonth() + 1, +dueDay)) : d; }
function stmtFor(cardId, due) { if (!due) return null; return (S.statements[due.slice(0, 7)] || {})[cardId] || null; }
function setStmt(cardId, due, amt) { var ym = due.slice(0, 7); S.statements[ym] = S.statements[ym] || {}; var st = S.statements[ym][cardId] || { st: '' }; st.amt = r2(amt); S.statements[ym][cardId] = st; }
function setStmtPlanWarn() { var w = document.getElementById('st_warn'); if (!w) return; var a = num(val('st_amt')), pl = val('st_plan').trim(); w.textContent = pl !== '' && num(pl) < a ? 'Paying ' + money(a - num(pl), 1) + ' less than the statement. That part carries over and usually gets charged interest, unless the card has a 0% promo.' : ''; }
function cycleLine(c) {
  var td = today(), lc = cardLastClose(c, td); if (!lc) return '';
  var ch = chargesSince(c, lc); if (!ch.length) return '';
  var cy = cardCycleFor(c, addDays(lc, 1));
  return '<button class="ccstmt cyc" data-act="go" data-a="spending"><span>Logged since ' + shortDate(lc) + ' \u00b7 on the statement closing ' + shortDate(cy.close) + ', due ' + shortDate(cy.due) + '</span><b>' + money(sumAmt(ch), 1) + '</b></button>';
}
var QA = null;
function srcList() {
  var out = [];
  S.cards.filter(function (c) { return !c.off; }).forEach(function (c) { var k = CARD_COLORS[c.color] || CARD_COLORS.charcoal; out.push({ id: 'c:' + c.id, name: c.name, dot: 'linear-gradient(120deg,' + k[0] + ',' + k[1] + ')' }); });
  S.accounts.filter(function (a) { return !a.closed && (a.kind === 'spend' || a.kind === 'save'); }).forEach(function (a) { out.push({ id: 'a:' + a.id, name: a.name, dot: 'var(--tp-ink3)' }); });
  return out;
}
function srcName(id) { var x = srcList().filter(function (o) { return o.id === id; })[0]; if (x) return x.name; var k = id.slice(2), c = byId(S.cards, k) || byId(S.accounts, k); return c ? c.name : 'Unknown'; }
function qaSheet() {
  var q = QA, srcs = srcList();
  var h = '<div class="sxhead"><button class="ibtn" data-act="close" aria-label="Close">' + TP.svg('close') + '</button><span class="grow"></span><button class="pillbtn" data-act="checkinStart">Weekly check-in</button></div><h3>' + (q.id ? 'Edit purchase' : 'Log a purchase') + '</h3>' + (typeof qaTogQuick === 'function' ? qaTogQuick(q) : '') +
    '<div class="money qamt"><input class="tp-input" id="qa_amt" inputmode="decimal" placeholder="0.00" value="' + esc(q.amt || '') + '" aria-label="Amount"></div>' +
    '<label class="tp-label">Category</label><div class="chips">' + CATS.map(function (c) { return '<button class="chip' + (q.cat === c ? ' on' : '') + '" data-act="qaCat" data-a="' + esc(c) + '" aria-pressed="' + (q.cat === c) + '">' + c + '</button>'; }).join('') + '</div>' +
    '<div class="flex" style="justify-content:space-between;align-items:center;margin-top:14px"><label class="tp-label" style="margin:0">Paid with</label><button class="pillbtn sm" data-act="qaRw" aria-expanded="' + !!q.showR + '">' + (q.showR ? 'Hide rewards' : 'Best card' + (q.cat ? ' for ' + q.cat.toLowerCase() : '') + ' \u2191') + '</button></div>' + (q.showR ? rewardsPanel(q) : '') +
    (srcs.length ? '<div class="chips qsrc" style="margin-top:6px">' + srcs.map(function (o) { var c = o.id.indexOf('c:') === 0 ? byId(S.cards, o.id.slice(2)) : null, rt = c && q.cat ? rateFor(c, q.cat) : 0; return '<button class="chip' + (q.src === o.id ? ' on' : '') + '" data-act="qaSrc" data-a="' + o.id + '" aria-pressed="' + (q.src === o.id) + '"><i style="background:' + o.dot + '"></i>' + esc(o.name) + (rt ? '<em class="rt">' + rt + rewardUnit(c) + '</em>' : '') + '</button>'; }).join('') + '</div>' : '<p class="small muted">Add a card or account first.</p>') +
    (typeof SH !== 'undefined' && SH.on() && SH.doc && shLive('people').length ? '<label class="tp-opt mt"><input type="checkbox" id="qa_tog" ' + (q.together ? 'checked' : '') + ' data-act="qaTog"><span><b>Together expense</b><span>Split it with ' + esc(shThem().name) + ' so it shows up in Together to be paid back.</span></span></label>' +
      '<div id="qa_togbox"' + (q.together ? '' : ' hidden') + '>' + seg('qs_split', [['half', '50/50'], ['pct', 'Custom'], ['other', 'All theirs']], q.split || 'half') + '<div id="qs_pctbox"' + (q.split === 'pct' ? '' : ' hidden') + '>' + textField('qs_pct', 'Your share, %', q.pct || 50, '50', 'number') + '</div></div>' : '') +
    '<div class="fgrid">' + textField('qa_note', 'Note (optional)', q.note || '', 'e.g. Market Basket') + textField('qa_date', 'Date', q.date || today(), '', 'date') + '</div><div id="qa_where" class="small muted" style="margin-top:8px"></div><div id="qa_err"></div>' +
    '<div class="acts">' + (q.id ? '<button class="tp-btn tp-danger" data-act="qaDel" data-id="' + q.id + '" data-label="Delete">Delete</button>' : '') + '<button class="tp-btn" data-act="qaSave">' + (q.id ? 'Save' : 'Log it') + '</button></div>';
  sheet(h); qaWhere();
  if (!q.id) setTimeout(function () { var i = document.getElementById('qa_amt'); if (i) i.focus(); }, 60);
}
function qaKeep() { if (!QA) return; QA.amt = val('qa_amt'); QA.note = val('qa_note'); QA.date = val('qa_date') || today(); if (document.getElementById('qa_tog')) { QA.together = checked('qa_tog'); QA.split = val('qs_split') || 'half'; QA.pct = val('qs_pct'); } }
function rewardsPanel(q) {
  var cards = S.cards.filter(function (c) { return !c.off; }); if (!cards.length) return '';
  var h = '<div class="rwpanel">';
  if (q.cat && RWD_CATS.concat(['Pets', 'Health', 'Venmo / split', 'Other']).indexOf(q.cat) >= 0) {
    var list = cards.map(function (c) { return { c: c, r: rateFor(c, q.cat) }; }).sort(function (a, b) { return b.r - a.r; }), best = list[0] ? list[0].r : 0;
    h += '<div class="small muted" style="margin-bottom:6px">Best for ' + esc(q.cat.toLowerCase()) + '</div>' + list.map(function (x) { return '<button class="rwrow' + (x.r === best && best > 0 ? ' best' : '') + '" data-act="qaSrc" data-a="c:' + x.c.id + '"><i style="background:linear-gradient(120deg,' + (CARD_COLORS[x.c.color] || CARD_COLORS.charcoal)[0] + ',' + (CARD_COLORS[x.c.color] || CARD_COLORS.charcoal)[1] + ')"></i><span>' + esc(x.c.name) + '</span><b>' + (x.r ? x.r + rewardUnit(x.c) : '\u2014') + '</b></button>'; }).join('');
  } else h += '<div class="small muted" style="margin-bottom:6px">Pick a category to rank your cards. What each one earns:</div>';
  h += '<div class="rwall">' + cards.map(function (c) { var r = cardRewards(c), top = Object.keys(r).filter(function (k) { return k !== '*'; }).sort(function (a, b) { return r[b] - r[a]; }).slice(0, 3); return '<div><b>' + esc(c.name) + '</b><span>' + esc(top.map(function (k) { return r[k] + rewardUnit(c) + ' ' + k.toLowerCase(); }).concat(r['*'] ? [r['*'] + rewardUnit(c) + ' everything else'] : []).join(' \u00b7 ') || c.perk || 'Add rewards on the card') + '</span></div>'; }).join('') + '</div>';
  return h + '</div>';
}
function qaWhere() {
  var el = document.getElementById('qa_where'); if (!el || !QA || !QA.src) return;
  var k = QA.src.slice(2), d = val('qa_date') || today();
  if (QA.src.indexOf('c:') === 0) { var c = byId(S.cards, k), cy = c && cardCycleFor(c, d); el.textContent = cy && cy.close ? 'Lands on the ' + c.name + ' statement closing ' + shortDate(cy.close) + (cy.due ? ', due ' + shortDate(cy.due) : '') + '.' : ''; }
  else { var a = byId(S.accounts, k); el.textContent = a ? 'Comes out of ' + a.name + ' (' + money(acctBal(a.id)) + ' now).' : ''; }
}
function spendIn(from, to) { return (S.txns || []).filter(function (x) { return x.date >= from && x.date <= to; }); }
/* ---------- Home: spending vs. your limit ---------- */
var HV = { per: 'week' };
function limitHero() {
  var L = spendLimit(), td = today(), wk = HV.per === 'week';
  var from = wk ? weekStartOf(td) : monthStart(td), to = wk ? addDays(from, 6) : monthEnd(td);
  var lim = wk ? L.week : L.month, spent = sumAmt(everyday(from, td)), days = daysBetween(from, to) + 1, gone = daysBetween(from, td) + 1, left = days - gone + 1;
  var tog = '<div class="seg mini">' + [['week', 'Week'], ['month', 'Month']].map(function (x) { return '<button class="' + (HV.per === x[0] ? 'on' : '') + '" data-act="hvPer" data-a="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
  var h = '<div class="glass hero tp-rise"><span class="shine"></span><div class="flex" style="justify-content:space-between;align-items:center"><span class="label">' + (wk ? 'Spent this week' : 'Spent in ' + MONTHS[parseD(td).getMonth()]) + '</span>' + tog + '</div>';
  var why = '<details class="hwhy"' + (L.ok ? '' : ' open') + '><summary>Where the limit comes from</summary><div class="hrows">' +
    (L.custom ? '<p style="margin-top:0">You set your own: ' + money(L.custom) + ' a week. Worked out from your money it would be ' + money(L.autoLimit * 12 / 52) + '.</p>' : '') +
    '<div><span>Take-home pay a month' + (L.auto ? ' (after ' + money(L.auto) + ' auto-saved)' : '') + '</span><b>' + money(L.pay) + '</b></div>' +
    (L.other ? '<div><span>Other income</span><b class="up">+' + money(L.other) + '</b></div>' : '') +
    '<div><span>Bills</span><b>−' + money(L.bills) + '</b></div>' +
    L.goals.map(function (g) { return '<div><span>Goal: ' + esc(g.name) + (g.due ? ' (by ' + MON[parseD(g.due).getMonth()] + ' ' + parseD(g.due).getFullYear() + ')' : '') + '</span><b>−' + money(g.amt) + '</b></div>'; }).join('') +
    (L.autoCovers ? '<div><span>Your auto-save already covers</span><b class="up">+' + money(L.autoCovers) + '</b></div>' : '') +
    '<div class="tot"><span>For everyday spending</span><b>' + money(L.autoLimit) + '/mo</b></div>' +
    (L.autoLimit > 0 ? '<p>That’s ' + money(L.autoLimit * 12 / 52) + ' a week.' : '<p><b>Bills and goals come to ' + money(-L.autoLimit) + ' a month more than you bring home.</b> Push a goal’s date out, lower a target, or set your own limit.') +
    ' “Spent” is every purchase from your cards and accounts, from your bank and ones you logged, except bills (already counted above). Card payments and transfers aren’t spending.</p>' +
    '<div class="flex mt"><button class="pillbtn" data-act="limitEdit">' + (L.custom ? 'Change my limit' : 'Set my own limit') + '</button>' + (L.goals.length ? '<button class="pillbtn" data-act="go" data-a="goals">Goals</button>' : '') + '<button class="pillbtn" data-act="go" data-a="spending">See spending</button></div></div></details>';
  if (!L.ok) return h + '<div class="big" data-count="' + spent + '">' + money(spent) + '</div><div class="heroSub">' + (L.inc > 0 ? 'No room for a limit yet: your bills and goals need more than your pay. See why below.' : 'Set your payday to get a spending limit from your pay, bills, and goals.') + '</div>' + (L.inc > 0 ? why : '<div class="flex mt"><button class="pillbtn" data-act="payEdit">Set payday</button><button class="pillbtn" data-act="limitEdit">Set my own limit</button></div>') + '</div>';
  var pct = lim > 0 ? spent / lim * 100 : 0, pace = lim * gone / days, over = spent > lim, ahead = spent - pace;
  h += '<div class="flex" style="align-items:baseline;gap:10px;flex-wrap:wrap"><div class="big" data-count="' + spent + '">' + money(spent) + '</div><span class="of">of ' + money(lim) + '</span></div>';
  h += '<div class="pmeter"><span class="bar"><i style="width:' + Math.min(100, pct).toFixed(1) + '%' + (over ? ';background:var(--bad)' : '') + '"></i><s style="left:' + Math.min(100, pace / lim * 100).toFixed(1) + '%" title="Where you’d be at an even pace"></s></span>' +
    '<div class="pm"><span><b>' + Math.round(pct) + '%</b> used · ' + (over ? '<b>' + money(spent - lim) + '</b> over' : left + ' day' + (left === 1 ? '' : 's') + ' left') + '</span><span>' + (Math.abs(ahead) < lim * 0.04 ? 'right on pace' : ahead > 0 ? money(ahead) + ' ahead of pace' : money(-ahead) + ' under pace') + '</span></div></div>';
  h += '<div class="heroSub" style="margin-top:8px">' + (over ? 'Over the limit for the ' + (wk ? 'week' : 'month') + '.' : 'About <b>' + money((lim - spent) / Math.max(1, left)) + ' a day</b> keeps you on track.') + '</div>';
  h += why + '</div>';
  return h;
}

/* ---------- spending dashboard: everything from your banks and what you logged ---------- */
var SPV = { range: 'month', src: 'all', cat: '', more: 0 };
function monthStart(d) { return d.slice(0, 8) + '01'; }
function monthEnd(d) { var x = parseD(d); return ymd(new Date(x.getFullYear(), x.getMonth() + 1, 0)); }
function addMonths(d, n) { var x = parseD(d); return ymd(new Date(x.getFullYear(), x.getMonth() + n, 1)); }
/* the range on screen and the stretch it's compared with */
function spRanges(td) {
  var ms = monthStart(td), day = parseD(td).getDate();
  var lastS = addMonths(td, -1), lastE = monthEnd(lastS);
  var prevSameDay = ymd(new Date(parseD(lastS).getFullYear(), parseD(lastS).getMonth(), Math.min(day, parseD(lastE).getDate())));
  var span = function (n) { return [monthStart(addMonths(td, -(n - 1))), td, monthStart(addMonths(td, -(2 * n - 1))), addDays(monthStart(addMonths(td, -(n - 1))), -1)]; };
  return {
    month: { from: ms, to: td, pf: lastS, pt: prevSameDay, name: MONTHS[parseD(td).getMonth()], vs: 'same point last month', months: 6 },
    last: { from: lastS, to: lastE, pf: addMonths(td, -2), pt: addDays(lastS, -1), name: MONTHS[parseD(lastS).getMonth()], vs: MONTHS[parseD(addMonths(td, -2)).getMonth()], months: 6 },
    m3: (function () { var s = span(3); return { from: s[0], to: s[1], pf: s[2], pt: s[3], name: 'Last 3 months', vs: 'the 3 before', months: 6 }; })(),
    m6: (function () { var s = span(6); return { from: s[0], to: s[1], pf: s[2], pt: s[3], name: 'Last 6 months', vs: 'the 6 before', months: 6 }; })(),
    y: (function () { var s = span(12); return { from: s[0], to: s[1], pf: s[2], pt: s[3], name: 'Last 12 months', vs: 'the year before', months: 12 }; })()
  };
}
/* the first day purchases come from your bank; before it, only what you logged by hand */
function bankFrom() { var b = S.profile.bank, m = null; if (!b || !b.on) return null; (S.txns || []).forEach(function (x) { if (x.ext && (!m || x.date < m)) m = x.date; }); return m; }
function spFilter(list) { return list.filter(function (x) { return (SPV.src === 'all' || x.src === SPV.src) && (!SPV.cat || (x.cat || 'Other') === SPV.cat); }); }
/* purchases saved before 2026.12.28 from a credit union kept "Db - 12-22-2026," in front of the shop: leave it off, so
   the same shop reads (and groups) the same every time. Nothing saved is changed. */
function spMerchant(x) { return String(x.note || x.cat || 'Purchase').replace(/\s*\(shared\)$/, '').replace(/^Db - [\dXx]{1,2}-[\dXx]{1,2}-\d{4},\s*(?=\S)/i, '').trim(); }
/* the bank's own line for a purchase, while the bank still lists it */
var _rawIx = { at: null, map: {} };
function bankRaw(ext) {
  var d = typeof BANK !== 'undefined' ? BANK.data : null; if (!d || !d.accounts) return '';
  if (_rawIx.at !== d) { _rawIx = { at: d, map: {} }; d.accounts.forEach(function (a) { (a.txns || []).forEach(function (t) { _rawIx.map[a.id + ':' + t.id] = t.desc; }); }); }
  return _rawIx.map[ext] || '';
}
/* what to show for a purchase or a bill: the saved name without the bank's plumbing words. For display only. */
function billShow(n) { return String(n || '').replace(/^Electronic (Withdrawal|Deposit)\s*-?\s*(?=\S)/i, ''); }
function showNote(x) {
  var n = spMerchant(x);
  if (/^withdrawal$/i.test(n) && x.ext) { var raw = bankRaw(x.ext); if (raw && cuShop(raw)) n = cleanDesc(raw); } /* the shop was cut off when this was saved */
  return billShow(n.replace(/^Withdrawal Atm$/i, 'ATM withdrawal'));
}
function byKey(list, fn) { var o = {}; list.forEach(function (x) { var k = fn(x); o[k] = r2((o[k] || 0) + (+x.amt || 0)); }); return o; }
function monthsBack(td, n) { var out = []; for (var i = n - 1; i >= 0; i--) out.push(addMonths(td, -i)); return out; }
/* one series of monthly bars: thin, rounded tops, the value of the picked month labeled */
function spBars(months, sums, on) {
  var W = 340, H = 132, T = 22, B = 22, n = months.length, gap = 6, bw = (W - gap * (n - 1)) / n, mx = Math.max.apply(null, months.map(function (m) { return sums[m] || 0; }).concat([1]));
  var g = '';
  months.forEach(function (m, i) {
    var v = sums[m] || 0, h = Math.max(v > 0 ? 3 : 0, (v / mx) * (H - T - B)), x = i * (bw + gap), y = H - B - h, sel = m === on, d = parseD(m), cv = bankFrom(), part = !!(cv && m < cv);
    g += '<g class="sb' + (sel ? ' on' : '') + (part ? ' part' : '') + '"><title>' + MONTHS[d.getMonth()] + ' ' + d.getFullYear() + ': ' + money(v) + '</title>' +
      '<rect class="hit" x="' + x.toFixed(1) + '" y="0" width="' + bw.toFixed(1) + '" height="' + H + '"/>' +
      (h ? '<path d="M' + x.toFixed(1) + ' ' + (H - B) + 'V' + (y + 4).toFixed(1) + 'q0 -4 4 -4h' + (bw - 8).toFixed(1) + 'q4 0 4 4V' + (H - B) + 'z"/>' : '') +
      '<text class="xl" x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + MON[d.getMonth()] + '</text>' +
      (sel || n <= 6 ? '<text class="vl" x="' + (x + bw / 2).toFixed(1) + '" y="' + (y - 6).toFixed(1) + '" text-anchor="middle">' + moneyK(v) + '</text>' : '') + '</g>';
  });
  var cvb = bankFrom(), anyPart = cvb && months[0] < cvb;
  return '<div class="sbars"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Spending by month">' + '<line class="base" x1="0" x2="' + W + '" y1="' + (H - B) + '" y2="' + (H - B) + '"/>' + g + '</svg></div>';
}
function spark(vals) {
  var mx = Math.max.apply(null, vals.concat([1])), w = 5, gap = 2;
  return '<svg class="spk" viewBox="0 0 ' + (vals.length * (w + gap) - gap) + ' 18" aria-hidden="true">' + vals.map(function (v, i) { var h = v > 0 ? Math.max(2, v / mx * 18) : 1; return '<rect x="' + i * (w + gap) + '" y="' + (18 - h).toFixed(1) + '" width="' + w + '" height="' + h.toFixed(1) + '" rx="1.5"' + (i === vals.length - 1 ? ' class="last"' : '') + '/>'; }).join('') + '</svg>';
}
function deltaTxt(cur, prev) {
  if (!prev && !cur) return '';
  if (!prev) return '<span class="dlt">new</span>';
  var d = cur - prev, pc = Math.round(d / prev * 100);
  if (Math.abs(d) < 1) return '<span class="dlt">same</span>';
  return '<span class="dlt ' + (d > 0 ? 'more' : 'less') + '">' + (d > 0 ? '▲ ' : '▼ ') + money(Math.abs(d)) + (Math.abs(pc) < 1000 ? ' (' + Math.abs(pc) + '%)' : '') + '</span>';
}
/* tips worked out from the purchases on screen */
function spendTips(R, cur, prev, all) {
  var out = [], td = today(), tot = sumAmt(cur);
  if (!cur.length) return out;
  /* pace this month */
  if (SPV.range === 'month' && !SPV.cat) {
    var dm = parseD(td).getDate(), dim = parseD(monthEnd(td)).getDate(), lastTot = sumAmt(spFilter(spendIn(addMonths(td, -1), monthEnd(addMonths(td, -1)))));
    var cv0 = bankFrom(); if (cv0 && cv0 > addMonths(td, -1)) lastTot = 0;
    if (dm >= 5 && lastTot > 0) { var pace = tot / dm * dim; out.push({ i: 'trend', t: 'On pace for about ' + money(pace) + ' this month', s: (pace > lastTot * 1.08 ? money(pace - lastTot) + ' more than ' : pace < lastTot * 0.92 ? money(lastTot - pace) + ' less than ' : 'About the same as ') + MONTHS[parseD(addMonths(td, -1)).getMonth()] + ' (' + money(lastTot) + ').' }); }
  }
  /* biggest jump by category */
  var cv = bankFrom(), prevOk = !cv || cv <= R.pf;
  var cc = byKey(cur, function (x) { return x.cat || 'Other'; }), pc = prevOk ? byKey(prev, function (x) { return x.cat || 'Other'; }) : {}, jump = null;
  Object.keys(cc).forEach(function (k) { var d = cc[k] - (pc[k] || 0); if (pc[k] && d >= Math.max(40, pc[k] * 0.25) && (!jump || d > jump.d)) jump = { k: k, d: d }; });
  if (jump) out.push({ i: 'bell', t: jump.k + ' is up ' + money(jump.d), s: money(cc[jump.k]) + ' vs ' + money(pc[jump.k]) + ' (' + R.vs + ').', cat: jump.k });
  /* rewards left on the table: the best card for each category vs the one used */
  var cards = S.cards.filter(function (c) { return !c.off; });
  if (cards.length) {
    var miss = {};
    cur.forEach(function (x) {
      var cat = x.cat || 'Other'; if (RWD_CATS.indexOf(cat) < 0) return;
      var best = null; cards.forEach(function (c) { var r = rateFor(c, cat); if (r > 0 && (!best || r > best.r)) best = { c: c, r: r }; });
      if (!best) return;
      var used = x.src.indexOf('c:') === 0 ? byId(S.cards, x.src.slice(2)) : null, ur = used ? rateFor(used, cat) : 0;
      if (best.r - ur < 1 || (used && used.id === best.c.id)) return;
      var key = cat + '|' + best.c.id; miss[key] = miss[key] || { cat: cat, card: best.c, amt: 0, extra: 0 };
      miss[key].amt += +x.amt || 0; miss[key].extra += (+x.amt || 0) * (best.r - ur) / 100;
    });
    var mb = Object.keys(miss).map(function (k) { return miss[k]; }).sort(function (a, b) { return b.extra - a.extra; })[0];
    if (mb && mb.extra >= 3) out.push({ i: 'card', t: 'Use ' + mb.card.name + ' for ' + mb.cat.toLowerCase(), s: money(mb.amt) + ' of ' + mb.cat.toLowerCase() + ' went on other cards or debit. ' + mb.card.name + ' would have earned about ' + money(mb.extra, 1) + ' more' + ((mb.card.runit || '%') === 'x' ? ' (points at about 1¢ each)' : '') + '.' });
  }
  /* charges that repeat on a schedule but aren't in Bills */
  var subs = typeof recurring === 'function' ? recurring().filter(function (r) { return !r.bill && !(S.profile.cancelled || {})[r.key]; }) : [];
  if (subs.length) out.push({ i: 'receipt', t: subs.length === 1 ? subs[0].name + ' repeats ' + subs[0].F.label + ' and isn’t in Bills' : subs.length + ' repeating charges aren’t in your Bills', s: subs.slice(0, 3).map(function (x) { return x.name + ' ' + money(x.amt, 1); }).join(' · ') + '. Add them so your limit and forecast count them.', act: 'goSmart' });
  /* small stuff adds up */
  var small = cur.filter(function (x) { return +x.amt < 10; });
  if (small.length >= 8 && sumAmt(small) >= 60) out.push({ i: 'spark', t: small.length + ' purchases under $10 added up to ' + money(sumAmt(small)), s: 'Coffee, snacks, app charges. Easy to miss one at a time.' });
  /* eating out share */
  var eo = cc['Eating out'] || 0;
  if (!SPV.cat && tot > 0 && eo / tot > 0.25 && eo > 150) out.push({ i: 'bulb', t: 'Eating out is ' + Math.round(eo / tot * 100) + '% of your spending', s: 'Trimming it by a quarter frees about ' + money(eo / 4) + ' ' + (SPV.range === 'month' || SPV.range === 'last' ? 'a month' : 'over this stretch') + '.', cat: 'Eating out' });
  return out.slice(0, 5);
}
function spendingPage() {
  var td = today(), R = spRanges(td)[SPV.range] || spRanges(td).month, h = topBar('Spending', 'From your banks and what you logged', 'home');
  var all = S.txns || [], cur = spFilter(spendIn(R.from, R.to)).sort(function (a, b) { return (b.at || b.date) < (a.at || a.date) ? -1 : 1; }), prev = spFilter(spendIn(R.pf, R.pt)), tot = sumAmt(cur), ptot = sumAmt(prev);
  /* controls */
  h += '<div class="chips spchips">' + [['month', 'This month'], ['last', 'Last month'], ['m3', '3 months'], ['m6', '6 months'], ['y', 'Year']].map(function (x) { return '<button class="chip' + (SPV.range === x[0] ? ' on' : '') + '" data-act="spSet" data-k="range" data-a="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
  var yr = spendIn(monthStart(addMonths(td, -11)), td), srcs = byKey(yr, function (x) { return x.backOf ? x.psrc : x.src; }), sids = Object.keys(srcs).sort(function (a, b) { return srcs[b] - srcs[a]; });
  var bankSrc = {}; yr.forEach(function (x) { if (x.ext || x.bank) bankSrc[x.src] = 1; });
  if (sids.length > 1) h += '<div class="chips spchips scrollx">' + [['all', 'All accounts']].concat(sids.map(function (s) { return [s, srcName(s)]; })).map(function (x) { return '<button class="chip' + (SPV.src === x[0] ? ' on' : '') + '" data-act="spSet" data-k="src" data-a="' + esc(x[0]) + '">' + (bankSrc[x[0]] ? '<span class="bkdot" title="Linked bank"></span>' : '') + esc(x[1]) + '</button>'; }).join('') + '</div>';
  if (SPV.cat) h += '<div class="flex" style="margin:-2px 0 10px"><span class="tp-pill">' + esc(SPV.cat) + '</span><button class="chip" data-act="spSet" data-k="cat" data-a="">Show all categories</button></div>';
  /* hero */
  var days = Math.max(1, daysBetween(R.from, R.to < td ? R.to : td) + 1), nBank = cur.filter(function (x) { return x.ext || x.bank; }).length, nP = cur.filter(function (x) { return !x.backOf; }).length;
  var cov = bankFrom(), prevPartial = cov && cov > R.pf, curPartial = cov && cov > R.from;
  if (prevPartial) ptot = 0;
  h += '<div class="glass hero tp-rise"><span class="label">' + esc(R.name) + (SPV.cat ? ' · ' + esc(SPV.cat) : '') + (SPV.src !== 'all' ? ' · ' + esc(srcName(SPV.src)) : '') + '</span><div class="big" style="font-size:52px" data-count="' + tot + '">' + money(tot) + '</div>' +
    '<div class="heroSub">' + (!prevPartial && (ptot || tot) ? deltaTxt(tot, ptot) + ' vs ' + esc(R.vs) + ' · ' : '') + 'about ' + money(tot / days * 7) + ' a week</div>' +
    (SPV.range === 'month' && SPV.src === 'all' && !SPV.cat && spendLimit().ok ? (function () { var L = spendLimit(), sp = sumAmt(everyday(R.from, R.to)); return '<div class="pmeter"><span class="bar"><i style="width:' + Math.min(100, sp / L.month * 100).toFixed(1) + '%' + (sp > L.month ? ';background:var(--bad)' : '') + '"></i></span><div class="pm"><span>Not counting bills: <b>' + money(sp) + '</b></span><span>Limit ' + money(L.month) + '</span></div></div>'; })() : '') + '<div class="heroMath">' + nP + ' purchase' + (nP === 1 ? '' : 's') + (nBank ? ' · ' + nBank + ' from your bank' + (nP - nBank ? ', ' + (nP - nBank) + ' logged by you' : '') : '') + '. Card payments and transfers aren’t counted.</div>' +
    (curPartial || prevPartial ? '<div class="covnote">Bank purchases start ' + shortDate(cov) + ' ' + parseD(cov).getFullYear() + '. Before that, only what you logged' + (prevPartial ? ', so there’s no fair comparison yet' : '') + '.' + (CLOUD.on() && BANK.on() && !(S.profile.bank || {}).histFrom ? ' <button class="pillbtn sm" data-act="bankHistory">Bring in older history</button>' : '') + '</div>' : '') + '</div>';
  if (!all.length) return h + '<div class="glass"><div class="empty">Connect your bank in Settings, or tap <b>+</b> when you buy something. This fills in as purchases come in.</div></div>';
  /* over time */
  var months = monthsBack(td, R.months), mSums = {}; spFilter(spendIn(months[0], td)).forEach(function (x) { var m = monthStart(x.date); mSums[m] = (mSums[m] || 0) + (+x.amt || 0); });
  h += '<div class="tp-sect"><span>By month</span><span class="sp"></span><span class="small muted">' + (SPV.cat ? esc(SPV.cat) : 'All categories') + '</span></div><div class="glass pad">' + spBars(months, mSums, SPV.range === 'last' ? addMonths(td, -1) : monthStart(td)) + (bankFrom() && months[0] < bankFrom() ? '<p class="small muted mb0" style="margin-top:8px">Lighter bars: before your bank history starts (' + shortDate(bankFrom()) + '), so they only count what you logged.</p>' : '') + '</div>';
  /* tips */
  var tips = spendTips(R, cur, prev, spFilter(all));
  if (tips.length) h += '<div class="tp-sect"><span>Tips</span></div><div class="glass">' + tips.map(function (t) {
    var inner = '<span class="tp-tile">' + TP.svg(t.i) + '</span><span class="tp-t"><b>' + esc(t.t) + '</b><span>' + esc(t.s) + '</span></span>';
    return t.cat ? '<button class="tp-row" data-act="spSet" data-k="cat" data-a="' + esc(t.cat) + '">' + inner + '<span class="tp-chev">' + TP.svg('chev') + '</span></button>' : t.act ? '<button class="tp-row" data-act="' + t.act + '">' + inner + '<span class="tp-chev">' + TP.svg('chev') + '</span></button>' : '<div class="tp-row static">' + inner + '</div>';
  }).join('') + '</div>';
  /* categories with their last 6 months */
  if (!SPV.cat && cur.length) {
    var cc = byKey(cur, function (x) { return x.cat || 'Other'; }), pc = byKey(prev, function (x) { return x.cat || 'Other'; }), keys = Object.keys(cc).sort(function (a, b) { return cc[b] - cc[a]; }), mx = cc[keys[0]] || 1;
    var six = monthsBack(td, 6), hist = {}; spFilter(spendIn(six[0], td)).forEach(function (x) { var k = x.cat || 'Other', m = monthStart(x.date); hist[k] = hist[k] || {}; hist[k][m] = (hist[k][m] || 0) + (+x.amt || 0); });
    h += '<div class="tp-sect"><span>By category</span><span class="sp"></span><span class="small muted">tap to filter</span></div><div class="glass">' + keys.map(function (k) {
      return '<button class="tp-row catrow" data-act="spSet" data-k="cat" data-a="' + esc(k) + '"><span class="tp-t"><b>' + esc(k) + ' <em>' + Math.round(cc[k] / tot * 100) + '%</em></b><span class="bar thin"><i style="width:' + (cc[k] / mx * 100).toFixed(1) + '%"></i></span><span>' + deltaTxt(cc[k], pc[k] || 0) + '</span></span>' +
        '<span class="catr"><b>' + money(cc[k]) + '</b>' + spark(six.map(function (m) { return (hist[k] || {})[m] || 0; })) + '</span></button>';
    }).join('') + '</div>';
  }
  /* where it went */
  if (cur.length) {
    var mm = {}, mc = {}; cur.forEach(function (x) { var m = spMerchant(x); mm[m] = (mm[m] || 0) + (+x.amt || 0); mc[m] = (mc[m] || 0) + (x.backOf ? 0 : 1); });
    var top = Object.keys(mm).sort(function (a, b) { return mm[b] - mm[a]; }).slice(0, 6);
    h += '<div class="tp-sect"><span>Top places</span></div><div class="glass pad">' + top.map(function (m) { return '<div class="kv"><span>' + esc(m) + ' <em class="muted">· ' + mc[m] + '×</em></span><b>' + money(mm[m]) + '</b></div>'; }).join('') + '</div>';
  }
  /* purchases */
  cur = cur.filter(function (x) { return !x.backOf; }); if (SPV.sort === 'big') cur = cur.slice().sort(function (a, b) { return backNet(b) - backNet(a); });
  var shown = cur.slice(0, 60 + SPV.more * 100);
  h += '<div class="tp-sect"><span>Purchases · ' + cur.length + '</span><span class="sp"></span><button data-act="spSort">' + (SPV.sort === 'big' ? 'Newest first' : 'Biggest first') + '</button></div><div class="glass">' + (shown.length ? shown.map(function (x) {
    return '<button class="tp-row" data-act="qaEdit" data-id="' + x.id + '">' + dateBox(x.date) + '<span class="tp-t"><b>' + esc(showNote(x)) + '</b><span>' + esc((x.cat || 'Other') + ' · ' + srcName(x.src)) + (x.ext || x.bank ? ' · <i class="bkdot" title="From your bank"></i>bank' : '') + (x.shared ? ' · <span class="togtag">Together</span>' : '') + (x.refund ? ' · <span class="togtag">refund</span>' : '') + backTag(x) + '</span></span><span class="amt">' + money(backNet(x), 1) + '</span></button>';
  }).join('') : '<div class="empty">Nothing here for this filter.</div>') + '</div>';
  if (cur.length > shown.length) h += '<button class="tp-btn tp-ghost tp-block" data-act="spMore">Show more</button>';
  h += '<p class="small muted">Categories are guesses for bank purchases. Tap one to change it; Tally keeps your choice.</p>';
  return h;
}
/* credit score: entered at check-in as "TransUnion/Equifax" (Credit Karma shows both) */
function parseScore(v) { var m = String(v || '').match(/\d{3}/g); if (!m) return null; return { tu: +m[0], eq: m[1] ? +m[1] : null }; }
function scoreSnaps() { return S.snaps.filter(function (s) { return parseScore(s.score); }); }
function scoreBand(n) { return n >= 800 ? 'Excellent' : n >= 740 ? 'Very good' : n >= 670 ? 'Good' : n >= 580 ? 'Fair' : 'Poor'; }
function creditPage() {
  var h = topBar('Credit', 'Your scores and what moves them', 'accounts'), ss = scoreSnaps(), last = ss[ss.length - 1], prev = ss[ss.length - 2];
  if (!last) h += '<div class="glass hero"><span class="label">Credit score</span><div class="heroSub" style="margin-top:8px">No scores yet. Add yours at the next check-in, or here.</div><button class="tp-btn tp-sm mt" data-act="scoreAdd">Add today’s score</button></div>';
  else {
    var a = parseScore(last.score), b = prev ? parseScore(prev.score) : null, d = b ? a.tu - b.tu : null;
    h += '<div class="glass hero tp-rise"><span class="label">TransUnion · ' + shortDate(last.date) + '</span><div class="flex" style="align-items:baseline"><span class="big" data-count="' + a.tu + '" data-plain="1">' + a.tu + '</span>' + (d != null && d !== 0 ? '<span class="tp-pill light">' + (d > 0 ? '▲ ' : '▼ ') + Math.abs(d) + ' since ' + shortDate(prev.date) + '</span>' : '') + '</div>' +
      '<div class="heroSub">' + scoreBand(a.tu) + (a.eq ? ' · Equifax ' + a.eq + ' (' + scoreBand(a.eq).toLowerCase() + ')' : '') + '</div>' +
      (ss.length > 1 ? lineChart('cr', [{ name: 'TransUnion', color: 'var(--c1)', pts: ss.map(function (s) { return { t: +parseD(s.date), y: parseScore(s.score).tu }; }) }].concat(ss.some(function (s) { return parseScore(s.score).eq; }) ? [{ name: 'Equifax', color: 'var(--c2)', pts: ss.filter(function (s) { return parseScore(s.score).eq; }).map(function (s) { return { t: +parseD(s.date), y: parseScore(s.score).eq }; }) }] : []), { h: 170, num: true, label: 'Credit scores over time' }) : '') +
      '<div class="flex mt"><button class="pillbtn" data-act="scoreAdd">Add today’s score</button><a class="pillbtn" style="text-decoration:none;display:inline-flex;align-items:center" target="_blank" rel="noopener" href="https://www.creditkarma.com">Open Credit Karma</a></div></div>';
  }
  /* what moves it */
  var lu = limitUse(), cards = S.cards.filter(function (c) { return !c.off && +c.limit; });
  h += '<div class="tp-sect"><span>Card use vs. limits</span><span class="sp"></span><span>' + (lu != null ? lu + '% overall' : '') + '</span></div><div class="glass pad">';
  h += cards.length ? cards.map(function (c) { var pc = Math.round(cardBal(c) / c.limit * 100); return '<div class="hbar"><div class="hl"><span>' + esc(c.name) + '</span><b>' + pc + '%<em>' + trendMark('c', c.id, cardBal(c), true) + money(cardBal(c)) + ' of ' + moneyK(+c.limit) + '</em></b></div><span class="bar"><i style="width:' + Math.min(100, pc) + '%' + (pc >= 30 ? ';background:var(--warn)' : '') + '"></i></span></div>'; }).join('') + '<p class="small muted mb0" style="margin-top:12px">Under 30% helps, under 10% helps more. What counts is the balance on each statement’s closing date, so paying before it closes lowers what gets reported.</p>' : '<div class="empty">Add credit limits to your cards to see this.</div>';
  h += '</div><div class="tp-sect"><span>What matters most</span></div><div class="glass">' +
    [['check', 'Paying on time', 'The biggest factor. Tally reminds you before every due date.'], ['card', 'How much of your limits you use', 'Second biggest. Watch the bars above.'], ['calendar', 'Age of your accounts', 'Keeping old cards open helps, even if you rarely use them.'], ['bell', 'New applications', 'Each hard inquiry dips the score a little for about a year.']].map(function (x) { return '<div class="tp-row static"><span class="tp-tile">' + TP.svg(x[0]) + '</span><span class="tp-t"><b>' + x[1] + '</b><span>' + x[2] + '</span></span></div>'; }).join('') + '</div>';
  h += '<p class="small muted">Credit Karma doesn’t let other apps read your score, so you type it in. Once a month at check-in is plenty.</p>';
  return h;
}
function schedFields(b) {
  return '<label class="tp-label">How often</label>' + seg('bl_freq', [['m', 'Monthly'], ['c', 'Custom'], ['y', 'Yearly']], b.freq || 'm') +
    '<div id="bl_fixed"' + (b.freq === 'c' ? ' hidden' : '') + '><label class="tp-label">On day</label>' + dayGrid('bl_day', b.day) + '<div id="bl_yr"' + (b.freq === 'y' ? '' : ' hidden') + '><label class="tp-label" for="bl_month">Month</label><select class="tp-input" id="bl_month"><option value="">\u2014</option>' + MONTHS.map(function (m, i) { return '<option value="' + (i + 1) + '"' + (+b.month === i + 1 ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select></div></div>' +
    '<div id="bl_custom"' + (b.freq === 'c' ? '' : ' hidden') + '><div class="fgrid"><div><label class="tp-label" for="bl_n">Every</label><select class="tp-input" id="bl_n">' + [1, 2, 3, 4, 5, 6, 8, 10, 12].map(function (x) { return '<option value="' + x + '"' + (+(b.n || 2) === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></div><div><label class="tp-label">&nbsp;</label>' + seg('bl_unit', [['w', 'Weeks'], ['m', 'Months']], b.unit || 'w') + '</div></div>' + textField('bl_next', 'Next date', b.next || '', '', 'date') + '</div>';
}
function readSched(o) { o.freq = val('bl_freq') || 'm'; if (o.freq === 'c') { o.n = +val('bl_n') || 1; o.unit = val('bl_unit') || 'w'; o.next = val('bl_next'); o.day = ''; o.month = ''; } else { o.day = +val('bl_day') || ''; o.month = o.freq === 'y' ? +val('bl_month') || '' : ''; delete o.n; delete o.unit; delete o.next; } return o; }
function payLabel(p) { return { 7: 'every week', 14: 'every 2 weeks', 15: 'twice a month', 30: 'every month' }[+p.every] || ''; }

/* ---------- shell ---------- */
function topBar(title, sub, back) {
  var h = '<div class="top">' + (back ? '<button class="ibtn" data-act="go" data-a="' + back + '" aria-label="Back">' + TP.svg('back') + '</button>' : '') +
    '<div class="who"><span>' + esc(sub) + '</span><b>' + esc(title) + '</b></div>';
  if (!back && VIEW === 'home') h += '<button class="ibtn" data-act="go" data-a="together" aria-label="Together: shared with your partner">' + TP.svg('people') + (typeof SH !== 'undefined' && SH.on() && SH.doc && Math.abs(shNet()) >= 0.5 ? '<span class="syncdot ok"></span>' : '') + '</button>';
  if (!back) h += '<button class="ibtn" data-act="go" data-a="calendar" aria-label="Calendar">' + TP.svg('calendar') + '</button><button class="ibtn" data-act="go" data-a="explore" aria-label="Explore: trips, markets, tools">' + TP.svg('grid') + '</button><button class="ibtn" id="syncBtn" data-act="go" data-a="settings" aria-label="Settings">' + TP.svg('gear') + '<span class="syncdot"></span></button>';
  h += '</div>';
  if (VIEW === 'home') h += '<div class="dotsrow"><span class="small">' + esc(syncLine()) + '</span><div class="dots" role="group" aria-label="Theme color">' + PALS.map(function (p) { return '<button data-act="pal" data-a="' + p.id + '" class="' + (UI.pal === p.id ? 'on' : '') + '" style="background:' + p.sw + '" aria-label="' + esc(p.name) + '" aria-pressed="' + (UI.pal === p.id) + '"></button>'; }).join('') + '</div></div>';
  return h;
}
/* The page behind a full-screen view (lyrics, the forecast) is pinned where it was scrolled to, and put back when the
   view closes. Hiding the page's overflow instead makes iOS slide everything fixed to the screen up by the amount
   scrolled, in a Home Screen app (WebKit bug 259568). While pinned, window.scrollY reads 0: HELD has the real place, so
   anything that needs the page's scroll uses pageY() and pageTo(). A pinned body doesn't count as page height, which
   is what --full on <html> is for (screenTall, app7). */
var HELD = null;
function pageY() { return HELD == null ? window.scrollY : HELD; }
function pageTo(y) { if (HELD == null) { window.scrollTo(0, y); return; } HELD = Math.max(0, y); document.body.style.top = -HELD + 'px'; }
function holdPage(on) {
  var r = document.documentElement; if (on === (HELD != null)) return;
  if (on) { HELD = window.scrollY; document.body.style.top = -HELD + 'px'; r.classList.add('lyr-open'); return; }
  var y = HELD; HELD = null; r.classList.remove('lyr-open'); document.body.style.top = ''; window.scrollTo(0, y);
}
function render() {
  var app = document.getElementById('app');
  if (!S.profile.name) { app.innerHTML = wizard(); afterRender(); return; }
  var keep = pageY(), inFlow = VIEW === 'checkin';
  app.innerHTML = '<main class="tp-wrap' + (inFlow ? ' ckflow' : '') + '">' + (PAGES[VIEW] || PAGES.home)() + '</main>' +
    (inFlow ? '' : '<nav class="nav" aria-label="Sections">' + NAV.map(function (t) {
      if (t.plus) return '<button class="plus" data-act="quickAdd" aria-label="Log a purchase">' + TP.svg('plus') + '</button>';
      return '<button data-act="go" data-a="' + t.id + '" class="' + (VIEW === t.id ? 'on' : '') + '"' + (VIEW === t.id ? ' aria-current="page"' : '') + '>' + TP.svg(t.icon) + t.name + '</button>';
    }).join('') + '</nav>' + (VIEW === 'home' || VIEW === 'accounts' || VIEW === 'cards' || VIEW === 'bills' || VIEW === 'spending' || VIEW === 'explore' ? '<button class="ckfab' + (checkinDue() ? ' due' : '') + '" data-act="checkinStart" aria-label="Weekly check-in">' + TP.svg('check') + '<span>Check in</span></button>' : ''));
  afterRender(); pageTo(render._keep ? keep : 0); render._keep = false;
}
function rerender() { render._keep = true; render(); }
function afterRender() {
  paintSync(); bindCharts(document);
  $all('[data-fill]').forEach(function (b) { TP.fill(b, +b.getAttribute('data-fill')); });
  $all('[data-count]').forEach(countUp);
  if (VIEW === 'home') fcvInit();
  if (VIEW === 'play') updatePlay();
  if (VIEW === 'explore') loadMarkets(false);
  if (VIEW === 'checkin' && CK) { if (CK.step === 0) ckCashLine(); if (CK.step === 1) ckCalc(); if (CK.step === 2) ckPlanLine(); }
}
function countUp(el) {
  var target = +el.getAttribute('data-count'), neg = target < 0, abs = Math.abs(target), start = Date.now();
  if (el.getAttribute('data-plain')) { if (render._keep) { el.textContent = target; return; } (function t2() { var t = Math.min(1, (Date.now() - start) / 900); el.textContent = Math.round(target * (0.85 + 0.15 * (1 - Math.pow(1 - t, 3)))); if (t < 1) requestAnimationFrame(t2); else el.textContent = target; })(); return; }
  if (render._keep || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) { el.textContent = money(target); return; }
  (function tick() { var t = Math.min(1, (Date.now() - start) / 900), e = 1 - Math.pow(1 - t, 3); el.textContent = t >= 1 ? money(target) : (neg ? '−$' : '$') + Math.round(abs * e).toLocaleString('en-US'); if (t < 1) requestAnimationFrame(tick); })();
}
function paintSync() {
  var b = document.getElementById('syncBtn'); if (!b) return;
  var d = $('.syncdot', b), st = Sync.status; d.className = 'syncdot ' + (st === 'off' ? '' : st);
  b.title = { off: 'Settings · saved on this device only', ok: 'Settings · synced', busy: 'Settings · syncing', bad: 'Settings · ' + (Sync.msg || 'sync issue') }[st];
}
function askConflict(remote) {
  sheet(sxHead('Two versions of your data') + '<p class="muted">This device and ' + (CLOUD.on() ? 'your account' : 'your Sheet') + ' both changed since the last sync. Pick the one to keep.</p>' +
    '<div class="kv"><span>This device</span><b>' + esc(new Date(S.updatedAt).toLocaleString()) + '</b></div><div class="kv"><span>' + (CLOUD.on() ? 'Your account' : 'Your Sheet') + '</span><b>' + esc(new Date(remote.updatedAt).toLocaleString()) + '</b></div>' +
    '<div class="acts"><button class="tp-btn tp-ghost" data-act="conflictLocal">Keep this device</button><button class="tp-btn" data-act="conflictRemote">' + (CLOUD.on() ? 'Use my account' : 'Use the Sheet') + '</button></div>');
  askConflict.remote = remote;
}

/* ---------- home ---------- */
var PAGES = {};
PAGES.spending = spendingPage;
PAGES.credit = creditPage;
PAGES.home = function () {
  var td = today(), d = new Date(), h = topBar('Hi, ' + S.profile.name, DOW[d.getDay()] + ', ' + MONTHS[d.getMonth()] + ' ' + d.getDate());
  if (S.profile.sample) h += '<div class="tp-banner tp-rise"><span class="tp-bi">' + TP.svg('spark') + '</span><b>Sample data</b>Made-up numbers so you can look around. <a href="#" data-act="go" data-a="settings">Start for real in Settings.</a></div>';
  h += setupCard();
  /* hero: spending this week (or month) against a limit set by your pay, bills, and goals */
  h += limitHero();
  /* cash check: does checking cover everything due before payday? */
  var st = safeToSpend(), np = st.end ? addDays(st.end, 1) : null, fl = floorOf('spend'), short = st.room < 0;
  if (lastSnap()) h += '<details class="glass cashchk tp-rise' + (short ? ' bad' : '') + '"><summary><span class="tp-tile">' + TP.svg(short ? 'bell' : 'check') + '</span><span class="tp-t"><b>' + (short ? 'Checking comes up ' + money(-st.room) + ' short' : 'Checking covers what’s due') + (st.payday && np ? ' before payday ' + shortDate(np) : ' through ' + shortDate(st.end)) + '</b><span>' + (short ? (saveSpare() >= -st.room ? 'Move money from savings, or pay a card closer to its due date.' : 'More than savings can cover. Pay what you can on your cards this time, and make a payment plan.') : money(st.room) + ' to spare after bills, card payments' + (fl ? ', and your cushion' : '')) + '</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></summary><div class="hrows">' +
    '<div><span>In checking now</span><b>' + money(st.cash) + '</b></div>' +
    (st.pays ? '<div><span>Pay coming before then</span><b class="up">+' + money(st.pays) + '</b></div>' : '') +
    '<div><span>Bills and card payments due</span><b>−' + money(st.due.total) + '</b></div>' +
    (fl ? '<div><span>Cushion you keep in checking</span><b>−' + money(fl) + '</b></div>' : '') +
    '<div class="tot"><span>' + (short ? 'Short' : 'Spare') + '</span><b>' + money(st.room) + '</b></div>' +
    (st.due.list.length ? '<p>Due: ' + st.due.list.map(function (x) { return esc(x.e.title.replace(/ payment due$/, '')) + ' ' + money(x.amt) + ' (' + shortDate(x.e.date) + ')'; }).join(', ') + '.</p>' : '') + '</div></details>';
  /* check-in prompt */
  var tw = thisWeek();
  var lck = lastCheckin();
  if (checkinDue()) h += '<button class="glass tp-row tp-rise cta" style="--i:1" data-act="checkinStart"><span class="tp-tile">' + TP.svg('pencil') + '</span><span class="tp-t"><b>Time to check in' + (lck ? ' \u00b7 last one ' + shortDate(ckDay(lck)) : '') + '</b><span>Confirm balances, explain the week, plan the next. About a minute.</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>';
  /* plan split */
  if (tw && tw.plan) {
    var p = tw.plan, parts = [['Bills', +p.bills || 0, 'var(--tp-ink)'], ['Cards', +p.cards || 0, 'var(--tp-ink3)'], ['Savings', (+p.save || 0) + (+p.auto || 0), 'var(--hi)'], ['Spending', +p.spend || 0, 'var(--c2)']], tot = parts.reduce(function (a, x) { return a + x[1]; }, 0);
    if (tot > 0) h += '<div class="glass pad tp-rise" style="--i:2"><div class="flex" style="justify-content:space-between"><b style="font-size:14px">This week’s plan</b><span class="small muted">' + money(tot) + ' with a job</span></div><div class="split" style="margin-top:10px">' +
      parts.filter(function (x) { return x[1] > 0; }).map(function (x, i) { return '<i style="flex:' + x[1] + ';background:' + x[2] + ';animation-delay:' + (i * .1) + 's" title="' + x[0] + ' ' + money(x[1]) + '"></i>'; }).join('') + '</div><div class="legend4">' +
      parts.map(function (x) { return '<span><i style="background:' + x[2] + '"></i>' + x[0] + '<b>' + money(x[1]) + '</b></span>'; }).join('') + '</div></div>';
  }
  h += runwayCard();
  /* insights */
  var c = coach().filter(function (x) { return x.tone !== 'ok'; }).slice(0, 3);
  if (c.length) h += '<div class="tp-sect"><span>Worth a look</span></div><div class="glass tp-rise">' + c.map(function (x) {
    var inner = '<span class="tp-tile">' + TP.svg({ warn: 'bell', todo: 'pencil', info: 'bulb' }[x.tone] || 'bulb') + '</span><span class="tp-t"><b>' + esc(x.title) + '</b><span>' + esc(x.text) + '</span></span>' + (x.act ? '<span class="tp-chev">' + TP.svg('chev') + '</span>' : '');
    var act = x.act === 'weekEdit' ? 'checkinStart' : x.act;
    return act ? '<button class="tp-row" data-act="' + act + '"' + (x.a ? ' data-a="' + x.a + '"' : '') + (x.id ? ' data-id="' + x.id + '"' : '') + '>' + inner + '</button>' : '<div class="tp-row static">' + inner + '</div>';
  }).join('') + '</div>';
  /* spending logged */
  var ms = spendIn(td.slice(0, 8) + '01', td);
  if (ms.length) { var bc = {}; ms.forEach(function (x) { bc[x.cat || 'Other'] = (bc[x.cat || 'Other'] || 0) + (+x.amt || 0); }); var top = Object.keys(bc).sort(function (a, b) { return bc[b] - bc[a]; })[0];
    h += '<button class="glass tp-row cta" data-act="go" data-a="spending"><span class="tp-tile">' + TP.svg('chart') + '</span><span class="tp-t"><b>' + money(sumAmt(ms)) + ' logged in ' + MONTHS[parseD(td).getMonth()] + '</b><span>Most on ' + esc(top.toLowerCase()) + ' (' + money(bc[top]) + ') · ' + ms.length + ' purchases</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>'; }
  else h += '<div class="deep small" style="text-align:center">Tap <b>+</b> whenever you buy something. Tally adds it to that card or account and builds your real spending picture.</div>';
  /* goals */
  var gs = S.goals.filter(function (g) { return g.kind !== 'trip'; }).slice(0, 5);
  h += '<div class="tp-sect"><span>Goals</span><span class="sp"></span><button data-act="go" data-a="goals">All goals</button></div>';
  if (gs.length) {
    var g0 = gs[0], rest = gs.slice(1);
    h += '<button class="deep tp-row goalHero" data-act="goalEdit" data-id="' + g0.id + '">' + ring(goalPct(g0)) + '<span class="tp-t"><span class="eyebrow">' + esc(g0.name) + ' · ' + Math.round(goalPct(g0)) + '%</span><b style="font-size:16px">' + (g0.kind === 'payoff' ? money(+g0.manual || 0) + ' left of ' + moneyK(+g0.target) : money(goalNow(g0)) + ' of ' + moneyK(+g0.target)) + '</b><span>' + esc(goalLine(g0)) + '</span></span></button>';
    if (rest.length) h += '<div class="g2">' + rest.map(function (g) { return '<button class="tile" data-act="goalEdit" data-id="' + g.id + '"><span class="n">' + esc(g.name) + '</span><span class="v">' + money(g.kind === 'payoff' ? +g.manual || 0 : goalNow(g)) + '</span><span class="bar thin"><i style="width:' + goalPct(g).toFixed(1) + '%"></i></span><span class="s">' + (g.kind === 'payoff' ? 'left to pay' : 'of ' + moneyK(+g.target)) + '</span></button>'; }).join('') + '</div>';
  } else h += '<div class="glass"><div class="empty">Name what the money is for.<br><button class="tp-btn tp-sm" data-act="goalEdit">Add a goal</button></div></div>';
  /* daily line */
  if (S.affirmOn !== false) h += '<div class="glass pad"><div class="eyebrow muted">Today’s line</div><div class="disp" id="sayTxt" style="font-size:19px;font-weight:600;margin:6px 0 10px;line-height:1.35">' + esc(sayFor(SAY_OFF)) + '</div><div class="flex"><button class="pillbtn" data-act="say">Another</button><button class="pillbtn" data-act="go" data-a="explore">Tips, trips, markets</button></div></div>';
  return h;
};
function setupCard() {
  if (S.profile.setupDone || S.profile.sample) return '';
  var p = S.profile.pay || {}, items = [
    { done: !!(p.amt && p.next), t: 'Set your payday', s: 'Take-home, how often, next date', act: 'payEdit' },
    { done: S.accounts.some(function (a) { return !a.closed && acctBal(a.id) > 0; }), t: 'Add your account balances', s: 'Checking, savings, investing', act: 'go', a: 'accounts' },
    { done: S.cards.length > 0, t: 'Add your cards', s: 'Statement and due dates', act: 'cardEdit' },
    { done: S.bills.length > 0, t: 'Add your bills', s: 'Rent, car, phone, subscriptions', act: 'billEdit' },
    { done: Sync.on(), t: 'Sign in to sync and get the weekly email', s: 'Settings › Your account', act: 'go', a: 'settings' },
    { done: appWeeks().length > 0, t: 'Do your first check-in', s: 'About a minute', act: 'checkinStart' }
  ], n = items.filter(function (x) { return x.done; }).length;
  if (n === items.length) return '';
  return '<div class="tp-sect"><span>Get set up · ' + n + ' of ' + items.length + '</span><span class="sp"></span><button data-act="setupHide">Hide</button></div><div class="glass tp-rise">' +
    items.map(function (x) { return '<button class="tp-row" data-act="' + x.act + '"' + (x.a ? ' data-a="' + x.a + '"' : '') + '><span class="tp-tile">' + TP.svg(x.done ? 'check' : 'plus') + '</span><span class="tp-t"><b style="' + (x.done ? 'opacity:.6;text-decoration:line-through' : '') + '">' + x.t + '</b><span>' + x.s + '</span></span>' + (x.done ? '' : '<span class="tp-chev">' + TP.svg('chev') + '</span>') + '</button>'; }).join('') + '</div>';
}
function runwayCard() {
  if (!lastSnap()) return '';
  var f90 = forecast(90), r = runway(30, f90), low = r.low, fl = r.floor, below = low.y < fl, h = '<div class="tp-sect"><span>Checking forecast</span><span class="sp"></span><button data-act="fcFull" style="margin-right:14px">Full screen</button><button data-act="go" data-a="calendar">Calendar</button></div><div class="glass pad tp-rise" style="--i:3">';
  h += '<div style="font-size:14.5px;margin-bottom:6px">' + (below ? 'Dips to <b>' + money(low.y) + '</b> on ' + dowDate(low.d) + (fl ? ', under your ' + money(fl) + ' cushion' : '') + '.' : 'Lowest in the next 30 days: <b>' + money(low.y) + '</b> on ' + dowDate(low.d) + '. You stay ' + (fl ? 'above your cushion' : 'positive') + '.') + '</div>';
  /* the headline only looks 30 days out; if it gets worse within 90 days, say when and why, so it matches the calendar */
  try {
    var deep = null; f90.days.forEach(function (x, i) { if (i > 30 && x.chk < low.y - 100 && (!deep || x.chk < deep.chk)) deep = x; });
    if (deep) {
      var drop = null; f90.days.forEach(function (x, i) { if (i < 1 || x.d > deep.d) return; var dd = x.chk - f90.days[i - 1].chk; if (i > 30 && (!drop || dd < drop.dd)) drop = { x: x, dd: dd }; });
      var big = drop && (drop.x.ev || []).filter(function (e) { return (e.type === 'due' || e.type === 'bill') && +e.amt > 0 && !(e.type === 'bill' && (billOnCard(e) || billFromSave(e) || billPaidAhead(e))); }).sort(function (p, q) { return (+q.amt || 0) - (+p.amt || 0); })[0];
      if (big && +big.amt < -drop.dd / 2) big = null; /* only name it if it's most of that day's drop */
      h += '<div class="small" style="margin:0 0 6px">Later: <b>' + money(deep.chk) + '</b> on ' + esc(dowDate(deep.d)) + (big ? ', mostly the ' + esc(big.title.replace(' payment due', ' payment')) + ' of ' + money(big.amt) + ' on ' + esc(shortDate(drop.x.d)) + (big.type === 'due' && big.est && !(byId(S.cards, big.card) || {}).fixedPay ? ' (the full balance: that statement isn’t in yet, and the card has no set payment)' : '') : '') + '.</div>';
    }
  } catch (e) {}
  var notIn = r2(spendCash() - billCash()); /* cash, Venmo, Cash App tracked by hand: real money, but bills don't come out of it */
  if (notIn > 0) h += '<div class="small muted" style="margin:0 0 6px">Starts from ' + money(billCash()) + ' in ' + esc(billAccts().map(function (a) { return a.name; }).join(' + ')) + '. Not counting ' + money(notIn) + ' in ' + esc(S.accounts.filter(function (a) { return !a.closed && a.kind === 'spend' && billAccts().indexOf(a) < 0 && acctBal(a.id); }).map(function (a) { return a.name; }).join(', ')) + '.</div>';
  var late = billsUnposted(); /* past due, not in your bank yet: counted as going out today */
  if (late.length) h += '<div class="latebills small">' + late.map(function (e) { return '<div class="flex" style="align-items:center;gap:8px;margin:4px 0"><span class="grow"><b>' + esc(e.title) + ' ' + money(e.amt) + '</b> ' + (e.once ? 'from ' + shortDate(e.date) : 'was due ' + shortDate(e.date)) + ' and hasn’t posted yet, so it’s counted as going out today.</span><button class="chip" data-act="' + (e.once ? 'oncePosted' : 'billMarkPaid') + '" data-id="' + (e.once || e.bill) + '" data-ym="' + e.date.slice(0, 7) + '">' + (e.once ? 'It posted' : 'It’s paid') + '</button></div>'; }).join('') + '</div>';
  h += fcvHtml() + comingUp();
  if (below) h += dipAdvice(low, fl);
  h += runwayWeeks(r);
  var why = { yours: 'the weekly number you set', bank: 'what left your checking in the last ' + (r.ddays >= 27 ? '4 weeks' : r.ddays + ' days') + ', per your bank (not bills, card payments or transfers)', checkins: 'your recent check-ins' }[r.dsrc];
  h += '<div class="small muted" style="margin-top:10px">' + (r.daily ? 'Everyday spending: about <b>' + money(r.daily * 7) + '</b> a week, from ' + why + '. Card purchases show up when you pay the card. ' : 'Everyday spending isn’t included yet. ') + '<button class="linkbtn" data-act="fcSpend">' + (r.dsrc === 'yours' ? 'Change' : 'Set your own') + '</button>' + (S.profile.pay && S.profile.pay.amt ? '' : ' Set your payday to include paychecks.') + '</div></div>';
  return h;
}

/* the next two weeks, inside the forecast card: bills, income, card statements and payments */
function comingUp() {
  var td = today(), evs = eventsBetween(td, addDays(td, 14)).filter(function (e) { return !(e.type === 'due' && e.st === 'paid' && e.date < td); }).slice(0, 6);
  if (!evs.length) return '';
  return '<div class="eyebrow muted" style="margin:12px 0 2px">Coming up</div><div class="cup">' + evs.map(function (e) {
    var amt = e.type === 'due' ? cardDueAmt(e) : e.amt;
    var sub = e.type === 'stmt' ? 'Statement closes. This balance gets reported.' : (e.type === 'due' && e.amt == null ? (amt ? money(amt, 1) + ' estimated · tap to add the statement' : 'Tap to add the statement amount') : (e.type === 'inc' ? '+' + money(amt, 1) + ' coming in' : (amt ? money(amt, 1) : 'Amount not set') + (e.type === 'due' ? ' · statement' : e.sub ? ' · ' + e.sub : '')));
    var inner = dateBox(e.date) + '<span class="tp-t"><b>' + esc(e.title) + '</b><span>' + esc(sub) + '</span></span>' + (e.type === 'due' ? pillDays(daysBetween(td, e.date), e.st === 'paid') : '');
    return e.type === 'due' ? '<button class="tp-row" data-act="stmt" data-card="' + e.card + '" data-ym="' + e.ym + '">' + inner + '</button>' : '<div class="tp-row static">' + inner + '</div>';
  }).join('') + '</div>';
}

/* ---------- accounts ---------- */
PAGES.accounts = function () {
  var td = today(), last = lastSnap(), h = topBar('Accounts', 'Everything you have and owe');
  var V = ACC_VIEWS[ACC_VIEW] || ACC_VIEWS.net;
  var pts = S.snaps.filter(function (s) { return NW_RANGE === 'all' || s.date >= (NW_RANGE === '3m' ? addDays(td, -92) : addDays(td, -365)); });
  var val = function (s) { return V.kinds ? snapSum(s, V.kinds) : snapNet(s); }, live = V.kinds ? r2(S.accounts.reduce(function (t, a) { return t + (!a.closed && V.kinds.indexOf(a.kind) >= 0 ? acctBal(a.id) : 0); }, 0)) : liveNet();
  pts = pts.filter(function (s) { return !V.kinds || V.kinds.some(function (k) { return S.accounts.some(function (a) { return a.kind === k && s.bal && s.bal[a.id] != null; }); }); });
  var first = pts[0], dNW = first ? live - val(first) : 0;
  h += '<div class="seg accseg" role="tablist">' + Object.keys(ACC_VIEWS).map(function (k) { return '<button data-act="accView" data-a="' + k + '" class="' + (ACC_VIEW === k ? 'on' : '') + '" role="tab" aria-selected="' + (ACC_VIEW === k) + '">' + ACC_VIEWS[k].tab + '</button>'; }).join('') + '</div>';
  h += '<div class="glass hero tp-rise"><span class="label">' + V.label + '</span><div class="flex" style="align-items:baseline"><span class="big" style="font-size:44px" data-count="' + live + '">' + money(live) + '</span>' + (first && first.date !== td ? '<span class="tp-pill light">' + (dNW >= 0 ? '▲ ' : '▼ ') + money(Math.abs(dNW)) + ' since ' + shortDate(first.date) + '</span>' : '') + '</div>' +
    (pts.length > 1 ? lineChart('nw', [{ name: V.label, color: 'var(--c1)', pts: pts.map(function (s) { return { t: +parseD(s.date), y: val(s), note: s.note }; }) }], { h: 150, label: V.label + ' over time' }) : '<p class="small muted">The chart fills in as you check in.</p>') +
    '<div class="chips mt">' + [['3m', '3M'], ['year', '1Y'], ['all', 'All']].map(function (r) { return '<button class="chip ' + (NW_RANGE === r[0] ? 'on' : '') + '" data-act="nwRange" data-a="' + r[0] + '">' + r[1] + '</button>'; }).join('') + '</div>' +
    (S.profile.chartNote && NW_RANGE === 'all' && !V.kinds ? '<p class="small muted mb0">' + esc(S.profile.chartNote) + '</p>' : '') + '</div>';
  if (bankFed('x') != null) h += '<p class="srcleg small muted"><span class="srct bank"><i class="bkdot"></i>From your bank</span> updates by itself, about once a day. <span class="srct you">' + TP.svg('pencil') + 'You update</span> changes only when you type it in, at check-in or with the gear.</p>';
  [['Cash', ['spend', 'save']], ['Investing', ['invest', 'retire']]].forEach(function (g) {
    var list = S.accounts.filter(function (a) { return !a.closed && g[1].indexOf(a.kind) >= 0; }), tot = list.reduce(function (t, a) { return t + acctBal(a.id); }, 0);
    h += '<div class="tp-sect"><span>' + g[0] + '</span><span class="sp"></span><span>' + money(tot) + '</span></div><div class="glass">' + (list.length ? list.map(acctRow).join('') : '<div class="empty">None yet.</div>') + '</div>';
  });
  var lim = S.cards.reduce(function (t, c) { return t + (c.off ? 0 : +c.limit || 0); }, 0), owed = cardsOwed();
  var loans = S.accounts.filter(function (a) { return !a.closed && a.kind === 'loan'; });
  h += '<div class="tp-sect"><span>Owed</span><span class="sp"></span><span>−' + money(owed + loansOwed()) + '</span></div>';
  if (loans.length) h += '<div class="glass">' + loans.map(acctRow).join('') + '</div>';
  h += '<button class="deep tp-row" style="padding:14px 16px" data-act="go" data-a="cards"><span class="tp-tile">' + TP.svg('card') + '</span><span class="tp-t"><b>' + S.cards.filter(function (c) { return !c.off; }).length + ' credit cards</b><span>' + (limitUse() != null ? limitUse() + '% of your limits used · ' : '') + 'see Cards</span></span><span class="amt">' + money(owed) + '</span><span class="tp-chev">' + TP.svg('chev') + '</span></button>';
  var ls = scoreSnaps(), lsc = ls.length ? parseScore(ls[ls.length - 1].score) : null;
  h += '<div class="tp-sect"><span>Credit</span></div><button class="glass tp-row cta" data-act="go" data-a="credit"><span class="tp-tile">' + TP.svg('trend') + '</span><span class="tp-t"><b>' + (lsc ? 'Credit score ' + lsc.tu + (lsc.eq ? ' / ' + lsc.eq : '') : 'Track your credit score') + '</b><span>' + (lsc ? scoreBand(lsc.tu) + ' \u00b7 as of ' + shortDate(ls[ls.length - 1].date) : 'Add it at check-in') + (limitUse() != null ? ' \u00b7 ' + limitUse() + '% of limits used' : '') + '</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>';
  h += '<button class="tp-btn tp-ghost tp-block" data-act="acctEdit">+ Add an account</button>';
  var closed = S.accounts.filter(function (a) { return a.closed; });
  if (closed.length) h += '<div class="tp-sect"><span>Closed</span></div><div class="glass">' + closed.map(acctRow).join('') + '</div>';
  return h;
};
function acctRow(a) {
  var b = acctBal(a.id), src = acctSource(a.id), fed = bankFed('a:' + a.id), sub = fed == null ? KIND_NAME[a.kind] : '', extra = '', cush = '';
  if (a.floor && (a.kind === 'save' || a.kind === 'spend')) { var free = b - a.floor; sub += ' · ' + (free >= 0 ? money(free) + ' above cushion' : money(-free) + ' under cushion'); extra = '<span class="bar thin cush" style="margin-top:6px"><i style="width:' + Math.min(100, b / Math.max(b, a.floor * 1.5) * 100).toFixed(1) + '%' + (free < 0 ? ';background:var(--warn)' : '') + '"></i><em style="left:' + Math.min(100, a.floor / Math.max(b, a.floor * 1.5) * 100).toFixed(1) + '%"></em></span>'; }
  return '<div class="rowwrap"><button class="tp-row" data-act="srcTx" data-a="a:' + a.id + '"><span class="tp-tile">' + esc(a.name.charAt(0).toUpperCase()) + '</span><span class="tp-t"><b>' + esc(a.name) + '</b><span>' + (fed == null ? esc(sub) + srcTag(fed, src) : (bankNote('a:' + a.id) || srcTag(fed, src).slice(3)) + esc(sub)) + '</span>' + extra + '</span><span class="amt">' + trendMark('a', a.id, b, a.kind === 'loan') + money(b) + '</span></button><button class="ibtn sm rowgear" data-act="acctEdit" data-id="' + a.id + '" aria-label="Settings for ' + esc(a.name) + '">' + TP.svg('gear') + '</button></div>';
}
/* How old the bank's numbers are for one Tally account or card: the oldest "as of" day among the bank accounts that
   feed it. A healthy link is dated today (every account, used or not), so an older day means that bank stopped sending. */
function bankAsOf(t) {
  if (typeof BANK === 'undefined' || !BANK.on() || !BANK.data || !BANK.data.accounts) return '';
  var mp = BANK.map(), old = '';
  BANK.data.accounts.forEach(function (a) { if (mp[a.id] === t && a.date && (!old || a.date < old)) old = a.date; });
  return old;
}
/* two or more days without new numbers counts as behind (overnight, a good link can still be dated yesterday) */
function bankBehind(t) { var d = bankAsOf(t); return d && daysBetween(d, today()) >= 2 ? d : ''; }
/* the day you last typed this balance yourself, if that is newer than the bank's numbers for it. While it is,
   the bank's older figure must not be put back over yours. */
function typedHolds(t) {
  var as = bankAsOf(t); if (!as) return '';
  var k = t.indexOf('c:') === 0 ? 'c_' + t.slice(2) : t.slice(2);
  for (var i = S.snaps.length - 1, n = 0; i >= 0 && n < 60; i--, n++) {
    var s = S.snaps[i], ty = s.typed; if (ty && ty[k]) return ty[k] > as ? ty[k] : '';
    if (k.indexOf('c_') === 0) continue;
    if (s.src && s.src[k] === 'bank') return ''; /* the bank has written this one since: nothing typed is standing */
    /* a check-in saved before typed marks were kept: it listed a source for every balance it didn't get from you */
    if (!s.auto && s.at && s.src && s.bal && s.bal[k] != null && s.src[k] == null) return s.date > as ? s.date : '';
  }
  return '';
}
/* banks that have stopped sending, one line each: its name, the day its numbers stop, and which of your accounts it feeds */
function bankLateList() {
  if (typeof BANK === 'undefined' || !BANK.on() || !BANK.data || !BANK.data.accounts) return [];
  var mp = BANK.map(), td = today(), by = {};
  BANK.data.accounts.forEach(function (a) {
    var t = mp[a.id]; if (!t || t.indexOf('new:') === 0 || !a.date || daysBetween(a.date, td) < 2) return;
    var c = a.conn || 'Your bank', o = by[c] = by[c] || { conn: c, date: a.date, to: [] }; if (a.date < o.date) o.date = a.date;
    var nm = t.indexOf('c:') === 0 ? (byId(S.cards, t.slice(2)) || {}).name : (byId(S.accounts, t.slice(2)) || {}).name; if (nm && o.to.indexOf(nm) < 0) o.to.push(nm);
  });
  return Object.keys(by).map(function (k) { return by[k]; });
}
/* what to say beside a bank-fed balance when its bank has gone quiet, or when your own typed number is standing in */
function bankNote(t) {
  var late = bankBehind(t), held = typedHolds(t);
  if (held) return '<span class="srct you">' + TP.svg('pencil') + 'You typed this ' + shortDate(held) + '</span>';
  return late ? '<span class="srct late"><i class="bkdot"></i>From bank · as of ' + shortDate(late) + '</span>' : '';
}
/* where a number comes from: the bank feed, or you */
function bankFed(t) { if (typeof BANK === 'undefined' || !BANK.on()) return null; var mp = BANK.map(), hit = false; Object.keys(mp).forEach(function (k) { if (mp[k] === t) hit = true; }); return hit; }
function srcTag(fed, src) { var d = src.replace(/^updated |^from email /, ''); if (fed == null) return src ? ' · ' + esc(src) : ''; return ' · ' + (fed ? '<span class="srct bank"><i class="bkdot"></i>From bank' + (d ? ' · ' + esc(d) : '') + '</span>' : '<span class="srct you">' + TP.svg('pencil') + 'You update' + (d ? ' · last ' + esc(d) : '') + '</span>'); }
/* a bank pull copies every balance into today's snapshot; don't call the copied ones "updated today" */
function acctSource(id) {
  for (var i = S.snaps.length - 1; i >= 0; i--) {
    var s = S.snaps[i]; if (!s.bal || s.bal[id] == null) continue;
    if (s.auto === 'bank' && !(s.src && s.src[id])) { var p = null; for (var j = i - 1; j >= 0; j--) if (S.snaps[j].bal && S.snaps[j].bal[id] != null) { p = S.snaps[j]; break; } if (p && r2(p.bal[id]) === r2(s.bal[id])) continue; }
    return (s.src && s.src[id] === 'email' ? 'from email ' : 'updated ') + shortDate(s.date);
  }
  return '';
}

/* ---------- cards ---------- */
PAGES.cards = function () {
  var td = today(), h = topBar('Cards', 'Dates, balances, which card for what');
  var owed = cardsOwed(), due14 = 0, lim = 0;
  eventsBetween(td, addDays(td, 14)).forEach(function (e) { if (e.type === 'due' && e.st !== 'paid') due14 += cardDueAmt(e); });
  S.cards.forEach(function (c) { if (!c.off) lim += +c.limit || 0; });
  h += '<div class="tp-stats tp-rise"><div class="tp-stat"><span>You owe</span><b>' + money(owed) + '</b></div><div class="tp-stat"><span>Due in 14 days</span><b>' + money(due14) + '</b></div><div class="tp-stat"><span>Limits used</span><b>' + (limitUse() != null ? limitUse() + '%' : '—') + '</b></div></div>';
  var tipC = null;
  eventsBetween(td, addDays(td, 6)).forEach(function (e) { if (tipC || e.type !== 'stmt') return; var c = byId(S.cards, e.card); if (c && c.limit && cardBal(c) / c.limit > .3) tipC = { c: c, e: e, pay: Math.ceil((cardBal(c) - c.limit * .3) / 50) * 50 }; });
  if (tipC) h += '<div class="solid tp-rise"><b>Tip:</b> ' + esc(tipC.c.name) + ' closes ' + DOW[parseD(tipC.e.date).getDay()] + '. Paying ' + money(tipC.pay) + ' before then keeps it under 30% on your credit report.</div>';
  h += '<div class="tp-sect"><span>Your cards</span><span class="sp"></span><button data-act="cardEdit">+ Add card</button></div>';
  if (bankFed('x') != null) h += '<p class="srcleg small muted">Balances with <i class="bkdot"></i> come from your bank. The rest change only when you type them in. Statement amounts are always yours to enter.</p>';
  if (!S.cards.length) return h + '<div class="glass"><div class="empty">Add each card once. Tally asks for its statement and due days, then reminds you before both.<br><button class="tp-btn tp-sm" data-act="cardEdit">Add a card</button></div></div>';
  S.cards.filter(function (c) { return !c.off; }).forEach(function (c, i) {
    var f = cardFace(c), b = cardBal(c), evs = eventsBetween(td, addDays(td, 40)), nd = evs.filter(function (e) { return e.card === c.id && e.type === 'due'; })[0], ns = evs.filter(function (e) { return e.card === c.id && e.type === 'stmt'; })[0];
    var pct = c.limit ? Math.min(100, b / c.limit * 100) : 0;
    var due = nextDueDate(c.dueDay, td), sto = stmtFor(c.id, due);
    h += '<div class="ccard tp-rise" style="--i:' + i + '"><button class="ibtn sm rowgear" data-act="cardEdit" data-id="' + c.id + '" aria-label="Settings for ' + esc(c.name) + '">' + TP.svg('gear') + '</button><button class="ccmain" data-act="srcTx" data-a="c:' + c.id + '"><span class="face' + (f.lt ? ' lt' : '') + '" style="' + f.style + '"><span class="top2"><b>' + esc(c.name) + '</b>' + (nd ? pillDays(daysBetween(td, nd.date), nd.st === 'paid').replace('tp-plain', 'light') : '') + '</span><span>' + esc([c.use ? 'Use for ' + c.use : '', c.perk].filter(Boolean).join(' · ') || 'Tap the gear to add what it’s best for') + '</span></span>' +
      '<span class="body"><span class="flex" style="justify-content:space-between"><span class="small muted">' + (bankFed('c:' + c.id) ? '<i class="bkdot"></i>' : '') + 'Balance' + (bankFed('c:' + c.id) == null ? '' : !bankFed('c:' + c.id) ? ' · you update' : typedHolds('c:' + c.id) ? ' you typed ' + shortDate(typedHolds('c:' + c.id)) : bankBehind('c:' + c.id) ? ' from your bank, as of ' + shortDate(bankBehind('c:' + c.id)) : ' from your bank') + (c.limit ? ' · ' + Math.round(pct) + '% of ' + moneyK(c.limit) : '') + '</span><b class="disp" style="font-size:20px">' + trendMark('c', c.id, b, true) + money(b) + '</b></span>' + (c.limit ? '<span class="bar thin"><i style="width:' + pct.toFixed(1) + '%;' + (pct >= 30 ? 'background:var(--warn)' : '') + '"></i></span>' : '') +
      '<span class="row2"><span>Statement closes<b>' + (ns ? DOW[parseD(ns.date).getDay()] + ', ' + shortDate(ns.date) : (c.stmtDay ? 'the ' + ordinal(c.stmtDay) : 'Not set')) + '</b></span><span>Payment due<b>' + (nd ? DOW[parseD(nd.date).getDay()] + ', ' + shortDate(nd.date) : (c.dueDay ? 'the ' + ordinal(c.dueDay) : 'Not set')) + '</b></span></span></span></button>' +
      (due ? '<button class="ccstmt' + (sto ? '' : ' need') + '" data-act="stmt" data-card="' + c.id + '" data-ym="' + due.slice(0, 7) + '"><span>' + (sto && sto.amt === '' && sto.plan !== '' && sto.plan != null ? 'Paying ' + money(+sto.plan, 1) + ' due ' + shortDate(due) + ' · add the statement' : sto ? 'Statement due ' + shortDate(due) + (sto.st === 'paid' ? ' · paid' : sto.plan !== '' && sto.plan != null && +sto.plan !== +sto.amt ? ' · paying ' + money(+sto.plan, 1) : +c.fixedPay ? ' · paying ' + money(Math.min(+c.fixedPay, +sto.amt), 1) : '') : 'Add the statement balance due ' + shortDate(due)) + '</span><b>' + (sto && sto.amt !== '' ? money(+sto.amt, 1) : '+') + '</b></button>' : '') + cycleLine(c) + (+c.fixedPay ? (function () { var po = payoffMonth(c); return '<button class="ccstmt cyc" data-act="cardEdit" data-id="' + c.id + '"><span>Paying ' + money(+c.fixedPay) + ' a month' + (po ? ' \u00b7 paid off around ' + po.label + ' (' + po.months + ' payments)' : '') + '</span><b>' + TP.svg('pencil') + '</b></button>'; })() : '') + '</div>';
  });
  var off = S.cards.filter(function (c) { return c.off; });
  if (off.length) h += '<div class="tp-sect"><span>Not in use</span></div><div class="glass">' + off.map(function (c) { return '<button class="tp-row" data-act="cardEdit" data-id="' + c.id + '"><span class="tp-tile">' + TP.svg('card') + '</span><span class="tp-t"><b>' + esc(c.name) + '</b><span>Reminders off</span></span></button>'; }).join('') + '</div>';
  /* statement history */
  var yr = CARD_YEAR || td.slice(0, 4); CARD_YEAR = yr;
  var cols = S.cards.filter(function (c) { return !c.off || Object.keys(S.statements).some(function (ym) { return ym.slice(0, 4) === yr && S.statements[ym][c.id]; }); });
  h += '<details class="glass hist"' + (S.cards.length ? '' : '') + '><summary><b>Statements · ' + yr + '</b><span class="small muted">Tap to open</span></summary><div class="flex" style="padding:0 14px 8px"><button class="chip" data-act="cardYear" data-a="-1">‹ ' + (+yr - 1) + '</button><button class="chip" data-act="cardYear" data-a="1">' + (+yr + 1) + ' ›</button></div><div class="tscroll"><table class="tp-table"><thead><tr><th>Due in</th>' + cols.map(function (c) { return '<th class="n">' + esc(c.name) + '</th>'; }).join('') + '<th class="n">Total</th></tr></thead><tbody>';
  var grand = 0;
  for (var m = 1; m <= 12; m++) {
    var ym = yr + '-' + pad(m), row = S.statements[ym] || {}, rt = 0;
    h += '<tr><td>' + MON[m - 1] + '</td>' + cols.map(function (c) { var st = row[c.id]; if (st) rt += +st.amt || 0; return '<td class="n"><button class="cellbtn ' + (st ? 'st-' + (st.st || 'none') : 'nil') + '" data-act="stmt" data-card="' + c.id + '" data-ym="' + ym + '">' + (st ? money(+st.amt, 1) : '—') + '</button></td>'; }).join('') + '<td class="n"><b>' + (rt ? money(rt) : '') + '</b></td></tr>';
    grand += rt;
  }
  h += '</tbody><tfoot><tr><td>Total</td>' + cols.map(function () { return '<td></td>'; }).join('') + '<td class="n">' + money(grand) + '</td></tr></tfoot></table></div><div class="small muted" style="padding:9px 14px">Green is paid, amber partial, italic planned. Tap a cell to change it.</div></details>';
  h += '<button class="tp-btn tp-ghost tp-block" data-act="ics">Add card dates to my calendar</button><p class="small muted center">Import the file once. Each import adds a new copy.</p>';
  return h;
};

/* ---------- bills ---------- */
/* timeline dots: one per due day this month; tap one to see what's due */
function billDotDays(dim) {
  var by = {}; S.bills.forEach(function (b) { if (b.freq === 'y' || b.freq === 'c' || !b.day || b.off) return; var d = Math.min(+b.day, dim); (by[d] = by[d] || []).push(b); });
  return Object.keys(by).map(function (k) { return { day: +k, list: by[k] }; }).sort(function (a, b) { return a.day - b.day; });
}
function billDotTap(d) {
  var pop = document.getElementById('mpop'); if (!pop) return;
  var td = today(), dnow = parseD(td), dim = new Date(dnow.getFullYear(), dnow.getMonth() + 1, 0).getDate(), days = billDotDays(dim), day = +d.a, at = -1;
  days.forEach(function (g, i) { if (g.day === day) at = i; });
  var dots = document.querySelectorAll('.mstrip .m'), open = !pop.hidden && pop.getAttribute('data-day') === String(day);
  [].forEach.call(dots, function (x) { x.classList.toggle('sel', !open && +x.getAttribute('data-a') === day); });
  if (open || at < 0) { pop.hidden = true; pop.removeAttribute('data-day'); return; }
  var g = days[at], dt = new Date(dnow.getFullYear(), dnow.getMonth(), g.day), n = g.day - dnow.getDate(), when = n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 0 ? 'in ' + n + ' days' : n === -1 ? 'yesterday' : -n + ' days ago';
  pop.setAttribute('data-day', day); pop.hidden = false;
  pop.innerHTML = '<div class="mpop-h"><button type="button" class="ibtn sm" data-act="billDot" data-a="' + (at > 0 ? days[at - 1].day : '') + '"' + (at > 0 ? '' : ' disabled') + ' aria-label="Earlier bill">' + TP.svg('back') + '</button><b>' + DOW[dt.getDay()] + ', ' + MON[dt.getMonth()] + ' ' + g.day + ' <span>' + when + '</span></b><button type="button" class="ibtn sm" data-act="billDot" data-a="' + (at < days.length - 1 ? days[at + 1].day : '') + '"' + (at < days.length - 1 ? '' : ' disabled') + ' aria-label="Later bill">' + TP.svg('chev') + '</button></div>' +
    g.list.map(function (b) { return '<button type="button" class="mpop-r" data-act="billEdit" data-id="' + b.id + '"><span>' + esc(b.name) + '</span><b>' + (+b.amount ? money(+b.amount) : 'No amount yet') + '</b></button>'; }).join('') +
    (g.list.length > 1 ? '<div class="mpop-t"><span>' + g.list.length + ' bills this day</span><b>' + money(g.list.reduce(function (t, b) { return t + (+b.amount || 0); }, 0)) + '</b></div>' : '');
}
PAGES.bills = function () {
  var td = today(), h = topBar('Bills', 'What leaves every month');
  var mo = S.bills.filter(function (b) { return b.freq !== 'y' && b.freq !== 'c'; }), yr = S.bills.filter(function (b) { return b.freq === 'y' || b.freq === 'c'; });
  var tm = mo.reduce(function (t, b) { return t + (billNow(b) ? billAmtOn(b, td) : 0); }, 0), ty = yr.reduce(function (t, b) { return t + (billNow(b) ? billMonthly({ amount: billAmtOn(b, td), freq: b.freq, n: b.n, unit: b.unit }) * 12 : 0); }, 0);
  var p = S.profile.pay || {}, monthlyPay = p.amt ? (+p.amt) * (+p.every === 15 ? 2 : +p.every === 30 ? 1 : 30.44 / (+p.every || 7)) : 0;
  var dnow = parseD(td), dim = new Date(dnow.getFullYear(), dnow.getMonth() + 1, 0).getDate();
  h += '<div class="glass hero tp-rise"><div class="flex" style="justify-content:space-between;align-items:baseline"><span class="label">Each month</span><span class="disp" style="font-size:32px;font-weight:700" data-count="' + r2(tm + ty / 12) + '">' + money(tm + ty / 12) + '</span></div>' +
    '<div class="heroMath" style="margin-top:2px">' + money(tm) + ' monthly + ' + money(ty / 12) + ' set aside for bills that aren\u2019t monthly' + (monthlyPay ? '. About ' + Math.round((tm + ty / 12) / monthlyPay * 100) + '% of take-home.' : '.') + '</div>' +
    '<div class="mstrip" role="group" aria-label="Bill due days across ' + MONTHS[dnow.getMonth()] + '. Tap a dot to see the bill."><span class="track"></span><span class="done" style="width:' + (dnow.getDate() / dim * 100).toFixed(1) + '%"></span>' +
    billDotDays(dim).map(function (g) { return '<button type="button" class="m' + (g.day <= dnow.getDate() ? ' paid' : '') + '" data-act="billDot" data-a="' + g.day + '" style="left:' + (g.day / dim * 100).toFixed(1) + '%" aria-label="' + esc(ordinal(g.day) + ': ' + g.list.map(function (b) { return b.name + ' ' + money(+b.amount || 0); }).join(', ')) + '"></button>'; }).join('') +
    '<span class="lab" style="left:0">1st</span><span class="lab now" style="left:' + Math.min(80, Math.max(12, dnow.getDate() / dim * 100 - 4)).toFixed(1) + '%">Today</span><span class="lab" style="right:0">' + ordinal(dim) + '</span></div><div id="mpop" class="mpop" hidden></div></div>';
  h += '<div class="tp-sect"><span>Your bills</span><span class="sp"></span><button data-act="billEdit">+ Add bill</button></div>';
  if (!S.bills.length) h += '<div class="glass"><div class="empty">Rent, car, phone, internet, subscriptions. Add each once.<br><button class="tp-btn tp-sm" data-act="billEdit">Add a bill</button></div></div>';
  h += billsBody(td, ty);
  var sum = function (l) { return money(l.reduce(function (t, b) { return t + (+b.amount || 0); }, 0)); };
  var subs = mo.filter(function (b) { return !b.off && b.amount && +b.amount < 60; });
  if (subs.length >= 3) h += '<div class="solid"><b>Small recurring charges: ' + sum(subs) + ' a month across ' + subs.length + '.</b><div class="muted" style="margin-top:4px">' + esc(subs.map(function (b) { return b.name; }).join(', ')) + '. Anything you don’t use? Tap it and mark it paused.</div></div>';
  return h;
};

/* ---------- explore ---------- */
PAGES.explore = function () {
  var h = topBar('Explore', 'Daily line, trips, markets, tools', 'home');
  h += '<div class="glass hero tp-rise"><span class="label">Today’s line</span><div class="disp" id="sayTxt" style="font-size:22px;font-weight:600;line-height:1.3;margin:8px 0 12px">' + esc(sayFor(SAY_OFF)) + '</div><div class="flex"><button class="pillbtn" data-act="say">Another</button><button class="pillbtn" data-act="go" data-a="settings">Write my own</button></div></div>';
  h += '<div class="solid tp-rise tipcard" style="--i:1"><span class="tp-tile">' + TP.svg('bulb') + '</span><span><b>Money tip</b><span class="muted" style="display:block;margin-top:2px" id="tipTxt">' + esc(tipFor(TIP_OFF)) + '</span><button class="pillbtn" style="margin-top:8px" data-act="tip">Next tip</button></span></div>';
  var trips = S.goals.filter(function (g) { return g.kind === 'trip'; });
  h += '<div class="tp-sect"><span>Trips · fare watch</span><span class="sp"></span><button data-act="goalEdit" data-kind="trip">+ Add trip</button></div>';
  h += trips.length ? trips.map(tripCard).join('') : '<div class="glass"><div class="empty">Add a trip with a route, dates, and a fare you’d be happy to pay. Log fares as you see them.</div></div>';
  h += '<div class="tp-sect"><span>Markets you follow</span><span class="sp"></span><button data-act="watchAdd">+ Ticker</button></div>';
  h += '<div class="chips" style="margin-bottom:10px">' + S.watch.map(function (w) { return '<button class="chip" data-act="watchDel" data-a="' + esc(w.sym) + '" aria-label="Remove ' + esc(w.sym) + '">' + esc(w.sym) + ' ×</button>'; }).join('') + S.topics.map(function (t) { return '<button class="chip" data-act="topicDel" data-a="' + esc(t) + '" aria-label="Remove topic ' + esc(t) + '">' + esc(t) + ' ×</button>'; }).join('') + '<button class="chip" data-act="topicAdd">+ News topic</button></div>';
  h += '<div id="mkt">' + (Sync.on() ? TP.loading('Getting quotes and headlines…') : marketOffline()) + '</div>';
  h += '<p class="small muted">For following along, not advice to buy or sell.</p>';
  h += '<div class="tp-sect"><span>Tools</span></div><div class="glass">' +
    [['together', 'people', 'Together', 'Shared bills, paybacks, and goals with your partner'], ['credit', 'trend', 'Credit score', 'Your scores and card use vs. limits'], ['spending', 'chart', 'Spending', 'Everything you logged, by category and card'], ['checkin', 'pencil', 'Weekly check-in', 'Balances, last week, next week'], ['play', 'sliders', 'What if', 'Timelines, borrow vs. savings, card interest'], ['goals', 'target', 'All goals', 'Savings, payoffs, trips'], ['history', 'calendar', 'Past check-ins', 'Every week you logged'], ['settings', 'gear', 'Settings', 'Payday, reminders, sync, look, backup']].map(function (x) { return '<button class="tp-row" data-act="go" data-a="' + x[0] + '"><span class="tp-tile">' + TP.svg(x[1]) + '</span><span class="tp-t"><b>' + x[2] + '</b><span>' + x[3] + '</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>'; }).join('') + '</div>';
  h += '<div class="tp-sect"><span>Ideas to try</span><span class="sp"></span><button data-act="ideaAdd">+ Add</button></div><div class="glass">' +
    (S.ideas.length ? S.ideas.map(function (i) { return '<div class="tp-row static"><input type="checkbox" id="idea_' + i.id + '" data-act="ideaToggle" data-id="' + i.id + '" ' + (i.done ? 'checked' : '') + ' class="tick"><label class="tp-t" for="idea_' + i.id + '"><b style="' + (i.done ? 'text-decoration:line-through;opacity:.6' : '') + '">' + esc(i.text) + '</b>' + (i.diff ? '<span>Worth about ' + esc(i.diff) + '</span>' : '') + '</label>' + myNoteBtn('idea', i.id, i.text) + '<button class="chip" data-act="ideaDel" data-id="' + i.id + '" aria-label="Remove idea" style="margin-left:8px">×</button></div>'; }).join('') : '<div class="empty">Small moves you want to test.</div>') + '</div>';
  return h;
};
function tripCard(g) {
  var t = g.trip || {}, log = t.log || [], lastP = log.length ? log[log.length - 1].p : null, low = log.length ? Math.min.apply(null, log.map(function (x) { return x.p; })) : null;
  var q = 'Flights from ' + (t.from || '') + ' to ' + (t.to || '') + (t.depart ? ' on ' + t.depart : '') + (t.ret ? ' through ' + t.ret : '');
  var good = lastP != null && t.fare && lastP <= +t.fare;
  var verdict = lastP == null ? 'Log a fare to start the watch.' : (t.fare ? (good ? 'At or under your target. Worth booking.' : money(lastP - t.fare) + ' over your ' + money(+t.fare) + ' target.') : 'Add a target fare in Edit trip.');
  return '<div class="glass pad"><div class="flex" style="justify-content:space-between;align-items:baseline"><b style="font-size:16px">' + esc(g.name) + '</b><span class="small muted">' + esc((t.from || '?') + ' → ' + (t.to || '?')) + (t.depart ? ' · ' + shortDate(t.depart) + (t.ret ? '–' + shortDate(t.ret) : '') : '') + '</span></div>' +
    '<div class="flex mt" style="flex-wrap:nowrap"><span class="grow"><span class="small muted">' + (lastP != null ? 'Last fare you logged · ' + shortDate(log[log.length - 1].d) : 'No fares logged') + '</span><b class="disp" style="display:block;font-size:28px">' + (lastP != null ? money(lastP) : '—') + '</b><span class="small" style="color:' + (good ? 'var(--ok)' : 'var(--hi)') + ';font-weight:600">' + esc(verdict) + '</span></span>' + (log.length > 1 ? spark(log.map(function (x) { return x.p; }), 'var(--c1)') : '') + '</div>' +
    '<div class="kv mt"><span>Trip fund</span><b>' + money(goalNow(g)) + ' of ' + money(+g.target || 0) + '</b></div><span class="bar thin"><i style="width:' + goalPct(g).toFixed(1) + '%"></i></span>' +
    (low != null && low !== lastP ? '<div class="small muted" style="margin-top:6px">Lowest you’ve seen: ' + money(low) + '</div>' : '') + (t.points ? '<div class="small muted" style="margin-top:6px">Points you could use: ' + (+t.points).toLocaleString() + '</div>' : '') +
    '<div class="flex mt" style="flex-wrap:nowrap"><div class="money grow"><input class="tp-input" id="fare_' + g.id + '" inputmode="decimal" placeholder="Fare you see today" aria-label="Fare you see today"></div><button class="tp-btn tp-sm" data-act="fareLog" data-id="' + g.id + '">Log</button></div>' +
    '<div class="flex mt"><a class="tp-btn tp-ghost tp-sm" target="_blank" rel="noopener" href="https://www.google.com/travel/flights?q=' + encodeURIComponent(q) + '">Google Flights</a><button class="tp-btn tp-ghost tp-sm" data-act="goalEdit" data-id="' + g.id + '">Edit trip</button>' + (g.trip && g.trip.plan ? tripBtn(g, 'mine') : '') + '</div>' +
    '<p class="small muted mb0">Turn on “Track prices” on Google Flights and Google emails you when the fare moves.</p></div>';
}
function marketOffline() {
  return '<div class="glass news">' + S.watch.map(function (w) { return '<a target="_blank" rel="noopener" href="https://www.google.com/search?q=' + encodeURIComponent(w.sym + ' stock price') + '">' + esc(w.sym) + (w.label ? ' · ' + esc(w.label) : '') + '<span>Open price on Google · live quotes need sync on</span></a>'; }).join('') +
    '<a target="_blank" rel="noopener" href="https://www.freddiemac.com/pmms">This week’s average mortgage rates<span>Freddie Mac</span></a>' +
    S.topics.map(function (t) { return '<a target="_blank" rel="noopener" href="https://news.google.com/search?q=' + encodeURIComponent(t) + '">News: ' + esc(t) + '<span>Google News</span></a>'; }).join('') + '</div>';
}
function loadMarkets(force) {
  var box = document.getElementById('mkt'); if (!box || !Sync.on()) return;
  Sync.market(force).then(function (d) {
    var b = document.getElementById('mkt'); if (VIEW !== 'explore' || !b) return;
    var h = '';
    if (d.mortgage && d.mortgage.rate != null) {
      var amt = 400000, pay = function (r) { var i = r / 100 / 12; return amt * i / (1 - Math.pow(1 + i, -360)); }, step = pay(d.mortgage.rate + .25) - pay(d.mortgage.rate);
      h += '<div class="deep"><div class="small muted">30-year mortgage rate · U.S. average · week of ' + esc(d.mortgage.date) + '</div><div class="flex" style="align-items:baseline"><b class="disp" style="font-size:34px">' + d.mortgage.rate.toFixed(2) + '%</b>' + (d.mortgage.prev != null ? '<span class="small" style="font-weight:700">' + (d.mortgage.rate <= d.mortgage.prev ? '▼ ' : '▲ ') + Math.abs(d.mortgage.rate - d.mortgage.prev).toFixed(2) + ' vs last week</span>' : '') + '</div><div class="small" style="margin-top:4px">What it means for you: on a $400K loan, each 0.25% is about ' + money(step) + ' a month in principal and interest.</div>' + mortChart(d.mortgage) + '</div>';
    }
    if (d.quotes && d.quotes.length) h += '<div class="glass">' + d.quotes.map(function (q) { var w = S.watch.filter(function (x) { return x.sym === q.sym; })[0] || {}; return '<div class="tp-row static"><span class="tp-t"><b>' + esc(q.sym) + '</b><span>' + esc(w.label || '') + (q.date ? ' · ' + esc(q.date) : '') + '</span></span><span class="amt">' + (q.price != null ? money(q.price, 1) : '—') + '</span>' + (q.pct != null ? '<span class="tp-pill ' + (q.pct >= 0 ? 'tp-ok' : 'tp-bad') + '">' + (q.pct >= 0 ? '▲ +' : '▼ ') + q.pct.toFixed(2) + '%</span>' : '') + '</div>'; }).join('') + '</div>';
    if (d.news && d.news.length) h += '<div class="tp-sect"><span>Headlines</span><span class="sp"></span><button data-act="mktRefresh">Refresh</button></div><div class="glass news">' + d.news.filter(function (n) { return /^https?:\/\//i.test(n.link || ''); }).map(function (n) { return '<a target="_blank" rel="noopener" href="' + esc(n.link) + '">' + esc(n.title) + '<span>' + esc([n.source, n.topic, n.date].filter(Boolean).join(' · ')) + '</span></a>'; }).join('') + '</div>';
    if (d.errors && d.errors.length) h += '<p class="small muted">Some sources didn’t answer: ' + esc(d.errors.join('; ')) + '</p>';
    b.innerHTML = h || '<div class="glass"><div class="empty">Nothing came back. Add a ticker or topic.</div></div>';
  }).catch(function (e) { var b = document.getElementById('mkt'); if (b) b.innerHTML = '<div class="tp-err">Couldn’t reach your Sheet script: ' + esc(e.message || 'offline') + '</div>' + marketOffline(); });
}

/* ---------- goals, history ---------- */
PAGES.goals = function () {
  var h = topBar('Goals', 'What the money is for', 'home');
  var gs = S.goals.filter(function (g) { return g.kind !== 'trip'; });
  h += '<div class="tp-sect"><span>Goals</span><span class="sp"></span><button data-act="goalEdit">+ Add goal</button></div>';
  h += gs.length ? gs.map(function (g, i) {
    var pct = goalPct(g), pace = goalPace(g), rp = g.acct ? recentPace(g.acct, 180) : null, lines = '';
    lines += g.kind === 'payoff' ? '<div class="kv"><span>Paid so far</span><b>' + money(goalNow(g)) + '</b></div>' : '<div class="kv"><span>To go</span><b>' + money(goalLeft(g)) + '</b></div>';
    if (g.due) lines += '<div class="kv"><span>Target date</span><b>' + longDate(g.due) + '</b></div>';
    if (pace != null && pct < 100) lines += '<div class="kv"><span>Pace needed</span><b>' + money(pace) + ' a month</b></div>';
    if (rp != null && g.kind === 'save') lines += '<div class="kv"><span>Your pace, last 6 months</span><b>' + signed(rp) + ' a month</b></div>';
    return '<div class="glass pad tp-rise" style="--i:' + i + '"><div class="flex" style="flex-wrap:nowrap"><span class="grow"><b style="font-size:16px">' + esc(g.name) + '</b><span class="bigsum" style="display:block">' + (g.kind === 'payoff' ? money(+g.manual || 0) + ' <span class="small muted">left of ' + money(+g.target) + '</span>' : money(goalNow(g)) + ' <span class="small muted">of ' + money(+g.target) + '</span>') + '</span></span>' + ring(pct) + '</div>' + lines + (g.note ? '<p class="small muted mb0">' + esc(g.note) + '</p>' : '') +
      '<div class="flex mt"><button class="tp-btn tp-ghost tp-sm" data-act="goalEdit" data-id="' + g.id + '">Edit</button>' + (g.kind === 'save' ? '<button class="tp-btn tp-ghost tp-sm" data-act="playGoal" data-id="' + g.id + '">Play with the timeline</button>' : '') + myNoteBtn('goal', g.id, g.name, 1) + '</div></div>';
  }).join('') : '<div class="glass"><div class="empty">A goal turns a balance into a reason.<br><button class="tp-btn tp-sm" data-act="goalEdit">Add a goal</button></div></div>';
  var trips = S.goals.filter(function (g) { return g.kind === 'trip'; });
  if (trips.length) h += '<div class="tp-sect"><span>Trips</span></div>' + trips.map(tripCard).join('');
  return h;
};
PAGES.history = function () {
  var h = topBar('Past check-ins', 'Every week you logged', 'explore');
  var ws = S.weeks.filter(function (w) { return !w.planned; }).slice().reverse();
  if (!ws.length) return h + '<div class="glass"><div class="empty">No check-ins yet.</div></div>';
  h += '<div class="glass"><div class="tscroll"><table class="tp-table"><thead><tr><th>Week of</th><th class="n">In</th><th class="n">Bills + cards</th><th class="n">Spent</th><th>Mostly</th></tr></thead><tbody>' + ws.map(function (w) {
    var cats = w.cats ? Object.keys(w.cats).sort(function (a, b) { return w.cats[b] - w.cats[a]; }).slice(0, 2).join(', ') : '';
    return '<tr><td>' + shortDate(w.date) + ' ' + w.date.slice(0, 4) + (w.app ? '' : ' · old sheet') + '</td><td class="n">' + money((+w.payroll || 0) + (+w.other || 0)) + '</td><td class="n">' + money(+w.out || 0) + '</td><td class="n">' + (w.spendTotal != null ? money(w.spendTotal) : '') + '</td><td class="muted">' + esc(cats || (w.note || '').slice(0, 30)) + '</td></tr>';
  }).join('') + '</tbody></table></div></div><p class="small muted">Weeks marked “old sheet” came from your spreadsheet. Treat them as rough.</p>';
  return h;
};

/* ---------- check-in flow ---------- */
function ckInit() {
  var last = lastSnap(), td = today();
  /* compare against your last check-in, not an automatic bank update */
  var before = S.snaps.filter(function (x) { return x.date < td; }), manual = before.filter(function (x) { return !x.auto; });
  var prev = manual.length ? manual[manual.length - 1] : (before.length ? before[before.length - 1] : null);
  CK = { step: 0, prev: prev, bal: {}, src: {}, cards: {}, stmt: {}, moves: [], inc: [], paid: {}, cats: [], invest: '', spend: null, save: null };
  S.accounts.filter(function (a) { return !a.closed; }).forEach(function (a) { CK.bal[a.id] = acctBal(a.id); });
  S.cards.filter(function (c) { return !c.off; }).forEach(function (c) { CK.cards[c.id] = cardBal(c); });
  var from = prev ? addDays(prev.date, 1) : addDays(td, -6), p = S.profile.pay || {};
  CK.from = from; CK.to = td;
  paydaysBetween(from, td).forEach(function (d) { CK.inc.push({ label: 'Paycheck · ' + shortDate(d), amt: +p.amt || 0, kind: 'pay' }); });
  eventsBetween(from, td).forEach(function (e) { if (e.type === 'inc') CK.inc.push({ label: e.title + ' · ' + shortDate(e.date), amt: e.amt, kind: 'other' }); });
  if (!CK.inc.length) CK.inc.push({ label: 'Paycheck', amt: 0, kind: 'pay' });
  CK.known = [];
  eventsBetween(from, td).forEach(function (e) {
    if (e.type === 'bill' && e.amt && !billOnCard(e)) CK.known.push({ k: 'b' + e.title + e.date, label: e.title, date: e.date, amt: e.amt, card: '' });
    if (e.type === 'due') { var a = cardDueAmt(e); if (a) CK.known.push({ k: 'c' + e.card + e.date, label: e.title.replace(/ payment due| due/i, '') + ' payment', date: e.date, amt: a, card: e.card }); }
  });
  CK.known.forEach(function (x) { CK.paid[x.k] = true; });
  if (INBOX) ckApplyInbox();
}
function ckStart() {
  closeSheet(); ckInit(); VIEW = 'checkin'; render();
  if (typeof BANK !== 'undefined' && BANK.on()) BANK.refresh(false).then(function () { if (VIEW === 'checkin' && CK && CK.step === 0) { BANK.fillCheckin(); rerender(); } });
  if (Sync.sheet()) {
    INBOX_ERR = '';
    Sync.inbox().then(function (items) { INBOX = items || []; ckApplyInbox(); if (VIEW === 'checkin' && CK && CK.step === 0) rerender(); })
      .catch(function (e) { INBOX_ERR = e.message || 'offline'; if (VIEW === 'checkin' && CK && CK.step === 0) rerender(); });
  }
}
function matchItem(obj, item) {
  if (!obj.match) return false;
  var hay = ((item.from || '') + ' ' + (item.subject || '') + ' ' + (item.last4 || '') + ' ' + (item.snippet || '')).toLowerCase();
  return obj.match.toLowerCase().split(',').map(function (w) { return w.trim(); }).filter(Boolean).every(function (w) { return hay.indexOf(w) >= 0; });
}
function ckApplyInbox() {
  if (!INBOX || !CK) return;
  var since = CK.prev ? CK.prev.date : addDays(today(), -8), newest = function (list) { return list.sort(function (a, b) { return a.date < b.date ? 1 : -1; })[0]; };
  S.accounts.forEach(function (a) { if (a.closed || CK.src[a.id] === 'typed') return; var it = newest(INBOX.filter(function (i) { return i.kind === 'balance' && i.date >= since && matchItem(a, i); })); if (it) { CK.bal[a.id] = it.amount; CK.src[a.id] = 'From email ' + shortDate(it.date); } });
  var added = 0;
  S.cards.forEach(function (c) {
    if (c.off) return;
    var bal = newest(INBOX.filter(function (i) { return i.kind === 'balance' && i.date >= since && matchItem(c, i); })); if (bal && CK.src['c_' + c.id] !== 'typed') { CK.cards[c.id] = bal.amount; CK.src['c_' + c.id] = 'From email ' + shortDate(bal.date); }
    INBOX.filter(function (i) { return (i.kind === 'statement' || i.kind === 'due') && matchItem(c, i); }).forEach(function (i) {
      var dd = parseD(i.date), due = i.due || (c.dueDay ? ymd(clampDay(dd.getFullYear(), dd.getMonth() + (+c.dueDay <= dd.getDate() ? 1 : 0), +c.dueDay)) : null);
      if (!due) return; var ym = due.slice(0, 7); S.statements[ym] = S.statements[ym] || {};
      if (!S.statements[ym][c.id]) { S.statements[ym][c.id] = { amt: i.amount, st: '', src: 'email' }; added++; }
    });
  });
  if (added) { CK.newStmts = (CK.newStmts || 0) + added; save(true); }
}
function ckCash() { var t = 0; S.accounts.forEach(function (a) { if (!a.closed && (a.kind === 'spend' || a.kind === 'save') && CK.bal[a.id] != null) t += num(CK.bal[a.id]); }); return r2(t); }
function ckCards() { var t = 0; Object.keys(CK.cards).forEach(function (k) { t += num(CK.cards[k]); }); return r2(t); }
function prevCardsTotal(prev) { if (!prev) return null; if (prev.cards && Object.keys(prev.cards).length) return Object.keys(prev.cards).reduce(function (t, k) { return t + (+prev.cards[k] || 0); }, 0); return prev.cc != null && prev.cc !== '' ? +prev.cc : null; }
function ckMath() {
  var prev = CK.prev, prevCash = prev ? snapCash(prev) : null, prevCards = prevCardsTotal(prev);
  var inc = CK.inc.reduce(function (t, x) { return t + num(x.amt); }, 0), outBills = 0, outCards = 0;
  CK.known.forEach(function (x) { if (!CK.paid[x.k]) return; if (x.card) outCards += x.amt; else outBills += x.amt; });
  var invest = 0, moveOut = 0, moveIn = 0;
  CK.moves.forEach(function (mv) { var a = num(mv.amt), acct = byId(S.accounts, mv.to); if (!a) return; if (!acct) moveOut += a; else if (acct.kind === 'invest' || acct.kind === 'retire') { invest += a; moveOut += a; } else moveIn += a; });
  var cash = ckCash(), cards = ckCards();
  var gap = prevCash == null ? null : r2(inc - outBills - outCards - moveOut - (cash - prevCash));
  var logged = (S.txns || []).filter(function (x) { return x.date >= CK.from && x.date <= CK.to; }), loggedCash = sumAmt(logged.filter(function (x) { return x.src.indexOf('a:') === 0; })), loggedCards = sumAmt(logged.filter(function (x) { return x.src.indexOf('c:') === 0; }));
  var cardSpend = prevCards == null ? null : r2(cards - prevCards + outCards);
  return { inc: r2(inc), outBills: r2(outBills), outCards: r2(outCards), invest: r2(invest), moveOut: r2(moveOut), logged: logged, loggedCash: loggedCash, loggedCards: loggedCards, unlogged: gap == null ? null : r2(gap - loggedCash), cash: cash, prevCash: prevCash, cards: cards, prevCards: prevCards, gap: gap, cardSpend: cardSpend,
    total: r2(Math.max(0, gap || 0) + Math.max(0, cardSpend || 0)) };
}
function ckCalc() {
  var el = document.getElementById('ck_gap'); if (!el || !CK) return;
  CK.inc.forEach(function (x, i) { var a = document.getElementById('ci_' + i), l = document.getElementById('cl_' + i); if (a) x.amt = num(a.value); if (l) x.label = l.value; });
  CK.moves.forEach(function (mv, i) { var a = document.getElementById('mv_a_' + i), t = document.getElementById('mv_t_' + i); if (a) mv.amt = a.value; if (t) mv.to = t.value; });
  var as = autoSave(); CK.inc.forEach(function (x, i) { var n = document.getElementById('ca_' + i); if (n && as) n.textContent = (x.bank ? 'From your bank. ' : x.miss ? 'Not in your bank yet: amount from your payday setting. ' : '') + as.pct + '% auto-saved to ' + as.name + ': ' + money(autoSaveOf(x.amt), 1) + ' \u00b7 ' + money(netPay(x.amt), 1) + ' to spend'; });
  var m = ckMath(), h = '';
  if (m.gap == null) h = '<b>First check-in.</b> Next time, Tally compares against today’s balances and works out where the money went.';
  else if (m.gap > 25 && m.loggedCash && m.unlogged <= 25) h = '<b>Everything adds up.</b> You logged ' + money(m.loggedCash) + ' from your accounts, which covers what left them.';
  else if (m.gap > 25) h = (m.loggedCash ? 'You logged ' + money(m.loggedCash) + ' from your accounts. ' : '') + '<b>' + money(m.loggedCash ? m.unlogged : m.gap) + ' more left your accounts that isn\u2019t logged.</b> Where did it mostly go? Pick any. Card payments and transfers don’t count as spending.';
  else if (m.gap < -25) h = '<b>' + money(-m.gap) + ' more is here than this adds up to.</b> Income not listed, or a payment above that didn\u2019t happen or came from another account. Fix it above, or leave it.';
  else h = '<b>Everything adds up.</b> Your balances moved the way you described.';
  el.innerHTML = h;
  var cs = document.getElementById('ck_cardspend');
  if (cs) cs.innerHTML = m.cardSpend == null ? '' : 'On cards: <b>' + money(Math.max(0, m.cardSpend)) + '</b> spent (balances moved ' + signed(m.cards - m.prevCards) + ', plus ' + money(m.outCards) + ' you paid off' + (m.bt ? ', minus ' + money(m.bt) + ' moved to your cash as a balance transfer' : '') + ').';
  var tot = document.getElementById('ck_total'); if (tot) tot.textContent = m.gap == null ? '' : 'Everyday spending this stretch: ' + money(m.total);
  var ch = document.getElementById('ck_chips'); if (ch) ch.style.display = m.gap != null && m.gap > 25 && m.unlogged > 25 ? '' : 'none';
  if (cs && m.cardSpend != null && m.loggedCards) cs.innerHTML += ' You logged ' + money(m.loggedCards) + ' of it.';
}
function ckNextWindow() { var td = today(), np = nextPayday(addDays(td, 1)), end = addDays(td, 7); if (np && np > end && daysBetween(td, np) <= 16) end = np; return { from: addDays(td, 1), to: end }; }
function ckPlanDefaults() {
  var w = ckNextWindow(), p = S.profile.pay || {}, pays = r2(paydaysBetween(w.from, w.to).length * netPay(p.amt)), autoAmt = r2(paydaysBetween(w.from, w.to).length * autoSaveOf(p.amt));
  pays = r2(pays + incomeBetween(w.from, w.to).total);
  var due = dueBetween(w.from, w.to), bills = 0, cards = 0; due.list.forEach(function (x) { if (x.e.type === 'due') cards += x.amt; else bills += x.amt; });
  if (CK.spend == null) { var avg = avgWeeklySpend(), m = ckMath(), base = avg != null ? avg : (m.gap != null ? m.total : 300); CK.spend = Math.max(0, Math.round((base || 300) / 10) * 10); }
  if (CK.save == null) CK.save = Math.max(0, Math.round((pays - bills - cards - CK.spend) / 10) * 10);
  return { w: w, pays: pays, auto: autoAmt, bills: r2(bills), cards: r2(cards), due: due };
}
PAGES.checkin = function () {
  if (!CK) ckInit();
  var st = CK.step, h = '<div class="sxhead flowhead"><button class="ibtn" data-act="ckBack" aria-label="' + (st && st < 3 ? 'Back' : 'Close') + '">' + TP.svg(st && st < 3 ? 'back' : 'close') + '</button><span class="stepdots">' + [0, 1, 2].map(function (i) { return '<i class="' + (i <= st ? 'on' : '') + '"></i>'; }).join('') + '</span><span class="small muted">' + (st < 3 ? st + 1 + ' of 3' : 'Done') + '</span></div>';
  if (st === 0) {
    h += '<div class="tp-rise"><div class="eyebrow muted">Look back · ' + (CK.prev ? shortDate(CK.from) + ' to ' + shortDate(CK.to) : 'first check-in') + '</div><h2 class="flowh">Confirm your balances</h2><p class="muted flowp">' + (INBOX ? 'Filled in from your bank emails where they matched, and your last numbers elsewhere.' : Sync.sheet() ? (INBOX_ERR ? 'Couldn’t read your email (' + esc(INBOX_ERR) + '). Using your last numbers.' : 'Checking your bank emails… You can start typing.') : (bankFed('x') != null ? 'Your bank filled in what it covers. The rest is yours to type.' : 'Filled in from last time. Change what moved.')) + '</p></div>';
    var acc = S.accounts.filter(function (a) { return !a.closed; });
    if (!acc.length) h += '<div class="glass"><div class="empty">No accounts yet.<br><button class="tp-btn tp-sm" data-act="acctEdit">Add an account</button></div></div>';
    else if (bankFed('x') != null) {
      var ckRow = function (a) { var s = CK.src[a.id], fed = bankFed('a:' + a.id); return '<div class="tp-row static"><span class="tp-t"><b>' + esc(a.name) + '</b><span>' + (fed ? '<i class="bkdot"></i>' : '') + esc(s && s !== 'typed' ? s : (fed ? 'From your bank' : KIND_NAME[a.kind]) + ' · last ' + money(acctBal(a.id))) + '</span></span><div class="money balin"><input class="tp-input" data-ckbal="' + a.id + '" inputmode="decimal" value="' + esc(r2(CK.bal[a.id])) + '" aria-label="' + esc(a.name) + ' balance"></div></div>'; };
      var mine = acc.filter(function (a) { return !bankFed('a:' + a.id); }), theirs = acc.filter(function (a) { return bankFed('a:' + a.id); });
      if (mine.length) h += '<div class="tp-sect"><span>Type these in · ' + mine.length + '</span></div><p class="small muted" style="margin:-4px 2px 8px">Your bank connection doesn’t cover these. Open each one and copy the balance.</p><div class="glass">' + mine.map(ckRow).join('') + '</div>';
      if (theirs.length) h += '<div class="tp-sect"><span>Already filled from your bank · ' + theirs.length + '</span></div><p class="small muted" style="margin:-4px 2px 8px">Nothing to do unless one looks wrong. Banks can run a day behind.</p>' + bankLateList().map(function (l) { return '<p class="banklate small"><b>' + esc(l.conn) + ' hasn’t sent new numbers since ' + shortDate(l.date) + '.</b> Type today’s balance for ' + esc(l.to.join(', ') || 'its accounts') + '. Tally keeps your number until the bank catches up.</p>'; }).join('') + '<div class="glass">' + theirs.map(ckRow).join('') + '</div>';
    }
    else h += '<div class="glass">' + acc.map(function (a) { var s = CK.src[a.id]; return '<div class="tp-row static"><span class="tp-t"><b>' + esc(a.name) + '</b><span>' + esc(s && s !== 'typed' ? s : KIND_NAME[a.kind] + ' · last ' + money(acctBal(a.id))) + '</span></span><div class="money balin"><input class="tp-input" data-ckbal="' + a.id + '" inputmode="decimal" value="' + esc(r2(CK.bal[a.id])) + '" aria-label="' + esc(a.name) + ' balance"></div></div>'; }).join('') + '</div>';
    var cs = S.cards.filter(function (c) { return !c.off; });
    if (cs.length) h += '<div class="tp-sect"><span>Cards</span></div><p class="small muted" style="margin:-4px 2px 8px">Balance now is everything on the card. Statement is what\u2019s due on the due date' + (bankFed('x') != null ? ', and your bank connection doesn\u2019t send it, so you type it' : '') + '.</p><div class="glass">' + cs.map(function (c) { var s = CK.src['c_' + c.id], due = nextDueDate(c.dueDay, today()), sv = CK.stmt[c.id] != null ? CK.stmt[c.id] : (stmtFor(c.id, due) ? stmtFor(c.id, due).amt : ''); return '<div class="ckc"><div class="ckc-h"><b>' + esc(c.name) + '</b><span>' + (bankFed('c:' + c.id) ? '<i class="bkdot"></i>' : '') + esc(s && s !== 'typed' ? s : (bankFed('c:' + c.id) === false ? 'You update · last ' : 'Last ') + money(cardBal(c))) + '</span></div><div class="ckc-f"><div><span class="small muted">Balance now</span><div class="money"><input class="tp-input" data-ckcard="' + c.id + '" inputmode="decimal" value="' + esc(r2(CK.cards[c.id])) + '" aria-label="' + esc(c.name) + ' balance now"></div></div>' + (due ? '<div><span class="small muted">Statement due ' + shortDate(due) + '</span><div class="money"><input class="tp-input" data-ckstmt="' + c.id + '" inputmode="decimal" value="' + esc(sv) + '" placeholder="Not out yet" aria-label="' + esc(c.name) + ' statement balance"></div></div>' : '') + '</div></div>'; }).join('') + '</div>';
    if (CK.newStmts) h += '<div class="solid">Found ' + CK.newStmts + ' new card statement' + (CK.newStmts > 1 ? 's' : '') + ' in your email. They’re on the Cards tab and in your plan.</div>';
    var lsn = scoreSnaps(), lsd = lsn.length ? lsn[lsn.length - 1] : null, sdue = !lsd || daysBetween(lsd.date, today()) >= 28;
    h += '<div class="tp-sect"><span>Credit score' + (sdue ? '' : ' (optional this week)') + '</span></div><div class="glass pad"><div class="fgrid">' + textField('ck_tu', 'TransUnion', CK.tu != null ? CK.tu : '', lsd ? 'Last ' + parseScore(lsd.score).tu : 'e.g. 724', 'number') + textField('ck_eq', 'Equifax', CK.eq != null ? CK.eq : '', lsd && parseScore(lsd.score).eq ? 'Last ' + parseScore(lsd.score).eq : 'e.g. 766', 'number') + '</div><p class="small muted mb0">' + (sdue ? 'Open Credit Karma and copy both numbers. ' : '') + (lsd ? 'Last entered ' + shortDate(lsd.date) + '.' : 'Leave blank to skip.') + '</p></div>';
    if (CK.prev) h += '<div class="deep small" id="ck_cashline"></div>';
    h += '<button class="tp-btn tp-block mt big1" data-act="ckNext">Looks right</button>';
  } else if (st === 1) {
    h += '<div class="tp-rise"><div class="eyebrow muted">Look back</div><h2 class="flowh">What came in and went out</h2><p class="muted flowp">' + (CK.prev ? 'Since your last check-in: ' + shortDate(CK.from) + ' to today. ' : '') + (CK.bankFilled ? 'Filled in from your bank where it could. Fix anything that’s off.' : 'The known stuff is filled in. Fix amounts, uncheck what didn’t happen, add anything else.') + '</p></div>';
    h += '<div class="tp-sect"><span>Came in</span><span class="sp"></span><button data-act="ckAddInc">+ Other income</button></div><div class="glass">' + CK.inc.map(function (x, i) { return '<div class="tp-row static"><span class="tp-t">' + (x.kind === 'pay' ? '<b>' + esc(x.label) + '</b><span id="ca_' + i + '">' + (autoSave() ? '' : x.bank ? 'From your bank: ' + esc(x.bank) : x.miss ? 'Not in your bank yet. Amount from your payday setting' : 'From your payday setting') + '</span>' : x.bank ? '<b>' + esc(x.label) + '</b><span>' + esc(x.kind === 'bt' ? 'Not income: money from a card. Comes off card spending' : x.kind === 'back' ? 'Friends paying you back. Comes off your spending' : 'From your bank') + '</span>' : '<input class="tp-input" id="cl_' + i + '" value="' + esc(x.label) + '" placeholder="Source, e.g. Bonus" aria-label="Income source">') + '</span><div class="money balin"><input class="tp-input" id="ci_' + i + '" inputmode="decimal" value="' + (x.amt ? esc(x.amt) : '') + '" placeholder="0" aria-label="' + esc(x.label || 'Income') + ' amount"></div></div>'; }).join('') + '</div>';
    h += '<div class="tp-sect"><span>Went out · bills and card payments</span></div><div class="glass">' + (CK.known.length ? CK.known.map(function (x) { return '<div class="tp-row static"><input type="checkbox" class="tick" id="kp_' + esc(x.k).replace(/[^a-zA-Z0-9]/g, '') + '" data-ckpaid="' + esc(x.k) + '" ' + (CK.paid[x.k] ? 'checked' : '') + '><label class="tp-t" for="kp_' + esc(x.k).replace(/[^a-zA-Z0-9]/g, '') + '"><b>' + esc(x.label) + '</b><span>' + shortDate(x.bdate || x.date) + (x.card || x.cp ? ' · card payment' : x.mv === 'invest' ? ' · invested' : x.mv ? ' · transfer out' : ' · bill') + (x.bank ? ' · from your bank' : '') + '</span></label><span class="amt">−' + money(x.amt) + '</span></div>'; }).join('') : '<div class="empty">No bills, card payments or transfers out in this stretch.</div>') + '</div>';
    var dests = S.accounts.filter(function (a) { return !a.closed && a.kind !== 'spend'; }), as = autoSave();
    h += '<div class="tp-sect"><span>Moved between accounts</span><span class="sp"></span><button data-act="ckAddMove">+ Add a transfer</button></div><div class="glass">' +
      (as ? '<div class="tp-row static"><span class="tp-t"><b>Auto-save to ' + esc(as.name) + '</b><span>' + as.pct + '% of each paycheck, automatic</span></span><span class="amt">' + money(r2(CK.inc.reduce(function (t, x) { return t + (x.kind === 'pay' ? autoSaveOf(num(x.amt)) : 0); }, 0))) + '</span></div>' : '') +
      CK.moves.map(function (mv, i) { return '<div class="mvrow"><select class="tp-input" id="mv_t_' + i + '" aria-label="Moved to">' + dests.map(function (a) { return '<option value="' + a.id + '"' + (mv.to === a.id ? ' selected' : '') + '>To ' + esc(a.name) + '</option>'; }).join('') + '<option value="out"' + (mv.to === 'out' ? ' selected' : '') + '>Somewhere else</option></select><div class="money"><input class="tp-input" id="mv_a_' + i + '" inputmode="decimal" value="' + esc(mv.amt || '') + '" placeholder="0" aria-label="Amount moved"></div><button class="ibtn" data-act="ckDelMove" data-v="' + i + '" aria-label="Remove transfer">' + TP.svg('close') + '</button></div>'; }).join('') +
      (!as && !CK.moves.length ? '<div class="empty small">Savings, investing, or anywhere else you moved money. Moves between your own cash accounts don\u2019t count as spending.</div>' : '') + '</div>';
    var lg = (S.txns || []).filter(function (x) { return x.date >= CK.from && x.date <= CK.to; });
    if (lg.length) h += '<div class="deep small">You logged ' + lg.length + ' purchase' + (lg.length > 1 ? 's' : '') + ' this stretch: ' + money(sumAmt(lg)) + '. They count toward where the money went.</div>';
    h += '<div class="solid mt"><div id="ck_gap"></div>' + (CK.prev ? '<div class="chips" id="ck_chips" style="margin-top:10px">' + CATS.map(function (c) { return '<button class="chip' + (CK.cats.indexOf(c) >= 0 ? ' on' : '') + '" data-act="ckCat" data-a="' + esc(c) + '" aria-pressed="' + (CK.cats.indexOf(c) >= 0) + '">' + c + '</button>'; }).join('') + '</div>' : '') + '<div class="small muted" id="ck_cardspend" style="margin-top:10px"></div><div class="small" id="ck_total" style="margin-top:4px;font-weight:700"></div></div>';
    h += '<button class="tp-btn tp-block mt big1" data-act="ckNext">Next: plan ahead</button>';
  } else if (st === 2) {
    var d = ckPlanDefaults(), w = d.w, pa = +(S.profile.pay || {}).amt || 0;
    h += '<div class="tp-rise"><div class="eyebrow muted">Plan ahead · ' + shortDate(w.from) + ' to ' + shortDate(w.to) + '</div><h2 class="flowh">Here’s what’s coming</h2><p class="muted flowp">Paydays, card payments, and bills you set up.</p></div><div class="glass">';
    var as = autoSave(), rows = paydaysBetween(w.from, w.to).map(function (pd) { return { d: pd, l: as ? 'Paycheck, after ' + as.pct + '% to ' + as.name : 'Paycheck', a: netPay(pa) }; }).concat(incomeBetween(w.from, w.to).list.map(function (e) { return { d: e.date, l: e.title, a: e.amt }; })).concat(d.due.list.map(function (x) { return { d: x.e.date, l: x.e.title, a: -x.amt }; })).sort(function (a, b) { return a.d < b.d ? -1 : 1; });
    h += rows.length ? rows.map(function (r) { return '<div class="tp-row static">' + dateBox(r.d) + '<span class="tp-t"><b>' + esc(r.l) + '</b></span><span class="amt ' + (r.a > 0 ? 'up' : '') + '">' + signed(r.a) + '</span></div>'; }).join('') : '<div class="empty">Nothing scheduled. Add cards, bills, and your payday for a real plan.</div>';
    var avg = avgWeeklySpend();
    h += '</div><div class="tp-sect"><span>Your plan for the week</span></div><div class="glass pad">' +
      '<div class="flex" style="justify-content:space-between;flex-wrap:nowrap"><span><b>Everyday spending</b><span class="small muted" style="display:block">' + (avg != null ? 'Your recent average: ' + money(avg) + ' a week' : 'Your first weeks set the average') + '</span></span><span class="stepper"><button data-act="ckStep" data-a="spend" data-v="-10" aria-label="Spend 10 dollars less">−</button><span class="money stepv"><input class="tp-input" id="ck_spend" inputmode="decimal" enterkeyhint="done" value="' + r2(CK.spend) + '" aria-label="Everyday spending this week"></span><button data-act="ckStep" data-a="spend" data-v="10" aria-label="Spend 10 dollars more">+</button></span></div>' +
      '<div class="flex mt" style="justify-content:space-between;flex-wrap:nowrap"><span><b>' + (d.auto ? 'Extra to savings' : 'Move to savings') + '</b><span class="small muted" style="display:block">' + esc(d.auto ? 'On top of ' + money(d.auto) + ' auto-saved' : firstGoal() ? 'Toward ' + firstGoal().name : 'Toward your goals') + '</span></span><span class="stepper"><button data-act="ckStep" data-a="save" data-v="-10" aria-label="Save 10 dollars less">−</button><span class="money stepv"><input class="tp-input" id="ck_save" inputmode="decimal" enterkeyhint="done" value="' + r2(CK.save) + '" aria-label="Move to savings this week"></span><button data-act="ckStep" data-a="save" data-v="10" aria-label="Save 10 dollars more">+</button></span></div>' +
      '<div id="ck_left" class="small" style="margin-top:12px"></div></div>';
    h += '<button class="tp-btn tp-block mt big1" data-act="ckSave">Use this plan</button>';
  } else {
    var sfs = safeToSpend();
    h += '<div class="center tp-rise" style="padding-top:12px">' + TP.done('Checked in', dowDate(today())) + '<div class="eyebrow muted">Left to spend until payday ' + shortDate(addDays(sfs.end, 1)) + '</div><div class="disp donebig" data-count="' + sfs.value + '">' + money(sfs.value) + '</div><p class="muted">' + esc(CK.doneLine || '') + '</p><p style="font-size:15px">' + esc(sayFor(SAY_OFF + 3)) + '</p><button class="tp-btn tp-block mt big1" data-act="ckFinish">See home</button></div>';
  }
  return h;
};
function ckPlanLine() {
  var el = document.getElementById('ck_left'); if (!el || !CK) return;
  var d = ckPlanDefaults(), cash = billCash(), left = r2(cash + d.pays - d.bills - d.cards - CK.spend - CK.save), fl = floorOf('spend');
  ['spend', 'save'].forEach(function (k) { var i = document.getElementById('ck_' + k); if (i && document.activeElement !== i) i.value = r2(CK[k]); });
  el.innerHTML = 'By ' + shortDate(d.w.to) + ', spending accounts land near <b>' + money(left) + '</b>' + (left < 0 ? '. <span class="badtxt">That’s negative. Save or spend less.</span>' : left < fl ? '. <span class="badtxt">That’s under your ' + money(fl) + ' cushion. Save or spend less.</span>' : '.');
}
function ckCashLine() {
  var el = document.getElementById('ck_cashline'); if (!el || !CK || !CK.prev) return;
  ckKeep(true); var a = snapCash(CK.prev), b = ckCash();
  el.innerHTML = 'Cash went from <b>' + money(a) + '</b> to <b>' + money(b) + '</b> since ' + shortDate(CK.prev.date) + ': <b style="white-space:nowrap">' + signed(b - a) + '</b>. Next, we’ll explain that.';
}
function ckKeep(quiet) {
  if (!CK) return;
  $all('[data-ckbal]').forEach(function (i) { var k = i.getAttribute('data-ckbal'), v = r2(num(i.value)); if (v !== r2(num(CK.bal[k]))) CK.src[k] = 'typed'; CK.bal[k] = v; });
  $all('[data-ckcard]').forEach(function (i) { var k = i.getAttribute('data-ckcard'), v = r2(num(i.value)); if (v !== r2(num(CK.cards[k]))) CK.src['c_' + k] = 'typed'; CK.cards[k] = v; });
  $all('[data-ckpaid]').forEach(function (i) { CK.paid[i.getAttribute('data-ckpaid')] = i.checked; });
  if (document.getElementById('ck_tu')) { CK.tu = val('ck_tu'); CK.eq = val('ck_eq'); }
  $all('[data-ckstmt]').forEach(function (i) { CK.stmt[i.getAttribute('data-ckstmt')] = i.value.trim(); });
  if (!quiet && document.getElementById('ck_gap')) ckCalc();
}

/* ---------- what if ---------- */
PAGES.play = function () {
  var gs = S.goals.filter(function (g) { return g.kind !== 'payoff'; });
  if (!PLAY.goal && gs.length) PLAY.goal = gs[0].id;
  var sl = function (k, label, min, max, step, fmt) { return '<label class="tp-label" for="p_' + k + '">' + label + ': <b id="pv_' + k + '" style="color:var(--tp-ink)"></b></label><input type="range" id="p_' + k + '" data-play="' + k + '" data-fmt="' + fmt + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + PLAY[k] + '">'; };
  var h = topBar('What if', 'Nothing here changes your data', 'explore');
  h += '<div class="glass pad tp-rise"><h3>When do I get there?</h3>' + (gs.length ? '<label class="tp-label" for="p_goal">Goal</label><select class="tp-input" id="p_goal" data-play="goal">' + gs.map(function (g) { return '<option value="' + g.id + '"' + (g.id === PLAY.goal ? ' selected' : '') + '>' + esc(g.name) + '</option>'; }).join('') + '</select>' : '<p class="muted">Add a savings goal first.</p>') +
    sl('save', 'Save each month', 0, 3000, 50, '$') + sl('side', 'Extra side income each month', 0, 2000, 50, '$') + sl('cut', 'Spend less each month', 0, 1500, 25, '$') + sl('apy', 'Savings interest rate', 0, 6, 0.25, '%') + '</div><div class="glass pad"><div id="play_out"></div></div>';
  h += '<div class="glass pad"><h3>Borrow, or use savings?</h3><p class="small muted" style="margin:2px 0 0">For cash-transfer and balance-transfer offers. Arithmetic, not advice.</p><div class="fgrid">' + moneyField('pb_amt', 'Amount', PLAY.b_amt) + moneyField('pb_fee', 'Upfront fee', PLAY.b_fee) + textField('pb_apr', 'Offer APR %', PLAY.b_apr) + textField('pb_mo', 'Months to pay back', PLAY.b_mo) + textField('pb_apy', 'Savings rate %', PLAY.b_apy) + '</div><div id="borrow_out" class="mt"></div></div>';
  h += '<div class="glass pad"><h3>Cost of carrying a card balance</h3><div class="fgrid">' + moneyField('pc_amt', 'Balance', PLAY.c_amt) + textField('pc_apr', 'APR %', PLAY.c_apr) + moneyField('pc_pay', 'Payment each month', PLAY.c_pay) + '</div><div id="carry_out" class="mt"></div></div>';
  return h;
};
function project(start, monthly, apy, target, maxM) {
  var bal = start, pts = [{ t: Date.now(), y: bal }], hit = null, d = new Date();
  for (var m = 1; m <= maxM; m++) { bal = bal * (1 + apy / 100 / 12) + monthly; pts.push({ t: +new Date(d.getFullYear(), d.getMonth() + m, 1), y: r2(bal) }); if (hit == null && target && bal >= target) hit = m; }
  return { pts: pts, hit: hit };
}
function updatePlay() {
  if (!document.getElementById('play_out')) return;
  $all('[data-play]').forEach(function (el) { var k = el.getAttribute('data-play'); if (el.type === 'range') { PLAY[k] = +el.value; var o = document.getElementById('pv_' + k); if (o) o.textContent = el.getAttribute('data-fmt') === '%' ? (+el.value).toFixed(2) + '%' : money(+el.value); } else PLAY[k] = el.value; });
  var g = byId(S.goals, PLAY.goal), out = document.getElementById('play_out');
  if (g) {
    var start = goalNow(g), target = +g.target || 0, monthly = PLAY.save + PLAY.side + PLAY.cut, rp = g.acct ? Math.max(0, recentPace(g.acct, 180)) : 0;
    var a = project(start, monthly, PLAY.apy, target, 120), b = project(start, rp, PLAY.apy, target, 120), show = Math.min(120, Math.max(12, (a.hit || 60) + 6));
    var when = function (hit) { if (hit == null) return 'not within 10 years'; var d = new Date(); d = new Date(d.getFullYear(), d.getMonth() + hit, 1); return MONTHS[d.getMonth()] + ' ' + d.getFullYear() + ' (' + (hit >= 24 ? (hit / 12).toFixed(1) + ' years' : hit + ' months') + ')'; };
    out.innerHTML = '<div class="small muted">' + esc(g.name) + ': ' + money(start) + ' today, ' + money(target) + ' target</div><div class="bigsum">' + (start >= target ? 'Already there' : when(a.hit)) + '</div><div class="small muted" style="margin-bottom:10px">Putting away ' + money(monthly) + ' a month at ' + PLAY.apy.toFixed(2) + '%.' + (g.acct ? ' At your last-6-months pace (' + money(rp) + ' a month): ' + when(b.hit) + '.' : '') + '</div>' +
      lineChart('proj', [{ name: 'This plan', color: 'var(--c1)', pts: a.pts.slice(0, show + 1) }].concat(g.acct ? [{ name: 'Last 6 months’ pace', color: 'var(--c2)', dash: true, pts: b.pts.slice(0, show + 1) }] : []), { ref: { y: target, label: 'Target ' + moneyK(target) }, fmt: 'month', label: 'Projected balance' }) +
      (g.due && a.hit != null ? '<p class="small muted mb0">Target date ' + longDate(g.due) + '. ' + (monthsUntil(g.due) >= a.hit ? 'This plan gets there in time.' : 'This plan lands ' + (a.hit - monthsUntil(g.due)) + ' months after it. About ' + money(goalPace(g)) + ' a month makes the date.') + '</p>' : '');
    bindCharts(out);
  } else out.innerHTML = '<div class="empty">Add a savings goal to project it.</div>';
  var A = num(val('pb_amt')), fee = num(val('pb_fee')), apr = num(val('pb_apr')), mo = Math.max(1, num(val('pb_mo'))), apy = num(val('pb_apy'));
  PLAY.b_amt = A; PLAY.b_fee = fee; PLAY.b_apr = apr; PLAY.b_mo = mo; PLAY.b_apy = apy;
  var avg = A * (mo + 1) / (2 * mo), borrow = fee + avg * apr / 100 / 12 * mo, own = avg * apy / 100 / 12 * mo;
  document.getElementById('borrow_out').innerHTML = '<div class="kv"><span>Borrowing costs (fee + interest)</span><b>' + money(borrow, 1) + '</b></div><div class="kv"><span>Using savings costs (interest you skip)</span><b>' + money(own, 1) + '</b></div><div class="kv"><span>Difference</span><b>' + money(Math.abs(borrow - own), 1) + ' ' + (borrow > own ? 'more to borrow' : 'more to use savings') + '</b></div>';
  var bal = num(val('pc_amt')), capr = num(val('pc_apr')), pay = num(val('pc_pay')); PLAY.c_amt = bal; PLAY.c_apr = capr; PLAY.c_pay = pay;
  var months = 0, intr = 0, bb = bal; while (bb > 0.005 && months < 600) { var i = bb * capr / 100 / 12; if (pay <= i) { months = Infinity; break; } intr += i; bb = bb + i - pay; months++; }
  document.getElementById('carry_out').innerHTML = months === Infinity ? '<div class="tp-err">That payment doesn’t cover the monthly interest (' + money(bal * capr / 100 / 12, 1) + ').</div>' : '<div class="kv"><span>Paid off in</span><b>' + months + ' months</b></div><div class="kv"><span>Interest you’d pay</span><b>' + money(intr, 1) + '</b></div>';
}

/* ---------- settings ---------- */
PAGES.settings = function () {
  var p = S.profile.pay || {}, rm = S.profile.remind || {}, h = topBar('Settings', 'Tally ' + APP_VERSION, 'home');
  h += accountSection();
  h += '<div class="tp-sect"><span>Look</span></div><div class="glass pad">' + lookHTML() + '</div>';
  var incs = S.incomes || [];
  h += '<div class="tp-sect"><span>Income</span><span class="sp"></span><button data-act="incEdit">+ Other income</button></div><div class="glass"><button class="tp-row" data-act="payEdit"><span class="tp-tile">' + TP.svg('calendar') + '</span><span class="tp-t"><b>' + (p.amt ? money(+p.amt) + ' ' + payLabel(p) : 'Not set') + '</b><span>' + (nextPayday() ? 'Next: ' + dowDate(nextPayday()) : 'Tap to set amount, how often, and the next date') + '</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>' +
    incs.map(function (x) { var nx = eventsBetween(today(), addDays(today(), 400)).filter(function (e) { return e.inc === x.id; })[0], acct = byId(S.accounts, x.to); return '<button class="tp-row" data-act="incEdit" data-id="' + x.id + '"><span class="tp-tile">' + TP.svg('piggy') + '</span><span class="tp-t"><b style="' + (x.off ? 'opacity:.6' : '') + '">' + esc(x.name) + ' \u00b7 ' + money(+x.amount || 0) + '</b><span>' + esc(billEveryLabel(x) + (nx ? ' \u00b7 next ' + shortDate(nx.date) : '') + (acct ? ' \u00b7 into ' + acct.name : '') + (x.off ? ' \u00b7 paused' : '')) + '</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>'; }).join('') + '</div>' +
    (incs.length ? '' : '<p class="small muted" style="margin:6px 2px 0">Side work, rent from a roommate, reimbursements, anything that comes in on a schedule.</p>');
  h += '<div class="tp-sect"><span>Weekly reminder email</span></div><div class="glass pad"><label class="tp-opt" style="margin-bottom:6px"><input type="checkbox" id="r_on" ' + (rm.on !== false ? 'checked' : '') + '><span><b>Email me a check-in reminder</b><span>Includes the next 7 days of card and bill due dates. ' + (CLOUD.on() ? 'Sent to ' + esc(CLOUD.email()) + '.' : 'Your Sheet script sends it to your own Google account.') + '</span></span></label>' +
    '<label class="tp-label">Day</label>' + seg('r_day', [[0, 'Sun'], [1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat']], rm.day == null ? 0 : rm.day) +
    '<div class="fgrid"><div><label class="tp-label" for="r_hour">Around</label><select class="tp-input" id="r_hour">' + [6, 7, 8, 9, 10, 12, 15, 17, 18, 19, 20].map(function (x) { return '<option value="' + x + '"' + (+(rm.hour == null ? 9 : rm.hour) === x ? ' selected' : '') + '>' + (x % 12 || 12) + ':00 ' + (x < 12 ? 'AM' : 'PM') + '</option>'; }).join('') + '</select></div></div>' +
    (CLOUD.on() ? '<p class="small muted">Sent within the hour you pick, in this phone’s time zone (' + esc(tzName()) + ').</p>' : Sync.on() ? '<p class="small muted">Google runs it within the hour you pick, in your Sheet’s time zone.</p>' : '<div class="tp-err">Needs you signed in (Your account, at the top).</div>') + '<div class="flex mt"><button class="tp-btn tp-sm" data-act="remindSave">Save reminder</button>' + (CLOUD.on() ? '<button class="tp-btn tp-ghost tp-sm" data-act="remindTest">Send me one now</button>' : '') + '</div></div>';
  h += '<div class="tp-sect"><span>Your rules</span></div><div class="glass pad"><div class="fgrid">' + textField('s_name', 'Name', S.profile.name) + '<div style="grid-column:1/-1"><label class="tp-label">Week starts on</label>' + seg('s_ws', [[1, 'Mon'], [3, 'Wed'], [5, 'Fri'], [0, 'Sun']], S.profile.weekStart == null ? 1 : S.profile.weekStart) + '</div>' + textField('s_fun', 'Fun money, % of spare', S.profile.funPct == null ? 10 : S.profile.funPct, '10', 'number') + '</div>' +
    '<p class="small muted">Cushions (the balance an account shouldn’t drop below) are set per account on the Accounts tab.</p>' +
    '<label class="tp-opt"><input type="checkbox" id="s_aff" ' + (S.affirmOn !== false ? 'checked' : '') + '><span><b>Show the daily line on Home</b><span>Short reminders that money is a tool.</span></span></label>' +
    '<label class="tp-label" for="s_mine">Your own lines (one per line)</label><textarea class="tp-input" id="s_mine" placeholder="Write the thing you need to hear">' + esc((S.affirm || []).join('\n')) + '</textarea><button class="tp-btn tp-sm mt" data-act="profileSave">Save</button></div>';
  h += typeof bankSettings === 'function' ? bankSettings() : '';
  if (!CLOUD.on() && Sync.cfg.url) h += '<details class="glass pad oldsheet"' + (Sync.cfg.url ? ' open' : '') + '><summary><b>Google Sheet sync</b> <span class="small muted">(the older setup)</span></summary><p class="small muted">Keeps your phone and computer in step through your own Sheet. Signing in above replaces this.</p>' +
    textField('y_url', 'Web app URL', Sync.cfg.url, 'https://script.google.com/macros/s/…/exec') + textField('y_key', 'Key', Sync.cfg.key, 'The key your script printed', 'password') +
    '<div class="flex mt"><button class="tp-btn tp-sm" data-act="syncConnect">' + (Sync.on() ? 'Reconnect' : 'Connect') + '</button>' + (Sync.on() ? '<button class="tp-btn tp-ghost tp-sm" data-act="syncNow">Sync now</button><button class="tp-btn tp-ghost tp-sm" data-act="inboxTest">Test email reading</button><button class="tp-btn tp-ghost tp-sm" data-act="syncOff">Disconnect</button>' : '') + '</div>' +
    '<p class="small muted mb0">Status: ' + esc({ off: 'not connected. Data is saved in this browser only.', ok: 'synced' + (META.lastSync ? ' ' + new Date(META.lastSync).toLocaleString() : ''), busy: 'syncing…', bad: Sync.msg || 'problem' }[Sync.status]) + '</p><div id="inboxOut"></div></details>';
  h += '<div class="tp-sect"><span>Your data</span></div><div class="glass pad"><div class="flex"><button class="tp-btn tp-ghost tp-sm" data-act="export">Download a backup</button>' + (CLOUD.on() ? '<button class="tp-btn tp-ghost tp-sm" data-act="versions">Earlier copies</button>' : '') + '<label class="tp-btn tp-ghost tp-sm" style="cursor:pointer">Load a file<input type="file" id="importFile" accept=".json,application/json" style="display:none"></label>' +
    (S.profile.setupDone ? '<button class="tp-btn tp-ghost tp-sm" data-act="setupShow">Show the setup checklist</button>' : '') + '</div>' +
    '<p class="small muted">A backup is one file with everything. Loading a file replaces what’s here.' + (CLOUD.on() ? ' Erasing also signs this device out; your account keeps its copy.' : '') + '</p><button class="tp-btn tp-danger tp-sm" data-act="wipe" data-label="Erase everything on this device">Erase everything on this device</button></div>';
  return h;
};
function lookHTML() {
  return '<label class="tp-label" style="margin-top:0">Color</label><div class="pals">' + PALS.map(function (p) { return '<button class="pal ' + (UI.pal === p.id ? 'on' : '') + '" data-act="pal" data-a="' + p.id + '" aria-pressed="' + (UI.pal === p.id) + '"><span class="sw" style="background:linear-gradient(120deg,' + p.a + ',' + p.b + ')"><i style="background:' + p.dot + '"></i></span><b>' + p.name + '</b></button>'; }).join('') + '</div><label class="tp-label">Mode</label><div class="seg">' +
    [['dark', 'Dark glass'], ['light', 'Light glass'], ['auto', 'Match device']].map(function (m) { return '<button data-act="mode" data-a="' + m[0] + '" class="' + (UI.mode === m[0] ? 'on' : '') + '">' + m[1] + '</button>'; }).join('') + '</div>';
}

/* ---------- first-run wizard ---------- */
/* sign in with a code from your email: used by the first-run screens and Settings */
var SIGN = { email: '', sent: false, err: '' };
function signInHTML(block) {
  var err = SIGN.err ? '<div class="tp-err">' + esc(SIGN.err) + '</div>' : '';
  if (!SIGN.sent) return '<div><label class="tp-label" for="si_email">Email</label><input class="tp-input" id="si_email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" value="' + esc(SIGN.email || CLOUD.email()) + '" placeholder="you@example.com"></div>' + err +
    '<button class="tp-btn' + (block ? ' tp-block' : ' tp-sm') + ' mt" data-act="siSend">Email me a code</button>';
  return '<p class="small" style="margin:0 0 6px">We sent a code to <b>' + esc(SIGN.email) + '</b>. It can take a minute; check spam too.</p><div><label class="tp-label" for="si_code">Code from the email</label><input class="tp-input sicode" id="si_code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder=""></div>' + err +
    '<button class="tp-btn' + (block ? ' tp-block' : ' tp-sm') + ' mt" data-act="siVerify">Sign in</button><div class="flex mt"><button class="chip" data-act="siSend" data-again="1">Send a new code</button><button class="chip" data-act="siBack">Different email</button></div>';
}
function accountSection() {
  var h = '<div class="tp-sect"><span>Your account</span></div><div class="glass pad">';
  if (!CLOUD.on()) return h + '<p class="small" style="margin-top:0">' + (CLOUD.lost ? '<b>You were signed out.</b> Sign in again to keep syncing. ' : '') + 'Sign in to keep your phone and computer in step, get the weekly email, connect your banks, and share Together. No password: we email you a code.' +
    (Sync.cfg.url ? ' Your Google Sheet data comes with you; the Sheet stays as it is as a backup.' : '') + '</p>' + signInHTML(false) + '</div>';
  var sheetOld = lsGet(LS_SHEET_OLD);
  return h + '<div class="kv" style="margin-top:0"><span>Signed in as</span><b>' + esc(CLOUD.email()) + '</b></div>' +
    '<p class="small muted">Status: ' + esc({ off: 'not syncing', ok: 'synced' + (META.lastSync ? ' ' + new Date(META.lastSync).toLocaleString() : ''), busy: 'syncing…', bad: Sync.msg || 'problem' }[Sync.status]) + '</p>' +
    '<div class="flex"><button class="tp-btn tp-ghost tp-sm" data-act="syncNow">Sync now</button><button class="tp-btn tp-ghost tp-sm" data-act="signOut" data-label="Sign out of this device">Sign out of this device</button></div>' +
    (sheetOld && sheetOld.url ? '<p class="small muted mb0">Your old Google Sheet isn’t used anymore. It still has a copy of your data from before you signed in.</p>' : '') + '</div>';
}
function signedIn() {
  /* the Sheet becomes a backup: this device stops syncing to it */
  if (Sync.cfg.url) { lsSet(LS_SHEET_OLD, Sync.cfg); Sync.cfg = { url: '', key: '' }; lsSet(LS_SYNC, Sync.cfg); }
  SIGN = { email: '', sent: false, err: '' }; Sync.pulled = false; Sync.blocked = false;
  return Sync.start().then(function () { if (typeof shBoot === 'function') shBoot(); if (typeof BANK !== 'undefined') BANK.afterSignIn(); });
}
function wizard() {
  if (CLOUD.on() && !Sync.pulled && Sync.pullErr) return '<div class="wiz"><div class="glass pad"><h2 style="margin-top:0">Couldn’t load your data</h2><p class="muted">You’re signed in as ' + esc(CLOUD.email()) + ', but Tally couldn’t reach your account (' + esc(Sync.pullErr) + '). Nothing was changed.</p><button class="tp-btn tp-block" data-act="pullRetry">Retry</button></div></div>';
  if (CLOUD.on() && WIZ.step === 1) WIZ.step = 2;
  var st = WIZ.step, cloud = CLOUD.on();
  var titles = ['Money, on your terms.', 'What should Tally call you?', 'Pick a look.', 'How do you want to start?'];
  var subs = ['A one-minute weekly check-in. Reminders before card dates. Goals you can see.', 'Signed in as ' + CLOUD.email() + '.', 'Change it any time from the dots on Home.', cloud ? 'Everything saves to your account.' : 'Everything stays in this browser.'];
  if (st > 1 && !cloud) subs[1] = 'Using Tally on this device only. You can sign in later from Settings.';
  var h = '<main class="tp-wrap" style="padding-top:40px"><div class="flex" style="margin-bottom:24px"><span class="brandmark"></span><b class="disp" style="font-size:22px">Tally</b></div>' +
    '<h2 class="disp" style="font-size:34px;line-height:1.1;margin:0 0 6px">' + titles[st - 1] + '</h2><p class="muted" style="margin:0 0 18px">' + esc(subs[st - 1]) + '</p>' +
    (st > 1 ? '<div class="tp-prog" style="margin-bottom:16px"><b>Step ' + (st - 1) + ' of 3</b><span class="tp-bar" data-fill="' + ((st - 1) / 3 * 100) + '"><i></i></span></div>' : '') + '<div class="glass pad tp-rise">';
  if (st === 1) {
    h += '<b style="font-size:17px">Sign in</b><p class="small muted" style="margin:4px 0 10px">Type your email and we’ll send you a code. No password. Same email on every device.</p>' + signInHTML(true) +
      '</div><div class="glass pad"><b>Or use Tally on this device only</b><p class="small muted" style="margin:4px 0 10px">Nothing leaves this browser. You can sign in later from Settings.</p><button class="tp-btn tp-ghost tp-block" data-act="wizLocal">Continue without an account</button>';
  } else if (st === 2) h += textField('z_name', 'Your name', WIZ.name, 'First name') + '<label class="tp-label">Your week starts on</label>' + seg('z_ws', [[1, 'Mon'], [3, 'Wed'], [5, 'Fri'], [0, 'Sun']], WIZ.ws == null ? 1 : WIZ.ws) + '<div class="small muted" style="margin-top:4px">The day you usually get paid or sit down with your money.</div><div id="z_err"></div><div class="acts flex mt">' + (cloud ? '' : '<button class="tp-btn tp-ghost grow" data-act="wizBack">Back</button>') + '<button class="tp-btn grow" data-act="wizNext">Next</button></div>';
  else if (st === 3) h += lookHTML() + '<div class="acts flex mt"><button class="tp-btn tp-ghost grow" data-act="wizBack">Back</button><button class="tp-btn grow" data-act="wizNext">Next</button></div>';
  else h += [['fresh', 'Start fresh', 'Tally walks you through payday, accounts, cards, and bills.'], ['file', 'Load my file', 'A Tally backup, or the file made from your old spreadsheet.']].concat([['sample', 'Look around with sample data', 'Made-up numbers. Erase them when you’re ready.']]).map(function (o) { return '<button class="tp-opt ' + (WIZ.how === o[0] ? 'tp-on' : '') + '" data-act="wizHow" data-a="' + o[0] + '"><span><b>' + o[1] + '</b><span>' + o[2] + '</span></span></button>'; }).join('') +
    (WIZ.how === 'file' ? '<label class="tp-btn tp-ghost tp-block" style="cursor:pointer">Choose the file<input type="file" id="importFile" accept=".json,application/json" style="display:none"></label>' : '') +
    (WIZ.how === 'sheet' ? textField('y_url', 'Web app URL', '', 'https://script.google.com/macros/s/…/exec') + textField('y_key', 'Key', '', '', 'password') : '') +
    '<div id="z_err"></div><div class="acts flex mt"><button class="tp-btn tp-ghost grow" data-act="wizBack">Back</button>' + (WIZ.how === 'file' ? '' : '<button class="tp-btn grow" data-act="wizDone">' + (WIZ.how === 'sheet' ? 'Connect' : 'Start') + '</button>') + '</div>';
  return h + '</div></main>';
}

/* ---------- card wizard ---------- */
function cardSheet() {
  var c = CW, st = c.step, h = sxHead(c.id ? 'Edit ' + (c.name || 'card') : 'Add a card', st, 3);
  if (st > 1 && c.name) { var f = cardFace(c); h += '<div class="minicard' + (f.lt ? ' lt' : '') + '" style="' + f.style + '"><b>' + esc(c.name) + '</b><span>' + esc(c.perk || '') + '</span></div>'; }
  if (st === 1) {
    var rw = c.rewards && Object.keys(c.rewards).length ? c.rewards : parseRewards(c.perk);
    var rwHtml = '<details class="rwedit"' + (c.rewards ? ' open' : '') + '><summary>Rewards by category <span class="small muted">(for the \u201cbest card\u201d tip)</span></summary><div class="flex" style="margin:8px 0">' + seg('c_runit', [['%', '% cash back'], ['x', 'x points']], c.runit || '%') + '</div><div class="rwgrid">' + RWD_CATS.concat(['*']).map(function (k) { return '<label><span>' + (k === '*' ? 'Everything else' : k) + '</span><input class="tp-input" inputmode="decimal" data-rw="' + esc(k) + '" value="' + esc(rw[k] != null ? rw[k] : '') + '" placeholder="0"></label>'; }).join('') + '</div></details>';
    h += textField('c_name', 'Card name', c.name, 'e.g. Amex Gold') + textField('c_perk', 'What it earns', c.perk, 'e.g. 4% food, 3% travel') + textField('c_use', 'Use it for', c.use, 'e.g. Groceries, restaurants') + rwHtml +
      '<label class="tp-label">Card color</label><div class="chips">' + Object.keys(CARD_COLORS).map(function (k) { var x = CARD_COLORS[k]; return '<button class="swatch' + (c.color === k ? ' on' : '') + '" data-act="cwColor" data-a="' + k + '" aria-label="' + k + '" aria-pressed="' + (c.color === k) + '" style="background:linear-gradient(120deg,' + x[0] + ',' + x[1] + ')"></button>'; }).join('') + '</div><div id="c_err"></div>' +
      '<div class="acts">' + (c.id ? '<button class="tp-btn tp-danger" data-act="cardDel" data-id="' + c.id + '" data-label="Delete">Delete</button>' : '') + '<button class="tp-btn" data-act="cwNext">Next: dates</button></div>';
  } else if (st === 2) {
    var tab = c.tab || 'stmt', cur = tab === 'stmt' ? c.stmtDay : c.dueDay, other = tab === 'stmt' ? c.dueDay : c.stmtDay;
    h += '<p class="muted" style="margin:4px 0 12px">Which days of the month? Both are on your statement, usually near the top.</p><div class="seg"><button data-act="cwTab" data-a="stmt" class="' + (tab === 'stmt' ? 'on' : '') + '">Statement closes' + (c.stmtDay ? ' · ' + ordinal(c.stmtDay) : '') + '</button><button data-act="cwTab" data-a="due" class="' + (tab === 'due' ? 'on' : '') + '">Payment due' + (c.dueDay ? ' · ' + ordinal(c.dueDay) : '') + '</button></div>' +
      dayGrid('cw_day', cur, other) + '<p class="small muted">' + (c.stmtDay && c.dueDay ? 'Reminders: 2 days before the ' + ordinal(c.stmtDay) + ' to pay down what gets reported, and 3 days before the ' + ordinal(c.dueDay) + ' to pay the statement.' : 'Pick both days. The dashed one is the other date.') + '</p>' +
      '<div class="acts"><button class="tp-btn tp-ghost" data-act="cwBack">Back</button><button class="tp-btn" data-act="cwNext"' + (c.stmtDay && c.dueDay ? '' : ' disabled') + '>Next: balance</button></div>';
  } else {
    h += '<div class="fgrid">' + moneyField('c_bal', 'Balance right now', c.bal != null && c.bal !== '' ? c.bal : (c.id ? cardBal(byId(S.cards, c.id) || c) : '')) + moneyField('c_limit', 'Credit limit', c.limit, 'Leave blank if it has no preset limit') + '</div>' +
      moneyField('c_fixed', 'Pay a set amount each month (optional)', c.fixedPay, 'For a 0% promo or paying a balance down. Blank = pay each statement in full.') +
      (c.dueDay ? moneyField('c_stmt', 'Statement balance due ' + shortDate(nextDueDate(c.dueDay, today())), c.stmt != null ? c.stmt : (c.id && stmtFor(c.id, nextDueDate(c.dueDay, today())) ? stmtFor(c.id, nextDueDate(c.dueDay, today())).amt : ''), 'What you need to pay by the due date. Blank if no statement yet.') : '') +
      textField('c_match', 'Words in its alert emails (optional)', c.match, 'e.g. american express, 1004') + '<div class="small muted" style="margin-top:3px">Comma-separated. All of them must appear in an email for Tally to use it for this card. Settings › Test email reading shows what’s there.</div>' +
      '<label class="tp-opt mt"><input type="checkbox" id="c_off" ' + (c.off ? 'checked' : '') + '><span><b>Not using this card right now</b><span>Hides its reminders. Keeps its history.</span></span></label>' +
      '<div class="acts"><button class="tp-btn tp-ghost" data-act="cwBack">Back</button><button class="tp-btn" data-act="cardSave">Save card</button></div>';
  }
  sheet(h);
}
function cwKeep() {
  if (!CW) return;
  if (document.getElementById('c_name')) { CW.name = val('c_name').trim(); CW.perk = val('c_perk').trim(); CW.use = val('c_use').trim(); var rw = {}, any = false; $all('[data-rw]').forEach(function (i) { if (i.value.trim() !== '') { rw[i.getAttribute('data-rw')] = num(i.value); any = true; } }); var ed = document.querySelector('details.rwedit'); if (ed && ed.open && any) CW.rewards = rw; CW.runit = val('c_runit') || '%'; }
  if (document.getElementById('c_bal')) { CW.bal = r2(num(val('c_bal'))); CW.limit = r2(num(val('c_limit'))) || ''; CW.match = val('c_match').trim(); CW.off = checked('c_off'); CW.stmt = val('c_stmt'); CW.fixedPay = r2(num(val('c_fixed'))) || ''; }
}
function setTodayBal(kind, id, amount, src) {
  var td = today(), sn = S.snaps.filter(function (s) { return s.date === td; })[0];
  var was = kind === 'card' ? (byId(S.cards, id) ? cardBal(byId(S.cards, id)) : null) : kind === 'acct' ? acctBal(id) : null, byHand = !src && kind !== 'none' && was != null && r2(amount) !== r2(was);
  if (!sn) { var l = lastSnap(); sn = { date: td, bal: l ? JSON.parse(JSON.stringify(l.bal || {})) : {}, cards: l && l.cards ? JSON.parse(JSON.stringify(l.cards)) : {}, cc: l ? l.cc : null, score: '', note: '' }; S.snaps.push(sn); }
  /* fold purchases logged so far into this snapshot, then stamp it */
  Object.keys(sn.bal).forEach(function (k) { var ac = byId(S.accounts, k); if (ac && ac.closed) delete sn.bal[k]; else sn.bal[k] = acctBal(k); }); S.cards.forEach(function (c) { if (sn.cards && sn.cards[c.id] != null) sn.cards[c.id] = cardBal(c); }); sn.at = new Date().toISOString();
  if (kind === 'none') { S = normalize(S); return; }
  if (kind === 'card') { sn.cards = sn.cards || {}; sn.cards[id] = amount; sn.cc = r2(Object.keys(sn.cards).reduce(function (t, k) { var c = byId(S.cards, k); return t + (c && !c.off ? +sn.cards[k] || 0 : 0); }, 0)); }
  else { sn.bal[id] = amount; if (src) { sn.src = sn.src || {}; sn.src[id] = src; } }
  if (byHand) { sn.typed = sn.typed || {}; sn.typed[kind === 'card' ? 'c_' + id : id] = td; if (kind !== 'card' && sn.src) delete sn.src[id]; }
  S = normalize(S);
}

/* ---------- actions ---------- */
function armDelete(el, fn) { if (el.getAttribute('data-armed')) { fn(); return; } el.setAttribute('data-armed', '1'); el.textContent = 'Tap again to confirm'; setTimeout(function () { if (el.isConnected) { el.removeAttribute('data-armed'); el.textContent = el.getAttribute('data-label') || 'Delete'; } }, 3500); }
var ACT = {
  go: function (d) { if (d.a === 'checkin') { ckStart(); return; } VIEW = d.a; CK = null; closeSheet(); render(); },
  close: function () { closeSheet(); CW = null; },
  pal: function (d) { setLook(d.a, null); rerender(); },
  mode: function (d) { setLook(null, d.a); rerender(); },
  seg: function (d, el) {
    $all('button', el.parentNode).forEach(function (b) { b.classList.toggle('on', b === el); }); document.getElementById(d.id).value = d.v;
    if (d.id === 'qs_split') { var pb = document.getElementById('qs_pctbox'); if (pb) pb.hidden = d.v !== 'pct'; }
    if (d.id === 'g_kind') { document.getElementById('g_trip').hidden = d.v !== 'trip'; var l1 = document.querySelector('label[for=g_target]'), l2 = document.querySelector('label[for=g_manual]'); if (l1) l1.textContent = GOAL_LBL[d.v][0]; if (l2) l2.textContent = GOAL_LBL[d.v][1]; }
    if (d.id === 'bl_freq') { document.getElementById('bl_fixed').hidden = d.v === 'c'; document.getElementById('bl_custom').hidden = d.v !== 'c'; document.getElementById('bl_yr').hidden = d.v !== 'y'; }
  },
  day: function (d, el) {
    $all('button', el.parentNode).forEach(function (b) { b.classList.toggle('on', b === el); }); document.getElementById(d.id).value = d.v;
    if (d.id === 'cw_day' && CW) { var tab = CW.tab || 'stmt'; CW[tab === 'stmt' ? 'stmtDay' : 'dueDay'] = +d.v; if (tab === 'stmt' && !CW.dueDay) CW.tab = 'due'; cardSheet(); }
  },
  say: function () { SAY_OFF++; var e = document.getElementById('sayTxt'); if (e) e.textContent = sayFor(SAY_OFF); },
  tip: function () { TIP_OFF++; var e = document.getElementById('tipTxt'); if (e) e.textContent = tipFor(TIP_OFF); },
  nwRange: function (d) { NW_RANGE = d.a; rerender(); },
  accView: function (d) { ACC_VIEW = d.a; render._keep = true; render(); },
  cardYear: function (d) { CARD_YEAR = String(+CARD_YEAR + +d.a); rerender(); var h = $('.hist'); if (h) h.open = true; },
  setupHide: function () { S.profile.setupDone = true; render._keep = true; save(); },
  setupShow: function () { S.profile.setupDone = false; VIEW = 'home'; save(); },
  /* check-in */
  checkinStart: function () { ckStart(); },
  quickAdd: function () { var l = (S.profile.last || {}); QA = { amt: '', src: l.src && srcList().some(function (o) { return o.id === l.src; }) ? l.src : (srcList()[0] || {}).id, cat: l.cat || '', note: '', date: today() }; qaSheet(); },
  qaEdit: function (d) { var x = (S.txns || []).filter(function (t) { return t.id === d.id; })[0]; if (!x) return; QA = JSON.parse(JSON.stringify(x)); if (x.shared && typeof SH !== 'undefined' && SH.doc) { var ex = (SH.doc.exp || []).filter(function (e) { return e.id === x.shared && !e.del; })[0]; if (ex) { QA.together = true; QA.split = ex.split; QA.pct = ex.pct; } } qaSheet(); },
  qaSrc: function (d) { qaKeep(); QA.src = d.a; qaSheet(); },
  qaRw: function () { qaKeep(); QA.showR = !QA.showR; qaSheet(); },
  qaTog: function () {},
  qaCat: function (d) { qaKeep(); QA.cat = d.a; qaSheet(); },
  qaSave: function () {
    qaKeep(); var a = r2(num(QA.amt)); if (!(a > 0)) { document.getElementById('qa_err').innerHTML = '<div class="tp-err">Type the amount.</div>'; return; }
    if (!QA.src) { document.getElementById('qa_err').innerHTML = '<div class="tp-err">Pick what you paid with.</div>'; return; }
    S.txns = S.txns || []; var x = QA.id ? S.txns.filter(function (t) { return t.id === QA.id; })[0] : null;
    if (!x) { x = { id: 't' + uid(), at: new Date().toISOString() }; S.txns.push(x); }
    x.amt = a; x.src = QA.src; x.cat = QA.cat || 'Other'; x.note = (QA.note || '').trim(); x.date = QA.date || today();
    if (!QA.id) { var d0 = x.date; x.at = d0 === today() ? x.at : d0 + 'T12:00:00'; }
    S.profile.last = { src: x.src, cat: x.cat };
    if (typeof SH !== 'undefined' && SH.on() && SH.doc && (QA.together || x.shared)) {
      var ex = x.shared ? (SH.doc.exp || []).filter(function (e) { return e.id === x.shared; })[0] : null;
      if (QA.together) { var se = ex ? JSON.parse(JSON.stringify(ex)) : { id: 'e' + uid(), payer: (typeof jointPayerFor === 'function' ? jointPayerFor(x.src) : SH.cfg.me), by: SH.cfg.me }; delete se.del; se.amt = a; se.note = x.note || x.cat; se.cat = x.cat; se.date = x.date; se.split = QA.split || 'half'; se.pct = se.split === 'pct' ? Math.max(0, Math.min(100, num(QA.pct))) : ''; shTouch('exp', se); x.shared = se.id; }
      else if (ex) { ex.del = true; shTouch('exp', ex); x.shared = ''; }
    }
    var where = ''; if (x.src.indexOf('c:') === 0) { var c = byId(S.cards, x.src.slice(2)), cy = c && cardCycleFor(c, x.date); where = c ? 'Added to ' + c.name + (cy && cy.due ? '. Due ' + shortDate(cy.due) + '.' : '.') : ''; } else { var ac = byId(S.accounts, x.src.slice(2)); where = ac ? 'Out of ' + ac.name + '. ' + money(acctBal(ac.id) - (QA.id ? 0 : 0)) + ' left.' : ''; }
    QA = null; closeSheet(); render._keep = true; save(); toast(money(a, 1) + ' logged. ' + where);
  },
  qaDel: function (d, el) { armDelete(el, function () { var tx = (S.txns || []).filter(function (t) { return t.id === d.id; })[0]; if (tx && tx.shared && typeof SH !== 'undefined' && SH.on() && SH.doc) { var ex = (SH.doc.exp || []).filter(function (e) { return e.id === tx.shared; })[0]; if (ex) { ex.del = true; shTouch('exp', ex); } } S.txns = (S.txns || []).filter(function (t) { return t.id !== d.id; }); QA = null; closeSheet(); render._keep = true; save(); }); },
  scoreAdd: function () { sheet(sxHead('Today\u2019s credit score') + '<p class="muted small">From Credit Karma or your card\u2019s app.</p><div class="fgrid">' + textField('sc_tu', 'TransUnion', '', 'e.g. 724', 'number') + textField('sc_eq', 'Equifax (optional)', '', 'e.g. 766', 'number') + '</div><div id="sc_err"></div><div class="acts"><button class="tp-btn" data-act="scoreSave">Save</button></div>'); },
  scoreSave: function () { var a = Math.round(num(val('sc_tu'))), b = Math.round(num(val('sc_eq'))); if (a < 300 || a > 900) { document.getElementById('sc_err').innerHTML = '<div class="tp-err">Scores run from 300 to 850.</div>'; return; } setTodayBal('none'); var td = today(), sn = S.snaps.filter(function (s) { return s.date === td; })[0]; sn.score = a + (b >= 300 ? '/' + b : ''); closeSheet(); render._keep = true; save(); },
  hvPer: function (d) { HV.per = d.a; rerender(); },
  limitEdit: function () { var L = spendLimit(); sheet(sxHead('Weekly spending limit') + '<p class="muted small">Worked out from your pay, bills, and goals it’s <b>' + money(L.autoLimit * 12 / 52) + '</b> a week. Type your own to use that instead, or leave it empty to use the worked-out one.</p>' + moneyField('lm_week', 'My limit per week', L.custom || '') + '<div class="acts">' + (L.custom ? '<button class="tp-btn tp-ghost" data-act="limitClear">Use the worked-out one</button>' : '') + '<button class="tp-btn" data-act="limitSave">Save</button></div>'); },
  limitSave: function () { var v = r2(num(val('lm_week'))); S.profile.limit = { week: v > 0 ? v : '' }; closeSheet(); save(); },
  limitClear: function () { S.profile.limit = { week: '' }; closeSheet(); save(); },
  spSet: function (d) { SPV[d.k] = d.a; SPV.more = 0; if (d.k !== 'cat') render(); else rerender(); },
  spMore: function () { SPV.more++; rerender(); },
  ckBack: function () { if (!CK || CK.step === 0 || CK.step === 3) { CK = null; VIEW = 'home'; render(); return; } ckKeep(); CK.step--; render(); },
  ckNext: function () { ckKeep(); CK.step++; render(); },
  ckAddMove: function () { ckKeep(); var d = S.accounts.filter(function (a) { return !a.closed && a.kind !== 'spend'; })[0]; CK.moves.push({ to: d ? d.id : 'out', amt: '' }); rerender(); var i = document.getElementById('mv_a_' + (CK.moves.length - 1)); if (i) i.focus(); },
  ckDelMove: function (d) { ckKeep(); CK.moves.splice(+d.v, 1); rerender(); },
  ckAddInc: function () { ckKeep(); CK.inc.push({ label: '', amt: 0, kind: 'other' }); rerender(); var i = document.getElementById('cl_' + (CK.inc.length - 1)); if (i) i.focus(); },
  ckCat: function (d, el) { var i = CK.cats.indexOf(d.a); if (i >= 0) CK.cats.splice(i, 1); else CK.cats.push(d.a); el.classList.toggle('on', i < 0); el.setAttribute('aria-pressed', String(i < 0)); },
  ckStep: function (d, el, e) { CK[d.a] = Math.max(0, (CK[d.a] || 0) + +d.v * (e && e.shiftKey ? 10 : 1)); ckPlanLine(); },
  ckSave: function () {
    var m = ckMath(), td = today(), plan = ckPlanDefaults(), ws = weekStartOf(td);
    var w = S.weeks.filter(function (x) { return !x.planned && x.app && ckDay(x) === td; })[0]; if (!w) { w = { id: uid() }; S.weeks.push(w); }
    var pay = 0, other = 0; CK.inc.forEach(function (x) { if (x.kind === 'pay') pay += num(x.amt); else other += num(x.amt); });
    var cats = {}; m.logged.forEach(function (x) { cats[x.cat || 'Other'] = r2((cats[x.cat || 'Other'] || 0) + (+x.amt || 0)); });
    var rest = m.unlogged != null ? m.unlogged : 0; if (CK.cats.length && rest > 0) { var each = r2(rest / CK.cats.length); CK.cats.forEach(function (c) { cats[c] = r2((cats[c] || 0) + each); }); }
    w.date = td; w.ckDate = td; w.at = new Date().toISOString(); w.ws = ws; w.app = true; w.payroll = r2(pay); w.other = r2(other); w.transfer = 0; w.out = r2(m.outBills + m.outCards); w.invest = r2(m.invest); w.moves = CK.moves.filter(function (mv) { return num(mv.amt); }).map(function (mv) { return { to: mv.to, amt: r2(num(mv.amt)) }; });
    w.spendCash = m.gap == null ? null : r2(Math.max(0, m.gap)); w.spendCards = m.cardSpend == null ? null : r2(Math.max(0, m.cardSpend)); w.spendTotal = m.gap == null ? null : m.total; w.cats = cats;
    w.gap = m.gap == null || CK.cats.length || m.unlogged <= 25 ? null : -m.unlogged; /* coach convention: negative = spent but not explained */
    w.plan = { spend: CK.spend, save: CK.save, auto: plan.auto, bills: plan.bills, cards: plan.cards }; w.autoSave = r2(CK.inc.reduce(function (t, x) { return t + (x.kind === 'pay' ? autoSaveOf(num(x.amt)) : 0); }, 0)); w.period = { from: CK.from, to: CK.to }; delete w.planned;
    CK.known.forEach(function (x) { if (x.card && CK.paid[x.k]) { var ym = x.date.slice(0, 7); S.statements[ym] = S.statements[ym] || {}; var st = S.statements[ym][x.card] || { amt: x.amt }; st.st = 'paid'; S.statements[ym][x.card] = st; } });
    var sn = S.snaps.filter(function (s) { return s.date === td; })[0]; if (!sn) { sn = { date: td, bal: {}, cards: {}, cc: null, score: '', note: '' }; S.snaps.push(sn); }
    sn.at = new Date().toISOString(); delete sn.auto; Object.keys(CK.bal).forEach(function (k) { sn.bal[k] = r2(num(CK.bal[k])); }); sn.cards = {}; Object.keys(CK.cards).forEach(function (k) { sn.cards[k] = r2(num(CK.cards[k])); }); sn.cc = ckCards();
    Object.keys(CK.stmt).forEach(function (k) { var c = byId(S.cards, k), due = c && nextDueDate(c.dueDay, td); if (due && CK.stmt[k] !== '') setStmt(k, due, num(CK.stmt[k])); });
    sn.src = {}; Object.keys(CK.src).forEach(function (k) { if (k.indexOf('c_') !== 0 && CK.src[k] !== 'typed') sn.src[k] = 'email'; });
    /* balances you typed over the bank's: kept until the bank sends numbers newer than today (see typedHolds) */
    sn.typed = sn.typed || {}; Object.keys(CK.src).forEach(function (k) { if (CK.src[k] === 'typed') sn.typed[k] = td; else delete sn.typed[k]; }); if (!Object.keys(sn.typed).length) delete sn.typed;
    if (!sn.note) sn.note = 'Weekly check-in';
    if (CK.tu && +CK.tu >= 300) sn.score = Math.round(+CK.tu) + (CK.eq && +CK.eq >= 300 ? '/' + Math.round(+CK.eq) : '');
    S = normalize(S);
    CK.doneLine = (m.gap != null ? 'You spent about ' + money(m.total) + ' last stretch' + (CK.cats.length ? ', mostly ' + CK.cats.slice(0, 2).join(' and ').toLowerCase() : '') + '. ' : '') + 'Plan: ' + money(CK.spend) + ' to spend, ' + money(CK.save + (plan.auto || 0)) + ' to savings' + (plan.auto ? ' (' + money(plan.auto) + ' automatic)' : '') + '.';
    CK.step = 3; save(true); render();
  },
  ckFinish: function () { CK = null; VIEW = 'home'; render(); },
  /* statements */
  stmt: function (d) {
    var c = byId(S.cards, d.card), st = (S.statements[d.ym] || {})[d.card] || { amt: '', st: '' };
    var dd = c && c.dueDay ? ymd(clampDay(+d.ym.slice(0, 4), +d.ym.slice(5) - 1, +c.dueDay)) : null;
    sheet(sxHead((c ? c.name : 'Card') + ' · ' + (dd ? 'due ' + shortDate(dd) + ', ' + d.ym.slice(0, 4) : MONTHS[+d.ym.slice(5) - 1] + ' ' + d.ym.slice(0, 4))) + '<p class="muted small">The statement balance: what you need to pay by the due date. It\u2019s on the statement or in the card\u2019s app, often labeled \u201cstatement balance\u201d or \u201cnew balance.\u201d</p>' + '<div class="fgrid">' + moneyField('st_amt', 'Statement balance', st.amt) + moneyField('st_plan', 'You plan to pay', st.plan, 'Blank = the full statement') + '</div><p class="small muted" id="st_warn"></p><label class="tp-label">Status</label>' + seg('st_st', [['', 'Not paid yet'], ['partial', 'Partly paid'], ['paid', 'Paid']], st.st === 'planned' ? '' : st.st || '') +
      '<div class="acts"><button class="tp-btn tp-ghost" data-act="stmtClear" data-card="' + d.card + '" data-ym="' + d.ym + '">Clear</button><button class="tp-btn" data-act="stmtSave" data-card="' + d.card + '" data-ym="' + d.ym + '">Save</button></div>');
  },
  stmtSave: function (d) { S.statements[d.ym] = S.statements[d.ym] || {}; var pl = val('st_plan').trim(); S.statements[d.ym][d.card] = { amt: r2(num(val('st_amt'))), plan: pl === '' ? '' : r2(num(pl)), st: val('st_st') }; closeSheet(); render._keep = true; save(); },
  stmtClear: function (d) { if (S.statements[d.ym]) delete S.statements[d.ym][d.card]; closeSheet(); render._keep = true; save(); },
  /* cards */
  cardEdit: function (d) { var c = d.id ? byId(S.cards, d.id) : null; CW = c ? JSON.parse(JSON.stringify(c)) : { id: '', name: '', perk: '', use: '', color: 'navy', stmtDay: '', dueDay: '', limit: '', match: '' }; if (c) CW.bal = cardBal(c); CW.step = 1; CW.tab = 'stmt'; cardSheet(); },
  cwColor: function (d) { cwKeep(); CW.color = d.a; cardSheet(); },
  cwTab: function (d) { CW.tab = d.a; cardSheet(); },
  cwBack: function () { cwKeep(); CW.step--; cardSheet(); },
  cwNext: function () { cwKeep(); if (CW.step === 1 && !CW.name) { document.getElementById('c_err').innerHTML = '<div class="tp-err">Give the card a name.</div>'; return; } if (CW.step === 2 && !(CW.stmtDay && CW.dueDay)) return; CW.step++; cardSheet(); },
  cardSave: function () {
    cwKeep(); var isNew = !byId(S.cards, CW.id), c = byId(S.cards, CW.id); if (!c) { c = { id: 'k' + uid() }; S.cards.push(c); }
    ['name', 'perk', 'use', 'color', 'stmtDay', 'dueDay', 'limit', 'match', 'off', 'fixedPay', 'rewards', 'runit'].forEach(function (k) { c[k] = CW[k]; });
    setTodayBal('card', c.id, CW.bal || 0); if (CW.stmt !== '' && CW.stmt != null && c.dueDay) setStmt(c.id, nextDueDate(c.dueDay, today()), num(CW.stmt)); CW = null; closeSheet(); render._keep = true; save(); toast(isNew ? 'Card added. Its dates now show on Home and in the weekly email.' : 'Card saved');
  },
  cardDel: function (d, el) { armDelete(el, function () { S.cards = S.cards.filter(function (c) { return c.id !== d.id; }); CW = null; closeSheet(); save(); }); },
  /* bills */
  billEdit: function (d) {
    var b = d.id ? byId(S.bills, d.id) : { id: '', name: '', amount: '', day: '', month: '', account: '', freq: 'm' };
    sheet(sxHead(b.id ? 'Edit bill' : 'Add a bill') + '<input type="hidden" id="bl_id" value="' + esc(b.id) + '">' + '<div class="fgrid">' + textField('bl_name', 'Name', b.name, 'e.g. Rent') + moneyField('bl_amt', 'Amount', b.amount) + '</div><label class="tp-label">How often</label>' + seg('bl_freq', [['m', 'Monthly'], ['c', 'Custom'], ['y', 'Yearly']], b.freq || 'm') +
      '<div id="bl_fixed"' + (b.freq === 'c' ? ' hidden' : '') + '><label class="tp-label">Due on day</label>' + dayGrid('bl_day', b.day) + '<div id="bl_yr"' + (b.freq === 'y' ? '' : ' hidden') + '><label class="tp-label" for="bl_month">Month</label><select class="tp-input" id="bl_month"><option value="">—</option>' + MONTHS.map(function (m, i) { return '<option value="' + (i + 1) + '"' + (+b.month === i + 1 ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select></div></div>' +
      '<div id="bl_custom"' + (b.freq === 'c' ? '' : ' hidden') + '><div class="fgrid"><div><label class="tp-label" for="bl_n">Every</label><select class="tp-input" id="bl_n">' + [1, 2, 3, 4, 5, 6, 8, 10, 12].map(function (x) { return '<option value="' + x + '"' + (+(b.n || 6) === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></div><div><label class="tp-label">&nbsp;</label>' + seg('bl_unit', [['w', 'Weeks'], ['m', 'Months']], b.unit || 'w') + '</div></div>' + textField('bl_next', 'Next due date', b.next || '', '', 'date') + '</div>' +
      '<div class="fgrid">' + paidFromField('bl_acct', b.account) + '</div>' +
      billChangeBox(b) +
      '<label class="tp-opt mt"><input type="checkbox" id="bl_off" ' + (b.off ? 'checked' : '') + '><span><b>Paused</b><span>Keeps it on the list but out of totals and plans.</span></span></label><div id="bl_err"></div>' +
      '<div class="acts">' + (b.id ? '<button class="tp-btn tp-danger" data-act="billDel" data-id="' + b.id + '" data-label="Delete">Delete</button>' : '') + '<button class="tp-btn" data-act="billSave">Save</button></div>');
  },
  billSave: function () {
    var name = val('bl_name').trim(); if (!name) { document.getElementById('bl_err').innerHTML = '<div class="tp-err">Give the bill a name.</div>'; return; }
    if (val('bl_freq') === 'c' && !val('bl_next')) { document.getElementById('bl_err').innerHTML = '<div class="tp-err">Pick the next due date.</div>'; return; }
    if (val('bl_start') && val('bl_end') && val('bl_end') < val('bl_start')) { document.getElementById('bl_err').innerHTML = '<div class="tp-err">The last payment can’t be before it starts.</div>'; return; }
    var b = byId(S.bills, val('bl_id')); if (!b) { b = { id: uid() }; S.bills.push(b); }
    b.name = name; b.amount = r2(num(val('bl_amt'))); b.freq = val('bl_freq') || 'm';
    if (b.freq === 'c') { b.n = +val('bl_n') || 1; b.unit = val('bl_unit') || 'w'; b.next = val('bl_next'); b.day = ''; b.month = ''; }
    else { b.day = +val('bl_day') || ''; b.month = b.freq === 'y' ? +val('bl_month') || '' : ''; delete b.n; delete b.unit; delete b.next; } b.account = val('bl_acct'); b.off = checked('bl_off');
    b.start = val('bl_start') || ''; b.end = val('bl_end') || ''; if (!b.start) delete b.start; if (!b.end) delete b.end;
    var chg = []; $all('#bl_chg .chgrow').forEach(function (r) { var d = r.querySelector('[data-chg-d]').value, a = r.querySelector('[data-chg-a]').value; if (/^\d{4}-\d\d-\d\d$/.test(d) && String(a).trim() !== '') chg.push({ from: d, amount: r2(num(a)) }); });
    chg.sort(function (x, y) { return x.from < y.from ? -1 : 1; }); if (chg.length) b.changes = chg; else delete b.changes;
    closeSheet(); render._keep = true; save();
  },
  incEdit: function (d) {
    var x = d.id ? byId(S.incomes || [], d.id) : { id: '', name: '', amount: '', freq: 'm', to: (S.accounts.filter(function (a) { return a.kind === 'spend' && !a.closed; })[0] || {}).id };
    sheet(sxHead(x.id ? 'Edit income' : 'Other income') + '<p class="muted small">Money that comes in on a schedule besides your paycheck. Tally adds it to your projections, what’s left to spend, and the check-in.</p><input type="hidden" id="in_id" value="' + esc(x.id) + '"><div class="fgrid">' + textField('in_name', 'Name', x.name, 'e.g. Side work') + moneyField('in_amt', 'Usual amount', x.amount) + '</div>' + schedFields(x) +
      '<div><label class="tp-label" for="in_to">Goes into</label><select class="tp-input" id="in_to">' + S.accounts.filter(function (a) { return !a.closed && (a.kind === 'spend' || a.kind === 'save'); }).map(function (a) { return '<option value="' + a.id + '"' + (x.to === a.id ? ' selected' : '') + '>' + esc(a.name) + '</option>'; }).join('') + '</select></div>' +
      '<label class="tp-opt mt"><input type="checkbox" id="in_off" ' + (x.off ? 'checked' : '') + '><span><b>Paused</b><span>Keeps it listed but out of projections.</span></span></label><div id="in_err"></div>' +
      '<div class="acts">' + (x.id ? '<button class="tp-btn tp-danger" data-act="incDel" data-id="' + x.id + '" data-label="Delete">Delete</button>' : '') + '<button class="tp-btn" data-act="incSave">Save</button></div>');
  },
  incSave: function () {
    var n = val('in_name').trim(), err = function (m) { document.getElementById('in_err').innerHTML = '<div class="tp-err">' + m + '</div>'; };
    if (!n) return err('Give it a name.'); if (val('bl_freq') === 'c' && !val('bl_next')) return err('Pick the next date.'); if (val('bl_freq') !== 'c' && !val('bl_day')) return err('Pick the day it comes in.');
    S.incomes = S.incomes || []; var x = byId(S.incomes, val('in_id')); if (!x) { x = { id: 'i' + uid() }; S.incomes.push(x); }
    x.name = n; x.amount = r2(num(val('in_amt'))); x.to = val('in_to'); x.off = checked('in_off'); readSched(x);
    closeSheet(); render._keep = true; save(); toast('Saved. It\u2019s in your projections now.');
  },
  incDel: function (d, el) { armDelete(el, function () { S.incomes = (S.incomes || []).filter(function (x) { return x.id !== d.id; }); closeSheet(); render._keep = true; save(); }); },
  billDel: function (d, el) { armDelete(el, function () { S.bills = S.bills.filter(function (b) { return b.id !== d.id; }); closeSheet(); save(); }); },
  /* accounts */
  acctEdit: function (d) {
    var a = d.id ? byId(S.accounts, d.id) : { id: '', name: '', kind: 'spend', floor: '', match: '' };
    sheet(sxHead(a.id ? a.name : 'Add an account') + '<input type="hidden" id="a_id" value="' + esc(a.id) + '">' + textField('a_name', 'Name', a.name, 'e.g. Chime checking') + '<label class="tp-label">Counts as</label>' + '<div class="kindseg">' + seg('a_kind', [['spend', 'Spending'], ['save', 'Savings'], ['invest', 'Investing'], ['retire', 'Retirement'], ['loan', 'Loan']], a.kind) + '</div><div class="small muted" style="margin-top:4px">Loan: a car loan, student loan or mortgage. Type what you still owe as the balance. It counts against your net worth.</div>' +
      '<div class="fgrid">' + moneyField('a_bal', 'Balance right now', a.id ? acctBal(a.id) : '') + moneyField('a_floor', 'Cushion (don’t go below)', a.floor, 'Optional') + '</div>' +
      textField('a_match', 'Words in its balance emails (optional)', a.match, 'e.g. chime, checking') + '<div class="small muted" style="margin-top:3px">Comma-separated. All must appear in an email for Tally to use it for this account.</div>' +
      '<label class="tp-opt mt"><input type="checkbox" id="a_closed" ' + (a.closed ? 'checked' : '') + '><span><b>Closed</b><span>Keeps its history. Drops it from check-ins.</span></span></label><div id="a_err"></div><div class="acts">' + (a.id ? '<button class="tp-btn tp-danger" data-act="acctDel" data-id="' + a.id + '" data-label="Delete">Delete</button>' : '') + '<button class="tp-btn" data-act="acctSave">Save</button></div>');
  },
  acctSave: function () {
    var n = val('a_name').trim(); if (!n) { document.getElementById('a_err').innerHTML = '<div class="tp-err">Give it a name.</div>'; return; }
    var a = byId(S.accounts, val('a_id')); if (!a) { a = { id: 'a' + uid() }; S.accounts.push(a); }
    a.name = n; a.kind = val('a_kind'); a.floor = r2(num(val('a_floor'))) || ''; a.match = val('a_match').trim(); var wasClosed = a.closed; a.closed = checked('a_closed'); if (a.closed && !wasClosed) a.closedAt = today(); if (!a.closed) delete a.closedAt;
    if (val('a_bal') !== '' && r2(num(val('a_bal'))) !== acctBal(a.id)) setTodayBal('acct', a.id, r2(num(val('a_bal'))));
    closeSheet(); render._keep = true; save();
  },
  acctDel: function (d, el) { armDelete(el, function () { S.accounts = S.accounts.filter(function (a) { return a.id !== d.id; }); closeSheet(); save(); }); },
  /* payday, reminder */
  payEdit: function () {
    var p = S.profile.pay || {};
    sheet(sxHead('Your payday') + '<p class="muted small">Take-home, after taxes and deductions. Tally uses it to plan each week and find your next payday.</p>' + moneyField('p_amt', 'Take-home per paycheck', p.amt) + '<label class="tp-label">How often</label>' + seg('p_every', [[7, 'Weekly'], [14, 'Every 2 weeks'], [15, 'Twice a month'], [30, 'Monthly']], p.every || 7) + textField('p_next', 'Next payday', p.next || '', '', 'date') +
      '<div class="tp-sect"><span>Auto-save on payday</span></div><p class="muted small" style="margin-top:-4px">If your bank moves part of each paycheck to savings (like Chime\u2019s Save When I Get Paid), Tally counts it automatically.</p><div class="fgrid">' + textField('p_apct', 'Percent of each paycheck', (p.auto || {}).pct || '', 'e.g. 10', 'number') +
      '<div><label class="tp-label" for="p_ato">Goes to</label><select class="tp-input" id="p_ato"><option value="">No auto-save</option>' + S.accounts.filter(function (a) { return !a.closed && a.kind !== 'spend'; }).map(function (a) { return '<option value="' + a.id + '"' + ((p.auto || {}).to === a.id ? ' selected' : '') + '>' + esc(a.name) + '</option>'; }).join('') + '</select></div></div>' +
      '<div id="p_err"></div><div class="acts"><button class="tp-btn" data-act="paySave">Save</button></div>');
  },
  paySave: function () { if (!val('p_next')) { document.getElementById('p_err').innerHTML = '<div class="tp-err">Pick the next payday.</div>'; return; } var apct = Math.max(0, Math.min(100, num(val('p_apct')))); S.profile.pay = { amt: r2(num(val('p_amt'))), every: +val('p_every') || 7, next: val('p_next'), auto: apct && val('p_ato') ? { pct: apct, to: val('p_ato') } : null }; closeSheet(); render._keep = true; save(); },
  remindSave: function () { S.profile.remind = { on: checked('r_on'), day: +val('r_day'), hour: +val('r_hour') }; render._keep = true; save(); toast(!S.profile.remind.on ? 'Reminder off' : Sync.on() ? 'Saved. The email goes out ' + DOW[S.profile.remind.day] + 's.' : 'Saved. Sign in for the email to send.'); },
  remindTest: function () { TP.busy(true, 'Sending', 'A sample reminder to ' + CLOUD.email() + '.'); Sync.push().then(function () { return CLOUD.fn('remind', { test: true }); }).then(function (j) { TP.busy(false); toast(j && j.ok ? 'Sent to ' + j.to + '. Check your inbox.' : 'Didn’t send: ' + ((j && j.error) || 'unknown')); }).catch(function (e) { TP.busy(false); toast('Didn’t send: ' + e.message); }); },
  /* goals */
  goalEdit: function (d) {
    var g = d.id ? byId(S.goals, d.id) : { id: '', name: '', kind: d.kind || 'save', target: '', acct: '', manual: '', due: '', note: '', trip: {} }, t = g.trip || {};
    sheet(sxHead(g.id ? 'Edit ' + g.name : (g.kind === 'trip' ? 'Add a trip' : 'Add a goal')) + '<input type="hidden" id="g_id" value="' + esc(g.id) + '">' + textField('g_name', 'Name', g.name, g.kind === 'trip' ? 'e.g. Lisbon in May' : 'e.g. Down payment') +
      '<label class="tp-label">Type</label>' + seg('g_kind', [['save', 'Save up'], ['payoff', 'Pay off'], ['trip', 'Trip']], g.kind) +
      '<div class="fgrid">' + moneyField('g_target', GOAL_LBL[g.kind][0], g.target) + '<div><label class="tp-label" for="g_acct">Track from</label><select class="tp-input" id="g_acct"><option value="">An amount I type</option>' + S.cards.filter(function (c) { return !c.off; }).map(function (c) { return '<option value="c:' + c.id + '"' + (g.card === c.id ? ' selected' : '') + '>' + esc(c.name) + ' balance (pay off)</option>'; }).join('') + S.accounts.map(function (a) { return '<option value="' + a.id + '"' + (g.acct === a.id ? ' selected' : '') + '>' + esc(a.name) + ' balance</option>'; }).join('') + '</select></div>' +
      moneyField('g_manual', GOAL_LBL[g.kind][1], g.manual, 'Used when Track from is an amount you type') + textField('g_due', 'Target date', g.due, '', 'date') + '</div>' +
      moneyField('g_monthly', 'Set amount each month (optional)', g.monthly || '', 'Leave empty to work it out from the target date. With an amount, the date is shown as a check: what’s still left by then.') +
      '<div id="g_trip"' + (g.kind === 'trip' ? '' : ' hidden') + '><div class="tp-sect"><span>Trip details</span></div><div class="fgrid">' + textField('t_from', 'From', t.from, 'BOS') + textField('t_to', 'To', t.to, 'LIS') + textField('t_dep', 'Leave', t.depart, '', 'date') + textField('t_ret', 'Return', t.ret, '', 'date') + moneyField('t_fare', 'Fare you’d be happy with', t.fare) + textField('t_pts', 'Points you could use', t.points, '', 'number') + '</div></div>' +
      textField('g_note', 'Note', g.note, '') + '<div id="g_err"></div><div class="acts">' + (g.id ? '<button class="tp-btn tp-danger" data-act="goalDel" data-id="' + g.id + '" data-label="Delete">Delete</button>' : '') + '<button class="tp-btn" data-act="goalSave">Save</button></div>');
  },
  goalSave: function () {
    var name = val('g_name').trim(); if (!name) { document.getElementById('g_err').innerHTML = '<div class="tp-err">Give it a name.</div>'; return; }
    var g = byId(S.goals, val('g_id')); if (!g) { g = { id: uid() }; S.goals.push(g); }
    g.name = name; g.kind = val('g_kind') || 'save'; g.target = r2(num(val('g_target'))); g.acct = g.kind === 'payoff' ? '' : val('g_acct'); g.manual = r2(num(val('g_manual'))); g.due = val('g_due'); g.note = val('g_note').trim(); g.monthly = r2(num(val('g_monthly'))) || '';
    var ta = val('g_acct'); g.card = ta.indexOf('c:') === 0 ? ta.slice(2) : ''; if (g.card) { g.kind = 'payoff'; g.acct = ''; }
    if (g.kind === 'trip') { var old = g.trip || {}; g.trip = { from: val('t_from').trim().toUpperCase(), to: val('t_to').trim().toUpperCase(), depart: val('t_dep'), ret: val('t_ret'), fare: r2(num(val('t_fare'))) || '', points: Math.round(num(val('t_pts'))) || '', log: old.log || [], plan: old.plan, note: old.note }; }
    closeSheet(); render._keep = true; save();
  },
  goalDel: function (d, el) { armDelete(el, function () { S.goals = S.goals.filter(function (g) { return g.id !== d.id; }); closeSheet(); save(); }); },
  playGoal: function (d) { PLAY.goal = d.id; VIEW = 'play'; render(); },
  fareLog: function (d) { var g = byId(S.goals, d.id), p = r2(num(val('fare_' + d.id))); if (!g || !p) { toast('Type the fare first'); return; } g.trip = g.trip || {}; g.trip.log = (g.trip.log || []).filter(function (x) { return x.d !== today(); }); g.trip.log.push({ d: today(), p: p }); render._keep = true; save(); toast('Fare logged'); },
  /* ideas, markets */
  ideaAdd: function () { sheet(sxHead('Add an idea') + textField('i_text', 'What do you want to try?', '', 'e.g. Switch phone plans') + textField('i_diff', 'Roughly worth', '', 'e.g. $50 a month') + '<div class="acts"><button class="tp-btn" data-act="ideaSave">Add</button></div>'); },
  ideaSave: function () { var t = val('i_text').trim(); if (!t) return; S.ideas.push({ id: uid(), text: t, diff: val('i_diff').trim(), done: false }); closeSheet(); render._keep = true; save(); },
  ideaToggle: function (d, el) { var i = byId(S.ideas, d.id); if (i) { i.done = el.checked; render._keep = true; save(); } },
  ideaDel: function (d) { S.ideas = S.ideas.filter(function (i) { return i.id !== d.id; }); render._keep = true; save(); },
  watchAdd: function () { sheet(sxHead('Add a ticker') + textField('wt_sym', 'Ticker', '', 'e.g. VTI') + textField('wt_label', 'Label', '', 'e.g. US total market') + '<div class="acts"><button class="tp-btn" data-act="watchSave">Add</button></div>'); },
  watchSave: function () { var s = val('wt_sym').trim().toUpperCase().replace(/[^A-Z0-9.\-]/g, ''); if (!s) return; if (!S.watch.some(function (w) { return w.sym === s; })) S.watch.push({ sym: s, label: val('wt_label').trim() }); closeSheet(); render._keep = true; save(); },
  watchDel: function (d) { S.watch = S.watch.filter(function (w) { return w.sym !== d.a; }); render._keep = true; save(); },
  topicAdd: function () { sheet(sxHead('Add a news topic') + textField('tp_text', 'Topic', '', 'e.g. mortgage rates') + '<div class="acts"><button class="tp-btn" data-act="topicSave">Add</button></div>'); },
  topicSave: function () { var t = val('tp_text').trim(); if (t && S.topics.indexOf(t) < 0) S.topics.push(t); closeSheet(); render._keep = true; save(); },
  topicDel: function (d) { S.topics = S.topics.filter(function (t) { return t !== d.a; }); render._keep = true; save(); },
  mktRefresh: function () { document.getElementById('mkt').innerHTML = TP.loading('Refreshing…'); loadMarkets(true); },
  /* settings */
  profileSave: function () { var n = val('s_name').trim(); if (n) S.profile.name = n; S.profile.weekStart = +val('s_ws'); S.profile.funPct = Math.max(0, Math.min(100, num(val('s_fun')))); S.affirmOn = checked('s_aff'); S.affirm = val('s_mine').split('\n').map(function (x) { return x.trim(); }).filter(Boolean); render._keep = true; save(); toast('Saved'); },
  syncConnect: function () {
    var url = val('y_url').trim(), key = val('y_key').trim(); if (!/^https:\/\/script\.google\.com\//.test(url) || !key) { toast('Paste the web app URL and the key'); return; }
    Sync.cfg = { url: url, key: key }; lsSet(LS_SYNC, Sync.cfg); TP.busy(true, 'Connecting', 'Talking to your Sheet.');
    Sync.start().then(function () { TP.busy(false); toast(Sync.status === 'ok' ? 'Connected' : 'Couldn’t connect: ' + Sync.msg); rerender(); });
  },
  oncePosted: function (d) { var x = (S.oneoffs || []).filter(function (o) { return o.id === d.id; })[0]; if (!x) return; x.posted = true; render._keep = true; save(); toast('Got it. ' + x.name + ' is done.'); },
  billMarkPaid: function (d) { var b = billById(d.id); if (!b) return; b.paid = b.paid || {}; b.paid[d.ym] = today(); Object.keys(b.paid).forEach(function (k) { if (k < addDays(today(), -120).slice(0, 7)) delete b.paid[k]; }); render._keep = true; save(); toast('Got it. ' + b.name + ' is paid for ' + MONTHS[+d.ym.slice(5) - 1] + '.'); },
  syncNow: function () { TP.busy(true, 'Syncing'); Sync.start().then(function () { TP.busy(false); rerender(); }); },
  syncOff: function () { Sync.cfg = { url: '', key: '' }; lsSet(LS_SYNC, Sync.cfg); Sync.set('off'); rerender(); },
  inboxTest: function () {
    var o = document.getElementById('inboxOut'); o.innerHTML = TP.loading('Reading bank emails from the last 10 days…');
    Sync.inbox().then(function (items) {
      INBOX = items || [];
      o.innerHTML = INBOX.length ? '<div class="tp-sect"><span>Found ' + INBOX.length + '</span></div><div class="glass">' + INBOX.slice(0, 12).map(function (i) { return '<div class="tp-row static"><span class="tp-t"><b>' + esc(i.kind) + ' · ' + money(i.amount, 1) + (i.last4 ? ' · …' + esc(i.last4) : '') + '</b><span>' + esc(shortDate(i.date) + ' · ' + i.from + ' · ' + i.subject) + '</span></span></div>'; }).join('') + '</div><p class="small muted">Copy a distinctive word from the sender or subject into each account’s or card’s “words in its emails” field.</p>' : '<p class="small muted">No bank alert emails found in the last 10 days. Turn on balance and statement alerts in each bank’s app.</p>';
    }).catch(function (e) { o.innerHTML = '<div class="tp-err">' + esc(e.message || 'Failed') + '. If you just updated the script, run setup once more and deploy a new version.</div>'; });
  },
  conflictLocal: function () { closeSheet(); META.lastSync = askConflict.remote && askConflict.remote.updatedAt || META.lastSync; Sync.blocked = false; Sync.push().then(rerender); },
  conflictRemote: function () { closeSheet(); Sync.blocked = false; Sync.adopt(askConflict.remote); },
  export: function () { download('tally-backup-' + today() + '.json', JSON.stringify(S, null, 1)); },
  ics: function () { if (!S.cards.length) { toast('Add a card first'); return; } download('tally-reminders.ics', buildICS(false), 'text/calendar'); toast('Import once. Importing twice makes duplicates.'); },
  wipe: function (d, el) { armDelete(el, function () { if (CLOUD.on()) CLOUD.signOut(); Sync.set('off'); lsDel(LS_STATE); lsDel(LS_META); lsDel(LS_MKT); S = normalize(null); META = { dirty: false, lastSync: '' }; WIZ = { step: 1, name: '', how: 'fresh', ws: 1 }; VIEW = 'home'; render(); }); },
  /* wizard */
  wizNext: function () { if (WIZ.step === 2) { var n = val('z_name').trim(); if (!n) { document.getElementById('z_err').innerHTML = '<div class="tp-err">Type a name to continue.</div>'; return; } WIZ.name = n; WIZ.ws = +val('z_ws'); } WIZ.step++; render(); },
  wizBack: function () { WIZ.step = Math.max(CLOUD.on() ? 2 : 1, WIZ.step - 1); render(); },
  wizHow: function (d) { WIZ.how = d.a; render(); },
  wizDone: function () {
    if (CLOUD.on() && !Sync.pulled) { pullFailed(); return; }
    if (WIZ.how === 'sample') { S = sampleState(); S.profile.name = WIZ.name; S.profile.weekStart = WIZ.ws; VIEW = 'home'; save(); return; }
    if (WIZ.how === 'sheet') {
      var url = val('y_url').trim(), key = val('y_key').trim(); if (!/^https:\/\/script\.google\.com\//.test(url) || !key) { document.getElementById('z_err').innerHTML = '<div class="tp-err">Paste the web app URL and the key.</div>'; return; }
      Sync.cfg = { url: url, key: key }; lsSet(LS_SYNC, Sync.cfg); TP.busy(true, 'Connecting', 'Looking for your data.');
      Sync.start().then(function () { TP.busy(false); if (!S.profile.name) document.getElementById('z_err').innerHTML = '<div class="tp-err">' + (Sync.status === 'ok' ? 'Connected, but that Sheet has no data yet. Start fresh instead.' : 'Couldn’t connect: ' + esc(Sync.msg)) + '</div>'; }); return;
    }
    S = normalize(null); S.profile.name = WIZ.name; S.profile.weekStart = WIZ.ws;
    S.accounts = [{ id: 'checking', name: 'Checking', kind: 'spend' }, { id: 'savings', name: 'Savings', kind: 'save' }];
    S.topics = ['mortgage rates']; VIEW = 'home'; save(); ACT.payEdit();
  }
};
function importFile(file) {
  var rd = new FileReader();
  rd.onload = function () {
    try {
      var o = JSON.parse(rd.result); if (!o || typeof o !== 'object' || !Array.isArray(o.weeks) || !Array.isArray(o.snaps)) throw new Error('not a Tally file');
      S = normalize(o); if (!S.profile.name) S.profile.name = WIZ.name || 'You'; delete S.profile.sample; VIEW = 'home'; save(); toast('Loaded ' + S.weeks.length + ' weeks and ' + S.snaps.length + ' balance check-ins');
    } catch (e) { var z = document.getElementById('z_err'); if (z) z.innerHTML = '<div class="tp-err">That file didn’t load: ' + esc(e.message) + '</div>'; else toast('That file didn’t load'); }
  };
  rd.readAsText(file);
}
document.addEventListener('click', function (e) {
  var el = e.target.closest ? e.target.closest('[data-act]') : null; if (!el) return;
  if (el.tagName === 'INPUT') return;
  if (el.tagName === 'A' || el.tagName === 'BUTTON') e.preventDefault();
  var fn = ACT[el.getAttribute('data-act')]; if (fn) fn(el.dataset, el, e);
});
document.addEventListener('change', function (e) {
  var el = e.target;
  if (el.id === 'importFile' && el.files && el.files[0]) { importFile(el.files[0]); return; }
  if (el.getAttribute('data-act') === 'ideaToggle') ACT.ideaToggle(el.dataset, el);
  if (el.getAttribute('data-ckpaid') && CK) { CK.paid[el.getAttribute('data-ckpaid')] = el.checked; ckCalc(); }
  if (el.getAttribute('data-play')) updatePlay();
  if (el.id === 'qa_date') qaWhere();
  if (el.id && el.id.indexOf('mv_t_') === 0 && CK) ckCalc();
});
document.addEventListener('input', function (e) {
  var id = e.target.id || '';
  if (VIEW === 'checkin' && CK) { if (CK.step === 0) ckCashLine(); if (CK.step === 1 && (id.indexOf('ci_') === 0 || id.indexOf('cl_') === 0 || id.indexOf('mv_') === 0)) ckCalc(); }
  if (id === 'st_plan' || id === 'st_amt') setStmtPlanWarn();
  if (VIEW === 'play' && (e.target.getAttribute('data-play') || id.indexOf('pb_') === 0 || id.indexOf('pc_') === 0)) updatePlay();
});
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });
function pullSoon() { if (Sync.on() && Sync.status !== 'busy' && VIEW !== 'checkin' && Date.now() - (window._lastPull || 0) > 60000) { window._lastPull = Date.now(); Sync.start(); } }
window.addEventListener('focus', pullSoon);
window.addEventListener('online', pullSoon);
document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') pullSoon(); });

/* sign-in actions (ACT exists by now) */
ACT.siSend = function (d) {
  var e = d.again ? SIGN.email : (val('si_email') || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) { SIGN.err = 'Type your email address.'; render._keep = true; render(); return; }
  SIGN.email = e; SIGN.err = ''; TP.busy(true, 'Sending your code', e);
  CLOUD.sendCode(e).then(function () { TP.busy(false); SIGN.sent = true; render._keep = true; render(); var c = document.getElementById('si_code'); if (c) c.focus(); if (d.again) toast('New code sent.'); })
    .catch(function (x) { TP.busy(false); SIGN.err = /after \d+ seconds|rate limit/i.test(x.message) ? 'Wait a minute, then try again. (' + x.message + ')' : /signups? not allowed|not allowed for otp|user not found/i.test(x.message) ? 'There’s no Tally account for that email. Check the address.' : x.message || 'Couldn’t send the code'; render._keep = true; render(); });
};
ACT.siBack = function () { SIGN.sent = false; SIGN.err = ''; render._keep = true; render(); };
ACT.siVerify = function () {
  var c = (val('si_code') || '').replace(/\D/g, ''); if (c.length < 6) { SIGN.err = 'Type the code from the email.'; render._keep = true; render(); return; }
  TP.busy(true, 'Signing in', 'Bringing your data in.');
  CLOUD.verify(SIGN.email, c).then(function () { return signedIn(); }).then(function () {
    TP.busy(false);
    if (!Sync.pulled) { pullFailed(); return; } /* never start setup over an account we couldn't read */
    if (!S.profile.name) { WIZ.step = 2; render(); return; }
    toast('Signed in as ' + CLOUD.email()); if (VIEW !== 'settings') VIEW = 'hub'; render();
  }).catch(function (x) { TP.busy(false); SIGN.err = /expired|invalid/i.test(x.message) ? 'That code didn’t work or has expired. Send a new one.' : x.message || 'Couldn’t sign in'; render._keep = true; render(); });
};
ACT.signOut = function (d, el) { armDelete(el, function () { CLOUD.signOut(); Sync.set('off'); toast('Signed out. Your data stays on this device until you erase it.'); rerender(); }); };

ACT.wizLocal = function () { WIZ.step = 2; render(); };
/* signed in, but your account couldn't be read: say so, offer Retry, and keep setup closed */
function pullFailed() { sheet(sxHead('Couldn’t load your data') + '<p class="muted">You’re signed in as ' + esc(CLOUD.email()) + ', but Tally couldn’t reach your account' + (Sync.pullErr ? ' (' + esc(Sync.pullErr) + ')' : '') + '. Nothing was changed. Check your connection and try again.</p><div class="acts"><button class="tp-btn" data-act="pullRetry">Retry</button></div>'); }
ACT.pullRetry = function () { TP.busy(true, 'Loading your data'); Sync.start().then(function () { TP.busy(false); if (!Sync.pulled) { pullFailed(); return; } closeSheet(); if (!S.profile.name) { WIZ.step = 2; render(); return; } VIEW = 'home'; render(); }); };

/* the 30-day forecast as a week-by-week table, like a spreadsheet: start, in, out, end; tap a week for its lines */
function runwayWeeks(r) {
  var days = r.days || [], rows = '';
  for (var i = 1; i < days.length; i += 7) {
    var a = days[i], b = days[Math.min(i + 6, days.length - 1)], start = days[i - 1].chk, steps = r.steps.filter(function (s) { return s.d >= a.d && s.d <= b.d; });
    if (i === 1 && r.start0 != null && r.steps.some(function (s) { return s.today; })) { a = days[0]; start = r.start0; steps = r.steps.filter(function (s) { return s.d <= b.d; }); } /* today's unpaid bills open the first week */
    var inn = steps.reduce(function (t, s) { return t + (s.amt > 0 && !s.save ? s.amt : 0); }, 0), n = daysBetween(a.d, b.d) + 1, spend = r2(r.daily * n), out = r2(start + inn - b.chk);
    var lines = steps.map(function (s) { return '<div class="kv"><span>' + shortDate(s.d) + ' · ' + esc(s.label) + (s.paid ? ' <em class="muted">already paid</em>' : '') + (s.save && s.amt > 0 ? ' <em class="muted">to savings</em>' : '') + '</span><b class="' + (s.amt > 0 ? 'up' : '') + '">' + (s.paid ? '<s>' + money(s.was) + '</s>' : signed(s.amt)) + '</b></div>'; }).join('') + (spend ? '<div class="kv"><span>Everyday spending, about</span><b>' + signed(-spend) + '</b></div>' : '');
    var dip = null; days.slice(days.indexOf(a), Math.min(i + 7, days.length)).forEach(function (x) { if (!dip || x.chk < dip.chk) dip = x; }); if (dip && dip.chk >= Math.min(start, b.chk) - 1) dip = null;
    rows += '<details class="fcw"><summary><span class="fd">' + shortDate(a.d) + '–' + (a.d.slice(0, 7) === b.d.slice(0, 7) ? parseD(b.d).getDate() : shortDate(b.d)) + (dip ? '<em class="fdip' + (dip.chk < (r.floor || 0) ? ' neg' : '') + '">low ' + moneyK(dip.chk) + ' ' + shortDate(dip.d) + '</em>' : '') + '</span><span>' + moneyK(start) + '</span><span class="up">+' + moneyK(inn) + '</span><span>−' + moneyK(out) + '</span><b class="' + (b.chk < (r.floor || 0) ? 'neg' : '') + '">' + moneyK(b.chk) + '</b></summary><div class="fcl">' + (lines || '<p class="small muted">Nothing scheduled.</p>') + '</div></details>';
  }
  return rows ? '<div class="fct mt"><div class="fch"><span>Week</span><span>Start</span><span>In</span><span>Out</span><b>End</b></div>' + rows + '</div>' : '';
}
ACT.fcSpend = function () { var cur = +((S.profile.fc || {}).week) || ''; sheet(sxHead('Everyday spending in the forecast') + '<p class="muted small">What you expect to spend from checking each week, not counting bills and card payments. Leave it empty and Tally uses what your bank shows for the last 4 weeks.</p>' + moneyField('fc_week', 'Per week', cur) + '<div class="acts">' + (cur ? '<button class="tp-btn tp-ghost" data-act="fcSpendSave" data-a="clear">Use my bank’s number</button>' : '') + '<button class="tp-btn" data-act="fcSpendSave">Save</button></div>'); };
ACT.fcSpendSave = function (d) { var v = d && d.a === 'clear' ? 0 : r2(num(val('fc_week'))); S.profile.fc = { week: v > 0 ? v : '' }; closeSheet(); save(); };

/* ---------- bills that change: the "Changes ahead" part of a bill ---------- */
function chgRow(c) { return '<div class="chgrow"><input class="tp-input" type="date" data-chg-d value="' + esc((c && c.from) || '') + '" aria-label="From this date"><div class="money"><input class="tp-input" data-chg-a inputmode="decimal" value="' + esc(c && c.amount != null ? c.amount : '') + '" placeholder="New amount" aria-label="New amount"></div><button type="button" class="ibtn" data-act="blChgDel" aria-label="Remove this change">' + TP.svg('close') + '</button></div>'; }
function billChangeBox(b) {
  var any = b.start || b.end || (b.changes || []).length;
  return '<details class="morebox mt"' + (any ? ' open' : '') + '><summary><span>Changes ahead' + (any ? ' · set' : '') + '</span>' + TP.svg('chev') + '</summary><div class="morein">' +
    '<p class="small muted" style="margin-top:0">Know a bill is changing? Set it here and the calendar, forecast and month-by-month view follow it.</p>' +
    '<div class="fgrid">' + textField('bl_start', 'Starts on', b.start || '', '', 'date') + textField('bl_end', 'Last payment', b.end || '', '', 'date') + '</div>' +
    '<p class="small muted">Leave both empty for a bill that’s already going. Cancelling? Set the date of the last charge.</p>' +
    '<label class="tp-label">Amount changes</label><div id="bl_chg">' + billChanges(b).map(chgRow).join('') + '</div>' +
    '<button type="button" class="pillbtn sm" data-act="blChgAdd">+ New amount from a date</button></div></details>';
}
ACT.blChgAdd = function () { var box = document.getElementById('bl_chg'); if (!box) return; box.insertAdjacentHTML('beforeend', chgRow(null)); var r = box.lastElementChild, i = r && r.querySelector('[data-chg-d]'); if (i) i.focus(); };
ACT.blChgDel = function (d, el) { var r = el.closest('.chgrow'); if (r) r.remove(); };

/* the plan amounts can be typed as well as stepped */
document.addEventListener('input', function (e) { var id = e.target && e.target.id; if ((id === 'ck_spend' || id === 'ck_save') && CK) { CK[id.slice(3)] = Math.max(0, r2(num(e.target.value))); ckPlanLine(); } });
document.addEventListener('focusin', function (e) { var id = e.target && e.target.id; if (id === 'ck_spend' || id === 'ck_save') { try { e.target.select(); } catch (x) {} } });

/* Tally — Smart: things worked out from your purchases, on this device. Nothing here is sent anywhere.
   Recurring charges and subscriptions, price changes, missing charges, duplicates, unusually big charges,
   category pace, card use before a statement closes, paycheck detection, new subscriptions and trials. */
function mkey(x) { return spMerchant(x).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }
function median(a) { var s = a.slice().sort(function (x, y) { return x - y; }), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; }
var FREQS = [{ f: 'w', days: 7, tol: 1, min: 4, label: 'weekly', every: 'a week', perMo: 52 / 12 }, { f: '2w', days: 14, tol: 2, min: 3, label: 'every 2 weeks', every: 'every 2 weeks', perMo: 26 / 12 },
  { f: 'm', days: 30.4, tol: 5, min: 2, label: 'monthly', every: 'a month', perMo: 1 }, { f: 'q', days: 91, tol: 8, min: 2, label: 'every 3 months', every: 'every 3 months', perMo: 1 / 3 }, { f: 'y', days: 365, tol: 12, min: 2, label: 'yearly', every: 'a year', perMo: 1 / 12 }];
var SUBRX = /netflix|spotify|hulu|disney|hbo|\bmax\b|youtube|apple com bill|icloud|prime video|amazon prime|audible|peacock|paramount|adobe|dropbox|chatgpt|openai|claude|anthropic|nytimes|new york times|planet fitness|peloton|patreon|xbox|playstation|nintendo|duolingo|headspace|calm|strava|linkedin|microsoft|google one|google storage|siriusxm|crunchyroll|espn|gym|fitness|membership|subscription/;
var SMEMO = { k: '', v: null };
function billForKey(k) {
  return S.bills.filter(function (b) {
    if (b.mkey) return b.mkey === k;
    var n = String(b.name || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' '), w = n.split(/\s+/).filter(function (t) { return t.length >= 4; })[0], kw = k.split(' ').filter(function (t) { return t.length >= 4; })[0];
    return (w && k.indexOf(w) >= 0) || (kw && n.indexOf(kw) >= 0);
  })[0] || null;
}
/* every merchant that charges on a schedule: weekly, every 2 weeks, monthly, quarterly, yearly */
function recurring() {
  var memo = S.updatedAt + '|' + (S.txns || []).length + '|' + S.bills.length; if (SMEMO.k === memo && SMEMO.v) return SMEMO.v;
  var td = today(), since = addDays(td, -420), g = {}, out = [];
  (S.txns || []).forEach(function (x) { if (x.date < since || !(+x.amt > 0) || !x.note) return; var k = mkey(x); if (k.length < 3) return; (g[k] = g[k] || []).push(x); });
  Object.keys(g).forEach(function (k) {
    var seen = {}, xs = g[k].slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).filter(function (x) { if (seen[x.date]) return false; seen[x.date] = 1; return true; });
    if (xs.length < 2) return;
    var gaps = []; for (var i = 1; i < xs.length; i++) gaps.push(daysBetween(xs[i - 1].date, xs[i].date));
    var mg = median(gaps), F = FREQS.filter(function (q) { return Math.abs(mg - q.days) <= q.tol && xs.length >= q.min; })[0]; if (!F) return;
    /* every gap is on schedule, or exactly one cycle was skipped */
    if (!gaps.every(function (gp) { return Math.abs(gp - F.days) <= F.tol * 1.6 || Math.abs(gp - 2 * F.days) <= F.tol * 2.2; })) return;
    var amts = xs.map(function (x) { return +x.amt; }), base = amts.slice(0, -1), mb = median(base), la = amts[amts.length - 1], near = function (a) { return Math.abs(a - mb) <= Math.max(1.5, mb * 0.08); };
    if (!base.every(near)) return;
    var changed = !near(la); if (changed && !(xs.length >= 3 && Math.abs(la - mb) <= mb * 0.5)) return;
    var lx = xs[xs.length - 1], everyday = /Groceries|Eating out|Gas/.test(lx.cat || '');
    if (everyday && (xs.length < 4 || changed || !base.every(function (a) { return Math.abs(a - mb) < 0.02; }))) return; /* a habit, not a bill */
    if (daysBetween(lx.date, td) > F.days * 2.2 + 10) return; /* stopped a while ago */
    var ld = parseD(lx.date), next = F.f === 'm' ? ymd(clampDay(ld.getFullYear(), ld.getMonth() + 1, ld.getDate())) : F.f === 'q' ? ymd(clampDay(ld.getFullYear(), ld.getMonth() + 3, ld.getDate())) : F.f === 'y' ? ymd(clampDay(ld.getFullYear() + 1, ld.getMonth(), ld.getDate())) : addDays(lx.date, F.days);
    out.push({ key: k, name: spMerchant(lx), F: F, f: F.f, amt: r2(la), was: changed ? r2(mb) : null, up: changed && la > mb, last: lx.date, next: next, src: lx.src, cat: lx.cat || 'Other', n: xs.length, list: xs, perMo: r2(la * F.perMo), bill: billForKey(k) || billByAmount(la, lx.date, F.f), bank: !!lx.ext });
  });
  out.sort(function (a, b) { return b.perMo - a.perMo; });
  SMEMO = { k: memo, v: out }; return out;
}
function billFromRec(r) {
  var td = today(), ld = parseD(r.last), b = { id: uid(), name: r.name, amount: r.amt, account: srcName(r.src), mkey: r.key, off: false };
  if (r.f === 'm') { b.freq = 'm'; b.day = ld.getDate(); b.month = ''; }
  else if (r.f === 'y') { b.freq = 'y'; b.day = ld.getDate(); b.month = ld.getMonth() + 1; }
  else { var nx = r.next, g = 0; while (nx < td && g++ < 60) nx = r.f === 'q' ? ymd(clampDay(parseD(nx).getFullYear(), parseD(nx).getMonth() + 3, ld.getDate())) : addDays(nx, r.F.days); b.freq = 'c'; b.unit = r.f === 'q' ? 'm' : 'w'; b.n = r.f === 'q' ? 3 : r.f === '2w' ? 2 : 1; b.next = nx; b.day = ''; b.month = ''; }
  return b;
}
/* paychecks, read from deposits your bank shows */
function payGuess() {
  if (typeof BANK === 'undefined' || !BANK.data || !BANK.data.accounts) return null;
  var mp = BANK.map(), g = {};
  BANK.data.accounts.forEach(function (a) { var t = mp[a.id]; if (!t || t.indexOf('a:') !== 0) return; var ac = byId(S.accounts, t.slice(2)); if (!ac || ac.kind !== 'spend') return;
    (a.txns || []).forEach(function (x) { if (!(x.amt >= 200) || /transfer|xfer|zelle|venmo|cash app|savings|refund|atm|mobile deposit|reversal/i.test(x.desc)) return; var k = String(x.desc).toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 2).join(' '); (g[k] = g[k] || []).push(x); }); });
  var best = null;
  Object.keys(g).forEach(function (k) {
    var xs = g[k].slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }); if (xs.length < 2) return;
    var gaps = []; for (var i = 1; i < xs.length; i++) gaps.push(daysBetween(xs[i - 1].date, xs[i].date));
    var mg = median(gaps), every = mg >= 6 && mg <= 8 ? 7 : mg >= 13 && mg <= 16 ? 14 : mg >= 28 && mg <= 32 ? 30 : 0, m = median(xs.map(function (x) { return x.amt; }));
    if (!every || !xs.every(function (x) { return Math.abs(x.amt - m) <= m * 0.15; })) return;
    var last = xs[xs.length - 1].date, next = last, td = today(), n = 0; while (next < td && n++ < 20) next = every === 30 ? ymd(clampDay(parseD(next).getFullYear(), parseD(next).getMonth() + 1, parseD(last).getDate())) : addDays(next, every);
    if (!best || xs.length > best.n) best = { amt: r2(m), every: every, next: next, n: xs.length, last: last };
  });
  return best;
}
function smartOff(k) { return !!((S.profile.smartOff || {})[k]); }
/* everything worth a look, most urgent first. Each: { key, tone, icon, title, text, btn, run, rec } */
function smartItems() {
  var out = [], td = today(), recs = recurring(), tx = S.txns || [], bf = typeof bankFrom === 'function' ? bankFrom() : null;
  var add = function (o) { if (!smartOff(o.key)) out.push(o); };
  var fresh = typeof BANK !== 'undefined' && BANK.on() && BANK.data && BANK.data.at && Date.now() - Date.parse(BANK.data.at) < 3 * 86400000;
  var cancelled = S.profile.cancelled || {};
  /* anything you marked cancelled that charged again, on schedule or not */
  Object.keys(cancelled).forEach(function (k) { var again = tx.filter(function (x) { return x.note && x.date > cancelled[k] && mkey(x) === k; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; })[0]; if (again) add({ key: 'again:' + k + again.date, tone: 'warn', icon: 'bell', title: spMerchant(again) + ' charged you after you cancelled', text: money(+again.amt, 1) + ' on ' + shortDate(again.date) + ' (' + srcName(again.src) + '). You marked it cancelled ' + shortDate(cancelled[k]) + '. Contact them, or dispute it with your card.', btn: 'Open the charge', run: function () { ACT.qaEdit({ id: again.id }); } }); });
  recs.forEach(function (r) {
    var b = r.bill;
    if (!b && !cancelled[r.key]) add({ key: 'rec:' + r.key, tone: 'todo', icon: 'receipt', title: r.name + ' repeats ' + r.F.label + ' and isn’t in Bills', text: money(r.amt, 1) + ' ' + r.F.every + (r.was ? ' (was ' + money(r.was, 1) + ')' : '') + ', ' + r.n + ' times, last on ' + shortDate(r.last) + '. Add it so your limit and forecast count it.', btn: 'Add to Bills', run: function () { S.bills.push(billFromRec(r)); save(); toast(r.name + ' added to Bills'); }, rec: r });
    if (b && !b.off && Math.abs((+b.amount || 0) - r.amt) > Math.max(0.5, r.amt * 0.02)) add({ key: 'amt:' + r.key + r.amt, tone: r.amt > +b.amount ? 'warn' : 'info', icon: 'trend', title: r.name + (r.amt > +b.amount ? ' went up' : ' went down') + ': ' + money(+b.amount, 1) + ' → ' + money(r.amt, 1), text: 'Charged ' + money(r.amt, 1) + ' on ' + shortDate(r.last) + '. Your bill still says ' + money(+b.amount, 1) + (r.amt > +b.amount ? '. That’s ' + money((r.amt - b.amount) * r.F.perMo * 12) + ' more a year.' : '.'), btn: 'Update the bill', run: function () { b.amount = r.amt; if (!b.mkey) b.mkey = r.key; save(); toast('Bill updated to ' + money(r.amt, 1)); }, rec: r });
    var grace = { w: 3, '2w': 4, m: 6, q: 10, y: 15 }[r.f];
    if (fresh && r.bank && !cancelled[r.key] && (b ? !b.off : r.n >= 3) && td > addDays(r.next, grace) && td < addDays(r.next, Math.round(r.F.days * 1.2))) add({ key: 'miss:' + r.key + r.next, tone: 'info', icon: 'calendar', title: 'No ' + r.name + ' charge yet', text: 'It usually comes around ' + shortDate(r.next) + '. The last one was ' + shortDate(r.last) + '. Cancelled, moved to another card, or just late?', btn: b ? 'Pause the bill' : 'See the charges', run: function () { if (b) { b.off = true; save(); toast(b.name + ' paused'); } else subSheet(r.key); }, rec: r });
    var soon = daysBetween(td, r.next);
    if ((r.f === 'y' || r.f === 'q') && soon >= 0 && soon <= 14) add({ key: 'renew:' + r.key + r.next, tone: 'info', icon: 'calendar', title: r.name + ' renews around ' + shortDate(r.next), text: money(r.amt, 1) + ' ' + r.F.every + '. If you don’t use it, now is the time to cancel.', btn: 'Details', run: function () { subSheet(r.key); }, rec: r });
  });
  /* charged twice */
  var recent = tx.filter(function (x) { return x.ext && x.date >= addDays(td, -10) && +x.amt >= 5; }), used = {};
  recent.forEach(function (x) { if (used[x.id]) return; var tw = recent.filter(function (y) { return y !== x && !used[y.id] && mkey(y) === mkey(x) && Math.abs(y.amt - x.amt) < 0.005 && Math.abs(daysBetween(x.date, y.date)) <= 1; })[0]; if (!tw) return; used[x.id] = used[tw.id] = 1;
    add({ key: 'dup:' + [x.id, tw.id].sort().join(), tone: 'warn', icon: 'bell', title: 'Charged twice? ' + spMerchant(x) + ' ' + money(+x.amt, 1), text: 'Two charges for the same amount on ' + shortDate(x.date) + (tw.date !== x.date ? ' and ' + shortDate(tw.date) : '') + ' (' + srcName(x.src) + '). If only one is right, call the store or dispute it with the card.', btn: 'See them', run: function () { SPV = { range: 'month', src: 'all', cat: '', more: 0 }; VIEW = 'spending'; render(); } }); });
  /* much bigger than usual at a place you go often */
  tx.filter(function (x) { return x.ext && x.date >= addDays(td, -10); }).forEach(function (x) { var k = mkey(x), prior = tx.filter(function (y) { return y.date < x.date && mkey(y) === k; }).map(function (y) { return +y.amt; }); if (prior.length < 4) return; var m = median(prior); if (x.amt >= m * 2.5 && x.amt - m >= 40) add({ key: 'big:' + x.id, tone: 'info', icon: 'spark', title: spMerchant(x) + ': ' + money(+x.amt, 1) + ' is ' + (x.amt / m).toFixed(1) + '× your usual', text: 'You usually spend about ' + money(m, 1) + ' there. This was on ' + shortDate(x.date) + ' (' + srcName(x.src) + ').', btn: 'Open it', run: function () { ACT.qaEdit({ id: x.id }); } }); });
  /* a category already past last month's total */
  var ms = monthStart(td), lastS = addMonths(td, -1), dom = parseD(td).getDate(), dim = parseD(monthEnd(td)).getDate();
  if (bf && bf <= lastS && dom <= 24) { var cur = byKey(spendIn(ms, td), function (x) { return x.cat || 'Other'; }), prev = byKey(spendIn(lastS, monthEnd(lastS)), function (x) { return x.cat || 'Other'; });
    Object.keys(cur).forEach(function (c) { if (c !== 'Other' && prev[c] >= 100 && cur[c] > prev[c]) add({ key: 'pace:' + c + ms, tone: 'info', icon: 'trend', title: c + ' already passed last month', text: money(cur[c]) + ' so far vs ' + money(prev[c]) + ' for all of ' + MONTHS[parseD(lastS).getMonth()] + ', with ' + (dim - dom) + ' days left.', btn: 'See ' + c.toLowerCase(), run: function () { SPV = { range: 'month', src: 'all', cat: c, more: 0 }; VIEW = 'spending'; render(); } }); }); }
  /* a card about to report a high balance */
  S.cards.forEach(function (c) { if (c.off || !(+c.limit > 0) || !c.stmtDay) return; var close = cardCloseOnOrAfter(c, td), dd = daysBetween(td, close), bal = cardBal(c), u = bal / c.limit; if (dd < 0 || dd > 5 || u < 0.3) return; var pay = Math.ceil((bal - c.limit * 0.29) / 10) * 10;
    add({ key: 'util:' + c.id + close, tone: 'todo', icon: 'card', title: c.name + ' closes ' + (dd === 0 ? 'today' : dd === 1 ? 'tomorrow' : DOW[parseD(close).getDay()]) + ' at ' + Math.round(u * 100) + '% of its limit', text: 'The balance on closing day is what gets reported. Paying ' + money(pay) + ' before then reports under 30%, which helps your score.', btn: 'Open Cards', run: function () { VIEW = 'cards'; render(); } }); });
  /* payday from your deposits */
  var pg = payGuess(), p = S.profile.pay || {};
  if (pg) { var lab = { 7: 'every week', 14: 'every 2 weeks', 30: 'every month' }[pg.every];
    if (!(+p.amt > 0)) add({ key: 'pay:new', tone: 'todo', icon: 'piggy', title: 'Looks like you’re paid about ' + money(pg.amt) + ' ' + lab, text: pg.n + ' matching deposits, the last on ' + shortDate(pg.last) + '. Next one around ' + shortDate(pg.next) + '.', btn: 'Use this', run: function () { S.profile.pay = { amt: pg.amt, every: pg.every, next: pg.next, auto: p.auto }; save(); toast('Payday set'); } });
    else if (pg.n >= 3 && pg.amt < Math.min(+p.amt, netPay(p.amt)) * 0.94) add({ key: 'pay:low' + Math.round(pg.amt), tone: 'info', icon: 'piggy', title: 'Your paychecks have been less than your setting', text: 'Recent deposits are about ' + money(pg.amt) + '. Your payday setting says ' + money(+p.amt) + ', so the forecast and your limit may be too high. Lower it if your pay dropped.', btn: 'Review payday', run: function () { ACT.payEdit(); } }); }
  /* brand-new subscriptions and small "trial" charges (only once there's enough history to know they're new) */
  if (bf && bf <= addDays(td, -60)) { var firsts = {}; tx.forEach(function (x) { if (!x.note) return; var k = mkey(x); if (!firsts[k] || x.date < firsts[k].date) firsts[k] = x; });
    Object.keys(firsts).forEach(function (k) { var x = firsts[k]; if (!x.ext || x.date < addDays(td, -21) || billForKey(k) || recs.some(function (r) { return r.key === k; })) return; var n = tx.filter(function (y) { return mkey(y) === k; }).length;
      if (SUBRX.test(k) && n === 1) add({ key: 'newsub:' + k, tone: 'todo', icon: 'receipt', title: 'New subscription? ' + spMerchant(x) + ' ' + money(+x.amt, 1), text: 'First charge on ' + shortDate(x.date) + ' (' + srcName(x.src) + '). If it repeats monthly, add it to Bills now.', btn: 'Add to Bills', run: function () { S.bills.push({ id: uid(), name: spMerchant(x), amount: +x.amt, freq: 'm', day: parseD(x.date).getDate(), month: '', account: srcName(x.src), mkey: k, off: false }); save(); toast(spMerchant(x) + ' added to Bills'); } });
      else if (+x.amt <= 1.5 && n === 1 && !/Groceries|Eating out|Gas/.test(x.cat || '')) add({ key: 'trial:' + k, tone: 'info', icon: 'bell', title: 'Possible free trial: ' + spMerchant(x), text: 'A ' + money(+x.amt, 1) + ' charge on ' + shortDate(x.date) + ' from a place you haven’t paid before. Small first charges often turn into a full price later.', btn: 'How to cancel', run: function () { window.open(cancelUrl(spMerchant(x)), '_blank', 'noopener'); } }); }); }
  var rank = { warn: 0, todo: 1, info: 2 }; out.sort(function (a, b) { return rank[a.tone] - rank[b.tone]; });
  return out;
}
var SMARTC = [];
function cancelUrl(name) { return 'https://www.google.com/search?q=' + encodeURIComponent('how to cancel ' + name + ' subscription'); }
function smartRow(it, i) { return '<div class="glass pad smartcard ' + it.tone + '"><div class="flex" style="flex-wrap:nowrap;align-items:flex-start;gap:12px"><span class="tp-tile">' + TP.svg(it.icon) + '</span><span class="tp-t"><b>' + esc(it.title) + '</b><span>' + esc(it.text) + '</span></span></div><div class="flex mt"><button class="tp-btn tp-sm" data-act="smartRun" data-i="' + i + '">' + esc(it.btn) + '</button>' + (it.rec && !/^(Details|See the charges)$/.test(it.btn) ? '<button class="tp-btn tp-ghost tp-sm" data-act="subOpen" data-a="' + esc(it.rec.key) + '">Details</button>' : '') + (typeof CLOUD !== 'undefined' && CLOUD.on() ? '<button class="tp-btn tp-ghost tp-sm" data-act="goAsk" data-a="' + esc('Tally noticed: ' + it.title + '. What should I do about it?') + '">Ask Tally</button>' : '') + '<button class="tp-btn tp-ghost tp-sm" data-act="smartHide" data-i="' + i + '">Dismiss</button></div></div>'; }
function smartPage() {
  var items = SMARTC = smartItems(), recs = recurring(), h = topBar('Smart', 'What Tally noticed', 'home');
  h += '<div class="tp-sect"><span>Worth a look' + (items.length ? ' · ' + items.length : '') + '</span></div>' + (items.length ? items.map(smartRow).join('') : '<div class="glass"><div class="empty">Nothing right now. Tally keeps watching for new bills, price changes, double charges, and more.</div></div>');
  var tot = recs.reduce(function (t, r) { return t + r.perMo; }, 0);
  h += '<div class="tp-sect"><span>Recurring charges</span><span class="sp"></span><span class="small muted">' + (recs.length ? money(tot) + '/mo · ' + money(tot * 12) + '/yr' : '') + '</span></div><div class="glass">' + (recs.length ? recs.map(function (r) {
    var off = (S.profile.cancelled || {})[r.key];
    return '<button class="tp-row" data-act="subOpen" data-a="' + esc(r.key) + '"><span class="tp-tile">' + TP.svg('receipt') + '</span><span class="tp-t"><b>' + esc(r.name) + '</b><span>' + esc(r.F.label + ' · ' + (off ? 'marked cancelled' : 'next around ' + shortDate(r.next)) + ' · ' + (r.bill ? 'in Bills' : 'not in Bills')) + '</span></span><span class="amt">' + money(r.amt, 1) + '</span></button>'; }).join('') : '<div class="empty">No repeating charges found yet. Tally needs to see a charge at least twice. Bringing in older bank history (Settings › Bank connection) helps.</div>') + '</div>';
  var rules = Object.keys(S.profile.catRules || {}).length, hid = Object.keys(S.profile.smartOff || {}).length;
  h += '<div class="tp-sect"><span>How this works</span></div><div class="glass pad"><p class="small" style="margin-top:0">All of this is worked out on your phone from your purchases. Nothing is sent anywhere.</p><ul class="small muted" style="margin:0;padding-left:18px"><li>Charges that repeat on a schedule become bill suggestions.</li><li>Price changes, missing charges, double charges, and unusually big ones get flagged.</li><li>Change a purchase’s category once and Tally uses it for that place from then on' + (rules ? ' (' + rules + ' learned so far)' : '') + '.</li></ul>' + (hid ? '<button class="tp-btn tp-ghost tp-sm mt" data-act="smartReset">Bring back ' + hid + ' dismissed</button>' : '') + '</div>';
  return h;
}
PAGES.smart = smartPage;
/* one recurring charge: its history, add or update the bill, help cancelling */
function subSheet(k) {
  var r = recurring().filter(function (x) { return x.key === k; })[0]; if (!r) { toast('That one isn’t repeating anymore'); return; }
  var off = (S.profile.cancelled || {})[k], apple = /apple/.test(k);
  sheet(sxHead(r.name) + '<div class="kv"><span>Charge</span><b>' + money(r.amt, 1) + ' ' + r.F.every + '</b></div><div class="kv"><span>Per year</span><b>' + money(r.perMo * 12) + '</b></div><div class="kv"><span>Paid with</span><b>' + esc(srcName(r.src)) + '</b></div><div class="kv"><span>Next expected</span><b>' + shortDate(r.next) + '</b></div>' +
    '<label class="tp-label">Recent charges</label><div class="small">' + r.list.slice(-6).reverse().map(function (x) { return '<div class="kv"><span>' + shortDate(x.date) + ' ' + parseD(x.date).getFullYear() + '</span><b>' + money(+x.amt, 1) + '</b></div>'; }).join('') + '</div>' +
    '<div class="flex mt">' + (r.bill ? '<button class="tp-btn tp-ghost tp-sm" data-act="billEdit" data-id="' + r.bill.id + '">Open the bill</button>' : '<button class="tp-btn tp-sm" data-act="subAdd" data-a="' + esc(k) + '">Add to Bills</button>') + '</div>' +
    '<div class="tp-sect"><span>Want to cancel it?</span></div><p class="small muted" style="margin-top:0">' + (apple ? 'This is billed through Apple. On your iPhone: Settings › your name › Subscriptions. ' : '') + 'Tally can’t cancel for you, but it can get you there and watch that it sticks.</p>' +
    '<div class="flex"><a class="tp-btn tp-ghost tp-sm" style="text-decoration:none" target="_blank" rel="noopener" href="' + esc(cancelUrl(r.name)) + '">Find how to cancel</a><button class="tp-btn tp-ghost tp-sm" data-act="subMsg" data-a="' + esc(k) + '">Copy a cancellation message</button></div>' +
    '<div class="acts">' + (off ? '<button class="tp-btn tp-ghost" data-act="subUncancel" data-a="' + esc(k) + '">Not cancelled after all</button>' : '<button class="tp-btn" data-act="subCancelled" data-a="' + esc(k) + '">I cancelled it</button>') + '</div>');
}
ACT.goSmart = function () { VIEW = 'smart'; render(); };
ACT.smartRun = function (d) { var it = SMARTC[+d.i]; if (it) { it.run(); if (VIEW === 'smart' && !document.getElementById('sheet')) rerender(); } };
ACT.smartHide = function (d) { var it = SMARTC[+d.i]; if (!it) return; S.profile.smartOff = S.profile.smartOff || {}; S.profile.smartOff[it.key] = today(); render._keep = true; save(); };
ACT.smartReset = function () { S.profile.smartOff = {}; render._keep = true; save(); };
ACT.subOpen = function (d) { subSheet(d.a); };
ACT.subAdd = function (d) { var r = recurring().filter(function (x) { return x.key === d.a; })[0]; if (!r) return; S.bills.push(billFromRec(r)); closeSheet(); render._keep = true; save(); toast(r.name + ' added to Bills'); };
ACT.subMsg = function (d) { var r = recurring().filter(function (x) { return x.key === d.a; })[0]; if (!r) return; var m = 'Hello,\n\nPlease cancel my ' + r.name + ' subscription effective immediately and stop all future charges. Please confirm the cancellation by email.\n\nThe most recent charge was ' + money(r.amt, 1) + ' on ' + longDate(r.last) + '.\n\nThank you.'; var ok = function () { toast('Copied. Paste it into their chat or an email.'); }; if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(m).then(ok, function () { prompt('Copy this message', m); }); else prompt('Copy this message', m); };
ACT.subCancelled = function (d) { var r = recurring().filter(function (x) { return x.key === d.a; })[0]; S.profile.cancelled = S.profile.cancelled || {}; S.profile.cancelled[d.a] = today(); if (r && r.bill) r.bill.off = true; closeSheet(); render._keep = true; save(); toast('Marked cancelled' + (r && r.bill ? ' and the bill is paused' : '') + '. Tally will flag it if it charges again.'); };
ACT.subUncancel = function (d) { if (S.profile.cancelled) delete S.profile.cancelled[d.a]; closeSheet(); render._keep = true; save(); };

/* ---------- categories you correct are remembered per place ---------- */
function learnCat(x) {
  var k = mkey(x); if (!x.note || k.length < 3) return 0;
  S.profile.catRules = S.profile.catRules || {}; S.profile.catRules[k] = x.cat; x.catSet = true;
  var n = 0; (S.txns || []).forEach(function (t) { if (t !== x && !t.catSet && t.note && mkey(t) === k && t.cat !== x.cat) { t.cat = x.cat; n++; } });
  return n;
}
var _qaSave4 = ACT.qaSave;
ACT.qaSave = function () {
  var id = QA && QA.id, old = id ? ((S.txns || []).filter(function (t) { return t.id === id; })[0] || {}).cat : null;
  _qaSave4.apply(this, arguments);
  if (!id || QA) return; /* a new purchase, or the form didn't save */
  var x = (S.txns || []).filter(function (t) { return t.id === id; })[0]; if (!x || !x.note || x.cat === old) return;
  var n = learnCat(x); render._keep = true; save();
  $all('.toast').forEach(function (t) { t.remove(); }); toast('Saved. ' + (n ? n + ' other ' + spMerchant(x) + ' purchase' + (n > 1 ? 's are' : ' is') + ' now ' + x.cat + ' too, and' : 'From now on,') + ' new ones will be ' + x.cat + '.');
};
var _guessCat4 = guessCat;
guessCat = function (desc) { var r = (S.profile.catRules || {})[mkey({ note: cleanDesc(desc) })]; return r || _guessCat4(desc); };

/* ---------- where it shows up ---------- */
var _home4 = PAGES.home;
PAGES.home = function () {
  var h = _home4(), items = smartItems();
  if (!items.length) return h;
  var card = '<div class="tp-sect"><span>Tally noticed · ' + items.length + '</span><span class="sp"></span><button data-act="goSmart">See all</button></div><div class="glass tp-rise">' + items.slice(0, 3).map(function (it) { return '<button class="tp-row" data-act="goSmart"><span class="tp-tile' + (it.tone === 'warn' ? ' cd-due' : '') + '">' + TP.svg(it.icon) + '</span><span class="tp-t"><b>' + esc(it.title) + '</b><span>' + esc(it.text) + '</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>'; }).join('') + '</div>';
  var at = h.indexOf('<div class="tp-sect"><span>Checking forecast</span>'); return at >= 0 ? h.slice(0, at) + card + h.slice(at) : h + card;
};
/* the Bills page: the base list (app2), then a repeating-charges row, the month-by-month plan and one-time money */
var _billsBase = PAGES.bills;
PAGES.bills = function () {
  var h = _billsBase(), recs = recurring(), miss = recs.filter(function (r) { return !r.bill && !(S.profile.cancelled || {})[r.key] && !smartOff('rec:' + r.key); });
  var put = function (html) { var at = h.indexOf('<div class="tp-sect"><span>Your bills</span>'); h = at >= 0 ? h.slice(0, at) + html + h.slice(at) : h + html; };
  if (recs.length) {
    var row = '<button class="glass tp-row cta star" data-act="goSmart"><span class="tp-tile">' + TP.svg('spark') + '</span><span class="tp-t"><b>' + (miss.length ? miss.length + ' repeating charge' + (miss.length > 1 ? 's' : '') + ' not in Bills yet' : recs.length + ' recurring charges tracked') + '</b><span>' + esc(miss.length ? miss.slice(0, 3).map(function (r) { return r.name + ' ' + money(r.amt, 1); }).join(' · ') : 'Price changes and missed charges get flagged') + '</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>';
    var at0 = h.indexOf('<div class="tp-sect">'); h = at0 >= 0 ? h.slice(0, at0) + row + h.slice(at0) : h + row;
  }
  var pl = billPlanner(); if (pl) put(pl);
  put(onceSection());
  return h;
};

/* ---------- Ask Tally: chat about your own money, answered by Claude through your account's server ---------- */
var LS_CHAT = 'tally.chat';
var CHAT = lsGet(LS_CHAT) || { msgs: [] }; CHAT.busy = false;
function chatKeep() { CHAT.msgs = CHAT.msgs.slice(-40); lsSet(LS_CHAT, { msgs: CHAT.msgs, left: CHAT.left }); }
/* what the assistant gets to see: a summary of this person's numbers, built on the phone */
function aiContext() {
  var td = today(), p = S.profile.pay || {}, L = spendLimit(), st = safeToSpend(), tx = S.txns || [], au = autoSave();
  var cut = function (o) { Object.keys(o).forEach(function (k) { o[k] = Math.round(o[k]); }); return o; }, months = {};
  monthsBack(td, 4).forEach(function (m) { months[m.slice(0, 7)] = cut(byKey(spendIn(m, m === monthStart(td) ? td : monthEnd(m)), function (x) { return x.cat || 'Other'; })); });
  var places = byKey(spendIn(addDays(td, -90), td), function (x) { return spMerchant(x); }), low = lastSnap() ? runway(30).low : null;
  var ctx = {
    name: S.profile.name, today: td, weekStartsOn: DOW[+S.profile.weekStart || 0],
    pay: +p.amt > 0 ? { perPaycheck: +p.amt, how_often: payLabel(p), next: nextPayday(td), autoSavedPerPaycheck: au ? autoSaveOf(p.amt) + ' to ' + au.name : 0 } : 'not set',
    otherIncome: (S.incomes || []).map(function (x) { return { name: x.name, amount: +x.amount, every: billEveryLabel(x), day: x.day || '', paused: !!x.off }; }),
    settings: { forecastWeeklySpend: +((S.profile.fc || {}).week) || 'automatic', spendingLimitPerWeek: +((S.profile.limit || {}).week) || 'automatic' },
    spendingLimit: L.ok ? { perWeek: Math.round(L.week), perMonth: Math.round(L.month), setByUser: !!L.custom, takeHomePerMonth: Math.round(L.inc), billsPerMonth: Math.round(L.bills), goalsPerMonth: L.goals } : { none: true, takeHomePerMonth: Math.round(L.inc), billsPerMonth: Math.round(L.bills), goalsPerMonth: L.goals, shortBy: Math.round(-L.autoLimit) },
    spentNotCountingBills: { thisWeek: sumAmt(everyday(weekStartOf(td), td)), thisMonth: sumAmt(everyday(monthStart(td), td)) },
    beforeNextPayday: { until: st.end, checkingNow: st.cash, payComing: st.pays, billsAndCardPaymentsDue: st.due.total, spare: st.room, due: st.due.list.map(function (x) { return { what: x.e.title, date: x.e.date, amount: x.amt }; }) },
    lowestCheckingNext30Days: low ? { amount: low.y, date: low.d } : null,
    accounts: S.accounts.filter(function (a) { return !a.closed; }).map(function (a) { return { name: a.name, bankLinked: bankFed('a:' + a.id), type: { spend: 'checking/spending', save: 'savings', invest: 'investing', retire: 'retirement', loan: 'loan (balance is the amount still owed)' }[a.kind] || a.kind, balance: acctBal(a.id), cushion: +a.floor || 0 }; }),
    cards: S.cards.filter(function (c) { return !c.off; }).map(function (c) { return { name: c.name, balance: cardBal(c), limit: +c.limit || 'none', statementClosesDay: c.stmtDay || '', dueDay: c.dueDay || '', earns: c.perk || '', fixedMonthlyPayment: +c.fixedPay || 0, minimumPayment: +c.minPay || '', aprPercent: +c.apr || '' }; }),
    bills: S.bills.map(function (b) { return { name: b.name, amount: billAmtOn(b, today()), every: billEveryLabel(b), day: b.day || b.next || '', paidFrom: b.account || '', paused: !!b.off, starts: b.start || undefined, lastPayment: b.end || undefined, amountChanges: billChanges(b).length ? billChanges(b) : undefined }; }),
    goals: S.goals.map(function (g) { return { name: g.name, type: g.kind, target: +g.target, progress: g.kind === 'payoff' ? { stillOwed: goalOwed(g) } : { saved: goalNow(g) }, targetDate: g.due || '', setMonthly: +g.monthly || 0, summary: goalLine(g) }; }),
    recurringCharges: recurring().map(function (r) { return { name: r.name, amount: r.amt, every: r.F.label, next: r.next, perYear: Math.round(r.perMo * 12), inBills: !!r.bill, paidWith: srcName(r.src) }; }),
    tallyNoticed: smartItems().slice(0, 12).map(function (i) { return i.title + '. ' + i.text; }),
    spendingByMonthAndCategory: months,
    topPlacesLast90Days: Object.keys(places).sort(function (a, b) { return places[b] - places[a]; }).slice(0, 12).map(function (k) { return { place: k, total: Math.round(places[k]) }; }),
    recentPurchases: tx.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 40).map(function (x) { return { date: x.date, amount: +x.amt, place: spMerchant(x), category: x.cat || 'Other', paidWith: srcName(x.src) }; }),
    purchasesFromBankSince: bankFrom() || 'no bank connected'
  };
  var sc = scoreSnaps(); if (sc.length) ctx.creditScore = { score: sc[sc.length - 1].score, date: sc[sc.length - 1].date };
  if (typeof SH !== 'undefined' && SH.on() && SH.doc && shLive('people').length) { var net = shNet(), th = shThem();
    ctx.together = { partner: th.name, balance: Math.abs(net) < 0.5 ? 'all square' : net > 0 ? th.name + ' owes me ' + money(net, 1) : 'I owe ' + th.name + ' ' + money(-net, 1), sharedBills: shLive('bills').map(function (b) { return { name: b.name, amount: +b.amt, usuallyPaidBy: shPerson(b.payer).name, split: b.split }; }),
      sharedGoals: shLive('goals').map(function (g) { return { name: g.name, target: +g.target, saved: sumAmt(shLive('contrib').filter(function (c) { return c.goal === g.id; })) }; }),
      shoppingList: shLive('shop').filter(function (x) { return !x.got; }).map(function (x) { return x.name; }), todos: shLive('todo').filter(function (x) { return !x.done; }).map(function (x) { return x.text + (x.due ? ' (by ' + x.due + ')' : ''); }),
      comingUp: shLive('plans').filter(function (x) { return x.date >= td; }).slice(0, 12).map(function (x) { return x.date + ' ' + x.title; }), songs: (shLive('songs') || []).map(function (x) { return x.title; }) }; }
  return ctx;
}
/* the answer comes back as light markdown: bold, lists, small tables, links */
function mdFmt(x) { return x.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>'); }
function mdUrlOk(u) { return /^https?:\/\//i.test(u) && !/["'<>(]|&quot;|&#39;|&lt;|&gt;/.test(u); }
function mdLite(t) {
  /* one pass over the escaped text: each [text](url) or bare url becomes a link once and is never scanned again;
     a url holding a quote, < > or ( stays plain text; bold and code only touch the text between links */
  var inl = function (s) {
    var e = esc(s), re = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(^|[\s(])(https?:\/\/[^\s<)]+)/g, out = '', last = 0, m;
    while ((m = re.exec(e))) {
      var md = m[2] != null, url = md ? m[2] : m[4], pre = md ? '' : m[3];
      out += mdFmt(e.slice(last, m.index)) + pre;
      out += mdUrlOk(url) ? '<a href="' + url + '" target="_blank" rel="noopener">' + mdFmt(md ? m[1] : url) + '</a>' : mdFmt(m[0].slice(pre.length));
      last = re.lastIndex;
    }
    return out + mdFmt(e.slice(last));
  };
  var out = '', list = '', tbl = [], lines = String(t || '').split('\n');
  var flush = function () { if (list) { out += '<' + list + '>' + flush.items + '</' + list + '>'; list = ''; flush.items = ''; } if (tbl.length) { out += '<div class="aitbl"><table>' + tbl.map(function (r, i) { return '<tr>' + r.map(function (c) { return (i ? '<td>' : '<th>') + inl(c) + (i ? '</td>' : '</th>'); }).join('') + '</tr>'; }).join('') + '</table></div>'; tbl = []; } };
  flush.items = '';
  lines.forEach(function (ln) {
    var s = ln.trim(), m;
    if (/^\|.*\|$/.test(s)) { if (list) flush(); if (!/^\|[\s:|-]+\|$/.test(s)) tbl.push(s.slice(1, -1).split('|').map(function (c) { return c.trim(); })); return; }
    if ((m = /^[-*•]\s+(.*)$/.exec(s))) { if (list !== 'ul' || tbl.length) flush(); list = 'ul'; flush.items += '<li>' + inl(m[1]) + '</li>'; return; }
    if ((m = /^\d+[.)]\s+(.*)$/.exec(s))) { if (list !== 'ol' || tbl.length) flush(); list = 'ol'; flush.items += '<li>' + inl(m[1]) + '</li>'; return; }
    flush(); if (!s) return;
    if ((m = /^#{1,4}\s+(.*)$/.exec(s))) out += '<p><b>' + inl(m[1]) + '</b></p>'; else out += '<p>' + inl(s) + '</p>';
  });
  flush(); return out;
}
var ASK_IDEAS = ['How am I doing this month?', 'Can I afford a $300 purchase this week?', 'Where can I cut back?', 'What’s the fastest way to pay off my cards?', 'Which subscriptions could I cancel?'];
function askPage() {
  var h = topBar('Ask Tally', 'Answers from your own numbers', 'home');
  if (!CLOUD.on()) return h + '<div class="glass pad"><b>Sign in first</b><p class="small muted mb0">The assistant runs through your Tally account. Settings › Your account.</p><button class="tp-btn tp-sm mt" data-act="go" data-a="settings">Go to Settings</button></div>';
  if (!S.profile.aiOk) return h + '<div class="glass hero tp-rise"><span class="label">Ask Tally</span><div class="disp" style="font-size:24px;font-weight:700;line-height:1.25;margin:6px 0 8px">Ask anything about your money.</div><div class="heroSub">“Can I afford it?” “Where did October go?” “How do I cancel this?”</div></div>' +
    '<div class="glass pad"><b>Before you start</b><ul class="small" style="padding-left:18px;margin:8px 0 12px"><li>Your question and a summary of your Tally numbers (balances, bills, goals, recent purchases) go to Claude, an AI made by Anthropic, to write the answer.</li><li>Only your own numbers, plus what’s in Together. Nothing is posted or shared with anyone else.</li><li>It explains and suggests. It isn’t a licensed financial advisor, and it can get things wrong, so check anything important.</li></ul><button class="tp-btn tp-block" data-act="askOk">Turn it on</button></div>';
  h += '<div class="chat">' + (CHAT.msgs.length ? CHAT.msgs.map(function (m, mi) {
    if (m.role === 'user') return '<div class="bub me">' + esc(m.content) + '</div>';
    return '<div class="bub ai' + (m.err ? ' err' : '') + '">' + mdLite(m.content) + (m.sources && m.sources.length ? '<div class="srcs">Sources: ' + m.sources.map(function (s2) { return '<a href="' + esc(s2.url) + '" target="_blank" rel="noopener">' + esc(s2.title) + '</a>'; }).join(' · ') + '</div>' : '') + askActBtns(m, mi) + '</div>';
  }).join('') : '<div class="glass pad"><b>Try one</b><div class="chips" style="margin-top:10px">' + ASK_IDEAS.map(function (q) { return '<button class="chip" data-act="askChip" data-a="' + esc(q) + '">' + esc(q) + '</button>'; }).join('') + '</div></div>') +
    (CHAT.busy ? '<div class="bub ai think"><i></i><i></i><i></i></div>' : '') + '</div>';
  h += '<div class="askbar"><input class="tp-input" id="ask_q" placeholder="Ask about your money" autocomplete="off" enterkeyhint="send" aria-label="Your question"' + (CHAT.busy ? ' disabled' : '') + '><button class="tp-btn" data-act="askSend"' + (CHAT.busy ? ' disabled' : '') + '>Send</button></div>';
  h += '<div class="flex" style="justify-content:space-between;margin-top:8px"><span class="small muted">' + (CHAT.left != null ? CHAT.left + ' question' + (CHAT.left === 1 ? '' : 's') + ' left today' : 'Checks your numbers and can look things up.') + '</span>' + (CHAT.msgs.length ? '<button class="chip" data-act="askClear">Clear chat</button>' : '') + '</div>';
  return h;
}
PAGES.ask = askPage;
function askGo(q) {
  q = String(q || '').trim(); if (!q || CHAT.busy) return;
  CHAT.msgs.push({ role: 'user', content: q }); CHAT.busy = true; chatKeep(); askPaint();
  var done = function (m) { CHAT.busy = false; CHAT.msgs.push(m); chatKeep(); if (VIEW === 'ask') askPaint(); else toast('Tally answered. Open Ask to read it.'); };
  CLOUD.fn('assistant', { messages: CHAT.msgs.filter(function (m) { return !m.err; }).slice(-12).map(function (m) { return { role: m.role, content: m.content + askActNote(m) }; }), context: aiContext() })
    .then(function (j) { if (j && j.left != null) CHAT.left = j.left; if (!j || !j.ok) return done({ role: 'assistant', content: (j && j.error) || 'Something went wrong. Try again.', err: true }); var pa = askActions(j.text); done({ role: 'assistant', content: pa.text, actions: pa.acts, sources: j.sources || [] }); })
    .catch(function (e) { done({ role: 'assistant', content: /Failed to fetch|Load failed|NetworkError/i.test(e.message) ? 'Couldn’t reach the server. Check your connection and try again.' : e.message || 'Something went wrong.', err: true }); });
}
function askPaint() { render._keep = true; render(); setTimeout(function () { window.scrollTo(0, document.documentElement.scrollHeight); var i = document.getElementById('ask_q'); if (i && !CHAT.busy && window.innerWidth > 700) i.focus(); }, 30); }
ACT.goAsk = function (d) { VIEW = 'ask'; render(); setTimeout(function () { window.scrollTo(0, document.documentElement.scrollHeight); }, 30); if (d && d.a && S.profile.aiOk && CLOUD.on()) askGo(d.a); };
ACT.askOk = function () { S.profile.aiOk = true; save(); };
ACT.askSend = function () { var i = document.getElementById('ask_q'); if (i) askGo(i.value); };
ACT.askChip = function (d) { askGo(d.a); };
ACT.askClear = function () { CHAT.msgs = []; CHAT.busy = false; chatKeep(); rerender(); };
document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'ask_q') { e.preventDefault(); ACT.askSend(); } });
/* Home: a way in, right under the spending card; each thing Tally noticed can be asked about */
var _home5 = PAGES.home;
PAGES.home = function () {
  var h = _home5(); if (!CLOUD.on()) return h;
  var row = '<button class="glass tp-row cta star askrow" data-act="goAsk"><span class="tp-tile">' + TP.svg('spark') + '</span><span class="tp-t"><b>Ask Tally</b><span>“Can I afford it?” “Where can I cut back?”</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>';
  var at = h.indexOf('<details class="glass cashchk'); if (at < 0) at = h.indexOf('<div class="tp-sect"><span>Tally noticed'); if (at < 0) at = h.indexOf('<div class="tp-sect"><span>Checking forecast</span>');
  return at >= 0 ? h.slice(0, at) + row + h.slice(at) : h + row;
};

/* tap an account or card: its recent purchases. Settings moved to the gear. */
ACT.srcTx = function (d) {
  var src = d.a, isCard = src.indexOf('c:') === 0, o = isCard ? byId(S.cards, src.slice(2)) : byId(S.accounts, src.slice(2)); if (!o) return;
  var td = today(), list = (S.txns || []).filter(function (x) { return x.src === src; }).sort(function (a, b) { return (b.at || b.date) < (a.at || a.date) ? -1 : 1; }), mo = sumAmt(list.filter(function (x) { return x.date >= monthStart(td); }));
  var spendable = isCard || o.kind === 'spend' || o.kind === 'save';
  sheet(sxHead(o.name) + '<div class="kv"><span>' + (isCard ? 'Balance' : o.kind === 'loan' ? 'Still owed' : 'Balance now') + '</span><b>' + trendMark(isCard ? 'c' : 'a', o.id, isCard ? cardBal(o) : acctBal(o.id), isCard || o.kind === 'loan') + money(isCard ? cardBal(o) : acctBal(o.id), 1) + '</b></div>' + (function (t) { return t ? '<p class="small muted" style="margin:2px 0 8px;text-align:right">' + trendWords(t) + '</p>' : ''; })(balTrend(isCard ? 'c' : 'a', o.id, isCard ? cardBal(o) : acctBal(o.id))) + (spendable ? '<div class="kv"><span>Spent in ' + MONTHS[parseD(td).getMonth()] + '</span><b>' + money(mo, 1) + '</b></div>' : '') +
    '<label class="tp-label">Recent purchases</label>' + (list.length ? '<div class="glass">' + list.slice(0, 30).map(function (x) { return '<button class="tp-row" data-act="qaEdit" data-id="' + x.id + '">' + dateBox(x.date) + '<span class="tp-t"><b>' + esc(x.note || x.cat || 'Purchase') + '</b><span>' + esc(x.cat || 'Other') + (x.ext || x.bank ? ' · bank' : '') + (x.shared ? ' · <span class="togtag">Together</span>' : '') + '</span></span><span class="amt">' + money(+x.amt, 1) + '</span></button>'; }).join('') + '</div>' : '<p class="small muted">' + (spendable ? 'No purchases yet. They show up here from your bank, or when you log one with +.' : (o.kind === 'loan' ? 'This is a loan. Tally tracks what you still owe. Add its monthly payment under Bills so it shows on your calendar.' : 'Purchases don’t come out of this kind of account. Its balance history is on the chart above the list.')) + '</p>') +
    '<div class="acts">' + (list.length > 30 ? '<button class="tp-btn tp-ghost" data-act="srcAll" data-a="' + esc(src) + '">See all ' + list.length + '</button>' : list.length ? '<button class="tp-btn tp-ghost" data-act="srcAll" data-a="' + esc(src) + '">Open in Spending</button>' : '') + '<button class="tp-btn tp-ghost" data-act="' + (isCard ? 'cardEdit' : 'acctEdit') + '" data-id="' + o.id + '">Settings</button></div>');
};
ACT.srcAll = function (d) { closeSheet(); SPV = { range: 'm3', src: d.a, cat: '', more: 0 }; VIEW = 'spending'; render(); };

ACT.billDot = billDotTap;

/* ---------- interest, fees, and money in vs out (from the bank feed) ---------- */
var INTRX = /interest charge|purchase interest|interest charged|finance charge|cash advance interest|interest on (purchases|cash|balance)/i;
var FEERX = /late fee|late payment fee|annual (membership )?fee|membership fee|overdraft|nsf fee|insufficient funds|atm fee|atm surcharge|foreign trans|intl trans|international trans|service fee|service charge|maintenance fee|monthly fee|returned (payment|item)|cash advance fee|balance transfer fee|wire fee|paper statement/i;
var XFERRX = /transfer|xfer|from savings|to savings|from checking|to checking|round ?up|payment thank|payment received|credit card pmt|card payment|cash ?out|standard transfer|instant transfer/i;
/* money moved into investing isn't spending: it's still yours, in a different account */
var INVRX = /robinhood|fidelity|fid bkg|schwab|vanguard|webull|e\*?trade|etrade|coinbase|acorns|betterment|wealthfront|m1 finance|stash (capital|invest)|public\.com|sofi invest|merrill|td ameritrade|interactive brokers|ibkr|tastytrade|moomoo|kraken|gemini trust|equityzen|forge global|hiive|carta|angellist|titan invest|ally invest|treasurydirect|brokerage|securities/i;
function notSpendSrc(src) { var a = src && src.indexOf('a:') === 0 ? byId(S.accounts, src.slice(2)) : null; return !!(a && (a.kind === 'invest' || a.kind === 'retire')); }
function moveKeyOf(desc) { return mkey({ note: cleanDesc(desc) }); }
function isInvestMove(desc) { return INVRX.test(desc || '') || !!((S.profile.moveRules || {})[moveKeyOf(desc)]); }
function toMove(x, why) { S.moves = S.moves || []; S.moves.push({ id: 'm' + uid(), ext: x.ext || '', date: x.date, amt: +x.amt, src: x.src, note: x.note || 'Transfer', why: why || 'invest', cat: x.cat || '' }); }
/* purchases already in Spending that are really money going into investments */
function sweepMoves() {
  var n = 0, keep = []; (S.txns || []).forEach(function (x) {
    var buy = notSpendSrc(x.src), mv = !buy && !x.keepSpend && (x.ext || x.bank) && (INVRX.test(x.bankDesc || x.note || '') || (S.profile.moveRules || {})[mkey(x)]);
    if (buy || mv) { toMove(x, buy ? 'buy' : 'invest'); n++; } else keep.push(x);
  });
  if (n) S.txns = keep; return n;
}
var _bankSkip4 = bankSkip;
bankSkip = function (desc, src) { return isLoanSrc(src) || notSpendSrc(src) || isInvestMove(desc) || INTRX.test(desc || '') || FEERX.test(desc || '') || _bankSkip4(desc, src); }; /* loan activity is payments and interest, not purchases */
function bankExtras(d) {
  d = d || BANK.data; if (!d || !d.accounts) return 0;
  var mp = BANK.map(), haveC = {}, haveI = {}, n = 0; S.costs = S.costs || []; S.inflows = S.inflows || [];
  S.costs.forEach(function (x) { haveC[x.ext] = 1; }); S.inflows.forEach(function (x) { haveI[x.ext] = 1; });
  d.accounts.forEach(function (a) {
    var src = mp[a.id]; if (!src || src.indexOf('new:') === 0) return;
    var acct = src.indexOf('a:') === 0 ? byId(S.accounts, src.slice(2)) : null;
    (a.txns || []).forEach(function (t) {
      var key = a.id + ':' + t.id, desc = String(t.desc || '');
      if (t.amt < 0) {
        var kind = INTRX.test(desc) ? 'interest' : FEERX.test(desc) ? 'fee' : ''; if (!kind || haveC[key]) return;
        haveC[key] = 1; S.costs.push({ id: 'k' + uid(), ext: key, date: t.date, amt: r2(-t.amt), src: src, kind: kind, note: cleanDesc(desc) }); n++;
      } else if (t.amt > 0 && acct && (acct.kind === 'spend' || acct.kind === 'save') && !haveI[key] && (!XFERRX.test(desc) || P2PRX.test(desc))) {
        haveI[key] = 1; var inf0 = { id: 'i' + uid(), ext: key, date: t.date, amt: r2(t.amt), src: src, note: cleanDesc(desc) }; if (XFERRX.test(desc)) inf0.wasX = 1; S.inflows.push(inf0); n++;
      }
    });
  });
  /* buys inside an investing account and transfers out to a brokerage: keep a record, but not as spending */
  S.moves = S.moves || []; var haveM = {}; S.moves.forEach(function (x) { if (x.ext) haveM[x.ext] = 1; }); (S.txns || []).forEach(function (x) { if (x.ext) haveM[x.ext] = 1; });
  d.accounts.forEach(function (a) {
    var src = mp[a.id]; if (!src || src.indexOf('a:') !== 0) return; var buy = notSpendSrc(src);
    (a.txns || []).forEach(function (t) { var key = a.id + ':' + t.id; if (t.amt >= 0 || haveM[key] || isLoanSrc(src)) return; if (buy || (isInvestMove(t.desc) && !INTRX.test(t.desc) && !FEERX.test(t.desc))) { haveM[key] = 1; toMove({ ext: key, date: t.date, amt: r2(-t.amt), src: src, note: cleanDesc(t.desc) }, buy ? 'buy' : 'invest'); n++; } });
  });
  sweepMoves();
  /* fees that came in as purchases before this existed: move them over */
  var moved = (S.txns || []).filter(function (x) { return x.ext && haveC[x.ext]; }); if (moved.length) S.txns = S.txns.filter(function (x) { return !(x.ext && haveC[x.ext]); });
  return n;
}
var _imp4 = BANK.importTxns;
BANK.importTxns = function (d0, since0) {
  try { bankExtras(d0); } catch (e) {}
  var n = _imp4.call(this, d0, since0), inM = {}; (S.moves || []).forEach(function (x) { if (x.ext) inM[x.ext] = 1; });
  /* anything already filed as money moved stays out of Spending */
  var before = S.txns.length; S.txns = S.txns.filter(function (x) { return !(x.ext && inM[x.ext]); });
  return Math.max(0, n - (before - S.txns.length));
};

function costsIn(from, to, kind) { return (S.costs || []).filter(function (x) { return x.date >= from && x.date <= to && (!kind || x.kind === kind); }); }
function yearStart(d) { return d.slice(0, 4) + '-01-01'; }
ACT.costsSheet = function () {
  var td = today(), list = costsIn(yearStart(td), td).sort(function (a, b) { return a.date < b.date ? 1 : -1; }), by = {};
  list.forEach(function (x) { var o = by[x.src] = by[x.src] || { i: 0, f: 0 }; o[x.kind === 'interest' ? 'i' : 'f'] += +x.amt; });
  var bf = bankFrom(), first = (S.costs || []).reduce(function (m, x) { return !m || x.date < m ? x.date : m; }, '');
  sheet(sxHead('Interest and fees in ' + td.slice(0, 4)) +
    '<div class="kv"><span>Interest</span><b>' + money(sumAmt(list.filter(function (x) { return x.kind === 'interest'; })), 1) + '</b></div><div class="kv"><span>Fees</span><b>' + money(sumAmt(list.filter(function (x) { return x.kind === 'fee'; })), 1) + '</b></div>' +
    (Object.keys(by).length > 1 ? '<label class="tp-label">By card or account</label>' + Object.keys(by).sort(function (a, b) { return by[b].i + by[b].f - by[a].i - by[a].f; }).map(function (k) { return '<div class="kv"><span>' + esc(srcName(k)) + '</span><b>' + money(by[k].i + by[k].f, 1) + '</b></div>'; }).join('') : '') +
    '<label class="tp-label">Each charge</label>' + (list.length ? '<div class="glass">' + list.slice(0, 40).map(function (x) { return '<div class="tp-row static">' + dateBox(x.date) + '<span class="tp-t"><b>' + esc(x.note || (x.kind === 'interest' ? 'Interest' : 'Fee')) + '</b><span>' + esc((x.kind === 'interest' ? 'Interest' : 'Fee') + ' · ' + srcName(x.src)) + '</span></span><span class="amt">' + money(+x.amt, 1) + '</span></div>'; }).join('') + '</div>' : '<p class="small muted">None found.</p>') +
    '<p class="small muted">Read from your bank’s transaction list' + (first ? ', going back to ' + shortDate(first) + ' ' + first.slice(0, 4) : '') + '. Tally can only see as far back as your bank shares. To reach further back, use “Older history” in Settings › Bank connection.</p>' +
    '<div class="acts"><button class="tp-btn" data-act="close">Done</button></div>');
};
var _cards5 = PAGES.cards;
PAGES.cards = function () {
  var h = _cards5(), td = today(), list = costsIn(yearStart(td), td); if (!list.length) return h;
  var i = sumAmt(list.filter(function (x) { return x.kind === 'interest'; })), f = sumAmt(list.filter(function (x) { return x.kind === 'fee'; }));
  var row = '<button class="glass tp-row cta tp-rise" data-act="costsSheet"><span class="tp-tile cd-due">' + TP.svg('receipt') + '</span><span class="tp-t"><b>' + money(i + f) + ' in interest and fees this year</b><span>' + (i ? 'Interest ' + money(i) : '') + (i && f ? ' · ' : '') + (f ? 'Fees ' + money(f) : '') + ' · tap to see each one</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>';
  var at = h.indexOf('<div class="tp-sect"><span>Your cards</span>'); return at >= 0 ? h.slice(0, at) + row + h.slice(at) : h + row;
};

/* money in vs out, by month: bank deposits against everything spent */
function inOut(n) {
  var td = today(), inf = (S.inflows || []).filter(function (x) { return !x.xfer && (isP2P(x) ? inAmt(x) > 0 : !BTRX.test(x.note || '') && !XFER2.test(x.note || '')); }).map(function (x) { return isP2P(x) ? { date: x.date, amt: inAmt(x), src: x.src, note: x.note } : x; }); if (!inf.length) return [];
  var first = inf.reduce(function (m, x) { return !m || x.date < m ? x.date : m; }, ''), bf = bankFrom() || first, from = first < bf ? first : bf;
  return monthsBack(td, n || 6).map(function (m) {
    m = monthStart(m); var end = m === monthStart(td) ? td : monthEnd(m); if (end < from) return null;
    var win = sumAmt(inf.filter(function (x) { return x.date >= m && x.date <= end; })), out = r2(sumAmt((S.txns || []).filter(function (x) { return x.date >= m && x.date <= end; })) + sumAmt(costsIn(m, end)));
    return { m: m, 'in': win, out: out, net: r2(win - out), part: m === monthStart(td) || (m === monthStart(from) && from > addDays(m, 5)) };
  }).filter(Boolean).sort(function (a, b) { return a.m < b.m ? -1 : 1; });
}
function inOutCard() {
  var rows = inOut(6); if (!rows.length) return '';
  var mx = Math.max.apply(null, rows.map(function (r) { return Math.max(r['in'], r.out); })) || 1, td = today();
  return '<div class="tp-sect"><span>Money in vs out</span></div><div class="glass pad"><div class="iolegend small muted"><span><i class="io-in"></i>Came in</span><span><i class="io-out"></i>Went out</span></div>' +
    rows.map(function (r) { var d = parseD(r.m); return '<div class="iorow"><div class="iol"><b>' + MON[d.getMonth()] + (r.m === monthStart(td) ? ' so far' : r.part ? ' (partial)' : '') + '</b><span class="' + (r.net < 0 ? 'io-neg' : 'io-pos') + '">' + (r.net < 0 ? 'Spent ' + money(-r.net) + ' more than came in' : 'Kept ' + money(r.net)) + '</span></div>' +
      '<div class="iob"><span class="bar thin"><i class="io-in" style="width:' + (r['in'] / mx * 100).toFixed(1) + '%"></i></span><em>' + money(r['in']) + '</em></div><div class="iob"><span class="bar thin"><i class="io-out" style="width:' + (r.out / mx * 100).toFixed(1) + '%"></i></span><em>' + money(r.out) + '</em></div></div>'; }).join('') +
    '<p class="small muted mb0">In is deposits to your bank accounts. Out is every purchase, bill, interest charge and fee. Moving money between your own accounts and paying a card aren’t counted. Money that goes straight to savings or a 401(k) from your paycheck never shows as “in”.</p></div>';
}
var _spend5 = spendingPage;
spendingPage = function () { var h = _spend5(); return SPV.src === 'all' && !SPV.cat ? h + inOutCard() : h; };
PAGES.spending = spendingPage;

var _smart5 = smartItems;
smartItems = function () {
  var out = _smart5(), td = today(), add = function (o) { if (!smartOff(o.key)) out.push(o); };
  costsIn(addDays(td, -35), td, 'fee').forEach(function (x) { add({ key: 'fee:' + x.ext, tone: 'warn', icon: 'bell', title: 'Fee charged: ' + (x.note || 'Fee') + ' ' + money(+x.amt, 1), text: srcName(x.src) + ' on ' + shortDate(x.date) + '. If it was a late or overdraft fee, call and ask them to waive it. Banks often do the first time.', btn: 'See fees', run: function () { ACT.costsSheet(); } }); });
  var ints = costsIn(addDays(td, -35), td, 'interest'), bySrc = {};
  ints.forEach(function (x) { bySrc[x.src] = r2((bySrc[x.src] || 0) + +x.amt); });
  Object.keys(bySrc).forEach(function (k) { var yr = sumAmt(costsIn(yearStart(td), td, 'interest').filter(function (x) { return x.src === k; })); add({ key: 'int:' + k + td.slice(0, 7), tone: 'info', icon: 'trend', title: srcName(k) + ' charged ' + money(bySrc[k], 1) + ' in interest', text: money(yr, 1) + ' so far this year on this card. Every dollar you pay above the minimum lowers next month’s interest.', btn: 'See interest', run: function () { ACT.costsSheet(); } }); });
  var io = inOut(4).filter(function (r) { return !r.part; }), last = io[io.length - 1];
  if (last && last['in'] > 0 && last.out > last['in'] * 1.05) add({ key: 'io:' + last.m, tone: 'info', icon: 'chart', title: 'You spent more than came in during ' + MONTHS[parseD(last.m).getMonth()], text: money(last.out) + ' went out and ' + money(last['in']) + ' came in. The gap came from savings or went on cards.', btn: 'See in vs out', run: function () { SPV = { range: 'month', src: 'all', cat: '', more: 0 }; VIEW = 'spending'; render(); } });
  var rank = { warn: 0, todo: 1, info: 2 }; out.sort(function (a, b) { return rank[a.tone] - rank[b.tone]; });
  return out;
};
var _ctx5 = aiContext;
aiContext = function () {
  var c = _ctx5(), td = today();
  try {
    var yc = costsIn(yearStart(td), td); if (yc.length) { var byc = {}; yc.forEach(function (x) { var k = srcName(x.src) + ' ' + x.kind; byc[k] = r2((byc[k] || 0) + +x.amt); }); c.interestAndFeesThisYear = byc; }
    var io = inOut(6); if (io.length) c.moneyInVsOutByMonth = io.map(function (r) { return { month: r.m.slice(0, 7), cameIn: Math.round(r['in']), wentOut: Math.round(r.out), partialMonth: !!r.part }; });
  } catch (e) {}
  return c;
};

/* one tap from any purchase: split it with your partner in Together */
function qaTogQuick(q) {
  if (!q.id || typeof SH === 'undefined' || !SH.on() || !SH.doc || !shLive('people').length) return '';
  var th = shThem().name, a = r2(num(q.amt));
  if (q.together) { var mine = q.split === 'other' ? 0 : q.split === 'pct' ? num(q.pct) : 50; return '<div class="togq on"><span class="tp-tile">' + TP.svg('people') + '</span><span class="tp-t"><b>In Together</b><span>' + esc(th) + ' owes you ' + money(r2(a * (100 - mine) / 100), 1) + ' of this (' + (q.split === 'other' ? 'all theirs' : q.split === 'pct' ? 'your share ' + mine + '%' : '50/50') + ')</span></span><button class="pillbtn sm" data-act="qaTogOff">Remove</button></div>'; }
  return '<button class="togq" data-act="qaTogNow"><span class="tp-tile">' + TP.svg('people') + '</span><span class="tp-t"><b>Mark as a Together payment</b><span>Splits it 50/50 with ' + esc(th) + ' and adds it to Together. Change the split below.</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>';
}
ACT.qaTogNow = function () { if (!QA) return; qaKeep(); var a = r2(num(QA.amt)), split = QA.split || 'half', pct = num(QA.pct) || 50; QA.together = true; QA.split = split; var tg = document.getElementById('qa_tog'); if (tg) tg.checked = true; ACT.qaSave(); if (QA) return; $all('.toast').forEach(function (t) { t.remove(); }); toast('Added to Together. ' + shThem().name + ' owes you ' + money(r2(a * (split === 'other' ? 1 : split === 'pct' ? (100 - pct) / 100 : 0.5)), 1) + '.'); };
ACT.qaTogOff = function () { if (!QA) return; qaKeep(); QA.together = false; var tg = document.getElementById('qa_tog'); if (tg) tg.checked = false; ACT.qaSave(); if (QA) return; $all('.toast').forEach(function (t) { t.remove(); }); toast('Removed from Together.'); };

/* ---------- "this isn't spending": money moved into investments ---------- */
var _tq6 = qaTogQuick;
qaTogQuick = function (q) {
  var h = _tq6(q); if (!q.id || q.shared || q.together) return h;
  return h + '<button class="togq plain" data-act="qaMove"><span class="tp-tile">' + TP.svg('trend') + '</span><span class="tp-t"><b>Not spending: I invested or moved this</b><span>Takes it out of Spending and your limit. Tally will treat ' + esc(spMerchant(q)) + ' the same way from now on.</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>';
};
ACT.qaMove = function () {
  if (!QA || !QA.id) return; var x = (S.txns || []).filter(function (t) { return t.id === QA.id; })[0]; if (!x) return;
  var k = mkey(x), name = spMerchant(x); S.profile.moveRules = S.profile.moveRules || {}; if (k) S.profile.moveRules[k] = 1;
  var n = 0, keep = []; (S.txns || []).forEach(function (t) { if (t === x || (k && !t.shared && !t.keepSpend && mkey(t) === k)) { toMove(t, 'invest'); n++; } else keep.push(t); });
  S.txns = keep; QA = null; closeSheet(); render._keep = true; save();
  toast(n > 1 ? 'Moved ' + n + ' ' + name + ' charges out of Spending. New ones will be treated as money you moved.' : 'Moved out of Spending. New ' + name + ' charges will be treated the same way.');
};
function movesIn(from, to) { return (S.moves || []).filter(function (x) { return x.date >= from && x.date <= to; }); }
ACT.movesSheet = function () {
  var list = (S.moves || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }), td = today();
  sheet(sxHead('Moved to investing') + '<p class="small muted" style="margin-top:0">Buying stock or sending money to a brokerage isn’t spending. You still have it, in a different form. These stay out of Spending and your limit. Your investing balance is what tracks them.</p>' +
    '<div class="kv"><span>This month</span><b>' + money(sumAmt(movesIn(monthStart(td), td)), 1) + '</b></div><div class="kv"><span>This year</span><b>' + money(sumAmt(movesIn(yearStart(td), td)), 1) + '</b></div>' +
    (list.length ? '<div class="glass" style="margin-top:10px">' + list.slice(0, 40).map(function (x) { return '<div class="tp-row static">' + dateBox(x.date) + '<span class="tp-t"><b>' + esc(x.note) + '</b><span>' + esc(srcName(x.src)) + (x.why === 'buy' ? ' · bought inside the account' : '') + '</span></span><span class="amt">' + money(+x.amt, 1) + '</span><button class="pillbtn sm" data-act="moveBack" data-id="' + x.id + '" aria-label="Count ' + esc(x.note) + ' as spending">Undo</button></div>'; }).join('') + '</div><p class="small muted">Undo puts a charge back in Spending and stops Tally from moving that name again.</p>' : '<p class="small muted">Nothing yet.</p>') +
    '<div class="acts"><button class="tp-btn" data-act="close">Done</button></div>');
};
ACT.moveBack = function (d) {
  var x = (S.moves || []).filter(function (m) { return m.id === d.id; })[0]; if (!x) return;
  S.moves = S.moves.filter(function (m) { return m !== x; });
  if (x.why !== 'buy') { var t = { id: 't' + uid(), ext: x.ext || '', at: x.date + 'T12:00:00', date: x.date, amt: +x.amt, src: x.src, cat: x.cat || 'Other', note: x.note, bank: !!x.ext, keepSpend: true }; S.txns.push(t); var k = mkey(t); if (S.profile.moveRules && k) delete S.profile.moveRules[k]; }
  save(); ACT.movesSheet(); toast(x.why === 'buy' ? 'Removed.' : 'Back in Spending.');
};
var _io6 = inOutCard;
inOutCard = function () {
  var h = _io6(), td = today(), mo = sumAmt(movesIn(monthStart(td), td)), yr = sumAmt(movesIn(yearStart(td), td));
  if (!(S.moves || []).length) return h;
  return h + '<button class="glass tp-row cta" data-act="movesSheet"><span class="tp-tile">' + TP.svg('trend') + '</span><span class="tp-t"><b>' + money(mo) + ' moved to investing this month</b><span>' + money(yr) + ' this year · not counted as spending</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>';
};
var _ctx6 = aiContext;
aiContext = function () { var c = _ctx6(), td = today(); try { if ((S.moves || []).length) c.movedToInvesting = { note: 'money moved into investments; not spending', thisMonth: Math.round(sumAmt(movesIn(monthStart(td), td))), thisYear: Math.round(sumAmt(movesIn(yearStart(td), td))), recent: (S.moves || []).slice(-8).map(function (x) { return { date: x.date, amount: +x.amt, what: x.note, from: srcName(x.src) }; }) }; } catch (e) {} return c; };
/* once, on load: clean up what was imported before this existed */
try { sweepMoves(); } catch (e) {}

/* ---------- Bills: one list by due date, with filters; where each bill came from; doubles ---------- */
var BILLV = 'all';
/* a bill you typed that matches a repeating bank charge by amount and day, even when the names differ */
function billByAmount(amt, lastDate, f) {
  if (f !== 'm') return null; var dd = parseD(lastDate).getDate();
  return S.bills.filter(function (b) { if (b.mkey || b.off || (b.freq && b.freq !== 'm') || !(+b.amount > 0)) return false; var gap = b.day ? Math.abs(+b.day - dd) : 0; gap = Math.min(gap, 31 - gap); return Math.abs(+b.amount - amt) <= Math.max(1, amt * 0.01) && gap <= 4; })[0] || null;
}
function billDetected(b) { return !!b.mkey && b.auto !== false; }
function billCharge(b, from, to) {
  var w = String(b.name || '').toLowerCase().split(/[^a-z0-9]+/).filter(function (t) { return t.length >= 4; })[0], a = +b.amount || 0;
  return (S.txns || []).filter(function (x) { if (x.date < from || x.date > to) return false; if (b.mkey) return mkey(x) === b.mkey; var n = String(x.note || '').toLowerCase(); return (w && n.indexOf(w) >= 0 && Math.abs(+x.amt - a) <= Math.max(2, a * 0.15)) || (a >= 20 && Math.abs(+x.amt - a) <= Math.max(1, a * 0.01) && b.day && Math.abs(parseD(x.date).getDate() - +b.day) <= 4 && (x.ext || x.bank)); }).sort(function (p, q) { return p.date < q.date ? 1 : -1; })[0] || null;
}
function billInfo(b, td) {
  var dn = parseD(td), monthly = b.freq !== 'y' && b.freq !== 'c';
  if (!monthly) return { d: b.freq === 'c' ? nextBillDate(b, td) : (b.month ? nextYearly(b, td) : null), st: 'other' };
  if (!b.day) return { d: null, st: 'due', nodate: true };
  var d = ymd(clampDay(dn.getFullYear(), dn.getMonth(), +b.day)), hit = billCharge(b, monthStart(td), td);
  return { d: d, hit: hit, st: hit ? 'paid' : d < td ? 'past' : 'due' };
}
function billDoubles() {
  var out = [], no = S.profile.notDup || {}, used = {};
  S.bills.forEach(function (a) { if (a.off || billDetected(a)) return; S.bills.forEach(function (b) {
    if (b === a || b.off || !billDetected(b) || used[b.id] || used[a.id] || no[a.id + '|' + b.id]) return;
    var am = +a.amount || 0, bm = +b.amount || 0, sameF = (a.freq || 'm') === (b.freq || 'm'), gap = a.day && b.day ? Math.abs(+a.day - +b.day) : 0; gap = Math.min(gap, 31 - gap);
    var wa = String(a.name || '').toLowerCase().split(/[^a-z0-9]+/).filter(function (t) { return t.length >= 4; }), nb = String(b.name || '').toLowerCase() + ' ' + (b.mkey || '');
    var byName = wa.some(function (w) { return nb.indexOf(w) >= 0; }) && (!am || !bm || Math.abs(am - bm) <= Math.max(3, bm * 0.2));
    var byAmt = am > 0 && bm > 0 && sameF && Math.abs(am - bm) <= Math.max(1, bm * 0.02) && gap <= 4;
    if (byName || byAmt) { out.push({ a: a, b: b }); used[a.id] = used[b.id] = 1; }
  }); });
  return out;
}
function billsBody(td, ty) {
  var act = S.bills.filter(function (b) { return !b.off && !(b.end && b.end < td); }), paused = S.bills.filter(function (b) { return b.off || (b.end && b.end < td); }), dn = parseD(td), h = '';
  var rows = act.map(function (b) { if (b.start && b.start > td) { var f = eventsBetween(b.start, addDays(b.start, 400)).filter(function (e) { return e.bill === b.id; })[0]; return { b: b, i: { d: f ? f.date : b.start, st: 'future' } }; } return { b: b, i: billInfo(b, td) }; });
  var sets = { all: rows, due: rows.filter(function (r) { return r.i.st === 'due'; }), paid: rows.filter(function (r) { return r.i.st === 'paid' || r.i.st === 'past'; }), other: rows.filter(function (r) { return r.i.st === 'other'; }), paused: paused.map(function (b) { return { b: b, i: billInfo(b, td) }; }) };
  if (!sets[BILLV] || (BILLV === 'paused' && !paused.length)) BILLV = 'all';
  var dbl = billDoubles();
  if (dbl.length) h += '<div class="solid dblcard"><b>' + dbl.length + ' possible double' + (dbl.length > 1 ? 's' : '') + '</b><div class="muted" style="margin:2px 0 8px">The same bill, once typed by you and once found by Tally in your bank charges. Merging keeps your name for it and uses the real amount and date from your bank.</div>' +
    dbl.map(function (p) { return '<div class="dblrow"><div><b>' + esc(p.a.name) + '</b> ' + (p.a.amount ? money(+p.a.amount, 1) : '') + ' <span class="muted">you added</span><br><b>' + esc(p.b.name) + '</b> ' + money(+p.b.amount || 0, 1) + ' <span class="muted">found by Tally</span></div><div class="flex" style="gap:6px;flex-wrap:nowrap"><button class="tp-btn tp-sm" data-act="billMerge" data-a="' + p.a.id + '" data-b="' + p.b.id + '">Merge</button><button class="pillbtn sm" data-act="billNotDup" data-a="' + p.a.id + '" data-b="' + p.b.id + '">Not the same</button></div></div>'; }).join('') + '</div>';
  var tabs = [['all', 'All'], ['due', 'Still due'], ['paid', 'Paid this month'], ['other', 'Not monthly']]; if (paused.length) tabs.push(['paused', 'Paused or ended']);
  h += '<div class="chips billchips" role="tablist">' + tabs.map(function (t) { return '<button class="chip' + (BILLV === t[0] ? ' on' : '') + '" role="tab" aria-selected="' + (BILLV === t[0]) + '" data-act="billView" data-a="' + t[0] + '">' + t[1] + ' <em>' + sets[t[0]].length + '</em></button>'; }).join('') + '</div>';
  var list = sets[BILLV].slice().sort(function (p, q) { var x = p.i.d || '9999', y = q.i.d || '9999'; return x < y ? -1 : x > y ? 1 : String(p.b.name).localeCompare(String(q.b.name)); });
  var total = list.reduce(function (t, r) { return t + (r.i.st === 'other' ? 0 : +r.b.amount || 0); }, 0);
  var head = { all: 'Sorted by due date', due: money(total) + ' still to come this month', paid: money(total) + ' already due this month', other: money(ty / 12) + ' a month set aside for these', paused: 'Kept on the list, left out of totals' }[BILLV];
  h += '<p class="small muted keep" style="margin:0 2px 8px">' + head + '</p>';
  var empty = { all: 'Rent, car, phone, internet, subscriptions. Add each once.', due: 'Nothing left to pay this month.', paid: 'Nothing has come due yet this month.', other: 'Insurance, registration, haircuts, anything every few weeks or months. Add them and they stop being surprises.', paused: '' }[BILLV];
  h += '<div class="glass">' + (list.length ? list.map(function (r) {
    var b = r.b, i = r.i, st = '';
    if (i.st === 'paid') st = '<span class="bst ok">' + TP.svg('check', 2.6) + 'Charged ' + shortDate(i.hit.date) + (Math.abs(+i.hit.amt - (+b.amount || 0)) > 0.5 ? ' · ' + money(+i.hit.amt, 1) : '') + '</span>';
    else if (i.st === 'past') st = '<span class="bst">Due date passed</span>';
    else if (i.st === 'due') { var n = i.d ? daysBetween(td, i.d) : null; st = i.nodate ? '<span class="bst warn">No due day set</span>' : '<span class="bst">' + (n === 0 ? 'Due today' : n === 1 ? 'Due tomorrow' : 'Due in ' + n + ' days') + '</span>'; }
    else st = '<span class="bst">' + esc(b.freq === 'c' ? billEveryLabel(b) + (b.next ? '' : ' · pick the next date') : b.month ? 'Yearly' : 'Yearly · pick the month') + (i.d ? ' · ' + money(billMonthly(b)) + '/mo set aside' : '') + '</span>';
    if (b.start && b.start > td) st = '<span class="bst">Starts ' + shortDate(b.start) + '</span>'; else if (b.end && b.end < td) st = '<span class="bst">Ended ' + shortDate(b.end) + '</span>';
    var nx = billNext(b, td); if (nx) st += '<span class="bst warn">' + esc(nx) + '</span>';
    var src = billDetected(b) ? '<span class="srct bank"><i class="bkdot"></i>Found by Tally</span>' : '<span class="srct you">' + TP.svg('pencil') + 'You added</span>';
    return '<button class="tp-row billrow' + (i.st === 'paid' || i.st === 'past' ? ' done' : '') + '" data-act="billEdit" data-id="' + b.id + '">' + (i.d ? dateBox(i.d) : '<span class="datebox"><b>?</b>Set</span>') + '<span class="tp-t"><b>' + esc(billShow(b.name)) + '</b><span class="bl">' + st + '</span><span class="bl">' + src + (b.account ? ' · ' + esc(b.account) : '') + '</span></span><span class="amt">' + (billAmtOn(b, b.start && b.start > td ? b.start : td) ? money(billAmtOn(b, b.start && b.start > td ? b.start : td)) : '—') + '</span></button>';
  }).join('') : '<div class="empty">' + empty + '</div>') + '</div>';
  if (BILLV === 'paid' && list.some(function (r) { return r.i.st === 'past'; })) h += '<p class="small muted">“Charged” means Tally saw it in your bank or card purchases this month. “Due date passed” means the day has gone by and no matching charge has shown up yet.</p>';
  return h;
}
ACT.billView = function (d) { BILLV = d.a; render._keep = true; render(); };
ACT.billMerge = function (d) {
  var a = byId(S.bills, d.a), b = byId(S.bills, d.b); if (!a || !b) return;
  a.mkey = b.mkey; a.auto = false; if (+b.amount > 0) a.amount = b.amount; if ((a.freq || 'm') === (b.freq || 'm')) { if (b.day) a.day = b.day; if (b.month) a.month = b.month; if (b.next) a.next = b.next; } if (!a.account && b.account) a.account = b.account;
  S.bills = S.bills.filter(function (x) { return x !== b; }); SMEMO = { k: '', v: null }; render._keep = true; save(); toast('Merged into ' + a.name + '. It now follows the charges from ' + b.name + '.');
};
ACT.billNotDup = function (d) { S.profile.notDup = S.profile.notDup || {}; S.profile.notDup[d.a + '|' + d.b] = 1; render._keep = true; save(); };
var _billEdit6 = ACT.billEdit;
ACT.billEdit = function (d) {
  _billEdit6.apply(this, arguments); var b = d && d.id ? byId(S.bills, d.id) : null, h3 = document.querySelector('#sheet h3'); if (!b || !h3) return;
  h3.insertAdjacentHTML('afterend', '<p class="small muted" style="margin:0 0 10px">' + (billDetected(b) ? '<span class="srct bank"><i class="bkdot"></i>Found by Tally</span> from a repeating charge in your bank or card purchases.' : b.mkey ? '<span class="srct you">' + TP.svg('pencil') + 'You added</span> this one. It’s linked to a repeating bank charge, so Tally can tell when it’s paid.' : '<span class="srct you">' + TP.svg('pencil') + 'You added</span> this one by hand.') + '</p>');
};

/* ---------- notifications and the icon badge ---------- */
function goHash(h) {
  h = String(h || '').replace(/^#/, ''); if (!h) return;
  try { closeSheet(); if (h === 'checkin') { ACT.checkinStart({}); return; } var sm = /^together\/music(?:\/([a-z0-9]+))?$/.exec(h); if (sm) { SHV = 'music'; SONG = sm[1] || null; VIEW = 'together'; render(); window.scrollTo(0, 0); if (SH.on()) SH.pull(); return; } if (PAGES[h]) { VIEW = h; render(); window.scrollTo(0, 0); } } catch (e) {}
}
var PUSH = {
  reg: null, sub: null, busy: false, err: '',
  ok: function () { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && /^https?:/.test(location.protocol); },
  ios: function () { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1); },
  standalone: function () { return navigator.standalone === true || !!(window.matchMedia && matchMedia('(display-mode: standalone)').matches); },
  prefs: function () { return S.profile.push || {}; },
  here: function () { return !!this.sub && typeof Notification !== 'undefined' && Notification.permission === 'granted'; },
  tell: function (s) { if (s && CLOUD.on()) return CLOUD.fn('push', { action: 'sub', endpoint: s.endpoint, ua: navigator.userAgent.slice(0, 150) }); return Promise.resolve(); },
  init: function () {
    var self = this; if (!('serviceWorker' in navigator) || !/^https?:/.test(location.protocol)) return;
    navigator.serviceWorker.register('sw.js').then(function (r) { self.reg = r; return r.pushManager ? r.pushManager.getSubscription() : null; })
      .then(function (s) { self.sub = s; if (s) self.tell(s).catch(function () {}); if (VIEW === 'settings') rerender(); }).catch(function () {});
    navigator.serviceWorker.addEventListener('message', function (e) { if (e.data && e.data.go) goHash(e.data.go); });
  },
  enable: function () {
    var self = this; if (self.busy) return; self.busy = true; self.err = ''; rerender();
    /* the permission question has to be the first thing that happens after the tap */
    Promise.resolve(Notification.requestPermission()).then(function (p) {
      if (p !== 'granted') throw new Error(p === 'denied' ? 'Notifications are blocked for Tally. Allow them in your phone’s Settings › Notifications › Tally, then try again.' : 'You didn’t allow notifications. Tap the button again when you’re ready.');
      return self.reg || navigator.serviceWorker.ready;
    }).then(function (r) { self.reg = r; return CLOUD.fn('push', { action: 'key' }); })
      .then(function (j) { if (!j || !j.ok) throw new Error((j && j.error) || 'Couldn’t reach the server.'); var raw = atob(j.key.replace(/-/g, '+').replace(/_/g, '/')), key = new Uint8Array(raw.length); for (var i = 0; i < raw.length; i++) key[i] = raw.charCodeAt(i); return self.reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); })
      .then(function (s) { self.sub = s; return self.tell(s); })
      .then(function (j) { if (j && j.ok === false) throw new Error(j.error || 'Couldn’t save this phone.'); S.profile.push = S.profile.push || {}; S.profile.push.on = true; save(true); return CLOUD.fn('push', { action: 'test' }); })
      .then(function () { self.busy = false; setBadge(); rerender(); toast('Notifications are on. A test is on its way.'); })
      .catch(function (e) { self.busy = false; self.err = (e && e.message) || 'Something went wrong.'; rerender(); });
  },
  disable: function () {
    var self = this, s = self.sub; if (!s) return;
    Promise.resolve(CLOUD.on() ? CLOUD.fn('push', { action: 'unsub', endpoint: s.endpoint }) : null).catch(function () {}).then(function () { return s.unsubscribe(); }).catch(function () {})
      .then(function () { self.sub = null; rerender(); toast('Notifications are off on this phone.'); });
  },
  /* Together: tell your partner when you add something. Batched so five quick adds are one notification. */
  pend: {}, timer: null,
  tog: function (list, item) {
    var self = this; if (typeof SH === 'undefined' || !SH.cloud() || !CLOUD.on() || !SH.cfg || !SH.cfg.sid) return;
    var label = list === 'exp' ? (item.note || item.cat || 'an expense') + ' ' + money(+item.amt || 0, 1) : list === 'settle' ? money(+item.amt || 0, 1) : list === 'notes' ? (item.ttl || 'an item') + ': “' + String(item.text || '').slice(0, 60) + '”' : (item.name || item.text || item.title || '');
    if (!label) return; (self.pend[list] = self.pend[list] || []).push(String(label)); clearTimeout(self.timer); self.timer = setTimeout(function () { self.flush(); }, 6000);
  },
  flush: function () {
    var p = this.pend, me = (shMe().name || 'Your partner'), parts = []; this.pend = {};
    var some = function (a, one, many) { return a.length === 1 ? one.replace('%', a[0]) : many.replace('#', a.length).replace('%', a.slice(0, 4).join(', ') + (a.length > 4 ? '…' : '')); };
    if (p.exp) parts.push(some(p.exp, me + ' added a shared expense: %', me + ' added # shared expenses: %'));
    if (p.settle) parts.push(me + ' recorded a payback of ' + p.settle[p.settle.length - 1]);
    if (p.shop) parts.push(some(p.shop, me + ' added % to the shopping list', me + ' added # things to the shopping list: %'));
    if (p.todo) parts.push(some(p.todo, me + ' added a to-do: %', me + ' added # to-dos: %'));
    if (p.notes) parts.push(some(p.notes, me + ' left a note on %', me + ' left # notes: %'));
    if (p.plans) parts.push(some(p.plans, me + ' added % to the calendar', me + ' added # dates to the calendar: %'));
    if (p.songs) parts.push(some(p.songs, me + ' started a new song: %', me + ' started # new songs: %'));
    if (parts.length) CLOUD.fn('push', { action: 'together', sid: SH.cfg.sid, what: parts.join('. ') }).catch(function () {});
  }
};
var _shTouch7 = shTouch;
shTouch = function (list, item) {
  var isNew = false; try { isNew = !item.del && !((SH.doc && SH.doc[list]) || []).some(function (x) { return x.id === item.id; }); } catch (e) {}
  _shTouch7(list, item); if (isNew) { try { PUSH.tog(list, item); } catch (e) {} }
};
/* the number on the icon: things that need you in the next day or so. Each one is listed on Home and can be cleared. */
function badgeItems() {
  var td = today(), tm = addDays(td, 1), out = [], seen = S.profile.badgeSeen || {};
  var when = function (d) { return d === td ? 'today' : 'tomorrow'; }, add = function (o) { if (!seen[o.key]) out.push(o); };
  try {
    S.bills.forEach(function (b) { if (b.off) return; var i = billInfo(b, td); if (!i.d || i.d < td || i.d > tm || (i.st !== 'due' && i.st !== 'other')) return; add({ key: 'bill:' + b.id + ':' + i.d, icon: 'receipt', title: b.name + ' is due ' + when(i.d), sub: (b.amount ? money(+b.amount) : 'No amount set') + (b.account ? ' · from ' + b.account : ''), act: 'billEdit', id: b.id }); });
    eventsBetween(td, tm).forEach(function (e) { if (e.type !== 'due' || e.st === 'paid') return; var a = cardDueAmt(e); add({ key: 'card:' + e.card + ':' + e.date, icon: 'card', title: e.title + ' ' + when(e.date), sub: a ? money(a) : 'Add the statement balance on the Cards tab', act: 'go', a: 'cards' }); });
    if (checkinDue()) add({ key: 'ck:' + td, icon: 'pencil', title: 'Your weekly check-in is due', sub: 'About a minute: confirm balances and plan the week', act: 'checkinStart' });
    smartItems().forEach(function (x) { if (x.tone === 'warn') add({ key: 'smart:' + x.key, icon: x.icon || 'bell', title: x.title, sub: x.text, act: 'goSmart' }); });
  } catch (e) {}
  return out;
}
function badgeCount() { return badgeItems().length; }
function badgeCard() {
  var it = badgeItems(); if (!it.length || PUSH.prefs().badge === false) return '';
  return '<div class="tp-sect"><span>Needs you · ' + it.length + '</span><span class="sp"></span><button data-act="badgeClear" data-a="all">Clear all</button></div><div class="glass tp-rise needs">' + it.map(function (x) {
    return '<div class="rowwrap"><button class="tp-row" data-act="' + x.act + '"' + (x.id ? ' data-id="' + esc(x.id) + '"' : '') + (x.a ? ' data-a="' + esc(x.a) + '"' : '') + '><span class="tp-tile cd-due">' + TP.svg(x.icon) + '</span><span class="tp-t"><b>' + esc(x.title) + '</b><span>' + esc(x.sub) + '</span></span></button><button class="ibtn sm rowgear" data-act="badgeClear" data-a="' + esc(x.key) + '" aria-label="Got it: clear ' + esc(x.title) + '">' + TP.svg('check', 2.4) + '</button></div>'; }).join('') +
    '</div><p class="small muted" style="margin:-4px 2px 12px">This is what the number on your Tally icon is counting. Tap ✓ when you’ve seen one and the number drops.</p>';
}
ACT.badgeClear = function (d) {
  var seen = S.profile.badgeSeen = S.profile.badgeSeen || {}, td = today();
  (d.a === 'all' ? badgeItems().map(function (x) { return x.key; }) : [d.a]).forEach(function (k) { seen[k] = td; });
  Object.keys(seen).forEach(function (k) { if (seen[k] < addDays(td, -40)) delete seen[k]; });
  render._keep = true; save(); setBadge();
};
var _home8 = PAGES.home;
PAGES.home = function () { var h = _home8(), c = badgeCard(); if (!c) return h; var at = h.indexOf('<div class="tp-sect">'); return at >= 0 ? h.slice(0, at) + c + h.slice(at) : h + c; };
function setBadge() {
  if (!navigator.setAppBadge) return; var n = PUSH.prefs().badge === false ? 0 : badgeCount();
  try { (n > 0 ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(function () {}); } catch (e) {}
}
document.addEventListener('visibilitychange', function () { setBadge(); });
setTimeout(setBadge, 3000);
var _save8 = save; save = function () { var r = _save8.apply(this, arguments); try { setBadge(); } catch (e) {} return r; };
ACT.pushOn = function () { PUSH.enable(); };
ACT.pushOff = function (d, el) { armDelete(el, function () { PUSH.disable(); }); };
ACT.pushTest = function () { CLOUD.fn('push', { action: 'test' }).then(function (j) { toast(j && j.ok ? 'Sent. It should arrive in a few seconds.' : (j && j.error) || 'Couldn’t send.'); }).catch(function (e) { toast(e.message || 'Offline'); }); };
document.addEventListener('change', function (e) { if (e.target && e.target.getAttribute && e.target.getAttribute('data-act') === 'pushPref') ACT.pushPref(e.target.dataset, e.target); });
ACT.pushPref = function (d, el, e) { if (e && e.type === 'click') return; S.profile.push = S.profile.push || {}; if (d.a === 'hour' || d.a === 'todoHour' || d.a === 'learnHour') S.profile.push[d.a] = +el.value; else S.profile.push[d.a] = !!el.checked; save(true); setBadge(); };
function pushSettings() {
  var h = '<div class="tp-sect"><span>Notifications</span></div><div class="glass pad">', p = PUSH.prefs();
  if (!CLOUD.on()) return h + '<p class="small muted mb0">Sign in first (Your account, at the top of Settings). Reminders are sent from the server, so they need your account.</p></div>';
  if (!PUSH.ok()) return h + (PUSH.ios() && !PUSH.standalone() ? '<p class="small mb0" style="margin-top:0"><b>Open Tally from your Home Screen first.</b> On iPhone, notifications only work for apps added to the Home Screen. In Safari tap Share, then Add to Home Screen, and open Tally from that icon.</p>' : '<p class="small muted mb0" style="margin-top:0">This browser doesn’t support notifications. On iPhone it needs iOS 16.4 or later and Tally opened from the Home Screen.</p>') + '</div>';
  var on = PUSH.here(), tog = function (k, title, sub, def) { return '<label class="tp-opt"><input type="checkbox" data-act="pushPref" data-a="' + k + '" ' + ((p[k] == null ? def : p[k]) ? 'checked' : '') + '><span><b>' + title + '</b><span>' + sub + '</span></span></label>'; };
  if (PUSH.err) h += '<div class="tp-err">' + esc(PUSH.err) + '</div>';
  if (!on) return h + '<p class="small" style="margin-top:0">Get a heads-up the day before a bill or card payment is due, when your partner adds something in Together, and when it’s time to check in. A number on the Tally icon shows what needs you.</p><button class="tp-btn tp-block" data-act="pushOn"' + (PUSH.busy ? ' disabled' : '') + '>' + (PUSH.busy ? 'Turning on…' : 'Turn on notifications on this phone') + '</button><p class="small muted mb0">Your phone will ask for permission. Each phone is turned on separately.</p></div>';
  h += '<div class="flex" style="justify-content:space-between;margin-bottom:8px"><span class="small"><span class="srct bank"><i class="bkdot"></i>On for this phone</span></span><button class="tp-btn tp-sm tp-ghost" data-act="pushTest">Send a test</button></div>' +
    tog('due', 'Bills and card payments', 'One note the day before, listing what’s due and the total.', true) +
    tog('stmt', 'Statement closing', 'Two days before a card’s statement closes, so you can pay it down first.', true) +
    tog('checkin', 'Weekly check-in', 'On your reminder day and hour, set above.', true) +
    tog('together', 'Together', 'When your partner adds an expense, a payback, or something to a list, or works on a song.', true) +
    tog('todos', 'Morning to-dos', 'Each morning, your open to-dos from Together: yours and ones either of you can do, due ones first. A to-do set to “Remind every morning” comes even with this off.', false) +
    '<label class="tp-label" for="pu_todo">Send morning to-dos at</label><select class="tp-input" id="pu_todo" data-act="pushPref" data-a="todoHour" style="margin-bottom:10px">' + [5, 6, 7, 8, 9, 10, 11, 12].map(function (x) { return '<option value="' + x + '"' + (+(p.todoHour == null ? 8 : p.todoHour) === x ? ' selected' : '') + '>' + (x % 12 || 12) + (x < 12 ? ' AM' : ' PM') + '</option>'; }).join('') + '</select>' +
    tog('learn', 'Daily lesson', 'Each evening, the lesson that’s waiting in Together › Learning.', true) +
    tog('bank', 'Bank updates', 'When your bank sends new transactions to Tally, so you check in once they’re there. Tally looks every few hours; at night it waits until 8 AM.', true) +
    tog('plans', 'Calendar reminders', 'For calendar entries set to “Remind us”: that morning (with the to-dos) and the evening before.', true) +
    '<label class="tp-label" for="pu_learn">Send the evening notes at</label><select class="tp-input" id="pu_learn" data-act="pushPref" data-a="learnHour" style="margin-bottom:10px">' + [12, 15, 16, 17, 18, 19, 20, 21, 22].map(function (x) { return '<option value="' + x + '"' + (+(p.learnHour == null ? 19 : p.learnHour) === x ? ' selected' : '') + '>' + (x % 12 || 12) + (x < 12 ? ' AM' : ' PM') + '</option>'; }).join('') + '</select>' +
    tog('badge', 'Number on the Tally icon', 'Counts what’s due today or tomorrow, a check-in that’s due, and warnings.', true) +
    '<label class="tp-label" for="pu_hour">Send due-date reminders around</label><select class="tp-input" id="pu_hour" data-act="pushPref" data-a="hour">' + [6, 7, 8, 9, 10, 12, 15, 17, 18, 19, 20, 21].map(function (x) { return '<option value="' + x + '"' + (+(p.hour == null ? 9 : p.hour) === x ? ' selected' : '') + '>' + (x % 12 || 12) + (x < 12 ? ' AM' : ' PM') + '</option>'; }).join('') + '</select>' +
    '<p class="small muted">These choices follow your account, so they apply on every phone you’ve turned on. Bank data updates about once a day, so Tally can’t notify you the moment you spend.</p>' +
    '<button class="tp-btn tp-ghost tp-sm" data-act="pushOff" data-label="Turn off on this phone">Turn off on this phone</button></div>';
  return h;
}
var _settings7 = PAGES.settings;
PAGES.settings = function () { var h = _settings7(), at = h.indexOf('<div class="tp-sect"><span>Bank connection</span>'); return at >= 0 ? h.slice(0, at) + pushSettings() + h.slice(at) : h + pushSettings(); };
/* ---------- the Almanac link: due dates shown in the planner app ----------
   The server makes a code that can only read what's due (date, name, amount). It's shown once, here. */
var ALM = { on: null, used: null, code: '', busy: false, err: '' };
function almCall(action, then) {
  if (ALM.busy) return; ALM.busy = true; ALM.err = ''; if (action !== 'status') rerender();
  CLOUD.fn('almanac', { action: action }).then(function (j) { if (!j || !j.ok) throw new Error((j && j.error) || 'Couldn’t reach the server.'); then(j); })
    .catch(function (e) { ALM.err = e.message || 'Something went wrong.'; if (ALM.on == null) ALM.on = false; }).then(function () { ALM.busy = false; if (VIEW === 'settings') rerender(); });
}
function almSettings() {
  var h = '<div class="tp-sect"><span>Almanac</span></div><div class="glass pad">';
  if (!CLOUD.on()) return h + '<p class="small muted mb0">Sign in first, then you can show your due dates in Almanac.</p></div>';
  if (ALM.on == null && !ALM.busy) setTimeout(function () { almCall('status', function (j) { ALM.on = !!j.on; ALM.used = j.used; }); }, 0);
  if (ALM.err) h += '<div class="tp-err">' + esc(ALM.err) + '</div>';
  if (ALM.code) return h + '<p class="small" style="margin-top:0">Type or paste this code in Almanac: <b>Settings › Tally</b>. It’s shown only once.</p><p class="alm-code" style="font:700 19px/1.5 ui-monospace,Menlo,monospace;letter-spacing:.04em;overflow-wrap:anywhere;user-select:all;-webkit-user-select:all;margin:6px 0 12px">' + esc(ALM.code) + '</p><div class="acts"><button class="tp-btn tp-ghost" data-act="almCopy">Copy code</button><button class="tp-btn" data-act="almDone">Done</button></div></div>';
  h += '<p class="small" style="margin-top:0">' + (ALM.on ? '<b>Linked.</b> Almanac shows when your bills and card payments are due.' + (ALM.used ? '' : ' It hasn’t used the code yet.') : 'Show when your bills and card payments are due in Almanac, your planner.') + ' It sees each one’s name, date and amount. It can’t see balances, income or spending, and it can’t change anything here.</p>';
  return h + '<div class="acts">' + (ALM.on ? '<button class="tp-btn tp-ghost" data-act="almOff" data-label="Turn off">Turn off</button>' : '') + '<button class="tp-btn' + (ALM.on ? ' tp-ghost' : '') + '" data-act="almNew"' + (ALM.busy ? ' disabled' : '') + '>' + (ALM.on ? 'Make a new code' : 'Link Almanac') + '</button></div></div>';
}
ACT.almNew = function () { almCall('new', function (j) { ALM.on = true; ALM.used = null; ALM.code = j.code; }); };
ACT.almOff = function (d, el) { armDelete(el, function () { almCall('off', function () { ALM.on = false; ALM.code = ''; }); }); };
ACT.almDone = function () { ALM.code = ''; rerender(); };
ACT.almCopy = function () { try { navigator.clipboard.writeText(ALM.code).then(function () { toast('Code copied.'); }, function () { toast('Couldn’t copy. Press and hold the code instead.'); }); } catch (e) { toast('Couldn’t copy. Press and hold the code instead.'); } };
var _settingsAlm = PAGES.settings;
PAGES.settings = function () { var h = _settingsAlm(), at = h.indexOf('<div class="tp-sect"><span>Bank connection</span>'); return at >= 0 ? h.slice(0, at) + almSettings() + h.slice(at) : h + almSettings(); };
PUSH.init();
setTimeout(function () { if (location.hash && /^#[a-z]+(\/[a-z0-9]+){0,2}$/.test(location.hash)) { var h = location.hash; try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} goHash(h); } }, 400);

/* ====================================================================
   More from the assistant: things Tally can add from chat, trip costs, fare checks,
   a weekly market note, card offers, weekly insights, and help for the two of you in Together.
   Every one counts toward the daily question limit. Nothing runs unless you asked or opened the page.
   ==================================================================== */
var LS_AI = 'tally.ai', AIC = lsGet(LS_AI) || {}, AIB = {};
function aiKeep() { lsSet(LS_AI, AIC); }
function aiTask(task, input, ctx) {
  return CLOUD.fn('assistant', { task: task, input: input || {}, context: ctx || {} }).then(function (j) {
    if (j && j.left != null) { CHAT.left = j.left; chatKeep(); }
    if (!j || !j.ok) throw new Error((j && j.error) || 'Something went wrong. Try again.');
    return j;
  }, function (e) { throw new Error(/Failed to fetch|Load failed|NetworkError/i.test(e.message) ? 'Couldn’t reach the server. Check your connection.' : e.message || 'Something went wrong.'); });
}
/* the same one-time OK that Ask Tally uses, before anything is sent to Claude */
function aiGate(run) {
  if (!CLOUD.on()) { toast('Sign in first: Settings › Your account.'); return; }
  if (S.profile.aiOk) { run(); return; }
  aiGate.next = run;
  sheet(sxHead('Before you start') + '<ul class="small" style="padding-left:18px;margin:4px 0 12px"><li>What you ask, plus the Tally numbers it needs, goes to Claude, an AI made by Anthropic, to write the answer.</li><li>It can look things up on the web, like fares or card offers.</li><li>It explains and estimates. It doesn’t move money, and it isn’t a financial advisor.</li><li>Each use counts toward your daily question limit.</li></ul><div class="acts"><button class="tp-btn tp-ghost" data-act="close">Not now</button><button class="tp-btn" data-act="aiOkGo">OK, go ahead</button></div>');
}
ACT.aiOkGo = function () { S.profile.aiOk = true; save(true); closeSheet(); var f = aiGate.next; aiGate.next = null; if (f) f(); };
function aiBusyBtn(key, label, act, extra) { var busy = (extra && extra.busy) || 'Working…'; return '<button class="tp-btn tp-sm' + (extra && extra.ghost ? ' tp-ghost' : '') + '" data-act="' + act + '" data-aib="' + esc(key) + '" data-busy="' + esc(busy) + '"' + (extra && extra.id ? ' data-id="' + esc(extra.id) + '"' : '') + (AIB[key] ? ' disabled data-lbl="' + esc(esc(label)) + '"' : '') + '>' + (AIB[key] ? '<span class="tp-mk tp-sm"></span> ' + esc(busy) : esc(label)) + '</button>'; }
function aiSrcs(list) { list = (list || []).filter(function (x) { return x && /^https?:\/\//i.test(x.url || ''); }); return list.length ? '<div class="srcs">Sources: ' + list.map(function (x) { return '<a href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.title) + '</a>'; }).join(' · ') + '</div>' : ''; }
/* Busy buttons show "Working…" wherever they are. A redraw only repaints the page, so a button inside an open
   sheet is updated in place; a second tap while one is running is ignored. */
function aibPaint(key) {
  Array.prototype.forEach.call(document.querySelectorAll('[data-aib="' + key + '"]'), function (b) {
    if (AIB[key]) { if (!b.hasAttribute('data-lbl')) b.setAttribute('data-lbl', b.innerHTML); b.disabled = true; b.innerHTML = '<span class="tp-mk tp-sm"></span> ' + esc(b.getAttribute('data-busy') || 'Working…'); }
    else if (b.hasAttribute('data-lbl')) { b.disabled = false; b.innerHTML = b.getAttribute('data-lbl'); b.removeAttribute('data-lbl'); }
  });
}
function aiRun(key, p, okFn) {
  if (AIB[key]) { p.catch(function () {}); return; }
  AIB[key] = true; rerender(); aibPaint(key);
  p.then(function (j) { AIB[key] = false; aibPaint(key); okFn(j); }).catch(function (e) { AIB[key] = false; rerender(); aibPaint(key); toast(e.message); });
}

/* ---------- 1. things Tally can add when you ask in chat ---------- */
function askActions(text) {
  var acts = [], t = String(text || '').replace(/```tally-action\s*([\s\S]*?)```/g, function (_, body) { try { var o = JSON.parse(body); if (o && o.type) acts.push(o); } catch (e) {} return ''; }).trim();
  return { text: t || (acts.length ? 'Here’s what I can add:' : ''), acts: acts.slice(0, 6) };
}
/* one change button from Ask Tally: its label, its buttons and what tapping it does.
   Most changes go through aiAny (add/edit/remove with a before → after label); a few older types are handled here. */
function askActLabel(a) {
  if (!a) return '';
  if (a.done && a.doneLabel) return a.doneLabel; /* a tapped button keeps the label it had when tapped */
  var p = aiAny(a); if (p) return p.err ? '' : p.label;
  if (a.type === 'change_bill') { var b = billFind(a.name); return b && /^\d{4}-\d\d-\d\d$/.test(a.from || '') ? 'Change ' + b.name + ' to ' + money(num(a.amount)) + ' from ' + shortDate(a.from) : ''; }
  if (a.type === 'end_bill') { var b2 = billFind(a.name); return b2 && /^\d{4}-\d\d-\d\d$/.test(a.last || '') ? 'End ' + b2.name + ' after ' + shortDate(a.last) : ''; }
  if (a.type === 'add_tickers' || a.type === 'set_tickers') { var l = (a.symbols || []).map(symClean).filter(Boolean); return l.length ? (a.type === 'set_tickers' ? 'Add: replace your tickers with ' : 'Add tickers: ') + l.slice(0, 10).join(', ') + (l.length > 10 ? '… (' + l.length + ')' : '') : ''; }
  if (a.type === 'add_bill') return 'Add bill: ' + a.name + ' ' + money(num(a.amount)) + (a.day ? ' on the ' + ordinal(+a.day) : '') + (a.freq === 'yearly' ? ', yearly' : '') + (/^\d{4}-\d\d-\d\d$/.test(a.start || '') ? ', starting ' + shortDate(a.start) : '');
  if (a.type === 'add_goal') return 'Add goal: ' + a.name + ' ' + money(num(a.target)) + (a.monthly ? ', ' + money(num(a.monthly)) + '/mo' : '');
  if (a.type === 'log_purchase') return 'Log purchase: ' + money(num(a.amount), 1) + (a.note ? ' ' + a.note : '');
  if (a.type === 'add_shopping') return 'Add to shopping list: ' + (a.items || []).slice(0, 5).join(', ') + ((a.items || []).length > 5 ? '…' : '');
  if (a.type === 'add_todo') return 'Add to-do: ' + a.text;
  return '';
}
function askActBtns(m, mi) {
  if (!m.actions || !m.actions.length) return '';
  var safe = function (f) { try { return f(); } catch (e) { return null; } };
  var h = '<div class="askacts">' + m.actions.map(function (a, k) {
    var l = safe(function () { return askActLabel(a); });
    if (l === null) return a && a.done ? '' : '<div class="small muted">Couldn’t set this up.</div>';
    return l ? (a.done ? '<span class="askdone">' + TP.svg('check', 2.6) + esc(l.replace(/^Add |^Log /, 'Added ').replace(/^Added purchase/, 'Logged purchase').replace(/^Change /, 'Changed ').replace(/^Remove /, 'Removed ').replace(/^End /, 'Ended ')) + '</span>' : '<button class="tp-btn tp-sm" data-act="askDo" data-i="' + mi + '" data-k="' + k + '">' + TP.svg(/^(Change|Remove|End)/.test(l) ? 'pencil' : 'plus', 2.4) + esc(l) + '</button>') : '';
  }).join('') + '</div>';
  /* an action Tally can't apply still gets a line saying why, instead of disappearing */
  return h + m.actions.map(function (a) { var p = safe(function () { return aiAny(a); }); return p && p.err && !a.done ? '<div class="small muted">Couldn’t set this up: ' + esc(p.err) + '</div>' : ''; }).join('');
}
ACT.askDo = function (d) {
  var m = CHAT.msgs[+d.i], a = m && m.actions && m.actions[+d.k]; if (!a || a.done) return;
  try { a.doneLabel = askActLabel(a); } catch (e) {}
  var td = today(), tog = typeof SH !== 'undefined' && SH.on() && SH.doc, now = new Date().toISOString(), p = null;
  try { p = aiAny(a); } catch (e) { toast('Couldn’t set this up.'); return; }
  if (p) { if (p.err) { toast(p.err); return; } p.apply(); a.done = true; chatKeep(); save(true); askPaint(); render._keep = true; if (VIEW !== 'ask') render(); toast('Done.'); return; }
  if (a.type === 'change_bill' || a.type === 'end_bill') {
    var b = billFind(a.name); if (!b) { toast('Couldn’t find a bill called ' + a.name + '.'); return; }
    if (a.type === 'change_bill') { if (!/^\d{4}-\d\d-\d\d$/.test(a.from || '')) return; b.changes = billChanges(b).filter(function (c) { return c.from !== a.from; }).concat([{ from: a.from, amount: r2(num(a.amount)) }]).sort(function (x, y) { return x.from < y.from ? -1 : 1; }); }
    else { if (!/^\d{4}-\d\d-\d\d$/.test(a.last || '')) return; b.end = a.last; }
    a.done = true; chatKeep(); save(true); askPaint(); toast('Done. ' + b.name + ' is updated.'); return;
  }
  if (a.type === 'add_tickers' || a.type === 'set_tickers') {
    var list = (a.symbols || []).map(symClean).filter(Boolean); if (!list.length) return;
    var n = watchAddMany(list, a.type === 'set_tickers'); a.done = true; chatKeep(); save(true); askPaint(); toast(n ? n + ' ticker' + (n > 1 ? 's' : '') + ' now in Explore.' : 'You already follow those.'); return;
  }
  if (a.type === 'add_bill') { if (!a.name) return; var nb = { id: uid(), name: String(a.name).slice(0, 60), amount: r2(num(a.amount)), freq: a.freq === 'yearly' ? 'y' : 'm', day: Math.max(1, Math.min(31, +a.day || 1)), month: a.freq === 'yearly' ? +a.month || '' : '', account: '', off: false }; if (/^\d{4}-\d\d-\d\d$/.test(a.start || '')) nb.start = a.start; S.bills.push(nb); }
  else if (a.type === 'add_goal') { if (!a.name) return; S.goals.push({ id: 'g' + uid(), name: String(a.name).slice(0, 60), kind: 'save', target: r2(num(a.target)), acct: '', manual: 0, due: /^\d{4}-\d\d-\d\d$/.test(a.due || '') ? a.due : '', monthly: a.monthly ? r2(num(a.monthly)) : '', note: '' }); }
  else if (a.type === 'log_purchase') { var src = (S.profile.last || {}).src || ((srcList()[0] || {}).id); if (!src) { toast('Add a card or account first.'); return; } var dt = /^\d{4}-\d\d-\d\d$/.test(a.date || '') ? a.date : td; S.txns = S.txns || []; S.txns.push({ id: 't' + uid(), at: dt === td ? now : dt + 'T12:00:00', date: dt, amt: r2(num(a.amount)), src: src, cat: CATS.indexOf(a.category) >= 0 ? a.category : 'Other', note: String(a.note || '').slice(0, 60) }); }
  else if (a.type === 'add_shopping' || a.type === 'add_todo') {
    if (!tog) { toast('Set up Together first. Shopping and to-dos live there.'); return; }
    if (a.type === 'add_todo') shTouch('todo', { id: 'd' + uid(), text: String(a.text || '').slice(0, 120), who: '', due: '', done: false, by: SH.cfg.me, addedAt: now });
    else (a.items || []).slice(0, 30).forEach(function (n2) { n2 = String(n2).trim(); if (n2) shTouch('shop', { id: 'i' + uid(), name: n2.slice(0, 60), qty: '', got: false, n: 0, by: SH.cfg.me, addedAt: now, store: '', sec: guessSec(n2) }); });
  } else return;
  a.done = true; chatKeep(); save(true); askPaint(); toast('Done.');
};

/* ---------- 2. trip cost estimate that becomes a goal ---------- */
var TRIPP = null;
ACT.tripPlan = function () { aiGate(function () {
  var last = S.goals.filter(function (g) { return g.kind === 'trip' && g.trip && g.trip.from; }).pop(), t = TRIPP || { from: last ? last.trip.from : '', n: typeof SH !== 'undefined' && SH.on() ? 2 : 1, style: 'mid' };
  sheet(sxHead('Plan a trip') + '<p class="small muted" style="margin-top:0">Tally looks up current flight, lodging and daily costs, then you can save the total as a goal.</p><div class="fgrid">' + textField('tp_to', 'Where to', t.to || '', 'e.g. Lisbon') + textField('tp_from', 'Flying from', t.from || '', 'e.g. Boston') + textField('tp_dep', 'Leave', t.depart || '', '', 'date') + textField('tp_ret', 'Come back', t.ret || '', '', 'date') + '</div>' +
    '<label class="tp-label">Travelers</label>' + seg('tp_n', [[1, '1'], [2, '2'], [3, '3'], [4, '4']], t.n || 1) + '<label class="tp-label">Style</label>' + seg('tp_style', [['budget', 'Budget'], ['mid', 'Mid-range'], ['nice', 'Treat ourselves']], t.style || 'mid') +
    '<div id="tp_err"></div><div class="acts"><button class="tp-btn" data-act="tripPlanGo">Estimate the cost</button></div>');
}); };
ACT.tripPlanGo = function () {
  var t = { to: val('tp_to').trim(), from: val('tp_from').trim(), depart: val('tp_dep'), ret: val('tp_ret'), n: +val('tp_n') || 1, style: val('tp_style') || 'mid' }, err = !t.to || !t.from ? 'Say where from and where to.' : !t.depart || !t.ret ? 'Pick both dates.' : t.ret <= t.depart ? 'The return date has to be after you leave.' : t.depart < today() ? 'Pick dates in the future.' : '';
  if (err) { document.getElementById('tp_err').innerHTML = '<div class="tp-err">' + err + '</div>'; return; }
  TRIPP = t; sheet(sxHead('Plan a trip') + TP.loading('Looking up prices for ' + t.to + '. This takes about half a minute.'));
  aiTask('trip', { from: t.from, to: t.to, depart: t.depart, returnDate: t.ret, travelers: t.n, style: t.style }).then(function (j) { TRIPP.res = j.data; TRIPP.sources = j.sources || []; tripPlanShow(); })
    .catch(function (e) { sheet(sxHead('Plan a trip') + '<div class="tp-err">' + esc(e.message) + '</div><div class="acts"><button class="tp-btn" data-act="tripPlan">Try again</button></div>'); });
};
function tripPlanShow() {
  var t = TRIPP, r = t.res || {}, n = function (v) { return Math.max(0, Math.round(num(v))); }, f = r.flight || {}, l = r.lodging || {}, dy = r.daily || {}, o = r.other || {};
  var total = n(r.total) || n(f.total) + n(l.total) + n(dy.total) + n(o.total), kv = function (a, b, note) { return b ? '<div class="kv"><span>' + a + (note ? '<br><span class="small muted">' + esc(String(note).slice(0, 140)) + '</span>' : '') + '</span><b>' + money(b) + '</b></div>' : ''; };
  t.total = total; t.fare = n(f.perPersonLow) || n(f.perPersonTypical);
  sheet(sxHead(t.to + ', ' + shortDate(t.depart) + ' to ' + shortDate(t.ret)) + (r.summary ? '<p class="small" style="margin-top:0">' + esc(r.summary) + '</p>' : '') +
    '<div class="glass hero" style="padding:16px"><span class="label">Estimated total for ' + t.n + '</span><div class="big" style="font-size:44px">' + money(total) + '</div>' + (t.n > 1 ? '<div class="small muted">' + money(Math.round(total / t.n)) + ' each</div>' : '') + '</div>' +
    kv('Flights', n(f.total), f.note) + kv('Lodging' + (n(l.nights) ? ' · ' + n(l.nights) + ' nights' : ''), n(l.total), l.note) + kv('Food, getting around, things to do', n(dy.total), dy.note) + kv('Other', n(o.total), o.note) +
    ((r.tips || []).length ? '<label class="tp-label">Ways to spend less</label><ul class="small" style="padding-left:18px;margin:4px 0">' + r.tips.slice(0, 3).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') + (r.whenToBook ? '<p class="small muted">' + esc(r.whenToBook) + '</p>' : '') + aiSrcs(t.sources) +
    '<p class="small muted">An estimate from prices found online today. Check the real price before you book.</p>' +
    '<div class="acts">' + (typeof SH !== 'undefined' && SH.on() && SH.doc ? '<button class="tp-btn tp-ghost" data-act="tripSave" data-a="tog">Save as a Together goal</button>' : '') + '<button class="tp-btn" data-act="tripSave" data-a="mine">Save as my goal</button></div>');
}
ACT.tripSave = function (d) {
  var t = TRIPP; if (!t || !t.total) return; var name = 'Trip to ' + t.to;
  if (d.a === 'tog') { shTouch('goals', { id: 'g' + uid(), name: name, target: t.total, due: t.depart }); toast('Saved to Together. You can both add money to it.'); }
  else { S.goals.push({ id: 'g' + uid(), name: name, kind: 'trip', target: t.total, acct: '', manual: 0, due: t.depart, note: '', trip: { from: t.from, to: t.to, depart: t.depart, ret: t.ret, fare: t.fare || '', log: t.fare ? [{ d: today(), p: t.fare }] : [] } }); save(true); toast('Saved. It’s under Trips, and Tally will watch the fare.'); }
  TRIPP = null; closeSheet(); rerender();
};

/* ---------- 3. fare watch that checks itself ---------- */
function fareCheck(g, quiet) {
  var t = g.trip || {}; if (!t.from || !t.to || !t.depart || AIB['fare' + g.id]) return;
  AIC.fareAt = AIC.fareAt || {}; AIC.fareAt[g.id] = today(); aiKeep(); AIB['fare' + g.id] = true; if (!quiet) rerender();
  aiTask('fare', { from: t.from, to: t.to, depart: t.depart, returnDate: t.ret || '' }).then(function (j) {
    AIB['fare' + g.id] = false; var p = r2(num(j.data && j.data.price));
    if (p > 0) { delete t.note; t.log = t.log || []; t.log.push({ d: today(), p: p, auto: 1 }); g.trip = t; save(true); toast('Lowest fare found for ' + g.name + ': ' + money(p) + (j.data.airline ? ' on ' + j.data.airline : '') + (t.fare && p <= +t.fare ? '. That’s at or under your target.' : '.')); }
    else { t.note = { d: today(), t: String((j.data && j.data.note) || 'Couldn’t find a current fare for that route.').slice(0, 300) }; g.trip = t; save(true); if (!quiet) toast('No fare found for those dates. Details are under the trip.'); }
    if (VIEW === 'explore') rerender();
  }).catch(function (e) { AIB['fare' + g.id] = false; if (!quiet) toast(e.message); if (VIEW === 'explore') rerender(); });
}
ACT.fareCheck = function (d) { var g = byId(S.goals, d.id); if (g) aiGate(function () { fareCheck(g); }); };
var _tripCard9 = tripCard;
tripCard = function (g) {
  var t = g.trip || {}, h = _tripCard9(g); if (!CLOUD.on() || !t.from || !t.to || !t.depart || t.depart < today()) return h;
  var last = (t.log || []).filter(function (x) { return x.auto; }).pop();
  return h + '<div class="flex" style="margin:-4px 2px 12px;justify-content:space-between"><span class="small muted">' + (last ? 'Tally last checked ' + shortDate(last.d) + '. It checks weekly when you open Explore.' : 'Tally can look up the fare for you.') + (g.trip && g.trip.note ? '<br>Checked ' + shortDate(g.trip.note.d) + ': ' + esc(g.trip.note.t) : '') + '</span>' + aiBusyBtn('fare' + g.id, 'Check the fare now', 'fareCheck', { id: g.id, ghost: true }) + '</div>';
};

/* ---------- 4. weekly insights, market note, card offers (Explore) ---------- */
ACT.insightsGo = function () { aiGate(function () { aiRun('ins', aiTask('insights', {}, aiContext()), function (j) { AIC.insights = { at: today(), items: ((j.data && j.data.items) || []).slice(0, 3) }; aiKeep(); rerender(); }); }); };
ACT.briefGo = function () { if (!S.watch.length && !S.topics.length) { toast('Add a ticker or a news topic first.'); return; } aiGate(function () { aiRun('brief', aiTask('market', { tickers: S.watch.map(function (w) { return w.sym; }), topics: S.topics }), function (j) { AIC.brief = { at: today(), text: j.text, sources: j.sources || [] }; aiKeep(); rerender(); }); }); };
ACT.offersGo = function () { aiGate(function () {
  var td = today(), sp = byKey(spendIn(addDays(td, -90), td), function (x) { return x.cat || 'Other'; }), mo = {}; Object.keys(sp).forEach(function (k) { mo[k] = Math.round(sp[k] / 3); });
  var ints = {}; costsIn(yearStart(td), td, 'interest').forEach(function (x) { ints[x.src] = r2((ints[x.src] || 0) + +x.amt); });
  var ls = scoreSnaps(), sc = ls.length ? parseScore(ls[ls.length - 1].score) : null;
  var input = { cardsTheyHave: S.cards.filter(function (c) { return !c.off; }).map(function (c) { return { name: c.name, earns: c.perk || '' }; }), monthlySpendingByCategory: mo, balancesCostingInterest: S.cards.filter(function (c) { return !c.off && ints['c:' + c.id]; }).map(function (c) { return { card: c.name, balance: Math.round(cardBal(c)), interestPaidThisYear: Math.round(ints['c:' + c.id]) }; }), creditScore: sc ? sc.tu : null };
  aiRun('offers', aiTask('offers', input), function (j) { AIC.offers = { at: today(), text: j.text, sources: j.sources || [] }; aiKeep(); rerender(); });
}); };
var _explore9 = PAGES.explore;
PAGES.explore = function () {
  var h = _explore9(), td = today(), ins = AIC.insights, br = AIC.brief, of = AIC.offers, put = function (anchor, add) { var at = h.indexOf(anchor); h = at >= 0 ? h.slice(0, at) + add + h.slice(at) : h + add; };
  if (!CLOUD.on()) return h;
  var c1 = '<div class="tp-sect"><span>This week, from your numbers</span><span class="sp"></span>' + (ins ? '<button data-act="insightsGo">' + (AIB.ins ? 'Working…' : 'Refresh') + '</button>' : '') + '</div>' +
    (ins && ins.items.length ? '<div class="glass">' + ins.items.map(function (x) { return '<div class="tp-row static"><span class="tp-tile gold">' + TP.svg('spark') + '</span><span class="tp-t"><b>' + esc(x.title) + '</b><span>' + esc(x.text) + '</span></span></div>'; }).join('') + '</div><p class="small muted" style="margin:-4px 2px 12px">Written ' + shortDate(ins.at) + ' from your own numbers.</p>'
      : '<div class="glass pad"><p class="small" style="margin-top:0">Three things worth knowing from your spending, bills and goals this week.</p>' + aiBusyBtn('ins', 'Show me', 'insightsGo') + '</div>');
  put('<div class="tp-sect"><span>Trips', c1);
  put('<div class="tp-sect"><span>Markets you follow', '<button class="glass tp-row cta" data-act="tripPlan"><span class="tp-tile">' + TP.svg('plane') + '</span><span class="tp-t"><b>Plan a trip</b><span>Get a cost estimate from today’s prices and save it as a goal</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>');
  var c2 = '<div class="tp-sect"><span>This week in what you follow</span><span class="sp"></span>' + (br ? '<button data-act="briefGo">' + (AIB.brief ? 'Working…' : 'Refresh') + '</button>' : '') + '</div><div class="glass pad">' + (br ? '<div class="aitext">' + mdLite(br.text) + '</div>' + aiSrcs(br.sources) + '<p class="small muted mb0">Written ' + shortDate(br.at) + '.</p>' : '<p class="small" style="margin-top:0">A short note on what moved this week for your tickers and topics, and why.</p>' + aiBusyBtn('brief', 'Write this week’s note', 'briefGo')) + '</div>' +
    '<div class="tp-sect"><span>Card offers that fit you</span><span class="sp"></span>' + (of ? '<button data-act="offersGo">' + (AIB.offers ? 'Working…' : 'Check again') + '</button>' : '') + '</div><div class="glass pad">' + (of ? '<div class="aitext">' + mdLite(of.text) + '</div>' + aiSrcs(of.sources) + '<p class="small muted mb0">Checked ' + shortDate(of.at) + '. Offers change; confirm on the card’s own site.</p>' : '<p class="small" style="margin-top:0">Looks up current sign-up bonuses and 0% offers that match how you spend, and what moving a balance would save.</p>' + aiBusyBtn('offers', 'Check offers', 'offersGo')) + '</div>';
  put('<p class="small muted">For following along', c2);
  /* weekly, and only when you're here: refresh insights and check one trip's fare */
  if (S.profile.aiOk && !PAGES.explore.auto) { PAGES.explore.auto = true; setTimeout(function () {
    PAGES.explore.auto = false; if (VIEW !== 'explore') return; var wk = addDays(today(), -7);
    if (ins && ins.at < wk && !AIB.ins) ACT.insightsGo();
    var g = S.goals.filter(function (x) { var t = x.kind === 'trip' && x.trip; if (!t || !t.from || !t.to || !t.depart || t.depart < today()) return false; var last = (t.log || []).filter(function (l) { return l.auto; }).pop(); return last && last.d < wk && (AIC.fareAt || {})[x.id] !== today(); })[0];
    if (g) fareCheck(g, true);
  }, 1500); }
  return h;
};

/* ---------- 5. Together: monthly recap, fair split, shopping help ---------- */
function togContext(ym) {
  var me = shMe(), th = shThem(), nm = function (id) { return shPerson(id).name; }, mon = function (m) { return shLive('exp').filter(function (x) { return String(x.date).slice(0, 7) === m; }); };
  var pm = addMonths(ym + '-01', -1).slice(0, 7), sum = function (l) { var cat = {}, by = {}; l.forEach(function (x) { cat[x.cat || 'Other'] = Math.round((cat[x.cat || 'Other'] || 0) + +x.amt); by[nm(x.payer)] = Math.round((by[nm(x.payer)] || 0) + +x.amt); }); return { total: Math.round(sumAmt(l)), byCategory: cat, paidBy: by, count: l.length }; };
  var net = shNet();
  return { people: [me.name, th.name], howTheyPay: howWePay(), month: ym, thisMonth: sum(mon(ym)), lastMonth: sum(mon(pm)), biggest: mon(ym).slice().sort(function (a, b) { return b.amt - a.amt; }).slice(0, 6).map(function (x) { return { what: x.note || x.cat, amount: +x.amt, paidBy: nm(x.payer), date: x.date }; }),
    balanceNow: Math.abs(net) < 0.5 ? 'even' : (net > 0 ? th.name + ' owes ' + me.name : me.name + ' owes ' + th.name) + ' ' + money(Math.abs(net), 1),
    paybacksThisMonth: shLive('settle').filter(function (x) { return String(x.date).slice(0, 7) === ym; }).map(function (x) { return { from: nm(x.from), amount: +x.amt }; }),
    sharedGoals: shLive('goals').map(function (g) { var cs = shLive('contrib').filter(function (c) { return c.goal === g.id; }); return { name: g.name, target: +g.target || 0, saved: Math.round(sumAmt(cs)), by: g.due || '', addedThisMonth: Math.round(sumAmt(cs.filter(function (c) { return String(c.date).slice(0, 7) === ym; }))) }; }) };
}
ACT.recapGo = function (d) { var ym = d.a || today().slice(0, 7); aiGate(function () { aiRun('recap', aiTask('recap', { month: MONTHS[+ym.slice(5) - 1] + ' ' + ym.slice(0, 4) }, togContext(ym)), function (j) { shTouch('recaps', { id: 'r' + ym, month: ym, text: j.text, by: SH.cfg.me, date: today() }); rerender(); }); }); };
function fairPct(pid) { var ps = shLive('people'), tot = 0, mine = 0; ps.forEach(function (p) { tot += +p.income || 0; if (p.id === pid) mine = +p.income || 0; }); return tot > 0 && ps.every(function (p) { return +p.income > 0; }) ? Math.round(mine / tot * 100) : null; }
function fairOn() { var pr = shLive('prefs').filter(function (x) { return x.id === 'split'; })[0]; return !!(pr && pr.on) && fairPct(SH.cfg.me) != null; }
ACT.fairSplit = function () {
  var me = shMe(), th = shThem(), p = S.profile.pay || {}, guess = p.amt ? Math.round((+p.amt) * (+p.every === 15 ? 2 : +p.every === 30 ? 1 : 30.44 / (+p.every || 7))) : '';
  sheet(sxHead('Fair split') + '<p class="small muted" style="margin-top:0">Some couples split shared costs by what each brings home, not down the middle. Type each person’s monthly take-home and Tally works out the shares. Both of you can see these numbers.</p><div class="fgrid">' + moneyField('fs_me', me.name + ' takes home a month', me.income || guess) + moneyField('fs_th', th.name + ' takes home a month', th.income || '') + '</div><div id="fs_out" class="deep small" style="margin-top:10px"></div>' +
    '<label class="tp-opt mt"><input type="checkbox" id="fs_on" ' + (fairOn() ? 'checked' : '') + '><span><b>Use this for new shared expenses</b><span>New ones start at these shares, not 50/50. You can still change any single expense.</span></span></label><div class="acts"><button class="tp-btn" data-act="fairSave">Save</button></div>');
  fairLine();
};
function fairLine() { var o = document.getElementById('fs_out'); if (!o) return; var a = num(val('fs_me')), b = num(val('fs_th')), me = shMe(), th = shThem(); if (!(a > 0 && b > 0)) { o.textContent = 'Type both amounts to see the shares.'; return; } var pa = Math.round(a / (a + b) * 100); o.innerHTML = '<b>' + esc(me.name) + ' ' + pa + '% · ' + esc(th.name) + ' ' + (100 - pa) + '%</b><br>On a $100 shared bill: ' + esc(me.name) + ' ' + money(pa) + ', ' + esc(th.name) + ' ' + money(100 - pa) + '. Down the middle would be $50 each.'; }
document.addEventListener('input', function (e) { if (e.target && (e.target.id === 'fs_me' || e.target.id === 'fs_th')) fairLine(); });
ACT.fairSave = function () { var me = JSON.parse(JSON.stringify(shMe())), th = JSON.parse(JSON.stringify(shThem())); me.income = r2(num(val('fs_me'))) || ''; th.income = r2(num(val('fs_th'))) || ''; shTouch('people', me); if (th.id) shTouch('people', th); shTouch('prefs', { id: 'split', on: checked('fs_on') }); closeSheet(); rerender(); toast('Saved.'); };
var _shExp9 = ACT.shExp;
ACT.shExp = function (d) { _shExp9.apply(this, arguments); if (!(d && d.id) && SHX && fairOn()) { SHX.split = 'pct'; SHX.pct = fairPct(SH.cfg.me); shExpSheet(); } };
var _qaTogNow9 = ACT.qaTogNow;
ACT.qaTogNow = function () { try { if (fairOn()) { var s1 = document.getElementById('qs_split'), s2 = document.getElementById('qs_pct'); if (s1 && s1.value === 'half') { s1.value = 'pct'; if (s2) s2.value = fairPct(SH.cfg.me); } } } catch (e) {} return _qaTogNow9.apply(this, arguments); };
var _together9 = togetherPage;
togetherPage = function () {
  var h = _together9(); if (!SH.on() || !SH.doc || SHV !== 'money' || !shLive('people').length) return h;
  var td = today(), ym = td.slice(0, 7), last = addMonths(ym + '-01', -1).slice(0, 7), rc = shLive('recaps').sort(function (a, b) { return a.month < b.month ? 1 : -1; })[0], fp = fairPct(SH.cfg.me), me = shMe(), th = shThem();
  /* early in the month, offer last month's recap; after that, this month so far */
  var want = parseD(td).getDate() <= 7 && shLive('exp').some(function (x) { return String(x.date).slice(0, 7) === last; }) ? last : ym, wname = MONTHS[+want.slice(5) - 1];
  var add = '<div class="tp-sect"><span>Recap</span><span class="sp"></span>' + (CLOUD.on() && rc ? '<button data-act="recapGo" data-a="' + want + '">' + (AIB.recap ? 'Working…' : (rc.month === want ? 'Rewrite ' : 'Write ') + wname) + '</button>' : '') + '</div>' +
    (rc ? '<details class="glass pad recap"' + (rc.month === want ? ' open' : '') + '><summary><b>' + MONTHS[+rc.month.slice(5) - 1] + ' recap</b><span class="small muted"> · written ' + shortDate(rc.date) + ' by ' + esc(shPerson(rc.by).name) + '</span></summary><div class="aitext">' + mdLite(rc.text) + '</div></details>'
      : '<div class="glass pad"><p class="small" style="margin-top:0">A short write-up of your shared month: where it went, who paid, what changed, and a suggestion or two. You both see the same one.</p>' + (CLOUD.on() ? '<button class="tp-btn tp-sm" data-act="recapGo" data-a="' + want + '"' + (AIB.recap ? ' disabled' : '') + '>' + (AIB.recap ? 'Working…' : 'Write the ' + wname + ' recap') + '</button><p class="small muted mb0">Uses only what’s in Together, not your own accounts.</p>' : '<p class="small muted mb0">Sign in to use this.</p>') + '</div>') +
    '<button class="glass tp-row cta" data-act="fairSplit"><span class="tp-tile">' + TP.svg('sliders') + '</span><span class="tp-t"><b>Fair split</b><span>' + (fp != null ? esc(me.name) + ' ' + fp + '% · ' + esc(th.name) + ' ' + (100 - fp) + '%' + (fairOn() ? ' · used for new expenses' : ' · not in use') : 'Split by what each of you takes home, not 50/50') + '</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>';
  var at = h.indexOf('<div class="tp-sect"><span>Shared goals</span>'); return at >= 0 ? h.slice(0, at) + add + h.slice(at) : h + add;
};
PAGES.together = togetherPage;
var MEAL = null;
ACT.mealGo = function () { var q = val('sh_meal').trim(); if (!q) { toast('Say what you’re making or planning.'); return; } aiGate(function () {
  aiRun('meal', aiTask('shop', { request: q, stores: shStores().map(function (s) { return { id: s.id, name: s.name }; }), sections: SECS, alreadyOnList: shLive('shop').filter(function (x) { return !x.got; }).map(function (x) { return x.name; }).slice(0, 60) }), function (j) {
    MEAL = { q: q, items: ((j.data && j.data.items) || []).filter(function (x) { return x && x.name; }).slice(0, 14), recipe: recipeClean(j.data && j.data.recipe) }; if (!MEAL.items.length && !MEAL.recipe) { toast('Couldn’t come up with a list for that. Try different words.'); rerender(); return; }
    var st = {}; shStores().forEach(function (s) { st[s.id] = s.name; });
    rerender(); sheet(sxHead('For “' + q.slice(0, 40) + '”') + '<p class="small muted" style="margin-top:0">Untick anything you already have.</p><div class="glass">' + MEAL.items.map(function (x, i) { return '<label class="tp-row static" for="ml_' + i + '"><input type="checkbox" class="tick" id="ml_' + i + '" checked><span class="tp-t"><b>' + esc((x.qty ? x.qty + ' ' : '') + x.name) + '</b><span>' + esc([SECS.indexOf(x.section) >= 0 ? x.section : guessSec(x.name), st[x.store] || ''].filter(Boolean).join(' · ')) + '</span></span></label>'; }).join('') + '</div>' + (MEAL.recipe ? '<details class="glass pad recipebox" open><summary><b>' + esc(MEAL.recipe.title) + '</b><span class="small muted"> · ' + recipeMeta(MEAL.recipe) + '</span></summary>' + recipeBody(MEAL.recipe) + '</details><label class="tp-opt"><input type="checkbox" id="ml_save" checked><span><b>Keep this recipe</b><span>Saves it under Recipes on the Shopping tab for both of you.</span></span></label>' : '') + '<div class="acts"><button class="tp-btn" data-act="mealAdd">' + (MEAL.items.length ? 'Add to the list' : 'Save') + '</button></div>');
  });
}); };
ACT.mealAdd = function () {
  if (!MEAL) return; var now = new Date().toISOString(), st = {}, n = 0; shStores().forEach(function (s) { st[s.id] = 1; });
  MEAL.items.forEach(function (x, i) { if (!checked('ml_' + i)) return; var nm = String(x.name).trim().slice(0, 60), old = shLive('shop').filter(function (y) { return y.name.toLowerCase() === nm.toLowerCase(); })[0];
    if (old) { old.got = false; old.addedAt = now; old.by = SH.cfg.me; shTouch('shop', old); } else shTouch('shop', { id: 'i' + uid(), name: nm, qty: String(x.qty || '').slice(0, 12), got: false, n: 0, by: SH.cfg.me, addedAt: now, store: st[x.store] ? x.store : '', sec: SECS.indexOf(x.section) >= 0 ? x.section : guessSec(nm) }); n++; });
  var kept = MEAL.recipe && checked('ml_save'); if (kept) shTouch('recipes', { id: 'r' + uid(), title: MEAL.recipe.title, serves: MEAL.recipe.serves, minutes: MEAL.recipe.minutes, ingredients: MEAL.recipe.ingredients, steps: MEAL.recipe.steps, by: SH.cfg.me, date: today(), asked: MEAL.q.slice(0, 80) });
  MEAL = null; closeSheet(); rerender(); toast((n ? 'Added ' + n + ' to the list' : 'Nothing added to the list') + (kept ? ' and saved the recipe.' : '.'));
};
var _shopPage9 = shopPage;
shopPage = function () { var h = _shopPage9(); if (!CLOUD.on()) return h; return h + '<div class="tp-sect"><span>Plan a meal</span></div><div class="glass pad"><div class="addline"><input class="tp-input" id="sh_meal" placeholder="e.g. tacos for 4 on Friday" autocomplete="off" enterkeyhint="go" aria-label="Describe a meal or occasion"><button class="tp-btn" data-act="mealGo"' + (AIB.meal ? ' disabled' : '') + '>' + (AIB.meal ? 'Working…' : 'Suggest') + '</button></div><p class="small muted mb0">Tally suggests what to buy, sorted into your stores and aisles, and writes out the recipe. You pick what goes on the list.</p></div>' + recipesList(); };
document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'sh_meal') { e.preventDefault(); ACT.mealGo(); } });

/* ---------- Together: notes on any item. Each note is its own entry, so two people writing at once both keep theirs. ---------- */
TP.icons.note = '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h5"/>';
function notesOn(key) { return shLive('notes').filter(function (n) { return n.on === key; }).sort(function (a, b) { return (a.at || '') < (b.at || '') ? -1 : 1; }); }
function noteBtn(list, id, title, wide) {
  var n = notesOn(list + ':' + id).length;
  return wide ? '<button class="tp-btn tp-ghost tp-sm" data-act="notes" data-a="' + list + ':' + esc(id) + '">' + TP.svg('note') + ' Notes' + (n ? ' · ' + n : '') + '</button>'
    : '<button class="notebtn' + (n ? ' has' : '') + '" data-act="notes" data-a="' + list + ':' + esc(id) + '" aria-label="Notes on ' + esc(title) + (n ? ', ' + n : '') + '">' + TP.svg('note') + (n ? '<em>' + n + '</em>' : '') + '</button>';
}
var NOTEK = '';
function noteTitle(key) { var i = key.indexOf(':'), list = key.slice(0, i), id = key.slice(i + 1), x = shLive(list).filter(function (y) { return y.id === id; })[0]; return x ? (x.text || x.name || x.title || 'Item') : 'Item'; }
function notesSheet(key, keepText) {
  NOTEK = key; var list = notesOn(key), ttl = noteTitle(key), kind = { todo: 'To-do', shop: 'Shopping list', goals: 'Shared goal', plans: 'Calendar', recipes: 'Recipe', songs: 'Song' }[key.split(':')[0]] || 'Together';
  sheet(sxHead(ttl) + '<p class="small muted" style="margin:-4px 0 10px">' + kind + ' · notes you both see</p>' +
    (list.length ? '<div class="notes">' + list.map(function (n) { var mine = n.by === SH.cfg.me; return '<div class="nt' + (mine ? ' me' : '') + '"><div class="nth"><b>' + esc(mine ? 'You' : shPerson(n.by).name) + '</b><span>' + esc(agoTxt(n.at)) + '</span>' + (mine ? '<button data-act="noteDel" data-id="' + n.id + '" aria-label="Delete this note">' + TP.svg('close', 2.2) + '</button>' : '') + '</div><div class="ntt">' + esc(n.text) + '</div></div>'; }).join('') + '</div>' : '<div class="empty" style="padding:10px 0 14px">No notes yet. Brand, size, a link, who’s doing what, anything the other person should know.</div>') +
    '<textarea class="tp-input" id="nt_text" rows="3" placeholder="Write a note" aria-label="Write a note">' + esc(keepText || '') + '</textarea><div class="acts"><button class="tp-btn" data-act="noteAdd">Add note</button></div>');
  var box = document.querySelector('#sheet .notes'); if (box) box.scrollTop = box.scrollHeight;
}
ACT.notes = function (d) {
  notesSheet(d.a); var key = d.a, had = notesOn(key).length;
  /* pick up anything your partner just wrote */
  try { var p = SH.pull && SH.pull(); if (p && p.then) p.then(function () { var t = document.getElementById('nt_text'); if (NOTEK === key && document.getElementById('sheet') && t && notesOn(key).length !== had) notesSheet(key, t.value); }).catch(function () {}); } catch (e) {}
};
ACT.noteAdd = function () {
  var t = val('nt_text').trim(); if (!t || !NOTEK) return;
  shTouch('notes', { id: 'n' + uid(), on: NOTEK, by: SH.cfg.me, at: new Date().toISOString(), text: t.slice(0, 1000), ttl: String(noteTitle(NOTEK)).slice(0, 40) });
  render._keep = true; render(); notesSheet(NOTEK); var i = document.getElementById('nt_text'); if (i && window.innerWidth > 700) i.focus();
};
ACT.noteDel = function (d, el) { armDelete(el, function () { var n = shLive('notes').filter(function (x) { return x.id === d.id; })[0]; if (!n || n.by !== SH.cfg.me) return; n.del = true; shTouch('notes', n); render._keep = true; render(); notesSheet(NOTEK); }); };
/* the same notes from an item's edit sheet (to-do, shopping item, calendar date) */
['todoEdit', 'shopEdit', 'planEdit'].forEach(function (name) {
  var orig = ACT[name], list = { todoEdit: 'todo', shopEdit: 'shop', planEdit: 'plans' }[name]; if (!orig) return;
  ACT[name] = function (d) { orig.apply(this, arguments); var acts = document.querySelector('#sheet .acts'); if (!d || !d.id || !acts || !shLive(list).some(function (x) { return x.id === d.id; })) return; acts.insertAdjacentHTML('beforebegin', '<div style="margin-top:12px">' + noteBtn(list, d.id, '', 1) + '</div>'); };
});

/* ---------- recipes that come with a meal plan ---------- */
function recipeClean(r) { if (!r || !r.title || !Array.isArray(r.steps) || !r.steps.length) return null; var S1 = function (x) { return String(x == null ? '' : x).trim().slice(0, 400); }; return { title: S1(r.title).slice(0, 70), serves: Math.round(num(r.serves)) || '', minutes: Math.round(num(r.minutes)) || '', ingredients: (r.ingredients || []).map(S1).filter(Boolean).slice(0, 30), steps: r.steps.map(S1).filter(Boolean).slice(0, 12) }; }
function recipeMeta(r) { return [r.minutes ? r.minutes + ' min' : '', r.serves ? 'serves ' + r.serves : ''].filter(Boolean).join(' · ') || 'recipe'; }
function recipeBody(r) { return (r.ingredients.length ? '<label class="tp-label">Ingredients</label><ul class="recing">' + r.ingredients.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') + '<label class="tp-label">Steps</label><ol class="recsteps">' + r.steps.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>'; }
function recipesList() { var l = shLive('recipes').sort(function (a, b) { return (a.date || '') < (b.date || '') ? 1 : -1; }); if (!l.length) return ''; return '<div class="tp-sect"><span>Recipes · ' + l.length + '</span></div><div class="glass">' + l.slice(0, 30).map(function (r) { return '<button class="tp-row" data-act="recipeOpen" data-id="' + r.id + '"><span class="tp-tile">' + TP.svg('note') + '</span><span class="tp-t"><b>' + esc(r.title) + '</b><span>' + esc(recipeMeta(r) + ' · saved ' + shortDate(r.date)) + '</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>'; }).join('') + '</div>'; }
ACT.recipeOpen = function (d) { var r = shLive('recipes').filter(function (x) { return x.id === d.id; })[0]; if (!r) return; r.ingredients = r.ingredients || []; r.steps = r.steps || [];
  sheet(sxHead(r.title) + '<p class="small muted" style="margin:-4px 0 6px">' + recipeMeta(r) + '</p>' + recipeBody(r) + '<div class="flex mt">' + noteBtn('recipes', r.id, r.title, 1) + '<button class="tp-btn tp-ghost tp-sm" data-act="recipeShop" data-id="' + r.id + '">Put ingredients on the list</button></div><div class="acts"><button class="tp-btn tp-danger" data-act="shDel" data-list="recipes" data-id="' + r.id + '" data-label="Delete">Delete</button><button class="tp-btn" data-act="close">Done</button></div>'); };
ACT.recipeShop = function (d) { var r = shLive('recipes').filter(function (x) { return x.id === d.id; })[0]; if (!r) return; var now = new Date().toISOString(), n = 0;
  (r.ingredients || []).forEach(function (line) { var m = /^([\d./½¼¾]+(?:\s*(?:lb|lbs|oz|g|kg|cups?|tbsp|tsp|cloves?|cans?|bunch|pinch|ml|l)\b)?)\s+(.+)$/i.exec(line), nm = (m ? m[2] : line).replace(/,.*$/, '').trim().slice(0, 60), qty = m ? m[1].slice(0, 12) : ''; if (!nm || /^(salt|pepper|water|salt and pepper)$/i.test(nm)) return;
    var old = shLive('shop').filter(function (y) { return y.name.toLowerCase() === nm.toLowerCase(); })[0]; if (old) { if (!old.got) return; old.got = false; old.addedAt = now; old.by = SH.cfg.me; shTouch('shop', old); } else shTouch('shop', { id: 'i' + uid(), name: nm, qty: qty, got: false, n: 0, by: SH.cfg.me, addedAt: now, store: '', sec: guessSec(nm) }); n++; });
  closeSheet(); rerender(); toast(n ? 'Added ' + n + ' to the list. Take off anything you already have.' : 'Everything is already on the list.'); };

/* ---------- Together calendar: month and week views, repeating dates, holidays, and a planner ---------- */
var TCAL = { view: 'month', ym: '', sel: '', wk: '' };
function planDates(x, from, to) {
  if (!x.rep) return x.date >= from && x.date <= to ? [x.date] : [];
  var out = [], b = parseD(x.date), n = 0, d = x.date, g = 0;
  /* jump close to the window first so old weekly dates don't loop for years */
  if (d < from) { var gap = daysBetween(d, from); n = x.rep === 'w' ? Math.floor(gap / 7) : x.rep === '2w' ? Math.floor(gap / 14) : x.rep === 'm' ? Math.max(0, Math.floor(gap / 31) - 1) : Math.max(0, Math.floor(gap / 366) - 1); }
  for (; g < 400; g++, n++) { d = x.rep === 'w' ? addDays(x.date, 7 * n) : x.rep === '2w' ? addDays(x.date, 14 * n) : x.rep === 'm' ? ymd(clampDay(b.getFullYear(), b.getMonth() + n, b.getDate())) : ymd(clampDay(b.getFullYear() + n, b.getMonth(), b.getDate())); if (d > to) break; if (d >= from) out.push(d); }
  return out;
}
shAgenda = function (from, to) {
  var out = []; shLive('plans').forEach(function (x) { planDates(x, from, to).forEach(function (d) { out.push({ k: 'plan', d: d, t: x.time || '', x: x }); }); });
  return out.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : (a.t || '99') < (b.t || '99') ? -1 : 1; });
};
var REPTXT = { w: 'every week', '2w': 'every 2 weeks', m: 'every month', y: 'every year' };
function nthDow(y, m, dow, n) { var d = new Date(y, m, 1), off = (dow - d.getDay() + 7) % 7; return ymd(new Date(y, m, 1 + off + 7 * (n - 1))); }
function lastDow(y, m, dow) { var d = new Date(y, m + 1, 0), off = (d.getDay() - dow + 7) % 7; return ymd(new Date(y, m + 1, -off)); }
function easter(y) { var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31), da = (h + l - 7 * m + 114) % 31 + 1; return ymd(new Date(y, mo - 1, da)); }
var HOLMEMO = {};
function holidays(y) {
  if (HOLMEMO[y]) return HOLMEMO[y]; var f = function (m, d) { return ymd(new Date(y, m, d)); }, o = {};
  [[f(0, 1), 'New Year’s Day'], [nthDow(y, 0, 1, 3), 'Martin Luther King Jr. Day'], [f(1, 14), 'Valentine’s Day'], [nthDow(y, 1, 1, 3), 'Presidents’ Day'], [easter(y), 'Easter'], [nthDow(y, 4, 0, 2), 'Mother’s Day'], [lastDow(y, 4, 1), 'Memorial Day'], [f(5, 19), 'Juneteenth'], [nthDow(y, 5, 0, 3), 'Father’s Day'], [f(6, 4), 'Independence Day'], [nthDow(y, 8, 1, 1), 'Labor Day'], [f(9, 31), 'Halloween'], [f(10, 11), 'Veterans Day'], [nthDow(y, 10, 4, 4), 'Thanksgiving'], [f(11, 24), 'Christmas Eve'], [f(11, 25), 'Christmas'], [f(11, 31), 'New Year’s Eve']].forEach(function (h) { o[h[0]] = h[1]; });
  return (HOLMEMO[y] = o);
}
function holOn() { var p = shLive('prefs').filter(function (x) { return x.id === 'hol'; })[0]; return !p || p.on !== false; }
function holName(d) { return holOn() ? holidays(+d.slice(0, 4))[d] || '' : ''; }
ACT.holToggle = function () { shTouch('prefs', { id: 'hol', on: !holOn() }); rerender(); };
function tcalWeekStart(d) { var ws = 0, x = parseD(d); return addDays(d, -((x.getDay() - ws + 7) % 7)); }
function tcalDayRows(d, byDay) {
  var hn = holName(d), list = byDay[d] || [];
  return (hn ? '<div class="tp-row static"><span class="tp-tile cd-holt">' + TP.svg('spark') + '</span><span class="tp-t"><b>' + esc(hn) + '</b><span>Holiday</span></span></div>' : '') +
    list.map(function (e) { var x = e.x; return '<div class="rowwrap"><button class="tp-row" data-act="planEdit" data-id="' + x.id + '"><span class="tp-tile cd-plan">' + TP.svg('calendar') + '</span><span class="tp-t"><b>' + esc(x.title) + '</b><span>' + esc([timeTxt(x.time), x.who ? (x.who === SH.cfg.me ? 'You' : shPerson(x.who).name) : 'Both of you', x.rep ? 'Repeats ' + REPTXT[x.rep] : '', x.note || ''].filter(Boolean).join(' · ')) + '</span></span></button>' + noteBtn('plans', x.id, x.title).replace('class="notebtn', 'class="notebtn rowgear') + '</div>'; }).join('');
}
var _plansList10 = plansPage;
plansPage = function () {
  var td = today(), v = TCAL.view; if (!TCAL.sel) TCAL.sel = td; if (!TCAL.ym) TCAL.ym = td.slice(0, 7); if (!TCAL.wk) TCAL.wk = tcalWeekStart(td);
  var h = (CLOUD.on() ? '<div class="glass pad tp-rise"><div class="addline"><input class="tp-input" id="tc_ask" placeholder="e.g. weekend in Montreal, Feb 12 to 15" autocomplete="off" enterkeyhint="go" aria-label="Describe something to plan"><button class="tp-btn" data-act="planIdeas"' + (AIB.plan ? ' disabled' : '') + '>' + (AIB.plan ? 'Working…' : 'Plan it') + '</button></div><p class="small muted mb0">A trip, a visit, a night out. Tally comes back with ideas, a cost, how to save for it, and dates to add.</p></div>' : '') +
    '<div class="flex" style="flex-wrap:nowrap;margin-bottom:10px"><div class="seg grow" role="tablist">' + [['month', 'Month'], ['week', 'Week'], ['list', 'List']].map(function (t) { return '<button role="tab" aria-selected="' + (v === t[0]) + '" class="' + (v === t[0] ? 'on' : '') + '" data-act="tcalView" data-a="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div><button class="tp-btn tp-sm" data-act="planEdit" data-date="' + TCAL.sel + '" aria-label="Add to the calendar">' + TP.svg('plus', 2.4) + ' Add</button></div>';
  if (v === 'list') return h + _plansList10().replace('<button class="tp-btn tp-block tp-rise" data-act="planEdit">+ Add to the calendar</button>', '') + tcalFoot();
  var ws = 0, names = [0, 1, 2, 3, 4, 5, 6].map(function (i) { return DOW[(ws + i) % 7]; });
  if (v === 'month') {
    var first = TCAL.ym + '-01', start = tcalWeekStart(first), end = addDays(tcalWeekStart(monthEnd(first)), 6), byDay = {}, fd = parseD(first);
    shAgenda(start, end).forEach(function (e) { (byDay[e.d] = byDay[e.d] || []).push(e); });
    h += '<div class="flex calnav" style="justify-content:space-between"><button class="ibtn sm" data-act="tcalNav" data-a="-1" aria-label="Earlier month">' + TP.svg('back') + '</button><b class="disp" style="font-size:18px">' + MONTHS[fd.getMonth()] + ' ' + fd.getFullYear() + '</b><span class="flex" style="gap:6px;flex-wrap:nowrap">' + (TCAL.ym !== td.slice(0, 7) ? '<button class="pillbtn sm" data-act="tcalNav" data-a="0">Today</button>' : '') + '<button class="ibtn sm" data-act="tcalNav" data-a="1" aria-label="Later month">' + TP.svg('chev') + '</button></span></div>';
    h += '<div class="glass cal"><div class="calhead">' + names.map(function (n) { return '<span>' + n + '</span>'; }).join('') + '</div>';
    for (var wk = start; wk <= end; wk = addDays(wk, 7)) { h += '<div class="calrow">'; for (var i = 0; i < 7; i++) { var d = addDays(wk, i), l = byDay[d] || [], hn = holName(d);
      h += '<button class="calday' + (d.slice(0, 7) !== TCAL.ym ? ' out' : '') + (d === td ? ' today' : '') + (d === TCAL.sel ? ' sel' : '') + (d < td ? ' past' : '') + '" data-act="tcalDay" data-a="' + d + '" aria-label="' + esc(dowDate(d) + (l.length ? ', ' + l.length + ' on the calendar' : '') + (hn ? ', ' + hn : '')) + '"><b>' + (+d.slice(8)) + '</b><span class="tdots">' + (hn ? '<i class="cd-hol"></i>' : '') + l.slice(0, 3).map(function () { return '<i class="cd-plan"></i>'; }).join('') + '</span></button>'; } h += '</div>'; }
    h += '</div>';
    var rows = tcalDayRows(TCAL.sel, byDay), n = daysBetween(td, TCAL.sel);
    h += '<div class="tp-sect"><span>' + esc(n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : dowDate(TCAL.sel)) + '</span><span class="sp"></span><button data-act="planEdit" data-date="' + TCAL.sel + '">+ Add here</button></div><div class="glass">' + (rows || '<div class="empty">Nothing on this day.</div>') + '</div>';
  } else {
    var w0 = TCAL.wk, w6 = addDays(w0, 6), byW = {}; shAgenda(w0, w6).forEach(function (e) { (byW[e.d] = byW[e.d] || []).push(e); });
    h += '<div class="flex calnav" style="justify-content:space-between"><button class="ibtn sm" data-act="tcalNav" data-a="-1" aria-label="Earlier week">' + TP.svg('back') + '</button><b class="disp" style="font-size:18px">' + shortDate(w0) + ' to ' + shortDate(w6) + '</b><span class="flex" style="gap:6px;flex-wrap:nowrap">' + (w0 !== tcalWeekStart(td) ? '<button class="pillbtn sm" data-act="tcalNav" data-a="0">This week</button>' : '') + '<button class="ibtn sm" data-act="tcalNav" data-a="1" aria-label="Later week">' + TP.svg('chev') + '</button></span></div>';
    for (var k = 0; k < 7; k++) { var dd = addDays(w0, k), rr = tcalDayRows(dd, byW), nn = daysBetween(td, dd);
      h += '<div class="tp-sect sub' + (dd === td ? ' now' : '') + '"><span>' + esc(nn === 0 ? 'Today · ' + shortDate(dd) : dowDate(dd)) + '</span><span class="sp"></span><button data-act="planEdit" data-date="' + dd + '" aria-label="Add on ' + esc(dowDate(dd)) + '">+ Add</button></div>' + (rr ? '<div class="glass">' + rr + '</div>' : '<p class="small muted weekempty">Nothing planned</p>'); }
  }
  return h + tcalFoot();
};
function tcalFoot() { return '<div class="flex" style="justify-content:space-between;margin-top:6px"><span class="small muted">' + (holOn() ? '<i class="cd-hol tdot"></i>US holidays shown' : 'Holidays hidden') + '</span><button class="pillbtn sm" data-act="holToggle">' + (holOn() ? 'Hide holidays' : 'Show holidays') + '</button></div><p class="small muted">Dates that repeat (birthdays, anniversaries, a weekly class) are set with “Repeats” when you add one. These also show on your own calendar on Tally’s Home.</p>'; }
ACT.tcalView = function (d) { TCAL.view = d.a; if (d.a === 'week') TCAL.wk = tcalWeekStart(TCAL.sel || today()); if (d.a === 'month') TCAL.ym = (TCAL.sel || today()).slice(0, 7); render._keep = true; render(); };
ACT.tcalDay = function (d) { TCAL.sel = d.a; TCAL.ym = d.a.slice(0, 7); render._keep = true; render(); };
ACT.tcalNav = function (d) { var td = today(), n = +d.a;
  if (TCAL.view === 'week') { TCAL.wk = n ? addDays(TCAL.wk, 7 * n) : tcalWeekStart(td); TCAL.sel = n ? TCAL.wk : td; }
  else { TCAL.ym = n ? addMonths(TCAL.ym + '-01', n).slice(0, 7) : td.slice(0, 7); TCAL.sel = TCAL.ym === td.slice(0, 7) ? td : TCAL.ym + '-01'; }
  render._keep = true; render(); };
document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'tc_ask') { e.preventDefault(); ACT.planIdeas(); } });

/* the planner: ask for a trip or an outing, get ideas, a cost, a way to save, and dates to add */
var PLANR = null;
ACT.planIdeas = function () { var q = val('tc_ask').trim(); if (!q) { toast('Say what you’d like to plan, and roughly when.'); return; } aiGate(function () {
  var lastTrip = S.goals.filter(function (g) { return g.kind === 'trip' && g.trip && g.trip.from; }).pop();
  aiRun('plan', aiTask('plan', { request: q, people: [shMe().name, shThem().name], travelers: 2, leavingFrom: lastTrip ? lastTrip.trip.from : '', alreadyOnCalendar: shAgenda(today(), addDays(today(), 120)).slice(0, 12).map(function (e) { return e.d + ' ' + e.x.title; }) }), function (j) {
    var r = j.data || {}, okD = function (x) { return /^\d{4}-\d\d-\d\d$/.test(x || '') ? x : ''; }, L = function (a, n) { return (Array.isArray(a) ? a : []).map(function (x) { return String(x).trim().slice(0, 240); }).filter(Boolean).slice(0, n); };
    PLANR = { q: q, title: String(r.title || q).slice(0, 60), start: okD(r.start), end: okD(r.end), summary: String(r.summary || '').slice(0, 400), ideas: L(r.ideas, 6), travel: L(r.travel, 4), total: Math.max(0, Math.round(num(r.cost && r.cost.total))), items: ((r.cost && r.cost.items) || []).filter(function (x) { return x && x.label && num(x.amount) > 0; }).slice(0, 8).map(function (x) { return { label: String(x.label).slice(0, 40), amount: Math.round(num(x.amount)) }; }), costNote: String((r.cost && r.cost.note) || '').slice(0, 240), saving: String(r.saving || '').slice(0, 400),
      events: (r.events || []).filter(function (e) { return e && e.title && okD(e.date); }).slice(0, 6).map(function (e) { return { title: String(e.title).slice(0, 70), date: e.date, time: /^\d\d:\d\d$/.test(e.time || '') ? e.time : '', note: String(e.note || '').slice(0, 200) }; }), sources: j.sources || [] };
    rerender(); planIdeasShow();
  });
}); };
function planIdeasShow() {
  var p = PLANR; if (!p) return; var ul = function (a) { return '<ul class="small" style="padding-left:18px;margin:4px 0 8px">' + a.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'; };
  sheet(sxHead(p.title) + (p.start ? '<p class="small muted" style="margin:-4px 0 8px">' + shortDate(p.start) + (p.end && p.end !== p.start ? ' to ' + shortDate(p.end) : '') + '</p>' : '') + (p.summary ? '<p class="small" style="margin-top:0">' + esc(p.summary) + '</p>' : '') +
    (p.total ? '<div class="glass hero" style="padding:16px"><span class="label">About, for the two of you</span><div class="big" style="font-size:40px">' + money(p.total) + '</div></div>' + p.items.map(function (x) { return '<div class="kv"><span>' + esc(x.label) + '</span><b>' + money(x.amount) + '</b></div>'; }).join('') + (p.costNote ? '<p class="small muted">' + esc(p.costNote) + '</p>' : '') : '') +
    (p.saving ? '<div class="solid" style="margin-top:10px"><b>Saving for it.</b> ' + esc(p.saving) + '</div>' : '') +
    (p.ideas.length ? '<label class="tp-label">Ideas</label>' + ul(p.ideas) : '') + (p.travel.length ? '<label class="tp-label">Getting there and around</label>' + ul(p.travel) : '') +
    (p.events.length ? '<label class="tp-label">Add to your calendar</label><div class="glass">' + p.events.map(function (e, i) { return '<label class="tp-row static" for="pe_' + i + '"><input type="checkbox" class="tick" id="pe_' + i + '" checked><span class="tp-t"><b>' + esc(e.title) + '</b><span>' + esc([dowDate(e.date), timeTxt(e.time), e.note].filter(Boolean).join(' · ')) + '</span></span></label>'; }).join('') + '</div>' : '') + aiSrcs(p.sources) +
    '<p class="small muted">Prices and what’s on come from a web search today. Check before you book.</p>' +
    '<div class="acts">' + (p.total ? '<button class="tp-btn tp-ghost" data-act="planIdeasGoal">Save as a shared goal</button>' : '') + (p.events.length ? '<button class="tp-btn" data-act="planIdeasAdd">Add to calendar</button>' : '<button class="tp-btn" data-act="close">Done</button>') + '</div>');
}
ACT.planIdeasGoal = function (d, el) { var p = PLANR; if (!p || !p.total || p.goal) return; shTouch('goals', { id: 'g' + uid(), name: p.title, target: p.total, due: p.start || '' }); p.goal = true; if (el) { el.disabled = true; el.textContent = 'Saved as a goal'; } toast('Saved under Shared goals. You can both add money to it.'); };
ACT.planIdeasAdd = function () {
  var p = PLANR; if (!p) return; var now = new Date().toISOString(), first = null, n = 0;
  p.events.forEach(function (e, i) { if (!checked('pe_' + i)) return; var x = { id: 'p' + uid(), by: SH.cfg.me, addedAt: now, title: e.title, date: e.date, time: e.time, who: '', rep: '', note: e.note }; shTouch('plans', x); if (!first) first = x; n++; });
  if (!n) { toast('Tick at least one date.'); return; }
  /* keep the write-up with the first date, as a shared note */
  var txt = [p.summary, p.total ? 'About ' + money(p.total) + ' for two.' + (p.items.length ? ' ' + p.items.map(function (x) { return x.label + ' ' + money(x.amount); }).join(', ') + '.' : '') : '', p.saving, p.ideas.length ? 'Ideas:\n- ' + p.ideas.join('\n- ') : '', p.travel.length ? 'Getting there:\n- ' + p.travel.join('\n- ') : ''].filter(Boolean).join('\n\n').slice(0, 1000);
  if (txt) shTouch('notes', { id: 'n' + uid(), on: 'plans:' + first.id, by: SH.cfg.me, at: now, text: txt, ttl: first.title.slice(0, 40) });
  TCAL.sel = first.date; TCAL.ym = first.date.slice(0, 7); TCAL.wk = tcalWeekStart(first.date); PLANR = null; closeSheet(); rerender(); toast('Added ' + n + ' to the calendar. The ideas are saved as a note on “' + first.title + '”.');
};

/* ====================================================================
   Easier to find your way: a labeled way in to Together, search, a shorter Home,
   a Simple view (per person), and a "where things are" guide.
   ==================================================================== */
TP.icons.search = '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>';
TP.icons.help = '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.6 2.2c-.8.5-1.2 1-1.2 2M12 17h.01"/>';
function simpleOn() { return !!S.profile.simple; }
var _render11 = render;
render = function () { try { document.documentElement.toggleAttribute('data-simple', simpleOn()); } catch (e) {} return _render11.apply(this, arguments); };
ACT.simpleSet = function (d) { S.profile.simple = d.a === '1'; save(true); render._keep = true; render(); toast(S.profile.simple ? 'Simple view is on. Everything is still here, under “More”.' : 'Full view is on.'); };

/* split a page into blocks: each section header plus what follows it */
function pageBlocks(html) {
  var box = document.createElement('div'); box.innerHTML = html; var out = [], cur = null;
  [].slice.call(box.children).forEach(function (el) {
    var c = ' ' + el.className + ' ', txt = el.textContent.trim(), key = '';
    if (c.indexOf(' top ') >= 0 || c.indexOf(' dotsrow ') >= 0) key = 'top';
    else if (c.indexOf(' hero ') >= 0) key = 'hero';
    else if (c.indexOf(' cashchk ') >= 0) key = 'cash';
    else if (c.indexOf(' askrow ') >= 0) key = 'ask';
    else if (c.indexOf(' cta ') >= 0 && /^Time to check in/.test(txt)) key = 'ckcta';
    else if (c.indexOf(' tp-sect ') >= 0) { cur = { key: 'sect', title: (el.firstElementChild ? el.firstElementChild.textContent : txt).trim(), els: [el] }; out.push(cur); return; }
    if (key) { out.push({ key: key, title: '', els: [el] }); if (key !== 'top') cur = null; return; }
    if (cur) cur.els.push(el); else out.push({ key: 'misc', title: '', els: [el] });
  });
  return out;
}
function blocksHtml(list) { return list.map(function (b) { return b.els.map(function (e) { return e.outerHTML; }).join(''); }).join(''); }
function moreBox(inner, label) { return inner ? '<details class="morebox"><summary><span>' + esc(label || 'More') + '</span>' + TP.svg('chev') + '</summary><div class="morein">' + inner + '</div></details>' : ''; }

function togRow(nextUp) {
  var on = typeof SH !== 'undefined' && SH.on() && SH.doc && shLive('people').length, me = on ? shMe() : null, th = on ? shThem() : null, net = on ? shNet() : 0;
  var sub = !on ? 'Share expenses, a calendar and lists with your partner' : Math.abs(net) >= 0.5 ? (net > 0 ? th.name + ' owes you ' : 'You owe ' + th.name + ' ') + money(Math.abs(net), 1) + (nextUp ? ' · next: ' + nextUp : ' · calendar, shopping, to-dos') : nextUp ? 'Next: ' + nextUp : 'Your shared space: money, calendar, shopping, to-dos';
  return '<button class="glass tp-row cta togrow" data-act="go" data-a="together"><span class="tp-tile">' + TP.svg('people') + '</span><span class="tp-t"><b>' + esc(on ? me.name + ' & ' + th.name : 'Together') + '</b><span>' + esc(sub) + '</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>';
}
function searchRow() { return '<button class="searchrow" data-act="search">' + TP.svg('search') + '<span>Search Tally</span></button>'; }
function homeFoot() { return '<div class="flex homefoot"><button class="pillbtn sm" data-act="guide">' + TP.svg('help') + ' Where things are</button><button class="pillbtn sm" data-act="simpleSet" data-a="' + (simpleOn() ? '0' : '1') + '">' + (simpleOn() ? 'Switch to full view' : 'Switch to simple view') + '</button></div>'; }

var _home11 = PAGES.home;
PAGES.home = function () {
  var bl = pageBlocks(_home11()), simple = simpleOn(), nextUp = '';
  /* the older Together row on Home is replaced by the named one at the top; keep its "what's next" line */
  bl.forEach(function (b) { b.els = b.els.filter(function (e) { if (e.matches && e.matches('.tp-row[data-a="together"]')) { var sp = e.querySelector('.tp-t > span'); nextUp = sp ? sp.textContent.trim() : ''; return false; } return true; }); });
  bl = bl.filter(function (b) { return b.els.length; });
  var get = function (test) { var hit = bl.filter(test); bl = bl.filter(function (b) { return hit.indexOf(b) < 0; }); return hit; }, T = function (re) { return function (b) { return b.key === 'sect' && re.test(b.title); }; }, K = function (k) { return function (b) { return b.key === k; }; };
  var top = get(K('top')), needs = get(T(/^Needs you/)), hero = get(K('hero')), cash = get(K('cash')), ask = get(K('ask')), ck = get(K('ckcta')), next2 = get(T(/^Next 2 weeks/)), runway = get(T(/^(Next 30 days|Checking forecast)/)), noticed = get(T(/^Tally noticed/)), worth = get(T(/^Worth a look/)), setup = get(T(/^Get set up/)), goals = get(T(/^Goals/)), rest = bl;
  /* top bar: Together moves to its own labeled row; simple view keeps only Settings and the guide */
  var topH = blocksHtml(top), tb = document.createElement('div'); tb.innerHTML = topH;
  if (simple) [].slice.call(tb.querySelectorAll('.top .ibtn[data-a="together"]')).forEach(function (e) { e.remove(); }); else { var tp5 = tb.querySelector('.top'); if (tp5) tp5.classList.add('top5'); }
  if (simple) [].slice.call(tb.querySelectorAll('.dotsrow')).forEach(function (e) { e.remove(); });
  /* "Tally noticed" becomes one line; a mostly-done setup list folds away */
  var notH = ''; if (noticed.length) { var m = /·\s*(\d+)/.exec(noticed[0].title), n = m ? +m[1] : 1, first = noticed[0].els[1] && noticed[0].els[1].querySelector('.tp-t b'); notH = '<button class="glass tp-row cta star" data-act="goSmart"><span class="tp-tile">' + TP.svg('spark') + '</span><span class="tp-t"><b>Tally noticed ' + n + (n === 1 ? ' thing' : ' things') + '</b><span>' + esc(first ? first.textContent : 'Price changes, repeat charges, fees') + (n > 1 ? ' and ' + (n - 1) + ' more' : '') + '</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>'; }
  var setH = ''; if (setup.length) { var sm = /(\d+) of (\d+)/.exec(setup[0].title); setH = sm && +sm[1] >= 4 ? '<details class="morebox"><summary><span>Finish setting up · ' + sm[1] + ' of ' + sm[2] + '</span>' + TP.svg('chev') + '</summary><div class="morein">' + setup[0].els.slice(1).map(function (e) { return e.outerHTML; }).join('') + '</div></details>' : blocksHtml(setup); }
  var heroH = blocksHtml(hero); if (simple) heroH = heroH.replace(/<details class="hwhy" open(="")?>/, '<details class="hwhy">');
  var h = tb.innerHTML + (simple ? togRow(nextUp) : '') + searchRow() + heroH; /* "Needs you" now lives behind the bell in the top bar */
  if (simple) return h + blocksHtml(ask) + blocksHtml(runway) + moreBox(blocksHtml(cash) + blocksHtml(ck) + notH + blocksHtml(worth) + setH + blocksHtml(goals) + blocksHtml(rest), 'More on Home') + homeFoot();
  return h + blocksHtml(cash) + blocksHtml(ask) + blocksHtml(ck) + blocksHtml(runway) + notH + blocksHtml(worth) + setH + blocksHtml(goals) + blocksHtml(rest) + homeFoot();
};
/* simple view on the two busiest other pages: keep the essentials, fold the rest */
function simplePage(html, keep, label, keepLoose) {
  if (!simpleOn()) return html; var bl = pageBlocks(html), a = [], b = [];
  bl.forEach(function (x) { (x.key === 'top' || x.key === 'hero' || (keepLoose && x.key !== 'sect') || (x.key === 'sect' && keep.test(x.title)) ? a : b).push(x); });
  return blocksHtml(a) + moreBox(blocksHtml(b), label);
}
var _explore11 = PAGES.explore; PAGES.explore = function () { return simplePage(_explore11(), /^Trips/, 'More in Explore'); };
var _settings11 = PAGES.settings;
PAGES.settings = function () {
  var h = _settings11(), box = '<div class="tp-sect"><span>How much Tally shows</span></div><div class="glass pad"><div class="seg">' + [['0', 'Full'], ['1', 'Simple']].map(function (o) { return '<button data-act="simpleSet" data-a="' + o[0] + '" class="' + ((simpleOn() ? '1' : '0') === o[0] ? 'on' : '') + '">' + o[1] + '</button>'; }).join('') + '</div><p class="small muted mb0">Simple keeps each screen to the essentials and tucks the rest under “More”. Nothing is removed. It’s your own setting; your partner picks theirs.</p><button class="pillbtn sm" style="margin-top:10px" data-act="guide">' + TP.svg('help') + ' Where things are</button></div>';
  var at = h.indexOf('<div class="tp-sect">'); h = at >= 0 ? h.slice(0, at) + box + h.slice(at) : h + box;
  return simplePage(h, /^How much Tally shows|^Your account|^Look|^Notifications/, 'More settings');
};

/* ---------- where things are ---------- */
var GUIDE = [['home', 'home', 'Home', 'What needs you today, what you’ve spent, what’s due next.'], ['together', 'people', 'Together', 'Your shared space: who owes whom, the calendar, the shopping list, to-dos, recipes.'], ['spending', 'chart', 'Spending', 'Every purchase, by category and by month. Tap one to fix its category or split it.'], ['accounts', 'bank', 'Accounts', 'Balances for checking, savings, investing and loans, and your net worth.'], ['cards', 'card', 'Cards', 'Each card’s balance, due date, and which card to use for what.'], ['bills', 'receipt', 'Bills', 'Everything that repeats, by due date. Still due, paid, and not monthly.'], ['+', 'plus', 'The + button', 'Log a purchase by hand. At the right end of the bottom bar.'], ['checkin', 'pencil', 'Weekly check-in', 'About a minute a week: confirm balances and plan the days ahead.'], ['calendar', 'calendar', 'Calendar', 'Your own bills, paydays and card dates on a month view.'], ['ask', 'spark', 'Ask Tally', 'Type a question about your money, or ask it to add a bill or a list item.'], ['smart', 'bulb', 'Tally noticed', 'Price increases, fees, double charges and repeat charges it found.'], ['explore', 'compass', 'Explore', 'Trip planning, fare checks, market news and card offers.'], ['goals', 'target', 'Goals', 'What you’re saving for or paying off, and how far along you are.'], ['settings', 'gear', 'Settings', 'Your account, colors, notifications, bank connection, simple or full view.']];
ACT.guide = function () {
  sheet(sxHead('Where things are') + '<p class="small muted" style="margin:-4px 0 10px">Tap any line to go there. The five tabs at the bottom are always one tap away.</p><div class="glass">' + GUIDE.filter(function (g) { return g[0] === '+' || g[0] === 'checkin' || PAGES[g[0]]; }).map(function (g) { return '<button class="tp-row" data-act="guideGo" data-a="' + g[0] + '"><span class="tp-tile">' + TP.svg(g[1]) + '</span><span class="tp-t"><b>' + g[2] + '</b><span>' + g[3] + '</span></span></button>'; }).join('') + '</div><div class="acts"><button class="tp-btn" data-act="close">Done</button></div>');
};
ACT.guideGo = function (d) { closeSheet(); if (d.a === '+') { if (ACT.quickAdd) ACT.quickAdd({}); else toast('Tap the + at the right end of the bottom bar.'); return; } goHash(d.a); };

/* ---------- search ---------- */
var FINDX = [['Notifications and the icon badge', 'notifications badge alerts reminders push', 'settings'], ['Bank connection', 'bank simplefin link refresh connect chime', 'settings'], ['Colors and light or dark', 'theme look color dark light palette', 'settings'], ['Payday and income', 'pay payday paycheck income salary', 'settings'], ['Simple or full view', 'simple full view less more overwhelming', 'settings'], ['Weekly check-in', 'check in checkin balances weekly', 'checkin'], ['Shopping list', 'shopping groceries list store costco shaws', 'together:shop'], ['To-do list', 'todo to-do chores tasks', 'together:todo'], ['Shared calendar', 'calendar dates plans holidays birthday', 'together:plans'], ['Recipes and meal plans', 'recipe recipes meal dinner cook', 'together:shop'], ['Who owes whom', 'owe owes split payback settle shared expense fair', 'together:money'], ['Plan a trip', 'trip travel flight fare vacation', 'explore'], ['Card offers and market news', 'offers market stocks tickers news', 'explore'], ['Ask Tally', 'ask question chat assistant ai', 'ask'], ['Interest and fees', 'interest fees late overdraft', 'cards'], ['Net worth', 'net worth total', 'accounts'], ['Money moved to investing', 'invest investing transfer brokerage', 'spending'], ['Price changes and repeat charges', 'smart noticed subscription price cancel', 'smart'], ['Goals', 'goal goals saving payoff', 'goals'], ['Where things are', 'help guide where find lost', 'guide']];
function findAll(q) {
  q = String(q || '').toLowerCase().trim(); if (q.length < 2) return [];
  var out = [], has = function (s) { return String(s || '').toLowerCase().indexOf(q) >= 0; }, add = function (g, icon, title, sub, act, attrs) { out.push({ g: g, icon: icon, title: title, sub: sub, act: act, attrs: attrs || '' }); };
  FINDX.forEach(function (f) { if (has(f[0]) || f[1].split(' ').some(function (w) { return w.indexOf(q) === 0 || q.indexOf(w) === 0; })) add('Places', 'compass', f[0], 'Go there', 'findGo', ' data-a="' + f[2] + '"'); });
  GUIDE.forEach(function (g) { if (has(g[2]) && PAGES[g[0]] && !out.some(function (o) { return o.title === g[2]; })) add('Places', g[1], g[2], g[3], 'findGo', ' data-a="' + g[0] + '"'); });
  S.bills.forEach(function (b) { if (has(b.name)) add('Bills', 'receipt', b.name, (b.amount ? money(+b.amount) : 'No amount') + (b.day ? ' · due the ' + ordinal(+b.day) : '') + (b.off ? ' · paused' : ''), 'billEdit', ' data-id="' + esc(b.id) + '"'); });
  S.cards.forEach(function (c) { if (!c.off && has(c.name)) add('Cards and accounts', 'card', c.name, 'Card · ' + money(cardBal(c)) + trendTxt('c', c.id, cardBal(c)), 'srcTx', ' data-a="c:' + esc(c.id) + '"'); });
  S.accounts.forEach(function (a) { if (!a.closed && has(a.name)) add('Cards and accounts', 'bank', a.name, KIND_NAME[a.kind] + ' · ' + money(acctBal(a.id)) + trendTxt('a', a.id, acctBal(a.id)), 'srcTx', ' data-a="a:' + esc(a.id) + '"'); });
  S.goals.forEach(function (g) { if (has(g.name)) add('Goals', 'target', g.name, money(goalNow(g)) + ' of ' + money(+g.target || 0), 'goalEdit', ' data-id="' + esc(g.id) + '"'); });
  if (typeof SH !== 'undefined' && SH.on() && SH.doc) {
    shLive('todo').forEach(function (x) { if (!x.done && has(x.text)) add('Together', 'check', x.text, 'To-do', 'findGo', ' data-a="together:todo"'); });
    shLive('shop').forEach(function (x) { if (!x.got && has(x.name)) add('Together', 'receipt', x.name, 'On the shopping list', 'findGo', ' data-a="together:shop"'); });
    shLive('plans').forEach(function (x) { if (has(x.title)) add('Together', 'calendar', x.title, 'Calendar · ' + shortDate(x.date), 'findGo', ' data-a="together:plans:' + esc(x.date) + '"'); });
    shLive('recipes').forEach(function (x) { if (has(x.title)) add('Together', 'note', x.title, 'Recipe', 'recipeOpen', ' data-id="' + esc(x.id) + '"'); });
    shLive('goals').forEach(function (x) { if (has(x.name)) add('Together', 'target', x.name, 'Shared goal', 'findGo', ' data-a="together:money"'); });
  }
  (S.txns || []).filter(function (x) { return has(x.note) || has(x.cat); }).sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 8).forEach(function (x) { add('Purchases', 'chart', x.note || x.cat || 'Purchase', shortDate(x.date) + ' · ' + money(+x.amt, 1) + ' · ' + srcName(x.src), 'qaEdit', ' data-id="' + esc(x.id) + '"'); });
  return out.slice(0, 40);
}
function findPaint() {
  var box = document.getElementById('find_out'), q = val('find_q'); if (!box) return; var r = findAll(q), g = '', h = '';
  if (!r.length) { box.innerHTML = '<div class="empty" style="padding:14px 0">' + (q.trim().length < 2 ? 'Type a bill, a store, a card, or what you’re trying to do. Try “rent”, “Costco” or “notifications”.' : 'Nothing found for “' + esc(q) + '”. Try a shorter word.') + '</div>'; return; }
  r.forEach(function (x) { if (x.g !== g) { h += (g ? '</div>' : '') + '<label class="tp-label">' + x.g + '</label><div class="glass">'; g = x.g; } h += '<button class="tp-row" data-act="' + x.act + '"' + x.attrs + '><span class="tp-tile">' + TP.svg(x.icon) + '</span><span class="tp-t"><b>' + esc(x.title) + '</b><span>' + esc(x.sub) + '</span></span></button>'; });
  box.innerHTML = h + '</div>';
}
ACT.search = function () { sheet(sxHead('Search') + '<input class="tp-input" id="find_q" type="search" placeholder="Search bills, purchases, lists, settings" autocomplete="off" enterkeyhint="search" aria-label="Search Tally"><div id="find_out" class="findout"></div>'); findPaint(); setTimeout(function () { var i = document.getElementById('find_q'); if (i) i.focus(); }, 60); };
document.addEventListener('input', function (e) { if (e.target && e.target.id === 'find_q') findPaint(); });
ACT.findGo = function (d) { closeSheet(); var p = String(d.a).split(':'); if (p[0] === 'guide') { ACT.guide(); return; } if (p[0] === 'together') { SHV = p[1] || 'money'; if (p[2]) { TCAL.sel = p[2]; TCAL.ym = p[2].slice(0, 7); TCAL.view = 'month'; } VIEW = 'together'; render(); window.scrollTo(0, 0); return; } goHash(p[0]); };

/* Simple view on the other tabs: the main list stays, the analysis folds under "More" */
(function () {
  var wrap = function (name, keep, label) { var orig = PAGES[name]; if (!orig) return; PAGES[name] = function () { return simplePage(orig.apply(this, arguments), keep, label, true); }; };
  wrap('spending', /^By category|^Purchases/, 'More about your spending');
  wrap('accounts', /^Cash|^Investing|^Owed/, 'More about your accounts');
  wrap('cards', /^Your cards/, 'More about your cards');
  var tg = PAGES.together; PAGES.together = function () { var h = tg.apply(this, arguments); return typeof SHV !== 'undefined' && SHV === 'money' ? simplePage(h, /^Recent|^Shared goals/, 'More in Together', true) : h; };
})();

/* Simple view: every tab's top bar is the guide and Settings, nothing else */
var _topBar12 = topBar;
topBar = function () {
  var h = _topBar12.apply(this, arguments); if (!simpleOn() || h.indexOf('id="syncBtn"') < 0) return h;
  var box = document.createElement('div'); box.innerHTML = h; var bar = box.querySelector('.top'), st = bar && bar.querySelector('#syncBtn'); if (!bar || !st) return h;
  [].slice.call(bar.querySelectorAll('.ibtn[data-a="calendar"], .ibtn[data-a="explore"]')).forEach(function (e) { e.remove(); });
  var q = document.createElement('button'); q.className = 'ibtn'; q.setAttribute('data-act', 'guide'); q.setAttribute('aria-label', 'Where things are'); q.innerHTML = TP.svg('help'); bar.insertBefore(q, st);
  return box.innerHTML;
};

/* ====================================================================
   What counts as spending. Money that only changes pockets is not spending:
   a transfer between your own accounts, a payment to your own credit card (the purchases on the
   card were already counted), or money sent to investments. Refunds on a card come off spending.
   ==================================================================== */
var CARDPAY_A = /\b(amex|american express|discover|barclay\w*|synchrony|comenity|capital one|apple ?card|applecard|jetblue|cardmember|citi ?card)\b.*\b(e-?pay\w*|pymt|pmt|payment|autopay|auto pay)\b/i;
var CARDPAY_B = /\b(credit ?c(a?r)?d|crd|card|visa|mastercard)\b.*\b(e-?pay\w*|pymt|pmt|payment|autopay)\b|\b(e-?payment|pymt|pmt|payment|autopay)\b.*\b(credit ?c(a?r)?d|crd|card|visa|mastercard)\b/i;
var CARDPAY_C = /crcardpmt|cardmember serv|card services|credit (payment|pymt|pmt)\b|creditcard/i;
var BUYISH = /\b(debit|purchase|pos|checkcard|check card|recurring)\b/i;
var XFER2 = /\b(online|mobile|internet|ach|funds?|instant|external|scheduled|bank)\s+(transfer|xfer|trnsfr|tfr)\b|\btransfer (to|from)\b|\bto (share|savings|checking|acct|account)\b|\bsave ?when\b|keep the change|\bsavings? (transfer|goal|vault|pod|bucket)\b|\bmoney moved\b|\bmove money\b|\bmoved? (to|from)\b[^.]{0,40}\b(savings?|checking|acct|account)\b|\b(to|from) [\w ]{0,24}\b(savings?|checking) (acct|account)\b/i;
/* a balance transfer or cash advance: the card lent you money that went to your bank. Borrowing, not buying. */
var BTRX = /\bbt (to|from)\b|\bbalance (transfer|xfer|trnsfr)\b|\bbal(ance)? ?tra?ns?fe?r\b|\bcash advance\b|\bconvenience check\b/i;
var OWNSTOP = { bank: 1, credit: 1, union: 1, federal: 1, digital: 1, national: 1, first: 1, capital: 1, american: 1, express: 1, united: 1, community: 1, savings: 1, saving: 1, checking: 1, financial: 1, card: 1, cards: 1, services: 1, account: 1, rewards: 1, prime: 1, visa: 1, free: 1, primary: 1, bill: 1, auto: 1, used: 1, money: 1, market: 1, share: 1, trust: 1, state: 1, city: 1, home: 1, cash: 1, plus: 1, gold: 1, blue: 1, platinum: 1, preferred: 1, everyday: 1, signature: 1, amazon: 1, costco: 1, apple: 1, target: 1, world: 1, online: 1, mobile: 1, north: 1, south: 1, east: 1, west: 1 };
/* words that name each of your other banks, so "CHIME" on a DCU statement reads as "to my Chime account" */
function ownWords(src) {
  var d = BANK.data, mp = BANK.map(), out = [], mine = {}; if (!d || !d.accounts) return out;
  var words = function (s) { return String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(function (w) { return w.length >= 4 && !OWNSTOP[w] && !/^\d+$/.test(w); }); };
  d.accounts.forEach(function (a) { if (mp[a.id] === src) words(a.conn).forEach(function (w) { mine[w] = 1; }); });
  d.accounts.forEach(function (a) { var t = mp[a.id]; if (!t || t === src || t.indexOf('new:') === 0) return; words(a.conn).forEach(function (w) { if (!mine[w]) out.push({ w: w, to: t }); }); });
  return out;
}
function moveKind(to) { if (!to) return 'transfer'; if (to.indexOf('c:') === 0) return 'cardpay'; var a = byId(S.accounts, to.slice(2)); return !a ? 'transfer' : a.kind === 'invest' || a.kind === 'retire' ? 'invest' : a.kind === 'loan' ? '' : 'transfer'; }
/* '' = ordinary spending. Otherwise why it isn't: transfer, cardpay, invest */
function descMove(desc, src) {
  var d = String(desc || ''); if (!d || !src) return '';
  if (INTRX.test(d) || FEERX.test(d)) return '';
  if (BTRX.test(d)) return 'transfer';
  if (src.indexOf('a:') !== 0) return '';
  if (CARDPAY_A.test(d) || CARDPAY_C.test(d) || (CARDPAY_B.test(d) && !BUYISH.test(d))) return 'cardpay';
  if (XFER2.test(d)) return 'transfer';
  if (INVRX.test(d)) return 'invest';
  var ow = ownWords(src), low = d.toLowerCase();
  for (var i = 0; i < ow.length; i++) if (new RegExp('\\b' + ow[i].w + '\\b').test(low)) return moveKind(ow[i].to) || '';
  return '';
}
var _bankSkip13 = bankSkip;
bankSkip = function (desc, src) { return _bankSkip13(desc, src) || !!descMove(desc, src); };
var PAYBACK = /payment|pymt|\bpmt\b|thank you|autopay|auto pay|e-?pay|directpay|full balance|credit balance|balance transfer|\bach\b|transfer/i, PERK = /reward|cash ?back|statement credit|points|bonus|promo/i;
function classifyRaw(d) {
  d = d || BANK.data; if (!d || !d.accounts) return 0;
  var mp = BANK.map(), n = 0, haveM = {}, keep = {}, haveT = {}, credits = [];
  S.moves = S.moves || []; S.txns = S.txns || []; S.moves.forEach(function (x) { if (x.ext) haveM[x.ext] = 1; }); S.txns.forEach(function (x) { if (x.ext) { haveT[x.ext] = 1; if (x.keepSpend) keep[x.ext] = 1; } });
  d.accounts.forEach(function (a) { var src = mp[a.id]; if (!src || src.indexOf('new:') === 0) return; (a.txns || []).forEach(function (t) { if (t.amt > 0) credits.push({ key: a.id + ':' + t.id, src: src, date: t.date, amt: r2(t.amt), desc: String(t.desc || ''), used: false }); }); });
  var drop = {};
  d.accounts.forEach(function (a) {
    var src = mp[a.id]; if (!src || src.indexOf('a:') !== 0) return; var acct = byId(S.accounts, src.slice(2)); if (!acct || (acct.kind !== 'spend' && acct.kind !== 'save')) return;
    (a.txns || []).forEach(function (t) {
      var key = a.id + ':' + t.id; if (!(t.amt < 0) || haveM[key] || keep[key]) return; var amt = r2(-t.amt), why = '';
      /* the same amount arriving in another of your accounts within a few days */
      var hit = credits.filter(function (c) { if (c.used || c.src === src || Math.abs(c.amt - amt) > 0.005) return false; var g = daysBetween(t.date, c.date); return g >= -2 && g <= 5; }).sort(function (p, q) { return Math.abs(daysBetween(t.date, p.date)) - Math.abs(daysBetween(t.date, q.date)); })[0];
      if (hit) { hit.used = true; why = moveKind(hit.src); (S.inflows || []).forEach(function (i) { if (i.ext === hit.key) i.xfer = true; }); if (!why) return; } else why = descMove(t.desc, src);
      if (!why) return;
      haveM[key] = 1; drop[key] = 1; toMove({ ext: key, date: t.date, amt: amt, src: src, note: cleanDesc(t.desc) }, why); n++;
    });
  });
  /* on a card: a balance transfer or cash advance paid out to you */
  d.accounts.forEach(function (a) { var src = mp[a.id]; if (!src || src.indexOf('c:') !== 0) return; (a.txns || []).forEach(function (t) { var key = a.id + ':' + t.id; if (!(t.amt < 0) || haveM[key] || keep[key] || descMove(t.desc, src) !== 'transfer') return; haveM[key] = 1; drop[key] = 1; toMove({ ext: key, date: t.date, amt: r2(-t.amt), src: src, note: cleanDesc(t.desc) }, 'transfer'); n++; }); });
  if (Object.keys(drop).length) S.txns = S.txns.filter(function (x) { return !(x.ext && drop[x.ext]); });
  /* money back on a card: a return or a reversed charge. Small ones only; a large unexplained credit is more likely a payment. */
  credits.forEach(function (c) {
    if (c.used || c.src.indexOf('c:') !== 0 || haveT[c.key] || haveM[c.key] || c.amt > 500 || PAYBACK.test(c.desc) || PERK.test(c.desc)) return;
    haveT[c.key] = 1; S.txns.push({ id: 't' + uid(), ext: c.key, at: c.date + 'T12:00:00', date: c.date, amt: -c.amt, src: c.src, cat: guessCat(c.desc), note: cleanDesc(c.desc), bank: true, refund: true }); n++;
  });
  return n;
}
/* purchases already saved before these rules existed */
function sweepMoves2() {
  var n = 0, keepL = [], inf = (S.inflows || []).map(function (i) { return { src: i.src, date: i.date, amt: +i.amt, used: false }; });
  (S.txns || []).forEach(function (x) {
    var why = ''; if ((x.ext || x.bank) && !x.keepSpend && !x.refund && +x.amt > 0 && x.src) {
      why = descMove(x.bankDesc || x.note, x.src);
      if (!why && x.src.indexOf('a:') === 0) { var hit = inf.filter(function (c) { if (c.used || c.src === x.src || Math.abs(c.amt - +x.amt) > 0.005) return false; var g = daysBetween(x.date, c.date); return g >= -2 && g <= 5; })[0]; if (hit) { hit.used = true; why = moveKind(hit.src); } }
    }
    if (why) { toMove(x, why); n++; } else keepL.push(x);
  });
  if (n) S.txns = keepL; return n;
}
var _bankExtras13 = bankExtras;
bankExtras = function (d) { var n = _bankExtras13(d); try { n += classifyRaw(d); n += sweepMoves2(); } catch (e) {} return n; };
try { sweepMoves2(); } catch (e) {}

/* ---------- showing what was left out, and letting you overrule it ---------- */
var MOVEWHY = { transfer: 'Moved between your accounts', cardpay: 'Card payments', invest: 'Moved to investing', buy: 'Moved to investing', yours: 'Marked by you' };
function moveGroup(x) { return x.why === 'buy' ? 'invest' : MOVEWHY[x.why] ? x.why : 'invest'; }
ACT.qaMove = function () {
  if (!QA || !QA.id) return; var x = (S.txns || []).filter(function (t) { return t.id === QA.id; })[0]; if (!x) return;
  var k = mkey(x), name = spMerchant(x); S.profile.moveRules = S.profile.moveRules || {}; if (k) S.profile.moveRules[k] = 1;
  var n = 0, keep = []; (S.txns || []).forEach(function (t) { if (t === x || (k && !t.shared && !t.keepSpend && !t.refund && mkey(t) === k)) { toMove(t, 'yours'); n++; } else keep.push(t); });
  S.txns = keep; QA = null; closeSheet(); render._keep = true; save();
  toast(n > 1 ? 'Took ' + n + ' ' + name + ' charges out of Spending. New ones will be left out too.' : 'Taken out of Spending. New ' + name + ' charges will be left out too.');
};
var _tq13 = qaTogQuick;
qaTogQuick = function (q) { return _tq13(q).replace('Not spending: I invested or moved this', 'Not spending: a transfer, card payment or investment'); };
ACT.movesSheet = function () {
  var td = today(), list = (S.moves || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }), mo = movesIn(monthStart(td), td), by = {}, order = ['cardpay', 'transfer', 'invest', 'yours'];
  mo.forEach(function (x) { var g = moveGroup(x); by[g] = r2((by[g] || 0) + +x.amt); });
  sheet(sxHead('Not counted as spending') + '<p class="small muted" style="margin-top:0">Money that only changed pockets. A card payment isn’t new spending: what you bought on the card was already counted when you bought it. A transfer to your own savings or to investments is still yours.</p>' +
    order.filter(function (g) { return by[g]; }).map(function (g) { return '<div class="kv"><span>' + MOVEWHY[g] + ' · this month</span><b>' + money(by[g], 1) + '</b></div>'; }).join('') + (mo.length ? '' : '<div class="kv"><span>This month</span><b>' + money(0, 1) + '</b></div>') +
    (list.length ? '<div class="glass" style="margin-top:10px">' + list.slice(0, 60).map(function (x) { return '<div class="tp-row static">' + dateBox(x.date) + '<span class="tp-t"><b>' + esc(x.note) + '</b><span>' + esc(MOVEWHY[moveGroup(x)].replace(/s$/, '') + ' · from ' + srcName(x.src)) + '</span></span><span class="amt">' + money(+x.amt, 1) + '</span><button class="pillbtn sm" data-act="moveBack" data-id="' + x.id + '" aria-label="Count ' + esc(x.note) + ' as spending">Undo</button></div>'; }).join('') + '</div>' + (list.length > 60 ? '<p class="small muted">Showing the latest 60 of ' + list.length + '.</p>' : '') + '<p class="small muted">Undo puts one back in Spending and keeps it there.</p>' : '<p class="small muted">Nothing yet.</p>') +
    '<div class="acts"><button class="tp-btn" data-act="close">Done</button></div>');
};
inOutCard = function () {
  var h = _io6(), td = today(), mo = movesIn(monthStart(td), td); if (!(S.moves || []).length) return h; var by = {}; mo.forEach(function (x) { var g = moveGroup(x); by[g] = r2((by[g] || 0) + +x.amt); });
  var parts = [by.cardpay ? 'card payments ' + money(by.cardpay) : '', by.transfer ? 'transfers ' + money(by.transfer) : '', by.invest ? 'investing ' + money(by.invest) : '', by.yours ? 'marked by you ' + money(by.yours) : ''].filter(Boolean);
  return h + '<button class="glass tp-row cta" data-act="movesSheet"><span class="tp-tile">' + TP.svg('trend') + '</span><span class="tp-t"><b>' + money(sumAmt(mo)) + ' this month isn’t counted as spending</b><span>' + (parts.length ? parts.join(' · ') : 'Card payments, transfers and investing') + '</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>';
};
/* Spending: a way to see what makes up a big total */
ACT.spSort = function () { SPV.sort = SPV.sort === 'big' ? '' : 'big'; SPV.more = 0; render._keep = true; render(); };

/* ---------- the bell: what needs you, one tap from any screen ---------- */
function bellBtn() { var n = badgeItems().length; return '<button class="ibtn bell' + (n ? ' has' : '') + '" data-act="bellOpen" aria-label="' + (n ? n + (n === 1 ? ' thing needs you' : ' things need you') : 'Nothing needs you right now') + '">' + TP.svg('bell') + (n ? '<em>' + (n > 9 ? '9+' : n) + '</em>' : '') + '</button>'; }
var _topBar14 = topBar;
topBar = function () {
  var h = _topBar14.apply(this, arguments), box = document.createElement('div'); box.innerHTML = h; var bar = box.querySelector('.top'); if (!bar) return h;
  var who = bar.querySelector('.who'), b = document.createElement('span'); b.innerHTML = bellBtn(); if (who && who.nextSibling) bar.insertBefore(b.firstChild, who.nextSibling); else bar.appendChild(b.firstChild);
  return box.innerHTML;
};
function bellPaint() {
  var p = document.getElementById('bellpop'); if (!p) return; var it = badgeItems();
  p.innerHTML = '<div class="bellhead"><b>' + (it.length ? 'Needs you · ' + it.length : 'All caught up') + '</b>' + (it.length > 1 ? '<button data-act="badgeClear" data-a="all">Clear all</button>' : '') + '</div>' +
    (it.length ? it.map(function (x) { return '<div class="rowwrap"><button class="tp-row" data-act="' + x.act + '"' + (x.id ? ' data-id="' + esc(x.id) + '"' : '') + (x.a ? ' data-a="' + esc(x.a) + '"' : '') + '><span class="tp-tile cd-due">' + TP.svg(x.icon) + '</span><span class="tp-t"><b>' + esc(x.title) + '</b><span>' + esc(x.sub) + '</span></span></button><button class="ibtn sm rowgear" data-act="badgeClear" data-a="' + esc(x.key) + '" aria-label="Got it: clear ' + esc(x.title) + '">' + TP.svg('check', 2.4) + '</button></div>'; }).join('') + '<p class="bellfoot">Tap one to go there, or ✓ once you’ve seen it. The number on the Tally icon counts these.</p>'
      : '<p class="bellfoot">Nothing is due today or tomorrow, and there’s nothing to review. New items show a number on the bell.</p>') +
    '<button class="bellset" data-act="go" data-a="settings">Notification settings</button>';
}
function bellClose() { var p = document.getElementById('bellpop'), s = document.getElementById('bellshade'); if (p) p.remove(); if (s) s.remove(); }
ACT.bellOpen = function () {
  if (document.getElementById('bellpop')) { bellClose(); return; }
  var s = document.createElement('div'); s.id = 'bellshade'; s.addEventListener('click', bellClose); document.body.appendChild(s);
  var p = document.createElement('div'); p.id = 'bellpop'; p.className = 'bellpop'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'What needs you'); document.body.appendChild(p); bellPaint();
};
var _badgeClear14 = ACT.badgeClear;
ACT.badgeClear = function () { var open = !!document.getElementById('bellpop'); _badgeClear14.apply(this, arguments); try { rerender(); } catch (e) {} if (open) { if (!document.getElementById('bellpop')) ACT.bellOpen(); else bellPaint(); } };
/* choosing an item in the list closes it */
document.addEventListener('click', function (e) { var p = document.getElementById('bellpop'); if (!p || !e.target.closest) return; var el = e.target.closest('#bellpop [data-act]'); if (el && el.getAttribute('data-act') !== 'badgeClear') bellClose(); }, true);
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') bellClose(); });

/* ---------- Together: how the two of you pay ----------
   Some couples each pay and settle up. Others put shared costs on one card or account they both use.
   With a shared card there is no "who paid": nobody owes, and Tally shouldn't suggest evening it out. */
function payPref() { return shLive('prefs').filter(function (x) { return x.id === 'pay'; })[0] || {}; }
function jointOn() { return typeof SH !== 'undefined' && SH.on() && !!SH.doc && payPref().mode === 'joint'; }
function jointName() { return String(payPref().name || '').trim() || 'Shared card'; }
function jointPayerFor(src) { return jointOn() && (!S.profile.jointSrc || S.profile.jointSrc === src) ? 'joint' : SH.cfg.me; }
function howWePay() { var p = payPref(); return { how: p.mode === 'joint' ? 'Shared costs go on one card or account they both use and pay off together: ' + jointName() + '. Who "paid" a shared expense is not meaningful. Do not compare who paid more, and do not suggest that either person pay more often or take turns.' : 'Each person pays for things, then they settle up.', theirNotes: String(p.note || '').slice(0, 400) }; }
ACT.howWePay = function () {
  var p = payPref(), srcs = srcList(), mine = S.profile.jointSrc || '';
  sheet(sxHead('How you two pay') + '<p class="small muted" style="margin-top:0">Tell Tally your system so it tracks and suggests the right things. You both see this.</p>' +
    '<label class="tp-label">Shared costs are paid</label><div class="kindseg">' + seg('hp_mode', [['split', 'By each of us, then we settle up'], ['joint', 'From one card or account we share']], p.mode === 'joint' ? 'joint' : 'split') + '</div>' +
    '<div id="hp_joint"' + (p.mode === 'joint' ? '' : ' hidden') + '>' + textField('hp_name', 'What you call it', p.name || '', 'e.g. Amex Gold') +
    (srcs.length ? '<label class="tp-label" for="hp_src">Which of your cards or accounts in Tally is it?</label><select class="tp-input" id="hp_src"><option value="">Not in my Tally</option>' + srcs.map(function (o) { return '<option value="' + esc(o.id) + '"' + (mine === o.id ? ' selected' : '') + '>' + esc(o.name) + '</option>'; }).join('') + '</select><p class="small muted" style="margin:3px 0 0">This part is yours alone. When you mark a purchase from it as a Together payment, Tally files it as paid from the shared card.</p>' : '') +
    '<label class="tp-opt mt"><input type="checkbox" id="hp_past"><span><b>Apply to past shared expenses too</b><span>Changes every shared expense so far to “paid from the shared card”, so nobody owes for them.</span></span></label></div>' +
    '<label class="tp-label" for="hp_note">Anything else Tally should know</label><textarea class="tp-input" id="hp_note" rows="3" placeholder="e.g. We pay the card off together on the 5th. Fernanda covers groceries from her own account.">' + esc(p.note || '') + '</textarea>' +
    '<p class="small muted">Tally uses this in the monthly recap, the planner and Ask Tally.</p><div class="acts"><button class="tp-btn" data-act="howWePaySave">Save</button></div>');
};
document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-seg="hp_mode"] button'); if (b) setTimeout(function () { var j = document.getElementById('hp_joint'); if (j) j.hidden = val('hp_mode') !== 'joint'; }, 0); });
ACT.howWePaySave = function () {
  var mode = val('hp_mode') === 'joint' ? 'joint' : 'split', n = 0;
  shTouch('prefs', { id: 'pay', mode: mode, name: val('hp_name').trim().slice(0, 30), note: val('hp_note').trim().slice(0, 400) });
  if (mode === 'joint') {
    var el = document.getElementById('hp_src'); if (el) S.profile.jointSrc = el.value || '';
    var all = checked('hp_past'), linked = {}; (S.txns || []).forEach(function (t) { if (t.shared && S.profile.jointSrc && t.src === S.profile.jointSrc) linked[t.shared] = 1; });
    shLive('exp').forEach(function (x) { if (x.payer !== 'joint' && (all || linked[x.id])) { var c = JSON.parse(JSON.stringify(x)); c.payer = 'joint'; shTouch('exp', c); n++; } });
  }
  save(true); closeSheet(); rerender(); toast(mode === 'joint' ? 'Saved. Shared-card expenses won’t count as anyone owing' + (n ? '. Updated ' + n + ' past expense' + (n > 1 ? 's' : '') : '') + '.' : 'Saved.');
};
/* new shared expenses start as "paid from the shared card" when that's your system */
var _shExp15 = ACT.shExp;
ACT.shExp = function (d) { _shExp15.apply(this, arguments); if (!(d && d.id) && SHX && jointOn()) { SHX.payer = 'joint'; SHX.split = 'half'; shExpSheet(); } };
var _tq15 = qaTogQuick;
qaTogQuick = function (q) { var h = _tq15(q); if (!q.id || !jointOn() || jointPayerFor(q.src) !== 'joint') return h; return h.replace(/Splits it 50\/50 with [^<]*?Change the split below\./, 'Adds it to Together as paid from ' + esc(jointName()) + '. Nobody owes.').replace(/<span>[^<]* owes you [^<]*<\/span>/, '<span>Paid from ' + esc(jointName()) + ' · nobody owes</span>'); };
var _qaTogNow15 = ACT.qaTogNow;
ACT.qaTogNow = function () { var joint = QA && jointOn() && jointPayerFor(QA.src) === 'joint', r = _qaTogNow15.apply(this, arguments); if (joint && !QA) { $all('.toast').forEach(function (t) { t.remove(); }); toast('Added to Together as paid from ' + jointName() + '.'); } return r; };
var _together15 = PAGES.together;
PAGES.together = function () {
  var h = _together15.apply(this, arguments); if (typeof SHV === 'undefined' || SHV !== 'money' || !SH.on() || !SH.doc || !shLive('people').length) return h;
  var row = '<button class="glass tp-row cta" data-act="howWePay"><span class="tp-tile">' + TP.svg('card') + '</span><span class="tp-t"><b>How you two pay</b><span>' + esc(jointOn() ? 'From a shared card: ' + jointName() + ' · nobody owes on those' : 'Each of you pays, then you settle up · tap if you share a card') + '</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>';
  var at = h.indexOf('<button class="glass tp-row cta" data-act="fairSplit">'); if (at < 0) at = h.indexOf('<div class="tp-sect"><span>Shared goals</span>'); return at >= 0 ? h.slice(0, at) + row + h.slice(at) : h + row;
};
var _ctx15 = aiContext;
aiContext = function () { var c = _ctx15(); try { if (typeof SH !== 'undefined' && SH.on() && SH.doc && shLive('people').length) c.togetherHowTheyPay = howWePay(); } catch (e) {} return c; };
var _planIdeas15 = aiTask;
aiTask = function (task, input, ctx) { try { if ((task === 'plan' || task === 'shop') && input && typeof SH !== 'undefined' && SH.on() && SH.doc) input.howTheyPay = howWePay(); } catch (e) {} return _planIdeas15(task, input, ctx); };

/* ---------- paid back: you covered a purchase and other people repaid you ----------
   Only your share is spending. The repayment is kept as a hidden negative line tied to the purchase
   (backOf), on its own source so the card's balance math still sees the full charge. */
var P2PRX = /venmo|zelle|cash ?app|paypal|apple cash/i, BACKSRC = 'p:back', BK = null;
function txnById(id) { return (S.txns || []).filter(function (t) { return t.id === id; })[0] || null; }
function backKid(id) { return (S.txns || []).filter(function (t) { return t.backOf === id; })[0] || null; }
function backPaid(id) { var k = backKid(id); return k ? r2(-k.amt) : 0; }
function backNet(x) { return x.backOf ? +x.amt : r2((+x.amt || 0) - backPaid(x.id)); }
function backOwed(x) { return Math.max(0, r2((+x.owed || 0) - backPaid(x.id))); }
function backSync(x, k) { k.date = x.date; k.at = x.at || x.date + 'T12:00:00'; k.cat = x.cat; k.note = x.note || ''; k.src = BACKSRC; k.psrc = x.src; if (-k.amt > +x.amt) k.amt = -r2(+x.amt); }
function backSet(x, paid) {
  paid = Math.max(0, Math.min(r2(paid), r2(+x.amt))); var k = backKid(x.id); S.txns = S.txns || [];
  if (!(paid > 0)) { if (k) S.txns = S.txns.filter(function (t) { return t !== k; }); return; }
  if (!k) { k = { id: 't' + uid(), backOf: x.id }; S.txns.push(k); }
  k.amt = -paid; backSync(x, k);
}
function backSweep() {
  var tx = S.txns || []; if (!tx.some(function (t) { return t.backOf; })) return;
  var by = {}; tx.forEach(function (t) { if (!t.backOf) by[t.id] = t; });
  S.txns = tx.filter(function (t) { if (!t.backOf) return true; var p = by[t.backOf]; if (!p || !(+p.amt > 0)) return false; backSync(p, t); return true; });
}
function backUnlink(id) { (S.inflows || []).forEach(function (i) { if (!i.links) return; var keep = []; i.links.forEach(function (l) { if (l.id === id) i.backAmt = Math.max(0, r2((i.backAmt || 0) - l.amt)); else keep.push(l); }); i.links = keep; if (!(i.backAmt > 0) && !keep.length && i.pb === 'yes') { delete i.pb; delete i.backAmt; } }); }
var _save16 = save;
save = function () { try { backSweep(); } catch (e) {} return _save16.apply(this, arguments); };
var _srcName16 = srcName;
srcName = function (id) { return id === BACKSRC ? 'Paid back' : _srcName16(id); };
var _isBill16 = isBillTxn;
isBillTxn = function (x) { if (x && x.backOf) { var p = txnById(x.backOf); return p ? _isBill16(p) : false; } return _isBill16(x); };
spFilter = function (list) { return list.filter(function (x) { return (SPV.src === 'all' || (x.backOf ? x.psrc : x.src) === SPV.src) && (!SPV.cat || (x.cat || 'Other') === SPV.cat); }); };
function backTag(x) {
  if (x.backOf) return ''; var p = backPaid(x.id), o = backOwed(x);
  return (p > 0 ? ' · <span class="togtag">paid back ' + money(p, 1) + ' of ' + money(+x.amt, 1) + '</span>' : '') + (o > 0 ? ' · <span class="togtag">' + money(o, 1) + ' still owed</span>' : '');
}
/* tapping a hidden repayment line anywhere opens its purchase */
var _qaEdit16 = ACT.qaEdit;
ACT.qaEdit = function (d) { var x = txnById(d && d.id); if (x && x.backOf) return _qaEdit16.call(this, { id: x.backOf }); return _qaEdit16.apply(this, arguments); };
var _qaDel16 = ACT.qaDel;
ACT.qaDel = function (d) { var id = d && d.id, r = _qaDel16.apply(this, arguments); return r; };

/* the row on a purchase */
var _tq16 = qaTogQuick;
qaTogQuick = function (q) {
  var h = _tq16(q); if (!q.id || q.backOf || q.refund || !(num(q.amt) > 0)) return h;
  var x = txnById(q.id); if (!x) return h; var p = backPaid(x.id), o = backOwed(x);
  if (p > 0 || o > 0) return h + '<div class="togq on"><span class="tp-tile">' + TP.svg('people') + '</span><span class="tp-t"><b>' + (p > 0 ? 'Paid back ' + money(p, 1) : 'Waiting to be paid back') + '</b><span>Counts as ' + money(backNet(x), 1) + ' of your spending' + (o > 0 ? '. ' + money(o, 1) + ' still owed to you' : '') + '.</span></span><button class="pillbtn sm" data-act="backSheet">Change</button></div>';
  return h + '<button class="togq plain" data-act="backSheet"><span class="tp-tile">' + TP.svg('people') + '</span><span class="tp-t"><b>I got paid back for part of this</b><span>Covered a group and they Venmo’d you? Only your share counts as spending.</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>';
};
function backSheetFor(id) {
  var x = txnById(id); if (!x) return; BK = id; var p = backPaid(id), o = backOwed(x);
  sheet(sxHead('Paid back') + '<p class="muted small">' + esc(spMerchant(x)) + ' · ' + money(+x.amt, 1) + ' on ' + shortDate(x.date) + '. What you were paid back comes off your spending. The charge on ' + esc(srcName(x.src)) + ' stays the full amount.</p>' +
    '<div class="fgrid"><div><label class="tp-label" for="bk_paid">Paid back so far</label><input class="tp-input" id="bk_paid" inputmode="decimal" value="' + esc(p || '') + '" placeholder="e.g. 380"></div><div><label class="tp-label" for="bk_wait">Still waiting on (optional)</label><input class="tp-input" id="bk_wait" inputmode="decimal" value="' + esc(o || '') + '" placeholder="0"></div></div>' +
    '<p class="small muted" style="margin-top:8px">Money you’re still waiting on keeps counting as your spending until it comes in, and shows under Still owed to you.</p><div id="bk_err"></div>' +
    '<div class="acts">' + (p > 0 || o > 0 ? '<button class="tp-btn tp-ghost" data-act="backSave" data-a="clear">Remove</button>' : '') + '<button class="tp-btn" data-act="backSave">Save</button></div>');
}
ACT.backSheet = function () { if (!QA || !QA.id) return; var id = QA.id; QA = null; backSheetFor(id); };
ACT.backOpen = function (d) { backSheetFor(d.id); };
ACT.backSave = function (d) {
  var x = txnById(BK); if (!x) { closeSheet(); return; }
  var clear = d && d.a === 'clear', p = clear ? 0 : r2(num(val('bk_paid'))), w = clear ? 0 : r2(num(val('bk_wait'))), err = document.getElementById('bk_err');
  if (p < 0 || w < 0 || p + w > +x.amt + 0.004) { if (err) err.innerHTML = '<div class="tp-err">That adds up to more than the ' + money(+x.amt, 1) + ' you paid.</div>'; return; }
  if (!clear && !(p > 0) && !(w > 0)) { if (err) err.innerHTML = '<div class="tp-err">Type what you were paid back, or what you’re waiting on.</div>'; return; }
  if (p < backPaid(x.id)) backUnlink(x.id);
  backSet(x, p); if (p + w > 0) x.owed = r2(p + w); else delete x.owed;
  BK = null; closeSheet(); render._keep = true; save();
  toast(clear ? 'Removed. It counts as ' + money(+x.amt, 1) + ' again.' : spMerchant(x) + ' now counts as ' + money(backNet(x), 1) + ' of spending.' + (w > 0 ? ' ' + money(w, 1) + ' still owed.' : ''));
};

/* still owed to you */
function owedList() { return (S.txns || []).filter(function (x) { return !x.backOf && backOwed(x) > 0; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }); }
function owedCard() {
  var l = owedList(); if (!l.length) return '';
  return '<div class="tp-sect"><span>Still owed to you · ' + money(sumAmt(l.map(function (x) { return { amt: backOwed(x) }; })), 1) + '</span></div><div class="glass">' + l.map(function (x) {
    var p = backPaid(x.id); return '<button class="tp-row" data-act="backOpen" data-id="' + x.id + '">' + dateBox(x.date) + '<span class="tp-t"><b>' + esc(spMerchant(x)) + '</b><span>' + (p > 0 ? 'Paid back ' + money(p, 1) + ' of ' + money(+x.owed, 1) : 'Nothing back yet') + ' · you paid ' + money(+x.amt, 1) + '</span></span><span class="amt">' + money(backOwed(x), 1) + '</span></button>'; }).join('') + '</div>';
}
var _spend16 = PAGES.spending;
PAGES.spending = function () { var h = _spend16(), c = p2pCard() + owedCard(); if (!c) return h; var at = h.indexOf('<div class="tp-sect"><span>By month</span>'); return at >= 0 ? h.slice(0, at) + c + h.slice(at) : h + c; };

/* a Venmo, Zelle or Cash App deposit: ask what it was, never assume */
function isP2P(i) { return P2PRX.test(i.note || ''); }
function inAmt(i) {
  if (!isP2P(i)) return +i.amt;
  var x = i.wasX || XFER2.test(i.note || '') || BTRX.test(i.note || '');
  if (i.pb === 'no') return +i.amt;
  if (i.pb) return x && !i.restIn ? 0 : Math.max(0, r2(+i.amt - (i.backAmt || 0)));
  return x ? 0 : +i.amt;
}
function p2pAsks() { var from = addDays(today(), -21); return (S.inflows || []).filter(function (i) { return isP2P(i) && !i.pb && !i.xfer && i.date >= from && +i.amt >= 5; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; }); }
function p2pWho(i) { var m = P2PRX.exec(i.note || ''); return m ? m[0].charAt(0).toUpperCase() + m[0].slice(1).toLowerCase() : 'A deposit'; }
function p2pCard() {
  var l = p2pAsks(); if (!l.length) return '';
  return '<div class="tp-sect"><span>Was this paying you back?</span></div><div class="glass">' + l.slice(0, 4).map(function (i) { return '<button class="tp-row" data-act="backAsk" data-id="' + i.id + '">' + dateBox(i.date) + '<span class="tp-t"><b>' + esc(i.note || p2pWho(i)) + '</b><span>Into ' + esc(srcName(i.src)) + ' · tap to say what it was</span></span><span class="amt">' + money(+i.amt, 1) + '</span></button>'; }).join('') + '</div>';
}
/* a deposit pays what's still owed; if you already marked it paid, it just matches up; otherwise it comes off the purchase */
function pickUse(x, left) { var p = backPaid(x.id), o = backOwed(x); if (o > 0) return { use: r2(Math.min(left, o)), mark: 0 }; if (p > 0) return { use: 0, mark: r2(Math.min(left, p)) }; return { use: r2(Math.min(left, +x.amt)), mark: 0 }; }
function backAskSheet(i) {
  var left = r2(+i.amt - (i.backAmt || 0)), from = addDays(i.date, -60);
  var cands = (S.txns || []).filter(function (x) { return !x.backOf && !x.refund && +x.amt > 0 && x.date >= from && x.date <= addDays(i.date, 3); });
  var rank = function (x) { return backOwed(x) > 0 ? 0 : backPaid(x.id) > 0 ? 1 : +x.amt >= left ? 2 : 3; };
  cands.sort(function (a, b) { return rank(a) - rank(b) || (a.date < b.date ? 1 : -1); }); cands = cands.slice(0, 12);
  sheet(sxHead('Was this paying you back?') + '<p class="muted small">' + esc(i.note || p2pWho(i)) + ' · ' + money(+i.amt, 1) + ' into ' + esc(srcName(i.src)) + ' on ' + shortDate(i.date) + '.' + (i.backAmt > 0 ? ' ' + money(left, 1) + ' of it is left to place.' : '') + ' If friends were paying you back, pick the purchase and it comes off your spending.</p>' +
    (cands.length ? '<div class="glass" style="margin:8px 0">' + cands.map(function (x) { var u = pickUse(x, left); return '<button class="tp-row" data-act="backPick" data-id="' + x.id + '" data-a="' + i.id + '">' + dateBox(x.date) + '<span class="tp-t"><b>' + esc(spMerchant(x)) + '</b><span>' + (backOwed(x) > 0 ? money(backOwed(x), 1) + ' still owed · ' : '') + (u.mark ? 'already marked paid back ' + money(backPaid(x.id), 1) : 'takes ' + money(u.use, 1) + ' off') + '</span></span><span class="amt">' + money(backNet(x), 1) + '</span></button>'; }).join('') + '</div>' : '<p class="small muted">No recent purchases to match it to.</p>') +
    '<div class="acts" style="flex-wrap:wrap"><button class="tp-btn tp-ghost" data-act="backAskDone" data-id="' + i.id + '" data-a="same">A payback I already marked</button><button class="tp-btn tp-ghost" data-act="backAskDone" data-id="' + i.id + '" data-a="no">' + (i.backAmt > 0 ? 'The rest is money in' : 'No, it’s money in') + '</button></div>');
}
ACT.backAsk = function (d) { var i = byId(S.inflows || [], d.id); if (i) backAskSheet(i); };
ACT.backPick = function (d) {
  var x = txnById(d.id), i = byId(S.inflows || [], d.a); if (!x || !i) return;
  var left = r2(+i.amt - (i.backAmt || 0)), u = pickUse(x, left), use = u.use; if (!(use > 0) && !(u.mark > 0)) return;
  if (use > 0) { backSet(x, backPaid(x.id) + use); if (!(+x.owed >= backPaid(x.id))) x.owed = backPaid(x.id); i.links = (i.links || []).concat([{ id: x.id, amt: use }]); }
  i.backAmt = r2((i.backAmt || 0) + use + u.mark); i.pb = 'yes';
  render._keep = true; save(); left = r2(left - use - u.mark);
  if (!(use > 0)) { if (left > 0.004) { backAskSheet(i); toast('Matched to ' + spMerchant(x) + '. ' + money(left, 1) + ' left to place.'); } else { closeSheet(); toast('Matched to ' + spMerchant(x) + '. Not counted as money in.'); } return; }
  if (left > 0.004) { backAskSheet(i); toast(money(use, 1) + ' off ' + spMerchant(x) + '. ' + money(left, 1) + ' left to place.'); }
  else { closeSheet(); toast(spMerchant(x) + ' now counts as ' + money(backNet(x), 1) + ' of spending.'); }
};
ACT.backAskDone = function (d) {
  var i = byId(S.inflows || [], d.id); if (!i) return;
  if (d.a === 'same') { i.pb = 'yes'; i.backAmt = r2(+i.amt); } else if (i.backAmt > 0) { i.pb = 'yes'; i.restIn = 1; } else { i.pb = 'no'; delete i.backAmt; }
  closeSheet(); render._keep = true; save(); toast(d.a === 'same' ? 'Got it. Not counted as money in.' : 'Counted as money in.');
};
/* both show up under the bell */
var _badge16 = badgeItems;
badgeItems = function () {
  var out = _badge16(), seen = S.profile.badgeSeen || {}, td = today();
  try {
    p2pAsks().forEach(function (i) { var k = 'p2p:' + i.id; if (!seen[k]) out.push({ key: k, icon: 'people', title: p2pWho(i) + ' sent you ' + money(+i.amt, 1), sub: shortDate(i.date) + ' into ' + srcName(i.src) + '. Was it paying you back for something?', act: 'backAsk', id: i.id }); });
    owedList().forEach(function (x) { var k = 'owed:' + x.id; if (!seen[k] && x.date <= addDays(td, -7)) out.push({ key: k, icon: 'people', title: money(backOwed(x), 1) + ' still owed to you', sub: spMerchant(x) + ' on ' + shortDate(x.date) + '. Tap when it comes in, or to let it go.', act: 'backOpen', id: x.id }); });
  } catch (e) {}
  return out;
};
var _ctx16 = aiContext;
aiContext = function () { var c = _ctx16(); try { var o = owedList(); if (o.length) c.stillOwedToUser = o.map(function (x) { return { what: spMerchant(x), date: x.date, owed: backOwed(x) }; }); if ((S.txns || []).some(function (t) { return t.backOf; })) c.noteOnPaybacks = 'Negative purchase lines are friends paying the user back for a group purchase; only the net is their spending.'; } catch (e) {} return c; };

/* ---------- a trip estimate stays with its goal, mine or Together ----------
   Saving a plan used to keep only the total. Now the breakdown, tips and sources are saved on the goal,
   with the fare check and flight search one tap away from the goal itself. */
function tripGoal(id, where) { return where === 'tog' ? (typeof SH !== 'undefined' && SH.doc ? shLive('goals').filter(function (x) { return x.id === id; })[0] : null) : byId(S.goals, id); }
function tripKeep(g, where) { if (where === 'tog') shTouch('goals', g); else save(true); }
function tripPack(t) { var r = t.res || {}, c = function (o) { o = o || {}; return { total: Math.max(0, Math.round(num(o.total))), note: String(o.note || '').slice(0, 200), nights: Math.round(num(o.nights)) || 0 }; };
  return { at: today(), n: t.n, style: t.style, total: t.total, summary: String(r.summary || '').slice(0, 400), flight: c(r.flight), lodging: c(r.lodging), daily: c(r.daily), other: c(r.other), tips: (r.tips || []).slice(0, 3).map(function (x) { return String(x).slice(0, 220); }), when: String(r.whenToBook || '').slice(0, 260), sources: (t.sources || []).slice(0, 5).map(function (s) { return { title: String(s.title || '').slice(0, 80), url: s.url }; }) }; }
function tripBody(p) {
  var kv = function (a, b, note) { return b ? '<div class="kv"><span>' + a + (note ? '<br><span class="small muted">' + esc(String(note).slice(0, 140)) + '</span>' : '') + '</span><b>' + money(b) + '</b></div>' : ''; };
  return (p.summary ? '<p class="small" style="margin-top:0">' + esc(p.summary) + '</p>' : '') + '<div class="glass hero" style="padding:16px"><span class="label">Estimated total for ' + (p.n || 1) + '</span><div class="big" style="font-size:44px">' + money(p.total) + '</div>' + (p.n > 1 ? '<div class="small muted">' + money(Math.round(p.total / p.n)) + ' each</div>' : '') + '</div>' +
    kv('Flights', p.flight.total, p.flight.note) + kv('Lodging' + (p.lodging.nights ? ' · ' + p.lodging.nights + ' nights' : ''), p.lodging.total, p.lodging.note) + kv('Food, getting around, things to do', p.daily.total, p.daily.note) + kv('Other', p.other.total, p.other.note) +
    (p.tips.length ? '<label class="tp-label">Ways to spend less</label><ul class="small" style="padding-left:18px;margin:4px 0">' + p.tips.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') + (p.when ? '<p class="small muted">' + esc(p.when) + '</p>' : '') + aiSrcs(p.sources);
}
function tripLooks(g) { return !!(g.trip && (g.trip.plan || g.trip.to)) || /\b(trip|vacation|flight|getaway|honeymoon|travel)\b/i.test(g.name || ''); }
function tripBtn(g, where) { if (!tripLooks(g)) return ''; var has = g.trip && g.trip.plan; return '<button class="tp-btn tp-ghost tp-sm" data-act="tripInfo" data-id="' + g.id + '" data-a="' + where + '">' + (has ? 'Trip plan and fares' : 'Plan this trip') + '</button>'; }
function tripLine(g) { var t = g.trip; if (!t || !t.to) return ''; var log = t.log || [], last = log.length ? log[log.length - 1] : null; return '<p class="small muted mb0" style="margin-top:6px">' + esc((t.from || '?') + ' → ' + t.to) + (t.depart ? ' · ' + shortDate(t.depart) + (t.ret ? '–' + shortDate(t.ret) : '') : '') + (last ? ' · fare ' + money(last.p) + ' on ' + shortDate(last.d) : '') + '</p>'; }
ACT.tripInfo = function (d) {
  var g = tripGoal(d.id, d.a); if (!g) return; var t = g.trip || {}, p = t.plan, log = t.log || [], last = log.length ? log[log.length - 1] : null, low = log.length ? Math.min.apply(null, log.map(function (x) { return x.p; })) : null, key = 'fare' + g.id;
  if (!p && !t.to) { sheet(sxHead(g.name) + '<p class="muted">There’s no saved estimate on this goal. Run one and Tally keeps the flight, lodging and daily costs here, with fare checks.</p><div class="acts"><button class="tp-btn" data-act="tripPlanFor" data-id="' + g.id + '" data-a="' + d.a + '">Plan this trip</button></div>'); return; }
  var q = 'Flights from ' + (t.from || '') + ' to ' + (t.to || '') + (t.depart ? ' on ' + t.depart : '') + (t.ret ? ' through ' + t.ret : '');
  sheet(sxHead(g.name) + '<p class="small muted" style="margin-top:0">' + esc((t.from || '?') + ' → ' + (t.to || '?')) + (t.depart ? ' · ' + shortDate(t.depart) + (t.ret ? ' to ' + shortDate(t.ret) : '') : '') + (p ? ' · estimated ' + shortDate(p.at) : '') + '</p>' +
    (p ? tripBody(p) : '<p class="small muted">No cost estimate saved yet.</p>') +
    '<label class="tp-label">Flights</label><div class="kv"><span>' + (last ? 'Fare per person · checked ' + shortDate(last.d) : 'No fare checked yet') + (low != null && last && low < last.p ? '<br><span class="small muted">Lowest seen ' + money(low) + '</span>' : '') + '</span><b>' + (last ? money(last.p) : '—') + '</b></div>' + (t.note ? '<p class="small muted">Checked ' + shortDate(t.note.d) + ': ' + esc(t.note.t) + '</p>' : '') +
    '<div class="flex mt">' + aiBusyBtn(key, 'Check the fare now', 'tripFare', { id: g.id }).replace('data-act="tripFare"', 'data-act="tripFare" data-a="' + d.a + '"') + '<a class="tp-btn tp-ghost tp-sm" target="_blank" rel="noopener" href="https://www.google.com/travel/flights?q=' + encodeURIComponent(q) + '">Google Flights</a></div>' +
    '<p class="small muted">An estimate from prices found online. Check the real price before you book.</p><div class="acts"><button class="tp-btn tp-ghost" data-act="tripPlanFor" data-id="' + g.id + '" data-a="' + d.a + '">Update the estimate</button></div>');
};
ACT.tripFare = function (d) { aiGate(function () {
  var g = tripGoal(d.id, d.a), t = g && g.trip, key = 'fare' + d.id; if (!t || !t.from || !t.to || !t.depart || AIB[key]) return;
  AIB[key] = true; ACT.tripInfo(d);
  aiTask('fare', { from: t.from, to: t.to, depart: t.depart, returnDate: t.ret || '' }).then(function (j) {
    AIB[key] = false; var g2 = tripGoal(d.id, d.a); if (!g2) return; var t2 = g2.trip = g2.trip || t, pr = r2(num(j.data && j.data.price));
    if (pr > 0) { delete t2.note; t2.log = (t2.log || []).concat([{ d: today(), p: pr, auto: 1 }]); } else t2.note = { d: today(), t: String((j.data && j.data.note) || 'Couldn’t find a current fare for that route.').slice(0, 300) };
    tripKeep(g2, d.a); rerender(); if (document.getElementById('sheet')) ACT.tripInfo(d);
    toast(pr > 0 ? 'Lowest fare found: ' + money(pr) + (j.data.airline ? ' on ' + j.data.airline : '') + '.' : 'No fare found for those dates. Details are in the trip plan.');
  }).catch(function (e) { AIB[key] = false; if (document.getElementById('sheet')) ACT.tripInfo(d); toast(e.message); });
}); };
ACT.tripPlanFor = function (d) {
  var g = tripGoal(d.id, d.a); if (!g) return; var t = g.trip || {}, p = t.plan || {}, last = S.goals.filter(function (x) { return x.kind === 'trip' && x.trip && x.trip.from; }).pop();
  TRIPP = { to: t.to || String(g.name || '').replace(/^\s*(trip|vacation|flight|getaway)\s+(to|in)\s+/i, '').trim(), from: t.from || (last ? last.trip.from : ''), depart: t.depart || (g.due && g.due > today() ? g.due : ''), ret: t.ret || '', n: p.n || (d.a === 'tog' ? 2 : 1), style: p.style || 'mid', attach: { id: g.id, where: d.a } };
  ACT.tripPlan({ keep: 1 });
};
var _tripPlan17 = ACT.tripPlan;
ACT.tripPlan = function (d) { if (!(d && d.keep) && TRIPP) delete TRIPP.attach; return _tripPlan17.apply(this, arguments); };
var _tripPlanGo17 = ACT.tripPlanGo;
ACT.tripPlanGo = function () { var at = TRIPP && TRIPP.attach, r = _tripPlanGo17.apply(this, arguments); if (at && TRIPP) TRIPP.attach = at; return r; };
var _tripPlanShow17 = tripPlanShow;
tripPlanShow = function () { _tripPlanShow17.apply(this, arguments); var at = TRIPP && TRIPP.attach, box = document.querySelector('#sheet .acts'); if (at && box) box.innerHTML = '<button class="tp-btn" data-act="tripSave" data-a="attach">Save to this goal</button>'; };
ACT.tripSave = function (d) {
  var t = TRIPP; if (!t || !t.total) return; var name = 'Trip to ' + t.to, where = d.a, g = null;
  var trip = { from: t.from, to: t.to, depart: t.depart, ret: t.ret, fare: t.fare || '', log: t.fare ? [{ d: today(), p: t.fare }] : [], plan: tripPack(t) };
  if (where === 'attach' && t.attach) { where = t.attach.where; g = tripGoal(t.attach.id, where); if (!g) return; var old = g.trip || {}; trip.log = (old.log || []).concat(trip.log); if (old.points) trip.points = old.points; if (old.fare) trip.fare = old.fare; g.trip = trip; g.target = t.total; if (!g.due || where !== 'tog') g.due = t.depart; tripKeep(g, where); toast('Saved to ' + g.name + '. The target is now ' + money(t.total) + '.'); }
  else if (where === 'tog') { shTouch('goals', { id: 'g' + uid(), name: name, target: t.total, due: t.depart, trip: trip }); toast('Saved to Together with the full plan. Open it from Shared goals.'); }
  else { S.goals.push({ id: 'g' + uid(), name: name, kind: 'trip', target: t.total, acct: '', manual: 0, due: t.depart, note: '', trip: trip }); save(true); toast('Saved. It’s under Trips, and Tally will watch the fare.'); }
  TRIPP = null; closeSheet(); rerender();
};
/* editing a shared goal keeps its trip plan */
ACT.shGoalSave = function (d) { var n = val('sg_name').trim(); if (!n) return; var old = d.id ? shLive('goals').filter(function (x) { return x.id === d.id; })[0] : null, g = old ? JSON.parse(JSON.stringify(old)) : { id: 'g' + uid() }; g.name = n; g.target = r2(num(val('sg_t'))); g.due = val('sg_due'); shTouch('goals', g); closeSheet(); rerender(); };

/* ---------- Explore gets a named row on Home, like Together ---------- */
function exploreRow() { var nt = S.goals.filter(function (g) { return g.kind === 'trip'; }).length; return '<button class="glass tp-row cta exprow" data-act="go" data-a="explore"><span class="tp-tile">' + TP.svg('compass') + '</span><span class="tp-t"><b>Explore</b><span>Plan a trip and watch fares' + (nt ? ' (' + nt + ' saved)' : '') + ', follow markets, try a what-if</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>'; }

/* ---------- tickers: follow what you own, and let Ask Tally set the list ---------- */
function symClean(s) { s = String(s || '').trim().toUpperCase().replace(/^\$/, ''); return /^[A-Z][A-Z0-9.\-]{0,9}$/.test(s) ? s : ''; }
function ownedSyms() {
  var out = [], seen = {}; try { ((BANK.data || {}).accounts || []).forEach(function (a) { (a.hold || []).forEach(function (h) { var s = symClean(h.sym); if (s && !seen[s]) { seen[s] = 1; out.push({ sym: s, label: String(h.name || '').slice(0, 40), from: a.conn || a.name || '' }); } }); }); } catch (e) {}
  return out;
}
function watchAddMany(list, replace) {
  var have = {}, n = 0; if (replace) S.watch = []; S.watch.forEach(function (w) { have[w.sym] = 1; });
  (list || []).slice(0, 40).forEach(function (x) { var s = symClean(x && x.sym != null ? x.sym : x); if (!s || have[s]) return; have[s] = 1; S.watch.push({ sym: s, label: String((x && x.label) || '').slice(0, 40) }); n++; });
  return n;
}
ACT.watchOwned = function () { var n = watchAddMany(ownedSyms()); render._keep = true; save(); toast(n ? 'Added ' + n + ' you own.' : 'You already follow everything you own.'); };
var _explore18 = PAGES.explore;
PAGES.explore = function () {
  var h = _explore18.apply(this, arguments), own = ownedSyms(), miss = own.filter(function (o) { return !S.watch.some(function (w) { return w.sym === o.sym; }); });
  if (!miss.length) return h;
  var card = '<div class="glass tp-row static ownrow"><span class="tp-t"><b>You own ' + miss.length + ' you don’t follow yet</b><span>' + esc(miss.slice(0, 8).map(function (o) { return o.sym; }).join(', ') + (miss.length > 8 ? '…' : '')) + ' · from your linked investing accounts</span></span><button class="tp-btn tp-sm" data-act="watchOwned">Add them</button></div>';
  var at = h.indexOf('<div class="tp-sect"><span>Markets you follow</span>'); if (at < 0) return h; var end = h.indexOf('</div>', at) + 6; return h.slice(0, end) + card + h.slice(end);
};
var _ctx18 = aiContext;
aiContext = function () { var c = _ctx18(); try { c.tickersFollowed = S.watch.map(function (w) { return w.sym; }); var o = ownedSyms(); if (o.length) c.tickersOwnedInLinkedAccounts = o.map(function (x) { return x.sym; }); } catch (e) {} return c; };

/* mortgage rate over time: the weekly U.S. average, one or five years */
var MORTV = { span: 'y1' };
function mortChart(m) {
  var hist = (m && m.hist) || []; if (hist.length < 8) return '';
  var from = addDays(today(), MORTV.span === 'y5' ? -1830 : -372), pts = hist.filter(function (x) { return x[0] >= from; }); if (pts.length < 4) pts = hist;
  var ys = pts.map(function (x) { return x[1]; }), hi = Math.max.apply(null, ys), lo = Math.min.apply(null, ys), first = pts[0][1], now = pts[pts.length - 1][1];
  return '<div class="flex" style="justify-content:space-between;align-items:center;margin-top:12px;flex-wrap:nowrap;gap:8px"><span class="small muted">' + (now === first ? 'Same as ' : (now < first ? 'Down ' : 'Up ') + Math.abs(now - first).toFixed(2) + ' from ') + (MORTV.span === 'y5' ? 'five years' : 'a year') + ' ago · range ' + lo.toFixed(2) + '–' + hi.toFixed(2) + '%</span><span class="seg" style="flex:none;white-space:nowrap"><button type="button" data-act="mortSpan" data-a="y1" class="' + (MORTV.span === 'y1' ? 'on' : '') + '">1 yr</button><button type="button" data-act="mortSpan" data-a="y5" class="' + (MORTV.span === 'y5' ? 'on' : '') + '">5 yr</button></span></div>' +
    lineChart('mort', [{ name: '30-year rate', color: 'var(--c1)', pts: pts.map(function (x) { return { t: +parseD(x[0]), y: x[1] }; }) }], { h: 160, pct: true, num: true, fmt: function (v) { return (+v).toFixed(2) + '%'; }, label: '30-year mortgage rate over time' });
}
ACT.mortSpan = function (d) { MORTV.span = d.a === 'y5' ? 'y5' : 'y1'; loadMarkets(false); };

/* ---------- your own notes on goals and ideas (the Together notes, but private) ---------- */
var MYNK = '';
function myNotesOn(key) { return (S.notes || []).filter(function (n) { return n.on === key; }).sort(function (a, b) { return (a.at || '') < (b.at || '') ? -1 : 1; }); }
function myNoteBtn(list, id, title, wide) {
  var n = myNotesOn(list + ':' + id).length;
  return wide ? '<button class="tp-btn tp-ghost tp-sm" data-act="myNotes" data-a="' + list + ':' + esc(id) + '">' + TP.svg('note') + ' Notes' + (n ? ' · ' + n : '') + '</button>'
    : '<button class="notebtn' + (n ? ' has' : '') + '" data-act="myNotes" data-a="' + list + ':' + esc(id) + '" aria-label="Notes on ' + esc(title) + (n ? ', ' + n : '') + '">' + TP.svg('note') + (n ? '<em>' + n + '</em>' : '') + '</button>';
}
function myNoteTitle(key) { var i = key.indexOf(':'), list = key.slice(0, i), id = key.slice(i + 1), x = (list === 'goal' ? S.goals : S.ideas).filter(function (y) { return String(y.id) === id; })[0]; return x ? (x.name || x.text || 'Item') : 'Item'; }
function myNotesSheet(key) {
  MYNK = key; var list = myNotesOn(key);
  sheet(sxHead(myNoteTitle(key)) + '<p class="small muted" style="margin:-4px 0 10px">' + (key.indexOf('goal:') === 0 ? 'Goal' : 'Idea to try') + ' · your notes</p>' +
    (list.length ? '<div class="notes">' + list.map(function (n) { return '<div class="nt me"><div class="nth"><b>' + esc(shortDate(ymd(new Date(n.at)))) + '</b><span>' + esc(agoTxt(n.at)) + '</span><button data-act="myNoteDel" data-id="' + n.id + '" aria-label="Delete this note">' + TP.svg('close', 2.2) + '</button></div><div class="ntt">' + esc(n.text) + '</div></div>'; }).join('') + '</div>' : '<div class="empty" style="padding:10px 0 14px">No notes yet. A link, a number to beat, what you tried, what to do next.</div>') +
    '<textarea class="tp-input" id="mn_text" rows="3" placeholder="Write a note" aria-label="Write a note"></textarea><div class="acts"><button class="tp-btn" data-act="myNoteAdd">Add note</button></div>');
  var box = document.querySelector('#sheet .notes'); if (box) box.scrollTop = box.scrollHeight;
}
ACT.myNotes = function (d) { myNotesSheet(d.a); };
ACT.myNoteAdd = function () { var t = val('mn_text').trim(); if (!t || !MYNK) return; S.notes = S.notes || []; S.notes.push({ id: 'n' + uid(), on: MYNK, at: new Date().toISOString(), text: t.slice(0, 1000) }); render._keep = true; save(); myNotesSheet(MYNK); };
ACT.myNoteDel = function (d, el) { armDelete(el, function () { S.notes = (S.notes || []).filter(function (n) { return n.id !== d.id; }); render._keep = true; save(); myNotesSheet(MYNK); }); };
/* notes go when the goal or idea goes */
var _save19 = save;
save = function () { try { if (S.notes && S.notes.length) { var ok = {}; S.goals.forEach(function (g) { ok['goal:' + g.id] = 1; }); S.ideas.forEach(function (i) { ok['idea:' + i.id] = 1; }); S.notes = S.notes.filter(function (n) { return ok[n.on]; }); } } catch (e) {} return _save19.apply(this, arguments); };

/* ---------- Explore opens as a grid of topics; each tile opens just that topic ---------- */
TP.icons.grid = '<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>';
var EXV = '';
var EXT = [
  { k: 'trips', icon: 'plane', name: 'Trips', re: /^Trips/, sub: function () { var t = S.goals.filter(function (g) { return g.kind === 'trip'; }); return t.length ? t.length + ' saved · fares and plans' : 'Plan one, watch the fare'; } },
  { k: 'markets', icon: 'trend', name: 'Markets', re: /^Markets you follow|^This week in what you follow/, sub: function () { return (S.watch.length ? S.watch.length + ' ticker' + (S.watch.length > 1 ? 's' : '') : 'Tickers') + ', news, mortgage rate'; } },
  { k: 'insights', icon: 'spark', name: 'Insights', re: /^This week, from your numbers/, sub: function () { return 'This week from your numbers, plus a tip'; } },
  { k: 'offers', icon: 'card', name: 'Card offers', re: /^Card offers/, sub: function () { return 'Bonuses and 0% deals that fit you'; } },
  { k: 'tools', icon: 'sliders', name: 'Tools', re: /^Tools/, sub: function () { return 'What-if, credit, past check-ins'; } },
  { k: 'ideas', icon: 'bulb', name: 'Ideas to try', re: /^Ideas to try/, sub: function () { var n = S.ideas.filter(function (i) { return !i.done; }).length; return n ? n + ' to try' : 'Small moves to test'; } }
];
ACT.exGo = function (d) { EXV = d.a || ''; render(); window.scrollTo(0, 0); };
var _go19 = ACT.go;
ACT.go = function (d) { if (d && d.a === 'explore') EXV = ''; return _go19.apply(this, arguments); };
var _explore19 = PAGES.explore;
PAGES.explore = function () {
  var h = _explore19.apply(this, arguments), bl;
  try { bl = pageBlocks(h); } catch (e) { return h; }
  var topB = bl.filter(function (b) { return b.key === 'top'; }), hero = bl.filter(function (b) { return b.key === 'hero'; }), misc = bl.filter(function (b) { return b.key === 'misc'; });
  var sects = bl.filter(function (b) { return b.key === 'sect'; }), of = function (t) { return sects.filter(function (b) { return t.re.test(b.title); }); }, known = function (b) { return EXT.some(function (t) { return t.re.test(b.title); }); }, other = sects.filter(function (b) { return !known(b); });
  var t = EXT.filter(function (x) { return x.k === EXV; })[0];
  if (t) {
    var body = blocksHtml(of(t)); if (t.k === 'insights') body = blocksHtml(misc) + body;
    return topBar(t.name, 'Explore', 'explore') + (body || '<div class="glass"><div class="empty">Nothing here yet.</div></div>');
  }
  var grid = '<div class="exgrid">' + EXT.filter(function (x) { return of(x).length; }).map(function (x) { return '<button class="extile" data-act="exGo" data-a="' + x.k + '"><span class="tp-tile">' + TP.svg(x.icon) + '</span><b>' + esc(x.name) + '</b><span>' + esc(x.sub()) + '</span></button>'; }).join('') + '</div>';
  return blocksHtml(topB) + blocksHtml(hero) + grid + blocksHtml(other);
};
var _render19 = render;
render = function () { if (VIEW !== 'explore') EXV = ''; return _render19.apply(this, arguments); };

/* ---------- check-in: use what the bank saw ----------
   Pay that actually landed replaces the payday-setting guess. Card payments, money invested and transfers out
   that the bank caught go under "Went out", so they stop showing up as unexplained spending.
   A balance transfer into checking counts as money in, and comes off the card side. */
var PAYRX = /payroll|direct ?dep|dir ?dep|salary|wages|\badp\b|paychex|gusto|pay ?roll|\bpayrl\b/i;
var CKSTOP = { card: 1, credit: 1, visa: 1, signature: 1, rewards: 1, reward: 1, mastercard: 1, account: 1, payment: 1, bank: 1, online: 1 };
var CK_NS = ['Card payments', 'Transfers / savings'];
function ckConn(src) { try { var mp = BANK.map(), out = ''; ((BANK.data || {}).accounts || []).forEach(function (a) { if (mp[a.id] === src) out = a.conn || ''; }); return out; } catch (e) { return ''; } }
function ckCredits(from, to) {
  var out = []; try { var mp = BANK.map(); ((BANK.data || {}).accounts || []).forEach(function (a) { var src = mp[a.id]; if (!src || src.indexOf('new:') === 0) return; (a.txns || []).forEach(function (t) { if (t.amt > 0 && t.date >= addDays(from, -3) && t.date <= addDays(to, 6)) out.push({ src: src, date: t.date, amt: r2(t.amt), desc: String(t.desc || ''), used: false }); }); }); } catch (e) {}
  return out;
}
function ckPair(m, credits, test) { var hit = credits.filter(function (c) { if (c.used || c.src === m.src || !test(c.src) || Math.abs(c.amt - m.amt) > 0.005) return false; var g = daysBetween(m.date, c.date); return g >= -2 && g <= 5; }).sort(function (p, q) { return Math.abs(daysBetween(m.date, p.date)) - Math.abs(daysBetween(m.date, q.date)); })[0]; if (hit) hit.used = true; return hit || null; }
function ckCardByWords(note) {
  var n = String(note || '').toLowerCase(), hits = S.cards.filter(function (c) {
    if (c.off) return false; var words = (String(c.name || '') + ' ' + ckConn('c:' + c.id)).toLowerCase(), toks = words.split(/[^a-z0-9]+/).filter(function (w) { return w.length >= 4 && !CKSTOP[w] && !OWNSTOP[w]; });
    if (/american express|amex/.test(words)) toks.push('amex'); if (/barclay/.test(words)) toks.push('barclay'); if (/capital one/.test(words)) toks.push('capital one');
    return toks.some(function (t) { return n.indexOf(t) >= 0; });
  });
  return hits.length === 1 ? hits[0] : null;
}
function ckP2PAcct(i) { var m = P2PRX.exec(i.note || ''); if (!m) return null; var w = m[0].toLowerCase().replace(/\s+/g, ''); return S.accounts.filter(function (a) { return !a.closed && (a.kind === 'spend' || a.kind === 'save') && String(a.name || a.id).toLowerCase().replace(/\s+/g, '').indexOf(w) >= 0; })[0] || null; }
function ckCashSrc(src) { if (!src || src.indexOf('a:') !== 0) return false; var a = byId(S.accounts, src.slice(2)); return !!a && !a.closed && (a.kind === 'spend' || a.kind === 'save'); }
function ckBankFill() {
  if (!CK || typeof BANK === 'undefined' || !BANK.on || !BANK.on()) return;
  if (!CK.base) CK.base = { inc: JSON.parse(JSON.stringify(CK.inc)), known: JSON.parse(JSON.stringify(CK.known)), paid: JSON.parse(JSON.stringify(CK.paid)) };
  var from = CK.from, to = CK.to, payAmt = +((S.profile.pay || {}).amt) || 0, credits = ckCredits(from, to);
  var inc = JSON.parse(JSON.stringify(CK.base.inc)), known = JSON.parse(JSON.stringify(CK.base.known)), paid = JSON.parse(JSON.stringify(CK.base.paid));
  var infl = (S.inflows || []).filter(function (i) { return i.date >= from && i.date <= to && !i.xfer && +i.amt > 0 && ckCashSrc(i.src); }).map(function (i) { return { i: i, used: false }; });
  var p2p = function (i) { return typeof isP2P === 'function' && isP2P(i); };
  /* paychecks: the deposit nearest each payday */
  var days = paydaysBetween(from, to), pays = inc.filter(function (x) { return x.kind === 'pay'; });
  pays.forEach(function (x, n) {
    var d = days[n] || null, cand = infl.filter(function (o) { if (o.used || p2p(o.i) || BTRX.test(o.i.note || '')) return false; var ok = PAYRX.test(o.i.note || '') || (payAmt && +o.i.amt >= payAmt * 0.4); if (!ok) return false; if (!d) return PAYRX.test(o.i.note || ''); var g = daysBetween(d, o.i.date); return g >= -3 && g <= 4; })
      .sort(function (a, b) { return (PAYRX.test(b.i.note || '') - PAYRX.test(a.i.note || '')) || (d ? Math.abs(daysBetween(d, a.i.date)) - Math.abs(daysBetween(d, b.i.date)) : 0); })[0];
    if (cand) { cand.used = true; x.amt = r2(+cand.i.amt); x.bank = cand.i.note || 'Deposit'; if (!d) x.label = 'Paycheck · ' + shortDate(cand.i.date); }
    else if (d) x.miss = true;
  });
  /* other income you scheduled */
  inc.forEach(function (x) {
    if (x.kind !== 'other' || x.bank) return; var m = /·\s*([A-Z][a-z]{2} \d{1,2})$/.exec(x.label || ''); if (!m) return;
    var word = String(x.label).split('·')[0].trim().toLowerCase().split(/\s+/)[0] || '', cand = infl.filter(function (o) { if (o.used) return false; var nm = String(o.i.note || '').toLowerCase(); return (num(x.amt) ? Math.abs(+o.i.amt - num(x.amt)) <= Math.max(5, num(x.amt) * 0.15) : false) || (word.length >= 3 && nm.indexOf(word) >= 0); })[0];
    if (cand) { cand.used = true; x.amt = r2(+cand.i.amt); x.bank = cand.i.note || 'Deposit'; }
  });
  /* balance transfers paid out of a card into checking */
  (S.moves || []).forEach(function (mv) {
    if (mv.date < from || mv.date > to || !mv.src || mv.src.indexOf('c:') !== 0 || mv.why !== 'transfer') return;
    var amt = r2(+mv.amt), c = byId(S.cards, mv.src.slice(2)), into = infl.filter(function (o) { return !o.used && Math.abs(+o.i.amt - amt) <= 0.005 && Math.abs(daysBetween(mv.date, o.i.date)) <= 5; })[0];
    var cash = into || ckPair({ src: mv.src, date: mv.date, amt: amt }, credits, ckCashSrc);
    if (!cash && !/\b(ck|chk|check\w*|acct|account|deposit)\b/i.test(mv.note || '')) return; /* card to card: nothing reached your cash */
    if (into) into.used = true;
    inc.push({ label: 'Balance transfer from ' + (c ? c.name : 'a card') + ' · ' + shortDate(mv.date), amt: amt, kind: 'bt', bank: mv.note || 'Balance transfer' });
  });
  /* everything else that landed */
  infl.forEach(function (o) {
    if (o.used) return; var i = o.i, a = r2(+i.amt); if (a < 1) return;
    if (BTRX.test(i.note || '')) inc.push({ label: 'Balance transfer · ' + shortDate(i.date), amt: a, kind: 'bt', bank: i.note });
    else if (p2p(i) && i.pb === 'yes') inc.push({ label: 'Paid back to you · ' + shortDate(i.date), amt: a, kind: 'back', bank: i.note });
    else if (p2p(i) && ckP2PAcct(i)) return; /* cashed out from a Venmo or Cash App balance you track: a move between your accounts */
    else inc.push({ label: (i.note || 'Deposit') + ' · ' + shortDate(i.date), amt: a, kind: 'other', bank: i.note || 'Deposit' });
  });
  inc = inc.filter(function (x) { return !(x.kind === 'pay' && !x.bank && !num(x.amt) && inc.some(function (y) { return y.kind === 'pay' && y.bank; })); });
  /* money that went out of your cash accounts: card payments, investing, transfers */
  var sched = known.filter(function (x) { return x.card; }), credits2 = ckCredits(from, to);
  (S.moves || []).filter(function (mv) { return mv.date >= from && mv.date <= to && ckCashSrc(mv.src); }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }).forEach(function (mv) {
    var amt = r2(+mv.amt), key = 'bk' + (mv.ext || mv.id);
    if (mv.why === 'cardpay') {
      var hit = ckPair(mv, credits2, function (s) { return s.indexOf('c:') === 0; }), card = hit ? byId(S.cards, hit.src.slice(2)) : ckCardByWords(mv.note);
      var sc = sched.filter(function (x) { return !x.bank && ((card && x.card === card.id) || (!card && Math.abs(x.amt - amt) <= 1)) && Math.abs(daysBetween(x.date, mv.date)) <= 12; })[0];
      if (sc) { sc.amt = amt; sc.bank = mv.note || 'Card payment'; sc.bdate = mv.date; paid[sc.k] = true; return; }
      known.push({ k: key, label: (card ? card.name : 'Card') + ' payment', date: mv.date, amt: amt, card: '', cp: true, bank: mv.note || 'Card payment' }); paid[key] = true;
    } else if (mv.why === 'invest') { known.push({ k: key, label: (mv.note || 'Investing') , date: mv.date, amt: amt, card: '', mv: 'invest', bank: mv.note }); paid[key] = true; }
    else if (mv.why === 'transfer' || mv.why === 'yours') {
      if (ckPair(mv, credits2, ckCashSrc)) return; /* landed in another of your cash accounts: not money out */
      known.push({ k: key, label: mv.note || 'Transfer out', date: mv.date, amt: amt, card: '', mv: 'out', bank: mv.note }); paid[key] = true;
    }
  });
  CK.inc = inc; CK.known = known; CK.paid = paid; CK.bankFilled = true;
}
var _ckInit20 = ckInit;
ckInit = function () { var r = _ckInit20.apply(this, arguments); try { ckBankFill(); } catch (e) {} return r; };
var _fillCk20 = BANK.fillCheckin;
BANK.fillCheckin = function () { var r = _fillCk20.apply(this, arguments); try { if (CK && CK.step === 0) ckBankFill(); } catch (e) {} return r; };
ckMath = function () {
  var prev = CK.prev, prevCash = prev ? snapCash(prev) : null, prevCards = prevCardsTotal(prev);
  var inc = 0, bt = 0, back = 0; CK.inc.forEach(function (x) { var a = num(x.amt); inc += a; if (x.kind === 'bt') bt += a; if (x.kind === 'back') back += a; });
  var outBills = 0, outCards = 0, outMoves = 0, billRows = [];
  CK.known.forEach(function (x) { if (!CK.paid[x.k]) return; if (x.card || x.cp) outCards += x.amt; else if (x.mv) outMoves += x.amt; else { outBills += x.amt; billRows.push(x); } });
  var invest = 0, moveOut = 0;
  CK.moves.forEach(function (mv) { var a = num(mv.amt), acct = byId(S.accounts, mv.to); if (!a) return; if (!acct) moveOut += a; else if (acct.kind === 'invest' || acct.kind === 'retire') { invest += a; moveOut += a; } });
  CK.known.forEach(function (x) { if (CK.paid[x.k] && x.mv === 'invest') invest += x.amt; });
  var cash = ckCash(), cards = ckCards();
  var gap = prevCash == null ? null : r2(inc - outBills - outCards - outMoves - moveOut - (cash - prevCash));
  var logged = (S.txns || []).filter(function (x) { return x.date >= CK.from && x.date <= CK.to; });
  /* a bill you ticked above that your bank also logged as a purchase counts once */
  var covered = {}; billRows.forEach(function (b) { var t = logged.filter(function (x) { return !covered[x.id] && x.src && x.src.indexOf('a:') === 0 && Math.abs(+x.amt - b.amt) <= Math.max(2, b.amt * 0.15) && Math.abs(daysBetween(x.date, b.date)) <= 4 && isBillTxn(x); })[0]; if (t) covered[t.id] = 1; });
  var loggedCash = sumAmt(logged.filter(function (x) { return !covered[x.id] && x.src && x.src.indexOf('a:') === 0; })), loggedCards = sumAmt(logged.filter(function (x) { return x.src && x.src.indexOf('c:') === 0; }));
  var cardSpend = prevCards == null ? null : r2(cards - prevCards + outCards - bt);
  var unlogged = gap == null ? null : r2(gap - loggedCash), picks = CK.cats.length, ns = CK.cats.filter(function (c) { return CK_NS.indexOf(c) >= 0; }).length;
  var notSpend = unlogged != null && unlogged > 0 && picks ? r2(unlogged * ns / picks) : 0;
  return { inc: r2(inc), bt: r2(bt), back: r2(back), outBills: r2(outBills), outCards: r2(outCards), outMoves: r2(outMoves), invest: r2(invest), moveOut: r2(moveOut + outMoves), logged: logged, loggedCash: loggedCash, loggedCards: loggedCards, unlogged: unlogged, notSpend: notSpend, cash: cash, prevCash: prevCash, cards: cards, prevCards: prevCards, gap: gap, cardSpend: cardSpend,
    total: r2(Math.max(0, Math.max(0, gap || 0) + Math.max(0, cardSpend || 0) - back - notSpend)) };
};
/* "Card payments" and "Transfers / savings" are choices for unexplained money, but not spending */
var _ckPage20 = PAGES.checkin;
PAGES.checkin = function () {
  var h = _ckPage20.apply(this, arguments); if (!CK || CK.step !== 1) return h;
  var chips = CK_NS.map(function (c) { return '<button class="chip' + (CK.cats.indexOf(c) >= 0 ? ' on' : '') + '" data-act="ckCat" data-a="' + esc(c) + '" aria-pressed="' + (CK.cats.indexOf(c) >= 0) + '">' + c + '</button>'; }).join('');
  return h.replace('<div class="chips" id="ck_chips" style="margin-top:10px">', '<div class="chips" id="ck_chips" style="margin-top:10px">' + chips);
};
var _ckSave20 = ACT.ckSave;
ACT.ckSave = function () {
  var m = ckMath(), td = today(); _ckSave20.apply(this, arguments);
  try {
    var w = S.weeks.filter(function (x) { return !x.planned && x.app && ckDay(x) === td; })[0];
    if (w) {
      CK_NS.forEach(function (c) { if (w.cats) delete w.cats[c]; }); w.other = r2(Math.max(0, (w.other || 0) - m.bt - m.back)); w.invest = m.invest;
      var spendCats = CK.cats.filter(function (c) { return CK_NS.indexOf(c) < 0; });
      if (!spendCats.length && CK.cats.length) { w.gap = null; }
      if (CK.doneLine) CK.doneLine = CK.doneLine.replace(/, mostly [^.]*\./, spendCats.length ? ', mostly ' + spendCats.slice(0, 2).join(' and ').toLowerCase() + '.' : '.');
      save(true);
    }
  } catch (e) {}
};

/* ---------- earlier copies of your data (kept by the database, see migration 20261129230000) ---------- */
var VERS = null;
ACT.versions = function () {
  if (!CLOUD.on()) { toast('Earlier copies need your account. Turn on sync in Settings first.'); return; }
  VERS = null; sheet(sxHead('Earlier copies') + TP.loading('Getting your saved copies…'));
  CLOUD.api('GET', '/rest/v1/doc_versions?select=id,saved_at&order=saved_at.desc&limit=30').then(function (rows) { VERS = rows || []; versPaint(); })
    .catch(function (e) { sheet(sxHead('Earlier copies') + '<div class="tp-err">' + esc(e.message || 'Couldn’t load them') + '</div>'); });
};
function versPaint() {
  sheet(sxHead('Earlier copies') + '<p class="small muted" style="margin-top:0">Tally keeps up to 30 copies of your data: about one every 12 hours you use it, plus one right before anything that removes a lot. Going back replaces what’s here with that copy, and what’s here now is kept as a copy first, so you can undo it.</p>' +
    (VERS.length ? '<div class="glass">' + VERS.map(function (v) { var d = new Date(v.saved_at); return '<div class="tp-row static"><span class="tp-t"><b>' + esc(dowDate(ymd(d))) + '</b><span>' + esc(d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })) + ' · ' + esc(agoTxt(v.saved_at)) + '</span></span><button class="tp-btn tp-ghost tp-sm" data-act="versUse" data-id="' + v.id + '" data-label="Go back to this">Go back to this</button></div>'; }).join('') + '</div>'
      : '<div class="glass"><div class="empty">No copies yet. The first one is saved the next time your data changes.</div></div>') +
    (SH.on() && SH.cloud() ? '<div class="flex mt" style="justify-content:center"><button class="chip" data-act="spVersions">Together: earlier copies</button></div>' : ''));
}
/* Together's earlier copies: going back restores the shared lists for both of you */
var SPVERS = null;
ACT.spVersions = function () {
  if (!(SH.on() && SH.cloud())) return; SPVERS = null; sheet(sxHead('Together: earlier copies') + TP.loading('Getting saved copies…'));
  CLOUD.api('GET', '/rest/v1/space_versions?select=id,saved_at&space_id=eq.' + encodeURIComponent(SH.cfg.sid) + '&order=saved_at.desc&limit=30').then(function (rows) { SPVERS = rows || []; spVersPaint(); })
    .catch(function (e) { sheet(sxHead('Together: earlier copies') + '<div class="tp-err">' + esc(e.message || 'Couldn’t load them') + '</div>'); });
};
function spVersPaint() {
  sheet(sxHead('Together: earlier copies') + '<p class="small muted" style="margin-top:0">Copies of your shared lists, expenses, plans and songs: about one every 12 hours, plus one before anything that removes a lot. Going back changes it for both of you, and what’s there now is kept as a copy first. Audio files aren’t affected.</p>' +
    (SPVERS.length ? '<div class="glass">' + SPVERS.map(function (v) { var d = new Date(v.saved_at); return '<div class="tp-row static"><span class="tp-t"><b>' + esc(dowDate(ymd(d))) + '</b><span>' + esc(d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })) + ' · ' + esc(agoTxt(v.saved_at)) + '</span></span><button class="tp-btn tp-ghost tp-sm" data-act="spVersUse" data-id="' + (+v.id) + '" data-label="Go back to this">Go back to this</button></div>'; }).join('') + '</div>'
      : '<div class="glass"><div class="empty">No copies yet. The first one is saved the next time something shared changes.</div></div>'));
}
ACT.spVersUse = function (d, el) {
  armDelete(el, function () {
    el.textContent = 'Going back…';
    CLOUD.rpc('space_restore', { sid: SH.cfg.sid, version_id: +d.id }).then(function (st) {
      SH.doc = shClean(st); SH.keep(); closeSheet(); VIEW = 'together'; render(); toast('Together is back to that copy for both of you.');
    }).catch(function (e) { el.textContent = 'Go back to this'; toast(e.message || 'Couldn’t go back'); });
  });
};
ACT.versUse = function (d, el) {
  armDelete(el, function () {
    el.textContent = 'Loading…';
    CLOUD.api('GET', '/rest/v1/doc_versions?select=state,saved_at&id=eq.' + encodeURIComponent(d.id)).then(function (rows) {
      var o = rows && rows[0] && rows[0].state; if (!o || !Array.isArray(o.weeks) || !Array.isArray(o.snaps)) throw new Error('That copy looks empty');
      S = normalize(o); closeSheet(); VIEW = 'home'; Sync.keepNext = true; save(); toast('Back to your copy from ' + dowDate(ymd(new Date(rows[0].saved_at))) + '.');
    }).catch(function (e) { el.textContent = 'Go back to this'; toast(e.message || 'Couldn’t load that copy'); });
  });
};

/* ---------- bills over time: what's changing, and month by month or week by week ---------- */
function billNext(b, td) { var c = billChanges(b).filter(function (x) { return x.from > td; })[0], out = []; if (c) out.push(money(+c.amount) + ' from ' + shortDate(c.from)); if (b.end && b.end >= td) out.push('Last payment ' + shortDate(b.end)); return out.join(' · '); }
function billFind(name) {
  var n = String(name || '').toLowerCase().trim(); if (!n) return null; var live = S.bills.filter(function (b) { return !b.off; });
  return live.filter(function (b) { return String(b.name).toLowerCase() === n; })[0] || live.filter(function (b) { var bn = String(b.name).toLowerCase(); return bn.indexOf(n) >= 0 || n.indexOf(bn) >= 0; })[0] || live.filter(function (b) { var w = n.split(/[^a-z0-9]+/).filter(function (x) { return x.length >= 4; }); return w.some(function (x) { return String(b.name).toLowerCase().indexOf(x) >= 0; }); })[0] || null;
}
function billsAhead(td, until) {
  var out = [];
  S.bills.forEach(function (b) {
    if (b.off) return; var before = billAmtOn(b, addDays(td, -1));
    if (b.start && b.start > td && b.start <= until) out.push({ d: b.start, t: b.name + ' starts', s: money(billAmtOn(b, b.start)) + (b.freq === 'y' ? ' a year' : b.freq === 'c' ? ' ' + billEveryLabel(b).toLowerCase() : ' a month'), diff: billMonthly({ amount: billAmtOn(b, b.start), freq: b.freq, n: b.n, unit: b.unit }), b: b });
    billChanges(b).forEach(function (c) { if (c.from > td && c.from <= until) { var old = billAmtOn(b, addDays(c.from, -1)); out.push({ d: c.from, t: b.name + ': ' + money(old) + ' → ' + money(+c.amount), s: 'from ' + shortDate(c.from), diff: billMonthly({ amount: +c.amount - old, freq: b.freq, n: b.n, unit: b.unit }), b: b }); } });
    if (b.end && b.end >= td && b.end <= until) out.push({ d: b.end, t: b.name + ' ends', s: 'last payment ' + shortDate(b.end), diff: -billMonthly({ amount: billAmtOn(b, b.end), freq: b.freq, n: b.n, unit: b.unit }), b: b, end: true });
  });
  return out.sort(function (x, y) { return x.d < y.d ? -1 : 1; });
}
var PLANV = 'm';
function billPlanner() {
  /* built from the same day-by-day forecast as the 30-day card (forecast()), stretched to the planner's horizon,
     so both always agree. Bills paid by card aren't counted against checking; their card payment is.
     Card payments only come from real balances and statements you've entered, so later months say so. */
  if (!S.bills.length) return '';
  var td = today(), periods = [];
  if (PLANV === 'w') { for (var i = 0; i < 12; i++) { var a = addDays(td, i * 7); periods.push({ from: a, to: addDays(a, 6), label: shortDate(a) }); } }
  else { var d0 = parseD(td); for (var j = 0; j < 12; j++) { var ms = ymd(new Date(d0.getFullYear(), d0.getMonth() + j, 1)), me = monthEnd(ms); periods.push({ from: j ? ms : td, to: me, label: MON[parseD(ms).getMonth()] + (parseD(ms).getMonth() === 0 || j === 0 ? ' ’' + String(parseD(ms).getFullYear()).slice(2) : ''), part: j === 0 }); } }
  var f = forecast(daysBetween(td, periods[periods.length - 1].to)), ahead = billsAhead(td, periods[periods.length - 1].to);
  var run = f.start0 != null ? f.start0 : billCash(), fd = { daily: f.daily };
  periods.forEach(function (q) {
    var days = f.days.filter(function (x) { return x.d >= q.from && x.d <= q.to; }), ev = [];
    days.forEach(function (x) { x.ev.forEach(function (e) { ev.push(Object.assign({ date: x.d }, e)); }); });
    q.bills = ev.filter(function (e) { return e.type === 'bill' && e.amt; });
    q.billAll = r2(q.bills.reduce(function (t, e) { return t + e.amt; }, 0));
    q.chkBills = q.bills.filter(function (e) { return !billOnCard(e) && !billFromSave(e) && !billPaidAhead(e); });
    q.billT = r2(q.chkBills.reduce(function (t, e) { return t + e.amt; }, 0));
    q.cards = ev.filter(function (e) { return e.type === 'due'; });
    q.cardT = r2(q.cards.reduce(function (t, e) { return t + (+e.amt || 0); }, 0));
    q.cards.forEach(function (e) { var c = byId(S.cards, e.card), cl = c ? cardLastClose(c, addDays(e.date, -1)) : null; e.unknown = !(+e.amt) && e.est && (!cl || cl >= td); }); /* its statement hasn't closed yet */
    q.cardsUnknown = q.cards.some(function (e) { return e.unknown; });
    q.saves = f.steps.filter(function (s2) { return s2.save && !s2.fromSave && s2.amt < 0 && s2.d >= q.from && s2.d <= q.to; }); /* transfers out of checking; income that lands in savings (amt > 0) is not one */
    q.saveT = r2(q.saves.reduce(function (t, s2) { return t - s2.amt; }, 0));
    q.ins = ev.filter(function (e) { return e.type === 'inc' && e.amt; });
    q.inT = r2(ev.filter(function (e) { return e.type === 'pay'; }).reduce(function (t, e) { return t + e.amt; }, 0) + q.ins.filter(function (e) { return incToSpend(e); }).reduce(function (t, e) { return t + e.amt; }, 0));
    q.outT = r2(q.billT + q.cardT + q.saveT);
    q.left = r2(q.inT - q.outT);
    run = r2(run + q.left); q.run = run;
    q.real = days.length ? days[days.length - 1].chk : run;
    q.chg = ahead.filter(function (c) { return c.d >= q.from && c.d <= q.to; });
  });
  var mx = Math.max.apply(null, periods.map(function (q) { return q.billAll; }).concat([1]));
  var h = '<div class="tp-sect"><span>' + (PLANV === 'w' ? 'Week by week' : 'Month by month') + '</span><span class="sp"></span>' + '<span class="seg" style="flex:none"><button type="button" data-act="planView" data-a="m" class="' + (PLANV === 'm' ? 'on' : '') + '">Months</button><button type="button" data-act="planView" data-a="w" class="' + (PLANV === 'w' ? 'on' : '') + '">Weeks</button></span></div><div class="glass pad">';
  if (ahead.length) h += '<div class="small muted" style="margin-bottom:6px">Changes ahead</div>' + ahead.map(function (c) { return '<button class="kv kvbtn" data-act="billEdit" data-id="' + c.b.id + '"><span>' + shortDate(c.d) + ' · ' + esc(c.t) + '</span><b class="' + (c.diff < 0 ? 'up' : '') + '">' + (c.diff ? (c.diff < 0 ? '−' : '+') + money(Math.abs(c.diff)) + '/mo' : '') + '</b></button>'; }).join('');
  else h += '<p class="small muted" style="margin-top:0">Know a bill is changing, starting or ending? Open it and use <b>Changes ahead</b>, or tell Ask Tally. It shows up here.</p>';
  h += '<div class="pbars" role="img" aria-label="Bills per ' + (PLANV === 'w' ? 'week' : 'month') + ' ahead">' + periods.map(function (q) { return '<span class="pb' + (q.chg.length ? ' chg' : '') + '"><i style="height:' + Math.max(3, q.billAll / mx * 100).toFixed(1) + '%"></i><em>' + esc(q.label.replace(/ ’\d\d$/, '')) + '</em></span>'; }).join('') + '</div>';
  h += '<div class="fct"><div class="fch"><span>' + (PLANV === 'w' ? 'Week of' : 'Month') + '</span><span>In</span><span>Out</span><span>Left</span><b>Total</b></div>' + periods.map(function (q) {
    var lines = q.chg.map(function (c) { return '<div class="kv"><span><b>' + shortDate(c.d) + ' · ' + esc(c.t) + '</b></span><b>' + (c.diff ? (c.diff < 0 ? '−' : '+') + money(Math.abs(c.diff)) + '/mo' : '') + '</b></div>'; }).join('') +
      q.bills.map(function (e) { var oc = billOnCard(e), fs = !oc && billFromSave(e), pa = !oc && !fs && billPaidAhead(e); return '<div class="kv"><span>' + shortDate(e.date) + ' · ' + esc(e.title) + (oc ? ' <em class="muted">on ' + esc(e.sub) + ', in its card payment</em>' : fs ? ' <em class="muted">from ' + esc(e.sub) + '</em>' : pa ? ' <em class="muted">already paid</em>' : '') + (e.once ? ' <em class="muted">one-time</em>' : e.onceAmt ? ' <em class="muted">this month only</em>' : '') + '</span><b' + (oc || fs || pa ? ' class="muted"' : '') + '>' + money(e.amt) + '</b></div>'; }).join('') +
      q.cards.map(function (e) { return '<div class="kv"><span>' + shortDate(e.date) + ' · ' + esc(e.title.replace(' payment due', ' payment')) + (e.unknown ? ' <em class="muted">not known yet</em>' : !(+e.amt) ? ' <em class="muted">nothing owed</em>' : e.est ? ' <em class="muted">estimate</em>' : '') + '</span><b>' + (+e.amt ? money(e.amt) : '—') + '</b></div>'; }).join('') +
      (q.saveT ? '<div class="kv"><span>To savings (your weekly plan)</span><b>' + money(q.saveT) + '</b></div>' : '') +
      q.ins.map(function (e) { return '<div class="kv"><span>' + shortDate(e.date) + ' · ' + esc(e.title) + ' <em class="muted">' + (e.once ? 'one-time' : 'income') + (incToSpend(e) ? '' : ', to savings') + '</em></span><b class="up">+' + money(e.amt) + '</b></div>'; }).join('');
    return '<details class="fcw"><summary><span class="fd">' + esc(q.label) + (q.part ? ' <em class="muted">rest</em>' : '') + (q.chg.length ? ' <i class="chgdot" title="A bill changes"></i>' : '') + (q.cardsUnknown ? '<em class="fdip">card payments not known yet</em>' : '') + '</span><span class="up">+' + moneyK(q.inT) + '</span><span>−' + moneyK(q.outT) + '</span><span class="' + (q.left < 0 ? 'neg' : '') + '">' + moneyK(q.left) + '</span><b class="' + (q.run < 0 ? 'neg' : '') + '">' + moneyK(q.run) + '</b></summary><div class="fcl">' + (lines || '<p class="small muted">Nothing scheduled.</p>') +
      '<div class="kv fctot"><span>Checking if you kept every dollar left</span><b>' + money(q.run) + '</b></div>' + (fd.daily ? '<div class="kv fctot"><span>After your usual everyday spending (about ' + money(fd.daily * 7) + ' a week)</span><b class="' + (q.real < 0 ? 'neg' : '') + '">' + money(q.real) + '</b></div>' : '') + '</div></details>';
  }).join('') + '</div>';
  h += '<p class="small muted mb0" style="margin-top:8px">In is your paychecks after auto-save plus other income into checking. Out is bills paid from checking, card payments and your weekly move to savings; a bill you pay by card shows up in its card payment instead. Total starts from the ' + money(f.start0 != null ? f.start0 : billCash()) + ' in checking now and adds each Left, so it’s the most you could have if you spent nothing else. Card payments only count balances and statements you’ve entered, so later ones show as not known yet. Tap a ' + (PLANV === 'w' ? 'week' : 'month') + ' for the lines and the total after your usual spending, the same as the 30-day forecast on Home.</p></div>';
  return h;
}
ACT.planView = function (d) { PLANV = d.a === 'w' ? 'w' : 'm'; render._keep = true; render(); };


/* ---------- Together: songs you're making, with audio takes, lyrics and notes ---------- */
TP.icons.music = '<path d="M9 18V5.5l11-2.2v12.4"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="15.7" r="2.5"/><path d="M9 9.4l11-2.2"/>';
var SONG = null, SONGUP = {}, SONGURL = {}, SONGBLOB = {};
/* Takes play from a full copy on the phone, not streamed: a big WAV streamed over a so-so connection stutters.
   Copies stay in memory until the app closes (oldest dropped past ~250 MB). */
function takeCache(path, blob) {
  if (blob) { SONGBLOB[path] = { b: blob, u: URL.createObjectURL(blob), at: Date.now() };
    var keys = Object.keys(SONGBLOB).sort(function (a, b) { return SONGBLOB[a].at - SONGBLOB[b].at; }), tot = 0; keys.forEach(function (k) { tot += SONGBLOB[k].b.size; });
    keys.forEach(function (k) { if (tot <= 250e6 || k === path) return; var a = document.querySelector('audio[data-path="' + k + '"]'); if (a && !a.paused) return; tot -= SONGBLOB[k].b.size; try { URL.revokeObjectURL(SONGBLOB[k].u); } catch (e) {} delete SONGBLOB[k]; }); }
  return SONGBLOB[path] || null;
}
/* iPhone: after the mic has been used, the page can stay in call-audio mode (quiet, rough sound). Music mode for playback. */
var MICON = 0;
function audioMode(t) { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch (e) {} }
document.addEventListener('play', function () { if (!MICON) audioMode('playback'); }, true);
var SONGST = [['idea', 'Idea'], ['writing', 'Writing'], ['recording', 'Recording'], ['mixing', 'Mixing'], ['done', 'Done']];
function songById(id) { return shLive('songs').filter(function (s) { return s.id === id; })[0] || null; }
function songStatus(s) { var t = SONGST.filter(function (x) { return x[0] === s.status; })[0]; return t ? t[1] : 'Idea'; }
function songAudioOK() { return SH.cloud && SH.cloud() && SH.cfg.sid && CLOUD.on(); }
function fileSize(n) { n = +n || 0; return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
function songsPage() {
  if (SONG && songById(SONG)) return songPage(songById(SONG));
  SONG = null;
  var list = shLive('songs').sort(function (a, b) { return (a.upd || '') < (b.upd || '') ? 1 : -1; });
  var h = '<div class="glass pad"><div class="addline"><input class="tp-input" id="sg_new" placeholder="New song title" aria-label="New song title" enterkeyhint="done"><button class="tp-btn tp-sm" data-act="songAdd">Add</button></div></div>';
  if (!list.length) return h + '<div class="glass"><div class="empty">No songs yet. Add a title, then drop in voice memos, demos and lyrics as you go.</div></div>';
  return h + '<div class="tp-sect"><span>Songs</span><span class="sp"></span><span class="small muted">' + list.length + '</span></div><div class="glass">' + list.map(function (s) {
    var nf = (s.files || []).length, nn = notesOn('songs:' + s.id).length, who = s.by ? (s.by === SH.cfg.me ? 'you' : shPerson(s.by).name) : '';
    return '<button class="tp-row" data-act="songOpen" data-id="' + s.id + '"><span class="tp-tile">' + TP.svg('music') + '</span><span class="tp-t"><b>' + esc(s.title || 'Untitled') + '</b><span>' + songStatus(s) + (nf ? ' · ' + nf + ' take' + (nf > 1 ? 's' : '') : '') + ((s.lyrics || '').trim() ? ' · lyrics' : '') + (nn ? ' · ' + nn + ' note' + (nn > 1 ? 's' : '') : '') + (s.upd ? ' · ' + agoTxt(s.upd) + (who ? ' by ' + esc(who) : '') : '') + '</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>';
  }).join('') + '</div>';
}
function songPage(s) {
  var files = (s.files || []).slice().sort(function (a, b) { return (a.at || '') < (b.at || '') ? 1 : -1; }), notes = notesOn('songs:' + s.id), up = SONGUP[s.id];
  var h = '<button class="tp-btn tp-ghost tp-sm songback" data-act="songBack">← All songs</button>';
  h += '<div class="glass pad"><input class="tp-input songttl" id="sg_title" value="' + esc(s.title || '') + '" aria-label="Song title" placeholder="Untitled">' +
    '<div class="chips" style="margin-top:10px" role="group" aria-label="Where this song is at">' + SONGST.map(function (x) { return '<button class="chip' + (s.status === x[0] || (!s.status && x[0] === 'idea') ? ' on' : '') + '" data-act="songStatus" data-a="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div></div>';
  h += '<div class="tp-sect"><span>Audio</span><span class="sp"></span>' + (songAudioOK() ? (recOK() ? '<button class="tp-btn tp-ghost tp-sm recopen" data-act="recOpen"><i class="recdot"></i>Record</button>' : '') + '<label class="tp-btn tp-sm" for="sg_file">' + (up ? 'Uploading…' : '+ Add audio') + '</label><input type="file" id="sg_file" accept="audio/*,.m4a,.mp3,.wav,.aif,.aiff,.caf,.ogg,.flac" multiple hidden>' : '') + '</div><div class="glass">';
  if (!songAudioOK()) h += '<div class="empty">Audio needs your Tally account and a shared space set up with it.</div>';
  else if (!files.length && !up) h += '<div class="empty">No takes yet. Add a voice memo, a demo or a bounce. Files over 50 MB are turned into a high-quality MP3 first.</div>';
  if (up) h += '<div class="tp-row static"><span class="tp-tile">' + TP.svg('music') + '</span><span class="tp-t"><b>' + esc(up) + '</b><span id="sgupmsg">' + esc(SONGUPMSG[s.id] || 'Uploading…') + '</span></span></div>';
  h += files.map(function (f) {
    var url = SONGBLOB[f.path], who = f.by === SH.cfg.me ? 'You' : shPerson(f.by).name, bed = f.over ? (s.files || []).filter(function (x) { return x.id === f.over; })[0] : null;
    return '<div class="take"><div class="flex" style="justify-content:space-between;flex-wrap:nowrap;gap:8px"><span class="tp-t"><b>' + esc(f.label || f.name) + '</b><span>' + esc(who) + ' · ' + esc(agoTxt(f.at)) + ' · ' + fileSize(f.size) + (bed ? ' · over ' + esc(bed.label || bed.name) : '') + '</span></span><button class="ibtn" data-act="takeMenu" data-id="' + esc(f.id) + '" aria-label="Options for ' + esc(f.label || f.name) + '">' + TP.svg('more') + '</button></div>' +
      (url ? '<audio controls playsinline preload="auto" data-path="' + esc(f.path) + '" src="' + esc(url.u) + '" style="width:100%;margin-top:8px"></audio>' : '<button class="tp-btn tp-ghost tp-sm" data-act="takePlay" data-id="' + esc(f.id) + '" style="margin-top:8px">▶ Play</button>') + '<div class="takeacts">' + (recOK() ? '<button class="tp-btn tp-ghost tp-sm overbtn" data-act="takeOver" data-id="' + esc(f.id) + '"><i class="recdot"></i>Sing over this</button>' : '') + (bed && f.mix && f.mix.v && songAudioOK() && stuOK() ? '<button class="tp-btn tp-ghost tp-sm" data-act="takeRemix" data-id="' + esc(f.id) + '">Remix</button>' : '') + (songAudioOK() ? '<button class="tp-btn tp-ghost tp-sm" data-act="takeTrim" data-id="' + esc(f.id) + '">Trim</button>' : '') + '<button class="tp-btn tp-ghost tp-sm' + (SHARE[f.id] ? ' on' : '') + '" data-act="takeShare" data-id="' + esc(f.id) + '">' + (SHARE[f.id] ? 'Send' : 'Share') + '</button></div></div>';
  }).join('');
  h += '</div>';
  h += '<div class="tp-sect"><span>Lyrics</span><span class="sp"></span><span class="small muted" id="sg_lsaved">' + (s.lyricsBy ? 'Last edit: ' + esc(s.lyricsBy === SH.cfg.me ? 'you' : shPerson(s.lyricsBy).name) + ', ' + esc(agoTxt(s.lyricsAt)) : '') + '</span><button class="linkbtn" data-act="songLyrRead" style="margin-left:12px">Full screen</button></div><div class="glass pad"><textarea class="tp-input lyrics" id="sg_lyrics" rows="12" placeholder="Verse 1…" aria-label="Lyrics">' + esc(s.lyrics || '') + '</textarea></div>';
  h += '<div class="tp-sect"><span>Song notes</span></div><div class="glass pad">' + (notes.length ? '<div class="notes" style="max-height:none">' + notes.map(function (n) { var mine = n.by === SH.cfg.me; return '<div class="nt' + (mine ? ' me' : '') + '"><div class="nth"><b>' + esc(mine ? 'You' : shPerson(n.by).name) + '</b><span>' + esc(agoTxt(n.at)) + '</span>' + (mine ? '<button data-act="songNoteDel" data-id="' + n.id + '" aria-label="Delete this note">' + TP.svg('close', 2.2) + '</button>' : '') + '</div><div class="ntt">' + esc(n.text) + '</div></div>'; }).join('') + '</div>' : '<p class="small muted" style="margin-top:0">Ideas, structure, what to change in the next take.</p>') +
    '<textarea class="tp-input" id="sg_note" rows="2" placeholder="Add a note" aria-label="Add a note"></textarea><div class="acts"><button class="tp-btn tp-sm" data-act="songNoteAdd">Add note</button></div></div>';
  h += '<button class="tp-btn tp-ghost tp-block mt" data-act="songDel" data-label="Delete this song">Delete this song</button>';
  return h;
}
ACT.songAdd = function () { var t = val('sg_new').trim(); if (!t) return; var s = { id: 's' + uid(), title: t.slice(0, 80), status: 'idea', lyrics: '', files: [], by: SH.cfg.me, date: today(), last: { by: SH.cfg.me, what: 'started this song', at: new Date().toISOString() } }; shTouch('songs', s); SONG = s.id; render(); window.scrollTo(0, 0); };
ACT.songOpen = function (d) { SONG = d.id; render(); window.scrollTo(0, 0); };
ACT.songBack = function () { songLyricsSave(); SONG = null; render(); };
ACT.songStatus = function (d) { var s = songById(SONG); if (!s || s.status === d.a) return; s.status = d.a; s.by = SH.cfg.me; songMark(s, 'moved it to ' + songStatus(s)); shTouch('songs', s); render._keep = true; render(); };
function songLyricsSave() {
  var s = songById(SONG), ta = document.getElementById('sg_lyrics'), ti = document.getElementById('sg_title'); if (!s) return;
  var ch = false;
  if (ta && ta.value !== (s.lyrics || '')) { s.lyrics = ta.value.slice(0, 20000); s.lyricsBy = SH.cfg.me; s.lyricsAt = new Date().toISOString(); ch = true; songMark(s, 'edited the lyrics'); }
  if (ti && ti.value.trim() && ti.value.trim() !== s.title) { s.title = ti.value.trim().slice(0, 80); ch = true; songMark(s, 'renamed it'); }
  if (ch) { s.by = SH.cfg.me; shTouch('songs', s); var l = document.getElementById('sg_lsaved'); if (l) l.textContent = 'Saved'; }
}
var SONGT = null;
document.addEventListener('input', function (e) { var id = e.target && e.target.id; if (id === 'sg_lyrics' || id === 'sg_title') { var l = document.getElementById('sg_lsaved'); if (l) l.textContent = 'Saving…'; clearTimeout(SONGT); SONGT = setTimeout(songLyricsSave, 1200); } });
document.addEventListener('focusout', function (e) { var id = e.target && e.target.id; if (id === 'sg_lyrics' || id === 'sg_title') { clearTimeout(SONGT); songLyricsSave(); } });
document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target && e.target.id === 'sg_new') { e.preventDefault(); ACT.songAdd(); } });
ACT.songNoteAdd = function () { var t = val('sg_note').trim(), s = songById(SONG); if (!t || !s) return; songLyricsSave(); shTouch('notes', { id: 'n' + uid(), on: 'songs:' + s.id, by: SH.cfg.me, at: new Date().toISOString(), text: t.slice(0, 1000), ttl: String(s.title || 'Song').slice(0, 40) }); render._keep = true; render(); };
ACT.songNoteDel = function (d, el) { armDelete(el, function () { var n = shLive('notes').filter(function (x) { return x.id === d.id; })[0]; if (!n || n.by !== SH.cfg.me) return; n.del = true; shTouch('notes', n); render._keep = true; render(); }); };
/* audio: stored privately; playing makes a link that works for an hour */
function songStore(method, path, body, type) {
  return CLOUD.token().then(function (at) {
    var h = { apikey: CLOUD.key, Authorization: 'Bearer ' + at }; if (type) h['Content-Type'] = type; else if (body != null && !(body instanceof Blob)) h['Content-Type'] = 'application/json'; if (method === 'POST' && body instanceof Blob) h['x-upsert'] = 'false';
    return fetch(CLOUD.url + '/storage/v1/' + path, { method: method, headers: h, body: body instanceof Blob ? body : body == null ? undefined : JSON.stringify(body) }).then(function (r) {
      return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {} if (!r.ok) throw new Error((j && (j.message || j.error)) || 'Storage error ' + r.status); return j; });
    });
  });
}
var SONGUPMSG = {};
/* decode an audio file and encode it as MP3 (320 kbps, lower only if a long file would still be over 50 MB) */
function songShrink(f, prog) {
  var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return Promise.reject(new Error('this browser can’t convert audio'));
  return Promise.all([f.arrayBuffer(), lameLoad()]).then(function (r) {
    var ctx = new AC(); return new Promise(function (res, rej) { ctx.decodeAudioData(r[0], res, function () { rej(new Error('couldn’t read that file')); }); }).then(function (buf) { try { ctx.close(); } catch (e) {} return [buf, r[1]]; });
  }).then(function (r) {
    var buf = r[0], L = r[1], sr = buf.sampleRate, nc = Math.min(2, buf.numberOfChannels), secs = buf.duration;
    if ([32000, 44100, 48000].indexOf(sr) < 0) throw new Error('unusual sample rate (' + sr + ' Hz)');
    var kbps = [320, 256, 224, 192, 160, 128].filter(function (k) { return k * 1000 / 8 * secs < 50e6; })[0]; if (!kbps) throw new Error('it’s too long to fit in 50 MB');
    var enc = new L.Mp3Encoder(nc, sr, kbps), ch = [];
    for (var c = 0; c < nc; c++) { var fd = buf.getChannelData(c), o = new Int16Array(fd.length); for (var i = 0; i < fd.length; i++) { var x = Math.max(-1, Math.min(1, fd[i])); o[i] = x < 0 ? x * 32768 : x * 32767; } ch.push(o); }
    var parts = [], pos = 0, step = 1152 * 60, n = ch[0].length;
    return new Promise(function (res) { (function go() {
      var end = Math.min(n, pos + step);
      for (; pos < end; pos += 1152) { var m = nc === 2 ? enc.encodeBuffer(ch[0].subarray(pos, pos + 1152), ch[1].subarray(pos, pos + 1152)) : enc.encodeBuffer(ch[0].subarray(pos, pos + 1152)); if (m.length) parts.push(m); }
      prog(Math.round(pos / n * 100));
      if (pos < n) setTimeout(go, 0); else { var t = enc.flush(); if (t.length) parts.push(t); var name = String(f.name).replace(/\.[a-z0-9]+$/i, '') + '.mp3'; var out = new File(parts, name, { type: 'audio/mpeg' }); out.label = String(f.name).replace(/\.[a-z0-9]+$/i, ''); res(out); }
    })(); });
  });
}
var AUDIOTYPE = { m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', mp3: 'audio/mpeg', wav: 'audio/wav', aif: 'audio/aiff', aiff: 'audio/aiff', caf: 'audio/x-caf', ogg: 'audio/ogg', flac: 'audio/flac', webm: 'audio/webm' };
document.addEventListener('change', function (e) {
  if (!e.target || e.target.id !== 'sg_file') return; var s = songById(SONG), fl = [].slice.call(e.target.files || []); e.target.value = ''; if (!s || !fl.length) return;
  /* over 50 MB (the storage limit): make a 320 kbps MP3 on this device first, then upload that */
  var sid = s.id, out = [];
  (function next() {
    var f = fl.shift(); if (!f) { delete SONGUPMSG[sid]; if (out.length) songUploadFiles(sid, out); else { delete SONGUP[sid]; render._keep = true; render(); } return; }
    if (f.size <= 52428800) { out.push(f); next(); return; }
    SONGUP[sid] = f.name; SONGUPMSG[sid] = 'Too big to upload as is. Making an MP3…'; render._keep = true; render();
    songShrink(f, function (pct) { SONGUPMSG[sid] = 'Making an MP3 (over 50 MB as ' + (String(f.name).split('.').pop() || 'is').toUpperCase() + ') · ' + pct + '%'; var m = document.getElementById('sgupmsg'); if (m) m.textContent = SONGUPMSG[sid]; })
      .then(function (mp3) { out.push(mp3); next(); })
      .catch(function (e) { toast(f.name + ': ' + (e && e.message || 'couldn’t make an MP3') + '. Export an MP3 from Ableton instead (File › Export Audio/Video › Encode MP3).'); next(); });
  })();
});
/* uploads files (picked or recorded) as takes on a song, one after another */
function songUploadFiles(sid, fl, done) {
  var bad = []; /* names of the files that didn't make it, for done() */
  (function next() {
    var f = fl.shift(); if (!f) { delete SONGUP[sid]; render._keep = true; render(); if (done) done(bad); return; }
    var ext = (String(f.name).split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5), type = /^audio\//.test(f.type) ? String(f.type).split(';')[0] : AUDIOTYPE[ext] || 'audio/mpeg', fid = 'f' + uid(), path = SH.cfg.sid + '/' + sid + '/' + fid + (ext ? '.' + ext : '');
    var shown = f.rec && f.label ? f.label : f.name; /* a recording goes by the name you gave it, not its file name */
    SONGUP[sid] = shown; render._keep = true; render();
    songStore('POST', 'object/songs/' + path, new Blob([f], { type: type }), type).then(function () {
      var cur = songById(sid); if (!cur) { bad.push(f.name); toast('That song was deleted, so ' + shown + ' wasn’t added.'); next(); return; } cur.files = (cur.files || []).concat([{ id: fid, name: String(f.name).slice(0, 120), label: (f.label || String(f.name).replace(/\.[a-z0-9]+$/i, '')).slice(0, 80), path: path, rec: f.rec ? 1 : undefined, secs: f.secs || undefined, over: f.over || undefined, mix: f.mix || undefined, size: f.size, type: type, at: new Date().toISOString(), by: SH.cfg.me }]); cur.by = SH.cfg.me; if (!f.quiet) songMark(cur, (f.over ? 'sang over a take: ' : f.rec ? 'recorded ' : 'added a take: ') + (f.label || String(f.name).replace(/\.[a-z0-9]+$/i, '')).slice(0, 40)); shTouch('songs', cur); toast('Added ' + shown + '.'); next();
    }).catch(function (err) { bad.push(f.name); toast('Couldn’t upload ' + shown + ': ' + err.message); next(); });
  })();
}
/* a take's file, and the voice kept with a mix for remixing */
function takePaths(f) { return f.mix && f.mix.v && f.mix.v.path ? [f.path, f.mix.v.path] : [f.path]; }
function takeById(id) { var s = songById(SONG); return s ? (s.files || []).filter(function (f) { return f.id === id; })[0] : null; }
function takeLink(f) { var c = SONGURL[f.path]; if (c && c.t > Date.now()) return Promise.resolve(c.u); return songStore('POST', 'object/sign/songs/' + f.path, { expiresIn: 3600 }).then(function (j) { var u = CLOUD.url + '/storage/v1' + (j.signedURL || j.signedUrl); SONGURL[f.path] = { u: u, t: Date.now() + 3300000 }; return u; }); }
ACT.takePlay = function (d, el) {
  var f = takeById(d.id); if (!f || el.disabled) return; el.disabled = true; el.textContent = 'Loading…'; audioMode('playback');
  takeBlob(f, function (pct) { var b = document.querySelector('[data-act=takePlay][data-id="' + f.id + '"]'); if (b) b.textContent = 'Loading… ' + pct + '%'; }).then(function () {
    render._keep = true; render(); var a = document.querySelector('.take audio[data-path="' + f.path + '"]'); if (a) a.play().catch(function () {});
  }).catch(function (e) { var b = document.querySelector('[data-act=takePlay][data-id="' + f.id + '"]'); if (b) { b.disabled = false; b.textContent = '▶ Play'; } toast(e.message); });
};
ACT.takeMenu = function (d) { var f = takeById(d.id); if (!f) return; sheet(sxHead(f.label || f.name) + '<p class="small muted" style="margin-top:0">' + esc(f.name) + ' · ' + fileSize(f.size) + '</p>' + textField('tk_label', 'Name', f.label || '', 'e.g. Chorus idea, demo 2') + '<div class="acts" style="flex-wrap:wrap"><button class="tp-btn tp-ghost" data-act="takeDel" data-id="' + esc(f.id) + '" data-label="Delete this take">Delete</button><button class="tp-btn tp-ghost" data-act="takeGet" data-id="' + esc(f.id) + '">Download</button>' + (songAudioOK() ? '<button class="tp-btn tp-ghost" data-act="takeSides" data-id="' + esc(f.id) + '">Sound in one ear? Fix it</button>' : '') + '<button class="tp-btn" data-act="takeSave" data-id="' + esc(f.id) + '">Save</button></div>'); };
ACT.takeSave = function (d) { var s = songById(SONG), f = takeById(d.id); if (!s || !f) return; var nl = val('tk_label').trim().slice(0, 80) || f.name; if (nl !== f.label) { f.label = nl; songMark(s, 'renamed a take to ' + nl); } shTouch('songs', s); closeSheet(); render._keep = true; render(); };
ACT.takeGet = function (d) { var f = takeById(d.id); if (!f) return; takeLink(f).then(function (u) { var a = document.createElement('a'); a.href = u + '&download=' + encodeURIComponent(f.name); a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); }).catch(function (e) { toast(e.message); }); };
ACT.takeDel = function (d, el) { armDelete(el, function () { var s = songById(SONG), f = takeById(d.id); if (!s || !f) return; songStore('DELETE', 'object/songs', { prefixes: takePaths(f) }).catch(function () {}).then(function () { s.files = (s.files || []).filter(function (x) { return x.id !== f.id; }); songMark(s, 'removed a take'); shTouch('songs', s); closeSheet(); render._keep = true; render(); toast('Deleted.'); }); }); };
ACT.songDel = function (d, el) { armDelete(el, function () { var s = songById(SONG); if (!s) return; var paths = [].concat.apply([], (s.files || []).map(takePaths)); (paths.length ? songStore('DELETE', 'object/songs', { prefixes: paths }).catch(function () {}) : Promise.resolve()).then(function () { s.del = true; s.files = []; shTouch('songs', s); SONG = null; render(); toast('Song deleted.'); }); }); };
/* the music note tab in Together */
var _together22 = PAGES.together;
PAGES.together = function () {
  var h = _together22.apply(this, arguments); if (!SH.on() || !SH.doc || !shLive('people').length) return h;
  var n = shLive('songs').length, tab = '<button role="tab" aria-label="Songs" title="Songs" aria-selected="' + (SHV === 'music') + '" class="mtab' + (SHV === 'music' ? ' on' : '') + '" data-act="shTab" data-a="music">' + TP.svg('music') + '</button>';
  h = h.replace(/(<div class="seg shtabs" role="tablist">[\s\S]*?)(<\/div>)/, function (m, a, b) { return (SHV === 'music' ? a.replace(/ class="on"/g, ' class=""').replace(/aria-selected="true"/g, 'aria-selected="false"') : a) + tab + b; });
  if (SHV !== 'music') return h;
  var at = h.indexOf('<div class="seg shtabs"'), end = h.indexOf('</div>', at) + 6;
  return h.slice(0, end) + songsPage();
};
var _shTab22 = ACT.shTab;
ACT.shTab = function (d) { if (SHV === 'music' && d.a !== 'music') songLyricsSave(); if (d.a !== 'music') SONG = null; return _shTab22.apply(this, arguments); };

/* ---------- song edits: the other person hears about them ----------
   Each edit records what changed. Edits to one song are bundled: one notification once you've paused
   for a minute and a half, and no more than one per song every 10 minutes. In the app, a song the other
   person changed shows a dot until you open it, and it's listed under the bell. */
function songMark(s, what) {
  s.last = { by: SH.cfg.me, what: what, at: new Date().toISOString() }; SONGSEEN(s);
  if (!SH.cloud || !SH.cloud() || !CLOUD.on() || !SH.cfg.sid) return;
  var q = SONGQ[s.id] = SONGQ[s.id] || { whats: [], sent: 0 }; q.title = s.title || 'a song'; if (q.whats.indexOf(what) < 0 && !(what === 'edited the lyrics' && q.whats.indexOf(what) >= 0)) q.whats.push(what);
  clearTimeout(q.timer); var wait = Math.max(90000, q.sent + 600000 - Date.now()); q.timer = setTimeout(function () { songFlush(s.id); }, wait);
}
var SONGQ = {};
function songFlush(id) {
  var q = SONGQ[id]; if (!q || !q.whats.length) return; clearTimeout(q.timer);
  var w = q.whats.slice(0, 3).join(', ') + (q.whats.length > 3 ? ' and more' : ''), me = shMe().name || 'Your partner'; q.whats = []; q.sent = Date.now();
  CLOUD.fn('push', { action: 'together', sid: SH.cfg.sid, what: me + ' worked on ' + q.title + ': ' + w, url: '#together/music/' + id }).catch(function () {});
}
document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') { try { songLyricsSave(); } catch (e) {} Object.keys(SONGQ).forEach(songFlush); } });
/* what you've seen */
function SONGSEEN(s) { if (!s) return; var m = S.profile.songSeen = S.profile.songSeen || {}; m[s.id] = new Date().toISOString(); }
function songNews(s) {
  var seen = (S.profile.songSeen || {})[s.id] || '', me = SH.cfg && SH.cfg.me, out = [];
  if (s.last && s.last.by && s.last.by !== me && (s.last.at || '') > seen) out.push({ by: s.last.by, what: s.last.what, at: s.last.at });
  notesOn('songs:' + s.id).forEach(function (n) { if (n.by !== me && (n.at || '') > seen) out.push({ by: n.by, what: 'left a note: “' + String(n.text).slice(0, 50) + '”', at: n.at }); });
  return out.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
}
function songsNew() { return typeof SH !== 'undefined' && SH.doc && SH.cfg && SH.cfg.me ? shLive('songs').filter(function (s) { return songNews(s).length; }) : []; }
var _songOpen23 = ACT.songOpen;
ACT.songOpen = function (d) { SONGSEEN(songById(d.id)); save(true); return _songOpen23.apply(this, arguments); };
ACT.songGo = function (d) { closeSheet(); SHV = 'music'; SONG = d.id; SONGSEEN(songById(d.id)); save(true); VIEW = 'together'; render(); window.scrollTo(0, 0); if (SH.on()) SH.pull(); };
/* dots on the music tab and on changed songs */
var _songsPage23 = songsPage;
songsPage = function () {
  if (SONG && songById(SONG)) { SONGSEEN(songById(SONG)); }
  var h = _songsPage23.apply(this, arguments); if (SONG) return h;
  songsNew().forEach(function (s) { var nw = songNews(s)[0]; h = h.replace('data-act="songOpen" data-id="' + s.id + '"><span class="tp-tile">', 'data-act="songOpen" data-id="' + s.id + '"><span class="tp-tile newdot" title="New from ' + esc(shPerson(nw.by).name) + '">'); h = h.replace(new RegExp('(data-id="' + s.id + '"[\\s\\S]*?<span class="tp-t"><b>[\\s\\S]*?</b><span>)'), '$1<em class="newtxt">' + esc(shPerson(nw.by).name) + ' ' + esc(nw.what) + '</em> · '); });
  return h;
};
var _together23 = PAGES.together;
PAGES.together = function () { var h = _together23.apply(this, arguments); return songsNew().length ? h.replace('class="mtab', 'class="mtab newdot') : h; };
var _badge23 = badgeItems;
badgeItems = function () {
  var out = _badge23(), seen = S.profile.badgeSeen || {};
  try { songsNew().forEach(function (s) { var n = songNews(s), k = 'song:' + s.id + ':' + n[0].at; if (seen[k]) return; out.push({ key: k, icon: 'music', title: shPerson(n[0].by).name + ' worked on ' + (s.title || 'a song'), sub: n.slice(0, 2).map(function (x) { return x.what; }).join(' · '), act: 'songGo', id: s.id }); }); } catch (e) {}
  return out;
};

/* a redraw (the 15-second Together refresh, tapping a status, a new take) must not cut off a take that's playing:
   the player you're listening to is carried over into the redrawn page as is */
var _render24 = render;
render = function () {
  var keep = {}; try { $all('#app audio[data-path]').forEach(function (a) { keep[a.getAttribute('data-path')] = a; }); } catch (e) {}
  var r = _render24.apply(this, arguments);
  try { $all('#app audio[data-path]').forEach(function (n) { var p = n.getAttribute('data-path'), o = keep[p]; if (o && o !== n) n.parentNode.replaceChild(o, n); delete keep[p]; }); } catch (e) {}
  /* a player that's no longer on screen is closed, so the browser's media control (the music note by the address bar) goes away */
  Object.keys(keep).forEach(function (p) { var a = keep[p]; try { a.pause(); a.removeAttribute('src'); a.load(); } catch (e) {} });
  return r;
};

/* ---------- recording: what the studio (further down) needs from the browser ----------
   Uses the phone's microphone through the browser (MediaRecorder). On iPhone it records AAC (.m4a);
   on Chrome it records Opus (.webm). Keep the app open while recording: iPhone stops web apps in the background. */
function recOK() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder); }
function recType() { var c = ['audio/mp4', 'audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']; for (var i = 0; i < c.length; i++) { try { if (MediaRecorder.isTypeSupported(c[i])) return c[i]; } catch (e) {} } return ''; }
function micOpen() { MICON = 1; audioMode('play-and-record'); return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }).catch(function (e) { micDone(); throw e; }); }
function micDone() { if (!MICON) return; MICON = 0; audioMode('playback'); }

/* ---------- Tally AI can change almost anything, with a tap to confirm ----------
   Three action types cover most of the app: "edit" (change fields on one thing), "remove" (delete one thing),
   and "add" (add an income or a Together calendar date; the other adds have their own types).
   Each action is checked here against a fixed list of what may change and how; anything else is dropped.
   The button spells out the change as before → after, and nothing is saved until it's tapped. */
var AI_EVERY = { weekly: 7, 'every week': 7, 'every 2 weeks': 14, biweekly: 14, 'every two weeks': 14, 'twice a month': 15, semimonthly: 15, monthly: 30, 'once a month': 30 };
function aiNorm(s) { return String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
function aiFind(list, name, key) {
  var n = aiNorm(name); if (!n) return null; key = key || 'name';
  var nm = function (x) { return aiNorm(x[key]); };
  return list.filter(function (x) { return nm(x) === n; })[0] || list.filter(function (x) { return nm(x).indexOf(n) >= 0 || (nm(x) && n.indexOf(nm(x)) >= 0); })[0] ||
    list.filter(function (x) { return n.split(' ').filter(function (w) { return w.length >= 4; }).some(function (w) { return nm(x).indexOf(w) >= 0; }); })[0] || null;
}
var AIF = {
  money: function (v) { var n = r2(num(v)); return isFinite(n) && n >= 0 ? n : undefined; },
  pct: function (v) { var n = num(v); return isFinite(n) && n >= 0 && n <= 100 ? r2(n) : undefined; },
  day: function (v) { var n = Math.round(num(v)); return n >= 1 && n <= 31 ? n : undefined; },
  date: function (v) { return /^\d{4}-\d\d-\d\d$/.test(String(v || '')) ? String(v) : v === '' ? '' : undefined; },
  text: function (v) { var t = String(v == null ? '' : v).trim(); return t ? t.slice(0, 80) : undefined; },
  note: function (v) { return String(v == null ? '' : v).trim().slice(0, 200); },
  hhmm: function (v) { var s = String(v == null ? '' : v).trim(); if (!s) return ''; var m = /^(\d{1,2}):(\d\d)$/.exec(s); return m && +m[1] < 24 && +m[2] < 60 ? ('0' + m[1]).slice(-2) + ':' + m[2] : undefined; },
  bool: function (v) { return v === true || v === 'true' || v === 'yes' ? true : v === false || v === 'false' || v === 'no' ? false : undefined; },
  cat: function (v) { var c = CATS.filter(function (x) { return aiNorm(x) === aiNorm(v); })[0]; return c || undefined; },
  every: function (v) { if (+v > 0) return [7, 14, 15, 30].indexOf(+v) >= 0 ? +v : undefined; return AI_EVERY[aiNorm(v)]; },
  payer: function (v) { var all = S.accounts.filter(function (a) { return !a.closed && (a.kind === 'spend' || a.kind === 'save'); }).map(function (a) { return a.name; }).concat(S.cards.filter(function (c) { return !c.off; }).map(function (c) { return c.name; })); var hit = aiFind(all.map(function (n) { return { name: n }; }), v); return hit ? hit.name : undefined; },
  wday: function (v) { var i = DOW.map(aiNorm).indexOf(aiNorm(v).slice(0, 3)); if (i < 0) i = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].indexOf(aiNorm(v)); return i >= 0 ? i : undefined; }
};
var AI_EVERY_TXT = { 7: 'every week', 14: 'every 2 weeks', 15: 'twice a month', 30: 'monthly' };
/* what: [how to find it, its label, { field: [stored as, kind, how to show] }] */
var AIT = {
  pay: { one: function () { return S.profile.pay = S.profile.pay || {}; }, label: function () { return 'pay'; }, f: { amount: ['amt', 'money'], every: ['every', 'every'], next: ['next', 'date'], autoSavePercent: ['auto', 'pct'] } },
  bill: { list: function () { return S.bills; }, f: { name: ['name', 'text'], amount: ['amount', 'money'], day: ['day', 'day'], paidFrom: ['account', 'payer'], paused: ['off', 'bool'], starts: ['start', 'date'], lastPayment: ['end', 'date'] } },
  income: { list: function () { return S.incomes = S.incomes || []; }, f: { name: ['name', 'text'], amount: ['amount', 'money'], day: ['day', 'day'], paused: ['off', 'bool'] } },
  goal: { list: function () { return S.goals; }, f: { name: ['name', 'text'], target: ['target', 'money'], targetDate: ['due', 'date'], monthly: ['monthly', 'money'], note: ['note', 'note'] } },
  card: { list: function () { return S.cards.filter(function (c) { return !c.off; }); }, f: { name: ['name', 'text'], limit: ['limit', 'money'], dueDay: ['dueDay', 'day'], statementClosesDay: ['stmtDay', 'day'], fixedMonthlyPayment: ['fixedPay', 'money'], minimumPayment: ['minPay', 'money'], aprPercent: ['apr', 'money'], earns: ['perk', 'note'] } },
  account: { list: function () { return S.accounts.filter(function (a) { return !a.closed; }); }, f: { name: ['name', 'text'], cushion: ['floor', 'money'] } },
  purchase: { list: function () { return S.txns || []; }, f: { category: ['cat', 'cat'], note: ['note', 'note'], amount: ['amt', 'money'], date: ['date', 'date'] } },
  setting: { one: function () { return S.profile; }, label: function () { return 'settings'; }, f: { forecastWeeklySpend: ['fc', 'money'], spendingLimitPerWeek: ['limit', 'money'], weekStartsOn: ['weekStart', 'wday'] } },
  todo: { tog: 'todo', key: 'text', f: { text: ['text', 'text'], done: ['done', 'bool'], due: ['due', 'date'] } },
  shopping: { tog: 'shop', f: { name: ['name', 'text'], got: ['got', 'bool'] } },
  plan: { tog: 'plans', key: 'title', f: { title: ['title', 'text'], date: ['date', 'date'], time: ['time', 'hhmm'], note: ['note', 'note'] } },
  song: { tog: 'songs', key: 'title', f: { title: ['title', 'text'] } }
};
function aiTogOK() { return typeof SH !== 'undefined' && SH.on() && SH.doc; }
function aiTarget(a) {
  var T = AIT[a.what]; if (!T) return null;
  if (T.one) return { T: T, x: T.one(), name: T.label() };
  if (T.tog) { if (!aiTogOK()) return { err: 'Set up Together first.' }; var l = shLive(T.tog), x = aiFind(l, a.name, T.key || 'name'); return x ? { T: T, x: x, name: x[T.key || 'name'] } : { err: 'Couldn’t find “' + (a.name || '') + '”.' }; }
  if (a.what === 'purchase') {
    var m = a.match || {}, amt = num(m.amount), cand = (S.txns || []).filter(function (t) { return !t.backOf && (!m.date || Math.abs(daysBetween(m.date, t.date)) <= 1) && (!(amt > 0) || Math.abs(+t.amt - amt) < 0.01) && (!m.place || aiNorm(spMerchant(t)).indexOf(aiNorm(m.place)) >= 0 || aiNorm(m.place).indexOf(aiNorm(spMerchant(t))) >= 0); });
    if (cand.length !== 1) return { err: cand.length ? 'More than one purchase matches. Tap it in Spending to change it.' : 'Couldn’t find that purchase.' };
    return { T: T, x: cand[0], name: spMerchant(cand[0]) + ' ' + money(+cand[0].amt, 1) + ' on ' + shortDate(cand[0].date) };
  }
  var x2 = aiFind(T.list(), a.name); return x2 ? { T: T, x: x2, name: x2.name } : { err: 'Couldn’t find “' + (a.name || '') + '”.' };
}
var AI_NAMES = { autoSavePercent: 'auto-save', paidFrom: 'paid from', dueDay: 'due day', statementClosesDay: 'statement closes', fixedMonthlyPayment: 'fixed payment', forecastWeeklySpend: 'forecast spending per week', spendingLimitPerWeek: 'spending limit per week', weekStartsOn: 'week starts', targetDate: 'target date', lastPayment: 'last payment', every: 'paid' };
function aiShow(kind, v) { if (v === '' || v == null) return 'none'; if (kind === 'money') return money(+v, +v % 1 ? 1 : 0); if (kind === 'pct') return v + '%'; if (kind === 'bool') return v ? 'yes' : 'no'; if (kind === 'date') return shortDate(v); if (kind === 'every') return AI_EVERY_TXT[v] || v; if (kind === 'wday') return DOW[v]; if (kind === 'day') return ordinal(+v); return String(v); }
function aiCur(a, t, field, spec) {
  var x = t.x; if (a.what === 'pay' && field === 'autoSavePercent') return x.auto ? +x.auto.pct : 0;
  if (a.what === 'setting') return field === 'forecastWeeklySpend' ? +((x.fc || {}).week) || '' : field === 'spendingLimitPerWeek' ? +((x.limit || {}).week) || '' : +x.weekStart || 0;
  return x[spec[0]];
}
/* returns { label, apply } for a valid change, or { err } */
function aiPlan(a) {
  if (!a || !Object.prototype.hasOwnProperty.call(AIT, a.what)) return { err: 'Not something Tally can change.' };
  var t = aiTarget(a); if (!t || t.err) return t || { err: 'Couldn’t find it.' };
  if (a.type === 'remove') {
    if (t.T.one) return { err: 'That can’t be removed.' };
    if (a.what === 'purchase' && t.x.ext) return { err: 'Purchases from your bank can’t be deleted. Change the category, or mark it as not spending in Spending.' };
    return { label: 'Remove ' + a.what + ': ' + t.name, apply: function () {
      if (t.T.tog) { t.x.del = true; shTouch(t.T.tog, t.x); return; }
      if (a.what === 'card' || a.what === 'account') { if (a.what === 'card') t.x.off = true; else t.x.closed = true; return; }
      var L = a.what === 'bill' ? 'bills' : a.what === 'income' ? 'incomes' : a.what === 'goal' ? 'goals' : 'txns'; S[L] = S[L].filter(function (y) { return y !== t.x; });
    } };
  }
  var set = a.set || {}, ch = [], parts = [];
  Object.keys(set).forEach(function (k) {
    var spec = Object.prototype.hasOwnProperty.call(t.T.f, k) ? t.T.f[k] : null; if (!spec || !Object.prototype.hasOwnProperty.call(AIF, spec[1])) return; var v = AIF[spec[1]](set[k]); if (v === undefined) return;
    if (a.what === 'purchase' && t.x.ext && (k === 'amount' || k === 'date')) return; /* the bank's numbers stay */
    var cur = aiCur(a, t, k, spec); if (String(cur == null ? '' : cur) === String(v)) return;
    ch.push({ k: k, spec: spec, v: v }); parts.push((a.what === 'pay' && k === 'amount' ? '' : (AI_NAMES[k] || k.replace(/([A-Z])/g, ' $1').toLowerCase()) + ' ') + aiShow(spec[1], cur) + ' → ' + aiShow(spec[1], v) + (a.what === 'pay' && k === 'amount' ? ' per paycheck' : ''));
  });
  if (!ch.length) return { err: 'Nothing to change: it’s already set that way.' };
  return { label: 'Change ' + (a.what === 'setting' ? 'settings' : a.what === 'pay' ? 'pay' : a.what + ' “' + t.name + '”') + ': ' + parts.join('; '), apply: function () {
    ch.forEach(function (c) {
      var x = t.x;
      if (a.what === 'pay' && c.k === 'autoSavePercent') { if (!c.v) x.auto = null; else { var to = x.auto && x.auto.to || ((S.accounts.filter(function (z) { return !z.closed && z.kind === 'save'; })[0]) || {}).id; if (to) x.auto = { pct: c.v, to: to }; } return; }
      if (a.what === 'setting') { if (c.k === 'forecastWeeklySpend') S.profile.fc = { week: c.v || '' }; else if (c.k === 'spendingLimitPerWeek') S.profile.limit = Object.assign({}, S.profile.limit || {}, { week: c.v || '' }); else S.profile.weekStart = c.v; return; }
      x[c.spec[0]] = c.v; if (a.what === 'bill' && (c.k === 'starts' || c.k === 'lastPayment') && !c.v) delete x[c.spec[0]];
    });
    if (t.T.tog) shTouch(t.T.tog, t.x);
  } };
}
function aiAddPlan(a) {
  if (a.type === 'add_income') { var amt = AIF.money(a.amount), day = AIF.day(a.day); if (!a.name || !amt || !day) return { err: 'Needs a name, amount and day.' }; return { label: 'Add income: ' + a.name + ' ' + money(amt) + ' on the ' + ordinal(day) + (a.freq === 'yearly' ? ', yearly' : ''), apply: function () { S.incomes = S.incomes || []; S.incomes.push({ id: 'i' + uid(), name: String(a.name).slice(0, 60), amount: amt, freq: a.freq === 'yearly' ? 'y' : 'm', day: day, month: a.freq === 'yearly' ? +a.month || '' : '', to: '', off: false }); } }; }
  if (a.type === 'add_plan') { if (!aiTogOK()) return { err: 'Set up Together first.' }; var d = AIF.date(a.date), tm = AIF.hhmm(a.time); if (!a.title || !d) return { err: 'Needs a title and a date.' }; if (tm === undefined) return { err: 'Time needs to look like 18:30.' }; a.time = tm; var rep = { weekly: 'w', 'every 2 weeks': '2w', monthly: 'm', yearly: 'y' }[aiNorm(a.repeat)] || ''; return { label: 'Add to the calendar: ' + a.title + ', ' + dowDate(d) + (a.time ? ' at ' + a.time : '') + (rep ? ', repeats ' + aiNorm(a.repeat) : ''), apply: function () { shTouch('plans', { id: 'p' + uid(), by: SH.cfg.me, addedAt: new Date().toISOString(), title: String(a.title).slice(0, 80), date: d, time: String(a.time || '').slice(0, 10), who: '', rep: rep, note: String(a.note || '').slice(0, 200), remind: a.notify === true || /^(yes|true|on)$/i.test(String(a.notify || '')) }); } }; }
  return null;
}
function aiAny(a) { return a.type === 'edit' || a.type === 'remove' ? aiPlan(a) : aiAddPlan(a); }

/* ---------- the studio: record a take, sing over one, or remix one, on the whole screen ----------
   One screen for all three. The track's waveform sits on top with your voice under it, the song's lyrics beside
   them, a count-in, and every try is kept until you leave. The mix is made on the phone (Web Audio), saved as an
   MP3 (lamejs, vendor/lamejs) and uploaded like any take. A saved mix also keeps your voice as its own file
   (f.mix.v, not listed as a take), so Remix can change the balance or the line-up later.
   Timing: phones add a delay between playing and recording. Each try remembers how far into its recording the
   track's first moment is (lead, an estimate). "Line up" adds a shift in ms on top: plus moves the voice later,
   minus earlier. The shift is remembered on this phone, because it depends on the headphones.
   A try is unpacked into memory to draw and play it (about 23 MB a minute). A plain take over 10 minutes, or one the
   phone can't unpack, is never thrown away: it stays as recorded, plays in a plain player, and saves as it is. */
var STU = null, STU_Z = 4, STU_MAX = 30 * 60, STU_BIG = 10 * 60;
var LAME = null;
function lameLoad() { if (window.lamejs && window.lamejs.Mp3Encoder) return Promise.resolve(window.lamejs); if (LAME) return LAME; LAME = new Promise(function (res, rej) { var sc = document.createElement('script'); sc.src = 'vendor/lamejs/lame.min.js'; sc.onload = function () { window.lamejs && window.lamejs.Mp3Encoder ? res(window.lamejs) : rej(new Error('MP3 encoder didn’t load')); }; sc.onerror = function () { LAME = null; rej(new Error('MP3 encoder didn’t load')); }; document.head.appendChild(sc); }); return LAME; }
function stuOK() { return !!((window.AudioContext || window.webkitAudioContext) && window.OfflineAudioContext); }
function stuLS(k, v) { try { if (v === undefined) return localStorage.getItem('tally.stu.' + k); localStorage.setItem('tally.stu.' + k, String(v)); } catch (e) {} return null; }
function stuNum(k, def, lo, hi) { var v = stuLS(k); v = v == null || v === '' || isNaN(+v) ? def : +v; return Math.max(lo, Math.min(hi, v)); }
/* the shift remembered on this phone. The old slider's labels were backwards: what it stored as "later" moved the
   voice earlier. A number saved by it is carried over with its sign flipped, so the sound stays as it was set. */
function stuShift0() { var s = stuLS('shift'); if (s != null && s !== '' && !isNaN(+s)) return +s; var old = 0; try { old = +localStorage.getItem('tally.ovrNudge') || 0; } catch (e) {} return old ? -old : 0; }
function stuTime(s, tenths) { s = Math.max(0, s || 0); var m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + (tenths ? r.toFixed(1) : Math.floor(r)); }
function stuLap() { return document.documentElement.classList.contains('pillside'); }
function stuShiftTxt(n) { return n === 0 ? 'As recorded' : Math.abs(n) + ' ms ' + (n < 0 ? 'earlier' : 'later'); }

ACT.recOpen = function () {
  var s = songById(SONG); if (!s) return;
  if (!recOK() || !(window.AudioContext || window.webkitAudioContext)) { toast('This browser can’t record. Record in Voice Memos and use + Add audio.'); return; }
  stuOpen(s, null, null);
};
ACT.takeOver = function (d) {
  var s = songById(SONG), f = takeById(d.id); if (!s || !f) return;
  if (!recOK() || !stuOK()) { toast('This browser can’t record over a take.'); return; }
  closeSheet(); stuOpen(s, f, null);
};
ACT.takeRemix = function (d) {
  var s = songById(SONG), f = takeById(d.id), bed = f && f.over ? takeById(f.over) : null; if (!s || !f) return;
  if (!f.mix || !f.mix.v || !bed) { toast('The track this was sung over is gone, so it can’t be remixed.'); return; }
  if (!stuOK()) { toast('This browser can’t remix a take.'); return; }
  closeSheet(); stuOpen(s, bed, f);
};

function stuOpen(s, f, of) {
  if (STU) stuClose();
  try { songLyricsSave(); } catch (e) {}
  var C = window.AudioContext || window.webkitAudioContext, ta = document.getElementById('sg_lyrics'), mx = (of && of.mix) || null;
  var o = STU = { sid: s.id, title: s.title || 'Untitled', f: f || null, of: of || null, ctx: new C(), st: f ? 'loading' : 'ready', tries: [], pick: -1, voice: null, bed: null, bedPk: null,
    ear: stuNum('ear', 85, 0, 150) / 100, gT: mx && mx.gT >= 0 ? Math.min(1.5, +mx.gT) : 0.85, gV: mx && mx.gV >= 0 ? Math.min(2, +mx.gV) : 1, shift: stuShift0(),
    count: stuNum(f ? 'count' : 'count0', f ? 3 : 0, 0, 3) ? 3 : 0, pos: 0, saved: 0, name: '', solo: false, line: false, z0: 0, zn: [1, 1], lyOff: 0, lyHand: 0, busy: false };
  try { o.earG = o.ctx.createGain(); o.earG.gain.value = o.ear; o.earG.connect(o.ctx.destination); } catch (e) {}
  var txt = ta ? ta.value : s.lyrics || '', el = o.el = document.createElement('div');
  el.className = 'stu' + (f ? ' bed' : '') + (txt.trim() ? '' : ' nolyr'); el.id = 'studio'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', of ? 'Remix a take' : f ? 'Sing over a take' : 'Record a take');
  el.innerHTML = '<div class="stu-top"><button class="ibtn" data-x="close" aria-label="Close">' + TP.svg('close', 2.2) + '</button><div class="stu-ttl" id="stu_ttl"></div>' +
    '<div class="stu-sz"><button class="ibtn" data-x="dn" aria-label="Smaller lyrics">A−</button><button class="ibtn" data-x="up" aria-label="Bigger lyrics">A+</button></div>' +
    '<button class="tp-btn tp-ghost tp-sm stu-lbtn" data-x="line" id="stu_line" hidden>Line up</button></div>' +
    '<div class="stu-waves" id="stu_waves"><div class="stu-wv"><div class="stu-lbl" aria-hidden="true">' + (f ? '<span>Track</span>' : '') + '<span class="v">Voice</span></div><div class="stu-lanes" id="stu_lanes">' + (f ? '<div class="stu-lane"><canvas id="stu_ct" aria-hidden="true"></canvas></div>' : '') + '<div class="stu-lane v"><canvas id="stu_cv" aria-hidden="true"></canvas><em id="stu_vmsg"></em></div><i class="stu-head" id="stu_head"></i></div></div>' +
    '<div class="stu-ruler" id="stu_ruler" aria-hidden="true"><span></span><span></span><span></span></div></div>' +
    '<div class="stu-lyr"><div class="stu-lh"><b>Lyrics</b><span class="sp"></span><button class="ibtn" data-x="dn" aria-label="Smaller lyrics">A−</button><button class="ibtn" data-x="up" aria-label="Bigger lyrics">A+</button></div>' +
    '<div class="stu-lt" id="stu_lt" tabindex="0">' + (txt.trim() ? esc(txt.replace(/\s+$/, '')) : '<span class="muted">No lyrics yet. Write them on the song’s page and they show here while you sing.</span>') + '</div></div>' +
    '<div class="stu-panel" id="stu_panel"></div><div class="stu-bar" id="stu_bar"></div>';
  document.body.appendChild(el); holdPage(true);
  o.lt = el.querySelector('#stu_lt'); o.lanes = el.querySelector('#stu_lanes');
  el.addEventListener('click', stuClick); el.addEventListener('input', stuInput);
  el.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target && e.target.id === 'stu_name') e.target.blur(); });
  /* iPhone can leave the screen pushed up after the keyboard closes; the page behind is pinned, so the top is always right */
  el.addEventListener('focusout', function (e) { if (e.target && e.target.id === 'stu_name') setTimeout(function () { if (STU === o) { try { window.scrollTo(0, 0); } catch (x) {} } }, 150); });
  ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach(function (n) { o.lanes.addEventListener(n, stuPtr); });
  var hand = function (e) { o.lyHand = e.type === 'touchstart' ? Infinity : Date.now() + 1500; };
  ['touchstart', 'touchend', 'touchcancel', 'wheel'].forEach(function (n) { o.lt.addEventListener(n, hand, { passive: true }); });
  o.onKey = function (e) { if (e.key === 'Escape' && !document.getElementById('sheet')) stuAskClose(); };
  o.onSize = function () { clearTimeout(o.szT); o.szT = setTimeout(function () { if (STU === o) { stuLyrSize(); stuDraw(); } }, 120); };
  o.onHide = function () {
    if (STU !== o) return;
    if (document.visibilityState !== 'hidden') { stuWake(o); return; }
    if (o.st === 'rec') { o.bg = true; stuStop(); } else if (o.st === 'count' || o.st === 'ask') stuCancel(); else stuStopPlay();
  };
  document.addEventListener('keydown', o.onKey); addEventListener('resize', o.onSize); document.addEventListener('visibilitychange', o.onHide);
  stuWake(o); stuLyrSize(); stuPaint(); try { el.querySelector('[data-x=close]').focus({ preventScroll: true }); } catch (e) {}
  if (!f) return;
  var prog = function (p) { var m = document.getElementById('stu_load'), b = document.getElementById('stu_prog'); if (m) m.textContent = 'Loading the track… ' + p + '%'; if (b) b.style.width = p + '%'; };
  var dec = function (ab) { return new Promise(function (res, rej) { o.ctx.decodeAudioData(ab, res, function () { rej(new Error('This file type can’t be played here.')); }); }); };
  var jobs = [takeBlob(f, prog).then(function (b) { return b.arrayBuffer(); }).then(dec)];
  if (of) jobs.push(takeBlob({ path: mx.v.path, size: mx.v.size, type: mx.v.type }));
  Promise.all(jobs).then(function (r) {
    if (STU !== o) return; o.bed = r[0]; o.bedPk = stuPeaks(r[0], 800);
    if (!of) { o.st = 'ready'; stuPaint(); return; }
    o.tries.push({ blob: r[1], type: stuType(mx.v.type || r[1].type), lead: +mx.lead || 0, shift: Math.round(+mx.shift || 0), secs: 0, pk: null, saved: true });
    o.name = (String(of.label || of.name || 'Mix').replace(/ \(remix(?: \d+)?\)$/, '') + ' (remix)').slice(0, 80); o.st = 'prep'; stuPaint(); stuPick(0);
  }).catch(function (e) { if (STU !== o) return; o.st = 'err'; o.err = (e && e.message) || 'This file type can’t be played here.'; stuPaint(); });
}
function stuWake(o) { try { if (navigator.wakeLock && !(o.lock && !o.lock.released)) navigator.wakeLock.request('screen').then(function (l) { if (STU === o) o.lock = l; else l.release(); }).catch(function () {}); } catch (e) {} }
function stuLyrSize(set) {
  var o = STU; if (!o) return; var lap = stuLap(), k = lap ? 'lyrL' : 'lyr';
  if (set != null) stuLS(k, Math.max(14, Math.min(64, stuNum(k, lap ? 34 : 22, 14, 64) + set)));
  o.lt.style.fontSize = stuNum(k, lap ? 34 : 22, 14, 64) + 'px';
}

/* ---- what's on screen ---- */
function stuPaint() {
  var o = STU; if (!o) return; var el = o.el, mixing = o.st === 'mix', t = o.tries[o.pick];
  el.setAttribute('data-st', mixing && o.line ? 'line' : o.st);
  var key = mixing ? 'name' : 'title', ttl = document.getElementById('stu_ttl');
  if (o.ttlKey !== key) {
    o.ttlKey = key;
    ttl.innerHTML = mixing ? '<input class="tp-input" id="stu_name" value="' + esc(o.name) + '" aria-label="Name of this take" placeholder="Name this take" maxlength="80" autocomplete="off" autocapitalize="sentences" enterkeyhint="done">'
      : '<b>' + esc(o.title) + '</b><span>' + esc(o.of ? 'Remixing ' + (o.of.label || o.of.name) : o.f ? 'Singing over ' + (o.f.label || o.f.name) : 'New take') + '</span>';
  }
  var lb = document.getElementById('stu_line'); lb.hidden = !(mixing && o.f && o.voice); lb.textContent = o.line ? 'Done' : 'Line up'; lb.setAttribute('aria-pressed', o.line ? 'true' : 'false');
  document.getElementById('stu_panel').innerHTML = stuPanel();
  // the chips scroll sideways when there are more than fit: keep the chosen one on screen
  var on = o.el.querySelector('.stu-tries .chip.on'); if (on) { var tr = on.parentNode, ra = on.getBoundingClientRect(), rb = tr.getBoundingClientRect(); if (ra.right > rb.right) tr.scrollLeft += ra.right - rb.right + 8; else if (ra.left < rb.left) tr.scrollLeft -= rb.left - ra.left + 8; }
  var vm = document.getElementById('stu_vmsg'); vm.textContent = o.st === 'ready' || o.st === 'ask' || o.st === 'count' ? (o.tries.length ? '' : 'Your voice draws here as you sing') : mixing && t && t.raw ? (o.f || !(t.live && t.live.length) ? 'No picture for this one' : '') : mixing && !o.voice ? 'Getting ' + (t && t.saved ? 'the saved voice' : 'try ' + (o.pick + 1)) + ' ready…' : '';
  stuBarPaint(); stuDraw();
}
function stuEars(o) { return '<div class="stu-f"><label class="tp-label" for="stu_ear">Track in your ears</label><input type="range" id="stu_ear" class="ovrr" min="0" max="150" value="' + Math.round(o.ear * 100) + '"></div>'; }
function stuPanel() {
  var o = STU, st = o.st, bed = !!o.f, t = o.tries[o.pick];
  if (st === 'loading') return '<div class="stu-msg"><div class="small muted" id="stu_load">Loading the track…</div><div class="recmeter"><i id="stu_prog"></i></div></div>';
  if (st === 'err') return '<div class="stu-msg"><div class="tp-err">' + esc(o.err) + '</div></div>';
  if (st === 'ask') return '<div class="stu-msg"><div class="small muted">Allow the microphone when your phone asks.</div></div>';
  if (st === 'prep') return '<div class="stu-msg"><div class="small muted">Getting your take ready…</div></div>';
  if (st === 'saving') return '<div class="stu-msg"><div class="small muted" id="stu_msg">' + esc(o.msg || 'Saving…') + '</div><div class="recmeter"><i id="stu_prog" style="width:' + (o.pct || 0) + '%"></i></div></div>';
  if (st === 'count') return '<div class="stu-msg"><div class="stu-big" id="stu_n" aria-live="assertive">' + o.count + '</div><div class="small muted">Get ready</div></div>';
  if (st === 'rec') return '<div class="stu-now"><div class="stu-clock"><b class="recclock" id="stu_clock">0:00</b>' + (bed ? '<span class="small muted">of ' + stuTime(o.bed.duration) + '</span>' : '') + '</div>' +
    '<div class="stu-lv"><div class="recmeter"><i id="stu_lv"></i></div><span class="small" id="stu_lvt" aria-live="polite">Listening…</span></div></div>' + (bed ? stuEars(o) : '');
  if (st === 'ready') return '<div class="stu-2up setup' + (bed ? '' : ' one') + '"><div class="stu-f"><span class="tp-label" id="stu_cl">Count me in</span><div class="seg" role="group" aria-labelledby="stu_cl">' +
      [[0, 'Off'], [3, '3, 2, 1']].map(function (c) { return '<button type="button" data-x="count" data-v="' + c[0] + '" class="' + (o.count === c[0] ? 'on' : '') + '" aria-pressed="' + (o.count === c[0]) + '">' + c[1] + '</button>'; }).join('') + '</div></div>' +
    (bed ? stuEars(o) : '') + '</div><p class="small muted stu-hint">' + (bed ? 'Wear headphones, so the track isn’t recorded twice. Wired ones line up best.' : 'Keep Tally open while you record. Locking the phone or switching apps stops it.') + '</p>';
  /* mix */
  if (o.line) return '<p class="small stu-hint">Drag your voice left or right until it sits under the track. The part on screen plays in a loop.</p>' +
    '<div class="stu-shift" id="stu_sh" aria-live="polite">' + stuShiftTxt(stuShiftOf(o, t)) + '</div>' +
    '<div class="stu-4"><button class="tp-btn tp-ghost tp-sm" data-x="sh" data-v="-10">10 ms earlier</button><button class="tp-btn tp-ghost tp-sm" data-x="sh" data-v="10">10 ms later</button>' +
    '<button class="tp-btn tp-ghost tp-sm" data-x="zw" data-v="-1">Earlier part</button><button class="tp-btn tp-ghost tp-sm" data-x="zw" data-v="1">Later part</button></div>' +
    '<p class="small muted stu-hint two">' + (t && t.saved ? 'This changes this take only.' : 'Tally remembers this on this phone for next time.') + '</p>';
  var h = '<div class="stu-f tries"><span class="tp-label" id="stu_tl">' + (o.tries.length > 1 ? 'Tries. Tap one to hear it' : 'Your try') + '</span><div class="stu-tries" role="group" aria-labelledby="stu_tl">' + o.tries.map(function (x, i) {
    return '<button class="chip' + (i === o.pick ? ' on' : '') + '" data-x="try" data-i="' + i + '" aria-pressed="' + (i === o.pick) + '">' + (x.saved ? 'Saved voice' : 'Try ' + (i + 1 - (o.of ? 1 : 0))) + (x.secs ? ' · ' + stuTime(x.secs) : '') + (x.kept ? ' · saved' : '') + '</button>'; }).join('') + '</div></div>';
  if (t && t.raw) return h + (t.url ? '<audio class="stu-au" controls playsinline preload="metadata" src="' + esc(t.url) + '"></audio>' : '') +
    '<p class="small muted stu-hint">' + (bed ? 'Tally couldn’t open this try to mix it. Save adds your voice as its own take.' : t.secs > STU_BIG ? 'This one is over 10 minutes, so it plays in a simple player. Save keeps it as recorded. If it then plays in one ear, open the take’s menu and tap Sound in one ear? Fix it.' : 'Tally couldn’t open this one, so it plays in a simple player. Save keeps it as recorded.') + '</p>';
  if (bed) h += '<div class="stu-2up vols"><div class="stu-f"><label class="tp-label" for="stu_gt">Track volume</label><input type="range" id="stu_gt" class="ovrr" min="0" max="150" value="' + Math.round(o.gT * 100) + '"></div>' +
    '<div class="stu-f"><label class="tp-label" for="stu_gv">Voice volume</label><input type="range" id="stu_gv" class="ovrr" min="0" max="200" value="' + Math.round(o.gV * 100) + '"></div></div>' +
    '<label class="stu-ck"><input type="checkbox" id="stu_solo"' + (o.solo ? ' checked' : '') + '><span>Also add my voice as its own take</span></label>';
  else h += '<p class="small muted stu-hint">' + (o.tries.length > 1 ? 'Save keeps the try you picked.' : 'Record again for another try. This one stays until you leave.') + '</p>';
  return h;
}
function stuBarPaint() {
  var o = STU; if (!o) return; var st = o.st, bar = document.getElementById('stu_bar'), t = o.tries[o.pick], off = o.busy ? ' disabled' : '';
  var side = function (x, label, solid, dis) { return '<button class="tp-btn' + (solid ? '' : ' tp-ghost') + ' stu-side" data-x="' + x + '"' + (dis || '') + '>' + label + '</button>'; }, L = '<span></span>', R = '<span></span>', big = '';
  if (st === 'ready') { if (o.f) L = side('play', o.play ? 'Pause' : 'Play'); big = '<button class="recbtn" data-x="rec" aria-label="' + (o.f ? 'Start: the track plays and you record' : 'Start recording') + '"><i></i></button>'; }
  else if (st === 'ask' || st === 'count') big = '<button class="recbtn on" data-x="stop" aria-label="Cancel"><i></i></button>';
  else if (st === 'rec') { L = side('again', 'Start over'); big = '<button class="recbtn on" data-x="stop" aria-label="Stop recording"><i></i></button>'; }
  else if (st === 'mix' && o.line) { L = side('play', o.play ? 'Stop' : 'Play'); R = side('line', 'Done', true); }
  else if (st === 'mix') { if (!(t && t.raw)) L = side('play', o.play ? 'Pause' : 'Play', false, o.voice ? off : ' disabled'); big = '<button class="recbtn" data-x="rec" aria-label="Record another try"' + off + '><i></i></button>'; R = side('save', t && t.kept ? 'Done' : 'Save', true, o.voice || (t && t.raw) ? off : ' disabled'); }
  bar.innerHTML = L + (big || '<span class="recbtn ghost" aria-hidden="true"></span>') + R;
}

/* ---- the wave lanes ---- */
function stuPeaks(buf, n) {
  var a = buf.getChannelData(0), b = buf.numberOfChannels > 1 ? buf.getChannelData(1) : null, len = a.length, per = len / n, step = Math.max(1, Math.floor(per / 64)), out = new Float32Array(n), mx = 0;
  for (var i = 0; i < n; i++) { var m = 0; for (var j = Math.floor(i * per), e = Math.min(len, Math.floor((i + 1) * per)); j < e; j += step) { var v = a[j] < 0 ? -a[j] : a[j]; if (b) { var w = b[j] < 0 ? -b[j] : b[j]; if (w > v) v = w; } if (v > m) m = v; } out[i] = m; if (m > mx) mx = m; }
  out.max = mx; return out;
}
function stuPk(pk, f0, f1) { if (!pk || f1 <= 0 || f0 >= 1) return -1; var n = pk.length, a = Math.max(0, Math.floor(f0 * n)), b = Math.min(n - 1, Math.max(a, Math.ceil(f1 * n) - 1)), m = 0; for (var i = a; i <= b; i++) if (pk[i] > m) m = pk[i]; return m; }
function stuDur(o) { var t = o.tries[o.pick]; return o.bed ? o.bed.duration : o.voice ? o.voice.duration : t && t.raw && o.st === 'mix' ? t.secs || 0 : 0; }
function stuEl(o) { var p = o.pass; return !p ? 0 : o.f ? o.ctx.currentTime - p.tGo : p.w0 ? (Date.now() - p.w0) / 1000 : 0; }
/* the stretch of time the lanes show: [start, length] in seconds */
function stuView(o) {
  if (o.line && o.st === 'mix') return [o.z0, STU_Z];
  if (!o.f && (o.st === 'rec' || o.st === 'count' || o.st === 'ask' || (o.st === 'ready' && !o.voice))) { var e = o.st === 'rec' ? stuEl(o) : 0; return [Math.max(0, e - 20), 20]; }
  return [0, stuDur(o) || 20];
}
function stuCv(id) {
  var c = document.getElementById(id); if (!c) return null; var r = c.getBoundingClientRect(); if (!r.width || !r.height) return null;
  var d = Math.min(3, window.devicePixelRatio || 1), w = Math.round(r.width * d), h = Math.round(r.height * d); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  var g = c.getContext('2d'); g.clearRect(0, 0, w, h); g.globalAlpha = 1; return { g: g, w: w, h: h, d: d };
}
/* thin bars across the lane. at(t0, t1) gives 0..1 for that stretch (under 0: nothing there); bars before lit are full strength */
function stuBars(o, id, at, color, lit) {
  var c = stuCv(id); if (!c) return; var g = c.g, d = c.d, bw = 3 * d, gap = 2 * d, n = Math.max(1, Math.floor((c.w + gap) / (bw + gap))), v = stuView(o); g.fillStyle = color;
  for (var i = 0; i < n; i++) {
    var t0 = v[0] + i / n * v[1], t1 = v[0] + (i + 1) / n * v[1], val = at(t0, t1); if (val < 0) continue;
    var h = Math.max(2 * d, Math.min(1, val) * (c.h - 2 * d)), x = i * (bw + gap), y = (c.h - h) / 2; g.globalAlpha = t1 <= lit ? 1 : 0.5;
    if (g.roundRect) { g.beginPath(); g.roundRect(x, y, bw, h, bw / 2); g.fill(); } else g.fillRect(x, y, bw, h);
  }
}
/* the real waveform, one column per screen pixel, for lining up. off: how far into buf the view's time 0 is */
function stuWave(o, id, buf, off, color, norm) {
  var c = stuCv(id); if (!c || !buf) return; var g = c.g, v = stuView(o), sr = buf.sampleRate, ch = buf.getChannelData(0), n = ch.length, per = v[1] * sr / c.w, step = Math.max(1, Math.floor(per / 24)), base = (v[0] + off) * sr;
  g.fillStyle = color; g.beginPath();
  for (var x = 0; x < c.w; x++) {
    var s0 = Math.floor(base + x * per), s1 = Math.min(n, Math.floor(base + (x + 1) * per)), m = 0; for (var j = Math.max(0, s0); j < s1; j += step) { var a = ch[j] < 0 ? -ch[j] : ch[j]; if (a > m) m = a; }
    var h = Math.max(c.d, Math.min(1, m / norm) * (c.h - 2 * c.d)); g.rect(x, (c.h - h) / 2, 1, h);
  }
  g.fill();
}
function stuColors(o) { var cs = getComputedStyle(o.el); return [(cs.getPropertyValue('--tp-ink') || '').trim() || '#fff', (cs.getPropertyValue('--hi') || '').trim() || '#7FE8CF']; }
function stuDraw() {
  var o = STU; if (!o) return; var col = stuColors(o), D = stuDur(o), t = o.tries[o.pick], lining = o.line && o.st === 'mix', live = o.st === 'rec' && o.pass;
  if (o.bed) { if (lining) stuWave(o, 'stu_ct', o.bed, 0, col[0], o.zn[0]); else stuBars(o, 'stu_ct', function (a, b) { return stuPk(o.bedPk, a / D, b / D) / (o.bedPk.max || 1); }, col[0], live || o.play || o.pos > 0 ? o.pos : 1e9); }
  stuDrawVoice();
  var v = stuView(o), rl = document.getElementById('stu_ruler').children, tn = lining; rl[0].textContent = stuTime(v[0], tn); rl[1].textContent = stuTime(v[0] + v[1] / 2, tn); rl[2].textContent = stuTime(v[0] + v[1], tn);
  stuHead();
}
function stuDrawVoice() {
  var o = STU; if (!o) return; var col = stuColors(o), t = o.tries[o.pick], p = o.pass;
  if (o.st === 'rec' && p) { stuBars(o, 'stu_cv', function (a, b) { var i0 = Math.max(0, Math.floor(a / 0.05)), i1 = Math.floor(b / 0.05), m = -1; for (var i = i0; i <= i1 && i < p.live.length; i++) if (p.live[i] > m) m = p.live[i]; return m < 0 ? -1 : Math.sqrt(m); }, col[1], 1e9); return; }
  if (o.st === 'mix' && t && t.raw && !o.f && t.live && t.live.length) { /* not unpacked: drawn from what the meter saw while it recorded */
    var lv = t.live; stuBars(o, 'stu_cv', function (a, b) { var i0 = Math.max(0, Math.floor(a / 0.05)), i1 = Math.floor(b / 0.05), m = -1; for (var i = i0; i <= i1 && i < lv.length; i++) if (lv[i] > m) m = lv[i]; return m < 0 ? -1 : Math.sqrt(m); }, col[1], 1e9); return; }
  if (o.st !== 'mix' || !o.voice || !t || !t.pk) { stuCv('stu_cv'); return; }
  var sk = stuSkip(o), vd = o.voice.duration;
  if (o.line) stuWave(o, 'stu_cv', o.voice, sk, col[1], o.zn[1]);
  else stuBars(o, 'stu_cv', function (a, b) { var m = stuPk(t.pk, (a + sk) / vd, (b + sk) / vd); return m < 0 ? -1 : Math.sqrt(m / Math.max(0.05, t.pk.max || 0)); }, col[1], o.play || o.pos > 0 ? o.pos : 1e9);
}
function stuHead() {
  var o = STU; if (!o) return; var h = document.getElementById('stu_head'), v = stuView(o), show = (o.st === 'rec' && o.f) || o.play || (o.pos > 0 && (o.st === 'mix' || o.st === 'ready')), f = (o.pos - v[0]) / v[1];
  if (!show || f < 0 || f > 1) { h.style.display = 'none'; return; }
  h.style.display = 'block'; h.style.left = (f * 100).toFixed(3) + '%';
}
function stuPtr(e) {
  var o = STU; if (!o) return; var r = o.lanes.getBoundingClientRect();
  if (e.type === 'pointerdown') {
    if (o.st === 'mix' && o.line && o.voice) o.drag = { x: e.clientX, s: stuShiftOf(o, o.tries[o.pick]), w: r.width };
    else if ((o.st === 'mix' && o.voice && !o.busy) || (o.st === 'ready' && o.bed)) { o.drag = { seek: 1 }; stuSeek((e.clientX - r.left) / r.width); }
    else return;
    try { o.lanes.setPointerCapture(e.pointerId); } catch (x) {} e.preventDefault(); return;
  }
  if (!o.drag) return;
  if (e.type !== 'pointermove') { o.drag = null; return; }
  if (o.drag.seek) stuSeek((e.clientX - r.left) / r.width);
  else { stuShiftSet(o, o.drag.s + (e.clientX - o.drag.x) / o.drag.w * STU_Z * 1000); stuShiftShow(); }
}
function stuSeek(f) {
  var o = STU, v = stuView(o), D = stuDur(o); o.pos = Math.max(0, Math.min(D, v[0] + Math.max(0, Math.min(1, f)) * v[1])); o.lyOff = 0;
  if (o.play) { stuStopPlay(true); stuPlay(); } else { stuDraw(); stuLyrAuto(); }
}

/* ---- lining up ---- */
function stuShiftOf(o, t) { return t && t.saved ? +t.shift || 0 : o.shift; }
function stuShiftSet(o, v) { var t = o.tries[o.pick]; v = Math.max(-600, Math.min(600, Math.round(v))); if (t && t.saved) t.shift = v; else { o.shift = v; stuLS('shift', v); } }
/* how far into the voice recording the track's first moment is */
function stuSkip(o) { var t = o.tries[o.pick]; return o.f && t ? t.lead - stuShiftOf(o, t) / 1000 : 0; }
function stuShiftShow() {
  var o = STU, el = document.getElementById('stu_sh'); if (el) el.textContent = stuShiftTxt(stuShiftOf(o, o.tries[o.pick])); stuDrawVoice();
  clearTimeout(o.lpT); if (o.play) o.lpT = setTimeout(function () { if (STU === o && o.play && o.line) { stuStopPlay(true); stuPlay(); } }, 180);
}
function stuZoom(o, z) {
  var D = o.bed.duration; o.z0 = Math.max(0, Math.min(Math.max(0, D - STU_Z), z));
  var mx = function (buf, a, b) { var ch = buf.getChannelData(0), sr = buf.sampleRate, m = 0.02; for (var i = Math.max(0, Math.floor(a * sr)), e = Math.min(ch.length, Math.floor(b * sr)); i < e; i += 8) { var v = ch[i] < 0 ? -ch[i] : ch[i]; if (v > m) m = v; } return m; }, t = o.tries[o.pick];
  o.zn = [mx(o.bed, o.z0, o.z0 + STU_Z), mx(o.voice, o.z0 + t.lead - 0.7, o.z0 + STU_Z + t.lead + 0.7)];
}
function stuLine(on) {
  var o = STU; if (!o || o.st !== 'mix' || !o.f || !o.voice || o.busy) return; stuStopPlay(true); o.line = !!on;
  if (on) { /* look around the playhead if it's been moved, else where the voice first comes in */
    var t = o.tries[o.pick], pk = t.pk, n = pk.length, thr = (pk.max || 0) * 0.3, i = 0; while (i < n && pk[i] < thr) i++;
    stuZoom(o, o.pos > 0.5 ? o.pos - STU_Z / 2 : (i < n ? i / n * o.voice.duration - stuSkip(o) : 0) - 1);
  } else o.pos = 0;
  stuPaint(); if (on) stuPlay();
}

/* ---- playing: the track alone before you've sung, the mix after ---- */
function stuWire(ctx, o, when, dest, from, len, bedOnly) {
  var out = {}, into = dest;
  if (o.bed) { var lim = ctx.createDynamicsCompressor(); lim.threshold.value = -2; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.003; lim.release.value = 0.15; lim.connect(dest); into = lim; }
  if (o.bed) { var gT = out.gT = ctx.createGain(); gT.gain.value = bedOnly ? o.ear : o.gT; gT.connect(into); var b = out.b = ctx.createBufferSource(); b.buffer = o.bed; b.connect(gT); if (from < o.bed.duration) { if (len != null) b.start(when, from, len); else b.start(when, from); } }
  if (o.voice && !bedOnly) {
    var gV = out.gV = ctx.createGain(); gV.gain.value = o.bed ? o.gV : 1; gV.connect(into); var v = out.v = ctx.createBufferSource(); v.buffer = o.voice; v.connect(gV);
    var vp = from + stuSkip(o);
    if (vp >= 0) { if (vp < o.voice.duration) { if (len != null) v.start(when, vp, len); else v.start(when, vp); } }
    else if (len == null) v.start(when - vp, 0); else if (-vp < len) v.start(when - vp, 0, len + vp);
  }
  return out;
}
function stuPlay() {
  var o = STU; if (!o) return; if (o.play) { stuStopPlay(true); return; }
  var solo = o.st === 'ready'; if (solo ? !o.bed : !(o.st === 'mix' && o.voice && !o.busy)) return;
  try { o.ctx.resume(); } catch (e) {} if (!MICON) audioMode('playback');
  var D = stuDur(o), lining = o.line && !solo, a = lining ? o.z0 : (o.pos >= D - 0.05 ? 0 : o.pos), len = lining ? STU_Z : null, t = o.ctx.currentTime + 0.06;
  if (!lining && a === 0) o.lyOff = 0;
  o.play = stuWire(o.ctx, o, t, o.ctx.destination, a, len, solo); o.play.t0 = t; o.play.from = a; o.play.end = lining ? a + STU_Z : D; o.play.loop = lining; o.pos = a;
  stuBarPaint(); stuLoop();
}
function stuStopPlay(hold) {
  var o = STU; if (!o || !o.play) return; var p = o.play; o.play = null; clearTimeout(o.lpT);
  ['b', 'v'].forEach(function (k) { try { p[k] && p[k].stop(); } catch (e) {} try { p[k] && p[k].disconnect(); } catch (e) {} });
  if (!hold) o.pos = 0; stuBarPaint(); stuDraw();
}

/* ---- the moving parts: clock, level, live waveform, playhead, lyrics ---- */
function stuLyrAuto() {
  var o = STU, el = o && o.lt; if (!el || !o.bed) return; var max = el.scrollHeight - el.clientHeight; if (max <= 0) return;
  var want = Math.max(0, Math.min(1, o.pos / o.bed.duration)) * max;
  if (o.lyHand > Date.now()) { o.lyOff = el.scrollTop - want; return; } /* your finger wins; it carries on from where you left it */
  el.scrollTop = Math.max(0, Math.min(max, want + o.lyOff));
}
function stuLoop() {
  var o = STU; if (!o) return; cancelAnimationFrame(o.raf);
  var step = function () {
    if (STU !== o) return; var p = o.pass, now = o.ctx.currentTime;
    if (o.st === 'count' && p) {
      var left = p.tGo - now;
      if (left <= 0) { if (!o.f) stuRecStart(o, p); o.st = 'rec'; stuPaint(); } else { var n = document.getElementById('stu_n'), s = String(Math.ceil(left)); if (n && n.textContent !== s) n.textContent = s; }
    }
    if (o.st === 'rec' && p) {
      var el = Math.max(0, stuEl(o)), ck = document.getElementById('stu_clock'), s2 = stuTime(el); if (ck && ck.textContent !== s2) ck.textContent = s2;
      if (o.an) {
        o.an.getByteTimeDomainData(o.abuf); var pk = 0; for (var i = 0; i < o.abuf.length; i++) { var q = o.abuf[i] - 128; if (q < 0) q = -q; if (q > pk) pk = q; } pk /= 128;
        if (stuEl(o) >= 0) { var bi = Math.floor(el / 0.05); while (p.live.length <= bi) p.live.push(0); if (pk > p.live[bi]) p.live[bi] = pk; }
        var lv = document.getElementById('stu_lv'), lt = document.getElementById('stu_lvt'), w = Date.now(); if (lv) lv.style.width = Math.min(100, Math.sqrt(pk) * 110).toFixed(0) + '%';
        if (pk >= 0.97) p.loud = w + 1800; if (pk >= 0.02) p.heard = w;
        var say = p.loud > w ? 'Too loud. Back off a little' : !p.heard ? (w - (p.w0 || w) > 3000 ? 'Not hearing you yet' : 'Listening…') : w - p.heard < 1500 ? 'Good level' : 'Listening…', cls = p.loud > w ? 'bad' : say === 'Good level' ? 'ok' : 'warn';
        if (lt && lt.textContent !== say) { lt.textContent = say; lt.className = 'small ' + cls; }
      }
      if (o.f) { o.pos = Math.max(0, Math.min(o.bed.duration, el)); stuLyrAuto(); }
      else if (el >= STU_MAX) { stuStop(); toast('Stopped at 30 minutes.'); }
      o.fr = (o.fr || 0) + 1; if (o.fr % 2 === 0) { if (o.f) stuDraw(); else { stuDrawVoice(); var v = stuView(o), rl = document.getElementById('stu_ruler').children; rl[0].textContent = stuTime(v[0]); rl[1].textContent = stuTime(v[0] + v[1] / 2); rl[2].textContent = stuTime(v[0] + v[1]); } }
    } else if (o.play) {
      var pl = o.play, at = pl.from + (now - pl.t0);
      if (at >= pl.end) { if (pl.loop) { stuStopPlay(true); stuPlay(); return; } stuStopPlay(); stuLyrAuto(); return; }
      o.pos = Math.max(pl.from, at); stuLyrAuto(); o.fr = (o.fr || 0) + 1; if (o.fr % 2 === 0) { if (pl.loop) stuHead(); else stuDraw(); }
    }
    if (o.st === 'count' || o.st === 'rec' || o.play) o.raf = requestAnimationFrame(step);
  };
  o.raf = requestAnimationFrame(step);
}

/* ---- recording ---- */
function stuMicOff(o) { try { o.msrc && o.msrc.disconnect(); } catch (e) {} o.msrc = o.an = null; try { o.stream && o.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} o.stream = null; micDone(); }
function stuRec() {
  var o = STU; if (!o || o.busy || !(o.st === 'ready' || o.st === 'mix') || Date.now() - (o.stopAt || 0) < 500) return; /* the second half of a double tap on stop is not "record again" */
  o.recAt = Date.now(); stuStopPlay(); o.line = false; o.st = 'ask'; stuPaint(); try { o.ctx.resume(); } catch (e) {}
  micOpen().then(function (stream) {
    if (STU !== o || o.st !== 'ask') { try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} if (!STU || !STU.stream) micDone(); return; }
    o.stream = stream;
    try { var an = o.ctx.createAnalyser(); an.fftSize = 2048; o.msrc = o.ctx.createMediaStreamSource(stream); o.msrc.connect(an); o.an = an; o.abuf = new Uint8Array(an.fftSize); } catch (e) { o.an = null; }
    stuPass(o);
  }).catch(function (e) {
    if (STU !== o) return; if (o.st !== 'ask') return; o.st = o.tries.length ? 'mix' : 'ready'; stuPaint();
    toast(/denied|NotAllowed|Permission/i.test(String(e && (e.name + e.message))) ? 'Tally needs the microphone. Allow it in Settings, Safari, Microphone, then try again.' : 'Couldn’t start recording: ' + (e && e.message || e));
  });
}
/* one pass: the count-in, then the track (if there is one) and the recorder start together */
function stuPass(o) {
  var type = recType(), mr; try { mr = new MediaRecorder(o.stream, type ? { mimeType: type, audioBitsPerSecond: 128000 } : undefined); } catch (e) { mr = new MediaRecorder(o.stream); }
  try { o.ctx.resume(); } catch (e) {} /* the microphone prompt can pause the sound clock */
  var n = o.count, c = o.ctx.currentTime, p = o.pass = { mr: mr, chunks: [], type: (mr.mimeType || type || 'audio/mp4').split(';')[0], live: [], lead: 0, w0: 0, tGo: c + (n || 0.3) };
  mr.ondataavailable = function (ev) { if (ev.data && ev.data.size) p.chunks.push(ev.data); };
  mr.onstop = function () { stuPassEnd(o, p); }; mr.onerror = function () { try { if (mr.state !== 'inactive') mr.stop(); } catch (e) {} };
  o.pos = 0; o.lyOff = 0; if (o.lt) o.lt.scrollTop = 0;
  if (o.bed) {
    var src = p.src = o.ctx.createBufferSource(); src.buffer = o.bed; src.connect(o.earG); src.start(p.tGo);
    src.onended = function () { if (p.ended || p.dead) return; setTimeout(function () { if (STU === o && o.pass === p && o.st === 'rec') stuStop(); }, 400); };
    if (n) { /* a soft tick on each count, in your headphones */
      try { var tg = p.tickG = o.ctx.createGain(); tg.gain.value = Math.max(0.15, Math.min(1, o.ear)) * 0.3; tg.connect(o.ctx.destination);
        for (var k = 0; k < n; k++) { var os = o.ctx.createOscillator(), g = o.ctx.createGain(), at = c + k + 0.02; os.frequency.value = 880; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(1, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.08); os.connect(g); g.connect(tg); os.start(at); os.stop(at + 0.1); } } catch (e) {}
    }
    /* the recorder starts just ahead of the track, and lead says by how much */
    if (n) p.timer = setTimeout(function () { stuRecStart(o, p); }, Math.max(0, (n - 0.3) * 1000)); else stuRecStart(o, p);
  } else if (!n) stuRecStart(o, p);
  o.st = n ? 'count' : 'rec'; stuPaint(); stuLoop();
}
function stuRecStart(o, p) {
  if (STU !== o || o.pass !== p || p.dead || p.w0) return;
  try { p.mr.start(o.bed ? 500 : 1000); } catch (e) { p.dead = true; o.pass = null; stuMicOff(o); o.st = o.tries.length ? 'mix' : 'ready'; stuPaint(); toast('Couldn’t start recording: ' + (e && e.message || e)); return; }
  p.w0 = Date.now();
  if (o.bed) { var inLat = 0; try { inLat = +(o.stream.getAudioTracks()[0].getSettings().latency) || 0; } catch (e) {} p.lead = (p.tGo - o.ctx.currentTime) + (o.ctx.baseLatency || 0) + (o.ctx.outputLatency || 0) + inLat; }
}
function stuEndPass(p) { p.ended = true; clearTimeout(p.timer); try { p.src && p.src.stop(); } catch (e) {} try { p.tickG && p.tickG.disconnect(); } catch (e) {} }
function stuStop() {
  var o = STU, p = o && o.pass; if (!o || !p || o.st !== 'rec') return; o.stopAt = Date.now(); stuEndPass(p); o.st = 'prep'; stuPaint();
  try { if (p.mr.state !== 'inactive') p.mr.stop(); else stuPassEnd(o, p); } catch (e) { stuPassEnd(o, p); }
}
/* start over: what you've sung so far is kept as a try (if it's 2 seconds or more), and a new pass begins */
function stuAgain() {
  var o = STU, p = o && o.pass; if (!o || !p || o.st !== 'rec') return; stuEndPass(p); p.again = true;
  try { if (p.mr.state !== 'inactive') p.mr.stop(); else stuPassEnd(o, p); } catch (e) { stuPassEnd(o, p); }
}
function stuCancel() {
  var o = STU, p = o && o.pass; if (!o || !(o.st === 'ask' || o.st === 'count')) return;
  if (p) { p.dead = true; stuEndPass(p); try { if (p.mr.state !== 'inactive') p.mr.stop(); } catch (e) {} } o.pass = null; if (o.stream) stuMicOff(o);
  o.st = o.tries.length ? 'mix' : 'ready'; stuPaint();
}
function stuPassEnd(o, p) {
  if (STU !== o || p.done) return; p.done = true; if (p.dead) return; if (o.pass === p) o.pass = null; cancelAnimationFrame(o.raf);
  var blob = new Blob(p.chunks, { type: p.type }), secs = p.w0 ? (Date.now() - p.w0) / 1000 : 0, keep = blob.size > 0 && secs >= 2;
  if (keep) o.tries.push({ blob: blob, type: p.type, lead: p.lead, secs: Math.max(0, secs - p.lead), pk: null, live: p.live });
  if (p.again && o.stream && !o.bg) { stuPass(o); return; }
  stuMicOff(o);
  if (o.bg) { o.bg = false; toast('Recording stopped because Tally went to the background.' + (keep ? ' What you sang is kept.' : '')); }
  else if (!keep) toast(blob.size ? 'That was under 2 seconds, so it wasn’t kept.' : 'Nothing was recorded. Try again.');
  if (keep) { stuPick(o.tries.length - 1); return; }
  o.pos = 0; o.st = o.tries.length ? 'mix' : 'ready'; stuPaint();
}
/* listen to a try: only the one you're on is unpacked, so ten tries don't fill the phone's memory */
function stuName(o) { if (o.name) return; var d = new Date(); o.name = (o.f ? 'Melody ' : 'Idea ') + d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ', ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
/* a try that stays as recorded: too long to unpack, or the phone couldn't read it */
function stuRaw(o, t, i) { t.raw = true; if (!t.url) { try { t.url = URL.createObjectURL(t.blob); } catch (e) {} } o.pick = i; o.voice = null; o.pos = 0; o.busy = false; o.line = false; o.st = 'mix'; stuName(o); stuPaint(); }
function stuPick(i) {
  var o = STU, t = o && o.tries[i]; if (!o || !t || o.busy || !(o.st === 'mix' || o.st === 'prep')) return; if (i === o.pick && (o.voice || t.raw) && o.st === 'mix') return;
  stuStopPlay(); o.line = false;
  if (t.raw || (!o.f && !t.saved && t.secs > STU_BIG)) { stuRaw(o, t, i); return; }
  o.pick = i; o.voice = null; o.pos = 0; o.busy = true; stuPaint();
  t.blob.arrayBuffer().then(function (ab) { return new Promise(function (res, rej) { o.ctx.decodeAudioData(ab, res, function () { rej(new Error('unreadable')); }); }); }).then(function (vb) {
    if (STU !== o) return; var sd = sideCheck(vb); t.side = sd; if (sd >= 0) vb.getChannelData(1 - sd).set(vb.getChannelData(sd)); /* iPhone's one-ear recordings play in both */
    o.voice = vb; t.secs = Math.max(0, vb.duration - (o.f ? Math.max(0, t.lead) : 0)); t.pk = t.pk || stuPeaks(vb, 800); o.busy = false; o.st = 'mix'; stuName(o);
    stuPaint();
  }).catch(function () {
    if (STU !== o) return; o.busy = false;
    if (t.saved) { o.tries.splice(i, 1); toast('Couldn’t read the saved voice, so this take can’t be remixed.'); stuClose(); return; }
    stuRaw(o, t, i); /* what you sang is never thrown away because the phone couldn't open it */
  });
}

/* ---- taps and sliders ---- */
function stuClick(e) {
  var o = STU, b = e.target.closest ? e.target.closest('[data-x]') : null; if (!o || !b || b.disabled) return; var x = b.getAttribute('data-x'), v = +b.getAttribute('data-v');
  if (x === 'close') stuAskClose();
  else if (x === 'rec') stuRec();
  else if (x === 'stop') { if (Date.now() - (o.recAt || 0) < 450) return; /* the second half of a double tap on record is not "cancel" */ if (o.st === 'rec') stuStop(); else stuCancel(); }
  else if (x === 'again') stuAgain();
  else if (x === 'play') stuPlay();
  else if (x === 'save') stuSave();
  else if (x === 'line') stuLine(!o.line);
  else if (x === 'count') { o.count = v ? 3 : 0; stuLS(o.f ? 'count' : 'count0', o.count); stuPaint(); }
  else if (x === 'try') stuPick(+b.getAttribute('data-i'));
  else if (x === 'sh') { stuShiftSet(o, stuShiftOf(o, o.tries[o.pick]) + v); stuShiftShow(); }
  else if (x === 'zw') { var was = !!o.play; stuStopPlay(true); stuZoom(o, o.z0 + v * STU_Z / 2); stuDraw(); if (was) stuPlay(); }
  else if (x === 'up' || x === 'dn') stuLyrSize(x === 'up' ? 3 : -3);
}
function stuInput(e) {
  var o = STU, id = e.target && e.target.id; if (!o || !id) return; var v = +e.target.value;
  if (id === 'stu_name') o.name = e.target.value;
  else if (id === 'stu_ear') { o.ear = v / 100; stuLS('ear', v); try { o.earG.gain.value = o.ear; } catch (x) {} if (o.play && o.st === 'ready' && o.play.gT) o.play.gT.gain.value = o.ear; }
  else if (id === 'stu_gt') { o.gT = v / 100; if (o.play && o.play.gT) o.play.gT.gain.value = o.gT; }
  else if (id === 'stu_gv') { o.gV = v / 100; if (o.play && o.play.gV) o.play.gV.gain.value = o.gV; }
  else if (id === 'stu_solo') o.solo = !!e.target.checked;
}

/* ---- saving ---- */
function stuFile(name) { return String(name).replace(/[^\w ,.-]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Take'; }
function stuType(t) { t = String(t || '').split(';')[0]; return /^audio\//.test(t) ? t : 'audio/mp4'; } /* the songs bucket only takes audio types */
function stuExt(type) { return /mpeg|mp3/.test(type) ? 'mp3' : /mp4|m4a|aac/.test(type) ? 'm4a' : /webm/.test(type) ? 'webm' : /ogg/.test(type) ? 'ogg' : /wav/.test(type) ? 'wav' : 'm4a'; }
function stuProg(o, msg, pct) { o.msg = msg; o.pct = pct; var m = document.getElementById('stu_msg'), b = document.getElementById('stu_prog'); if (m) m.textContent = msg; if (b) b.style.width = pct + '%'; }
function stuSave() {
  var o = STU, t = o && o.tries[o.pick]; if (!o || o.st !== 'mix' || o.busy || !t || !(o.voice || t.raw)) return;
  if (t.kept) { stuClose(); return; }
  stuStopPlay(); o.line = false; var nm = document.getElementById('stu_name'); o.name = String(nm ? nm.value : o.name).replace(/\s+/g, ' ').trim().slice(0, 80) || (o.f ? 'Melody' : 'Idea'); var mixIt = !!o.f && !t.raw; o.solo = mixIt ? checked('stu_solo') : false;
  o.st = 'saving'; o.msg = mixIt ? 'Mixing…' : 'Saving…'; o.pct = 3; stuPaint();
  (mixIt ? stuSaveMix(o, t) : stuSavePlain(o, t)).then(function (ok) {
    if (STU !== o) return; if (!ok) { o.st = 'mix'; stuPaint(); return; } /* the upload's own message has said why */
    t.kept = true; o.saved++; var left = o.tries.filter(function (x) { return !x.kept && !x.saved; }).length;
    if (!left) { stuClose(); return; }
    o.name = o.name.replace(/ \(\d+\)$/, '') + ' (' + (o.saved + 1) + ')'; o.ttlKey = ''; o.st = 'mix'; stuPaint();
    toast('Saved to the song. Your other ' + (left > 1 ? left + ' tries are' : 'try is') + ' still here.');
  }).catch(function (e) { if (STU !== o) return; o.st = 'mix'; stuPaint(); toast('Couldn’t save it: ' + (e && e.message || e)); });
}
function stuSavePlain(o, t) {
  var made = o.voice && t.side >= 0 ? monoMp3(o.voice, t.side, function (p) { stuProg(o, 'Making it play in both ears… ' + p + '%', 5 + p * 0.7); }).then(function (mp3) { return [mp3, 'audio/mpeg']; }) : Promise.resolve([t.blob, t.type]);
  return made.then(function (r) {
    if (STU !== o) return false; if (r[0].size > 52428800) throw new Error('that recording is over 50 MB. Record it in shorter parts.');
    stuProg(o, 'Uploading…', 85); var f = new File([r[0]], stuFile(o.name) + '.' + stuExt(r[1]), { type: r[1] }); f.label = o.name; f.rec = true; f.secs = Math.round(o.voice ? o.voice.duration : t.secs || 0) || undefined;
    return new Promise(function (res) { songUploadFiles(o.sid, [f], function (bad) { res(!(bad && bad.length)); }); });
  });
}
function stuSaveMix(o, t) {
  var sr = o.bed.sampleRate || 44100, sk = stuSkip(o), len = Math.ceil(Math.max(o.bed.duration, o.voice.duration - sk) * sr) + Math.round(sr * 0.2);
  if ([32000, 44100, 48000].indexOf(sr) < 0) return Promise.reject(new Error('unusual sample rate (' + sr + ' Hz)'));
  var off = new OfflineAudioContext(2, len, sr); stuWire(off, o, 0, off.destination, 0, null, false);
  return Promise.all([off.startRendering(), lameLoad()]).then(function (r) {
    var buf = r[0], L = r[1], enc = new L.Mp3Encoder(2, sr, 160), ch = [0, 1].map(function (c) { var f = buf.getChannelData(c), out = new Int16Array(f.length); for (var i = 0; i < f.length; i++) { var x = Math.max(-1, Math.min(1, f[i])); out[i] = x < 0 ? x * 32768 : x * 32767; } return out; }), parts = [], i = 0, step = 1152 * 40;
    return new Promise(function (res) { (function go() { if (STU !== o) { res(null); return; } var end = Math.min(ch[0].length, i + step); for (; i < end; i += 1152) { var m = enc.encodeBuffer(ch[0].subarray(i, i + 1152), ch[1].subarray(i, i + 1152)); if (m.length) parts.push(m); } stuProg(o, 'Saving as MP3… ' + Math.round(Math.min(1, i / ch[0].length) * 100) + '%', 10 + Math.round(Math.min(1, i / ch[0].length) * 65)); if (i < ch[0].length) setTimeout(go, 0); else { var tl = enc.flush(); if (tl.length) parts.push(tl); res(new Blob(parts, { type: 'audio/mpeg' })); } })(); });
  }).then(function (mp3) {
    if (!mp3 || STU !== o) return false; if (mp3.size > 52428800) throw new Error('the mix is over 50 MB. Try a shorter track.');
    stuProg(o, 'Uploading…', 80);
    /* your voice by itself goes up first, beside the mix, so the take can be remixed later */
    var vt = stuType(t.type), vpath = SH.cfg.sid + '/' + o.sid + '/v' + uid() + '.' + stuExt(vt), vb = new Blob([t.blob], { type: vt });
    return songStore('POST', 'object/songs/' + vpath, vb, vt).then(function () { return { path: vpath, size: vb.size, type: vt }; }, function () { return null; }).then(function (v) {
      if (STU !== o) { if (v) songStore('DELETE', 'object/songs/' + v.path).catch(function () {}); return false; }
      var f = new File([mp3], stuFile(o.name) + '.mp3', { type: 'audio/mpeg' }), files = [f]; f.label = o.name; f.rec = true; f.over = o.f.id; f.secs = Math.round(len / sr);
      if (v) f.mix = { v: v, lead: Math.round(t.lead * 10000) / 10000, shift: stuShiftOf(o, t), gT: Math.round(o.gT * 100) / 100, gV: Math.round(o.gV * 100) / 100 };
      if (o.solo) { var s = new File([t.blob], stuFile(o.name + ' voice') + '.' + stuExt(t.type), { type: t.type }); s.label = (o.name + ' (voice only)').slice(0, 80); s.rec = true; s.quiet = true; files.push(s); }
      stuProg(o, 'Uploading…', 90);
      return new Promise(function (res) { songUploadFiles(o.sid, files, function (bad) {
        var lost = bad && bad.indexOf(f.name) >= 0; if (lost && v) songStore('DELETE', 'object/songs/' + v.path).catch(function () {});
        if (!lost && !v) toast('Saved the mix. Your voice by itself didn’t upload, so this take can’t be remixed.');
        res(!lost);
      }); });
    });
  });
}

/* ---- leaving ---- */
function stuAskClose() {
  var o = STU; if (!o) return;
  if (o.st === 'rec') { toast('Still recording. Tap stop first.'); return; }
  if (o.st === 'saving') { toast('Still saving. Give it a moment.'); return; }
  if (o.st === 'ask' || o.st === 'count') stuCancel();
  var n = o.tries.filter(function (x) { return !x.kept && !x.saved; }).length;
  if (n && !o.saved && Date.now() - (o.armX || 0) < 600) return; /* a double tap is one tap */
  if (n && !o.saved && Date.now() - (o.armX || 0) > 4000) { o.armX = Date.now(); toast((n > 1 ? 'Your ' + n + ' tries aren’t saved' : 'This try isn’t saved') + '. Tap the X again to throw ' + (n > 1 ? 'them' : 'it') + ' away.'); return; }
  stuClose();
}
function stuClose() {
  var o = STU; if (!o) return; var p = o.pass;
  if (p) { p.dead = true; stuEndPass(p); try { if (p.mr.state !== 'inactive') p.mr.stop(); } catch (e) {} }
  stuStopPlay(true); cancelAnimationFrame(o.raf); clearTimeout(o.szT); clearTimeout(o.lpT); STU = null;
  if (o.stream || MICON) stuMicOff(o);
  try { o.ctx.close(); } catch (e) {} try { o.lock && o.lock.release(); } catch (e) {}
  o.tries.forEach(function (t) { if (t.url) { try { URL.revokeObjectURL(t.url); } catch (e) {} } });
  document.removeEventListener('keydown', o.onKey); removeEventListener('resize', o.onSize); document.removeEventListener('visibilitychange', o.onHide);
  o.el.remove(); holdPage(false); render._keep = true; render();
}

/* ---------- one-time money, and "this month only" amounts ----------
   S.oneoffs: [{ id, dir: 'out' | 'in', name, amount, date, payer (out: account or card name, '' = checking), to (in: account id, '' = checking), note }]
   bill.once: { 'YYYY-MM': amount } replaces that month's charge (0 skips it); the bill goes back to normal the month after.
   A card's payment for one month is the statement's "plan to pay", which can be set before the statement exists. */
function onceList() { return S.oneoffs = S.oneoffs || []; }
var _evb30 = eventsBetween;
eventsBetween = function (from, to) {
  var out = _evb30(from, to), add = false;
  out.forEach(function (e) { if (e.type !== 'bill' || !e.bill) return; var b = billById(e.bill), o = b && b.once ? b.once[e.date.slice(0, 7)] : null; if (o != null && o !== '') { e.was = e.amt; e.amt = r2(+o || 0); e.onceAmt = true; } });
  onceList().forEach(function (x) {
    if (!x.date || x.date < from || x.date > to || !(+x.amount > 0)) return; add = true;
    out.push(x.dir === 'in' ? { date: x.date, type: 'inc', title: x.name, amt: +x.amount, to: x.to || '', once: x.id } : { date: x.date, type: 'bill', title: x.name, amt: +x.amount, sub: x.payer || '', once: x.id });
  });
  if (add) out.sort(function (p, q) { return p.date < q.date ? -1 : p.date > q.date ? 1 : 0; });
  return out;
};
function oncePayers() { return S.accounts.filter(function (a) { return !a.closed && (a.kind === 'spend' || a.kind === 'save'); }).map(function (a) { return a.name; }).concat(S.cards.filter(function (c) { return !c.off; }).map(function (c) { return c.name; })); }
var ONCE = null;
ACT.onceEdit = function (d) {
  var x = d && d.id ? byId(onceList(), d.id) : null;
  ONCE = x ? JSON.parse(JSON.stringify(x)) : { id: '', dir: d && d.dir === 'in' ? 'in' : 'out', name: '', amount: '', date: (d && d.date) || today(), payer: '', to: '', note: '' };
  onceSheet();
};
function onceSheet() {
  var o = ONCE, inn = o.dir === 'in';
  var payers = oncePayers().map(function (n) { return '<option' + (o.payer === n ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('');
  var accts = S.accounts.filter(function (a) { return !a.closed && a.kind !== 'loan'; }).map(function (a) { return '<option value="' + a.id + '"' + (o.to === a.id ? ' selected' : '') + '>' + esc(a.name) + '</option>'; }).join('');
  sheet(sxHead(o.id ? o.name : 'One-time money') + '<p class="small muted" style="margin-top:0">Money that comes or goes once: a bonus, a tax refund, a car repair, a gift. It goes into the forecast, the calendar and the month-by-month plan on that date.</p>' +
    '<label class="tp-label">Type</label>' + seg('on_dir', [['out', 'Going out'], ['in', 'Coming in']], o.dir) +
    '<div class="fgrid">' + textField('on_name', 'What', o.name, inn ? 'e.g. Christmas bonus' : 'e.g. Car repair') + moneyField('on_amt', 'Amount', o.amount) + textField('on_date', 'Date', o.date, '', 'date') +
    '<div id="on_pay"' + (inn ? ' hidden' : '') + '><label class="tp-label" for="on_payer">Paid from</label><select class="tp-input" id="on_payer"><option value="">Checking</option>' + payers + '</select></div>' +
    '<div id="on_into"' + (inn ? '' : ' hidden') + '><label class="tp-label" for="on_to">Goes into</label><select class="tp-input" id="on_to"><option value="">Checking</option>' + accts + '</select></div></div>' +
    textField('on_note', 'Note (optional)', o.note, '') + '<div id="on_err"></div><div class="acts">' + (o.id ? '<button class="tp-btn tp-danger" data-act="onceDel" data-id="' + o.id + '" data-label="Delete">Delete</button>' : '') + '<button class="tp-btn" data-act="onceSave">Save</button></div>');
}
var _seg30 = ACT.seg;
ACT.seg = function (d, el) { var r = _seg30.apply(this, arguments); if (d.id === 'on_dir') { var p = document.getElementById('on_pay'), i = document.getElementById('on_into'); if (p) p.hidden = d.v === 'in'; if (i) i.hidden = d.v !== 'in'; } return r; };
ACT.onceSave = function () {
  var o = ONCE; if (!o) return; var name = val('on_name').trim(), amt = r2(num(val('on_amt'))), date = val('on_date'), err = !name ? 'Say what it is.' : !(amt > 0) ? 'Type the amount.' : !/^\d{4}-\d\d-\d\d$/.test(date) ? 'Pick the date.' : '';
  if (err) { document.getElementById('on_err').innerHTML = '<div class="tp-err">' + err + '</div>'; return; }
  var x = o.id ? byId(onceList(), o.id) : null; if (!x) { x = { id: 'o' + uid() }; onceList().push(x); }
  x.dir = val('on_dir') === 'in' ? 'in' : 'out'; x.name = name.slice(0, 60); x.amount = amt; x.date = date; x.payer = x.dir === 'out' ? val('on_payer') : ''; x.to = x.dir === 'in' ? val('on_to') : ''; x.note = val('on_note').trim().slice(0, 200);
  ONCE = null; closeSheet(); render._keep = true; save(); toast(x.dir === 'in' ? 'Added. ' + money(amt) + ' comes in on ' + shortDate(date) + '.' : 'Added. ' + money(amt) + ' goes out on ' + shortDate(date) + '.');
};
ACT.onceDel = function (d, el) { armDelete(el, function () { S.oneoffs = onceList().filter(function (x) { return x.id !== d.id; }); ONCE = null; closeSheet(); render._keep = true; save(); }); };
function onceRow(x) {
  var td = today(), acct = x.to ? byId(S.accounts, x.to) : null;
  return '<button class="tp-row" data-act="onceEdit" data-id="' + x.id + '">' + dateBox(x.date) + '<span class="tp-t"><b>' + esc(x.name) + '</b><span>' + esc((x.dir === 'in' ? 'Coming in' + (acct ? ' to ' + acct.name : '') : 'Going out' + (x.payer ? ' from ' + x.payer : '')) + (x.date < td ? ' · done' : '') + (x.note ? ' · ' + x.note : '')) + '</span></span><span class="amt' + (x.dir === 'in' ? ' up' : '') + '">' + (x.dir === 'in' ? '+' : '−') + money(+x.amount, 1) + '</span></button>';
}
function onceSection() {
  var td = today(), list = onceList().filter(function (x) { return x.date >= addDays(td, -30); }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  var h = '<div class="tp-sect"><span>One-time</span><span class="sp"></span><button data-act="onceEdit">+ Add</button></div>';
  if (!list.length) return h + '<div class="glass"><div class="empty">A bonus, a refund, a car repair, a gift: money that comes or goes once. Add it here or tap a day on the calendar, and it shows up in the forecast and the plan above.</div></div>';
  return h + '<div class="glass">' + list.map(onceRow).join('') + '</div>';
}
var _settings30 = PAGES.settings;
PAGES.settings = function () { return _settings30.apply(this, arguments).replace('<button data-act="incEdit">+ Other income</button>', '<button data-act="onceEdit" data-dir="in">+ One-time</button><button data-act="incEdit">+ Other income</button>'); };
/* change one month of a bill without touching the bill */
ACT.billMonth = function (d) {
  var b = billById(d.id); if (!b || !d.date) return; var ym = d.date.slice(0, 7), usual = billAmtOn(b, d.date), cur = b.once && b.once[ym] != null ? +b.once[ym] : null;
  sheet(sxHead(b.name + ' · ' + MONTHS[+ym.slice(5) - 1]) + '<p class="small muted" style="margin-top:0">Usually ' + money(usual, 1) + ', on ' + shortDate(d.date) + '. Change it for this month only. Next month goes back to ' + money(usual, 1) + '.</p>' +
    moneyField('bm_amt', 'Amount this month', cur != null ? cur : usual) + '<div class="acts">' +
    (cur != null ? '<button class="tp-btn tp-ghost" data-act="billMonthSave" data-id="' + b.id + '" data-ym="' + ym + '" data-a="reset">Back to ' + money(usual, 1) + '</button>' : '<button class="tp-btn tp-ghost" data-act="billMonthSave" data-id="' + b.id + '" data-ym="' + ym + '" data-a="skip">Skip this month</button>') +
    '<button class="tp-btn" data-act="billMonthSave" data-id="' + b.id + '" data-ym="' + ym + '" data-a="save">Save for ' + MONTHS[+ym.slice(5) - 1] + '</button></div>' +
    '<div class="flex mt" style="justify-content:center"><button class="chip" data-act="billEdit" data-id="' + b.id + '">Change the bill itself</button></div>');
};
function billOnceSet(b, ym, v) { b.once = b.once || {}; if (v == null) delete b.once[ym]; else b.once[ym] = r2(v); Object.keys(b.once).forEach(function (k) { if (k < addDays(today(), -90).slice(0, 7)) delete b.once[k]; }); if (!Object.keys(b.once).length) delete b.once; }
ACT.billMonthSave = function (d) {
  var b = billById(d.id); if (!b) return; var v = d.a === 'reset' ? null : d.a === 'skip' ? 0 : r2(num(val('bm_amt')));
  billOnceSet(b, d.ym, v); closeSheet(); render._keep = true; save();
  toast(v == null ? b.name + ' is back to normal for ' + MONTHS[+d.ym.slice(5) - 1] + '.' : v === 0 ? 'Skipping ' + b.name + ' in ' + MONTHS[+d.ym.slice(5) - 1] + '.' : b.name + ' is ' + money(v, 1) + ' in ' + MONTHS[+d.ym.slice(5) - 1] + ' only.');
};
/* a card payment for one month, kept on that month's statement as "plan to pay" */
function cardPlanSet(c, ym, v) {
  S.statements[ym] = S.statements[ym] || {}; var st = S.statements[ym][c.id] || { amt: '', st: '' };
  if (v == null) { st.plan = ''; if (st.amt === '' || st.amt == null) delete S.statements[ym][c.id]; else S.statements[ym][c.id] = st; }
  else { st.plan = r2(v); S.statements[ym][c.id] = st; }
  if (!Object.keys(S.statements[ym]).length) delete S.statements[ym];
}
function cardDueIn(c, ym) { return eventsBetween(ym + '-01', monthEnd(ym + '-01')).filter(function (e) { return e.type === 'due' && e.card === c.id; })[0] || null; }
var _stmtSave30 = ACT.stmtSave;
ACT.stmtSave = function (d) { var raw = val('st_amt').trim(); _stmtSave30.apply(this, arguments); var st = (S.statements[d.ym] || {})[d.card]; if (st && raw === '') { st.amt = ''; if (st.plan === '' || st.plan == null) delete S.statements[d.ym][d.card]; save(true); } };

/* ---------- Home: a music button next to Together ---------- */
var _topBar30 = topBar;
topBar = function () {
  var h = _topBar30.apply(this, arguments); if (VIEW !== 'home' || typeof SH === 'undefined' || !SH.on() || !SH.doc) return h;
  var nw = 0; try { nw = songsNew().length; } catch (e) {}
  var b = '<button class="ibtn" data-act="songsHome" aria-label="Songs' + (nw ? ', ' + nw + ' with new changes' : '') + '">' + TP.svg('music') + (nw ? '<span class="syncdot ok"></span>' : '') + '</button>';
  return h.replace(/(<button class="ibtn" data-act="go" data-a="together"[^>]*>[\s\S]*?<\/button>)/, function (m) { return m + b; }).replace('<div class="top"', '<div class="top top6"');
};
ACT.songsHome = function () { SHV = 'music'; SONG = null; VIEW = 'together'; render(); window.scrollTo(0, 0); if (SH.on()) SH.pull(); };

/* ---------- Ask Tally: nearly everything you can change by hand, it can change too ----------
   Field spec: [stored as, kind, { get(x), set(x, v) } for fields that aren't a plain property]. */
var AI_AKIND = { checking: 'spend', spending: 'spend', savings: 'save', saving: 'save', investing: 'invest', investment: 'invest', retirement: 'retire', loan: 'loan' }, AI_AKIND_TXT = { spend: 'checking', save: 'savings', invest: 'investing', retire: 'retirement', loan: 'loan' };
Object.assign(AIF, {
  freq: function (v) { var n = aiNorm(v); return n === 'monthly' || n === 'every month' ? 'm' : n === 'yearly' || n === 'once a year' || n === 'annual' || n === 'annually' ? 'y' : undefined; },
  month: function (v) { var n = Math.round(num(v)); if (n >= 1 && n <= 12) return n; var i = MONTHS.map(aiNorm).indexOf(aiNorm(v)); if (i < 0) i = MON.map(aiNorm).indexOf(aiNorm(v).slice(0, 3)); return i >= 0 ? i + 1 : undefined; },
  acct: function (v) { if (v === '' || aiNorm(v) === 'checking') return ''; var a = aiFind(S.accounts.filter(function (x) { return !x.closed; }), v); return a ? a.id : undefined; },
  akind: function (v) { return AI_AKIND[aiNorm(v)]; },
  long: function (v) { return String(v == null ? '' : v).slice(0, 6000); },
  songst: function (v) { var t = SONGST.filter(function (x) { return x[0] === aiNorm(v) || aiNorm(x[1]) === aiNorm(v); })[0]; return t ? t[0] : undefined; },
  rep: function (v) { var r = { weekly: 'w', 'every week': 'w', 'every 2 weeks': '2w', biweekly: '2w', monthly: 'm', yearly: 'y', none: '', '': '' }[aiNorm(v)]; return r; },
  pal: function (v) { var p = PALS.filter(function (x) { return aiNorm(x.id) === aiNorm(v) || aiNorm(x.name).indexOf(aiNorm(v)) >= 0; })[0]; return p ? p.id : undefined; },
  mode: function (v) { var n = aiNorm(v); return n.indexOf('dark') >= 0 ? 'dark' : n.indexOf('light') >= 0 ? 'light' : n.indexOf('auto') >= 0 || n.indexOf('device') >= 0 || n.indexOf('match') >= 0 ? 'auto' : undefined; },
  hour: function (v) { var s = aiNorm(v), m = /^(\d{1,2})(?: (\d\d))?(?: ?(am|pm))?$/.exec(s), h = m ? +m[1] : NaN; if (m && m[3] === 'pm' && h < 12) h += 12; if (m && m[3] === 'am' && h === 12) h = 0; return h >= 0 && h <= 23 ? h : undefined; },
  num: function (v) { var n = r2(num(v)); return isFinite(n) && n >= 0 && n <= 100 ? n : undefined; }
});
var AI_KIND_SHOW = { freq: function (v) { return v === 'y' ? 'yearly' : 'monthly'; }, month: function (v) { return MONTHS[v - 1] || 'none'; }, acct: function (v) { var a = byId(S.accounts, v); return a ? a.name : 'checking'; }, akind: function (v) { return AI_AKIND_TXT[v] || v; }, long: function (v) { return v ? '“' + String(v).slice(0, 40) + (String(v).length > 40 ? '…' : '') + '”' : 'empty'; }, songst: function (v) { var t = SONGST.filter(function (x) { return x[0] === v; })[0]; return t ? t[1] : 'Idea'; }, rep: function (v) { return { w: 'weekly', '2w': 'every 2 weeks', m: 'monthly', y: 'yearly' }[v] || 'no repeat'; }, pal: function (v) { var p = PALS.filter(function (x) { return x.id === v; })[0]; return p ? p.name : v; }, mode: function (v) { return { dark: 'dark', light: 'light', auto: 'match device' }[v] || v; }, hour: function (v) { return (v % 12 || 12) + ':00 ' + (v < 12 ? 'AM' : 'PM'); }, num: function (v) { return String(v); } };
var _aiShow30 = aiShow;
aiShow = function (kind, v) { if (AI_KIND_SHOW[kind] && !(v === '' || v == null) ) return AI_KIND_SHOW[kind](v); if (kind === 'acct' && (v === '' || v == null)) return 'checking'; return _aiShow30(kind, v); };
function aiBal(kind) { return { get: function (x) { return kind === 'card' ? cardBal(x) : acctBal(x.id); }, set: function (x, v) { setTodayBal(kind === 'card' ? 'card' : 'acct', x.id, v); } }; }
var AI_REM = function (k) { return { get: function () { var r = S.profile.remind || {}; return k === 'on' ? r.on !== false : k === 'day' ? (r.day == null ? 0 : +r.day) : (r.hour == null ? 9 : +r.hour); }, set: function (x, v) { S.profile.remind = Object.assign({ on: true, day: 0, hour: 9 }, S.profile.remind || {}); S.profile.remind[k] = v; } }; };
Object.assign(AIT.bill.f, { every: ['freq', 'freq'], month: ['month', 'month'] });
Object.assign(AIT.income.f, { every: ['freq', 'freq'], month: ['month', 'month'], into: ['to', 'acct'] });
Object.assign(AIT.goal.f, { saved: ['manual', 'money'], owed: ['manual', 'money'] });
Object.assign(AIT.card.f, { balance: ['bal', 'money', aiBal('card')] });
Object.assign(AIT.account.f, { balance: ['bal', 'money', aiBal('acct')], type: ['kind', 'akind'] });
Object.assign(AIT.setting.f, { name: ['name', 'text', { get: function () { return S.profile.name || ''; }, set: function (x, v) { S.profile.name = v; } }], funPercent: ['funPct', 'num', { get: function () { return S.profile.funPct == null ? 10 : +S.profile.funPct; }, set: function (x, v) { S.profile.funPct = v; } }], reminderEmail: ['remind', 'bool', AI_REM('on')], reminderDay: ['remind', 'wday', AI_REM('day')], reminderHour: ['remind', 'hour', AI_REM('hour')],
  color: ['pal', 'pal', { get: function () { return UI.pal; }, set: function (x, v) { setLook(v, null); } }], mode: ['mode', 'mode', { get: function () { return UI.mode; }, set: function (x, v) { setLook(null, v); } }] });
Object.assign(AIT.purchase.f, { notSpending: ['', 'bool', { get: function () { return false; }, set: function (x, v) { if (!v) return; S.txns = (S.txns || []).filter(function (y) { return y !== x; }); toMove(x, 'invest'); } }] });
Object.assign(AIT.plan.f, { repeat: ['rep', 'rep'] });
Object.assign(AIT.song.f, { status: ['status', 'songst'], lyrics: ['lyrics', 'long'] });
AIT.song.after = function (x) { x.by = SH.cfg.me; try { songMark(x, 'edited it with Ask Tally'); } catch (e) {} };
Object.assign(AIT, {
  oneTime: { list: onceList, f: { name: ['name', 'text'], amount: ['amount', 'money'], date: ['date', 'date'], note: ['note', 'note'], from: ['payer', 'payer'], into: ['to', 'acct'] }, del: function (x) { S.oneoffs = onceList().filter(function (y) { return y !== x; }); } },
  idea: { list: function () { return S.ideas; }, key: 'text', f: { text: ['text', 'text'], worth: ['diff', 'note'], done: ['done', 'bool'] }, del: function (x) { S.ideas = S.ideas.filter(function (y) { return y !== x; }); } },
  ticker: { list: function () { return S.watch; }, key: 'sym', f: { label: ['label', 'note'] }, del: function (x) { S.watch = S.watch.filter(function (y) { return y !== x; }); } },
  topic: { list: function () { return S.topics.map(function (t) { return { name: t }; }); }, f: {}, del: function (x) { S.topics = S.topics.filter(function (t) { return t !== x.name; }); } },
  sharedBill: { tog: 'bills', f: { name: ['name', 'text'], amount: ['amt', 'money'], day: ['day', 'day'] } },
  sharedGoal: { tog: 'goals', f: { name: ['name', 'text'], target: ['target', 'money'], targetDate: ['due', 'date'] } },
  sharedExpense: { tog: 'exp', key: 'note', f: { what: ['note', 'text'], amount: ['amt', 'money'], date: ['date', 'date'], category: ['cat', 'cat'] } }
});
var AI_WHAT = { oneTime: 'one-time', sharedBill: 'shared bill', sharedGoal: 'shared goal', sharedExpense: 'shared expense', topic: 'news topic' };
aiTarget = function (a) {
  var T = a && Object.prototype.hasOwnProperty.call(AIT, a.what) ? AIT[a.what] : null; if (!T) return null;
  if (T.one) return { T: T, x: T.one(), name: T.label() };
  if (T.tog) { if (!aiTogOK()) return { err: 'Set up Together first.' }; var l = shLive(T.tog), x = aiFind(l, a.name, T.key || 'name'); return x ? { T: T, x: x, name: x[T.key || 'name'] } : { err: 'Couldn’t find “' + (a.name || '') + '”.' }; }
  if (a.what === 'purchase') {
    var m = a.match || {}, amt = num(m.amount), cand = (S.txns || []).filter(function (t) { return !t.backOf && (!m.date || Math.abs(daysBetween(m.date, t.date)) <= 1) && (!(amt > 0) || Math.abs(+t.amt - amt) < 0.01) && (!m.place || aiNorm(spMerchant(t)).indexOf(aiNorm(m.place)) >= 0 || aiNorm(m.place).indexOf(aiNorm(spMerchant(t))) >= 0); });
    if (cand.length !== 1) return { err: cand.length ? 'More than one purchase matches. Tap it in Spending to change it.' : 'Couldn’t find that purchase.' };
    return { T: T, x: cand[0], name: spMerchant(cand[0]) + ' ' + money(+cand[0].amt, 1) + ' on ' + shortDate(cand[0].date) };
  }
  var key = T.key || 'name', x2 = aiFind(T.list(), a.name, key); return x2 ? { T: T, x: x2, name: x2[key] } : { err: 'Couldn’t find “' + (a.name || '') + '”.' };
};
aiPlan = function (a) {
  if (!a || !Object.prototype.hasOwnProperty.call(AIT, a.what)) return { err: 'Not something Tally can change.' };
  var t = aiTarget(a); if (!t || t.err) return t || { err: 'Couldn’t find it.' };
  var what = AI_WHAT[a.what] || a.what;
  if (a.type === 'remove') {
    if (t.T.one) return { err: 'That can’t be removed.' };
    if (a.what === 'purchase' && t.x.ext) return { err: 'Purchases from your bank can’t be deleted. Change the category, or mark it as not spending.' };
    return { label: 'Remove ' + what + ': ' + t.name, apply: function () {
      if (t.T.del) { t.T.del(t.x); return; }
      if (t.T.tog) { t.x.del = true; shTouch(t.T.tog, t.x); return; }
      if (a.what === 'card') { t.x.off = true; return; } if (a.what === 'account') { t.x.closed = true; t.x.closedAt = today(); return; }
      var L = { bill: 'bills', income: 'incomes', goal: 'goals', purchase: 'txns' }[a.what]; if (L) S[L] = S[L].filter(function (y) { return y !== t.x; });
    } };
  }
  var set = a.set || {}, ch = [], parts = [];
  Object.keys(set).forEach(function (k) {
    var spec = Object.prototype.hasOwnProperty.call(t.T.f, k) ? t.T.f[k] : null; if (!spec || !Object.prototype.hasOwnProperty.call(AIF, spec[1])) return; var v = AIF[spec[1]](set[k]); if (v === undefined) return;
    if (a.what === 'purchase' && t.x.ext && (k === 'amount' || k === 'date')) return; /* the bank's numbers stay */
    var o = spec[2] || {}, cur = o.get ? o.get(t.x) : aiCur(a, t, k, spec); if (String(cur == null ? '' : cur) === String(v)) return;
    ch.push({ k: k, spec: spec, v: v });
    if (k === 'notSpending') { parts.push('not spending (moves it to investing/transfers)'); return; }
    parts.push((a.what === 'pay' && k === 'amount' ? '' : (AI_NAMES[k] || k.replace(/([A-Z])/g, ' $1').toLowerCase()) + ' ') + aiShow(spec[1], cur) + ' → ' + aiShow(spec[1], v) + (a.what === 'pay' && k === 'amount' ? ' per paycheck' : '') + (k === 'balance' && bankFed((a.what === 'card' ? 'c:' : 'a:') + t.x.id) ? ' (your bank’s next update replaces it)' : ''));
  });
  if (!ch.length) return { err: 'Nothing to change: it’s already set that way.' };
  return { label: 'Change ' + (a.what === 'setting' ? 'settings' : a.what === 'pay' ? 'pay' : what + ' “' + t.name + '”') + ': ' + parts.join('; '), apply: function () {
    ch.forEach(function (c) {
      var x = t.x, o = c.spec[2] || {}; if (o.set) { o.set(x, c.v); return; }
      if (a.what === 'pay' && c.k === 'autoSavePercent') { if (!c.v) x.auto = null; else { var to = x.auto && x.auto.to || ((S.accounts.filter(function (z) { return !z.closed && z.kind === 'save'; })[0]) || {}).id; if (to) x.auto = { pct: c.v, to: to }; } return; }
      if (a.what === 'setting' && (c.k === 'forecastWeeklySpend' || c.k === 'spendingLimitPerWeek' || c.k === 'weekStartsOn')) { if (c.k === 'forecastWeeklySpend') S.profile.fc = { week: c.v || '' }; else if (c.k === 'spendingLimitPerWeek') S.profile.limit = Object.assign({}, S.profile.limit || {}, { week: c.v || '' }); else S.profile.weekStart = c.v; return; }
      x[c.spec[0]] = c.v;
      if (a.what === 'bill' && (c.k === 'starts' || c.k === 'lastPayment') && !c.v) delete x[c.spec[0]];
      if ((a.what === 'bill' || a.what === 'income') && c.k === 'every') { delete x.n; delete x.unit; if (!x.day) x.day = x.next ? parseD(x.next).getDate() : 1; delete x.next; if (c.v === 'y' && !x.month) x.month = parseD(today()).getMonth() + 1; if (c.v === 'm') x.month = ''; }
    });
    if (t.T.tog) shTouch(t.T.tog, t.x); if (t.T.after) t.T.after(t.x);
  } };
};
function aiPerson(v) { var n = aiNorm(v), th = shThem(); return !n || n === 'me' || n === 'i' || n === aiNorm(shMe().name) ? SH.cfg.me : n === 'partner' || n === 'them' || n === aiNorm(th.name) ? th.id : undefined; }
function aiSplit(v) { if (v && typeof v === 'object' && +v.yourSharePercent >= 0) return { split: 'pct', pct: Math.max(0, Math.min(100, num(v.yourSharePercent))) }; var n = aiNorm(v); if (!n || n === 'half' || n === '50 50') return { split: 'half', pct: '' }; if (n.indexOf('all') === 0 || n === 'theirs' || n === 'other') return { split: 'other', pct: '' }; return null; }
var _aiAdd30 = aiAddPlan;
aiAddPlan = function (a) {
  var mo = function (ym) { return MONTHS[+ym.slice(5) - 1] + (ym.slice(0, 4) !== today().slice(0, 4) ? ' ' + ym.slice(0, 4) : ''); };
  if (a.type === 'add_once') {
    var amt = AIF.money(a.amount), d = AIF.date(a.date), inn = a.dir === 'in', to = inn && a.into ? AIF.acct(a.into) : '', pay = !inn && a.from ? AIF.payer(a.from) : '';
    if (!a.name || !amt || !d) return { err: 'Needs a name, amount and date.' }; if (to === undefined || pay === undefined) return { err: 'Couldn’t find that account.' };
    return { label: 'Add one-time ' + (inn ? 'income' : 'expense') + ': ' + a.name + ' ' + (inn ? '+' : '−') + money(amt, amt % 1 ? 1 : 0) + ' on ' + shortDate(d) + (pay ? ' from ' + pay : '') + (to ? ' into ' + byId(S.accounts, to).name : ''),
      apply: function () { onceList().push({ id: 'o' + uid(), dir: inn ? 'in' : 'out', name: String(a.name).slice(0, 60), amount: amt, date: d, payer: pay || '', to: to || '', note: String(a.note || '').slice(0, 200) }); } };
  }
  if (a.type === 'month_only') {
    var ym = /^\d{4}-\d\d$/.test(a.month || '') ? a.month : null, v = a.reset ? null : AIF.money(a.amount); if (!ym) return { err: 'Needs the month as YYYY-MM.' }; if (!a.reset && v === undefined) return { err: 'Needs an amount (0 skips it).' };
    if (a.what === 'card') {
      var c = aiFind(S.cards.filter(function (x) { return !x.off; }), a.name); if (!c) return { err: 'Couldn’t find that card.' }; var e = cardDueIn(c, ym); if (!e) return { err: c.name + ' has no due date in ' + mo(ym) + '. Set its due day first.' };
      var before = cardDueAmt(e);
      return { label: a.reset ? 'Put ' + c.name + '’s ' + mo(ym) + ' payment back to normal' : 'Pay ' + money(v, v % 1 ? 1 : 0) + ' on ' + c.name + ' in ' + mo(ym) + ' only (was ' + money(before, 1) + ')', apply: function () { cardPlanSet(c, ym, v); } };
    }
    var b = aiFind(S.bills, a.name); if (!b) return { err: 'Couldn’t find that bill.' }; var usual = billAmtOn(b, ym + '-28');
    return { label: a.reset ? 'Put ' + b.name + ' back to ' + money(usual, 1) + ' in ' + mo(ym) : v === 0 ? 'Skip ' + b.name + ' in ' + mo(ym) + ' only (usually ' + money(usual, 1) + ')' : b.name + ': ' + money(v, 1) + ' in ' + mo(ym) + ' only (usually ' + money(usual, 1) + ')', apply: function () { billOnceSet(b, ym, v); } };
  }
  if (a.type === 'statement') {
    var c2 = aiFind(S.cards.filter(function (x) { return !x.off; }), a.name), ym2 = /^\d{4}-\d\d$/.test(a.month || '') ? a.month : null; if (!c2 || !ym2) return { err: 'Needs the card and the month (YYYY-MM) it’s due.' };
    var bal = a.balance != null ? AIF.money(a.balance) : null, st = { paid: 'paid', partial: 'partial', 'partly paid': 'partial', 'not paid': '', unpaid: '' }[aiNorm(a.status)];
    var bits = []; if (bal != null && bal !== undefined) bits.push('statement ' + money(bal, 1)); if (a.status != null && st !== undefined) bits.push(st === 'paid' ? 'paid' : st === 'partial' ? 'partly paid' : 'not paid yet'); if (!bits.length) return { err: 'Nothing to change on that statement.' };
    return { label: c2.name + ' ' + mo(ym2) + ' statement: ' + bits.join(', '), apply: function () { S.statements[ym2] = S.statements[ym2] || {}; var s = S.statements[ym2][c2.id] || { amt: '', plan: '', st: '' }; if (bal != null && bal !== undefined) s.amt = bal; if (a.status != null && st !== undefined) s.st = st; S.statements[ym2][c2.id] = s; } };
  }
  if (a.type === 'add_income') {
    var ia = AIF.money(a.amount), dy = AIF.day(a.day), yr = AIF.freq(a.freq) === 'y', into = a.into ? AIF.acct(a.into) : ''; if (!a.name || !ia || !dy) return { err: 'Needs a name, amount and day. For money that comes once, use one-time income.' }; if (into === undefined) return { err: 'Couldn’t find that account.' };
    return { label: 'Add income: ' + a.name + ' ' + money(ia) + ' on the ' + ordinal(dy) + (yr ? ' of ' + (MONTHS[(AIF.month(a.month) || 1) - 1]) + ', yearly' : ', monthly') + (into ? ' into ' + byId(S.accounts, into).name : ''), apply: function () { S.incomes = S.incomes || []; S.incomes.push({ id: 'i' + uid(), name: String(a.name).slice(0, 60), amount: ia, freq: yr ? 'y' : 'm', day: dy, month: yr ? AIF.month(a.month) || 1 : '', to: into || '', off: false }); } };
  }
  if (a.type === 'add_card') {
    if (!a.name) return { err: 'Needs a name.' }; var cb = AIF.money(a.balance) || 0;
    return { label: 'Add card: ' + a.name + (a.limit ? ', limit ' + money(num(a.limit)) : '') + (a.dueDay ? ', due the ' + ordinal(AIF.day(a.dueDay) || 1) : '') + (cb ? ', balance ' + money(cb, 1) : ''), apply: function () { var c = { id: 'k' + uid(), name: String(a.name).slice(0, 40), perk: String(a.earns || '').slice(0, 80), use: '', color: '', stmtDay: AIF.day(a.statementClosesDay) || '', dueDay: AIF.day(a.dueDay) || '', limit: AIF.money(a.limit) || '', match: '', off: false, fixedPay: AIF.money(a.fixedMonthlyPayment) || '', rewards: '', runit: '' }; S.cards.push(c); setTodayBal('card', c.id, cb); } };
  }
  if (a.type === 'add_account') {
    var k = AIF.akind(a.type_ || a.kind || a.accountType || 'checking') || 'spend', ab = AIF.money(a.balance); if (!a.name) return { err: 'Needs a name.' };
    return { label: 'Add account: ' + a.name + ' (' + AI_AKIND_TXT[k] + ')' + (ab != null ? ', balance ' + money(ab, 1) : ''), apply: function () { var x = { id: 'a' + uid(), name: String(a.name).slice(0, 40), kind: k, floor: AIF.money(a.cushion) || '', match: '' }; S.accounts.push(x); if (ab != null) setTodayBal('acct', x.id, ab); } };
  }
  if (a.type === 'add_idea') { if (!a.text) return { err: 'Needs the idea.' }; return { label: 'Add idea to try: ' + a.text, apply: function () { S.ideas.push({ id: uid(), text: String(a.text).slice(0, 120), diff: String(a.worth || '').slice(0, 40), done: false }); } }; }
  if (a.type === 'add_topic') { var tp = String(a.text || '').trim(); if (!tp) return { err: 'Needs the topic.' }; return { label: 'Follow news topic: ' + tp, apply: function () { if (S.topics.indexOf(tp) < 0) S.topics.push(tp.slice(0, 60)); } }; }
  if (a.type === 'add_note') {
    var txt = String(a.text || '').trim(); if (!txt) return { err: 'Needs the note.' };
    if (a.on === 'goal' || a.on === 'idea') { var it = aiFind(a.on === 'goal' ? S.goals : S.ideas, a.name, a.on === 'goal' ? 'name' : 'text'); if (!it) return { err: 'Couldn’t find that ' + a.on + '.' }; return { label: 'Add a note to ' + (it.name || it.text) + ': ' + txt.slice(0, 60), apply: function () { S.notes = S.notes || []; S.notes.push({ id: 'n' + uid(), on: a.on + ':' + it.id, at: new Date().toISOString(), text: txt.slice(0, 1000) }); } }; }
    var lk = { song: ['songs', 'title'], todo: ['todo', 'text'], plan: ['plans', 'title'], shopping: ['shop', 'name'], sharedGoal: ['goals', 'name'] }[a.on]; if (!lk) return { err: 'Notes go on a goal, idea, song, to-do, calendar date, shopping item or shared goal.' }; if (!aiTogOK()) return { err: 'Set up Together first.' };
    var ti = aiFind(shLive(lk[0]), a.name, lk[1]); if (!ti) return { err: 'Couldn’t find “' + (a.name || '') + '”.' };
    return { label: 'Add a note to ' + ti[lk[1]] + ': ' + txt.slice(0, 60), apply: function () { shTouch('notes', { id: 'n' + uid(), on: lk[0] + ':' + ti.id, by: SH.cfg.me, at: new Date().toISOString(), text: txt.slice(0, 1000), ttl: String(ti[lk[1]]).slice(0, 40) }); if (lk[0] === 'songs') try { songMark(ti, 'added a note'); shTouch('songs', ti); } catch (e) {} } };
  }
  if (a.type === 'add_song') { if (!aiTogOK()) return { err: 'Set up Together first.' }; if (!a.title) return { err: 'Needs a title.' }; return { label: 'Add song: ' + a.title, apply: function () { shTouch('songs', { id: 's' + uid(), title: String(a.title).slice(0, 80), status: AIF.songst(a.status) || 'idea', lyrics: String(a.lyrics || '').slice(0, 6000), files: [], by: SH.cfg.me, date: today(), last: { by: SH.cfg.me, what: 'started this song', at: new Date().toISOString() } }); } }; }
  if (a.type === 'add_shared_expense' || a.type === 'add_shared_bill') {
    if (!aiTogOK()) return { err: 'Set up Together first.' }; var sa = AIF.money(a.amount), who = aiPerson(a.paidBy), sp = aiSplit(a.split); if (!sa) return { err: 'Needs the amount.' }; if (!who) return { err: 'Who paid: me or ' + shThem().name + '?' }; if (!sp) return { err: 'Split it half, all theirs, or give your share in percent.' };
    var splitTxt = sp.split === 'half' ? 'split 50/50' : sp.split === 'pct' ? 'your share ' + sp.pct + '%' : 'all ' + (who === SH.cfg.me ? shThem().name + '’s' : 'yours');
    if (a.type === 'add_shared_bill') { if (!a.name) return { err: 'Needs a name.' }; return { label: 'Add shared bill: ' + a.name + ' ' + money(sa) + (a.day ? ' on the ' + ordinal(AIF.day(a.day) || 1) : '') + ', paid by ' + shPerson(who).name + ', ' + splitTxt, apply: function () { shTouch('bills', { id: 'b' + uid(), name: String(a.name).slice(0, 60), amt: sa, payer: who, split: sp.split, pct: sp.pct, day: AIF.day(a.day) || '' }); } }; }
    var sd = AIF.date(a.date) || today(), what2 = String(a.what || a.name || '').trim();
    return { label: 'Add shared expense: ' + (what2 || 'Shared') + ' ' + money(sa, 1) + ' on ' + shortDate(sd) + ', paid by ' + shPerson(who).name + ', ' + splitTxt, apply: function () { shTouch('exp', { id: 'e' + uid(), amt: sa, note: what2.slice(0, 60), payer: who, split: sp.split, pct: sp.pct, cat: AIF.cat(a.category) || 'Other', date: sd, bill: '', by: SH.cfg.me }); } };
  }
  if (a.type === 'add_shared_goal') { if (!aiTogOK()) return { err: 'Set up Together first.' }; var tg = AIF.money(a.target); if (!a.name || !tg) return { err: 'Needs a name and target.' }; return { label: 'Add shared goal: ' + a.name + ' ' + money(tg) + (a.due ? ' by ' + shortDate(a.due) : ''), apply: function () { shTouch('goals', { id: 'g' + uid(), name: String(a.name).slice(0, 60), target: tg, due: AIF.date(a.due) || '' }); } }; }
  if (a.type === 'add_contribution') {
    if (!aiTogOK()) return { err: 'Set up Together first.' }; var sg = aiFind(shLive('goals'), a.goal || a.name), ca = AIF.money(a.amount), cw = aiPerson(a.who); if (!sg || !ca) return { err: 'Needs the shared goal and amount.' }; if (!cw) return { err: 'Who put it in?' };
    return { label: 'Add ' + money(ca) + ' to ' + sg.name + ' from ' + shPerson(cw).name, apply: function () { shTouch('contrib', { id: 'c' + uid(), goal: sg.id, who: cw, amt: ca, date: AIF.date(a.date) || today() }); } };
  }
  return _aiAdd30(a);
};
aiAny = function (a) { return a.type === 'edit' || a.type === 'remove' ? aiPlan(a) : aiAddPlan(a); };
/* Tally's own earlier replies go back to it with the buttons they showed, so it knows what it offered and what you tapped */
function askActNote(m) {
  if (m.role !== 'assistant' || !m.actions || !m.actions.length) return '';
  return '\n\n[Change buttons the app showed under this reply: ' + m.actions.map(function (a) { var l = ''; try { l = askActLabel(a); } catch (e) {} return (l || 'one that couldn’t be set up (' + a.type + ')') + (a.done ? ': tapped, done' : ': not tapped'); }).join('; ') + ']';
}
var _ctx30 = aiContext;
aiContext = function () {
  var c = _ctx30(), td = today();
  try {
    c.oneTime = onceList().filter(function (x) { return x.date >= addDays(td, -30); }).map(function (x) { return { name: x.name, direction: x.dir === 'in' ? 'coming in' : 'going out', amount: +x.amount, date: x.date, from: x.payer || undefined, into: x.to ? (byId(S.accounts, x.to) || {}).name : undefined, note: x.note || undefined }; });
    (c.bills || []).forEach(function (b) { var bl = aiFind(S.bills, b.name); if (bl && bl.once) b.thisMonthOnly = bl.once; });
    var evs = eventsBetween(td, addDays(td, 62));
    c.cardPaymentsNext2Months = evs.filter(function (e) { return e.type === 'due'; }).map(function (e) { var st = (S.statements[e.ym] || {})[e.card] || null, inf = cardDueInfo(e); return { card: (byId(S.cards, e.card) || {}).name, due: e.date, month: e.ym, paying: inf.amt, howWorkedOut: { fixed: 'fixed monthly payment', closed: 'estimate from the closed statement', balance: 'estimate: what is left on the card', none: 'nothing owed' }[inf.why] || (st && st.plan !== '' && st.plan != null ? 'planned amount for this month' : 'statement'), statementBalance: st && st.amt !== '' ? +st.amt : undefined, status: st ? st.st || 'not paid' : undefined }; });
    c.upcomingNext2Months = evs.filter(function (e) { return e.type === 'bill' || e.type === 'inc'; }).map(function (e) { return { date: e.date, what: e.title, amount: e.type === 'inc' ? e.amt : -e.amt, kind: e.once ? 'one-time' : e.type === 'inc' ? 'other income' : 'bill', thisMonthOnly: e.onceAmt ? 'usually ' + e.was : undefined }; });
    c.accounts.forEach(function (a) { var x = aiFind(S.accounts.filter(function (y) { return !y.closed; }), a.name); if (x && a.bankLinked == null) a.bankLinked = !!bankFed('a:' + x.id); });
    c.settings = Object.assign(c.settings || {}, { name: S.profile.name, funPercent: S.profile.funPct == null ? 10 : +S.profile.funPct, reminderEmail: (S.profile.remind || {}).on !== false, reminderDay: DOW[+((S.profile.remind || {}).day || 0)], reminderHour: (S.profile.remind || {}).hour == null ? 9 : +S.profile.remind.hour, color: UI.pal, mode: UI.mode });
    c.ideasToTry = S.ideas.map(function (i) { return { text: i.text, worth: i.diff || undefined, done: !!i.done }; });
    c.newsTopics = S.topics.slice();
    if (c.together && aiTogOK()) { c.together.sharedGoals = shLive('goals').map(function (g) { return { name: g.name, target: +g.target, targetDate: g.due || '', saved: sumAmt(shLive('contrib').filter(function (x) { return x.goal === g.id; })) }; }); c.together.recentSharedExpenses = shLive('exp').slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 15).map(function (x) { return { what: x.note, amount: +x.amt, date: x.date, paidBy: shPerson(x.payer).name }; }); c.together.comingUp = shLive('plans').filter(function (x) { return x.date >= td; }).slice(0, 12).map(function (x) { return x.date + ' ' + x.title + (x.rep ? ' (repeats)' : ''); }); c.together.songs = shLive('songs').map(function (s) { return { title: s.title, status: songStatus(s), takes: (s.files || []).length, hasLyrics: !!(s.lyrics || '').trim() }; }); c.together.todos = shLive('todo').filter(function (x) { return !x.done; }).map(function (x) { return x.text + (x.due ? ' (by ' + x.due + ')' : ''); }); }
  } catch (e) {}
  return c;
};


/* ---------- checking forecast you can scroll: starts on today, loads further out as you scroll (up to 2 years) ----------
   Same forecast() as everything else. The scale fits the stretch on screen. Past the first card payment Tally
   can't know yet (its statement hasn't closed), the chart is shaded: card payments aren't counted from there. */
var FCV = { n: 120, max: 730, scroll: 0, key: '', f: null, unc: null, pick: null };
/* the first day a card payment is a guess (its statement hasn't closed and the card has no set payment), or null */
function fcUncFrom(f) {
  var td = today(), unc = null;
  f.days.forEach(function (x) { if (unc) return; x.ev.forEach(function (e) {
    if (unc || e.type !== 'due') return; var c = byId(S.cards, e.card); if (!c || +c.fixedPay) return;
    var cl = cardLastClose(c, addDays(x.d, -1)); if (!cl || cl >= td) unc = x.d;
  }); });
  return unc;
}
function fcvPx() { return window.innerWidth < 560 ? 10 : 12; }
function fcvData() {
  var key = (S.updatedAt || '') + '|' + today() + '|' + FCV.n;
  if (FCV.key !== key) {
    FCV.f = forecast(FCV.n); FCV.key = key; FCV.unc = fcUncFrom(FCV.f);
  }
  return FCV.f;
}
/* what happens on a picked day, from the same forecast */
function fcvDay(x) {
  /* card payments in day.ev are copies with no date: use their stored amount; bills paid by card or already paid don't leave checking */
  var amt = function (e) { return e.type === 'due' ? +(e.date ? cardDueAmt(e) : e.amt) || 0 : +e.amt || 0; };
  var bits = (x.ev || []).filter(function (e) { return e.type !== 'stmt' && amt(e) && !(e.type === 'bill' && (billOnCard(e) || billPaidAhead(e))); })
    .map(function (e) { return esc(e.title.replace(' payment due', ' payment')) + (e.type === 'bill' && billFromSave(e) ? ' (from savings)' : '') + ' ' + (e.type === 'inc' || e.type === 'pay' ? '+' : '−') + money(amt(e)); });
  return bits.length ? '<br><span class="muted">' + bits.join(' · ') + '</span>' : '';
}
function fcvHtml() {
  FCV.key = ''; /* recalculate on every render: bank data or settings may have changed */
  return '<div class="fcv" role="img" aria-label="Projected checking balance. Scroll right to see further ahead."><svg class="fcv-y" aria-hidden="true"></svg><div class="fcv-sc" id="fcvsc"><svg class="fcv-p" aria-hidden="true"></svg></div></div>' +
    '<div class="fcv-read small" id="fcvread" aria-live="polite"></div>';
}
function fcvInit() {
  var sc = document.getElementById('fcvsc'); if (!sc) return;
  fcvData(); if (FCV.mid == null || FCV.span == null) fcvFit(true); fcvDraw(); sc.scrollLeft = FCV.scroll || 0; fcvDraw();
  var raf = 0, redraw = function () { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; fcvMore(sc); fcvDraw(); }); };
  sc.addEventListener('scroll', function () { FCV.scroll = sc.scrollLeft; redraw(); }, { passive: true });
  /* drag in any direction: left/right moves through time, up/down moves the balance range. A quick tap picks a day. */
  var drag = null, glide = 0;
  sc.addEventListener('pointerdown', function (ev) {
    if (ev.button > 0) return; cancelAnimationFrame(glide);
    drag = { x: ev.clientX, y: ev.clientY, sl: sc.scrollLeft, mid: FCV.mid, moved: 0, vx: 0, vy: 0, t: performance.now(), lx: ev.clientX, ly: ev.clientY };
    try { sc.setPointerCapture(ev.pointerId); } catch (e) {}
  });
  sc.addEventListener('pointermove', function (ev) {
    if (!drag) return; var dx = ev.clientX - drag.x, dy = ev.clientY - drag.y, now = performance.now(), dt = Math.max(1, now - drag.t);
    drag.moved = Math.max(drag.moved, Math.abs(dx) + Math.abs(dy));
    drag.vx = (ev.clientX - drag.lx) / dt; drag.vy = (ev.clientY - drag.ly) / dt; drag.lx = ev.clientX; drag.ly = ev.clientY; drag.t = now;
    sc.scrollLeft = drag.sl - dx; FCV.mid = drag.mid + dy * fcvPerPx(); FCV.scroll = sc.scrollLeft; redraw();
  });
  var end = function (ev) {
    if (!drag) return; var d = drag; drag = null;
    if (d.moved < 6) { var r = sc.getBoundingClientRect(), i = Math.round((ev.clientX - r.left + sc.scrollLeft - 6) / fcvPx()); FCV.pick = Math.max(0, Math.min(FCV.f.days.length - 1, i)); fcvDraw(); return; }
    var cl = function (v) { return Math.max(-1.2, Math.min(1.2, v)); }, vx = cl(d.vx), vy = cl(d.vy), last = performance.now();
    if (last - d.t > 80) return; /* finger stopped before lifting: no glide */
    (function step() { var now = performance.now(), dt = now - last; last = now; vx *= Math.pow(0.9, dt / 16); vy *= Math.pow(0.9, dt / 16);
      if (Math.abs(vx) < 0.02 && Math.abs(vy) < 0.02) return;
      sc.scrollLeft -= vx * dt; FCV.mid += vy * dt * fcvPerPx(); FCV.scroll = sc.scrollLeft; redraw(); glide = requestAnimationFrame(step); })();
  };
  sc.addEventListener('pointerup', end); sc.addEventListener('pointercancel', function () { drag = null; });
  /* trackpad and mouse wheel: sideways scrolls through time, shift or a plain wheel over the chart moves the range */
  sc.addEventListener('wheel', function (ev) { var hx = Math.abs(ev.deltaX) > Math.abs(ev.deltaY); if (!hx && !ev.shiftKey) return; ev.preventDefault(); sc.scrollLeft += hx ? ev.deltaX : ev.deltaY; FCV.scroll = sc.scrollLeft; redraw(); }, { passive: false });
}
/* the balance range on screen: fixed size, moved by dragging; Fit sets it to what's in view */
var FCV_H = 190, FCV_T = 22, FCV_B = 24;
function fcvPerPx() { return FCV.span / (FCV_H - FCV_T - FCV_B); }
function fcvFit(first) {
  var sc = document.getElementById('fcvsc'), days = FCV.f.days, px = fcvPx(), fl = floorOf('spend') || 0;
  var i0 = sc ? Math.max(0, Math.floor(sc.scrollLeft / px)) : 0, i1 = Math.min(days.length - 1, i0 + Math.ceil(((sc && sc.clientWidth) || 300) / px) + (first ? 5 : 0));
  var ys = days.slice(i0, i1 + 1).map(function (x) { return x.chk; }).concat([0, fl]), lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys);
  var span = Math.max(500, (hi - lo) * 1.15); FCV.span = span; FCV.mid = (hi + lo) / 2;
}
ACT.fcvFit = function () { fcvFit(); fcvDraw(); };
function fcvMore(sc) { var px = fcvPx(); if (FCV.n < FCV.max && sc.scrollLeft + sc.clientWidth > FCV.n * px - 300) { FCV.n = Math.min(FCV.max, FCV.n + 120); fcvData(); } }
function fcvDraw() {
  var sc = document.getElementById('fcvsc'); if (!sc || !FCV.f) return;
  var days = FCV.f.days, px = fcvPx(), H = FCV_H, T = FCV_T, B = FCV_B, pad = 6, Wd = days.length * px + pad * 2, fl = floorOf('spend') || 0;
  var i0 = Math.max(0, Math.floor(sc.scrollLeft / px)), i1 = Math.min(days.length - 1, Math.ceil((sc.scrollLeft + (sc.clientWidth || 300)) / px));
  var vis = days.slice(i0, i1 + 1), lo = FCV.mid - FCV.span / 2, hi = FCV.mid + FCV.span / 2, step = niceStep(FCV.span, 4);
  var X = function (i) { return pad + i * px; }, Y = function (v) { return T + (1 - (v - lo) / (hi - lo)) * (H - T - B); };
  var g = '', yl = '';
  for (var v = Math.ceil(lo / step) * step; v <= hi + 0.01; v += step) { g += '<line x1="0" x2="' + Wd + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '"/>'; if (Y(v) >= T - 1 && Y(v) <= H - B + 1) yl += '<text x="38" y="' + (Y(v) + 4).toFixed(1) + '" text-anchor="end">' + moneyK(v) + '</text>'; }
  var xl = '', mlines = '';
  days.forEach(function (x, i) {
    var d = parseD(x.d);
    if (i % 7 === 0) xl += '<text x="' + X(i).toFixed(1) + '" y="' + (H - 7) + '" text-anchor="' + (i ? 'middle' : 'start') + '">' + (i ? MON[d.getMonth()] + ' ' + d.getDate() : 'Today') + '</text>';
    if (i && d.getDate() === 1) mlines += '<line class="fcv-m" x1="' + X(i).toFixed(1) + '" x2="' + X(i).toFixed(1) + '" y1="' + T + '" y2="' + (H - B) + '"/><text class="fcv-ml" x="' + (X(i) + 3).toFixed(1) + '" y="' + (T - 8) + '">' + MONTHS[d.getMonth()] + (d.getMonth() === 0 ? ' ' + d.getFullYear() : '') + '</text>';
  });
  var unc = '', ui = FCV.unc ? daysBetween(days[0].d, FCV.unc) : -1;
  if (ui > 0) unc = '<rect class="fcv-unc" x="' + X(ui).toFixed(1) + '" y="' + T + '" width="' + (Wd - X(ui)).toFixed(1) + '" height="' + (H - T - B) + '"/><text class="fcv-ul" x="' + (X(ui) + 4).toFixed(1) + '" y="' + (T + 13) + '">Card payments from here are guesses</text>';
  var path = days.map(function (x, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(x.chk).toFixed(1); }).join('');
  var zero = lo < 0 ? '<line class="fcv-zero" x1="0" x2="' + Wd + '" y1="' + Y(0).toFixed(1) + '" y2="' + Y(0).toFixed(1) + '"/>' : '';
  var cush = fl > 0 ? '<line class="fcv-zero" x1="0" x2="' + Wd + '" y1="' + Y(fl).toFixed(1) + '" y2="' + Y(fl).toFixed(1) + '"/>' : '';
  var vl = vis.reduce(function (m, x) { return !m || x.chk < m.chk ? x : m; }, null), vli = days.indexOf(vl);
  var lowDot = '<circle cx="' + X(vli).toFixed(1) + '" cy="' + Y(vl.chk).toFixed(1) + '" r="5" class="fcv-dot"/><text class="mlab" x="' + Math.max(X(i0) + 4, Math.min(X(i1) - 4, X(vli))).toFixed(1) + '" y="' + (Y(vl.chk) < H - B - 22 ? Y(vl.chk) + 20 : Y(vl.chk) - 11).toFixed(1) + '" text-anchor="' + (vli - i0 < 6 ? 'start' : i1 - vli < 6 ? 'end' : 'middle') + '">Low ' + money(vl.chk) + ' · ' + shortDate(vl.d) + '</text>';
  var pk = FCV.pick != null && days[FCV.pick] ? '<line class="fcv-pick" x1="' + X(FCV.pick).toFixed(1) + '" x2="' + X(FCV.pick).toFixed(1) + '" y1="' + T + '" y2="' + (H - B) + '"/><circle cx="' + X(FCV.pick).toFixed(1) + '" cy="' + Y(days[FCV.pick].chk).toFixed(1) + '" r="4" class="fcv-pd"/>' : '';
  var p = sc.querySelector('svg'); p.setAttribute('width', Wd); p.setAttribute('height', H); p.setAttribute('viewBox', '0 0 ' + Wd + ' ' + H);
  p.innerHTML = '<defs><clipPath id="fcvclip"><rect x="0" y="' + T + '" width="' + Wd + '" height="' + (H - T - B) + '"/></clipPath></defs><g class="grid">' + g + '</g>' + unc + mlines + '<g clip-path="url(#fcvclip)">' + zero + cush + '<path class="ln" d="' + path + '"/>' + lowDot + pk + '</g>' + xl;
  var y = sc.parentNode.querySelector('.fcv-y'); y.setAttribute('width', 42); y.setAttribute('height', H); y.setAttribute('viewBox', '0 0 42 ' + H); y.innerHTML = yl;
  var rd = document.getElementById('fcvread'), a = days[i0], b = days[i1], pd = FCV.pick != null ? days[FCV.pick] : null;
  if (rd) rd.innerHTML = (pd ? '<b>' + esc(dowDate(pd.d)) + ':</b> ' + money(pd.chk) + ' · ' : '') + esc(shortDate(a.d)) + '–' + esc(shortDate(b.d)) + ': low <b>' + money(vl.chk) + '</b> on ' + esc(shortDate(vl.d)) + ', ends at ' + money(b.chk) + (FCV.unc && b.d > FCV.unc ? ' <span class="muted">· Card payments after ' + esc(shortDate(FCV.unc)) + ' only cover what’s on your cards today. New card spending isn’t counted, so this runs high.</span>' : '') + (i0 === 0 && !pd ? ' <span class="muted">· Drag the chart any direction. Tap a day for what’s happening.</span>' : '') + (pd ? fcvDay(pd) : '') + ' <button class="linkbtn" data-act="fcvFit">Fit</button>';
}


/* ---------- send a take to a friend, and trim a take ----------
   Share opens the phone's share sheet with the audio file itself (Messages, AirDrop, email), so the friend
   needs no app or link. Phones only open that sheet straight from a tap, so the first tap gets the file
   ready and the second tap (Send) shares it. Where a browser can't share files, it downloads instead.
   Trim makes a new take from the part you keep (MP3); the original stays as it is. */
var SHARE = {}, TRIM = null;
function takeFileName(f, ext) {
  var s = songById(SONG), base = ((s ? s.title + ' - ' : '') + (f.label || String(f.name).replace(/\.[a-z0-9]+$/i, ''))).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) || 'Take';
  return base + '.' + (ext || (String(f.name).split('.').pop() || 'mp3').toLowerCase());
}
function takeBlob(f, prog) {
  var c = takeCache(f.path); if (c) { c.at = Date.now(); return Promise.resolve(c.b); }
  return takeLink(f).then(function (u) { return fetch(u); }).then(function (r) {
    if (!r.ok) throw new Error('Couldn’t get the audio (' + r.status + ')');
    var n = +r.headers.get('content-length') || +f.size || 0, type = (r.headers.get('content-type') || f.type || '').split(';')[0];
    if (!prog || !r.body || !r.body.getReader || !n) return r.blob();
    var rd = r.body.getReader(), parts = [], got = 0, last = -1;
    return (function pump() { return rd.read().then(function (x) { if (x.done) return new Blob(parts, { type: type }); parts.push(x.value); got += x.value.length; var p = Math.min(99, Math.floor(got / n * 100)); if (p !== last) { last = p; prog(p); } return pump(); }); })();
  }).then(function (b) { if (!b.size) throw new Error('That audio file is empty'); takeCache(f.path, b); return b; });
}
function shareFile(file, title) {
  var ok = false; try { ok = !!(navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) {}
  if (ok) { navigator.share({ files: [file], title: title }).catch(function (e) { if (e && e.name !== 'AbortError') toast('Couldn’t open sharing: ' + (e.message || e.name)); }); return; }
  var u = URL.createObjectURL(file), a = document.createElement('a'); a.href = u; a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
  toast('This browser can’t share files, so it downloaded instead. Send it from your downloads.');
}
ACT.takeShare = function (d, el) {
  var f = takeById(d.id); if (!f) return;
  if (SHARE[f.id]) { shareFile(SHARE[f.id], f.label || f.name); return; }
  if (el) { el.disabled = true; el.textContent = 'Getting it ready…'; }
  takeBlob(f).then(function (b) {
    var ext = (String(f.name).split('.').pop() || '').toLowerCase(), type = b.type && /^audio\//.test(b.type) ? b.type : AUDIOTYPE[ext] || 'audio/mpeg';
    SHARE[f.id] = new File([b], takeFileName(f), { type: type }); render._keep = true; render(); toast('Ready. Tap Send.');
  }).catch(function (e) { if (el) { el.disabled = false; el.textContent = 'Share'; } toast(e.message || 'Couldn’t get the audio'); });
};
/* trim */
function tmTime(s) { s = Math.max(0, s); var m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); }
ACT.takeTrim = function (d) {
  var f = takeById(d.id); if (!f) return; trimStop(); TRIM = { f: f, sid: SONG, st: 'loading' }; trimPaint();
  var t = TRIM, AC = window.AudioContext || window.webkitAudioContext;
  Promise.all([takeBlob(f).then(function (b) { return b.arrayBuffer(); }), lameLoad()]).then(function (r) {
    var ctx = new AC(); return new Promise(function (res, rej) { ctx.decodeAudioData(r[0], res, function () { rej(new Error('Couldn’t read that audio')); }); }).then(function (buf) { try { ctx.close(); } catch (e) {} return buf; });
  }).then(function (buf) {
    if (TRIM !== t) return; t.buf = buf; t.a = 0; t.b = buf.duration; t.st = 'ready';
    var N = 160, ch = buf.getChannelData(0), ch2 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : null, per = Math.max(1, Math.floor(ch.length / N)), pk = [], mx = 0;
    for (var i = 0; i < N; i++) { var m = 0; for (var j = i * per, e = Math.min(ch.length, j + per); j < e; j += 16) { var v = Math.abs(ch[j]); if (ch2) v = Math.max(v, Math.abs(ch2[j])); if (v > m) m = v; } pk.push(m); if (m > mx) mx = m; }
    t.peaks = pk.map(function (v) { return mx ? v / mx : 0; }); trimPaint();
  }).catch(function (e) { if (TRIM === t) { t.st = 'err'; t.err = e.message; trimPaint(); } });
};
function trimWave() {
  var t = TRIM, W = 320, H = 72, n = t.peaks.length, bw = W / n, d = t.buf.duration;
  var bars = t.peaks.map(function (v, i) { var h = Math.max(2, v * (H - 6)); return '<rect x="' + (i * bw + 0.5).toFixed(1) + '" y="' + ((H - h) / 2).toFixed(1) + '" width="' + Math.max(1, bw - 1).toFixed(1) + '" height="' + h.toFixed(1) + '" rx="1"/>'; }).join('');
  return '<svg class="trimwave" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true"><g class="tw-bars">' + bars + '</g><rect class="tw-cut" id="tw_l" x="0" y="0" width="' + (t.a / d * W).toFixed(1) + '" height="' + H + '"/><rect class="tw-cut" id="tw_r" x="' + (t.b / d * W).toFixed(1) + '" y="0" width="' + ((1 - t.b / d) * W).toFixed(1) + '" height="' + H + '"/><line class="tw-ph" id="tw_ph" x1="-5" x2="-5" y1="0" y2="' + H + '"/></svg>';
}
var TRIMP = false; /* true while the trim sheet redraws itself, so that isn't taken as closing it */
function trimPaint() { TRIMP = true; try { trimPaint0(); } finally { TRIMP = false; } }
function trimPaint0() {
  var t = TRIM; if (!t) return; var f = t.f, h = sxHead('Trim: ' + (f.label || f.name));
  if (t.st === 'loading') { sheet(h + TP.loading('Loading the audio…')); return; }
  if (t.st === 'err') { sheet(h + '<div class="tp-err">' + esc(t.err || 'Couldn’t load it') + '</div>'); return; }
  var d = t.buf.duration, step = d > 600 ? 0.5 : 0.1;
  sheet(h + '<p class="small muted" style="margin-top:0">Drag the start and end to cut time off the beginning or end. This makes a new take; the original stays.</p>' + trimWave() +
    '<div class="trimrow"><label class="tp-label" for="tr_a">Start <b id="tr_at">' + tmTime(t.a) + '</b></label><input type="range" id="tr_a" min="0" max="' + d.toFixed(2) + '" step="' + step + '" value="' + t.a.toFixed(2) + '"></div>' +
    '<div class="trimrow"><label class="tp-label" for="tr_b">End <b id="tr_bt">' + tmTime(t.b) + '</b></label><input type="range" id="tr_b" min="0" max="' + d.toFixed(2) + '" step="' + step + '" value="' + t.b.toFixed(2) + '"></div>' +
    '<p class="small" id="tr_len">Keeps <b>' + tmTime(t.b - t.a) + '</b> of ' + tmTime(d) + '.</p>' +
    '<div class="flex" style="gap:8px;flex-wrap:wrap"><button class="tp-btn tp-ghost tp-sm" data-act="trimPlay" data-a="all">' + (t.playing === 'all' ? '■ Stop' : '▶ Play the cut') + '</button><button class="tp-btn tp-ghost tp-sm" data-act="trimPlay" data-a="start">' + (t.playing === 'start' ? '■ Stop' : '▶ First 3 sec') + '</button><button class="tp-btn tp-ghost tp-sm" data-act="trimPlay" data-a="end">' + (t.playing === 'end' ? '■ Stop' : '▶ Last 3 sec') + '</button></div>' +
    '<div id="tr_msg" class="small muted" style="min-height:1.4em;margin-top:8px">' + esc(t.msg || '') + '</div>' +
    '<div class="acts"><button class="tp-btn tp-ghost" data-act="trimSend"' + (t.busy ? ' disabled' : '') + '>' + (t.file && t.fileKey === trimKey() ? 'Send' : 'Send the cut') + '</button><button class="tp-btn" data-act="trimSave"' + (t.busy ? ' disabled' : '') + '>Save as new take</button></div>');
}
function trimKey() { return TRIM ? TRIM.a.toFixed(2) + '-' + TRIM.b.toFixed(2) : ''; }
document.addEventListener('input', function (e) {
  if (!TRIM || !TRIM.buf || !e.target || (e.target.id !== 'tr_a' && e.target.id !== 'tr_b')) return;
  var t = TRIM, d = t.buf.duration, v = +e.target.value;
  if (e.target.id === 'tr_a') { t.a = Math.min(v, t.b - 0.5); if (t.a < 0) t.a = 0; if (+e.target.value !== t.a) e.target.value = t.a; }
  else { t.b = Math.max(v, t.a + 0.5); if (t.b > d) t.b = d; if (+e.target.value !== t.b) e.target.value = t.b; }
  var W = 320, l = document.getElementById('tw_l'), r = document.getElementById('tw_r');
  if (l) l.setAttribute('width', (t.a / d * W).toFixed(1)); if (r) { r.setAttribute('x', (t.b / d * W).toFixed(1)); r.setAttribute('width', ((1 - t.b / d) * W).toFixed(1)); }
  var at = document.getElementById('tr_at'), bt = document.getElementById('tr_bt'), ln = document.getElementById('tr_len');
  if (at) at.textContent = tmTime(t.a); if (bt) bt.textContent = tmTime(t.b); if (ln) ln.innerHTML = 'Keeps <b>' + tmTime(t.b - t.a) + '</b> of ' + tmTime(d) + '.';
  if (t.file && t.fileKey !== trimKey()) { var sb = document.querySelector('[data-act="trimSend"]'); if (sb) sb.textContent = 'Send the cut'; }
});
function trimStop() {
  var t = TRIM; if (!t) return; if (t.src) { try { t.src.onended = null; t.src.stop(); } catch (e) {} t.src = null; } if (t.ctx) { try { t.ctx.close(); } catch (e) {} t.ctx = null; }
  if (t.raf) cancelAnimationFrame(t.raf); t.playing = null; var ph = document.getElementById('tw_ph'); if (ph) { ph.setAttribute('x1', -5); ph.setAttribute('x2', -5); }
}
ACT.trimPlay = function (d) {
  var t = TRIM; if (!t || !t.buf) return; var was = t.playing; trimStop(); if (was === d.a) { trimPaint(); return; }
  var AC = window.AudioContext || window.webkitAudioContext, ctx = new AC(), src = ctx.createBufferSource(), from = t.a, len = t.b - t.a;
  if (d.a === 'start') len = Math.min(3, len); else if (d.a === 'end') { from = Math.max(t.a, t.b - 3); len = t.b - from; }
  src.buffer = t.buf; src.connect(ctx.destination); src.start(0, from, len); t.ctx = ctx; t.src = src; t.playing = d.a; var t0 = ctx.currentTime, dur = t.buf.duration;
  src.onended = function () { if (TRIM === t && t.src === src) { trimStop(); trimPaint(); } };
  (function tick() { if (TRIM !== t || t.src !== src) return; var x = (from + (ctx.currentTime - t0)) / dur * 320, ph = document.getElementById('tw_ph'); if (ph) { ph.setAttribute('x1', x.toFixed(1)); ph.setAttribute('x2', x.toFixed(1)); } t.raf = requestAnimationFrame(tick); })();
  trimPaint();
};
/* the kept part as an MP3, with a short fade at each cut so there's no click */
function trimEncode(prog) {
  var t = TRIM, buf = t.buf, sr = buf.sampleRate, nc = Math.min(2, buf.numberOfChannels), s0 = Math.floor(t.a * sr), s1 = Math.min(buf.length, Math.floor(t.b * sr)), n = s1 - s0, fade = Math.min(Math.floor(sr * 0.012), Math.floor(n / 4));
  if ([32000, 44100, 48000].indexOf(sr) < 0) return Promise.reject(new Error('Unusual sample rate (' + sr + ' Hz)'));
  var kbps = [320, 256, 224, 192, 160, 128].filter(function (k) { return k * 125 * (n / sr) < 50e6; })[0]; if (!kbps) return Promise.reject(new Error('That’s too long to fit in 50 MB'));
  return lameLoad().then(function (L) {
    var enc = new L.Mp3Encoder(nc, sr, kbps), ch = [];
    for (var c = 0; c < nc; c++) { var src = buf.getChannelData(c), o = new Int16Array(n); for (var i = 0; i < n; i++) { var g = i < fade ? i / fade : i > n - fade ? (n - i) / fade : 1, x = Math.max(-1, Math.min(1, src[s0 + i] * g)); o[i] = x < 0 ? x * 32768 : x * 32767; } ch.push(o); }
    var parts = [], pos = 0, step = 1152 * 60;
    return new Promise(function (res) { (function go() {
      var end = Math.min(n, pos + step);
      for (; pos < end; pos += 1152) { var m = nc === 2 ? enc.encodeBuffer(ch[0].subarray(pos, pos + 1152), ch[1].subarray(pos, pos + 1152)) : enc.encodeBuffer(ch[0].subarray(pos, pos + 1152)); if (m.length) parts.push(m); }
      prog(Math.round(pos / n * 100)); if (pos < n) setTimeout(go, 0); else { var tl = enc.flush(); if (tl.length) parts.push(tl); res(new Blob(parts, { type: 'audio/mpeg' })); }
    })(); });
  });
}
function trimMsg(m) { if (TRIM) TRIM.msg = m; var el = document.getElementById('tr_msg'); if (el) el.textContent = m; }
function trimMake(then) {
  var t = TRIM; if (!t || !t.buf || t.busy) return; if (t.file && t.fileKey === trimKey()) { then(t.file); return; }
  trimStop(); t.busy = true; trimPaint(); var key = trimKey();
  trimEncode(function (p) { trimMsg('Making the MP3… ' + p + '%'); }).then(function (b) {
    if (TRIM !== t) return; t.busy = false; t.file = new File([b], takeFileName(t.f, 'mp3').replace(/\.mp3$/, ' (trimmed).mp3'), { type: 'audio/mpeg' }); t.fileKey = key; trimMsg(''); then(t.file);
  }).catch(function (e) { if (TRIM === t) { t.busy = false; trimMsg(''); trimPaint(); toast(e.message || 'Couldn’t make the MP3'); } });
}
ACT.trimSend = function () {
  var t = TRIM; if (!t) return;
  if (t.file && t.fileKey === trimKey()) { shareFile(t.file, (t.f.label || t.f.name) + ' (trimmed)'); return; }
  trimMake(function () { trimPaint(); trimMsg('Ready. Tap Send.'); });
};
ACT.trimSave = function () {
  var t = TRIM; if (!t) return;
  trimMake(function (file) {
    var up = new File([file], file.name, { type: 'audio/mpeg' }); up.label = ((t.f.label || String(t.f.name).replace(/\.[a-z0-9]+$/i, '')) + ' (trimmed)').slice(0, 80); up.secs = Math.round(t.b - t.a);
    var sid = t.sid; TRIM = null; closeSheet(); toast('Saving the trimmed take…'); songUploadFiles(sid, [up]);
  });
};
var _closeSheet31 = closeSheet;
closeSheet = function () { if (TRIM && !TRIMP) { trimStop(); TRIM = null; } return _closeSheet31.apply(this, arguments); };


/* ---------- when checking dips: advice that fits what you actually have, and a card payment plan ----------
   Not everyone has savings to cover a dip. Tally only suggests savings for what savings can spare (above its
   cushion). When full card statements are what push checking under, it offers a payment plan instead:
   what you can really pay each month from your income, bills and everyday spending, split across your cards.
   Each card's plan amount becomes its set monthly payment (c.fixedPay), which the forecast already uses. */
function saveSpare() { var t = 0; S.accounts.forEach(function (a) { if (!a.closed && a.kind === 'save') t += acctBal(a.id); }); return r2(Math.max(0, t - (floorOf('save') || 0))); }
function fullCardDues(until) {
  return eventsBetween(today(), until).filter(function (e) { var c = e.type === 'due' && byId(S.cards, e.card); return c && !c.off && !(+c.fixedPay) && e.st !== 'paid' && +cardDueAmt(e) > 0; })
    .map(function (e) { return { e: e, c: byId(S.cards, e.card), amt: +cardDueAmt(e) }; });
}
function dipAdvice(low, fl) {
  var need = Math.ceil(((fl || 0) - low.y) / 50) * 50, spare = saveSpare(), by = shortDate(addDays(low.d, -2)), h = '<div class="solid dipfix" style="margin:12px 0 0">';
  if (spare >= need) return h + 'Move <b>' + money(need) + '</b> from savings by ' + by + ' and you stay ' + (fl ? 'above your cushion' : 'positive') + '.</div>';
  var cards = fullCardDues(low.d), cardT = r2(cards.reduce(function (t, x) { return t + x.amt; }, 0)), lines = [];
  if (spare >= 50) lines.push('Savings can cover <b>' + money(Math.floor(spare / 50) * 50) + '</b> of the ' + money(need) + ' gap.');
  else lines.push('Savings can’t cover this dip, so here’s what would.');
  if (cardT > 0) {
    var names = cards.map(function (x) { return x.c.name; }).filter(function (n, i, a) { return a.indexOf(n) === i; });
    lines.push('The forecast pays <b>' + money(cardT) + '</b> in full card statements before then (' + esc(names.join(', ')) + '). If you won’t pay those in full, set what you will, and the forecast follows it.');
  }
  var big = big0(low.d).sort(function (a, b) { return b.amt - a.amt; }).slice(0, 2);
  if (!cardT && !big0(low.d).length) lines.push('Money landing sooner, or a payment moved a few days later, would close the ' + money(need) + ' gap.');
  if (big.length) lines.push('Biggest bills before then: ' + big.map(function (e) { return esc(e.title) + ' ' + money(e.amt) + ' (' + shortDate(e.date) + ')'; }).join(', ') + '. If one can wait, ask the company for a later date and change it in Bills.');
  return h + lines.map(function (l) { return '<div class="dipl">' + l + '</div>'; }).join('') + (cardT > 0 ? '<div class="flex" style="margin-top:10px"><button class="tp-btn tp-sm" data-act="payPlan">Make a card payment plan</button></div>' : '') + '</div>';
}
function big0(until) { return eventsBetween(today(), until).filter(function (e) { return e.type === 'bill' && +e.amt > 0 && !billOnCard(e) && !billFromSave(e) && !billPaidAhead(e); }); }
/* the plan */
var PLAN = null;
function planMoney() {
  var td = today(), inc = payMonthly(), bills = 0, plan = currentPlan(), toSave = plan ? r2((+plan.save || 0) * 52 / 12) : 0;
  (S.incomes || []).forEach(function (x) { if (!x.off && incToSpend(x)) inc += billMonthly(x); });
  S.bills.forEach(function (b) { if (b.off || !billLive(b, td)) return; var e = { type: 'bill', sub: b.account }; if (billOnCard(e) || billFromSave(e)) return; bills += billMonthly({ amount: billAmtOn(b, td), freq: b.freq, n: b.n, unit: b.unit }); });
  var life = r2(fcDaily().daily * 365 / 12), from = addDays(td, -55), cs = 0, ids = {};
  S.cards.forEach(function (c) { if (!c.off) ids['c:' + c.id] = 1; });
  (S.txns || []).forEach(function (x) { if (ids[x.src] && x.date >= from && x.date <= td && +x.amt > 0) cs += +x.amt; });
  inc = r2(inc); bills = r2(bills);
  return { inc: inc, bills: bills, life: life, toSave: toSave, avail: r2(inc - bills - life - toSave), cardSpend: r2(cs / 56 * 365 / 12) };
}
function planMin(c, bal) { return +c.minPay > 0 ? Math.min(bal, +c.minPay) : Math.min(bal, Math.max(25, Math.ceil(bal * 0.02))); } /* unknown minimum: about 2% or $25, like most cards */
function planSuggest(cards, budget) {
  var out = {}, left = budget;
  cards.forEach(function (x) { var m = planMin(x.c, x.bal); out[x.c.id] = m; left -= m; });
  if (left > 0) {
    cards.slice().sort(function (a, b) { var ra = +a.c.apr || 0, rb = +b.c.apr || 0; return ra !== rb ? rb - ra : a.bal - b.bal; }) /* highest rate first; with no rates, smallest balance first */
      .forEach(function (x) { if (left <= 0) return; var add = Math.min(left, x.bal - out[x.c.id]); out[x.c.id] += add; left -= add; });
  }
  Object.keys(out).forEach(function (k) { out[k] = Math.max(0, Math.floor(out[k])); });
  return out;
}
function planMonths(bal, pay, apr) {
  if (!(pay > 0)) return Infinity; var r = (+apr || 0) / 1200;
  if (!r) return Math.ceil(bal / pay); if (pay <= bal * r) return Infinity;
  return Math.ceil(-Math.log(1 - r * bal / pay) / Math.log(1 + r));
}
function planWhen(n) { if (n === Infinity) return ''; var t = parseD(today()), z = new Date(t.getFullYear(), t.getMonth() + n, 1); return MON[z.getMonth()] + ' ' + z.getFullYear(); }
ACT.payPlan = function () {
  var cards = S.cards.filter(function (c) { return !c.off && cardBal(c) > 0; }).map(function (c) { return { c: c, bal: r2(cardBal(c)) }; });
  if (!cards.length) { toast('No card balances to plan for.'); return; }
  var m = planMoney(), sug = planSuggest(cards, Math.max(0, m.avail));
  closeSheet(); PLAN = { m: m, cards: cards, pay: {}, min: {}, apr: {} };
  cards.forEach(function (x) { var id = x.c.id; PLAN.pay[id] = +x.c.fixedPay > 0 ? +x.c.fixedPay : sug[id]; PLAN.min[id] = +x.c.minPay || ''; PLAN.apr[id] = +x.c.apr || ''; });
  planPaint();
};
function planCardC(x) { return Object.assign({}, x.c, { minPay: PLAN.min[x.c.id], apr: PLAN.apr[x.c.id] }); }
function planPaint() {
  var P = PLAN, m = P.m, tot = 0; P.cards.forEach(function (x) { tot += +P.pay[x.c.id] || 0; });
  var mins = r2(P.cards.reduce(function (t, x) { return t + planMin(planCardC(x), x.bal); }, 0));
  var h = sxHead('Card payment plan') + '<p class="small muted" style="margin-top:0">What you can really pay each month, so the forecast stops assuming you pay every statement in full. You can change it any time.</p>' +
    '<div class="hrows planmoney"><div><span>Money in a month</span><b class="up">+' + money(m.inc) + '</b></div><div><span>Bills from checking</span><b>−' + money(m.bills) + '</b></div><div><span>Everyday spending from checking</span><b>−' + money(m.life) + '</b></div>' + (m.toSave ? '<div><span>To savings (your plan)</span><b>−' + money(m.toSave) + '</b></div>' : '') + '<div class="tot"><span>Left for cards</span><b class="' + (m.avail < 0 ? 'neg' : '') + '">' + money(m.avail) + ' a month</b></div></div>';
  if (m.avail < mins) h += '<div class="tp-err" style="margin-top:8px">' + (m.avail <= 0 ? 'Bills and everyday spending already use all the money coming in.' : 'What’s left (' + money(m.avail) + ') doesn’t cover the minimums (about ' + money(mins) + ').') + ' Pay at least the minimums so you avoid late fees, and look at which bills or spending can come down.</div>';
  h += '<div class="planlist">' + P.cards.map(function (x) {
    var id = x.c.id, pay = +P.pay[id] || 0, n = planMonths(x.bal, pay, P.apr[id]), mn = planMin(planCardC(x), x.bal);
    var when = n === Infinity ? (pay ? 'Never paid off at this amount: the interest is bigger.' : 'Not paying it down.') : n <= 1 ? 'Paid off next payment.' : 'Paid off in about ' + (n < 24 ? n + ' months' : (n / 12).toFixed(1) + ' years') + ' (' + planWhen(n) + ')' + (+P.apr[id] ? '' : ', before interest') + '.';
    return '<div class="glass pad plancard"><div class="flex" style="justify-content:space-between"><b>' + esc(x.c.name) + '</b><span class="muted small">' + money(x.bal) + ' owed</span></div>' +
      '<div class="fgrid3"><div><label class="tp-label" for="pl_p_' + id + '">Pay each month</label><input class="tp-input" inputmode="decimal" id="pl_p_' + id + '" data-plan="pay" data-id="' + esc(id) + '" value="' + (pay || '') + '"></div>' +
      '<div><label class="tp-label" for="pl_m_' + id + '">Minimum</label><input class="tp-input" inputmode="decimal" id="pl_m_' + id + '" data-plan="min" data-id="' + esc(id) + '" value="' + (P.min[id] || '') + '" placeholder="~' + Math.round(mn) + '"></div>' +
      '<div><label class="tp-label" for="pl_a_' + id + '">Rate %</label><input class="tp-input" inputmode="decimal" id="pl_a_' + id + '" data-plan="apr" data-id="' + esc(id) + '" value="' + (P.apr[id] || '') + '" placeholder="APR"></div></div>' +
      '<div class="small ' + (n === Infinity || (pay && pay < mn) ? 'neg' : 'muted') + '">' + when + (pay && pay < mn ? ' Below the minimum.' : '') + '</div></div>';
  }).join('') + '</div>';
  h += '<div class="small" style="margin:10px 0 6px">Plan: <b>' + money(tot) + '</b> a month' + (m.avail > 0 ? ' of the ' + money(m.avail) + ' left for cards' : '') + '.' + (m.cardSpend > 0 ? ' You also put about ' + money(m.cardSpend) + ' a month on cards, so balances only shrink by what you pay beyond that.' : '') + '</div>' +
    '<p class="small muted">Unknown minimums are estimated (about 2% of the balance, at least $25). Add the real minimum and rate from each statement for a better plan. Extra goes to the highest rate first, or the smallest balance if rates aren’t known.</p>' +
    '<div class="acts"><button class="tp-btn tp-ghost" data-act="payPlanSuggest">Suggest amounts</button><button class="tp-btn" data-act="payPlanSave">Use this plan</button></div>' +
    (P.cards.some(function (x) { return +x.c.fixedPay > 0; }) ? '<div class="flex mt" style="justify-content:center"><button class="chip" data-act="payPlanClear">Go back to paying full statements</button></div>' : '');
  /* repaint in place (no close/reopen), keep scroll and whichever box you'd moved to */
  var box = document.querySelector('#sheet .tp-sx.planbox');
  if (!box) { sheet(h); box = document.querySelector('#sheet .tp-sx'); if (box) box.classList.add('planbox'); return; }
  var st = box.scrollTop, f = document.activeElement && document.activeElement.id; box.innerHTML = h; box.scrollTop = st;
  if (f && /^pl_/.test(f)) { var el = document.getElementById(f); if (el) el.focus(); }
}
document.addEventListener('change', function (e) {
  var t = e.target; if (!PLAN || !t || !t.getAttribute || !t.getAttribute('data-plan')) return;
  var k = t.getAttribute('data-plan'), id = t.getAttribute('data-id'), v = String(t.value).trim();
  PLAN[k][id] = v === '' ? '' : Math.max(0, r2(num(v))); setTimeout(function () { if (PLAN) planPaint(); }, 0);
});
ACT.payPlanSuggest = function () { var P = PLAN; if (!P) return; var sug = planSuggest(P.cards.map(function (x) { return { c: planCardC(x), bal: x.bal }; }), Math.max(0, P.m.avail)); Object.keys(sug).forEach(function (k) { P.pay[k] = sug[k]; }); planPaint(); };
ACT.payPlanSave = function () {
  var P = PLAN; if (!P) return; var n = 0;
  P.cards.forEach(function (x) { var c = byId(S.cards, x.c.id); if (!c) return; c.fixedPay = +P.pay[c.id] > 0 ? r2(+P.pay[c.id]) : ''; c.minPay = P.min[c.id] === '' ? '' : r2(+P.min[c.id]); c.apr = P.apr[c.id] === '' ? '' : r2(+P.apr[c.id]); if (c.fixedPay) n++; });
  PLAN = null; closeSheet(); save(); render(); toast(n ? 'Plan set for ' + n + ' card' + (n === 1 ? '' : 's') + '. The forecast now uses these payments.' : 'Plan saved.');
};
ACT.payPlanClear = function () { if (!PLAN) return; PLAN.cards.forEach(function (x) { var c = byId(S.cards, x.c.id); if (c) c.fixedPay = ''; }); PLAN = null; closeSheet(); save(); render(); toast('Back to paying each statement in full.'); };
/* a way in from Cards too */
var _cards31 = PAGES.cards;
PAGES.cards = function () {
  var h = _cards31.apply(this, arguments), owed = S.cards.filter(function (c) { return !c.off && cardBal(c) > 0; });
  if (!owed.length) return h;
  var planned = owed.filter(function (c) { return +c.fixedPay > 0; }).length;
  var row = '<button class="glass tp-row planrow" data-act="payPlan"><span class="tp-t"><b>' + (planned ? 'Card payment plan' : 'Make a card payment plan') + '</b><span>' + (planned ? planned + ' of ' + owed.length + ' cards on a set monthly amount' : 'Set what you’ll really pay each month, so the forecast matches') + '</span></span><span class="tp-chev">' + TP.svg('chev') + '</span></button>';
  var at = h.indexOf('<div class="tp-sect">'); return at >= 0 ? h.slice(0, at) + row + h.slice(at) : h + row;
};


/* ---------- one-ear recordings ----------
   iPhone bug (WebKit 281978): with echo cancellation off (we turn it off for a cleaner mic), the mic lands in the
   left channel only, so the take plays in one ear. Spot a take with sound on one side only and make a mono MP3
   from that side, which plays in both ears. The original is kept. */
function sideCheck(buf) { /* the channel that has the sound when the other is (nearly) silent, else -1 */
  if (!buf || buf.numberOfChannels < 2) return -1; var a = buf.getChannelData(0), b = buf.getChannelData(1), sa = 0, sb = 0;
  for (var i = 0; i < a.length; i += 7) { sa += a[i] * a[i]; sb += b[i] * b[i]; }
  if (sa + sb < 1e-6) return -1; if (sb < sa * 0.001) return 0; if (sa < sb * 0.001) return 1; return -1;
}
function audioDecode(blob) { var AC = window.AudioContext || window.webkitAudioContext, ctx = new AC(); return blob.arrayBuffer().then(function (ab) { return new Promise(function (res, rej) { ctx.decodeAudioData(ab, res, function () { rej(new Error('Couldn’t read that audio')); }); }); }).then(function (b) { try { ctx.close(); } catch (e) {} return b; }, function (e) { try { ctx.close(); } catch (x) {} throw e; }); }
function monoMp3(buf, c, prog) {
  return lameLoad().then(function (L) {
    var sr = buf.sampleRate; if ([32000, 44100, 48000].indexOf(sr) < 0) throw new Error('Unusual sample rate (' + sr + ' Hz)');
    var fd = buf.getChannelData(c), n = fd.length, pcm = new Int16Array(n); for (var i = 0; i < n; i++) { var x = Math.max(-1, Math.min(1, fd[i])); pcm[i] = x < 0 ? x * 32768 : x * 32767; }
    var enc = new L.Mp3Encoder(1, sr, 192), parts = [], pos = 0, step = 1152 * 80;
    return new Promise(function (res) { (function go() {
      var end = Math.min(n, pos + step); for (; pos < end; pos += 1152) { var m = enc.encodeBuffer(pcm.subarray(pos, pos + 1152)); if (m.length) parts.push(m); }
      if (prog) prog(Math.round(pos / n * 100));
      if (pos < n) setTimeout(go, 0); else { var t = enc.flush(); if (t.length) parts.push(t); res(new Blob(parts, { type: 'audio/mpeg' })); }
    })(); });
  });
}
ACT.takeSides = function (d, el) {
  var f = takeById(d.id), sid = SONG; if (!f || el.disabled) return; el.disabled = true; el.textContent = 'Checking…';
  var say = function (t) { var b = document.querySelector('[data-act=takeSides][data-id="' + f.id + '"]'); if (b) b.textContent = t; };
  takeBlob(f, function (p) { say('Loading… ' + p + '%'); }).then(audioDecode).then(function (buf) {
    var c = sideCheck(buf);
    if (c < 0) { say('Sound in one ear? Fix it'); el.disabled = false; toast(buf.numberOfChannels < 2 ? 'This take is already mono, so it plays in both ears. Check the headphones or the phone’s Mono Audio setting.' : 'Both sides of this take have sound, so the take isn’t the problem. Check the headphones.'); return; }
    say('Fixing… 0%');
    return monoMp3(buf, c, function (p) { say('Fixing… ' + p + '%'); }).then(function (mp3) {
      var base = String(f.label || f.name).replace(/\.[a-z0-9]+$/i, ''), up = new File([mp3], base.replace(/[^\w ,.-]+/g, '').slice(0, 50) + ' both ears.mp3', { type: 'audio/mpeg' });
      up.label = (base + ' (both ears)').slice(0, 80); up.secs = Math.round(buf.duration);
      closeSheet(); toast('Saving a copy that plays in both ears. The original stays.'); songUploadFiles(sid, [up]);
    });
  }).catch(function (e) { say('Sound in one ear? Fix it'); el.disabled = false; toast(e.message || 'Couldn’t fix that take'); });
};

/* lyrics full screen: big, easy-to-read text over everything, screen kept awake while it's open */
var LYRV = null;
ACT.songLyrRead = function () {
  try { songLyricsSave(); } catch (e) {}
  var s = songById(SONG), ta = document.getElementById('sg_lyrics'), txt = ta ? ta.value : (s && s.lyrics) || '';
  if (LYRV) LYRV.close();
  var size = +localStorage.getItem('tally.lyrsize') || 26, el = document.createElement('div');
  el.className = 'lyrview'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Lyrics');
  el.innerHTML = '<div class="lyrbar"><button class="ibtn" data-x="close" aria-label="Close">' + TP.svg('close', 2.2) + '</button><b>' + esc((s && s.title) || 'Lyrics') + '</b><span class="sp"></span>' +
    '<button class="ibtn lyrsz" data-x="dn" aria-label="Smaller text">A−</button><button class="ibtn lyrsz" data-x="up" aria-label="Bigger text">A+</button></div>' +
    '<div class="lyrtext">' + (txt.trim() ? esc(txt) : '<span class="muted">No lyrics yet.</span>') + '</div>';
  var body = el.querySelector('.lyrtext'), lock = null, set = function () { body.style.fontSize = size + 'px'; };
  set(); document.body.appendChild(el); holdPage(true);
  try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (l) { lock = l; }).catch(function () {}); } catch (e) {}
  var key = function (e) { if (e.key === 'Escape') LYRV.close(); };
  el.addEventListener('click', function (e) { var b = e.target.closest('[data-x]'); if (!b) return; var x = b.getAttribute('data-x');
    if (x === 'close') LYRV.close(); else { size = Math.max(16, Math.min(56, size + (x === 'up' ? 3 : -3))); localStorage.setItem('tally.lyrsize', size); set(); } });
  document.addEventListener('keydown', key);
  LYRV = { close: function () { el.remove(); holdPage(false); document.removeEventListener('keydown', key); try { if (lock) lock.release(); } catch (e) {} LYRV = null; } };
};

/* ---------- forecast, full screen: a scrolling chart (two years), the summary follows what's in view,
   new card spending switch, savings line, card payment ticks, tap a day, day-by-day list for what's in view ---------- */
var FCF = null;
ACT.fcFull = function () {
  if (FCF) FCF.close();
  var N = 730, showSav = localStorage.getItem('tally.fcsav') === '1', pick = null, f = null, unc = null, f0 = null;
  /* new card spending plan: mode none / usual / custom; custom has an overall % and per-category cuts */
  var P = (function () { try { return JSON.parse(localStorage.getItem('tally.fcplan')) || null; } catch (e) { return null; } })() || { mode: 'none', pct: 1, cat: {} };
  if (!P.cat) P.cat = {}; if (!(P.pct >= 0)) P.pct = 1;
  var mult = 0, catF = null, lim = null;
  function plan() { mult = P.mode === 'none' ? 0 : P.mode === 'usual' ? 1 : P.pct; catF = P.mode === 'custom' ? P.cat : null; localStorage.setItem('tally.fcplan', JSON.stringify(P)); }
  plan();
  var yr = today().slice(0, 4), sd = function (d) { return shortDate(d) + (d.slice(0, 4) !== yr ? ', ' + d.slice(0, 4) : ''); };
  var el = document.createElement('div'); el.className = 'fcfull'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Checking forecast');
  el.innerHTML = '<div class="fcf-bar"><button class="ibtn" data-x="close" aria-label="Close">' + TP.svg('close', 2.2) + '</button><b>Checking forecast</b><span class="sp"></span><button class="ibtn" data-x="cal" aria-label="Calendar">' + TP.svg('calendar') + '</button></div>' +
    '<div class="fcf-body">' +
    '<div class="fcf-chart"><div class="fcf-win small" id="fcf_win"></div><div class="fcf-plot"><svg class="fcf-y" id="fcf_y" aria-hidden="true"></svg><div class="fcf-sc" id="fcf_sc"><svg class="fcf-ch" id="fcf_ch" aria-hidden="true"></svg></div></div>' +
    '<div class="fcf-tg"><span><i style="background:var(--tp-ink)"></i>Checking</span><label><input type="checkbox" id="fcf_sv"> <i style="background:var(--hi)"></i>Savings</label><span><i style="background:#F09595"></i>Card payments</span><span id="fcf_l0" hidden><i class="dash"></i>No new card spending</span></div></div>' +
    '<div class="fcf-side"><div class="fcf-cm"><span class="small muted">New card spending</span><div class="seg" role="tablist" aria-label="New card spending">' + [['none', 'None'], ['usual', 'Usual'], ['custom', 'Plan it']].map(function (o) { return '<button role="tab" data-x="m" data-m="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div></div>' +
    '<div class="fcf-plan" id="fcf_plan"></div><div class="fcf-lim small" id="fcf_lim" hidden></div>' +
    '<div class="fcf-st"><div><small>Lowest</small><b id="fcf_lo"></b><small id="fcf_lod"></small></div><div><small>Days below $0</small><b id="fcf_bz"></b><small id="fcf_bzs"></small></div><div><small>At the end</small><b id="fcf_en"></b><small id="fcf_end"></small></div></div>' +
    '<div class="fcf-mo small" id="fcf_mo" hidden></div><p class="small muted" id="fcf_unc" hidden></p><div class="fcf-rd small" id="fcf_rd" aria-live="polite">Tap the chart to see a day.</div></div>' +
    '<div class="fcf-ls"><div class="tp-sect"><span>Day by day</span><span class="sp"></span><span class="small muted" id="fcf_lsn"></span></div><div class="glass" id="fcf_ls"></div></div></div>';
  document.body.appendChild(el); holdPage(true);
  var $ = function (id) { return document.getElementById(id); }, sv = $('fcf_sv'), sc = $('fcf_sc'), ch = $('fcf_ch'), ya = $('fcf_y'); sv.checked = showSav;
  var px = 4, H = 240, T = 10, B = 22, AX = 46, a = 0, b = 90, raf = 0;
  /* worked out once per forecast, not on every scroll frame: what the cards add (UN) and the typical-month box (MO) */
  var UN = null, MO = null;
  function calc() {
    f0 = forecast(N);
    if (mult) { FCL = { m: mult, r: {}, cat: catF }; try { f = forecast(N); } finally { FCL = null; } unc = null; }
    else { f = f0; f0 = null; unc = fcUncFrom(f); }
    UN = null; MO = null; if (!mult) return;
    var per = S.cards.filter(function (c) { return !c.off; }).map(function (c) { return { c: c, plan: cardMonthlySpend(c, catF), usual: cardMonthlySpend(c) }; });
    var raw = per.reduce(function (t, x) { return t + x.plan; }, 0), usual = per.reduce(function (t, x) { return t + x.usual; }, 0), tot = r2(raw * mult);
    var grow = per.filter(function (x) { return +x.c.fixedPay > 0 && x.plan * mult > +x.c.fixedPay + 1; }).map(function (x) { return x.c.name + ' (about ' + money(x.plan * mult) + ' a month vs your ' + money(+x.c.fixedPay) + ' payment)'; });
    UN = { head: 'Card payments include ' + (P.mode === 'usual' ? 'your usual new card spending' : 'your planned new card spending') + ', about ' + money(tot) + ' a month across your cards' + (P.mode === 'custom' && usual ? ' (' + Math.round(tot / usual * 100) + '% of your usual ' + money(usual) + ', from the last 90 days of purchases).' : ' (from the last 90 days of purchases).'),
      grow: grow.length ? ' ' + (grow.length > 1 ? 'These cards’ balances keep growing' : 'This card’s balance keeps growing') + ', because the set payment is less than the spending: ' + grow.join(', ') + '.' : '' };
    MO = monthHtml(raw * mult);
  }
  /* about three months on screen, whatever the width */
  function size() { var w = sc.clientWidth || 300; px = Math.max(3, w / 90); H = Math.max(140, sc.clientHeight || 240); ch.setAttribute('width', Math.round(px * N + 12)); ch.setAttribute('viewBox', '0 0 ' + Math.round(px * N + 12) + ' ' + H); ya.setAttribute('viewBox', '0 0 46 ' + H); }
  function view() { a = Math.max(0, Math.floor(sc.scrollLeft / px)); b = Math.min(N, Math.ceil((sc.scrollLeft + sc.clientWidth) / px)); }
  function draw() {
    var d = f.days, show = sv.checked, vis = d.slice(a, b + 1), vis0 = f0 ? f0.days.slice(a, b + 1) : [];
    var ys = vis.map(function (x) { return x.chk; }); if (show) ys = ys.concat(vis.map(function (x) { return x.sav; })); ys = ys.concat(vis0.map(function (x) { return x.chk; }));
    var mx = Math.max.apply(null, ys.concat([0])), mn = Math.min.apply(null, ys.concat([0])), pd = (mx - mn) * 0.08 || 100; mx += pd; mn -= pd;
    var X = function (i) { return 6 + px * i; }, Y = function (v) { return T + (H - T - B) * (mx - v) / (mx - mn); }, W = px * N + 12;
    var step = Math.pow(10, Math.floor(Math.log10((mx - mn) / 3))); step *= (mx - mn) / step > 8 ? 5 : (mx - mn) / step > 4 ? 2 : 1;
    var h = '<rect x="0" y="' + Y(0) + '" width="' + W + '" height="' + Math.max(0, Y(mn) - Y(0)) + '" fill="#F09595" opacity=".09"/>', yh = '';
    for (var g = Math.ceil(mn / step) * step; g <= mx; g += step) { h += '<line x1="0" x2="' + W + '" y1="' + Y(g) + '" y2="' + Y(g) + '" class="' + (g === 0 ? 'z' : 'gl') + '"/>'; yh += '<text x="' + (AX - 6) + '" y="' + (Y(g) + 4) + '" text-anchor="end">' + (Math.abs(g) >= 1000 ? (g < 0 ? '−$' : '$') + Math.abs(g / 1000) + 'K' : money(g)) + '</text>'; }
    var ui = unc ? d.map(function (x) { return x.d; }).indexOf(unc) : -1;
    if (ui > 0) h += '<rect x="' + X(ui).toFixed(1) + '" y="' + T + '" width="' + (W - X(ui)).toFixed(1) + '" height="' + (H - T - B) + '" fill="var(--tp-ink2)" opacity=".12"/>';
    d.forEach(function (x, i) {
      if ((x.ev || []).some(function (e) { return e.type === 'due' && +(e.amt != null ? e.amt : cardDueAmt(e)); })) h += '<line x1="' + X(i) + '" x2="' + X(i) + '" y1="' + (H - B) + '" y2="' + (H - B - 7) + '" stroke="#F09595" stroke-width="2"/>';
      if (x.d.slice(8) === '01') h += '<line x1="' + X(i) + '" x2="' + X(i) + '" y1="' + T + '" y2="' + (H - B) + '" class="mo"/><text x="' + (X(i) + 4) + '" y="' + (H - 6) + '">' + esc(MON[+x.d.slice(5, 7) - 1] + (x.d.slice(5, 7) === '01' ? ' ' + x.d.slice(0, 4) : '')) + '</text>';
    });
    var pl = function (arr, k) { return arr.map(function (x, i) { return X(i).toFixed(1) + ',' + Y(x[k]).toFixed(1); }).join(' '); };
    if (f0) h += '<polyline points="' + pl(f0.days, 'chk') + '" fill="none" stroke="var(--tp-ink2)" stroke-width="1.5" stroke-dasharray="4 4" opacity=".8"/>';
    if (show) h += '<polyline points="' + pl(d, 'sav') + '" fill="none" stroke="var(--hi)" stroke-width="2" stroke-linejoin="round"/>';
    h += '<polyline points="' + pl(d, 'chk') + '" fill="none" stroke="var(--tp-ink)" stroke-width="2.2" stroke-linejoin="round"/>';
    var lo = a; for (var k = a; k <= b; k++) if (d[k] && d[k].chk < d[lo].chk) lo = k;
    h += '<circle cx="' + X(lo) + '" cy="' + Y(d[lo].chk) + '" r="4.5" fill="#F09595" stroke="var(--g1)" stroke-width="2"/>';
    if (pick != null && d[pick]) h += '<line x1="' + X(pick) + '" x2="' + X(pick) + '" y1="' + T + '" y2="' + (H - B) + '" class="pk"/><circle cx="' + X(pick) + '" cy="' + Y(d[pick].chk) + '" r="4.5" fill="var(--tp-ink)"/>' + (show ? '<circle cx="' + X(pick) + '" cy="' + Y(d[pick].sav) + '" r="4" fill="var(--hi)"/>' : '');
    ch.innerHTML = h; ya.innerHTML = yh;
  }
  /* the summary and the list follow what's on screen */
  function stats() {
    var d = f.days.slice(a, b + 1), lo = d.reduce(function (p, q) { return q.chk < p.chk ? q : p; }), bz = d.filter(function (x) { return x.chk < 0; }), e = d[d.length - 1];
    $('fcf_win').textContent = sd(d[0].d) + ' – ' + sd(e.d) + ' · scroll the chart for up to two years';
    $('fcf_lo').textContent = money(lo.chk); $('fcf_lo').className = lo.chk < 0 ? 'neg' : ''; $('fcf_lod').textContent = sd(lo.d);
    $('fcf_bz').textContent = bz.length; $('fcf_bzs').textContent = bz.length ? 'from ' + sd(bz[0].d) : 'stays positive';
    $('fcf_en').textContent = money(e.chk); $('fcf_en').className = e.chk < 0 ? 'neg' : ''; $('fcf_end').textContent = sd(e.d);
    var un = $('fcf_unc'); un.hidden = !(unc && e.d > unc);
    if (!un.hidden) un.textContent = 'After ' + sd(unc) + ', card payments only cover what’s on your cards today. New card spending isn’t counted, so this runs high. Try “Usual” above.';
    if (mult && UN) { /* only the "by the end of what's on screen" part depends on the view */
      var e0 = f0.days[Math.min(b, f0.days.length - 1)].chk;
      un.hidden = false; un.textContent = UN.head + (e0 !== e.chk ? ' That’s ' + money(Math.abs(r2(e0 - e.chk))) + ' less in checking by ' + sd(e.d) + ' than with no new card spending.' : '') + UN.grow;
    }
    $('fcf_l0').hidden = !mult;
    month();
    var from = d[0].d, to = e.d, byDay = {}; f.days.forEach(function (x) { byDay[x.d] = x; });
    var rows = f.steps.filter(function (s) { return (s.amt || s.paid) && s.d >= from && s.d <= to; }).map(function (s) {
      var x = byDay[s.d] || {}, v = +s.amt || 0;
      return '<div class="fcf-rw"><span class="d">' + esc(sd(s.d)) + '</span><span class="t">' + esc(s.label) + (s.save ? ' <span class="muted">(savings)</span>' : '') + (s.paid ? ' <span class="muted">(paid ahead)</span>' : '') + '</span><span class="a"><span class="' + (v > 0 ? 'pos' : '') + '">' + (s.paid ? '–' : (v > 0 ? '+' : '') + money(v)) + '</span><br><span class="muted ' + (x.chk < 0 ? 'neg' : '') + '">' + money(x.chk) + '</span></span></div>';
    });
    $('fcf_lsn').textContent = sd(from) + ' – ' + sd(to);
    $('fcf_ls').innerHTML = rows.length ? rows.join('') + '<p class="small muted" style="padding:8px 14px 12px;margin:0">Each row: the change, then checking at the end of that day. Scroll the chart to see other weeks.</p>' : '<div class="empty">Nothing scheduled in this stretch.</div>';
  }
  /* a typical month over the next year: what comes in, what goes out, and the gap; makes a runaway line explainable */
  function month() { var box = $('fcf_mo'); if (box._h === MO) return; box._h = MO; box.hidden = !MO; if (MO) box.innerHTML = MO; } /* painted when the forecast changes, not on scroll */
  function monthHtml(spend) {
    var td = today(), end = addDays(td, 365), inc = 0, out = 0, pay = 0;
    f.steps.forEach(function (s) { if (s.d > end || s.paid || s.save) return; var v = +s.amt || 0; if (v > 0) inc += v; else if (s.card) pay -= v; /* a card payment by its card, so a bill named “Car payment” stays a bill */ else out -= v; });
    inc /= 12; out /= 12; pay /= 12;
    var day = (fcDaily().daily || 0) * 30.4;
    var gap = inc - out - day - pay, grow = Math.max(0, spend - pay), bl = cardSpendBlocks();
    var runs = null; for (var i = 0; i < f.days.length; i++) if (f.days[i].chk < 0) { runs = f.days[i].d; break; }
    var row = function (l, v, cls) { return '<div class="r"><span>' + l + '</span><b class="' + (cls || '') + '">' + v + '</b></div>'; };
    return '<div class="h">A typical month, next 12 months</div>' + row('Comes into checking', '+' + money(r2(inc))) + row('Bills and other from checking', '−' + money(r2(out))) +
      (day ? row('Everyday checking spending', '−' + money(r2(day))) : '') + row('Card payments', '−' + money(r2(pay))) +
      row(gap >= 0 ? 'Left over' : 'Short each month', (gap >= 0 ? '+' : '−') + money(Math.abs(r2(gap))), gap >= 0 ? 'pos' : 'neg') +
      (grow > 25 ? '<p>New card spending is about ' + money(r2(spend)) + ' a month but your set payments cover ' + money(r2(pay)) + ', so card balances also grow about ' + money(r2(grow)) + ' a month.</p>' : '') +
      (runs ? '<p><b>At this pace checking runs out on ' + esc(sd(runs)) + '.</b> Past that the line just keeps adding up the same gap, which couldn’t really happen: you’d have to spend less, earn more or use savings. “Plan it” shows how much less.</p>' : '') +
      (bl && P.mode === 'usual' ? '<p class="muted">Your cards, by 30 days: ' + money(bl[0]) + ' (latest), ' + money(bl[1]) + ', ' + money(bl[2]) + '. “Usual” is a typical 30 days for each card: the middle one of its three when the card has that much history, so one big month doesn’t set the pace.</p>' : '');
  }
  function read() {
    var x = f.days[pick]; if (!x) return;
    $('fcf_rd').innerHTML = '<b>' + esc(dowDate(x.d)) + (x.d.slice(0, 4) !== yr ? ', ' + x.d.slice(0, 4) : '') + '</b>: checking <b class="' + (x.chk < 0 ? 'neg' : '') + '">' + money(x.chk) + '</b>' + (sv.checked ? ' · savings ' + money(x.sav) : '') + fcvDay(x);
  }
  function redraw() { raf = 0; view(); if (pick != null && (pick < a || pick > b)) { pick = null; $('fcf_rd').textContent = 'Tap the chart to see a day.'; } draw(); stats(); }
  sc.addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(redraw); }, { passive: true });
  /* a tap (not a swipe) picks a day */
  var down = null;
  sc.addEventListener('pointerdown', function (e) { down = { x: e.clientX, y: e.clientY, s: sc.scrollLeft }; });
  sc.addEventListener('pointerup', function (e) {
    if (!down || Math.abs(e.clientX - down.x) > 8 || Math.abs(sc.scrollLeft - down.s) > 4) { down = null; return; } down = null;
    var r = ch.getBoundingClientRect(); pick = Math.max(0, Math.min(N, Math.round((e.clientX - r.left - 6) / px))); draw(); read();
  });
  /* the plan panel: overall %, then each spending category with keep / -25% / -50% / cut */
  var CATM = cardSpendByCat();
  function planUi() {
    var box = $('fcf_plan'); if (P.mode !== 'custom') { box.innerHTML = ''; box.hidden = true; return; } box.hidden = false;
    var cats = Object.keys(CATM).filter(function (k) { return CATM[k] >= 5; }).sort(function (p, q) { return CATM[q] - CATM[p]; }).slice(0, 7);
    var allc = Object.keys(CATM), planned = r2(allc.reduce(function (t, k) { return t + CATM[k] * (P.cat[k] != null ? P.cat[k] : 1); }, 0) * P.pct), usual = r2(allc.reduce(function (t, k) { return t + CATM[k]; }, 0));
    box.innerHTML = '<label class="fcf-pct"><span>Overall</span><input type="range" id="fcf_pct" min="0" max="150" step="5" value="' + Math.round(P.pct * 100) + '"><b id="fcf_pctv">' + Math.round(P.pct * 100) + '%</b></label>' +
      (cats.length ? '<div class="small muted" style="margin:6px 0 4px">Where your card spending usually goes, a month · tap to trim</div>' + cats.map(function (k) { var fx = P.cat[k] != null ? P.cat[k] : 1;
        return '<div class="fcf-cat"><span class="n">' + esc(k) + '</span><span class="v">' + money(CATM[k]) + (fx !== 1 ? ' → ' + money(CATM[k] * fx) : '') + '</span><div class="seg mini">' + [[1, 'Keep'], [0.75, '−25%'], [0.5, '−50%'], [0, 'Cut']].map(function (o) { return '<button data-x="c" data-k="' + esc(k) + '" data-f="' + o[0] + '" class="' + (fx === o[0] ? 'on' : '') + '" aria-pressed="' + (fx === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div></div>'; }).join('') +
        '<div class="small" style="margin-top:6px">Planned: <b>' + money(planned) + '</b> a month vs your usual ' + money(usual) + '</div>' : '<p class="small muted">Not enough card purchases yet to split by category.</p>');
    var sl = $('fcf_pct'); sl.addEventListener('input', function () { $('fcf_pctv').textContent = sl.value + '%'; });
    sl.addEventListener('change', function () { P.pct = +sl.value / 100; plan(); calc(); redraw(); planUi(); limit(); });
  }
  /* the most new card spending (as a share of what's planned per category) that keeps checking at or above
     your floor for the next six months */
  function limit() {
    var box = $('fcf_lim'); if (P.mode === 'none') { box.hidden = true; return; }
    var fl = floorOf('spend') || 0, days = 183, end = addDays(today(), days), cat = P.mode === 'custom' ? P.cat : null;
    var low = function (m) { var g; FCL = { m: m, r: {}, cat: cat }; try { g = forecast(days); } finally { FCL = null; } return g.days.reduce(function (p, q) { return q.chk < p.chk ? q : p; }); };
    var base = 0; S.cards.forEach(function (c) { if (!c.off) base += cardMonthlySpend(c, cat); });
    var l0 = low(0), floorTxt = fl ? 'your ' + money(fl) + ' floor' : '$0';
    if (l0.chk < fl) { lim = null; box.hidden = false; box.innerHTML = 'Even with no new card spending, checking dips to <b>' + money(l0.chk) + '</b> on ' + esc(sd(l0.d)) + '. That’s from bills and card balances you already have, not new spending: look at that day in the list.'; return; }
    if (low(2).chk >= fl) { lim = null; box.hidden = false; box.innerHTML = 'You stay above ' + floorTxt + ' through ' + esc(sd(end)) + ' even at twice your usual card spending.'; return; }
    var lo = 0, hi = 2; for (var i = 0; i < 12; i++) { var m = (lo + hi) / 2; if (low(m).chk >= fl) lo = m; else hi = m; }
    lim = Math.floor(lo * 20) / 20; /* round down to 5% */
    var amt = r2(base * lim), now = mult ? r2(base * (P.mode === 'custom' ? P.pct : 1)) : 0;
    box.hidden = false;
    box.innerHTML = 'To stay above ' + floorTxt + ' through ' + esc(sd(end)) + ', keep new card spending under about <b>' + money(amt) + ' a month</b>' + (P.mode === 'custom' ? ' with your category trims' : '') + ' (' + Math.round(lim * 100) + '% of ' + (P.mode === 'custom' ? 'that mix' : 'your usual') + ').' +
      (now && now > amt ? ' You’re planning about ' + money(now) + ', ' + money(r2(now - amt)) + ' over.' : now ? (amt - now >= 25 ? ' Your plan fits, with about ' + money(r2(amt - now)) + ' a month to spare.' : ' Your plan sits right at that limit.') : '') +
      (P.mode !== 'custom' || Math.abs(P.pct - lim) > 0.001 ? ' <button class="linkbtn" data-x="uselim">Use ' + Math.round(lim * 100) + '%</button>' : '');
  }
  function all() { calc(); size(); redraw(); planUi(); limit(); requestAnimationFrame(function () { var h0 = H; size(); if (H !== h0) redraw(); });
    [].forEach.call(el.querySelectorAll('.fcf-cm button'), function (q) { var on = q.getAttribute('data-m') === P.mode; q.classList.toggle('on', on); q.setAttribute('aria-selected', on); }); }
  el.addEventListener('click', function (e) { var q = e.target.closest('[data-x]'); if (!q) return; var x = q.getAttribute('data-x');
    if (x === 'close') FCF.close(); else if (x === 'cal') { FCF.close(); ACT.go({ a: 'calendar' }); }
    else if (x === 'm') { P.mode = q.getAttribute('data-m'); plan(); all(); if (pick != null) read(); }
    else if (x === 'c') { P.cat[q.getAttribute('data-k')] = +q.getAttribute('data-f'); plan(); calc(); redraw(); planUi(); limit(); }
    else if (x === 'uselim' && lim != null) { if (P.mode !== 'custom') P.cat = {}; P.pct = lim; P.mode = 'custom'; plan(); all(); } });
  sv.addEventListener('change', function () { localStorage.setItem('tally.fcsav', sv.checked ? '1' : '0'); draw(); if (pick != null) read(); });
  var rs = function () { clearTimeout(FCF && FCF.t); if (FCF) FCF.t = setTimeout(function () { var day = a; size(); sc.scrollLeft = day * px; redraw(); }, 120); }, key = function (e) { if (e.key === 'Escape') FCF.close(); };
  addEventListener('resize', rs); document.addEventListener('keydown', key);
  FCF = { el: el, redo: function () { var day = a; calc(); size(); sc.scrollLeft = day * px; redraw(); }, close: function () { el.remove(); holdPage(false); removeEventListener('resize', rs); document.removeEventListener('keydown', key); FCF = null; } };
  all();
};
/* new bank numbers while it's open: redo it */
var _rerender95 = rerender; rerender = function () { var r = _rerender95.apply(this, arguments); try { if (FCF) FCF.redo(); } catch (e) {} return r; };

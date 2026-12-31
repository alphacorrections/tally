/* ====================================================================
   Foldable layout (iPhone Duo and other wide phones)
   Bands by width, never screen.*: under 640 one column (closed, Split View), 640-759 two panes with the
   gap on the fold (open), 760+ extra columns (open sideways). The page's blocks (a section heading and
   what follows it, or a lone card) are dealt into columns in reading order, balanced by height.
   Folding or unfolding fires 'resize': the same nodes are moved, never re-rendered, so typed text, scroll
   position, an open sheet and the chart survive. Nothing moves while you're typing; it catches up on blur.
   ==================================================================== */
var DUO = { cols: 1, pending: false, t: 0 };
/* the page's own layout width (clientWidth), for every decision here. innerWidth can be wrong for a while on a
   phone: wider during the first layout, and on the Duo still the old size after a fold or a turn. */
function duoW() { var c = document.documentElement.clientWidth; return c > 0 ? c : innerWidth; }
function duoBand() { var w = duoW(); return w < 640 ? 0 : w < 760 ? 1 : 2; }
function duoColsFor() { var b = duoBand(), w = duoW(); if (!b) return 1; if (b === 1) return 2; if (document.documentElement.classList.contains('pillside')) w -= 72; /* the button column on the right edge */ return (w - 28 - 28) / 3 >= 280 ? 3 : 2; }
/* the setup wizard stays one column */
function duoSkip() { return !S.profile.name; }
function duoTyping() { var a = document.activeElement; return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox' && a.type !== 'radio'); }
function duoCard(el) { return el.classList.contains('glass') || el.classList.contains('hero') || el.classList.contains('ccard') || el.tagName === 'SECTION' || el.tagName === 'DETAILS'; }
function duoBlocks(main) {
  /* Ask: question ideas in the left pane, the conversation and the box to type in together in the right */
  if (VIEW === 'ask') {
    var chat = main.querySelector(':scope > .chat'), bar = main.querySelector(':scope > .askbar'); if (!chat || !bar) return [];
    var ideas = chat.querySelector(':scope > .glass');
    if (!ideas && typeof ASK_IDEAS !== 'undefined') { ideas = document.createElement('div'); ideas.className = 'glass pad duo-made'; ideas.innerHTML = '<b>Try one</b><div class="chips" style="margin-top:10px">' + ASK_IDEAS.map(function (q) { return '<button class="chip" data-act="askChip" data-a="' + esc(q) + '">' + esc(q) + '</button>'; }).join('') + '</div>'; main.insertBefore(ideas, chat); }
    else if (ideas) main.insertBefore(ideas, chat);
    var rest = [].slice.call(main.children).filter(function (el) { return el !== ideas && !el.classList.contains('top'); });
    return ideas ? [[ideas], rest] : [];
  }
  /* Bills: the total and your bills on the left, month by month and one-time on the right, in every open view */
  if (VIEW === 'bills' && !duoBlocks.inner) {
    duoBlocks.inner = 1; var gen = duoBlocks(main); duoBlocks.inner = 0;
    var L = [], R = [];
    gen.forEach(function (b, k) { var t = b[0].classList.contains('tp-sect') ? b[0].textContent.toLowerCase() : ''; if (k === 0 || /your bills|small recurring/.test(t)) L = L.concat(b); else R = R.concat(b); });
    return L.length && R.length ? [L, R] : gen;
  }
  /* a song: its name and lyrics on the left, the takes and notes on the right, the same for every song */
  if (VIEW === 'together' && !duoBlocks.inner && main.querySelector('#sg_lyrics')) {
    duoBlocks.inner = 1; var sg = duoBlocks(main); duoBlocks.inner = 0;
    var SL = [], SR = [];
    sg.forEach(function (b) { var t = b[0].classList.contains('tp-sect') ? b[0].textContent.trim().toLowerCase() : ''; if (/^(audio|song notes)/.test(t)) SR = SR.concat(b); else SL = SL.concat(b); });
    return SL.length && SR.length ? [SL, SR] : sg;
  }
  if (VIEW === 'hub') return []; /* the home screen lays out its own tile grid */
  /* Explore's front page: the line of the day across the top, the tiles in one row under it */
  if (VIEW === 'explore' && main.querySelector(':scope > .exgrid')) return [];
  var kids = [].slice.call(main.children), out = [], cur = null;
  kids.forEach(function (el) {
    if (el.classList.contains('top') || el.classList.contains('flowhead') || el.classList.contains('tgnav') || el.classList.contains('duorail') || el.classList.contains('duo-cols')) return; /* headers stay full width */
    if (el.classList.contains('tp-sect')) { cur = [el]; out.push(cur); return; }
    /* a heading keeps the notes under it and its first card */
    if (cur && cur[0].classList.contains('tp-sect') && !cur.some(function (x, i) { return i > 0 && duoCard(x); })) { cur.push(el); return; }
    if (cur && el.classList.contains('glass') === false && el.tagName !== 'DIV' && el.tagName !== 'SECTION') { cur.push(el); return; } /* stray buttons stay with what's above */
    cur = [el]; out.push(cur);
  });
  return out;
}
/* take the page back to one column, in the original order */
function duoFlat(main) {
  var wrap = main.querySelector(':scope > .duo-cols'); if (!wrap) return;
  var els = [].slice.call(wrap.querySelectorAll(':scope > .duo-col > *')).sort(function (a, b) { return (+a.dataset.duoI || 0) - (+b.dataset.duoI || 0); });
  els.forEach(function (el) { if (el.classList.contains('duo-made')) { el.remove(); return; } main.insertBefore(el, wrap); }); wrap.remove();
  var chat = main.querySelector(':scope > .chat'), id = main.querySelector(':scope > .glass + .chat') && chat.previousElementSibling; if (chat && id && id.classList.contains('glass') && !chat.children.length) chat.appendChild(id); main.classList.remove('duo'); main.style.removeProperty('--cols');
}
function duoMark() {
  var main = document.querySelector('#app > main.tp-wrap'); DUO.anc = null; if (!main || !pageY()) return;
  [].slice.call(main.querySelectorAll('.duo-col > *, :scope > *')).some(function (el) { if (el.classList.contains('duo-cols')) return false; var r = el.getBoundingClientRect(); if (r.bottom > 8 && r.height) { DUO.anc = el; DUO.aTop = r.top; return true; } return false; });
}
addEventListener('scroll', function () { if (!DUO.rs) { clearTimeout(DUO.st); DUO.st = setTimeout(duoMark, 120); } }, { passive: true });
function duoLayout() {
  var main = document.querySelector('#app > main.tp-wrap'); if (!main) return;
  var n = duoSkip() ? 1 : duoColsFor(); DUO.cols = n;
  /* keep what you were looking at in place: the first block whose bottom is below the top of the screen */
  /* use the spot saved before the screen changed size: by now the old layout has already reflowed */
  var anchor = DUO.anc && DUO.anc.isConnected && main.contains(DUO.anc) ? DUO.anc : null, aTop = DUO.aTop || 0;
  duoFlat(main);
  document.documentElement.dataset.band = duoBand();
  if (n < 2) { if (anchor && anchor.isConnected && pageY()) pageTo(pageY() + anchor.getBoundingClientRect().top - aTop); duoMark(); return; }
  var blocks = duoBlocks(main); if (blocks.length < 2) return;
  n = Math.min(n, blocks.length); /* never an empty column */
  var i = 0; [].slice.call(main.children).forEach(function (el) { el.dataset.duoI = i++; });
  var wrap = document.createElement('div'); wrap.className = 'duo-cols'; main.classList.add('duo'); main.style.setProperty('--cols', n);
  main.classList.toggle('duo-ask', VIEW === 'ask');
  var cols = []; for (var c = 0; c < n; c++) { var col = document.createElement('div'); col.className = 'duo-col'; wrap.appendChild(col); cols.push(col); }
  main.insertBefore(wrap, blocks[0][0]);
  /* measure every block at the column width first, then deal them out in reading order */
  blocks.forEach(function (b) { b.forEach(function (el) { cols[0].appendChild(el); }); });
  var hs = blocks.map(function (b) { var t = b[0].getBoundingClientRect().top, l = b[b.length - 1], r = l.getBoundingClientRect(), mb = parseFloat(getComputedStyle(l).marginBottom) || 0; return Math.max(1, r.bottom + mb - t); });
  /* a short form or note on its own (an Add box, a search bar) joins the block after it, while there are blocks to spare */
  for (var k = 0; k < blocks.length - 1 && blocks.length > n; k++) {
    if (hs[k] < 130 && !blocks[k][0].classList.contains('tp-sect')) { blocks[k + 1] = blocks[k].concat(blocks[k + 1]); hs[k + 1] += hs[k]; blocks.splice(k, 1); hs.splice(k, 1); k--; }
  }
  /* one long list beside short cards: two wide columns read better than three narrow ones */
  var big = Math.max.apply(null, hs), sum = hs.reduce(function (a, x) { return a + x; }, 0);
  if (n === 3 && big > 2 * (sum - big)) { n = 2; main.style.setProperty('--cols', 2); wrap.removeChild(cols.pop()); }
  /* a tiny block beside one big one (Calendar's month switcher) would leave a near-empty column: keep one column */
  var form0 = blocks.length === 2 && hs[0] < 200 && !blocks[0][0].classList.contains('tp-sect') && blocks[0].some(function (el) { return el.querySelector && el.querySelector('input:not([type=hidden]),textarea'); }) && VIEW !== 'ask'; /* an Add box alone beside its list (To-do, Music, Shop) */
  if (form0 || (blocks.length === 2 && Math.min(hs[0], hs[1]) < 0.15 * Math.max(hs[0], hs[1]))) { duoFlat(main); if (anchor && anchor.isConnected && pageY()) pageTo(pageY() + anchor.getBoundingClientRect().top - aTop); duoMark(); return; }
  /* two ways to fill the columns, keep whichever ends more even:
     in reading order (each column takes its share, then the next), or each block to the shortest column so far */
  var plan = function (shortest) {
    var colH = cols.map(function () { return 0; }), at = [], acc = 0, ci = 0, total = hs.reduce(function (a, x) { return a + x; }, 0);
    hs.forEach(function (h, k) {
      if (shortest) ci = k < n ? k : colH.indexOf(Math.min.apply(null, colH));
      else if (ci < n - 1 && acc > 0 && (acc + h / 2 > total * (ci + 1) / n || blocks.length - k <= n - 1 - ci)) ci++;
      at.push(ci); colH[ci] += h + 14; acc += h;
    });
    return { at: at, tall: Math.max.apply(null, colH) };
  };
  var p1 = plan(false), p2 = plan(true), best = p2.tall < p1.tall - 40 ? p2 : p1;
  blocks.forEach(function (b, k) { b.forEach(function (el) { cols[best.at[k]].appendChild(el); }); });
  /* the right column moves down only as far as it needs to clear the iPhone clock pill, and only if it starts beside it */
  var ph = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pill-h')) || 0, lc = cols[cols.length - 1];
  lc.style.paddingTop = ph ? Math.max(0, Math.round(ph + 8 - (lc.getBoundingClientRect().top + pageY()))) + 'px' : '';
  duoSects(main);
  if (anchor && anchor.isConnected && pageY()) pageTo(pageY() + anchor.getBoundingClientRect().top - aTop);
  duoMark();
}
/* a section title whose buttons no longer fit beside it in a pane: the title takes the first line and the buttons
   sit together on the second, instead of one staying up and one dropping down */
function duoSects(main) {
  [].forEach.call(main.querySelectorAll('.duo-col .tp-sect'), function (s) {
    s.classList.remove('sectwrap');
    var k = [].filter.call(s.children, function (c) { return !c.classList.contains('sp') && c.offsetWidth > 0; });
    if (k.length < 2) return; var a = k[0].getBoundingClientRect(), b = k[k.length - 1].getBoundingClientRect();
    if ((b.top + b.bottom) / 2 > a.bottom - 1) s.classList.add('sectwrap'); /* by centres: link buttons carry tall invisible tap padding */
  });
}
/* after every render */
var _afterRender70 = afterRender;
afterRender = function () { var r = _afterRender70.apply(this, arguments); try { duoPill(); } catch (e) { console.error(e); } try { duoLayout(); } catch (e) { console.error(e); } try { duoRail(); } catch (e) { console.error(e); } try { DUO.state = duoState(); } catch (e) {} return r; };
/* fold or unfold: redraw only when the column count changes, never while typing */
(function () {
  var run = function () { duoSync(); DUO.rs = false; };
  addEventListener('resize', function () { DUO.rs = true; clearTimeout(DUO.st); clearTimeout(DUO.t); DUO.t = setTimeout(function () { run(); DUO.rs = false; }, 250); });
  document.addEventListener('focusout', function () { if (DUO.pending) setTimeout(function () { if (!duoTyping()) run(); }, 60); });
})();
document.documentElement.dataset.band = duoBand();
/* in case the first measurement was off: check again once the page has settled */
addEventListener('load', function () { setTimeout(function () { duoSync(); }, 300); });

/* the Duo's clock pill and top band. screen.* reads 466x678 on the Duo in every position.
   Folded (466 wide, upright): the pill runs down the right edge, 84 wide, keep the top 245 clear. That strip takes taps.
   Open (home-screen app): iOS keeps a band 82 tall across the top with the clock in it, and taps in that band never
   reach the page (WebKit bug 261053). The page always runs under it, so --band is always 82 and everything tappable
   starts below it. Never work it out from innerHeight: iOS reports a height 82 short while the page is short (see
   screenTall), and the header then slid up under the clock. Nothing sits beside the open pill, so --pill-w and
   --pill-h are only set when folded. */
/* the Duo's real screen height for each width it can have: closed, Split View, open upright, open sideways, closed sideways */
var DUOH = { 466: 678, 469: 669, 669: 951, 951: 669, 678: 466, 594: 466 };
/* how far the clock reaches in from the top, measured on a hidden element because script can't read env() */
var topEdge = document.createElement('i'); topEdge.setAttribute('aria-hidden', 'true');
topEdge.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top,0px)';
document.documentElement.appendChild(topEdge);
/* the whole screen's height, for a Home Screen app on an iPhone whose clock lies across the top of the page. 0 when it
   doesn't apply or can't be told: more than 99 away from innerHeight is a size on its way to being another one. */
function screenTall(W, H, duo, lo, hi) {
  if (navigator.standalone !== true || !((parseFloat(getComputedStyle(topEdge).paddingTop) || 0) >= 20)) return 0;
  var f = duo ? DUOH[W] || 0 : W > H ? lo : hi;
  return f >= H && f - H < 100 ? f : 0;
}
function duoPill() {
  var lo = Math.min(screen.width, screen.height), hi = Math.max(screen.width, screen.height), duo = lo === 466 && hi === 678;
  var sa = navigator.standalone === true || !!(window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  var W = duoW(), H = innerHeight, w = 0, h = 0, band = 0, fold = duo && W === lo && H > W, side = duo && sa && !fold && W > H;
  if (fold) { w = 84; h = 245; }
  else if (duo && sa && (W === 669 || W === 951)) band = 82; /* open; closed and sideways is 678 or 594 wide and has no band */
  var r = document.documentElement;
  /* the keyboard can shrink innerHeight too: while typing, the height stays as it was unless the phone turned or folded */
  if (!duoTyping() || DUO.fullW !== W) { DUO.fullW = W; r.style.setProperty('--full', screenTall(W, H, duo, lo, hi) + 'px'); } r.style.setProperty('--pill-w', w + 'px'); r.style.setProperty('--pill-h', h + 'px'); r.style.setProperty('--band', band + 'px');
  r.classList.toggle('pill', fold || (duo && sa)); r.classList.toggle('pillfold', fold); r.classList.toggle('pillside', side && W >= 760);
}
/* everything the layout depends on, as one string: when it changes, the rail and the columns are redone */
function duoState() { var r = document.documentElement; return [r.classList.contains('pill'), r.classList.contains('pillfold'), r.classList.contains('pillside'), r.style.getPropertyValue('--pill-w'), r.style.getPropertyValue('--pill-h'), r.style.getPropertyValue('--band'), duoSkip() ? 1 : duoColsFor(), duoBand()].join('|'); }
/* Read the screen again and redo the layout if anything changed. iOS on the Duo can report the old size when the
   'resize' event fires and switch to the real one later with no event at all, which used to leave the folded
   layout's button column and narrow page on the open screen. So this also runs after every render, on a few timers
   after a fold or turn, when the app comes back, and once a second on the Duo. Never while typing. */
function duoSync() {
  duoPill();
  var st = duoState(); if (st === DUO.state) return false;
  if (duoTyping()) { DUO.pending = true; return false; }
  DUO.pending = false;
  try { duoLayout(); } catch (e) { console.error(e); } try { duoRail(); } catch (e) { console.error(e); } try { duoSide(); } catch (e) {}
  DUO.state = duoState();
  try { if (VIEW === 'home' && typeof fcvDraw === 'function' && document.getElementById('fcvsc')) fcvDraw(); } catch (e) {}
  return true;
}
duoPill(); ['resize', 'pageshow', 'orientationchange'].forEach(function (n) { addEventListener(n, duoPill); }); /* and again on duoVh's timers, for sizes iOS corrects late */
document.addEventListener('focusout', function () { setTimeout(duoPill, 400); }); /* once the keyboard has gone */
/* folded: the header's right-hand buttons move into a column in the strip under the pill (top 245, 84 wide),
   and only the blocks that sit beside that column stop 84 short; everything below runs the full width.
   They go back into the header when the phone opens or turns. */
function duoRail() {
  var main = document.querySelector('#app > main.tp-wrap'); if (!main) return;
  var top = main.querySelector(':scope > .top'), rail = main.querySelector(':scope > .duorail');
  var fold = document.documentElement.classList.contains('pillfold') || document.documentElement.classList.contains('pillside');
  var clear = function () { [].forEach.call(main.querySelectorAll(':scope > .duo-short'), function (e) { e.classList.remove('duo-short'); }); };
  if (!fold) {
    if (rail) {
      [].slice.call(rail.children).forEach(function (b) {
        if (b.classList.contains('tgnav')) main.insertBefore(b, DUO.tgNext && DUO.tgNext.parentNode === main ? DUO.tgNext : (top ? top.nextSibling : main.firstChild));
        else if (top) top.appendChild(b);
      });
      rail.remove();
    }
    clear(); return;
  }
  var pf = document.documentElement.classList.contains('pillfold');
  var beside = function (bottom, skip) { [].forEach.call(main.children, function (el) { if (el === top || el === skip) return; if (el.offsetTop < bottom) el.classList.add('duo-short'); }); };
  /* Folded (Kevin, Dec 24: the column under the clock "doesn't stay in place when we scroll"): the header's buttons stay
     in the header, left of the clock, as in the TPRC ops app. Nothing floats beside the page any more, and only blocks
     that start beside the clock's own corner (245) stop short. */
  if (pf) {
    if (rail) { [].slice.call(rail.children).forEach(function (b) { if (b.classList.contains('tgnav')) main.insertBefore(b, top ? top.nextSibling : main.firstChild); else if (top) top.appendChild(b); }); rail.remove(); }
    clear(); if (VIEW !== 'hub') beside(245 + 8); /* the home screen keeps its own tile clear in style.css */
    return;
  }
  if (!top) { clear(); return; }
  var who = top.querySelector(':scope > .who'), after = false, btns = [];
  /* Together: the header keeps its one bell; the section tabs go down the strip instead, where there is room for all of them */
  [].slice.call(top.children).forEach(function (el) { if (el === who) { after = true; return; } if (after) btns.push(el); });
  if (!rail && !btns.length) { clear(); return; }
  if (!rail) { rail = document.createElement('div'); rail.className = 'duorail'; main.appendChild(rail); }
  btns.forEach(function (b) { rail.appendChild(b); });
  clear(); /* open sideways: the column is fixed at the screen edge and the page is already inset for it */
}
addEventListener('resize', function () { clearTimeout(DUO.rt); DUO.rt = setTimeout(duoRail, 120); });

/* iOS (home-screen app) can keep the bottom bar and the page height from before a fold or turn, so the bar sits
   mid-screen and scrolls with the page until something forces a re-layout. Record the real height and nudge it. */
function duoVh() {
  var r = document.documentElement; r.style.setProperty('--ih', innerHeight + 'px');
  if (duoTyping()) return; /* the keyboard also resizes the view: leave the page alone while typing */
  var y = window.scrollY; window.scrollTo(window.scrollX, y + 1); window.scrollTo(window.scrollX, y);
  var n = document.querySelector('#app > .nav'); if (n) { n.style.willChange = 'transform'; void n.offsetHeight; n.style.willChange = ''; }
}
(function () {
  var t = [], go = function () { t.forEach(clearTimeout); t = [60, 350, 900].map(function (ms) { return setTimeout(function () { duoVh(); duoSync(); }, ms); }).concat([setTimeout(duoSync, 1800), setTimeout(duoSync, 3500)]); };
  addEventListener('resize', go); addEventListener('orientationchange', go); addEventListener('pageshow', go);
  if (window.visualViewport) visualViewport.addEventListener('resize', go);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) go(); });
  duoVh();
  /* the Duo only: a cheap check once a second (three numbers), for a size change that came with no event */
  if (Math.min(screen.width, screen.height) === 466 && Math.max(screen.width, screen.height) === 678) setInterval(function () { if (!document.hidden) duoSync(); }, 1000);
})();

/* folded (Duo skill 6b, same as the TPRC Hub): the bottom bar and the Check in button slide away while you scroll
   down, and come back on a small scroll up, near the top, or on a redraw */
(function () {
  var lastY = 0, away = false, set = function (v) { if (v === away) return; away = v; document.documentElement.classList.toggle('bars-away', v); };
  document.addEventListener('scroll', function (e) {
    if (HELD != null) return; /* the page is pinned behind a full-screen view: its scroll reads 0, and it hasn't moved */
    if (!document.documentElement.classList.contains('pillfold')) { set(false); return; }
    var t = e.target, el = t === document ? document.scrollingElement : t, y = el ? el.scrollTop : 0;
    if (t !== document) { lastY = y; return; } /* inner scroll boxes don't move the page bars */
    if (y < 160) set(false); else if (y - lastY > 6) set(true); else if (lastY - y > 6) set(false);
    if (Math.abs(y - lastY) > 6 || y < 160) lastY = y;
  }, { capture: true, passive: true });
  var _ar = afterRender; afterRender = function () { var r = _ar.apply(this, arguments); set(false); lastY = pageY(); return r; };
  addEventListener('resize', function () { if (!document.documentElement.classList.contains('pillfold')) set(false); });
})();

/* open sideways: the right-edge column starts just under the clock pill, always 116 from the top (the page runs under
   the band, see duoPill). The bottom of the column hangs off the bottom of the view, so its buttons are sized from the
   height iOS gives the page right now: the header icons and the tabs below them never overlap. */
function duoSide() {
  var r = document.documentElement; if (!r.classList.contains('pillside')) return;
  var H = innerHeight, top = 116;
  var n = document.querySelectorAll('.duorail > *').length, m = document.documentElement.getAttribute('data-root') === 'hub' ? 0 : document.querySelectorAll('#app > .nav > button').length;
  var gap = 4, room = H - top - 12 - 16 - 8 - gap * (n + m); /* 16 between the two groups, 8 for the bar's padding */
  var b = Math.max(32, Math.min(44, Math.floor(room / Math.max(1, n + m))));
  if (b < 36) gap = 2;
  r.style.setProperty('--rt', top + 'px'); r.style.setProperty('--rb', b + 'px'); r.style.setProperty('--rg', gap + 'px');
}
var _afterRender90 = afterRender; afterRender = function () { var x = _afterRender90.apply(this, arguments); try { duoSide(); } catch (e) {} return x; };
addEventListener('resize', function () { setTimeout(duoSide, 150); });


/* ===================== The home screen (Kevin, Dec 24) =====================
   One big tile per part of the app, so Tally opens as "all the things" and not a budget with extras.
   VIEW 'hub' is the home screen. VIEW 'home' is still the budget page, now reached through the Money tile.
   ROOT is where a Back button leads: 'hub', or 'home' while you are inside Money (the five bottom-bar pages and
   anything opened from them). The bottom bar and Check in only show inside Money. */
var ROOT = 'hub', MONEYV = { home: 1, spending: 1, accounts: 1, cards: 1, bills: 1 };
VIEW = 'hub';
NAV[0].name = 'Today';
TP.icons.dollar = '<path d="M12 3.5v17M16 8c-.6-1.6-2.2-2.3-4-2.3-2.2 0-4 1.1-4 3s1.6 2.6 4 3.1 4 1.3 4 3.2-1.8 3.1-4 3.1c-2 0-3.6-.9-4.1-2.5"/>';
function hubWhen(d) { var td = today(), n = daysBetween(td, d); return n <= 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 7 ? DOW[parseD(d).getDay()] : shortDate(d); }
function hubInfo() {
  var td = today(), o = { money: '', moneySub: '', tg: '', tg2: '', todo: 'A list for the two of you', todo2: '', cal: 'Plans and reminders', cal2: '', music: 'Start a song', music2: '', trips: 'Plan the next trip', trips2: '', learn: 'Learn something together', learn2: '', next: [] };
  try {
    var L = spendLimit(), spent = sumAmt(everyday(weekStartOf(td), td));
    o.money = L.week > 0 ? (L.week - spent >= 0 ? money(L.week - spent) + ' left this week' : money(spent - L.week) + ' over this week') : money(spent) + ' spent this week';
  } catch (e) { o.money = 'Your budget'; }
  try {
    var bits = [], np = nextPayday(td);
    if (lastSnap()) bits.push('Checking ' + money(safeToSpend().cash));
    if (np) { bits.push('payday ' + hubWhen(np).replace(/^(Today|Tomorrow)$/, function (x) { return x.toLowerCase(); })); o.next.push({ d: np, t: 'Payday' }); }
    o.moneySub = bits.join(' · ');
  } catch (e) {}
  try { eventsBetween(td, addDays(td, 21)).forEach(function (e) { if (e.type === 'due' && e.st !== 'paid' && cardDueAmt(e) > 0) o.next.push({ d: e.date, t: String(e.title || 'Card payment').replace(/ due$/, '') }); }); /* card payments still owed: not paid ones, not $0 ones */ } catch (e) {}
  try { /* Learn: your own subjects and the ones you share */
    var tp = lrnAll().filter(function (t) { return !t.paused; }), due = tp.map(function (t) { return { t: t, s: learnState(t) }; }).filter(function (x) { return x.s.cur && x.s.open; });
    if (due.length) { o.learn = due.length > 1 ? due.length + ' lessons waiting' : due[0].t.name + ' lesson waiting'; o.learn2 = due.length > 1 ? due.map(function (x) { return x.t.name; }).join(', ') : 'Lesson ' + due[0].s.cur.n + (due[0].s.cur.title ? ': ' + due[0].s.cur.title : ''); due.slice(0, 2).forEach(function (x) { o.next.push({ d: td, t: x.t.name + ' lesson ' + x.s.cur.n }); }); }
    else if (tp.length) { o.learn = tp.length + (tp.length === 1 ? ' subject' : ' subjects') + ' going'; o.learn2 = tp.map(function (t) { return t.name; }).join(', '); }
    else o.learn = 'One short lesson a day';
  } catch (e) {}
  var on = false; try { on = typeof SH !== 'undefined' && SH.on() && !!SH.doc; } catch (e) {}
  if (!on) { o.tg = 'Share lists and plans with your partner'; return o; }
  try {
    var buy = shLive('shop').filter(function (x) { return !x.got; }).length, todo = shLive('todo').filter(function (x) { return !x.done; });
    /* to-dos have their own tile now, so Together's line is about the rest */
    o.tg = buy ? buy + ' to buy' : 'Shared money, shopping and goals';
    var dueN = todo.filter(function (x) { return x.due && x.due <= td; }).length, first = todo.slice().sort(function (a, b) { return (a.due || '9') < (b.due || '9') ? -1 : (a.due || '9') > (b.due || '9') ? 1 : 0; });
    o.todo = !todo.length ? 'All done' : dueN ? dueN + ' due' + (todo.length > dueN ? ' · ' + todo.length + ' open' : '') : todo.length + ' open';
    o.todo2 = todo.length ? first.slice(0, 2).map(function (x) { return x.text; }).join(' · ') : 'Add one for either of you';
  } catch (e) { o.tg = 'Lists, money and plans'; }
  try {
    var pl = shLive('plans').filter(function (p) { return p.date && p.date >= td; }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    if (pl.length) { o.cal = pl[0].title + ' · ' + hubWhen(pl[0].date); if (pl.length > 1) o.cal2 = 'Then ' + pl[1].title + ' · ' + hubWhen(pl[1].date); pl.slice(0, 2).forEach(function (p) { o.next.push({ d: p.date, t: p.title }); }); }
  } catch (e) {}
  try {
    var sg = shLive('songs'), wip = sg.filter(function (x) { return x.status !== 'done'; }).length;
    if (sg.length) { o.music = wip ? wip + (wip === 1 ? ' song' : ' songs') + ' in progress' : sg.length + (sg.length === 1 ? ' song' : ' songs'); var last = sg.slice().sort(function (a, b) { return String(b.upd || '') < String(a.upd || '') ? -1 : 1; })[0]; if (last && last.title) o.music2 = 'Latest: ' + last.title; }
  } catch (e) {}
  try {
    var tr = shLive('trips').filter(function (t) { try { return tripPhase(t) !== 'past'; } catch (e) { return true; } });
    if (tr.length) { o.trips = tr.length + (tr.length === 1 ? ' trip' : ' trips') + ' in the works'; o.trips2 = tr[0].title || tr[0].dest || ''; }
  } catch (e) {}
  return o;
}
PAGES.hub = function () {
  var d = new Date(), o = hubInfo();
  var tile = function (i, act, a, icon, name, sub, sub2) {
    return '<button class="glass hubtile tp-rise" style="--i:' + i + '" data-act="' + act + '"' + (a ? ' data-a="' + a + '"' : '') + '><span class="hubic">' + TP.svg(icon) + '</span><b>' + name + '</b><span class="hubsub">' + esc(sub) + '</span>' + (sub2 ? '<span class="hubsub hubsub2">' + esc(sub2) + '</span>' : '') + '</button>';
  };
  var next = o.next.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; }).slice(0, 4);
  return '<div class="top"><div class="who"><span>' + DOW[d.getDay()] + ', ' + MONTHS[d.getMonth()] + ' ' + d.getDate() + '</span><b>Hi, ' + esc(S.profile.name) + '</b></div>' +
    (typeof bellBtn === 'function' ? bellBtn() : '') + '<button class="ibtn" id="syncBtn" data-act="go" data-a="settings" aria-label="Settings">' + TP.svg('gear') + '<span class="syncdot"></span></button></div>' +
    '<div class="hubgrid">' +
    '<button class="glass hero hubtile hubhero tp-rise" data-act="go" data-a="home"><span class="hubic">' + TP.svg('dollar') + '</span><b>Money</b><span class="hubbig">' + esc(o.money) + '</span>' + (o.moneySub ? '<span class="hubsub">' + esc(o.moneySub) + '</span>' : '') + '</button>' +
    tile(1, 'hubGo', 'todo', 'check', 'To-dos', o.todo, o.todo2) +
    tile(2, 'hubGo', 'plans', 'calendar', 'Calendar', o.cal, o.cal2) +
    tile(3, 'hubGo', 'together', 'people', 'Together', o.tg, o.tg2) +
    tile(4, 'hubGo', 'music', 'music', 'Music', o.music, o.music2) +
    tile(5, 'hubGo', 'trips', 'plane', 'Travel', o.trips, o.trips2) +
    tile(6, 'hubGo', 'learn', 'book', 'Learn', o.learn, o.learn2) +
    /* seven tiles: on a phone the last one runs the full width as a short bar, so no row is half empty */
    tile(7, 'hubGo', 'ask', 'spark', 'Ask Tally', 'Ask about anything', '“Can I afford it?” “Where can I cut back?”').replace('hubtile tp-rise', 'hubtile hubwide tp-rise') +
    (next.length ? '<div class="hubnext tp-rise" style="--i:8"><span class="hublab">Up next</span>' + next.map(function (x) { return '<div><span>' + esc(x.t) + '</span><b>' + hubWhen(x.d) + '</b></div>'; }).join('') + '</div>' : '') +
    '</div>';
};
ACT.hubGo = function (d) {
  ROOT = 'hub'; closeSheet(); CK = null;
  var a = d.a, on = false; try { on = SH.on(); } catch (e) {}
  if (a === 'ask') { ACT.goAsk({}); return; }
  if (a === 'learn') { LEARN = null; VIEW = 'learn'; render(); window.scrollTo(0, 0); return; } /* Learn is its own part of the app */
  if (a === 'plans' && !on) { VIEW = 'calendar'; render(); return; } /* no shared space yet: your own calendar */
  VIEW = 'together';
  if (a === 'together') { if (SHV === 'plans' || SHV === 'music' || SHV === 'trips') a = 'money'; else a = SHV || 'money'; }
  try { SONG = null; TRIP = null; LEARN = null; } catch (e) {}
  ACT.shTab({ a: a }); window.scrollTo(0, 0);
};
var _goHub = ACT.go;
ACT.go = function (d, el) {
  var a = d && d.a, back = el && el.getAttribute && el.getAttribute('aria-label') === 'Back';
  if (a === 'hub' || (a === 'home' && back && ROOT === 'hub')) { ROOT = 'hub'; VIEW = 'hub'; CK = null; closeSheet(); render(); return; }
  if (MONEYV[a]) ROOT = 'home';
  return _goHub.apply(this, arguments);
};
/* inside Money, the five bottom-bar pages get a Back button to the home screen */
Object.keys(MONEYV).forEach(function (v) {
  var prev = PAGES[v]; if (!prev) return;
  PAGES[v] = function () {
    var h = prev.apply(this, arguments), m = /<div class="top[^"]*">/.exec(h); if (!m) return h;
    var end = h.indexOf('<div class="who">', m.index), close = h.indexOf('</div>', h.indexOf('</div>', end) + 6) + 6; /* the header: .who closes, then .top */
    var top = h.slice(m.index, close); if (end < 0 || top.indexOf('aria-label="Back"') >= 0) return h;
    /* Together and Music have their own tiles on the home screen now, so the budget page's header drops those two shortcuts */
    top = top.replace(/<button class="ibtn[^"]*" data-act="go" data-a="together"[^>]*>[\s\S]*?<\/button>/, '').replace(/<button class="ibtn[^"]*" data-act="songsHome"[^>]*>[\s\S]*?<\/button>/, '').replace('class="top top6', 'class="top');
    top = top.replace(/(<div class="top[^"]*">)/, '$1<button class="ibtn" data-act="go" data-a="hub" aria-label="Back" title="Home screen">' + TP.svg('back') + '</button>');
    return h.slice(0, m.index) + top + h.slice(close);
  };
});
var _afterRenderHub = afterRender;
afterRender = function () {
  if (MONEYV[VIEW]) ROOT = 'home'; else if (VIEW === 'hub') ROOT = 'hub';
  document.documentElement.setAttribute('data-root', ROOT);
  var m = document.querySelector('#app > main.tp-wrap'); if (m) m.classList.toggle('hub', VIEW === 'hub');
  return _afterRenderHub.apply(this, arguments);
};

/* ====================================================================
   A bank that has stopped sending (2026.12.28)
   SimpleFIN keeps answering with a bank's last numbers when its link to that bank breaks, so Tally kept showing
   them as "From bank, today". Now each balance says how old it is, a banner on Today and Accounts names the bank,
   the bell counts it, and a number you type stays until that bank catches up (typedHolds, in app2).
   ==================================================================== */
function bankLateHtml() {
  var l = bankLateList(); if (!l.length) return '';
  return l.map(function (x) {
    return '<button class="banklate small" data-act="bankLate"><b>' + esc(x.conn) + ' hasn’t sent new numbers since ' + shortDate(x.date) + '</b><span>' + esc(x.to.slice(0, 3).join(', ') + (x.to.length > 3 ? ' and ' + (x.to.length - 3) + ' more' : '')) + ' may be out of date. Tap for what to do.</span></button>';
  }).join('');
}
['home', 'accounts'].forEach(function (v) {
  var prev = PAGES[v]; if (!prev) return;
  PAGES[v] = function () {
    var h = prev.apply(this, arguments), b = ''; try { b = bankLateHtml(); } catch (e) {} if (!b) return h;
    var box = document.createElement('div'); box.innerHTML = h; var bar = box.querySelector('.top'); if (!bar) return h;
    var w = document.createElement('div'); w.className = 'banklatebox'; w.innerHTML = b; bar.parentNode.insertBefore(w, bar.nextSibling);
    return box.innerHTML;
  };
});
ACT.bankLate = function () {
  var l = bankLateList(), d = BANK.data || {}, says = (d.errors || []).filter(function (e) { return !/recommended range|may be capped/i.test(String(e)); });
  var ok = {}; (d.accounts || []).forEach(function (a) { if (a.date && daysBetween(a.date, today()) < 2 && a.conn) ok[a.conn] = 1; });
  sheet(sxHead('A bank is behind') +
    (l.length ? l.map(function (x) { return '<div class="glass pad" style="margin-bottom:10px"><b>' + esc(x.conn) + '</b><p class="small" style="margin:4px 0 0">Last sent numbers on ' + dowDate(x.date) + '. It feeds ' + esc(x.to.join(', ') || 'accounts you haven’t matched') + '.</p></div>'; }).join('') : '<p class="small">Every bank is up to date now.</p>') +
    (Object.keys(ok).length ? '<p class="small muted">Up to date: ' + esc(Object.keys(ok).join(', ')) + '.</p>' : '') +
    '<p class="small"><b>What it means.</b> Balances and purchases from that bank stop at that day. Anything newer isn’t in Tally yet, so the forecast and “spent” can be off.</p>' +
    '<p class="small"><b>What to do.</b></p><ol class="small" style="padding-left:18px;margin:0 0 10px"><li>Open SimpleFIN Bridge and look at that bank. If it asks you to sign in to the bank again, do that. Sometimes SimpleFIN is fixing it on their side and it comes back on its own.</li><li>Until then, type the real balance in a check-in, or in the account’s settings. Tally keeps your number until the bank sends newer ones.</li></ol>' +
    (says.length ? '<p class="small muted">SimpleFIN says: ' + esc(says.join(' ')) + '</p>' : '') +
    '<div class="acts"><a class="tp-btn tp-ghost" target="_blank" rel="noopener" href="https://bridge.simplefin.org/">Open SimpleFIN</a><button class="tp-btn" data-act="bankRefresh">Check again</button></div>');
};
var _badgeLate = badgeItems;
badgeItems = function () {
  var out = _badgeLate(), seen = S.profile.badgeSeen || {};
  try { bankLateList().forEach(function (x) { var k = 'banklate:' + x.conn + ':' + x.date; if (!seen[k]) out.push({ key: k, icon: 'bell', title: x.conn + ' hasn’t sent new numbers since ' + shortDate(x.date), sub: 'Balances from it may be out of date. Tap for what to do.', act: 'bankLate' }); }); } catch (e) {}
  return out;
};

/* ====================================================================
   Simple view, second version (2026.12.28.2)
   Each Money page answers one question, laid out the same way every time: the question, one big number,
   one bar, one plain sentence, one goal, then the one list you came for. Everything else waits under "More".
   This replaces the first Simple view (the full page with some blocks folded) on Today, Spending, Accounts,
   Cards and Bills. Full view is untouched.
   ==================================================================== */
/* The one number for the week: the smaller of what your limit leaves (pay, minus bills and goals, minus what you've
   spent) and what checking can take (the most you could spend each day for five weeks without going under your
   cushion, so rent the day after payday counts now and not when it's too late). */
function weekRoom() {
  var td = today(), ws = weekStartOf(td), daysLeft = daysBetween(td, addDays(ws, 6)) + 1, L = spendLimit(), spent = r2(sumAmt(everyday(ws, td)));
  var o = { spent: spent, daysLeft: daysLeft, usual: L.ok ? L.week : null, by: '', left: null, pinch: '', why: null, short: 0 };
  var limLeft = L.ok ? r2(L.week - spent) : null, cashLeft = null;
  if (lastSnap()) {
    var f = forecast(35), fd = fcDaily().daily || 0, fl = floorOf('spend'), day = null;
    f.days.forEach(function (d, i) { if (!i) return; var free = d.chk + fd * i - fl; if (day == null || free / i < day) { day = free / i; o.pinch = d.d; o.short = r2(Math.max(0, -free)); } });
    if (day != null) { cashLeft = r2(day * daysLeft); (f.steps || []).forEach(function (s) { if (s.amt < 0 && !s.save && s.d <= o.pinch && (!o.why || s.amt < o.why.amt)) o.why = s; }); }
  }
  if (limLeft == null && cashLeft == null) return o;
  if (cashLeft != null && (limLeft == null || cashLeft < limLeft)) { o.left = cashLeft; o.by = 'cash'; } else { o.left = limLeft; o.by = 'limit'; }
  return o;
}
function s2Hero(q, label, big, pct, warn, line, goal, extra) {
  return '<div class="glass hero tp-rise s2hero"><span class="shine"></span><div class="s2q">' + esc(q) + '</div><span class="label">' + esc(label) + '</span><div class="big">' + big + '</div>' +
    (pct != null ? '<span class="bar"><i style="width:' + Math.max(2, Math.min(100, pct)).toFixed(1) + '%' + (warn ? ';background:var(--warn)' : '') + '"></i></span>' : '') +
    (line ? '<p class="s2line">' + line + '</p>' : '') + (extra || '') + (goal ? '<p class="s2goal"><b>Goal</b><span>' + goal + '</span></p>' : '') + '</div>';
}
function s2Today() {
  var w = weekRoom(); if (w.left == null) return '';
  var td = today(), fl = floorOf('spend'), left = Math.max(0, w.left), tot = w.spent + left, over = w.left < 0;
  var line = over ? (w.by === 'cash' && w.short > 0 ? 'Even with no spending, checking comes up <b>' + money(w.short) + ' short</b> on ' + shortDate(w.pinch) + '.' : 'You’re <b>' + money(-w.left) + '</b> past what this week can take.')
    : 'About <b>' + money(left / w.daysLeft) + ' a day</b>' + (w.daysLeft > 1 ? ' for the ' + w.daysLeft + ' days left this week.' : ' today.') + (w.spent > 0 ? ' Spent so far: ' + money(w.spent) + '.' : '');
  var why = w.by === 'cash' ? (w.why ? esc(String(w.why.label).replace(/ \(due .*$/, '')) + ' (' + money(-w.why.amt) + ') comes out ' + shortDate(w.why.d) + ', so this week is tighter' + (w.usual && w.usual > left ? ' than your usual ' + money(w.usual) : '') + '.' : 'Worked out from what’s in checking and what’s due.') : 'From your pay, after bills and goals.';
  var goal = w.by === 'cash' ? 'Keep checking above ' + money(fl) + ' through ' + shortDate(w.pinch) + '.' : 'Stay under ' + money(w.usual) + ' this week.';
  var np = nextPayday(addDays(td, 1)), pay = netPay((S.profile.pay || {}).amt);
  var tiles = '<div class="tp-stats s2stats"><div class="tp-stat"><span>In checking now</span><b>' + money(billCash()) + '</b></div>' + (np && pay ? '<div class="tp-stat"><span>Next payday</span><b>' + esc(hubWhen(np)) + '</b></div>' : '') + '</div>';
  return s2Hero('What can I spend this week?', 'Left to spend', money(left), tot > 0 ? w.spent / tot * 100 : 0, over, line + ' <span class="s2why">' + why + '</span>', goal) + tiles + s2Coming(4);
}
/* money in and out of checking over the next two weeks; bills that go on a card are left out, their card payment is what shows */
function s2Coming(n) {
  var td = today(), to = addDays(td, 14), rows = [], pay = netPay((S.profile.pay || {}).amt);
  if (pay) paydaysBetween(addDays(td, 1), to).forEach(function (d) { rows.push({ d: d, t: 'Payday', a: pay, up: 1 }); });
  eventsBetween(td, to).forEach(function (e) {
    if (e.type === 'stmt' || (e.type === 'due' && e.st === 'paid') || billOnCard(e)) return;
    if (e.type === 'bill' && e.bill && e.date === td) { var b = billById(e.bill); if (b && billInfo(b, td).st === 'paid') return; }
    var a = e.type === 'due' ? cardDueAmt(e) : e.amt; if (!a) return;
    rows.push({ d: e.date, t: String(e.title || '').replace(' payment due', ' payment'), a: a, up: e.type === 'inc' });
  });
  rows.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; }); rows = rows.slice(0, n || 4);
  return rows.length ? '<div class="tp-sect"><span>Coming up in checking</span></div><div class="glass">' + rows.map(function (r) { return '<div class="tp-row static">' + dateBox(r.d) + '<span class="tp-t"><b>' + esc(r.t) + '</b></span><span class="amt' + (r.up ? ' up' : '') + '">' + (r.up ? '+' : '−') + money(r.a) + '</span></div>'; }).join('') + '</div>' : '';
}
function s2Spending() {
  var td = today(), L = spendLimit(), list = everyday(monthStart(td), td), spent = r2(sumAmt(list)), mon = MONTHS[parseD(td).getMonth()], by = {};
  list.forEach(function (x) { var c = x.cat || 'Other'; by[c] = (by[c] || 0) + (+x.amt || 0); });
  var cats = Object.keys(by).map(function (k) { return { k: k, a: by[k] }; }).filter(function (c) { return c.a > 0; }).sort(function (a, b) { return b.a - a.a; }).slice(0, 4), top = cats.length ? cats[0].a : 0;
  var over = L.ok && spent > L.month;
  var line = (!L.ok ? '' : over ? '<b>' + money(spent - L.month) + ' over</b> your ' + money(L.month) + ' for the month.' : '<b>' + money(L.month - spent) + ' left</b> of your ' + money(L.month) + ' for the month.') + ' <span class="s2why">Everyday purchases on cards and accounts. Bills aren’t counted here.</span>';
  var vis = cats.length ? '<div class="s2cats">' + cats.map(function (c) { return '<div class="s2cat"><span>' + esc(c.k) + '</span><span class="bar thin"><i style="width:' + Math.max(3, c.a / top * 100).toFixed(1) + '%"></i></span><b>' + money(c.a) + '</b></div>'; }).join('') + '</div>' : '';
  return s2Hero('Where is my money going?', 'Spent in ' + mon, money(spent), L.ok ? spent / L.month * 100 : null, over, line, L.ok ? 'Keep everyday spending under ' + money(L.month) + ' a month.' : '', vis);
}
function s2Accounts() {
  var have = 0, owe = cardsOwed();
  S.accounts.forEach(function (a) { if (a.closed) return; var b = acctBal(a.id); if (a.kind === 'loan') owe += b; else have += b; });
  var low = lastSnap() ? forecast(35).low : null, fl = floorOf('spend');
  var goal = low ? 'Keep checking above ' + money(fl) + '. ' + (low.y < fl ? 'At your usual spending it dips to ' + money(low.y) + ' on ' + shortDate(low.d) + '.' : 'Its lowest point ahead is ' + money(low.y) + ' on ' + shortDate(low.d) + '.') : '';
  return s2Hero('What do I have, and what do I owe?', 'You have', money(have), null, false, 'You owe <b>' + money(owe) + '</b> on cards and loans.', goal);
}
function s2Cards() {
  var td = today(), owe = r2(cardsOwed()), lim = 0, used = 0;
  S.cards.forEach(function (c) { if (c.off || !(+c.limit > 0)) return; lim += +c.limit; used += cardBal(c); });
  var nx = eventsBetween(td, addDays(td, 45)).filter(function (e) { return e.type === 'due' && e.st !== 'paid' && cardDueAmt(e) > 0; })[0];
  var line = nx ? 'Next payment: <b>' + money(cardDueAmt(nx)) + '</b> to ' + esc(String(nx.title).replace(/ payment due$/, '')) + ' by <b>' + dowDate(nx.date) + '</b>.' : 'No card payment is on the calendar for the next six weeks. Add each card’s due date to see it here.';
  var g = (S.goals || []).filter(function (x) { return x.kind === 'payoff' && goalLeft(x) > 0; })[0];
  var goal = g ? esc(g.name) + (g.due ? ' by ' + MON[parseD(g.due).getMonth()] + ' ' + parseD(g.due).getFullYear() : '') + (+g.monthly > 0 ? ', ' + money(+g.monthly) + ' a month' : '') + '.' : 'Pay each card by its due date.';
  return s2Hero('What do I owe on cards, and when do I pay?', 'You owe', money(owe), lim ? used / lim * 100 : null, lim && used / lim >= 0.3, line + (lim ? ' <span class="s2why">' + Math.round(used / lim * 100) + '% of your card limits is in use.</span>' : ''), goal);
}
function s2Bills() {
  var td = today(), n = 0, paid = 0, mon = MONTHS[parseD(td).getMonth()];
  S.bills.forEach(function (b) { if (b.off) return; var i = billInfo(b, td); if (!i.d) return; n++; if (i.st === 'paid' || i.st === 'past') paid++; });
  var evs = eventsBetween(td, addDays(td, 35)).filter(function (e) { if (e.type !== 'bill' || !e.amt) return false; if (e.date === td && e.bill) { var b = billById(e.bill); if (b && billInfo(b, td).st === 'paid') return false; } return true; });
  var next = evs[0], big = null; evs.forEach(function (e) { if (e.date <= addDays(td, 14) && !billOnCard(e) && (!big || e.amt > big.amt)) big = e; });
  var line = (n ? '<b>' + paid + ' of ' + n + '</b> have come out in ' + mon + '.' : 'Add each bill once and Tally keeps track of it.') + (next ? ' Next: <b>' + esc(next.title) + ', ' + money(next.amt) + '</b> on ' + shortDate(next.date) + '.' : '');
  return s2Hero('What has to be paid every month?', 'Bills each month', money(monthlyBills()), n ? paid / n * 100 : null, false, line, big ? 'Have ' + money(big.amt) + ' in checking by ' + shortDate(big.date) + ' for ' + esc(big.title) + '.' : '');
}
var SIMPLE2 = {
  home: { head: s2Today, keep: function () { return null; }, more: 'More on Today' },
  spending: { head: s2Spending, keep: function () { return /^Purchases/; }, more: 'More about your spending' },
  accounts: { head: s2Accounts, keep: function () { return S.accounts.some(function (a) { return !a.closed && (a.kind === 'invest' || a.kind === 'retire'); }) ? /^Cash|^Investing|^Owed/ : /^Cash|^Owed/; }, more: 'More about your accounts' },
  cards: { head: s2Cards, keep: function () { return /^Your cards/; }, more: 'More about your cards' },
  bills: { head: s2Bills, keep: function () { return /^Your bills/; }, more: 'More about your bills' }
};
function simple2(v, html) {
  var cfg = SIMPLE2[v], head = cfg.head(); if (!head) return html;
  var box = document.createElement('div'); box.innerHTML = html;
  /* the first Simple view already folded part of the page: lay it flat again, then sort it our way */
  [].slice.call(box.children).forEach(function (m) { if (m.tagName !== 'DETAILS' || !m.classList.contains('morebox')) return; var inn = null; [].forEach.call(m.children, function (c) { if (c.classList.contains('morein')) inn = c; }); if (!inn) return; while (inn.firstChild) box.insertBefore(inn.firstChild, m); m.remove(); });
  /* the full view's weekly hero moves under "More"; its own per-day pace would argue with the number above, so that line is left off */
  if (v === 'home') [].forEach.call(box.querySelectorAll('.hero .heroSub'), function (e) { e.remove(); });
  var top = [], keep = [], rest = [], foot = [], cur = null, KEEP = cfg.keep();
  [].slice.call(box.children).forEach(function (el) {
    var c = ' ' + el.className + ' ';
    if (c.indexOf(' top ') >= 0 || c.indexOf(' banklatebox ') >= 0) { top.push(el); cur = null; return; }
    if (c.indexOf(' homefoot ') >= 0) { foot.push(el); cur = null; return; }
    if (c.indexOf(' tp-sect ') >= 0) { var t = (el.firstElementChild ? el.firstElementChild.textContent : el.textContent).trim(); cur = KEEP && KEEP.test(t) ? keep : rest; cur.push(el); return; }
    (cur || rest).push(el);
  });
  /* a long list shows its first eight rows; the rest open in place */
  keep.forEach(function (el) {
    if (!el.classList.contains('glass')) return; var rows = [].filter.call(el.children, function (c) { return c.classList.contains('tp-row') || c.classList.contains('rowwrap'); }); if (rows.length <= 12) return;
    var d = document.createElement('details'); d.className = 's2all'; d.innerHTML = '<summary>Show all ' + rows.length + TP.svg('chev') + '</summary>'; rows.slice(8).forEach(function (r) { d.appendChild(r); }); el.appendChild(d);
  });
  var out = function (a) { return a.map(function (e) { return e.outerHTML; }).join(''); };
  return out(top) + head + out(keep) + moreBox(out(rest), cfg.more) + out(foot);
}
Object.keys(SIMPLE2).forEach(function (v) {
  var prev = PAGES[v]; if (!prev) return;
  PAGES[v] = function () { var h = prev.apply(this, arguments); if (!simpleOn()) return h; try { return simple2(v, h); } catch (e) { return h; } };
});
/* the home screen's Money tile shows the same number as Today */
var _hubInfo2 = hubInfo;
hubInfo = function () { var o = _hubInfo2(); try { if (simpleOn()) { var w = weekRoom(); if (w.left != null) o.money = w.left >= 0 ? money(w.left) + ' left this week' : 'Nothing left this week'; } } catch (e) {} return o; };
/* the forecast chart sits under "More" in Simple view: draw it when that opens (it can't measure itself while hidden) */
document.addEventListener('toggle', function (e) { var t = e.target; if (t && t.open && t.classList && t.classList.contains('morebox') && t.querySelector('#fcvsc')) { try { fcvInit(); } catch (x) {} } }, true);

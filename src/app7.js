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
  var main = document.querySelector('#app > main.tp-wrap'); DUO.anc = null; if (!main || !window.scrollY) return;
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
  if (n < 2) { if (anchor && anchor.isConnected && window.scrollY) window.scrollBy(0, anchor.getBoundingClientRect().top - aTop); duoMark(); return; }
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
  if (form0 || (blocks.length === 2 && Math.min(hs[0], hs[1]) < 0.15 * Math.max(hs[0], hs[1]))) { duoFlat(main); if (anchor && anchor.isConnected && window.scrollY) window.scrollBy(0, anchor.getBoundingClientRect().top - aTop); duoMark(); return; }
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
  lc.style.paddingTop = ph ? Math.max(0, Math.round(ph + 8 - (lc.getBoundingClientRect().top + window.scrollY))) + 'px' : '';
  duoSects(main);
  if (anchor && anchor.isConnected && window.scrollY) window.scrollBy(0, anchor.getBoundingClientRect().top - aTop);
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
   Open (home-screen app): iOS keeps a band about 82 tall across the top with the clock in it, and taps in that band
   never reach the page (WebKit bug 261053). Sometimes the page runs under the band (full height: 951 upright, 669
   sideways) and sometimes it already starts below it (82 shorter). --band is the part of the band that lies over
   the page, worked out from the real height, and everything tappable starts below it. Nothing sits beside the
   open pill, so --pill-w and --pill-h are only set when folded. */
function duoPill() {
  var lo = Math.min(screen.width, screen.height), hi = Math.max(screen.width, screen.height), duo = lo === 466 && hi === 678;
  var sa = navigator.standalone === true || !!(window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  var W = duoW(), H = innerHeight, w = 0, h = 0, band = 0, fold = duo && W === lo && H > W, side = duo && sa && !fold && W > H;
  if (fold) { w = 84; h = 245; }
  else if (duo && sa && W >= 640) band = Math.max(0, 82 - Math.max(0, (W > H ? 669 : 951) - H));
  var r = document.documentElement; r.style.setProperty('--pill-w', w + 'px'); r.style.setProperty('--pill-h', h + 'px'); r.style.setProperty('--band', band + 'px');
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
duoPill(); addEventListener('resize', duoPill);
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
  if (!top) { clear(); if (pf) beside(245 + 8); return; } /* the check-in steps: no header, still keep clear of the pill */
  var who = top.querySelector(':scope > .who'), after = false, btns = [];
  /* Together: the header keeps its one bell; the section tabs go down the strip instead, where there is room for all of them */
  [].slice.call(top.children).forEach(function (el) { if (el === who) { after = true; return; } if (after) btns.push(el); });
  if (!rail && !btns.length) { clear(); if (pf) beside(245 + 8); return; }
  if (!rail) { rail = document.createElement('div'); rail.className = 'duorail'; main.appendChild(rail); }
  btns.forEach(function (b) { rail.appendChild(b); });
  clear();
  if (!pf) return; /* open sideways: the column is fixed at the screen edge and the page is already inset for it */
  for (var pass = 0; pass < 2; pass++) beside(rail.offsetTop + rail.offsetHeight + 8, rail);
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
    if (!document.documentElement.classList.contains('pillfold')) { set(false); return; }
    var t = e.target, el = t === document ? document.scrollingElement : t, y = el ? el.scrollTop : 0;
    if (t !== document) { lastY = y; return; } /* inner scroll boxes don't move the page bars */
    if (y < 160) set(false); else if (y - lastY > 6) set(true); else if (lastY - y > 6) set(false);
    if (Math.abs(y - lastY) > 6 || y < 160) lastY = y;
  }, { capture: true, passive: true });
  var _ar = afterRender; afterRender = function () { var r = _ar.apply(this, arguments); set(false); lastY = window.scrollY; return r; };
  addEventListener('resize', function () { if (!document.documentElement.classList.contains('pillfold')) set(false); });
})();

/* open sideways: iOS may keep the top ~82 px for itself (the dark band with the clock), so the page starts lower
   than the screen. Start the right-edge column just under the clock pill in page terms, and size its buttons
   so the header icons and the tabs below them never overlap, whatever height iOS gives the page. */
function duoSide() {
  var r = document.documentElement; if (!r.classList.contains('pillside')) return;
  var H = innerHeight, off = Math.max(0, 669 - H), top = Math.max(10, 116 - off);
  var n = document.querySelectorAll('.duorail > *').length, m = document.querySelectorAll('#app > .nav > button').length;
  var gap = 4, room = H - top - 12 - 16 - 8 - gap * (n + m); /* 16 between the two groups, 8 for the bar's padding */
  var b = Math.max(32, Math.min(44, Math.floor(room / Math.max(1, n + m))));
  if (b < 36) gap = 2;
  r.style.setProperty('--rt', top + 'px'); r.style.setProperty('--rb', b + 'px'); r.style.setProperty('--rg', gap + 'px');
}
var _afterRender90 = afterRender; afterRender = function () { var x = _afterRender90.apply(this, arguments); try { duoSide(); } catch (e) {} return x; };
addEventListener('resize', function () { setTimeout(duoSide, 150); });

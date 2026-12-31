/* If Tally can't open, say so and offer a way out, instead of a blank screen.
   In its own script tag, before the app and using nothing from it, so it still runs when the app's script doesn't. */
window.SAFE = (function () {
  var up = false, errs = [];
  function note(m) {
    errs.push({ at: new Date().toISOString(), m: String(m).slice(0, 200) });
    try { var l = JSON.parse(localStorage.getItem('tally.errs') || '[]'); localStorage.setItem('tally.errs', JSON.stringify(l.concat(errs.slice(-1)).slice(-20))); } catch (e) {}
  }
  addEventListener('error', function (e) { if (e.message) { note(e.message + ' @' + (e.lineno || 0)); if (!up) setTimeout(show, 50); } });
  addEventListener('unhandledrejection', function (e) { note((e.reason && e.reason.message) || e.reason || 'promise'); });
  function raw() { try { return localStorage.getItem('tally.state.v1') || localStorage.getItem('tally.state.broken') || ''; } catch (e) { return ''; } }
  function btn(t, f) { var b = document.createElement('button'); b.className = 'tp-btn tp-block'; b.style.marginTop = '10px'; b.textContent = t; b.addEventListener('click', f); return b; }
  function show() {
    if (up || document.getElementById('safe')) return;
    var app = document.getElementById('app') || document.body, d = document.createElement('div'); d.id = 'safe'; d.className = 'glass pad';
    d.style.cssText = 'max-width:440px;margin:calc(90px + env(safe-area-inset-top)) auto 0;padding:22px';
    d.innerHTML = '<h2 style="margin:0 0 8px">Tally couldn\u2019t open</h2><p style="margin:0 0 8px">Your data is still on this phone. Nothing was erased.</p>';
    d.appendChild(btn('Try again', function () { location.replace(location.pathname + '?r=' + Date.now()); }));
    if (navigator.serviceWorker && navigator.serviceWorker.controller) d.appendChild(btn('Open the last version that worked', function () { location.replace(location.pathname + '?lastgood=1'); }));
    if (raw()) d.appendChild(btn('Save a copy of my data', function () {
      var f = new Blob([raw()], { type: 'application/json' }), a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = 'tally-backup-' + new Date().toISOString().slice(0, 10) + '.json'; document.body.appendChild(a); a.click(); a.remove();
    }));
    var p = document.createElement('p'); p.className = 'small muted'; p.style.margin = '14px 0 0'; p.textContent = 'What went wrong: ' + ((errs[0] && errs[0].m) || 'it didn\u2019t start'); d.appendChild(p);
    app.innerHTML = ''; app.appendChild(d);
  }
  addEventListener('DOMContentLoaded', function () { setTimeout(show, 3000); }); /* the whole page has arrived by now, so a slow connection doesn't set this off */
  return { ok: function (v) {
    up = true;
    /* tell the service worker this build opened, so it can be the copy used when the site can't be reached */
    if (navigator.serviceWorker) navigator.serviceWorker.ready.then(function (r) { if (r.active) r.active.postMessage({ good: v }); }).catch(function () {});
  }, show: show };
})();

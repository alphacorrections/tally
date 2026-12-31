/* ---------- update check: version.json next to the page says what's live ---------- */
var UPD = { last: 0, shown: '' };
function verCmp(a, b) { var x = String(a).split('.'), y = String(b).split('.'); for (var i = 0; i < Math.max(x.length, y.length); i++) { var d = (+x[i] || 0) - (+y[i] || 0); if (d) return d; } return 0; }
function checkUpdate() {
  if (!/^https?:/.test(location.protocol) || Date.now() - UPD.last < 60000) return; UPD.last = Date.now();
  fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
    if (!j || !j.version || verCmp(j.version, APP_VERSION) <= 0 || UPD.shown === j.version) return;
    UPD.shown = j.version; var b = document.createElement('button'); b.className = 'updbar'; b.setAttribute('data-act', 'doUpdate'); b.setAttribute('data-v', j.version);
    b.innerHTML = '<b>Update ready</b><span>' + esc(j.note || 'Tap to refresh') + '</span><i>Refresh</i>'; document.body.appendChild(b);
  }).catch(function () {});
}
ACT.doUpdate = function (d) { location.replace(location.pathname + '?v=' + encodeURIComponent(d.v)); };
document.addEventListener('visibilitychange', function () { if (!document.hidden) checkUpdate(); });
setInterval(checkUpdate, 30 * 60000);
setTimeout(checkUpdate, 2500);

/* ---------- boot ---------- */
applyLook();
render();
if (window.SAFE) SAFE.ok(APP_VERSION); /* the first screen is up: this build works on this phone */
window._lastPull = Date.now();
Sync.start();
shBoot();
setTimeout(function () { if (BANK.on()) BANK.refresh(false); }, 1500);
/* coming back to the app (from another app, a notification, or the phone waking) checks the bank too */
document.addEventListener('visibilitychange', function () { if (!document.hidden && BANK.on()) setTimeout(function () { BANK.refresh(false); }, 800); });

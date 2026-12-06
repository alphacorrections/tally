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
/* one-tap reconnect (older Sheet setup): a link ending in #sync=<code> asks first, then saves the Sheet URL and key on this device */
(function () {
  var m = /#sync=([A-Za-z0-9_\-]+)/.exec(location.hash || ''); if (!m) return;
  try { var o = JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))); if (!CLOUD.on() && /^https:\/\/script\.google\.com\//.test(o.u) && o.k) window.OLDLINK = { kind: 'sync', u: o.u, k: o.k }; } catch (e) {}
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; }
})();
function connectLink() { var c = btoa(JSON.stringify({ u: Sync.cfg.url, k: Sync.cfg.key })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); return location.href.split('#')[0] + '#sync=' + c; }
applyLook();
render();
if (window.OLDLINK) oldLinkAsk();
window._lastPull = Date.now();
Sync.start();
shBoot();
setTimeout(function () { if (BANK.on()) BANK.refresh(false); }, 1500);

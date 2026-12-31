/* Tally service worker: notifications, the icon badge, and a spare copy of the app for when the site can't be reached.
   The live site always comes first, so updates arrive the way they always have. The spare is only used when the site
   doesn't answer in 5 seconds or answers with an error, and a build only becomes the spare after it has opened on this
   phone (the page says {good: version}), so a broken release can't replace a working copy.
   A push arrives empty. This asks Tally's server what to show for this device, then shows it. */
var FN = 'https://xklfnsqypmsqvcernpwq.supabase.co/functions/v1/push';
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
var SHELL = 'tally-shell', HOME = self.registration.scope;
function late(p, ms) { return Promise.race([p, new Promise(function (_, no) { setTimeout(function () { no(new Error('slow')); }, ms); })]); }
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.mode !== 'navigate' || e.request.method !== 'GET' || u.origin + u.pathname !== HOME) return; /* everything else goes straight to the network */
  e.respondWith((async function () {
    var c = null, good = null;
    try { c = await caches.open(SHELL); good = await c.match('good'); } catch (err0) { /* no storage: just use the network */ }
    if (u.searchParams.has('lastgood') && good) return good;
    try {
      var r = await (good ? late(fetch(e.request), 5000) : fetch(e.request));
      if (r.ok) { if (c) e.waitUntil(c.put('next', r.clone()).catch(function () {})); return r; }
      return good || r;
    } catch (err) { if (good) return good; throw err; }
  })());
});
self.addEventListener('message', function (e) {
  if (!e.data || !e.data.good) return;
  e.waitUntil((async function () {
    try {
      var c = await caches.open(SHELL), n = await c.match('next') || await late(fetch(HOME, { cache: 'no-store' }), 15000);
      /* only the build that said it opened */
      if (n.ok && (await n.clone().text()).indexOf("APP_VERSION = '" + e.data.good + "'") > 0) await c.put('good', n);
      await c.delete('next');
    } catch (err) { /* no room or no signal: the older spare stays */ }
  })());
});
self.addEventListener('push', function (e) {
  e.waitUntil((async function () {
    var items = [], badge = null;
    try {
      var sub = await self.registration.pushManager.getSubscription();
      if (sub) {
        var r = await fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'pull', endpoint: sub.endpoint }), signal: AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined });
        var j = await r.json(); items = j.items || []; badge = j.badge;
      }
    } catch (err) { /* offline: fall through to the plain note below */ }
    /* phones require every push to show something */
    if (!items.length) items = [{ title: 'Tally', body: 'Something needs a look.', tag: 'tally', url: '' }];
    for (var i = 0; i < items.length; i++) {
      var n = items[i];
      await self.registration.showNotification(n.title, { body: n.body || '', tag: n.tag || undefined, icon: 'icon-192.png', badge: 'icon-192.png', data: { url: n.url || '' } });
    }
    if (badge != null && self.navigator && self.navigator.setAppBadge) { try { if (badge > 0) await self.navigator.setAppBadge(badge); else await self.navigator.clearAppBadge(); } catch (err2) { /* no badge on this device */ } }
  })());
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var go = String((e.notification.data && e.notification.data.url) || '').replace(/^#/, '');
  e.waitUntil((async function () {
    var all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (var i = 0; i < all.length; i++) { if ('focus' in all[i]) { await all[i].focus(); if (go) all[i].postMessage({ go: go }); return; } }
    if (self.clients.openWindow) await self.clients.openWindow(self.registration.scope + (go ? '#' + go : ''));
  })());
});

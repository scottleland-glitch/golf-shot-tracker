/* Strokewise iPhone app (Capacitor) – only does anything inside the native app; on the website it returns straight away.
 * · The app's sharing (rounds, backups, PDFs, story images, live links) goes through iOS's own share sheet: the file is written
 *   to the app's cache folder and handed to the Share plugin, so it works the same as Safari's navigator.share.
 */
(function () {
  'use strict';
  var C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  window.STROKEWISE_NATIVE = true;
  var plug = function (n) { try { return (C.registerPlugin ? C.registerPlugin(n) : null) || (C.Plugins && C.Plugins[n]); } catch (e) { return C.Plugins && C.Plugins[n]; } };
  var Share = plug('Share'), FS = plug('Filesystem'), App = plug('App');
  // v303 round links: Safari's "Add it in the Strokewise iPhone app" opens strokewise://round?id=… → the app shows "Add this round?".
  // app.js may not be running yet on a cold start, so the id waits in STROKEWISE_PENDING_ROUND until it is.
  var openRound = function (url) {
    var m = /(?:[?&]round=|strokewise:\/\/round\?id=)([A-Za-z0-9]{24,64})/.exec(String(url || '')); if (!m) return;
    if (typeof window.STROKEWISE_OPEN_ROUND === 'function') window.STROKEWISE_OPEN_ROUND(m[1]); else window.STROKEWISE_PENDING_ROUND = m[1];
  };
  if (App) {
    try { App.addListener('appUrlOpen', function (e) { openRound(e && e.url); }); } catch (e) {}
    try { App.getLaunchUrl().then(function (r) { openRound(r && r.url); }, function () {}); } catch (e) {}
  }
  // v305 Sign in with Apple: the watch build's local plugin (StrokewiseWatch) has appleSignIn; offered only when the build turned it on
  // (STROKEWISE_APPLE_SIGNIN=1 → Info.plist flag + entitlement). app.js reads window.STROKEWISE_AUTH.
  var W = plug('StrokewiseWatch');
  if (W && W.appleAvailable) { try { W.appleAvailable().then(function (r) { if (r && r.available) window.STROKEWISE_AUTH = { bundleId: 'com.strokewise.app', apple: function (o) { return W.appleSignIn({ nonce: o && o.nonce }); } }; }, function () {}); } catch (e) {} }
  // v309 subscription (StoreKit 2) + Keychain: the same local plugin; on only when the build turned it on (STROKEWISE_PAYWALL=1). app.js reads
  // window.STROKEWISE_STORE: products(ids), purchase(id), entitlement(), restore(), kcGet(key), kcSet(key, value), onChange(fn).
  if (W && W.storeAvailable) { try { W.storeAvailable().then(function (r) { if (!r || !r.available) return;
    window.STROKEWISE_STORE = { products: function (ids) { return W.storeProducts({ ids: ids }).then(function (o) { return (o && o.products) || []; }); },
      purchase: function (id) { return W.storePurchase({ id: id }); }, entitlement: function () { return W.storeEntitlement(); }, restore: function () { return W.storeRestore(); }, manage: function () { return W.storeManage(); }, /* v370 Apple's Manage / Cancel sheet */
      kcGet: function (k) { return W.keychainGet({ key: k }).then(function (o) { return o && o.value != null ? o.value : null; }); }, kcSet: function (k, v) { return W.keychainSet({ key: k, value: String(v) }); },
      onChange: function (fn) { try { W.addListener('storeChange', fn); } catch (e) {} } };
    if (typeof window.STROKEWISE_STORE_READY === 'function') window.STROKEWISE_STORE_READY(); }, function () {}); } catch (e) {} }
  // v371: links that open in a new page (Terms, Privacy, Support, the guide, course-data credits…) open in Safari's in-app sheet with a Done button,
  // instead of replacing the app's own page. The app's own pages are opened from the web copy (app.strokewise.app – the same files), since the
  // sheet only shows web addresses. Older builds without openPage, or if the sheet can't open: the link opens as before.
  if (W) document.addEventListener('click', function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('a[target="_blank"]') : null; if (!a || ev.defaultPrevented) return;
    var raw = a.getAttribute('href') || '', u; try { u = new URL(raw, location.href); } catch (e) { return; }
    var url = u.origin === location.origin ? 'https://app.strokewise.app' + u.pathname + u.search + u.hash : /^https?:$/.test(u.protocol) ? u.href : null;
    if (!url) return; ev.preventDefault();
    Promise.resolve().then(function () { return W.openPage({ url: url }); }).catch(function () { window.open(raw, '_blank'); });
  }, true);
  if (!Share) return;
  var abort = function () { var e; try { e = new DOMException('Share canceled', 'AbortError'); } catch (x) { e = new Error('Share canceled'); e.name = 'AbortError'; } return e; };
  var b64 = function (file) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(',')[1] || ''); }; r.onerror = function () { no(r.error); }; r.readAsDataURL(file); }); };
  var safe = function (n, i) { return (String(n || 'strokewise-' + i).replace(/[^\w.\- ]+/g, '_').slice(-80)) || 'file-' + i; };
  navigator.canShare = function (d) { return !!d && (!!(d.files && d.files.length && FS) || !!(d.text || d.url || d.title)); };
  navigator.share = function (d) {
    d = d || {};
    var files = d.files && d.files.length && FS ? Promise.all([].map.call(d.files, function (f, i) {
      return b64(f).then(function (data) { return FS.writeFile({ path: safe(f.name, i), data: data, directory: 'CACHE' }); }).then(function (w) { return w.uri; }); })) : Promise.resolve(null);
    return files.then(function (uris) {
      var o = {}; if (d.title) o.title = d.title; if (d.text) o.text = d.text; if (d.url) o.url = d.url; if (uris) o.files = uris;
      return Share.share(o);
    }).then(function () {}, function (e) { if (/cancel/i.test(String(e && (e.message || e)))) throw abort(); throw e; });
  };
})();

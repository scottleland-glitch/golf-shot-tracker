/* v314 (Scott): Light / Dark / Match my iPhone.
 * Dark is warm charcoal (#262624, like the Claude app), not black. Two halves:
 *  · dark.css – made from styles.css by tools/make-dark.js with the colour rules below (run it after changing styles.css;
 *    tests/theme.test.js fails when dark.css is out of date).
 *  · colours written straight into the page by the app's JavaScript (style="…", SVG fill / stroke) are mapped the same way
 *    as they arrive (fix(), on every change to the page), so charts and cards built in code follow too.
 * Photos, the course maps on canvas and the already-black pages (practice timer, test step-through) are left as they are.
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.THEME = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  var KEY = 'golfsg.theme.v1'; // 'light' | 'dark' | 'auto' (match the iPhone); default 'light'
  var WARM_H = 45, WARM_S = 0.05;

  // ---------- colours ----------
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rgb2hsl(r, g, b) { r /= 255; g /= 255; b /= 255; var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, s = 0, d = mx - mn;
    if (d) { s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
    return [h, s, l]; }
  function hsl2rgb(h, s, l) { h = ((h % 360) + 360) % 360 / 360; var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    var f = function (t) { t = t < 0 ? t + 1 : t > 1 ? t - 1 : t; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    return [Math.round(f(h + 1 / 3) * 255), Math.round(f(h) * 255), Math.round(f(h - 1 / 3) * 255)]; }
  var NAMED = { white: [255, 255, 255], black: [0, 0, 0], '#fff': [255, 255, 255], '#000': [0, 0, 0] };
  /** role: text | bg | border | fill | shadow → the dark version of one colour (r, g, b 0–255). */
  function mapRGB(c, role) {
    var hsl = rgb2hsl(c[0], c[1], c[2]), h = hsl[0], s = hsl[1], l = hsl[2], sat = s >= 0.25 && l > 0.06 && l < 0.97;
    if (role === 'fill') role = l >= 0.5 ? (sat && l <= 0.8 ? 'keep' : 'bg') : (sat && l >= 0.3 ? 'keep' : 'text');
    if (role === 'shadow') role = l >= 0.5 ? 'bg' : 'keep';
    if (role === 'keep') return c;
    if (role === 'raise') role = !sat && l >= 0.5 ? 'raise' : 'bg'; // a selected chip / tab: a white pill on light → a lighter pill on dark
    if (role === 'raise') return hsl2rgb(WARM_H, WARM_S, 0.3 + (1 - l) * 0.1);
    if (!sat) { // greys (made warm, like the Claude app)
      var nl = role === 'text' ? (l < 0.62 ? 0.97 - l * 0.45 : l) // v335 (Scott): brighter text
        : role === 'border' ? (l >= 0.5 ? 0.52 + (1 - l) * 0.15 : 0.7) // v335: borders a step lighter so buttons and pills show their edge
        : (l >= 0.5 ? 0.145 + (1 - l) * 0.35 : 0.36 + (0.5 - l) * 0.1);
      return hsl2rgb(WARM_H, WARM_S, clamp(nl, 0, 1));
    }
    if (role === 'text' && s < 0.5 && l < 0.4) return hsl2rgb(WARM_H, WARM_S, clamp(0.97 - l * 0.45, 0, 1)); // v335: slate / navy text (headings, labels) → bright warm white, not a dim blue-grey
    var red = (h <= 20 || h >= 330) && s >= 0.35;
    if (red && (role === 'text' || role === 'border')) return hsl2rgb(8, 0.85, 0.72); // v315 (Scott): reds → a soft coral that reads on charcoal
    if (role === 'text' && l < 0.62) return hsl2rgb(h, Math.min(s, 0.7), clamp(0.74 + (0.45 - l) * 0.1, 0.72, 0.8)); // v335: brighter coloured text
    if (role === 'text' || role === 'border') { if (l < 0.5) return hsl2rgb(h, Math.min(s, 0.6), clamp(0.72 + (0.45 - l) * 0.1, 0.68, 0.8)); return c; }
    if (l > 0.6) return hsl2rgb(h, Math.min(s, 0.35), 0.17 + (1 - l) * 0.3); // a pale / light tint behind something → a dark tint
    return c; // a strong colour (brand green, red buttons) stays
  }
  function hex(c) { return '#' + c.map(function (v) { return ('0' + clamp(v, 0, 255).toString(16)).slice(-2); }).join(''); }
  var RX = /#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3,4}\b|rgba?\([^)]*\)|\b(?:white|black)\b/g;
  var memo = {};
  /** Every colour in a CSS value (a gradient, a shadow, a border shorthand) mapped for one role. */
  function mapValue(v, role) {
    if (!v || v.indexOf('url(') >= 0 && !/gradient/.test(v)) return v;
    var k = role + '|' + v; if (memo[k] != null) return memo[k];
    var out = String(v).replace(RX, function (m) {
      var c, a = null, t = m.toLowerCase();
      if (NAMED[t]) c = NAMED[t].slice();
      else if (t[0] === '#') { var x = t.slice(1); if (x.length <= 4) x = x.split('').map(function (q) { return q + q; }).join('');
        c = [parseInt(x.slice(0, 2), 16), parseInt(x.slice(2, 4), 16), parseInt(x.slice(4, 6), 16)]; if (x.length === 8) a = parseInt(x.slice(6, 8), 16) / 255; }
      else { var n = t.replace(/rgba?\(|\)/g, '').split(/[\s,\/]+/).filter(Boolean); if (n.length < 3 || n.some(function (q, i) { return i < 3 && /%/.test(q); })) return m;
        c = [+n[0], +n[1], +n[2]]; if (n.length > 3) a = /%$/.test(n[3]) ? parseFloat(n[3]) / 100 : +n[3]; }
      if (c.some(isNaN)) return m;
      var d = mapRGB(c, role);
      if (a != null && role === 'border' && a > 0) a = clamp(a * 3.5, 0.45, 1); // v335: faint (see-through) edges made visible on charcoal
      return a == null ? hex(d) : 'rgba(' + d[0] + ', ' + d[1] + ', ' + d[2] + ', ' + (+a.toFixed(3)) + ')';
    });
    memo[k] = out; return out;
  }
  var ROLE = { color: 'text', 'caret-color': 'text', '-webkit-text-fill-color': 'text', 'text-decoration-color': 'text',
    background: 'bg', 'background-color': 'bg', 'background-image': 'bg',
    border: 'border', 'border-color': 'border', 'border-top': 'border', 'border-right': 'border', 'border-bottom': 'border', 'border-left': 'border',
    'border-top-color': 'border', 'border-right-color': 'border', 'border-bottom-color': 'border', 'border-left-color': 'border', outline: 'border', 'outline-color': 'border',
    fill: 'fill', stroke: 'fill', 'stop-color': 'fill', 'flood-color': 'fill', 'box-shadow': 'shadow', 'text-shadow': 'shadow', '-webkit-box-shadow': 'shadow' };
  function roleOf(prop, name) { var p = String(prop).toLowerCase().trim();
    if (p.indexOf('--') === 0) { var n = name || p; if (/green|brand|accent/.test(n)) return 'keep'; if (/red|blue|neg|warn|err|danger/.test(n) && !/bg|soft|line/.test(n)) return 'text'; return /ink|text|muted|fg|font/.test(n) ? 'text' : /line|border|rule/.test(n) ? 'border' : /bg|soft|card|paper|sel|frost|glass/.test(n) ? 'bg' : 'fill'; }
    return ROLE[p] || null; }

  // ---------- the page ----------
  function mode() { try { var m = localStorage.getItem(KEY); return m === 'dark' || m === 'auto' ? m : 'light'; } catch (e) { return 'light'; } }
  function systemDark() { try { return !!(root.matchMedia && root.matchMedia('(prefers-color-scheme: dark)').matches); } catch (e) { return false; } }
  function isDark() { var m = mode(); return m === 'dark' || (m === 'auto' && systemDark()); }
  var SKIP = '.sgspage, .ptpage, .supage, .suwel, .sgtintro, .tlpage, .stepcard, .sthole, .drart, .nodark'; // already dark (or meant to stay as it is)
  /** Map the colours the app wrote into the page (style="", SVG attributes) under node. */
  function fix(node) {
    if (!isDark() || !node || !node.querySelectorAll) return;
    var list = [node].concat([].slice.call(node.querySelectorAll('[style],[fill],[stroke],[stop-color]')));
    list.forEach(function (el) {
      if (!el.getAttribute || el.__dk || (el.closest && el.closest(SKIP))) return; el.__dk = 1;
      var isText = /^(text|tspan|textPath)$/i.test(el.tagName);
      ['fill', 'stroke', 'stop-color'].forEach(function (a) { var v = el.getAttribute(a); if (v && v !== 'none' && !/^url/.test(v)) el.setAttribute(a, mapValue(v, isText && a === 'fill' ? 'text' : 'fill')); });
      var st = el.getAttribute('style'); if (!st || !RX.test(st)) { RX.lastIndex = 0; return; } RX.lastIndex = 0;
      el.setAttribute('style', st.split(';').map(function (d) { var i = d.indexOf(':'); if (i < 0) return d; var p = d.slice(0, i), r = roleOf(p);
        if (r === 'fill' && isText && p.trim() === 'fill') r = 'text'; return r ? p + ':' + mapValue(d.slice(i + 1), r) : d; }).join(';'));
    });
  }
  var obs = null, rerender = null;
  function apply() {
    var d = isDark(), html = document.documentElement;
    html.classList.toggle('dark', d); html.style.colorScheme = d ? 'dark' : 'light';
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', d ? '#262624' : '#0b5d1e');
    if (d && !obs && root.MutationObserver) {
      obs = new MutationObserver(function (recs) { recs.forEach(function (r) { [].forEach.call(r.addedNodes, function (n) { if (n.nodeType === 1) fix(n); }); }); });
      obs.observe(document.body || html, { childList: true, subtree: true });
    } else if (!d && obs) { obs.disconnect(); obs = null; }
    if (d && document.body) fix(document.body);
  }
  function set(m) { try { localStorage.setItem(KEY, m === 'dark' || m === 'auto' ? m : 'light'); } catch (e) {} apply(); if (rerender) rerender(); }
  function init(opts) { rerender = opts && opts.render || null; apply();
    try { var mq = root.matchMedia && root.matchMedia('(prefers-color-scheme: dark)'); if (mq) (mq.addEventListener ? mq.addEventListener('change', onSys) : mq.addListener(onSys)); } catch (e) {} }
  function onSys() { if (mode() === 'auto') { apply(); if (rerender) rerender(); } }
  // early: before the first paint, so a dark app doesn't flash white
  if (typeof document !== 'undefined' && document.documentElement && isDark()) { document.documentElement.classList.add('dark'); document.documentElement.style.colorScheme = 'dark'; }

  return { KEY: KEY, mode: mode, isDark: isDark, set: set, init: init, apply: apply, fix: fix, mapValue: mapValue, mapRGB: mapRGB, roleOf: roleOf };
});

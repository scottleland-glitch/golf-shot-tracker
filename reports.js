/* reports.js – v354 (Scott): the two short reports. Pages are 816 x 1056 (US Letter at 96 px an inch).
 *
 *   ROUND REPORT, five pages (v374, Scott: one page was too short; v384: off the tee and approach each get a page): 1 the summary – the verdict, the numbers, strokes gained by area against
 *     your normal, the scorecard, three pictures and what to work on next; 2 off the tee – the picture with hole numbers and every tee shot;
 *     3 approach – every approach, strokes gained and proximity by distance; 4 short game and putting – every chip and first putt, strokes gained by distance, speed by slope; 5 hole by
 *     hole – the best and costliest shots, and the strokes gained of every shot. A score-only round has page 1 alone.
 *   COACH REPORT, three pages for a month (or the last 3 months): 1 playing – the My Game spider, against the month before, approach by
 *     distance, proximity to the pin, every round, three things for the next lesson; 2 short game and putting – strokes gained by distance,
 *     speed by slope, the short game test, putting tempo; 3 training – practice by week and by what was practiced, strokes lost vs
 *     practice time, drills, homework and the plan. The college coach copy is pages 1 and 2: results, no practice.
 *
 * A page is a list of drawing steps (text, lines, boxes, dots, curves), so the phone can draw it into a PDF and the coach site can also
 * show it on screen (svg()). Nothing here reads storage or the page: app.js and the coach site pass the data in.
 * Wording: strokes gained / lost, "long" for a putt beyond the hole, no "slipping", no green-reading practice, looks back only.
 * Pure (tested in node: tests/reports.test.js). The coach site uses the same file (coach/lib/reports.js, copied unchanged).
 */
(function (root) {
  'use strict';
  var W = 816, H = 1056, M = 44, CW = W - 2 * M, DAY = 864e5;
  var C = { ink: '#17211b', mute: '#56615a', line: '#dfe4e0', head: '#b9c3bc', gain: '#1f7a44', loss: '#b4432f', band: '#d5dbd6', track: '#f0f3f1', axis: '#7d8880', dark: '#0f3d25', pale: '#a9d9b9', light: '#dfece3',
    blue: '#2f6fc9', rough: '#dbe6dc', green: '#f3f8f3', zone: '#d9ebdf' };
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  // ---------- text: Helvetica widths (the PDF's own font), so wrapping is the same on the phone, on the site and in the tests ----------
  var WR = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
  var WB = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
  function tw(t, s, b) { var T = b ? WB : WR, n = 0; t = String(t == null ? '' : t); for (var i = 0; i < t.length; i++) { var c = t.charCodeAt(i); n += c >= 32 && c < 127 ? T[c - 32] : c === 183 ? 333 : c === 8217 ? 278 : c === 8722 ? 584 : 556; } return n * s / 1000; }
  function wrap(t, w, s, b, max) {
    var out = [], cur = ''; String(t || '').split(/\s+/).forEach(function (x) { if (!x) return; var n = cur ? cur + ' ' + x : x; if (cur && tw(n, s, b) > w) { out.push(cur); cur = x; } else cur = n; }); if (cur) out.push(cur);
    if (max && out.length > max) { out = out.slice(0, max); out[max - 1] = fit(out[max - 1] + ' ...', w, s, b); }
    return out;
  }
  function fit(t, w, s, b) { t = String(t == null ? '' : t); if (tw(t, s, b) <= w) return t; t = t.replace(/ ?\.\.\.$/, ''); while (t.length > 1 && tw(t + '...', s, b) > w) t = t.slice(0, -1); return t.replace(/[ ,;.–-]+$/, '') + '...'; }

  // ---------- a page: drawing steps ----------
  function page() {
    var ops = [], P = { ops: ops };
    P.t = function (x, y, t, o) { o = o || {}; if (t == null || t === '') return; ops.push({ k: 't', x: x, y: y, t: String(t), s: o.s || 12, c: o.c || C.mute, a: o.a || 'l', b: !!o.b }); };
    P.line = function (x1, y1, x2, y2, c, w) { ops.push({ k: 'l', x1: x1, y1: y1, x2: x2, y2: y2, c: c || C.line, w: w || 1 }); };
    P.box = function (x, y, w, h, f, r, st, sw) { if (w <= 0 || h <= 0) return; ops.push({ k: 'r', x: x, y: y, w: w, h: h, f: f || null, r: Math.min(r || 0, w / 2, h / 2), st: st || null, sw: sw || 1 }); };
    P.dot = function (x, y, r, f, st, sw) { ops.push({ k: 'c', x: x, y: y, r: r, f: f || null, st: st || null, sw: sw || 1 }); };
    // d = [[x, y], [cx1, cy1, cx2, cy2, x, y] or [x, y], ...]
    P.path = function (d, o) { ops.push({ k: 'p', d: d, f: o.f || null, st: o.st || null, sw: o.sw || 1, z: !!o.z }); };
    // wrapped text: y = the first line's baseline; returns the y under the last line
    P.para = function (x, y, t, w, o) { o = o || {}; var s = o.s || 14, lh = o.lh || s * 1.4, L = wrap(t, w, s, o.b, o.max); L.forEach(function (q, i) { P.t(x, y + i * lh, q, o); }); return y + L.length * lh; };
    P.h2 = function (x, y, t, w, sub) { P.t(x, y, t, { s: 16, b: 1, c: C.ink }); if (sub) P.t(x + w, y, sub, { a: 'r' }); };
    // a table: cols [{ h, w, a }], rows of cells (text, or { t, c, b }); first column left, the rest right unless told; returns the y under it
    P.table = function (x, y, w, cols, rows, rh, o) {
      o = o || {}; var tot = cols.reduce(function (t, c) { return t + c.w; }, 0), cx = x, X = cols.map(function (c, i) { var cw = c.w * w / tot, a = c.a || (i ? 'r' : 'l'), o2 = { x: cx, w: cw, a: a, at: a === 'r' ? cx + cw - 3 : a === 'm' ? cx + cw / 2 : cx + 3 }; cx += cw; return o2; });
      cols.forEach(function (c, i) { P.t(X[i].at, y + 12, fit(c.h, X[i].w - 4, 12), { a: X[i].a }); }); y += 18; P.line(x, y, x + w, y, C.head);
      rows.forEach(function (r) { r.forEach(function (c, i) { var v = c && typeof c === 'object' ? c : { t: c }; P.t(X[i].at, y + rh / 2 + 4.5, fit(v.t, X[i].w - 4, 13, v.b), { s: 13, c: v.c || C.ink, b: v.b, a: X[i].a }); }); y += rh; P.line(x, y, x + w, y); });
      return y;
    };
    P.top = function (kind, sub) { P.t(M, 42, 'Strokewise', { b: 1, c: C.dark }); P.t(M + tw('Strokewise', 12, 1) + 5, 42, '· ' + kind); P.t(W - M, 42, fit(sub, 470, 12), { a: 'r' }); P.line(M, 54, W - M, 54); };
    P.foot = function (t, n) { P.line(M, 1014, W - M, 1014); P.t(M, 1032, fit(t, CW - 60, 12)); P.t(W - M, 1032, n, { a: 'r' }); };
    P.head = function (y, t, sub, s) { s = s || 27; y = P.para(M, y + s * 0.86, t, CW - 60, { s: s, b: 1, c: C.ink, lh: s * 1.16, max: 2 }); return sub ? P.para(M, y - s * 0.86 + 17, sub, CW, { s: 15, lh: 21, max: 3 }) - 11 : y - s * 0.86; };
    P.tiles = function (y, L) {
      var w = CW / L.length; P.line(M, y, W - M, y);
      L.forEach(function (q, i) { var x = M + i * w + (i ? 10 : 0), r = w - 14; if (i) P.line(M + i * w, y + 12, M + i * w, y + 69);
        P.t(x, y + 23, fit(q[0], r, 12)); P.t(x, y + 49, q[1], { s: 24, b: 1, c: q[3] || C.ink }); P.t(x, y + 67, fit(q[2], r, 12)); });
      P.line(M, y + 81, W - M, y + 81); return y + 81;
    };
    // the dark green box: items [{ t, m, d }] side by side; boxH() first, to know the room it takes
    P.boxH = function (items, o) { return darkBox(null, 0, items, o); };
    P.darkBox = function (y, title, items, o) { return darkBox(P, y, items, Object.assign({ title: title }, o || {})); };
    return P;
  }
  function darkBox(P, y, items, o) {
    o = o || {}; var n = items.length, gap = 22, w = (CW - 36 - gap * (n - 1)) / n, L = items.map(function (q) { var mw = q.m ? tw(q.m, 13) + 8 : 0; return { q: q, t: wrap(q.t, w - mw, 16, 1, 2), d: wrap(q.d, w, 13, 0, o.max || 5) }; });
    var h = 44 + Math.max.apply(null, L.map(function (q) { return q.t.length * 19 + q.d.length * 18; })) + 8; if (!P) return h;
    P.box(M, y, CW, h, C.dark, 10); P.t(M + 18, y + 26, o.title, { s: 13, b: 1, c: C.pale });
    L.forEach(function (q, i) { var x = M + 18 + i * (w + gap), yy = y + 49; q.t.forEach(function (s, k) { P.t(x, yy + k * 19, s, { s: 16, b: 1, c: '#ffffff' }); }); if (q.q.m) P.t(x + w, yy, q.q.m, { s: 13, c: C.pale, a: 'r' });
      yy += q.t.length * 19 + 1; q.d.forEach(function (s, k) { P.t(x, yy + k * 18, s, { s: 13, c: C.light }); }); });
    return y + h;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  // a page as an SVG picture (the coach site shows it on screen)
  function svg(P, label) {
    var f = function (v) { return Math.round(v * 100) / 100; }, st = function (o) { return ' fill="' + (o.f || 'none') + '"' + (o.st ? ' stroke="' + o.st + '" stroke-width="' + o.sw + '"' : ''); };
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(label || 'Report page') + '" font-family="Helvetica, Arial, sans-serif"><rect width="' + W + '" height="' + H + '" fill="#fff"/>' + P.ops.map(function (o) {
      if (o.k === 't') return '<text x="' + f(o.x) + '" y="' + f(o.y) + '" font-size="' + o.s + '" fill="' + o.c + '"' + (o.b ? ' font-weight="700"' : '') + (o.a === 'r' ? ' text-anchor="end"' : o.a === 'm' ? ' text-anchor="middle"' : '') + '>' + esc(o.t) + '</text>';
      if (o.k === 'l') return '<line x1="' + f(o.x1) + '" y1="' + f(o.y1) + '" x2="' + f(o.x2) + '" y2="' + f(o.y2) + '" stroke="' + o.c + '" stroke-width="' + o.w + '"/>';
      if (o.k === 'r') return '<rect x="' + f(o.x) + '" y="' + f(o.y) + '" width="' + f(o.w) + '" height="' + f(o.h) + '" rx="' + f(o.r) + '"' + st(o) + '/>';
      if (o.k === 'c') return '<circle cx="' + f(o.x) + '" cy="' + f(o.y) + '" r="' + o.r + '"' + st(o) + '/>';
      return '<path d="M' + o.d.map(function (p, i) { return (i ? (p.length === 6 ? 'C' : 'L') : '') + p.map(f).join(' '); }).join('') + (o.z ? 'Z' : '') + '"' + st(o) + '/>'; }).join('') + '</svg>';
  }
  // pages → a Letter PDF (doc = a jsPDF document in points). Returns where each piece of text went, for the tests.
  function pdf(doc, pages, safe) {
    var K = 0.75, lay = [], hex = function (c) { var v = parseInt(c.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
    var paint = function (o) { if (o.f) { var a = hex(o.f); doc.setFillColor(a[0], a[1], a[2]); } if (o.st) { var b = hex(o.st); doc.setDrawColor(b[0], b[1], b[2]); doc.setLineWidth(o.sw * K); } return o.f && o.st ? 'FD' : o.f ? 'F' : 'S'; };
    pages.forEach(function (P, n) { if (n) doc.addPage();
      P.ops.forEach(function (o) {
        if (o.k === 't') { var c = hex(o.c), t = safe(o.t); doc.setFont('helvetica', o.b ? 'bold' : 'normal'); doc.setFontSize(o.s * K); doc.setTextColor(c[0], c[1], c[2]); if (!t) return;
          doc.text(t, o.x * K, o.y * K, o.a === 'l' ? undefined : { align: o.a === 'r' ? 'right' : 'center' }); var w = doc.getTextWidth(t), x0 = o.x * K - (o.a === 'r' ? w : o.a === 'm' ? w / 2 : 0); lay.push({ p: n + 1, t: t, x0: x0, x1: x0 + w, y: o.y * K }); }
        else if (o.k === 'l') { var l = hex(o.c); doc.setDrawColor(l[0], l[1], l[2]); doc.setLineWidth(o.w * K); doc.line(o.x1 * K, o.y1 * K, o.x2 * K, o.y2 * K); }
        else if (o.k === 'r') { var m = paint(o); if (o.r) doc.roundedRect(o.x * K, o.y * K, o.w * K, o.h * K, o.r * K, o.r * K, m); else doc.rect(o.x * K, o.y * K, o.w * K, o.h * K, m); }
        else if (o.k === 'c') { var m2 = paint(o); doc.circle(o.x * K, o.y * K, o.r * K, m2); }
        else { var m3 = paint(o), px = o.d[0][0], py = o.d[0][1], L = o.d.slice(1).map(function (q) { var r = q.map(function (v, i) { return (v - (i % 2 ? py : px)) * K; }); px = q[q.length - 2]; py = q[q.length - 1]; return r; }); doc.lines(L, o.d[0][0] * K, o.d[0][1] * K, [1, 1], m3, o.z); }
      }); });
    return lay;
  }

  // ---------- numbers ----------
  function nH(S) { return S.statHoles == null ? S.holesDone : S.statHoles; }
  function sum(L, f) { return L.reduce(function (t, x) { return t + f(x); }, 0); }
  function mean(L) { return L.length ? sum(L, Number) / L.length : null; }
  function r1(v) { return (Math.round(Math.abs(v) * 10) / 10).toFixed(1); }
  function sg(v) { return v == null ? '–' : (Math.abs(v) < 0.05 ? '' : v > 0 ? '+' : '−') + r1(v); }
  function tone(v) { return v == null || Math.abs(v) < 0.05 ? C.ink : v > 0 ? C.gain : C.loss; }
  function toPar(n) { return n === 0 ? 'E' : (n > 0 ? '+' : '−') + Math.abs(n); }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }
  function hm(min) { min = Math.round(min || 0); var h = Math.floor(min / 60), m = min % 60; return h ? h + 'h' + (m ? ' ' + (m < 10 ? '0' : '') + m + 'm' : '') : m + 'm'; }
  function dstr(t, y) { var d = new Date(t); return MON[d.getMonth()] + ' ' + d.getDate() + (y ? ', ' + d.getFullYear() : ''); }
  function has(d, w) { return String(d || '').indexOf(w) >= 0; }
  // app sentences dropped into a report: no "slipping", feet written 12', plain hyphens tidied
  function say(t) { return String(t || '').replace(/has been slipping/g, 'has been losing more').replace(/is slipping/g, 'is losing more strokes').replace(/\bslipping\b/g, 'losing more').replace(/(\d) ft\b/g, '$1\'').replace(/’/g, '\'').replace(/ - /g, ', '); }
  var SHORT = { pga: 'PGA Tour', lpga: 'LPGA Tour', d1m: 'D1 men', d1w: 'D1 women', scm: 'scratch men', scw: 'scratch women' };
  var AREAS = [{ k: 'tee', n: 'Off the tee' }, { k: 'approach', n: 'Approach' }, { k: 'short', n: 'Around the green' }, { k: 'bunker', n: 'Bunker' }, { k: 'putting', n: 'Putting' }];
  // up and down: missed the green in regulation, then holed in two or fewer from the first short-game shot (the scorecard's rule)
  function upDown(S) { var o = { n: 0, of: 0 }; (S.holes || []).forEach(function (a) { if (!a || !a.done || a.off || a.gir || !a.shots) return; for (var j = 0; j < a.shots.length; j++) if (a.shots[j].cat === 'short' || a.shots[j].cat === 'bunker') { o.of++; if (sum(a.shots.slice(j), function (x) { return 1 + (x.penStrokes || 0); }) <= 2) o.n++; return; } }); return o; }
  // strokes gained by start distance: approach in the Dispersion groups, putting in the Putting page's ranges
  var AP = [{ n: '31–119 yd', lo: 0, hi: 120 }, { n: '120–169 yd', lo: 120, hi: 170 }, { n: '170 yd +', lo: 170, hi: 1e9 }], PT = [{ n: '1–3\'', lo: 0, hi: 3.5 }, { n: '4–8\'', lo: 3.5, hi: 8.5 }, { n: '9–15\'', lo: 8.5, hi: 15.5 }, { n: '16–29\'', lo: 15.5, hi: 30 }, { n: '30\' +', lo: 30, hi: 1e9 }];
  function byDist(sums) {
    var holes = sum(sums, nH), mk = function (B) { return B.map(function (b) { return { n: b.n, shots: 0, sg: 0 }; }); }, o = { ap: mk(AP), pt: mk(PT) };
    var put = function (B, L, d, v) { for (var i = 0; i < B.length; i++) if (d >= B[i].lo && d < B[i].hi) { L[i].shots++; L[i].sg += v; return; } };
    sums.forEach(function (S) { S.holes.forEach(function (a) { if (!a || !a.done || a.off || !a.shots) return; a.shots.forEach(function (s) { if (s.layup) return; if (s.cat === 'approach' && s.start.lie !== 'green') put(AP, o.ap, s.start.dist, s.sg); else if (s.cat === 'putting') put(PT, o.pt, s.start.dist, s.sg); }); }); });
    [o.ap, o.pt].forEach(function (L) { L.forEach(function (x) { x.per = x.shots && holes ? x.sg / holes * 18 : null; }); }); return o;
  }

  // ---------- pictures ----------
  function areaChart(P, y, rows, rh, normal) { // rows: { n, v, avg, lo, hi, word, bad }
    var x0 = M + 124, x1 = W - M - 150, lo = Math.min.apply(null, [-1].concat(rows.map(function (r) { return Math.min(r.v, r.lo == null ? 0 : r.lo); }))), hi = Math.max.apply(null, [1].concat(rows.map(function (r) { return Math.max(r.v, r.hi == null ? 0 : r.hi); }))), pad = (hi - lo) * 0.07;
    lo -= pad; hi += pad; var X = function (v) { return x0 + (v - lo) / (hi - lo) * (x1 - x0); };
    P.t(x0, y + 11, 'strokes lost'); P.t(x1, y + 11, 'gained', { a: 'r' }); if (X(0) - x0 > 85 && x1 - X(0) > 55) P.t(X(0), y + 11, '0', { a: 'm' }); y += 18;
    rows.forEach(function (r) { var m = y + rh / 2; P.line(M, y, W - M, y); P.t(M, m + 5, r.n, { s: 14, c: C.ink });
      P.box(x0, m - 4, x1 - x0, 8, C.track, 4); if (r.lo != null) P.box(X(r.lo), m - 6, Math.max(12, X(r.hi) - X(r.lo)), 12, C.band, 6); P.line(X(0), m - 10, X(0), m + 10, C.axis);
      P.dot(X(r.v), m, 6.5, r.bad ? C.loss : C.ink, '#ffffff', 2); P.t(x1 + 36, m + 5, sg(r.v), { s: 14, b: 1, c: tone(r.v), a: 'r' }); P.t(W - M, m + 4, r.word, { c: r.bad ? C.loss : r.good ? C.gain : C.mute, a: 'r' }); y += rh; });
    return y;
  }
  function areaKey(P, y, normal) { P.t(W - M, y, 'this round', { a: 'r' }); var x = W - M - tw('this round', 12) - 11; P.dot(x, y - 4, 5, C.ink); if (normal) { x -= 14; P.t(x, y, 'your normal range', { a: 'r' }); x -= tw('your normal range', 12) + 24; P.box(x, y - 8.5, 18, 9, C.band, 4.5); } }
  function scorecard(P, y, r, S) {
    var n = r.holes.length, lw = 60, tot = 56, cw = (CW - lw - tot) / n, cx = function (i) { return M + lw + cw * (i + 0.5); }, tx = W - M - tot / 2, row = function (name, rh, cell, total, o) { P.t(M, y + rh / 2 + 4, name); for (var i = 0; i < n; i++) cell(i, y + rh / 2); P.t(tx, y + rh / 2 + 4.5, total, Object.assign({ a: 'm', s: 13, c: C.ink }, o || {})); y += rh; P.line(M, y, W - M, y); };
    P.t(M, y + 11, 'Hole'); for (var h = 0; h < n; h++) P.t(cx(h), y + 11, String(h + 1 + (r.back ? 9 : 0)), { a: 'm' }); P.t(tx, y + 11, 'Total', { a: 'm' }); y += 17; P.line(M, y, W - M, y, C.head);
    row('Par', 22, function (i, m) { P.t(cx(i), m + 4, String(r.holes[i].par || ''), { a: 'm', c: C.ink }); }, String(sum(r.holes, function (x) { return Number(x.par) || 0; })));
    row('Score', 31, function (i, m) { var a = S.holes[i]; if (!a || !a.done) return; var d = a.strokes - Number(r.holes[i].par), x = cx(i);
      if (d <= -1) { P.dot(x, m, 11, null, C.gain); if (d <= -2) P.dot(x, m, 8.5, null, C.gain); } if (d === 1) P.box(x - 11, m - 11, 22, 22, null, 0, C.loss); if (d >= 2) P.box(x - 11, m - 11, 22, 22, C.loss, 0);
      P.t(x, m + 5, String(a.strokes), { a: 'm', s: 14, c: d >= 2 ? '#ffffff' : d === 1 ? C.loss : d < 0 ? C.gain : C.ink }); }, String(S.strokes), { b: 1 });
    if (S.puttHoles) row('Putts', 22, function (i, m) { var a = S.holes[i]; if (!a || !a.done || a.off || (a.scoreOnly && !a.puttsKnown)) return; P.t(cx(i), m + 4, String(a.putts), { a: 'm', c: a.putts >= 3 ? C.loss : C.ink }); }, String(S.putts));
    if (!S.scoreOnly) row('SG', 22, function (i, m) { var a = S.holes[i]; if (!a || !a.done || a.off) return; P.t(cx(i), m + 4, sg(a.sg), { a: 'm', c: tone(a.sg) }); }, sg(S.sgTotal), { b: 1, c: tone(S.sgTotal) });
    return y;
  }
  function apart(pts, d) { for (var n = 0; n < 60; n++) { var moved = false; pts.forEach(function (a, i) { pts.slice(i + 1).forEach(function (b) { var dx = b.x - a.x, dy = b.y - a.y, g = Math.hypot(dx, dy); if (g >= d) return; moved = true; if (g < 0.5) { dx = 1; dy = 0; g = 1; } var q = (d - Math.hypot(b.x - a.x, b.y - a.y)) / 2 + 0.2; a.x -= dx / g * q; b.x += dx / g * q; a.y -= dy / g * q * 0.4; b.y += dy / g * q * 0.4; }); }); if (!moved) return; } }
  // v384 (Scott): no counts in the corners – the dots already show how many and where. k = scale; label(m) puts the hole number on each ball
  // v391 (Scott): layups are drawn too, as open circles – they count in "10 of 14 fairways", so the dots must add up to it
  // v393 (Scott): what the tee penalty was, in a word
  function penWord(r, m) { var q = ((r.holes[m.hole - 1] || {}).rows || [])[1] || {}; return q.loc === 'ob' ? (q.lost ? 'lost' : 'OB') : q.loc === 'hazard' ? 'hazard' : 'drop'; }
  function teePic(P, x, y, w, h, S, r0, k, label) {
    k = k || 1; var c = x + w / 2, fw = 26 * k, L = S.teeMap, miss = L.filter(function (m) { return !m.fairway; }), l = miss.filter(function (m) { return m.side === 'L'; }).length, r = miss.filter(function (m) { return m.side === 'R'; }).length, no = miss.length - l - r;
    P.box(x, y, w, h, C.rough, 8); P.box(c - fw, y + 14, fw * 2, h - 14, C.green, 20 * k); P.box(c - fw, y + h - 30, fw * 2, 30, C.green);
    var D = L.map(function (m) { return m.hit; }).filter(function (v) { return v > 0; }), lo = Math.min.apply(null, D.concat([200])), hi = Math.max.apply(null, D.concat([250])), pts = L.map(function (m, i) {
      var j = (((i * 37) % 11) - 5) / 5, yd = m.hit > 0 ? m.hit : (lo + hi) / 2, py = label ? y + h * 0.62 - (yd - lo) / Math.max(1, hi - lo) * (h * 0.62 - 26) : y + 96 - (yd - lo) / Math.max(1, hi - lo) * 64, sn = m.side === 'L' ? -1 : m.side === 'R' ? 1 : 0;
      return { m: m, x: m.fairway ? c + j * 19 * k : sn ? c + sn * (46 + Math.abs(j) * 18 + (m.kind === 'ob' ? 12 : 0)) * k : c + (i % 2 ? 1 : -1) * fw, y: py, k: m.fairway ? C.gain : sn ? C.loss : C.axis }; });
    var blend = { }; blend[C.gain] = '#8fbfa1'; blend[C.loss] = '#d09a8f'; blend[C.axis] = '#b3bcb5';
    // balls move apart rather than cover each other, and stay on their side of the fairway edge
    for (var turn = 0, out = true; out && turn < 40; turn++) { out = false; apart(pts, label ? 21 : 10); pts.forEach(function (p) { var q = fw - (label ? 11 : 6), nx = Math.max(c - q, Math.min(c + q, p.x)); if (p.m.fairway && Math.abs(nx - p.x) > 0.01) { p.x = nx; out = true; } }); }
    // v393 (Scott): a tee penalty (OB, hazard, lost ball, drop) is a red ball with the word and +1 – below it on the small picture, on its outer
    // side on the big one – moved to the nearest spot where nothing covers it (v392 had a red x)
    var X = pts.filter(function (p) { return p.m.pen && !p.m.fairway; }), rad = label ? 10.5 : 5.5, fs = label ? 11 : 10, end = w / 2 - (label ? 80 : 14);
    var tx0 = function (p, a) { var t = tw(p.word, fs, 1); return p.sn < 0 ? Math.max(x + 4, a + 4 - t) : Math.min(x + w - 4 - t, a - 4); }; // small picture: below the ball and outward, clear of the flight lines
    var boxes = function (p, a, b) { var o = [[a - rad, b - rad, a + rad, b + rad]]; if (p.word) { var t = tw(p.word, fs, 1) + 2; o.push(label ? (p.sn < 0 ? [a - 13 - t, b - 7, a - 11, b + 7] : [a + 11, b - 7, a + 13 + t, b + 7]) : [tx0(p, a) - 1, b + 6, tx0(p, a) + t, b + 17]); } return o; };
    X.forEach(function (p) { p.sn = p.x < c ? -1 : 1; p.word = penWord(r0, p.m) + ' +1'; p.k = C.loss; });
    X.forEach(function (p) { var best = null, hit = function (a, b) { var A = boxes(p, a, b); return pts.some(function (q) { return q !== p && boxes(q, q.x, q.y).some(function (B) { return A.some(function (D) { return D[0] < B[2] && B[0] < D[2] && D[1] < B[3] && B[1] < D[3]; }); }); }); };
      for (var n = 0; n === 0 || Math.abs(p.x - c) + n <= end; n += 2) for (var v = -14; v <= 14; v++) { var a = p.x + p.sn * n, b = p.y + v * 6, cost = n + Math.abs(v) * 6; if (b < y + 22 || b > y + h - 40 || (best && cost >= best.cost) || hit(a, b)) continue; best = { x: a, y: b, cost: cost }; }
      if (best) { p.x = best.x; p.y = best.y; } });
    pts.forEach(function (p) { var sx = c, sy = y + h - 10, qx = c + (p.x - c) * 0.25, qy = (p.y + sy) / 2; P.path([[sx, sy], [sx + (qx - sx) * 2 / 3, sy + (qy - sy) * 2 / 3, p.x + (qx - p.x) * 2 / 3, p.y + (qy - p.y) * 2 / 3, p.x, p.y]], { st: blend[p.k] }); });
    pts.forEach(function (p) { var o = p.m.layup && !p.word;
      if (p.word) { if (label) P.t(p.x + p.sn * 13, p.y + 4, p.word, { a: p.sn < 0 ? 'r' : 'l', s: fs, b: 1, c: C.loss }); else P.t(tx0(p, p.x), p.y + 15, p.word, { s: fs, b: 1, c: C.loss }); }
      P.dot(p.x, p.y, label ? 9.5 : 4.5, o ? '#ffffff' : p.k, o ? p.k : '#ffffff', o ? 2 : undefined); if (label) P.t(p.x, p.y + 4, label(p.m), { a: 'm', s: 11, b: 1, c: o ? p.k : '#ffffff' }); });
    var t = l + r, cap2 = S.fwHit + ' of ' + S.fwTotal + ' fairways.'; if (t >= 3 && Math.max(l, r) / t >= 0.7) cap2 += ' Misses lean ' + (l > r ? 'left' : 'right') + '.'; if (no) cap2 += ' ' + plural(no, 'miss').replace('misss', 'misses') + ' with no side (gray).'; return cap2;
  }
  // v392 (Scott): the key for the tee pictures – only the marks that are on this round's picture. right = x is the right edge
  function teeKey(P, x, y, S, right) {
    var L = S.teeMap, pen = function (m) { return m.pen && !m.fairway; }, K = [['fairway', C.gain], ['miss', C.loss]]; if (L.some(function (m) { return m.layup && !pen(m); })) K.push(['layup', null]);
    var w = sum(K, function (k) { return 13 + tw(k[0], 12); }) + (K.length - 1) * 10; if (right) x -= w;
    K.forEach(function (k) { var a = x + 4.5, b = y - 4; P.dot(a, b, 4, k[1] || '#ffffff', k[1] ? null : C.axis, 2); P.t(x + 13, y, k[0]); x += 23 + tw(k[0], 12); });
  }
  function missDirs(L) { var o = { long: 0, short: 0, left: 0, right: 0 }; L.forEach(function (m) { var d = m.dir; if (has(d, 'short')) o.short++; else if (has(d, 'long')) o.long++; else if (has(d, 'left')) o.left++; else if (has(d, 'right')) o.right++; }); return o; }
  function greenPic(P, x, y, w, h, S, ANG) {
    var cx = x + w / 2, cy = y + h / 2 + 1, R = Math.min(w, h) / 2 - 27, at = function (m, i, r) { var a = (ANG[m.dir] != null ? ANG[m.dir] : 20 + i * 137) + (((i * 29) % 7) - 3) * 5; a = a * Math.PI / 180; return [cx + r * Math.cos(a), cy - r * Math.sin(a)]; };
    P.box(x, y, w, h, C.rough, 8); P.dot(cx, cy, R, C.green); P.dot(cx, cy, R / 3, null, '#b7c6ba'); P.dot(cx, cy, R * 2 / 3, null, '#b7c6ba');
    S.girMap.forEach(function (m, i) { var p = m.holed ? [cx, cy] : at(m, i, Math.max(0.08, Math.min(1, (m.ft || 0) / 45)) * R * 0.94); P.dot(p[0], p[1], 4.5, C.gain, '#ffffff'); });
    S.apprMiss.forEach(function (m, i) { if (ANG[m.dir] == null) return; var p = at(m, i, R * 1.2); P.dot(p[0], p[1], 4.5, C.loss, '#ffffff'); }); // no direction entered: counted under the picture, not drawn somewhere made up
    P.line(cx, cy + 4, cx, cy - 13, C.ink, 1.3); P.path([[cx, cy - 13], [cx + 10, cy - 9], [cx, cy - 5]], { f: C.ink, z: 1 });
    var D = missDirs(S.apprMiss), nd = S.apprMiss.filter(function (m) { return ANG[m.dir] == null; }).length;
    var T = D.long + D.short + D.left + D.right, top = ['short', 'long', 'left', 'right'].sort(function (a, b) { return D[b] - D[a]; })[0], c = S.gir + ' of ' + S.girHoles + ' greens.'; if (T >= 3 && D[top] / T >= 0.6) c += ' ' + D[top] + ' of ' + T + ' misses were ' + top + '.'; if (nd) c += ' ' + nd + ' missed with no direction.'; return c;
  }
  // putts from 8 ft and over: where they finished. Rows by slope when the reads were entered, else by length.
  function speedRows(putts, PUTT) {
    var L = putts.filter(function (p) { return p.ft >= 8; }).map(function (p) { var q = PUTT.pace(p); return { ft: p.ft, slope: p.slope, v: q.signed, out: q.k === 'hot' || q.k === 'short' }; }).filter(function (p) { return p.v != null; }), withS = L.filter(function (p) { return p.slope; });
    var mk = function (n, A) { return { n: n, pts: A.map(function (p) { return p.v; }), out: A.map(function (p) { return p.out; }), avg: mean(A.map(function (p) { return p.v; })) }; }, sl = withS.length >= 5 && withS.length >= L.length * 0.6;
    return { slope: sl, n: L.length, rows: sl ? [['Uphill', 'up'], ['Flat', 'flat'], ['Downhill', 'down']].map(function (s) { return mk(s[0], L.filter(function (p) { return p.slope === s[1]; })); })
      : [['8–15\'', 8, 15.5], ['16–29\'', 15.5, 30], ['30\' +', 30, 1e9]].map(function (s) { return mk(s[0], L.filter(function (p) { return p.ft >= s[1] && p.ft < s[2]; })); }) };
  }
  function speedPic(P, x, y, w, h, R) {
    var x0 = x + 62, x1 = x + w - 12, X = function (f) { return x0 + (Math.max(-5, Math.min(9, f)) + 5) / 14 * (x1 - x0); }, t = y + 20, rh = (h - 40) / 3;
    P.t(X(0) - 5, y + 12, 'short', { a: 'r' }); P.t(X(2) + 6, y + 12, 'long');
    R.rows.forEach(function (r, i) { var m = t + rh * (i + 0.5), bad = r.pts.length >= 3 && (r.avg >= 2.5 || r.avg <= -2.5), seen = {}; P.line(x0, m, x1, m); P.t(x, m + 4, r.n, { s: 13, c: bad ? C.loss : C.ink, b: bad });
      r.pts.forEach(function (f, fi) { var q = Math.round(X(f) / 8), z = seen[q] || 0; seen[q] = z + 1; P.dot(X(f), m - (z % 4) * 8, 4.5, r.out[fi] ? C.loss : C.gain, '#ffffff'); }); });
    P.line(X(0), t, X(0), y + h - 20, C.ink, 1.5); P.t(X(0), y + h - 4, 'hole', { a: 'm' }); P.t(X(4), y + h - 4, '4\'', { a: 'm' }); P.t(X(8), y + h - 4, '8\'', { a: 'm' });
    if (!R.n) return 'No putts from 8\' and over with a direction.';
    var bad2 = R.rows.filter(function (r) { return r.pts.length >= 3 && Math.abs(r.avg) >= 2.5; }).sort(function (a, b) { return Math.abs(b.avg) - Math.abs(a.avg); })[0];
    var far = sum(R.rows, function (q) { return q.out.filter(Boolean).length; });
    return bad2 ? (R.slope ? bad2.n + ' putts' : 'From ' + bad2.n + ', putts') + ' finished ' + r1(bad2.avg) + '\' ' + (bad2.avg > 0 ? 'long' : 'short') + ' on average.' : far ? far + ' of ' + R.n + ' finished too short or too long.' : 'Speed was good' + (R.slope ? ' on every slope.' : '.');
  }
  function bars(P, x, y, w, L, rh, lw) { // strokes gained by distance: bars out from a zero line
    lw = lw || 78; var x0 = x + lw, x1 = x + w - 44, mx = Math.max.apply(null, [0.5].concat(L.map(function (q) { return Math.abs(q.per || 0); }))), any = L.some(function (q) { return q.per > 0.05; }), z = any ? x0 + (x1 - x0) * 0.62 : x1, k = Math.min(z - x0, any ? (x1 - z) / Math.max(0.01, Math.max.apply(null, L.map(function (q) { return (q.per || 0) / mx; }))) : 1e9), y0 = y;
    L.forEach(function (q) { var m = y + rh / 2, b = Math.abs(q.per || 0) / mx * k; P.t(x, m + 4, q.n, { s: 13, c: C.ink }); if (q.per != null) P.box(q.per < 0 ? z - b : z, m - 5.5, Math.max(1, b), 11, tone(q.per), 2); P.t(x + w, m + 5, sg(q.per), { s: 13, b: 1, c: tone(q.per), a: 'r' }); y += rh; });
    P.line(z, y0, z, y, C.axis); return y;
  }
  function changeChart(P, xl, w, y, A, rh, names) { // dumbbells: the time before → now
    var two = !!names.prev, xr = xl + w, x0 = xl + 116, x1 = xr - (two ? 92 : 48), nx = xr - (two ? 50 : 0), all = [0]; A.forEach(function (a) { all.push(a.v); if (two) all.push(a.u); });
    var lo = Math.min.apply(null, all.concat([-0.8])), hi = Math.max.apply(null, all.concat([0.4])), pad = (hi - lo) * 0.06; lo -= pad; hi += pad; var X = function (v) { return x0 + (v - lo) / (hi - lo) * (x1 - x0); };
    P.t(x0, y + 11, 'lost'); P.t(X(0), y + 11, '0', { a: 'm' }); P.t(nx, y + 11, names.cur, { a: 'r' }); if (two) P.t(xr, y + 11, 'change', { a: 'r' }); y += 18;
    A.forEach(function (a) { var m = y + rh / 2, d = two ? a.v - a.u : 0, k = d > 0.15 ? C.gain : d < -0.15 ? C.loss : C.axis; P.line(xl, y, xr, y); P.line(X(0), m - 9, X(0), m + 9, C.axis); P.t(xl, m + 5, a.n, { s: 14, c: C.ink });
      if (two) { P.line(X(a.u), m, X(a.v), m, k, 4); P.dot(X(a.u), m, 5.5, '#ffffff', C.axis, 2); } P.dot(X(a.v), m, 6.5, two && k !== C.axis ? k : C.ink);
      P.t(nx, m + 5, sg(a.v), { s: 14, b: 1, c: tone(a.v), a: 'r' }); if (two) P.t(xr, m + 5, sg(d), { s: 13, c: k === C.axis ? C.mute : k, a: 'r' }); y += rh; });
    return y;
  }

  // My Game's spider (the same spokes and scales as mygame.js): the dashed ring = the benchmark, grey = the time before, green = now
  function spider(P, cx, cy, R, cur, prev, MG) {
    var n = MG.SPOKES.length, at = function (i, r) { var a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }, ring = function (f) { return MG.SPOKES.map(function (s, i) { return at(i, f(s, i)); }); }, rad = function (Z) { return ring(function (s, i) { var v = Z.spokes[i].value; return v == null ? R * MG.RING : MG.radius(s, v, R); }); };
    if (prev) P.path(rad(prev), { f: '#e3e7e4', z: 1 }); P.path(rad(cur), { f: '#c9e6d5', z: 1 });
    for (var k = 1; k <= 4; k++) P.path(ring(function () { return R * k / 4; }), { st: '#d3dad5', z: 1 }); MG.SPOKES.forEach(function (s, i) { var e = at(i, R); P.line(cx, cy, e[0], e[1], '#d3dad5'); });
    var B = ring(function () { return R * MG.RING; }); B.forEach(function (a, i) { var b = B[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), q = Math.round(L / 8); for (var j = 0; j < q; j++) { var t = j / q, u = (j + 0.5) / q; P.line(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, C.ink, 1.3); } });
    if (prev) P.path(rad(prev), { st: '#8a9a8f', sw: 2, z: 1 }); P.path(rad(cur), { st: C.gain, sw: 2.5, z: 1 }); rad(cur).forEach(function (q, i) { if (cur.spokes[i].value != null) P.dot(q[0], q[1], 4, C.gain, '#ffffff'); });
    MG.SPOKES.forEach(function (s, i) { var q = at(i, R + 12), side = Math.abs(q[0] - cx) < 8 ? 'm' : q[0] > cx ? 'l' : 'r', v = cur.spokes[i].value, dy = i === 0 ? -16 : q[1] > cy + R * 0.6 ? 8 : 0; P.t(q[0], q[1] + dy, s.name, { a: side, c: C.ink }); P.t(q[0], q[1] + dy + 14, v == null ? 'no shots' : sg(v), { a: side, b: 1, c: tone(v) }); });
  }
  // proximity to the pin: how far from the hole approach shots finished, in feet, by the distance they were hit from. The mark is what the
  // benchmark leaves from the very same spots. Left out: penalties and OB, and shots from over 100 yd that stopped 30+ yd from the pin
  // (lay-ups and punch-outs: not shots at the flag).
  var PX = [{ n: '30–60 yd', lo: 30, hi: 60 }, { n: '60–100 yd', lo: 60, hi: 100 }, { n: '100 yd +', lo: 100, hi: 1e9 }];
  function proximity(sums, SG, bl, par) {
    var o = PX.map(function (b) { return { n: b.n, shots: 0, ft: 0, par: 0, on: 0 }; });
    sums.forEach(function (S) { S.holes.forEach(function (a) { if (!a || !a.done || a.off || !a.shots) return; a.shots.forEach(function (s) {
      if (s.layup || s.cat !== 'approach' || s.start.lie === 'green' || s.ob || s.penStrokes > 0) return; var d = s.start.dist, ft = s.end.lie === 'holed' ? 0 : s.end.lie === 'green' ? s.end.dist : s.end.dist * 3; if (d > 100 && ft > 90) return;
      for (var i = 0; i < PX.length; i++) if (d >= PX[i].lo && d < PX[i].hi) { o[i].shots++; o[i].ft += ft; o[i].par += par(SG, s, bl); if (s.end.lie === 'green' || s.end.lie === 'holed') o[i].on++; return; } }); }); });
    o.forEach(function (q) { if (q.shots) { q.ft /= q.shots; q.par /= q.shots; } else q.ft = q.par = null; }); return o;
  }
  function proxChart(P, x, y, w, now, was, rh) { // bar = now, grey bar = the time before, black mark = the benchmark; shorter is better
    var x0 = x + 74, x1 = x + w - 44, mx = Math.max.apply(null, [30].concat(now.map(function (q) { return Math.max(q.ft || 0, q.par || 0); }), (was || []).map(function (q) { return q.ft || 0; }))), K = (x1 - x0) / mx;
    now.forEach(function (q, i) { var m = y + rh / 2, u = was && was[i].shots ? was[i] : null; P.t(x, m - 1, q.n, { s: 13, c: C.ink }); P.t(x, m + 13, q.shots ? q.shots + (q.shots === 1 ? ' shot' : ' shots') : 'no shots');
      if (q.shots) { var k = q.ft <= q.par * 1.05 ? C.gain : q.ft >= q.par * 1.25 ? C.loss : C.axis; P.box(x0, m - 10, Math.max(2, q.ft * K), 12, k, 2); if (u) P.box(x0, m + 5, Math.max(2, u.ft * K), 6, '#c3cbc5', 2); P.line(x0 + q.par * K, m - 14, x0 + q.par * K, m + 13, C.ink, 2); P.t(x + w, m, Math.round(q.ft) + '\'', { s: 14, b: 1, c: k === C.axis ? C.ink : k, a: 'r' }); P.t(x + w, m + 14, '(' + Math.round(q.par) + '\')', { a: 'r' }); }
      y += rh; }); return y;
  }

  // speed by slope (the Putting page's chart): one panel a distance range, a row a slope. Where each putt finished: a dot = holed, a cross = missed, green inside that
  // range's target (shaded), black mark = the average. Each panel reaches its longest miss (v375). Returns the y under it.
  // v384 (Scott): each range's own good finish in words (it used to show only how far the panel reaches, 2' on most of them)
  function target(z) { var f = function (v) { v = Math.abs(v); return v < 2 && v !== 1 || v === 1 && !z[0] ? Math.round(v * 12) + ' in' : v + '\''; }; return !z[0] ? 'up to ' + f(z[1]) + ' long' : -z[0] === z[1] ? 'within ' + f(z[1]) : f(z[0]) + ' short to ' + f(z[1]) + ' long'; }
  function slopePanels(P, y, A, rh, PUTT) {
    var G = A.ranges.filter(function (g) { return g.id !== 'tap'; }), none = G.some(function (g) { return g.rows[3] && g.rows[3].n; }), names = ['Uphill', 'Flat', 'Downhill'].concat(none ? ['No slope'] : []), lw = 66, gap = 16, w = (CW - lw - gap * G.length) / G.length, h = rh * names.length;
    names.forEach(function (n, i) { P.t(M, y + 18 + rh * (i + 0.5) + 4, n, { s: 13, c: C.ink }); });
    G.forEach(function (g, k) { var x = M + lw + gap + k * (w + gap), mx = PUTT.chartMax(g), X = function (f) { return x + 7 + (f + mx) / (2 * mx) * (w - 14); }, t = y + 18, small = g.n > 45;
      P.t(x, y + 11, g.name.replace(' ft+', '\' +').replace(' ft', '\''), { s: 13, b: 1, c: C.ink }); P.t(x + w, y + 11, plural(g.n, 'putt'), { a: 'r' }); P.box(x, t, w, h, '#f5f7f5', 4); P.box(X(g.zone[0]), t, X(g.zone[1]) - X(g.zone[0]), h, C.zone);
      names.forEach(function (n, i) { var row = g.rows[i], m = t + rh * (i + 0.5); if (i) P.line(x, t + rh * i, x + w, t + rh * i); if (!row || !row.n) return; var f = Math.min(1, (rh / 2 - 5) / 9);
        row.pts.forEach(function (q, j) { var ok = q.signed >= g.zone[0] && q.signed <= g.zone[1]; var px = X(q.signed), py = m + ((j * 5) % 7 - 3) * 3 * f, a = small ? 2 : 3, k2 = ok ? C.gain : C.loss; if (q.made) P.dot(px, py, small ? 2.6 : 3.8, C.gain, '#ffffff', small ? 0.5 : 0.8); else { P.line(px - a, py - a, px + a, py + a, k2, small ? 1.1 : 1.7); P.line(px + a, py - a, px - a, py + a, k2, small ? 1.1 : 1.7); } });
        if (row.n >= 3) P.line(X(row.avg), m - rh / 2 + 4, X(row.avg), m + rh / 2 - 4, C.ink, 2.2); });
      P.line(X(0), t, X(0), t + h, C.axis); P.t(x, t + h + 14, 'short'); P.t(X(0), t + h + 14, 'hole', { a: 'm' }); P.t(x + w, t + h + 14, 'long', { a: 'r' });
      P.t(x, t + h + 32, 'Target: ' + target(g.zone), { s: 12, b: 1, c: C.gain }); var far = 0; g.rows.forEach(function (q) { q.pts.forEach(function (p) { if (Math.abs(p.signed) > Math.abs(far)) far = p.signed; }); });
      var bad = g.rows.slice(0, 3).filter(function (q) { return q.issue === 'long' || q.issue === 'short'; }).sort(function (a, b) { return Math.abs(b.avg) - Math.abs(a.avg); })[0];
      P.para(x, t + h + 50, !g.n ? 'No putts.' : bad ? bad.name + ' finishes ' + r1(bad.avg) + '\' ' + (bad.avg > 0 ? 'long' : 'short') + ' on average.' : g.inZone + ' of ' + g.n + ' on target.' + (far ? ' Furthest: ' + Math.abs(far) + '\' ' + (far > 0 ? 'long' : 'short') + '.' : ''), w, { s: 13, lh: 17, max: 2, c: bad ? C.loss : C.mute }); });
    return y + 18 + h + 50 + 17 + 8;
  }
  // sand saves: in the hole within 2 strokes of the first greenside bunker shot, no penalty (the app's rule, SG.statBuckets); avg = where the shots that reached the green finished
  function sandSaves(sums) { var o = { n: 0, of: 0, ft: 0, k: 0 }; sums.forEach(function (S) { (S.holes || []).forEach(function (a) { if (!a || !a.done || a.off || !a.shots) return; var f = -1; a.shots.forEach(function (s, i) { if (s.cat !== 'bunker') return; if (f < 0) f = i; if (s.end.lie === 'green' || s.end.lie === 'holed') { o.k++; o.ft += s.end.lie === 'holed' ? 0 : Number(s.end.dist) || 0; } }); if (f < 0) return; o.of++; if (a.shots.length - f <= 2 && !a.shots.slice(f).some(function (s) { return s.penStrokes > 0; })) o.n++; }); }); o.avg = o.k ? o.ft / o.k : null; return o; }
  var CH = [{ n: '0–10 yd', lo: -1, hi: 10 }, { n: '10–20 yd', lo: 10, hi: 20 }, { n: '20–30 yd', lo: 20, hi: 1e9 }, { n: 'Bunker', bunker: 1 }];
  function aroundGreen(sums, SG, bl, par) { // chips by distance, and greenside bunkers: strokes gained a round, and (given par) the average distance left
    var holes = sum(sums, nH), L = CH.map(function (b) { return { n: b.n, shots: 0, sg: 0, left: 0, ft: 0, par: 0 }; }), add = function (q, s) { q.shots++; q.sg += s.sg; if (!par || s.ob || s.penStrokes > 0) return; q.left++; q.ft += s.end.lie === 'holed' ? 0 : s.end.lie === 'green' ? s.end.dist : s.end.dist * 3; q.par += par(SG, s, bl); };
    sums.forEach(function (S) { S.holes.forEach(function (a) { if (!a || !a.done || a.off || !a.shots) return; a.shots.forEach(function (s) { if (s.layup) return; if (s.cat === 'bunker') add(L[3], s); else if (s.cat === 'short') for (var i = 0; i < 3; i++) if (s.start.dist > CH[i].lo && s.start.dist <= CH[i].hi) { add(L[i], s); return; } }); }); });
    L.forEach(function (x) { x.per = x.shots && holes ? x.sg / holes * 18 : null; x.ft = x.left ? x.ft / x.left : null; x.par = x.left ? x.par / x.left : null; }); return L;
  }
  function chipProx(P, x, y, w, now, was, rh) { // the same rows as the bars beside it: bar = average distance left, grey = the time before, black mark = the benchmark
    var x1 = x + w - 62, mx = Math.max.apply(null, [10].concat(now.map(function (q) { return Math.max(q.ft || 0, q.par || 0); }), (was || []).map(function (q) { return q.ft || 0; }))), K = (x1 - x) / mx;
    now.forEach(function (q, i) { var m = y + rh / 2, u = was && was[i].left ? was[i] : null; y += rh; if (!q.left) { P.t(x + w, m + 5, '–', { s: 13, c: C.mute, a: 'r' }); return; }
      var k = q.ft <= q.par * 1.05 ? C.gain : q.ft >= q.par * 1.25 ? C.loss : C.axis; P.box(x, m - 8, Math.max(2, q.ft * K), 10, k, 2); if (u) P.box(x, m + 4, Math.max(2, u.ft * K), 5, '#c3cbc5', 2); P.line(x + q.par * K, m - 11, x + q.par * K, m + 11, C.ink, 2);
      P.t(x + w - 32, m + 5, Math.round(q.ft) + '\'', { s: 14, b: 1, c: k === C.axis ? C.ink : k, a: 'r' }); P.t(x + w, m + 5, '(' + Math.round(q.par) + '\')', { a: 'r' }); });
  }

  // ---------- the round report ----------
  // X: { SG, INSIGHTS, PUTT, round, history (the player's other finished rounds before it, newest first), bl, who, rating, diff, recs }
  function round(X) {
    var SG = X.SG, r = X.round, S = SG.summarize(r, X.bl), B = SG.baseline(X.bl), P = page(), past = (X.history || []).slice(0, 20).map(function (q) { return { r: q, S: SG.summarize(q, X.bl) }; }).filter(function (q) { return nH(q.S) >= 9; });
    var T = S.scoreOnly ? { ok: false, reason: 'Score only: no shots were entered, so there are no strokes gained.' } : X.INSIGHTS.build(Object.assign({}, r, { baseline: X.bl }), (X.history || []).filter(function (q) { return !q.scoreOnly; }), SG, { baselineName: B.name }), V = T.ok ? T.verdict : null;
    var low = V ? V.rows.filter(function (v) { return v.status === 'low' && v.value < 0; }).sort(function (a, b) { return a.delta - b.delta; })[0] : null, head, sub;
    if (low) { head = cap(low.word) + ' cost you the round: ' + r1(low.value) + ' strokes lost, ' + r1(low.delta) + ' more than your normal'; var why = T.checks.filter(function (f) { return f.area === low.k && f.qualifies; }).sort(function (a, b) { return b.lost - a.lost; })[0]; sub = (why ? why.text + ' ' : '') + V.sub; }
    else if (V) { head = (V.headline || T.headline).replace(/\.$/, ''); sub = V.headline ? V.sub : T.lede; if (T.focus && T.focus.text && T.focus.id !== 'area') sub = (sub ? sub + ' ' : '') + T.focus.text; }
    else { head = S.strokes + ' (' + toPar(S.toPar) + ') at ' + (r.course || 'the course'); sub = T.reason; }
    P.top('Round report', [X.who, (r.course || 'Round') + (r.tee ? ', ' + r.tee + ' tees' : ''), dstr(r.date, 1)].filter(Boolean).join(' · '));
    var y = P.head(68, say(head), say(sub)) + 13, ud = upDown(S), norm = function (f) { var L = past.map(function (q) { return f(q.S, q.r); }).filter(function (v) { return v != null; }); return L.length < 3 ? '' : 'normal ' + Math.round(mean(L)); };
    var tl = [['Score', String(S.strokes), toPar(S.toPar)]];
    if (!S.scoreOnly) tl.push(['Strokes gained', sg(S.sgTotal), 'vs ' + (SHORT[X.bl] || B.name), tone(S.sgTotal)], ['Fairways', S.fwHit + '/' + S.fwTotal, norm(function (q) { return q.fwTotal ? q.fwHit / q.fwTotal * S.fwTotal : null; })]);
    tl.push(['Greens', S.girHoles ? S.gir + '/' + S.girHoles : '–', norm(function (q) { return q.girHoles ? q.gir / q.girHoles * S.girHoles : null; })], ['Putts', S.puttHoles ? String(S.putts) : '–', norm(function (q) { return q.puttHoles ? q.putts / q.puttHoles * S.puttHoles : null; })]);
    if (!S.scoreOnly) tl.push(['Up and down', ud.n + '/' + ud.of, norm(function (q) { var u = upDown(q); return u.of && ud.of ? u.n / u.of * ud.of : null; })]);
    y = P.tiles(y, tl) + 13;
    if (V) { var any = V.rows.some(function (v) { return v.known; }), box = [];
      P.h2(M, y + 13, 'Strokes gained by area', CW); areaKey(P, y + 13, any); y += 18;
      y = areaChart(P, y, V.rows.map(function (v) { return { n: v.name, v: v.value, lo: v.known ? v.lo : null, hi: v.hi, bad: v.status === 'low', good: v.status === 'high', word: !v.known ? 'Still learning' : v.status === 'low' ? 'Worse than normal' : v.status === 'high' ? 'Better than normal' : 'Normal for you' }; }), 31) + 12; }
    y = scorecard(P, y, r, S) + 15;
    if (V) {
      var pw = 230, gap = (CW - 3 * pw) / 2, ph = 152, SR = speedRows(X.PUTT.collect([r], SG, X.bl).putts, X.PUTT), items;
      if (X.recs === false) items = V.coach.slice(0, 2).map(function (c) { return { t: areaName(c.area), d: say(c.text) }; });
      else items = V.plan.slice(0, 2).map(function (p) { p = sharper(p, SR); return { t: p.title, m: V.plan.length > 1 ? 'about ' + p.share + '%' : '', d: say(p.drill) }; });
      if (!items.length) items = [{ t: X.recs === false ? 'No repeated miss pattern' : 'Nothing needs extra work', d: X.recs === false ? 'Over your last ' + plural(V.poolRounds, 'round') + '.' : 'Keep your normal practice mix.' }];
      var bh = P.boxH(items, { max: 3 }), room = 1004 - y - bh - 12 - 18 - 57; ph = Math.max(110, Math.min(188, room));
      [['Off the tee', function (x) { return S.teeMap.length ? teePic(P, x, y + 24, pw, ph, S, r) : 'No par 4s or 5s.'; }], ['Approach', function (x) { return greenPic(P, x, y + 24, pw, ph, S, SG.DIR_ANGLE); }], ['Putting speed, 8\' and over', function (x) { return speedPic(P, x, y + 24, pw, ph, SR); }]].forEach(function (q, i) {
        var x = M + i * (pw + gap); P.h2(x, y + 13, q[0], pw); var key = i === 0 && S.teeMap.length ? 18 : 0; if (key) teeKey(P, x, y + 24 + ph + 16, S); P.para(x, y + 24 + ph + 17 + key, q[1](x), pw, { s: 13, lh: 17, max: 2 }); });
      y = P.darkBox(1004 - bh, X.recs === false ? 'Miss patterns' : 'Work on next', items, { max: 3 });
    }
    P.foot('Strokes gained are against ' + B.name + '.' + (X.rating ? ' Course rating ' + X.rating.rating.toFixed(1) + ' · slope ' + X.rating.slope + (X.diff != null ? ' · differential ' + X.diff.toFixed(1) : '') + '.' : ''), S.scoreOnly ? '1 of 1' : '1 of 5');
    return S.scoreOnly ? [P] : [P].concat(roundDetail(X, S, past, B));
  }
  // ---- v374: pages 2 to 5 of the round report ----
  var LIE = { fairway: 'fairway', rough: 'rough', bunker: 'bunker', sand: 'bunker', green: 'green', deep: 'deep rough', trees: 'trees', recovery: 'trees', hazard: 'hazard', ob: 'OB' };
  function dirSay(d) { return String(d || '').replace(/^(long|short)(left|right)$/, '$1 $2'); }
  function away(e) { return e.dist + (e.lie === 'green' ? '\'' : ' yd'); }
  function pens(s) { return s.ob ? 'OB' : s.penStrokes > 0 ? 'penalty' : ''; }
  function endSay(s) { var pn = pens(s), d = dirSay(s.dir); if (s.end.lie === 'holed') return 'holed'; if (pn) return pn + (d ? ', ' + d : ''); return s.end.lie === 'green' ? away(s.end) + (d ? ' ' + d : '') : (LIE[s.end.lie] || s.end.lie) + (d ? ', ' + d : ''); }
  function startSay(s) { return s.start.dist + (s.start.lie === 'green' ? '\'' : ' yd'); }
  function lostSay(v) { return Math.abs(v) < 0.05 ? 'was level' : (v < 0 ? 'lost ' : 'gained ') + r1(v); }
  function capRows(L, n, cols) { if (L.length <= n) return L; var e = []; for (var i = 2; i < cols; i++) e.push(''); return L.slice(0, n - 1).concat([[{ t: '+' + (L.length - n + 1), c: C.mute }, { t: 'more', c: C.mute }].concat(e)]); }
  function roundDetail(X, S, past, B) {
    var SG = X.SG, r = X.round, bn = SHORT[X.bl] || B.name, sub0 = [X.who, r.course || 'Round', dstr(r.date, 1)].filter(Boolean).join(' · '), no = function (i) { return String(i + 1 + (r.back ? 9 : 0)); }, all = [], par = X.INSIGHTS.parLeaveFt;
    S.holes.forEach(function (a, i) { if (!a || !a.done || a.off || !a.shots) return; a.shots.forEach(function (s, j) { all.push({ h: i, j: j, s: s, a: a }); }); });
    var one = function (L) { L.forEach(function (q) { q.per = q.shots ? q.sg : null; }); return L; }, D = byDist([S]); one(D.ap); one(D.pt); // this round's own strokes, not per 18
    var norm = function (f, show) { var L = past.map(function (q) { return f(q); }).filter(function (v) { return v != null && isFinite(v); }); return L.length < 3 ? '' : 'normal ' + (show || Math.round)(mean(L)); }, sgc = function (v) { return { t: sg(v), b: 1, c: tone(v) }; }, foot = 'Strokes gained are against ' + B.name + ', for this round.';
    var h2k = function (P, x, w, y, t, k) { P.h2(x, y, t, w); P.t(x + w, y, k, { a: 'r' }); P.line(x + w - tw(k, 12) - 7, y - 10, x + w - tw(k, 12) - 7, y + 2, C.ink, 2); };

    // ---- page 2: off the tee (v384, Scott: tee and approach apart, not side by side) ----
    var P = page(), y, out = [P], tee = all.filter(function (q) { return q.s.cat === 'tee'; }), ap = all.filter(function (q) { return q.s.cat === 'approach' && q.s.start.lie !== 'green'; }), at = S.cats.tee.sg, aa = S.cats.approach.sg, ft = function (v) { return Math.round(v) + '\''; };
    var worst1 = function (L, say1) { var w = L.slice().sort(function (a, b) { return a.s.sg - b.s.sg; })[0]; return !w ? '' : w.s.sg <= -0.3 ? 'Costliest: hole ' + no(w.h) + ', ' + say1(w.s) + ' (' + endSay(w.s) + '), ' + r1(w.s.sg) + ' lost.' : 'No single shot lost more than a third of a stroke.'; }, penN = function (L) { return String(sum(L, function (q) { return q.s.ob || q.s.penStrokes > 0 ? 1 : 0; })); };
    var drv = function (Z) { return Z.teeMap.filter(function (m) { return !m.layup && m.hit > 0 && m.kind !== 'ob'; }).map(function (m) { return m.hit; }); }, dr = drv(S), on = function (Z) { return Z.girMap.filter(function (m) { return m.ft != null; }).map(function (m) { return m.ft; }); }, g = on(S), PRX = proximity([S], SG, X.bl, par), sgn = function (k) { return norm(function (q) { return q.S.scoreOnly ? null : q.S.cats[k].sg / nH(q.S) * nH(S); }, sg); };
    P.top('Round report · Off the tee', sub0);
    y = P.head(70, 'Off the tee ' + lostSay(at), worst1(tee, function (s) { return (s.club && s.club !== 'Driver' ? s.club : 'driver') + ' from the tee'; }), 24) + 14;
    y = P.tiles(y, [['Strokes gained', sg(at), sgn('tee'), tone(at)], ['Fairways', S.fwHit + '/' + S.fwTotal, norm(function (q) { return q.S.fwTotal ? 100 * q.S.fwHit / q.S.fwTotal : null; }, function (v) { return Math.round(v) + '%'; })], ['Average drive', dr.length ? Math.round(mean(dr)) + ' yd' : '–', norm(function (q) { return mean(drv(q.S)); }, function (v) { return Math.round(v) + ' yd'; })], ['Longest drive', dr.length ? Math.max.apply(null, dr) + ' yd' : '–', ''], ['Tee penalties', penN(tee), '']]) + 17;
    if (tee.length) {
      if (S.teeMap.length) { P.h2(M, y + 13, 'Where they finished', CW, 'numbers are holes'); P.para(M, y + 24 + 250 + 18, teePic(P, M, y + 24, CW, 250, S, r, 2, function (m) { return no(m.hole - 1); }), CW, { s: 13, max: 1 }); teeKey(P, M + CW, y + 24 + 250 + 18, S, true); y += 24 + 250 + 18 + 22; }
      P.h2(M, y + 13, 'Every tee shot', CW, 'par 4s and 5s'); y += 20;
      P.table(M, y, CW, [{ h: 'Hole', w: 9 }, { h: 'Par', w: 9, a: 'l' }, { h: 'Club', w: 16, a: 'l' }, { h: 'Yards', w: 10 }, { h: '', w: 6 }, { h: 'Finished', w: 38, a: 'l' }, { h: 'Strokes gained', w: 14 }], tee.map(function (q) { var s = q.s, ok = s.end.lie === 'fairway' || s.end.lie === 'green' || s.end.lie === 'holed'; return [no(q.h), { t: String(r.holes[q.h].par || ''), c: C.mute }, { t: s.club || '–', c: C.mute }, s.hit > 0 && !s.ob && !s.retee ? String(s.hit) : '–', '', { t: endSay(s) + (s.layup ? ', layup' : ''), c: ok ? C.gain : pens(s) ? C.loss : C.ink }, sgc(s.sg)]; }), Math.max(18, Math.min(28, (1000 - y - 18) / tee.length)));
    } else P.t(M, y + 14, 'No par 4s or 5s.', { s: 13 });
    P.foot(foot, '2 of 5');

    // ---- page 3: approach ----
    P = page(); out.push(P); P.top('Round report · Approach', sub0);
    y = P.head(70, 'Approach ' + lostSay(aa), worst1(ap, function (s) { return startSay(s) + ' from the ' + (LIE[s.start.lie] || s.start.lie); }), 24) + 14;
    y = P.tiles(y, [['Strokes gained', sg(aa), sgn('approach'), tone(aa)], ['Greens', S.girHoles ? S.gir + '/' + S.girHoles : '–', norm(function (q) { return q.S.girHoles ? 100 * q.S.gir / q.S.girHoles : null; }, function (v) { return Math.round(v) + '%'; })], ['Avg on green', g.length ? ft(mean(g)) : '–', norm(function (q) { return mean(on(q.S)); }, ft)], ['Approach penalties', penN(ap), '']]) + 17;
    var hw = (CW - 36) / 2, px = M + hw + 36, lw = 316, rx, rw, clb = ap.some(function (q) { return q.s.club; });
    P.h2(M, y + 13, 'By distance', hw, 'strokes gained'); bars(P, M, y + 26, hw, D.ap, 32); h2k(P, px, hw, y + 13, 'Proximity to the pin', bn); proxChart(P, px, y + 22, hw, PRX, null, 42); y += 22 + 126 + 24;
    P.h2(M, y + 13, 'Every approach', CW, 'over 30 yd'); y += 20; var rhA = Math.max(19, Math.min(28, (1000 - y - 18) / Math.max(1, ap.length))), mxA = Math.floor((1000 - y - 18) / rhA + 0.001);
    if (ap.length) P.table(M, y, CW, [{ h: 'Hole', w: 9 }, { h: 'From', w: 30, a: 'l' }].concat(clb ? [{ h: 'Club', w: 13, a: 'l' }] : [], [{ h: 'Finished', w: 35, a: 'l' }, { h: 'Strokes gained', w: 14 }]), capRows(ap.map(function (q) { var s = q.s, ok = s.end.lie === 'green' || s.end.lie === 'holed'; return [no(q.h), startSay(s) + ', ' + (LIE[s.start.lie] || s.start.lie)].concat(clb ? [{ t: s.club || '–', c: C.mute }] : [], [{ t: endSay(s) + (s.layup ? ', layup' : ''), c: ok ? C.gain : pens(s) ? C.loss : C.ink }, sgc(s.sg)]); }), mxA, clb ? 5 : 4), rhA); else P.t(M, y + 14, 'No approach shots.', { s: 13 });
    P.foot(foot + ' Proximity: shorter is better, (' + bn + ') in brackets.', '3 of 5');

    // ---- page 4: short game and putting ----
    P = page(); P.top('Round report · Short game and putting', sub0);
    var A = X.PUTT.analyse(X.PUTT.collect([r], SG, X.bl), SG, X.bl), PA = past.filter(function (q) { return !q.S.scoreOnly; }).map(function (q) { return X.PUTT.analyse(X.PUTT.collect([q.r], SG, X.bl), SG, X.bl); }), normA = function (f, show) { var L = PA.map(f).filter(function (v) { return v != null; }); return L.length < 3 ? '' : 'normal ' + show(mean(L)); }, pc = function (v) { return Math.round(v) + '%'; }, ud = upDown(S), arg = S.cats.short.sg + S.cats.bunker.sg, sv = sandSaves([S]);
    var fd = (A.findings || []).filter(function (f) { return f.sev > 0 && !/green reading/i.test(f.title) && f.focus !== 'Green reading'; })[0], fdt = fd ? say(fd.title) + '. ' + say(fd.text).replace(/ ?Costs about [\d.]+ strokes a round\./, '').replace(/ ?Enter the read on more straight putts[^.]*\./, '') : 'No repeated putting miss this round.';
    P.t(M, 70 + 24 * 0.86, 'Around the green ' + (S.cats.bunker.n ? 'and bunker ' : '') + lostSay(arg), { s: 24, b: 1, c: C.ink }); y = P.head(101, 'Putting ' + lostSay(S.cats.putting.sg), fdt, 24) + 14; // v385 (Scott): one title a line; the finding under Putting is about putting
    var holed = sum(all.filter(function (q) { return q.s.cat === 'putting' && q.s.end.lie === 'holed'; }), function (q) { return Number(q.s.start.dist) || 0; }), pm = function (Z) { return sum(Z.holes, function (a) { return !a || !a.done || a.off || !a.shots ? 0 : sum(a.shots, function (s) { return s.cat === 'putting' && s.end.lie === 'holed' ? Number(s.start.dist) || 0 : 0; }); }); }, three = S.holes.filter(function (a) { return a && a.done && !a.off && a.putts >= 3; }).length;
    y = P.tiles(y, [['Up and down', ud.n + '/' + ud.of, norm(function (q) { var u = upDown(q.S); return u.of ? 100 * u.n / u.of : null; }, pc)], ['Putts', S.puttHoles ? String(S.putts) : '–', norm(function (q) { return q.S.puttHoles ? q.S.putts / q.S.puttHoles * S.puttHoles : null; })], ['3-putts', String(three), normA(function (a) { return a.threeRound; }, r1)], ['Made from 3–5\'', A.made35.made + '/' + A.made35.n, normA(function (a) { return a.made35.pct; }, pc)], ['Lags inside 3\'', A.lag.in3 + '/' + A.lag.n, normA(function (a) { return a.lag.in3Pct; }, pc)], ['Putts holed, total', ft(holed), norm(function (q) { return q.S.puttHoles ? pm(q.S) / q.S.puttHoles * S.puttHoles : null; }, ft)]]) + 17;
    var ch = all.filter(function (q) { return q.s.cat === 'short' || q.s.cat === 'bunker'; }), fp = []; S.holes.forEach(function (a, i) { if (!a || !a.done || a.off || !a.shots) return; var L = a.shots.filter(function (s) { return s.start.lie === 'green' && !s.layup; }); if (L.length) fp.push({ h: i, s: L[0], n: L.length, sg: sum(L, function (s) { return s.sg; }) }); });
    var panels = A.ranges.some(function (q) { return q.id !== 'tap' && q.n; }), none = A.ranges.some(function (q) { return q.rows[3] && q.rows[3].n; }), rhS = none ? 34 : 42, sh = panels ? 22 + 18 + rhS * (none ? 4 : 3) + 75 + 8 : 0, blk = 1000 - y - sh - 20 - 14, rhP = Math.max(18, Math.min(25, (blk - 18) / Math.max(1, fp.length))), chRoom = blk - 18 - (24 + 22 + 115) - (sv.of ? 24 : 0), rhC = Math.max(18, Math.min(25, chRoom / Math.max(1, ch.length))), mxC = Math.max(3, Math.floor(chRoom / rhC));
    P.h2(M, y + 13, 'Every chip and bunker shot', lw + 20); lw += 20; rx = M + lw + 30; rw = CW - lw - 30; P.h2(rx, y + 13, 'First putt on every hole', rw); y += 20; var y3 = y;
    if (ch.length) y3 = P.table(M, y, lw, [{ h: 'Hole', w: 12 }, { h: 'From', w: 37, a: 'l' }, { h: 'Finished', w: 37, a: 'l' }, { h: 'SG', w: 14 }], capRows(ch.map(function (q) { var s = q.s; return [no(q.h), startSay(s) + ', ' + (LIE[s.start.lie] || s.start.lie), { t: endSay(s), c: s.end.lie === 'holed' || (s.end.lie === 'green' && s.end.dist <= 3) ? C.gain : s.end.lie !== 'green' ? C.loss : C.ink }, sgc(s.sg)]; }), mxC, 4), rhC); else { P.t(M, y + 14, 'No chips or bunker shots.', { s: 13 }); y3 += 22; }
    if (sv.of) { P.t(M + 3, y3 + 18, 'Sand saves ' + sv.n + ' of ' + sv.of + (sv.avg == null ? '' : ' · bunker shots finished ' + Math.round(sv.avg) + '\' away'), { s: 13, b: 1, c: C.ink }); y3 += 24; }
    P.h2(M, y3 + 37, 'Putting, by distance', lw, 'strokes gained'); bars(P, M, y3 + 46, lw, D.pt, 23, 58); y3 += 46 + 115;
    var SL = { up: 'up', flat: 'flat', down: 'down' }, BR = { l: 'breaks left', r: 'breaks right', s: 'straight' };
    if (fp.length) { var rd = fp.some(function (q) { return q.s.rd; }); y = P.table(rx, y, rw, [{ h: 'Hole', w: 10 }, { h: 'Length', w: 12 }, { h: '', w: 3 }].concat(rd ? [{ h: 'Read', w: 34, a: 'l' }] : [], [{ h: 'Finished', w: 24, a: 'l' }, { h: 'Putts', w: 10 }, { h: 'SG', w: 11 }]), fp.map(function (q) { var s = q.s, b = String(s.rd || '').split('-'), pk = s.end.lie === 'holed' ? 'holed' : s.end.lie !== 'green' ? 'hot' : X.PUTT.pace({ ft: s.start.dist, endFt: s.end.dist, dir: s.dir }).k, bad = pk === 'hot' || pk === 'short' || pk === 'wide';
      return [no(q.h), startSay(s), ''].concat(rd ? [{ t: [SL[b[0]], BR[b[1]]].filter(Boolean).join(', ') || '–', c: C.mute }] : [], [{ t: endSay(s), c: s.end.lie === 'holed' ? C.gain : bad ? C.loss : C.ink }, { t: String(q.n), c: q.n >= 3 ? C.loss : C.ink, b: q.n >= 3 }, sgc(q.sg)]); }), rhP); }
    y = Math.max(y, y3) + 20;
    if (panels) { P.h2(M, y + 13, 'Speed by slope', CW); var kx = W - M; P.t(kx, y + 13, 'average', { a: 'r' }); kx -= tw('average', 12) + 6; P.line(kx, y + 3, kx, y + 15, C.ink, 2.2); kx -= 14; P.t(kx, y + 13, 'target', { a: 'r' }); kx -= tw('target', 12) + 16; P.box(kx, y + 4, 11, 10, C.zone); kx -= 12; P.t(kx, y + 13, 'dot = holed, cross = missed', { a: 'r' }); slopePanels(P, y + 22, A, rhS, X.PUTT); }
    P.foot('SG beside a first putt = all the putts on that hole. Lags = first putts from 20\' and over.', '4 of 5'); out.push(P);

    // ---- page 5: hole by hole ----
    P = page(); P.top('Round report · Hole by hole', sub0); var rank = all.filter(function (q) { return !q.s.layup; }).sort(function (a, b) { return b.s.sg - a.s.sg; }), best = rank.filter(function (q) { return q.s.sg >= 0.05; }).slice(0, 5), worst = rank.slice().reverse().filter(function (q) { return q.s.sg <= -0.05; }).slice(0, 5), NM = { tee: 'Tee shot', approach: 'Approach', short: 'Chip', bunker: 'Bunker', putting: 'Putt' };
    var hs = S.holes.map(function (a, i) { return { a: a, i: i }; }).filter(function (q) { return q.a && q.a.done && !q.a.off && q.a.shots; }), hi = hs.slice().sort(function (a, b) { return b.a.sg - a.a.sg; });
    y = P.head(70, worst.length ? (worst.length === 1 ? 'One shot' : worst.length + ' shots') + ' lost ' + r1(sum(worst, function (q) { return q.s.sg; })) + ' strokes' : 'No shot lost strokes', hi.length > 1 ? 'Best hole: ' + no(hi[0].i) + ' (' + sg(hi[0].a.sg) + '). Costliest hole: ' + no(hi[hi.length - 1].i) + ' (' + sg(hi[hi.length - 1].a.sg) + ').' : '', 24) + 14;
    var byPar = function (Z, R2, f) { var n = 0, t = 0; Z.holes.forEach(function (a, i) { if (!a || !a.done || !f(Number(R2.holes[i].par), i)) return; n++; t += a.strokes - Number(R2.holes[i].par); }); return n ? { n: n, t: t } : null; }, avg = function (v) { return (Math.abs(v) < 0.05 ? 'E' : (v > 0 ? '+' : '−') + r1(v)); };
    var pt = [3, 4, 5].map(function (k) { var f = function (p) { return p === k; }, q = byPar(S, r, f); return ['Par ' + k + 's', q ? toPar(q.t) : '–', q ? norm(function (z) { var u = byPar(z.S, z.r, f); return u ? u.t / u.n * q.n : null; }, avg) : '']; });
    if (r.holes.length > 9) [['Front 9', function (p, i) { return i < 9; }], ['Back 9', function (p, i) { return i >= 9; }]].forEach(function (h) { var q = byPar(S, r, h[1]); pt.push([h[0], q ? toPar(q.t) : '–', q ? norm(function (z) { var u = z.r.holes.length > 9 ? byPar(z.S, z.r, h[1]) : null; return u ? u.t / u.n * q.n : null; }, avg) : '']); });
    var cn = [0, 0, 0]; S.holes.forEach(function (a, i) { if (!a || !a.done) return; var d = a.strokes - Number(r.holes[i].par); if (d < 0) cn[0]++; else if (d === 0) cn[1]++; else cn[2]++; }); pt.push(['Under / par / over', cn.join(' / '), '']);
    y = P.tiles(y, pt) + 17; var cols = [{ h: 'Hole', w: 11 }, { h: 'Shot', w: 41, a: 'l' }, { h: 'Finished', w: 36, a: 'l' }, { h: 'SG', w: 12 }], mk = function (L) { return L.map(function (q) { return [no(q.h), NM[q.s.cat] + ', ' + startSay(q.s), endSay(q.s), sgc(q.s.sg)]; }); };
    P.h2(M, y + 13, 'Best shots', hw); P.h2(px, y + 13, 'Costliest shots', hw); y += 20; if (best.length) P.table(M, y, hw, cols, mk(best), 22); if (worst.length) P.table(px, y, hw, cols, mk(worst), 22); y += 18 + 22 * Math.max(best.length, worst.length) + 22;
    P.h2(M, y + 13, 'Every shot', CW, 'where it was hit from, and its strokes gained'); y += 22; P.line(M, y, W - M, y, C.head);
    var mxS = Math.max.apply(null, [6].concat(hs.map(function (q) { return q.a.shots.length; }))), x0 = M + 138, bw = (W - M - 46 - x0) / mxS, rh = Math.min(40, (1004 - y) / Math.max(1, hs.length)), fs = bw < 50 ? 10 : 12;
    hs.forEach(function (q) { var a = q.a, R3 = r.holes[q.i], m = y + rh / 2, d = a.strokes - Number(R3.par); P.t(M + 3, m + 5, no(q.i), { s: 15, b: 1, c: C.ink }); P.t(M + 28, m - 2, 'Par ' + R3.par); if (R3.yards) P.t(M + 28, m + 11, R3.yards + ' yd');
      P.t(M + 104, m + 5, a.strokes + ' ', { s: 15, b: 1, a: 'm', c: d > 0 ? C.loss : d < 0 ? C.gain : C.ink });
      a.shots.forEach(function (s, j) { var bx = x0 + j * bw, v = s.sg, f = v >= 0.3 ? '#bfe3cb' : v >= 0.05 ? '#e3f3e8' : v <= -0.3 ? '#f3c9c0' : v <= -0.05 ? '#fae8e4' : '#f0f3f1'; P.box(bx, y + 2, bw - 3, rh - 4, f, 4);
        P.t(bx + (bw - 3) / 2, m - 2, fit(startSay(s), bw - 6, fs), { a: 'm', s: fs, c: C.ink }); P.t(bx + (bw - 3) / 2, m + 11, sg(v), { a: 'm', s: fs, b: 1, c: tone(v) }); });
      P.t(W - M - 3, m + 5, sg(a.sg), { s: 14, b: 1, c: tone(a.sg), a: 'r' }); y += rh; P.line(M, y, W - M, y); });
    P.foot(foot + ' Dark boxes are 0.3 or more.', '5 of 5'); out.push(P); return out;
  }
  // "Putting" on its own says little: when this round's putts ran long (or short) on one slope, the practice is that slope
  function sharper(p, SR) {
    if (p.area !== 'putting' || p.title !== 'Putting' || !SR.slope) return p; var b = SR.rows.filter(function (q) { return q.pts.length >= 3 && Math.abs(q.avg) >= 2.5; }).sort(function (a, c) { return Math.abs(c.avg) - Math.abs(a.avg); })[0]; if (!b) return p;
    return { area: p.area, share: p.share, title: b.n + ' putting speed', drill: 'From 20, 30 and 40 ft' + (b.n === 'Flat' ? ' on flat ground' : ' ' + b.n.toLowerCase()) + ', stop each ball inside a 3 ft circle. They are finishing ' + (b.avg > 0 ? 'long' : 'short') + ' now. Goal: 8 of 10.' };
  }
  function areaName(k) { return (AREAS.filter(function (a) { return a.k === k; })[0] || { n: '' }).n; }

  // ---------- the coach report ----------
  function monthStart(t, back) { var d = new Date(t); return new Date(d.getFullYear(), d.getMonth() - (back || 0), 1).getTime(); }
  // the time frames to offer, newest first: each month with a round, practice or a test in it, then the last 3 months
  function periods(X, now) {
    now = now || Date.now(); var all = X.rounds.concat(X.logs, X.tests).map(function (q) { return Date.parse(q.date); }).filter(function (t) { return t <= now + DAY; }), out = [];
    for (var i = 0; i < 12 && out.length < 4; i++) { var a = monthStart(now, i), b = monthStart(now, i - 1); if (!all.some(function (t) { return t >= a && t < b; })) continue; var d = new Date(a);
      out.push({ id: d.getFullYear() + '-' + (d.getMonth() < 9 ? '0' : '') + (d.getMonth() + 1), name: MONTH[d.getMonth()] + ' ' + d.getFullYear(), short: MON[d.getMonth()], from: a, to: b, pfrom: monthStart(now, i + 1), prev: MON[new Date(monthStart(now, i + 1)).getMonth()], part: b > now }); }
    if (all.some(function (t) { return t >= now - 91 * DAY; })) out.push({ id: '3m', name: 'Last 3 months', short: 'Now', from: now - 91 * DAY, to: now + DAY, pfrom: now - 182 * DAY, prev: 'Before' });
    return out;
  }
  // which one to open on: this month, or last month while this one is under a week old
  function defaultPeriod(L, now) { if (!L.length) return null; return new Date(now || Date.now()).getDate() <= 7 && L[0].part && L[1] && L[1].id !== '3m' ? L[1] : L[0]; }
  function inP(q, a, b) { var t = Date.parse(q.date); return t >= a && t < b; }
  function stats(list, X) { // averages over rounds, per 18 holes
    var R = list.filter(function (r) { return !r.scoreOnly; }), Ss = R.map(function (r) { return X.SG.summarize(r, X.bl); }), holes = sum(Ss, nH), all = list.map(function (r) { return { r: r, S: X.SG.summarize(r, X.bl) }; }), sc = all.map(function (q) { return X.SG.score18(q.S); }).filter(function (v) { return v != null; }), per = function (v) { return holes ? v / holes * 18 : null; };
    return { n: list.length, sums: Ss, all: all, score: mean(sc), sg: per(sum(Ss, function (S) { return S.sgTotal; })), areas: AREAS.map(function (a) { return per(sum(Ss, function (S) { return S.cats[a.k].sg; })); }),
      fw: [sum(Ss, function (S) { return S.fwHit; }), sum(Ss, function (S) { return S.fwTotal; })], gir: [sum(all, function (q) { return q.S.gir; }), sum(all, function (q) { return q.S.girHoles; })] };
  }
  // three things for the next lesson: repeated misses (tee, approach, wedges), what the putting analysis found, checks way off in the test
  function lesson(N, X, test) {
    var out = [], NAME = { puttspeed: 'Long putts', puttline: 'Putts from 4–15\'', wedgedist: 'Wedges', irondist: 'Approaches', ironside: 'Approaches', teeside: 'Drives' }, lossOf = {}; AREAS.forEach(function (a, i) { lossOf[a.k] = N.areas[i] == null ? 0 : -N.areas[i]; });
    var pt = X.PUTT.analyse(X.PUTT.collect(N.all.map(function (q) { return q.r; }), X.SG, X.bl), X.SG, X.bl).findings || [];
    pt.filter(function (f) { return f.sev > 0 && !/green reading/i.test(f.title) && f.focus !== 'Green reading'; }).slice(0, 2).forEach(function (f, i) { out.push({ area: 'putting', t: say(f.title), d: say(f.text).replace(/ ?Costs about [\d.]+ strokes a round\./, '').replace(/ ?Enter the read on more straight putts[^.]*\./, '').replace(/ ?Fix the start line first[^.]*\./, ' Fix the start line first.'), w: lossOf.putting + f.sev * 0.5 - i * 0.8 }); });
    X.INSIGHTS.patterns(N.sums, X.SG, X.bl).forEach(function (p) { if (p.area === 'putting' && out.some(function (o) { return o.area === 'putting'; })) return;
      out.push({ area: p.area, t: (NAME[p.id] || areaName(p.area)) + ' ' + p.dir.replace('finished ', 'finish ').replace('missed ', 'miss ').replace(/^(left|right)$/, 'miss $1'), d: say(p.text.replace(/ over your last \d+ rounds| this round/, '')) + ' ' + say(p.ask), w: lossOf[p.area] + Math.min(1, p.lost / Math.max(1, N.n) * 0.3) }); });
    // an approach distance that loses half a stroke a round or more, when no one miss explains it
    if (!out.some(function (o) { return o.area === 'approach'; })) { var b = byDist(N.sums).ap.filter(function (q) { return q.per != null && q.per <= -0.5 && q.shots >= 5; }).sort(function (a, c) { return a.per - c.per; })[0];
      if (b) { var D = missDirs([].concat.apply([], N.sums.map(function (S) { return S.apprMiss; }))); out.push({ area: 'approach', t: 'Approaches from ' + b.n.replace(' +', ' and over'), d: r1(b.per) + ' strokes a round lost over ' + b.shots + ' shots. Missed greens: ' + ['short', 'long', 'left', 'right'].map(function (k) { return D[k] + ' ' + k; }).join(', ') + '. No one-way miss, so check distance control.', w: lossOf.approach + 0.3 }); } }
    if (test) test.warn.forEach(function (w) { var k = { putting: 'putting', chipping: 'short', bunker: 'bunker', wedge: 'approach' }[w.cat]; out.push({ area: k, t: 'Test: ' + say(w.title.split(':')[0]), d: say(w.title) + '.' + (w.bench == null ? '' : ' ' + cap(SHORT[X.bl] || 'The benchmark') + ': about ' + w.bench + (w.unit === 'ft' ? '\'' : '') + '.') + (w.why ? ' ' + say(w.why) : ''), w: lossOf[k] * 0.5 + 0.1 }); });
    out.sort(function (a, b) { return b.w - a.w; }); var top = [], seen = {}; out.forEach(function (o) { if (top.length < 3 && !seen[o.area]) { seen[o.area] = 1; top.push(o); } }); out.forEach(function (o) { if (top.length < 3 && top.indexOf(o) < 0) top.push(o); }); return top;
  }
  function testOf(X, p) { // the newest finished test in the time frame (else the newest before it) against the one before
    var L = X.tests.filter(function (t) { return t.done && Date.parse(t.date) < p.to; }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }); if (!L.length) return null;
    var T = X.SGTEST, cur = T.score(L[0], X.SG, X.bl), prev = L.slice(1).map(function (t) { return T.score(t, X.SG, X.bl); }), one = T.compare(cur, prev.slice(0, 1)), all = T.compare(cur, prev), val = function (sk, s) { if (!s || s.value == null) return '–'; return sk.unit === 'ft' ? r1(s.value) + '\'' : sk.unit === 'balls' ? r1(s.value).replace(/\.0$/, '') + ' balls' : s.value + ' of ' + (s.of || sk.of); };
    return { t: Date.parse(L[0].date), inside: Date.parse(L[0].date) >= p.from, prevT: L[1] ? Date.parse(L[1].date) : null, warn: all.warn, rows: T.SKILLS.filter(function (sk) { return cur.skills[sk.k] && cur.skills[sk.k].value != null && sk.k !== 'bkOn'; }).map(function (sk) { var s = cur.skills[sk.k], st = one.skills[sk.k].status;
      return { n: sk.name + (sk.inside ? ', inside ' + sk.inside + '\'' : sk.unit === 'ft' ? ', average left' : ''), cur: val(sk, s), prev: prev[0] ? val(sk, prev[0].skills[sk.k]) : '', bench: s.bench == null ? '–' : sk.unit === 'ft' ? Math.round(s.bench) + '\'' : r1(s.bench) + ' of ' + (s.of || sk.of), st: st, d: one.skills[sk.k].delta }; }) };
  }
  function areaSay(v) { return v == null ? '' : Math.abs(v) < 0.05 ? 'level' : r1(v) + (v < 0 ? ' lost' : ' gained'); }
  // X: { SG, INSIGHTS, PUTT, MYGAME, SGTEST, DRILLS, who, bl, rounds (finished), logs, tests, plan ([{ name, focus }] or null), college }, p: one of periods()
  function coach(X, p) {
    var cur = X.rounds.filter(function (r) { return inP(r, p.from, p.to); }), prev = X.rounds.filter(function (r) { return inP(r, p.pfrom, p.from); }), N = stats(cur, X), B = X.SG.baseline(X.bl), beforeName = p.prev;
    if (!prev.length) { prev = X.rounds.filter(function (r) { return Date.parse(r.date) < p.from; }).sort(function (a, b) { return Date.parse(b.date) - Date.parse(a.date); }).slice(0, 10); beforeName = 'Before'; }
    var O = prev.length ? stats(prev, X) : null, inW = beforeName === 'Before' ? 'before' : 'in ' + beforeName, TS = testOf(X, p), pages = [], kind = X.college ? 'Player report' : 'Coach report', sub = X.who + ' · ' + p.name + (p.part ? ' so far' : ''), sub0 = sub, SGP = N.sums.length > 0 || !!TS, total = 1 + (SGP ? 1 : 0) + (X.college ? 0 : 1);
    var two = !!(O && O.sg != null && N.sg != null), CH = two ? AREAS.map(function (a, i) { return { n: a.n, v: N.areas[i], u: O.areas[i], d: N.areas[i] - O.areas[i] }; }) : [], up = CH.slice().sort(function (a, b) { return b.d - a.d; })[0], dn = CH.slice().sort(function (a, b) { return a.d - b.d; })[0];
    // ---- page 1: playing ----
    var P = page(), PR = X.MYGAME.practiceBuild(X.logs, { period: { id: 'rep', win: { cur: [p.from, p.to], prev: [p.pfrom, p.from] }, name: p.name, short: '' } }), y, head, lede = [];
    P.top(kind + ' · Playing', sub);
    if (!N.n) { head = 'No finished rounds ' + (p.id === '3m' ? 'in the last 3 months' : 'in ' + p.name); lede.push(PR.cur.total ? hm(PR.cur.total) + ' of practice was logged. The training page has the detail.' : ''); }
    else { var ds = O && O.score != null && N.score != null ? O.score - N.score : null;
      head = ds == null ? plural(N.n, 'round') + (N.score != null ? ', average ' + r1(N.score) : '') + '.' : Math.abs(ds) < 0.5 ? 'Scoring held steady at ' + r1(N.score) + '.' : 'Scoring ' + (ds > 0 ? 'improved ' : 'went up ') + r1(ds) + ' shots.';
      if (two && up.d >= 0.3) { head += ' ' + up.n + ' gained the most.'; lede.push(up.n + ' went from ' + areaSay(up.u) + ' to ' + areaSay(up.v) + ' a round.'); }
      if (two && dn.d <= -0.3) { if (!(up.d >= 0.3)) head += ' ' + dn.n + ' lost more.'; lede.push(dn.n + (dn.v < 0 ? ' lost ' : ' gained ') + r1(dn.d) + (dn.v < 0 ? ' more' : ' less') + ' than ' + inW + '.'); }
      if (N.sg != null && !two) { var w = AREAS.map(function (a, i) { return { n: a.n, v: N.areas[i] }; }).sort(function (a, b) { return a.v - b.v; })[0]; lede.push(w.v < -0.05 ? w.n + ' lost the most: ' + r1(w.v) + ' strokes a round.' : 'No area lost strokes against ' + B.name + '.'); }
      if (N.n < 3) lede.push('Only ' + plural(N.n, 'round') + ', so read it lightly.'); }
    y = P.head(70, head, lede.filter(Boolean).join(' ')) + 14;
    var was = function (v, f) { return O && v != null ? f(v) + ' ' + inW : ''; }, tour = cur.filter(function (r) { return r.play === 'tournament'; }).length, pct = function (a) { return a[1] ? Math.round(100 * a[0] / a[1]) + '%' : '–'; };
    var tl = [['Avg score', N.score == null ? '–' : r1(N.score), was(O && O.score, r1)], ['Strokes gained', sg(N.sg), was(O && O.sg, sg), tone(N.sg)], ['Greens', pct(N.gir), O && O.gir[1] ? pct(O.gir) + ' ' + inW : '']];
    if (X.college) tl.push(['Fairways', pct(N.fw), O && O.fw[1] ? pct(O.fw) + ' ' + inW : '']); else tl.push(['Practice', PR.cur.total ? hm(PR.cur.total) : '0m', PR.prev && beforeName !== 'Before' ? hm(PR.prev.total) + ' ' + inW : '']);
    tl.push(['Rounds', String(N.n), tour ? tour + ' tournament' : '']); y = P.tiles(y, tl) + 17;
    var items = X.college ? [] : N.sums.length ? lesson(N, X, TS) : [], bh = items.length ? P.boxH(items, { max: 6 }) : 0, floor = 1004 - bh - (bh ? 16 : 0);
    if (N.sums.length) {
      // the spider (My Game's) beside the areas: the shape at a glance, then the numbers
      var sw2 = 300, ax = M + sw2 + 34, aw = CW - sw2 - 34, gm = X.MYGAME.shape(cur, X.SG, X.bl), gp = two ? X.MYGAME.shape(prev, X.SG, X.bl) : null;
      P.h2(M, y + 13, 'My Game', sw2); P.h2(ax, y + 13, 'Strokes gained a round', aw); spider(P, M + sw2 / 2, y + 127, 72, gm, gp, X.MYGAME);
      if (two) { P.t(W - M, y + 13, p.short, { a: 'r' }); var kx = W - M - tw(p.short, 12) - 11; P.dot(kx, y + 9, 5, C.ink); kx -= 14; P.t(kx, y + 13, beforeName, { a: 'r' }); P.dot(kx - tw(beforeName, 12) - 10, y + 9, 4.5, '#ffffff', C.axis, 2); }
      var ky = y + 13, kb = M + sw2; P.t(kb, ky, SHORT[X.bl] || B.name, { a: 'r' }); kb -= tw(SHORT[X.bl] || B.name, 12) + 22; [0, 6, 12].forEach(function (q) { P.line(kb + q, ky - 4, kb + q + 4, ky - 4, C.ink, 1.5); }); if (two) { kb -= 10; P.t(kb, ky, beforeName, { a: 'r' }); P.box(kb - tw(beforeName, 12) - 16, ky - 9, 11, 9, '#c3cbc5', 2); }
      changeChart(P, ax, aw, y + 18, two ? CH : AREAS.map(function (a, i) { return { n: a.n, v: N.areas[i] }; }), 38, { cur: p.short, prev: two ? beforeName : null }); y += 18 + 18 + 190 + 18;
      var D = byDist(N.sums), hw = (CW - 36) / 2, px = M + hw + 36, par = X.INSIGHTS.parLeaveFt, bn = SHORT[X.bl] || B.name; P.h2(M, y + 13, 'Approach, by distance', hw, 'strokes gained a round'); var yl = bars(P, M, y + 22, hw, D.ap, 26);
      var mis = missDirs([].concat.apply([], N.sums.map(function (S) { return S.apprMiss; }))), mt = mis.short + mis.long + mis.left + mis.right; if (mt) P.para(M, yl + 22, 'Missed greens: ' + ['short', 'long', 'left', 'right'].filter(function (k) { return mis[k]; }).map(function (k) { return mis[k] + ' ' + k; }).join(', ') + '.', hw, { s: 13, lh: 17, max: 2 });
      P.h2(px, y + 13, 'Proximity to the pin', hw); P.t(px + hw, y + 13, bn, { a: 'r' }); P.line(px + hw - tw(bn, 12) - 7, y + 3, px + hw - tw(bn, 12) - 7, y + 15, C.ink, 2); y = proxChart(P, px, y + 22, hw, proximity(N.sums, X.SG, X.bl, par), two ? proximity(O.sums, X.SG, X.bl, par) : null, 42) + 18;
    }
    if (N.n) {
      var room = floor - y - 18, rh = Math.max(21, Math.min(30, room / Math.max(5, Math.min(N.n, X.college ? 12 : 8)))), fitN = Math.max(3, Math.floor(room / rh)), rows = N.all.slice().sort(function (a, b) { return Date.parse(b.r.date) - Date.parse(a.r.date); }), more = rows.length > fitN ? rows.length - (fitN - 1) : 0;
      var T = (more ? rows.slice(0, fitN - 1) : rows).map(function (q) { var s = q.S; return [dstr(q.r.date), q.r.course || 'Round', q.r.play === 'tournament' ? 'Tournament' : q.r.play === 'practice' ? 'Practice' : '–', s.strokes + ' (' + toPar(s.toPar) + ')', s.scoreOnly ? '–' : { t: sg(s.sgTotal), c: tone(s.sgTotal) }, s.fwTotal ? s.fwHit + '/' + s.fwTotal : '–', s.girHoles ? s.gir + '/' + s.girHoles : '–']; });
      if (more) T.push([{ t: '+' + more, c: C.mute }, { t: 'earlier rounds', c: C.mute }, '', '', '', '', '']);
      P.table(M, y, CW, [{ h: 'Date', w: 11 }, { h: 'Course', w: 30, a: 'l' }, { h: 'Type', w: 17, a: 'l' }, { h: 'Score', w: 12 }, { h: 'SG', w: 9 }, { h: 'Fairways', w: 11 }, { h: 'Greens', w: 10 }], T, rh);
    }
        if (items.length) P.darkBox(1004 - bh, 'For the next lesson', items, { max: 6 });
    P.foot('Strokes gained are against ' + B.name + ', per 18 holes. ' + (two ? 'Change is against ' + (beforeName === 'Before' ? 'the rounds before' : beforeName) + '.' : ''), '1 of ' + total); pages.push(P); if (SGP) pages.push(shortPage()); if (X.college) return pages;
    // ---- the last page: training ----
    P = page(); P.top(kind + ' · Training', sub); var G = [['driving', ['drive']], ['approach and wedges', ['irons', 'wedges']], ['the short game', ['chip', 'bunker']], ['putting', ['lag', 'short']]], shape = N.sums.length ? X.MYGAME.shape(cur, X.SG, X.bl) : null, VS = shape ? X.MYGAME.practiceVsGame(shape, PR.cur) : null, gap = null;
    if (VS) { gap = G.map(function (g) { var s = VS.rows.filter(function (q) { return g[1].indexOf(q.k) >= 0; }); return { n: g[0], l: sum(s, function (q) { return q.lostShare; }), p: sum(s, function (q) { return q.timeShare; }) }; }).sort(function (a, b) { return (b.l - b.p) - (a.l - a.p); })[0]; if (gap.l - gap.p < 0.15) gap = null; }
    var pc = function (v) { return Math.round(v * 100) + '%'; };
    head = !PR.cur.total ? 'No practice logged ' + (p.id === '3m' ? 'in the last 3 months' : 'in ' + p.name) : gap ? hm(PR.cur.total) + ' of practice, ' + (gap.p < 0.005 ? 'none' : pc(gap.p)) + ' of it on ' + gap.n : hm(PR.cur.total) + ' of practice' + (VS ? ', close to where strokes are lost' : '');
    var top = PR.cur.spokes.slice().sort(function (a, b) { return b.min - a.min; })[0]; sub = gap ? cap(gap.n) + (/ and /.test(gap.n) ? ' were ' : ' was ') + pc(gap.l) + ' of the strokes lost. ' : ''; if (PR.cur.total) sub += 'Most time went to ' + top.name.toLowerCase() + ' (' + pc(top.share) + ').';
    y = P.head(70, head, sub, 24) + 18;
    if (PR.cur.total) { var lw = 330, rx = M + lw + 36, rw = CW - lw - 36, hgt = 250; P.h2(M, y + 13, 'Practice by week', lw, plural(PR.cur.sessions, 'day')); weeks(P, M, y + 22, lw, hgt, X.logs, p);
      if (VS) { P.h2(rx, y + 13, 'Lost vs practiced', rw); P.t(W - M, y + 13, 'practice', { a: 'r' }); P.box(W - M - 62, y + 5, 11, 8, C.blue); P.t(W - M - 74, y + 13, 'strokes lost', { a: 'r' }); P.box(W - M - 154, y + 5, 11, 8, C.loss); lostBars(P, rx, y + 22, rw, hgt, VS.rows); }
      else { P.h2(rx, y + 13, 'Practice by skill', rw); var sk = PR.cur.spokes.filter(function (q) { return q.min; }).sort(function (a, b) { return b.min - a.min; }); sk.forEach(function (q, i) { var yy = y + 26 + i * 27; P.t(rx, yy + 13, q.name, { s: 13, c: C.ink }); P.box(rx + 90, yy + 4, (rw - 150) * q.min / sk[0].min, 12, C.blue, 2); P.t(W - M, yy + 14, hm(q.min), { s: 13, c: C.ink, a: 'r' }); }); }
      y += 22 + hgt + 22; }
    // the bottom box: homework since the last lesson, and the plan
    var hw2 = homework(X, p, N), bx = []; if (hw2) bx.push(hw2); if (X.plan && X.plan.length) bx.push({ t: 'Practice plan now', d: X.plan.slice(0, 3).map(function (q, i) { return (i + 1) + '. ' + q; }).join('  ') });
    bh = bx.length ? P.boxH(bx, { max: 4 }) : 0; floor = 1004 - bh - (bh ? 18 : 0); var DR = drills(X, p), FO = focuses(X, p), tw1 = (CW - 36) / 2, rowsMax = Math.max(2, Math.floor((floor - y - 18) / 24));
    if (FO.length) P.table(M, y, DR.length ? tw1 : CW, [{ h: 'What was practiced', w: 52 }, { h: 'Times', w: 18 }, { h: 'Time', w: 26 }], FO.slice(0, Math.min(8, rowsMax)), Math.max(24, Math.min(32, (floor - y - 18) / Math.min(8, rowsMax, FO.length))));
    if (DR.length) P.table(FO.length ? M + tw1 + 36 : M, y, FO.length ? tw1 : CW, [{ h: 'Drill', w: 47 }, { h: 'First', w: 15 }, { h: 'Latest', w: 16 }, { h: 'Goal', w: 22 }], DR.slice(0, Math.min(8, rowsMax)), Math.max(24, Math.min(32, (floor - y - 18) / Math.min(8, rowsMax, Math.max(DR.length, FO.length)))));
    else if (!FO.length && PR.cur.total) P.t(M, y + 12, 'No scored drills.');
    if (bx.length) P.darkBox(1004 - bh, 'Homework and plan', bx, { max: 4 });
    P.foot('Practice time includes lessons.', total + ' of ' + total); pages.push(P); return pages;

    // ---- page 2: short game and putting ----
    function shortPage() {
      var Q = page(), y = 70, A = N.sums.length ? X.PUTT.analyse(X.PUTT.collect(N.all.map(function (q) { return q.r; }), X.SG, X.bl), X.SG, X.bl) : null, AO = A && O && O.sums.length ? X.PUTT.analyse(X.PUTT.collect(O.all.map(function (q) { return q.r; }), X.SG, X.bl), X.SG, X.bl) : null, bn2 = SHORT[X.bl] || B.name, TP = tempo(N, X);
      Q.top(kind + ' · Short game and putting', sub0);
      if (A) {
        var put = N.areas[4], arg = N.areas[2] || 0, word = function (v) { return Math.abs(v) < 0.05 ? 'was level' : (v < 0 ? 'lost ' : 'gained ') + r1(v); }, ud = N.sums.reduce(function (t, S) { var u = upDown(S); return [t[0] + u.n, t[1] + u.of]; }, [0, 0]), uo = O ? O.sums.reduce(function (t, S) { var u = upDown(S); return [t[0] + u.n, t[1] + u.of]; }, [0, 0]) : [0, 0];
        var bads = A.ranges.slice(1).map(function (g) { return g.rows.slice(0, 3).filter(function (q) { return q.issue === 'long' || q.issue === 'short'; }).map(function (q) { return { g: g, q: q }; }); }), all = [].concat.apply([], bads).sort(function (a, b) { return b.q.n * Math.abs(b.q.avg) - a.q.n * Math.abs(a.q.avg); })[0];
        Q.t(M, 70 + 24 * 0.86, 'Around the green ' + word(arg) + ' a round', { s: 24, b: 1, c: C.ink }); y = Q.head(101, 'Putting ' + word(put) + ' a round', all ? all.q.name + ' putts from ' + all.g.name.replace(' ft', '\'') + ' finish ' + r1(all.q.avg) + '\' ' + (all.q.avg > 0 ? 'long' : 'short') + ' on average, the biggest speed miss.' : A.putts ? 'No slope or distance shows a clear speed miss.' : '', 24) + 16;
        var old = function (v, f) { return v == null ? '' : f(v) + ' ' + inW; }, pc0 = function (v) { return Math.round(v) + '%'; }, tl2 = [['Putts a round', A.holes ? r1(A.puttsRound) : '–', old(AO && AO.puttsRound, r1)], ['3-putts a round', A.holes ? r1(A.threeRound) : '–', old(AO && AO.threeRound, r1)], ['Made from 3–5\'', A.made35.n ? pc0(A.made35.pct) : '–', old(AO && AO.made35.pct, pc0)], ['Lags inside 3\'', A.lag.n ? pc0(A.lag.in3Pct) : '–', old(AO && AO.lag.in3Pct, pc0)], ['Up and down', pct(ud), uo[1] ? pct(uo) + ' ' + inW : '']], sv2 = sandSaves(N.sums), sv0 = O ? sandSaves(O.sums) : { of: 0 };
        if (sv2.of) tl2.push(['Sand saves', sv2.n + '/' + sv2.of, sv0.of ? sv0.n + '/' + sv0.of + ' ' + inW : '']);
        if (TP) tl2.push(['Putting tempo', TP.r.toFixed(1) + ' : 1', 'goal 2 : 1']);
        y = Q.tiles(y, tl2) + 18; var D2 = byDist(N.sums), par2 = X.INSIGHTS.parLeaveFt, w1 = 206, x2 = M + w1 + 26, w2 = 232, x3 = x2 + w2 + 24, w3 = W - M - x3, AG = aroundGreen(N.sums, X.SG, X.bl, par2), AGO = O && O.sums.length ? aroundGreen(O.sums, X.SG, X.bl, par2) : null; Q.h2(M, y + 13, 'Putting', w1, 'strokes gained a round'); Q.h2(x2, y + 13, 'Chips', w2, 'strokes gained a round'); Q.h2(x3, y + 13, 'Chip proximity', w3); Q.t(W - M, y + 13, bn2, { a: 'r' }); Q.line(W - M - tw(bn2, 12) - 6, y + 3, W - M - tw(bn2, 12) - 6, y + 15, C.ink, 2);
        bars(Q, M, y + 22, w1, D2.pt, 23, 58); bars(Q, x2, y + 22, w2, AG, 28.75, 72); chipProx(Q, x3, y + 22, w3, AG, AGO, 28.75); y += 22 + 115 + 20;
        if (A.ranges.some(function (g) { return g.id !== 'tap' && g.n; })) { Q.h2(M, y + 13, 'Speed by slope', CW); var kx2 = W - M; Q.t(kx2, y + 13, 'average', { a: 'r' }); kx2 -= tw('average', 12) + 6; Q.line(kx2, y + 3, kx2, y + 15, C.ink, 2.2); kx2 -= 14; Q.t(kx2, y + 13, 'target', { a: 'r' }); kx2 -= tw('target', 12) + 16; Q.box(kx2, y + 4, 11, 10, C.zone); kx2 -= 12; Q.t(kx2, y + 13, 'dot = holed, cross = missed', { a: 'r' }); y = slopePanels(Q, y + 22, A, A.ranges.some(function (g) { return g.rows[3] && g.rows[3].n; }) ? 38 : 48, X.PUTT) + 8; }
      } else y = Q.head(70, 'Short game test', 'No rounds with every shot in this time frame.', 24) + 18;
      if (TS) { var n = TS.rows.length, r2 = Math.max(20, Math.min(30, (1000 - y - 18) / n)); testTable(Q, y, TS, B, Math.min(n, Math.floor((1000 - y - 18) / r2)), r2); }
      else { Q.h2(M, y + 13, 'Short game test', CW); Q.para(M, y + 34, 'No finished test yet. It takes about 45 minutes and shows which short game shots to work on.', CW, { s: 13 }); }
      Q.foot((A ? 'Lags = first putts from 20\' and over. Chip proximity = average distance left' + (O ? ', gray = ' + (inW === 'before' ? 'before' : inW.replace(/^in /, '')) : '') + '. ' : '') + (TS ? (TS.inside ? '' : 'Last test shown, none in this time frame.') : ''), '2 of ' + total); return Q;
    }

    function tempo(N2, X2) { var f = function (L) { return X2.PUTT.tempoStats(X2.PUTT.collect(L.map(function (q) { return q.r; }), X2.SG, X2.bl).putts); }, t = N2.all.length ? f(N2.all) : { n: 0 }; if (t.n < 5) return null; var o = O ? f(O.all) : { n: 0 }, b = mean(t.putts.map(function (q) { return q.tp.b; })); return { r: t.ratio, was: o.n >= 5 ? o.ratio : null, d: 'Backstroke ' + b.toFixed(2) + ' s. ' + (t.steady ? 'Steady' : 'Changes') + ' from putt to putt. ' + t.n + ' putts recorded.' }; }
  }
  function testTable(P, y, TS, B, n, rh) {
    var rows = TS.rows.slice(); if (rows.length > n) rows = rows.map(function (r, i) { return { r: r, i: i, w: r.st === 'worse' ? 0 : r.st === 'better' ? 1 : 2 }; }).sort(function (a, b) { return a.w - b.w || a.i - b.i; }).slice(0, n).sort(function (a, b) { return a.i - b.i; }).map(function (q) { return q.r; });
    return P.table(M, y, CW, [{ h: 'Short game test', w: 40 }, { h: TS.prevT ? dstr(TS.prevT) : '', w: 15 }, { h: dstr(TS.t), w: 15 }, { h: B.name, w: 18 }, { h: '', w: 12 }], rows.map(function (r) {
      return [r.n, { t: r.prev, c: C.mute }, { t: r.cur, b: 1 }, { t: r.bench, c: C.mute }, r.st === 'better' ? { t: 'better', c: C.gain } : r.st === 'worse' ? { t: 'worse', c: C.loss } : { t: r.st ? 'same' : '', c: C.mute }]; }), rh);
  }
  function weeks(P, x, y, w, h, logs, p) { // practice per week, Mondays; the weeks that touch the time frame, only its own days counted
    var d = new Date(p.from), a = new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() + 6) % 7), end = Math.min(p.to, Date.now() + DAY), B = [];
    for (var i = 0; i < 16 && a.getTime() < end; i++) { var b = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 7); B.push({ from: Math.max(p.from, a.getTime()), to: Math.min(p.to, b.getTime()), min: 0, les: false }); a = b; }
    logs.forEach(function (e) { var t = Date.parse(e.date); B.forEach(function (q) { if (t >= q.from && t < q.to) { q.min += e.min; if (e.kind === 'lesson') q.les = true; } }); });
    var mx = Math.max.apply(null, [1].concat(B.map(function (q) { return q.min; }))), gap = B.length > 7 ? 5 : 10, bw = (w - gap * (B.length - 1)) / B.length, small = B.length > 7;
    B.forEach(function (q, i2) { var bx = x + i2 * (bw + gap), bh = q.min / mx * (h - 42); P.box(bx, y + h - 20 - bh, bw, bh, C.blue, 4); if (!bh) P.line(bx, y + h - 20, bx + bw, y + h - 20, C.head);
      if (!small && q.min) P.t(bx + bw / 2, y + h - 26 - bh, hm(q.min), { s: bw < 56 ? 12 : 13, b: 1, c: C.ink, a: 'm' }); if (q.les) { if (!small && bh > 26) P.t(bx + bw / 2, y + h - 30, 'lesson', { c: '#ffffff', a: 'm' }); else P.dot(bx + bw / 2, y + h - 28, 3, '#ffffff'); }
      if (!small || i2 % 3 === 0) P.t(bx + (small ? 0 : bw / 2), y + h - 4, dstr(q.from), { a: small ? 'l' : 'm' }); });
  }
  function lostBars(P, x, y, w, h, rows) {
    var rh = h / rows.length, x0 = x + 84, x1 = x + w - 38, mx = Math.max.apply(null, rows.map(function (r) { return Math.max(r.lostShare, r.timeShare); }));
    rows.forEach(function (r, i) { var m = y + rh * (i + 0.5), g = r.lostShare - r.timeShare >= 0.12; P.t(x, m + 4, r.name, { s: 13, b: g, c: g ? C.loss : C.ink });
      [[r.lostShare, C.loss], [r.timeShare, C.blue]].forEach(function (b, j) { var by = m - 11 + j * 12, bw = (x1 - x0) * b[0] / mx; P.box(x0, by, bw, 8, b[1], 2); P.t(x0 + bw + 5, by + 8, Math.round(b[0] * 100) + '%', { s: 12 }); }); });
  }
  function drills(X, p) { // library drills with a score in the time frame: the first and the latest, with the goal at the latest level
    var by = {}; X.logs.filter(function (e) { return e.drill && e.score != null && inP(e, p.from, p.to); }).sort(function (a, b) { return Date.parse(a.date) - Date.parse(b.date); }).forEach(function (e) { (by[e.drill] = by[e.drill] || []).push(e); });
    return Object.keys(by).map(function (k) { return { d: X.DRILLS.drill(k), L: by[k] }; }).filter(function (q) { return q.d; }).sort(function (a, b) { return b.L.length - a.L.length; }).slice(0, 8).map(function (q) { var f = q.L[0], l = q.L[q.L.length - 1], g = X.DRILLS.goal(q.d, l.lv), same = f.lv === l.lv;
      return [q.d.name + (l.lv ? ', ' + X.DRILLS.LV[l.lv - 1].toLowerCase() : ''), { t: q.L.length > 1 ? (same ? String(f.score) : f.score + ' (' + X.DRILLS.LV[f.lv - 1].toLowerCase() + ')') : '–', c: C.mute }, { t: String(l.score), c: l.score >= g ? C.gain : C.ink }, g + ' of ' + q.d.of]; });
  }
  function focuses(X, p) { // what the practice time went into: the focus as it was logged (else the skill), most time first
    var by = {}, nm = {}; X.MYGAME.SPOKES.forEach(function (s) { nm[s.k] = s.name; }); X.logs.filter(function (e) { return inP(e, p.from, p.to); }).forEach(function (e) { var k = e.kind === 'lesson' ? 'Lesson' : !e.focus ? nm[e.spoke] : /^(Distance control|Mechanics|Other)$/.test(e.focus) ? nm[e.spoke] + ', ' + e.focus.toLowerCase() : e.focus, q = by[k] = by[k] || { n: 0, min: 0, d: {} }; q.min += e.min; q.d[String(e.date).slice(0, 10)] = 1; });
    return Object.keys(by).sort(function (a, b) { return by[b].min - by[a].min; }).map(function (k) { return [k, { t: String(Object.keys(by[k].d).length), c: C.mute }, hm(by[k].min)]; }); }
  function homework(X, p, N) { // the last lesson: the time put into it since, and the strokes gained there before and after
    var L = X.logs.filter(function (e) { return e.kind === 'lesson' && Date.parse(e.date) < p.to && Date.parse(e.date) >= p.from - 45 * DAY; }).sort(function (a, b) { return Date.parse(b.date) - Date.parse(a.date); }); if (!L.length) return null;
    var id = L[0].lesson || L[0].date, A = L.filter(function (e) { return (e.lesson || e.date) === id; }), t = Date.parse(L[0].date), ks = A.map(function (e) { return e.spoke; }), SP = X.MYGAME.SPOKES.filter(function (s) { return ks.indexOf(s.k) >= 0; }), names = SP.map(function (s) { return s.name.toLowerCase(); }).join(', ').replace(/, ([^,]*)$/, ' and $1');
    var min = sum(X.logs.filter(function (e) { return e.kind !== 'lesson' && ks.indexOf(e.spoke) >= 0 && Date.parse(e.date) >= t && Date.parse(e.date) < p.to; }), function (e) { return e.min; });
    var R = X.rounds.filter(function (r) { return !r.scoreOnly; }).sort(function (a, b) { return Date.parse(a.date) - Date.parse(b.date); }), bef = R.filter(function (r) { return Date.parse(r.date) < t; }).slice(-5), aft = R.filter(function (r) { return Date.parse(r.date) >= t && Date.parse(r.date) < p.to; });
    var val = function (Z) { return sum(X.MYGAME.shape(Z, X.SG, X.bl).spokes.filter(function (s) { return ks.indexOf(s.k) >= 0; }), function (s) { return s.value || 0; }); }, d = (min ? hm(min) : 'No practice') + ' logged on ' + names + ' since.';
    if (bef.length >= 2 && aft.length >= 2) d += ' Strokes gained there: ' + sg(val(bef)) + ' a round before, ' + sg(val(aft)) + ' after (' + bef.length + ' and ' + aft.length + ' rounds).';
    return { t: 'Since the ' + dstr(t) + ' lesson', m: '', d: (L[0].what ? cap(L[0].what) + '. ' : '') + d };
  }
  function fileName(kind, who, tag) { var w = function (s) { return String(s || '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, ''); }; return ['Strokewise', kind, w(who), w(tag)].filter(Boolean).join('-') + '.pdf'; }

  var API = { W: W, H: H, M: M, round: round, coach: coach, periods: periods, defaultPeriod: defaultPeriod, svg: svg, pdf: pdf, fileName: fileName, textWidth: tw, wrap: wrap, proximity: proximity, aroundGreen: aroundGreen, byDist: byDist, upDown: upDown, testOf: testOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.REPORTS = API;
})(this);

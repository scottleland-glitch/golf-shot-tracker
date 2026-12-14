// v327 (Scott, Beta): checking the watch's putting tempo against video. Settings › Beta › Validation sessions › a session:
// the watch's strokes (time from the first stroke, back, forward, ratio, strike), Share as a spreadsheet (CSV), and Compare with video:
// open a slow-motion video, step it frame by frame, tap Start · Top · Impact for each putt. The two lists are lined up by the gaps between
// putts (a missed or extra stroke is skipped), and each stroke's differences are shown with a pass / fail against ±30 ms and ±0.15.
(function (root) {
  'use strict';
  var PASS = { MS: 30, RATIO: 0.15 };

  /** Line up video strokes with the watch's: by the time since the first stroke, trying the first few watch strokes as the start. */
  function match(watch, video) {
    var best = null;
    if (!watch.length || !video.length) return [];
    for (var k0 = 0; k0 < Math.min(4, watch.length); k0++) for (var v0 = 0; v0 < Math.min(4, video.length); v0++) {
      var pairs = [], used = {};
      video.forEach(function (v, vi) {
        if (vi < v0) return;
        var dt = v.start - video[v0].start, bi = -1, bd = 1.5;
        watch.forEach(function (w, wi) { if (wi < k0 || used[wi]) return; var d = Math.abs((w.t - watch[k0].t) - dt); if (d < bd) { bd = d; bi = wi; } });
        if (bi >= 0) { used[bi] = 1; pairs.push({ w: watch[bi], wi: bi, v: v, vi: vi }); }
      });
      if (!best || pairs.length > best.length) best = pairs;
    }
    return best;
  }
  function summary(pairs) {
    if (!pairs.length) return null;
    var d = function (f) { return pairs.map(f); }, mean = function (L) { return L.reduce(function (t, x) { return t + x; }, 0) / L.length; };
    var db = d(function (p) { return (p.w.b - p.v.back) * 1000; }), df = d(function (p) { return (p.w.f - p.v.fwd) * 1000; }), dr = d(function (p) { return p.w.r - p.v.ratio; });
    var ok = pairs.filter(function (p) { return Math.abs(p.w.b - p.v.back) * 1000 <= PASS.MS && Math.abs(p.w.f - p.v.fwd) * 1000 <= PASS.MS && Math.abs(p.w.r - p.v.ratio) <= PASS.RATIO; }).length;
    return { n: pairs.length, ok: ok, biasB: mean(db), biasF: mean(df), biasR: mean(dr), maxB: Math.max.apply(null, db.map(Math.abs)), maxF: Math.max.apply(null, df.map(Math.abs)), maxR: Math.max.apply(null, dr.map(Math.abs)),
      strikes: pairs.filter(function (p) { return p.w.src === 'impact'; }).length, pass: ok >= Math.ceil(pairs.length * 0.8) };
  }
  function csv(sess) {
    var L = ['stroke,t_s,back_s,forward_s,ratio,wrist_turn_deg,strike'];
    (sess.strokes || []).forEach(function (s, i) { L.push([i + 1, s.t, s.b, s.f, s.r, s.sz, s.src === 'impact' ? 'yes' : 'no'].join(',')); });
    return L.join('\n') + '\n';
  }

  // ---------- v334 (Scott): raw data – the watch's live strokes for this session (turn speed 200/s + accelerometer jolt 400/s) ----------
  /** The session's raw strokes in order (n = 1, 2, …), matched to its stroke list by position. */
  function rawOf(sess, live) {
    var L = (live || []).filter(function (x) { return x && x.sess && x.sess === sess.sess && x.ph === 'validate'; }), out = [];
    L.forEach(function (x) { if (x.n >= 1) out[x.n - 1] = x; });
    return out;
  }
  // v336 (Scott): the strike rule now on the watch – 0.04 g and 6× the stroke's usual jolt after the top (was 0.08 g and 4×).
  // Strokes saved under the old rule are checked again here with the new one, from their raw jolt (slots of 2.5 ms, so a close estimate).
  var RULE = { MIN_G: 0.04, X: 6 };
  function recheck(r) {
    var jt = r && r.jt; if (!jt || !Array.isArray(jt.j)) return null;
    var a = Math.min(jt.j.length - 1, jt.i[1] + Math.round(0.05 * jt.hz)), b = Math.min(jt.j.length - 1, jt.i[3]), L = [];
    for (var k = a; k <= b; k++) L.push(jt.j[k]); L.sort(function (m1, m2) { return m1 - m2; });
    var med = L.length ? L[Math.floor(L.length / 2)] : 0, thr = Math.max(RULE.MIN_G * 1000, RULE.X * med);
    return { thr: thr / 1000, found: (jt.j[jt.pk] || 0) >= thr, old: Math.abs(jt.thr - thr) > 5 };
  }
  /** One stroke's times from its jolt trace (seconds from the putter starting back): top, strike, the biggest jolt after the top, and its size. */
  function joltInfo(r) {
    var jt = r && r.jt; if (!jt || !Array.isArray(jt.j) || !Array.isArray(jt.i) || jt.i.length !== 4) return null;
    var at = function (k) { return (k - jt.i[0]) / jt.hz; };
    return { top: at(jt.i[1]), hit: at(jt.i[2]), finish: at(jt.i[3]), pk: at(jt.pk), pkG: (jt.j[jt.pk] || 0) / 1000, thr: jt.thr / 1000, src: r.src };
  }
  /** v335: the speed humps – forward peak ÷ back peak, and when the forward stroke was fastest vs the jolt (ms; + = after the jolt). */
  function peaks(r) {
    var hf = r && r.hf; if (!hf || !Array.isArray(hf.s) || !Array.isArray(hf.i)) return null;
    var pb = 0, pf = 0, kf = hf.i[1], k;
    for (k = hf.i[0]; k <= hf.i[1] && k < hf.s.length; k++) pb = Math.max(pb, Math.abs(hf.s[k]));
    for (k = hf.i[1]; k <= hf.i[3] && k < hf.s.length; k++) if (Math.abs(hf.s[k]) > pf) { pf = Math.abs(hf.s[k]); kf = k; }
    var tf = (kf - hf.i[0]) / hf.hz, J = joltInfo(r);
    return { ratio: pb ? pf / pb : null, vsJolt: J ? (tf - J.pk) * 1000 : null };
  }
  /** Raw CSV: one row per 2.5 ms slot – time from takeaway, turn speed (rad/s, back = plus), jolt (g), and the watch's marks. */
  function rawCsv(sess, raw) {
    var L = ['stroke,t_ms,turn_rad_s,jolt_g,mark'];
    raw.forEach(function (r, si) { var jt = r && r.jt; if (!jt) return; var hf = r.hf;
      var mk = {}; mk[jt.i[0]] = 'start'; mk[jt.i[1]] = 'top'; mk[jt.i[2]] = (r.src === 'impact' ? 'impact (jolt)' : 'impact (fastest point)'); mk[jt.i[3]] = 'finish'; mk[jt.pk] = (mk[jt.pk] ? mk[jt.pk] + ' + ' : '') + 'biggest jolt';
      jt.j.forEach(function (v, k) { var t = (k - jt.i[0]) / jt.hz, turn = '';
        if (hf && Array.isArray(hf.s)) { var hk = Math.round((t + (hf.i[0] / hf.hz)) * hf.hz); if (hk >= 0 && hk < hf.s.length) turn = (hf.s[hk] / 100).toFixed(2); }
        L.push([si + 1, Math.round(t * 10000) / 10, turn, (v / 1000).toFixed(3), mk[k] || ''].join(',')); }); });
    return L.join('\n') + '\n';
  }
  /** The stroke picture: turn speed on top, jolt below with the spike threshold, the watch's marks (grey) and the video's (orange, lined up at takeaway). */
  function strokeSVG(r, vid) {
    var jt = r.jt, hf = r.hf, W = 340, x0 = 30, x1 = W - 8, H1 = 88, HS = 70, H2 = 74, gap = 14, hasS = !!(hf && Array.isArray(hf.s) && hf.s.length > 3), H = H1 + gap + (hasS ? HS + gap : 0) + H2 + 18;
    var tA = -jt.i[0] / jt.hz, tB = (jt.j.length - 1 - jt.i[0]) / jt.hz, X = function (t) { return x0 + (t - tA) / (tB - tA) * (x1 - x0); };
    var h = '<svg class="tvsvg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Stroke trace: turn speed and accelerometer jolt">';
    if (hf && Array.isArray(hf.s) && hf.s.length > 3) { var mx = 1; hf.s.forEach(function (v) { mx = Math.max(mx, Math.abs(v)); });
      var Y1 = function (v) { return H1 / 2 - v / mx * (H1 / 2 - 4); }, pts = hf.s.map(function (v, k) { return X((k - hf.i[0]) / hf.hz).toFixed(1) + ',' + Y1(v).toFixed(1); }).join(' ');
      h += '<line class="tv0" x1="' + x0 + '" x2="' + x1 + '" y1="' + Y1(0) + '" y2="' + Y1(0) + '"/><polyline class="tvturn" points="' + pts + '"/><text class="tvlab" x="2" y="10">Turn</text><text class="tvlab" x="2" y="22">back +</text>'; }
    if (hasS) { var topS = H1 + gap, mxs = 1; hf.s.forEach(function (v) { mxs = Math.max(mxs, Math.abs(v)); }); // v335 (Scott): speed – both humps up from zero
      var YS = function (v) { return topS + HS - Math.abs(v) / mxs * (HS - 4); }, sp = hf.s.map(function (v, k) { return X((k - hf.i[0]) / hf.hz).toFixed(1) + ',' + YS(v).toFixed(1); }).join(' ');
      h += '<line class="tv0" x1="' + x0 + '" x2="' + x1 + '" y1="' + (topS + HS) + '" y2="' + (topS + HS) + '"/><polyline class="tvturn" points="' + sp + '"/><text class="tvlab" x="2" y="' + (topS + 10) + '">Speed</text>'; }
    var top2 = H1 + gap + (hasS ? HS + gap : 0), jm = Math.max(jt.thr * 1.6, 1); jt.j.forEach(function (v) { jm = Math.max(jm, v); });
    var Y2 = function (v) { return top2 + H2 - v / jm * (H2 - 4); }, bars = '';
    jt.j.forEach(function (v, k) { if (v > 0) bars += 'M' + X((k - jt.i[0]) / jt.hz).toFixed(1) + ' ' + (top2 + H2) + 'V' + Y2(v).toFixed(1); });
    h += '<line class="tv0" x1="' + x0 + '" x2="' + x1 + '" y1="' + (top2 + H2) + '" y2="' + (top2 + H2) + '"/><path class="tvjolt" d="' + bars + '"/>' +
      (function () { var RC = recheck(r), t = RC ? RC.thr * 1000 : jt.thr; return '<line class="tvthr" x1="' + x0 + '" x2="' + x1 + '" y1="' + Y2(t) + '" y2="' + Y2(t) + '"/><text class="tvlab thr" x="' + (x1 - 2) + '" y="' + (Y2(t) - 3) + '" text-anchor="end">needs ' + (t / 1000).toFixed(2) + ' g</text>'; })() + // v336: today's rule
      '<text class="tvlab" x="2" y="' + (top2 + 10) + '">Jolt</text>';
    var pkx = X((jt.pk - jt.i[0]) / jt.hz); h += '<circle class="tvpk" cx="' + pkx.toFixed(1) + '" cy="' + Y2(jt.j[jt.pk]).toFixed(1) + '" r="3.2"/>';
    var mark = function (t, cls, lab, y) { var x = X(t).toFixed(1); return '<line class="tvm ' + cls + '" x1="' + x + '" x2="' + x + '" y1="2" y2="' + (top2 + H2) + '"/><text class="tvml ' + cls + '" x="' + x + '" y="' + y + '" text-anchor="middle">' + lab + '</text>'; };
    h += mark(0, 'w', 'start', H - 4) + mark((jt.i[1] - jt.i[0]) / jt.hz, 'w', 'top', H - 4) + mark((jt.i[2] - jt.i[0]) / jt.hz, 'w', 'impact', H - 4);
    if (vid) h += mark(vid.back, 'v', '', 0) + mark(vid.back + vid.fwd, 'v', 'video', top2 - 3);
    return h + '</svg>';
  }

  // ---------- v335 (Scott): labels on each session, and results by label ----------
  var LABELS = [
    { k: 'dist', name: 'Distance', opts: ['3 ft', '6 ft', '10 ft', '15 ft', '25 ft', '40 ft', 'Mixed'] },
    { k: 'wrist', name: 'Wrist', opts: ['Left', 'Right'] },
    { k: 'pos', name: 'Watch', opts: ['Top of wrist', 'Underside', 'Up the forearm'] },
    { k: 'grip', name: 'Grip', opts: ['Conventional', 'Cross-handed', 'Claw', 'Arm-lock', 'Saw'] },
    { k: 'putter', name: 'Putter', free: true }, { k: 'who', name: 'Player', free: true }, { k: 'note', name: 'Note', free: true }];
  function labelLine(X) { var L = X.lab || {}; return LABELS.filter(function (d) { return d.k !== 'note' && L[d.k]; }).map(function (d) { return L[d.k]; }).join(' · '); }
  function stats(X) { var W = X.strokes || []; return { n: W.length, jolt: W.filter(function (w) { return w.src === 'impact'; }).length, v: X.vres || null }; }
  /** Sessions grouped by one label: sessions, strokes, jolt found, video pass, video impact vs jolt. Unlabelled sessions last, as "Not set". */
  function byLabel(list, k) {
    var G = {}, order = [];
    list.forEach(function (X) { var v = (X.lab || {})[k] || 'Not set', S2 = stats(X); if (!G[v]) { G[v] = { name: v, sess: 0, n: 0, jolt: 0, vn: 0, vok: 0, dj: [] }; order.push(v); }
      var g = G[v]; g.sess++; g.n += S2.n; g.jolt += S2.jolt; if (S2.v) { g.vn += S2.v.n; g.vok += S2.v.ok; if (S2.v.dj != null) g.dj.push([S2.v.dj, S2.v.dn || 1]); } });
    return order.filter(function (v) { return v !== 'Not set'; }).concat(G['Not set'] ? ['Not set'] : []).map(function (v) { var g = G[v], w = 0, t = 0; g.dj.forEach(function (x) { t += x[0] * x[1]; w += x[1]; }); g.djAvg = w ? t / w : null; return g; });
  }

  // ---------- v338 (Scott): video marks paired to watch strokes one at a time, and the video's speed measured from the gaps ----------
  /** The paired strokes, in watch order, each with its local video speed check (out = differs from the others by over 4%). */
  function pairsOf(X, W) {
    var L = Object.keys(X.vp || {}).map(Number).filter(function (i) { return W[i] && X.vp[i] && X.vp[i].hit != null; }).sort(function (a, b) { return a - b; }).map(function (i) { return { wi: i, m: X.vp[i], out: false }; });
    var K = stretch(X, W); if (K.how === 'measured' && L.length >= 3) L.forEach(function (q, j) { var o = L[j ? j - 1 : j + 1], g = W[q.wi].t - W[o.wi].t; if (Math.abs(g) >= 2) { var k = (q.m.start - o.m.start) / g; if (Math.abs(k / K.k - 1) > 0.04) q.out = true; } });
    return L;
  }
  /** Video speed: set by hand, or measured as the median of (video gap ÷ watch gap) between paired putts at least 2 s apart; one putt = a guess (nearest 1 / 2 / 4 / 8×). */
  function stretch(X, W) {
    if (X.vspeed && X.vspeed !== 'auto') return { k: +X.vspeed, how: 'set' };
    var L = Object.keys(X.vp || {}).map(Number).filter(function (i) { return W[i] && X.vp[i] && X.vp[i].hit != null; }).sort(function (a, b) { return a - b; }), R = [];
    for (var a = 0; a < L.length; a++) for (var b = a + 1; b < L.length; b++) { var g = W[L[b]].t - W[L[a]].t; if (g >= 2) R.push((X.vp[L[b]].start - X.vp[L[a]].start) / g); }
    if (R.length) { R.sort(function (x, y) { return x - y; }); return { k: R[Math.floor(R.length / 2)], how: 'measured', n: L.length }; }
    if (L.length === 1) { var m = X.vp[L[0]], w = W[L[0]], r = (m.top - m.start) / w.b, best = [1, 2, 4, 8].sort(function (x, y) { return Math.abs(Math.log(r / x)) - Math.abs(Math.log(r / y)); })[0]; return { k: best, how: 'guess' }; }
    return { k: null, how: null };
  }
  function vidOf(m, k) { k = k || 1; return { start: m.start / k, back: (m.top - m.start) / k, fwd: (m.hit - m.top) / k, ratio: (m.top - m.start) / (m.hit - m.top) }; }
  function nextFree(X, W, from) { for (var i = 0; i < W.length; i++) { var j = (from + i) % W.length; if (!(X.vp && X.vp[j])) return j; } return from || 0; }

  function ui(env) {
    var view = env.view, esc = env.esc;
    function S() { if (!view.tv) view.tv = { id: null, fps: 240, slow: 1, marks: [], cur: null, url: null }; return view.tv; }
    function sess() { var s = S(); return env.log().filter(function (x) { return x.id === s.id; })[0] || null; }
    function f3(v) { return (Math.round(v * 1000) / 1000).toFixed(3); }
    function html() {
      var s = S(), X = sess();
      var h = '<div class="setpage tvpage" id="tvpage"><div class="settop topbar"><button class="setback" data-act="tvback" id="tvback">‹ Sessions</button></div><h1 class="settitle">Validation</h1>';
      if (!X) return h + '<p class="muted">This session is gone.</p></div>';
      var W = X.strokes || [];
      h += '<p class="tvsub">' + esc(X.day || '') + ' · ' + W.length + ' stroke' + (W.length === 1 ? '' : 's') + ' from the watch' + (labelLine(X) ? ' · ' + esc(labelLine(X)) : '') + '</p>';
      var LB = X.lab || {}; // v335: what this test was – chips for the fixed choices, a box for putter / player / note
      h += '<p class="shead">This test</p><div class="setcard tvlabs">' + LABELS.map(function (d) {
        if (d.free) return '<label class="tvlrow"><span>' + d.name + '</span><input class="tvin" data-k="' + d.k + '" value="' + esc(LB[d.k] || '') + '" placeholder="' + ({ putter: 'Spider X', who: 'Scott', note: 'Practice green, firm' })[d.k] + '" maxlength="40"></label>';
        return '<div class="tvlrow"><span>' + d.name + '</span><div class="tvchips">' + d.opts.map(function (o) { var on = LB[d.k] === o;
          return '<button class="' + (on ? 'on' : '') + '" data-act="tvlab" data-v="' + d.k + '|' + esc(o) + '" aria-pressed="' + on + '">' + esc(o) + '</button>'; }).join('') + '</div></div>'; }).join('') + '</div>';
      // v334: the raw data (if the watch sent it) – tap a stroke to see its trace; video marks lined up at takeaway once compared
      var RAW = rawOf(X, env.live ? env.live() : []), nRaw = RAW.filter(Boolean).length, VP = {};
      (function () { var Kx = stretch(X, W); if (Kx.k) pairsOf(X, W).forEach(function (q) { VP[q.wi] = vidOf(q.m, Kx.k); }); })(); // v338: the saved pairs
      h += '<div class="setcard"><table class="tvtab"><thead><tr><th>#</th><th>Time</th><th>Back</th><th>Fwd</th><th>Ratio</th><th>Strike</th>' + (nRaw ? '<th></th>' : '') + '</tr></thead><tbody>' +
        W.map(function (w, i) { var r = RAW[i], open = s.open === i;
          var row = '<tr' + (r && r.jt ? ' class="tvrowx" data-act="tvst" data-v="' + i + '"' : '') + '><td>' + (i + 1) + '</td><td>' + w.t.toFixed(1) + ' s</td><td>' + w.b.toFixed(2) + '</td><td>' + w.f.toFixed(2) + '</td><td>' + w.r.toFixed(2) + '</td><td>' + (w.src === 'impact' ? '✓' : (r && recheck(r) && recheck(r).found ? '<span class="tvnew" title="Found with today’s rule">✓ new</span>' : '–')) + '</td>' + (nRaw ? '<td class="tvchev">' + (r && r.jt ? (open ? '▾' : '›') : '') + '</td>' : '') + '</tr>';
          if (open && r && r.jt) { var J = joltInfo(r), v = VP[i], fr = function (sec) { return Math.round(sec * (s.fps || 240)); };
            row += '<tr class="tvdet"><td colspan="7">' + strokeSVG(r, v) +
              '<p class="tvnums">Takeaway 0 ms · top ' + Math.round(J.top * 1000) + ' ms · impact ' + Math.round(J.hit * 1000) + ' ms <span class="muted">(' + (r.src === 'impact' ? 'the jolt' : 'no jolt big enough – the fastest point') + ')</span></p>' +
              (function () { var RC = recheck(r); return '<p class="tvnums">Biggest jolt after the top: <b>' + J.pkG.toFixed(2) + ' g at ' + Math.round(J.pk * 1000) + ' ms</b> · needs ' + (RC ? RC.thr : J.thr).toFixed(2) + ' g' +
                (RC && RC.old ? ' <span class="muted">(recorded with the old rule: ' + J.thr.toFixed(2) + ' g' + (r.src !== 'impact' && RC.found ? ' – today’s rule finds this spike' : '') + ')</span>' : '') + '</p>'; })() +
              (function () { var Pk = peaks(r); return Pk && Pk.ratio ? '<p class="tvnums">Peak speed: forward ' + Pk.ratio.toFixed(1) + '× the backstroke' + (Pk.vsJolt != null ? ' · fastest point ' + Math.abs(Math.round(Pk.vsJolt)) + ' ms ' + (Pk.vsJolt >= 0 ? 'after' : 'before') + ' the jolt' : '') + '</p>' : ''; })() +
              '<p class="tvnums muted">At ' + (s.fps || 240) + ' fps: takeaway → top ' + fr(J.top) + ' frames, top → impact ' + fr(J.hit - J.top) + ', takeaway → jolt ' + fr(J.pk) + '.</p>' +
              (v ? '<p class="tvnums">Video: back ' + Math.round(v.back * 1000) + ' ms, forward ' + Math.round(v.fwd * 1000) + ' ms · <b>video impact vs jolt ' + ((J.pk - (v.back + v.fwd)) >= 0 ? '+' : '') + Math.round((J.pk - (v.back + v.fwd)) * 1000) + ' ms</b></p>' : '') +
              '</td></tr>'; }
          return row; }).join('') +
        '</tbody></table>' + (nRaw ? '<p class="muted tvnote">Tap a stroke for its raw trace – turn speed and the accelerometer jolt, with the impact spike marked.</p>' : (X.sess ? '<p class="muted tvnote">No raw data from the watch for this session – the phone wasn’t nearby while it was recorded.</p>' : '')) +
        '<button class="glass tvbtn" data-act="tvcsv" id="tvcsv">Share as a spreadsheet (CSV)</button>' + (nRaw ? '<button class="glass tvbtn" data-act="tvraw" id="tvraw">Share raw data (CSV)</button>' : '') + '</div>';
      // compare with video – v338 (Scott): one putt at a time. Pick the watch stroke, mark takeaway / top / impact, it's saved with the
      // session. Video speed: measured from the gaps between paired putts (the iPhone often hands over the slowed copy of a slow-motion clip).
      h += '<p class="shead">Compare with video</p><div class="setcard tvvid">';
      h += '<label class="glass tvbtn" for="tvfile">' + (s.url ? 'Change video' : 'Open a slow-motion video') + '</label><input type="file" id="tvfile" accept="video/*" hidden>';
      var VPr = pairsOf(X, W), K = stretch(X, W), nP = VPr.length;
      if (s.url) {
        if (s.pick == null || s.pick >= W.length) s.pick = nextFree(X, W, 0);
        var pk = s.pick, wk = W[pk];
        h += '<video id="tvv" src="' + esc(s.url) + '" playsinline muted preload="auto"></video>' +
          '<div class="tvrow"><span>Frame rate</span>' + [240, 120, 60, 30].map(function (f) { return '<button class="' + (s.fps === f ? 'on' : '') + '" data-act="tvfps" data-v="' + f + '">' + f + '</button>'; }).join('') + '</div>' +
          '<div class="tvrow"><span>Video speed</span>' + [['auto', 'Auto'], [1, '1×'], [4, '4×'], [8, '8×']].map(function (o) { var on = String(X.vspeed || 'auto') === String(o[0]); return '<button class="' + (on ? 'on' : '') + '" data-act="tvspeed" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>' +
          '<p class="muted tvnote">' + (K.k ? 'Video speed: ' + K.k.toFixed(2) + '× ' + (K.how === 'measured' ? 'slow – measured from the gaps between ' + K.n + ' paired putts.' : K.how === 'guess' ? 'slow – a first guess from one putt; pair a second putt to measure it.' : '(set by you).') : 'Pair two putts and the app measures the video speed from the gaps between them.') + '</p>' +
          '<p class="tvlbl">Watch stroke</p><div class="tvchips tvpick">' + W.map(function (w, i) { var done = !!(X.vp && X.vp[i]);
            return '<button class="' + (i === pk ? 'on' : '') + (done ? ' done' : '') + '" data-act="tvpick" data-v="' + i + '">' + (i + 1) + (done ? ' ✓' : '') + '</button>'; }).join('') + '</div>' +
          '<div class="tvstep"><button data-act="tvstep" data-v="-10">◀◀</button><button data-act="tvstep" data-v="-1">◀</button><b id="tvtime">0.000 s</b><button data-act="tvstep" data-v="1">▶</button><button data-act="tvstep" data-v="10">▶▶</button></div>';
        var nxt = s.cur ? (s.cur.top == null ? 'top' : 'hit') : 'start', have = X.vp && X.vp[pk];
        h += '<div class="tvmark"><button class="primary" data-act="tvmark" data-v="' + nxt + '" id="tvmarkbtn">Mark ' + ({ start: 'takeaway', top: 'top', hit: 'impact' })[nxt] + ' · stroke ' + (pk + 1) + '</button>' +
          (s.cur ? '<button class="tvundo" data-act="tvundo">Undo</button>' : (have ? '<button class="tvundo" data-act="tvredo">Redo ' + (pk + 1) + '</button>' : '')) + '</div>' +
          '<p class="muted tvnote">Stroke ' + (pk + 1) + (wk ? ' (watch: ' + wk.t.toFixed(1) + ' s into the session, back ' + wk.b.toFixed(2) + ', fwd ' + wk.f.toFixed(2) + ')' : '') + ': ' +
          ({ start: 'step to the first frame where the putter moves away from the ball.', top: 'step to the top – the last frame before it starts forward.', hit: 'step to the first frame where the putter touches the ball.' })[nxt] + (have && !s.cur ? ' Already saved – marking again replaces it.' : '') + '</p>';
      }
      if (nP) {
        var P = VPr.map(function (q) { return { w: W[q.wi], wi: q.wi, v: vidOf(q.m, K.k), out: q.out }; }), Sm = K.k ? summary(P.filter(function (p) { return !p.out; })) : null;
        h += '<p class="tvsub">' + nP + ' of ' + W.length + ' stroke' + (W.length === 1 ? '' : 's') + ' paired with the video' + (s.url ? '' : ' – open the video to add more') + '</p>';
        h += '<table class="tvtab"><thead><tr><th>#</th><th>Back</th><th>Fwd</th><th>Ratio</th><th></th></tr></thead><tbody>' + P.map(function (p) {
          var ok = function (d, lim) { return Math.abs(d) <= lim; }, cell = function (dd, good, ms) { return '<td class="' + (good ? 'ok' : 'bad') + '">' + (dd == null ? '–' : ms ? (dd >= 0 ? '+' : '') + Math.round(dd * 1000) + ' ms' : (dd >= 0 ? '+' : '') + dd.toFixed(2)) + '</td>'; };
          var db = K.k ? p.w.b - p.v.back : null, df = K.k ? p.w.f - p.v.fwd : null, dr = p.w.r - p.v.ratio, ob = db != null && ok(db * 1000, PASS.MS), of = df != null && ok(df * 1000, PASS.MS), or = ok(dr, PASS.RATIO);
          return '<tr><td>' + (p.wi + 1) + (p.out ? ' <span class="tvout" title="Its video speed differs from the others – it may be in the slow-motion ramp at the start or end of the clip">⚠</span>' : '') + '</td>' + cell(db, ob, true) + cell(df, of, true) + cell(dr, or, false) + '<td>' + (K.k ? (ob && of && or ? '✓' : '✗') : '') + '</td></tr>'; }).join('') + '</tbody></table>' +
          '<p class="muted tvnote">Watch minus video. The ratio needs no video speed, so it counts from the first putt. ' + (VPr.some(function (q) { return q.out; }) ? '⚠ = this putt’s video speed differs from the others – likely in the slow-motion ramp at the start or end of the clip; it’s left out of the pass count.' : '') + '</p>';
        if (Sm) { var Dj = P.filter(function (p) { return !p.out; }).map(function (p) { var J = joltInfo(RAW[p.wi]); return J ? (J.pk - (p.v.back + p.v.fwd)) * 1000 : null; }).filter(function (x) { return x != null; }), vr = { n: Sm.n, ok: Sm.ok, biasB: Math.round(Sm.biasB), biasF: Math.round(Sm.biasF), dn: Dj.length, dj: Dj.length ? Math.round(Dj.reduce(function (t, x) { return t + x; }, 0) / Dj.length) : null };
          if (JSON.stringify(vr) !== JSON.stringify(X.vres || null) && env.save) { X.vres = vr; env.save(X); } // v335: kept with the session for the results by label
          h += '<p class="tvres ' + (Sm.pass ? 'good' : 'bad') + '">' + (Sm.pass ? 'Pass' : 'Not yet') + ': ' + Sm.ok + ' of ' + Sm.n + ' within ±' + PASS.MS + ' ms and ±' + PASS.RATIO + '.</p>' +
            '<p class="muted tvnote">Watch vs video on average: back ' + (Sm.biasB >= 0 ? '+' : '') + Math.round(Sm.biasB) + ' ms, forward ' + (Sm.biasF >= 0 ? '+' : '') + Math.round(Sm.biasF) + ' ms, ratio ' + (Sm.biasR >= 0 ? '+' : '') + Sm.biasR.toFixed(2) + ' · strike found on ' + Sm.strikes + ' of ' + Sm.n + '.</p>' +
            (Dj.length ? '<p class="tvres2">Video impact vs the jolt spike: ' + (vr.dj >= 0 ? '+' : '') + vr.dj + ' ms on average, worst ' + Math.round(Math.max.apply(null, Dj.map(Math.abs))) + ' ms (' + Dj.length + ' putt' + (Dj.length === 1 ? '' : 's') + '). Tap a stroke above to see each one.</p>' : '');
        } else h += '<p class="muted tvnote">Pair a second putt to measure the video speed – then back, forward and the pass check fill in.</p>';
        h += '<button class="tvundo tvclr" data-act="tvvclear">' + (s.vclr ? 'Tap again to clear the video marks' : 'Clear video marks') + '</button>';
      } else if (s.url) h += '<p class="muted tvnote">Pick a watch stroke, then mark takeaway → top → impact on the video. Each putt is saved as you go.</p>';
      h += '<button class="tvdel' + (s.del === X.id ? ' sure' : '') + '" data-act="tvdel" id="tvdel">' + (s.del === X.id ? 'Tap again to delete this session' : 'Delete this session') + '</button>';
      return h + '</div></div>';
    }
    // v335: every validation session, newest first, and the results grouped by one label
    function listHTML() {
      var s = S(), L = env.log().slice().reverse(), g = s.by || 'wrist', d0 = LABELS.filter(function (d) { return d.k === g; })[0];
      var h = '<div class="setpage tvpage" id="tvlist"><div class="settop topbar"><button class="setback" data-act="tvback" id="tvback">‹ Settings</button></div><h1 class="settitle">Validation sessions</h1>';
      if (!L.length) return h + '<p class="muted tvnote">None yet. On the watch: Strokewise › Practice › Tempo trainer › Validate · no buzzes.</p></div>';
      h += '<p class="shead">Results by</p><div class="setcard"><div class="tvchips tvby">' + LABELS.filter(function (d) { return d.k !== 'note'; }).map(function (d) { return '<button class="' + (g === d.k ? 'on' : '') + '" data-act="tvby" data-v="' + d.k + '">' + d.name + '</button>'; }).join('') + '</div>' +
        '<table class="tvtab tvsum"><thead><tr><th>' + d0.name + '</th><th>Strokes</th><th>Jolt</th><th>Video pass</th><th>Video vs jolt</th></tr></thead><tbody>' +
        byLabel(L, g).map(function (x) { return '<tr><td>' + esc(x.name) + ' <small>(' + x.sess + ')</small></td><td>' + x.n + '</td><td>' + (x.n ? Math.round(100 * x.jolt / x.n) + '%' : '–') + '</td><td>' + (x.vn ? x.vok + '/' + x.vn : '–') + '</td><td>' + (x.djAvg != null ? (x.djAvg >= 0 ? '+' : '') + Math.round(x.djAvg) + ' ms' : '–') + '</td></tr>'; }).join('') +
        '</tbody></table><p class="muted tvnote">Sessions in brackets. Jolt = strokes where impact came from the accelerometer spike. Video pass = within ±' + PASS.MS + ' ms and ±' + PASS.RATIO + ', from sessions compared with a video.</p></div>';
      h += '<p class="shead">Sessions</p><div class="setcard tvsl">' + L.map(function (X, i) { var S2 = stats(X);
        return '<button class="tvsess" data-act="tvopen" data-v="' + esc(X.id) + '" id="tvl' + i + '"><span><b>' + esc(X.day || '') + (labelLine(X) ? ' · ' + esc(labelLine(X)) : '') + '</b><small>' + S2.n + ' stroke' + (S2.n === 1 ? '' : 's') + ' · jolt on ' + S2.jolt +
          (S2.v ? ' · video ' + S2.v.ok + '/' + S2.v.n + ' pass' : '') + '</small></span><i>›</i></button>'; }).join('') + '</div>' +
        '<button class="tvdel' + (s.clear ? ' sure' : '') + '" data-act="tvclear" id="tvclear">' + (s.clear ? 'Tap again to delete all ' + L.length + ' sessions' : 'Clear all validation data') + '</button>';
      return h + '</div>';
    }
    function mount() {
      Array.prototype.forEach.call(document.querySelectorAll('.tvin'), function (el) { el.onchange = function () { var X = sess(); if (!X || !env.save) return; X.lab = X.lab || {}; var v = String(el.value || '').trim().slice(0, 40); if (v) X.lab[el.getAttribute('data-k')] = v; else delete X.lab[el.getAttribute('data-k')]; env.save(X); setTimeout(function () { env.render(); }, 0); }; }); // after the blur, not during it
      var s = S(), f = document.getElementById('tvfile'), v = document.getElementById('tvv'), t = document.getElementById('tvtime');
      if (f) f.onchange = function () { var file = f.files && f.files[0]; if (!file) return; if (s.url) try { URL.revokeObjectURL(s.url); } catch (e) {} s.url = URL.createObjectURL(file); s.cur = null; s.at = 0; env.render(); };
      if (v) { v.addEventListener('loadedmetadata', function () { if (s.at) v.currentTime = s.at; });
        v.addEventListener('seeked', function () { s.at = v.currentTime; if (t) t.textContent = v.currentTime.toFixed(3) + ' s'; }); }
    }
    function act(a, val) {
      var s = S(), v = document.getElementById('tvv');
      if (a === 'tvopen') { s.id = val; s.cur = null; s.pick = null; s.vclr = false; s.open = null; s.del = null; view.screen = 'tempoval'; env.render(); window.scrollTo(0, 0); return true; }
      if (a === 'tvback') { s.del = null; s.clear = false; view.screen = view.screen === 'tempoval' ? 'tempovals' : 'archive'; env.render(); return true; } // v335: a session → the list → Settings
      if (a === 'tvfps') { s.fps = +val; env.render(); return true; }
      if (a === 'tvspeed') { var Xs = sess(); if (Xs && env.save) { Xs.vspeed = val === 'auto' ? 'auto' : +val; env.save(Xs); } env.render(); return true; } // v338
      if (a === 'tvpick') { s.pick = +val; s.cur = null; env.render(); return true; }
      if (a === 'tvredo') { var Xr = sess(); if (Xr && Xr.vp) { delete Xr.vp[s.pick]; env.save(Xr); } s.cur = null; env.render(); return true; }
      if (a === 'tvvclear') { if (!s.vclr) { s.vclr = true; env.render(); return true; } s.vclr = false; var Xc = sess(); if (Xc) { delete Xc.vp; delete Xc.vres; env.save(Xc); } s.cur = null; s.pick = 0; env.render(); return true; }
      if (a === 'tvstep') { if (v) { v.pause(); v.currentTime = Math.max(0, Math.min(v.duration || 1e9, v.currentTime + (+val) / s.fps)); } return true; }
      if (a === 'tvmark') { if (!v) return true; var now = v.currentTime;
        if (val === 'start') s.cur = { start: now };
        else if (val === 'top' && s.cur && now > s.cur.start) s.cur.top = now;
        else if (val === 'hit' && s.cur && s.cur.top != null && now > s.cur.top) { s.cur.hit = now; var Xm = sess(); if (Xm) { Xm.vp = Xm.vp || {}; Xm.vp[s.pick] = { start: s.cur.start, top: s.cur.top, hit: s.cur.hit }; env.save(Xm);
          env.toast('Stroke ' + (s.pick + 1) + ' saved'); s.pick = nextFree(Xm, Xm.strokes || [], s.pick + 1); } s.cur = null; } // v338: saved to the session, on to the next stroke
        else { env.toast('Step forward first – each mark comes after the one before'); return true; }
        env.render(); return true; }
      if (a === 'tvlist') { s.clear = false; s.del = null; view.screen = 'tempovals'; env.render(); window.scrollTo(0, 0); return true; } // v335
      if (a === 'tvby') { s.by = val; env.render(); return true; }
      if (a === 'tvlab') { var X3 = sess(); if (!X3 || !env.save) return true; var kv = String(val).split('|'); X3.lab = X3.lab || {}; if (X3.lab[kv[0]] === kv[1]) delete X3.lab[kv[0]]; else X3.lab[kv[0]] = kv[1]; env.save(X3); env.render(); return true; }
      if (a === 'tvdel') { var X4 = sess(); if (!X4) return true; if (s.del !== X4.id) { s.del = X4.id; env.render(); return true; } s.del = null; env.del(X4.id); view.screen = 'tempovals'; env.render(); env.toast('Session deleted'); return true; }
      if (a === 'tvclear') { if (!s.clear) { s.clear = true; env.render(); return true; } s.clear = false; env.clear(); env.render(); env.toast('Validation data cleared'); return true; }
      if (a === 'tvst') { s.open = s.open === +val ? null : +val; env.render(); return true; } // v334
      if (a === 'tvraw') { var X2 = sess(); if (!X2) return true; shareCsv(rawCsv(X2, rawOf(X2, env.live ? env.live() : [])), 'Strokewise-tempo-raw-' + (X2.day || 'session') + '.csv'); return true; }
      if (a === 'tvundo') { s.cur = null; env.render(); return true; }
      if (a === 'tvcsv') { var X = sess(); if (!X) return true; shareCsv(csv(X), 'Strokewise-tempo-' + (X.day || 'session') + '.csv'); return true; }
      return false;
    }
    function shareCsv(text, name) {
      try { var file = new File([text], name, { type: 'text/csv' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: name }).catch(function () {}); return; } } catch (e) {}
      var u = URL.createObjectURL(new Blob([text], { type: 'text/csv' })), el = document.createElement('a'); el.href = u; el.download = name; document.body.appendChild(el); el.click(); el.remove();
    }
    return { html: html, listHTML: listHTML, mount: mount, act: act };
  }

  var api = { PASS: PASS, match: match, summary: summary, csv: csv, ui: ui, rawOf: rawOf, joltInfo: joltInfo, rawCsv: rawCsv, strokeSVG: strokeSVG, stretch: stretch, pairsOf: pairsOf, vidOf: vidOf, peaks: peaks, RULE: RULE, recheck: recheck, LABELS: LABELS, labelLine: labelLine, byLabel: byLabel };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TEMPOVAL = api;
})(this);

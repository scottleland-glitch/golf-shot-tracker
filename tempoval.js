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

  // ---------- v339 (Scott): the putt signature – what makes a putt look like a putt, checked one by one ----------
  // A putt: still before and after, one plane, a back hump then a forward hump (smooth, one peak each), the forward peak in a putting range,
  // and an impact spike late in the forward hump's rise that dies away fast. Structure is strict; tempo is not (bad tempo must still pass).
  var SIG = { PLANE: 0.85, FIT: 0.9, PEAK_MIN: 0.8, PEAK_MAX: 5, PLACE_FROM: 0.5, DECEL_MS: 20, RING_MS: 30, RING_FRAC: 0.4, SIZE_MIN: 1, SIZE_MAX: 45 };
  var TRUTH = ['Putt', 'Bad-tempo putt', 'Practice stroke', 'Bump or tap', 'Other'];
  function expectOf(t) { return t === 'Putt' || t === 'Bad-tempo putt' ? 'Putt' : t === 'Practice stroke' ? 'Practice stroke' : 'Not a putt'; }
  // v347 (Scott): Validate lists only what had a jolt – a movement with no strike (and anything older builds sent without one) is left out
  function hadJolt(x) { if (x.why === 'no strike') return false; var jt = x.jt; if (!jt || !Array.isArray(jt.j) || jt.pk == null) return true; return (jt.j[jt.pk] || 0) >= 25; }
  function rejectsOf(sess, live) { return (live || []).filter(function (x) { return x && x.sess && x.sess === sess.sess && x.kind === 'reject' && x.at != null && hadJolt(x); }).sort(function (a, b) { return a.at - b.at; }); }
  function halfSineFit(L) { // Pearson correlation of a hump with a half-sine of the same length (1 = a perfect smooth hump)
    var n = L.length; if (n < 6) return null; var sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
    for (var i = 0; i < n; i++) { var x = L[i], y = Math.sin(Math.PI * (i + 0.5) / n); sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; }
    var d = Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy)); return d ? (n * sxy - sx * sy) / d : null;
  }
  function peaksIn(L) { // separate humps over 35% of the top – a dip of 15% of the top between them; sensor noise on a smooth hump doesn't count
    var mx = 0, c = 0, hi = -Infinity, lo = Infinity, rising = true; L.forEach(function (v) { mx = Math.max(mx, v); }); var d = 0.15 * mx;
    L.forEach(function (v) { if (rising) { if (v > hi) hi = v; else if (v < hi - d) { if (hi > 0.35 * mx) c++; rising = false; lo = v; } } else { if (v < lo) lo = v; else if (v > lo + d) { rising = true; hi = v; } } });
    if (rising && hi > 0.35 * mx) c++; return c; }
  /** Every check, its value, and the verdict: Putt / Practice stroke / Not a putt. why = the watch's reason when it threw the movement out. */
  function signature(r, why) {
    var hf = r.hf, jt = r.jt, C = [], add = function (k, name, ok, val) { C.push({ k: k, name: name, ok: ok, val: val || '' }); };
    var still = !why || !/still/.test(why); add('still', 'Still before and after', still, why && /still/.test(why) ? why : '');
    var pl = r.pl != null ? r.pl : null; add('plane', 'One plane (turning around one axis)', pl == null ? null : pl >= SIG.PLANE, pl == null ? 'not measured' : Math.round(pl * 100) + '%');
    var ok2 = false, fitB = null, fitF = null, pkB = 0, pkF = 0, iTop = -1, iPkF = -1, iEnd = -1, back = [], fwd = [], dt = hf ? 1 / hf.hz : 0;
    if (hf && Array.isArray(hf.s) && hf.s.length > 10) {
      var S2 = hf.s, i0 = hf.i[0], iB = i0; for (var k = i0; k < S2.length && k <= (why ? S2.length - 1 : hf.i[1]); k++) if (S2[k] > S2[iB]) iB = k;
      for (k = iB; k < S2.length; k++) if (S2[k] < 0) { iTop = k; break; }
      if (iTop > 0 && S2[iB] > 0) { var e = iTop; while (e < S2.length && S2[e] < 0) e++; iEnd = e;
        back = S2.slice(i0, iTop).map(function (v) { return Math.max(0, v); }); fwd = S2.slice(iTop, e).map(function (v) { return Math.max(0, -v); });
        if (back.length > 5 && fwd.length > 5) { ok2 = true; fitB = halfSineFit(back); fitF = halfSineFit(fwd);
          back.forEach(function (v) { pkB = Math.max(pkB, v); }); fwd.forEach(function (v, j) { if (v > pkF) { pkF = v; iPkF = iTop + j; } }); } } }
    add('humps', 'Back, then through', ok2, ok2 ? '' : 'one direction only');
    var smooth = ok2 && fitB != null && fitF != null && fitB >= SIG.FIT && fitF >= SIG.FIT && peaksIn(back) <= 1 && peaksIn(fwd) <= 1;
    add('smooth', 'Smooth humps, one peak each', ok2 ? smooth : false, ok2 && fitB != null ? 'fit ' + fitB.toFixed(2) + ' / ' + (fitF || 0).toFixed(2) : '');
    var pr = pkB ? pkF / pkB : null; add('peaks', 'Forward peak in a putting range', pr == null ? false : pr >= SIG.PEAK_MIN && pr <= SIG.PEAK_MAX, pr == null ? '' : pr.toFixed(1) + '× the backstroke');
    var deg = 0; back.forEach(function (v) { deg += v / 100 * dt; }); deg = deg * 180 / Math.PI;
    add('size', 'Stroke size', ok2 ? deg >= SIG.SIZE_MIN && deg <= SIG.SIZE_MAX : false, ok2 ? Math.round(deg * 10) / 10 + '° of wrist turn' : '');
    var RC = recheck(r), spike = !!(RC && RC.found); add('spike', 'Impact spike', spike, jt ? ((jt.j[jt.pk] || 0) / 1000).toFixed(2) + ' g (needs ' + (RC ? RC.thr : jt.thr / 1000).toFixed(2) + ')' : 'no data');
    // v339 (Scott): the spike anywhere from halfway up the forward hump's rise to the end of the forward hump – a decelerating putt hits on the
    // falling side, and is still a putt (flagged for coaching, not filtered out)
    var place = null, sharp = null, note = '';
    if (spike && ok2 && iPkF > iTop && jt) { var tS = (jt.pk - jt.i[0]) / jt.hz, tT = (iTop - hf.i[0]) / hf.hz, tP = (iPkF - hf.i[0]) / hf.hz, tE = (iEnd - hf.i[0]) / hf.hz, f = (tS - tT) / (tP - tT || 1);
      place = f >= SIG.PLACE_FROM && tS <= tE + 0.01; add('place', 'Spike in the forward stroke (from halfway up its rise to its end)', place, tS <= tP ? Math.round(f * 100) + '% of the rise' : Math.round((tS - tP) * 1000) + ' ms after the fastest point');
      if (place && tS - tP > SIG.DECEL_MS / 1000) note = 'Decelerating into the ball: impact came ' + Math.round((tS - tP) * 1000) + ' ms after the fastest point of the forward stroke.';
      var n = Math.round(SIG.RING_MS / 1000 * jt.hz), lo = Infinity; for (var q = jt.pk + 1; q <= Math.min(jt.j.length - 1, jt.pk + n); q++) lo = Math.min(lo, jt.j[q]);
      sharp = lo < SIG.RING_FRAC * jt.j[jt.pk]; add('sharp', 'Spike dies away within ' + SIG.RING_MS + ' ms', sharp, ''); }
    else { add('place', 'Spike in the forward stroke (from halfway up its rise to its end)', spike ? false : null, spike ? 'no forward stroke to place it in' : ''); }
    var structure = still && pl !== false && (pl == null || pl >= SIG.PLANE) && ok2 && deg >= SIG.SIZE_MIN && deg <= SIG.SIZE_MAX;
    var verdict = structure && spike && place && sharp !== false ? 'Putt' : structure && !spike && smooth && pr >= SIG.PEAK_MIN && pr <= SIG.PEAK_MAX ? 'Practice stroke' : 'Not a putt';
    return { checks: C, verdict: verdict, note: verdict === 'Putt' ? note : '', cls: verdict === 'Putt' ? 'vp' : verdict === 'Practice stroke' ? 'vr' : 'vn' };
  }
  /** The filter test across sessions: what each thing really was (your label) against what the filter called it. */
  function filterTest(list, live) {
    var M = {}, right = 0, n = 0; TRUTH.forEach(function (t) { M[t] = { 'Putt': 0, 'Practice stroke': 0, 'Not a putt': 0, n: 0 }; });
    list.forEach(function (X) { var T = X.truth || {}, RAW = rawOf(X, live), REJ = rejectsOf(X, live);
      Object.keys(T).forEach(function (key) { var r = key[0] === 's' ? RAW[+key.slice(1)] : REJ.filter(function (x) { return 'r' + x.rn === key; })[0]; if (!r || !r.hf || !M[T[key]]) return;
        var v = signature(r, key[0] === 'r' ? r.why : null).verdict; M[T[key]][v]++; M[T[key]].n++; n++; if (expectOf(T[key]) === v) right++; }); });
    return { M: M, right: right, n: n };
  }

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
      // v339 (Scott): every stroke and every thrown-out movement, each with the putt signature checks and "what was it?" – a stress test of the filters
      var RAW = rawOf(X, env.live ? env.live() : []), nRaw = RAW.filter(Boolean).length, REJ = rejectsOf(X, env.live ? env.live() : []), TR = X.truth || {};
      var a0 = (RAW.filter(function (r) { return r && r.at != null; })[0] || {}).at, t0 = a0 != null ? a0 - ((W[RAW.indexOf(RAW.filter(function (r) { return r && r.at != null; })[0])] || {}).t || 0) : null;
      var detail = function (r, key, isRej) { var G = signature(r, isRej ? r.why : null), J = joltInfo(r), fr = function (sec) { return Math.round(sec * 240); };
        return '<tr class="tvdet"><td colspan="7">' + (r.jt ? strokeSVG(r, null) : '') +
          '<p class="tvverd ' + G.cls + '">Filter: <b>' + G.verdict + '</b>' + (isRej ? ' <span class="muted">· thrown out by the watch: ' + esc(r.why) + '</span>' : '') + '</p>' +
          (G.note ? '<p class="tvnums tvdecel">' + esc(G.note) + '</p>' : '') + '<ul class="tvchk">' + G.checks.map(function (c) { return '<li class="' + (c.ok == null ? 'na' : c.ok ? 'ok' : 'no') + '"><i>' + (c.ok == null ? '–' : c.ok ? '✓' : '✗') + '</i>' + esc(c.name) + (c.val ? ' <small>' + esc(c.val) + '</small>' : '') + '</li>'; }).join('') + '</ul>' +
          (!isRej && J ? '<p class="tvnums muted">Takeaway 0 ms · top ' + Math.round(J.top * 1000) + ' · impact ' + Math.round(J.hit * 1000) + ' ms (' + (r.src === 'impact' ? 'the jolt' : 'the fastest point') + ') · at 240 fps: ' + fr(J.top) + ' / ' + fr(J.hit - J.top) + ' frames.</p>' : '') +
          '<p class="tvlbl">What was it?</p><div class="tvchips tvtruth">' + TRUTH.map(function (o) { var on = TR[key] === o;
            return '<button class="' + (on ? 'on' : '') + '" data-act="tvtruth" data-v="' + key + '|' + esc(o) + '">' + esc(o) + '</button>'; }).join('') + '</div></td></tr>'; };
      var vcell = function (G, key) { var tr = TR[key], right = tr ? expectOf(tr) === G.verdict : null;
        return '<td class="tvfv ' + G.cls + '">' + ({ 'Putt': 'Putt', 'Practice stroke': 'Practice', 'Not a putt': '✗' })[G.verdict] + (right === false ? ' <b class="tvwrong">≠</b>' : right ? ' <b class="tvright">✓</b>' : '') + '</td>'; };
      h += '<p class="shead">Strokes</p><div class="setcard"><table class="tvtab"><thead><tr><th>#</th><th>Time</th><th>Back</th><th>Fwd</th><th>Ratio</th><th>Filter</th>' + (nRaw ? '<th></th>' : '') + '</tr></thead><tbody>' +
        W.map(function (w, i) { var r = RAW[i], open = s.open === 's' + i, G = r && r.jt ? signature(r, null) : null;
          return '<tr' + (G ? ' class="tvrowx" data-act="tvst" data-v="s' + i + '"' : '') + '><td>' + (i + 1) + '</td><td>' + w.t.toFixed(1) + ' s</td><td>' + w.b.toFixed(2) + '</td><td>' + w.f.toFixed(2) + '</td><td>' + w.r.toFixed(2) + '</td>' +
            (G ? vcell(G, 's' + i) : '<td>' + (w.src === 'impact' ? 'spike' : '–') + '</td>') + (nRaw ? '<td class="tvchev">' + (G ? (open ? '▾' : '›') : '') + '</td>' : '') + '</tr>' + (open && G ? detail(r, 's' + i, false) : ''); }).join('') +
        '</tbody></table>' + (nRaw ? '<p class="muted tvnote">Tap a stroke for its trace, the putt signature checks, and to say what it really was.</p>' : (X.sess ? '<p class="muted tvnote">No raw data from the watch for this session – the phone wasn’t nearby while it was recorded.</p>' : '')) + '</div>';
      if (REJ.length) h += '<p class="shead">Thrown out by the watch (' + REJ.length + ')</p><div class="setcard"><table class="tvtab"><thead><tr><th>#</th><th>Time</th><th colspan="3">Why</th><th>Filter</th><th></th></tr></thead><tbody>' +
        REJ.map(function (r, j) { var key = 'r' + r.rn, open = s.open === key, G = signature(r, r.why);
          return '<tr class="tvrowx" data-act="tvst" data-v="' + key + '"><td>' + (j + 1) + '</td><td>' + (t0 != null ? (r.at - t0).toFixed(1) : r.at.toFixed(1)) + ' s</td><td colspan="3">' + esc(r.why) + '</td>' + vcell(G, key) + '<td class="tvchev">' + (open ? '▾' : '›') + '</td></tr>' + (open ? detail(r, key, true) : ''); }).join('') +
        '</tbody></table><p class="muted tvnote">Movements the watch didn’t count as strokes, and jolts with no stroke around them. Tap one to see it and say what it was.</p></div>';
      h += '<div class="setcard"><button class="glass tvbtn" data-act="tvcsv" id="tvcsv">Share as a spreadsheet (CSV)</button>' + (nRaw ? '<button class="glass tvbtn" data-act="tvraw" id="tvraw">Share raw data (CSV)</button>' : '') + '</div>';
      h += '<button class="tvdel' + (s.del === X.id ? ' sure' : '') + '" data-act="tvdel" id="tvdel">' + (s.del === X.id ? 'Tap again to delete this session' : 'Delete this session') + '</button>';
      return h + '</div></div>';
    }
    // v335: every validation session, newest first, and the results grouped by one label
    function listHTML() {
      var s = S(), L = env.log().slice().reverse(), g = s.by || 'wrist', d0 = LABELS.filter(function (d) { return d.k === g; })[0];
      var h = '<div class="setpage tvpage" id="tvlist"><div class="settop topbar"><button class="setback" data-act="tvback" id="tvback">‹ Settings</button></div><h1 class="settitle">Validation sessions</h1>';
      if (!L.length) return h + '<p class="muted tvnote">None yet. On the watch: Strokewise › Practice › Tempo trainer › Validate · no buzzes.</p></div>';
      var FT = filterTest(L, env.live ? env.live() : []); // v339: the stress test across every session
      h += '<p class="shead">Filter test</p><div class="setcard">' + (FT.n ? '<p class="tvres ' + (FT.right === FT.n ? 'good' : 'bad') + '">' + FT.right + ' of ' + FT.n + ' called right</p>' +
        '<table class="tvtab tvft"><thead><tr><th>It was</th><th>Putt</th><th>Practice</th><th>Not a putt</th></tr></thead><tbody>' + TRUTH.filter(function (t) { return FT.M[t].n; }).map(function (t) { var e = expectOf(t);
          return '<tr><td>' + esc(t) + ' <small>(' + FT.M[t].n + ')</small></td>' + ['Putt', 'Practice stroke', 'Not a putt'].map(function (v) { var c = FT.M[t][v]; return '<td class="' + (c ? (v === e ? 'ok' : 'bad') : '') + '">' + (c || '·') + '</td>'; }).join('') + '</tr>'; }).join('') +
        '</tbody></table><p class="muted tvnote">Green = the filter got it right, red = wrong. Say what each stroke and thrown-out movement really was on its session’s page.</p>'
        : '<p class="muted tvnote">Open a session, tap a stroke or a thrown-out movement, and say what it really was – putt, bad-tempo putt, practice stroke, bump or tap. This table then shows where the filter gets it right and wrong.</p>') + '</div>';
      h += '<p class="shead">Results by</p><div class="setcard"><div class="tvchips tvby">' + LABELS.filter(function (d) { return d.k !== 'note'; }).map(function (d) { return '<button class="' + (g === d.k ? 'on' : '') + '" data-act="tvby" data-v="' + d.k + '">' + d.name + '</button>'; }).join('') + '</div>' +
        '<table class="tvtab tvsum"><thead><tr><th>' + d0.name + '</th><th>Strokes</th><th>Impact spike</th></tr></thead><tbody>' +
        byLabel(L, g).map(function (x) { return '<tr><td>' + esc(x.name) + ' <small>(' + x.sess + ')</small></td><td>' + x.n + '</td><td>' + (x.n ? Math.round(100 * x.jolt / x.n) + '%' : '–') + '</td></tr>'; }).join('') +
        '</tbody></table><p class="muted tvnote">Sessions in brackets. Impact spike = strokes where the watch found the strike in the accelerometer.</p></div>';
      h += '<p class="shead">Sessions</p><div class="setcard tvsl">' + L.map(function (X, i) { var S2 = stats(X);
        return '<button class="tvsess" data-act="tvopen" data-v="' + esc(X.id) + '" id="tvl' + i + '"><span><b>' + esc(X.day || '') + (labelLine(X) ? ' · ' + esc(labelLine(X)) : '') + '</b><small>' + S2.n + ' stroke' + (S2.n === 1 ? '' : 's') + ' · jolt on ' + S2.jolt +
          '</small></span><i>›</i></button>'; }).join('') + '</div>' +
        '<button class="tvdel' + (s.clear ? ' sure' : '') + '" data-act="tvclear" id="tvclear">' + (s.clear ? 'Tap again to delete all ' + L.length + ' sessions' : 'Clear all validation data') + '</button>';
      return h + '</div>';
    }
    function mount() {
      Array.prototype.forEach.call(document.querySelectorAll('.tvin'), function (el) { el.onchange = function () { var X = sess(); if (!X || !env.save) return; X.lab = X.lab || {}; var v = String(el.value || '').trim().slice(0, 40); if (v) X.lab[el.getAttribute('data-k')] = v; else delete X.lab[el.getAttribute('data-k')]; env.save(X); setTimeout(function () { env.render(); }, 0); }; }); // after the blur, not during it
      var s = S(), f = document.getElementById('tvfile'), v = document.getElementById('tvv'), t = document.getElementById('tvtime');
      if (f) f.onchange = function () { var file = f.files && f.files[0]; if (!file) return; if (s.url) try { URL.revokeObjectURL(s.url); } catch (e) {} s.url = URL.createObjectURL(file); s.marks = []; s.cur = null; s.at = 0; env.render(); };
      if (v) { v.addEventListener('loadedmetadata', function () { if (s.at) v.currentTime = s.at; });
        v.addEventListener('seeked', function () { s.at = v.currentTime; if (t) t.textContent = v.currentTime.toFixed(3) + ' s'; }); }
    }
    function act(a, val) {
      var s = S(), v = document.getElementById('tvv');
      if (a === 'tvopen') { s.id = val; s.marks = []; s.cur = null; s.open = null; s.del = null; view.screen = 'tempoval'; env.render(); window.scrollTo(0, 0); return true; }
      if (a === 'tvback') { s.del = null; s.clear = false; view.screen = view.screen === 'tempoval' ? 'tempovals' : 'archive'; env.render(); return true; } // v335: a session → the list → Settings
      if (a === 'tvfps') { s.fps = +val; env.render(); return true; }
      if (a === 'tvslow') { s.slow = +val; env.render(); return true; }
      if (a === 'tvstep') { if (v) { v.pause(); v.currentTime = Math.max(0, Math.min(v.duration || 1e9, v.currentTime + (+val) / s.fps)); } return true; }
      if (a === 'tvmark') { if (!v) return true; var now = v.currentTime;
        if (val === 'start') s.cur = { start: now };
        else if (val === 'top' && s.cur && now > s.cur.start) s.cur.top = now;
        else if (val === 'hit' && s.cur && s.cur.top != null && now > s.cur.top) { s.cur.hit = now; s.marks.push(s.cur); s.cur = null; }
        else { env.toast('Step forward first – each mark comes after the one before'); return true; }
        env.render(); return true; }
      if (a === 'tvlist') { s.clear = false; s.del = null; view.screen = 'tempovals'; env.render(); window.scrollTo(0, 0); return true; } // v335
      if (a === 'tvby') { s.by = val; env.render(); return true; }
      if (a === 'tvlab') { var X3 = sess(); if (!X3 || !env.save) return true; var kv = String(val).split('|'); X3.lab = X3.lab || {}; if (X3.lab[kv[0]] === kv[1]) delete X3.lab[kv[0]]; else X3.lab[kv[0]] = kv[1]; env.save(X3); env.render(); return true; }
      if (a === 'tvdel') { var X4 = sess(); if (!X4) return true; if (s.del !== X4.id) { s.del = X4.id; env.render(); return true; } s.del = null; env.del(X4.id); view.screen = 'tempovals'; env.render(); env.toast('Session deleted'); return true; }
      if (a === 'tvclear') { if (!s.clear) { s.clear = true; env.render(); return true; } s.clear = false; env.clear(); env.render(); env.toast('Validation data cleared'); return true; }
      if (a === 'tvst') { s.open = s.open === val ? null : val; env.render(); return true; } // v334 (v339: s3 / r2 keys)
      if (a === 'tvtruth') { var Xt = sess(); if (!Xt || !env.save) return true; var kv2 = String(val).split('|'); Xt.truth = Xt.truth || {}; if (Xt.truth[kv2[0]] === kv2[1]) delete Xt.truth[kv2[0]]; else Xt.truth[kv2[0]] = kv2[1]; env.save(Xt); env.render(); return true; }
      if (a === 'tvraw') { var X2 = sess(); if (!X2) return true; shareCsv(rawCsv(X2, rawOf(X2, env.live ? env.live() : [])), 'Strokewise-tempo-raw-' + (X2.day || 'session') + '.csv'); return true; }
      if (a === 'tvundo') { if (s.cur) s.cur = null; else s.marks.pop(); env.render(); return true; }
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

  var api = { PASS: PASS, match: match, summary: summary, csv: csv, ui: ui, rawOf: rawOf, joltInfo: joltInfo, rawCsv: rawCsv, strokeSVG: strokeSVG, signature: signature, filterTest: filterTest, rejectsOf: rejectsOf, SIG: SIG, TRUTH: TRUTH, expectOf: expectOf, peaks: peaks, RULE: RULE, recheck: recheck, LABELS: LABELS, labelLine: labelLine, byLabel: byLabel };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TEMPOVAL = api;
})(this);

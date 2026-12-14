/* Putting tempo – stroke detection from the Apple Watch's motion (Scott, v326, watch-tempo branch).
 * The reference version of native/watch/StrokewiseWatch/TempoDetect.swift: the same steps and numbers, so the vectors it writes
 * (tests/fixtures/tempo-vectors.json) check the Swift copy too (native/watch/tests/main.swift).
 *
 * Input: rotation-rate samples from the lead wrist – { t: seconds, x, y, z: rad/s } – about 100–200 a second, and (optional)
 * user-acceleration samples { t, x, y, z: g } up to 800 a second for the strike.
 * A stroke = still at address (0.4 s+), a back lobe (the wrist turns one way), the top (it turns the other way), a forward lobe.
 *   back  = start → top            fwd = top → impact (the strike in the accelerometer; else the fastest point of the forward swing)
 *   ratio = back / fwd (tour putting tempo is about 2:1)       size = how far the wrist turned on the way back, in degrees
 * Practice strokes and walking: on the course the putt is the last good stroke before the finish is tapped (pick()). A good stroke
 * starts from stillness, so the arm swing of walking (no stillness) is never one.
 */
(function (root) {
  'use strict';
  var C = {
    ON: 0.10,        // rad/s: moving (the wrist turns faster than this)
    STILL: 0.05,     // rad/s: still
    PRE_STILL: 0.4,  // s of stillness before a stroke (address)
    GAP: 0.25,       // s: a dip shorter than this doesn't end a stroke (the wrist slows to nothing at the top)
    POST_STILL: 0.25, // s of stillness after it (holding the finish) – the first arm swing of walking away has none
    FLOOR: 0.025,    // rad/s: below this the wrist is not turning at all (the stroke's true start)
    SMOOTH: 0.025,   // s: moving-average window
    BACK_MIN: 0.20, BACK_MAX: 1.6, FWD_MIN: 0.12, FWD_MAX: 1.2, // s: plausible putting stroke halves
    FWD_AREA: 0.7,   // the forward lobe turns at least 70 % of the back lobe
    START_FRAC: 0.03, // the start: where the back lobe first reaches 3 % of its peak (and is above the noise floor)
    IMP_MIN_G: 0.04, IMP_X: 6, // the strike: a jolt of 0.04 g+ and 6× the stroke's usual jolt (v336, Scott's 3-footers: 0.08 / 4× missed a clean 0.07 g spike)
    RATIO_MIN: 0.4, RATIO_MAX: 5  // outside this the stroke is thrown out (not a putting stroke). v339: was 0.8 – a fast-back, decelerating putt (0.4 back, 0.8 to impact) is still a putt
  };
  function mag(s) { return Math.sqrt(s.x * s.x + s.y * s.y + s.z * s.z); }
  function smooth(S) {
    var out = [], j0 = 0, sx = 0, sy = 0, sz = 0, w = C.SMOOTH;
    for (var i = 0; i < S.length; i++) {
      sx += S[i].x; sy += S[i].y; sz += S[i].z;
      while (S[i].t - S[j0].t > w) { sx -= S[j0].x; sy -= S[j0].y; sz -= S[j0].z; j0++; }
      var n = i - j0 + 1; out.push({ t: (S[i].t + S[j0].t) / 2, x: sx / n, y: sy / n, z: sz / n }); // centred: no lag
    }
    return out;
  }
  // the main turning axis of a stretch of samples (largest eigenvector of Σ ω ωᵀ, by power iteration)
  function axis(S, a, b) {
    var m = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (var i = a; i <= b; i++) { var v = [S[i].x, S[i].y, S[i].z]; for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) m[r * 3 + c] += v[r] * v[c]; }
    var u = [1, 1, 1];
    for (var k = 0; k < 30; k++) { var nu = [0, 0, 0]; for (var r2 = 0; r2 < 3; r2++) for (var c2 = 0; c2 < 3; c2++) nu[r2] += m[r2 * 3 + c2] * u[c2];
      var l = Math.sqrt(nu[0] * nu[0] + nu[1] * nu[1] + nu[2] * nu[2]); if (!l) return [1, 0, 0]; u = [nu[0] / l, nu[1] / l, nu[2] / l]; }
    return u;
  }
  // moving stretches: [a, b] index pairs, short dips merged
  function segments(S) {
    var seg = [], a = -1, lastOn = -1;
    for (var i = 0; i < S.length; i++) {
      var on = mag(S[i]) > C.ON;
      if (on) { if (a < 0) a = i; lastOn = i; }
      else if (a >= 0 && mag(S[i]) < C.STILL && S[i].t - S[lastOn].t > C.GAP) { seg.push([a, lastOn]); a = -1; }
    }
    if (a >= 0) seg.push([a, lastOn, true]); // still moving at the end of the buffer: not finished yet
    return seg;
  }
  // stillness after the end; null = the samples run out first (not settled yet – look again later)
  function stillAfter(S, b) { for (var i = b + 1; i < S.length; i++) if (mag(S[i]) > C.ON) return S[i].t - S[b].t; return S[S.length - 1].t - S[b].t >= C.POST_STILL ? S[S.length - 1].t - S[b].t : null; }
  function stillBefore(S, a) { var i = a - 1, t0 = S[a].t; while (i >= 0 && mag(S[i]) < C.ON) i--; return t0 - (i >= 0 ? S[i].t : S[0].t); }

  /** All strokes in the samples, oldest first. acc (optional): user acceleration for the strike. onReject (optional, v339 Validate): (start, end, why) for each
   *  finished movement thrown out – so a stress test can see what the filters stop. */
  function detect(gyro, acc, onReject) {
    var R = function (a, b, why) { if (onReject) onReject(r3(S[a].t), r3(S[b].t), why); };
    if (!gyro || gyro.length < 10) return [];
    var S = smooth(gyro), out = [];
    segments(S).forEach(function (g) {
      if (g[2]) return; // unfinished
      var a = g[0], b = g[1];
      while (a > 0 && mag(S[a - 1]) > C.FLOOR) a--; // back to where the wrist really started to turn
      var pre = stillBefore(S, a), post = stillAfter(S, b);
      if (pre < C.PRE_STILL || post == null || post < C.POST_STILL) return R(a, b, pre < C.PRE_STILL ? 'not still before' : 'not still after');
      var u = axis(S, a, b), p = [];
      for (var i = a; i <= b; i++) p.push(S[i].x * u[0] + S[i].y * u[1] + S[i].z * u[2]);
      // back lobe positive – v341: decided by the first clearly moving sample (over ON), not the first few at the noise floor, where a tiny
      // forward press or sensor noise could point the wrong way and turn the whole stroke round ("one direction only" on a real putt)
      var f0 = 0; for (var q0 = 0; q0 < p.length; q0++) if (Math.abs(p[q0]) > C.ON) { f0 = p[q0]; break; }
      if (f0 < 0) for (var q = 0; q < p.length; q++) p[q] = -p[q];
      // the back lobe: up to the first lasting sign change (the top)
      var top = -1, peakB = 0, iPeakB = 0;
      for (var k = 0; k < p.length; k++) { if (p[k] > peakB) { peakB = p[k]; iPeakB = k; }
        if (p[k] < -C.STILL && peakB > C.ON) { top = k; break; } }
      if (top < 1) return R(a, b, 'one direction only');
      var z = top; while (z > 0 && p[z] < 0) z--; // the zero crossing just before
      var tTop = S[a + z].t + (S[a + z + 1].t - S[a + z].t) * (p[z] / (p[z] - p[z + 1] || 1));
      var st = iPeakB; while (st > 0 && p[st - 1] > Math.max(peakB * C.START_FRAC, C.FLOOR)) st--;
      var tStart = S[a + st].t;
      var backArea = 0; for (var j = st; j < z; j++) backArea += p[j] * (S[a + j + 1].t - S[a + j].t);
      // the forward lobe: from the top while it turns forward
      var end = top, peakF = 0, iPeakF = top, fwdArea = 0;
      while (end < p.length - 1 && p[end] < C.STILL) { if (-p[end] > peakF) { peakF = -p[end]; iPeakF = end; } fwdArea += -p[end] * (S[a + end + 1].t - S[a + end].t); end++; }
      var tFinish = S[a + end].t, back = tTop - tStart;
      if (back < C.BACK_MIN || back > C.BACK_MAX || fwdArea < C.FWD_AREA * backArea) return R(a, b, back < C.BACK_MIN ? 'backstroke too short' : back > C.BACK_MAX ? 'backstroke too long' : 'forward smaller than back');
      // the strike: the biggest jolt after the top (before the finish)
      var tImp = null;
      if (acc && acc.length) {
        var J = []; for (var n = 1; n < acc.length; n++) { var x = acc[n]; if (x.t < tTop + 0.05 || x.t > tFinish) continue; var w = acc[n - 1];
          J.push({ t: x.t, j: Math.sqrt((x.x - w.x) * (x.x - w.x) + (x.y - w.y) * (x.y - w.y) + (x.z - w.z) * (x.z - w.z)) }); }
        if (J.length > 4) { var sorted = J.map(function (o) { return o.j; }).sort(function (m1, m2) { return m1 - m2; }), med = sorted[Math.floor(sorted.length / 2)] || 0, best = J[0];
          J.forEach(function (o) { if (o.j > best.j) best = o; });
          if (best.j >= C.IMP_MIN_G && best.j >= C.IMP_X * med) tImp = best.t; }
      }
      var src = tImp != null ? 'impact' : 'peak', tHit = tImp != null ? tImp : S[a + iPeakF].t, fwd = tHit - tTop;
      if (fwd < C.FWD_MIN || fwd > C.FWD_MAX) return R(a, b, fwd < C.FWD_MIN ? 'forward too short' : 'forward too long');
      var ratio = back / fwd;
      if (ratio < C.RATIO_MIN || ratio > C.RATIO_MAX) return R(a, b, 'tempo ratio out of range');
      out.push({ start: r3(tStart), top: r3(tTop), hit: r3(tHit), finish: r3(tFinish), back: r3(back), fwd: r3(fwd), ratio: r2(ratio),
        size: Math.round(backArea * 180 / Math.PI * 10) / 10, src: src, pre: r2(pre) });
    });
    return out;
  }
  /** The putt among the strokes since the ball got to the green: the last one that started before `before` (the finish tap). */
  // the strike is the surest sign of a real putt (a practice stroke or a walking swing has none): the last stroke with one, else the last
  function pick(strokes, before) { var L = (strokes || []).filter(function (s) { return before == null || s.finish <= before; }), I = L.filter(function (s) { return s.src === 'impact'; });
    return I.length ? I[I.length - 1] : L.length ? L[L.length - 1] : null; }
  function r2(v) { return Math.round(v * 100) / 100; } function r3(v) { return Math.round(v * 1000) / 1000; }

  // ---- synthetic wrist motion for tests: a stroke at time t0 with back time b, forward time f, wrist turn `deg`, around axis u ----
  function synth(o) {
    o = o || {}; var hz = o.hz || 200, dur = o.dur || 6, G = [], A = [], u = o.axis || [0.2, 0.9, 0.4], l = Math.sqrt(u[0] * u[0] + u[1] * u[1] + u[2] * u[2]);
    u = [u[0] / l, u[1] / l, u[2] / l];
    var strokes = o.strokes || [{ t0: 2, back: 0.64, fwd: 0.32, deg: 12 }], noise = o.noise == null ? 0.01 : o.noise, seed = o.seed || 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; }
    for (var i = 0; i < dur * hz; i++) {
      var t = i / hz, w = 0;
      strokes.forEach(function (s) {
        var th = s.deg * Math.PI / 180, fol = s.follow == null ? 0.6 : s.follow; // follow-through: 60 % of the backswing
        if (t >= s.t0 && t < s.t0 + s.back) w += th * Math.PI / (2 * s.back) * Math.sin(Math.PI * (t - s.t0) / s.back);            // back: area = th
        var t1 = s.t0 + s.back, tf = s.fwd * 2;                                                                              // forward: slow at the top, fastest at the ball
        if (t >= t1 && t < t1 + tf) { var k = (t - t1) / tf, area = th * (1 + fol); w -= area * Math.PI / (2 * tf) * Math.sin(Math.PI * k); }
      });
      if (o.walk && t > o.walk[0] && t < o.walk[1]) w += 1.2 * Math.sin(2 * Math.PI * 0.9 * t);
      G.push({ t: r3(t), x: w * u[0] + noise * rnd(), y: w * u[1] + noise * rnd(), z: w * u[2] + noise * rnd() });
    }
    if (o.acc !== false) { var ahz = o.ahz || 800;
      for (var n = 0; n < dur * ahz; n++) { var ta = n / ahz, ax = 0.004 * rnd(), ay = 0.004 * rnd(), az = 0.004 * rnd();
        strokes.forEach(function (s) { var ti = s.t0 + s.back + s.fwd; if (s.hit !== false && Math.abs(ta - ti) < 0.0015) { ax += (s.jolt || 0.15); az -= (s.jolt || 0.15) * 0.5; } });
        A.push({ t: r3(ta), x: ax, y: ay, z: az }); } }
    return { gyro: G, acc: A };
  }

  /** The stroke's curve for the charts: the wrist's turn speed along the stroke's own axis (back = plus), 100 a second from 1.0 s
   *  before the strike to 0.5 s after (150 points), in hundredths of a rad/s. Same in TempoDetect.swift (trace). */
  var TR = { HZ: 100, BEFORE: 1.0, AFTER: 0.5 };
  function trace(gyro, s) {
    if (!gyro || gyro.length < 10 || !s) return null;
    var S = smooth(gyro), a = 0, b = S.length - 1;
    while (a < S.length - 1 && S[a].t < s.start) a++;
    while (b > 0 && S[b].t > s.finish) b--;
    if (b <= a) return null;
    var u = axis(S, a, b), proj = function (x) { return x.x * u[0] + x.y * u[1] + x.z * u[2]; }, sum = 0;
    for (var i = a; i <= b && S[i].t <= s.top; i++) sum += proj(S[i]);
    var sg = sum < 0 ? -1 : 1, out = [], j = 0, n = Math.round((TR.BEFORE + TR.AFTER) * TR.HZ);
    for (var k = 0; k < n; k++) {
      var t = s.hit - TR.BEFORE + k / TR.HZ;
      while (j < S.length - 2 && S[j + 1].t < t) j++;
      var v = 0;
      if (t >= S[0].t && t <= S[S.length - 1].t) { var A = S[j], B = S[Math.min(j + 1, S.length - 1)], f = B.t > A.t ? Math.max(0, Math.min(1, (t - A.t) / (B.t - A.t))) : 0; v = proj(A) + (proj(B) - proj(A)) * f; }
      out.push(Math.round(sg * v * 100));
    }
    return out;
  }
  /** v329 high-fidelity stroke: the whole stroke (start − 0.15 s → finish + 0.15 s) at 200 a second, 10 ms smoothing, turn speed along the
   *  stroke's own axis (back = plus) in hundredths of a rad/s, with the sample index of the start, top, strike and finish.
   *  The phone draws the path (adding it up), the speed (its size) and the difference from the prescribed stroke. Same as TempoDetect.hifi. */
  var HF = { HZ: 200, PAD: 0.15, SMOOTH: 0.01 };
  function smoothW(S, w) { var out = [], j0 = 0, sx = 0, sy = 0, sz = 0;
    for (var i = 0; i < S.length; i++) { sx += S[i].x; sy += S[i].y; sz += S[i].z; while (S[i].t - S[j0].t > w) { sx -= S[j0].x; sy -= S[j0].y; sz -= S[j0].z; j0++; }
      var n = i - j0 + 1; out.push({ t: (S[i].t + S[j0].t) / 2, x: sx / n, y: sy / n, z: sz / n }); } return out; }
  function hifi(gyro, s) {
    if (!gyro || gyro.length < 10 || !s) return null;
    var S = smoothW(gyro, HF.SMOOTH), a = 0, b = S.length - 1;
    while (a < S.length - 1 && S[a].t < s.start) a++;
    while (b > 0 && S[b].t > s.finish) b--;
    if (b <= a) return null;
    var u = axis(S, a, b), proj = function (x) { return x.x * u[0] + x.y * u[1] + x.z * u[2]; }, sum = 0;
    for (var i = a; i <= b && S[i].t <= s.top; i++) sum += proj(S[i]);
    var sg = sum < 0 ? -1 : 1, t0 = s.start - HF.PAD, n = Math.round((s.finish - s.start + 2 * HF.PAD) * HF.HZ), out = [], j = 0;
    if (n > 1200) return null; // more than 6 s: not a putting stroke
    for (var k = 0; k < n; k++) {
      var t = t0 + k / HF.HZ;
      while (j < S.length - 2 && S[j + 1].t < t) j++;
      var v = 0;
      if (t >= S[0].t && t <= S[S.length - 1].t) { var A = S[j], B = S[Math.min(j + 1, S.length - 1)], f = B.t > A.t ? Math.max(0, Math.min(1, (t - A.t) / (B.t - A.t))) : 0; v = proj(A) + (proj(B) - proj(A)) * f; }
      out.push(Math.round(sg * v * 100));
    }
    var ix = function (t) { return Math.max(0, Math.min(n - 1, Math.round((t - t0) * HF.HZ))); };
    return { hz: HF.HZ, s: out, i: [ix(s.start), ix(s.top), ix(s.hit), ix(s.finish)] };
  }
  // v334 (Scott, Validate): the accelerometer jolt around one stroke, so the impact spike can be found and timed against video frames.
  // start − 0.15 s → finish + 0.15 s at 400 a second; each slot = the biggest jolt (change in user acceleration between samples) in it, in
  // thousandths of a g. thr = the spike detect() needs (0.08 g and 4× the usual jolt after the top), pk = the biggest jolt after the top.
  // i = start, top, strike, finish (as slots). Same as jolt() in TempoDetect.swift.
  var JT = { HZ: 400, PAD: 0.15, MAXN: 2400 };
  function jolt(acc, s) {
    if (!acc || acc.length < 10 || !s) return null;
    var t0 = s.start - JT.PAD, t1 = s.finish + JT.PAD, n = Math.round((t1 - t0) * JT.HZ);
    if (n < 10 || n > JT.MAXN) return null;
    var out = [], J = [], k;
    for (k = 0; k < n; k++) out.push(0);
    for (k = 1; k < acc.length; k++) {
      var x = acc[k], w = acc[k - 1];
      if (x.t < t0 || x.t > t1) continue;
      var dx = x.x - w.x, dy = x.y - w.y, dz = x.z - w.z, j = Math.sqrt(dx * dx + dy * dy + dz * dz), idx = Math.floor((x.t - t0) * JT.HZ);
      if (idx >= 0 && idx < n) out[idx] = Math.max(out[idx], Math.round(j * 1000));
      if (x.t >= s.top + 0.05 && x.t <= s.finish) J.push(j);
    }
    var sorted = J.slice().sort(function (m1, m2) { return m1 - m2; }), med = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
    var thr = Math.max(C.IMP_MIN_G, C.IMP_X * med);
    var ix = function (t) { return Math.max(0, Math.min(n - 1, Math.round((t - t0) * JT.HZ))); };
    var a = ix(s.top + 0.05), b = ix(s.finish), pk = a;
    for (k = a; k <= b; k++) if (out[k] > out[pk]) pk = k;
    return { hz: JT.HZ, j: out, i: [ix(s.start), ix(s.top), ix(s.hit), ix(s.finish)], thr: Math.round(thr * 1000), pk: pk };
  }
  /** v339: how much of the turning (start → finish) is around the stroke's main axis, 0–1. A putt is one plane; walking and gestures are not. */
  function plane(gyro, s) {
    if (!gyro || gyro.length < 10 || !s) return null;
    var S = smooth(gyro), a = 0, b = S.length - 1;
    while (a < S.length - 1 && S[a].t < s.start) a++;
    while (b > 0 && S[b].t > s.finish) b--;
    if (b <= a) return null;
    var u = axis(S, a, b), on = 0, all = 0;
    for (var i = a; i <= b; i++) { var d = S[i].x * u[0] + S[i].y * u[1] + S[i].z * u[2]; on += d * d; all += S[i].x * S[i].x + S[i].y * S[i].y + S[i].z * S[i].z; }
    return all > 0 ? r2(on / all) : null;
  }
  var api = { C: C, TR: TR, HF: HF, JT: JT, plane: plane, detect: detect, pick: pick, synth: synth, trace: trace, hifi: hifi, jolt: jolt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TEMPO = api;
})(this);

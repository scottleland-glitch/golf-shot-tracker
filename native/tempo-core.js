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
    PRE_STILL: 0.7,  // s of stillness before a stroke (address). v355 (Scott: walking to the ball or turning round passed): was 0.4
    GAP: 0.25,       // s: a dip shorter than this doesn't end a stroke (the wrist slows to nothing at the top)
    POST_STILL: 0.25, // s of stillness after it (holding the finish) – the first arm swing of walking away has none
    FLOOR: 0.025,    // rad/s: below this the wrist is not turning at all (the stroke's true start)
    SMOOTH: 0.025,   // s: moving-average window
    BACK_MIN: 0.20, BACK_MAX: 1.6, FWD_MIN: 0.12, FWD_MAX: 1.2, // s: plausible putting stroke halves
    FWD_AREA: 0.7,   // the forward lobe turns at least 70 % of the back lobe
    START_FRAC: 0.03, // the start: where the back lobe first reaches 3 % of its peak (and is above the noise floor)
    IMP_MIN_G: 0.04, IMP_X: 6, // the strike: a jolt of 0.04 g+ and 6× the stroke's usual jolt (v336, Scott's 3-footers: 0.08 / 4× missed a clean 0.07 g spike)
    RATIO_MIN: 0.4, RATIO_MAX: 5, // outside this the stroke is thrown out (not a putting stroke). v339: was 0.8 – a fast-back, decelerating putt (0.4 back, 0.8 to impact) is still a putt
    // v345 (Scott): jolt first – every ball strike is a candidate, then the motion around it is checked, cheapest and most decisive first:
    // 1 jolt (low trigger) · 2 the spike dies away (a strike, not a rattle) · 3 still before, within LOOK s (3.5 = the longest backstroke 1.6 + forward 1.2 + 0.7 still) · 4 one plane, back then through
    // · 5 two humps (forward bigger, a putting-sized turn) · 6 the strike in the forward stroke's terminal phase · 7 still after (the pause to
    // watch the ball – practice strokes don't have it) · 8 durations and ratio. A stroke with no strike is not a putt.
    TRIG_G: 0.025, TRIG_X: 4, SUPPRESS: 0.3, RING_S: 0.03, RING_FRAC: 0.4, LOOK: 3.5, PLANE: 0.8, FINE_HZ: 200, FOLLOW: 1.5, SIZE_MIN: 1, SIZE_MAX: 45, PLACE_FROM: 0.5,
    PRESS_MAX: 1.2, PRESS_AREA: 0.5, // v352 (Scott): a forward press – up to 1.2 s before the backstroke (v355: was 0.8; a press, then a pause under the 0.7 s address), turning at most half as far
    PPRP: 5 // v355 (Scott): post-putt refractory period – for 5 s after a putt's strike nothing can be a putt (walking to the ball, turning round)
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

  /** v345: all putts in the samples, oldest first – jolt first (see C). acc: user acceleration (g). With no accelerometer, detectMotion (the motion-only
   *  detector, strokes without a strike count). onReject (optional, Validate): (start, end, why, key) for each jolt or movement thrown out;
   *  key = the jolt's time (the movement's start when there is no accelerometer), see newRejects(). */
  /** v352: where the backstroke starts when the movement begins with a forward press (the wrist turning the way the putt goes, before going back);
   *  -1 = no press. Worked out backwards from the strike h: forward stroke, backstroke, then what is left from a on is the press. */
  function afterPress(S, a, h) {
    var u = axis(S, a, h), p = [], k, f = 0; for (k = a; k <= h; k++) p.push(S[k].x * u[0] + S[k].y * u[1] + S[k].z * u[2]);
    for (k = p.length - 1; k >= 0 && S[a + k].t >= S[h].t - 0.12; k--) if (Math.abs(p[k]) > Math.abs(f)) f = p[k]; // the forward stroke's way, at the strike
    if (Math.abs(f) < C.ON) return -1;
    if (f > 0) for (k = 0; k < p.length; k++) p[k] = -p[k];
    var i = p.length - 1, back = 0, press = 0;
    while (i >= 0 && p[i] < C.ON) i--;          // back through the forward stroke to the backstroke
    while (i >= 0 && p[i] > 0) { back += p[i]; i--; } // and to where that began
    if (i < 1) return -1;
    for (k = 0; k <= i; k++) press += Math.abs(p[k]);
    return S[a + i].t - S[a].t <= C.PRESS_MAX && press <= C.PRESS_AREA * back ? a + i + 1 : -1;
  }
  function jolts(acc) { var J = []; for (var n = 1; n < acc.length; n++) { var x = acc[n], w = acc[n - 1]; J.push({ t: x.t, j: Math.sqrt((x.x - w.x) * (x.x - w.x) + (x.y - w.y) * (x.y - w.y) + (x.z - w.z) * (x.z - w.z)) }); } return J; }
  function detect(gyro, acc, onReject) {
    if (!gyro || gyro.length < 10) return [];
    if (!acc || acc.length < 10) return detectMotion(gyro, acc, onReject);
    var S = smooth(gyro), out = [], tJ = 0, R = function (t0, t1, why) { if (onReject) onReject(r3(t0), r3(t1), why, r3(tJ)); };
    var J = jolts(acc), sorted = J.map(function (o) { return o.j; }).sort(function (m1, m2) { return m1 - m2; }), med = sorted[Math.floor(sorted.length / 2)] || 0;
    var thr = Math.max(C.TRIG_G, C.TRIG_X * med), used = -Infinity, hits = [];
    var fine = J.length / Math.max(0.001, J[J.length - 1].t - J[0].t) >= C.FINE_HZ; // v351: the ordinary sensors (100 a second) are too coarse to see the spike die away
    // 1 candidates: jolts over the trigger, the strongest within ±SUPPRESS s
    for (var i = 0; i < J.length; i++) {
      if (J[i].j < thr) continue; var isMax = true;
      for (var q = i - 1; q >= 0 && J[q].t > J[i].t - C.SUPPRESS; q--) if (J[q].j >= J[i].j) { isMax = false; break; } // ties: the first one, so a rattle is judged from its start
      for (q = i + 1; isMax && q < J.length && J[q].t < J[i].t + C.SUPPRESS; q++) if (J[q].j > J[i].j) isMax = false;
      if (isMax) hits.push(i);
    }
    hits.forEach(function (ci) {
      var pk = J[ci].j; tJ = J[ci].t;
      if (tJ <= used) return; // in the follow-through of a putt already found, or its refractory period (v355)
      // 2 the spike dies away (a ball strike is one sharp knock; a bump or a rattle rings on)
      var lo = Infinity, q2 = ci + 1; for (; q2 < J.length && J[q2].t <= tJ + C.RING_S; q2++) lo = Math.min(lo, J[q2].j);
      if (q2 >= J.length) return; // not all sampled yet – look again later
      if (fine && lo >= C.RING_FRAC * pk) return R(tJ - 0.4, tJ + 0.1, 'spike rings on (a bump)');
      var h = 0; while (h < S.length && S[h].t < tJ) h++;
      if (h >= S.length - 1) return; // the motion isn't in yet
      // 3 still before: back from the strike, 0.4 s+ of stillness within LOOK s
      var qe = -1, a = -1;
      for (var k = h; k >= 0 && S[k].t >= tJ - C.LOOK; k--) {
        if (mag(S[k]) < C.ON) { if (qe < 0) qe = k; if (S[qe].t - S[k].t >= C.PRE_STILL) { a = qe + 1; break; } } else qe = -1;
      }
      if (a > h) return R(tJ - 0.4, tJ + 0.1, 'jolt with no stroke'); // still right up to the knock: a tap or a bump, no stroke
      if (a < 0) return R(tJ - C.LOOK, tJ, 'not still before');
      while (a > 0 && mag(S[a - 1]) > C.FLOOR) a--; // back to where the wrist really started to turn
      // the end of the movement (the forward stroke, then the follow-through) – or FOLLOW s after the strike, whichever comes first.
      // v352 (Scott): no pause needed after the putt – players walk straight to the ball, and watching a lag putt roll the wrist drifts on.
      // The jolt and the stillness before the takeaway already make it a putt; waiting for stillness after it lost most putts.
      var tCap = tJ + C.FOLLOW, lastOn = h, e2 = h, ended = false;
      for (; e2 < S.length && S[e2].t <= tCap; e2++) { if (mag(S[e2]) > C.ON) lastOn = e2; else if (mag(S[e2]) < C.STILL && S[e2].t - S[lastOn].t > C.GAP) { ended = true; break; } }
      if (!ended && S[S.length - 1].t < tCap) return; // the follow-through isn't all in yet – look again later
      var b = lastOn;
      // v351: judged first on the plane from the takeaway to the strike; if that says no, once more on the whole movement (the rule before Dec 15),
      // so a putt the old rule counted is never lost.
      var no = function (t0, t1, why) { return { t0: t0, t1: t1, why: why }; };
      var a1 = a, judge = function (a, to) {
        // 4 one plane, back then through
        // The plane comes from the takeaway to the strike only (Scott, Dec 15): b runs on until the wrist is still, so lifting the putter or turning the
        // wrist after the putt used to tilt it, which moved the top (a 1.9:1 putt read 1.0:1) or threw the putt out.
        var u = axis(S, a, to), p = [], on = 0, all = 0;
        for (var m = a; m <= b; m++) { var d = S[m].x * u[0] + S[m].y * u[1] + S[m].z * u[2]; p.push(d); if (m > to) continue; on += d * d; all += S[m].x * S[m].x + S[m].y * S[m].y + S[m].z * S[m].z; }
        if (all > 0 && on / all < C.PLANE) return no(S[a].t, S[b].t, 'not one plane');
        var f0 = 0; for (var q0 = 0; q0 < p.length; q0++) if (Math.abs(p[q0]) > C.ON) { f0 = p[q0]; break; }
        if (f0 < 0) for (q = 0; q < p.length; q++) p[q] = -p[q];
        var top = -1, peakB = 0, iPeakB = 0;
        for (k = 0; k < p.length; k++) { if (p[k] > peakB) { peakB = p[k]; iPeakB = k; } if (p[k] < -C.STILL && peakB > C.ON) { top = k; break; } }
        if (top < 1 || a + top > h) return no(S[a].t, S[b].t, 'one direction only');
        var z = top; while (z > 0 && p[z] < 0) z--;
        var tTop = S[a + z].t + (S[a + z + 1].t - S[a + z].t) * (p[z] / (p[z] - p[z + 1] || 1));
        var st = iPeakB; while (st > 0 && p[st - 1] > Math.max(peakB * C.START_FRAC, C.FLOOR)) st--;
        var tStart = S[a + st].t, backArea = 0; for (var j = st; j < z; j++) backArea += p[j] * (S[a + j + 1].t - S[a + j].t);
        var end = top, peakF = 0, iPeakF = top, fwdArea = 0;
        while (end < p.length - 1 && p[end] < C.STILL) { if (-p[end] > peakF) { peakF = -p[end]; iPeakF = end; } fwdArea += -p[end] * (S[a + end + 1].t - S[a + end].t); end++; }
        var tFinish = S[a + end].t, back = tTop - tStart, size = backArea * 180 / Math.PI;
        // 5 two humps: a putting-length backstroke, a forward stroke turning at least 70 % as far (its peak may be lower – a slow, bad-tempo putt is still a putt), a putting-sized turn
        if (back < C.BACK_MIN || back > C.BACK_MAX) return no(tStart, tFinish, back < C.BACK_MIN ? 'backstroke too short' : 'backstroke too long');
        if (fwdArea < C.FWD_AREA * backArea) return no(tStart, tFinish, 'forward smaller than back');
        if (size < C.SIZE_MIN || size > C.SIZE_MAX) return no(tStart, tFinish, size < C.SIZE_MIN ? 'stroke too small' : 'stroke too big');
        // 6 the strike in the forward stroke's terminal phase: from halfway up its rise to its end
        var r50 = top; while (r50 < iPeakF && -p[r50] < C.PLACE_FROM * peakF) r50++;
        if (tJ < S[a + r50].t || tJ > tFinish + 0.01) return no(tStart, tFinish, 'strike not in the forward stroke');
        // 7 (v352: no pause after the putt is needed)
        // 8 durations and ratio
        var fwd = tJ - tTop;
        if (fwd < C.FWD_MIN || fwd > C.FWD_MAX) return no(tStart, tFinish, fwd < C.FWD_MIN ? 'forward too short' : 'forward too long');
        var ratio = back / fwd;
        if (ratio < C.RATIO_MIN || ratio > C.RATIO_MAX) return no(tStart, tFinish, 'tempo ratio out of range');
        return { s: { start: r3(tStart), top: r3(tTop), hit: r3(tJ), finish: r3(tFinish), back: r3(back), fwd: r3(fwd), ratio: r2(ratio),
          size: Math.round(size * 10) / 10, src: 'impact', pre: r2(stillBefore(S, a1)) }, end: tFinish };
      };
      var v = judge(a, h), v2; if (v.why) { v2 = judge(a, b); if (!v2.why) v = v2; }
      // v352 (Scott): a forward press running straight into the backstroke was taken for the backstroke itself. If nothing fits, leave the press off and judge once more.
      if (v.why) { var a2 = afterPress(S, a, h); if (a2 > a) { v2 = judge(a2, h); if (!v2.why) v = v2; } }
      if (v.why) return R(v.t0, v.t1, v.why);
      used = Math.max(v.end, S[b].t, tJ + C.PPRP); // v355: blind for PPRP s after the strike
      out.push(v.s);
    });
    // v347 (Scott): movements with no strike are not reported at all – Validate lists only what had a jolt
    return out;
  }

  /** The motion-only detector (before v345; still used with no accelerometer): strokes from the wrist's turning alone, a strike optional. */
  function detectMotion(gyro, acc, onReject) {
    var R = function (a, b, why) { if (onReject) onReject(r3(S[a].t), r3(S[b].t), why, r3(S[a].t)); };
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
  /** The thrown-out movements to report (Validate). The watch looks at the last 12 s again every half second, so the same jolt comes round many times, and
   *  the strike of a putt already counted is thrown out later, once the stillness before it has left those 12 s. Left out: a jolt inside a counted
   *  stroke, and one already told. rej: [{ start, finish, why, key }]; told: the keys reported so far (added to). Same in TempoDetect.swift. */
  var REJ = { BEFORE: 0.05, AFTER: 0.3, SAME: 0.3 };
  function newRejects(rej, strokes, told) {
    return rej.filter(function (r) {
      if (strokes.some(function (s) { return r.key >= s.start - REJ.BEFORE && r.key <= s.finish + REJ.AFTER; })) return false;
      if (told.some(function (t) { return Math.abs(t - r.key) < REJ.SAME; })) return false;
      told.push(r.key); return true;
    });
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
  var api = { C: C, TR: TR, HF: HF, JT: JT, plane: plane, detect: detect, detectMotion: detectMotion, newRejects: newRejects, pick: pick, synth: synth, trace: trace, hifi: hifi, jolt: jolt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TEMPO = api;
})(this);

// v329 (Scott, Beta): Tempo practice – every stroke from the watch, live, on the phone (mirror it to an Apple TV, or use an iPad).
// Each stroke appears a moment after it is made: its path, its speed (two humps – back, then through) and its speed against the prescribed
// stroke, with the numbers that matter. The prescribed stroke = the player's own stroke shape (their good strokes, averaged section by
// section: start → top → strike → finish) played at the target timing (their backstroke, forward = half, 2:1) and the same stroke length.
// Until there are good strokes to learn from, a model shape stands in (smooth backstroke; forward speed building to its peak at the strike).
(function (root) {
  'use strict';
  var GOOD = { RLO: 1.7, RHI: 2.4 };   // a "good" stroke for the shape: near 2:1 with a strike found
  var NPH = [80, 80, 60];               // points per section when shapes are averaged: back, forward, follow-through

  function vel(hf) { return hf.s.map(function (x) { return x / 100; }); } // rad/s, back = plus
  function areaOf(v, a, b, dt) { var t = 0; for (var i = a; i < b; i++) t += v[i] * dt; return t; }
  // resample v[a..b] to n points
  function seg(v, a, b, n) { var out = []; for (var k = 0; k < n; k++) { var x = a + (b - a) * k / (n - 1), i = Math.floor(x), f = x - i; out.push(i + 1 <= b ? v[i] * (1 - f) + v[i + 1] * f : v[b]); } return out; }

  // v364 (Scott: a 2.0:1, on-time stroke graded "Slowing into ball"): the impact itself jolts the gyro – a spike, then a dip, right at the
  // strike – so the speed AT the strike sample can read 15%+ under the peak on a putt that was still speeding up. Slowing is judged on the
  // smoothed speed (25 ms average), up to 25 ms before the strike, clear of the impact. Same rule on the watch (TempoEngine.card).
  function decelOf(v, top, hit, dt) {
    var g = Math.max(1, Math.round(0.025 / dt)), w = Math.max(1, Math.round(0.0125 / dt)), end = hit - g;
    if (end <= top + 2) return false;
    var sm = function (i) { var t = 0, n = 0; for (var k = i - w; k <= i + w; k++) if (k >= top && k <= end) { t += Math.abs(v[k]); n++; } return n ? t / n : 0; };
    var pk = 0, ipk = top; for (var i = top; i <= end; i++) { var x = sm(i); if (x > pk) { pk = x; ipk = i; } }
    return pk > 0 && sm(end) < 0.85 * pk && ipk < end;
  }

  /** The numbers for one stroke from its high-fidelity curve. */
  function measures(hf) {
    var v = vel(hf), dt = 1 / hf.hz, I = hf.i, st = I[0], top = I[1], hit = I[2], fin = I[3];
    var pb = 0, pf = 0, ipf = top, slope = 0;
    for (var i = st; i <= top; i++) pb = Math.max(pb, Math.abs(v[i]));
    for (var j = top; j <= fin; j++) if (Math.abs(v[j]) > pf) { pf = Math.abs(v[j]); ipf = j; }
    for (var k = top + 1; k <= hit; k++) slope = Math.max(slope, (Math.abs(v[k]) - Math.abs(v[k - 1])) / dt);
    var back = (top - st) * dt, fwd = (hit - top) * dt, follow = (fin - hit) * dt;
    return { back: back, fwd: fwd, follow: follow, ratio: fwd > 0 ? back / fwd : null, peakB: pb, peakF: pf, peakRatio: pb ? pf / pb : null,
      peakVsHit: (ipf - hit) * dt * 1000, slope: slope, decel: decelOf(v, top, hit, dt), jab: fwd > 0 && follow / fwd < 0.35 };
  }

  /** The player's stroke shape: good strokes, each section resampled and scaled to a backstroke of area 1, then averaged. */
  function shapeOf(list) {
    var acc = null, n = 0;
    (list || []).forEach(function (hf) {
      if (!hf || !hf.s || !hf.i) return; var M = measures(hf); if (!(M.ratio >= GOOD.RLO && M.ratio <= GOOD.RHI)) return;
      var v = vel(hf), dt = 1 / hf.hz, I = hf.i, A = areaOf(v, I[0], I[1], dt); if (!(A > 0.01)) return;
      // each section on a unit time with its area kept (relative to the backstroke's): value × section length ÷ backstroke area
      var D = [M.back, M.fwd, M.follow], parts = [seg(v, I[0], I[1], NPH[0]), seg(v, I[1], I[2], NPH[1]), seg(v, I[2], I[3], NPH[2])].map(function (p, q) { return p.map(function (x) { return x * D[q] / A; }); });
      var rel = { b: M.back, f: M.fwd, o: M.follow };
      if (!acc) acc = { p: parts.map(function (p) { return p.map(function () { return 0; }); }), fo: 0 };
      parts.forEach(function (p, q) { p.forEach(function (x, z) { acc.p[q][z] += x; }); }); acc.fo += rel.o / rel.f; n++;
    });
    if (!n) return null;
    return { n: n, p: acc.p.map(function (p) { return p.map(function (x) { return x / n; }); }), fo: acc.fo / n };
  }
  /** Model shape (until the player has good strokes): a backstroke peaking 60% of the way back (v358, was a sine), forward speed building to the strike, a smooth follow-through. */
  var FO_MODEL = 1.7; // v352: the Tour stroke's follow-through, as a share of the time to the ball
  // v358 (Scott: the first half of every Tour backstroke showed blue, the second half orange): a backstroke is not a free pendulum. The
  // shoulders start the putter from rest, so speed builds slowly, peaks about 60% of the way back, then the putter is stopped fairly quickly
  // at the top. His raw trace (Dec 15) peaks at 62%; the sine peaked at 50% and was too fast early, too slow late. Area 1 over a unit time.
  // v362 (Scott: the Tour stroke should be the best inference of a tour player's, not his): the published pro-stroke model ("Resonance in
  // Putting", arXiv 0903.1762) – a force at twice the putter's resonant frequency. Speed ∝ |cos θ − cos 2θ| for θ 0…π: the backstroke is
  // θ 0…2π/3 (peak 63% of the way back, as v358 found), the top at 2π/3, impact at π with the speed at its peak (no acceleration left).
  // 2:1 falls out of the physics. Fitted to a pro, the real impact speed was a bit higher than the model, so the forward stroke is blended
  // 60/40 with the old sin² build (peak ratio ≈ 1.95 instead of 1.78). After impact it falls off quickly: (1 − m)².
  var RES = { kb: 1.6122661015, kf: 0.8061330508, w: 0.4 };
  var FWD_PEAK = (1 - RES.w) * RES.kf * 2 + RES.w * 2;   // the forward shape's value at impact (area 1 over a unit time)
  function resSpeed(th) { return Math.abs(Math.cos(th) - Math.cos(2 * th)); }
  function backShape(u) { return u <= 0 || u >= 1 ? 0 : RES.kb * resSpeed(2 * Math.PI / 3 * u); }   // area 1 over a unit time
  function fwdShape(u) { u = Math.max(0, Math.min(1, u)); return (1 - RES.w) * RES.kf * resSpeed(2 * Math.PI / 3 + Math.PI / 3 * u) + RES.w * 2 * Math.pow(Math.sin(Math.PI / 2 * u), 2); }   // area 1, peak at impact
  function followShape(m) { m = Math.max(0, Math.min(1, m)); return FWD_PEAK * Math.pow(1 - m, 2); }   // on the forward stroke's scale (× area ÷ forward time)
  function modelShape() {
    var b = [], f = [], o = [];
    for (var k = 0; k < NPH[0]; k++) b.push(backShape(k / (NPH[0] - 1)));          // v358: area 1 over a unit time, peak 60% of the way back
    for (var j = 0; j < NPH[1]; j++) f.push(-fwdShape(j / (NPH[1] - 1)));  // v362: area −1, peak at the strike
    // follow-through: from the strike's speed down to still, no step (v349). v352 (Scott: the stroke could never match the back side): a real putter
    // slows gradually after the ball – 1.7× as long as the stroke to the ball (his lag putt: 0.53 s against 0.31 s), quicker at first, then steady.
    // v362: scaled by the follow-through's own time in prescribed(), so × FO_MODEL here – it starts at the impact speed, no step
    for (var m = 0; m < NPH[2]; m++) o.push(-followShape(m / (NPH[2] - 1)) * FO_MODEL);
    return { n: 0, p: [b, f, o], fo: FO_MODEL, model: true };
  }

  /** The prescribed stroke for an actual one: the shape, stretched to the target times, as long (back area) as the actual stroke.
   *  Returned on the actual stroke's time grid, from its start. tb/tf: target back / forward seconds. */
  function prescribed(hf, tb, tf, shape) {
    var sh = shape || modelShape(), v = vel(hf), dt = 1 / hf.hz, I = hf.i, A = areaOf(v, I[0], I[1], dt), out = [];
    var to = tf * sh.fo, mean0 = sh.p[0].reduce(function (t, x) { return t + x; }, 0) / sh.p[0].length, sB = mean0 > 0 ? 1 / mean0 : 1; // the stretched back section keeps area A exactly
    var n = Math.round((tb + tf + to) / dt) + 1;
    for (var k = 0; k < n; k++) {
      var t = k * dt, val;
      var pick = function (p, x) { var y = x * (p.length - 1), i = Math.floor(y), f = y - i; return i + 1 < p.length ? p[i] * (1 - f) + p[i + 1] * f : p[p.length - 1]; };
      // a section of unit time with area a, stretched to T seconds: value = shape × A ÷ T (area kept)
      if (t <= tb) val = pick(sh.p[0], t / tb) * sB * A / tb;
      else if (t <= tb + tf) val = pick(sh.p[1], (t - tb) / tf) * sB * A / tf;
      else val = pick(sh.p[2], Math.min(1, (t - tb - tf) / to)) * sB * A / to;
      out.push(val);
    }
    return { v: out, hit: Math.round((tb + tf) / dt), top: Math.round(tb / dt) };
  }

  /** v349 (Scott): what a putt is held to. My stroke ('my'): its own backstroke, forward half (2:1), but a backstroke over 0.80 s is always red and
   *  the target stops there. Tour stroke ('tour'): a fixed 0.62 / 0.31 s; amber outside 0.55–0.75 s back. Same as TempoTrainer.aim on the watch. */
  var AIM = { LIMIT: 0.80, TB: 0.62, TF: 0.31, LO: 0.55, HI: 0.75 };
  function aim(back, how) { if (how === 'tour') return { b: AIM.TB, f: AIM.TF }; var b = Math.min(back, AIM.LIMIT); return { b: b, f: b / 2 }; }
  /** v343 (Scott): green / amber / red – the same rule as the watch's Check card (TempoTrainer.grade). g: 0 green, 1 amber, 2 red.
   *  Red: outside 1.8–2.2:1 (as shown, one decimal), or clearly slowing into the ball. Amber: outside 1.9–2.1:1, or the forward stroke peaking 20 ms+ before the strike. */
  var WIN = { RED_LO: 1.8, RED_HI: 2.2, AMB_LO: 1.9, AMB_HI: 2.1, EARLY_MS: 20 };
  function grade(M, how) {
    if (M.ratio == null) return { g: 2, why: 'No stroke' };
    var r = Math.round(M.ratio * 10) / 10; // graded on the ratio as shown (one decimal), so 1.79 shows 1.8 and is amber, not red
    var b = M.back == null ? null : Math.round(M.back * 100) / 100;
    if (b != null && b > AIM.LIMIT) return { g: 2, why: 'Slow back' };
    if (M.decel) return { g: 2, why: 'Slowing into ball' };
    if (r < WIN.RED_LO) return { g: 2, why: 'Slow through' };
    if (r > WIN.RED_HI) return { g: 2, why: 'Quick through' };
    if (how === 'tour' && b != null && b > AIM.HI) return { g: 1, why: 'A bit slow back' };
    if (how === 'tour' && b != null && b < AIM.LO) return { g: 1, why: 'Quick back' };
    if (M.peakVsHit < -WIN.EARLY_MS) return { g: 1, why: 'Easing off' };
    if (r < WIN.AMB_LO) return { g: 1, why: 'A bit slow through' };
    if (r > WIN.AMB_HI) return { g: 1, why: 'A bit quick through' };
    return { g: 0, why: 'Good' };
  }

  /** One line in plain words. */
  function verdict(M, tb, tf) {
    var bits = [], dB = M.back - tb, dF = M.fwd - tf;
    bits.push(Math.abs(dB) <= 0.04 ? 'Backstroke on time' : 'Backstroke ' + Math.round(Math.abs(dB) * 1000) + ' ms ' + (dB > 0 ? 'slow' : 'quick'));
    if (Math.abs(dF) <= 0.03) bits.push('through on time');
    else bits.push((dF > 0 ? 'slow' : 'quick') + ' to the ball by ' + Math.round(Math.abs(dF) * 1000) + ' ms');
    if (M.decel) bits.push('slowing into the ball'); else if (M.jab) bits.push('stops at the ball');
    return bits.join(' · ');
  }

  var FRESH = 5 * 60e3; // v350 (Scott): the page opens ready for the next putt – only a putt from the last 5 minutes shows by itself, never one from an old session
  function ui(env) {
    var view = env.view, esc = env.esc;
    // v351 (Scott): 0, 1 or 2 s before a stroke shows – always on the page, and remembered
    function delayGet() { try { var d = localStorage.getItem('golfsg.tempodelay.v1'); return d === '0' || d === '2' ? +d : 1; } catch (e) { return 1; } }
    function S() { if (!view.tl) view.tl = { delay: delayGet(), shown: null, timer: null, since: Date.now() - FRESH }; return view.tl; }
    function strokes() { return env.strokes().filter(function (x) { return x.hf; }); }
    function shapeLib() { return shapeOf(env.goodCurves()); }
    function f2(x) { return x == null ? '–' : x.toFixed(2); }
    function chart(id, H, series, opts) {
      var W = opts.W || 600, x0 = 30, x1 = W - 10, top = 12, bot = H - 40, n = 0, mn = 0, mx = 0; // v344: room for two rows of larger labels
      series.forEach(function (s) { n = Math.max(n, s.v.length); s.v.forEach(function (x) { mn = Math.min(mn, x); mx = Math.max(mx, x); }); });
      if (opts.floor0) mn = 0; var pad = (mx - mn) * 0.08 || 1; mx += pad; if (!opts.floor0) mn -= pad;
      var X = function (i) { return x0 + i / Math.max(1, n - 1) * (x1 - x0); }, Y = function (v) { return top + (mx - v) / (mx - mn) * (bot - top); };
      var h = '<svg class="tlchart" id="' + id + '" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="' + esc(opts.label) + '">' +
        '<line x1="' + x0 + '" x2="' + x1 + '" y1="' + Y(0) + '" y2="' + Y(0) + '" class="tl0"/>';
      var lastX = -1e9, row = 1; // v344 (Scott: larger text): labels that would touch drop to a second row
      (opts.marks || []).slice().sort(function (a, b) { return a.i - b.i; }).forEach(function (m) { var xm = X(m.i); if (m.t) { row = (xm - lastX < 8 * (m.t.length + 2) && row === 1) ? 2 : 1; lastX = xm; }
        h += '<line x1="' + xm + '" x2="' + xm + '" y1="' + top + '" y2="' + bot + '" class="tlmark ' + (m.cls || '') + '"/>' + (m.t ? '<text x="' + xm + '" y="' + (row === 1 ? H - 22 : H - 5) + '" class="tlmt ' + (m.cls || '') + '">' + esc(m.t) + '</text>' : ''); });
      if (opts.fill != null) { var D = series[opts.fill].v, up = 'M' + X(0) + ' ' + Y(0), dn = up;
        D.forEach(function (x, i) { up += ' L' + X(i).toFixed(1) + ' ' + Y(Math.max(0, x)).toFixed(1); dn += ' L' + X(i).toFixed(1) + ' ' + Y(Math.min(0, x)).toFixed(1); });
        h += '<path d="' + up + ' L' + X(D.length - 1) + ' ' + Y(0) + ' Z" class="tlfast"/><path d="' + dn + ' L' + X(D.length - 1) + ' ' + Y(0) + ' Z" class="tlslow"/>'; }
      if (opts.band) h += '<rect x="' + X(opts.band.a).toFixed(1) + '" y="' + (bot + 1) + '" width="' + Math.max(2, X(opts.band.b) - X(opts.band.a)).toFixed(1) + '" height="5" rx="2" class="tlwin"/>'; // v343: the impact window
      series.forEach(function (s) { if (s.area) { h += '<path d="M' + X(0) + ' ' + Y(0) + ' ' + s.v.map(function (x, i) { return 'L' + X(i).toFixed(1) + ' ' + Y(x).toFixed(1); }).join(' ') + ' L' + X(s.v.length - 1).toFixed(1) + ' ' + Y(0) + ' Z" class="' + s.cls + '"/>'; return; }
        h += '<path d="' + s.v.map(function (x, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(x).toFixed(1); }).join(' ') + '" class="' + s.cls + '" vector-effect="non-scaling-stroke"/>'; });
      return h + '</svg>';
    }
    function html() {
      var s = S(), L = strokes(), prev = L[L.length - 1], last = s.shown != null ? L.filter(function (x) { return x.id === s.shown; })[0] : prev && prev.t >= s.since ? prev : null, now = env.aim().v;
      var h = '<div class="tlpage" id="tlpage"><div class="tltop"><button class="tlback" data-act="tlback" id="tlback">‹ Practice</button><b>Tempo practice</b>' +
        '<span class="tldelay" role="group" aria-label="Show the stroke after">Show after ' + [0, 1, 2].map(function (d) { return '<button class="' + (s.delay === d ? 'on' : '') + '" data-act="tldelay" data-v="' + d + '" aria-pressed="' + (s.delay === d) + '">+' + d + ' s</button>'; }).join('') + '</span></div>';
      h += '<div class="tlpick" role="group" aria-label="What to work on">' + [['my', 'My stroke'], ['tour', 'Tour stroke']].map(function (x) { return '<button data-act="tlaim" data-v="' + x[0] + '" id="tlaim-' + x[0] + '" class="' + (now === x[0] ? 'on' : '') + '" aria-pressed="' + (now === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>';
      if (!last) return h + '<div class="tlempty"><p><b>Start Tempo on your watch and putt.</b></p><p>Each stroke shows up here a moment after you make it. To see it on a TV: Control Center › Screen Mirroring.</p>' + (prev ? '<button class="tlback" data-act="tlprev" id="tlprev">See your last putt</button>' : '') + '</div></div>';
      // fit all three charts on one screen: in landscape (a phone on its side, or mirrored to a TV) each chart gets a third of the height
      var land = typeof window !== 'undefined' && window.innerWidth > window.innerHeight, cw = land ? window.innerWidth * 0.66 - 40 : (typeof window !== 'undefined' ? window.innerWidth - 28 : 360);
      var ch = land ? Math.max(70, (window.innerHeight - 112) / 3 - 20) : 0, WW = function (H) { return land ? Math.round(H * cw / ch) : 600; };
      var hf = last.hf, M = measures(hf), how = now, tour = how === 'tour';
      if (last.ph === 'check' && last.b > 0 && last.f > 0) { M.back = last.b; M.fwd = last.f; M.ratio = last.r || last.b / last.f; } // v349: the watch's own numbers, so both always give the same colour
      var T2 = last.ph === 'check' ? aim(M.back, how) : { b: last.tb || M.back, f: last.tf || M.back / 2 }, tb = T2.b, tf = T2.f, sh = tour ? null : shapeLib(), P = prescribed(hf, tb, tf, sh);
      var v = vel(hf), st = hf.i[0], n = Math.max(v.length - st, P.v.length), A = [], Pv = [], dif = [], pathA = [], pathP = [], pa = 0, pp = 0, dt = 1 / hf.hz;
      for (var i = 0; i < n; i++) { var a = st + i < v.length ? v[st + i] : 0, p = i < P.v.length ? P.v[i] : 0; A.push(Math.abs(a)); Pv.push(Math.abs(p)); dif.push(Math.abs(a) - Math.abs(p)); pa += a * dt; pp += p * dt; pathA.push(pa * 180 / Math.PI); pathP.push(pp * 180 / Math.PI); }
      var ghosts = L.slice(-4, -1).filter(function (x) { return x.id !== last.id; }).map(function (g) { var gv = vel(g.hf), gs = g.hf.i[0], o = [], gp = 0; for (var k = 0; k < n; k++) { var x = gs + k < gv.length ? gv[gs + k] : 0; gp += x * dt; o.push(gp * 180 / Math.PI); } return { v: o, cls: 'tlghost' }; });
      var marks = [{ i: hf.i[1] - st, t: 'top' }, { i: P.hit, t: 'target strike', cls: 'tgt' }, { i: hf.i[2] - st, t: 'your strike', cls: 'you' }];
      var ph = { pace: 'Finding your pace', train: 'Taps on', fade: last.tap ? 'Fading – taps' : 'Fading – no taps', validate: 'Validate', check: 'Check' }[last.ph] || '';
      var GR = grade(M, how), wb = Math.round((tb + tb / WIN.RED_HI) / dt), we = Math.round((tb + tb / WIN.RED_LO) / dt); // v343: grade, and the impact window (1.8–2.2:1) on the speed chart
      // v351 (Scott): all the traces and numbers on one screen again (v349 had put them behind Details)
      var ok = function (d, tol) { return Math.abs(d) <= tol; };
      h += '<div class="tlgrid"><div class="tlcharts">' +
        '<p class="tll">Stroke path</p>' + chart('tlpath', 170, ghosts.concat([{ v: pathP, cls: 'tlpre' }, { v: pathA, cls: 'tlact g' + GR.g }]), { label: 'Stroke path', marks: marks, W: WW(170) }) +
        '<p class="tll">Speed</p>' + chart('tlspeed', 170, [{ v: Pv, cls: 'tlprea', area: true }, { v: A, cls: 'tlact g' + GR.g }], { label: 'Speed', marks: marks, floor0: true, W: WW(170), band: { a: wb, b: we } }) +
        '<p class="tll">Speed difference <span>(yours − prescribed)</span></p>' + chart('tldiff', 170, [{ v: dif, cls: 'tldif' }], { label: 'Speed difference', marks: marks, fill: 0, W: WW(170) }) +
        '</div><div class="tlnums">' +
        '<p class="tlmeta">' + esc(ph) + ' · stroke ' + last.n + '</p>' +
        '<p class="tlbig g' + GR.g + '">' + (M.ratio == null ? '–' : M.ratio.toFixed(1)) + '<span>:1</span></p><p class="tlsm"><b class="tlwhy g' + GR.g + '">' + esc(GR.why) + '</b> · ' + (tour ? 'tour stroke' : 'target 2:1') + '</p>' +
        '<p class="tlrow">Back <b class="' + (ok(M.back - tb, 0.04) ? 'g' : 'a') + '">' + f2(M.back) + ' s</b> <small>target ' + f2(tb) + '</small></p>' +
        '<p class="tlrow">Through <b class="' + (ok(M.fwd - tf, 0.03) ? 'g' : 'a') + '">' + f2(M.fwd) + ' s</b> <small>target ' + f2(tf) + '</small></p>' +
        '<p class="tlrow">Peak ratio <b class="' + (M.peakRatio >= 1.8 && M.peakRatio <= 3 ? 'g' : 'a') + '">' + (M.peakRatio ? M.peakRatio.toFixed(1) + '×' : '–') + '</b> <small>1.8–2.2×</small></p>' +
        '<p class="tlrow">Peak vs strike <b class="' + (M.peakVsHit >= -15 ? 'g' : 'a') + '">' + (M.peakVsHit >= 0 ? '+' : '−') + Math.abs(Math.round(M.peakVsHit)) + ' ms</b></p>' +
        (last.late != null ? '<p class="tlrow">Takeaway <b class="' + (ok(last.late, 0.08) ? 'g' : 'a') + '">' + (last.late >= 0 ? '+' : '−') + Math.abs(Math.round(last.late * 1000)) + ' ms</b> <small>vs the first tap</small></p>' : '') +
        '<p class="tlverd">' + esc(verdict(M, tb, tf)) + '</p>' +
        '<p class="tlsm">' + (tour ? 'Target = a tour stroke: 0.62 s back, 0.31 s through, as long as yours.' : sh && !sh.model ? 'Prescribed = your own stroke (' + sh.n + ' good stroke' + (sh.n === 1 ? '' : 's') + ') at the target timing.' : 'Prescribed = a model stroke until there are good strokes of yours to learn from.') + '</p>' +
        '<p class="tlkey"><span><i class="k pre"></i>target</span><span><i class="k act"></i>yours</span><span><i class="k win"></i>impact window</span><span><i class="k slow"></i>slower</span><span><i class="k fast"></i>faster</span></p>' +
        '</div></div></div>';
      return h;
    }
    // a new stroke from the watch: show it after the chosen delay (a moment after it lands, so you can look up)
    function arrived(id) { var s = S(), x = strokes().filter(function (y) { return y.id === id; })[0], A = env.aim();
      if (x && x.ph === 'check' && x.aim && x.aim !== A.v && Date.now() - A.tap > 15000) env.setAim(x.aim, false); // picked on the watch: the phone follows (a tap here needs a moment to reach the watch)
      clearTimeout(s.timer); s.timer = setTimeout(function () { s.shown = id; if (view.screen === 'tempolive') env.render(); }, s.delay * 1000); }
    if (typeof window !== 'undefined') window.addEventListener('resize', function () { if (view.screen === 'tempolive') env.render(); }); // turning the phone redraws to fit
    function act(a, val) {
      var s = S();
      if (a === 'tlaim') { env.setAim(val, true); env.render(); return true; }
      if (a === 'tlprev') { var P0 = strokes().pop(); s.shown = P0 ? P0.id : null; env.render(); return true; }
      if (a === 'tlopen') { s.shown = null; s.since = Date.now() - FRESH; view.screen = 'tempolive'; env.render(); window.scrollTo(0, 0); return true; }
      if (a === 'tlback') { view.screen = 'practice'; env.render(); return true; }
      if (a === 'tldelay') { s.delay = +val || 0; try { localStorage.setItem('golfsg.tempodelay.v1', String(s.delay)); } catch (e) {} env.render(); return true; }
      return false;
    }
    return { html: html, act: act, arrived: arrived };
  }

  var api = { grade: grade, aim: aim, AIM: AIM, WIN: WIN, measures: measures, shapeOf: shapeOf, modelShape: modelShape, backShape: backShape, fwdShape: fwdShape, followShape: followShape, FWD_PEAK: FWD_PEAK, prescribed: prescribed, verdict: verdict, ui: ui, GOOD: GOOD };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TEMPOLIVE = api;
})(this);

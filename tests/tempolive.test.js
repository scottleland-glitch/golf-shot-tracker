// v329 (Beta): high-fidelity stroke traces (watch → phone) and the Tempo practice live view's maths
const test = require('node:test'), assert = require('node:assert');
const T = require('../native/tempo-core.js'), W = require('../native/watch-core.js'), L = require('../tempolive.js');
function stroke(back, fwd, seed) { const d = T.synth({ strokes: [{ t0: 1.5, back, fwd, deg: 10 }], dur: 4.5, seed }); const s = T.detect(d.gyro, d.acc)[0]; return { s, hf: T.hifi(d.gyro, s) }; }
test('hifi: 200 Hz, marks in order, small enough to send', () => {
  const { s, hf } = stroke(0.6, 0.3, 3);
  assert.strictEqual(hf.hz, 200); assert.ok(hf.s.length > 150 && hf.s.length <= 1200);
  assert.ok(hf.i[0] < hf.i[1] && hf.i[1] < hf.i[2] && hf.i[2] <= hf.i[3] && hf.i[3] < hf.s.length);
  assert.ok(Math.abs((hf.i[1] - hf.i[0]) / 200 - s.back) < 0.02); assert.ok(Math.abs((hf.i[2] - hf.i[1]) / 200 - s.fwd) < 0.02);
  assert.ok(JSON.stringify(hf).length < 8000); assert.ok(W.hfOk(hf)); assert.ok(!W.hfOk({ hz: 200, s: [1, 2], i: [0, 5, 1, 1] }));
});
test('measures: 2:1 stroke has the taller, narrower second hump', () => {
  const M = L.measures(stroke(0.6, 0.3, 3).hf);
  assert.ok(M.ratio > 1.8 && M.ratio < 2.2, 'ratio ' + M.ratio); assert.ok(M.peakRatio > 1.3, 'peak ratio ' + M.peakRatio); // the synthetic stroke is a plain sine; real strokes run 2–2.5×
});
test('prescribed keeps your backstroke, times the forward stroke to the target', () => {
  const sh = L.shapeOf([stroke(0.6, 0.3, 3).hf, stroke(0.62, 0.31, 4).hf]); assert.strictEqual(sh.n, 2);
  const slow = stroke(0.6, 0.6, 5).hf, P = L.prescribed(slow, 0.6, 0.3, sh), M = L.measures(slow);
  const hz = slow.hz; assert.ok(Math.abs(P.top / hz - 0.6) < 0.01 && Math.abs((P.hit - P.top) / hz - 0.3) < 0.01);
  const peak = (a, b) => Math.max(...P.v.slice(a, b).map(Math.abs)); assert.ok(peak(P.top, P.hit) > 1.5 * peak(0, P.top), 'prescribed second hump taller');
  assert.ok(M.ratio < 1.2); assert.match(L.verdict(M, 0.6, 0.3), /slow to the ball/);
  const quick = L.measures(stroke(0.9, 0.3, 6).hf); assert.match(L.verdict(quick, 0.9, 0.45), /quick to the ball/);
});

// v334 (Scott, Validate): the raw accelerometer jolt around each stroke, so the impact spike can be timed against video
const V = require('../tempoval.js');
test('jolt: the impact spike sits at the strike and clears the threshold; no ball → no spike', () => {
  const d = T.synth({ strokes: [{ t0: 1.5, back: 0.6, fwd: 0.3, deg: 10 }], dur: 4.5, seed: 3 }), s = T.detect(d.gyro, d.acc)[0], jt = T.jolt(d.acc, s);
  assert.strictEqual(s.src, 'impact'); assert.strictEqual(jt.hz, 400);
  assert.ok(Math.abs(jt.pk - jt.i[2]) <= 1, 'biggest jolt = the strike slot'); assert.ok(jt.j[jt.pk] >= jt.thr, 'spike over the threshold');
  assert.ok(Math.abs((jt.i[1] - jt.i[0]) / 400 - s.back) < 0.006 && Math.abs((jt.i[2] - jt.i[1]) / 400 - s.fwd) < 0.006);
  assert.ok(JSON.stringify(jt).length < 6000, 'small enough to send live');
  const d2 = T.synth({ strokes: [{ t0: 1.5, back: 0.6, fwd: 0.3, deg: 10, hit: false }], dur: 4.5, seed: 4 }), s2 = T.detectMotion(d2.gyro, d2.acc)[0], j2 = T.jolt(d2.acc, s2);
  assert.strictEqual(s2.src, 'peak'); assert.ok(j2.j[j2.pk] < j2.thr, 'no spike over the threshold without a ball');
});
test('Validate page: raw strokes matched by order, times from takeaway, raw CSV with the marks', () => {
  const d = T.synth({ strokes: [{ t0: 1.5, back: 0.6, fwd: 0.3, deg: 10 }], dur: 4.5, seed: 3 }), s = T.detect(d.gyro, d.acc)[0];
  const raw = { sess: 'ts1', n: 1, ph: 'validate', src: s.src, hf: T.hifi(d.gyro, s), jt: T.jolt(d.acc, s) };
  const sess = { sess: 'ts1', strokes: [{ t: 0, b: s.back, f: s.fwd, r: s.ratio, src: s.src }] };
  const R = V.rawOf(sess, [raw, { sess: 'other', n: 1, ph: 'validate' }, { sess: 'ts1', n: 2, ph: 'train' }]);
  assert.strictEqual(R.length, 1); const J = V.joltInfo(R[0]);
  assert.ok(Math.abs(J.top - s.back) < 0.006 && Math.abs(J.hit - (s.back + s.fwd)) < 0.006 && Math.abs(J.pk - J.hit) < 0.006);
  const csv = V.rawCsv(sess, R).split('\n'); assert.strictEqual(csv[0], 'stroke,t_ms,turn_rad_s,jolt_g,mark');
  assert.ok(csv.some((l) => /,start$/.test(l)) && csv.some((l) => /impact \(jolt\) \+ biggest jolt$/.test(l)), 'marks in the CSV');
  assert.match(V.strokeSVG(R[0], { back: 0.6, fwd: 0.31 }), /class="tvm v"/);
});

test('v335: results by label, peak speed, label line', () => {
  const L = [{ id: 'a', lab: { wrist: 'Left', grip: 'Claw' }, strokes: [{ src: 'impact' }, { src: 'peak' }], vres: { n: 2, ok: 2, dj: 4, dn: 2 } },
    { id: 'b', lab: { wrist: 'Right' }, strokes: [{ src: 'impact' }, { src: 'impact' }] }, { id: 'c', strokes: [{ src: 'peak' }] }];
  const G = V.byLabel(L, 'wrist');
  assert.deepStrictEqual(G.map((g) => [g.name, g.n, g.jolt]), [['Left', 2, 1], ['Right', 2, 2], ['Not set', 1, 0]]);
  assert.strictEqual(G[0].vok, 2); assert.strictEqual(G[0].djAvg, 4); assert.strictEqual(V.labelLine(L[0]), 'Left · Claw');
  const d = T.synth({ strokes: [{ t0: 1.5, back: 0.6, fwd: 0.3, deg: 10 }], dur: 4.5, seed: 3 }), s = T.detect(d.gyro, d.acc)[0];
  const P = V.peaks({ src: s.src, hf: T.hifi(d.gyro, s), jt: T.jolt(d.acc, s) });
  assert.ok(P.ratio > 1.3, 'forward peak taller ' + P.ratio); assert.ok(Math.abs(P.vsJolt) < 40, 'fastest point near the jolt ' + P.vsJolt);
});

test('v336: the strike rule – 0.04 g and 6× the noise; a 0.07 g spike on a quiet stroke now counts, quiet strokes still don’t', () => {
  assert.strictEqual(T.C.IMP_MIN_G, 0.04); assert.strictEqual(T.C.IMP_X, 6);
  const quiet = Array.from({ length: 600 }, (_, k) => 6 + (k % 5)); // ~0.006–0.010 g of noise
  const stroke = (pkv) => { const j = quiet.slice(); j[480] = pkv; return { src: 'peak', jt: { hz: 400, j, i: [60, 340, 480, 560], thr: 80, pk: 480 } }; };
  const a = V.recheck(stroke(70)); assert.ok(a.found && a.old, '0.07 g found, flagged as recorded with the old rule'); assert.ok(Math.abs(a.thr - 0.06) < 0.001 || a.thr === 0.04 || a.thr <= 0.06);
  assert.ok(!V.recheck(stroke(30)).found, '0.03 g is not a strike');
  for (let seed = 1; seed <= 6; seed++) { const d = T.synth({ strokes: [{ t0: 1.5, back: 0.6, fwd: 0.3, deg: 10, hit: false }], dur: 4.5, seed }), s = T.detect(d.gyro, d.acc)[0]; if (s) assert.strictEqual(s.src, 'peak', 'no ball stays "fastest point" (seed ' + seed + ')'); }
});

// v339 (Scott): the putt signature, stress-tested – real putts (good or bad tempo) pass, practice strokes are practice, bumps and taps are not putts
function rawStroke(o, seed) {
  const d = T.synth({ strokes: [Object.assign({ t0: 1.5, deg: 10 }, o)], dur: 4.5, seed }), s = (o.hit === false ? T.detectMotion : T.detect)(d.gyro, d.acc)[0]; // v345: no ball = no strike, so only the motion-only detector finds it
  return s && { src: s.src, hf: T.hifi(d.gyro, s), jt: T.jolt(d.acc, s), pl: T.plane(d.gyro, s) };
}
test('signature: a putt passes, bad tempo still passes, no ball = practice stroke', () => {
  const good = V.signature(rawStroke({ back: 0.6, fwd: 0.3 }, 3), null); assert.strictEqual(good.verdict, 'Putt', JSON.stringify(good.checks));
  const one = V.signature(rawStroke({ back: 0.55, fwd: 0.5 }, 5), null); assert.strictEqual(one.verdict, 'Putt', '1:1 still a putt ' + JSON.stringify(one.checks));
  const prac = V.signature(rawStroke({ back: 0.6, fwd: 0.3, hit: false }, 4), null); assert.strictEqual(prac.verdict, 'Practice stroke', JSON.stringify(prac.checks));
  assert.ok(good.checks.find((c) => c.k === 'plane').ok, 'one plane');
});
test('signature: a tap with no stroke, and a movement the watch threw out, are not putts', () => {
  const d = T.synth({ strokes: [], dur: 4, seed: 7 }); const t = 2.0; d.acc.forEach((a) => { if (Math.abs(a.t - t) < 0.0015) a.x += 0.3; });
  const pseudo = { start: t - 0.4, top: t - 0.2, hit: t, finish: t + 0.3 };
  const tap = V.signature({ src: 'none', hf: T.hifi(d.gyro, pseudo), jt: T.jolt(d.acc, pseudo), pl: T.plane(d.gyro, pseudo) }, 'jolt with no stroke');
  assert.strictEqual(tap.verdict, 'Not a putt', JSON.stringify(tap.checks));
  const r = rawStroke({ back: 0.6, fwd: 0.3 }, 3); const walk = V.signature(r, 'not still after'); assert.strictEqual(walk.verdict, 'Not a putt');
});
test('detect() reports what it throws out', () => {
  // the wrist turns one way and stops – a reach, a lift of the putter – no back-and-through
  const gyro = []; for (let i = 0; i < 400; i++) { const t = i / 100, on = t > 1.5 && t < 2.1; gyro.push({ t, x: on ? 1.2 * Math.sin(Math.PI * (t - 1.5) / 0.6) : 0.002, y: 0.001, z: 0 }); }
  const why = []; assert.strictEqual(T.detect(gyro, [], (a, b, w) => why.push(w)).length, 0); assert.deepStrictEqual(why, ['one direction only']);
});
test('filter test: your labels against the filter', () => {
  const r = rawStroke({ back: 0.6, fwd: 0.3 }, 3); r.sess = 'x'; r.n = 1; r.ph = 'validate';
  const FT = V.filterTest([{ sess: 'x', truth: { s0: 'Putt' } }], [r]); assert.deepStrictEqual([FT.right, FT.n, FT.M.Putt.Putt], [1, 1, 1]);
});
test('signature: a fast takeaway and a decelerating forward stroke, hit on the falling side – still a putt, flagged as decelerating', () => {
  const d = T.synth({ strokes: [{ t0: 1.5, back: 0.38, fwd: 0.6, deg: 10, hit: false }], dur: 4.5, seed: 9 });
  const ti = 1.5 + 0.38 + 0.6 * 1.3; d.acc.forEach((a) => { if (Math.abs(a.t - ti) < 0.0015) a.x += 0.2; }); // impact on the falling side of the forward hump, well past its fastest point
  const s = T.detect(d.gyro, d.acc)[0]; assert.ok(s, 'the watch keeps it (ratio ' + (0.38 / 0.48).toFixed(2) + ')'); assert.strictEqual(s.src, 'impact');
  const G = V.signature({ src: s.src, hf: T.hifi(d.gyro, s), jt: T.jolt(d.acc, s), pl: T.plane(d.gyro, s) }, null);
  assert.strictEqual(G.verdict, 'Putt', JSON.stringify(G.checks)); assert.match(G.note, /Decelerating into the ball/);
});

test('v341: a tiny wobble the wrong way at takeaway no longer turns the stroke round ("one direction only" on a real putt)', () => {
  const d = T.synth({ strokes: [{ t0: 1.5, back: 0.7, fwd: 0.35, deg: 9 }], dur: 4.5, seed: 11 });
  // just before takeaway: a little off-axis movement keeps the wrist "turning" while the stroke axis leans slightly the wrong way – the old rule (first few samples) turned the stroke round
  d.gyro.forEach((g) => { if (g.t > 1.44 && g.t < 1.53) { g.x = 0.03; if (g.t < 1.505) g.y = -0.015; } });
  const why = [], s = T.detect(d.gyro, d.acc, (a, b, w) => why.push(w));
  assert.strictEqual(s.length, 1, 'kept as a stroke – thrown out as: ' + why.join(', ')); assert.ok(s[0].back > 0.5 && s[0].back < 0.9, 'back ' + s[0].back);
});

test('v343: Check grade – green 1.9–2.1, amber to 1.8–2.2 or easing off, red beyond or slowing into the ball; the watch uses the same rule', () => {
  const T = require('../tempolive.js'), g = (r, o) => T.grade(Object.assign({ ratio: r, decel: false, peakVsHit: 0 }, o || {}));
  assert.deepStrictEqual([2.0, 1.95, 2.1, 1.84, 2.16, 1.79, 1.74, 2.3].map((r) => g(r).g), [0, 0, 0, 1, 1, 1, 2, 2], 'graded as shown: 1.79 shows 1.8, amber');
  assert.strictEqual(g(2.0, { peakVsHit: -30 }).g, 1); assert.strictEqual(g(2.0, { peakVsHit: -30 }).why, 'Easing off');
  assert.strictEqual(g(2.0, { decel: true }).g, 2); assert.strictEqual(g(1.7).why, 'Slow through');
  assert.ok(require('fs').readFileSync(__dirname + '/../native/watch/StrokewiseWatch/TempoEngine.swift', 'utf8').includes('let r = (ratio * 10).rounded() / 10'), 'watch grades the shown ratio too');
  const sw = require('fs').readFileSync(__dirname + '/../native/watch/StrokewiseWatch/TempoEngine.swift', 'utf8');
  ['if decel { return (2, "Slowing into ball") }', 'if r < 1.8 { return (2, "Slow through") }', 'if r > 2.2 { return (2, "Quick through") }', 'if early { return (1, "Easing off") }',
    'if b > BACK_LIMIT { return (2, "Slow back") }', 'if tour && b > TOUR_HI { return (1, "A bit slow back") }', 'if tour && b < TOUR_LO { return (1, "Quick back") }', 'BACK_LIMIT = 0.80, TOUR_BACK = 0.62, TOUR_FWD = 0.31, TOUR_LO = 0.55, TOUR_HI = 0.75',
    'if r < 1.9 { return (1, "A bit slow through") }', 'if r > 2.1 { return (1, "A bit quick through") }', '< -20', 'sm(end) < 0.85 * pk && ipk < end', 'Int((0.025 / dt).rounded())', 'Int((0.0125 / dt).rounded())'].forEach((x) => assert.ok(sw.includes(x), 'watch rule: ' + x));
});

test('v349 (Scott): My stroke – over 0.80 s back is red whatever the ratio, under it 2:1 as before; Tour stroke – also close to a tour backstroke', () => {
  const g = (b, f, how, o) => { const G = L.grade(Object.assign({ back: b, ratio: b / f, decel: false, peakVsHit: 0 }, o || {}), how); return [G.g, G.why]; };
  assert.deepStrictEqual(g(0.6, 0.3, 'my'), [0, 'Good']); assert.deepStrictEqual(g(0.8, 0.4, 'my'), [0, 'Good'], '0.80 itself is fine');
  assert.deepStrictEqual(g(0.81, 0.405, 'my'), [2, 'Slow back']); assert.deepStrictEqual(g(0.9, 0.3, 'my'), [2, 'Slow back'], 'the backstroke comes first'); assert.deepStrictEqual(g(0.9, 0.45, 'my', { decel: true }), [2, 'Slow back']);
  assert.deepStrictEqual(g(0.6, 0.45, 'my'), [2, 'Slow through']);
  assert.deepStrictEqual(g(0.78, 0.39, 'my'), [0, 'Good']); assert.deepStrictEqual(g(0.78, 0.39, 'tour'), [1, 'A bit slow back']); assert.deepStrictEqual(g(0.5, 0.25, 'tour'), [1, 'Quick back']);
  assert.deepStrictEqual(g(0.62, 0.31, 'tour'), [0, 'Good']); assert.deepStrictEqual(g(0.9, 0.45, 'tour'), [2, 'Slow back']); assert.deepStrictEqual(g(0.78, 0.6, 'tour'), [2, 'Slow through'], 'red before amber');
  assert.deepStrictEqual(L.aim(0.6, 'my'), { b: 0.6, f: 0.3 }); assert.deepStrictEqual(L.aim(0.95, 'my'), { b: 0.8, f: 0.4 }, 'the target stops at the limit'); assert.deepStrictEqual(L.aim(0.95, 'tour'), { b: 0.62, f: 0.31 });
});
// v362 (Scott: the back of the Tour stroke's forward hump was chopped off): the pro-stroke model – areas 1, back peak at 63%, forward peak at
// impact, ≈1.95× the back peak, and the follow-through starts at the impact speed (the old one dropped to 1/1.7 of it at the strike).
test('Tour stroke model: pro-stroke shape, no step at the strike', () => {
  const n = 20000; let a = 0, f = 0, pk = 0, pu = 0;
  for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; a += L.backShape(u) / n; f += L.fwdShape(u) / n; if (L.backShape(u) > pk) { pk = L.backShape(u); pu = u; } }
  assert.ok(Math.abs(a - 1) < 1e-3 && Math.abs(f - 1) < 1e-3, 'areas ' + a + ' ' + f);
  assert.ok(Math.abs(pu - 0.63) < 0.01, 'back peak at ' + pu);
  for (let u = 0; u < 1; u += 0.05) assert.ok(L.fwdShape(u) <= L.fwdShape(1) + 1e-9, 'forward peaks at impact');
  const ratio = L.fwdShape(1) * 2 / pk; assert.ok(ratio > 1.9 && ratio < 2.0, 'peak ratio ' + ratio);
  const { hf } = stroke(0.62, 0.31, 5), p = L.prescribed(hf, 0.62, 0.31), v = p.v.map(Math.abs);
  const at = v[p.hit], after = v[p.hit + 1];
  assert.ok(Math.abs(after - at) / at < 0.03, 'no step at the strike: ' + at + ' → ' + after);
});
// v364 (Scott: an on-time 2.0:1 stroke graded "Slowing into ball"): the impact's spike-then-dip at the strike is not slowing into the ball.
test('decel: the impact spike and dip at the strike is not slowing; a real slow-down before it is', () => {
  const hz = 200, st = 20, top = 146, hit = 210, fin = 330, s = new Array(400).fill(0);
  for (let i = st; i <= top; i++) s[i] = 60 * Math.sin(Math.PI * (i - st) / (top - st));            // back (plus)
  const fwd = (u) => -150 * Math.sin(Math.PI / 2 * u);                                                 // building to the strike
  for (let i = top; i <= hit; i++) s[i] = fwd((i - top) / (hit - top));
  for (let i = hit; i <= fin; i++) s[i] = -150 * (1 - (i - hit) / (fin - hit));
  const imp = s.slice(); imp[hit - 2] = -195; imp[hit - 1] = -170; imp[hit] = -90; imp[hit + 1] = -120;   // the jolt: spike, then dip at the strike
  const M = (arr) => L.measures({ hz, s: arr, i: [st, top, hit, fin] });
  assert.strictEqual(M(imp).decel, false, 'impact ringing is not a decel');
  const dec = s.slice(); for (let i = top; i <= hit; i++) { const u = (i - top) / (hit - top); dec[i] = u < 0.6 ? fwd(u / 0.6) : -150 * (1 - 0.6 * (u - 0.6) / 0.4); }
  assert.strictEqual(M(dec).decel, true, 'peaks 60% of the way down, then slows to the ball');
});

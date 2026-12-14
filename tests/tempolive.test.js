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
  const d2 = T.synth({ strokes: [{ t0: 1.5, back: 0.6, fwd: 0.3, deg: 10, hit: false }], dur: 4.5, seed: 4 }), s2 = T.detect(d2.gyro, d2.acc)[0], j2 = T.jolt(d2.acc, s2);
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

test('v338: video speed measured from the gaps between paired putts; one putt = a guess; a ramp putt is flagged', () => {
  const W = [0, 10, 20, 30].map((t) => ({ t, b: 0.6, f: 0.3, r: 2 })), k = 7.9;
  const X = { vp: {} }; [0, 1, 2].forEach((i) => { const s0 = 5 + W[i].t * k; X.vp[i] = { start: s0, top: s0 + 0.6 * k, hit: s0 + 0.9 * k }; });
  const K = V.stretch(X, W); assert.strictEqual(K.how, 'measured'); assert.ok(Math.abs(K.k - k) < 0.01);
  const v = V.vidOf(X.vp[1], K.k); assert.ok(Math.abs(v.back - 0.6) < 0.002 && Math.abs(v.fwd - 0.3) < 0.002);
  const one = { vp: { 0: X.vp[0] } }; assert.deepStrictEqual(V.stretch(one, W), { k: 8, how: 'guess' });
  X.vp[3] = { start: 5 + 30 * k - 40, top: 0, hit: 1 }; X.vp[3].top = X.vp[3].start + 4; X.vp[3].hit = X.vp[3].start + 6; // a putt in the ramp
  assert.ok(V.pairsOf(X, W).filter((q) => q.out).map((q) => q.wi).includes(3));
  assert.deepStrictEqual(V.stretch({ vspeed: 4, vp: {} }, W), { k: 4, how: 'set' });
});

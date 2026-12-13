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

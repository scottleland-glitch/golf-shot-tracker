// v326 (watch-tempo branch): putting tempo from the watch's motion – native/tempo-core.js (the reference for TempoDetect.swift).
// Run: node --test tests/tempo.test.js     Rewrites tests/fixtures/tempo-vectors.json (the Swift copy checks the same cases).
const test = require('node:test'), assert = require('assert'), fs = require('fs'), path = require('path');
const T = require('../native/tempo-core.js');
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, (m || '') + ' ' + a + ' vs ' + b);
const one = o => { const d = T.synth(o); return T.detect(d.gyro, o && o.acc === false ? null : d.acc); };

test('a 2:1 stroke: back, forward to the strike, ratio and size within a few percent', () => {
  const S = one({ strokes: [{ t0: 1.5, back: 0.64, fwd: 0.32, deg: 12 }] });
  assert.strictEqual(S.length, 1); near(S[0].back, 0.64, 0.04, 'back'); near(S[0].fwd, 0.32, 0.02, 'fwd'); near(S[0].ratio, 2, 0.15, 'ratio'); near(S[0].size, 12, 1, 'size');
  assert.strictEqual(S[0].src, 'impact');
});
test('a 3-footer (a small turn of the wrist) is still found; a quicker 1.5:1 and a slower 2.7:1 read as such', () => {
  near(one({ strokes: [{ t0: 1, back: 0.64, fwd: 0.32, deg: 4 }] })[0].ratio, 2, 0.2, 'small');
  near(one({ strokes: [{ t0: 1, back: 0.5, fwd: 0.33, deg: 8 }] })[0].ratio, 1.5, 0.12, 'quick');
  near(one({ strokes: [{ t0: 1, back: 0.8, fwd: 0.3, deg: 20 }] })[0].ratio, 2.67, 0.2, 'slow');
});
test('no strike in the accelerometer: the fastest point of the forward swing stands in', () => {
  const S = one({ strokes: [{ t0: 1.5, back: 0.64, fwd: 0.32, deg: 12 }], acc: false });
  assert.strictEqual(S[0].src, 'peak'); near(S[0].ratio, 2, 0.2);
});
test('the putt is the last stroke with a strike: practice strokes before it and walking away after it are not', () => {
  let d = T.synth({ strokes: [{ t0: 1, back: 0.5, fwd: 0.3, deg: 8, hit: false }, { t0: 3.2, back: 0.66, fwd: 0.3, deg: 9 }], dur: 6 });
  let S = T.detect(d.gyro, d.acc); assert.strictEqual(S.length, 2); assert.strictEqual(T.pick(S).src, 'impact'); near(T.pick(S).back, 0.66, 0.05);
  d = T.synth({ strokes: [{ t0: 1, back: 0.6, fwd: 0.3, deg: 10 }], walk: [3, 6], dur: 7 });
  S = T.detect(d.gyro, d.acc); near(T.pick(S).back, 0.6, 0.05, 'the putt, not the first arm swing'); assert.strictEqual(T.pick(S).src, 'impact');
});
test('walking alone is never a stroke after the first swing; a stroke still moving at the end of the samples waits', () => {
  const d = T.synth({ strokes: [], walk: [0.5, 6], dur: 6 }); assert.strictEqual(T.detect(d.gyro, d.acc).length, 0);
  const e = T.synth({ strokes: [{ t0: 2.6, back: 0.64, fwd: 0.32, deg: 12 }], dur: 3.3 }); assert.strictEqual(T.detect(e.gyro, e.acc).length, 0, 'not settled yet');
});
test('writes the shared vectors for the Swift copy', () => {
  const cases = [
    { name: 'tour 2:1', o: { strokes: [{ t0: 1.5, back: 0.64, fwd: 0.32, deg: 12 }], dur: 4, ahz: 400 } },
    { name: 'no strike', o: { strokes: [{ t0: 1.5, back: 0.64, fwd: 0.32, deg: 12 }], dur: 4, acc: false } },
    { name: 'practice then putt', o: { strokes: [{ t0: 1, back: 0.5, fwd: 0.3, deg: 8, hit: false }, { t0: 3.2, back: 0.66, fwd: 0.3, deg: 9 }], dur: 5.5, ahz: 400 } }];
  const r4 = v => Math.round(v * 1e4) / 1e4, rs = s => ({ t: s.t, x: r4(s.x), y: r4(s.y), z: r4(s.z) }); // rounded first: both copies read exactly these numbers
  const out = cases.map(c => { const d = T.synth(c.o), G = d.gyro.map(rs), A = c.o.acc === false ? [] : d.acc.map(rs), S = T.detect(G, A.length ? A : null), p = T.pick(S);
    return { name: c.name, gyro: G.map(s => [s.t, s.x, s.y, s.z]), acc: A.map(s => [s.t, s.x, s.y, s.z]), strokes: S, pick: p ? S.indexOf(p) : -1 }; });
  fs.writeFileSync(path.join(__dirname, 'fixtures', 'tempo-vectors.json'), JSON.stringify(out));
  assert.ok(out.every(c => c.strokes.length));
});

// ---- the phone side (native/watch-core.js): the flag goes to the watch, a putt's tempo lands on its row ----
const Core = require('../native/watch-core.js');
test('buildState carries tempo only when it is on (with or without a round)', () => {
  assert.strictEqual(Core.buildState(null, [], { tempo: true }).tempo, true);
  assert.strictEqual(Core.buildState(null, [], {}).tempo, undefined);
});
test('a putt\'s tempo from the watch is kept on the putt\'s row; junk and off-green strokes are not', () => {
  const R = (dist, loc, dir) => ({ dist, loc, dir: dir || '', pen: false });
  const hole = () => ({ par: 3, rows: [R(150, 'tee'), R(20, 'green'), R('', '')] });
  const round = { id: 'r1', holes: [hole()].concat(Array.from({ length: 17 }, () => ({ par: 4, rows: [R(380, 'tee')] }))) };
  const ev = (k, tp, fin) => ({ id: 'e' + Math.random(), seq: 1, t: 0, roundId: 'r1', type: 'shot', hole: 0, k, fin: fin || 'green', dir: 'long', dist: 3, tp });
  round.holes[0].rows = [R(150, 'tee'), R(20, 'green')];
  let res = Core.applyEvent(round, ev(1, JSON.stringify({ b: 0.64, f: 0.32, r: 2.0, sz: 11.9, src: 'impact', n: 3 })));
  assert.ok(res.ok, JSON.stringify(res)); assert.deepStrictEqual(round.holes[0].rows[1].tp, { b: 0.64, f: 0.32, r: 2, sz: 11.9, src: 'impact', n: 3 });
  const r2 = { id: 'r1', holes: round.holes.map((h, i) => i ? h : { par: 3, rows: [R(150, 'tee'), R(20, 'green')] }) };
  Core.applyEvent(r2, ev(1, JSON.stringify({ b: 9, f: 0.3, r: 30 }))); assert.strictEqual(r2.holes[0].rows[1].tp, undefined, 'junk');
  const r3 = { id: 'r1', holes: round.holes.map((h, i) => i ? h : { par: 3, rows: [R(150, 'tee')] }) };
  Core.applyEvent(r3, ev(0, JSON.stringify({ b: 0.64, f: 0.32, r: 2 }))); assert.strictEqual(r3.holes[0].rows[0].tp, undefined, 'a tee shot is not a putt');
});

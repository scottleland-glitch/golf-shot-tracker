// v287: the Tiger 5 (sg.js tiger5Hole / tiger5). Run: node --test tests/tiger5.test.js
// Holes in the shots format: { par, yards, shots: [{ lie, dist }] } – each shot is where the ball ENDED (yards off the green, feet on it).
const test = require('node:test'), assert = require('assert');
const SG = require('../sg.js');
const T = (par, yards, shots) => SG.tiger5Hole(SG.analyzeHole({ par, yards, shots }), par);
const holed = { lie: 'holed', dist: 0 };
const only = (o, k) => { const on = ['par5', 'dbl', 'three', 'u150', 'easy'].filter(x => o[x]); assert.deepStrictEqual(on, k); };

test('par 4 – fairway, green, two putts: clean', () => {
  only(T(4, 400, [{ lie: 'fairway', dist: 140 }, { lie: 'green', dist: 20 }, { lie: 'green', dist: 2 }, holed]), []);
});
test('rule 5: apron 12 ft (4 yd) for par, not down in two → blown easy save only (not also bogey < 150)', () => {
  const o = T(4, 400, [{ lie: 'fairway', dist: 140 }, { lie: 'fairway', dist: 4 }, { lie: 'green', dist: 8 }, { lie: 'green', dist: 2 }, holed]);
  only(o, ['easy']); assert.strictEqual(o.n, 1);
});
test('rule 4: 140 in, missed green, 24 yd pitch, two putts → bogey inside 150 (24 yd is not easy)', () => {
  only(T(4, 400, [{ lie: 'fairway', dist: 140 }, { lie: 'rough', dist: 24 }, { lie: 'green', dist: 15 }, { lie: 'green', dist: 1 }, holed]), ['u150']);
});
test('190 in, missed green, 25 yd, bogey → nothing (never had 150 or less in regulation, 25 yd not easy)', () => {
  only(T(4, 450, [{ lie: 'fairway', dist: 190 }, { lie: 'rough', dist: 25 }, { lie: 'green', dist: 15 }, { lie: 'green', dist: 1 }, holed]), []);
});
test('easy save needs a light lie: deep rough or a bunker at 5 yd is not easy (but the bogey from 140 still counts)', () => {
  only(T(4, 400, [{ lie: 'fairway', dist: 140 }, { lie: 'deep', dist: 5 }, { lie: 'green', dist: 10 }, { lie: 'green', dist: 1 }, holed]), ['u150']);
  only(T(4, 400, [{ lie: 'fairway', dist: 140 }, { lie: 'sand', dist: 5 }, { lie: 'green', dist: 10 }, { lie: 'green', dist: 1 }, holed]), ['u150']);
});
test('easy save is only the shot for par: chipping for birdie on a par 5 and making par is fine', () => {
  only(T(5, 480, [{ lie: 'fairway', dist: 230 }, { lie: 'fairway', dist: 6 }, { lie: 'green', dist: 6 }, holed]), []);
});
test('rule 3 wins over rule 4: 140 on, three putts', () => {
  only(T(4, 400, [{ lie: 'fairway', dist: 140 }, { lie: 'green', dist: 40 }, { lie: 'green', dist: 5 }, { lie: 'green', dist: 1 }, holed]), ['three']);
});
test('one score mistake per hole: par 5 double with a 3-putt = 2 (double + 3-putt; no par-5 bogey or bogey < 150 on top)', () => {
  const o = T(5, 500, [{ lie: 'rough', dist: 260 }, { lie: 'rough', dist: 120 }, { lie: 'rough', dist: 20 }, { lie: 'green', dist: 30 }, { lie: 'green', dist: 6 }, { lie: 'green', dist: 1 }, holed]);
  only(o, ['dbl', 'three']); assert.strictEqual(o.n, 2);
});
test('penalties add nothing: two penalty strokes on a par 4 for a double = 1', () => {
  const o = T(4, 400, [{ lie: 'fairway', dist: 200, pen: 'water' }, { lie: 'fairway', dist: 140, pen: 'water' }, { lie: 'green', dist: 20 }, { lie: 'green', dist: 2 }, holed]);
  assert.strictEqual(o.n, 1); assert.ok(o.dbl);
});
test('par 5 bogey with 150 in, not up and down → 1 (par-5 bogey)', () => {
  only(T(5, 520, [{ lie: 'fairway', dist: 250 }, { lie: 'fairway', dist: 150 }, { lie: 'rough', dist: 20 }, { lie: 'green', dist: 15 }, { lie: 'green', dist: 1 }, holed]), ['par5']);
});
test('punch-out to 140 (out of regulation) then bogey → not a bogey inside 150', () => {
  only(T(4, 420, [{ lie: 'recovery', dist: 280 }, { lie: 'fairway', dist: 140 }, { lie: 'green', dist: 12 }, { lie: 'green', dist: 1 }, holed]), []);
});
test('par 3 at 145, missed green, bogey from 20 yd → bogey inside 150', () => {
  only(T(3, 145, [{ lie: 'rough', dist: 20 }, { lie: 'green', dist: 12 }, { lie: 'green', dist: 1 }, holed]), ['u150']);
});
test('score-only holes: rules 1–3 only; 3-putt only when putts were entered', () => {
  const so = (par, score, putts) => SG.tiger5Hole(SG.analyzeHole({ so: true, finished: true, par, score, putts }), par);
  only(so(5, 7, 3), ['dbl', 'three']); only(so(5, 6, 2), ['par5']); only(so(4, 5, ''), []); only(so(4, 5, 3), ['three']);
});
test('tiger5(round): totals and the holes behind each rule', () => {
  const r = { holes: [
    { par: 4, yards: 400, shots: [{ lie: 'fairway', dist: 140 }, { lie: 'fairway', dist: 4 }, { lie: 'green', dist: 8 }, { lie: 'green', dist: 2 }, holed] },
    { par: 4, yards: 400, shots: [{ lie: 'fairway', dist: 140 }, { lie: 'green', dist: 20 }, { lie: 'green', dist: 2 }, holed] },
    { par: 4, yards: 400, shots: [{ lie: 'fairway', dist: 140 }, { lie: 'green', dist: 40 }, { lie: 'green', dist: 5 }, { lie: 'green', dist: 1 }, holed] }] };
  const t = SG.tiger5(r); assert.strictEqual(t.n, 2); assert.strictEqual(t.holes, 3); assert.deepStrictEqual(t.by.easy, [1]); assert.deepStrictEqual(t.by.three, [3]); assert.ok(t.full);
});

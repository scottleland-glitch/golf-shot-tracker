// v378 (Scott): Putt replay – run: node --test tests/putt-replay.test.js
const test = require('node:test'), assert = require('node:assert');
const SG = require('../sg.js'), R = require('../putt-replay.js'), F = require('./fixtures/report-player.js');
const row = (dist, loc, dir, x) => Object.assign({ dist, loc, dir: dir || '', pen: false }, x || {});
const hole = (P, pin, on) => ({ par: 3, yards: 140, finished: true, pin: pin || '', rows: [row(140, 'tee')].concat(P.map((p, i) => row(p[0], i === P.length - 1 ? 'holed' : 'green', i ? P[i - 1][2] : on || 'short', p[1] ? { rd: p[1] } : {}))) });
const rd = (H, x) => Object.assign({ v: 3, dv: 2, id: 'r', date: '2026-12-20T18:00:00Z', player: 'A', baseline: 'pga', holes: H }, x || {}), build = (H, x) => R.timeline(R.build(rd(H, x), SG, 'pga'));
const near = (a, b, m) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01, m + ' ' + a + ' / ' + b), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
test('pins sit where they were set, in the middle when not; the ball starts on the right side at the right distance', () => {
  const B = build([hole([[20, '', '']], 'backleft', 'short'), hole([[20, '', '']], '', 'right')]).holes;
  assert.ok(B[0].hole[0] < 0 && B[0].hole[1] > 0); assert.deepStrictEqual(B[1].hole, [0, 0]); assert.strictEqual(B[1].pinName, '');
  near(B[0].putts[0].a, [B[0].hole[0], B[0].hole[1] - 20], 'short = in front'); near(B[1].putts[0].a, [20, 0], 'right of the pin');
});
test('a break curves the right way and the green falls that way; no read = straight and flat', () => {
  const mid = (rdv) => { const h = build([hole([[20, rdv, '']])]).holes[0]; return { x: h.putts[0].path[24][0], tilt: h.tilt }; }, l = mid('flat-l'), r = mid('flat-r'), s = mid('up-s'), n = mid('');
  assert.ok(l.x > 0.5, 'breaks left: starts out to the right'); assert.ok(r.x < -0.5); assert.ok(Math.abs(s.x) < 0.01 && Math.abs(n.x) < 0.01);
  assert.ok(l.tilt[0] > 0, 'right side is the high side'); assert.ok(r.tilt[0] < 0); assert.ok(s.tilt[1] > 0, 'uphill = the hole is higher'); assert.deepStrictEqual(n.tilt, [0, 0]);
});
test('every putt of a round ends where it finished; a miss never rolls over the cup; the next putt starts there', () => {
  for (const seed of [97, 5, 41]) F.make({ now: Date.now(), seed, rounds: 4 }).rounds.forEach((q) => { const B = R.timeline(R.build(q, SG, 'scm')), S = SG.summarize(q, 'scm'); assert.strictEqual(B.putts, S.putts); assert.strictEqual(B.holes.length, 18);
    B.holes.forEach((h) => h.putts.forEach((p, k) => { near(p.path[0], p.a, 'start'); near(p.path[48], p.b, 'end'); assert.ok(Math.abs(len(p.b, h.hole) - p.left) < 0.01); if (k) near(p.a, h.putts[k - 1].b, 'chain');
      if (!p.made) assert.ok(Math.min(...p.path.map((c) => len(c, h.hole))) > 0.25, 'over the cup: hole ' + h.no); assert.ok([p.a, p.b].every((c) => Math.hypot(c[0] / (39 * h.scale), c[1] / (48 * h.scale)) < 1), 'on the green'); }));
    assert.ok(B.total > 50 && B.total < 125, 'quick: ' + B.total.toFixed(0) + ' s'); });
});
test('the picture zooms in on the hole after the first putt', () => {
  const h = build([hole([[30, 'up-r', 'long'], [3, '', '']], 'center')]).holes[0], a = R.camAt(h, h.t0, 1.6), b = R.camAt(h, h.putts[0].t1 - 0.2, 1.6), c = R.camAt(h, h.putts[1].t0, 1.6), d = R.camAt(h, h.putts[1].t1, 1.6);
  assert.deepStrictEqual(a, b, 'v379: nothing moves until the first putt has stopped'); assert.deepStrictEqual(R.camAt(h, h.putts[0].t1 + 0.5, 1.6), a, 'and a moment longer'); assert.deepStrictEqual(c, d, 'still for the second putt'); assert.ok(a.span > 80 && c.span < 14);
  let last = null; for (let t = h.z0; t <= h.z1; t += 0.05) { const cam = R.camAt(h, t, 1.6), q = R.proj(h, cam, 390, 624)(0, 0); assert.ok(q[0] > 0 && q[0] < 390 && q[1] > 0 && q[1] < 624, 'the hole stays on screen'); if (last) assert.ok(cam.span <= last + 1e-9, 'only ever closer'); last = cam.span; }
});
test('words: length and read, then the result; holed out from off the green; back nine numbers', () => {
  const B = build([hole([[22, 'up-r', 'longright'], [2, '', '']], 'center'), { par: 3, yards: 140, finished: true, rows: [row(140, 'tee'), row(10, 'rough', 'short', { holeOut: true })] }], { back: true }), h = B.holes[0], p = h.putts;
  assert.deepStrictEqual(R.capAt(h, p[0].t0), ['1 of 2', '22 ft', '', 'uphill, breaks right']); assert.deepStrictEqual(R.capAt(h, p[0].t1)[1], '2 ft long right'); assert.strictEqual(R.capAt(h, p[1].t1)[1], 'Holed 2 ft');
  assert.strictEqual(h.no, 10); assert.match(R.capAt(B.holes[1], B.holes[1].t0)[1], /No putts/); assert.deepStrictEqual([R.sums(B).putts, R.sums(B).best.ft], [2, 2]);
});
test('v379: the distance box is on screen, beside the putt, and never on a line or the hole', () => {
  let n = 0, bad = 0; for (const [W, H] of [[390, 614], [375, 437], [1280, 712]]) F.make({ now: Date.now(), seed: 41, rounds: 2 }).rounds.forEach((q) => R.timeline(R.build(q, SG, 'scm')).holes.forEach((h) => h.putts.forEach((p, i) => { const bw = 130, bh = 44, s = R.spot(h, i, W, H, bw, bh), v = R.views(h, H / W), P = R.proj(h, i ? v.B : v.A, W, H), hit = (c) => c[0] > s.x && c[0] < s.x + bw && c[1] > s.y && c[1] < s.y + bh; n++;
    assert.ok(s.x >= 0 && s.y >= 0 && s.x + bw <= W && s.y + bh <= H); const m = P(...p.path[24]), d = Math.hypot(Math.max(s.x - m[0], 0, m[0] - s.x - bw), Math.max(s.y - m[1], 0, m[1] - s.y - bh)); if (d > 130 || hit(P(...h.hole)) || p.path.some((c) => hit(P(...c)))) bad++; }))); assert.ok(n > 150 && bad === 0, bad + ' of ' + n);
});
test('v380: the ball holds its line, then breaks late; the drops are back at full strength for the last third', () => {
  const h = build([hole([[20, 'flat-l', '']])]).holes[0], p = h.putts[0], c = p.path, turn = (i, j) => Math.abs(Math.atan2(c[j][0] - c[j - 1][0], c[j][1] - c[j - 1][1]) - Math.atan2(c[i + 1][0] - c[i][0], c[i + 1][1] - c[i][1]));
  assert.ok(turn(32, 48) > 1.1 * turn(0, 32), 'more turn in the last third than the first two'); assert.ok(turn(0, 16) < 0.25 * turn(0, 48));
  const at = (s) => { let t = p.t0; while (R.ballAt(p, t)[2] < s) t += 0.005; return R.calm(h, t); }; assert.strictEqual(R.calm(h, p.t0), 1); assert.ok(at(0.35) < 0.5); assert.ok(at(0.72) > 0.99);
});
test('v380: short putts hardly bend, a straight putt is dead straight even when it slides past, and the close-up slope is the second putt\'s', () => {
  const bend = (p) => Math.max(...p.path.map((c) => Math.abs((c[0] - p.a[0]) * (p.b[1] - p.a[1]) - (c[1] - p.a[1]) * (p.b[0] - p.a[0])) / len(p.a, p.b)));
  const h = build([hole([[12, 'down-s', 'long'], [4, 'up-r', 'short'], [1, 'flat-r', '']])]).holes[0], [a, b, c] = h.putts;
  assert.ok(bend(a) < 0.001, 'straight'); assert.ok(bend(b) < 0.06, '4 ft: under an inch off the straight line, ' + bend(b)); assert.ok(bend(c) < 0.01); assert.ok(bend(build([hole([[25, 'flat-l', '']])]).holes[0].putts[0]) > 0.7, 'a long one still breaks');
  assert.ok(Math.abs(h.tilt[0]) < 0.001, 'first putt: straight down'); assert.ok(Math.abs(h.tilt2[0]) > 0.05 && Math.abs(h.tilt2[1]) > 0.05, 'second: uphill and across');
});

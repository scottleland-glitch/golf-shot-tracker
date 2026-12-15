// v345 Trends: a look back – every round, the average of the last 3, and the last 3 against the (up to 10) before. No forecast. Run: node tests/trends.test.js
const test = require('node:test'), assert = require('node:assert');
const TR = require('../trends.js'), SG = require('../sg.js'), M = require('../mygame.js'), PLAN = require('../plan.js');
const now = Date.parse('2026-11-15T12:00:00'), DAY = 864e5, P = (a) => a.map((v, i) => ({ v, avg: v, t: i, id: 'p' + i }));
const FAKE = { summarize: r => ({ holesDone: 18, strokes: r.sc, holes: [{ done: true, shots: [{ sg: r.p, kind: 'putt' }] }] }) }, MY = { SPOKES: [{ k: 'short', test: s => s.kind === 'putt' }] };
const rds = (sc, p) => sc.map((v, i) => ({ id: 'r' + i, date: new Date(now - ((sc.length - i) * 3) * DAY).toISOString(), sc: v, p: p ? p[i] : 0, play: i % 2 ? 'practice' : 'tournament' })); // oldest first
test('look: the last 3 rounds against up to 10 before, real rounds only', () => {
  const L = TR.look(P([99, 80, 81, 79, 80, 81, 79, 80, 81, 79, 80, 75, 76, 74]), true);
  assert.strictEqual(L.n, 14); assert.strictEqual(L.nb, 10, 'the 99 is too far back'); assert.strictEqual(L.now, 75); assert.strictEqual(L.before, 80); assert.strictEqual(L.d, 5); assert.strictEqual(L.dir, 'better', 'a lower score is better');
  assert.strictEqual(TR.look(P([0, 0, 0, 0, -2, -2, -2]), false).dir, 'worse'); assert.strictEqual(TR.look(P([0, 0, 0, 0, 2, 2, 2]), false).dir, 'better');
  const B = TR.look([{ v: 60, avg: 60, base: true }].concat(P([80, 80, 80, 80, 80, 80])), true); assert.strictEqual(B.before, 80, 'the setup baseline is left out'); assert.strictEqual(B.n, 6);
});
test('look: within the usual round-to-round swing = steady', () => {
  assert.strictEqual(TR.look(P([80, 80, 80, 79.5, 79.5, 79.5]), true).dir, 'steady', 'under 0.75 of a shot'); assert.strictEqual(TR.look(P([74, 86, 75, 85, 74, 86, 79, 78, 79]), true).dir, 'steady', 'a wild scorer needs more than 1.3 shots');
});
test('look: no comparison until 3 rounds + 3 before them', () => {
  for (let n = 0; n < 6; n++) { const L = TR.look(P(Array(n).fill(80)), true); assert.strictEqual(L.d, null); assert.strictEqual(L.left, 6 - n); assert.strictEqual(L.dir, ''); } assert.strictEqual(TR.look(P(Array(6).fill(80)), true).d, 0);
});
test('build: line, average and comparison come from the rounds; nothing points past today', () => {
  const T = TR.build(rds([80, 82, 81, 79, 76, 74, 75], [0, 0, 0, 0, -2, -2, -2]), [], FAKE, MY, { now, weeks: 26 }), putt = T.areas.find(a => a.k === 'putt');
  assert.strictEqual(T.total.look.now, 75); assert.strictEqual(T.total.look.before, 80.5); assert.strictEqual(T.total.look.dir, 'better'); assert.strictEqual(T.total.pts[6].avg, 75, 'the line ends on the last 3 rounds');
  assert.ok(Math.abs(T.total.avg - 547 / 7) < 1e-9); assert.strictEqual(putt.look.dir, 'worse'); assert.strictEqual(TR.slipped(T).k, 'putt'); assert.ok(T.total.pts.concat(T.total.pd).every(p => p.t <= now + DAY));
  for (const k of ['fc', 'gamma', 'heading', 'improving', 'test', 'b', 'link']) assert.ok(!(k in T.total) && !(k in putt), 'no forecast field: ' + k);
  assert.strictEqual(T.areas[0].k, 'putt', 'areas without rounds last'); assert.strictEqual(TR.slipped(TR.build([], [], FAKE, MY, { now })), null);
});
test('the practice plan gives an area that slipped 30 % more, from real rounds', () => {
  const plan = (dir) => PLAN.build({ rounds: [], logs: [], SG, MYGAME: M, bl: 'pga', test: null, trends: { areas: [{ k: 'chip', ok: true, look: { dir } }] }, now, tour: null, typical: { weekMin: 200 }, baseline: { sg: { drive: -0.5, irons: -0.5, wedges: -0.5, chip: -0.5, bunker: -0.5, lag: -0.5, short: -0.5 }, share: 1 } });
  const it = (r) => (r.all || r.items || r.list).find((x) => x.k === 'chip'), a = it(plan('steady')), b = it(plan('worse')); assert.ok(b.notes.includes('slipped in your last 3 rounds')); assert.ok(!a.notes.length);
});
test('lessons come through from the log', () => {
  const now = Date.parse('2026-06-24T12:00:00'), W = TR.weekSeries([], [
    { id: 'a', date: '2026-06-22', spoke: 'drive', min: 30, kind: 'lesson', change: 'big', what: 'Grip', coach: 'Jo', lesson: 'L1' }, { id: 'b', date: '2026-06-22', spoke: 'irons', min: 30, kind: 'lesson', change: 'big', what: 'Grip', lesson: 'L1' }], SG, M, { now, weeks: 2 });
  assert.strictEqual(W[1].lessons.length, 2); assert.strictEqual(W[1].lessons[0].coach, 'Jo');
});
test('rounds: each week lists its rounds with course, score and strokes gained per area', () => {
  const now = Date.parse('2026-11-11T12:00:00'), FAKE = { summarize: r => ({ holesDone: 18, strokes: r.sc, holes: [{ done: true, shots: [{ sg: r.p, kind: 'putt' }] }] }) };
  const MY = { SPOKES: [{ k: 'short', test: s => s.kind === 'putt' }] };
  const W = TR.weekSeries([{ id: 'a', date: '2026-11-08T10:00:00', course: 'Paradise Valley', sc: 73, p: 0.5 }, { id: 'b', date: '2026-11-07T10:00:00', course: 'Paradise Valley', sc: 87, p: -1 }], [], FAKE, MY, { now, weeks: 2 });
  assert.deepStrictEqual(W[0].list.map(r => [r.id, r.course, r.score, r.sg.short]), [['b', 'Paradise Valley', 87, -1], ['a', 'Paradise Valley', 73, 0.5]], 'oldest first');
  assert.deepStrictEqual(W[0].score.slice().sort(), [73, 87], 'both scores kept – the week averages 80');
});


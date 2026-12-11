// v305 First-run baseline (baseline.js): the setup answers as a dated record, its estimates, and how Trends and the plan blend it in.
// Run: node tests/baseline.test.js
const test = require('node:test'), assert = require('node:assert');
const BL = require('../baseline.js'), TR = require('../trends.js'), SG = require('../sg.js'), M = require('../mygame.js'), PLAN = require('../plan.js'), ARC = require('./fixtures/arcade-78.js');
const DAY = 864e5, NOW = Date.parse('2026-12-10T12:00:00'), iso = (d) => new Date(NOW - d * DAY).toISOString();
const mem = () => { const o = {}; return { getItem: (k) => (k in o ? o[k] : null), setItem: (k, v) => { o[k] = String(v); }, removeItem: (k) => { delete o[k]; } }; };
const rec8 = () => BL.make({ hcp: 8, sessions: 3, hours: 4, areas: ['range', 'putt', 'chip'], bag: [{ code: 'Driver', cat: 'd', carry: 245, total: 268 }, { code: '7i', carry: 152 }, { code: '9i', carry: '' }] }, NOW - 20 * DAY);

test('a record keeps exactly what was answered, tidied', () => {
  const r = rec8();
  assert.strictEqual(r.hcp, 8); assert.strictEqual(r.noHcp, false); assert.strictEqual(r.date, new Date(NOW - 20 * DAY).toISOString());
  assert.deepStrictEqual(r.practice, { sessions: 3, hours: 4, areas: ['range', 'putt', 'chip'] });
  assert.deepStrictEqual(r.bag, [{ code: 'Driver', cat: 'd', carry: 245, total: 268 }, { code: '7i', carry: 152 }], 'a skipped club (no carry) is left out; total is optional');
  const p = BL.make({ hcp: -2.4 }, NOW); assert.strictEqual(p.hcp, -2.4); assert.strictEqual(BL.hcpText(p.hcp), '+2.4', 'plus handicaps');
  const n = BL.make({ noHcp: true, hcp: 12, score: 95 }, NOW); assert.strictEqual(n.hcp, null, '"not sure" wins over a stray number'); assert.strictEqual(n.score, 95);
});

test('estimates from a handicap (or a usual score)', () => {
  const r = rec8();
  assert.strictEqual(BL.expectedScore(r), 82.8, '72 + 8 + 2 + 0.8');
  const s = BL.sgBySpoke(r, 'scm'), tot = Object.values(s).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(tot + 8.8) < 1e-9, 'vs scratch: 1.1 strokes a handicap shot'); assert.ok(s.irons < s.drive && s.drive < s.short, 'approach loses most, short putts least');
  assert.ok(Math.abs(BL.sgTotal(r, 'pga') - (-13.8)) < 1e-9, 'vs PGA Tour: plus the tour\'s edge over scratch');
  const u = BL.make({ noHcp: true, score: 96 }, NOW); assert.strictEqual(BL.hcpOf(u), 20); assert.strictEqual(BL.expectedScore(u), 96, 'a usual score is used as it is');
  assert.strictEqual(BL.sgBySpoke(BL.make({ noHcp: true }, NOW), 'pga'), null, 'not sure and no score → no strokes estimate');
});

test('practice today → minutes a week by area', () => {
  const m = BL.practiceMin(rec8()), tot = Object.values(m).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(tot - 240) < 1e-9); assert.strictEqual(m.bunker, 0); assert.strictEqual(m.wedges, 0, 'only the areas picked');
  assert.ok(m.drive + m.irons > m.chip, 'the range takes the biggest share');
  const even = BL.practiceMin(BL.make({ hours: 2 }, NOW)); assert.ok(Object.keys(even).every((k) => even[k] > 0), 'nothing picked → a typical split');
});

test('stored per player: the first baseline is kept, updates are dated records', () => {
  const ST = mem(); BL.put(ST, 'Quincy', rec8());
  BL.update(ST, 'quincy', { hcp: 6.5 }, NOW);
  const B = BL.of(ST, 'QUINCY'); assert.strictEqual(B.first.hcp, 8); assert.strictEqual(B.cur.hcp, 6.5); assert.strictEqual(B.hist.length, 2);
  assert.deepStrictEqual(B.cur.practice, B.first.practice, 'an update keeps the other answers');
  const C = BL.compare(B.first, B.cur); assert.deepStrictEqual(C.map((c) => [c.label, c.from, c.to, c.better]), [['Handicap', '8', '6.5', true]]);
  BL.rename(ST, 'Quincy', 'Q'); assert.ok(BL.current(ST, 'q')); assert.strictEqual(BL.current(ST, 'quincy'), null);
});

test('Trends start from the baseline on day one, and real rounds take over', () => {
  const r = rec8(), base = { data: BL.forTrends(r, 'pga'), BL };
  const T0 = TR.build([], [], SG, M, { now: NOW, bl: 'pga', weeks: 26 }); assert.strictEqual(T0.total.ok, false, 'without a baseline: nothing yet');
  const T = TR.build([], [], SG, M, { now: NOW, bl: 'pga', weeks: 26, baseline: base });
  assert.ok(T.total.ok); assert.strictEqual(T.total.pts.length, 1); assert.ok(T.total.pts[0].base); assert.strictEqual(Math.round(T.total.fc[2] * 10) / 10, 82.8);
  assert.ok(T.areas.every((a) => a.ok), 'every area has a line'); assert.ok(T.total.normX > 0, 'the normal week comes from the baseline practice');
  // one round: pulled toward the baseline, not taken as gospel
  const R1 = [Object.assign(ARC.round(), { id: 'r1', date: iso(5) })], S1 = SG.summarize(R1[0]).strokes;
  const T1 = TR.build(R1, [], SG, M, { now: NOW, bl: 'pga', weeks: 26, baseline: base }), p1 = T1.total.pts.filter((p) => !p.base);
  assert.strictEqual(p1.length, 1); const want = (S1 + 2.5 * 82.8) / 3.5; assert.ok(Math.abs(p1[0].avg - want) < 1e-9, 'one round counts 1, the baseline 2.5');
  // six rounds: the baseline is gone
  const R6 = [30, 25, 20, 15, 10, 5].map((d, i) => Object.assign(ARC.round(), { id: 'q' + i, date: iso(d) }));
  const T6 = TR.build(R6, [], SG, M, { now: NOW, bl: 'pga', weeks: 26, baseline: base }), last = T6.total.pts[T6.total.pts.length - 1];
  assert.strictEqual(last.bw, 0); assert.ok(Math.abs(last.avg - last.raw) < 1e-9);
  assert.strictEqual(BL.weight(0), 3); assert.strictEqual(BL.weight(3), 1.5); assert.strictEqual(BL.weight(6), 0);
});

test('the practice plan starts from the baseline\'s weak areas', () => {
  const r = BL.make({ hcp: 15, hours: 3 }, NOW), ctx = { rounds: [], logs: [], SG, MYGAME: M, bl: 'pga', test: null, trends: null, now: NOW, tour: null, typical: { weekMin: 180 } };
  const P0 = PLAN.build(ctx), P = PLAN.build(Object.assign({}, ctx, { baseline: { sg: BL.sgBySpoke(r, 'pga'), share: BL.planShare(0) } }));
  assert.ok(P.areas.irons.lost > 0 && P0.areas.irons.lost === 0, 'needs from the handicap before any round');
  assert.ok(P.areas.irons.lost > P.areas.bunker.lost); assert.strictEqual(P.budget, 180, 'the week from the setup answers');
  assert.strictEqual(BL.planShare(6), 0);
});

// v307 (Scott): My Game's spider and the practice spider start from the baseline too
test('My Game spider: the baseline is a starting-point shape that fades by round 6', () => {
  const r = rec8(), sg = BL.sgBySpoke(r, 'scm');
  const S = M.startShape(sg, BL.weight(0) / BL.CFG.W0);
  assert.strictEqual(S.spokes.length, M.SPOKES.length); assert.strictEqual(S.op, 1); assert.ok(S.spokes.every((s) => s.value < 0), 'every skill a little behind scratch');
  assert.ok(M.startShape(sg, BL.weight(3) / BL.CFG.W0).op < 1, 'fading after 3 rounds'); assert.strictEqual(M.startShape(sg, BL.weight(6) / BL.CFG.W0), null, 'gone at round 6');
  assert.strictEqual(M.startShape(null, 1), null, 'no handicap estimate → no shape');
  const empty = M.build([], SG, { period: '3m', baseline: 'scm' }), svg = M.radarSVG(empty.cur, null, { start: S });
  assert.match(svg, /class="rstart"/); assert.match(svg, /start -/, 'each skill labelled with its starting estimate'); assert.doesNotMatch(svg, /no shots yet/);
  assert.doesNotMatch(M.radarSVG(empty.cur, null, {}), /rstart/, 'nothing without a baseline');
});

test('practice spider: the typical week splits like what they said they practise', () => {
  const split = BL.practiceMin(rec8()), now = NOW, typ = { weekMin: 240, set: new Date(now).toISOString().slice(0, 10), split };
  const W = M.practiceWindows([], { bl: 'scm', typical: typ, now }), m30 = W[1].cur;
  assert.ok(m30.wk > 225 && m30.wk <= 240, '30 days filled at the typical week (up to today)'); assert.ok(m30.spokes.find((s) => s.k === 'bunker').wk < 0.01 && m30.spokes.find((s) => s.k === 'wedges').wk < 0.01, 'nothing in skills they don\'t practise');
  assert.ok(m30.spokes.find((s) => s.k === 'chip').wk > 10);
  const even = M.practiceWindows([], { bl: 'scm', typical: { weekMin: 240, set: typ.set }, now })[1].cur;
  assert.ok(even.spokes.find((s) => s.k === 'bunker').wk > 0, 'no split saved (older typical weeks) → benchmark split as before');
  assert.strictEqual(W[0].cur.wk, 0, 'this week stays real logs only');
});

// v325: Putting analysis (putting.js) – Scott's rules: a breaking miss that stops within ~1 ft past is the line, 3 ft+ past is speed;
// straight putts decide read vs start line; downhill long + uphill short = same speed for every slope. Run: node --test tests/putting.test.js
const test = require('node:test'), assert = require('assert');
const SG = require('../sg.js'), PUTT = require('../putting.js');

// one par 3 per spec: putts = [[ft, read, where it finished], ...]; the last one is holed
const R = (dist, loc, dir, rd) => Object.assign({ dist, loc, dir: dir || '', pen: false }, rd ? { rd } : {});
function hole(putts) {
  const rows = [R(140, 'tee')];
  putts.forEach((p, i) => rows.push(R(p[0], i === putts.length - 1 ? 'holed' : 'green', i ? putts[i - 1][2] : '', p[1])));
  return { par: 3, yards: 140, finished: true, rows };
}
function round(id, holes) { return { id, date: '2026-12-0' + (id.length % 9 + 1) + 'T17:00:00Z', player: 'Q', baseline: 'pga', holes: holes.map(hole) }; }
const run = rounds => PUTT.analyse(PUTT.collect(rounds, SG, 'pga'), SG, 'pga');
const times = (n, f) => Array.from({ length: n }, (_, i) => f(i));

test('pace: within 18 in past or beside = line, 2 ft past = firm, 3 ft+ past or short = speed', () => {
  const p = (endFt, dir) => PUTT.pace({ made: false, endFt, dir }).k;
  assert.deepStrictEqual([p(1, 'long'), p(2, 'long'), p(3, 'long'), p(8, 'longleft'), p(2, 'short'), p(1, 'left'), p(4, 'right'), p(2, '')],
    ['dead', 'firm', 'hot', 'hot', 'short', 'dead', 'wide', 'nodir']);
  assert.strictEqual(PUTT.pace({ made: true }).k, 'holed');
});

test('high / low side: breaks right and finishes right = low (under-read)', () => {
  assert.strictEqual(PUTT.highLow({ brk: 'r', dir: 'right' }), 'low');
  assert.strictEqual(PUTT.highLow({ brk: 'r', dir: 'longleft' }), 'high');
  assert.strictEqual(PUTT.highLow({ brk: 'l', dir: 'left' }), 'low');
  assert.strictEqual(PUTT.highLow({ brk: 's', dir: 'left' }), '');
});

test('straight 3–5 footers go in, breaking misses stop a foot past on the low side → green reading', () => {
  const holes = [].concat(
    times(10, i => [[4 + (i % 2), 'flat-s', '']]), // straight 4–5 ft, all made
    times(6, () => [[6, 'flat-r', 'right'], [1, '', '']]), // breaking, finished 1 ft right (low side), pace right
    times(2, () => [[7, 'flat-l', 'long'], [1, '', '']]));
  const A = run([round('a', holes)]);
  assert.strictEqual(A.start.status, 'good');
  assert.strictEqual(A.breaking.cause, 'read');
  assert.strictEqual(A.breaking.side, 'low');
  const f = A.findings.find(x => x.k === 'breaking'); assert.match(f.title, /green reading/); assert.match(f.text, /low side – play more break/);
});

test('straight putts miss too → the breaking misses are start line, not the read', () => {
  const holes = [].concat(
    times(4, () => [[4, 'flat-s', '']]), times(5, i => [[5, 'flat-s', i % 2 ? 'left' : 'longleft'], [1, '', '']]),
    times(6, () => [[6, 'flat-r', 'long'], [1, '', '']]));
  const A = run([round('b', holes)]);
  assert.strictEqual(A.start.status, 'poor');
  assert.strictEqual(A.start.lean, 'left');
  assert.strictEqual(A.breaking.cause, 'start');
  assert.ok(A.findings.some(x => x.k === 'start' && x.sev === 2));
});

test('breaking misses finishing 3 ft+ past → speed, whatever the straight putts do', () => {
  const holes = [].concat(times(8, () => [[4, 'flat-s', '']]), times(5, () => [[8, 'down-r', 'long'], [4, '', '']]), [[[8, 'up-l', 'long'], [1, '', '']]]);
  const A = run([round('c', holes)]);
  assert.strictEqual(A.breaking.cause, 'speed-long');
  assert.strictEqual(A.breaking.counts.hot, 5);
});

test('downhill putts 6–8 ft past and uphill 6–8 ft short → "same speed uphill and downhill"', () => {
  const holes = [].concat(times(5, i => [[25, 'down-s', 'long'], [6 + (i % 3), '', '']]), times(5, i => [[25, 'up-s', 'short'], [6 + (i % 3), '', '']]),
    times(4, () => [[25, 'flat-s', 'long'], [1, '', '']]));
  const A = run([round('d', holes)]);
  const [up, flat, dn] = A.speed;
  assert.strictEqual(dn.issue, 'long'); assert.strictEqual(up.issue, 'short'); assert.strictEqual(flat.issue, 'ok');
  assert.ok(dn.avg >= 6 && up.avg <= -6);
  assert.strictEqual(A.sameSpeed, true);
  assert.strictEqual(A.findings[0].k, 'slope');
  assert.strictEqual(A.lag.n, 14); assert.strictEqual(A.lag.three, 0);
});

test('no read entered: no verdict on breaking putts, coverage says so; strokes still add up by distance', () => {
  const A = run([round('e', times(18, i => [[10 + i, '', 'long'], [2, '', '']]))]);
  assert.strictEqual(A.breaking.cause, 'few'); assert.strictEqual(A.start.status, 'few');
  assert.strictEqual(A.coverage.read, 0);
  const sum = A.bands.reduce((t, b) => t + b.perRound, 0); assert.ok(Math.abs(sum - A.sgRound) < 1e-9);
  assert.strictEqual(A.puttsRound, 36);
});

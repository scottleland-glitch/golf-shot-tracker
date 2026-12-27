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

test('pace: under 15 ft within 18 in long or beside = line, longer or short = speed', () => {
  const p = (endFt, dir) => PUTT.pace({ made: false, endFt, dir }).k;
  assert.deepStrictEqual([p(1, 'long'), p(2, 'long'), p(3, 'long'), p(8, 'longleft'), p(2, 'short'), p(1, 'left'), p(4, 'right'), p(2, '')],
    ['dead', 'hot', 'hot', 'hot', 'short', 'dead', 'wide', 'nodir']);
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

// ---- v325 cause checks: why the speed is off ----
const runO = (rounds, opts) => PUTT.analyse(PUTT.collect(rounds, SG, 'pga'), SG, 'pga', opts);
const tour = (id, holes) => Object.assign(round(id, holes), { play: 'tournament' }), prac = (id, holes) => Object.assign(round(id, holes), { play: 'practice' });

test('the reverse: downhill short, uphill long, flat fine → over-reading the slope (not "same speed")', () => {
  const holes = [].concat(times(5, i => [[20, 'down-s', 'short'], [5 + (i % 2), '', '']]), times(5, i => [[20, 'up-s', 'long'], [5 + (i % 2), '', '']]), times(5, () => [[20, 'flat-s', 'long'], [1, '', '']]));
  const A = runO([round('f', holes)], { ladder: { flat: 8, up: 8, down: 7 } });
  assert.strictEqual(A.overRead, true); assert.strictEqual(A.sameSpeed, false);
  assert.strictEqual(A.findings[0].title, 'Over-adjusting for slope');
  const c = A.causes.list.find(x => x.k === 'overread'); assert.strictEqual(c.conf, 'likely'); assert.match(c.ev[1], /speed ladder is even/);
});

test('pressure: fine in practice rounds, 5 ft+ off in tournaments, ladder fine → likely pressure', () => {
  const ok = times(9, i => [[20, 'down-s', i % 2 ? 'long' : 'short'], [1, '', '']]), bad = times(9, () => [[20, 'down-s', 'long'], [6, '', '']]);
  const A = runO([prac('p1', ok), tour('t1', bad)], { ladder: { flat: 8, up: 7, down: 8 } });
  const c = A.causes.list.find(x => x.k === 'pressure');
  assert.ok(c, 'pressure named'); assert.strictEqual(c.conf, 'likely'); assert.match(c.ev[0], /in tournaments vs/);
});

test('not scaling: past from 8–15 ft, short from 25 ft+, and downhill long / uphill short → "Not scaling the stroke", likely', () => {
  const holes = [].concat(times(6, i => [[10 + (i % 3), 'flat-s', 'long'], [3, '', '']]), times(6, i => [[30 + i, 'flat-s', 'short'], [7, '', '']]),
    times(5, () => [[20, 'down-s', 'long'], [6, '', '']]), times(5, () => [[20, 'up-s', 'short'], [6, '', '']]));
  const A = runO([round('j', holes)]);
  const c = A.causes.list.find(x => x.k === 'scaling'); assert.ok(c, 'scaling named'); assert.strictEqual(c.conf, 'likely');
  assert.match(c.ev[0], /ft long; from 25 ft\+ they finish .* ft short/); assert.match(c.ev[1], /one stroke size/);
  assert.ok(!A.causes.list.some(x => x.k === 'consistency'), 'a pattern is not "scatter"');
});

test('green speed: short at one course, long at another, steady short overall → green-speed calibration', () => {
  const short = times(8, i => [[16 + i, 'flat-s', 'short'], [Math.round((16 + i) * 0.3), '', '']]), long = times(6, i => [[16 + i, 'flat-s', 'long'], [2, '', '']]);
  const A = runO([Object.assign(round('k1', short), { course: 'Lakeridge' }), Object.assign(round('k2', long), { course: 'Hidden Valley' })]);
  assert.strictEqual(A.lag.lean, 'short');
  const c = A.causes.list.find(x => x.k === 'greens'); assert.ok(c, 'green speed named');
  assert.match(c.ev[0], /Short at Lakeridge .* at Hidden Valley/);
});

test('green speed: worst on holes 1–3, settles after', () => {
  const holes = times(18, i => i < 3 ? [[20, 'down-s', 'long'], [11, '', '']] : [[20, 'down-s', i % 2 ? 'long' : 'short'], [3, '', '']]);
  const A = runO([round('l', holes), round('l2', holes)]);
  const c = A.causes.list.find(x => x.k === 'greens'); assert.ok(c); assert.match(c.ev.join(' '), /Holes 1–3 miss by/);
});

test('consistency: misses scatter short and long with no lean → strike or tempo', () => {
  const sc = times(14, i => [[10 + i * 2, 'flat-s', i % 2 ? 'long' : 'short'], [Math.round((10 + i * 2) * 0.45), '', '']])
    .concat(times(5, i => [[20, 'down-s', i % 2 ? 'long' : 'short'], [9, '', '']]), times(5, () => [[20, 'up-s', 'long'], [8, '', '']]));
  const A = runO([round('m', sc)]);
  const c = A.causes.list.find(x => x.k === 'consistency'); assert.ok(c, 'consistency named'); assert.match(c.name, /strike or tempo/);
  assert.match(c.ev[1], /short and .* long – both ways/);
});

test('a speed problem with nothing to separate the causes says so and names the test', () => {
  const A = runO([round('i', times(5, () => [[20, 'down-s', 'long'], [5, '', '']]))]);
  assert.strictEqual(A.causes.problem, true); assert.strictEqual(A.causes.list.length, 0);
  assert.match(A.causes.unclear, /speed ladder/);
  assert.ok(A.causes.notes.some(n => /Pressure needs/.test(n)));
});

test('3–8 ft putts that die short: counted per range and flagged', () => {
  const A = run([round('n', [].concat(times(6, () => [[5, 'flat-s', 'short'], [1, '', '']]), times(2, () => [[6, 'flat-s', 'long'], [1, '', '']]), times(6, () => [[4, 'flat-s', '']])))]);
  const G = A.ranges.find(g => g.id === 'short'); assert.deepStrictEqual([G.n, G.misses, G.short], [14, 8, 6]);
  const f = A.findings.find(x => x.k === 'shortpace'); assert.ok(f); assert.strictEqual(f.sev, 2); assert.match(f.text, /6 of 8 missed putts from 4–8 ft never reached the hole/);
});

// ---- v325: the practice plan uses the Putting findings (not green reading) ----
const PLAN = require('../plan.js'), MY = require('../mygame.js'), DR = require('../drills.js');
const planOf = rounds => PLAN.roundFindings && PLAN.build({ rounds, logs: [], SG, MYGAME: MY, bl: 'pga', test: null, trends: null, now: Date.parse('2026-12-12T12:00:00Z'), tour: null, typical: { weekMin: 300 }, PUTT });
const fItems = P => [].concat(P.items || [], P.done || [], P.list || []).filter(x => x && x.focus);

test('plan: "not scaling the stroke" becomes a lag item with a speed drill', () => {
  const holes = [].concat(times(6, i => [[10 + (i % 3), 'flat-s', 'long'], [3, '', '']]), times(6, i => [[30 + i, 'flat-s', 'short'], [7, '', '']]),
    times(5, () => [[20, 'down-s', 'long'], [6, '', '']]), times(5, () => [[20, 'up-s', 'short'], [6, '', '']]));
  const F = {}; const P = planOf([round('pj', holes)]);
  const it = fItems(P).find(x => x.k === 'lag'); assert.ok(it, 'a lag item'); assert.strictEqual(it.focus, 'Speed – scale the stroke to the distance'); assert.match(it.source || '', /Putting analysis/);
  assert.strictEqual(DR.catsFor(it)[0], 'speed');
});

test('plan: 3–8 ft putts dying short → "Short putts – finish them long" (not start line); the new green-reading finding never becomes an item', () => {
  const holes = [].concat(times(7, () => [[5, 'flat-s', 'short'], [1, '', '']]), times(2, () => [[6, 'flat-s', 'long'], [1, '', '']]), times(9, () => [[4, 'flat-s', '']]));
  const P = planOf([round('pk', holes)]), L = fItems(P);
  const it = L.find(x => x.k === 'short'); assert.ok(it); assert.strictEqual(it.focus, 'Short putts – finish them long');
  assert.ok(!L.some(x => /green reading/i.test(x.focus)));
});

test('v331: speed range counts – holed, missed beside the hole, and putts the chart leaves out', () => {
  // 10 ft putts: 2 holed, 1 missed left (beside), 1 missed 1 ft long, 1 with no slope entered, 1 miss with no direction
  const A = run([round('a', [
    [[10, 'up-s', '']], [[10, 'flat-s', '']],
    [[10, 'flat-s', 'left'], [1, 'flat-s', '']],
    [[10, 'down-s', 'long'], [1, 'down-s', '']],
    [[10, '', '']],
    [[10, 'up-s', ''], [3, 'up-s', '']]])]);
  const G = A.ranges.filter((g) => g.id === 'make')[0];
  assert.strictEqual(G.holed, 3); assert.strictEqual(G.side, 1); assert.strictEqual(G.noDir, 1); assert.strictEqual(G.rows[3].name, 'No slope'); assert.strictEqual(G.rows[3].n, 1);
  assert.strictEqual(G.n, 5, 'on the chart: 3 holed (one with no slope) + beside + long');
});

test('v332: the 3–5 ft tile counts every putt from 3–5 ft, not just straight ones with the read entered', () => {
  const A = run([round('b', [[[4, 'flat-s', '']], [[4, 'up-l', 'left'], [1, 'up-l', '']], [[5, '', 'short'], [1, '', '']], [[3, '', '']]])]);
  assert.deepStrictEqual([A.made35.made, A.made35.n], [2, 4]); assert.strictEqual(A.start.short35.n, 1, 'straight-only figure unchanged');
});

test('v337: there is always one thing going well – and only a true one', () => {
  const A = run([round('g', [[[4, 'flat-s', '']], [[3, 'up-l', '']], [[5, 'down-r', '']], [[4, 'flat-l', '']], [[3, 'flat-s', 'left'], [1, 'flat-s', '']], [[12, 'up-s', 'short'], [2, 'up-s', 'short'], [1, 'up-s', '']]])]);
  const pos = A.findings.filter((f) => f.sev === 0);
  assert.strictEqual(pos.length, 1, 'one positive'); assert.strictEqual(pos[0].k, 'good-band'); assert.match(pos[0].text, /^You gain [\d.]+ strokes a round from 4–8 ft \(3 putts\)/); // v389: 4–8 ft is its own group (three of three made)
});

test('v342: 1–3 ft range of its own; misses split short / hole high / long with the 3-putts each led to', () => {
  const A = run([round('c', [
    [[20, 'flat-s', 'short'], [5, 'flat-s', 'long'], [1, 'flat-s', '']], // 3-putt from a short miss
    [[20, 'up-s', 'long'], [4, 'up-s', 'short'], [2, 'up-s', '']],       // 3-putt from a long miss
    [[20, 'down-s', 'left'], [1, 'down-s', '']],                         // hole high, 2-putt
    [[20, 'flat-s', 'short'], [2, 'flat-s', '']],                        // short, 2-putt
    [[20, 'flat-s', '']], [[3, 'flat-s', '']], [[2, 'flat-s', '']]])]);
  assert.deepStrictEqual(A.ranges.map((g) => g.name), ['1–3 ft', '4–8 ft', '9–15 ft', '16–29 ft', '30 ft+']);
  const tap = A.ranges.find((g) => g.id === 'tap'); assert.strictEqual(tap.n, 6, 'the 3 ft and 2 ft first putts and the four short second and third putts');
  const G = A.ranges.find((g) => g.id === 'mid');
  assert.deepStrictEqual(G.split, { short: 2, high: 1, long: 1, t3: 2, t3Short: 1, t3High: 0, t3Long: 1 });
  assert.strictEqual(G.misses, G.split.short + G.split.high + G.split.long);
  const S = A.ranges.find((g) => g.id === 'short'); assert.strictEqual(S.split.t3, 0, 'a second putt is never counted as the 3-putt');
});

test('v352: stroke ratio by slope – putts with tempo by distance group and slope, graded as shown (1.9–2.1 green, 1.8–2.2 amber)', () => {
  const rd = round('r', [[[20, 'up-s', 'short'], [3, 'up-s', '']], [[22, 'down-s', 'long'], [2, 'down-s', '']], [[18, 'down-s', 'short'], [2, 'down-s', '']],
    [[25, 'down-s', 'left'], [1, 'down-s', '']], [[16, 'flat-s', '']], [[19, 'up-s', '']]]);
  const tps = [2.04, 1.7, 1.76, 1.79, 2.15, 1.95]; // first putt of each hole
  rd.holes.forEach((h, i) => { h.rows[1].tp = { r: tps[i], b: 0.7, f: 0.7 / tps[i] }; });
  const A = run([rd]), G = A.ratio.find((g) => g.id === 'mid');
  assert.strictEqual(G.n, 6); assert.strictEqual(G.noTempo, 0);
  const row = (id) => G.rows.find((x) => x.id === id);
  assert.deepStrictEqual([row('up').n, row('flat').n, row('down').n], [2, 1, 3]);
  assert.deepStrictEqual(row('down').pts.map((p) => p.g), [2, 1, 1], '1.70 red, 1.76 → 1.8 amber, 1.79 → 1.8 amber');
  assert.strictEqual(G.green, 2); assert.strictEqual(G.worst.id, 'down', 'downhill averages 1.75 – the row to fix');
  const S = A.ratio.find((g) => g.id === 'tap'); assert.strictEqual(S.n, 0); assert.ok(S.noTempo > 0, 'the short second putts had no tempo');
  assert.deepStrictEqual([1.95, 2.1, 1.84, 2.16, 1.74].map(PUTT.ratioGrade), [0, 0, 1, 1, 2]);
});

test('v375: the speed chart reaches the longest miss, never tighter than the green zone', () => {
  const A = run([round('s', [[[22, 'up-s', 'short'], [3, '', '']], [[22, 'flat-s', 'left'], [1, '', '']], [[10, 'up-s', 'short'], [1, '', '']], [[40, 'down-s', 'long'], [14, '', '']]])]), g = (id) => PUTT.chartMax(A.ranges.find((x) => x.id === id));
  assert.deepStrictEqual([g('mid'), g('make'), g('lag'), g('short')], [3, 2, 14, 2]);
});

test('v376 (Scott): good speed by length – 8 ft and in, 9–15 ft, 16–29 ft, 30 ft+; inside it a miss is left / right, still drawn where it stopped', () => {
  const k = (ft, dir, endFt) => PUTT.pace({ made: false, ft, dir, endFt });
  assert.deepStrictEqual([PUTT.zoneFor(8), PUTT.zoneFor(9)], [[0, 1], [0, 1.5]]); assert.strictEqual(k(8, 'long', 1).k, 'dead'); assert.strictEqual(k(8, 'long', 1.5).k, 'hot'); assert.strictEqual(k(9, 'long', 1.5).k, 'dead');
  assert.deepStrictEqual(k(10, 'longright', 1), { k: 'dead', signed: 1 }); assert.deepStrictEqual(k(15, 'longleft', 2), { k: 'hot', signed: 2 }); assert.strictEqual(k(15, 'short', 1).k, 'short');
  assert.deepStrictEqual(k(16, 'longright', 2), { k: 'dead', signed: 2 }); assert.strictEqual(k(16, 'long', 3).k, 'hot'); assert.deepStrictEqual(k(29, 'shortleft', 1), { k: 'dead', signed: -1 }); assert.strictEqual(k(29, 'short', 2).k, 'short');
  assert.strictEqual(k(30, 'long', 3).k, 'dead'); assert.strictEqual(k(30, 'short', 3).k, 'dead'); assert.strictEqual(k(40, 'long', 4).k, 'hot');
  // sg.js (putt miss map, plan, takeaway) and putting.js use the same zones
  for (let ft = 1; ft <= 60; ft++) for (const d of ['short', 'shortleft', 'long', 'longright', 'left']) for (let e = 1; e <= 5; e++) assert.strictEqual(SG.puttGood(ft, d, e), !['hot', 'short'].includes(k(ft, d, e).k), [ft, d, e].join(' '));
  const A = run([round('z', [[[20, 'up-r', 'longright'], [2, '', '']], [[20, 'up-r', 'longleft'], [1, '', '']], [[20, 'up-r', 'long'], [4, '', '']], [[15, 'up-r', 'longright'], [1, '', '']], [[10, 'up-r', 'longright'], [2, '', '']], [[10, 'up-r', 'short'], [1, '', '']]])]);
  const mid = A.ranges.find((g) => g.id === 'mid'), make = A.ranges.find((g) => g.id === 'make');
  assert.deepStrictEqual([mid.n, mid.split.short, mid.split.high, mid.split.long, mid.inZone], [3, 0, 2, 1, 2]); assert.deepStrictEqual(mid.rows[0].pts.map((p) => p.signed), [2, 1, 4]);
  assert.deepStrictEqual([make.n, make.split.short, make.split.high, make.split.long, make.inZone], [3, 1, 1, 1, 1]);
});
test('v376: the Lag putts card – inside 3 ft from 20 ft+, misses with good speed by side, too short / too long', () => {
  const A = run([round('l', [].concat(times(4, () => [[22, 'down-r', 'left'], [1, '', '']]), times(2, () => [[32, 'up-l', 'longright'], [3, '', '']]), [[[24, 'flat-l', 'right'], [4, '', '']]]))]);
  assert.deepStrictEqual([A.lag.n, A.lag.in3, A.lag.short, A.lag.long, A.lag.lean, A.lag.nearLeft, A.lag.nearRight], [7, 6, 0, 0, '', 4, 3]); assert.ok(!A.findings.some((f) => f.k === 'lag'));
  const C = run([round('o', times(5, () => [[30, 'down-s', 'long'], [5, '', '']]))]), f = C.findings.find((x) => x.k === 'lag');
  assert.strictEqual(C.lag.lean, 'long'); assert.match(f.text, /5 of 5 speed misses were long/); assert.strictEqual(C.speed[2].issue, 'long');
});

test('v377: a putt entered with Tap-in is left off the speed chart, but still counts as a putt', () => {
  const rd = round('t', [[[20, 'up-s', 'long'], [1, '', '']], [[20, 'up-s', 'long'], [1, '', '']], [[3, 'flat-s', '']]]); rd.holes[0].rows[2].tap = 1;
  const A = run([rd]), tap = A.ranges.find((g) => g.id === 'tap'); assert.strictEqual(A.putts, 5); assert.strictEqual(tap.n, 2, 'the typed 1 ft putt and the 3-footer');
  rd.holes[0].rows[2].dist = 2; assert.strictEqual(run([rd]).ranges.find((g) => g.id === 'tap').n, 3, 'changed to 2 ft afterwards: no longer a tap-in');
});

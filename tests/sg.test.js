// Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert');
const SG = require('../sg.js');
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} != ${b}`);

test('baseline table lookups (Broadie)', () => {
  near(SG.expected('tee', 400), 3.99, 'tee 400');
  near(SG.expected('fairway', 100), 2.80, 'fw 100');
  near(SG.expected('rough', 150), (3.15 + 3.23) / 2, 'rough 150 interpolated');
  near(SG.expected('sand', 20), 2.53, 'sand 20');
  near(SG.expected('green', 10), 1.61, 'putt 10ft');
  near(SG.expected('green', 3), 1.04, 'putt 3ft');
  near(SG.expected('deep', 100), 3.02 + 0.15, 'deep rough estimate');
  near(SG.expected('hazard', 100), 3.80, 'hazard uses recovery');
  near(SG.expected('holed', 0), 0, 'holed');
  // Columns all same length, monotonic-ish sanity for fairway/putts
  for (const k in SG.OFF_GREEN) assert.strictEqual(SG.OFF_GREEN[k].length, SG.YARDS.length, k);
  for (let i = 1; i < SG.PUTTS.length; i++) assert.ok(SG.PUTTS[i] >= SG.PUTTS[i - 1]);
});

test('sample par 4: 400 yd, drive to 150 fw, approach to 20 ft, 1 putt', () => {
  const hole = { par: 4, yards: 400, shots: [
    { lie: 'fairway', dist: 150, pen: 'none' },
    { lie: 'green', dist: 20, pen: 'none' },
    { lie: 'holed', dist: 0, pen: 'none' }] };
  const a = SG.analyzeHole(hole);
  const e150 = (2.91 + 2.98) / 2;
  near(a.shots[0].sg, 3.99 - e150 - 1, 'drive SG');
  near(a.shots[1].sg, e150 - 1.87 - 1, 'approach SG');
  near(a.shots[2].sg, 1.87 - 1, 'putt SG');
  near(a.sg, 3.99 - 3, 'total SG = E(tee) - strokes');
  assert.strictEqual(a.shots[0].hit, 250, 'drive distance 400-150');
  assert.strictEqual(a.shots[1].hit, 143, 'approach 150 - 20ft/3');
  assert.deepStrictEqual(a.shots.map(s => s.cat), ['tee', 'approach', 'putting']);
  assert.strictEqual(a.shots[1].bucket, '130-160 yd');
  assert.strictEqual(a.shots[2].bucket, '15-30 ft');
  assert.strictEqual(a.strokes, 3);
  assert.ok(a.done && a.gir && a.fairway);
  assert.strictEqual(a.putts, 1);
});

test("Scott's example: 300-yd hole, 2nd shot at 100 = 200-yd drive", () => {
  const a = SG.analyzeHole({ par: 4, yards: 300, shots: [{ lie: 'fairway', dist: 100, pen: 'none' }] });
  assert.strictEqual(a.shots[0].hit, 200);
});

test('OB is stroke and distance; water adds 1 stroke from drop', () => {
  const hole = { par: 4, yards: 400, shots: [
    { lie: 'rough', dist: 999, side: 'R', pen: 'ob' },   // lie/dist ignored for OB
    { lie: 'rough', dist: 180, side: 'L', pen: 'water' },
    { lie: 'green', dist: 30, pen: 'none' },
    { lie: 'green', dist: 2, pen: 'none' },
    { lie: 'holed', dist: 0, pen: 'none' }] };
  const a = SG.analyzeHole(hole);
  near(a.shots[0].sg, -2, 'OB costs exactly 2 strokes vs baseline');
  assert.strictEqual(a.shots[1].start.lie, 'tee'); assert.strictEqual(a.shots[1].start.dist, 400);
  assert.strictEqual(a.shots[1].cat, 'tee', 're-tee is still off-the-tee');
  near(a.shots[1].sg, 3.99 - 3.31 - 2, 'water drop SG');
  assert.strictEqual(a.strokes, 7); assert.strictEqual(a.penalties, 2);
  near(a.sg, 3.99 - 7, 'total SG identity');
  assert.strictEqual(a.fairway, false); assert.strictEqual(a.gir, false);
  assert.strictEqual(a.shots[0].hit, null);
});

test('par 3 tee shot = approach; short game within 30 yd', () => {
  const a = SG.analyzeHole({ par: 3, yards: 165, shots: [
    { lie: 'sand', dist: 15, side: 'L', pen: 'none' },
    { lie: 'green', dist: 4, pen: 'none' },
    { lie: 'holed', dist: 0, pen: 'none' }] });
  assert.deepStrictEqual(a.shots.map(s => s.cat), ['approach', 'short', 'putting']); assert.deepStrictEqual(a.shots.map(s => s.sand), [false, true, false]); // v386: greenside sand = Around the green, marked sand
  assert.strictEqual(a.shots[0].bucket, '160-200 yd');
  assert.strictEqual(a.fairway, null);
  assert.strictEqual(a.gir, false);
});

test('round summary totals', () => {
  const round = { holes: [
    { par: 4, yards: 400, shots: [{ lie: 'fairway', dist: 150, pen: 'none' }, { lie: 'green', dist: 20, pen: 'none' }, { lie: 'holed', pen: 'none' }] },
    { par: 3, yards: 165, shots: [{ lie: 'sand', dist: 15, side: 'L', pen: 'none' }, { lie: 'green', dist: 4, pen: 'none' }, { lie: 'green', dist: 1, pen: 'none' }, { lie: 'holed', pen: 'none' }] },
    { par: 5, yards: 520, shots: [] }] };
  const S = SG.summarize(round);
  assert.strictEqual(S.strokes, 7); assert.strictEqual(S.par, 7); assert.strictEqual(S.toPar, 0);
  assert.strictEqual(S.holesDone, 2); assert.strictEqual(S.putts, 3);
  assert.strictEqual(S.fwHit, 1); assert.strictEqual(S.fwTotal, 1);
  assert.strictEqual(S.gir, 1); assert.strictEqual(S.allLeft, 1);
  near(S.sgTotal, (3.99 - 3) + (SG.expected('tee', 165) - 4), 'round SG');
  const catSum = Object.values(S.cats).reduce((a, c) => a + c.sg, 0);
  near(catSum, S.sgTotal, 'categories add up');
});

// ---- Row model v3: ONE ROW = ONE STROKE, hit FROM Dist/Loc; last row = "In the hole" with its own distance ----
const R = (dist, loc, dir = '', pen = false) => ({ dist, loc, dir, pen });

test("Scott's hole: 365 Tee, 100 Fairway L, 6 ft Green, In the hole (no distance) = 4 strokes, NOT complete", () => {
  const rows = [R(365, 'tee'), R(100, 'fairway', 'L'), R(6, 'green'), R('', 'holed')];
  const a = SG.analyzeHole({ par: 4, finished: false, rows });
  assert.strictEqual(SG.rowStrokes(rows), 4, 'row count = 4 strokes');
  assert.strictEqual(a.liveStrokes, 4);
  assert.ok(!a.complete, 'incomplete while the holing putt has no distance');
  assert.strictEqual(a.problem, 'dist'); assert.strictEqual(a.bad, 3);
  assert.ok(!a.shots.some(s => s.end.lie === 'holed'), 'the 6 ft putt is NOT marked holed');
  assert.strictEqual(SG.summarize({ holes: [{ par: 4, finished: true, rows }] }).strokes, 0, 'never totalled while incomplete');
});

test("Scott's hole completed: ... 6 ft Green, 1 ft In the hole = 4 strokes (E)", () => {
  const rows = [R(365, 'tee'), R(100, 'fairway', 'L'), R(6, 'green'), R(1, 'holed')];
  const hole = { par: 4, finished: true, rows };
  const a = SG.analyzeHole(hole);
  assert.ok(a.complete && a.done); assert.strictEqual(a.strokes, 4); assert.strictEqual(a.liveStrokes, 4);
  assert.deepStrictEqual(rows.map((_, k) => SG.rowUnit(rows, k)), ['yd', 'yd', 'ft', 'ft']);
  assert.deepStrictEqual(a.shots.map(s => s.cat), ['tee', 'approach', 'putting', 'putting']);
  assert.strictEqual(a.shots[0].hit, 265, 'drive 365 - 100');
  assert.strictEqual(a.shots[0].side, 'L', 'L on the 100 row = drive missed left');
  assert.strictEqual(a.shots[1].hit, 98, 'approach 100 - 6ft/3');
  near(a.shots[2].sg, SG.expected('green', 6) - SG.expected('green', 1) - 1, 'missed 6-footer');
  near(a.shots[3].sg, SG.expected('green', 1) - 1, 'holed 1-footer');
  near(a.sg, SG.expected('tee', 365) - 4, 'SG identity: E(tee) - strokes');
  assert.strictEqual(a.putts, 2); assert.ok(a.gir); assert.ok(a.fairway);
  const S = SG.summarize({ holes: [hole] }); assert.strictEqual(S.strokes, 4); assert.strictEqual(S.toPar, 0);
});

test('earlier example: 365 Tee, 130 F, 15 ft G, 3 ft In the hole = 4', () => {
  const rows = [R(365, 'tee'), R(130, 'fairway'), R(15, 'green'), R(3, 'holed')];
  const a = SG.analyzeHole({ par: 4, finished: true, rows });
  assert.strictEqual(a.strokes, 4); assert.ok(a.done);
  near(a.sg, SG.expected('tee', 365) - 4, 'identity');
});

test('Finish rules: unfinished, missing loc, not ending in the hole, rows after the hole', () => {
  const rows = [R(365, 'tee'), R(130, 'fairway'), R(15, 'green'), R(3, 'holed')];
  const a = SG.analyzeHole({ par: 4, rows });
  assert.ok(a.complete && !a.done, 'complete but not finished until Finish hole');
  assert.strictEqual(SG.summarize({ holes: [{ par: 4, rows }] }).strokes, 0);
  assert.strictEqual(SG.analyzeHole({ par: 4, rows: [R(365, 'tee'), R(130, '')] }).problem, 'loc');
  assert.strictEqual(SG.analyzeHole({ par: 4, rows: [R(365, 'tee'), R(130, 'green')] }).problem, 'last');
  assert.strictEqual(SG.analyzeHole({ par: 4, rows: [R('', 'tee')] }).problem, 'dist');
  const e = SG.analyzeHole({ par: 4, rows: [R(365, 'tee'), R(3, 'holed'), R(2, 'green')] });
  assert.strictEqual(e.problem, 'after'); assert.ok(!e.complete);
});

test('chip-in (off green, yards) and ace', () => {
  const a = SG.analyzeHole({ par: 4, finished: true, rows: [R(380, 'tee'), R(20, 'holedx')] });
  assert.strictEqual(a.strokes, 2); assert.strictEqual(a.shots[1].cat, 'short');
  near(a.shots[1].sg, SG.expected('fairway', 20) - 1, 'off-green hole-out uses fairway baseline');
  const ace = SG.analyzeHole({ par: 3, finished: true, rows: [R(165, 'holedx')] });
  assert.strictEqual(ace.strokes, 1); near(ace.sg, SG.expected('tee', 165) - 1, 'ace');
});

test('OB re-hit row = stroke and distance; hazard + P = drop; hazard alone = play it', () => {
  const rows = [R(400, 'tee'), R('', 'ob', 'R'), R(170, 'hazard', 'L', true), R(30, 'hazard'), R(12, 'green'), R(2, 'holed')];
  const a = SG.analyzeHole({ par: 4, finished: true, rows });
  assert.strictEqual(SG.distOf(rows, 1), 400); assert.strictEqual(SG.lieOf(rows, 1), 'tee');
  assert.strictEqual(SG.lieOf(rows, 2), 'rough'); assert.strictEqual(SG.lieOf(rows, 3), 'hazard');
  near(a.shots[0].sg, -2, 'OB costs 2');
  assert.strictEqual(a.shots[1].cat, 'tee', 're-tee is still off the tee');
  near(a.shots[1].sg, 3.99 - SG.expected('rough', 170) - 2, 'water drop');
  assert.strictEqual(a.penalties, 2); assert.strictEqual(SG.rowStrokes(rows), 8); assert.strictEqual(a.strokes, 8);
  near(a.sg, 3.99 - 8, 'identity');
});

test('migration: v2 rows keep 1:1 (holed row now needs a distance); v1 shots collapse correctly', () => {
  const v2 = [{ loc: 'tee', dist: 365 }, { loc: 'fairway', dist: 100, dir: 'L' }, { loc: 'green', dist: 6 }, { loc: 'holed', dist: '' }];
  const m = SG.migrateV2Rows(v2);
  assert.deepStrictEqual(m.map(r => r.loc), ['tee', 'fairway', 'green', 'holed']);
  const a = SG.analyzeHole({ par: 4, rows: m });
  assert.strictEqual(SG.rowStrokes(m), 4); assert.ok(!a.complete);
  const old = { par: 4, yards: 400, shots: [
    { lie: 'rough', dist: 999, side: 'R', pen: 'ob' }, { lie: 'rough', dist: 180, side: 'L', pen: 'water' },
    { lie: 'sand', dist: 20, side: 'L', pen: 'none' }, { lie: 'green', dist: 6, pen: 'none' }, { lie: 'holed', pen: 'none' }] };
  const o = SG.analyzeHole(old), rows = SG.v1ToRows(old);
  assert.deepStrictEqual(rows.map(r => r.loc), ['tee', 'ob', 'rough', 'bunker', 'holed']);
  const b = SG.analyzeHole({ par: 4, finished: true, rows });
  assert.ok(b.complete); assert.strictEqual(b.strokes, o.strokes); near(b.sg, o.sg, 'same SG');
});

test('summary counts short/over approach misses', () => {
  const S = SG.summarize({ holes: [{ par: 4, finished: true, rows: [R(400, 'tee'), R(150, 'fairway'), R(25, 'rough', 'S'), R(5, 'green'), R(1, 'holed')] }] });
  assert.strictEqual(S.apprShort, 1); assert.strictEqual(S.strokes, 5);
});

// ---- Baselines ----
test('PGA table matches Broadie (2011) Table 9 incl. corrected 420-600 yd rows', () => {
  near(SG.expected('fairway', 440), 4.27, 'fw 440'); near(SG.expected('rough', 600), 5.25, 'rough 600');
  near(SG.expected('sand', 500), 5.40, 'sand 500'); near(SG.expected('recovery', 520), 5.32, 'rec 520');
  near(SG.expected('tee', 600), 4.82, 'tee 600'); near(SG.expected('fairway', 400), 4.11, 'fw 400');
  near(SG.expected('green', 8), 1.50, 'putt 8'); near(SG.expected('green', 30), 1.98, 'putt 30');
});

test('six baselines exist; only PGA is sourced', () => {
  assert.deepStrictEqual(SG.BASELINES.map(b => b.id), ['pga', 'lpga', 'd1m', 'd1w', 'scm', 'scw']);
  assert.deepStrictEqual(SG.BASELINES.filter(b => b.status === 'sourced').map(b => b.id), ['pga']);
  assert.deepStrictEqual(SG.BASELINES.map(b => b.gap), [0, 4.7, 2.1, 5.5, 5.5, 6.8]);
});

test('each estimated baseline reproduces its sourced per-round gap by category on the calibration round', () => {
  for (const b of SG.BASELINES) {
    if (b.id === 'pga') continue;
    const l = SG.catLoss(SG.CALIB_ROUND, b.id);
    for (const c of ['tee', 'approach', 'short', 'putting']) near(+l[c].toFixed(9), +b.targets[c].toFixed(9), `${b.id} ${c}`);
    const total = Object.values(l).reduce((x, y) => x + y, 0);
    assert.ok(Math.abs(total - b.gap) < 1e-9, `${b.id} total ${total}`);
    // scratch men: 2.5 / 1.5 / 0.5 / 1.0 (SwingU)
    if (b.id === 'scm') { near(+l.tee.toFixed(9), 2.5, 'scm tee'); near(+l.putting.toFixed(9), 1.0, 'scm putt'); }
  }
});

test('baselines are ordered sensibly and monotone in distance', () => {
  const order = ['pga', 'd1m', 'lpga', 'scm', 'scw'];
  for (const [lie, d] of [['tee', 420], ['fairway', 150], ['rough', 30], ['sand', 15], ['green', 20]]) {
    const v = order.map(id => SG.expected(lie, d, id));
    for (let i = 1; i < v.length; i++) assert.ok(v[i] >= v[i - 1], `${lie} ${d}: ${order[i]} >= ${order[i - 1]}`);
  }
  for (const id of order) for (let d = 20; d <= 600; d += 20) assert.ok(SG.expected('fairway', d, id) >= SG.expected('fairway', d - 20, id) - 1e-9);
  near(SG.expected('holed', 0, 'scw'), 0, 'holed is 0 for all');
});

test("same round, different baseline: SG identity holds and Scott's 4 is still 4", () => {
  const rows = [R(365, 'tee'), R(100, 'fairway', 'L'), R(6, 'green'), R(1, 'holed')];
  for (const b of SG.BASELINES) {
    const a = SG.analyzeHole({ par: 4, finished: true, rows }, b.id);
    assert.strictEqual(a.strokes, 4);
    near(a.sg, SG.expected('tee', 365, b.id) - 4, b.id + ' identity');
  }
  const S1 = SG.summarize({ holes: [{ par: 4, finished: true, rows }] }, 'pga');
  const S2 = SG.summarize({ holes: [{ par: 4, finished: true, rows }] }, 'scm');
  assert.ok(S2.sgTotal > S1.sgTotal, 'gains more vs scratch than vs tour'); assert.strictEqual(S2.baseline, 'scm');
  const S3 = SG.summarize({ baseline: 'lpga', holes: [{ par: 4, finished: true, rows }] });
  assert.strictEqual(S3.baseline, 'lpga', 'round setting used by default');
});

// ---- 8-way direction, approach misses, GIR map ----
test('8-way directions: names, migration of old L/R/S/O codes', () => {
  assert.deepStrictEqual(SG.DIR8.slice().sort(), ['left', 'long', 'longleft', 'longright', 'right', 'short', 'shortleft', 'shortright']);
  assert.strictEqual(SG.DIR_NAME.shortleft, 'Short left'); assert.strictEqual(SG.DIR_NAME.long, 'Long');
  assert.deepStrictEqual(['S', 'O', 'L', 'R', '', 'x', 'longright'].map(SG.normDir), ['short', 'long', 'left', 'right', '', '', 'longright']);
  assert.strictEqual(SG.DIR_ANGLE.short, 270); assert.strictEqual(SG.DIR_ANGLE.long, 90); assert.strictEqual(SG.DIR_ANGLE.left, 180);
  const m = SG.migrateV2Rows([{ loc: 'tee', dist: 400 }, { loc: 'rough', dist: 150, dir: 'O' }, { loc: 'green', dist: 9, dir: 'S' }, { loc: 'holed', dist: 1 }]);
  assert.deepStrictEqual(m.map(r => r.dir), ['', 'long', 'short', '']);
});

test('approach miss = approach that did not finish on the green, with its direction vs the green', () => {
  const S = SG.summarize({ holes: [
    // par 4: drive, approach 150 misses short-left into rough, chip, putt
    { par: 4, finished: true, rows: [R(400, 'tee'), R(150, 'fairway', 'right'), R(15, 'rough', 'shortleft'), R(6, 'green'), R(1, 'holed')] },
    // par 3: tee shot (an approach) misses right into a bunker
    { par: 3, finished: true, rows: [R(170, 'tee'), R(12, 'bunker', 'right'), R(4, 'green'), R(1, 'holed')] },
    // par 4: approach hits the green long-right 18 ft from the hole -> GIR, not a miss
    { par: 4, finished: true, rows: [R(380, 'tee'), R(140, 'fairway'), R(18, 'green', 'longright'), R(2, 'green'), R(1, 'holed')] },
    // old code 'S' on a missed approach still counts as Short
    { par: 4, finished: true, rows: [R(390, 'tee'), R(120, 'fairway'), R(10, 'fairway', 'S'), R(3, 'green'), R(1, 'holed')] },
    // unfinished hole is ignored
    { par: 4, finished: false, rows: [R(390, 'tee'), R(120, 'fairway'), R(10, 'rough', 'long')] }
  ] });
  assert.deepStrictEqual(S.apprMiss.map(m => [m.hole, m.dir, m.lie]), [[1, 'shortleft', 'rough'], [2, 'right', 'sand'], [4, 'short', 'fairway']]);
  assert.strictEqual(S.teeRight, 1, 'tee shot that ended right of the fairway');
  assert.strictEqual(S.apprShort, 2); assert.strictEqual(S.apprOver, 0); assert.strictEqual(S.apprLeft, 1); assert.strictEqual(S.apprRight, 1, 'only regulation misses count (GIR long-right is not a miss)');
  assert.strictEqual(S.gir, 1);
  assert.deepStrictEqual(S.girMap.map(g => [g.hole, g.dir, g.ft, g.holed]), [[3, 'longright', 18, false]]);
});

test('GIR map uses the shot that reached the green in regulation; par 5 in 3; holed from off green; penalties count', () => {
  const S = SG.summarize({ holes: [
    { par: 5, finished: true, rows: [R(540, 'tee'), R(260, 'fairway'), R(90, 'fairway'), R(35, 'green', 'short'), R(3, 'green'), R(1, 'holed')] },
    { par: 4, finished: true, rows: [R(400, 'tee'), R(130, 'holedx')] }, // approach holed for eagle 2
    // drop (+1) means the green is reached in 3 on a par 4 -> not GIR
    { par: 4, finished: true, rows: [R(400, 'tee'), R(160, 'hazard', 'left', true), R(8, 'green', 'left'), R(1, 'holed')] },
    // green reached in 3 on a par 4 -> not GIR
    { par: 4, finished: true, rows: [R(400, 'tee'), R(200, 'rough'), R(30, 'rough', 'short'), R(9, 'green', 'left'), R(1, 'holed')] }
  ] });
  assert.deepStrictEqual(S.girMap.map(g => [g.hole, g.dir, g.ft, g.holed]), [[1, 'short', 35, false], [2, '', 0, true]]);
  assert.strictEqual(S.gir, 2); assert.strictEqual(S.girHoles, 4);
  // regulation misses: hole 3 = the 2nd shot into the hazard (penalty), hole 4 = the 2nd shot that finished 30 yd short
  assert.deepStrictEqual(S.apprMiss.map(m => [m.hole, m.dir, m.lie, m.pen]), [[3, 'left', 'hazard', true], [4, 'short', 'rough', false]]);
  assert.strictEqual(S.gir + S.apprMiss.length, S.holesDone);
  const S2 = SG.summarize({ holes: [{ par: 5, finished: true, rows: [R(540, 'tee'), R(250, 'fairway'), R(60, 'fairway', 'right'), R(8, 'green'), R(1, 'holed')] },
    { par: 4, finished: true, rows: [R(420, 'tee'), R(230, 'rough'), R(40, 'rough'), R(5, 'green'), R(1, 'holed')] },
    { par: 4, finished: true, rows: [R(420, 'tee'), R(200, 'fairway'), R(200, 'ob', 'right'), R(10, 'green'), R(1, 'holed')] }] });
  assert.deepStrictEqual(S2.apprMiss.map(m => [m.hole, m.dir, m.lie, m.pen]), [[2, '', 'rough', false], [3, 'right', 'ob', true]],
    'par-5 2nd shot short of the green is NOT a miss (GIR in 3); par-4 2nd shot 40 yd short = the miss; OB 2nd shot = the miss');
});

// ---- Pin location + tee-shot map ----
test('pin location: 9 segments, front = toward golfer, kept on the hole, invalid values dropped', () => {
  assert.deepStrictEqual(SG.PIN_GRID, [['backleft', 'backcenter', 'backright'], ['midleft', 'center', 'midright'], ['frontleft', 'frontcenter', 'frontright']]);
  assert.strictEqual(Object.keys(SG.PIN_NAME).length, 9); assert.strictEqual(SG.PIN_NAME.frontleft, 'Front left');
  assert.strictEqual(SG.normPin('bogus'), ''); assert.strictEqual(SG.normPin(undefined), '');
  const rows = [R(365, 'tee'), R(100, 'fairway'), R(6, 'green'), R(1, 'holed')];
  assert.strictEqual(SG.analyzeHole({ par: 4, finished: true, pin: 'backright', rows }).pin, 'backright');
  assert.strictEqual(SG.analyzeHole({ par: 4, finished: true, rows }).pin, '');
  assert.strictEqual(SG.analyzeHole({ par: 4, finished: true, pin: 'x', rows }).strokes, 4, 'pin does not affect scoring');
});

test('tee-shot map: par 4/5 first tee shots, fairway vs miss kind and side, distance hit', () => {
  const S = SG.summarize({ holes: [
    { par: 4, finished: true, rows: [R(400, 'tee'), R(140, 'fairway'), R(10, 'green'), R(1, 'holed')] },
    { par: 4, finished: true, rows: [R(420, 'tee'), R(170, 'rough', 'left'), R(10, 'green'), R(1, 'holed')] },
    { par: 5, finished: true, rows: [R(530, 'tee'), R(260, 'bunker', 'shortright'), R(90, 'fairway'), R(5, 'green'), R(1, 'holed')] },
    { par: 4, finished: true, rows: [R(410, 'tee'), R('', 'ob', 'right'), R(150, 'trees', 'left'), R(10, 'green'), R(1, 'holed')] },
    { par: 4, finished: true, rows: [R(400, 'tee'), R(160, 'hazard', 'left', true), R(10, 'green'), R(1, 'holed')] },
    { par: 4, finished: true, rows: [R(390, 'tee'), R(150, 'deep'), R(10, 'green'), R(1, 'holed')] },
    { par: 3, finished: true, rows: [R(170, 'tee'), R(10, 'green'), R(1, 'holed')] },
    { par: 4, finished: true, rows: [R(400, 'tee'), R(150, 'rough', 'right')] }
  ] });
  assert.deepStrictEqual(S.teeMap.map(t => [t.hole, t.fairway, t.kind, t.side, t.hit]), [
    [1, true, 'fairway', '', 260], [2, false, 'rough', 'L', 250], [3, false, 'bunker', 'R', 270],
    [4, false, 'ob', 'R', null], [5, false, 'hazard', 'L', 240], [6, false, 'rough', '', 240]]);
  assert.strictEqual(S.fwHit, 1); assert.strictEqual(S.fwTotal, 6);
  assert.strictEqual(S.teeLeft, 3, 'drive left + re-tee left + hazard left');
});

// ---- Bug fixes from Scott's real round: GIR / approach-miss rules ----
test('par-3 tee shot followed by an "In the hole" putt row = on the green: GIR, not a miss, first putt ft', () => {
  const S = SG.summarize({ holes: [{ par: 3, finished: true, rows: [R(165, 'tee'), R(8, 'holed')] }] });
  assert.strictEqual(S.gir, 1); assert.strictEqual(S.apprMiss.length, 0);
  assert.deepStrictEqual(S.girMap.map(g => [g.hole, g.ft, g.holed, g.dir]), [[1, 8, false, '']]);
  const S2 = SG.summarize({ holes: [{ par: 3, finished: true, rows: [R(165, 'tee'), R(8, 'holed', 'shortright')] }] });
  assert.deepStrictEqual(S2.girMap.map(g => [g.ft, g.dir]), [[8, 'shortright']]);
});

test('holing out from off the green is never an approach miss and counts as reaching the green', () => {
  const S = SG.summarize({ holes: [
    // eagle 2: wedge from 120 fairway holed
    { par: 4, finished: true, rows: [R(400, 'tee'), R(120, 'holedx')] },
    // approach finished 15 yd off, then chipped in: Scott's rule -> green reached, not a miss (par 4 in 2 -> GIR)
    { par: 4, finished: true, rows: [R(400, 'tee'), R(120, 'fairway'), R(15, 'holedx')] },
    // ace
    { par: 3, finished: true, rows: [R(150, 'holedx')] },
    // a real miss for contrast
    { par: 4, finished: true, rows: [R(400, 'tee'), R(120, 'fairway'), R(15, 'rough'), R(4, 'green'), R(1, 'holed')] }
  ] });
  assert.deepStrictEqual(S.apprMiss.map(m => m.hole), [4]);
  assert.strictEqual(S.gir, 3); assert.strictEqual(S.girHoles, 4);
  assert.deepStrictEqual(S.girMap.map(g => [g.hole, g.holed, g.ft]), [[1, true, 0], [2, true, 0], [3, true, 0]]);
  assert.strictEqual(S.holes[1].strokes, 3, 'scoring unchanged'); near(S.holes[1].shots[1].eEnd, SG.expected('fairway', 15), 'SG still uses the real lie');
});

test('GIR tile count always equals GIR map entries (5 GIR incl. no-direction, holed, >30 ft)', () => {
  const holes = [
    { par: 4, finished: true, rows: [R(400, 'tee'), R(150, 'fairway'), R(12, 'green', 'left'), R(1, 'holed')] },
    { par: 4, finished: true, rows: [R(380, 'tee'), R(140, 'fairway'), R(20, 'green'), R(2, 'green'), R(1, 'holed')] },     // no direction
    { par: 3, finished: true, rows: [R(170, 'tee'), R(6, 'holed')] },                                                        // putt row, no dir
    { par: 5, finished: true, rows: [R(520, 'tee'), R(250, 'fairway'), R(90, 'fairway'), R(45, 'green'), R(4, 'green'), R(1, 'holed')] }, // >30 ft, no dir
    { par: 4, finished: true, rows: [R(360, 'tee'), R(110, 'holedx')] },                                                     // hole-out
    { par: 4, finished: true, rows: [R(420, 'tee'), R(180, 'rough'), R(20, 'rough', 'short'), R(5, 'green'), R(1, 'holed')] }, // not GIR
    { par: 3, finished: true, rows: [R(190, 'tee'), R(15, 'bunker', 'left'), R(3, 'green'), R(1, 'holed')] }                   // not GIR
  ];
  const S = SG.summarize({ holes });
  assert.strictEqual(S.gir, 5); assert.strictEqual(S.girHoles, 7); assert.strictEqual(S.girMap.length, S.gir);
  assert.deepStrictEqual(S.girMap.map(g => [g.hole, g.ft, g.dir, g.holed]), [[1, 12, 'left', false], [2, 20, '', false], [3, 6, '', false], [4, 45, '', false], [5, 0, '', true]]);
  assert.strictEqual(S.apprMiss.length, 2);
  // random rounds: tile == map
  for (let n = 0; n < 200; n++) {
    const pick = a => a[Math.floor(Math.random() * a.length)];
    const hs = [];
    for (let i = 0; i < 18; i++) {
      const par = pick([3, 4, 4, 5]), rows = [R(par * 120, 'tee')]; let d = par * 120;
      while (rows.length < 7 && Math.random() < 0.8) {
        const loc = pick(['fairway', 'rough', 'bunker', 'green', 'holed', 'holedx', 'trees']);
        d = Math.max(1, Math.round(d * 0.4)); rows.push(R(d, loc, pick(['', 'left', 'long', 'short'])));
        if (loc === 'holed' || loc === 'holedx') break;
      }
      hs.push({ par, finished: true, rows });
    }
    const T = SG.summarize({ holes: hs });
    assert.strictEqual(T.girMap.length, T.gir);
  }
});

// ---- Pin-location map data ----
test('pin map data: approaches tagged with the hole pin; holes with/without pin; same reach-green rule', () => {
  const S = SG.summarize({ holes: [
    { par: 4, finished: true, pin: 'frontleft', rows: [R(400, 'tee'), R(150, 'fairway'), R(12, 'green', 'longright'), R(1, 'holed')] },
    { par: 4, finished: true, pin: 'frontleft', rows: [R(400, 'tee'), R(150, 'fairway'), R(15, 'bunker', 'short'), R(3, 'green'), R(1, 'holed')] },
    { par: 3, finished: true, pin: 'frontleft', rows: [R(160, 'tee'), R(7, 'holed')] },
    { par: 4, finished: true, pin: 'backright', rows: [R(360, 'tee'), R(110, 'holedx')] },
    { par: 4, finished: true, rows: [R(400, 'tee'), R(150, 'fairway'), R(20, 'rough', 'left'), R(3, 'green'), R(1, 'holed')] },
    { par: 4, finished: false, pin: 'center', rows: [R(400, 'tee'), R(150, 'fairway')] }
  ] });
  assert.deepStrictEqual(S.pinHoles.map(p => [p.hole, p.pin, p.gir]), [[1, 'frontleft', true], [2, 'frontleft', false], [3, 'frontleft', true], [4, 'backright', true]]);
  assert.strictEqual(S.noPin, 1, 'finished hole without pin');
  assert.deepStrictEqual(S.girMap.map(g => [g.hole, g.pin, g.ft, g.dir, g.holed]), [[1, 'frontleft', 12, 'longright', false], [3, 'frontleft', 7, '', false], [4, 'backright', 0, '', true]]);
  assert.deepStrictEqual(S.apprMiss.map(m => [m.hole, m.pin, m.dir, m.lie, m.dist]), [[2, 'frontleft', 'short', 'sand', 15], [5, '', 'left', 'rough', 20]]);
});

// ---- Pin map counts HOLES: one approach-into-the-green per hole ----
test('regulation entry: one per hole (par 5 two long shots, missed-then-chip, drive the green, OB re-hit)', () => {
  const A = rows => SG.analyzeHole({ par: rows[0], finished: true, rows: rows[1] }).appr;
  const pick = a => [a.shot, a.hit, a.gir, a.holed, a.dir, a.ft, a.lie, a.dist];
  // par 5: 250 lay-up then wedge onto the green -> only the wedge (shot 3), GIR
  assert.deepStrictEqual(pick(A([5, [R(540, 'tee'), R(250, 'fairway'), R(90, 'fairway'), R(12, 'green', 'left'), R(1, 'holed')]])), [3, true, true, false, 'left', 12, 'green', 0]);
  // par 5: 2nd shot misses into rough 40 yd, pitch from 40 onto the green in 3 -> shot 3 (from >30) hit, GIR
  assert.deepStrictEqual(pick(A([5, [R(540, 'tee'), R(250, 'fairway'), R(40, 'rough', 'short'), R(8, 'green', 'long'), R(1, 'holed')]])), [3, true, true, false, 'long', 8, 'green', 0]);
  // missed approach then chip -> ONE miss (the approach), not counted twice
  assert.deepStrictEqual(pick(A([4, [R(400, 'tee'), R(150, 'fairway'), R(15, 'rough', 'shortleft'), R(4, 'green'), R(1, 'holed')]])), [2, false, false, false, 'shortleft', 0, 'rough', 15]);
  // drive the green
  assert.deepStrictEqual(pick(A([4, [R(300, 'tee'), R(20, 'green', 'right'), R(2, 'green'), R(1, 'holed')]])), [1, true, true, false, 'right', 20, 'green', 0]);
  // tee shot to 25 yd, chip on in 2 -> GIR, so green hit with the shot before the first putt (the chip)
  assert.deepStrictEqual(pick(A([4, [R(330, 'tee'), R(25, 'rough', 'right'), R(5, 'green'), R(1, 'holed')]])), [2, true, true, false, '', 5, 'green', 0]);
  // approach OB, re-hit onto the green in 4 -> not GIR: missed, using the shot before (the OB one)
  assert.deepStrictEqual(pick(A([4, [R(400, 'tee'), R(170, 'fairway'), R('', 'ob', 'right'), R(10, 'green'), R(1, 'holed')]])), [2, false, false, false, 'right', 0, 'ob', 170]);
  // never on the green, not GIR: 60-yd pitch finishes 15 yd off and is chipped in -> missed, the shot before = the 240-yd approach
  assert.deepStrictEqual(pick(A([4, [R(420, 'tee'), R(240, 'rough'), R(60, 'rough', 'short'), R(15, 'holedx')]])), [2, false, false, false, 'short', 0, 'rough', 60]);
  // approach misses, chip misses again, second chip onto the green -> the regulation shot (the 2nd, the approach)
  assert.deepStrictEqual(pick(A([4, [R(400, 'tee'), R(150, 'fairway'), R(20, 'rough', 'left'), R(8, 'rough', 'long'), R(4, 'green'), R(1, 'holed')]])), [2, false, false, false, 'left', 0, 'rough', 20]);
  // par 5: 2nd shot short of the green is NOT the miss - the 3rd shot is
  assert.deepStrictEqual(pick(A([5, [R(540, 'tee'), R(250, 'fairway'), R(90, 'fairway', 'short'), R(15, 'rough', 'right'), R(4, 'green'), R(1, 'holed')]])), [3, false, false, false, 'right', 0, 'rough', 15]);
  // penalties: par-4 tee shot OB (strokes 1+1) -> the regulation stroke 2 is the penalty, so the ball struck = the tee shot
  assert.deepStrictEqual(pick(A([4, [R(400, 'tee'), R('', 'ob', 'left'), R(150, 'fairway'), R(10, 'green'), R(1, 'holed')]])), [1, false, false, false, 'left', 0, 'ob', 400]);
  // par 5: tee OB (1+1), re-tee is stroke 3 = the regulation shot (the ball's actual stroke)
  assert.deepStrictEqual(pick(A([5, [R(530, 'tee'), R('', 'ob', 'right'), R(250, 'fairway', 'left'), R(100, 'fairway'), R(10, 'green'), R(1, 'holed')]])), [2, false, false, false, 'left', 0, 'fairway', 250]);
  // chip-in from off the green after the approach (Scott's rule: reached the green) and eagle hole-out
  assert.deepStrictEqual(pick(A([4, [R(400, 'tee'), R(120, 'fairway'), R(15, 'holedx')]])), [2, true, true, true, '', 0, 'green', 0]);
  assert.deepStrictEqual(pick(A([4, [R(360, 'tee'), R(110, 'holedx')]])), [2, true, true, true, '', 0, 'green', 0]);
});

test('pin map consistency on random rounds: badges sum = holes, hit + missed = holes, GIR y = holes; GIR/miss tiles = map lists', () => {
  const pins = SG.PIN_GRID.flat();
  const pick = a => a[Math.floor(Math.random() * a.length)];
  for (let n = 0; n < 300; n++) {
    const hs = [];
    for (let i = 0; i < 18; i++) {
      const par = pick([3, 4, 4, 5]), rows = [R(par === 3 ? 170 : par === 4 ? 400 : 530, 'tee')]; let d = rows[0].dist;
      while (rows.length < 8) {
        const onGreen = rows[rows.length - 1].loc === 'green';
        const loc = onGreen ? pick(['green', 'holed']) : pick(['fairway', 'rough', 'bunker', 'green', 'green', 'holed', 'holedx', 'trees']);
        d = loc === 'green' || loc === 'holed' ? Math.max(1, Math.round(Math.random() * 40)) : Math.max(1, Math.round(d * Math.random()));
        rows.push(R(d, loc, pick(['', 'left', 'long', 'short', 'shortright']))); if (loc === 'holed' || loc === 'holedx') break;
      }
      if (!['holed', 'holedx'].includes(rows[rows.length - 1].loc)) rows.push(R(1, 'holed'));
      hs.push({ par, finished: true, pin: Math.random() < 0.7 ? pick(pins) : '', rows });
    }
    const S = SG.summarize({ holes: hs });
    assert.strictEqual(S.pinHoles.length + S.noPin, S.holesDone);
    let sum = 0;
    for (const p of pins) {
      const on = S.pinHoles.filter(x => x.pin === p); sum += on.length;
      assert.ok(on.every(x => x.appr), 'every hole has an approach entry');
      assert.strictEqual(on.filter(x => x.appr.hit).length + on.filter(x => !x.appr.hit).length, on.length);
      assert.strictEqual(on.filter(x => x.appr.hit).length, on.filter(x => x.gir).length, 'greens hit = GIR holes');
      assert.ok(on.filter(x => x.gir).length <= on.length);
    }
    assert.strictEqual(sum, S.pinHoles.length);
    assert.strictEqual(S.girMap.length, S.gir);
    // Scott's invariant: GIR + misses = finished holes, on every tile and map
    assert.strictEqual(S.gir + S.apprMiss.length, S.holesDone, 'GIR + misses = holes');
    assert.strictEqual(S.girMap.length + S.apprMiss.length, S.holesDone, 'GIR map + miss map = holes');
    assert.strictEqual(S.pinHoles.filter(x => x.appr.hit).length + S.pinHoles.filter(x => !x.appr.hit).length + S.noPin, S.holesDone);
    assert.strictEqual(S.proxList.length, S.holesDone, 'proximity: one per hole');
    assert.strictEqual(S.proxList.filter(m => m.hit).length, S.gir, 'proximity hits = GIR');
    S.apprMiss.forEach(m => { const h = S.holes[m.hole - 1]; assert.ok(!h.gir && h.regShot === m.shot - 1); });
    S.apprMiss.forEach(m => { const a = S.holes[m.hole - 1]; let st = 0; for (let k = 0; k < m.shot - 1; k++) st += 1 + a.shots[k].penStrokes; assert.ok(st + 1 <= hs[m.hole - 1].par - 2, 'miss shot is struck as stroke <= par-2'); });
  }
});

// ---- Proximity by distance ----
test('proximity yardages: 40..200 by nearest 10 yd (halves up), All = 40-200 after rounding', () => {
  assert.strictEqual(SG.PROX_BUCKETS.length, 18); assert.strictEqual(SG.PROX_BUCKETS[0].id, 'all');
  assert.deepStrictEqual(SG.PROX_BUCKETS.slice(1).map(b => b.id), Array.from({ length: 17 }, (_, i) => String(40 + i * 10)));
  const R10 = SG.roundYd;
  assert.deepStrictEqual([144, 145, 149.9, 154, 154.9, 155, 35, 34.9, 204.9, 205].map(R10), [140, 150, 150, 150, 150, 160, 40, 30, 200, 210]);
  assert.ok(SG.inBucket('140', 144)); assert.ok(!SG.inBucket('140', 145)); assert.ok(SG.inBucket('150', 145));
  assert.ok(SG.inBucket('40', 35) && SG.inBucket('all', 35)); assert.ok(!SG.inBucket('all', 34.9), '34.9 -> 30, outside');
  assert.ok(SG.inBucket('200', 204) && SG.inBucket('all', 204)); assert.ok(!SG.inBucket('all', 205), '205 -> 210, outside');
  assert.ok(!SG.inBucket('all', null) && !SG.inBucket('all', ''));
  // every yardage 35..204.9 is in exactly one button; the buttons add up to All
  for (let y = 30; y <= 210; y += 0.1) {
    const n = SG.PROX_BUCKETS.slice(1).filter(b => SG.inBucket(b.id, y)).length;
    assert.strictEqual(n, SG.inBucket('all', y) ? 1 : 0, 'y=' + y);
  }
});

test('proximity: the regulation shot per hole (GIR shot or regulation miss); ft for hits, yd x3 for misses; OB excluded from averages', () => {
  const S = SG.summarize({ holes: [
    { par: 4, finished: true, rows: [R(400, 'tee'), R(150, 'fairway'), R(12, 'green', 'left'), R(1, 'holed')] },             // GIR 12 ft from 150
    { par: 4, finished: true, rows: [R(400, 'tee'), R(145, 'fairway'), R(15, 'rough', 'short'), R(4, 'green'), R(1, 'holed')] }, // miss 15 yd -> 45 ft
    { par: 5, finished: true, rows: [R(530, 'tee'), R(250, 'fairway'), R(95, 'fairway'), R(20, 'green', 'long'), R(2, 'green'), R(1, 'holed')] }, // par 5: the 3rd (from 95)
    { par: 4, finished: true, rows: [R(380, 'tee'), R(180, 'rough'), R(60, 'rough', 'right'), R(8, 'green', 'short'), R(1, 'holed')] }, // regulation miss from 180 (60 yd right)
    { par: 4, finished: true, rows: [R(360, 'tee'), R(110, 'holedx')] },                                                     // eagle: 0 ft
    { par: 4, finished: true, rows: [R(400, 'tee'), R(160, 'fairway'), R('', 'ob', 'right'), R(10, 'green'), R(1, 'holed')] }, // 2nd shot OB = the miss
    { par: 3, finished: true, rows: [R(160, 'tee'), R(160, 'ob', 'left'), R(25, 'bunker', 'right'), R(5, 'green'), R(1, 'holed')] } // par 3 tee OB = the miss
  ] });
  assert.deepStrictEqual(S.proxList.map(m => [m.hole, m.shot, m.from, m.hit, m.ft, m.dir, m.lie]), [
    [1, 2, 150, true, 12, 'left', 'green'], [2, 2, 145, false, 45, 'short', 'rough'], [3, 3, 95, true, 20, 'long', 'green'],
    [4, 2, 180, false, 180, 'right', 'rough'], [5, 2, 110, true, 0, '', 'green'], [6, 2, 160, false, null, 'right', 'ob'], [7, 1, 160, false, null, 'left', 'ob']]);
  assert.strictEqual(S.proxList.filter(m => m.hit).length, S.gir); assert.strictEqual(S.proxList.filter(m => !m.hit).length, S.apprMiss.length);
  const P = SG.proxStats(S.proxList.filter(m => SG.inBucket('all', m.from)));
  assert.strictEqual(P.n, 7); assert.strictEqual(P.hits, 3); near(P.avgHitFt, (12 + 20 + 0) / 3, 'avg hit'); near(P.avgAllFt, (12 + 45 + 20 + 180 + 0) / 5, 'avg all'); assert.strictEqual(P.noProx, 2);
  const B = id => S.proxList.filter(m => SG.inBucket(id, m.from)).map(m => m.hole);
  // 145 rounds up to 150; 95 -> 100
  assert.deepStrictEqual(B('140'), []); assert.deepStrictEqual(B('150'), [1, 2]); assert.deepStrictEqual(B('160'), [6, 7]); assert.deepStrictEqual(B('180'), [4]); assert.deepStrictEqual(B('100'), [3]); assert.deepStrictEqual(B('110'), [5]);
  assert.strictEqual(SG.PROX_BUCKETS.slice(1).reduce((n, b) => n + B(b.id).length, 0), B('all').length);
});

test('proximity yardage counts add up to All on random rounds; outside = rest', () => {
  const pick = a => a[Math.floor(Math.random() * a.length)];
  for (let n = 0; n < 200; n++) {
    const hs = [];
    for (let i = 0; i < 18; i++) {
      const par = pick([3, 4, 4, 5]), y = par === 3 ? 100 + Math.round(Math.random() * 130) : par === 4 ? 300 + Math.round(Math.random() * 160) : 480 + Math.round(Math.random() * 100);
      const rows = [R(y, 'tee')]; let d = y;
      while (rows.length < 7) {
        const loc = pick(['fairway', 'rough', 'bunker', 'green', 'green', 'holed', 'holedx']);
        d = loc === 'green' || loc === 'holed' ? 1 + Math.round(Math.random() * 40) : Math.max(1, Math.round(d * Math.random() * 10) / 10);
        rows.push(R(d, loc, pick(['', 'left', 'long', 'short']))); if (loc === 'holed' || loc === 'holedx') break;
      }
      if (!['holed', 'holedx'].includes(rows[rows.length - 1].loc)) rows.push(R(1, 'holed'));
      hs.push({ par, finished: true, rows });
    }
    const S = SG.summarize({ holes: hs }), all = S.proxList.filter(m => SG.inBucket('all', m.from));
    const sum = SG.PROX_BUCKETS.slice(1).reduce((t, b) => t + S.proxList.filter(m => SG.inBucket(b.id, m.from)).length, 0);
    assert.strictEqual(sum, all.length);
    assert.strictEqual(S.proxList.length - all.length, S.proxList.filter(m => SG.roundYd(m.from) < 40 || SG.roundYd(m.from) > 200).length);
    SG.PROX_BUCKETS.slice(1).forEach(b => { const L = S.proxList.filter(m => SG.inBucket(b.id, m.from)); const P = SG.proxStats(L); assert.strictEqual(P.hits + P.misses, P.n); });
  }
});

test("Scott's definitive rule: par-3 tee miss = miss; par-4 tee off green not a miss; par-5 2nd short not a miss; his 7-hole case 5/7 GIR = 2 misses", () => {
  const one = (par, rows) => SG.summarize({ holes: [{ par, finished: true, rows }] });
  let S = one(3, [R(170, 'tee'), R(12, 'bunker', 'left'), R(3, 'green'), R(1, 'holed')]);
  assert.strictEqual(S.gir, 0); assert.deepStrictEqual(S.apprMiss.map(m => [m.shot, m.dir, m.lie]), [[1, 'left', 'sand']]);
  S = one(4, [R(400, 'tee'), R(150, 'rough', 'left'), R(10, 'green', 'short'), R(1, 'holed')]);
  assert.strictEqual(S.gir, 1); assert.strictEqual(S.apprMiss.length, 0, 'par-4 tee shot off the green is not a miss');
  S = one(4, [R(400, 'tee'), R(150, 'rough', 'left'), R(20, 'rough', 'longright'), R(5, 'green'), R(1, 'holed')]);
  assert.deepStrictEqual(S.apprMiss.map(m => [m.shot, m.dir, m.from]), [[2, 'longright', 150]], 'not on the green after the 2nd -> the 2nd is the miss');
  S = one(5, [R(530, 'tee'), R(250, 'fairway'), R(40, 'rough', 'short'), R(8, 'green'), R(1, 'holed')]);
  assert.strictEqual(S.gir, 1); assert.strictEqual(S.apprMiss.length, 0, 'par-5 2nd shot short of the green is not a miss');
  S = one(5, [R(530, 'tee'), R(250, 'fairway'), R(40, 'rough', 'short'), R(10, 'bunker', 'right'), R(5, 'green'), R(1, 'holed')]);
  assert.deepStrictEqual(S.apprMiss.map(m => [m.shot, m.dir, m.lie, m.from]), [[3, 'right', 'sand', 40]], 'par 5: the 3rd is the miss');
  // Scott's 7-hole round: 5 GIR -> exactly 2 misses (the old rule showed 4)
  S = SG.summarize({ holes: [
    { par: 4, finished: true, rows: [R(390, 'tee'), R(140, 'fairway'), R(15, 'green', 'left'), R(2, 'green'), R(1, 'holed')] },
    { par: 4, finished: true, rows: [R(410, 'tee'), R(160, 'rough', 'right'), R(25, 'green'), R(3, 'green'), R(1, 'holed')] },
    { par: 5, finished: true, rows: [R(520, 'tee'), R(240, 'fairway'), R(40, 'rough', 'short'), R(10, 'green', 'long'), R(1, 'holed')] }, // old: 2nd = "miss"
    { par: 5, finished: true, rows: [R(540, 'tee'), R(250, 'fairway'), R(70, 'fairway'), R(18, 'green'), R(2, 'green'), R(1, 'holed')] },
    { par: 3, finished: true, rows: [R(165, 'tee'), R(9, 'green', 'right'), R(1, 'holed')] },
    { par: 4, finished: true, rows: [R(400, 'tee'), R(150, 'fairway'), R(60, 'rough', 'right'), R(35, 'sand', 'short'), R(6, 'green'), R(1, 'holed')] }, // old: 2 misses
    { par: 4, finished: true, rows: [R(380, 'tee'), R(160, 'fairway'), R(15, 'rough', 'left'), R(4, 'green'), R(1, 'holed')] }
  ] });
  assert.strictEqual(S.gir, 5); assert.strictEqual(S.girHoles, 7);
  assert.deepStrictEqual(S.apprMiss.map(m => [m.hole, m.shot, m.dir]), [[6, 2, 'right'], [7, 2, 'left']]);
  assert.strictEqual(S.girMap.length + S.apprMiss.length, 7);
  assert.strictEqual(S.proxList.filter(m => m.hit).length, 5); assert.strictEqual(S.proxList.length, 7);
  assert.strictEqual(S.apprLeft, 1); assert.strictEqual(S.apprRight, 1);
});

test('fairways: only par-4 and par-5 tee shots', () => {
  const S = SG.summarize({ holes: [
    { par: 3, finished: true, rows: [R(170, 'tee'), R(10, 'green'), R(1, 'holed')] },
    { par: 4, finished: true, rows: [R(400, 'tee'), R(150, 'fairway'), R(10, 'green'), R(1, 'holed')] },
    { par: 5, finished: true, rows: [R(530, 'tee'), R(250, 'rough', 'left'), R(90, 'fairway'), R(10, 'green'), R(1, 'holed')] }
  ] });
  assert.strictEqual(S.fwTotal, 2); assert.strictEqual(S.fwHit, 1); assert.deepStrictEqual(S.teeMap.map(t => t.hole), [2, 3]);
});

// ---- Proximity: starting lie ----
test('proximity starting lie: groups, side from the previous direction, by-lie stats add up', () => {
  assert.deepStrictEqual(['fairway', 'rough', 'deep', 'sand', 'tee', 'recovery', 'hazard', 'green'].map(SG.lieGroup), ['fairway', 'rough', 'rough', 'sand', 'tee', 'other', 'other', 'other']);
  assert.deepStrictEqual(SG.PROX_LIES.map(l => l.name), ['Fairway', 'Rough', 'Bunker', 'Tee', 'Other']);
  const S = SG.summarize({ holes: [
    { par: 4, finished: true, rows: [R(400, 'tee'), R(150, 'fairway'), R(12, 'green', 'left'), R(1, 'holed')] },
    { par: 4, finished: true, rows: [R(400, 'tee'), R(150, 'rough', 'left'), R(12, 'rough', 'short'), R(3, 'green'), R(1, 'holed')] },
    { par: 4, finished: true, rows: [R(400, 'tee'), R(160, 'deep', 'right'), R(8, 'green'), R(1, 'holed')] },
    { par: 4, finished: true, rows: [R(400, 'tee'), R(120, 'bunker'), R(20, 'bunker', 'short'), R(3, 'green'), R(1, 'holed')] },
    { par: 3, finished: true, rows: [R(170, 'tee'), R(20, 'green'), R(1, 'holed')] },
    { par: 4, finished: true, rows: [R(400, 'tee'), R(140, 'trees', 'left'), R(30, 'rough', 'short'), R(5, 'green'), R(1, 'holed')] }
  ] });
  assert.deepStrictEqual(S.proxList.map(m => [m.hole, m.fromLie, m.fromGroup, m.fromDir]), [
    [1, 'fairway', 'fairway', ''], [2, 'rough', 'rough', 'left'], [3, 'deep', 'rough', 'right'], [4, 'sand', 'sand', ''], [5, 'tee', 'tee', ''], [6, 'recovery', 'other', 'left']]);
  const rows = SG.proxByLie(S.proxList);
  assert.deepStrictEqual(rows.map(r => [r.id, r.n, r.hits]), [['fairway', 1, 1], ['rough', 2, 1], ['sand', 1, 0], ['tee', 1, 1], ['other', 1, 0]]);
  assert.strictEqual(rows.reduce((a, r) => a + r.n, 0), S.proxList.length, 'lie rows add up to all shots');
});

test('proximity practice warning: >= 3 shots and 0% or 30+ points below the fairway', () => {
  const row = (id, n, hits) => ({ id, name: SG.PROX_LIES.find(l => l.id === id).name, n, hits, misses: n - hits, hitPct: n ? 100 * hits / n : null });
  assert.deepStrictEqual(SG.proxWarnings([row('fairway', 4, 3), row('rough', 4, 0)]).map(w => w.text), ["From the rough you've missed 4 of 4 greens — worth some practice."]);
  assert.deepStrictEqual(SG.proxWarnings([row('fairway', 4, 3), row('rough', 4, 1)]).map(w => w.text), ["From the rough you've hit 1 of 4 greens (25%) vs 75% from the fairway — worth some practice."]);
  assert.strictEqual(SG.proxWarnings([row('fairway', 4, 3), row('rough', 2, 0)]).length, 0, 'fewer than 3 shots: no warning');
  assert.strictEqual(SG.proxWarnings([row('fairway', 4, 2), row('rough', 4, 1)]).length, 0, '50% vs 25% = 25 points: no warning');
  assert.strictEqual(SG.proxWarnings([row('fairway', 1, 1), row('rough', 3, 1)]).length, 0, 'fairway needs 2+ shots to compare');
  assert.deepStrictEqual(SG.proxWarnings([row('fairway', 0, 0), row('sand', 3, 0), row('rough', 3, 0)]).map(w => w.id).sort(), ['rough', 'sand']);
  assert.match(SG.proxWarnings([row('tee', 3, 0)])[0].text, /^From the tee \(par 3s\) you've missed 3 of 3/);
});

// ---- Backup / restore ----
test('backup file + restore merge by id: add new, skip identical, conflicts only replaced when asked, no duplicates', () => {
  const r = (id, course, date) => ({ id, course, date, holes: [{ par: 4, rows: [] }] });
  const phone = [r('a', 'A', '2026-10-01'), r('b', 'B', '2026-10-02')];
  const bk = SG.makeBackup(phone, new Date('2026-10-09T15:00:00Z'));
  assert.strictEqual(bk.kind, 'rounds-backup'); assert.strictEqual(bk.count, 2); assert.strictEqual(bk.exported, '2026-10-09T15:00:00.000Z');
  const P = SG.parseBackup(JSON.stringify({ ...bk, rounds: [r('a', 'A', '2026-10-01'), r('b', 'B (other phone)', '2026-10-02'), r('c', 'C', '2026-10-03'), r('c', 'C dup', '2026-10-03'), { nope: 1 }] }));
  assert.strictEqual(P.rounds.length, 4); assert.strictEqual(P.skipped, 1);
  assert.deepStrictEqual(SG.conflictsOf(phone, P.rounds).map(x => x.id), ['b']);
  let M = SG.mergeRounds(phone, P.rounds, false);
  assert.deepStrictEqual([M.added, M.replaced, M.same, M.kept], [1, 0, 1, 1]); assert.deepStrictEqual(M.rounds.map(x => x.id + ':' + x.course), ['a:A', 'b:B', 'c:C']);
  M = SG.mergeRounds(phone, P.rounds, true);
  assert.deepStrictEqual([M.added, M.replaced, M.same, M.kept], [1, 1, 1, 0]); assert.deepStrictEqual(M.rounds.map(x => x.id + ':' + x.course), ['a:A', 'b:B (other phone)', 'c:C']);
  assert.strictEqual(phone[1].course, 'B', 'input not mutated');
  M = SG.mergeRounds(M.rounds, P.rounds, true); assert.strictEqual(M.rounds.length, 3, 'restoring twice adds nothing');
  assert.deepStrictEqual(SG.parseBackup([r('z', 'Z')]).rounds.map(x => x.id), ['z'], 'a bare array of rounds is accepted');
  assert.match(SG.parseBackup('not json').error, /not a golf backup/); assert.match(SG.parseBackup({ hello: 1 }).error, /not a golf backup/);
  assert.match(SG.parseBackup({ rounds: [{ x: 1 }] }).error, /not a golf backup/);
});

// ---- Putting green ----
test('putts: every stroke from the green, numbered per hole, start ft, made, direction from the row; stats + bands', () => {
  const S = SG.summarize({ holes: [
    { par: 4, finished: true, rows: [R(400, 'tee'), R(150, 'fairway'), R(25, 'green', 'longleft'), R(4, 'holed', 'right')] }, // 25 miss, then 4 ft made
    { par: 3, finished: true, rows: [R(170, 'tee'), R(8, 'holed', 'short')] },                                                              // 8 made 1st
    { par: 4, finished: true, rows: [R(400, 'tee'), R(150, 'fairway'), R(40, 'green'), R(6, 'green', 'long'), R(2.5, 'holed')] }, // 3 putts
    { par: 4, finished: true, rows: [R(400, 'tee'), R(120, 'fairway'), R(15, 'holedx')] },                                                   // chip-in: no putts
    { par: 4, finished: true, rows: [R(400, 'tee'), R(150, 'fairway'), R(10, 'green')] }
  ] });
  assert.deepStrictEqual(S.puttList.map(p => [p.hole, p.n, p.ft, p.made, p.dir]), [
    [1, 1, 25, false, 'longleft'], [1, 2, 4, true, 'right'], [2, 1, 8, true, 'short'],
    [3, 1, 40, false, ''], [3, 2, 6, false, 'long'], [3, 3, 2.5, true, '']]);
  assert.strictEqual(S.puttList.length, S.putts, 'putt list = Putts tile');
  assert.deepStrictEqual([1, 2, 3, 4, 7].map(SG.puttGroup), ['1', '2', '3', '3', '3'], '3rd+ includes 4th and later');
  const P = SG.puttStats(S.puttList.filter(p => p.n === 1));
  assert.deepStrictEqual([P.n, P.made, Math.round(P.pct)], [3, 1, 33]); assert.ok(Math.abs(P.avgFt - (25 + 8 + 40) / 3) < 1e-9);
  const A = SG.puttStats(S.puttList);
  assert.deepStrictEqual(A.bands.map(b => [b.id, b.n, b.made]), [['0-3', 1, 1], ['3-6', 1, 1], ['6-10', 2, 1], ['10-20', 0, 0], ['20+', 2, 0]]);
  assert.strictEqual(A.bands.reduce((t, b) => t + b.n, 0), A.n, 'bands add up');
  assert.deepStrictEqual(SG.puttStats([{ ft: 3, made: true }, { ft: 2.99, made: false }, { ft: 10, made: true }, { ft: 20, made: false }]).bands.map(b => b.n), [1, 1, 0, 1, 1], 'lower-inclusive band edges');
});

test('putting scale: 1st putts wide (10 ft = 60%), 2nd/3rd+ close-up linear 10 ft with edge clamp; placement keeps dots apart', () => {
  const W = SG.puttScale('1', [{ ft: 33 }]); assert.deepStrictEqual([W.mode, W.maxFt], ['wide', 35]); assert.strictEqual(SG.puttRadius(10, W, 100), 60);
  for (const g of ['2', '3']) {
    const C = SG.puttScale(g, [{ ft: 40 }]); assert.deepStrictEqual([C.mode, C.maxFt, C.rings, C.labels], ['close', 10, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]]);
    assert.deepStrictEqual([1, 2.5, 10, 14, 40].map(f => SG.puttRadius(f, C, 100)), [10, 25, 100, 100, 100], 'linear, beyond 10 ft at the edge');
  }
  const C = SG.puttScale('2', []), L = [{ ft: 2, dir: 'short' }, { ft: 2, dir: 'short' }, { ft: 2, dir: 'short' }, { ft: 2.2, dir: 'short' }, { ft: 1, dir: '' }, { ft: 1, dir: '' }, { ft: 18, dir: 'long' }, { ft: 20, dir: 'long' }];
  const P = SG.puttPlace(L, C, 180, 190, 168, 15);
  for (let i = 0; i < P.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y) >= 15, 'dots ' + i + '/' + j + ' overlap');
  assert.ok(Math.abs(P[0].y - (190 + 33.6)) < 1e-9 && Math.abs(P[0].x - 180) < 1e-9, 'first dot exactly at 2 ft short');
  assert.deepStrictEqual(P.map(p => p.beyond), [false, false, false, false, false, false, true, true]);
  P.slice(0, 4).forEach(p => assert.ok(Math.abs(Math.hypot(p.x - 180, p.y - 190) - 33.6) < 6, 'jitter stays close to 2 ft'));
});

test('putt markers: made / missed on a 2-putt hole / missed on a 3-putt+ hole; 3-putt hole count', () => {
  const S = SG.summarize({ holes: [
    { par: 4, finished: true, rows: [R(400, 'tee'), R(150, 'fairway'), R(25, 'green'), R(4, 'holed')] },                 // 2-putt
    { par: 3, finished: true, rows: [R(170, 'tee'), R(8, 'holed')] },                                                     // 1-putt
    { par: 4, finished: true, rows: [R(400, 'tee'), R(150, 'fairway'), R(40, 'green'), R(6, 'green'), R(2, 'holed')] }, // 3-putt
    { par: 5, finished: true, rows: [R(520, 'tee'), R(250, 'fairway'), R(90, 'fairway'), R(30, 'green'), R(8, 'green'), R(4, 'green'), R(2, 'holed')] }, // 4-putt
    { par: 4, finished: true, rows: [R(400, 'tee'), R(120, 'fairway'), R(15, 'holedx')] }                                  // chip-in, no putts
  ] });
  assert.deepStrictEqual(S.puttList.map(p => [p.hole, p.holePutts, SG.puttKind(p)]), [
    [1, 2, 'miss2'], [1, 2, 'made'], [2, 1, 'made'], [3, 3, 'miss3'], [3, 3, 'miss3'], [3, 3, 'made'],
    [4, 4, 'miss3'], [4, 4, 'miss3'], [4, 4, 'miss3'], [4, 4, 'made']]);
  assert.deepStrictEqual(SG.threePutts(S.puttList), { holes: 4, three: 2 });
  assert.deepStrictEqual(SG.threePutts([]), { holes: 0, three: 0 });
});


test("Scott's SG split (v125: 30 yd): short game <= 30 yd off the green, approach > 30 yd (par-3 tee incl.), approach buckets + proximity after", () => {
  // bucket edges: 30 = short, 30.5/45/59 = 30-60, 60 = 60-100, 100/130/160/200 start their ranges
  assert.strictEqual(SG.SHORT_MAX_YD, 30); assert.strictEqual(SG.SHORT_BUCKET, '0-30 yd');
  assert.deepStrictEqual([30.5, 45, 59.9, 60, 99, 100, 129, 130, 159, 160, 199, 200, 450].map(SG.apprBucket),
    ['30-60 yd', '30-60 yd', '30-60 yd', '60-100 yd', '60-100 yd', '100-130 yd', '100-130 yd', '130-160 yd', '130-160 yd', '160-200 yd', '160-200 yd', '200+ yd', '200+ yd']);
  const cat = (rows, par) => SG.analyzeHole({ par: par || 4, finished: true, rows }).shots.map(s => [s.cat, s.bucket]);
  assert.deepStrictEqual(cat([R(400, 'tee'), R(150, 'fairway'), R(30, 'rough'), R(31, 'sand'), R(25, 'green'), R(1, 'holed')]).slice(1, 4),
    [['approach', '130-160 yd'], ['short', '0-30 yd'], ['approach', '30-60 yd']], '30 yd = short game, 31 yd = approach');
  assert.deepStrictEqual(cat([R(400, 'tee'), R(150, 'fairway'), R(21, 'rough'), R(25, 'green'), R(1, 'holed')])[2], ['short', '0-30 yd'], '21 yd = short game (was approach under the v101-v124 20 yd rule)');
  assert.deepStrictEqual(cat([R(170, 'tee'), R(8, 'green'), R(1, 'holed')], 3)[0], ['approach', '160-200 yd'], 'par-3 tee shot = approach');
  assert.deepStrictEqual(cat([R(420, 'tee'), R(200, 'fairway'), R(8, 'green'), R(1, 'holed')])[0], ['tee', 'Tee shots']);
  const S = SG.summarize({ holes: [
    { par: 4, finished: true, rows: [R(400, 'tee'), R(150, 'fairway'), R(20, 'green'), R(1, 'holed')] },            // 150 -> 20 ft
    { par: 4, finished: true, rows: [R(400, 'tee'), R(140, 'fairway'), R(10, 'rough'), R(4, 'green'), R(1, 'holed')] }, // 140 -> 10 yd off = 30 ft; 10 yd chip = short
    { par: 4, finished: true, rows: [R(400, 'tee'), R(135, 'holedx')] },                                               // holed from 135 = 0 ft
    { par: 4, finished: true, rows: [R(400, 'tee'), R(145, 'fairway'), { dist: 145, loc: 'hazard', dir: '', pen: true }, R(12, 'green'), R(1, 'holed')] }, // 145 into hazard w/ penalty: left out; replayed 145 -> 12 ft
    { par: 3, finished: true, rows: [R(35, 'tee'), R(6, 'green'), R(1, 'holed')] }                                       // 35 yd par-3 tee = approach 30-60
  ] });
  const B = S.buckets['130-160 yd'];
  assert.deepStrictEqual([B.n, B.proxN, B.proxEx, B.proxFt], [5, 4, 1, (20 + 30 + 0 + 12) / 4]);
  assert.deepStrictEqual([S.buckets['30-60 yd'].n, S.buckets['30-60 yd'].proxFt, S.buckets['0-30 yd'].n], [1, 6, 1]);
  const appr = SG.APPR_BUCKETS.reduce((t, b) => t + S.buckets[b.id].n, 0);
  assert.strictEqual(appr, S.cats.approach.n, 'approach buckets add up to the category');
  near(SG.APPR_BUCKETS.reduce((t, b) => t + S.buckets[b.id].sg, 0), S.cats.approach.sg, 'approach bucket SG adds up');
  assert.strictEqual(S.buckets['0-30 yd'].n, S.cats.short.n);
  assert.deepStrictEqual([SG.proxAfterFt({ end: { lie: 'holed', dist: 0 }, penStrokes: 0 }), SG.proxAfterFt({ end: { lie: 'rough', dist: 7 }, penStrokes: 0 }), SG.proxAfterFt({ ob: true, end: { lie: 'fairway', dist: 150 }, penStrokes: 2 })], [0, 21, null]);
});


test('PDF-report helper (not used by the map): SG distance groups + distinct colours', () => {
  assert.deepStrictEqual(SG.REPORT_GROUPS.map(g => g.id), ['30-60', '60-100', '100-130', '130-160', '160-200', '200+']);
  assert.strictEqual(new Set(SG.REPORT_GROUPS.map(g => g.color)).size, 6);
  assert.deepStrictEqual([30, 31, 60, 129.9, 130, 200, null].map(SG.reportGroup), [null, '30-60', '60-100', '100-130', '130-160', '200+', null]);
  for (let y = 30.5; y < 400; y += 0.5) assert.strictEqual(SG.reportGroup(y) + ' yd', SG.apprBucket(y));
  assert.strictEqual(SG.PROX_BUCKETS.length, 18, 'in-app proximity rail is still 40..200 by 10 yd');
});

// v25 PDF report helpers
(function () {
  const assert = require('assert'); const SGm = require('../sg.js');
  assert.strictEqual(SGm.pdfSafe('20–60 yd · ✕ ›14 “x”'), '20-60 yd · x >14 "x"');
  assert.match(SGm.reportFileName('Lake Ridge: Back/Front · Nº1', 'Scott Léland', '2026-10-09T14:00:00'), /^Golf-Round-2026-10-09-Lake-Ridge-Back-Front-No?-?1-Scott-Leland\.pdf$/);
  assert.strictEqual(SGm.reportFileName('', '', '2026-10-09T14:00:00'), 'Golf-Round-2026-10-09.pdf');
  const segs = SGm.pinSegments([{ pin: 'backleft', gir: true, ft: 20 }, { pin: 'backleft', gir: false, dir: 'short' }, { pin: 'backleft', gir: true, ft: 10 }, { pin: 'center', gir: false, dir: 'short' }, { pin: 'center', gir: false, dir: 'left' }]);
  assert.deepStrictEqual(segs.map(s => [s.pin, s.holes, s.gir, Math.round(s.girPct), s.avgHitFt, s.missDirs]),
    [['backleft', 3, 2, 67, 15, { short: 1 }], ['center', 2, 0, 0, null, { short: 1, left: 1 }]]);
  console.log('pdf helpers ok');
})();

// v36 Finish-round / stub recovery
(function () {
  const assert = require('assert'); const SGm = require('../sg.js');
  const R = (d, l) => ({ dist: d, loc: l, dir: '', pen: false });
  const holes = Array.from({ length: 18 }, () => ({ par: 4, finished: true, rows: [R(400, 'tee'), R(150, 'fairway'), R(10, 'green'), R(1, 'holed')] }));
  const real = { id: 'a', date: '2026-10-08T17:00:00Z', course: '', holes };
  const stub = { id: 'b', date: '2026-10-08T16:00:00Z', course: 'Lakeridge', holes: Array.from({ length: 18 }, () => ({ par: 4, rows: [R('', 'tee')] })) };
  const other = { id: 'c', date: '2026-10-01T16:00:00Z', course: 'Other', holes: Array.from({ length: 18 }, () => ({ par: 4, rows: [R('', 'tee')] })) };
  assert.strictEqual(SGm.summarize(real).holesDone, 18, 'finished holes count');
  assert.ok(SGm.roundEmpty(stub) && !SGm.roundEmpty(real));
  const F = SGm.foldStubs([stub, real, other]);
  assert.deepStrictEqual(F.folded, ['b']); assert.deepStrictEqual(F.rounds.map(r => r.id), ['a', 'c']); assert.strictEqual(F.rounds[0].course, 'Lakeridge');
  assert.deepStrictEqual(SGm.foldStubs([real]).folded, []);
  const M = SGm.mergeRounds([real], [stub, other], false); assert.strictEqual(M.rounds.length, 3, 'merge never drops');
  console.log('stub fold ok');
})();
(function () { const assert = require('assert'); const SGm = require('../sg.js');
  // v104: only putts of 10 ft and in are putt misses; longer ones are lag putts
  assert.deepStrictEqual([0.5, 5.9, 6, 9.9, 10, 10.1, 19.9, 30, 50, 50.1].map(SGm.pmissGroup), ['0-6', '0-6', '6-10', '6-10', '6-10', null, null, null, null, null]);
  assert.deepStrictEqual(SGm.PMISS_GROUPS.map(g => g.id), ['6-10', '0-6']);
  assert.deepStrictEqual([10, 10.1, 40].map(SGm.lagPutt), [false, true, true]);
  // v105: only each hole's FIRST putt (n = 1) counts – the 2nd putt from 11 ft and the 2 ft tap-in below are ignored
  const PL = [{ n: 1, ft: 8, made: false, endFt: 5 }, { n: 1, ft: 12, made: false, endFt: 3 }, { n: 1, ft: 25, made: false, endFt: 3.5 }, { n: 1, ft: 40, made: true, endFt: 0 },
    { n: 1, ft: 10, made: false, endFt: 6 }, { n: 2, ft: 11, made: false, endFt: 1 }, { n: 2, ft: 2, made: true, endFt: 0 }];
  const lg = SGm.lagStats(PL);
  assert.deepStrictEqual([lg.attempts, lg.inside, lg.outside, lg.made, Math.round(lg.pct), lg.avgLeaveFt], [3, 2, 1, 1, 67, 6.5 / 3]);
  assert.deepStrictEqual(SGm.pmissList(PL).map(p => p.ft), [8, 10]); assert.deepStrictEqual(SGm.lagList(PL).map(p => p.ft), [12, 25, 40]);
  assert.deepStrictEqual(PL.map(SGm.firstPutt), [true, true, true, true, true, false, false]);
  const c = (d, ft) => SGm.pmissClass({ endDir: d, endFt: ft });
  assert.deepStrictEqual([c('short', 1), c('shortleft', 5), c('long', 4), c('long', 3), c('longleft', 2), c('longright', 5), c('left', 1), c('', 2)], ['short', 'short', 'long', 'long', 'long', 'long', 'left', 'nodir']);
  assert.deepStrictEqual([c('long', 1), c('longleft', 1), SGm.pmissClass({ ft: 9, endDir: 'longright', endFt: 1.5 }), SGm.pmissClass({ ft: 20, endDir: 'longright', endFt: 2 })], ['nearlong', 'left', 'right', 'right'], 'v376: 12 in from 8 ft and in, 18 in from 9–15 ft, 2 ft from 16–29 ft');
  const st = SGm.pmissStats([{ made: true }, { made: false, endDir: 'short', endFt: 2 }, { made: false, endDir: 'right', endFt: 1 }]);
  assert.deepStrictEqual([st.attempts, st.made, st.misses, st.pct.short, st.pct.right], [3, 1, 2, 50, 50]); console.log('pmiss ok'); })();

test('pmissScale: linear rings per putt-miss group, shrink to data, capped', () => {
  const g = id => SG.PMISS_GROUPS.find(x => x.max === id);
  assert.deepStrictEqual(SG.pmissScale(g(6), []), { step: 1, max: 5 });
  assert.deepStrictEqual(SG.pmissScale(g(10), [2, 4.5]), { step: 1, max: 5 });
  assert.deepStrictEqual(SG.pmissScale(g(10), [9]), { step: 1, max: 6 }); // capped at 6 ft (› beyond)
});

test('arrivalDepth: pin high / long / short for the shot that reached the green', () => {
  assert.strictEqual(SG.arrivalDepth('left', 30), 'pin high'); assert.strictEqual(SG.arrivalDepth('right', 3), 'pin high');
  assert.strictEqual(SG.arrivalDepth('longleft', 2), 'pin high'); assert.strictEqual(SG.arrivalDepth('short', 1.5), 'pin high');
  assert.strictEqual(SG.arrivalDepth('longright', 9), 'long'); assert.strictEqual(SG.arrivalDepth('long', 2.5), 'long');
  assert.strictEqual(SG.arrivalDepth('shortleft', 12), 'short'); assert.strictEqual(SG.arrivalDepth('', 12), '');
});

test('club + layup: club kept on shots, layup tee shot excluded from SG entirely', () => {
  const R = (d, l, dir, x) => Object.assign({ dist: d, loc: l, dir: dir || '', pen: false }, x || {});
  const rows = [R(400, 'tee', '', { club: '3W' }), R(160, 'fairway', '', { club: '7i' }), R(20, 'green', 'right'), R(2, 'holed')];
  const h = { par: 4, finished: true, rows }, lay = { par: 4, finished: true, rows: rows.map((r, i) => i ? r : Object.assign({}, r, { layup: true })) };
  const a = SG.analyzeHole(h, 'pga'), b = SG.analyzeHole(lay, 'pga');
  assert.deepStrictEqual(a.shots.map(s => s.club), ['3W', '7i', 'Putter', 'Putter']); // v266: putts are the putter's
  assert.ok(!a.shots[0].layup && b.shots[0].layup && b.shots[0].sg === 0 && Math.abs(b.shots[0].sgRaw - a.shots[0].sg) < 1e-9);
  const mk = hole => ({ id: 'x', date: '2026-10-10', baseline: 'pga', holes: [hole].concat(Array.from({ length: 17 }, () => ({ par: 4, rows: [R('', 'tee')] }))) });
  const Sa = SG.summarize(mk(h), 'pga'), Sb = SG.summarize(mk(lay), 'pga');
  assert.strictEqual(Sb.cats.tee.n, 0); assert.strictEqual(Sb.cats.tee.sg, 0); assert.strictEqual(Sa.cats.tee.n, 1);
  assert.ok(Math.abs(Sb.sgTotal - (Sa.sgTotal - a.shots[0].sg)) < 1e-9); assert.strictEqual(Sb.layups, 1);
  assert.strictEqual(Sb.strokes, Sa.strokes); // score unchanged
  // old rows without club/layup still work
  assert.deepStrictEqual(SG.analyzeHole({ par: 4, finished: true, rows: [R(400, 'tee'), R(2, 'holed')] }, 'pga').shots[0].club, '');
});

test('v110 stats: putts made inside 10 ft, averages, last n', () => {
  const L = [{ ft: 10, made: true }, { ft: 10.5, made: true }, { ft: 3, made: false }, { ft: 2, made: true }, { ft: 0, made: true }, { ft: 25, made: false }];
  assert.deepStrictEqual(SG.puttsInside10(L), { attempts: 3, made: 2, pct: 200 / 3 }); // 10 ft counts, 10.5 / 25 do not, 0 (no distance) skipped
  assert.deepStrictEqual(SG.puttsInside10([{ ft: 30, made: true }]), { attempts: 0, made: 0, pct: null });
  // every putt counts, not just the first: a missed 8 footer then a made 2 footer = 1 of 2
  const r = { holes: [{ par: 3, finished: true, rows: [{ dist: 160, loc: 'tee' }, { dist: 8, loc: 'green' }, { dist: 2, loc: 'holed' }] }] };
  const S = SG.summarize(r, 'pga'); assert.deepStrictEqual(S.puttList.map(p => p.ft), [8, 2]); assert.deepStrictEqual(SG.puttsInside10(S.puttList), { attempts: 2, made: 1, pct: 50 });
  assert.strictEqual(SG.trendAvg([1, null, 3]), 2); assert.strictEqual(SG.trendAvg([null]), null); assert.strictEqual(SG.trendAvg([]), null);
  assert.deepStrictEqual(SG.lastN([1, 2, 3, 4, 5, 6], 5), [2, 3, 4, 5, 6]); assert.deepStrictEqual(SG.lastN([1, 2], 5), [1, 2]); assert.deepStrictEqual(SG.lastN([1, 2], 0), [1, 2]);
});

test('v125 stats: SG by first-putt distance and by short-game lie / distance', () => {
  const R = (d, l) => ({ dist: d, loc: l, dir: '', pen: false });
  const holes = [
    { par: 4, finished: true, rows: [R(380, 'tee'), R(15, 'bunker'), R(4, 'holed')] },            // bunker 15 yd; 1st putt 4 ft made
    { par: 4, finished: true, rows: [R(400, 'tee'), R(25, 'rough'), R(7, 'green'), R(2, 'holed')] }, // rough 25 yd (20-30); 7 ft then 2 ft
    { par: 3, finished: true, rows: [R(150, 'tee'), R(8, 'fairway'), R(30, 'green'), R(3, 'holed')] }, // fairway 8 yd; 30 ft 2-putt
    { par: 3, finished: true, rows: [R(160, 'tee'), R(25, 'holed')] },                         // 25 ft (in 10-25) made
    { par: 4, finished: true, rows: [R(380, 'tee'), R(12, 'trees'), R(10, 'green'), R(5, 'holed')] }, // recovery 12 yd: distance only; 10 ft, then 5 ft
    { par: 4, finished: true, rows: [R(380, 'tee'), R(40, 'fairway'), R(30, 'deep'), R(9.9, 'holed')] }, // 40 yd not a chip; deep rough 30 yd (20-30)
    { par: 4, finished: false, rows: [R(380, 'tee'), R(5, 'rough'), R(3, 'green')] }];                       // unfinished: left out
  const r = { holes: holes.concat(Array.from({ length: 11 }, () => ({ par: 4, rows: [R('', 'tee')] }))) };
  const S = SG.summarize(r, 'pga'), B = SG.statBuckets(S), A = holes.map(h => SG.analyzeHole(h, 'pga'));
  const sgOf = (k, f) => A[k].shots.filter(f).reduce((t, s) => t + s.sg, 0), onG = s => s.start.lie === 'green';
  assert.deepStrictEqual(Object.keys(B.putt), ['u5', 'f5', 'f10', 'o25']);
  assert.deepStrictEqual(['u5', 'f5', 'f10', 'o25'].map(k => [B.putt[k].n, B.putt[k].made]), [[1, 1], [2, 1], [2, 1], [1, 0]]);
  near(B.putt.f5.sg, sgOf(1, onG) + sgOf(5, onG), '5-10 ft = all putts on holes whose 1st putt was 7 and 9.9 ft');
  near(B.putt.f10.sg, sgOf(3, onG) + sgOf(4, onG), '10-25 ft: 25 (included) and 10 (included)');
  near(B.putt.o25.sg, sgOf(2, onG), 'over 25 ft');
  assert.deepStrictEqual(['rough', 'fairway'].map(k => B.chipLie[k].n), [2, 1]); // bunker shots are not in By lie
  assert.strictEqual(B.bunker.n, 1); near(B.bunker.sg, A[0].shots[1].sg, 'bunker'); assert.deepStrictEqual([B.bunker.tries, B.bunker.saves], [1, 1], 'out of the sand to 4 ft and in = a sand save'); near(B.chipLie.rough.sg, A[1].shots[1].sg + A[5].shots[2].sg, 'rough + deep rough');
  assert.deepStrictEqual(['c10', 'c20', 'c30'].map(k => B.chipDist[k].n), [1, 2, 2]); // v386: with the 15 yd bunker shot
  near(B.chipDist.c20.sg, A[4].shots[1].sg + A[0].shots[1].sg, '10-20 yd: the recovery shot and the bunker shot');
  assert.strictEqual(SG.chipBand(10), 'c10'); assert.strictEqual(SG.chipBand(10.5), 'c20'); assert.strictEqual(SG.chipBand(30), 'c30'); assert.strictEqual(SG.chipBand(30.5), null);
  assert.strictEqual(SG.puttBand(4.9), 'u5'); assert.strictEqual(SG.puttBand(5), 'f5'); assert.strictEqual(SG.puttBand(25), 'f10'); assert.strictEqual(SG.puttBand(25.1), 'o25');
  assert.strictEqual(SG.CHIP_MAX_YD, 30); assert.strictEqual(SG.SHORT_MAX_YD, 30);
  // v125: one 30-yd cutoff – the chipping distance bands are exactly the ARG (short game) shots
  near(['c10', 'c20', 'c30'].reduce((t, k) => t + B.chipDist[k].sg, 0), S.cats.short.sg, 'distance bands add up to ARG');
  assert.strictEqual(['c10', 'c20', 'c30'].reduce((t, k) => t + B.chipDist[k].n, 0), S.cats.short.n);
  near(SG.bucketAvg([{ n: 2, sg: -0.4 }, { n: 0, sg: 0 }, null, { n: 1, sg: 0.1 }]), -0.1, 'weighted per shot'); assert.strictEqual(SG.bucketAvg([{ n: 0, sg: 0 }]), null);
  assert.strictEqual(SG.puttGroup(3) != null, true, 'the putt-map bands are untouched');
});

test('v126 putt misses: first-putt miss grid by direction and distance band; stats PDF name', () => {
  const R = (d, l, dir) => ({ dist: d, loc: l, dir: dir || '', pen: false });
  const holes = [
    { par: 4, finished: true, rows: [R(380, 'tee'), R(8, 'green'), R(2, 'green', 'longright'), R(1, 'holed', 'short')] }, // 8 ft missed long right (2nd putt's miss is not a first putt)
    { par: 4, finished: true, rows: [R(380, 'tee'), R(3, 'green'), R(1, 'holed', 'L')] },          // 3 ft missed, old letter L = left
    { par: 3, finished: true, rows: [R(150, 'tee'), R(30, 'green'), R(4, 'holed', 'short')] },     // 30 ft missed short
    { par: 3, finished: true, rows: [R(150, 'tee'), R(4, 'holed')] },                               // 4 ft made
    { par: 4, finished: true, rows: [R(380, 'tee'), R(12, 'green'), R(2, 'holed')] },               // 12 ft missed, no direction
    { par: 4, finished: true, rows: [R(380, 'tee'), R(9, 'green'), R(3, 'holed', 'longright')] }];  // 9 ft missed long right
  const r = { holes: holes.concat(Array.from({ length: 12 }, () => ({ par: 4, rows: [R('', 'tee')] }))) };
  const S = SG.summarize(r, 'pga'), G = SG.puttMissGrid(S.puttList, 'all');
  assert.deepStrictEqual([G.putts, G.made, G.misses, G.nodir, G.withDir, G.top], [6, 1, 5, 1, 4, 'longright']);
  assert.deepStrictEqual(G.counts, { longleft: 0, long: 0, longright: 2, left: 1, right: 0, shortleft: 0, short: 1, shortright: 0 });
  near(G.pct.longright, 50, 'share of misses with a direction'); near(G.madePct, 100 / 6, 'made %');
  assert.deepStrictEqual(G.side, { left: 1, right: 2, short: 1, long: 2 });
  const B = SG.statBuckets(S);
  for (const k of ['u5', 'f5', 'f10', 'o25']) { const g = SG.puttMissGrid(S.puttList, k); assert.deepStrictEqual([g.putts, g.made], [B.putt[k].n, B.putt[k].made], 'same first putts as SG by first-putt distance: ' + k); }
  assert.deepStrictEqual(SG.puttMissGrid(S.puttList, 'f5').counts.longright, 2);
  assert.strictEqual(SG.puttMissGrid(S.puttList, 'f10').nodir, 1);
  assert.strictEqual(SG.puttMissGrid([], 'all').top, null);
  assert.strictEqual(SG.statsFileName('Scott', 'All rounds', '2026-11-01T18:00:00'), 'Golf-Stats-2026-11-01-All-rounds-Scott.pdf');
  assert.strictEqual(SG.statsFileName('', 'Last 5', '2026-11-01T18:00:00'), 'Golf-Stats-2026-11-01-Last-5.pdf');
});

test('v127 avg 2nd putt: next putt length after a missed 1st putt that stayed on the green, by band', () => {
  const L = [
    { hole: 1, n: 1, ft: 8, made: false, endFt: 3, endLie: 'green' }, { hole: 1, n: 2, ft: 3, made: true, endFt: 0, endLie: 'holed' },
    { hole: 2, n: 1, ft: 6, made: false, endFt: 4, endLie: 'green' }, { hole: 2, n: 2, ft: 4, made: true, endFt: 0, endLie: 'holed' },
    { hole: 3, n: 1, ft: 7, made: true, endFt: 0, endLie: 'holed' },                       // made: not counted
    { hole: 4, n: 1, ft: 9, made: false, endFt: 30, endLie: 'fringe' },                    // rolled off the green: not counted
    { hole: 5, n: 1, ft: 30, made: false, endFt: 2.5, endLie: 'green' }, { hole: 5, n: 2, ft: 2.5, made: true, endFt: 0, endLie: 'holed' }];
  assert.deepStrictEqual(SG.puttMissGrid(L, 'f5').second, { n: 2, avg: 3.5 });
  assert.deepStrictEqual(SG.puttMissGrid(L, 'all').second, { n: 3, avg: 9.5 / 3 });
  assert.deepStrictEqual(SG.puttMissGrid(L, 'u5').second, { n: 0, avg: null });
});

// v156 – Scott's beta bugs 1 + 3: a Dir is read along the player's line to the pin, not from the tee.
// Rows as the app stores them: the last row is the spot the hole was finished FROM ('holed' on the green, 'holedx' off it).
test('directions follow the line from the ball to the pin (v156)', () => {
  const R = (dist, loc, dir) => ({ dist, loc, dir: dir || '', pen: false });
  const ang = rows => SG.analyzeHole({ par: 4, finished: true, rows }, 'pga').shots.map(s => s.ang);
  // 20 ft pin high left (9 o'clock = 180), putt 10 ft long -> past the hole (3 o'clock = 0), then 5 ft short -> same side (0)
  assert.deepStrictEqual(ang([R(380, 'tee'), R(100, 'fairway'), R(20, 'green', 'left'), R(10, 'green', 'long'), R(5, 'holed', 'short')]).slice(1, 4), [180, 0, 0]);
  // from the left side a miss left goes toward 12 o'clock (90); from the right side a miss left goes toward 6 o'clock (270)
  assert.strictEqual(ang([R(380, 'tee'), R(100, 'fairway'), R(20, 'green', 'left'), R(4, 'holed', 'left')])[2], 90);
  assert.strictEqual(ang([R(380, 'tee'), R(100, 'fairway'), R(20, 'green', 'right'), R(4, 'holed', 'left')])[2], 270);
  // a chip from pin high left in the rough that goes long finishes at 3 o'clock
  assert.strictEqual(ang([R(380, 'tee'), R(100, 'fairway'), R(15, 'rough', 'left'), R(8, 'holed', 'long')])[2], 0);
  // from straight in front nothing changes: long = 12 o'clock (90)
  assert.strictEqual(ang([R(380, 'tee'), R(100, 'fairway'), R(20, 'holed', 'long')])[1], 90);
  // putt map start spots use the true spot: the 2nd putt starts at 3 o'clock
  const S = SG.summarize({ v: 3, dv: 2, id: 'x', holes: [{ par: 4, finished: true, rows: [R(380, 'tee'), R(100, 'fairway'), R(20, 'green', 'left'), R(10, 'holed', 'long')] }] }, 'pga');
  assert.strictEqual(S.holesDone, 1); assert.deepStrictEqual(S.puttList.map(p => p.ang), [180, 0]);
});
test('distance hit adds when the ball goes long (v156)', () => {
  const R = (dist, loc, dir) => ({ dist, loc, dir: dir || '', pen: false });
  const hit = (rows, k) => SG.analyzeHole({ par: 4, finished: true, rows }, 'pga').shots[k].hit;
  assert.strictEqual(hit([R(380, 'tee'), R(100, 'fairway'), R(20, 'holedx', 'long')], 1), 120, '100 yd, 20 long = 120 hit');
  assert.strictEqual(hit([R(380, 'tee'), R(100, 'fairway'), R(20, 'holedx', 'short')], 1), 80, '100 yd, 20 short = 80 hit');
  assert.strictEqual(hit([R(380, 'tee'), R(150, 'fairway'), R(20, 'holedx', 'left')], 1), 151, 'pin high left by the green = straight line');
  assert.strictEqual(hit([R(400, 'tee'), R(150, 'holedx', 'left')], 0), 250, 'a missed fairway keeps the forward distance');
  assert.strictEqual(hit([R(380, 'tee'), R(100, 'holedx')], 1), 100, 'holed out from the fairway = the full distance');
  // v230: far from the green, Long is not "past the pin"
  assert.strictEqual(hit([R(458, 'tee'), R(284, 'fairway', 'long'), R(20, 'green'), R(2, 'holed')], 0), 174, 'tee Long = hole minus leftover, not 458+284=742');
  assert.strictEqual(hit([R(513, 'tee'), R(250, 'fairway', 'longleft'), R(20, 'green'), R(2, 'holed')], 0), 263, 'tee Long left keeps the forward distance');
});

test('v230: tee-shot drive distance ignores Long-far-from-green and impossible lengths; SG is unchanged', () => {
  const R = (dist, loc, dir, extra) => Object.assign({ dist, loc, dir: dir || '', pen: false }, extra || {});
  const hole = (par, rows) => ({ par, finished: true, rows });
  const tee = (par, rows) => {
    const h = hole(par, rows);
    const a = SG.analyzeHole(h, 'pga');
    const S = SG.summarize({ holes: [h] }, 'pga');
    return { hit: a.shots[0].hit, sg: a.shots[0].sg, holeSG: a.sg, map: S.teeMap[0] };
  };
  const longDir = [R(458, 'tee', '', { club: 'Driver' }), R(284, 'fairway', 'long'), R(20, 'green'), R(2, 'holed')];
  const noDir = [R(458, 'tee', '', { club: 'Driver' }), R(284, 'fairway'), R(20, 'green'), R(2, 'holed')];
  const A = tee(5, longDir), B = tee(5, noDir);
  assert.strictEqual(A.hit, 174);
  assert.strictEqual(B.hit, 174);
  assert.strictEqual(A.sg, B.sg, 'strokes gained does not use the Long-add formula');
  assert.strictEqual(A.map.hit, 174);
  assert.strictEqual(A.map.pen, false);

  // sanity guard: 520 − 20 = 500 yd, over the 450 yd cap
  const D = tee(5, [R(520, 'tee', '', { club: 'Driver' }), R(20, 'fairway'), R(10, 'green'), R(1, 'holed')]);
  assert.strictEqual(D.hit, null, '500 yd computed drive (>450 and longer than a short leftover allows past the hole) is left out');
  assert.ok(D.map.hit == null, 'tee map also leaves the impossible drive out');

  // under the cap, a normal 250 yd drive still counts; slightly past a short hole still counts
  const E = tee(4, [R(400, 'tee'), R(150, 'fairway'), R(15, 'green'), R(2, 'holed')]);
  assert.strictEqual(E.hit, 250);
  const F = tee(4, [R(300, 'tee'), R(20, 'green', 'long'), R(2, 'holed')]);
  assert.ok(F.hit > 300 && F.hit <= 340, 'a drive a little past a short green still counts: ' + F.hit);

  // 9-hole round with a hazard-penalty tee shot and a Long-dir par 5
  const R2 = (d, loc, dir, club, pen) => ({ dist: d, loc, dir: dir || '', pen: !!pen, club: club || '' });
  const par = [5, 4, 3, 5, 4, 3, 4, 3, 5];
  const yards = [513, 327, 150, 466, 365, 140, 291, 155, 458];
  const to = [250, 60, null, 240, 120, null, 70, null, 284];
  const dir = ['', '', '', 'left', 'left', '', 'right', '', 'long'];
  const club = ['Driver', 'Driver', '', 'Driver', 'Driver', '', 'Driver', '', 'Driver'];
  const holes = par.map((p, i) => {
    if (p === 3) return hole(3, [R2(yards[i], 'tee'), R2(18, 'green'), R2(2, 'holed')]);
    if (i === 3) return hole(5, [R2(yards[i], 'tee', '', 'Driver'), R2(40, 'hazard', 'left', '', true), R2(18, 'green'), R2(2, 'holed')]); // hazard + drop on hole 4
    return hole(p, [R2(yards[i], 'tee', '', club[i]), R2(to[i], 'fairway', dir[i]), R2(18, 'green'), R2(2, 'holed')]);
  });
  const S = SG.summarize({ v: 3, holes }, 'pga');
  assert.strictEqual(S.holes.length, 9);
  assert.strictEqual(S.holesDone, 9);
  const drives = S.teeMap.filter(m => !m.layup && m.kind !== 'ob' && !m.pen && m.hit != null && m.club === 'Driver');
  const hits = drives.map(m => m.hit);
  assert.ok(!hits.some(h => h > 450), 'no impossible drive in the 9-hole round: ' + hits.join(','));
  assert.ok(S.teeMap.some(m => m.pen), 'hazard-penalty tee shot is flagged and left out of drives');
  const h9 = S.teeMap.filter(m => m.hole === 9)[0];
  assert.strictEqual(h9.hit, 174, 'hole 9 Long dir is 458-284, not 742');
  assert.ok(hits.indexOf(174) >= 0);
  // SG on the Long-dir hole equals the same hole without Long
  const sgLong = S.holes[8].shots[0].sg;
  const sgPlain = SG.analyzeHole(hole(5, [R2(458, 'tee', '', 'Driver'), R2(284, 'fairway'), R2(18, 'green'), R2(2, 'holed')]), 'pga').shots[0].sg;
  assert.strictEqual(sgLong, sgPlain);
});

test('v157 (Scott): pin-high right, chip long -> finishes left of the pin (9 o\'clock on the map), chip played from 3 o\'clock', () => {
  const R = (d, l, x) => Object.assign({ dist: d, loc: l, dir: '', pen: false }, x || {});
  const a = SG.analyzeHole({ par: 4, rows: [R(380, 'tee'), R(150, 'fairway'), R(20, 'rough', { dir: 'right' }), R(15, 'green', { dir: 'long' }), R(2, 'green', { dir: 'left' }), R(1, 'green', { holeOut: true })] }, 'pga');
  const chip = a.shots[2];
  assert.strictEqual(chip.fromAng, 0, 'played from the right of the pin (3 o\'clock)');
  assert.strictEqual(chip.ang, 180, 'long from the golfer = past the pin on the far side = left of the pin on the map');
  assert.strictEqual(a.shots[3].fromAng, 180, 'first putt starts from there');
  assert.strictEqual(a.shots[3].ang, 90, 'putt missed left (golfer\'s view from 9 o\'clock) = toward the back of the green');
});

test('slug for backup file names', () => {
  assert.strictEqual(SG.slug('Scott Leland'), 'scott-leland');
  assert.strictEqual(SG.slug('  Quincy  '), 'quincy');
  assert.strictEqual(SG.slug(''), '');
  assert.strictEqual(SG.slug('backup'), 'backup-player');
});

test('v231: Long + non-fairway short leftover is past the green; Long + fairway or a long leftover is ignored', () => {
  const R = (dist, loc, dir, extra) => Object.assign({ dist, loc, dir: dir || '', pen: false }, extra || {});
  const hole = (par, rows) => ({ par, finished: true, rows });
  const hit = (rows, k) => SG.analyzeHole(hole(4, rows), 'pga').shots[k].hit;
  const sum = (par, rows) => SG.summarize({ holes: [hole(par, rows)] }, 'pga');

  assert.strictEqual(SG.LONG_PAST_MAX_YD, 60);
  assert.strictEqual(SG.effectiveDir('long', 'rough', 25), 'long');
  assert.strictEqual(SG.effectiveDir('long', 'fairway', 25), '');
  assert.strictEqual(SG.effectiveDir('longleft', 'fairway', 25), 'left');
  assert.strictEqual(SG.effectiveDir('long', 'rough', 284), '');
  assert.strictEqual(SG.effectiveDir('long', 'green', 18), 'long');

  // drivable par 4 over the green into rough, 25 left → 320+25
  const overRows = [R(320, 'tee', '', { club: 'Driver' }), R(25, 'rough', 'long'), R(8, 'green'), R(2, 'holed')];
  const overPlain = [R(320, 'tee', '', { club: 'Driver' }), R(25, 'rough'), R(8, 'green'), R(2, 'holed')];
  const A = SG.analyzeHole(hole(4, overRows), 'pga'), B = SG.analyzeHole(hole(4, overPlain), 'pga');
  assert.strictEqual(A.shots[0].hit, 345);
  assert.strictEqual(A.shots[0].dir, 'long');
  assert.strictEqual(A.shots[0].sg, B.shots[0].sg, 'SG does not use the Long-add formula');
  const So = sum(4, overRows);
  assert.strictEqual(So.teeMap[0].hit, 345);
  assert.strictEqual(So.teeMap[0].dir, 'long');
  assert.strictEqual(So.teeMap[0].fairway, false);
  assert.strictEqual(So.girMap.length, 1, 'on the green in two after going through is still a GIR');
  assert.strictEqual(SG.proxAfterFt(A.shots[0]), SG.proxAfterFt(B.shots[0]), 'proximity uses leftover, not hit');

  // Long + fairway, even 25 left, is ignored
  const fw = sum(4, [R(320, 'tee'), R(25, 'fairway', 'long'), R(8, 'green'), R(2, 'holed')]);
  assert.strictEqual(fw.holes[0].shots[0].hit, 295);
  assert.strictEqual(fw.holes[0].shots[0].dir, '');
  assert.strictEqual(fw.teeMap[0].fairway, true);
  assert.strictEqual(fw.apprOver, 0, 'Long + fairway is not an over-green miss');

  // Long + rough 284 left is not added
  const far = sum(5, [R(458, 'tee'), R(284, 'rough', 'long'), R(20, 'green'), R(2, 'holed')]);
  assert.strictEqual(far.holes[0].shots[0].hit, 174);
  assert.strictEqual(far.holes[0].shots[0].dir, '');
  assert.strictEqual(far.apprOver, 0);

  // Approach from the fairway, missed long in the rough: still past the pin
  const ap = sum(4, [R(400, 'tee'), R(150, 'fairway'), R(20, 'rough', 'long'), R(8, 'green'), R(2, 'holed')]);
  assert.strictEqual(ap.holes[0].shots[1].hit, 170);
  assert.strictEqual(ap.apprOver, 1);
  assert.strictEqual(ap.apprMiss[0].dir, 'long');

  // Approach Long + fairway leftover is ignored (old saved data)
  const apFw = sum(4, [R(400, 'tee'), R(160, 'fairway'), R(80, 'fairway', 'long'), R(10, 'green'), R(2, 'holed')]);
  assert.strictEqual(apFw.holes[0].shots[1].hit, 80);
  assert.strictEqual(apFw.holes[0].shots[1].dir, '');
  assert.strictEqual(apFw.apprOver, 0);

  // On-green Long is still a real past-the-pin finish (GIR, not an approach "over" miss)
  const gir = sum(4, [R(400, 'tee'), R(150, 'fairway'), R(18, 'green', 'long'), R(2, 'holed')]);
  assert.strictEqual(gir.holes[0].shots[1].dir, 'long');
  assert.ok(gir.apprMiss.length === 0, 'a long finish on the green is still a GIR');
  assert.strictEqual(SG.arrivalDepth(gir.girMap[0].dir, gir.girMap[0].ft), 'long');

  // holedx 20 long still adds (existing v156)
  assert.strictEqual(hit([R(380, 'tee'), R(100, 'fairway'), R(20, 'holedx', 'long')], 1), 120);

  // 450 / 40 guard still applies to a through-the-green drive
  assert.strictEqual(SG.analyzeHole(hole(4, [R(320, 'tee'), R(50, 'rough', 'long'), R(8, 'green'), R(2, 'holed')]), 'pga').shots[0].hit, null);
});

test('v386: strokes gained in four areas like the PGA Tour; the total is unchanged and sand from 30-50 yd stays in the distance bands', () => {
  const R = (d, l) => ({ dist: d, loc: l, dir: '', pen: false }), r = { holes: [
    { par: 4, finished: true, rows: [R(400, 'tee'), R(42, 'bunker'), R(12, 'bunker'), R(6, 'green'), R(1, 'holed')] },
    { par: 4, finished: true, rows: [R(400, 'tee'), R(60, 'bunker'), R(20, 'rough'), R(3, 'holed')] }] };
  const S = SG.summarize(r, 'pga'), B = SG.statBuckets(S); assert.deepStrictEqual(Object.keys(S.cats), ['tee', 'approach', 'short', 'putting']);
  near(Object.values(S.cats).reduce((t, c) => t + c.sg, 0), S.sgTotal, 'areas add up to the total'); assert.strictEqual(S.cats.short.n, 3); assert.strictEqual(S.cats.approach.n, 1, 'a 60 yd bunker shot is an approach');
  near(['c10', 'c20', 'c30'].reduce((t, k) => t + B.chipDist[k].sg, 0), S.cats.short.sg, 'bands add up to ARG'); assert.deepStrictEqual([B.bunker.n, B.bunker.tries, B.bunker.saves], [2, 1, 0]);
});

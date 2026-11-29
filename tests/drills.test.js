// v280: the drill library and engine (drills.js) – the counts Scott asked for, assign-with-swap, levels. Run: node --test tests/drills.test.js
const test = require('node:test'), assert = require('assert');
const D = require('../drills.js'), MY = require('../mygame.js'), SG = require('../sg.js'), PLAN = require('../plan.js'), ARC = require('./fixtures/arcade-78.js');
const NOW = Date.parse('2026-11-28T18:00:00'), DAY = 864e5, day = n => new Date(NOW - n * DAY).toISOString();
const log = (id, lv, score, n) => ({ id: 'x' + n, date: day(n), spoke: 'short', min: 15, drill: id, lv, score });

test('the library: 5 putting, 6 lag, 3 speed, 5 short chips, 5 long chips, 3 flop, 5 bunker – all complete', () => {
  const n = k => D.inCat(k).length;
  assert.deepStrictEqual([n('putt'), n('lag'), n('speed'), n('chipShort'), n('chipLong'), n('flop'), n('bunker')], [5, 6, 3, 5, 5, 3, 5]);
  const ids = new Set(); D.LIB.forEach(d => {
    assert.ok(!ids.has(d.id), 'unique id ' + d.id); ids.add(d.id); assert.ok(/^[a-z0-9]{2,20}$/.test(d.id), d.id);
    assert.ok(D.cat(d.cat), d.id + ' has a group'); assert.ok(d.setup && d.how && d.unit && d.min > 0 && d.of > 0, d.id);
    assert.strictEqual(d.lv.length, 3, d.id + ' has 3 levels'); d.lv.forEach(l => assert.ok(l[0] && l[1] > 0 && l[1] <= d.of, d.id + ' level goal fits'));
    assert.ok(d.fixes.length, d.id + ' says what it fixes');
    assert.ok((MY.FOCUS[D.cat(d.cat).spoke] || []).indexOf(D.focusOf(d)) >= 0, d.id + ' logs under one of its area\'s focuses');
  });
});

test('the group follows the plan item: speed for lag running long, long chips when they lose more, flop for high soft shots', () => {
  assert.deepStrictEqual(D.catsFor({ k: 'short', focus: 'Short putts – start line' }), ['putt']);
  assert.strictEqual(D.catsFor({ k: 'lag', focus: 'Lag speed – finishing long', fam: 'lag:long' })[0], 'speed');
  assert.strictEqual(D.catsFor({ k: 'lag', focus: 'Downhill speed', fam: 'lag:long' })[0], 'speed');
  assert.strictEqual(D.catsFor({ k: 'lag', focus: 'Lag putts – finishing short', fam: 'lag:short' })[0], 'lag');
  assert.strictEqual(D.catsFor({ k: 'chip', focus: 'Chips finishing short', sub: 'chipLong' })[0], 'chipLong');
  assert.strictEqual(D.catsFor({ k: 'chip', focus: 'Chipping – landing spot and roll' })[0], 'chipShort');
  assert.strictEqual(D.catsFor({ k: 'chip', focus: 'Chipping – high, soft shots', sub: 'chipShort' })[0], 'flop');
  assert.deepStrictEqual(D.catsFor({ k: 'bunker', focus: 'Getting out first time' }), ['bunker']);
  assert.strictEqual(D.pick({ k: 'drive', focus: 'Tee shots missing left' }, []), null, 'no full-swing drills yet');
});

test('assigned: the drill that fixes the miss first; Swap stays in the group and goes round', () => {
  const it = { k: 'lag', focus: 'Lag speed – finishing short', fam: 'lag:short' };
  const a = D.pick(it, [], 0, NOW); assert.strictEqual(a.cat.k, 'lag'); assert.ok(a.fit && a.drill.fixes.indexOf('short') >= 0, a.drill.id); assert.ok(!a.swapped);
  const seen = [0, 1, 2, 3, 4, 5].map(s => D.pick(it, [], s, NOW).drill.id); assert.strictEqual(new Set(seen).size, 6, 'six different lag drills'); assert.ok(seen.every(id => D.drill(id).cat === 'lag'));
  assert.strictEqual(D.pick(it, [], 6, NOW).drill.id, seen[0], 'swap goes round'); assert.ok(D.pick(it, [], 1, NOW).swapped);
  // long misses → the fringe stop (fixes long) beats past-not-far (fixes short)
  const L = D.ranked('lag', { fam: 'lag:long' }, [], NOW).map(x => x.d.id); assert.ok(L.indexOf('fringe') < L.indexOf('pastzone'));
});

test('variety: a drill done today drops behind the others that fit the same miss', () => {
  const it = { k: 'short', focus: 'Short putts – start line (missing left)', fam: 'short:left' };
  const first = D.pick(it, [], 0, NOW).drill.id; assert.strictEqual(first, 'gate');
  assert.notStrictEqual(D.pick(it, [log('gate', 1, 8, 0)], 0, NOW).drill.id, 'gate');
});

test('levels: Easy to start, the goal twice running → up, under 60 % twice → down, a hand-picked level starts its own count', () => {
  assert.strictEqual(D.levelOf([], 'gate'), 1);
  assert.strictEqual(D.levelOf([log('gate', 1, 8, 3)], 'gate'), 1, 'one goal is not enough');
  assert.strictEqual(D.levelOf([log('gate', 1, 8, 3), log('gate', 1, 9, 2)], 'gate'), 2);
  assert.strictEqual(D.levelOf([log('gate', 1, 8, 4), log('gate', 1, 6, 3), log('gate', 1, 8, 2)], 'gate'), 1, 'not running');
  const up = [log('gate', 1, 8, 6), log('gate', 1, 8, 5)]; assert.strictEqual(D.levelOf(up.concat([log('gate', 2, 3, 4), log('gate', 2, 4, 3)]), 'gate'), 1, 'under 60 % of 8 twice → back down');
  assert.strictEqual(D.levelOf(up.concat([log('gate', 2, 6, 4), log('gate', 2, 5, 3)]), 'gate'), 2, 'close misses keep the level');
  assert.strictEqual(D.levelOf([log('gate', 3, 7, 4), log('gate', 3, 7, 3)], 'gate'), 3, 'never above Hard');
  assert.strictEqual(D.levelOf([log('gate', 3, 1, 4)], 'gate'), 3, 'one bad day at a hand-picked level does not move it');
  const R = D.afterScore([log('gate', 1, 8, 2)], 'gate', 1, 9, day(0)); assert.ok(R.hit && R.up && R.after === 2);
  assert.ok(!D.afterScore([], 'gate', 1, 3, day(0)).hit);
  assert.deepStrictEqual(D.runs([{ date: day(1), drill: 'gate', lv: 1 }], 'gate'), [], 'a session without a score does not count toward levels');
});

test('practice logs keep the drill, level and score; bad values are dropped', () => {
  const v = MY.validPractice([{ id: 'a', date: day(1), spoke: 'short', min: 15, drill: 'gate', lv: 2, score: 7 }, { id: 'b', date: day(1), spoke: 'short', min: 15, drill: 'Gate!!', lv: 9, score: -1 },
    { id: 'c', date: day(1), spoke: 'short', min: 15, drill: 'clock', lv: 5, score: 'x' }]);
  assert.deepStrictEqual([v[0].drill, v[0].lv, v[0].score], ['gate', 2, 7]);
  assert.ok(!('drill' in v[1]) && !('lv' in v[1]) && !('score' in v[1]));
  assert.ok(v[2].drill === 'clock' && !('lv' in v[2]) && !('score' in v[2]));
});

test('the plan hands each item its miss family and the chip split, and every short-game item gets a drill', () => {
  const rounds = [0, 6, 13, 20].map((d, i) => Object.assign(ARC.round(), { id: 'r' + i, date: day(d + 1) }));
  const P = PLAN.build({ rounds, logs: [], SG, MYGAME: MY, bl: 'pga', now: NOW }), all = P.items.concat(P.more, P.done);
  all.forEach(it => { assert.ok('fam' in it && 'sub' in it, it.k); if (['short', 'lag', 'chip', 'bunker'].indexOf(it.k) >= 0) assert.ok(D.pick(it, [], 0, NOW), it.k + ' has a drill'); });
  const chip = all.find(x => x.k === 'chip'); assert.ok(['', 'chipShort', 'chipLong'].indexOf(chip.sub) >= 0);
  const S = PLAN.session(P, 60); S.forEach(x => assert.ok('fam' in x && 'sub' in x));
});

test('the library lists every group with each drill at its level', () => {
  const L = D.library([log('gate', 1, 8, 3), log('gate', 1, 9, 2)]); assert.strictEqual(L.length, 7);
  assert.strictEqual(L[0].drills.find(x => x.d.id === 'gate').level, 2); assert.strictEqual(L.reduce((t, g) => t + g.drills.length, 0), 32);
});

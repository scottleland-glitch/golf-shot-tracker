// v382 (Scott): Mark a change in your game – run: node --test tests/changes.test.js
const test = require('node:test'), assert = require('node:assert'), C = require('../changes.js');
const D = (d) => new Date(2026, 10, d, 12).getTime(), ch = (id, d, what, areas) => ({ id, date: '2026-11-' + String(d).padStart(2, '0'), player: 'Q', what, areas: areas || ['putt'] });
const pts = (o) => Object.keys(o).map((d) => ({ t: D(+d), v: o[d] })).sort((a, b) => a.t - b.t);
test('only real entries are kept, and a merge never doubles one', () => {
  assert.strictEqual(C.valid([ch('a', 5, 'Left-hand low'), ch('a', 6, 'twice'), { id: 'b', date: 'x', what: 'y' }, ch('c', 7, '  '), null]).length, 1); assert.deepStrictEqual(C.valid([ch('a', 5, 'x', ['putt', 'nope'])])[0].areas, ['putt']); assert.deepStrictEqual(C.valid('junk'), []);
  const M = C.merge([ch('a', 5, 'x')], [ch('a', 5, 'x'), ch('b', 9, 'y')]); assert.strictEqual(M.added, 1); assert.strictEqual(M.list.length, 2); assert.strictEqual(C.merge([], undefined).added, 0);
});
test('a lesson logged as a big change counts, a fine-tune does not', () => {
  const L = C.list([ch('a', 20, 'New putter')], [{ kind: 'lesson', change: 'big', what: 'Grip', lesson: 'L1', spoke: 'irons', date: '2026-11-03T12:00:00' }, { kind: 'lesson', change: 'big', what: 'Grip', lesson: 'L1', spoke: 'drive', date: '2026-11-03T12:00:00' }, { kind: 'lesson', change: 'tune', lesson: 'L2', spoke: 'chip', date: '2026-11-04T12:00:00' }]);
  assert.deepStrictEqual(L.map((x) => x.what), ['Grip', 'New putter']); assert.deepStrictEqual(L[0].spokes, ['irons', 'drive']);
  assert.strictEqual(C.forSpokes(L, ['lag', 'short']).length, 1); assert.strictEqual(C.forSpokes(L, ['chip']).length, 0); assert.strictEqual(C.forSpokes(L, null).length, 2);
});
test('before and after: that day counts as after, up to 10 rounds before, and it stops at the next change', () => {
  const L = C.forSpokes(C.list([ch('a', 10, 'Left-hand low'), ch('b', 20, 'New putter')]), null), P = pts({ 1: -1, 3: -1, 5: -1, 10: 1, 12: 1, 14: 1, 20: 3, 22: 3 });
  const a = C.effect(P, L, 0), b = C.effect(P, L, 1); assert.deepStrictEqual([a.nb, a.na, a.before, a.after, a.d], [3, 3, -1, 1, 2]); assert.deepStrictEqual([b.nb, b.na, b.d], [3, 2, 2]); assert.ok(b.early && a.early);
  const many = {}; for (let i = 1; i <= 15; i++) many[i] = i; many[16] = 0; assert.strictEqual(C.effect(pts(many), C.list([ch('a', 16, 'x')]), 0).nb, 10);
  assert.strictEqual(C.effect(P, C.list([ch('z', 29, 'x')]), 0).d, null); assert.strictEqual(C.effect([{ t: D(1), v: 9, base: true }].concat(P), L, 0).before, -1, 'the setup baseline is not a round');
});
test('a small move inside the usual swing is "about the same"; a clear jump is not', () => {
  const L = C.list([ch('a', 10, 'x')]); assert.strictEqual(C.effect(pts({ 1: -2, 3: 2, 5: -2, 7: 2, 10: -1.5, 12: 2.2, 14: 0 }), L, 0).steady, true); assert.strictEqual(C.effect(pts({ 1: -1.2, 3: -0.8, 5: -1, 10: 1.1, 12: 0.9, 14: 1 }), L, 0).steady, false);
});
test('two on one day share a flag; names never run into each other, the newest wins', () => {
  const L = C.forSpokes(C.list([ch('a', 10, 'Left-hand low'), ch('b', 10, 'New putter')]), ['lag']); assert.strictEqual(L.length, 1); assert.strictEqual(L[0].what, 'Left-hand low + New putter');
  assert.deepStrictEqual(Object.keys(C.labels([10, 50, 200, null], 84)), ['1', '2']);
});

// v281: a picture for every drill (drillart.js). Run: node --test tests/drillart.test.js
const test = require('node:test'), assert = require('assert');
const A = require('../drillart.js'), D = require('../drills.js');
test('every drill in the library has a picture, and nothing else does', () => {
  assert.deepStrictEqual(A.ids().sort(), D.LIB.map(d => d.id).sort());
  D.LIB.forEach(d => { const s = A.svg(d.id, { label: d.name }); assert.ok(/^<svg class="drart" viewBox="0 0 320 200"/.test(s) && /<\/svg>$/.test(s), d.id); assert.ok(s.indexOf('aria-label="' + d.name.replace(/&/g, '&amp;')) > 0, d.id + ' label'); assert.ok(!/NaN|undefined/.test(s), d.id + ' has no NaN / undefined'); });
  assert.strictEqual(A.svg('nope'), '');
});
test('each picture shows a target and a ball', () => {
  D.LIB.forEach(d => { const S = A.ART[d.id], ops = S.map(x => x[0]);
    assert.strictEqual(ops[0], 'bg', d.id + ' starts with the ground'); assert.ok(ops.some(o => ['hole', 'ring', 'zone', 'mark', 'towel'].indexOf(o) >= 0), d.id + ' has a target (a hole, a circle, a zone, a line or a towel)'); assert.ok(ops.some(o => o === 'ball' || o === 'num' || o === 'plug'), d.id + ' has a ball'); });
});
test('nothing is drawn off the frame', () => {
  D.LIB.forEach(d => A.ART[d.id].forEach(st => { if (['ball', 'tee', 'hole', 'num', 'plug'].indexOf(st[0]) < 0) return; assert.ok(st[1] >= 4 && st[1] <= 316 && st[2] >= 4 && st[2] <= 196, d.id + ' ' + st.join(' ')); }));
});
test('the clip ids are unique when several pictures are on one page', () => {
  const a = A.svg('gate'), b = A.svg('nine'), id = s => (s.match(/clipPath id="([^"]+)"/) || [])[1]; assert.ok(id(a) && id(b) && id(a) !== id(b));
});

// v390: men's / women's course ratings of the same tee
const test = require('node:test'), assert = require('assert'), NEAR = require('../near.js');
const T = { name: 'White', rt: [{ g: 'M', rating: 70, slope: 125 }, { g: 'F', rating: 76.7, slope: 141 }] };
test('v390: a tee shows the rating for the side asked for', () => {
  assert.strictEqual(NEAR.rtText(T, 'M'), '70.0/125'); assert.strictEqual(NEAR.rtText(T, 'F'), '76.7/141'); assert.strictEqual(NEAR.rtText(T), '70.0/125');
});
test('v390: only the other side rated – says so, and never stands in for it', () => {
  const m = { rt: [T.rt[0]] }, f = { rt: [T.rt[1]] };
  assert.strictEqual(NEAR.rtText(m, 'F'), 'men’s 70.0/125'); assert.strictEqual(NEAR.rtText(f, 'M'), 'women’s 76.7/141');
  assert.strictEqual(NEAR.rtFor(m, 'F'), null); assert.strictEqual(NEAR.rtText({}, 'F'), ''); assert.strictEqual(NEAR.rtText({ rt: [{ g: '', rating: 71, slope: 120 }] }, 'F'), '71.0/120');
});

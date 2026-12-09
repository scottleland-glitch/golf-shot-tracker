// v303 Send a link (share.js sendLink / openLink) against the stand-in Firebase (tests/fakefirebase.js checks /sent like database.rules.json)
const test = require('node:test'), assert = require('assert');
const SHARE = require('../share.js'), FF = require('./fakefirebase.js'), ARC = require('./fixtures/arcade-78.js');
let srv, base, t0 = Date.parse('2026-12-09T14:00:00Z'), clock = t0;
const PORT = 8996;
test.before(async () => { srv = await FF.start(PORT); srv.setNow(() => clock); base = 'http://127.0.0.1:' + PORT + '/db'; });
test.after(() => srv.close());
const R = () => Object.assign(ARC.round(), { player: 'Scott', tee: 'White' });

test('send a link → open it → the same round; the other phone re-stamps the player', async () => {
  clock = t0; const r = R(), L = await SHARE.sendLink(r, { base, now: clock });
  assert.match(L.id, /^[A-Za-z0-9]{32}$/); assert.strictEqual(L.url, 'https://app.strokewise.app/?round=' + L.id);
  assert.strictEqual(L.exp, t0 + 30 * 864e5);
  const got = await SHARE.openLink(L.id, { base, now: clock });
  assert.deepStrictEqual(got.round, r, 'the whole round comes back');
  assert.strictEqual(SHARE.prepare(got.round, 'Quincy').player, 'Quincy', 'Scott’s round becomes Quincy’s on her phone');
  assert.strictEqual(SHARE.prepare(got.round, '').player, undefined, 'no player name on that phone → just "your rounds"');
});

test('a link works for 30 days, then stops', async () => {
  clock = t0; const L = await SHARE.sendLink(R(), { base, now: clock });
  clock = t0 + 29 * 864e5; assert.ok((await SHARE.openLink(L.id, { base, now: clock })).round, 'day 29');
  clock = t0 + 30 * 864e5 + 1; const g = await SHARE.openLink(L.id, { base, now: clock });
  assert.ok(g.gone && /expired/.test(g.error), 'day 30+');
});

test('the rules: create only, no overwrite, no delete, no long expiry, no short ids', async () => {
  clock = t0; const L = await SHARE.sendLink(R(), { base, now: clock }), url = SHARE.sentUrl(base, L.id);
  const put = (u, b) => fetch(u, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  assert.strictEqual((await put(url, { c: 'x', exp: t0 + 864e5, at: t0 })).status, 401, 'can’t replace a sent round');
  assert.strictEqual((await fetch(url, { method: 'DELETE' })).status, 401, 'can’t delete one');
  assert.strictEqual((await put(SHARE.sentUrl(base, SHARE.linkToken()), { c: 'x', exp: t0 + 60 * 864e5 })).status, 401, 'max 31 days');
  assert.strictEqual((await put(SHARE.sentUrl(base, 'short'), { c: 'x', exp: t0 + 864e5 })).status, 401, 'short id');
  assert.strictEqual((await fetch(base + '/sent.json')).status, 401, 'can’t list links');
  assert.ok((await SHARE.openLink(L.id, { base, now: clock })).round, 'the original is untouched');
});

test('links in text, bad ids, no database', async () => {
  const id = SHARE.linkToken();
  assert.strictEqual(SHARE.linkIdIn('Strokewise round – Sun. Tap to add it:\nhttps://app.strokewise.app/?round=' + id), id);
  assert.strictEqual(SHARE.linkIdIn('strokewise://round?id=' + id), id);
  assert.strictEqual(SHARE.linkIdIn('https://app.strokewise.app/?watch=' + id), null, 'a live link isn’t a round link');
  assert.strictEqual(SHARE.linkIdIn('?round=abc'), null);
  assert.ok((await SHARE.openLink(SHARE.linkToken(), { base, now: t0 })).gone, 'unknown id');
  assert.ok((await SHARE.openLink('../codes', { base })).gone, 'bad id never reaches the database');
  await assert.rejects(SHARE.sendLink(R(), { base: '' }), /switched on/);
  const off = await SHARE.openLink(id, { base: 'http://127.0.0.1:1/db', now: t0 });
  assert.match(off.error, /check your signal/);
});

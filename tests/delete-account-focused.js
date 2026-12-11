// v308 Delete account with a code from the iPhone's native Apple sheet (issued to the bundle ID, not the Services ID).
// 1) with the bundle ID header → Firebase revokes the token, account + data deleted.
// 2) without it (Apple answers invalid_grant client_id mismatch) → the account + data are still deleted, revoked:false.
// Run: node tests/delete-account-focused.js
const assert = require('assert'); const FF = require('./fakefirebase.js'); const path = require('path');
(async () => {
  const PORT = 8993, base = 'http://127.0.0.1:' + PORT, fb = await FF.start(PORT);
  const SYNC = require(path.join(__dirname, '..', 'sync.js'));
  const mem = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; };
  const mk = () => SYNC.create({ fetch: fetch, storage: mem(), cfg: { apiKey: 'test', db: base + '/db', authBase: base + '/auth', authBase2: base + '/auth2', tokenBase: base + '/token' } });
  try {
    let S = mk(), me = await S.signInApple('Quincy', { idToken: 'apple|001.a|q@privaterelay.appleid.com', rawNonce: 'n1' });
    let r = await S.deleteAccount('native:c_1', { iosBundle: 'com.strokewise.app' });
    assert.strictEqual(r.revoked, true); assert.strictEqual(fb.revoked.length, 1); assert.ok(!fb.users[me.uid]); assert.strictEqual(S.me(), null);
    console.log('  ✓ bundle ID sent → Apple token revoked, account deleted');
    S = mk(); me = await S.signInApple('Quincy', { idToken: 'apple|002.b|z@privaterelay.appleid.com', rawNonce: 'n1' });
    r = await S.deleteAccount('native:c_2');
    assert.strictEqual(r.revoked, false); assert.match(r.revokeError, /client_id mismatch/); assert.strictEqual(fb.revoked.length, 1); assert.ok(!fb.users[me.uid]); assert.strictEqual(S.me(), null);
    console.log('  ✓ Apple refuses the revoke → account and data still deleted (revoked:false)');
    console.log('DELETE ACCOUNT OK');
  } catch (e) { console.error(e); process.exitCode = 1; } finally { fb.close(); }
})();

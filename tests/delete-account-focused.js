// v308 Delete account with a code from the iPhone's native Apple sheet (issued to the bundle ID, not the Services ID).
// 1) with the bundle ID header → Firebase revokes the token, account + data deleted.
// 2) without it (Apple answers invalid_grant client_id mismatch) → the account + data are still deleted, revoked:false.
// v368 3) the fresh Apple confirmation (idToken + nonce) → Firebase sign-in again first, and the fresh token is used for revoke + delete;
//         modelled like Firebase: a token whose sign-in is over 5 minutes old is refused with CREDENTIAL_TOO_OLD_LOGIN_AGAIN.
//      4) a different Apple ID → nothing deleted.   5) still refused (no fresh Apple confirmation) → plain-English message, not the raw code.
// Run: node tests/delete-account-focused.js
const assert = require('assert'); const FF = require('./fakefirebase.js'); const path = require('path');
(async () => {
  const PORT = 8993, base = 'http://127.0.0.1:' + PORT, fb = await FF.start(PORT);
  const SYNC = require(path.join(__dirname, '..', 'sync.js'));
  const mem = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; }}; };
  // records every request (url, sent body) and every answer, so the test can see which token went where
  const calls = [];
  const rec = async (url, opt) => { const c = { url: String(url), body: opt && opt.body ? String(opt.body) : '' }; calls.push(c);
    const r = await fetch(url, opt); c.status = r.status; c.res = await r.clone().text(); return r; };
  // v368: pretend the sign-in was 10 minutes ago – Firebase then refuses the delete (and the Apple revoke) for any token issued before that,
  // unless a fresh sign-in (accounts:signInWithIdp) issued a new one. Like Firebase, a refreshed token keeps the old sign-in time.
  let stale = false; const oldToks = new Set();
  const aged = async (url, opt) => { const u = String(url); let b = {}; try { b = JSON.parse(opt && opt.body || '{}'); } catch (e) {}
    if (stale && /accounts:(delete|revokeToken)/.test(u) && oldToks.has(b.idToken)) { calls.push({ url: u, body: String(opt && opt.body || ''), status: 400, res: 'CREDENTIAL_TOO_OLD_LOGIN_AGAIN' });
      return new Response(JSON.stringify({ error: { code: 400, message: 'CREDENTIAL_TOO_OLD_LOGIN_AGAIN' } }), { status: 400, headers: { 'Content-Type': 'application/json' } }); }
    return rec(url, opt); };
  const mk = (f) => SYNC.create({ fetch: f || fetch, storage: mem(), cfg: { apiKey: 'test', db: base + '/db', authBase: base + '/auth', authBase2: base + '/auth2', tokenBase: base + '/token' } });
  const since = (n) => calls.slice(n);
  try {
    let S = mk(), me = await S.signInApple('Quincy', { idToken: 'apple|001.a|q@privaterelay.appleid.com', rawNonce: 'n1' });
    let r = await S.deleteAccount('native:c_1', { iosBundle: 'com.strokewise.app' });
    assert.strictEqual(r.revoked, true); assert.strictEqual(fb.revoked.length, 1); assert.ok(!fb.users[me.uid]); assert.strictEqual(S.me(), null);
    console.log('  ✓ bundle ID sent → Apple token revoked, account deleted');
    S = mk(); me = await S.signInApple('Quincy', { idToken: 'apple|002.b|z@privaterelay.appleid.com', rawNonce: 'n1' });
    r = await S.deleteAccount('native:c_2');
    assert.strictEqual(r.revoked, false); assert.match(r.revokeError, /client_id mismatch/); assert.strictEqual(fb.revoked.length, 1); assert.ok(!fb.users[me.uid]); assert.strictEqual(S.me(), null);
    console.log('  ✓ Apple refuses the revoke → account and data still deleted (revoked:false)');

    // 3) v368: signed in a while ago; Delete account brings a fresh Apple confirmation
    S = mk(aged); me = await S.signInApple('Quincy', { idToken: 'apple|003.c|q@privaterelay.appleid.com', rawNonce: 'n1' });
    calls.forEach(c => { if (/accounts:signInWithIdp/.test(c.url)) oldToks.add(JSON.parse(c.res).idToken); });
    const oldTok = S.state().me.acc.id; let n = calls.length; stale = true;
    r = await S.deleteAccount('native:c_3', { iosBundle: 'com.strokewise.app', idToken: 'apple|003.c|q@privaterelay.appleid.com', nonce: 'fresh-nonce' });
    stale = false; const L = since(n);
    const idp = L.find(c => /accounts:signInWithIdp/.test(c.url));
    assert.ok(idp, 'signs in to Firebase again'); assert.strictEqual(L[0], idp, 'the fresh sign-in comes first');
    const sent = JSON.parse(idp.body), q = new URLSearchParams(sent.postBody);
    assert.strictEqual(q.get('id_token'), 'apple|003.c|q@privaterelay.appleid.com'); assert.strictEqual(q.get('nonce'), 'fresh-nonce'); assert.strictEqual(q.get('providerId'), 'apple.com');
    assert.ok(!sent.idToken, 'no old token attached to the fresh sign-in');
    const freshTok = JSON.parse(idp.res).idToken; assert.ok(freshTok && freshTok !== oldTok);
    const rv = L.find(c => /accounts:revokeToken/.test(c.url)), del = L.find(c => /accounts:delete/.test(c.url));
    assert.strictEqual(JSON.parse(rv.body).idToken, freshTok, 'revoke uses the fresh token'); assert.strictEqual(rv.status, 200);
    assert.strictEqual(JSON.parse(del.body).idToken, freshTok, 'delete uses the fresh token'); assert.strictEqual(del.status, 200);
    assert.ok(!L.some(c => c.res === 'CREDENTIAL_TOO_OLD_LOGIN_AGAIN'), 'never refused as an old login');
    assert.strictEqual(r.revoked, true); assert.ok(!fb.users[me.uid]); assert.strictEqual(S.me(), null);
    console.log('  ✓ v368: fresh Apple confirmation → Firebase signs in again first; revoke and delete use the fresh token (old sign-in refused by Firebase)');

    // 4) v368: the Apple sheet confirmed a different Apple ID → nothing is deleted
    S = mk(aged); me = await S.signInApple('Quincy', { idToken: 'apple|004.d|q@privaterelay.appleid.com', rawNonce: 'n1' });
    await assert.rejects(S.deleteAccount('native:c_4', { iosBundle: 'com.strokewise.app', idToken: 'apple|999.z|other@privaterelay.appleid.com', nonce: 'n2' }), /different|isn't the one|nothing was deleted/i);
    assert.ok(fb.users[me.uid], 'account kept'); assert.ok(S.me(), 'still signed in');
    console.log('  ✓ v368: a different Apple ID → nothing deleted');

    // 5) v368: Firebase still says the login is too old → plain-English message
    n = calls.length; calls.forEach(c => { if (/accounts:signInWithIdp/.test(c.url)) oldToks.add(JSON.parse(c.res).idToken); }); stale = true;
    await assert.rejects(S.deleteAccount('native:c_5', { iosBundle: 'com.strokewise.app' }), (e) => { assert.strictEqual(e.message, 'Please sign out, sign back in, and try deleting again.'); return true; });
    stale = false; assert.ok(S.me(), 'still signed in after the refusal');
    console.log('  ✓ v368: CREDENTIAL_TOO_OLD_LOGIN_AGAIN → "Please sign out, sign back in, and try deleting again."');
    console.log('DELETE ACCOUNT OK');
  } catch (e) { console.error(e); process.exitCode = 1; } finally { fb.close(); }
})();

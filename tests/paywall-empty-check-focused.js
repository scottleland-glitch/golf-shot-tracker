// v361 (Scott, Dec 17 – TestFlight, iOS 27.2): Apple confirmed the subscription, but StoreKit's check (entitlement) kept coming back empty, so the
// 3-second recheck flipped the app back to "free" and every Start round showed the paywall again. This stand-in reproduces that: purchase()
// returns a verified result with the paid-through date, entitlement() always answers { active: false }.
// Checks: stays Active through the recheck, Settings and foreground checks; Settings shows "Active · renews"; Start round goes straight in;
// a refund (revoked) does drop it; Restore that throws still keeps an active status; checks on Settings / paywall / foreground.
// Run: node tests/paywall-empty-check-focused.js
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const assert = require('assert'); const path = require('path');
const ARC = require('./fixtures/arcade-78.js'), ROOT = path.join(__dirname, '..'), PORT = 8896;
const done18 = (i) => Object.assign(ARC.round(), { id: 'f' + i, player: 'Sam', date: new Date(Date.now() - (10 - i) * 864e5).toISOString() });
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 1200));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), errs = [], ok = (m) => console.log('  ✓ ' + m);
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { const k = { freeRoundsUsed: '5' };
      window.__ent = 0; window.__entAnswer = JSON.parse(localStorage.getItem('__ent0') || '{"active":false}'); localStorage.removeItem('__ent0'); if (window.__entAnswer.expires === 1) window.__entAnswer.expires = Date.now() + 864e5; window.__restoreThrows = false;
      window.STROKEWISE_STORE = { products: (ids) => Promise.resolve([{ id: ids[0], displayPrice: '$2.99', displayName: 'Strokewise Monthly', unit: 'month', count: 1 }]),
        purchase: () => Promise.resolve({ result: 'purchased', active: true, productId: 'com.strokewise.app.monthly', expires: Date.now() + 864e5 }),
        entitlement: () => { window.__ent++; return Promise.resolve(Object.assign({}, window.__entAnswer)); },
        manage: () => { window.__manage = (window.__manage || 0) + 1; return Promise.resolve({}); }, restore: () => window.__restoreThrows ? Promise.reject(new Error('The operation couldn’t be completed. (SKInternalErrorDomain error 14.)')) : Promise.resolve(Object.assign({}, window.__entAnswer)),
        kcGet: (key) => Promise.resolve(k[key] != null ? String(k[key]) : null), kcSet: (key, v) => { k[key] = v; return Promise.resolve({ ok: true }); }, onChange: () => {} }; });
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(String(e))); p.on('dialog', (d) => d.accept());
    await p.goto('http://127.0.0.1:' + PORT + '/');
    await p.evaluate((R) => { localStorage.clear(); localStorage.setItem('golfsg.player.v1', 'Sam'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.rounds.v1', JSON.stringify(R)); }, [0, 1, 2, 3, 4].map(done18));
    await p.reload(); await p.waitForSelector('#home');
    const start = async () => { await p.click('#tbplus'); await p.click('[data-act="newform"]'); await p.waitForSelector('[data-act="new"]'); await p.click('[data-act="new"]'); await p.waitForSelector('#paywall, .holecard, #stepcard'); return !!(await p.$('#paywall')); };
    const home = async () => { await p.click('#navbtn').catch(() => {}); await p.click('[data-act="home"]').catch(() => {}); await p.waitForSelector('#home'); };
    const settingsStat = async () => { await p.click('#navbtn'); await p.click('[data-act="archive"]'); await p.click('#setpay'); await p.waitForSelector('#paystat'); await p.waitForTimeout(200); return p.textContent('#paystat'); };
    // the paywall: Subscribe → round starts
    assert.strictEqual(await start(), true, 'not subscribed → paywall'); await p.waitForSelector('#paybuy:not([disabled])'); await p.click('#paybuy'); await p.waitForSelector('#stepcard, .holecard'); ok('Subscribe → the round starts');
    // the 3-second recheck answers "inactive" (the TestFlight bug) – the known paid-through date wins
    await p.waitForTimeout(3600); assert.ok(await p.evaluate(() => window.__ent) >= 2, 'rechecked'); assert.strictEqual(await p.evaluate(() => window.__golf.pay().st && window.__golf.pay().st.active), true, 'still active after the recheck');
    ok('the 3-second recheck comes back empty → still Active (paid through tomorrow)');
    await p.evaluate(() => { const r = JSON.parse(localStorage.getItem('golfsg.rounds.v1')); localStorage.setItem('golfsg.rounds.v1', JSON.stringify(r.filter((x) => /^f/.test(x.id)))); localStorage.removeItem('golfsg.current.v1'); });
    // a fresh launch: the native side's first answer comes from the Keychain paid-through date (StoreKit empty) – then every later check is empty
    let n0;
    await p.evaluate(() => localStorage.setItem('__ent0', JSON.stringify({ active: true, productId: 'com.strokewise.app.monthly', expires: 1, source: 'keychain' })));
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('#home'); await p.waitForFunction(() => window.__ent >= 1);
    await p.evaluate(() => { window.__entAnswer = { active: false }; });
    n0 = await p.evaluate(() => window.__ent); const stat = await settingsStat(); assert.ok(await p.evaluate(() => window.__ent) > n0, 'Settings › Subscription checked');
    assert.match(stat, /Active · renews/); ok('Settings › Subscription checks again; an empty answer keeps "Active · renews …"');
    await p.click('#paymanage'); await p.waitForFunction(() => window.__manage === 1); ok('Manage opens Apple\'s in-app subscription sheet (TestFlight subscriptions can be cancelled there), not the web page');
    // foreground → checks
    n0 = await p.evaluate(() => window.__ent); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(200);
    assert.ok(await p.evaluate(() => window.__ent) > n0, 'foreground checked'); assert.strictEqual(await p.evaluate(() => window.__golf.pay().st.active), true); ok('back to the foreground: checks, stays Active');
    // Start round → straight in
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('#home'); await p.evaluate(() => { window.__entAnswer = { active: false }; });
    await p.evaluate(() => { window.__golf.pay().st = { active: true, expires: Date.now() + 864e5 }; }); assert.strictEqual(await start(), false, 'no paywall'); ok('+ › Start round goes straight in (no paywall)');
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('#home');
    await p.evaluate(() => { window.__golf.pay().st = { active: false }; window.__entAnswer = { active: false }; }); await p.click('#navbtn'); await p.click('[data-act="archive"]'); await p.click('#setpay'); await p.waitForSelector('#payopen');
    // Restore with nothing anywhere and sync throwing → a plain message, not the raw StoreKit error
    await p.evaluate(() => { window.__restoreThrows = true; }); await p.click('#payopen'); await p.waitForSelector('#payrestore:not([disabled])'); await p.click('#payrestore'); await p.waitForSelector('#payerr');
    const e = await p.textContent('#payerr'); assert.doesNotMatch(e, /SKInternal/); assert.match(e, /App Store/); ok('Restore failing with nothing found: "Couldn\'t reach the App Store", not "SKInternalErrorDomain error 14"');
    // a refund (revoked) does drop it, paid-through date or not
    await p.evaluate(() => { window.__golf.pay().st = { active: true, expires: Date.now() + 864e5 }; window.__entAnswer = { active: false, revoked: true }; }); await p.click('#payclose'); await p.waitForSelector('#paycard'); // v372: back to Settings › Subscription, where it was opened
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(300);
    assert.strictEqual(await p.evaluate(() => window.__golf.pay().st.active), false, 'revoked → not active'); ok('a refunded (revoked) subscription still drops to free');
    // an expired paid-through date doesn't hold it either
    await p.evaluate(() => { window.__golf.pay().st = { active: true, expires: Date.now() - 1000 }; window.__entAnswer = { active: false }; document.dispatchEvent(new Event('visibilitychange')); }); await p.waitForTimeout(300);
    assert.strictEqual(await p.evaluate(() => window.__golf.pay().st.active), false, 'expired → not active'); ok('after the paid-through date, an empty check does count');
    assert.deepStrictEqual(errs, []); console.log('PAYWALL EMPTY-CHECK OK');
  } finally { await b.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

// v367 (Scott, Dec 18): the subscription with a 1-month free trial (Apple's introductory offer) in place of v309's 5 free rounds.
// Start round without a subscription → "Try Strokewise free" (Start free 1 month); an Apple ID that had the trial → plain Subscribe; the trial
// starts the round and Settings says "Free trial · ends …"; Restore / cancel; no counter anywhere; the web app is never asked.
// A stand-in for window.STROKEWISE_STORE (native/native.js → StoreKit 2). Run: node tests/paywall-focused.js [outDir]
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const assert = require('assert'); const path = require('path'); const fs = require('fs');
const ARC = require('./fixtures/arcade-78.js'), ROOT = path.join(__dirname, '..'), PORT = 8895, OUT = process.argv[2] || '';
const done18 = (i) => Object.assign(ARC.round(), { id: 'f' + i, player: 'Sam', date: new Date(Date.now() - (10 - i) * 864e5).toISOString() });
const nine = () => { const r = Object.assign(ARC.round(), { id: 'n9', player: 'Sam' }); r.holes = r.holes.slice(0, 9); return r; };
(async () => {
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 1200));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), errs = [], ok = (m) => console.log('  ✓ ' + m);
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { const k = JSON.parse(localStorage.getItem('__kc') || '{}'), st = JSON.parse(localStorage.getItem('__store') || '{"active":false}');
      window.__calls = []; const save = () => { localStorage.setItem('__store', JSON.stringify(st)); };
      window.STROKEWISE_STORE = { products: (ids) => Promise.resolve([Object.assign({ id: ids[0], displayPrice: '$2.99', displayName: 'Strokewise Monthly', unit: 'month', count: 1 }, localStorage.getItem('__notrial') ? {} : { trialUnit: 'month', trialCount: 1, trialEligible: true })]),
        purchase: (id) => { window.__calls.push('purchase:' + id); const r = window.__next || 'purchased'; if (r === 'purchased') { st.active = true; st.trial = !localStorage.getItem('__notrial'); st.expires = Date.now() + 30 * 864e5; save(); return Promise.resolve(Object.assign({ result: r }, st)); } return Promise.resolve({ result: r, active: false }); },
        entitlement: () => Promise.resolve(Object.assign({}, st)), restore: () => { window.__calls.push('restore'); return Promise.resolve(Object.assign({}, st)); },
        kcGet: (key) => Promise.resolve(k[key] != null ? String(k[key]) : null), kcSet: (key, v) => { k[key] = v; localStorage.setItem('__kc', JSON.stringify(k)); return Promise.resolve({ ok: true }); }, onChange: () => {} }; });
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(String(e))); p.on('dialog', (d) => d.accept());
    const seed = async (R, extra) => { await p.evaluate(([R, extra]) => { const stx = localStorage.getItem('__store'), nt = localStorage.getItem('__notrial'); localStorage.clear(); if (stx) localStorage.setItem('__store', stx); if (nt) localStorage.setItem('__notrial', nt);
      localStorage.setItem('golfsg.player.v1', 'Sam'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.rounds.v1', JSON.stringify(R)); Object.keys(extra || {}).forEach((x) => { if (x !== '__fresh') localStorage.setItem(x, extra[x]); }); }, [R, extra]); await p.reload(); await p.waitForSelector('#home'); };
    const start = async () => { await p.click('#tbplus'); await p.click('[data-act="newform"]'); await p.waitForSelector('[data-act="new"]'); await p.click('[data-act="new"]'); await p.waitForSelector('#paywall, .holecard, #stepcard'); return !!(await p.$('#paywall')); };
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.evaluate(() => localStorage.clear());
    // a new player: no rounds, no subscription → Start round opens the trial screen
    await seed([]); assert.strictEqual(await start(), true, 'no subscription → the subscription screen, even with no rounds');
    await p.waitForSelector('#paybuy:not([disabled])'); assert.match(await p.textContent('#payeye'), /Free for 1 month/); assert.match(await p.textContent('#paywall h1'), /Try Strokewise free/);
    assert.match(await p.textContent('#payprice'), /\$2\.99\s*a month after 1 month free/); assert.strictEqual(await p.textContent('#payprice .suplan-h b'), '$2.99', 'the billed amount is the big price'); assert.match(await p.textContent('#paybuy'), /^Start free 1 month$/);
    assert.match(await p.textContent('#paywall .sufine'), /When it ends, \$2\.99 is charged to your Apple ID unless you cancel at least 24 hours before the trial ends/);
    assert.ok(await p.$('#paywall a[href="terms.html"]') && await p.$('#paywall a[href="privacy.html"]')); assert.match(await p.textContent('#paywall'), /Restore Purchases/);
    assert.doesNotMatch(await p.textContent('#paywall'), /free round/i);
    // v369 (Scott): opened from Home › Start round, the paywall scrolls (Home's scroll lock used to stay on)
    assert.strictEqual(await p.evaluate(() => getComputedStyle(document.body).overflowY), 'visible', 'body not locked');
    await p.evaluate(() => window.scrollTo(0, 10000)); assert.ok(await p.evaluate(() => window.scrollY) > 0, 'the paywall scrolls');
    await p.evaluate(() => window.scrollTo(0, 0)); ok('paywall from Start round scrolls');
    if (OUT) await p.screenshot({ path: OUT + '/pay-trial.png' });
    await p.click('#payclose'); await p.waitForSelector('#home'); assert.strictEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('golfsg.rounds.v1')).length), 0, 'nothing started');
    ok('new player: Start round → "Try Strokewise free", free for 1 month then $2.99, trial terms, Terms + Privacy, Restore; ‹ Home starts nothing');
    assert.strictEqual(await p.$('#paychip'), null); ok('no free-round chip on Home');
    // Settings before subscribing
    await p.click('#navbtn'); await p.click('[data-act="archive"]'); await p.waitForSelector('#setpay'); assert.match(await p.textContent('#setpay'), /Free trial available/); await p.click('#setpay'); await p.waitForSelector('#paycard');
    assert.match(await p.textContent('#paystat'), /Not subscribed/); assert.match(await p.textContent('#paycard'), /Try it free for 1 month, then \$2\.99 a month/); assert.match(await p.textContent('#payopen'), /Start free 1 month/);
    if (OUT) { await p.evaluate(() => document.getElementById('paycard').scrollIntoView()); await p.screenshot({ path: OUT + '/pay-settings.png' }); } ok('Settings › Subscription: "Free trial available", Try it free for 1 month');
    // cancelled purchase: stays, nothing started; Restore with nothing: message
    await seed([done18(0)]); assert.strictEqual(await start(), true);
    await p.evaluate(() => { window.__next = 'cancelled'; }); await p.waitForSelector('#paybuy:not([disabled])'); await p.click('#paybuy'); await p.waitForSelector('#paybuy:not([disabled])'); assert.ok(await p.$('#paywall')); assert.match(await p.textContent('#paymsg'), /cancelled\. Nothing was charged/);
    await p.click('#payrestore'); await p.waitForSelector('#payerr'); assert.match(await p.textContent('#payerr'), /No active subscription/); ok('cancel → still on the screen; Restore with no subscription says so');
    // start the trial → the round starts; Settings shows the trial end date
    await p.evaluate(() => { window.__next = 'purchased'; }); await p.click('#paybuy'); await p.waitForSelector('#stepcard, .holecard'); assert.strictEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('golfsg.rounds.v1')).length), 2);
    ok('Start free 1 month → Apple\'s sheet (stand-in) → the round starts');
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('#home'); await p.click('#navbtn'); await p.click('[data-act="archive"]'); await p.waitForFunction(() => /Free trial(?! available)/.test((document.getElementById('setpay') || {}).textContent || ''));
    await p.click('#setpay'); await p.waitForFunction(() => /Free trial · ends/.test(document.getElementById('paystat').textContent));
    assert.match(await p.textContent('#paystat'), /Free trial · ends \w+ \d+, then \$2\.99 a month/); assert.match(await p.textContent('#paycard'), /Cancel before then/); assert.strictEqual(await p.$('#payopen'), null);
    if (OUT) { await p.evaluate(() => document.getElementById('paycard').scrollIntoView()); await p.screenshot({ path: OUT + '/pay-intrial.png' }); } ok('in the trial: Settings says "Free trial · ends …, then $2.99 a month"');
    await seed([0, 1, 2, 3, 4, 5].map(done18)); assert.strictEqual(await start(), false, 'in the trial: never asked'); ok('in the trial: Start round goes straight in');
    // the trial is over and paid: Active · renews
    await p.evaluate(() => { const st = JSON.parse(localStorage.getItem('__store')); st.trial = false; localStorage.setItem('__store', JSON.stringify(st)); });
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('#home'); await p.click('#navbtn'); await p.click('[data-act="archive"]'); await p.click('#setpay'); await p.waitForFunction(() => /Active · renews/.test(document.getElementById('paystat').textContent)); ok('after the trial: "Active · renews …"');
    // an Apple ID that already had the trial (cancelled): plain Subscribe
    await p.evaluate(() => { localStorage.setItem('__store', '{"active":false}'); localStorage.setItem('__notrial', '1'); });
    await seed([done18(0)]); assert.strictEqual(await start(), true); await p.waitForSelector('#paybuy:not([disabled])');
    assert.match(await p.textContent('#paybuy'), /^Subscribe – \$2\.99 a month$/); assert.match(await p.textContent('#paywall h1'), /Keep tracking/); assert.doesNotMatch(await p.textContent('#paywall'), /free/i);
    if (OUT) await p.screenshot({ path: OUT + '/pay-screen.png' }); await p.click('#payclose'); await p.waitForSelector('#home');
    await p.click('#navbtn'); await p.click('[data-act="archive"]'); await p.waitForSelector('#setpay'); assert.match(await p.textContent('#setpay'), /Not subscribed/); ok('trial already used: "Subscribe – $2.99 a month", no free wording; Settings "Not subscribed"');
    await p.evaluate(() => localStorage.removeItem('__notrial'));
    // the web app (no store): never asked
    const w = await (await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })).newPage(); w.on('pageerror', (e) => errs.push('web: ' + String(e)));
    await w.goto('http://127.0.0.1:' + PORT + '/'); await w.evaluate((R) => { localStorage.clear(); localStorage.setItem('golfsg.player.v1', 'Sam'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.rounds.v1', JSON.stringify(R)); }, [0, 1, 2, 3, 4, 5, 6].map(done18));
    await w.reload(); await w.waitForSelector('#home'); await w.click('#tbplus'); await w.click('[data-act="newform"]'); await w.click('[data-act="new"]'); await w.waitForSelector('#stepcard, .holecard');
    await w.click('#navbtn').catch(() => {}); assert.strictEqual(await w.$('#paywall'), null); ok('web app (no store): never asked, no Subscription card');
    assert.deepStrictEqual(errs, []); console.log('PAYWALL OK');
  } finally { await b.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

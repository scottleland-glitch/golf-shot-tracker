// v309 subscription: 5 free finished 9- or 18-hole rounds, then the subscription screen on Start round; Subscribe / Restore / Not now; the Keychain
// count survives deleted rounds; Settings › Subscription; no paywall without the store (web app) or for a coach viewing an athlete.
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
      window.STROKEWISE_STORE = { products: (ids) => Promise.resolve([{ id: ids[0], displayPrice: '$2.99', displayName: 'Strokewise Monthly', unit: 'month', count: 1 }]),
        purchase: (id) => { window.__calls.push('purchase:' + id); const r = window.__next || 'purchased'; if (r === 'purchased') { st.active = true; st.expires = Date.now() + 30 * 864e5; save(); return Promise.resolve(Object.assign({ result: r }, st)); } return Promise.resolve({ result: r, active: false }); },
        entitlement: () => Promise.resolve(Object.assign({}, st)), restore: () => { window.__calls.push('restore'); return Promise.resolve(Object.assign({}, st)); },
        kcGet: (key) => Promise.resolve(k[key] != null ? String(k[key]) : null), kcSet: (key, v) => { k[key] = v; localStorage.setItem('__kc', JSON.stringify(k)); return Promise.resolve({ ok: true }); }, onChange: () => {} }; });
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(String(e))); p.on('dialog', (d) => d.accept());
    const seed = async (R, extra) => { await p.evaluate(([R, extra]) => { const kc = extra && extra.__fresh ? null : localStorage.getItem('__kc'), stx = localStorage.getItem('__store'); localStorage.clear(); if (kc) localStorage.setItem('__kc', kc); if (stx) localStorage.setItem('__store', stx);
      localStorage.setItem('golfsg.player.v1', 'Sam'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.rounds.v1', JSON.stringify(R)); Object.keys(extra || {}).forEach((x) => { if (x !== '__fresh') localStorage.setItem(x, extra[x]); }); }, [R, extra]); await p.reload(); await p.waitForSelector('#home'); };
    const start = async () => { await p.click('#tbplus'); await p.click('[data-act="newform"]'); await p.waitForSelector('[data-act="new"]'); await p.click('[data-act="new"]'); await p.waitForSelector('#paywall, .holecard, #stepcard'); return !!(await p.$('#paywall')); };
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.evaluate(() => localStorage.clear());
    // 3 finished 18s + a finished 9-hole round = 4 used: still free; a 5th (another 9) = the subscription screen
    await seed([0, 1, 2].map(done18).concat([nine()]));
    assert.strictEqual(await start(), false, '3 finished 18s + a 9: still free'); ok('3 finished 18-hole rounds + a finished 9-hole round (4 used): Start round starts');
    await seed([0, 1, 2, 3].map(done18).concat([nine()]));
    assert.strictEqual(await start(), true, '4 finished 18s + a 9 = 5 used'); ok('a finished 9-hole round counts: 4 18s + a 9 shows the subscription screen');
    // Settings card
    await seed([0, 1, 2, 3].map(done18), { __fresh: '1' }); await p.click('#navbtn'); await p.click('[data-act="archive"]'); await p.click('#setpay'); await p.waitForSelector('#paycard'); assert.match(await p.textContent('#paystat'), /4 of 5/);
    if (OUT) { await p.evaluate(() => document.getElementById('paycard').scrollIntoView()); await p.screenshot({ path: OUT + '/pay-settings.png' }); } ok('Settings › Subscription: 4 of 5 free rounds used');
    await p.click('#payopen'); await p.waitForSelector('#paywall'); assert.match(await p.textContent('#payeye'), /1 of 5 free rounds left/); assert.doesNotMatch(await p.textContent('#paywall'), /free rounds used|Keep tracking/);
    await p.click('#payclose'); await p.waitForSelector('#home'); ok('Subscribe from Settings with a round left: "1 of 5 free rounds left", not "5 free rounds used"');
    // the counter: Home chip only for the last 2 free rounds; Round stats note after a free round
    await seed([0, 1].map(done18), { __fresh: '1' }); assert.strictEqual(await p.$('#paychip'), null, '3 left: no chip');
    await p.click('#navbtn'); await p.click('[data-act="history"]'); await p.waitForSelector('#histlist'); await p.click('#histlist [data-act="open"]'); await p.waitForSelector('#paynote');
    assert.match(await p.textContent('#paynote'), /Free round 2 of 5 · 3 free rounds left, then \$2\.99 a month/);
    await p.click('#navbtn').catch(() => {}); await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('#home'); await p.click('#navbtn'); await p.click('[data-act="history"]'); await p.waitForSelector('#histlist');
    await p.click('#histlist [data-act="open"] >> nth=1'); await p.waitForSelector('#rsactions, #sosum', { state: 'attached' }); assert.strictEqual(await p.$('#paynote'), null, 'an older round doesn\'t repeat it');
    ok('Round stats: "Free round 2 of 5 · 3 free rounds left" on the round just played (not on older ones)');
    await seed([0, 1, 2, 3].map(done18), { __fresh: '1' }); await p.waitForSelector('#paychip'); assert.match(await p.textContent('#paychip'), /1 free round left/);
    if (OUT) await p.screenshot({ path: OUT + '/pay-chip.png' });
    await seed([0, 1, 2].map(done18), { __fresh: '1' }); await p.waitForSelector('#paychip'); assert.match(await p.textContent('#paychip'), /2 free rounds left/); ok('Home chip: 2 left, 1 left (none before)');
    await seed([0, 1, 2, 3, 4].map(done18)); await p.waitForSelector('#paychip'); assert.match(await p.textContent('#paychip'), /Free rounds used/);
    await p.click('#navbtn'); await p.click('[data-act="history"]'); await p.waitForSelector('#histlist'); await p.click('#histlist [data-act="open"]'); await p.waitForSelector('#paynote');
    assert.match(await p.textContent('#paynote'), /last free round/); if (OUT) { await p.evaluate(() => { const e = document.getElementById('paynote'); window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 330); }); await p.waitForTimeout(300); await p.screenshot({ path: OUT + '/pay-note-last.png' }); } ok('the 5th round: "That was your last free round" + Subscribe; Home: Free rounds used');
    // 5 → the subscription screen; Not now → Home, nothing started
    await seed([0, 1, 2, 3, 4].map(done18)); assert.strictEqual(await start(), true, '5 used → the subscription screen');
    await p.waitForSelector('#paybuy:not([disabled])'); assert.match(await p.textContent('#paybuy'), /Subscribe – \$2\.99 a month/); assert.match(await p.textContent('#paywall'), /Restore Purchases/); assert.match(await p.textContent('#payeye'), /5 free rounds used/); assert.ok(await p.$('#paywall a[href="terms.html"]') && await p.$('#paywall a[href="privacy.html"]'));
    if (OUT) await p.screenshot({ path: OUT + '/pay-screen.png' });
    await p.click('#payclose'); await p.waitForSelector('#home'); assert.strictEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('golfsg.rounds.v1')).length), 5, 'no round started'); ok('5 used: Start round → subscription screen (price from the store, Restore, Terms, Privacy); ‹ Home starts nothing');
    // Keychain: delete rounds → still asked
    assert.strictEqual(await p.evaluate(() => String(JSON.parse(localStorage.getItem('__kc')).freeRoundsUsed)), '5');
    await seed([done18(0)]); assert.strictEqual(await start(), true, 'Keychain remembers 5'); ok('deleting rounds (or reinstalling) doesn\'t reset it – the Keychain keeps 5');
    // cancelled purchase: stays, nothing started; Restore with nothing: message
    await p.evaluate(() => { window.__next = 'cancelled'; }); await p.waitForSelector('#paybuy:not([disabled])'); await p.click('#paybuy'); await p.waitForSelector('#paybuy:not([disabled])'); assert.ok(await p.$('#paywall'));
    await p.click('#payrestore'); await p.waitForSelector('#payerr'); assert.match(await p.textContent('#payerr'), /No active subscription/); ok('cancel → still on the screen; Restore with no subscription says so');
    // subscribe → the round starts
    await p.evaluate(() => { window.__next = 'purchased'; }); await p.click('#paybuy'); await p.waitForSelector('#stepcard, .holecard'); assert.strictEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('golfsg.rounds.v1')).length), 2);
    ok('Subscribe → Apple\'s sheet (stand-in) → the round starts');
    await seed([0, 1, 2, 3, 4, 5].map(done18)); assert.strictEqual(await start(), false, 'subscribed: never asked'); 
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('#home'); await p.click('#navbtn'); await p.click('[data-act="archive"]'); await p.click('#setpay'); await p.waitForSelector('#paystat'); await p.waitForFunction(() => /Active/.test(document.getElementById('paystat').textContent));
    if (OUT) { await p.evaluate(() => document.getElementById('paycard').scrollIntoView()); await p.screenshot({ path: OUT + '/pay-active.png' }); } ok('subscribed: no limit; Settings says Active · renews …');
    // the web app (no store): never asked
    const w = await (await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })).newPage(); w.on('pageerror', (e) => errs.push('web: ' + String(e)));
    await w.goto('http://127.0.0.1:' + PORT + '/'); await w.evaluate((R) => { localStorage.clear(); localStorage.setItem('golfsg.player.v1', 'Sam'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.rounds.v1', JSON.stringify(R)); }, [0, 1, 2, 3, 4, 5, 6].map(done18));
    await w.reload(); await w.waitForSelector('#home'); await w.click('#tbplus'); await w.click('[data-act="newform"]'); await w.click('[data-act="new"]'); await w.waitForSelector('#stepcard, .holecard');
    await w.click('#navbtn').catch(() => {}); assert.strictEqual(await w.$('#paywall'), null); ok('web app (no store): never asked, no Subscription card');
    assert.deepStrictEqual(errs, []); console.log('PAYWALL OK');
  } finally { await b.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

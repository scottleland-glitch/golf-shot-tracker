// v305 First-run setup, end to end on a fresh iPhone-sized phone against the stand-in Firebase: Welcome → Sign in with Apple (stubbed
// native plugin) → About you → How you track → Practice today → My Bag → Your plan → Building your profile → Home (+ tour).
// Then: Trends start from the baseline, Settings › Your baseline update keeps the first one, Delete account revokes the Apple token.
// Run: node tests/setup-focused.js [/tmp/setup-shots]
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const assert = require('assert'); const fs = require('fs'); const path = require('path');
const FF = require('./fakefirebase.js'), ROOT = path.join(__dirname, '..');
(async () => {
  const PORT = 8991, FB = 8992, OUT = process.argv[2] || '/tmp/setup-shots'; fs.mkdirSync(OUT, { recursive: true });
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' }), fb = await FF.start(FB), base = 'http://127.0.0.1:' + FB;
  const conf = fs.readFileSync(path.join(ROOT, 'config.js'), 'utf8').replace(/firebaseKey: '[^']*'/, "firebaseKey: 'test', authBase: '" + base + "/auth', authBase2: '" + base + "/auth2', tokenBase: '" + base + "/token'").replace(/liveDb: '[^']*'/, "liveDb: '" + base + "/db'");
  await new Promise(r => setTimeout(r, 1200)); const ok = m => console.log('  ✓ ' + m), errs = [];
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await ctx.route('**/config.js*', r => r.fulfill({ contentType: 'application/javascript', body: conf }));
    // the native plugin's Sign in with Apple, stubbed: the fake Firebase reads "apple|<sub>|<email>" as Apple's id token
    await ctx.addInitScript(() => { window.__appleCalls = []; window.STROKEWISE_AUTH = { bundleId: 'com.strokewise.app', apple: (o) => { window.__appleCalls.push(o.nonce); return Promise.resolve({ idToken: 'apple|001234.abc|q7x2@privaterelay.appleid.com', code: 'native:c_' + window.__appleCalls.length, email: 'q7x2@privaterelay.appleid.com', givenName: 'Quincy', familyName: 'Leland' }); } }; });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e))); p.on('dialog', d => d.accept());
    const shot = async (n) => { await p.waitForTimeout(250); await p.screenshot({ path: OUT + '/' + n + '.png' }); };
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.evaluate(() => localStorage.clear()); await p.reload();
    await p.waitForSelector('#suwelcome'); assert.ok(await p.$('#sucoach'), 'I coach athletes is on the welcome screen'); await shot('01-welcome'); ok('fresh phone → Welcome');
    await p.click('#sugo'); await p.waitForSelector('#suapple'); assert.strictEqual(await p.$('#sugoogle'), null, 'no Google without it being wired (and never without Apple)');
    assert.match(await p.textContent('#sugo'), /Not now/); await shot('02-signin');
    await p.click('#suapple'); await p.waitForSelector('#suok'); assert.match(await p.textContent('#suok'), /privaterelay/); assert.match(await p.textContent('#sugo'), /^Continue$/);
    const nonce = await p.evaluate(() => window.__appleCalls[0]); assert.match(nonce, /^[0-9a-f]{64}$/, 'Apple gets the SHA-256 of the nonce'); await shot('03-signed-in'); ok('Sign in with Apple → Firebase account (nonce hashed for Apple)');
    await p.click('#sugo'); await p.waitForSelector('#suname'); assert.strictEqual(await p.inputValue('#suname'), 'Quincy Leland', 'name from Apple');
    await p.fill('#suname', 'Quincy'); await p.fill('#suhcp', '4.2'); await shot('04-about-you');
    await p.click('#sunohcp'); await p.waitForSelector('#suscore'); await shot('04b-not-sure'); await p.click('#sunohcp'); assert.strictEqual(await p.$('#suscore'), null);
    await p.click('#sugo'); await p.waitForSelector('#sutrackfull'); assert.strictEqual(await p.getAttribute('#sutrackfull', 'aria-checked'), 'true'); await shot('05-track'); ok('About you → How you track');
    await p.click('#sugo'); await p.waitForSelector('#susess');
    for (let i = 0; i < 2; i++) await p.click('[data-v="susess|1"]'); for (let i = 0; i < 3; i++) await p.click('[data-v="suhrs|1"]');
    for (const a of ['range', 'putt', 'wedges']) await p.click('#suarea' + a);
    assert.strictEqual(await p.textContent('#susessv'), '4'); assert.match(await p.textContent('#suhrsv'), /^6/); await shot('06-practice'); ok('practice: 4 sessions, 6 h, range + putting + wedges');
    await p.click('#sugo'); await p.waitForSelector('#subag');
    const carry = { Driver: [262, 285], '3W': [238, ''], '5i': [192, ''], '6i': [181, ''], '7i': [170, ''], '8i': [158, ''], '9i': [146, ''], PW: [134, ''], GW: [120, ''], '56': [104, ''], '60': [86, ''] };
    for (const [k, v] of Object.entries(carry)) { await p.fill('[data-su="carry"][data-club="' + k + '"]', String(v[0])); if (v[1]) await p.fill('[data-su="total"][data-club="' + k + '"]', String(v[1])); }
    for (const k of ['5W', '4H', '4i']) await p.click('[data-act="suskip"][data-v="' + k + '"]');
    assert.match(await p.textContent('#sugo'), /11 clubs/); await p.evaluate(() => { document.activeElement.blur(); window.scrollTo(0, 0); }); await shot('07-bag'); await p.evaluate(() => window.scrollTo(0, 9999)); await shot('07b-bag-bottom'); ok('My Bag: 11 carries, a total, 3 clubs skipped');
    await p.click('#sugo'); await p.waitForSelector('#suplan'); const items = await p.$$eval('#sunextlist li', e => e.length); assert.ok(items >= 2); assert.match(await p.textContent('.suplan-h b'), /^6 h/);
    assert.match(await p.textContent('#supage'), /New for you: chipping, bunker/); await shot('08-plan'); ok('Your plan: 6 h a week, practice next, the areas they skip today');
    await p.click('#sugo'); await p.waitForSelector('#subuild'); await p.waitForTimeout(1300); await shot('09-building'); await p.waitForFunction(() => /100%/.test((document.getElementById('supct') || {}).textContent || ''), null, { timeout: 8000 });
    await shot('09b-built'); await p.waitForSelector('#home', { timeout: 6000 }); await shot('10-home'); await p.waitForSelector('#tour', { timeout: 4000 }); ok('ring fills to 100% → Home, then the tour');
    const st = await p.evaluate(() => ({ B: JSON.parse(localStorage.getItem('golfsg.baseline.v1')), bag: JSON.parse(localStorage.getItem('golfsg.bag.v1')), typ: JSON.parse(localStorage.getItem('golfsg.typical.v1')), name: localStorage.getItem('golfsg.player.v1'), sync: JSON.parse(localStorage.getItem('golfsg.sync.v1')) }));
    const B = st.B.quincy; assert.strictEqual(st.name, 'Quincy'); assert.strictEqual(B.first.hcp, 4.2); assert.deepStrictEqual(B.first.practice, { sessions: 4, hours: 6, areas: ['range', 'putt', 'wedges'] });
    assert.strictEqual(st.bag.clubs.length, 11); assert.strictEqual(st.bag.clubs.filter(c => c.code === 'Driver')[0].total, 285); assert.strictEqual(st.typ.quincy.weekMin, 360);
    assert.ok(st.sync.me && st.sync.links.quincy && st.sync.links.quincy.self, 'signed in: the player\'s own account backs up'); ok('saved: dated baseline, My Bag, the typical week, the account link');
    await p.click('#tourskip');
    // Trends start today
    await p.evaluate(() => { window.__golf && 0; }); await p.click('#navbtn'); await p.click('#navmenu [data-act="mygame"]'); await p.waitForSelector('#mygamepage, .mygamepage');
    // v307 (Scott): My Game's spider starts from the baseline (a dashed gold starting point), and the practice spider isn't blank
    assert.ok(await p.$('#mygamepage .rstart, .mygamepage .rstart'), 'the starting-point shape'); assert.match(await p.textContent('#mghead'), /Your starting point/);
    assert.match(await p.textContent('#mglede'), /4\.2 handicap/); assert.ok(!/no shots yet/.test(await p.evaluate(() => document.querySelector('.mgchart svg.radar').textContent)), 'each skill shows its starting estimate');
    await p.evaluate(() => document.querySelector('.mgchart').scrollIntoView()); await shot('10b-mygame-start');
    if (await p.$('#prcard')) { await p.waitForTimeout(300); const pv = await p.evaluate(() => { const c = document.getElementById('prpages'); return Math.round(c.scrollLeft / c.clientWidth); });
      assert.strictEqual(pv, 1, 'opens on the last 30 days (filled from the typical week), not an empty This week');
      const sp = await p.evaluate(() => [].map.call(document.querySelectorAll('#prpages .prpage')[1].querySelectorAll('text.plv'), (t) => t.textContent));
      assert.ok(sp.filter((t) => t !== '–').length >= 4, 'the typical week fills the skills they practise: ' + sp.join(' ')); await p.evaluate(() => document.getElementById('prcard').scrollIntoView()); await shot('10c-practice-start'); }
    ok('My Game: the spider starts from the baseline; My Practice opens filled from the typical week');
    await p.evaluate(() => { const b = document.querySelector('[data-act="trends"], [data-act="gotrends"], #mgtrends'); if (b) b.click(); }); await p.waitForSelector('#trendspage', { timeout: 5000 });
    assert.ok(await p.$('.trbase0'), 'the baseline diamond'); assert.ok(!(await p.$('.trearly, .trnone')), 'no "needs rounds" cards'); await shot('11-trends'); ok('Trends: every card has a line from day one');
    // Settings › Your baseline › Handicap
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('#home'); await p.click('#navbtn'); await p.click('[data-act="archive"]'); await p.waitForSelector('#setacct'); await p.click('#setbaseline'); await p.waitForSelector('#blcard'); // v315: Settings › Baseline
    await p.evaluate(() => document.getElementById('blcard').scrollIntoView()); await shot('12-settings-baseline');
    await p.click('#bledhcp'); await p.waitForSelector('#suhcp'); await p.fill('#suhcp', '3.1'); await shot('13-update-handicap'); await p.click('#sugo'); await p.waitForSelector('#blcmp');
    await p.click('#blcmp summary'); assert.match(await p.textContent('#blcmp'), /4\.2 → 3\.1/); await p.evaluate(() => document.getElementById('blcard').scrollIntoView()); await shot('14-baseline-compare'); ok('update → new dated baseline, the first kept for comparison');
    // backed up, then Delete account
    await p.waitForTimeout(1500); const uid = st.sync.me.acc.uid; assert.ok(fb.tree().data && fb.tree().data[uid], 'the account has a backup');
    await p.click('#setbackbtn'); await p.click('#setacct'); await p.waitForSelector('#acctcard'); await p.evaluate(() => document.getElementById('acctcard').scrollIntoView()); await shot('15-account'); await p.click('#acctdel'); await p.waitForSelector('#acctdelask'); await shot('16-delete-ask');
    await p.click('#acctdelyes'); await p.waitForSelector('#suwelcome', { timeout: 6000 });
    assert.strictEqual(fb.revoked.length, 1); assert.strictEqual(fb.revoked[0].uid, uid); assert.ok(!(fb.tree().data && fb.tree().data[uid]), 'online data gone'); assert.ok(!fb.users[uid], 'account gone');
    assert.strictEqual(await p.evaluate(() => localStorage.getItem('golfsg.baseline.v1')), '{}'); ok('Delete account: Apple token revoked, online data + account deleted, this phone back to Welcome');
    assert.deepStrictEqual(errs, []); console.log('SETUP OK');
  } finally { await b.close(); srv.kill(); fb.close(); }
})().catch(e => { console.error(e); process.exit(1); });

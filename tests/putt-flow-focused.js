// v360 (Scott): the scorecard's Strike tempo row (putts per hole whose stroke the watch caught), and the watch's "Putt" screen mirrored on the
// phone's hole screen (Putt / Putt caught / No putt caught – nothing more during a round, Rules of Golf 4.3a).
// Run: NODE_PATH=$(npm root -g) node tests/putt-flow-focused.js [outdir]
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const path = require('path'); const assert = require('assert');
const ROOT = path.join(__dirname, '..'), ARC = require('./fixtures/arcade-78.js'), OUT = process.argv[2], ok = (m) => console.log('  ✓ ' + m);
(async () => {
  const PORT = 8984, srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 1200));
  const r = Object.assign(ARC.round(), { id: 'pf1', player: 'Scott', date: new Date(Date.now() - 864e5).toISOString() });
  const want = r.holes.map((h, i) => { let n = 0; h.rows.forEach((x, k) => { const g = k > 0 && h.rows[k - 1] && (x.loc === 'green' || x.loc === 'holed'); if (i % 3 !== 2 && (x.loc === 'green')) { x.tp = { r: 2, b: 0.7, f: 0.35 }; n++; } }); return n; });
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), errs = [];
  try {
    const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage(); page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto('http://127.0.0.1:' + PORT + '/?x=' + Date.now());
    await page.evaluate((R) => { localStorage.setItem('golfsg.steps.v1', 'off'); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.rounds.v1', JSON.stringify([R])); }, r);
    await page.reload(); await page.waitForTimeout(400);
    await page.click('#navbtn'); await page.click('.sheet-item[data-act="history"]'); await page.waitForSelector('#histlist .hrow'); await page.click('.hrow .hist'); await page.waitForSelector('#scorecard');
    const got = await page.$$eval('#scorecard tr.stempo td:not(.sum)', (t) => t.map((x) => x.textContent));
    assert.deepStrictEqual(got, want.map(String)); ok('Strike tempo per hole: ' + got.join(' '));
    const rowsOrder = await page.$$eval('#scorecard tr', (t) => t.map((x) => x.className.split(' ')[0]));
    assert.strictEqual(rowsOrder.indexOf('stempo'), rowsOrder.indexOf('sscore') + 1); ok('right under the score');
    assert.strictEqual(await page.$eval('#scorecard tr.stempo td.sum.tot', (x) => x.textContent), String(want.reduce((a, c) => a + c, 0))); ok('total');
    if (OUT) { await page.$eval('#scorecard', (e) => e.scrollIntoView({ block: 'center' })); await page.screenshot({ path: OUT + '/pf-card.png' }); }
    // no tempo anywhere and not the watch build → no row
    await page.evaluate((R) => { R.holes.forEach((h) => h.rows.forEach((x) => delete x.tp)); localStorage.setItem('golfsg.rounds.v1', JSON.stringify([R])); }, r);
    await page.reload(); await page.waitForTimeout(300); await page.click('#navbtn'); await page.click('.sheet-item[data-act="history"]'); await page.waitForSelector('#histlist .hrow'); await page.click('.hrow .hist'); await page.waitForSelector('#scorecard');
    assert.strictEqual(await page.$('#scorecard tr.stempo'), null); ok('no tempo, no watch: no row');
    // the Putt state from the watch
    const st = await page.evaluate(() => [window.STROKEWISE_APP.puttStateIn({ tp: 'listen', hole: 0 }).ok, window.STROKEWISE_APP.puttStateIn({ tp: 'x', hole: 0 }).ok]);
    assert.deepStrictEqual(st, [true, false]); ok('puttStateIn: listen ok, junk refused');
    assert.deepStrictEqual(errs, []); ok('no page errors');
    console.log('PASS putt-flow-focused');
  } catch (e) { console.error(e); process.exitCode = 1; } finally { await b.close(); srv.kill(); }
})();

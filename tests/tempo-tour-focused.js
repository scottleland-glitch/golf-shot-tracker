// v358 (Scott): the putting tempo tour – Settings › Putting tempo › What's this? opens five pages (the 2:1 idea with three putts drawn over the
// target, the watch, the phone's speed charts, rounds, practice); it also opens by itself once, the first time Tempo is opened in Practice.
// Run: NODE_PATH=$(npm root -g) node tests/tempo-tour-focused.js [outdir]
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const path = require('path'); const assert = require('assert');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2], ok = (m) => console.log('  ✓ ' + m);
(async () => {
  const PORT = 8983, srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 1200));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), errs = [];
  try {
    const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage(); page.on('pageerror', (e) => errs.push(String(e)));
    await page.addInitScript(() => { window.STROKEWISE_WATCH = { panel: () => '', changed() {}, push() {} }; });
    await page.goto('http://127.0.0.1:' + PORT + '/?x=' + Date.now());
    await page.evaluate(() => { localStorage.setItem('golfsg.steps.v1', 'off'); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); });
    await page.reload(); await page.waitForTimeout(400);
    // the live view, first time: the tour opens by itself, once
    const tlopen = () => page.evaluate(() => { const x = document.createElement('button'); x.dataset.act = 'tlopen'; document.body.appendChild(x); x.click(); x.remove(); });
    await tlopen();
    await page.waitForSelector('#toursheet .tour.tt'); ok('first time in the live view: the tour opens');
    await page.click('#tourskip'); await page.waitForTimeout(150);
    await page.reload(); await page.waitForTimeout(300); await tlopen(); await page.waitForTimeout(300);
    assert.strictEqual(await page.$('#toursheet'), null); ok('only once');
    // Settings › Putting tempo › What's this?
    await page.evaluate(() => { const x = document.createElement('button'); x.dataset.act = 'archive'; document.body.appendChild(x); x.click(); x.remove(); }); await page.waitForSelector('#settempo-grp');
    const head = await page.evaluate(() => document.getElementById('tempotour').closest('.shead').textContent); assert.match(head, /Putting tempo/); ok('Settings: ' + head);
    if (OUT) { await page.evaluate(() => document.getElementById('tempotour').scrollIntoView({ block: 'center' })); await page.waitForTimeout(200); await page.screenshot({ path: OUT + '/tt-settings.png' }); }
    await page.click('#tempotour'); await page.waitForSelector('#toursheet .tour.tt');
    const want = ['Your putting tempo', 'Start on your watch', 'On your phone', 'During rounds', 'Find your tempo'];
    for (let i = 0; i < want.length; i++) {
      assert.strictEqual(await page.textContent('#tourh'), want[i]); assert.strictEqual(await page.$$eval('#toursheet .tourdots i', (e) => e.length), 5);
      if (i === 0) { assert.strictEqual(await page.$$eval('.ttanim .ttg, .ttanim .tts, .ttanim .ttq', (e) => e.length), 3); await page.waitForTimeout(2600); ok('page 1: three putts drawn over the target'); }
      if (i === 1) assert.strictEqual(await page.$$eval('.ttws .ttw', (e) => e.length), 3);
      if (i === 4) assert.match(await page.textContent('#toursheet'), /how many were Good/);
      if (OUT) await page.screenshot({ path: OUT + '/tt-' + (i + 1) + '.png' });
      ok('page ' + (i + 1) + ': ' + want[i]);
      await page.click('#tournext'); await page.waitForTimeout(150);
    }
    assert.strictEqual(await page.$('#toursheet'), null); ok('Done closes it');
    // the backstroke target peaks 60% of the way back
    const pk = await page.evaluate(() => { let m = 0, u = 0; for (let i = 0; i <= 100; i++) { const v = TEMPOLIVE.backShape(i / 100); if (v > m) { m = v; u = i / 100; } } return u; }); assert.strictEqual(pk, 0.63); ok('target backstroke peaks 63% of the way back (v362: the pro-stroke model)');
    assert.deepStrictEqual(errs, []); ok('no page errors');
    console.log('PASS tempo-tour-focused');
  } catch (e) { console.error(e); process.exitCode = 1; } finally { await b.close(); srv.kill(); }
})();

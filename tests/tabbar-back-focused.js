// v313 (Scott): leaving Practice with the Log practice sheet or a full-screen card open must not hide the tab bar on Home
// (the sheet stayed "open" off-screen and the tab bar only came back after a restart). Run: node tests/tabbar-back-focused.js
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const assert = require('assert');
const ROOT = __dirname + '/../', PORT = 8999, ok = m => console.log('  ✓ ' + m);
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' }); await new Promise(r => setTimeout(r, 1200));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const errs = [];
  try {
    const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })).newPage(); page.setDefaultTimeout(15000); page.on('pageerror', e => errs.push(String(e)));
    await page.goto('http://127.0.0.1:' + PORT + '/?x=' + Date.now());
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.trackasked.v1', '1'); });
    await page.reload(); await page.waitForSelector('#home');
    const tab = () => page.evaluate(() => { const t = document.querySelector('#tabbar'); return !!t && getComputedStyle(t).display !== 'none'; });
    assert.ok(await tab(), 'Home has the tab bar');
    // the Log practice sheet open, then ‹ Home
    await page.click('#tbpractice'); await page.waitForSelector('#practicepage'); await page.click('#prbig'); await page.waitForTimeout(300); assert.ok(!(await tab()), 'the sheet hides it');
    await page.evaluate(() => document.querySelector('#prback').click()); await page.waitForSelector('#home'); assert.ok(await tab(), 'back on Home: tab bar'); ok('Log practice open → ‹ Home: tab bar back');
    // the week card full screen, then leave by a tab-bar-less route (the app's own ‹ Home)
    await page.click('#tbpractice'); await page.waitForSelector('#practicepage');
    if (await page.$('[data-act="wkfull"]')) { await page.click('[data-act="wkfull"]'); await page.waitForTimeout(300); await page.evaluate(() => document.querySelector('#prback').click()); await page.waitForSelector('#home'); assert.ok(await tab()); ok('week card full screen → ‹ Home: tab bar back'); }
    // the practice timer, then ‹ Practice, ‹ Home
    await page.click('#tbpractice'); await page.click('#prsess'); await page.click('#pta-putt'); await page.click('#ptleave'); await page.click('#prback'); await page.waitForSelector('#home'); assert.ok(await tab()); ok('practice timer → ‹ Practice → ‹ Home: tab bar');
    assert.deepStrictEqual(errs, []); console.log('PASS tabbar-back-focused');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });

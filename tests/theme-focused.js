// v314 (Scott): Settings › Appearance – Light / Dark / Match iPhone. Dark: warm charcoal page, light text, colours written by the app's
// code (inline styles, SVG) mapped too; back to Light puts everything back; Match iPhone follows the system setting.
// Run: node tests/theme-focused.js [screenshot dir]
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const assert = require('assert'); const fs = require('fs');
const ARC = require('./fixtures/arcade-78.js');
const ROOT = __dirname + '/../', PORT = 8982, OUT = process.argv[2] || '', ok = m => console.log('  ✓ ' + m);
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' }); await new Promise(r => setTimeout(r, 1200));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const errs = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', colorScheme: 'dark' });
    const page = await ctx.newPage(); page.setDefaultTimeout(15000); page.on('pageerror', e => errs.push(String(e)));
    const shot = async n => { if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await page.screenshot({ path: OUT + '/' + n + '.png' }); } };
    const rounds = [0, 6, 12].map((d, i) => Object.assign(ARC.round(), { id: 'r' + i, player: 'Scott', date: new Date(Date.now() - (d + 1) * 864e5).toISOString() }));
    await page.goto('http://127.0.0.1:' + PORT + '/?x=' + Date.now());
    await page.evaluate(R => { localStorage.clear(); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.trackasked.v1', '1'); localStorage.setItem('golfsg.rounds.v1', JSON.stringify(R)); }, rounds);
    await page.reload(); await page.waitForSelector('#home');
    const bodyBg = () => page.evaluate(() => { const b = getComputedStyle(document.body).backgroundColor; return b === 'rgba(0, 0, 0, 0)' ? getComputedStyle(document.documentElement).backgroundColor : b; });
    assert.ok(!(await page.evaluate(() => document.documentElement.classList.contains('dark'))), 'Light by default, even with the iPhone in dark');
    await page.evaluate(() => { window.__golf.view().screen = 'archive'; window.__golf.render(); }); await page.waitForSelector('#themecard'); await shot('1-settings-light');
    assert.match(await page.getAttribute('#theme-light', 'class'), /on/);
    await page.click('#theme-dark'); await page.waitForFunction(() => document.documentElement.classList.contains('dark'));
    const dk = (await bodyBg()).match(/\d+/g).slice(0, 3).map(Number); assert.ok(dk.every((v) => v >= 30 && v <= 60), 'warm charcoal, not black: ' + dk); assert.match(await page.getAttribute('#theme-dark', 'class'), /on/); await shot('2-settings-dark'); ok('Dark: warm charcoal, not black');
    // a chart drawn by the app's code is mapped as well
    await page.evaluate(() => { window.__golf.view().screen = 'mygame'; window.__golf.render(); }); await page.waitForSelector('#mygame'); await page.waitForTimeout(300);
    const inlineWhite = await page.evaluate(() => [...document.querySelectorAll('#mygame [style*="#fff"], #mygame [fill="#fff"], #mygame [fill="#ffffff"]')].length);
    assert.strictEqual(inlineWhite, 0, 'no white left in colours written by code'); await shot('3-mygame-dark'); ok('My Game in dark – code-drawn colours mapped');
    // after a reload it stays dark (no white flash: the class is set before the page is drawn)
    await page.reload(); assert.ok(await page.evaluate(() => document.documentElement.classList.contains('dark'))); ok('stays dark after a restart');
    // Light again
    await page.evaluate(() => { window.__golf.view().screen = 'archive'; window.__golf.render(); }); await page.click('#theme-light');
    await page.waitForFunction(() => !document.documentElement.classList.contains('dark')); assert.ok((await bodyBg()).match(/\d+/g).slice(0, 3).map(Number).some((v) => v > 100) || (await bodyBg()) === 'rgba(0, 0, 0, 0)'); ok('back to Light');
    // Match iPhone: the context is dark → dark; the system turning light → light
    await page.click('#theme-auto'); await page.waitForFunction(() => document.documentElement.classList.contains('dark')); ok('Match iPhone (dark) → dark');
    await page.emulateMedia({ colorScheme: 'light' }); await page.waitForFunction(() => !document.documentElement.classList.contains('dark')); ok('the iPhone goes light → light');
    assert.deepStrictEqual(errs, []); console.log('PASS theme-focused');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });

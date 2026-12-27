// v390: the player's sex picks the course rating – New round asks once if it isn't known; Settings › Player changes it; setup asks it.
const { chromium } = require('playwright-core'), assert = require('assert'), { spawn } = require('child_process');
const PORT = 8877, BASE = 'http://localhost:' + PORT + '/', OUT = process.env.OUT || '/tmp/';
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: __dirname + '/../', stdio: 'ignore' }); await new Promise(r => setTimeout(r, 1200));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  try {
    const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' })).newPage(), errs = []; page.setDefaultTimeout(8000); page.on('pageerror', e => errs.push(String(e)));
    const PAR = [4, 5, 3, 4, 5, 4, 3, 4, 4, 3, 4, 4, 4, 4, 4, 5, 3, 5], tee = (n, m, f) => ({ name: n, yards: PAR.map(p => p * 95 - 20), rt: [m && { g: 'M', rating: m[0], slope: m[1] }, f && { g: 'F', rating: f[0], slope: f[1] }].filter(Boolean) });
    const C = { id: 'gc-twin', name: 'Twin Oaks Golf Course', src: 'golfcore', gcId: 'twin-oaks-gc', holes: 18, pars: PAR, tees: [tee('Blue', [71.9, 129], [78.9, 145]), tee('White', [70, 125], [76.7, 141]), tee('Bear', [55.7, 92])] };
    await page.goto(BASE); await page.evaluate(() => localStorage.clear()); await page.reload();
    await page.waitForSelector('#suwelcome'); for (let i = 0; i < 3 && !(await page.$('#suname')); i++) { await page.click('#sugo'); await page.waitForTimeout(200); }
    await page.fill('#suname', 'Quincy'); await page.click('#susexF'); assert.strictEqual(await page.inputValue('#suname'), 'Quincy'); assert.strictEqual(await page.getAttribute('#susexF', 'aria-checked'), 'true'); await page.evaluate(() => document.activeElement.blur()); await page.screenshot({ path: OUT + 'sex-setup.png' });
    for (let i = 0; i < 6 && !(await page.$('#home')); i++) { if (await page.$('#sugo')) await page.click('#sugo'); await page.waitForTimeout(200); } await page.waitForSelector('#home');
    assert.deepStrictEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('golfsg.sex.v1'))), { Quincy: 'F' }, 'saved from setup');
    await page.evaluate(c => { localStorage.setItem('golfsg.tour.v1', '1'); localStorage.setItem('golfsg.player.v1', 'Scott Leland'); localStorage.setItem('golfsg.mybench.v1', JSON.stringify({ 'Scott Leland': 'd1w' })); localStorage.setItem('golfsg.courses.v1', JSON.stringify([c])); }, C);
    const open = async () => { await page.reload(); await page.waitForSelector('#home'); await page.click('#tbplus'); await page.click('[data-act="newform"]'); await page.click('#crspick'); await page.click('[data-act="ncourse"]'); await page.waitForSelector('#ntees'); };
    const row = () => page.$$eval('#ntees .ntee small', e => e.map(x => x.textContent.split(' · ')[1]));
    await open(); assert.deepStrictEqual(await row(), ['78.9/145', '76.7/141', 'men’s 55.7/92'], 'not known yet: from the benchmark'); assert.ok(await page.$('#ratepick')); await page.click('#ntees [data-v="White"]'); await page.waitForSelector('#nteefold'); await page.waitForTimeout(700); await page.screenshot({ path: OUT + 'sex-ask.png' });
    await page.click('[data-act="rateside"][data-v="M"]'); assert.deepStrictEqual(await row(), ['70.0/125']); assert.strictEqual(await page.$('#ratepick'), null, 'asked once');
    await page.evaluate(() => localStorage.setItem('golfsg.player.v1', 'Quincy')); await open(); assert.ok((await row()).includes('76.7/141')); assert.strictEqual(await page.$('#ratepick'), null, 'set in setup: never asked');
    await page.click('#ntees [data-v="White"]'); await page.waitForSelector('#nteefold'); await page.waitForTimeout(700); await page.screenshot({ path: OUT + 'sex-round.png' });
    await page.reload(); await page.click('#navbtn'); await page.click('#navmenu [data-act="archive"]'); await page.waitForSelector('#sexrow'); assert.strictEqual(await page.getAttribute('#setsexF', 'aria-checked'), 'true'); await page.screenshot({ path: OUT + 'sex-settings.png' });
    await page.click('#setsexM'); assert.strictEqual(await page.getAttribute('#setsexM', 'aria-checked'), 'true');
    assert.deepStrictEqual(errs, []); console.log('✓ setup, New round and Settings pick the rating');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });

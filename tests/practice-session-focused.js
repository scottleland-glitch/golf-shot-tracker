// v356 (Scott): the practice session screen – a smaller clock, six equal Working on buttons (one at a time), Tempo's live panel, time bars.
// Run: NODE_PATH=$(npm root -g) node tests/practice-session-focused.js [outdir]
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const assert = require('assert'); const T = require('../native/tempo-core.js');
const OUT = process.argv[2], ok = (m) => console.log('  ✓ ' + m);
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', '8977', '--bind', '127.0.0.1'], { cwd: __dirname + '/..', stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 1200));
  const mk = (back, fwd, seed, n) => { const d = T.synth({ strokes: [{ t0: 1.5, back, fwd, deg: 10 }], dur: 4.5, seed }); const s = T.detect(d.gyro, d.acc)[0];
    return { id: 'k' + n, sess: 'tsP', n, ph: 'check', tb: s.back, tf: s.back / 2, b: s.back, f: s.fwd, r: s.ratio, src: s.src, hf: T.hifi(d.gyro, s), at: Date.now() - (10 - n) * 1000 }; };
  const L = [mk(0.62, 0.31, 3, 1), mk(0.6, 0.36, 5, 2), mk(0.6, 0.3, 7, 3)];
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), errs = [];
  try {
    const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage(); page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto('http://127.0.0.1:8977/');
    await page.evaluate((L) => { localStorage.setItem('golfsg.steps.v1', 'off'); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.tempo.v1', '1'); localStorage.setItem('golfsg.tstrokes.v1', JSON.stringify(L)); }, L);
    await page.reload(); await page.waitForTimeout(300);
    await page.click('#tbpractice'); await page.waitForSelector('#practicepage');
    await page.evaluate(() => { const x = document.querySelector('[data-act="ptopen"]'); if (x) x.click(); }); await page.waitForSelector('#ptpage');
    await page.click('#pta-putt'); await page.waitForSelector('.pthead #ptclock');
    const W = await page.$$eval('.ptwo .ptchip', (e) => e.map((x) => x.textContent)); assert.deepStrictEqual(W, ['Speed', 'Lag', 'Start line', 'Breaking', 'Green reading', 'Tempo']); ok('six Working on buttons, Tempo with training on');
    const widths = await page.$$eval('.ptwo .ptchip', (e) => e.map((x) => Math.round(x.getBoundingClientRect().width))); assert.ok(Math.max(...widths) - Math.min(...widths) <= 1, String(widths)); ok('equal widths ' + widths[0] + ' px');
    const fs = await page.$eval('#ptclock', (e) => parseFloat(getComputedStyle(e).fontSize)); assert.ok(fs <= 48, 'clock ' + fs); ok('smaller clock: ' + fs + ' px');
    await page.click('.ptwo [data-v="Speed"]'); await page.waitForTimeout(2300); await page.click('.ptwo [data-v="Tempo"]');
    await page.waitForSelector('#toursheet .tour.tt'); assert.strictEqual(await page.textContent('#tourh'), 'Your putting tempo'); ok('v358: the tempo tour opens the first time Tempo is picked');
    await page.click('#tourskip'); await page.waitForTimeout(150); assert.strictEqual(await page.$('#toursheet'), null);
    assert.strictEqual(await page.$$eval('.ptwo .ptchip.on', (e) => e.length), 1); assert.strictEqual(await page.$eval('.ptwo .ptchip.on', (e) => e.textContent), 'Tempo'); ok('one at a time: Tempo replaced Speed');
    assert.ok(await page.$('#pttempo')); const pt = await page.textContent('#pttempo'); assert.match(pt, /\d\.\d : 1/); assert.match(pt, /3 putts today/); ok('Tempo panel: ' + pt.replace(/\s+/g, ' ').trim().slice(0, 70));
    await page.waitForTimeout(1300);
    const bars = await page.$$eval('.ptbar', (e) => e.map((x) => [x.querySelector('span').textContent, x.querySelector('b').textContent, parseFloat(x.querySelector('u').style.width || '0')]));
    assert.ok(bars.find((x) => x[0] === 'Speed')[2] > 0 && bars.find((x) => x[0] === 'Tempo')[2] > 0 && bars.find((x) => x[0] === 'Lag')[2] === 0, JSON.stringify(bars)); ok('bars fill: ' + bars.filter((x) => x[2] > 0).map((x) => x[0] + ' ' + x[1]).join(', '));
    if (OUT) await page.screenshot({ path: OUT + '/practice-session.png', fullPage: true });
    await page.click('.ptwo [data-v="Tempo"]'); assert.strictEqual(await page.$('.ptwo .ptchip.on'), null); assert.strictEqual(await page.$('#pttempo'), null); ok('tapping the selected one clears it');
    await page.click('.ptwo [data-v="Lag"]'); await page.click('#pta-chip'); assert.strictEqual(await page.$('.ptwo .ptchip.on'), null); ok('switching area clears the choice');
    const chip = await page.$$eval('.ptwo .ptchip', (e) => e.map((x) => x.textContent)); assert.deepStrictEqual(chip, ['Long', 'Short', 'Flop']); ok('Chipping shows its own choices and bars');
    if (errs.length) throw new Error(errs.join('\n'));
    console.log('PASS practice-session-focused');
  } finally { await b.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

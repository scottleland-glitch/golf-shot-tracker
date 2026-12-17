// v352 (Scott): Settings – Tempo training and Stroke dynamics in rounds; My Game › Putting – Tempo by slope; Round review – the putting
// tile's Stroke ratio line; Practice – Tempo practice only with Tempo training on. Run: NODE_PATH=$(npm root -g) node tests/stroke-dynamics-focused.js [outdir]
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const path = require('path'); const assert = require('assert');
const ROOT = path.join(__dirname, '..'), ARC = require('./fixtures/arcade-78.js'), OUT = process.argv[2], ok = (m) => console.log('  ✓ ' + m);
(async () => {
  const PORT = 8979, srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 1200));
  const now = Date.now(), day = 864e5, rounds = []; let seed = 3; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const SL = ['up', 'flat', 'down'];
  for (let w = 0; w < 4; w++) {
    const r = Object.assign(ARC.round(), { id: 'sd' + w, player: 'Scott', date: new Date(now - (4 - w) * 3 * day).toISOString() });
    r.holes.forEach((h) => { h.rows.forEach((x) => { if (x.loc !== 'green' && x.loc !== 'holed') return; const sl = SL[Math.floor(rnd() * 3)]; x.rd = sl + '-s';
      x.tp = { r: Math.round(((sl === 'down' ? 1.72 : 2.0) + (rnd() - 0.5) * 0.3) * 100) / 100, b: 0.7, f: 0.35 }; }); });
    rounds.push(r);
  }
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), errs = [];
  try {
    const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage(); page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto('http://127.0.0.1:' + PORT + '/?x=' + now);
    await page.evaluate((R) => { localStorage.setItem('golfsg.steps.v1', 'off'); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.rounds.v1', JSON.stringify(R)); localStorage.setItem('golfsg.tempo.v1', '1'); }, rounds);
    await page.reload(); await page.waitForTimeout(500);
    const A = () => page.evaluate(() => window.STROKEWISE_APP);
    // v357 (Scott): out of Beta – a phone that never touched the switches has both on
    await page.evaluate(() => localStorage.removeItem('golfsg.tempo.v1')); await page.reload(); await page.waitForTimeout(300);
    assert.deepStrictEqual(await page.evaluate(() => [window.STROKEWISE_APP.tempoOn(), window.STROKEWISE_APP.tempoRoundOn()]), [true, true]); ok('1.0: tempo on for everyone by default');
    // before v352 the one switch did both: rounds follow it until set
    assert.strictEqual(await page.evaluate(() => window.STROKEWISE_APP.tempoRoundOn()), true); ok('an older phone with Putting tempo on keeps rounds on');
    // My Game › Putting
    await page.evaluate(() => { const x = document.querySelector('[data-act="mygame"]'); if (x) x.click(); }); await page.waitForTimeout(300);
    await page.click('#mgqrow [data-act="puaopen"]'); await page.waitForSelector('#puapage');
    assert.ok(await page.$('#puaratio'), 'Tempo by slope card'); ok('My Game › Putting: Tempo by slope');
    assert.strictEqual(await page.$$eval('#puarband button', (e) => e.length), 5); ok('five distance groups');
    await page.click('#puarband [data-v="mid"]'); assert.ok(await page.$$eval('#puaratio .puaratio circle, #puaratio .puaratio path', (e) => e.length) > 0); ok('dots for 8–15 ft');
    const txt = await page.textContent('#puaratio'); assert.match(txt, /Downhill/); assert.match(txt, /slow through/); ok('downhill named: slow through');
    if (OUT) await (await page.$('#puaratio')).screenshot({ path: OUT + '/ratio-card.png' });
    // Settings: rounds off – the card goes
    await page.evaluate(() => { localStorage.setItem('golfsg.temporound.v1', '0'); }); await page.reload(); await page.waitForTimeout(400);
    await page.evaluate(() => { const x = document.querySelector('[data-act="mygame"]'); if (x) x.click(); }); await page.waitForTimeout(300); await page.click('#mgqrow [data-act="puaopen"]'); await page.waitForSelector('#puapage');
    assert.strictEqual(await page.$('#puaratio'), null); ok('rounds off: no Stroke ratio card');
    assert.strictEqual(await page.evaluate(() => window.STROKEWISE_APP.tempoRoundOn()), false);
    // Practice: Tempo practice only with Tempo training on
    await page.reload(); await page.waitForTimeout(300); await page.click('#tbpractice'); await page.waitForSelector('#practicepage'); assert.ok(await page.$('#tpcard'), 'Tempo card with training on'); ok('Practice: Tempo practice with training on');
    await page.evaluate(() => localStorage.setItem('golfsg.tempo.v1', '0')); await page.reload(); await page.waitForTimeout(300); await page.click('#tbpractice'); await page.waitForSelector('#practicepage');
    assert.strictEqual(await page.$('#tpcard'), null); ok('Practice: no Tempo practice with training off');
    // Round review: the putting tile's Stroke ratio line (rounds on)
    await page.evaluate(() => { localStorage.setItem('golfsg.temporound.v1', '1'); }); await page.reload(); await page.waitForSelector('#home');
    if (await page.$('#tbplus')) await page.click('#navbtn');
    await page.click('[data-act="history"]'); await page.click('#histlist [data-act="open"][data-id="sd3"]'); await page.waitForSelector('#takeaway');
    const line = await page.textContent('.tktile[data-area="putting"] #tkratio'); assert.match(line, /Stroke ratio\s*\d\.\d:1/); ok('Round review putting tile: ' + line.replace(/\s+/g, ' ').trim());
    if (OUT) await (await page.$('.tktile[data-area="putting"]')).screenshot({ path: OUT + '/tile.png' });
    await page.evaluate(() => { localStorage.setItem('golfsg.temporound.v1', '0'); }); await page.reload(); await page.waitForSelector('#home');
    if (await page.$('#tbplus')) await page.click('#navbtn');
    await page.click('[data-act="history"]'); await page.click('#histlist [data-act="open"][data-id="sd3"]'); await page.waitForSelector('#takeaway');
    assert.strictEqual(await page.$('#tkratio'), null); ok('rounds off: no Stroke ratio line');
    if (errs.length) throw new Error(errs.join('\n'));
    console.log('PASS stroke-dynamics-focused');
  } finally { await b.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

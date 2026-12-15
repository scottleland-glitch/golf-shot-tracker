// v344 (Scott): the follow-the-buzz trainer is gone – a watch Tempo session (kind 'check') lands on the phone as putting practice,
// and Practice › Tempo shows its % green and average ratio. Run: NODE_PATH=$(npm root -g) node tests/tempo-check-focused.js [outdir]
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const assert = require('assert'); const OUT = process.argv[2];
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', '8993', '--bind', '127.0.0.1'], { cwd: __dirname + '/..', stdio: 'ignore' }); await new Promise(r => setTimeout(r, 1200));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), errs = [];
  try {
    const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage(); page.on('pageerror', e => errs.push(String(e)));
    await page.addInitScript(() => { window.STROKEWISE_WATCH = { panel: () => '', push: () => Promise.resolve(), changed() {}, drain: () => Promise.resolve(), process: () => Promise.resolve() }; });
    await page.goto('http://127.0.0.1:8993/');
    await page.evaluate(() => { localStorage.setItem('golfsg.steps.v1', 'off'); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.tempo.v1', '1'); });
    await page.reload(); await page.waitForTimeout(300);
    const hits = [[0.62, 0.31, 0], [0.6, 0.33, 1], [0.6, 0.3, 0], [0.5, 0.4, 2]].map(([b, f, g]) => ({ b, f, r: +(b / f).toFixed(2), sz: 10, src: 'impact', g }));
    const res = await page.evaluate((hits) => window.STROKEWISE_APP.tempoIn({ id: 'c1', t: Date.now(), tp: JSON.stringify({ kind: 'check', sess: 'tsC', min: 6, day: '2026-12-14', str: 1, hits }) }), hits);
    assert.ok(res && res.ok !== false, 'the phone takes a Tempo session'); console.log('  ✓ phone takes a watch Tempo session');
    await page.click('#tbpractice'); await page.waitForSelector('#practicepage'); await page.waitForTimeout(300);
    const row = await page.$eval('#tpcard', (e) => e.textContent).catch(() => '');
    assert.ok(/Start Tempo on your watch and just putt/.test(row), 'Practice › Tempo explains just putting: ' + row.slice(0, 120));
    assert.ok(/50% · 1\.8/.test(row), 'the session row: 2 of 4 green, average ratio: ' + row); console.log('  ✓ Practice › Tempo: 50% green · average 1.8');
    const logged = await page.evaluate(() => JSON.parse(localStorage.getItem('golfsg.practice.v1') || '[]').some((x) => /^pr-t-c1/.test(x.id)));
    assert.ok(logged, 'counts as putting practice'); console.log('  ✓ counts as putting practice');
    if (OUT) await page.screenshot({ path: OUT + '/tempo-check-practice.png', fullPage: true });
    assert.deepStrictEqual(errs, []); console.log('PASS tempo-check-focused');
  } finally { await b.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

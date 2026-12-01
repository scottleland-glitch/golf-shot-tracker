// v287 Tiger 5: the Round stats card (count, rules, tap a hole) and the Stats section (trend + by rule). Run: node tests/tiger5-focused.js
const { chromium } = require('playwright-core'); const assert = require('assert'); const { spawn } = require('child_process');
const ARC = require('./fixtures/arcade-78.js'), SG = require('../sg.js'); const PORT = 8883, BASE = 'http://127.0.0.1:' + PORT + '/', ok = m => console.log('  ✓ ' + m);
const OUT = process.env.SHOTS || process.argv[2] || '/tmp';
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: __dirname + '/../', stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 1200)); const errors = [];
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  try {
    const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' })).newPage();
    page.setDefaultTimeout(15000); page.on('pageerror', e => errors.push(String(e)));
    const r1 = Object.assign(ARC.round(), { player: 'Scott' }), r2 = Object.assign(ARC.round(), { id: 'arc2', player: 'Scott', date: new Date(Date.parse(r1.date) - 7 * 864e5).toISOString() });
    const want = SG.tiger5(r1);
    await page.goto(BASE + '?x=' + Date.now());
    await page.evaluate(rs => { localStorage.clear(); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.rounds.v1', JSON.stringify(rs)); }, [r1, r2]);
    await page.reload(); await page.waitForSelector('#home'); if (await page.$('#tbplus')) await page.click('#navbtn');
    await page.click('[data-act="history"]'); await page.click('#histlist [data-act="open"][data-id="arc78"]'); await page.waitForSelector('#t5card');
    assert.strictEqual(+(await page.textContent('#t5n')), want.n, 'card count = sg.js');
    assert.strictEqual(await page.$$eval('#t5card .t5row', e => e.length), 5);
    const first = Object.keys(want.by).map(k => want.by[k]).filter(L => L.length)[0];
    if (OUT) await page.locator('#t5card').screenshot({ path: OUT + '/t5-card.png' });
    ok('Round stats: Tiger 5 card – ' + want.n + ' broken, five rules, holes listed');
    if (first) { await page.click('#t5card .t5hole >> nth=0'); await page.waitForSelector('#holenav'); assert.match(await page.textContent('#hncur'), new RegExp('^Hole ' + first[0] + ' ')); await page.click('#holeback'); await page.waitForSelector('#t5card'); ok('tap a hole → that hole; ‹ Round stats back'); }
    await page.click('#tbstats'); await page.waitForSelector('#stcats'); await page.click('#stcat-tiger5 .stcath'); await page.waitForSelector('#t5chart'); await page.waitForSelector('#t5brkchart');
    assert.match(await page.textContent('#stcat-tiger5 .stcath'), /Tiger 5/);
    if (OUT) await page.locator('#stcat-tiger5').screenshot({ path: OUT + '/t5-stats.png' });
    ok('Stats: Tiger 5 section – per round over time + by rule');
    assert.deepStrictEqual(errors, []); console.log('PASS tiger5-focused');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });

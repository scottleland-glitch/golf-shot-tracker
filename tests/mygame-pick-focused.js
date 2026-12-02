// v288 My Game › Choose: one round (its own SG spider), a tournament (grouped – tap the event), any set; Done folds it to a line. iPhone 390x844.
// Run: node tests/mygame-pick-focused.js [outDir]
const { chromium } = require('playwright-core'); const assert = require('assert'); const { spawn } = require('child_process');
const ARC = require('./fixtures/arcade-78.js');
const ROOT = __dirname + '/../', OUT = process.argv[2] || '', PORT = 8857, BASE = 'http://127.0.0.1:' + PORT + '/', ok = (m) => console.log('  ✓ ' + m);
// 10 rounds: a 3-round tournament at Lakeridge on back-to-back days (3, 4, 5 days ago) + 7 others every 9 days
const now = Date.now(), D = (d) => new Date(now - d * 864e5).toISOString(), rounds = [];
[3, 4, 5].forEach((d, i) => rounds.push(Object.assign(ARC.round(), { id: 't' + i, player: 'Scott', baseline: 'scm', course: 'Lakeridge', play: 'tournament', date: D(d) })));
for (let i = 0; i < 7; i++) rounds.push(Object.assign(ARC.round(), { id: 'g' + i, player: 'Scott', baseline: 'scm', course: 'Wolf Run', date: D(14 + i * 9) }));
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 1500)); const errors = [];
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  try {
    const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' })).newPage();
    page.setDefaultTimeout(20000); page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(BASE + '?x=' + Date.now());
    await page.evaluate((rs) => { localStorage.clear(); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.rounds.v1', JSON.stringify(rs)); }, rounds);
    await page.reload(); await page.waitForSelector('#home'); await page.click('#tbmygame'); await page.waitForSelector('#mygame');
    const head = () => page.textContent('#mgtilewrap .mgtileh');
    await page.click('#mgchoose'); await page.waitForSelector('#mgpickbox');
    assert.strictEqual(await page.$$eval('#mgpicklist .stpk', (e) => e.length), 10); assert.strictEqual(await page.$$eval('#mgpicklist .stpk.sel', (e) => e.length), 1, 'starts on the newest round');
    assert.match(await head(), /^Lakeridge · \d+\/\d+ · 1 round/); assert.ok(await page.$('#mygame .rcur'), 'the spider for that one round');
    assert.match(await page.textContent('#mgpicklist .stpk.sel .strc'), /🏆 Lakeridge/);
    if (OUT) await page.screenshot({ path: OUT + '/mg-pick-one.png' });
    ok('Choose → the newest round on its own: the spider + tiles for 1 round, tournament rounds marked 🏆');
    assert.strictEqual(await page.$$eval('#mgevents .stevent', (e) => e.length), 1); await page.click('#mgevents .stevent');
    await page.waitForFunction(() => /^Lakeridge · \d+\/\d+–\d+\/\d+ · 3 rounds/.test(document.querySelector('#mgtilewrap .mgtileh').textContent));
    assert.ok(await page.$('#mgevents .stevent.sel')); ok('tap the tournament → its 3 rounds together');
    await page.click('#mgpicklist .stpk >> nth=0'); await page.click('#mgpicklist .stpk >> nth=1');
    await page.click('#mgpicklist [data-id="g0"]'); await page.waitForFunction(() => /^Chosen rounds · 2 rounds/.test(document.querySelector('#mgtilewrap .mgtileh').textContent));
    ok('untick / tick → any set (Chosen rounds · 2)');
    await page.click('#mgpicklist [data-id="t2"]'); await page.waitForFunction(() => /^Lakeridge · \d+\/\d+ · 1 round/.test(document.querySelector('#mgtilewrap .mgtileh').textContent) === false);
    await page.click('#mgpicklist [data-id="g0"]'); await page.waitForFunction(() => /^Lakeridge · \d+\/\d+ · 1 round/.test(document.querySelector('#mgtilewrap .mgtileh').textContent));
    await page.click('#mgpickdone'); await page.waitForSelector('#mgpicksum'); assert.strictEqual(await page.$('#mgpickbox'), null); assert.match(await page.textContent('#mgpicksum'), /Lakeridge · \d+\/\d+\s*Change/);
    if (OUT) await page.screenshot({ path: OUT + '/mg-pick-done.png' });
    await page.click('#mgpickchange'); await page.waitForSelector('#mgpickbox'); ok('Done → one line with Change; Change opens the list again');
    await page.click('[data-act="mgperiod"][data-v="3m"]'); await page.waitForFunction(() => !document.getElementById('mgpickbox') && /^Last 3 months/.test(document.querySelector('#mgtilewrap .mgtileh').textContent));
    await page.click('#mgchoose'); await page.waitForSelector('#mgpickbox'); assert.strictEqual(await page.$$eval('#mgpicklist .stpk.sel', (e) => e.length), 1, 'the pick is kept');
    assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth <= 390), true, 'no sideways scroll');
    ok('back to 3 months and Choose again → the same pick');
    assert.deepStrictEqual(errors, []); console.log('PASS mygame-pick-focused');
  } finally { await b.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

// v290 Finished = quick buttons + More ▾. Off the green: Fairway · Rough · Green · Bunker · More; on the green: In the hole · Green · Rough · Bunker · More.
// Run: node tests/finq-focused.js [outDir]   (iPhone 390x844)
const { chromium } = require('playwright-core'); const assert = require('assert'); const { spawn } = require('child_process');
const ROOT = __dirname + '/../', OUT = process.argv[2] || '', PORT = 8871, BASE = 'http://127.0.0.1:' + PORT + '/', ok = (m) => console.log('  ✓ ' + m);
const holes = () => Array.from({ length: 18 }, (_, i) => ({ par: 4, finished: false, rows: [{ loc: 'tee', dist: i === 0 ? 400 : 380, dir: '', pen: false }] }));
const R = { v: 3, dv: 2, id: 'fq1', date: new Date().toISOString(), course: 'Ridgeview', tee: 'White', player: 'Scott', baseline: 'pga', holes: holes() };
const seed = (r) => { localStorage.clear(); localStorage.setItem('golfsg.steps.v1', 'off'); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1');
  localStorage.setItem('golfsg.rounds.v1', JSON.stringify([r])); localStorage.setItem('golfsg.current.v1', r.id); };
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 1200)); const errors = [];
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  try {
    const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' })).newPage();
    page.setDefaultTimeout(15000); page.on('pageerror', (e) => errors.push(String(e)));
    const rows = () => page.evaluate(() => JSON.parse(localStorage.getItem('golfsg.rounds.v1'))[0].holes[0].rows);
    const keys = () => page.$$eval('#finq .finqb', (e) => e.map((x) => x.textContent.trim()));
    await page.goto(BASE + '?x=' + Date.now()); await page.evaluate(seed, R); await page.reload(); await page.waitForSelector('#home');
    await page.click('#resumepill'); await page.waitForSelector('.shotcard[data-k="0"] #finq');
    assert.deepStrictEqual(await keys(), ['Fairway', 'Rough', 'Green', 'Bunker', 'More ▾']);
    assert.strictEqual(await page.textContent('#scfinv'), '–'); assert.strictEqual(await page.$('select.sc-finsel option[value="fairway"]'), null, 'the quick ones are not in More');
    const box = await page.locator('#finq').boundingBox(); assert.ok(box.x >= 16 && box.x + box.width <= 374, 'the row fits the screen');
    const fits = await page.$$eval('#finq .finqb', (e) => e.every((x) => x.scrollWidth <= x.clientWidth + 1)); assert.ok(fits, 'no label cut off');
    if (OUT) await page.locator('.shotcard[data-k="0"]').screenshot({ path: OUT + '/finq-tee.png' });
    ok('tee shot: Fairway · Rough · Green · Bunker · More ▾ in one row, labels fit');
    await page.click('#finq [data-v="rough"]'); await page.waitForSelector('#finq [data-v="rough"].on');
    assert.strictEqual((await rows())[1].loc, 'rough'); assert.strictEqual(await page.textContent('#scfinv'), 'Rough'); ok('one tap: Rough → stored, lit, shown under Finished');
    await page.selectOption('select.sc-finsel[data-k="0"]', 'trees'); await page.waitForSelector('#finq .finqmore.on');
    assert.strictEqual((await rows())[1].loc, 'trees'); assert.match(await page.textContent('#finq .finqmore'), /^Trees ▾/); assert.strictEqual(await page.$('#finq .finqb.on[data-v]'), null);
    ok('More ▾ → Trees: stored, More shows "Trees ▾" lit');
    await page.selectOption('select.sc-finsel[data-k="0"]', 'ob'); await page.waitForFunction(() => /^OB/.test(document.querySelector('#finq .finqmore').textContent));
    assert.strictEqual((await rows())[1].loc, 'ob'); ok('More ▾ → OB (+1)');
    await page.click('#finq [data-v="fairway"]'); await page.waitForSelector('#finq [data-v="fairway"].on'); assert.strictEqual((await rows())[1].loc, 'fairway'); assert.ok(!(await rows())[1].pen);
    ok('back to Fairway from OB: penalty gone');
    // shot 2 from 150 → Green; shot 3 is a putt: In the hole · Green · Rough · Bunker
    await page.click('[data-act="nextshot"][data-k="0"]'); await page.waitForSelector('input[data-row="1"]'); await page.fill('input[data-row="1"]', '150'); await page.dispatchEvent('input[data-row="1"]', 'change');
    await page.waitForSelector('.shotcard[data-k="1"] #finq'); await page.click('#finq [data-k="1"][data-v="green"]'); await page.waitForSelector('#finq [data-k="1"][data-v="green"].on');
    await page.click('[data-act="nextshot"][data-k="1"]'); await page.waitForSelector('input[data-row="2"]'); await page.fill('input[data-row="2"]', '18'); await page.dispatchEvent('input[data-row="2"]', 'change');
    await page.waitForSelector('.shotcard[data-k="2"] #finq.finqg');
    assert.deepStrictEqual(await keys(), ['In the hole', 'Green', 'Rough', 'Bunker', 'More ▾']);
    assert.ok(await page.$$eval('#finq .finqb', (e) => e.every((x) => x.scrollWidth <= x.clientWidth + 1)), 'no label cut off');
    if (OUT) await page.locator('.shotcard[data-k="2"]').screenshot({ path: OUT + '/finq-green.png' });
    ok('on the green: In the hole · Green · Rough · Bunker · More ▾');
    await page.click('#finq [data-k="2"][data-v="green"]'); await page.waitForFunction(() => JSON.parse(localStorage.getItem('golfsg.rounds.v1'))[0].holes[0].rows.length === 4);
    await page.click('[data-act="nextshot"][data-k="2"]'); await page.waitForSelector('input[data-row="3"]'); await page.fill('input[data-row="3"]', '2'); await page.dispatchEvent('input[data-row="3"]', 'change');
    await page.waitForSelector('.shotcard[data-k="3"] #finq.finqg'); await page.click('#finq [data-k="3"][data-v="in"]');
    await page.waitForFunction(() => { const r = JSON.parse(localStorage.getItem('golfsg.rounds.v1'))[0].holes[0].rows; return r[r.length - 1].loc === 'holed' || r.some((x) => x.holeOut); });
    ok('putt: Green, then In the hole → holed in one tap');
    assert.deepStrictEqual(errors, []); console.log('PASS finq-focused');
  } finally { await b.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

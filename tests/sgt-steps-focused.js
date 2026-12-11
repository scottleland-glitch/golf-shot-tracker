// v312 (Scott): the short game test step by step (the same steps the watch shows): ladder counts, made / missed putts, chip counts,
// bunker and wedge feet, up and down, Skip station, a station's result between stations, Progress and back, and Finish.
// Run: node tests/sgt-steps-focused.js [screenshot dir]
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const assert = require('assert'); const fs = require('fs');
const T = require('../shortgame.js');
const ROOT = __dirname + '/../', PORT = 8996, OUT = process.argv[2] || '', ok = m => console.log('  ✓ ' + m);
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' }); await new Promise(r => setTimeout(r, 1200));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const errs = [];
  try {
    const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' })).newPage(); page.setDefaultTimeout(15000);
    page.on('pageerror', e => errs.push(String(e))); page.on('dialog', d => d.accept()); const shot = async n => { if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await page.screenshot({ path: OUT + '/' + n + '.png' }); } };
    // an open test with the lag putts done
    const t = T.blank('sgtx1', new Date().toISOString(), 'Scott', 'pga'); for (let i = 0; i < 15; i++) t.shots.lag[i] = { zone: i % 3 ? 'in' : 'mid', dir: i % 3 ? '' : 'short' };
    await page.goto('http://127.0.0.1:' + PORT + '/?x=' + Date.now());
    await page.evaluate(TS => { localStorage.clear(); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.trackasked.v1', '1'); localStorage.setItem('golfsg.sgtests.v1', JSON.stringify(TS)); localStorage.setItem('golfsg.sgtintro.v1', '1'); }, [t]);
    await page.reload(); await page.waitForSelector('#home');
    await page.evaluate(() => { document.querySelector('[data-act="sgtopen"]') ? document.querySelector('[data-act="sgtopen"]').click() : null; });
    if (!(await page.$('#sgtresume'))) { await page.click('#tbplus'); await page.click('[data-act="sgtopen"]'); }
    await page.click('#sgtresume'); await page.waitForSelector('#sgspage'); ok('Carry on → the step-through');
    // ladder: three counts
    for (const [n, lbl] of [[7, 'Flat'], [5, 'Uphill'], [4, 'Downhill']]) { assert.match(await page.textContent('#sgswhat'), new RegExp('^' + lbl + ' ladder'));
      for (let k = 0; k < n; k++) await page.click('[data-act="sgtscnt"][data-v="1"]'); if (n === 5) await shot('1-ladder'); await page.click('#sgscsave'); }
    await page.waitForSelector('#sgsdone'); await shot('2-ladder-done'); await page.click('#sgsnextst');
    // compass: 16 made / missed
    for (let k = 0; k < 16; k++) { if (k === 5) await shot('3-putt'); if (k % 3) await page.click('#sgsmade'); else await page.click('[data-act="sgtsmiss"] >> nth=0'); }
    await page.waitForSelector('#sgsdone'); await page.click('#sgsnextst'); ok('ladder counts and 16 putts made / missed');
    // chips: short (3 boxes) – count all five; long; flop skipped; rough
    const count = async L => { for (const k of L) await page.click('#sgsc' + k); };
    await count(['in', 'in', 'mid', 'out']); await shot('4-chips'); await count(['in']); await page.waitForSelector('#sgsdone'); await page.click('#sgsnextst');
    await count(['in', 'mid', 'mid', 'out', 'out']); await page.waitForSelector('#sgsdone'); await page.click('#sgsnextst');
    assert.match(await page.textContent('#sgswhat'), /Count your 5/); assert.ok(await page.$('#sgscshort'), 'flop: didn’t reach the green');
    await page.click('#sgsskip'); assert.match(await page.textContent('.sgseb'), /Chips from rough/); ok('chips counted, flop skipped');
    await count(['in', 'in', 'in', 'mid', 'out']); await page.waitForSelector('#sgsdone'); await page.click('#sgsnextst');
    // bunker: feet, sand / over
    for (const [k, v] of [[0, 8], [1, 'sand'], [2, 'holed'], [3, 12], [4, 'over']]) { if (k === 0) await shot('5-bunker');
      if (typeof v === 'number') { await page.fill('#sgsft', String(v)); await page.click('#sgsftsave'); } else if (v === 'holed') await page.click('[data-act="sgtsholed"]'); else await page.click('[data-act="sgtsres"][data-v="' + v + '"]'); }
    await page.waitForSelector('#sgsdone'); await page.click('#sgsnextst');
    for (let k = 0; k < 5; k++) { await page.fill('#sgsft', String(15 + k)); await page.click('#sgsftsave'); } await page.waitForSelector('#sgsdone'); await page.click('#sgsnextst');
    // up and down
    for (let k = 0; k < 6; k++) await page.click('[data-act="sgtscnt"][data-v="1"]'); await page.click('#sgscsave'); await page.waitForSelector('#sgsdone'); await shot('6-updown-done'); await page.click('#sgsnextst');
    // wedges: feet + direction (the direction saves it)
    for (let k = 0; k < 15; k++) { await page.fill('#sgsft', String(10 + k)); if (k === 0) await shot('7-wedge'); await page.click('[data-act="sgtsft"] >> nth=' + (k % 9)); }
    await page.waitForSelector('#sgsfinish'); await shot('8-all-done'); ok('bunker / wedge feet, up and down');
    // progress page: all bars, flop skipped
    await page.click('[data-act="sgtprog"]'); await page.waitForSelector('#sgsprog'); assert.match(await page.textContent('#sgsbar-flop'), /Skipped/); await shot('9-progress'); await page.click('#sgsback');
    await page.click('#sgsfinish'); await page.waitForSelector('#sgtresult'); await shot('10-result');
    const st = await page.evaluate(() => JSON.parse(localStorage.getItem('golfsg.sgtests.v1'))[0]);
    assert.ok(st.done); assert.deepStrictEqual(st.skip, { flop: 1 }); assert.deepStrictEqual(st.shots.ladder.map(e => e.n), [7, 5, 4]); assert.strictEqual(st.shots.compass.filter(e => e.made).length, 10);
    assert.deepStrictEqual(st.shots.bkShort.map(e => e.res || e.ft), [8, 'sand', 0, 12, 'over']); assert.strictEqual(st.shots.updown[0].n, 6); assert.strictEqual(st.shots.wedge[1].dir, 'long');
    ok('saved: ' + T.entered(T.validTests([st])[0]) + ' of ' + T.totalOf(T.validTests([st])[0]) + ' shots, flop skipped');
    assert.deepStrictEqual(errs, []); console.log('PASS sgt-steps-focused');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });

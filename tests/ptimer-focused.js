// v312 (Scott): the practice timer – Start practice → tap an area, ticks never stop the clock, Switch keeps a session clock, Finish logs it
// (putting split into lag / short putts by the ticks). Also: a timer from the watch is merged (newer wins) and a finished one is logged once.
// Run: node tests/ptimer-focused.js [screenshot dir]
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const assert = require('assert'); const fs = require('fs');
const ROOT = __dirname + '/../', PORT = 8993, OUT = process.argv[2] || '', ok = m => console.log('  ✓ ' + m);
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' }); await new Promise(r => setTimeout(r, 1200));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const errs = [];
  try {
    const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' })).newPage(); page.setDefaultTimeout(15000);
    page.on('pageerror', e => errs.push(String(e))); const shot = async n => { if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await page.screenshot({ path: OUT + '/' + n + '.png' }); } };
    await page.addInitScript(() => { const real = Date.now; let off = 0; window.__skip = ms => { off += ms; }; Date.now = () => real() + off; });
    await page.goto('http://127.0.0.1:' + PORT + '/?x=' + Date.now());
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.trackasked.v1', '1'); localStorage.setItem('golfsg.setupdone.v1', '1'); });
    await page.reload(); await page.waitForSelector('#home'); await page.click('#tbpractice'); await page.waitForSelector('#prsess');
    assert.match(await page.textContent('#prsess'), /Start practice/); assert.ok(!(await page.$('#sessresume')), 'no session bar');
    await page.click('#prsess'); await page.waitForSelector('#ptpage'); await shot('1-pick'); ok('Start practice → pick an area');
    await page.click('#pta-putt'); await page.waitForSelector('#ptclock');
    for (const f of ['Speed', 'Start line']) await page.click('.ptchip >> text="' + f + '"');
    await page.evaluate(() => window.__skip(20 * 60e3)); await page.waitForTimeout(700);
    assert.match(await page.textContent('#ptclock'), /^20:0\d$/); await shot('2-putting'); ok('putting clock runs through the ticks: ' + await page.textContent('#ptclock'));
    await page.click('#pta-chip'); await page.click('.ptchip >> text="Flop"'); await page.evaluate(() => window.__skip(25 * 60e3)); await page.waitForTimeout(700);
    assert.match(await page.textContent('#ptclock'), /^25:0\d$/); assert.match(await page.textContent('#ptses'), /^45:0\d$/); assert.match(await page.textContent('#ptat-putt'), /^20:0\d$/);
    await shot('3-chipping'); ok('Switch: chipping ' + await page.textContent('#ptclock') + ', session ' + await page.textContent('#ptses'));
    // leave and come back: the bar on Practice
    await page.click('#ptleave'); await page.waitForSelector('#ptresumebar'); assert.match(await page.textContent('#ptresumebar'), /Chipping/); await shot('4-bar');
    await page.click('#ptresumebar'); await page.waitForSelector('#ptclock'); ok('Practice shows the timer bar; Open goes back');
    await page.click('#ptend'); await page.waitForSelector('#ptask'); await shot('5-finish'); await page.click('#ptsave'); await page.waitForSelector('#practicepage');
    const L = await page.evaluate(() => JSON.parse(localStorage.getItem('golfsg.practice.v1')).map(e => [e.spoke, e.min, e.focus, e.src]));
    // v356 (Scott): one Working on choice at a time, split by time – Speed was replaced by Start line at once, so the 20 min are short putts
    assert.deepStrictEqual(L, [['short', 20, 'Start line', 'timer'], ['chip', 25, 'Flop', 'timer']]); ok('logged ' + JSON.stringify(L));
    assert.ok(!(await page.$('#ptresumebar'))); await shot('6-logged');
    // from the watch: a newer timer replaces this one; a finished one logs once
    const r = await page.evaluate(() => { const A = window.STROKEWISE_APP, t = JSON.parse(localStorage.getItem('golfsg.ptimer.v1')).u + 1000, w = { id: 'ptwatch1', day: new Date(t).toISOString().slice(0, 10), u: t, run: false, cur: 'drive', ses: 30 * 60e3, at: 0, src: 'watch', A: { drive: { ms: 30 * 60e3, f: ['Shot shape'] } } };
      const a = A.ptimerIn(w); w.done = true; w.u = t + 1; const b2 = A.ptimerIn(w), c = A.ptimerIn(w);
      return [a.ok, b2.ok, c.ok, JSON.parse(localStorage.getItem('golfsg.practice.v1')).filter(e => e.src === 'watch').map(e => [e.spoke, e.min, e.focus])]; });
    assert.deepStrictEqual(r, [true, true, true, [['drive', 30, 'Shot shape']]]); ok('watch timer: merged, finished one logged once');
    assert.deepStrictEqual(errs, []); console.log('PASS ptimer-focused');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });

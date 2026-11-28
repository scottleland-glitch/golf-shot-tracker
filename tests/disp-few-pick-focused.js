// v277 (Scott): Dispersion › Rounds. (1) Tapping a distance with fewer than 3 approaches used to swap the map for a small note – the page jumped and the
// distance rail went back to the start. Now the map stays (its 1–2 balls drawn, no ring) with a note that 3+ are needed, and the rail stays put.
// (3) Tap a ball (a miss) → its shot card → ▶ Replay this hole opens the hole replay over Dispersion; ✕ comes back to the same place.
// (2) Choose: the list folds into one line after a tournament is picked (Change opens it, Done folds it). iPhone 390x844. Run: node tests/disp-few-pick-focused.js
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const assert = require('assert'); const path = require('path');
const REPO = path.join(__dirname, '..'), PORT = 8897, OUT = process.env.SHOTS || '/tmp/disp-few', ok = m => console.log('  ✓ ' + m);
require('fs').mkdirSync(OUT, { recursive: true });
const FIX = require(REPO + '/tests/fixtures/prox-rounds.js'), B = FIX.all(), ROUNDS = [];
// 6 rounds: a 2-day tournament (Oct 20–21), another (Oct 27–28) and 2 practice rounds; ids t1…
[['2026-10-20', 'tournament', 'Lakehouse'], ['2026-10-21', 'tournament', 'Lakehouse'], ['2026-10-27', 'tournament', 'Paradise Valley'], ['2026-10-28', 'tournament', 'Paradise Valley'], ['2026-11-02', 'practice', 'Somersett'], ['2026-11-09', 'practice', 'Somersett']]
  .forEach((x, i) => { const r = JSON.parse(JSON.stringify(B[i % B.length])); r.id = 't' + (i + 1); r.date = x[0] + 'T17:00:00.000Z'; r.play = x[1]; r.course = x[2]; ROUNDS.push(r); });
ROUNDS[5].holes[0].rows[1].dist = 232; ROUNDS[4].holes[0].rows[1].dist = 231; // 230 yd: 2 approaches (fewer than 3)
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: REPO, stdio: 'ignore' }); await new Promise(r => setTimeout(r, 1200));
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, serviceWorkers: 'block', reducedMotion: 'reduce' }), page = await ctx.newPage();
    page.setDefaultTimeout(15000); page.on('pageerror', e => errors.push(String(e)));
    await page.goto('http://127.0.0.1:' + PORT + '/?x=' + Date.now());
    await page.evaluate((R) => { localStorage.clear(); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.tourdone.v1', '1'); localStorage.setItem('golfsg.rounds.v1', JSON.stringify(R)); }, ROUNDS);
    await page.reload(); await page.waitForSelector('#home'); if (await page.$('#namesheet')) await page.click('[data-act="nameskip"]');
    await page.click('#tbplus'); await page.click('.sheet-item[data-act="dspadd"]'); await page.waitForSelector('#disp');
    await page.click('[data-act="dspsrc"][data-v="rounds"]'); await page.waitForSelector('#dspyds');
    // ---- 1. a distance with 1-2 approaches keeps the map
    const ch = await page.$$eval('#dspyds .dspyd', L => L.map(e => [+e.getAttribute('data-v'), +e.querySelector('span').textContent]));
    const few = ch.filter(c => c[1] < 3).pop(), full = ch.filter(c => c[1] >= 3)[0]; assert.ok(few && full, 'fixture has a few-shot and a full distance ' + JSON.stringify(ch));
    await page.click('#dspyds [data-v="' + full[0] + '"]'); await page.waitForSelector('#dspcvwrap canvas');
    await page.$eval('#dspyds', r => { r.scrollLeft = r.scrollWidth; }); await page.$eval('#dspyds', e => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 120)); await page.waitForTimeout(200);
    const before = await page.evaluate(() => ({ sl: document.getElementById('dspyds').scrollLeft, y: scrollY, top: document.getElementById('dspyds').getBoundingClientRect().top }));
    await page.click('#dspyds [data-v="' + few[0] + '"]'); await page.waitForTimeout(400);
    const after = await page.evaluate(() => ({ sl: document.getElementById('dspyds').scrollLeft, y: scrollY, top: document.getElementById('dspyds').getBoundingClientRect().top, cv: !!document.querySelector('#dspcvwrap canvas'),
      h: document.querySelector('#dspcvwrap canvas').clientHeight, note: (document.getElementById('dspfew') || {}).textContent, act: !!document.getElementById('dspactual') }));
    assert.ok(after.cv && after.h > 200, 'map stays open'); assert.match(after.note, new RegExp('^' + few[1] + ' approach(es)? from ' + few[0] + ' yd.*3\\+ needed')); assert.ok(!after.act, 'no numbers from 1–2 shots');
    assert.ok(Math.abs(after.sl - before.sl) < 2 && Math.abs(after.top - before.top) < 2, 'rail and page stay put ' + JSON.stringify([before, after]));
    ok(few[0] + ' yd (' + few[1] + ' shot' + (few[1] === 1 ? '' : 's') + '): map stays open with "' + after.note + '"; rail and page did not move');
    await page.screenshot({ path: OUT + '/few-map.png' });
    await page.click('#dspyds [data-v="' + full[0] + '"]'); await page.waitForTimeout(300); assert.ok(!(await page.$('#dspfew')) && await page.$('#dspactual')); ok('back to ' + full[0] + ' yd: note gone, numbers back');
    // ---- 3. tap a red ball → shot card → replay
    const red = async () => page.evaluate(() => { const c = document.getElementById('dspcv'), x = c.getContext('2d'), W = c.width, H = c.height, d = x.getImageData(0, 0, W, H).data, k = c.width / c.clientWidth, r = c.getBoundingClientRect();
      for (let i = 0; i < d.length; i += 4) { if (d[i] > 190 && d[i + 1] < 70 && d[i + 2] < 70) { const px = (i / 4) % W, py = Math.floor(i / 4 / W); if (py < 40 * k) continue; return { x: r.left + px / k, y: r.top + py / k + 1 }; } } return null; });
    await page.$eval('#dspcvwrap', e => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 150)); await page.waitForTimeout(300);
    const pt = await red(); assert.ok(pt, 'a red ball on the map'); const y0 = await page.evaluate(() => scrollY);
    await page.mouse.click(pt.x, pt.y); await page.waitForSelector('#dspshot'); await page.waitForTimeout(300);
    const card = await page.textContent('#dspshot'); assert.match(card, /Hole \d+ \(par \d\).*Shot \d+ from \d+ yd.*missed the green.*Replay this hole/); assert.ok(!(await page.$('.dspfs')), 'tapping a ball does not open full screen');
    ok('tap a red ball: "' + card.replace(/\s+/g, ' ').replace('✕', '').trim() + '"'); await page.screenshot({ path: OUT + '/shot-card.png' });
    const hn = +card.match(/Hole (\d+)/)[1]; await page.click('.dspshotrp'); await page.waitForSelector('#replayview');
    const rh = await page.textContent('#replayview .maphead b'); assert.strictEqual(rh, 'Hole ' + hn + ' replay'); ok('▶ Replay this hole: "' + rh + '" over Dispersion'); await page.screenshot({ path: OUT + '/shot-replay.png' });
    await page.click('[data-act="rpclose"]'); await page.waitForTimeout(300); assert.ok(!(await page.$('#replayview')) && await page.$('#disp'), 'back on Dispersion');
    assert.ok(Math.abs((await page.evaluate(() => scrollY)) - y0) < 3, 'same place'); ok('✕ Close: back on Dispersion where it was');
    // pin location: tap a ball there too
    await page.evaluate(() => window.scrollTo(0, 0)); await page.click('[data-act="dspsrc"][data-v="pins"]'); await page.waitForSelector('#dsprgrid');
    if (await page.$('#dsprgrid .dspcell:not(.none)')) { /* pins exist in this fixture only if set */ }
    await page.click('[data-act="dspsrc"][data-v="rounds"]'); await page.waitForSelector('#dspyds');
    // ---- 2. Choose folds up after a tournament
    await page.evaluate(() => window.scrollTo(0, 0)); await page.click('[data-act="dsprplay"][data-v="pick"]'); await page.waitForSelector('#dsppick .dspevs');
    const evs = await page.$$eval('#dsppick .dspev b', L => L.map(e => e.textContent)); assert.deepStrictEqual(evs, ['🏆 Paradise Valley', '🏆 Lakehouse']); ok('Choose opens the list: ' + evs.join(', '));
    await page.screenshot({ path: OUT + '/pick-open.png' });
    await page.click('#dsppick .dspev[data-v="1"]'); await page.waitForSelector('#dsppick.dsppickc');
    const sum = await page.textContent('#dsppick'); assert.match(sum, /🏆 Lakehouse.*2 rounds.*Change/); assert.ok(!(await page.$('#dsppick .dsprds')), 'list folded');
    const ph = await page.$eval('#dsppick', e => e.getBoundingClientRect().height); assert.ok(ph < 90, 'one line ' + ph);
    ok('tap a tournament: the list folds to one line – "' + sum.replace(/\s+/g, ' ').trim() + '" (' + Math.round(ph) + 'px)');
    await page.screenshot({ path: OUT + '/pick-folded.png' });
    await page.click('#dsppick .dsppicksum'); await page.waitForSelector('#dsppick .dsprds'); ok('Change opens it again');
    await page.click('#dsppick .dsprd[data-v="t5"]'); await page.waitForTimeout(200); assert.ok(await page.$('#dsppick .dsprds'), 'ticking rounds keeps it open');
    await page.click('#dsppick .dsppickdone'); await page.waitForSelector('#dsppick.dsppickc'); assert.match(await page.textContent('#dsppick'), /3 rounds picked.*Change/); ok('tick a round, Done: folds to "3 rounds picked"');
    assert.deepStrictEqual(errors, []); console.log('PASS disp-few-pick-focused');
  } finally { await browser.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });

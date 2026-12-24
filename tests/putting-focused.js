// v325: My Game › Putting – the page opens from My Game, reads 8 rounds with the read entered, switches range and back.
// Run: node tests/putting-focused.js [screenshot-dir]
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const path = require('path');
const ROOT = path.join(__dirname, '..'), ARC = require('./fixtures/arcade-78.js');
(async () => {
  const PORT = 8987, OUT = process.argv[2], srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' }); await new Promise(r => setTimeout(r, 1200));
  const now = Date.now(), day = 864e5, rounds = [];
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const SL = ['up', 'flat', 'down'], BR = ['l', 's', 'r'];
  for (let w = 0; w < 8; w++) {
    const r = Object.assign(ARC.round(), { id: 'p' + w, player: 'Scott', play: w % 2 ? 'tournament' : 'practice', date: new Date(now - (8 - w) * 4 * day).toISOString() }), tx = w % 2 ? 4 : 0; // tournaments: speed gets worse
    r.holes.forEach(h => { const rows = h.rows, g = rows.findIndex(x => x.loc === 'green' || x.loc === 'holed'); if (g < 0) return;
      const sl = SL[Math.floor(rnd() * 3)], br = BR[Math.floor(rnd() * 3)]; rows[g].rd = sl + '-' + br;
      if (rows[g].loc === 'holed' || rows[g + 1] == null) return;
      // the player's habits: downhill runs past, uphill comes up short, breaking misses die at the hole on the low side
      const nx = rows[g + 1], ft = rows[g].dist;
      if (sl === 'down') { nx.dir = 'long'; nx.dist = Math.max(nx.dist, ft > 12 ? 4 + tx : 3); }
      else if (sl === 'up') { nx.dir = 'short'; nx.dist = Math.max(nx.dist, ft > 12 ? 4 + tx : 2); }
      else if (br !== 's') { nx.dir = br === 'r' ? 'right' : 'left'; nx.dist = 1; } else nx.dir = 'long'; });
    rounds.push(r);
  }
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:' + PORT + '/?x=' + now);
  await page.evaluate(R => { ['golfsg.steps.v1'].forEach(k => localStorage.setItem(k, 'off')); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.rounds.v1', JSON.stringify(R)); localStorage.setItem('golfsg.mybench.v1', JSON.stringify({ Scott: 'pga' })); }, rounds);
  await page.reload(); await page.waitForTimeout(500);
  await page.evaluate(() => { const b = document.querySelector('[data-act="mygame"]'); if (b) b.click(); }); await page.waitForTimeout(400);
  const assert = require('assert'), ok = m => console.log('  ✓ ' + m);
  assert.ok(await page.$('#mgqrow [data-act="puaopen"]'), 'My Game has a Putting button'); ok('My Game › Putting button');
  if (OUT) await page.screenshot({ path: OUT + '/putting-0-mygame.png' });
  await page.click('#mgqrow [data-act="puaopen"]'); await page.waitForSelector('#puapage');
  assert.match(await page.textContent('#puapage .title'), /Putting/); assert.match(await page.textContent('#puapage .title span'), /8 rounds/); ok('opens with 8 rounds');
  assert.ok(await page.$('#puafind .puaf[data-k="slope"]'), 'same-speed finding'); ok('finds downhill long + uphill short');
  assert.strictEqual(await page.$$eval('.puaslope .puadot, .puaslope .puax', e => e.length) > 5, true); ok('slope chart has dots'); assert.strictEqual(await page.$$eval('#puaband button', e => e.length), 5); ok('five distance ranges');
  if (OUT) { await page.screenshot({ path: OUT + '/putting-1.png', fullPage: true }); }
  if (OUT) { const el = await page.$('#puaspeed'); if (el) await el.screenshot({ path: OUT + '/putting-speed.png' }); }
  assert.ok(await page.$('#puawhy .puac[data-k="pressure"]'), 'pressure named'); ok('Why the speed is off: pressure from tournament rounds');
  if (OUT) await (await page.$('#puawhy')).screenshot({ path: OUT + '/putting-why.png' });
  await page.click('[data-act="puatip"][data-v="brk"]'); assert.ok(await page.$('#puatip-brk')); ok('(i) opens its note');
  await page.click('#puapage [data-act="mgperiod"][data-v="r2"]'); assert.match(await page.textContent('#puapage .title span'), /2 rounds/); ok('My Game time frame: last 2 rounds');
  await page.click('#puapage [data-act="mgperiod"][data-v="all"]'); await page.click('[data-act="puatour"][data-v="1"]'); assert.match(await page.textContent('#puapage .title span'), /4 tournament rounds/); ok('Tournaments only');
  await page.click('[data-act="puatour"][data-v="0"]');
  await page.click('[data-act="mygame"]'); await page.waitForSelector('#mygame'); ok('‹ My Game goes back');
  await page.evaluate(() => document.documentElement.classList.add('dark')); await page.click('#mgqrow [data-act="puaopen"]'); await page.waitForSelector('#puapage');
  if (OUT) await page.screenshot({ path: OUT + '/putting-2-dark.png', fullPage: true });
  assert.deepStrictEqual(errs, []); ok('no page errors');
  await b.close(); srv.kill(); console.log('putting-focused: all good');
})().catch(e => { console.error(e); process.exit(1); });

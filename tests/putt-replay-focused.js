// v378 (Scott): ▶ Putt replay on Round stats, in the browser. Run: NODE_PATH=<dir with playwright-core> node tests/putt-replay-focused.js [outdir]
const { chromium } = require('playwright-core'), { spawn } = require('child_process'), path = require('path'), assert = require('assert'), F = require('./fixtures/report-player.js');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2], PORT = 8990, ok = (m) => console.log('  ✓ ' + m);
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 1200)); const errs = [];
  const r = F.make({ now: Date.now(), seed: 97, rounds: 1, player: 'Scott' }).rounds[0], so = { v: 3, dv: 2, id: 'so', date: new Date(Date.now() - 9e8).toISOString(), course: 'Card only', player: 'Scott', baseline: 'scm', scoreOnly: true, holes: r.holes.map((h) => ({ par: h.par, so: true, score: h.par, putts: 2, finished: true, rows: [] })) };
  ['backleft', '', 'frontright', 'center', 'backright', 'midleft', 'frontcenter', 'backcenter', 'midright'].forEach((p, i) => { r.holes[i].pin = p; r.holes[i + 9].pin = p; });
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  try {
    for (const dark of [false, true]) {
      const p = await (await b.newContext({ viewport: dark ? { width: 375, height: 667 } : { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' })).newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (x) => errs.push(String(x)));
      await p.goto('http://127.0.0.1:' + PORT + '/'); await p.evaluate((L) => { localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.rounds.v1', JSON.stringify(L)); }, [r, so]); await p.reload(); await p.waitForTimeout(400);
      const sn = await p.$('[data-act="bksnooze"]'); if (sn) await sn.click(); if (dark) await p.evaluate(() => document.documentElement.classList.add('dark'));
      const openR = async (id) => { await p.click('#navbtn'); await p.click('.sheet-item[data-act="history"]'); await p.waitForTimeout(300); await p.evaluate((i) => document.querySelector('[data-act="open"][data-id="' + i + '"], [data-act="open"][data-v="' + i + '"]').click(), id); await p.waitForTimeout(300); };
      await openR(r.id); await p.click('#sumputtrp'); await p.waitForSelector('#puttrp'); const st = () => p.evaluate(() => { const x = PUTTRP.current(); return x && { t: x.t, on: x.on, hi: x.hi, total: x.R.total }; });
      const t1 = (await st()).t; await p.waitForTimeout(500); const s2 = await st(); assert.ok(s2.on && s2.t > t1 + 0.2, 'plays by itself');
      const fit = await p.evaluate(() => ({ ctl: document.querySelector('.ppr-ctl').getBoundingClientRect().bottom, vh: innerHeight, st: document.querySelector('.ppr-stage').getBoundingClientRect().height, sw: document.querySelector('#puttrp').scrollWidth, vw: innerWidth })); assert.ok(fit.ctl <= fit.vh + 1 && fit.st > 300 && fit.sw <= fit.vw, JSON.stringify(fit));
      if (!dark) {
        await p.click('#pprtap'); const a = await st(); await p.waitForTimeout(300); assert.strictEqual((await st()).t, a.t); assert.ok(await p.isVisible('#pprpause')); ok('one tap opens it and it plays; tap the green to pause');
        await p.click('#pprnext'); assert.strictEqual(await p.textContent('#pprhole'), 'Hole 2'); assert.strictEqual(await p.textContent('#pprsub'), 'Par 5'); await p.click('.ppr-pips [data-i="6"]'); assert.strictEqual((await st()).hi, 6); assert.match(await p.textContent('#pprsub'), /Pin front center/); await p.click('#pprprev'); await p.waitForTimeout(60); assert.strictEqual((await st()).hi, 5); ok('next, previous and tap a hole');
        await p.click('#pprspd'); const q0 = await st(), w0 = Date.now(); await p.waitForTimeout(600); const q1 = await st(), rate = (q1.t - q0.t) / ((Date.now() - w0) / 1000); assert.ok(rate > 1.4, 'rate ' + rate); ok('2× speed');
        await p.evaluate(() => { PUTTRP.current().t = PUTTRP.current().R.total - 0.3; }); await p.waitForFunction(() => !document.querySelector('#pprend').hidden); assert.match(await p.textContent('#pprend'), /32 putts/); assert.strictEqual(await p.textContent('#pprplay'), 'Play again'); if (OUT) await p.screenshot({ path: OUT + '/ppr-end.png' }); await p.click('#pprplay'); assert.ok((await st()).t < 1); ok('ends on the totals; Play again');
      } else if (OUT) { await p.evaluate(() => { const x = PUTTRP.current(); x.seek(x.R.holes[0].putts[0].t0 + 0.8); }); await p.screenshot({ path: OUT + '/ppr-small.png' }); }
      await p.click('#pprx'); assert.strictEqual(await p.$('#puttrp'), null); assert.ok(await p.$('#sumputtrp')); assert.strictEqual(await p.evaluate(() => document.body.classList.contains('noscroll')), false);
      if (!dark) { await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForTimeout(400); await openR('so'); assert.ok(/Card only/.test(await p.textContent('body'))); assert.strictEqual(await p.$('#sumputtrp'), null); ok('closes back to Round stats; no button on a score-only round'); } else ok('small phone, Dark: fits');
      await p.context().close();
    }
    assert.deepStrictEqual(errs, []); console.log('PASS putt-replay-focused');
  } catch (e) { console.error(e, errs); process.exitCode = 1; } finally { await b.close(); srv.kill(); }
})();

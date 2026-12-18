// v363 (Scott: the watch was on hole 4, the phone still showed hole 1 – holes 2–4 filled in behind it): the phone's hole screen follows the watch
// forward. Run: NODE_PATH=$(npm root -g) node tests/follow-watch-focused.js
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const path = require('path'); const assert = require('assert');
const ROOT = path.join(__dirname, '..'), ok = (m) => console.log('  ✓ ' + m);
(async () => {
  const PORT = 8985, srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 1200));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), errs = [];
  try {
    const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage(); page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto('http://127.0.0.1:' + PORT + '/?x=' + Date.now());
    await page.evaluate(() => {
      const R = (d, l) => ({ dist: d, loc: l, dir: '', pen: false });
      const r = { v: 3, dv: 2, id: 'fw', date: new Date().toISOString(), course: 'Test', baseline: 'pga', holes: Array.from({ length: 18 }, () => ({ par: 4, rows: [R(400, 'tee')] })) };
      localStorage.clear(); localStorage.setItem('golfsg.steps.v1', 'off'); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1');
      localStorage.setItem('golfsg.rounds.v1', JSON.stringify([r])); localStorage.setItem('golfsg.current.v1', 'fw');
    });
    await page.reload(); await page.click('[data-act="resume"]'); await page.waitForTimeout(300);
    const hole = () => page.evaluate(() => window.__golf.view ? window.__golf.view().hole : null);
    const shown = async () => String((await page.evaluate(() => window.__golf.view().hole)) + 1);
    assert.strictEqual(await shown(), '1');
    // the watch plays holes 1–3 and starts 4: the phone follows
    const play = (upto, start) => page.evaluate(([u, s]) => {
      const A = window.STROKEWISE_APP, r = A.rounds().filter((x) => x.id === 'fw')[0], R = (d, l) => ({ dist: d, loc: l, dir: '', pen: false });
      for (let i = 0; i < u; i++) { r.holes[i].rows = [R(400, 'tee'), R(150, 'fairway'), R(10, 'green'), R(1, 'holed')]; r.holes[i].finished = true; }
      let last = u - 1; if (s) { r.holes[u].rows.push(R(160, 'fairway')); last = u; }
      A.commit(r, last);
    }, [upto, start]);
    await play(3, true); await page.waitForTimeout(200);
    assert.strictEqual(await shown(), '4'); ok('watch on hole 4 → the phone shows hole 4');
    await play(4, false); await page.waitForTimeout(200);
    assert.strictEqual(await shown(), '5'); ok('hole 4 holed out on the watch → the phone moves on to hole 5');
    // never back: an older event (hole 2) doesn't pull it back
    await page.evaluate(() => { const A = window.STROKEWISE_APP, r = A.rounds()[0]; A.commit(r, 1); }); await page.waitForTimeout(200);
    assert.strictEqual(await shown(), '5'); ok('never back');
    assert.deepStrictEqual(errs, []); ok('no page errors');
    console.log('PASS follow-watch-focused');
  } catch (e) { console.error(e); process.exitCode = 1; } finally { await b.close(); srv.kill(); }
})();

// v310 (Scott's bug): "What is this test? See the intro" walked through to the end, then Start the test – straight into the test,
// not the intro again. Without having just seen it, Start the test still runs the intro first (v174). Port 8798.
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const assert = require('assert'); const path = require('path');
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', '8798', '--bind', '127.0.0.1'], { cwd: path.join(__dirname, '..'), stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 1200));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const errs = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })).newPage(); p.on('pageerror', (e) => errs.push(String(e)));
    await p.goto('http://127.0.0.1:8798/'); await p.evaluate(() => { localStorage.clear(); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); }); await p.reload();
    const open = async () => { await p.waitForSelector('#home'); await p.click('#tbplus'); await p.click('[data-act="sgtopen"]'); await p.waitForSelector('#sgtstart'); };
    // 1. not seen: Start the test → the intro first
    await open(); await p.click('#sgtstart'); await p.waitForSelector('#sgtintro'); await p.click('#sgtintroback'); await p.waitForSelector('#sgtstart'); console.log('  ✓ Start the test without the intro just seen → the intro first');
    // 2. What is this test? → to the end (Done) → Start the test → the first station, no intro
    await p.click('#sgtintroopen'); await p.waitForSelector('#sgtintro');
    for (let k = 0; k < 8 && await p.$('#sgtintro'); k++) { await p.click('#sgtintronext'); await p.waitForTimeout(500); }
    await p.waitForSelector('#sgtstart'); await p.click('#sgtstart'); await p.waitForTimeout(400);
    assert.strictEqual(await p.$('#sgtintro'), null, 'no second intro'); assert.ok(await p.$('#sgtft, .sgtrun, [data-act="sgtnext"]'), 'in the test');
    console.log('  ✓ What is this test? to the end → Start the test goes straight to the first station');
    assert.deepStrictEqual(errs, []); console.log('SGT INTRO OK');
  } finally { await b.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

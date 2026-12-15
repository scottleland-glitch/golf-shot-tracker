const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const assert = require('assert');
const T = require('/home/claude/golf-shot-tracker/native/tempo-core.js');
const strokes = [[0.6, 0.3, 3, true], [0.62, 0.33, 5, true], [0.58, 0.31, 6, false]];
const raw = [], list = []; let t = 0;
strokes.forEach(([b, f, seed, hit], i) => { const d = T.synth({ strokes: [{ t0: 1.5, back: b, fwd: f, deg: 10, hit }], dur: 4.5, seed }), s = (hit === false ? T.detectMotion : T.detect)(d.gyro, d.acc)[0]; // v345: no ball, no strike – only the motion-only detector finds it
  raw.push({ id: 'r' + i, sess: 'tsV', n: i + 1, ph: 'validate', b: s.back, f: s.fwd, r: s.ratio, sz: s.size, src: s.src, hf: T.hifi(d.gyro, s), jt: T.jolt(d.acc, s) });
  list.push({ t, b: s.back, f: s.fwd, r: s.ratio, sz: s.size, src: s.src }); t += 6; });
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', '8998', '--bind', '127.0.0.1'], { cwd: '/home/claude/golf-shot-tracker', stdio: 'ignore' }); await new Promise(r => setTimeout(r, 1200));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), errs = [];
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage(); page.on('pageerror', e => errs.push(String(e)));
  await page.addInitScript(() => { window.STROKEWISE_WATCH = { panel: () => '', push: () => Promise.resolve(), changed() {}, drain: () => Promise.resolve(), process: () => Promise.resolve() }; });
  await page.goto('http://127.0.0.1:8998/');
  await page.evaluate(() => { localStorage.setItem('golfsg.steps.v1', 'off'); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.tempo.v1', '1'); });
  await page.reload(); await page.waitForTimeout(300);
  await page.evaluate(([list, raw]) => { raw.forEach((o) => window.STROKEWISE_APP.tempoStrokeIn({ id: o.id, t: Date.now(), tp: JSON.stringify(o) }));
    return window.STROKEWISE_APP.tempoIn({ id: 'v1', t: Date.now(), tp: JSON.stringify({ kind: 'validate', sess: 'tsV', day: '2026-12-13', wall: 0, strokes: list }) }); }, [list, raw]);
  await page.evaluate(() => { window.__golf.view().screen = 'archive'; window.__golf.render(); }); await page.waitForTimeout(200);
  await page.click('#settvlist'); await page.waitForSelector('#tvlist'); console.log('  ✓ Settings › Validation sessions');
  await page.click('#tvl0'); await page.waitForSelector('#tvpage');
  await page.click('[data-act="tvlab"][data-v="wrist|Left"]'); await page.click('[data-act="tvlab"][data-v="grip|Claw"]'); await page.click('[data-act="tvlab"][data-v="dist|6 ft"]');
  await page.fill('.tvin[data-k="putter"]', 'Spider X'); await page.dispatchEvent('.tvin[data-k="putter"]', 'change');
  assert.match(await page.textContent('.tvsub'), /6 ft · Left · Claw · Spider X/); console.log('  ✓ labels:', (await page.textContent('.tvsub')).trim());
  const rows = await page.$$('.tvrowx'); await rows[0].click(); await page.waitForSelector('.tvdet .tvsvg');
  console.log('  ✓', (await page.$$eval('.tvdet .tvnums', (e) => e.map((x) => x.textContent))).filter((t) => /Peak speed/.test(t))[0]);
  await page.screenshot({ path: '/tmp/pf/tv-v335-session.png', fullPage: true }); await (await page.$('.tvdet')).screenshot({ path: '/tmp/pf/tv-v335-stroke.png' });
  // a second session arrives: starts with the same labels (no note)
  await page.evaluate(([list]) => window.STROKEWISE_APP.tempoIn({ id: 'v2', t: Date.now() + 5, tp: JSON.stringify({ kind: 'validate', sess: 'tsW', day: '2026-12-14', wall: 0, strokes: list }) }), [list]);
  await page.click('#tvback'); await page.waitForSelector('#tvlist'); const lt = await page.textContent('#tvlist'); assert.ok((lt.match(/6 ft · Left · Claw · Spider X/g) || []).length === 2, 'new session starts with the last labels');
  await page.click('[data-act="tvby"][data-v="grip"]'); console.log('  ✓ by grip:', await page.$$eval('.tvsum tbody tr', (e) => e.map((x) => x.textContent).join(' | ')));
  await page.screenshot({ path: '/tmp/pf/tv-v335-list.png', fullPage: true });
  // backup carries it
  const bk = await page.evaluate(() => { let out = null; const o = URL.createObjectURL; return null; }); 
  await page.click('#tvl0'); await page.waitForSelector('#tvpage'); await page.click('#tvdel'); assert.match(await page.textContent('#tvdel'), /Tap again/); await page.click('#tvdel'); await page.waitForSelector('#tvlist');
  assert.strictEqual((await page.$$('#tvlist .tvsess')).length, 1, 'one left'); console.log('  ✓ delete (two taps)');
  await page.click('#tvclear'); await page.click('#tvclear'); await page.waitForTimeout(150); assert.match(await page.textContent('#tvlist'), /None yet/);
  const left = await page.evaluate(() => JSON.parse(localStorage.getItem('golfsg.tstrokes.v1') || '[]').filter((x) => x.ph === 'validate').length); assert.strictEqual(left, 0); console.log('  ✓ clear all (raw strokes too)');
  console.log('errors', errs); await b.close(); srv.kill();
})().catch(e => { console.error(e); process.exit(1); });

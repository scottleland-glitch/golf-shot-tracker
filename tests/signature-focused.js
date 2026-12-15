// v339 (Scott): Validation stress test – strokes and thrown-out movements, the putt signature checks, "what was it?", the filter test table.
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const assert = require('assert');
const T = require('../native/tempo-core.js');
function one(o, seed) { const d = T.synth({ strokes: [Object.assign({ t0: 1.5, deg: 10 }, o)], dur: 4.5, seed }), s = (o.hit === false ? T.detectMotion : T.detect)(d.gyro, d.acc)[0]; return { s, d }; } // v345: no ball, no strike – motion-only
const kinds = [[{ back: 0.6, fwd: 0.3 }, 3], [{ back: 0.62, fwd: 0.3, hit: false }, 4], [{ back: 0.55, fwd: 0.5 }, 5]], raw = [], list = []; let at = 4;
kinds.forEach(([o, seed], i) => { const { s, d } = one(o, seed); raw.push({ id: 'r' + i, sess: 'tsS', n: i + 1, ph: 'validate', at, b: s.back, f: s.fwd, r: s.ratio, sz: s.size, src: s.src, hf: T.hifi(d.gyro, s), jt: T.jolt(d.acc, s), pl: T.plane(d.gyro, s) }); list.push({ t: at - 4, b: s.back, f: s.fwd, r: s.ratio, sz: s.size, src: s.src }); at += 8; });
const dq = T.synth({ strokes: [], dur: 4, seed: 7 }); dq.acc.forEach((a) => { if (Math.abs(a.t - 2) < 0.0015) a.x += 0.3; }); const ps = { start: 1.6, top: 1.8, hit: 2, finish: 2.3 };
raw.push({ id: 'j1', sess: 'tsS', ph: 'validate', kind: 'reject', rn: 1, why: 'jolt with no stroke', at: 30, dur: 0.7, hf: T.hifi(dq.gyro, ps), jt: T.jolt(dq.acc, ps), pl: T.plane(dq.gyro, ps) });
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', '8994', '--bind', '127.0.0.1'], { cwd: require('path').join(__dirname, '..'), stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 1200));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), errs = [];
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage(); page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript(() => { window.STROKEWISE_WATCH = { panel: () => '', push: () => Promise.resolve(), changed() {}, drain: () => Promise.resolve(), process: () => Promise.resolve() }; });
  await page.goto('http://127.0.0.1:8994/');
  await page.evaluate(() => { localStorage.setItem('golfsg.steps.v1', 'off'); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.tempo.v1', '1'); });
  await page.reload(); await page.waitForTimeout(300);
  await page.evaluate(([list, raw]) => { raw.forEach((o) => window.STROKEWISE_APP.tempoStrokeIn({ id: o.id, t: Date.now(), tp: JSON.stringify(o) }));
    window.STROKEWISE_APP.tempoIn({ id: 'v1', t: Date.now(), tp: JSON.stringify({ kind: 'validate', sess: 'tsS', day: '2026-12-14', wall: 0, strokes: list }) }); }, [list, raw]);
  await page.evaluate(() => { window.__golf.view().screen = 'archive'; window.__golf.render(); }); await page.waitForTimeout(150);
  await page.click('#settvlist'); await page.click('#tvl0'); await page.waitForSelector('#tvpage');
  const verd = await page.$$eval('.tvfv', (e) => e.map((x) => x.textContent.trim())); console.log('  ✓ filter column:', verd.join(' | ')); assert.deepStrictEqual(verd, ['Putt', 'Practice', 'Putt', '✗']);
  assert.match(await page.textContent('#tvpage'), /Thrown out by the watch \(1\)/); assert.match(await page.textContent('#tvpage'), /jolt with no stroke/);
  for (const [k, t] of [['s0', 'Putt'], ['s1', 'Practice stroke'], ['s2', 'Bad-tempo putt'], ['r1', 'Bump or tap']]) { await page.click('[data-act="tvst"][data-v="' + k + '"]'); await page.click('[data-act="tvtruth"][data-v="' + k + '|' + t + '"]'); }
  await page.click('[data-act="tvst"][data-v="s1"]'); await (await page.$('.tvdet')).screenshot({ path: '/tmp/pf/sig-practice.png' });
  await page.click('[data-act="tvst"][data-v="r1"]'); await (await page.$('.tvdet')).screenshot({ path: '/tmp/pf/sig-tap.png' });
  await page.click('[data-act="tvst"][data-v="s0"]'); await (await page.$('.tvdet')).screenshot({ path: '/tmp/pf/sig-putt.png' });
  await page.click('#tvback'); await page.waitForSelector('#tvlist'); const ft = await page.textContent('#tvlist'); assert.match(ft, /4 of 4 called right/); console.log('  ✓ filter test: 4 of 4 called right');
  await (await page.$('.tvft')).screenshot({ path: '/tmp/pf/sig-table.png' });
  console.log('errors', errs); assert.strictEqual(errs.length, 0); await b.close(); srv.kill();
})().catch((e) => { console.error(e); process.exit(1); });

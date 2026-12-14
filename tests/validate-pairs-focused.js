// v338 (Scott): Compare with video one putt at a time – pick the watch stroke, mark it, saved; video speed measured from the gaps (slowed iPhone copy).
require('child_process').execSync('ffmpeg -loglevel error -y -f lavfi -i testsrc=size=160x120:rate=30 -t 120 -pix_fmt yuv420p -c:v libx264 -preset veryfast /tmp/slow30.mp4'); // the iPhone's slowed copy of a 240 fps clip plays at 30 fps
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const assert = require('assert');
const T = require('/home/claude/golf-shot-tracker/native/tempo-core.js');
const strokes = [[0.6, 0.3, 3, true], [0.62, 0.33, 5, true], [0.58, 0.31, 6, false]];
const raw = [], list = []; let t = 0;
strokes.forEach(([b, f, seed, hit], i) => { const d = T.synth({ strokes: [{ t0: 1.5, back: b, fwd: f, deg: 10, hit }], dur: 4.5, seed }), s = T.detect(d.gyro, d.acc)[0];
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
  await page.click('#settvlist'); await page.waitForSelector('#tvlist'); await page.click('#tvl0'); await page.waitForSelector('#tvpage');
  await page.setInputFiles('#tvfile', '/tmp/slow30.mp4'); await page.waitForSelector('#tvv'); await page.waitForFunction(() => document.getElementById('tvv').readyState >= 1);
  await page.click('[data-act="tvfps"][data-v="30"]');
  // the video is the iPhone's slowed copy: 8x. Watch strokes at t = 0, 6, 12 s → video at 2 + 8t; each putt back 0.6 s, fwd 0.3 s (×8)
  const W = await page.evaluate(() => JSON.parse(localStorage.getItem('golfsg.tempolog.v1')).filter((x) => x.kind === 'validate')[0].strokes);
  async function markAt(t) { await page.evaluate((t) => { const v = document.getElementById('tvv'); v.currentTime = t; }, t); await page.waitForTimeout(250); await page.click('#tvmarkbtn'); await page.waitForTimeout(120); }
  for (const i of [0, 2]) { await page.click('[data-act="tvpick"][data-v="' + i + '"]'); await page.waitForTimeout(700); const s0 = 2 + W[i].t * 8; await markAt(s0); await markAt(s0 + W[i].b * 8); await markAt(s0 + (W[i].b + W[i].f) * 8); }
  const note = await page.$$eval('.tvvid .tvnote', (e) => e.map((x) => x.textContent).join(' | ')); console.log('  ✓', note.split(' | ')[0]);
  const res = await page.textContent('.tvres'); console.log('  ✓', res); assert.match(res, /Pass: 2 of 2/);
  assert.ok(/8\.0\d?×|7\.9\d×/.test(note), 'speed measured ~8×');
  await page.screenshot({ path: '/tmp/pf/tv-v338.png', fullPage: true });
  await page.click('#tvback'); await page.click('#tvl0'); await page.waitForSelector('#tvpage'); assert.match(await page.textContent('#tvpage'), /2 of 3 strokes paired/); console.log('  ✓ pairs kept after leaving the page');
  console.log('errors', errs); await b.close(); srv.kill();
})().catch(e => { console.error(e); process.exit(1); });

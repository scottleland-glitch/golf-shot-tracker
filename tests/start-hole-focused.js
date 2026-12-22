// v372 (Scott): a round that starts on 10, or on 14 in a shotgun – the phone, Resume, undo and the watch follow the order of play.
// Run: node tests/start-hole-focused.js [outDir]
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const assert = require('assert'); const path = require('path'); const fs = require('fs');
const ROOT = path.join(__dirname, '..'), PORT = 8898, OUT = process.argv[2] || '';
(async () => {
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 1200));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), errs = [], ok = (m) => console.log('  ✓ ' + m);
  try {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    const p = await c.newPage(); p.on('pageerror', (e) => errs.push(String(e))); p.on('dialog', (d) => d.accept());
    const home = async (track) => { await p.goto('http://127.0.0.1:' + PORT + '/'); await p.evaluate((t) => { localStorage.clear(); localStorage.setItem('golfsg.player.v1', 'Sam'); localStorage.setItem('golfsg.nameasked.v1', '1'); }, track); await p.reload(); await p.waitForSelector('#home'); await p.addScriptTag({ url: '/native/watch-core.js' }); };
    const V = () => p.evaluate(() => { const v = window.__golf.view(); return { hole: v.hole + 1, screen: v.screen }; }), R = () => p.evaluate(() => window.__golf.rounds()[0]);
    const click = (s) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) throw new Error('no ' + s); e.click(); }, s);
    const watch = () => p.evaluate(() => { const st = window.StrokewiseWatchCore.buildState(window.__golf.rounds()[0], [], {}); return st.hole + 1; });
    const start = async (n) => { await click('#tbplus, #navbtn'); await p.evaluate(() => { window.__golf.view().hmenu = 'menu'; window.__golf.render(); }); await click('[data-act="newform"]'); await p.fill('#course', 'Shotgun GC');
      if (n) { await click('#startask'); await click('#startgrid [data-v="' + (n - 1) + '"]'); assert.strictEqual(await p.inputValue('#course'), 'Shotgun GC', 'the typed course stays'); if (OUT) await p.screenshot({ path: OUT + '/start-pick.png' }); } await click('[data-act="new"]'); await p.waitForTimeout(80); };
    // hole out in 4 on the hole shown, through the app's own Finish hole
    const play = async (stay) => { await p.evaluate(() => { const g = window.__golf, h = g.rounds()[0].holes[g.view().hole]; h.par = 4; h.rows = [{ loc: 'tee', dist: 400, dir: '', pen: false }, { loc: 'fairway', dist: 150, dir: '', pen: false }, { loc: 'green', dist: 20, dir: '', pen: false }, { loc: 'green', dist: 2, dir: '', pen: false, holeOut: true }]; g.view().st = null; g.render(); });
      const s = await p.evaluate(() => { const v = window.__golf.view(), h = window.__golf.rounds()[0].holes[v.hole]; const o = v.stOk = v.stOk || {}, k = window.__golf.rounds()[0].id; return !!document.querySelector('#stdone'); });
      if (s) await click(stay ? '#stdoneonly' : '#stdone'); else { await p.evaluate(() => { const g = window.__golf; localStorage.setItem('golfsg.steps.v1', 'off'); g.render(); }); await click('[data-act="finish"]'); if (!stay) await click('[data-act="next"]:not([aria-label])').catch(() => {}); } };
    // shotgun on 14, all 18
    await home(); await start(14); assert.strictEqual((await V()).hole, 14); assert.strictEqual(await watch(), 14); ok('shotgun: starts on 14, on the watch too');
    const seen = []; for (let i = 0; i < 18; i++) { seen.push((await V()).hole);
      if (i === 6) { assert.strictEqual(await watch(), 2); await p.reload(); await p.waitForSelector('#resumepill'); await click('#resumepill'); await p.waitForTimeout(80); assert.strictEqual((await V()).hole, 2, 'Resume'); await p.addScriptTag({ url: '/native/watch-core.js' }); }
      await play(i === 17); await p.waitForTimeout(20); }
    assert.deepStrictEqual(seen, [14, 15, 16, 17, 18, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]); ok('plays ' + seen.join(' ')); ok('closing the app and Resume carries on at 2');
    if (OUT) await p.screenshot({ path: OUT + '/start-last.png' });
    await click('[data-act="summary"][data-end="1"]'); await p.waitForTimeout(100); assert.strictEqual((await V()).screen, 'summary'); assert.strictEqual((await R()).holes.filter((h) => h.finished).length, 18); ok('Finish round is on 13, the last hole played');
    // off 10, nobody said so: ‹ › to 10, finish it → 11, and the watch follows
    await home(); await start(); assert.strictEqual((await V()).hole, 1); for (let i = 0; i < 9; i++) await click('[data-act="next"]'); assert.strictEqual((await V()).hole, 10);
    await play(); assert.strictEqual((await V()).hole, 11); assert.strictEqual(await watch(), 11); ok('forgot to pick it: the first hole finished is 10 → next is 11, not 1');
    for (let i = 11; i <= 17; i++) await play(); assert.strictEqual((await V()).hole, 18); await play(true); assert.ok(await p.$('#finish9')); assert.match(await p.textContent('#app'), /Hole 1 ›/); if (OUT) await p.screenshot({ path: OUT + '/start-18.png' });
    await click('#finish9'); await p.waitForTimeout(100); let r = await R(); assert.strictEqual(r.holes.length, 9); assert.ok(r.back && r.nine); assert.strictEqual(r.holes.every((h) => h.finished), true);
    const nums = await p.evaluate(() => { const d = document.createElement('div'); d.innerHTML = window.__golf.scorecardHTML(); return d.textContent; }); assert.match(nums, /10\s*11\s*12/); ok('back 9 only: End round after 9 on 18, saved as holes 10–18');
    // ☰ › I started on hole n, and undo back over 18 → 1
    await home(); await start(); for (let i = 0; i < 4; i++) await click('[data-act="next"]'); await click('#holemore, [data-act="holemenu"]'); await click('#starthere'); assert.strictEqual((await R()).start, 4); assert.strictEqual(await watch(), 5); ok('hole ☰ › I started on hole 5');
    // hole 1 is unchanged
    await home(); await start(); await play(); assert.strictEqual((await V()).hole, 2); assert.strictEqual((await R()).start, undefined); ok('a normal start on 1 is unchanged');
    // undo rule across 18 → 1 (watch event)
    const u = await p.evaluate(() => { const S = window.SG, h = (f) => ({ par: 4, finished: f, rows: f ? [{ loc: 'tee', dist: 400, dir: '' }, { loc: 'green', dist: 9, dir: '', holeOut: true }] : [{ loc: 'tee', dist: '', dir: '' }] }); const r = { id: 'q', start: 13, holes: Array.from({ length: 18 }, (x, i) => h(i >= 13)) };
      const a = window.StrokewiseWatchCore.applyEvent(r, { id: 'e', type: 'undo', hole: 0, roundId: 'q' }); return [a.ok, r.holes[17].finished]; }); assert.deepStrictEqual(u, [true, false]); ok('undo on hole 1 reopens 18');
    assert.deepStrictEqual(errs, []); console.log('START HOLE OK');
  } finally { await b.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

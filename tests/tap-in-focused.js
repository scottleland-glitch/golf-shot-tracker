// v377 (Scott): Tap-in for putts – on "Where did it finish?" (missed, 1 ft left → direction → the hole is done), on a putt's distance pad, and from the watch.
// Run: NODE_PATH=<dir with playwright-core> node tests/tap-in-focused.js [outdir]
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const path = require('path'), assert = require('assert');
const SG = require('../sg.js'); global.SG = SG; const W = require('../native/watch-core.js'), PUTT = require('../putting.js');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2], PORT = 8991, ok = (m) => console.log('  ✓ ' + m);
const hole = (rows) => ({ par: 3, yards: 140, finished: false, pin: 'center', rows: [{ dist: 140, loc: 'tee', dir: '', pen: false, club: '9i' }].concat(rows) }), G = (dist, x) => Object.assign({ dist, loc: 'green', dir: 'short', pen: false }, x || {});
const R = { v: 3, dv: 2, id: 'tap1', date: new Date().toISOString(), course: 'T', player: 'Scott', baseline: 'pga', holes: Array.from({ length: 18 }, (_, i) => hole(i === 1 ? [{ dist: 12, loc: 'rough', dir: 'short', pen: false, club: 'SW' }] : [G(20, { rd: 'up-r' })])) };
(async () => {
  { const w = JSON.parse(JSON.stringify(R)), e = (x) => W.applyEvent(w, Object.assign({ id: Math.random() + '', roundId: 'tap1', type: 'shot', hole: 0 }, x));
    assert.ok(e({ k: 1, fin: 'green', dir: 'longright', dist: 1 }).ok && e({ k: 2, fin: 'in' }).ok); const a = SG.analyzeHole(w.holes[0], 'pga'); assert.ok(w.holes[0].finished); assert.strictEqual(a.strokes, 3); assert.strictEqual(a.putts, 2); ok('watch: the two shots it sends finish the hole, 2 putts'); }
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 1200)); const errs = [];
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  try {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' })).newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (x) => errs.push(String(x))); p.on('dialog', (d) => { errs.push('dialog ' + d.message()); d.dismiss(); });
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.evaluate((r) => { localStorage.clear(); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.rounds.v1', JSON.stringify([r])); localStorage.setItem('golfsg.current.v1', r.id); }, R); await p.reload(); await p.click('#resumepill'); await p.waitForSelector('#stepcard');
    const tap = async (s) => { await p.click('#stepcard ' + s); await p.waitForTimeout(120); }, hl = (i) => p.evaluate((n) => JSON.parse(localStorage.getItem('golfsg.rounds.v1'))[0].holes[n], i), rows = async (i) => (await hl(i)).rows.map((r) => [r.loc, r.dist, r.dir, !!r.holeOut]);
    const next = async (n) => { await p.click('.stnext:not(#sttap)'); await p.waitForTimeout(300); const cur = () => p.$eval('#sthole h2, .stholecard h2', (e) => e.textContent.replace(/\D/g, '')).catch(() => ''); if (await cur() !== String(n)) { await p.click('#shnext'); await p.waitForTimeout(250); } assert.strictEqual(await cur(), String(n)); };
    // 1. missed, tap-in left
    assert.ok(await p.$('#sttap')); if (OUT) await p.screenshot({ path: OUT + '/tap-1-finish.png' });
    const H = await p.evaluate(() => { const c = document.querySelector('#stepcard').getBoundingClientRect(), a = document.querySelector('[data-act="stfin"][data-v="in"]').getBoundingClientRect(), t = document.querySelector('#sttap').getBoundingClientRect(); return { bottom: c.bottom, vh: innerHeight, same: Math.abs(a.top - t.top) < 2 }; });
    assert.ok(H.same && H.bottom <= H.vh - 70, JSON.stringify(H)); ok('Tap-in sits beside In the hole; the step still fits');
    await tap('#sttap'); assert.match(await p.textContent('#stepcard .stq'), /from the hole/); if (OUT) await p.screenshot({ path: OUT + '/tap-2-direction.png' });
    await tap('[data-act="stdir"][data-v="longright"]'); await p.waitForTimeout(200); if (OUT) await p.screenshot({ path: OUT + '/tap-3-done.png' });
    assert.deepStrictEqual((await rows(0)).slice(1), [['green', 20, 'short', false], ['green', 1, 'longright', true]]); ok('Tap-in → Long right: the 1 ft putt is added and holed, nothing else asked');
    await next(2); assert.ok((await hl(0)).finished); const a = SG.analyzeHole(await hl(0), 'pga'); assert.strictEqual(a.strokes, 3); assert.strictEqual(a.putts, 2);
    const q = PUTT.collect([{ id: 'x', holes: [await hl(0)] }], SG, 'pga').putts[0]; assert.strictEqual(PUTT.pace(q).signed, 1); ok('par 3 in 3, 2 putts; the miss counts 1 ft long on the speed chart');
    // 2. a chip to tap-in range: the key on the distance pad (not on an off-green distance)
    assert.strictEqual(await p.$('#sttap'), null, 'no Tap-in off the green'); await tap('[data-act="stfin"][data-v="green"]'); if (await p.$('[data-act="stdir"]')) await tap('[data-act="stdir"][data-v="left"]'); if (await p.$('#stok')) await tap('#stok');
    assert.match(await p.textContent('#stepcard .stq'), /How far/); if (OUT) await p.screenshot({ path: OUT + '/tap-4-pad.png' }); await tap('.stktap'); await p.waitForTimeout(200);
    if (OUT) await p.screenshot({ path: OUT + '/tap-5.png' }); assert.deepStrictEqual((await rows(1)).slice(1), [['rough', 12, 'short', false], ['green', 1, 'left', true]]); ok('chip → Green → Left → Tap-in key: holed from 1 ft');
    // 3. direction skipped
    await next(3); await tap('#sttap'); await tap('[data-act="stskip"][data-s="dir"]'); assert.deepStrictEqual((await rows(2)).slice(2), [['green', 1, '', true]]); ok('Skip the direction: still done');
    // 4. Tap-in, then Back and another finish: no stray tap-in
    await next(4); await tap('#sttap'); await tap('.stback'); assert.ok(await p.$('#sttap'), 'still offered'); await tap('[data-act="stfin"][data-v="green"]'); assert.deepStrictEqual((await rows(3)).slice(2), [['green', '', '', false]]); await tap('[data-act="stdir"][data-v="left"]'); await tap('#stok'); assert.match(await p.textContent('#stepcard .stq'), /How far/); ok('Back → Green: asks the distance as usual');
    await tap('[data-act="stkey"][data-v="3"]'); await tap('#stnext'); await tap('[data-act="stfin"][data-v="in"]'); assert.deepStrictEqual((await rows(3)).slice(2), [['green', 3, 'left', true]]);
    await next(5); await tap('#sttap'); await tap('.stback'); await tap('[data-act="stfin"][data-v="in"]'); assert.deepStrictEqual((await rows(4)).slice(1), [['green', 20, 'short', true]]); ok('Back → In the hole: one putt, no question');
    // 5. undo: the tap-in comes back off
    await next(6); await tap('#sttap'); await tap('[data-act="stdir"][data-v="short"]'); await p.click('[data-act="stundoask"]'); await p.waitForTimeout(100); await p.click('#stundo'); await p.waitForTimeout(200);
    assert.ok(!(await hl(5)).rows.some((x) => x.holeOut)); ok('Undo last shot takes the tap-in off: ' + JSON.stringify((await rows(5)).slice(1)));
    assert.deepStrictEqual(errs, []); ok('no page errors'); console.log('PASS tap-in-focused');
  } catch (e) { console.error(e); process.exitCode = 1; } finally { await b.close(); srv.kill(); }
})();

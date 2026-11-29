// v280 (Scott): drills on the Practice page – each short-game item gets an assigned drill, Swap stays in its group, the drill sheet
// logs a score and levels up, the library for free practice, and a coach sees the drill read-only.
// Run: node tests/drills-focused.js [screenshot dir]
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const assert = require('assert'); const fs = require('fs');
const ARC = require('./fixtures/arcade-78.js'), D = require('../drills.js');
const ROOT = __dirname + '/../', PORT = 8991, OUT = process.argv[2] || '', ok = m => console.log('  ✓ ' + m);
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' }); await new Promise(r => setTimeout(r, 1200));
  const now = Date.now(), day = 864e5, rounds = [0, 6, 13, 20].map((d, i) => Object.assign(ARC.round(), { id: 'r' + i, player: 'Scott', date: new Date(now - (d + 1) * day).toISOString(), play: 'tournament' }));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const errs = [];
  try {
    const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' })).newPage(); page.setDefaultTimeout(15000);
    page.on('pageerror', e => errs.push(String(e))); const shot = async n => { if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await page.screenshot({ path: OUT + '/' + n + '.png' }); } };
    await page.goto('http://127.0.0.1:' + PORT + '/?x=' + now);
    await page.evaluate(R => { localStorage.clear(); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.trackasked.v1', '1');
      localStorage.setItem('golfsg.rounds.v1', JSON.stringify(R)); localStorage.setItem('golfsg.typical.v1', JSON.stringify({ scott: { weekMin: 180, roundsMonth: 4, set: '2026-11-01' } })); }, rounds);
    await page.reload(); await page.waitForSelector('#home'); await page.click('#tbpractice'); await page.waitForSelector('#plancard');
    // 1. every short-game item has a drill from the right group; full swing has none
    const rows = await page.$$eval('#planlist .planitem', L => L.map(x => ({ k: x.dataset.k, d: (x.querySelector('.pldrill') || {}).dataset ? x.querySelector('.pldrill').dataset.drill : null })));
    assert.ok(rows.length >= 3, JSON.stringify(rows));
    rows.forEach(r => { const sg = ['short', 'lag', 'chip', 'bunker'].indexOf(r.k) >= 0; assert.strictEqual(!!r.d, sg, r.k + ' drill: ' + r.d); if (r.d) assert.strictEqual(D.cat(D.drill(r.d).cat).spoke, r.k, r.d + ' belongs to ' + r.k); });
    const it = rows.find(r => r.d); assert.ok(it, 'at least one item with a drill'); ok('drills on ' + rows.filter(r => r.d).map(r => r.k + ':' + r.d).join(', ') + ' – none on full swing');
    const sel = '#planlist .planitem[data-k="' + it.k + '"]';
    await page.$eval(sel, e => e.scrollIntoView({ block: 'center' })); await shot('1-plan');
    // 2. Swap: another drill, same group, labelled; it holds after a reload (for the day)
    const grp = D.drill(it.d).cat, first = it.d;
    if (await page.$(sel + ' .pldrswap')) {
      await page.click(sel + ' .pldrswap'); const d2 = await page.$eval(sel + ' .pldrill', e => e.dataset.drill);
      assert.notStrictEqual(d2, first); assert.strictEqual(D.drill(d2).cat, grp); assert.match(await page.textContent(sel + ' .pldrlbl'), /Swapped drill/);
      await page.reload(); await page.waitForSelector('#home'); await page.click('#tbpractice'); await page.waitForSelector('#plancard'); assert.strictEqual(await page.$eval(sel + ' .pldrill', e => e.dataset.drill), d2, 'kept for the day');
      const n = await page.evaluate(() => JSON.parse(localStorage.getItem('golfsg.drswap.v1')).scott.n); assert.strictEqual(n[first], 1, 'the skipped drill is counted');
      ok('Swap → ' + d2 + ' (same group: ' + grp + '), kept after a reload, the skip counted'); it.d = d2;
    }
    // 3. the drill sheet: setup for the level, the goal, score → log; the second goal in a row levels up
    await page.click(sel + ' .pldrhow'); await page.waitForSelector('#drsheet'); await shot('2-sheet');
    assert.ok(await page.$('#drsheet #drfig svg.drart'), 'v281: the picture'); { const t = await page.evaluate(() => [document.querySelector('#drfig').getBoundingClientRect().bottom, document.querySelector('#drsheet .drsteps').getBoundingClientRect().top]); assert.ok(t[0] <= t[1], 'the words are under the picture'); }
    const d = D.drill(it.d); assert.strictEqual((await page.textContent('#drh')).trim(), d.name);
    assert.ok((await page.textContent('#drsheet .drsteps')).indexOf(d.lv[0][0]) >= 0, 'Easy setup shown'); assert.match(await page.textContent('#drgoal'), new RegExp('^' + d.lv[0][1] + ' of ' + d.of));
    assert.ok(await page.$eval('#drlog', e => e.disabled), 'no score yet → no log');
    await page.click('[data-act="drscore"][data-v="1"]'); assert.strictEqual(await page.$eval('#drscore', e => e.firstChild.textContent), String(d.lv[0][1]), 'first + jumps to the goal');
    await page.click('#drlog'); await page.waitForTimeout(150); assert.strictEqual(await page.$('#drsheet'), null); assert.match(await page.textContent('#toast'), /Goal hit/);
    let L = await page.evaluate(() => JSON.parse(localStorage.getItem('golfsg.practice.v1'))); const e1 = L[L.length - 1];
    assert.deepStrictEqual([e1.drill, e1.lv, e1.score, e1.spoke, e1.min], [d.id, 1, d.lv[0][1], it.k, d.min]); ok('logged ' + d.name + ' ' + e1.score + '/' + d.of + ' on Easy');
    // open the same drill from the library (it may have stepped aside on the plan for variety) and hit the goal again → Medium
    await page.click('#pldrlib'); await page.waitForSelector('#drlib'); assert.strictEqual(await page.$$eval('#drlib .drrow', x => x.length), 32); await shot('3-library');
    await page.click('#drlib .drrow[data-v="' + d.id + '|"]'); await page.waitForSelector('#drsheet'); assert.match(await page.textContent('#drhist'), /✓/);
    await page.click('[data-act="drscore"][data-v="1"]'); await page.click('[data-act="drscore"][data-v="1"]'); await page.click('#drlog'); await page.waitForTimeout(150);
    assert.match(await page.textContent('#toast'), /Level up! .* Medium/); ok('second goal in a row → Level up to Medium');
    L = await page.evaluate(() => JSON.parse(localStorage.getItem('golfsg.practice.v1'))); assert.strictEqual(L.length, 2);
    await page.click('#pldrlib'); await page.click('#drlib .drrow[data-v="' + d.id + '|"]'); await page.waitForSelector('#drsheet');
    assert.match(await page.textContent('#drsheet .drlv .on'), /Medium ★/); assert.ok((await page.textContent('#drsheet .drsteps')).indexOf(d.lv[1][0]) >= 0, 'Medium setup');
    await page.click('[data-act="drlv"][data-v="3"]'); assert.ok((await page.textContent('#drsheet .drsteps')).indexOf(d.lv[2][0]) >= 0, 'pick Hard by hand'); await shot('4-medium');
    await page.click('#drsheet .cslink2'); assert.strictEqual(await page.$('#drsheet'), null); ok('the sheet opens on Medium ★, any level can be picked by hand, Cancel closes');
    // 4. the session shows the drill and logs which one
    await page.click('#prsess'); await page.click('[data-act="sesst"][data-v="45"]'); await page.waitForSelector('.sesslist');
    const sd = await page.$$eval('.sesslist .planitem', L2 => L2.map(x => [x.dataset.k, !!x.querySelector('.sessdr')])); sd.forEach(x => assert.strictEqual(x[1], ['short', 'lag', 'chip', 'bunker'].indexOf(x[0]) >= 0, x[0]));
    await shot('5-session'); await page.click('#sesslog'); await page.waitForTimeout(150);
    L = await page.evaluate(() => JSON.parse(localStorage.getItem('golfsg.practice.v1'))); const sl = L.slice(2);
    sl.forEach(x => { if (['short', 'lag', 'chip', 'bunker'].indexOf(x.spoke) >= 0) assert.ok(x.drill && x.lv && !('score' in x), JSON.stringify(x)); }); ok('a session lists each drill and logs it (no score)');
    assert.deepStrictEqual(errs, []); console.log('PASS drills-focused');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });

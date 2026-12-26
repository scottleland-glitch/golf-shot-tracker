// v383 (Scott): Approach misses – the same picture in Light and Dark, readable counts, balls apart and inside their slice, list and headline.
// Run: NODE_PATH=<dir with playwright-core> node tests/approach-miss-focused.js [outdir]
const { chromium } = require('playwright-core'), assert = require('assert'), fs = require('fs'), { spawn } = require('child_process');
const PORT = 8893, OUT = process.argv[2], ok = m => console.log('✓ ' + m);
const DIRS = ['short', 'right', 'short', 'right', 'left', 'long'], LOCS = ['fairway', 'fairway', 'fairway', 'rough', 'rough', 'rough'], DIST = [9, 14, 9, 30, 12, 18];
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: __dirname + '/..', stdio: 'ignore' }); await new Promise(r => setTimeout(r, 1000));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), look = {};
  try {
    for (const theme of ['dark', 'light']) {
      const P = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' })).newPage(), errs = []; P.on('pageerror', e => errs.push(String(e)));
      const rounds = require('./fixtures/round-maps-rounds.js').all(); let q = 0;
      rounds[0].holes.forEach(h => { const w = h.rows[h.par - 2]; if (w.loc !== 'green' && w.loc !== 'holed') { w.dir = DIRS[q]; w.loc = LOCS[q]; w.dist = DIST[q]; q++; } }); assert.strictEqual(q, 6);
      const open = async rs => { await P.goto('http://127.0.0.1:' + PORT + '/'); await P.evaluate(([rs, t]) => { localStorage.clear(); localStorage.setItem('golfsg.theme.v1', t); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.rounds.v1', JSON.stringify(rs)); }, [rs, theme]);
        await P.reload(); if (await P.$('#tbplus')) await P.click('#navbtn'); await P.click('[data-act="history"]'); await P.click('#histlist [data-act="open"][data-id="m1"]'); await P.click('[data-stx="miss"] [data-act="map"]'); await P.waitForSelector('#missmap'); };
      await open(rounds);
      const m = await P.evaluate(() => { const s = document.getElementById('missmap'), n = e => +e.getAttribute('cx');
        return { counts: Object.fromEntries([...s.querySelectorAll('.mcount')].map(g => [g.dataset.dir, +g.textContent])), read: document.getElementById('missread').textContent, rows: document.querySelectorAll('#misstab tr[data-hole]').length,
          key: [...document.querySelectorAll('#misskey span')].map(x => x.textContent), dot: getComputedStyle(document.querySelector('#misskey [data-lie="rough"] .dot')).backgroundColor, ball: getComputedStyle(s.querySelector('.mdot[data-lie="rough"] circle')).fill,
          num: getComputedStyle(s.querySelector('.mcount.on text')).fill, pts: [...s.querySelectorAll('.mdot circle')].map(c => [n(c), +c.getAttribute('cy'), +c.getAttribute('r')]), html: s.outerHTML, table: !!document.getElementById('dirtab') }; });
      assert.deepStrictEqual(m.counts, { short: 2, long: 1, left: 1, right: 2, shortleft: 0, shortright: 0, longleft: 0, longright: 0 }); assert.strictEqual(m.read, 'No clear pattern'); assert.strictEqual(m.rows, 6);
      assert.deepStrictEqual(m.key, ['Rough 3', 'Fairway 3']); assert.strictEqual(m.dot, m.ball, 'the key and the ball are the same colour'); assert.strictEqual(m.num, 'rgb(255, 255, 255)');
      m.pts.forEach((p, i) => m.pts.forEach((r, j) => { if (j > i) assert.ok(Math.hypot(p[0] - r[0], p[1] - r[1]) >= p[2] + r[2], 'balls apart'); })); look[theme] = m.html;
      if (OUT) await P.screenshot({ path: OUT + '/approach-miss-' + theme + '.png' });
      await P.click('[data-act="heat"][data-v="grad"]'); await P.waitForSelector('#missmap .hotspot rect');
      assert.deepStrictEqual(await P.evaluate(() => [getComputedStyle(document.querySelector('.hotspot rect')).fill, getComputedStyle(document.querySelector('.hotspot text')).fill]), ['rgb(255, 255, 255)', 'rgb(155, 28, 38)'], theme + ' tags');
      await P.click('[data-act="mapscope"][data-v="all"]'); await P.waitForSelector('#dirtab');
      assert.strictEqual(await P.$$eval('#dirtab td.num:not(.pct)', t => t.reduce((a, x) => a + +x.textContent, 0)), 12);
      // a clear lean, and one miss with no direction
      const lean = JSON.parse(JSON.stringify(rounds)); q = 0; lean[0].holes.forEach(h => { const w = h.rows[h.par - 2]; if (w.loc !== 'green' && w.loc !== 'holed') w.dir = ['short', 'shortright', 'short', 'shortleft', 'long', ''][q++]; });
      await open(lean); assert.strictEqual(await P.textContent('#missread'), 'Mostly short – 4 of 5 with a direction'); assert.strictEqual(await P.locator('#missmap .mdot').count(), 5); assert.match(await P.textContent('.missnd'), /^1 with no direction/);
      assert.deepStrictEqual(errs, []); ok(theme + ': counts, headline, key colours, balls apart, list, readable tags, no direction');
    }
    assert.strictEqual(look.dark, look.light); ok('the same picture in Light and Dark');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error('FAIL', e); process.exit(1); });

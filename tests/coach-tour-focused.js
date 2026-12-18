// v366 (Scott): the coach tour. A new coach lands on Athletes and the tour opens by itself, once: the team code (an empty list is
// normal), the list and its tags, an athlete's pages, and the website with the coach guide. Settings › Coach › How coach mode works replays it.
// Run: NODE_PATH=$(npm root -g) node tests/coach-tour-focused.js [outdir]
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const path = require('path'); const assert = require('assert'); const fs = require('fs');
const ROOT = path.join(__dirname, '..'), FF = require('./fakefirebase.js'), OUT = process.argv[2], ok = (m) => console.log('  ✓ ' + m);
(async () => {
  const PORT = 8991, FB = 8992, srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  const fb = await FF.start(FB), base = 'http://127.0.0.1:' + FB; await new Promise((r) => setTimeout(r, 1200));
  const conf = fs.readFileSync(ROOT + '/config.js', 'utf8').replace(/firebaseKey: '[^']*'/, "firebaseKey: 'test', authBase: '" + base + "/auth', tokenBase: '" + base + "/token'").replace(/liveDb: '[^']*'/, "liveDb: '" + base + "/db'");
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), errs = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.route('**/config.js*', (r) => r.fulfill({ contentType: 'application/javascript', body: conf }));
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(String(e)));
    await p.goto('http://127.0.0.1:' + PORT + '/?x=' + Date.now());
    await p.evaluate(() => { localStorage.setItem('golfsg.player.v1', 'Mike'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.steps.v1', 'off'); });
    await p.reload(); await p.waitForSelector('#home');
    await p.click('#navbtn'); await p.click('[data-act="archive"]'); await p.click('#setcoach'); await p.waitForSelector('#coachcard');
    await p.click('#coopen'); await p.fill('#coname', 'Coach Mike'); await p.fill('#coteam', 'Reno Golf Academy'); await p.fill('#coemail', 'mike@example.com'); await p.fill('#copass', 'secret12'); await p.click('#cogo');
    await p.waitForSelector('#cmpage'); await p.waitForSelector('#toursheet .tour.ct'); ok('new coach on Athletes: the tour opens by itself');
    const code = (await p.textContent('#cmcode')).trim();
    const want = ['Send your team code', 'Your athletes', 'Tap an athlete', 'Also on a computer'];
    for (let i = 0; i < want.length; i++) {
      assert.strictEqual(await p.textContent('#tourh'), want[i]); assert.strictEqual(await p.$$eval('#toursheet .tourdots i', (e) => e.length), 4);
      const fit = await p.evaluate(() => { const s = document.getElementById('tour').getBoundingClientRect(), bt = document.getElementById('tournext').getBoundingClientRect(); return bt.bottom <= innerHeight && s.top >= 0 && document.documentElement.scrollWidth <= innerWidth; });
      assert.ok(fit, 'page ' + (i + 1) + ' fits on the screen');
      if (i === 0) { assert.ok((await p.textContent('#toursheet .ctcode b')) === code, 'their own code on the card'); assert.match(await p.textContent('#toursheet .tourbody'), /empty until someone joins/); }
      if (i === 3) { assert.strictEqual(await p.getAttribute('#tourlink', 'href'), 'https://strokewise.app/coach-guide.html'); assert.strictEqual(await p.textContent('#tournext'), 'Done'); }
      if (OUT) await p.screenshot({ path: OUT + '/coach-tour-' + (i + 1) + '.png' });
      ok('page ' + (i + 1) + ': ' + want[i]);
      await p.click('#tournext'); await p.waitForTimeout(150);
    }
    assert.strictEqual(await p.$('#toursheet'), null); ok('Done closes it; the Athletes list is underneath');
    await p.reload(); await p.waitForTimeout(500); await p.click('#navbtn').catch(() => {}); 
    await p.evaluate(() => { const x = document.createElement('button'); x.dataset.act = 'athletes'; document.body.appendChild(x); x.click(); x.remove(); }); await p.waitForSelector('#cmpage'); await p.waitForTimeout(300);
    assert.strictEqual(await p.$('#toursheet'), null); ok('only once');
    await p.click('#cmhome'); await p.waitForSelector('#home'); await p.click('#navbtn'); await p.click('[data-act="archive"]'); await p.click('#setcoach'); await p.waitForSelector('#cotour');
    assert.strictEqual(await p.getAttribute('#coguide', 'href'), 'https://strokewise.app/coach-guide.html'); if (OUT) await p.screenshot({ path: OUT + '/coach-tour-settings.png' });
    await p.click('#cotour'); await p.waitForSelector('#toursheet .tour.ct'); assert.strictEqual(await p.textContent('#tourh'), 'Send your team code'); ok('Settings › Coach › How coach mode works replays it; Coach guide link');
    await p.click('#tourskip'); await p.waitForTimeout(150); assert.strictEqual(await p.$('#toursheet'), null); ok('Skip closes it');
    // a coach signing in on a new phone sees it too
    const q = await (async () => { const c2 = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await c2.route('**/config.js*', (r) => r.fulfill({ contentType: 'application/javascript', body: conf })); const x = await c2.newPage(); x.on('pageerror', (e) => errs.push(String(e))); await x.goto('http://127.0.0.1:' + PORT + '/?x=2');
      await x.evaluate(() => { localStorage.setItem('golfsg.player.v1', 'Mike'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.steps.v1', 'off'); }); await x.reload(); await x.waitForSelector('#home'); return x; })();
    await q.click('#navbtn'); await q.click('[data-act="archive"]'); await q.click('#setcoach'); await q.click('#coopen'); await q.click('[data-act="cotab"][data-v="in"]'); await q.fill('#coemail', 'mike@example.com'); await q.fill('#copass', 'secret12'); await q.click('#cogo');
    await q.waitForSelector('#toursheet .tour.ct'); ok('signing in as a coach on a new phone: the tour opens too');
    assert.deepStrictEqual(errs, []); ok('no page errors');
  } finally { await b.close(); srv.kill(); fb.close && fb.close(); }
})().catch((e) => { console.error(e); process.exit(1); });

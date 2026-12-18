// v364 (Scott): tournament rounds turn My Bag distances off – no carries on the club keys / picker, no club filled in from the
// distance, and the watch gets club names only. Practice rounds are unchanged.
// Run: NODE_PATH=$(npm root -g) node tests/tournament-bag-focused.js
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const path = require('path'); const assert = require('assert');
const ROOT = path.join(__dirname, '..'), ok = (m) => console.log('  ✓ ' + m);
(async () => {
  const PORT = 8986, srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 1200));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), errs = [];
  try {
    const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage(); page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto('http://127.0.0.1:' + PORT + '/?x=' + Date.now());
    const setup = (play) => page.evaluate((play) => {
      const R = (d, l) => ({ dist: d, loc: l, dir: '', pen: false });
      const r = { v: 3, dv: 2, id: 'tb', date: new Date().toISOString(), course: 'Test', baseline: 'pga', play: play, holes: Array.from({ length: 18 }, () => ({ par: 4, rows: [R(400, 'tee'), R(152, 'fairway')] })) };
      const bag = { clubs: [['Driver', 'd', 250], ['5i', 'ir', 190], ['6i', 'ir', 178], ['7i', 'ir', 165], ['8i', 'ir', 152], ['9i', 'ir', 140], ['PW', 'w', 128]].map((c, i) => ({ id: 'c' + i, code: c[0], cat: c[1], carry: c[2] })) };
      localStorage.clear(); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.setup.v1', 'done');
      localStorage.setItem('golfsg.bag.v1', JSON.stringify(bag)); localStorage.setItem('golfsg.rounds.v1', JSON.stringify([r])); localStorage.setItem('golfsg.current.v1', 'tb');
    }, play);
    const state = () => page.evaluate(() => ({ btns: [...document.querySelectorAll('[data-act="stclub"]')].map((x) => x.textContent), keys: [...document.querySelectorAll('.stb.tall small, .clubq .cqb small')].map((x) => x.textContent), club: window.STROKEWISE_APP.rounds()[0].holes[0].rows[1].club || null,
      watch: window.STROKEWISE_APP.clubs(), opts: [...document.querySelectorAll('select[data-f="club"] option')].map((o) => o.textContent) }));

    await setup('practice'); await page.reload(); await page.click('[data-act="resume"]'); await page.waitForTimeout(300);
    let S = await state();
    assert.ok(S.keys.length >= 3 && S.keys.every((t) => /^\d+ · /.test(t)) && S.club === '8i', 'practice: club keys show carries ' + JSON.stringify(S));
    assert.ok(S.watch.some((c) => c.y > 0), 'practice: the watch gets carries');
    ok('practice round: club keys show carries (' + S.keys.join(' / ') + '), watch gets carries');

    await setup('tournament'); await page.reload(); await page.click('[data-act="resume"]'); await page.waitForTimeout(300);
    S = await state();
    assert.strictEqual(S.keys.length, 0, 'tournament: no carry keys');
    assert.strictEqual(S.club, null, 'tournament: no club filled in from the distance');
    assert.ok(S.watch.length > 0 && S.watch.every((c) => c.y == null), 'tournament: watch gets names only ' + JSON.stringify(S.watch));
    assert.ok(S.opts.every((t) => !/\d{2,3}$/.test(t)), 'tournament: picker shows no yardages ' + JSON.stringify(S.opts));
    assert.ok(S.btns.length >= 7 && S.btns.every((t) => !/\d{2,}/.test(t)), 'tournament: plain club grid ' + JSON.stringify(S.btns));
    ok('tournament round: no carries on the phone, no club picked from the distance, watch gets club names only');
    assert.deepStrictEqual(errs, []); console.log('PASS');
  } finally { await b.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

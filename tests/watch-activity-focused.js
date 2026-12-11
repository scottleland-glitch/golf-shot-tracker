// v312 (Scott): the practice timer and the short game test over the watch link, in the iPhone app's real bundle with a pretend plugin:
// the phone pushes its timer and its open test (as steps) and wakes the watch app; a timer and test steps from the watch come back,
// are applied (newer timer wins, a finished one is logged once; a step becomes entries in the test) and acked.
// Run: node tests/watch-activity-focused.js
const { chromium } = require('playwright-core'); const assert = require('assert'); const { spawn, execSync } = require('child_process'); const fs = require('fs'); const os = require('os');
const T = require('../shortgame.js');
const ROOT = __dirname + '/../', PORT = 8857, BASE = 'http://127.0.0.1:' + PORT + '/', ok = m => console.log('  ✓ ' + m);
(async () => {
  const tmp = fs.mkdtempSync(os.tmpdir() + '/sw-act-'); execSync('cp -R . ' + JSON.stringify(tmp + '/src') + ' 2>/dev/null; true', { cwd: ROOT });
  execSync('bash native/build-www.sh', { cwd: tmp + '/src', env: Object.assign({}, process.env, { STROKEWISE_WATCH: '1' }), stdio: 'ignore' });
  const WWW = tmp + '/src/www';
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: WWW, stdio: 'ignore' }); await new Promise(r => setTimeout(r, 1200)); const errors = [];
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { const f = window.__fake = { pushed: [], pending: [], acked: [], launched: 0 };
      window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', isPluginAvailable: n => n === 'StrokewiseWatch',
        Plugins: { StrokewiseWatch: { getInfo: async () => ({ supported: true, activated: true, paired: true, installed: true, reachable: true }), getPending: async () => { const p = f.pending; f.pending = []; return { items: p }; },
          ack: async o => { f.acked.push(...o.qids); }, startWatchApp: async () => { f.launched++; return { ok: true }; },
          pushState: async o => { f.pushed.push(JSON.parse(o.json)); }, addListener: () => Promise.resolve({ remove() {} }) } } }; });
    const page = await ctx.newPage(); page.setDefaultTimeout(15000); page.on('pageerror', e => errors.push(String(e)));
    const t = T.blank('sgtw1', new Date().toISOString(), 'Scott', 'pga');
    await page.goto(BASE + '?x=' + Date.now());
    await page.evaluate(TS => { localStorage.clear(); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.trackasked.v1', '1'); localStorage.setItem('golfsg.sgtests.v1', JSON.stringify(TS)); }, [t]);
    await page.reload(); await page.waitForSelector('#home');
    const last = () => page.evaluate(() => window.__fake.pushed.slice(-1)[0]);
    await page.waitForFunction(() => window.__fake.pushed.some(s => s.sgt));
    let st = await last(); assert.strictEqual(st.sgt.id, 'sgtw1'); assert.strictEqual(st.sgt.steps.length, 52); assert.strictEqual(st.sgt.cur, 0); assert.strictEqual(st.sgt.steps[0].kind, 'tally');
    assert.strictEqual(st.practice, undefined, 'no drill lists for the watch any more'); ok('the open test goes to the watch as ' + st.sgt.steps.length + ' steps');
    await page.waitForFunction(() => window.__fake.launched >= 1); ok('an open test wakes the watch app');
    // a step and a skip from the watch
    const ev = (o) => ({ qid: 'q' + o.id, json: JSON.stringify(Object.assign({ seq: 1, t: Date.now(), roundId: '', hole: 0 }, o)) });
    await page.evaluate(L => { window.__fake.pending = L; return window.STROKEWISE_WATCH.drain(); }, [ev({ id: 'w1', type: 'sgt', test: 'sgtw1', step: 0, val: { c: { in: 3, midshort: 2 } } }), ev({ id: 'w2', type: 'sgt', test: 'sgtw1', skip: 'flop' })]);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('golfsg.sgtests.v1'))[0]);
    assert.deepStrictEqual(saved.shots.lag.slice(0, 5).map(e => e.zone), ['in', 'in', 'in', 'mid', 'mid']); assert.deepStrictEqual(saved.skip, { flop: 1 });
    assert.deepStrictEqual(await page.evaluate(() => window.__fake.acked), ['qw1', 'qw2']);
    st = await last(); assert.strictEqual(st.sgt.cur, 1); assert.ok(st.acks.some(a => a.id === 'w1' && a.ok)); ok('a step and a skip from the watch land in the test, acked; the next step is pushed');
    // the timer: start on the phone → pushed; a newer one from the watch wins; finished on the watch → logged once
    await page.click('#tbpractice'); await page.click('#prsess'); await page.click('#pta-putt');
    await page.waitForFunction(() => { const s = window.__fake.pushed.slice(-1)[0]; return s.ptimer && s.ptimer.cur === 'putt'; }); st = await last(); ok('a timer started on the phone is pushed (' + st.ptimer.id + ')');
    const id = st.ptimer.id, u = st.ptimer.u, A = { putt: { ms: 600000, f: ['Lag'] }, irons: { ms: 1200000, f: ['Distance'] } };
    const w = { id, day: st.ptimer.day, u: u + 5000, run: true, cur: 'irons', ses: 1800000, at: Date.now(), src: 'watch', A };
    await page.evaluate(L => { window.__fake.pending = L; return window.STROKEWISE_WATCH.drain(); }, [ev({ id: 'w3', type: 'ptimer', pt: JSON.stringify(w) })]);
    await page.waitForSelector('#ptname'); assert.match(await page.textContent('#ptname'), /Irons/); ok('Switch on the watch → the phone shows Irons');
    const fin = Object.assign({}, w, { u: u + 9000, run: false, at: 0, done: true });
    await page.evaluate(L => { window.__fake.pending = L; return window.STROKEWISE_WATCH.drain(); }, [ev({ id: 'w4', type: 'ptimer', pt: JSON.stringify(fin) }), ev({ id: 'w5', type: 'ptimer', pt: JSON.stringify(fin) })]);
    await page.waitForSelector('#practicepage');
    const L = await page.evaluate(() => JSON.parse(localStorage.getItem('golfsg.practice.v1')).map(e => [e.spoke, e.min, e.focus, e.src]));
    assert.deepStrictEqual(L, [['lag', 10, 'Lag', 'watch'], ['irons', 20, 'Distance', 'watch']]); ok('Finish on the watch → logged once on Practice: ' + JSON.stringify(L));
    st = await last(); assert.ok(st.ptimer.done);
    assert.deepStrictEqual(errors, []); console.log('PASS watch-activity-focused');
  } finally { await b.close(); srv.kill(); fs.rmSync(tmp, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });

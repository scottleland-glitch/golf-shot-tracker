// v281 (Scott): practice drills on the Apple Watch – the phone side. The real iPhone web bundle (STROKEWISE_WATCH=1) with a pretend native plugin:
// the picture sent to the watch carries today's drills and the library at each drill's level (even with no round), a drill scored on the watch
// becomes one practice log entry (a retried message is logged once), it is acked, and the next picture has the new level.
// Run: node tests/watch-drills-focused.js
const { chromium } = require('playwright-core'); const assert = require('assert'); const { spawn, execSync } = require('child_process'); const fs = require('fs'); const os = require('os');
const ARC = require('./fixtures/arcade-78.js'), D = require('../drills.js');
const ROOT = __dirname + '/../', PORT = 8857, BASE = 'http://127.0.0.1:' + PORT + '/', ok = m => console.log('  ✓ ' + m);
(async () => {
  const tmp = fs.mkdtempSync(os.tmpdir() + '/sw-drills-'); execSync('cp -R . ' + JSON.stringify(tmp + '/src') + ' 2>/dev/null; true', { cwd: ROOT });
  execSync('bash native/build-www.sh', { cwd: tmp + '/src', env: Object.assign({}, process.env, { STROKEWISE_WATCH: '1' }), stdio: 'ignore' });
  const WWW = tmp + '/src/www'; assert.ok(fs.readFileSync(WWW + '/index.html', 'utf8').indexOf('drills.js') > 0, 'drills.js is in the iPhone bundle');
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: WWW, stdio: 'ignore' }); await new Promise(r => setTimeout(r, 1200)); const errors = [];
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { const f = window.__fake = { pushed: [], pending: [], acked: [] };
      window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', isPluginAvailable: n => n === 'StrokewiseWatch',
        Plugins: { StrokewiseWatch: { getInfo: async () => ({ supported: true, activated: true, paired: true, installed: true, reachable: true }), getPending: async () => ({ items: f.pending.slice() }),
          ack: async o => { f.acked.push(...o.qids); f.pending = f.pending.filter(x => o.qids.indexOf(x.qid) < 0); }, startWatchApp: async () => ({ ok: true }),
          pushState: async o => { f.pushed.push(JSON.parse(o.json)); }, addListener: () => Promise.resolve({ remove() {} }) } } }; });
    const page = await ctx.newPage(); page.setDefaultTimeout(15000); page.on('pageerror', e => errors.push(String(e)));
    const now = Date.now(), rounds = [0, 6, 13].map((d, i) => Object.assign(ARC.round(), { id: 'r' + i, player: 'Scott', date: new Date(now - (d + 1) * 864e5).toISOString() }));
    await page.goto(BASE + '?x=' + now);
    await page.evaluate(R => { localStorage.clear(); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.trackasked.v1', '1'); localStorage.setItem('golfsg.rounds.v1', JSON.stringify(R)); }, rounds);
    await page.reload(); await page.waitForSelector('#home');
    // 1. the picture: no round, but the drills
    await page.waitForFunction(() => window.__fake.pushed.some(s => s.practice));
    let st = await page.evaluate(() => window.__fake.pushed.filter(s => s.practice).slice(-1)[0]);
    assert.strictEqual(st.roundId, null); assert.strictEqual(st.practice.drills.length, D.LIB.length); assert.ok(st.practice.today.length >= 1, 'today has assigned drills');
    st.practice.today.forEach(t => assert.ok(D.drill(t.id) && t.area, JSON.stringify(t)));
    const g = st.practice.drills.find(x => x.id === 'gate'); assert.deepStrictEqual([g.name, g.cat, g.of, g.lv, g.goals, g.sets.length], ['Gate drill', 'Putting', 10, 1, [8, 8, 7], 3]); assert.ok(g.setup && g.how);
    ok('the watch gets ' + st.practice.drills.length + ' drills and today\'s plan (' + st.practice.today.map(t => t.area + ': ' + t.id).join(', ') + ') with no round, ' + JSON.stringify(st).length + ' bytes');
    // 2. a drill from the watch → the practice log, acked; the same message again is logged once
    const ev = (id, score, lv) => ({ qid: 'q' + id, json: JSON.stringify({ id: id, seq: 1, t: Date.now(), roundId: '', type: 'drill', hole: 0, drill: 'gate', lv: lv || 1, score: score, min: 15, day: '2026-11-28' }) });
    await page.evaluate(e => { window.__fake.pending.push(e); return window.STROKEWISE_WATCH.drain(); }, ev('w1', 8));
    let L = await page.evaluate(() => JSON.parse(localStorage.getItem('golfsg.practice.v1') || '[]'));
    assert.strictEqual(L.length, 1); assert.deepStrictEqual([L[0].id, L[0].drill, L[0].lv, L[0].score, L[0].spoke, L[0].min, L[0].date, L[0].player], ['pr-w-w1', 'gate', 1, 8, 'short', 15, '2026-11-28T12:00:00', 'Scott']);
    assert.deepStrictEqual(await page.evaluate(() => window.__fake.acked), ['qw1']); assert.match(await page.textContent('#toast'), /From your watch: Gate drill 8\/10 ✓/);
    st = await page.evaluate(() => window.__fake.pushed.slice(-1)[0]); assert.ok(st.acks.some(a => a.id === 'w1' && a.ok === 1), 'the picture lists it as logged (the watch drops it)');
    await page.evaluate(e => { window.__fake.pending.push(e); return window.STROKEWISE_WATCH.drain(); }, ev('w1', 8));
    assert.strictEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('golfsg.practice.v1')).length), 1); ok('a drill scored on the watch is logged once, acked, and listed back to the watch');
    // 3. the second goal in a row: level up, and the watch's next picture shows Medium
    await page.evaluate(e => { window.__fake.pending.push(e); return window.STROKEWISE_WATCH.drain(); }, ev('w2', 9));
    assert.match(await page.textContent('#toast'), /level up/); st = await page.evaluate(() => window.__fake.pushed.slice(-1)[0]);
    assert.strictEqual(st.practice.drills.find(x => x.id === 'gate').lv, 2); ok('the second goal levels up, and the watch gets Medium');
    // 4. a bad score is refused (acked as not ok), nothing logged
    await page.evaluate(e => { window.__fake.pending.push(e); return window.STROKEWISE_WATCH.drain(); }, ev('w3', 11));
    assert.strictEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('golfsg.practice.v1')).length), 2);
    st = await page.evaluate(() => window.__fake.pushed.slice(-1)[0]); assert.ok(st.acks.some(a => a.id === 'w3' && a.ok === 0)); ok('a score over the drill\'s maximum is refused');
    // 6. Start a session from the plan → sent to the watch; the phone shows it in progress with How to do it
    const shot = async n => { if (process.argv[2]) { fs.mkdirSync(process.argv[2], { recursive: true }); await page.screenshot({ path: process.argv[2] + '/' + n + '.png' }); } };
    await page.click('#tbpractice'); await page.waitForSelector('#plancard'); await page.click('#prsess'); await page.waitForSelector('#sesssheet'); await shot('s1-start');
    await page.click('[data-act="sesst"][data-v="45"]'); await page.waitForSelector('#sessstart'); await shot('s2-review'); await page.click('#sessstart'); await page.waitForSelector('#sesscard');
    assert.match(await page.textContent('#toast'), /sent to your watch/); await shot('s3-card');
    const nI = await page.$$eval('#sesscard .planitem', e => e.length); assert.ok(nI >= 1);
    await page.waitForFunction(() => { const s = window.__fake.pushed.slice(-1)[0]; return s.practice && s.practice.session; });
    let ss = await page.evaluate(() => window.__fake.pushed.slice(-1)[0].practice.session); assert.strictEqual(ss.items.length, nI); assert.ok(ss.items.every(x => !x.done && x.min >= 10 && x.area));
    ok('Start a session (plan, 45 min) → ' + ss.items.map(x => x.area + (x.drill ? ':' + x.drill : '')).join(', ') + ' – sent to the watch, in progress on the phone');
    // 7. the watch scores the items (a drill with a score; a full-swing item with minutes only) → ticks on the phone
    const sev = (id, x) => ({ qid: 'q' + id, json: JSON.stringify(Object.assign({ id: id, seq: 1, t: Date.now(), roundId: '', type: 'drill', hole: 0, min: x.min, day: '2026-11-28', sess: ss.id, si: x.si },
      x.drill ? { drill: x.drill, lv: x.lv || 1, score: Math.max(1, (D.drill(x.drill).lv[(x.lv || 1) - 1][1])) } : { area: x.k })) });
    for (const x of ss.items) await page.evaluate(e => { window.__fake.pending.push(e); return window.STROKEWISE_WATCH.drain(); }, sev('s' + x.si, x));
    await page.waitForTimeout(150); assert.match(await page.textContent('#sesscard .planhead b'), /Session complete/); assert.strictEqual(await page.$$eval('#sesscard .planitem.sessok', e => e.length), nI);
    ss = await page.evaluate(() => window.__fake.pushed.slice(-1)[0].practice.session); assert.ok(ss.items.every(x => x.done)); await shot('s4-complete');
    L = await page.evaluate(() => JSON.parse(localStorage.getItem('golfsg.practice.v1'))); assert.strictEqual(L.filter(e => e.sess === ss.id).length, nI, 'one log entry per item');
    ok('each item scored on the watch ticks on the phone; all done → Session complete, and the watch sees it');
    await page.click('#sessend'); await page.waitForTimeout(100); assert.strictEqual(await page.$('#sesscard'), null);
    await page.waitForFunction(() => window.__fake.pushed.slice(-1)[0].practice.session === null); // the watch picture follows within ½ s ok('Close clears it, on the watch too');
    // 8. build your own: two drills, change the minutes, remove one, add another, review, start; How to do it from the card; log one on the phone
    await page.click('#prsess'); await page.click('#sesscustom'); await page.waitForSelector('.sesslib');
    await page.click('[data-act="sessadd"][data-v="gate"]'); await page.click('[data-act="sessgrp"][data-v="bunker"]'); await page.click('[data-act="sessadd"][data-v="line"]');
    await page.click('[data-act="sesspmin"][data-v="1|5"]'); await page.click('[data-act="sessgrp"][data-v="lag"]'); await page.click('[data-act="sessadd"][data-v="nothree"]'); await page.click('[data-act="sesspdel"][data-v="0"]');
    await shot('s5-build'); assert.strictEqual(await page.$$eval('#sesspick .planitem', e => e.length), 2); assert.match(await page.textContent('#sesstot'), /40 min/);
    await page.click('#sessreview'); await page.click('#sessstart'); await page.waitForSelector('#sesscard');
    await page.waitForFunction(() => { const x = window.__fake.pushed.slice(-1)[0].practice.session; return x && x.kind === 'custom'; });
    ss = await page.evaluate(() => window.__fake.pushed.slice(-1)[0].practice.session); assert.deepStrictEqual(ss.items.map(x => [x.drill, x.min, x.k]), [['line', 20, 'bunker'], ['nothree', 20, 'lag']]); assert.strictEqual(ss.kind, 'custom');
    await page.click('#sesscard [data-si="0"] [data-act="drillopen"]'); await page.waitForSelector('#drsheet'); await shot('s6-how');
    await page.click('[data-act="drscore"][data-v="1"]'); await page.click('#drlog'); await page.waitForTimeout(100);
    assert.ok(await page.$('#sesscard [data-si="0"].sessok'), 'logged on the phone ticks it'); assert.strictEqual(await page.$('#sesscard [data-si="1"].sessok'), null);
    await page.click('#sessrest'); await page.waitForTimeout(100); assert.strictEqual(await page.$('#sesscard'), null);
    L = await page.evaluate(() => JSON.parse(localStorage.getItem('golfsg.practice.v1'))); const cs = L.filter(e => e.sess === ss.id); assert.deepStrictEqual(cs.map(e => [e.drill, e.si, e.score == null]), [['line', 0, false], ['nothree', 1, true]]);
    ok('build your own (bunker line drill 20 min + no three-putts) → watch; How to do it on the phone; log one there; Log the rest');
    // 5. practice off → no drills for the watch
    await page.evaluate(() => { localStorage.setItem('golfsg.mode.v1', JSON.stringify({ scott: 'stats' })); return window.STROKEWISE_WATCH.push(true); });
    st = await page.evaluate(() => window.__fake.pushed.slice(-1)[0]); assert.ok(!st.practice, 'no practice'); ok('with Practice recommendations off, the watch gets no drills');
    assert.deepStrictEqual(errors, []);
  } finally { await b.close(); srv.kill(); }
  console.log('PASS watch-drills-focused');
})().catch(e => { console.error(e); process.exit(1); });

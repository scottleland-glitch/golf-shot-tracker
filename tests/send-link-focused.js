// v303 Send a link, in phone-size browsers, against the stand-in Firebase (tests/fakefirebase.js) – no real database writes.
// Scott keeps Quincy's round on his phone → Send round → 🔗 Send a link → the message holds https://app.strokewise.app/?round=<id>.
// Quincy opens the link → "Add this round?" → Add → it's in HER rounds under her name. Also: pasting the link into Add a round,
// the "Add it in the Strokewise iPhone app" choice in Safari on an iPhone, an expired link, and no signal.
const { chromium } = require('playwright-core'); const assert = require('assert'); const { spawn } = require('child_process'); const path = require('path');
const FF = require('./fakefirebase.js'), SHARE = require('../share.js'), ARC = require('./fixtures/arcade-78.js');
const ROOT = path.join(__dirname, '..'), OUT = process.env.SHOTS || '/tmp/shots/', PORT = 8837, FPORT = 8838, BASE = 'http://127.0.0.1:' + PORT + '/';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
(async () => {
  const fb = await FF.start(FPORT), DB = 'http://127.0.0.1:' + FPORT + '/db';
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 1500)); const errors = [];
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const R = Object.assign(ARC.round(), { player: 'Scott', tee: 'White' });
  const phone = async (player, rounds, o) => {
    o = o || {};
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: o.ua });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE.slice(0, -1) });
    await ctx.route('**/config.js', async rt => { const res = await rt.fetch(); rt.fulfill({ response: res, body: (await res.text()).replace(/liveDb: '[^']*'/, "liveDb: '" + DB + "'") }); });
    await ctx.addInitScript(() => { window.__shared = []; Object.defineProperty(navigator, 'share', { value: async d => { window.__shared.push(d.text || ''); }, configurable: true }); });
    const page = await ctx.newPage(); page.setDefaultTimeout(30000); page.on('pageerror', e => errors.push(player + ': ' + e)); page.on('dialog', d => d.accept());
    await page.goto(BASE + '?x=' + Date.now());
    await page.evaluate(([p, rs]) => { localStorage.clear(); if (p) localStorage.setItem('golfsg.player.v1', p); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.rounds.v1', JSON.stringify(rs)); }, [player, rounds]);
    await page.reload(); return page;
  };
  const hist = async p => { if (await p.$('#tbplus')) await p.click('#navbtn'); await p.click('[data-act="history"]'); await p.waitForSelector('#histlist'); };
  try {
    // ---------- Scott sends ----------
    const S = await phone('Scott', [R]);
    await hist(S); await S.click('#histlist [data-act="open"][data-id="arc78"]'); await S.waitForSelector('#rs-top');
    await S.click('#sendround'); await S.waitForSelector('#sendlink');
    const order = await S.$$eval('#sendsheet button', bs => bs.map(x => x.id).filter(Boolean)); assert.deepStrictEqual(order.slice(0, 3), ['sendlink', 'sendfile', 'sendcode'], 'link first');
    assert.match(await S.textContent('#sendlink'), /Send a link.*30 days/);
    await S.screenshot({ path: OUT + 'send-link-sheet.png' });
    await S.click('#sendlink'); await S.waitForFunction(() => window.__shared.length === 1);
    const msg = await S.evaluate(() => window.__shared[0]);
    assert.match(msg, /^Strokewise round – .*Arcade Creek\. Tap to add it to your rounds:\nhttps:\/\/app\.strokewise\.app\/\?round=[A-Za-z0-9]{32}$/);
    const id = msg.match(/round=([A-Za-z0-9]{32})/)[1];
    await S.waitForSelector('#sendlinkok'); await S.screenshot({ path: OUT + 'send-link-ready.png' });
    await S.click('#sendlink'); await S.waitForFunction(() => window.__shared.length === 2);
    assert.strictEqual(await S.evaluate(() => window.__shared[1]), msg, 'tapping again re-sends the same link');
    assert.strictEqual(Object.keys(fb.tree().sent).length, 1, 'one copy in the database');
    console.log('  Scott: 🔗 Send a link first in the sheet → message with the link → one copy in the database');

    // ---------- Quincy taps the link (her phone: her name, her own round) ----------
    const own = Object.assign(ARC.round(), { id: 'q1', date: '2026-10-20T16:00:00.000Z', course: 'Haggin Oaks', player: 'Quincy' });
    const Q = await phone('Quincy', [own]);
    await Q.goto(BASE + '?round=' + id); await Q.waitForSelector('#addyes');
    assert.strictEqual(await Q.evaluate(() => location.search), '', 'the link leaves the address bar (no re-adding on reload)');
    assert.strictEqual(await Q.textContent('#arwho'), 'Goes into Quincy’s rounds');
    assert.strictEqual(await Q.$('#addinapp'), null, 'not an iPhone → no app button');
    await Q.screenshot({ path: OUT + 'send-link-confirm.png' });
    await Q.click('#addyes'); await Q.waitForSelector('#adddone');
    const st = await Q.evaluate(() => JSON.parse(localStorage.getItem('golfsg.rounds.v1')));
    const got = st.filter(x => x.id === 'arc78')[0];
    assert.deepStrictEqual([st.length, got.player], [2, 'Quincy'], 'added under Quincy');
    assert.deepStrictEqual(Object.assign({}, got, { player: 'Scott' }), R, 'everything else exactly as sent');
    // same link again → already there
    await Q.goto(BASE + '?round=' + id); await Q.waitForSelector('#addyes'); await Q.click('#addyes'); await Q.waitForSelector('#adddone');
    assert.match(await Q.textContent('#adddone'), /already in your rounds/);
    console.log('  Quincy: link → Add this round? → Add → in her rounds as Quincy; tapping it twice adds nothing');

    // ---------- a phone with no player name; the link pasted into Add a round ----------
    const N = await phone('', []);
    await hist(N); await N.click('#addround'); await N.fill('#addcode', msg); await N.click('#addcodego'); await N.waitForSelector('#addyes');
    assert.strictEqual(await N.textContent('#arwho'), 'Goes into your rounds');
    await N.click('#addyes'); await N.waitForSelector('#adddone');
    assert.strictEqual(await N.evaluate(() => 'player' in JSON.parse(localStorage.getItem('golfsg.rounds.v1'))[0]), false, 'no name on this phone → the round is simply theirs');
    console.log('  pasted link → added; a phone with no player name gets it unnamed (its own)');

    // ---------- Safari on an iPhone: also offer the iPhone app ----------
    const I = await phone('Quincy', [], { ua: IPHONE });
    await I.goto(BASE + '?round=' + id); await I.waitForSelector('#addinapp');
    assert.strictEqual(await I.getAttribute('#addinapp', 'href'), 'strokewise://round?id=' + id);
    await I.screenshot({ path: OUT + 'send-link-iphone-safari.png' });
    console.log('  Safari on an iPhone: "Add it in the Strokewise iPhone app" → strokewise://round?id=…');

    // ---------- v304 share icon on each row in Rounds ----------
    const RW = await phone('Scott', [R, Object.assign(ARC.round(), { id: 'arc80', date: '2026-11-05T16:00:00.000Z', course: 'Wolf Run', player: 'Quincy' })]);
    await hist(RW);
    assert.strictEqual((await RW.$$('#histlist .hshare')).length, 2, 'a share icon on every round');
    assert.match(await RW.getAttribute('#histlist .hrow[data-id="arc80"] .hshare', 'aria-label'), /by text or email/);
    await RW.screenshot({ path: OUT + 'rounds-share-icons.png' });
    await RW.click('#histlist .hrow[data-id="arc80"] .hshare'); await RW.waitForFunction(() => window.__shared.length === 1);
    const rmsg = await RW.evaluate(() => window.__shared[0]); assert.match(rmsg, /Wolf Run\. Tap to add it to your rounds:\nhttps:\/\/app\.strokewise\.app\/\?round=[A-Za-z0-9]{32}$/);
    assert.ok(await RW.$('#histlist'), 'stays on Rounds (the round isn’t opened)');
    const rid = rmsg.match(/round=([A-Za-z0-9]{32})/)[1];
    await RW.waitForFunction(() => /Link sent/.test(document.getElementById('toast').textContent));
    assert.strictEqual((await SHARE.openLink(rid, { base: DB })).round.course, 'Wolf Run', 'the link opens that round');
    await RW.click('#chgplayer'); await RW.waitForSelector('.hrow.mvon'); assert.strictEqual((await RW.$$('#histlist .hshare')).length, 0, 'hidden while picking rounds to move');
    console.log('  Rounds: share icon on each row → share sheet with that round’s link (Messages / Mail), stays on Rounds');

    // ---------- expired link; no signal ----------
    fb.setNow(() => Date.now() + 31 * 864e5);
    await Q.goto(BASE + '?round=' + id); await Q.waitForSelector('#adderr');
    assert.match(await Q.textContent('#adderr'), /expired/); fb.setNow(() => Date.now());
    const R2 = Object.assign(ARC.round(), { id: 'arc79', date: '2026-11-02T16:00:00.000Z', player: 'Scott' });
    const S2 = await phone('Scott', [R2]); await hist(S2); await S2.click('#histlist [data-act="open"][data-id="arc79"]'); await S2.waitForSelector('#rs-top');
    fb.offline = true; await S2.click('#sendround'); await S2.click('#sendlink'); await S2.waitForSelector('#sendlinkerr');
    assert.match(await S2.textContent('#sendlinkerr'), /won’t open/); fb.offline = false;
    console.log('  expired link → "expired" message; no connection → try again / send as a file');
    assert.deepStrictEqual(errors, [], 'no page errors');
    console.log('send-link-focused: all passed');
  } finally { await b.close(); srv.kill(); fb.close(); }
})().catch(e => { console.error(e); process.exit(1); });

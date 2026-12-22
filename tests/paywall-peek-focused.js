// v372 (Scott): no subscription → every page opens, its top shows and the rest is blurred; adding or changing data opens the subscription screen.
// Open anyway: Home, Settings, Help, a round in progress. Subscribed, still checking, and the web app: nothing is blurred.
// Run: node tests/paywall-peek-focused.js [outDir]
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const assert = require('assert'); const path = require('path'); const fs = require('fs');
const ARC = require('./fixtures/arcade-78.js'), ROOT = path.join(__dirname, '..'), PORT = 8897, OUT = process.argv[2] || '';
const done18 = (i) => Object.assign(ARC.round(), { id: 'f' + i, player: 'Sam', date: new Date(Date.now() - (10 - i) * 864e5).toISOString() });
(async () => {
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 1200));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), errs = [], ok = (m) => console.log('  ✓ ' + m);
  const mk = async (store, cur) => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    await c.addInitScript(([store, R, cur]) => { if (!localStorage.getItem('golfsg.rounds.v1')) { localStorage.setItem('golfsg.player.v1', 'Sam'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.rounds.v1', JSON.stringify(R)); if (cur) localStorage.setItem('golfsg.current.v1', cur); }
      if (!store) return; const st = window.__st = { active: store === 'active', expires: store === 'active' ? Date.now() + 1e9 : 0 };
      window.STROKEWISE_STORE = { products: (ids) => Promise.resolve([{ id: ids[0], displayPrice: '$2.99', unit: 'month', count: 1, trialUnit: 'month', trialCount: 1, trialEligible: true }]), entitlement: () => store === 'slow' ? new Promise(() => {}) : Promise.resolve(Object.assign({}, st)),
        purchase: () => { st.active = true; st.expires = Date.now() + 1e9; return Promise.resolve(Object.assign({ result: 'purchased', trial: true }, st)); }, restore: () => Promise.resolve(Object.assign({}, st)), kcGet: () => Promise.resolve(null), kcSet: () => Promise.resolve({}), onChange: () => {} }; }, [store, [0, 1, 2, 3, 4, 5].map(done18), cur || '']);
    const p = await c.newPage(); p.on('pageerror', (e) => errs.push(String(e))); p.on('dialog', (d) => d.accept()); await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('#home'); await p.waitForTimeout(150); return p; };
  const go = (p, s) => p.evaluate((s) => { const v = window.__golf.view(); v.payBack = null; v.from = null; v.part = null; if (s === 'summary') v.roundId = 'f1'; v.screen = s; window.__golf.render(); }, s);
  const click = (p, sel) => p.evaluate((s) => document.querySelector(s).click(), sel), scr = (p) => p.evaluate(() => window.__golf.view().screen);
  const data = (p) => p.evaluate(() => JSON.stringify(Object.keys(localStorage).filter((k) => /rounds|practice|sgtest|session|ptimer|bag|sim|typ/i.test(k)).sort().map((k) => [k, localStorage.getItem(k)])));
  const PAGES = ['mygame', 'history', 'practice', 'stats', 'trends', 'summary', 'putting', 'disp', 'bag', 'wedges', 'compare', 'courses', 'sgtest', 'ptimer', 'session', 'tempolive', 'tempovals'];
  try {
    const p = await mk('none');
    assert.strictEqual(await p.$('#paypeek'), null); ok('Home is open');
    for (const s of PAGES) { await go(p, s); await p.waitForTimeout(120); assert.ok(await p.$('#paypeek'), s + ' blurred'); assert.strictEqual(await scr(p), s);
      assert.match(await p.textContent('#paypeek'), /See the rest free for 1 month.*Then \$2\.99 a month/); await p.evaluate(() => window.scrollTo(0, 5000)); await p.waitForFunction(() => window.scrollY === 0); if (OUT) await p.screenshot({ path: OUT + '/peek-' + s + '.png' }); }
    ok('blurred with the trial card: ' + PAGES.join(', '));
    // every button on every page: gets around, or asks to subscribe – never writes
    const before = await data(p); let n = 0, asked = 0;
    for (const s of PAGES) { await go(p, s); const N = await p.evaluate(() => document.querySelectorAll('#app [data-act]').length);
      for (let i = 0; i < Math.min(N, 60); i++) { await go(p, s); const r = await p.evaluate((i) => { const e = document.querySelectorAll('#app [data-act]')[i]; if (!e) return null; e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); return e.getAttribute('data-act'); }, i); if (!r) continue; n++; const now = await scr(p); if (now === 'paywall') asked++;
        else assert.ok(await p.$('#paypeek') || /home|archive|about|help/.test(now), s + ' › ' + r + ' → ' + now + ' is open'); } }
    assert.strictEqual(await data(p), before, 'nothing written'); ok(n + ' buttons tried: ' + asked + ' ask to subscribe, the rest only get around, nothing written');
    // + menu from Home
    for (const a of ['prlog', 'dspadd']) { await go(p, 'home'); await click(p, '#navbtn'); await p.evaluate(() => { window.__golf.view().hmenu = 'menu'; window.__golf.render(); }); await click(p, '[data-act="' + a + '"]'); assert.strictEqual(await scr(p), 'paywall', a); } ok('+ › Log practice and Add sim shots ask to subscribe');
    for (const s of ['archive', 'help', 'about']) { await go(p, s); assert.strictEqual(await p.$('#paypeek'), null, s); } await go(p, 'archive'); assert.ok(await p.$('#setbackup') && await p.$('#setcsv')); ok('Settings (backup, CSV), Help and About stay open');
    // watch practice waits
    assert.deepStrictEqual(await p.evaluate(() => window.STROKEWISE_APP.tempoIn({ id: 'x', tp: '{"hits":[]}' })), { ok: false, retry: true }); ok('a tempo session from the watch waits');
    // back, then subscribe: returns to the page, unblurred
    await go(p, 'stats'); await click(p, '#peekgo'); await p.waitForSelector('#paybuy:not([disabled])'); assert.match(await p.textContent('#payclose'), /Back/); await click(p, '#payclose'); assert.strictEqual(await scr(p), 'stats');
    await click(p, '#peekgo'); await p.waitForSelector('#paybuy:not([disabled])'); await click(p, '#paybuy'); await p.waitForFunction(() => window.__golf.view().screen === 'stats'); assert.strictEqual(await p.$('#paypeek'), null); assert.strictEqual(await p.evaluate(() => document.body.classList.contains('paypeek')), false);
    assert.strictEqual(await p.evaluate(() => window.__golf.rounds().length), 6); ok('‹ Back and Start free 1 month both return to Stats; now in full, no round started');
    // a round in progress can be finished
    const q = await mk('none'), id = await q.evaluate(() => { const L = JSON.parse(localStorage.getItem('golfsg.rounds.v1')); L[0].holes[17] = { par: 4, finished: false, rows: [{ loc: 'tee', dist: '', dir: '', pen: false }] }; localStorage.setItem('golfsg.rounds.v1', JSON.stringify(L)); return L[0].id; });
    const curKey = (/var CUR = '([^']+)'|CUR = '([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8')) || []).slice(1).find(Boolean); await q.evaluate(([k, id]) => localStorage.setItem(k, id), [curKey, id]); await q.reload(); await q.waitForSelector('#resumepill'); await click(q, '#resumepill'); await q.waitForTimeout(200);
    assert.strictEqual(await scr(q), 'hole'); assert.strictEqual(await q.$('#paypeek'), null); ok('a round in progress stays open');
    for (const m of ['active', 'slow', '']) { const w = await mk(m); for (const s of ['stats', 'practice', 'mygame']) { await go(w, s); assert.strictEqual(await w.$('#paypeek'), null, m + ' ' + s); } } ok('subscribed, still checking, and the web app: nothing blurred');
    assert.deepStrictEqual(errs, []); console.log('PAYWALL PEEK OK');
  } finally { await b.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

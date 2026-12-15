// v343 (Scott): the black shot entry looks the same in Light, Dark and Match iPhone – every step, the finished hole and the bottom bar,
// colour for colour. Menus and sheets opened over it are left to the theme. iPhone 390x844.
// Run: node tests/steps-theme-focused.js [outDir]
const { chromium } = require('playwright-core'); const assert = require('assert'); const { spawn } = require('child_process'); const fs = require('fs');
const ROOT = __dirname + '/../', OUT = process.argv[2] || '', PORT = 8991, BASE = 'http://127.0.0.1:' + PORT + '/', ok = (m) => console.log('  ✓ ' + m);
const bag = { v: 1, base: { elev: 0, temp: 70 }, cond: { elev: 0, temp: 70 }, useCond: false, useDA: false, sort: 'club', clubs: [['Driver', 245], ['3W', 220], ['5i', 178], ['6i', 168], ['7i', 157], ['8i', 146], ['9i', 135], ['PW', 122], ['54', 95], ['58', 80]].map(([code, carry]) => ({ code, carry })) };
const R = { v: 3, dv: 2, id: 'st1', date: new Date().toISOString(), course: 'Ridgeview', tee: 'White', player: 'Scott', baseline: 'pga',
  holes: Array.from({ length: 18 }, () => ({ par: 4, finished: false, rows: [{ loc: 'tee', dist: 392, dir: '', pen: false }] })) };
const PROPS = ['color', 'background-color', 'background-image', 'border-top-color', 'border-bottom-color', 'box-shadow', 'fill', 'stroke', 'opacity'];
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 1200)); const errors = [];
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  async function run(theme, scheme) {
    const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', colorScheme: scheme })).newPage(), seen = {};
    page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(BASE + '?x=' + Date.now());
    await page.evaluate(([r, bg, t]) => { localStorage.clear(); localStorage.setItem('golfsg.theme.v1', t); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.bag.v1', JSON.stringify(bg)); localStorage.setItem('golfsg.rounds.v1', JSON.stringify([r])); localStorage.setItem('golfsg.current.v1', r.id); }, [R, bag, theme]);
    await page.reload(); await page.click('#resumepill'); await page.waitForSelector('#stepcard');
    const step = () => page.getAttribute('#stepcard', 'data-step');
    const snap = async (n) => { await page.waitForTimeout(450);
      seen[n] = await page.evaluate((PROPS) => [document.documentElement, document.body, ...document.body.querySelectorAll('*')].filter((e) => !/^(SCRIPT|DEFS)$/i.test(e.tagName) && e.id !== 'toast' && +getComputedStyle(e).opacity !== 0 && (e === document.documentElement || e === document.body || e.getClientRects().length)).map((e) => {
        const c = getComputedStyle(e), o = { el: e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.getAttribute('class') ? '.' + e.getAttribute('class').trim().replace(/\s+/g, '.') : '') };
        for (const p of PROPS) { if (/^border/.test(p) && parseFloat(c.getPropertyValue(p.replace('color', 'width'))) === 0) continue; if (/^(fill|stroke)$/.test(p) && !e.matches('svg *')) continue; if (p === 'color' && ![...e.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim())) continue; o[p] = c.getPropertyValue(p); } return o; }), PROPS);
      if (OUT) await page.screenshot({ path: OUT + '/' + theme + '-' + n + '.png' }); };
    const tap = async (s) => { await page.click('#stepcard ' + s); await page.waitForTimeout(60); };
    const keys = async (d) => { for (const c of String(d)) await tap('[data-act="stkey"][data-v="' + c + '"]'); };
    const at = async (want, n) => { assert.strictEqual(await step(), want, n); await snap(n); };
    // tee shot: club → finish → direction → save
    await at('club', '01-club'); await tap('[data-act="stclub"][data-v="Driver"]'); await at('fin', '02-finish'); await tap('[data-act="stfin"][data-v="rough"]');
    await at('dir', '03-direction'); await tap('[data-act="stdir"][data-v="right"]'); await at('ok', '04-save'); await tap('#stok');
    // shot 2: distance pad (empty, then filled) → club → green → pin → direction
    await at('dist', '05-distance-empty'); await keys(152); await snap('06-distance'); await tap('#stnext'); await at('club', '07-club2'); await tap('[data-act="stclub"][data-v="7i"]');
    await tap('[data-act="stfin"][data-v="green"]'); await at('pin', '08-pin'); await tap('[data-act="stpin"][data-v="backleft"]'); await at('dir', '09-direction2'); await tap('[data-act="stdir"][data-v="short"]'); await tap('#stok');
    // the putt: slope → break → finish; undo question; hole result; back on the finished hole
    await keys(12); await tap('#stnext'); await at('read', '10-putt-slope'); await tap('#stundoask'); await snap('11-undo'); await tap('#stundono');
    await tap('[data-act="stread"][data-v="up"]'); await snap('12-putt-break'); await tap('[data-act="stread"][data-v="r"]'); await at('fin', '13-putt-finish');
    await tap('[data-act="stfin"][data-v="in"]'); await at('done', '14-hole-result'); await tap('#stdone'); await page.waitForFunction(() => /Hole 2/.test(document.querySelector('.hc-head h2').textContent));
    // hole 2: into a hazard → drop → where from
    await tap('[data-act="stclub"][data-v="Driver"]'); await page.selectOption('#stepcard select[data-f="stfin"]', 'hazard'); await page.waitForTimeout(80); await snap('15-hazard-a');
    if (await step() === 'dir') { await tap('[data-act="stdir"][data-v="left"]'); await snap('16-hazard-b'); }
    await page.click('#shprev'); await page.waitForFunction(() => /Hole 1/.test(document.querySelector('.hc-head h2').textContent)); await snap('17-finished-hole');
    if (OUT) { await page.click('#holemore'); await page.waitForTimeout(400); await page.screenshot({ path: OUT + '/' + theme + '-18-menu.png' }); }
    await page.context().close(); return seen;
  }
  try {
    const light = await run('light', 'light'), dark = await run('dark', 'dark');
    const auto = await run('auto', 'dark');
    for (const [name, other] of [['Dark', dark], ['Match iPhone (dark)', auto]]) { const bad = new Set();
      for (const n of Object.keys(light)) { assert.ok(other[n], 'same steps in both: ' + n); assert.strictEqual(light[n].length, other[n].length, n);
        light[n].forEach((o, i) => { for (const p of Object.keys(o)) if (p !== 'el' && o[p] !== other[n][i][p]) bad.add(n + ' ' + o.el + ' ' + p + ': ' + o[p] + ' → ' + other[n][i][p]); }); }
      assert.deepStrictEqual([...bad], [], name + ' differs from Light'); ok(name + ': ' + Object.keys(light).length + ' screens, every visible colour the same as Light'); }
    const L0 = light['10-putt-slope'], bar = L0.slice(L0.findIndex((o) => /rbholes/.test(o.el))).find((o) => o.color); assert.strictEqual(bar.color, 'rgb(255, 255, 255)'); ok('Holes in the bottom bar reads on black');
    assert.deepStrictEqual(errors, []); console.log('PASS steps-theme-focused');
  } finally { await b.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

// v275 Stats › Approach by distance (All · 30–60 · 60–100 · 100+ yd) and the average lines (solid 0 line, black dotted all-rounds average, legend with Compare).
// Checks: the three groups' strokes gained add up to APP every round; greens hit / proximity per group against a hand count of the seeded holes;
// chips switch the graphs; the legend names each line. iPhone 390x844. Run: node tests/stats-approach-bands-focused.js
const { chromium } = require('playwright-core'); const assert = require('assert'); const { spawn } = require('child_process');
const ROOT = __dirname + '/../', PORT = 8871, BASE = 'http://127.0.0.1:' + PORT + '/', OUT = process.env.SHOTS || '/tmp/approach-bands';
require('fs').mkdirSync(OUT, { recursive: true });
const ok = m => console.log('  ✓ ' + m);
// every hole: par 4 = tee, approach from A (fairway), then on the green (GIR) or a chip from 15 yd; par 3 = tee shot from A
const R = (dist, loc) => ({ dist, loc, dir: '', pen: false });
const hole = (par, A, gir) => ({ par, finished: true, rows: par === 3 ? (gir ? [R(A, 'tee'), R(20, 'green'), R(3, 'holed')] : [R(A, 'tee'), R(15, 'rough'), R(6, 'green'), R(2, 'holed')])
  : (gir ? [R(400, 'tee'), R(A, 'fairway'), R(25, 'green'), R(3, 'holed')] : [R(400, 'tee'), R(A, 'fairway'), R(15, 'rough'), R(6, 'green'), R(2, 'holed')]) });
const PLAN = { // [par, approach yd, gir]
  a1: [[4, 45, 1], [4, 45, 0], [4, 80, 1], [4, 140, 1], [3, 150, 0], [4, 55, 1], [4, 95, 0], [4, 120, 1], [3, 170, 1]],
  a2: [[4, 50, 0], [4, 75, 1], [4, 75, 1], [4, 160, 0], [3, 140, 1], [4, 35, 1], [4, 100, 1], [4, 60, 0], [3, 180, 0]],
  a3: [[4, 40, 1], [4, 90, 1], [4, 110, 0], [4, 130, 1], [3, 155, 1], [4, 58, 0], [4, 65, 1], [4, 200, 1], [3, 165, 0]] };
const rounds = Object.keys(PLAN).map((id, k) => ({ v: 3, dv: 2, id, date: '2026-11-2' + (2 + k) + 'T15:00:00.000Z', course: 'Lakeridge', baseline: 'pga', player: 'Scott', holes: PLAN[id].map(h => hole(h[0], h[1], h[2])) }));
const band = yd => yd > 30 && yd < 60 ? 'w30' : yd < 100 ? 'w60' : 'o100';
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 1500)); const errors = [];
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    const page = await ctx.newPage(); page.setDefaultTimeout(30000);
    page.on('pageerror', e => errors.push(String(e))); page.on('console', m => m.type() === 'error' && errors.push(m.text()));
    await page.goto(BASE + '?x=' + Date.now());
    await page.evaluate(R => { localStorage.clear(); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.rounds.v1', JSON.stringify(R)); }, rounds);
    await page.reload(); await page.waitForSelector('#home');
    // ---- 1. maths: per round, the three groups add up to APP; hand-counted greens / proximity
    const M = await page.evaluate(() => JSON.parse(localStorage.getItem('golfsg.rounds.v1')).map(r => { const S = SG.summarize(r, 'pga');
      return { id: r.id, app: S.cats.approach.sg, ab: (function () { var o = {}; S.holes.forEach(function () {}); return o; })(), prox: S.proxList.map(m => ({ from: m.from, gir: m.gir, ft: m.proxFt })) }; }));
    await page.click('#navbtn'); await page.click('#navmenu [data-act="stats"]'); await page.waitForSelector('#statspage');
    await page.click('#stcat-approach .stcath'); await page.waitForSelector('#stabseg');
    const chips = await page.$$eval('#stabseg button', L => L.map(e => [e.textContent, e.getAttribute('aria-pressed')]));
    assert.deepStrictEqual(chips, [['All', 'true'], ['30–60', 'false'], ['60–100', 'false'], ['100+', 'false']]); ok('chips: ' + chips.map(c => c[0]).join(' · ') + ', All on');
    assert.ok(await page.$('#st-apbrk') && await page.$('#st-app') && await page.$('#st-gir') && await page.$('#st-prox'), 'All shows APP, where strokes go, GIR, proximity');
    const brk = await page.$$eval('#apbrkchart .stbrow', L => L.map(g => [g.getAttribute('data-k'), g.querySelector('.stbv').textContent]));
    const tot = await page.$eval('#st-apbrk .stv em', e => e.textContent);
    const sumBars = brk.reduce((t, x) => t + parseFloat(x[1]), 0), appAvg = M.reduce((t, r) => t + r.app, 0) / M.length;
    assert.ok(Math.abs(sumBars - parseFloat(tot)) <= 0.021, 'bars ' + sumBars + ' add up to ' + tot); assert.ok(Math.abs(parseFloat(tot) - appAvg) < 0.006, 'total = APP avg ' + appAvg);
    ok('Where approach strokes go: ' + brk.map(x => x.join(' ')).join(', ') + ' = total ' + tot + ' (APP avg ' + appAvg.toFixed(2) + ')');
    const px = await page.$$eval('#abproxchart .stbrow', L => L.map(g => [g.getAttribute('data-k'), g.querySelector('.stbv').textContent]));
    const pAll = [].concat(...M.map(r => r.prox)).filter(m => m.from > 30), exp = ['w30', 'w60', 'o100'].map(id => { const L = pAll.filter(m => band(m.from) === id); return Math.round(L.reduce((t, m) => t + m.ft, 0) / L.length) + ' ft (' + L.length + ')'; });
    assert.deepStrictEqual(px.map(x => x[1]), exp); ok('Proximity by distance: ' + px.map(x => x.join(' ')).join(', '));
    await page.$eval('#st-apbrk', e => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 70)); await page.waitForTimeout(200); await page.screenshot({ path: OUT + '/approach-all.png' });
    for (const [id, name] of [['w30', '30–60'], ['w60', '60–100'], ['o100', '100+']]) {
      await page.click('#stabseg button[data-v="' + id + '"]'); await page.waitForSelector('#st-ab' + id);
      assert.ok(!(await page.$('#st-app')), 'band view hides the All graphs');
      const holes = [].concat(...rounds.map(r => r.holes)).filter(h => band(h.rows[h.par === 3 ? 0 : 1].dist) === id), gh = holes.filter(h => h.rows.length === (h.par === 3 ? 3 : 4)).length;
      const pctTxt = await page.$eval('#abg' + id + 'val em', e => e.textContent), nG = await page.$eval('#abg' + id + 'n', e => e.textContent);
      // GIR average = greens hit / holes over all rounds
      assert.strictEqual(pctTxt, Math.round(100 * gh / holes.length) + '%', id + ' greens ' + pctTxt + ' vs ' + gh + '/' + holes.length);
      assert.ok(nG.indexOf('n = ' + holes.length + ' holes') === 0, nG);
      const pr = [].concat(...M.map(r => r.prox)).filter(m => band(m.from) === id), pAvg = pr.reduce((t, m) => t + m.ft, 0) / pr.length;
      const pTxt = await page.$eval('#abp' + id + 'val em', e => e.textContent); assert.strictEqual(pTxt, Math.round(pAvg) + ' ft');
      const sgTxt = await page.$eval('#ab' + id + 'val em', e => e.textContent), bar = brk.filter(x => x[0] === name + ' yd')[0][1];
      assert.strictEqual(sgTxt, bar, id + ' SG avg matches its bar'); ok(name + ' yd: SG ' + sgTxt + ' (= its bar), greens ' + pctTxt + ' (' + gh + '/' + holes.length + '), proximity ' + pTxt);
      await page.$eval('#stcat-approach', e => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 70)); await page.waitForTimeout(200); await page.screenshot({ path: OUT + '/approach-' + id + '.png' });
    }
    // ---- v276: chips pinned under the top bar; switching distance keeps the same kind of chart in view
    await page.click('#stabseg button[data-v=""]'); await page.waitForSelector('#st-prox');
    await page.$eval('#st-prox', e => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 260)); await page.waitForTimeout(250);
    const pin = await page.evaluate(() => { const s = document.getElementById('stabseg').getBoundingClientRect(), t = document.querySelector('.statspage .topbar').getBoundingClientRect(); return { seg: s.top, segB: s.bottom, bar: t.bottom }; });
    assert.ok(pin.seg >= pin.bar - 1 && pin.seg <= pin.bar + 12, 'chips pinned just under the top bar ' + JSON.stringify(pin)); ok('chips pinned under the top bar at ' + Math.round(pin.seg) + 'px (bar ends ' + Math.round(pin.bar) + ')');
    await page.screenshot({ path: OUT + '/pinned-all-prox.png' });
    for (const id of ['w60', 'o100', 'w30']) { await page.click('#stabseg button[data-v="' + id + '"]'); await page.waitForTimeout(250);
      const r = await page.evaluate(i => { const c = document.getElementById('st-abp' + i).getBoundingClientRect(), s = document.getElementById('stabseg').getBoundingClientRect(); return { c: c.top, s: s.bottom, h: innerHeight }; }, id);
      assert.ok(r.c >= r.s && r.c < r.h / 2, id + ' proximity chart in view under the chips ' + JSON.stringify(r)); }
    ok('switching 60–100 → 100+ → 30–60 from the proximity chart keeps each proximity chart in view, no scrolling');
    await page.screenshot({ path: OUT + '/pinned-w30-prox.png' });
    await page.click('#stabseg button[data-v=""]'); await page.waitForTimeout(250);
    const back = await page.evaluate(() => { const c = document.getElementById('st-abprox').getBoundingClientRect(), s = document.getElementById('stabseg').getBoundingClientRect(); return { c: c.top, s: s.bottom }; });
    assert.ok(back.c >= back.s - 1 && back.c < 500, 'back to All lands on Proximity by distance ' + JSON.stringify(back)); ok('back to All lands on Proximity by distance');
    await page.evaluate(() => window.scrollTo(0, 0));
    // ---- 2. lines: choose 2 rounds + Compare → legend, solid 0, black dotted all-rounds line
    await page.click('#stabseg button[data-v=""]'); await page.waitForSelector('#st-app');
    await page.click('#strange [data-v="pick"]'); await page.click('#stpicklist [data-id="a2"]'); await page.click('#stpicklist [data-id="a3"]'); await page.click('#stcmp');
    const L = await page.evaluate(() => { const cs = s => getComputedStyle(document.querySelector(s));
      return { leg: [...document.querySelectorAll('#appleg span')].map(e => e.textContent), zeroDash: cs('#appzero').strokeDasharray, allCol: cs('#appallavg').stroke, allDash: cs('#appallavg').strokeDasharray,
        avgDash: cs('#appavg').strokeDasharray, note: document.querySelector('#st-app .stnote').textContent }; });
    assert.deepStrictEqual(L.leg, ['Selected avg', 'All-rounds avg']); assert.strictEqual(L.zeroDash, 'none'); assert.strictEqual(L.allCol, 'rgb(31, 45, 56)'); assert.ok(L.allDash !== 'none' && L.allDash !== L.avgDash);
    assert.ok(/Black dotted = all-rounds average/.test(L.note) && !/Grey dashed/.test(L.note), L.note);
    ok('Compare: legend ' + L.leg.join(' / ') + '; 0 line solid; all-rounds line ' + L.allCol + ' dotted (' + L.allDash + ') vs avg (' + L.avgDash + ')');
    await page.$eval('#st-app', e => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 70)); await page.waitForTimeout(200); await page.screenshot({ path: OUT + '/compare-lines.png' });
    await page.click('#strange [data-v="5"]'); const l5 = await page.$$eval('#appleg span', L => L.map(e => e.textContent)); assert.deepStrictEqual(l5, ['Last 5 avg', 'All-rounds avg']);
    await page.click('#strange [data-v="sel"]'); const ls = await page.$$eval('#appleg span', L => L.map(e => e.textContent)); assert.deepStrictEqual(ls, ['All-rounds avg']); ok('legend also right for Last 5 and One round');
    assert.deepStrictEqual(errors, []); ok('no page errors');
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });

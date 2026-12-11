// v306: makes tour/entry.webp – the tour's "Entering a round" picture – from the real step-by-step entry (black, like the watch).
// Run from the repo: NODE_PATH=… node tools/tour-entry.js   (needs playwright-core, Chrome at /usr/bin/google-chrome, python3 for the local server)
const { chromium } = require('playwright-core'); const { spawn, execFileSync } = require('child_process'); const path = require('path');
const ROOT = path.join(__dirname, '..'), PORT = 8879;
const carries = [['Driver', 245], ['3W', 220], ['5W', 205], ['4H', 190], ['5i', 178], ['6i', 168], ['7i', 157], ['8i', 146], ['9i', 135], ['PW', 122], ['50', 108], ['54', 95], ['58', 80]];
const bag = { v: 1, base: { elev: 0, temp: 70 }, cond: { elev: 0, temp: 70 }, useCond: false, useDA: false, sort: 'club', clubs: carries.map(([code, carry]) => ({ code, carry })) };
const R = { v: 3, dv: 2, id: 'tour1', date: new Date().toISOString(), course: 'Arcade Creek', tee: 'White', player: 'Sam', baseline: 'pga',
  holes: Array.from({ length: 18 }, (_, i) => ({ par: i === 3 ? 5 : 4, finished: false, rows: [{ loc: 'tee', dist: i === 3 ? 520 : 392, dir: '', pen: false }] })) };
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 1200));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  try {
    const p = await (await b.newContext({ viewport: { width: 390, height: 700 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' })).newPage();
    await p.goto('http://127.0.0.1:' + PORT + '/');
    await p.evaluate(([r, bg]) => { localStorage.clear(); localStorage.setItem('golfsg.player.v1', 'Sam'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.bag.v1', JSON.stringify(bg));
      localStorage.setItem('golfsg.rounds.v1', JSON.stringify([r])); localStorage.setItem('golfsg.current.v1', r.id); }, [R, bag]);
    await p.reload(); await p.click('#resumepill'); await p.waitForSelector('#stepcard');
    const tap = async (s) => { await p.click('#stepcard ' + s); await p.waitForTimeout(80); };
    // hole 1: Driver → Fairway (no direction asked) → Save; shot 2 from 150: 8i … stop on "Where did it finish?"
    await tap('[data-act="stclub"][data-v="Driver"]'); await tap('[data-act="stfin"][data-v="fairway"]');
    if (await p.$('#stepcard [data-act="stdir"]')) await tap('[data-act="stdir"][data-v="left"]');
    await tap('#stok'); for (const c of '150') await tap('[data-act="stkey"][data-v="' + c + '"]'); await tap('#stnext');
    if (await p.$('#stepcard [data-act="stclub"][data-v="8i"]')) await tap('[data-act="stclub"][data-v="8i"]');
    await p.waitForSelector('#stepcard[data-step="fin"]'); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(300);
    await p.screenshot({ path: '/tmp/tour-entry.png' });
    execFileSync('python3', ['-c', "from PIL import Image; Image.open('/tmp/tour-entry.png').convert('RGB').save(r'" + path.join(ROOT, 'tour', 'entry.webp') + "', 'WEBP', quality=72, method=6)"]);
    console.log('tour/entry.webp made');
  } finally { await b.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

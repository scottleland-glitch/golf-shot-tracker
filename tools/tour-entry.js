// v306: makes the tour's round-entry pictures from the real app: tour/start.webp (New round), tour/entry.webp (a shot, step by step –
// black, like the watch) and tour/green.webp (a putt: the read).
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
    const save = (name) => execFileSync('python3', ['-c', "from PIL import Image; Image.open('/tmp/tour-" + name + ".png').convert('RGB').save(r'" + path.join(ROOT, 'tour', name + '.webp') + "', 'WEBP', quality=72, method=6)"]);
    const snap = async (name) => { await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(300); await p.screenshot({ path: '/tmp/tour-' + name + '.png' }); save(name); };
    await p.reload(); await p.waitForSelector('#home');
    // 1. New round: + › New round (the sheet, course filled in)
    await p.click('#tbplus'); await p.click('[data-act="newform"]'); await p.waitForSelector('[data-act="new"]'); await p.fill('#course', 'Arcade Creek').catch(() => {}); await p.evaluate(() => document.activeElement && document.activeElement.blur());
    await snap('start'); await p.reload(); await p.click('#resumepill'); await p.waitForSelector('#stepcard');
    const tap = async (s) => { await p.click('#stepcard ' + s); await p.waitForTimeout(80); };
    // 2. a shot: tee Driver → Fairway → Save; shot 2 from 152 on the pad → on "Which club?" (7i picked, 6i / 8i either side)
    await tap('[data-act="stclub"][data-v="Driver"]'); await tap('[data-act="stfin"][data-v="fairway"]');
    if (await p.$('#stepcard [data-act="stskip"][data-s="dir"]')) await tap('[data-act="stskip"][data-s="dir"]');
    await tap('#stok'); for (const c of '152') await tap('[data-act="stkey"][data-v="' + c + '"]'); await tap('#stnext');
    await p.waitForSelector('#stepcard[data-step="club"]'); await snap('entry');
    // 3. on the green: 7i → Green → pin back left → short → Save; 18 ft → "Uphill, flat or downhill?"
    await tap('[data-act="stclub"][data-v="7i"]'); await tap('[data-act="stfin"][data-v="green"]'); await tap('[data-act="stpin"][data-v="backleft"]'); await tap('[data-act="stdir"][data-v="short"]'); await tap('#stok');
    for (const c of '18') await tap('[data-act="stkey"][data-v="' + c + '"]'); await tap('#stnext'); await p.waitForSelector('#stepcard[data-step="read"]'); await snap('green');
    console.log('tour/start.webp, tour/entry.webp, tour/green.webp made');
  } finally { await b.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

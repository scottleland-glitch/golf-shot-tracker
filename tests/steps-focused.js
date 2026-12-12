// v293 step-by-step shot entry (like the watch): distance pad → club (bag: likely ± one) → finish → direction; putts: slope → break → finish; hole result.
// Also: OB (same spot, no distance), a hazard drop (where did you drop?), going back via the answers, Full card, ⋯ › full card for every shot. iPhone 390x844.
// Run: node tests/steps-focused.js [outDir]
const { chromium } = require('playwright-core'); const assert = require('assert'); const { spawn } = require('child_process');
const ROOT = __dirname + '/../', OUT = process.argv[2] || '', PORT = 8873, BASE = 'http://127.0.0.1:' + PORT + '/', ok = (m) => console.log('  ✓ ' + m);
const carries = [['Driver', 245], ['3W', 220], ['5W', 205], ['4H', 190], ['5i', 178], ['6i', 168], ['7i', 157], ['8i', 146], ['9i', 135], ['PW', 122], ['50', 108], ['54', 95], ['58', 80]];
const bag = { v: 1, base: { elev: 0, temp: 70 }, cond: { elev: 0, temp: 70 }, useCond: false, useDA: false, sort: 'club', clubs: carries.map(([code, carry]) => ({ code, carry })) };
const R = { v: 3, dv: 2, id: 'st1', date: new Date().toISOString(), course: 'Ridgeview', tee: 'White', player: 'Scott', baseline: 'pga',
  holes: Array.from({ length: 18 }, (_, i) => ({ par: i === 1 ? 5 : 4, finished: false, rows: [{ loc: 'tee', dist: i === 1 ? 520 : 392, dir: '', pen: false }] })) };
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 1200)); const errors = [];
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  try {
    const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' })).newPage();
    page.setDefaultTimeout(10000); page.on('pageerror', (e) => errors.push(String(e))); 
    await page.goto(BASE + '?x=' + Date.now());
    await page.evaluate(([r, bg]) => { localStorage.clear(); localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.bag.v1', JSON.stringify(bg)); localStorage.setItem('golfsg.rounds.v1', JSON.stringify([r])); localStorage.setItem('golfsg.current.v1', r.id); }, [R, bag]);
    await page.reload(); await page.click('#resumepill'); await page.waitForSelector('#stepcard');
    const step = () => page.getAttribute('#stepcard', 'data-step'), q = () => page.textContent('#stepcard .stq');
    const tap = async (sel) => { await page.click('#stepcard ' + sel); await page.waitForTimeout(60); };
    const rows = (hi = 0) => page.evaluate((hi) => JSON.parse(localStorage.getItem('golfsg.rounds.v1'))[0].holes[hi].rows, hi);
    const keys = async (d) => { for (const c of String(d)) await tap('[data-act="stkey"][data-v="' + c + '"]'); };
    assert.ok(await page.evaluate(() => document.body.classList.contains('stepdark')), 'black, like the watch');
    { // v299 (Scott): big sticky hole header – Hole / Par / yards large, never scrolled away, and the step fits above the tab bar
      const H = await page.evaluate(() => { const hd = document.querySelector('#sthole'), h2 = hd.querySelector('h2'), par = hd.querySelector('#hpar'), sc = document.querySelector('#stepcard').getBoundingClientRect();
        window.scrollTo(0, 500); const top = hd.getBoundingClientRect().top; window.scrollTo(0, 0);
        return { h2: parseFloat(getComputedStyle(h2).fontSize), par: parseFloat(getComputedStyle(par).fontSize), parColor: getComputedStyle(par).color, top, pos: getComputedStyle(hd).position, bottom: sc.bottom, vh: innerHeight, topbar: !!document.querySelector('.topbar') }; });
      assert.ok(H.h2 >= 40 && H.par >= 22, 'Hole and Par are big'); assert.strictEqual(H.parColor, 'rgb(255, 255, 255)', 'Par in white, not dim');
      assert.strictEqual(H.pos, 'sticky'); assert.ok(H.top <= 12, 'the header stays at the top: ' + H.top); assert.ok(!H.topbar, 'no extra top bar');
      assert.ok(H.bottom <= H.vh - 70, 'the whole step fits above the tab bar: ' + H.bottom); ok('v299: big sticky hole header, step fits on the screen');
      const M = await page.evaluate(() => { const m = document.querySelector('#sthole #holemore').getBoundingClientRect(), lb = document.querySelector('#sthole .sth2 .livebtn'); return { w: m.width, right: innerWidth - m.right, top: m.top, live: lb ? lb.getBoundingClientRect().height : 0, liveTxt: lb ? lb.textContent : '' }; });
      assert.ok(M.w >= 50 && M.right < 24 && M.top < 30, 'v301: big ☰ in the top-right corner'); assert.ok(M.live >= 34 && /Share live/.test(M.liveTxt), 'v320: Share live on the top line'); assert.strictEqual(await page.$('#sthole #pinbtn'), null, 'v320: no pin pill'); assert.strictEqual(await page.$('#stepcard .sthead .livebtn'), null, 'v320: not by the shot number');
      ok('v320: big ☰ top right, Share live on the top line, no pin pill');
    }
    // hole 1: tee – the 392 from the course is in, so it starts on the club
    assert.strictEqual(await step(), 'club'); assert.strictEqual(await q(), 'Which club?');
    assert.deepStrictEqual(await page.$$eval('#stepcard [data-act="stclub"] b', (e) => e.map((x) => x.textContent)), ['Driver', '3W', '5W']); assert.ok(await page.$('#stepcard [data-act="stclub"][data-v="Driver"].sel'), 'Driver picked on a par 4 tee');
    if (OUT) await page.screenshot({ path: OUT + '/steps-1-club.png' });
    await tap('[data-act="stclub"][data-v="Driver"]'); assert.strictEqual(await step(), 'fin'); assert.strictEqual(await q(), 'Where did it finish?');
    await tap('[data-act="stfin"][data-v="rough"]'); assert.strictEqual(await step(), 'dir'); assert.strictEqual(await page.$eval('#stepcard [data-act="stdir"][data-v="long"]', (e) => e.disabled), false);
    await tap('[data-act="stdir"][data-v="right"]'); assert.strictEqual(await step(), 'ok'); assert.strictEqual(await q(), 'Save this shot?'); assert.match(await page.textContent('#stepcard .stsum'), /Tee → Rough[\s\S]*Driver[\s\S]*Right/);
    if (OUT) await page.screenshot({ path: OUT + '/steps-1-save.png' }); await tap('#stok'); ok('tee: Which club? (Driver) → Where did it finish? (Rough) → Which way did it miss? (Right) → Save this shot?');
    // shot 2: distance on the pad → club picks the bag number → green, no direction
    assert.strictEqual(await step(), 'dist'); assert.match(await page.textContent('#stepcard .stchips'), /From Rough/); assert.ok(await page.$eval('#stnext', (e) => e.disabled), 'Next waits for a distance');
    await keys(152); assert.strictEqual(await page.textContent('#stnum b'), '152'); await tap('[data-act="stkey"][data-v="del"]'); await keys(2); await tap('#stnext');
    assert.strictEqual(await step(), 'club'); assert.ok(await page.$('#stepcard [data-act="stclub"][data-v="7i"].sel'), '152 yd → 7i (157)'); assert.match(await page.textContent('#stepcard [data-v="6i"] small'), /club up/);
    if (OUT) await page.screenshot({ path: OUT + '/steps-2-club.png' });
    await tap('[data-act="stclub"][data-v="6i"]'); assert.strictEqual(await step(), 'fin');
    // back via the answers: change the club
    await tap('.stchip[data-s="club"]'); assert.strictEqual(await step(), 'club'); await tap('[data-act="stclub"][data-v="7i"]'); assert.strictEqual(await step(), 'fin');
    await tap('[data-act="stfin"][data-v="green"]'); assert.strictEqual(await step(), 'pin'); assert.strictEqual(await q(), "Where's the pin?");
    if (OUT) await page.screenshot({ path: OUT + '/steps-2-pin.png' });
    await tap('[data-act="stpin"][data-v="backleft"]'); assert.strictEqual(await step(), 'dir'); assert.strictEqual(await q(), 'Where on the green, from the pin?'); if (OUT) await page.screenshot({ path: OUT + '/steps-2-dir.png' });
    await tap('[data-act="stdir"][data-v="short"]'); assert.strictEqual(await step(), 'ok'); assert.match(await page.textContent('#stepcard .stsum'), /Pin back left/); await tap('#stok');
    assert.strictEqual(await step(), 'dist'); assert.strictEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('golfsg.rounds.v1'))[0].holes[0].pin), 'backleft');
    ok("shot 2: 152 on the pad → 7i picked (6i / 8i either side) → change it → Green → Where's the pin? (back left) → short of the pin → Save");
    // the putt: distance (feet) → slope → break → In the hole → the hole's result
    assert.match(await page.textContent('#stnum span'), /feet/); await keys(18); await tap('#stnext');
    assert.strictEqual(await step(), 'read'); await tap('[data-act="stread"][data-v="up"]'); assert.strictEqual(await q(), 'Which way does it break?'); await tap('[data-act="stread"][data-v="r"]');
    assert.strictEqual(await step(), 'fin'); assert.ok(await page.$('#stepcard [data-act="stfin"][data-v="in"]'));
    if (OUT) await page.screenshot({ path: OUT + '/steps-3-putt.png' });
    await tap('[data-act="stfin"][data-v="in"]'); assert.strictEqual(await step(), 'done'); assert.strictEqual(await page.textContent('#stscore'), '3'); assert.strictEqual(await page.$$eval('.tline', (e) => e.length), 3, 'v298: all 3 shots listed, the putt that went in too'); assert.match(await page.textContent('#stepcard .stdone'), /Birdie[\s\S]*Par 4 · -1/);
    const r1 = await rows(); assert.deepStrictEqual(r1.map((x) => [x.loc, x.dist, x.club || '', x.dir || '', x.rd || '']), [['tee', 392, 'Driver', '', ''], ['rough', 152, '7i', 'right', ''], ['green', 18, '', 'short', 'up-r']]);
    assert.ok(r1[2].holeOut && !r1.some((x) => x.clubAuto));
    if (OUT) await page.screenshot({ path: OUT + '/steps-4-done.png' });
    await tap('#stundoask'); assert.match(await page.textContent('#stepcard .stsum'), /shot 3 · In the hole/); await tap('#stundo'); assert.strictEqual(await step(), 'fin'); assert.ok(!(await rows())[2].holeOut);
    await tap('[data-act="stfin"][data-v="in"]'); assert.strictEqual(await step(), 'done'); ok('hole result → ↶ Undo last shot → the putt back on Where did it finish?');
    await tap('#stdone'); await page.waitForFunction(() => /Hole 2/.test(document.querySelector('.hc-head h2').textContent)); ok('putt: 18 ft → Uphill → breaks right → In the hole → Par 4 · 3 → Hole 2');
    { // v300 (Scott): ‹ from hole 2 goes back to hole 1 on the black step screen (its result), not the review page; Edit this hole goes back into the steps
      await page.click('#shprev'); await page.waitForFunction(() => /Hole 1/.test(document.querySelector('.hc-head h2').textContent));
      assert.ok(await page.evaluate(() => document.body.classList.contains('stepdark')), 'still the black step screen'); assert.strictEqual(await step(), 'fin');
      assert.strictEqual(await page.textContent('#stscore'), '3'); assert.ok(!(await page.$('.topbar')), 'not the review page');
      await page.click('#streopen'); assert.strictEqual(await step(), 'done', 'Edit this hole → the hole result in the steps, shots tappable');
      await page.click('#stdone'); await page.waitForFunction(() => /Hole 2/.test(document.querySelector('.hc-head h2').textContent)); assert.ok(await page.$('#stepcard'));
      ok('v300: ‹ back a hole stays step by step; Edit this hole → steps; › Hole 2');
      // v302 (Scott): from the Scorecard to a finished hole → black screen; tap shot 1 → change Fairway to Rough → asked the direction → Save shot stays on the hole, step by step
      await page.click('#shprev'); await page.click('.tline >> nth=0'); assert.strictEqual(await step(), 'ok', 'tapping a shot on a finished hole edits it in the steps');
      await page.click('[data-act=stgo][data-s=fin]'); await page.click('[data-act=stfin][data-v=rough]'); assert.strictEqual(await step(), 'dir', 'a changed finish asks the direction');
      await page.click('[data-act=stdir][data-v=left]'); assert.strictEqual(await step(), 'ok');
      await page.click('#stepcard [data-act=stok]'); assert.strictEqual(await step(), 'done', 'Save shot → still this hole, step by step (not the full card)');
      assert.ok(await page.evaluate(() => document.body.classList.contains('stepdark')));
      await page.click('#stdone'); await page.waitForFunction(() => /Hole 2/.test(document.querySelector('.hc-head h2').textContent));
      ok('v302: edit a shot on a finished hole – direction asked, Save shot stays step by step');
    }
    // hole 2 (par 5): OB off the tee → same spot (no distance) → club; then a hazard → Drop → Where did you drop?
    assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('golfsg.rounds.v1'))[0].holes[0].finished));
    await tap('[data-act="stclub"][data-v="Driver"]'); await page.selectOption('#stepcard select[data-f="stfin"]', 'ob'); await page.waitForTimeout(80);
    assert.strictEqual(await step(), 'dir'); assert.ok(await page.$eval('#stepcard [data-act="stdir"][data-v="short"]', (e) => e.disabled), 'OB: no short / long');
    await tap('[data-act="stdir"][data-v="left"]'); assert.strictEqual(await step(), 'ok'); await tap('#stok'); assert.strictEqual(await step(), 'club'); assert.match(await page.textContent('#stepcard .stchips'), /Same spot \+1/);
    await tap('[data-act="stclub"][data-v="3W"]'); await page.selectOption('#stepcard select[data-f="stfin"]', 'hazard'); await page.waitForTimeout(80);
    assert.strictEqual(await step(), 'dir'); await tap('[data-act="stlink"][data-s="dir"], [data-act="stskip"][data-s="dir"]');
    assert.strictEqual(await step(), 'haz'); await tap('[data-act="hz"][data-v="drop"]'); assert.strictEqual(await step(), 'ok'); assert.match(await page.textContent('#stepcard .stsum'), /Hazard · Drop \+1/); await tap('#stok');
    assert.strictEqual(await step(), 'from'); assert.strictEqual(await q(), 'Where did you drop?'); await tap('[data-act="stfrom"][data-v="rough"]'); assert.strictEqual(await step(), 'dist');
    assert.match(await page.textContent('.tline[data-k="1"] .t-n'), /^2\(3\)$/, 'v298: after the OB, shot 2 is playing 3'); assert.match(await page.textContent('#stepcard .stn'), /Shot 3 playing 5/);
    if (OUT) await page.screenshot({ path: OUT + '/steps-8-playing.png' });
    const r2 = await rows(1); assert.strictEqual(r2[1].loc, 'ob'); assert.strictEqual(r2[2].loc, 'rough'); assert.ok(r2[2].pen); ok('OB → same spot (no distance) → club; hazard → skip direction → Drop → Where did you drop? (Rough +1)');
    // v296: an earlier shot's line opens it in the steps (its summary, EDITING) – change an answer – Save → back to the shot being entered
    await page.click('.tline[data-k="1"]'); await page.waitForSelector('#stepcard[data-k="1"][data-step="ok"]'); assert.match(await page.textContent('#stepcard .stn'), /EDITING/);
    assert.ok(await page.evaluate(() => document.body.classList.contains('stepdark')), 'still the black steps'); assert.ok(await page.$('.tline[data-k="0"]'), 'the other shots still listed');
    await tap('.stchip[data-s="club"]'); assert.strictEqual(await step(), 'club'); await tap('[data-act="stclub"][data-v="5W"]'); assert.strictEqual(await step(), 'ok'); assert.match(await page.textContent('#stepcard .stsum'), /5W/);
    if (OUT) await page.screenshot({ path: OUT + '/steps-6-edit.png' });
    await tap('#stok'); assert.strictEqual(await page.getAttribute('#stepcard', 'data-k'), '2'); assert.strictEqual(await step(), 'dist'); assert.strictEqual((await rows(1))[1].club, '5W');
    ok('tap an earlier shot → its summary in the steps (EDITING) → tap the club → 5W → Save → back to shot 3');
    // v296: Undo last shot, with a confirm like the watch
    await tap('#stundoask'); assert.strictEqual(await q(), 'Undo last shot?'); assert.match(await page.textContent('#stepcard .stsum'), /Hole 2: shot 2 · Same spot → (Hazard|Penalty drop)/);
    if (OUT) await page.screenshot({ path: OUT + '/steps-7-undo.png' });
    await tap('#stundono'); assert.strictEqual(await step(), 'dist'); ok('↶ Undo last shot → Undo last shot? (Hole 2: shot 2 · … → Hazard) → Keep it');
    await tap('#stundoask'); await tap('#stundo'); assert.strictEqual(await page.getAttribute('#stepcard', 'data-k'), '1'); assert.strictEqual(await step(), 'fin'); assert.strictEqual((await rows(1)).length, 2);
    await page.selectOption('#stepcard select[data-f="stfin"]', 'hazard'); await page.waitForTimeout(80); await tap('[data-act="stskip"][data-s="dir"]'); await tap('[data-act="hz"][data-v="drop"]'); await tap('#stok'); await tap('[data-act="stfrom"][data-v="rough"]');
    assert.strictEqual(await step(), 'dist'); ok('Undo shot → shot 2 back to Where did it finish? (entered again)');
    // Full card for one shot → Back to step by step (v294: no dead end)
    await tap('[data-act="stfull"]');  await page.waitForSelector('.shotcard[data-k="2"]'); assert.match(await page.textContent('#stresume'), /Back to step by step/); if (OUT) await page.screenshot({ path: OUT + '/steps-5-fullcard.png' });
    await page.click('#stresume'); await page.waitForSelector('#stepcard'); assert.strictEqual(await step(), 'dist'); ok('Full card (this shot) → Back to step by step');
    await tap('[data-act="stfull"]'); await page.waitForSelector('.shotcard[data-k="2"]');
    await page.click('#holemore'); await page.click('#stmode'); await page.waitForSelector('.shotcard'); assert.match(await page.textContent('#stresume'), /Enter shots step by step/, 'v295: the way back even with the full card switched on');
    await page.click('#stresume'); await page.waitForSelector('#stepcard'); assert.strictEqual(await page.evaluate(() => localStorage.getItem('golfsg.steps.v1')), null); ok('⋯ full card for every shot → the full card still offers "Enter shots step by step"');
    await page.click('#holemore'); await page.click('#stmode'); await page.click('#holemore'); assert.match(await page.textContent('#stmode'), /step by step/); await page.click('#stmode');
    await page.waitForTimeout(300); await page.goto(BASE + '?x=' + Date.now()); await page.click('#resumepill'); await page.waitForSelector('#stepcard'); ok('⋯ › Use the full card for every shot / Enter shots step by step');
    // hole 3: tee shot in the fairway → Which side of the fairway? with Middle in the centre (and no long)
    await page.evaluate(() => { const R = JSON.parse(localStorage.getItem('golfsg.rounds.v1')); localStorage.setItem('golfsg.rounds.v1', JSON.stringify(R)); });
    await page.click('[data-act="next"]'); await page.waitForSelector('#stepcard'); await tap('[data-act="stclub"][data-v="Driver"]'); await tap('[data-act="stfin"][data-v="fairway"]');
    assert.strictEqual(await step(), 'dir'); assert.strictEqual(await q(), 'Which side of the fairway?'); assert.ok(await page.$eval('#stepcard [data-act="stdir"][data-v="longleft"]', (e) => e.disabled));
    await tap('[data-act="stskip"][data-s="dir"]'); assert.strictEqual(await step(), 'ok'); ok('fairway → Which side of the fairway? (Left / Middle / Right…)');
    // v295: "Full card" on hole 3 shot 1 of this round doesn't carry into a new round
    await tap('[data-act="stfull"]'); await page.waitForSelector('.shotcard[data-k="0"]');
    await page.evaluate(() => { const R = JSON.parse(localStorage.getItem('golfsg.rounds.v1')), r = JSON.parse(JSON.stringify(R[0])); r.id = 'st2'; r.holes.forEach((h) => { h.finished = false; h.pin = ''; h.rows = [{ loc: 'tee', dist: 392, dir: '', pen: false }]; }); R[0].finished = true; R.push(r); localStorage.setItem('golfsg.rounds.v1', JSON.stringify(R)); localStorage.setItem('golfsg.current.v1', 'st2'); });
    await page.goto(BASE + '?x=' + Date.now()); await page.click('#resumepill'); await page.waitForSelector('#stepcard'); ok('a new round starts step by step (choices are per round)');
    // v295 (Scott): a brand-new round from + › Start round – after reviewing an old round's hole – opens step by step
    await page.evaluate(() => { const R = JSON.parse(localStorage.getItem('golfsg.rounds.v1')); R.forEach((r) => { r.holes.forEach((h) => { h.finished = true; }); }); localStorage.setItem('golfsg.rounds.v1', JSON.stringify(R)); localStorage.removeItem('golfsg.current.v1'); });
    await page.goto(BASE + '?x=' + Date.now()); await page.waitForSelector('#home');
    await page.click('[data-act="history"]').catch(() => {}); if (await page.$('#histlist [data-act="open"]')) { await page.click('#histlist [data-act="open"] >> nth=0'); await page.waitForSelector('#editround'); await page.click('[data-act="goHole"] >> nth=0'); await page.waitForSelector('#holenav'); await page.click('#holeback'); await page.waitForSelector('#editround'); }
    await page.click('#tbplus'); if (await page.$('[data-act="newform"]')) await page.click('[data-act="newform"]');
    await page.click('.sheet-go[data-act="new"]'); await page.waitForTimeout(400);  await page.waitForSelector('#stepcard'); assert.ok(await page.evaluate(() => document.body.classList.contains('stepdark')));
    ok('+ › Start round (after reviewing an old hole) → step by step');
    assert.deepStrictEqual(errors, []); console.log('PASS steps-focused');
  } finally { await b.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

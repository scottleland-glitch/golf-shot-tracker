// v352: the round PDF in the app – one Letter page, made on the phone with no internet, shared with a mail-safe name; the text in the PDF
// file is checked too. Run: node tests/pdf-focused.js  (SHOTS=<dir> keeps the PDF and pictures). Port 8766.
const { chromium } = require('playwright-core'), assert = require('assert'), { spawn, execSync } = require('child_process'), fs = require('fs'), path = require('path'), F = require('./fixtures/report-player.js');
const ROOT = path.join(__dirname, '..'), OUT = process.env.SHOTS || '/tmp/pdf-v352', PORT = 8766; fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' }); await new Promise(r => setTimeout(r, 1200));
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), errors = [], outside = [];
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, acceptDownloads: true })).newPage(); page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => d.accept());
  page.on('request', q => { if (!/^https?:\/\/127\.0\.0\.1|^data:|^blob:/.test(q.url())) outside.push(q.url()); });
  const p = F.make({ player: 'Scott' }); p.rounds.forEach(r => { r.course = 'Lakeridge'; r.courseId = 'c-lake'; });
  await page.goto('http://127.0.0.1:' + PORT + '/');
  await page.evaluate(({ R, PAR }) => { localStorage.setItem('golfsg.player.v1', 'Scott'); localStorage.setItem('golfsg.nameasked.v1', '1'); localStorage.setItem('golfsg.rounds.v1', JSON.stringify(R));
    localStorage.setItem('golfsg.courses.v1', JSON.stringify([{ id: 'c-lake', name: 'Lakeridge', pars: PAR, tees: [{ name: 'Blue', yards: PAR.map(() => 0), rt: [{ g: 'M', rating: 72.1, slope: 131 }] }] }])); }, { R: p.rounds, PAR: F.PAR });
  await page.reload(); await page.waitForSelector('#tbplus'); await page.click('#navbtn'); await page.click('[data-act="history"]'); await page.click('#histlist [data-act="open"][data-id="rp0"]');
  await page.click('[data-act="pdf"][data-at="bottom"]'); await page.waitForSelector('#pdfname');
  assert.match(await page.textContent('#pdfname'), /^Golf-Round-\d{4}-\d\d-\d\d-Lakeridge-Scott\.pdf · 1 page$/); await (await page.$('#pdfsheet')).scrollIntoViewIfNeeded(); await page.screenshot({ path: OUT + '/app-round-pdf-ready.png' });
  const shared = await page.evaluate(async () => { let got = null; const os = navigator.share, oc = navigator.canShare; navigator.canShare = () => true; navigator.share = d => { got = { keys: Object.keys(d), type: d.files[0].type, size: d.files[0].size }; return Promise.resolve(); };
    document.querySelector('[data-act="pdfshare"]').click(); await new Promise(r => setTimeout(r, 300)); navigator.share = os; navigator.canShare = oc; return got; });
  assert.deepStrictEqual([shared.keys, shared.type], [['files'], 'application/pdf']); assert.ok(shared.size < 200000, 'size ' + shared.size);
  const L = await page.evaluate(async () => { const o = window.__golf.lastPdf; return { b: Array.from(new Uint8Array(await o.blob.arrayBuffer())), l: o.layout, S: (r => { const S = SG.summarize(r, r.baseline); return { strokes: S.strokes, fw: S.fwHit + '/' + S.fwTotal, gir: S.gir + '/' + S.girHoles }; })(window.__golf.rounds().find(r => r.id === 'rp0')) }; });
  const f = OUT + '/round-report.pdf'; fs.writeFileSync(f, Buffer.from(L.b)); const info = execSync('pdfinfo ' + f).toString(); assert.ok(/Page size:\s+612 x 792/.test(info)); assert.match(info, /Pages:\s+1\n/);
  const txt = execSync('pdftotext -layout ' + f + ' -').toString(); for (const s of ['Round report', 'Scott', 'Lakeridge', String(L.S.strokes), L.S.fw, L.S.gir, 'Strokes gained by area', 'your normal range', 'Tiger 5', 'Off the tee', 'Approach', 'Putting speed', 'Work on next', 'Course rating 72.1', 'slope 131', 'differential']) assert.ok(txt.includes(s), 'PDF has ' + s);
  assert.deepStrictEqual(L.l.text.filter(t => t.x1 > L.l.PW - L.l.M + 1.5 || t.x0 < L.l.M - 1.5 || t.y > L.l.PH - 10), [], 'all text inside the margins');
  if (process.env.SHOTS) execSync('pdftoppm -png -r 110 ' + f + ' ' + OUT + '/round');
  assert.deepStrictEqual(errors, []); assert.deepStrictEqual(outside, [], 'no outside requests'); await browser.close(); srv.kill(); console.log('PDF OK – 1 page, ' + shared.size + ' bytes');
})().catch(e => { console.error(e); process.exit(1); });

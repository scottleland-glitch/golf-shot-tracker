// v371: inside the iPhone app, links that open a new page go to Safari's in-app sheet (plugin openPage) – the app's own pages from app.strokewise.app.
// Run: node tests/native-links-focused.js
const { chromium } = require('playwright-core'); const { spawn } = require('child_process'); const assert = require('assert');
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', '8897', '--bind', '127.0.0.1'], { cwd: require('path').join(__dirname, '..'), stdio: 'ignore' }); await new Promise(r => setTimeout(r, 1000));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const errs = [];
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } }); p.on('pageerror', e => errs.push(String(e)));
    await p.addInitScript(() => { window.Capacitor = { isNativePlatform: () => true, registerPlugin: (n) => n === 'StrokewiseWatch' ? { openPage: (o) => { (window.__open = window.__open || []).push(o.url); return Promise.resolve({}); } } : null }; });
    await p.goto('http://127.0.0.1:8897/'); await p.addScriptTag({ url: '/native/native.js' }); await p.waitForTimeout(1500);
    await p.evaluate(() => { const d = document.createElement('div'); d.innerHTML = '<a id="t1" href="terms.html" target="_blank">T</a><a id="t2" href="https://www.golfcore.org/" target="_blank">G</a><a id="t3" href="help/Strokewise-Guide.pdf" target="_blank">P</a><a id="t4" href="mailto:x@y.z">M</a>'; (document.querySelector('.suwel-in') || document.body).appendChild(d); });
    for (const id of ['t1', 't2', 't3']) await p.evaluate((i) => document.getElementById(i).click(), id);
    const got = await p.evaluate(() => window.__open);
    assert.deepStrictEqual(got, ['https://app.strokewise.app/terms.html', 'https://www.golfcore.org/', 'https://app.strokewise.app/help/Strokewise-Guide.pdf']);
    assert.strictEqual(p.url(), 'http://127.0.0.1:8897/', 'app page not replaced');
    console.log('LINKS OK', got, errs.filter(e => !/Capacitor|Plugins/.test(e)));
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });

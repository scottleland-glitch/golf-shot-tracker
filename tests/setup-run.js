// v305: click through the first-run setup (setup.js) quickly – used by tests that start on a fresh phone.
// opts: { name, track: 'score'|'sg'|'full', code, hcp, keepTour } → resolves on Home (the tour is skipped unless keepTour);
// with a coach code it resolves when the ring is done (the Share with Coach sheet comes next).
async function runSetup(p, o) {
  await p.waitForSelector('#suwelcome'); await p.click('#sugo'); return rest(p, o);
}
async function rest(p, o) {
  o = o || {}; await p.waitForSelector('#suapple, #suname', { timeout: 5000 }); if (await p.$('#suapple')) await p.click('#sugo'); // sign-in: Not now
  await p.waitForSelector('#suname'); await p.fill('#suname', o.name || 'Sam'); if (o.hcp != null) await p.fill('#suhcp', String(o.hcp));
  if (o.code && !(await p.inputValue('#sucodein').catch(() => ''))) { if (!(await p.$('.sucode[open]'))) await p.click('.sucode summary'); await p.fill('#sucodein', o.code); }
  await p.click('#sugo'); await p.waitForSelector('#sutrackfull'); await p.click('#sutrack' + (o.track || 'full')); await p.click('#sugo');
  await p.waitForSelector('#susess'); await p.click('#sugo'); await p.waitForSelector('#subag'); await p.click('#suskipbag');
  if ((o.track || 'full') === 'full') { await p.waitForSelector('#suplan'); await p.click('#sugo'); }
  await p.waitForSelector('#subuild'); await p.waitForSelector('#subuild', { state: 'detached', timeout: 12000 });
  if (o.code) return;
  await p.waitForSelector('#home'); if (!o.keepTour) { await p.waitForSelector('#tour', { timeout: 4000 }).catch(() => {}); if (await p.$('#tourskip')) await p.click('#tourskip'); }
}
runSetup.rest = rest;
module.exports = { runSetup };

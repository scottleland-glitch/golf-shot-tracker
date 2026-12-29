// v352: the short reports (reports.js) – four pages for a round, three for a coach. Run: node tests/reports.test.js
// Every page is checked the way a reader would see it: nothing outside the margins, no two pieces of text on top of each other, the
// numbers add up, and the wording rules hold – for a full player, a new player, 9 holes, score only, no practice, no test, a busy month.
'use strict';
const test = require('node:test'), assert = require('assert'), R = require('../reports.js'), SG = require('../sg.js'), INSIGHTS = require('../insights.js'), PUTT = require('../putting.js'), MYGAME = require('../mygame.js'), SGTEST = require('../shortgame.js'), DRILLS = require('../drills.js'), F = require('./fixtures/report-player.js');
const NOW = Date.parse('2026-11-28T12:00:00'), DAY = 864e5, BASE = { SG, INSIGHTS, PUTT, who: 'Alex' }, words = P => P.ops.filter(o => o.k === 't').map(o => o.t), all = pages => pages.map(words).flat().join('\n');
const round = (r, history, x) => R.round(Object.assign({}, BASE, { round: r, history, bl: 'scm', recs: true }, x || {}));
const ctx = (p, x) => Object.assign({}, BASE, { MYGAME, SGTEST, DRILLS, bl: 'scm', rounds: p.rounds, logs: MYGAME.validPractice(p.logs), tests: SGTEST.validTests(F.tests(SGTEST, 'Alex', NOW)), plan: ['Lag putts: Putting speed control', 'Short putts: Start line / gate drill', 'Irons 100+: Distance control'] }, x || {});
function sound(pages, what) {
  pages.forEach((P, n) => {
    const at = what + ' page ' + (n + 1), B = P.ops.filter(o => o.k === 't').map(o => { const w = R.textWidth(o.t, o.s, o.b), x = o.x - (o.a === 'r' ? w : o.a === 'm' ? w / 2 : 0); return { t: o.t, x0: x, x1: x + w, y0: o.y - o.s * 0.72, y1: o.y + o.s * 0.12 }; });
    B.forEach(b => assert.ok(b.x0 >= R.M - 1 && b.x1 <= R.W - R.M + 1 && b.y0 > 20 && b.y1 < 1040, at + ': outside the page – ' + JSON.stringify(b)));
    B.forEach((a, i) => B.slice(i + 1).forEach(b => assert.ok(!(a.x0 < b.x1 - 1 && b.x0 < a.x1 - 1 && a.y0 < b.y1 - 0.5 && b.y0 < a.y1 - 0.5), at + ': "' + a.t + '" is on top of "' + b.t + '"')));
    P.ops.filter(o => o.k === 'r').forEach(o => assert.ok(o.x >= R.M - 1 && o.x + o.w <= R.W - R.M + 1 && o.y + o.h <= 1008, at + ': box outside the page'));
    P.ops.forEach(o => Object.keys(o).forEach(k => assert.ok(typeof o[k] !== 'number' || isFinite(o[k]), at + ': bad number in ' + JSON.stringify(o))));
    const t = words(P).join(' ').replace('edge, not past it', ''); assert.ok(!/undefined|NaN|null|slip|practis|green reading|\bpast\b|tiger/i.test(t), at + ': wording – ' + (/.{30}(undefined|NaN|null|slip|practis|green reading|\bpast\b).{30}/i.exec(t) || [t])[0]);
  });
}

test('round report: five pages that hold together over 40 made-up rounds', () => {
  for (let seed = 1; seed <= 10; seed++) { const p = F.make({ now: NOW, seed: seed * 97, rounds: 14 });
    for (let i = 0; i < 4; i++) { const pages = round(p.rounds[i], p.rounds.slice(i + 1), i % 2 ? { rating: { rating: 72.1, slope: 131 }, diff: 4.2 } : { recs: i === 2 ? false : true }); assert.strictEqual(pages.length, 5); sound(pages, 'seed ' + seed + ' round ' + i); } }
});
test('round report: the numbers are the app\'s own', () => {
  const p = F.make({ now: NOW }), r = p.rounds[0], S = SG.summarize(r, 'scm'), t = words(round(r, p.rounds.slice(1))[0]);
  for (const s of [String(S.strokes), S.fwHit + '/' + S.fwTotal, S.gir + '/' + S.girHoles, String(S.putts), 'Work on next', 'your normal range', 'Off the tee', 'Putting speed, 8\' and over']) assert.ok(t.includes(s), 'has ' + s);
});
test('round report: new player, 9 holes, score only, an unfinished round', () => {
  const p = F.make({ now: NOW }), r = p.rounds[1], nine = Object.assign({}, r, { holes: r.holes.slice(0, 9) }), so = Object.assign({}, r, { scoreOnly: true, holes: r.holes.map(h => ({ par: h.par, so: true, score: h.par + 1, putts: 2, finished: true, rows: [] })) });
  const part = Object.assign({}, r, { holes: r.holes.map((h, i) => i < 4 ? h : { par: h.par, rows: [{ loc: 'tee', dist: 400, dir: '', pen: false }] }) });
  const N = round(r, []); sound(N, 'new'); assert.match(all(N), /Still learning/); assert.ok(!/your normal range/.test(all(N)));
  sound(round(nine, p.rounds.slice(2)), 'nine'); const Q = round(so, p.rounds.slice(2)); sound(Q, 'score only'); assert.match(all(Q), /Score only/); sound(round(part, p.rounds.slice(2)), 'unfinished');
});
test('v374: the detail pages have every shot, and they add up to the round', () => {
  const p = F.make({ now: NOW }), r = p.rounds[0], S = SG.summarize(r, 'scm'), pages = round(r, p.rounds.slice(1)), [, t, a, b, c] = pages.map(P => words(P).join('\n'));
  for (const s of ['Every tee shot', 'Average drive', 'Fairways']) assert.ok(t.includes(s), s); assert.ok(!t.includes('Every approach'), 'v384: tee and approach on their own pages');
  for (const s of ['Every approach', 'Greens', 'Proximity to the pin', 'By distance']) assert.ok(a.includes(s), s);
  for (const s of ['Every chip and bunker shot', 'First putt on every hole', 'Putting, by distance', 'Speed by slope', 'Lags inside 3\'']) assert.ok(b.includes(s), s);
  for (const s of ['Best shots', 'Costliest shots', 'Every shot', 'Par 3s', 'Back 9']) assert.ok(c.includes(s), s);
  assert.strictEqual(pages[4].ops.filter(o => o.k === 'r').length, S.holes.reduce((t, h) => t + h.shots.length, 0), 'one box a shot');
  const nine = Object.assign({}, r, { back: true, holes: r.holes.slice(9) }); assert.ok(words(round(nine, [])[4]).includes('18'), 'a back nine keeps its hole numbers');
  const so = Object.assign({}, r, { scoreOnly: true, holes: r.holes.map(h => ({ par: h.par, so: true, score: h.par + 1, putts: 2, finished: true, rows: [] })) }); assert.strictEqual(round(so, []).length, 1, 'score only: one page');
});
test('v384: no direction counts on the maps; the speed panels name each range\'s own target', () => {
  const p = F.make({ now: NOW }), pages = round(p.rounds[0], p.rounds.slice(1)), one = words(pages[0]); assert.ok(!one.some(t => /^\d+ (left|right|short|long|no side)$/.test(t)), 'corner counts are gone');
  const four = words(pages[3]); assert.ok(four.some(t => /^Around the green (and bunker )?(lost|gained|was)[^P]*$/.test(t)) && four.some(t => /^Putting (lost|gained|was)/.test(t)), 'v385: one title a line'); for (const t of ['Target: up to 12 in long', 'Target: up to 18 in long', 'Target: 1\' short to 2\' long', 'Target: within 3\'']) assert.ok(four.includes(t), t); assert.ok(!pages[3].ops.some(o => o.k === 't' && o.s === 12 && /^\d+' (short|long)$/.test(o.t)), 'no scale numbers that read like a limit');
});
test('coach report: three pages – playing, short game and putting, training', () => {
  const X = ctx(F.make({ now: NOW })), L = R.periods(X, NOW); assert.deepStrictEqual(L.map(p => p.id), ['2026-11', '2026-10', '2026-09', '2026-08', '3m']);
  L.forEach(p => { const pages = R.coach(X, p); assert.strictEqual(pages.length, 3); sound(pages, p.id); });
  const [a, s2, b] = R.coach(X, L[0]).map(P => words(P).join('\n'));
  for (const s of ['For the next lesson', 'Strokes gained a round', 'Approach, by distance', 'change', 'My Game', 'Irons 100+', 'Lag putts', 'Proximity to the pin', '30–60 yd', '60–100 yd', '100 yd +']) assert.ok(a.includes(s), 'playing has ' + s);
  for (const s of ['Speed by slope', 'Uphill', 'Flat', 'Downhill', '4–8\'', '16–29\'', 'Chips', 'Chip proximity', '10–20 yd', 'Bunker', 'Made from 3–5\'', 'Putting tempo', 'Short game test', 'Scratch men']) assert.ok(s2.includes(s), 'short game page has ' + s);
  assert.ok(!/Chip proximity|Short game test|Speed by slope/.test(a + b), 'short game and putting are on their own page');
  for (const s of ['Practice by week', 'Lost vs practiced', 'What was practiced', 'Gate drill, medium', 'Homework and plan', 'Practice plan now']) assert.ok(b.includes(s), 'training has ' + s);
  assert.match(b, /Since the Nov 1[01] lesson/);
});
test('coach report: the by-distance numbers add up to the areas', () => {
  const X = ctx(F.make({ now: NOW })), Ss = X.rounds.slice(0, 5).map(r => SG.summarize(r, 'scm')), D = R.byDist(Ss), tot = k => Ss.reduce((t, S) => t + S.cats[k].sg, 0);
  assert.ok(Math.abs(D.pt.reduce((t, x) => t + x.sg, 0) - tot('putting')) < 1e-6, 'putting'); assert.ok(Math.abs(D.ap.reduce((t, x) => t + x.sg, 0) - tot('approach')) < 1e-6, 'approach');
});
test('proximity: three distances, feet, the same spots for the benchmark; lay-ups, punch-outs and penalties left out', () => {
  const s = (dist, end, x) => Object.assign({ cat: 'approach', start: { lie: 'fairway', dist }, end }, x || {}), S = { holes: [{ done: true, shots: [s(40, { lie: 'green', dist: 10 }), s(59, { lie: 'rough', dist: 10 }), s(60, { lie: 'holed', dist: 0 }), s(100, { lie: 'green', dist: 30 }), s(210, { lie: 'fairway', dist: 80 }), s(150, { lie: 'green', dist: 24 }), s(150, { lie: 'green', dist: 24 }, { penStrokes: 1 }), s(80, { lie: 'green', dist: 5 }, { layup: true })] }] };
  assert.deepStrictEqual(R.proximity([S], SG, 'scm', () => 20).map(q => [q.shots, q.ft, q.par]), [[2, 20, 20], [1, 0, 20], [2, 27, 20]]);
  const p = F.make({ now: NOW }), real = R.proximity(p.rounds.slice(0, 5).map(r => SG.summarize(r, 'scm')), SG, 'scm', INSIGHTS.parLeaveFt); real.forEach(q => assert.ok(q.shots > 0 && q.par > 5 && q.par < 80, JSON.stringify(q)));
});
test('chip proximity: average distance left by distance, with strokes gained; penalties left out, off the green counts 3 ft a yard', () => {
  const s = (cat, dist, end, x) => Object.assign({ cat, sg: 0.1, start: { lie: 'rough', dist }, end }, x || {}), g = d => ({ lie: 'green', dist: d }), S = { holes: [{ done: true, shots: [s('short', 8, g(4)), s('short', 10, { lie: 'holed', dist: 0 }), s('short', 11, g(6)), s('short', 20, { lie: 'rough', dist: 4 }), s('short', 25, g(9), { penStrokes: 1 }), s('bunker', 15, g(12)), s('short', 9, g(50), { layup: true })] }] };
  assert.deepStrictEqual(R.aroundGreen([S], SG, 'scm', () => 7).map(q => [q.shots, q.left, q.ft, q.par]), [[2, 2, 2, 7], [2, 2, 9, 7], [1, 0, null, null], [1, 1, 12, 7]]);
  const p = F.make({ now: NOW }), real = R.aroundGreen(p.rounds.slice(0, 5).map(r => SG.summarize(r, 'scm')), SG, 'scm', INSIGHTS.parLeaveFt); real.forEach(q => assert.ok(q.left > 0 && q.par > 2 && q.par < 25, JSON.stringify(q)));
});
test('coach report: holds together for 24 players, and when things are missing', () => {
  for (let s = 1; s <= 24; s++) { const X = ctx(F.make({ now: NOW, seed: s * 131, rounds: 4 + s })); R.periods(X, NOW).forEach(p => { sound(R.coach(X, p), 'seed ' + s + ' ' + p.id); sound(R.coach(Object.assign({}, X, { college: true }), p), 'college ' + s + ' ' + p.id); }); }
  const p = F.make({ now: NOW }), go = (x, w) => { const X = ctx(p, x); R.periods(X, NOW).forEach(q => sound(R.coach(X, q), w + ' ' + q.id)); };
  go({ tests: [] }, 'no test'); go({ logs: [] }, 'no practice'); go({ rounds: [] }, 'no rounds'); go({ rounds: p.rounds.slice(0, 1) }, 'one round'); go({ plan: null }, 'no plan');
  go({ rounds: [], logs: [] }, 'only tests'); assert.deepStrictEqual(R.periods(ctx(p, { rounds: [], logs: [], tests: [] }), NOW), []);
  const busy = []; for (let i = 0; i < 26; i++) busy.push(Object.assign({}, p.rounds[i % 16], { id: 'b' + i, date: new Date(NOW - i * DAY).toISOString(), course: 'The Very Long Name Golf and Country Club' })); go({ rounds: busy }, 'busy month');
});
test('college copy: two pages of results, no practice', () => {
  const X = ctx(F.make({ now: NOW }), { college: true }), pages = R.coach(X, R.periods(X, NOW)[4]), t = all(pages); assert.strictEqual(pages.length, 2);
  assert.ok(/Player report/.test(t) && /Short game test/.test(t) && /Greens/.test(t)); assert.ok(!/For the next lesson|Homework|of practice|Practice by|lesson/.test(t));
});
test('which month it opens on', () => {
  const X = ctx(F.make({ now: NOW })); assert.strictEqual(R.defaultPeriod(R.periods(X, NOW), NOW).id, '2026-11');
  const e = Date.parse('2026-12-03T12:00:00'), Y = Object.assign({}, X, { rounds: X.rounds.concat([Object.assign({}, X.rounds[0], { id: 'x', date: '2026-12-02T12:00:00Z' })]) }); assert.strictEqual(R.defaultPeriod(R.periods(Y, e), e).id, '2026-11', 'the first week of a month opens on the month before');
});
test('v391: every fairway tee shot counted is on the picture, layups as open circles', () => {
  for (let seed = 1; seed <= 12; seed++) { const p = F.make({ now: NOW, seed: seed * 53 }), r = JSON.parse(JSON.stringify(p.rounds[0])), tees = r.holes.filter(h => h.par > 3); [1, 4, 8].forEach(i => { tees[i].rows[0].layup = true; });
    const S = SG.summarize(r, 'scm'), pages = round(r, p.rounds.slice(1)); sound(pages, 'layups ' + seed); assert.strictEqual(S.teeMap.filter(m => m.layup).length, 3);
    [[pages[0], 4.5, o => o.x < R.M + 230], [pages[1], 9.5, () => true]].forEach(([P, rad, inPic]) => { const ends = P.ops.filter(o => o.r === rad && inPic(o) && o.x != null);
      assert.strictEqual(ends.length, S.fwTotal, 'a dot a tee shot'); ends.forEach((a, i) => ends.slice(i + 1).forEach(b => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > rad, 'no dot hides another'))); });
    for (const P of pages.slice(0, 2)) assert.ok(['fairway', 'miss', 'layup'].every(w => words(P).includes(w)) && !words(P).includes('penalty'), 'the key names what is drawn'); }
});
test('v393: a tee penalty is a ball with the word and +1 – OB, hazard, lost, drop', () => {
  for (let seed = 1; seed <= 60; seed++) { const p = F.make({ now: NOW, seed: seed * 71 }), r = JSON.parse(JSON.stringify(p.rounds[0])), miss = r.holes.filter(h => h.par > 3 && h.rows[1].loc === 'rough').slice(0, 4); assert.ok(miss.length);
    const W = ['drop +1', 'OB +1', 'hazard +1', 'lost +1'].slice(0, miss.length); miss.forEach((h, i) => { const q = h.rows[1]; if (i === 0) q.pen = true; if (i === 1) q.loc = 'ob'; if (i === 2) { q.loc = 'hazard'; if (seed % 2) q.retee = true; else q.pen = true; } if (i === 3) { q.loc = 'ob'; q.lost = true; } });
    if (seed % 2) miss[0].rows[0].layup = true; if (seed % 3 === 0) miss[0].rows[1].dir = '';
    const S = SG.summarize(r, 'scm'), pages = round(r, p.rounds.slice(1)); sound(pages, 'pen ' + seed);
    [[pages[0], 4.5, o => o.x < R.M + 230], [pages[1], 9.5, () => true]].forEach(([P, rad, inPic]) => { W.forEach(w => assert.strictEqual(words(P).filter(t => t === w).length, 1, w));
      const D = P.ops.filter(o => o.r === rad && o.x != null && inPic(o)); assert.strictEqual(D.length, S.fwTotal, 'a ball a tee shot');
      P.ops.filter(o => o.k === 't' && W.includes(o.t)).forEach(o => { const w = R.textWidth(o.t, o.s, o.b), x = o.x - (o.a === 'r' ? w : o.a === 'm' ? w / 2 : 0); D.forEach(d => assert.ok(d.x + rad <= x || d.x - rad >= x + w || d.y + rad <= o.y - o.s * 0.72 || d.y - rad >= o.y, 'seed ' + seed + ': a ball covers "' + o.t + '"')); }); }); }
});

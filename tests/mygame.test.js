// v141 My Game engine (mygame.js). Run: node --test tests/mygame.test.js
const test = require('node:test'), assert = require('assert');
const SG = require('../sg.js'), M = require('../mygame.js'), ARC = require('./fixtures/arcade-78.js');
const NOW = Date.parse('2026-11-07T20:00:00Z'), day = 864e5;
const at = (id, daysAgo, extra) => Object.assign(ARC.round(), { id, date: new Date(NOW - daysAgo * day).toISOString() }, extra || {});
// chip it close: every chip from 30 yd and in finishes 3 ft away and the putt goes in
function chipBetter(r) { r.holes.forEach((h) => { const rows = h.rows, k = rows.findIndex((x) => x.loc === 'green' || x.loc === 'holed');
  if (k > 1 && rows[k - 1].dist <= 30) h.rows = rows.slice(0, k).concat([{ dist: 3, loc: 'holed', dir: '', pen: false }]); }); return r; }

test('the six spokes split every shot once and add up to total strokes gained', () => {
  const r = ARC.round(), S = SG.summarize(r, 'pga'), sh = M.shape([r], SG, 'pga');
  assert.deepStrictEqual(sh.spokes.map((s) => s.k), ['drive', 'irons', 'wedges', 'chip', 'bunker', 'lag', 'short']); // v157: + Bunker
  const n = sh.spokes.reduce((t, s) => t + s.n, 0), cats = Object.values(S.cats).reduce((t, c) => t + c.n, 0);
  assert.strictEqual(n, cats, 'every shot counted once');
  assert.ok(Math.abs(sh.spokes.reduce((t, s) => t + s.value, 0) - S.sgTotal) < 1e-9, 'adds up to the total');
  assert.ok(sh.spokes.every((s) => !s.solid), 'one round: every spoke still learning');
  assert.strictEqual(sh.tiles.score, 78); assert.strictEqual(Math.round(sh.tiles.putts), 31);
});

test('v185 time frames: compared with your usual (the 20 rounds before, at least 3); the year with the year before; all time with nothing', () => {
  const rs = [at('a', 2), at('b', 20), at('c', 40), at('d', 75), at('e', 200), at('f', 500)];
  const n = (id) => { const D = M.build(rs, SG, { period: id, now: NOW }); return [D.cur.rounds, D.prev ? D.prev.rounds : null]; };
  assert.deepStrictEqual(n('30d'), [2, 4], 'the 4 rounds before the 30 days');
  assert.deepStrictEqual(n('3m'), [4, null], 'only 2 rounds before: too few for a usual');
  const D = M.build(rs, SG, { period: '30d', now: NOW }); assert.strictEqual(D.prevName, 'your usual'); assert.strictEqual(D.prevLabel, 'Your usual (4 rounds before)');
  const many = Array.from({ length: 30 }, (_, i) => at('m' + i, 35 + i * 3)).concat([at('x', 1)]);
  assert.deepStrictEqual(M.build(many, SG, { period: '30d', now: NOW }).prev.rounds, 20, 'at most 20');
  const R1 = M.build(many, SG, { period: M.roundPeriod(1, many), now: NOW });
  assert.deepStrictEqual([R1.cur.rounds, R1.prev.rounds], [1, 20], 'last round vs the 20 before');
  assert.ok(R1.cur.spokes.filter((s) => s.value != null).every((s) => s.solid), 'a round view describes the round: no "learning"');
  assert.ok(R1.know.spokes.some((s) => s.solid), 'how well it knows the game comes from all the rounds');
  assert.notStrictEqual(R1.headline, 'Still learning your game');
  assert.deepStrictEqual(n('1y'), [5, 1]);
  assert.deepStrictEqual(n('all'), [6, null]);
});

test('headline: a skill that got better than the period before', () => {
  const rs = [chipBetter(at('a', 3)), chipBetter(at('b', 10)), chipBetter(at('c', 20)), at('d', 35), at('e', 45), at('f', 55)];
  const D = M.build(rs, SG, { period: '30d', now: NOW, baseline: 'scm' });
  assert.strictEqual(D.headline, 'Chipping is improving');
  assert.match(D.lede, /^Chipping is \d\.\d strokes a round better than your usual\.$/);
  assert.ok(D.cur.spokes.find((s) => s.k === 'chip').solid, '3 rounds of chips: solid');
  assert.ok(!D.cur.spokes.find((s) => s.k === 'lag').solid, 'chipping close leaves few long putts: lag still learning');
});

test('headline without a period before: what costs the most, and the strongest skill', () => {
  const D = M.build([at('a', 3), at('b', 10)], SG, { period: 'all', now: NOW });
  assert.strictEqual(D.headline, 'Irons 100+ costs you the most');
  assert.match(D.lede, /^-\d\.\d strokes a round against the PGA Tour average\. Strongest: short putts \(\+0\.\d\)\.$/);
  assert.strictEqual(M.build([], SG, { period: '30d', now: NOW }).headline, 'Still learning your game');
});

test('chart: further out is better, the benchmark sits on the dashed ring, learning spokes are hollow', () => {
  const sp = M.SPOKES[1];
  assert.ok(Math.abs(M.radius(sp, 0, 100) - 100 * M.RING) < 1e-9);
  assert.ok(M.radius(sp, 1, 100) > M.radius(sp, 0, 100) && M.radius(sp, -2, 100) < M.radius(sp, 0, 100));
  const svg = M.radarSVG(M.shape([ARC.round()], SG, 'pga'), null, {});
  assert.match(svg, /class="rbench"/); assert.match(svg, /class="rcur"/); assert.doesNotMatch(svg, /class="rprev"/);
  assert.strictEqual((svg.match(/class="rlearn"/g) || []).length, M.shape([ARC.round()], SG, 'pga').spokes.filter((s) => s.n).length, 'a gold learning ring on every spoke with shots (v157: this round has no bunker shots)');
  assert.match(svg, />learning</);
  const sh1 = M.shape([ARC.round()], SG, 'pga'); assert.ok(sh1.spokes.every((s) => s.conf >= 0 && s.conf < 1 && !s.strong) && sh1.spokes.filter((s) => s.n).every((s) => s.conf > 0), 'one round: some confidence where there are shots, none strong');
});

test('practice: minutes per skill and focus, sessions by day, the period before', () => {
  const d = (n) => new Date(NOW - n * day).toISOString().slice(0, 10) + 'T12:00:00';
  const L = [
    { id: 'a', date: d(2), player: 'Scott', spoke: 'chip', focus: 'Green-side chipping', min: 30 },
    { id: 'b', date: d(2), player: 'Scott', spoke: 'lag', focus: 'Lag putting', min: 20 },
    { id: 'c', date: d(2), player: 'Scott', spoke: 'lag', focus: 'Putting speed control', min: 10 },
    { id: 'd', date: d(40), player: 'Scott', spoke: 'drive', focus: 'Driver', min: 45 },
    { id: 'bad', date: 'x', spoke: 'chip', min: 5 }, { id: 'bad2', date: d(1), spoke: 'nope', min: 5 } ];
  const P = M.practiceBuild(L, { period: '30d', now: NOW });
  assert.strictEqual(P.cur.total, 60); assert.strictEqual(P.cur.sessions, 1);
  assert.strictEqual(P.headline, '1 h in 1 session');
  assert.strictEqual(P.lede, 'Most time: chipping (50%). 45 min in the previous 30 days.');
  assert.deepStrictEqual(P.cur.spokes.find((s) => s.k === 'lag').focus, { 'Lag putting': 20, 'Putting speed control': 10 });
  assert.strictEqual(M.validPractice(L).length, 4, 'bad entries dropped');
  assert.match(M.practiceSVG(P.cur, P.prev), /class="pcur"/);
});

test('practice merges by id and rides along in backups', () => {
  const e = (id) => ({ id, date: '2026-11-05T12:00:00', player: 'Scott', spoke: 'chip', focus: 'Pitching', min: 15 });
  const m = M.mergePractice([e('a')], [e('a'), e('b')]);
  assert.strictEqual(m.added, 1); assert.deepStrictEqual(m.practice.map((x) => x.id), ['a', 'b']);
  const back = SG.parseBackup(JSON.stringify(SG.makeBackup([], null, 'Scott', [], null, null, [e('a')])));
  assert.ok(!back.error); assert.strictEqual(back.practice.length, 1, 'a practice-only backup restores');
  assert.strictEqual(SG.makeBackup([], null, 'Scott').practice, undefined, 'no practice key when there is none');
});

test('strokes lost vs practice time names the biggest gap', () => {
  const game = { spokes: [{ value: 0.2 }, { value: -3 }, { value: -1 }, { value: 0.1 }, { value: 0 }, { value: 0.3 }] };
  const prac = M.practiceShape([{ id: 'a', date: '2026-11-05T12:00:00', spoke: 'chip', min: 30 }, { id: 'b', date: '2026-11-05T12:00:00', spoke: 'lag', min: 30 }], [0, Infinity]);
  const V = M.practiceVsGame(game, prac);
  assert.strictEqual(V.headline, 'Practice more irons 100+');
  assert.strictEqual(V.lede, 'Irons 100+ is 75% of your lost strokes but 0% of your practice.');
  assert.strictEqual(M.practiceVsGame(game, M.practiceShape([], [0, Infinity])), null, 'no practice: no card');
});

test('Log this drill points each Work on next at a practice focus', () => {
  assert.deepStrictEqual(M.drillFocus({ id: 'puttspeed', area: 'putting' }), { spoke: 'lag', focus: 'Putting speed control' });
  assert.deepStrictEqual(M.drillFocus({ id: 'chips', area: 'short', title: 'Chip distance control' }), { spoke: 'chip', focus: 'Green-side chipping' });
  assert.deepStrictEqual(M.drillFocus({ id: 'bunker', area: 'bunker', title: 'Getting out of greenside bunkers' }), { spoke: 'bunker', focus: 'Bunker shots' }); // v157
  assert.deepStrictEqual(M.drillFocus({ id: 'area', area: 'approach' }), { spoke: 'irons', focus: 'Distance control' });
  assert.deepStrictEqual(M.drillFocus({ id: 'teeside', area: 'tee' }), { spoke: 'drive', focus: 'Mechanics' });
  ['drive', 'irons', 'wedges'].forEach((k) => assert.deepStrictEqual(M.FOCUS[k], ['Distance control', 'Mechanics'], 'club practice: ' + k));
  Object.values(M.FOCUS).forEach((list) => assert.ok(list.length >= 2));
  ['puttspeed', 'lag', 'puttline', 'wedges', 'irondepth', 'ironline', 'teepen', 'teeside'].forEach((id) => { const x = M.drillFocus({ id }); assert.ok(M.FOCUS[x.spoke].includes(x.focus), id); });
});

// v155 practice level: a 42-day decaying average in minutes a week, measured against the benchmark group's practice
test('practice level builds slowly, fades, and is measured against the benchmark', () => {
  const at = new Date(2026, 10, 7, 20).getTime();
  const ld = (n) => { const x = new Date(at - n * day); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0') + 'T12:00:00'; };
  // one 45-minute wedge session does not fill the chart
  const one = M.practiceLevel([{ id: 'a', date: ld(0), spoke: 'wedges', min: 45 }], at, M.TAU, 'd1w').spokes.find((s) => s.k === 'wedges');
  assert.ok(one.wk > 7 && one.wk < 8, '45 min ≈ 7.5 min a week of level: ' + one.wk); assert.ok(one.frac < 0.05);
  // D1 wedge target = 20 h × 14%
  assert.strictEqual(Math.round(one.target), 168);
  // practising at the target every day for 3 months gets close (~88%); 6 weeks ~63%
  const steady = (days) => Array.from({ length: days }, (_, i) => ({ id: 'w' + i, date: ld(i), spoke: 'wedges', min: 168 / 7 }));
  const f90 = M.practiceLevel(steady(90), at, M.TAU, 'd1w').spokes.find((s) => s.k === 'wedges').frac;
  const f42 = M.practiceLevel(steady(42), at, M.TAU, 'd1w').spokes.find((s) => s.k === 'wedges').frac;
  assert.ok(f90 > 0.86 && f90 < 0.9, '3 months ≈ 88%: ' + f90); assert.ok(f42 > 0.61 && f42 < 0.65, '6 weeks ≈ 63%: ' + f42);
  // stop for 4 weeks: about half is left
  const later = M.practiceLevel(steady(90), at + 29 * day, M.TAU, 'd1w').spokes.find((s) => s.k === 'wedges').frac;
  assert.ok(Math.abs(later / f90 - 0.5) < 0.03, 'halves in ~29 days: ' + later / f90);
  // benchmark follows the baseline; unknown falls back to PGA Tour
  assert.strictEqual(M.practiceBench('scw').h, 7); assert.strictEqual(M.practiceBench('nope').id, 'pga');
  const T = M.practiceLevelText([{ id: 'a', date: ld(0), spoke: 'wedges', min: 45 }], { now: at, bl: 'd1w', period: '3m' });
  assert.strictEqual(T.headline, 'Practice level: 7 min a week');
  assert.strictEqual(T.lede, 'D1 college women average about 20 h a week – you are at 1% of that.');
  assert.match(T.trend, /building it up/);
  assert.match(M.practiceLevelSVG(T.level, T.prev), /class="pbench"/);
  assert.strictEqual(M.practiceLevelText([], { now: at, bl: 'd1w' }).headline, 'No practice level yet');
});

// ---------- v162 Playing: practice vs tournament rounds ----------
test('v162 playing: holes per round type fill the bars, 9 holes = half a round, last period kept for the marker', () => {
  const nine = (r) => { r.holes = r.holes.slice(0, 9); return r; };
  const rs = [at('p1', 3, { play: 'practice' }), nine(at('p2', 8, { play: 'practice' })), at('t1', 12, { play: 'tournament' }), at('u1', 5), at('p0', 40, { play: 'practice' }), at('t0', 50, { play: 'tournament' })];
  const P = M.playingBuild(rs, SG, { period: '30d', now: NOW });
  const row = (k) => P.rows.find((x) => x.k === k);
  assert.strictEqual(row('practice').holes, 27); assert.strictEqual(row('practice').text, '1½ rounds · 27 holes');
  assert.strictEqual(row('tournament').holes, 18); assert.strictEqual(row('tournament').text, '1 round · 18 holes');
  assert.deepStrictEqual(P.untagged, { holes: 18, rounds: 1 }, 'older untagged rounds are counted apart, not guessed');
  assert.strictEqual(row('practice').prevHoles, 18); assert.strictEqual(row('tournament').prevHoles, 18);
  assert.strictEqual(row('practice').frac, 1, 'the busiest bar is full'); assert.ok(Math.abs(row('tournament').frac - 18 / 27) < 1e-9);
  assert.strictEqual(P.headline, '2½ rounds · 45 holes played'); assert.match(P.lede, /^40% of it in tournaments\. 36 holes in the previous 30 days\.$/);
  assert.strictEqual(M.playOf({ play: 'junk' }), '');
  const E = M.playingBuild([], SG, { period: '30d', now: NOW }); assert.strictEqual(E.headline, 'No tagged rounds yet'); assert.strictEqual(E.prev, null);
});
test('v162 tournament vs practice: per-18 score and SG by area, worst area named, needs 2 of each', () => {
  const worsePutting = (r) => { r.holes.forEach((h) => { const k = h.rows.findIndex((x) => x.loc === 'holed'); if (k > 0) h.rows.splice(k, 0, { dist: 4, loc: 'green', dir: '', pen: false }); }); return r; };
  let C = M.kindCompare([at('p1', 3, { play: 'practice' }), at('t1', 4, { play: 'tournament' })], SG, { baseline: 'pga' });
  assert.strictEqual(C.ready, false); assert.match(C.lede, /at least 2 tagged rounds of each to compare – you have 1 practice and 1 tournament/);
  const rs = [at('p1', 3, { play: 'practice' }), at('p2', 6, { play: 'practice' }), worsePutting(at('t1', 4, { play: 'tournament' })), worsePutting(at('t2', 9, { play: 'tournament' }))];
  C = M.kindCompare(rs, SG, { baseline: 'pga' });
  assert.strictEqual(C.ready, true); assert.strictEqual(C.early, true);
  const holedRows = ARC.round().holes.filter((h) => h.rows.some((x) => x.loc === 'holed')).length;
  assert.ok(Math.abs(C.tournament.score - C.practice.score - holedRows) < 1e-9, 'one extra putt per holed-out hole');
  const put = C.rows.find((x) => x.k === 'putting'); assert.ok(put.diff < -0.3); assert.strictEqual(C.worst, 'putting');
  assert.ok(Math.abs(C.rows.find((x) => x.k === 'tee').diff) < 1e-9, 'tee shots unchanged');
  assert.match(C.headline, /^Tournament rounds average \d+\.\d higher$/); assert.match(C.lede, /biggest drop is putting/);
  const sumCats = C.rows.reduce((a, x) => a + x.tournament, 0); assert.ok(Math.abs(sumCats - C.tournament.sg) < 1e-6, 'areas add up to the total');
});

test('v164 season histogram: last 12 months by month and type, benchmark only when asked, year before kept', () => {
  const nine = (r) => { r.holes = r.holes.slice(0, 9); return r; };
  const now = Date.parse('2026-11-15T20:00:00Z'), on = (id, ymd, play) => Object.assign(ARC.round(), { id, date: ymd + 'T18:00:00Z' }, play ? { play } : {});
  const rs = [on('a', '2026-11-03', 'tournament'), nine(on('b', '2026-11-05', 'practice')), on('c', '2026-10-10', 'tournament'), on('d', '2025-12-02'), on('e', '2025-11-20', 'tournament'), on('f', '2025-10-01', 'practice')];
  let S = M.seasonBuild(rs, SG, { now, baseline: 'd1w' });
  assert.strictEqual(S.months.length, 12); assert.deepStrictEqual([S.months[0].label, S.months[11].label], ['Dec', 'Nov']);
  const nov = S.months[11]; assert.deepStrictEqual([nov.tournament, nov.practice, nov.prev], [1, 0.5, 1], 'Nov: 1 tournament, ½ practice, last Nov 1');
  assert.strictEqual(S.months[10].prev, 1, 'last Oct'); assert.strictEqual(S.months[0].untagged, 1);
  assert.strictEqual(S.headline, '3½ rounds in the last 12 months'); assert.strictEqual(S.withBench, false); assert.doesNotMatch(S.lede + S.month, /college/);
  S = M.seasonBuild(rs, SG, { now, baseline: 'd1w', bench: true });
  assert.match(S.lede, /D1 college women play about 20 tournament rounds a year/); assert.ok(Math.abs(S.months.reduce((a, x) => a + x.bench, 0) - 19.5) < 1e-9);
  ['pga', 'lpga', 'd1m', 'd1w', 'scm', 'scw'].forEach((b) => { const B = M.SEASON_BENCH[b]; assert.strictEqual(B.months.length, 12);
    assert.ok(Math.abs(B.months.reduce((a, x) => a + x, 0) - B.perYear) < 1e-9, b + ' months add up to the year'); });
  assert.ok(M.SEASON_BENCH.d1w.months[0] === 0 && M.SEASON_BENCH.d1w.months[5] === 0, 'college: no events in January or June');
});

test('v176: last 2 / 3 / 4 rounds – the newest N finished rounds, and the N before them', () => {
  const M = require('../mygame.js'), d = (n) => new Date(Date.UTC(2026, 10, 10) - n * 86400000).toISOString();
  const R = [1, 2, 3, 10, 11, 12, 40].map((n, i) => ({ id: 'r' + i, date: d(n) }));
  const P = M.roundPeriod(3, R), W = M.windows(P);
  const inW = (w) => R.filter((r) => { const t = Date.parse(r.date); return t >= w[0] && t < w[1]; }).map((r) => r.id);
  assert.deepStrictEqual(inW(W.cur), ['r0', 'r1', 'r2']); assert.deepStrictEqual(inW(W.prev), ['r3', 'r4', 'r5']);
  assert.strictEqual(P.name, 'Last 3 rounds'); assert.strictEqual(M.period(P), P, 'a period object passes straight through');
  assert.strictEqual(M.windows(M.roundPeriod(4, R.slice(0, 3))).prev, null, 'fewer rounds than N: no earlier window');
});

test('v184 weekly play + practice: rounds as hours (18 holes = 5 h), Monday weeks, ratio over the last 12 weeks', () => {
  const nine = (r) => { r.holes = r.holes.slice(0, 9); return r; };
  const now = Date.parse('2026-11-12T20:00:00'), on = (id, ymd, play) => Object.assign(ARC.round(), { id, date: ymd + 'T10:00:00' }, play ? { play } : {}); // Thu 12 Nov
  const rs = [on('a', '2026-11-09', 'tournament'), nine(on('b', '2026-11-11', 'practice')), on('c', '2026-11-08'), on('old', '2024-01-01', 'practice')];
  const logs = [{ date: '2026-11-10', min: 90 }, { date: '2026-11-02', min: 60 }, { date: '2026-11-15', min: 30 }];
  const S = M.playWeeksBuild(rs, logs, SG, { now, baseline: 'd1w' }), W = S.weeks, wk = W[W.length - 1], prev = W[W.length - 2];
  assert.strictEqual(new Date(wk.start).getDay(), 1, 'weeks start on Monday'); assert.strictEqual(W.length, 104, 'two years back at most');
  assert.deepStrictEqual([wk.tournament, wk.practice, wk.untagged, wk.prac, wk.rounds], [5, 2.5, 0, 1.5, 1.5], 'this week: 1 round + 9 holes, 1½ h practice (future log ignored)');
  assert.deepStrictEqual([prev.untagged, prev.prac], [5, 1], 'Sun 8 Nov belongs to the week before');
  assert.strictEqual(S.headline, '0.2 h of practice for every hour on the course'); assert.strictEqual(S.lede, 'Last 12 weeks: 12½ h on the course (2½ rounds) and 2½ h of practice.');
  assert.match(S.weekText(wk), /^This week: 7½ h on the course \(1½ rounds\) · 1½ h practice\.$/);
  assert.strictEqual(M.playWeeksBuild([], [], SG, { now }).weeks.length, 16, 'at least 16 weeks'); assert.strictEqual(M.playWeeksBuild([], [], SG, { now }).headline, 'Nothing played or practised in the last 12 weeks');
  const B = M.playWeeksBuild([], [], SG, { now, baseline: 'd1w', bench: true }); assert.ok(B.weeks.some((w) => w.bench > 0)); assert.match(B.lede, /D1 college women spend about/);
});

// v210 (Scott): the practice level starts from "your typical week" – a few logged sessions no longer read as a tiny level
test('practice level: the typical week counts until you entered it, then hands over to real logs over 4 weeks', () => {
  const d = (n) => new Date(NOW - n * day).toISOString().slice(0, 10);
  const logs = [[60, 'lag', 150], [30, 'irons', 150], [5, 'short', 120], [3, 'wedges', 120], [1, 'lag', 120]].map((x, i) => ({ id: 'p' + i, date: d(x[0]), spoke: x[1], min: x[2] }));
  const lvl = (typ) => M.practiceLevelText(logs, { bl: 'd1w', now: NOW, typical: typ }).level.wk;
  const none = lvl(null), six = lvl({ weekMin: 360, set: d(2) });
  assert.ok(none < 90, 'logs alone, built up slowly: ' + none);
  assert.ok(six > 330 && six < 420, '6 h typical + this week: ' + six);
  assert.ok(lvl({ weekMin: 360, set: d(30) }) < six && lvl({ weekMin: 360, set: d(60) }) < lvl({ weekMin: 360, set: d(30) }), 'hands over as real logs take over');
  assert.ok(Math.abs(M.practiceLevelText([], { bl: 'd1w', now: NOW, typical: { weekMin: 360, set: d(0) } }).level.wk - 360) < 5, 'no logs yet: your typical week');
  assert.strictEqual(lvl({ weekMin: 0, skipped: true, set: d(2) }), none, 'skipped: logs only');
  // anything logged in the 8 weeks before you set it isn't counted twice
  const A = M.practiceLevelText([{ id: 'x', date: d(20), spoke: 'lag', min: 480 }], { bl: 'd1w', now: NOW, typical: { weekMin: 60, set: d(2) } }).level.wk;
  const B = M.practiceLevelText([{ id: 'x', date: d(20), spoke: 'lag', min: 480 }], { bl: 'd1w', now: NOW }).level.wk;
  assert.ok(A - B < 0.2 * 60 + 1, 'typical 1 h/wk already covered by 8 h logged: ' + (A - B));
});

// v211 (Scott): My Practice in three time frames
test('practice windows: this week (real minutes), last 30 days and last 3 months (a week), each against the period before', () => {
  const now = new Date(2026, 10, 13, 18).getTime(), ld = (n) => { const t = new Date(now - n * day); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); }; // a Friday
  const logs = [[0, 'short', 60], [2, 'lag', 60], [6, 'chip', 30], [20, 'irons', 210], [50, 'drive', 120]].map((x, i) => ({ id: 'w' + i, date: ld(x[0]), spoke: x[1], min: x[2] }));
  const W = M.practiceWindows(logs, { bl: 'd1w', now });
  assert.deepStrictEqual(W.map((w) => w.id), ['week', '30d', '3m']);
  assert.strictEqual(Math.round(W[0].cur.wk), 120, 'Mon–Fri: 2 h (Saturday before is last week)'); assert.strictEqual(W[0].head, '2 h');
  assert.match(W[0].lede, /^Mostly (short putts and lag putts|lag putts and short putts)\. Up from 30 min last week\.$/);
  assert.strictEqual(Math.round(W[1].cur.wk), Math.round(360 / (30 / 7)), '6 h over 30 days, a week'); assert.match(W[1].lede, /^Up from 28 min a week in the 30 days before\.$/);
  assert.strictEqual(Math.round(W[2].cur.wk), Math.round(480 / 13)); assert.strictEqual(W[2].prev, null, 'nothing in the 3 months before');
  const mon = M.practiceWindows([{ id: 'x', date: ld(6), spoke: 'chip', min: 30 }], { bl: 'd1w', now: new Date(2026, 10, 9, 8).getTime() })[0];
  assert.strictEqual(mon.head, 'New week'); // Monday morning: nothing yet
  // the typical week fills the 30-day and 3-month pages before you entered it – never this week
  const T = M.practiceWindows(logs, { bl: 'd1w', now, typical: { weekMin: 360, set: ld(2) } });
  assert.strictEqual(Math.round(T[0].cur.wk), 120);
  // v240 (Scott): real logs win – the first log was 50 days ago, so the 30-day page is all logged practice, no typical week
  assert.strictEqual(Math.round(T[1].cur.wk), Math.round(W[1].cur.wk)); assert.strictEqual(T[1].typicalUntil, null);
  assert.ok(T[2].typicalUntil && T[2].typicalFirst, '3 months: the typical week fills the days before the first log'); assert.ok(T[2].cur.wk > W[2].cur.wk);
  // first log 20 days ago, typical week entered today: 9 days of typical week (days 29–21 ago) + 21 days of logs
  const L2 = [[0, 'short', 60], [2, 'lag', 60], [6, 'chip', 30], [20, 'irons', 210]].map((x, i) => ({ id: 'v' + i, date: ld(x[0]), spoke: x[1], min: x[2] }));
  const T2 = M.practiceWindows(L2, { bl: 'd1w', now, typical: { weekMin: 700, set: ld(0) } })[1];
  assert.strictEqual(Math.round(T2.cur.wk), Math.round((360 + 700 / 7 * T2.cur.filled) / (30 / 7))); assert.strictEqual(Math.round(T2.cur.filled), 9); assert.ok(T2.typicalFirst);
  assert.strictEqual(new Date(T2.typicalUntil).getDate(), new Date(now - 20 * day).getDate());
});
// v240 (Scott): "Your game and your training" and the My Practice 30-day page agree once the 30 days are all logged
test('practice a week: My Practice 30 days = Your game and your training', () => {
  const WA = require('../weekahead.js'), now = new Date(2026, 10, 17, 21).getTime(), ld = (n) => { const t = new Date(now - n * day); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); };
  const L = []; for (let d = 0; d < 45; d += 2) L.push({ id: 'g' + d, date: ld(d), spoke: ['short', 'irons', 'chip'][d % 3], min: 35 + d });
  const W = M.practiceWindows(L, { bl: 'd1w', now, typical: { weekMin: 600, set: ld(0) } })[1];
  const G = WA.gaps({ rounds: [], logs: L, SG: {}, MYGAME: { SPOKES: M.SPOKES, shape: () => ({ rounds: 0, spokes: M.SPOKES.map(() => ({ n: 0, need: 1, value: null })) }) }, bl: 'd1w', now });
  const gw = G.rows.reduce((t, r) => t + r.week, 0);
  assert.strictEqual(W.typicalUntil, null); assert.ok(Math.abs(W.cur.wk - gw) <= 3, W.cur.wk + ' vs ' + gw);
});

test('v288 chosen rounds: only those rounds count – one round in the middle of others gets its own spider; prev = your usual before it', () => {
  const R = []; for (let i = 0; i < 12; i++) R.push(at('c' + i, 60 - i * 4));
  const mid = R[6], P = M.pickPeriod({ [mid.id]: true, nope: true }, R, 'Lakeridge · 10/1');
  assert.strictEqual(P.id, 'pick'); assert.strictEqual(P.n, 1); assert.deepStrictEqual(Object.keys(P.ids), [mid.id]); assert.strictEqual(P.name, 'Lakeridge · 10/1');
  const D = M.build(R, SG, { period: P, now: NOW });
  assert.strictEqual(D.cur.rounds, 1, 'just the chosen round (not the rounds after it)');
  assert.ok(D.cur.spokes.some((s) => s.solid), 'a single round draws its spokes');
  assert.ok(D.prev && D.prev.usual && D.prev.rounds === 6, 'your usual = the rounds before it');
  const T = M.pickPeriod({ c9: true, c10: true, c11: true }, R); assert.strictEqual(M.build(R, SG, { period: T, now: NOW }).cur.rounds, 3); assert.strictEqual(T.name, '3 chosen rounds');
  assert.strictEqual(M.build(R, SG, { period: M.pickPeriod({}, R), now: NOW }).cur.rounds, 0, 'nothing chosen: nothing counted');
});

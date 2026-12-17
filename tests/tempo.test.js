// v326 (watch-tempo branch): putting tempo from the watch's motion – native/tempo-core.js (the reference for TempoDetect.swift).
// Run: node --test tests/tempo.test.js     Rewrites tests/fixtures/tempo-vectors.json (the Swift copy checks the same cases).
const test = require('node:test'), assert = require('assert'), fs = require('fs'), path = require('path');
const T = require('../native/tempo-core.js');
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, (m || '') + ' ' + a + ' vs ' + b);
const one = o => { const d = T.synth(o); return T.detect(d.gyro, o && o.acc === false ? null : d.acc); };

test('a 2:1 stroke: back, forward to the strike, ratio and size within a few percent', () => {
  const S = one({ strokes: [{ t0: 1.5, back: 0.64, fwd: 0.32, deg: 12 }] });
  assert.strictEqual(S.length, 1); near(S[0].back, 0.64, 0.04, 'back'); near(S[0].fwd, 0.32, 0.02, 'fwd'); near(S[0].ratio, 2, 0.15, 'ratio'); near(S[0].size, 12, 1, 'size');
  assert.strictEqual(S[0].src, 'impact');
});
test('a 3-footer (a small turn of the wrist) is still found; a quicker 1.5:1 and a slower 2.7:1 read as such', () => {
  near(one({ strokes: [{ t0: 1, back: 0.64, fwd: 0.32, deg: 4 }] })[0].ratio, 2, 0.2, 'small');
  near(one({ strokes: [{ t0: 1, back: 0.5, fwd: 0.33, deg: 8 }] })[0].ratio, 1.5, 0.12, 'quick');
  near(one({ strokes: [{ t0: 1, back: 0.8, fwd: 0.3, deg: 20 }] })[0].ratio, 2.67, 0.2, 'slow');
});
test('no strike in the accelerometer: the fastest point of the forward swing stands in', () => {
  const S = one({ strokes: [{ t0: 1.5, back: 0.64, fwd: 0.32, deg: 12 }], acc: false });
  assert.strictEqual(S[0].src, 'peak'); near(S[0].ratio, 2, 0.2);
});
test('the putt is the last stroke with a strike: practice strokes before it and walking away after it are not', () => {
  let d = T.synth({ strokes: [{ t0: 1, back: 0.5, fwd: 0.3, deg: 8, hit: false }, { t0: 3.2, back: 0.66, fwd: 0.3, deg: 9 }], dur: 6 });
  let S = T.detect(d.gyro, d.acc); assert.strictEqual(S.length, 1, 'v345: jolt first – the practice stroke has no strike, so it is not a stroke'); assert.strictEqual(T.pick(S).src, 'impact'); near(T.pick(S).back, 0.66, 0.05);
  d = T.synth({ strokes: [{ t0: 1, back: 0.6, fwd: 0.3, deg: 10 }], walk: [3, 6], dur: 7 });
  S = T.detect(d.gyro, d.acc); near(T.pick(S).back, 0.6, 0.05, 'the putt, not the first arm swing'); assert.strictEqual(T.pick(S).src, 'impact');
});
test('walking alone is never a stroke after the first swing; a stroke still moving at the end of the samples waits', () => {
  const d = T.synth({ strokes: [], walk: [0.5, 6], dur: 6 }); assert.strictEqual(T.detect(d.gyro, d.acc).length, 0);
  const e = T.synth({ strokes: [{ t0: 2.6, back: 0.64, fwd: 0.32, deg: 12 }], dur: 3.3 }); assert.strictEqual(T.detect(e.gyro, e.acc).length, 0, 'not settled yet');
});
test('v345 jolt first: a slow 40-footer (1.2 s back) is found – the look-back covers it', () => {
  const S = one({ strokes: [{ t0: 1.5, back: 1.2, fwd: 0.55, deg: 30 }], dur: 5 }); assert.strictEqual(S.length, 1); near(S[0].back, 1.2, 0.06, 'back'); near(S[0].ratio, 2.18, 0.2);
});
test('v345 jolt first: each kind of thing thrown out says why', () => {
  const why = (o, f) => { const d = T.synth(o); if (f) f(d); const w = []; const S = T.detect(d.gyro, d.acc, (a, b, y) => w.push(y)); return { n: S.length, w }; };
  let r = why({ strokes: [{ t0: 1.5, back: 0.6, fwd: 0.3, deg: 10, hit: false }], dur: 4.5 }); assert.strictEqual(r.n, 0); assert.deepStrictEqual(r.w, [], 'v347: a practice stroke (no jolt) is not even listed');
  r = why({ strokes: [], dur: 4 }, (d) => d.acc.forEach((a) => { if (Math.abs(a.t - 2) < 0.0006) a.x += 0.2; })); assert.strictEqual(r.n, 0); assert.ok(r.w.includes('jolt with no stroke'), 'a tap on a still wrist: ' + r.w);
  r = why({ strokes: [], dur: 4 }, (d) => { let k = 0; d.acc.forEach((a) => { if (a.t > 2 && a.t < 2.06) a.x += 0.15 * ((k++ % 3) - 1); }); }); // a rattle: the jolt stays up assert.ok(r.w.includes('spike rings on (a bump)'), 'a rattle: ' + r.w);
  r = why({ strokes: [{ t0: 1.5, back: 0.6, fwd: 0.3, deg: 10, hit: false }], dur: 4.5 }, (d) => d.acc.forEach((a) => { if (Math.abs(a.t - 1.8) < 0.0006) a.x += 0.2; }));
  assert.strictEqual(r.n, 0); assert.ok(r.w.some((y) => /strike not in the forward stroke|one direction only/.test(y)), 'a knock in the backstroke: ' + r.w);
});
test('v352 (Scott): no pause needed after the strike – walking straight off to the ball is still a putt, with the right tempo', () => {
  const d = T.synth({ strokes: [{ t0: 1.5, back: 0.6, fwd: 0.3, deg: 10 }], walk: [2.75, 6], dur: 6 }), w = [];
  const S = T.detect(d.gyro, d.acc, (a, b, y) => w.push(y)); assert.strictEqual(S.length, 1, 'thrown out: ' + w); near(S[0].ratio, 2.0, 0.2);
  const d2 = T.synth({ strokes: [{ t0: 1.5, back: 0.6, fwd: 0.3, deg: 10 }], walk: [2.4, 6], dur: 6 });
  assert.strictEqual(T.detect(d2.gyro, d2.acc).length, 1, 'walking off even sooner');
});
test('v352: a putt is reported once the follow-through is in, not held until the wrist is still', () => {
  const d = T.synth({ strokes: [{ t0: 1.5, back: 0.6, fwd: 0.3, deg: 10 }], walk: [2.75, 9], dur: 9 });
  const cut = (L, t) => L.filter((x) => x.t <= t);
  assert.strictEqual(T.detect(cut(d.gyro, 3.3), cut(d.acc, 3.3)).length, 0, 'not yet – follow-through still coming');
  assert.strictEqual(T.detect(cut(d.gyro, 4.0), cut(d.acc, 4.0)).length, 1, '1.5 s after the strike it is in, though still walking');
});

// Scott's 8 putts, Dec 15: the top was up to 140 ms off, because the stroke's plane was worked out from the wrist's movement after the putt too.
// A little roll within the stroke, then the wrist turning about another axis straight after it (lifting the putter).
const lift = (d, t0, amp) => { d.gyro.forEach((g) => { const t = g.t - t0; if (t > 0 && t < 1.2) g.x += 0.12 * Math.sin(Math.PI * t / 1.2); if (t > 1.3 && t < 2.5) g.x += amp * Math.sin(Math.PI * (t - 1.3) / 1.2); }); return d; };
test('what the wrist does after the putt does not move the top or lose the putt', () => {
  const run = (amp) => { const d = lift(T.synth({ strokes: [{ t0: 2, back: 0.6, fwd: 0.3, deg: 12 }], dur: 7, seed: 5 }), 2, amp), S = T.detect(d.gyro, d.acc); assert.strictEqual(S.length, 1, 'found with ' + amp); return S[0]; };
  const still = run(0); near(still.top, 2.6, 0.015, 'top'); near(still.ratio, 2, 0.1, 'ratio');
  [0.2, 0.5, 1, 2, 3].forEach((m) => [m, -m].forEach((amp) => { const s = run(amp); near(s.top, still.top, 0.003, 'top, after-move ' + amp); near(s.back, still.back, 0.003, 'back'); near(s.fwd, still.fwd, 0.003, 'forward'); }));
});
test('Validate: a counted putt is never in the thrown-out list too, and a real knock is there once', () => {
  // the watch's loop (TempoEngine.scan): every half second, the last 12 s. The wrist hovers for 3 s after each putt, so it settles late.
  const t0s = [5, 15, 25, 35], d = T.synth({ strokes: t0s.map((t0) => ({ t0, back: 0.57, fwd: 0.3, deg: 10 })), dur: 50, ahz: 400, seed: 3 });
  d.gyro.forEach((g) => t0s.forEach((t0) => { if (g.t >= t0 + 1.17 && g.t < t0 + 4.17) g.y += 0.075; }));
  d.acc.forEach((a) => { if (Math.abs(a.t - 21) < 0.001) a.x += 0.2; });
  const seen = [], told = [], list = [];
  for (let te = 1; te <= 49.9; te += 0.5) {
    const cut = (L) => L.filter((s) => s.t >= te - 12 && s.t <= te), rej = [];
    T.detect(cut(d.gyro), cut(d.acc), (start, finish, why, key) => rej.push({ start, finish, why, key })).forEach((s) => { if (!seen.some((o) => Math.abs(o.start - s.start) < 0.05)) seen.push(s); });
    list.push(...T.newRejects(rej, seen, told));
  }
  assert.strictEqual(seen.length, 4, 'putts'); assert.strictEqual(list.length, 1, 'thrown out: ' + JSON.stringify(list)); near(list[0].key, 21, 0.01, 'the knock');
});

// v352 (Scott): a forward press – the wrist turns the way the putt goes, then straight back – was read as the backstroke, and the putt was lost.
const press = (d, t0, amp, gap) => { let m = null; d.gyro.forEach((g) => { if (g.t > t0 && g.t < t0 + 0.4 && (!m || Math.hypot(g.x, g.y, g.z) > Math.hypot(m.x, m.y, m.z))) m = { x: g.x, y: g.y, z: g.z }; });
  const L = Math.hypot(m.x, m.y, m.z); d.gyro.forEach((g) => { const u = (g.t - (t0 - gap - 0.25)) / 0.25; if (u > 0 && u < 1) { const k = -amp * Math.sin(Math.PI * u) / L; g.x += k * m.x; g.y += k * m.y; g.z += k * m.z; } }); return d; };
test('v352: a forward press into the takeaway does not lose the putt, and does not count as backstroke', () => {
  [0.15, 0.3].forEach((amp) => [0, 0.15, 0.3, 0.6].forEach((gap) => { const d = press(T.synth({ strokes: [{ t0: 3, back: 0.6, fwd: 0.3, deg: 14 }], dur: 8, seed: 6 }), 3, amp, gap), S = T.detect(d.gyro, d.acc);
    assert.strictEqual(S.length, 1, 'found: press ' + amp + ', pause ' + gap); near(S[0].back, 0.6, 0.03, 'back'); near(S[0].ratio, 2, 0.15, 'ratio'); }));
  const d = press(T.synth({ strokes: [{ t0: 3, back: 0.6, fwd: 0.3, deg: 14, hit: false }], dur: 8, seed: 6 }), 3, 0.3, 0); assert.strictEqual(T.detect(d.gyro, d.acc).length, 0, 'no strike, no putt');
});
test('v355 (Scott): the post-putt refractory period – nothing counts for 5 s after a putt\'s strike', () => {
  const two = (gap) => T.detect(...((d) => [d.gyro, d.acc])(T.synth({ strokes: [{ t0: 1.5, back: 0.6, fwd: 0.3, deg: 10 }, { t0: 1.5 + gap, back: 0.6, fwd: 0.3, deg: 10 }], dur: 3 + gap + 2 })));
  assert.strictEqual(two(3).length, 1, 'a second putt 3 s later is blinded'); assert.strictEqual(two(6).length, 2, '6 s later both count');
});
test('v355 (Scott): the pause before the putt is 0.7 s – a 0.5 s pause (walking, turning round) is not enough', () => {
  const w = (still) => { const d = T.synth({ strokes: [{ t0: 1.5, back: 0.6, fwd: 0.3, deg: 10 }], walk: [0, 1.5 - still], dur: 4.5 }), why = []; return { n: T.detect(d.gyro, d.acc, (x, y, z) => why.push(z)).length, why }; };
  assert.strictEqual(w(1.0).n, 1, 'a 1 s address'); const r = w(0.5); assert.strictEqual(r.n, 0, 'a 0.5 s pause'); assert.ok(r.why.includes('not still before'), String(r.why));
});
test('writes the shared vectors for the Swift copy', () => {
  const cases = [
    { name: 'tour 2:1', o: { strokes: [{ t0: 1.5, back: 0.64, fwd: 0.32, deg: 12 }], dur: 4, ahz: 400 } },
    { name: 'no strike', o: { strokes: [{ t0: 1.5, back: 0.64, fwd: 0.32, deg: 12 }], dur: 4, acc: false } },
    { name: 'slow 40-footer', o: { strokes: [{ t0: 1.5, back: 1.2, fwd: 0.55, deg: 30 }], dur: 5, ahz: 400 } },
    { name: 'practice then putt', o: { strokes: [{ t0: 1, back: 0.5, fwd: 0.3, deg: 8, hit: false }, { t0: 3.2, back: 0.66, fwd: 0.3, deg: 9 }], dur: 5.5, ahz: 400 } },
    { name: 'putter lifted after the putt', o: { strokes: [{ t0: 2, back: 0.6, fwd: 0.3, deg: 12 }], dur: 6, ahz: 400, seed: 5 }, lift: 2 },
    { name: 'forward press into the takeaway', o: { strokes: [{ t0: 2, back: 0.6, fwd: 0.3, deg: 14 }], dur: 5, ahz: 400, seed: 6 }, press: 0.3 }];
  const r4 = v => Math.round(v * 1e4) / 1e4, rs = s => ({ t: s.t, x: r4(s.x), y: r4(s.y), z: r4(s.z) }); // rounded first: both copies read exactly these numbers
  const out = cases.map(c => { const d = T.synth(c.o); if (c.lift) lift(d, c.o.strokes[0].t0, c.lift); if (c.press) press(d, c.o.strokes[0].t0, c.press, 0); const G = d.gyro.map(rs), A = c.o.acc === false ? [] : d.acc.map(rs), S = T.detect(G, A.length ? A : null), p = T.pick(S);
    return { name: c.name, gyro: G.map(s => [s.t, s.x, s.y, s.z]), acc: A.map(s => [s.t, s.x, s.y, s.z]), strokes: S, pick: p ? S.indexOf(p) : -1, trace: p ? T.trace(G, p) : null }; });
  fs.writeFileSync(path.join(__dirname, 'fixtures', 'tempo-vectors.json'), JSON.stringify(out));
  assert.ok(out.every(c => c.strokes.length));
});

// ---- the phone side (native/watch-core.js): the flag goes to the watch, a putt's tempo lands on its row ----
const Core = require('../native/watch-core.js');
test('buildState carries tempo only when it is on (with or without a round)', () => {
  assert.strictEqual(Core.buildState(null, [], { tempo: true }).tempo, true);
  assert.strictEqual(Core.buildState(null, [], {}).tempo, undefined);
});
test('a putt\'s tempo from the watch is kept on the putt\'s row; junk and off-green strokes are not', () => {
  const R = (dist, loc, dir) => ({ dist, loc, dir: dir || '', pen: false });
  const hole = () => ({ par: 3, rows: [R(150, 'tee'), R(20, 'green'), R('', '')] });
  const round = { id: 'r1', holes: [hole()].concat(Array.from({ length: 17 }, () => ({ par: 4, rows: [R(380, 'tee')] }))) };
  const ev = (k, tp, fin) => ({ id: 'e' + Math.random(), seq: 1, t: 0, roundId: 'r1', type: 'shot', hole: 0, k, fin: fin || 'green', dir: 'long', dist: 3, tp });
  round.holes[0].rows = [R(150, 'tee'), R(20, 'green')];
  let res = Core.applyEvent(round, ev(1, JSON.stringify({ b: 0.64, f: 0.32, r: 2.0, sz: 11.9, src: 'impact', n: 3 })));
  assert.ok(res.ok, JSON.stringify(res)); assert.deepStrictEqual(round.holes[0].rows[1].tp, { b: 0.64, f: 0.32, r: 2, sz: 11.9, src: 'impact', n: 3 });
  const r2 = { id: 'r1', holes: round.holes.map((h, i) => i ? h : { par: 3, rows: [R(150, 'tee'), R(20, 'green')] }) };
  Core.applyEvent(r2, ev(1, JSON.stringify({ b: 9, f: 0.3, r: 30 }))); assert.strictEqual(r2.holes[0].rows[1].tp, undefined, 'junk');
  const r3 = { id: 'r1', holes: round.holes.map((h, i) => i ? h : { par: 3, rows: [R(150, 'tee')] }) };
  Core.applyEvent(r3, ev(0, JSON.stringify({ b: 0.64, f: 0.32, r: 2 }))); assert.strictEqual(r3.holes[0].rows[0].tp, undefined, 'a tee shot is not a putt');
});

// ---- v327 (Beta): the Tempo card and checking against video ----
const TV = require('../tempoval.js'), SG2 = require('../sg.js'), PUTT2 = require('../putting.js');
test('video vs watch: lined up by the gaps between putts, a missed stroke skipped, pass when 80 %+ are within ±30 ms / ±0.15', () => {
  const W = [{ t: 0, b: 0.62, f: 0.31, r: 2.0, src: 'impact' }, { t: 7.1, b: 0.5, f: 0.3, r: 1.67, src: 'peak' }, { t: 15, b: 0.66, f: 0.3, r: 2.2, src: 'impact' }, { t: 29, b: 0.6, f: 0.33, r: 1.82, src: 'impact' }];
  const V = [{ start: 3.0, back: 0.64, fwd: 0.30, ratio: 2.13 }, { start: 18.02, back: 0.65, fwd: 0.31, ratio: 2.1 }, { start: 32.0, back: 0.61, fwd: 0.32, ratio: 1.91 }]; // the video missed the practice stroke at 7.1
  const P = TV.match(W, V); assert.deepStrictEqual(P.map(p => p.wi), [0, 2, 3]);
  const S = TV.summary(P); assert.strictEqual(S.n, 3); assert.strictEqual(S.pass, true); assert.ok(Math.abs(S.biasB) < 20);
  assert.match(TV.csv({ strokes: W }), /^stroke,t_s,back_s,forward_s,ratio,wrist_turn_deg,strike\n1,0,0.62,0.31,2,,yes\n/);
});
test('Tempo card stats: steady tempo, stroke that stops growing past 20 ft, tournament vs other rounds', () => {
  const R = (dist, loc, dir) => ({ dist, loc, dir: dir || '', pen: false });
  const tp = (r, sz) => ({ b: 0.62, f: 0.62 / r, r, sz, src: 'impact', n: 1, tr: Array.from({ length: 150 }, (_, i) => Math.round(50 * Math.sin(i / 20))) });
  const hole = (ft, r, sz) => ({ par: 3, finished: true, rows: [R(150, 'tee'), Object.assign(R(ft, 'green'), { tp: tp(r, sz) }), R(2, 'holed', 'long')] });
  const rnd = (id, play, r) => ({ id, date: '2026-12-0' + id.length + 'T17:00:00Z', play, holes: [].concat(Array.from({ length: 6 }, () => hole(5, r, 5)), Array.from({ length: 6 }, () => hole(15, r, 9)), Array.from({ length: 6 }, () => hole(35, r, 9.4))) });
  const A = PUTT2.analyse(PUTT2.collect([rnd('a', 'practice', 2.1), rnd('bb', 'tournament', 1.7)], SG2, 'pga'), SG2, 'pga');
  assert.strictEqual(A.tempo.n, 36); assert.strictEqual(A.tempo.stops, 20); assert.match(A.tempo.line, /stops growing past 20 ft/); assert.match(A.tempo.line, /In tournaments it’s 1\.7:1 against 2\.1:1/);
  assert.strictEqual(A.tempo.bands[2].avg.length, 150);
});
test('the stroke curve: 150 points, back up then through down, lined up at the strike', () => {
  const d = T.synth(), s = T.detect(d.gyro, d.acc)[0], tr = T.trace(d.gyro, s);
  assert.strictEqual(tr.length, 150); assert.ok(Math.max(...tr.slice(0, 90)) > 30, 'back hump'); assert.ok(Math.min(...tr.slice(80, 120)) < -40, 'through dip near the strike');
});

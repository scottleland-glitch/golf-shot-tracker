// Strokewise – Trends: a look back (v345, Scott: the 3-week forecast wasn't useful, so it is gone – the maths too).
// Pure maths, no DOM. For the score and each practice area it gives:
//   pts   every round as its own point (its date, its number, tournament or not) with the average of the last 3 rounds at each one
//   pd    practice as a smooth daily line (hours a week), held flat on playing days; a tournament day counts at your average
//   look  the last 3 rounds against the (up to 10) rounds before them: steady, better or worse – the Home card, the practice plan
//         and the coach's flags all use this one comparison (slipping = look.dir is 'worse')
// v197: a week's rounds and lessons come from weekSeries. v242: a score-only round counts in the score only. v254: holes left out of
// stats don't count. v305: the setup baseline starts every line and fades out after 6 rounds (baseline.js); it is never part of `look`.
(function (root) {
  'use strict';
  function nH(S) { return S.statHoles == null ? S.holesDone : S.statHoles; } // v254: holes that count in stats (older summaries: all)
  var DAY = 86400000, WEEK = 7 * DAY;
  var AREAS = [ // practice area → strokes gained area(s) from rounds (MYGAME spoke keys)
    { k: 'drive', name: 'Driving', spokes: ['drive'] },
    { k: 'irons', name: 'Irons 100+', spokes: ['irons'] },
    { k: 'wedges', name: 'Wedges', spokes: ['wedges'] },
    { k: 'chip', name: 'Around the green', spokes: ['chip', 'bunker'] }, // v386: one line, like the PGA Tour's ARG
    { k: 'putt', name: 'Putting', spokes: ['lag', 'short'] }
  ];
  var CFG = { weeks: 26, minRounds: 3, lineRounds: 3, before: 10, beforeMin: 3, steadyScore: 0.75, steadySG: 0.15, practiceRound: 0.5 };

  function monday(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getTime(); }
  function mean(a) { return a.length ? a.reduce(function (s, x) { return s + x; }, 0) / a.length : null; }

  // ---- weekly series ----
  // rounds → per week: strokes gained per 18 for each spoke, and the 18-hole score
  function weekSeries(rounds, logs, SG, MYGAME, opts) {
    var now = opts.now == null ? Date.now() : +opts.now, nW = opts.weeks || CFG.weeks, m0 = monday(now) - (nW - 1) * WEEK;
    var wk = function (t) { var i = Math.round((monday(t) - m0) / WEEK); return i >= 0 && i < nW ? i : -1; };
    var W = []; for (var i = 0; i < nW; i++) W.push({ i: i, start: m0 + i * WEEK, list: [], holes: 0, wHoles: 0, rounds: 0, prRounds: 0, scoreW: [], sg: {}, n: {}, score: [], lessons: [] });
    var SP = MYGAME.SPOKES;
    (rounds || []).forEach(function (r) {
      var t = Date.parse(r.date), i = isNaN(t) || t > now + DAY ? -1 : wk(t); if (i < 0) return;
      var S = SG.summarize(r, opts.bl); if (!S.holesDone) return;
      var w = W[i], rw = r.play === 'practice' ? CFG.practiceRound : 1; // v218: a practice round counts half
      var so = !!S.scoreOnly; w.holes += so ? 0 : nH(S); w.wHoles += so ? 0 : nH(S) * rw; /* v254: nH(S) – holes left out of stats don't count */ w.rounds += so ? 0 : 1; /* v242: a score-only round counts in the score line only */ if (rw < 1) w.prRounds++; var s18 = SG.score18 ? SG.score18(S) : (S.holesDone === 18 ? S.strokes : null); if (s18 != null) { w.score.push(s18); w.scoreW.push(rw * S.holesDone / 18); } // v219: a 9 counts half, doubled
      var R = { id: r.id, date: r.date, course: r.course || '', play: r.play || '', holes: nH(S), score: S.holesDone === 18 || (S.holesDone === 9 && S.holes.length === 9) ? S.strokes : null, sg: {}, n: {} }; R.s18 = s18; R.t = t; R.tour = r.play === 'tournament'; w.list.push(R); // v197: tap a week
      S.holes.forEach(function (h) { if (!h.done || h.off) return; h.shots.forEach(function (s) { if (s.layup) return;
        for (var k = 0; k < SP.length; k++) if (SP[k].test(s)) { w.sg[SP[k].k] = (w.sg[SP[k].k] || 0) + s.sg * rw; w.n[SP[k].k] = (w.n[SP[k].k] || 0) + 1; R.sg[SP[k].k] = (R.sg[SP[k].k] || 0) + s.sg; R.n[SP[k].k] = (R.n[SP[k].k] || 0) + 1; break; } }); });
    });
    (logs || []).forEach(function (e) { var t = Date.parse(String(e.date).length <= 10 ? e.date + 'T12:00:00' : e.date), i = isNaN(t) || t > now + DAY ? -1 : wk(t); if (i < 0 || !(e.min > 0)) return;
      var w = W[i], sp = e.spoke;
      if (e.kind === 'lesson') { if (!w.lessons.some(function (L) { return L.id === (e.lesson || e.id) && L.spoke === sp; })) w.lessons.push({ id: e.lesson || e.id, spoke: sp, change: e.change === 'big' ? 'big' : 'tune', what: e.what || '', coach: e.coach || '', t: t }); }
    });
    W.forEach(function (w) { w.list.sort(function (a, b) { return Date.parse(a.date) - Date.parse(b.date); }); });
    return W;
  }

  // v258 (Scott): practice as a smooth daily line (hours a week) – each day's practice counts half as much 3 days later, the same
  // fading average as the Practice page (v238). Days with a round (and a day between two round days) hold it flat: playing is
  // practice, so a tournament stretch doesn't read as a drop. A half-finished week can't look like a drop either.
  var PD = { half: 3 };
  function isoDay(t) { var d = new Date(t); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function dailyPractice(logs, golfDays, keep, from, now, tourDays) { // v269: tourDays – tournament days count their credit (not held), but a day between two round days is still held
    var A = Math.pow(0.5, 1 / PD.half), byDay = {}, first = null, out = [];
    (logs || []).forEach(function (e) { if (!(e.min > 0) || !keep(e)) return; var t = Date.parse(String(e.date).length <= 10 ? e.date + 'T12:00:00' : e.date); if (isNaN(t) || t > now + DAY) return;
      var k = isoDay(t); byDay[k] = (byDay[k] || 0) + e.min / 60; if (first == null || t < first) first = t; });
    if (first == null) return { line: [], first: null };
    var t0 = Math.min(from, first), d = new Date(t0); d.setHours(12, 0, 0, 0); var e = 0, k = 0, days = [];
    for (var t = d.getTime(); t <= now + 1; t += DAY) days.push(t);
    var golf = days.map(function (t) { return !!golfDays[isoDay(t)]; }), play = days.map(function (t, i) { return golf[i] || !!(tourDays && tourDays[isoDay(t)]); });
    days.forEach(function (t, i) { var g = golf[i] || (!play[i] && i > 0 && i < days.length - 1 && play[i - 1] && play[i + 1]), h = byDay[isoDay(t)] || 0;
      if (t >= first - DAY / 2 && !(g && k)) { e = e * A + h * (1 - A); k++; }
      var v = k ? e / (1 - Math.pow(A, Math.max(k, 3))) * 7 : 0; if (t >= from) out.push({ t: t, h: v, golf: g }); });
    return { line: out, first: first };
  }
  // your normal week: the average of the daily line since practice began
  function pdNorm(P) { return P.first ? mean(P.line.filter(function (p) { return p.t >= P.first; }).map(function (p) { return p.h; })) : null; }
  // v345: the last 3 rounds against the rounds before them – real rounds only, the setup baseline left out. d > 0 = better play.
  // Within half of the usual round-to-round swing (at least 0.75 of a shot for the score, 0.15 strokes gained) = steady.
  function look(pts, total) {
    var all = pts || [], P = all.filter(function (p) { return !p.base; }), n = P.length, C = CFG, avg = function (L) { return L.reduce(function (t, p) { return t + p.v; }, 0) / L.length; };
    var out = { n: n, now: all.length ? all[all.length - 1].avg : null, left: Math.max(0, C.lineRounds + C.beforeMin - n), nb: 0, before: null, d: null, dir: '' };
    if (n < C.lineRounds + C.beforeMin) return out;
    var B = P.slice(-C.lineRounds - C.before, -C.lineRounds), U = B.concat(P.slice(-C.lineRounds)), m = avg(U), sd = Math.sqrt(U.reduce(function (t, p) { return t + (p.v - m) * (p.v - m); }, 0) / (U.length - 1));
    out.nb = B.length; out.before = avg(B); out.now = avg(P.slice(-C.lineRounds)); out.d = total ? out.before - out.now : out.now - out.before;
    out.dir = Math.abs(out.d) < Math.max(total ? C.steadyScore : C.steadySG, 0.5 * sd) ? 'steady' : out.d > 0 ? 'better' : 'worse'; return out;
  }
  // v258: every round as its own point (its date, its number, tournament or not) and the average of the last 3 rounds at each one
  function roundPoints(W, val) { var pts = [], seen = []; W.forEach(function (w) { w.list.forEach(function (R) { var v = val(R); if (v == null) return; seen.push(v);
    var L = seen.slice(-CFG.lineRounds); pts.push({ t: R.t, v: v, avg: L.reduce(function (a, b) { return a + b; }, 0) / L.length, tour: !!R.tour, id: R.id, course: R.course, holes: R.holes, score: R.score }); }); }); return pts; }
  // ---- everything for the Trends page ----
  function build(rounds, logs, SG, MYGAME, opts) {
    opts = opts || {}; var now = opts.now == null ? Date.now() : +opts.now;
    // v272 (Scott): tournament days count as practice at your average from the two weeks before (MYGAME.tourPractice), so a tournament
    // week doesn't read as no practice. Other round days hold the practice line flat.
    var tourL = opts.roundsOnly || !MYGAME.tourPractice ? [] : MYGAME.tourPractice(rounds, SG, opts.bl, logs).filter(function (e) { return e.play === 'tournament'; }); /* v387: other round days hold the line flat here */ logs = (logs || []).concat(tourL);
    var W = weekSeries(rounds, logs, SG, MYGAME, Object.assign({}, opts, { now: now })), from = W[0].start, golfDays = {}, tourDays = {};
    W.forEach(function (w) { w.list.forEach(function (R) { if (isNaN(R.t)) return; if (R.tour && tourL.length) tourDays[isoDay(R.t)] = 1; else golfDays[isoDay(R.t)] = 1; }); });
    var pd = function (keep) { var P = dailyPractice(opts.roundsOnly ? [] : logs, golfDays, keep, from, now, tourDays);
      P.line.forEach(function (q) { if (tourDays[isoDay(q.t)]) { q.tour = true; q.golf = true; } }); return P; };
    // v305 (Scott): the setup baseline – a starting dot and a few rounds' worth of weight, fading out after 6 rounds (baseline.js)
    var BS = opts.baseline && opts.baseline.data, BLM = opts.baseline && opts.baseline.BL;
    var withBase = function (pts, b) { return BS && BLM && b != null && isFinite(b) ? BLM.blendPoints(pts, b, BS.t, CFG.lineRounds) : pts; };
    var normX = function (P, baseH) { var v = pdNorm(P); if (!BS || baseH == null) return v; if (v == null) return baseH > 0 ? baseH : null; // logs take over over 4 weeks
      var f = Math.max(0, Math.min(1, (now - P.first) / DAY / 28)); return (f * v + (1 - f) * baseH) || (baseH > 0 ? baseH : 0); };
    // avg: your average over these weeks (the setup baseline until there are rounds)
    var card = function (k, name, total, val, baseV, keepLog, baseH, lessons) {
      var real = roundPoints(W, val), pts = withBase(real, baseV), P = pd(keepLog), n = real.length;
      return { k: k, name: name, lowerBetter: !!total, pts: pts, pd: P.line, avg: mean((n ? real : pts).map(function (p) { return p.v; })), normX: normX(P, baseH), lessons: lessons,
        rounds: n, need: CFG.minRounds, ok: n >= CFG.minRounds, look: look(pts, total) };
    };
    var areas = AREAS.map(function (A) {
      var mine = function (e) { return A.spokes.indexOf(e.spoke) >= 0; };
      return card(A.k, A.name, false, function (R) { var n = 0, g = 0; A.spokes.forEach(function (k) { if (R.n[k]) { n += R.n[k]; g += R.sg[k]; } }); return n && R.holes ? g / R.holes * 18 : null; },
        BS && BS.area ? BS.area[A.k] : null, mine, BS && BS.pracH ? BS.pracH[A.k] : null, W.map(function (w) { return w.lessons.filter(mine); }));
    });
    var total = card('total', 'Total practice vs score', true, function (R) { return R.s18 == null ? null : R.s18; }, BS ? BS.score : null, function () { return true; }, BS ? BS.pracAll : null,
      W.map(function (w) { var seen = {}; return w.lessons.filter(function (L) { if (seen[L.id]) return false; seen[L.id] = 1; return true; }); }));
    // weakest area now first; areas without rounds last
    areas.sort(function (a, b) { var x = a.look.now, y = b.look.now; return (x == null ? 1 : 0) - (y == null ? 1 : 0) || (x == null ? 0 : x - y); });
    return { weeks: W.map(function (w) { return w.start; }), now: now, areas: areas, total: total, cfg: CFG, baseline: BS || null };
  }
  // the area that has slipped the most (strokes per round), or null
  function slipped(TD) { return ((TD && TD.areas) || []).filter(function (A) { return A.look.dir === 'worse'; }).sort(function (a, b) { return a.look.d - b.look.d; })[0] || null; }

  var api = { AREAS: AREAS, CFG: CFG, PD: PD, dailyPractice: dailyPractice, roundPoints: roundPoints, look: look, slipped: slipped, build: build, weekSeries: weekSeries, monday: monday };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TRENDS = api;
})(typeof self !== 'undefined' ? self : this);

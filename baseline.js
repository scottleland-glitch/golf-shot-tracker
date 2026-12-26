/* baseline.js – v305 (Scott): the player's starting baseline, from the first-run setup.
 * A baseline is a dated record of what the player told us: handicap (or "not sure" + an optional usual score), the practice they do
 * today (sessions and hours a week, and what they practice) and My Bag carries. The first one is kept for good (to compare with);
 * every update adds a new dated record and becomes the current one.
 *
 * Why: Trends and the practice plan used to start empty – nothing until 3 rounds, and then one bad round could swing everything.
 * The baseline is a starting point worth a few rounds (W0 = 3 "virtual rounds") that fades out as real rounds come in (gone after
 * FADE = 6 rounds). Short game tests and logged practice blend in through the engines' own rules, as before.
 *
 * Estimates from a handicap (approximate – real rounds replace them):
 *   usual 18-hole score ≈ 72 + h + gap, gap = 2 + 0.1 × h  (a handicap is the best 8 of 20 differentials, so a normal round is a few
 *                                                          shots above it, more for higher handicaps)
 *   strokes lost to scratch ≈ 1.1 × h, plus the benchmark's own edge over scratch (BENCH_PLUS)
 *   split by area like Broadie's strokes-gained studies (Every Shot Counts): ~24% driving, ~40% approach, ~17% short game, ~19% putting
 * "No handicap / not sure": a usual score gives h ≈ (score − 74) / 1.1; nothing → no strokes estimate (practice and bag still count).
 * Pure – no DOM. Storage is passed in (localStorage in the app, a stand-in in tests).
 */
(function (root) {
  'use strict';
  var KEY = 'golfsg.baseline.v1', DAY = 864e5;
  var CFG = { W0: 3, FADE: 6, gap0: 2, gapPer: 0.1, lossPer: 1.1, par: 72, scoreZero: 74, realDays: 28, planW: 0.8 };
  // strokes a round the benchmark group is better than a scratch player (approximate)
  var BENCH_PLUS = { pga: 5, lpga: 4, d1m: 2.5, d1w: 2, scm: 0, scw: 0 };
  // share of strokes lost by area (MYGAME spokes)
  var SHARE = { drive: 0.24, irons: 0.28, wedges: 0.12, chip: 0.12, bunker: 0.05, lag: 0.11, short: 0.08 };
  // Trends areas → spokes
  var TREND_AREAS = { drive: ['drive'], irons: ['irons'], wedges: ['wedges'], chip: ['chip', 'bunker'], putt: ['lag', 'short'] }; // v386: the trends' areas (Around the green = chips and bunkers)
  // what they practice today → spokes (and how a typical week splits between the areas they picked)
  var PRACTICE = [
    { k: 'range', name: 'Range', icon: '🏌️', w: 1.5, spokes: { drive: 0.4, irons: 0.6 } },
    { k: 'putt', name: 'Putting', icon: '⛳', w: 1, spokes: { lag: 0.45, short: 0.55 } },
    { k: 'chip', name: 'Chipping', icon: '🌱', w: 0.8, spokes: { chip: 1 } },
    { k: 'bunker', name: 'Bunker', icon: '🏖️', w: 0.4, spokes: { bunker: 1 } },
    { k: 'wedges', name: 'Wedges', icon: '🎯', w: 0.8, spokes: { wedges: 1 } }
  ];
  // the clubs offered in setup, with a typical carry for a ~10 handicap man (placeholders only – never saved unless typed)
  var CLUBS = [['Driver', 'd', 230], ['3W', 'fw', 210], ['5W', 'fw', 195], ['4H', 'hy', 185], ['4i', 'ir', 180], ['5i', 'ir', 170], ['6i', 'ir', 160],
    ['7i', 'ir', 150], ['8i', 'ir', 140], ['9i', 'ir', 130], ['PW', 'ir', 118], ['GW', 'ir', 105], ['56', 'we', 90], ['60', 'we', 75]];

  function num(v) { if (v === '' || v == null) return null; v = Number(v); return isFinite(v) ? v : null; }
  function r1(v) { return Math.round(v * 10) / 10; }
  function iso(t) { return new Date(t).toISOString(); }
  function lc(s) { return String(s || '').trim().toLowerCase(); }

  // ---- a record from the setup answers ----
  // ans: { hcp, noHcp, score, sessions, hours, areas: ['range', …], bag: [{ code, cat, carry, total }], track }
  function make(ans, now) {
    ans = ans || {}; now = now == null ? Date.now() : +now;
    var h = ans.noHcp ? null : num(ans.hcp); if (h != null) h = Math.max(-10, Math.min(54, r1(h)));
    var sc = ans.noHcp ? num(ans.score) : null; if (sc != null) sc = Math.max(55, Math.min(160, Math.round(sc)));
    var areas = (ans.areas || []).filter(function (k) { return PRACTICE.some(function (p) { return p.k === k; }); });
    var hours = num(ans.hours); hours = hours == null ? 0 : Math.max(0, Math.min(60, Math.round(hours * 2) / 2));
    var sessions = num(ans.sessions); sessions = sessions == null ? 0 : Math.max(0, Math.min(21, Math.round(sessions)));
    var bag = (ans.bag || []).filter(function (c) { return c && c.code && num(c.carry) > 0; }).map(function (c) {
      var o = { code: String(c.code), carry: Math.round(num(c.carry)) }; if (c.cat) o.cat = c.cat; if (num(c.total) > 0) o.total = Math.round(num(c.total)); return o; });
    return { id: 'bl-' + now.toString(36), date: iso(now), hcp: h, noHcp: !!ans.noHcp || h == null, score: sc,
      practice: { sessions: sessions, hours: hours, areas: areas }, bag: bag, track: ans.track || null, v: 1 };
  }
  // the handicap to estimate from: the handicap, else from a usual score, else null
  function hcpOf(rec) { if (!rec) return null; if (rec.hcp != null) return rec.hcp; if (rec.score != null) return r1((rec.score - CFG.scoreZero) / CFG.lossPer); return null; }
  function expectedScore(rec) { var h = hcpOf(rec); if (h == null) return null; if (rec.hcp == null && rec.score != null) return rec.score; return r1(CFG.par + h + CFG.gap0 + CFG.gapPer * Math.max(0, h)); }
  // strokes gained a round against the benchmark, per spoke (negative = losing)
  function sgBySpoke(rec, bl) { var h = hcpOf(rec); if (h == null) return null; var loss = CFG.lossPer * h + (BENCH_PLUS[bl] != null ? BENCH_PLUS[bl] : BENCH_PLUS.pga), o = {};
    Object.keys(SHARE).forEach(function (k) { o[k] = -loss * SHARE[k]; }); return o; }
  function sgTotal(rec, bl) { var s = sgBySpoke(rec, bl); return s ? Object.keys(s).reduce(function (t, k) { return t + s[k]; }, 0) : null; }
  function trendArea(rec, bl) { var s = sgBySpoke(rec, bl); if (!s) return null; var o = {}; Object.keys(TREND_AREAS).forEach(function (a) { o[a] = TREND_AREAS[a].reduce(function (t, k) { return t + s[k]; }, 0); }); return o; }
  // practice minutes a week per spoke, from the hours and the areas picked (no areas picked = an even typical split)
  function practiceMin(rec) {
    var o = {}; Object.keys(SHARE).forEach(function (k) { o[k] = 0; }); if (!rec || !rec.practice || !(rec.practice.hours > 0)) return o;
    var P = rec.practice.areas && rec.practice.areas.length ? PRACTICE.filter(function (p) { return rec.practice.areas.indexOf(p.k) >= 0; }) : PRACTICE, W = P.reduce(function (t, p) { return t + p.w; }, 0);
    P.forEach(function (p) { Object.keys(p.spokes).forEach(function (k) { o[k] += rec.practice.hours * 60 * p.w / W * p.spokes[k]; }); }); return o;
  }
  function practiceHoursByArea(rec) { var m = practiceMin(rec), o = {}; Object.keys(TREND_AREAS).forEach(function (a) { o[a] = TREND_AREAS[a].reduce(function (t, k) { return t + m[k]; }, 0) / 60; }); return o; }
  // how many rounds the baseline is worth after n real rounds
  function weight(n) { return CFG.W0 * Math.max(0, 1 - (n || 0) / CFG.FADE); }
  // the baseline's share of the plan's "need" after n rounds (0…planW)
  function planShare(n) { return CFG.planW * weight(n) / CFG.W0; }

  // ---- what Trends and the plan get ----
  // → { t, score, area: { drive…putt }, pracH: { drive…putt }, pracAll } (score / area null without a handicap estimate)
  function forTrends(rec, bl) { if (!rec) return null; var A = trendArea(rec, bl), H = practiceHoursByArea(rec);
    return { t: Date.parse(rec.date), score: expectedScore(rec), area: A, pracH: H, pracAll: rec.practice ? rec.practice.hours || 0 : 0, sessions: rec.practice ? rec.practice.sessions || 0 : 0 }; }
  function forPlan(rec, bl) { if (!rec) return null; var S = sgBySpoke(rec, bl); return { t: Date.parse(rec.date), sg: S, weekMin: rec.practice && rec.practice.hours > 0 ? Math.round(rec.practice.hours * 60) : null, areas: rec.practice ? rec.practice.areas : [] }; }
  // round points (trends.roundPoints) blended with the baseline: a baseline dot first, and each round's 3-round average pulled toward
  // the baseline by its weight after that many rounds. pts: [{ t, v, avg, … }] oldest first; b: the baseline value
  function blendPoints(pts, b, t, lineRounds) {
    if (b == null || !isFinite(b)) return pts; lineRounds = lineRounds || 3; var seen = [];
    var out = [{ t: t, v: b, avg: b, base: true, id: 'baseline', bw: CFG.W0 }];
    pts.forEach(function (p, i) { seen.push(p.v); var L = seen.slice(-lineRounds), w = weight(i + 1), s = L.reduce(function (a, x) { return a + x; }, 0);
      out.push(Object.assign({}, p, { avg: (s + w * b) / (L.length + w), raw: s / L.length, bw: w })); });
    return out.filter(function (p) { return !p.base || !pts.length || p.t <= pts[0].t; }).sort(function (a, c) { return a.t - c.t; });
  }

  // ---- storage: { <player lowercase>: { first, cur, hist: [records, oldest first] } } ----
  function all(ST) { try { var o = JSON.parse(ST.getItem(KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function of(ST, who) { return all(ST)[lc(who)] || null; }
  function current(ST, who) { var B = of(ST, who); return B ? B.cur : null; }
  function first(ST, who) { var B = of(ST, who); return B ? B.first : null; }
  function put(ST, who, rec) { var A = all(ST), k = lc(who), B = A[k] || { first: null, cur: null, hist: [] };
    if (!B.first) B.first = rec; B.cur = rec; B.hist = (B.hist || []).concat([rec]).slice(-24); A[k] = B; try { ST.setItem(KEY, JSON.stringify(A)); } catch (e) {} return B; }
  // an update: the current answers with some changed → a new dated record (the first one is kept as it was)
  function update(ST, who, patch, now) { var c = current(ST, who) || make({}, now), ans = answersOf(c); Object.keys(patch || {}).forEach(function (k) { ans[k] = patch[k]; }); return put(ST, who, make(ans, now)); }
  function answersOf(rec) { return { hcp: rec.hcp, noHcp: rec.hcp == null, score: rec.score, sessions: rec.practice.sessions, hours: rec.practice.hours, areas: rec.practice.areas.slice(), bag: rec.bag.slice(), track: rec.track }; }
  function remove(ST, who) { var A = all(ST); delete A[lc(who)]; try { ST.setItem(KEY, JSON.stringify(A)); } catch (e) {} }
  function rename(ST, from, to) { var A = all(ST); if (A[lc(from)] && lc(from) !== lc(to)) { A[lc(to)] = A[lc(from)]; delete A[lc(from)]; try { ST.setItem(KEY, JSON.stringify(A)); } catch (e) {} } }

  // ---- words ----
  function hcpText(h) { return h == null ? 'Not sure' : h < 0 ? '+' + r1(-h) : String(r1(h)); }
  function describe(rec) {
    if (!rec) return [];
    var P = rec.practice || {}, areas = PRACTICE.filter(function (p) { return (P.areas || []).indexOf(p.k) >= 0; }).map(function (p) { return p.name; });
    return [['Handicap', rec.hcp != null ? hcpText(rec.hcp) : rec.score != null ? 'Not sure · shoots about ' + rec.score : 'Not sure'],
      ['Practice', P.hours > 0 ? (P.sessions ? P.sessions + ' session' + (P.sessions === 1 ? '' : 's') + ', ' : '') + (P.hours % 1 ? P.hours.toFixed(1) : P.hours) + ' h a week' : 'None yet'],
      ['Practices', areas.length ? areas.join(', ') : '—'], ['My Bag', rec.bag.length ? rec.bag.length + ' club' + (rec.bag.length === 1 ? '' : 's') + ' with carries' : 'Not set']];
  }
  // first vs current, the lines that changed
  function compare(a, b) {
    if (!a || !b || a.id === b.id) return []; var out = [], ha = hcpOf(a), hb = hcpOf(b);
    if (ha != null && hb != null && Math.abs(ha - hb) >= 0.1) out.push({ k: 'hcp', label: 'Handicap', from: hcpText(ha), to: hcpText(hb), better: hb < ha });
    var pa = a.practice.hours || 0, pb = b.practice.hours || 0; if (Math.abs(pa - pb) >= 0.5) out.push({ k: 'hours', label: 'Practice a week', from: pa + ' h', to: pb + ' h', better: pb > pa });
    var ca = {}, cb = {}; a.bag.forEach(function (c) { ca[c.code] = c.carry; }); b.bag.forEach(function (c) { cb[c.code] = c.carry; });
    Object.keys(cb).forEach(function (k) { if (ca[k] && Math.abs(ca[k] - cb[k]) >= 3) out.push({ k: 'club:' + k, label: k + ' carry', from: ca[k] + ' yd', to: cb[k] + ' yd', better: cb[k] > ca[k] }); });
    return out;
  }
  // the "Building your profile" steps (what actually happens, in order) – the ring fills through them
  function buildSteps(rec, opts) { opts = opts || {}; var S = ['Saving your baseline'];
    if (hcpOf(rec) != null) S.push('Estimating strokes gained by area');
    if (rec.bag.length) S.push('Loading ' + rec.bag.length + ' club distance' + (rec.bag.length === 1 ? '' : 's'));
    if (opts.plan) S.push('Building your practice plan'); S.push('Starting your Trends'); return S; }

  var api = { KEY: KEY, CFG: CFG, BENCH_PLUS: BENCH_PLUS, SHARE: SHARE, TREND_AREAS: TREND_AREAS, PRACTICE: PRACTICE, CLUBS: CLUBS, DAY: DAY,
    make: make, hcpOf: hcpOf, expectedScore: expectedScore, sgBySpoke: sgBySpoke, sgTotal: sgTotal, trendArea: trendArea, practiceMin: practiceMin, practiceHoursByArea: practiceHoursByArea,
    weight: weight, planShare: planShare, forTrends: forTrends, forPlan: forPlan, blendPoints: blendPoints,
    all: all, of: of, current: current, first: first, put: put, update: update, answersOf: answersOf, remove: remove, rename: rename,
    hcpText: hcpText, describe: describe, compare: compare, buildSteps: buildSteps };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BASELINE = api;
})(typeof self !== 'undefined' ? self : this);

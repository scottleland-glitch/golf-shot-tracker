// v166 Short game test: a fixed monthly check-up of putting, chipping, bunker play and wedges (30-100 yd).
// Same stations, same shots, every time, so a skill that starts to slip shows up test over test.
//  - Engine (pure, tested in node: tests/shortgame.test.js): STATIONS, score(), compare(), interpret().
//    Every shot is scored as strokes gained against the golfer's benchmark (the same tables the rounds use), so the
//    benchmark is "0" on every station. Skills are also shown in plain units: feet away, putts made, balls in the ladder.
//  - Pictures (pure strings): spiderSVG, sparkSVG, compassSVG.
//  - ui(env): the screens (hub, guided test, result). app.js supplies storage, the player and render().
(function (root) {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function mean(a) { return a.length ? a.reduce(function (t, v) { return t + v; }, 0) / a.length : null; }
  function r1(v) { return (Math.round(v * 10) / 10).toFixed(1); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  // ---------- the test ----------
  var COMPASS_D = [3, 5, 7, 9], WEDGE_D = [30, 45, 60, 80, 100], LAG_D = [30, 40, 50], LAG_N = 5, LADDER_TRIES = 3, OVER_YD = 10, FLOP_SHORT_YD = 10, MAX_FT = 200, UD_BALLS = 10;
  // v174 (Scott): up and down – 10 balls scattered around the green, only the count is entered. Its benchmark is worked out from the
  // same strokes tables as everything else, over a fixed spread of spots like the ones the golfer scatters: up and down ≈ 3 − expected strokes.
  var UD_SPOTS = [['fairway', 5], ['fairway', 10], ['fairway', 20], ['fairway', 30], ['rough', 8], ['rough', 15], ['rough', 25], ['sand', 10], ['sand', 20], ['rough', 12]];
  // v168 (Scott): "way off" is against the player's OWN usual – the benchmark is a lofty goal, and someone always 0.8 behind it
  // learns nothing from a red box every month. A check is way off when it loses this many more strokes a shot than the player's
  // usual (the last six tests that had it). Until there are two earlier tests there is no usual, so it falls back to the benchmark.
  var WAY_OFF = 0.25, WAY_MIN_HIST = 2;
  var MISS_WHY = { long: 'missed long – a speed miss, too firm', short: 'missed short – not getting it to the hole', left: 'missed left – a line or aim miss', right: 'missed right – a line or aim miss',
    high: 'missed on the high side – too much break played (or too soft)', low: 'missed on the low side – not enough break played (or too firm)', lagLong: 'finished long – too firm', lagShort: 'finished short – too soft' };
  var WEDGE_WHY = { long: 'flew long – too much carry for the number', short: 'came up short – not enough carry', left: 'missed left – a direction miss', right: 'missed right – a direction miss' };
  var LADDER_SLOPES = [{ k: 'flat', name: 'Flat' }, { k: 'up', name: 'Uphill' }, { k: 'down', name: 'Downhill' }];
  // The four lines of the short-putt station. up = ball below the hole (putting uphill); bl / br = side lines.
  var LINES = [{ k: 'up', name: 'Uphill', straight: true }, { k: 'br', name: 'Breaks right', straight: false },
    { k: 'down', name: 'Downhill', straight: true }, { k: 'bl', name: 'Breaks left', straight: false }];
  var LINE = {}; LINES.forEach(function (l) { LINE[l.k] = l; });
  function rep(n, f) { var o = []; for (var i = 0; i < n; i++) o.push(f(i)); return o; }
  var CATS = [{ k: 'putting', name: 'Putting' }, { k: 'chipping', name: 'Chipping' }, { k: 'bunker', name: 'Bunker' }, { k: 'wedge', name: 'Wedges' }];
  var STATIONS = [
    { id: 'lag', cat: 'putting', kind: 'lag', name: 'Lag putts', lie: 'green', unit: 'ft',
      // v168 (Scott): balls from a spot all hit before walking up – then score them and move back (less walking). v311: five a spot (was three)
      shots: LAG_D.reduce(function (o, d) { return o.concat([1, 2, 3, 4, 5].map(function (b) { return { dist: d, ball: b, label: d + ' ft · ball ' + b }; })); }, []),
      setup: ['Pick one hole. Mark spots 30, 40 and 50 ft away (10, 13 and 17 paces).', 'Push a tee in at 3 ft and at 6 ft from the hole (a putter is about 3 ft). From 30 ft, putt all five balls, full routine on each. Then walk up and count them: how many inside 3 ft (holed counts), and the rest short or long, 3–6 ft or past 6 ft.', 'Then do the same from 40 ft and from 50 ft.'] },
    { id: 'ladder', cat: 'putting', kind: 'ladder', name: 'Speed ladder',
      // v168 (Scott): one flat ladder, one uphill, one downhill (a 2–3% slope) – speed leaks often hide on slopes
      shots: LADDER_SLOPES.map(function (x) { return { slope: x.k, label: x.name }; }),
      setup: ['Three ladders: one on flat ground, one uphill and one downhill. For the slopes find a steady 2–3% slope – a gentle one where a ball left still just starts to roll.', 'Lay a club or a line of tees 6 ft away and another 30 ft away.', 'The first ball must pass the 6 ft line. Every ball after that must finish past the ball before it.', 'It ends when a ball finishes short of the last one, or runs past 30 ft. Count the good balls.'] },
    { id: 'compass', cat: 'putting', kind: 'compass', name: 'Short and breaking putts', lie: 'green',
      shots: [].concat.apply([], COMPASS_D.map(function (d) { return LINES.map(function (l) { return { dist: d, line: l.k, label: d + ' ft · ' + l.name.toLowerCase() }; }); })),
      setup: ['Find a hole on a 1 to 2 degree slope and work out which way is straight downhill.', 'Four lines of tees at 3, 5, 7 and 9 ft: one straight below the hole, one straight above, one out each side.', 'One putt from each tee, working around the hole at each distance. Tap what happened.'] },
    { id: 'chipShort', cat: 'chipping', kind: 'leave', name: 'Short chips', lie: 'fairway', dist: 10, n: 5,
      setup: ['From short grass about 10 yd from the hole (10 paces).', 'Mark circles 3 ft and 6 ft from the hole with a few tees.', 'Hit all five, then count them: how many inside 3 ft, 3–6 ft and outside 6 ft.'] },
    { id: 'chipLong', cat: 'chipping', kind: 'leave', name: 'Long chips', lie: 'fairway', dist: 25, n: 5,
      setup: ['From short grass about 25 yd from the hole.', 'Mark circles 6 ft and 10 ft from the hole with a few tees (two putter lengths, and a bit over three).', 'Hit all five, then count them: how many inside 6 ft, 6–10 ft and outside 10 ft.'] },
    { id: 'flop', cat: 'chipping', kind: 'leave', name: 'Flop over a bunker', lie: 'fairway', dist: 15, n: 5,
      setup: ['About 15 yd from the hole with a bunker (or your bag) between you and a close pin.', 'Mark circles 3 ft and 6 ft from the hole with a few tees.', 'Hit all five, then count them: how many inside 3 ft, 3–6 ft and outside 6 ft.', 'If a ball doesn’t carry onto the green, tap Didn’t reach the green – it costs about a stroke, so it counts for a lot.'] },
    { id: 'rough', cat: 'chipping', kind: 'leave', name: 'Chips from rough', lie: 'rough', dist: 15, n: 5,
      setup: ['From the rough about 15 yd from the hole. Drop each ball, do not place it.', 'Mark circles 6 ft and 10 ft from the hole with a few tees.', 'Hit all five, then count them: how many inside 6 ft, 6–10 ft and outside 10 ft.'] },
    { id: 'bkShort', cat: 'bunker', kind: 'bunker', name: 'Short bunker shots', lie: 'sand', dist: 10, n: 5,
      setup: ['Greenside bunker, about 10 yd to the hole.', 'Five balls. Enter the feet away, or tap Still in sand or Over the green.'] },
    { id: 'bkLong', cat: 'bunker', kind: 'bunker', name: 'Long bunker shots', lie: 'sand', dist: 25, n: 5,
      setup: ['Greenside bunker, about 25 yd to the hole.', 'Five balls. Enter the feet away, or tap Still in sand or Over the green.'] },
    { id: 'updown', cat: 'chipping', kind: 'updown', name: 'Up and down', balls: UD_BALLS, shots: [{ label: UD_BALLS + ' balls' }],
      setup: ['Scatter 10 balls around the green: different distances (5 to 30 yd) and different lies – fringe, rough, a tight lie, a bunker, one or two short-sided.', 'Play each ball out until it’s in the hole, full routine, no do-overs.', 'Count the ones you got up and down – in the hole in two shots or fewer – and enter the count. No shot-by-shot entry.'] },
    { id: 'wedge', cat: 'wedge', kind: 'wedge', name: 'Wedges', lie: 'fairway', unit: 'ft',
      shots: [].concat.apply([], rep(3, function () { return WEDGE_D.map(function (d) { return { dist: d, label: d + ' yd' }; }); })),
      setup: ['From the fairway to one flag. Measure 30, 45, 60, 80 and 100 yd.', 'Three balls from each distance, in the order shown.', 'Enter the feet away, then tap where it finished from the hole (long, short, left, right).'] }
  ];
  STATIONS.forEach(function (s) { if (!s.shots) s.shots = rep(s.n, function (i) { return { dist: s.dist, label: 'Ball ' + (i + 1) }; }); });
  var STATION = {}; STATIONS.forEach(function (s) { STATION[s.id] = s; });
  // v311 (Scott): lag putts and chips are scored by zone – one tap a ball, no measuring. Rings in feet: [inner, outer].
  // Lag, short chips and flop: inside 3 · 3–6 · outside 6. Long chips and rough (farther or a worse lie): inside 6 · 6–10 · outside 10.
  // The inner ring sits at about the benchmark's break-even leave (neutralLeave), so inside it you gained on the benchmark.
  var ZONES = { lag: [3, 6], chipShort: [3, 6], flop: [3, 6], chipLong: [6, 10], rough: [6, 10] };
  var ZONE_KEYS = ['holed', 'in', 'mid', 'out'];
  // strokes gained from a zone: the typical leave in it – holed 0, inside the inner ring ≈ 0.6 of it (about 2 ft inside 3), between the
  // rings their middle, past the outer ring 1.5 × it (about 9 ft past 6). Close enough for a monthly test; old tests (exact feet) are
  // put in their zone first, so every test is scored the same way.
  function zoneFt(z, ring) { return z === 'holed' ? 0 : z === 'in' ? ring[0] * 0.6 : z === 'mid' ? (ring[0] + ring[1]) / 2 : ring[1] * 1.5; }
  function zoneOf(st, e) { var r = ZONES[st.id]; if (!r || !e || e.res) return null; if (ZONE_KEYS.indexOf(e.zone) >= 0) return e.zone;
    if (e.ft == null) return null; return e.ft === 0 ? 'holed' : e.ft <= r[0] ? 'in' : e.ft <= r[1] ? 'mid' : 'out'; }
  function zoneLabel(st, z) { var r = ZONES[st.id]; return z === 'holed' ? 'In the hole' : z === 'in' ? 'Inside ' + r[0] + ' ft' : z === 'mid' ? r[0] + '–' + r[1] + ' ft' : 'Outside ' + r[1] + ' ft'; }
  // the feet a shot is scored from: its zone's typical leave (zone stations) or the feet entered
  function scoreFt(st, e) { var z = zoneOf(st, e); return z ? zoneFt(z, ZONES[st.id]) : e.ft; }
  // shots per entry: the up and down entry is 10 balls
  function weight(st) { return st.balls || 1; }
  var TOTAL = STATIONS.reduce(function (t, s) { return t + s.shots.length * weight(s); }, 0);
  // tests from before v174 had no up and down station: it is not part of them (not missing shots)
  function inTest(test, st) { return st.id !== 'updown' || !!test.ud; }
  // v311: a test from before v311 had 3 lag balls a spot (l3) – the 4th and 5th slots aren't part of it
  function slotIn(test, st, i) { return !(st.id === 'lag' && test.l3 && i % LAG_N >= 3); }
  function slots(test, st) { return test.shots[st.id].filter(function (e, i) { return slotIn(test, st, i); }); }
  function totalOf(test) { return STATIONS.reduce(function (t, s) { return t + (inTest(test, s) ? s.shots.filter(function (x, i) { return slotIn(test, s, i); }).length * weight(s) : 0); }, 0); }

  // The skills the test reports. better: 'low' = fewer feet is better, 'high' = more is better.
  var SKILLS = [
    { k: 'lag', cat: 'putting', name: 'Lag putting', unit: 'made', of: 15, inside: 3, byDist: true, better: 'high', thr: 2, drill: 'Putt to a 3-foot circle from 30, 40 and 50 ft. Aim to get 8 of 10 inside it.' },
    { k: 'speed', cat: 'putting', name: 'Speed ladder', unit: 'balls', better: 'high', thr: 1.5, drill: 'Run the speed ladder three times at the end of every putting session.' },
    { k: 'short', cat: 'putting', name: 'Short putts', unit: 'made', of: 8, better: 'high', thr: 2, drill: 'Gate drill: two tees just wider than the ball, 2 ft in front of it. Roll 20 straight putts from 5 ft through the gate.' },
    { k: 'brk', cat: 'putting', name: 'Breaking putts', unit: 'made', of: 8, better: 'high', thr: 2, drill: 'Circle drill on a slope: 8 balls around the hole at 5 ft. Pick a start point for each and finish the circle.' },
    { k: 'chipShort', cat: 'chipping', name: 'Short chips', unit: 'made', of: 5, inside: 3, better: 'high', thr: 1, drill: 'Land ten 10-yard chips on a towel a third of the way to the hole.' },
    { k: 'chipLong', cat: 'chipping', name: 'Long chips', unit: 'made', of: 5, inside: 6, better: 'high', thr: 1, drill: 'From 25 yd, chip three balls each with three different clubs and note which one finishes closest.' },
    { k: 'flop', cat: 'chipping', name: 'Flop over a bunker', unit: 'made', of: 5, inside: 3, better: 'high', thr: 1, drill: 'Ten high shots over your bag to a towel. Open the face first, then take your grip.' },
    { k: 'rough', cat: 'chipping', name: 'Chips from rough', unit: 'made', of: 5, inside: 6, better: 'high', thr: 1, drill: 'Drop ten balls in the rough and play each as it lies. Watch how far each one runs out.' },
    { k: 'bkShort', cat: 'bunker', name: 'Short bunker', unit: 'ft', better: 'low', thr: 1.5, drill: 'Draw a line in the sand 2 in behind the ball. Ten shots: enter the sand on the line, land the ball on a towel.' },
    { k: 'bkLong', cat: 'bunker', name: 'Long bunker', unit: 'ft', better: 'low', thr: 2, drill: 'Ten 25-yard bunker shots with a squarer face and a full finish. Count how many reach the hole.' },
    { k: 'bkOn', cat: 'bunker', name: 'Bunker shots on the green', unit: 'made', of: 10, better: 'high', thr: 2, drill: 'Ten bunker shots to the middle of the green. Splash the sand, do not pick the ball: every one must finish on the putting surface.' },
    { k: 'updown', cat: 'chipping', name: 'Up and down', unit: 'made', of: UD_BALLS, better: 'high', thr: 2, drill: 'Up-and-down game: scatter 9 balls around the green, play each one out and keep score. Beat your last total.' },
    { k: 'wedge', cat: 'wedge', name: 'Wedge proximity', unit: 'ft', better: 'low', thr: 2, drill: 'Wedge ladder: three balls each to 30, 45, 60, 80 and 100 yd. Write down the swing length that carries each number.' }
  ];
  var SKILL = {}; SKILLS.forEach(function (s) { SKILL[s.k] = s; });

  // ---------- stored tests ----------
  // { id, date, player, baseline, cond: { green, wind }, done, shots: { stationId: [entry | null] } }
  // entry: lag { zone, dir: 'short'|'long'|'' } (v311; older: { ft, dir }) · chips { zone } (older { ft }) · ladder { n } · compass { made, miss } · leave { ft } · bunker { ft } | { res: 'sand'|'over' } · wedge { ft, dir }
  function validEntry(st, e) {
    if (!e || typeof e !== 'object') return null;
    var ft = Number(e.ft), okFt = e.ft != null && e.ft !== '' && isFinite(ft) && ft >= 0 && ft <= MAX_FT;
    if (st.kind === 'ladder' || st.kind === 'updown') { var n = Math.round(Number(e.n)), max = st.kind === 'updown' ? UD_BALLS : 40; return e.n != null && isFinite(n) && n >= 0 && n <= max ? { n: n } : null; }
    if (st.kind === 'compass') return typeof e.made === 'boolean' ? (e.made ? { made: true } : { made: false, miss: /^(short|long|left|right|high|low)$/.test(e.miss) ? e.miss : '' }) : null;
    if (st.kind === 'bunker' && (e.res === 'sand' || e.res === 'over')) return { res: e.res };
    if (st.id === 'flop' && e.res === 'short') return { res: 'short' }; // v168: didn't reach the green – in the bunker it was going over
    if (ZONES[st.id] && ZONE_KEYS.indexOf(e.zone) >= 0) { var zo = { zone: e.zone }; if (st.kind === 'lag') zo.dir = e.zone !== 'holed' && e.zone !== 'in' && (e.dir === 'short' || e.dir === 'long') ? e.dir : ''; return zo; } // v311
    if (!okFt) return null;
    if (st.kind === 'lag') return { ft: ft, dir: e.dir === 'short' || e.dir === 'long' ? e.dir : '' };
    if (st.kind === 'wedge') return { ft: ft, dir: /^(long|short)?(left|right)?$/.test(e.dir || '') ? e.dir || '' : '' };
    return { ft: ft };
  }
  function validTests(list) {
    return (Array.isArray(list) ? list : []).filter(function (t) { return t && typeof t.id === 'string' && t.id && typeof t.date === 'string' && !isNaN(Date.parse(t.date)) && t.shots && typeof t.shots === 'object'; })
      .map(function (t) {
        var src = t.shots; if (!(t.v >= 2) && Array.isArray(src.lag)) src = Object.assign({}, src, { lag: lagV2(src.lag) });
        var l3 = t.l3 === true || (!(t.v >= 4) && Array.isArray(src.lag) && src.lag.length <= 9); if (!(t.v >= 4) && Array.isArray(src.lag)) src = Object.assign({}, src, { lag: lag5(src.lag) }); // v311: 3 balls a spot → slots for 5
        var shots = {}; STATIONS.forEach(function (st) { var a = Array.isArray(src[st.id]) ? src[st.id] : []; shots[st.id] = st.shots.map(function (x, i) { return validEntry(st, a[i]); }); });
        var c = t.cond || {};
        // sl: ladders were flat / uphill / downhill (tests started from v168 on); before that all three were flat attempts
        return { v: 4, l3: l3 || undefined, sl: slopeLadders(t), ud: t.ud === true, id: t.id, date: t.date, player: String(t.player || ''), baseline: String(t.baseline || ''), done: !!t.done,
          cond: { green: /^(slow|medium|fast)$/.test(c.green) ? c.green : '', wind: /^(calm|breezy|windy)$/.test(c.wind) ? c.wind : '' }, shots: shots,
          skip: skipOf(t.skip), u: Number(t.u) > 0 ? Number(t.u) : undefined };
      });
  }
  // tests saved before v168 kept lag putts in a mixed order (30, 40, 50, 40, 50, 30, 50, 30, 40) – move each into its distance's slots
  var LAG_OLD = [30, 40, 50, 40, 50, 30, 50, 30, 40];
  // v170 fix: v168 saved its tests as v: 2 but without the sl flag, so their uphill / downhill ladders showed "not tested".
  // v: 3 (v170 on) stores sl for sure. A v: 2 test is sloped unless it says otherwise – and anything dated after v168
  // went out is sloped even if v169 re-saved it with sl: false. Tests with no v are from before v168: all flat.
  var V168_OUT = Date.parse('2026-11-10T05:38:54Z');
  function slopeLadders(t) { if (t.v >= 3) return !!t.sl; /* v4 (v311) too */ if (t.v === 2) return t.sl !== false || Date.parse(t.date) >= V168_OUT; return !!t.sl; }
  // v311: tests before v311 had 3 lag balls from each spot (9 slots); now 5 (15). Old balls go in the first 3 of each spot's 5, the
  // other two stay empty – they don't count, so an old spot reads "2 of 3", a new one "4 of 5".
  function skipOf(k) { var o = {}; if (k && typeof k === 'object') Object.keys(k).forEach(function (id) { if (STATION[id] && k[id]) o[id] = 1; }); return Object.keys(o).length ? o : undefined; } // v312: stations skipped
  function lag5(a) { var out = []; for (var g = 0; g < LAG_D.length; g++) for (var b = 0; b < LAG_N; b++) out.push(b < 3 && a[g * 3 + b] != null ? a[g * 3 + b] : null); return out; }
  function lagV2(a) { var out = [], used = {}; LAG_OLD.forEach(function (d, i) { var g = LAG_D.indexOf(d), k = used[d] || 0; used[d] = k + 1; out[g * 3 + k] = a[i] == null ? null : a[i]; });
    for (var i = 0; i < 9; i++) if (out[i] === undefined) out[i] = null; return out; }
  function mergeTests(existing, incoming) {
    var have = {}, out = validTests(existing); out.forEach(function (t) { have[t.id] = 1; });
    var added = 0; validTests(incoming).forEach(function (t) { if (!have[t.id]) { have[t.id] = 1; out.push(t); added++; } });
    return { tests: out, added: added };
  }
  function blank(id, date, player, baseline) { return validTests([{ id: id, date: date, player: player, baseline: baseline, sl: true, ud: true, shots: {} }])[0]; }
  function entered(test) { return STATIONS.reduce(function (t, st) { return t + (inTest(test, st) ? slots(test, st).filter(Boolean).length * weight(st) : 0); }, 0); }
  function stationDone(test, st) { return !inTest(test, st) || !!(test.skip && test.skip[st.id]) || slots(test, st).every(Boolean); }
  // first station with a shot still to enter, and that shot
  function nextOpen(test) {
    for (var i = 0; i < STATIONS.length; i++) { if (!inTest(test, STATIONS[i])) continue; if (test.skip && test.skip[STATIONS[i].id]) continue; var a = test.shots[STATIONS[i].id]; for (var j = 0; j < a.length; j++) if (!a[j] && slotIn(test, STATIONS[i], j)) return { st: i, i: j }; }
    return null;
  }

  // ---------- scoring ----------
  // The leave (ft) a benchmark player averages in strokes-gained terms: where one more putt costs what the shot was worth.
  function neutralLeave(SG, lie, dist, bl) {
    var target = SG.expected(lie, dist, bl) - 1, lo = 1, hi = 90;
    if (target <= SG.expected('green', lo, bl)) return lo;
    if (target >= SG.expected('green', hi, bl)) return hi;
    for (var i = 0; i < 30; i++) { var mid = (lo + hi) / 2; if (SG.expected('green', mid, bl) < target) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }
  function shotSG(SG, bl, st, spec, e) {
    if (st.kind === 'ladder' || st.kind === 'updown') return null;
    var start = SG.expected(st.lie, spec.dist, bl);
    if (st.kind === 'compass') return start - (e.made ? 1 : 2);
    if (e.res === 'sand') return -1;
    if (e.res === 'over') return start - 1 - SG.expected('rough', OVER_YD, bl);
    if (e.res === 'short') return start - 1 - SG.expected('sand', FLOP_SHORT_YD, bl); // still has the bunker shot: usually about a stroke lost
    var f = scoreFt(st, e); return start - 1 - (f > 0 ? SG.expected('green', f, bl) : 0); // v311: zone stations score from the zone's typical leave
  }
  function udBench(SG, bl) { return clamp(mean(UD_SPOTS.map(function (p) { return 3 - SG.expected(p[0], p[1], bl); })), 0.05, 0.95); }
  function idx(sgPerShot) { return sgPerShot == null ? null : clamp(100 + sgPerShot * 100, 10, 130); } // 100 = the benchmark
  function score(test, SG, bl) {
    bl = SG.baseline(bl || test.baseline).id;
    var rows = []; // every entered shot: { st, spec, e, sg }
    STATIONS.forEach(function (st) { test.shots[st.id].forEach(function (e, i) { if (e) rows.push({ st: st, spec: st.shots[i], e: e, sg: shotSG(SG, bl, st, st.shots[i], e) }); }); });
    var of = function (id) { return rows.filter(function (r) { return r.st.id === id; }); };
    var sgOf = function (L) { var a = L.filter(function (r) { return r.sg != null; }).map(function (r) { return r.sg; }); return a.length ? mean(a) : null; };
    var ftOf = function (L) { var a = L.filter(function (r) { return !r.e.res && scoreFt(r.st, r.e) != null; }).map(function (r) { return scoreFt(r.st, r.e); }); return a.length ? mean(a) : null; };
    // v311: zone counts, and the benchmark's expected count inside the inner ring – its leaves modelled as a Rayleigh spread whose mean is its
    // break-even leave (neutralLeave): P(inside r) = 1 − exp(−π r² / 4 L²)
    var zc = function (L) { var o = { holed: 0, in: 0, mid: 0, out: 0, miss: 0 }; L.forEach(function (r) { var z = zoneOf(r.st, r.e); if (z) o[z]++; else o.miss++; }); o.inside = o.holed + o.in; o.n = L.length; return o; };
    var pIn = function (r, L) { return 1 - Math.exp(-Math.PI * r * r / (4 * L * L)); };
    var S = {};
    var put = function (k, L, value, extra) { var sg = sgOf(L), o = { k: k, n: L.length, value: L.length ? value : null, sg: sg, index: idx(sg) }; if (extra) for (var q in extra) o[q] = extra[q]; S[k] = o; };
    var lag = of('lag'), lz = zc(lag); put('lag', lag, lz.inside, { of: lag.length, inside: 3, zones: lz, ring: ZONES.lag, estFt: ftOf(lag),
      byDist: LAG_D.map(function (d) { var L = lag.filter(function (r) { return r.spec.dist === d; }); return { dist: d, n: L.length, inside: zc(L).inside }; }), // v311: each spot on its own
      bench: lag.reduce(function (t, r) { return t + pIn(3, neutralLeave(SG, 'green', r.spec.dist, bl)); }, 0) });
    var lad = of('ladder'), tries = lad.map(function (r) { return r.e.n; });
    S.speed = { k: 'speed', n: lad.length, value: tries.length ? mean(tries) : null, sg: null, index: null, tries: tries, best: tries.length ? Math.max.apply(null, tries) : null,
      bySlope: test.sl ? LADDER_SLOPES.map(function (x) { var r = lad.filter(function (q) { return q.spec.slope === x.k; })[0]; return { k: x.k, name: x.name, n: r ? r.e.n : null }; }) : null };
    var comp = of('compass'), str = comp.filter(function (r) { return LINE[r.spec.line].straight; }), brk = comp.filter(function (r) { return !LINE[r.spec.line].straight; });
    var made = function (L) { return L.filter(function (r) { return r.e.made; }).length; };
    var bench = function (L) { return L.reduce(function (t, r) { return t + clamp(2 - SG.expected('green', r.spec.dist, bl), 0, 1); }, 0); };
    put('short', str, made(str), { of: str.length, bench: bench(str) }); put('brk', brk, made(brk), { of: brk.length, bench: bench(brk) });
    ['chipShort', 'chipLong', 'flop', 'rough'].forEach(function (id) { var L = of(id), st = STATION[id], z = zc(L), ring = ZONES[id], nl = neutralLeave(SG, st.lie, st.dist, bl);
      put(id, L, z.inside, { of: L.length, inside: ring[0], zones: z, ring: ring, estFt: ftOf(L), breakEven: nl, bench: L.length * pIn(ring[0], nl) }); }); // v311: zone counts
    ['bkShort', 'bkLong'].forEach(function (id) { var L = of(id), st = STATION[id]; put(id, L, ftOf(L), { bench: neutralLeave(SG, st.lie, st.dist, bl) }); });
    var flopShort = of('flop').filter(function (r) { return r.e.res === 'short'; }).length; S.flop.short = flopShort;
    var bk = of('bkShort').concat(of('bkLong')), sand = bk.filter(function (r) { return r.e.res === 'sand'; }).length, over = bk.filter(function (r) { return r.e.res === 'over'; }).length;
    S.bkOn = { k: 'bkOn', n: bk.length, value: bk.length ? bk.length - sand - over : null, of: bk.length, sg: null, index: bk.length ? clamp(100 - 100 * (sand + over) / bk.length * 2, 10, 100) : null, sand: sand, over: over };
    // v174: up and down – the rate against the benchmark's, each extra up and down a stroke saved (so it sits on the same index scale)
    var ud = of('updown')[0], udB = udBench(SG, bl);
    S.updown = { k: 'updown', n: ud ? UD_BALLS : 0, value: ud ? ud.e.n : null, of: UD_BALLS, bench: udB * UD_BALLS, benchRate: udB, rate: ud ? ud.e.n / UD_BALLS : null,
      cost: ud ? 1 - ud.e.n / UD_BALLS : null, sg: ud ? ud.e.n / UD_BALLS - udB : null, index: ud ? idx(ud.e.n / UD_BALLS - udB) : null };
    var wd = of('wedge'); put('wedge', wd, ftOf(wd));
    // category roll-ups: strokes gained per shot over every scored shot in the category
    var cats = {}; CATS.forEach(function (c) { var L = rows.filter(function (r) { return r.st.cat === c.k && r.sg != null; }), sg = sgOf(L);
      cats[c.k] = { k: c.k, name: c.name, n: L.length, sg: sg, index: idx(sg), of: STATIONS.filter(function (s) { return s.cat === c.k && s.kind !== 'ladder' && s.kind !== 'updown'; }).reduce(function (t, s) { return t + s.shots.length; }, 0) }; });
    // details for the pictures and the coach notes
    var cnt = function (L, f) { return L.filter(f).length; };
    var X = {
      lag: { short: cnt(lag, function (r) { return r.e.dir === 'short'; }), long: cnt(lag, function (r) { return r.e.dir === 'long'; }), inside3: lz.inside, zones: lz, n: lag.length,
        byDist: LAG_D.map(function (d) { var L = lag.filter(function (r) { return r.spec.dist === d; }), g = sgOf(L), nl = neutralLeave(SG, 'green', d, bl); return { dist: d, n: L.length, ft: ftOf(L), inside: zc(L).inside, sg: g, index: idx(g), bench: neutralLeave(SG, 'green', d, bl), benchIn: L.length * pIn(3, nl) }; }) },
      lines: LINES.map(function (l) { var L = comp.filter(function (r) { return r.spec.line === l.k; }), g = sgOf(L); return { k: l.k, name: l.name, n: L.length, made: made(L), sg: g, index: idx(g), bench: bench(L) }; }),
      byDist: COMPASS_D.map(function (d) { var L = comp.filter(function (r) { return r.spec.dist === d; }); return { dist: d, n: L.length, made: made(L) }; }),
      miss: { short: 0, long: 0, left: 0, right: 0, high: 0, low: 0 },
      bunker: { n: bk.length, sand: sand, over: over },
      wedge: { byDist: WEDGE_D.map(function (d) { var L = wd.filter(function (r) { return r.spec.dist === d; }); return { dist: d, n: L.length, ft: ftOf(L), bench: neutralLeave(SG, 'fairway', d, bl), sg: sgOf(L) }; }),
        short: cnt(wd, function (r) { return /^short/.test(r.e.dir); }), long: cnt(wd, function (r) { return /^long/.test(r.e.dir); }), left: cnt(wd, function (r) { return /left$/.test(r.e.dir); }), right: cnt(wd, function (r) { return /right$/.test(r.e.dir); }), n: wd.length }
    };
    comp.forEach(function (r) { if (!r.e.made && r.e.miss) X.miss[r.e.miss]++; });
    // v168 (Scott): every line, lag distance, station and wedge yardage, with the pattern of its misses – compare() warns when one is way off with the pattern of its misses – "why did 3 of 4 downhill putts miss?"
    var warn = [], ftTxt = function (v) { return (v >= 10 ? Math.round(v) : r1(v)) + ' ft'; }, plural = function (n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); };
    var pattern = function (tags, words) { words = words || MISS_WHY; var c = {}; tags.forEach(function (t) { if (t) c[t] = (c[t] || 0) + 1; }); var ks = Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }), n = tags.filter(Boolean).length;
      if (!n) return ''; var top = ks[0];
      if (c[top] >= 2 && c[top] / n >= 0.6) return (c[top] === n ? 'All ' + n : c[top] + ' of ' + n) + ' ' + (words[top] || top) + '.';
      return 'No single pattern: ' + ks.map(function (k) { return c[k] + ' ' + k; }).join(', ') + '.'; };
    X.lines.forEach(function (l) { if (l.n < 3 || l.sg == null) return; var L = comp.filter(function (r) { return r.spec.line === l.k; }), miss = L.filter(function (r) { return !r.e.made; });
      warn.push({ cat: 'putting', k: 'line:' + l.k, title: l.name + ' putts: ' + l.made + ' of ' + l.n + ' made', sg: l.sg, v: l.made, of: l.n, bench: Math.round(l.bench * 10) / 10, unit: 'made', why: pattern(miss.map(function (r) { return r.e.miss; })) }); });
    X.lag.byDist.forEach(function (d) { if (!d.n || d.sg == null) return; var L = lag.filter(function (r) { return r.spec.dist === d.dist && zoneOf(r.st, r.e) !== 'holed'; });
      warn.push({ cat: 'putting', k: 'lag:' + d.dist, title: 'Lag putts from ' + d.dist + ' ft: ' + d.inside + ' of ' + d.n + ' inside 3 ft', sg: d.sg, v: d.inside, of: d.n, inside: 3, bench: Math.round(d.benchIn * 10) / 10, unit: 'made', why: pattern(L.map(function (r) { return r.e.dir === 'long' ? 'lagLong' : r.e.dir === 'short' ? 'lagShort' : ''; })) }); });
    ['chipShort', 'chipLong', 'flop', 'rough', 'bkShort', 'bkLong'].forEach(function (id) { var k = S[id]; if (!k || !k.n || k.sg == null) return; var st = STATION[id], L = of(id);
      var bits = []; var sh = L.filter(function (r) { return r.e.res === 'short'; }).length, sd = L.filter(function (r) { return r.e.res === 'sand'; }).length, ov = L.filter(function (r) { return r.e.res === 'over'; }).length;
      if (sh) bits.push(plural(sh, 'shot') + ' didn’t reach the green'); if (sd) bits.push(sd + ' stayed in the sand'); if (ov) bits.push(sd ? ov + ' flew the green' : plural(ov, 'shot') + ' flew the green');
      var zs = !!ZONES[id]; // v311: chips by zone – "3 of 5 inside 3 ft"
      warn.push({ cat: st.cat, k: id, title: st.name + ': ' + (zs ? k.value + ' of ' + k.n + ' inside ' + k.inside + ' ft' : k.value == null ? 'none finished on the green' : ftTxt(k.value) + ' away on average'), sg: k.sg, v: k.value,
        bench: k.bench == null ? null : zs ? Math.round(k.bench * 10) / 10 : Math.round(k.bench), unit: zs ? 'made' : 'ft', of: zs ? k.n : undefined, inside: zs ? k.inside : undefined, why: bits.length ? cap(bits.join(', ')) + '.' : '' }); });
    if (S.updown.value != null) warn.push({ cat: 'chipping', k: 'updown', title: 'Up and down: ' + S.updown.value + ' of ' + UD_BALLS, sg: S.updown.sg, v: S.updown.value, of: UD_BALLS, bench: Math.round(S.updown.bench * 10) / 10, unit: 'made',
      why: 'Each missed green is costing about ' + r1(S.updown.cost) + ' strokes.' });
    X.wedge.byDist.forEach(function (d) { if (!d.n || d.sg == null) return; var L = wd.filter(function (r) { return r.spec.dist === d.dist && r.e.ft > 0; });
      warn.push({ cat: 'wedge', k: 'wedge:' + d.dist, title: d.dist + ' yd wedges: ' + ftTxt(d.ft) + ' away on average', sg: d.sg, v: d.ft, bench: Math.round(d.bench), unit: 'ft', why: pattern(L.map(function (r) { var m = /^(long|short)/.exec(r.e.dir || ''), sd = /(left|right)$/.exec(r.e.dir || ''); return m ? m[1] : sd ? sd[1] : ''; }), WEDGE_WHY) }); });
    return { id: test.id, date: test.date, baseline: bl, skills: S, cats: cats, extra: X, checks: warn, entered: rows.length, total: TOTAL };
  }

  // ---------- this test against the earlier ones ----------
  // prev = scores of the golfer's earlier finished tests, newest first. Positive delta = better, whatever the unit.
  function compare(cur, prev) {
    var out = {}, bestLadder = Math.max.apply(null, [cur].concat(prev).map(function (s) { return s.skills.speed.value == null ? 0 : s.skills.speed.value; }));
    SKILLS.forEach(function (sk) {
      var v = cur.skills[sk.k].value, hist = prev.map(function (s) { return s.skills[sk.k].value; }).filter(function (x) { return x != null; });
      var sign = sk.better === 'low' ? -1 : 1, o = { k: sk.k, value: v, tests: hist.length, usual: null, delta: null, status: null, trend: null, series: hist.slice(0, 11).reverse().concat(v == null ? [] : [v]) };
      if (v != null && hist.length) {
        var recent = hist.slice(0, 6); o.usual = mean(recent); o.delta = sign * (v - o.usual);
        var thr = sk.unit === 'ft' ? Math.max(sk.thr, 0.2 * o.usual) : sk.thr; o.thr = thr;
        o.status = o.delta <= -thr ? 'worse' : o.delta >= thr ? 'better' : 'same';
        o.best = sign * v >= Math.max.apply(null, hist.map(function (x) { return sign * x; }));
        // two drops in a row = slipping (and two gains in a row = improving)
        if (hist.length >= 2) { var d1 = sign * (v - hist[0]), d2 = sign * (hist[0] - hist[1]);
          o.trend = d1 <= -thr / 2 && d2 <= -thr / 2 ? 'slipping' : d1 >= thr / 2 && d2 >= thr / 2 ? 'improving' : 'steady'; }
      }
      out[sk.k] = o;
    });
    // the ladder has no benchmark: its spoke is measured against the golfer's own best
    out.speed.index = cur.skills.speed.value == null || !bestLadder ? null : clamp(100 * cur.skills.speed.value / bestLadder, 10, 100);
    out.speed.bestEver = bestLadder || null;
    var cats = {}; CATS.forEach(function (c) { var h = prev.map(function (s) { return s.cats[c.k].index; }).filter(function (x) { return x != null; }); cats[c.k] = { avgIndex: h.length >= 2 ? mean(h.slice(0, 6)) : null }; });
    var avgIdx = {}; SKILLS.forEach(function (sk) { var h = prev.map(function (s) { return sk.k === 'speed' ? (s.skills.speed.value == null || !bestLadder ? null : clamp(100 * s.skills.speed.value / bestLadder, 10, 100)) : s.skills[sk.k].index; }).filter(function (x) { return x != null; });
      avgIdx[sk.k] = h.length >= 2 ? mean(h.slice(0, 6)) : null; }); // the dashed "your average" shape needs two earlier tests
    var warn = []; (cur.checks || []).forEach(function (c) {
      var hist = prev.map(function (s) { return (s.checks || []).filter(function (x) { return x.k === c.k; })[0]; }).filter(Boolean).slice(0, 6);
      if (hist.length >= WAY_MIN_HIST) { var u = mean(hist.map(function (x) { return x.sg; }));
        if (c.sg <= u - WAY_OFF) warn.push(Object.assign({}, c, { vs: 'own', usual: mean(hist.map(function (x) { return x.v == null ? 0 : x.v; })), usualOf: hist[0].of, tests: hist.length })); }
      else if (c.sg <= -WAY_OFF) warn.push(Object.assign({}, c, { vs: 'bench' }));
    });
    return { skills: out, cats: cats, avgIndex: avgIdx, warn: warn, tests: prev.length };
  }
  function indexOf(cur, cmp, k) { return k === 'speed' ? cmp.skills.speed.index : cur.skills[k].index; }
  function fmtVal(sk, s) {
    if (!s || s.value == null) return '–';
    if (sk.byDist && s.byDist) return s.byDist.filter(function (d) { return d.n; }).map(function (d) { return d.dist + ' ft ' + d.inside + '/' + d.n; }).join(' · ') + ' inside ' + sk.inside + ' ft'; // v311 (Scott): x of 5 from each spot
    return sk.unit === 'ft' ? r1(s.value) + ' ft away' : sk.unit === 'balls' ? r1(s.value) + ' balls' : s.value + ' of ' + (s.of || sk.of) + (sk.inside ? ' inside ' + sk.inside + ' ft' : '');
  }
  function fmtNum(sk, v) { return v == null ? '–' : sk.unit === 'made' ? r1(v).replace(/\.0$/, '') : r1(v); }

  // ---------- what it means ----------
  function lean(a, b, min) { var n = a + b; if (n < min) return null; return a / n >= 0.7 ? 0 : b / n >= 0.7 ? 1 : null; }
  function interpret(cur, cmp) {
    var have = SKILLS.filter(function (sk) { return cur.skills[sk.k].value != null; });
    var row = function (sk) { var c = cmp.skills[sk.k]; return { k: sk.k, name: sk.name, cat: sk.cat, status: c.status, trend: c.trend, index: indexOf(cur, cmp, sk.k), delta: c.delta, usual: c.usual, value: cur.skills[sk.k].value, drill: sk.drill }; };
    var rows = have.map(row), by = function (f) { return rows.filter(f).sort(function (a, b) { return (a.index == null ? 100 : a.index) - (b.index == null ? 100 : b.index); }); };
    var slipping = by(function (r) { return r.trend === 'slipping'; }), worse = by(function (r) { return r.status === 'worse' && r.trend !== 'slipping'; });
    var better = by(function (r) { return r.status === 'better' || r.trend === 'improving'; }).reverse(), weak = by(function (r) { return r.index != null && r.index < 85; });
    var names = function (L) { return L.map(function (r) { return r.name.toLowerCase(); }).join(', ').replace(/, ([^,]*)$/, ' and $1'); };
    var headline, sub;
    if (!have.length) { headline = 'No shots entered yet.'; sub = ''; }
    else if (!cmp.tests) {
      headline = 'Your starting point is set.'; var lo = by(function () { return true; })[0];
      sub = (weak.length ? 'Against your benchmark, ' + names(weak.slice(0, 3)) + ' ' + (weak.length === 1 ? 'is' : 'are') + ' the weakest.' : 'Nothing is far off your benchmark' + (lo ? '; ' + lo.name.toLowerCase() + ' is the lowest' : '') + '.') + ' Take the test again in a month to see what moves.';
    } else if (slipping.length) { headline = cap(names(slipping.slice(0, 2))) + ' ' + (slipping.length === 1 ? 'is' : 'are') + ' slipping.'; sub = 'Worse two tests in a row' + (slipping.length > 2 ? ', along with ' + names(slipping.slice(2)) + '.' : '.') + (worse.length ? ' Also down this time: ' + names(worse.slice(0, 3)) + '.' : ''); }
    else if (worse.length) { headline = cap(names(worse.slice(0, 2))) + ' ' + (worse.length === 1 ? 'was' : 'were') + ' worse than usual.'; sub = 'One test is not a trend. If it is down again next month, it is slipping.'; }
    else if (better.length) { headline = 'Holding steady, and ' + names(better.slice(0, 2)) + ' ' + (better.length === 1 ? 'is' : 'are') + ' getting better.'; sub = 'Nothing is slipping.'; }
    else { headline = 'Everything is holding steady.'; sub = 'No skill moved by more than its normal wobble.'; }
    // practice: slipping first, then down this time, then the weakest against the benchmark
    var seen = {}, plan = [];
    [[slipping, 'slipping'], [worse, 'worse than usual'], [weak, 'below your benchmark']].forEach(function (g) { g[0].forEach(function (r) { if (plan.length < 3 && !seen[r.k]) { seen[r.k] = 1; plan.push({ k: r.k, title: r.name, why: g[1], drill: r.drill }); } }); });
    // patterns a coach can use
    var X = cur.extra, coach = [], L;
    L = lean(X.lag.short, X.lag.long, 5); if (L != null) coach.push({ k: 'lag', text: (L ? X.lag.long : X.lag.short) + ' of ' + (X.lag.short + X.lag.long) + ' lag putts finished ' + (L ? 'long' : 'short') + '.', ask: L ? 'Speed: check for a hit at the ball on long putts.' : 'Speed: check stroke length and tempo on long putts.' });
    // v168: the three ladders – flat, uphill, downhill. A slope that runs out well short of the others is a speed leak.
    var SL = {}; (cur.skills.speed.bySlope || []).forEach(function (x) { SL[x.k] = x.n; });
    if (SL.flat != null && SL.up != null && SL.down != null) { var lo = Math.min(SL.up, SL.down);
      if (SL.flat - lo >= 2) { var w = SL.down <= SL.up ? 'down' : 'up';
        coach.push({ k: 'speed', text: 'Speed ladder: ' + SL.flat + ' balls flat, ' + SL.up + ' uphill, ' + SL.down + ' downhill.', ask: w === 'down' ? 'Downhill speed is the leak: practise a shorter, softer stroke and let the slope do the work.' : 'Uphill speed is the leak: commit to a firmer stroke that still finishes past the hole.' }); } }
    var ln = {}; X.lines.forEach(function (l) { ln[l.k] = l; });
    if (ln.up.n >= 4 && ln.down.n >= 4 && Math.abs(ln.up.made - ln.down.made) >= 2) coach.push({ k: 'short', text: ln.up.made + ' of ' + ln.up.n + ' uphill putts went in, ' + ln.down.made + ' of ' + ln.down.n + ' downhill.', ask: ln.down.made < ln.up.made ? 'Downhill is a speed problem more than a line problem: check for deceleration.' : 'Uphill misses are usually left short or under-hit: check commitment to the stroke.' });
    if (ln.bl.n >= 4 && ln.br.n >= 4 && Math.abs(ln.bl.made - ln.br.made) >= 2) coach.push({ k: 'brk', text: ln.bl.made + ' of ' + ln.bl.n + ' right-to-left putts went in, ' + ln.br.made + ' of ' + ln.br.n + ' left-to-right.', ask: 'One break is weaker: check aim and start line on the ' + (ln.bl.made < ln.br.made ? 'right-to-left' : 'left-to-right') + ' putt.' });
    L = lean(X.miss.low, X.miss.high, 4); if (L != null) coach.push({ k: 'brk', text: (L ? X.miss.high : X.miss.low) + ' of ' + (X.miss.low + X.miss.high) + ' missed breaking putts missed on the ' + (L ? 'high' : 'low') + ' side.', ask: L ? 'Over-reading or too firm: check pace on breaking putts.' : 'Under-reading: play more break, or check for a pull or push toward the hole.' });
    // v168: speed misses on short putts (Long = more than 18 in past the hole; Short = didn't reach)
    L = lean(X.miss.short, X.miss.long, 3); if (L != null) coach.push({ k: 'short', text: (L ? X.miss.long : X.miss.short) + ' of ' + (X.miss.short + X.miss.long) + ' short-putt speed misses were ' + (L ? 'long – more than 18 in past the hole' : 'short of the hole') + '.', ask: L ? 'Too firm inside 9 ft: practise dying the ball into the hole, 12–18 in past at most.' : 'Never up, never in: practise getting every putt to finish 12–18 in past the hole.' });
    L = lean(X.miss.left, X.miss.right, 3); if (L != null) coach.push({ k: 'short', text: (L ? X.miss.right : X.miss.left) + ' of ' + (X.miss.left + X.miss.right) + ' missed straight putts missed ' + (L ? 'right' : 'left') + '.', ask: 'Start line: check aim and face angle at impact.' });
    if (X.bunker.over >= 2) coach.push({ k: 'bkOn', text: X.bunker.over + ' of ' + X.bunker.n + ' bunker shots flew the green.', ask: 'Check where the club enters the sand: too close to the ball, or picking it clean.' });
    if (cur.skills.flop.short) coach.push({ k: 'flop', text: cur.skills.flop.short + ' of ' + cur.skills.flop.n + ' flop shots didn’t reach the green – each one costs about a stroke.', ask: 'Commit to the speed: open the face, then swing long and accelerate through so the ball carries the bunker.' });
    if (X.bunker.sand >= 2) coach.push({ k: 'bkOn', text: X.bunker.sand + ' of ' + X.bunker.n + ' bunker shots stayed in the sand.', ask: 'Check for a full finish and enough speed through the sand.' });
    L = lean(X.wedge.short, X.wedge.long, 6); if (L != null) coach.push({ k: 'wedge', text: (L ? X.wedge.long : X.wedge.short) + ' of ' + (X.wedge.short + X.wedge.long) + ' wedges finished ' + (L ? 'long' : 'short') + '.', ask: 'Distance: check your carry number for each swing length.' });
    L = lean(X.wedge.left, X.wedge.right, 6); if (L != null) coach.push({ k: 'wedge', text: (L ? X.wedge.right : X.wedge.left) + ' of ' + (X.wedge.left + X.wedge.right) + ' wedges finished ' + (L ? 'right' : 'left') + '.', ask: 'One-way miss: check face, path and alignment with the wedges.' });
    var wb = X.wedge.byDist.filter(function (d) { return d.n >= 2 && d.sg != null; }).sort(function (a, b) { return a.sg - b.sg; });
    if (wb.length >= 3 && wb[0].sg <= wb[1].sg - 0.15) coach.push({ k: 'wedge', text: wb[0].dist + ' yd is your weakest wedge distance: ' + r1(wb[0].ft) + ' ft away on average.', ask: 'Likely a gap between two swings: build a stock swing for that number.' });
    return { headline: headline, sub: sub, slipping: slipping, worse: worse, better: better, weak: weak, plan: plan, coach: coach.slice(0, 5) };
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  // ---------- pictures ----------
  var C = { cur: '#1f9d55', ink: '#17301f', soft: '#3f5a48', grid: 'rgba(23,48,31,.15)', bad: '#c0442f', good: '#1f7a44', band: 'rgba(23,48,31,.10)' };
  // spokes: [{ name, sub, index (100 = benchmark, null = no data), avg (index or null) }]
  function spiderSVG(spokes, opts) {
    opts = opts || {}; var R = opts.R || 84, N = spokes.length, padX = opts.padX || 92, w = 2 * (R + padX), h = 2 * R + 84, MAXI = 130;
    var pt = function (i, r) { var a = -Math.PI / 2 + i * 2 * Math.PI / N; return [Math.round(r * Math.cos(a) * 10) / 10, Math.round(r * Math.sin(a) * 10) / 10]; };
    var poly = function (rs) { return rs.map(function (r, i) { return pt(i, r).join(','); }).join(' '); }, rad = function (ix) { return R * (ix == null ? 100 : ix) / MAXI; };
    var o = '<svg class="sgtspider" viewBox="' + (-w / 2) + ' ' + (-R - 42) + ' ' + w + ' ' + h + '" role="img" aria-label="' + esc(opts.aria || 'Short game shape') + '">';
    [0.5].forEach(function (f) { o += '<polygon points="' + poly(spokes.map(function () { return R * 100 / MAXI * f; })) + '" fill="none" stroke="' + C.grid + '"/>'; });
    spokes.forEach(function (s, i) { var e = pt(i, R); o += '<line x1="0" y1="0" x2="' + e[0] + '" y2="' + e[1] + '" stroke="' + C.grid + '"/>'; });
    if (spokes.some(function (s) { return s.index != null; })) o += '<polygon class="sgtcur" points="' + poly(spokes.map(function (s) { return rad(s.index); })) + '" fill="rgba(31,157,85,.30)" stroke="' + C.cur + '" stroke-width="2.5" stroke-linejoin="round"/>';
    o += '<polygon class="sgtbench" points="' + poly(spokes.map(function () { return rad(100); })) + '" fill="none" stroke="' + C.ink + '" stroke-width="1.6"/>';
    if (spokes.every(function (s) { return s.avg != null; })) o += '<polygon class="sgtavg" points="' + poly(spokes.map(function (s) { return rad(s.avg); })) + '" fill="none" stroke="' + C.ink + '" stroke-width="1.6" stroke-dasharray="5 4"/>';
    spokes.forEach(function (s, i) { if (s.index == null) return; var q = pt(i, rad(s.index)); o += '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="4" fill="' + C.cur + '"/>'; });
    spokes.forEach(function (s, i) { var q = pt(i, R + 14), anchor = Math.abs(q[0]) < 10 ? 'middle' : q[0] > 0 ? 'start' : 'end', dy = q[1] < -10 ? -14 : q[1] > 10 ? 12 : 0;
      o += '<text x="' + q[0] + '" y="' + (q[1] + dy) + '" text-anchor="' + anchor + '" font-size="13" font-weight="600" fill="' + C.ink + '">' + esc(s.name) + '</text>';
      o += '<text x="' + q[0] + '" y="' + (q[1] + dy + 15) + '" text-anchor="' + anchor + '" font-size="12" fill="' + (s.tone === 'bad' ? C.bad : s.tone === 'good' ? C.good : C.soft) + '">' + esc(s.sub || (s.index == null ? 'not tested' : '')) + '</text>'; });
    return o + '</svg>';
  }
  function spiderKey(hasAvg, benchName) {
    return '<p class="sgtkey"><span><i class="kb"></i>' + esc(benchName) + '</span><span><i class="kc"></i>This test</span>' + (hasAvg ? '<span><i class="ka"></i>Your average</span>' : '') + '</p>';
  }
  // One skill over time, a dot per test, up = better. big = the opened graph with dates and numbers.
  function sparkSVG(series, sk, o) {
    o = o || {}; var big = !!o.big, w = big ? 320 : 116, h = big ? 150 : 32, px = big ? 22 : 6, py = big ? 26 : 6, sign = sk.better === 'low' ? -1 : 1;
    var g = series.map(function (v) { return sign * v; }), lo = Math.min.apply(null, g), hi = Math.max.apply(null, g);
    if (o.usual != null && o.thr != null) { lo = Math.min(lo, sign * o.usual - o.thr); hi = Math.max(hi, sign * o.usual + o.thr); }
    if (hi - lo < 1e-6) { hi += 1; lo -= 1; }
    var X = function (i) { return series.length === 1 ? w / 2 : px + i * (w - 2 * px) / (series.length - 1); }, Y = function (v) { return py + (hi - sign * v) / (hi - lo) * (h - 2 * py); };
    var s = '<svg class="sgtspark' + (big ? ' big' : '') + '" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" role="img" aria-label="' + esc(sk.name + ' over ' + series.length + ' tests') + '">';
    if (o.usual != null && o.thr != null) { var y0 = Y(o.usual + sign * o.thr), y1 = Y(o.usual - sign * o.thr); s += '<rect x="0" y="' + Math.min(y0, y1) + '" width="' + w + '" height="' + Math.abs(y1 - y0) + '" rx="3" fill="' + C.band + '"/>'; }
    if (series.length > 1) s += '<polyline points="' + series.map(function (v, i) { return X(i) + ',' + Y(v); }).join(' ') + '" fill="none" stroke="' + C.soft + '" stroke-width="1.6" stroke-linejoin="round"/>';
    series.forEach(function (v, i) { var last = i === series.length - 1, col = last ? (o.status === 'worse' ? C.bad : o.status === 'better' ? C.good : C.ink) : C.soft;
      s += '<circle cx="' + X(i) + '" cy="' + Y(v) + '" r="' + (last ? (big ? 5 : 4) : (big ? 3.5 : 2.5)) + '" fill="' + col + '"/>';
      if (big) { s += '<text x="' + X(i) + '" y="' + (Y(v) - 9) + '" text-anchor="middle" font-size="11.5" fill="' + (last ? col : C.soft) + '">' + esc(fmtNum(sk, v)) + '</text>';
        if (o.dates && o.dates[i]) s += '<text x="' + X(i) + '" y="' + (h - 4) + '" text-anchor="middle" font-size="10.5" fill="' + C.soft + '">' + esc(o.dates[i]) + '</text>'; } });
    return s + '</svg>';
  }
  // The short-putt station seen from above. hot = { line, dist } marks the tee to putt from.
  function compassSVG(hot) {
    var c = 150, step = 13, s = '<svg class="sgtcompass" viewBox="0 0 300 316" role="img" aria-label="Short putt station: four lines of tees at 3, 5, 7 and 9 feet around the hole">';
    s += '<line x1="' + c + '" y1="34" x2="' + c + '" y2="282" stroke="' + C.grid + '"/><line x1="26" y1="158" x2="274" y2="158" stroke="' + C.grid + '"/>';
    s += '<circle cx="' + c + '" cy="158" r="8" fill="' + C.ink + '"/>';
    var V = { up: [0, 1], down: [0, -1], br: [-1, 0], bl: [1, 0] };
    LINES.forEach(function (l) { COMPASS_D.forEach(function (d) { var x = c + V[l.k][0] * d * step, y = 158 + V[l.k][1] * d * step, on = hot && hot.line === l.k && hot.dist === d;
      s += '<circle cx="' + x + '" cy="' + y + '" r="' + (on ? 9 : 4.5) + '" fill="' + (on ? '#e8a020' : l.straight ? '#2f6fd0' : '#d0602f') + '"' + (on ? ' stroke="#fff" stroke-width="2.5"' : '') + '/>'; }); });
    COMPASS_D.forEach(function (d) { s += '<text x="' + (c + 12) + '" y="' + (158 + d * step + 4) + '" font-size="11" fill="' + C.soft + '">' + d + ' ft</text>'; });
    s += '<text x="' + c + '" y="22" text-anchor="middle" font-size="12.5" fill="' + C.ink + '">Downhill putts</text><text x="' + c + '" y="302" text-anchor="middle" font-size="12.5" fill="' + C.ink + '">Uphill putts</text>';
    s += '<text x="78" y="142" text-anchor="middle" font-size="12.5" fill="' + C.ink + '">Breaks right</text><text x="222" y="142" text-anchor="middle" font-size="12.5" fill="' + C.ink + '">Breaks left</text>';
    s += '<line x1="268" y1="214" x2="268" y2="262" stroke="' + C.soft + '" stroke-width="1.5"/><path d="M262 254 L268 264 L274 254" fill="none" stroke="' + C.soft + '" stroke-width="1.5"/><text x="268" y="280" text-anchor="middle" font-size="11" fill="' + C.soft + '">downhill</text>';
    return s + '</svg>';
  }

  // ---------- v312 (Scott): the test as steps – one screen each on the watch, and the phone's step-through ----------
  // A step is one thing to enter: a lag spot (5 balls) or a chip station (5) as a count per box, one putt made/missed, one ladder, one bunker
  // or wedge ball in feet, the up-and-down count. The watch only draws what a step says and sends back a value; applyStep() turns that value
  // into the same entries the phone saves, so both stay one test.
  var TALLY_LAG = [['in', 'Inside 3 ft', 'holed counts'], ['midshort', '3–6 ft short', ''], ['midlong', '3–6 ft long', ''], ['outshort', 'Past 6 ft short', ''], ['outlong', 'Past 6 ft long', '']];
  var W_DIRS = [['longleft', 'Long left'], ['long', 'Long'], ['longright', 'Long right'], ['left', 'Left'], ['', 'On line'], ['right', 'Right'], ['shortleft', 'Short left'], ['short', 'Short'], ['shortright', 'Short right']];
  function tallyKeys(st) { if (st.kind === 'lag') return TALLY_LAG; var r = ZONES[st.id];
    return [['in', 'Inside ' + r[0] + ' ft', 'holed counts'], ['mid', r[0] + '–' + r[1] + ' ft', ''], ['out', 'Outside ' + r[1] + ' ft', '']].concat(st.id === 'flop' ? [['short', 'Didn’t reach the green', '']] : []); }
  function tallyEntry(k) { return k === 'in' ? { zone: 'in' } : k === 'mid' ? { zone: 'mid' } : k === 'out' ? { zone: 'out' } : k === 'short' ? { res: 'short' }
    : { zone: /^mid/.test(k) ? 'mid' : 'out', dir: /short$/.test(k) ? 'short' : 'long' }; }
  function tallyKeyOf(st, e) { if (!e) return null; if (e.res === 'short') return 'short'; var z = zoneOf(st, e); if (!z) return null; if (z === 'holed' || z === 'in') return 'in';
    return st.kind === 'lag' ? z + (e.dir === 'long' ? 'long' : 'short') : z; }
  function isTally(st) { return !!ZONES[st.id]; }
  function steps(test) {
    var out = [];
    STATIONS.forEach(function (st, si) {
      if (!inTest(test, st)) return;
      var a = test.shots[st.id], skipped = !!(test.skip && test.skip[st.id]);
      var base = function (from, n, extra) { var done = true; for (var b = from; b < from + n; b++) if (slotIn(test, st, b) && !a[b]) done = false;
        return Object.assign({ n: out.length, st: st.id, si: si, from: from, balls: n, station: st.id === 'compass' ? 'Short putts' : st.name, done: done || skipped, skip: skipped }, extra); };
      if (isTally(st)) {
        var groups = st.kind === 'lag' ? LAG_D.map(function (d, g) { return { from: g * LAG_N, n: test.l3 ? 3 : LAG_N, title: 'Lag · ' + d + ' ft', sub: 'Spot ' + (g + 1) + ' of ' + LAG_D.length }; })
          : [{ from: 0, n: st.shots.length, title: st.name + ' · ' + st.dist + ' yd', sub: 'All ' + st.shots.length + ' balls' }];
        groups.forEach(function (G) { var c = {}; tallyKeys(st).forEach(function (x) { c[x[0]] = 0; }); for (var b = 0; b < G.n; b++) { var k = tallyKeyOf(st, a[G.from + b]); if (k) c[k]++; }
          out.push(base(G.from, G.n, { kind: 'tally', title: G.title, sub: G.sub, boxes: tallyKeys(st).map(function (x) { return { k: x[0], l: x[1], s: x[2] }; }), c: c })); });
        return;
      }
      if (st.kind === 'updown') { out.push(base(0, 1, { kind: 'count', title: 'Up and down', sub: 'How many of ' + UD_BALLS + '?', max: UD_BALLS, val: a[0] ? a[0].n : null })); return; }
      st.shots.forEach(function (x, i) {
        var e = a[i];
        if (st.kind === 'ladder') out.push(base(i, 1, { kind: 'count', title: x.label + ' ladder', sub: 'How many balls?', max: 40, val: e ? e.n : null }));
        else if (st.kind === 'compass') { var straight = LINES.filter(function (l) { return l.k === x.line; })[0].straight;
          out.push(base(i, 1, { kind: 'made', title: x.dist + ' ft', sub: LINES.filter(function (l) { return l.k === x.line; })[0].name, count: (i + 1) + ' of ' + st.shots.length,
            boxes: (straight ? ['short', 'long', 'left', 'right'] : ['high', 'low', 'short', 'long']).map(function (m) { return { k: m, l: m === 'high' ? 'High side' : m === 'low' ? 'Low side' : m.charAt(0).toUpperCase() + m.slice(1) }; }) })); }
        else out.push(base(i, 1, { kind: 'feet', title: st.kind === 'wedge' ? 'Wedges · ' + x.label : st.name + ' · ' + st.dist + ' yd', sub: 'Ball ' + (i + 1) + ' of ' + st.shots.length,
          boxes: st.kind === 'bunker' ? [{ k: 'sand', l: 'Still in sand' }, { k: 'over', l: 'Over the green' }] : [], dirs: st.kind === 'wedge' ? W_DIRS.map(function (d) { return { k: d[0], l: d[1] }; }) : [], val: e && e.ft != null ? e.ft : null }));
      });
    });
    return out;
  }
  // v: tally { c: { key: count } } · made { made: true } / { made: false, miss } · count { n } · feet { ft, dir } / { res: 'sand' | 'over' }. Returns '' or why not.
  function applyStep(test, n, v) {
    var S = steps(test), p = S[n]; if (!p || !v || typeof v !== 'object') return 'bad';
    var st = STATION[p.st], a = test.shots[st.id];
    if (p.kind === 'tally') {
      var keys = tallyKeys(st).map(function (x) { return x[0]; }), list = [];
      keys.forEach(function (k) { var c = Math.round(Number(v.c && v.c[k])) || 0; for (var j = 0; j < c && c > 0; j++) list.push(tallyEntry(k)); });
      if (list.length !== p.balls) return 'count';
      list.forEach(function (e, b) { a[p.from + b] = validEntry(st, e); });
    } else if (p.kind === 'made') { var m = validEntry(st, v.made ? { made: true } : { made: false, miss: v.miss }); if (!m) return 'bad'; a[p.from] = m; }
    else if (p.kind === 'count') { var c2 = validEntry(st, { n: v.n }); if (!c2) return 'bad'; a[p.from] = c2; }
    else { var f = v.res === 'sand' || v.res === 'over' ? validEntry(st, { res: v.res }) : validEntry(st, { ft: v.ft, dir: v.dir }); if (!f) return 'bad'; a[p.from] = f; }
    if (test.skip) delete test.skip[st.id];
    return '';
  }
  // the next step to do (first not done), and a station can be skipped – a skipped station counts as done and isn't scored
  function nextStep(test) { var S = steps(test); for (var i = 0; i < S.length; i++) if (!S[i].done) return S[i]; return null; }
  function skipStation(test, id) { if (!STATION[id]) return 'bad'; test.skip = test.skip || {}; test.skip[id] = 1; return ''; }
  var API = { steps: steps, applyStep: applyStep, nextStep: nextStep, skipStation: skipStation, tallyKeys: tallyKeys, tallyEntry: tallyEntry, tallyKeyOf: tallyKeyOf, LAG_D: LAG_D, LAG_N: LAG_N, lag5: lag5, slotIn: slotIn, STATIONS: STATIONS, STATION: STATION, ZONES: ZONES, ZONE_KEYS: ZONE_KEYS, zoneOf: zoneOf, zoneFt: zoneFt, zoneLabel: zoneLabel, scoreFt: scoreFt, SKILLS: SKILLS, SKILL: SKILL, CATS: CATS, LINES: LINES, TOTAL: TOTAL, totalOf: totalOf, inTest: inTest, UD_BALLS: UD_BALLS, udBench: udBench, COMPASS_D: COMPASS_D, WEDGE_D: WEDGE_D,
    validTests: validTests, mergeTests: mergeTests, blank: blank, entered: entered, stationDone: stationDone, nextOpen: nextOpen, validEntry: validEntry,
    neutralLeave: neutralLeave, score: score, compare: compare, interpret: interpret, indexOf: indexOf, fmtVal: fmtVal, fmtNum: fmtNum,
    spiderSVG: spiderSVG, spiderKey: spiderKey, sparkSVG: sparkSVG, compassSVG: compassSVG, esc: esc, r1: r1 };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.SGTEST = API;
})(this);

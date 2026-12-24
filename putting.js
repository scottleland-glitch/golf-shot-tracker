// v325 (Scott): Putting analysis – where putting strokes go and WHY: short / long, lag, breaking, straight, uphill / downhill.
// The engine (collect, analyse) is plain functions so it can be tested in node; PUTT.ui(env) draws the page (My Game › Putting).
//
// How a missed putt is read (the finish is the next putt's distance + the direction entered for where it stopped):
//   short of the hole ............................. a SPEED miss (never got there)
// v376 (Scott, after a look at Pelz, AimPoint, Kenyon, Sweeney and Broadie's Tour data): good speed is, by the putt's length,
//   8 ft and in: up to 12 in long, never short · 9–15 ft: up to 18 in long, never short · 16–29 ft: 1 ft short to 2 ft long · 30 ft and over: within 3 ft, short or long
//   inside that zone, or beside the hole ......... pace was right – a left / right (LINE) miss (read or start line)
//   past by 2 ft .................................. a touch firm (shown, but not blamed on either)
//   longer than that ............................. a SPEED miss (too firm)
// The charts still draw every putt where it really stopped.
// Breaking putts that miss with the right pace are green reading OR start line. Straight putts (no break) tell which:
// if straight 3–8 footers go in at least as often as the benchmark, the start line is fine, so the breaking misses are the
// read; if straight putts miss too, the breaking misses are probably start line. Uphill / downhill: the average finish
// (short = minus, past = plus) by slope shows a player who hits every putt the same speed.
(function (root) {
  'use strict';
  var CFG = {
    DEAD_FT: 1.5,     // past the hole by up to 18 in (Pelz's "17 inches past") = pace right
    SIDE_FT: 2,       // finished beside the hole (left / right, not long or short) within 2 ft = pace right
    LINE_LO: 3, LINE_HI: 15, // breaking and straight putts judged for line / read: 3–15 ft
    START_LO: 3, START_HI: 8, // straight putts used for the start-line check
    SHORT_LO: 3, SHORT_HI: 5, // "the 3–5 footers"
    SPEED_FT: 8,      // speed by slope: putts from 8 ft and longer
    LAG_FT: 20, LAG_GOOD_FT: 3, // the Lag putts card: how many stop inside 3 ft (that is about avoiding 3-putts)
    MIN_STRAIGHT: 6,  // straight putts needed before the start line is judged
    MIN_BREAK: 4,     // breaking misses with a known finish needed before a cause is named
    MIN_SLOPE: 4,     // putts on a slope needed before its speed is judged
    LEAN: 0.6,        // a side "leans" when 60 %+ of the misses go that way (3+)
    SLOPE_FT: 2.5,    // an average finish 2.5 ft+ past (or short) on a slope = a speed pattern
    GOOD: -5, POOR: -12 // straight make % vs the benchmark: within 5 points = fine, 12+ points under = a start-line problem
  };
  // speed by distance range (Scott): each range has its own job and its own "good" finish. Pros leave about half their
  // 40-footers short on purpose – from long range a two-putt is the goal, so short is fine inside the zone.
  var RANGES = [
    // v342 (Scott, after the Michigan State coach: be great at 3 ft and at lagging): tap-in range on its own; 3.5 splits whole-foot entries 0–3 | 4–8
    { id: 'tap', name: '1–3 ft', lo: 0, hi: 3.5, goal: 'Hole it – firm, into the back of the cup', zoneTxt: 'long, up to 12 in', zone: [0, 1], axis: 3 },
    { id: 'short', name: '4–8 ft', lo: 3.5, hi: 8.5, goal: 'Get it to the hole – short never goes in', zoneTxt: 'long, up to 12 in', zone: [0, 1], axis: 4 },
    { id: 'make', name: '9–15 ft', lo: 8.5, hi: 15.5, goal: 'Give it a real chance', zoneTxt: 'long, up to 18 in', zone: [0, 1.5], axis: 8 },
    { id: 'mid', name: '16–29 ft', lo: 15.5, hi: 30, goal: 'Give it a chance without a 3-putt', zoneTxt: '1 ft short to 2 ft long', zone: [-1, 2], axis: 10 },
    { id: 'lag', name: '30 ft+', lo: 30, hi: 1e9, goal: 'Two-putt', zoneTxt: 'within 3 ft, short or long', zone: [-3, 3], axis: 12 }];
  var SLOPES = [{ id: 'up', name: 'Uphill' }, { id: 'flat', name: 'Flat' }, { id: 'down', name: 'Downhill' }];
  /** v352: 0 green (1.9–2.1), 1 amber (1.8–2.2), 2 red – on the ratio rounded to one decimal, as it is shown. */
  function ratioGrade(r) { var q = Math.round(r * 10) / 10; return q >= 1.9 && q <= 2.1 ? 0 : q >= 1.8 && q <= 2.2 ? 1 : 2; }

  function num(x) { var n = Number(x); return isFinite(n) ? n : 0; }
  function normDir(SG, d) { return SG && SG.normDir ? SG.normDir(d) : String(d || ''); }

  // every putt in the rounds (finished holes that count in stats; score-only rounds have no putts to read)
  function collect(rounds, SG, bl) {
    var out = { putts: [], holes: 0, rounds: 0 };
    (rounds || []).forEach(function (rd) {
      if (!rd || rd.scoreOnly) return;
      var S = SG.summarize(rd, bl), any = false;
      (S.holes || []).forEach(function (a, hi) {
        if (!a || !a.done || a.off || !a.shots) return;
        out.holes++; any = true;
        var P = a.shots.filter(function (r) { return r.start && r.start.lie === 'green' && !r.layup; });
        P.forEach(function (r, k) {
          var made = r.end.lie === 'holed', rdv = String(r.rd || ''), parts = rdv.split('-'), at = a.shots.indexOf(r);
          // strokes taken before this putt (penalties too) → what the putt is for: -1 birdie, 0 par, 1+ bogey or worse
          var before = a.shots.slice(0, at).reduce(function (t, x) { return t + 1 + (x.penStrokes || 0); }, 0) + (r.penStrokes || 0);
          out.putts.push({ rid: rd.id, date: rd.date, hole: hi + 1, n: k + 1, of: P.length, ft: num(r.start.dist), made: made,
            endFt: made ? 0 : r.end.lie === 'green' ? num(r.end.dist) : num(r.end.dist) * 3, dir: made ? '' : normDir(SG, r.dir),
            slope: parts[0] || '', brk: parts[1] || '', sg: num(r.sg),
            tap: made && num(r.start.dist) === 1 && !!((rd.holes[hi].rows || [])[at] || {}).tap, // v377: entered with the Tap-in key – left off the speed chart
            play: rd.play === 'tournament' || rd.play === 'practice' ? rd.play : '', back: hi >= 9, course: String(rd.course || ''),
            tp: ((rd.holes[hi].rows || [])[at] || {}).tp || null, /* v327: the putt's tempo from the watch (Settings › Beta › Putting tempo) */ forPar: before + 1 - num((rd.holes[hi] || {}).par || 4) });
        });
      });
      if (any) out.rounds++;
    });
    return out;
  }

  // where a putt finished: holed | short | dead (good speed) | hot (too long) | wide (beside, 2 ft+) | nodir
  function zoneFor(ft) { return RANGES.filter(function (g) { return ft >= g.lo && ft < g.hi; }).map(function (g) { return g.zone; })[0] || RANGES[1].zone; }
  function pace(p) {
    if (p.made) return { k: 'holed', signed: 0 };
    var d = p.dir;
    if (!d) return { k: 'nodir', signed: null };
    var z = zoneFor(p.ft);
    if (/^short/.test(d)) return { k: -p.endFt >= z[0] ? 'dead' : 'short', signed: -p.endFt };
    if (/^long/.test(d)) return { k: p.endFt <= z[1] ? 'dead' : 'hot', signed: p.endFt };
    return { k: p.endFt <= CFG.SIDE_FT ? 'dead' : 'wide', signed: 0 };
  }
  // v375 (Scott): how far the speed chart reaches each way: the longest miss, at least the green zone
  function chartMax(G) { var m = Math.max(2, Math.abs(G.zone[0]), Math.abs(G.zone[1])); G.rows.forEach(function (o) { o.pts.forEach(function (p) { m = Math.max(m, Math.abs(p.signed)); }); }); return Math.ceil(m); }
  function side(p) { return /left$/.test(p.dir) ? 'left' : /right$/.test(p.dir) ? 'right' : ''; }
  // breaking putts: "breaks right" = the ball curves right, so finishing left of the hole is the high side
  function highLow(p) { var s = side(p); if (!s || (p.brk !== 'l' && p.brk !== 'r')) return ''; return (p.brk === 'r') === (s === 'left') ? 'high' : 'low'; }
  function isLine(k) { return k === 'dead' || k === 'wide'; }
  function isSpeed(k) { return k === 'hot' || k === 'short'; }
  // the benchmark's chance of holing it: 2 – expected putts (fine up to ~15 ft, where 3-putts are rare)
  function mk(SG, bl, ft) { return Math.max(0, Math.min(1, 2 - SG.expected('green', ft, bl))); }
  function pct(a, b) { return b ? 100 * a / b : null; }
  function inR(p, lo, hi) { return p.ft >= lo && p.ft <= hi; }

  function analyse(C, SG, bl, opts) {
    opts = opts || {};
    var P = C.putts, per18 = C.holes ? 18 / C.holes : 0, perRound = function (sg) { return sg * per18; };
    var sum = function (L, f) { return L.reduce(function (t, p) { return t + f(p); }, 0); };
    var R = { cfg: CFG, putts: P.length, rounds: C.rounds, holes: C.holes };
    R.sgRound = perRound(sum(P, function (p) { return p.sg; }));
    R.puttsRound = P.length * per18;
    // 3-putts a round: holes with 3+ putts
    var holes3 = {}; P.forEach(function (p) { if (p.of >= 3) holes3[p.rid + ':' + p.hole] = 1; });
    R.threeRound = Object.keys(holes3).length * per18;

    // 1. where the strokes go: by start distance (the same bands as Stats), by break and by slope
    R.bands = (SG.FP_BANDS || []).map(function (b) {
      var L = P.filter(function (p) { return b.test(p.ft); }), made = L.filter(function (p) { return p.made; }).length;
      return { id: b.id, name: b.name, n: L.length, made: made, madePct: pct(made, L.length), sg: sum(L, function (p) { return p.sg; }), perRound: perRound(sum(L, function (p) { return p.sg; })) };
    });
    var withRd = P.filter(function (p) { return p.slope; });
    var grp = function (name, L) { return { name: name, n: L.length, perRound: perRound(sum(L, function (p) { return p.sg; })), perPutt: L.length ? sum(L, function (p) { return p.sg; }) / L.length : null }; };
    R.types = [grp('Straight', withRd.filter(function (p) { return p.brk === 's'; })), grp('Breaking', withRd.filter(function (p) { return p.brk === 'l' || p.brk === 'r'; }))];
    R.slopes = SLOPES.map(function (s) { var g = grp(s.name, withRd.filter(function (p) { return p.slope === s.id; })); g.id = s.id; return g; });
    var over3 = P.filter(function (p) { return p.ft > 3 || p.n === 1; });
    R.coverage = { n: over3.length, read: over3.filter(function (p) { return p.slope; }).length };
    R.coverage.pct = pct(R.coverage.read, R.coverage.n);

    // 2. start line: straight putts, 3–8 ft – made against the benchmark, and which way the line misses go
    var ST = withRd.filter(function (p) { return p.brk === 's' && inR(p, CFG.START_LO, CFG.START_HI); });
    var stMade = ST.filter(function (p) { return p.made; }).length, stExp = sum(ST, function (p) { return mk(SG, bl, p.ft); });
    var stLine = ST.filter(function (p) { return isLine(pace(p).k); }), stL = stLine.filter(function (p) { return side(p) === 'left'; }).length, stR = stLine.filter(function (p) { return side(p) === 'right'; }).length;
    var S35 = withRd.filter(function (p) { return p.brk === 's' && inR(p, CFG.SHORT_LO, CFG.SHORT_HI); }), s35m = S35.filter(function (p) { return p.made; }).length;
    var start = { n: ST.length, made: stMade, madePct: pct(stMade, ST.length), benchPct: ST.length ? 100 * stExp / ST.length : null,
      lineMiss: stLine.length, left: stL, right: stR, short35: { n: S35.length, made: s35m, pct: pct(s35m, S35.length) } };
    start.diff = start.n ? start.madePct - start.benchPct : null;
    start.status = start.n < CFG.MIN_STRAIGHT ? 'few' : start.diff >= CFG.GOOD ? 'good' : start.diff <= CFG.POOR ? 'poor' : 'fair';
    // misses that were mostly pace (short, or too long) aren't a start-line problem – only call it when the line misses are at least half
    start.misses = ST.length - stMade; if (start.status === 'poor' && stLine.length * 2 < start.misses) { start.status = 'fair'; start.pace = true; }
    var lr = stL + stR; start.lean = lr >= 3 && Math.max(stL, stR) / lr >= CFG.LEAN ? (stL > stR ? 'left' : 'right') : '';
    R.start = start;
    // v332 (Scott: Lakehouse showed 100% with misses): the headline tile is every putt from 3–5 ft – any break, read entered or not
    var A35 = P.filter(function (p) { return inR(p, CFG.SHORT_LO, CFG.SHORT_HI); }), a35m = A35.filter(function (p) { return p.made; }).length;
    R.made35 = { n: A35.length, made: a35m, pct: pct(a35m, A35.length) };

    // 3. breaking putts, 3–15 ft: why they miss
    var BK = withRd.filter(function (p) { return (p.brk === 'l' || p.brk === 'r') && inR(p, CFG.LINE_LO, CFG.LINE_HI); });
    var bm = BK.filter(function (p) { return !p.made; }), cnt = { line: 0, hot: 0, short: 0, nodir: 0 }, hl = { high: 0, low: 0 };
    bm.forEach(function (p) { var k = pace(p).k; if (isLine(k)) { cnt.line++; var h = highLow(p); if (h) hl[h]++; } else if (k === 'hot') cnt.hot++; else if (k === 'short') cnt.short++; else cnt.nodir++; });
    var bExp = sum(BK, function (p) { return mk(SG, bl, p.ft); }), bMade = BK.length - bm.length, known = cnt.line + cnt.hot + cnt.short;
    var brk = { n: BK.length, made: bMade, madePct: pct(bMade, BK.length), benchPct: BK.length ? 100 * bExp / BK.length : null, misses: bm.length, known: known, counts: cnt, hl: hl,
      perRound: perRound(sum(BK, function (p) { return p.sg; })) };
    var hls = hl.high + hl.low; brk.side = hls >= 3 && Math.max(hl.high, hl.low) / hls >= CFG.LEAN ? (hl.high > hl.low ? 'high' : 'low') : '';
    if (known < CFG.MIN_BREAK) brk.cause = 'few';
    else if ((cnt.hot + cnt.short) / known >= 0.5) brk.cause = cnt.hot >= cnt.short ? 'speed-long' : 'speed-short';
    else if (cnt.line / known < 0.5) brk.cause = 'mixed-speed';
    else brk.cause = start.status === 'good' ? 'read' : start.status === 'poor' ? 'start' : 'read-or-start';
    R.breaking = brk;

    // 4. speed by slope: putts from 8 ft+, the average finish (short = minus, past = plus; holed and beside = 0)
    R.speed = SLOPES.map(function (s) {
      var L = withRd.filter(function (p) { return p.slope === s.id && p.ft >= CFG.SPEED_FT; }).map(function (p) { var q = pace(p); return { ft: p.ft, k: q.k, signed: q.signed, made: p.made, side: !p.made && q.signed === 0}; })
        .filter(function (x) { return x.signed != null; });
      var miss = L.filter(function (x) { return !x.made; }), sh = miss.filter(function (x) { return x.k === 'short'; }).length, hot = miss.filter(function (x) { return x.k === 'hot'; }).length;
      var avg = L.length ? sum(L, function (x) { return x.signed; }) / L.length : null, o = { id: s.id, name: s.name, n: L.length, avg: avg, short: sh, hot: hot, misses: miss.length, pts: L };
      o.issue = L.length < CFG.MIN_SLOPE ? 'few' : ((avg >= CFG.SLOPE_FT && hot) || (miss.length >= 3 && hot / miss.length >= CFG.LEAN)) ? 'long'
        : ((avg <= -CFG.SLOPE_FT && sh) || (miss.length >= 3 && sh / miss.length >= CFG.LEAN)) ? 'short' : 'ok';
      return o;
    });
    // v352 (Scott): stroke ratio by slope – the same distance groups and slope rows as speed, each putt placed by its tempo (back ÷ through).
    // Graded on the ratio as shown (one decimal): 1.9–2.1 green, 1.8–2.2 amber, outside red – the same as the watch and Tempo practice.
    R.ratio = RANGES.map(function (g) {
      var hasSlope = function (p) { return SLOPES.some(function (sl) { return sl.id === p.slope; }); }, inG = function (p) { return p.ft >= g.lo && p.ft < g.hi; };
      var all = [], rows = SLOPES.concat([{ id: 'none', name: 'No slope' }]).map(function (sl) {
        var L = P.filter(function (p) { return inG(p) && p.tp && p.tp.r > 0 && (sl.id === 'none' ? !hasSlope(p) : p.slope === sl.id); }).map(function (p) { return { r: p.tp.r, g: ratioGrade(p.tp.r), made: p.made }; });
        all = all.concat(L);
        return { id: sl.id, name: sl.name, n: L.length, avg: L.length ? L.reduce(function (t, x) { return t + x.r; }, 0) / L.length : null, pts: L };
      });
      if (!rows[3].n) rows.pop();
      var green = all.filter(function (x) { return x.g === 0; }).length, worst = null;
      rows.forEach(function (o) { if (o.n >= 3 && ratioGrade(o.avg) > 0 && (!worst || Math.abs(o.avg - 2) > Math.abs(worst.avg - 2))) worst = o; });
      return { id: g.id, name: g.name, n: all.length, avg: all.length ? all.reduce(function (t, x) { return t + x.r; }, 0) / all.length : null, green: green, greenPct: all.length ? 100 * green / all.length : 0,
        rows: rows, worst: worst, noTempo: P.filter(function (p) { return inG(p) && !(p.tp && p.tp.r > 0); }).length };
    });
    R.ranges = RANGES.map(function (g) {
      var hasSlope = function (p) { return SLOPES.some(function (sl) { return sl.id === p.slope; }); };
      // v331 (Scott): a fourth row for putts with no slope entered (older rounds), so every putt is on the chart
      var all = [], rows = SLOPES.concat([{ id: 'none', name: 'No slope' }]).map(function (sl) {
        var L = P.filter(function (p) { return (sl.id === 'none' ? !hasSlope(p) : p.slope === sl.id) && !p.tap && p.ft >= g.lo && p.ft < g.hi; }).map(function (p) { var q = pace(p); return { ft: p.ft, k: q.k, signed: q.signed, made: p.made, side: !p.made && q.signed === 0, t3: p.n === 1 && p.of >= 3 }; })
          .filter(function (x) { return x.signed != null; });
        all = all.concat(L);
        var avg = L.length ? L.reduce(function (t, x) { return t + x.signed; }, 0) / L.length : null;
        return { id: sl.id, name: sl.name, n: L.length, avg: avg, pts: L, issue: L.length < 3 ? 'few' : avg > g.zone[1] + 1 ? 'long' : avg < g.zone[0] - 1 ? 'short' : 'ok' };
      });
      if (!rows[3].n) rows.pop(); // no row when every putt has its slope
      var inZ = all.filter(function (x) { return x.signed >= g.zone[0] && x.signed <= g.zone[1]; }).length;
      var miss = all.filter(function (x) { return !x.made; }), shortN = miss.filter(function (x) { return x.k === 'short'; }).length;
      // v342 (Scott): the misses split by where they finished, and how many of each became a 3-putt (first putt of a hole that took 3+)
      var t3 = function (L) { return L.filter(function (x) { return x.t3; }).length; }, mS = miss.filter(function (x) { return x.k === 'short'; }), mL = miss.filter(function (x) { return x.k === 'hot'; }), mH = miss.filter(function (x) { return isLine(x.k); }); // v376: inside the zone = a left / right miss
      var split = { short: mS.length, high: mH.length, long: mL.length, t3: t3(miss), t3Short: t3(mS), t3High: t3(mH), t3Long: t3(mL) };
      return { id: g.id, name: g.name, goal: g.goal, zoneTxt: g.zoneTxt, zone: g.zone, axis: g.axis, rows: rows, n: all.length, inZone: inZ, inPct: pct(inZ, all.length),
        misses: miss.length, short: shortN, shortPct: pct(shortN, miss.length), holed: all.filter(function (x) { return x.made; }).length, side: miss.filter(function (x) { return x.side; }).length, split: split,
        // v331 (Scott: "total seems off"): putts in this range the chart can't place – no slope entered, or a miss with no direction
        noDir: P.filter(function (p) { return p.ft >= g.lo && p.ft < g.hi && pace(p).signed == null; }).length };
    });
    var up = R.speed[0], dn = R.speed[2];
    R.sameSpeed = up.issue === 'short' && dn.issue === 'long'; // hits every putt the same – not adjusting for slope
    R.overRead = up.issue === 'long' && dn.issue === 'short' && R.speed[1].issue !== 'short' && R.speed[1].issue !== 'long'; // the reverse: corrects too much for the slope

    // 5. lag: first putts from 20 ft+
    var LG = P.filter(function (p) { return p.n === 1 && p.ft >= CFG.LAG_FT; }), lm = LG.filter(function (p) { return !p.made; });
    var in3 = LG.filter(function (p) { return p.made || p.endFt <= CFG.LAG_GOOD_FT; }).length, l3 = LG.filter(function (p) { return p.of >= 3; }).length;
    // v376: good speed for its length (or beside the hole) = a left / right miss; short and long only outside that
    var near = lm.filter(function (p) { return isLine(pace(p).k); }), far = lm.filter(function (p) { return isSpeed(pace(p).k); }), nl = near.filter(function (p) { return side(p) === 'left'; }).length, nr = near.filter(function (p) { return side(p) === 'right'; }).length;
    var lsh = far.filter(function (p) { return /^short/.test(p.dir); }).length, llo = far.filter(function (p) { return /^long/.test(p.dir); }).length;
    R.lag = { n: LG.length, in3: in3, in3Pct: pct(in3, LG.length), three: l3, threePct: pct(l3, LG.length), short: lsh, long: llo, far: far.length, near: near.length, nearLeft: nl, nearRight: nr,
      leave: lm.length ? sum(lm, function (p) { return p.endFt; }) / lm.length : null, perRound: perRound(sum(LG, function (p) { return p.sg; })) };
    R.lag.lean = far.length >= 4 && Math.max(lsh, llo) / far.length >= CFG.LEAN ? (lsh > llo ? 'short' : 'long') : '';

    R.tempo = tempoStats(P);
    R.causes = causes(R, P, opts);
    R.findings = findings(R);
    R.head = headline(R);
    return R;
  }

  // ---- why the speed is off: each possible cause is checked against the evidence that would tell it apart ----
  // over-reading slope, pressure (worse when it counts), not scaling the stroke (long on short putts, short on long ones),
  // green-speed calibration (the miss changes by course or settles after the first holes), consistency (scatter both ways – strike or tempo).
  // A cause is "likely" with 2+ pieces of evidence, "possible" with 1. Nothing is named without evidence; when nothing
  // separates the causes the card says so and names the test that would.
  var CAUSE = { TOUR_FT: 1, TOUR_X: 1.25, MIN_SIDE: 6, MAKE_PTS: 15, MIN_MAKE: 8, SPREAD: 0.3, BIAS: 0.12, SAME_SIDE: 0.65, TWO_SIDE: 0.3, MIN_N: 10, LADDER_GAP: 2,
    SCALE: 0.08, MIN_BAND: 4, MIN_COURSE: 5, COURSE_GAP: 0.2 }; // SCALE / BIAS / gaps: share of the putt's length (0.08 = 8 %)
  function andList(L) { return L.length > 1 ? L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1] : L[0] || ''; }
  function cap1(t) { return t ? t.charAt(0).toUpperCase() + t.slice(1) : t; }
  function mean(L) { return L.length ? L.reduce(function (t, x) { return t + x; }, 0) / L.length : null; }
  function sd(L) { var m = mean(L); return L.length > 1 ? Math.sqrt(L.reduce(function (t, x) { return t + (x - m) * (x - m); }, 0) / (L.length - 1)) : null; }
  function causes(R, P, opts) {
    var SP = P.filter(function (p) { return p.ft >= CFG.SPEED_FT; }).map(function (p) { var q = pace(p); return { p: p, k: q.k, e: q.signed, rel: q.signed == null ? null : q.signed / p.ft }; })
      .filter(function (x) { return x.e != null; });
    var b = R.breaking, slopeIssue = R.speed.some(function (o) { return o.issue === 'long' || o.issue === 'short'; });
    var problem = slopeIssue || R.sameSpeed || R.overRead || !!R.lag.lean || /^speed/.test(b.cause) || b.cause === 'mixed-speed';
    var out = { problem: problem, n: SP.length, list: [], unclear: null, notes: [] };
    if (!problem) return out;
    var lad = opts.ladder && opts.ladder.flat != null && opts.ladder.up != null && opts.ladder.down != null ? opts.ladder : null;
    var ladLeak = lad ? lad.flat - Math.min(lad.up, lad.down) >= CAUSE.LADDER_GAP : null;
    var add = function (k, name, ev, fix) { if (!ev.length) return; out.list.push({ k: k, name: name, conf: ev.length >= 2 ? 'likely' : 'possible', ev: ev, fix: fix }); };
    var absMean = function (L) { return mean(L.map(function (x) { return Math.abs(x.e); })); };

    // 1. over-reading the slope (the reverse pattern): downhill short, uphill long, flat fine
    if (R.overRead) { var up = R.speed[0], dn = R.speed[2], ev = ['Downhill ' + f1(dn.avg) + ' ft short, uphill ' + f1(up.avg) + ' ft long, flat about right (' + (R.speed[1].avg >= 0 ? '+' : '−') + f1(R.speed[1].avg) + ' ft).'];
      if (lad && !ladLeak) ev.push('Your speed ladder is even on every slope (' + lad.flat + ' / ' + lad.up + ' / ' + lad.down + ' balls) – the stroke can do it; the adjustment is too big.');
      add('overread', 'Over-reading the slope', ev, 'Read the slope, then pick a "plays-like" distance (downhill 20 ft plays like 15) and make that stroke – no extra hit or hold-back on top.'); }

    // 2. pressure: speed worse in tournaments (overall or on one slope), or short putts missed more in tournaments; the test is fine
    var T = SP.filter(function (x) { return x.p.play === 'tournament'; }), O = SP.filter(function (x) { return x.p.play !== 'tournament'; }), pev = [];
    if (T.length >= CAUSE.MIN_SIDE && O.length >= CAUSE.MIN_SIDE) {
      // overall, and on each slope on its own – nerves often show only where the speed is hard (e.g. downhill), and easy flat putts hide it
      var gaps = [{ name: '', t: T, o: O, min: CAUSE.MIN_SIDE }].concat(SLOPES.map(function (sl) { return { name: sl.name.toLowerCase() + ' ', t: T.filter(function (x) { return x.p.slope === sl.id; }), o: O.filter(function (x) { return x.p.slope === sl.id; }), min: 4 }; }))
        .filter(function (g) { return g.t.length >= g.min && g.o.length >= g.min; }).map(function (g) { g.ta = absMean(g.t); g.oa = absMean(g.o); return g; })
        .filter(function (g) { return g.ta - g.oa >= CAUSE.TOUR_FT && g.ta >= g.oa * CAUSE.TOUR_X; }).sort(function (x, y) { return (y.ta - y.oa) - (x.ta - x.oa); });
      if (gaps.length) { var g0 = gaps[0]; pev.push(cap1(g0.name) + (g0.name ? 'putts miss by ' : 'Speed misses average ') + f1(g0.ta) + ' ft in tournaments vs ' + f1(g0.oa) + ' ft in other rounds' + (gaps.length > 1 ? ' (also ' + andList(gaps.slice(1).map(function (g) { return (g.name || 'overall').trim(); })) + ')' : '') + '.'); } }
    else out.notes.push('Pressure needs ' + CAUSE.MIN_SIDE + '+ putts from ' + CFG.SPEED_FT + ' ft in both tournament and other rounds (' + T.length + ' / ' + O.length + ' so far).');
    var sh = function (L) { var S = L.filter(function (p) { return p.ft >= CFG.START_LO && p.ft <= CFG.START_HI; }); return { n: S.length, pct: pct(S.filter(function (p) { return p.made; }).length, S.length) }; };
    var tS = sh(P.filter(function (p) { return p.play === 'tournament'; })), oS = sh(P.filter(function (p) { return p.play !== 'tournament'; }));
    if (tS.n >= CAUSE.MIN_MAKE && oS.n >= CAUSE.MIN_MAKE && oS.pct - tS.pct >= CAUSE.MAKE_PTS) pev.push('3–8 footers: ' + pc(tS.pct) + ' made in tournaments vs ' + pc(oS.pct) + ' otherwise.');
    if (pev.length && lad && !ladLeak) pev.push('Your last speed ladder was fine on every slope – the skill is there in practice.');
    if (pev.length && lad && ladLeak) out.notes.push('Your speed ladder shows the leak too, so it isn’t only pressure.');
    add('pressure', 'Pressure / confidence', pev, 'Practice speed with something on it: a ladder that must finish long and inside 3 ft, start over on a miss. Same routine and same look at the hole before every putt.');


    // 3. not scaling the stroke: long on the shorter putts, short on the longer ones – the stroke drifts toward one size
    var band = function (lo, hi) { var B = SP.filter(function (x) { return x.p.ft >= lo && x.p.ft < hi; }); return { lo: lo, hi: hi, n: B.length, rel: mean(B.map(function (x) { return x.rel; })), ft: mean(B.map(function (x) { return x.e; })) }; };
    var bands = [band(CFG.SPEED_FT, 15), band(15, 25), band(25, 999)].filter(function (b) { return b.n >= CAUSE.MIN_BAND; }), sev = [];
    if (bands.length >= 2) { var nearB = bands[0], farB = bands[bands.length - 1];
      if (nearB.rel >= CAUSE.SCALE && farB.rel <= -CAUSE.SCALE) sev.push('From ' + nearB.lo + '–' + nearB.hi + ' ft putts finish ' + f1(nearB.ft) + ' ft long; from ' + farB.lo + (farB.hi > 100 ? ' ft+' : '–' + farB.hi + ' ft') + ' they finish ' + f1(farB.ft) + ' ft short.'); }
    if (sev.length && R.sameSpeed) sev.push('The same on slopes: downhill runs long and uphill comes up short – one stroke size for every putt.');
    add('scaling', 'Not scaling the stroke', sev, 'Speed ladder and "eyes on the hole" reps: putt to 10, 20, 30 and 40 ft in random order, looking at the target as you stroke – let the eyes set the length.');

    // 4. green-speed calibration: the miss changes by course, or it is worst on the first holes and settles later
    var cev = [], byC = {};
    SP.forEach(function (x) { var c = x.p.course || ''; if (!c) return; (byC[c] = byC[c] || []).push(x.rel); });
    var CS = Object.keys(byC).filter(function (c) { return byC[c].length >= CAUSE.MIN_COURSE; }).map(function (c) { return { c: c, rel: mean(byC[c]), n: byC[c].length }; }).sort(function (a, c) { return a.rel - c.rel; });
    if (CS.length >= 2) { var lo = CS[0], hi = CS[CS.length - 1];
      if (hi.rel - lo.rel >= CAUSE.COURSE_GAP && (lo.rel <= -CAUSE.BIAS || hi.rel >= CAUSE.BIAS)) cev.push('Short at ' + lo.c + ' (' + Math.round(Math.abs(lo.rel) * 100) + '% of the length' + (lo.rel < 0 ? ' short' : ' long') + '), ' + (hi.rel >= 0 ? 'long' : 'less short') + ' at ' + hi.c + ' (' + Math.round(Math.abs(hi.rel) * 100) + '%' + (hi.rel >= 0 ? ' long' : ' short') + ').'); }
    var E3 = SP.filter(function (x) { return x.p.hole <= 3; }), RS = SP.filter(function (x) { return E3.indexOf(x) < 0; });
    if (E3.length >= CAUSE.MIN_BAND && RS.length >= CAUSE.MIN_N) { var ea = mean(E3.map(function (x) { return Math.abs(x.rel); })), ra = mean(RS.map(function (x) { return Math.abs(x.rel); }));
      if (ea - ra >= 0.08 && ea >= ra * 1.3) cev.push('Holes 1–3 miss by ' + Math.round(ea * 100) + '% of the length vs ' + Math.round(ra * 100) + '% after – the speed settles once you have played a few greens.'); }
    var rel = SP.map(function (x) { return x.rel; }), m = mean(rel), s = sd(rel), miss = SP.filter(function (x) { return x.k !== 'holed'; });
    var nLong = miss.filter(function (x) { return x.e > 0; }).length, nShort = miss.filter(function (x) { return x.e < 0; }).length, nm = nLong + nShort;
    if (cev.length && SP.length >= CAUSE.MIN_N && Math.abs(m) >= CAUSE.BIAS && nm >= 6 && Math.max(nLong, nShort) / nm >= CAUSE.SAME_SIDE) cev.push('Overall a steady ' + Math.round(Math.abs(m) * 100) + '% ' + (m < 0 ? 'short' : 'long') + ' – the stroke is fine, the greens are a different speed from the ones you practice on.');
    add('greens', 'Green-speed calibration', cev, 'Before every round: lag 3 balls to the fringe from 30 and 50 ft on the practice green and adjust until they stop there. Note each course’s speed.');

    // 5. consistency – strike or tempo: misses scatter both ways, a big spread with little lean (rounds can't tell the two apart)
    var tev = [];
    if (SP.length >= CAUSE.MIN_N && s != null && s >= CAUSE.SPREAD && Math.abs(m) < s * 0.5 && !sev.length) {
      tev.push('Finishes are all over – the typical miss is ' + Math.round(s * 100) + '% of the putt’s length, with no steady lean.');
      if (nm >= 6 && nLong / nm >= CAUSE.TWO_SIDE && nShort / nm >= CAUSE.TWO_SIDE) tev.push(nShort + ' short and ' + nLong + ' long – both ways, at every distance.');
      if (lad && lad.flat < Math.max(lad.up, lad.down)) tev.push('The flat speed ladder ran out early too (' + lad.flat + ' balls).');
    }
    add('consistency', 'Consistency – strike or tempo', tev, 'Strike: a gate just wider than the putter head (or face tape) – centred contact keeps the speed you chose. Tempo: back on one metronome click, through on the next. Rounds can’t tell the two apart yet.');

    out.list.sort(function (a, c) { return (c.conf === 'likely') - (a.conf === 'likely') || c.ev.length - a.ev.length; });
    if (!out.list.some(function (c) { return c.conf === 'likely'; }))
      out.unclear = (out.list.length ? 'One sign so far – not enough to call it. ' : 'Not enough to separate the causes yet. ') + (lad ? 'A few more rounds with the read entered will sharpen it.' : 'A short game test with the speed ladder (flat, uphill, downhill) would tell: fine on the test means the course (pressure); off on the test too means the stroke.');
    return out;
  }

  // ---- v327 (Scott, Beta): putting tempo from the watch – one plain line, three average strokes (short / mid / long), every stroke ----
  var TBANDS = [{ id: 's', name: 'Under 10 ft', lo: 0, hi: 10, col: '#1D9E75' }, { id: 'm', name: '10–20 ft', lo: 10, hi: 20, col: '#378ADD' }, { id: 'l', name: '20 ft+', lo: 20, hi: 1e9, col: '#D85A30' }];
  function avgTrace(L) { var T = L.filter(function (p) { return p.tp.tr; }); if (!T.length) return null;
    var out = []; for (var i = 0; i < 150; i++) out.push(T.reduce(function (t, p) { return t + p.tp.tr[i]; }, 0) / T.length); return out; }
  function tempoStats(P) {
    var L = P.filter(function (p) { return p.tp && p.tp.r > 0; }); if (!L.length) return { n: 0 };
    var R = L.map(function (p) { return p.tp.r; }), m = mean(R), s = sd(R) || 0;
    var bands = TBANDS.map(function (b) { var B = L.filter(function (p) { return p.ft >= b.lo && p.ft < b.hi; });
      return { id: b.id, name: b.name, col: b.col, n: B.length, size: B.length ? mean(B.map(function (p) { return p.tp.sz || 0; })) : null, ratio: B.length ? mean(B.map(function (p) { return p.tp.r; })) : null, avg: avgTrace(B) }; });
    var T = L.filter(function (p) { return p.play === 'tournament'; }), O = L.filter(function (p) { return p.play !== 'tournament'; });
    var o = { n: L.length, traces: L.filter(function (p) { return p.tp.tr; }).length, ratio: m, spread: s, steady: s <= 0.2, bands: bands, putts: L,
      tour: T.length >= 3 && O.length >= 3 ? { t: mean(T.map(function (p) { return p.tp.r; })), o: mean(O.map(function (p) { return p.tp.r; })), avgT: avgTrace(T), avgO: avgTrace(O) } : null };
    // does the stroke grow with the putt? the bigger band's wrist turn should be clearly bigger (10 %+)
    var sb = bands[0], mb = bands[1], lb = bands[2];
    o.stops = lb.n >= 3 && mb.n >= 3 && lb.size <= mb.size * 1.1 ? 20 : mb.n >= 3 && sb.n >= 3 && mb.size <= sb.size * 1.1 ? 10 : null;
    o.line = (o.n < 5 ? 'Early read (' + o.n + ' putts): ' : '') + (o.steady ? 'Your tempo is steady (' + m.toFixed(1) + ':1)' : 'Your tempo changes from putt to putt (' + Math.max(0.5, m - s).toFixed(1) + '–' + (m + s).toFixed(1) + ':1)') +
      (o.stops ? ', but your stroke stops growing past ' + o.stops + ' ft.' : lb.n >= 3 && mb.n >= 3 ? ', and your stroke grows with the distance.' : '.');
    if (o.tour && Math.abs(o.tour.t - o.tour.o) >= 0.2) o.line += ' In tournaments it’s ' + o.tour.t.toFixed(1) + ':1 against ' + o.tour.o.toFixed(1) + ':1 in other rounds.';
    return o;
  }

  function f1(x) { return (Math.round(Math.abs(x) * 10) / 10).toFixed(1); }
  function pc(x) { return x == null ? '–' : Math.round(x) + '%'; }
  // what to work on, most important first. sev: 2 = a clear problem, 1 = worth watching, 0 = a strength
  function findings(R) {
    var F = [], b = R.breaking, s = R.start, cost = function (v) { return v != null && v < -0.05 ? ' Costs about ' + f1(v) + ' strokes a round.' : ''; };
    var CAUSE = {
      read: { t: 'Breaking putts: green reading', x: 'Your straight 3–8 footers go in (' + pc(s.madePct) + ' vs ' + pc(s.benchPct) + ' for the benchmark), and ' + b.counts.line + ' of ' + b.known + ' breaking misses had the pace right. The stroke starts it on line – the read is off.', focus: 'Green reading' },
      start: { t: 'Breaking putts: start line', x: 'Most breaking misses had the pace right, but your straight 3–8 footers miss too (' + pc(s.madePct) + ' vs ' + pc(s.benchPct) + '). Fix the start line first – the read may be fine.', focus: 'Short putts – start line' },
      'read-or-start': { t: 'Breaking putts: the line', x: b.counts.line + ' of ' + b.known + ' breaking misses had the pace right, so it is the line. ' + (s.status === 'few' ? 'Enter the read on more straight putts to tell green reading from start line.' : 'Straight putts are a little under the benchmark (' + pc(s.madePct) + ' vs ' + pc(s.benchPct) + ') – likely some of both.'), focus: 'Green reading + start line' },
      'speed-long': { t: 'Breaking putts: speed (too firm)', x: b.counts.hot + ' of ' + b.known + ' breaking misses finished too long. Too much pace takes the break out – a speed problem, not the read.', focus: 'Putting speed control' },
      'speed-short': { t: 'Breaking putts: speed (short)', x: b.counts.short + ' of ' + b.known + ' breaking misses never got to the hole. Dying it short lets it fall off low – a speed problem, not the read.', focus: 'Putting speed control' },
      'mixed-speed': { t: 'Breaking putts: speed and line', x: 'Breaking misses are split – ' + b.counts.line + ' with the pace right, ' + (b.counts.hot + b.counts.short) + ' with bad speed. Get the speed steady first; the read is easier to judge after.', focus: 'Putting speed control' }
    };
    if (b.cause !== 'few') { var c = CAUSE[b.cause], sideTxt = b.side === 'low' ? ' Most line misses were on the low side – play more break.' : b.side === 'high' ? ' Most line misses were on the high side – play less break, or it is a touch firm.' : '';
      var bad = b.madePct != null && b.benchPct != null && b.madePct < b.benchPct - 3;
      F.push({ k: 'breaking', sev: bad || b.perRound < -0.3 ? 2 : 1, title: c.t, text: c.x + (isLine2(b.cause) ? sideTxt : '') + cost(b.perRound), focus: c.focus, cost: b.perRound }); }
    if (s.status === 'poor' || (s.status === 'fair' && s.lean)) F.push({ k: 'start', sev: s.status === 'poor' ? 2 : 1, title: 'Start line on straight putts', cost: null, focus: 'Short putts – start line',
      text: 'Straight 3–8 footers: ' + s.made + ' of ' + s.n + ' made (' + pc(s.madePct) + ', benchmark ' + pc(s.benchPct) + ').' + (s.lean ? ' Line misses go ' + s.lean + ' (' + (s.lean === 'left' ? s.left : s.right) + ' of ' + (s.left + s.right) + ') – check aim and face at impact.' : '') });
    else if (s.status === 'good') F.push({ k: 'start', sev: 0, title: 'Start line is solid', cost: null, text: 'Straight 3–8 footers: ' + s.made + ' of ' + s.n + ' made (' + pc(s.madePct) + ', benchmark ' + pc(s.benchPct) + ')' + (s.short35.n >= 4 ? '; 3–5 ft: ' + s.short35.made + ' of ' + s.short35.n : '') + '.' });
    var SR = R.ranges.filter(function (g) { return g.id === 'short'; })[0];
    if (SR.misses >= 4 && SR.shortPct >= 50) F.push({ k: 'shortpace', sev: SR.shortPct >= 65 ? 2 : 1, title: 'Short putts dying short', focus: 'Short putts – finish them long', cost: null,
      text: SR.short + ' of ' + SR.misses + ' missed putts from ' + SR.name + ' never reached the hole. A putt that stops short has no chance; one with the speed to finish up to 12 in long does.' });
    var up = R.speed[0], dn = R.speed[2];
    if (R.sameSpeed) F.push({ k: 'slope', sev: 2, title: 'Same speed uphill and downhill', focus: 'Uphill / downhill speed', cost: null,
      text: 'Downhill putts finish ' + f1(dn.avg) + ' ft long on average, uphill ones ' + f1(up.avg) + ' ft short. You hit them the same – the stroke isn’t changing for the slope.' });
    else if (R.overRead) F.push({ k: 'slope', sev: 2, title: 'Over-adjusting for slope', focus: 'Uphill / downhill speed', cost: null,
      text: 'Downhill putts finish ' + f1(dn.avg) + ' ft short on average and uphill ones ' + f1(up.avg) + ' ft long – the opposite of most players. You see the slope and correct too much.' });
    else R.speed.forEach(function (o) { if (o.issue !== 'long' && o.issue !== 'short') return;
      F.push({ k: 'slope-' + o.id, sev: 1 + (Math.abs(o.avg) >= 4 ? 1 : 0), title: o.name + ' putts ' + (o.issue === 'long' ? 'run long' : 'come up short'), focus: o.name + ' speed', cost: null,
        text: o.name + ' putts from ' + CFG.SPEED_FT + ' ft+ finish ' + f1(o.avg) + ' ft ' + (o.avg >= 0 ? 'long' : 'short') + ' on average; ' + (o.issue === 'long' ? o.hot + ' of ' + o.misses + ' misses went too long.' : o.short + ' of ' + o.misses + ' misses came up short.') }); });
    var L = R.lag;
    if (L.n >= 5 && (L.in3Pct < 50 || L.threePct >= 12 || L.lean)) F.push({ k: 'lag', sev: L.perRound < -0.3 || L.threePct >= 15 ? 2 : 1, title: 'Lag putting' + (L.lean ? ': leaving them ' + L.lean : ''), focus: L.lean === 'long' ? 'Lag speed – finishing long' : L.lean === 'short' ? 'Lag speed – finishing short' : 'Lag putting', cost: L.perRound,
      text: 'From 20 ft+: ' + pc(L.in3Pct) + ' finish inside 3 ft, ' + pc(L.threePct) + ' 3-putt' + (L.leave != null ? ', average leave ' + f1(L.leave) + ' ft' : '') + (L.lean ? '; ' + (L.lean === 'short' ? L.short : L.long) + ' of ' + L.far + ' speed misses were ' + L.lean : '') + '.' + cost(L.perRound) });
    // v337 (Scott): always one thing going well, in green – the best true one, never invented
    if (!F.some(function (f) { return !f.sev; })) { var gd = good(R); if (gd) F.push(gd); }
    // same weight: a specific cause (the read, start line, a slope) before lag in general – it is usually why the lag putts suffer
    return F.sort(function (a, b2) { return b2.sev - a.sev || (a.k === 'lag') - (b2.k === 'lag') || (a.cost || 0) - (b2.cost || 0); });
  }
  /** v337: the strongest true positive – 3–5 ft makes, a range that gains strokes, lag putting, a slope holding its own; else the range closest to the benchmark. */
  function good(R) {
    var C = [], M = R.made35, L = R.lag, lc = function (x) { return String(x).toLowerCase(); };
    if (M && M.n >= 5 && M.pct >= 75) C.push({ w: M.pct, f: { k: 'good-35', sev: 0, title: '3–5 footers are dropping', cost: null, text: pc(M.pct) + ' of putts from 3–5 ft found the hole (' + M.made + ' of ' + M.n + '). Keep up the start line work.' } });
    R.bands.filter(function (b) { return b.n >= 3 && b.perRound > 0.05; }).forEach(function (b) { C.push({ w: 80 + 100 * b.perRound, f: { k: 'good-band', sev: 0, title: 'Gaining from ' + lc(b.name), cost: null, text: 'You gain ' + f1(b.perRound) + ' strokes a round from ' + lc(b.name) + ' (' + b.n + ' putts) against the benchmark.' } }); });
    if (L && L.n >= 5 && L.threePct != null && L.threePct <= 6) C.push({ w: 70, f: { k: 'good-lag', sev: 0, title: 'Few 3-putts from long range', cost: null, text: 'From 20 ft+, ' + L.three + ' of ' + L.n + ' first putts became 3-putts (' + pc(L.threePct) + ').' } });
    else if (L && L.n >= 5 && L.in3Pct >= 60) C.push({ w: 65, f: { k: 'good-lag', sev: 0, title: 'Lag putts finish close', cost: null, text: pc(L.in3Pct) + ' of first putts from 20 ft+ finished inside 3 ft (' + L.in3 + ' of ' + L.n + ').' } });
    R.slopes.filter(function (o) { return o.n >= 4 && o.perRound >= -0.02; }).forEach(function (o) { C.push({ w: 50, f: { k: 'good-slope', sev: 0, title: o.name + ' putts are holding their own', cost: null, text: o.name + ' putts (' + o.n + ') are level with the benchmark or better.' } }); });
    if (C.length) return C.sort(function (a, b) { return b.w - a.w; })[0].f;
    var best = R.bands.filter(function (b) { return b.n >= 3; }).sort(function (a, b) { return b.perRound - a.perRound; })[0];
    return best ? { k: 'good-best', sev: 0, title: 'Strongest range: ' + lc(best.name), cost: null, text: best.name + ' is your best range – ' + (best.perRound >= -0.05 ? 'level with' : f1(best.perRound) + ' a round behind') + ' the benchmark. Build from there.' } : null;
  }
  function isLine2(c) { return c === 'read' || c === 'start' || c === 'read-or-start'; }
  function headline(R) {
    if (!R.putts) return { title: 'No putts yet', sub: 'Finish a round with every shot entered to see where your putting strokes are lost.' };
    var worst = R.bands.filter(function (b) { return b.n; }).sort(function (a, b) { return a.perRound - b.perRound; })[0], top = R.findings.filter(function (f) { return f.sev > 0; })[0];
    var title = top ? top.title : R.sgRound >= -0.2 ? 'Putting is holding its own' : 'Putting costs ' + f1(R.sgRound) + ' a round';
    var sub = worst && worst.perRound < -0.2 ? 'Most strokes are lost from ' + worst.name.toLowerCase() + ' – ' + f1(worst.perRound) + ' a round.' : 'No distance costs you more than a fifth of a stroke a round.';
    return { title: title, sub: sub };
  }

  // ---------------- the page ----------------
  function ui(env) {
    var view = env.view, esc = env.esc;
    function S() { if (!view.pua) view.pua = { n: 10, tour: false, who: null, tip: {}, from: 'mygame' }; return view.pua; }
    function who() { var s = S(), names = env.players(); if (!s.who || !names.some(function (n) { return env.same(n, s.who); })) s.who = env.who(); return s.who; }
    function data() {
      // v325 (Scott): the same time frame as My Game – a period, the last 1–4 rounds, or Choose (one tournament's rounds) – and the
      // choice carries between the two pages. "Tournaments" keeps only the rounds tagged as a tournament in that time frame.
      var s = S(), w = who(), bl = env.bench(w), Pd = env.period ? env.period(w) : null;
      var list = (Pd ? Pd.rounds : env.rounds(w)).filter(function (r) { return !r.scoreOnly; }).sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
      if (!Pd && s.n) list = list.slice(0, s.n);
      var tourN = list.filter(function (r) { return r.play === 'tournament'; }).length;
      if (s.tour) list = list.filter(function (r) { return r.play === 'tournament'; });
      var C = collect(list, env.SG, bl);
      return { w: w, bl: bl, blName: env.SG.baseline(bl).name, periodHTML: Pd ? Pd.html : '', periodName: Pd ? Pd.name : '', tourN: tourN,
        R: analyse(C, env.SG, bl, { ladder: env.ladder ? env.ladder(w) : null }) };
    }
    function sg(v) { return v == null ? '–' : (v >= 0 ? '+' : '−') + f1(v); }
    function tip(k, label) { return '<button class="puai" data-act="puatip" data-v="' + k + '" aria-label="' + esc(label) + '" aria-expanded="' + !!S().tip[k] + '">i</button>'; }
    function tipBody(k, html) { return S().tip[k] ? '<p class="puatipb" id="puatip-' + k + '">' + html + '</p>' : ''; }
    function bars(rows, max) {
      return '<div class="puabars">' + rows.map(function (r) { var v = r.perRound, w = !r.n || v == null ? 0 : Math.min(50, Math.abs(v) / max * 50);
        return '<div class="puabr' + (r.n ? '' : ' none') + '"><b>' + esc(r.name) + '</b><span class="cvtd"><s></s>' + (w ? '<i class="' + (v < 0 ? 'neg' : 'pos') + '" style="' + (v < 0 ? 'right' : 'left') + ':50%;width:' + w.toFixed(1) + '%"></i>' : '') + '</span>' +
          '<span class="puav' + (r.n && v <= -0.3 ? ' bad' : '') + '">' + (r.n ? sg(v) : '–') + '</span><small>' + (r.n || 0) + '</small></div>'; }).join('') + '</div>';
    }
    function stack(c) {
      var parts = [['line', 'Pace right', c.line], ['hot', 'Too long', c.hot], ['short', 'Short', c.short]], tot = c.line + c.hot + c.short;
      if (!tot) return '';
      return '<div class="puastack" role="img" aria-label="' + esc(parts.map(function (p) { return p[2] + ' ' + p[1].toLowerCase(); }).join(', ')) + '">' + parts.map(function (p) { return p[2] ? '<i class="ps-' + p[0] + '" style="flex:' + p[2] + '">' + p[2] + '</i>' : ''; }).join('') + '</div>' +
        '<div class="puakey">' + parts.map(function (p) { return '<span><u class="ps-' + p[0] + '"></u>' + esc(p[1]) + '</span>'; }).join('') + '</div>';
    }
    // speed by slope: one row per slope, each putt a dot on short ← hole → past (±10 ft), the average a bar
    // v375 (Scott): scaled to the longest miss (never tighter than the green zone); a circle = holed, a cross = missed, side by side; the average is a labelled ▲ under the dots
    function slopeSVG(G) {
      var SP = G.rows, W = 340, rowH = 68, top = 15, H = top + rowH * SP.length + 15, x0 = 68, x1 = W - 2, M = chartMax(G), pad = 11, X = function (v) { return x0 + pad + (v + M) / (2 * M) * (x1 - x0 - 2 * pad); }, ft = (x1 - x0 - 2 * pad) / (2 * M);
      var st = M <= 4 ? 1 : M <= 8 ? 2 : M <= 20 ? 5 : 10, T = [0]; for (var v = st; v <= M; v += st) T.push(v, -v);
      var h = '<svg class="puaslope" viewBox="0 0 ' + W + ' ' + H + '" data-max="' + M + '" role="img" aria-label="Where putts from ' + esc(G.name) + ' finished, by slope">';
      h += '<rect x="' + X(G.zone[0]).toFixed(1) + '" y="' + top + '" width="' + (X(G.zone[1]) - X(G.zone[0])).toFixed(1) + '" height="' + rowH * SP.length + '" class="puazone"/>';
      T.forEach(function (v) { h += '<line x1="' + X(v).toFixed(1) + '" x2="' + X(v).toFixed(1) + '" y1="' + top + '" y2="' + (top + rowH * SP.length) + '" class="' + (v ? 'puagrid' : 'puahole') + '"/><text x="' + X(v).toFixed(1) + '" y="' + (H - 3) + '" class="puatick">' + (v ? Math.abs(v) + ' ft' : 'hole') + '</text>'; });
      h += '<text x="' + x0 + '" y="10" class="puaend">← short</text><text x="' + x1 + '" y="10" class="puaend r">long →</text>';
      // the dot size for this chart: as big as lets every stack of putts stay within its own foot
      var stack = function (o) { var by = {}; o.pts.forEach(function (p) { var k = Math.round(p.signed * 2) / 2; (by[k] = by[k] || []).push(p); }); return by; }, most = 1; SP.forEach(function (o) { var by = stack(o); Object.keys(by).forEach(function (k) { most = Math.max(most, by[k].length); }); });
      var R = 5, per = 3; [5, 4, 3.2, 2.5, 2, 1.6, 1.3].some(function (q) { R = q; per = Math.floor(46 / (2 * q + 1.6)); return Math.ceil(most / per) * (2 * q + 1.6) <= Math.max(10, ft * 0.92); }); var gapD = 2 * R + 1.6;
      SP.forEach(function (o, i) { var y0 = top + rowH * i, cy = y0 + 28, by = stack(o), bad = o.issue === 'long' || o.issue === 'short';
        if (i) h += '<line x1="4" x2="' + x1 + '" y1="' + y0 + '" y2="' + y0 + '" class="puagrid"/>';
        h += '<text x="2" y="' + (y0 + 25) + '" class="puarl">' + esc(o.name) + '</text>' + (o.n ? '<text x="2" y="' + (y0 + 37) + '" class="puarc">' + o.n + ' putt' + (o.n === 1 ? '' : 's') + '</text>' : '') + '<text x="2" y="' + (y0 + (o.n ? 49 : 37)) + '" class="puarn' + (bad ? ' bad' : '') + '">' + (!o.n ? 'no putts' : Math.abs(o.avg) < 0.05 ? 'avg at the hole' : 'avg ' + f1(o.avg) + ' ft ' + (o.avg > 0 ? 'long' : 'short')) + '</text>';
        // putts that finished in the same place: columns, side by side, kept within their own foot
        Object.keys(by).forEach(function (k) { var L = by[k].sort(function (a, b) { return (b.made ? 1 : 0) - (a.made ? 1 : 0); }), nc = Math.ceil(L.length / per), dx = Math.min(gapD, Math.max(10, ft * 0.92) / nc);
          L.forEach(function (p, j) { var c = Math.floor(j / per), inC = Math.min(per, L.length - c * per), px = X(p.signed) + (c - (nc - 1) / 2) * dx, py = cy + (j % per - (inC - 1) / 2) * gapD;
            h += p.made ? '<circle cx="' + px.toFixed(1) + '" cy="' + py.toFixed(1) + '" r="' + R + '" class="puadot made"/>' : '<path d="' + crossPath(px, py, R * 0.8) + '" class="puax ' + slopeCls(p, G) + '"' + (R < 4 ? ' style="stroke-width:' + (R < 2.5 ? 1 : 1.5) + '"' : '') + '/>'; }); });
        if (o.n) { var ax = X(o.avg), ay = y0 + rowH - 11; h += '<path d="M' + ax.toFixed(1) + ' ' + ay + ' l5.5 9 l-11 0 z" class="puaavgt' + (bad ? ' bad' : '') + '"/>'; } });
      return h + '</svg>';
    }
    function slopeCls(p, G) { return p.signed >= G.zone[0] && p.signed <= G.zone[1] ? 'inz' : p.signed < 0 ? 'short' : 'hot'; }
    function crossPath(x, y, a) { return 'M' + (x - a).toFixed(1) + ' ' + (y - a).toFixed(1) + ' L' + (x + a).toFixed(1) + ' ' + (y + a).toFixed(1) + ' M' + (x + a).toFixed(1) + ' ' + (y - a).toFixed(1) + ' L' + (x - a).toFixed(1) + ' ' + (y + a).toFixed(1); }
    function slopeKey(G) { // only what is on the chart: a circle = holed, a cross = missed
      var has = function (c) { return G.rows.some(function (o) { return o.pts.some(function (p) { return c === 'made' ? p.made : !p.made && slopeCls(p, G) === c; }); }); }, I = function (d, t) { return '<span><svg width="11" height="11" viewBox="0 0 11 11" aria-hidden="true">' + d + '</svg> ' + t + '</span>'; }, X = function (c, t) { return has(c) ? I('<path d="' + crossPath(5.5, 5.5, 4) + '" class="puax ' + c + '"/>', t) : ''; };
      return '<p class="puakey">' + (has('made') ? I('<circle cx="5.5" cy="5.5" r="4.5" class="puadot made"/>', 'holed') : '') + X('inz', 'missed, in the zone') + X('short', 'missed, too short') + X('hot', 'missed, too long') + I('<path d="M5.5 1 L11 10 L0 10 z" class="puaavgt"/>', 'average') + '</p>';
    }
    // v352 (Scott): stroke ratio by slope – 1.5 to 2.5 (beyond sits on the edge as an arrow), every 0.1 gridded, 1.8–2.2 and 1.9–2.1 shaded
    function ratioSVG(G) {
      var SP = G.rows, W = 340, rowH = 42, top = 8, H = top + rowH * SP.length + 18, x0 = 96, x1 = W - 14, lo = 1.5, hi = 2.5, X = function (v) { return x0 + (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (x1 - x0); }, B = top + rowH * SP.length;
      var h = '<svg class="puaslope puaratio" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Stroke ratio of putts from ' + esc(G.name) + ', by slope">';
      h += '<rect x="' + X(1.8).toFixed(1) + '" y="' + top + '" width="' + (X(2.2) - X(1.8)).toFixed(1) + '" height="' + rowH * SP.length + '" class="puarz1"/><rect x="' + X(1.9).toFixed(1) + '" y="' + top + '" width="' + (X(2.1) - X(1.9)).toFixed(1) + '" height="' + rowH * SP.length + '" class="puarz0"/>';
      for (var k = 0; k <= 10; k++) { var v = lo + k / 10, lab = [0, 3, 5, 7, 10].indexOf(k) >= 0; h += '<line x1="' + X(v).toFixed(1) + '" x2="' + X(v).toFixed(1) + '" y1="' + top + '" y2="' + B + '" class="' + (k === 5 ? 'puahole' : lab ? 'puagrid' : 'puagrid2') + '"/>' + (lab ? '<text x="' + X(v).toFixed(1) + '" y="' + (H - 3) + '" class="puatick">' + v.toFixed(1) + '</text>' : ''); }
      SP.forEach(function (o, i) { var cy = top + rowH * i + rowH / 2;
        h += '<text x="4" y="' + (cy - 2) + '" class="puarl">' + esc(o.name) + '<tspan class="puarc" dx="4">(' + o.n + ')</tspan></text><text x="4" y="' + (cy + 11) + '" class="puarn' + (o.n >= 3 && ratioGrade(o.avg) === 2 ? ' bad' : '') + '">' + (o.n ? 'avg ' + o.avg.toFixed(1) + ' : 1' : 'no putts') + '</text>';
        o.pts.forEach(function (p, j) { var jy = cy + ((j * 7) % 5 - 2) * 3, cx = X(p.r);
          h += p.r < lo ? '<path d="M' + (cx - 2).toFixed(1) + ' ' + jy + ' l7 -4.5 l0 9 z" class="puarg2"/>' : p.r > hi ? '<path d="M' + (cx + 2).toFixed(1) + ' ' + jy + ' l-7 -4.5 l0 9 z" class="puarg2"/>'
            : '<circle cx="' + cx.toFixed(1) + '" cy="' + jy + '" r="3.6" class="puarg' + p.g + '"/>'; });
        if (o.n) h += '<line x1="' + X(o.avg).toFixed(1) + '" x2="' + X(o.avg).toFixed(1) + '" y1="' + (cy - 14) + '" y2="' + (cy + 14) + '" class="puaavg"/>'; });
      return h + '</svg>';
    }
    // the strokes drawn on top of each other, lined up at the strike: back = up, forward = down. lines: [{ tr, col, w, op }]
    function strokeSVG(lines, H) {
      var W = 340, x0 = 8, x1 = W - 8, top = 10, bot = H - 22, mid = (top + bot) / 2, max = 30;
      lines.forEach(function (l) { l.tr.forEach(function (v) { if (Math.abs(v) > max) max = Math.abs(v); }); });
      var X = function (i) { return x0 + i / 149 * (x1 - x0); }, Y = function (v) { return mid - v / max * (bot - top) / 2; };
      var h = '<svg class="puatr" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Putting strokes, lined up at the strike">' +
        '<line x1="' + x0 + '" x2="' + x1 + '" y1="' + mid + '" y2="' + mid + '" class="puagrid"/><line x1="' + X(100) + '" x2="' + X(100) + '" y1="' + top + '" y2="' + bot + '" class="puahole" stroke-dasharray="3 3"/>' +
        '<text x="' + X(100) + '" y="' + (H - 6) + '" class="puatick">strike</text><text x="' + X(0) + '" y="' + (H - 6) + '" class="puaend">1 s before</text>' +
        '<text x="' + (x0 + 2) + '" y="' + (top + 9) + '" class="puaend">back ↑</text><text x="' + (x0 + 2) + '" y="' + (bot - 3) + '" class="puaend">through ↓</text>';
      lines.forEach(function (l) { h += '<path d="' + l.tr.map(function (v, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); }).join(' ') + '" fill="none" stroke="' + l.col + '" stroke-width="' + (l.w || 1.2) + '" stroke-opacity="' + (l.op || 1) + '" stroke-linejoin="round"/>'; });
      return h + '</svg>';
    }
    function ratioCardHTML(R) {
      var s = S(), G = R.ratio.filter(function (g) { return g.id === s.rband; })[0] || R.ratio.filter(function (g) { return g.n; })[0] || R.ratio[0]; s.rband = G.id;
      var why = function (r) { return r < 2 ? 'slow through' : 'quick through'; };
      return '<div class="frostcard bzcard" id="puaratio"><h3 class="bzh">Tempo by slope ' + tip('ratio', 'About this chart') + '</h3>' + tipBody('ratio', 'Each dot is a putt measured by your Apple Watch: its backstroke time ÷ the time from the top to the strike. Tour players are about 2:1 and keep it the same on every putt – only the length of the stroke changes with distance and slope. Green 1.9–2.1, amber 1.8–2.2, red outside; the black bar is the row’s average. Under 2 = slow through the ball, over 2 = quick through it.') +
        '<div class="bzseg puaband" id="puarband" role="group" aria-label="Distance">' + R.ratio.map(function (g) { var on = g.id === G.id; return '<button class="' + (on ? 'sel' : '') + '" data-act="puarband" data-v="' + g.id + '" aria-pressed="' + on + '">' + g.name + '<small>' + g.n + '</small></button>'; }).join('') + '</div>' +
        '<p class="puacap"><b>Same tempo on every putt.</b> Green zone: 1.9–2.1 : 1.</p>' + (G.n ? ratioSVG(G) +
          '<p class="puakey"><span><i class="rg0"></i>1.9–2.1</span><span><i class="rg1"></i>1.8–2.2</span><span><i class="rg2"></i>outside</span><span><i class="ravg"></i>average</span></p>' +
          '<div class="puasum puasum2"><span class="b">' + G.n + ' putt' + (G.n === 1 ? '' : 's') + ' with tempo</span><span></span>' +
          '<span>• Average</span><span class="r b">' + G.avg.toFixed(1) + ' : 1</span>' +
          '<span>• In the green</span><span class="r b">' + G.green + ' (' + pc(G.greenPct) + ')</span>' +
          (G.worst ? '<span>• ' + esc(G.worst.name) + '</span><span class="r b bad">' + G.worst.avg.toFixed(1) + ' : 1 – ' + why(G.worst.avg) + '</span>' : '') + '</div>'
          : '<p class="muted">No putts from ' + esc(G.name) + ' with tempo yet.</p>') +
        (G.noTempo ? '<p class="muted puanote">Not on the chart: ' + G.noTempo + ' putt' + (G.noTempo === 1 ? '' : 's') + ' with no tempo (watch off or not measured).</p>' : '') + '</div>';
    }
    function tempoCardHTML(T) {
      var s = S(), bands = T.bands.filter(function (b) { return b.avg; });
      var h = '<div class="frostcard bzcard puatempo" id="puatempo"><h3 class="bzh">Tempo ' + tip('tempo', 'About tempo') + '</h3>' +
        tipBody('tempo', 'Measured by your Apple Watch on the putts you entered on the watch. Tempo = backstroke time ÷ time from the top to the strike; tour players are about 2:1 and keep it the same on every putt. Only the length of the stroke should change with the distance. Nothing is shown on the watch during a round (Rules of Golf 4.3).') +
        '<p class="puatline">' + esc(T.line) + '</p>' +
        '<div class="puatiles"><span><b>' + T.ratio.toFixed(1) + ':1</b><small>Tempo</small></span><span><b class="' + (T.steady ? '' : 'bad') + '">±' + T.spread.toFixed(1) + '</b><small>Putt to putt</small></span>' +
        '<span><b>' + T.n + '</b><small>Putts measured</small></span></div>';
      if (bands.length) h += '<p class="puagrp">Your average stroke</p>' + strokeSVG(bands.map(function (b) { return { tr: b.avg, col: b.col, w: 2.4 }; }), 150) +
        '<div class="puakey">' + bands.map(function (b) { return '<span><u style="background:' + b.col + '"></u>' + esc(b.name) + ' · ' + b.n + '</span>'; }).join('') + '</div>';
      if (T.traces) {
        if (!s.tall) h += '<button class="puamore" data-act="puatall" data-v="1" id="puatall">See every stroke ›</button>';
        else {
          var F = s.tf || 'all', P = T.putts.filter(function (p) { return p.tp.tr && (F === 'all' || (F === 's' && p.ft < 10) || (F === 'l' && p.ft >= 20) || (F === 'miss' && !p.made) || (F === 'tour' && p.play === 'tournament')); });
          var col = function (ft) { return ft < 10 ? '#1D9E75' : ft < 20 ? '#378ADD' : '#D85A30'; }, av = P.length ? avgTrace(P) : null;
          h += '<p class="puagrp">Every stroke</p><div class="bzseg puatf" role="group" aria-label="Which putts">' + [['all', 'All'], ['s', 'Under 10'], ['l', '20 ft+'], ['miss', 'Missed'], ['tour', 'Tourn.']].map(function (o) {
            return '<button class="' + (o[0] === F ? 'sel' : '') + '" data-act="puatf" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>' +
            (P.length ? strokeSVG(P.map(function (p) { return { tr: p.tp.tr, col: col(p.ft), op: 0.5 }; }).concat(F === 'tour' && T.tour && T.tour.avgO ? [{ tr: T.tour.avgO, col: '#8a96a3', w: 2.4 }] : []).concat(av ? [{ tr: av, col: 'var(--pua-ink, #1f2d38)', w: 2.6 }] : []), 190) +
              '<p class="muted puanote">' + P.length + ' putt' + (P.length === 1 ? '' : 's') + ' · thick line = their average' + (F === 'tour' && T.tour ? ' · grey = other rounds' : '') + (T.tour && F === 'all' ? ' · tournaments ' + T.tour.t.toFixed(1) + ':1, other rounds ' + T.tour.o.toFixed(1) + ':1' : '') + '</p>'
              : '<p class="muted">No putts here.</p>') +
            '<button class="puamore" data-act="puatall" data-v="0">Hide strokes</button>';
        }
      }
      return h + '</div>';
    }
    function html() {
      var s = S(), d = data(), R = d.R, names = env.players();
      var h = '<div class="frostpage theme-sky bzpage puapage" id="puapage"><div class="topbar frost">' + (s.from === 'mygame' ? '<button class="txt frostbtn" data-act="mygame">‹ My Game</button>' : '<button class="txt frostbtn" data-act="home">‹ Home</button>') +
        '<div class="title"><b>Putting</b><span>' + esc((d.w ? d.w + ' · ' : '') + R.rounds + (s.tour ? ' tournament' : '') + ' round' + (R.rounds === 1 ? '' : 's') + ' · vs ' + d.blName) + '</span></div><span class="tbspace"></span></div>';
      if (names.length > 1) h += '<div class="hchips" id="puawho">' + names.map(function (n) { var on = env.same(n, d.w); return '<button class="frostchip' + (on ? ' sel' : '') + '" data-act="puawho" data-v="' + esc(n) + '" aria-pressed="' + on + '">' + esc(n) + '</button>'; }).join('') + '</div>';
      h += '<div class="puaper mygamepage">' + d.periodHTML + '</div>' +
        '<div class="bzseg puatour" id="puatour" role="group" aria-label="Which rounds">' + [[false, 'All rounds'], [true, 'Tournaments' + (d.tourN ? ' (' + d.tourN + ')' : '')]].map(function (o) { var on = !!s.tour === o[0];
          return '<button class="' + (on ? 'sel' : '') + '" data-act="puatour" data-v="' + (o[0] ? 1 : 0) + '" aria-pressed="' + on + '">' + o[1] + '</button>'; }).join('') + '</div>';
      if (s.tour && !d.tourN) return h + '<div class="frostcard bzcard" id="puaempty"><h3 class="bzh">No tournament rounds here</h3><p class="muted">None of the rounds in ' + esc((d.periodName || 'this time frame').toLowerCase()) + ' is tagged as a tournament. Tag a round on its scorecard, or pick a wider time frame.</p></div></div>';
      if (!R.putts) return h + '<div class="frostcard bzcard" id="puaempty"><h3 class="bzh">Putting analysis</h3><p>' + esc(R.head.sub) + '</p></div></div>';
      // headline + tiles
      h += '<div class="frostcard bzcard puahead" id="puahead"><p class="puaeye">Where your putting strokes are lost</p><h3 class="puat">' + esc(R.head.title) + '</h3><p class="puasub">' + esc(R.head.sub) + '</p>' +
        '<div class="puatiles"><span><b class="' + (R.sgRound < -0.3 ? 'bad' : '') + '">' + sg(R.sgRound) + '</b><small>SG / round</small></span><span><b>' + R.puttsRound.toFixed(1) + '</b><small>Putts / round</small></span>' +
        '<span><b>' + (R.made35.n ? pc(R.made35.pct) : '–') + '</b><small>Made 3–5 ft (' + R.made35.made + '/' + R.made35.n + ')</small></span><span><b>' + R.threeRound.toFixed(1) + '</b><small>3-putts / round</small></span></div></div>';
      // findings
      var F = R.findings;
      if (F.length) h += '<div class="frostcard bzcard" id="puafind"><h3 class="bzh">Key findings</h3>' + F.map(function (f) {
        return '<div class="puaf sev' + f.sev + '" data-k="' + f.k + '"><b>' + (f.sev ? '● ' : '✓ ') + esc(f.title) + '</b><p>' + esc(f.text) + '</p>' + (f.focus && f.sev ? '<small>Practice: ' + esc(f.focus) + '</small>' : '') + '</div>'; }).join('') + '</div>';
      // where strokes go
      var max = Math.max(1, Math.max.apply(null, R.bands.concat(R.types, R.slopes).map(function (r) { return Math.abs(r.perRound || 0); })));
      h += '<div class="frostcard bzcard" id="puawhere"><h3 class="bzh">Strokes a round ' + tip('where', 'About these bars') + '</h3>' + tipBody('where', 'Strokes gained a round against ' + esc(d.blName) + ', from where each putt started. Left of the line = lost. The number on the right is how many putts. Straight / breaking and the slopes only count putts with the read entered.') +
        '<p class="puagrp">By distance</p>' + bars(R.bands, max) + '<p class="puagrp">By break</p>' + bars(R.types, max) + '<p class="puagrp">By slope</p>' + bars(R.slopes, max) + '</div>';
      // breaking putts
      var B = R.breaking, st = R.start;
      h += '<div class="frostcard bzcard" id="puabrk"><h3 class="bzh">Breaking putts <span class="puahsub">3–15 ft, breaking left or right</span> ' + tip('brk', 'How misses are read') + '</h3>' + tipBody('brk', 'A miss that stopped up to 12 in long from 8 ft and in, up to 18 in long from 9–15 ft (or right beside the hole) had the pace right – it was the line. Longer than that, or short, is speed. If your straight putts go in, a line miss on a breaking putt is the read; if straight putts miss too, it is more likely start line.') +
        // v337 (Scott): made first, then a clear break and the misses on their own – line (high / low) and the pace bar
        (B.n ? '<p class="puanum puabig">' + B.made + ' of ' + B.n + ' made <span>(' + pc(B.madePct) + ', ' + esc(d.blName) + ' ' + pc(B.benchPct) + ')</span></p>' +
          (B.n - B.made ? '<div class="puasec"><p class="puagrp">The ' + (B.n - B.made) + ' miss' + (B.n - B.made === 1 ? '' : 'es') + '</p>' +
            (B.counts.line && (B.hl.high + B.hl.low) ? '<p class="puarowl"><span>Line</span><b>' + B.hl.high + ' high · ' + B.hl.low + ' low</b> <small>(misses with the pace right)</small></p>' : '') +
            '<p class="puarowl"><span>Pace</span></p>' + stack(B.counts) +
            (B.counts.nodir ? '<p class="muted puanote">' + B.counts.nodir + ' miss' + (B.counts.nodir === 1 ? '' : 'es') + ' with no direction entered left out.</p>' : '') + '</div>' : '')
          : '<p class="muted">No breaking putts from 3–15 ft with the read entered yet.</p>') +
        '<div class="puasec"><p class="puagrp">Start line check · straight putts from 3 to 8 ft</p>' + (st.n ? '<p class="puanum">' + st.made + ' of ' + st.n + ' made (' + pc(st.madePct) + ', ' + esc(d.blName) + ' ' + pc(st.benchPct) + ')' + (st.lineMiss ? ' · line misses ' + st.left + ' left / ' + st.right + ' right' : '') + '</p>' +
          '<p class="puaverd ' + st.status + '">' + ({ good: 'Start line is good – breaking line misses point to the read.', fair: 'A little under the benchmark – the start line may be part of it.', poor: 'Straight putts miss too – work on start line before blaming the read.', few: 'A few more straight putts with the read entered will make this call (' + CFG.MIN_STRAIGHT + ' needed).' })[st.status] + '</p>' : '<p class="muted">No straight putts from 3–8 ft with the read entered yet.</p>') + '</div></div>'; // v337: closes the start line section
      // speed by slope
      h += '<div class="frostcard bzcard" id="puaspeed"><h3 class="bzh">Speed by slope ' + tip('speed', 'About this chart') + '</h3>' + tipBody('speed', 'Each mark is a putt: a circle went in, a cross missed. It shows where the ball stopped – short of the hole to the left, long to the right. The scale reaches your longest miss. Putts entered with Tap-in are left off. The green zone is a good finish for that range: from 15 ft and in you are trying to hole it, so up to 12 in long from 8 ft and in and 18 in from 9–15 ft; from 16–29 ft, 1 ft short to 2 ft long; from 30 ft and over you are trying to two-putt, so within 3 ft either side. A miss inside the zone counts as left / right, not short or long. The ▲ is the average finish on that slope.') +
        (function () { var G = R.ranges.filter(function (g) { return g.id === S().band; })[0] || R.ranges.filter(function (g) { return g.n; })[0] || R.ranges[0]; S().band = G.id;
          return '<div class="bzseg puaband" id="puaband" role="group" aria-label="Distance">' + R.ranges.map(function (g) { var on = g.id === G.id; return '<button class="' + (on ? 'sel' : '') + '" data-act="puaband" data-v="' + g.id + '" aria-pressed="' + on + '">' + g.name + '<small>n=' + g.n + '</small></button>'; }).join('') + '</div>' + // v331 (Scott): how many putts in each range
            '<p class="puacap"><b>' + esc(G.goal) + '.</b> Green zone: ' + esc(G.zoneTxt) + '.</p>' + slopeSVG(G) +
            (G.n ? slopeKey(G) + // v331; v342 hole high
              // v342 (Scott): one line per count; the misses split short / hole high / long, each with its 3-putts
              (function () { var X = G.split, n3 = function (v, b) { return '<span class="r' + (v ? ' bad' : ' mut') + (b ? ' b' : '') + '">' + v + '</span>'; };
                return '<div class="puasum" role="table" aria-label="Putts from ' + esc(G.name) + '"><span class="b">' + G.n + ' putt' + (G.n === 1 ? '' : 's') + '</span><span class="r mut">putts</span><span class="r mut">3-putts</span>' +
                  '<span>• Holed</span><span class="r b">' + G.holed + '</span><span></span>' +
                  '<span>• Missed</span><span class="r b">' + G.misses + '</span>' + n3(X.t3, 1) +
                  '<span class="sub">– short</span><span class="r">' + X.short + '</span>' + n3(X.t3Short) +
                  '<span class="sub">– left / right</span><span class="r">' + X.high + '</span>' + n3(X.t3High) +
                  '<span class="sub">– long</span><span class="r">' + X.long + '</span>' + n3(X.t3Long) +
                  '<span>• In the zone</span><span class="r b">' + G.inZone + '</span><span class="r mut">(' + pc(G.inPct) + ')</span></div>' +
                  '<p class="muted puanote">3-putts: first putts from this range that took 3 or more to hole out.</p>'; })() : '<p class="muted">No putts from ' + esc(G.name) + ' yet.</p>') +
            (G.noDir ? '<p class="muted puanote">Not on the chart: ' + G.noDir + ' miss' + (G.noDir === 1 ? '' : 'es') + ' with no direction entered.</p>' : '') + // v331
            (G.rows[0].issue === 'short' && G.rows[2].issue === 'long' ? '<p class="puaverd poor">From ' + esc(G.name) + ', downhill runs long and uphill comes up short – the same stroke for every slope.</p>'
              : G.rows[0].issue === 'long' && G.rows[2].issue === 'short' ? '<p class="puaverd poor">From ' + esc(G.name) + ', downhill comes up short and uphill runs long – too much correction for the slope.</p>' : ''); })() + '</div>';
      // v327 (Beta): Tempo – only with Settings › Beta › Putting tempo on and putts measured by the watch
      if (env.tempoOn && env.tempoOn() && R.tempo.n) h += ratioCardHTML(R) + tempoCardHTML(R.tempo); // v352: stroke ratio by slope first
      // why the speed is off
      var K = R.causes;
      if (K.problem) h += '<div class="frostcard bzcard" id="puawhy"><h3 class="bzh">Why the speed is off ' + tip('why', 'How causes are checked') + '</h3>' + tipBody('why', 'Each possible cause leaves its own mark. Over-reading: downhill short and uphill long. Pressure: worse in tournaments, fine on the test. Not scaling: long on shorter putts, short on longer ones. Green speed: the miss changes by course, or is worst on the first holes. Consistency: misses scatter both ways (strike or tempo – rounds can’t tell which). <b>Likely</b> = two or more signs agree; <b>possible</b> = one.') +
        K.list.map(function (c) { return '<div class="puac ' + c.conf + '" data-k="' + c.k + '"><b>' + esc(c.name) + ' <em>' + (c.conf === 'likely' ? 'Likely' : 'Possible') + '</em></b><ul>' + c.ev.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul><p><span>Try:</span> ' + esc(c.fix) + '</p></div>'; }).join('') +
        (K.unclear ? '<p class="puaverd few">' + esc(K.unclear) + '</p>' : '') + K.notes.map(function (n) { return '<p class="muted puanote">' + esc(n) + '</p>'; }).join('') + '</div>';
      // lag
      var L = R.lag;
      h += '<div class="frostcard bzcard" id="pualag"><h3 class="bzh">Lag putts</h3><p class="puacap">First putts from 20 ft or longer.</p>' + (L.n ? '<div class="puatiles"><span><b>' + pc(L.in3Pct) + '</b><small>Inside 3 ft</small></span><span><b class="' + (L.threePct >= 12 ? 'bad' : '') + '">' + pc(L.threePct) + '</b><small>3-putt</small></span>' +
        '<span><b>' + (L.leave == null ? '–' : f1(L.leave) + '′') + '</b><small>Avg leave</small></span><span><b>' + L.short + ' / ' + L.long + '</b><small>Too short / long</small></span></div>' +
        (L.nearLeft + L.nearRight ? '<p class="puarowl" id="pualagline"><span>Line</span> <b>' + L.nearLeft + ' left · ' + L.nearRight + ' right</b> <small>(misses with good speed)</small></p>' : '') : '<p class="muted">No first putts from 20 ft or more yet.</p>') + '</div>';
      var cv = R.coverage;
      if (cv.n) h += '<p class="muted puacov' + (cv.pct < 60 ? ' low' : '') + '" id="puacov">The read (uphill / downhill, break) is entered on ' + cv.read + ' of ' + cv.n + ' putts (' + pc(cv.pct) + ').' + (cv.pct < 60 ? ' Tap the read on a putt’s card – breaking, straight and slope need it.' : '') + '</p>';
      return h + '</div>';
    }
    function act(a, v) {
      var s = S();
      if (a === 'puaopen') { s.from = view.screen === 'mygame' ? 'mygame' : 'home'; if (env.who) s.who = env.who(); view.screen = 'putting'; env.render(); window.scrollTo(0, 0); return true; }
      if (a === 'puarange') { s.n = +v || 0; env.render(); return true; }
      if (a === 'puatour') { s.tour = v === '1'; env.render(); return true; }
      if (a === 'puawho') { s.who = v; env.render(); return true; }
      if (a === 'puaband') { s.band = v; env.render(); return true; }
      if (a === 'puarband') { s.rband = v; env.render(); return true; } // v352
      if (a === 'puatall') { s.tall = v === '1'; env.render(); return true; }
      if (a === 'puatf') { s.tf = v; env.render(); return true; }
      if (a === 'puatip') { s.tip[v] = !s.tip[v]; env.render(); return true; }
      return false;
    }
    return { html: html, act: act, data: data };
  }

  var api = { CFG: CFG, CAUSE: CAUSE, RANGES: RANGES, tempoStats: tempoStats, ratioGrade: ratioGrade, SLOPES: SLOPES, collect: collect, analyse: analyse, pace: pace, chartMax: chartMax, zoneFor: zoneFor, highLow: highLow, ui: ui };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PUTT = api;
})(this);

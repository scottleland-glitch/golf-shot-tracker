/* drills.js – v280 (Scott): the drill library and the engine that picks one for each "Practice next" item.
 *
 * 32 drills in 7 groups: Putting 5 · Lag putting 6 · Speed control 3 · Short chips 5 · Long chips 5 · Flop shots 3 · Bunker 5.
 * Every drill has 3 levels (Easy / Medium / Hard) – the setup gets harder, and each level has a goal score. Higher scores are always
 * better, so every drill is also a small test.
 *
 * ASSIGN, WITH A SWAP. The plan picks the area (strokes gained), the drill's group comes from the plan item's focus (lag finishing
 * long → Speed control; long chips losing more than short ones → Long chips; "high, soft shots" → Flop), and the drill inside the
 * group is the one that fixes the miss the rounds show (a drill tagged "long" for lag putts running past), then the one not done for
 * the longest (a fitting drill done today steps aside for a day or two, for variety). Swap moves to the next drill in the same group – never out of the weakness. Free practice: any drill from the library.
 *
 * LEVELS. Each drill starts on Easy. Hit the goal two sessions running at a level → up one. Two sessions running under 60 % of the
 * goal → down one. The level is kept on each log entry (lv), so the history stays right when a player changes it by hand.
 * Log entry fields used: { spoke, date, drill (id), lv (1–3), score }.
 *
 * Pure (tested in node: tests/drills.test.js); app.js draws the plan rows, the drill sheet and the library.
 */
(function (root) {
  'use strict';
  var DAY = 864e5;
  var LV = ['Easy', 'Medium', 'Hard'];
  // group → plan area (spoke) and the practice-log focus it is logged under (MYGAME.FOCUS)
  var CATS = [
    { k: 'putt', name: 'Putting', spoke: 'short', focus: 'Short putts', need: 'green' },
    { k: 'lag', name: 'Lag putting', spoke: 'lag', focus: 'Lag putting', need: 'green' },
    { k: 'speed', name: 'Speed control', spoke: 'lag', focus: 'Putting speed control', need: 'green' },
    { k: 'chipShort', name: 'Short chips', spoke: 'chip', focus: 'Green-side chipping', need: 'chip' },
    { k: 'chipLong', name: 'Long chips', spoke: 'chip', focus: 'Pitching', need: 'chip' },
    { k: 'flop', name: 'Flop shots', spoke: 'chip', focus: 'Green-side chipping', need: 'chip' },
    { k: 'bunker', name: 'Bunker', spoke: 'bunker', focus: 'Bunker shots', need: 'bunker' }
  ];
  var NEED = { green: 'Putting green', chip: 'Chipping green', bunker: 'Practice bunker' };
  // fixes: the miss sides a drill trains (the plan's finding family, e.g. lag:long → 'long'); 'x' = all-round
  // lv: [setup for this level, goal]; of: the most you can score
  var LIB = [
    // ---- Putting (short putts, under 10 ft) ----
    { id: 'gate', cat: 'putt', name: 'Gate drill', min: 15, of: 10, unit: 'through the gate', fixes: ['left', 'right'], focus: 'Start line / gate drill',
      setup: 'Push two tees in the green just wider than a ball, about 12 in in front of the ball, on your start line.',
      how: 'Roll 10 putts through the gate. Touching a tee is a miss.',
      lv: [['3 ft, the gate a ball-width and an inch wide', 8], ['5 ft, the gate half an inch wider than the ball', 8], ['6 ft, the gate just wider than the ball – the putt must also go in', 7]] },
    { id: 'clock', cat: 'putt', name: 'Around the clock', min: 15, of: 8, unit: 'made', fixes: ['high', 'low'],
      setup: 'Find a hole on a gentle slope. Put 8 tees round it like a clock face, all the same distance away.',
      how: 'Putt one ball from each tee. Read each putt fresh – every one breaks differently.',
      lv: [['3 ft', 7], ['4 ft', 6], ['5 ft', 6]] },
    { id: 'nine', cat: 'putt', name: 'Short-range 9', min: 15, of: 9, unit: 'made', fixes: ['x'],
      setup: 'Three tees in a line from the hole. Use a straight, flat putt.',
      how: 'Three putts from each tee, nearest first. Full routine on every putt.',
      lv: [['3, 4 and 5 ft', 7], ['4, 6 and 8 ft', 6], ['5, 7 and 9 ft', 5]] },
    { id: 'apex', cat: 'putt', name: 'High-side apex', min: 15, of: 10, unit: 'made', fixes: ['high', 'low'],
      setup: 'Pick a breaking putt. Read it, then put a tee at the high point of the break (the apex).',
      how: 'Roll 10 putts that pass just above the tee. A putt that goes in under the tee still counts as made – note it.',
      lv: [['4 ft with one cup of break', 6], ['6 ft with one to two cups', 5], ['8 ft with two cups or more', 4]] },
    { id: 'row', cat: 'putt', name: 'Make them in a row', min: 15, of: 25, unit: 'in a row (best run)', fixes: ['x'],
      setup: 'One straight putt. Mark the spot with a tee.',
      how: 'Hole as many as you can in a row. A miss starts the count again. Score is your best run (stop at 25).',
      lv: [['3 ft', 15], ['4 ft', 12], ['5 ft', 10]] },
    // ---- Lag putting ----
    { id: 'circle3', cat: 'lag', name: '3-foot circle', min: 20, of: 10, unit: 'inside 3 ft', fixes: ['short', 'long', 'x'],
      setup: 'Lay a circle of tees 3 ft round a hole (or use a putter length as the radius).',
      how: 'Putt 10 balls, changing the distance each time. Count the ones that finish inside the circle.',
      lv: [['25–35 ft', 7], ['30–50 ft', 7], ['40–60 ft, uphill and downhill', 6]] },
    { id: 'pastzone', cat: 'lag', name: 'Long, not far', min: 20, of: 10, unit: 'in the zone', fixes: ['short'],
      setup: 'One tee 18 in long of the hole, a second 3 ft long. The space between them is the zone.',
      how: 'Every putt must finish long of the hole but short of the far tee. Holed counts.',
      lv: [['20–30 ft', 5], ['30–40 ft', 6], ['40–50 ft', 7]] },
    { id: 'fringe', cat: 'lag', name: 'Fringe stop', min: 15, of: 20, unit: 'points', fixes: ['long'],
      setup: 'Putt toward the edge of the green, with no hole.',
      how: '10 putts. 2 points for stopping within 2 ft of the fringe without touching it, 1 point within 4 ft, 0 for touching the fringe.',
      lv: [['25 ft away', 10], ['35 ft away', 12], ['45 ft away, downhill', 14]] },
    { id: 'lagladder', cat: 'lag', name: 'Lag ladder 20-50', min: 20, of: 8, unit: 'close', fixes: ['short', 'long', 'x'],
      setup: 'Tees at 20, 30, 40 and 50 ft from one hole.',
      how: 'Two balls from each tee, near to far, a full read every time. Count the ones that finish inside the circle.',
      lv: [['A 4 ft circle', 6], ['A 3 ft circle', 6], ['A 3 ft circle, far to near', 7]] },
    { id: 'nothree', cat: 'lag', name: 'No three-putts', min: 20, of: 9, unit: 'two-putts or better', fixes: ['short', 'long', 'x'],
      setup: 'Nine balls round a green, each to a different hole if you can.',
      how: 'Putt each ball out, with a full routine on both putts. Count the holes finished in two or fewer.',
      lv: [['30–40 ft', 8], ['40–50 ft', 8], ['50–60 ft, mixed slopes', 9]] },
    { id: 'bigbreak', cat: 'lag', name: 'Big-breaker lag', min: 15, of: 10, unit: 'inside 3 ft', fixes: ['x'],
      setup: 'A long putt that breaks at least 3 ft. Read it, then mark where it should enter the hole.',
      how: 'Ten putts. Pick a start line well above the hole and let the slope bring it in. Count the ones inside 3 ft.',
      lv: [['25 ft', 5], ['35 ft', 6], ['45 ft, downhill', 6]] },
    // ---- Speed control ----
    { id: 'ladder', cat: 'speed', name: 'Speed ladder', min: 15, of: 12, unit: 'balls in the ladder', fixes: ['short', 'long', 'x'],
      setup: 'A tee at 6 ft and another at 30 ft, in a straight line on flat ground.',
      how: 'First ball just past the 6 ft tee. Each ball must finish past the last one but short of 30 ft. It ends when a ball comes up short or passes 30 ft.',
      lv: [['Flat', 6], ['Slightly uphill or downhill', 7], ['Downhill, and each ball within 3 ft of the last', 8]] },
    { id: 'updown', cat: 'speed', name: 'Uphill and downhill pairs', min: 20, of: 8, unit: 'pairs', fixes: ['short', 'long'],
      setup: 'Find a slope. Put one tee above a hole and one below it, the same distance away.',
      how: 'Putt one ball uphill, then one downhill. A pair scores when both finish inside 3 ft. 8 pairs.',
      lv: [['20 ft', 3], ['25 ft', 4], ['35 ft', 5]] },
    { id: 'blind', cat: 'speed', name: 'Eyes-closed feel', min: 10, of: 10, unit: 'right calls', fixes: ['short', 'long', 'x'],
      setup: 'Any long putt. Set up, look at the hole, then close your eyes.',
      how: 'Putt with your eyes closed and say "short", "long" or "good" (inside 3 ft) before you look. Score the right calls.',
      lv: [['20 ft', 6], ['30 ft', 7], ['40 ft, change the distance every ball', 8]] },
    // ---- Short chips (about 15 yd and in) ----
    { id: 'towel', cat: 'chipShort', name: 'Landing towel', min: 15, of: 10, unit: 'on the towel', fixes: ['short', 'long', 'x'],
      setup: 'A hole 10 yd away. A towel on the green about a third of the way there.',
      how: 'Land 10 chips on the towel with the same club. Watch how far each one rolls out.',
      lv: [['A bath towel', 5], ['A hand towel', 6], ['A hand towel folded in half', 7]] },
    { id: 'chip3', cat: 'chipShort', name: '10-20-30', min: 20, of: 9, unit: 'inside 3 ft', fixes: ['short', 'long'],
      setup: 'Three targets on the green 10, 20 and 30 ft from the edge.',
      how: 'Chip three balls to each target, near to far. Count the ones that stop inside 3 ft.',
      lv: [['From the fringe', 5], ['From 2 yd off the green', 6], ['From 2 yd off, in light rough', 7]] },
    { id: 'onehand', cat: 'chipShort', name: 'One-hand chips', min: 10, of: 10, unit: 'inside 6 ft', fixes: ['x'],
      setup: 'From just off the green to a hole 20–30 ft away.',
      how: 'Chip with one hand only – it shows up any flip with the wrists. Count the ones that stop inside 6 ft.',
      lv: [['Lead hand, from the fringe', 5], ['Lead hand, 3 yd off the green', 6], ['Trail hand, 3 yd off the green', 5]] },
    { id: 'badlies', cat: 'chipShort', name: 'Bad lies 9', min: 20, of: 9, unit: 'close', fixes: ['x'],
      setup: 'Nine balls about 10 yd from a hole: three on a tight lie, three into the grain, three sitting down in rough.',
      how: 'Play each one as it lies. Count the ones that finish close.',
      lv: [['Inside 6 ft counts', 6], ['Inside 4 ft counts', 6], ['Inside 3 ft counts', 5]] },
    { id: 'updown9', cat: 'chipShort', name: 'Up-and-down 9', min: 25, of: 9, unit: 'saved', fixes: ['x'],
      setup: 'Nine balls in different spots round one green, each to a different hole if you can.',
      how: 'Chip, then putt out every ball. Count the up-and-downs.',
      lv: [['Good lies', 4], ['Mixed lies', 5], ['Mixed lies, short-sided twice', 6]] },
    // ---- Long chips (about 15–30 yd) ----
    { id: 'clubs3', cat: 'chipLong', name: 'Three clubs', min: 20, of: 9, unit: 'inside 6 ft', fixes: ['x'],
      setup: 'From 25 yd, one hole. Three clubs: sand wedge, pitching wedge, 8-iron.',
      how: 'Three balls with each club. Count the ones inside the circle, and note which club finishes closest most often.',
      lv: [['Inside 6 ft counts', 4], ['Inside 6 ft, uphill green', 5], ['Inside 4 ft counts', 5]] },
    { id: 'carry', cat: 'chipLong', name: 'Carry ladder', min: 20, of: 9, unit: 'landed', fixes: ['short', 'long'],
      setup: 'Towels at 10, 15 and 20 yd carry, one club.',
      how: 'Three balls to each towel, near to far. A ball scores if it lands on the towel or within a club length of it.',
      lv: [['A club length counts', 4], ['Half a club length', 5], ['On the towel only', 5]] },
    { id: 'circle6', cat: 'chipLong', name: 'Long-chip circle', min: 15, of: 10, unit: 'inside the circle', fixes: ['short', 'long', 'x'],
      setup: 'A circle round the hole and 10 balls 20–30 yd away.',
      how: 'Chip all 10, moving between 20 and 30 yd. Count the ones inside the circle.',
      lv: [['6 ft circle', 6], ['5 ft circle', 6], ['4 ft circle', 6]] },
    { id: 'pastpin', cat: 'chipLong', name: 'Long of the pin', min: 15, of: 10, unit: 'long and close', fixes: ['short'],
      setup: '20–30 yd from a hole.',
      how: 'Every chip must finish long of the hole and inside the distance below. Short of the hole is a miss, however close.',
      lv: [['Inside 8 ft long', 5], ['Inside 6 ft long', 6], ['Inside 4 ft long', 6]] },
    { id: 'random', cat: 'chipLong', name: 'Random yardage', min: 20, of: 10, unit: 'inside 6 ft', fixes: ['x'],
      setup: '10 balls scattered 15–30 yd from one hole, each in a new spot.',
      how: 'One ball from each spot, full routine – no second tries. Count the ones that stop inside 6 ft.',
      lv: [['Good lies', 5], ['Mixed lies', 6], ['Mixed lies, uphill and downhill', 7]] },
    // ---- Flop shots ----
    { id: 'overbag', cat: 'flop', name: 'Over the bag', min: 15, of: 10, unit: 'over and close', fixes: ['x'],
      setup: 'Stand your bag 2 yd in front of the ball, with a hole 10–15 yd past it.',
      how: 'Open the face first, then take your grip. Ten high shots over the bag. A ball scores if it clears the bag and stops close.',
      lv: [['Inside 8 ft counts', 5], ['Inside 6 ft counts', 6], ['Inside 6 ft, from a tight lie', 6]] },
    { id: 'shortside', cat: 'flop', name: 'Short-sided', min: 15, of: 10, unit: 'inside 6 ft', fixes: ['long'],
      setup: 'A ball 5 yd off the green with the hole only 15 ft onto it.',
      how: 'Land it soft just on the green so it stops by the hole. Running it long is the usual miss.',
      lv: [['From the fringe cut', 4], ['From light rough', 5], ['From thick rough, downhill to the hole', 5]] },
    { id: 'fluffy', cat: 'flop', name: 'Fluffy lie flop', min: 15, of: 10, unit: 'close', fixes: ['short', 'x'],
      setup: 'A ball sitting up in rough, with a bunker or your bag between it and the hole.',
      how: 'Keep the clubhead moving through – slowing down leaves it short. Count the ones that finish close.',
      lv: [['Inside 8 ft counts', 5], ['Inside 6 ft counts', 5], ['Inside 5 ft counts', 5]] },
    // ---- Bunker ----
    { id: 'line', cat: 'bunker', name: 'Line in the sand', min: 15, of: 10, unit: 'on the line', fixes: ['in the sand', 'x'],
      setup: 'Draw a line in the sand. No ball to start with.',
      how: 'Ten swings that enter the sand right on the line or just behind it (up to 2 in). Then add a ball on the line\'s far side.',
      lv: [['No ball – just the line', 7], ['A ball 2 in ahead of the line', 8], ['A ball, and it must land on the green', 9]] },
    { id: 'bktowel', cat: 'bunker', name: 'Land on the towel', min: 15, of: 10, unit: 'close', fixes: ['over', 'in the sand'],
      setup: 'A towel on the green 3 yd from the bunker\'s edge.',
      how: 'Splash the sand – don\'t pick the ball. Land on the towel and let it run. Count the ones that finish on the green and close.',
      lv: [['Inside 10 ft counts', 6], ['Inside 8 ft counts', 7], ['Inside 6 ft counts', 7]] },
    { id: 'bkladder', cat: 'bunker', name: 'Bunker ladder', min: 20, of: 9, unit: 'inside 6 ft', fixes: ['over', 'short'],
      setup: 'Three targets 10, 20 and 30 ft onto the green, all from the same spot in the bunker.',
      how: 'Three balls to each target. Change the length of the swing, not how hard you hit it.',
      lv: [['Good lie', 4], ['Good lie, high lip', 5], ['Mixed lies', 6]] },
    { id: 'bklong', cat: 'bunker', name: 'Long bunker', min: 15, of: 10, unit: 'close', fixes: ['short', 'x'],
      setup: 'A bunker shot of 20–30 yd to a hole.',
      how: 'A squarer face, a little less sand and a full finish. Count the ones that finish close.',
      lv: [['Inside 15 ft counts', 5], ['Inside 12 ft counts', 5], ['Inside 10 ft counts', 6]] },
    { id: 'egg', cat: 'bunker', name: 'Hard lies', min: 15, of: 10, unit: 'on the green', fixes: ['in the sand', 'x'],
      setup: 'Step on some balls to plug them, and drop others on the upslope and downslope.',
      how: 'Play each one as it lies. Square or slightly shut face for the plugged ones. Count the ones that finish on the green.',
      lv: [['Upslopes and half-plugged', 6], ['Mixed, some fully plugged', 7], ['Mixed, and inside 15 ft', 6]] }
  ];
  var BY = {}; LIB.forEach(function (d) { BY[d.id] = d; });
  var CAT = {}; CATS.forEach(function (c) { CAT[c.k] = c; });
  var CFG = { upRuns: 2, downRuns: 2, downShare: 0.6, fixW: 2, freshDays: 14, freshW: 2.5 }; // a drill that fits, done today, steps aside for one not done lately; after 3 days it's back first

  function drill(id) { return BY[id] || null; }
  function cat(k) { return CAT[k] || null; }
  function inCat(k) { return LIB.filter(function (d) { return d.cat === k; }); }
  function goal(d, lv) { return d.lv[Math.max(1, Math.min(3, lv || 1)) - 1][1]; }
  function setupOf(d, lv) { return d.lv[Math.max(1, Math.min(3, lv || 1)) - 1][0]; }
  function focusOf(d) { return d.focus || (CAT[d.cat] || {}).focus || ''; }

  // the plan item's drill group(s), most fitting first. it: { k (spoke), focus, fam ('lag:long'…), sub ('chipLong'…) }
  function catsFor(it) {
    if (!it) return []; var f = String(it.focus || '').toLowerCase(), side = String(it.fam || '').split(':')[1] || '';
    switch (it.k) {
      case 'short': return ['putt'];
      case 'lag': return /downhill|uphill|slopes/.test(f) || side === 'long' || /^(scale|slope|pressure|greens|strike)$/.test(side) ? ['speed', 'lag'] : ['lag', 'speed']; // running past, slopes, or a v325 speed cause → speed control
      case 'chip': { var c = /high, soft|flop/.test(f) ? 'flop' : it.sub === 'chipLong' || it.sub === 'flop' ? it.sub : 'chipShort';
        return [c].concat(['chipShort', 'chipLong', 'flop'].filter(function (x) { return x !== c; })); }
      case 'bunker': return ['bunker'];
      default: return []; // full swing: no drills yet
    }
  }

  // a drill's log entries, oldest first: [{ t, lv, score, hit }]
  function runs(logs, id) {
    var d = BY[id]; if (!d) return [];
    return (logs || []).filter(function (e) { return e && e.drill === id && e.score != null && !isNaN(Date.parse(e.date)); })
      .map(function (e, i) { var lv = Math.max(1, Math.min(3, +e.lv || 1)); return { t: Date.parse(e.date), i: i, lv: lv, score: +e.score, hit: +e.score >= goal(d, lv) }; })
      .sort(function (a, b) { return (a.t - b.t) || (a.i - b.i); });
  }
  // the level to play next: start Easy; the goal twice running at a level → up; under 60 % of it twice running → down
  function levelOf(logs, id) {
    var d = BY[id]; if (!d) return 1; var R = runs(logs, id); if (!R.length) return 1;
    var lv = R[0].lv, upN = 0, dnN = 0;
    R.forEach(function (r) {
      if (r.lv !== lv) { lv = r.lv; upN = 0; dnN = 0; } // a level changed by hand starts its own count
      if (r.hit) { upN++; dnN = 0; } else if (r.score < goal(d, lv) * CFG.downShare) { dnN++; upN = 0; } else { upN = 0; dnN = 0; }
      if (upN >= CFG.upRuns && lv < 3) { lv++; upN = 0; dnN = 0; } else if (dnN >= CFG.downRuns && lv > 1) { lv--; upN = 0; dnN = 0; }
    });
    return lv;
  }
  // what logging this score would do to the level: { before, after, hit }
  function afterScore(logs, id, lv, score, date) {
    var before = levelOf(logs, id), e = { drill: id, lv: lv, score: score, date: date || new Date().toISOString() };
    var after = levelOf((logs || []).concat([e]), id), d = BY[id];
    return { before: before, after: after, hit: !!d && score >= goal(d, lv), up: after > lv, down: after < lv };
  }
  function lastDone(logs, id) { var t = null; (logs || []).forEach(function (e) { if (e && e.drill === id) { var x = Date.parse(e.date); if (!isNaN(x) && (t == null || x > t)) t = x; } }); return t; }

  // the drills of a group in the order they're offered: fixes this miss first, then the one not done for the longest
  function ranked(k, it, logs, now) {
    var side = String((it && it.fam) || '').split(':')[1] || '', t0 = now || Date.now();
    return inCat(k).map(function (d, i) { var ld = lastDone(logs, d.id), days = ld == null ? CFG.freshDays : Math.max(0, Math.min(CFG.freshDays, (t0 - ld) / DAY));
      var fit = side && side !== 'x' && d.fixes.indexOf(side) >= 0 ? CFG.fixW : 0;
      return { d: d, i: i, s: fit + CFG.freshW * days / CFG.freshDays, fit: !!fit }; })
      .sort(function (a, b) { return (b.s - a.s) || (a.i - b.i); });
  }
  // the drill for a plan item; swap = how many times it was swapped (0 = the assigned one). null for areas with no drills.
  function pick(it, logs, swap, now) {
    var cs = catsFor(it); if (!cs.length) return null;
    var R = ranked(cs[0], it, logs, now), n = R.length, j = ((swap || 0) % n + n) % n, x = R[j], d = x.d, lv = levelOf(logs, d.id);
    var hist = runs(logs, d.id).slice(-5);
    return { drill: d, cat: CAT[d.cat], level: lv, levelName: LV[lv - 1], goal: goal(d, lv), setup: setupOf(d, lv), fit: x.fit, swapped: j > 0, choices: n, hist: hist };
  }
  // the library, by group: [{ cat, drills: [{ d, level }] }]
  function library(logs) {
    return CATS.map(function (c) { return { cat: c, drills: inCat(c.k).map(function (d) { return { d: d, level: levelOf(logs, d.id), last: lastDone(logs, d.id) }; }) }; });
  }
  function goalText(d, lv) { return goal(d, lv) + ' of ' + d.of + ' ' + d.unit; }

  var api = { LIB: LIB, CATS: CATS, LV: LV, NEED: NEED, CFG: CFG, drill: drill, cat: cat, inCat: inCat, goal: goal, goalText: goalText, setupOf: setupOf, focusOf: focusOf,
    catsFor: catsFor, runs: runs, levelOf: levelOf, afterScore: afterScore, lastDone: lastDone, ranked: ranked, pick: pick, library: library };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DRILLS = api;
})(this);

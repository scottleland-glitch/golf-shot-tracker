/*
 * Strokes-gained engine for the golf tracker.
 *
 * PGA TOUR BASELINE (sourced)
 * ---------------------------
 * Off the green (yards, by lie): Broadie, M. (2011/2012) "Assessing Golfer
 *   Performance on the PGA TOUR", Appendix A, Table 9 (8M+ ShotLink shots,
 *   2003-2010). https://www.columbia.edu/~mnb2/broadie/Assets/strokes_gained_pga_broadie_20110408.pdf
 *   (Published in Interfaces 42(2), 2012.) Values below are copied verbatim.
 *   Note: Broadie's book "Every Shot Counts" (2014, Table 5.2, 2004-2012 data)
 *   has slightly different values beyond 400 yd; we use the verifiable paper.
 * Putting (feet): Broadie, "Every Shot Counts" (2014) Table 3.10, as reproduced at
 *   https://golfingfocus.com/what-percentage-of-putts-do-pros-make-tv-does-not-tell-the-story/
 *   cross-checked with the 2011 paper text (8 ft ~ 1.5, 16 ft ~ 1.8, 33 ft = 2.0).
 * Linear interpolation between rows.
 *
 * APPROXIMATIONS (ours, not in the published table):
 *   - Tee shots under 100 yd: no published tee values, Fairway column used.
 *   - Under 10 yd off the green: held at the 10-yd value.
 *   - Beyond 600 yd / 90 ft: extended with a gentle linear slope.
 *   - "Deep rough": not a Broadie lie; estimated as Rough + 0.15.
 *   - "Hazard" (played from inside a hazard): Recovery column.
 *
 * OTHER BASELINES (LPGA, D1 men/women, scratch men/women) are ESTIMATED -
 * see BASELINES below for sources and the derivation method.
 */
(function (root) {
  'use strict';

  var YARDS = [10, 20, 30, 40, 50, 60, 70, 80, 90,
    100, 120, 140, 160, 180, 200, 220, 240, 260, 280, 300,
    320, 340, 360, 380, 400, 420, 440, 460, 480, 500,
    520, 540, 560, 580, 600];

  // Columns aligned with YARDS. Tee column < 100 yd copies Fairway (see note).
  var OFF_GREEN = {
    fairway: [2.18, 2.40, 2.52, 2.60, 2.66, 2.70, 2.72, 2.75, 2.77,
      2.80, 2.85, 2.91, 2.98, 3.08, 3.19, 3.32, 3.45, 3.58, 3.69, 3.78,
      3.84, 3.88, 3.95, 4.03, 4.11, 4.19, 4.27, 4.34, 4.42, 4.50,
      4.58, 4.66, 4.74, 4.82, 4.89],
    tee: [2.18, 2.40, 2.52, 2.60, 2.66, 2.70, 2.72, 2.75, 2.77,
      2.92, 2.99, 2.97, 2.99, 3.05, 3.12, 3.17, 3.25, 3.45, 3.65, 3.71,
      3.79, 3.86, 3.92, 3.96, 3.99, 4.02, 4.08, 4.17, 4.28, 4.41,
      4.54, 4.65, 4.74, 4.79, 4.82],
    rough: [2.34, 2.59, 2.70, 2.78, 2.87, 2.91, 2.93, 2.96, 2.99,
      3.02, 3.08, 3.15, 3.23, 3.31, 3.42, 3.53, 3.64, 3.74, 3.83, 3.90,
      3.95, 4.02, 4.11, 4.21, 4.30, 4.40, 4.49, 4.58, 4.68, 4.77,
      4.87, 4.96, 5.06, 5.15, 5.25],
    sand: [2.43, 2.53, 2.66, 2.82, 2.92, 3.15, 3.21, 3.24, 3.24,
      3.23, 3.21, 3.22, 3.28, 3.40, 3.55, 3.70, 3.84, 3.93, 4.00, 4.04,
      4.12, 4.26, 4.41, 4.55, 4.69, 4.83, 4.97, 5.11, 5.25, 5.40,
      5.54, 5.68, 5.82, 5.96, 6.10],
    recovery: [3.45, 3.51, 3.57, 3.71, 3.79, 3.83, 3.84, 3.84, 3.82,
      3.80, 3.78, 3.80, 3.81, 3.82, 3.87, 3.92, 3.97, 4.03, 4.10, 4.20,
      4.31, 4.44, 4.56, 4.66, 4.75, 4.84, 4.94, 5.03, 5.13, 5.22,
      5.32, 5.41, 5.51, 5.60, 5.70]
  };

  // Putting (feet) - Broadie PGA Tour average putts to hole out.
  var FEET = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 30, 40, 50, 60, 90];
  var PUTTS = [1.00, 1.00, 1.01, 1.04, 1.13, 1.23, 1.34, 1.42, 1.50, 1.56,
    1.61, 1.78, 1.87, 1.98, 2.06, 2.14, 2.21, 2.40];

  var DEEP_ROUGH_ADD = 0.15;

  function interp(xs, ys, x, tailSlope) {
    if (x <= xs[0]) return ys[0];
    var n = xs.length;
    if (x >= xs[n - 1]) return ys[n - 1] + (x - xs[n - 1]) * tailSlope;
    for (var i = 1; i < n; i++) {
      if (x <= xs[i]) {
        var t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
        return ys[i - 1] + t * (ys[i] - ys[i - 1]);
      }
    }
    return ys[n - 1];
  }

  /**
   * Expected strokes to hole out.
   * lie: tee | fairway | rough | deep | sand | recovery | hazard | green | holed
   * dist: yards (off green) or feet (green).
   */
  function expectedPGA(lie, dist) {
    if (lie === 'holed') return 0;
    dist = Math.max(0, Number(dist) || 0);
    if (lie === 'green') return interp(FEET, PUTTS, dist, 0.005);
    var col;
    var add = 0;
    switch (lie) {
      case 'tee': col = OFF_GREEN.tee; break;
      case 'fairway': col = OFF_GREEN.fairway; break;
      case 'rough': col = OFF_GREEN.rough; break;
      case 'deep': col = OFF_GREEN.rough; add = DEEP_ROUGH_ADD; break;
      case 'sand': col = OFF_GREEN.sand; break;
      case 'recovery':
      case 'hazard': col = OFF_GREEN.recovery; break;
      default: col = OFF_GREEN.fairway;
    }
    return interp(YARDS, col, dist, 0.0015) + add;
  }

  var PENALTY_STROKES = { none: 0, water: 1, lateral: 1, drop: 1, ob: 1 };

  /*
   * Row model v3 (what the phone screen shows) - ONE ROW = ONE STROKE.
   *   dist - distance to the pin this stroke was hit FROM (yards; feet on the green)
   *   loc  - where the ball was when hit: tee (row 1) | fairway | rough | deep |
   *          bunker | trees | green | hazard | ob | holed | holedx
   *   dir  - where the PREVIOUS stroke ended relative to its target (8-way):
   *          short | long | left | right | shortleft | shortright | longleft | longright | ''
   *          (old saves used L/R/S/O = left/right/short/over -> normDir maps them).
   *          For an approach that missed the green: position relative to the green.
   *          For an approach that hit the green: position relative to the hole.
   *   pen  - true = a penalty stroke was added to get here (+1), e.g. a drop
   * 'ob'     = previous stroke went OB: +1, and this stroke is the re-hit from
   *            the same spot (distance and lie copied from the row above).
   * 'holed'  = "In the hole - putt": this stroke (a putt, distance in feet) went in.
   * 'holedx' = "In the hole - off green": this stroke (distance in yards) went in.
   *            Its lie is unknown, so the Fairway baseline is used (approximation).
   *            (Older entries only - since v90 the "Hole out" box below is used instead.)
   * holeOut  - v90: true = THIS stroke went in, hit from the row's own Loc (any row but row 1).
   *            The Loc is kept (e.g. Deep rough 25 yd), so strokes gained values the
   *            hole-out from its real lie. Missing/false on older saves = no change.
   * Hazard + P = dropped (rough baseline); Hazard, no P = played from inside it.
   * Score = number of rows + penalty strokes. Complete = every row has a
   * distance and a location and the LAST row is In the hole (with a distance).
   */
  var DIR8 = ['long', 'longright', 'right', 'shortright', 'short', 'shortleft', 'left', 'longleft'];
  var DIR_NAME = { short: 'Short', long: 'Long', left: 'Left', right: 'Right', shortleft: 'Short left',
    shortright: 'Short right', longleft: 'Long left', longright: 'Long right' };
  // Angle in degrees, maths convention (0 = right, 90 = long/away from golfer, 270 = short/toward golfer)
  var DIR_ANGLE = { right: 0, longright: 45, long: 90, longleft: 135, left: 180, shortleft: 225, short: 270, shortright: 315 };
  var OLD_DIR = { L: 'left', R: 'right', S: 'short', O: 'long' };
  function normDir(d) { d = d || ''; return OLD_DIR[d] || (DIR_NAME[d] ? d : ''); }
  function dirSide(d) { return /left$/.test(d) ? 'L' : /right$/.test(d) ? 'R' : ''; }
  function dirDepth(d) { return /^short/.test(d) ? 'S' : /^long/.test(d) ? 'O' : ''; }
  // Pin location on the green: 3x3 grid, front = toward the golfer (bottom of the pictures)
  var PIN_GRID = [['backleft', 'backcenter', 'backright'], ['midleft', 'center', 'midright'], ['frontleft', 'frontcenter', 'frontright']];
  var PIN_NAME = { backleft: 'Back left', backcenter: 'Back center', backright: 'Back right', midleft: 'Middle left', center: 'Center',
    midright: 'Middle right', frontleft: 'Front left', frontcenter: 'Front center', frontright: 'Front right' };
  function normPin(p) { return PIN_NAME[p] ? p : ''; }
  var LOC_LIE = { tee: 'tee', fairway: 'fairway', rough: 'rough', deep: 'deep', bunker: 'sand',
    trees: 'recovery', green: 'green', hazard: 'hazard', holed: 'green', holedx: 'fairway' };
  function blank(v) { return v === '' || v == null || isNaN(parseFloat(v)); }
  // k = row index: the "Hole out" box counts on every row but the first (row 1 uses "In the hole (ace!)")
  function isHoled(r, k) { return !!r && (r.loc === 'holed' || r.loc === 'holedx' || (k !== 0 && !!r.holeOut && !!r.loc)); }
  // How the stroke from this row went in: 'holed' = a putt (from the green), 'holedx' = from off the green, '' = not holed
  function holedKind(rows, k) {
    var r = rows[k]; if (!r) return '';
    if (r.loc === 'holed' || r.loc === 'holedx') return r.loc;
    if (!isHoled(r, k)) return '';
    return lieOf(rows, k) === 'green' ? 'holed' : 'holedx';
  }
  function lieOf(rows, k) {
    var r = rows[k];
    if (k === 0) return r.loc === 'holed' ? 'green' : 'tee';
    if (r.loc === 'ob' || isRetee(r)) return lieOf(rows, k - 1); // v157: a hazard re-tee replays from the same spot, like OB
    if (!r.loc) return null;
    if (r.loc === 'hazard') return r.pen ? 'rough' : 'hazard';
    return LOC_LIE[r.loc];
  }
  function distOf(rows, k) {
    var r = rows[k];
    if (k > 0 && (r.loc === 'ob' || isRetee(r))) return distOf(rows, k - 1);
    return blank(r.dist) ? null : parseFloat(r.dist);
  }
  function rowUnit(rows, k) { return lieOf(rows, k) === 'green' ? 'ft' : 'yd'; }
  function isPenalty(r, k) { return k > 0 && !!(r.pen || r.loc === 'ob' || isRetee(r)); }
  // v157 (Scott, redesign 3): into a hazard, then either a drop (pen, played from the drop) or a RE-TEE (retee: stroke and
  // distance – the next shot is from the same spot, like OB, but it is still recorded as a hazard)
  function isRetee(r) { return !!r && r.loc === 'hazard' && !!r.retee; }
  function rowStrokes(rows) {
    return (rows || []).reduce(function (n, r, k) { return n + 1 + (isPenalty(r, k) ? 1 : 0); }, 0);
  }
  /** Returns {shots, bad, problem, complete}. problem: 'dist' | 'loc' | 'after' | 'last' | 'empty' | '' */
  function rowsToShots(rows) {
    var shots = [], bad = null, problem = '', complete = false;
    if (!rows || !rows.length) return { shots: shots, bad: 0, problem: 'empty', complete: false };
    for (var k = 0; k < rows.length; k++) {
      var r = rows[k];
      if (k > 0 && !r.loc) { bad = k; problem = 'loc'; break; }
      var d = distOf(rows, k);
      if (d == null || d <= 0) { bad = k; problem = 'dist'; break; }
      if (isHoled(r, k) || (k === 0 && r.loc === 'holedx')) {
        shots.push({ lie: 'holed', dist: 0, side: '', dir: '', pen: 'none' });
        if (k < rows.length - 1) { bad = k + 1; problem = 'after'; } else complete = true;
        break;
      }
      var nx = rows[k + 1];
      if (!nx) { problem = 'last'; break; }
      if (!nx.loc) { bad = k + 1; problem = 'loc'; break; }
      var dn = distOf(rows, k + 1);
      if (dn == null || dn <= 0) { bad = k + 1; problem = 'dist'; break; }
      var nd = normDir(nx.dir);
      shots.push({ lie: lieOf(rows, k + 1), dist: dn, side: dirSide(nd),
        dir: nd, pen: isPenalty(nx, k + 1) ? 'drop' : 'none', ob: nx.loc === 'ob', retee: isRetee(nx), loc: nx.loc, hk: holedKind(rows, k + 1) });
    }
    return { shots: shots, bad: bad, problem: problem, complete: complete };
  }
  function holeYards(hole) {
    if (hole.rows) return parseFloat(hole.rows[0] && hole.rows[0].dist) || 0;
    return Number(hole.yards) || 0;
  }
  /**
   * v2 saved rows used a distance-less final 'holed' row meaning "the stroke
   * above went in". Scott reads every row as a stroke, so v2 rows are kept
   * 1:1 and the holed row now needs its own distance (hole reopens until it
   * is filled in). Putt vs off-green is guessed from the row above.
   */
  function migrateV2Rows(rows) {
    return rows.map(function (r, k) {
      var o = { dist: r.dist == null ? '' : r.dist, loc: r.loc || '', dir: normDir(r.dir), pen: !!r.pen };
      if (r.loc === 'holed') o.loc = k > 0 && rows[k - 1].loc === 'green' ? 'holed' : 'holedx';
      if (r.loc === 'ob') o.pen = false;
      return o;
    });
  }
  /** v1 {yards, shots} -> v3 rows. In v1 the final shot record meant "the shot above went in". */
  function v1ToRows(hole) {
    var v2 = shotsToRows(hole);
    var n = v2.length;
    if (n >= 2 && v2[n - 1].loc === 'holed') {
      var prev = v2[n - 2];
      if (prev.loc === 'tee') prev.loc = 'holedx';
      else if (prev.loc === 'ob') { /* rare: holed the re-hit; keep OB row and mark next */ v2[n - 1].dist = ''; }
      else { prev.loc = prev.loc === 'green' ? 'holed' : 'holedx'; v2.pop(); }
    }
    return v2.map(function (r) { return { dist: r.dist == null ? '' : r.dist, loc: r.loc, dir: normDir(r.dir), pen: r.loc === 'ob' ? false : !!r.pen }; });
  }

  /** Convert an old-format hole {par, yards, shots} to rows. */
  function shotsToRows(hole) {
    var back = { tee: 'tee', fairway: 'fairway', rough: 'rough', deep: 'deep', sand: 'bunker',
      recovery: 'trees', green: 'green', hazard: 'hazard', holed: 'holed' };
    if (hole.yards == null) return [{ loc: 'tee', dist: '', dir: '', pen: false }];
    var rows = [{ loc: 'tee', dist: hole.yards, dir: '', pen: false }];
    (hole.shots || []).forEach(function (s) {
      if (s.pen === 'ob') rows.push({ loc: 'ob', dist: '', dir: s.side || '', pen: true });
      else if (s.lie === 'holed') rows.push({ loc: 'holed', dist: '', dir: '', pen: false });
      else rows.push({ loc: back[s.lie] || 'fairway', dist: s.dist, dir: s.side || '', pen: s.pen && s.pen !== 'none' });
    });
    return rows;
  }

  var NEAR_YD = 45; // within this many yards of the pin a Dir is a spot around the pin (matches the hole replay)
  // v231: Long + rough/bunker/trees (any non-fairway, non-green finish) means past the green only when
  // the leftover is short. Fairway (or tee) + Long is ignored. Green / holed Long is a real past-the-pin miss.
  var LONG_PAST_MAX_YD = 60;
  function longPastLoc(loc) {
    loc = loc || '';
    return !!(loc && loc !== 'fairway' && loc !== 'tee' && loc !== 'green' && loc !== 'holed' && loc !== 'ob');
  }
  // Strip an impossible or far-from-green Long, keep left/right when they were part of the dir.
  function effectiveDir(dir, loc, distYd) {
    var d = normDir(dir);
    if (!d || !/^long/.test(d)) return d;
    if (loc === 'green' || loc === 'holed') return d;
    var yb = distYd == null || distYd === '' ? 0 : Number(distYd);
    if (longPastLoc(loc) && isFinite(yb) && yb <= LONG_PAST_MAX_YD) return d;
    return /left$/.test(d) ? 'left' : /right$/.test(d) ? 'right' : '';
  }
  function toYards(lie, dist) {
    if (lie === 'holed') return 0;
    return lie === 'green' ? dist / 3 : dist;
  }
  // v230: a tee-shot "distance hit" over ~450 yd, or clearly longer than the hole, is not a real drive
  // (wrong leftover, units, or a Long dir far from the green). 40 yd past the hole covers a drive through a short green.
  var TEE_HIT_MAX_YD = 450, TEE_HIT_PAST_YD = 40;
  function saneTeeHit(hit, yards) {
    if (hit == null || !isFinite(hit) || hit <= 0) return null;
    if (hit > TEE_HIT_MAX_YD) return null;
    if (yards > 0 && hit > yards + TEE_HIT_PAST_YD) return null;
    return hit;
  }

  // Scott's split (v125: one cutoff everywhere, the industry standard): SHORT GAME / around the green = off the green
  // from 30 yd and in; APPROACH = every non-tee shot from over 30 yd (par-3 tee shots included). Approach ranges include
  // their lower number (60-100 = 60 to under 100) except the first: 30-60 = over 30 up to under 60.
  // (v101-v124 used 20 yd: 20-30 yd shots counted as Approach.)
  var SHORT_MAX_YD = 30;
  var BUNKER_MAX_YD = 50, BUNKER_BUCKET = 'Greenside bunker'; // v157 (Scott): sand within 50 yd of the pin = Bunker; further out = an approach
  var SHORT_BUCKET = '0-' + SHORT_MAX_YD + ' yd';
  var APPR_BUCKETS = [{ id: SHORT_MAX_YD + '-60 yd', lo: SHORT_MAX_YD, hi: 60 }, { id: '60-100 yd', lo: 60, hi: 100 }, { id: '100-130 yd', lo: 100, hi: 130 },
    { id: '130-160 yd', lo: 130, hi: 160 }, { id: '160-200 yd', lo: 160, hi: 200 }, { id: '200+ yd', lo: 200, hi: Infinity }];
  function apprBucket(yd) {
    for (var i = 0; i < APPR_BUCKETS.length; i++) if (yd < APPR_BUCKETS[i].hi) return APPR_BUCKETS[i].id;
    return '200+ yd';
  }
  // Distance to the hole after a shot, in feet: ft on the green, yd x 3 off it, 0 holed; null for a
  // shot with a penalty / OB (left out of proximity averages).
  function proxAfterFt(r) {
    if (r.ob || r.penStrokes > 0) return null;
    if (r.end.lie === 'holed') return 0;
    return r.end.lie === 'green' ? r.end.dist : r.end.dist * 3;
  }
  function puttBucket(ft) {
    if (ft <= 5) return '0-5 ft';
    if (ft <= 15) return '5-15 ft';
    if (ft <= 30) return '15-30 ft';
    return '30+ ft';
  }

  /**
   * Analyse one hole. hole = { par, yards, shots: [ {lie, dist, side, pen} ] }
   * Each shot records where the ball ENDED (after any drop). For OB the end
   * position is the shot's own start (stroke and distance) - stored lie/dist
   * are ignored.
   */
  /**
   * Did this shot reach the green (for GIR, approach misses and the maps)?
   * Yes if the ball finished on the green or in the hole, or the next row is
   * "In the hole" (a putt - so the ball was on the green) or "In the hole
   * (chip/shot)" from 30 yd or closer (Scott's rule: a chip-in from off the green counts
   * as hitting it). A longer hole-out (e.g. a 110-yd wedge for eagle) is itself the shot
   * that reached the green - the shot before it finished out on the course.
   * Strokes gained is not affected (a chip-in is still valued from its real lie).
   */
  // How the NEXT stroke went in ('holed' putt / 'holedx' off the green / ''): rows carry it as hk (v90 "Hole out" box keeps the lie in loc)
  function nextHoled(r) { return r.hk != null ? r.hk : (r.loc === 'holed' || r.loc === 'holedx') ? r.loc : ''; }
  function reachedGreen(r) {
    var hk = nextHoled(r);
    return !r.ob && (r.end.lie === 'green' || r.end.lie === 'holed' || hk === 'holed' || (hk === 'holedx' && r.end.dist <= 30));
  }
  /**
   * Scott's REGULATION rule (used everywhere: GIR, approach misses, pin map, proximity, stats, CSV).
   * The regulation stroke is stroke number par - 2 (par 3: 1, par 4: 2, par 5: 3), penalty strokes counted.
   *  - GIR: a ball reaches the green (or is holed) with total strokes so far (incl. its own penalty) <= par - 2.
   *  - Otherwise the hole is a MISS and the miss shot is the regulation shot = the last ball actually
   *    struck as stroke number <= par - 2 (if that stroke number was a penalty stroke, the ball struck
   *    before it). A par-4 tee shot or par-5 second shot that is short of the green is never the miss.
   * Exactly one entry per finished hole -> GIR + misses = holes.
   */
  function regulation(out, par) {
    if (!out.length) return null;
    var reg = Number(par) - 2, used = 0, last = 0;
    for (var j = 0; j < out.length; j++) {
      if (used + 1 > reg) break;
      last = j; used += 1 + out[j].penStrokes;
      if (reachedGreen(out[j]) && used <= reg) return { k: j, gir: true };
    }
    return { k: last, gir: false };
  }
  /**
   * The hole's regulation entry for the maps. GIR: position = first-putt distance (ft) + direction,
   * holed (shot went in, or chipped in from <= 30 yd right after) = star. Miss: where the regulation
   * shot finished - lie, direction, distance to the pin.
   * proxFt (Proximity by distance): hit = first-putt ft (holed 0, chip-in = chip yards x 3); miss = yards x 3; OB = null.
   */
  function regApproach(out, par) {
    var R = regulation(out, par); if (!R) return null;
    var r = out[R.k], hit = R.gir, inHole = hit && r.end.lie === 'holed', chipIn = hit && !inHole && nextHoled(r) === 'holedx';
    var onG = r.end.lie === 'green', ob = r.ob;
    return { shot: r.n, hit: hit, gir: hit, holed: inHole || chipIn, chipIn: chipIn, dir: (inHole || chipIn) ? '' : r.dir,
      ft: hit ? ((inHole || chipIn) ? 0 : r.end.dist) : 0,
      proxFt: ob ? null : inHole ? 0 : chipIn ? r.end.dist * 3 : hit ? r.end.dist : (onG ? r.end.dist : r.end.dist * 3),
      lie: hit ? 'green' : (ob ? 'ob' : r.loc === 'hazard' ? 'hazard' : r.end.lie === 'holed' ? 'green' : r.end.lie), dist: hit ? 0 : r.end.dist,
      yd: hit || ob ? null : (onG ? r.end.dist / 3 : r.end.dist), unit: !hit && onG ? 'ft' : 'yd',
      from: r.start.dist, fromLie: r.start.lie, fromGroup: lieGroup(r.start.lie), fromDir: R.k > 0 ? out[R.k - 1].dir : '', pen: r.penStrokes > 0, ob: ob };
  }
  var CLUBS = ['Driver', '3W', '5W', '7W', '4H', '5H', '5i', '6i', '7i', '8i', '9i', 'PW', '52', '54', '56', '58', '60'];
  // v92: any club name is kept (My Bag adds clubs like 4i, GW or 50); it only labels the shot – strokes gained never uses it
  function clubOf(s) { var c = s && typeof s.club === 'string' ? s.club.trim() : ''; return c && c.length <= 20 ? c : ''; }
  // v242 (Scott): a score-only hole ({ so: true, score, putts }) – the score for history, putts if entered, GIR worked out
  // (strokes − putts ≤ par − 2). No shots, so no strokes gained.
  function scoreHole(hole) {
    var sc = Number(hole.score) || 0, pt = hole.putts === '' || hole.putts == null ? null : Number(hole.putts), par = Number(hole.par) || 4, done = !!hole.finished && sc > 0;
    return { shots: [], bad: null, problem: '', complete: sc > 0, finished: !!hole.finished, rows: 0, liveStrokes: sc, strokes: sc, penalties: 0, putts: pt == null ? 0 : pt, puttsKnown: pt != null,
      done: done, gir: pt == null ? null : sc - pt <= par - 2, girShot: null, regShot: null, fairway: null, pin: normPin(hole.pin), appr: null, prox: null, sg: 0, scoreOnly: true };
  }
  function analyzeHole(hole, baseline) {
    if (hole && hole.so) return scoreHole(hole);
    var bad = null, problem = '', complete = null, finished = true, rowsFmt = !!hole.rows, nRows = 0, liveStrokes = 0, raw = hole.rows || hole.shots || [];
    if (rowsFmt) {
      var conv = rowsToShots(hole.rows); bad = conv.bad; problem = conv.problem; complete = conv.complete;
      finished = !!hole.finished; nRows = hole.rows.length; liveStrokes = rowStrokes(hole.rows);
      hole = { pin: hole.pin, par: hole.par, yards: holeYards(hole), shots: conv.shots };
    }
    var out = [];
    var start = { lie: 'tee', dist: Number(hole.yards) || 0 };
    var shots = hole.shots || [];
    var prevAng = 270; // v156: angle of the ball around the pin before this shot (270 = straight back toward the tee)
    for (var i = 0; i < shots.length; i++) {
      var s = shots[i];
      var pen = s.pen || 'none';
      var end = pen === 'ob' ? { lie: start.lie, dist: start.dist }
        : { lie: s.lie, dist: s.lie === 'holed' ? 0 : Number(s.dist) || 0 };
      var penStrokes = PENALTY_STROKES[pen] || 0;
      var eStart = expected(start.lie, start.dist, baseline);
      var eEnd = expected(end.lie, end.dist, baseline);
      var sg = eStart - eEnd - 1 - penStrokes;

      var cat, bucket;
      if (start.lie === 'green') {
        cat = 'putting'; bucket = puttBucket(start.dist);
      } else if (start.lie === 'tee' && hole.par >= 4) {
        cat = 'tee'; bucket = 'Tee shots';
      } else if (start.lie === 'sand' && start.dist <= BUNKER_MAX_YD) {
        cat = 'bunker'; bucket = BUNKER_BUCKET; // v157: greenside bunker shots are their own area (fairway bunkers stay approach)
      } else if (start.dist > SHORT_MAX_YD) {
        cat = 'approach'; bucket = apprBucket(start.dist);
      } else {
        cat = 'short'; bucket = SHORT_BUCKET;
      }
      // v156 (Scott's beta bugs 1 + 3): a shot's Dir is read the way the player sees it – along the line from the ball to the pin.
      // ang = where the ball finished around the pin, in the usual map frame (90 = long side of the green, 270 = toward the tee):
      // the player's line is rotated by where the ball lay before (prevAng). Far from the green (> NEAR_YD) a Dir means a missed
      // fairway, not a spot around the pin, so the next shot is seen as coming straight up the hole again.
      var yb = toYards(end.lie, end.dist), loc = s.loc || (s.hk === 'holedx' ? 'holedx' : (pen === 'ob' ? 'ob' : end.lie));
      var hd = effectiveDir(s.dir || s.side, loc, yb), rel = DIR_ANGLE[hd], ya = toYards(start.lie, start.dist);
      var nearEnd = end.lie === 'green' || (end.lie !== 'holed' && yb <= NEAR_YD);
      var pastGreen = /^long/.test(hd) && longPastLoc(loc) && yb <= LONG_PAST_MAX_YD, aroundPin = nearEnd || pastGreen, ang = null;
      if (pen !== 'ob' && end.lie !== 'holed') { ang = (((rel == null ? 270 : rel) + prevAng + 90) % 360 + 360) % 360; }
      // distance hit: near the green, long adds (it went past the pin), short subtracts, a left / right finish = straight line.
      // Far from the green a Dir is a missed fairway, not a spot around the pin — always start minus leftover.
      // (v230: "Long" on a tee shot used to add the leftover, e.g. 458 + 284 = 742 yd.)
      // (v231: Long + rough/bunker/trees and a short leftover (<= LONG_PAST_MAX_YD) is past the green = start + leftover.
      // Long + fairway is ignored, as is Long when the leftover is long. Green / holed Long is unchanged.)
      var hit = pen === 'ob' || s.retee ? null
        : rel != null && aroundPin ? Math.round(Math.sqrt(Math.max(0, ya * ya + yb * yb + 2 * ya * yb * Math.sin(rel * Math.PI / 180))))
        : Math.round(ya - yb);
      if (cat === 'tee') hit = saneTeeHit(hit, ya);
      out.push({
        n: i + 1, start: start, end: end, pen: pen, penStrokes: penStrokes,
        side: s.side || dirSide(hd), dir: hd, ob: !!s.ob, retee: !!s.retee, loc: s.loc || (pen === 'ob' ? 'ob' : s.lie), hk: s.hk, eStart: eStart, eEnd: eEnd, sg: sg,
        cat: cat, bucket: bucket, hit: hit, club: clubOf(raw[i]) || (start.lie === 'green' ? 'Putter' : '') /* v266 (Scott): a shot from the green is a putt – Putter unless another club was picked */, ang: ang, fromAng: prevAng,
        rd: start.lie === 'green' && raw[i] && /^(up|flat|down)-(l|s|r)$/.test(raw[i].rd) ? raw[i].rd : '' // v202: the putt's read (slope-break), '' = not entered
      });
      if (pen !== 'ob' && end.lie !== 'holed') prevAng = aroundPin ? ang : 270;
      // Layup tee shot: its strokes gained is left out entirely (0 toward Off the tee and the total; not counted as a tee shot).
      if (i === 0 && cat === 'tee' && raw[0] && raw[0].layup) { var L0 = out[out.length - 1]; L0.layup = true; L0.sgRaw = sg; L0.sg = 0; }
      start = end;
    }
    var penalties = out.reduce(function (a, r) { return a + r.penStrokes; }, 0);
    var holedOut = shots.length > 0 && shots[shots.length - 1].lie === 'holed' && shots[shots.length - 1].pen !== 'ob';
    if (complete === null) complete = holedOut;
    var done = complete && finished;
    // Green in regulation / regulation miss (see regulation()).
    var reg = regulation(out, hole.par), gir = !!(reg && reg.gir), girShot = gir ? reg.k : null, regShot = reg ? reg.k : null;
    var appr = regApproach(out, hole.par), prox = null;
    if (appr) { prox = {}; for (var pk0 in appr) prox[pk0] = appr[pk0]; prox.ft = appr.proxFt; }
    var fairway = null;
    if (hole.par >= 4 && out.length) {
      var t = out[0];
      fairway = t.pen === 'none' && (t.end.lie === 'fairway' || t.end.lie === 'green' || t.end.lie === 'holed');
    }
    return {
      shots: out, bad: bad, problem: problem, complete: complete, finished: finished,
      rows: nRows, liveStrokes: rowsFmt ? liveStrokes : shots.length + penalties,
      strokes: shots.length + penalties, penalties: penalties,
      putts: out.filter(function (r) { return r.cat === 'putting'; }).length,
      done: done, gir: gir, girShot: girShot, regShot: regShot, fairway: fairway, pin: normPin(hole.pin), appr: appr, prox: prox,
      sg: out.reduce(function (a, r) { return a + r.sg; }, 0)
    };
  }

  // Where a missed tee shot ended (row loc -> map category)
  var TEE_END = { rough: 'rough', deep: 'rough', bunker: 'bunker', hazard: 'hazard', trees: 'trees', ob: 'ob', sand: 'bunker', recovery: 'trees' };
  // Proximity yardages: the regulation shot's starting distance rounded to the nearest 10 yd,
  // halves round UP (144 -> 140, 145 -> 150, 194.9 -> 190, 195 -> 200). Targets 40, 50 ... 200 (17);
  // shots that round outside 40-200 are left out (counted as "outside" in the view).
  function roundYd(yd) { return Math.floor(Number(yd) / 10 + 0.5) * 10; }
  var PROX_BUCKETS = [{ id: 'all', yd: null, name: 'All 40–200 yd' }];
  for (var pb = 40; pb <= 200; pb += 10) PROX_BUCKETS.push({ id: String(pb), yd: pb, name: pb + ' yd (' + (pb - 5) + '–' + (pb + 4) + ')' });
  // FOR THE FUTURE PDF REPORT (not used by the in-app map, which keeps its 40-200 yd 10-yd rail):
  // approach distance groups = the SG By distance groups, each with a colour-blind-friendly colour that reads on
  // green (draw lines over a halo; amber uses a dark halo). reportGroup(yd) -> '30-60' ... '200+' or null (<= 30 yd, short game).
  var REPORT_GROUPS = [[SHORT_MAX_YD + '-60', '#6a1b9a', 'purple'], ['60-100', '#0d47a1', 'blue'], ['100-130', '#00838f', 'teal'],
    ['130-160', '#ffb300', 'amber orange'], ['160-200', '#d81b60', 'magenta'], ['200+', '#6d4c41', 'brown']].map(function (g) {
    return { id: g[0], name: g[0].replace('-', '–') + ' yd', color: g[1], colorName: g[2], halo: g[0] === '130-160' ? '#000' : '#fff' }; });
  // ---- PDF report helpers ----
  // jsPDF's built-in Helvetica only covers Latin-1: map the symbols the app uses to plain equivalents.
  var PDF_MAP = { '\u2264': '<=', '\u2265': '>=', '\u2013': '-', '\u2014': '-', '\u2212': '-', '\u2018': "'", '\u2019': "'", '\u201c': '"', '\u201d': '"', '\u2022': '-', '\u2026': '...',
    '\u2715': 'x', '\u2605': '*', '\u203a': '>', '\u2039': '<', '\u2191': '', '\u2193': '', '\u25c0': '', '\u25b6': '', '\u2190': '', '\u2192': '', '\u2197': '', '\u2196': '',
    '\u2198': '', '\u2199': '', '\u26a0': '!', '\u2713': '', '\u00a0': ' ', '\u2192\ufe0f': '' };
  function pdfSafe(t) {
    return String(t == null ? '' : t).replace(/[^\x00-\xff]/g, function (c) { return PDF_MAP[c] != null ? PDF_MAP[c] : ''; }).replace(/[ \t]+/g, ' ').trim();
  }
  // Mail-safe file name: letters, digits and hyphens only, e.g. Golf-Round-2026-10-09-Lakeridge-Scott.pdf
  function fileWord(t) { return String(t || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30); }
  function reportFileName(course, player, dateISO) {
    var d = dateISO ? new Date(dateISO) : new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return ['Golf-Round', d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()), fileWord(course), fileWord(player)].filter(Boolean).join('-') + '.pdf';
  }
  // Pin-location summary per segment (skips segments with no holes): holes, GIR, avg first-putt ft on greens hit, misses by direction
  function pinSegments(holes) {
    var out = [];
    PIN_GRID.forEach(function (row) { row.forEach(function (id) {
      var L = holes.filter(function (h) { return h.pin === id; }); if (!L.length) return;
      var g = L.filter(function (h) { return h.gir; }), ft = g.filter(function (h) { return h.ft != null; }), md = {};
      L.filter(function (h) { return !h.gir; }).forEach(function (h) { var k = h.dir || ''; md[k] = (md[k] || 0) + 1; });
      out.push({ pin: id, name: PIN_NAME[id], holes: L.length, gir: g.length, girPct: 100 * g.length / L.length,
        avgHitFt: ft.length ? ft.reduce(function (t, h) { return t + h.ft; }, 0) / ft.length : null, misses: L.length - g.length, missDirs: md, list: L });
    }); });
    return out;
  }
  function reportGroup(yd) { if (yd == null || yd === '' || isNaN(Number(yd)) || Number(yd) <= SHORT_MAX_YD) return null; return apprBucket(Number(yd)).replace(' yd', ''); }
  function inBucket(id, yd) {
    if (yd == null || yd === '' || isNaN(Number(yd))) return false;
    var r = roundYd(yd);
    if (id === 'all' || id == null) return r >= 40 && r <= 200;
    return r === Number(id);
  }
  // Starting-lie groups for the proximity map / "By lie" table
  var PROX_LIES = [{ id: 'fairway', name: 'Fairway' }, { id: 'rough', name: 'Rough' }, { id: 'sand', name: 'Bunker' }, { id: 'tee', name: 'Tee' }, { id: 'other', name: 'Other' }];
  function lieGroup(lie) { return lie === 'fairway' || lie === 'tee' || lie === 'sand' ? lie : (lie === 'rough' || lie === 'deep') ? 'rough' : 'other'; }
  function proxByLie(list) {
    return PROX_LIES.map(function (L) { var P = proxStats(list.filter(function (m) { return m.fromGroup === L.id; })); P.id = L.id; P.name = L.name; return P; });
  }
  /**
   * Practice warning: a lie with >= 3 shots whose greens-hit % is 0, or at least 30 points below
   * the fairway's (fairway needs >= 2 shots to compare). Returns [{id, name, text}] worst first.
   */
  function proxWarnings(rows) {
    var fw = rows.filter(function (r) { return r.id === 'fairway'; })[0], out = [];
    rows.forEach(function (r) {
      if (r.id === 'fairway' || r.n < 3) return;
      var low = r.hits === 0 || (fw && fw.n >= 2 && fw.hitPct - r.hitPct >= 30);
      if (!low) return;
      var where = r.id === 'tee' ? 'From the tee (par 3s)' : r.id === 'other' ? 'From trees / other lies' : 'From the ' + r.name.toLowerCase();
      var text = r.hits === 0 ? where + ' you\'ve missed ' + r.misses + ' of ' + r.n + ' greens — worth some practice.'
        : where + ' you\'ve hit ' + r.hits + ' of ' + r.n + ' greens (' + Math.round(r.hitPct) + '%) vs ' + Math.round(fw.hitPct) + '% from the fairway — worth some practice.';
      out.push({ id: r.id, name: r.name, pct: r.hitPct, text: text });
    });
    return out.sort(function (a, b) { return a.pct - b.pct; });
  }
  function proxStats(list) {
    var hits = list.filter(function (m) { return m.hit; }), withFt = list.filter(function (m) { return m.ft != null; });
    var avg = function (a) { return a.length ? a.reduce(function (t, m) { return t + m.ft; }, 0) / a.length : null; };
    return { n: list.length, hits: hits.length, misses: list.length - hits.length, hitPct: list.length ? 100 * hits.length / list.length : null,
      avgHitFt: avg(hits.filter(function (m) { return m.ft != null; })), avgAllFt: avg(withFt), noProx: list.length - withFt.length };
  }
  // v287 (Scott): the Tiger 5 – five mistakes to keep off the card (Scott Fawcett / DECADE, credited to Tiger Woods). One finished hole can
  // break more than one: 1 par-5 bogey (6+ on a par 5), 2 double bogey or worse, 3 three-putt (3+ putts), 5 blown easy save (green missed in
  // regulation, the shot for par played from 10 yd or less in the fairway / fringe / light rough – not a bunker, not deep rough – and not down in
  // two from there), 4 bogey inside 150 (a shot from 150 yd or less still in regulation – par 3 tee shot, par 4 2nd, par 5 2nd / 3rd – then bogey
  // or worse). Scott: 1, 2 and 4 are the score – at most one per hole (a double beats a par-5 bogey beats a bogey inside 150), however many penalties;
  // 3 and 5 are mistakes that add on top. 4 also gives way to 3 and 5 (they explain the bogey). So a hole counts 0–3.
  // Score-only holes: 1 and 2 always, 3 when putts were entered; 4 and 5 need shots.
  var T5_RULES = [{ id: 'par5', name: 'Bogey on a par 5', short: 'Par-5 bogey' }, { id: 'dbl', name: 'Double bogey or worse', short: 'Double+' },
    { id: 'three', name: '3-putt', short: '3-putt' }, { id: 'u150', name: 'Bogey from inside 150 yd', short: 'Bogey < 150' }, { id: 'easy', name: 'Blown easy save', short: 'Easy save' }];
  var T5_EASY_YD = 10, T5_U150_YD = 150, T5_EASY_LIES = { fairway: 1, rough: 1 };
  function tiger5Hole(a, par) {
    var o = { par5: 0, dbl: 0, three: 0, u150: 0, easy: 0, n: 0 }; par = Number(par) || 4;
    if (!a || !a.done || a.off) return o;
    var sc = a.strokes;
    if (sc >= par + 2) o.dbl = 1;
    else if (par === 5 && sc === 6) o.par5 = 1; // Scott: one score mistake per hole – a par-5 double is a double (1), not a double and a par-5 bogey
    if ((!a.scoreOnly || a.puttsKnown) && a.putts >= 3) o.three = 1;
    if (!a.scoreOnly && a.shots) {
      var used = 0, had150 = false, easyTry = false;
      a.shots.forEach(function (r) {
        var off = r.start.lie !== 'green';
        if (off && used + 1 <= par - 2 && r.start.dist <= T5_U150_YD) had150 = true;
        if (off && !a.gir && used === par - 2 && T5_EASY_LIES[r.start.lie] && r.start.dist <= T5_EASY_YD) easyTry = true;
        used += 1 + r.penStrokes; });
      if (easyTry && sc > par) o.easy = 1;
      if (had150 && sc >= par + 1 && !o.par5 && !o.dbl && !o.three && !o.easy) o.u150 = 1;
    }
    o.n = o.par5 + o.dbl + o.three + o.u150 + o.easy;
    return o;
  }
  // a round: totals per rule + the holes behind each (hole numbers, 1-based); full = every rule could be checked (not score only)
  function tiger5(round, S) {
    S = S || summarize(round); var T = { n: 0, holes: 0, full: !round.scoreOnly, by: {} };
    T5_RULES.forEach(function (x) { T.by[x.id] = []; });
    (S.holes || []).forEach(function (a, i) { if (!a || !a.done || a.off) return; T.holes++;
      var o = tiger5Hole(a, (round.holes[i] || {}).par); T5_RULES.forEach(function (x) { if (o[x.id]) T.by[x.id].push(i + 1); }); T.n += o.n; });
    return T;
  }
  function summarize(round, baseline) {
    baseline = baseline || round.baseline || 'pga';
    var S = {
      strokes: 0, par: 0, holesDone: 0, holesStarted: 0, penalties: 0, putts: 0,
      fwHit: 0, fwTotal: 0, gir: 0, girHoles: 0,
      teeLeft: 0, teeRight: 0, apprLeft: 0, apprRight: 0, apprShort: 0, apprOver: 0, allLeft: 0, allRight: 0,
      apprMiss: [], girMap: [], teeMap: [], pinHoles: [], noPin: 0, proxList: [], puttList: [],
      sgTotal: 0, expTotal: 0, layupSG: 0, // v256: expTotal = benchmark's expected strokes for the counted holes; layupSG = raw SG of layup tee shots (left out of sgTotal)
      cats: { tee: { sg: 0, n: 0 }, approach: { sg: 0, n: 0 }, short: { sg: 0, n: 0 }, bunker: { sg: 0, n: 0 }, putting: { sg: 0, n: 0 } },
      buckets: {}, holes: []
    };
    var order = ['Tee shots'].concat(APPR_BUCKETS.map(function (b) { return b.id; }), [SHORT_BUCKET, BUNKER_BUCKET,
      '0-5 ft', '5-15 ft', '15-30 ft', '30+ ft']);
    order.forEach(function (b) { S.buckets[b] = { sg: 0, n: 0, proxSum: 0, proxN: 0, proxEx: 0, proxFt: null }; });
    S.scoreOnly = !!round.scoreOnly; S.puttHoles = 0; S.statHoles = 0; S.offHoles = [];
    (round.holes || []).forEach(function (h, hi) {
      var a = analyzeHole(h, baseline);
      S.holes.push(a);
      // v254 (Scott): a hole ticked off "In stats" on the scorecard keeps its score in the round (strokes, to par, holes done)
      // but nothing else – no strokes gained, putts, greens, fairways, misses. S.statHoles = the holes that do count (use it to scale stats).
      if (h.nostats && a.done) { a.off = true; S.holesStarted++; S.holesDone++; S.strokes += a.strokes; S.par += Number(h.par) || 4; S.offHoles.push(hi + 1); return; }
      if (a.scoreOnly) { // v242: score, putts (when entered) and GIR from them – nothing else
        if (!a.complete) return; S.holesStarted++; if (!a.done) return;
        S.holesDone++; S.statHoles++; S.strokes += a.strokes; S.par += Number(h.par) || 4;
        if (a.puttsKnown) { S.putts += a.putts; S.puttHoles++; S.girHoles++; if (a.gir) S.gir++; }
        return;
      }
      if (!a.shots.length) return;
      S.holesStarted++;
      if (!a.done) return; // only finished holes count toward totals and stats
      if (a.prox) { var px = { hole: hi + 1, par: Number(h.par), gir: a.gir }; for (var pk in a.prox) px[pk] = a.prox[pk]; S.proxList.push(px); }
      if (normPin(h.pin)) S.pinHoles.push({ hole: hi + 1, pin: normPin(h.pin), gir: a.gir, par: Number(h.par), appr: a.appr }); else S.noPin++;
      S.penalties += a.penalties;
      S.putts += a.putts;
      // every putt (stroke starting on the green): its number on the hole, start ft, made?, direction of the
      // ball vs the hole before the putt (the Dir on that row = where the previous stroke finished)
      var pn = 0;
      a.shots.forEach(function (r, k) {
        if (r.start.lie !== 'green') return; pn++;
        S.puttList.push({ hole: hi + 1, n: pn, ft: r.start.dist, made: r.end.lie === 'holed', dir: k > 0 ? a.shots[k - 1].dir : '', ang: k > 0 && a.shots[k - 1].dir ? a.shots[k - 1].ang : null,
          endFt: r.end.lie === 'holed' ? 0 : r.end.lie === 'green' ? r.end.dist : r.end.dist * 3, endDir: r.end.lie === 'holed' ? '' : (r.dir || ''), endLie: r.end.lie });
      });
      for (var q = S.puttList.length - pn; q < S.puttList.length; q++) S.puttList[q].holePutts = pn; // putts the hole ended with
      S.holesDone++; S.statHoles++; S.strokes += a.strokes; S.par += Number(h.par); S.puttHoles++;
      S.expTotal += a.shots[0].eStart; // v256: expTotal - strokes = sgTotal + layupSG (strokes gained telescopes)
      S.girHoles++; if (a.gir) S.gir++;
      if (a.fairway !== null) { S.fwTotal++; if (a.fairway) S.fwHit++; }
      a.shots.forEach(function (r) {
        if (r.layup) { S.layups = (S.layups || 0) + 1; S.layupSG += r.sgRaw || 0; if (r.side === 'L') { S.allLeft++; S.teeLeft++; } if (r.side === 'R') { S.allRight++; S.teeRight++; } return; }
        S.sgTotal += r.sg;
        S.cats[r.cat].sg += r.sg; S.cats[r.cat].n++;
        var B = S.buckets[r.bucket]; B.sg += r.sg; B.n++;
        var pf = proxAfterFt(r); if (pf == null) B.proxEx++; else { B.proxSum += pf; B.proxN++; B.proxFt = B.proxSum / B.proxN; }
        if (r.side === 'L') S.allLeft++;
        if (r.side === 'R') S.allRight++;
        if (r.cat === 'tee') { if (r.side === 'L') S.teeLeft++; if (r.side === 'R') S.teeRight++; }
      });
      // ONE regulation entry per finished hole: a GIR or a miss (GIR + misses = holes)
      var ap = a.appr;
      if (ap && !ap.gir) {
        S.apprMiss.push({ hole: hi + 1, pin: normPin(h.pin), par: Number(h.par), shot: ap.shot, dir: ap.dir, from: ap.from, fromLie: ap.fromLie,
          lie: ap.lie, dist: ap.dist, unit: ap.unit, pen: ap.pen });
        if (dirSide(ap.dir) === 'L') S.apprLeft++; if (dirSide(ap.dir) === 'R') S.apprRight++;
        if (dirDepth(ap.dir) === 'S') S.apprShort++; if (dirDepth(ap.dir) === 'O') S.apprOver++;
      }
      if (a.fairway !== null) {
        var t = a.shots[0], kind = a.fairway ? 'fairway' : t.ob ? 'ob' : TEE_END[t.loc] || 'rough';
        S.teeMap.push({ hole: hi + 1, par: Number(h.par), hit: t.ob ? null : t.hit, fairway: a.fairway, kind: kind, side: t.side, dir: t.dir,
          yards: holeYards(h), pen: t.penStrokes > 0, layup: !!t.layup, club: t.club || '' });
      }
      if (ap && ap.gir) {
        S.girMap.push({ hole: hi + 1, pin: normPin(h.pin), shot: ap.shot, par: Number(h.par), dir: ap.dir,
          ft: ap.ft, holed: ap.holed, from: ap.from, fromLie: ap.fromLie });
      }
    });
    S.toPar = S.strokes - S.par;
    S.baseline = baseline;
    return S;
  }


  /* ===================== BASELINES =====================
   * Only the PGA Tour table is published (see header). For the other groups no
   * public expected-strokes table exists (searched: Broadie papers/book, LPGA/KPMG,
   * Clippd/Scoreboard, Lou Stagner/DECADE, Arccos, Shot Scope - Oct 2026), so they
   * are ESTIMATED from sourced per-round gaps to the PGA Tour average:
   *
   *  Scratch men: 5.5 strokes/round behind the PGA Tour average, split
   *    driving 2.5, approach 1.5, short game 0.5, putting 1.0.
   *    Source: P. Sanders (ShotByShot/SwingU), "The Statistical Differences Between
   *    A Scratch Golfer And PGA Tour Player" (8,360 scratch rounds vs 14,557 2015
   *    ShotLink rounds) https://clubhouse.swingu.com/statistics/the-statistical-differences-between-a-scratch-golfer-and-pga-tour-player/
   *    Consistent with L. Stagner: avg Tour pro = +5.4 index https://golf.com/instruction/pro-golfer-handicap-index-score/
   *  Other groups: Clippd "Player Quality" ladder, one scale with 100 = male tour avg:
   *    Male D1 College 95, LPGA Tour Avg 89, Female D1 College 87, Male Scratch 87,
   *    Female Scratch 84. https://www.clippd.com/insights/post/shot-quality-and-player-quality-clippds-new-performance-metrics
   *    We assume the scale is linear in strokes and anchor it with the scratch-men
   *    gap: 13 points = 5.5 strokes -> 0.423 strokes/point. Gaps: D1 men 2.1,
   *    LPGA 4.7, D1 women 5.5, scratch women 6.8 strokes/round. The scratch-men
   *    category split (45/27/9/18 %) is applied to every group (assumption).
   *
   * Turning a per-round gap into a table: expected strokes for a group =
   * PGA value + extra(lie, dist), where
   *   on the green:  extra = cP * (E_pga - 1)
   *   off the green: extra = 0.61*cP + k(d)*(E_pga - 2)   [k = b for short-game shots (SHORT_MAX_YD = 30 yd and in),
   *                  a from 50 yd, blended 30-50; v125: was b to 20 / a from 40, moved with the 30-yd short-game cutoff]
   *   from the tee:  same + t (for holes of 280+ yd, blended from 230 yd) = par-4/5 driving
   * (0.61 = average first-putt value above 1 on Tour: ~29 putts/18 holes.)
   * cP, a, b, t are solved so that a typical 18-hole round (synthetic, below)
   * loses exactly the sourced gap in each category. Because strokes gained
   * telescopes, every hole's total difference is extra(tee).
   */
  var BASELINES = [
    { id: 'pga', name: 'PGA Tour', status: 'sourced', gap: 0 },
    { id: 'lpga', name: 'LPGA Tour', status: 'estimated', pq: 89 },
    { id: 'd1m', name: 'D1 college men', status: 'estimated', pq: 95 },
    { id: 'd1w', name: 'D1 college women', status: 'estimated', pq: 87 },
    { id: 'scm', name: 'Scratch men', status: 'estimated', gap: 5.5 },
    { id: 'scw', name: 'Scratch women', status: 'estimated', pq: 84 }
  ];
  var SCRATCH_SPLIT = { tee: 2.5 / 5.5, approach: 1.5 / 5.5, short: 0.5 / 5.5, putting: 1.0 / 5.5 };
  var STROKES_PER_PQ = 5.5 / (100 - 87);
  var BL = {};
  BASELINES.forEach(function (b) {
    if (b.gap == null) b.gap = Math.round((100 - b.pq) * STROKES_PER_PQ * 10) / 10;
    b.targets = { tee: b.gap * SCRATCH_SPLIT.tee, approach: b.gap * SCRATCH_SPLIT.approach,
      short: b.gap * SCRATCH_SPLIT.short, putting: b.gap * SCRATCH_SPLIT.putting };
    BL[b.id] = b;
  });

  function extraFor(p, lie, dist, ePGA) {
    if (lie === 'holed') return 0;
    if (lie === 'green') return p.cP * (ePGA - 1);
    var d = Number(dist) || 0;
    var k = d <= SHORT_MAX_YD ? p.b : d >= SHORT_MAX_YD + 20 ? p.a : p.b + (p.a - p.b) * (d - SHORT_MAX_YD) / 20;
    var x = 0.61 * p.cP + k * Math.max(0, ePGA - 2);
    if (lie === 'tee') x += p.t * (d >= 280 ? 1 : d <= 230 ? 0 : (d - 230) / 50);
    return x;
  }
  function expected(lie, dist, baseline) {
    var e = expectedPGA(lie, dist);
    var b = BL[baseline || 'pga'];
    if (!b || !b.params) return e;
    return e + extraFor(b.params, lie, dist, e);
  }

  // Synthetic "typical" round used for calibration (old {par, yards, shots} format).
  // 18 holes, 7 short-game shots, ~29-31 putts, a mix of fairways/rough.
  function H(par, yards, n, shots) { var o = []; for (var i = 0; i < n; i++) o.push({ par: par, yards: yards, shots: shots.map(function (x) { return { lie: x[0], dist: x[1] || 0, pen: 'none' }; }) }); return o; }
  var CALIB_ROUND = { holes: [].concat(
    H(3, 190, 2, [['green', 30], ['green', 2], ['holed']]),
    H(3, 190, 2, [['rough', 15], ['green', 6], ['holed']]),
    H(4, 430, 6, [['fairway', 150], ['green', 25], ['green', 2], ['holed']]),
    H(4, 430, 4, [['rough', 160], ['rough', 20], ['green', 7], ['holed']]),
    H(5, 560, 3, [['fairway', 270], ['fairway', 50], ['green', 12], ['green', 1], ['holed']]),
    H(5, 560, 1, [['fairway', 280], ['sand', 20], ['green', 8], ['holed']])) };
  function catLoss(round, id) {
    // strokes per round the baseline group loses to the PGA Tour, by category
    var a = summarizeAll(round, 'pga'), b = summarizeAll(round, id), out = {};
    ['tee', 'approach', 'short', 'putting'].forEach(function (c) { out[c] = b.cats[c].sg - a.cats[c].sg; });
    return out;
  }
  function summarizeAll(round, baseline) {
    var cats = { tee: { sg: 0 }, approach: { sg: 0 }, short: { sg: 0 }, putting: { sg: 0 } };
    round.holes.forEach(function (h) { analyzeHole(h, baseline).shots.forEach(function (r) { cats[r.cat === 'bunker' ? 'short' : r.cat].sg += r.sg; }); }); // v157: calibration unchanged
    return { cats: cats };
  }
  function solve(M, y) {
    var n = y.length, A = M.map(function (r, i) { return r.concat([y[i]]); });
    for (var c = 0; c < n; c++) {
      var piv = c; for (var r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
      var tmp = A[c]; A[c] = A[piv]; A[piv] = tmp;
      for (var r2 = 0; r2 < n; r2++) if (r2 !== c) {
        var f = A[r2][c] / A[c][c]; for (var k = c; k <= n; k++) A[r2][k] -= f * A[c][k];
      }
    }
    return A.map(function (r, i) { return r[n] / r[i]; });
  }
  function calibrate() {
    var names = ['cP', 'a', 'b', 't'], cats = ['tee', 'approach', 'short', 'putting'];
    var probe = { id: '__probe' }; BL.__probe = probe;
    var cols = names.map(function (nm) {
      probe.params = { cP: 0, a: 0, b: 0, t: 0 }; probe.params[nm] = 1;
      var l = catLoss(CALIB_ROUND, '__probe');
      return cats.map(function (c) { return l[c]; });
    });
    delete BL.__probe;
    var M = cats.map(function (c, i) { return names.map(function (nm, j) { return cols[j][i]; }); });
    BASELINES.forEach(function (b) {
      if (b.id === 'pga') return;
      var y = cats.map(function (c) { return b.targets[c]; }); // the same shots gain this much MORE vs the weaker group
      var p = solve(M, y), o = {};
      names.forEach(function (nm, i) { o[nm] = p[i]; });
      b.params = o;
    });
  }

  calibrate();
  // Putting: bands are lower-inclusive: 0-3 = under 3 ft, 3-6, 6-10, 10-20, 20+
  var PUTT_BANDS = [{ id: '0-3', lo: 0, hi: 3 }, { id: '3-6', lo: 3, hi: 6 }, { id: '6-10', lo: 6, hi: 10 }, { id: '10-20', lo: 10, hi: 20 }, { id: '20+', lo: 20, hi: Infinity }];
  // Putting-green scale. 1st putts: 'wide' (rings 1-10 ft then every 5 ft to maxFt, inner 10 ft = 60% of R).
  // 2nd / 3rd+ putts: 'close' – a linear 10 ft green with 1 ft rings; longer putts sit on the edge.
  function puttScale(group, list) {
    if (group !== '1') return { mode: 'close', maxFt: 10, rings: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], labels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] };
    var mx = (list || []).reduce(function (m, p) { return Math.max(m, p.ft); }, 0), maxFt = Math.min(60, Math.max(20, Math.ceil(mx / 5) * 5)), rings = [], f;
    for (f = 1; f <= 10; f++) rings.push(f); for (f = 15; f <= maxFt; f += 5) rings.push(f);
    return { mode: 'wide', maxFt: maxFt, rings: rings };
  }
  function puttRadius(ft, sc, R) {
    ft = Math.max(0, Math.min(ft, sc.maxFt));
    if (sc.mode === 'close') return R * ft / 10;
    var R10 = R * 0.6; return ft <= 10 ? R10 * ft / 10 : R10 + (R - R10) * (ft - 10) / (sc.maxFt - 10);
  }
  // Place putts: angle from Dir (no Dir = spread evenly), radius from distance; then nudge sideways
  // (alternating ±angle, then slightly outward) until no two dots are closer than minD px.
  function puttPlace(list, sc, cx, cy, R, minD) {
    minD = minD || 15; var nd = list.filter(function (p) { return !p.dir; }).length, ndi = 0, out = [];
    list.forEach(function (p) {
      var r0 = puttRadius(p.ft, sc, R), a0 = p.dir ? (p.ang != null ? p.ang : DIR_ANGLE[p.dir]) : 110 + 360 * (ndi++) / Math.max(1, nd), best = null;
      for (var k = 0; k < 240 && !best; k++) {
        var step = Math.ceil(k / 2) * (k % 2 ? 1 : -1), r = Math.max(4, r0 + Math.floor(k / 12) * 3), a = a0 + step * Math.max(6, (minD / Math.max(r, 8)) * 57.3),
          t = a * Math.PI / 180, x = cx + r * Math.cos(t), y = cy - r * Math.sin(t);
        if (!out.some(function (q) { return Math.hypot(q.x - x, q.y - y) < minD; })) best = { x: x, y: y };
      }
      if (!best) { var t2 = a0 * Math.PI / 180; best = { x: cx + r0 * Math.cos(t2), y: cy - r0 * Math.sin(t2) }; }
      out.push({ p: p, x: best.x, y: best.y, beyond: p.ft > sc.maxFt, nodir: !p.dir });
    });
    return out;
  }
  function puttGroup(n) { return n >= 3 ? '3' : String(n); } // 3 = "3rd+" (3rd, 4th, ...)
  // Marker class: made, missed on a 2-putt hole, or missed on a hole with 3+ putts.
  function puttKind(p) { return p.made ? 'made' : (p.holePutts || 0) >= 3 ? 'miss3' : 'miss2'; }
  // 3-putt holes among the holes in a putt list (each hole counted once, via its 1st putt).
  function threePutts(list) { var H = list.filter(function (p) { return p.n === 1; }); return { holes: H.length, three: H.filter(function (p) { return p.holePutts >= 3; }).length }; }
  function puttStats(list) {
    var made = list.filter(function (p) { return p.made; }).length;
    return { n: list.length, made: made, pct: list.length ? 100 * made / list.length : null,
      avgFt: list.length ? list.reduce(function (t, p) { return t + p.ft; }, 0) / list.length : null,
      bands: PUTT_BANDS.map(function (b) { var L = list.filter(function (p) { return p.ft >= b.lo && p.ft < b.hi; }), m = L.filter(function (p) { return p.made; }).length;
        return { id: b.id, n: L.length, made: m, pct: L.length ? 100 * m / L.length : null }; }) };
  }

  /* ===================== BACKUP / RESTORE ===================== */
  // File-name safe player slug (letters and numbers, hyphenated). Used in backup file names.
  function slug(name) {
    var s = String(name || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
    s = s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
    return s === 'backup' ? 'backup-player' : s;
  }

  // Backup file: { app: 'golf-shot-tracker', kind: 'rounds-backup', version: 1, exported: ISO, rounds: [...] }
  function hasWedges(w) { var ok = function (o) { return !!(o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length); }; var grid = function (g) { return g && typeof g === 'object' && ((Array.isArray(g.clubs) && g.clubs.length) || (Array.isArray(g.rows) && g.rows.length)); }; return !!(w && (ok(w.rows) || ok(w.low) || grid(w.clock) || grid(w.ladder) || w.mode === 'clock' || w.mode === 'ladder')); } // v94: High (rows) or Low (low) flight; v227: clock matrix; v228: ladder matrix too
  function makeBackup(rounds, now, player, courses, bag, wedges, practice, sgtests, sim) {
    var o = { app: 'golf-shot-tracker', kind: 'rounds-backup', version: 1, exported: (now || new Date()).toISOString(), count: rounds.length, rounds: rounds };
    if (player) o.player = player; if (courses && courses.length) o.courses = courses; if (bag && Array.isArray(bag.clubs) && bag.clubs.length) o.bag = bag;
    if (hasWedges(wedges)) o.wedges = wedges; // v93 wedge chart
    if (Array.isArray(practice) && practice.length) o.practice = practice; // v142 practice log
    if (Array.isArray(sim) && sim.length) o.sim = sim; // v245 sim dispersion sessions
    if (Array.isArray(sgtests) && sgtests.length) o.sgtests = sgtests; return o; // v166 short game tests
  }
  // Accepts a backup object (or a bare array of rounds). Returns {rounds} or {error}.
  function parseBackup(data) {
    if (typeof data === 'string') { try { data = JSON.parse(data); } catch (e) { return { error: 'That file is not a golf backup (could not read it as JSON).' }; } }
    var crs = data && !Array.isArray(data) && Array.isArray(data.courses) ? data.courses.filter(function (c) { return c && typeof c.id === 'string' && Array.isArray(c.tees); }) : [];
    var bag = data && !Array.isArray(data) && data.bag && Array.isArray(data.bag.clubs) && data.bag.clubs.length ? data.bag : null; // v92 My Bag
    var wedges = data && !Array.isArray(data) && hasWedges(data.wedges) ? data.wedges : null; // v93 wedge chart
    var practice = data && !Array.isArray(data) && Array.isArray(data.practice) ? data.practice.filter(function (e) { return e && typeof e.id === 'string' && typeof e.spoke === 'string' && Number(e.min) > 0; }) : []; // v142
    var sgtests = data && !Array.isArray(data) && Array.isArray(data.sgtests) ? data.sgtests.filter(function (t) { return t && typeof t.id === 'string' && t.shots && typeof t.shots === 'object'; }) : []; // v166
    var sim = data && !Array.isArray(data) && Array.isArray(data.sim) ? data.sim.filter(function (x) { return x && typeof x.id === 'string' && Array.isArray(x.shots); }) : []; // v245
    var list = Array.isArray(data) ? data : data && Array.isArray(data.rounds) ? data.rounds : crs.length || bag || wedges || practice.length || sgtests.length || sim.length ? [] : null;
    if (!list) return { error: 'That file is not a golf backup (no rounds in it).' };
    var ok = list.filter(function (r) { return r && typeof r.id === 'string' && r.id && Array.isArray(r.holes); });
    if (list.length && !ok.length) return { error: 'That file is not a golf backup (the rounds in it are not readable).' };
    var res = { rounds: ok, skipped: list.length - ok.length, courses: crs }; if (bag) res.bag = bag; if (wedges) res.wedges = wedges; if (practice.length) res.practice = practice; if (sgtests.length) res.sgtests = sgtests; if (sim.length) res.sim = sim; return res;
  }
  /**
   * Merge backup rounds into the phone's rounds by id. New ids are added, identical rounds are left
   * alone, and rounds whose id exists with different content are conflicts: replaced only when
   * replaceConflicts is true. Never creates duplicates. New rounds are appended (History sorts by date).
   */
  function mergeRounds(existing, incoming, replaceConflicts) {
    var byId = {}, out = existing.slice(), res = { added: 0, replaced: 0, same: 0, kept: 0, conflicts: [] };
    out.forEach(function (r, i) { byId[r.id] = i; });
    var seen = {};
    incoming.forEach(function (r) {
      if (seen[r.id]) return; seen[r.id] = 1;
      if (byId[r.id] == null) { byId[r.id] = out.length; out.push(r); res.added++; return; }
      var cur = out[byId[r.id]];
      if (JSON.stringify(cur) === JSON.stringify(r)) { res.same++; return; }
      res.conflicts.push(r.id);
      if (replaceConflicts) { out[byId[r.id]] = r; res.replaced++; } else res.kept++;
    });
    res.rounds = out;
    return res;
  }
  function conflictsOf(existing, incoming) {
    var byId = {}; existing.forEach(function (r) { byId[r.id] = r; });
    return incoming.filter(function (r) { return byId[r.id] && JSON.stringify(byId[r.id]) !== JSON.stringify(r); });
  }

  // Empty round = no shot entered beyond (at most) a tee yardage on each hole.
  // v219: a score on the 18-hole scale – 18 holes as played, a complete 9 doubled (for averages and Trends)
  function score18(S) { return !S ? null : S.holesDone === 18 ? S.strokes : S.holesDone === 9 && S.holes.length === 9 ? S.strokes * 2 : null; }
  function roundEmpty(r) { return !(r.holes || []).some(function (h) { if (h.so) return h.score > 0 || !!h.finished; /* v242: a score-only hole with a score is data */ var rw = h.rows || []; return rw.length > 1 || rw.some(function (x) { return x.loc && x.loc !== 'tee'; }); }); }
  // Fold empty stub rounds into a real round played the same local day (course copied over if the real one has none).
  // Only rounds with no shots are ever removed, so no data can be lost. Returns { rounds, folded }.
  function foldStubs(list, dayOf, keepId) {
    dayOf = dayOf || function (r) { var d = new Date(r.date); return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); };
    var real = list.filter(function (r) { return !roundEmpty(r); }), drop = [];
    list.forEach(function (st) {
      if (!roundEmpty(st) || st.id === keepId) return;
      var t = real.filter(function (r) { return dayOf(r) === dayOf(st) && (!r.course || !st.course || r.course === st.course) && (!r.player || !st.player || r.player === st.player); })[0];
      if (!t) return;
      if (!t.course && st.course) t.course = st.course;
      if (!t.player && st.player) t.player = st.player;
      drop.push(st.id);
    });
    return { rounds: list.filter(function (r) { return drop.indexOf(r.id) < 0; }), folded: drop };
  }
  // ---- Putt misses ----
  // v104: only putts that START 10 ft or closer count as misses (Scott: "only include putts inside 10 feet").
  // Groups by start distance: under 6 ft; 6 to 10 ft (10 ft itself included). Longer putts are lag putts (see lagStats).
  var PMISS_MAX_FT = 10, LAG_INSIDE_FT = 3;
  var PMISS_GROUPS = [{ id: '6-10', name: '6–10 ft', min: 6, max: 10 }, { id: '0-6', name: 'Under 6 ft', min: 0, max: 6 }];
  function pmissGroup(ft) { ft = Number(ft); if (!(ft > 0) || ft > PMISS_MAX_FT) return null; return ft < 6 ? '0-6' : '6-10'; }
  // v104 lag putts: any putt that starts MORE than 10 ft away. Success = it finished within 3 ft of the hole (3 ft itself counts), holed counts too.
  // endFt = where it finished = the distance of the next putt (feet on the green, yards x 3 off it; 0 when holed) – same as the putt-miss map.
  function lagPutt(ft) { return Number(ft) > PMISS_MAX_FT; }
  function lagGood(p) { return !!p.made || (p.endFt != null && Number(p.endFt) <= LAG_INSIDE_FT); }
  // v105: both stats use only the FIRST putt of each hole (Scott: "I want 1st putt only"), so a tap-in after a lag putt never counts.
  function firstPutt(p) { return !!p && Number(p.n) === 1; }
  function pmissList(list) { return (list || []).filter(function (p) { return firstPutt(p) && pmissGroup(p.ft); }); } // 1st putts from 10 ft and in
  function lagList(list) { return (list || []).filter(function (p) { return firstPutt(p) && lagPutt(p.ft); }); }     // 1st putts from over 10 ft
  function lagStats(list) { // list = putts of any kind; only 1st putts from over 10 ft are used
    var L = lagList(list), ok = L.filter(lagGood).length;
    return { attempts: L.length, inside: ok, outside: L.length - ok, pct: L.length ? 100 * ok / L.length : null,
      made: L.filter(function (p) { return p.made; }).length,
      avgLeaveFt: L.length ? L.reduce(function (t, p) { return t + (p.made ? 0 : Number(p.endFt) || 0); }, 0) / L.length : null };
  }
  // Where a missed putt finished: Short = any short (incl. short left/right); Long = finished long AND more than 3 ft past;
  // otherwise left/right by the entered side (long left/right within 3 ft = Left/Right); straight long within 3 ft = 'nearlong'
  // (a good-speed miss, shown separately, not counted as Long); no direction = 'nodir'.
  function pmissClass(p) {
    var d = p.endDir || '';
    if (/^short/.test(d)) return 'short';
    if (/^long/.test(d)) { if (p.endFt > 3) return 'long'; return /left$/.test(d) ? 'left' : /right$/.test(d) ? 'right' : 'nearlong'; }
    if (d === 'left' || d === 'right') return d;
    return 'nodir';
  }
  // Where a shot that reached the green finished front-to-back: 'pin high' (straight left/right, or within 2 ft), 'long', 'short', or '' (no direction).
  function arrivalDepth(dir, ft) {
    dir = String(dir || '');
    if (!dir) return '';
    if (dir === 'left' || dir === 'right' || Number(ft) <= 2) return 'pin high';
    return /^long/.test(dir) ? 'long' : /^short/.test(dir) ? 'short' : '';
  }
  // Linear ring scale per putt-miss group: ring step and outer ring (ft); shrinks to the data, leftovers beyond the edge get '›'.
  var PMISS_SCALE = { 6: [1, 5], 10: [1, 6] };
  function pmissScale(g, ends) {
    var d = PMISS_SCALE[g.max] || [1, 6], step = d[0], cap = d[1], m = 0;
    (ends || []).forEach(function (f) { if (Number(f) > m) m = Number(f); });
    var max = m ? Math.min(cap, Math.max(step * 3, Math.ceil(m / step) * step)) : cap;
    return { step: step, max: max };
  }
  function pmissStats(list) { // list = putts in one group (made + missed)
    var miss = list.filter(function (p) { return !p.made; }), c = { left: 0, right: 0, short: 0, long: 0, nearlong: 0, nodir: 0 };
    miss.forEach(function (p) { c[pmissClass(p)]++; });
    var pct = function (k) { return miss.length ? 100 * c[k] / miss.length : null; };
    return { attempts: list.length, made: list.length - miss.length, misses: miss.length, counts: c, pct: { left: pct('left'), right: pct('right'), short: pct('short'), long: pct('long'), nearlong: pct('nearlong'), nodir: pct('nodir') },
      avgLeftFt: miss.length ? miss.reduce(function (t, p) { return t + (p.endFt || 0); }, 0) / miss.length : null };
  }
  // v110 Stats page: % of putts made from 10 ft and in. EVERY putt (1st, 2nd, 3rd ...) that starts 10 ft or closer (10 ft itself counts)
  // is one try; made = holed with that putt. Same putt list (summarize().puttList) and 10 ft line as the 1st putts made inside 10 ft stat (Round stats; that one counts 1st putts only).
  function puttsInside10(list) {
    var L = (list || []).filter(function (p) { var f = Number(p.ft); return f > 0 && f <= PMISS_MAX_FT; }), m = L.filter(function (p) { return p.made; }).length;
    return { attempts: L.length, made: m, pct: L.length ? 100 * m / L.length : null };
  }
  // v110 average of per-round values; rounds with no value (null) are skipped; null when nothing to average
  function trendAvg(vals) { var v = (vals || []).filter(function (x) { return x != null && isFinite(x); }); return v.length ? v.reduce(function (t, x) { return t + x; }, 0) / v.length : null; }
  // v110 the last n items of a date-sorted list (0 / null = all)
  function lastN(list, n) { list = list || []; return n ? list.slice(Math.max(0, list.length - n)) : list.slice(); }
  // v125 Stats page: strokes gained by first-putt distance and by short-game lie / distance, per round.
  // Putting: one entry per finished hole with a putt, bucketed by the FIRST putt's distance; sg = all putts on that hole
  //   (so the per-entry average = strokes gained per hole from that first-putt distance); made = holed with the first putt.
  //   Bands: under 5 ft (< 5), 5-10 ft (5 to under 10), 10-25 ft (10 to 25), over 25 ft (> 25).
  // Chipping: exactly the Around the green (ARG) shots – off the green, SHORT_MAX_YD (30) yd or closer, the same cutoff as the
  //   SG totals. By lie: bunker (sand), rough (rough / deep rough), fairway; recovery / hazard lies count only in the distance
  //   bands. By distance: 0-10 yd (10 and in), 10-20 yd (over 10 to 20), 20-30 yd (over 20 to 30). The distance bands add up to ARG.
  // Only finished holes count (like every other stat); layup tee shots are left out.
  var CHIP_MAX_YD = SHORT_MAX_YD;
  var FP_BANDS = [{ id: 'u5', name: 'Under 5 ft', test: function (f) { return f < 5; } }, { id: 'f5', name: '5\u201310 ft', test: function (f) { return f >= 5 && f < 10; } },
    { id: 'f10', name: '10\u201325 ft', test: function (f) { return f >= 10 && f <= 25; } }, { id: 'o25', name: 'Over 25 ft', test: function (f) { return f > 25; } }];
  var CHIP_LIES = [{ id: 'rough', name: 'Rough' }, { id: 'fairway', name: 'Fairway' }]; // v157: greenside bunker shots moved to the Bunker area
  var CHIP_BANDS = [{ id: 'c10', name: '0\u201310 yd', lo: 0, hi: 10 }, { id: 'c20', name: '10\u201320 yd', lo: 10, hi: 20 }, { id: 'c30', name: '20\u201330 yd', lo: 20, hi: 30 }];
  function puttBand(ft) { for (var i = 0; i < FP_BANDS.length; i++) if (FP_BANDS[i].test(ft)) return FP_BANDS[i].id; return null; }
  function chipLie(lie) { return lie === 'sand' ? 'sand' : lie === 'rough' || lie === 'deep' ? 'rough' : lie === 'fairway' ? 'fairway' : null; }
  function chipBand(yd) { if (!(yd >= 0) || yd > CHIP_MAX_YD) return null; for (var i = 0; i < CHIP_BANDS.length; i++) if (yd <= CHIP_BANDS[i].hi) return CHIP_BANDS[i].id; return null; }
  function isChip(r) { return !!r && r.cat === 'short'; }
  // S = summarize(round, baseline) -> { putt: { u5: { n, sg, made } ... }, chipLie: { sand: { n, sg } ... }, chipDist: { c10: { n, sg } ... } }
  function statBuckets(S) {
    var o = { putt: {}, chipLie: {}, chipDist: {}, bunker: { n: 0, sg: 0, tries: 0, saves: 0, outN: 0, leaveN: 0, leaveFt: 0 } };
    FP_BANDS.forEach(function (b) { o.putt[b.id] = { n: 0, sg: 0, made: 0 }; });
    CHIP_LIES.forEach(function (b) { o.chipLie[b.id] = { n: 0, sg: 0 }; }); CHIP_BANDS.forEach(function (b) { o.chipDist[b.id] = { n: 0, sg: 0 }; });
    ((S && S.holes) || []).forEach(function (a) {
      if (!a || !a.done) return;
      var putts = a.shots.filter(function (r) { return r.start.lie === 'green'; });
      if (putts.length) { var B = o.putt[puttBand(putts[0].start.dist)]; if (B) { B.n++; B.sg += putts.reduce(function (t, r) { return t + r.sg; }, 0); if (putts[0].end.lie === 'holed') B.made++; } }
      // v157 bunker: every greenside bunker shot; a sand save = from the hole's first greenside bunker shot, in the hole within 2 strokes
      var bk = o.bunker, firstB = -1;
      a.shots.forEach(function (r, k) { if (r.cat !== 'bunker') return; bk.n++; bk.sg += r.sg; if (firstB < 0) firstB = k;
        if (r.end.lie !== 'sand' || r.penStrokes) bk.outN++;
        if (r.end.lie === 'green' || r.end.lie === 'holed') { bk.leaveN++; bk.leaveFt += r.end.lie === 'holed' ? 0 : Number(r.end.dist) || 0; } });
      if (firstB >= 0) { bk.tries++; if (a.shots.length - firstB <= 2 && !a.shots.slice(firstB).some(function (r) { return r.penStrokes > 0; })) bk.saves++; }
      a.shots.forEach(function (r) { if (r.layup || !isChip(r)) return;
        var L = o.chipLie[chipLie(r.start.lie)], D = o.chipDist[chipBand(r.start.dist)];
        if (L) { L.n++; L.sg += r.sg; } if (D) { D.n++; D.sg += r.sg; } });
    });
    return o;
  }
  // v126 Stats > Putting > Putt misses: FIRST putts only (like the SG by first-putt distance graph), in the same bands (FP_BANDS).
  // A missed putt's direction = the direction entered on the next row ("Shot n ended…": where the putt finished vs the hole,
  // the same 8 choices as the shot-entry screen, Short = toward you). list = puttList entries; band = 'all' or an FP_BANDS id.
  // Returns putts, made, misses, nodir (misses with no direction – counted, not drawn), counts / pct per direction
  // (pct = share of the misses WITH a direction, so the 8 zones add up to 100%), madePct, side (left / right / short / long totals) and top.
  function puttMissGrid(list, band) {
    var L = (list || []).filter(function (p) { return firstPutt(p) && Number(p.ft) > 0 && (!band || band === 'all' || puttBand(Number(p.ft)) === band); });
    var c = {}, nodir = 0, made = 0; DIR8.forEach(function (d) { c[d] = 0; });
    L.forEach(function (p) { if (p.made) { made++; return; } var d = normDir(p.endDir); if (d) c[d]++; else nodir++; });
    var miss = L.length - made, withDir = miss - nodir, pct = {}, top = null;
    DIR8.forEach(function (d) { pct[d] = withDir ? 100 * c[d] / withDir : null; if (c[d] && (!top || c[d] > c[top])) top = d; });
    var sum = function (re) { return DIR8.filter(function (d) { return re.test(d); }).reduce(function (t, d) { return t + c[d]; }, 0); };
    // v127 avg 2nd putt: the length of the next putt after a missed 1st putt = where the 1st putt finished (endFt), only when it stayed on the green
    var sec = L.filter(function (p) { return !p.made && p.endLie === 'green' && Number(p.endFt) > 0; }), secFt = sec.reduce(function (t, p) { return t + Number(p.endFt); }, 0);
    return { putts: L.length, made: made, misses: miss, nodir: nodir, withDir: withDir, counts: c, pct: pct, madePct: L.length ? 100 * made / L.length : null, top: top,
      second: { n: sec.length, avg: sec.length ? secFt / sec.length : null },
      side: { left: sum(/left$/), right: sum(/right$/), short: sum(/^short/), long: sum(/^long/) } };
  }
  // v126 Stats PDF name, same family as the round reports: Golf-Stats-2026-11-01-All-rounds-Scott.pdf
  function statsFileName(player, range, dateISO) {
    var d = dateISO ? new Date(dateISO) : new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return ['Golf-Stats', d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()), fileWord(range), fileWord(player)].filter(Boolean).join('-') + '.pdf';
  }
  // weighted strokes gained per entry over several rounds' buckets (null when there are none)
  function bucketAvg(list) { var n = 0, sg = 0; (list || []).forEach(function (b) { if (b && b.n) { n += b.n; sg += b.sg; } }); return n ? sg / n : null; }
  var api = { T5_RULES: T5_RULES, T5_EASY_YD: T5_EASY_YD, tiger5Hole: tiger5Hole, tiger5: tiger5, slug: slug, score18: score18, puttMissGrid: puttMissGrid, statsFileName: statsFileName, CHIP_MAX_YD: CHIP_MAX_YD, BUNKER_MAX_YD: BUNKER_MAX_YD, BUNKER_BUCKET: BUNKER_BUCKET, CHIP_LIES: CHIP_LIES, CHIP_BANDS: CHIP_BANDS, FP_BANDS: FP_BANDS, puttBand: puttBand, chipLie: chipLie, chipBand: chipBand, statBuckets: statBuckets, bucketAvg: bucketAvg, PMISS_GROUPS: PMISS_GROUPS, puttsInside10: puttsInside10, trendAvg: trendAvg, lastN: lastN, PMISS_MAX_FT: PMISS_MAX_FT, LAG_INSIDE_FT: LAG_INSIDE_FT, lagPutt: lagPutt, lagGood: lagGood, lagStats: lagStats, firstPutt: firstPutt, pmissList: pmissList, lagList: lagList, pmissGroup: pmissGroup, pmissClass: pmissClass, pmissStats: pmissStats, pmissScale: pmissScale, CLUBS: CLUBS, arrivalDepth: arrivalDepth, roundEmpty: roundEmpty, foldStubs: foldStubs, pdfSafe: pdfSafe, reportFileName: reportFileName, pinSegments: pinSegments, REPORT_GROUPS: REPORT_GROUPS, reportGroup: reportGroup, SHORT_MAX_YD: SHORT_MAX_YD, SHORT_BUCKET: SHORT_BUCKET, APPR_BUCKETS: APPR_BUCKETS, apprBucket: apprBucket, proxAfterFt: proxAfterFt, puttKind: puttKind, threePutts: threePutts, puttScale: puttScale, puttRadius: puttRadius, puttPlace: puttPlace, PUTT_BANDS: PUTT_BANDS, puttGroup: puttGroup, puttStats: puttStats, makeBackup: makeBackup, parseBackup: parseBackup, mergeRounds: mergeRounds, conflictsOf: conflictsOf, PROX_LIES: PROX_LIES, lieGroup: lieGroup, proxByLie: proxByLie, proxWarnings: proxWarnings, PROX_BUCKETS: PROX_BUCKETS, inBucket: inBucket, roundYd: roundYd, proxStats: proxStats, reachedGreen: reachedGreen, PIN_GRID: PIN_GRID, PIN_NAME: PIN_NAME, normPin: normPin, DIR8: DIR8, DIR_NAME: DIR_NAME, DIR_ANGLE: DIR_ANGLE, normDir: normDir, expected: expected, expectedPGA: expectedPGA, BASELINES: BASELINES, baseline: function (id) { return BL[id] || BL.pga; },
    CALIB_ROUND: CALIB_ROUND, catLoss: catLoss, analyzeHole: analyzeHole, summarize: summarize,
    rowsToShots: rowsToShots, shotsToRows: shotsToRows, migrateV2Rows: migrateV2Rows, v1ToRows: v1ToRows, holeYards: holeYards,
    rowUnit: rowUnit, isHoled: isHoled, isRetee: isRetee, holedKind: holedKind, lieOf: lieOf, distOf: distOf, rowStrokes: rowStrokes, isPenalty: isPenalty,
    YARDS: YARDS, OFF_GREEN: OFF_GREEN, FEET: FEET, PUTTS: PUTTS,
    // v150: the ONE place the app version lives – must equal the sw.js cache name ('golf-sg-' + VERSION). It sits in a cached file,
    // so Settings shows the version of the code actually running (config.js is network-first and could run ahead).
    LONG_PAST_MAX_YD: LONG_PAST_MAX_YD, effectiveDir: effectiveDir, longPastLoc: longPastLoc, VERSION: 'v287' };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SG = api;
})(this);

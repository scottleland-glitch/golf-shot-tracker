// v382 (Scott) Game changes: a dated marker for a major change in a player's game (left-hand low, a new driver, a new coach), and what the numbers did
// before and after it. A lesson logged as a "big change" counts as one too. Pure – no DOM; app.js draws and saves.
(function (root) {
  'use strict';
  var KEY = 'golfsg.changes.v1', MAX_BEFORE = 10, EARLY = 5; // up to 10 rounds before; under 5 rounds after it's still early
  var AREAS = [ // what the form offers → My Game spokes
    { k: 'putt', name: 'Putting', spokes: ['lag', 'short'] }, { k: 'chip', name: 'Chipping', spokes: ['chip'] }, { k: 'bunker', name: 'Bunker', spokes: ['bunker'] },
    { k: 'wedges', name: 'Wedges', spokes: ['wedges'] }, { k: 'irons', name: 'Irons', spokes: ['irons'] }, { k: 'drive', name: 'Driving', spokes: ['drive'] }];
  var OK = {}; AREAS.forEach(function (a) { OK[a.k] = 1; });
  function dayStart(iso) { var p = String(iso || '').slice(0, 10).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).getTime(); } // that day's rounds count as after
  function valid(list) {
    var seen = {}; return (Array.isArray(list) ? list : []).filter(function (e) { if (!e || typeof e.id !== 'string' || !e.id || seen[e.id] || !/^\d{4}-\d\d-\d\d/.test(e.date || '') || !String(e.what || '').trim()) return false; seen[e.id] = 1; return true; })
      .map(function (e) { return { id: e.id, date: String(e.date).slice(0, 10), player: String(e.player || ''), what: String(e.what).trim().slice(0, 30), areas: (Array.isArray(e.areas) ? e.areas : []).filter(function (k) { return OK[k]; }) }; });
  }
  function spokesOf(c) { var o = []; AREAS.forEach(function (a) { if (c.areas.indexOf(a.k) >= 0) o = o.concat(a.spokes); }); return o; }
  // the player's changes, oldest first, with the lessons logged as a big change
  function list(own, logs) {
    var out = valid(own).map(function (c) { return { id: c.id, t: dayStart(c.date), date: c.date, what: c.what, areas: c.areas, spokes: spokesOf(c) }; }), L = {};
    (logs || []).forEach(function (e) { if (e.kind !== 'lesson' || e.change !== 'big') return; var id = 'L' + (e.lesson || e.id), c = L[id]; if (!c) { c = L[id] = { id: id, t: dayStart(e.date), date: String(e.date).slice(0, 10), what: e.what || 'Big change', areas: [], spokes: [], lesson: true }; out.push(c); }
      if (c.spokes.indexOf(e.spoke) < 0) c.spokes.push(e.spoke); });
    return out.sort(function (a, b) { return a.t - b.t; });
  }
  // the ones that belong on a chart: spokes = that chart's part of the game, null = the whole game (every change)
  // two on the same day share one flag
  function forSpokes(L, spokes) {
    var out = []; (L || []).forEach(function (c) { if (spokes && !c.spokes.some(function (k) { return spokes.indexOf(k) >= 0; })) return; var p = out[out.length - 1];
      if (p && p.t === c.t) { if (p.what.toLowerCase() !== c.what.toLowerCase()) p.what += ' + ' + c.what; return; } out.push({ id: c.id, t: c.t, date: c.date, what: c.what, spokes: c.spokes, lesson: c.lesson }); }); return out;
  }
  // which names fit: the newest first, skipping one that would run into a name already placed. xs = x of each flag (null = off the chart)
  function labels(xs, gap) { var on = {}, last = Infinity; for (var i = xs.length - 1; i >= 0; i--) { if (xs[i] == null || last - xs[i] < gap) continue; on[i] = 1; last = xs[i]; } return on; }
  function merge(have, more) { var L = valid(have), ids = {}, n = 0; L.forEach(function (c) { ids[c.id] = 1; }); valid(more).forEach(function (c) { if (!ids[c.id]) { L.push(c); n++; } }); return { list: L, added: n }; }
  function mean(a) { return a.length ? a.reduce(function (s, x) { return s + x; }, 0) / a.length : null; }
  // pts [{ t, v }] oldest first → the average before and after change i of L (each side stops at the next change on the same chart)
  function effect(pts, L, i) {
    var c = L[i], lo = i ? L[i - 1].t : -Infinity, hi = i + 1 < L.length ? L[i + 1].t : Infinity, V = pts.filter(function (p) { return p.v != null && !p.base; });
    var B = V.filter(function (p) { return p.t < c.t && p.t >= lo; }).slice(-MAX_BEFORE), A = V.filter(function (p) { return p.t >= c.t && p.t < hi; }), b = mean(B.map(function (p) { return p.v; })), a = mean(A.map(function (p) { return p.v; }));
    // the same as before unless it moved by more than half of the usual round-to-round swing (the swing inside each side, so the jump itself doesn't count)
    var dev = B.map(function (p) { return (p.v - b) * (p.v - b); }).concat(A.map(function (p) { return (p.v - a) * (p.v - a); })), sd = dev.length > 2 ? Math.sqrt(dev.reduce(function (s, x) { return s + x; }, 0) / (dev.length - 2)) : 0;
    return { nb: B.length, na: A.length, before: b, after: a, d: a == null || b == null ? null : a - b, steady: a == null || b == null || Math.abs(a - b) < 0.5 * sd, early: A.length < EARLY, t0: B.length ? B[0].t : null, t1: A.length ? A[A.length - 1].t : null };
  }
  var api = { KEY: KEY, AREAS: AREAS, EARLY: EARLY, valid: valid, list: list, forSpokes: forSpokes, labels: labels, merge: merge, effect: effect, dayStart: dayStart };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CHANGES = api;
})(typeof self !== 'undefined' ? self : this);

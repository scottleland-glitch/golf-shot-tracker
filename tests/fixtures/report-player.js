// v352: a made-up player for the report tests – rounds with every shot (directions, putt reads, watch tempo), practice with drills and a
// lesson, short game tests. Seeded, so every run is the same. opt: { now, rounds, player, baseline }
(function (root) {
  const PAR = [4, 5, 3, 4, 4, 3, 4, 5, 4, 4, 4, 3, 5, 4, 4, 3, 5, 4], LEN = [372, 498, 156, 402, 388, 171, 341, 512, 396, 410, 365, 148, 521, 352, 418, 182, 505, 391], DAY = 864e5;
  function make(opt) {
    opt = opt || {}; const now = opt.now || Date.now(), who = opt.player || 'Alex', n = opt.rounds == null ? 16 : opt.rounds; let seed = opt.seed || 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, pick = a => a[Math.floor(rnd() * a.length)];
    const R = (d, loc, dir, x) => Object.assign({ dist: Math.max(1, Math.round(d)), loc, dir: dir || '', pen: false }, x || {});
    const hole = (par, yds, late) => { // late = the last month: better chipping, worse downhill speed
      const rows = [R(yds, 'tee', '', par > 3 ? { club: 'Dr' } : {})]; let left = yds, lie = 'tee';
      if (par > 3) { const hit = 225 + rnd() * 45, fw = rnd() < 0.6; left -= hit; lie = fw ? 'fairway' : 'rough'; rows.push(R(left, lie, fw ? '' : rnd() < 0.72 ? 'right' : 'left')); }
      if (par === 5 && left > 215) { left = 35 + rnd() * 85; rows.push(R(left, 'fairway', '')); }
      const gir = rnd() < (left > 170 ? 0.42 : left > 120 ? 0.58 : 0.8); let first, dir;
      if (gir) { first = 6 + rnd() * (left / 5); dir = pick(['short', 'shortleft', 'long', 'left', 'right', 'shortright']); }
      else { rows.push(R(5 + rnd() * 20, rnd() < 0.2 ? 'bunker' : pick(['rough', 'fairway']), rnd() < 0.62 ? pick(['short', 'shortright']) : pick(['long', 'left', 'right']))); first = late ? 2 + rnd() * 7 : 4 + rnd() * 14; dir = pick(['short', 'long', 'left']); }
      let ft = first, d = dir;
      for (let k = 0; k < 4; k++) {
        const sl = pick(['up', 'flat', 'down']), br = pick(['l', 's', 'r']), x = { rd: sl + '-' + br }, rr = 1.9 + rnd() * 0.5; if (late) x.tp = { b: 0.62 + rnd() * 0.06, f: (0.62 + rnd() * 0.06) / rr, r: rr, sz: 10, src: 'impact' }; else if (opt.tempo !== false) x.tp = { b: 0.74, f: 0.31, r: 2.4, sz: 10, src: 'impact' };
        const make1 = ft < 3.5 ? 0.97 : ft < 8 ? 0.62 : ft < 15 ? 0.26 : ft < 30 ? 0.08 : 0.02; rows.push(R(ft, 'green', d, x)); if (rnd() < make1 || k === 3) { rows[rows.length - 1].loc = 'holed'; break; }
        const far = sl === 'down' ? (late ? 2 + ft / 9 : 1 + ft / 18) : sl === 'up' ? -(0.6 + rnd()) : (rnd() - 0.4) * 2.4; d = far < -0.5 ? 'short' : far > 0.5 ? 'long' : pick(['left', 'right']); ft = Math.max(1, Math.abs(far) * (0.7 + rnd() * 0.6)); }
      return { par, yards: yds, pin: 'center', finished: true, rows }; };
    const rounds = []; for (let i = 0; i < n; i++) { const t = now - (3 + i * 6) * DAY; rounds.push({ v: 3, dv: 2, id: 'rp' + i, date: new Date(t).toISOString(), course: i % 3 === 1 ? 'Red Mesa' : 'Juniper Hills', tee: 'Blue', baseline: opt.baseline || 'scm', player: who, play: i % 3 === 1 ? 'tournament' : 'practice', holes: PAR.map((p, h) => hole(p, LEN[h], i < 5)) }); }
    const logs = []; let id = 0; const log = (d, spoke, min, x) => logs.push(Object.assign({ id: 'lp' + (id++), date: new Date(now - d * DAY).toISOString(), player: who, spoke, focus: '', min }, x || {}));
    for (let d = 1; d < 80; d += 2) { log(d, pick(['drive', 'irons', 'irons', 'chip', 'chip', 'wedges']), pick([30, 45, 60])); if (d % 8 === 1) log(d, pick(['lag', 'short']), 15); }
    log(5, 'short', 15, { drill: 'gate', lv: 2, score: 7 }); log(12, 'short', 15, { drill: 'gate', lv: 2, score: 5 }); log(6, 'lag', 15, { drill: 'nine', lv: 1, score: 6 });
    log(17, 'chip', 60, { kind: 'lesson', change: 'tune', lesson: 'L-1', coach: 'Pat', focus: 'Lesson' });
    return { who, rounds, logs, hole };
  }
  function tests(T, who, now) { // three finished short game tests; the newest is better at chipping and worse at lag putts
    const mk = (id, d, q) => { const t = T.blank(id, new Date(now - d * DAY).toISOString(), who, 'scm'), zone = (i, a) => (i % 5 < a ? { zone: 'in' } : { zone: i % 2 ? 'mid' : 'out', dir: 'long' });
      T.STATIONS.forEach(st => { t.shots[st.id] = st.shots.map((sp, i) => st.kind === 'lag' ? zone(i, q.lag) : st.kind === 'ladder' ? { n: 5 + i } : st.kind === 'updown' ? { n: q.ud } : st.kind === 'compass' ? (i % 3 ? { made: true } : { made: false, miss: 'low' }) : st.kind === 'bunker' ? { ft: q.bk + i } : st.kind === 'wedge' ? { ft: 14 + (i % 4) * 3, dir: 'short' } : zone(i, q.chip)); }); t.done = true; return t; };
    return [mk('t1', 70, { lag: 3, ud: 4, bk: 12, chip: 2 }), mk('t2', 40, { lag: 3, ud: 4, bk: 12, chip: 2 }), mk('t3', 8, { lag: 1, ud: 6, bk: 7, chip: 4 })]; }
  const api = { make, tests, PAR }; if (typeof module !== 'undefined') module.exports = api; else root.REPORT_PLAYER = api;
})(this);

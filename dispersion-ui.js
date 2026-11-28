// v245 (Scott) Sim dispersion: the screens and the animation (the maths is in dispersion.js).
// DISPUI.ui(env) -> { html(), act(act, v, button), mount() }
// env (from app.js): SG, view, sessions(), saveSessions(list), players(), me(), same(a, b), baselineOf(who), render(), toast(msg), tourFt(who, yd)
// v246: optional env.readOnly() (a coach looking at an athlete: no import / enter / delete) and env.embed (the coach website: no phone top bar)
(function (root) {
  'use strict';
  var D = root.DISP; if (!D) return;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function dLong(iso) { var d = new Date(iso); return MONTHS[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear(); }
  function sgTxt(v) { return v == null ? '–' : Math.abs(v) < 0.005 ? '0.00' : (v > 0 ? '+' : '−') + Math.abs(v).toFixed(2); }
  function yd1(v) { return Math.abs(v) < 0.5 ? '0' : String(Math.round(Math.abs(v))); }
  var FACTORS = [{ k: 'sim', name: 'Sim', f: 1 }, { k: 'p15', name: '+15%', f: 1.15 }, { k: 'p30', name: '+30%', f: 1.3 }, { k: 'tour', name: 'Tourney' }];
  var OPTK = 'golfsg.simopts.v1';
  function opts() { try { var o = JSON.parse(localStorage.getItem(OPTK) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function setOpt(k, v) { var o = opts(); o[k] = v; try { localStorage.setItem(OPTK, JSON.stringify(o)); } catch (e) {} }

  D.ui = function (env) {
    var SG = env.SG, view = env.view, cache = { key: '', A: null }, anim = null, rafId = 0, gen = 0, gAnim = null, gRaf = 0, gGen = 0;
    var fs = null, fsY = 0; // v259 (Scott): 'top' | 'green' = that picture is playing full screen
    function S() { if (!view.disp) view.disp = { mode: 'view', pin: 'center' }; var s = view.disp, names = env.players(), me = env.me();
      // v255 (Scott: a coach looking at an athlete saw "No finished rounds yet"): the player must be one of the names on this page – the athlete, not the phone's owner
      if (!s.who || names.indexOf(s.who) < 0) s.who = (names.indexOf(me) >= 0 ? me : names[0]) || me || ''; return s; }
    function mine(who) { return env.sessions().filter(function (x) { return env.same(x.player || env.me(), who); }); }
    // v247: sim = by club (env changes how far a club goes), rounds = by distance (club isn't always entered)
    function src() { var v = opts().src; return env.rounds && (v === 'rounds' || v === 'pins') ? v : 'sim'; } // v249: sim (by club) | rounds (by distance) | pins (by pin location)
    function factorOf(s, P, yd) {
      var k = opts().factor || 'sim', F = FACTORS.filter(function (x) { return x.k === k; })[0] || FACTORS[0];
      if (F.k !== 'tour') return { k: F.k, f: F.f };
      var f = D.courseFactor(env.tourFt(s.who, yd), P, yd, SG, env.baselineOf(s.who));
      return f ? { k: 'tour', f: f } : { k: 'sim', f: 1, noTour: true };
    }
    var rcache = { key: '', P: null }, bcache = { key: '', B: null }, pcache = { key: '', B: null };
    // v247 where the Approach strategy green aims the pattern: the flag, the most greens, or the fewest strokes
    function aimMode() { var m = S().aim; return m === 'gir' || m === 'sg' ? m : 'flag'; }
    function raimMode() { var m = S().raim; return m === 'gir' || m === 'sg' ? m : 'flag'; } // v262 Pin location aim: Actual (default) / Most greens / Best SG
    var RAIMS = [['flag', 'Actual'], ['gir', 'Most greens'], ['sg', 'Best SG']];
    function pgAim(A) { var pin = D.pinOf(A.pin), m = raimMode(), B = A.pg && A.pg.B; if (m === 'flag' || !B) return { x: pin.x, y: pin.y }; var b = m === 'gir' ? B.gir : B; return { x: b.aim.x, y: b.aim.y }; }
    function aimOf(pin, m) { return m === 'gir' ? pin.best.gir.aim : m === 'sg' ? pin.best.aim : { x: pin.x, y: pin.y }; }
    function aimRes(pin, m) { var b = pin.best; return m === 'gir' ? { sg: b.gir.sg, greenPct: b.gir.greenPct, medFt: b.gir.medFt } : m === 'sg' ? { sg: b.sg, greenPct: b.res.greenPct, medFt: b.res.medFt } : { sg: pin.sg, greenPct: pin.greenPct, medFt: pin.medFt }; }
    // v263: tournaments = tournament rounds on back-to-back days (or the same day), newest first: { ids, name, when, n, holes }
    function rDay(r) { var t = Date.parse(r.date); return isNaN(t) ? null : Math.floor((t - new Date(t).getTimezoneOffset() * 6e4) / 864e5); }
    function rEvents(R) {
      var T = (R || []).filter(function (r) { return r && r.play === 'tournament' && rDay(r) != null; }).sort(function (a, b) { return rDay(a) - rDay(b) || String(a.date).localeCompare(String(b.date)); }), E = [], cur = null;
      T.forEach(function (r) { var d = rDay(r); if (cur && d - cur.last <= 1) { cur.R.push(r); cur.last = d; } else { cur = { R: [r], last: d }; E.push(cur); } });
      return E.reverse().map(function (e) { var cs = [], holes = 0; e.R.forEach(function (r) { var c = r.course || 'Tournament'; if (cs.indexOf(c) < 0) cs.push(c); holes += (r.holes || []).length; });
        var d0 = new Date(e.R[0].date), d1 = new Date(e.R[e.R.length - 1].date), md = function (d) { return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };
        return { ids: e.R.map(function (r) { return r.id; }), name: cs.join(' / '), when: md(d0) + (rDay(e.R[0]) === rDay(e.R[e.R.length - 1]) ? '' : '–' + (d0.getMonth() === d1.getMonth() ? d1.getDate() : md(d1))), n: e.R.length, holes: holes }; }); }
    function pickHTML(d) {
      var on = {}; (d.sel || []).forEach(function (id) { on[id] = 1; }); var same = function (ids) { return ids.length === d.sel.length && ids.every(function (id) { return on[id]; }); };
      var R = d.R0.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }), all = !!d.s.rpickAll, Rs = all ? R : R.slice(0, 12);
      var h = '<div class="frostcard bzcard dsppick" id="dsppick">';
      // v277 (Scott: "this menu needs to collapse after I choose a tournament"): folded = one line saying what is picked, with Change
      if (!d.s.rpickOpen) { var ev = d.EV.filter(function (e) { return same(e.ids); })[0], pk = R.filter(function (r) { return on[r.id]; }), md = function (r) { return new Date(r.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };
        return '<div class="frostcard bzcard dsppick dsppickc" id="dsppick"><button type="button" class="dsppicksum" data-act="dsprpick" aria-expanded="false"><span>' +
          (ev ? '<b>🏆 ' + esc(ev.name) + '</b><small>' + esc(ev.when) + ' · ' + ev.n + ' round' + (ev.n === 1 ? '' : 's') + ' · ' + ev.holes + ' holes</small>'
            : '<b>' + pk.length + ' round' + (pk.length === 1 ? '' : 's') + ' picked</b><small>' + esc(pk.slice(0, 4).map(md).join(', ') + (pk.length > 4 ? ' +' + (pk.length - 4) : '')) + '</small>') +
          '</span><em>Change</em></button></div>'; }
      h += '<div class="dsppickhd"><span>Pick a tournament or rounds</span><button type="button" class="dsppickdone" data-act="dsprpick" aria-expanded="true">Done</button></div>';
      if (d.EV.length) h += '<h4 class="dsph4">Tournaments</h4><div class="dspevs">' + d.EV.map(function (e, i) { var o = same(e.ids);
        return '<button type="button" class="dspev' + (o ? ' sel' : '') + '" data-act="dsprev" data-v="' + i + '" aria-pressed="' + o + '"><b>🏆 ' + esc(e.name) + '</b><span>' + esc(e.when) + ' · ' + e.n + ' round' + (e.n === 1 ? '' : 's') + ' · ' + e.holes + ' holes</span></button>'; }).join('') + '</div>';
      h += '<h4 class="dsph4">Rounds · ' + d.sel.length + ' picked</h4><div class="dsprds">' + Rs.map(function (r) { var o = !!on[r.id], dt = new Date(r.date);
        return '<button type="button" class="dsprd' + (o ? ' sel' : '') + '" data-act="dsprrd" data-v="' + esc(r.id) + '" aria-pressed="' + o + '"><i>' + (o ? '✓' : '') + '</i><b>' + esc(dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })) + '</b><span>' + esc(r.course || 'Round') + (r.play === 'tournament' ? ' 🏆' : '') + '</span></button>'; }).join('') + '</div>' +
        (R.length > 12 ? '<button type="button" class="txt dspmore" data-act="dsprall">' + (all ? 'Fewer' : 'All ' + R.length + ' rounds') + '</button>' : '');
      return h + '</div>';
    }
    function data() {
      var s = S(), list = mine(s.who), mode = opts().mode === 'total' ? 'total' : 'carry', bl = SG.baseline(env.baselineOf(s.who)).id, blName = SG.baseline(bl).name;
      var SRC = src(); if (SRC !== 'sim') {
        var play = opts().play === 'tournament' || opts().play === 'pick' ? opts().play : 'all', R0 = env.rounds(s.who) || [], R = R0, EV = rEvents(R0), sel = null;
        if (play === 'pick') { // v263 (Scott): choose the rounds – a whole tournament (e.g. a 54-hole event) in one tap, or any rounds
          var ids = {}; R0.forEach(function (r) { ids[r.id] = 1; }); sel = (s.rsel || []).filter(function (id) { return ids[id]; });
          if (!sel.length) { var lr = R0.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); })[0]; sel = EV.length ? EV[0].ids.slice() : lr ? [lr.id] : []; }
          s.rsel = sel; var on = {}; sel.forEach(function (id) { on[id] = 1; }); R = R0.filter(function (r) { return on[r.id]; }); }
        var rk = [s.who, play, bl, R.length, R.map(function (r) { return r.id + (r.updated || ''); }).join(',')].join('|');
        if (rcache.key !== rk) { rcache.key = rk; rcache.P = D.roundPoints(R, { play: play === 'pick' ? 'all' : play, SG: SG, bl: bl }); }
        var P = rcache.P, B = D.roundBuckets(P);
        if (!s.ryd || !B.some(function (b) { return b.yd === s.ryd; })) { var okR = B.filter(function (b) { return b.n >= 3; }); s.ryd = (okR.filter(function (b) { return b.yd === 150; })[0] || okR.sort(function (a, b) { return b.n - a.n; })[0] || B[0] || {}).yd || null; }
        var grid = D.roundPinGrid(P), byPin = SRC === 'pins';
        if (byPin && (!s.rpin || !grid[s.rpin] || !grid[s.rpin].n)) s.rpin = (D.PINS.map(function (p) { return p.k; }).filter(function (k) { return grid[k].n; }).sort(function (a, b) { return grid[b].n - grid[a].n; })[0]) || null; // most-played pin first
        var A = byPin ? (s.rpin ? D.analyseRoundPin(P, s.rpin) : null) : s.ryd ? D.analyseRounds(P, s.ryd, P.noDir[s.ryd]) : null;
        // v277 (Scott: "it snaps the map closed"): a distance with 1–2 approaches keeps the map – its balls are drawn, no ring, and a note says 3+ are needed for the numbers
        if (!byPin && A && !A.ok && A.n) { var Lf = P.filter(function (p) { return p.yd === s.ryd; });
          A = { n: Lf.length, ok: true, few: true, rounds: true, raw: Lf, show: Lf, ell: null, yd: s.ryd, noDir: A.noDir, onPct: 100 * Lf.filter(function (p) { return p.on; }).length / Lf.length,
            medFt: D.median(Lf.map(function (p) { return p.ft; })), sg: Lf.reduce(function (t, p) { return t + (p.sg || 0); }, 0) / Lf.length }; }
        if (byPin && A && A.ok) { var bk = rk + '|' + s.rpin; if (bcache.key !== bk) { bcache.key = bk; bcache.B = D.roundPinBest(A, s.rpin, SG, bl); } A.best = bcache.B;
          // v262 (Scott): Aim for whatever groups are shown – the shots shown are the pattern; Most greens and Best SG are worked out for them
          var vis = pgVis(), L = A.show.filter(function (p) { return vis[p.g]; }), pk = bk + '|' + vis.join(''); if (pcache.key !== pk) { pcache.key = pk;
            var ft = L.map(function (p) { return p.ft; }).filter(function (v) { return v != null; }).sort(function (a, b) { return a - b; });
            var sub = { ok: true, show: L, sg: L.reduce(function (t, p) { return t + (p.sg || 0); }, 0) / Math.max(1, L.length), onPct: 100 * L.filter(function (p) { return p.on; }).length / Math.max(1, L.length), medFt: ft.length ? ft[Math.floor(ft.length / 2)] : 0 };
            pcache.B = L.length >= D.ROUND_BEST_MIN ? D.roundPinBest(sub, s.rpin, SG, bl) : null; pcache.n = L.length; pcache.sub = sub; }
          A.pg = { B: pcache.B, n: pcache.n, sub: pcache.sub }; } // v259 best aim from real finishes
        return { s: s, src: SRC, grid: grid, list: list, B: B, P: P, play: play, nRounds: R.length, A: A, byPin: byPin, bl: bl, blName: blName, R0: R0, EV: EV, sel: sel };
      }
      var C = D.clubs(list);
      if (!s.club || !C.some(function (c) { return c.key === s.club; })) { var ok = C.filter(function (c) { return c.n >= D.MIN_SHOTS; }); s.club = ((ok.length ? ok : C).slice().sort(function (a, b) { return Math.abs(a.target - 150) - Math.abs(b.target - 150); })[0] || {}).key || null; }
      if (!s.club) return { s: s, src: 'sim', list: list, C: C, A: null, B: C };
      var c = C.filter(function (x) { return x.key === s.club; })[0], yd = Math.round(c.target), F = factorOf(s, D.clubPoints(list, s.club, mode), yd);
      s.yd = yd; // the page's yardage = this club's target
      var key = [s.who, s.club, mode, F.f, bl, list.length, list.reduce(function (t, x) { return t + x.shots.length; }, 0), list.map(function (x) { return x.id; }).join(',')].join('|');
      if (cache.key !== key) { cache.key = key; cache.A = D.analyseClub(list, s.club, { mode: mode, factor: F.f, SG: SG, bl: bl }); }
      return { s: s, src: 'sim', list: list, C: C, B: C, c: c, A: cache.A, F: F, mode: mode, bl: bl, blName: blName };
    }
    function seg(act, cur, items) { return '<div class="bzseg dspseg" role="group">' + items.map(function (it) { var on = it[0] === cur;
      return '<button class="' + (on ? 'sel' : '') + '" data-act="' + act + '" data-v="' + it[0] + '" aria-pressed="' + on + '"' + (it[2] ? ' disabled' : '') + '>' + it[1] + '</button>'; }).join('') + '</div>'; }
    function ro() { return !!(env.readOnly && env.readOnly()); }
    function top(sub, back) {
      if (env.embed) return '';
      return '<div class="topbar frost">' + (back || (S().from === 'mygame' ? '<button class="txt frostbtn" data-act="mygame">‹ My Game</button>' : '<button class="txt frostbtn" data-act="home">‹ Home</button>')) + '<div class="title"><b>Dispersion</b><span>' + esc(sub) + '</span></div><span class="tbspace"></span></div>';
    }

    // ---------- main page ----------
    function html() {
      var s = S(); if (ro()) s.mode = 'view'; if (s.mode === 'import') return importHTML(); if (s.mode === 'manual') return manualHTML();
      var d = data(), A = d.A, h = '<div class="frostpage theme-sky bzpage dsppage" id="disp">' + top((d.src !== 'sim' ? 'From your rounds' : 'Sim shots') + ' · ' + (s.who || 'You'));
      if (env.rounds) h += '<div class="dspsrcrow">' + seg('dspsrc', d.src, [['sim', 'Club · sim'], ['rounds', 'Rounds'], ['pins', 'Pin location']]) + '</div>';
      var names = env.players(); if (names.length > 1) h += '<div class="dspwho">' + names.map(function (n) { return '<button class="frostchip' + (env.same(n, s.who) ? ' sel' : '') + '" data-act="dspwho" data-v="' + esc(n) + '">' + esc(n) + '</button>'; }).join('') + '</div>';
      if (d.src !== 'sim') return h + roundsHTML(d) + '</div>';
      if (!d.B.length) {
        if (ro()) return h + '<div class="frostcard bzcard dspempty" id="dspempty"><h3 class="bzh">Shot pattern</h3><p>No sim shots shared yet. They show here once the player adds a launch monitor session under My Game › Dispersion.</p></div></div>';
        return h + '<div class="frostcard bzcard dspempty" id="dspempty"><h3 class="bzh">Your shot pattern</h3><p>Hit 10–20 balls with one club at one target on a launch monitor, then bring the shots in here. ' +
          'You get where your balls land around the flag, played to 9 pin positions, and the strokes gained for each pin.</p>' + addBtns() + '</div>' + sessionsHTML(d) + '</div>';
      }
      h += '<div class="dspyds" id="dspyds" role="group" aria-label="Club">' + d.C.map(function (c) { var on = c.key === s.club;
        return '<button class="dspyd dspclub' + (on ? ' sel' : '') + (c.n < D.MIN_SHOTS ? ' few' : '') + '" data-act="dspclub" data-v="' + esc(c.key) + '" aria-pressed="' + on + '"><b>' + esc(c.club) + '</b><span>' + Math.round(c.target) + ' yd · ' + c.n + '</span></button>'; }).join('') + '</div>';
      if (!A || !A.ok) {
        h += '<div class="frostcard bzcard dspfew" id="dspfew"><p>' + (A ? A.n : 0) + ' shot' + ((A && A.n) === 1 ? '' : 's') + ' with ' + esc(d.c.club) + '. Add ' + (D.MIN_SHOTS - (A ? A.n : 0)) + ' more to draw your pattern (' + D.MIN_SHOTS + '+ shots).</p>' + addBtns() + '</div>';
        return h + sessionsHTML(d) + '</div>';
      }
      var P = A.pins.filter(function (p) { return p.k === s.pin; })[0] || A.pins[4];
      h += '<div class="frostcard bzcard dspplay"><div class="dspcvwrap" id="dspcvwrap">' + fsTop(esc(d.c.club) + ' · ' + s.yd + ' yd') + '<canvas id="dspcv" aria-label="' + esc('Where ' + D.SHOW + ' balls from ' + s.yd + ' yd finish, ' + P.name + ' pin') + '"></canvas>' +
        fsInfo('<b>' + esc(P.name) + ' pin</b> · ' + Math.round(P.greenPct) + '% on the green · ' + Math.round(P.medFt) + '’ median · ' + sgTxt(P.sg)) +
        '<div class="dspcap sr" id="dspcap" aria-live="polite"><b>' + esc(P.name) + ' pin</b><span>' + Math.round(P.greenPct) + '% on the green · ' + Math.round(P.medFt) + '’ median · <em class="' + D.sgTone(P.sg) + '">' + sgTxt(P.sg) + '</em></span></div></div>' +
        '<div class="dspctl"><button class="dspgo" id="dspgo" data-act="dspplay">▶ Play</button><button class="dspgo alt" id="dspall" data-act="dspall">Play all 9 pins</button></div>' +
        '<p class="dsplegend"><span><span class="dspk w"></span>on the green</span><span><span class="dspk r"></span>missed</span><span><span class="dspk e"></span>8 of 10 shots</span></p>' +
        '<p class="muted dspsrc" id="dspsrc">' + D.SHOW + ' balls from your ' + A.n + ' sim shot' + (A.n === 1 ? '' : 's') + ' with ' + esc(d.c.club) + ' (' + s.yd + ' yd target) · landing spot (' + d.mode + ')' + (d.F.f > 1 ? ' · widened ×' + d.F.f.toFixed(2).replace(/0$/, '') : '') + '</p></div>';
      // v245 (Scott) Approach strategy: the green with the 9 pins in red / green – tap one and the 50 balls land on it
      var aimM = aimMode(), AIMS = [['flag', 'At the flag'], ['gir', 'Most greens'], ['sg', 'Best SG']];
      var b = P.best, worth = b.gain >= 0.03;
      var G2 = b.gir, line;
      if (aimM === 'gir') line = '<b>' + esc(P.name) + ' · most greens:</b> aim ' + esc(D.aimText(G2.aim, P)) + ' – ' + Math.round(G2.greenPct) + '% on the green (' + Math.round(P.greenPct) + '% at the flag), ' + Math.round(G2.medFt) + '’ median, ' + sgTxt(G2.sg) + ' (' + sgTxt(P.sg) + ' at the flag).' +
        (b.gain >= 0.03 && (Math.abs(G2.aim.x - b.aim.x) > 2 || Math.abs(G2.aim.y - b.aim.y) > 2) ? '<br><span class="muted">Best SG is a different spot: ' + esc(D.aimText(b.aim, P)) + ' (' + sgTxt(b.sg) + ').</span>' : '');
      else if (aimM === 'sg') line = '<b>' + esc(P.name) + ' · best SG:</b> ' + (worth ? 'aim ' + esc(D.aimText(b.aim, P)) + ' – ' + sgTxt(b.sg) + ', saves ' + b.gain.toFixed(2) + ' a shot; ' + Math.round(b.res.greenPct) + '% on the green (' + Math.round(P.greenPct) + '% at the flag).' : 'fire at it – aiming elsewhere doesn’t help (' + sgTxt(P.sg) + ').');
      else line = '<b>' + esc(P.name) + ' · ' + sgTxt(P.sg) + '</b> – ' + Math.round(P.greenPct) + '% on the green, ' + Math.round(P.medFt) + '’ median.<br>' + (worth ? 'Best aim: ' + esc(D.aimText(b.aim, P)) + ' – saves ' + b.gain.toFixed(2) + ' a shot. Most greens: ' + esc(D.aimText(G2.aim, P)) + ' (' + Math.round(G2.greenPct) + '%).' : 'Fire at it – aiming elsewhere doesn’t help.');
      h += '<div class="frostcard bzcard dspstrat" id="dspstrat"><h3 class="bzh">Approach strategy ' + tip('dspsg', 'How Approach strategy works') + '</h3>' +
        (d.C.length > 1 ? '<div class="dspyds dspyds2" role="group" aria-label="Club">' + d.C.map(function (c) { var on = c.key === s.club; // v247: pick a club without scrolling to the top
          return '<button class="dspyd dspclub' + (on ? ' sel' : '') + (c.n < D.MIN_SHOTS ? ' few' : '') + '" data-act="dspclub" data-v="' + esc(c.key) + '" aria-pressed="' + on + '"><b>' + esc(c.club) + '</b><span>' + Math.round(c.target) + ' yd</span></button>'; }).join('') + '</div>' : '') +
        tipBody('dspsg', 'Your pattern is aimed at each flag in turn on a standard green (26 × 32 yd, bunkers front right, left and back right). Every ball is played from where it landed: a putt from its distance to the hole, or a chip or bunker shot. ' +
          'Each box = strokes gained against a ' + esc(d.blName) + ' player from ' + s.yd + ' yd in the fairway. Green = attack this pin, red = play away from it. Tap a box to see the balls land on that pin – they hop where they land – the numbers use the landing spot (carry), not the roll. <b>Best aim</b> moves the pattern around the green to find the spot that loses the fewest strokes.') +
        '<p class="dspsub">' + esc(d.c.club) + ' from ' + s.yd + ' yd, firing at the flag · vs ' + esc(d.blName) + ' · tap a pin</p><div class="dspgrid" id="dspgrid"><span class="dspgback">Back</span>' + D.PIN_ROWS.map(function (row) { return row.map(function (k) {
          var p = A.pins.filter(function (x) { return x.k === k; })[0], t = D.sgTone(p.sg), a = Math.min(1, Math.abs(p.sg || 0) / 0.3);
          return '<button class="dspcell ' + t + (k === s.pin ? ' sel' : '') + '" data-act="dsppin" data-v="' + k + '" style="--a:' + (0.25 + 0.75 * a).toFixed(2) + '" aria-pressed="' + (k === s.pin) + '" aria-label="' + esc(p.name + ' ' + sgTxt(p.sg)) + '"><b>' + sgTxt(p.sg) + '</b><span>' + Math.round(p.greenPct) + '% green</span></button>'; }).join(''); }).join('') + '<span class="dspgfront">Front · toward you</span></div>' +
        '<div class="dspaimrow"><span>Aim</span>' + seg('dspaim', aimM, AIMS) + '</div>' +
        '<div class="dspgwrap" id="dspgwrap">' + fsTop(esc(P.name) + ' pin · ' + esc(d.c.club) + ' ' + s.yd + ' yd') + '<canvas id="dspgc" aria-label="' + esc(D.SHOW + ' balls landing around the ' + P.name + ' pin') + '"></canvas>' + fsInfo(line) + '</div>' +
        '<p class="dsplegend"><span><span class="dspk w"></span>on the green</span><span><span class="dspk r"></span>missed</span><span><span class="dspk e"></span>8 of 10 shots</span><span>◎ aim point</span></p>';
      h += '<div class="dspbest" id="dspbest">' + line + '</div></div>';
      // the pattern
      h += '<div class="frostcard bzcard"><h3 class="bzh">Your ' + esc(d.c.club) + ' pattern ' + tip('dsppat', 'About your pattern') + '</h3>' +
        tipBody('dsppat', 'Measured from your target: carry minus the target yardage (short / long) and offline (left / right). Width and depth hold the middle 8 of 10 shots. Uses carry – where the ball lands – because the release depends on the green.') +
        '<div class="dsptiles"><div><b>' + A.n + '</b><span>shots</span></div><div><b>' + yd1(A.depth) + (Math.abs(A.depth) < 0.5 ? '' : ' yd') + '</b><span>' + (Math.abs(A.depth) < 0.5 ? 'on the number' : A.depth < 0 ? 'short on average' : 'long on average') + '</span></div>' +
        '<div><b>' + yd1(A.side) + (Math.abs(A.side) < 0.5 ? '' : ' yd') + '</b><span>' + (Math.abs(A.side) < 0.5 ? 'online' : A.side < 0 ? 'left on average' : 'right on average') + '</span></div>' +
        '<div><b>' + Math.round(A.width) + ' yd</b><span>wide</span></div><div><b>' + Math.round(A.length) + ' yd</b><span>deep</span></div></div>' +
        '<h4 class="dsph4">Landing spot</h4>' + seg('dspmode', d.mode, [['carry', 'Carry'], ['total', 'Total']]) +
        '<h4 class="dsph4">Course conditions ' + tip('dspfac', 'About course conditions') + '</h4>' + tipBody('dspfac', 'A sim is flat mats, no wind and no pressure, so the pattern is tighter than on the course. +15% / +30% widen it around its centre. <b>Tourney</b> sizes it from how close your tournament approaches from about this club’s distance finish (5+ shots from the fairway).') +
        seg('dspfac', d.F.k, FACTORS.map(function (F) { return [F.k, F.k === 'tour' && d.F.k === 'tour' ? 'Tourney ×' + d.F.f : F.name, F.k === 'tour' && !D.courseFactor(env.tourFt(s.who, s.yd), D.clubPoints(d.list, s.club, d.mode), s.yd, SG, d.bl)]; })) +
        (opts().factor === 'tour' && d.F.noTour ? '<p class="muted dspnote">Not enough tournament approaches from ' + s.yd + ' yd yet – showing the sim pattern.</p>' : '') + '</div>';
      return h + sessionsHTML(d) + '</div>';
    }
    // v247: what actually happened in rounds, by distance (where approaches finished around the pin)
    function roundsHTML(d) {
      var s = d.s, A = d.A, h = '<div class="dsprplay">' + seg('dsprplay', d.play, [['all', 'All rounds'], ['tournament', 'Tournaments'], ['pick', 'Choose']]) + '</div>' + (d.play === 'pick' ? pickHTML(d) : '');
      if (!d.B.length) return h + '<div class="frostcard bzcard dspempty" id="dspempty"><h3 class="bzh">From your rounds</h3><p>' + (d.nRounds ? 'No approach shots with a direction ' + (d.play === 'tournament' ? 'in tournament rounds ' : '') + 'yet.' : 'No finished rounds yet.') +
        ' Every approach from the fairway or a tee shows here by distance, placed by how far it finished from the pin and the direction you entered.</p></div>';
      if (d.byPin) h += pinGridHTML(d); else h += '<div class="dspyds" id="dspyds" role="group" aria-label="Distance">' + d.B.map(function (b) { var on = b.yd === s.ryd;
        on = on && !d.byPin; return '<button class="dspyd' + (on ? ' sel' : '') + (b.n < 3 ? ' few' : '') + '" data-act="dspryd" data-v="' + b.yd + '" aria-pressed="' + on + '"><b>' + b.yd + '</b><span>' + b.n + '</span></button>'; }).join('') + '</div>';
      // v273 (Scott: the website broke after choosing rounds): the rounds picked may have no pin locations (⛳) – say so instead of failing
      if (d.byPin && !s.rpin) return h + '<div class="frostcard bzcard dspfew" id="dspnopin"><p>' + (d.play === 'pick' ? 'The rounds picked don’t' : d.play === 'tournament' ? 'Your tournament rounds don’t' : 'Your rounds don’t') + ' have any approaches with a pin location (⛳ on the hole) yet. ' + (d.play === 'pick' ? 'Pick other rounds, or tap Rounds to see them by distance.' : 'Tap Rounds to see them by distance.') + '</p></div>' + whyHTML(d);
      var nd = A && A.noDir ? ' · ' + A.noDir + ' without a direction left out' : '', pinName = d.byPin ? D.PIN_NAME[s.rpin] || 'These' : '', where = d.byPin ? pinName.toLowerCase() + ' pins' : s.ryd + ' yd';
      if (!A || !A.ok) return h + '<div class="frostcard bzcard dspfew" id="dspfew"><p>' + (A ? A.n : 0) + ' approach' + ((A && A.n) === 1 ? '' : 'es') + (d.byPin ? ' to ' : ' from ') + where + nd + '. Needs 3+ to draw.</p></div>' + (d.byPin ? whyHTML(d) : '');
      var bestL = d.byPin ? pgLine(A, pinName) : '';
      var rAim = d.byPin ? '<div class="dspaimrow" id="dspraimrow"><span>Aim</span>' + seg('dspraim', raimMode(), RAIMS) + '</div>' : '';
      var fsAim = d.byPin ? '<div class="dspfsaim" role="group" aria-label="Aim">' + RAIMS.map(function (it) { var on = it[0] === raimMode(); return '<button type="button" class="' + (on ? 'sel' : '') + '" data-fsaim="' + it[0] + '" aria-pressed="' + on + '">' + it[1] + '</button>'; }).join('') + '</div>' : '';
      var fewN = A.few ? '<p class="dspfewnote" id="dspfew">' + A.n + ' approach' + (A.n === 1 ? '' : 'es') + ' from ' + s.ryd + ' yd' + nd + ' – shown on the map. 3+ needed for the pattern and the numbers.</p>' : '';
      h += '<div class="frostcard bzcard dspplay">' + fewN + '<div class="dspcvwrap" id="dspcvwrap">' + fsTop(d.byPin ? esc(pinName) + ' pins · ' + A.n + ' shot' + (A.n === 1 ? '' : 's') : 'From ' + s.ryd + ' yd · ' + A.n + ' shot' + (A.n === 1 ? '' : 's')) +
        '<canvas id="dspcv" aria-label="' + esc(d.byPin ? 'Where your ' + A.n + ' approaches to ' + pinName.toLowerCase() + ' pins finished' : 'Where your ' + A.n + ' approaches from ' + s.ryd + ' yd finished') + '"></canvas>' +
        fsInfo((d.byPin ? fsAim + pgToggles(A, 'fs') : '') + (bestL || (A.few ? '<b>From ' + s.ryd + ' yd</b> · ' + A.n + ' shot' + (A.n === 1 ? '' : 's') + ' – 3+ for the numbers' : '<b>' + (d.byPin ? esc(pinName) + ' pins' : 'From ' + s.ryd + ' yd') + '</b> · ' + Math.round(A.onPct) + '% on the green · ' + Math.round(A.medFt) + '’ median · ' + sgTxt(A.sg)))) +
        '<div class="dspcap sr" id="dspcap" aria-live="polite"><b>' + (d.byPin ? esc(pinName) + ' pins' : 'From ' + s.ryd + ' yd') + '</b><span>' + Math.round(A.onPct) + '% on the green · ' + Math.round(A.medFt) + '’ median</span></div></div>' +
        '<div class="dspctl"><button class="dspgo" id="dspgo" data-act="dspplay">▶ Play</button></div>' +
        (d.byPin ? rAim + pgToggles(A, 'act') + '<p class="muted dspnote">On or off the drawn green = where each ball really finished. The yellow ring holds 8 of 10 of the shots shown (5+). Tap a yardage to show or hide it. Aim moves the shots shown as a group: Most greens to the spot that hits the most greens, Best SG to the one that loses the fewest strokes (the dashed ring = where they really went; it assumes you were firing at the flag).</p>' + bestL
          : '<p class="dsplegend"><span><span class="dspk w"></span>on the green</span><span><span class="dspk r"></span>missed</span>' + (A.ell ? '<span><span class="dspk e"></span>8 of 10 shots</span>' : '') + '</p>') +
        '<p class="muted dspsrc" id="dspsrc">Your ' + A.n + ' approach' + (A.n === 1 ? '' : 'es') + (d.byPin ? ' to ' + esc(pinName.toLowerCase()) + ' pins, all distances' : ' from ' + (s.ryd - 5) + '–' + (s.ryd + 4) + ' yd') + ' (fairway or tee' + (d.play === 'tournament' ? ', tournaments' : d.play === 'pick' ? ', ' + d.nRounds + ' picked round' + (d.nRounds === 1 ? '' : 's') : '') + ') · where they finished' + nd + '</p></div>';
      if (d.byPin) h += whyHTML(d);
      if (A.few) return h; // v277: no "What happened" numbers from 1–2 shots
      var pct = function (v, l) { return '<div><b>' + v + '%</b><span>' + l + '</span></div>'; };
      h += '<div class="frostcard bzcard" id="dspactual"><h3 class="bzh">What happened ' + (d.byPin ? 'to ' + esc(where) : 'from ' + where) + ' ' + tip('dspact', 'About round dispersion') + '</h3>' +
        tipBody('dspact', 'These are finishes, not landing spots: they include the bounce and roll, the green’s slope, the wind and where you chose to aim – so this is how you score from here, not your pure pattern (that’s what Club · sim is for). Each dot is placed by how far it finished from the pin and the direction you entered, spread inside that direction. Each dot is where the ball finished, measured from the pin (your target): how far away and the direction you entered. By distance: no green is drawn – white = it finished on the green, red = it missed, wherever it sits; rings every 15 feet. By pin location: the standard green with the flag where it was, balls coloured by how far out they were hit (white under 120, red 120–169, blue 170+); a dot is slid along its line just across the edge when the drawn green and the real result disagree – the numbers use the real spots. <b>Best aim</b> (by pin location, 5+ shots): your real finishes are treated as your pattern when firing at that flag and moved as a group around the standard green to the spot that loses the fewest strokes (a spot within 0.03 a shot of the flag counts as the flag). The change is added to what really happened. It assumes you were firing at the flag – if you were already playing away from it, the true gain is smaller. Tap the picture to play it full screen; swipe down to close.') +
        '<div class="dsptiles"><div><b>' + A.n + '</b><span>shots</span></div><div><b>' + Math.round(A.onPct) + '%</b><span>on the green</span></div><div><b>' + Math.round(A.medFt) + '’</b><span>median to the pin</span></div>' +
        '<div><b class="dspsgv"><em class="' + D.sgTone(A.sg) + '">' + sgTxt(A.sg) + '</em></b><span>SG a shot vs ' + esc(d.blName) + '</span></div></div>' +
        '<h4 class="dsph4">Where they went</h4><div class="dsptiles four">' + pct(A.short, 'short') + pct(A.long, 'long') + pct(A.left, 'left') + pct(A.right, 'right') + '</div>' +
        (A.n >= 5 ? '<p class="dspsub">Middle 8 of 10: ' + Math.round(A.width) + ' yd wide, ' + Math.round(A.length) + ' yd deep · centre ' + (Math.abs(A.depth) < 1 ? 'pin high' : yd1(A.depth) + ' yd ' + (A.depth < 0 ? 'short' : 'long')) + ', ' + (Math.abs(A.side) < 1 ? 'on line' : yd1(A.side) + ' yd ' + (A.side < 0 ? 'left' : 'right')) + '</p>' : '') + '</div>';
      return h;
    }
    // v274 (Scott: "53 pins but the grid only shows 48"): how the holes with a pin location add up to the shots in the grid
    function whyHTML(d) { var G = d.grid, h = '';
      var W = (d.P && d.P.why) || null, inG = D.PINS.reduce(function (t, p) { return t + (G[p.k].n || 0); }, 0), pl = function (n, one, many) { return n + ' ' + (n === 1 ? one : many); };
      if (W && W.holes) { var parts = [];
        if (W.lie) parts.push(pl(W.lie, 'hole', 'holes') + ' approached from the rough, a bunker or trouble');
        if (W.range) parts.push(pl(W.range, 'hole', 'holes') + ' approached from inside 45 yd or past 255 yd');
        if (W.noDir) parts.push(pl(W.noDir, 'miss', 'misses') + ' without a direction entered');
        if (W.wild) parts.push(pl(W.wild, 'approach', 'approaches') + ' that finished 60+ yd from the pin');
        if (W.pen) parts.push(pl(W.pen, 'approach', 'approaches') + ' with a penalty');
        if (W.none) parts.push(pl(W.none, 'hole', 'holes') + ' with no approach shot (e.g. a chip after the tee shot)');
        if (W.nostats) parts.push(pl(W.nostats, 'hole', 'holes') + ' left out of stats');
        h += '<p class="muted dspnote dspwhy" id="dspwhy"><b>' + pl(W.holes, 'hole', 'holes') + ' with a pin location (⛳)</b> · ' + W.inGrid + ' in the grid (an approach from the fairway or tee, 45–255 yd)' + (inG > W.inGrid ? ', ' + inG + ' shots as some holes had two' : '') + '.' + (parts.length ? ' The other ' + (W.holes - W.inGrid) + ': ' + parts.join(' · ') + '.' : '') + '</p>'; }
      return h ? '<div class="frostcard bzcard dspwhycard">' + h + '</div>' : ''; }
    // v248 (Scott): the 3 × 3 pin grid for rounds – every approach to each pin location (the ⛳ set on the hole), all distances. Tap a pin to see those shots.
    function pinGridHTML(d) {
      var G = d.grid, s = d.s, h = '<div class="frostcard bzcard dsprgrid" id="dsprgrid"><p class="dspsub dsprgh">All distances · tap a pin ' + tip('dsprpin', 'About the pin grid') + '</p>' +
        tipBody('dsprpin', 'Every approach from the fairway or a tee, all distances, grouped by the pin location you set on the hole (⛳). Strokes gained a shot vs ' + esc(d.blName) + ', and how many found the green. Tap one to see where those shots finished. A few shots per pin is just a hint – the pattern firms up as rounds add up.') +
        '<div class="dspgrid"><span class="dspgback">Back</span>' + D.PIN_ROWS.map(function (row) { return row.map(function (k) {
          var c = G[k], on = d.byPin && s.rpin === k; if (!c.n) return '<button class="dspcell none" disabled aria-label="' + esc(D.PIN_NAME[k] + ': no shots') + '"><b>–</b><span>no shots</span></button>';
          var t = c.n < 3 ? 'even' : D.sgTone(c.sg), a = Math.min(1, Math.abs(c.sg || 0) / 0.3);
          return '<button class="dspcell ' + t + (on ? ' sel' : '') + '" data-act="dsprpin" data-v="' + k + '" style="--a:' + (0.25 + 0.75 * a).toFixed(2) + '" aria-pressed="' + on + '" aria-label="' + esc(D.PIN_NAME[k] + ' ' + sgTxt(c.sg) + ', ' + c.n + ' shots') + '"><b>' + sgTxt(c.sg) + '</b><span>' + c.n + ' · ' + Math.round(c.onPct) + '% green</span></button>'; }).join(''); }).join('') + '<span class="dspgfront">Front · toward you</span></div>';
      if (G.noPin) h += '<p class="muted dspnote">' + G.noPin + ' approach' + (G.noPin === 1 ? '' : 'es') + ' on holes without a pin location aren’t in the grid – set it with ⛳ on the hole.</p>';
      return h + '</div>';
    }
    function tip(k, label) { var on = !!(view.dspTip && view.dspTip[k]); return '<button type="button" class="infobtn tipbtn" data-act="dsptip" data-v="' + k + '" aria-expanded="' + on + '" aria-label="' + label + '"><span>i</span></button>'; }
    function tipBody(k, t) { return '<div class="infotext tippop"' + (view.dspTip && view.dspTip[k] ? '' : ' hidden') + '>' + t + '</div>'; }
    // v259 (Scott): full screen pieces – hidden until the picture is full screen
    function fsTop(title) { return '<div class="dspfstop"><span class="dspfsgrab"></span><span class="dspfsttl">' + title + '</span><button type="button" class="dspfsx" aria-label="Close full screen">✕</button></div>'; }
    function fsInfo(body) { return '<div class="dspfsinfo">' + body + '</div><p class="dspfshint">Swipe down to close</p>'; }
    // v259 (Scott): the best aim from real tournament / round finishes at this pin location, and what it changes
    function pgLine(A, pinName) { // v262
      var P = A.pg; if (!P) return ''; var sub = P.sub, m = raimMode(), B = P.B, pp = D.pinOf(A.pin), who = esc(pinName) + (P.n === A.n ? '' : ' · ' + P.n + ' of ' + A.n + ' shots');
      var head = '<div class="dspbest" id="dsprbest"><b>' + who + ' · ';
      if (!B) return head + (m === 'flag' ? 'actual:</b> ' : 'aim:</b> needs 5+ shots shown. Actual: ') + sgTxt(sub.sg) + ' a shot, ' + Math.round(sub.onPct) + '% on the green, ' + Math.round(sub.medFt) + '’ median.</div>';
      if (m === 'flag') return head + 'actual:</b> ' + sgTxt(sub.sg) + ' a shot, ' + Math.round(sub.onPct) + '% on the green, ' + Math.round(sub.medFt) + '’ median.<br>' +
        (B.move ? 'Best SG: aim ' + esc(D.aimText(B.aim, pp)) + ' – saves ' + B.gain.toFixed(2) + '.' : 'Best SG: no adjustment – fire at it.') + (B.gir.move ? ' Most greens: aim ' + esc(D.aimText(B.gir.aim, pp)) + ' (' + Math.round(B.gir.onPct2) + '%).' : '') + '</div>';
      var b = m === 'gir' ? B.gir : B, nm = m === 'gir' ? 'most greens' : 'best SG';
      if (!b.move) return head + nm + ':</b> no adjustment – fire at it (' + sgTxt(b.sg) + ' a shot, ' + Math.round(b.onPct) + '% on the green).</div>';
      return head + nm + ':</b> aim ' + esc(D.aimText(b.aim, pp)) + ' – <em class="' + (b.gain >= 0.005 ? 'good' : b.gain <= -0.005 ? 'bad' : '') + '">' + (b.gain >= 0 ? 'saves ' : 'costs ') + Math.abs(b.gain).toFixed(2) + ' a shot</em><br>' +
        'SG ' + sgTxt(b.sg) + ' → ' + sgTxt(b.sg2) + ' · greens ' + Math.round(b.onPct) + '% → ' + Math.round(b.onPct2) + '% · median ' + Math.round(b.medFt) + '’ → ' + Math.round(b.medFt2) + '’</div>';
    }
    function roundBestLine(A, pinName) {
      var B = A.best; if (!B) return A.n < D.ROUND_BEST_MIN ? '<p class="muted dspnote">Best aim shows from ' + D.ROUND_BEST_MIN + '+ shots to this pin.</p>' : '';
      if (!B.move) return '<div class="dspbest" id="dsprbest"><b>' + esc(pinName) + ' · best aim:</b> fire at it – moving your pattern doesn’t help (' + sgTxt(B.sg) + ' a shot).</div>';
      return '<div class="dspbest" id="dsprbest"><b>' + esc(pinName) + ' · best aim:</b> ' + esc(D.aimText(B.aim, D.pinOf(B.pin))) + ' – <em class="good">saves ' + B.gain.toFixed(2) + ' a shot</em><br>' +
        'SG ' + sgTxt(B.sg) + ' → ' + sgTxt(B.sg2) + ' · greens ' + Math.round(B.onPct) + '% → ' + Math.round(B.onPct2) + '% · median ' + Math.round(B.medFt) + '’ → ' + Math.round(B.medFt2) + '’</div>';
    }
    function addBtns() { if (ro()) return ''; return '<div class="dspadd"><label class="dspgo filebtn" for="dspfile">📂 Import CSV</label><input type="file" id="dspfile" accept=".csv,.txt,text/csv,text/plain" hidden><button class="dspgo alt" data-act="dspmanual">✎ Enter shots</button></div>'; }
    function sessionsHTML(d) {
      var L = d.list.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
      return '<div class="frostcard bzcard" id="dspsessions"><h3 class="bzh">Sim sessions</h3>' + (L.length ? '<ul class="dsplist">' + L.map(function (x) {
        var B = D.buckets([x]).map(function (b) { return b.yd; }).join(', ');
        return '<li><div><b>' + esc(x.name || 'Sim session') + '</b><span>' + dLong(x.date) + ' · ' + x.shots.length + ' shots · ' + esc(B) + ' yd</span></div>' + (ro() ? '' : '<button class="dspdel" data-act="dspdel" data-v="' + esc(x.id) + '" aria-label="Delete this session">✕</button>') + '</li>'; }).join('') + '</ul>' : '<p class="muted">None yet.</p>') +
        (d.B.length ? addBtns() : '') + '</div>';
    }

    // ---------- import a CSV ----------
    function readFile(text) {
      var P = D.parseCSV(text), M = D.guessMap(P.headers);
      if (!P.headers.length || M.carry < 0) { env.toast('Couldn’t find a Carry column in that file'); }
      var s = S(); s.mode = 'import'; s.imp = { headers: P.headers, rows: P.rows, map: M, flip: false, name: 'GCQuad session', date: new Date().toISOString().slice(0, 10), targets: {} };
      env.render(); window.scrollTo(0, 0);
    }
    function impShots(I) { return D.toShots(I.rows, I.map, { flip: I.flip }); }
    function importHTML() {
      var s = S(), I = s.imp, sh = impShots(I), G = D.clubGroups(sh);
      var h = '<div class="frostpage theme-sky bzpage dsppage" id="dspimport">' + top('Import sim shots', '<button class="txt frostbtn" data-act="dspcancel">‹ Back</button>');
      function col(k, label) { return '<label class="dsprow"><span>' + label + '</span><select data-dsp="map" data-k="' + k + '"><option value="-1">–</option>' + I.headers.map(function (hd, i) { return '<option value="' + i + '"' + (I.map[k] === i ? ' selected' : '') + '>' + esc(hd || 'Column ' + (i + 1)) + '</option>'; }).join('') + '</select></label>'; }
      h += '<div class="frostcard bzcard"><h3 class="bzh">Columns</h3><p class="dspsub">' + I.rows.length + ' rows · ' + sh.length + ' shots found</p>' + col('club', 'Club') + col('carry', 'Carry') + col('total', 'Total') + col('offline', 'Offline') + col('target', 'Target (if any)') +
        '<label class="dspchk"><input type="checkbox" data-dsp="flip"' + (I.flip ? ' checked' : '') + '> Numbers without L / R: + means left</label>' +
        '<label class="dspchk"><input type="checkbox" data-dsp="meters"' + (I.map.meters ? ' checked' : '') + '> Distances are in meters</label></div>';
      h += '<div class="frostcard bzcard"><h3 class="bzh">What were you hitting at?</h3><p class="dspsub">Each club’s shots go to its target, rounded to 10 yd.</p>' + (G.length ? G.map(function (g) {
        var t = I.targets[g.club] || g.target; return '<label class="dsprow"><span>' + esc(g.club) + ' <em>' + g.n + ' shots · carry ' + Math.round(g.carry) + '</em></span><span class="dsptg"><input type="number" inputmode="numeric" step="10" min="50" max="250" data-dsp="target" data-k="' + esc(g.club) + '" value="' + t + '"> yd</span></label>'; }).join('') : '<p class="muted">No shots with a carry yet – pick the Carry column above.</p>') + '</div>';
      h += '<div class="frostcard bzcard"><label class="dsprow"><span>Name</span><input type="text" data-dsp="name" value="' + esc(I.name) + '" maxlength="40"></label><label class="dsprow"><span>Date</span><input type="date" data-dsp="date" value="' + esc(I.date) + '"></label>' +
        '<button class="sheet-go dspsave" id="dspimpsave" data-act="dspimpsave"' + (sh.length ? '' : ' disabled') + '>Save ' + sh.length + ' shots</button></div>';
      return h + '</div>';
    }
    function saveSession(name, date, shots) {
      var s = S(), all = env.sessions(), d = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date + 'T12:00:00.000Z' : new Date().toISOString();
      all.push({ id: 'sim' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), date: d, player: s.who || env.me(), source: s.mode === 'import' ? 'csv' : 'manual', name: name || 'Sim session', shots: shots });
      env.saveSessions(all); s.mode = 'view'; s.imp = null; s.man = null; if (shots[0]) s.club = D.clubKey(shots[0].club); s.pin = 'center'; setOpt('src', 'sim'); anim = { play: true }; env.toast(shots.length + ' shots saved'); env.render(); window.scrollTo(0, 0);
    }

    // ---------- enter shots by hand ----------
    function manualHTML() {
      var s = S(), M = s.man; var h = '<div class="frostpage theme-sky bzpage dsppage" id="dspmanual">' + top('Enter sim shots', '<button class="txt frostbtn" data-act="dspcancel">‹ Back</button>');
      h += '<div class="frostcard bzcard"><label class="dsprow"><span>Club</span><input type="text" id="dspmclub" value="' + esc(M.club) + '" maxlength="20" placeholder="8 iron"></label>' +
        '<label class="dsprow"><span>Target</span><span class="dsptg"><input type="number" inputmode="numeric" step="10" min="50" max="250" id="dspmtarget" value="' + M.target + '"> yd</span></label>' +
        '<label class="dsprow"><span>Date</span><input type="date" id="dspmdate" value="' + esc(M.date) + '"></label></div>';
      h += '<div class="frostcard bzcard"><h3 class="bzh">Shots</h3><p class="dspsub">Carry in yards, and how far offline (L or R).</p><div class="dspmhead"><span>#</span><span>Carry</span><span>Offline</span><span></span></div><div id="dspmrows">' +
        M.rows.map(function (r, i) { return '<div class="dspmrow" data-i="' + i + '"><span>' + (i + 1) + '</span><input type="number" inputmode="decimal" step="0.1" class="dspmc" value="' + (r.c == null ? '' : r.c) + '" aria-label="Carry ' + (i + 1) + '"><input type="number" inputmode="decimal" step="0.1" min="0" class="dspmo" value="' + (r.o == null ? '' : Math.abs(r.o)) + '" aria-label="Offline ' + (i + 1) + '">' +
          '<span class="dsplr"><button class="' + (r.lr === 'L' ? 'sel' : '') + '" data-act="dsplr" data-v="' + i + ':L">L</button><button class="' + (r.lr !== 'L' ? 'sel' : '') + '" data-act="dsplr" data-v="' + i + ':R">R</button></span></div>'; }).join('') + '</div>' +
        '<button class="dspgo alt" data-act="dspmore">+ 5 more balls</button></div>';
      return h + '<div class="frostcard bzcard"><button class="sheet-go dspsave" id="dspmsave" data-act="dspmsave">Save shots</button></div></div>';
    }
    function readManual() { // keep what's typed through a re-render
      var M = S().man; if (!M) return; var c = document.getElementById('dspmclub'), t = document.getElementById('dspmtarget'), dt = document.getElementById('dspmdate');
      if (c) M.club = c.value; if (t) M.target = +t.value || M.target; if (dt) M.date = dt.value;
      [].forEach.call(document.querySelectorAll('.dspmrow'), function (row) { var i = +row.getAttribute('data-i'), r = M.rows[i]; if (!r) return; var cv = D.num(row.querySelector('.dspmc').value), ov = D.num(row.querySelector('.dspmo').value);
        r.c = cv; r.o = ov == null ? null : Math.abs(ov); });
    }

    // ---------- actions ----------
    function act(a, v, b) {
      var s = S(); if (ro() && /^dsp(del|manual|more|lr|msave|impsave)$/.test(a)) return;
      if (a === 'dspopen' || a === 'dspadd') { s.from = view.screen === 'mygame' ? 'mygame' : 'home'; view.screen = 'disp'; s.mode = 'view'; view.hmenu = null; anim = null; gAnim = null; env.render();
        var sx = a === 'dspadd' && document.getElementById('dspsessions'); if (sx && sx.scrollIntoView) sx.scrollIntoView({ block: 'start' }); else window.scrollTo(0, 0); return; }
      if (a === 'dsptip') { view.dspTip = view.dspTip || {}; view.dspTip[v] = !view.dspTip[v]; keepScroll(); return; }
      if (a === 'dspwho') { s.who = v; s.yd = null; anim = null; env.render(); return; }
      if (a === 'dspyd') { s.yd = +v; anim = { play: true }; gAnim = null; keepScroll(); return; }
      if (a === 'dspclub') { s.club = v; anim = { play: true }; gAnim = null; keepScroll(); return; } // v247
      if (a === 'dspryd') { s.ryd = +v; anim = { play: true }; keepScroll(); return; }
      if (a === 'dsprgrp') { pgToggle(+v); return; }
      if (a === 'dspraim') { pgAimSet(v); return; } // v262 // v260: a distance group on / off
      if (a === 'dsprpin') { s.rpin = v; s.rgoff = null; /* v261: a pin always drops every group */ anim = { play: true }; openFs('top'); keepScroll(); return; } // v259: plays full screen // v249: grid and picture share the screen
      if (a === 'dspsrc') { setOpt('src', v === 'rounds' || v === 'pins' ? v : 'sim'); anim = null; gAnim = null; keepScroll(); return; }
      if (a === 'dsprplay') { setOpt('play', v === 'tournament' || v === 'pick' ? v : 'all'); if (v === 'pick') s.rpickOpen = true; anim = null; keepScroll(); return; } // v277: tapping Choose opens the list
      if (a === 'dsprev') { var E = rEvents(env.rounds(s.who) || [])[+v]; if (E) s.rsel = E.ids.slice(); s.rpickOpen = false; anim = null; pickClosed(); return; } // v263 a whole tournament; v277 the picker folds up
      if (a === 'dsprpick') { s.rpickOpen = !s.rpickOpen; if (s.rpickOpen) keepScroll(); else pickClosed(); return; } // v277 Change / Done
      if (a === 'dsprrd') { var cur = (s.rsel || []).slice(), ix = cur.indexOf(v); if (ix >= 0) { if (cur.length > 1) cur.splice(ix, 1); } else cur.push(v); s.rsel = cur; anim = null; keepScroll(); return; }
      if (a === 'dsprall') { s.rpickAll = !s.rpickAll; keepScroll(); return; }
      if (a === 'dspaim') { var Ad = data().A; if (!Ad || !Ad.pins) return; var pp = Ad.pins.filter(function (x) { return x.k === s.pin; })[0] || Ad.pins[4], from = aimOf(pp, aimMode());
        s.aim = v === 'gir' || v === 'sg' ? v : 'flag'; gAnim = { play: true, move: true, from: from }; keepScroll(); return; } // the circle slides to the new aim point
      if (a === 'dsppin') { s.pin = v; gAnim = { play: true }; openFs('green'); keepScroll(); return; } // v259: plays full screen
      if (a === 'dspplay') { anim = { play: true }; openFs('top'); mount(); return; }
      if (a === 'dspall') { if (data().A && data().A.rounds) return; anim = { play: true, all: true }; openFs('top'); mount(); return; }
      if (a === 'dspfsclose') { closeFs(); return; }
      if (a === 'dspmode') { setOpt('mode', v); keepScroll(); return; }
      if (a === 'dspfac') { setOpt('factor', v); keepScroll(); return; }
      if (a === 'dspdel') { var x = env.sessions().filter(function (y) { return y.id === v; })[0]; if (!x || !window.confirm('Delete ' + (x.name || 'this session') + ' (' + x.shots.length + ' shots)?')) return; env.saveSessions(env.sessions().filter(function (y) { return y.id !== v; })); keepScroll(); return; }
      if (a === 'dspmanual') { s.mode = 'manual'; var rows = []; for (var i = 0; i < 10; i++) rows.push({ c: null, o: null, lr: 'R' }); s.man = { club: '', target: s.yd || 150, date: new Date().toISOString().slice(0, 10), rows: rows }; env.render(); window.scrollTo(0, 0); return; }
      if (a === 'dspmore') { readManual(); for (var j = 0; j < 5; j++) s.man.rows.push({ c: null, o: null, lr: 'R' }); keepScroll(); return; }
      if (a === 'dsplr') { var p = v.split(':'), r = s.man && s.man.rows[+p[0]]; if (!r) return; r.lr = p[1]; [].forEach.call(b.parentNode.children, function (x) { x.classList.toggle('sel', x === b); }); return; }
      if (a === 'dspcancel') { s.mode = 'view'; s.imp = null; s.man = null; env.render(); window.scrollTo(0, 0); return; }
      if (a === 'dspmsave') { readManual(); var M = s.man, tg = D.bucket(M.target);
        if (!tg || tg < 50 || tg > 250) { env.toast('Pick a target from 50 to 250 yd'); return; }
        if (!(M.club || '').trim()) { env.toast('Which club? Patterns are kept by club'); return; }
        var shots = M.rows.filter(function (r) { return r.c != null && r.c > 0; }).map(function (r) { return { club: (M.club || '').trim() || 'Club', target: tg, carry: r.c, total: null, offline: r.o == null ? 0 : (r.lr === 'L' ? -r.o : r.o) }; });
        if (!shots.length) { env.toast('Enter at least one carry'); return; } saveSession((M.club || 'Sim') + ' · ' + tg + ' yd', M.date, shots); return; }
      if (a === 'dspimpsave') { var I = s.imp, sh = impShots(I), G = D.clubGroups(sh), T = {}; G.forEach(function (g) { T[g.club] = D.bucket(I.targets[g.club] || g.target); });
        sh.forEach(function (x) { x.target = T[x.club] || D.bucket(x.carry); }); saveSession(I.name, I.date, sh); return; }
    }
    // v277: the page AND the distance / club rails stay where they were (the rails used to jump back to the start)
    // v277: after the picker folds up, keep its line where it was on screen (the page gets much shorter above the map)
    function pickClosed() { var el = document.getElementById('dsppick'), y0 = el ? el.getBoundingClientRect().top : null, sy = window.scrollY; keepScroll();
      var e2 = document.getElementById('dsppick'); if (e2 && y0 != null) { var t = e2.getBoundingClientRect().top; if (t < 70) window.scrollBy(0, t - Math.max(70, Math.min(y0, 120))); } else window.scrollTo(0, sy); }
    // v277: the shot card – which round / hole / shot, where it finished and why it counts as a miss, with ▶ Replay this hole
    var LIE_TXT = { fairway: 'on the fairway', rough: 'in the rough', deep: 'in deep rough', sand: 'in a bunker', hazard: 'in a hazard', trees: 'in the trees', recovery: 'in trouble', fringe: 'on the fringe', green: 'on the green', holed: 'in the hole' };
    function shotCard(p) {
      var old = document.getElementById('dspshot'); if (old) old.remove();
      var r = (env.rounds(S().who) || []).filter(function (x) { return x.id === p.rid; })[0]; if (!r) return;
      var dt = new Date(r.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }), yd = Math.round(p.from), onG = p.on, close = !onG && p.endDist <= 10;
      var where = p.holed ? 'Holed it!' : onG ? 'On the green, ' + Math.round(p.ft) + ' ft from the pin' + (p.dir ? ' (' + esc(p.dir) + ')' : '') + '.'
        : 'Finished ' + (LIE_TXT[p.endLie] || esc(p.endLie || 'off the green')) + ', ' + Math.round(p.endDist) + ' yd' + (p.dir ? ' ' + esc(p.dir) : '') + ' of the pin – missed the green.';
      var why = !onG && !p.holed ? (close ? 'Close, but it didn’t finish on the putting surface, so it counts as a missed green – even a few yards off is a miss. ' : '') +
        (src() === 'pins' ? 'The picture uses a standard green, so a ball can look closer to it than it really was.' : 'Each ball is placed by its distance from the pin and the direction entered.') : '';
      var el = document.createElement('div'); el.className = 'dspshot'; el.id = 'dspshot'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Shot');
      el.innerHTML = '<div class="dspshotin"><div class="dspshoth"><b>' + esc(r.course || 'Round') + '</b><button type="button" class="dspshotx" aria-label="Close">✕</button></div>' +
        '<p class="dspshotsub">' + esc(dt) + (r.play === 'tournament' ? ' · 🏆' : '') + ' · Hole ' + (p.hole + 1) + (p.par ? ' (par ' + p.par + ')' : '') + '</p>' +
        '<p class="dspshotl"><span class="dspk ' + (onG || p.holed ? 'w' : 'r') + '"></span>Shot ' + p.n + ' from ' + yd + ' yd' + (p.club ? ' · ' + esc(/^\d{2}$/.test(p.club) ? p.club + '°' : p.club) : '') + ' · ' + sgTxt(p.sg) + '</p>' +
        '<p class="dspshotw">' + where + '</p>' + (why ? '<p class="dspshotwhy">' + why + '</p>' : '') +
        '<button type="button" class="dspgo dspshotrp">▶ Replay this hole</button></div>';
      document.body.appendChild(el);
      el.querySelector('.dspshotx').addEventListener('click', function () { el.remove(); });
      el.addEventListener('click', function (e) { if (e.target === el) el.remove(); });
      el.querySelector('.dspshotrp').addEventListener('click', function () { el.remove(); if (fs) closeFs(); if (env.replay) env.replay(p.rid, p.hole); });
    }
    function keepScroll() { var y = window.scrollY, rl = [].map.call(document.querySelectorAll('.dsppage .dspyds'), function (r) { return r.scrollLeft; });
      var pg0 = document.querySelector('.dsppage'), ph = pg0 ? pg0.offsetHeight : 0; env.render();
      [].forEach.call(document.querySelectorAll('.dsppage .dspyds'), function (r, i) { if (rl[i] != null) { r.scrollLeft = rl[i]; r.dispatchEvent(new Event('scroll')); } });
      var pg = document.querySelector('.dsppage'); if (pg && ph && y > 0 && document.documentElement.scrollHeight - window.innerHeight < y) pg.style.minHeight = ph + 'px'; // a shorter page would pull the view up
      window.scrollTo(0, y); }
    document.addEventListener('change', function (ev) {
      var t = ev.target; if (!t) return;
      if (t.id === 'dspfile') { if (ro()) return; var f = t.files && t.files[0]; if (!f) return; var rd = new FileReader(); rd.onload = function () { readFile(String(rd.result)); }; rd.onerror = function () { env.toast('Could not read that file'); }; rd.readAsText(f); t.value = ''; return; }
      var k = t.getAttribute('data-dsp'); if (!k) return; var I = S().imp; if (!I) return;
      if (k === 'map') I.map[t.getAttribute('data-k')] = +t.value;
      else if (k === 'flip') I.flip = t.checked; else if (k === 'meters') I.map.meters = t.checked;
      else if (k === 'target') { I.targets[t.getAttribute('data-k')] = +t.value; return; }
      else if (k === 'name') { I.name = t.value; return; } else if (k === 'date') { I.date = t.value; return; }
      keepScroll();
    });

    // ---------- the animation ----------
    // world = green frame in yards (x right, y away). Camera { cx, cy, s (px per yd) }.
    // v248 distance groups by pin location: under 120 white, 120–169 red, 170+ blue (ball and tracer the same colour)
    // v260: four groups – short wedge white, long wedge orange (v261: the ring is yellow), mid approach red, long approach blue
    var GCOL = [{ fill: '#fff', edge: 'rgba(0,0,0,.5)', tr: 'rgba(255,255,255,A)' }, { fill: '#ff9a1f', edge: '#8a4a00', tr: 'rgba(255,154,31,A)' }, { fill: '#e0313f', edge: '#7d1019', tr: 'rgba(224,49,63,A)' }, { fill: '#1f73c9', edge: '#0d3d6e', tr: 'rgba(31,115,201,A)' }];
    var COL = { rough: '#2f6e35', rough2: '#2a6530', fw: '#4f9a45', fw2: '#58a34d', green: '#5cb85c', collar: '#4aa64b', edge: '#2e7d32', sand: '#efe2b8', sandEdge: '#cdbb86', red: '#e0313f', ell: '#ffe066' };
    function cams(W, H, yd, pin) {
      var wide = { cx: 0, cy: (-yd - 14 + 24) / 2, s: Math.min(H / (yd + 38), W / 60) };
      var close = { cx: 0, cy: 0, s: Math.min(W / 60, H / 58) };
      return { wide: wide, close: close };
    }
    // v250 (Scott: balls far left in the rough went off the screen): the close-up fits every ball and the whole ring, below the label,
    // zooming out to at most half the usual size; anything still outside (a shank) is drawn pinned to the edge.
    function fitClose(W, H, A, pin, base, green, top) {
      var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, add = function (x, y) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
      if (green) { add(-D.GREEN.rx - 3, -D.GREEN.ry - 3); add(D.GREEN.rx + 3, D.GREEN.ry + 3); } else { add(pin.x - 12, pin.y - 12); add(pin.x + 12, pin.y + 12); }
      A.show.forEach(function (p) { add(pin.x + p.dx, pin.y + p.dy); });
      if (A.ell) { var e = A.ell, r = Math.max(e.rx, e.ry); add(pin.x + e.cx - r, pin.y + e.cy - r); add(pin.x + e.cx + r, pin.y + e.cy + r); }
      var TOP = top == null ? 52 : top, PAD = 14, sc = Math.min((W - 2 * PAD) / (x1 - x0), (H - TOP - PAD) / (y1 - y0));
      sc = Math.max(base.s * 0.5, Math.min(base.s, sc));
      if (sc >= base.s && x0 >= base.cx - W / 2 / base.s + 2 && x1 <= base.cx + W / 2 / base.s - 2 && y1 <= base.cy + (H / 2 - TOP) / base.s && y0 >= base.cy - H / 2 / base.s + 2) return base; // already fits
      var mx = (x0 + x1) / 2, my = (y0 + y1) / 2; return { cx: mx, cy: my - (TOP - PAD) / 2 / sc, s: sc };
    }
    function edgeClamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
    function lerpCam(a, b, t) { var e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; return { cx: a.cx + (b.cx - a.cx) * e, cy: a.cy + (b.cy - a.cy) * e, s: Math.exp(Math.log(a.s) + (Math.log(b.s) - Math.log(a.s)) * e) }; }
    function drawScene(ctx, W, H, cam, yd, pin, noFlag, gR) { // v247 gR = rounds: a round green of radius gR yd with rings, no bunkers (real greens all differ)
      var X = function (x) { return W / 2 + (x - cam.cx) * cam.s; }, Y = function (y) { return H / 2 - (y - cam.cy) * cam.s; }, G = D.GREEN;
      ctx.fillStyle = COL.rough; ctx.fillRect(0, 0, W, H);
      // fairway: from behind the ball to the front of the green, mown stripes every 10 yd
      if (!gR) { // v248: rounds draw no fairway or green – just rings around the pin
      var fy0 = pin.y - yd - 15, fy1 = -G.ry + 4; ctx.save(); ctx.beginPath(); ctx.moveTo(X(-G.lane), Y(fy0));
      for (var q = 0; q <= 20; q++) { var yy = -G.ry - 6 + 10 * q / 20; ctx.lineTo(X(-D.laneHalf(yy, G)), Y(yy)); }
      for (q = 20; q >= 0; q--) { yy = -G.ry - 6 + 10 * q / 20; ctx.lineTo(X(D.laneHalf(yy, G)), Y(yy)); }
      ctx.lineTo(X(G.lane), Y(fy0)); ctx.closePath(); ctx.clip();
      for (var y = fy0, i = 0; y < fy1; y += 10, i++) { ctx.fillStyle = i % 2 ? COL.fw : COL.fw2; var y2 = Math.min(fy1, y + 10); ctx.fillRect(X(-G.lane) - 1, Y(y2), 2 * G.lane * cam.s + 2, (y2 - y) * cam.s + 1); }
      ctx.restore(); }
      // distance arcs from the pin (50 / 100 / 150 / …)
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1; ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = '600 ' + 10 + 'px -apple-system, system-ui, sans-serif'; ctx.textAlign = 'center';
      for (var r = 50; r <= yd + 10; r += 50) { var rp = r * cam.s; if (rp > 4 * W) continue; ctx.beginPath(); ctx.arc(X(pin.x), Y(pin.y), rp, Math.PI * 0.62, Math.PI * 0.38, true); ctx.stroke(); var ly = Y(pin.y - r); if (ly > 10 && ly < H - 4) ctx.fillText(r, X(-G.lane) - 12, ly + 3); }
      ctx.restore();
      // bunkers, green, collar, flag
      if (gR) { // v248 (Scott): round shots are measured from the target, so no green – rings every 15 ft and the real hit / miss spots
        ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.setLineDash([3, 3]); ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.font = '600 10px -apple-system, system-ui, sans-serif'; ctx.textAlign = 'left';
        for (var rg = 5; rg <= 25; rg += 5) { ctx.beginPath(); ctx.arc(X(pin.x), Y(pin.y), rg * cam.s, 0, 7); ctx.stroke(); if (rg % 10 === 0 && rg * cam.s > 26) ctx.fillText(rg * 3 + '’', X(pin.x) + rg * cam.s * 0.72 + 3, Y(pin.y) + rg * cam.s * 0.72); } ctx.restore(); }
      else G.bunkers.forEach(function (b) { ctx.fillStyle = COL.sand; ctx.strokeStyle = COL.sandEdge; ctx.lineWidth = 1; ell(ctx, X(b.x), Y(b.y), b.rx * cam.s, b.ry * cam.s, b.rot); ctx.fill(); ctx.stroke(); });
      if (!gR) { ctx.fillStyle = COL.collar; ell(ctx, X(0), Y(0), (G.rx + G.fringe) * cam.s, (G.ry + G.fringe) * cam.s, 0); ctx.fill();
        ctx.fillStyle = COL.green; ctx.strokeStyle = COL.edge; ctx.lineWidth = 1.2; ell(ctx, X(0), Y(0), G.rx * cam.s, G.ry * cam.s, 0); ctx.fill(); ctx.stroke(); }
      if (noFlag) return { X: X, Y: Y };
      var fx = X(pin.x), fy = Y(pin.y), fh = Math.max(12, Math.min(26, 2.2 * cam.s));
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(fx, fy, Math.max(1.8, 0.35 * cam.s), 0, 7); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - fh); ctx.stroke();
      ctx.fillStyle = COL.red; ctx.beginPath(); ctx.moveTo(fx, fy - fh); ctx.lineTo(fx + fh * 0.55, fy - fh * 0.78); ctx.lineTo(fx, fy - fh * 0.56); ctx.closePath(); ctx.fill();
      return { X: X, Y: Y };
    }
    function ell(ctx, x, y, rx, ry, rotDeg) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), -(rotDeg || 0) * Math.PI / 180, 0, 2 * Math.PI); }
    // one pin's timeline. quick = start on the green view with short flights.
    function timeline(quick) { return quick ? { zoom: [0, 0], fly0: 0, flyGap: 0.9, flyDur: 0.65, ell: 0, ellDur: 0.5, end: 0 } : { zoom: [0, 0], fly0: 0.35, flyGap: 2.3, flyDur: 1.25, ell: 0, ellDur: 0.8, end: 0 }; }
    function mount() { chipRows(); fsPlace(); mountTop(); mountGreen(); bindTapToFs(); }
    // ---------- v259 (Scott): full screen – a tap plays the picture full screen; swipe down (or ✕, or Esc) closes it ----------
    // The picture's box is moved to <body> while full screen (the frosted cards' backdrop-filter would trap position: fixed).
    function fsId() { return fs === 'green' ? 'dspgwrap' : 'dspcvwrap'; }
    function openFs(which) { if (!fs) fsY = window.scrollY || 0; fs = which; }
    function pgAimSet(v) { var A0 = data().A; if (!A0 || !A0.pin) return; var from = pgAim(A0); S().raim = v; anim = { from: from }; keepScroll(); } // slides from the old aim
    function pgToggle(g) { var s = S(), o = (s.rgoff || [false, false, false, false]).slice(); o[g] = !o[g]; s.rgoff = o; anim = null; keepScroll(); } // redraws, finished
    function closeFs() {
      if (!fs) return; fs = null; [].forEach.call(document.querySelectorAll('body > .dspfs'), function (n) { n.parentNode.removeChild(n); });
      document.body.classList.remove('dspfsopen'); anim = null; gAnim = null; gen++; gGen++; env.render(); window.scrollTo(0, fsY);
    }
    function fsPlace() {
      var cur = fs ? document.getElementById(fsId()) : null, was = !!document.querySelector('body > .dspfs'); // v270: already open → no slide-in (an option change re-renders it; replaying the slide flashed the page)
      [].forEach.call(document.querySelectorAll('body > .dspfs'), function (n) { if (n !== cur) n.parentNode.removeChild(n); }); // left over from an earlier render
      if (!cur) { fs = null; document.body.classList.remove('dspfsopen'); return; }
      document.body.classList.add('dspfsopen'); if (cur.parentNode !== document.body) { cur.classList.add('dspfs'); if (!was) cur.classList.add('dspfsin'); document.body.appendChild(cur); }
      if (cur._fsb) return; cur._fsb = 1;
      var x = cur.querySelector('.dspfsx'); if (x) x.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); closeFs(); });
      [].forEach.call(cur.querySelectorAll('[data-fsaim]'), function (bt) { bt.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); pgAimSet(bt.getAttribute('data-fsaim')); }); }); // v262
      [].forEach.call(cur.querySelectorAll('[data-fsgrp]'), function (bt) { bt.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); pgToggle(+bt.getAttribute('data-fsgrp')); }); }); // v260
      var y0 = null, dy = 0, t0 = 0;
      cur.addEventListener('touchstart', function (ev) { if (ev.touches.length !== 1) { y0 = null; return; } y0 = ev.touches[0].clientY; dy = 0; t0 = Date.now(); cur.style.transition = 'none'; }, { passive: true });
      cur.addEventListener('touchmove', function (ev) { if (y0 == null) return; dy = Math.max(0, ev.touches[0].clientY - y0); cur.style.transform = dy ? 'translateY(' + dy + 'px)' : ''; cur.style.opacity = String(1 - Math.min(0.5, dy / 700)); if (ev.cancelable) ev.preventDefault(); }, { passive: false });
      var end = function () { if (y0 == null) return; var v = dy / Math.max(1, Date.now() - t0); y0 = null; cur.style.transition = 'transform .22s ease, opacity .22s ease';
        if (dy > 110 || (dy > 40 && v > 0.5)) { cur.style.transform = 'translateY(100%)'; cur.style.opacity = '0'; setTimeout(closeFs, 210); } else { cur.style.transform = ''; cur.style.opacity = ''; } };
      cur.addEventListener('touchend', end); cur.addEventListener('touchcancel', end);
    }
    // tap a picture (not full screen yet) to play it full screen
    function bindTapToFs() {
      [['dspcv', 'top'], ['dspgc', 'green']].forEach(function (q) { var c = document.getElementById(q[0]); if (!c || c._fst) return; c._fst = 1; c.style.cursor = 'zoom-in';
        c.addEventListener('click', function (ev) { var hp = q[1] === 'top' ? hitAt(c, ev) : null; if (hp) { ev.stopPropagation(); shotCard(hp); return; }
          if (fs) return; if (q[1] === 'top') anim = { play: true }; else gAnim = { play: true }; openFs(q[1]); mount(); }); });
    }
    document.addEventListener('keydown', function (ev) { if (fs && (ev.key === 'Escape' || ev.key === 'Esc')) closeFs(); });
    var fsRz = 0; window.addEventListener('resize', function () { if (!fs) return; clearTimeout(fsRz); fsRz = setTimeout(function () { if (fs) { mountTop(); mountGreen(); } }, 150); });
    function fsCanvas(cv, which) { return fs === which && cv.parentNode && cv.parentNode.classList.contains('dspfs'); }
    // v248: chip rows stay on one line; the chosen chip is scrolled into view and a » shows (and scrolls) when there are more to the right
    function chipRows() {
      [].forEach.call(document.querySelectorAll('.dsppage .dspyds'), function (row) {
        var w = row.parentNode; if (!w.classList.contains('dspydwrap')) { w = document.createElement('div'); w.className = 'dspydwrap'; row.parentNode.insertBefore(w, row); w.appendChild(row);
          var m = document.createElement('button'); m.type = 'button'; m.className = 'dspmore'; m.setAttribute('aria-label', 'More to the right'); m.textContent = '»';
          m.addEventListener('click', function (ev) { ev.stopPropagation(); row.scrollBy ? row.scrollBy({ left: row.clientWidth * 0.7, behavior: 'smooth' }) : (row.scrollLeft += row.clientWidth * 0.7); }); w.appendChild(m); }
        var upd = function () { w.classList.toggle('more', row.scrollWidth - row.scrollLeft - row.clientWidth > 6); };
        var sel = row.querySelector('.sel'); if (sel) { var x = sel.offsetLeft - row.offsetLeft, right = x + sel.offsetWidth; if (right > row.clientWidth - 34 || x < row.scrollLeft) row.scrollLeft = Math.max(0, right - row.clientWidth + 44); }
        row.addEventListener('scroll', upd, { passive: true }); upd();
      });
    }
    function mountTop() {
      var cv = document.getElementById('dspcv'); if (!cv) return; var d = data(), A = d.A; if (!A || !A.ok) return;
      var FS = fsCanvas(cv, 'top'); if (FS) cv.style.height = '';
      var W = cv.clientWidth || 360, H = FS ? (cv.clientHeight || window.innerHeight - 140) : Math.round(W * (A.rounds && A.pin ? 0.86 : 1.12)), dpr = window.devicePixelRatio || 1; cv.width = W * dpr; cv.height = H * dpr; if (!FS) cv.style.height = H + 'px';
      var ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (rafId) cancelAnimationFrame(rafId); rafId = 0; var my = ++gen;
      var s = S(), reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (A.rounds) s = { pin: A.pin || 'center' }; // v247: round finishes around the pin, drawn at the centre; v248 a pin location's shots at that pin on the green
      if (A.rounds && A.pin) { // v260 (Scott): pin location = the green only, one distance group at a time, balls drop and hop like the sim's
        var pin0 = D.pinOf(A.pin), vis = pgVis(), band = 0, H2 = H, vshow = A.show.filter(function (p) { return vis[p.g]; }), aimP = pgAim(A), from = anim && anim.from ? anim.from : null, ax = aimP.x - pin0.x, ay = aimP.y - pin0.y;
        var e0 = vshow.length >= 5 ? D.ellipse(vshow.map(function (p) { return { dx: p.dx, dy: p.dy }; })) : null, ring = []; // the ring on screen too, at the flag and at the aim
        if (e0) for (var ri = 0; ri < 24; ri++) { var th = ri * Math.PI / 12, rr = -e0.rot * Math.PI / 180, ux = e0.rx * Math.cos(th), uy = e0.ry * Math.sin(th); ring.push({ dx: e0.cx + ux * Math.cos(rr) + uy * Math.sin(rr), dy: e0.cy - ux * Math.sin(rr) + uy * Math.cos(rr) }); }
        vshow = vshow.concat(ring); vshow = vshow.concat(vshow.map(function (p) { return { dx: p.dx + ax, dy: p.dy + ay }; })).concat(from ? vshow.map(function (p) { return { dx: p.dx + from.x - pin0.x, dy: p.dy + from.y - pin0.y }; }) : []);
        var cam0 = fitClose(W, H2, { show: vshow, ell: null }, pin0, gCam(W, H2), true, 14); // every ball (here and where it moves to) on screen
        cam0 = { cx: cam0.cx, cy: cam0.cy + band / 2 / cam0.s, s: cam0.s }; // the green sits below the band of yardage labels
        var drop = !!(anim && anim.play && !anim.from);
        if (!anim || !(anim.play || anim.from) || reduce) { pgFrame(ctx, W, H, cam0, A, pin0, 1e9, vis, aimP, null, false); anim = null; return; } anim = null; var tp0 = performance.now();
        var pstep = function (now) { if (my !== gen) return; if (!document.getElementById('dspcv') || view.screen !== 'disp') { rafId = 0; return; }
          var t = (now - tp0) / 1000, end = pgFrame(ctx, W, H, cam0, A, pin0, t, vis, aimP, from, drop); if (t > end) { rafId = 0; return; } rafId = requestAnimationFrame(pstep); };
        rafId = requestAnimationFrame(pstep); return;
      }
      var order = anim && anim.all && !A.rounds ? D.PINS.map(function (p) { return p.k; }) : [s.pin];
      if (!anim || !anim.play || reduce) { frame(ctx, W, H, A, D.pinOf(s.pin), 1e9, true, d); anim = null; return; }
      var st = { i: 0, t0: performance.now(), quick: !!anim.quick, order: order }; anim = null;
      function step(now) {
        if (my !== gen) return; var c = document.getElementById('dspcv'); if (!c || view.screen !== 'disp') { rafId = 0; return; }
        var pk = st.order[st.i], t = (now - st.t0) / 1000, done = frame(ctx, W, H, A, D.pinOf(pk), t, st.quick, d);
        if (done && t > done + (st.order.length > 1 ? 0.8 : 0)) {
          if (st.i + 1 < st.order.length) { st.i++; st.t0 = now; st.quick = true; } else { rafId = 0; caption(A, pk); return; }
        }
        if (st.order.length > 1) caption(A, pk);
        rafId = requestAnimationFrame(step);
      }
      rafId = requestAnimationFrame(step);
    }
    function caption(A, pk) {
      if (A.rounds) return;
      var P = A.pins.filter(function (p) { return p.k === pk; })[0], el = document.getElementById('dspcap'); if (!P || !el) return;
      el.innerHTML = '<b>' + esc(P.name) + ' pin</b><span>' + Math.round(P.greenPct) + '% on the green · ' + Math.round(P.medFt) + '’ median · <em class="' + D.sgTone(P.sg) + '">' + sgTxt(P.sg) + '</em></span>';
    }
    // draw time t (s) of one pin's animation; returns the time it finishes
    // v277 (Scott: "tap on any miss … and have the option for a hole replay"): where each round ball was last drawn, for tapping
    var hitPts = [];
    function hitAt(cv, ev) { if (!hitPts.length || hitPts.cv !== cv.id) return null; var r = cv.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top, best = null, bd = 18 * 18;
      hitPts.forEach(function (h) { var d = (h.x - x) * (h.x - x) + (h.y - y) * (h.y - y); if (d < bd) { bd = d; best = h.p; } }); return best; }
    function frame(ctx, W, H, A, pin, t, quick, d) {
      hitPts = []; hitPts.cv = 'dspcv';
      var PG = A.rounds && A.pin, MV = PG && A.best && A.best.move ? A.best : null, mvx = MV ? MV.aim.x - pin.x : 0, mvy = MV ? MV.aim.y - pin.y : 0; // PG: by pin location (v248); MV: v259 slide to the best aim
      var fitA = MV ? { show: A.show.concat(A.show.map(function (p) { return { dx: p.dx + mvx, dy: p.dy + mvy }; })), ell: A.ell } : A;
      var yd = A.yd, C = cams(W, H, yd, pin), n = A.show.length, _fit = (C.close = fitClose(W, H, fitA, pin, C.close, !(A.rounds && !A.pin))), T = timeline(quick), orig = { x: pin.x, y: pin.y - yd };
      if (PG) C.wide = { cx: pin.x * 0.5, cy: pin.y + (-yd - 14 + 26) / 2, s: Math.min(H / (yd + 42), W / 60) }; // keep the whole green in view from the longest shot
      var spread = T.flyGap + (PG ? 0.6 : 0), last = T.fly0 + spread + T.flyDur, zoom0 = quick ? -1 : last + 0.15, zoomDur = 1.1, ellT = quick ? last + 0.1 : zoom0 + zoomDur + 0.05, end = ellT + T.ellDur;
      var cam = quick ? C.close : t < zoom0 ? C.wide : lerpCam(C.wide, C.close, Math.min(1, (t - zoom0) / zoomDur));
      var mv0 = end + 0.7, mvDur = 1.4, mk = MV ? Math.max(0, Math.min(1, (t - mv0) / mvDur)) : 0, mz = mk < 0.5 ? 2 * mk * mk : 1 - Math.pow(-2 * mk + 2, 2) / 2, ox = mvx * mz, oy = mvy * mz;
      if (quick) orig = { x: pin.x, y: pin.y - 40 };
      var P = drawScene(ctx, W, H, cam, yd, pin, false, A.rounds && !PG ? 1 : 0), X = P.X, Y = P.Y, bs = Math.max(2.2, Math.min(4.2, 0.55 * cam.s));
      // tracers fade once the camera starts to move
      var trA = quick ? Math.max(0, 1 - Math.max(0, t - last) / 0.6) : t < zoom0 ? 1 : Math.max(0, 1 - (t - zoom0) / 0.6);
      for (var i = 0; i < n; i++) {
        var p = A.show[i], lx = pin.x + p.dx + ox, ly = pin.y + p.dy + oy, t0 = T.fly0 + (PG ? T.flyGap * i / n + 0.3 * p.g : spread * i / n), u = (t - t0) / T.flyDur; if (u <= 0) continue;
        if (PG && !quick) orig = { x: pin.x, y: pin.y - p.from }; var gc = PG ? GCOL[p.g] : null; // each group flies from its own distance, in its colour
        var on = p.on != null ? p.on : D.onGreen(lx, ly), k = Math.min(1, u), ex = orig.x + (lx - orig.x) * k, ey = orig.y + (ly - orig.y) * k, hgt = Math.sin(Math.PI * k) * (quick ? 4 : 9);
        if (trA > 0) { ctx.strokeStyle = gc ? gc.tr.replace('A', (0.55 * trA).toFixed(3)) : 'rgba(255,255,255,' + (0.22 * trA).toFixed(3) + ')'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X(orig.x), Y(orig.y));
          for (var q = 1; q <= 12; q++) { var kk = k * q / 12; ctx.lineTo(X(orig.x + (lx - orig.x) * kk), Y(orig.y + (ly - orig.y) * kk) - Math.sin(Math.PI * kk) * (quick ? 4 : 9) * cam.s * 0.25); } ctx.stroke(); }
        var bx = X(ex), by = Y(ey) - hgt * cam.s * 0.25; if (u >= 1) { bx = edgeClamp(bx, 7, W - 7); by = edgeClamp(by, 7, H - 7); } // pinned to the edge if still off screen
        if (u < 1) { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.arc(X(ex), Y(ey), bs * 0.8, 0, 7); ctx.fill(); }
        if (gc) { ctx.fillStyle = gc.fill; ctx.strokeStyle = gc.edge; } else { ctx.fillStyle = u >= 1 ? (on ? '#fff' : COL.red) : '#fff'; ctx.strokeStyle = u >= 1 ? (on ? 'rgba(0,0,0,.45)' : '#7d1019') : 'rgba(0,0,0,.35)'; } ctx.lineWidth = 0.8;
        var dim = MV && mk >= 1 && !D.onGreen(lx, ly); if (dim) ctx.globalAlpha = 0.38; // v259: after the slide, the balls that would miss the green fade
        ctx.beginPath(); ctx.arc(bx, by, bs * (u < 1 ? 1 + 0.35 * Math.sin(Math.PI * k) : 1), 0, 7); ctx.fill(); ctx.stroke(); if (dim) ctx.globalAlpha = 1;
        if (u >= 1 && p.rid) hitPts.push({ x: bx, y: by, p: p });
      }
      // the dispersion shape draws itself
      if (t > ellT && A.ell) { var e = A.ell, pr = Math.min(1, (t - ellT) / T.ellDur), cx = X(pin.x + e.cx + ox), cy = Y(pin.y + e.cy + oy);
        if (mk > 0) { // v259: where they really went stays as a dashed ring, a line to the best aim
          var gx = X(pin.x + e.cx), gy = Y(pin.y + e.cy); ctx.save(); ctx.strokeStyle = 'rgba(255,224,102,.75)'; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]); ctx.beginPath();
          ctx.ellipse(gx, gy, e.rx * cam.s, e.ry * cam.s, -e.rot * Math.PI / 180, 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]); ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.moveTo(X(pin.x), Y(pin.y)); ctx.lineTo(X(pin.x + ox), Y(pin.y + oy)); ctx.stroke(); ctx.restore(); }
        ctx.save(); ctx.strokeStyle = COL.ell; ctx.lineWidth = 2.2; ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 3; ctx.beginPath();
        ctx.ellipse(cx, cy, e.rx * cam.s, e.ry * cam.s, -e.rot * Math.PI / 180, 0, 2 * Math.PI * pr); ctx.stroke(); ctx.restore();
        if (mk > 0) { var amx = X(pin.x + ox), amy = Y(pin.y + oy); ctx.save(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 2;
          ctx.beginPath(); ctx.arc(amx, amy, 7, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(amx, amy, 2, 0, 7); ctx.stroke(); ctx.restore(); }
        if (pr >= 1) { var pv = A.rounds ? { name: A.pin ? D.PIN_NAME[A.pin] + ' pins' : 'From ' + A.yd + ' yd', sg: A.sg, greenPct: A.onPct, medFt: A.medFt } : A.pins.filter(function (x) { return x.k === pin.k; })[0];
          if (MV && mk >= 1) pv = { l1: 'Best aim: ' + D.aimText(MV.aim, pin).replace(/ of the flag$/, '') + ' · saves ' + MV.gain.toFixed(2), l2: 'SG ' + sgTxt(MV.sg) + ' → ' + sgTxt(MV.sg2) + ' · greens ' + Math.round(MV.onPct) + '% → ' + Math.round(MV.onPct2) + '%' };
          badge(ctx, W, pv, d); }
      }
      if (t > ellT + T.ellDur && !A.ell && A.rounds) badge(ctx, W, { name: A.pin ? D.PIN_NAME[A.pin] + ' pins' : 'From ' + A.yd + ' yd', sg: A.sg, greenPct: A.onPct, medFt: A.medFt }, d); // v247: too few for a shape
      return MV ? mv0 + mvDur + 0.1 : end;
    }
    function badge(ctx, W, P, d) {
      var txt = P.l1 || P.name + ' · ' + sgTxt(P.sg), t2 = P.l2 || Math.round(P.greenPct) + '% on the green · ' + Math.round(P.medFt) + '’ median';
      ctx.save(); ctx.font = '600 13px -apple-system, system-ui, sans-serif'; var w = Math.max(ctx.measureText(txt).width, (ctx.font = '400 11px -apple-system, system-ui, sans-serif', ctx.measureText(t2).width)) + 20;
      ctx.fillStyle = 'rgba(20,28,24,.72)'; rr(ctx, 10, 10, w, 40, 9); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '600 13px -apple-system, system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillText(txt, 20, 28);
      ctx.font = '400 11px -apple-system, system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillText(t2, 20, 43); ctx.restore();
    }
    function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
    // ---------- Approach strategy: the green, 9 pins, balls dropping in on the chosen one ----------
    // ---------- v260 (Scott): Pin location – zoomed on the green. Each distance group in turn: its yardage appears at the top in the balls'
    // colour (v260 four groups: short wedge white, long wedge yellow, mid approach red, long approach blue), its balls drop onto the green and hop, then its own 8-of-10 ring. Buttons turn groups on / off.
    var PG_NAME = ['Short wedge', 'Long wedge', 'Mid approach', 'Long approach'], PG_RANGE = ['40–80', '80–120', '120–160', '160–200'], PG_ALL = [0, 1, 2, 3];
    function pgVis() { var o = S().rgoff || []; return [!o[0], !o[1], !o[2], !o[3]]; }
    function pgGroups(A, vis) { return PG_ALL.filter(function (g) { return vis[g] && A.show.some(function (p) { return p.g === g; }); }).map(function (g) {
      var L = A.show.filter(function (p) { return p.g === g; }), F = L.map(function (p) { return Math.round(p.from); }), lo = Math.min.apply(null, F), hi = Math.max.apply(null, F);
      return { g: g, L: L, ell: L.length >= 5 ? D.ellipse(L.map(function (p) { return { dx: p.dx, dy: p.dy }; })) : null, txt: (lo === hi ? lo : lo + '–' + hi) + ' yd · ' + L.length + ' shot' + (L.length === 1 ? '' : 's') }; }); }
    // v261 (Scott: easier to read): no text on the picture. Each group's balls drop together (like the sim), the next group right after,
    // then one 8-of-10 ring around every shot being shown (5+ shots). The legend under the picture says which colour is which yardage.
    // v262: aim = where the shots shown are aimed (the flag for Actual). drop: they drop at the flag, the ring draws, then they slide to the aim.
    // from: they slide from that aim (Aim switched). Neither: drawn where they end up.
    function pgFrame(ctx, W, H, cam, A, pin, t, vis, aim, from, drop) {
      aim = aim || pin; var moved = Math.abs(aim.x - pin.x) > 0.5 || Math.abs(aim.y - pin.y) > 0.5;
      var P = drawScene(ctx, W, H, cam, A.yd, pin, true), X = P.X, Y = P.Y, bs = Math.max(2.6, Math.min(5, 0.6 * cam.s)), G = pgGroups(A, vis);
      var FALL = 0.32, SPREAD = 0.22, HOP = [[0.2, 10], [0.14, 3.5]], NEXT = 0.45, settle = FALL + SPREAD + HOP[0][0] + HOP[1][0], ELL = 0.55;
      var shown = [], ellT = G.length ? (G.length - 1) * NEXT + settle + 0.05 : 0, MOVE = 0.9; hitPts = []; hitPts.cv = 'dspcv';
      if (!drop) { t = from ? t + ellT + ELL : 1e9; } // no drop: already landed
      var mv0 = from ? ellT + ELL : ellT + ELL + 0.35, mk = Math.max(0, Math.min(1, (t - mv0) / MOVE)), ez = mk < 0.5 ? 2 * mk * mk : 1 - Math.pow(-2 * mk + 2, 2) / 2;
      var sx = from ? from.x : pin.x, sy = from ? from.y : pin.y, ox = sx + (aim.x - sx) * ez - pin.x, oy = sy + (aim.y - sy) * ez - pin.y;
      G.forEach(function (gr, k) {
        var tg = t - k * NEXT, n = gr.L.length, gc = GCOL[gr.g];
        gr.L.forEach(function (q, i) { shown.push(q);
          var lx = pin.x + q.dx + ox, ly = pin.y + q.dy + oy, u = tg - SPREAD * i / Math.max(1, n); if (u <= 0) return;
          var bx = edgeClamp(X(lx), 7, W - 7), by = edgeClamp(Y(ly), 7, H - 7), lift = 0, sc = 1;
          if (u < FALL) { var f = u / FALL; lift = (1 - f) * (1 - f) * 40; sc = 1 + 0.9 * (1 - f); ctx.fillStyle = 'rgba(0,0,0,' + (0.12 + 0.2 * f).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(bx, by, bs * (0.6 + 0.5 * f), 0, 7); ctx.fill(); }
          else { var a = u - FALL; for (var j = 0; j < HOP.length; j++) { if (a < HOP[j][0]) { var z = a / HOP[j][0]; lift = 4 * z * (1 - z) * HOP[j][1]; break; } a -= HOP[j][0]; }
            if (lift > 0.3) { ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.arc(bx, by, bs * 0.8, 0, 7); ctx.fill(); } }
          ctx.fillStyle = gc.fill; ctx.strokeStyle = gc.edge; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.arc(bx, by - lift, bs * sc, 0, 7); ctx.fill(); ctx.stroke();
          if (q.rid) hitPts.push({ x: bx, y: by, p: q });
        });
      });
      // the flag on top of the balls
      var fx = X(pin.x), fy = Y(pin.y), fh = 26; ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(fx, fy, 2.4, 0, 7); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - fh); ctx.stroke();
      ctx.fillStyle = COL.red; ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(fx, fy - fh); ctx.lineTo(fx + 14, fy - fh + 5); ctx.lineTo(fx, fy - fh + 10); ctx.closePath(); ctx.fill(); ctx.stroke();
      // one ring around everything shown
      var e = shown.length >= 5 ? D.ellipse(shown.map(function (q) { return { dx: q.dx, dy: q.dy }; })) : null;
      if (e && (moved || from) && mk > 0) { ctx.save(); ctx.strokeStyle = 'rgba(255,224,102,.7)'; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]); ctx.beginPath(); // where they really went
        ctx.ellipse(X(pin.x + e.cx), Y(pin.y + e.cy), e.rx * cam.s, e.ry * cam.s, -e.rot * Math.PI / 180, 0, 2 * Math.PI); ctx.stroke(); ctx.restore(); }
      var c0 = pin; // v264 (Scott: "you had it right the first time"): ◎ = where to aim (the flag + the move); the guide runs from the flag. The ring sits off it by the player's usual miss
      if (Math.abs(ox) > 0.3 || Math.abs(oy) > 0.3) aimGuide(ctx, X, Y, c0, ox, oy);
      if (Math.abs(ox) > 0.3 || Math.abs(oy) > 0.3) { var amx = X(c0.x + ox), amy = Y(c0.y + oy); ctx.save(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 2; // the aim point
        ctx.beginPath(); ctx.arc(amx, amy, 7, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(amx, amy, 2, 0, 7); ctx.stroke(); ctx.restore(); }
      if (e && t > ellT) { var pr = Math.min(1, (t - ellT) / ELL); ctx.save(); ctx.strokeStyle = COL.ell; ctx.lineWidth = 2.4; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 3; ctx.beginPath();
        ctx.ellipse(X(pin.x + ox + e.cx), Y(pin.y + oy + e.cy), e.rx * cam.s, e.ry * cam.s, -e.rot * Math.PI / 180, 0, 2 * Math.PI * pr); ctx.stroke(); ctx.restore(); }
      return from ? MOVE + 0.05 : moved ? mv0 + MOVE + 0.05 : ellT + ELL + 0.05;
    }
    function pgToggles(A, how) { var vis = pgVis();
      return '<div class="dsppgt' + (how === 'fs' ? ' fs' : '') + '" role="group" aria-label="Yardage by colour – tap to show or hide">' + PG_ALL.map(function (g) { var n = A.groups ? A.groups[g] : 0, on = vis[g] && n > 0;
        return '<button type="button" class="dsppg g' + g + (on ? ' on' : '') + '" ' + (how === 'fs' ? 'data-fsgrp' : 'data-act="dsprgrp" data-v') + '="' + g + '" aria-pressed="' + on + '" aria-label="' + PG_NAME[g] + ' ' + PG_RANGE[g] + ' yards, ' + n + ' shot' + (n === 1 ? '' : 's') + '"' + (n ? '' : ' disabled') + '><i></i><span><b>' + PG_RANGE[g] + '</b><em>' + n + ' shot' + (n === 1 ? '' : 's') + '</em></span></button>'; }).join('') + '</div>'; }
    // v263 (Scott): a right-angle guide from the flag to the aim point – across at the flag's depth, then up / back to the aim – each arm
    // measured in small crisp type, end ticks and a corner mark, so the adjustment reads like a survey drawing. dx / dy in yards (right / long +).
    function aimGuide(ctx, X, Y, pin, dx, dy) { // v263: dashed arms with end ticks; each label sits off its arm on a thin leader line
      var ax = Math.abs(dx) >= 0.5, ay = Math.abs(dy) >= 0.5; if (!ax && !ay) return;
      // pin = where the guide starts (the flag, or the middle of the actual ring); v263: solid black, white labels
      var x0 = X(pin.x), y0 = Y(pin.y), xc = X(pin.x + dx), yc = y0, x1 = xc, y1 = Y(pin.y + dy), T = 4, ink = '#0b0f0c';
      ctx.save(); ctx.lineCap = 'butt'; ctx.shadowColor = 'rgba(255,255,255,.4)'; ctx.shadowBlur = 1.5; ctx.strokeStyle = ink; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(xc, yc); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.lineWidth = 1.25; ctx.beginPath(); // end ticks
      if (ax) { ctx.moveTo(x0, y0 - T); ctx.lineTo(x0, y0 + T); }
      if (ay) { ctx.moveTo(x1 - T, y1); ctx.lineTo(x1 + T, y1); } else { ctx.moveTo(xc, yc - T); ctx.lineTo(xc, yc + T); }
      if (!ax) { ctx.moveTo(x0 - T, y0); ctx.lineTo(x0 + T, y0); }
      ctx.stroke(); ctx.restore();
      // a label: box at (bx, by) anchored h = 'l' | 'r' | 'c', joined by a thin line to the point (px, py) on its arm
      var tag = function (txt, px, py, bx, by, h) { ctx.save(); ctx.font = '600 10.5px ui-monospace, "SF Mono", Menlo, Consolas, monospace'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
        var w = ctx.measureText(txt).width + 10, hh = 15, L = h === 'c' ? bx - w / 2 : h === 'r' ? bx - w : bx, top = by - hh / 2;
        var ex = Math.max(L, Math.min(L + w, px)), ey = Math.max(top, Math.min(top + hh, py)); // where the leader meets the box
        ctx.strokeStyle = '#0b0f0c'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.fillStyle = '#0b0f0c'; ctx.beginPath(); ctx.arc(px, py, 1.9, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.94)'; roundRect(ctx, L, top, w, hh, 3); ctx.fill(); ctx.strokeStyle = '#0b0f0c'; ctx.lineWidth = 0.9; ctx.stroke();
        ctx.fillStyle = '#0b0f0c'; ctx.fillText(txt, L + 5, by + 0.5); ctx.restore(); };
      var n = function (v) { return Math.round(Math.abs(v)) + ' yd'; }, right = xc > x0, down = y1 > yc;
      if (ax) { var mx = (x0 + xc) / 2; tag(n(dx) + (dx < 0 ? ' left' : ' right'), mx, yc, mx + (right ? 8 : -8), yc + 24, right ? 'r' : 'l'); } // below (the flag is above), on the side away from the other arm
      if (ay) { var my = (yc + y1) / 2; tag(n(dy) + (dy < 0 ? ' short' : ' long'), x1, my, x1 + (right ? 26 : -26), my + (down ? 6 : -6), right ? 'l' : 'r'); }
    }
    function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
    function gCam(W, H) { return { cx: 0, cy: -3.5, s: Math.min(W / 48, H / 50) }; }
    function mountGreen() {
      var cv = document.getElementById('dspgc'); if (!cv) return; var d = data(), A = d.A; if (!A || !A.ok) return;
      var FS = fsCanvas(cv, 'green'); if (FS) cv.style.height = '';
      var W = cv.clientWidth || 360, H = FS ? (cv.clientHeight || window.innerHeight - 140) : Math.round(W * 0.95), dpr = window.devicePixelRatio || 1; cv.width = W * dpr; cv.height = H * dpr; if (!FS) cv.style.height = H + 'px';
      var ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); var cam = gCam(W, H);
      if (gRaf) cancelAnimationFrame(gRaf); gRaf = 0; var my = ++gGen, s = S(), pin = A.pins.filter(function (p) { return p.k === s.pin; })[0] || A.pins[4];
      var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      var m = aimMode(), aim = aimOf(pin, m), from = gAnim && gAnim.move ? gAnim.from : null;
      var fitPts = A.show.concat(from ? A.show.map(function (p) { return { dx: p.dx + from.x - aim.x, dy: p.dy + from.y - aim.y }; }) : []);
      cam = fitClose(W, H, { show: fitPts, ell: A.ell }, aim, cam, true, 10); // v250: every ball (and where it slides from) on screen
      if (!gAnim || !gAnim.play || reduce) { gFrame(ctx, W, H, cam, A, pin, 1e9, d, aim, null, m); gAnim = null; return; }
      gAnim = null; var t0 = performance.now();
      function step(now) { if (my !== gGen || !document.getElementById('dspgc') || view.screen !== 'disp') { gRaf = 0; return; }
        var t = (now - t0) / 1000, end = gFrame(ctx, W, H, cam, A, pin, t, d, aim, from, m); if (t > end) { gRaf = 0; return; } gRaf = requestAnimationFrame(step); }
      gRaf = requestAnimationFrame(step);
    }
    // t = seconds since the tap; returns the time it's finished. Each ball falls in, lands, hops twice where it landed.
    // aim = where the pattern is aimed; from = the aim it slides over from (switching Aim), else the balls drop in. m = 'flag' | 'gir' | 'sg'
    function gFrame(ctx, W, H, cam, A, pin, t, d, aim, from, m) {
      aim = aim || pin; var P = drawScene(ctx, W, H, cam, A.yd, pin, true), X = P.X, Y = P.Y, n = A.show.length, bs = Math.max(2.4, Math.min(4.4, 0.55 * cam.s));
      var FALL = 0.32, SPREAD = 1.0, HOP = [[0.2, 10], [0.14, 3.5]], settle = FALL + SPREAD + HOP[0][0] + HOP[1][0], ellT = settle + 0.05, ellDur = 0.55, end = ellT + ellDur;
      var ax = aim.x, ay = aim.y, MOVE = 0.9;
      if (from) { var e0 = Math.min(1, t / MOVE), ez = e0 < 0.5 ? 2 * e0 * e0 : 1 - Math.pow(-2 * e0 + 2, 2) / 2; ax = from.x + (aim.x - from.x) * ez; ay = from.y + (aim.y - from.y) * ez; end = MOVE + 0.05; }
      for (var i = 0; i < n; i++) {
        var q = A.show[i], lx = ax + q.dx, ly = ay + q.dy, on = D.onGreen(lx, ly), tl = FALL + SPREAD * i / n, u = from ? 99 : t - tl + FALL; if (u <= 0) continue;
        var bx = edgeClamp(X(lx), 7, W - 7), by = edgeClamp(Y(ly), 7, H - 7), lift = 0, k = 1; // v250 never off the screen
        if (u < FALL) { var f = u / FALL; lift = (1 - f) * (1 - f) * 34; k = 1 + 0.9 * (1 - f); ctx.fillStyle = 'rgba(0,0,0,' + (0.12 + 0.2 * f).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(bx, by, bs * (0.6 + 0.5 * f), 0, 7); ctx.fill(); }
        else { var a = u - FALL; for (var j = 0; j < HOP.length; j++) { if (a < HOP[j][0]) { var z = a / HOP[j][0]; lift = 4 * z * (1 - z) * HOP[j][1]; break; } a -= HOP[j][0]; }
          if (lift > 0.3) { ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.arc(bx, by, bs * 0.8, 0, 7); ctx.fill(); } }
        var landed = u >= FALL; ctx.fillStyle = !landed ? '#fff' : on ? '#fff' : COL.red; ctx.strokeStyle = !landed ? 'rgba(0,0,0,.35)' : on ? 'rgba(0,0,0,.45)' : '#7d1019'; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.arc(bx, by - lift, bs * k, 0, 7); ctx.fill(); ctx.stroke();
      }
      // the flag on top of the balls, then the shape (it moves with the aim), the aim point, the label
      var fx = X(pin.x), fy = Y(pin.y), fh = 24; ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(fx, fy, 2.2, 0, 7); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - fh); ctx.stroke();
      ctx.fillStyle = D.sgTone(pin.sg) === 'bad' ? COL.red : D.sgTone(pin.sg) === 'good' ? '#2ea043' : '#f2f2f2'; ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(fx, fy - fh); ctx.lineTo(fx + 14, fy - fh + 5); ctx.lineTo(fx, fy - fh + 10); ctx.closePath(); ctx.fill(); ctx.stroke();
      var showE = from || t > ellT;
      if (showE && A.ell) { var e = A.ell, pr = from ? 1 : Math.min(1, (t - ellT) / ellDur);
        ctx.save(); ctx.strokeStyle = COL.ell; ctx.lineWidth = 2.2; ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 3; ctx.beginPath();
        ctx.ellipse(X(ax + e.cx), Y(ay + e.cy), e.rx * cam.s, e.ry * cam.s, -e.rot * Math.PI / 180, 0, 2 * Math.PI * pr); ctx.stroke(); ctx.restore(); }
      if (showE && A.ell && (Math.abs(ax - pin.x) > 0.5 || Math.abs(ay - pin.y) > 0.5)) { var ge = A.ell; ctx.save(); ctx.strokeStyle = 'rgba(255,224,102,.7)'; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]); ctx.beginPath(); // v263 the pattern at the flag, dashed
        ctx.ellipse(X(pin.x + ge.cx), Y(pin.y + ge.cy), ge.rx * cam.s, ge.ry * cam.s, -ge.rot * Math.PI / 180, 0, 2 * Math.PI); ctx.stroke(); ctx.restore(); }
      var gc0 = pin; // v264: ◎ = where to aim, the guide from the flag
      if (showE && (Math.abs(ax - pin.x) > 0.5 || Math.abs(ay - pin.y) > 0.5)) aimGuide(ctx, X, Y, gc0, ax - pin.x, ay - pin.y);
      if (showE && (Math.abs(ax - pin.x) > 0.5 || Math.abs(ay - pin.y) > 0.5)) { var mx = X(gc0.x + ax - pin.x), my = Y(gc0.y + ay - pin.y); ctx.save(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 2;
        ctx.beginPath(); ctx.arc(mx, my, 7, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(mx, my, 2, 0, 7); ctx.stroke(); ctx.restore(); }
      // v250 (Scott: the label covered shots): no label on this picture – the line under it says the same
      return end;
    }
    return { html: html, act: act, mount: mount, data: data, events: rEvents };
  };
})(this);

/* Strokewise (v135; was Pin High, before that Golf Shot Tracker) - UI (v4: shot rows + selectable SG baselines). Data lives in localStorage on the phone. */
(function () {
  'use strict';
  // Family watching a shared round (?watch=<token>): a read-only live scorecard. Nothing below runs, so this phone's own rounds,
  // backups and settings are never read or changed by the viewer.
  var LIVE_DB = (window.GOLF_CONFIG || {}).liveDb || '';
  var APP_VER = 'Strokewise ' + (SG.VERSION || ''); // v107: shown small at the bottom of Settings and Home (v150: from sg.js, the code actually running)
  if (window.LIVE && LIVE.watchId(location.search)) {
    document.title = 'Strokewise · Live'; document.body.classList.add('lvbody');
    LIVE.startViewer(document.getElementById('app'), LIVE.watchId(location.search), { base: LIVE_DB, oriole: 'img/oriole.webp' });
    return;
  }
  var KEY = 'golfsg.rounds.v1', CUR = 'golfsg.current.v1', PN = 'golfsg.player.v1', CRS = 'golfsg.courses.v1', NA = 'golfsg.nameasked.v1';
  function coursesRaw() { try { var a = JSON.parse(localStorage.getItem(CRS) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function courses() { return COURSES.migrate(coursesRaw()).courses; } // older saves: unnamed tee sets read as 'Main tees'
  (function () { var M = COURSES.migrate(coursesRaw()); if (M.changed) try { localStorage.setItem(CRS, JSON.stringify(M.courses)); } catch (e) {} })();
  function saveCourses(a) { localStorage.setItem(CRS, JSON.stringify(a)); }
  // v92 My Bag: clubs + carries + playing conditions (bag.js), stored on the phone and in backups
  var BGK = 'golfsg.bag.v1';
  function bag() { try { return BAG.norm(JSON.parse(localStorage.getItem(BGK) || 'null')); } catch (e) { return BAG.blank(); } }
  function saveBag(b, quiet) { if (typeof roGuard === 'function' && roGuard()) return; b.updated = new Date().toISOString(); localStorage.setItem(BGK, JSON.stringify(BAG.norm(b))); if (!quiet) backupDirty(3000); else backupDirty(20000); }
  function bagForBackup() { var b = bag(); return b.clubs.length ? b : null; }
  // v142 practice log: [{ id, date, player, spoke, focus, min }] – minutes per skill, per player, in the backups
  var PRK = 'golfsg.practice.v1';
  function practice() { if (typeof CO !== 'undefined' && CO && CO.ctx) return MYGAME.validPractice(CO.ctx.practice || []); try { return MYGAME.validPractice(JSON.parse(localStorage.getItem(PRK) || '[]')); } catch (e) { return []; } }
  function savePractice(list) { if (typeof roGuard === 'function' && roGuard()) return; localStorage.setItem(PRK, JSON.stringify(list)); try { if (window.STROKEWISE_WATCH) window.STROKEWISE_WATCH.changed(); } catch (e) {} /* v281: the watch's drill levels */ backupDirty(3000); }
  // v269 (Scott): tournament rounds as practice (2.5 h each, split by the round's shots) – built from the rounds, never saved
  function tourPracOf(who) { return MYGAME.tourPractice ? MYGAME.tourPractice(finishedRoundsOf(who), SG, null, practiceOf(who)) : []; } // v272: your 2-week average on tournament days
  function tourDaysOf(who) { var o = {}; finishedRoundsOf(who).forEach(function (r) { if (MYGAME.playOf(r) === 'tournament') o[pgIso(Date.parse(r.date))] = 1; }); return o; }
  function practiceOf(who) { return practice().filter(function (e) { return samePlayer(e.player || playerName(), who); }); }
  // v166 short game tests (shortgame.js): [{ id, date, player, baseline, cond, done, shots }] – per player, in the backups
  var SGK = 'golfsg.sgtests.v1';
  function sgTests() { if (typeof CO !== 'undefined' && CO && CO.ctx) return SGTEST.validTests(CO.ctx.tests || []); try { return SGTEST.validTests(JSON.parse(localStorage.getItem(SGK) || '[]')); } catch (e) { return []; } }
  function saveSgTests(list) { if (typeof roGuard === 'function' && roGuard()) return; localStorage.setItem(SGK, JSON.stringify(list)); backupDirty(3000); try { if (window.STROKEWISE_WATCH) window.STROKEWISE_WATCH.changed(); } catch (e) {} } // v312: the test runs on the watch too
  // v245 sim dispersion (dispersion.js): [{ id, date, player, source, name, shots: [{ club, target, carry, total, offline }] }] – per player, in the backups
  var SIMK = 'golfsg.sim.v1';
  function simSessions() { if (typeof CO !== 'undefined' && CO && CO.ctx) return DISP.validSessions(CO.ctx.sim || []); try { return DISP.validSessions(JSON.parse(localStorage.getItem(SIMK) || '[]')); } catch (e) { return []; } }
  function saveSimSessions(list) { if (typeof roGuard === 'function' && roGuard()) return; localStorage.setItem(SIMK, JSON.stringify(list)); backupDirty(3000); }
  function sgTestsOf(who) { return sgTests().filter(function (t) { return samePlayer(t.player || playerName(), who); }); }
  // v93 Wedges: chart of 40–110 yd (wedges.js), stored on the phone and in backups
  var WGK = 'golfsg.wedges.v1';
  function wedges() { try { return WEDGES.norm(JSON.parse(localStorage.getItem(WGK) || 'null')); } catch (e) { return WEDGES.blank(); } }
  function saveWedges(w) { if (typeof roGuard === 'function' && roGuard()) return; w.updated = new Date().toISOString(); localStorage.setItem(WGK, JSON.stringify(WEDGES.norm(w))); backupDirty(20000); }
  function wedgesForBackup() { var w = wedges(); return WEDGES.count(w) ? w : null; } // both flights, incl. entries kept from the 5-yard draft
  function courseById(id) { return courses().filter(function (c) { return c.id === id; })[0]; }
  // v178 (Scott): the tee's course rating and slope (from the course search – GolfCore – when the course came from there), and the
  // round's score differential = 113 / slope × (score − rating). Women's rating for a women's benchmark, else men's; either if only one.
  // The differential uses the gross score (no per-hole caps) and only for a full 18 holes.
  var WOMEN_BL = { lpga: 1, d1w: 1, scw: 1 };
  function roundRating(r) {
    var c = r && (courseById(r.courseId) || courses().filter(function (x) { return String(x.name || '').trim().toLowerCase() === String(r.course || '').trim().toLowerCase(); })[0]); if (!c) return null;
    var t = (c.tees || []).filter(function (x) { return x.name === r.tee; })[0] || ((c.tees || []).length === 1 ? c.tees[0] : null); if (!t || !t.rt) return null;
    var ok = t.rt.filter(function (x) { return x.rating != null && x.slope != null && +x.slope > 0; }); if (!ok.length) return null;
    var want = WOMEN_BL[myBench(r.player || playerName())] ? 'F' : 'M', pick = ok.filter(function (x) { return x.g === want; })[0] || ok[0];
    return { rating: +pick.rating, slope: +pick.slope, g: pick.g || '' };
  }
  function roundDiff(r, S) { var R = roundRating(r); if (!R || !S || S.holesDone !== 18 || (r.holes || []).length !== 18) return null;
    return Math.round(10 * 113 / R.slope * (S.strokes - R.rating)) / 10; }
  function playerName() { return (localStorage.getItem(PN) || '').trim(); }
  // Rounds that belong to this phone's player (unnamed rounds count as theirs). Backups contain only these,
  // so another player's rounds are never written into this player's file.
  function samePlayer(a, b) { return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase(); }
  function ownRounds() { var n = playerName(); return rounds.filter(function (r) { return !r.player || samePlayer(r.player, n); }); }
  // Location choices (row = where the shot is played FROM)
  // Row = one stroke, hit FROM this location. Last row = In the hole (with the distance of the stroke that went in).
  var LOCS = [['fairway', 'Fairway'], ['rough', 'Rough'], ['bunker', 'Bunker'], ['green', 'Green'],
    ['hazard', 'Hazard'], ['ob', 'OB re-hit'], ['holed', 'In the hole'], ['holedx', 'In the hole (chip/shot)'],
    ['deep', 'Deep rough'], ['trees', 'Trees']];
  var LOCS0 = [['tee', 'Tee'], ['holedx', 'In the hole (ace!)']];
  var LOC_SHORT = { tee: 'Tee', fairway: 'Fairway', rough: 'Rough', bunker: 'Bunker', green: 'Green', hazard: 'Hazard',
    ob: 'OB re-hit', holed: 'In the hole', holedx: 'In the hole', deep: 'Deep rough', trees: 'Trees' };
  // 8-way direction: where the previous shot ended relative to its target. Short = toward the golfer.
  var ARROW = { '': '–', long: '↑', longright: '↗', right: '→', shortright: '↘', short: '↓', shortleft: '↙', left: '←', longleft: '↖' };
  var DIR_GRID = [['longleft', 'long', 'longright'], ['left', '', 'right'], ['shortleft', 'short', 'shortright']];
  function dirName(d) { return d ? SG.DIR_NAME[d] : 'No direction'; }
  var CAT_NAME = { tee: 'Off the tee', approach: 'Approach', short: 'Short game', bunker: 'Bunker', putting: 'Putting' };
  var rounds = load();
  (function () { var n = playerName(), ch = false; if (n) rounds.forEach(function (r) { if (!r.player) { r.player = n; ch = true; } }); if (ch) localStorage.setItem(KEY, JSON.stringify(rounds)); })(); // rounds belong to this phone's player
  var view = { screen: 'home', roundId: localStorage.getItem(CUR), hole: 0, menu: null };
  // v312 (Scott): the practice timer (ptimer.js) – one clock per area, a session clock, Finish logs it. Runs on the watch too.
  var PTK = 'golfsg.ptimer.v1';
  function ptLoad() { try { return JSON.parse(localStorage.getItem(PTK) || 'null'); } catch (e) { return null; } }
  function ptSave(o) { if (typeof roGuard === 'function' && roGuard()) return; try { if (o) localStorage.setItem(PTK, JSON.stringify(o)); else localStorage.removeItem(PTK); } catch (e) {} try { if (window.STROKEWISE_WATCH) window.STROKEWISE_WATCH.changed(); } catch (e) {} }
  function ptLog(list) { var lst = practice(), n = 0; list.forEach(function (e) { if (!lst.some(function (x) { return x.id === e.id; })) { lst.push(e); n++; } }); if (n) savePractice(lst); return n; }
  var PTUI = PTIMER.ui({ view: view, render: function () { render(); }, toast: function (m) { toast(m); }, who: function () { return playerName(); }, load: ptLoad, save: ptSave, logEntries: ptLog,
    get watch() { return !!window.STROKEWISE_WATCH; } });
  // v166 Short game test screens (shortgame-ui.js); the functions below are hoisted
  var SGTUI = SGTEST.ui({ SG: SG, view: view, tests: sgTests, saveTests: saveSgTests, players: function () { return mgPlayers(); }, me: playerName, same: samePlayer,
    baselineOf: function (who) { return myBench(who); }, // v177: the player's benchmark (tests are scored against it, whatever they were taken with)
    render: function () { render(); }, toast: function (m) { toast(m); },
    // v193: a test's ☰ › Make PDF – the game report with just that test in it; the share panel shows on the test page
    quickRow: function (id, it) { return quickRowHTML(id, it); }, // v198
    pdfPanel: function () { return view.pdf && view.pdf.kind === 'game' ? pdfHTML() : ''; },
    makePdf: function (who, id) { view.pdf = { busy: true, kind: 'game' }; render(); window.scrollTo(0, 0);
      makeGameReport(who, { test: true, testId: id }).then(function (o) { view.pdf = o; window.__golf.lastPdf = o; render(); }, function (e) { view.pdf = { kind: 'game', error: 'Could not make the PDF: ' + (e && e.message) }; render(); }); } });
  document.addEventListener('keydown', function (ev) { if (view.screen === 'sgtest') SGTUI.key(ev); });
  // v305 (Scott): first-run setup + the baseline profile (setup.js screens, baseline.js record). The functions below are hoisted.
  var SETUP_KEY = 'golfsg.setup.v1';
  var SETUPUI = SETUP.ui({ view: view, BL: BASELINE, esc: esc, render: function () { render(); }, toast: function (m) { toast(m); }, syncOn: function () { return syncOn(); }, tracks: function () { return TRACKS; },
    auth: { apple: function () { return AUTHX.apple(); }, google: function () { return AUTHX.google(); }, signIn: function (pr) { return accountSignIn(pr, null); } },
    current: function () { return BASELINE.current(localStorage, playerName()); }, name: function () { return playerName(); },
    bagClubs: function () { return bag().clubs.filter(function (c) { return c.carry > 0; }).map(function (c) { return { code: c.code, carry: c.carry, total: c.total }; }); },
    plan: function (A) { return setupPlan(A); }, finish: function (A) { return setupFinish(A); }, update: function (A, step) { setupUpdate(A, step); },
    cancel: function () { view.screen = 'archive'; render(); }, coach: function () { setupCoach(); }, done: function () { setupDone(); } });
  // v245 Sim dispersion screens (dispersion-ui.js). tourFt: how far from the pin (ft) the player's tournament approaches from about yd (±5, fairway or tee) finished
  var DISPUI = DISP.ui({ SG: SG, view: view, sessions: simSessions, saveSessions: saveSimSessions, players: function () { return mgPlayers(); }, me: playerName, same: samePlayer,
    replay: function (rid, hi) { dspReplay(rid, hi); }, // v277 (Scott): tap a ball on Dispersion › Rounds / Pin location → ▶ Replay this hole
    baselineOf: function (who) { return myBench(who); }, render: function () { render(); }, toast: function (m) { toast(m); }, readOnly: function () { return !!CO.view; }, rounds: function (who) { return finishedRoundsOf(who); }, // v246; v247 rounds for actual dispersion: a coach viewing an athlete can't add or delete
    tourFt: function (who, yd) { var L = []; finishedRoundsOf(who).filter(function (r) { return r.play === 'tournament'; }).forEach(function (r) { SG.summarize(r).proxList.forEach(function (m) {
      if (m.proxFt != null && Math.abs(Number(m.from) - yd) <= 5 && (m.fromLie === 'fairway' || m.fromLie === 'tee')) L.push(m.proxFt); }); }); return L; } });
  // Live sharing (v87): one secret link per round; every save() pushes a fresh snapshot (debounced, queued while offline).
  var live = window.LIVE && LIVE_DB ? LIVE.publisher({ base: LIVE_DB, fetch: function (u, o) { return window.fetch(u, o); }, storage: localStorage, key: 'golfsg.live.v1',
    online: function () { return navigator.onLine !== false; }, onStatus: function () { liveRefresh(); },
    build: function (rid) { var r = rounds.filter(function (x) { return x.id === rid; })[0]; return r ? LIVE.snapshot(r, SG, { name: r.player || playerName() }) : null; } }) : null;
  if (live) {
    window.addEventListener('online', function () { live.flush(); });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') { live.collect(); live.flush(); } });
    live.collect(); live.flush(); // catch up on anything queued before the app was closed
  }
  try { if (sessionStorage.getItem('golfsg.afterRedirect')) { view.screen = sessionStorage.getItem('golfsg.afterRedirect'); sessionStorage.removeItem('golfsg.afterRedirect'); } } catch (e) {}
  function load() {
    var rs;
    try { rs = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { rs = []; }
    // Migrate older saves to v3 rows (one row = one stroke)
    var changed = false;
    rs.forEach(function (r) {
      if (r.v === 3) return;
      (r.holes || []).forEach(function (h) {
        if (h.shots) { h.rows = SG.v1ToRows(h); delete h.shots; delete h.yards; }
        else if (h.rows) h.rows = SG.migrateV2Rows(h.rows);
        else h.rows = [{ loc: 'tee', dist: '', dir: '', pen: false }];
        if (!h.par) h.par = 4;
        h.finished = SG.analyzeHole(h).complete;
      });
      r.v = 3; changed = true;
    });
    rs.forEach(function (r) {
      if (r.dv === 2) return;
      (r.holes || []).forEach(function (h) { (h.rows || []).forEach(function (row) { row.dir = SG.normDir(row.dir); }); });
      r.dv = 2; changed = true;
    });
    // recovery: an empty stub (0 shots) left beside the real round played that day is merged into it
    var F = SG.foldStubs(rs, null, localStorage.getItem(CUR)); /* the round in progress is never removed silently */ if (F.folded.length) { rs = F.rounds; changed = true; var c0 = localStorage.getItem(CUR); if (c0 && F.folded.indexOf(c0) >= 0) localStorage.removeItem(CUR); }
    if (changed) localStorage.setItem(KEY, JSON.stringify(rs));
    return rs;
  }
  function blOf(r) { return SG.baseline(r && r.baseline).id; }
  // ---------- v177 (Scott): one benchmark per player, carried across the whole app ----------
  // Set on My Game ("My benchmark"). New rounds, My Game, the short game test, the course vs test card and the reports use it.
  // Until it is set it is the benchmark most of the player's rounds use (else PGA Tour). A page that is showing anything
  // else says so, with a one-tap way back.
  var MYBLK = 'golfsg.mybench.v1';
  function myBenchMap() { if (typeof CO !== 'undefined' && CO && CO.ctx && CO.ctx.profile && CO.ctx.profile.bench) { var o0 = {}; o0[CO.ctx.name] = CO.ctx.profile.bench; return o0; } try { var o = JSON.parse(localStorage.getItem(MYBLK) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function myBench(who) { who = who || playerName() || ''; var m = myBenchMap(), k = Object.keys(m).filter(function (n) { return samePlayer(n, who); })[0];
    if (k && SG.BASELINES.some(function (b) { return b.id === m[k]; })) return m[k];
    var c = {}; savedRounds().filter(function (r) { return samePlayer(r.player || playerName(), who); }).forEach(function (r) { var b = blOf(r); c[b] = (c[b] || 0) + 1; });
    return Object.keys(c).sort(function (a, b) { return c[b] - c[a]; })[0] || 'pga'; }
  // v178 (Scott): has the player picked their benchmark yet? Until then My Game wears a red "!" (+ menu, Home card)
  function benchSet(who) { who = who || playerName() || ''; var m = myBenchMap(); return Object.keys(m).some(function (n) { return samePlayer(n, who); }); }
  function benchBang() { return (typeof CO !== 'undefined' && CO && CO.view) || benchSet(playerName()) ? '' : ' bangon'; } // a class: the "!" is drawn by CSS, so the label text stays "My Game"
  function setMyBench(who, id) { if (typeof roGuard === 'function' && roGuard()) return; var m = myBenchMap(); Object.keys(m).forEach(function (n) { if (samePlayer(n, who)) delete m[n]; }); m[who] = id; try { localStorage.setItem(MYBLK, JSON.stringify(m)); } catch (e) {} }
  // the note a page shows when it is not using the player's benchmark
  function notMineHTML(shown, who, act) { var mb = myBench(who); if (!shown || shown === mb) return '';
    return '<p class="blwarn" data-bl="' + esc(shown) + '">Compared with ' + esc(blName(shown)) + ' – not your benchmark (' + esc(blName(mb)) + '). <button class="txt" data-act="' + act + '" data-v="' + esc(mb) + '">Use ' + esc(blName(mb)) + '</button></p>'; }
  function blName(id) { return SG.baseline(id).name; }
  function blLabel(id) { var b = SG.baseline(id); return b.name + (b.status === 'estimated' ? ' (estimated)' : ''); }
  function AH(h) { return SG.analyzeHole(h, blOf(round())); }
  function blSelect(id, sel) {
    return '<select id="' + id + '" class="blsel" data-f="baseline" aria-label="Compare against">' + SG.BASELINES.map(function (b) {
      return '<option value="' + b.id + '"' + (b.id === sel ? ' selected' : '') + '>' + blLabel(b.id) + '</option>'; }).join('') + '</select>';
  }
  function save() { if (typeof roGuard === 'function' && roGuard()) return; var cr = !view.preview && round(); if (cr) cr.updated = new Date().toISOString(); localStorage.setItem(KEY, JSON.stringify(rounds)); backupDirty(60000); if (live) live.touch(); try { if (window.STROKEWISE_WATCH) window.STROKEWISE_WATCH.changed(); } catch (e) {} } // watch: tell the Apple Watch link (native/watch.js – only present in the iPhone app's watch build)
  function round() { if (view.preview) return view.preview; return rounds.filter(function (r) { return r.id === view.roundId; })[0]; }
  // v188 (Scott): a round being entered gets a pinned bar – Back · Scorecard · Stats · Holes – on its hole, scorecard and stats screens
  // v189: the bar stays on every screen you reach during the round (replay, maps, About, My Game…) until you go Home
  function liveOn() { if (view.preview || view.from === 'history' || view.screen === 'home' || !view.inRound) return false; var r = round(); return !!r && r.id === localStorage.getItem(CUR); }
  function entryHoleOn() { return view.screen === 'hole' && !view.holeFrom && liveOn(); }
  var ICON_RB = { back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    card: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M3.5 10h17M3.5 14.5h17M9 5v14M14.5 5v14" stroke="currentColor" stroke-width="1.5"/></svg>',
    stats: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19V12M10 19V7M15 19v-5M20 19V4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    holes: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 21V3.5l10 4-10 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><ellipse cx="9" cy="21" rx="5" ry="1.3" fill="currentColor" opacity=".35"/></svg>' };
  function exitAskHTML() { return '<div class="sheet-back exback" data-act="exitno"></div><div class="exitask" id="exitask" role="alertdialog" aria-labelledby="exitaskh"><b id="exitaskh">Exit round?</b>' +
    '<p>Your round is saved – pick it up again from Home.</p><div class="exitbtns"><button class="frostbtn" data-act="exitno" id="exitno">Stay</button><button class="primary" data-act="home" id="exityes">Exit round</button></div></div>'; } // v189
  function rbClear() { view.replay = null; view.rpGreen = null; view.map = null; view.pinOpen = false; view.pdf = null; view.pdfAt = null; view.send = null; view.mgMenu = null; if (view.story) storyClose(); } // v189: the bar's buttons close whatever is open
  function roundBarHTML() {
    var part = view.screen === 'summary' ? (view.part || 'stats') : '', ent = entryHoleOn(), shut = ent && !backOverlay(backTarget()); // v189: on the hole with a replay / map open, Back closes it
    var b = function (k, act, label, on, dis) { return '<button class="rbbtn' + (on ? ' on' : '') + '" data-act="' + act + '" id="rb' + k + '"' + (dis ? ' disabled' : '') + (on ? ' aria-current="page"' : '') + '>' + ICON_RB[k] + '<span>' + label + '</span></button>'; };
    return '<nav class="roundbar" id="roundbar" aria-label="Round">' + b('back', 'rbback', 'Back', false, shut) + b('card', 'rbcard', 'Scorecard', part === 'card') + b('stats', 'rbstats', 'Stats', part === 'stats') + b('holes', 'rbholes', 'Holes', ent) + '</nav>';
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function fmtSG(v) { var s = (Math.round(v * 100) / 100).toFixed(2); return (v > 0.004 ? '+' : '') + (s === '-0.00' ? '0.00' : s); }
  function sgCls(v) { return v > 0.004 ? 'pos' : v < -0.004 ? 'neg' : ''; }
  function toPar(n) { return n === 0 ? 'E' : n > 0 ? '+' + n : String(n); }
  function unit(lie) { return lie === 'green' ? 'ft' : 'yd'; }
  function toast(msg) {
    var t = document.getElementById('toast'); t.textContent = msg; t.className = 'show';
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.className = ''; }, 1800);
  }
  function emptyHole() { return { par: 4, finished: false, rows: [{ loc: 'tee', dist: '', dir: '', pen: false }] }; }
  function newRound(course) {
    var sel = document.getElementById('newbl');
    var r = { v: 3, dv: 2, id: 'r' + Date.now(), date: new Date().toISOString(), course: course || '', player: playerName(), baseline: sel ? sel.value : myBench(playerName()), holes: [] };
    r.play = view.newPlay || lastPlay(); try { localStorage.setItem(PLAYK, r.play); } catch (e) {} view.newPlay = null;
    var so = scoreOnly(); if (so) r.scoreOnly = true; // v242: a score per hole
    for (var i = 0; i < 18; i++) { var eh = emptyHole(); if (so) { eh.so = true; eh.score = null; eh.putts = null; } r.holes.push(eh); }
    var nc = view.newC && courseById(view.newC.id), tee = view.newC && view.newC.tee;
    if (!nc && course) { nc = courses().filter(function (c) { return c.name.trim().toLowerCase() === course.toLowerCase(); })[0]; tee = null; } // typed a saved course's name
    if (nc && (!course || course.toLowerCase() === nc.name.toLowerCase())) { r.course = nc.name; r.courseId = nc.id; r.tee = tee || (nc.tees[0] || {}).name || ''; COURSES.prefill(r.holes, nc, r.tee); }
    view.newC = null; view.newAdd = false; view.crsOpen = false;
    rounds.unshift(r); save();
    view.roundId = r.id; localStorage.setItem(CUR, r.id); view.holeFrom = null; view.st = null; view.edk = null; // v295: a new round isn't a review
    goHole(0, true);
  }
  function goHole(i, focus) {
    view.screen = 'hole'; view.stEdit = null; view.stUndo = false; view.hole = Math.max(0, Math.min(round().holes.length - 1, i)); /* v219: a 9-hole round stops at 9 */ view.menu = null; if (!view.preview && view.from !== 'history' && view.roundId === localStorage.getItem(CUR)) view.inRound = true; // v189 view.edk = null; view.parEdit = null; view.liveCard = false; view.dirk = null; view.pinOpen = false;
    render(); window.scrollTo(0, 0);
    var h = round().holes[view.hole];
    if (focus && h.rows.length === 1 && h.rows[0].dist === '') focusDist(0);
  }
  function focusDist(k) { var el = document.querySelector('input[data-row="' + k + '"]');
    if (!el && view.screen === 'hole' && document.querySelector('.tline[data-k="' + k + '"]')) { view.edk = { h: view.hole, k: k }; render(); el = document.querySelector('input[data-row="' + k + '"]'); } // v115: open that shot's cells first
    if (el) el.focus(); }
  function played9(h) { return !!h.finished || h.rows.length > 1; } // v220: a shot entered past the tee (the tee yardage may be filled in from the course)
  function started(h) { return h.rows.length > 1 || h.rows[0].dist !== '' || !!h.finished; }
  // ---------- rendering ----------
  // in-round look: B = sky gradient (default), A = light-blue accents on the photo (?theme=A or localStorage golfsg.roundTheme = A).
  function roundTheme() { var t = (location.search.match(/[?&]theme=([AB])/) || [])[1] || localStorage.getItem('golfsg.roundTheme'); return t === 'A' ? ' theme-blue' : ' theme-sky'; }
  function render() {
    var el = document.getElementById('app');
    if (view.screen !== 'summary') view.map = null;
    // v277: a hole replay opened from Dispersion borrows the round (view.roundId) – give it back when the replay closes or the page changes
    if (view.dspRp && (view.screen !== 'disp' || view.replay == null)) { var rp0 = view.dspRp; view.dspRp = null; view.roundId = rp0.prev; view.replay = null; view.rpGreen = false; setTimeout(function () { window.scrollTo(0, rp0.y); }, 0); }
    if (view.screen !== 'summary' && view.screen !== 'hole' && !(view.screen === 'disp' && view.dspRp)) view.replay = null;
    if (view.screen !== 'hole') { view.pinOpen = false; view.liveCard = false; }
    if (view.screen !== 'card') view.card = null;
    if (view.screen !== 'summary') { view.send = null; if (view.story) storyClose(); } if (view.screen !== 'history') view.addr = null; // v97 sheets
    if (view.screen !== 'mygame') view.mgMenu = null;
    if (view.screen !== 'home') { if (view.hmenu !== 'new') { view.newC = null; view.newAdd = false; } view.crsOpen = false; view.nameSheet = null; }
    if (view.hmenu !== 'new') view.newPEdit = false;
    document.body.classList.toggle('noscroll', !!(view.pinOpen && view.screen === 'hole'));
    if (view.screen !== 'practice' && view.screen !== 'session') view.sessPeek = false; // v282: a peek at Practice lasts until you go elsewhere
    if (!view.setup && needSetup() && (view.screen === 'home' || !round())) SETUPUI.start({ code: view.firstCode });
    if (view.setup) { document.body.classList.add('onsetup'); el.innerHTML = SETUPUI.html(); ['cosheets', 'prsheets', 'toursheet'].forEach(function (id) { var o = document.getElementById(id); if (o) o.remove(); }); return; } document.body.classList.remove('onsetup'); // v305
    if (view.screen === 'about') el.innerHTML = aboutHTML();
    else if (view.screen === 'history') el.innerHTML = historyHTML();
    else if (view.screen === 'stats') { var stLs = (document.getElementById('strounds') || {}).scrollTop; el.innerHTML = statsHTML(); var stL = document.getElementById('strounds'); if (stL && stLs != null) stL.scrollTop = stLs; stListScroll(); }
    else if (view.screen === 'compare') el.innerHTML = compareHTML2();
    else if (view.screen === 'restorepick') el.innerHTML = restorePickHTML();
    else if (view.screen === 'archive') el.innerHTML = archiveHTML();
    else if (view.screen === 'card') el.innerHTML = cardHTML();
    else if (view.screen === 'courses') el.innerHTML = coursesHTML();
    else if (view.screen === 'bag') el.innerHTML = bagHTML();
    else if (view.screen === 'help') el.innerHTML = helpHTML(); // v128
    else if (view.screen === 'mygame') el.innerHTML = myGameHTML(); // v141
    else if (view.screen === 'ptimer') el.innerHTML = PTUI.html(); // v312: the practice timer
    else if (view.screen === 'practice') el.innerHTML = practicePageHTML(); // v194
    else if (view.screen === 'session') el.innerHTML = sessionPageHTML(); // v282: the session runs on its own page
    else if (view.screen === 'trends') el.innerHTML = trendsHTML(); // v194
    else if (view.screen === 'sgtest') el.innerHTML = SGTUI.html(); // v166
    else if (view.screen === 'disp') { var dh; try { dh = DISPUI.html(); } catch (e) { if (window.console) console.error(e); try { localStorage.removeItem('golfsg.simopts.v1'); } catch (e2) {} view.disp = null; dh = DISPUI.html(); } el.innerHTML = dh + (view.dspRp && view.replay != null ? replayHTML() : ''); } // v277: + the hole replay opened from a ball; v245; v273: a choice that can't be drawn starts the page fresh instead of breaking
    else if (view.screen === 'profile') { view.screen = 'archive'; el.innerHTML = archiveHTML(); } // v102: old Profile → Settings
    else if (view.screen === 'wedges') el.innerHTML = wedgesHTML();
    else if (view.screen === 'birdie') { view.bzD = null; el.innerHTML = birdieHTML(); }
    else if (view.screen === 'athletes') el.innerHTML = coachOn() ? athletesHTML() : homeHTML(); // v212 coach
    else if (view.screen === 'home' || !round()) el.innerHTML = homeHTML();
    else if (view.screen === 'hole') el.innerHTML = '<div class="frostpage roundpage holepage' + roundTheme() + '">' + holeHTML() + (view.pinOpen ? pinHTML() : '') + (view.replay != null ? replayHTML() : '') + '</div>';
    else if (view.screen === 'about') el.innerHTML = aboutHTML();
    else { el.innerHTML = '<div class="frostpage roundpage' + roundTheme() + '">' + summaryHTML() + (view.send && round() && view.send.id === round().id ? sendSheetHTML(round()) : '') + (view.mv && view.mv.from === 'summary' && view.mv.sheet ? mvSheetHTML() : '') + (view.map ? mapHTML() : '') + (view.replay != null ? replayHTML() : '') + '</div>'; if (view.map) applyHeat(); if (view.preview) previewOnly(el); }
    document.body.classList.toggle('onhome', !!el.querySelector('#home'));
    document.body.classList.toggle('stepdark', view.screen === 'hole' && !!el.querySelector('#stepcard')); // v293: black, like the watch, while entering shots
    var stc = view.screen === 'hole' && el.querySelector('#stepcard'); // v293: keep the whole step (its Next / last button) above the bottom bar
    if (stc) requestAnimationFrame(function () { var rb = stc.getBoundingClientRect(), lim = window.innerHeight - 96, hd = el.querySelector('#sthole'), top = hd ? hd.getBoundingClientRect().bottom + 4 : 8; if (rb.bottom > lim) window.scrollBy(0, Math.min(rb.bottom - lim, rb.top - top)); /* v299: never under the sticky hole header */ });
    if (view.screen !== 'hole') document.body.classList.toggle('noscroll', !!((view.map || (view.story && view.story.full)) && view.screen === 'summary'));
    if (view.replay != null) document.body.classList.add('noscroll');
    if (view.screen !== 'about') { legendNotes(el); infoize(el); }
    // v188: the round bar
    if (view.screen !== 'hole') { view.holeMenu = false; view.exitAsk = false; }
    if (view.screen !== 'summary') view.rsMenu = null;
    var rbOn = liveOn(); if (rbOn) { if (entryHoleOn()) view.entryHole = view.hole; el.insertAdjacentHTML('beforeend', roundBarHTML() + (view.exitAsk && view.screen === 'hole' ? exitAskHTML() : '')); }
    // v194 (Scott): a bottom bar on My Game, Practice and the test result – the round bar wins during a round
    // v198: the tab bar / page bar live on <body>, not inside the page – an animating or blurred page would otherwise make
    // iPhone Safari pin "fixed" to the page instead of the screen (Scott: the bar floated mid-screen on My Game)
    ['tabbar', 'pagebar'].forEach(function (id) { var o = document.getElementById(id); if (o) o.remove(); });
    var pb = rbOn || view.prLog || view.mv || view.sess || view.screen === 'session' || view.screen === 'ptimer' || (view.screen === 'sgtest' && SGTUI.full()) ? '' : pageBarHTML() || tabBarHTML(); /* v198: the Rounds move bar too */ /* v195: the log sheet has its own Save / Cancel */ if (pb) document.body.insertAdjacentHTML('beforeend', pb);
    document.body.classList.toggle('hastab', !!(pb && pb.indexOf('id="tabbar"') >= 0)); hcStart(); /* v200: the Home card's rotation */ wkStart(); /* v206 */ coDecorate(); coSearch(); coSheets(); prSheets(); tourSheet(); /* v212, v216 */
    document.body.classList.toggle('hasrbar', rbOn || !!pb);
    if (view.screen === 'disp') DISPUI.mount(); // v245: draw the dispersion picture (and run its animation)
  }
  // v123: on the round-page map sheets, long legend sentences without a symbol ("Rings = feet from the hole…") move under the legend as a note, which infoize() puts behind ⓘ
  function legendNotes(root) {
    [].slice.call(root.querySelectorAll('.mapview.lightmap .legend > span')).forEach(function (sp, i) {
      if (sp.querySelector('i, svg, b, .dot, .ln, .sw, .dia, .x, .star') || sp.textContent.trim().length < 60) return;
      var lg = sp.parentNode, p = document.createElement('p'); p.className = 'help muted legnote'; p.id = (lg.id || 'legend') + '-note' + i; p.innerHTML = sp.innerHTML;
      var after = lg.__noteAfter || lg; after.parentNode.insertBefore(p, after.nextSibling); lg.__noteAfter = p; lg.removeChild(sp);
    });
  }
  // Small tap-to-reveal tips (Archive): an (i) or 💡 button + a hidden soft panel, toggled by the shared 'info' action
  function tipBtn(key, icon, label) { return '<button type="button" class="infobtn tipbtn" data-act="info" data-v="' + key + '" aria-controls="tip-' + key + '" aria-expanded="' + !!infoOpen[key] + '" aria-label="' + (label || 'More info') + '"><span>' + icon + '</span></button>'; }
  function tipLbl(key, text) { return '<button type="button" class="tiplbl" data-act="info" data-v="' + key + '" aria-controls="tip-' + key + '" aria-expanded="' + !!infoOpen[key] + '">' + text + '</button>'; }
  function tipText(key, html) { return '<div class="infotext tippop" id="tip-' + key + '"' + (infoOpen[key] ? '' : ' hidden') + '>' + html + '</div>'; }
  // Long explanations collapse behind a small (i) button; the first sentence stays as a short caption.
  var infoOpen = {};
  function infoize(root) {
    [].slice.call(root.querySelectorAll('p.help, p.muted.help')).forEach(function (p, i) {
      var txt = p.textContent.trim(); if (txt.length < 90 || p.closest('.infotext, .odcard, .pdfsheet, .playerbox') || /^(proxauto|pdfname|odstat|rpwedges|rpbag|rpcourses)$/.test(p.id)) return;
      var key = p.id || ('i' + i + ':' + txt.slice(0, 24)), id = p.id || ('info-' + key.replace(/[^\w-]/g, '_'));
      // v127: data-infoin="<id>" puts just the ⓘ at the end of that line (no caption) – e.g. the Stats putting "n = …" lines
      var inl = p.getAttribute('data-infoin') && root.querySelector('#' + p.getAttribute('data-infoin'));
      if (inl) { (inl.querySelector('.infoend') || inl).insertAdjacentHTML('beforeend', ' <button type="button" class="infobtn infoin" data-act="info" data-v="' + esc(key) + '" aria-controls="' + id + '" aria-expanded="' + !!infoOpen[key] + '" aria-label="More info"><span>i</span></button>');
        p.classList.add('infotext'); p.hidden = !infoOpen[key]; p.setAttribute('data-info', id); if (!p.id) p.id = id; return; }
      var w = document.createElement('div'); w.className = 'infowrap';
      var short = (txt.match(/^[^.!?–]{8,60}[.!?]?/) || [txt.slice(0, 50)])[0].replace(/[.:–]\s*$/, '');
      w.innerHTML = '<button type="button" class="infobtn" data-act="info" data-v="' + esc(key) + '" aria-controls="' + id + '" aria-expanded="' + !!infoOpen[key] + '" aria-label="More info"><span>i</span></button><span class="infocap">' + esc(short) + '…</span>';
      p.parentNode.insertBefore(w, p); p.classList.add('infotext'); p.hidden = !infoOpen[key]; p.setAttribute('data-info', id); if (!p.id) p.id = id;
    });
  }
  // ---------- PDF round report (on-device, offline: vendor/jspdf.umd.min.js) ----------
  function loadJsPDF() {
    return new Promise(function (res, rej) { if (window.jspdf) return res(); var sc = document.createElement('script'); sc.src = 'vendor/jspdf.umd.min.js'; sc.onload = res; sc.onerror = function () { rej(new Error('Could not load the PDF tool')); }; document.head.appendChild(sc); });
  }
  // SVG string -> crisp PNG (3x) via canvas
  function svgToPng(svg, scale) {
    return new Promise(function (res, rej) {
      var m = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg), w = m ? +m[1] : 360, h = m ? +m[2] : 400; scale = scale || 3;
      if (!/xmlns=/.test(svg)) svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
      svg = svg.replace('<svg', '<svg font-family="Helvetica, Arial, sans-serif" width="' + w + '" height="' + h + '"');
      var img = new Image();
      img.onload = function () { var c = document.createElement('canvas'); c.width = w * scale; c.height = h * scale; var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); res({ data: c.toDataURL('image/jpeg', 0.72), w: w, h: h }); };
      img.onerror = function () { rej(new Error('map image failed')); };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    });
  }
  // Render one of the app's map views for THIS round and pull out its main SVG + stats text
  // All-rounds gradient heat map for the PDF: render the map off-screen, paint the heat layer, then strip what the
  // on-screen CSS would hide (dots, labels) so the SVG stands alone.
  var HEAT_HIDE = '.fwdot, .xdot, .gdot, .mdot, .pdot, .pdot2, .pmend, .xlbl, .plbl, .pmlbl, .mlbl, .farlbl, .xstart, .mcount';
  function heatReport(kind) {
    var keep = { map: view.map, mapScope: view.mapScope, heat: view.heat, proxB: view.proxB, proxLie: view.proxLie, proxReport: view.proxReport, proxGroup: view.proxGroup };
    view.map = kind; view.mapScope = 'all'; view.heat = 'grad'; view.proxReport = false; view.proxGroup = null;
    var box = document.createElement('div'); box.style.cssText = 'position:fixed;left:-10000px;top:0;width:390px'; box.innerHTML = mapHTML(); document.body.appendChild(box);
    var out = { svg: '', lines: [] };
    try {
      var mv = box.querySelector('#mapview'); applyHeat(mv); var svg = mv.querySelector('#' + HEAT_MAPS[kind]);
      if (svg && svg.querySelector('#heatgrad')) { var c = svg.cloneNode(true); c.removeAttribute('class');
        [].slice.call(c.querySelectorAll(HEAT_HIDE)).forEach(function (e) { e.remove(); });
        [].slice.call(c.querySelectorAll('path[fill="none"]')).forEach(function (e) { if (!e.closest('#heatlayer')) e.setAttribute('opacity', '.12'); });
        out.svg = c.outerHTML; }
      var pr = [].slice.call(mv.querySelectorAll('#fwpct .fwpct')); if (pr.length) out.lines.push({ b: true, t: pr.map(function (e) { return { L: 'Left', F: 'Fairway', R: 'Right' }[e.getAttribute('data-k')] + ' ' + e.textContent; }).join('    |    ') + (mv.querySelector('#fwpctnote') ? '   (' + SG.pdfSafe(mv.querySelector('#fwpctnote').textContent) + ')' : '') });
      ['#mapsum', '#fwdrive', '#heatsum'].forEach(function (q) { var e = mv.querySelector(q); if (e && SG.pdfSafe(e.textContent)) out.lines.push({ b: q !== '#heatsum', t: SG.pdfSafe(e.textContent) }); });
    } finally { box.remove(); for (var k in keep) view[k] = keep[k]; }
    return out;
  }
  function mapForReport(kind, extra) {
    var keep = { pmG: view.pmG, proxGroup: view.proxGroup, map: view.map, mapScope: view.mapScope, proxB: view.proxB, proxLie: view.proxLie, puttN: view.puttN, proxReport: view.proxReport };
    view.map = kind; view.mapScope = 'round'; view.proxB = 'all'; view.proxLie = 'all'; view.proxReport = false; view.proxGroup = null; for (var k in (extra || {})) view[k] = extra[k];
    var box = document.createElement('div'); box.innerHTML = mapHTML();
    for (var k2 in keep) view[k2] = keep[k2];
    var svgs = [].slice.call(box.querySelectorAll('svg')).filter(function (e) { return /viewBox="0 0 \d{3}/.test(e.outerHTML.slice(0, 300)); });
    var main = svgs.sort(function (a, b) { return (b.viewBox.baseVal.width * b.viewBox.baseVal.height) - (a.viewBox.baseVal.width * a.viewBox.baseVal.height); })[0];
    var lines = [], txt = function (e) { return SG.pdfSafe(e.textContent); };
    [].slice.call(box.querySelectorAll('.mapsum')).forEach(function (e) { if (txt(e)) lines.push({ b: true, t: txt(e) }); });
    var st = [].slice.call(box.querySelectorAll('.stat')).map(function (e) { return SG.pdfSafe(e.querySelector('span').textContent) + ': ' + SG.pdfSafe(e.querySelector('b').textContent); });
    if (st.length) lines.push({ t: st.join('   |   ') });
    [].slice.call(box.querySelectorAll('table')).forEach(function (t) {
      var rows = [].slice.call(t.rows).map(function (r) { return [].slice.call(r.cells).map(txt); }).filter(function (r) { return r.join(''); });
      if (rows.length) lines.push({ table: rows });
    });
    var legend = [];
    [].slice.call(box.querySelectorAll('.legend:not(.sclegend) > span')).forEach(function (sp) {
      var it = { k: 'none', t: '' }, sw = sp.querySelectorAll('i, svg, b.star'), last = null;
      [].slice.call(sw).forEach(function (e) {
        if (e.tagName.toLowerCase() === 'svg') { it.k = 'diamond'; var pth = e.querySelector('path'); it.c = pth ? pth.getAttribute('fill') : '#888'; return; }
        if (e.classList.contains('star')) { it.k = 'star'; return; }
        var st = e.getAttribute('style') || '', bg = (/background:\s*(#[0-9a-f]{3,6})/i.exec(st) || [])[1], bd = (/border:\s*\d+px solid (#[0-9a-f]{3,6})/i.exec(st) || /border-color:\s*(#[0-9a-f]{3,6})/i.exec(st) || [])[1];
        if (e.classList.contains('ln')) { if (it.k === 'none') { it.k = e.classList.contains('dash') ? 'dash' : 'ln'; it.c = bg || '#e0102a'; } }
        else if (e.classList.contains('dot')) { it.k = e.classList.contains('num') ? 'num' : (bg && bg.toLowerCase() === '#fff' && bd && bd.toLowerCase() !== '#000' ? 'ring' : (it.k === 'ln' ? 'lndot' : 'dot')); it.c = bg || '#000'; it.b = bd || '#000'; it.n = e.textContent; }
        else if (e.classList.contains('sw')) { it.k = 'sw'; it.c = bg || '#888'; it.b = bd; }
      });
      it.t = SG.pdfSafe(sp.textContent.replace(/^\s*[?★\d]?\s*/, '')); if (it.k === 'none' && /^x\S/.test(it.t)) { it.k = 'txt'; it.c = 'x'; it.t = it.t.slice(1); }
      if (it.t) legend.push(it);
    });
    return { svg: main ? main.outerHTML : '', lines: lines, legend: legend };
  }
  // ONE pin-location page: big green with the 3x3 grid; each segment with a pin shows a badge + mini plots
  function pinReportSVG(segs) {
    // each segment: dark rough cell, light-green ring = putting surface around that segment's pin
    var W = 560, H = 650, gx = 10, gy = 30, cw = 180, ch = 196, R = 40, o = '<svg viewBox="0 0 ' + W + ' ' + H + '"><rect width="' + W + '" height="' + H + '" fill="#fff"/>' +
      '<rect x="' + gx + '" y="' + gy + '" width="' + cw * 3 + '" height="' + ch * 3 + '" rx="30" fill="#2f6b2a" stroke="#123d10" stroke-width="4"/>';
    for (var i = 1; i < 3; i++) o += '<line x1="' + (gx + cw * i) + '" y1="' + gy + '" x2="' + (gx + cw * i) + '" y2="' + (gy + ch * 3) + '" stroke="#fff" stroke-opacity=".5" stroke-dasharray="6 5"/><line x1="' + gx + '" y1="' + (gy + ch * i) + '" x2="' + (gx + cw * 3) + '" y2="' + (gy + ch * i) + '" stroke="#fff" stroke-opacity=".5" stroke-dasharray="6 5"/>';
    var by = {}; segs.forEach(function (s) { by[s.pin] = s; });
    var LN = { rough: 'Rough', deep: 'Deep rough', fairway: 'Fairway', sand: 'Bunker', bunker: 'Bunker', trees: 'Trees', hazard: 'Hazard', ob: 'OB', recovery: 'Trees', green: 'Green' };
    SG.PIN_GRID.forEach(function (row, ri) { row.forEach(function (id, ci) {
      var s = by[id], x0 = gx + cw * ci, y0 = gy + ch * ri;
      if (!s) { o += '<text x="' + (x0 + cw / 2) + '" y="' + (y0 + ch / 2) + '" text-anchor="middle" font-size="10" fill="#fff" fill-opacity=".55">' + SG.PIN_NAME[id] + ' – no pins</text>'; return; }
      var cx = x0 + cw / 2, cy = y0 + 24 + (ch - 24) / 2, out = Math.min(cw / 2, (ch - 24) / 2) - R - 16, boxes = [], seen = {};
      var onRing = function (bb) { var nx = Math.max(bb[0], Math.min(cx, bb[2])), ny = Math.max(bb[1], Math.min(cy, bb[3])); return Math.hypot(nx - cx, ny - cy) < R + 1; };
      var lbl = function (x, y, t, ang) { var w = t.length * 4.6 + 4, cand = [[7, 3], [-7 - w, 3], [-w / 2, -7], [-w / 2, 15], [7, 13], [-7 - w, 13], [7, -7], [-7 - w, -7], [-w / 2, 25]], b = null;
        cand.some(function (c) { var bb = [x + c[0], y + c[1] - 8, x + c[0] + w, y + c[1] + 2]; if (bb[0] < x0 + 2 || bb[2] > x0 + cw - 2 || bb[1] < y0 + 24 || bb[3] > y0 + ch - 2) return false;
          if (onRing(bb) || boxes.some(function (q) { return bb[0] < q[2] && bb[2] > q[0] && bb[1] < q[3] && bb[3] > q[1]; })) return false; b = bb; return true; });
        var lead = '';
        if (!b) { [16, 24, 34, 46, 60].some(function (d) { return [0, 30, -30, 60, -60, 90, -90, 120, -120, 150, -150, 180].some(function (da) { var e = pt(x, y, d, (ang == null ? 270 : ang) + da); return [[0, 0], [-w, 0], [-w / 2, -4], [-w / 2, 8]].some(function (c) {
            var bb = [e[0] + c[0], e[1] + c[1] - 4, e[0] + c[0] + w, e[1] + c[1] + 6]; if (bb[0] < x0 + 2 || bb[2] > x0 + cw - 2 || bb[1] < y0 + 24 || bb[3] > y0 + ch - 2) return false;
            if (onRing(bb) || boxes.some(function (q) { return bb[0] < q[2] && bb[2] > q[0] && bb[1] < q[3] && bb[3] > q[1]; })) return false;
            b = bb; lead = '<line class="pleader" x1="' + f1(x) + '" y1="' + f1(y) + '" x2="' + f1(Math.max(bb[0], Math.min(bb[2], x))) + '" y2="' + f1(Math.max(bb[1], Math.min(bb[3], y))) + '" stroke="#fff" stroke-width=".8"/>'; return true; }); }); }); }
        if (!b) return ''; boxes.push(b); return lead + '<text class="pminilbl" x="' + f1(b[0] + 2) + '" y="' + f1(b[3] - 2) + '" font-size="8" font-weight="800" fill="#fff" stroke="#123d10" stroke-width="2.5" paint-order="stroke">' + esc(t) + '</text>'; };
      o += '<circle cx="' + f1(cx) + '" cy="' + f1(cy) + '" r="' + R + '" fill="#8fd66f" stroke="#e8f8e0" stroke-width="2"/>' +
        '';
      // the pin sits where it really is on the green (front = bottom); everything is plotted from it
      var px = cx + (ci - 1) * R * 0.5, py = cy + (ri - 1) * R * 0.5;
      o += '<circle cx="' + f1(px) + '" cy="' + f1(py) + '" r="' + R / 2 + '" fill="none" stroke="#fff" stroke-opacity=".7" stroke-dasharray="3 3"/>';
      var dots = '', labs = '', pend = [];
      s.list.forEach(function (h, j) {
        var key = (h.gir ? 'g' : 'm') + (h.dir || '?'), k = seen[key] = (seen[key] || 0) + 1, ang = (h.dir ? SG.DIR_ANGLE[h.dir] : 270) + (k - 1) * 14, q, t = '';
        if (h.gir) { var rr = h.holed ? 0 : Math.min(h.ft || 0, 40) / 40 * (R - 5); q = pt(px, py, rr, ang); var gd = Math.hypot(q[0] - cx, q[1] - cy); if (gd > R - 5) q = [cx + (q[0] - cx) * (R - 5) / gd, cy + (q[1] - cy) * (R - 5) / gd];
          dots += '<circle class="pmini" data-gir="1" cx="' + f1(q[0]) + '" cy="' + f1(q[1]) + '" r="4" fill="#fff" stroke="#000" stroke-width="1.5"/>'; }
        else { var yd = h.ob ? null : h.yd, cap = yd == null || yd > 30, u = pt(0, 0, 1, ang), dx = px - cx, dy = py - cy, pu = dx * u[0] + dy * u[1], edge = -pu + Math.sqrt(pu * pu - dx * dx - dy * dy + R * R);
          var rr2 = edge + 6 + (yd == null ? out : Math.min(yd, 30) / 30 * out); q = pt(px, py, rr2, ang);
          var qc = [Math.max(x0 + 6, Math.min(x0 + cw - 6, q[0])), Math.max(y0 + 28, Math.min(y0 + ch - 6, q[1]))]; if (qc[0] !== q[0] || qc[1] !== q[1]) { cap = true; q = qc; }
          dots += '<circle class="pmini" data-gir="0" data-r="' + f1(rr2) + '" cx="' + f1(q[0]) + '" cy="' + f1(q[1]) + '" r="4.5" fill="#e0102a" stroke="#fff" stroke-width="1.5"/>';
          t = h.ob ? 'OB' : (h.dir ? '' : '? ') + (Math.round(yd * 10) / 10) + ' yd' + (cap ? ' ›' : '') + ' ' + (LN[h.lie] || h.lie || 'Off green'); }
        if (t) pend.push([q[0], q[1], t, ang]);
        boxes.push([q[0] - 5, q[1] - 5, q[0] + 5, q[1] + 5]);
      });
      pend.forEach(function (p) { labs += lbl(p[0], p[1], p[2], p[3]); });
      o += '<circle class="ppin" cx="' + f1(px) + '" cy="' + f1(py) + '" r="2.5" fill="#000"/><line x1="' + f1(px) + '" y1="' + f1(py) + '" x2="' + f1(px) + '" y2="' + f1(py - 13) + '" stroke="#000" stroke-width="1.8"/><path d="M' + f1(px) + ' ' + f1(py - 13) + ' l8 3 l-8 3z" fill="#d0213a"/>' + dots + labs;
      var bt = SG.PIN_NAME[id] + ' · ' + s.holes + ' hole' + (s.holes === 1 ? '' : 's') + ' · GIR ' + s.gir + '/' + s.holes, bw = bt.length * 5.2 + 12;
      o += '<g class="pbadge" data-pin="' + id + '"><rect x="' + f1(cx - bw / 2) + '" y="' + f1(y0 + 5) + '" width="' + f1(bw) + '" height="16" rx="8" fill="#000" fill-opacity=".8"/><text x="' + f1(cx) + '" y="' + f1(y0 + 17) + '" text-anchor="middle" font-size="9.5" font-weight="800" fill="#fff">' + bt + '</text></g>';
    }); });
    return o + '<text x="280" y="20" text-anchor="middle" font-size="13" font-weight="800">BACK OF GREEN</text><text x="280" y="640" text-anchor="middle" font-size="13" font-weight="800">FRONT (toward you)</text></svg>';
  }
  function reportData(r) {
    var bl = blOf(r), S = SG.summarize(r, bl), tp = SG.threePutts(S.puttList);
    return { r: r, bl: bl, S: S, three: tp };
  }
  // ---------- v144 PDF pages: Round takeaway (round report), My Game + My Practice (stats report) ----------
  // H = { M, PW, PH, font(sz), ink(g), T(text, x, y, opts), header(title) → y }. Light type, the app's colours.
  function pdfWrap(doc, H, t, w, sz) { H.font(sz); return doc.splitTextToSize(SG.pdfSafe(t), w); }
  function pdfLines(doc, H, t, x, y, w, sz, g, lh) { var L = pdfWrap(doc, H, t, w, sz); H.ink(g); L.forEach(function (s, i) { H.T(s, x, y + i * (lh || sz * 1.3)); }); H.ink(); return y + L.length * (lh || sz * 1.3); }
  function pdfRGB(hex) { var v = parseInt(hex.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; }
  function pdfSgColor(doc, v) { var c = v > 0.004 ? [31, 122, 68] : v < -0.004 ? [192, 68, 47] : [60, 60, 60]; doc.setTextColor(c[0], c[1], c[2]); }
  // the radar SVGs use a viewBox centred on 0,0 – move it to 0,0 for svgToPng
  function radarPng(svg) {
    var m = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg); if (!m) return svgToPng(svg, 3);
    var out = svg.replace(m[0], 'viewBox="0 0 ' + m[3] + ' ' + m[4] + '"').replace(/(<svg[^>]*>)/, '$1<g transform="translate(' + (-m[1]) + ',' + (-m[2]) + ')">').replace(/<\/svg>$/, '</g></svg>');
    return svgToPng(out, 3);
  }
  // four "How well Strokewise knows your game" bars, one row; returns the next y
  function pdfKnowBars(doc, H, P, x, y, w) {
    H.font(9.5); H.ink(90); H.T('How well Strokewise knows your game · ' + P.readyCount + '/' + INSIGHTS.AREAS.length + ' ready', x, y); H.ink(); y += 10;
    var NA = INSIGHTS.AREAS.length, gap = 10, bw = (w - (NA - 1) * gap) / NA;
    INSIGHTS.AREAS.forEach(function (a, i) { var p = P[a.k], bx = x + i * (bw + gap);
      H.font(8); H.ink(p.ready ? 30 : 90); H.T(a.short + (p.ready ? ' - ready' : ' ' + Math.round(p.frac * 100) + '%'), bx, y + 8); H.ink();
      doc.setFillColor(226, 231, 226); doc.roundedRect(bx, y + 12, bw, 5, 2.5, 2.5, 'F');
      var c = p.ready ? [31, 157, 85] : [200, 150, 46]; if (p.frac > 0) { doc.setFillColor(c[0], c[1], c[2]); doc.roundedRect(bx, y + 12, Math.max(5, bw * p.frac), 5, 2.5, 2.5, 'F'); } });
    return y + 30;
  }
  // v165 Round takeaway = the verdict page: where the strokes went, is that normal for you, is anything slipping,
  // what to practise and what to ask a coach. One bar per area: grey band = your normal range, dot = this round.
  var PDF_TONE = { bad: { dot: [192, 68, 47], bg: [250, 228, 223], tx: [140, 45, 30] }, warn: { dot: [40, 40, 40], bg: [250, 238, 214], tx: [125, 85, 10] },
    good: { dot: [31, 122, 68], bg: [223, 240, 229], tx: [22, 92, 50] }, none: { dot: [40, 40, 40], bg: [236, 239, 236], tx: [85, 90, 85] } };
  function pdfTakeawayPage(doc, H, r) {
    var T = INSIGHTS.build(r, takeawayHistory(r), SG, { baselineName: SG.baseline(blOf(r)).name }), M = H.M, W = H.PW - 2 * M, y = H.header('Round takeaway');
    if (!T.ok) { y = pdfKnowBars(doc, H, T.progress, M, y, W) + 6; pdfLines(doc, H, T.reason, M, y, W, 11, 60); return T; }
    var V = T.verdict;
    y = pdfLines(doc, H, V.headline || T.headline, M, y + 6, W, 17, 25, 21) + 2;
    var sub = V.headline ? V.sub : T.lede; if (sub) y = pdfLines(doc, H, sub, M, y, W, 11, 80, 14.5);
    y += 12;
    // legend + axis words
    var NX = M, BX = M + 132, BW = 226, any = V.rows.some(function (v) { return v.known; });
    H.font(8); H.ink(110);
    if (any) { doc.setFillColor(205, 211, 205); doc.roundedRect(NX, y - 6, 20, 7, 3.5, 3.5, 'F'); H.T('your normal range', NX + 25, y); }
    doc.setFillColor(40, 40, 40); doc.circle(NX + (any ? 104 : 4), y - 2.6, 3.2, 'F'); H.T('this round', NX + (any ? 111 : 11), y);
    if (V.rows.some(function (v) { return !v.known; })) H.T((any ? 'Still learning = ' : 'Still learning your game: ') + 'compared with the ' + T.baselineName + ' average until you have a few more rounds', NX + (any ? 170 : 70), y);
    y += 14;
    H.T('worse', BX, y); H.T(any ? 'your average' : T.baselineName + ' average', BX + BW / 2, y, { align: 'center' }); H.T('better', BX + BW, y, { align: 'right' }); H.ink(); y += 8;
    // one scale for every row, centred on the golfer's average (or the benchmark while still learning)
    var R = 1; V.rows.forEach(function (v) { var c = v.known ? v.avg : 0; R = Math.max(R, Math.abs(v.value - c), v.known ? Math.abs(v.lo - c) : 0, v.known ? Math.abs(v.hi - c) : 0); }); R *= 1.12;
    V.rows.forEach(function (v) {
      var c = v.known ? v.avg : 0, X = function (q) { return BX + BW / 2 + Math.max(-1, Math.min(1, (q - c) / R)) * BW / 2; }, tone = PDF_TONE[v.tone] || PDF_TONE.none;
      doc.setDrawColor(228); doc.setLineWidth(0.4); doc.line(M, y, M + W, y); doc.setDrawColor(0);
      H.font(11.5); H.ink(30); H.T(v.name, NX, y + 19); H.ink();
      doc.setFillColor(241, 243, 241); doc.roundedRect(BX, y + 11, BW, 9, 4.5, 4.5, 'F');
      if (v.known) { var x0 = X(v.lo), x1 = Math.max(X(v.hi), x0 + 9); doc.setFillColor(205, 211, 205); doc.roundedRect(x0, y + 11, x1 - x0, 9, 4.5, 4.5, 'F'); }
      doc.setDrawColor(150); doc.setLineWidth(0.6); doc.line(BX + BW / 2, y + 8, BX + BW / 2, y + 23); doc.setDrawColor(0);
      doc.setFillColor(tone.dot[0], tone.dot[1], tone.dot[2]); doc.setDrawColor(255); doc.setLineWidth(1.4); doc.circle(X(v.value), y + 15.5, 5.6, 'FD'); doc.setDrawColor(0);
      H.font(8.5); var lab = SG.pdfSafe(v.label), lw = doc.getTextWidth(lab) + 14;
      doc.setFillColor(tone.bg[0], tone.bg[1], tone.bg[2]); doc.roundedRect(M + W - lw, y + 8, lw, 15, 7.5, 7.5, 'F');
      doc.setTextColor(tone.tx[0], tone.tx[1], tone.tx[2]); H.T(lab, M + W - lw / 2, y + 18.6, { align: 'center' }); H.ink();
      y = !v.known || (v.status === 'normal' && !(v.trend && v.trend.dir !== 'steady')) ? y + 31 : pdfLines(doc, H, v.text, NX, y + 37, W, 9, 95, 11.5) + 1; // a plain normal (or still-learning) row needs no sentence
    });
    doc.setDrawColor(228); doc.setLineWidth(0.4); doc.line(M, y, M + W, y); doc.setDrawColor(0); y += 14;
    // Practice this week: the dark green box
    var BOT = H.PH - M - 14, pad = 14, iw = W - 2 * pad, coachN = V.coach.length, items = V.plan.map(function (p, i) { return { t: pdfWrap(doc, H, (i + 1) + '. ' + p.title, iw, 12), s: pdfWrap(doc, H, (V.plan.length > 1 ? 'About ' + p.share + '% of your practice time' : 'Most of your practice time') + ' - ' + p.why, iw - 14, 9.5), d: pdfWrap(doc, H, p.drill, iw - 14, 9.5) }; });
    var none = items.length ? null : pdfWrap(doc, H, 'Nothing needs extra work this week. Keep your normal practice mix.', iw, 11);
    var planH = function () { return pad + 10 + (none ? none.length * 14 + 6 : items.reduce(function (t, it) { return t + it.t.length * 16 + 1 + (it.s.length + it.d.length) * 12.5 + 7; }, 0)) + pad - 6; };
    var mkCoach = function () { return V.coach.slice(0, coachN).map(function (c) { return { t: pdfWrap(doc, H, c.text, iw, 10.5), a: pdfWrap(doc, H, c.ask, iw - 14, 9.5) }; }); }, cl = mkCoach();
    var coachH = function () { return pad + 10 + (cl.length ? cl.reduce(function (t, c) { return t + c.t.length * 13.5 + c.a.length * 12 + 7; }, 0) : 2 * 13.5 + 4) + pad - 6; };
    // keep it to one page: first the drills of the 2nd and 3rd practice items go, then the 3rd coach note
    var fits = function () { return y + planH() + 12 + coachH() + 18 + (T.good.length ? 16 : 0) <= BOT; };
    for (var q = items.length - 1; q >= 1 && !fits(); q--) items[q].d = [];
    if (!fits() && coachN > 2) { coachN = 2; cl = mkCoach(); }
    var bh = planH();
    doc.setFillColor(16, 59, 36); doc.roundedRect(M, y, W, bh, 10, 10, 'F');
    var yy = y + pad + 8; H.font(8.5); doc.setTextColor(244, 210, 138); H.T('PRACTICE THIS WEEK', M + pad, yy); yy += 4;
    if (none) { H.font(11); doc.setTextColor(255); none.forEach(function (s) { yy += 14; H.T(s, M + pad, yy); }); }
    items.forEach(function (it) { yy += 1; H.font(12); doc.setTextColor(255); it.t.forEach(function (s) { yy += 16; H.T(s, M + pad, yy); });
      H.font(9.5); doc.setTextColor(244, 210, 138); it.s.forEach(function (s) { yy += 12.5; H.T(s, M + pad + 14, yy); });
      doc.setTextColor(200, 220, 207); it.d.forEach(function (s) { yy += 12.5; H.T(s, M + pad + 14, yy); }); yy += 7; });
    H.ink(); y += bh + 12;
    // Ask your coach: repeated miss patterns over the last few rounds
    var cnone = cl.length ? null : pdfWrap(doc, H, 'No repeated miss pattern over your last ' + V.poolRounds + ' round' + (V.poolRounds === 1 ? '' : 's') + '. Patterns show up when you enter where the misses went.', iw, 10.5);
    var ch = pad + 10 + (cnone ? cnone.length * 13.5 + 4 : cl.reduce(function (t, c) { return t + c.t.length * 13.5 + c.a.length * 12 + 7; }, 0)) + pad - 6;
    doc.setDrawColor(196, 204, 198); doc.setLineWidth(0.8); doc.roundedRect(M, y, W, ch, 10, 10, 'S'); doc.setDrawColor(0);
    yy = y + pad + 8; H.font(8.5); H.ink(110); H.T('ASK YOUR COACH', M + pad, yy); yy += 2;
    if (cnone) { H.font(10.5); H.ink(70); cnone.forEach(function (s) { yy += 13.5; H.T(s, M + pad, yy); }); }
    cl.forEach(function (c) { H.font(10.5); H.ink(30); c.t.forEach(function (s) { yy += 13.5; H.T(s, M + pad, yy); }); H.font(9.5); H.ink(100); c.a.forEach(function (s) { yy += 12; H.T(s, M + pad + 14, yy); }); yy += 7; });
    H.ink(); y += ch + 18;
    if (T.good.length && y <= BOT) { H.font(10.5); doc.setTextColor(31, 122, 68); H.T('Went well:', M, y); H.ink(); y = pdfLines(doc, H, T.good.join(', ') + '.', M + 58, y, W - 58, 10.5, 50) + 10; }
    if (y + 34 <= BOT) pdfKnowBars(doc, H, T.progress, M, Math.max(y + 4, BOT - 40), W); // how well Strokewise knows your game, when there is room
    return T;
  }
  // My Game + My Practice pages for the stats report (the player's chosen My Game time frame)
  // v175: parts { game, practice } – the My Game report can leave either page out (the Stats PDF has both)
  function pdfMyGamePages(doc, H, who, parts) {
    if (!who) return Promise.resolve();
    var D = mgData(who), P = D.period, M = H.M, W = H.PW - 2 * M, logs = practiceOf(who), PB = MYGAME.practiceBuild(logs, { period: P });
    var doGame = !parts || parts.game !== false, doPrac = !parts || parts.practice !== false;
    if (!D.cur.rounds && !PB.cur.total) return Promise.resolve();
    if (doGame) {
    doc.addPage(); var y = H.header('My Game – ' + P.name);
    H.font(10); H.ink(90); H.T(who + ' · ' + D.cur.rounds + ' round' + (D.cur.rounds === 1 ? '' : 's') + ' · compared with ' + D.baselineName + (D.prev ? ' · gray = ' + D.prevName : ''), M, y); H.ink(); y += 22;
    y = pdfLines(doc, H, D.headline, M, y, W, 17, 25, 21) + 2;
    y = pdfLines(doc, H, D.lede, M, y, W, 11, 80, 14.5) + 8;
    var gy = y, gw = 380, gh = gw * 264 / 344, pg = doc.getCurrentPageInfo().pageNumber; y += gh + 10;
    var Tn = D.cur.tiles, Q = D.prev && D.prev.tiles, n1 = function (v) { return (Math.round(v * 10) / 10).toFixed(1); };
    var tiles = [['Avg score (18 holes)', Tn.score, Q && Q.score, n1, -1], ['Strokes gained / round', Tn.sg, Q && Q.sg, function (v) { return MYGAME.fmt(v); }, 1],
      ['Putts / round', Tn.putts, Q && Q.putts, n1, -1], ['Greens in regulation', Tn.gir, Q && Q.gir, function (v) { return Math.round(v) + '%'; }, 1]], tw = (W - 3 * 10) / 4;
    tiles.forEach(function (t, i) { var x = M + i * (tw + 10);
      doc.setDrawColor(214, 220, 226); doc.setLineWidth(0.6); doc.roundedRect(x, y, tw, 62, 6, 6, 'S'); doc.setDrawColor(0);
      H.font(8.5); H.ink(100); H.T(t[0], x + 8, y + 15); H.font(18); H.ink(25); H.T(t[1] == null ? '-' : t[3](t[1]), x + 8, y + 37);
      if (t[1] != null && t[2] != null) { var d = t[1] - t[2], good = t[4] > 0 ? d > 0 : d < 0, tiny = Math.abs(d) < 0.05; H.font(8.5);
        if (tiny) H.ink(100); else if (good) doc.setTextColor(31, 122, 68); else doc.setTextColor(192, 68, 47);
        H.T(tiny ? 'same as before' : (d > 0 ? 'up ' : 'down ') + t[3](Math.abs(d)).replace(/^\+/, '') + ' from ' + t[3](t[2]), x + 8, y + 53); } H.ink(); });
    y += 76;
    y = pdfLines(doc, H, 'Each spoke is strokes gained per 18 holes in one skill: Driving (par 4 and 5 tee shots), Irons 100+ (approach shots from over 100 yd), Wedges (30-100 yd), Chipping (30 yd and in), Lag putts (10 ft and over), Short putts (under 10 ft). The six add up to the total. Further out = better; the dashed line is the ' + D.baselineName + ' average. A hollow point is still learning.', M, y, W, 8.5, 110, 10.8);
    }
    return (doGame ? radarPng(MYGAME.radarSVG(D.cur, D.prev, { R: 96 })) : Promise.resolve(null)).then(function (im) {
      if (im) { var back = doc.getCurrentPageInfo().pageNumber; doc.setPage(pg); doc.addImage(im.data, 'JPEG', M + (W - gw) / 2, gy, gw, gh); doc.setPage(back); }
      if (!doPrac) return null;
      // ---- My Practice ----
      doc.addPage(); var y2 = H.header('My Practice – ' + P.name);
      var LT = MYGAME.practiceLevelText(logs, { period: P, bl: D.baseline, typical: typicalOf(who) }); // v155: practice level vs the benchmark group
      y2 = pdfLines(doc, H, SG.pdfSafe(LT.headline), M, y2, W, 17, 25, 21) + 2;
      y2 = pdfLines(doc, H, SG.pdfSafe(LT.lede + (LT.trend ? ' ' + LT.trend : '') + ' ' + P.name + ': ' + (PB.cur.total ? PB.headline + ' logged.' : 'nothing logged.')), M, y2, W, 11, 80, 14.5) + 8;
      var jobs = [];
      if (LT.level.wk >= 1 || LT.prev) { var py = y2, pw = 300, ph = pw * 264 / 344, pp = doc.getCurrentPageInfo().pageNumber; y2 += ph + 8;
        jobs.push(radarPng(MYGAME.practiceLevelSVG(LT.level, LT.prev, { R: 96 })).then(function (im2) { var b2 = doc.getCurrentPageInfo().pageNumber; doc.setPage(pp); doc.addImage(im2.data, 'JPEG', M + (W - pw) / 2, py, pw, ph); doc.setPage(b2); }));
        // v175: wrapped here (not with maxWidth) so each line stays inside the margins
        var keyL = pdfWrap(doc, H, 'Blue = your practice level now (minutes a week, builds over ~6 weeks, fades without practice)' + (LT.prev ? ' · gray = ' + (P.id === '1y' ? 'a year ago' : P.id === '30d' ? '30 days ago' : '3 months ago') : '') + ' · dashed ring = ' + LT.level.bench.who + ' avg (~' + LT.level.bench.h + ' h a week)', W, 8.5);
        H.ink(100); keyL.forEach(function (l, k) { H.T(l, M + W / 2, y2 + k * 11, { align: 'center' }); }); H.ink(); y2 += 26 + (keyL.length - 1) * 11; }
      var V = MYGAME.practiceVsGame(D.cur, PB.cur);
      if (V && !recsOn(who) && /^Practice more /.test(V.headline)) V.headline = V.gap.name + ': ' + Math.round(V.gap.lostShare * 100) + '% of lost strokes, ' + Math.round(V.gap.timeShare * 100) + '% of practice'; // v215: the comparison, no advice
      if (V) {
        H.font(12.5); H.ink(30); H.T('Strokes lost vs practice time', M, y2); y2 += 13;
        H.font(8.5); H.ink(100); H.T(D.period.name + ' · ' + D.cur.rounds + ' round' + (D.cur.rounds === 1 ? '' : 's'), M, y2); H.ink(); y2 += 14; // v244: the time frame
        y2 = pdfLines(doc, H, V.headline + ' – ' + V.lede, M, y2, W, 10, 70, 13) + 8;
        var lx = M + 110, bw = W - 110 - 44;
        V.rows.forEach(function (rw) {
          var gapRow = rw.k === V.gap.k && V.gap.lostShare - V.gap.timeShare >= 0.15; H.font(9.5); if (gapRow) doc.setTextColor(192, 68, 47); else H.ink(40); H.T(rw.name, M, y2 + 9); H.ink();
          [[rw.lostShare, [226, 112, 92]], [rw.timeShare, [47, 111, 201]]].forEach(function (b, j) { var by = y2 + j * 10;
            doc.setFillColor(232, 236, 232); doc.roundedRect(lx, by, bw, 6, 3, 3, 'F'); if (b[0] > 0) { doc.setFillColor(b[1][0], b[1][1], b[1][2]); doc.roundedRect(lx, by, Math.max(6, bw * b[0]), 6, 3, 3, 'F'); }
            H.font(8); H.ink(100); H.T(Math.round(b[0] * 100) + '%', M + W, by + 6, { align: 'right' }); H.ink(); });
          y2 += 26; });
        H.font(8.5); doc.setTextColor(226, 112, 92); H.T('Share of strokes lost', lx, y2 + 2); doc.setTextColor(47, 111, 201); H.T('Share of practice time', lx + 130, y2 + 2); H.ink(); y2 += 20;
      }
      var recent = logs.filter(function (e) { var t = Date.parse(e.date), w = MYGAME.windows(P).cur; return t >= w[0] && t < w[1]; }).sort(function (a, b) { return b.date.localeCompare(a.date) || b.id.localeCompare(a.id); }).slice(0, 12);
      if (recent.length && y2 < H.PH - 140) {
        H.font(12.5); H.ink(30); H.T('Practice log', M, y2); y2 += 16;
        recent.forEach(function (e) { if (y2 > H.PH - 60) return; var sp = MYGAME.SPOKES.filter(function (x) { return x.k === e.spoke; })[0];
          H.font(9.5); H.ink(50); H.T(new Date(Date.parse(e.date)).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), M, y2); H.T(e.focus || sp.name, M + 60, y2); H.ink(110); H.T(sp.name, M + 280, y2);
          H.ink(40); H.T(MYGAME.hm(e.min), M + W, y2, { align: 'right' }); H.ink(); doc.setDrawColor(230); doc.setLineWidth(0.4); doc.line(M, y2 + 5, M + W, y2 + 5); doc.setDrawColor(0); y2 += 16; });
      }
      return Promise.all(jobs);
    });
  }
  function makeReport() {
    var r = round(); if (!r) return Promise.reject(new Error('No round'));
    var R = reportData(r), S = R.S, P = SG.pdfSafe, player = playerName() || r.player || '', dateTxt = new Date(r.date).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    return Promise.all([loadJsPDF(), roundCover(r)]).then(function (pre) {
      var doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'letter', orientation: 'portrait' }), M = 36, PW = 612, PH = 792, y;
      doc.setProperties({ title: 'Strokewise round report – ' + (r.course || '') + ' ' + dateTxt, author: player, creator: 'Strokewise' });
      doc.addImage(pre[1].data, 'JPEG', 0, 0, PW, PH); doc.addPage(); // v137 cover, the Instagram-picture look
      // v109: every bit of text is logged (page, left / right edge) so a test can check nothing runs past the right margin
      var LAY = [], TABS = [], txt0 = doc.text.bind(doc);
      doc.text = function (t, x, yy, o) {
        var L = Array.isArray(t) ? t : [t], al = (o && o.align) || 'left', lh = doc.getFontSize() * doc.getLineHeightFactor(), pg = doc.getCurrentPageInfo().pageNumber;
        L.forEach(function (s, k) { var w = doc.getTextWidth(String(s)), x0 = al === 'right' ? x - w : al === 'center' ? x - w / 2 : x; if (String(s).trim()) LAY.push({ p: pg, t: String(s), x0: x0, x1: x0 + w, y: yy + k * lh }); });
        return txt0(t, x, yy, o);
      };
      var T = function (t, x, yy, o) { doc.text(P(t), x, yy, o); };
      // light type only: Helvetica normal everywhere (no bold), headings just a little darker / bigger
      var font = function (sz) { doc.setFont('helvetica', 'normal'); doc.setFontSize(sz); };
      var ink = function (g) { doc.setTextColor(g == null ? 30 : g); };
      var header = function (title) {
        font(9); ink(110); T((player ? player + ' · ' : '') + (r.course || 'Round') + ' · ' + dateTxt, M, 26); T('Strokewise', PW - M, 26, { align: 'right' });
        font(16); ink(25); T(title, M, 54); doc.setDrawColor(190); doc.setLineWidth(0.6); doc.line(M, 63, PW - M, 63); doc.setDrawColor(0); ink(); return 84;
      };
      var heading = function (t, x, yy) { font(11.5); ink(40); T(t, x, yy); ink(); };
      // v109 table: one column list (x, width, align) used for the header AND every row, so a header sits right over its numbers.
      // Number columns are right-aligned (header too, same right edge); text columns left-aligned. Widths shrink to fit inside the margins.
      // rows[0] = header. opt: fs, rh, align: ['left'|'right'|'center' ...], group(row), cont (title for an overflow page), clip, bfs (body font size)
      var NUMRE = /^[-+]?[\d.,/ %()]*( ?(ft|yd))?$|^[-\u2013]$|^$/;
      var table = function (rows, x, yy, widths, opt) {
        opt = opt || {}; var rh = opt.rh || 16, fs = opt.fs || 10, bfs = opt.bfs || fs, isG = function (row) { return !!(opt.group && opt.group(row)); };
        var room = PW - M - x, tot = widths.reduce(function (a, b) { return a + b; }, 0), k = tot > room ? room / tot : 1, cx = x;
        var cols = rows[0].map(function (h, j) {
          var w = (widths[j] || 60) * k, body = rows.slice(1).filter(function (rw) { return !isG(rw); }).map(function (rw) { return String(rw[j] == null ? '' : rw[j]); });
          var al = (opt.align && opt.align[j]) || (j > 0 && body.length && body.every(function (c) { return NUMRE.test(c); }) && body.some(function (c) { return /\d/.test(c); }) ? 'right' : 'left');
          var c = { x: cx, w: w, align: al, at: al === 'right' ? cx + w - 5 : al === 'center' ? cx + w / 2 : cx + 5 }; cx += w; return c;
        });
        var TW = cx - x, rec = { p: 0, x: x, w: TW, cols: cols, cells: [] }; TABS.push(rec);
        var fit = function (s, w) { s = P(s); while (s.length > 2 && doc.getTextWidth(s) > w - 8) s = s.slice(0, -3) + '..'; return s; };
        var cell = function (s, j, yb, hdr) { var c = cols[j]; doc.text(s, c.at, yb, c.align === 'left' ? undefined : { align: c.align });
          var w = doc.getTextWidth(String(s)); if (Array.isArray(s)) w = Math.max.apply(null, s.map(function (q) { return doc.getTextWidth(q); }));
          var x0 = c.align === 'right' ? c.at - w : c.align === 'center' ? c.at - w / 2 : c.at; rec.cells.push({ p: doc.getCurrentPageInfo().pageNumber, row: hdr ? 0 : 1, col: j, x0: x0, x1: x0 + w }); };
        var drawHead = function () {
          font(fs * 0.92); var L = rows[0].map(function (h, j) { return doc.splitTextToSize(P(h), cols[j].w - 9).slice(0, 2); }), n = Math.max.apply(null, L.map(function (l) { return l.length; }));
          var hh = rh + (n - 1) * fs; doc.setFillColor(238, 241, 238); doc.roundedRect(x, yy - rh + 4, TW, hh, 3, 3, 'F'); ink(85);
          L.forEach(function (l, j) { if (l.length) cell(l, j, yy, true); }); ink(); yy += hh; rec.p = rec.p || doc.getCurrentPageInfo().pageNumber;
        };
        var stop = false; drawHead();
        rows.slice(1).forEach(function (row) {
          if (stop) return;
          if (yy + rh > PH - M - 14) { if (opt.clip) { stop = true; return; } doc.addPage(); yy = header(opt.cont || 'continued'); drawHead(); }
          var g = isG(row); if (g) { doc.setFillColor(248, 249, 248); doc.rect(x, yy - rh + 4, TW, rh, 'F'); }
          font(g ? fs : bfs); ink(g ? 60 : 30);
          row.forEach(function (c, j) { if (j < cols.length && String(c == null ? '' : c) !== '') cell(fit(c, cols[j].w), j, yy, false); });
          doc.setDrawColor(228); doc.setLineWidth(0.4); doc.line(x, yy + 4, x + TW, yy + 4); doc.setDrawColor(0); ink();
          yy += rh;
        });
        return yy;
      };
      // wrapped note text that always stays inside the margins
      var note = function (t, x, yy, w, sz) { font(sz || 8); ink(100); var L = doc.splitTextToSize(P(t), w || PW - M - x); doc.text(L, x, yy); ink(); return yy + L.length * (sz || 8) * 1.25 + 4; };
      var rgb = function (h) { h = (h || '#000').replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); var c = parseInt(h, 16); return [(c >> 16) & 255, (c >> 8) & 255, c & 255]; };
      var swatch = function (it, x, y) { // x,y = left / vertical middle of a 22pt swatch box
        var f = function (c) { var v = rgb(c); doc.setFillColor(v[0], v[1], v[2]); }, d = function (c) { var v = rgb(c); doc.setDrawColor(v[0], v[1], v[2]); };
        doc.setLineDashPattern([], 0);
        if (it.k === 'ln' || it.k === 'lndot') { d(it.c); doc.setLineWidth(3); doc.line(x, y, x + (it.k === 'lndot' ? 14 : 22), y); if (it.k === 'lndot') { f(it.c); d('#000'); doc.setLineWidth(1); doc.circle(x + 17, y, 4, 'FD'); } }
        else if (it.k === 'dash') { d(it.c); doc.setLineWidth(2); doc.setLineDashPattern([4, 2], 0); doc.line(x, y, x + 22, y); doc.setLineDashPattern([], 0); }
        else if (it.k === 'dot' || it.k === 'num') { f(it.c); d(it.b || '#000'); doc.setLineWidth(1.2); doc.circle(x + 8, y, 5, 'FD'); if (it.k === 'num' && it.n) { doc.setTextColor(255); font(6, true); T(it.n, x + 8, y + 2, { align: 'center' }); doc.setTextColor(0); } }
        else if (it.k === 'ring') { f('#fff'); d(it.b); doc.setLineWidth(2.2); doc.circle(x + 8, y, 4.6, 'FD'); }
        else if (it.k === 'ringx') { f('#fff'); d(it.c); doc.setLineWidth(2); doc.circle(x + 8, y, 5, 'FD'); d('#000'); doc.setLineWidth(1.2); doc.line(x + 5.6, y - 2.4, x + 10.4, y + 2.4); doc.line(x + 5.6, y + 2.4, x + 10.4, y - 2.4); }
        else if (it.k === 'sw') { f(it.c); d(it.b || '#555'); doc.setLineWidth(0.5); doc.rect(x, y - 5, 22, 10, 'FD'); }
        else if (it.k === 'diamond') { f(it.c || '#888'); d('#000'); doc.setLineWidth(1); doc.lines([[6, 6], [-6, 6], [-6, -6], [6, -6]], x + 8, y - 6, [1, 1], 'FD', true); doc.setTextColor(255); font(7, true); T('?', x + 8, y + 2.5, { align: 'center' }); doc.setTextColor(0); }
        else if (it.k === 'star') { f('#ffd23f'); d('#1e6fd9'); doc.setLineWidth(1); var pts = []; for (var a = 0; a < 10; a++) { var rr = a % 2 ? 2.4 : 6, an = -Math.PI / 2 + a * Math.PI / 5; pts.push([x + 8 + rr * Math.cos(an), y + rr * Math.sin(an)]); }
          doc.lines(pts.slice(1).map(function (p, k) { return [p[0] - pts[k][0], p[1] - pts[k][1]]; }), pts[0][0], pts[0][1], [1, 1], 'FD', true); }
        else if (it.k === 'pin') { d('#000'); doc.setLineWidth(1.2); doc.line(x + 8, y + 5, x + 8, y - 6); f('#d0213a'); doc.triangle(x + 8, y - 6, x + 15, y - 3.5, x + 8, y - 1, 'F'); f('#000'); doc.circle(x + 8, y + 5, 1.6, 'F'); }
        else if (it.k === 'dring') { d('#555'); doc.setLineWidth(1); doc.setLineDashPattern([2, 2], 0); doc.circle(x + 11, y, 5.5, 'S'); doc.setLineDashPattern([], 0); }
        else if (it.k === 'txt') { font(11, true); T(it.c, x + 8, y + 4, { align: 'center' }); }
        else if (it.k === 'badge') { f('#222'); doc.roundedRect(x, y - 5, 22, 10, 5, 5, 'F'); }
        doc.setLineWidth(1); doc.setDrawColor(0);
      };
      var legendBox = function (items, x, y, w, cols) {
        if (!items || !items.length) return y;
        font(9, true); T('Legend', x, y); y += 6; var cw2 = (w - (cols - 1) * 10) / cols, col = 0, rowH = 0, y0 = y;
        items.forEach(function (it) { font(8); var tl = doc.splitTextToSize(P(it.t), cw2 - (it.k === 'none' ? 0 : 28)), hh = Math.max(14, tl.length * 9.5 + 4), xx = x + col * (cw2 + 10);
          if (it.k !== 'none') swatch(it, xx, y0 + 7); font(8); doc.text(tl, xx + (it.k === 'none' ? 0 : 28), y0 + 10); rowH = Math.max(rowH, hh);
          if (++col >= cols) { col = 0; y0 += rowH; rowH = 0; } });
        return y0 + rowH + 14;
      };
      // ---- v165: page 2 is the Round takeaway (the verdict); the tables moved to the back as "The numbers" ----
      var TK = pdfTakeawayPage(doc, { M: M, PW: PW, PH: PH, font: font, ink: ink, T: T, header: header }, r);
      var numbers = function () {
      // ---- Page 1: round summary + round stats (the same rows as the Round stats screen) ----
      var grab = function (html) { var d = document.createElement('div'); d.innerHTML = html; return d; };
      var tx = function (el) { return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; };
      doc.addPage(); y = header('The numbers – round summary');
      font(12); ink(30); T((player || 'Player') + ' – ' + (r.course || 'Round'), M, y); font(10); ink(100); T(dateTxt + ' · compared with ' + blName(R.bl), M, y + 16); ink(); y += 40;
      var top = grab(rsTopHTML(r, S)), thr = top.querySelector('#rs-thru'), topV = [].map.call(top.querySelectorAll('td'), function (td) {
        var c = td.cloneNode(true), s = c.querySelector('small'); if (s) s.remove(); return tx(c) + (td === (thr && thr.parentNode) ? ' (' + tx(thr) + ')' : ''); });
      y = table([[].map.call(top.querySelectorAll('th'), tx).concat(['Strokes gained'])].concat([topV.concat([S.holesDone ? fmtSG(S.sgTotal) : '-'])]), M, y, [108, 108, 108, 108, 108],
        { align: ['center', 'center', 'center', 'center', 'center'], fs: 9.5, bfs: 17, rh: 26 }) + 14;
      heading('Quick view', M, y); y += 16;
      var qv = grab(quickViewHTML(S));
      y = table([['', 'Result', 'Detail', 'SG']].concat([].map.call(qv.querySelectorAll('.qv'), function (q) {
        return [tx(q.querySelector('.qvl')), tx(q.querySelector('b')), tx(q.querySelector('small')), tx(q.querySelector('em')).replace(/\s*SG$/, '')]; })), M, y, [150, 90, 210, 90], { align: ['left', 'right', 'left', 'right'] }) + 14;
      heading('Round stats', M, y); y += 16;
      var keepStx = view.stx; view.stx = {}; var st = grab(statTilesHTML(S)); view.stx = keepStx;
      var srows = [].map.call(st.querySelectorAll('.stxh'), function (b) { return [tx(b.querySelector('span')), tx(b.querySelector('b'))]; });
      srows.push(['3-putt holes', R.three.three + ' of ' + R.three.holes]);
      y = table([['Stat', 'This round']].concat(srows), M, y, [300, 240], { align: ['left', 'right'] }) + 6;
      y = note('Proximity = average distance from the hole after approach shots. 1st putts made inside 10 ft = first putts from 10 ft and in that went in. Lag putts = first putts over 10 ft that finished inside 3 ft.', M, y + 4);
      // ---- Page 2: the scorecard (the same numbers as the on-screen card: scorecardData) ----
      doc.addPage(); y = header('The numbers – scorecard, strokes gained vs ' + blName(R.bl));
      // v178 (Scott): the tee's course rating / slope and the round's score differential, above the scorecard
      var RR = roundRating(r), DF = roundDiff(r, S);
      if (RR) { font(10); ink(60); T([r.tee ? r.tee + ' tees' : '', 'Course rating ' + RR.rating.toFixed(1), 'Slope ' + RR.slope, DF != null ? 'Score differential ' + DF.toFixed(1) + ' (gross score)' : ''].filter(Boolean).join('  ·  '), M, y - 4); ink(); y += 8; } // one line: the page is full
      var D = scorecardData(r, S), SCG = D.rows.map(function (row) { return [row.lbl]; }), nG = D.groups.length;
      var halves = D.n > 9 ? [['Front 9', D.idx.filter(function (i) { return i < 9; }), [0]], ['Back 9', D.idx.filter(function (i) { return i >= 9; }), D.groups.map(function (g, k) { return k; }).slice(1)]]
        : [['Front 9', D.idx, D.groups.map(function (g, k) { return k; })]];
      var LW = 62, SW = 40, CW = Math.min(44, (PW - 2 * M - LW - 2 * SW) / 9), mix = function (c, a) { return c.map(function (v) { return Math.round(255 - (255 - v) * a); }); };
      var tintRGB = function (v, big) { if (v == null || Math.abs(v) < 0.005) return null; return mix(v > 0 ? [52, 160, 90] : [214, 80, 70], 0.1 + 0.45 * Math.min(Math.abs(v) / (big ? 4 : 1.5), 1)); };
      var markAt = function (m, cx, cy) { doc.setDrawColor(70); doc.setLineWidth(0.6);
        if (m === 'birdie' || m === 'eagle') { doc.circle(cx, cy, 5.8, 'S'); if (m === 'eagle') doc.circle(cx, cy, 7.6, 'S'); }
        if (m === 'bogey' || m === 'double') { doc.rect(cx - 5.8, cy - 5.8, 11.6, 11.6, 'S'); if (m === 'double') doc.rect(cx - 7.6, cy - 7.6, 15.2, 15.2, 'S'); } doc.setDrawColor(0); };
      var ynAt = function (yes, cx, cy) { var c = yes ? [45, 135, 75] : [190, 95, 85]; doc.setDrawColor(c[0], c[1], c[2]); doc.setLineWidth(0.7); doc.circle(cx, cy, 4, 'S');
        if (yes) doc.lines([[1.4, 1.5], [2.8, -3.2]], cx - 2.2, cy + 0.1, [1, 1], 'S', false); else doc.line(cx - 2.8, cy + 2.8, cx + 2.8, cy - 2.8); doc.setDrawColor(0); };
      halves.forEach(function (hf) {
        var hs = hf[1], ss = hf[2], W = LW + CW * hs.length + SW * ss.length, rec = { p: doc.getCurrentPageInfo().pageNumber, x: M, w: W, cols: [], cells: [], grid: true }; TABS.push(rec);
        rec.cols = [{ x: M, w: LW, align: 'left', at: M + 5 }].concat(hs.map(function (i, k) { var x0 = M + LW + CW * k; return { x: x0, w: CW, align: 'center', at: x0 + CW / 2 }; }),
          ss.map(function (g, k) { var x0 = M + LW + CW * hs.length + SW * k; return { x: x0, w: SW, align: 'center', at: x0 + SW / 2 }; }));
        heading(hf[0], M, y); y += 8; var gname = '', y0 = y;
        D.rows.forEach(function (row, ri) {
          if (gname && row.grp !== gname) y += 5; gname = row.grp;
          var RH = row.cls === 'sscore' ? 19 : 14, yb = y + RH / 2 + 2.8, cy = y + RH / 2, hole = ri === 0;
          if (hole) { doc.setFillColor(238, 241, 238); doc.roundedRect(M, y, W, RH, 3, 3, 'F'); }
          doc.setFillColor(247, 248, 247); doc.rect(M + LW + CW * hs.length, y + (hole ? RH : 0), SW * ss.length, hole ? 0 : RH, 'F');
          var put = function (c, j, big) {
            var col = rec.cols[j], t = c.t, rgbT = c.k === 'sg' ? tintRGB(c.v, big) : null;
            if (rgbT) { doc.setFillColor(rgbT[0], rgbT[1], rgbT[2]); doc.rect(col.x + 1, y + 1, col.w - 2, RH - 2, 'F'); }
            if (c.k === 'yn') { ynAt(c.b, col.at, cy); rec.cells.push({ p: rec.p, row: hole ? 0 : 1, col: j, x0: col.at - 4, x1: col.at + 4 }); return; }
            if (t === '') return;
            font(c.k === 'mark' ? 9.5 : c.k === 'sg' ? 7.2 : c.txt ? 7.2 : hole ? 8.5 : 8); ink(hole ? 70 : c.k === 'dash' ? 150 : 35);
            doc.text(P(t), col.at, yb, { align: 'center' }); var w = doc.getTextWidth(P(t)); rec.cells.push({ p: rec.p, row: hole ? 0 : 1, col: j, x0: col.at - w / 2, x1: col.at + w / 2 }); ink();
            if (c.k === 'mark') markAt(c.mark, col.at, cy - 0.3);
          };
          font(8); ink(hole ? 70 : 85); T(row.lbl, M + 5, yb); ink();
          hs.forEach(function (i, k) { put(row.cells[i], 1 + k, false); SCG[ri][1 + i] = row.cells[i].t; });
          ss.forEach(function (g, k) { put(row.sums[g], 1 + hs.length + k, true); SCG[ri][1 + D.n + g] = row.sums[g].t; });
          if (!hole) { doc.setDrawColor(230); doc.setLineWidth(0.4); doc.line(M, y + RH, M + W, y + RH); doc.setDrawColor(0); }
          y += RH;
        });
        doc.setDrawColor(215); doc.setLineWidth(0.5); [LW + CW * hs.length].forEach(function (dx) { doc.line(M + dx, y0, M + dx, y); }); doc.setDrawColor(0);
        y += 18;
      });
      // legend: score shapes + what the shading / icons mean
      font(8); ink(90); var lx = M, lg = [['eagle', 'Eagle or better'], ['birdie', 'Birdie'], ['par', 'Par (no mark)'], ['bogey', 'Bogey'], ['double', 'Double bogey or worse']];
      lg.forEach(function (it) { markAt(it[0], lx + 8, y - 3); ink(90); T(it[1], lx + 23, y); lx += 23 + doc.getTextWidth(it[1]) + 18; }); y += 16;
      ynAt(true, M + 8, y - 3); ink(90); T('yes', M + 16, y); ynAt(false, M + 46, y - 3); ink(90); T('no', M + 54, y);
      y = note('Strokes gained rows (Tot, OTT = off the tee, APP = approach, ARG = around the green, Putt) compare each hole with ' + blName(R.bl) + ': green = strokes gained, red = strokes lost. – = not a par 4 or 5. Blank = hole not finished. Drive dist in yards; 1st / last putt in feet. OUT / IN / TOT add up the holes (averages for drive and putt lengths, made / chances for the yes / no rows).', M + 80, y, PW - 2 * M - 80);
      // ---- Page 3: strokes gained ----
      doc.addPage(); y = header('The numbers – strokes gained vs ' + blName(R.bl));
      heading('By category', M, y); y += 16;
      y = table([['Category', 'Shots', 'SG']].concat(['tee', 'approach', 'short', 'bunker', 'putting'].map(function (k) { return [CAT_NAME[k], String(S.cats[k].n), fmtSG(S.cats[k].sg)]; })).concat([['Total', '', fmtSG(S.sgTotal)]]), M, y, [260, 90, 90]) + 16;
      heading('By distance', M, y); y += 16;
      var dist = [['From', 'Shots', 'SG', 'Avg to pin after']];
      [['Approach', SG.APPR_BUCKETS.map(function (b) { return b.id; })], ['Short game', [SG.SHORT_BUCKET]], ['Bunker', [SG.BUNKER_BUCKET]], ['Putting', ['0-5 ft', '5-15 ft', '15-30 ft', '30+ ft']]].forEach(function (g) {
        dist.push([g[0], '', '', '']); g[1].forEach(function (b) { var c = S.buckets[b]; dist.push([b, String(c.n), c.n ? fmtSG(c.sg) : '-', g[0] === 'Approach' ? (c.proxN ? Math.round(c.proxFt) + ' ft' : '-') : '']); }); });
      y = table(dist, M, y, [260, 90, 90, 100], { group: function (row) { return row[1] === '' && /^(Approach|Short game|Bunker|Putting)$/.test(row[0]); }, cont: 'The numbers – strokes gained (continued)' });
      y = note('Approach = shots from more than 30 yd off the green (par-3 tee shots included); 30-60 = over 30 up to under 60 yd, other ranges include the lower number. Short game = off the green from 30 yd and in (not sand). Bunker = from a greenside bunker, 50 yd and in; fairway bunkers count as approach. Avg to pin after = feet on the green, yards x 3 off it, 0 if holed; penalty/OB shots left out.', M, y + 6) + 12;
      heading('Same round vs every benchmark', M, y); y += 16;
      y = table([['Benchmark', 'Tee', 'Approach', 'Short', 'Bunker', 'Putting', 'Total']].concat(SG.BASELINES.map(function (b) { var X = SG.summarize(r, b.id);
        return [b.name + (b.status === 'estimated' ? ' (est.)' : '') + (b.id === R.bl ? '  <' : ''), fmtSG(X.cats.tee.sg), fmtSG(X.cats.approach.sg), fmtSG(X.cats.short.sg), fmtSG(X.cats.bunker.sg), fmtSG(X.cats.putting.sg), fmtSG(X.sgTotal)]; })), M, y, [160, 62, 62, 62, 62, 62, 70]);
      y = note('< = the benchmark this report uses. (est.) = estimated benchmark (no published table).', M, y + 6);
        return SCG;
      };
      // ---- v137: the Stats categories (all rounds, this round dashed on the par curves), each followed by this round's maps ----
      var segs = SG.pinSegments(pinDataRound()), multi = savedRounds().length > 1, BOT = PH - M - 14, GAP = 12, MCW = (PW - 2 * M - GAP) / 2, PAD = 8;
      var wrap = function (t, w, sz) { font(sz); return doc.splitTextToSize(P(t), w); };
      var plist = S.proxList.filter(function (m) { return SG.reportGroup(m.from); }), gsum = SG.REPORT_GROUPS.map(function (g) {
        var L = plist.filter(function (m) { return SG.reportGroup(m.from) === g.id; }); return { g: g, L: L, P: SG.proxStats(L) }; }).filter(function (x) { return x.L.length; });
      // a table squeezed to one line of the rows that have something in them ("Short left 3; No direction entered 9")
      var squash = function (rows) { var H = rows[0], body = rows.slice(1).filter(function (rw) { return rw.slice(1).some(function (c) { return /[1-9]/.test(c); }); }); if (!body.length) return '';
        return (H.length > 2 ? H[0] + ' (' + H.slice(1).join(' · ') + '): ' : H[0] + ': ') + body.map(function (rw) { return rw[0] + ' ' + rw.slice(1).filter(function (c) { return c && c !== '-'; }).join(' · '); }).join('; '); };
      // legend items cut to their first words ("Hit the green - label = ..." -> "Hit the green")
      var shortLeg = function (L) { return (L || []).filter(function (it) { return it.k !== 'none' && it.k !== 'txt'; }).map(function (it) { var o = {}; for (var k in it) o[k] = it[k]; o.t = String(it.t).split(/ - | \(|;|: | · white| = /)[0].trim(); return o; })
        .filter(function (it, i, A) { return it.t && A.findIndex(function (q) { return q.t === it.t; }) === i; }); };
      var HEAT_LEG = [{ k: 'sw', c: '#0050ff', t: 'Few shots' }, { k: 'sw', c: '#00e63c', t: '' }, { k: 'sw', c: '#fff000', t: '' }, { k: 'sw', c: '#e60000', t: 'Most shots' }];
      var legRows = function (items, w) { // flow layout: [{it, x}] per line
        var rows = [[]], x = 0; font(7); items.forEach(function (it) { var iw = 24 + (it.t ? doc.getTextWidth(P(it.t)) + 12 : 0); if (x + iw > w && rows[rows.length - 1].length) { rows.push([]); x = 0; } rows[rows.length - 1].push({ it: it, x: x }); x += iw; }); return rows.filter(function (r0) { return r0.length; }); };
      var mapCard = function (o, w) { // o: { title, svg, facts[], legend[] } -> measured card
        var m = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(o.svg || ''), iw = w - 2 * PAD, ih = m ? iw * (+m[2]) / (+m[1]) : 0, cap = o.cap || 330;
        if (o.side && m) { ih = cap; iw = ih * (+m[1]) / (+m[2]); if (iw > w * 0.48) { iw = w * 0.48; ih = iw * (+m[2]) / (+m[1]); } }
        else if (ih > cap) { iw = iw * cap / ih; ih = cap; }
        var tw = o.side ? w - iw - 3 * PAD : w - 2 * PAD; o.tw = tw;
        o.w = w; o.iw = iw; o.ih = ih; o.fl = []; (o.facts || []).forEach(function (f, k) { o.fl = o.fl.concat(wrap(f, tw, k ? 7.5 : 9).map(function (t) { return [t, k ? 7.5 : 9]; })); });
        o.lr = legRows(o.legend || [], tw); var th = o.fl.reduce(function (t, f) { return t + f[1] * 1.35; }, 0) + (o.lr.length ? 8 + o.lr.length * 13 : 0);
        o.h = o.side ? PAD + 14 + Math.max(ih, th) + PAD : PAD + 12 + ih + 8 + th + PAD; return o; };
      var drawMapCard = function (o, x, yy, h) {
        doc.setDrawColor(214, 220, 226); doc.setLineWidth(0.6); doc.roundedRect(x, yy, o.w, h, 6, 6, 'S'); doc.setDrawColor(0);
        font(9.5); ink(25); T(o.title, x + PAD, yy + PAD + 8); ink();
        var pg = doc.getCurrentPageInfo().pageNumber, imgY = yy + PAD + 14, imgX = o.side ? x + PAD : x + (o.w - o.iw) / 2, y2 = o.side ? imgY + 4 : imgY + o.ih + 8, tx0 = o.side ? x + 2 * PAD + o.iw : x + PAD;
        o.fl.forEach(function (f) { font(f[1]); ink(f[1] === 9 ? 40 : 95); y2 += f[1] * 1.35; T(f[0], tx0, y2 - 2); }); ink();
        if (o.lr.length) { y2 += 8; o.lr.forEach(function (row) { row.forEach(function (c) { swatch(c.it, tx0 + c.x, y2 + 4); font(7); ink(80); if (c.it.t) T(c.it.t, tx0 + c.x + 25, y2 + 6.5); ink(); }); y2 += 13; }); }
        if (!o.svg) return Promise.resolve();
        return svgToPng(o.svg, 1.8).then(function (im) { var back = doc.getCurrentPageInfo().pageNumber; doc.setPage(pg); doc.addImage(im.data, 'JPEG', imgX, imgY, o.iw, o.ih); doc.setPage(back); });
      };
      // build one card from an on-screen map (kind, view extras) or an all-rounds heat map
      var fromMap = function (title, kind, extra, facts0) { var mp = mapForReport(kind, extra); if (!mp.svg) return null;
        var facts = (facts0 || []).concat(mp.lines.filter(function (L) { return L.t && L.b; }).map(function (L) { return L.t; }).slice(0, 2)), small = mp.lines.filter(function (L) { return L.t && !L.b; }).map(function (L) { return L.t.replace(/\s+\|\s+/g, ' · '); }).filter(Boolean).slice(0, 1); // v165: no squeezed tables on the map cards (too many numbers); one short line stays
        if (kind === 'putt') small = small.map(function (t) { return t.replace(/^Distance \(Putts · Made · Make %\): /, 'Made by distance: '); });
        return { title: title, svg: mp.svg, facts: facts.concat(small), legend: shortLeg(mp.legend) }; };
      var fromHeat = function (title, kind) { if (!multi) return null; var hm = heatReport(kind); if (!hm.svg) return null;
        return { title: title, svg: hm.svg, facts: hm.lines.slice(0, 4).map(function (L) { return L.t; }).concat(kind === 'fw' ? ['Par 4 and 5 tee shots, layups left out.'] : []), legend: HEAT_LEG }; };
      var PROX_LEG = function (G) { return [{ k: 'ln', c: G.color, t: 'Shot' }, { k: 'dot', c: G.color, b: '#000', t: 'Hit green (ft)' }, { k: 'ringx', c: G.color, t: 'Missed (yd)' }, { k: 'star', t: 'Holed' }, { k: 'dash', c: '#e00016', t: 'D1 women avg' }]; };
      // place cards two per row (a full-width card takes the row), new page when a row would not fit
      var placeRows = function (cards, title) {
        var q = Promise.resolve(), rows = [], row = null;
        cards.filter(Boolean).forEach(function (c) { if (c.full) { rows.push([c]); row = null; return; } if (!row || row.length === 2) { row = []; rows.push(row); } row.push(c); });
        rows.forEach(function (rw) { q = q.then(function () {
          rw.forEach(function (c) { mapCard(c, c.full ? PW - 2 * M : MCW); }); var h = Math.max.apply(null, rw.map(function (c) { return c.h; }));
          if (K.y + h > BOT) K.newPage(title + ' (continued)');
          var yy = K.y; K.y += h + 12; return Promise.all(rw.map(function (c, k) { return drawMapCard(c, rw.length === 1 && !c.full ? M + (PW - 2 * M - c.w) / 2 : M + k * (MCW + GAP), yy, h); }));
        }); });
        return q;
      };
      // v165: each "this round" section opens with one sentence that says what the pictures show (the takeaway's line for that area)
      var section = function (title, note, area) { K.newPage(title);
        var tile = area && TK && TK.ok ? TK.tiles.filter(function (t) { return t.k === area; })[0] : null, row = tile && TK.verdict.rows.filter(function (v) { return v.k === area; })[0];
        var say = tile && tile.text ? tile.text.split(' Not in left/right:')[0] + (row && row.known ? ' ' + (row.status === 'low' ? 'Worse than usual for you.' : row.status === 'high' ? 'Better than usual for you.' : 'Normal for you.') : '') : '';
        if (say) { font(12.5); var L = doc.splitTextToSize(P(say), PW - 2 * M); ink(25); L.forEach(function (ln, i) { T(ln, M, K.y + 2 + i * 16); }); ink(); K.y += L.length * 16 + 6; }
        if (note) { font(10); ink(90); T(note, M, K.y - 2); ink(); K.y += 16; } };
      var pd = pmissData(false);
      var AFTER = {
        driver: function () { section('Driver – this round', 'Tee shots on par 4s and 5s' + (multi ? ', with all your rounds beside it' : ''), 'tee');
          return placeRows([fromMap('Tee shots – this round', 'fw'), fromHeat('Tee shots – all rounds', 'fw')], 'Driver – this round'); },
        approach: function () { section('Approach – this round', gsum.length ? gsum.length + ' distance group' + (gsum.length === 1 ? '' : 's') + ' · ' + plist.length + ' approaches' : '', 'approach');
          if (gsum.length) { K.y = table([['Group', 'Shots', 'Greens hit', 'Avg ft - greens hit', 'Avg ft - all']].concat(gsum.map(function (x) { var Q = x.P;
            return [x.g.name, String(Q.n), Q.hits + '/' + Q.n + ' (' + Math.round(Q.hitPct) + '%)', Q.avgHitFt == null ? '-' : Math.round(Q.avgHitFt) + ' ft', Q.avgAllFt == null ? '-' : Math.round(Q.avgAllFt) + ' ft']; })), M, K.y + 4, [130, 60, 110, 120, 120], { fs: 8.5, rh: 13 }) + 12; }
          var cards = [fromMap('Greens in regulation', 'gir'), fromMap('Approach misses', 'miss')];
          gsum.forEach(function (x) { var c = fromMap('Proximity – ' + x.g.name, 'prox', { proxReport: true, proxGroup: x.g.id }, [x.P.n + ' shot' + (x.P.n === 1 ? '' : 's') + ' · greens ' + x.P.hits + '/' + x.P.n + ' · ' + (x.P.avgAllFt == null ? '' : 'avg ' + Math.round(x.P.avgAllFt) + ' ft')]);
            if (c) { c.facts = c.facts.slice(0, 1).concat(c.facts.slice(1).filter(function (f) { return /\(/.test(f); })); c.legend = PROX_LEG(x.g); c.cap = 285; c.full = true; c.side = true; cards.push(c); } });
          cards.push(fromHeat('GIR – all rounds', 'gir'));
          if (segs.length) cards.push({ full: true, cap: 360, title: 'Pin location', svg: pinReportSVG(segs), facts: [squash([['Pin', 'Holes', 'GIR', 'Avg ft (GIR)']].concat(segs.map(function (s0) { return [s0.name, String(s0.holes), s0.gir + '/' + s0.holes, s0.avgHitFt == null ? '-' : Math.round(s0.avgHitFt) + ' ft']; })))],
            legend: [{ k: 'dot', c: '#ffffff', b: '#000', t: 'Green hit' }, { k: 'dot', c: '#e0102a', b: '#000', t: 'Missed green' }, { k: 'pin', t: 'Pin' }, { k: 'dring', t: '20 ft' }] });
          return placeRows(cards, 'Approach – this round'); },
        putting: function () { section('Putting – this round', S.putts + ' putts · ' + R.three.three + ' three-putt hole' + (R.three.three === 1 ? '' : 's'), 'putting');
          var cards = [fromMap('1st putts', 'putt', { puttN: '1' }), fromMap('2nd putts', 'putt', { puttN: '2' })];
          SG.PMISS_GROUPS.filter(function (g) { return pd.counts[g.id]; }).reverse().forEach(function (g) { cards.push(fromMap('1st putts made inside 10 ft – ' + g.name, 'pmiss', { pmG: g.id })); });
          cards.forEach(function (c) { if (c) c.cap = c.cap2 || 200; });
          return placeRows(cards, 'Putting – this round'); }
      };
      var K = { M: M, PW: PW, BOT: BOT, font: font, ink: ink, T: T, wrap: wrap, header: header, imgScale: 2, after: function (id) { return AFTER[id] ? AFTER[id]() : null; } };
      var chain = pdfStatsCats(doc, statsPdfData({ round: r }).cats, K);
      return chain.then(function () {
        var SCG = numbers();
        var n = doc.getNumberOfPages();
        for (var i = 2; i <= n; i++) { doc.setPage(i); font(8); doc.setTextColor(130); T('Page ' + i + ' of ' + n, PW - M, PH - 18, { align: 'right' }); doc.setTextColor(0); }
        return { blob: new Blob([doc.output('arraybuffer')], { type: 'application/pdf' }), pages: n, name: SG.reportFileName(r.course, player, r.date),
          layout: { PW: PW, PH: PH, M: M, text: LAY, tables: TABS }, scorecard: SCG };
      });
    });
  }
  // ---------- v126 Stats PDF: everything on the Stats page (every category, open or closed), drawn from the page's own SVG graphs ----------
  // The page is rendered off-screen with every category and the Putt misses sub-menu open; each graph's SVG gets its on-screen CSS
  // copied onto it (so the picture matches the page) and goes into the PDF as a crisp image, two graphs per row, never split by a page break.
  var ST_SVG_PROPS = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-opacity', 'opacity', 'font-size', 'font-weight', 'stroke-linecap', 'stroke-linejoin', 'paint-order', 'letter-spacing'];
  function svgInline(svg) {
    var c = svg.cloneNode(true), src = svg.querySelectorAll('*'), dst = c.querySelectorAll('*');
    for (var i = 0; i < src.length; i++) { var cs = getComputedStyle(src[i]); dst[i].setAttribute('style', ST_SVG_PROPS.map(function (p) { return p + ':' + cs.getPropertyValue(p); }).join(';')); }
    [].slice.call(c.querySelectorAll('.sthit, title')).forEach(function (e) { e.remove(); }); c.removeAttribute('class'); c.removeAttribute('style');
    // 5 units of air each side so end labels (e.g. the last date) are not cut off in the picture
    var vb = /^0 0 ([\d.]+) ([\d.]+)$/.exec(c.getAttribute('viewBox') || '');
    if (vb) { var g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('transform', 'translate(5,0)'); while (c.firstChild) g.appendChild(c.firstChild); c.appendChild(g); c.setAttribute('viewBox', '0 0 ' + (+vb[1] + 10) + ' ' + vb[2]); }
    return c.outerHTML;
  }
  // the newest finished round of the rounds on the Stats page (the round in progress is not used until it is finished)
  function stLastRound(D) { return D.all.length ? D.all[D.all.length - 1] : null; }
  function statsPdfData(opts) {
    opts = opts || {}; var OR = opts.round || null;
    var keep = { stOpen: view.stOpen, stSel: view.stSel, stPmB: view.stPmB, pdf: view.pdf, stMode: view.stMode, stCmp: view.stCmp, stPlayer: view.stPlayer, stPick: view.stPick, stAppB: view.stAppB };
    view.stOpen = { driver: true, approach: true, putting: true, chipping: true, bunker: true, scoring: true, pmiss: true }; view.stSel = null; view.pdf = null; view.stAppB = null; // v275: the PDF shows All approaches
    if (OR) { view.stMode = 'all'; view.stCmp = false; if (OR.player) view.stPlayer = OR.player; } // the round PDF always shows every finished round
    var box = document.createElement('div'); box.style.cssText = 'position:fixed;left:-10000px;top:0;width:390px';
    var tx = function (e) { return e ? SG.pdfSafe(e.textContent.replace(/\s+/g, ' ')) : ''; };
    try {
      var D = statsData(); box.innerHTML = statsHTML(); document.body.appendChild(box);
      var pg = box.querySelector('.statspage'), extra = document.createElement('div'); pg.appendChild(extra);
      // v137: Stats PDF = the page's own all-rounds par curves; round PDF = all rounds in colour with THIS round dashed
      var last = stLastRound(D), DL = OR ? { mode: 'all', shown: [statsRound(OR, stBlNow())], all: D.all, flip: true } : null;
      extra.innerHTML = '<div id="pdfpm">' + (OR ? stPmissCard(D, 'all') : PM_BANDS.map(function (b) { return stPmissCard(D, b.id); }).join('')) + '</div>' +
        '<div id="pdfpar">' + (DL ? [3, 4, 5].map(function (par) { return stDist(par, DL); }).join('') : '') + '</div>';
      var card = function (el) {
        var t = el.querySelector('.sth > span:first-child'), v = el.querySelector('.sth .stv'), svg = el.querySelector('svg.stchart');
        var note = [].slice.call(el.querySelectorAll('p.stnote')).map(tx).filter(Boolean).join(' ');
        if (/^st-pm/.test(el.id) && el.id !== 'st-pmall') note = ''; // the putt-miss explanation is printed once, on the All distances grid
        var s2 = /^st-pm/.test(el.id) && el.querySelector('.st2nd b'); // v127: avg 2nd putt in the PDF grid header too
        if (s2) v = { textContent: (v ? v.textContent : '') + ' · avg 2nd putt ' + s2.textContent };
        return { kind: 'card', id: el.id, title: tx(t), val: tx(v), svg: svg ? svgInline(svg) : '', lines: [].slice.call(el.querySelectorAll('p.stn, p.stfew')).map(tx).filter(Boolean), note: note };
      };
      var cats = [].slice.call(pg.querySelectorAll('.stcat')).map(function (sec) {
        var c = sec.getAttribute('data-cat'), items = [];
        [].slice.call(sec.querySelector('.stcatb').children).forEach(function (el) {
          if (el.matches('p.stgrp')) items.push({ kind: 'label', t: tx(el) });
          else if (el.matches('.stcard.stgraph') && !(OR && c === 'scoring' && /^st-par\d$/.test(el.id))) items.push(card(el));
        });
        if (c === 'driver') { var fwc = fwSideCard(D); if (fwc) items.push(fwc); }
        if (c === 'putting') { items.push({ kind: 'label', t: OR ? 'Putt misses (first putts) - all rounds' : 'Putt misses (first putts) - all distances and each band' }); [].slice.call(extra.querySelectorAll('#pdfpm .stcard')).forEach(function (el) { items.push(card(el)); }); }
        if (c === 'scoring' && OR) {
          items.push({ kind: 'label', t: 'Par 3 / 4 / 5 scores - all rounds vs this round' });
          items.push({ kind: 'legend', all: SG.pdfSafe('All rounds average: ' + D.all.length + ' finished round' + (D.all.length === 1 ? '' : 's') + ' (colour)'), last: 'This round (dashed)' });
          [].slice.call(extra.querySelectorAll('#pdfpar .stcard')).forEach(function (el) { items.push(card(el)); });
        }
        return { id: c, name: tx(sec.querySelector('.stcath b')), sum: tx(sec.querySelector('.stcatsum')), items: items };
      });
      var tbl = pg.querySelector('#sttable'), rows = tbl ? [].slice.call(tbl.rows).map(function (r) { return [].slice.call(r.cells).map(tx); }) : [];
      var mode = D.mode, rangeName = mode === 'sel' ? 'Selected round' : mode === '5' ? 'Last 5' : mode === 'pick' ? stPickName(D.shown) : 'All rounds';
      var bl = stBlNow() ? blLabel(stBlNow()) : 'each round’s own benchmark';
      var who = (pg.querySelector('.topbar .title span') || {}).textContent || '';
      return { D: D, cats: cats, table: rows, tableNote: tx(pg.querySelector('#sttablecard .stnote')), shown: tx(pg.querySelector('#stshown')), range: rangeName, cmp: D.cmp,
        baseline: SG.pdfSafe(bl), player: SG.pdfSafe(who.split(' · ').length > 1 ? who.split(' · ')[0] : ''),
        sel: D.sel, last: last };
    } finally { box.remove(); for (var k in keep) view[k] = keep[k]; }
  }
  // v138: Fairways hit and missed, sideways – tee on the left, left rough on top, fairway in the middle, right rough at the bottom; one dot
  // per tee shot where it finished (no tracers), the L / F / R share on each band. Rounds = the Stats rounds shown. Used in both PDFs.
  function fwSideList(ids) { var L = []; savedRounds().forEach(function (r) { if (!ids[r.id]) return; SG.summarize(r).teeMap.forEach(function (m) { if (!m.layup) L.push(m); }); }); return L; }
  function fwSideSVG(list) {
    var W = 600, H = 226, x0 = 104, x1 = 592, yT = 8, yF = 70, yR = 136, yB = 198, X = function (yd) { return x0 + 14 + (Math.max(60, Math.min(350, yd)) - 60) / 290 * (x1 - x0 - 24); };
    var N = list.length, nL = list.filter(function (m) { return !m.fairway && m.side === 'L'; }).length, nR = list.filter(function (m) { return !m.fairway && m.side === 'R'; }).length, nF = list.filter(function (m) { return m.fairway; }).length;
    var pc = function (k) { return N ? Math.round(100 * k / N) + '%' : '–'; };
    var o = '<svg id="fwside" viewBox="0 0 ' + W + ' ' + H + '">' +
      '<rect x="' + x0 + '" y="' + yT + '" width="' + (x1 - x0) + '" height="' + (yB - yT) + '" rx="8" fill="#6fae5c" stroke="#2e7d32" stroke-width="1.2"/>' +
      '<path d="M' + X(95) + ' ' + yF + ' L' + (x1 - 1) + ' ' + yF + ' L' + (x1 - 1) + ' ' + yR + ' L' + X(95) + ' ' + yR + ' Q' + (X(95) - 14) + ' ' + ((yF + yR) / 2) + ' ' + X(95) + ' ' + yF + 'Z" fill="#a9df8f"/>' +
      '<rect x="' + (x0 + 6) + '" y="' + ((yF + yR) / 2 - 9) + '" width="14" height="18" rx="3" fill="#d6f5c8" stroke="#fff" stroke-width="1.2"/>' +
      '<text x="' + (x0 + 13) + '" y="' + (yB - 6) + '" text-anchor="middle" font-size="9" fill="#fff" font-weight="600">TEE</text>';
    [100, 150, 200, 250, 300].forEach(function (yd) { var x = f1(X(yd)); o += '<line x1="' + x + '" y1="' + (yT + 2) + '" x2="' + x + '" y2="' + (yB - 2) + '" stroke="#fff" stroke-opacity=".55" stroke-dasharray="3 5"/>' +
      '<text x="' + x + '" y="' + (H - 6) + '" text-anchor="middle" font-size="11" fill="#5b6770">' + yd + ' yd</text>'; });
    [['Left', nL, yT, yF, '#c0263a'], ['Fairway', nF, yF, yR, '#2e7d32'], ['Right', nR, yR, yB, '#c0263a']].forEach(function (b) { var cy = (b[2] + b[3]) / 2;
      o += '<text x="' + (x0 - 12) + '" y="' + f1(cy - 5) + '" text-anchor="end" font-size="11" fill="#5b6770">' + b[0] + '</text><text x="' + (x0 - 12) + '" y="' + f1(cy + 15) + '" text-anchor="end" font-size="20" fill="' + b[4] + '">' + pc(b[1]) + '</text>'; });
    var dots = '';
    list.forEach(function (m, i) {
      var j = (((i * 37) % 11) - 5) / 5, sgn = m.side === 'L' ? -1 : m.side === 'R' ? 1 : 0, y, fill, stroke = '#fff', x = X(m.kind === 'ob' ? 250 : m.hit || 0);
      if (m.kind === 'ob') { y = sgn < 0 ? yT + 10 : sgn > 0 ? yB - 10 : (yF + yR) / 2; dots += '<text x="' + f1(x) + '" y="' + f1(y + 5) + '" text-anchor="middle" font-size="15" font-weight="700" fill="#c0263a" stroke="#fff" stroke-width="2" paint-order="stroke">✕</text>'; return; }
      if (m.fairway) { y = (yF + yR) / 2 + sgn * 12 + j * 18; fill = '#fff'; stroke = '#2e7d32'; }
      else if (sgn) { y = sgn < 0 ? (yT + yF) / 2 + j * 20 : (yR + yB) / 2 + j * 20; fill = '#e0313f'; }
      else { y = (i % 2 ? yF : yR) + j * 4; fill = '#9aa5ae'; } // missed, side not entered: on the fairway edge, not in it
      dots += '<circle cx="' + f1(x) + '" cy="' + f1(y) + '" r="4.4" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.4"/>';
    });
    return o + dots + '</svg>';
  }
  function fwSideCard(D) {
    var ids = {}; (D.shown || []).forEach(function (p) { ids[p.id] = 1; }); var L = fwSideList(ids); if (!L.length) return null;
    var hit = L.filter(function (m) { return m.fairway && m.hit; }).map(function (m) { return m.hit; }), nU = L.filter(function (m) { return !m.fairway && !m.side; }).length;
    return { kind: 'card', id: 'st-fwside', full: true, title: 'Fairways hit and missed', val: L.length + ' tee shots', svg: fwSideSVG(L),
      lines: [SG.pdfSafe('Par 4 and 5 tee shots, layups left out' + (nU ? ' · ' + nU + ' miss' + (nU === 1 ? '' : 'es') + ' with no side entered (grey, on the fairway edge)' : '') + (L.some(function (m) { return m.kind === 'ob'; }) ? ' · ✕ = OB' : ''))],
      note: SG.pdfSafe('One dot per tee shot where it finished: white = fairway, red = missed left (top) or right (bottom). Seen from the tee: the tee is on the left, the hole off to the right.') };
  }
  // v137 PDF covers – the Instagram story look (STORY.drawCover), Letter shaped
  var COVER_BG = 'img/home-bg.webp';
  function storyOpts(r, S, bl) { return { baselineName: SG.baseline(bl).name, player: r.player || playerName(), rating: roundRating(r), diff: roundDiff(r, S) }; } // v178 + rating, differential
  function roundCover(r) { var bl = blOf(r), S = SG.summarize(r, bl); return STORY.coverImage(STORY.data(r, S, storyOpts(r, S, bl)), COVER_BG); }
  function statsCover(R, dateTxt) {
    var ids = {}; R.D.shown.forEach(function (p) { ids[p.id] = 1; });
    var list = savedRounds().filter(function (r) { return ids[r.id]; }).map(function (r) { var bl = stBlNow() || blOf(r); return STORY.data(r, SG.summarize(r, bl), {}); });
    var f = R.D.shown[0], l = R.D.shown[R.D.shown.length - 1], span = f && l ? (f === l ? stDate(f.date) : stDate(f.date) + ' – ' + stDate(l.date)) : '';
    return STORY.coverImage(STORY.combine(list, { player: R.player, range: R.range === 'Selected round' ? '' : R.range, dateText: span, baselineName: stBlNow() ? blLabel(stBlNow()) : '', total: R.D.mode === 'pick' && list.length > 1 }), COVER_BG);
  }
  // v137: the Stats categories as PDF pages – every category starts on a new page (no category runs into the next), graphs two per row,
  // a row never split by a page end. Used by the Stats PDF and the round PDF. K = page kit; K.after(catId) adds pages after a category
  // (the round PDF's maps). Returns the promise chain.
  function pdfStatsCats(doc, cats, K) {
    var M = K.M, PW = K.PW, BOT = K.BOT, font = K.font, ink = K.ink, T = K.T, wrap = K.wrap;
    // v138: every graph full page width, one per row (Scott: big graphs, about 2 per page, no wasted space). Each page takes as many
    // graphs as fit; the pictures on a page shrink together (never below SMIN, never stretched) when that lets one more fit.
    var FW_ = PW - 2 * M, PAD = 9, CAP = 260, SMIN = 0.8, GAPC = 10, chain = Promise.resolve();
    var measure = function (c) { // c.oh = card height without the picture, c.ih0 / c.iw0 = the picture at full width (tall ones capped)
      var CW = c.cw = FW_, m = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(c.svg || ''), tw = CW - 2 * PAD, iw = tw, ih = m ? iw * (+m[2]) / (+m[1]) : 0;
      if (ih > CAP) { iw = iw * CAP / ih; ih = CAP; }
      c.fs = [11, 8.5, 7.4, 13, 10.5, 9]; // title, line, note sizes + their line heights
      c.tl = wrap(c.title, tw * 0.62, c.fs[0]); c.ll = []; c.lines.forEach(function (l) { c.ll = c.ll.concat(wrap(l, tw, c.fs[1])); }); c.nl = wrap(c.note, tw, c.fs[2]);
      c.iw0 = iw; c.ih0 = ih; c.oh = PAD + c.fs[3] * c.tl.length + 4 + (ih ? 5 : 0) + c.ll.length * c.fs[4] + 3 + c.nl.length * c.fs[5] + PAD;
    };
    var sized = function (c, sc) { c.iw = c.iw0 * sc; c.ih = c.ih0 * sc; return c.oh + c.ih; };
    // picture scale that makes these blocks fill `room` (1 = full size); null when they cannot fit at SMIN
    var fitScale = function (L, room) { var fixed = 0, img = 0; L.forEach(function (b) { if (b.kind === 'card') { fixed += b.c.oh + GAPC; img += b.c.ih0; } else fixed += b.h; });
      if (!img) return fixed <= room ? 1 : null; var sc = Math.min(1, (room - fixed) / img); return sc >= SMIN ? sc : null; };
    K.newPage = function (title) { doc.addPage(); K.y = K.header(title); };
    var drawCard = function (c, x, yy, h) {
      var CW = c.cw, F = c.fs;
      doc.setDrawColor(214, 220, 226); doc.setLineWidth(0.6); doc.roundedRect(x, yy, CW, h, 6, 6, 'S'); doc.setDrawColor(0);
      var yy2 = yy + PAD + F[0] - 1; font(F[0]); ink(25); doc.text(c.tl, x + PAD, yy2); font(F[0] - 1.5); ink(95); if (c.val) T(c.val, x + CW - PAD, yy2, { align: 'right' });
      yy2 += F[3] * (c.tl.length - 1) + 7; var pg = doc.getCurrentPageInfo().pageNumber, imgY = yy2, imgX = x + (CW - c.iw) / 2;
      if (K.CARDS) K.CARDS.push({ p: pg, id: c.id, y0: yy, y1: yy + h, x0: x, x1: x + CW });
      if (c.ih) yy2 += c.ih + 5;
      font(F[1]); ink(70); c.ll.forEach(function (l) { yy2 += F[4]; T(l, x + CW / 2, yy2 - 2, { align: 'center' }); });
      yy2 += 3; font(F[2]); ink(115); doc.text(c.nl, x + PAD, yy2 + F[2] - 0.4); ink();
      if (!c.svg) return Promise.resolve();
      return svgToPng(c.svg, K.imgScale || 3).then(function (im) { var back = doc.getCurrentPageInfo().pageNumber; doc.setPage(pg); doc.addImage(im.data, 'JPEG', imgX, imgY, c.iw, c.ih); doc.setPage(back); if (K.IMGS) K.IMGS.push({ p: pg, id: c.id, y0: imgY, y1: imgY + c.ih }); });
    };
    var LEG = function (it, yy) { // all rounds (solid, par colours) vs this round (dark dashed)
      var x = M; doc.setLineDashPattern([], 0); doc.setLineWidth(2.2); [['#1f73c9', 0], ['#2e9d4f', 8], ['#e8871e', 16]].forEach(function (q) { var v = parseInt(q[0].slice(1), 16); doc.setDrawColor((v >> 16) & 255, (v >> 8) & 255, v & 255); doc.line(x + q[1], yy - 3, x + q[1] + 7, yy - 3); });
      font(8.5); ink(40); T(it.all, x + 30, yy);
      doc.setDrawColor(31, 45, 56); doc.setLineWidth(1.6); doc.setLineDashPattern([4, 3], 0); doc.line(x, yy + 11, x + 23, yy + 11); doc.setLineDashPattern([], 0); doc.setDrawColor(0);
      T(it.last, x + 30, yy + 14); ink(); return 32;
    };
    cats.forEach(function (cat) {
      var B = cat.items.map(function (it) { if (it.kind === 'card') { measure(it); return { kind: 'card', c: it }; } return it.kind === 'label' ? { kind: 'label', t: it.t, h: 16 } : { kind: 'legend', it: it, h: 36 }; });
      chain = chain.then(function () {
        K.newPage(cat.name); var room2 = BOT - K.y; // a continued page starts at the same height
        if (cat.sum) { font(10); ink(90); T(cat.sum.replace(/ {2,}/g, ' · '), M, K.y - 2); ink(); K.y += 16; }
        // split into pages: greedy, a label / legend never ends a page
        var pages = [], cur = [], room = BOT - K.y;
        B.forEach(function (b) {
          if (!cur.length || fitScale(cur.concat([b]), room) != null) { cur.push(b); return; }
          var carry = []; while (cur.length > 1 && cur[cur.length - 1].kind !== 'card') carry.unshift(cur.pop());
          pages.push({ L: cur, room: room });
          room = room2; cur = carry.concat([b]);
        });
        if (cur.length) pages.push({ L: cur, room: room });
        // rebalance: a page left with ONE graph takes the last graph of a page before it that has three or more (Driver: drive + OTT | fairways hit + the fairway picture)
        var nC = function (L) { return L.filter(function (x) { return x.kind === 'card'; }).length; };
        for (var pi2 = pages.length - 1; pi2 > 0; pi2--) { var A = pages[pi2 - 1], Z = pages[pi2];
          if (nC(Z.L) !== 1 || nC(A.L) < 3) continue;
          var k = A.L.length - 1; while (k > 0 && A.L[k].kind !== 'card') k--; var mv = A.L.slice(k); while (k > 0 && A.L[k - 1].kind !== 'card') { k--; mv = A.L.slice(k); }
          var A2 = A.L.slice(0, k), Z2 = mv.concat(Z.L); if (fitScale(Z2, Z.room) != null && nC(A2)) { A.L = A2; Z.L = Z2; } }
        var q = Promise.resolve();
        pages.forEach(function (pg, pi) {
          q = q.then(function () {
            if (pi) K.newPage(cat.name + ' (continued)');
            var sc = fitScale(pg.L, pg.room); if (sc == null) { var fx = 0, im = 0; pg.L.forEach(function (b) { if (b.kind === 'card') { fx += b.c.oh + GAPC; im += b.c.ih0; } else fx += b.h; }); sc = Math.max(0.3, Math.min(1, (pg.room - fx) / Math.max(1, im))); }
            var r = Promise.resolve();
            pg.L.forEach(function (b) { r = r.then(function () {
              if (b.kind === 'label') { font(8.5); ink(80); T(String(b.t).toUpperCase(), M + 2, K.y + 6); ink(); K.y += 16; return; }
              if (b.kind === 'legend') { K.y += LEG(b.it, K.y + 6) + 4; return; }
              var h = sized(b.c, sc), yy = K.y; K.y += h + GAPC; return drawCard(b.c, M, yy, h);
            }); });
            return r;
          });
        });
        return q.then(function () { K.y += 6; return K.after ? K.after(cat.id) : null; });
      });
    });
    return chain;
  }
  function makeStatsReport() {
    var R;
    try { R = statsPdfData(); } catch (e) { return Promise.reject(e); }
    if (!R.D.all.length) return Promise.reject(new Error('No finished rounds yet'));
    var P = SG.pdfSafe, now = new Date(), dateTxt = now.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    var rangeWord = R.range === 'Selected round' && R.sel ? 'Round-' + R.sel.course : R.range;
    return Promise.all([loadJsPDF(), statsCover(R, dateTxt)]).then(function (pre) {
      var doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'letter', orientation: 'portrait' }), M = 36, PW = 612, PH = 792, BOT = PH - M - 14, y;
      doc.setProperties({ title: 'Strokewise stats – ' + (R.player || '') + ' ' + R.range, author: R.player, creator: 'Strokewise' });
      doc.addImage(pre[1].data, 'JPEG', 0, 0, PW, PH); doc.addPage(); // v137 cover, the Instagram-picture look
      var LAY = [], IMGS = [], CARDS = [], txt0 = doc.text.bind(doc);
      doc.text = function (t, x, yy, o) {
        var L = Array.isArray(t) ? t : [t], al = (o && o.align) || 'left', lh = doc.getFontSize() * doc.getLineHeightFactor(), pg = doc.getCurrentPageInfo().pageNumber;
        L.forEach(function (s, k) { var w = doc.getTextWidth(String(s)), x0 = al === 'right' ? x - w : al === 'center' ? x - w / 2 : x; if (String(s).trim()) LAY.push({ p: pg, t: String(s), x0: x0, x1: x0 + w, y: yy + k * lh }); });
        return txt0(t, x, yy, o);
      };
      var font = function (sz) { doc.setFont('helvetica', 'normal'); doc.setFontSize(sz); }, ink = function (g) { doc.setTextColor(g == null ? 30 : g); };
      var T = function (t, x, yy, o) { doc.text(P(t), x, yy, o); };
      var header = function (title) {
        font(9); ink(110); T((R.player ? R.player + ' · ' : '') + 'Stats · ' + R.range + ' · ' + dateTxt, M, 26); T('Strokewise', PW - M, 26, { align: 'right' });
        font(16); ink(25); T(title, M, 54); doc.setDrawColor(190); doc.setLineWidth(0.6); doc.line(M, 63, PW - M, 63); doc.setDrawColor(0); ink(); return 82;
      };
      var wrap = function (t, w, sz) { font(sz); return doc.splitTextToSize(P(t), w); };
      // ---- page 1: who / what / baseline, then the averages table ----
      y = header('Summary');
      font(12); ink(30); T((R.player || 'Player') + ' – ' + R.range, M, y); y += 16;
      font(9.5); ink(90);
      [R.shown, 'Strokes gained compared with ' + R.baseline + '.', 'Compare to all rounds: ' + (R.cmp ? 'on (grey = all rounds)' : 'off') + ' · made ' + dateTxt + '.'].forEach(function (l) { wrap(l, PW - 2 * M, 9.5).forEach(function (s) { T(s, M, y); y += 12; }); });
      y += 8; font(11.5); ink(40); T('Averages per round', M, y); y += 22;
      // averages table: label + 1 or 2 number columns, right-aligned numbers
      var nc = R.table[0] ? R.table[0].length : 2, tw = nc > 2 ? [300, 120, 120] : [380, 160], tx0 = M, rh = 22; // v138: full width, roomier rows
      R.table.forEach(function (row, i) {
        if (i === 0) { doc.setFillColor(238, 241, 238); doc.roundedRect(tx0, y - 15, tw.reduce(function (a, b) { return a + b; }, 0), rh, 3, 3, 'F'); }
        font(i === 0 ? 10 : 12); ink(i === 0 ? 85 : 30); var x = tx0;
        row.forEach(function (c, j) { if (j === 0) T(c, x + 5, y); else T(c, x + tw[j] - 5, y, { align: 'right' }); x += tw[j]; });
        if (i) { doc.setDrawColor(228); doc.setLineWidth(0.4); doc.line(tx0, y + 7, x, y + 7); doc.setDrawColor(0); }
        y += rh;
      });
      ink(); y = (function () { var L = wrap(R.tableNote, PW - 2 * M, 8.5); ink(110); doc.text(L, M, y + 4); ink(); return y + 4 + L.length * 10.6 + 10; })();
      // ---- v137: the five categories, each starting on its own page (shared with the round PDF) ----
      var K = { M: M, PW: PW, BOT: BOT, font: font, ink: ink, T: T, wrap: wrap, header: header, IMGS: IMGS, CARDS: CARDS };
      var SPI = statsPlayerInfo(), mgWhoPdf = view.stPlayer && view.stPlayer !== '~none' ? view.stPlayer : SPI.multi ? '' : playerName(); // v144 My Game + My Practice pages (one player only)
      var chain = pdfMyGamePages(doc, { M: M, PW: PW, PH: PH, font: font, ink: ink, T: T, header: header }, mgWhoPdf).then(function () { return pdfStatsCats(doc, R.cats, K); });
      return chain.then(function () {
        var n = doc.getNumberOfPages();
        for (var i = 2; i <= n; i++) { doc.setPage(i); font(8); doc.setTextColor(130); T('Page ' + i + ' of ' + n, PW - M, PH - 18, { align: 'right' }); doc.setTextColor(0); }
        return { kind: 'stats', blob: new Blob([doc.output('arraybuffer')], { type: 'application/pdf' }), pages: n, name: SG.statsFileName(R.player, rangeWord, now.toISOString()),
          layout: { PW: PW, PH: PH, M: M, BOT: BOT, text: LAY, images: IMGS, cards: CARDS }, cats: R.cats.map(function (c) { return { id: c.id, items: c.items.map(function (i) { return i.kind === 'card' ? i.id : i.kind; }) }; }), last: R.last && R.last.id };
      });
    });
  }
  // ---------- v175 (Scott): My Game report – one PDF for a coach or a college coach: game, practice, the short game test, the plan ----------
  var GR_PARTS = [{ k: 'game', name: 'My Game & stats' }, { k: 'practice', name: 'Practice' }, { k: 'test', name: 'Short game test' }, { k: 'plan', name: 'Practice plan' }];
  var GR_PRESET = { coach: { game: true, practice: true, test: true, plan: true }, recruit: { game: true, practice: false, test: true, plan: false } };
  function grFileName(who, iso) { var d = new Date(iso), p = function (n) { return (n < 10 ? '0' : '') + n; }, w = function (x) { return String(x || '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, ''); };
    return ['Strokewise-Game-Report', w(who), d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())].filter(Boolean).join('-') + '.pdf'; }
  function svgAspect(svg) { var m = /viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"/.exec(svg); return m ? +m[2] / +m[1] : 1; }
  var TIER_TXT = { g: [31, 107, 58], a: [160, 110, 10], r: [176, 71, 63] };
  var TIER_RGB = { g: [31, 157, 85], a: [224, 168, 46], r: [208, 96, 79] }; // v177 bar colours: near the benchmark / behind / well behind
  function makeGameReport(who, parts) {
    if (!who) return Promise.reject(new Error('Pick a player first'));
    parts = parts || GR_PRESET.coach;
    var D = mgData(who), PER = D.period, logs = practiceOf(who), LT = MYGAME.practiceLevelText(logs, { period: PER, bl: D.baseline, typical: typicalOf(who) }), PB = MYGAME.practiceBuild(logs, { period: PER });
    var TR = SGTUI.reportData(who, parts.testId), V = MYGAME.practiceVsGame(D.cur, PB.cur), now = new Date(), P = SG.pdfSafe;
    var dateTxt = now.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }), dLong = function (iso) { return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }); };
    if (parts.test && !TR) parts = Object.assign({}, parts, { test: false });
    if (!D.cur.rounds && !PB.cur.total && !TR) return Promise.reject(new Error('Nothing to report yet – play a round, log practice or take the short game test'));
    return loadJsPDF().then(function () {
      var doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'letter', orientation: 'portrait' }), M = 36, PW = 612, PH = 792, BOT = PH - M - 20, W = PW - 2 * M, y;
      doc.setProperties({ title: 'Strokewise game report – ' + who + ' ' + dateTxt, author: who, creator: 'Strokewise' });
      var LAY = [], txt0 = doc.text.bind(doc);
      doc.text = function (t, x, yy, o) { var L = Array.isArray(t) ? t : [t], al = (o && o.align) || 'left', lh = doc.getFontSize() * doc.getLineHeightFactor(), pg = doc.getCurrentPageInfo().pageNumber;
        L.forEach(function (s0, k) { var w = doc.getTextWidth(String(s0)), x0 = al === 'right' ? x - w : al === 'center' ? x - w / 2 : x; if (String(s0).trim()) LAY.push({ p: pg, t: String(s0), x0: x0, x1: x0 + w, y: yy + k * lh }); });
        return txt0(t, x, yy, o); };
      var font = function (sz) { doc.setFont('helvetica', 'normal'); doc.setFontSize(sz); }, ink = function (g) { doc.setTextColor(g == null ? 30 : g); }, red = function () { doc.setTextColor(176, 71, 63); }, green = function () { doc.setTextColor(31, 122, 68); };
      var T = function (t, x, yy, o) { doc.text(P(t), x, yy, o); };
      var header = function (title) { font(9); ink(110); T(who + ' · Game report · ' + PER.name + ' · ' + dateTxt, M, 26); T('Strokewise', PW - M, 26, { align: 'right' });
        font(16); ink(25); T(title, M, 54); doc.setDrawColor(190); doc.setLineWidth(0.6); doc.line(M, 63, PW - M, 63); doc.setDrawColor(0); ink(); return 82; };
      var H = { M: M, PW: PW, PH: PH, font: font, ink: ink, T: T, header: header }, jobs = [], pageTitle = '';
      var lines = function (t, x, yy, w, sz, g, lh) { return pdfLines(doc, H, t, x, yy, w, sz, g, lh); };
      var need = function (h) { if (y + h > BOT) { doc.addPage(); y = header(pageTitle + ' (continued)'); } };
      var pic = function (svg, x, yy, w) { var h = w * svgAspect(svg), pg = doc.getCurrentPageInfo().pageNumber;
        jobs.push(radarPng(svg).then(function (im) { var b = doc.getCurrentPageInfo().pageNumber; doc.setPage(pg); doc.addImage(im.data, 'JPEG', x, yy, w, h); doc.setPage(b); })); return h; };
      // v176 (Scott): pictures over words – the bars that sit under each spider: grey = your average, green / red = this test, a mark = the benchmark
      var bx = function (ix) { return Math.max(0.02, Math.min(1, (ix - 10) / 120)); }, tone = function (t) { if (t === 'bad') red(); else if (t === 'good') green(); else doc.setTextColor(31, 107, 58); };
      var barRows = function (L, x, yy, w) { var lw = Math.min(150, w * 0.42), tx = x + lw + 6, tw = w - lw - 6;
        L.forEach(function (r) { font(9.5); ink(30); var nm = P(r.name); T(nm, x, yy + 9);
          if (r.tag) { var nw = doc.getTextWidth(nm); font(7.5); tone(r.tone); T(r.tag.toUpperCase(), x + nw + 5, yy + 9); }
          font(8.5); if (r.index == null) ink(130); else { var tc = TIER_TXT[r.tier] || [31, 107, 58]; doc.setTextColor(tc[0], tc[1], tc[2]); } var vv = P(r.val || ''); T(vv, x, yy + 20); var vw = doc.getTextWidth(vv);
          if (r.usual) { font(7.5); ink(125); var us = P(r.usual); if (vw + 6 + doc.getTextWidth(us) <= lw) T(us, x + vw + 6, yy + 20); }
          ink(); if (r.avg != null) { doc.setFillColor(74, 127, 208); doc.roundedRect(tx, yy + 5, tw * bx(r.avg), 4, 2, 2, 'F'); }
          if (r.index != null) { var c = TIER_RGB[r.tier] || [31, 157, 85]; doc.setFillColor(c[0], c[1], c[2]); doc.roundedRect(tx, yy + 11, tw * bx(r.index), 6, 3, 3, 'F'); }
          doc.setDrawColor(29, 42, 36); doc.setLineWidth(1.4); doc.line(tx + tw * bx(100), yy + 2, tx + tw * bx(100), yy + 20); doc.setDrawColor(0);
          doc.setDrawColor(232); doc.setLineWidth(0.4); doc.line(x, yy + 25, x + w, yy + 25); doc.setDrawColor(0); yy += 28; });
        return yy; };
      var barKey = function (x, yy, w, hasAvg, bench, word) { font(7.5); var cx = x;
        [TIER_RGB.g, TIER_RGB.a, TIER_RGB.r].forEach(function (c, k) { doc.setFillColor(c[0], c[1], c[2]); doc.roundedRect(cx + k * 6, yy - 5, 5, 5, 1, 1, 'F'); }); ink(100); T('This test', cx + 21, yy); cx += 66;
        if (hasAvg) { doc.setFillColor(74, 127, 208); doc.roundedRect(cx, yy - 5, 12, 5, 2, 2, 'F'); T('Your average', cx + 15, yy); cx += 72; }
        doc.setDrawColor(29, 42, 36); doc.setLineWidth(1.4); doc.line(cx + 2, yy - 7, cx + 2, yy + 1); doc.setDrawColor(0); T(bench, cx + 7, yy); cx += 12 + doc.getTextWidth(P(bench)) + 10;
        if (cx + doc.getTextWidth(word) <= x + w) T(word, cx, yy); ink(); return yy + 12; };
      // ---- page 1: the summary ----
      y = header('Game report');
      font(22); ink(25); T(who, M, y + 6); y += 26;
      font(10.5); ink(90); T(PER.name + ' · compared with ' + D.baselineName + ' · made ' + dateTxt, M, y); y += 26;
      var box = function (label, head, body) { var hl = pdfWrap(doc, H, head, W - 28, 13), bl = body ? pdfWrap(doc, H, body, W - 28, 10) : [], h = 30 + hl.length * 16 + bl.length * 13;
        need(h + 10); doc.setDrawColor(214, 220, 226); doc.setLineWidth(0.6); doc.roundedRect(M, y, W, h, 8, 8, 'S'); doc.setDrawColor(0);
        font(8.5); ink(120); T(label.toUpperCase(), M + 14, y + 17); var yy = lines(head, M + 14, y + 34, W - 28, 13, 25, 16); if (body) lines(body, M + 14, yy + 1, W - 28, 10, 85, 13); y += h + 10; };
      var n1 = function (v) { return (Math.round(v * 10) / 10).toFixed(1); }, Tn = D.cur.tiles;
      if (parts.game && D.cur.rounds) box('My Game', D.headline, D.cur.rounds + ' round' + (D.cur.rounds === 1 ? '' : 's') + ' · avg score ' + (Tn.score == null ? '–' : n1(Tn.score)) + ' · strokes gained ' + (Tn.sg == null ? '–' : MYGAME.fmt(Tn.sg)) + ' a round · putts ' + (Tn.putts == null ? '–' : n1(Tn.putts)) + ' · greens ' + (Tn.gir == null ? '–' : Math.round(Tn.gir) + '%') + '.');
      if (parts.test && TR) box('Short game test · ' + dLong(TR.date), TR.headline, TR.sub);
      var CV = parts.game && parts.test && TR ? courseVsTest(who, D) : null;
      if (CV) { var ch = 52 + pdfWrap(doc, H, CV.head + ' ' + CV.tail, W - 28, 12.5).length * 15 + CV.rows.length * 30; need(ch + 10);
        doc.setDrawColor(214, 220, 226); doc.setLineWidth(0.6); doc.roundedRect(M, y, W, ch, 8, 8, 'S'); doc.setDrawColor(0);
        font(8.5); ink(120); T(('The course vs the test · ' + PER.name).toUpperCase(), M + 14, y + 17);
        var cy = lines(CV.head + ' ' + CV.tail, M + 14, y + 34, W - 28, 12.5, 25, 15) + 4, mx = Math.max(2.5, Math.max.apply(null, CV.rows.map(function (r) { return Math.abs(r.perRound || 0); }))), dx = M + 100, dw = W - 100 - 60, mid = dx + dw / 2;
        CV.rows.forEach(function (r) { var v = r.perRound; font(10); ink(30); T(r.name, M + 14, cy + 9);
          doc.setFillColor(236, 240, 237); doc.roundedRect(dx, cy + 2, dw, 9, 4, 4, 'F');
          if (v != null) { var bw = Math.min(dw / 2, Math.abs(v) / mx * dw / 2); if (v < 0) { doc.setFillColor(208, 96, 79); doc.roundedRect(mid - bw, cy + 3.5, bw, 6, 3, 3, 'F'); } else { doc.setFillColor(31, 157, 85); doc.roundedRect(mid, cy + 3.5, bw, 6, 3, 3, 'F'); } }
          doc.setDrawColor(29, 42, 36); doc.setLineWidth(1.4); doc.line(mid, cy, mid, cy + 13); doc.setDrawColor(0);
          font(10); if (v != null && v <= CVT_LOSS) red(); else ink(40); T(v == null ? '–' : MYGAME.fmt(v), M + W - 14, cy + 10, { align: 'right' });
          var f = r.flag; font(8.5);
          if (r.state === 'agree') { red(); T('Test agrees' + (f ? ': ' + f.name + (f.val ? ' ' + f.val : '') + (f.usual ? ' (' + f.usual + ')' : '') : ''), dx, cy + 23); }
          else { ink(120); T(r.state === 'course' ? 'Test at the benchmark – a course problem: lies, choices, nerves' : r.state === 'test' ? 'Test below the benchmark' + (f ? ' (' + f.name.toLowerCase() + ')' : '') + ' – not costing you on the course yet' : r.state === 'none' ? 'No shots in these rounds' : r.state === 'slip' ? 'Fine in both · test: ' + r.down.name.toLowerCase() + ' down on your usual' : 'Fine in both', dx, cy + 23); }
          ink(); cy += 30; });
        y += ch + 10; }
      if (parts.practice) box('Practice', LT.headline, LT.lede + (V ? ' ' + V.headline + '.' : ''));
      if (parts.plan && TR && TR.plan.length) box('Practice plan', TR.plan.map(function (p0, k) { return (k + 1) + '. ' + p0.title; }).join('   '), 'From the short game test of ' + dLong(TR.date) + '. Drills on the plan page.');
      font(8.5); ink(120); y = lines('Strokes gained compares every shot with what a ' + D.baselineName + ' player averages from the same spot: 0 is level, negative is strokes lost. It is a high bar – the goal, not a pass mark.', M, y + 6, W, 8.5, 120, 11);
      // ---- My Game / My Practice (the pages the Stats PDF uses) ----
      return pdfMyGamePages(doc, H, (parts.game || parts.practice) ? who : '', { game: parts.game, practice: parts.practice }).then(function () {
        // ---- short game test ----
        if (parts.test && TR) {
          doc.addPage(); pageTitle = 'Short game test – ' + dLong(TR.date); y = header(pageTitle);
          font(10); ink(90); T(['Test ' + TR.tests + (TR.tests === 1 ? ' (the starting point)' : ''), 'compared with ' + TR.blName, TR.cond, TR.entered < TR.total ? TR.entered + ' of ' + TR.total + ' shots' : ''].filter(Boolean).join(' · '), M, y); y += 22;
          y = lines(TR.headline, M, y, W, 16, 25, 20) + 2; y = lines(TR.sub, M, y, W, 10.5, 80, 14) + 6;
          var ow = 250; y += pic(TR.overall, M + (W - ow) / 2, y, ow) + 12; // (the pictures go on last, over the page: leave clear space under them)
          y = barRows(TR.overallBars, M + 60, y, W - 120); y = barKey(M + 60, y + 6, W - 120, TR.hasAvg, TR.blShort + ' level', 'strokes gained a shot') + 10;
          TR.cats.forEach(function (c) { if (!c.any) return;
            var bph = c.pics.length ? Math.max.apply(null, c.pics.map(function (q) { return (c.pics.length === 2 ? (W - 16) / 2 : 250) * svgAspect(q.svg) + (q.bars || []).length * 28; })) + 76 : c.wbars ? c.wbars.length * 20 + 50 : 50;
            need(Math.min(bph + 24, BOT - 90)); font(13); ink(25); T(c.name, M, y); // the heading moves with its pictures if (c.sg != null) { font(10); if (c.sg < -0.004) red(); else if (c.sg > 0.004) green(); else ink(60); T((c.sg >= 0 ? '+' : '') + c.sg.toFixed(2) + ' strokes a shot', M + W, y, { align: 'right' }); ink(); }
            doc.setDrawColor(225); doc.setLineWidth(0.5); doc.line(M, y + 6, M + W, y + 6); doc.setDrawColor(0); y += 16;
            if (c.pics.length) { var pw = c.pics.length === 2 ? (W - 16) / 2 : 250, ph = Math.max.apply(null, c.pics.map(function (q) { return pw * svgAspect(q.svg); })); need(ph + 18);
              var bh = Math.max.apply(null, c.pics.map(function (q) { return (q.bars || []).length * 28; })); need(ph + bh + 60);
              var y0 = y, two = c.pics.length === 2, ends = [];
              c.pics.forEach(function (q, k) { var x = two ? M + k * (pw + 16) : M + (W - pw) / 2; if (q.title) { font(8.5); ink(110); T(q.title.toUpperCase(), x + pw / 2, y0 + 8, { align: 'center' }); ink(); } pic(q.svg, x, y0 + (q.title ? 12 : 0), pw);
                var bxL = two ? x : M + 60, bw = two ? pw : W - 120; ends.push(barRows(q.bars || [], bxL, y0 + ph + (q.title ? 26 : 14), bw)); });
              y = Math.max.apply(null, ends); var hasAvg = c.pics.some(function (q) { return (q.bars || []).some(function (b) { return b.avg != null; }); });
              y = barKey(two ? M : M + 60, y + 6, two ? W : W - 120, hasAvg, TR.blShort + (c.k === 'putting' ? ' level · ladder goal' : ' level'), 'further right is better') + 6; }
            if (c.wbars) { var wm = 1.1 * Math.max.apply(null, c.wbars.map(function (d) { return Math.max(d.ft || 0, d.bench, d.usual || 0); }).concat([10])), wx = M + 50, ww = W - 50 - 56; need(c.wbars.length * 20 + 30);
              c.wbars.forEach(function (d) { font(10); ink(30); T(d.d + ' yd', M + 4, y + 11);
                if (d.usual != null) { doc.setFillColor(74, 127, 208); doc.roundedRect(wx, y + 2, ww * d.usual / wm, 4, 2, 2, 'F'); }
                if (d.ft != null) { var c2 = TIER_RGB[d.tier] || [31, 157, 85]; doc.setFillColor(c2[0], c2[1], c2[2]); doc.roundedRect(wx, y + 8, ww * d.ft / wm, 6, 3, 3, 'F'); }
                doc.setDrawColor(29, 42, 36); doc.setLineWidth(1.4); doc.line(wx + ww * d.bench / wm, y, wx + ww * d.bench / wm, y + 16); doc.setDrawColor(0);
                font(10); var tw2 = TIER_TXT[d.tier] || [31, 107, 58]; doc.setTextColor(tw2[0], tw2[1], tw2[2]); T(d.ft == null ? '–' : (d.ft < 10 ? d.ft.toFixed(1) : String(Math.round(d.ft))) + ' ft', M + W - 4, y + 12, { align: 'right' }); ink(); y += 20; });
              y = barKey(M + 4, y + 8, W, c.wbars.some(function (d) { return d.usual != null; }), TR.blShort + ' level', 'feet away – shorter is better') + 4; }
            c.notes.forEach(function (t) { need(28); y = lines(t, M + 4, y + 6, W - 8, 9.5, 70, 12.5) + 2; });
            c.warn.forEach(function (w) { var L = pdfWrap(doc, H, w.why, W - 28, 9.5), h = 34 + (w.sub ? 0 : -12) + L.length * 12.5; need(h + 8); y += 4;
              doc.setFillColor(255, 233, 228); doc.setDrawColor(192, 68, 47); doc.setLineWidth(0.8); doc.roundedRect(M, y, W, h, 6, 6, 'FD'); doc.setDrawColor(0);
              font(10.5); red(); T(w.title, M + 12, y + 16); ink(); var yy = y + 16; if (w.sub) { font(9); ink(100); T(w.sub, M + 12, yy + 13); yy += 13; } if (L.length) lines(w.why, M + 12, yy + 13, W - 24, 9.5, 50, 12.5); y += h + 4; });
            y += 14; });
        }
        // ---- the plan ----
        if (parts.plan && ((TR && (TR.plan.length || TR.coach.length)) || V)) {
          doc.addPage(); pageTitle = 'Practice plan'; y = header(pageTitle);
          if (TR && TR.plan.length) { font(12.5); ink(30); T('Practice this month', M, y); font(9); ink(110); T('from the short game test of ' + dLong(TR.date), M + W, y, { align: 'right' }); ink(); y += 18;
            TR.plan.forEach(function (p0, k) { need(60); font(12); ink(25); T((k + 1) + '. ' + p0.title, M, y); if (p0.why) { font(9.5); red(); T(p0.why, M + W, y, { align: 'right' }); ink(); } y = lines(p0.drill, M + 16, y + 15, W - 16, 10, 60, 13.5) + 10; }); y += 6; }
          if (V) { need(60); font(12.5); ink(30); T('Practice time vs strokes lost', M, y); y += 16; y = lines(V.headline + ' – ' + V.lede, M, y, W, 10, 70, 13.5) + 12; }
          if (TR && TR.coach.length) { need(50); font(12.5); ink(30); T('Ask your coach', M, y); y += 18;
            TR.coach.forEach(function (c0) { need(44); y = lines(c0.text, M, y, W, 10.5, 30, 14); y = lines(c0.ask, M + 12, y + 1, W - 12, 9.5, 100, 12.5) + 10; }); }
        }
        return Promise.all(jobs);
      }).then(function () {
        var n = doc.getNumberOfPages();
        for (var i = 1; i <= n; i++) { doc.setPage(i); font(8); doc.setTextColor(130); T('Page ' + i + ' of ' + n, PW - M, PH - 18, { align: 'right' }); doc.setTextColor(0); }
        return { kind: 'game', blob: new Blob([doc.output('arraybuffer')], { type: 'application/pdf' }), pages: n, name: grFileName(who, now.toISOString()), parts: parts, layout: { PW: PW, PH: PH, M: M, text: LAY } };
      });
    });
  }
  function grSheetHTML() {
    var g = view.grep; if (!g) return '';
    var who = mgWho(), TR = SGTUI.reportData(who);
    return '<div class="pdfsheet grsheet" id="grsheet"><b>📄 Game report</b><p class="help">One PDF for your coach or a college coach. Pick what goes in:</p>' +
      '<div class="grpre" role="group" aria-label="Presets"><button class="frostchip' + (g.preset === 'coach' ? ' sel' : '') + '" data-act="grpreset" data-v="coach" id="grpcoach">For my coach – everything</button><button class="frostchip' + (g.preset === 'recruit' ? ' sel' : '') + '" data-act="grpreset" data-v="recruit" id="grprecruit">For recruiting – results only</button></div>' +
      '<div class="grparts" id="grparts">' + GR_PARTS.map(function (x) { var on = !!g.parts[x.k], off = x.k === 'test' && !TR;
        return '<button class="grpart' + (on && !off ? ' on' : '') + '" data-act="grpart" data-v="' + x.k + '" aria-pressed="' + (on && !off) + '"' + (off ? ' disabled' : '') + '><i aria-hidden="true">' + (on && !off ? '✓' : '') + '</i>' + esc(x.name) + (off ? '<small>no test yet</small>' : '') + '</button>'; }).join('') + '</div>' +
      '<button class="primary big" data-act="grgo" id="grgo">Make the PDF</button><button class="txt" data-act="grclose">Cancel</button></div>';
  }
  function pinDataRound() { var keep = view.mapScope; view.mapScope = 'round'; var D = pinData(); view.mapScope = keep; return D.holes; }
  function pdfHTML() {
    var p = view.pdf; if (!p) return '';
    if (p.busy) return '<div class="pdfsheet" id="pdfsheet" role="status"><b>Making your PDF report…</b><p class="help muted">Drawing the ' + (p.kind === 'stats' || p.kind === 'game' ? 'graphs' : 'maps') + ' – this takes a few seconds.</p></div>';
    if (p.error) return '<div class="pdfsheet" id="pdfsheet"><p class="notice bad">' + esc(p.error) + '</p><button class="big" data-act="pdfclose">Close</button></div>';
    return '<div class="pdfsheet" id="pdfsheet"><b>📄 PDF report ready</b><p class="help" id="pdfname">' + esc(p.name) + ' · ' + p.pages + ' pages</p>' +
      '<button class="primary big" data-act="pdfshare">Share / Save to Files</button>' +
      '<button class="txt" data-act="pdfclose">Close</button></div>';
  }
  function pdfAct(act) {
    if (act === 'stpdf') { view.pdf = { busy: true, kind: 'stats' }; render(); window.scrollTo(0, 0); // v126 Stats PDF
      makeStatsReport().then(function (o) { view.pdf = o; window.__golf.lastPdf = o; render(); }, function (e) { view.pdf = { error: 'Could not make the PDF: ' + (e && e.message) }; render(); }); return; }
    if (act === 'pdf') { view.pdf = { busy: true }; render();
      makeReport().then(function (o) { view.pdf = o; window.__golf.lastPdf = o; render(); }, function (e) { view.pdf = { error: 'Could not make the PDF: ' + (e && e.message) }; render(); }); return; }
    var p = view.pdf; if (!p || !p.blob) return;
    if (act === 'pdfshare') {
      var f = null; try { f = new File([p.blob], p.name, { type: 'application/pdf', lastModified: Date.now() }); } catch (e) {}
      if (f && navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f] }).catch(function (e) { if (!e || e.name !== 'AbortError') pdfDownload(p); }); return; }
      pdfDownload(p); return;
    }
  }
  // ---------- v131 Round story picture (story.js) ----------
  function storyHTML() {
    var p = view.story; if (!p || p.id !== view.roundId) return '';
    if (p.busy) return '<div class="pdfsheet storysheet" id="storysheet" role="status"><b>Making your story picture…</b></div>';
    if (p.error) return '<div class="pdfsheet storysheet" id="storysheet"><p class="notice bad">' + esc(p.error) + '</p><button class="big" data-act="storyclose">Close</button></div>';
    return '<div class="pdfsheet storysheet" id="storysheet"><b>📸 Story picture ready</b>' +
      '<div class="storywrap"><img class="storyprev" id="storyprev" src="' + p.url + '" alt="Round story picture" data-act="storyfull">' +
      '<button class="storyexp" id="storyexp" data-act="storyfull" aria-label="View full screen">⤢</button></div>' +
      '<p class="help muted">Share it, then pick Instagram or TikTok – or Save Image to post it from Photos.</p>' +
      '<button class="primary big" data-act="storyshare" id="storyshare">Share picture</button>' +
      '<button class="txt" data-act="storyclose">Close</button></div>' + (p.full ? storyFullHTML(p) : '');
  }
  // v132 full-screen look at the picture: fits the screen; a tap zooms to 2x to read the numbers, another tap fits again
  function storyFullHTML(p) {
    return '<div class="storyfull" id="storyfull" role="dialog" aria-label="Story picture full screen"><div class="sfscroll" id="sfscroll">' +
      '<img class="sfimg" id="sfimg" src="' + p.url + '" alt="Round story picture" data-act="storyzoom"></div>' +
      '<button class="sfclose" id="sfclose" data-act="storyfullclose" aria-label="Close full screen">✕</button>' +
      '<p class="sfhint" id="sfhint">Tap to zoom</p></div>';
  }
  function storyClose() { if (view.story && view.story.url) URL.revokeObjectURL(view.story.url); view.story = null; }
  function storyAct(act) {
    if (act === 'storyclose') { storyClose(); render(); return; }
    if (act === 'storyfull' || act === 'storyfullclose') { if (view.story && view.story.url) { view.story.full = act === 'storyfull'; render(); } return; }
    if (act === 'storyzoom') { // no re-render, so the zoomed spot stays where it was tapped
      var im = document.getElementById('sfimg'), box = document.getElementById('sfscroll'), hint = document.getElementById('sfhint'); if (!im || !box) return;
      var ev = window.event, rect = im.getBoundingClientRect(), fx = ev && rect.width ? (ev.clientX - rect.left) / rect.width : 0.5, fy = ev && rect.height ? (ev.clientY - rect.top) / rect.height : 0.5;
      var zoom = !im.classList.contains('zoomed'); im.classList.toggle('zoomed', zoom); box.classList.toggle('zoomed', zoom);
      if (hint) hint.textContent = zoom ? 'Tap to fit' : 'Tap to zoom';
      if (zoom) { box.scrollLeft = Math.max(0, fx * im.offsetWidth - box.clientWidth / 2); box.scrollTop = Math.max(0, fy * im.offsetHeight - box.clientHeight / 2); }
      return;
    }
    var r = round(); if (!r) return;
    if (act === 'story') {
      storyClose(); view.story = { busy: true, id: r.id }; render();
      var bl = blOf(r), S = SG.summarize(r, bl), d = STORY.data(r, S, storyOpts(r, S, bl));
      STORY.makeImage(d, 'img/home-bg.webp').then(function (blob) {
        if (!view.story || view.story.id !== r.id) return;
        view.story = { id: r.id, blob: blob, url: URL.createObjectURL(blob), name: STORY.fileName(r) }; window.__golf.lastStory = view.story; render();
        var el = document.getElementById('storysheet'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center' });
      }, function (e) { view.story = { id: r.id, error: 'Could not make the picture: ' + (e && e.message) }; render(); });
      return;
    }
    var p = view.story; if (act !== 'storyshare' || !p || !p.blob) return;
    var f = null; try { f = new File([p.blob], p.name, { type: 'image/png', lastModified: Date.now() }); } catch (e) {}
    if (f && navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f] }).catch(function (e) { if (!e || e.name !== 'AbortError') storyDownload(p); }); return; }
    storyDownload(p);
  }
  function storyDownload(p) { var a = document.createElement('a'); a.href = p.url; a.download = p.name; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 4000); toast('Picture downloaded'); }
  function pdfDownload(p) { var u = URL.createObjectURL(p.blob), a = document.createElement('a'); a.href = u; a.download = p.name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 4000); toast('PDF downloaded'); }
  // ---------- History ----------
  function savedRounds() { return rounds.filter(function (r) { return !SG.roundEmpty(r); }); }
  function playersIn() { var o = {}; savedRounds().forEach(function (r) { if (r.player) o[r.player] = (o[r.player] || 0) + 1; }); return o; }
  // v168 (Scott): one look for picking the benchmark – Stats, Rounds and a round all show "Strokes gained [vs benchmark ▾]"
  // v177: Stats and Rounds start on the player's benchmark (they used to start on "each round's own"); a pick here lasts for the visit
  function stWho() { return view.stPlayer && view.stPlayer !== '~none' ? view.stPlayer : playerName(); }
  function stBlNow() { return view.stBl == null ? myBench(stWho()) : view.stBl; }
  function histBlNow() { return view.histBl == null ? myBench(view.histPlayer && view.histPlayer !== '~none' ? view.histPlayer : playerName()) : view.histBl; }
  // v179: line icons for the round's two share buttons (document, and a portrait story frame)
  // v191 (Scott): ☰ opens a menu; + only starts or adds something
  var ICON_MENU = '<svg class="menuic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
  var ICON_DOC = '<svg class="rsic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h6"/></svg>';
  var ICON_STORY = '<svg class="rsic" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="3"/><circle cx="12" cy="10" r="2.6"/><path d="M9 16h6"/></svg>';
  function bmRowHTML(id, cur, allLabel, note) {
    return '<div class="bmwrap"><div class="stsec stsecsg bmrow" id="' + id + 'row"><span class="stsect">Strokes gained</span><select id="' + id + '" class="stbl" data-f="baseline" aria-label="Benchmark – compare against">' +
      (allLabel ? '<option value="">' + esc(allLabel) + '</option>' : '') + SG.BASELINES.map(function (b) { return '<option value="' + b.id + '"' + (cur === b.id ? ' selected' : '') + '>' + esc(blLabel(b.id)) + '</option>'; }).join('') + '</select>' +
      (note ? tipBtn(id + 'note', 'i', 'About the benchmark') : '') + '</div>' + // v179 (Scott): the note sits behind the ⓘ
      (note ? '<div class="infotext tippop bmnote" id="tip-' + id + 'note"' + (infoOpen[id + 'note'] ? '' : ' hidden') + '>' + note + '</div>' : '') + '</div>';
  }
  function historyHTML() {
    var P = playersIn(), names = Object.keys(P).sort(), multi = names.length + (savedRounds().some(function (r) { return !r.player; }) && names.length ? 1 : 0) > 1;
    if (!multi || (view.histPlayer && view.histPlayer !== '~none' && !P[view.histPlayer])) view.histPlayer = null;
    var curId = localStorage.getItem(CUR); // v199 (Scott): the round in progress is always listed, even before a shot is entered
    var list = rounds.filter(function (r) { return !SG.roundEmpty(r) || r.id === curId; }).filter(function (r) { return !view.histPlayer || (view.histPlayer === '~none' ? !r.player : r.player === view.histPlayer); }).sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
    var h = '<div class="frostpage theme-sky histpage"><div class="topbar frost"><button class="txt frostbtn" data-act="home">‹ Home</button><div class="title"><b>Rounds</b><span>' + list.length + ' round' + (list.length === 1 ? '' : 's') + ', newest first</span></div><span class="tbspace"></span></div>';
    // v102: compact player filter + one slim row of small tools, then a tight table-like list (score circle, holes, date, to par/SG, course)
    if (multi) h += '<div class="hchips" id="playerchips" role="group" aria-label="Filter by player">' + [''].concat(names).map(function (n) {
        var sel = (view.histPlayer || '') === n; return '<button class="frostchip' + (sel ? ' sel' : '') + '" data-act="histplayer" data-v="' + esc(n) + '" aria-pressed="' + sel + '">' + (n ? esc(n) + ' (' + P[n] + ')' : 'All players') + '</button>'; }).join('') +
      (savedRounds().some(function (r) { return !r.player; }) ? '<button class="frostchip' + (view.histPlayer === '~none' ? ' sel' : '') + '" data-act="histplayer" data-v="~none">No name</button>' : '') + '</div>';
    var M = view.mv && view.mv.sel ? view.mv : null;
    if (M) { var allOn = list.length && list.every(function (r) { return M.ids[r.id]; }); h += '<p class="mvhelp" id="mvhelp">Tap the rounds to move to another player.</p><button class="txt mvall" data-act="mvall" id="mvall">' + (allOn ? 'Clear all' : 'Select all ' + list.length + ' shown') + '</button>'; }
    else {
      var tool = function (id, act, ic, lbl, extra) { return '<button class="htool" id="' + id + '" data-act="' + act + '"' + (extra || '') + '><span aria-hidden="true">' + ic + '</span>' + lbl + '</button>'; };
      h += '<div class="histtools htools" id="histtools">' + tool('addround', 'addopen', '📥', 'Add a round') +
        (list.length ? tool('chgplayer', 'mvstart', '👤', 'Change player') : '') +
        (list.length >= 2 ? tool('cmpopen', 'compare', '⚖', 'Best vs worst') : '') + '</div>';
      if (list.length) h += bmRowHTML('histbl', histBlNow(), 'Each round’s benchmark') + notMineHTML(histBlNow(), view.histPlayer && view.histPlayer !== '~none' ? view.histPlayer : playerName(), 'blminehist');
    }
    if (!list.length) h += '<p class="muted frostnote">No rounds yet. Start one from Home.</p>';
    else h += '<div class="hhead" id="hhead" aria-hidden="true">' + (M ? '<span class="hcchk"></span>' : '') + '<span class="hc1">Score</span><span class="hc2">Holes</span><span class="hc3">Date</span><span class="hc4">To par<br>SG</span><span class="hc5">Course</span>' + (M ? '' : '<span class="hc6' + (linkOn() ? ' hc6w' : '') + '"></span>') + '</div>';
    var curId = localStorage.getItem(CUR);
    h += '<div id="histlist" class="hlist">';
    list.forEach(function (r) {
      var S = SG.summarize(r, histBlNow() || undefined), on = M && M.ids[r.id], d = new Date(r.date), nH = r.holes.length, unf = S.holesDone < nH || r.id === curId;
      var pp = S.holesDone ? S.toPar * 18 / S.holesDone : null, tint = pp == null ? 'none' : pp < -0.5 ? 'under' : pp <= 18.5 ? 'even' : 'over';
      var sub = [r.tee, r.player].filter(Boolean).map(esc).join(' · ');
      var lbl = d.toLocaleDateString() + (r.course ? ' ' + r.course : '');
      h += '<div class="hrow' + (M ? ' mvon' + (on ? ' mvsel' : '') : '') + '" data-id="' + r.id + '"><button class="hist" data-act="' + (M ? 'mvtoggle' : 'open') + '" data-id="' + r.id + '"' + (M ? ' role="checkbox" aria-checked="' + !!on + '"' : '') + ' aria-label="' + esc(lbl + (S.holesDone ? ', ' + S.strokes + ' (' + toPar(S.toPar) + ')' : '') + (unf ? ', unfinished' : '')) + '">' +
        (M ? '<span class="mvchk" aria-hidden="true">' + (on ? '✓' : '') + '</span>' : '') +
        '<span class="hcirc tp-' + tint + '">' + (S.holesDone ? S.strokes : '–') + '</span>' +
        '<span class="hholes' + (unf ? ' unf' : '') + '" title="' + (unf ? S.holesDone + ' of ' + nH + ' holes – unfinished' : nH + ' holes') + '">' + (unf ? S.holesDone : nH) + '</span>' +
        '<span class="hdate"><b>' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + ('0' + d.getDate()).slice(-2) + '</b><small>' + d.getFullYear() + '</small></span>' +
        '<span class="hpar"><b>' + (S.holesDone ? toPar(S.toPar) : '–') + '</b><small class="' + sgCls(S.sgTotal) + '">' + (S.holesDone ? fmtSG(S.sgTotal) : '') + '</small></span>' +
        '<span class="hmain"><b>' + esc(r.course || 'Round') + '</b><small>' + (MYGAME.playOf(r) === 'tournament' ? '<i class="htour" title="Tournament round">🏆 Tournament</i>' + (unf || sub ? ' · ' : '') : '') + (unf ? '<i class="hunf">Unfinished</i>' + (sub ? ' · ' : '') : '') + (sub || (unf ? '' : '&nbsp;')) + '</small></span></button>' +
        (M || !linkOn() ? '' : '<button class="hshare" data-act="shareHist" data-id="' + r.id + '" aria-label="Send round ' + esc(lbl) + ' by text or email"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4M6 11H5v10h14V11h-1"/></svg></button>') +
        (M ? '' : '<button class="hdel" data-act="delHist" data-id="' + r.id + '" aria-label="Delete round ' + esc(lbl) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg></button>') + '</div>';
    });
    return h + '</div>' + (view.addr ? addSheetHTML() : '') + (M ? mvBarHTML() : '') + (view.mv && view.mv.from === 'history' && view.mv.sheet ? mvSheetHTML() : '') + '</div>';
  }
  // ---------- v116 Stats: one small graph per number + scoring curves for par 3 / 4 / 5 ----------
  // Numbers per round come from the same code as the round screens: strokes gained = the scorecard TOT column (scorecardData),
  // fairways / GIR = SG.summarize like the Quick view, putts = summarize().puttList (2-putts / 3-putts per hole by its putt count).
  // Rounds shown: All rounds | Last 5 | Selected round (picked from a scrolling list). "Compare to all rounds" overlays all rounds (grey, dashed).
  var ST_SG = [ // id, title, colour, help
    ['tot', 'Total (TOT)', '#34495e', 'Every shot on the round’s finished holes.'],
    ['ott', 'Off the tee (OTT)', '#1f73c9', 'Tee shots on par 4s and 5s.'],
    ['app', 'Approach (APP)', '#2e9d4f', 'Shots from more than 30 yd that are not tee shots on par 4s and 5s (par-3 tee shots count here).'],
    ['arg', 'Around the green (ARG)', '#e8871e', 'Shots from 30 yd and in that are not on the green (bunker shots have their own line).'],
    ['bnk', 'Bunker (BNK)', '#c9a227', 'Shots from a greenside bunker, 50 yd and in. Fairway bunker shots count as approach.'],
    ['putt', 'Putting (PUTT)', '#7c4dcc', 'Every stroke from the green.']];
  var ST_PCT = [ // id, title, colour, help
    ['fir', 'Fairways hit', '#1f73c9', 'Tee shots on par 4s and 5s that finished in the fairway (layups left out). A round with no par 4s or 5s has no point.'],
    ['gir', 'Greens in regulation (GIR)', '#2e9d4f', 'On the green in par minus 2 strokes or fewer.']];
  var ST_PAR = { 3: '#1f73c9', 4: '#2e9d4f', 5: '#e8871e' };
  var ST_NAMES = ['Eagle', 'Birdie', 'Par', 'Bogey', 'Double', 'Triple'];
  var ST_ROWS = [ // label, value of one round, decimals, kind
    ['Strokes gained – TOT', function (p) { return p.sg.tot; }, 2, 'sg'], ['Off the tee (OTT)', function (p) { return p.sg.ott; }, 2, 'sg'],
    ['Approach (APP)', function (p) { return p.sg.app; }, 2, 'sg'], ['Around the green (ARG)', function (p) { return p.sg.arg; }, 2, 'sg'], ['Bunker (BNK)', function (p) { return p.sg.bnk; }, 2, 'sg'],
    ['Putting (PUTT)', function (p) { return p.sg.putt; }, 2, 'sg'], ['Score', function (p) { return p.score; }, 1], ['To par', function (p) { return p.toPar; }, 1, 'par'],
    ['Putts per round', function (p) { return p.putts; }, 1], ['Putts per GIR hole', function (p) { return p.ppg; }, 2], ['Fairways hit', function (p) { return p.fir; }, 0, 'pct'],
    ['GIR', function (p) { return p.gir; }, 0, 'pct'], ['Putts made inside 10 ft', function (p) { return p.p10; }, 0, 'pct'],
    ['2-putts per round', function (p) { return p.two; }, 1], ['3-putts per round', function (p) { return p.three; }, 1], ['Tiger 5 per round', function (p) { return p.t5; }, 1]];
  // one round's numbers (blSel = '' -> the round's own baseline, as on its Round stats page)
  function statsRound(r, blSel) {
    var bl = blSel || blOf(r), S = SG.summarize(r, bl), D = scorecardData(r, S), tot = D.groups.length - 1;
    var t5r = SG.tiger5(r, S), t5k = t5r.holes ? 18 / t5r.holes : 0, t5p = { n: t5r.holes ? t5r.n * t5k : null, by: {} }; SG.T5_RULES.forEach(function (x) { t5p.by[x.id] = t5r.holes ? t5r.by[x.id].length * t5k : null; });
    var sgOf = function (lbl) { var c = D.rows.filter(function (x) { return x.lbl === lbl; })[0].sums[tot]; return c.k === 'sg' ? c.v : 0; };
    var first = S.puttList.filter(SG.firstPutt), p10 = SG.puttsInside10(S.puttList), girH = S.holes.filter(function (a) { return a && a.done && !a.off && a.gir; });
    // v116: scores on finished par 3 / 4 / 5 holes, bucketed Eagle-or-better … Triple-or-worse
    var dist = { 3: [0, 0, 0, 0, 0, 0], 4: [0, 0, 0, 0, 0, 0], 5: [0, 0, 0, 0, 0, 0] }, parN = { 3: { n: 0, s: 0 }, 4: { n: 0, s: 0 }, 5: { n: 0, s: 0 } };
    S.holes.forEach(function (a, i) { var par = Number((r.holes[i] || {}).par); if (!a || !a.done || !dist[par]) return;
      dist[par][Math.max(0, Math.min(5, a.strokes - par + 2))]++; parN[par].n++; parN[par].s += a.strokes; });
    return { id: r.id, date: r.date, course: r.course || 'Round', bl: bl, holes: S.holesDone, score: S.strokes, toPar: S.toPar, putts: S.putts,
      sg: { tot: sgOf('Tot'), ott: parN[4].n + parN[5].n ? sgOf('OTT') : null, arg: sgOf('ARG'), bnk: sgOf('BNK'), app: sgOf('APP'), putt: sgOf('Putt') },
      fir: S.fwTotal ? 100 * S.fwHit / S.fwTotal : null, gir: S.girHoles ? 100 * S.gir / S.girHoles : null, p10: p10.pct, p10n: p10.attempts, p10m: p10.made,
      two: first.filter(function (p) { return p.holePutts === 2; }).length, three: SG.threePutts(S.puttList).three,
      ppg: girH.length ? girH.reduce(function (t, a) { return t + a.putts; }, 0) / girH.length : null, dist: dist, parN: parN,
      // v125: SG by first-putt distance / short-game lie and distance (SG.statBuckets), drives for the box chart, approach proximity
      b: stBuckets(S), drv: S.teeMap.filter(function (m) { return !m.layup && m.kind !== 'ob' && !m.pen && m.hit != null && isFinite(m.hit) && m.hit > 0; }).map(function (m) { return { hit: Number(m.hit), club: m.club || '' }; }),
      fp: S.puttList.filter(SG.firstPutt).map(function (p) { return { n: 1, ft: p.ft, made: p.made, endDir: p.endDir || '', endFt: p.endFt, endLie: p.endLie }; }), // v126 putt misses; v127 + 2nd putt length
      prox: stProx(S.proxList), proxN: S.proxList.filter(function (m) { return m.proxFt != null && SG.inBucket('all', m.from); }).length,
      t5: t5p.n, t5by: t5p.by, // v287: Tiger 5 per 18 holes (a 9-hole round counts double)
      unf: S.holesDone < r.holes.length };
  }
  // v125: average feet from the hole after the regulation approach from 40–200 yd (the Proximity page's "All 40–200 yd", every shot)
  function stProx(L) { var a = L.filter(function (m) { return m.proxFt != null && SG.inBucket('all', m.from); }); return a.length ? a.reduce(function (t, m) { return t + m.proxFt; }, 0) / a.length : null; }
  // v275 (Scott: "see wedges separately"): Approach split by where the shot started – 30–60 yd (over 30, under 60), 60–100, 100+.
  // sg / n = every approach shot from there (par-3 tee shots in, layups out), so the three add up to APP;
  // gn / gh = finished holes whose regulation shot started there / greens hit; pn / pt = proximity after that shot (ft; OB left out).
  var ST_AB = [{ id: 'w30', name: '30–60 yd', rng: 'over 30 and under 60 yd', color: '#5cb96c' }, { id: 'w60', name: '60–100 yd', rng: '60 yd up to under 100 yd', color: '#2e9d4f' },
    { id: 'o100', name: '100+ yd', rng: '100 yd or more', color: '#1d6b38' }];
  function stAbOf(yd) { yd = Number(yd); return !(yd > SG.SHORT_MAX_YD) ? null : yd < 60 ? 'w30' : yd < 100 ? 'w60' : 'o100'; }
  function stApprBands(S) {
    var o = {}; ST_AB.forEach(function (b) { o[b.id] = { n: 0, sg: 0, gn: 0, gh: 0, pn: 0, pt: 0 }; });
    (S.holes || []).forEach(function (a) { if (!a || !a.done || a.off || a.scoreOnly || !a.shots) return;
      a.shots.forEach(function (r) { if (r.layup || r.cat !== 'approach') return; var B = o[stAbOf(r.start.dist)]; if (B) { B.n++; B.sg += r.sg; } }); });
    (S.proxList || []).forEach(function (m) { if (m.fromLie === 'green') return; var B = o[stAbOf(m.from)]; if (!B) return;
      B.gn++; if (m.gir) B.gh++; if (m.proxFt != null) { B.pn++; B.pt += m.proxFt; } });
    return o;
  }
  function stBuckets(S) { var b = SG.statBuckets(S); b.ab = stApprBands(S); return b; }
  function statsPlayerInfo() {
    var P = playersIn(), names = Object.keys(P).sort(), noName = savedRounds().some(function (r) { return !r.player; }), multi = names.length + (noName && names.length ? 1 : 0) > 1;
    if (view.stPlayer === undefined) view.stPlayer = view.histPlayer || (multi && P[playerName()] ? playerName() : null); // default: the Rounds filter, else this phone's player
    if (!multi || (view.stPlayer && view.stPlayer !== '~none' && !P[view.stPlayer])) view.stPlayer = null;
    return { P: P, names: names, noName: noName, multi: multi };
  }
  // finished rounds only – the same test the Rounds list uses for "Unfinished" (all holes done and not the round in progress)
  function statsData() {
    statsPlayerInfo(); var cur = localStorage.getItem(CUR), who = view.stPlayer, unf = 0;
    var list = savedRounds().filter(function (r) { return !who || (who === '~none' ? !r.player : r.player === who); }).filter(function (r) {
      var S = SG.summarize(r), ok = S.holesDone === r.holes.length && r.holes.length > 0 && r.id !== cur; if (!ok) unf++; return ok && !r.scoreOnly; }) // v242: score-only rounds have no shots for these stats
      .sort(function (a, b) { return String(a.date || '').localeCompare(String(b.date || '')); });
    var all = list.map(function (r) { return statsRound(r, stBlNow()); }), mode = view.stMode || 'all', selIdx = -1;
    var openOK = function (id) { return id && id === (view.roundId || cur) && savedRounds().some(function (r) { return r.id === id && SG.summarize(r).holesDone; }); };
    if (mode === 'sel') { all.forEach(function (p, i) { if (p.id === view.stRid) selIdx = i; }); if (selIdx < 0 && all.length && !openOK(view.stRid)) { selIdx = all.length - 1; view.stRid = all[selIdx].id; } } // default: newest round
    var avg = function (L) { var o = { n: L.length }; ST_ROWS.forEach(function (d) { o[d[0]] = SG.trendAvg(L.map(d[1])); }); return o; };
    // v125: the round open now (the one last opened, else the round in progress) – pickable even while unfinished (its finished holes count)
    var openId = view.roundId || cur, openR = openId ? list.filter(function (r) { return r.id === openId; })[0] : null, openP = null;
    if (openR) openP = all.filter(function (p) { return p.id === openId; })[0];
    else if (openId) { var oR = savedRounds().filter(function (r) { return r.id === openId && (!who || (who === '~none' ? !r.player : r.player === who)); })[0];
      if (oR && SG.summarize(oR).holesDone) { openP = statsRound(oR, stBlNow()); openP.open = true; } }
    var selX = mode === 'sel' && openP && openP.open && view.stRid === openId ? openP : null;
    if (selX) selIdx = -1; else if (mode === 'sel' && selIdx < 0 && all.length) { selIdx = all.length - 1; view.stRid = all[selIdx].id; }
    // v165 (Scott): 'pick' = any rounds you tick – e.g. the three rounds of a 54-hole tournament – reviewed and PDF'd together
    var pk = view.stPick || {};
    var shown = mode === '5' ? SG.lastN(all, 5) : mode === 'pick' ? all.filter(function (p) { return pk[p.id]; }) : mode === 'sel' ? (selX ? [selX] : selIdx >= 0 ? [all[selIdx]] : []) : all.slice();
    return { all: all, shown: shown, mode: mode, selIdx: selIdx, sel: selX || (selIdx >= 0 ? all[selIdx] : null), selExtra: !!selX, openP: openP || null, cmp: !!view.stCmp && mode !== 'all', unfinished: unf, avgShown: avg(shown), avgAll: avg(all) };
  }
  // v165: rounds of one event = same course on back-to-back days (a 36- / 54- / 72-hole tournament), newest first
  function stEvents(all) {
    var out = [], cur = null, day = function (d) { var x = new Date(d); return Math.floor(new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime() / 864e5); };
    all.forEach(function (p) { var c = String(p.course || '').trim().toLowerCase(), d = day(p.date);
      if (cur && c && cur.c === c && d - cur.last <= 1 && d >= cur.last) { cur.list.push(p); cur.last = d; } else { cur = { c: c, last: d, list: [p] }; out.push(cur); } });
    return out.filter(function (g) { return g.list.length >= 2; }).reverse().slice(0, 4).map(function (g) { var a = g.list[0], z = g.list[g.list.length - 1];
      return { ids: g.list.map(function (p) { return p.id; }), course: a.course, holes: g.list.reduce(function (t, p) { return t + p.holes; }, 0), when: stDate(a.date, true) + '–' + stDate(z.date, true) }; });
  }
  function stPickTot(L) { return L.reduce(function (t, p) { t.score += p.score; t.toPar += p.toPar; t.holes += p.holes; return t; }, { score: 0, toPar: 0, holes: 0 }); }
  function stPickLine(L) { var T = stPickTot(L), cs = L.map(function (p) { return p.course; }).filter(function (c, i, a) { return a.indexOf(c) === i; });
    return L.length + ' round' + (L.length === 1 ? '' : 's') + ' · ' + T.holes + ' holes · total ' + T.score + ' (' + toPar(T.toPar) + ')' + (L.length > 1 ? ' · ' + L.map(function (p) { return p.score; }).join('-') : '') +
      ' · ' + (cs.length === 1 ? cs[0] + ' · ' : '') + stDate(L[0].date) + (L.length > 1 ? ' – ' + stDate(L[L.length - 1].date) : ''); }
  function stPickName(L) { var cs = L.map(function (p) { return p.course; }).filter(function (c, i, a) { return a.indexOf(c) === i; }), T = stPickTot(L);
    return (cs.length === 1 ? cs[0] + ' · ' : 'Selected rounds · ') + T.holes + ' holes'; }
  function stDate(d, short) { d = new Date(d); return short ? (d.getMonth() + 1) + '/' + d.getDate() : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); }
  function stNum(v, dec, kind) {
    if (v == null) return '–';
    if (kind === 'sg') return fmtSG(v); if (kind === 'pct') return Math.round(v) + '%';
    var s = (Math.round(v * Math.pow(10, dec)) / Math.pow(10, dec)).toFixed(dec); if (kind === 'par') return v > 0.04 ? '+' + s : Math.abs(v) < 0.05 ? 'E' : s; return s;
  }
  function stF(v) { return Math.round(v * 10) / 10; }
  // smooth curve through the points that never overshoots (monotone cubic), so it never dips below 0%
  function stSmooth(P) {
    var n = P.length, d = [], m = [], i; if (n < 2) return '';
    for (i = 0; i < n - 1; i++) d.push((P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]));
    m[0] = d[0]; m[n - 1] = d[n - 2]; for (i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    for (i = 0; i < n - 1; i++) { if (!d[i]) { m[i] = 0; m[i + 1] = 0; continue; } var a = m[i] / d[i], b = m[i + 1] / d[i], s2 = a * a + b * b; if (s2 > 9) { var t = 3 / Math.sqrt(s2); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; } }
    var s = 'M' + stF(P[0][0]) + ' ' + stF(P[0][1]);
    for (i = 0; i < n - 1; i++) { var h = (P[i + 1][0] - P[i][0]) / 3; s += 'C' + stF(P[i][0] + h) + ' ' + stF(P[i][1] + m[i] * h) + ' ' + stF(P[i + 1][0] - h) + ' ' + stF(P[i + 1][1] - m[i + 1] * h) + ' ' + stF(P[i + 1][0]) + ' ' + stF(P[i + 1][1]); }
    return s;
  }
  // one number per round over time. All / Last 5: that line (solid) + its average (dashed). Selected round: every round in light grey,
  // the chosen round as a big dot. Compare: all rounds' average as a grey dashed line (Last 5 also shows the older rounds in grey).
  function stTrend(id, D, val, o) {
    var W = 358, H = 150, L = 34, R = 10, T = 14, B = 22, pw = W - L - R, ph = H - T - B, mode = D.mode, cmp = D.cmp;
    // v125: o.avg(list) = a weighted average (per shot / per putt) instead of the mean of the rounds; o.nOf(p) = shots behind a point;
    // o.ft = a distance in feet (no plus / minus, no zero line); D.selExtra = the picked round is the open, unfinished round (drawn after the others)
    var pts = (mode === '5' && !cmp) || mode === 'pick' ? D.shown : D.selExtra ? D.all.concat([D.sel]) : D.all, n = pts.length, solid0 = mode === 'sel' ? n : mode === '5' && cmp ? n - D.shown.length : 0, hl = mode === 'sel' ? (D.selExtra ? n - 1 : D.selIdx) : -1;
    var avgOf = function (L) { return o.avg ? o.avg(L) : SG.trendAvg(L.map(val)); };
    var avgSel = avgOf(D.shown), avgAll = avgOf(D.all), fmt = function (v) { return v == null ? '–' : o.pct ? Math.round(v) + '%' : o.ft ? Math.round(v) + ' ft' : o.num ? v.toFixed(1) : fmtSG(v); }; // v287: o.num = a plain count (Tiger 5), no plus sign
    var lo = 0, hi = 100, step = 25;
    if (!o.pct) { var vals = [0]; pts.forEach(function (p) { var v = val(p); if (v != null) vals.push(v); }); if (avgAll != null) vals.push(avgAll);
      var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals), span = Math.max(mx - mn, o.minSpan || 1);
      step = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50].filter(function (s) { return span / s <= 4; })[0] || 50; lo = Math.floor(mn / step) * step; hi = Math.ceil(mx / step) * step; if (hi === lo) hi = lo + step; }
    var X = function (i) { return L + (n === 1 ? pw / 2 : i * pw / (n - 1)); }, Y = function (v) { return T + ph - (v - lo) / (hi - lo) * ph; };
    var s = '<svg class="stchart sttrend" id="' + id + 'chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.title + ' per round') + '">';
    for (var v = lo; v <= hi + 1e-9; v += step) { var yy = stF(Y(v)); s += '<line class="stgrid" x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '"/><text class="sty" x="' + (L - 6) + '" y="' + stF(yy + 3.5) + '" text-anchor="end">' + (o.pct ? Math.round(v) + '%' : o.ft || o.num ? (step < 1 ? v.toFixed(1) : Math.round(v)) : (v > 0 ? '+' : '') + (step < 1 ? v.toFixed(1) : Math.round(v))) + '</text>'; }
    if (!o.pct && !o.ft && !o.num) s += '<line class="stzero" id="' + id + 'zero" x1="' + L + '" x2="' + (W - R) + '" y1="' + stF(Y(0)) + '" y2="' + stF(Y(0)) + '"/>';
    var every = Math.max(1, Math.ceil(n / 6));
    pts.forEach(function (p, i) { if (i !== n - 1 && (i % every || (i && n - 1 - i < every * 0.6))) return;
      s += '<text class="stx" x="' + stF(X(i)) + '" y="' + (H - 6) + '" text-anchor="middle">' + stDate(p.date, true) + '</text>'; });
    var path = function (a, b) { var d = '', pen = false; for (var i = a; i <= b; i++) { var vv = val(pts[i]); if (vv == null) { pen = false; continue; } d += (pen ? 'L' : 'M') + stF(X(i)) + ' ' + stF(Y(vv)); pen = true; } return d; };
    if (solid0 > 0) s += '<path class="stline stlight" id="' + id + 'light" d="' + path(0, Math.min(solid0, n - 1)) + '"/>';
    if (solid0 < n) s += '<path class="stline" id="' + id + 'line" d="' + path(solid0, n - 1) + '" stroke="' + o.color + '"/>';
    if (cmp && avgAll != null) s += '<line class="stavgall" id="' + id + 'allavg" x1="' + L + '" x2="' + (W - R) + '" y1="' + stF(Y(avgAll)) + '" y2="' + stF(Y(avgAll)) + '"/>';
    if (mode !== 'sel' && avgSel != null) s += '<line class="stavg" id="' + id + 'avg" x1="' + stF(n > 1 && solid0 < n - 1 ? X(solid0) : L) + '" x2="' + (W - R) + '" y1="' + stF(Y(avgSel)) + '" y2="' + stF(Y(avgSel)) + '" stroke="' + o.color + '"/>';
    pts.forEach(function (p, i) { var vv = val(p); if (vv == null || i === hl) return; var on = i >= solid0;
      s += '<circle class="stdot' + (on ? '' : ' stlight') + '" cx="' + stF(X(i)) + '" cy="' + stF(Y(vv)) + '" r="' + (on ? 3 : 2.4) + '"' + (on ? ' fill="' + o.color + '"' : '') + '/>'; });
    if (hl >= 0) { var hv = val(pts[hl]); if (hv != null) s += '<circle class="stdot sthl" id="' + id + 'hl" cx="' + stF(X(hl)) + '" cy="' + stF(Y(hv)) + '" r="5.2" fill="' + o.color + '"/><text class="stval" x="' + stF(Math.min(W - R - 14, Math.max(L + 14, X(hl)))) + '" y="' + stF(Math.max(10, Y(hv) - 9)) + '" text-anchor="middle">' + fmt(hv) + '</text>'; }
    pts.forEach(function (p, i) { var half = n === 1 ? pw / 2 : pw / (n - 1) / 2, x0 = Math.max(L, X(i) - half), x1 = Math.min(W - R, X(i) + half);
      s += '<rect class="sthit" ' + (mode === 'sel' ? 'data-act="stround" data-id="' + esc(p.id) + '"' : 'data-act="stpt" data-c="' + id + '" data-i="' + i + '"') + ' x="' + stF(x0) + '" y="' + T + '" width="' + stF(x1 - x0) + '" height="' + ph + '"><title>' + esc(stDate(p.date) + ' · ' + p.course + ' · ' + fmt(val(p))) + '</title></rect>'; });
    s += '</svg>';
    var head = mode === 'sel' ? 'This round <em>' + fmt(D.sel ? val(D.sel) : null) + '</em>' + (cmp ? ' · all avg <em>' + fmt(avgAll) + '</em>' : '')
      : (mode === '5' ? 'Last 5 avg ' : mode === 'pick' ? 'Selected avg ' : 'Avg ') + '<em>' + fmt(avgSel) + '</em>' + (cmp ? ' · all <em>' + fmt(avgAll) + '</em>' : '');
    var few = mode !== 'sel' && D.shown.filter(function (p) { return val(p) != null; }).length < 2 ? '<p class="stfew">Not enough rounds yet for a trend – it starts with 2 rounds.</p>' : '';
    var nSum = function (L) { return L.reduce(function (t, p) { return t + (o.nOf(p) || 0); }, 0); }, nLine = o.nOf ? '<p class="stn" id="' + id + 'n">n = ' + nSum(D.shown) + ' ' + o.unit + (mode === 'sel' ? ' this round' : mode === '5' ? ' in the last 5' : mode === 'pick' ? ' in the ' + D.shown.length + ' selected' : '') +
      (cmp ? ' · all rounds: ' + nSum(D.all) : '') + (nSum(D.shown) ? '' : ' – nothing to show yet') + (o.nExtra ? o.nExtra : '') + '</p>' : '';
    var tip = '', sel = view.stSel && view.stSel.c === id ? view.stSel.i : null;
    if (sel != null && pts[sel]) { var p = pts[sel];
      tip = '<div class="sttip" id="' + id + 'tip"><div class="sttiph">' + esc(stDate(p.date)) + ' · ' + esc(p.course) + '<button class="sttipx" data-act="stpt" data-c="' + id + '" data-i="' + sel + '" aria-label="Close">×</button></div>' +
        '<div class="sttipm">' + esc(o.short) + ' ' + fmt(val(p)) + (o.nOf ? ' (n = ' + (o.nOf(p) || 0) + ')' : '') + ' · Score ' + p.score + ' (' + toPar(p.toPar) + ') · ' + p.putts + ' putts</div></div>'; }
    // v275 (Scott: "hard to tell the grey dashed line from the regular dashed line"): the 0 line is solid now, the all-rounds average is a
    // black dotted line, and with Compare a small legend under the chart names each line
    var key = mode === 'sel' ? 'Big dot = this round; tap a grey dot to pick another.' + (cmp ? ' Black dotted = all-rounds average.' : '')
      : 'Coloured dashed = average' + (mode === '5' ? ' of the last 5' : mode === 'pick' ? ' of the selected rounds' : '') + '.' + (cmp ? (mode === 'pick' ? ' Black dotted = all-rounds average.' : ' Grey = older rounds; black dotted = all-rounds average.') : '');
    var sw = function (cls, col, txt) { return '<span><svg viewBox="0 0 24 8" aria-hidden="true"><line class="' + cls + '" x1="1" x2="23" y1="4" y2="4"' + (col ? ' stroke="' + col + '"' : '') + '/></svg>' + txt + '</span>'; };
    var leg = cmp ? '<p class="stleg" id="' + id + 'leg">' + (mode !== 'sel' && avgSel != null ? sw('stavg', o.color, mode === '5' ? 'Last 5 avg' : mode === 'pick' ? 'Selected avg' : 'Avg') : '') +
      (mode === '5' && solid0 > 0 ? sw('stline stlight', '', 'Older rounds') : '') + (avgAll != null ? sw('stavgall', '', 'All-rounds avg') : '') + '</p>' : '';
    return '<div class="stcard stgraph" id="st-' + id + '"><div class="sth"><span>' + esc(o.title) + '</span><span class="stv" id="' + id + 'val">' + head + '</span></div>' + s + leg + nLine + few + tip +
      (o.helpIn && nLine ? '<p class="help stnote" id="' + id + 'help" data-infoin="' + id + 'n">' : '<p class="stnote">') + esc(o.help) + ' ' + key + '</p></div>';
  }
  // scoring curve for one par: % of finished holes at each score, Eagle (or better) … Triple (or worse)
  function stDist(par, D) {
    var sum = function (L) { var c = [0, 0, 0, 0, 0, 0], n = 0, st = 0; L.forEach(function (p) { p.dist[par].forEach(function (x, i) { c[i] += x; }); n += p.parN[par].n; st += p.parN[par].s; }); return { c: c, n: n, avg: n ? st / n : null }; };
    var fl = !!D.flip, A = fl ? sum(D.all) : sum(D.shown), Z = fl ? sum(D.shown) : sum(D.all), cmp = fl || D.cmp, col = ST_PAR[par], id = 'par' + par;
    var who = fl ? 'these rounds' : D.mode === 'sel' ? 'this round' : D.mode === '5' ? 'the last 5 rounds' : D.mode === 'pick' ? 'the selected rounds' : 'these rounds';
    var h = '<div class="stcard stgraph stdistcard" id="st-' + id + '"><div class="sth"><span>Par ' + par + ' scores</span><span class="stv" id="' + id + 'val">' +
      (fl ? (A.n ? (D.allTag || 'all') + ' <em>' + A.avg.toFixed(2) + '</em>' : '') + (Z.n ? ' · this round <em>' + Z.avg.toFixed(2) + '</em>' : '') :
      (A.n ? 'avg <em>' + A.avg.toFixed(2) + '</em>' + (cmp && Z.n ? ' · all <em>' + Z.avg.toFixed(2) + '</em>' : '') : '')) + '</span></div>';
    if (!A.n) return h + '<p class="stfew" id="' + id + 'none">No par ' + par + ' holes in ' + who + ' yet.</p></div>';
    var pc = function (S) { return S.c.map(function (x) { return S.n ? 100 * x / S.n : 0; }); }, pa = pc(A), pz = cmp && Z.n ? pc(Z) : null;
    var mx = Math.max.apply(null, pa.concat(pz || [])), top = Math.min(100, Math.max(20, Math.ceil(mx / 10) * 10)); if (top % 20) top += 10;
    var W = 358, H = 176, L = 34, R = 10, T = 16, B = 36, pw = W - L - R, ph = H - T - B;
    var X = function (i) { return L + pw * (i + 0.5) / 6; }, Y = function (v) { return T + ph - v / top * ph; };
    var s = '<svg class="stchart stdist" id="' + id + 'chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc('Par ' + par + ' scores: ' + ST_NAMES.map(function (nm, i) { return nm + ' ' + Math.round(pa[i]) + '%'; }).join(', ')) + '">';
    [0, top / 2, top].forEach(function (v) { var yy = stF(Y(v)); s += '<line class="stgrid" x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '"/><text class="sty" x="' + (L - 6) + '" y="' + stF(yy + 3.5) + '" text-anchor="end">' + v + '%</text>'; });
    ST_NAMES.forEach(function (nm, i) { s += '<text class="stx stxn" x="' + stF(X(i)) + '" y="' + (H - 19) + '" text-anchor="middle">' + nm + '</text><text class="stx stxs" x="' + stF(X(i)) + '" y="' + (H - 6) + '" text-anchor="middle">' + (par - 2 + i) + '</text>'; });
    var P = pa.map(function (v, i) { return [X(i), Y(v)]; }), curve = stSmooth(P);
    var zDraw = '';
    if (pz) { var Pz = pz.map(function (v, i) { return [X(i), Y(v)]; }), DK = fl ? ' style="stroke:#1f2d38;stroke-dasharray:5 4;stroke-width:1.8"' : '', DD = fl ? ' style="fill:#fff;stroke:#1f2d38;stroke-width:1.4"' : '';
      zDraw = '<path class="stline stcmpline" id="' + id + (fl ? 'this' : 'all') + '"' + DK + ' d="' + stSmooth(Pz) + '"/>' + Pz.map(function (q) { return '<circle class="stdot stcmpdot"' + DD + ' cx="' + stF(q[0]) + '" cy="' + stF(q[1]) + '" r="2.4"/>'; }).join(''); }
    if (pz && !fl) s += zDraw;
    s += '<path class="starea" d="' + curve + 'L' + stF(X(5)) + ' ' + stF(Y(0)) + 'L' + stF(X(0)) + ' ' + stF(Y(0)) + 'Z" fill="' + col + '"/>';
    s += '<path class="stline" id="' + id + 'line" d="' + curve + '" stroke="' + col + '"/>';
    P.forEach(function (q, i) { s += '<circle class="stdot" data-b="' + i + '" cx="' + stF(q[0]) + '" cy="' + stF(q[1]) + '" r="3" fill="' + col + '"/><text class="stval" data-b="' + i + '" x="' + stF(q[0]) + '" y="' + stF(Math.max(9, q[1] - 9)) + '" text-anchor="middle">' + Math.round(pa[i]) + '%</text>'; });
    if (pz && fl) s += zDraw; // round PDF: this round's dashed line on top of the all-rounds colour
    s += '</svg>';
    return h + s + '<p class="stn" id="' + id + 'n">' + (fl ? (D.allName || 'all rounds') + ': ' + A.n + ' hole' + (A.n === 1 ? '' : 's') + ' (colour) · this round: ' + Z.n + ' (dashed)' : 'n = ' + A.n + ' hole' + (A.n === 1 ? '' : 's') + (cmp ? ' · all rounds: ' + Z.n + ' holes (grey dashed)' : '')) + '</p>' +
      '<p class="stnote">Share of finished par-' + par + ' holes at each score (number of strokes underneath). Eagle includes anything better (hole-in-one, albatross); Triple includes anything worse.</p></div>';
  }
  // v125: drive distance box chart on the Stats page (the Club performance box plot): the rounds shown (blue) and, with Compare, all rounds (grey).
  // Same drives as the round's Avg drive (no OB / penalty / layup tee shots, a measurable length); Driver only when most drives have a club.
  function stDrives(L) { var all = [], c = 0; L.forEach(function (p) { (p.drv || []).forEach(function (m) { all.push(m); if (m.club) c++; }); });
    var drv = all.length && c / all.length > 0.5, d = (drv ? all.filter(function (m) { return m.club === 'Driver'; }) : all).map(function (m) { return m.hit; }); return { n: d.length, d: d, driverOnly: drv }; }
  function stBox(D) {
    var A = stDrives(D.shown), Z = D.cmp ? stDrives(D.all) : null, two = !!(Z && Z.n), who = D.mode === 'sel' ? 'This round' : D.mode === '5' ? 'Last 5' : D.mode === 'pick' ? 'Selected' : 'All rounds', r = Math.round;
    var mean = function (V) { return V.d.reduce(function (a, b) { return a + b; }, 0) / V.n; }, med = function (V) { return clubQuart(V.d)(0.5); };
    var h = '<div class="stcard stgraph" id="st-drive"><div class="sth"><span>' + (A.driverOnly || (Z && Z.driverOnly) ? 'Driver distance' : 'Drive distance') + '</span><span class="stv" id="driveval">' +
      (A.n ? (D.mode === 'sel' ? 'This round' : D.mode === '5' ? 'Last 5' : D.mode === 'pick' ? 'Selected' : 'Avg') + ' <em>' + r(mean(A)) + ' yd</em>' + (two ? ' · all <em>' + r(mean(Z)) + ' yd</em>' : '') : '') + '</span></div>';
    if (!A.n) return h + '<p class="stfew" id="drivenone">No measurable drives in ' + (D.mode === 'sel' ? 'this round' : 'these rounds') + ' yet.</p></div>';
    var vals = A.d.concat(two ? Z.d : []), lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), span = Math.max(hi - lo, 10), step = span <= 35 ? 5 : span <= 90 ? 10 : span <= 180 ? 20 : 50;
    var pad = hi - lo < 10 ? (10 - (hi - lo)) / 2 : 0, a0 = Math.floor((lo - pad) / step) * step, a1 = Math.ceil((hi + pad) / step) * step; if (a1 === a0) a1 = a0 + step;
    var rows = two ? [[A, 'stdrv', who], [Z, 'stdrvall', 'All rounds']] : [[A, 'stdrv', '']], x0 = two ? 74 : 18, x1 = 340, rh = 28, gap = 12, top = 8, yAx = top + rows.length * rh + (rows.length - 1) * gap + 6, H = yAx + 30;
    var X = function (v) { return (x0 + (v - a0) / (a1 - a0) * (x1 - x0)).toFixed(1); };
    var o = '<svg class="stchart stbox" id="drivechart" viewBox="0 0 358 ' + H + '" role="img" aria-label="' + esc(rows.map(function (R) { var V = R[0]; return (R[2] || who) + ': ' + V.n + ' drives, shortest ' + r(Math.min.apply(null, V.d)) + ', median ' + r(med(V)) + ', average ' + r(mean(V)) + ', longest ' + r(Math.max.apply(null, V.d)) + ' yards'; }).join('; ')) + '">';
    for (var t = a0; t <= a1 + 1e-9; t += step) o += '<line class="stgrid" x1="' + X(t) + '" y1="2" x2="' + X(t) + '" y2="' + yAx + '"/><text class="stx" x="' + X(t) + '" y="' + (yAx + 13) + '" text-anchor="middle">' + t + '</text>';
    o += '<line class="staxis" x1="' + x0 + '" y1="' + yAx + '" x2="' + x1 + '" y2="' + yAx + '"/>';
    rows.forEach(function (R, i) { var yT = top + i * (rh + gap), grey = R[1] === 'stdrvall';
      if (R[2]) o += '<text class="sty stboxlab" x="2" y="' + (yT + rh / 2 + 3.5) + '">' + R[2] + '</text>';
      o += boxShapes(R[0].d, X, yT, yT + rh, R[1], grey ? { line: '#8f9aa5', fill: 'rgba(143,154,165,.14)', med: '#6d7a86', mean: '#6d7a86' } : { line: '#1f73c9', fill: 'rgba(31,115,201,.16)', med: '#155ba3', mean: '#23313d' }); });
    o += '<text class="stx" x="' + ((x0 + x1) / 2) + '" y="' + (yAx + 27) + '" text-anchor="middle">Yards</text></svg>';
    var sum = function (V) { return V.n === 1 ? r(V.d[0]) + ' yd' : 'min ' + r(Math.min.apply(null, V.d)) + ' · median ' + r(med(V)) + ' · avg ' + r(mean(V)) + ' · max ' + r(Math.max.apply(null, V.d)) + ' yd'; };
    return h + o + '<p class="stn" id="driven">n = ' + A.n + (A.n === 1 ? ' drive' : '') + ' · ' + sum(A) + (two ? '<br>All rounds: n = ' + Z.n + ' · ' + sum(Z) : '') + '</p>' +
      '<p class="stnote">Tee shots on par 4s and 5s, hole length minus what was left' + (A.driverOnly ? ' (Driver only)' : '') + '; OB, penalty and layup tee shots left out. Box = middle half of the drives, line = median, whiskers = shortest and longest, ◇ = average.</p></div>';
  }
  // v125: above the par 3 / 4 / 5 curves – a one-tap "open round vs all rounds", the Compare switch and a small legend
  // v287: Tiger 5 by rule – the average per round for each of the five, biggest first is called out
  function stT5Bars(D) {
    var L = D.mode === 'sel' ? (D.sel ? [D.sel] : []) : D.shown; if (!L.length) return '';
    var rows = SG.T5_RULES.map(function (x) { var v = SG.trendAvg(L.map(function (p) { return p.t5by ? p.t5by[x.id] : null; })); return { x: x, v: v || 0 }; });
    var mx = Math.max.apply(null, rows.map(function (r) { return r.v; }).concat([1])), W = 358, rh = 28, Lw = 110, R = 40, bw = W - Lw - R, H = rows.length * rh + 6;
    var worst = rows.slice().sort(function (a, b) { return b.v - a.v; })[0];
    var svg = '<svg class="stchart stbrksvg" id="t5brkchart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Tiger 5 by rule">' + rows.map(function (r, i) { var y = 3 + i * rh, w = r.v ? Math.max(3, Math.round(r.v / mx * bw)) : 0;
      return '<g class="stbrow" data-k="' + r.x.id + '"><text class="stbl" x="0" y="' + (y + 17) + '">' + esc(r.x.short) + '</text><rect class="stbbg" x="' + Lw + '" y="' + (y + 5) + '" width="' + bw + '" height="14" rx="7"/>' +
        '<rect class="stbbar neg" x="' + Lw + '" y="' + (y + 5) + '" width="' + w + '" height="14" rx="7"/><text class="stbv" x="' + W + '" y="' + (y + 17) + '" text-anchor="end">' + r.v.toFixed(1) + '</text></g>'; }).join('') + '</svg>';
    return '<div class="stcard stgraph stbrk" id="st-t5brk"><div class="sth"><span>Tiger 5 by rule</span><span class="stv">per round</span></div>' + svg +
      '<p class="stnote">Average per round (per 18 holes)' + (worst.v > 0 ? '. Breaks most: ' + esc(worst.x.name.toLowerCase()) + ' (' + worst.v.toFixed(1) + ' per round).' : '.') + '</p></div>';
  }
  function stParBar(D) {
    var O = D.openP, isOpen = O && D.mode === 'sel' && D.sel && D.sel.id === O.id, b = '<div class="stparbar" id="stparbar">';
    if (O && !(isOpen && D.cmp)) b += '<button class="stparcur" id="stparcur" data-act="stcur">' + (O.open ? 'Round in progress' : 'Open round') + ' (' + esc(stDate(O.date, true)) + ') vs all rounds</button>';
    if (D.mode !== 'all') b += '<button class="stcmp' + (D.cmp ? ' on' : '') + '" id="stcmp2" data-act="stcmp" aria-pressed="' + D.cmp + '"><i aria-hidden="true"></i>Compare to all rounds</button>';
    b += '</div>';
    if (D.cmp) b += '<div class="stparleg" id="stparleg"><span><i class="solid"></i>' + (D.mode === 'sel' ? 'This round' : 'Last 5') + '</span><span><i class="dash"></i>All rounds</span></div>';
    else if (D.mode === 'all') b += '<p class="stnote stparhint" id="stparhint">To lay one round over all rounds, tap the button above or pick Selected round and turn on Compare.</p>';
    return b;
  }
  // ---------- v126 Putt misses (Stats > Putting, a collapsed sub-menu at the bottom) ----------
  // A top-down 3 x 3 grid around the hole: the 8 directions of the shot screen's "Shot n ended…" picker (Long = past the hole at the top,
  // Short = toward you at the bottom) and the hole in the middle. First putts only, in the SG by first-putt distance bands (SG.FP_BANDS).
  var PM_BANDS = [{ id: 'all', name: 'All distances', chip: 'All' }].concat(SG.FP_BANDS.map(function (b) { return { id: b.id, name: b.name, chip: b.name }; }));
  function stPmList(L) { var o = []; L.forEach(function (p) { (p.fp || []).forEach(function (x) { o.push(x); }); }); return o; }
  function stPmLabel(d) { return d ? SG.DIR_NAME[d] : ''; }
  // id = svg id; G = SG.puttMissGrid of the rounds shown; Z = the same for all rounds (Compare) or null
  function stPmissSVG(id, G, Z) {
    var W = 358, cs = 92, x0 = (W - cs * 3) / 2, y0 = 22, H = y0 + cs * 3 + 24, topBox = ''; // v126: plain white boxes, count + % only
    var o = '<svg class="stchart stpmgrid" id="' + id + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc('Putt misses: ' + SG.DIR8.map(function (d) { return SG.DIR_NAME[d] + ' ' + G.counts[d]; }).join(', ') + '; made ' + G.made + ' of ' + G.putts) + '">' +
      '<text class="stpmedge" x="' + W / 2 + '" y="14" text-anchor="middle">LONG · past the hole</text>' +
      '<text class="stpmedge" x="' + W / 2 + '" y="' + (H - 6) + '" text-anchor="middle">SHORT · toward you</text>' +
      '<defs><clipPath id="' + id + 'clip"><rect x="' + x0 + '" y="' + y0 + '" width="' + cs * 3 + '" height="' + cs * 3 + '" rx="14"/></clipPath></defs>' +
      '<rect class="stpmgreen" x="' + x0 + '" y="' + y0 + '" width="' + cs * 3 + '" height="' + cs * 3 + '" rx="14"/>';
    var GRID = [['longleft', 'long', 'longright'], ['left', '', 'right'], ['shortleft', 'short', 'shortright']];
    GRID.forEach(function (row, ri) { row.forEach(function (d, ci) {
      var x = x0 + ci * cs, y = y0 + ri * cs, cx = x + cs / 2;
      if (!d) { // the hole: putts holed
        o += '<rect class="stpmmade" x="' + (x + 1.5) + '" y="' + (y + 1.5) + '" width="' + (cs - 3) + '" height="' + (cs - 3) + '" rx="3" style="fill:#5cb85c;stroke:#2e7d32;stroke-width:1.5"/>' +
          '<g class="stpmhole" id="' + id + '-made"><circle cx="' + cx + '" cy="' + (y + 30) + '" r="9" fill="#14202b" stroke="#fff" stroke-width="2"/>' +
          '<text class="stpmn" x="' + cx + '" y="' + (y + 62) + '" text-anchor="middle">' + G.made + ' made</text>' +
          '<text class="stpmp" x="' + cx + '" y="' + (y + 77) + '" text-anchor="middle">' + (G.madePct == null ? '–' : Math.round(G.madePct) + '%') + (Z && Z.madePct != null ? ' · all ' + Math.round(Z.madePct) + '%' : '') + '</text></g>'; return; }
      var n = G.counts[d], pc = G.pct[d], top = d === G.top;
      if (top) topBox = '<rect class="stpmtop" x="' + (x + 1.5) + '" y="' + (y + 1.5) + '" width="' + (cs - 3) + '" height="' + (cs - 3) + '" rx="3" style="fill:none;stroke:#8a1c24;stroke-width:2"/>';
      o += '<g class="stpmz"><rect class="stpmcell' + (top ? ' top' : '') + '" data-dir="' + d + '" data-n="' + n + '" x="' + (x + 0.5) + '" y="' + (y + 0.5) + '" width="' + (cs - 1) + '" height="' + (cs - 1) + '" clip-path="url(#' + id + 'clip)" style="fill:#fff"/>' +
        '<text class="stpmname" x="' + cx + '" y="' + (y + 17) + '" text-anchor="middle">' + SG.DIR_NAME[d] + '</text>' +
        '<text class="stpmn' + (n ? '' : ' zero') + '" id="' + id + '-' + d + '" x="' + cx + '" y="' + (y + 50) + '" text-anchor="middle">' + n + '</text>' +
        '<text class="stpmp" id="' + id + '-' + d + 'p" x="' + cx + '" y="' + (y + 68) + '" text-anchor="middle">' + (pc == null ? '–' : Math.round(pc) + '%') + '</text>' +
        (Z ? '<text class="stpmall" x="' + cx + '" y="' + (y + 83) + '" text-anchor="middle">all ' + (Z.pct[d] == null ? '–' : Math.round(Z.pct[d]) + '%') + '</text>' : '') + '</g>';
    }); });
    for (var i = 1; i < 3; i++) o += '<line class="stpmline" x1="' + (x0 + cs * i) + '" y1="' + y0 + '" x2="' + (x0 + cs * i) + '" y2="' + (y0 + cs * 3) + '"/><line class="stpmline" x1="' + x0 + '" y1="' + (y0 + cs * i) + '" x2="' + (x0 + cs * 3) + '" y2="' + (y0 + cs * i) + '"/>';
    return o + topBox + '<rect class="stpmedgebox" x="' + x0 + '" y="' + y0 + '" width="' + cs * 3 + '" height="' + cs * 3 + '" rx="14"/></svg>';
  }
  // v127 "avg 2nd putt": average length of the next putt after a missed 1st putt (misses that stayed on the green), same band + range; grey "all" with Compare
  var ST_2ND_HELP = 'Avg 2nd putt = average distance left for the next putt after a missed 1st putt (misses that stayed on the green).';
  function stFt1(v) { return v == null ? '–' : (Math.round(v * 10) / 10).toFixed(1) + ' ft'; }
  function stSecTxt(G, Z) { return ' · <span class="st2nd infoend">avg 2nd putt <b>' + stFt1(G.second.avg) + '</b>' + (Z ? ' (all ' + stFt1(Z.second.avg) + ')' : '') + '</span>'; }
  function stSecond(D, band) { return stSecTxt(SG.puttMissGrid(stPmList(D.shown), band), D.cmp ? SG.puttMissGrid(stPmList(D.all), band) : null); }
  function stPmStats(G) {
    if (!G.putts) return 'No first putts here yet.';
    return 'n = ' + G.putts + ' putt' + (G.putts === 1 ? '' : 's') + ' · ' + G.made + ' made (' + Math.round(G.madePct) + '%)';
  }
  // v127: the misses get their own line so the count line stays short (count · made · avg 2nd putt ⓘ)
  function stPmMiss(G) { return G.misses + ' missed' + (G.top ? ' · most common miss: ' + SG.DIR_NAME[G.top] + ' (' + Math.round(G.pct[G.top]) + '%)' : ''); }
  function stPmSides(G) { var S = G.side; return G.withDir ? 'Left ' + S.left + ' · right ' + S.right + ' · short ' + S.short + ' · long ' + S.long + ' (corners count on both sides)' : ''; }
  // one card for one band (also used by the PDF for All + every band)
  function stPmissCard(D, band) {
    var B = PM_BANDS.filter(function (b) { return b.id === band; })[0] || PM_BANDS[0], G = SG.puttMissGrid(stPmList(D.shown), B.id), Z = D.cmp ? SG.puttMissGrid(stPmList(D.all), B.id) : null;
    var who = D.mode === 'sel' ? 'this round' : D.mode === '5' ? 'the last 5 rounds' : D.mode === 'pick' ? 'the selected rounds' : 'all rounds', id = 'pm' + B.id;
    return '<div class="stcard stgraph stpmcard" id="st-' + id + '" data-band="' + B.id + '"><div class="sth"><span>Putt misses · ' + esc(B.name) + '</span><span class="stv" id="' + id + 'val">Made <em>' + (G.madePct == null ? '–' : Math.round(G.madePct) + '%') + '</em>' +
      (Z ? ' · all <em>' + (Z.madePct == null ? '–' : Math.round(Z.madePct) + '%') + '</em>' : '') + '</span></div>' +
      (G.putts ? stPmissSVG(id + 'grid', G, Z) : '<p class="stfew" id="' + id + 'none">No first putts ' + (B.id === 'all' ? '' : B.name.toLowerCase() + ' ') + 'in ' + who + ' yet.</p>') +
      '<p class="stn" id="' + id + 'n">' + stPmStats(G) + (G.putts ? stSecTxt(G, Z) : '') + '</p>' + (G.putts ? '<p class="stn" id="' + id + 'miss">' + stPmMiss(G) + '</p>' : '') + (stPmSides(G) ? '<p class="stn stpmsides" id="' + id + 'sides">' + stPmSides(G) + '</p>' : '') +
      '<p class="stn stpmnodir" id="' + id + 'nodir">No direction: ' + G.nodir + ' miss' + (G.nodir === 1 ? '' : 'es') + ' (not drawn)' + (Z ? ' · all rounds: ' + Z.putts + ' first putts' : '') + '</p>' +
      '<p class="help stnote stpmhelp" id="' + id + 'help" data-infoin="' + id + 'n">' + ST_2ND_HELP + ' First putts only (the first putt on each finished hole), in the same distance bands as Strokes gained by first-putt distance (under 5 ft, 5–10, 10–25, over 25 ft). ' +
      'Direction = what was entered for where the putt finished vs the hole – the 8 choices on the shot screen (Long = past the hole, Short = toward you). Each box: misses that finished there and their share of the misses with a direction. Middle: putts holed. ' +
      'Misses with no direction are counted, not drawn. Shows ' + who + (Z ? '; grey “all” = the share over all rounds' : '') + '.</p></div>';
  }
  function stPmissSub(D) {
    var on = !!(view.stOpen || {}).pmiss, band = view.stPmB || 'all', G = SG.puttMissGrid(stPmList(D.shown), 'all');
    var sum = G.putts ? G.misses + ' missed' + (G.top ? ' · most ' + SG.DIR_NAME[G.top] : '') : '–';
    return '<section class="stsubcat' + (on ? ' open' : '') + '" id="stpm"><button class="stsubh" data-act="stcat" data-v="pmiss" aria-expanded="' + on + '" aria-controls="stpmb">' +
      '<b>Putt misses</b><span class="stcatsum" id="stpmsum">' + sum + '</span><i class="stcatc" aria-hidden="true"></i></button>' +
      '<div class="stsubb" id="stpmb"' + (on ? '' : ' hidden') + '>' + (on ? '<div class="stpmchips" id="stpmchips" role="group" aria-label="First-putt distance">' + PM_BANDS.map(function (b) {
        var s = b.id === band; return '<button class="stpmchip' + (s ? ' sel' : '') + '" data-act="stpmb" data-v="' + b.id + '" aria-pressed="' + s + '">' + esc(b.chip) + '</button>'; }).join('') + '</div>' + stPmissCard(D, band) : '') + '</div></section>';
  }
  // v242 (Scott): Stats for score only – average, best, putts, greens and the scores over time, from every finished round
  function soStatsHTML() {
    var who = playerName(), cur = localStorage.getItem(CUR);
    var L = savedRounds().filter(function (r) { return samePlayer(r.player || playerName(), who) && r.id !== cur; }).map(function (r) { var S = SG.summarize(r); return { r: r, S: S, s18: SG.score18(S) }; })
      .filter(function (x) { return x.S.holesDone && x.S.holesDone === x.r.holes.length; }).sort(function (a, b) { return String(b.r.date).localeCompare(String(a.r.date)); });
    var h = '<div class="frostpage theme-sky statspage sostats" id="statspage"><div class="topbar frost"><button class="txt frostbtn" data-act="history">‹ Rounds</button><div class="title"><b>Stats</b><span>' + L.length + ' round' + (L.length === 1 ? '' : 's') + '</span></div><span class="tbspace"></span></div>';
    if (!L.length) return h + '<div class="card frost"><p class="help">Finish a round and your scoring stats show up here.</p></div></div>';
    var s18 = L.map(function (x) { return x.s18; }).filter(function (v) { return v != null; }), avg = s18.length ? s18.reduce(function (a, b) { return a + b; }, 0) / s18.length : null;
    var full = L.filter(function (x) { return x.S.holesDone === 18; }), best = full.length ? full.reduce(function (m, x) { return x.S.strokes < m.S.strokes ? x : m; }) : null;
    var pH = L.reduce(function (t, x) { return t + x.S.puttHoles; }, 0), pT = L.reduce(function (t, x) { return t + (x.S.puttHoles ? x.S.putts : 0); }, 0), gH = L.reduce(function (t, x) { return t + x.S.girHoles; }, 0), gT = L.reduce(function (t, x) { return t + x.S.gir; }, 0);
    var tile = function (v, l, id) { return '<div class="sotile"' + (id ? ' id="' + id + '"' : '') + '><b>' + v + '</b><small>' + l + '</small></div>'; };
    h += '<div class="card frost"><div class="sotiles">' + tile(avg == null ? '–' : avg.toFixed(1), 'Scoring average', 'soavg') + tile(best ? best.S.strokes : '–', 'Best 18', 'sobest') +
      tile(pH ? (pT / pH * 18).toFixed(1) : '–', 'Putts a round', 'soputt') + tile(gH ? Math.round(gT / gH * 100) + '%' : '–', 'Greens in reg.', 'sogir') + '</div>' +
      '<p class="help muted">9-hole rounds count doubled in the average. Putts and greens only count holes where you entered putts.</p></div>';
    // scores over time, oldest → newest
    var P = L.slice(0, 20).reverse().filter(function (x) { return x.s18 != null; });
    if (P.length >= 2) { var lo = Math.min.apply(null, P.map(function (x) { return x.s18; })) - 2, hi = Math.max.apply(null, P.map(function (x) { return x.s18; })) + 2, W = 340, H = 150, X = function (i) { return 20 + i * (W - 40) / (P.length - 1); }, Y = function (v) { return 14 + (hi - v) * (H - 34) / (hi - lo); };
      h += '<div class="card frost"><b class="sohd">Scores (18-hole)</b><svg viewBox="0 0 ' + W + ' ' + H + '" class="sochart" role="img" aria-label="Your scores over time"><path d="' + P.map(function (x, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(x.s18).toFixed(1); }).join(' ') + '" class="soline"/>' +
        P.map(function (x, i) { return '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(x.s18).toFixed(1) + '" r="3.5" class="sodot"/>' + (P.length <= 12 ? '<text x="' + X(i).toFixed(1) + '" y="' + (Y(x.s18) - 8).toFixed(1) + '" text-anchor="middle" class="solab">' + x.s18 + '</text>' : ''); }).join('') + '</svg></div>'; }
    h += '<div class="card frost"><b class="sohd">Recent rounds</b>' + L.slice(0, 10).map(function (x) { return '<button class="soround" data-act="open" data-id="' + esc(x.r.id) + '"><span><b>' + esc(x.r.course || 'Round') + '</b><small>' + new Date(x.r.date).toLocaleDateString() + (x.S.holesDone === 9 ? ' · 9 holes' : '') + '</small></span><em>' + x.S.strokes + ' <small>' + toPar(x.S.toPar) + '</small></em></button>'; }).join('') + '</div>';
    return h + '</div>';
  }
  function statsHTML() {
    if (scoreOnly()) return soStatsHTML(); // v242
    var I = statsPlayerInfo(), D = statsData(), all = D.all, shown = D.shown, mode = D.mode;
    var who = view.stPlayer === '~none' ? 'No name' : view.stPlayer || (I.multi ? 'All players' : (all[0] && (rounds.filter(function (r) { return r.id === all[0].id; })[0] || {}).player) || playerName() || '');
    var h = '<div class="frostpage theme-sky statspage" id="statspage"><div class="topbar frost"><button class="txt frostbtn" data-act="home">‹ Home</button><div class="title"><b>Stats</b><span>' +
      (who ? esc(who) + ' · ' : '') + all.length + ' round' + (all.length === 1 ? '' : 's') + '</span></div>' +
      (all.length ? '<button class="txt frostbtn stpdfbtn" id="stpdf" data-act="stpdf" aria-label="Create PDF of these stats">Create PDF</button>' : '<span class="tbspace"></span>') + '</div>' + (view.pdf ? '<div class="stpdfrow">' + pdfHTML() + '</div>' : '');
    if (I.multi) h += '<div class="hchips" id="stchips" role="group" aria-label="Player">' + [''].concat(I.names).map(function (nm) {
        var s = (view.stPlayer || '') === nm; return '<button class="frostchip' + (s ? ' sel' : '') + '" data-act="stplayer" data-v="' + esc(nm) + '" aria-pressed="' + s + '">' + (nm ? esc(nm) : 'All players') + '</button>'; }).join('') +
      (I.noName ? '<button class="frostchip' + (view.stPlayer === '~none' ? ' sel' : '') + '" data-act="stplayer" data-v="~none">No name</button>' : '') + '</div>';
    if (!all.length) return h + '<div class="stcard stnone" id="stnone"><p>No finished rounds yet.</p><p class="stnote">Graphs appear here once a round is finished' + (D.unfinished ? ' (' + D.unfinished + ' unfinished not shown)' : '') + '.</p></div></div>';
    h += '<div class="stseg" id="strange" role="group" aria-label="Rounds shown">' + [['all', 'All rounds'], ['5', 'Last 5'], ['sel', 'One round'], ['pick', 'Choose rounds']].map(function (o) {
      var s = mode === o[0]; return '<button class="' + (s ? 'sel' : '') + '" data-act="strange" data-v="' + o[0] + '" aria-pressed="' + s + '">' + o[1] + '</button>'; }).join('') + '</div>';
    // v125: the open round is first in the list, marked "Open now" (an unfinished one shows its holes so far)
    var OP = D.openP, rl = all.slice().reverse(); if (OP) rl = [OP].concat(rl.filter(function (p) { return p.id !== OP.id; }));
    if (mode === 'sel') h += '<div class="strounds" id="strounds" role="listbox" aria-label="Pick a round">' + rl.map(function (p) {
      var s = D.sel && p.id === D.sel.id, isO = OP && p.id === OP.id; return '<button class="stri' + (s ? ' sel' : '') + (isO ? ' stopen' : '') + '" role="option" aria-selected="' + s + '" data-act="stround" data-id="' + esc(p.id) + '"><span class="strd">' + (isO ? '<i class="stopenb">Open now</i>' : '') + esc(stDate(p.date)) +
        '</span><span class="strc">' + esc(p.course) + (p.open ? ' <small>· ' + p.holes + ' holes</small>' : '') + '</span><span class="strs">' + p.score + ' <small>(' + toPar(p.toPar) + ')</small></span></button>'; }).join('') + '</div>';
    if (mode === 'pick') {
      var G = stEvents(all);
      h += '<div class="stpickbox" id="stpickbox"><p class="stnote" id="stpickhelp">Tick the rounds to review together – a 54-hole tournament, a trip, a month' + (G.length ? ', or tap an event' : '') + '. Create PDF makes a report of just these.</p>';
      if (G.length) h += '<div class="stevents" id="stevents">' + G.map(function (g) { var on = g.ids.length === shown.length && g.ids.every(function (id) { return (view.stPick || {})[id]; });
        return '<button class="stevent' + (on ? ' sel' : '') + '" data-act="stpickev" data-v="' + esc(g.ids.join(',')) + '" aria-pressed="' + on + '"><b>' + esc(g.course) + '</b><span>' + esc(g.when) + ' · ' + g.ids.length + ' rounds · ' + g.holes + ' holes</span></button>'; }).join('') + '</div>';
      h += '<div class="strounds stpicklist" id="stpicklist" role="group" aria-label="Choose rounds">' + all.slice().reverse().map(function (p) { var s = !!(view.stPick || {})[p.id];
        return '<button class="stri stpk' + (s ? ' sel' : '') + '" role="checkbox" aria-checked="' + s + '" data-act="stpick" data-id="' + esc(p.id) + '"><i class="stck" aria-hidden="true"></i><span class="strd">' + esc(stDate(p.date)) +
          '</span><span class="strc">' + esc(p.course) + (p.holes !== 18 ? ' <small>· ' + p.holes + ' holes</small>' : '') + '</span><span class="strs">' + p.score + ' <small>(' + toPar(p.toPar) + ')</small></span></button>'; }).join('') + '</div>' +
        (shown.length ? '<button class="txt stpickclr" data-act="stpickclr">Clear</button>' : '') + '</div>';
      if (!shown.length) return h + '<div class="stcard stnone" id="stpicknone"><p>Pick at least one round.</p></div></div>';
    }
    if (mode !== 'all') h += '<div class="stbar"><button class="stcmp' + (D.cmp ? ' on' : '') + '" id="stcmp" data-act="stcmp" aria-pressed="' + D.cmp + '"><i aria-hidden="true"></i>Compare to all rounds</button></div>';
    h += '<p class="stsub" id="stshown">' + (mode === 'pick' ? esc(stPickLine(shown)) : mode === 'sel' && D.sel ? esc(stDate(D.sel.date)) + ' · ' + esc(D.sel.course) + ' · ' + D.sel.score + ' (' + toPar(D.sel.toPar) + ')' + (D.sel.open ? ' · ' + D.sel.holes + ' holes so far' : '') :
      (mode === '5' ? 'Last ' + shown.length + ' of ' : '') + all.length + ' finished round' + (all.length === 1 ? '' : 's') + ' · ' + esc(stDate(shown[0].date)) + (shown.length > 1 ? ' – ' + esc(stDate(shown[shown.length - 1].date)) : '')) + '</p>';
    h += bmRowHTML('stbl', stBlNow(), 'Each round’s benchmark', 'Benchmark: plus = strokes gained, minus = strokes lost, compared with ' + esc(stBlNow() ? blLabel(stBlNow()) : 'each round’s own benchmark') + '.'); h += notMineHTML(stBlNow(), stWho(), 'blminest'); // v177
    // v125: graphs grouped in collapsible categories (tap a header; open / closed is kept while the page is open)
    var sgT = function (k) { var c = ST_SG.filter(function (x) { return x[0] === k; })[0]; return stTrend(k, D, function (p) { return p.sg[k]; }, { title: c[1], short: c[1].replace(/ \(.*\)$/, ''), color: c[2], help: c[3] }); };
    var pctT = function (k) { var c = ST_PCT.filter(function (x) { return x[0] === k; })[0]; return stTrend(k, D, function (p) { return p[k]; }, { title: c[1], short: c[1].replace(/ \(.*\)$/, ''), color: c[2], help: c[3], pct: true }); };
    // per-shot graphs: strokes gained per putt / shot in one bucket; a round with none in the bucket has no point
    var bT = function (id, grp, key, title, short, col, help, unit, x) { var g = function (p) { return p.b[grp][key]; };
      // v129: strokes gained ADDED UP per round (a round with none in the bucket = 0), so the graphs of one category add up to its total (PUTT / ARG)
      return stTrend(id, D, function (p) { return g(p).sg; }, { title: title, short: short, color: col, help: help, minSpan: 0.4, unit: unit, nExtra: x && x.nExtra, helpIn: x && x.helpIn,
        nOf: function (p) { return g(p).n; } }); };
    // v129: "where the strokes go" – one bar per distance group = strokes gained (+) or lost (-) per round, adding up to the category total
    var brk = function (id, title, tot, grp, items) {
      var m = function (f) { var L = D.shown, v = L.map(f).filter(function (x) { return x != null && isFinite(x); }); return v.length ? v.reduce(function (t, x) { return t + x; }, 0) / v.length : null; };
      var rows = items.map(function (it) { return { name: it.name, v: m(function (p) { return p.b[grp][it.id].sg; }), n: D.shown.reduce(function (t, p) { return t + p.b[grp][it.id].n; }, 0) }; }), T = m(tot);
      if (T == null) return '';
      var mx = Math.max.apply(null, rows.map(function (r) { return Math.abs(r.v || 0); }).concat([0.01])), worst = rows.filter(function (r) { return r.v != null && r.v < -0.005; }).sort(function (a, b) { return a.v - b.v; })[0];
      var W = 358, rh = 28, L = 80, R = 52, bw = W - L - R, H = rows.length * rh + 6;
      var svg = '<svg class="stchart stbrksvg" id="' + id + 'chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(title) + '">' + rows.map(function (r, i) { var y = 3 + i * rh, w = Math.max(r.v ? 3 : 0, Math.round(Math.abs(r.v || 0) / mx * bw));
        return '<g class="stbrow" data-k="' + esc(r.name) + '"><text class="stbl" x="0" y="' + (y + 17) + '">' + esc(r.name) + '</text><rect class="stbbg" x="' + L + '" y="' + (y + 5) + '" width="' + bw + '" height="14" rx="7"/>' +
          '<rect class="stbbar ' + (r.v < 0 ? 'neg' : 'pos') + '" x="' + L + '" y="' + (y + 5) + '" width="' + w + '" height="14" rx="7"/><text class="stbv" x="' + W + '" y="' + (y + 17) + '" text-anchor="end">' + fmtSG(r.v || 0) + '</text></g>'; }).join('') + '</svg>';
      return '<div class="stcard stgraph stbrk" id="st-' + id + '"><div class="sth"><span>' + esc(title) + '</span><span class="stv">Total <em>' + fmtSG(T) + '</em></span></div>' + svg +
        '<p class="stnote">Strokes gained (+) or lost (-) per round, by ' + (grp === 'putt' ? '1st putt distance' : 'shot distance') + '. The bars add up to the total' + (worst ? '. Biggest leak: ' + esc(worst.name) + ' (' + fmtSG(worst.v) + ' per round).' : '.') + '</p></div>'; };
    // v275: Approach distance chips – All (the graphs as before + where the strokes go) or one distance group (its own SG, greens hit, proximity)
    var abSel = ST_AB.filter(function (b) { return b.id === view.stAppB; })[0] || null;
    var abSeg = function () { return '<div class="stseg stabseg" id="stabseg" role="group" aria-label="Approach distance">' + [{ id: '', name: 'All' }].concat(ST_AB).map(function (b) {
        var s = (abSel ? abSel.id : '') === b.id; return '<button class="' + (s ? 'sel' : '') + '" data-act="stappb" data-v="' + b.id + '" aria-pressed="' + s + '">' + b.name.replace(' yd', '') + '</button>'; }).join('') + '</div>' +
      '<p class="stnote stabnote" id="stabnote">' + (abSel ? 'Approach shots from ' + abSel.rng + ' only.' : 'All approach shots. Tap a distance (yards) to see your wedges apart.') + '</p>'; };
    var abT = function (b) { var g = function (p) { return p.b.ab[b.id]; }, sum = function (L, k) { return L.reduce(function (t, p) { return t + g(p)[k]; }, 0); };
      return stTrend('ab' + b.id, D, function (p) { return g(p).sg; }, { title: 'Approach ' + b.name + ' (SG)', short: 'SG ' + b.name, color: b.color, minSpan: 0.4, unit: 'shots', nOf: function (p) { return g(p).n; },
          help: 'Every approach shot that started ' + b.rng + ' from the hole (par-3 tee shots count, par-4/5 tee shots and layups do not), strokes gained added up per round (a round with none = 0). The three distance groups add up to the Approach total.' }) +
        stTrend('abg' + b.id, D, function (p) { var x = g(p); return x.gn ? 100 * x.gh / x.gn : null; }, { title: 'Greens hit from ' + b.name, short: 'Greens hit', color: b.color, pct: true, unit: 'holes',
          help: 'Holes whose regulation shot (par 3 = tee shot, par 4 = 2nd, par 5 = 3rd) started ' + b.rng + ': the share that found the green in regulation.',
          avg: function (L) { var n = sum(L, 'gn'); return n ? 100 * sum(L, 'gh') / n : null; }, nOf: function (p) { return g(p).gn; } }) +
        stTrend('abp' + b.id, D, function (p) { var x = g(p); return x.pn ? x.pt / x.pn : null; }, { title: 'Proximity from ' + b.name, short: 'Proximity', color: b.color, ft: true, unit: 'approaches',
          help: 'Average distance from the hole after the regulation shot from ' + b.rng + ', misses too (feet on the green, yards × 3 off it, 0 if holed; OB left out). Lower is better.',
          avg: function (L) { var n = sum(L, 'pn'); return n ? sum(L, 'pt') / n : null; }, nOf: function (p) { return g(p).pn; } }); };
    // v275 (Scott): proximity side by side for the three approach distance groups (All view) – average feet from the hole after the regulation shot
    var abProx = function () {
      var f = function (L, id) { var n = 0, t = 0; L.forEach(function (p) { var x = p.b.ab[id]; n += x.pn; t += x.pt; }); return { n: n, v: n ? t / n : null }; };
      var rows = ST_AB.map(function (b) { var a = f(D.shown, b.id); return { b: b, v: a.v, n: a.n, all: D.cmp ? f(D.all, b.id).v : null }; });
      if (!rows.some(function (r) { return r.v != null; })) return '';
      var mx = Math.max.apply(null, rows.map(function (r) { return Math.max(r.v || 0, r.all || 0); }).concat([1])), W = 358, rh = 28, L = 80, R = 96, bw = W - L - R, H = rows.length * rh + 6;
      var svg = '<svg class="stchart stbrksvg" id="abproxchart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Approach proximity by distance">' + rows.map(function (r, i) { var y = 3 + i * rh, w = r.v == null ? 0 : Math.max(3, Math.round(r.v / mx * bw));
        return '<g class="stbrow" data-k="' + esc(r.b.name) + '"><text class="stbl" x="0" y="' + (y + 17) + '">' + esc(r.b.name) + '</text><rect class="stbbg" x="' + L + '" y="' + (y + 5) + '" width="' + bw + '" height="14" rx="7"/>' +
          '<rect class="stbbar" x="' + L + '" y="' + (y + 5) + '" width="' + w + '" height="14" rx="7" fill="' + r.b.color + '"/>' +
          (r.all != null ? '<line class="stavgall" x1="' + stF(L + r.all / mx * bw) + '" x2="' + stF(L + r.all / mx * bw) + '" y1="' + (y + 2) + '" y2="' + (y + 22) + '"/>' : '') +
          '<text class="stbv" x="' + W + '" y="' + (y + 17) + '" text-anchor="end">' + (r.v == null ? '–' : Math.round(r.v) + ' ft') + ' <tspan class="stbn">(' + r.n + ')</tspan></text></g>'; }).join('') + '</svg>';
      return '<div class="stcard stgraph stbrk" id="st-abprox"><div class="sth"><span>Proximity by distance</span><span class="stv">' + (mode === 'sel' ? 'This round' : mode === '5' ? 'Last 5' : mode === 'pick' ? 'Selected' : 'All rounds') + '</span></div>' + svg +
        '<p class="stnote">Average distance from the hole after the regulation shot (par 3 = tee shot, par 4 = 2nd, par 5 = 3rd) from each distance, misses too (feet on the green, yards × 3 off it, 0 if holed; OB left out). (n) = shots. Lower is better.' +
        (D.cmp ? ' Black dotted mark = all rounds.' : '') + ' Tap a distance above for its trend.</p></div>'; };
    var cats = [
      ['driver', 'Driver', function () { return stBox(D) + sgT('ott') + pctT('fir'); }, [['OTT', function (p) { return p.sg.ott; }], ['FW', function (p) { return p.fir; }, 'pct']]],
      ['approach', 'Approach', function () { if (abSel) return abSeg() + abT(abSel);
        return abSeg() + sgT('app') + brk('apbrk', 'Where approach strokes go', function (p) { return p.sg.app; }, 'ab', ST_AB) + abProx() + pctT('gir') + stTrend('prox', D, function (p) { return p.prox; }, { title: 'Approach proximity', short: 'Proximity', color: '#2e9d4f', ft: true, unit: 'approaches',
          help: 'Average distance from the hole after the regulation approach from 40–200 yd, every shot (misses too) – the same shots as the Proximity page’s All button. Lower is better.',
          avg: function (L) { var n = 0, t = 0; L.forEach(function (p) { if (p.prox != null) { n += p.proxN; t += p.prox * p.proxN; } }); return n ? t / n : null; }, nOf: function (p) { return p.proxN; } }); },
        [['APP', function (p) { return p.sg.app; }], ['GIR', function (p) { return p.gir; }, 'pct']]],
      ['putting', 'Putting', function () { var pc = ['#7c4dcc', '#9466e0', '#6a3fb5', '#5a2f9e'], hp = ' Strokes gained on those holes, added up per round (every putt on the hole counts). The four distance graphs add up to the Putting total.';
        return sgT('putt') + brk('ptbrk', 'Where putting strokes go', function (p) { return p.sg.putt; }, 'putt', SG.FP_BANDS) + SG.FP_BANDS.map(function (b, i) { return bT('pt' + b.id, 'putt', b.id, '1st putt ' + b.name.replace(/^Under/, 'under').replace(/^Over/, 'over'), b.name, pc[i], 'Holes whose first putt was ' + b.name.toLowerCase() + '.' + hp + ' ' + ST_2ND_HELP, 'putts', { helpIn: true, nExtra: stSecond(D, b.id) }); }).join('') +
          stTrend('ptmade5', D, function (p) { var b = p.b.putt.u5; return b.n ? 100 * b.made / b.n : null; }, { title: '1st putts made under 5 ft', short: 'Made under 5 ft', color: '#7c4dcc', pct: true, unit: 'putts',
            help: 'Of the first putts that started under 5 ft, the share holed.', avg: function (L) { var n = 0, m = 0; L.forEach(function (p) { n += p.b.putt.u5.n; m += p.b.putt.u5.made; }); return n ? 100 * m / n : null; }, nOf: function (p) { return p.b.putt.u5.n; } }) +
          stPmissSub(D); },
        [['PUTT', function (p) { return p.sg.putt; }]]],
      ['chipping', 'Chipping', function () { var lc = { sand: '#d4a017', rough: '#3f8f3a', fairway: '#6cbf43' }, dc = ['#f0a040', '#e8871e', '#c96a0e'],
          hc = ' Strokes gained on these shots, added up per round. The Around the green shots: off the green from ' + SG.SHORT_MAX_YD + ' yd and in – the same shots as the ARG total (greenside bunker shots are in Bunker).';
        return sgT('arg') + brk('chbrk', 'Where chipping strokes go', function (p) { return p.sg.arg; }, 'chipDist', SG.CHIP_BANDS) + '<p class="stgrp">By lie</p>' + SG.CHIP_LIES.map(function (L) { return bT('ch' + L.id, 'chipLie', L.id, 'From the ' + L.name.toLowerCase(), L.name, lc[L.id], L.name + (L.id === 'rough' ? ' (incl. deep rough)' : '') + '.' + hc, 'shots'); }).join('') +
          '<p class="stgrp">By distance</p>' + SG.CHIP_BANDS.map(function (b, i) { return bT('ch' + b.id, 'chipDist', b.id, b.name.replace(/^0/, 'Up to ').replace('Up to –', 'Up to '), b.name, dc[i], (i ? 'Over ' + b.lo + ' up to ' + b.hi + ' yd' : '10 yd and in') + ', any lie.' + hc, 'shots'); }).join(''); },
        [['ARG', function (p) { return p.sg.arg; }]]],
      // v157 Bunker: greenside bunker shots (50 yd and in) – strokes gained, sand saves, how close they finished
      ['bunker', 'Bunker', function () {
          return sgT('bnk') + stTrend('bnksave', D, function (p) { var b = p.b.bunker; return b.tries ? 100 * b.saves / b.tries : null; }, { title: 'Sand saves', short: 'Sand saves', color: '#c9a227', pct: true, unit: 'holes',
              help: 'Holes where you were in a greenside bunker: the share finished in 2 strokes or fewer from there (out and in, or holed from the sand), with no penalty.',
              avg: function (L) { var n = 0, m = 0; L.forEach(function (p) { n += p.b.bunker.tries; m += p.b.bunker.saves; }); return n ? 100 * m / n : null; }, nOf: function (p) { return p.b.bunker.tries; } }) +
            stTrend('bnkout', D, function (p) { var b = p.b.bunker; return b.n ? 100 * b.outN / b.n : null; }, { title: 'Out of the bunker first time', short: 'Out first time', color: '#a8841f', pct: true, unit: 'shots',
              help: 'Greenside bunker shots that got out of the sand (no second shot from the bunker, no penalty).',
              avg: function (L) { var n = 0, m = 0; L.forEach(function (p) { n += p.b.bunker.n; m += p.b.bunker.outN; }); return n ? 100 * m / n : null; }, nOf: function (p) { return p.b.bunker.n; } }) +
            stTrend('bnkleave', D, function (p) { var b = p.b.bunker; return b.leaveN ? b.leaveFt / b.leaveN : null; }, { title: 'Bunker shot proximity', short: 'Proximity', color: '#8a6d14', ft: true, unit: 'shots',
              help: 'How far from the hole greenside bunker shots that reached the green finished (0 when holed). Lower is better.',
              avg: function (L) { var n = 0, t = 0; L.forEach(function (p) { n += p.b.bunker.leaveN; t += p.b.bunker.leaveFt; }); return n ? t / n : null; }, nOf: function (p) { return p.b.bunker.leaveN; } }); },
        [['BNK', function (p) { return p.sg.bnk; }], ['Saves', function (p) { var b = p.b.bunker; return b.tries ? 100 * b.saves / b.tries : null; }, 'pct']]],
      // v287 (Scott): the Tiger 5 – per round (per 18) over time, and which rule breaks most
      ['tiger5', 'Tiger 5', function () { return stTrend('t5', D, function (p) { return p.t5; }, { title: 'Tiger 5 per round', short: 'Tiger 5', color: '#b23a2e', num: true, minSpan: 2,
          help: 'Rules broken per round (per 18 holes – a 9-hole round counts double). Lower is better. A hole counts one bad score at most (double, else par-5 bogey, else bogey inside 150 – penalties add nothing) plus a 3-putt and a blown easy save if they happened. The five: bogey on a par 5, double bogey or worse, 3-putt, bogey from inside 150 yd (a shot from 150 or less still in regulation, and no other rule explains the hole), blown easy save (the shot for par from ' + SG.T5_EASY_YD + ' yd or less – fairway, fringe or light rough – after a missed green, not down in two).' }) + stT5Bars(D); },
        [['T5', function (p) { return p.t5; }, 'n']]],
      ['scoring', 'Scoring', function () { return sgT('tot') + stParBar(D) + [3, 4, 5].map(function (par) { return stDist(par, D); }).join(''); },
        [['TOT', function (p) { return p.sg.tot; }], ['Score', function (p) { return p.score; }, 'n']]]];
    var op = view.stOpen || (view.stOpen = {});
    var catSum = function (L) { return L.map(function (x) { var v = mode === 'sel' ? (D.sel ? x[1](D.sel) : null) : SG.trendAvg(D.shown.map(x[1]));
      return x[0] + ' <em>' + (v == null ? '–' : x[2] === 'pct' ? Math.round(v) + '%' : x[2] === 'n' ? (Math.round(v * 10) / 10) : fmtSG(v)) + '</em>'; }).join(' · '); };
    h += '<div class="stcats" id="stcats">' + cats.map(function (c) { var on = !!op[c[0]];
      return '<section class="stcat' + (on ? ' open' : '') + '" id="stcat-' + c[0] + '" data-cat="' + c[0] + '"><button class="stcath" data-act="stcat" data-v="' + c[0] + '" aria-expanded="' + on + '" aria-controls="stcatb-' + c[0] + '">' +
        '<b>' + c[1] + '</b><span class="stcatsum" id="stcatsum-' + c[0] + '">' + catSum(c[3]) + '</span><i class="stcatc" aria-hidden="true"></i></button>' +
        '<div class="stcatb" id="stcatb-' + c[0] + '"' + (on ? '' : ' hidden') + '>' + c[2]() + '</div></section>'; }).join('') + '</div>';
    var colN = mode === 'sel' ? 'This round' : mode === '5' ? 'Last 5' : mode === 'pick' ? 'Selected' : 'All rounds', two = D.cmp;
    h += '<div class="stcard" id="sttablecard"><div class="sth"><span>Averages per round</span></div><table class="sttable" id="sttable"><thead><tr><th></th><th class="num">' + colN + '</th>' + (two ? '<th class="num">All rounds</th>' : '') + '</tr></thead><tbody>' +
      '<tr data-k="Rounds"><td>Rounds</td><td class="num">' + D.avgShown.n + '</td>' + (two ? '<td class="num">' + D.avgAll.n + '</td>' : '') + '</tr>' +
      ST_ROWS.map(function (d) { return '<tr data-k="' + esc(d[0]) + '"' + (d[3] === 'sg' ? ' class="stsgrow"' : '') + '><td>' + esc(d[0]) + '</td><td class="num">' + stNum(D.avgShown[d[0]], d[2], d[3]) + '</td>' +
        (two ? '<td class="num">' + stNum(D.avgAll[d[0]], d[2], d[3]) + '</td>' : '') + '</tr>'; }).join('') + '</tbody></table>' +
      '<p class="stnote">Each number is the average of the rounds’ own numbers (a round with nothing to count, e.g. no par 4s or 5s, is left out of that line). Putts made inside 10 ft = of every putt that started 10 ft or closer, the share that went in. Last 5 = the 5 newest finished rounds. Only finished rounds count' + (D.unfinished ? ' (' + D.unfinished + ' unfinished not shown)' : '') + '.</p></div>';
    // v221: Tournament vs practice moved here from the Practice page (it compares rounds, not training)
    var tcw = who && who !== 'All players' && who !== 'No name' ? who : mgWho(); if (tcw) { try { h += tourCmpHTML(tcw, mgData(tcw)); } catch (e) { console.warn(e); } }
    return h + '</div>';
  }
  // keep the chosen round visible inside the scrolling list (without moving the page)
  // v276 (Scott): the Approach distance chips stay pinned under the top bar while Approach is open (sticky; top = the bar's bottom, measured,
  // since its height changes with the name), and switching distance keeps the same kind of chart (strokes gained / greens / proximity) where it was
  function stAbStick() { var seg = document.getElementById('stabseg'); if (!seg) return; var top = 0;
    [].forEach.call(document.querySelectorAll('body > header, .statspage .topbar'), function (e) { var cs = getComputedStyle(e);
      if (cs.display === 'none' || !/sticky|fixed/.test(cs.position)) return; top = Math.max(top, (parseFloat(cs.top) || 0) + e.offsetHeight); });
    seg.style.top = Math.round(top + 6) + 'px'; }
  function stAbKind(id) { return /^st-(abp|prox)/.test(id) ? 'prox' : /^st-(abg|gir)/.test(id) ? 'gir' : 'sg'; }
  function stAbAnchor() { var seg = document.getElementById('stabseg'), B = document.getElementById('stcatb-approach'); if (!seg || !B) return null;
    var line = seg.getBoundingClientRect().bottom, card = null, best = 0; // the chart that fills most of the screen under the chips
    [].forEach.call(B.querySelectorAll('.stcard'), function (c) { var r = c.getBoundingClientRect(), vis = Math.min(r.bottom, innerHeight) - Math.max(r.top, line); if (vis > best) { best = vis; card = c; } });
    return card ? { kind: stAbKind(card.id), top: card.getBoundingClientRect().top, seg: seg.getBoundingClientRect().top } : null; }
  function stAbRestore(a) { var seg = document.getElementById('stabseg'), B = document.getElementById('stcatb-approach'); if (!a || !seg || !B) return;
    var segTop = parseFloat(seg.style.top) || 0; if (a.seg > segTop + 2) return; // the chips were not pinned: the page was near the top, leave it
    var card = [].filter.call(B.querySelectorAll('.stcard'), function (c) { return stAbKind(c.id) === a.kind; })[0]; if (!card) return;
    window.scrollBy(0, card.getBoundingClientRect().top - Math.max(a.top, seg.getBoundingClientRect().bottom + 6)); }
  function stListScroll() { stAbStick(); var L = document.getElementById('strounds'), s = L && L.querySelector('.stri.sel'); if (!s) return;
    if (s.offsetTop < L.scrollTop || s.offsetTop + s.offsetHeight > L.scrollTop + L.clientHeight) L.scrollTop = Math.max(0, s.offsetTop - 6); }
  // ---------- v99 Change player: move saved rounds to another player's name ----------
  // round.player = new name, round.updated = now. Id, shots, stats: unchanged.
  function mvNames() {
    var L = [], seen = {}; function add(n) { n = String(n || '').trim().replace(/\s+/g, ' '); if (n && !seen[n.toLowerCase()]) { seen[n.toLowerCase()] = 1; L.push(n); } }
    add(playerName()); savedRounds().forEach(function (r) { add(r.player); });
    return L.sort(function (a, b) { var qa = /^quincy\b/i.test(a), qb = /^quincy\b/i.test(b); return qa !== qb ? (qa ? -1 : 1) : a.localeCompare(b); });
  }
  function mvOwner(r) { return String(r.player || playerName() || '').trim(); }
  function mvSel() { var M = view.mv; return M ? rounds.filter(function (r) { return M.ids[r.id]; }) : []; }
  function mvCount(to) { return mvSel().filter(function (r) { return !samePlayer(mvOwner(r), to); }).length; }
  function nRounds(n) { return n + ' round' + (n === 1 ? '' : 's'); }
  function mvBarHTML() {
    var n = mvSel().length;
    return '<div class="mvbar" id="mvbar"><button class="mvcancel" data-act="mvcancel">Cancel</button><button class="mvgo" data-act="mvsheet" id="mvgo"' + (n ? '' : ' disabled') + '>' + (n ? 'Move ' + nRounds(n) + ' to…' : 'Tap rounds to choose') + '</button></div>';
  }
  function mvSheetHTML() {
    var M = view.mv, L = mvSel(), n = L.length, own = {}; L.forEach(function (r) { own[mvOwner(r).toLowerCase()] = 1; });
    var o = '<div class="rsheet-bg" data-act="mvclose"></div><div class="rsheet" id="mvsheet" role="dialog" aria-modal="true" aria-labelledby="mvh">';
    if (M.sheet === 'confirm') {
      var k = mvCount(M.to), froms = Object.keys(L.reduce(function (a, r) { if (!samePlayer(mvOwner(r), M.to)) a[mvOwner(r) || 'no name'] = 1; return a; }, {}));
      o += '<div class="rsh-h" id="mvh">Move ' + (n === 1 && M.from === 'summary' ? 'this round' : nRounds(k)) + ' to ' + esc(M.to) + '?</div>' +
        '<p class="rsh-sub" id="mvfrom">From ' + esc(froms.join(', ')) + '</p><div class="mvlist" id="mvlist">';
      L.filter(function (r) { return !samePlayer(mvOwner(r), M.to); }).slice(0, 4).forEach(function (r) { var S = SG.summarize(r, blOf(r)); o += '<div>' + esc(new Date(r.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })) + (r.course ? ' · ' + esc(r.course) : '') + (S.holesDone ? ' · ' + S.strokes : '') + '</div>'; });
      if (k > 4) o += '<div class="muted">and ' + (k - 4) + ' more</div>';
      o += '</div><p class="rsh-help">Every shot and stat stays the same – only the name changes.</p>' +
        '<button class="rsh-go" data-act="mvyes" id="mvyes">Move</button><button class="rsh-item muted" data-act="mvclose" id="mvno">Cancel</button></div>';
      return o;
    }
    o += '<div class="rsh-h" id="mvh">Move ' + (n === 1 && M.from === 'summary' ? 'this round' : nRounds(n)) + ' to…</div><p class="rsh-sub">Now: ' + esc(Object.keys(L.reduce(function (a, r) { a[mvOwner(r) || 'no name'] = 1; return a; }, {})).join(', ')) + '</p>';
    var names = mvNames(), q = names.filter(function (x) { return /^quincy\b/i.test(x) && !own[x.toLowerCase()]; })[0];
    names.forEach(function (x) {
      var all = Object.keys(own).length === 1 && own[x.toLowerCase()];
      o += '<button class="' + (x === q ? 'rsh-go' : 'rsh-item') + ' mvname" data-act="mvpick" data-v="' + esc(x) + '"' + (all ? ' disabled' : '') + '>👤 ' + esc(x) +
        (all ? '<small>already theirs</small>' : x === q ? '<small>suggested</small>' : samePlayer(x, playerName()) ? '<small>this phone’s player</small>' : '') + '</button>';
    });
    if (M.custom) o += '<label class="rsh-lbl" for="mvname">New name</label><input id="mvname" class="rsh-code mvinput" maxlength="40" autocomplete="off" autocapitalize="words" placeholder="e.g. Amber" value="' + esc(M.typed || '') + '">' +
      (M.err ? '<p class="rsh-err" role="alert">' + esc(M.err) + '</p>' : '') + '<button class="rsh-go" data-act="mvnew" id="mvnewgo">Use this name</button>';
    else o += '<button class="rsh-item" data-act="mvcustom" id="mvcustom">✏️ New name…</button>';
    return o + '<button class="rsh-item muted" data-act="mvclose">Cancel</button></div>';
  }
  function moveRounds(ids, to) {
    var now = new Date().toISOString(), n = 0;
    rounds.forEach(function (r) {
      if (!ids[r.id]) return; var old = mvOwner(r); if (samePlayer(old, to)) return;
      var mf = (r.movedFrom || []).filter(function (x) { return !samePlayer(x, to); }); if (old && !mf.some(function (x) { return samePlayer(x, old); })) mf.push(old);
      r.player = to; if (mf.length) r.movedFrom = mf; else delete r.movedFrom; r.updated = now; n++;
    });
    if (n) { localStorage.setItem(KEY, JSON.stringify(rounds)); backupDirty(1500); if (live) live.touch(); }
    return n;
  }
  function mvAct(act, b) {
    var M = view.mv, id = b.getAttribute('data-id'), v = b.getAttribute('data-v');
    switch (act) {
      case 'mvstart': view.mv = { sel: true, ids: {}, from: 'history' }; view.addr = null; break;
      case 'mvone': view.send = null; view.mv = { ids: {}, from: 'summary', sheet: 'pick' }; view.mv.ids[view.roundId] = 1; break;
      case 'mvall': if (M) { var hr = [].slice.call(document.querySelectorAll('#histlist .hrow')).map(function (e) { return e.getAttribute('data-id'); }), on = hr.every(function (x) { return M.ids[x]; }); hr.forEach(function (x) { if (on) delete M.ids[x]; else M.ids[x] = 1; }); } break;
      case 'mvtoggle': if (M) { if (M.ids[id]) delete M.ids[id]; else M.ids[id] = 1; } break;
      case 'mvcancel': view.mv = null; break;
      case 'mvsheet': if (M && mvSel().length) { M.sheet = 'pick'; M.custom = false; M.err = null; } break;
      case 'mvclose': if (M) { if (M.from === 'summary') view.mv = null; else M.sheet = null; } break;
      case 'mvcustom': M.custom = true; render(); var i = document.getElementById('mvname'); if (i) i.focus(); return;
      case 'mvpick': M.to = v; M.sheet = 'confirm'; break;
      case 'mvnew': {
        var t = String((document.getElementById('mvname') || {}).value || '').trim().replace(/\s+/g, ' ').slice(0, 40); M.typed = t;
        if (!SG.slug(t)) { M.err = 'Please type a name (letters or numbers).'; break; }
        var known = mvNames().filter(function (x) { return samePlayer(x, t); })[0]; M.to = known || t; M.sheet = 'confirm'; M.err = null; break;
      }
      case 'mvyes': { var n = moveRounds(M.ids, M.to); view.mv = null; render(); toast(n ? 'Moved ' + nRounds(n) + ' to ' + M.to + ' ✓' : 'Nothing to move'); return; }
    }
    render();
  }
  // ---------- v97 Send round / Add a round (share.js) ----------
  function roundLine(r) { var S = SG.summarize(r, blOf(r)); return { day: new Date(r.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }), S: S }; }
  function codeNote(c) { return c ? c.length.toLocaleString() + ' characters' + (c.length > SHARE.LONG ? ' – long, the file is easier' : '') : 'for a text message'; }
  function sendSheetHTML(r) {
    var V = view.send, L = roundLine(r);
    return '<div class="rsheet-bg" data-act="sendclose"></div><div class="rsheet" id="sendsheet" role="dialog" aria-modal="true" aria-labelledby="sendh">' +
      '<div class="rsh-h" id="sendh">Send round</div><p class="rsh-sub">' + esc(L.day) + (r.course ? ' · ' + esc(r.course) : '') + (L.S.holesDone ? ' · ' + L.S.strokes + ' (' + toPar(L.S.toPar) + ')' : '') + '</p>' +
      (linkOn() ? '<button class="rsh-go" data-act="sendlink" id="sendlink"' + '>🔗 Send a link' + '<small>they tap it and the round is added · works for 30 days</small></button>' +
        (V.link ? '<p class="rsh-ok" id="sendlinkok" role="status">' + (V.linkCopied ? '✓ Link copied – paste it into a message' : '✓ Link ready') + '</p>' : '') +
        (V.linkErr ? '<p class="rsh-err" id="sendlinkerr" role="alert">' + esc(V.linkErr) + '</p>' : '') : '') +
      '<button class="' + (linkOn() ? 'rsh-item' : 'rsh-go') + '" data-act="sendfile" id="sendfile">📄 Send as a file<small>' + esc(SHARE.fileName(r)) + '</small></button>' +
      '<button class="rsh-item" data-act="sendcode" id="sendcode">💬 Send as a text code<small>' + codeNote(V.code) + '</small></button>' +
      (V.copied ? '<p class="rsh-ok" id="sendcopied" role="status">✓ Copied – paste it into a message</p>' : '') +
      (V.showCode ? '<label class="rsh-lbl" for="sendcodebox">' + (V.copied ? 'The code' : 'Copy this code') + '</label><textarea id="sendcodebox" class="rsh-code" readonly rows="3">' + esc(V.code || '') + '</textarea>' : '') +
      '<p class="rsh-help">' + (linkOn() ? 'A link opens straight into “Add this round?”. ' : '') + 'A file or code: on the other phone, Strokewise → Rounds → 📥 Add a round. The round goes in under their player name.</p>' +
      '<button class="rsh-item muted" data-act="sendclose">Close</button></div>';
  }
  function sendOpen() {
    var r = round(); if (!r) return; view.send = { id: r.id }; render();
    SHARE.encode(r).then(function (c) { if (view.send && view.send.id === r.id) { view.send.code = c; var b = document.querySelector('#sendcode small'); if (b) b.textContent = codeNote(c); } }); // ready before the tap
  }
  function sendFile() {
    var r = round(); if (!r) return; var name = SHARE.fileName(r), json = SHARE.fileText(r), file;
    try { file = new File([json], name, { type: 'application/json' }); } catch (e) { file = null; }
    if (file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: 'Strokewise round' }).then(function () { toast('Round sent'); }).catch(function (e) {
        if (e && e.name === 'AbortError') return; download(json, name, 'application/json', 'Round file downloaded'); });
      return;
    }
    download(json, name, 'application/json', 'Round file downloaded');
  }
  function copyCode(code) {
    var done = function () { if (!view.send) return; view.send.copied = true; view.send.showCode = true; render(); toast('Copied'); };
    var fail = function () { if (!view.send) return; view.send.copied = false; view.send.showCode = true; render(); var t = document.getElementById('sendcodebox'); if (t) { t.focus(); t.select(); } };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done, fail); else fail();
  }
  function sendCode() {
    var r = round(); if (!r || !view.send) return;
    var go = function (code) {
      view.send.code = code;
      var text = 'Strokewise round – ' + roundLine(r).day + (r.course ? ', ' + r.course : '') + '. In Strokewise: Rounds → Add a round, paste this:\n' + code;
      if (navigator.share) navigator.share({ text: text }).then(function () { toast('Code sent'); }).catch(function (e) { if (e && e.name === 'AbortError') return; copyCode(code); });
      else copyCode(code);
    };
    if (view.send.code) go(view.send.code); else SHARE.encode(r).then(go);
  }
  // v303 Send a link (share.js sendLink): one tap on the other phone instead of save file → Add a round → choose file
  function linkOn() { return !!LIVE_DB; }
  // v304: the share sheet opens on the tap itself (Safari refuses a share that comes after waiting on the network), with a link whose
  // random id is made first; the round is saved under that id at the same time. If the save fails, the person is told the link won't work.
  // Used by Send round → 🔗 Send a link and by the share icon on each row in Rounds. Messages and Mail are in the share sheet.
  var LINKS = {}; // round id → link already saved this session (sharing the unchanged round again makes no second copy; an edited round gets a new link)
  function shareRoundLink(r, o) {
    o = o || {};
    var line = 'Strokewise round – ' + roundLine(r).day + (r.course ? ', ' + r.course : '') + '. Tap to add it to your rounds:';
    var sig = JSON.stringify(r), have = LINKS[r.id] && LINKS[r.id].sig === sig ? LINKS[r.id] : null, id = have ? have.id : SHARE.linkToken(), url = SHARE.linkUrl(id), text = line + '\n' + url;
    var saved = have ? Promise.resolve(true) : SHARE.sendLink(r, { base: LIVE_DB, id: id }).then(function () { LINKS[r.id] = { id: id, sig: sig }; return true; }, function () { return false; });
    var failMsg = function () { return navigator.onLine === false ? 'No signal – the link wasn’t saved, so it won’t open. Try again when you have one.' : 'The link couldn’t be saved, so it won’t open – try again, or send the round as a file.'; };
    saved.then(function (ok) { if (!ok) { toast('Link not saved – try again'); if (o.onFail) o.onFail(failMsg()); } else if (o.onSaved) o.onSaved(url); });
    var copy = function () {
      var ok = function () { if (o.onCopied) o.onCopied(url); toast('Link copied'); };
      var no = function () { if (o.onFail) o.onFail('Copy this link: ' + url); };
      saved.then(function (good) { if (!good) return; if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, no); else no(); });
    };
    if (navigator.share) navigator.share({ title: 'Strokewise round', text: text }).then(function () { saved.then(function (good) { if (good) toast('Link sent'); }); }).catch(function (e) { if (e && e.name === 'AbortError') return; copy(); });
    else copy();
  }
  function sendLinkGo() {
    var r = round(); if (!r || !view.send) return;
    view.send.linkErr = ''; view.send.linkCopied = false;
    shareRoundLink(r, {
      onSaved: function () { if (view.send && view.send.id === r.id) { view.send.link = true; render(); } },
      onCopied: function () { if (view.send && view.send.id === r.id) { view.send.link = true; view.send.linkCopied = true; render(); } },
      onFail: function (m) { if (view.send && view.send.id === r.id) { view.send.linkErr = m; render(); } }
    });
  }
  // a round link was opened (?round=… on the website, strokewise://round?id=… in the iPhone app, or pasted into Add a round)
  function linkOpen(id) {
    if (CO && CO.view) exitAthlete(); // a coach looking at an athlete goes back to their own rounds first
    view.hmenu = null; view.mv = null; view.send = null; view.notice = null; view.screen = 'history'; // the sheet lives on Rounds
    view.addr = { step: 'loading' }; render(); window.scrollTo(0, 0);
    SHARE.openLink(id, { base: LIVE_DB }).then(function (res) {
      if (!view.addr) return;
      view.addr = res.error ? { step: 'pick', err: res.error } : { step: 'confirm', round: res.round, linkId: id }; render();
    });
  }
  window.STROKEWISE_OPEN_ROUND = linkOpen; // native.js calls this when the iPhone app is opened from a link
  function linkInit() {
    var id = SHARE.linkIdIn(location.search);
    if (id) { try { history.replaceState(null, '', location.pathname); } catch (e) {} linkOpen(id); }
    else if (window.STROKEWISE_PENDING_ROUND) linkOpen(window.STROKEWISE_PENDING_ROUND);
    window.STROKEWISE_PENDING_ROUND = null;
  }
  // in Safari on an iPhone, the round may belong in the iPhone app instead (it keeps its own rounds)
  function iosBrowser() { return !window.STROKEWISE_NATIVE && /iPhone|iPad|iPod/.test(navigator.userAgent || '') && !(navigator.standalone); }
  function addSheetHTML() {
    var A = view.addr, o = '<div class="rsheet-bg" data-act="addclose"></div><div class="rsheet" id="addsheet" role="dialog" aria-modal="true" aria-labelledby="addh">';
    if (A.step === 'loading') return o + '<div class="rsh-h" id="addh">Opening the round…</div><p class="rsh-sub" id="addloading" role="status">Getting the round from the link.</p><button class="rsh-item muted" data-act="addclose">Cancel</button></div>';
    if (A.step === 'confirm' || A.step === 'done') {
      var r = A.round, L = roundLine(r), S = L.S, pn = playerName();
      o += '<div class="rsh-h" id="addh">' + (A.step === 'done' ? (A.dup ? 'Already in your rounds' : 'Round added') : 'Add this round to your rounds?') + '</div>' +
        '<div class="arcard" id="addcard"><b class="arcourse">' + esc(r.course || 'Round') + '</b><span class="ardate">' + esc(L.day) + (r.tee ? ' · ' + esc(r.tee) : '') + '</span>' +
        '<div class="arnums"><div><small>Score</small><b id="arscore">' + (S.holesDone ? S.strokes : '–') + '</b></div><div><small>To par</small><b id="artopar">' + (S.holesDone ? toPar(S.toPar) : '–') + '</b></div>' +
        '<div><small>Holes</small><b id="arholes">' + (S.holesDone === r.holes.length ? r.holes.length : S.holesDone + '/' + r.holes.length) + '</b></div></div>' +
        '<small class="arwho" id="arwho">' + (A.step === 'confirm' ? (pn ? 'Goes into ' + esc(pn) + '’s rounds' : 'Goes into your rounds') : (pn ? 'In ' + esc(pn) + '’s rounds' : 'In your rounds')) + '</small></div>';
      if (A.step === 'confirm') o += '<button class="rsh-go" data-act="addyes" id="addyes">Add</button>' +
        (A.linkId && iosBrowser() ? '<a class="rsh-item" id="addinapp" href="' + esc(SHARE.appLink(A.linkId)) + '">📱 Add it in the Strokewise iPhone app<small>if you use the app – it keeps its own rounds</small></a>' : '') +
        '<button class="rsh-item muted" data-act="addclose" id="addno">Cancel</button>';
      else o += '<p class="rsh-ok" id="adddone" role="status">' + (A.dup ? 'This round is already in your rounds.' : '✓ Added to your rounds.') + '</p>' +
        '<button class="rsh-go" data-act="open" data-id="' + esc(A.viewId) + '" id="addview">View round</button><button class="rsh-item muted" data-act="addclose">Done</button>';
      return o + '</div>';
    }
    return o + '<div class="rsh-h" id="addh">Add a round</div><p class="rsh-sub">Got a round from someone’s Strokewise? Add it to your rounds.</p>' +
      '<label class="rsh-go filebtn" for="addroundfile" id="addfilebtn">📂 Choose file</label><input type="file" id="addroundfile" accept=".json,application/json,text/plain" hidden>' +
      '<div class="rsh-or">or</div><label class="rsh-lbl" for="addcode">Paste a link or code</label>' +
      '<textarea id="addcode" class="rsh-code" rows="3" placeholder="Link or PINHIGH1:…" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">' + esc(A.text || '') + '</textarea>' +
      '<button class="rsh-item rsh-add" data-act="addcode" id="addcodego">Add</button>' +
      (A.err ? '<p class="rsh-err' + (A.backup ? ' rsh-note' : '') + '" id="adderr" role="alert">' + esc(A.err) + '</p>' : '') +
      '<button class="rsh-item muted" data-act="addclose">Cancel</button></div>';
  }
  function addRead(text, keep) {
    var lid = SHARE.linkIdIn(text); if (lid && view.addr) { linkOpen(lid); return; } // v303 a pasted round link
    SHARE.read(text).then(function (res) {
      if (!view.addr) return;
      view.addr = res.error ? { step: 'pick', err: res.error, backup: !!res.backup, text: keep || '' } : { step: 'confirm', round: res.round }; render();
    });
  }
  function addYes() {
    var A = view.addr; if (!A || !A.round) return;
    var dup = SHARE.findDup(rounds, A.round);
    if (dup) { view.addr = { step: 'done', dup: true, round: A.round, viewId: dup.id }; render(); return; }
    var r = SHARE.prepare(A.round, playerName()); // original id kept, this phone's player; never the round in progress
    localStorage.setItem(KEY, JSON.stringify(rounds.concat([r]))); rounds = load(); backupDirty(3000); // in the backup like any own round
    view.addr = { step: 'done', round: r, viewId: r.id }; render(); toast('Round added');
  }
  // ---------- Backup / restore ----------
  var BK = 'golfsg.lastBackup.v1', BKSNOOZE = 'golfsg.backupSnooze.v1';
  function localDay(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function backupDays() {
    var last = null; try { last = localStorage.getItem(BK); } catch (e) {}
    if (!last) return null;
    var t = new Date(last).getTime();
    return isNaN(t) ? null : Math.floor((Date.now() - t) / 864e5);
  }
  function backupSnoozed() {
    var s = null; try { s = localStorage.getItem(BKSNOOZE); } catch (e) {}
    if (!s) return false;
    var t = new Date(s).getTime();
    return !isNaN(t) && (Date.now() - t) < 14 * 864e5;
  }
  // v223: show a short reminder if there are saved rounds and no file backup in 14+ days (or never). Hidden while viewing an athlete, and after Not now (snoozes 14 days).
  function backupReminderOn() {
    if (typeof CO !== 'undefined' && CO && CO.view) return false;
    if (!savedRounds().length) return false;
    if (backupSnoozed()) return false;
    var days = backupDays();
    return days == null || days >= 14;
  }
  function backupReminderHTML(where) {
    if (!backupReminderOn()) return '';
    return '<div class="bknote' + (where ? ' bknote-' + where : '') + '" id="bkremind" role="status">' +
      '<p>It\'s been a while since your last backup. Save one to Files.</p>' +
      '<div class="bkacts"><button type="button" class="bkgo" data-act="backup" id="bkgo">Save to Files</button>' +
      '<button type="button" class="bkno" data-act="bksnooze" id="bksnooze">Not now</button></div></div>';
  }
  function backupDone() { localStorage.setItem(BK, new Date().toISOString()); try { localStorage.removeItem(BKSNOOZE); } catch (e) {} var nO = ownRounds().filter(function (x) { return !SG.roundEmpty(x); }).length; view.notice = { text: 'Backup ready: ' + nO + ' round' + (nO === 1 ? '' : 's') + ' for ' + playerName() + ' saved.' }; if (view.screen === 'home' || view.screen === 'archive') render(); }
  function backupRounds() {
    if (!playerName()) { askName('Enter your player name first – it goes in the backup file name.'); return; }
    var name = 'golf-rounds-' + SG.slug(playerName()) + '-' + localDay(new Date()) + '.json', json = JSON.stringify(SG.makeBackup(rounds.filter(function (x) { return !SG.roundEmpty(x); }), null, playerName(), courses(), bagForBackup(), wedgesForBackup(), practice(), sgTests(), simSessions()), null, 1), file;
    try { file = new File([json], name, { type: 'application/json' }); } catch (e) { file = null; }
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file] }).then(backupDone).catch(function (e) {
        if (e && e.name === 'AbortError') { toast('Backup cancelled'); return; }
        download(json, name, 'application/json'); backupDone();
      });
      return;
    }
    download(json, name, 'application/json'); backupDone();
  }
  // Restore = pick from the backup: list every round, preview read-only, merge only the selected ones.
  function restoreFrom(text) {
    var P = SG.parseBackup(text);
    if (P.error) { view.notice = { text: P.error, bad: true }; render(); return; }
    var bp = ''; try { bp = (JSON.parse(text) || {}).player || ''; } catch (e) {}
    if (bp) P.rounds.forEach(function (r) { if (!r.player) r.player = bp; }); // label rounds with the backup's player
    P.rounds.sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
    view.restore = { rounds: P.rounds, sel: {}, player: bp, courses: P.courses || [], bag: P.bag || null, wedges: P.wedges || null,
      practice: (P.practice || []).slice(), sgtests: P.sgtests || [], sim: P.sim || [] }; view.preview = null; view.screen = 'restorepick'; render(); window.scrollTo(0, 0);
  }
  function restorePractice(R, parts) {
    if (R.sim && R.sim.length) { var DM = DISP.mergeSessions(simSessions(), R.sim); if (DM.added) { localStorage.setItem(SIMK, JSON.stringify(DM.sessions)); parts.push(DM.added + ' sim session' + (DM.added === 1 ? '' : 's')); } } // v245
    if (R.sgtests && R.sgtests.length) { var TM = SGTEST.mergeTests(sgTests(), R.sgtests); if (TM.added) { localStorage.setItem(SGK, JSON.stringify(TM.tests)); parts.push(TM.added + ' short game test' + (TM.added === 1 ? '' : 's')); } } // v166
    if (!R.practice || !R.practice.length) return; var PM = MYGAME.mergePractice(practice(), R.practice); if (PM.added) { localStorage.setItem(PRK, JSON.stringify(PM.practice)); parts.push(PM.added + ' practice entr' + (PM.added === 1 ? 'y' : 'ies')); } } // v142
  function wedgesRestoreNote(w) {
    var n = WEDGES.filled(w), c = WEDGES.clockCells(w), lad = WEDGES.ladCells(w), bits = [];
    if (n) bits.push(n + ' yardage' + (n === 1 ? '' : 's'));
    if (c) bits.push(c + ' clock ' + (c === 1 ? 'carry' : 'carries'));
    if (lad) bits.push(lad + ' ladder ' + (lad === 1 ? 'carry' : 'carries'));
    return 'Wedge matrix' + (bits.length ? ' (' + bits.join(' · ') + ')' : '');
  }
  function restoreExtras(R, parts) {
    restorePractice(R, parts);
    if (R.courses && R.courses.length) { var CM = COURSES.mergeCourses(courses(), R.courses); saveCourses(CM.courses); if (CM.added || CM.updated) parts.push((CM.added + CM.updated) + ' course' + (CM.added + CM.updated === 1 ? '' : 's')); }
    if (R.bag) { var BM = BAG.mergeBag(bag(), R.bag); if (BM.changed) { localStorage.setItem(BGK, JSON.stringify(BM.bag)); parts.push('My Bag (' + BM.bag.clubs.length + ' clubs)'); } }
    if (R.wedges) { var WM = WEDGES.mergeWedges(wedges(), R.wedges); if (WM.changed) { localStorage.setItem(WGK, JSON.stringify(WM.wedges)); parts.push(wedgesRestoreNote(WM.wedges)); } }
  }
  function restoreState(r) { var cur = rounds.filter(function (x) { return x.id === r.id; })[0]; return !cur ? 'new' : JSON.stringify(cur) === JSON.stringify(r) ? 'same' : 'diff'; }
  function restorePickHTML() {
    var R = view.restore, L = R.rounds, nSel = L.filter(function (r) { return R.sel[r.id]; }).length;
    var o = '<div class="topbar"><button class="txt" data-act="rpcancel">‹ Cancel</button><div class="title"><b>Restore rounds</b><span>' + L.length + ' in backup' + (R.player ? ' · ' + esc(R.player) : '') + '</span></div><span style="width:70px"></span></div>' +
      '<p class="help muted">Tap a round to look at it. Tick the ones to bring onto this phone – nothing on the phone is deleted.</p>' +
      '<label class="rpall"><input type="checkbox" id="rpall" data-act="rpall"' + (nSel && nSel === L.length ? ' checked' : '') + '> Select all</label><div id="rplist">';
    L.forEach(function (r) {
      var S = SG.summarize(r, blOf(r)), st = restoreState(r);
      o += '<div class="rprow" data-id="' + esc(r.id) + '"><label class="rpchk"><input type="checkbox" data-act="rpsel" data-id="' + esc(r.id) + '"' + (R.sel[r.id] ? ' checked' : '') + ' aria-label="Select round ' + esc(new Date(r.date).toLocaleDateString()) + '"></label>' +
        '<button class="rpopen" data-act="rpview" data-id="' + esc(r.id) + '"><b>' + new Date(r.date).toLocaleDateString() + (r.course ? ' · ' + esc(r.course) : '') + '</b>' +
        '<span>' + (S.holesDone ? S.strokes + ' (' + toPar(S.toPar) + ')' : '–') + ' · ' + S.holesDone + '/' + r.holes.length + ' holes · <span class="' + sgCls(S.sgTotal) + '">SG ' + fmtSG(S.sgTotal) + '</span>' + (r.player ? ' · ' + esc(r.player) : '') + '</span>' +
        '<small class="rpst rp-' + st + '">' + (st === 'new' ? 'Not on this phone' : st === 'same' ? '✓ Already on this phone' : 'On this phone – different version') + '</small></button></div>';
    });
    var nc = (R.courses || []).length;
    if (nc) o += '<p class="help muted" id="rpcourses">⛳ ' + nc + ' saved course' + (nc === 1 ? '' : 's') + ' come along (new or newer ones only).</p>';
    var nb = R.bag && R.bag.clubs ? R.bag.clubs.length : 0;
    if (nb) o += '<p class="help muted" id="rpbag">🏌️ My Bag (' + nb + ' club' + (nb === 1 ? '' : 's') + ') comes along if this phone’s bag is empty or older.</p>';
    var nw = R.wedges ? WEDGES.count(R.wedges) : 0;
    if (nw) o += '<p class="help muted" id="rpwedges">🎯 ' + wedgesRestoreNote(R.wedges) + ' comes along if this phone’s chart is empty or older.</p>';
    var extra = [nc ? 'courses' : '', nb ? 'bag' : '', nw ? 'wedges' : ''].filter(Boolean);
    return o + '</div><button class="primary big" data-act="rpgo" id="rpgo"' + (nSel || extra.length ? '' : ' disabled') + '>' + (nSel || !extra.length ? 'Restore ' + nSel + ' selected' : extra.length === 1 && nb ? 'Restore my bag' : 'Restore ' + extra.join(' &amp; ')) + '</button>';
  }
  function previewOnly(el) { // read-only round preview: no editing, deleting or exporting
    var tb = el.querySelector('.topbar'); if (tb) tb.innerHTML = '<button class="txt" data-act="rpback">‹ Backup list</button><div class="title"><b>Preview (read-only)</b><span>' + new Date(view.preview.date).toLocaleDateString() + (view.preview.course ? ' · ' + esc(view.preview.course) : '') + '</span></div><span style="width:70px"></span>';
    [].slice.call(el.querySelectorAll('[data-act="goHole"]')).forEach(function (b) { b.removeAttribute('data-act'); b.disabled = true; b.classList.add('ro'); });
    [].slice.call(el.querySelectorAll('[data-act="pdf"],[data-act="csv"],[data-act="sendopen"],[data-act="backHole"],[data-act="delRound"],[data-act="history"],[data-act="home"],[data-act="about"],#pdfsheet')).forEach(function (b) { if (!b.closest('.maphead')) b.remove(); });
    [].slice.call(el.querySelectorAll('select, input')).forEach(function (x) { x.disabled = true; });
    [].slice.call(el.querySelectorAll('[data-act="mapscope"]')).forEach(function (x) { var g = x.closest('.seg') || x; g.remove(); });
    var lab = el.querySelector('.label'); if (lab) lab.textContent = 'Scorecard';
    if (!el.querySelector('#rpprevsel')) el.insertAdjacentHTML('beforeend', '<button class="primary big" id="rpprevsel" data-act="rpselone" data-id="' + esc(view.preview.id) + '">' + (view.restore.sel[view.preview.id] ? '✓ Selected – tap to unselect' : 'Select this round to restore') + '</button><button class="big" data-act="rpback">‹ Back to the backup list</button>');
  }
  function restoreSelected() {
    var R = view.restore, pick = R.rounds.filter(function (r) { return R.sel[r.id]; }), P = { rounds: pick };
    var conf = SG.conflictsOf(rounds, P.rounds), replace = false;
    if (conf.length) replace = confirm(conf.length + ' round' + (conf.length === 1 ? '' : 's') + ' in the backup ' + (conf.length === 1 ? 'is' : 'are') + ' different from the copy on this phone (' +
      conf.slice(0, 3).map(function (r) { return new Date(r.date).toLocaleDateString() + (r.course ? ' ' + r.course : ''); }).join(', ') + (conf.length > 3 ? ', …' : '') +
      ').\n\nOK = replace with the backup version\nCancel = keep the phone\'s version');
    var M = SG.mergeRounds(rounds, P.rounds, replace);
    localStorage.setItem(KEY, JSON.stringify(M.rounds)); rounds = load(); if (M.added || M.replaced) backupDirty(3000); // uploads only this player's rounds
    var parts = [M.added + ' added']; restorePractice(R, parts);
    if (R.courses && R.courses.length) { var CM = COURSES.mergeCourses(courses(), R.courses); saveCourses(CM.courses); if (CM.added || CM.updated) parts.push((CM.added + CM.updated) + ' course' + (CM.added + CM.updated === 1 ? '' : 's')); }
    if (R.bag) { var BM = BAG.mergeBag(bag(), R.bag); if (BM.changed) { localStorage.setItem(BGK, JSON.stringify(BM.bag)); parts.push('My Bag (' + BM.bag.clubs.length + ' clubs)'); } }
    if (R.wedges) { var WM = WEDGES.mergeWedges(wedges(), R.wedges); if (WM.changed) { localStorage.setItem(WGK, JSON.stringify(WM.wedges)); parts.push(wedgesRestoreNote(WM.wedges)); } }
    if (M.replaced) parts.push(M.replaced + ' replaced');
    if (M.kept) parts.push(M.kept + ' kept as on this phone');
    if (M.same) parts.push(M.same + ' already here');
    view.notice = { text: '✓ Restored from backup: ' + parts.join(', ') + '. You now have ' + savedRounds().length + ' round' + (savedRounds().length === 1 ? '' : 's') + '.' };
    view.restore = null; view.preview = null; view.screen = 'archive'; render(); window.scrollTo(0, 0);
  }
  // ---------- file backups; leftover OneDrive / Google Drive sign-in state is forgotten on this phone ----------
  var CFG = window.GOLF_CONFIG || {};
  function backupDirty(delay) { if (typeof syncDirty === 'function') syncDirty(); } // v212: also send to the coach
  // A phone that had OneDrive or Google Drive connected: quietly forget that old sign-in state ON THIS PHONE
  // (nothing in OneDrive or Google Drive itself is touched), and drop a leftover Microsoft sign-in return (#code=…) from the address bar.
  (function () {
    try { Object.keys(localStorage).forEach(function (k) { if (/^golfsg\.(onedrive|gdrive)\./.test(k) || /^msal\.|login\.windows\.net|login\.microsoftonline\.com/i.test(k)) localStorage.removeItem(k); }); } catch (e) {}
    try { if (/[#&](code|client_info)=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  })();
  function askName(msg) { view.screen = 'archive'; view.editName = true; view.needName = msg; render(); var i = document.getElementById('pname'); if (i) { i.scrollIntoView({ block: 'center' }); i.focus(); } }
  function setName(n) {
    n = String(n || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    if (!SG.slug(n)) { toast('Please enter a name (letters or numbers)'); return; }
    var old = playerName();
    if (old && old !== n && !confirm('Change player name from "' + old + '" to "' + n + '"?\n\nYour rounds are relabelled.')) return;
    var wasFirst = view.nameSheet === 'first';
    if (wasFirst && view.firstMode) setMode(n, view.firstMode); // v209: the first-launch choice
    if (wasFirst && view.firstTrack) { applyFirstTrack(n); view.tour = { i: 0, first: true }; } // v242: what to track, then the tour
    localStorage.setItem(PN, n); localStorage.setItem(NA, '1'); view.editName = false; view.needName = null; view.nameSheet = null; view.newPEdit = false;
    rounds.forEach(function (r) { if (!r.player || r.player === old) r.player = n; });
    if (old && old !== n) BASELINE.rename(localStorage, old, n); // v305
    save(); backupDirty(800);
    var code = String((document.getElementById('pcode') || {}).value || '').trim(); view.firstCode = null;
    if (code && syncOn()) { csAuto(code); return; } // v217: "Have a coach code?" on the first screen
    toast('Player name: ' + n); render();
  }
  function playerHTML() {
    var n = playerName();
    if (n && !view.editName) return '<div class="playerbox" id="playerbox"><span>Player: <b id="pnameshow">' + esc(n) + '</b></span><button class="txt" data-act="editname">Change</button></div>';
    return '<div class="playerbox edit" id="playerbox">' + (view.needName ? '<p class="notice bad" id="needname">' + esc(view.needName) + '</p>' : '') +
      '<label class="lbl" for="pname">Player name</label><div class="pnrow2"><input type="text" id="pname" value="' + esc(n) + '" placeholder="e.g. Scott" autocomplete="name" maxlength="40">' +
      '<button class="primary" data-act="setname">Save</button>' + (n ? '<button data-act="cancelname">Cancel</button>' : '') + '</div>' +
      '<div class="tiprow">' + tipBtn('nameinfo', 'i', 'About the player name') + tipLbl('nameinfo', 'About the player name') + '</div>' + tipText('nameinfo', 'Saved on this phone. It labels your rounds and names your backup files (golf-rounds-<i>name</i>.json).') + '</div>';
  }
  // First open on a new phone (no name, no rounds yet): ask who's playing once. 'Not now' doesn't ask again – the Player row in the New round sheet does it any time.
  function needFirstName() { return !playerName() && !localStorage.getItem(NA) && !rounds.length; }
  // v217 (Scott): the very first screen asks "I play" or "I coach" (only when coach sharing is switched on)
  var ROLE = 'golfsg.role.v1';
  function needRole() { var r = null; try { r = localStorage.getItem(ROLE); } catch (e) {} return !r && syncOn(); }
  function welcomeHTML() {
    var r = view.role || 'play';
    return '<div class="sheet-back"></div><div class="hsheet glass namesheet welcome" id="welcome" role="dialog" aria-modal="true" aria-labelledby="welh">' +
      '<div class="sheet-h" id="welh">Welcome to Strokewise</div><p class="namehelp">How will you use it?</p><div class="rolepick" role="radiogroup" aria-label="How will you use Strokewise">' +
      [['play', '⛳', 'I play', 'Track my rounds and practice'], ['coach', '📋', 'I coach', 'See my athletes’ rounds in one place']].map(function (x) {
        return '<button class="roleopt' + (r === x[0] ? ' on' : '') + '" id="role' + x[0] + '" data-act="rolepick" data-v="' + x[0] + '" role="radio" aria-checked="' + (r === x[0]) + '"><i aria-hidden="true">' + x[1] + '</i><span><b>' + x[2] + '</b><small>' + x[3] + '</small></span></button>'; }).join('') +
      '</div><button class="sheet-go" data-act="rolego" id="rolego">Continue</button><p class="namehelp modenote">Coach and play too? Pick I play – add coaching later in Settings.</p></div>';
  }
  // ---------- v305 (Scott): first-run setup, the baseline profile, and the player's account ----------
  // New phone (no name, no rounds): the setup screens (setup.js) instead of the old Welcome → How you track → Who's playing sheets.
  function needSetup() { var r = null; try { r = localStorage.getItem(ROLE); } catch (e) {} return needFirstName() && !localStorage.getItem(SETUP_KEY) && r !== 'coach' && !CO.view; }
  function setupCoach() { try { localStorage.setItem(ROLE, 'coach'); localStorage.setItem(NA, '1'); localStorage.setItem(SETUP_KEY, 'coach'); } catch (e) {}
    view.coFirst = true; view.screen = 'archive'; view.co = { tab: 'up' }; render(); setTimeout(function () { var i = document.getElementById('coname'); if (i) i.focus(); }, 60); }
  // the plan screen: what the practice plan looks like from these answers (nothing saved yet)
  function setupPlan(A) {
    var rec = BASELINE.make(A), bl = myBench(A.name || playerName()), wk = rec.practice.hours > 0 ? Math.max(30, Math.round(rec.practice.hours * 60)) : 120;
    var P = PLAN.build({ rounds: [], logs: [], SG: SG, MYGAME: MYGAME, bl: bl, test: null, trends: null, now: Date.now(), tour: null, typical: { weekMin: wk }, baseline: { sg: BASELINE.sgBySpoke(rec, bl), share: BASELINE.planShare(0) } });
    var groups = PLAN.GROUPS.map(function (g) { var m = g[2].reduce(function (t, k) { return t + (P.weekMin[k] || 0); }, 0); return { name: g[1], min: m, txt: MYGAME.hm(Math.max(5, Math.round(m / 5) * 5)) }; });
    var have = rec.practice.areas, PR = BASELINE.PRACTICE, missing = PR.filter(function (p) { return have.length && have.indexOf(p.k) < 0; }).map(function (p) { return p.name.toLowerCase(); });
    var why = [BASELINE.hcpOf(rec) != null ? 'a ' + BASELINE.hcpText(BASELINE.hcpOf(rec)) + ' handicap' : 'no handicap yet', rec.practice.hours > 0 ? MYGAME.hm(wk) + ' a week' : 'a starter 2 hours a week'].join(' and ');
    return { week: MYGAME.hm(wk), why: why, groups: groups, items: (P.items || []).slice(0, 3).map(function (x) { var f = String(x.focus || '').split(' – '); return { name: x.name, focus: f.length > 1 ? f.slice(1).join(' – ') : f[0] !== x.name ? f[0] : '', txt: MYGAME.hm(x.min) }; }),
      added: missing.length ? 'New for you: ' + missing.join(', ') + ' – a little of everything keeps the whole game moving.' : '' };
  }
  // save everything from the setup; → the "Building your profile" steps
  function setupFinish(A) {
    var n = String(A.name || '').trim().replace(/\s+/g, ' ').slice(0, 40) || 'Me', rec = BASELINE.make(A);
    localStorage.setItem(PN, n); localStorage.setItem(NA, '1'); try { localStorage.setItem(ROLE, 'play'); localStorage.setItem(TRACK_ASKED, '1'); localStorage.setItem(SETUP_KEY, rec.date); } catch (e) {}
    setTrack(n, A.track === 'score' ? 'score' : 'shots'); setMode(n, A.track === 'full' ? 'full' : 'stats');
    rounds.forEach(function (r) { if (!r.player) r.player = n; }); save();
    BASELINE.put(localStorage, n, rec);
    if (rec.practice.hours > 0) setTypical(n, { weekMin: Math.round(rec.practice.hours * 60), split: typSplit(rec), roundsMonth: null, set: localDayISO(), from: 'setup' }); // v307 + split
    if (A.bag.length) bagSetCarries(A.bag, true);
    var M = syncOn() && SYNCX.me && SYNCX.me(); if (M && !samePlayer(M.player, n)) SYNCX.setPlayer(M.player, n);
    view.setupCode = A.code ? String(A.code).trim() : null; backupDirty(800);
    return BASELINE.buildSteps(rec, { plan: A.track === 'full' });
  }
  // carries from the setup into My Bag: a club already there keeps its make, model and loft (only the distances change); new clubs are added
  function bagSetCarries(list, quiet) { var B = bag(), add = [];
    list.forEach(function (c) { var hit = B.clubs.filter(function (x) { return x.code.toLowerCase() === String(c.code).toLowerCase(); })[0];
      if (hit) { hit.carry = c.carry; if (c.total) hit.total = c.total; else delete hit.total; } else { var o = { code: c.code, cat: c.cat || 'ir', carry: c.carry }; if (c.total) o.total = c.total; add.push(o); } });
    if (add.length) B = BAG.addClubs(B, add).bag; saveBag(B, quiet); }
  function setupDone() { view.setup = null; view.screen = 'home'; view.hmenu = null; render(); window.scrollTo(0, 0);
    var code = view.setupCode; view.setupCode = null; if (code && syncOn()) { csAuto(code); return; }
    setTimeout(function () { if (view.screen === 'home' && !view.setup) { view.tour = { i: 0, first: true }; render(); } }, 900); } // then the short tour, over Home
  // Settings › Your baseline › Update: one screen; a new dated record (the first one is kept)
  function setupUpdate(A, step) {
    var who = playerName(), patch = step === 'you' ? { hcp: A.hcp, noHcp: A.noHcp, score: A.score } : step === 'practice' ? { sessions: A.sessions, hours: A.hours, areas: A.areas } : { bag: A.bag };
    if (step === 'bag') bagSetCarries(A.bag);
    var B2 = BASELINE.update(localStorage, who, patch);
    if (step === 'practice' && A.hours > 0) setTypical(who, { weekMin: Math.round(A.hours * 60), split: typSplit(B2.cur), roundsMonth: (typicalOf(who) || {}).roundsMonth || null, set: localDayISO(), from: 'setup' }); // v307 + split
    backupDirty(800); view.screen = 'archive'; toast('Baseline updated – your first one is kept for comparison'); render();
  }
  function baselineCardHTML() {
    var who = playerName(), B = who && BASELINE.of(localStorage, who); if (!who) return '';
    if (!B || !B.cur) return '<div class="card frost cshare blcard" id="blcard"><p class="csp"><b>Your baseline</b></p><p class="csmuted">Handicap, practice and My Bag – a starting point for Trends and your practice plan.</p><button class="cspri" data-act="bledit" data-v="you" id="blset">Set up your baseline</button></div>';
    var d = function (r) { return new Date(r.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); }, C = BASELINE.compare(B.first, B.cur);
    return '<div class="card frost cshare blcard" id="blcard"><div class="blh"><b>Your baseline</b><span>' + esc(d(B.cur)) + '</span></div><dl class="bldl">' + BASELINE.describe(B.cur).map(function (x) { return '<div><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd></div>'; }).join('') + '</dl>' +
      '<p class="csmuted blupd">Update</p><div class="csrow blbtns"><button class="cssec" data-act="bledit" data-v="you" id="bledhcp">Handicap</button><button class="cssec" data-act="bledit" data-v="practice" id="bledpr">Practice</button><button class="cssec" data-act="bledit" data-v="bag" id="bledbag">My Bag</button></div>' +
      (B.first.id !== B.cur.id ? '<details class="blcmp" id="blcmp"><summary>Since your first baseline (' + esc(d(B.first)) + ')</summary>' + (C.length ? '<ul>' + C.map(function (c) { return '<li class="' + (c.better ? 'up' : 'down') + '"><span>' + esc(c.label) + '</span><b>' + esc(c.from) + ' → ' + esc(c.to) + '</b></li>'; }).join('') + '</ul>' : '<p class="csmuted">No changes yet.</p>') + '</details>' : '') + '</div>';
  }
  // ---- account: Sign in with Apple (iPhone app), sign out, Delete account ----
  // Google is never offered without Apple (App Store rule 4.8); for now only Apple is wired up (native/strokewise-watch-plugin: appleSignIn).
  var AUTHX = {
    apple: function () { return !!(window.STROKEWISE_AUTH && window.STROKEWISE_AUTH.apple) && syncOn(); },
    google: function () { return false; },
    rawNonce: function () { var c = window.crypto, b = new Uint8Array(24), o = ''; c.getRandomValues(b); for (var i = 0; i < b.length; i++) o += ('0' + b[i].toString(16)).slice(-2); return o; },
    sha256: function (s) { return window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (h) { return [].map.call(new Uint8Array(h), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }); },
    credential: function () { var raw = AUTHX.rawNonce(); return AUTHX.sha256(raw).then(function (h) { return window.STROKEWISE_AUTH.apple({ nonce: h }); }).then(function (c) {
      if (!c || !c.idToken) { var e = new Error('cancelled'); e.code = 'cancel'; throw e; } c.rawNonce = raw; return c; }, function (e) { var m = String(e && (e.message || e.code) || ''); if (/cancel|1001/i.test(m)) { var x = new Error('cancelled'); x.code = 'cancel'; throw x; } throw e; }); }
  };
  function accountSignIn(pr) {
    if (pr !== 'apple' || !AUTHX.apple()) return Promise.reject(new Error('Sign in isn\'t available here.'));
    return AUTHX.credential().then(function (c) { var nm = [c.givenName, c.familyName].filter(Boolean).join(' '), who = playerName() || (view.setup && String(view.setup.ans.name || '').trim()) || nm || 'Me';
      return SYNCX.signInApple(who, { idToken: c.idToken, rawNonce: c.rawNonce, email: c.email || '', name: nm }).then(function (r) {
        // an account with rounds already (a new iPhone): put them back
        if (!r.isNew) SYNCX.pull().then(function (D) { if (D) accountRestore(D); }, function () {});
        syncDirty(800); return { name: nm, email: r.email }; }); },
      function (e) { if (e && e.code === 'cancel') throw e; throw new Error('Couldn\'t sign in with Apple. Try again, or carry on without an account.'); });
  }
  function accountRestore(D) {
    var parts = [], M = SG.mergeRounds(rounds, D.rounds || [], false);
    if (M.added) { localStorage.setItem(KEY, JSON.stringify(M.rounds)); rounds = load(); parts.push(M.added + ' round' + (M.added === 1 ? '' : 's')); }
    restorePractice({ practice: D.practice, sgtests: D.tests, sim: D.sim }, parts);
    var P = D.profile || {}, who = playerName(); if (who && P.baseline && P.baseline.cur && !BASELINE.current(localStorage, who)) { BASELINE.put(localStorage, who, P.baseline.first); if (P.baseline.cur.id !== P.baseline.first.id) BASELINE.put(localStorage, who, P.baseline.cur); parts.push('your baseline'); }
    if (parts.length) { toast('Back from your account: ' + parts.join(', ')); render(); }
  }
  function accountCardHTML() {
    if (!syncOn() || CO.view || !playerName()) return ''; var M = SYNCX.me(), A = view.acct || {};
    if (!M && !AUTHX.apple()) return '';
    var h = '<h2>Account</h2><div class="card frost cshare acctcard" id="acctcard">';
    if (!M) return h + '<p class="csp">Optional. Sign in to keep your rounds, tests and practice safe and pick them up on a new iPhone.</p>' + (A.err ? '<p class="notice bad">' + esc(A.err) + '</p>' : '') +
      '<button class="suapple acctapple" data-act="acctin" id="acctin"' + (A.busy ? ' disabled' : '') + '>Continue with Apple</button></div>';
    h += '<p class="csp" id="acctwho">Signed in with Apple</p><p class="csmuted">' + (M.email ? esc(M.email) + ' · ' : '') + 'your rounds, tests and practice are backed up to your account.</p>';
    if (A.del) return h + '<div class="acctdel" id="acctdelask" role="alertdialog" aria-labelledby="acctdelh"><p class="csp" id="acctdelh"><b>Delete your account?</b></p><p class="csmuted">This deletes your account and everything saved to it, signs Strokewise out of your Apple ID, and erases this player\'s rounds, tests, practice and baseline from this iPhone. It can\'t be undone.</p>' +
      (A.err ? '<p class="notice bad" id="acctdelerr">' + esc(A.err) + '</p>' : '') + '<div class="csrow"><button class="cswarn" data-act="acctdelyes" id="acctdelyes"' + (A.busy ? ' disabled' : '') + '>' + (A.busy ? 'Deleting…' : 'Delete account') + '</button><button class="cssec" data-act="acctdelno">Cancel</button></div></div></div>';
    return h + '<div class="csrow"><button class="txt cslink" data-act="acctout" id="acctout">Sign out</button><button class="txt cslink acctdellink" data-act="acctdel" id="acctdel">Delete account</button></div></div>';
  }
  // erase this player's data on this phone (after the account is gone)
  function eraseLocalPlayer(who) {
    rounds = rounds.filter(function (r) { return !samePlayer(r.player || who, who); }); localStorage.setItem(KEY, JSON.stringify(rounds)); localStorage.removeItem(CUR);
    try { localStorage.setItem(PRK, JSON.stringify(practice().filter(function (e) { return !samePlayer(e.player || who, who); }))); localStorage.setItem(SGK, JSON.stringify(sgTests().filter(function (t) { return !samePlayer(t.player || who, who); }))); } catch (e) {}
    BASELINE.remove(localStorage, who); [TYP_KEY, MODE_KEY, TRACK_KEY].forEach(function (k) { try { var o = JSON.parse(localStorage.getItem(k) || '{}'); delete o[String(who).toLowerCase()]; localStorage.setItem(k, JSON.stringify(o)); } catch (e) {} });
    [PN, NA, SETUP_KEY, ROLE, TRACK_ASKED].forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
  }
  function acctAct(act, v) {
    if (!/^acct/.test(act)) return false; var A = view.acct = view.acct || {};
    if (act === 'acctin') { A.busy = true; A.err = null; render(); accountSignIn('apple').then(function () { view.acct = { }; toast('Signed in – your rounds are backed up'); render(); }, function (e) { view.acct = { err: e && e.code === 'cancel' ? null : e.message }; render(); }); return true; }
    if (act === 'acctout') { if (!confirm('Sign out? This iPhone stops backing up to your account. Nothing is deleted.')) return true; SYNCX.signOut(); view.acct = {}; toast('Signed out'); render(); return true; }
    if (act === 'acctdel') { view.acct = { del: true }; render(); return true; }
    if (act === 'acctdelno') { view.acct = {}; render(); return true; }
    if (act === 'acctdelyes') { var M = SYNCX.me(), who = playerName(); A.busy = true; A.err = null; render();
      // Apple: a fresh authorization code to revoke the token (Apple requires the revoke when an account is deleted)
      var code = M && M.provider === 'apple' && AUTHX.apple() ? AUTHX.credential().then(function (c) { return c.code || c.authorizationCode; }) : Promise.resolve(null);
      code.then(function (c) { if (M && M.provider === 'apple' && !c) throw new Error('Apple didn\'t confirm – try again.'); return SYNCX.deleteAccount(c, { iosBundle: window.STROKEWISE_AUTH && window.STROKEWISE_AUTH.bundleId }); })
        .then(function (r) { eraseLocalPlayer(who); view.acct = null; view.setup = null; view.screen = 'home';
          // v308: Apple refused the revoke – the account is gone; tell the player how to remove Strokewise from their Apple ID themselves
          if (r && r.revoked === false) alert('Account deleted. To also remove Strokewise from your Apple ID, open Settings › your name › Sign in with Apple › Strokewise › Stop Using.'); else toast('Account deleted'); render(); window.scrollTo(0, 0); },
          function (e) { view.acct = { del: true, err: e && e.code === 'cancel' ? 'Cancelled – nothing was deleted.' : e && e.code === 'offline' ? 'No connection – nothing was deleted. Try again when you\'re online.' : (e && e.message && e.message.length < 140 ? e.message : 'Couldn\'t delete the account – try again.') }; render(); });
      return true; }
    if (act === 'acctclose') { view.acct = null; render(); return true; }
    return false;
  }
  // open the share sheet for a team code and look the coach up straight away
  function csAuto(code) { view.screen = 'archive'; view.cs = { step: 'code', code: code, busy: true }; render(); window.scrollTo(0, 0);
    SYNCX.lookup(playerName(), code).then(function (T) { view.cs = { step: 'confirm', T: T }; render(); }, function (e) { view.cs = { step: 'code', code: code, err: authMsg(e) }; render(); }); }
  function nameSheetHTML() {
    var n = playerName(), first = view.nameSheet !== 'change';
    if (first && needRole()) return welcomeHTML();
    if (first && needTrack()) return trackPickHTML(); // v242
    return '<div class="sheet-back"' + (first ? '' : ' data-act="namecancel"') + '></div><div class="hsheet glass namesheet" id="namesheet" role="dialog" aria-modal="true" aria-labelledby="namesh">' +
      '<div class="sheet-h" id="namesh">' + (first ? 'Who’s playing?' : 'Player') + '</div>' +
      '<p class="namehelp" id="namehelp">' + (first ? 'Enter the golfer’s name. It goes on each round, the reports and the live scorecard.' : 'The golfer using this phone. It goes on each round, the reports and the live scorecard.') + '</p>' +
      '<input type="text" id="pname" value="' + esc(n) + '" placeholder="Golfer’s name" autocomplete="name" maxlength="40" aria-label="Golfer’s name">' +
      (first && !view.firstTrack ? '<p class="namehelp modeq" id="modeq">How do you want to use Strokewise?</p><div class="modepick" id="modepick">' + modeSwitchesHTML(view.firstMode || 'full', 'first', 'first') +
        '</div><p class="namehelp modenote">You can change these any time in Settings.</p>' : '') +
      (first && view.firstTrack ? '<p class="namehelp modenote" id="trackline">Tracking: <b>' + esc(TRACKS.filter(function (t) { return t[0] === view.firstTrack; })[0][2]) + '</b> · change any time in Settings.</p>' : '') +
      (first && syncOn() ? '<label class="namehelp modeq" for="pcode">Have a coach code? <span>(optional)</span></label><input type="text" id="pcode" class="cscode" value="' + esc(view.firstCode || '') + '" placeholder="ABC-123" autocapitalize="characters" autocomplete="off" maxlength="8" aria-label="Coach code (optional)">' : '') +
      '<button class="sheet-go" data-act="setname">Save</button>' +
      '<button class="sheet-item muted" data-act="' + (first ? 'nameskip' : 'namecancel') + '">' + (first ? 'Not now' : 'Cancel') + '</button></div>';
  }
  // v89: Player row in the New round sheet (under Course + benchmark). One name per phone; Change edits inline, setName confirms a change.
  // v162 (Scott): every round is a Practice or a Tournament round – My Game counts and compares them
  var PLAYK = 'golfsg.play.v1';
  function lastPlay() { try { var v = localStorage.getItem(PLAYK); return v === 'tournament' ? v : 'practice'; } catch (e) { return 'practice'; } }
  function playPickHTML(act, cur, label, id) {
    return '<div class="playpick" id="' + (id || act) + '" role="group" aria-label="' + esc(label) + '"><span class="lbl">' + esc(label) + '</span><div class="playseg">' +
      MYGAME.PLAY_KINDS.map(function (K) { var on = cur === K.k; return '<button type="button" class="' + (on ? 'sel' : '') + '" data-act="' + act + '" data-v="' + K.k + '" aria-pressed="' + on + '">' + (K.k === 'tournament' ? '🏆 ' : '⛳ ') + K.short + '</button>'; }).join('') + '</div></div>';
  }
  function newPlayerHTML() {
    var n = playerName();
    if (!view.newPEdit) return '<span class="lbl" id="nplbl">Player</span>' + (n
      ? '<div class="nplayer" id="nplayer"><b id="npname">' + esc(n) + '</b><button type="button" class="nedit" data-act="npedit" aria-label="Change player name">Change</button></div>'
      : '<button type="button" class="nplayer npadd" id="nplayer" data-act="npedit">+ Add golfer’s name</button>');
    return '<label class="lbl" for="pname" id="nplbl">Player</label><div class="npedit" id="npeditrow"><input type="text" id="pname" value="' + esc(n) + '" placeholder="Golfer’s name" autocomplete="name" maxlength="40">' +
      '<button type="button" class="npsave" data-act="setname">Save</button><button type="button" class="nedit" data-act="npcancel">Cancel</button></div>';
  }
  function homeHTML() {
    var cur = rounds.filter(function (r) { return r.id === localStorage.getItem(CUR); })[0];
    if (!view.nameSheet && needFirstName()) { view.nameSheet = 'first'; view.hmenu = null; }
    var h = '<div class="home" id="home"><div class="home-bg" aria-hidden="true"></div><div class="home-fade" aria-hidden="true"></div>' +
      '<h1 class="home-title">Strokewise</h1>' +
      '<button class="glass plusbtn navbtn' + benchBang() + '" id="navbtn" data-act="hnav" aria-label="Menu: rounds, stats, my game, my bag, settings or help" aria-expanded="' + (view.hmenu === 'nav') + '">' + ICON_MENU + '</button>' +
''; // v89: no Player row on Home (kept clean) – it lives in the New round sheet
    var bot = '';
    if (!view.nameSheet && !view.hmenu) bot += backupReminderHTML('home');
    if (!cur) bot += homeCardHTML(); // v200: the "next thing" card (rotates); a round in progress pins Resume instead
    if (cur) { var S = SG.summarize(cur); bot += '<button class="glass pill" id="resumepill" data-act="resume">Resume round<small>' + (cur.course ? esc(cur.course) + ' · ' : '') + S.holesDone + ' holes done</small></button>';
      // v199 (Scott): an empty round in progress could only be removed from inside it – discard it right here
      if (SG.roundEmpty(cur)) bot += '<button class="txt resumex" id="resumex" data-act="discard" data-id="' + esc(cur.id) + '">Discard this empty round</button>'; }
    // v102: no Archive pill – that page is Settings in the + menu
    h += '<div class="home-bottom">' + bot + '</div><div class="appver homever" id="homever" aria-label="App version">' + esc(APP_VER) + '</div>';
    if (view.nameSheet) h += nameSheetHTML();
    else if (view.hmenu) {
      h += '<div class="sheet-back" data-act="menuclose"></div><div class="hsheet glass' + (view.hmenu === 'nav' ? ' navsheet" id="navmenu"' : '" id="plusmenu"') + ' role="menu">';
      if (view.hmenu === 'new') h += '<div class="sheet-h">New round</div>' + newCourseHTML() +
        playPickHTML('newplay', view.newPlay || lastPlay(), 'This round is') + '<label class="lbl" for="newbl">Compare my shots against</label>' + blSelect('newbl', view.newBl || myBench(playerName())) + newPlayerHTML() +
        '<button class="sheet-go" data-act="new">Start round</button><button class="sheet-item muted" data-act="plus">Back</button>';
      else if (view.hmenu === 'nav') h += (coachOn() ? '<button class="sheet-item" role="menuitem" data-act="athletes" id="navathletes">Athletes</button>' : '') + '<button class="sheet-item" role="menuitem" data-act="history">Rounds</button><button class="sheet-item" role="menuitem" data-act="stats">Stats</button><button class="sheet-item' + benchBang() + '" role="menuitem" data-act="mygame">My Game</button><button class="sheet-item" role="menuitem" data-act="bag">My Bag</button><button class="sheet-item" role="menuitem" data-act="archive">Settings</button><button class="sheet-item" role="menuitem" data-act="help">Help</button>';
      else h += '<button class="sheet-item" role="menuitem" data-act="newform">New round</button><button class="sheet-item" role="menuitem" data-act="prlog">Log practice</button><button class="sheet-item" role="menuitem" data-act="sgtopen">Short game test</button>' + (CO.view ? '' : '<button class="sheet-item" role="menuitem" data-act="dspadd">Add sim shots</button>');
      h += '</div>';
    }
    return h + '</div>';
  }
  // ---------- v141 My Game (mygame.js): the six-spoke shape of a golfer's game, by time frame ----------
  // a player's finished rounds (all holes done, not the round in progress) – the same test Stats uses
  function finishedRoundsOf(who) {
    var cur = localStorage.getItem(CUR);
    return savedRounds().filter(function (r) { return samePlayer(r.player || playerName(), who); }).filter(function (r) {
      var S = SG.summarize(r); return S.holesDone === r.holes.length && r.holes.length > 0 && r.id !== cur; });
  }
  function mgPlayers() { if (typeof CO !== 'undefined' && CO && CO.view && CO.ctx) return [CO.ctx.name]; var o = {}; savedRounds().forEach(function (r) { var n = r.player || playerName(); if (n) o[n] = 1; }); if (playerName()) o[playerName()] = 1; return Object.keys(o).sort(); }
  function mgWho() { var names = mgPlayers(); if (!view.mgPlayer || names.indexOf(view.mgPlayer) < 0) view.mgPlayer = playerName() || names[0] || ''; return view.mgPlayer; }
  // v288 (Scott): My Game › Choose – one round (its own SG spider), a tournament's rounds (tap the event) or any set, like Stats › Choose rounds
  function mgPickOf(list) { var pk = view.mgPick || {}, ok = {}, any = false; list.forEach(function (r) { if (pk[r.id]) { ok[r.id] = true; any = true; } });
    if (!any && list.length) { var nw = list.slice().sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); })[0]; ok[nw.id] = true; view.mgPick = { }; view.mgPick[nw.id] = true; } // none yet → the newest round
    return ok; }
  function mgPickName(list) { var L = list.filter(function (r) { return (view.mgPick || {})[r.id]; }).sort(function (a, b) { return String(a.date || '').localeCompare(String(b.date || '')); });
    if (!L.length) return null; var cs = L.map(function (r) { return r.course || 'Round'; }).filter(function (c, i, a) { return a.indexOf(c) === i; });
    if (L.length === 1) return (L[0].course || 'Round') + ' · ' + stDate(L[0].date, true);
    return cs.length === 1 ? cs[0] + ' · ' + stDate(L[0].date, true) + '–' + stDate(L[L.length - 1].date, true) : 'Chosen rounds'; }
  function mgPickRows(who) { return finishedRoundsOf(who).slice().sort(function (a, b) { return String(a.date || '').localeCompare(String(b.date || '')); }).map(function (r) {
    var S = SG.summarize(r); return { id: r.id, course: r.course || 'Round', date: r.date, holes: r.holes.length, score: S.strokes, toPar: S.toPar, tour: MYGAME.playOf(r) === 'tournament' }; }); }
  function mgPickHTML(who, P) {
    var rows = mgPickRows(who), G = stEvents(rows), pk = view.mgPick || {}, n = rows.filter(function (p) { return pk[p.id]; }).length;
    if (!view.mgPickOpen) return '<div class="mgpicksum" id="mgpicksum"><span>' + esc(P.name) + '</span><button class="txt" data-act="mgpickopen" id="mgpickchange">Change</button></div>';
    var h = '<div class="stpickbox mgpickbox glass" id="mgpickbox"><p class="stnote">Tap one round for its own spider chart' + (G.length ? ', or a tournament for its rounds together' : '') + '. Tick more to add them.</p>';
    if (G.length) h += '<div class="stevents" id="mgevents">' + G.map(function (g) { var on = g.ids.length === n && g.ids.every(function (id) { return pk[id]; });
      return '<button class="stevent' + (on ? ' sel' : '') + '" data-act="mgpickev" data-v="' + esc(g.ids.join(',')) + '" aria-pressed="' + on + '"><b>' + esc(g.course) + '</b><span>' + esc(g.when) + ' · ' + g.ids.length + ' rounds · ' + g.holes + ' holes</span></button>'; }).join('') + '</div>';
    h += '<div class="strounds stpicklist mgpicklist" id="mgpicklist" role="group" aria-label="Choose rounds">' + rows.slice().reverse().map(function (p) { var on = !!pk[p.id];
      return '<button class="stri stpk' + (on ? ' sel' : '') + '" role="checkbox" aria-checked="' + on + '" data-act="mgpick" data-id="' + esc(p.id) + '"><i class="stck" aria-hidden="true"></i><span class="strd">' + esc(stDate(p.date)) +
        '</span><span class="strc">' + (p.tour ? '🏆 ' : '') + esc(p.course) + (p.holes !== 18 ? ' <small>· ' + p.holes + ' holes</small>' : '') + '</span><span class="strs">' + p.score + ' <small>(' + toPar(p.toPar) + ')</small></span></button>'; }).join('') + '</div>' +
      '<div class="mgpickfoot"><span>' + esc(P.name) + '</span><button class="primary" data-act="mgpickdone" id="mgpickdone">Done</button></div></div>';
    return h;
  }
  function mgData(who, periodId) {
    var list = finishedRoundsOf(who), newest = list.slice().sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); })[0];
    var bl = myBench(who); // v177: the player's benchmark (was: this page's pick, else the newest round's)
    var pid = periodId || view.mgPeriod || '3m', per = /^r\d$/.test(pid) ? MYGAME.roundPeriod(+pid.slice(1), list) : pid; // v176: last 2 / 3 / 4 rounds
    if (pid === 'pick') per = MYGAME.pickPeriod(mgPickOf(list), list, mgPickName(list)); // v288: rounds you choose
    var D = MYGAME.build(list, SG, { period: per, baseline: bl, baselineName: SG.baseline(bl).name });
    // v307 (Scott): the setup baseline as a "starting point" shape until real rounds take over (gone by round 6, like Trends)
    var bs = baselineRec(who), n = list.filter(function (r) { return !r.scoreOnly; }).length;
    D.start = bs ? MYGAME.startShape(BASELINE.sgBySpoke(bs, bl), BASELINE.weight(n) / BASELINE.CFG.W0) : null;
    if (D.start && !D.cur.spokes.some(function (s) { return s.solid; })) {
      D.headline = 'Your starting point';
      D.lede = 'Estimated from ' + (bs.hcp != null ? 'a ' + BASELINE.hcpText(bs.hcp) + ' handicap' : 'a usual score of ' + bs.score) + ' – the dashed gold shape. ' +
        (n ? 'Your rounds take over as each skill fills in.' : 'Play a round to see how it compares.'); }
    return D;
  }
  // v200 (Scott): Home's card is "the next thing" – only the messages that apply, one at a time, about 7 s each. Touching the
  // card pauses it (long enough to tap Log practice), swiping moves it, dots show how many. Reduced motion: no auto-advance.
  var HC_MS = 7000, HC_PAUSE = 15000;
  function homeMsgs(who) {
    var pr = practiceOn(who), M = [], now = Date.now(), DAY = 864e5, fin = finishedRoundsOf(who).slice().sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
    var D = null; try { if (fin.length || practiceOf(who).length) D = mgData(who); } catch (e) {}
    // 1. a round just played (today or the last 3 days)
    var last = fin[0];
    if (last && now - Date.parse(last.date) < 3 * DAY) { var S = SG.summarize(last), D1 = null; try { D1 = mgData(who, 'r1'); } catch (e) {}
      M.push({ k: 'round', kick: 'Last round', title: (S.holesDone === 18 || (S.holesDone === 9 && last.holes.length === 9) ? S.strokes + (S.holesDone === 9 ? ' (9) at ' : ' at ') : '') + (last.course || 'your last round'), sub: D1 && D1.headline !== 'Still learning your game' ? D1.headline : 'See how it went, shot by shot',
        btn: ['See round', 'open', last.id] }); }
    // 2. what costs (or gains) the most → practice it
    if (D && D.headline && D.headline !== 'Still learning your game') M.push({ k: 'game', kick: 'My Game · ' + D.period.name.toLowerCase(), title: D.headline, sub: D.lede || '', btn: pr ? ['Log practice', 'prlog'] : ['See My Game', 'mygame'], tap: 'mygame' });
    // 3. Trends – the countdown, or the forecast once it's there
    if (fin.length) { var td = null; try { td = trendsData(who); } catch (e) {} var T = td && td.total;
      if (T && T.ok) { // v201 (Scott): plain words – holding steady, improving or slipping, from where you are now
        var end = new Date(td.now + TRENDS.CFG.ahead * 7 * DAY).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
        var fc = T.fc[T.fc.length - 1], nowS = T.formScore, d = fc - nowS, ttl;
        if (nowS == null || Math.abs(d) < 0.75) ttl = 'Holding steady around ' + Math.round(nowS != null ? nowS : fc);
        // no "up" / "down" (Scott): a lower score is better play, so say improving / slipping
        else if (d < 0) ttl = 'Improving – about ' + Math.round(fc) + ' by ' + end + ', from ' + Math.round(nowS) + ' now';
        else ttl = 'Slipping a little – about ' + Math.round(fc) + ' by ' + end + ', from ' + Math.round(nowS) + ' now';
        M.push({ k: 'trends', kick: 'Trends', title: ttl, sub: 'Where you\'re heading over the next ' + TRENDS.CFG.ahead + ' weeks', btn: ['See Trends', 'gotrends'] }); }
      else if (T && T.reason === 'not enough rounds') { var left = Math.max(1, Math.ceil(T.need - (T.rounds || 0)));
        M.push({ k: 'trends', kick: 'Trends', title: left === 1 ? '1 more round until your Trends line' : left + ' more rounds until your Trends line', sub: (function () { var ty = typicalOf(who), r = ty && ty.roundsMonth; if (!r) return pr ? 'Trends learn how your practice turns into strokes' : 'Every round sharpens it'; var wk = Math.max(1, Math.ceil(left / (r / 4.33))); return 'About ' + (wk === 1 ? 'a week' : wk + ' weeks') + ' at your usual ' + r + ' round' + (r === 1 ? '' : 's') + ' a month'; })() /* v205: the pace, from "your typical week" */, btn: ['See Trends', 'gotrends'] }); }
    }
    // 3b. v201 (Scott): an area that's slipping (not an expected dip after a lesson, not an early guess) – "keep an eye on chipping"
    if (fin.length) { var tdw = null; try { tdw = td || trendsData(who); } catch (e) {}
      var watch = tdw && tdw.areas.filter(function (A) { return A.ok && A.heading; })[0];
      if (watch) M.push(pr && recsOn(who) ? { k: 'watch', kick: 'Trends', title: 'Keep an eye on ' + watch.name.toLowerCase(), sub: 'It\'s slipping – a little practice there would help', btn: ['Log practice', 'prlog'] } :
        { k: 'watch', kick: 'Trends', title: watch.name + ' is slipping a little', sub: 'Trends sees it in your recent rounds', btn: ['See Trends', 'gotrends'] }); }
    // 4. the short game test – never taken, or due (4+ weeks)
    if (!pr) { // v209: just stats – no practice or test nudges; fun facts from your own rounds instead (after the round and Trends, before the rest)
      var F = []; try { F = FUN.facts({ rounds: fin, SG: SG, PLAN: PLAN, MYGAME: MYGAME, bl: myBench(who), blName: SG.baseline(myBench(who)).name, now: now }); } catch (e) {}
      var head = M.filter(function (m) { return m.k === 'round' || m.k === 'trends'; }), tail = M.filter(function (m) { return m.k !== 'round' && m.k !== 'trends'; });
      M = head.concat(F, tail);
      if (!M.length && D) M.push({ k: 'game', kick: 'My Game', title: D.headline, sub: D.lede || '', btn: ['Open My Game', 'mygame'], tap: 'mygame' });
      return M.slice(0, 8); }
    var tests = sgTestsOf(who).filter(function (t) { return t.done; }).sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); }), lt = tests[0];
    if (fin.length && !lt) M.push({ k: 'test', kick: 'Short game test', title: 'See where your short game stands', sub: 'About 30 minutes on the practice green', btn: ['Start test', 'sgtopen'] });
    else if (lt) { // v200 (Scott): always say when the last one was and when the next is due (monthly)
      var ld = Date.parse(lt.date), ldTxt = new Date(ld).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), dueIn = Math.ceil((ld + 28 * DAY - now) / DAY);
      if (dueIn <= 0) { var wk = Math.floor((now - ld) / (7 * DAY)); M.push({ k: 'test', kick: 'Short game test', title: 'Your monthly test is due', sub: 'Last one ' + ldTxt + ' – ' + wk + ' weeks ago', btn: ['Start test', 'sgtopen'] }); }
      else M.push({ k: 'test', kick: 'Short game test', title: 'Next test ' + (dueIn === 1 ? 'tomorrow' : dueIn < 14 ? 'in ' + dueIn + ' days' : 'in ' + Math.round(dueIn / 7) + ' weeks'), sub: 'Last one ' + ldTxt, btn: ['See results', 'sgtlast'] }); }
    if (!M.length && D) M.push({ k: 'game', kick: 'My Game', title: D.headline, sub: D.lede || '', btn: ['Open My Game', 'mygame'], tap: 'mygame' });
    return M;
  }
  function homeCardHTML() {
    var who = playerName(); if (!who) return ''; var M = homeMsgs(who); if (!M.length) return '';
    var i = Math.max(0, Math.min(M.length - 1, view.hcIdx || 0)); view.hcIdx = i;
    return '<div class="glass hcard" id="hcard" role="region" aria-roledescription="carousel" aria-label="What\'s next" data-n="' + M.length + '">' +
      '<div class="hctrack">' + M.map(function (m, j) {
        return '<div class="hcslide' + (j === i ? ' on' : '') + '" data-k="' + m.k + '" aria-hidden="' + (j !== i) + '"' + (m.tap ? ' data-act="' + m.tap + '" role="button" tabindex="' + (j === i ? 0 : -1) + '"' : '') + '>' +
          '<small class="hckick">' + esc(m.kick) + '</small><b class="hctitle">' + esc(m.title) + '</b>' + (m.sub ? '<span class="hcsub">' + esc(m.sub) + '</span>' : '') +
          '<button class="hcbtn" data-act="' + m.btn[1] + '"' + (m.btn[2] ? ' data-id="' + esc(m.btn[2]) + '"' : '') + ' tabindex="' + (j === i ? 0 : -1) + '">' + esc(m.btn[0]) + ' ›</button></div>'; }).join('') + '</div>' +
      (M.length > 1 ? '<div class="hcdots" aria-hidden="true">' + M.map(function (m, j) { return '<i class="' + (j === i ? 'on' : '') + '"></i>'; }).join('') + '</div>' : '') + '</div>'; // the dots sit beside the button (v200: a shorter card)
  }
  // the rotation lives outside render(): it only swaps classes, so a tap mid-way never lands on a re-drawn card
  var hcT = null, hcPausedTill = 0;
  function hcShow(i) { var c = document.getElementById('hcard'); if (!c) return; var sl = c.querySelectorAll('.hcslide'), dt = c.querySelectorAll('.hcdots i'), n = sl.length; if (!n) return;
    i = ((i % n) + n) % n; view.hcIdx = i;
    for (var j = 0; j < n; j++) { var on = j === i; sl[j].classList.toggle('on', on); sl[j].setAttribute('aria-hidden', String(!on)); [].forEach.call(sl[j].querySelectorAll('button, [role="button"]'), function (x) { x.tabIndex = on ? 0 : -1; }); if (sl[j].getAttribute('role') === 'button') sl[j].tabIndex = on ? 0 : -1; if (dt[j]) dt[j].classList.toggle('on', on); } }
  function hcStart() {
    if (hcT) { clearInterval(hcT); hcT = null; } var c = document.getElementById('hcard'); if (!c || +c.getAttribute('data-n') < 2) return;
    var still = false; try { still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    if (!still) hcT = setInterval(function () { if (!document.getElementById('hcard')) { clearInterval(hcT); hcT = null; return; } if (Date.now() < hcPausedTill || document.hidden) return; hcShow((view.hcIdx || 0) + 1); }, HC_MS);
    var x0 = null; c.addEventListener('touchstart', function (e) { hcPausedTill = Date.now() + HC_PAUSE; x0 = e.touches[0].clientX; }, { passive: true });
    c.addEventListener('touchend', function (e) { if (x0 == null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 40) { hcShow((view.hcIdx || 0) + (dx < 0 ? 1 : -1)); c.__swiped = Date.now(); } }, { passive: true });
    c.addEventListener('pointerdown', function () { hcPausedTill = Date.now() + HC_PAUSE; });
    c.addEventListener('click', function (e) { if (c.__swiped && Date.now() - c.__swiped < 400) { e.stopPropagation(); e.preventDefault(); } }, true); // a swipe isn't a tap
  }
  function mgHomeCardHTML() {
    var who = playerName(); if (!who || (!finishedRoundsOf(who).length && !practiceOf(who).length)) return '';
    var D; try { D = mgData(who); } catch (e) { return ''; }
    return '<button class="glass mgcard" id="mgcard" data-act="mygame" aria-label="My Game: ' + esc(D.headline) + '">' +
      '<span class="mgmini">' + MYGAME.radarSVG(D.cur, null, { R: 34, labels: false, aria: 'Game shape' }) + '</span>' +
      '<span class="mgtxt"><b class="' + benchBang() + '">My Game</b><span>' + esc(D.headline) + '</span><small>' + esc(D.period.name) + ' · ' + D.cur.rounds + ' round' + (D.cur.rounds === 1 ? '' : 's') + '</small></span><i aria-hidden="true">›</i></button>';
  }
  // v146 How well Strokewise knows your game: one bar per spoke for the time frame shown (gold while learning, green when solid)
  // v176 (Scott): the course vs the test – what the rounds in My Game's time frame cost in each short-game area, and whether
  // the latest short game test found the same leak. Strokes per round against the benchmark; total over the rounds for the headline.
  var CVT = [{ k: 'putting', name: 'Putting', spokes: ['lag', 'short'] }, { k: 'chipping', name: 'Chipping', spokes: ['chip'] }, { k: 'bunker', name: 'Bunker', spokes: ['bunker'] }, { k: 'wedge', name: 'Wedges', spokes: ['wedges'] }];
  var CVT_LOSS = -0.5; // strokes a round: below this an area is costing you
  function courseVsTest(who, D) {
    var F = SGTUI.testFlags(who, D.baseline); if (!F || !D.cur.rounds) return null;
    var by = {}, r18 = D.cur.holes / 18; D.cur.spokes.forEach(function (x) { by[x.k] = x; });
    var rows = CVT.map(function (a) { var sp = a.spokes.map(function (k) { return by[k]; }), n = sp.reduce(function (t, x) { return t + x.n; }, 0);
      var v = n ? sp.reduce(function (t, x) { return t + (x.value || 0); }, 0) : null, lose = v != null && v <= CVT_LOSS, tc = F.cats[a.k] || {}, down = F.areas[a.k] || null;
      // v176 (Scott): "agrees" only when the test also has this area below the benchmark – then name its weakest skill
      var tlow = tc.sg != null && tc.sg <= -0.05, worst = tc.worst, f = tlow ? (down || (worst ? { name: worst.name, val: worst.val, usual: '' } : null)) : down;
      return { k: a.k, name: a.name, perRound: v, total: v == null ? null : v * r18, flag: f, testSg: tc.sg, down: down,
        state: v == null ? 'none' : lose && tlow ? 'agree' : lose ? 'course' : tlow ? 'test' : down ? 'slip' : 'ok' }; });
    var worst = rows.filter(function (r) { return r.perRound != null && r.perRound <= CVT_LOSS; }).sort(function (a, b) { return a.total - b.total; })[0], head, tail = '';
    var over = D.period.n ? 'over the ' + D.period.short : 'over ' + D.cur.rounds + ' round' + (D.cur.rounds === 1 ? '' : 's');
    if (worst) { head = worst.name + ' cost you ' + Math.abs(worst.total).toFixed(1) + ' strokes ' + over + '.';
      tail = worst.state === 'agree' ? 'The test found it too: ' + (worst.flag ? worst.flag.name.toLowerCase() : worst.name.toLowerCase()) + '.' : 'The test didn’t find it – look at lies, choices and nerves on the course.'; }
    else head = 'No short-game area cost you more than half a stroke a round ' + over + '.';
    return { rows: rows, head: head, tail: tail, worst: worst ? worst.k : null, testDate: F.date };
  }
  function cvtHTML(who, D) {
    var C = courseVsTest(who, D); if (!C) return '';
    var max = Math.max(2.5, Math.max.apply(null, C.rows.map(function (r) { return Math.abs(r.perRound || 0); })));
    return '<div class="glass mgcvt" id="mgcvt"><p class="mgeye">The course vs the test · ' + esc(D.period.name) + ' · vs ' + esc(D.baselineName) + '</p>' +
      '<p class="mgcvth">' + esc(C.head) + (C.tail ? ' <span class="' + (C.rows.filter(function (r) { return r.k === C.worst; })[0].state === 'agree' ? 'bad' : '') + '">' + esc(C.tail) + '</span>' : '') + '</p>' +
      C.rows.map(function (r) { var v = r.perRound, w = v == null ? 0 : Math.min(50, Math.abs(v) / max * 50), f = r.flag;
        var ts = r.testSg == null ? '' : ' (test ' + (r.testSg >= 0 ? '+' : '') + r.testSg.toFixed(2) + ' a shot)';
        var note = r.state === 'none' ? '<small>no shots in these rounds</small>' : r.state === 'agree' ? '<em>✓ test agrees</em>' + (f ? esc(f.name) + ' <small>' + esc([f.val, f.usual].filter(Boolean).join(' · ')) + '</small>' : '<small>' + esc(ts) + '</small>')
          : r.state === 'course' ? '<small>test at the benchmark' + esc(ts) + ' – a course problem: lies, choices, nerves</small>'
          : r.state === 'test' ? '<em class="warn">test below the benchmark</em><small>' + esc((f ? f.name.toLowerCase() + ' · ' : '') + 'not costing you on the course yet') + '</small>'
          : r.state === 'slip' ? '<small>fine in both · test: ' + esc(r.down.name.toLowerCase()) + ' down on your usual</small>' : '<small>fine in both</small>';
        return '<div class="cvtr ' + r.state + '" data-k="' + r.k + '"><b>' + esc(r.name) + '</b><span class="cvtd"><s></s>' + (v == null ? '' : '<i class="' + (v < 0 ? 'neg' : 'pos') + '" style="' + (v < 0 ? 'right' : 'left') + ':50%;width:' + w.toFixed(1) + '%"></i>') + '</span>' +
          '<span class="cvtv' + (v != null && v <= CVT_LOSS ? ' bad' : '') + '">' + (v == null ? '–' : MYGAME.fmt(v)) + '</span><span class="cvtn">' + note + '</span></div>'; }).join('') +
      '<p class="mgknote">Bars: strokes a round on the course, left of the line = lost. Test of ' + esc(new Date(C.testDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })) + '.</p></div>';
  }
  function mgKnowHTML(D) {
    var sp = (D.know || D.cur).spokes, ready = sp.filter(function (x) { return x.solid; }).length, tick = Math.round(100 / MYGAME.STRONG); // v185: the round views judge it on all your rounds
    // v183 (Scott): folded to the title and one overall line; the arrow opens the skill-by-skill bars
    var all = Math.round(sp.reduce(function (a, x) { return a + Math.min(1, x.conf); }, 0) / sp.length * 100), lvl = ready === sp.length ? 'ready' : ready * 2 >= sp.length ? 'mid' : 'low', open = !!view.mgKnowOpen;
    var head = '<button class="mgkh mgktog" data-act="mgknow" id="mgknowtog" aria-expanded="' + open + '"><span>How well Strokewise knows your game</span><b id="mgready">' + ready + '/' + MYGAME.SPOKES.length + ' ready</b><i class="mgkchev" aria-hidden="true">›</i></button>' +
      '<span class="mgkall ' + lvl + '" id="mgkall" title="' + all + '% of the way to trusting every skill"><u style="width:' + all + '%"></u></span>';
    if (!open) return '<div class="mgknow shut" id="mgknow">' + head + '</div>';
    return '<div class="mgknow" id="mgknow">' + head + '<span class="mgkbars">' +
      sp.map(function (x) { var pct = Math.round(x.conf * 100), word = x.strong ? 'strong' : x.solid ? 'ready' : x.n ? 'learning' : 'no shots';
        return '<span class="mgkb ' + (x.strong ? 'strong' : x.solid ? 'ready' : 'learn') + '" data-spoke="' + x.k + '" title="' + esc(x.name + ': ' + x.n + ' shots') + '"><em>' + esc(x.name) + '</em>' +
          '<i><u style="width:' + pct + '%"></u><s style="left:' + tick + '%"></s></i><small>' + word + (x.strong ? '' : ' · ' + pct + '%') + '</small></span>'; }).join('') +
      '</span><span class="mgknote">The mark is where a skill is ready to trust; more shots make it stronger. Based on ' + esc(D.period.id === '1y' ? 'the last year' : D.period.id === 'all' || D.period.win ? 'all your rounds' : D.period.name.toLowerCase()) + '.</span></div>';
  }
  function myGameHTML() {
    var names = mgPlayers(), who = mgWho(), D = mgData(who), P = D.period;
    var h = '<div class="frostpage theme-sky mygamepage" id="mygame"><div class="topbar frost">' + (view.mgBack ? '<button class="txt frostbtn" data-act="mgback" id="mgback">‹ Round</button>' : '<button class="txt frostbtn" data-act="home">‹ Home</button>') + '<div class="title"><b>My Game</b><span>' +
      (who ? esc(who) + ' · ' : '') + D.cur.rounds + ' round' + (D.cur.rounds === 1 ? '' : 's') + '</span></div><span class="tbsp"></span></div>'; // v194: no ☰ / + – the bottom bar has Tests · Practice · Trends · Stats
    if (names.length > 1) h += '<div class="hchips" id="mgchips" role="group" aria-label="Player">' + names.map(function (nm) {
      var on = nm === who; return '<button class="frostchip' + (on ? ' sel' : '') + '" data-act="mgplayer" data-v="' + esc(nm) + '" aria-pressed="' + on + '">' + esc(nm) + '</button>'; }).join('') + '</div>';
    // v178 (Scott): My benchmark at the top – red until it is set, with a one-tap "use this one"
    var bset = benchSet(who), blCard = '<div class="glass mgblcard' + (bset ? '' : ' unset') + '" id="mgblcard">' + (bset ? '' : '<p class="mgblt"><i class="bang" aria-hidden="true">!</i>Set ' + (samePlayer(who, playerName()) ? 'your' : esc(who) + '’s') + ' benchmark – who should every shot be compared with?</p>') +
      '<label class="mgbl">My benchmark ' + blSelect('mgbl', D.baseline) + '</label>' + (bset ? '' : '<button class="primary" data-act="mgblok" data-v="' + esc(D.baseline) + '" id="mgblok">Use ' + esc(blName(D.baseline)) + '</button>') +
      '<p class="help muted mgblhelp">Used everywhere: new rounds, My Game, the short game test and the reports.</p></div>';
    if (!bset) h += blCard; // v194: red at the top until it's set, then down at the bottom
    h += quickRowHTML('mgqrow', [['tests', 'sgtlast', 'Tests'], ['trends', 'gotrends', 'Trends'], ['disp', 'dspopen', 'Dispersion']]); // v198; v245 Dispersion
    h += '<div class="stseg mgseg" id="mgperiod" role="group" aria-label="Time frame">' + MYGAME.PERIODS.map(function (x) {
      var on = x.id === P.id; return '<button class="' + (on ? 'sel' : '') + '" data-act="mgperiod" data-v="' + x.id + '" aria-pressed="' + on + '">' + x.name.replace('Last ', '') + '</button>'; }).join('') + '</div>' +
      // v176 (Scott): or the last 2, 3 or 4 rounds – e.g. just a tournament
      '<div class="stseg mgseg mgrseg" id="mgrounds" role="group" aria-label="Last rounds"><span>Last rounds</span>' + MYGAME.ROUND_COUNTS.map(function (n) { var on = P.id === 'r' + n;
        return '<button class="' + (on ? 'sel' : '') + '" data-act="mgperiod" data-v="r' + n + '" aria-pressed="' + on + '">' + n + '</button>'; }).join('') +
      '<button class="mgchoose' + (P.id === 'pick' ? ' sel' : '') + '" data-act="mgperiod" data-v="pick" id="mgchoose" aria-pressed="' + (P.id === 'pick') + '">Choose</button></div>' + // v288
      (P.id === 'pick' ? mgPickHTML(who, P) : '');
    h += prSheetHTML(who) + grSheetHTML() + (view.pdf && view.pdf.kind === 'game' ? pdfHTML() : ''); // v183: opened from the + menu
    var T = D.cur.tiles, Q = D.prev && D.prev.tiles;
    var tile = function (id, label, v, pv, f, better) {
      var ch = '';
      if (v != null && pv != null) { var d = v - pv, good = better > 0 ? d > 0 : d < 0, tiny = Math.abs(d) < (id === 'gir' ? 0.5 : 0.05);
        ch = '<em class="' + (tiny ? '' : good ? 'up' : 'down') + '">' + (tiny ? '→ same' : (d > 0 ? '↑ ' : '↓ ') + f(Math.abs(d), true)) + '</em>'; }
      // v183 (Scott): smaller tiles, four across under the shape; the change is against the previous time frame (full words on long-press)
      var tt = v != null && pv != null ? label + ': ' + f(v) + ', was ' + f(pv) + ' – ' + D.prevName : label;
      return '<div class="mgtile frost" data-t="' + id + '" title="' + esc(tt) + '"><span>' + label + '</span><b>' + (v == null ? '–' : f(v)) + '</b>' + ch + '</div>'; };
    var n1 = function (v) { return (Math.round(v * 10) / 10).toFixed(1); }, sgf = function (v, abs) { return abs ? n1(v) : MYGAME.fmt(v); }, pc = function (v) { return Math.round(v) + '%'; };
    h += '<div class="mgtilewrap" id="mgtilewrap"><p class="mgtileh">' + esc(P.name) + ' · ' + D.cur.rounds + ' round' + (D.cur.rounds === 1 ? '' : 's') + (D.prev ? ' · arrows vs ' + esc(D.prevName) : '') + '</p>' +
      '<div class="mgtiles" id="mgtiles">' + tile('score', 'Score', T.score, Q && Q.score, n1, -1) + tile('sg', 'SG / round', T.sg, Q && Q.sg, sgf, 1) +
      tile('putts', 'Putts', T.putts, Q && Q.putts, n1, -1) + tile('gir', 'GIR', T.gir, Q && Q.gir, pc, 1) + '</div></div>';
    h += '<div class="mgchart frost"><h2 id="mghead">' + esc(D.headline) + '</h2><p id="mglede">' + esc(D.lede) + '</p>' +
      MYGAME.radarSVG(D.cur, D.prev, { R: 96, aria: 'Game shape, ' + P.name, start: D.start }) +
      '<div class="mglegend"><span><i class="lc"></i>' + esc(P.name) + '</span>' + (D.prev ? '<span><i class="lp"></i>' + esc(D.prevLabel) + '</span>' : '') +
      '<span><i class="lb"></i>' + esc(D.baselineName) + '</span>' + (D.start ? '<span><i class="lst"></i>Starting point</span>' : '') + (D.cur.spokes.some(function (x) { return x.value != null && !x.solid; }) ? '<span><i class="ll"></i>Still learning</span>' : '') + '</div>' +
      '</div>';
    // v194 (Scott): the practice spider right under the game spider – does low practice line up with strokes lost?
    if (practiceOn(who)) h += practiceCardHTML(who, D, 'spider'); // v209: not when the practice plan is off
    h += cvtHTML(who, D); // v176 the course vs the test
    h += '<div class="mgknowwrap frost" id="mgknowwrap">' + mgKnowHTML(D) + '</div>' + (bset ? blCard : '');
    h += '<div class="tiprow" id="mginfo">' + tipBtn('mginfo', 'i', 'About My Game') + tipLbl('mginfo', 'How My Game works') + tipText('mginfo',
      'Each spoke is strokes gained per 18 holes in one skill: Driving (par 4 and 5 tee shots), Irons 100+ (approach shots from over 100 yd), Wedges (30–100 yd), Chipping (30 yd and in), Bunker (greenside bunkers, 50 yd and in), Lag putts (10 ft and over) and Short putts (under 10 ft). The six add up to your total. Further out is better; the dashed line is the ' + esc(D.baselineName) + ' average. The gray shape is the same length of time before this one. A hollow point is still learning: it needs ' + MYGAME.MIN_ROUNDS + ' rounds and enough shots in the period.' + (D.start ? ' The dashed gold shape is your starting point, estimated from the handicap in your baseline; it fades as your rounds come in and is gone after ' + BASELINE.CFG.FADE + ' rounds.' : '')) + '</div>';
    return h + '</div>';
  }
  // ---------- v142 practice: log minutes per skill, see where practice time goes ----------
  function localDayISO(d) { d = d || new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  // open the log sheet; preset = { spoke, focus, min } fills one row (Log this drill)
  function prOpen(preset) {
    view.prLog = { date: localDayISO(), mins: {}, open: {}, kind: 'practice', feel: {}, type: {}, coach: prCoach(), areas: {}, lmin: 60, change: 'tune', what: '' };
    if (preset) { view.prLog.mins[preset.spoke + '|' + preset.focus] = preset.min || 15; view.prLog.open[preset.spoke] = true; }
    view.hmenu = null; view.mgMenu = null; view.screen = view.screen === 'practice' ? 'practice' : 'mygame'; render();
    var el = document.getElementById('prsheet'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start' });
  }
  // v195 (Scott): a lesson can be logged too, marked as a fine-tune or a big change (new grip, posture…) – Trends then
  // expects a dip in those areas and recovery. Practice gets two optional taps per area: how it went and what kind of practice.
  function prCoach() { try { return localStorage.getItem('golfsg.coach.v1') || ''; } catch (e) { return ''; } }
  var PR_WHAT = [['Grip', ['drive', 'irons', 'wedges']], ['Posture', ['drive', 'irons', 'wedges']], ['Setup', ['drive', 'irons', 'wedges']], ['Swing plane', ['drive', 'irons', 'wedges']],
    ['Putting stroke', ['lag', 'short']], ['Chipping', ['chip']], ['Bunker', ['bunker']], ['Other', []]];
  var PR_FEEL = [['off', '😕', 'Off'], ['ok', '🙂', 'Okay'], ['great', '🔥', 'Great']], PR_TYPE = [['reps', 'Reps'], ['mixed', 'Mixed'], ['game', 'Game / pressure']];
  function prChips(act, key, list, cur, lab) {
    return '<div class="prchips" role="group" aria-label="' + esc(lab) + '">' + list.map(function (x) { var on = cur === x[0];
      return '<button class="prchip' + (on ? ' on' : '') + '" data-act="' + act + '" data-v="' + esc(key ? key + '|' + x[0] : x[0]) + '" aria-pressed="' + on + '">' + (x.length > 2 ? '<i aria-hidden="true">' + x[1] + '</i>' + esc(x[2]) : esc(x[1])) + '</button>'; }).join('') + '</div>'; }
  function prLessonHTML(L) {
    var n = Object.keys(L.areas).filter(function (k) { return L.areas[k]; }).length;
    var o = '<label class="prcoach">Coach <input type="text" id="prcoach" maxlength="40" placeholder="Name (optional)" value="' + esc(L.coach || '') + '"></label>';
    o += '<p class="prq">Change</p>' + prChips('prchange', '', [['tune', 'Fine-tune'], ['big', 'Big change']], L.change, 'Change');
    if (L.change === 'big') o += '<p class="prq">What changed?</p>' + prChips('prwhat', '', PR_WHAT.map(function (w) { return [w[0], w[0]]; }), L.what, 'What changed') +
      '<p class="prnote" id="prbignote">Big changes usually feel worse before they get better. Trends will expect a dip in these areas for a few weeks, then the climb.</p>';
    o += '<p class="prq">Areas worked on</p><div class="prchips" role="group" aria-label="Areas">' + MYGAME.SPOKES.map(function (sp) { var on = !!L.areas[sp.k];
      return '<button class="prchip' + (on ? ' on' : '') + '" data-act="prlarea" data-v="' + sp.k + '" aria-pressed="' + on + '">' + esc(sp.name) + '</button>'; }).join('') + '</div>';
    o += '<div class="prrow on prlmin"><span>Lesson length</span><button class="prstep" data-act="prlmin" data-k="-15" aria-label="15 minutes less"' + (L.lmin > 15 ? '' : ' disabled') + '>−</button><b class="prval">' + L.lmin + '<small> min</small></b><button class="prstep" data-act="prlmin" data-k="15" aria-label="15 minutes more">+</button></div>';
    return { html: o, ok: n > 0 && (L.change !== 'big' || !!L.what), n: n };
  }
  function prSheetHTML(who) {
    var L = view.prLog; if (!L) return '';
    var total = 0; Object.keys(L.mins).forEach(function (k) { total += L.mins[k] || 0; });
    var lesson = L.kind === 'lesson';
    var o = '<div class="prsheet frost" id="prsheet"><div class="prhead"><b>' + (lesson ? 'Log a lesson' : 'Log practice') + '</b><span>' + esc(who || '') + '</span></div>' +
      '<div class="stseg mgseg prkind" id="prkind" role="group" aria-label="Practice or lesson">' + [['practice', 'Practice'], ['lesson', 'Lesson']].map(function (x) { var on = L.kind === x[0];
        return '<button class="' + (on ? 'sel' : '') + '" data-act="prkind" data-v="' + x[0] + '" aria-pressed="' + on + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<label class="prdate">Day <input type="date" id="prdate" value="' + esc(L.date) + '" max="' + localDayISO() + '"></label>';
    if (lesson) { var LS = prLessonHTML(L);
      return o + LS.html + '<div class="prfoot"><span id="prtotal">' + (LS.ok ? 'Lesson ' + MYGAME.hm(L.lmin) : LS.n ? 'Pick what changed' : 'Pick the areas you worked on') + '</span>' +
        '<button class="txt" data-act="prcancel">Cancel</button><button class="primary" data-act="prsave" id="prsave"' + (LS.ok ? '' : ' disabled') + '>Save</button></div></div>'; }
    MYGAME.SPOKES.forEach(function (sp) {
      var foc = MYGAME.FOCUS[sp.k], sub = 0; foc.forEach(function (f) { sub += L.mins[sp.k + '|' + f] || 0; });
      var open = !!L.open[sp.k];
      o += '<div class="prspoke' + (open ? ' open' : '') + '" data-spoke="' + sp.k + '"><button class="prsh" data-act="prspoke" data-v="' + sp.k + '" aria-expanded="' + open + '"><span>' + esc(sp.name) + '</span><b>' + (sub ? MYGAME.hm(sub) : '') + '</b><i aria-hidden="true">' + (open ? '⌄' : '›') + '</i></button>';
      if (open) o += foc.map(function (f) { var key = sp.k + '|' + f, m = L.mins[key] || 0;
        return '<div class="prrow' + (m ? ' on' : '') + '"><span>' + esc(f) + (MYGAME.FOCUS_HINT[f] ? '<small>' + esc(MYGAME.FOCUS_HINT[f]) + '</small>' : '') + '</span><button class="prstep" data-act="prmin" data-v="' + esc(key) + '" data-k="-5" aria-label="5 minutes less ' + esc(f) + '"' + (m ? '' : ' disabled') + '>−</button>' +
          '<b class="prval">' + m + '<small> min</small></b><button class="prstep" data-act="prmin" data-v="' + esc(key) + '" data-k="5" aria-label="5 minutes more ' + esc(f) + '">+</button></div>'; }).join('');
      if (sub) o += '<div class="prqs" data-spoke="' + sp.k + '"><p class="prq">How did it go? <small>optional</small></p>' + prChips('prfeel', sp.k, PR_FEEL, L.feel[sp.k], 'How ' + sp.name + ' went') +
        '<p class="prq">Kind of practice</p>' + prChips('prtype', sp.k, PR_TYPE, L.type[sp.k], 'Kind of ' + sp.name + ' practice') + '</div>';
      o += '</div>';
    });
    return o + '<div class="prfoot"><span id="prtotal">' + (total ? 'Total ' + MYGAME.hm(total) : 'Tap a skill, then + to add minutes') + '</span>' +
      '<button class="txt" data-act="prcancel">Cancel</button><button class="primary" data-act="prsave" id="prsave"' + (total ? '' : ' disabled') + '>Save</button></div></div>';
  }
  // v148: My Game opened from a round's "Log this drill" leads back to that round (‹ Round, Save and Cancel all return there)
  function mgBackToRound() {
    var B = view.mgBack; view.mgBack = null; view.prLog = null; if (B && B.rid) view.roundId = B.rid; view.screen = 'summary'; render();
    var el = document.getElementById('takeaway'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start' }); else window.scrollTo(0, 0);
  }
  function prAct(act, v, k, b) {
    var L = view.prLog;
    if (act === 'prlog') { prOpen(null); return; }
    if (act === 'prdrill') { var q = String(v || '').split('|'); view.mgPlayer = (b && b.getAttribute('data-who')) || view.mgPlayer; view.mgBack = { rid: view.roundId }; prOpen({ spoke: q[0], focus: q.slice(1).join('|'), min: 15 }); return; }
    if (act === 'prcancel') { view.prLog = null; if (view.mgBack) { mgBackToRound(); return; } render(); return; }
    if (act === 'prdel') { savePractice(practice().filter(function (e) { return e.id !== v; })); toast('Practice entry removed'); render(); return; }
    if (!L) return;
    if (act === 'prspoke') { L.open[v] = !L.open[v]; render(); return; }
    if (act === 'prmin') { L.mins[v] = Math.max(0, Math.min(240, (L.mins[v] || 0) + k)); render(); return; }
    if (act === 'prkind') { L.kind = v === 'lesson' ? 'lesson' : 'practice'; render(); return; }
    if (act === 'prfeel' || act === 'prtype') { var pq = String(v).split('|'), M2 = act === 'prfeel' ? L.feel : L.type; M2[pq[0]] = M2[pq[0]] === pq[1] ? null : pq[1]; render(); return; }
    if (act === 'prchange') { L.change = v === 'big' ? 'big' : 'tune'; if (L.change === 'tune') L.what = ''; render(); return; }
    if (act === 'prwhat') { L.what = L.what === v ? '' : v; var wa = PR_WHAT.filter(function (w) { return w[0] === L.what; })[0];
      if (wa && !Object.keys(L.areas).some(function (x) { return L.areas[x]; })) wa[1].forEach(function (x) { L.areas[x] = true; }); render(); return; } // the usual areas for that change, if none picked yet
    if (act === 'prlarea') { L.areas[v] = !L.areas[v]; render(); return; }
    if (act === 'prlmin') { L.lmin = Math.max(15, Math.min(240, L.lmin + k)); render(); return; }
    if (act === 'prsave' && L.kind === 'lesson') {
      var whoL = view.mgPlayer || playerName(), st = Date.now().toString(36), ar = MYGAME.SPOKES.filter(function (sp) { return L.areas[sp.k]; }), lst = practice();
      if (!ar.length || (L.change === 'big' && !L.what)) return;
      var each = Math.max(1, Math.round(L.lmin / ar.length)), coach = String(L.coach || '').trim().slice(0, 40);
      ar.forEach(function (sp, i) { var e = { id: 'pr-' + st + '-' + i, date: L.date + 'T12:00:00', player: whoL, spoke: sp.k, focus: 'Lesson' + (L.what ? ' · ' + L.what : ''), min: each, kind: 'lesson', change: L.change, lesson: 'L-' + st };
        if (L.what) e.what = L.what; if (coach) e.coach = coach; lst.push(e); });
      try { if (coach) localStorage.setItem('golfsg.coach.v1', coach); } catch (e) {}
      savePractice(lst); view.prLog = null; if (view.mgBack) mgBackToRound(); else render(); toast(L.change === 'big' ? 'Lesson saved – Trends will expect a dip, then the climb' : 'Lesson saved'); return;
    }
    if (act === 'prsave') {
      var who = view.mgPlayer || playerName(), stamp = Date.now().toString(36), list = practice(), n = 0, tot = 0;
      Object.keys(L.mins).forEach(function (key) { var m = L.mins[key]; if (!m) return; var parts = key.split('|');
        var en = { id: 'pr-' + stamp + '-' + (n++), date: L.date + 'T12:00:00', player: who, spoke: parts[0], focus: parts.slice(1).join('|'), min: m };
        if (L.feel[parts[0]]) en.feel = L.feel[parts[0]]; if (L.type[parts[0]]) en.type = L.type[parts[0]]; list.push(en); tot += m; });
      if (!n) return;
      savePractice(list); view.prLog = null; if (view.mgBack) mgBackToRound(); else render(); toast('Saved ' + MYGAME.hm(tot) + ' of practice'); return;
    }
  }
  // v162 (Scott): the playing side of My Game – holes played per round type filling up like the practice chart, then
  // how tournament rounds compare with practice rounds
  // v164 (Scott): the benchmark is opt-in – no pressure to play more unless you ask for the comparison (remembered on this phone)
  function plBenchOn() { try { return localStorage.getItem('golfsg.plbench.v1') === '1'; } catch (e) { return false; } }
  function playingCardHTML(who, D, noCmp) { // v221: noCmp – Tournament vs practice lives on Stats now
    var all = savedRounds().filter(function (r) { return samePlayer(r.player || playerName(), who); });
    // v184 (Scott): weeks, not months – rounds as hours on the course (18 holes = 5 h) with logged practice beside them, on one
    // hours scale. The weeks scroll sideways (newest at the right); tap a week for its numbers.
    var wb = plBenchOn(), SN = MYGAME.playWeeksBuild(all, practiceOf(who), SG, { baseline: D.baseline, bench: wb }), Bn = SN.bench, P = D.period;
    var nW = SN.weeks.length, sel = view.plWeek != null && view.plWeek < nW ? view.plWeek : nW - 1;
    var o = '<div class="mgchart plchart frost" id="plcard"><span class="tkeye">Playing and practice · by week</span><h2 id="plhead">' + esc(SN.headline) + '</h2><p id="pllede">' + esc(SN.lede) + '</p>' +
      '<div class="plwrap">' + MYGAME.playWeeksAxis(SN) + '<div class="plscroll" id="plscroll"><div class="plinner">' + MYGAME.playWeeksSVG(SN, sel) + '</div></div></div>' +
      '<p class="plmonth" id="plweektxt">' + esc(SN.weekText(SN.weeks[sel])) + '</p>' +
      '<div class="mglegend plleg"><span><i class="lg-t"></i>Tournament round</span><span><i class="lg-p"></i>Practice round</span>' + (SN.untagged ? '<span><i class="lg-u"></i>Not tagged</span>' : '') +
      '<span><i class="lg-pr"></i>Practice logged</span>' + (wb ? '<span><i class="lg-b"></i>' + esc(Bn.who.charAt(0).toUpperCase() + Bn.who.slice(1)) + ' (tournament rounds)</span>' : '') + '</div>' +
      '<button class="plbtog' + (wb ? ' on' : '') + '" id="plbtog" data-act="plbench" aria-pressed="' + wb + '"><i aria-hidden="true"></i>Compare with ' + esc(Bn.who) + '</button>' +
      '<p class="plnote plhrs">A round counts as ' + MYGAME.ROUND_H + ' h (9 holes 2½ h), so it sits on the same scale as practice. Swipe the chart for earlier weeks.</p>';
    var un = all.filter(function (r) { return !MYGAME.playOf(r) && SG.summarize(r).holesDone; }).length;
    if (un) o += '<p class="plnote" id="pluntag">' + un + ' older round' + (un === 1 ? ' isn’t' : 's aren’t') + ' tagged – open ' + (un === 1 ? 'it' : 'each one') + ' and pick Practice or Tournament under Round type.</p>';
    if (wb) o += '<details class="prhow" id="plhow"><summary>Where the benchmark comes from</summary><p>The dashed line is the tournament rounds a typical player in your benchmark group plays each month, ' +
      'built from ' + esc(Bn.src) + ' – about ' + Math.round(Bn.perYear) + ' a year, spread over the weeks of each month at ' + MYGAME.ROUND_H + ' h a round. Your tournament rounds sit at the bottom of each bar so you can compare them straight across; practice rounds stack on top. ' +
      'Practice rounds have no benchmark – no one publishes how many practice rounds players play – so compare those with your own year before.</p>' +
      '<p>Sources: PGA Tour and LPGA Tour 2026 schedules (The Golf News Net); NCAA Division I 24 competition days (Clippd); about 19.5 college rounds a year for D1 women and 17.8 for D1 men (Mikkel Bjerch-Andresen, “71 scorecards”); ' +
      'USGA player-development guidance of 8–12 multi-round events a year for top amateurs. College columns count college events only, not summer amateur events.</p></details>';
    o += '</div>';
    return noCmp ? o : o + tourCmpHTML(who, D);
  }
  function tourCmpHTML(who, D) {
    // tournament vs practice – this time frame, or all time while there aren't enough rounds in it
    var o = '', P = D.period, fin = finishedRoundsOf(who), C = MYGAME.kindCompare(fin, SG, { baseline: D.baseline, period: P }), allT = false;
    if (!C.ready && P.id !== 'all') { var C2 = MYGAME.kindCompare(fin, SG, { baseline: D.baseline }); if (C2.ready) { C = C2; allT = true; } }
    o += '<div class="mgchart plcmp frost" id="plcmp"><span class="tkeye">Tournament vs practice' + (allT ? ' · all time' : '') + '</span><h2 id="plcmphead">' + esc(C.headline) + '</h2><p id="plcmplede">' + esc(C.lede) + '</p>';
    if (C.ready) {
      var f1s = function (v) { return (Math.round(v * 10) / 10).toFixed(1); };
      o += '<table class="plcmpt" id="plcmpt"><thead><tr><th></th><th>⛳ Practice<small>' + C.nP + ' round' + (C.nP === 1 ? '' : 's') + '</small></th><th>🏆 Tournament<small>' + C.nT + ' round' + (C.nT === 1 ? '' : 's') + '</small></th><th>Diff</th></tr></thead><tbody>' +
        '<tr class="plscore"><th>Avg score</th><td>' + f1s(C.practice.score) + '</td><td>' + f1s(C.tournament.score) + '</td><td class="' + (C.tournament.score - C.practice.score > 0.4 ? 'neg' : C.tournament.score - C.practice.score < -0.4 ? 'pos' : '') + '">' + (C.tournament.score - C.practice.score >= 0 ? '+' : '−') + f1s(Math.abs(C.tournament.score - C.practice.score)) + '</td></tr>' +
        '<tr class="plsg"><th>Strokes gained</th><td>' + MYGAME.fmt(C.practice.sg) + '</td><td>' + MYGAME.fmt(C.tournament.sg) + '</td><td class="' + sgCls(C.tournament.sg - C.practice.sg) + '">' + MYGAME.fmt(C.tournament.sg - C.practice.sg) + '</td></tr>' +
        C.rows.map(function (x) { return '<tr data-k="' + x.k + '"' + (C.worst === x.k ? ' class="plworst"' : '') + '><th>' + esc(x.name) + '</th><td>' + MYGAME.fmt(x.practice) + '</td><td>' + MYGAME.fmt(x.tournament) + '</td><td class="' + sgCls(x.diff) + '">' + MYGAME.fmt(x.diff) + '</td></tr>'; }).join('') +
        '</tbody></table><p class="plnote">Per 18 holes, strokes gained against ' + esc(D.baselineName) + '. Diff = tournament minus practice: red means worse in tournaments.</p>';
    }
    return o + '</div>';
  }
  // ---------- v194 (Scott): bottom bars for My Game, Practice and the test result ----------
  var PB_IC = {
    tests: '<path d="M8 4h8M9 4v3l-4 11a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3L15 7V4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M7 15h10" stroke="currentColor" stroke-width="1.6"/>',
    practice: '<circle cx="12" cy="13" r="7.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12 9v4l3 2M10 3h4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    disp: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-dasharray="3 2.2"/><circle cx="10" cy="10" r="1.6" fill="currentColor"/><circle cx="14.5" cy="11" r="1.6" fill="currentColor"/><circle cx="11.5" cy="14.5" r="1.6" fill="currentColor"/>', // v245
    trends: '<path d="M4 18l5-6 4 3 7-9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M15 6h5v5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    stats: '<path d="M5 19V12M10 19V7M15 19v-5M20 19V4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
    plan: '<rect x="5" y="4" width="14" height="17" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M8.5 9h7M8.5 13h7M8.5 17h4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    report: '<path d="M7 3h7l4 4v14H7z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M14 3v4h4M9.5 12h5M9.5 16h5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    add: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>',
    history: '<path d="M5 7h14M5 12h14M5 17h9" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>',
    mygame: '<path d="M12 3l8 5.5-3 10H7l-3-10z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 8l4 3-1.6 4.5H9.6L8 11z" fill="currentColor" opacity=".55"/>', // v198
    rounds: '<path d="M8 21V3l9 3.5L8 10" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/><ellipse cx="9" cy="20.5" rx="5" ry="1.4" fill="none" stroke="currentColor" stroke-width="1.6"/>'
  };
  // v198 (Scott): one pinned tab bar on every main screen – My Game · Rounds · (+) · Practice · Stats. The + starts a round
  // (the same New round / Log practice / Short game test menu as before) from anywhere. Page buttons move onto the pages.
  // v232: in the coach athlete-review view the middle slot is Practice (My Game · Rounds · Practice · Trends · Stats).
  // The user's own + is unchanged.
  var TAB_SCREENS = { home: 1, mygame: 1, history: 1, practice: 1, stats: 1 };
  function quickRowHTML(id, it) { return '<div class="qrow" id="' + id + '">' + it.map(function (x) {
    return '<button class="qbtn frost' + (x[3] ? ' on' : '') + '" data-act="' + x[1] + '" id="q' + x[1] + '"' + (x[3] ? ' aria-current="page"' : '') + '><svg viewBox="0 0 24 24" aria-hidden="true">' + PB_IC[x[0]] + '</svg><span>' + esc(x[2]) + '</span></button>'; }).join('') + '</div>'; }
  function tabBarHTML() {
    var pr = practiceOn(), coach = !!CO.view;
    // User: My Game · Rounds · + · Practice (or Trends if practice is off) · Stats
    // Coach athlete review: My Game · Rounds · Practice · Trends · Stats (no +)
    var rs = view.screen === 'summary' && !!round() && !view.preview && !liveOn() && view.replay == null; // v286 (Scott): Round stats of a finished round gets the tab bar too (Rounds lit) – not on a hole, not while a round is being played
    if (!rs && !TAB_SCREENS[view.screen] && !(view.screen === 'trends' && (!pr || coach))) return ''; // v209: Trends is a tab when practice is off; v232: also a tab in coach review
    var mid = coach ? ['practice', 'gopractice', 'Practice'] : null;
    var fourth = coach || !pr ? ['trends', 'gotrends', 'Trends'] : ['practice', 'gopractice', 'Practice'];
    var it = scoreOnly() && !coach ? [['rounds', 'history', 'Rounds'], null, ['stats', 'stats', 'Stats']] /* v242: score only */ : [['mygame', 'mygame', 'My Game'], ['rounds', 'history', 'Rounds'], mid, fourth, ['stats', 'stats', 'Stats']];
    var on = { summary: 'history', mygame: 'mygame', history: 'history', practice: 'gopractice', stats: 'stats', trends: (coach || !pr) ? 'gotrends' : '' }[view.screen];
    return '<nav class="tabbar" id="tabbar" aria-label="Main">' + it.map(function (x) {
      if (!x) return '<button class="tbplus" data-act="tbplus" id="tbplus" aria-label="' + (pr ? 'Start: new round, log practice or short game test' : 'Start a new round') + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>';
      var c = x[1] === on; return '<button class="tbbtn' + (c ? ' on' : '') + (x[0] === 'mygame' ? benchBang() : '') + '" data-act="' + x[1] + '" id="tb' + x[0] + '"' + (c ? ' aria-current="page"' : '') + '><svg viewBox="0 0 24 24" aria-hidden="true">' + PB_IC[x[0]] + '</svg><span>' + esc(x[2]) + '</span></button>'; }).join('') + '</nav>'; }
  function pageBarHTML() {
    var it = null, sg = view.sgt || {};
    if (false) it = // v198: the test page's buttons are a row at its top now
      [['history', 'sgthub', 'History'], ['trends', 'sgttrend', 'Trend', sg.mode === 'trend'], ['report', 'sgtpdf', 'Report'], ['add', 'sgtnew', 'New test']];
    if (!it) return '';
    return '<nav class="roundbar pagebar" id="pagebar" aria-label="' + esc(view.screen) + '">' + it.map(function (x) {
      return '<button class="rbbtn' + (x[3] ? ' on' : '') + '" data-act="' + x[1] + '" id="pb' + x[1] + '"' + (x[3] ? ' aria-current="page"' : '') + '><svg viewBox="0 0 24 24" aria-hidden="true">' + PB_IC[x[0]] + '</svg><span>' + esc(x[2]) + '</span></button>'; }).join('') + '</nav>';
  }
  // ---------- v194: the Practice page ----------
  // v203 (Scott): the practice plan – a ranked "Practice next" list (plan.js), not a weekly schedule
  var TOUR_KEY = 'golfsg.tour.v1';
  function tourAll() { if (typeof CO !== 'undefined' && CO && CO.ctx) { var o1 = {}; if (CO.ctx.profile && CO.ctx.profile.tour) o1[String(CO.ctx.name).toLowerCase()] = CO.ctx.profile.tour; return o1; } try { return JSON.parse(localStorage.getItem(TOUR_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function tourOf(who) { var T = tourAll(), k = String(who || '').toLowerCase(); return T[k] || null; }
  function setTour(who, t) { if (typeof roGuard === 'function' && roGuard()) return; var T = tourAll(), k = String(who || '').toLowerCase(); if (t) T[k] = t; else delete T[k]; try { localStorage.setItem(TOUR_KEY, JSON.stringify(T)); } catch (e) {} }
  // v205 (Scott): "your typical week" – a starting baseline (practice hours, rounds a month) until real practice takes over
  // v209 (Scott): two ways to use the app, per player – 'stats' (rounds, stats, My Game, Trends, fun facts; no practice) or 'full' (+ the practice plan).
  // Turning practice off only hides it – nothing is deleted, and turning it back on picks up from the rounds straight away.
  // v242 (Scott): what a player tracks – 'score' (a score per hole, putts optional) or 'shots' (every shot and lie, the default).
  // Every shot then splits by the practice switches: practice off = strokes gained only, on = strokes gained + the improvement engine.
  var TRACK_KEY = 'golfsg.track.v1', TRACK_ASKED = 'golfsg.trackasked.v1';
  function trackAll() { try { return JSON.parse(localStorage.getItem(TRACK_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function trackOf(who) { return trackAll()[String(who == null ? playerName() : who).toLowerCase()] === 'score' ? 'score' : 'shots'; }
  function scoreOnly(who) { return !(typeof CO !== 'undefined' && CO && CO.view) && trackOf(who === undefined ? playerName() : who) === 'score'; }
  function setTrack(who, t) { if (typeof roGuard === 'function' && roGuard()) return; var A = trackAll(); A[String(who || '').toLowerCase()] = t === 'score' ? 'score' : 'shots'; try { localStorage.setItem(TRACK_KEY, JSON.stringify(A)); } catch (e) {} }
  // the three setup choices → track + practice mode
  var TRACKS = [['score', '⛳', 'Score only', 'Your score on each hole, kept for history. Putts optional.', ['Scores', 'Round history', 'Putts & greens']],
    ['sg', '📊', 'Every shot – strokes gained', 'Each shot\'s lie and distance, so you see where you gain and lose strokes.', ['Scores', 'Strokes gained', 'Stats']],
    ['full', '🚀', 'Every shot + improve', 'Strokes gained, plus short-game tests and a practice plan that adjusts each week.', ['Strokes gained', 'Tests', 'Practice plan', 'Trends']]];
  function needTrack() { try { return !localStorage.getItem(TRACK_ASKED) && !view.firstTrack; } catch (e) { return false; } }
  function trackPickHTML() {
    var sel = view.trackSel || 'full';
    return '<div class="sheet-back"></div><div class="hsheet glass namesheet welcome trackpick" id="trackpick" role="dialog" aria-modal="true" aria-labelledby="trackh"><div class="sheet-h" id="trackh">How do you want to track?</div>' +
      '<p class="namehelp">You can change this any time in Settings.</p><div class="rolepick" role="radiogroup" aria-label="How you want to track">' +
      TRACKS.map(function (t) { return '<button class="roleopt trackopt' + (sel === t[0] ? ' on' : '') + '" id="track' + t[0] + '" data-act="trackpick" data-v="' + t[0] + '" role="radio" aria-checked="' + (sel === t[0]) + '"><i aria-hidden="true">' + t[1] + '</i><span><b>' + esc(t[2]) + '</b><small>' + esc(t[3]) + '</small><em>' + t[4].map(esc).join(' · ') + '</em></span></button>'; }).join('') +
      '</div><button class="sheet-go" data-act="trackgo" id="trackgo">Continue</button></div>';
  }
  function applyFirstTrack(who) { var t = view.firstTrack; if (!t) return; setTrack(who, t === 'score' ? 'score' : 'shots'); setMode(who, t === 'full' ? 'full' : 'stats'); try { localStorage.setItem(TRACK_ASKED, '1'); } catch (e) {} }
  // v242 (Scott): the first-run tour – how to enter a round (phone and watch), your rounds, and (Every shot) strokes gained, reviewing a
  // round and My Game; (Every shot + improve) how the improvement loop works. Shown once after setup, and from Help → Take the tour (v243).
  function watchMockHTML(so) {
    var t = so ? ['Hole 4 · Par 5', '<div class="wmscore"><span>−</span><b>5</b><span>+</span></div><div class="wmput">Putts <b>2</b></div>'] :
      ['Hole 4 · Shot 3', '<div class="wmq">Where did it finish?</div><div class="wmgrid"><i>Fairway</i><i>Rough</i><i class="on">Green</i><i>Bunker</i><i>More</i><i class="in">In the hole</i></div>'];
    return '<div class="wmock" aria-hidden="true"><div class="wmface"><div class="wmtop">' + t[0] + '</div>' + t[1] + '</div><span class="wmcrown"></span><span class="wmbtn"></span></div>';
  }
  function tourPages(who) {
    var so = scoreOnly(who), full = !so && recsOn(who), P = [];
    P.push(so ? { img: 'score', h: 'Entering a round', t: 'Tap − or + if the hole wasn\'t par, then your putts. Save moves to the next hole. On hole 9 you can finish a 9-hole round.' } :
      { img: 'start', h: 'Starting a round', t: 'Tap + then New round. Pick your course – Courses near me finds it – choose Practice or Tournament, and tap Start round. Hole 1 opens on your tee shot.' });
    // v306 (Scott): round entry explained step by step – a shot, then the green and fixing a mistake (pictures: tools/tour-entry.js)
    if (!so) { P.push({ img: 'entry', h: 'Each shot, one question at a time', steps: ['Distance – yards to the pin (the tee shot\'s is filled in)', 'Club – picked from My Bag; tap one up, one down or More clubs',
        'Finish – where it ended up: Green, Fairway, Rough, Bunker or More', 'Which way – the side it missed, or the pin on the green', 'Save shot – the next shot starts'] });
      P.push({ img: 'green', h: 'On the green', steps: ['Distance – feet to the hole', 'Read – up, flat or down, then the break (or skip)', 'Finish – In the hole, or where it stopped',
        'Finish hole – your score, then the next hole', 'Fix it – tap an answer at the top to change it, or Undo last shot'] }); }
    P.push({ watch: true, h: 'On your watch', t: so ? 'Start the round on your phone and it shows on your watch. A score-only watch screen is on its way – for now, score on the phone.' :
      'Start the round on your phone and it shows on your watch. Tap where each shot finished, turn the Digital Crown for the distance. Your phone keeps up.' });
    P.push({ img: 'rounds', h: 'Your rounds', t: 'Every round is saved here. Tap one to open its card' + (so ? ', with your score, putts and greens.' : ' and the hole-by-hole stats.') });
    if (so) P.push({ img: 'stats', h: 'Stats', t: 'Your average score, best round, putts and greens in regulation – greens are worked out from your score and putts.' });
    else {
      P.push({ img: 'review', h: 'Reviewing a round', t: 'Each round gets a takeaway and one thing to work on next. Edit round fixes any shot.' });
      P.push({ img: 'mygame', h: 'Strokes gained & My Game', t: 'Every shot is compared with what a tour player averages from the same spot. My Game shows where you lose the most; Stats has the detail.' });
    }
    if (full) {
      P.push({ img: 'improve', wide: true, h: 'How you improve', steps: ['Find – your rounds show where strokes are lost', 'Confirm – a short test checks it’s a real gap', 'Practise – your plan puts your time where it’s lost', 'Adjust – every Monday the plan follows your latest rounds'] });
      P.push({ img: 'practice', h: 'Your practice plan', t: 'Practice shows this week\'s targets and what to work on. Trends puts each part of your game next to your practice time, like the putting chart before this.' });
    }
    return P;
  }
  function tourSheet() {
    var o = document.getElementById('toursheet'); if (o) o.remove();
    if (!view.tour || document.querySelector('#cosheets .cssheet, #prsheets .cssheet')) return; /* another sheet first (e.g. Share with Coach) – the tour waits */ var P = tourPages(playerName()), i = Math.max(0, Math.min(view.tour.i || 0, P.length - 1)), p = P[i], last = i === P.length - 1;
    var pic = p.watch ? watchMockHTML(scoreOnly()) : '<img src="tour/' + p.img + '.webp" alt="" width="390" height="700">';
    document.body.insertAdjacentHTML('beforeend', '<div id="toursheet"><div class="csback tourback"></div><div class="cssheet tour" id="tour" role="dialog" aria-modal="true" aria-labelledby="tourh">' +
      '<div class="tourpic' + (p.watch ? ' watch' : '') + (p.wide ? ' wide' : '') + '">' + pic + '</div><div class="tourbody"><h3 id="tourh">' + esc(p.h) + '</h3>' +
      (p.steps ? '<ol class="toursteps">' + p.steps.map(function (s) { var a = s.split(' – '); return '<li><b>' + esc(a[0]) + '</b> ' + esc(a[1]) + '</li>'; }).join('') + '</ol>' : '<p>' + esc(p.t) + '</p>') +
      '<div class="tourdots" aria-label="Page ' + (i + 1) + ' of ' + P.length + '">' + P.map(function (x, k) { return '<i' + (k === i ? ' class="on"' : '') + '></i>'; }).join('') + '</div>' +
      '<div class="tourbtns">' + (last ? '<span></span>' : '<button class="tourskip" id="tourskip" data-act="tourskip">Skip</button>') +
      (i ? '<button class="tourprev" id="tourprev" data-act="tourstep" data-v="-1">Back</button>' : '') +
      '<button class="sheet-go tournext" id="tournext" data-act="' + (last ? 'tourskip' : 'tourstep') + '" data-v="1">' + (last ? 'Done' : 'Next') + '</button></div></div></div></div>');
  }
  var MODE_KEY = 'golfsg.mode.v1';
  function modeAll() { if (typeof CO !== 'undefined' && CO && CO.ctx) { var o1 = {}; if (CO.ctx.profile && CO.ctx.profile.mode) o1[String(CO.ctx.name).toLowerCase()] = CO.ctx.profile.mode; return o1; } try { return JSON.parse(localStorage.getItem(MODE_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function modeOf(who) { return modeAll()[String(who || '').toLowerCase()] || 'full'; }
  function practiceOn(who) { var w = who === undefined ? playerName() : who; return modeOf(w) !== 'stats' && !scoreOnly(w); } // v242: score only → no practice
  function setMode(who, m) { if (typeof roGuard === 'function' && roGuard()) return; var A = modeAll(); A[String(who || '').toLowerCase()] = m === 'stats' || m === 'log' ? m : 'full'; try { localStorage.setItem(MODE_KEY, JSON.stringify(A)); } catch (e) {} }
  // v215 (Scott): two switches – Log practice (the log, My Practice charts, practice in Trends) and Practice recommendations
  // (the Practice next list, sessions, weekly targets, tournament sharpening). Recommendations need the log, so logging off turns them off.
  // Stored per player as 'full' (both) · 'log' (logging, no recommendations) · 'stats' (neither).
  function recsOn(who) { var w = who === undefined ? playerName() : who; return modeOf(w) === 'full' && !scoreOnly(w); }
  function nextMode(cur, what, on) { if (what === 'log') return on ? 'full' : 'stats'; return on ? 'full' : (cur === 'stats' ? 'stats' : 'log'); }
  function swHTML(id, act, on, title, sub, dis) {
    return '<div class="swrow' + (dis ? ' dis' : '') + '"><div><b>' + title + '</b><small>' + sub + '</small></div><button class="sw' + (on ? ' on' : '') + '" role="switch" aria-checked="' + on + '" aria-label="' + title + '" data-act="' + act + '" data-v="' + (on ? '0' : '1') + '" id="' + id + '"' + (dis ? ' disabled' : '') + '><i></i></button></div>';
  }
  function modeSwitchesHTML(m, id, pre) {
    var log = m !== 'stats', rec = m === 'full';
    return swHTML(id + 'log', pre + 'log', log, 'Log practice', 'Your practice log, My Practice charts and practice in Trends') +
      swHTML(id + 'recs', pre + 'recs', rec, 'Practice recommendations', log ? 'A practice list built from your game, sessions and weekly targets' : 'Needs Log practice', !log);
  }
  // v242: Settings – Score only / Every shot (the practice switches below only apply to Every shot)
  function trackRowHTML(who) { var t = trackOf(who); return '<div class="moderow2 frost trackrow" id="trackrow"><span class="trklbl">Track</span><div class="seg2" role="radiogroup" aria-label="What you track">' +
    [['score', 'Score only'], ['shots', 'Every shot']].map(function (x) { return '<button class="seg2b' + (t === x[0] ? ' on' : '') + '" data-act="settrack" data-v="' + x[0] + '" id="settrack' + x[0] + '" role="radio" aria-checked="' + (t === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div></div>'; }
  function modeRowHTML(who, id) { return '<div class="moderow2 frost" id="' + (id || 'moderow') + '">' + modeSwitchesHTML(modeOf(who), id || 'moderow', 'set') + '</div>'; }
  var TYP_KEY = 'golfsg.typical.v1';
  function typAll() { if (typeof CO !== 'undefined' && CO && CO.ctx) { var o1 = {}; if (CO.ctx.profile && CO.ctx.profile.typical) o1[String(CO.ctx.name).toLowerCase()] = CO.ctx.profile.typical; return o1; } try { return JSON.parse(localStorage.getItem(TYP_KEY) || '{}') || {}; } catch (e) { return {}; } }
  // v307 (Scott): the player's setup baseline – on a coach's phone, the athlete's (from their synced profile)
  function baselineRec(who) { if (typeof CO !== 'undefined' && CO && CO.view) { var P = CO.ctx && CO.ctx.profile; return P && P.baseline && P.baseline.cur || null; } return BASELINE.current(localStorage, who); }
  // v307: what they practise (from the baseline) as minutes a week per skill, so the practice spider's typical week has their shape
  function typSplit(rec) { var m = rec ? BASELINE.practiceMin(rec) : null; return m && Object.keys(m).some(function (k) { return m[k] > 0; }) ? m : null; }
  function typicalOf(who) { return typAll()[String(who || '').toLowerCase()] || null; }
  function setTypical(who, t) { if (typeof roGuard === 'function' && roGuard()) return; var T = typAll(); T[String(who || '').toLowerCase()] = t; try { localStorage.setItem(TYP_KEY, JSON.stringify(T)); } catch (e) {} }
  function planData(who) {
    var td = null, tst = null; try { td = trendsData(who); } catch (e) {} try { tst = SGTUI.planTest(who); } catch (e) {}
    var fr = finishedRoundsOf(who), bs = baselineRec(who), bl = myBench(who); // v307 coach view too; v305: the setup baseline, fading out by round 6
    return PLAN.build({ rounds: fr, logs: practiceOf(who), SG: SG, MYGAME: MYGAME, bl: bl, test: tst, trends: td, now: Date.now(), tour: tourOf(who), typical: typicalOf(who),
      baseline: bs ? { sg: BASELINE.sgBySpoke(bs, bl), share: BASELINE.planShare(fr.filter(function (r) { return !r.scoreOnly; }).length) } : null });
  }
  function typicalCardHTML(who, P) {
    var T = typicalOf(who), E = view.typEdit; if (T && !E) return '';
    if (!E) { if (T || P.realShare >= 1) return ''; E = view.typEdit = { h: 3, r: 4, auto: true }; } // asked until there are four weeks of logging
    var step = function (act, v, txt, lab) { return '<div class="prrow on typrow"><span>' + lab + '</span><button class="prstep" data-act="' + act + '" data-k="-1" aria-label="Less"' + (v > 0 ? '' : ' disabled') + '>−</button><b class="prval">' + txt + '</b><button class="prstep" data-act="' + act + '" data-k="1" aria-label="More">+</button></div>'; };
    return '<div class="card frost typcard" id="typcard"><b>Your typical week</b><p class="plintro">A starting point for your plan. As you log practice it takes over from this.</p>' +
      step('typh', E.h, (E.h % 1 ? E.h.toFixed(1) : E.h) + '<small> h practice</small>', 'Practice a week') + step('typr', E.r, E.r + '<small> rounds</small>', 'Rounds a month') +
      '<div class="tourbtns">' + (T ? '<button class="txt" data-act="typcancel">Cancel</button>' : '<button class="txt" data-act="typskip">Skip</button>') + '<button class="primary" data-act="typsave" id="typsave">Save</button></div></div>';
  }
  // v205: "how much time do you have?" → today's session from the top of the list, logged in one tap
  var SESS_T = [15, 30, 45, 60, 90];
  // v281 (Scott): Start a session – from your plan (how much time do you have?) or build your own from the drill library. Start sends it to the
  // watch (StrokeWise → Session) and puts a "Session in progress" card on Practice: How to do it for each drill, ticks as each one is logged
  // (on the watch or here). "Log it now" keeps the old one-tap log for a session already done.
  var SESS_KEY = 'golfsg.session.v1';
  function sessAll() { try { return JSON.parse(localStorage.getItem(SESS_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function sessOf(who) { var S = sessAll()[String(who || '').toLowerCase()]; return S && S.id && S.items && S.items.length ? S : null; }
  function setSess(who, S) { if (typeof roGuard === 'function' && roGuard()) return; var A = sessAll(), w = String(who || '').toLowerCase(); if (S) A[w] = S; else delete A[w];
    try { localStorage.setItem(SESS_KEY, JSON.stringify(A)); } catch (e) {} try { if (window.STROKEWISE_WATCH) window.STROKEWISE_WATCH.changed(); } catch (e) {} }
  // what's been logged for each item of the session: { si: entry }
  function sessDone(who, S) { var D = {}; if (!S) return D; practiceOf(who).forEach(function (e) { if (e.sess === S.id && e.si != null && e.si < S.items.length) D[e.si] = e; }); return D; }
  function sessFocus(x) { var d = x.drill && typeof DRILLS !== 'undefined' ? DRILLS.drill(x.drill) : null; return d ? DRILLS.focusOf(d) : planFocusKey({ k: x.k, focus: x.focus || '' }); }
  // a session item → a practice log entry (score only when the drill was scored)
  function sessEntry(who, S, si, extra) { var x = S.items[si], e = { id: 'pr-' + Date.now().toString(36) + '-s' + si, date: localDayISO() + 'T12:00:00', player: who, spoke: x.k, focus: sessFocus(x), min: x.min, sess: S.id, si: si };
    if (x.drill) { e.drill = x.drill; e.lv = x.lv || 1; } return Object.assign(e, extra || {}); }
  function sessCustomItems(P) { return (P || []).map(function (q) { var d = DRILLS.drill(q.id), c = DRILLS.cat(d.cat); return { k: c.spoke, name: c.name, focus: d.name, min: q.min, drill: d.id, lv: q.lv }; }); }
  function sessSheetHTML(who) {
    var S = view.sess; if (!S) return '';
    var foot = function (l, r) { return '<div class="prfoot">' + l + '<button class="txt" data-act="sesscancel">Cancel</button>' + (r || '') + '</div></div>'; };
    if (S.step === 'custom') { // build your own: the drills picked so far, then the library by group
      var P = S.pick || [], tot = P.reduce(function (t, q) { return t + q.min; }, 0), G = S.grp || DRILLS.CATS[0].k, logs = practiceOf(who);
      var h = '<div class="prsheet frost sesssheet" id="sesssheet"><div class="prhead"><b>Build your session</b><span id="sesstot">' + (tot ? MYGAME.hm(tot) : esc(who || '')) + '</span></div>';
      h += P.length ? '<ol class="planlist sesslist sesspick" id="sesspick">' + P.map(function (q, i) { var d = DRILLS.drill(q.id);
        return '<li class="planitem"><span class="pin">' + (i + 1) + '</span><div class="pltext"><small>' + esc(DRILLS.cat(d.cat).name) + ' · ' + esc(DRILLS.LV[q.lv - 1]) + '</small><b>' + esc(d.name) + '</b></div>' +
          '<div class="plright sessmins"><span class="edstep"><button class="cssec" data-act="sesspmin" data-v="' + i + '|-5" aria-label="5 minutes less"' + (q.min > 5 ? '' : ' disabled') + '>−</button><b>' + q.min + '</b><button class="cssec" data-act="sesspmin" data-v="' + i + '|5" aria-label="5 minutes more">+</button></span>' +
          '<button class="txt sessdel" data-act="sesspdel" data-v="' + i + '" aria-label="Remove ' + esc(d.name) + '">✕</button></div></li>'; }).join('') + '</ol>'
        : '<p class="plintro" id="sesspick">Pick drills below. They run in the order you add them.</p>';
      h += '<div class="prchips sessgrp" role="tablist" aria-label="Drill groups">' + DRILLS.CATS.map(function (c) { return '<button class="prchip' + (c.k === G ? ' on' : '') + '" data-act="sessgrp" data-v="' + c.k + '" role="tab" aria-selected="' + (c.k === G) + '">' + esc(c.name) + '</button>'; }).join('') + '</div>';
      h += '<ul class="dylist drlist sesslib">' + DRILLS.inCat(G).map(function (d) { var n = P.filter(function (q) { return q.id === d.id; }).length, lv = DRILLS.levelOf(logs, d.id);
        return '<li><button class="drrow" data-act="sessadd" data-v="' + d.id + '"><span><b>' + esc(d.name) + '</b><small>' + esc(DRILLS.LV[lv - 1]) + ' · goal ' + esc(DRILLS.goalText(d, lv)) + '</small></span><em>' + (n ? '✓ added' : '+ ' + d.min + ' min') + '</em></button></li>'; }).join('') + '</ul>';
      return h + foot('<button class="txt" data-act="sessmode">‹ Back</button>', '<button class="primary" data-act="sessreview" id="sessreview"' + (P.length ? '' : ' disabled') + '>Review</button>');
    }
    if (!S.list) return '<div class="prsheet frost sesssheet" id="sesssheet"><div class="prhead"><b>Start a session</b><span>' + esc(who || '') + '</span></div>' +
      '<p class="prq">From your plan – how much time do you have?</p><div class="prchips sesst" role="group" aria-label="Minutes">' + SESS_T.map(function (m) { return '<button class="prchip" data-act="sesst" data-v="' + m + '">' + MYGAME.hm(m) + '</button>'; }).join('') + '</div>' +
      '<label class="prcoach">Or <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" id="sessmin" placeholder="minutes"><button class="txt" data-act="sesst" data-v="" id="sessgo">Go</button></label>' +
      (typeof DRILLS !== 'undefined' ? '<button class="glass sessbuild" data-act="sesscustom" id="sesscustom"><b>🛠 Build your own</b><small>Pick drills from the library and set the time for each</small></button>' : '') +
      foot('<span></span>');
    var tot2 = S.list.reduce(function (t, x) { return t + x.min; }, 0);
    var h2 = '<div class="prsheet frost sesssheet" id="sesssheet"><div class="prhead"><b>' + (S.kind === 'custom' ? 'Your session' : 'Today\'s session') + ' · ' + MYGAME.hm(tot2) + '</b><span>' + esc(who || '') + '</span></div>';
    h2 += '<ol class="planlist sesslist">' + S.list.map(function (it, i) { var d = it.drill && DRILLS.drill(it.drill);
      return '<li class="planitem' + (it.coach ? ' coach' : '') + '" data-k="' + it.k + '"><span class="pin">' + (i + 1) + '</span><div class="pltext"><small>' + esc(it.name) + '</small><b>' + esc(it.focus) + '</b>' +
        (d && S.kind !== 'custom' ? '<span class="sessdr">Drill: <button class="txt" data-act="drillopen" data-v="' + d.id + '|' + it.k + '">' + esc(d.name) + ' ›</button></span>' : d ? '<span class="sessdr"><button class="txt" data-act="drillopen" data-v="' + d.id + '|' + it.k + '">How to do it ›</button></span>' : '') +
        prChips('sessfeel', String(i), PR_FEEL, S.feel[i], 'How ' + it.name + ' went') + '</div><div class="plright"><span class="plmin">' + it.min + ' min</span></div></li>'; }).join('') + '</ol>' +
      '<p class="plintro">' + (window.STROKEWISE_WATCH ? 'Start sends it to your watch: StrokeWise → Session. Score each drill there, and open the phone any time to see how to do it.' : 'Start puts it at the top of Practice: how to do each drill, and a tick as you log each one.') + ' Already done? <b>Log it now</b> logs it all in one tap.</p>';
    return h2 + foot('<button class="txt" data-act="sessback">' + (S.kind === 'custom' ? '‹ Edit' : 'Change time') + '</button>', '<button class="txt" data-act="sesslog" id="sesslog">Log it now</button><button class="primary" data-act="sessstart" id="sessstart">▶ Start</button>');
  }
  // ---------- v282 (Scott): the session page. Start a session → this page at once: set it up, ▶ Start, then it runs here step by step
  // (the current drill big, with its picture, setup, goal and the score), the steps below with ticks, and on the watch at the same time
  // (the phone wakes the watch app the way it does for a round). A score from the watch ticks its step here straight away.
  function sessCurOf(who, S, D) { var c = view.sessCur; if (c != null && S.items[c] && !D[c]) return c; for (var i = 0; i < S.items.length; i++) if (!D[i]) return i; return -1; }
  function sessionPageHTML() {
    var who = mgWho(), S = sessOf(who);
    var h = '<div class="frostpage theme-sky mygamepage practicepage sesspage" id="sesspage"><div class="topbar frost"><button class="txt frostbtn" data-act="sessleave" id="sessleave">‹ Practice</button>' +
      '<div class="title"><b>' + (S ? 'Session' : 'Start a session') + '</b><span>' + esc(who || '') + '</span></div><span class="tbsp"></span></div>';
    if (!S) { if (!view.sess) view.sess = { min: 0, list: null, feel: {} }; return h + sessSheetHTML(who) + '</div>'; }
    return h + sessRunHTML(who, S) + '</div>';
  }
  function sessRunHTML(who, S) {
    var D = sessDone(who, S), n = Object.keys(D).length, m = S.items.length, tot = S.items.reduce(function (t, x) { return t + x.min; }, 0), cur = sessCurOf(who, S, D);
    var steps = '<ol class="planlist sesssteps" id="sesssteps">' + S.items.map(function (x, i) { var e = D[i], d = x.drill && DRILLS.drill(x.drill);
      return '<li class="planitem' + (e ? ' sessok' : '') + (i === cur ? ' sesscur' : '') + '" data-si="' + i + '"><span class="pin">' + (e ? '✓' : i + 1) + '</span>' +
        '<button class="pltext sessjump" data-act="sessjump" data-v="' + i + '"' + (e ? ' disabled' : '') + '><small>' + esc(x.name) + '</small><b>' + esc(d ? d.name : x.focus) + '</b>' +
        (e ? '<span class="plwhy">' + (e.score != null && d ? e.score + '/' + d.of + (e.score >= DRILLS.goal(d, e.lv || 1) ? ' · goal hit ✓' : '') : 'Done ✓') + '</span>' : '') + '</button>' +
        '<div class="plright"><span class="plmin">' + x.min + ' min</span></div></li>'; }).join('') + '</ol>';
    if (cur < 0) return '<div class="sbox frost sessrun done" id="sessrun"><div class="sessbig" aria-hidden="true">🎉</div><h2>Session complete</h2><p class="plintro">' + m + ' step' + (m === 1 ? '' : 's') + ' · ' + MYGAME.hm(tot) + ' – all in your practice log.</p>' + steps +
      '<button class="primary prbig" data-act="sessend" id="sessend">Done</button></div>';
    var x = S.items[cur], d = x.drill && DRILLS.drill(x.drill), lv = d ? Math.max(1, Math.min(3, x.lv || DRILLS.levelOf(practiceOf(who), d.id))) : 0;
    var I = view.sessIn && view.sessIn.si === cur && view.sessIn.id === S.id ? view.sessIn : (view.sessIn = { id: S.id, si: cur, score: null, min: x.min });
    var h = '<div class="sbox frost sesshead" id="sesshead"><div class="planhead"><b>Step ' + (cur + 1) + ' of ' + m + '</b><small>' + n + ' done · ' + MYGAME.hm(tot) + '</small></div>' +
      '<div class="sessbar" aria-hidden="true"><i style="width:' + Math.round(n / m * 100) + '%"></i></div>' +
      (window.STROKEWISE_WATCH ? '<p class="sesswatch" id="sesswatch">⌚ Running on your watch too – score each drill there or here.</p>' : '') + '</div>';
    h += '<div class="sbox frost sessstep" id="sessstep" data-si="' + cur + '"><p class="drcat">' + esc(x.name) + (d ? ' · ' + esc(DRILLS.LV[lv - 1]) : '') + ' · ' + x.min + ' min</p><h2 class="sesstitle">' + esc(d ? d.name : x.focus) + '</h2>';
    if (d) {
      h += (typeof DRILLART !== 'undefined' ? '<figure class="drfig">' + DRILLART.svg(d.id, { label: d.name + ': how it is set up' }) + '</figure>' : '') +
        '<dl class="drsteps"><dt>Set up</dt><dd>' + esc(d.setup) + ' <b>' + esc(DRILLS.setupOf(d, lv)) + '.</b></dd><dt>Do it</dt><dd>' + esc(d.how) + '</dd><dt>Goal</dt><dd id="sessgoal">' + esc(DRILLS.goalText(d, lv)) + '</dd></dl>' +
        '<div class="edrow"><span>Score</span><span class="edstep"><button class="cssec" data-act="sessscore" data-v="-1" aria-label="One less"' + (I.score ? '' : ' disabled') + '>−</button><b id="sessscore">' + (I.score == null ? '–' : I.score) + '<small> / ' + d.of + '</small></b><button class="cssec" data-act="sessscore" data-v="1" aria-label="One more"' + (I.score != null && I.score >= d.of ? ' disabled' : '') + '>+</button></span></div>';
    } else h += '<p class="plintro">Work on this for the time below, then tap Log and next.</p>';
    h += '<div class="edrow"><span>Minutes</span><span class="edstep"><button class="cssec" data-act="sessmin2" data-v="-5" aria-label="5 minutes less"' + (I.min > 5 ? '' : ' disabled') + '>−</button><b id="sessmin2">' + I.min + '</b><button class="cssec" data-act="sessmin2" data-v="5" aria-label="5 minutes more">+</button></span></div>' +
      '<button class="primary prbig" data-act="sessstep" id="sessnext"' + (d && I.score == null ? ' disabled' : '') + '>' + (d && I.score == null ? 'Enter your score' : n + 1 >= m ? 'Log and finish' : 'Log and next ›') + '</button>' +
      (m - n > 1 ? '<button class="txt sessskip" data-act="sessskip" id="sessskip">Skip for now</button>' : '') + '</div>';
    h += '<div class="sbox frost" id="sesslist"><b class="sesslh">The session</b>' + steps + '<div class="prfoot"><span></span><button class="txt' + (view.sessEndAsk ? ' warn' : '') + '" data-act="sessend" id="sessend">' + (view.sessEndAsk ? 'Tap again to end' : 'End session') + '</button></div></div>';
    return h;
  }
  // a step logged on the phone: one practice entry, tied to the session
  function sessLogStep(who, S, si, score, min) { var x = S.items[si], l = practice(), e = sessEntry(who, S, si, { min: min });
    if (x.drill && score != null) { e.score = score; e.lv = Math.max(1, Math.min(3, x.lv || 1)); } l.push(e); savePractice(l);
    var d = x.drill && DRILLS.drill(x.drill); return d && score != null ? DRILLS.afterScore(practiceOf(who).filter(function (q) { return q.id !== e.id; }), d.id, e.lv, score, e.date) : null; }
  // v282: Practice shows a Resume card while a session runs
  function sessResumeHTML(who) {
    var S = sessOf(who); if (!S || roPlanOn()) return '';
    var D = sessDone(who, S), n = Object.keys(D).length, m = S.items.length;
    return '<button class="sessresume" data-act="sessopen" id="sessresume"><span><b>' + (n >= m ? 'Session complete 🎉' : 'Session in progress') + '</b><small>' + n + ' of ' + m + ' done</small></span><em>' + (n >= m ? 'See it ›' : 'Back to your session ›') + '</em></button>';
  }
  // the session in progress: how to do each drill, ticks as they're logged (watch or phone), Log the rest / End
  function sessCardHTML(who) {
    var S = sessOf(who); if (!S || roPlanOn()) return '';
    var D = sessDone(who, S), n = Object.keys(D).length, all = n >= S.items.length, tot = S.items.reduce(function (t, x) { return t + x.min; }, 0);
    var h = '<div class="card frost plancard sesscard' + (all ? ' done' : '') + '" id="sesscard"><div class="planhead"><b>' + (all ? 'Session complete 🎉' : 'Session in progress') + '</b><small>' + n + ' of ' + S.items.length + ' · ' + MYGAME.hm(tot) + '</small></div>' +
      (all ? '' : '<p class="plintro">' + (window.STROKEWISE_WATCH ? 'On your watch: StrokeWise → Session. Scores land here as you go.' : 'Tap How to do it for each drill, then log it.') + '</p>');
    h += '<ol class="planlist">' + S.items.map(function (x, i) { var e = D[i], d = x.drill && DRILLS.drill(x.drill);
      return '<li class="planitem' + (e ? ' sessok' : '') + '" data-si="' + i + '"><span class="pin">' + (e ? '✓' : i + 1) + '</span><div class="pltext"><small>' + esc(x.name) + (d ? ' · ' + esc(DRILLS.LV[(x.lv || 1) - 1]) : '') + '</small><b>' + esc(d ? d.name : x.focus) + '</b>' +
        (e ? '<span class="plwhy">' + (e.score != null && d ? 'Scored ' + e.score + '/' + d.of + (e.score >= DRILLS.goal(d, e.lv || 1) ? ' · goal hit ✓' : '') : 'Logged ✓') + '</span>' : d ? '<span class="sessdr"><button class="txt" data-act="drillopen" data-v="' + d.id + '|' + x.k + '|' + i + '">How to do it ›</button></span>' : '') + '</div>' +
        '<div class="plright"><span class="plmin">' + x.min + ' min</span>' + (e ? '' : d ? '' : '<button class="plbtn" data-act="sesslogi" data-v="' + i + '">Log</button>') + '</div></li>'; }).join('') + '</ol>';
    h += '<div class="prfoot">' + (all ? '<span></span><button class="primary" data-act="sessend" id="sessend">Close</button>' : '<button class="txt" data-act="sessend" id="sessend">End session</button><button class="txt" data-act="sessrest" id="sessrest">Log the rest here</button>') + '</div></div>';
    return h;
  }
  // v205: this week's practice against each area's target (Monday to Sunday), with the last 6 weeks as dots
  // v205: this week's practice against each area's target; v206 (Scott): swipe for the days of the week (stacked by group) and the
  // last 3 months. Five groups, one colour each, on both charts. v225 (Scott): rolling 7-day totals (a point a day) and
  // Full swing split into Irons (spoke 'irons') and Woods (spoke 'drive'). Logs were always stored by spoke, so older
  // Full swing entries already split this way – nothing to remap.
  var PRG = [['putt', 'Putting', ['lag', 'short']], ['short', 'Short game', ['chip', 'bunker']], ['wedge', 'Wedges', ['wedges']], ['irons', 'Irons', ['irons']], ['woods', 'Woods', ['drive']]];
  function pgOf(k) { for (var i = 0; i < PRG.length; i++) if (PRG[i][2].indexOf(k) >= 0) return i; return 3; }
  function pgEmpty() { return PRG.map(function () { return 0; }); }
  function prLegend(tour) {
    var item = function (g, gi) { return '<span><i class="pg' + gi + '"></i>' + g[1] + '</span>'; };
    return '<div class="pglegend"><div class="pglegrow">' + PRG.slice(0, 3).map(function (g, i) { return item(g, i); }).join('') +
      '</div><div class="pglegrow">' + PRG.slice(3).map(function (g, i) { return item(g, i + 3); }).join('') + (tour ? '<span class="pgtourkey"><i class="pgtour"></i>Tournament rounds</span>' : '') + '</div></div>';
  }
  function hmS(min) { min = Math.round(min); var h = Math.floor(min / 60), m = min % 60; return h ? h + 'h' + (m ? ' ' + m + 'm' : '') : m + 'm'; } // short: "1h 5m"
  // Light 3-day centered average for drawing only; first and last days stay exact so the right edge matches the real fading average.
  function pgSmooth3(a, keep) { var n = a.length, o = a.slice(), i; for (i = 1; i < n - 1; i++) if (!(keep && keep[i])) o[i] = (a[i - 1] + a[i] + a[i + 1]) / 3; return o; } // v238: held (round) days stay exact, so they draw flat
  // Fritsch–Carlson monotone cubic slopes for unit-spaced points – no overshoot, so stacks stay non-negative and don't cross when we interpolate each group and add them up.
  function pgMonoSlopes(ys) {
    var n = ys.length, m = [], d = [], i; if (n < 2) return ys.map(function () { return 0; });
    for (i = 0; i < n - 1; i++) d[i] = ys[i + 1] - ys[i];
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (i = 1; i < n - 1; i++) m[i] = (d[i - 1] + d[i]) / 2;
    for (i = 0; i < n - 1; i++) {
      if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; }
      else { var a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b; if (s > 9) { s = 3 / Math.sqrt(s); m[i] = s * a * d[i]; m[i + 1] = s * b * d[i]; } }
    }
    return m;
  }
  function pgHermite(y0, y1, m0, m1, t) { var t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * m1; }
  // Sample each group's monotone cubic (8 steps a day), then stack the samples so layers can't cross and nothing goes below 0.
  function pgMonoSample(ys, steps) {
    var n = ys.length, m = pgMonoSlopes(ys), pts = [{ i: 0, v: Math.max(0, ys[0]) }], i, s, t, v;
    for (i = 0; i < n - 1; i++) for (s = 1; s <= steps; s++) { t = s / steps; v = pgHermite(ys[i], ys[i + 1], m[i], m[i + 1], t); pts.push({ i: i + t, v: Math.max(0, v) }); }
    return pts;
  }
  function pgPtsPath(pts, xOf, yOf, start) {
    var d = (start || 'M') + xOf(pts[0].i).toFixed(1) + ' ' + yOf(pts[0].v).toFixed(1), k;
    for (k = 1; k < pts.length; k++) d += 'L' + xOf(pts[k].i).toFixed(1) + ' ' + yOf(pts[k].v).toFixed(1);
    return d;
  }
  function weekDaysSVG(L, W, tall, TD) { var VH = tall ? 380 : 172; // v207: taller in full screen
    // v272 (Scott): a tournament day's bar is your average from the two weeks before, in the normal colours, with a dot under it
    var DAY = 864e5, days = [0, 1, 2, 3, 4, 5, 6].map(function (i) { return { t: W.start + i * DAY, g: pgEmpty(), tot: 0, tr: 0 }; });
    L.forEach(function (e) { var t = Date.parse(e.date); if (t < W.start || t > W.end || !(e.min > 0)) return; var d = days[Math.min(6, Math.floor((t - W.start) / DAY))]; if (e.kind === 'tour') d.tr += e.min; d.g[pgOf(e.spoke)] += e.min; d.tot += e.min; });
    var mx = Math.max(30, Math.max.apply(null, days.map(function (d) { return d.tot; }))), step = mx > 150 ? 60 : 30, top = Math.ceil(mx / step) * step;
    var VW = 340, X0 = 34, X1 = 332, Y0 = 18, Y1 = VH - 22, bw = (X1 - X0) / 7, y = function (m) { return Y1 - m / top * (Y1 - Y0); }, today = new Date(); today.setHours(0, 0, 0, 0);
    var o = '<svg class="wkchart" viewBox="0 0 ' + VW + ' ' + VH + '" role="img" aria-label="Practice each day this week, by group">';
    for (var t = 0; t <= top; t += step) o += '<line x1="' + X0 + '" x2="' + X1 + '" y1="' + y(t).toFixed(1) + '" y2="' + y(t).toFixed(1) + '" class="wkgrid"/><text x="' + (X0 - 4) + '" y="' + (y(t) + 3.5).toFixed(1) + '" class="wkax" text-anchor="end">' + (t >= 60 ? t / 60 + 'h' : t + 'm') + '</text>';
    days.forEach(function (d, i) { var x = X0 + i * bw + bw * 0.18, w = bw * 0.64, acc = 0;
      d.g.forEach(function (m, gi) { if (!m) return; var a = y(acc), b2 = y(acc + m); o += '<rect x="' + x.toFixed(1) + '" y="' + b2.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + Math.max(1, a - b2).toFixed(1) + '" class="pg' + gi + '"/>'; acc += m; });
      if (d.tot) o += '<text x="' + (x + w / 2).toFixed(1) + '" y="' + (y(d.tot) - 4).toFixed(1) + '" class="wkdtot" text-anchor="middle">' + hmS(d.tot) + '</text>';
      o += '<text x="' + (x + w / 2).toFixed(1) + '" y="' + (VH - 6) + '" class="wkax' + (d.t === today.getTime() ? ' now' : '') + '" text-anchor="middle">' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i] + '</text>';
      if (TD && TD[pgIso(d.t)]) o += '<circle cx="' + (x + w / 2).toFixed(1) + '" cy="' + (Y1 + 4.5) + '" r="2.8" class="wktdot"><title>Tournament day</title></circle>';
      if (d.tot > d.tr) o += '<rect class="wkhit" x="' + (X0 + i * bw).toFixed(1) + '" y="0" width="' + bw.toFixed(1) + '" height="' + VH + '" data-act="wkday" data-v="' + d.t + '" role="button" aria-label="' + ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][i] + ': ' + hmS(d.tot) + ' – see the practice"><title>See ' + ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][i] + '</title></rect>'; }); // v216: tap a day for its recap
    return o + '<line x1="' + X0 + '" x2="' + X1 + '" y1="' + Y1 + '" y2="' + Y1 + '" class="wkbase"/></svg>';
  }
  // v236 (Scott): the rolling chart fits the practice there is – it starts a few days before the first log and widens as
  // practice builds up, up to 90 days. span = a fixed number of days (0 = fit). Returns the window and its header label.
  function pgIso(t) { var d = new Date(t); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function pgAddD(s, n) { var d = new Date(Date.parse(s + 'T12:00:00')); d.setDate(d.getDate() + n); return pgIso(d.getTime()); }
  function pgRange(L, span) {
    var today = pgIso(Date.now()), cap = pgAddD(today, -89), first = null, start;
    (L || []).forEach(function (e) { if (!(e.min > 0)) return; var d = pgIso(Date.parse(e.date)); if (d <= today && (!first || d < first)) first = d; });
    if (span > 0) start = pgAddD(today, -(Math.min(90, span) - 1));
    else { start = first ? pgAddD(first, -3) : pgAddD(today, -27); if (start < cap) start = cap; if (start > pgAddD(today, -13)) start = pgAddD(today, -13); }
    var n = Math.round((Date.parse(today + 'T12:00:00') - Date.parse(start + 'T12:00:00')) / 864e5) + 1;
    var label = span > 0 ? 'Last ' + n + ' days' : n < 14 ? 'Last ' + n + ' days' : n < 84 ? 'Last ' + Math.round(n / 7) + ' weeks' : 'Last 3 months';
    return { start: start, today: today, n: n, first: first, span: span > 0 ? span : 0, label: label };
  }
  function monthsSVG(L, who, P, tall, nr, weekTgt, R) { var VH = tall ? 380 : 172;
    var iso = pgIso, addD = pgAddD;
    var atNoon = function (s) { return Date.parse(s + 'T12:00:00'); };
    R = R || pgRange(L, 0);
    var today = R.today, start = R.start;
    // v238 (Scott): a fading average instead of a rolling 7-day total – each day's practice counts half as much 3 days
    // later, shown as minutes a week, so the bands narrow within days when practice stops and don't dip on one rest day.
    // It averages over the days logged so far (at least 3), so the first week isn't a fill-up ramp. Tournament and
    // practice-round days (rounds tagged in the app, plus one day between two of them) hold it flat at the level before
    // – no dip while she's playing, no spike from warm-ups logged those days. v239: the shaded blocks are hidden.
    var A = Math.pow(0.5, 1 / 3), from = start, t;
    if (R.first) { var f0 = R.first > addD(start, -30) ? R.first : addD(start, -30); if (f0 < from) from = f0; }
    var raw = {}, order = []; t = from;
    while (t <= today) { raw[t] = { g: pgEmpty(), tot: 0, tr: 0, tour: false, les: false, golf: false }; order.push(t); t = addD(t, 1); }
    // v272 (Scott): a tournament day fills at your average from the two weeks before (MYGAME.tourPractice), so the bands carry on at that
    // pace – no stripes, no dip; a dot on the baseline marks each tournament day. Practice-round days still hold it flat.
    L.forEach(function (e) { var d = iso(Date.parse(e.date)), r = raw[d]; if (!r || !(e.min > 0)) return; if (e.kind === 'tour') r.tr += e.min; r.g[pgOf(e.spoke)] += e.min; r.tot += e.min; if (e.kind === 'lesson') r.les = true; });
    finishedRoundsOf(who).forEach(function (r) { var pl = MYGAME.playOf(r); if (!pl) return; var d = iso(Date.parse(r.date)), x = raw[d]; if (!x) return; if (pl === 'tournament') x.tour = true; else x.golf = true; });
    var onC = function (x) { return x.golf || x.tour; }; // a day between two round days (tournament ones too) still holds the line
    order.forEach(function (d, i) { if (i && i < order.length - 1 && !onC(raw[d]) && onC(raw[order[i - 1]]) && onC(raw[order[i + 1]])) raw[d].bridge = true; });
    order.forEach(function (d) { if (raw[d].bridge) raw[d].golf = true; });
    var eg = pgEmpty(), kd = R.first && R.first < from ? 99 : 0, fade = {};
    order.forEach(function (d) { var r = raw[d];
      if (R.first && d >= R.first && !(r.golf && kd)) { eg = eg.map(function (v, i) { return v * A + r.g[i] * (1 - A); }); kd++; }
      var nrm = 1 - Math.pow(A, Math.max(kd, 3)); fade[d] = kd ? eg.map(function (v) { return v / nrm * 7; }) : pgEmpty(); });
    var days = []; t = start;
    while (t <= today) { var rec = raw[t], g = fade[t] || pgEmpty();
      days.push({ t: atNoon(t), d: t, g: g, tot: g.reduce(function (a, b) { return a + b; }, 0), tour: rec.tour, les: rec.les, golf: rec.golf });
      t = addD(t, 1);
    }
    var N = days.length, tgt = nr ? 0 : (weekTgt != null ? weekTgt : P.budget), mx = Math.max(60, tgt, Math.max.apply(null, days.map(function (d) { return d.tot; }))), step = mx > 420 ? 120 : 60, top = Math.ceil(mx / step) * step;
    var X0 = 34, X1 = 332, Y0 = 26, Y1 = VH - 22, x = function (i) { return X0 + (N <= 1 ? 0 : i / (N - 1) * (X1 - X0)); }, y = function (m) { return Y1 - m / top * (Y1 - Y0); };
    var last = days[N - 1] || { tot: 0, g: pgEmpty() };
    // v236: the curve starts on the first logged day – no made-up ramp from 0 before it (days before it in the window are left empty)
    var c0 = 0; if (R.first && R.first > start) { while (c0 < N - 1 && days[c0].d < R.first) c0++; }
    var o = '<svg class="wkchart" viewBox="0 0 340 ' + VH + '" role="img" aria-label="Practice, ' + esc(R.label.toLowerCase()) + ', fading average (recent days count more), minutes a week, by group, with tournaments, rounds and lessons" data-roll="fade" data-hold="' + days.filter(function (d) { return d.golf; }).length + '" data-tots="' + days.map(function (d) { return Math.round(d.tot); }).join(',') + '" data-n="' + N + '" data-from="' + start + '" data-c0="' + c0 + '" data-last="' + Math.round(last.tot) + '" data-g="' + last.g.map(function (v) { return Math.round(v); }).join(',') + '">';
    for (var u = 0; u <= top; u += step) o += '<line x1="' + X0 + '" x2="' + X1 + '" y1="' + y(u).toFixed(1) + '" y2="' + y(u).toFixed(1) + '" class="wkgrid"/><text x="' + (X0 - 4) + '" y="' + (y(u) + 3.5).toFixed(1) + '" class="wkax" text-anchor="end">' + u / 60 + 'h</text>';
    // draw a lightly smoothed monotone curve; data-last / data-g are today's fading average (minutes a week)
    var xs = function (i) { return x(i + c0); }, shown = days.slice(c0);
    if (R.first) {
      var held = shown.map(function (d) { return d.golf; }), gS = PRG.map(function (g, gi) { return pgSmooth3(shown.map(function (d) { return d.g[gi]; }), held); });
      var gPts = gS.map(function (ser) { return pgMonoSample(ser, 8); });
      var stack = []; PRG.forEach(function (g, gi) { var acc = gPts[gi].map(function (p, j) { return { i: p.i, v: (stack[gi - 1] ? stack[gi - 1][j].v : 0) + p.v }; }); stack.push(acc); });
      var zero = gPts[0].map(function (p) { return { i: p.i, v: 0 }; });
      PRG.forEach(function (g, gi) { var topv = stack[gi], bot = gi ? stack[gi - 1] : zero; if (gS[gi].every(function (v) { return v === 0; })) return;
        o += '<path d="' + pgPtsPath(topv, xs, y, 'M') + pgPtsPath(bot.slice().reverse(), xs, y, 'L') + 'Z" class="pg' + gi + ' band"/>'; });
      o += '<path d="' + pgPtsPath(stack[stack.length - 1], xs, y, 'M') + '" class="wktotal"/>';
    }
    if (tgt > 0) o += '<line x1="' + X0 + '" x2="' + X1 + '" y1="' + y(tgt).toFixed(1) + '" y2="' + y(tgt).toFixed(1) + '" class="wktgtline"/><text x="' + X1 + '" y="' + (y(tgt) - 4).toFixed(1) + '" class="wkax wktgtlab" text-anchor="end">target ' + hmS(tgt) + '</text>';
    days.forEach(function (d, i) { if (d.les) o += '<line x1="' + x(i).toFixed(1) + '" x2="' + x(i).toFixed(1) + '" y1="' + Y0 + '" y2="' + Y1 + '" class="wkles"/>'; });
    days.forEach(function (d, i) { if (d.tour) o += '<circle cx="' + x(i).toFixed(1) + '" cy="' + (Y1 + 4.5) + '" r="2.8" class="wktdot"><title>Tournament day</title></circle>'; }); // v272: a dot for each tournament day, like Trends
    // v236: date ticks fit the span – every Monday up to 5 weeks, every other Monday up to 9 weeks, then month names
    var tick = function (i, txt) { var xi = x(i); if (xi > X1 - 12) return; o += '<text x="' + xi.toFixed(1) + '" y="' + (VH - 6) + '" class="wkax wktick" text-anchor="middle">' + txt + '</text>'; };
    if (N <= 63) {
      var every = N <= 35 ? 1 : 2, mons = []; days.forEach(function (d, i) { if (new Date(d.t).getDay() === 1 && x(i) <= X1 - 12) mons.push(i); });
      mons.forEach(function (i, q) { if ((mons.length - 1 - q) % every) return; tick(i, new Date(days[i].t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })); });
    } else {
      var lastM = -1; days.forEach(function (d, i) { var dt = new Date(d.t), m = dt.getMonth();
        if (m !== lastM && (dt.getDate() === 1 || (i === 0 && dt.getDate() <= 7))) { tick(i, dt.toLocaleDateString(undefined, { month: 'short' })); lastM = m; }
        else if (m !== lastM) lastM = m; }); // mid-month start (e.g. 24 Aug) is not labelled, so Sep / Oct / Nov stay clear
    }
    return o + '<line x1="' + X0 + '" x2="' + X1 + '" y1="' + Y1 + '" y2="' + Y1 + '" class="wkbase"/></svg>';
  }
  // v206: the three views swipe (CSS scroll-snap); this keeps the dots in step and the view across re-renders
  function wkStart() { swipeCard('weekcard', 'wkpages', 'wkFull', 'wkPage'); swipeCard('prcard', 'prpages', 'prFull', 'prPage'); document.body.classList.toggle('wkopen', !!(view.wkFull || view.prFull)); }
  // v211: the swipe pages, full screen on body and swipe down to close – shared by This week and My Practice
  function swipeCard(cardId, pagesId, FK, PK) { var c = document.getElementById(pagesId); if (!c) return; var pg = view[PK] || 0;
    var card = document.getElementById(cardId), old = document.querySelectorAll('body > #' + cardId); [].forEach.call(old, function (x) { if (x !== card) x.remove(); });
    if (view[FK] && card && card.parentNode !== document.body) { var ph = document.createElement('div'); ph.className = 'wkph'; ph.style.height = card.offsetHeight + 'px'; card.parentNode.insertBefore(ph, card); document.body.appendChild(card); } // on <body>: iPhone pins "fixed" to the screen, not the page
    if (view[FK] && card) { var y0 = null, x0 = 0, dy = 0; // swipe down to close (only from the top, and only a mostly-down drag)
      card.addEventListener('touchstart', function (e) { if (card.scrollTop > 0) { y0 = null; return; } y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; dy = 0; }, { passive: true });
      card.addEventListener('touchmove', function (e) { if (y0 == null) return; dy = e.touches[0].clientY - y0; var dx = Math.abs(e.touches[0].clientX - x0); if (dx > Math.abs(dy)) { y0 = null; card.style.transform = ''; return; } if (dy > 0) card.style.transform = 'translateY(' + Math.min(dy, 240) * 0.6 + 'px)'; }, { passive: true });
      card.addEventListener('touchend', function () { if (y0 == null) return; y0 = null; if (dy > 90) { view[FK] = false; render(); } else card.style.transform = ''; }, { passive: true }); }
    if (pg) c.scrollLeft = pg * c.clientWidth;
    c.addEventListener('scroll', function () { var i = Math.round(c.scrollLeft / Math.max(1, c.clientWidth)); if (i === view[PK]) return; view[PK] = i;
      [].forEach.call(document.querySelectorAll('#' + cardId + ' .wkpdots i'), function (d, j) { d.classList.toggle('on', j === i); }); }, { passive: true }); }
  // v208 (Scott): one line on why the time is split the way it is – every group at least 20 %, extra for the leak, fading over 4 weeks
  function balanceLine(P) {
    var G = (P.groups || []).filter(function (g) { return g.boost; }).sort(function (a, b) { return b.share - a.share; }), pc = function (v) { return Math.round(v * 20) * 5 + '%'; };
    if (!G.length) return 'The line is each area\'s target. Time is spread evenly – at least 20% for each part of your game.';
    var by = new Date(Math.max.apply(null, G.map(function (g) { return g.evenBy; }))).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return 'At least 20% for each part of your game. Extra now: ' + G.map(function (g) { return g.name + ' ' + pc(g.share) + (g.why === 'coach' ? ' (lesson)' : ''); }).join(', ') +
      ' – back to even by ' + by + (G.every(function (g) { return g.why === 'coach'; }) ? '.' : ' unless your rounds still show it.');
  }
  function weekCardHTML(who, P, nr) {
    var off = view.wkOff || 0, L = practiceOf(who).concat(tourPracOf(who)), W = PLAN.week(P, L, Date.now(), off), page = view.wkPage || 0; // v269: + tournament rounds
    var lab = off === 0 ? 'This week' : off === 1 ? 'Last week' : 'Week of ' + new Date(W.start).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    var dots = []; for (var i = 5; i >= 0; i--) { var w = PLAN.week(P, L, Date.now(), i), q = w.target ? w.done / w.target : 0; dots.push('<i class="' + (q >= 1 ? 'full' : q >= 0.7 ? 'half' : '') + (i === off ? ' cur' : '') + '" title="' + (i === 0 ? 'This week' : i + ' weeks ago') + ': ' + MYGAME.hm(w.done) + '"></i>'); }
    if (nr) { W.rows = W.rows.map(function (r) { return { k: r.k, name: r.name, done: r.done, tour: r.tour, target: 0 }; }); dots = []; } // v215: just what was done
    var mx = Math.max.apply(null, W.rows.map(function (r) { return Math.max(r.target, r.done); }).concat([10]));
    var nav = '<span class="wknav"><button class="txt" data-act="wkoff" data-k="1" aria-label="Earlier week"' + (off >= 25 ? ' disabled' : '') + '>‹</button><b>' + esc(lab) + '</b><button class="txt" data-act="wkoff" data-k="-1" aria-label="Later week"' + (off ? '' : ' disabled') + '>›</button></span>';
    var legend = prLegend();
    var p1 = '<div class="wkpage" data-p="0"><div class="wkdots" aria-hidden="true">' + dots.join('') + '</div><div class="wkbars">';
    W.rows.forEach(function (r) { var got = !nr && r.done >= r.target;
      // v240 (Scott): no black target marks – the bar is the target (its length), filling up with what's done
      var tw = nr ? 100 : r.target / mx * 100, sc = nr ? 100 / mx : r.target ? 100 / r.target : 0, fw = Math.min(100, r.done * sc), tf = 0; // v272: tournament days fill like practice
      p1 += '<div class="wkrow' + (got ? ' got' : '') + '" data-k="' + r.k + '"><span class="wkname">' + esc(r.name) + '</span><span class="wkcell"><span class="wkbar" style="width:' + tw.toFixed(1) + '%"><i class="wkfill" style="width:' + fw.toFixed(1) + '%"></i>' + (tf > 0.05 ? '<i class="wkfill wktf" style="left:' + fw.toFixed(1) + '%;width:' + tf.toFixed(1) + '%"></i>' : '') + '</span></span>' +
        '<span class="wkval">' + (got ? '✓ ' : '') + (nr ? (r.done ? hmS(r.done) : '–') : hmS(r.done) + '<small> of ' + hmS(r.target) + '</small>') + '</span></div>'; });
    p1 += '</div>' + (W.tour ? '<p class="plintro wknote wktournote" id="wktour">Includes ' + esc(hmS(W.tour)) + ' for tournament days – your average from the two weeks before.</p>' : '') + (nr ? '' : '<p class="plintro wknote" id="wkbal">' + esc(balanceLine(P)) + '</p>') + '</div>';
    var p2 = '<div class="wkpage" data-p="1"><p class="wkpt">Each day, by group</p>' + weekDaysSVG(L, W, !!view.wkFull, tourDaysOf(who)) + legend + '</div>';
    var R3 = pgRange(L, view.wkSpan || 0); // v236: the chart fits the practice logged so far (up to 90 days); v238: fading average
    // v237: Fit (default) / 30 / 60 / 90 days
    var spans = '<div class="prchips wkspans" role="group" aria-label="How far back">' + [[0, 'Fit'], [30, '30d'], [60, '60d'], [90, '90d']].map(function (q) { var on = (view.wkSpan || 0) === q[0];
      return '<button class="prchip' + (on ? ' on' : '') + '" data-act="wkspan" data-v="' + q[0] + '" aria-pressed="' + on + '"' + (q[0] ? ' aria-label="Last ' + q[0] + ' days"' : ' aria-label="Fit to your practice"') + '>' + q[1] + '</button>'; }).join('') + '</div>';
    var p3 = '<div class="wkpage" data-p="2"><p class="wkpt">' + esc(R3.label) + ' · fading average</p>' + spans + monthsSVG(L, who, P, !!view.wkFull, nr, W.target, R3) + legend + '<p class="plintro wknote">Recent days count more · <span class="tdkey"></span> tournament day (fills at your average from the two weeks before) · <span class="leskey"></span> lesson' + (nr ? '' : ' · dashed = weekly target') + '</p></div>';
    var full = !!view.wkFull; // v207 (Scott): tap the card → full screen; swipe down, ✕ or Back to close; left / right still swipe
    return '<div class="card frost weekcard' + (full ? ' isfull' : '') + '" id="weekcard"' + (full ? ' role="dialog" aria-modal="true" aria-label="This week, full screen"' : ' data-act="wkfull" role="button" tabindex="0" aria-label="This week – tap for full screen"') + '>' +
      (full ? '<div class="wkgrab" aria-hidden="true"></div><button class="wkx" data-act="wkclose" id="wkclose" aria-label="Close">✕</button>' : '') + '<div class="planhead">' + nav + '<small id="wktot">' + hmS(W.done) + (nr ? ' logged' : ' of ' + hmS(W.target)) + '</small></div>' +
      '<div class="wkpages" id="wkpages" data-page="' + page + '">' + p1 + p2 + p3 + '</div>' +
      '<div class="wkpdots" aria-hidden="true">' + [0, 1, 2].map(function (i) { return '<i class="' + (i === page ? 'on' : '') + '"></i>'; }).join('') + '</div></div>';
  }
  function planData0(who) { return planData(who); }
  function planFocusKey(it) { var F = MYGAME.FOCUS[it.k] || [], f = /speed/i.test(it.focus) ? F.filter(function (x) { return /speed/i.test(x); })[0] : /start line/i.test(it.focus) ? F.filter(function (x) { return /start line/i.test(x); })[0] : /distance|short|long/i.test(it.focus) ? F.filter(function (x) { return /distance/i.test(x); })[0] : null; return f || F[0]; }
  // v233 (Scott): the latest round against the longer window (green ↗ may be turning around, red ↘ new / worse), then where the numbers come from
  function planRecHTML(it) { var r = it.rec;
    return (r && r.text ? '<span class="plrec ' + (r.dir === 'better' ? 'better' : 'worse') + '"><i aria-hidden="true">' + (r.dir === 'better' ? '↗' : '↘') + '</i>' + esc(r.text) + '</span>' : '') +
      (it.source ? '<span class="plsrc">' + esc(it.source) + '</span>' : ''); }
  // ---------- v280 (Scott): drills – the plan assigns one per item (drills.js), Swap changes it within the same group ----------
  var DRSWAP_KEY = 'golfsg.drswap.v1';
  function drSwapAll() { try { return JSON.parse(localStorage.getItem(DRSWAP_KEY) || '{}') || {}; } catch (e) { return {}; } }
  // swaps hold for the day, per player and area, then the plan assigns afresh
  function drSwapOf(who, k) { var S = drSwapAll()[String(who || '').toLowerCase()]; return S && S.d === localDayISO() && S.k ? +S.k[k] || 0 : 0; }
  function drSwapSave(A) { try { localStorage.setItem(DRSWAP_KEY, JSON.stringify(A)); } catch (e) {} }
  // id = the drill swapped away from: counted (S.n) so drills players keep skipping can be found later
  function drSwap(who, k, id) { var A = drSwapAll(), w = String(who || '').toLowerCase(), old = A[w] || {}, S = old.d === localDayISO() ? old : { d: localDayISO(), k: {}, n: old.n || {} };
    S.k = S.k || {}; S.n = S.n || {}; S.k[k] = (+S.k[k] || 0) + 1; if (id) S.n[id] = (S.n[id] || 0) + 1; A[w] = S; drSwapSave(A); }
  function planDrill(who, it) { if (typeof DRILLS === 'undefined' || !it) return null; try { return DRILLS.pick(it, practiceOf(who), drSwapOf(who, it.k)); } catch (e) { return null; } }
  function roPlanOn() { return !!(typeof CO !== 'undefined' && CO && CO.view); }
  function drillLineHTML(who, it, ro) {
    var X = planDrill(who, it); if (!X) return '';
    return '<div class="pldrill" data-drill="' + X.drill.id + '"><span class="pldrlbl">' + (X.swapped ? 'Swapped drill' : 'Drill') + '</span><b class="pldrname">' + esc(X.drill.name) + '</b>' +
      '<small class="pldrlv">' + esc(X.cat.name) + ' · ' + esc(X.levelName) + ' · goal ' + esc(DRILLS.goalText(X.drill, X.level)) + '</small>' +
      (ro ? '' : '<span class="pldrbtns"><button class="pldrhow" data-act="drillopen" data-v="' + X.drill.id + '|' + it.k + '">How to do it ›</button>' +
        (X.choices > 1 ? '<button class="pldrswap" data-act="drillswap" data-v="' + it.k + '|' + X.drill.id + '" aria-label="Swap for another ' + esc(X.cat.name.toLowerCase()) + ' drill">↻ Swap</button>' : '') + '</span>') + '</div>';
  }
  var DR_NEED_ICON = { green: '⛳', chip: '🌱', bunker: '🏖' };
  function drSheetHTML(who) {
    var V = view.drill, d = V && typeof DRILLS !== 'undefined' ? DRILLS.drill(V.id) : null; if (!d) return '';
    var c = DRILLS.cat(d.cat), logs = practiceOf(who), rec = DRILLS.levelOf(logs, d.id), H = DRILLS.runs(logs, d.id).slice(-5);
    var o = '<div class="csback" data-act="drclose"></div><div class="cssheet drsheet" id="drsheet" role="dialog" aria-modal="true" aria-labelledby="drh"><button class="wkx" data-act="drclose" aria-label="Close">✕</button>' +
      '<p class="drcat">' + esc(c.name) + ' · ' + DR_NEED_ICON[c.need] + ' ' + esc(DRILLS.NEED[c.need]) + ' · about ' + d.min + ' min</p><div class="cshead" id="drh">' + esc(d.name) + '</div>' +
      (typeof DRILLART !== 'undefined' ? '<figure class="drfig" id="drfig">' + DRILLART.svg(d.id, { label: d.name + ': how it is set up' }) + '</figure>' : '') + // v281: the drill in one picture, the words under it
      '<div class="prchips drlv" role="radiogroup" aria-label="Level">' + DRILLS.LV.map(function (n, i) { var on = V.lv === i + 1;
        return '<button class="prchip' + (on ? ' on' : '') + '" data-act="drlv" data-v="' + (i + 1) + '" role="radio" aria-checked="' + on + '">' + n + (rec === i + 1 ? ' ★' : '') + '</button>'; }).join('') + '</div>' +
      '<p class="drnote">★ Your level. Hit the goal two sessions running to move up.</p>' +
      '<dl class="drsteps"><dt>Set up</dt><dd>' + esc(d.setup) + ' <b>' + esc(DRILLS.setupOf(d, V.lv)) + '.</b></dd><dt>Do it</dt><dd>' + esc(d.how) + '</dd>' +
      '<dt>Goal</dt><dd id="drgoal">' + esc(DRILLS.goalText(d, V.lv)) + '</dd></dl>' +
      (H.length ? '<p class="drhist" id="drhist">Last ' + (H.length === 1 ? 'time' : H.length + ' times') + ': ' + H.map(function (r) { return '<span class="' + (r.hit ? 'hit' : '') + '">' + r.score + (r.lv !== V.lv ? '<small>' + DRILLS.LV[r.lv - 1].charAt(0) + '</small>' : '') + (r.hit ? ' ✓' : '') + '</span>'; }).join('') + '</p>' : '');
    if (roPlanOn()) return o + '</div>';
    var sc = V.score == null ? null : V.score;
    o += '<div class="edrow"><span>Score</span><span class="edstep"><button class="cssec" data-act="drscore" data-v="-1" aria-label="One less"' + (sc ? '' : ' disabled') + '>−</button><b id="drscore">' + (sc == null ? '–' : sc) + '<small> / ' + d.of + '</small></b><button class="cssec" data-act="drscore" data-v="1" aria-label="One more"' + (sc != null && sc >= d.of ? ' disabled' : '') + '>+</button></span></div>' +
      '<div class="edrow"><span>Minutes</span><span class="edstep"><button class="cssec" data-act="drmin" data-v="-5" aria-label="5 minutes less"' + (V.min > 5 ? '' : ' disabled') + '>−</button><b id="drmin">' + V.min + '</b><button class="cssec" data-act="drmin" data-v="5" aria-label="5 minutes more">+</button></span></div>' +
      '<button class="cspri csgo" data-act="drlog" id="drlog"' + (sc == null ? ' disabled' : '') + '>' + (sc == null ? 'Enter your score to log it' : 'Log drill') + '</button><button class="cslink2" data-act="drclose">Cancel</button></div>';
    return o;
  }
  // free practice: any drill from the library
  function drLibHTML(who) {
    if (!view.drLib || typeof DRILLS === 'undefined') return '';
    var L = DRILLS.library(practiceOf(who));
    return '<div class="csback" data-act="drlibx"></div><div class="cssheet drlib" id="drlib" role="dialog" aria-modal="true" aria-labelledby="drlibh"><button class="wkx" data-act="drlibx" aria-label="Close">✕</button>' +
      '<div class="cshead" id="drlibh">All drills</div><p class="csp">Free practice – pick any drill. Your plan still assigns one for each area.</p>' +
      L.map(function (g) { return '<p class="drgrp">' + DR_NEED_ICON[g.cat.need] + ' ' + esc(g.cat.name) + '</p><ul class="dylist drlist">' + g.drills.map(function (x) {
        return '<li><button class="drrow" data-act="drillopen" data-v="' + x.d.id + '|"><span><b>' + esc(x.d.name) + '</b><small>' + esc(DRILLS.LV[x.level - 1]) + ' · goal ' + esc(DRILLS.goalText(x.d, x.level)) + '</small></span><em>' + x.d.min + ' min ›</em></button></li>'; }).join('') + '</ul>'; }).join('') + '</div>';
  }
  function drAct(act, v) {
    var who = mgWho();
    switch (act) {
      case 'drillopen': { var q = String(v || '').split('|'), d = DRILLS.drill(q[0]); if (!d) return; view.drLib = false;
        var S8 = q[2] != null && q[2] !== '' ? sessOf(who) : null, x8 = S8 && S8.items[+q[2]];
        view.drill = { id: d.id, k: q[1] || DRILLS.cat(d.cat).spoke, lv: x8 && x8.drill === d.id ? x8.lv || 1 : DRILLS.levelOf(practiceOf(who), d.id), score: null, min: x8 ? x8.min : d.min, si: x8 ? +q[2] : null, sess: S8 && x8 ? S8.id : null }; render(); return; }
      case 'drillswap': { var q2 = String(v || '').split('|'); drSwap(who, q2[0], q2[1]); render(); return; }
      case 'drclose': view.drill = null; render(); return;
      case 'drlib': view.drLib = true; render(); return;
      case 'drlibx': view.drLib = false; render(); return;
      case 'drlv': if (view.drill) view.drill.lv = Math.max(1, Math.min(3, +v || 1)); render(); return;
      case 'drscore': { var V = view.drill, dd = V && DRILLS.drill(V.id); if (!dd) return; V.score = Math.max(0, Math.min(dd.of, V.score == null ? (+v > 0 ? DRILLS.goal(dd, V.lv) : 0) : V.score + (+v))); render(); return; } // the first + jumps to the goal
      case 'drmin': if (view.drill) view.drill.min = Math.max(5, Math.min(120, view.drill.min + (+v))); render(); return;
      case 'drlog': { var V2 = view.drill, d2 = V2 && DRILLS.drill(V2.id); if (!d2 || V2.score == null || roPlanOn()) return;
        var date = localDayISO() + 'T12:00:00', lst = practice(), R = DRILLS.afterScore(practiceOf(who), d2.id, V2.lv, V2.score, date);
        var en2 = { id: 'pr-' + Date.now().toString(36) + '-d', date: date, player: who, spoke: V2.k || DRILLS.cat(d2.cat).spoke, focus: DRILLS.focusOf(d2), min: V2.min, drill: d2.id, lv: V2.lv, score: V2.score };
        if (V2.sess && V2.si != null) { en2.sess = V2.sess; en2.si = V2.si; } lst.push(en2); // v281: a session item, logged on the phone
        savePractice(lst); view.drill = null;
        toast(R.up ? 'Level up! ' + d2.name + ' → ' + DRILLS.LV[R.after - 1] + ' 🎉' : R.down ? 'Logged – ' + d2.name + ' moves to ' + DRILLS.LV[R.after - 1] + ' for now' : R.hit ? 'Goal hit – ' + V2.score + '/' + d2.of + ' ✓' : 'Logged – ' + V2.score + '/' + d2.of);
        render(); return; }
    }
  }
  function planCardHTML(who, P) {
    P = P || planData(who); var hm = MYGAME.hm, T = P.tour, ed = view.tourEdit;
    var roPlan = !!(typeof CO !== 'undefined' && CO.view);
    var budge = P.budgetFrom === '30 days' ? 'Usual: ' + hm(P.budget) + ' a week' : P.budgetFrom === 'typical' ? 'Estimate: ' + hm(P.budget) + ' a week' : P.budgetFrom === 'blend' ? 'About ' + hm(P.budget) + ' a week' : 'Fits the week once practice is logged';
    var h = '<div class="card frost plancard" id="plancard"><div class="planhead"><b>This week</b><small>' + (roPlan ? esc(budge) : (P.budgetFrom === '30 days' ? 'Your usual: ' + hm(P.budget) + ' a week' : P.budgetFrom === 'typical' ? '<button class="txt typedit" data-act="typedit">Your estimate: ' + hm(P.budget) + ' a week ›</button>' : P.budgetFrom === 'blend' ? '<button class="txt typedit" data-act="typedit">About ' + hm(P.budget) + ' a week ›</button>' : 'Log practice and this fits your week')) + '</small></div>' +
      (roPlan ? '' : '<p class="plintro" id="plintro">Start at the top whenever you have time, then tap <b>Log</b>. Skip one and it moves up; do it and it drops down.</p>'); // v204, v232
    // the next tournament – Big shifts the last week to sharpening, Regular changes nothing
    if (ed) h += '<div class="tourform" id="tourform"><label>Next tournament <input type="date" id="tourdate" min="' + localDayISO() + '" value="' + esc(ed.date || '') + '"></label>' +
      '<div class="prchips" role="group" aria-label="How big">' + [['big', 'Big'], ['reg', 'Regular']].map(function (x) { var on = (ed.big ? 'big' : 'reg') === x[0]; return '<button class="prchip' + (on ? ' on' : '') + '" data-act="tourbig" data-v="' + x[0] + '" aria-pressed="' + on + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<p class="help tourhelp">Big (state, a college showcase): the last week sharpens – speed, short game, wedges. Regular: practice as normal.</p>' +
      '<div class="tourbtns">' + (tourOf(who) ? '<button class="txt" data-act="tourdel">Remove</button>' : '') + '<button class="txt" data-act="tourcancel">Cancel</button><button class="primary" data-act="toursave" id="toursave"' + (ed.date ? '' : ' disabled') + '>Save</button></div></div>';
    else if (typeof CO !== 'undefined' && CO.view) h += T ? '<p class="tourrow" id="tourrow">🏆 ' + (T.big ? 'Big tournament' : 'Tournament') + ' · ' + esc(new Date(T.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })) + ' · ' + (T.days === 0 ? 'today' : T.days === 1 ? 'tomorrow' : 'in ' + T.days + ' days') + '</p>' : '';
    else h += T ? '<button class="tourrow" data-act="touredit" id="tourrow">🏆 ' + (T.big ? 'Big tournament' : 'Tournament') + ' · ' + esc(new Date(T.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })) + ' · ' + (T.days === 0 ? 'today' : T.days === 1 ? 'tomorrow' : 'in ' + T.days + ' days') + '<span>Edit</span></button>'
      : '<button class="tourrow add" data-act="touredit" id="tourrow">+ Add your next tournament</button>';
    if (T && T.msg) h += '<p class="planmsg' + (T.mode === 'sharpen' ? ' sharp' : '') + '" id="planmsg">' + esc(T.msg) + '</p>';
    var roPlan = !!(typeof CO !== 'undefined' && CO.view);
    var row = function (it, i) { return '<li class="planitem' + (it.coach ? ' coach' : '') + (it.maint ? ' maint' : '') + '" data-k="' + it.k + '"><span class="pin">' + (i + 1) + '</span><div class="pltext"><small>' + esc(it.name) + (it.coach ? ' · coach homework' : it.optional ? '' : it.maint ? ' · keep it sharp' : '') + '</small><b>' + esc(it.focus) + '</b>' +
      (it.why ? '<span class="plwhy">' + esc(it.why) + '</span>' : '') + planRecHTML(it) + (it.coach && it.doneToday ? '<span class="pldoneit">✓ done today</span>' : '') + (it.typeTip ? '<span class="pltip">' + esc(it.typeTip) + '</span>' : '') + drillLineHTML(who, it, roPlan) + '</div>' +
      '<div class="plright"><span class="plmin">' + it.min + ' min</span>' + (roPlan ? '' : '<button class="plbtn" data-act="planlog" data-v="' + it.k + '|' + esc(planFocusKey(it)) + '|' + it.min + '">Log</button>') + '</div></li>'; };
    if (!P.due) h += '<div class="planahead" id="planahead"><b>You\'re ahead this week 👍</b><span>Nothing\'s overdue. If you have time, these help most:</span></div>';
    if (P.items.length) h += '<ol class="planlist" id="planlist">' + P.items.map(function (it, i) { return P.due && it.optional && !P.items[i - 1].optional ? '<li class="plsep">When you have time</li>' + row(it, i) : row(it, i); }).join('') + '</ol>';
    var dn = P.done.filter(function (x) { return !x.optional && (x.doneToday || (x.lastDays != null && x.lastDays <= 7)); }); // v204: not the ones listed above
    if (dn.length) h += '<p class="plddone" id="pldone">✓ ' + dn.map(function (x) { return esc(x.name) + (x.doneToday ? ' today' : ''); }).join(' · ') + '</p>';
    if (!roPlan && typeof DRILLS !== 'undefined') h += '<button class="txt pldrlib" data-act="drlib" id="pldrlib">All drills · free practice ›</button>'; // v280
    h += '</div>';
    return h;
  }
  // ---------- v221 (Scott): the Practice page from the top down – your week ahead, your game and your training, this week, more ----------
  var WA_KEY = 'golfsg.wkahead.v1';
  function waStore() { try { return JSON.parse(localStorage.getItem(WA_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function waSeen(who) { return waStore()[(who || '').toLowerCase()] || null; }
  function waMark(who, P) { var S = waStore(); S[(who || '').toLowerCase()] = { wk: WA.mondayOf(Date.now()), t: Date.now(), tg: P ? P.weekMin : {} }; try { localStorage.setItem(WA_KEY, JSON.stringify(S)); } catch (e) {} }
  // the plan as it stood at a moment (last Monday): only what was known then
  function planAt(who, t) {
    var tst = null; try { tst = SGTUI.planTest(who); } catch (e) {} if (tst && Date.parse(tst.date) >= t) tst = null;
    var before = function (x) { return Date.parse(x.date) < t; };
    return PLAN.build({ rounds: finishedRoundsOf(who).filter(before), logs: practiceOf(who).filter(before), SG: SG, MYGAME: MYGAME, bl: myBench(who), test: tst, trends: null, now: t - 1, tour: null, typical: typicalOf(who) });
  }
  // shown the first time you open Practice on or after Monday, until ✕ / Start this week / you log practice that week;
  // back again (marked "Updated") if a round since then moved any area's target 15+ min
  function waState(who, P) {
    if (!recsOn(who) || !finishedRoundsOf(who).length) return null;
    if (typeof CO !== 'undefined' && CO && CO.ctx) return { upd: false, review: true }; // v232: coach always sees the week-ahead summary
    var wk = WA.mondayOf(Date.now()), seen = waSeen(who), loggedThisWeek = practiceOf(who).some(function (e) { return Date.parse(e.date) >= wk && e.min > 0; });
    if (!seen || seen.wk !== wk) return loggedThisWeek && !view.waForce ? null : { upd: false };
    var late = finishedRoundsOf(who).filter(function (r) { return Date.parse(r.date) > seen.t - 864e5 && Date.parse(r.updated || r.date) > seen.t; }).sort(function (a, b) { return Date.parse(b.date) - Date.parse(a.date); })[0];
    if (late && WA.changed(seen.tg, P.weekMin)) return { upd: true, day: new Date(late.date).toLocaleDateString(undefined, { weekday: 'long' }) };
    return view.waForce ? { upd: false } : null;
  }
  function weekAheadHTML(who, P) {
    var st = waState(who, P); if (!st) return '';
    var wk = WA.mondayOf(Date.now()), A = WA.ahead({ rounds: finishedRoundsOf(who), logs: practiceOf(who), SG: SG, MYGAME: MYGAME, PLAN: PLAN, bl: myBench(who), now: Date.now(), cur: P.weekMin, last: planAt(who, wk - 7 * 864e5).weekMin });
    var d0 = new Date(wk), d1 = new Date(wk + 6 * 864e5), md = function (d) { return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };
    var mx = Math.max.apply(null, A.rows.map(function (r) { return r.target; }).concat([10])), did = {};
    PLAN.week(P, practiceOf(who), Date.now(), 0).rows.forEach(function (r) { did[r.k] = r.done; }); // v240: this week so far, filling each target bar
    var review = !!(st.review || (typeof CO !== 'undefined' && CO && CO.view));
    var o = '<div class="card frost wacard" id="wacard" role="region" aria-label="Your week ahead">' + (review ? '' : '<button class="wax" data-act="waclose" id="waclose" aria-label="Close">✕</button>') +
      '<span class="waeye">' + (st.upd ? 'Updated after ' + esc(st.day) + '\'s round' : 'Your week ahead · ' + esc(md(d0)) + '–' + esc(d1.getMonth() === d0.getMonth() ? String(d1.getDate()) : md(d1))) + '</span><h2 id="wahead">' + esc(A.head) + '</h2>';
    A.lines.forEach(function (L) { o += '<div class="waline ' + (L.good ? 'good' : 'bad') + '"><i aria-hidden="true">' + (L.good ? '✅' : '⚠️') + '</i><span><b>' + esc(L.title) + '</b><small>' + esc(L.text) + '</small></span></div>'; });
    o += '<div class="wasec"><b>This week\'s targets</b><span>' + esc(hmS(A.total)) + (Math.abs(A.total - A.totalLast) < 5 ? ' · same as last week' : ' · ' + (A.total > A.totalLast ? 'up ' : 'down ') + hmS(Math.abs(A.total - A.totalLast))) + '</span></div><div class="wabars">';
    A.rows.forEach(function (r) {
      var dm = '−' + hmS(-r.delta), done = did[r.k] || 0, got = done >= r.target;
      var tag = r.delta > 0 ? '<em class="wach up">▲ +' + hmS(r.delta) + '</em>' : r.keep ? '<em class="wach keep">' + (r.delta < 0 ? dm + ' · ' : '') + 'keep going</em>' : r.delta < 0 ? '<em class="wach">' + dm + '</em>' : '<em class="wach">–</em>';
      // v240 (Scott): the bar is the target (its length), filling with what's done this week – no black marks; times as 1h 55m
      o += '<div class="warow' + (got ? ' got' : '') + '" data-k="' + r.k + '"><span class="wan">' + esc(r.name) + '</span><span class="wacol"><span class="wabar" style="width:' + (r.target / mx * 100).toFixed(1) + '%"><i class="wafill" style="width:' + Math.min(100, done / r.target * 100).toFixed(1) + '%"></i></span>' +
        '<small class="wav">' + (got ? '✓ ' : '') + hmS(done) + ' of ' + hmS(r.target) + '</small></span>' + tag + '</div>'; });
    o += '</div><p class="wawhy" id="wawhy">' + esc(A.why) + '</p>' + (review ? '' : '<button class="primary wago" data-act="wago" id="wago">▶ Start this week</button>') + '</div>';
    return o;
  }
  function gapCardHTML(who) {
    var G = WA.gaps({ rounds: finishedRoundsOf(who), logs: practiceOf(who), SG: SG, MYGAME: MYGAME, bl: myBench(who), now: Date.now() });
    if (!G.rounds) return '';
    var mxL = Math.max.apply(null, G.rows.map(function (r) { return r.lost || 0; }).concat([1])), mxP = Math.max.apply(null, G.rows.map(function (r) { return r.week; }).concat([30]));
    var f1 = function (v) { return (Math.round(v * 10) / 10).toFixed(1); }, rc = recsOn(who);
    var head = rc ? G.head : G.head.replace(/ – .*$/, '');
    var o = '<div class="card frost gapcard" id="gapcard"><span class="tkeye">Your game and your training</span><h2 id="gaphead">' + esc(head) + '</h2>' +
      '<p class="gaplede">From your rounds (last 3 months) and your practice (last 30 days).</p><div class="gapkey"><span><i class="gl"></i>Strokes lost a round</span><span><i class="gp"></i>Practice a week</span></div>';
    G.rows.forEach(function (r) {
      var ar = r.arrow === 'up' ? ['↑', 'up', 'better in your rounds lately'] : r.arrow === 'down' ? ['↓', 'down', 'worse in your rounds lately'] : r.arrow === 'flat' ? ['→', 'flat', 'no change yet'] : ['·', 'none', 'not enough shots yet'];
      var lv = r.lost == null ? '–' : r.lost >= 0.05 ? f1(r.lost) : r.lost <= -0.05 ? 'gaining' : 'even';
      o += '<div class="gaprow" data-k="' + r.k + '"><span class="gapn"><b>' + esc(r.name) + '</b><i class="gapar ' + ar[1] + '" title="' + ar[2] + '" aria-label="' + ar[2] + '">' + ar[0] + '</i></span>' +
        '<span class="gapb"><span class="gbar"><i class="gl" style="width:' + (Math.max(0, r.lost || 0) / mxL * 100).toFixed(1) + '%"></i></span><em class="' + (r.lost >= 0.05 ? 'lost' : '') + '">' + lv + '</em></span>' +
        '<span class="gapb"><span class="gbar"><i class="gp" style="width:' + Math.min(100, r.week / mxP * 100).toFixed(1) + '%"></i></span><em>' + (r.week ? hmS(r.week) : '–') + '</em></span></div>'; });
    return o + '<p class="gapfoot">↑ better · → no change yet · ↓ worse – your last 30 days of rounds against the months before.</p></div>';
  }
  function moreHTML(who, D) {
    var m = view.prMore || null, row = function (k, t) { return '<button class="morerow' + (m === k ? ' open' : '') + '" data-act="prmore" data-v="' + k + '" id="more' + k + '" aria-expanded="' + (m === k) + '"><span>' + t + '</span><i aria-hidden="true">›</i></button>'; };
    var o = '<div class="card frost morecard" id="morecard">' + row('recent', 'Recent practice') + (m === 'recent' ? recentDaysHTML(practiceOf(who)) || '<p class="help">Nothing logged yet.</p>' : '') +
      row('play', 'Playing and practice by week') + '</div>';
    if (m === 'play') o += playingCardHTML(who, D, true);
    return o;
  }
  function practicePageHTML() {
    var who = mgWho(), D = mgData(who), coach = !!(typeof CO !== 'undefined' && CO.view);
    var h = '<div class="frostpage theme-sky mygamepage practicepage" id="practicepage"><div class="topbar frost"><button class="txt frostbtn" data-act="home" id="prback">‹ Home</button><div class="title"><b>Practice</b><span>' + esc(who || '') + '</span></div><span class="tbsp"></span></div>';
    var P = planData(who), rc = recsOn(who);
    if (coach) {
      // v232: read-only review – the athlete's spider, week ahead, gaps, plan and volume charts; no logging
      h += practiceCardHTML(who, D, 'spider') + (rc ? weekAheadHTML(who, P) + gapCardHTML(who) + planCardHTML(who, P) + weekCardHTML(who, P) : gapCardHTML(who) + weekCardHTML(who, P, true));
      h += moreHTML(who, D);
      return h + '</div>';
    }
    h += PTUI.bar(); // v312: a timer in progress sits on its own bar at the top
    h += '<div class="prtop"><button class="primary prbig" data-act="ptopen" id="prsess">' + (PTUI.bar() ? '▶ Back to practice' : '▶ Start practice') + '</button><button class="glass prbig2" data-act="prlog" id="prbig">+ Log practice</button></div>' + quickRowHTML('prqrow', [['report', 'grep', 'Report'], ['trends', 'gotrends', 'Trend']]); // v198; v205: start a session
    // v221: your week ahead (Mondays) · your game and your training · this week · more
    h += rc ? weekAheadHTML(who, P) + gapCardHTML(who) + typicalCardHTML(who, P) + planCardHTML(who, P) + weekCardHTML(who, P) : gapCardHTML(who) + typicalCardHTML(who, P) + weekCardHTML(who, P, true); // v215: no list, sessions or targets
    h += prSheetHTML(who) + grSheetHTML() + (view.pdf && view.pdf.kind === 'game' ? pdfHTML() : '');
    h += moreHTML(who, D);
    h += modeRowHTML(who, 'prmode'); // v209: turn the practice plan off (just stats)
    return h + '</div>';
  }
  // ---------- v194: the Trends page – practice vs strokes gained, and where each area is heading ----------
  function trendsData(who) {
    var all = rounds.filter(function (r) { return samePlayer(r.player || playerName(), who); }), bl = myBench(who);
    // a test's strokes per shot × how many of those shots you face in a round (from your recent rounds)
    var sh = MYGAME.build(all, SG, { period: '3m', baseline: bl }).cur, per = function (ks) { var n = 0; sh.spokes.forEach(function (x) { if (ks.indexOf(x.k) >= 0) n += x.n; }); return sh.rounds ? n / sh.rounds : 0; };
    var mult = { putting: ['putt', per(['lag', 'short'])], chipping: ['chip', per(['chip'])], bunker: ['bunker', per(['bunker'])], wedge: ['wedges', per(['wedges'])] };
    var tests = (SGTUI.trendTests ? SGTUI.trendTests(who) : []).map(function (t) { var a = {}; Object.keys(t.perShot).forEach(function (c) { var m = mult[c]; if (m && t.perShot[c] != null && m[1]) a[m[0]] = t.perShot[c] * m[1]; }); return { date: t.date, area: a }; });
    var pr = practiceOn(who); // v209: practice off → Trends from rounds alone
    var bs = baselineRec(who); // v307 coach view too; v305: the setup baseline is the starting point
    return TRENDS.build(all, pr ? practiceOf(who) : [], SG, MYGAME, { bl: bl, weeks: 26, tests: tests, roundsOnly: !pr, baseline: bs ? { data: BASELINE.forTrends(bs, bl), BL: BASELINE } : null });
  }
  // v197: tap a dot; v258 (Scott): a dot is one round – its date, course, tournament or not, and its number
  function trWeekHTML(TD, A, total) {
    var T = view.trTap; if (!T || T.k !== A.k) return ''; var p = (A.pts || []).filter(function (q) { return q.id === T.id; })[0]; if (!p) return '';
    var sgf = function (v) { return Math.abs(v) < 0.05 ? '0.0' : (v > 0 ? '+' : '−') + Math.abs(v).toFixed(1); };
    var val = total ? String(Math.round(p.v * 10) / 10) + (p.holes < 18 ? ' (' + p.holes + ' holes, as 18)' : '') : sgf(p.v) + (p.holes < 18 ? ' (' + p.holes + ' holes, per 18)' : '');
    if (p.base) { var bd = new Date(p.t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); // v305
      return '<div class="trwk" id="trwk"><div class="trwkh"><b>' + esc('Your baseline · ' + bd) + '</b><button class="txt" data-act="trwk" data-v="" aria-label="Close">✕</button></div><ul>' +
        '<li><span>' + (total ? 'Expected score from your handicap' : 'Estimated from your handicap') + '</span><b>' + esc(total ? String(Math.round(p.v * 10) / 10) : sgf(p.v)) + '</b></li><li><span>Counts as</span><b>3 rounds, less with each round you play – gone after 6</b></li></ul></div>'; }
    var head = new Date(p.t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + ' · ' + (p.course || 'Round');
    return '<div class="trwk" id="trwk"><div class="trwkh"><b>' + esc(head) + '</b><button class="txt" data-act="trwk" data-v="" aria-label="Close">✕</button></div><ul>' +
      '<li><span>' + (p.tour ? 'Tournament' : 'Round') + '</span><b>' + esc(val) + '</b></li><li><span>Average of the last 3 rounds then' + (p.bw > 0 ? ', with your baseline' : '') + '</span><b>' + esc(total ? String(Math.round(p.avg * 10) / 10) : sgf(p.avg)) + '</b></li></ul></div>';
  }
  var TR_ZOOM = [['8', '8 weeks', 8], ['13', '3 months', 13], ['26', '6 months', 26]];
  function trendsHTML() {
    var who = view.trWho || mgWho(), TD = trendsData(who), np = TR_NP = !practiceOn(who), nowSet = TRD_NOW = TD.now, z = TR_ZOOM.filter(function (x) { return x[0] === view.trZoom; })[0] || TR_ZOOM[0];
    var h = '<div class="frostpage theme-sky mygamepage trendspage" id="trendspage"><div class="topbar frost"><button class="txt frostbtn" data-act="trback" id="trback">‹ ' + (view.trFrom === 'practice' ? 'Practice' : view.trFrom === 'home' ? 'Home' : 'My Game') + '</button><div class="title"><b>Trends</b><span>' + esc(who || '') + '</span></div><span class="tbsp"></span></div>';
    // v218 (Scott): one dashed line, 3 weeks out – no band, no confidence
    // v260 (Scott): the text about the charts sits behind (i); a tap on a chart opens it full screen (sideways on a phone)
    var trInfoTxt = '<p class="trlede" id="trlede">Each dot is a round – <span class="trkey tour"></span>tournament, <span class="trkey"></span>other. Solid: the average of your last 3 rounds. Dashed: where you\'re heading over the next ' + TRENDS.CFG.ahead + ' weeks.' + (np ? '' : ' Practice underneath holds steady on playing days <span class="trkey golf"></span> – playing is practice.') + '</p>' +
      (TD.baseline ? '<p class="trpatience" id="trbase"><span class="trkey base"></span>Your baseline from setup starts every line. It counts as 3 rounds at first and fades out as you play – gone after 6 rounds.</p>' : '') +
      '<p class="trpatience" id="trpatience">The dashed line starts after ' + TRENDS.CFG.minRounds + ' rounds. Tap a dot to see the round. Tap a chart to see it full screen – on a phone it turns sideways.</p>' +
      '<p class="help muted trnote">The dashed line starts from the average of your last 3 rounds and leans toward your last short game test' + (np ? '' : ', then bends with your practice over the last 2 weeks against your normal week – playing days count as practice, and it counts more in an area where you\'re losing strokes') + '. Any one round can land well either side.</p>';
    h += '<div class="trtoprow"><div class="stseg mgseg trzoom" id="trzoom" role="group" aria-label="Zoom">' + TR_ZOOM.map(function (x) { var on = x === z; return '<button class="' + (on ? 'sel' : '') + '" data-act="trzoom" data-v="' + x[0] + '" aria-pressed="' + on + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<button type="button" class="infobtn trinfobtn" id="trinfobtn" data-act="trinfo" aria-expanded="' + !!view.trInfo + '" aria-controls="trinfo" aria-label="About these charts"><span>i</span></button></div>' +
      '<div class="infotext trinfo" id="trinfo"' + (view.trInfo ? '' : ' hidden') + '>' + trInfoTxt + '</div>';
    var end = TD.now + TRENDS.CFG.ahead * 7 * 864e5, endTxt = new Date(end).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    var card = function (A, total) {
      var nm = total ? 'Score' : A.name;
      if (!A.ok) {
        var left = Math.max(1, A.need - Math.floor(A.rounds + 1e-9));
        if (A.dataWeeks < 1) return '<div class="trcard2 frost trnone" data-k="' + A.k + '"><b>' + esc(nm) + '</b><span>' + esc(total ? 'Play a few rounds to start this trend' : 'Needs a few rounds with ' + A.name.toLowerCase() + ' shots') + '</span></div>';
        return '<div class="trcard2 frost trearly" data-k="' + A.k + '"><div class="trh"><b>' + esc(nm) + '</b><span class="trsoon">' + Math.min(A.rounds, A.need) + ' of ' + A.need + ' rounds</span></div>' +
          trTap(A, trendChartSVG(A, TD.weeks, z[2], total)) + (view.trFs === A.k ? '' : trWeekHTML(TD, A, total)) +
          '<p class="trfoot">' + (left === 1 ? '1 more round' : left + ' more rounds') + ' until the dashed line.</p></div>';
      }
      var f = function (v) { return total ? String(Math.round(v)) : (Math.abs(v) < 0.05 ? '0.0' : (v > 0 ? '+' : '−') + Math.abs(v).toFixed(1)); }, last = A.fc.length - 1;
      return '<div class="trcard2 frost" data-k="' + A.k + '"><div class="trh"><b>' + esc(nm) + '</b><span>' + (total ? '≈ ' : '') + esc(f(A.fc[last])) + ' by ' + esc(endTxt) + '</span></div>' +
        trTap(A, trendChartSVG(A, TD.weeks, z[2], total)) + (view.trFs === A.k ? '' : trWeekHTML(TD, A, total)) + '<p class="trfoot trwhy"><b>Why:</b> ' + esc(trWhy(A, total)) + '</p></div>';
    };
    h += card(TD.total, true) + TD.areas.map(function (A) { return card(A, false); }).join('');
    if (view.trFs) h += trFsHTML(TD, z, endTxt);
    return h + '</div>';
  }
  // v260 (Scott): a tap on a chart opens it full screen. On a phone held upright the chart is drawn sideways (turn the phone) and wider, so
  // the weeks spread out; "Upright" puts it back. Swipe down (or ✕, or Esc) closes it. Dots still open the round.
  function trTap(A, svg) { return '<div class="trtap" data-act="trfs" data-v="' + esc(A.k) + '" role="button" aria-label="' + esc((A.k === 'total' ? 'Score' : A.name) + ' – full screen') + '">' + svg + '</div>'; }
  function trFsRot() { var iw = window.innerWidth || 390, ih = window.innerHeight || 844; return ih > iw && view.trFsRot !== false; }
  function trFsHTML(TD, z, endTxt) {
    var k = view.trFs, total = TD.total && TD.total.k === k, A = total ? TD.total : TD.areas.filter(function (x) { return x.k === k; })[0];
    if (!A || (!A.ok && A.dataWeeks < 1)) { view.trFs = null; return ''; }
    var iw = window.innerWidth || 390, ih = window.innerHeight || 844, port = ih > iw, rot = trFsRot(), bw = rot ? ih : iw, bh = rot ? iw : ih;
    var H0 = TR_NP ? 122 : 232, cw = port && !rot ? 340 : Math.max(340, Math.round(H0 * (bw - 28) / Math.max(110, bh - (A.ok ? 112 : 84))), Math.round((bw - 28) / 2.2)); // never more than 2.2× (a big screen)
    var nm = total ? 'Score' : A.name, last = (A.fc || []).length - 1, f = function (v) { return total ? String(Math.round(v)) : (Math.abs(v) < 0.05 ? '0.0' : (v > 0 ? '+' : '−') + Math.abs(v).toFixed(1)); };
    return '<div class="trfs' + (rot ? ' rot' : '') + '" id="trfs" role="dialog" aria-modal="true" aria-label="' + esc(nm + ' chart, full screen') + '"><div class="trfsin">' +
      '<div class="trfstop"><b>' + esc(nm) + '</b><span>' + (A.ok && last >= 0 ? esc((total ? '≈ ' : '') + f(A.fc[last]) + ' by ' + endTxt) : '') + '</span>' +
      (port ? '<button type="button" class="trfsbtn" id="trfsrot" data-act="trfsrot">' + (rot ? '↺ Upright' : '↻ Sideways') + '</button>' : '') +
      '<button type="button" class="trfsbtn trfsx" id="trfsx" data-act="trfs" data-v="" aria-label="Close full screen">✕</button></div>' +
      '<div class="trfschart">' + trendChartSVG(A, TD.weeks, z[2], total, cw) + '</div>' + trWeekHTML(TD, A, total) +
      (A.ok ? '<p class="trfswhy"><b>Why:</b> ' + esc(trWhy(A, total)) + '</p>' : '') + '<p class="trfshint">Swipe down to close</p></div></div>';
  }
  // v218: the "Why" under each line, in plain words
  function trWhy(A, total) {
    var P = [], sgf = function (v) { return (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1); }, end = A.fc[A.fc.length - 1], from = total ? A.formScore : A.form, d = total ? from - end : end - from;
    var lp = A.pts && A.pts.length ? A.pts[A.pts.length - 1] : null; // v305: only the baseline so far / rounds blended with it
    P.push((lp && lp.base ? 'your baseline' : lp && lp.bw > 0 ? 'last rounds + baseline' : 'last 3 rounds') + (total ? ' ≈ ' + Math.round(from * 10) / 10 : ' ' + sgf(from)));
    if (A.test) { var age = Math.round((Date.now() - A.test.t) / 864e5 / 7); P.push('test ' + sgf(A.test.v) + (age >= 1 ? ', ' + age + ' wk old' : ', this week') + ' (counts ' + Math.round(A.gammaNow * 100) + '%)'); }
    if (A.usePr) { var m = Math.round(A.dX * 60 / 5) * 5; P.push(Math.abs(m) < 10 ? 'practice about normal' : 'practice ' + (m > 0 ? 'up ' : 'down ') + Math.abs(m) + ' min/week');
      if (Math.abs(m) >= 10 && A.room > 1.15) P.push('a weak spot, so it counts more'); }
    if (A.feelLast != null && Math.abs(A.feelLast) >= 0.5) P.push(A.feelLast > 0 ? 'sessions felt good' : 'sessions felt off');
    var lead = Math.abs(d) < (total ? 0.5 : 0.1) ? 'Holding steady – ' : d > 0 ? 'Improving – ' : 'Slipping – ';
    return lead + P.join(' · ');
  }
  var TRD_NOW = 0; // v258: the Trends page's "now" (TD.now) for the chart
  var TR_NP = false; // v209: practice off → no practice panel under the chart
  // v260: full screen chart – close with a swipe down (down as you hold the phone: sideways when the chart is), Esc; redraw on rotate
  (function () {
    var y0 = null, x0 = 0, d = 0, t0 = 0, el = null, rot = false, rz = 0, close = function () { view.trFs = null; view.trFsRot = null; render(); };
    document.addEventListener('touchstart', function (ev) { el = ev.target && ev.target.closest ? ev.target.closest('#trfs') : null; if (!el || ev.touches.length !== 1) { y0 = null; return; }
      y0 = ev.touches[0].clientY; x0 = ev.touches[0].clientX; d = 0; t0 = Date.now(); rot = el.classList.contains('rot'); el.style.transition = 'none'; }, { passive: true });
    document.addEventListener('touchmove', function (ev) { if (y0 == null || !el) return; var t = ev.touches[0]; d = Math.max(0, rot ? x0 - t.clientX : t.clientY - y0);
      el.style.transform = d ? (rot ? 'translateX(' + (-d) + 'px)' : 'translateY(' + d + 'px)') : ''; el.style.opacity = String(1 - Math.min(0.5, d / 700)); if (ev.cancelable) ev.preventDefault(); }, { passive: false });
    var end = function () { if (y0 == null || !el) return; var v = d / Math.max(1, Date.now() - t0), e = el; y0 = null; e.style.transition = 'transform .2s ease, opacity .2s ease';
      if (d > 100 || (d > 40 && v > 0.5)) { e.style.transform = rot ? 'translateX(-100%)' : 'translateY(100%)'; e.style.opacity = '0'; setTimeout(close, 190); } else { e.style.transform = ''; e.style.opacity = ''; } };
    document.addEventListener('touchend', end); document.addEventListener('touchcancel', end);
    document.addEventListener('keydown', function (ev) { if ((ev.key === 'Escape' || ev.key === 'Esc') && view.trFs && document.getElementById('trfs')) close(); });
    window.addEventListener('resize', function () { if (!view.trFs || !document.getElementById('trfs')) return; clearTimeout(rz); rz = setTimeout(render, 120); });
  })();
  // v240 (Scott): trend lines go through every point with soft corners – no pointy elbows, but every swing kept. A monotone cubic
  // (Fritsch–Carlson tangents, never overshoots a point, flat stays flat) with short handles (CORNER = 0.2 of each gap, a plain smooth
  // curve would be 1/3), so the line runs almost straight between points and only rounds off the turns.
  function monoPath(pts, corner) {
    var n = pts.length, f = function (v) { return v.toFixed(1); }, c = corner == null ? 0.2 : corner; if (n < 3) return pts.map(function (p, k) { return (k ? 'L' : 'M') + f(p[0]) + ' ' + f(p[1]); }).join('');
    var d = [], m = [], t = [], i;
    for (i = 0; i < n - 1; i++) { d[i] = pts[i + 1][0] - pts[i][0]; m[i] = d[i] ? (pts[i + 1][1] - pts[i][1]) / d[i] : 0; }
    t[0] = m[0]; t[n - 1] = m[n - 2]; for (i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
    for (i = 0; i < n - 1; i++) { if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; } var a = t[i] / m[i], b = t[i + 1] / m[i], h = a * a + b * b; if (h > 9) { var k3 = 3 / Math.sqrt(h); t[i] = k3 * a * m[i]; t[i + 1] = k3 * b * m[i]; } }
    var o = 'M' + f(pts[0][0]) + ' ' + f(pts[0][1]);
    for (i = 0; i < n - 1; i++) { var hc = d[i] * c; o += 'C' + f(pts[i][0] + hc) + ' ' + f(pts[i][1] + t[i] * hc) + ' ' + f(pts[i + 1][0] - hc) + ' ' + f(pts[i + 1][1] - t[i + 1] * hc) + ' ' + f(pts[i + 1][0]) + ' ' + f(pts[i + 1][1]); }
    return o;
  }
  // v258 (Scott): the chart runs on real dates – every round is its own dot on its day (gold = tournament, open = other rounds), the solid
  // line is the average of the last 3 rounds at each round, "today" is today, and the dashed line starts where the solid one ends.
  // Practice underneath is a smooth daily line (hours a week) that holds flat on playing days (small gold ticks).
  var TR_HATCH = 0;
  function trendChartSVG(A, weeks, Z, total, cw) {
    var np = TR_NP, early = !A.ok, FC = A.fc || [], DAYM = 864e5, now = TRD_NOW || Date.now();
    var N0 = weeks.length, H0 = Math.max(0, N0 - Z), t0 = weeks[H0], t1 = now + FC.length * 7 * DAYM + (FC.length ? 0 : 7 * DAYM);
    var CW = cw || 340, PH = 92, GAP = 18, T = 8, LX = 30, RX = 14, B = 22, H = T + PH * 2 + GAP + B, BOT = T + PH * 2 + GAP; if (np) { H = T + PH + B; BOT = T + PH; }
    var x = function (t) { return LX + (t - t0) * (CW - LX - RX) / (t1 - t0); }, xt = x(now), f1 = function (v) { return v.toFixed(1); };
    var pts = (A.pts || []).filter(function (p) { return p.t >= t0 && p.t <= now + DAYM; });
    var yv = pts.map(function (p) { return p.v; }).concat(pts.map(function (p) { return p.avg; }), FC, A.normY == null ? [] : [A.normY * (total ? -1 : 1)]);
    if (!yv.length) yv = total ? [70, 80] : [-1, 1];
    var lo = Math.min.apply(null, yv), hi = Math.max.apply(null, yv), pad = Math.max(0.3, (hi - lo) * 0.12);
    if (!total) { lo = Math.min(lo, -0.5); hi = Math.max(hi, 0.5); } lo -= pad; hi += pad;
    var ys = function (v) { return T + (hi - v) * PH / (hi - lo); };
    var PD = (A.pd || []).filter(function (p) { return p.t >= t0 - DAYM; }), pHi = Math.max(0.5, Math.max.apply(null, PD.map(function (p) { return p.h; }).concat([A.normX || 0]))) * 1.12, yp = function (v) { return T + PH + GAP + (pHi - v) * PH / pHi; };
    var normY = total ? -A.normY : A.normY;
    var o = '<svg class="trchart" viewBox="0 0 ' + CW + ' ' + H + '" role="img" aria-label="' + esc(A.name) + ': every round, the average of the last 3, practice, and where it\'s heading">';
    if (!early) o += '<rect x="' + f1(xt) + '" y="' + (T - 2) + '" width="' + f1(CW - RX - xt + 4) + '" height="' + (BOT - T + 4) + '" class="trfuture"/>';
    var stp = total ? (hi - lo > 12 ? 5 : 2) : (hi - lo > 2.5 ? 1 : 0.5);
    for (var g = Math.ceil(lo / stp) * stp; g <= hi + 1e-9; g += stp) { var gy = f1(ys(g)), zero = !total && Math.abs(g) < 1e-9;
      o += '<line x1="' + LX + '" x2="' + (CW - RX) + '" y1="' + gy + '" y2="' + gy + '" class="' + (zero ? 'trzero' : 'trgrid2') + '"/><text x="' + (LX - 4) + '" y="' + f1(ys(g) + 3.5) + '" text-anchor="end" class="trax">' + (total ? g : g > 0 ? '+' + (stp < 1 ? g.toFixed(1) : g) : g < 0 ? '−' + (stp < 1 ? (-g).toFixed(1) : -g) : '0') + '</text>'; }
    if (normY != null && isFinite(normY)) o += '<line x1="' + LX + '" x2="' + f1(xt) + '" y1="' + f1(ys(normY)) + '" y2="' + f1(ys(normY)) + '" class="trnorm"/>';
    // lessons – a marker through both panels on the lesson's day
    var lesDone = {}; (A.lessons || []).forEach(function (Ls, i) { (Ls || []).forEach(function (L) { var lt = L.t || weeks[i]; if (lesDone[L.id] || lt < t0 || lt > now + DAYM) return; lesDone[L.id] = 1; var lx = f1(x(lt));
      o += '<line x1="' + lx + '" x2="' + lx + '" y1="' + (T - 2) + '" y2="' + BOT + '" class="trles' + (L.change === 'big' ? ' big' : '') + '"/><text x="' + f1(x(lt) - 3) + '" y="' + (T + PH - 3) + '" text-anchor="end" class="trlestx">' + esc(L.change === 'big' ? L.what || 'Big change' : 'Lesson') + '</text>'; }); });
    // the solid line: the average of the last 3 rounds, at each round
    var hist = pts.map(function (p) { return [x(p.t), ys(p.avg)]; }); if (hist.length > 1) o += '<path d="' + monoPath(hist) + '" class="trsg"/>';
    if (!early && pts.length) {
      var st = [xt, ys(pts[pts.length - 1].avg)], M = [st].concat(FC.map(function (v, k) { return [x(now + (k + 1) * 7 * DAYM), ys(v)]; })), eP = M[M.length - 1];
      if (hist.length) o += '<path d="M' + f1(hist[hist.length - 1][0]) + ' ' + f1(hist[hist.length - 1][1]) + ' L' + f1(st[0]) + ' ' + f1(st[1]) + '" class="trsg"/>';
      o += '<path d="' + monoPath(M) + '" class="trmid"/><circle cx="' + f1(eP[0]) + '" cy="' + f1(eP[1]) + '" r="4" class="trend"/>';
    }
    // every round: gold = tournament, open = other rounds; tap for the round
    var sel = view.trTap && view.trTap.k === A.k ? view.trTap.id : null;
    pts.forEach(function (p) { if (p.base) { var bx = x(p.t), by = ys(p.v); o += '<path d="M' + f1(bx) + ' ' + f1(by - 5.5) + 'L' + f1(bx + 5.5) + ' ' + f1(by) + 'L' + f1(bx) + ' ' + f1(by + 5.5) + 'L' + f1(bx - 5.5) + ' ' + f1(by) + 'Z" class="trbase0' + (sel === p.id ? ' on' : '') + '"/>'; return; } // v305: the baseline – a diamond
      o += '<circle cx="' + f1(x(p.t)) + '" cy="' + f1(ys(p.v)) + '" r="' + (p.tour ? 4.6 : 4.2) + '" class="trdot2' + (p.tour ? ' tour' : '') + (sel === p.id ? ' on' : '') + '"/>'; });
    pts.forEach(function (p) { o += '<circle cx="' + f1(x(p.t)) + '" cy="' + f1(ys(p.v)) + '" r="11" class="trhit" data-act="trwk" data-v="' + A.k + '|' + esc(p.id) + '" role="button" aria-label="' + esc(new Date(p.t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' ' + (p.course || 'round')) + '"/>'; });
    o += '<line x1="' + f1(xt) + '" x2="' + f1(xt) + '" y1="' + (T - 4) + '" y2="' + BOT + '" class="trtoday"/><text x="' + f1(xt + 3) + '" y="' + (T + 7) + '" class="trax">today</text>';
    o += '<text x="' + (LX + 2) + '" y="' + (T + 10) + '" class="trpl">' + (total ? 'Score · lower is better' : 'Strokes gained / round') + '</text>';
    // practice: a smooth daily line, flat on playing days
    if (!np) { o += '<line x1="' + LX + '" x2="' + (CW - RX) + '" y1="' + f1(yp(0)) + '" y2="' + f1(yp(0)) + '" class="trbase"/>';
      [1, 2, 3, 5, 8].forEach(function (v) { if (v < pHi && (pHi < 4 || v !== 1) && (pHi < 7 || v !== 3)) o += '<text x="' + (LX - 4) + '" y="' + f1(yp(v) + 3.5) + '" text-anchor="end" class="trax">' + v + 'h</text>'; });
      if (A.normX) o += '<line x1="' + LX + '" x2="' + f1(xt) + '" y1="' + f1(yp(A.normX)) + '" y2="' + f1(yp(A.normX)) + '" class="trnormp"/>';
      PD.forEach(function (p) { if (p.golf && p.t >= t0) o += '<rect x="' + f1(x(p.t) - 1.6) + '" y="' + f1(yp(0) - 5) + '" width="3.2" height="5" rx="1" class="trgolf"/>'; });
      var PV = PD.filter(function (p) { return p.t >= t0; }), ph = PV.map(function (p, i) { var L = PV.slice(Math.max(0, i - 2), i + 3); return [x(p.t), yp(L.reduce(function (a, q) { return a + q.h; }, 0) / L.length)]; }); // drawn with a light 5-day smoothing
      // v272 (Scott): tournament days fill at your two-week average – no stripes; the round ticks along the bottom mark them
      if (ph.length > 1 && PV.some(function (p) { return p.h > 0.01; })) o += '<path d="' + monoPath(ph, 0.3) + '" class="trpr"/>';
      else o += '<text x="' + f1((LX + xt) / 2) + '" y="' + f1(yp(0) - PH / 2) + '" text-anchor="middle" class="trax">No ' + esc(total ? '' : A.name.toLowerCase() + ' ') + 'practice logged yet</text>';
      o += '<text x="' + (LX + 2) + '" y="' + (T + PH + GAP + 10) + '" class="trpl pr">Practice / week</text>'; }
    var lab = function (t) { return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); }, span = now - t0, n = 3;
    for (var k = 0; k < n; k++) { var lt = t0 + span * k / n; if (Math.abs(x(lt) - xt) < 44) continue; o += '<text x="' + f1(x(lt)) + '" y="' + (H - 6) + '" text-anchor="' + (k ? 'middle' : 'start') + '" class="trax">' + lab(lt) + '</text>'; }
    o += '<text x="' + f1(xt) + '" y="' + (H - 6) + '" text-anchor="middle" class="trax now">' + lab(now) + '</text>';
    if (FC.length && x(t1) - xt > 60) o += '<text x="' + (CW - RX) + '" y="' + (H - 6) + '" text-anchor="end" class="trax">' + lab(t1) + '</text>';
    return o + '</svg>';
  }
  // ---------- v216 (Scott): practice by day – the recap from This week, Recent practice one line per day, edit and delete ----------
  function dayKey(e) { return String(e.date || '').slice(0, 10); }
  function dayLabel(k, long) { var p = k.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]); return d.toLocaleDateString(undefined, long ? { weekday: 'long', month: 'long', day: 'numeric' } : { weekday: 'short', month: 'short', day: 'numeric' }); }
  function spokeOf(k) { return MYGAME.SPOKES.filter(function (x) { return x.k === k; })[0] || { k: k, name: k }; }
  function prWords(e) { var t = PR_TYPE.filter(function (x) { return x[0] === e.type; })[0], f = PR_FEEL.filter(function (x) { return x[0] === e.feel; })[0];
    var dr = e.drill && typeof DRILLS !== 'undefined' ? DRILLS.drill(e.drill) : null; // v280
    return [dr ? dr.name + (e.score != null ? ' ' + e.score + '/' + dr.of : '') + (e.lv ? ' · ' + DRILLS.LV[e.lv - 1] : '') : '', e.kind === 'lesson' ? 'Lesson' + (e.coach ? ' with ' + e.coach : '') + (e.change === 'big' ? ' · big change' : '') : '', t ? t[1] : '', f ? f[1] + ' ' + f[2] : ''].filter(Boolean).join(' · '); }
  function prTitle(e) { var sp = spokeOf(e.spoke), f = String(e.focus || ''); return f && f !== sp.name ? f : sp.name; }
  function byDay(logs) { var D = {}; logs.forEach(function (e) { if (!(e.min > 0)) return; var k = dayKey(e); (D[k] = D[k] || []).push(e); });
    return Object.keys(D).sort().reverse().map(function (k) { var L = D[k].sort(function (a, b) { return MYGAME.SPOKES.map(function (x) { return x.k; }).indexOf(a.spoke) - MYGAME.SPOKES.map(function (x) { return x.k; }).indexOf(b.spoke); });
      return { k: k, list: L, tot: L.reduce(function (t, e) { return t + e.min; }, 0) }; }); }
  // a thin bar of the day by group, in the This week colours
  function dayBarHTML(L, tot) { var g = pgEmpty(); L.forEach(function (e) { g[pgOf(e.spoke)] += e.min; });
    return '<span class="dybar">' + g.map(function (m, i) { return m ? '<i class="pg' + i + '" style="width:' + (m / tot * 100).toFixed(1) + '%"></i>' : ''; }).join('') + '</span>'; }
  function recentDaysHTML(logs) {
    var D = byDay(logs), n = view.prDays || 10, shown = D.slice(0, n); if (!D.length) return '';
    var o = '<div class="prlist prdays frost" id="prlist"><span class="tkeye">Recent practice</span>';
    shown.forEach(function (d) { var open = view.prOpen && view.prOpen[d.k], areas = [];
      d.list.forEach(function (e) { var nm = spokeOf(e.spoke).name; if (areas.indexOf(nm) < 0) areas.push(nm); });
      o += '<div class="prday' + (open ? ' open' : '') + '"><button class="prdayh" data-act="prday" data-v="' + d.k + '" aria-expanded="' + !!open + '"><span><b>' + esc(dayLabel(d.k)) + '</b><small>' + esc(areas.join(' · ')) + '</small></span><em>' + MYGAME.hm(d.tot) + '</em><i class="prchev" aria-hidden="true">›</i></button>';
      if (open) { o += '<div class="prdayb">' + d.list.map(function (e) { var sp = spokeOf(e.spoke), ask = view.prAsk === e.id;
        return '<div class="pritem2" data-id="' + esc(e.id) + '"><i class="pgdot pg' + pgOf(e.spoke) + '"></i><span><b>' + esc(sp.name) + '</b><small>' + esc([prTitle(e) !== sp.name ? prTitle(e) : '', prWords(e)].filter(Boolean).join(' · ')) + '</small></span><em>' + MYGAME.hm(e.min) + '</em>' +
          (typeof CO !== 'undefined' && CO.view ? '' : ask ? '<span class="pract"><button class="cswarn" data-act="prdelyes" data-v="' + esc(e.id) + '">Delete</button><button class="cslink" data-act="prdelno">Keep</button></span>'
            : '<span class="pract"><button class="pred" data-act="predit" data-v="' + esc(e.id) + '" aria-label="Edit ' + esc(prTitle(e)) + '">Edit</button><button class="prx" data-act="prdelask" data-v="' + esc(e.id) + '" aria-label="Delete ' + esc(prTitle(e)) + ' ' + e.min + ' min">×</button></span>') + '</div>'; }).join('') + '</div>'; }
      o += '</div>'; });
    if (D.length > n) o += '<button class="prmore" data-act="prmoredays" id="prmoredays">Show earlier days</button>';
    return o + '</div>';
  }
  // the recap of one day (tap a day on This week) and the edit sheet – both live on <body>
  function prSheets() {
    var old = document.getElementById('prsheets'); if (old) old.remove(); var x = '';
    if (view.wkDay != null && view.screen === 'practice') {
      var k = localDayISO(new Date(+view.wkDay)), D = byDay(practiceOf(mgWho()).filter(function (e) { return dayKey(e) === k; }))[0];
      if (D) x = '<div class="csback" data-act="wkdayclose"></div><div class="cssheet dysheet" id="dysheet" role="dialog" aria-modal="true" aria-label="Practice on ' + esc(dayLabel(k, true)) + '"><button class="wkx" data-act="wkdayclose" aria-label="Close">✕</button>' +
        '<div class="cshead">' + esc(dayLabel(k, true)) + '</div><p class="dytot"><b>' + MYGAME.hm(D.tot) + '</b> of practice</p>' + dayBarHTML(D.list, D.tot) +
        '<ul class="dylist">' + D.list.map(function (e) { var sp = spokeOf(e.spoke), w = prWords(e);
          return '<li><i class="pgdot pg' + pgOf(e.spoke) + '"></i><span><b>' + esc(sp.name) + '</b>' + (prTitle(e) !== sp.name ? '<small>' + esc(prTitle(e)) + '</small>' : '') + (w ? '<small>' + esc(w) + '</small>' : '') + '</span><em>' + MYGAME.hm(e.min) + '</em></li>'; }).join('') + '</ul></div>';
    }
    var E = view.prEdit; if (E && view.screen === 'practice') {
      var sp2 = spokeOf(E.spoke);
      x += '<div class="csback" data-act="preditx"></div><div class="cssheet" id="presheet" role="dialog" aria-modal="true"><div class="cshead">' + esc(sp2.name) + '</div>' + (E.focus && E.focus !== sp2.name ? '<p class="csp">' + esc(E.focus) + '</p>' : '') +
        '<label class="edrow"><span>Date</span><input type="date" id="predate" value="' + esc(E.date) + '" max="' + localDayISO() + '"></label>' +
        '<div class="edrow"><span>Minutes</span><span class="edstep"><button class="cssec" data-act="predmin" data-v="-5" aria-label="5 minutes less">−</button><b id="predmin">' + E.min + '</b><button class="cssec" data-act="predmin" data-v="5" aria-label="5 minutes more">+</button></span></div>' +
        (E.kind === 'lesson' ? '' : '<p class="prq">Kind of practice</p>' + prChips('predtype', 'x', PR_TYPE, E.type, 'Kind of practice') + '<p class="prq">How did it go?</p>' + prChips('predfeel', 'x', PR_FEEL, E.feel, 'How it went')) +
        '<button class="cspri csgo" data-act="predsave" id="predsave">Save</button><button class="cslink2" data-act="preditx">Cancel</button></div>';
    }
    if (view.screen === 'practice' || view.screen === 'session') x += drLibHTML(mgWho()) + drSheetHTML(mgWho()); // v280, v282
    if (x) document.body.insertAdjacentHTML('beforeend', '<div id="prsheets">' + x + '</div>');
  }
  function prDayAct(act, v) {
    switch (act) {
      case 'wkday': view.wkDay = +v; render(); return true;
      case 'wkdayclose': view.wkDay = null; render(); return true;
      case 'prday': view.prOpen = view.prOpen || {}; view.prOpen[v] = !view.prOpen[v]; view.prAsk = null; render(); return true;
      case 'prmoredays': view.prDays = (view.prDays || 10) + 10; render(); return true;
      case 'prdelask': view.prAsk = v; render(); return true;
      case 'prdelno': view.prAsk = null; render(); return true;
      case 'prdelyes': savePractice(practice().filter(function (e) { return e.id !== v; })); view.prAsk = null; toast('Practice deleted'); render(); return true;
      case 'predit': { var e = practice().filter(function (x) { return x.id === v; })[0]; if (!e) return true;
        view.prEdit = { id: e.id, spoke: e.spoke, focus: e.focus || '', kind: e.kind || 'practice', date: dayKey(e), min: e.min, type: e.type || null, feel: e.feel || null }; render(); return true; }
      case 'preditx': view.prEdit = null; render(); return true;
      case 'predmin': { var E = view.prEdit; E.date = (document.getElementById('predate') || {}).value || E.date; E.min = Math.max(5, Math.min(300, E.min + +v)); render(); return true; }
      case 'predtype': case 'predfeel': { var E2 = view.prEdit, val = String(v).split('|')[1], f = act === 'predtype' ? 'type' : 'feel'; E2.date = (document.getElementById('predate') || {}).value || E2.date; E2[f] = E2[f] === val ? null : val; render(); return true; }
      case 'predsave': { var E3 = view.prEdit, dt = (document.getElementById('predate') || {}).value || E3.date; if (!/^\d{4}-\d\d-\d\d$/.test(dt)) return true;
        savePractice(practice().map(function (x) { if (x.id !== E3.id) return x; var y = Object.assign({}, x, { date: dt + 'T12:00:00', min: E3.min }); if (E3.kind !== 'lesson') { if (E3.type) y.type = E3.type; else delete y.type; if (E3.feel) y.feel = E3.feel; else delete y.feel; } return y; }));
        view.prEdit = null; view.prOpen = view.prOpen || {}; view.prOpen[dt] = true; toast('Practice updated'); render(); return true; }
    }
    return false;
  }
  function practiceCardHTML(who, D, part) { // v194: part 'spider' = the My Practice card (My Game); 'rest' = Strokes lost vs practice + Recent practice (Practice page)
    var logs = practiceOf(who), PB = MYGAME.practiceBuild(logs, { period: D.period }), P = PB.period, logsT = logs.concat(tourPracOf(who)); // v269: the spider counts tournament rounds; strokes lost vs practice stays your own practice
    // v155: the chart is your practice LEVEL (builds with each session, fades without practice) against your benchmark group's average
    var LT = MYGAME.practiceLevelText(logsT, { period: P, bl: D.baseline, typical: typicalOf(who) }), ago = P.id === '30d' ? '30 days ago' : P.id === '3m' ? '3 months ago' : P.id === '1y' ? 'a year ago' : '';
    // v211 (Scott): three time frames – this week first, swipe for the last 30 days and the last 3 months; tap for full screen
    var PW = MYGAME.practiceWindows(logsT, { bl: D.baseline, typical: typicalOf(who) }), pg = Math.min(2, view.prPage == null ? (PW[0].cur.wk < 1 && PW[1].cur.wk >= 1 ? (view.prPage = 1) : 0) : view.prPage), full = !!view.prFull, bw = LT.level.bench.who;
    var short = function (t) { return t.replace(/ h /, 'h ').replace(/ min/, 'm').replace(/^(\d+) h$/, '$1h'); };
    var o = '<div class="mgchart prchart frost' + (full ? ' isfull' : '') + '" id="prcard"' + (full ? ' role="dialog" aria-modal="true" aria-label="My Practice, full screen"' : '') + '>' +
      (full ? '<div class="wkgrab" aria-hidden="true"></div><button class="wkx" data-act="prclose" id="prclose" aria-label="Close">✕</button>' : '') +
      '<div class="prcardh"><span class="tkeye">My Practice</span>' + (full || (typeof CO !== 'undefined' && CO.view) ? '' : '<button class="mgadd" data-act="prlog" id="prplus" aria-label="Log practice">+</button>') + '</div>' +
      '<div class="wkpages prpages" id="prpages"' + (full ? '' : ' data-act="prfull" role="button" tabindex="0" aria-label="My Practice – tap for full screen"') + '>';
    PW.forEach(function (W, i) {
      var svg = MYGAME.practiceLevelSVG(W.cur, W.prev, { R: 96, aria: W.label + ': practice by skill, against ' + bw, plainTour: W.id !== 'week' }); // v279 (Scott): stripes on This week only
      if (W.id === 'week') svg = svg.replace(/(<text class="plv"[^>]*>)([^<]*)\/wk</g, function (m0, t, v) { return t + v + '<'; }); // this week: real minutes, not a rate
      svg = svg.replace(/(<text class="plv"[^>]*>)([^<]*)</g, function (m0, t, v) { return t + short(v) + '<'; });
      o += '<div class="wkpage prpage" data-p="' + W.id + '"><small class="prper">' + esc(W.label) + '</small><h2' + (i === 0 ? ' id="prhead"' : '') + ' class="prh">' + esc(W.head) + '</h2>' +
        '<p class="prlede2"' + (i === 0 ? ' id="prlede"' : '') + '>' + esc(W.lede) + (W.typicalUntil ? ' <span class="prtyp">Includes your typical week before ' + (W.typicalFirst ? 'your first log (' : '') + esc(new Date(W.typicalUntil).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })) + (W.typicalFirst ? ').' : ', when you entered it.') + '</span>' : '') +
        (W.cur.tw >= 1 ? ' <span class="prtyp prtour">Includes ' + esc(MYGAME.hm(W.cur.tw)) + (W.id === 'week' ? '' : ' a week') + ' for tournament days (your average from the two weeks before).</span>' : '') + '</p>' + svg +
        '<div class="mglegend"><span><i class="lpc"></i>' + esc(W.label) + '</span>' + (W.cur.tw >= 1 && W.id === 'week' ? '<span><i class="ltour"></i>Tournament days</span>' : '') + (W.prev ? '<span><i class="lp"></i>' + esc(W.prevName) + '</span>' : '') +
        '<span><i class="lb"></i>' + esc(bw.charAt(0).toUpperCase() + bw.slice(1)) + ' a week</span></div></div>'; });
    o += '</div><div class="wkpdots prdots" aria-hidden="true">' + [0, 1, 2].map(function (i) { return '<i class="' + (i === pg ? 'on' : '') + '"></i>'; }).join('') + '</div>' +
      '<details class="prhow" id="prhow"' + (full ? ' open' : '') + '><summary>How these work</summary><p>This week is real minutes, Monday to today. The 30-day and 3-month pages are your average a week. The grey shape is the period before, so you can see what changed.</p>' +
      '<p>Before you entered your typical week, it fills in the 30-day and 3-month pages (less anything you’d already logged), so a new start doesn’t look empty. This week is your real logs only.</p>' +
      '<p>On a tournament day your practice fills at your own average from the two weeks before, skill by skill, so a tournament week doesn’t read as a drop. Here it shows striped; the other charts just carry on at that pace with a dot for each tournament day. Strokes lost vs practice time uses only your own practice.</p>' +
      '<p>The dashed ring is what ' + esc(bw) + ' practise in a week, about ' + LT.level.bench.h + ' h, split 40% full swing and 60% short game and putting. The average club golfer practises about ' + LT.clubH + ' h a week.</p></details>';
    o += '</div>';
    if (part === 'spider') return o; if (part === 'rest') o = '';
    var V = MYGAME.practiceVsGame(D.cur, PB.cur);
    if (V && !recsOn(who) && /^Practice more /.test(V.headline)) V.headline = V.gap.name + ': ' + Math.round(V.gap.lostShare * 100) + '% of lost strokes, ' + Math.round(V.gap.timeShare * 100) + '% of practice'; // v215: the comparison, no advice
    var vsPer = D.period.name + ' · ' + D.cur.rounds + ' round' + (D.cur.rounds === 1 ? '' : 's'); // v244 (Scott): the time frame this card covers
    if (V) o += '<div class="mgchart prvs frost" id="prvs"><span class="tkeye">Strokes lost vs practice time</span><small class="prvsper" id="prvsper">' + esc(vsPer) + '</small><h2 id="prvshead">' + esc(V.headline) + '</h2><p id="prvslede">' + esc(V.lede) + '</p>' +
      '<div class="prbars">' + V.rows.map(function (r) {
        return '<div class="prbar' + (r.k === V.gap.k && V.gap.lostShare - V.gap.timeShare >= 0.15 ? ' gap' : '') + '" data-spoke="' + r.k + '"><span>' + esc(r.name) + '</span>' +
          '<i class="bl"><u style="width:' + Math.round(r.lostShare * 100) + '%"></u></i><em>' + Math.round(r.lostShare * 100) + '%</em>' +
          '<i class="bt"><u style="width:' + Math.round(r.timeShare * 100) + '%"></u></i><em>' + Math.round(r.timeShare * 100) + '%</em></div>'; }).join('') +
      '</div><div class="mglegend"><span><i class="lls"></i>Share of strokes lost</span><span><i class="lpc"></i>Share of practice time</span></div></div>';
    o += recentDaysHTML(logs);
    return o;
  }
  // ---------- v212 (Scott): coach sharing – athletes' rounds, tests and practice reach their coach automatically ----------
  // sync.js does the talking to Firebase; this part is the screens. An athlete connects once with the team code; after that every
  // change goes up by itself (offline → it waits). A coach signs in, sees the Athletes list, taps a name, and is on that athlete's
  // My Game / Rounds / Practice / Trends / Stats – read-only, with "‹ Athletes · Name ▾" to jump to the next athlete on the same screen.
  var SYNCX = window.SYNC ? SYNC.create({ cfg: { apiKey: CFG.firebaseKey || '', db: CFG.liveDb || '', authBase: CFG.authBase, authBase2: CFG.authBase2, tokenBase: CFG.tokenBase } }) : null;
  var CO = { cache: {}, loaded: false, view: null, ctx: null, busy: false, err: null, last: 0, roToast: 0 };
  function syncOn() { return !!(SYNCX && SYNCX.ready()); }
  function coachOn() { return syncOn() && !!SYNCX.coach(); }
  function agoTxt(t) { var m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 60 * 24 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) === 1 ? 'yesterday' : Math.round(m / 1440) + ' days ago'; }
  // ---- athlete: what goes up, and when ----
  function syncSnap(who) {
    var fill = function (x) { if (x && !x.player) { x = JSON.parse(JSON.stringify(x)); x.player = who; } return x; };
    var bB = BASELINE.of(localStorage, who); return { profile: { bench: myBench(who), typical: typicalOf(who), tour: tourOf(who), mode: modeOf(who), baseline: bB ? { first: bB.first, cur: bB.cur } : null }, // v305: baseline
      rounds: finishedRoundsOf(who).map(fill), tests: sgTestsOf(who).map(fill), practice: practiceOf(who).map(fill),
      sim: simSessions().filter(function (x) { return samePlayer(x.player || playerName(), who); }).map(fill) }; // v246: sim dispersion sessions go to the coach too
  }
  var syncT = null;
  // v241 (Scott): send within a second of a save (was 4 s – closing the app in that gap left it waiting until the app was opened again)
  function syncDirty(delay) { if (!syncOn() || CO.view || !Object.keys(SYNCX.state().links).length) return; clearTimeout(syncT); syncT = setTimeout(function () { syncT = null; syncNow(); }, delay == null ? 800 : Math.min(delay, 1500)); }
  // v241: leaving the app (home button, lock, switching apps) sends anything waiting right away
  function syncLeave() { if (!syncOn() || CO.view) return; if (syncT) { clearTimeout(syncT); syncT = null; syncNow(); return; } var L = SYNCX.state().links; if (Object.keys(L).some(function (k) { return L[k].pending; })) syncNow(); }
  function syncNow() {
    if (!syncOn() || CO.view) return Promise.resolve(); var L = SYNCX.state().links;
    return Promise.all(Object.keys(L).map(function (k) { var who = L[k].player; return SYNCX.check(who).then(function (on) { return on ? SYNCX.flush(who, syncSnap(who)) : null; }).catch(function () {}); }))
      .then(function () { var s = document.getElementById('csstat'); if (s) s.textContent = shareStatus(SYNCX.link(playerName())); });
  }
  function shareStatus(L) { return !L ? '' : L.removed ? 'Your coach removed you from the team.' : L.pending ? 'Waiting for a signal to send…' : L.sent ? 'Up to date · sent ' + agoTxt(L.sent) : 'Up to date'; }
  // ---- read-only while a coach looks at an athlete: every save on this phone is skipped ----
  function roGuard() { if (!CO.view) return false; if (Date.now() - CO.roToast > 3000) { CO.roToast = Date.now(); toast('Viewing ' + (CO.ctx && CO.ctx.name || 'an athlete') + ' – read only'); } return true; }
  // ---- coach: the athletes on this phone (kept in IndexedDB – too big for localStorage with a whole team) ----
  function idb() { return new Promise(function (ok, no) { try { var r = indexedDB.open('golfsg-coach', 1); r.onupgradeneeded = function () { r.result.createObjectStore('kv'); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; } catch (e) { no(e); } }); }
  function idbGet(k) { return idb().then(function (d) { return new Promise(function (ok) { var q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = function () { ok(q.result || null); }; q.onerror = function () { ok(null); }; }); }).catch(function () { return null; }); }
  function idbSet(k, v) { return idb().then(function (d) { return new Promise(function (ok) { var t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = ok; t.onerror = ok; }); }).catch(function () {}); }
  function coKey() { var c = SYNCX && SYNCX.coach(); return c ? 'athletes:' + c.acc.uid : null; }
  function coSave() { var k = coKey(); if (k) idbSet(k, CO.cache); }
  function coLoad() { var k = coKey(); if (!k) return Promise.resolve(); return idbGet(k).then(function (v) { if (v && !CO.loaded) CO.cache = v; CO.loaded = true; }); }
  function coPull(quiet) {
    if (!coachOn() || CO.busy) return Promise.resolve(); CO.busy = true; if (!quiet && view.screen === 'athletes') coStatus();
    return coLoad().then(function () { return SYNCX.coachPull(CO.cache); }).then(function (P) {
      CO.busy = false; CO.err = null; CO.last = Date.now(); Object.keys(P.athletes).forEach(function (u) { var o = CO.cache[u]; if (o && o.seenAt && !P.athletes[u].seenAt) P.athletes[u].seenAt = o.seenAt; });
      CO.cache = P.athletes; coSave();
      if (CO.view && !CO.cache[CO.view]) { exitAthlete(); view.screen = 'athletes'; render(); return; }
      if (CO.view && P.changed.indexOf(CO.view) >= 0) { rounds = (CO.cache[CO.view].rounds || []).slice(); CO.ctx = CO.cache[CO.view]; render(); return; }
      if (view.screen === 'athletes') render();
    }, function (e) { CO.busy = false; CO.err = e && e.code === 'offline' ? 'No signal – showing what was here last time.' : e && e.code === 'denied' ? 'Please sign in again.' : 'Couldn\'t update: ' + (e && e.message || 'error'); if (view.screen === 'athletes') coStatus(); });
  }
  function coStatus() { var s = document.getElementById('costat'); if (s) s.textContent = CO.busy ? 'Updating…' : CO.err || (CO.last ? 'Updated ' + agoTxt(CO.last) : ''); }
  function coList() { return Object.keys(CO.cache).map(function (u) { return CO.cache[u]; }).sort(function (a, b) { return coLatest(b) - coLatest(a) || String(a.name).localeCompare(String(b.name)); }); }
  function itemT(x) { return Date.parse(x.updated || '') || Date.parse(x.date || '') || 0; }
  function coLatest(A) { var t = 0; ['rounds', 'tests', 'practice'].forEach(function (k) { (A[k] || []).forEach(function (x) { t = Math.max(t, itemT(x)); }); }); return t || (A.member && A.member.at) || 0; }
  // look at one athlete's data with all of the app's own maths: their rounds stand in for this phone's while fn runs
  function withAthlete(A, fn) { var keep = rounds, prev = CO.ctx; CO.ctx = A; rounds = (A.rounds || []).slice(); try { return fn(A.name); } finally { rounds = keep; CO.ctx = prev; } }
  function enterAthlete(uid) { var A = CO.cache[uid]; if (!A) return; exitAthlete(); CO.view = uid; CO.ctx = A; rounds = (A.rounds || []).slice(); A.seenAt = Date.now(); coSave(); view.mgPlayer = A.name; view.trWho = A.name; view.coSw = false; }
  function exitAthlete() { if (!CO.view) return; CO.view = null; CO.ctx = null; rounds = load(); view.mgPlayer = null; view.trWho = null; view.coSw = false; }
  // one card: last-5 average with its direction, what came in, and the flags worth a look
  function athleteCard(A) {
    return withAthlete(A, function (who) {
      var fin = finishedRoundsOf(who).slice().sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); }), DAY = 864e5, now = Date.now();
      var full = fin.map(function (r) { return SG.summarize(r); }).map(function (S) { return SG.score18(S); }).filter(function (v) { return v != null; }); // v219: 9-hole rounds ×2
      var avg = function (a) { return a.reduce(function (t, x) { return t + x; }, 0) / a.length; }, a5 = full.length ? avg(full.slice(0, 5)) : null, p5 = full.length >= 6 ? avg(full.slice(5, 10)) : null;
      var arrow = a5 == null || p5 == null ? '' : a5 < p5 - 0.3 ? '<small class="cmup">↓ ' + (p5 - a5).toFixed(1) + '</small>' : a5 > p5 + 0.3 ? '<small class="cmdn">↑ ' + (a5 - p5).toFixed(1) + '</small>' : '<small class="cmflat">→ ' + Math.abs(a5 - p5).toFixed(1) + '</small>';
      var seen = A.seenAt || 0, nw = { rounds: 0, tests: 0, practice: 0 }; ['rounds', 'tests', 'practice'].forEach(function (k) { (A[k] || []).forEach(function (x) { if (itemT(x) > seen) nw[k]++; }); });
      var plural = function (n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); };
      var newTxt = [nw.rounds ? plural(nw.rounds, 'round') : '', nw.tests ? plural(nw.tests, 'test') : '', nw.practice ? 'practice' : ''].filter(Boolean).join(', '); // Scott: "New practice", not "8 practice logs"
      var lt = coLatest(A), what = !lt ? 'Joined ' + agoTxt(A.member && A.member.at || now) : (function () { var best = null, kind = ''; ['rounds', 'tests', 'practice'].forEach(function (k) { (A[k] || []).forEach(function (x) { if (!best || itemT(x) > itemT(best)) { best = x; kind = k; } }); });
        return (kind === 'rounds' ? 'Round' : kind === 'tests' ? 'Short game test' : 'Practice logged') + ' · ' + agoTxt(itemT(best)); })();
      var flags = []; if (newTxt) flags.push([(newTxt === 'practice' ? 'New ' : 'New: ') + newTxt, 'cmnew']);
      try { var T = trendsData(who), w = T && T.areas && T.areas.filter(function (x) { return x.ok && x.heading; })[0]; if (w) flags.push([w.name + ' slipping', 'cmred']); } catch (e) {}
      if (!flags.some(function (f) { return f[1] === 'cmred'; })) try { var D = fin.length >= 3 ? mgData(who) : null; if (D && D.headline) flags.push([D.headline, /slipp|worse|down/i.test(D.headline) ? 'cmred' : /better|improv|up/i.test(D.headline) ? 'cmgreen' : 'cmflat2']); } catch (e) {}
      var tl = sgTestsOf(who).filter(function (t) { return t.done; }).map(function (t) { return Date.parse(t.date) || 0; }).sort(function (a, b) { return b - a; })[0];
      if (fin.length && (!tl || now - tl > 35 * DAY)) flags.push(['Short game test due', 'cmamber']);
      if (fin.length && now - itemT(fin[0]) > 21 * DAY) flags.push(['No rounds in ' + Math.floor((now - itemT(fin[0])) / (7 * DAY)) + ' weeks', 'cmamber']);
      var les = practiceOf(who).filter(function (e) { return e.kind === 'lesson'; }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); })[0];
      if (les) { var left = (les.change === 'big' ? 28 : 14) - Math.floor((now - Date.parse(les.date)) / DAY); if (left > 0) flags.push(['Lesson homework: ' + (left >= 7 ? Math.round(left / 7) + ' wk' + (Math.round(left / 7) === 1 ? '' : 's') : left + ' day' + (left === 1 ? '' : 's')) + ' left', 'cmamber']); }
      var hs = 0, sid = String(who).toLowerCase(); for (var q = 0; q < sid.length; q++) hs = (hs * 7 + sid.charCodeAt(q)) % 6007; var col = ['#7a5ab0', '#3f7fbf', '#d39b2a', '#3f9a63', '#b0505a', '#2f8f8f', '#c0662b'][hs % 7]; // a colour per name
      return '<button class="cmcard" data-act="copen" data-v="' + esc(A.uid) + '" data-name="' + esc(who.toLowerCase()) + '"><span class="cmav" style="background:' + col + '">' + esc(String(who).charAt(0).toUpperCase()) + '</span>' +
        '<span class="cmname">' + esc(who) + '</span><span class="cmscore">' + (a5 != null ? '<b>' + a5.toFixed(1) + '</b>' + arrow : '<b>–</b>') + '</span><span class="cmwhen">' + esc(what) + '</span>' +
        (flags.length ? '<span class="cmflags">' + flags.slice(0, 3).map(function (f) { return '<span class="cmflag ' + f[1] + '">' + esc(f[0]) + '</span>'; }).join('') + '</span>' : '') + '</button>';
    });
  }
  function athletesHTML() {
    var c = SYNCX.coach(), L = coList(), n = L.length;
    var h = '<div class="frostpage theme-sky cmpage" id="cmpage"><div class="topbar frost"><button class="txt frostbtn" data-act="home" id="cmhome">‹ My golf</button><div class="title"><b>Athletes</b><span class="cmteam">' + esc(c.teamName || '') + '</span></div><button class="frostbtn cminv" data-act="coinvite" id="coinvite" aria-label="Invite an athlete">+ Invite</button></div><div class="cmlist">';
    h += '<div class="cmcode"><div><small>Team code</small><b id="cmcode">' + esc(c.code || '') + '</b></div><small>Athletes enter this once</small></div>';
    if (n > 6) h += '<input type="search" class="cmsearch" id="cmsearch" placeholder="Search athletes" aria-label="Search athletes">';
    h += '<p class="cmstat"><span id="costat">' + esc(CO.busy ? 'Updating…' : CO.err || (CO.last ? 'Updated ' + agoTxt(CO.last) : '')) + '</span><button class="cmref" data-act="copull" id="copull" aria-label="Check for new rounds">↻</button></p>';
    if (!n) h += '<div class="cmempty" id="cmempty"><div class="cmwave" aria-hidden="true">👋</div><b>No athletes yet</b><p>Send your athletes an invite. When they tap it and say yes, their rounds show up here by themselves.</p><button class="cspri" data-act="coinvite" id="coinvite1">Invite your first athlete</button></div>';
    else h += '<div class="cmsec">Latest activity</div>' + L.map(athleteCard).join('') + '<p class="cmfoot">Score = average of the last 5 rounds · arrow = against the 5 before (↓ is better)</p>';
    return h + '</div></div>';
  }
  // the switcher on an athlete's pages: "‹ Athletes · Name ▾", tap for the list, swipe for the next one
  function coDecorate() {
    if (!CO.view) return; var A = CO.ctx, L = coList(), i = L.map(function (x) { return x.uid; }).indexOf(CO.view);
    var SCR = { mygame: 'My Game', history: 'Rounds', practice: 'Practice', trends: 'Trends', stats: 'Stats' };
    // v283 (Scott): inside a round (Round stats, a hole) the page keeps its own back button and title
    // v285 (Scott): "‹ Athletes" + the name switcher live on the athlete's 5 tab pages only (My Game, Rounds, Practice, Trends, Stats).
    // Every other page (Tests, Dispersion, a session…) keeps its own back button (a "‹ Home" one becomes "‹ My Game" – Home would be
    // the coach's own golf) and shows whose it is under the title.
    var tb = document.querySelector('#app .topbar');
    if (!SCR[view.screen] || (view.screen === 'mygame' && view.mgBack)) { view.coSw = false; var o0 = document.getElementById('coswsheet'); if (o0) o0.remove();
      if (!tb || view.screen === 'summary' || view.screen === 'hole') return;
      var hb = tb.querySelector('button[data-act="home"]'); if (hb) { hb.textContent = '‹ My Game'; hb.setAttribute('data-act', 'mygame'); }
      var tt = tb.querySelector('.title'); if (tt) { var sp = tt.querySelector('span'); if (!sp) { sp = document.createElement('span'); tt.appendChild(sp); } sp.className = 'coname'; sp.textContent = A.name; }
      return; }
    if (!tb) return;
    var b0 = tb.querySelector('button'); if (b0) { b0.textContent = '‹ Athletes'; b0.setAttribute('data-act', 'coback'); b0.id = 'coback'; }
    var t = tb.querySelector('.title'); if (t) { t.setAttribute('data-act', 'coswitch'); t.id = 'coswitch'; t.setAttribute('role', 'button');
      t.innerHTML = '<b class="cmsw">' + esc(A.name) + ' <i>▾</i></b><span>' + (i + 1) + ' of ' + L.length + ' · ' + esc(SCR[view.screen] || '') + '</span>';
      var x0 = null; t.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
      t.addEventListener('touchend', function (e) { if (x0 == null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) < 60 || L.length < 2) return;
        var j = (i + (dx < 0 ? 1 : -1) + L.length) % L.length; enterAthlete(L[j].uid); render(); }, { passive: true }); }
    var old = document.getElementById('coswsheet'); if (old) old.remove();
    if (view.coSw) document.body.insertAdjacentHTML('beforeend', '<div id="coswsheet"><div class="cmdim" data-act="coswitch"></div><div class="cmdrop" role="menu">' + L.map(function (x) {
      return '<button class="' + (x.uid === CO.view ? 'on' : '') + '" data-act="copick" data-v="' + esc(x.uid) + '" role="menuitem"><span>' + esc(x.name) + '</span><small>' + (x.uid === CO.view ? 'Viewing' : '') + '</small></button>'; }).join('') +
      (view.coRm ? '<div class="cmrm" id="cmrm"><p>Remove ' + esc(A.name) + ' from your team? You\'ll stop seeing their rounds. Their own data stays on their phone, and they can rejoin with the code.</p><div class="csrow"><button class="cswarn" data-act="coremoveyes" id="coremoveyes">Remove</button><button class="cssec" data-act="coremoveno">Cancel</button></div></div>'
        : '<button class="cmrmbtn" data-act="coremove" id="coremove" role="menuitem">Remove ' + esc(A.name) + ' from team…</button>') + '</div></div>');
  }
  function coSearch() { var s = document.getElementById('cmsearch'); if (!s) return; s.addEventListener('input', function () { var q = s.value.trim().toLowerCase(); [].forEach.call(document.querySelectorAll('#cmpage .cmcard'), function (c) { c.style.display = !q || c.getAttribute('data-name').indexOf(q) >= 0 ? '' : 'none'; }); }); }
  // ---- Settings: the Coach card (athlete side + coach account) ----
  function coachCardHTML() {
    if (!syncOn()) return '';
    var who = playerName(), L = who ? SYNCX.link(who) : null, c = SYNCX.coach(), h = '<h2>Coach</h2><div class="card frost cshare" id="cshare">';
    if (!who) h += '<p class="csp">Add your name above first – your coach sees rounds under that name.</p>';
    else if (L && L.team) h += '<p class="csp" id="cshared">Sharing with <b>' + esc(L.coachName || 'your coach') + '</b>' + (L.teamName ? ' · ' + esc(L.teamName) : '') + '</p><p class="csmuted" id="csstat">' + esc(shareStatus(L)) + '</p>' +
      (view.csStop ? '<p class="csp">Stop sharing? Your coach\'s copy is deleted. Your rounds stay on this phone.</p><div class="csrow"><button class="cswarn" data-act="csstopyes" id="csstopyes">Stop sharing</button><button class="cssec" data-act="csstopno">Keep sharing</button></div>'
        : '<button class="txt cslink" data-act="csstop" id="csstop">Stop sharing</button>');
    else h += '<p class="csp">Share your rounds with your coach automatically.</p><button class="cspri" data-act="csopen" id="csopen">Connect to a coach</button>';
    h += '</div>';
    h += '<div class="card frost cshare" id="coachcard">' + (c ? '<p class="csp">Coach account: <b>' + esc(c.email || '') + '</b>' + (c.teamName ? '<br>' + esc(c.teamName) + ' · code <b>' + esc(c.code || '') + '</b>' : '') + '</p>' +
      '<div class="csrow"><button class="cspri" data-act="athletes" id="coathletes">Athletes</button><button class="cssec" data-act="copw" id="copw">Change password</button></div>' +
      (view.coPw ? '<div class="csform"><input type="password" id="copwnew" placeholder="New password (6+ characters)" autocomplete="new-password"><button class="cspri" data-act="copwsave" id="copwsave">Save</button></div>' : '') +
      '<div class="csrow"><button class="txt cslink" data-act="coout" id="coout">Sign out</button>' + (view.coDel ? '<button class="cswarn" data-act="codelyes" id="codelyes">Delete account and team</button><button class="txt cslink" data-act="codelno">Cancel</button>' : '<button class="txt cslink" data-act="codel" id="codel">Delete coach account</button>') + '</div>'
      : '<p class="csp">Coach other golfers? See them all in one place.</p><button class="cssec" data-act="coopen" id="coopen">I\'m a coach</button>') + '</div>';
    return h;
  }
  // the sheets live on <body> (a fixed sheet inside the page would float on iPhone, like the tab bar did)
  function coSheets() { var o = document.getElementById('cosheets'); if (o) o.remove(); var x = view.screen === 'archive' ? connectSheetHTML() + coachSheetHTML() : ''; if (x) document.body.insertAdjacentHTML('beforeend', '<div id="cosheets">' + x + '</div>'); document.body.classList.toggle('cosheet', !!x); }
  function sheetWrap(id, inner, closeAct) { return '<div class="csback" data-act="' + closeAct + '"></div><div class="cssheet" id="' + id + '" role="dialog" aria-modal="true">' + inner + '</div>'; }
  function connectSheetHTML() {
    var S = view.cs; if (!S) return '';
    if (S.step !== 'confirm') return sheetWrap('cssheet', '<div class="cshead">Connect to your coach</div><p class="csp">Enter the code your coach gave you.</p>' +
      '<input type="text" id="cscode" class="cscode" value="' + esc(S.code || '') + '" placeholder="ABC-123" autocapitalize="characters" autocomplete="off" maxlength="8" aria-label="Team code">' +
      (S.err ? '<p class="cserr" id="cserr">' + esc(S.err) + '</p>' : '') + '<button class="cspri csgo" data-act="csfind" id="csfind"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? 'Looking…' : 'Find my coach') + '</button><button class="cslink2" data-act="cscancel">Cancel</button>', 'cscancel');
    var T = S.T, ok = S.age === 'adult' || S.age === 'parent';
    return sheetWrap('cssheet', '<div class="cshead" id="cshead">Share with ' + esc(T.coachName || 'your coach') + '?</div><div class="csteam"><b id="csteam">' + esc(T.coachName || 'Your coach') + (T.name ? ' · ' + esc(T.name) : '') + '</b>' +
      '<ul class="cssees"><li>✓ Your rounds and stats</li><li>✓ Practice and short-game tests</li><li class="no">✕ They can’t change anything</li></ul><p>Stop any time in Settings – your shared copy is deleted.</p></div>' +
      '<div class="csage" role="radiogroup" aria-label="Age">' + [['adult', 'I\'m 18 or older'], ['parent', 'I\'m under 18 and a parent or guardian agrees']].map(function (x) {
        return '<button class="modeopt csopt' + (S.age === x[0] ? ' on' : '') + '" data-act="csage" data-v="' + x[0] + '" role="radio" aria-checked="' + (S.age === x[0]) + '"><b>' + x[1] + '</b></button>'; }).join('') + '</div>' +
      (S.err ? '<p class="cserr" id="cserr">' + esc(S.err) + '</p>' : '') + '<button class="cspri csgo" data-act="csjoin" id="csjoin"' + (ok && !S.busy ? '' : ' disabled') + '>' + (S.busy ? 'Connecting…' : 'Share my rounds') + '</button><button class="cslink2" data-act="cscancel">Not now</button>', 'cscancel');
  }
  function coachSheetHTML() {
    var S = view.co; if (!S) return ''; var up = S.tab !== 'in';
    return sheetWrap('cosheet', '<div class="cshead">' + (up ? 'Set up coach mode' : 'Coach sign in') + '</div><div class="prchips cotabs"><button class="prchip' + (up ? ' on' : '') + '" data-act="cotab" data-v="up">New coach</button><button class="prchip' + (up ? '' : ' on') + '" data-act="cotab" data-v="in">I have an account</button></div>' +
      (up ? '<input type="text" id="coname" placeholder="Your name (athletes see this)" autocomplete="name" value="' + esc(S.name || playerName()) + '"><input type="text" id="coteam" placeholder="Team name, e.g. Reno Golf Academy" value="' + esc(S.team || '') + '">' : '') +
      '<input type="email" id="coemail" placeholder="Email" autocomplete="email" value="' + esc(S.email || '') + '"><input type="password" id="copass" placeholder="Password' + (up ? ' (6+ characters)' : '') + '" autocomplete="' + (up ? 'new-password' : 'current-password') + '">' +
      (S.err ? '<p class="cserr" id="coerr">' + esc(S.err) + '</p>' : '') + (S.msg ? '<p class="csok" id="comsg">' + esc(S.msg) + '</p>' : '') +
      '<button class="cspri csgo" data-act="' + (up ? 'cosignup' : 'cosignin') + '" id="cogo"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? 'One moment…' : up ? 'Create my team' : 'Sign in') + '</button>' +
      (up ? '' : '<button class="cslink2" data-act="coforgot" id="coforgot">Forgot password?</button>') + '<button class="cslink2" data-act="coclose">Cancel</button>', 'coclose');
  }
  function authMsg(e) { var m = String(e && (e.message || e.code) || ''); return /EMAIL_EXISTS/.test(m) ? 'That email already has a coach account – tap "I have an account".' : /INVALID_LOGIN|INVALID_PASSWORD|EMAIL_NOT_FOUND/.test(m) ? 'Email or password doesn\'t match.' :
    /WEAK_PASSWORD/.test(m) ? 'The password needs at least 6 characters.' : /INVALID_EMAIL/.test(m) ? 'That email doesn\'t look right.' : /TOO_MANY/.test(m) ? 'Too many tries – wait a few minutes.' : e && e.code === 'offline' ? 'No connection – try again with a signal.' : /nocode/.test(e && e.code) ? 'No team with that code – check it with your coach.' : /badcode/.test(e && e.code) ? 'The code is 6 letters and numbers, like QK7-4MZ.' : 'Something went wrong: ' + m; }
  function val(id) { var x = document.getElementById(id); return x ? x.value : ''; }
  // the actions; returns true when it handled one
  function coAct(act, v, el) {
    var who = playerName();
    switch (act) {
      case 'csopen': view.cs = { step: 'code' }; render(); setTimeout(function () { var i = document.getElementById('cscode'); if (i) i.focus(); }, 50); return true;
      case 'cscancel': view.cs = null; render(); return true;
      case 'csfind': { var code = val('cscode'); view.cs = { step: 'code', code: code, busy: true }; render();
        SYNCX.lookup(who, code).then(function (T) { view.cs = { step: 'confirm', T: T }; render(); }, function (e) { view.cs = { step: 'code', code: code, err: authMsg(e) }; render(); }); return true; }
      case 'csage': view.cs.age = v; render(); return true;
      case 'csjoin': { var S = view.cs; if (!S || !S.T || !(S.age === 'adult' || S.age === 'parent')) return true; S.busy = true; S.err = null; render();
        SYNCX.join(who, S.T, { parentOk: S.age === 'parent' }).then(function () { view.cs = null; toast('Sharing with ' + (S.T.coachName || 'your coach')); render(); syncNow(); }, function (e) { S.busy = false; S.err = authMsg(e); render(); }); return true; }
      case 'csstop': view.csStop = true; render(); return true;
      case 'csstopno': view.csStop = false; render(); return true;
      case 'csstopyes': view.csStop = false; SYNCX.leave(who).then(function () { toast('Stopped sharing'); render(); }, function (e) { toast(authMsg(e)); render(); }); return true;
      case 'coopen': view.co = { tab: 'up' }; render(); return true;
      case 'coclose': view.co = null; if (view.coFirst) { view.coFirst = false; try { localStorage.removeItem(ROLE); localStorage.removeItem(NA); if (localStorage.getItem(SETUP_KEY) === 'coach') localStorage.removeItem(SETUP_KEY); } catch (e) {} view.screen = 'home'; } render(); return true; // v305: back to the setup's Welcome
      case 'cotab': view.co = { tab: v, email: val('coemail'), name: val('coname'), team: val('coteam') }; render(); return true;
      case 'cosignup': case 'cosignin': {
        var C0 = view.co, email = val('coemail'), pw = val('copass'), nm = val('coname'), tm = val('coteam');
        C0.email = email; C0.name = nm; C0.team = tm; C0.err = null; C0.msg = null;
        if (act === 'cosignup' && (!nm.trim() || !tm.trim())) { C0.err = 'Add your name and a team name.'; render(); return true; }
        C0.busy = true; render();
        (act === 'cosignup' ? SYNCX.coachSignUp(email, pw, nm, tm) : SYNCX.coachSignIn(email, pw)).then(function (c) {
          view.co = null; view.coFirst = false; CO.cache = {}; CO.loaded = false;
          if (!c.team) { toast('Signed in – no team yet'); view.screen = 'archive'; render(); return; }
          view.screen = 'athletes'; render(); coPull(); }, function (e) { C0.busy = false; C0.err = authMsg(e); render(); }); return true; }
      case 'coforgot': { var em = val('coemail'), C1 = view.co; if (!em.trim()) { C1.err = 'Type your email first.'; render(); return true; }
        SYNCX.coachReset(em).then(function () { C1.err = null; C1.msg = 'Check your email for a link to set a new password.'; C1.email = em; render(); }, function (e) { C1.err = authMsg(e); render(); }); return true; }
      case 'copw': view.coPw = !view.coPw; render(); return true;
      case 'copwsave': SYNCX.coachPassword(val('copwnew')).then(function () { view.coPw = false; toast('Password changed'); render(); }, function (e) { toast(authMsg(e)); }); return true;
      case 'coout': exitAthlete(); SYNCX.coachSignOut(); CO.cache = {}; CO.loaded = false; view.screen = 'archive'; toast('Signed out'); render(); return true;
      case 'codel': view.coDel = true; render(); return true;
      case 'codelno': view.coDel = false; render(); return true;
      case 'codelyes': view.coDel = false; var k0 = coKey(); SYNCX.coachDelete().then(function () { if (k0) idbSet(k0, {}); CO.cache = {}; toast('Coach account deleted'); view.screen = 'archive'; render(); }, function (e) { toast(authMsg(e)); }); return true;
      case 'athletes': exitAthlete(); view.screen = 'athletes'; view.hmenu = null; render(); window.scrollTo(0, 0); coPull(); return true;
      case 'copull': coPull(); return true;
      case 'coinvite': { var c2 = SYNCX.coach(), url = 'https://app.strokewise.app/?team=' + encodeURIComponent(c2.code),
          txt = 'Join ' + (c2.teamName || 'my team') + ' on Strokewise so I can see your rounds. Tap ' + url + ' – or in the Strokewise app enter the coach code ' + c2.code + ' (Settings → Connect to a coach).';
        if (navigator.share) navigator.share({ title: 'Strokewise team code', text: txt }).catch(function () {}); else { try { navigator.clipboard.writeText(txt); toast('Invite copied'); } catch (e) { toast('Code: ' + c2.code); } } return true; }
      case 'copen': enterAthlete(v); view.screen = 'mygame'; render(); window.scrollTo(0, 0); return true;
      case 'coback': exitAthlete(); view.screen = 'athletes'; render(); window.scrollTo(0, 0); return true;
      case 'coswitch': view.coSw = !view.coSw; view.coRm = false; render(); return true;
      case 'coremove': view.coRm = true; render(); return true;
      case 'coremoveno': view.coRm = false; render(); return true;
      case 'coremoveyes': { var ru = CO.view, rn = CO.ctx && CO.ctx.name; view.coRm = false;
        SYNCX.coachRemove(ru).then(function () { delete CO.cache[ru]; coSave(); exitAthlete(); view.screen = 'athletes'; toast((rn || 'Athlete') + ' removed'); render(); window.scrollTo(0, 0); }, function (e) { toast(authMsg(e)); }); return true; }
      case 'copick': { var keep = view.screen; enterAthlete(v); view.screen = keep; render(); window.scrollTo(0, 0); return true; }
    }
    return false;
  }
  function coInit() {
    if (!syncOn()) return;
    var m = /[?&]team=([A-Za-z0-9-]{6,8})/.exec(location.search); // an invite link: open Connect with the code filled in
    if (m) { try { history.replaceState(null, '', location.pathname); } catch (e) {}
      if (needFirstName()) { try { localStorage.setItem(ROLE, 'play'); } catch (e) {} view.firstCode = m[1]; } else csAuto(m[1]); } // v217: invite link → share sheet
    else if (coachOn()) { view.screen = 'athletes'; coLoad().then(function () { if (view.screen === 'athletes') render(); coPull(); }); }
    syncDirty(1500);
    window.addEventListener('online', function () { syncDirty(500); if (coachOn()) coPull(true); });
    window.addEventListener('pagehide', syncLeave);
    // v241: a send that failed (no signal) is tried again every 30 s while the app is open, not only when it's reopened
    setInterval(function () { if (document.visibilityState !== 'visible' || !syncOn() || CO.view) return; var L = SYNCX.state().links; if (Object.keys(L).some(function (k) { return L[k].pending; })) syncNow(); }, 30000);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState !== 'visible') { syncLeave(); return; } syncDirty(1000); if (coachOn() && (view.screen === 'athletes' || CO.view)) coPull(true); });
  }
  function archiveHTML() {
    var cur = rounds.filter(function (r) { return r.id === localStorage.getItem(CUR); })[0], nSaved = savedRounds().length;
    var h = '<div class="frostpage theme-sky archivepage"><div class="topbar frost"><button class="txt frostbtn" data-act="home">‹ Home</button><div class="title"><b>Settings</b><span>' + nSaved + ' saved round' + (nSaved === 1 ? '' : 's') + '</span></div><span></span></div>';
    h += '<button class="big histbtn frostmain" data-act="history">📋 Rounds<br><small>' + nSaved + ' saved round' + (nSaved === 1 ? '' : 's') + ' – review stats &amp; maps</small></button>';
    var nC = courses().length;
    h += '<button class="big frostbtn crsbtn" data-act="courses">⛳ Courses<small>' + (nC ? nC + ' saved' : 'add par &amp; yardages') + '</small></button>';
    if (cur) h += '<button class="danger discard frostdanger" data-act="discard" data-id="' + esc(cur.id) + '">🗑 Discard round in progress' + (cur.course ? ' – ' + esc(cur.course) : '') + '</button>';
    h += '<h2>Your data</h2>' + playerHTML() + trackRowHTML(playerName()) + (!scoreOnly() ? modeRowHTML(playerName(), 'setmoderow') : ''); // v209; v242: what you track first
    h += baselineCardHTML(); // v305
    h += coachCardHTML(); // v212
    h += accountCardHTML(); // v305: Sign in with Apple, Delete account
    if (view.notice) h += '<p class="notice ' + (view.notice.bad ? 'bad' : 'good') + '" id="notice" role="status">' + esc(view.notice.text) + '</p>';
    h += backupReminderHTML('settings');
    h += '<button class="big frostbtn" data-act="backup"' + (rounds.length || nC || bag().clubs.length || WEDGES.count(wedges()) ? '' : ' disabled') + '>💾 Back up rounds</button>' +
      '<label class="big filebtn frostbtn" for="restorefile">📂 Restore from backup</label><input type="file" id="restorefile" accept=".json,application/json" hidden>' +
      '<div class="tiprow" id="bkinfo">' + tipBtn('bkinfo', 'i', 'About backup and restore') + tipLbl('bkinfo', 'About backup &amp; restore') + tipText('bkinfo', 'Back up saves all rounds, saved courses, My Bag and your Wedges chart as one file (golf-rounds-backup-date.json) – choose Save to Files in the share sheet. Restore adds the rounds from a backup file; rounds already on this phone are not duplicated.') + '</div>';
    if (rounds.length) h += '<button class="big frostbtn" data-act="csvall">Export all rounds (CSV)</button>';
    h += '<button class="big frostbtn" data-act="about">ⓘ About the numbers</button>';
    h += '<p class="credits" id="credits">Course data: <a href="https://www.golfcore.org/" target="_blank" rel="noopener">GolfCore</a> · <a href="https://opengolfapi.org/" target="_blank" rel="noopener" title="Contains data from OpenGolfAPI (opengolfapi.org), ODbL 1.0">OpenGolfAPI</a> (<a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">ODbL</a>) · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a></p>'; // v113 – one short line (Settings keeps long text behind (i) buttons)
    h += '<p class="credits setlinks" id="setlinks"><a href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a> · <a href="terms.html" target="_blank" rel="noopener">Terms of Use</a> · <a href="support.html" target="_blank" rel="noopener">Support</a></p>'; // v179: required by Apple; v224: Terms of Use
    if (window.STROKEWISE_WATCH && window.STROKEWISE_WATCH.panel) h += window.STROKEWISE_WATCH.panel(); // Apple Watch status + debug log (only in the iPhone app's watch build)
    h += '<p class="appver setver" id="setver" aria-label="App version">' + esc(APP_VER) + '</p>';
    return h + '</div>';
  }
  // v128: Help (+ menu › Help) – a few Get started lines, the how-to video and the how-to guide PDF (help/, not in the offline cache)
  function helpHTML() {
    // v243 (Scott): steps for how you track, the tour (moved here from Settings), the guide – the old video is gone
    var steps = scoreOnly() ? ['Tap <b>+</b> › <b>New round</b>, pick a course, <b>Start round</b>.', 'On each hole tap <b>−</b> or <b>+</b> if it wasn\'t par, then your putts.', '<b>Save</b> moves to the next hole. On hole 9 you can finish a 9-hole round.', 'Your rounds are in <b>Rounds</b>; averages are in <b>Stats</b>.'] :
      ['Tap <b>+</b> › <b>New round</b>, pick a course, <b>Start round</b>.', 'After each shot: yards to the pin, then where it finished. <b>Next shot</b> moves on.', 'Pick <b>In the hole</b> on the shot that goes in, then <b>Finish hole</b>.', 'On hole 18 (or 9) finish the round, then open it in <b>Rounds</b>.', 'See where you gain and lose strokes in <b>My Game</b> and <b>Stats</b>.'];
    if (recsOn()) steps.push('<b>Practice</b> builds your plan from your rounds. Log what you do there.');
    return '<div class="frostpage theme-sky helppage" id="helppage"><div class="topbar frost"><button class="txt frostbtn" data-act="home">‹ Home</button><div class="title"><b>Help</b><span>Get started with Strokewise</span></div><span></span></div>' +
      '<div class="frostcard hpcard" id="hpstart"><b class="hph">Get started</b><ol class="hpsteps">' + steps.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ol></div>' +
      '<div class="frostcard hpcard" id="hptour"><b class="hph">Take the tour</b><small class="hpsub">Entering a round on the phone and the watch' + (scoreOnly() ? ', your rounds and Stats' : ', reviewing a round' + (recsOn() ? ' and how you improve' : ' and strokes gained')) + '</small>' +
      '<button class="hpbtn" id="tourgo" data-act="tourgo">Start the tour</button></div>' +
      '<div class="frostcard hpcard" id="hpguide"><b class="hph">Read the guide</b><small class="hpsub">Every feature, step by step</small>' +
      '<a class="hpbtn" id="hppdf" href="help/Strokewise-Guide.pdf" target="_blank" rel="noopener">📄 Open the guide (PDF)</a></div>' +
      '<p class="appver setver" aria-label="App version">' + esc(APP_VER) + '</p></div>';
  }

  // ---------- Saved courses (typed in: par + yardages per tee box) ----------
  // v113: small fixed-size tee dot (pure CSS, nothing to load): the colour in the name, two-tone for combos, a white circle otherwise
  function teeDot(name) { var c = COURSES.teeColors(name);
    var bg = c.length > 1 ? 'linear-gradient(90deg,' + c[0] + ' 50%,' + c[1] + ' 50%)' : (c[0] || '');
    return '<i class="tdot' + (c.length ? '' : ' tdot-none') + '" aria-hidden="true"' + (bg ? ' style="background:' + bg + '"' : '') + '></i>'; }
  function teeLabel(t, k) { return String(t.name || '').trim() || 'Tee box ' + (k + 1); }
  function teeTot(t) { var n = COURSES.teeTotal(t); return n ? n.toLocaleString('en-US') : ''; }
  // New round: Course dropdown (+ Add new course first, then saved courses, most recently used first) → tee box chips
  function rememberedTee(c) { // v114: the tee from the last round played at this course, if it still exists
    var best = null; (rounds || []).forEach(function (r) { if (r && r.courseId === c.id && r.tee && (!best || String(r.date || '') > String(best.date || ''))) best = r; });
    return best && (c.tees || []).some(function (t) { return t.name === best.tee; }) ? best.tee : '';
  }
  function newCourseHTML() {
    var list = COURSES.byRecent(courses(), rounds), nc = view.newC && courseById(view.newC.id), adding = !nc && (view.newAdd || !list.length), h = '';
    if (view.near) return h + nearHTML(); // v113: Courses near me panel in place of the course picker
    h += '<button type="button" class="nearbtn" id="nearbtn" data-act="nearopen">📍 Courses near me</button>';
    if (list.length) {
      h += '<span class="lbl" id="crslbl">Course</span><button type="button" class="crspick' + (view.crsOpen ? ' open' : '') + (nc ? ' chosen' : '') + '" id="crspick" data-act="crsopen" aria-haspopup="listbox" aria-expanded="' + !!view.crsOpen + '" aria-labelledby="crslbl crspick">' +
        '<span id="crspicked">' + (nc ? esc(nc.name) : adding ? '+ Add new course' : 'Choose a course') + '</span><i aria-hidden="true">' + (view.crsOpen ? '▴' : '▾') + '</i></button>';
      if (view.crsOpen) h += '<div class="crslist" id="crslist" role="listbox" aria-label="Courses"><button type="button" class="crsopt crsadd" role="option" data-act="crsnew" aria-selected="' + !!adding + '">+ Add new course</button>' +
        list.map(function (c) { var on = !!nc && nc.id === c.id, par = COURSES.sum(c.pars);
          return '<button type="button" class="crsopt' + (on ? ' sel' : '') + '" role="option" aria-selected="' + on + '" data-act="ncourse" data-id="' + esc(c.id) + '"><b>' + esc(c.name) + '</b><small>' +
            (c.tees.length === 1 ? esc(c.tees[0].name) : c.tees.length + ' tee boxes') + (par ? ' · par ' + par : '') + '</small></button>'; }).join('') + '</div>';
    }
    if (nc) {
      var tees = nc.tees || [];
      var cur = null, fold = false;
      tees.forEach(function (t) { if (view.newC.tee === t.name) cur = t; });
      if (tees.length === 1) cur = tees[0];
      fold = !!cur && tees.length > 1 && !!view.newC.fold; // v114: a picked (or remembered) tee folds the list to one row
      var teeSm = function (t) { var yd = teeTot(t) || (t.total ? Number(t.total).toLocaleString('en-US') : ''), rt = NEAR.rtText(t); return (yd ? yd + ' yd' : '') + (yd && rt ? ' · ' : '') + rt; }; // v113: rating / slope when known
      var teeIn = function (t) { var sm = teeSm(t); return teeDot(t.name) + '<span class="tname">' + esc(t.name) + '</span>' + (sm ? '<small>' + sm + '</small>' : ''); };
      h += '<span class="lbl" id="teelbl">' + (tees.length > 1 ? 'Tee box' : 'Playing from') + '</span>';
      if (fold) h += '<div class="ntees folded" id="ntees" role="group" aria-labelledby="teelbl"><button type="button" class="ntee sel nteefold" id="nteefold" aria-expanded="false" aria-label="' + esc(cur.name) + ' – tap to change tee" data-act="nteeopen">' + teeIn(cur) + '<i class="ncaret" aria-hidden="true">▾</i></button></div>' +
        '<button type="button" class="txtlink naddtee nlink" data-act="naddtee">＋ Add tee box</button>';
      else h += '<div class="ntees" id="ntees" role="group" aria-labelledby="teelbl">' + tees.map(function (t) {
        var on = view.newC.tee === t.name || (tees.length === 1);
        return '<button type="button" class="ntee' + (on ? ' sel' : '') + '" aria-pressed="' + on + '" data-act="ntee" data-v="' + esc(t.name) + '">' + teeIn(t) + '</button>'; }).join('') +
        '<button type="button" class="ntee naddtee" data-act="naddtee">＋ Add tee box</button></div>';
      if (nc.src === 'golfcore') { // v113: imported course – blank holes note + credit
        var gp = NEAR.gaps(nc, view.newC.tee || (tees[0] || {}).name);
        if (gp) h += '<button type="button" class="txtlink nmiss" id="nmiss" data-act="nedit">Some holes are missing – tap to fill in</button>';
        h += gcCredit(nc);
      }
      h += '<button type="button" class="txtlink nedit" data-act="nedit">✎ Rename tees or fix numbers</button>';
    }
    if (adding) h += (list.length ? '' : '<span class="lbl" id="crslbl">Course</span>') + '<input type="text" id="course" placeholder="Course name' + (list.length ? '' : ' (optional)') + '" autocomplete="off" value="' + esc(view.newName || '') + '" aria-label="Course name">' +
      '<button class="sheet-item ntype" id="ntype" data-act="cardmanual" aria-label="Type in par and yardages">✎ Type in par &amp; yardages</button>';
    return h;
  }
  // ---------- v113: Courses near me (finder list from OpenGolfAPI, scorecards from GolfCore) ----------
  var NEARLIST = null, NEARCACHE = 'pinhigh-courselist-v1', NEARURL = './data/us-courses.json';
  function gcCredit(c) { return '<p class="gccredit" id="gccredit">Course data: <a href="' + esc(c.gcUrl || 'https://www.golfcore.org/') + '" target="_blank" rel="noopener">GolfCore</a></p>'; }
  function nearRow(i, mi) { var r = NEARLIST[i], C = NEAR.COL; // v113: one tight line – name · town, ST · 18 holes … distance at the right
    var sub = [(r[C.city] ? r[C.city] + ', ' : '') + r[C.state]]; if (r[C.holes]) sub.push(r[C.holes] + ' holes');
    var saved = courses().some(function (c) { return c.ogKey === NEAR.key(r); });
    return nearLine('nearpick', 'data-i="' + i + '"', r[C.name], sub.join(' · '), saved, mi != null ? NEAR.fmtMi(mi) : ''); }
  function nearLine(act, attr, name, sub, saved, dist) {
    return '<button type="button" class="nearopt" data-act="' + act + '" ' + attr + '><b>' + esc(name) + '</b><small>' + (sub ? ' · ' + esc(sub) : '') + '</small>' +
      (saved ? '<em class="nsaved">saved</em>' : '') + (dist ? '<span class="nmi">' + esc(dist) + '</span>' : '') + '</button>'; }
  function nearResHTML() {
    var N = view.near, P = N.pos, R = NEAR.search(NEARLIST || [], N.q || '', P && P.lat, P && P.lng, 20);
    if (!String(N.q || '').trim()) return '';
    return R.length ? '<div class="crslist nearlist" id="nearres">' + R.map(function (x) { return nearRow(x.i, x.mi); }).join('') + '</div>' : '<p class="nearmsg" id="nearres">No course by that name in the list.</p>';
  }
  function nearHTML() {
    var N = view.near, h = '<div class="nearbox" id="nearbox">';
    if (N.step === 'ask') h += '<p class="nearwhy" id="nearwhy">Strokewise uses your location once to find nearby courses. It isn\'t saved or sent anywhere.</p>' +
      '<button type="button" class="nearok" data-act="neargo">Find courses near me</button><button type="button" class="nearlink" data-act="nearname">Search by name instead</button>';
    else if (N.step === 'busy') h += '<p class="nearmsg" id="nearbusy" role="status">' + esc(N.msg) + '</p>';
    else if (N.step === 'list') {
      if (N.msg) h += '<p class="nearmsg" id="nearnote" role="status">' + esc(N.msg) + '</p>';
      if (N.pos) { var L = NEAR.nearest(NEARLIST, N.pos.lat, N.pos.lng, N.more || 5);
        h += '<span class="lbl">Nearest courses</span><div class="crslist nearlist" id="nearlist">' + L.map(function (x) { return nearRow(x.i, x.mi); }).join('') + '</div>' +
          '<button type="button" class="nearlink" data-act="nearmore">Show more</button>'; }
      h += '<input type="text" id="nearq" placeholder="Search by name or town" autocomplete="off" value="' + esc(N.q || '') + '" aria-label="Search courses by name or town">' + nearResHTML();
    } else if (N.step === 'confirm') {
      h += '<p class="nearmsg" id="nearask">Is it one of these? (GolfCore lists it a little differently)</p><div class="crslist nearlist" id="nearcands">' + N.cands.map(function (x, k) {
        return nearLine('nearcand', 'data-k="' + k + '"', x.g.name, [x.g.city, x.g.region].filter(Boolean).join(', '), false, NEAR.fmtMi(x.mi)); }).join('') + '</div>' +
        '<button type="button" class="nearlink" data-act="nearmanual">None of these – type it in myself</button>';
    } else if (N.step === 'layout') {
      h += '<p class="nearmsg" id="nearask">Which course at ' + esc(N.detail.name) + '?</p><div class="crslist nearlist">' + N.detail.layouts.map(function (l, k) {
        return nearLine('nearlayout', 'data-k="' + k + '"', l.name || 'Course ' + (k + 1), [(l.par ? 'par ' + l.par : ''), (l.tees || []).length ? l.tees.length + ' tees' : ''].filter(Boolean).join(' · '), false, ''); }).join('') + '</div>';
    } else if (N.step === 'err') {
      h += '<p class="nearmsg nearerr" id="nearerr" role="status">' + esc(N.msg) + '</p>' + (N.retry ? '<button type="button" class="nearok" data-act="nearretry">Try again</button>' : '') +
        '<button class="sheet-item ntype" data-act="nearmanual">✎ Type in par &amp; yardages</button>';
    }
    return h + '<button type="button" class="nearlink" data-act="nearclose">' + (N.step === 'list' || N.step === 'ask' ? 'Back to my courses' : 'Cancel') + '</button></div>';
  }
  function nearSet(o) { if (!view.near || view.hmenu !== 'new') return false; Object.assign(view.near, o); render(); if (o.step === 'list' && !view.near.pos) { var q = document.getElementById('nearq'); if (q) q.focus(); } return true; }
  // the finder list: from its own cache if downloaded before (a new app version keeps it), otherwise downloaded once now
  function nearLoad() {
    if (NEARLIST) return Promise.resolve(NEARLIST);
    var C = window.caches;
    var get = function () { return fetch(NEARURL, { cache: 'no-store' }).then(function (res) { if (!res.ok) throw new Error('list ' + res.status);
      var copy = C ? res.clone() : null, keep = C ? C.open(NEARCACHE).then(function (c) { return c.put(NEARURL, copy); }).catch(function () {}) : null; /* clone before the body is read */ return res.json().then(function (j) { return keep ? keep.then(function () { return j; }) : j; }); }); };
    var p = C ? C.open(NEARCACHE).then(function (c) { return c.match(NEARURL); }).then(function (hit) { return hit ? hit.json() : get(); }, get) : get();
    return p.then(function (j) { NEARLIST = (j && j.courses) || []; return NEARLIST; });
  }
  function nearWhere() { // one location reading, approximate is fine; nothing is stored
    return new Promise(function (ok, bad) {
      if (!navigator.geolocation) return bad({ code: 'none' });
      var done = false, t = setTimeout(function () { if (!done) { done = true; bad({ code: 3 }); } }, 12000);
      navigator.geolocation.getCurrentPosition(function (p) { if (done) return; done = true; clearTimeout(t); ok({ lat: p.coords.latitude, lng: p.coords.longitude }); },
        function (e) { if (done) return; done = true; clearTimeout(t); bad(e || {}); }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 });
    });
  }
  function nearGo(useLoc) {
    var N = view.near; N.useLoc = useLoc; N.step = 'busy'; N.msg = useLoc ? 'Finding courses near you…' : 'Getting the course list…'; N.pos = null; N.more = 5; render();
    var where = useLoc ? nearWhere().then(function (p) { return p; }, function (e) { return { err: e }; }) : Promise.resolve(null);
    Promise.all([nearLoad(), where]).then(function (a) {
      if (view.near !== N) return;
      var p = a[1], msg = '';
      if (p && p.err) { msg = p.err.code === 1 ? 'Location is turned off for Strokewise – search by name instead.' : 'Couldn\'t get your location – search by name instead.'; p = null; }
      nearSet({ step: 'list', pos: p, msg: msg });
    }, function () { if (view.near === N) nearSet({ step: 'err', retry: true, msg: 'Couldn\'t download the course list – check your connection and try again, or type the course in yourself.' }); });
  }
  function gcGet(path) {
    var G = window.GOLF_CONFIG || {}, base = String(G.GOLFCORE_BASE || '').replace(/\/+$/, ''); // the relay adds the key; none in the app
    if (!base) return Promise.reject(Object.assign(new Error('no GolfCore address'), { status: 503 }));
    return fetch(base + path, { headers: { Accept: 'application/json' } }).then(function (res) {
      if (!res.ok) { var e = new Error('golfcore ' + res.status); e.status = res.status; throw e; } return res.json(); });
  }
  function gcErr(e) {
    var st = e && e.status;
    if (!st) return 'No connection right now, so the scorecard can\'t be fetched. Try again when you have signal, or type it in yourself.';
    if (st === 404) return 'GolfCore doesn\'t have a scorecard for this course.';
    if (st === 429) return 'The free course lookups are used up for now. Try again later, or type it in yourself.';
    if (st === 401 || st === 403) return 'The course lookup isn\'t working right now (see the README). You can type the card in yourself.';
    return 'Couldn\'t get the scorecard right now. Try again, or type it in yourself.';
  }
  function nearUse(c) { view.newC = { id: c.id, tee: (c.tees[0] || {}).name || '' }; view.newAdd = false; view.crsOpen = false; view.near = null; render(); }
  function nearPick(i) {
    var r = NEARLIST[i], C = NEAR.COL, N = view.near, saved = courses().filter(function (c) { return c.ogKey === NEAR.key(r); })[0];
    if (saved) { nearUse(saved); return; } // already saved (and maybe edited): never fetched again
    N.row = r; N.step = 'busy'; N.msg = 'Getting the scorecard for ' + r[C.name] + '…'; N.retry = null; render();
    gcGet('/courses?near=' + r[C.lat] + ',' + r[C.lng] + '&radius=3&limit=10').then(function (j) {
      if (view.near !== N) return;
      var M = NEAR.match(r, j.courses || []);
      if (!M.best) return nearSet({ step: 'err', retry: false, msg: 'GolfCore doesn\'t list this course yet. You can type the card in yourself.' });
      if (M.close) return nearSlug(M.best.g.slug);
      nearSet({ step: 'confirm', cands: M.list.slice(0, 5) });
    }, function (e) { if (view.near === N) nearSet({ step: 'err', retry: function () { nearPick(i); }, msg: gcErr(e) }); });
  }
  function nearSlug(slug) {
    var N = view.near, have = courses().filter(function (c) { return c.gcId === slug; });
    if (have.length === 1) { nearUse(have[0]); return; }
    N.step = 'busy'; N.msg = 'Getting the scorecard…'; render();
    gcGet('/courses/' + encodeURIComponent(slug)).then(function (d) {
      if (view.near !== N) return;
      var L = d.layouts || [];
      if (!L.some(function (l) { return (l.holes || []).length || (l.tees || []).length; })) return nearSet({ step: 'err', retry: false, msg: 'GolfCore has ' + d.name + ' but no scorecard for it yet. You can type it in yourself.' });
      if (L.length > 1) return nearSet({ step: 'layout', detail: d });
      nearSave(d, 0);
    }, function (e) { if (view.near === N) nearSet({ step: 'err', retry: function () { nearSlug(slug); }, msg: gcErr(e) }); });
  }
  function nearSave(d, k) {
    var c = COURSES.clean(NEAR.fromGolfCore(d, k, view.near.row)), list = courses(), old = list.filter(function (x) { return x.id === c.id; })[0];
    if (old) { nearUse(old); return; } // Scott's copy (edited or not) always wins over a fresh import
    list.unshift(c); saveCourses(list); backupDirty(3000); toast('Saved ' + c.name); nearUse(c);
  }
  function nearManual() { var r = view.near && view.near.row; view.near = null; cardOpen('new', COURSES.blankCourse(r ? r[NEAR.COL.name] : String(view.newName || '').trim())); }
  function nearAct(act, b) {
    var N = view.near;
    switch (act) {
      case 'nearopen': view.near = { step: 'ask' }; view.crsOpen = false; render(); return;
      case 'neargo': nearGo(true); return;
      case 'nearname': nearGo(false); return;
      case 'nearmore': if (N) { N.more = (N.more || 5) + 5; render(); } return;
      case 'nearpick': nearPick(+b.getAttribute('data-i')); return;
      case 'nearcand': if (N && N.cands) nearSlug(N.cands[+b.getAttribute('data-k')].g.slug); return;
      case 'nearlayout': if (N && N.detail) nearSave(N.detail, +b.getAttribute('data-k')); return;
      case 'nearretry': if (N && typeof N.retry === 'function') N.retry(); else if (N) nearGo(!!N.useLoc); return;
      case 'nearmanual': nearManual(); return;
      case 'nearclose': view.near = null; render(); return;
    }
  }
  // Open a saved course in the card editor from the New round sheet (rename tees, fix numbers, or add a tee box)
  function newEdit(addTee) {
    var nc = view.newC && courseById(view.newC.id); if (!nc) return;
    var c = JSON.parse(JSON.stringify(nc)), sel = Math.max(0, c.tees.map(function (t) { return t.name; }).indexOf(view.newC.tee));
    if (addTee) { c.tees.push({ name: '', yards: COURSES.pad([]) }); sel = c.tees.length - 1; }
    cardOpen('new', c); view.card.sel = sel; view.card.addTee = !!addTee; render();
    if (addTee) { var ti = document.querySelector('[data-cf="tee"]'); if (ti) ti.focus(); }
  }
  function cardOpen(from, c) {
    var keep = from === 'new' ? { newC: view.newC, newAdd: view.newAdd, newName: view.newName, newBl: view.newBl } : null;
    view.card = { from: from, course: c || COURSES.blankCourse(''), sel: 0, keep: keep }; view.screen = 'card'; view.hmenu = null; render(); window.scrollTo(0, 0);
  }
  function cardBack() {
    var C = view.card;
    view.card = null;
    if (C && C.from === 'new') { view.screen = 'home'; view.hmenu = 'new'; if (C.keep) { view.newC = C.keep.newC; view.newAdd = C.keep.newAdd; view.newName = C.keep.newName; view.newBl = C.keep.newBl; } } else { view.screen = C && C.from === 'archive' ? 'courses' : 'home'; }
    render(); window.scrollTo(0, 0);
  }
  function cardTop(title) { return '<div class="topbar frost"><button class="txt frostbtn" data-act="cardback">‹ Back</button><div class="title"><b>' + title + '</b></div><span></span></div>'; }
  function cardHTML() {
    var C = view.card, c = C.course, h = '<div class="frostpage theme-sky cardpage">';
    { // v89: typed in only (the photo scan is gone)
      var t = c.tees[C.sel] || c.tees[0], P = c.pars, Y = t.yards;
      var miss = 0; for (var i = 0; i < 18; i++) if (P[i] == null || Y[i] == null) miss++;
      h += cardTop(courseById(c.id) ? 'Edit course' : 'Add a course') + '<div class="frostcard cardrev"><input type="text" class="crsname" data-cf="name" placeholder="Course name" value="' + esc(c.name) + '" autocomplete="off">' +
        '<p class="teelbl" id="revteelbl">Tee boxes</p><div class="revtees">' + c.tees.map(function (x, k) { return '<button class="frostchip' + (k === C.sel ? ' sel' : '') + '" data-act="cardsel" data-i="' + k + '">' + teeDot(x.name) + esc(teeLabel(x, k)) + '</button>'; }).join('') +
        '<button class="frostchip addtee" data-act="cardaddtee" aria-label="Add a tee box">＋ Tee box</button></div>' +
        '<label class="teelbl" for="teenamein">Name these tees</label><div class="teename"><input type="text" id="teenamein" data-cf="tee" value="' + esc(t.name) + '" placeholder="e.g. White, Red, Truckee" autocomplete="off">' + (c.tees.length > 1 ? '<button class="frostdanger" data-act="carddeltee" aria-label="Remove this tee box">🗑</button>' : '') + '</div>' +
        '<div class="teequick" id="teequick" role="group" aria-label="Common tee names">' + COURSES.TEE_CHIPS.map(function (n) { var on = String(t.name || '').trim().toLowerCase() === n.toLowerCase();
          return '<button type="button" class="frostchip tq tq-' + n.toLowerCase() + (on ? ' sel' : '') + '" aria-pressed="' + on + '" data-act="cardteeq" data-v="' + n + '"><i aria-hidden="true"></i>' + n + '</button>'; }).join('') + '</div>' +
        '<div class="revgrid">' + [0, 9].map(function (f) {
          var rows = '<div class="rg-h"><span>#</span><span>Par</span><span>Yds</span></div>';
          for (var j = f; j < f + 9; j++) rows += '<div class="rg-r' + (P[j] == null || Y[j] == null ? ' miss' : '') + '" data-h="' + j + '"><span>' + (j + 1) + '</span><input type="text" inputmode="numeric" maxlength="1" data-cf="par" placeholder="–" data-i="' + j + '" value="' + (P[j] == null ? '' : P[j]) + '" aria-label="Par hole ' + (j + 1) + '">' +
            '<input type="text" inputmode="numeric" maxlength="3" data-cf="yd" placeholder="–" data-i="' + j + '" value="' + (Y[j] == null ? '' : Y[j]) + '" aria-label="Yards hole ' + (j + 1) + '"></div>';
          return '<div class="rg-col">' + rows + '<div class="rg-t"><span>' + (f ? 'In' : 'Out') + '</span><b id="rgp' + f + '">' + (COURSES.sum(P.slice(f, f + 9)) || '') + '</b><b id="rgy' + f + '">' + (COURSES.teeTotal(t, f, f + 9) || '') + '</b></div></div>';
        }).join('') + '</div><p class="revtot" id="revtot">Par ' + (COURSES.sum(P) || '–') + ' · ' + (teeTot(t) || '–') + ' yd</p>' +
        (miss ? '<p class="revmiss" id="revmiss">' + miss + ' hole' + (miss === 1 ? '' : 's') + ' to fill</p>' : '') + (c.src === 'golfcore' ? gcCredit(c) : '') + '</div>' +
        '<div class="tiprow">' + tipBtn('revinfo', 'i', 'About this check') + tipLbl('revinfo', 'About this card') + tipText('revinfo', 'Type the par and yards from the scorecard. Tap any box to fix a number. Add a tee box for each set of tees – every tee box is saved, and the round uses the one you pick.') + '</div>' +
        '<button class="big frostmain" data-act="cardsave">✓ Save course</button>';
    }
    return h + '</div>';
  }
  function cardRefresh() { // totals + "to fill" in place while typing (keeps the keyboard up)
    var C = view.card, c = C.course, t = c.tees[C.sel], P = c.pars, Y = t.yards, miss = 0;
    [0, 9].forEach(function (f) { var a = document.getElementById('rgp' + f), b = document.getElementById('rgy' + f); if (a) a.textContent = COURSES.sum(P.slice(f, f + 9)) || ''; if (b) b.textContent = COURSES.teeTotal(t, f, f + 9) || ''; });
    for (var i = 0; i < 18; i++) { var m = P[i] == null || Y[i] == null; if (m) miss++; var rw = document.querySelector('.rg-r[data-h="' + i + '"]'); if (rw) rw.classList.toggle('miss', m); }
    var tt = document.getElementById('revtot'); if (tt) tt.textContent = 'Par ' + (COURSES.sum(P) || '–') + ' · ' + (teeTot(t) || '–') + ' yd';
    var mm = document.getElementById('revmiss'); if (mm) mm.textContent = miss ? miss + ' hole' + (miss === 1 ? '' : 's') + ' to fill' : '';
  }
  function cardSave() {
    var C = view.card, kept = COURSES.keptTees(C.course.tees);
    if (!String(C.course.name || '').trim()) { toast('Add the course name'); var ni = document.querySelector('[data-cf="name"]'); if (ni) ni.focus(); return; }
    var unnamed = kept.length > 1 ? C.course.tees.indexOf(kept.filter(function (x) { return COURSES.noName(x.name); })[0]) : -1;
    if (unnamed >= 0) { C.sel = unnamed; render(); toast('Name each tee box – e.g. White or Red'); var tn0 = document.querySelector('[data-cf="tee"]'); if (tn0) tn0.focus(); return; }
    var c = COURSES.clean(C.course), selK = kept.indexOf(C.course.tees[C.sel]);
    if (c.src) c.edited = true; // v113: an imported course Scott has changed – a later import never replaces it
    var list = courses().filter(function (x) { return x.id !== c.id; }); list.unshift(c); saveCourses(list); backupDirty(3000);
    var tee = (c.tees[selK] || c.tees[0] || {}).name || '';
    toast('Saved ' + c.name); view.card = null;
    if (C.from === 'new') { if (C.keep) view.newBl = C.keep.newBl; view.newC = { id: c.id, tee: tee, fold: !!tee }; view.newAdd = false; view.newName = ''; view.screen = 'home'; view.hmenu = 'new'; } else view.screen = 'courses';
    render(); window.scrollTo(0, 0);
  }
  function coursesHTML() {
    var list = courses(), h = '<div class="frostpage theme-sky coursespage"><div class="topbar frost"><button class="txt frostbtn" data-act="archive">‹ Settings</button><div class="title"><b>Courses</b><span>' + list.length + ' saved</span></div><span></span></div>';
    h += list.map(function (c) { return '<div class="frostcard crsrow"><button class="crsopen" data-act="cardedit" data-id="' + esc(c.id) + '"><b>' + esc(c.name) + '</b><small>' + c.tees.map(function (t) { return esc(t.name); }).join(' · ') + ' · par ' + (COURSES.sum(c.pars) || '–') + '</small></button>' +
      '<button class="frostdanger crsdel" data-act="coursedel" data-id="' + esc(c.id) + '" aria-label="Delete ' + esc(c.name) + '">🗑</button></div>'; }).join('');
    if (!list.length) h += '<p class="frostnote cardnote">No saved courses yet.</p>';
    h += '<button class="big frostmain" data-act="crsadd">＋ Add a course</button>';
    h += '<div class="tiprow">' + tipBtn('crsinfo', 'i', 'About saved courses') + tipLbl('crsinfo', 'About saved courses') + tipText('crsinfo', 'Pick a course and tee when you start a round – each hole\'s par and tee distance are filled in. Tap a course to rename it or fix numbers. Courses are in your backups.') + '</div>';
    return h + '</div>';
  }
  // ---------- My Bag (v92): clubs + carries, and carries for other elevations / temperatures (physics in bag.js) ----------
  // Club picker on the shot rows / voice card: the bag's clubs when it has any (else the standard list). A club already on a
  // shot that isn't in the bag is still listed, so older rounds show what was picked.
  // v293 (Scott): club quick keys – the bag club whose carry is closest to the distance (Driver off the tee on a par 4 / 5), with the club either
  // side of it (club up / club down); More ▾ has the rest of the bag. The likely club is filled in for you (row.clubAuto) and follows the
  // distance until you tap a club yourself. No carries in the bag → the plain club list, as before.
  function clubPlan(h, k, row) {
    var b = bag(), L = BAG.pickerClubs(b).filter(function (c) { return c.carry > 0 && !/^putter$/i.test(c.code); }); if (L.length < 3) return null;
    var cy = function (c) { return b.useCond ? (BAG.clubCarry(c, b) || c.carry) : c.carry; }, d = +row.dist, tee = k === 0, par = Number(h.par) || 4, i;
    var drv = L.map(function (c) { return /^driver$/i.test(c.code); }).indexOf(true);
    if (tee && par >= 4 && drv >= 0) i = drv;
    else if (!(d > 0)) return { L: L, cy: cy, likely: null };
    else { var M = L.map(function (c, j) { return j; }).filter(function (j) { return tee || j !== drv; });
      i = M.reduce(function (best, j) { return Math.abs(cy(L[j]) - d) < Math.abs(cy(L[best]) - d) ? j : best; }, M[0]); }
    return { L: L, cy: cy, likely: L[i].code };
  }
  function clubAuto(h, k, row) { // keeps the likely club filled in until the player picks one
    if (row.club && !row.clubAuto) return; if (SG.lieOf(h.rows, k) === 'green') return; var P = clubPlan(h, k, row); if (!P || !P.likely) return; // putts: Putter
    if (row.club !== P.likely) { row.club = P.likely; row.clubAuto = true; save(); }
  }
  function clubQuickHTML(h, k, row) {
    var P = clubPlan(h, k, row); if (!P) return '';
    var L = P.L, codes = L.map(function (c) { return c.code; }), at = codes.indexOf(row.club || P.likely || ''); if (at < 0) at = codes.indexOf(P.likely); if (at < 0) at = 0;
    var s0 = Math.max(0, Math.min(at - 1, L.length - 3)), Q = L.slice(s0, s0 + 3), inQ = Q.some(function (c) { return c.code === row.club; });
    var rest = clubChoices(row.club).filter(function (c) { return !Q.some(function (q) { return q.code === c.code; }); });
    var more = row.club && !inQ ? row.club : 'More';
    return '<div class="clubq" role="group" aria-label="Shot ' + (k + 1) + ' club">' + Q.map(function (c) { var on = row.club === c.code;
      return '<button type="button" class="cqb' + (on ? ' on' : '') + (c.code === P.likely ? ' likely' : '') + '" data-act="clubq" data-k="' + k + '" data-v="' + esc(c.code) + '" aria-pressed="' + on + '"><b>' + esc(c.code) + '</b><small>' + Math.round(P.cy(c)) + '</small></button>'; }).join('') +
      '<span class="ddwrap cqmore' + (row.club && !inQ ? ' on' : '') + '"><span class="cqb cqmb" aria-hidden="true"><b>' + esc(more) + ' <i>▾</i></b></span><select class="ddover" data-f="club" data-k="' + k + '" aria-label="Shot ' + (k + 1) + ' club – more">' +
      '<option value="" disabled' + (inQ ? ' selected' : '') + '>More…</option>' + rest.map(function (c) { return '<option value="' + esc(c.code) + '"' + (row.club === c.code ? ' selected' : '') + '>' + esc(c.label) + '</option>'; }).join('') + '</select></span></div>';
  }
  function clubChoices(cur) {
    var b = bag(), L = BAG.pickerClubs(b), out = L.length ? L.map(function (c) { var a = b.useCond && c.carry ? BAG.clubCarry(c, b) : null;
      return { code: c.code, label: c.code + (a ? ' · ' + Math.round(a) : '') }; }) : SG.CLUBS.map(function (c) { return { code: c, label: c }; });
    if (cur && !out.some(function (x) { return x.code === cur; })) out.push({ code: cur, label: cur });
    if (!out.some(function (x) { return /^putter$/i.test(x.code); })) out.push({ code: 'Putter', label: 'Putter' }); // v181 (Scott): putting from off the green – the fringe, a tight fairway
    return out;
  }
  function fmtFt(v) { return Math.round(v).toLocaleString('en-US') + ' ft'; }
  function condText(c) { return fmtFt(c.elev) + ' · ' + Math.round(c.temp) + '°F'; }
  // v106: summary under "Adjust for playing conditions" – the baseline, plus the slider values when they differ from it
  // v108: in density altitude mode the "now" part is the density altitude instead of elevation · temperature
  function condNow(b) { return b.useDA ? fmtFt(b.da) + ' density altitude' : condText(b.cond); }
  function condSum(b) { return 'Carries entered at ' + condText(b.base) + (BAG.sameCond(b) ? '' : ' · now ' + condNow(b)); }
  function adjHead(b) { return b.useDA ? 'DA ' + fmtFt(b.da) : condText(b.cond); }
  // v108: the "?" card next to Use density altitude – plain words, the free app, the easiest way to use it
  function daHelpHTML() {
    return '<div class="dahelp-back" id="dahelpback" data-act="bagact" data-v="dahelp"></div><div class="dahelp frostcard" id="dahelp" role="dialog" aria-modal="true" aria-labelledby="dahelph">' +
      '<p class="dahh" id="dahelph">What is density altitude?</p>' +
      '<p>It’s how thin the air plays – one number that rolls elevation, temperature, air pressure and humidity together.</p>' +
      '<p>Higher or hotter means thinner air, so the ball carries farther. Below sea level (a negative number) means thicker air and shorter carries.</p>' +
      '<p class="daex">For example, Reno at 5,000 ft can read around 8,000 ft, and Sacramento at 800 ft can read around −1,200 ft.</p>' +
      '<p>The free iPhone app <a href="https://apps.apple.com/us/app/density-altitude/id994402197" target="_blank" rel="noopener" id="daapplink">Density Altitude+ by Rate of Climb</a> shows it for where you are.</p>' +
      '<p>Easiest way: check “Use density altitude” and type the app’s “Density Altitude” number in the box.</p>' +
      '<button class="frostbtn dahclose" id="dahclose" data-act="bagact" data-v="dahelp">Close</button></div>';
  }
  function bagSub(c) { var t = BAG.title(c), l = c.loft != null && c.cat !== 'pt' ? (Math.round(c.loft * 10) / 10) + '°' : ''; return [t, l].filter(Boolean).join(' · ') || BAG.CAT_NAME[c.cat] || 'Club'; }
  function adjHTML(c, b) {
    if (!c.carry || c.cat === 'pt' || BAG.sameCond(b)) return '';
    var a = Math.round(BAG.clubCarry(c, b)), d = a - c.carry;
    return '<b>' + a + '</b><small class="' + (d > 0 ? 'up' : d < 0 ? 'down' : '') + '">' + (d > 0 ? '+' + d : d < 0 ? '−' + Math.abs(d) : '±0') + '</small>';
  }
  function bagHTML() {
    var b = bag(), A = view.bagAdd, n = b.clubs.length;
    var h = '<div class="frostpage theme-sky bagpage"><div class="topbar frost">' + (A ? '<button class="txt frostbtn" data-act="bagact" data-v="addback">‹ Back</button>' : '<button class="txt frostbtn" data-act="home">‹ Home</button>') +
      '<div class="title"><b>' + (A ? 'Add clubs' : 'My Bag') + '</b><span>' + n + ' club' + (n === 1 ? '' : 's') + '</span></div><span></span></div>';
    if (A) return h + bagAddHTML(A) + '</div>';
    h += bagSegHTML('bag');
    if (!n) return h + '<div class="frostcard bagempty" id="bagempty"><b>Your bag is empty</b><p>Add your clubs and how far each one carries. They show up in the club picker during a round, and you can see your carries for any elevation and temperature.</p></div>' +
      '<button class="big frostmain" data-act="bagact" data-v="add" id="bagaddbtn">＋ Add clubs</button></div>';
    var same = BAG.sameCond(b), list = BAG.sorted(b);
    // v106: the conditions card is a collapsible section, collapsed every time the page opens (view.bagCondOpen is not saved)
    var co = !!view.bagCondOpen;
    h += '<div class="frostcard bagcond' + (co ? ' open' : '') + '" id="bagcond"><button class="bcfold" id="bagcondh" data-act="bagact" data-v="condfold" aria-expanded="' + co + '" aria-controls="bagcondb">' +
      '<span class="bcft"><b>Adjust for playing conditions</b><small id="bagcondsum">' + condSum(b) + '</small></span><i class="bcchev" aria-hidden="true"></i></button>';
    if (!co) h += '</div>';
    else h += '<div class="bcbody" id="bagcondb">';
    if (co) h += '<div class="bcbase"><span>Carries entered at</span><b id="bagbase">' + condText(b.base) + '</b><button class="bclink" data-act="bagact" data-v="baseedit" aria-expanded="' + !!view.bagBaseEdit + '">' + (view.bagBaseEdit ? 'Close' : 'Change') + '</button></div>';
    if (co && view.bagBaseEdit) h += '<div class="bcbedit" id="bagbedit"><label>Elevation<span><input type="text" inputmode="numeric" id="bagbelev" maxlength="5" value="' + b.base.elev + '"> ft</span></label>' +
      '<label>Temperature<span><input type="text" inputmode="numeric" id="bagbtemp" maxlength="3" value="' + b.base.temp + '"> °F</span></label><button class="bcsave" data-act="bagact" data-v="basesave">Save</button></div>' +
      '<p class="bchint">Where and when you measured your carries – e.g. Reno is about 4,500–5,000 ft, San Diego is near sea level.</p>';
    if (co) h += '<p class="bchead">Playing somewhere else?</p>' +
      '<div class="bcdarow"><label class="bcuse bcda"><input type="checkbox" id="bagusda"' + (b.useDA ? ' checked' : '') + '> Use density altitude</label>' +
      '<button type="button" class="dahbtn" id="dahbtn" data-act="bagact" data-v="dahelp" aria-label="What is density altitude?" aria-expanded="' + !!view.bagDaHelp + '">?</button></div>';
    if (co && b.useDA) h += '<div class="bcslide" id="bagdaslide"><div class="bclbl"><span>Density altitude</span><span class="datype"><button type="button" class="dasign" id="bagdasign" data-act="bagact" data-v="dasign" aria-label="Switch between above and below sea level">±</button>' +
      '<input type="text" inputmode="text" pattern="-?[0-9]*" enterkeyhint="done" autocomplete="off" id="bagdatxt" maxlength="6" value="' + Math.round(b.da) + '" aria-label="Density altitude in feet (can be negative)"> ft</span></div>' +
      '<input type="range" id="bagda" min="' + BAG.DA_MIN + '" max="' + BAG.DA_MAX + '" step="100" value="' + Math.round(b.da) + '" aria-label="Density altitude in feet"><div class="bcends"><span>−3,000 ft</span><span>12,000 ft</span></div>' +
      '<p class="bcdabase" id="bagdabase">Your baseline air (' + condText(b.base) + ') is about ' + fmtFt(BAG.baseDA(b)) + ' density altitude.</p></div>';
    if (co && !b.useDA) h += '' +
      '<div class="bcslide"><div class="bclbl"><span>Elevation</span><b id="bagelevv">' + fmtFt(b.cond.elev) + '</b></div><input type="range" id="bagelev" min="0" max="9000" step="100" value="' + b.cond.elev + '" aria-label="Elevation in feet"><div class="bcends"><span>Sea level</span><span>9,000 ft</span></div></div>' +
      '<div class="bcslide"><div class="bclbl"><span>Temperature</span><b id="bagtempv">' + Math.round(b.cond.temp) + '°F</b></div><input type="range" id="bagtemp" min="30" max="110" step="1" value="' + b.cond.temp + '" aria-label="Temperature in °F"><div class="bcends"><span>30°F</span><span>110°F</span></div></div>';
    if (co) h += '<div class="bcrow"><button class="frostchip bcreset" id="bagreset" data-act="bagact" data-v="reset"' + (same ? ' disabled' : '') + '>↺ Back to my baseline</button></div>' +
      '<label class="bcuse"><input type="checkbox" id="baguse"' + (b.useCond ? ' checked' : '') + '> Show these carries in the club picker during a round</label>' +
      '<p class="bcnote">Estimates from air density: thinner (higher) or warmer air means less drag and lift, so the ball carries a bit farther. Wind, humidity, ball temperature and firm or soft ground are not included.</p></div></div>';
    if (co && view.bagDaHelp) h += daHelpHTML();
    h += '<div class="bagsort" role="group" aria-label="Sort clubs"><button class="frostchip' + (b.sort === 'club' ? ' sel' : '') + '" data-act="bagact" data-v="sortclub">By club</button><button class="frostchip' + (b.sort === 'carry' ? ' sel' : '') + '" data-act="bagact" data-v="sortcarry">By carry</button></div>';
    h += '<div class="frostcard baglist' + (same ? ' same' : '') + '" id="baglist"><div class="bagrow bhead"><span>Club</span><span>Carry</span><span class="badj" id="bagadjh">' + (same ? '' : esc(adjHead(b))) + '</span></div>';
    list.forEach(function (c) {
      var ed = view.bagEdit === c.id;
      h += '<div class="bagrow" data-id="' + esc(c.id) + '"><button class="bname" data-act="bagact" data-v="edit" data-id="' + esc(c.id) + '" aria-expanded="' + ed + '"><b>' + esc(c.code) + '</b><small>' + esc(bagSub(c)) + '</small></button>' +
        (c.cat === 'pt' ? '<span class="bcarry none">–</span>' : '<span class="bcarry"><input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" data-bc="carry" data-id="' + esc(c.id) + '" value="' + (c.carry || '') + '" placeholder="–" aria-label="' + esc(c.code) + ' carry in yards"><i>yd</i></span>') +
        '<span class="badj" data-adj="' + esc(c.id) + '">' + adjHTML(c, b) + '</span></div>';
      if (ed) h += '<div class="bagedit" id="bagedit"><label>Name<input type="text" data-bc="code" data-id="' + esc(c.id) + '" maxlength="14" value="' + esc(c.code) + '"></label>' +
        (c.cat === 'pt' ? '' : '<label>Loft °<input type="text" inputmode="decimal" data-bc="loft" data-id="' + esc(c.id) + '" maxlength="4" value="' + (c.loft == null ? '' : c.loft) + '"></label>') +
        '<label class="wide">Brand &amp; model<input type="text" data-bc="model" data-id="' + esc(c.id) + '" maxlength="60" value="' + esc(BAG.title(c)) + '"></label>' +
        '<div class="bebtns"><button class="frostdanger" data-act="bagact" data-v="remove" data-id="' + esc(c.id) + '">Remove</button><button class="frostbtn" data-act="bagact" data-v="edit" data-id="' + esc(c.id) + '">Done</button></div></div>';
    });
    h += '</div><button class="big frostmain" data-act="bagact" data-v="add" id="bagaddbtn">＋ Add clubs</button>';
    h += '<div class="tiprow">' + tipBtn('baginfo', 'i', 'About My Bag') + tipLbl('baginfo', 'About My Bag') + tipText('baginfo', 'Type how far each club carries (in the air, yards) at your usual course. Tap a club to change its name or loft, or remove it. Your bag is saved on this phone and in your backups. Carry estimates come from a small ball-flight model using air density – a guide, not a guarantee.') + '</div>';
    return h + '</div>';
  }
  // ---------- v102 My Bag page: Bag | Wedge matrix toggle (Profile is gone; Player name lives in Settings; v227 clock system) ----------
  function bagSegHTML(on) {
    return '<div class="bagseg" id="bagseg" role="tablist" aria-label="My Bag">' + [['bag', 'Bag'], ['wedges', 'Wedge matrix']].map(function (t) {
      var sel = t[0] === on; return '<button role="tab" class="' + (sel ? 'on' : '') + '" data-act="' + t[0] + '" id="seg' + t[0] + '" aria-selected="' + sel + '">' + t[1] + '</button>'; }).join('') + '</div>';
  }
  function wedgeClubs() { // short clubs from the bag (wedges + PW/9i-ish lofts), else a standard wedge list
    var L = BAG.sorted(bag(), 'club').filter(function (c) { return c.cat === 'we' || (c.cat === 'ir' && ((c.loft != null && c.loft >= 40) || /^(9i|pw|gw|aw|sw|lw|uw)$/i.test(c.code))) || (c.cat === 'ot' && c.loft >= 40); });
    return L.length ? L.map(function (c) { return { code: c.code, carry: c.carry || null }; }) : WEDGES.STD_CLUBS.map(function (c) { return { code: c, carry: null }; });
  }
  function wClubLbl(c) { return /^\d{2}$/.test(c) ? c + '°' : c; }
  function wChips(y, f, list, cur) {
    return '<div class="bagchips wchips" data-f="' + f + '">' + list.map(function (o) { return '<button class="frostchip' + (cur === o[0] ? ' sel' : '') + '" data-act="wact" data-v="set" data-y="' + y + '" data-f="' + f + '" data-k="' + esc(o[0]) + '" aria-pressed="' + (cur === o[0]) + '">' + esc(o[1]) + '</button>'; }).join('') + '</div>';
  }
  function wNote(y, f, val, ph) { return '<input type="text" class="wnote" data-wn="' + f + '" data-y="' + y + '" maxlength="80" value="' + esc(val || '') + '" placeholder="' + esc(ph) + '">'; }
  function clockClubCodes() {
    var L = wedgeClubs(), codes = L.map(function (c) { return c.code; });
    if (!codes.length || codes.join() === WEDGES.STD_CLUBS.join()) return WEDGES.CLOCK_CLUBS.slice();
    return codes;
  }
  function clockAng(label) { // degrees clockwise from 12
    if (label === 'Full') return 0;
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(label || ''));
    if (!m) return null;
    return ((+m[1]) % 12) * 30 + (+m[2]) * 0.5;
  }
  function clockPickerHTML(cur, i) {
    var custom = !!view.wClkCustom || WEDGES.CLOCK_POS.indexOf(cur) < 0;
    function pt(deg, r) { var a = (deg - 90) * Math.PI / 180; return [100 + r * Math.cos(a), 100 + r * Math.sin(a)]; }
    var svg = '<svg class="wclkface" viewBox="0 0 200 200" aria-hidden="true">';
    svg += '<circle class="wclk-ring" cx="100" cy="100" r="78" fill="none"/>';
    for (var ti = 0; ti < 12; ti++) {
      var a = ti * 30, inner = (ti % 3 === 0) ? 66 : 71, p1 = pt(a, inner), p2 = pt(a, 78);
      svg += '<line class="wclk-tick' + (ti % 3 === 0 ? ' major' : '') + '" x1="' + p1[0].toFixed(1) + '" y1="' + p1[1].toFixed(1) + '" x2="' + p2[0].toFixed(1) + '" y2="' + p2[1].toFixed(1) + '"/>';
    }
    var sel = custom ? null : clockAng(cur);
    if (sel != null) { var ph0 = pt(sel, 48), ph1 = pt(sel, 70); svg += '<line class="wclk-hand" x1="' + ph0[0].toFixed(1) + '" y1="' + ph0[1].toFixed(1) + '" x2="' + ph1[0].toFixed(1) + '" y2="' + ph1[1].toFixed(1) + '"/>'; }
    svg += '<circle class="wclk-hub" cx="100" cy="100" r="2.4"/>';
    [[0, 'Full'], [90, '3'], [180, '6'], [270, '9']].forEach(function (n) {
      var p = pt(n[0], 32);
      svg += '<text class="wclk-num" x="' + p[0].toFixed(1) + '" y="' + p[1].toFixed(1) + '" text-anchor="middle" dominant-baseline="middle">' + n[1] + '</text>';
    });
    svg += '</svg>';
    var dots = '';
    WEDGES.CLOCK_POS.forEach(function (lab) {
      var deg = clockAng(lab); if (deg == null) return;
      var p = pt(deg, 78), on = !custom && cur === lab;
      dots += '<button type="button" class="wclkdot' + (lab === 'Full' ? ' wclkfull' : '') + (on ? ' on' : '') + '" style="left:' + (p[0] / 200 * 100).toFixed(2) + '%;top:' + (p[1] / 200 * 100).toFixed(2) + '%" data-act="wact" data-v="clockset" data-k="' + lab + '" aria-label="' + lab + '" aria-pressed="' + on + '"></button>';
    });
    var h = '<div class="wclkpick" id="wclkpick" data-act="wact" data-v="clockpickclose">';
    h += '<div class="wclkpick-card" id="wclkpickcard" data-act="wact" data-v="clockpicknoop">';
    h += '<p class="wclkpick-h">Swing length</p>';
    h += '<div class="wclkface-wrap">' + svg + dots + '</div>';
    h += '<div class="bagchips wclkchips">';
    WEDGES.CLOCK_POS.forEach(function (lab) {
      var on = !custom && cur === lab;
      h += '<button type="button" class="frostchip' + (on ? ' sel' : '') + '" data-act="wact" data-v="clockset" data-k="' + lab + '" aria-pressed="' + on + '">' + lab + '</button>';
    });
    h += '<button type="button" class="frostchip bother' + (custom ? ' sel' : '') + '" data-act="wact" data-v="clockcustom" aria-pressed="' + custom + '">Custom</button></div>';
    if (custom) h += '<input type="text" class="wnote" id="wclkcustom" maxlength="20" value="' + esc(WEDGES.CLOCK_POS.indexOf(cur) < 0 ? (cur || '') : '') + '" placeholder="e.g. 8:00 or Half">';
    h += '<button type="button" class="frostbtn wclkdone" data-act="wact" data-v="clockpickdone">Done</button>';
    return h + '</div></div>';
  }
  function clockHTML(w) {
    w = WEDGES.ensureClock(w, clockClubCodes());
    var C = w.clock, edit = !!view.wEdit, pick = view.wClkPick;
    var h = '<div class="frostcard wclockcard" id="wclock">';
    h += '<div class="wclockwrap"><table class="wclock" id="wclocktable"><thead><tr><th class="wclklbl"></th>';
    C.clubs.forEach(function (c, ci) {
      h += '<th>' + esc(WEDGES.clubLabel(c));
      if (edit) h += '<button type="button" class="wclkx" data-act="wact" data-v="clockdelclub" data-i="' + ci + '" aria-label="Remove ' + esc(WEDGES.clubLabel(c)) + '">×</button>';
      h += '</th>';
    });
    h += '</tr></thead><tbody>';
    C.rows.forEach(function (r, i) {
      h += '<tr data-i="' + i + '"><th class="wclklbl">';
      if (edit) h += '<button type="button" class="wclktime" data-act="wact" data-v="clockpick" data-i="' + i + '" aria-label="Swing length">' + esc(r.label) + '</button>';
      else h += '<span class="wclktime ro">' + esc(r.label) + '</span>';
      if (edit) h += '<button type="button" class="wclkx" data-act="wact" data-v="clockdelrow" data-i="' + i + '" aria-label="Remove ' + esc(r.label) + '">×</button>';
      h += '</th>';
      C.clubs.forEach(function (c) {
        var y = r.yd && r.yd[c], val = y != null ? y : '';
        if (edit) h += '<td><input type="text" inputmode="numeric" pattern="[0-9]*" data-wc="yd" data-i="' + i + '" data-c="' + esc(c) + '" maxlength="3" value="' + val + '" aria-label="' + esc(WEDGES.clubLabel(c) + ' at ' + r.label) + '"></td>';
        else h += '<td' + (val === '' ? ' class="wclkempty"' : '') + '>' + (val === '' ? '–' : val) + '</td>';
      });
      h += '</tr>';
    });
    h += '</tbody></table></div>';
    if (edit) {
      h += '<div class="wclktools">';
      h += '<button type="button" class="frostbtn" data-act="wact" data-v="clockaddrow" id="wclkaddrow">＋ Add swing</button>';
      h += '<div class="bagtype wclkaddc"><input type="text" id="wclkaddc" maxlength="14" placeholder="Club, e.g. 52" value=""><button type="button" class="frostbtn" data-act="wact" data-v="clockaddclub">Add club</button></div>';
      h += '</div>';
    }
    h += '</div>';
    h += '<button class="big frostbtn wedit' + (edit ? ' on' : '') + '" id="wedit" data-act="wact" data-v="editmode" aria-pressed="' + edit + '">' + (edit ? '✓ Done editing' : '✎ Edit') + '</button>';
    h += '<div class="tiprow">' + tipBtn('wedgeinfo', 'i', 'About the clock') + tipLbl('wedgeinfo', 'About the clock') + tipText('wedgeinfo', 'Each row is a swing length – 7:30, 9:00, 10:30 or a full swing. Tap Edit, then type how far each wedge carries at that length. Tap a time to pick another, or Custom to type your own. Add or remove wedges and swings as you like. Everything saves on this phone and goes into your backups.') + '</div>';
    if (edit && pick != null && C.rows[pick]) h += clockPickerHTML(C.rows[pick].label, pick);
    return h;
  }
  function ladCellOf(w, i, club) {
    var r = w && w.ladder && w.ladder.rows && w.ladder.rows[i];
    return (r && r.cells && r.cells[club]) || {};
  }
  function ladCellCardHTML(w, pick) {
    var i = pick.i, club = pick.c, C = w.ladder, r = C.rows[i]; if (!r) return '';
    var cell = ladCellOf(w, i, club), yv = cell.y != null ? cell.y : '';
    var seg = function (lbl, list, f, cur) {
      var s = '<p class="wladseglbl">' + lbl + '</p><div class="wflight wladrow" role="group" aria-label="' + lbl + '">';
      list.forEach(function (o) {
        var on = cur === o[0];
        s += '<button type="button" class="' + (on ? 'on' : '') + '" data-act="wact" data-v="ladset" data-f="' + f + '" data-k="' + esc(o[0]) + '" aria-pressed="' + on + '">' + esc(o[1]) + '</button>';
      });
      return s + '</div>';
    };
    var h = '<div class="wclkpick" id="wladpick" data-act="wact" data-v="ladpickclose">';
    h += '<div class="wclkpick-card wladpick-card" id="wladpickcard" data-act="wact" data-v="ladpicknoop">';
    h += '<p class="wclkpick-h">' + esc(WEDGES.clubLabel(club) + ' · ' + r.label) + '</p>';
    h += '<label class="wladyd"><span>Carry yards</span><input type="text" inputmode="numeric" pattern="[0-9]*" id="wladyd" data-wl="yd" maxlength="3" value="' + yv + '" aria-label="Carry yards"></label>';
    h += seg('Hinge', WEDGES.LADDER_HINGE, 'hinge', cell.hinge);
    h += seg('Ball', WEDGES.LADDER_BALL, 'ball', cell.ball);
    h += seg('Lean', WEDGES.LEAN, 'lean', cell.lean);
    h += '<button type="button" class="frostbtn wclkdone" data-act="wact" data-v="ladpickdone">Done</button>';
    return h + '</div></div>';
  }
  function ladderHTML(w) {
    w = WEDGES.ensureLadder(w, clockClubCodes());
    var C = w.ladder, edit = !!view.wEdit, pick = view.wLadCell;
    var h = '<div class="frostcard wclockcard wladcard" id="wladder">';
    h += '<div class="wclockwrap"><table class="wclock wladderg" id="wladtable"><thead><tr><th class="wclklbl"></th>';
    C.clubs.forEach(function (c, ci) {
      h += '<th>' + esc(WEDGES.clubLabel(c));
      if (edit) h += '<button type="button" class="wclkx" data-act="wact" data-v="laddelclub" data-i="' + ci + '" aria-label="Remove ' + esc(WEDGES.clubLabel(c)) + '">×</button>';
      h += '</th>';
    });
    h += '</tr></thead><tbody>';
    C.rows.forEach(function (r, i) {
      var clk = WEDGES.ladderClock(r.label);
      h += '<tr data-i="' + i + '"><th class="wclklbl"><span class="wladpos">' + esc(r.label) + '</span>';
      if (clk && clk !== r.label) h += '<small class="wladclk">' + esc(clk) + '</small>';
      h += '</th>';
      C.clubs.forEach(function (c) {
        var cell = r.cells && r.cells[c], y = cell && cell.y != null ? cell.y : '', setup = WEDGES.ladSetup(cell);
        var inner = '<b class="wlady">' + (y === '' ? '–' : y) + '</b>' + (setup ? '<small class="wladsetup">' + esc(setup) + '</small>' : '');
        if (edit) h += '<td class="wladcell"><button type="button" class="wladtap' + (y === '' && !setup ? ' empty' : '') + '" data-act="wact" data-v="ladpick" data-i="' + i + '" data-c="' + esc(c) + '" aria-label="' + esc(WEDGES.clubLabel(c) + ' at ' + r.label) + '">' + inner + '</button></td>';
        else h += '<td class="wladcell' + (y === '' && !setup ? ' wclkempty' : '') + '">' + inner + '</td>';
      });
      h += '</tr>';
    });
    h += '</tbody></table></div>';
    if (edit) {
      h += '<div class="wclktools">';
      h += '<div class="bagtype wclkaddc"><input type="text" id="wladaddc" maxlength="14" placeholder="Club, e.g. 52" value=""><button type="button" class="frostbtn" data-act="wact" data-v="ladaddclub">Add club</button></div>';
      h += '</div>';
    }
    h += '</div>';
    h += '<button class="big frostbtn wedit' + (edit ? ' on' : '') + '" id="wedit" data-act="wact" data-v="editmode" aria-pressed="' + edit + '">' + (edit ? '✓ Done editing' : '✎ Edit') + '</button>';
    h += '<div class="tiprow">' + tipBtn('wedgeinfo', 'i', 'About the ladder') + tipLbl('wedgeinfo', 'About the ladder') + tipText('wedgeinfo', 'Each row is a swing length: P1 (7:30), P2 (9:00), P3 (10:30) or a full swing. Tap Edit, then a cell, to set carry yards, hinge (45° or 90°), ball position and shaft lean. The yards show large; the setup sits in a small line under them. Add or remove wedges as you like. Everything saves on this phone and goes into your backups.') + '</div>';
    if (edit && pick && C.rows[pick.i]) h += ladCellCardHTML(w, pick);
    return h;
  }
  function wedgesHTML() {
    var w = wedges(), mode = w.mode === 'clock' || w.mode === 'ladder' ? w.mode : 'yards';
    var fl = 'high', R = WEDGES.rowsOf(w, fl), nw = WEDGES.filled(w, fl), clubs = wedgeClubs(), fromBag = clubs.map(function (c) { return c.code; }).join() !== WEDGES.STD_CLUBS.join();
    var sub = mode === 'clock' ? (WEDGES.clockCells(w) ? WEDGES.clockCells(w) + ' carries set' : 'Clock system')
      : mode === 'ladder' ? (WEDGES.ladCells(w) ? WEDGES.ladCells(w) + ' carries set' : 'Ladder system')
      : (nw + ' of ' + WEDGES.YARDS.length + ' yardages set');
    var h = '<div class="frostpage theme-sky bagpage wedgepage"><div class="topbar frost"><button class="txt frostbtn" data-act="home">‹ Home</button>' +
      '<div class="title"><b>My Bag</b><span>' + sub + '</span></div><span></span></div>' + bagSegHTML('wedges');
    h += '<div class="wflight wmode" id="wmode" role="tablist" aria-label="Wedge matrix">' + [['yards', 'Yardages'], ['clock', 'Clock'], ['ladder', 'Ladder']].map(function (t) {
      var on = t[0] === mode;
      return '<button role="tab" class="' + (on ? 'on' : '') + '" data-act="wact" data-v="mode" data-k="' + t[0] + '" aria-selected="' + on + '">' + t[1] + '</button>';
    }).join('') + '</div>';
    if (mode === 'clock') return h + clockHTML(w) + '</div>';
    if (mode === 'ladder') return h + ladderHTML(w) + '</div>';
    h += '<div class="frostcard wlist" id="wlist">';
    WEDGES.YARDS.forEach(function (y) {
      var r = R[y] || {}, open = view.wOpen === y, sum = WEDGES.summary(r);
      h += '<div class="wrow' + (open ? ' open' : '') + '" data-y="' + y + '"><button class="whead" data-act="wact" data-v="toggle" data-y="' + y + '" aria-expanded="' + open + '"><b>' + y + '<i>yd</i></b><span class="wsum' + (sum ? '' : ' none') + '" data-wsum="' + y + '">' + (sum ? esc(view.wEdit ? sum : WEDGES.summary(r, true) || sum) : 'Not set') + '</span><span class="wchev" aria-hidden="true">' + (open ? '⌃' : '⌄') + '</span></button>';
      var full = open && (view.wEdit || view.wFull === y || !sum);
      if (open && !full) { // v94 simple read-only view: three lines
        var line = function (lbl, val, note) { return '<div class="wsline"><span>' + lbl + '</span><b>' + (val ? esc(val) : note ? esc(note) : '–') + '</b></div>'; };
        h += '<div class="wsimple" id="wsimple">' + line('Club', r.club ? WEDGES.clubLabel(r.club) : '') + line('Ball position', WEDGES.name(WEDGES.BALL, r.ball), r.ballNote) + line('Club position', WEDGES.name(WEDGES.POS, r.pos), r.posNote) + '</div>';
      }
      if (full) {
        var known = clubs.some(function (c) { return c.code === r.club; }), other = view.wOther === y || (r.club && !known);
        h += '<div class="wbody" id="wbody">';
        h += '<h3 class="bagcat">Club</h3><div class="bagchips wchips" data-f="club">' + clubs.map(function (c) { var sel = r.club === c.code; return '<button class="frostchip' + (sel ? ' sel' : '') + '" data-act="wact" data-v="set" data-y="' + y + '" data-f="club" data-k="' + esc(c.code) + '" aria-pressed="' + sel + '">' + esc(wClubLbl(c.code)) + '</button>'; }).join('') +
          '<button class="frostchip bother' + (other ? ' sel' : '') + '" data-act="wact" data-v="other" data-y="' + y + '">Other</button></div>';
        if (other) h += wNote(y, 'club', known ? '' : r.club, 'Club, e.g. 54 or Gap wedge');
        if (!fromBag) h += '<p class="bchint">Add your wedges on the Bag tab to see them here.</p>';
        h += '<h3 class="bagcat">Ball position</h3>' + wChips(y, 'ball', WEDGES.BALL, r.ball) + wNote(y, 'ballNote', r.ballNote, 'Note (optional)');
        h += '<h3 class="bagcat">Shaft lean</h3>' + wChips(y, 'lean', WEDGES.LEAN, r.lean) + wNote(y, 'leanNote', r.leanNote, 'Note (optional)');
        h += '<h3 class="bagcat">Club position</h3>' + wChips(y, 'pos', WEDGES.POS, r.pos) + wNote(y, 'posNote', r.posNote, 'Note, e.g. choke down 1"');
        h += '<h3 class="bagcat">Hinge</h3>' + wChips(y, 'hinge', WEDGES.HINGE, r.hinge);
        h += '<div class="bebtns"><button class="frostdanger" data-act="wact" data-v="clear" data-y="' + y + '"' + (sum ? '' : ' disabled') + '>Clear</button><button class="frostbtn" data-act="wact" data-v="toggle" data-y="' + y + '">Done</button></div></div>';
      }
      h += '</div>';
    });
    h += '</div><button class="big frostbtn wedit' + (view.wEdit ? ' on' : '') + '" id="wedit" data-act="wact" data-v="editmode" aria-pressed="' + !!view.wEdit + '">' + (view.wEdit ? '✓ Done editing' : '✎ Edit') + '</button>';
    h += '<div class="tiprow">' + tipBtn('wedgeinfo', 'i', 'About Wedges') + tipLbl('wedgeinfo', 'About Wedges') + tipText('wedgeinfo', 'One setup for every 10 yards from 40 to 110. Tap a set yardage to see its club, ball position and club position; tap Edit to change anything. Tap an empty yardage to set the club, ball position, shaft lean (degrees forward), club position (P1–P3) and wrist hinge. Switch to Clock or Ladder at the top if you play one of those systems. Everything saves on this phone as you tap and goes into your backups.') + '</div>';
    return h + '</div>';
  }
  function wAct(v, btn) {
    var y = +btn.getAttribute('data-y'), fl = 'high', w = wedges(), R = WEDGES.rowsOf(w, fl), r = R[y] || {};
    if (v === 'mode') {
      var mk = btn.getAttribute('data-k');
      if (mk === 'clock') { w = WEDGES.ensureClock(w, clockClubCodes()); w.mode = 'clock'; }
      else if (mk === 'ladder') { w = WEDGES.ensureLadder(w, clockClubCodes()); w.mode = 'ladder'; }
      else delete w.mode;
      saveWedges(w); view.wEdit = false; view.wClkPick = null; view.wClkCustom = false; view.wLadCell = null; view.wOpen = null; render(); return;
    }
    if (v === 'editmode') { view.wEdit = !view.wEdit; view.wFull = null; view.wOther = null; view.wClkPick = null; view.wClkCustom = false; view.wLadCell = null; render(); var eb = document.getElementById('wedit'); if (eb && !view.wOpen) eb.scrollIntoView({ block: 'nearest' }); return; }
    if (v === 'clockpicknoop') { return; }
    if (v === 'clockpick') {
      var pi = +btn.getAttribute('data-i');
      view.wClkPick = view.wClkPick === pi ? null : pi;
      var prow = ((wedges().clock && wedges().clock.rows) || [])[pi];
      view.wClkCustom = !!(prow && WEDGES.CLOCK_POS.indexOf(prow.label) < 0);
      render(); return;
    }
    if (v === 'clockpickclose' || v === 'clockpickdone') {
      if (v === 'clockpickdone') {
        var inp = document.getElementById('wclkcustom');
        if (inp && view.wClkCustom && view.wClkPick != null) {
          w = WEDGES.ensureClock(w, clockClubCodes());
          var labDone = inp.value.trim().slice(0, 20);
          if (labDone) { w.clock.rows[view.wClkPick].label = labDone; saveWedges(w); }
        }
      }
      view.wClkPick = null; view.wClkCustom = false; render(); return;
    }
    if (v === 'clockcustom') { view.wClkCustom = true; render(); var ci = document.getElementById('wclkcustom'); if (ci) ci.focus(); return; }
    if (v === 'clockset') {
      var iSet = view.wClkPick; if (iSet == null) return;
      w = WEDGES.ensureClock(w, clockClubCodes());
      w.clock.rows[iSet].label = btn.getAttribute('data-k');
      saveWedges(w); view.wClkCustom = false; view.wClkPick = null; render(); return;
    }
    if (v === 'clockaddrow') {
      w = WEDGES.ensureClock(w, clockClubCodes());
      var used = w.clock.rows.map(function (x) { return x.label; });
      var nxt = WEDGES.CLOCK_POS.filter(function (x) { return used.indexOf(x) < 0; })[0] || 'Custom';
      w.clock.rows.push({ label: nxt, yd: {} }); saveWedges(w);
      view.wClkPick = w.clock.rows.length - 1; view.wClkCustom = WEDGES.CLOCK_POS.indexOf(nxt) < 0; render(); return;
    }
    if (v === 'clockdelrow') {
      var di = +btn.getAttribute('data-i');
      w = WEDGES.ensureClock(w, clockClubCodes());
      if (w.clock.rows.length < 2) { toast('Keep at least one swing'); return; }
      if (!confirm('Remove ' + w.clock.rows[di].label + ' from the matrix?')) return;
      w.clock.rows.splice(di, 1); saveWedges(w); view.wClkPick = null; toast('Swing removed'); render(); return;
    }
    if (v === 'clockaddclub') {
      var box = document.getElementById('wclkaddc'), name = box && box.value.trim();
      if (!name) { toast('Type a club name'); if (box) box.focus(); return; }
      w = WEDGES.ensureClock(w, clockClubCodes());
      if (w.clock.clubs.some(function (c) { return c.toLowerCase() === name.toLowerCase(); })) { toast('Already in the matrix'); return; }
      if (w.clock.clubs.length >= 10) { toast('That’s as many clubs as the matrix holds'); return; }
      w.clock.clubs.push(name.slice(0, 14)); saveWedges(w); render(); return;
    }
    if (v === 'clockdelclub') {
      var ci2 = +btn.getAttribute('data-i');
      w = WEDGES.ensureClock(w, clockClubCodes());
      if (w.clock.clubs.length < 2) { toast('Keep at least one wedge'); return; }
      var gone = w.clock.clubs[ci2];
      if (!confirm('Remove ' + WEDGES.clubLabel(gone) + ' from the matrix?')) return;
      w.clock.clubs.splice(ci2, 1);
      w.clock.rows.forEach(function (row) { if (row.yd) delete row.yd[gone]; });
      saveWedges(w); toast(WEDGES.clubLabel(gone) + ' removed'); render(); return;
    }
    if (v === 'ladpicknoop') { return; }
    if (v === 'ladpick') {
      var li = +btn.getAttribute('data-i'), lc = btn.getAttribute('data-c');
      view.wLadCell = (view.wLadCell && view.wLadCell.i === li && view.wLadCell.c === lc) ? null : { i: li, c: lc };
      render(); return;
    }
    if (v === 'ladpickclose' || v === 'ladpickdone') { view.wLadCell = null; render(); return; }
    if (v === 'ladset') {
      if (!view.wLadCell) return;
      w = WEDGES.ensureLadder(w, clockClubCodes());
      var rs = w.ladder.rows[view.wLadCell.i]; if (!rs) return;
      rs.cells = rs.cells || {};
      var cell = rs.cells[view.wLadCell.c] || {}, f = btn.getAttribute('data-f'), k = btn.getAttribute('data-k');
      if (cell[f] === k) delete cell[f]; else cell[f] = k;
      if (Object.keys(cell).length) rs.cells[view.wLadCell.c] = cell; else delete rs.cells[view.wLadCell.c];
      saveWedges(w); render(); return;
    }
    if (v === 'ladaddclub') {
      var lbox = document.getElementById('wladaddc'), lname = lbox && lbox.value.trim();
      if (!lname) { toast('Type a club name'); if (lbox) lbox.focus(); return; }
      w = WEDGES.ensureLadder(w, clockClubCodes());
      if (w.ladder.clubs.some(function (c) { return c.toLowerCase() === lname.toLowerCase(); })) { toast('Already in the matrix'); return; }
      if (w.ladder.clubs.length >= 10) { toast('That’s as many clubs as the matrix holds'); return; }
      w.ladder.clubs.push(lname.slice(0, 14)); saveWedges(w); render(); return;
    }
    if (v === 'laddelclub') {
      var lci = +btn.getAttribute('data-i');
      w = WEDGES.ensureLadder(w, clockClubCodes());
      if (w.ladder.clubs.length < 2) { toast('Keep at least one wedge'); return; }
      var lgone = w.ladder.clubs[lci];
      if (!confirm('Remove ' + WEDGES.clubLabel(lgone) + ' from the matrix?')) return;
      w.ladder.clubs.splice(lci, 1);
      w.ladder.rows.forEach(function (row) { if (row.cells) delete row.cells[lgone]; });
      saveWedges(w); view.wLadCell = null; toast(WEDGES.clubLabel(lgone) + ' removed'); render(); return;
    }
    if (v === 'flight') { view.wFlight = btn.getAttribute('data-k') === 'low' ? 'low' : 'high'; view.wOpen = null; view.wFull = null; view.wOther = null; render(); return; }
    if (v === 'toggle') { var opening = view.wOpen !== y; view.wOpen = opening ? y : null; view.wFull = opening && !WEDGES.summary(r) ? y : null; view.wOther = null; render(); var row = document.querySelector('.wrow[data-y="' + y + '"]'); if (view.wOpen && row && row.scrollIntoView) row.scrollIntoView({ block: 'nearest' }); return; }
    if (v === 'other') { view.wOther = y; render(); var i = document.querySelector('[data-wn="club"]'); if (i) i.focus(); return; }
    if (v === 'set') { var f = btn.getAttribute('data-f'), k = btn.getAttribute('data-k'); if (r[f] === k) delete r[f]; else r[f] = k; if (f === 'club') view.wOther = null; R[y] = r; saveWedges(w); render(); return; }
    if (v === 'clear') { if (!confirm('Clear the setup for ' + y + ' yards?')) return; delete R[y]; saveWedges(w); view.wOther = null; toast(y + ' yards cleared'); render(); return; }
  }
  document.addEventListener('input', function (ev) {
    var t = ev.target;
    if (t && t.id === 'wclkcustom' && view.wClkPick != null) {
      var wc = WEDGES.ensureClock(wedges(), clockClubCodes()), lab = t.value.trim().slice(0, 20);
      if (lab) { wc.clock.rows[view.wClkPick].label = lab; saveWedges(wc); }
      return;
    }
    if (t && t.getAttribute && t.getAttribute('data-wl') === 'yd' && view.wLadCell) {
      t.value = t.value.replace(/[^0-9]/g, '').slice(0, 3);
      var lw = WEDGES.ensureLadder(wedges(), clockClubCodes()), lr = lw.ladder.rows[view.wLadCell.i];
      if (!lr) return;
      lr.cells = lr.cells || {};
      var lcell = lr.cells[view.wLadCell.c] || {};
      if (t.value === '') delete lcell.y; else lcell.y = +t.value;
      if (Object.keys(lcell).length) lr.cells[view.wLadCell.c] = lcell; else delete lr.cells[view.wLadCell.c];
      saveWedges(lw);
      return;
    }
    if (t && t.getAttribute && t.getAttribute('data-wc') === 'yd') {
      var wi = +t.getAttribute('data-i'), cc = t.getAttribute('data-c');
      t.value = t.value.replace(/[^0-9]/g, '').slice(0, 3);
      var ww = WEDGES.ensureClock(wedges(), clockClubCodes());
      if (!ww.clock.rows[wi]) return;
      ww.clock.rows[wi].yd = ww.clock.rows[wi].yd || {};
      if (t.value === '') delete ww.clock.rows[wi].yd[cc]; else ww.clock.rows[wi].yd[cc] = +t.value;
      saveWedges(ww);
      return;
    }
    var f = t && t.getAttribute && t.getAttribute('data-wn'); if (!f) return;
    var y = +t.getAttribute('data-y'), w = wedges(), R = WEDGES.rowsOf(w, 'high'), r = R[y] || {};
    if (t.value.trim()) r[f] = t.value; else delete r[f]; R[y] = r; saveWedges(w);
    var s = document.querySelector('[data-wsum="' + y + '"]'), sum = WEDGES.summary(r); if (s) { s.textContent = (view.wEdit ? sum : WEDGES.summary(r, true) || sum) || 'Not set'; s.classList.toggle('none', !sum); }
    var c = document.querySelector('.wrow[data-y="' + y + '"] [data-v="clear"]'); if (c) c.disabled = !sum;
  });
  function bagAddHTML(A) {
    var h = '';
    if (A.step === 'make') {
      h += '<h2 class="bagh">Choose a brand</h2><div class="bagchips" id="bagmakes">' + BAG.makers().map(function (m) { return '<button class="frostchip" data-act="bagact" data-v="make" data-m="' + esc(m) + '">' + esc(m) + '</button>'; }).join('') +
        '<button class="frostchip bother" data-act="bagact" data-v="makeother">Other brand</button></div>';
      if (A.otherMake) h += '<div class="bagtype"><input type="text" id="bagmake" maxlength="40" placeholder="Brand" value="' + esc(A.makeTxt || '') + '"><button class="frostbtn" data-act="bagact" data-v="makego">Next ›</button></div>';
      return h;
    }
    if (A.step === 'model') {
      var cats = BAG.catsFor(A.make);
      h += '<h2 class="bagh">' + esc(A.make) + '</h2>';
      cats.forEach(function (k) { h += '<h3 class="bagcat">' + BAG.CAT_NAME[k] + '</h3><div class="bagchips">' + BAG.models(A.make, k).map(function (m) {
        return '<button class="frostchip" data-act="bagact" data-v="model" data-cat="' + k + '" data-m="' + esc(m) + '">' + esc(m) + '</button>'; }).join('') + '</div>'; });
      h += '<h3 class="bagcat">' + (cats.length ? 'Model not listed?' : 'Model') + '</h3><div class="bagtype"><input type="text" id="bagmodel" maxlength="40" placeholder="Model name (optional)" value="' + esc(A.modelTxt || '') + '"></div>' +
        '<p class="bchint">Then pick the kind of club:</p><div class="bagchips" id="bagothercats">' + BAG.CATS.map(function (c) { return '<button class="frostchip" data-act="bagact" data-v="modelother" data-cat="' + c[0] + '">' + c[1] + '</button>'; }).join('') + '</div>';
      return h;
    }
    // step 'clubs'
    var slots = BAG.SLOTS[A.cat] || [], nSel = Object.keys(A.sel).filter(function (k) { return A.sel[k]; }).length + (String(A.cname || '').trim() ? 1 : 0);
    h += '<h2 class="bagh">' + esc([A.make, A.model].filter(Boolean).join(' ')) + '</h2><p class="bchint">' + BAG.CAT_NAME[A.cat] + ' – ' + (A.cat === 'd' ? 'pick the loft' : A.cat === 'pt' ? 'add your putter' : 'tap each club you carry') + '. Lofts are typical and can be changed later.</p>';
    if (A.cat === 'd') h += '<div class="bagchips" id="bagslots">' + BAG.DRIVER_LOFTS.map(function (l) { return '<button class="frostchip' + (A.loft === l ? ' sel' : '') + '" data-act="bagact" data-v="loft" data-l="' + l + '">' + l + '°</button>'; }).join('') + '</div>';
    else if (A.cat !== 'pt') {
      h += '<div class="bagchips bagslots" id="bagslots">' + slots.map(function (s) { return '<button class="frostchip' + (A.sel[s[0]] ? ' sel' : '') + '" data-act="bagact" data-v="slot" data-c="' + esc(s[0]) + '" aria-pressed="' + !!A.sel[s[0]] + '"><b>' + esc(s[0]) + '</b><small>' + s[2] + '°</small></button>'; }).join('') + '</div>';
      if (A.cat === 'ir') h += '<div class="bagchips"><button class="frostchip bquick" data-act="bagact" data-v="irons" data-from="4">4i – PW</button><button class="frostchip bquick" data-act="bagact" data-v="irons" data-from="5">5i – PW</button><button class="frostchip bquick" data-act="bagact" data-v="irons" data-from="6">6i – PW</button></div>';
    }
    if (A.cat !== 'd' && A.cat !== 'pt') h += '<h3 class="bagcat">Something else?</h3><div class="bagtype two"><input type="text" id="bagcname" maxlength="14" placeholder="Club name (e.g. 2i)" value="' + esc(A.cname || '') + '"><input type="text" inputmode="decimal" id="bagcloft" maxlength="4" placeholder="Loft °" value="' + esc(A.cloft || '') + '"></div>';
    h += '<button class="big frostmain" data-act="bagact" data-v="addgo" id="bagaddgo"' + (nSel || A.cat === 'd' || A.cat === 'pt' ? '' : ' disabled') + '>' + (A.cat === 'd' ? 'Add driver' : A.cat === 'pt' ? 'Add putter' : 'Add ' + nSel + ' club' + (nSel === 1 ? '' : 's')) + '</button>';
    return h;
  }
  function bagRefresh() { // sliders: update the numbers in place (no re-render, so the drag isn't interrupted)
    var b = bag(), same = BAG.sameCond(b), el;
    if ((el = document.getElementById('bagelevv'))) el.textContent = fmtFt(b.cond.elev);
    if ((el = document.getElementById('bagtempv'))) el.textContent = Math.round(b.cond.temp) + '°F';
    if ((el = document.getElementById('baglist'))) el.classList.toggle('same', same);
    if ((el = document.getElementById('bagadjh'))) el.textContent = same ? '' : adjHead(b);
    if ((el = document.getElementById('bagreset'))) el.disabled = same;
    if ((el = document.getElementById('bagcondsum'))) el.textContent = condSum(b);
    b.clubs.forEach(function (c) { var s = document.querySelector('.badj[data-adj="' + c.id + '"]'); if (s) s.innerHTML = adjHTML(c, b); });
  }
  function bagAct(v, btn) {
    var b = bag(), A = view.bagAdd, id = btn.getAttribute('data-id'), c = id && b.clubs.filter(function (x) { return x.id === id; })[0];
    var focus = function (i) { var e = document.getElementById(i); if (e) e.focus(); };
    switch (v) {
      case 'add': view.bagAdd = { step: 'make', sel: {} }; view.bagEdit = null; break;
      case 'addback': if (!A) break; if (A.step === 'clubs') A.step = 'model'; else if (A.step === 'model') A.step = 'make'; else view.bagAdd = null; break;
      case 'make': A.make = btn.getAttribute('data-m'); A.otherMake = false; A.step = 'model'; A.modelTxt = ''; break;
      case 'makeother': A.otherMake = true; render(); focus('bagmake'); return;
      case 'makego': A.make = String(A.makeTxt || '').trim() || 'Other'; A.step = 'model'; A.modelTxt = ''; break;
      case 'model': case 'modelother':
        A.model = v === 'model' ? btn.getAttribute('data-m') : String(A.modelTxt || '').trim(); A.cat = btn.getAttribute('data-cat'); A.sel = {}; A.cname = ''; A.cloft = ''; A.step = 'clubs';
        if (A.cat === 'd') A.loft = 10.5; break;
      case 'slot': { var k = btn.getAttribute('data-c'); A.sel[k] = !A.sel[k]; break; }
      case 'irons': { var from = +btn.getAttribute('data-from'); A.sel = {}; BAG.SLOTS.ir.forEach(function (s) { var m = /^(\d)i$/.exec(s[0]); if ((m && +m[1] >= from) || s[0] === 'PW') A.sel[s[0]] = true; }); break; }
      case 'loft': A.loft = +btn.getAttribute('data-l'); break;
      case 'addgo': {
        var make = A.make === 'Other' ? '' : A.make, add = [];
        if (A.cat === 'd') add.push({ cat: 'd', code: 'Driver', make: make, model: A.model, loft: A.loft || 10.5 });
        else if (A.cat === 'pt') add.push({ cat: 'pt', code: 'Putter', make: make, model: A.model });
        else BAG.SLOTS[A.cat].forEach(function (s) { if (A.sel[s[0]]) add.push({ cat: A.cat, code: s[0], make: make, model: A.model, loft: s[2] }); });
        var cn = String(A.cname || '').trim(); if (cn && A.cat !== 'd' && A.cat !== 'pt') add.push({ cat: A.cat, code: cn, make: make, model: A.model, loft: A.cloft === '' || A.cloft == null || isNaN(+A.cloft) ? undefined : +A.cloft });
        if (!add.length) { toast('Pick at least one club'); return; }
        add.forEach(function (x) { x.id = BAG.newId(); var old = b.clubs[BAG.indexOfCode(b, x.code)]; if (old && old.carry) x.carry = old.carry; }); // re-adding a 7i keeps its carry
        var R = BAG.addClubs(b, add); saveBag(R.bag); view.bagAdd = null;
        toast((R.added ? 'Added ' + R.added : '') + (R.added && R.replaced ? ', ' : '') + (R.replaced ? 'replaced ' + R.replaced : '') + ' – now type each carry');
        render(); window.scrollTo(0, 0);
        var first = [].slice.call(document.querySelectorAll('[data-bc="carry"]')).filter(function (e) { return !e.value; })[0]; if (first) first.focus();
        return;
      }
      case 'sortclub': case 'sortcarry': b.sort = v === 'sortcarry' ? 'carry' : 'club'; saveBag(b, true); break;
      case 'edit': view.bagEdit = view.bagEdit === id ? null : id; break;
      case 'remove': if (!c || !confirm('Remove ' + c.code + (BAG.title(c) ? ' (' + BAG.title(c) + ')' : '') + ' from your bag?')) return;
        b.clubs = b.clubs.filter(function (x) { return x.id !== id; }); saveBag(b); view.bagEdit = null; toast(c.code + ' removed'); break;
      case 'condfold': view.bagCondOpen = !view.bagCondOpen; if (!view.bagCondOpen) { view.bagBaseEdit = false; view.bagDaHelp = false; } render(); return;
      case 'dahelp': view.bagDaHelp = !view.bagDaHelp; render(); if (view.bagDaHelp) focus('dahclose'); else focus('dahbtn'); return;
      case 'dasign': b.da = Math.max(BAG.DA_MIN, Math.min(BAG.DA_MAX, -Math.round(b.da))); saveBag(b, true); render(); focus('bagdatxt'); return;
      case 'baseedit': view.bagBaseEdit = !view.bagBaseEdit; render(); if (view.bagBaseEdit) focus('bagbelev'); return;
      case 'basesave': {
        var e = +(document.getElementById('bagbelev') || {}).value, t = +(document.getElementById('bagbtemp') || {}).value;
        if (!isFinite(e) || e < -1000 || e > 12000 || String((document.getElementById('bagbelev') || {}).value).trim() === '') { toast('Elevation: 0 to 12,000 ft'); focus('bagbelev'); return; }
        if (!isFinite(t) || t < 20 || t > 120 || String((document.getElementById('bagbtemp') || {}).value).trim() === '') { toast('Temperature: 20 to 120 °F'); focus('bagbtemp'); return; }
        var wasSame = BAG.sameCond(b); if (b.useDA && wasSame) { var nb = { base: { elev: Math.round(e), temp: Math.round(t) } }; b.da = BAG.baseDA(nb); } b.base = { elev: Math.round(e), temp: Math.round(t) }; if (wasSame) b.cond = { elev: Math.max(0, Math.min(9000, Math.round(e / 100) * 100)), temp: Math.max(30, Math.min(110, Math.round(t))) };
        saveBag(b); view.bagBaseEdit = false; toast('Baseline: ' + condText(b.base)); break;
      }
      case 'reset': if (b.useDA) b.da = BAG.baseDA(b); else b.cond = { elev: b.base.elev, temp: b.base.temp }; saveBag(b, true); break; // v108: resets whichever mode is on
    }
    render();
  }
  document.addEventListener('input', function (ev) {
    var t = ev.target; if (!t || !t.getAttribute) return;
    if (t.id === 'bagelev' || t.id === 'bagtemp') { var b = bag(); b.cond[t.id === 'bagelev' ? 'elev' : 'temp'] = +t.value; saveBag(b, true); bagRefresh(); return; }
    if (t.id === 'bagda') { var bd = bag(); bd.da = +t.value; saveBag(bd, true); var tx = document.getElementById('bagdatxt'); if (tx) tx.value = Math.round(bd.da); bagRefresh(); return; }
    if (t.id === 'bagdatxt') { // v108: typed density altitude – digits and one leading minus; live while typing when it's in range
      var cl = String(t.value).replace(/[−–—]/g, '-').replace(/[^0-9-]/g, ''); cl = (cl.charAt(0) === '-' ? '-' : '') + cl.replace(/-/g, '').slice(0, 5); if (cl !== t.value) t.value = cl;
      var dv = +cl; if (cl === '' || cl === '-' || !isFinite(dv) || dv < BAG.DA_MIN || dv > BAG.DA_MAX) return;
      var bt = bag(); bt.da = Math.round(dv); saveBag(bt, true); var sl = document.getElementById('bagda'); if (sl) sl.value = bt.da; bagRefresh(); return; }
    if (view.bagAdd) { if (t.id === 'bagmake') view.bagAdd.makeTxt = t.value; else if (t.id === 'bagmodel') view.bagAdd.modelTxt = t.value; else if (t.id === 'bagcloft') view.bagAdd.cloft = t.value.replace(/[^0-9.]/g, '');
      else if (t.id === 'bagcname') { view.bagAdd.cname = t.value; var n = Object.keys(view.bagAdd.sel).filter(function (k) { return view.bagAdd.sel[k]; }).length + (t.value.trim() ? 1 : 0), g = document.getElementById('bagaddgo'); if (g && view.bagAdd.cat !== 'd' && view.bagAdd.cat !== 'pt') { g.disabled = !n; g.textContent = 'Add ' + n + ' club' + (n === 1 ? '' : 's'); } } return; }
    if (t.getAttribute('data-bc') === 'carry') {
      t.value = t.value.replace(/[^0-9]/g, '').slice(0, 3);
      var b2 = bag(), c = b2.clubs.filter(function (x) { return x.id === t.getAttribute('data-id'); })[0]; if (!c) return;
      if (+t.value > 0) c.carry = +t.value; else delete c.carry; saveBag(b2, true);
      var s = document.querySelector('.badj[data-adj="' + c.id + '"]'); if (s) s.innerHTML = adjHTML(BAG.norm(b2).clubs.filter(function (x) { return x.id === c.id; })[0] || c, BAG.norm(b2));
    }
  });
  document.addEventListener('change', function (ev) {
    var t = ev.target; if (!t || !t.getAttribute) return;
    if (t.id === 'baguse') { var b = bag(); b.useCond = t.checked; saveBag(b, true); toast(t.checked ? 'Club picker shows carries for ' + condNow(b) : 'Club picker shows club names only'); return; }
    if (t.id === 'bagusda') { var bu = bag(); bu.useDA = t.checked; saveBag(bu, true); render(); return; } // v108: swap the two sliders for one density altitude slider
    if (t.id === 'bagdatxt') { // v108: on Done / leaving the box – clamp to −3,000 … 12,000 ft (blank or "-" goes back to the saved value)
      var bx = bag(), raw = String(t.value).replace(/[−–—]/g, '-').trim(), n = +raw;
      if (raw !== '' && raw !== '-' && isFinite(n)) { bx.da = Math.round(Math.max(BAG.DA_MIN, Math.min(BAG.DA_MAX, n))); if (bx.da !== n) toast('Density altitude: −3,000 to 12,000 ft'); saveBag(bx, true); }
      t.value = Math.round(bx.da); var s2 = document.getElementById('bagda'); if (s2) s2.value = bx.da; bagRefresh(); return; }
    var f = t.getAttribute('data-bc'); if (!f || f === 'carry') { if (f === 'carry') backupDirty(3000); return; }
    var b2 = bag(), c = b2.clubs.filter(function (x) { return x.id === t.getAttribute('data-id'); })[0]; if (!c) return;
    if (f === 'code') { var v = t.value.trim(), i = BAG.indexOfCode(b2, v); if (!v || (i >= 0 && b2.clubs[i] !== c)) { toast(v ? v + ' is already in your bag' : 'The club needs a name'); t.value = c.code; return; } c.code = v; }
    else if (f === 'loft') { var l = t.value.trim(); if (l === '') delete c.loft; else if (isFinite(+l) && +l >= 0 && +l <= 80) c.loft = +l; else { toast('Loft: a number like 33'); t.value = c.loft == null ? '' : c.loft; return; } }
    else if (f === 'model') { var mk = t.value.trim(), known = BAG.makers().filter(function (m) { return mk.toLowerCase().indexOf(m.toLowerCase() + ' ') === 0 || mk.toLowerCase() === m.toLowerCase(); }).sort(function (a, z) { return z.length - a.length; })[0];
      if (known) { c.make = known; c.model = mk.slice(known.length).trim(); } else { c.make = ''; c.model = mk; } }
    saveBag(b2); var keep = view.bagEdit; render(); view.bagEdit = keep;
  });
  // v242 (Scott): a score-only hole – − score +, putts (optional), on to the next hole; the card fills in underneath
  function scoreHoleHTML(r) {
    var h = r.holes[view.hole], S = SG.summarize(r, blOf(r)), par = Number(h.par) || 4, sc = h.score > 0 ? h.score : par, last = view.hole >= r.holes.length - 1;
    var yd = SG.holeYards ? SG.holeYards(h) : 0, reviewing = !!view.holeFrom || (r.id !== localStorage.getItem(CUR) && !view.preview);
    var ttl = '<div class="title"><b>' + (r.course ? esc(r.course) : 'Round') + '</b><span>' + (S.holesDone ? toPar(S.toPar) + ' thru ' + S.holesDone + ' · ' + S.strokes : 'Score only') + '</span></div>';
    var o = reviewing ? '<div class="topbar frost rvtop"><button class="txt frostbtn holeback" data-act="holeback" id="holeback">‹ Round stats</button>' + ttl + '</div>' // v284: same as a shot-by-shot review
      : '<div class="topbar frost"><button class="frostbtn" data-act="prev" aria-label="Previous hole"' + (view.hole === 0 ? ' disabled' : '') + '>‹</button>' + ttl +
      '<button class="frostbtn" data-act="next" aria-label="Next hole"' + (last ? ' disabled' : '') + '>›</button></div>';
    o += reviewing ? (r.id === localStorage.getItem(CUR) ? liveBarHTML(r) : '') : liveBarHTML(r);
    o += '<div class="holecard frostcard soho" id="sohole"><div class="sohead"><b>Hole ' + (view.hole + 1) + '</b><span class="sopar"><button class="sopb" data-act="sopar" data-v="-1" aria-label="Par down">−</button>Par ' + par + '<button class="sopb" data-act="sopar" data-v="1" aria-label="Par up">+</button>' + (yd ? ' · ' + yd + ' yd' : '') + '</span></div>' +
      '<div class="sostep"><button class="sobtn" data-act="soscore" data-v="-1" aria-label="One less"' + (sc <= 1 ? ' disabled' : '') + '>−</button><b id="soscore" class="' + (h.score > 0 ? '' : 'pre') + '" aria-live="polite">' + sc + '</b><button class="sobtn" data-act="soscore" data-v="1" aria-label="One more">+</button></div>' +
      '<p class="soname">' + esc(h.score > 0 ? scoreName(sc - par) : 'Tap − or + if it wasn\'t par') + '</p>' +
      '<div class="solbl">PUTTS <span>(optional)</span></div><div class="soputts" role="radiogroup" aria-label="Putts">' + [0, 1, 2, 3, 4].map(function (n) { var on = h.putts === n; return '<button class="soput' + (on ? ' on' : '') + '" data-act="soputts" data-v="' + n + '" role="radio" aria-checked="' + on + '"' + (n > sc ? ' disabled' : '') + '>' + (n === 4 ? '4+' : n) + '</button>'; }).join('') + '</div>' +
      '<button class="primary big sonext" data-act="sonext" id="sonext">' + (last ? 'Finish round – see your card' : (h.finished ? 'Hole ' + (view.hole + 2) + ' ›' : 'Save · Hole ' + (view.hole + 2) + ' ›')) + '</button>' +
      (view.hole === 8 && r.holes.length === 18 && !r.holes.slice(9).some(function (x) { return x.finished || x.score > 0; }) ? '<button class="big frostbtn end9" data-act="sonine" id="sonine">⛳ End round after 9</button>' : '') +
      soCardHTML(r, view.hole) + '</div>';
    return o;
  }
  function scoreName(d) { return d <= -3 ? 'Albatross' : d === -2 ? 'Eagle' : d === -1 ? 'Birdie' : d === 0 ? 'Par' : d === 1 ? 'Bogey' : d === 2 ? 'Double bogey' : d === 3 ? 'Triple bogey' : '+' + d; }
  // the mini card: tap a hole to go to it
  function soCardHTML(r, cur) {
    var row = function (a, b) { var o = '<div class="socard">'; for (var i = a; i < b && i < r.holes.length; i++) { var h = r.holes[i], d = h.finished && h.score > 0 ? h.score - (Number(h.par) || 4) : null;
      o += '<button class="socell' + (i === cur ? ' cur' : '') + (d == null ? '' : d < 0 ? ' under' : d > 0 ? ' over' : ' par') + '" data-act="goHole" data-i="' + i + '" aria-label="Hole ' + (i + 1) + (d == null ? '' : ': ' + h.score) + '"><small>' + (i + 1) + '</small><b>' + (d == null ? '·' : h.score) + '</b></button>'; } return o + '</div>'; };
    return row(0, 9) + (r.holes.length > 9 ? row(9, 18) : '');
  }
  function holeHTML() {
    if (round() && round().scoreOnly) return scoreHoleHTML(round()); // v242
    var r = round(), h = r.holes[view.hole], a = AH(h), S = SG.summarize(r, blOf(r)), fin = !!h.finished && a.complete;
    // v154: reviewing a hole (opened from Round stats, or a round that is not the one in progress) → an obvious way back
    var reviewing = !!view.holeFrom || (r.id !== localStorage.getItem(CUR) && !view.preview);
    var lv = liveOn(), rv = reviewing && !lv; // v284 (Scott): reviewing = ‹ Round stats at the top, ‹ Hole n › at the bottom
    var ttl = '<div class="title"><b>' + (r.course ? esc(r.course) : 'Round') + '</b><span>' +
      (S.holesDone ? 'Total ' + S.strokes + ' (' + toPar(S.toPar) + ') thru ' + S.holesDone : 'No holes finished yet') + '<br>SG vs ' + esc(blName(blOf(r))) + '</span></div>';
    var stRev = r.id !== localStorage.getItem(CUR) && !view.preview; // v295: steps only care whether this is the round being played (a stale holeFrom from reviewing an old round mustn't switch them off)
    var stOn = stepOn(h, fin, stRev), pin = SG.normPin(h.pin);
    // v299 (Scott): entering shots step by step – one big sticky header (‹ Hole 7 ›, Par 4 · 404 yd · SI 5) that never scrolls away, with the course/total, Share live, pin and ☰ on one small line
    if (stOn) return stHoleHTML(r, h, a, S, fin, lv, pin);
    var out = rv ? '<div class="topbar frost rvtop"><button class="txt frostbtn holeback" data-act="holeback" id="holeback">‹ Round stats</button>' + ttl + '</div>'
      : '<div class="topbar frost"><button class="frostbtn" data-act="prev" aria-label="Previous hole"' + (view.hole === 0 ? ' disabled' : '') + '>‹</button>' + ttl +
      '<button class="frostbtn" data-act="next" aria-label="Next hole"' + (view.hole >= r.holes.length - 1 ? ' disabled' : '') + '>›</button></div>';
    if (lv) out += '<div class="holetop holetop2">' + liveBarHTML(r) + '<button class="frostbtn holemore" data-act="holemenu" id="holemore" aria-label="Menu: Home, discard round" aria-expanded="' + !!view.holeMenu + '">' + ICON_MENU + '</button></div>' +
      (view.holeMenu ? '<div class="sheet-back hmback" data-act="holemenu"></div><div class="hsheet glass holemenu" id="holemenu" role="menu"><button class="sheet-item" role="menuitem" data-act="home">Home</button>' +
        '<button class="sheet-item" role="menuitem" data-act="stmode" id="stmode">' + (localStorage.getItem('golfsg.steps.v1') === 'off' ? 'Enter shots step by step' : 'Use the full card for every shot') + '</button>' + // v293
        '<button class="sheet-item danger" role="menuitem" data-act="discard" data-id="' + esc(r.id) + '">Discard round</button></div>' : '') + // v188: Home + Discard live in ⋯
      ''; // v189
    else if (!rv) out += liveBarHTML(r);
    else if (r.id === localStorage.getItem(CUR)) out += liveBarHTML(r); // v284: Share live only for the round in progress – not on a finished round's review
    out += '<div class="holecard frostcard' + (fin ? ' fin' : '') + '">' + holeHeadHTML(r, h, fin);
    out += '<button class="pinbtn frostbtn' + (pin ? ' set' : '') + '" id="pinbtn" data-act="pinopen">⛳ ' + (pin ? 'Pin: ' + SG.PIN_NAME[pin].toLowerCase() + ' <small>change</small>' : 'Set pin location') + '</button>';
    // v115: finished shots are one tight line (# · Hit · Club · Loc · SG); only the shot being entered has the entry cells + its header
    var act = fin ? -1 : activeRow(h), thead = false; if (stOn) act = stRow(h); // v293: step-by-step entry
    view.stCan = !stOn && !fin && !stRev && !view.preview && !CO.view; view.stPrefOff = localStorage.getItem('golfsg.steps.v1') === 'off'; // v295: always a way back
    view.stLive = stOn;
    h.rows.forEach(function (row, k) {
      if (k === act) { if (stOn && a.complete && !stStep(h, k) && !view.stUndo) { if (!thead) { thead = true; out += '<div class="thead" id="thead" aria-hidden="true"><span>#</span><span>Hit</span><span>Club</span><span>Loc</span><span>SG</span></div>'; } out += tightHTML(h, a, k, false); } // v298: the shot that went in is listed too
        out += stOn ? stepCardHTML(h, a, k) : shotCardHTML(h, a, row, k); return; }
      if (stOn && k > act && view.stEdit !== act) return; // v293: the shots after the one being entered come with its finish (v296: shown while editing an earlier one)
      if (k === act + 1 && k === h.rows.length - 1 && blank0(row.dist) && row.loc !== 'ob' && !SG.isRetee(row) && !SG.isHoled(row, k)) return; // v157: the next shot is waiting – its card comes with Next shot // v157: one card per shot – From · Club · Finished
      if (!thead) { thead = true; out += '<div class="thead" id="thead" aria-hidden="true"><span>#</span><span>Hit</span><span>Club</span><span>Loc</span><span>SG</span></div>'; }
      out += tightHTML(h, a, k, fin);
    });
    var pens = h.rows.reduce(function (n, rw, k) { return n + (SG.isPenalty(rw, k) ? 1 : 0); }, 0);
    out += '<div class="countrow"><div class="count" id="count">' + countText(h, pens) + '</div></div>';
    if (fin) {
      out += '<div class="hole-done">Score <b>' + a.strokes + '</b> (' + toPar(a.strokes - h.par) + ') · SG <span class="' + sgCls(a.sg) + '">' + fmtSG(a.sg) + '</span></div>';
      out += '<button class="big frostbtn" data-act="reopen">✎ Edit this hole</button>';
      if (lv) out += '<button class="big rpbtn frostbtn rpcard" data-act="replay" data-v="' + view.hole + '" id="rpcard">▶ Hole replay</button>'; // v188: no shot card on a finished hole
    } else {
      var last = h.rows[h.rows.length - 1];
      out += '<button class="finish big" data-act="finish"' + (a.complete && h.par ? '' : ' disabled') + '>✓ Finish hole</button>';
      out += '<div id="hint" class="hint">' + hintText(h, a) + '</div>';
    }
    // v219 (Scott): end the round after 9 – on hole 9, while holes 10–18 are untouched
    // v220: a course fills in every tee yardage, so 'untouched' means no shots entered and not finished
    var can9 = view.hole === 8 && r.holes.length === 18 && !r.holes.slice(9).some(played9);
    if (can9) out += '<button class="big frostbtn end9" data-act="finish9" id="finish9"' + (fin || (a.complete && h.par) ? '' : ' disabled') + '>⛳ End round after 9 – see stats</button>';
    out += '</div>';
    var nxt = view.hole < r.holes.length - 1
      ? '<button class="' + (fin ? 'primary ' : 'frostbtn ') + 'big" data-act="next">' + (started(r.holes[view.hole + 1]) ? 'Hole ' + (view.hole + 2) + ' ›' : 'Add Hole ' + (view.hole + 2) + ' ⊕') + '</button>'
      : '<button class="primary big" data-act="summary" data-end="1">Finish round – see stats</button>' + (r.holes.length === 9 && r.nine ? '<button class="big frostbtn" data-act="addback9" id="addback9">Add the back 9 ⊕</button>' : '');
    if (lv) out += '<div class="nextrow" id="nextrow">' + (view.hole > 0 ? '<button class="frostbtn big" data-act="prev" id="prevhole">‹ Hole ' + view.hole + '</button>' : '') + nxt + '</div>'; // v188: previous + next hole at the bottom; Home / Scorecard & stats are in the bar and ⋯
    else {
      var N = r.holes.length; // v284 (Scott): reviewing – one small pill, ‹ Hole n ›, instead of the big Hole n+1 button
      if (rv) nxt = '<div class="holenav" id="holenav"><button class="frostbtn hnarrow" data-act="prev" id="hnprev" aria-label="Previous hole"' + (view.hole === 0 ? ' disabled' : '') + '>‹</button>' +
        '<span class="hncur" id="hncur">Hole ' + (view.hole + 1) + '<small> of ' + N + '</small></span>' +
        '<button class="frostbtn hnarrow" data-act="next" id="hnnext" aria-label="Next hole"' + (view.hole >= N - 1 ? ' disabled' : '') + '>›</button></div>' +
        (view.hole >= N - 1 && N === 9 && r.nine ? '<button class="big frostbtn" data-act="addback9" id="addback9">Add the back 9 ⊕</button>' : '');
      out += nxt + '<button class="big rpbtn frostbtn" data-act="replay" data-v="' + view.hole + '">▶ Hole replay</button>';
      out += '<div class="row sub"><button class="txt frostbtn" data-act="home">Home</button><button class="txt frostbtn" data-act="summary">Scorecard &amp; stats</button></div>' +
        '<button class="danger discard frostdanger" data-act="discard" data-id="' + esc(r.id) + '">🗑 Discard round</button>';
    }
    out += '<p class="help muted">One card per shot. <b>From</b> = where you hit it from and how far it was to the pin (yards; feet on the green) – filled in from the shot before. <b>Club</b>. <b>Finished</b> = where the ball came to rest, and its <b>Direction</b> as you see it from the ball (Long = past the pin, Short = toward you). The app works out how far each shot went from the distances. Hazard: pick Drop (+1, play from the drop) or Re-tee (+1, play again from the same spot). OB = +1 and play again from the same spot. <b>Penalty +1</b> is for any other penalty stroke – an unplayable lie, a lost ball, another drop (tap ? next to it for more). Score = shots + penalties.</p>';
    if (false) out += '<p class="help muted">Each row is ONE stroke. Dist = how far from the pin you hit it (yards; feet on the green). Loc = where the ball was. ' +
      'The shot that went in: tick "Hole out" on its row – its Loc (e.g. Rough) stays, so strokes gained counts it from there. Dir = where the shot before ended vs its target (8 ways: Short = toward you, Long = past it, Left, Right, and the corners). For an approach that missed the green, pick where it missed the green; if it found the green, pick where it stopped vs the hole. ' +
      'P = penalty stroke (+1), e.g. a drop. "OB re-hit" = +1 and you hit again from the same spot. Score = rows + penalties.</p>';
    if (view.dirk != null && h.rows[view.dirk] && !fin) out += dirSheetHTML(h, view.dirk);
    if (view.liveCard && live) out += liveCardHTML(r);
    return out;
  }
  function holeMenuHTML(r) {
    return view.holeMenu ? '<div class="sheet-back hmback" data-act="holemenu"></div><div class="hsheet glass holemenu" id="holemenu" role="menu"><button class="sheet-item" role="menuitem" data-act="home">Home</button>' +
      '<button class="sheet-item" role="menuitem" data-act="stmode" id="stmode">' + (localStorage.getItem('golfsg.steps.v1') === 'off' ? 'Enter shots step by step' : 'Use the full card for every shot') + '</button>' +
      '<button class="sheet-item danger" role="menuitem" data-act="discard" data-id="' + esc(r.id) + '">Discard round</button></div>' : '';
  }
  // v299: the step-by-step hole screen – sticky big header, then the shots so far and the step card; no tall top bar, no extra rows below
  function stHoleHTML(r, h, a, S, fin, lv, pin) {
    var N = r.holes.length, tot = S.holesDone ? toPar(S.toPar) + ' thru ' + S.holesDone : 'No holes done';
    // v301 (Scott): top line = course/total, pin and a big ☰ in the corner (Home, Discard round); Share live sits by the shot number
    var out = '<div class="sthole" id="sthole"><div class="sth2"><span class="shcourse" id="shcourse"><b>' + (r.course ? esc(r.course) : 'Round') + '</b><br>' + tot + '</span>' +
      '<button class="shpin' + (pin ? ' set' : '') + '" id="pinbtn" data-act="pinopen" aria-label="Pin location – tap to change">⛳ ' + (pin ? SG.PIN_NAME[pin] : 'Pin') + '</button>' +
      (lv ? '<button class="holemore shmenu" data-act="holemenu" id="holemore" aria-label="Menu: Home, discard round" aria-expanded="' + !!view.holeMenu + '">' + ICON_MENU + '</button>' : '') + '</div>' +
      '<div class="sth1"><button class="sharr" data-act="prev" id="shprev" aria-label="Previous hole"' + (view.hole === 0 ? ' disabled' : '') + '>‹</button>' +
      holeHeadHTML(r, h, fin) + '<button class="sharr" data-act="next" id="shnext" aria-label="Next hole"' + (view.hole >= N - 1 ? ' disabled' : '') + '>›</button></div></div>';
    if (lv) out += holeMenuHTML(r);
    out += '<div class="holecard stholecard" id="stholecard">';
    var act = fin ? -1 : stRow(h), thead = false, th = '<div class="thead" id="thead" aria-hidden="true"><span>#</span><span>Hit</span><span>Club</span><span>Loc</span><span>SG</span></div>';
    view.stCan = false; view.stPrefOff = localStorage.getItem('golfsg.steps.v1') === 'off'; view.stLive = true;
    h.rows.forEach(function (row, k) {
      if (k === act) { if (a.complete && !stStep(h, k) && !view.stUndo) { if (!thead) { thead = true; out += th; } out += tightHTML(h, a, k, false); } // v298: the shot that went in is listed too
        out += stepCardHTML(h, a, k); return; }
      if (!fin && k > act && view.stEdit !== act) return;
      if (!thead) { thead = true; out += th; }
      out += tightHTML(h, a, k, false); // v302: tappable on a finished hole too – reopens it and edits that shot
    });
    if (fin) { // v300: a finished hole – its result, the way on, and Edit this hole (back into the steps, tap any shot to change it)
      var dd = a.strokes - h.par, last = view.hole >= N - 1;
      out += '<div class="stepcard" id="stepcard" data-step="fin"><div class="sthead"><span class="stn">Hole ' + (view.hole + 1) + ' done</span>' + stLiveHTML() + '</div><div class="stdone"><div class="stscore" id="stscore">' + a.strokes + '</div><div class="stq stname">' + scoreName(a.strokes, h.par) + '</div>' +
        '<div class="stsub">Par ' + h.par + ' · ' + toPar(dd).replace(/^E$/, 'Even') + ' · SG <b class="' + sgCls(a.sg) + '">' + fmtSG(a.sg) + '</b></div>' +
        (view.hole === 8 && N === 18 && !r.holes.slice(9).some(played9) ? '<button class="stnext end9" data-act="finish9" id="finish9">⛳ End round after 9 – see stats</button>' : '') +
        (last ? '<button class="stnext" data-act="summary" data-end="1" id="stsumm">Finish round – see stats</button>' + (N === 9 && r.nine ? '<button class="stnext end9" data-act="addback9" id="addback9">Add the back 9 ⊕</button>' : '')
          : '<button class="stnext" data-act="next" id="stnexthole">' + (started(r.holes[view.hole + 1]) ? 'Hole ' + (view.hole + 2) + ' ›' : 'Go to Hole ' + (view.hole + 2) + ' ›') + '</button>') +
        '<div class="stfoot"><button class="stlink" data-act="reopen" id="streopen">✎ Edit this hole</button>' + (lv ? '<button class="stlink" data-act="replay" data-v="' + view.hole + '" id="rpcard">▶ Replay</button>' : '') + '</div></div></div>';
    }
    out += '</div>';
    if (view.liveCard && live) out += liveCardHTML(r);
    return out;
  }
  // ---------- Live sharing: "Share live" pill on the hole screen + a link card ----------
  var LIVE_SVG = '<svg class="liveico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="2.6" fill="currentColor"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  function liveBarHTML(r) {
    if (!live || !r || view.preview) return '';
    var I = live.info(r.id);
    if (!I.on) return '<div id="livebar" class="livebar"><button class="livebtn frostbtn" data-act="liveshare">' + LIVE_SVG + '<span>Share live</span></button></div>';
    return '<div id="livebar" class="livebar"><button class="livebtn frostbtn on" data-act="livecard"><span class="livedot' + (I.waiting ? ' wait' : '') + '"></span><span>Sharing live</span><small>link</small></button>' +
      (I.waiting ? '<p class="livenote" id="livenote">Waiting for signal – will catch up</p>' : '') + '</div>';
  }
  function liveCardHTML(r) {
    var I = live.info(r.id); if (!I.on) return '';
    return '<div class="sheet-bg" data-act="liveclose"></div><div class="sheet frostsheet livesheet" role="dialog" aria-label="Live link">' +
      '<h3>Watch live</h3><p class="livehelp">Anyone with this link can watch this round update after every hole – no app or sign-in needed. It only works while you share.</p>' +
      '<input id="livelink" class="livelink" readonly value="' + esc(I.link) + '" aria-label="Live link">' +
      (I.waiting ? '<p class="livenote">Waiting for signal – will catch up</p>' : '<p class="livenote ok">' + (I.lastOk ? 'Up to date' : 'Sending…') + '</p>') +
      '<button class="big primary" data-act="livesend">Send link</button>' +
      '<div class="row"><button class="big frostbtn" data-act="livecopy">Copy link</button><button class="big frostbtn" data-act="liveclose">Done</button></div>' +
      '<button class="big danger" data-act="livestop">Stop sharing</button></div>';
  }
  function liveRefresh() {
    var b = document.getElementById('livebar'), r = round(); if (b && r && view.screen === 'hole') b.outerHTML = liveBarHTML(r);
    var c = document.querySelector('.livesheet .livenote'); if (c && r && live) { var I = live.info(r.id); c.className = 'livenote' + (I.waiting ? '' : ' ok'); c.textContent = I.waiting ? 'Waiting for signal – will catch up' : (I.lastOk ? 'Up to date' : 'Sending…'); }
  }
  function liveMsg(r) { var who = r.player || playerName() || 'the'; return 'Watch ' + (who === 'the' ? 'the round' : who + '’s round') + ' live' + (r.course ? ' at ' + r.course : '') + ' – the scorecard updates hole by hole.'; }
  function liveCopy(url) {
    var done = function () { toast('Link copied'); };
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(url).then(done, function () { liveSelect(); });
    liveSelect();
  }
  function liveSelect() { var i = document.getElementById('livelink'); if (i) { i.focus(); i.select(); try { if (document.execCommand('copy')) toast('Link copied'); } catch (e) {} } }
  function liveSend(r) { // must run inside the tap (iOS share sheet needs it)
    var url = live.info(r.id).link;
    if (navigator.share) navigator.share({ title: 'Strokewise · Live', text: liveMsg(r), url: url }).catch(function (e) { if (!e || e.name !== 'AbortError') liveCopy(url); });
    else liveCopy(url);
  }
  // v184 (Scott): voice entry ("Say it") removed.
  function dirSheetHTML(h, k) {
    var cur = SG.normDir(h.rows[k].dir), prevLie = SG.lieOf(h.rows, k - 1), prevGreen = prevLie === 'green', ob = h.rows[k].loc === 'ob', noLong = noLongDir(h.rows[k].loc); // v153, v231
    var out = '<div class="sheet-bg" data-act="dirclose"></div><div class="sheet frostsheet" role="dialog" aria-label="Pick direction">' +
      '<h3>Shot ' + k + ' ended…</h3><p class="help">' + (prevGreen ? 'Where the putt finished vs the hole.' :
        'Missed the green? Where vs the green. On the green? Where vs the hole.') + ' <b>Short = toward you.</b>' +
      (ob ? '<br><b id="dirobnote">Out of bounds: pick a side</b> – left or right (or a corner), so it counts in your miss pattern.' : '') + '</p>' +
      (noLong ? '<p class="dirnote" id="dirfwnnote"><b>Long is off on the fairway</b> — that would mean the ball went past the green (use it with rough, a bunker, or trees).</p>' : '') + '<div class="dirgrid">';
    DIR_GRID.forEach(function (rw) { rw.forEach(function (d) {
      var off = (ob && (d === 'short' || d === 'long')) || (noLong && /^long/.test(d));
      var tip = (ob && (d === 'short' || d === 'long')) ? 'Out of bounds goes left or right'
        : (noLong && /^long/.test(d)) ? 'Long is for finishing past the green (rough, bunker, trees) — not the fairway' : '';
      out += '<button data-act="setdir" data-v="' + d + '" class="' + (d === cur ? 'sel' : '') + (d ? '' : ' none') + '"' + (off ? ' disabled aria-disabled="true"' + (tip ? ' title="' + tip + '"' : '') : '') + '><span>' + (d ? ARROW[d] : '⊘') + '</span>' + (d ? SG.DIR_NAME[d] : 'None') + '</button>';
    }); });
    return out + '</div><button class="big frostbtn" data-act="dirclose">Cancel</button></div>';
  }
  function countText(h, pens) {
    var n = h.rows.length;
    return n + ' stroke' + (n === 1 ? '' : 's') + (pens ? ' + ' + pens + ' penalty' + (pens === 1 ? '' : ' strokes') + ' = ' + (n + pens) : '');
  }
  // ---------- v115: hole header + tight shot lines ----------
  function activeRow(h) { var n = h.rows.length, e = view.edk; return e && e.h === view.hole && e.k < n ? e.k : n - 1; }
  function holeCard(r, i) { // scorecard facts for this hole from the saved course: yards for the tee played, par, stroke index
    var c = r && r.courseId ? courseById(r.courseId) : null; if (!c) return {};
    var t = (c.tees || []).filter(function (x) { return x.name === r.tee; })[0] || (c.tees || [])[0];
    var y = t && t.yards && t.yards[i], si = c.hcp && c.hcp[i], p = c.pars && c.pars[i];
    return { yd: y > 0 ? +y : null, si: si > 0 ? +si : null, par: p >= 3 && p <= 6 ? +p : null };
  }
  function holeHeadHTML(r, h, fin) {
    var i = view.hole, C = holeCard(r, i), r0 = h.rows[0] || {}, yd = C.yd || (r0.loc !== 'holed' && +r0.dist > 0 ? +r0.dist : null);
    var fixed = fin || (C.par && +h.par === C.par), pe = view.parEdit === i && !fin, par;
    if (!h.par || pe) par = '<span class="parpick" id="parpick"><span class="plbl">Par</span>' + [3, 4, 5].map(function (p) {
      return '<button type="button" data-act="par" data-v="' + p + '" class="' + (+h.par === p ? 'sel' : '') + '" aria-label="Par ' + p + '">' + p + '</button>'; }).join('') + '</span>';
    else if (fixed) par = '<span class="hpar" id="hpar">Par ' + h.par + '</span>';
    else par = '<button type="button" class="hpar hparbtn" id="hpar" data-act="paredit" aria-label="Par ' + h.par + ' – tap to change">Par ' + h.par + ' <small>✎</small></button>';
    return '<div class="hc-head"><h2>Hole ' + (i + 1) + '</h2><div class="hmeta" id="hmeta">' + (yd ? '<span class="hyd" id="hyd">' + yd + ' yd</span>' : '') + par +
      (C.si ? '<span class="hsi" id="hsi">SI ' + C.si + '</span>' : '') + '</div></div>';
  }
  var END_NAME = { fairway: 'Fairway', rough: 'Rough', deep: 'Deep rough', bunker: 'Bunker', green: 'Green', hazard: 'Hazard', trees: 'Trees', tee: 'Tee' };
  function tightParts(h, a, k) {
    var rows = h.rows, row = rows[k], nx = rows[k + 1], s = a.shots[k], holed = SG.isHoled(row, k) || (k === 0 && row.loc === 'holedx');
    var lie = SG.lieOf(rows, k), putt = lie === 'green', u = SG.rowUnit(rows, k), hit = '', loc = '', arrow = '', pen = false;
    var nDist = nx && nx.loc !== 'ob' && nx.dist !== '' && nx.dist != null;
    if (holed) { hit = row.dist !== '' ? row.dist + ' ' + u : ''; loc = 'Holed'; }
    else {
      if (s && s.ob) hit = '';
      else if (putt) hit = (s || nDist) && row.dist !== '' ? row.dist + ' ft' : '';
      else if (s && s.hit != null) hit = s.hit + ' yd';
      else if (nDist && row.dist !== '') { var y = function (j) { var d = SG.distOf(rows, j); return SG.rowUnit(rows, j) === 'ft' ? d / 3 : d; }; var hy = Math.round(y(k) - y(k + 1)); hit = hy > 0 ? hy + ' yd' : ''; }
      if (s && s.retee) hit = '';
      if (nx && nx.loc) { loc = nx.loc === 'ob' ? 'OB' : nx.loc === 'hazard' ? 'Hazard' + (nx.retee ? ' · re-tee' : nx.pen ? ' · drop' : '') : nx.loc === 'holed' ? 'Green' : END_NAME[SG.lieOf(rows, k + 1)] || LOC_SHORT[nx.loc] || ''; pen = !!nx.pen || nx.loc === 'ob'; }
    }
    var club = putt ? 'Putter' : row.club ? clubShort(row.club) : '';
    // v115: every line reads "from → to" – from = this shot's own lie, to = where it finished (the next shot's lie); no miss arrow
    var from = k === 0 ? 'Tee' : END_NAME[lie] || LOC_SHORT[row.loc] || '';
    return { hit: hit, loc: loc, pen: pen, club: club, s: s, from: from };
  }
  function clubShort(code) { var c = clubChoices(code).filter(function (x) { return x.code === code; })[0]; return c ? String(c.label).split(' · ')[0] : code; }
  // penalty strokes up to this shot: an OB / re-tee / drop row carries its +1 (the shot played from it is that much further on)
  function penBefore(h, k) { var n = 0; for (var j = 0; j <= k && j < h.rows.length; j++) if (SG.isPenalty(h.rows[j], j)) n++; return n; }
  function tightHTML(h, a, k, fin) {
    var P = tightParts(h, a, k), s = P.s, bad = !fin && a.bad === k, n = k + 1, dash = '<i class="tdash">–</i>';
    var sg = s ? (s.layup ? '<span class="sgchip lay" title="Layup – not counted">layup</span>' : '<span class="sgchip ' + (sgCls(s.sg) || 'zero') + '">' + fmtSG(s.sg) + '</span>') : '';
    var loc = '<span class="tlw">' + (P.from ? esc(P.from) + ' <i class="tto">→</i> ' : '') + (P.loc ? esc(P.loc) : dash) + '</span>' + (P.pen ? '<i class="tpen">+1</i>' : '');
    var penB = penBefore(h, k); // v298 (Scott): after a penalty, the stroke being played in red – 2 (3), like the watch
    var inner = '<span class="t-n">' + n + (penB ? '<i class="tplay">(' + (n + penB) + ')</i>' : '') + '</span><span class="t-h">' + (P.hit || dash) + '</span><span class="t-c">' + (P.club ? esc(P.club) : dash) + '</span><span class="t-l">' + loc + '</span><span class="t-s">' + sg + '</span>';
    var lbl = 'Shot ' + n + (P.from ? ' from the ' + P.from.toLowerCase() : '') + (P.hit ? ', hit ' + P.hit : '') + (P.club ? ', ' + P.club : '') + (P.loc ? ', ended ' + P.loc : '') + (s && !s.layup ? ', SG ' + fmtSG(s.sg) : '');
    return fin ? '<div class="tline fin" data-k="' + k + '" role="group" aria-label="' + esc(lbl) + '">' + inner + '</div>'
      : '<button type="button" class="tline' + (bad ? ' bad' : '') + '" data-act="rowedit" data-k="' + k + '" aria-label="' + esc(lbl) + ' – tap to edit">' + inner + '</button>';
  }
  // v202 (Scott): the read of a putt – uphill / flat / downhill × breaks left / straight / breaks right, one tap on a 3×3 pad.
  // Optional (blank = not recorded, never "flat"); offered on the first putt and any putt over 3 ft. Stored as row.rd = 'up-l'…
  var RD_S = [['up', 'Uphill'], ['flat', 'Flat'], ['down', 'Downhill']], RD_B = [['l', 'Breaks left'], ['s', 'Straight'], ['r', 'Breaks right']];
  function rdName(v) { var p = String(v || '').split('-'), a = RD_S.filter(function (x) { return x[0] === p[0]; })[0], b = RD_B.filter(function (x) { return x[0] === p[1]; })[0]; return a && b ? a[1] + (p[1] === 's' ? ', straight' : ', ' + b[1].toLowerCase()) : ''; }
  // v292 (Scott): the read in two rows, like the watch (slope, then break) – Uphill · Flat · Downhill and Left · Straight · Right, one tap each, either order.
  // Stored as before ('up-l' …) once both are picked; a half-picked read waits in view.rdHalf.
  var RD_ICON = { up: '<path d="M5 18L18 6M18 6h-7M18 6v7"/>', flat: '<path d="M4 12h15M19 12l-5 -5M19 12l-5 5"/>', down: '<path d="M5 6l13 12M18 18h-7M18 18v-7"/>',
    l: '<path d="M16 19C16 12 13 8 6 6M6 6l1.5 4M6 6l4 -.5"/>', s: '<path d="M12 19V5M12 5l-3 3M12 5l3 3"/>', r: '<path d="M8 19C8 12 11 8 18 6M18 6l-1.5 4M18 6l-4 -.5"/>' };
  function rdParts(h, k) { var row = h.rows[k] || {}, p = String(row.rd || '').split('-'), hk = view.hole + ':' + k, hf = view.rdHalf && view.rdHalf.k === hk ? view.rdHalf : {};
    return row.rd ? { sl: p[0], br: p[1] } : { sl: hf.sl || '', br: hf.br || '' }; }
  function setReadPart(h, k, part, v) {
    var c = rdParts(h, k), row = h.rows[k]; c[part] = c[part] === v ? '' : v; // tap again = off
    if (c.sl && c.br) { row.rd = c.sl + '-' + c.br; view.rdHalf = null; } else { delete row.rd; view.rdHalf = { k: view.hole + ':' + k, sl: c.sl, br: c.br }; }
    save();
  }
  function readPadHTML(h, k, row, dis) {
    var first = SG.lieOf(h.rows, k - 1) !== 'green'; if (!first && !(+row.dist > 3)) return '';
    var c = rdParts(h, k), cur = row.rd || '';
    var txt = cur ? rdName(cur) : c.sl ? (RD_S.filter(function (x) { return x[0] === c.sl; })[0][1] + ' – which way does it break?') : c.br ? 'Up, flat or down?' : 'tap the read (optional)';
    var seg = function (part, L) { return '<div class="rprow" role="group" aria-label="' + (part === 'sl' ? 'Slope' : 'Break') + '">' + L.map(function (x) { var on = c[part] === x[0], t = part === 'br' ? (x[0] === 's' ? 'Straight' : x[1].replace('Breaks ', '').replace(/^./, function (m) { return m.toUpperCase(); })) : x[1];
      return '<button class="rpc rpb' + (on ? ' on' : '') + '" data-act="setread2" data-k="' + k + '" data-part="' + part + '" data-v="' + x[0] + '" aria-pressed="' + on + '"' + dis + '><svg viewBox="0 0 24 24" aria-hidden="true">' + RD_ICON[x[0]] + '</svg><span>' + t + '</span></button>'; }).join('') + '</div>'; };
    return '<div class="readpad rp2" data-k="' + k + '" role="group" aria-label="Read of putt ' + (k + 1) + '"><div class="rphead"><small>The putt</small><b id="rdtxt' + k + '">' + esc(txt) + '</b></div>' + seg('sl', RD_S) + seg('br', RD_B) + '</div>';
  }
  function rowHTML(h, a, row, k, fin) {
    var ob = row.loc === 'ob', bad = !fin && a.bad === k, shotNo = k + 1, dis = fin ? ' disabled' : '';
    var out = '<div class="srow' + (bad ? ' bad' : '') + (view.vflash && view.vflash.indexOf(k) >= 0 ? ' vflash' : '') + '" data-k="' + k + '">';
    out += '<button class="c-n" data-act="menu" data-k="' + k + '" aria-label="Row options"' + dis + '>' + shotNo + '</button>';
    if (ob) out += '<span class="c-d obtxt">' + prevDist(h, k) + '</span>';
    else out += '<span class="c-d"><input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" data-row="' + k + '" value="' + esc(row.dist) + '" aria-label="Distance row ' + shotNo + '"' + dis + '>' +
      '<i class="u" data-unit="' + k + '">' + SG.rowUnit(h.rows, k) + '</i></span>';
    // v90: "In the hole (chip/shot)" is replaced by the "Hole out" box (keeps the lie); still shown on older rows that use it
    var opts = k === 0 ? LOCS0 : LOCS.filter(function (l) { return l[0] !== 'holedx' || row.loc === 'holedx'; });
    out += '<span class="c-l"><select data-f="loc" data-k="' + k + '" aria-label="Location row ' + shotNo + '"' + dis + '>' +
      (row.loc ? '' : '<option value="" selected>–</option>') +
      opts.map(function (l) { return '<option value="' + l[0] + '"' + (row.loc === l[0] ? ' selected' : '') + '>' + l[1] + '</option>'; }).join('') + '</select></span>';
    if (k === 0) out += '<span class="c-x"></span><span class="c-p"></span>';
    else {
      var dv = SG.normDir(row.dir);
      out += '<span class="c-x"><button class="dirbtn' + (dv ? ' on' : '') + '" data-act="dirpick" data-k="' + k + '" data-dir="' + dv + '" aria-label="Direction row ' + shotNo + ': ' + dirName(dv) + '"' + dis + '>' + ARROW[dv] + '</button></span>';
      out += '<span class="c-p"><button class="pen' + (row.pen || ob ? ' on' : '') + '" data-act="pen" data-k="' + k + '"' + (ob || fin ? ' disabled' : '') + ' aria-label="Penalty row ' + shotNo + '">' + (row.pen || ob ? '+1' : '') + '</button></span>';
    }
    out += '<span class="c-del">' + (k === 0 ? '' : '<button class="del" data-act="del" data-k="' + k + '" aria-label="Delete row ' + shotNo + '"' + dis + '>⌫</button>') + '</span>';
    out += '</div>';
    // v90: "Hole out" box – this stroke went in, and the row keeps its Loc (lie). v91: only offered on the LAST row
    // (never shot 1) so earlier rows stay clean; a row that is already ticked keeps its (ticked) box so it isn't hidden.
    var hoBox = k > 0 && row.loc !== 'holedx' && (k === h.rows.length - 1 || row.holeOut) ? '<label class="layup holeout' + (row.holeOut ? ' on' : '') + '"><input type="checkbox" data-f="holeout" data-k="' + k + '"' + (row.holeOut ? ' checked' : '') + dis + ' aria-label="Hole out: shot ' + shotNo + ' went in"> Hole out</label>' : '';
    if (row.loc !== 'green' && row.loc !== 'holed' && wOfferFor(row)) out += ladderRowHTML(h, k, row, shotNo, dis, hoBox);
    else if (row.loc !== 'green' && row.loc !== 'holed') {
      out += '<div class="clubrow" data-club="' + k + '"><label class="clublbl"><span>Club</span><select data-f="club" data-k="' + k + '" aria-label="Club row ' + shotNo + '"' + dis + '><option value=""' + (row.club ? '' : ' selected') + '>–</option>' +
        clubChoices(row.club).map(function (c) { return '<option value="' + esc(c.code) + '"' + (row.club === c.code ? ' selected' : '') + '>' + esc(c.label) + '</option>'; }).join('') + '</select></label>' +
        (k === 0 && Number(h.par) !== 3 ? '<label class="layup"><input type="checkbox" data-f="layup" data-k="0"' + (row.layup ? ' checked' : '') + dis + '> Layup <small>(not in SG)</small></label>' : '') + hoBox + '</div>';
    } else if (row.loc === 'green') out += '<div class="clubrow putter" data-club="' + k + '"><small>Putter</small>' + hoBox + '</div>' + readPadHTML(h, k, row, dis);
    out += '<div class="sinfo" data-info="' + k + '">' + infoHTML(a.shots[k]) + '</div>'; // (only the shot being entered has this line now)
    if (view.menu === k && !fin) {
      out += '<div class="rowmenu">' + (k > 0 ? '<button data-act="insBefore" data-k="' + k + '">Insert shot above</button>' : '') +
        '<button data-act="insAfter" data-k="' + k + '">Insert shot below</button><button data-act="menu" data-k="' + k + '">Close</button></div>';
    }
    return out;
  }
  // ---------- v157 (Scott, redesign 1 + 3): one card per shot ----------
  // From (this row: lie + distance to the pin, filled in by the shot before) · Club · Finished (the NEXT row: where it came to rest,
  // which way it missed, penalties – Hazard asks Drop or Re-tee) · Next shot. The saved rows are the same as before.
  var FIN_OFF = [['fairway', 'Fairway'], ['rough', 'Rough'], ['bunker', 'Bunker'], ['green', 'Green'], ['deep', 'Deep rough'], ['trees', 'Trees'], ['hazard', 'Hazard'], ['ob', 'OB']];
  var FROM_LOCS = [['fairway', 'Fairway'], ['rough', 'Rough'], ['deep', 'Deep rough'], ['bunker', 'Bunker'], ['green', 'Green'], ['trees', 'Trees'], ['hazard', 'Hazard']];
  function finOf(h, k) { // what the "Finished" chips show for shot k
    var row = h.rows[k], nx = h.rows[k + 1];
    if (SG.isHoled(row, k) || (k === 0 && row.loc === 'holedx')) return 'in';
    if (!nx || !nx.loc) return '';
    return nx.loc === 'holed' ? 'green' : nx.loc === 'holedx' ? 'in' : nx.loc;
  }
  // v157b (Scott: the miss button was hard to find; what is "+1?"): one wide, labelled button for the miss direction, and a
  // labelled "Penalty +1" toggle (unplayable, lost ball, a drop – OB and the hazard add theirs on their own)
  function missBtn(k, dv, ask, opt, who) {
    return '<button class="dirbtn misspill' + (dv ? ' on' : '') + '" data-act="dirpick" data-k="' + k + '" data-dir="' + dv + '" aria-label="' + esc(ask) + ' ' + dirName(dv) + '"><span class="mparr">' + (dv ? ARROW[dv] : '➚') + '</span>' +
      '<span class="mptxt">' + (dv ? (who ? who + ': ' : 'Direction: ') + '<b>' + SG.DIR_NAME[dv] + '</b>' : esc(ask) + (opt ? ' <small>(optional)</small>' : '')) + '</span></button>';
  }
  function penBtn(k, on, lbl) {
    return '<span class="penwrap"><button class="pen penpill' + (on ? ' on' : '') + '" data-act="pen" data-k="' + k + '" aria-pressed="' + !!on + '" aria-label="' + esc(lbl) + '">' + (on ? '✓ Penalty +1' : 'Penalty +1') + '</button>' +
      '<button class="peninfo" data-act="peninfo" data-k="' + k + '" aria-label="What is Penalty +1?" aria-expanded="' + (view.penInfo === k) + '">?</button></span>';
  }
  // v158 (Scott: "I tapped on it and did not understand what it was for") – shown when it's on, or when "?" is tapped
  function penNote(k, on) {
    if (!on && view.penInfo !== k) return '';
    return '<p class="pennote" id="pennote' + k + '">' + (on ? '<b>1 penalty stroke added before shot ' + (k + 1) + '.</b> ' : '<b>Penalty +1</b> adds 1 penalty stroke before shot ' + (k + 1) + '. ') +
      'Use it when the rules cost you a stroke and you play from a new spot: an <b>unplayable lie</b>, a <b>lost ball</b> you drop for, or any other penalty drop. ' +
      'OB and the hazard Drop / Re-tee add their stroke on their own – don’t add it twice. ' + (on ? 'Tap it again to take the stroke off.' : 'Tap Penalty +1 to add it; tap again to take it off.') + '</p>';
  }
  // ---------- v180 (Scott): the shot card as one line – From → (yards hit, club) → Finished ----------
  // Top: Shot n ⋯ and the distance to the pin. Then From (where it was hit from, e.g. "Right rough" – how the shot before finished),
  // an arrow with the yards hit above it and the club under it, and Finished as a dropdown like the club's. Direction is a dropdown
  // under Finished. Hazard, OB, Unplayable and Lost ball show their +1 by themselves (no separate Penalty button).
  var FIN_LIST = [['fairway', 'Fairway'], ['rough', 'Rough'], ['deep', 'Deep rough'], ['bunker', 'Bunker'], ['green', 'Green'], ['trees', 'Trees'],
    ['hazard', 'Hazard', 1], ['ob', 'OB', 1], ['unp', 'Unplayable', 1], ['lost', 'Lost ball', 1]];
  var DIR_LIST = ['long', 'longright', 'right', 'shortright', 'short', 'shortleft', 'left', 'longleft'];
  // v231: Long means past the green, so it is off when Finished is Fairway (longleft/right keep the side if already stored).
  function noLongDir(loc) { return loc === 'fairway'; }
  function clearLongOnFairway(row) {
    if (row && noLongDir(row.loc) && /^long/.test(SG.normDir(row.dir))) row.dir = SG.effectiveDir(row.dir, 'fairway', 0) || '';
  }
  var ICON_ARROW = '<svg class="scarr" viewBox="0 0 104 14" preserveAspectRatio="none" aria-hidden="true"><path d="M2 7h96"/><path d="M92 2l7 5-7 5"/></svg>';
  function finVal(h, k) { // what the Finished dropdown shows for shot k
    var f = finOf(h, k), nx = h.rows[k + 1];
    if (f === 'ob' && nx && nx.lost) return 'lost';
    if (nx && nx.pen && f !== 'hazard' && f !== 'ob' && f !== 'in') return 'unp';
    return f;
  }
  function fromText(h, k) { // "Right rough", "Tee", "Green"
    var row = h.rows[k], lie = SG.lieOf(h.rows, k), dv = SG.normDir(row.dir), nm = LOC_SHORT[lie === 'holed' ? 'green' : lie] || '';
    if (k === 0) return 'Tee';
    if (!nm) return '';
    return (dv && lie !== 'green' ? SG.DIR_NAME[dv] + ' ' + nm.toLowerCase() : nm);
  }
  // ---------- v293 (Scott): step-by-step shot entry, like the watch ----------
  // One question at a time – distance (its own pad) → club → where it finished → which way it missed → (hazard: drop / re-tee) – and a tap moves on.
  // Putts: distance → up / flat / down → break → finished. Answers so far sit at the top (tap one to go back to it). Picking a finish makes the next
  // shot's row (as before), so the next shot simply starts at its distance. Tapping an earlier shot's line still opens the full card for edits.
  // State: view.st = { h, k, s } – the shot being entered, and s only when the player went back to a step; skipped optional steps in view.stSkip.
  var ST_FIN_NODIR = { 'in': 1 }; // v294 (Scott): direction after every finish, like the full card – fairway (left / right), the green (long / short / left / right of the pin), putts
  function stKey() { var r = round(); return (r ? r.id : '') + ':' + view.hole; } // v295: keys carry the round – a 'full card' / skip / save in one round never carries into the next
  function stSkipped(k, s) { return !!(view.stSkip && view.stSkip[stKey() + ':' + k + ':' + s]); }
  function stReadOk(h, k) { var row = h.rows[k]; return SG.lieOf(h.rows, k) === 'green' && (SG.lieOf(h.rows, k - 1) !== 'green' || +row.dist > 3); }
  function stSteps(h, k) {
    var rows = h.rows, row = rows[k], nx = rows[k + 1], green = SG.lieOf(rows, k) === 'green', replay = k > 0 && (row.loc === 'ob' || SG.isRetee(row)), fv = finVal(h, k), L = [];
    if (k > 0 && !replay && (!row.loc || row.pen)) L.push('from');
    if (!replay) L.push('dist');
    if (!green) L.push('club'); else if (stReadOk(h, k)) L.push('read');
    L.push('fin');
    if (fv === 'green' && !green && (!SG.normPin(h.pin) || stSkipped(k, 'pin') || (view.st && view.st.k === k && view.st.s === 'pin') || view.stPinAsked === stKey() + ':' + k)) L.push('pin'); // v294: onto the green, no pin yet – like the watch
    if (fv && !ST_FIN_NODIR[fv] && nx && nx.loc !== 'holed') L.push('dir');
    if (nx && nx.loc === 'hazard') L.push('haz');
    if (fv && fv !== 'in') L.push('ok'); // v294: Save this shot? – like the watch
    return L;
  }
  function stDone(h, k, s) {
    var rows = h.rows, row = rows[k], nx = rows[k + 1];
    switch (s) {
      case 'pin': return !!SG.normPin(h.pin) || stSkipped(k, 'pin');
      case 'ok': return !!(view.stOk && view.stOk[stKey() + ':' + k]) || !!(nx && (!blank0(nx.dist) || rows[k + 2])) || !!(nx && (nx.loc === 'ob' || SG.isRetee(nx)) && (nx.club || rows[k + 2]));
      case 'from': return row.pen ? !!row.loc && row.loc !== 'hazard' : !!row.loc;
      case 'dist': return !blank0(row.dist);
      case 'club': return (!!row.club && !row.clubAuto) || stSkipped(k, 'club');
      case 'read': return !!row.rd || stSkipped(k, 'read');
      case 'fin': return !!finVal(h, k);
      case 'dir': return !!(nx && nx.dir) || stSkipped(k, 'dir');
      case 'haz': return view.hzPend !== (k + 1) + ':' + view.hole;
    }
    return true;
  }
  function stFirst(h, k) { var L = stSteps(h, k); for (var i = 0; i < L.length; i++) if (!stDone(h, k, L[i])) return L[i]; return null; }
  function stRow(h) { // which shot is being entered
    var n = h.rows.length; if (view.st && view.st.h === view.hole && view.st.k < n) return view.st.k;
    if (n >= 2 && !(view.stOff && view.stOff[stKey() + ':' + (n - 2)])) { var f = stFirst(h, n - 2); if (f === 'dir' || f === 'haz' || f === 'pin' || f === 'ok') return n - 2; }
    return n - 1;
  }
  function stStep(h, k) { var st = view.st; return st && st.h === view.hole && st.k === k && st.s ? st.s : stFirst(h, k); }
  // after an answer: the next step on this shot, else the next shot (its row was made by the finish), else the hole is done
  function stAdvance(h, k) {
    var f = stFirst(h, k);
    if (view.stEdit === k) { view.st = { h: view.hole, k: k, s: f || 'ok' }; return; } // v296: editing an earlier shot – back to its summary
    if (f) { view.st = { h: view.hole, k: k }; return; }
    if (h.rows[k + 1]) { view.st = { h: view.hole, k: k + 1 }; if (blank0(h.rows[k + 1].dist) && h.rows[k + 1].loc !== 'ob') clubAuto(h, k + 1, h.rows[k + 1]); return; }
    view.st = { h: view.hole, k: k };
  }
  // v296 (Scott): Undo last shot, like the watch – removes the last shot's result (or the hole-out); on a hole with no shots yet it reopens the hole before
  function undoTarget() {
    var r = round(), c = view.hole, h = r.holes[c], rows = h.rows, last = rows.length - 1, row = rows[last];
    var holed = function (rw, j) { return !!rw.holeOut || rw.loc === 'holed' || (j === 0 && rw.loc === 'holedx'); };
    if (rows.length > 1 || holed(row, 0)) {
      if (holed(row, last)) return { hole: c, text: 'Hole ' + (c + 1) + ': shot ' + (last + 1) + ' · In the hole' };
      var k = last - 1, fv = finVal(h, k), rk = rows[k], fromU = k === 0 ? 'Tee' : (rk.loc === 'ob' || SG.isRetee(rk)) ? 'Same spot' : SG.lieOf(rows, k) === 'green' ? 'Green' : (LOC_SHORT[rk.loc] || rk.loc);
      var toU = fv === 'unp' ? 'Penalty drop' : fv === 'hazard' ? 'Hazard' : ((FIN_LIST.filter(function (x) { return x[0] === fv; })[0] || [])[1] || fv || '?');
      return { hole: c, k: k, text: 'Hole ' + (c + 1) + ': shot ' + (k + 1) + ' · ' + fromU + ' → ' + String(toU).replace(/\s*\+1$/, '') };
    }
    var p = c > 0 && r.holes[c - 1]; if (p && (p.finished || SG.analyzeHole(p).complete) && p.rows.length) return { hole: c - 1, reopen: true, text: 'Reopen hole ' + c + ': ' + SG.analyzeHole(p).strokes + ' (' + toPar(SG.analyzeHole(p).strokes - p.par) + ')' };
    return null;
  }
  function applyUndo(hi) {
    var r = round(), h = r.holes[hi], rows = h.rows, last = rows.length - 1, row = rows[last];
    if (rows.length === 1 && !(row.holeOut || row.loc === 'holedx')) { if (hi > 0) return applyUndo(hi - 1); return; }
    if (row.holeOut || row.loc === 'holed' || (last === 0 && row.loc === 'holedx')) { if (row.holeOut && last > 0) delete row.holeOut; else if (last === 0) row.loc = 'tee'; else rows.pop(); }
    else rows.pop();
    h.finished = false; view.hzPend = null; save();
    var pre = (round().id || '') + ':' + hi + ':'; ['stOk', 'stSkip', 'stOff'].forEach(function (key) { var o = view[key]; if (o) Object.keys(o).forEach(function (x) { if (x.indexOf(pre) === 0) delete o[x]; }); });
    view.st = null; view.stEdit = null; view.stPinAsked = null; if (hi !== view.hole) goHole(hi);
  }
  function stepOn(h, fin, reviewing) {
    if (reviewing || view.preview || CO.view || localStorage.getItem('golfsg.steps.v1') === 'off') return false; // ⋯ › Full card for every shot
    if (fin) return true; // v300 (Scott): ‹ back to a finished hole stays on the black step screen (its result); v302: from the Scorecard/Stats too, while this is the round being played
    var n = h.rows.length, e = view.edk; if (e && e.h === view.hole && e.k < n - 1 && !(view.st && view.st.h === view.hole)) return false; // editing an earlier shot → the full card
    var k = stRow(h); return !(view.stOff && view.stOff[stKey() + ':' + k]);
  }
  var ST_Q = { ok: 'Save this shot?', pin: 'Where\'s the pin?', from: 'Where did you drop?', dist: 'How far to the pin?', club: 'Which club?', read: 'Up, flat or down?', fin: 'Where did it finish?', dir: 'Which way did it miss?', haz: 'Into the hazard – then?' };
  function stLiveHTML() { return liveOn() ? liveBarHTML(round()) : ''; } // v301 (Scott): Share live, big, next to the shot number
  function scoreName(n, par) { var dd = n - par; return n === 1 ? 'Hole in one' : dd <= -3 ? 'Albatross' : dd === -2 ? 'Eagle' : dd === -1 ? 'Birdie' : dd === 0 ? 'Par' : dd === 1 ? 'Bogey' : dd === 2 ? 'Double bogey' : dd === 3 ? 'Triple bogey' : toPar(dd); } // v297 (Scott): the watch's words
  function stepCardHTML(h, a, k) {
    var rows = h.rows, row = rows[k], nx = rows[k + 1], n = k + 1, green = SG.lieOf(rows, k) === 'green', unit = SG.rowUnit(rows, k), s = stStep(h, k), L = stSteps(h, k);
    var holedNow = SG.isHoled(row, k) || (k === 0 && row.loc === 'holedx') || (a.complete && !nx);
    var out = '<div class="stepcard" id="stepcard" data-k="' + k + '" data-step="' + (holedNow && !s ? 'done' : s) + '">';
    if (holedNow && !s && view.stUndo) { var ut0 = undoTarget(); out += '<div class="steyebrow">UNDO</div><h3 class="stq">Undo last shot?</h3>' + (ut0 ? '<div class="stsum"><div class="stsumrow big"><b>' + esc(ut0.text) + '</b></div></div><button class="stnext stred" data-act="stundo" id="stundo">Undo shot</button>' : '') + '<button class="stlink" data-act="stundono" id="stundono">Keep it</button></div>'; return out; }
    if (holedNow && !s) { // the hole's result, like the watch
      var dd = a.strokes - h.par, nm = scoreName(a.strokes, h.par);
      out += '<div class="stdone"><div class="stflag">⛳</div><div class="stscore" id="stscore">' + a.strokes + '</div><div class="stq stname">' + nm + '</div><div class="stsub">Par ' + h.par + ' · ' + toPar(dd).replace(/^E$/, 'Even') + ' · SG <b class="' + sgCls(a.sg) + '">' + fmtSG(a.sg) + '</b></div>' +
        '<button class="stnext" data-act="stdone" id="stdone">' + (view.hole < round().holes.length - 1 ? 'Finish hole · Hole ' + (view.hole + 2) + ' ›' : 'Finish hole ✓') + '</button>' +
        (view.hole === 8 && round().holes.length === 18 && !round().holes.slice(9).some(played9) ? '<button class="stnext end9" data-act="finish9" id="finish9">⛳ End round after 9 – see stats</button>' : '') + // v299: on the done card now that the step screen has no rows below
        '<button class="stlink" data-act="stdoneonly" id="stdoneonly">Finish hole – stay here</button>' + (view.stUndo ? '' : '<button class="stlink stundolink" data-act="stundoask" id="stundoask">↶ Undo last shot</button>') + '</div></div>';
      return out;
    }
    var penB = penBefore(h, k);
    var dots = L.map(function (x) { return '<i class="' + (x === s ? 'on' : stDone(h, k, x) ? 'done' : '') + '"></i>'; }).join('');
    out += '<div class="sthead"><button class="stn" data-act="menu" data-k="' + k + '" aria-label="Shot ' + n + ' options">' + (view.stEdit === k ? '<small class="stedit">EDITING</small> ' : '') + 'Shot ' + n + (penB ? ' <small class="tplay">playing ' + (n + penB) + '</small>' : '') + '</button>' + stLiveHTML() + '<span class="stdots" aria-hidden="true">' + dots + '</span></div>';
    // answers so far – tap one to go back to it
    var ch = [], replay = k > 0 && (row.loc === 'ob' || SG.isRetee(row));
    var chip = function (st, txt, cls) { ch.push('<button class="stchip' + (cls ? ' ' + cls : '') + (st === s ? ' cur' : '') + '" data-act="stgo" data-s="' + st + '" data-k="' + k + '">' + esc(txt) + '</button>'); };
    if (k === 0) ch.push('<span class="stchip ro">From the tee</span>'); else if (replay) ch.push('<span class="stchip ro">Same spot +1</span>'); else if (row.loc && !(row.pen && row.loc === 'hazard')) chip('from', green ? 'On the green' : 'From ' + (LOC_SHORT[row.loc] || row.loc) + (row.pen ? ' +1' : ''));
    if (!replay && !blank0(row.dist)) chip('dist', row.dist + ' ' + unit);
    if (!green && row.club && (!row.clubAuto || s !== 'club')) chip('club', clubShort(row.club));
    if (green && row.rd) chip('read', rdName(row.rd));
    var fv = finVal(h, k); if (fv && s !== 'fin') chip('fin', fv === 'in' ? 'In the hole' : (FIN_LIST.filter(function (c) { return c[0] === fv; })[0] || [])[1] || fv);
    out += '<div class="stchips">' + ch.join('') + '</div>';
    var fvD = finVal(h, k), dq = fvD === 'fairway' ? 'Which side of the fairway?' : fvD === 'green' ? (green ? 'Where did it finish from the hole?' : 'Where on the green, from the pin?') : ST_Q.dir; // v294
    var eb = s === 'pin' ? 'ON THE GREEN' : s === 'ok' ? 'SHOT ' + n : green && (s === 'read' || s === 'fin') ? 'THE PUTT' : s === 'dir' ? (fvD === 'green' || fvD === 'fairway' ? 'DIRECTION' : 'MISSED') : 'SHOT ' + n;
    out += '<div class="steyebrow' + (eb === 'SHOT ' + n ? ' stdup' : '') + '">' + eb + '</div><h3 class="stq">' + (s === 'read' && rdParts(h, k).sl ? 'Which way does it break?' : s === 'dir' ? dq : ST_Q[s]) + '</h3>';
    if (s === 'ok') { var sh = a.shots[k] || {}, fvo = finVal(h, k), dvo = nx ? SG.normDir(nx.dir) : '', hzo = nx && nx.loc === 'hazard' ? (SG.isRetee(nx) ? 'Re-tee +1' : nx.pen ? 'Drop +1' : 'Played it') : '';
      var fromo = k === 0 ? 'Tee' : (row.loc === 'ob' || SG.isRetee(row)) ? 'Same spot' : green ? 'Green' : (LOC_SHORT[row.loc] || row.loc || ''), too = fvo === 'in' ? 'In the hole' : fvo === 'unp' ? 'Penalty drop' : fvo === 'hazard' ? 'Hazard' : (FIN_LIST.filter(function (c) { return c[0] === fvo; })[0] || [])[1] || fvo; // v296: plain words
      out += '<div class="stsum"><div class="stsumrow big"><b>' + esc(fromo) + ' → ' + esc(too) + '</b></div>' +
        '<div class="stsumrow"><span>' + (green ? 'Putt' : esc(row.club ? clubShort(row.club) : 'No club')) + (!blank0(row.dist) ? ' · from ' + row.dist + ' ' + unit : '') + (sh.hit != null && !green ? ' · hit ' + sh.hit + ' yd' : '') + '</span></div>' +
        (dvo ? '<div class="stsumrow"><span>' + (ARROW[dvo] || '') + ' ' + SG.DIR_NAME[dvo] + '</span></div>' : '') + (hzo ? '<div class="stsumrow"><span>Hazard · ' + hzo + '</span></div>' : '') +
        (green && row.rd ? '<div class="stsumrow"><span>' + esc(rdName(row.rd)) + '</span></div>' : '') +
        (fvo === 'green' && SG.normPin(h.pin) && !green ? '<div class="stsumrow"><span>⛳ Pin ' + SG.PIN_NAME[SG.normPin(h.pin)].toLowerCase() + '</span></div>' : '') + '</div>' +
        '<button class="stnext" data-act="stok" data-k="' + k + '" id="stok">Save shot ✓</button>'; }
    else if (s === 'pin') { var pn = SG.normPin(h.pin); out += '<div class="stpinwrap"><div class="stpinlbl">BACK</div><div class="stdir stpingrid">' + SG.PIN_GRID.map(function (rw) { return rw.map(function (c) {
        return '<button class="stb pinb' + (pn === c ? ' sel' : '') + '" data-act="stpin" data-k="' + k + '" data-v="' + c + '">' + (pn === c ? '⛳ ' : '') + SG.PIN_NAME[c].replace(' ', '<br>') + '</button>'; }).join(''); }).join('') + '</div><div class="stpinlbl">FRONT · toward you</div></div>' +
        '<button class="stlink" data-act="stskip" data-k="' + k + '" data-s="pin">Skip</button>'; }
    else     if (s === 'from') out += '<div class="stgrid g2">' + FROM_LOCS.filter(function (l) { return l[0] !== 'hazard' && l[0] !== 'green'; }).map(function (l) { return '<button class="stb' + (row.loc === l[0] ? ' sel' : '') + '" data-act="stfrom" data-k="' + k + '" data-v="' + l[0] + '">' + l[1] + '</button>'; }).join('') + '</div>';
    else if (s === 'dist') {
      out += '<div class="stnum" id="stnum"><b>' + (blank0(row.dist) ? '<i>–</i>' : esc(row.dist)) + '</b><span>' + (unit === 'ft' ? 'feet' : 'yards') + '</span></div><div class="stpad">' +
        ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map(function (d) { return d === '' ? '<span></span>' : '<button class="stkey" data-act="stkey" data-k="' + k + '" data-v="' + d + '" aria-label="' + (d === 'del' ? 'Delete' : d) + '">' + (d === 'del' ? '⌫' : d) + '</button>'; }).join('') +
        '</div><button class="stnext" data-act="stnext" data-k="' + k + '" id="stnext"' + (+row.dist > 0 ? '' : ' disabled') + '>Next ›</button>';
    } else if (s === 'club') {
      clubAuto(h, k, row); // the likely club is filled in when the step opens
      var P = clubPlan(h, k, row);
      if (P && P.likely) { var cs = P.L.map(function (c) { return c.code; }), at = cs.indexOf(row.club || P.likely); if (at < 0) at = cs.indexOf(P.likely); var s0 = Math.max(0, Math.min(at - 1, P.L.length - 3)), Q = P.L.slice(s0, s0 + 3);
        out += '<div class="stgrid g1">' + Q.map(function (c) { var tag = c.code === P.likely ? 'your number' : P.L.indexOf(c) < cs.indexOf(P.likely) ? 'club up' : 'club down';
          return '<button class="stb tall' + (row.club === c.code ? ' sel' : '') + '" data-act="stclub" data-k="' + k + '" data-v="' + esc(c.code) + '"><b>' + esc(c.code) + '</b><small>' + Math.round(P.cy(c)) + ' · ' + tag + '</small></button>'; }).join('') + '</div>';
        var rest = clubChoices(row.club).filter(function (c) { return !Q.some(function (q) { return q.code === c.code; }); });
        out += '<span class="ddwrap stmore"><span class="stb more" aria-hidden="true">More clubs ▾</span><select class="ddover" data-f="stclub" data-k="' + k + '" aria-label="More clubs"><option value="" selected disabled>More clubs…</option>' + rest.map(function (c) { return '<option value="' + esc(c.code) + '">' + esc(c.label) + '</option>'; }).join('') + '</select></span>';
      } else out += '<div class="stgrid g3">' + clubChoices(row.club).map(function (c) { return '<button class="stb' + (row.club === c.code ? ' sel' : '') + '" data-act="stclub" data-k="' + k + '" data-v="' + esc(c.code) + '"><b>' + esc(String(c.label).split(' · ')[0]) + '</b></button>'; }).join('') + '</div>';
      if (wOfferFor(row)) out += '<div class="stwedge sc-sec sc-clubsec">' + ladderRowHTML(h, k, row, n, '', '') + '</div>';
      out += '<button class="stlink" data-act="stskip" data-k="' + k + '" data-s="club">Skip</button>';
    } else if (s === 'read') {
      var c = rdParts(h, k);
      if (!c.sl) out += '<div class="stgrid g1">' + RD_S.map(function (x) { return '<button class="stb tall lft" data-act="stread" data-k="' + k + '" data-part="sl" data-v="' + x[0] + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + RD_ICON[x[0]] + '</svg>' + x[1] + '</button>'; }).join('') + '</div>';
      else out += '<div class="stgrid g3">' + RD_B.map(function (x) { return '<button class="stb tall col' + (c.br === x[0] ? ' sel' : '') + '" data-act="stread" data-k="' + k + '" data-part="br" data-v="' + x[0] + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + RD_ICON[x[0]] + '</svg>' + (x[0] === 's' ? 'Straight' : x[0] === 'l' ? 'Left' : 'Right') + '</button>'; }).join('') + '</div>';
      out += '<button class="stlink" data-act="stskip" data-k="' + k + '" data-s="read">Skip the read</button>';
    } else if (s === 'fin') {
      var Qf = green ? FINQ_GREEN : FINQ, restf = FIN_LIST.concat([['in', k === 0 ? 'In the hole (ace!)' : 'In the hole']]).filter(function (c) { return !Qf.some(function (q) { return q[0] === c[0]; }); });
      out += green ? '<div class="stgrid g1"><button class="stb tall go' + (fv === 'in' ? ' sel' : '') + '" data-act="stfin" data-k="' + k + '" data-v="in">⛳ In the hole</button></div><div class="stgrid g3">' + Qf.slice(1).map(function (q) { return '<button class="stb tall go' + (fv === q[0] ? ' sel' : '') + '" data-act="stfin" data-k="' + k + '" data-v="' + q[0] + '">' + q[1] + '</button>'; }).join('') + '</div>'
        : '<div class="stgrid g2">' + [['green', 'Green'], ['fairway', 'Fairway'], ['rough', 'Rough'], ['bunker', 'Bunker']].map(function (q) { return '<button class="stb tall go' + (fv === q[0] ? ' sel' : '') + '" data-act="stfin" data-k="' + k + '" data-v="' + q[0] + '">' + q[1] + '</button>'; }).join('') + '</div>';
      out += '<span class="ddwrap stmore"><span class="stb more" aria-hidden="true">More ▾ <small>' + (green ? 'fringe, trees, hazard…' : 'deep rough, trees, hazard, OB…') + '</small></span><select class="ddover" data-f="stfin" data-k="' + k + '" aria-label="More places it finished"><option value="" selected disabled>More…</option>' +
        restf.map(function (c) { return '<option value="' + c[0] + '">' + c[1] + (c[2] ? '  +1' : '') + '</option>'; }).join('') + '</select></span>';
      if (k === 0 && Number(h.par) !== 3) out += '<label class="layup stlayup"><input type="checkbox" data-f="layup" data-k="0"' + (row.layup ? ' checked' : '') + '> Layup <small>(not in strokes gained)</small></label>';
    } else if (s === 'dir') {
      var dv = nx ? SG.normDir(nx.dir) : '', obx = nx && nx.loc === 'ob', noLong = nx && noLongDir(nx.loc);
      var G = [['longleft', 'long', 'longright'], ['left', '', 'right'], ['shortleft', 'short', 'shortright']];
      out += '<div class="stdir">' + G.map(function (r3) { return r3.map(function (d) { if (!d) return fvD === 'fairway' ? '<button class="stb dirb" data-act="stskip" data-k="' + k + '" data-s="dir"><i>●</i>Middle</button>' : '<span class="stpin">' + (green ? 'the hole' : 'the pin') + '</span>';
        var off = (obx && (d === 'short' || d === 'long')) || (noLong && /^long/.test(d)) || DIR_LIST.indexOf(d) < 0;
        return '<button class="stb dirb' + (dv === d ? ' sel' : '') + '" data-act="stdir" data-k="' + k + '" data-v="' + d + '"' + (off ? ' disabled' : '') + '><i>' + (ARROW[d] || '') + '</i>' + (SG.DIR_NAME[d] || d) + '</button>'; }).join(''); }).join('') + '</div>' +
        '<button class="stlink" data-act="stskip" data-k="' + k + '" data-s="dir">Skip</button>';
    } else if (s === 'haz') {
      out += '<div class="stgrid g1">' + [['drop', 'Drop', '+1, play from the drop'], ['retee', k === 0 ? 'Re-tee' : 'Replay', '+1, again from the same spot'], ['play', 'Played it from the hazard', 'no penalty']].map(function (o) {
        return '<button class="stb tall" data-act="hz" data-k="' + (k + 1) + '" data-v="' + o[0] + '"><b>' + o[1] + '</b><small>' + o[2] + '</small></button>'; }).join('') + '</div>';
    }
    var Li = L.indexOf(s), ut = undoTarget();
    if (view.stUndo) { out = out.slice(0, out.indexOf('<div class="stchips">')) + '<div class="steyebrow">UNDO</div><h3 class="stq">Undo last shot?</h3>' +
      (ut ? '<div class="stsum"><div class="stsumrow big"><b>' + esc(ut.text) + '</b></div></div><button class="stnext stred" data-act="stundo" id="stundo">' + (ut.reopen ? 'Reopen hole' : 'Undo shot') + '</button>' : '<p class="stsub">Nothing to undo.</p>') +
      '<button class="stlink" data-act="stundono" id="stundono">Keep it</button></div>'; return out; }
    out += '<div class="stfoot">' + (Li > 0 ? '<button class="stlink stback" data-act="stgo" data-k="' + k + '" data-s="' + L[Li - 1] + '">‹ Back</button>' : '<span></span>') +
      (ut ? '<button class="stlink stundolink" data-act="stundoask" id="stundoask">↶ Undo last shot</button>' : '') + '<button class="stlink" data-act="stfull" data-k="' + k + '">Full card</button></div>';
    if (view.menu === k) out += '<div class="rowmenu">' + (k > 0 ? '<button data-act="insBefore" data-k="' + k + '">Insert shot above</button>' : '') +
      '<button data-act="insAfter" data-k="' + k + '">Insert shot below</button>' + (k > 0 ? '<button class="del" data-act="del" data-k="' + k + '" aria-label="Delete shot ' + n + '">Delete shot ' + n + '</button>' : '') + '<button data-act="menu" data-k="' + k + '">Close</button></div>';
    return out + '</div>';
  }
  function shotCardHTML(h, a, row, k) {
    var rows = h.rows, nx = rows[k + 1], n = k + 1, lie = SG.lieOf(rows, k), green = lie === 'green', bad = a.bad === k, fin = finOf(h, k), fv = finVal(h, k);
    var replay = k > 0 && (row.loc === 'ob' || SG.isRetee(row)), s = a.shots[k];
    var out = '<div class="shotcard sc2' + (bad ? ' bad' : '') + (view.vflash && view.vflash.indexOf(k) >= 0 ? ' vflash' : '') + '" data-k="' + k + '" id="shotcard">';
    if (view.stCan) out += '<button class="stresume" data-act="stresume" id="stresume">' + (view.stPrefOff ? '◐ Enter shots step by step' : k < rows.length - 1 && !(view.stOff && view.stOff[stKey() + ':' + k]) ? '✓ Done editing – back to step by step' : '◐ Back to step by step') + '</button>'; // v294 (Scott): never a dead end
    // top: Shot n ⋯ (⌫) and the distance to the pin
    // v182 (Scott): after a penalty the stroke being played isn't the shot number – "playing 3" under Shot 2
    var penB = (a.shots || []).slice(0, k).reduce(function (t, x) { return t + ((x && x.penStrokes) || 0); }, 0);
    out += '<div class="sc-head"><span class="sc-nwrap"><button class="sc-n" data-act="menu" data-k="' + k + '" aria-label="Shot ' + n + ' options">Shot ' + n + ' <small>⋯</small></button>' +
      (penB ? '<small class="sc-playing" id="scplaying">playing ' + (n + penB) + '</small>' : '') + '</span>' +
      (replay ? '<span class="sc-pin obtxt">' + prevDist(h, k) + ' <em>to pin</em></span>'
        : '<label class="sc-pin sc-dist"><input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" data-row="' + k + '" value="' + esc(row.dist) + '" aria-label="Shot ' + n + ' distance to the pin" placeholder="–"><em><i class="u" data-unit="' + k + '">' + SG.rowUnit(rows, k) + '</i> to pin</em></label>') + '</div>';
    // From → Finished
    var fromHTML;
    if (k === 0) fromHTML = '<b class="sc-lie">Tee</b>';
    else if (replay) fromHTML = '<b class="sc-lie">Same spot</b><small>' + (row.loc === 'ob' ? (row.lost ? 'after a lost ball' : 'after OB') : 're-tee after the hazard') + ' <i class="tpen">+1</i></small>';
    else if (!row.loc || row.pen) fromHTML = '<span class="ddwrap fromwrap"><b class="sc-lie' + (row.loc ? '' : ' sc-lieq') + '">' + esc(row.loc ? (LOC_SHORT[row.loc] || row.loc) : 'Where?') + '<i class="fromchev" aria-hidden="true"></i></b>' +
      '<select class="ddover sc-liesel" data-f="loc" data-k="' + k + '" aria-label="Shot ' + n + ' from">' + (row.loc ? '' : '<option value="" selected>' + (row.pen ? 'Dropped in…' : 'Where from?') + '</option>') +
      FROM_LOCS.map(function (l) { return '<option value="' + l[0] + '"' + (row.loc === l[0] ? ' selected' : '') + '>' + l[1] + '</option>'; }).join('') + '</select></span>' + (row.pen ? '<small>after the drop <i class="tpen">+1</i></small>' : '');
    else fromHTML = '<span class="ddwrap fromwrap"><b class="sc-lie">' + esc(fromText(h, k)) + '<i class="fromchev" aria-hidden="true"></i></b><select class="ddover sc-liesel" data-f="loc" data-k="' + k + '" aria-label="Shot ' + n + ' from">' + // tap the words to change the lie
      FROM_LOCS.concat(row.loc === 'holed' ? [['holed', 'Green']] : row.loc === 'holedx' ? [['holedx', 'In the hole']] : []).map(function (l) { return '<option value="' + l[0] + '"' + (row.loc === l[0] ? ' selected' : '') + '>' + l[1] + '</option>'; }).join('') + '</select></span>';
    var hit = s && !green && s.hit != null && s.end && s.end.lie !== 'holed' && !s.ob ? s.hit + ' yd' : s && s.end && s.end.lie === 'holed' ? (green ? 'holed' : s.hit != null ? s.hit + ' yd' : '') : '';
    var cqOn = false; // v293: club keys live in the step flow (Which club?); the full card keeps its club list for edits
    var club = cqOn ? '<span class="dd ddtxt cqname">' + esc(row.club || 'Club') + '</span>' : green || row.loc === 'holed' ? '<span class="dd ddtxt">Putter</span>' : wOfferFor(row) ? '<span class="dd ddtxt">' + esc(row.club ? ((clubChoices(row.club).filter(function (c) { return c.code === row.club; })[0] || {}).label || row.club) : 'Wedge ↓') + '</span>'
      : '<select class="dd" data-f="club" data-k="' + k + '" aria-label="Shot ' + n + ' club"><option value=""' + (row.club ? '' : ' selected') + '>Club</option>' +
        clubChoices(row.club).map(function (c) { return '<option value="' + esc(c.code) + '"' + (row.club === c.code ? ' selected' : '') + '>' + esc(c.label) + '</option>'; }).join('') + '</select>';
    var plus = fv === 'hazard' ? (nx && (nx.pen || SG.isRetee(nx))) : fv === 'ob' || fv === 'unp' || fv === 'lost';
    // the box shows a short name; the list itself (the phone's picker) shows the +1s. The select sits invisibly over the box.
    var finName = fv === 'in' ? (k === 0 ? 'Ace!' : 'In the hole') : fv ? (FIN_LIST.filter(function (c) { return c[0] === fv; })[0] || [])[1] || fv : 'Pick';
    // v290: the Finished dropdown became finQuickHTML (4 quick buttons + More ▾)
    out += '<div class="sc-flow"><div class="sc-from"><span class="sc-lbl">From</span>' + fromHTML + '</div>' +
      '<div class="sc-mid"><span class="sc-hit">' + (hit || '&nbsp;') + '</span>' + ICON_ARROW + club + '</div>' +
      '<div class="sc-fin"><span class="sc-lbl">Finished</span><b class="sc-lie sc-finv' + (fv ? '' : ' sc-lieq') + '" id="scfinv">' + esc(fv ? finName : '–') + '</b>' + (plus ? '<i class="tpen">+1</i>' : '') + '</div></div>' +
      (cqOn ? clubQuickHTML(h, k, row) : '') + finQuickHTML(k, fv, green); // v290 (Scott): Finished = 4 quick buttons + More ▾ (the rest)
    // the wedge chart picks the club for wedge shots (its own row, as before)
    if (!green && row.loc !== 'holed' && wOfferFor(row)) out += '<div class="sc-sec sc-clubsec">' + ladderRowHTML(h, k, row, n, '', '') + '</div>';
    if (green) out += readPadHTML(h, k, row, ''); // v202: the read of the putt
    // direction under Finished
    if (fin && fin !== 'in' && nx) { var dv = SG.normDir(nx.dir), obx = nx.loc === 'ob', noLong = noLongDir(nx.loc);
      out += '<div class="sc-dirrow">' +
        '<button type="button" class="dirbtn misspill' + (dv ? ' on' : '') + '" data-act="dirpick" data-k="' + (k + 1) + '" data-dir="' + dv + '" id="scdirpick" aria-label="Shot ' + n + ' direction"><span class="mparr">' + (dv ? ARROW[dv] : '➚') + '</span>' + (dv ? SG.DIR_NAME[dv] : (obx ? 'Which side?' : 'Direction')) + '</button>' +
        '<select class="dd sc-dirsel" data-f="dir" data-k="' + (k + 1) + '" aria-label="Shot ' + n + ' direction">' +
        '<option value=""' + (dv ? '' : ' selected') + '>' + (obx ? 'Which side?' : 'Direction') + '</option>' +
        DIR_LIST.filter(function (d) { return !obx || (d !== 'short' && d !== 'long'); }).map(function (d) {
          var offLong = noLong && /^long/.test(d);
          return '<option value="' + d + '"' + (dv === d ? ' selected' : '') + (offLong ? ' disabled' : '') + '>' + ARROW[d] + ' ' + SG.DIR_NAME[d] + '</option>';
        }).join('') + '</select></div>';
      if (nx.loc === 'hazard') { // Drop or Re-tee (only for Hazard)
        var hz = view.hzPend === (k + 1) + ':' + view.hole ? '' : SG.isRetee(nx) ? 'retee' : nx.pen ? 'drop' : 'play';
        out += '<div class="hzpick" id="hzpick" role="group" aria-label="Hazard: drop or re-tee"><span class="hzq">Into the hazard – then?</span>' +
          [['drop', 'Drop', '+1, play from the drop'], ['retee', k === 0 ? 'Re-tee' : 'Replay', '+1, again from the same spot']].map(function (o) {
            return '<button type="button" class="hzopt' + (hz === o[0] ? ' sel' : '') + '" data-act="hz" data-k="' + (k + 1) + '" data-v="' + o[0] + '"><b>' + o[1] + '</b><small>' + o[2] + '</small></button>'; }).join('') +
          '<button type="button" class="hzplay' + (hz === 'play' ? ' sel' : '') + '" data-act="hz" data-k="' + (k + 1) + '" data-v="play">Played it from the hazard (no penalty)</button></div>';
      }
    }
    if (k === 0 && Number(h.par) !== 3 && fin !== 'in') out += '<label class="layup sc-layup"><input type="checkbox" data-f="layup" data-k="0"' + (row.layup ? ' checked' : '') + '> Layup <small>(not in strokes gained)</small></label>';
    out += '<div class="sinfo" data-info="' + k + '">' + infoHTML(s) + '</div>';
    if (fin !== 'in') out += '<button class="addshot big" data-act="' + (nx ? 'nextshot' : 'addShot') + '" data-k="' + k + '">' + (k + 1 < rows.length - 1 ? 'Shot ' + (k + 2) + ' ›' : 'Next shot ›') + '</button>';
    if (liveOn()) out += '<button class="big rpbtn frostbtn rpcard" data-act="replay" data-v="' + view.hole + '" id="rpcard">▶ Hole replay</button>'; // v188: under Next shot
    if (view.menu === k) out += '<div class="rowmenu">' + (k > 0 ? '<button data-act="insBefore" data-k="' + k + '">Insert shot above</button>' : '') +
        '<button data-act="insAfter" data-k="' + k + '">Insert shot below</button>' + (k > 0 ? '<button class="del" data-act="del" data-k="' + k + '" aria-label="Delete shot ' + n + '">Delete shot ' + n + '</button>' : '') + '<button data-act="menu" data-k="' + k + '">Close</button></div>'; // v180: delete lives in ⋯
    return out + '</div>';
  }
  // "Finished" chip: writes the NEXT row (its lie), adding it when this is the last shot; "In the hole" holes this shot out.
  // v180: Unplayable = a drop +1; Lost ball = stroke and distance, like OB. v290: shared by the quick-pick buttons and the More ▾ list.
  // v290 (Scott): one tap for the usual finishes. Off the green: Fairway · Rough · Green · Bunker; on the green: In the hole · Green · Rough · Bunker.
  // More ▾ (the phone's picker) has the rest – deep rough, trees, the +1s, in the hole – and shows the pick when it's one of those.
  var FINQ = [['fairway', 'Fairway'], ['rough', 'Rough'], ['green', 'Green'], ['bunker', 'Bunker']], FINQ_GREEN = [['in', 'In the hole'], ['green', 'Green'], ['rough', 'Rough'], ['bunker', 'Bunker']];
  function finQuickHTML(k, fv, green) {
    var Q = green ? FINQ_GREEN : FINQ, isQ = Q.some(function (q) { return q[0] === fv; }), rest = FIN_LIST.concat([['in', k === 0 ? 'In the hole (ace!)' : 'In the hole']]).filter(function (c) { return !Q.some(function (q) { return q[0] === c[0]; }); });
    var more = fv && !isQ ? ((rest.filter(function (c) { return c[0] === fv; })[0] || [])[1] || fv) : 'More';
    if (fv === 'in' && !isQ) more = k === 0 ? 'Ace!' : 'In the hole';
    return '<div class="finq' + (green ? ' finqg' : '') + '" id="finq" role="group" aria-label="Where shot ' + (k + 1) + ' finished">' + Q.map(function (q) { var on = fv === q[0];
      return '<button type="button" class="finqb' + (on ? ' on' : '') + '" data-act="finq" data-k="' + k + '" data-v="' + q[0] + '" aria-pressed="' + on + '">' + q[1] + '</button>'; }).join('') +
      '<span class="ddwrap finqmore' + (fv && !isQ ? ' on' : '') + '"><span class="finqb finqmb" aria-hidden="true">' + esc(more) + ' <i>▾</i></span><select class="ddover sc-finsel" data-f="fin" data-k="' + k + '" aria-label="Where shot ' + (k + 1) + ' finished – more">' +
      '<option value=""' + (fv && !isQ ? '' : ' selected') + ' disabled>More…</option>' + rest.map(function (c) { return '<option value="' + c[0] + '"' + (fv === c[0] ? ' selected' : '') + '>' + c[1] + (c[2] ? '  +1' : '') + '</option>'; }).join('') + '</select></span></div>';
  }
  function chooseFinish(h, k, fvv) {
    if (fvv === 'unp') { setFinish(h, k, h.rows[k + 1] && FIN_LIST.some(function (c) { return !c[2] && c[0] === h.rows[k + 1].loc; }) ? h.rows[k + 1].loc : 'rough'); var nu = h.rows[k + 1]; if (nu) { nu.pen = true; delete nu.lost; if (!FIN_LIST.some(function (c) { return !c[2] && c[0] === nu.loc; })) nu.loc = ''; save(); render(); } return; } // keeps a lie already picked (where it was dropped)
    if (fvv === 'lost') { setFinish(h, k, 'ob'); var nl = h.rows[k + 1]; if (nl) { nl.lost = true; save(); render(); } return; }
    var nb = h.rows[k + 1]; if (nb) { delete nb.lost; if (nb.pen && fvv !== 'hazard') nb.pen = false; }
    setFinish(h, k, fvv);
  }
  function setFinish(h, k, v) {
    var rows = h.rows, cur = rows[k];
    if (v === 'in') {
      if (k === 0) { if (rows.length > 1 && !confirm('An ace? The shots after it will be deleted.')) return; rows.splice(1); cur.loc = 'holedx'; delete cur.layup; view.edk = null; save(); render(); return; }
      view.edk = null; setHoleOut(h, k, true); return; // one tick per hole; asks before deleting shots after it
    }
    if (cur.loc === 'holed') cur.loc = 'green'; if (k === 0 && cur.loc === 'holedx') cur.loc = 'tee'; delete cur.holeOut;
    var nx = rows[k + 1]; if (!nx) { nx = { loc: '', dist: '', dir: '', pen: false }; rows.push(nx); }
    var was = nx.loc;
    if (v === 'green' && was === 'holed') { /* the next putt went in: keep it */ }
    else if (v === 'ob') { nx.loc = 'ob'; nx.dist = ''; nx.pen = false; delete nx.retee; if (nx.dir === 'short' || nx.dir === 'long') nx.dir = ''; }
    else if (v === 'hazard') { if (was !== 'hazard') { nx.loc = 'hazard'; nx.pen = false; delete nx.retee; view.hzPend = (k + 1) + ':' + view.hole; } }
    else { var held = was === 'holed', wasRe = !!nx.retee; nx.loc = v; delete nx.retee; if (held) nx.holeOut = true; if (was === 'ob' || wasRe) { nx.dist = ''; nx.pen = false; } }
    clearLongOnFairway(nx);
    if (was === 'hazard' && v !== 'hazard') { nx.pen = false; view.hzPend = null; }
    view.edk = { h: view.hole, k: k }; view.menu = null; save(); render();
  }
  function infoHTML(s) {
    if (!s) return '';
    var info = s.end.lie === 'holed' ? ' · in the hole!' : s.ob ? ' · went OB' : (s.start.lie === 'green' ? ' · missed' : ' · hit ' + s.hit + ' yd');
    if (s.dir && s.end.lie !== 'holed') info += ' ' + SG.DIR_NAME[s.dir].toLowerCase() + (s.cat === 'approach' && s.end.lie !== 'green' ? ' (missed green)' : '');
    if (s.layup) return CAT_NAME[s.cat] + info + ' · <b>layup – SG not counted</b> <small>(would be ' + fmtSG(s.sgRaw) + ')</small>';
    return CAT_NAME[s.cat] + info + ' · SG <b class="' + sgCls(s.sg) + '">' + fmtSG(s.sg) + '</b>';
  }
  function prevDist(h, k) {
    var d = SG.distOf(h.rows, k);
    return (d == null ? '?' : d) + ' ' + SG.rowUnit(h.rows, k);
  }
  function hintText(h, a) {
    if (!h.par) return 'Pick the par.';
    if (a.complete) return 'All set – tap Finish hole.';
    var n = a.bad != null ? a.bad + 1 : h.rows.length, row = h.rows[n - 1] || {};
    var holed = SG.isHoled(row, n - 1);
    switch (a.problem) {
      case 'dist': return 'Next: shot ' + n + '’s distance to the pin' + (holed ? ' (how far was the shot that went in?)' : '') + '.';
      case 'loc': return 'Next: where shot ' + (n - 1) + ' finished.';
      case 'after': return 'Shot ' + (n - 1) + ' went in – delete the shots after it.';
      case 'last': return 'Not finished: pick where the shot finished, or In the hole.';
    }
    return '';
  }
  // v103 Scorecard: ONE card that scrolls sideways (holes 1-18, then OUT / IN / TOT), sticky row labels on the left.
  // Marks: birdie = circle, eagle or better = double circle, bogey = square, double bogey or worse = double square, par = plain.
  function scoreMark(score, par) {
    var d = score - par; return d <= -2 ? 'eagle' : d === -1 ? 'birdie' : d === 0 ? 'par' : d === 1 ? 'bogey' : 'double';
  }
  var SC_YES = '<svg class="scic yes" viewBox="0 0 16 16" aria-label="yes"><circle cx="8" cy="8" r="6.6"/><path d="M5 8.3l2 2 4-4.3"/></svg>';
  var SC_NO = '<svg class="scic no" viewBox="0 0 16 16" aria-label="no"><circle cx="8" cy="8" r="6.6"/><path d="M3.4 12.6l9.2-9.2"/></svg>';
  // Club on the tee, short: Driver -> DR, 7i -> 7I, 3W, PW, 56 ...
  function scClub(c) { c = String(c || '').trim(); if (!c) return ''; return /^driver$/i.test(c) ? 'DR' : c.toUpperCase().slice(0, 4); }
  function scFt(v) { return v == null ? '' : String(Math.round(v * 10) / 10); }
  // Everything the scorecard shows for one finished hole (null = not finished yet -> blank column).
  function scHole(h, a) {
    if (!a || !a.done) return null;
    var par = Number(h.par) || 0, sh = a.shots, cat = { tee: null, approach: null, short: null, bunker: null, putting: null };
    sh.forEach(function (x) { cat[x.cat] = (cat[x.cat] || 0) + x.sg; });
    var putts = sh.filter(function (x) { return x.start.lie === 'green'; }), t0 = sh[0];
    var lastP = putts.length && putts[putts.length - 1].end.lie === 'holed' ? putts[putts.length - 1] : null;
    // up and down: missed the green in regulation, then a short-game shot (off the green, within 30 yd) – made if holed in 2 or fewer from there
    var k = -1; if (!a.gir) for (var j = 0; j < sh.length; j++) if (sh[j].cat === 'short' || sh[j].cat === 'bunker') { k = j; break; } // v157: bunker shots count for up & down / sandies
    var ud = null, sandy = null;
    if (k >= 0) {
      var left = sh.slice(k).reduce(function (t, x) { return t + 1 + x.penStrokes; }, 0);
      ud = left <= 2; if (sh[k].start.lie === 'sand') sandy = ud;
    }
    // recovery: a shot (not the last) finished in trouble – trees, a hazard / penalty area, a penalty or OB – made if you still scored par or better
    var trouble = sh.some(function (x, i) { return i < sh.length - 1 && (x.penStrokes > 0 || x.ob || x.end.lie === 'recovery' || x.end.lie === 'hazard'); });
    return {
      strokes: a.strokes, mark: scoreMark(a.strokes, par), sg: a.sg, cat: cat, putts: a.putts, gir: a.gir,
      club: t0 ? scClub(t0.club) : '', fir: par >= 4 ? a.fairway : null,
      drive: par >= 4 && t0 && !t0.ob && !t0.penStrokes && t0.hit != null && t0.hit > 0 ? t0.hit : null,
      p1: putts.length ? putts[0].start.dist : null, pl: lastP ? lastP.start.dist : null,
      ud: ud, sandy: sandy, rec: trouble ? a.strokes <= par : null
    };
  }
  // v109: the scorecard numbers come from ONE function (scorecardData). The screen card (scorecardHTML) and the PDF scorecard page both draw from it.
  // Each cell: { t: plain text, k: kind ('n' number/text, 'mark' score with shape, 'sg' strokes gained, 'yn' yes/no, 'dash' not a par 4/5, '' blank), ... }
  function scorecardData(r, S) {
    var n = r.holes.length, idx = r.holes.map(function (h, i) { return i; });
    var H = idx.map(function (i) { var d = scHole(r.holes[i], S.holes[i]); if (d && S.holes[i] && S.holes[i].off) d.off = true; return d; });
    var groups = [['OUT', 'out', idx.filter(function (i) { return i < 9; })]];
    if (n > 9) groups.push(['IN', 'in', idx.filter(function (i) { return i >= 9; })]);
    groups.push(['TOT', 'tot', idx]);
    var sum = function (a) { return a.reduce(function (t, x) { return t + x; }, 0); };
    var N = function (v) { return v === '' || v == null ? { t: '', k: '' } : { t: String(v), k: 'n' }; };
    var YN = function (v) { return v === true ? { t: 'Y', k: 'yn', b: true } : v === false ? { t: 'N', k: 'yn', b: false } : { t: '', k: '' }; };
    var frac = function (L, f) { var k = L.filter(function (x) { return f(x) != null; }); return N(k.length ? k.filter(function (x) { return f(x); }).length + '/' + k.length : ''); };
    var avg = function (L, f) { var v = L.map(f).filter(function (x) { return x != null; }); return v.length ? String(Math.round(sum(v) / v.length * 10) / 10) : ''; };
    var rows = [], gname = '', R = function (lbl, cls, f, t) {
      rows.push({ lbl: lbl, cls: cls, grp: gname, cells: idx.map(function (i) { return f(i, H[i]); }),
        sums: groups.map(function (g) { return t(g[2].map(function (i) { return H[i]; }).filter(Boolean), g[2], g); }) });
    };
    gname = 'score';
    R('Hole', 'shole', function (i) { return N(i + 1); }, function (L, I, g) { return N(g[0]); });
    R('Par', 'spar', function (i) { return N(Number(r.holes[i].par) || ''); }, function (L, I) { return N(sum(I.map(function (i) { return Number(r.holes[i].par) || 0; }))); });
    R('Length', 'syds', function (i) { return N(SG.holeYards(r.holes[i]) || ''); }, function (L, I) { return N(sum(I.map(function (i) { return SG.holeYards(r.holes[i]) || 0; })) || ''); });
    R('Score', 'sscore', function (i, d) { return d ? { t: String(d.strokes), k: 'mark', mark: d.mark } : { t: '', k: '', blank: true }; },
      function (L) { return N(L.length ? sum(L.map(function (d) { return d.strokes; })) : ''); });
    gname = 'sg';
    var sgRow = function (lbl, cls, get) {
      R(lbl, 'ssg ' + cls, function (i, d) { var v = d && !d.off ? get(d) : null; return d && d.off ? { t: '–', k: 'dash' } : v == null ? N('') : { t: fmtSG(v), k: 'sg', v: v }; },
        function (L) { var v = L.filter(function (d) { return !d.off; }).map(get).filter(function (x) { return x != null; }); if (!v.length) return N(''); var s = sum(v); return { t: fmtSG(s), k: 'sg', v: s, big: true }; });
    };
    sgRow('Tot', 'sgtot', function (d) { return d.sg; }); sgRow('OTT', 'sgott', function (d) { return d.cat.tee; });
    sgRow('APP', 'sgapp', function (d) { return d.cat.approach; }); sgRow('ARG', 'sgarg', function (d) { return d.cat.short; });
    sgRow('BNK', 'sgbnk', function (d) { return d.cat.bunker; });
    sgRow('Putt', 'sgputt', function (d) { return d.cat.putting; });
    gname = 'stats';
    R('Putts', 'sputts', function (i, d) { return N(d ? d.putts : ''); }, function (L) { return N(L.length ? sum(L.map(function (d) { return d.putts; })) : ''); });
    R('GIR', 'sgir', function (i, d) { return d ? YN(d.gir) : N(''); }, function (L) { return frac(L, function (d) { return d.gir; }); });
    R('Club', 'sclub', function (i, d) { return d && d.club ? { t: d.club, k: 'n', txt: true } : N(''); }, function () { return N(''); });
    R('FIR', 'sfir', function (i, d) { return d ? (d.fir == null ? { t: '–', k: 'dash' } : YN(d.fir)) : N(''); }, function (L) { return frac(L, function (d) { return d.fir; }); });
    R('Drive dist', 'sdrive', function (i, d) { return N(d && d.drive != null ? d.drive : ''); }, function (L) { var v = avg(L, function (d) { return d.drive; }); return N(v === '' ? '' : Math.round(+v)); });
    R('1st putt', 'sp1', function (i, d) { return N(d ? scFt(d.p1) : ''); }, function (L) { return N(avg(L, function (d) { return d.p1; })); });
    R('Last putt', 'spl', function (i, d) { return N(d ? scFt(d.pl) : ''); }, function (L) { return N(avg(L, function (d) { return d.pl; })); });
    R('Up & down', 'sud', function (i, d) { return d ? YN(d.ud) : N(''); }, function (L) { return frac(L, function (d) { return d.ud; }); });
    R('Sandies', 'ssand', function (i, d) { return d ? YN(d.sandy) : N(''); }, function (L) { return frac(L, function (d) { return d.sandy; }); });
    R('Recovery', 'srec', function (i, d) { return d ? YN(d.rec) : N(''); }, function (L) { return frac(L, function (d) { return d.rec; }); });
    // v254 (Scott): tap ✓ / ✗ to leave a blow-up hole out of stats (its score still counts in the round)
    gname = 'incl';
    R('In stats', 'sincl', function (i, d) { return d ? { t: d.off ? '✗' : '✓', k: 'inc', off: !!d.off } : N(''); },
      function (L) { var on = L.filter(function (d) { return !d.off; }).length; return N(L.length ? on + '/' + L.length : ''); });
    return { n: n, idx: idx, groups: groups, rows: rows };
  }
  // the plain-text grid (row label, 18 holes, OUT / IN / TOT) – what both the screen and the PDF show
  function scorecardGrid(D) { return D.rows.map(function (row) { return [row.lbl].concat(row.cells.map(function (c) { return c.t; }), row.sums.map(function (c) { return c.t; })); }); }
  function scorecardHTML(r, S) {
    var D = scorecardData(r, S), n = D.n, idx = D.idx, groups = D.groups;
    var tint = function (v, big) {
      if (v == null || Math.abs(v) < 0.005) return '';
      var al = (0.1 + 0.45 * Math.min(Math.abs(v) / (big ? 4 : 1.5), 1)).toFixed(2);
      return ' style="background:rgba(' + (v > 0 ? '52,160,90,' : '214,80,70,') + al + ')"';
    };
    var inner = function (c) {
      return c.k === 'mark' ? '<span class="mk mk-' + c.mark + '" data-mark="' + c.mark + '">' + c.t + '</span>' : c.k === 'yn' ? (c.b ? SC_YES : SC_NO) :
        c.k === 'dash' ? '<span class="scdash">–</span>' : c.k === 'inc' ? '<span class="scinc' + (c.off ? ' off' : '') + '">' + (c.off ? '✗' : '✓') + '</span>' : esc(c.t);
    };
    var cell = function (i, c, row) {
      var cls = (row.cls === 'sscore' ? (c.k === 'mark' ? 'done' : 'blank') : '') + (i === 8 || i === n - 1 ? ' g9' : '');
      if (c.k === 'inc') return '<td class="' + cls + ' incl"><button class="hc" data-act="nostats" data-i="' + i + '" id="incl' + i + '" aria-pressed="' + !c.off + '" aria-label="Hole ' + (i + 1) + (c.off ? ' left out of stats. Tap to include' : ' in stats. Tap to leave out') + '"' + (CO.view || view.preview ? ' disabled' : '') + '>' + inner(c) + '</button></td>';
      return '<td class="' + cls + '"' + (c.k === 'sg' ? tint(c.v) : '') + '><button class="hc" data-act="goHole" data-i="' + i + '" aria-label="Hole ' + (i + 1) + '">' + inner(c) + '</button></td>';
    };
    var t = '<table class="scard sc1" id="scorecard"><tbody>', gname = '';
    D.rows.forEach(function (row) {
      if (row.grp !== gname) { if (gname) t += '<tr class="scgap" aria-hidden="true"><th></th><td colspan="' + (n + groups.length) + '"></td></tr>'; gname = row.grp; }
      t += '<tr class="' + row.cls + ' g-' + gname + '"><th scope="row">' + row.lbl + '</th>';
      idx.forEach(function (i) { t += cell(i, row.cells[i], row); });
      groups.forEach(function (g, k) { var c = row.sums[k]; t += '<td class="sum ' + g[1] + '"' + (c.k === 'sg' ? tint(c.v, true) : '') + '>' + inner(c) + '</td>'; });
      t += '</tr>';
    });
    t += '</tbody></table>';
    return '<div class="label sclabel">Scorecard <span>· tap a hole to edit · swipe for more</span></div>' +
      '<div class="sc1card" id="sccard"><div class="scscroll" id="scscroll">' + t + '</div></div>' +
      '<div class="legend sclegend" id="card-legend"><span><span class="mk mk-eagle"></span>Eagle or better</span><span><span class="mk mk-birdie"></span>Birdie</span><span><span class="mk mk-par lgpar">–</span>Par (no mark)</span>' +
      '<span><span class="mk mk-bogey"></span>Bogey</span><span><span class="mk mk-double"></span>Double bogey or worse</span><span><span class="scinc">✓</span>In stats – tap to leave a hole out</span></div>';
  }
  // v96 Round stats top box: Score · To par · Yards · Putts (was the big score + the TOTAL row under the scorecard)
  function rsTopHTML(r, S) {
    var sum = function (a) { return a.reduce(function (x, y) { return x + y; }, 0); };
    var done = r.holes.map(function (h, i) { return i; }).filter(function (i) { return S.holes[i].done; });
    var tYds = sum(r.holes.map(function (h) { return SG.holeYards(h) || 0; }));
    var tScore = sum(done.map(function (i) { return S.holes[i].strokes; })), tPutts = sum(done.map(function (i) { return S.holes[i].putts; }));
    var parDone = sum(done.map(function (i) { return Number(r.holes[i].par) || 0; })), n = done.length, all = n && n === r.holes.length;
    return '<table class="rstop" id="rs-top"><tr><th>Score</th><th>To par</th><th>Yards</th><th>Putts</th></tr>' +
      '<tr><td class="big" id="rs-score">' + (n ? tScore : '–') + (n && !all ? '<small id="rs-thru">thru ' + n + '</small>' : '') + '</td><td class="big" id="rs-topar">' + (n ? toPar(tScore - parDone) : '–') +
      '</td><td id="rs-yds">' + (tYds || '–') + '</td><td id="rs-putts">' + (n ? tPutts : '–') + '</td></tr></table>' +
      (S.offHoles && S.offHoles.length ? '<p class="rsoff" id="rsoff">Stats leave out hole' + (S.offHoles.length > 1 ? 's ' : ' ') + S.offHoles.join(', ') + ' · the score counts</p>' : '');
  }
  // ---------- v140 Round takeaway (insights.js) ----------
  // The golfer's other finished rounds played before this one, newest first: what was known about their game then.
  function takeawayHistory(r) {
    var who = r.player || playerName(), when = String(r.date || '');
    return savedRounds().filter(function (x) { return x.id !== r.id && samePlayer(x.player || playerName(), who) && String(x.date || '') <= when; })
      .sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
  }
  // v163 (Scott): the Stats page's "Where putting strokes go" – strokes gained by first-putt distance – small, for the round's putting tile
  function tkPuttBrk(r) {
    var p = statsRound(r), rows = SG.FP_BANDS.map(function (b) { return { name: b.name, v: p.b.putt[b.id].sg, n: p.b.putt[b.id].n }; });
    if (!rows.some(function (x) { return x.n; })) return '';
    var mx = Math.max.apply(null, rows.map(function (x) { return Math.abs(x.v || 0); }).concat([0.01])), rh = 17, L = 44, R = 32, bw = 140 - L - R, H = rows.length * rh + 2;
    return '<svg class="tkpic tkbrk" id="tkbrk" viewBox="0 0 140 ' + H + '" role="img" aria-label="' + esc('Putting strokes by first-putt distance: ' + rows.map(function (x) { return x.name + ' ' + fmtSG(x.v); }).join(', ')) + '">' +
      rows.map(function (x, i) { var y = i * rh, w = Math.max(x.v ? 2 : 0, Math.round(Math.abs(x.v) / mx * bw));
        return '<g class="tkbrow" data-k="' + esc(x.name) + '"><text class="tkl tkbn" text-anchor="start" x="0" y="' + (y + 11) + '">' + esc(x.name.replace('Under ', '<').replace('Over ', '>')) + '</text><rect x="' + L + '" y="' + (y + 4) + '" width="' + bw + '" height="9" rx="4.5" fill="rgba(120,140,160,.2)"/>' +
          '<rect x="' + L + '" y="' + (y + 4) + '" width="' + w + '" height="9" rx="4.5" fill="' + (x.v < 0 ? '#c9604f' : '#3f9a5f') + '"/><text class="tkl tkbv" x="139" y="' + (y + 11) + '" text-anchor="end">' + fmtSG(x.v) + '</text></g>'; }).join('') + '</svg>';
  }
  function tkPic(p) {
    if (!p) return '';
    var svg = function (body, label) { return '<svg class="tkpic" viewBox="0 0 140 70" role="img" aria-label="' + esc(label) + '">' + body + '</svg>'; };
    var dots = function (n, cx, cy, col) { var o = ''; for (var i = 0; i < Math.min(n, 8); i++) o += '<circle cx="' + (cx + (i % 4 - 1.5) * 9) + '" cy="' + (cy + Math.floor(i / 4) * 9) + '" r="3.6" fill="' + col + '"/>'; return o; };
    if (p.kind === 'tee') { // v151: fairway shows "7/14" and any miss with no side gets its own line, so the picture adds up
      var ns = p.noSide ? (p.noSide === p.noSideOB ? p.noSide + ' OB' : p.noSide === p.noSidePen ? p.noSide + ' penalty' + (p.noSide === 1 ? '' : 's') : p.noSide + ' miss' + (p.noSide === 1 ? '' : 'es')) + ' · no left/right' : '';
      var tsv = '<svg class="tkpic" viewBox="0 0 140 ' + (ns ? 82 : 70) + '" role="img" aria-label="' + esc('Tee shots: ' + p.left + ' left, ' + p.fw + ' of ' + p.of + ' fairways, ' + p.right + ' right' + (ns ? ', ' + ns : '')) + '">';
      return tsv + '<rect x="44" y="6" width="52" height="52" rx="20" fill="rgba(31,157,85,.16)"/>' +
        '<text x="70" y="39" class="tkn tks" fill="#1f7a44">' + p.fw + '/' + p.of + '</text><text x="20" y="39" class="tkn" fill="' + (p.left > p.right ? '#c0442f' : '#3f5a48') + '">' + p.left + '</text>' +
        '<text x="120" y="39" class="tkn" fill="' + (p.right > p.left ? '#c0442f' : '#3f5a48') + '">' + p.right + '</text><text x="70" y="68" class="tkl">left · fairway · right</text>' +
        (ns ? '<text x="70" y="80" class="tkl" fill="#c0442f" style="fill:#c0442f">' + ns + '</text>' : '') + '</svg>';
    }
    if (p.kind === 'approach') return svg('<ellipse cx="70" cy="30" rx="26" ry="15" fill="rgba(31,157,85,.16)"/><text x="70" y="35" class="tkn tks" fill="#1f7a44">' + p.gir + '/' + p.of + '</text>' +
      '<text x="70" y="9" class="tkm">' + p.long + ' long</text><text x="70" y="57" class="tkm">' + p.short + ' short</text><text x="21" y="34" class="tkm">' + p.left + ' left</text><text x="119" y="34" class="tkm">' + p.right + ' right</text>' +
      '<text x="70" y="69" class="tkl">greens hit · misses</text>', 'Greens ' + p.gir + ' of ' + p.of + '; misses ' + p.short + ' short, ' + p.long + ' long, ' + p.left + ' left, ' + p.right + ' right');
    if (p.kind === 'bars') { var bs = p.short || 'Avg', x0 = bs.length > 4 ? 50 : 38, mx = Math.max(p.yours, p.par, 1), w = function (v) { return Math.max(4, Math.round((122 - x0) * v / mx)); };
      return svg('<text x="0" y="20" class="tkm tkla">You</text><rect x="' + x0 + '" y="11" width="' + w(p.yours) + '" height="12" rx="6" fill="' + (p.yours > p.par + 3 ? '#e2705c' : '#2f9a5c') + '"/>' +
        '<text x="0" y="46" class="tkm tkla tkbl">' + esc(bs) + '</text><rect x="' + x0 + '" y="37" width="' + w(p.par) + '" height="12" rx="6" fill="#8fbf9f"/>' +
        '<text x="' + (x0 + 4 + w(p.yours)) + '" y="21" class="tkm tkla">' + Math.round(p.yours) + ' ft</text><text x="' + (x0 + 4 + w(p.par)) + '" y="47" class="tkm tkla">' + Math.round(p.par) + ' ft</text>' +
        '<text x="70" y="68" class="tkl">left from the hole</text>', 'Chips left ' + Math.round(p.yours) + ' ft on average, ' + p.label + ' ' + Math.round(p.par) + ' ft'); }
    if (p.kind === 'putts') return svg('<circle cx="70" cy="26" r="4" fill="#17301f"/><line x1="70" y1="26" x2="70" y2="2" stroke="rgba(23,48,31,.25)" stroke-dasharray="3 3"/>' +
      dots(p.long, 70, 10, '#c8962e') + dots(p.short, 70, 40, '#e2705c') + '<text x="70" y="68" class="tkl">' + p.short + ' short · ' + p.long + ' long</text>', 'Missed putts: ' + p.short + ' short, ' + p.long + ' long');
    if (p.kind === 'counts') return svg('<text x="40" y="36" class="tkn" fill="#1f7a44">' + p.one + '</text><text x="100" y="36" class="tkn" fill="' + (p.three ? '#c0442f' : '#3f5a48') + '">' + p.three + '</text>' +
      '<text x="40" y="56" class="tkl">1-putts</text><text x="100" y="56" class="tkl">3-putts</text>', p.one + ' one-putts, ' + p.three + ' three-putts');
    return '';
  }
  // v256 (Scott): "how the numbers add up" – benchmark's expected score -> your score -> strokes gained, area by area.
  // Strokes gained telescopes: expected - strokes = the areas' SG + layup tee shots (their SG is left out of Off the tee).
  function tkBridgeHTML(r) {
    var bl = blOf(r), S; try { S = SG.summarize(r, bl); } catch (e) { return ''; }
    if (!S.statHoles || !S.expTotal) return '';
    var name = SG.baseline(bl).name, f1 = function (v) { return (Math.round(v * 10) / 10).toFixed(1); }, statPar = 0, statStr = 0;
    S.holes.forEach(function (a, i) { var h = r.holes[i]; if (a.off || a.scoreOnly || !a.done || !a.shots.length) return; statPar += Number(h.par) || 0; statStr += a.strokes; });
    var lost = S.expTotal - statStr, tp = statStr - statPar;
    var parts = ['tee', 'approach', 'short', 'bunker', 'putting'].filter(function (c) { return S.cats[c].n; }).map(function (c) {
      return '<span>' + (c === 'short' ? 'Around the green' : CAT_NAME[c]) + ' <b class="' + sgCls(S.cats[c].sg) + '">' + fmtSG(S.cats[c].sg) + '</b></span>'; });
    if (Math.abs(S.layupSG) >= 0.005) parts.push('<span>Layup tee shots (not in Off the tee) <b class="' + sgCls(S.layupSG) + '">' + fmtSG(S.layupSG) + '</b></span>');
    var off = S.offHoles.length ? ' Holes left out of stats (' + S.offHoles.join(', ') + ') are not counted here.' : '';
    return '<div class="tkbridge frost" id="tkbridge"><span class="tkth">How the strokes gained add up</span>' +
      '<p id="tkbridgelede">Strokes gained compares you with a ' + esc(name) + ' player from the same spots, not with par. From these tees that player averages <b>' + f1(S.expTotal) + '</b>. You took <b>' + statStr + '</b> (' + (tp === 0 ? 'even par' : (tp > 0 ? '+' : '') + tp + ' vs par ' + statPar) + '), so you ' + (lost < 0 ? 'lost' : 'gained') + ' <b class="' + sgCls(lost) + '">' + f1(Math.abs(lost)) + '</b> strokes:' + off + '</p>' +
      '<div class="tkbparts" id="tkbparts">' + parts.join('') + '<span class="tkbtot">Total <b class="' + sgCls(lost) + '">' + fmtSG(lost) + '</b></span></div></div>';
  }
  function takeawayHTML(r, knowOnly) {
    var T; try { T = INSIGHTS.build(r, takeawayHistory(r), SG, { baselineName: SG.baseline(blOf(r)).name }); } catch (e) { return ''; }
    var P = T.progress, open = !!view.tkKnow;
    var bars = INSIGHTS.AREAS.map(function (a) { var p = P[a.k];
      return '<span class="tkb' + (p.ready ? ' ready' : '') + '" data-area="' + a.k + '"><em>' + a.short + '</em><i><u style="width:' + Math.round(p.frac * 100) + '%"></u></i></span>'; }).join('');
    var rows = open ? '<div class="tkrows" id="tkrows">' + INSIGHTS.AREAS.map(function (a) { var p = P[a.k];
      return '<div><span>' + a.name + '</span><b' + (p.ready ? ' class="ok"' : '') + '>' + (p.ready ? 'Ready ✓' : p.n + ' of ' + p.need + ' ' + p.unit + (p.roundsLeft ? ' · about ' + p.roundsLeft + ' more round' + (p.roundsLeft === 1 ? '' : 's') : '')) + '</b></div>'; }).join('') +
      '<p>Suggestions compare each area with <b>your</b> normal once it has enough shots from your rounds (last ' + INSIGHTS.NORM_ROUNDS + '). Until then they compare with the ' + esc(T.baselineName || SG.baseline(blOf(r)).name) + ' average.</p></div>' : '';
    // v190 (Scott): the "How well Strokewise knows your game" strip lives at the bottom of Round stats (takeawayHTML(r, true)) – the takeaway leads
    var strip = '<button class="tkstrip frost" id="tkstrip" data-act="tkknow" aria-expanded="' + open + '">' +
      '<span class="tkst-h"><span>How well Strokewise knows your game</span><b id="tkready">' + P.readyCount + '/' + INSIGHTS.AREAS.length + ' ready</b></span><span class="tkbars">' + bars + '</span></button>' + rows;
    if (knowOnly) return '<section class="takeaway tkknowsec" id="tkknowsec">' + strip + '</section>';
    var out = '<section class="takeaway" id="takeaway">';
    if (!T.ok) return out + '<p class="tknote frost">' + esc(T.reason) + '</p></section>';
    out += '<div class="tkhead frost"><span class="tkeye">Round takeaway</span><h3 id="tkheadline">' + esc(T.headline) + '</h3>' + (T.lede ? '<p id="tklede">' + esc(T.lede) + '</p>' : '') + '</div>';
    var F = T.focus;
    if (F) out += '<div class="tkfocus" id="tkfocus"><span class="tktag">Work on next</span><h3>' + esc(F.title) + '</h3><p>' + esc(F.text) + '</p>' +
      '<p class="tkbasis' + (F.basis.mine ? ' mine' : '') + '" id="tkbasis">' + (F.basis.mine ? '✓ ' : '') + esc(F.basis.text) + '</p>' +
      '<p class="tkdrill"><b>Try:</b> ' + esc(F.drill) + '</p>' + (function () { var x = MYGAME.drillFocus(F); // v143 Log this drill → practice log, filled in
        return x ? '<button class="prdrill" id="prdrill" data-act="prdrill" data-v="' + esc(x.spoke + '|' + x.focus) + '" data-who="' + esc(r.player || playerName()) + '">⏱ Log this drill · ' + esc(x.focus) + '</button>' : ''; })() + '</div>';
    out += '<div class="tktiles" id="tktiles">' + T.tiles.map(function (t) {
      return '<div class="tktile frost" data-area="' + t.k + '"><span class="tkth">' + esc(t.name) + '</span><span class="tksg ' + sgCls(t.sg) + '">' + fmtSG(t.sg) + ' SG</span>' +
        (t.norm != null ? '<small class="tkusual">usually ' + fmtSG(t.norm) + '</small>' : '') + (t.k === 'putting' ? tkPuttBrk(r) || tkPic(t.pic) : tkPic(t.pic)) + (t.bars ? tkPic(t.bars) : '') + '<p>' + esc(t.text) + '</p></div>'; }).join('') + '</div>';
    out += tkBridgeHTML(r);
    if (T.good.length) out += '<p class="tkgood frost" id="tkgood"><b>Went well:</b> ' + esc(T.good.join(', ')) + '.</p>';
    return out + '</section>';
  }
  // v287 (Scott): the Tiger 5 on Round stats – how many of the five rules were broken, rule by rule, with the holes (tap one to open it)
  function t5CardHTML(r, S) {
    if (!S.holesDone) return ''; var T = SG.tiger5(r, S);
    var rows = SG.T5_RULES.map(function (x) { var L = T.by[x.id], na = !T.full && (x.id === 'u150' || x.id === 'easy');
      return '<div class="t5row' + (L.length ? ' hit' : '') + '" data-t5="' + x.id + '"><span class="t5n">' + (na ? '–' : L.length) + '</span><span class="t5l">' + esc(x.name) + '</span><span class="t5h">' +
        (na ? '<small>needs shots</small>' : L.map(function (n) { return '<button class="t5hole" data-act="goHole" data-i="' + (n - 1) + '" aria-label="Hole ' + n + '">' + n + '</button>'; }).join('')) + '</span></div>'; }).join('');
    return '<div class="frostcard t5card" id="t5card"><div class="t5head"><div><span class="label">Tiger 5</span><small>' + (T.n === 0 ? 'Clean card – none broken' : 'Mistakes to keep off the card') + '</small></div><b id="t5n" class="' + (T.n ? '' : 'zero') + '">' + T.n + '</b></div>' + rows +
      '<p class="t5note">One bad score per hole (double beats par-5 bogey beats bogey inside 150, penalties or not); a 3-putt or blown easy save adds on top. Easy save = the shot for par from ' + SG.T5_EASY_YD + ' yd or less (fairway, fringe or light rough) after a missed green. Tap a hole to open it.</p></div>';
  }
  // v96 Quick view: Fairways / GIR / Putts with the strokes gained of their category (Off the tee / Approach / Putting)
  function quickViewHTML(S) {
    var pct = function (a, b) { return b ? Math.round(a / b * 100) + '%' : '–'; };
    var q = function (id, lbl, val, sub, cat) { var c = S.cats[cat];
      return '<div class="qv" data-q="' + id + '"><span class="qvl">' + lbl + '</span><b>' + val + '</b><small>' + sub + '</small>' +
        '<em class="qvsg ' + (c.n ? sgCls(c.sg) : '') + '" title="Strokes gained – ' + CAT_NAME[cat] + '">' + (c.n ? fmtSG(c.sg) : '–') + ' <i>SG</i></em></div>'; };
    return '<div class="label qvhead">Quick view</div><div class="quickview" id="quickview">' +
      q('fw', 'Fairways', pct(S.fwHit, S.fwTotal), S.fwHit + ' / ' + S.fwTotal + ' hit', 'tee') +
      q('gir', 'GIR', pct(S.gir, S.girHoles), S.gir + ' / ' + S.girHoles + ' greens', 'approach') +
      q('putts', 'Putts', S.holesDone ? S.putts : '–', S.holesDone ? (S.putts / S.holesDone).toFixed(1) + ' per hole' : 'no holes yet', 'putting') + '</div>';
  }
  // v96 detailed stat tiles: one collapsible row each (collapsed by default; the headline number stays in the header)
  function stx(id, label, val, body) {
    // v191 (Scott): a row with a map opens it in one tap (its tile only said "tap for map"); rows without a map still expand
    var mm = /data-act="map" data-v="([a-z]+)"/.exec(body || '');
    if (mm) return '<div class="stx stxgo" data-stx="' + id + '"><button class="stxh" data-act="map" data-v="' + mm[1] + '" aria-label="' + esc(label.replace(/&gt;/g, '>')) + ' – open the map"><span>' + label + '</span><b>' + val + '</b><i class="stxgo-c" aria-hidden="true">›</i></button></div>';
    var open = !!(view.stx && view.stx[id]);
    return '<div class="stx' + (open ? ' open' : '') + '" data-stx="' + id + '"><button class="stxh" data-act="stx" data-v="' + id + '" aria-expanded="' + open + '"><span>' + label + '</span><b>' + val + '</b><i class="stxc" aria-hidden="true"></i></button>' +
      (open ? '<div class="stxb">' + body + '</div>' : '') + '</div>';
  }
  // v111: the putt rows drop "made" / "inside 3 ft" so the row fits on one line at 390px – the opened tile still says it ("4/7 made", "82% inside 3 ft")
  function stxPct(n, d) { return d > 0 ? '<em class="stxp"> (' + Math.round(100 * n / d) + '%)</em>' : ''; } // v111: whole percent next to a fraction (no percent when nothing to count); v112: in brackets, same colour as the number
  function statTilesHTML(S) {
    var PM = SG.pmissList(S.puttList), PMk = PM.filter(function (p) { return p.made; }).length, LG = SG.lagStats(S.puttList);
    var PX = SG.proxStats(S.proxList.filter(function (m) { return SG.inBucket('all', m.from); })), nc = {}; clubShots(false).forEach(function (x) { nc[x.club] = 1; }); nc = Object.keys(nc).length;
    var note = function (t) { return '<p class="stxn">' + t + '</p>'; };
    return '<div class="stat-grid stxlist" id="stattiles">' +
      stx('fw', 'Fairways hit', S.fwHit + ' / ' + S.fwTotal + stxPct(S.fwHit, S.fwTotal), tile('fw', 'Fairways hit – tap for map', S.fwHit + ' / ' + S.fwTotal)) +
      stx('gir', 'Greens in regulation', S.gir + ' / ' + S.girHoles + stxPct(S.gir, S.girHoles), tile('gir', 'Greens in reg. – tap for map', S.gir + ' / ' + S.girHoles)) +
      stx('miss', 'Approach misses', S.apprMiss.length, tile('miss', 'Approach misses (missed green) – tap for map', S.apprMiss.length, missMini(S.apprMiss))) +
      stx('prox', 'Proximity', PX.n ? fmtFt(PX.avgAllFt) : '–', proxTile(S)) +
      stx('pin', 'Pin location', S.pinHoles.length + ' / ' + S.holesDone, tile('pin', 'Pin location – tap for map', S.pinHoles.length + ' / ' + S.holesDone, '<small class="mini">holes with a pin set</small>')) +
      stx('putt', 'Putts', S.putts, puttTile(S)) +
      stx('pmiss', '1st putts made inside 10 ft', PM.length ? PMk + '/' + PM.length + stxPct(PMk, PM.length) : '–', pmissTile(S)) +
      stx('lag', 'Lag putts (&gt;10 ft)', LG.attempts ? LG.inside + '/' + LG.attempts + stxPct(LG.inside, LG.attempts) : '–', lagTile(LG)) +
      stx('club', 'Club performance', nc ? nc + (nc === 1 ? ' club' : ' clubs') : '–', clubTile()) +
      stx('pen', 'Penalty strokes', S.penalties, stat('Penalty strokes', S.penalties) + note('Penalty strokes added this round (OB, water, unplayable…).')) +
      stx('teelr', 'Tee misses L / R', S.teeLeft + ' / ' + S.teeRight, stat('Tee misses L / R', S.teeLeft + ' / ' + S.teeRight) + note('Par-4 and par-5 tee shots that missed the fairway left / right.')) + '</div>'; // v106: Missed greens L / R and short / long rows removed (data still kept: S.apprLeft/Right/Short/Over)
  }
  // v147: par 3 / 4 / 5 scoring curves on Round stats – the player's other finished rounds in colour, this round dashed
  function roundParCurvesHTML(r, bl, S) {
    if (!S.holesDone) return '';
    var who = r.player || '', cur = localStorage.getItem(CUR);
    var others = savedRounds().filter(function (x) { return x.id !== r.id && x.id !== cur && (x.player || '') === who; }).filter(function (x) {
      var T = SG.summarize(x); return x.holes.length > 0 && T.holesDone === x.holes.length; });
    var me = statsRound(r, bl || ''), n = others.length, D = n
      ? { mode: 'all', shown: [me], all: others.map(function (x) { return statsRound(x, bl || ''); }), flip: true, allTag: 'avg', allName: 'your average' }
      : { mode: 'sel', shown: [me], all: [me] };
    var leg = n ? '<p class="rpclegend" id="rpclegend"><span><i class="rpcsolid"></i>Your average · ' + n + ' other round' + (n === 1 ? '' : 's') + '</span><span><i class="rpcdash"></i>This round</span></p>'
      : '<p class="help muted" id="rpclegend">Finish more rounds to see your average here; this round is shown on its own for now.</p>';
    return '<div id="rpcurves" class="statspage rpcurves"><h3>Scoring by par</h3>' + leg + [3, 4, 5].map(function (par) { return stDist(par, D); }).join('') + '</div>';
  }
  // v163 (Scott): the Stats page's "Where putting strokes go" card for this round, under its strokes gained
  function rsPuttBrkHTML(r) {
    var p = statsRound(r), rows = SG.FP_BANDS.map(function (b) { return { name: b.name, v: p.b.putt[b.id].sg, n: p.b.putt[b.id].n }; });
    if (!rows.some(function (x) { return x.n; })) return '';
    var T = p.sg.putt, mx = Math.max.apply(null, rows.map(function (x) { return Math.abs(x.v || 0); }).concat([0.01])), worst = rows.filter(function (x) { return x.v < -0.005; }).sort(function (a, b) { return a.v - b.v; })[0];
    var W = 358, rh = 28, L = 80, R = 52, bw = W - L - R, H = rows.length * rh + 6;
    var svg = '<svg class="stchart stbrksvg" id="rsptbrkchart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Where putting strokes go">' + rows.map(function (x, i) { var y = 3 + i * rh, w = Math.max(x.v ? 3 : 0, Math.round(Math.abs(x.v || 0) / mx * bw));
      return '<g class="stbrow" data-k="' + esc(x.name) + '"><text class="stbl" x="0" y="' + (y + 17) + '">' + esc(x.name) + '</text><rect class="stbbg" x="' + L + '" y="' + (y + 5) + '" width="' + bw + '" height="14" rx="7"/>' +
        '<rect class="stbbar ' + (x.v < 0 ? 'neg' : 'pos') + '" x="' + L + '" y="' + (y + 5) + '" width="' + w + '" height="14" rx="7"/><text class="stbv" x="' + W + '" y="' + (y + 17) + '" text-anchor="end">' + fmtSG(x.v || 0) + '</text></g>'; }).join('') + '</svg>';
    return '<div class="rspm" id="rspm"><div class="stcard stgraph stbrk" id="st-rsptbrk"><div class="sth"><span>Where putting strokes go</span><span class="stv">Total <em>' + fmtSG(T) + '</em></span></div>' + svg +
      '<p class="stnote">Strokes gained (+) or lost (-) this round, by 1st putt distance. The bars add up to the putting total' + (worst ? '. Biggest leak: ' + esc(worst.name) + ' (' + fmtSG(worst.v) + ').' : '.') + '</p></div></div>';
  }
  // v242: a score-only round's card – score, to par, putts and greens (from the putts), and the scorecard. Tap a hole to change it.
  function soSummaryHTML(r) {
    var S = SG.summarize(r, blOf(r)), n = r.holes.length;
    var o = '<div class="topbar frost"><button class="txt frostbtn" data-act="history" id="sorounds">‹ Rounds</button><div class="title"><b>' + esc(r.course || 'Round') + '</b><span>' + new Date(r.date).toLocaleDateString() + (r.nine || n === 9 ? ' · 9 holes' : '') + '</span></div>' +
      '<button class="txt frostbtn" data-act="goHole" data-i="0" id="soedit">Edit</button></div>';
    o += '<div class="card frost sosum" id="sosum"><div class="sotot"><div><b id="sostrokes">' + (S.holesDone ? S.strokes : '–') + '</b><small>Score</small></div><div><b>' + (S.holesDone ? toPar(S.toPar) : '–') + '</b><small>To par</small></div>' +
      '<div><b>' + (S.puttHoles ? S.putts : '–') + '</b><small>Putts' + (S.puttHoles && S.puttHoles < S.holesDone ? ' (' + S.puttHoles + ' holes)' : '') + '</small></div><div><b>' + (S.girHoles ? S.gir + '/' + S.girHoles : '–') + '</b><small>Greens</small></div></div>';
    var nine = function (a) { var b = Math.min(a + 9, n); if (a >= n) return ''; var pr = 0, sc = 0, pt = 0, ptK = 0;
      var t = '<table class="sotab"><tr><th>Hole</th>'; for (var i = a; i < b; i++) t += '<th>' + (i + 1) + '</th>'; t += '<th>' + (a ? 'In' : 'Out') + '</th></tr><tr><td>Par</td>';
      for (i = a; i < b; i++) { pr += Number(r.holes[i].par) || 4; t += '<td>' + (Number(r.holes[i].par) || 4) + '</td>'; } t += '<td>' + pr + '</td></tr><tr class="sc"><td>Score</td>';
      for (i = a; i < b; i++) { var h = r.holes[i], d = h.finished && h.score > 0 ? h.score - (Number(h.par) || 4) : null; if (d != null) sc += h.score; t += '<td class="' + (d == null ? '' : d < 0 ? 'under' : d > 0 ? 'over' : '') + '"><button data-act="goHole" data-i="' + i + '">' + (d == null ? '·' : h.score) + '</button></td>'; }
      t += '<td>' + (sc || '·') + '</td></tr><tr><td>Putts</td>'; for (i = a; i < b; i++) { var p2 = r.holes[i].putts; if (p2 != null) { pt += p2; ptK++; } t += '<td>' + (p2 == null ? '' : p2) + '</td>'; } return t + '<td>' + (ptK ? pt : '') + '</td></tr></table>'; };
    o += nine(0) + nine(9) + '<p class="help muted">Greens in regulation come from your putts: a green when your score minus putts is at most par − 2.</p></div>';
    return o;
  }
  function summaryHTML() {
    if (round() && round().scoreOnly) return soSummaryHTML(round()); // v242
    var r = round(), bl = blOf(r), S = SG.summarize(r, bl), lv = liveOn(), part = lv ? (view.part || 'stats') : '';
    if (part === 'card') // v188: the scorecard on its own while the round is being entered
      return '<div class="topbar frost rbtop"><div class="title"><b>Scorecard</b><span>' + (r.course ? esc(r.course) + ' · ' : '') + (S.holesDone ? 'Total ' + S.strokes + ' (' + toPar(S.toPar) + ') thru ' + S.holesDone : 'No holes finished yet') + '</span></div></div>' +
        '<div id="sumcardonly">' + scorecardHTML(r, S) + '</div>';
    // v191 (Scott): Edit round on the left (back into the holes); ☰ on the right holds PDF, story picture, strokes gained, round type, Rounds, Home
    var menuBtn = '<button class="frostbtn rsmenubtn" data-act="rsmenu" id="rsmenubtn" aria-label="Menu: PDF report, story picture, strokes gained, round type, Rounds, Home" aria-expanded="' + !!view.rsMenu + '">' + ICON_MENU + '</button>';
    var out = lv ? '<div class="topbar frost rbtop"><div class="title"><b>Round stats</b><span>' + new Date(r.date).toLocaleDateString() + (r.course ? ' · ' + esc(r.course) : '') + '</span></div>' + menuBtn + '</div>' : '<div class="topbar frost">' + '<button class="frostbtn rsroundsbtn" data-act="history" id="rsrounds" aria-label="All rounds"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>' /* v271 (Scott): back to all rounds in one tap */ + '<button class="txt frostbtn" data-act="backHole" id="editround">Edit round</button><div class="title"><b>Round stats</b><span>' +
      new Date(r.date).toLocaleDateString() + (r.course ? ' · ' + esc(r.course) : '') + '</span></div>' + menuBtn + '</div>';
    if (view.rsMenu) out += '<div class="sheet-back rsback" data-act="rsmenu"></div><div class="hsheet glass rsmenu" id="rsmenu" role="menu">' +
      '<button class="sheet-item rsmi" role="menuitem" data-act="pdf" data-at="top" id="rspdftop">' + ICON_DOC + '<span><b>PDF report</b><small>to print or send</small></span></button>' +
      (S.holesDone ? '<button class="sheet-item rsmi" role="menuitem" data-act="story" id="storybtn">' + ICON_STORY + '<span><b>Story picture</b><small>Instagram / TikTok</small></span></button>' : '') +
      '<div class="rsmset">' + bmRowHTML('sumbl', bl, '', 'Changing it recalculates the whole round and is saved with it.') + (part ? '' : playPickHTML('rplay', MYGAME.playOf(r), 'Round type', 'rplay')) + '</div>' +
      (lv ? '' : '<button class="sheet-item" role="menuitem" data-act="history">Rounds</button>') + (lv ? '' : '<button class="sheet-item" role="menuitem" data-act="home">Home</button>') + '</div>';
    if (view.stxRound !== r.id) { view.stx = {}; view.stxRound = r.id; } // tiles start collapsed for each round
    // v165 (Scott): Create PDF report at the top of Round stats – no scrolling to the bottom for it (its share sheet opens right here)
    // v179 (Scott): the PDF report and the story picture side by side at the top, with line icons instead of emoji
    out += '<div class="rsactions" id="rsactions">' + (view.pdfAt === 'top' ? pdfHTML() : '') + (S.holesDone ? storyHTML() : '') + '</div>'; // the PDF / story panels open here (from ☰)
    // v191: the quick view sits right under the score; the benchmark warning (if any) next; then the takeaway
    out += rsTopHTML(r, S) + quickViewHTML(S) + t5CardHTML(r, S) + notMineHTML(bl, r.player || playerName(), 'blmineround') + takeawayHTML(r); // v190: round type is set when the round starts; change it after the round
    if (!part) out += scorecardHTML(r, S) + '<button class="big rpbtn" data-act="replay" data-v="0" id="sumreplay">▶ Hole replay (hole by hole)</button>'; // v188: during a round the scorecard has its own screen
    var B = SG.baseline(bl), main = out; out = '';
    out += '<h2>Strokes gained: <span class="' + sgCls(S.sgTotal) + '" id="sgtotal">' + fmtSG(S.sgTotal) + '</span></h2>' +
      '<div class="blbox"><p class="help muted" id="blnote">Benchmark: average player in ' + esc(B.name) +
      (B.status === 'estimated' ? ' – <b>estimated</b> benchmark (no published table; see About the numbers)' : ' – published PGA Tour data (Broadie)') +
      '. Plus = better, minus = strokes lost. Change it at the top of this page.</p></div>';
    out += '<table><tr><th>Category</th><th class="num">Shots</th><th class="num">SG</th></tr>';
    ['tee', 'approach', 'short', 'bunker', 'putting'].forEach(function (k) {
      var c = S.cats[k];
      out += '<tr><td>' + CAT_NAME[k] + '</td><td class="num">' + c.n + '</td><td class="num ' + sgCls(c.sg) + '">' + fmtSG(c.sg) + '</td></tr>';
    });
    out += '</table>' + rsPuttBrkHTML(r) + compareHTML(r, bl) + '<h3>By distance</h3><table id="bydist"><tr><th>From</th><th class="num">Shots</th><th class="num">SG</th><th class="num">Avg to pin after</th></tr>';
    var groups = [['Approach', SG.APPR_BUCKETS.map(function (b) { return b.id; })], ['Short game', [SG.SHORT_BUCKET]], ['Bunker', [SG.BUNKER_BUCKET]], ['Putting', ['0-5 ft', '5-15 ft', '15-30 ft', '30+ ft']]], pex = 0;
    groups.forEach(function (g) {
      out += '<tr><td colspan="4" style="background:#eee"><b>' + g[0] + '</b></td></tr>';
      g[1].forEach(function (b) {
        var c = S.buckets[b], ap = g[0] === 'Approach'; if (ap) pex += c.proxEx;
        out += '<tr data-bucket="' + b + '"><td>' + b + '</td><td class="num">' + c.n + '</td><td class="num ' + sgCls(c.sg) + '">' + (c.n ? fmtSG(c.sg) : '–') + '</td><td class="num">' +
          (ap ? (c.proxN ? Math.round(c.proxFt) + ' ft' : '–') : '') + '</td></tr>';
      });
    });
    out += '</table><p class="help muted" id="bydistnote">Approach = every shot from more than 30 yd off the green, par-3 tee shots included (par-4/5 tee shots are Off the tee). ' +
      'Short game = off the green from 30 yd and in. Ranges include the lower number (60–100 = 60 to under 100 yd); 30–60 = over 30 up to under 60 yd. ' +
      'Avg to pin after = how far from the hole the ball finished: feet on the green, yards × 3 off it, 0 if holed' +
      (pex ? '; <b>' + pex + '</b> approach shot' + (pex === 1 ? '' : 's') + ' with a penalty or OB left out of that average' : '; shots with a penalty or OB are left out of it') + '.</p>';
    var sgPart = out; out = main + '<h2>Stats</h2>' + statTilesHTML(S) + roundParCurvesHTML(r, bl, S) + takeawayHTML(r, true);
    out += '<button class="primary big" data-act="pdf" data-at="bottom" style="margin-top:16px">📄 Make PDF report</button>' + (view.pdfAt === 'top' ? '' : pdfHTML());
    out += '<button class="big" data-act="csv">Export this round (CSV)</button>';
    out += '<button class="big sendbtn" data-act="sendopen" id="sendround">📤 Send round<small>to another phone – it lands in their Rounds</small></button>';
    out += '<button class="big sendbtn" data-act="mvone" id="chgplayer1">👤 Change player<small>' + (r.player || playerName() ? 'now ' + esc(r.player || playerName()) : 'whose round is this?') + '</small></button>';
    // v191: no "Back to the round" – Edit round at the top does it
    out += '<button class="big danger" data-act="delRound">Delete this round</button>';
    out += '<button class="big" data-act="about">ⓘ About the numbers</button>';
    out += '<div class="sgsec' + (view.sgOpen ? ' open' : '') + '" id="sgsec"><button class="sghead" data-act="sgtoggle" aria-expanded="' + !!view.sgOpen + '" aria-controls="sgbody">' +
      '<span>Strokes gained <span class="' + sgCls(S.sgTotal) + '" id="sghtotal">' + fmtSG(S.sgTotal) + '</span> <small>vs ' + esc(B.name) + '</small></span><span class="chev" aria-hidden="true">' + (view.sgOpen ? '▲' : '▼') + '</span></button>' +
      (view.sgOpen ? '<div id="sgbody">' + sgPart.replace('<h2>Strokes gained:', '<h2 class="sgsub">Total:') : '');
    out += '<p class="help muted">How it works: each shot is compared with how many strokes the chosen group averages to hole out from the same distance and lie. ' +
      'A shot that leaves you better off than average gains strokes. Penalties count against the shot that caused them.</p>';
    if (!view.sgOpen) out = out.replace(/<p class="help muted">How it works:[\s\S]*$/, '');
    out += (view.sgOpen ? '</div>' : '') + '</div>';
    return out;
  }
  function compareHTML(r, bl) {
    var cats = ['tee', 'approach', 'short', 'bunker', 'putting'];
    var out = '<h3>Same round vs every benchmark</h3><p class="help muted">Strokes gained by category. Tap a row to use it.</p>' +
      '<table class="cmp" id="cmp"><tr><th>Benchmark</th><th class="num">Tee</th><th class="num">App</th><th class="num">Short</th><th class="num">Sand</th><th class="num">Putt</th><th class="num">Total</th></tr>';
    SG.BASELINES.forEach(function (b) {
      var S = SG.summarize(r, b.id);
      out += '<tr data-act="setbl" data-v="' + b.id + '" class="' + (b.id === bl ? 'cur' : '') + '"><td>' + esc(b.name) + (b.status === 'estimated' ? '<sup>est</sup>' : '') + '</td>' +
        cats.map(function (c) { return '<td class="num ' + sgCls(S.cats[c].sg) + '">' + fmtSG(S.cats[c].sg) + '</td>'; }).join('') +
        '<td class="num ' + sgCls(S.sgTotal) + '"><b>' + fmtSG(S.sgTotal) + '</b></td></tr>';
    });
    return out + '</table><p class="help muted"><sup>est</sup> = estimated benchmark, see About the numbers.</p>';
  }
  function aboutHTML() {
    var L = function (u, t) { return '<a href="' + u + '" target="_blank" rel="noopener">' + esc(t || u) + '</a>'; };
    var gaps = SG.BASELINES.map(function (b) {
      return '<tr><td>' + esc(b.name) + '</td><td>' + (b.status === 'sourced' ? 'Published' : '<b>Estimated</b>') + '</td><td class="num">' +
        (b.id === 'pga' ? '0' : '−' + b.gap.toFixed(1)) + '</td></tr>'; }).join('');
    return '<div class="topbar"><button class="txt" data-act="aboutBack">‹ Back</button><div class="title"><b>About the numbers</b><span>Where the benchmarks come from</span></div><span></span></div>' +
      '<div class="about">' +
      '<p>Strokes gained compares each shot with how many strokes an average player in the chosen group needs to hole out from the same spot. ' +
      'A shot\'s value = expected strokes before − expected strokes after − 1 (and −1 more for a penalty).</p>' +
      '<p><b>Layup tee shots:</b> a tee shot marked “Layup” is left out of strokes gained entirely – it adds 0 to Off the tee and to the total, and is not counted as a tee shot. The stroke still counts in your score, and the next shot is rated as usual from where the layup finished.</p>' +
      '<h2>PGA Tour – published</h2>' +
      '<p>Off the green (tee, fairway, rough, sand, recovery, 10–600 yd): Mark Broadie, “Assessing Golfer Performance on the PGA TOUR”, Table 9 (ShotLink data 2003–2010, about 8 million shots), ' +
      'published in <i>Interfaces</i> 42(2), 2012. ' + L('https://www.columbia.edu/~mnb2/broadie/Assets/strokes_gained_pga_broadie_20110408.pdf', 'Paper (PDF)') + '.</p>' +
      '<p>Putting (feet): Broadie, <i>Every Shot Counts</i> (2014), Table 3.10, as reproduced by ' +
      L('https://golfingfocus.com/what-percentage-of-putts-do-pros-make-tv-does-not-tell-the-story/', 'Golfing Focus') + ', cross-checked with ' +
      L('https://whygolf.com/pages/strokes-gained-calculator', 'WhyGolf') + '.</p>' +
      '<p class="muted">Small approximations: values between table rows are interpolated; “deep rough” = rough + 0.15; “trees” and played-from-hazard use Broadie\'s “recovery” column; ' +
      'shots under 10 yd use the 10-yd value; par-3 tee shots under 100 yd use the fairway column; putts over 90 ft and shots over 600 yd are extended in a straight line.</p>' +
      '<h2>Other groups – estimated</h2>' +
      '<p><b>No published expected-strokes table exists</b> for the LPGA Tour, D1 college men or women, or scratch men or women. (The LPGA shows strokes-gained stats via KPMG but not the table behind them. ' +
      'Clippd/Scoreboard college rankings use their own data and don\'t publish a table.) So these benchmarks are <b>estimates</b>, built from two published numbers:</p>' +
      '<ol><li><b>Scratch men vs PGA Tour:</b> 5.5 strokes per round behind, split off the tee 2.5, approach 1.5, short game 0.5, putting 1.0. Source: Peter Sanders (ShotByShot), ' +
      L('https://clubhouse.swingu.com/statistics/the-statistical-differences-between-a-scratch-golfer-and-pga-tour-player/', 'SwingU, 8,360 scratch rounds vs 2015 ShotLink') +
      '. This agrees with Lou Stagner\'s finding that the average tour pro is about a +5.4 handicap (' + L('https://golf.com/instruction/pro-golfer-handicap-index-score/', 'Golf.com') + ').</li>' +
      '<li><b>Where the other groups sit:</b> Clippd\'s “Player Quality” ladder (100 = male tour average): D1 college men 95, LPGA Tour 89, D1 college women 87, scratch men 87, scratch women 84. ' +
      L('https://www.clippd.com/insights/post/shot-quality-and-player-quality-clippds-new-performance-metrics', 'Clippd') + '.</li></ol>' +
      '<p><b>Method:</b> we assume each Player Quality point is worth the same number of strokes. Scratch men are 13 points and 5.5 strokes behind the Tour, so 1 point ≈ 0.42 strokes per round. ' +
      'Every group uses the scratch-men split by category. The PGA table is then shifted slightly (more for long shots, a little for putts) so that a typical 18-hole round loses exactly that many strokes in each category.</p>' +
      '<table><tr><th>Benchmark</th><th>Type</th><th class="num">Strokes/round vs Tour</th></tr>' + gaps + '</table>' +
      '<p><b>Caveats</b></p><ul>' +
      '<li>Estimated benchmarks are approximate. Use them to compare rounds with each other, not as exact numbers.</li>' +
      '<li>Player Quality is Clippd\'s own scale. Treating it as linear in strokes is our assumption.</li>' +
      '<li>D1 women and scratch men share the same Clippd score (87), so their benchmarks are identical.</li>' +
      '<li>Women\'s benchmarks use the same distances as men\'s. Real tours play shorter courses (the LPGA plays roughly 700 yd shorter per round), so a given distance is harder for them than this shows.</li>' +
      '<li>The category split for every group comes from scratch men. Other groups may lose strokes in a different mix.</li>' +
      '<li>“Scratch” here means a 0 handicap on a typical course, as in the sources.</li></ul>' +
      '<p class="muted">Researched October 2026.</p></div>' +
      '<button class="big" data-act="aboutBack">‹ Back</button>';
  }
  function tile(id, l, v, extra) {
    return '<button class="stat tile" data-act="map" data-v="' + id + '"><b>' + v + '</b><span>' + l + '</span>' + (extra || '') + '</button>';
  }
  function countDirs(list) {
    var c = { '': 0 }; SG.DIR8.forEach(function (d) { c[d] = 0; });
    list.forEach(function (m) { c[m.dir || '']++; }); return c;
  }
  function missMini(list) {
    if (!list.length) return '';
    var c = countDirs(list), parts = [];
    SG.DIR8.forEach(function (d) { if (c[d]) parts.push(ARROW[d] + c[d]); });
    if (c['']) parts.push('?' + c['']);
    return '<small class="mini">' + parts.join(' ') + '</small>';
  }
  // ---------- maps (full-window overlays) ----------
  function mapData(kind) {
    var list = [], n = 0;
    if (kind === 'pin' || kind === 'prox' || kind === 'putt' || kind === 'pmiss' || kind === 'club') return { list: [], rounds: 0 };
    var src = view.mapScope === 'all' ? savedRounds() : [round()];
    src.forEach(function (r) {
      var S = SG.summarize(r, 'pga'); n++;
      (kind === 'gir' ? S.girMap : kind === 'fw' ? S.teeMap : S.apprMiss).forEach(function (m) { var o = {}; for (var x in m) o[x] = m[x]; o.round = r; list.push(o); });
    });
    return { list: list, rounds: n };
  }
  function pt(cx, cy, r, deg) { var t = deg * Math.PI / 180; return [cx + r * Math.cos(t), cy - r * Math.sin(t)]; }
  function f1(v) { return Math.round(v * 10) / 10; }
  var LIE_COL = { rough: '#1f5e1f', deep: '#0e3b0e', fairway: '#5fbf3f', sand: '#d9b44a', hazard: '#d0213a', ob: '#ffffff', recovery: '#7a4a1f', tee: '#888' };
  var LIE_NAME = { rough: 'Rough', deep: 'Deep rough', fairway: 'Fairway', sand: 'Bunker', hazard: 'Hazard', ob: 'OB', recovery: 'Trees' };
  function missSVG(list) {
    var C = 180, CY = 200, c = countDirs(list), out = '<svg id="missmap" viewBox="0 0 360 400" role="img" aria-label="Approach misses around the green">' +
      '<rect width="360" height="400" fill="#cfe8c4"/>';
    SG.DIR8.forEach(function (d) { var q = pt(C, CY, 260, SG.DIR_ANGLE[d] + 22.5);
      out += '<line x1="' + C + '" y1="' + CY + '" x2="' + f1(q[0]) + '" y2="' + f1(q[1]) + '" stroke="#8fb486" stroke-width="2" stroke-dasharray="6 5"/>'; });
    out += '<ellipse cx="180" cy="200" rx="64" ry="78" fill="#3da33d" stroke="#145214" stroke-width="4"/>' +
      '<line x1="180" y1="200" x2="180" y2="168" stroke="#000" stroke-width="3"/><path d="M180 168 l22 7 l-22 7z" fill="#d0213a"/><circle cx="180" cy="200" r="5" fill="#000"/>';
    var byDir = {}; list.forEach(function (m) { if (m.dir) (byDir[m.dir] = byDir[m.dir] || []).push(m); });
    SG.DIR8.forEach(function (d) {
      var a = SG.DIR_ANGLE[d], ms = byDir[d] || [], diag = d.length > 5;
      ms.forEach(function (m, i) {
        var ring = i % 3, col = Math.floor(i / 3) % 7, off = (col % 2 ? 1 : -1) * Math.ceil(col / 2) * 6;
        var p = pt(C, CY, (diag ? 96 : 92) + ring * 14, a + off);
        out += '<circle class="mdot" data-hd="' + (m.dist || 0) + '" data-hu="' + (m.unit || 'yd') + '" cx="' + f1(p[0]) + '" cy="' + f1(p[1]) + '" r="6" fill="' + (LIE_COL[m.lie] || '#888') + '" stroke="#000" stroke-width="2"/>';
      });
      var b = pt(C, CY, diag ? 172 : 150, a);
      out += '<g class="mcount" data-dir="' + d + '"><circle cx="' + f1(b[0]) + '" cy="' + f1(b[1]) + '" r="15" fill="' + (c[d] ? '#000' : '#fff') + '" stroke="#000" stroke-width="2"/>' +
        '<text x="' + f1(b[0]) + '" y="' + f1(b[1] + 6) + '" text-anchor="middle" font-size="17" font-weight="900" fill="' + (c[d] ? '#fff' : '#000') + '">' + c[d] + '</text></g>';
    });
    out += '<text x="180" y="17" text-anchor="middle" font-size="15" font-weight="800">LONG ↑ (past the green)</text>' +
      '<text x="180" y="393" text-anchor="middle" font-size="15" font-weight="800">SHORT ↓ (toward you)</text>' +
      '<text x="8" y="176" font-size="15" font-weight="800">◀ L</text><text x="352" y="176" text-anchor="end" font-size="15" font-weight="800">R ▶</text>';
    return out + '</svg>';
  }
  function girSVG(list) {
    var C = 180, CY = 200, K = 5, out = '<svg id="girmap" viewBox="0 0 360 400" role="img" aria-label="Green-in-regulation landings around the hole">' +
      '<rect width="360" height="400" fill="#cfe8c4"/><circle cx="180" cy="200" r="174" fill="#3da33d" stroke="#145214" stroke-width="4"/>';
    [30, 25, 20, 15, 10, 5].forEach(function (ft) {
      out += '<circle cx="180" cy="200" r="' + ft * K + '" fill="none" stroke="#fff" stroke-width="' + (ft % 10 ? 1.5 : 2.5) + '" stroke-opacity=".9"/>' +
        '<text class="ring" x="' + f1(182 + ft * K * 0.707) + '" y="' + f1(213 + ft * K * 0.707) + '" font-size="13" font-weight="800" fill="#fff">' + ft + ' ft</text>';
    });
    out += '<line x1="180" y1="30" x2="180" y2="370" stroke="#fff" stroke-opacity=".35"/><line x1="10" y1="200" x2="350" y2="200" stroke="#fff" stroke-opacity=".35"/>' +
      '<circle cx="180" cy="200" r="6" fill="#000"/><line x1="180" y1="200" x2="180" y2="170" stroke="#000" stroke-width="3"/><path d="M180 170 l20 6 l-20 6z" fill="#d0213a"/>';
    var seen = {};
    // EVERY GIR is drawn. No direction entered: grey "?" diamond at the right distance, drawn straight up (angle unknown).
    list.forEach(function (m) {
      var ft = m.holed ? 0 : m.ft, far = ft > 30, rr = far ? 33 * K : ft * K, nodir = !m.holed && !m.dir;
      var key = (m.holed ? 'h' : m.dir || 'none') + Math.round(rr / 6), j = seen[key] = (seen[key] || 0) + 1;
      var p = m.holed ? [C - 14 + (j - 1) * 14, CY + 16] : pt(C, CY, rr, (nodir ? 90 : SG.DIR_ANGLE[m.dir]) + (j - 1) * (nodir ? 8 : 6));
      var x = f1(p[0]), y = f1(p[1]), kind = m.holed ? 'holed' : nodir ? 'nodir' : 'dir';
      if (m.holed) out += '<path class="gdot" data-hd="' + (m.holed ? 0 : m.ft) + '" data-hu="ft" data-kind="holed" data-hole="' + m.hole + '" d="M' + x + ' ' + (y - 10) + ' l3 6.5 7 .8 -5.3 4.8 1.5 7 -6.2 -3.6 -6.2 3.6 1.5 -7 -5.3 -4.8 7 -.8z" fill="#ffd23f" stroke="#000" stroke-width="2"/>';
      else if (nodir) out += '<g class="gdot" data-hd="' + (m.holed ? 0 : m.ft) + '" data-hu="ft" data-kind="nodir" data-hole="' + m.hole + '" data-x="' + x + '" data-y="' + y + '"><path d="M' + x + ' ' + (y - 10) + ' l10 10 -10 10 -10 -10z" fill="' + (far ? '#ffd23f' : '#c9c9c9') + '" stroke="#000" stroke-width="2.5"/>' +
        '<text x="' + x + '" y="' + f1(p[1] + 5) + '" text-anchor="middle" font-size="13" font-weight="900" fill="#000">?</text></g>';
      else out += '<circle class="gdot" data-hd="' + (m.holed ? 0 : m.ft) + '" data-hu="ft" data-kind="dir" data-hole="' + m.hole + '" cx="' + x + '" cy="' + y + '" r="8" fill="' + (far ? '#ffd23f' : '#fff') + '" stroke="#000" stroke-width="2.5"/>';
      if (far) out += '<text class="farlbl" x="' + f1(p[0] + 12) + '" y="' + f1(p[1] + 5) + '" font-size="14" font-weight="900" fill="#000" stroke="#ffd23f" stroke-width="3" paint-order="stroke">' + Math.round(ft) + ' ft</text>';
    });
    out += '<text x="180" y="17" text-anchor="middle" font-size="14" font-weight="800">LONG ↑</text>' +
      '<text x="180" y="394" text-anchor="middle" font-size="14" font-weight="800">SHORT ↓ (toward you)</text>' +
      '<text x="4" y="192" font-size="14" font-weight="800">◀ L</text><text x="356" y="192" text-anchor="end" font-size="14" font-weight="800">R ▶</text>';
    return out + '</svg>';
  }
  // ---------- Scoring chances (was Birdie zone): GIR balls on a green + the 1-putt ring + "what if" slider ----------
  function bzBase() { var r = rounds.filter(function (x) { return view.bz && x.id === view.bz.rid; })[0]; return r && !SG.roundEmpty(r) ? r : null; }
  function bzAllRounds(r) { return savedRounds().filter(function (x) { return !r || !r.player || x.player === r.player; }); }
  function bzData() {
    var r = bzBase(), all = BZ.scope(bzAllRounds(r), blOf), allRing = BZ.onePutt(all.putts), scope = r && view.bz.scope === 'round' ? 'round' : 'all';
    var sc = scope === 'round' ? BZ.scope([r], blOf) : all, ring = scope === 'round' ? BZ.onePutt(sc.putts) : allRing, note = '', src = scope;
    if (!ring && scope === 'round') { ring = allRing; src = 'all'; note = 'Only ' + sc.putts.length + ' putts this round – ring uses all rounds (' + all.putts.length + ' putts).'; }
    if (!ring) { src = 'none'; note = 'Not enough putts yet (' + all.putts.length + ' of ' + BZ.MIN_PUTTS + ') – ring set to ' + BZ.DEFAULT_FT + '’.'; }
    return { r: r, scope: scope, sc: sc, all: all, ring: ring ? ring.ft : BZ.DEFAULT_FT, ringInfo: ring, src: src, note: note, bands: BZ.bands(sc.putts) };
  }
  function bzSVG(list, ring, R) { // v134: same green, rings and thin outlines as the other maps; red = 1-putt now, blue = "what if"
    var C = 180, CY = 180, K = 5, out = '<svg id="bzmap" viewBox="0 0 360 360" role="img" aria-label="Birdie chances on the green">' +
      '<circle cx="180" cy="180" r="176" fill="#5cb85c" stroke="#2e7d32" stroke-width="2"/>';
    [10, 20, 30].forEach(function (ft) { out += '<circle cx="180" cy="180" r="' + ft * K + '" fill="none" stroke="#fff" stroke-width="1" stroke-opacity=".7"/>' +
      '<text x="' + f1(182 + ft * K * 0.707) + '" y="' + f1(193 + ft * K * 0.707) + '" font-size="11" font-weight="600" fill="#fff" fill-opacity=".9">' + ft + '’</text>'; });
    out += '<circle id="bzzone" cx="180" cy="180" r="' + R * K + '" fill="#1f73c9" fill-opacity=".14" stroke="#1f73c9" stroke-width="1.6" stroke-dasharray="5 4"' + (R > ring ? '' : ' visibility="hidden"') + '/>' +
      '<circle id="bzring" cx="180" cy="180" r="' + ring * K + '" fill="none" stroke="#e0313f" stroke-width="2.2"/>' +
      '<circle cx="180" cy="180" r="4" fill="#000"/><line x1="180" y1="180" x2="180" y2="155" stroke="#000" stroke-width="2"/><path d="M180 155 l15 4.5 l-15 4.5z" fill="#e0313f"/>';
    var seen = {};
    list.forEach(function (m) { // same placement as the GIR map (girSVG): direction angle, dupes fanned 6°, no direction = straight up
      var ft = m.holed ? 0 : m.ft, far = ft > 30, rr = far ? 33 * K : ft * K, nodir = !m.holed && !m.dir;
      var key = (m.holed ? 'h' : m.dir || 'none') + Math.round(rr / 6), j = seen[key] = (seen[key] || 0) + 1;
      var p = m.holed ? [C - 14 + (j - 1) * 14, CY + 16] : pt(C, CY, rr, (nodir ? 90 : SG.DIR_ANGLE[m.dir]) + (j - 1) * (nodir ? 8 : 6));
      var x = f1(p[0]), y = f1(p[1]), a = ' data-ft="' + ft + '" data-hole="' + m.hole + '" data-birdie="' + (m.birdie ? 1 : 0) + '"';
      if (m.holed) out += '<path class="bzball bzholed"' + a + ' d="M' + x + ' ' + (y - 9) + ' l2.7 5.8 6.3 .7 -4.8 4.3 1.4 6.3 -5.6 -3.2 -5.6 3.2 1.4 -6.3 -4.8 -4.3 6.3 -.7z" fill="#ffd23f" stroke="#1c1c1e" stroke-width="1"/>';
      else {
        var inR = ft <= R, col = bzBallCol(m.birdie, inR);
        out += '<g class="bzball ' + (m.birdie ? 'made' : inR ? 'in' : 'out') + (nodir ? ' nodir' : '') + '"' + a + '><circle cx="' + x + '" cy="' + y + '" r="6.5" fill="' + col[0] + '" stroke="' + col[1] + '" stroke-width="1.2"/>' +
          (nodir ? '<text x="' + x + '" y="' + f1(p[1] - 9) + '" text-anchor="middle" font-size="10" font-weight="700" fill="#fff">?</text>' : '') + '</g>';
      }
      if (far) { var lx = p[0] > C ? p[0] - 10 : p[0] + 10; out += '<text class="bzfar" x="' + f1(lx) + '" y="' + f1(p[1] + (p[1] > CY + 120 ? -9 : 4)) + '"' + (p[0] > C ? ' text-anchor="end"' : '') + ' font-size="11" font-weight="600" fill="#fff">' + Math.round(ft) + '’</text>'; }
    });
    return out + '</svg>';
  }
  // ball colours: [fill, stroke] – red = birdie made, blue = inside the slider ring (a birdie if holed), white = outside
  function bzBallCol(birdie, inR) { return birdie ? ['#e0313f', '#fff'] : inR ? ['#1f73c9', '#fff'] : ['#fff', '#1c1c1e']; }
  // three Quick-view tiles: birdies made · birdies if every putt inside R went in · the 1-putt distance
  function bzTiles(D, R) {
    var z = BZ.zone(D.sc, R);
    return '<div class="quickview bzqv" id="bzqv">' +
      clubQV('made', 'Birdies', '<span id="bzact">' + z.actual + '</span>', 'made') +
      clubQV('ifin', '<span id="bzrlbl">Holed inside ' + R + '’</span>', '<span id="bztot">' + z.total + '</span>', 'birdies', '<span id="bzpot">+' + z.potential + '</span>', 'bzplus') +
      clubQV('ring', '1-putt', D.ring + '<i class="qvu">’</i>', D.src === 'all' && D.scope === 'round' ? 'all rounds' : D.src === 'none' ? 'default' : '50%+ made') + '</div>';
  }
  function bzCount(D, R) { return BZ.label(BZ.zone(D.sc, R)); }
  function birdieHTML() {
    var D = bzData(), r = D.r, ring = D.ring, R = Math.max(ring, Math.min(BZ.MAX_FT, view.bz.R || ring)); view.bz.R = R; view.bz.ring = ring; view.bz.shown = R;
    var back = view.bz.from === 'summary' && r ? '<button class="txt frostbtn" data-act="bzback">‹ Stats</button>' : '<button class="txt frostbtn" data-act="history">‹ Rounds</button>';
    var sub = D.scope === 'round' ? new Date(r.date).toLocaleDateString() + (r.course ? ' · ' + esc(r.course) : '') : D.all.rounds + ' round' + (D.all.rounds === 1 ? '' : 's') + (r && r.player ? ' · ' + esc(r.player) : '');
    var h = '<div class="frostpage theme-sky bzpage" id="birdie"><div class="topbar frost">' + back + '<div class="title"><b>Scoring chances</b><span>' + sub + '</span></div><span class="tbspace"></span></div>';
    if (r) h += '<div class="bzseg bzscope" role="group" aria-label="Scope"><button class="' + (D.scope === 'round' ? 'sel' : '') + '" data-act="bzscope" data-v="round" aria-pressed="' + (D.scope === 'round') + '">This round</button>' +
      '<button class="' + (D.scope === 'all' ? 'sel' : '') + '" data-act="bzscope" data-v="all" aria-pressed="' + (D.scope === 'all') + '">All rounds</button></div>';
    var n = D.sc.chances.length;
    h += '<div class="frostcard bzcard">' + bzTiles(D, R) + '<p class="bzsr" id="bzcount" aria-live="polite">' + bzCount(D, R) + '</p>' +
      '<div class="bzwrap"><div class="bzslcol"><span class="bzsltop">30’</span><input type="range" id="bzslider" class="bzslider" min="' + ring + '" max="' + BZ.MAX_FT + '" step="1" value="' + R + '" aria-label="Make every putt inside this distance"' + (ring >= BZ.MAX_FT ? ' disabled' : '') + '><span class="bzslbot" id="bzslval">' + R + '’</span></div>' +
      bzSVG(D.sc.chances, ring, R) + '</div>' +
      '<p class="bzlegend"><span><span class="bzk ring"></span>1-putt ' + ring + '’</span><span><span class="bzk r"></span>birdie</span><span><span class="bzk bl"></span>inside</span><span><span class="bzk w"></span>outside</span>' + tipBtn('bzring', 'i', 'How Scoring chances works') + '</p>' +
      tipText('bzring', '<b>Red ring = 1-putt distance:</b> the furthest whole foot where you make at least half your putts. For each distance d we look at putts from d − w to d + w (w = 1’ or 25% of d, whichever is bigger) and need at least ' + BZ.MIN_WIN + ' putts there. Starting at 1’ and moving out, it stops at the first distance under 50% or with too few putts, so one lucky long make can’t stretch it. Needs ' + BZ.MIN_PUTTS + '+ putts; a round with fewer uses all rounds' + (r && r.player ? ' (' + esc(r.player) + ')' : '') + '.<br><b>Balls</b> = greens hit in regulation (par 3 tee shot, par 4 2nd, par 5 3rd), placed like the GIR map (top = long, bottom = short, toward you; past 30’ sits on the edge with its distance). Red = made birdie, ★ = holed out.<br><b>Slider</b>: grow the blue ring – blue balls would be birdies if you holed them (birdie or better counts). The middle tile shows your birdie total if every putt inside that distance had dropped.') +
      (D.note ? '<p class="bznote" id="bznote">' + D.note + '</p>' : '') +
      '<p class="muted bzmeta" id="bzmeta">' + n + ' green' + (n === 1 ? '' : 's') + ' hit · ' + D.sc.missed + ' missed (not shown)</p></div>';
    h += '<div class="frostcard bzcard"><h3 class="bzh">Putts made ' + tipBtn('bzbands', '💡', 'About putt make rates') + '</h3>' + tipText('bzbands', 'Every putt' + (D.scope === 'round' ? ' this round' : ' in all rounds') + ', grouped by how far it started from the hole.') +
      '<table class="bztab" id="bztab">' + D.bands.map(function (b) {
        return '<tr data-band="' + b.label + '"><td>' + b.label + '</td><td class="bzbar"><span style="width:' + (b.pct || 0) + '%"></span></td><td class="num">' + (b.n ? b.pct + '%' : '–') + '</td><td class="num muted">' + b.made + '/' + b.n + '</td></tr>'; }).join('') + '</table></div>';
    return h + '</div>';
  }
  function bzUpdate(R) {
    var D = view.bzD || (view.bzD = bzData()); view.bz.R = R; var z = document.getElementById('bzzone');
    if (z) { z.setAttribute('r', R * 5); if (R > view.bz.ring) z.removeAttribute('visibility'); else z.setAttribute('visibility', 'hidden'); }
    [].slice.call(document.querySelectorAll('#bzmap g.bzball')).forEach(function (g) {
      var b = g.getAttribute('data-birdie') === '1', inR = +g.getAttribute('data-ft') <= R, c = g.querySelector('circle'), col = bzBallCol(b, inR);
      g.classList.toggle('in', !b && inR); g.classList.toggle('out', !b && !inR); c.setAttribute('fill', col[0]); c.setAttribute('stroke', col[1]); });
    var z = BZ.zone(D.sc, R); view.bz.shown = R;
    document.getElementById('bzcount').textContent = bzCount(D, R); document.getElementById('bzslval').textContent = R + '’';
    document.getElementById('bztot').textContent = z.total; document.getElementById('bzpot').textContent = '+' + z.potential;
    document.getElementById('bzrlbl').textContent = 'Holed inside ' + R + '’';
  }
  function dirTable(list) {
    var c = countDirs(list), out = '<table class="dirtab" id="dirtab"><tr><th>Direction</th><th class="num">Count</th></tr>';
    SG.DIR8.slice().sort(function (a, b) { return DIR_ORDER.indexOf(a) - DIR_ORDER.indexOf(b); }).forEach(function (d) {
      out += '<tr data-dir="' + d + '"><td>' + ARROW[d] + ' ' + SG.DIR_NAME[d] + '</td><td class="num">' + c[d] + '</td></tr>'; });
    if (c['']) out += '<tr data-dir=""><td>No direction entered (not plotted)</td><td class="num">' + c[''] + '</td></tr>';
    return out + '</table>';
  }
  var DIR_ORDER = ['short', 'shortleft', 'shortright', 'left', 'right', 'long', 'longleft', 'longright'];
  function mapHTML() {
    var kind = view.map, D = mapData(kind), list = D.list, all = view.mapScope === 'all';
    var out = '<div class="mapview' + (kind === 'club' ? ' clubview' : kind === 'prox' ? ' clubview proxview' : ' clubview lightmap') + '" id="mapview" role="dialog" aria-label="' + (kind === 'gir' ? 'GIR map' : kind === 'fw' ? 'Fairway map' : kind === 'pin' ? 'Pin location map' : kind === 'prox' ? 'Proximity map' : kind === 'putt' ? 'Putting map' : kind === 'club' ? 'Club performance' : kind === 'pmiss' ? '1st putts made map' : 'Approach miss map') + '">' +
      '<div class="maphead"><b>' + (kind === 'gir' ? 'Greens in regulation' : kind === 'fw' ? 'Tee shots – fairways' : kind === 'pin' ? 'Pin location' : kind === 'prox' ? 'Proximity by distance' : kind === 'putt' ? 'Putting' : kind === 'club' ? 'Club performance' : kind === 'pmiss' ? '1st putts made inside 10 ft' : 'Approach misses') + '</b><button class="close' + (kind === 'prox' ? ' xonly' : '') + '" data-act="mapclose" aria-label="Close map">' + (kind === 'prox' ? '✕' : '✕ Close') + '</button></div>' +
      '<div class="seg"><button data-act="mapscope" data-v="round" class="' + (all ? '' : 'sel') + '">This round</button>' +
      '<button data-act="mapscope" data-v="all" class="' + (all ? 'sel' : '') + '">All rounds (' + savedRounds().length + ')</button></div>';
    if (kind === 'pin') out += pinMapHTML(all);
    else if (kind === 'prox') out += proxHTML(all);
    else if (kind === 'putt') out += puttHTML(all);
    else if (kind === 'pmiss') out += pmissHTML(all);
    else if (kind === 'club') out += clubHTML(all);
    else if (kind === 'fw') out += fwHTML(list, all, D);
    else if (kind === 'gir') {
      var far = list.filter(function (m) { return m.ft > 30; }).length, holed = list.filter(function (m) { return m.holed; }).length;
      out += '<p class="mapsum" id="mapsum"><b>' + list.length + '</b> green' + (list.length === 1 ? '' : 's') + ' in regulation' + (all ? ' in ' + D.rounds + ' round' + (D.rounds === 1 ? '' : 's') : ' this round') + '</p>' +
        girSVG(list) +
        '<div class="legend"><span><i class="dot" style="background:#fff"></i>Where the approach stopped (first-putt distance, direction vs the hole)</span>' +
        '<span><i class="dot" style="background:#ffd23f"></i>Over 30 ft – drawn at the edge, labelled with its distance</span>' +
        '<span><svg width="20" height="20" viewBox="0 0 20 20" style="flex:none"><path d="M10 1 l9 9 -9 9 -9 -9z" fill="#c9c9c9" stroke="#000" stroke-width="2"/><text x="10" y="14.5" text-anchor="middle" font-size="12" font-weight="900">?</text></svg>No direction entered – right distance, drawn straight up (direction unknown)</span>' +
        '<span><b class="star">★</b>Holed out (shot went in, or chipped/holed in from off the green)</span>' +
        '<span><i class="dot" style="background:#000"></i>Hole · white rings every 5 ft (5–30 ft)</span></div>' +
        '<p class="help muted"><b>GIR</b> = on the green (or holed) in par − 2 strokes or fewer, penalties included (par 3: tee shot, par 4: tee or 2nd shot, par 5: tee, 2nd or 3rd shot). ' +
        'Every finished hole is either a GIR (shown here) or a regulation miss (Approach misses map), so GIR + misses = holes. ' +
        'Holing out, or chipping in from 30 yd or closer right after, counts as hitting it (★). Bottom of the picture = short (toward you).</p>' +
        dirTable(list.filter(function (m) { return !m.holed; })).replace('(not plotted)', '(drawn as ?)').replace('</table>', (holed ? '<tr data-dir="holed"><td>★ Holed out</td><td class="num">' + holed + '</td></tr>' : '') + '</table>');
    } else {
      out += '<p class="mapsum" id="mapsum"><b>' + list.length + '</b> approach' + (list.length === 1 ? '' : 'es') + ' missed the green' + (all ? ' in ' + D.rounds + ' round' + (D.rounds === 1 ? '' : 's') : ' this round') + '</p>' +
        missSVG(list) + '<div class="legend">' + ['rough', 'fairway', 'sand', 'hazard', 'ob', 'recovery'].map(function (l) {
          return '<span><i class="dot" style="background:' + LIE_COL[l] + '"></i>' + LIE_NAME[l] + '</span>'; }).join('') +
        '<span><i class="dot num">3</i>Misses in that direction</span></div>' +
        '<p class="help muted"><b>Approach miss</b> = a hole that was not a GIR. One per hole: the regulation shot (stroke par − 2: par 3 = tee shot, par 4 = 2nd shot, par 5 = 3rd shot), drawn where it finished. ' +
        'A par-4 tee shot or a par-5 2nd shot short of the green is never a miss. Penalty strokes count: if stroke par − 2 was a penalty stroke, the ball struck before it is used. GIR + misses = holes. ' +
        'Direction = where it missed the green (the Dir you entered on the next row). Only finished holes count. Bottom = short (toward you).</p>' + dirTable(list);
    }
    return out + '<button class="big" data-act="mapclose">Close</button></div>';
  }
  function pinHTML() {
    var h = round().holes[view.hole], pin = SG.normPin(h.pin);
    var out = '<div class="mapview" id="pinview" role="dialog" aria-label="Pin location">' +
      '<div class="maphead"><b>Hole ' + (view.hole + 1) + ' – pin location</b><button class="close" data-act="pinclose" aria-label="Close">✕ Close</button></div>' +
      '<p class="help">Tap the part of the green where the pin is. <b>Front = toward you</b> (bottom), back = far side.</p>' +
      '<div class="pinwrap"><div class="pinlbl">BACK ↑</div><div class="pingreen" id="pingreen">';
    SG.PIN_GRID.forEach(function (rw) { rw.forEach(function (c) {
      out += '<button data-act="pinset" data-v="' + c + '" class="' + (c === pin ? 'sel' : '') + '" aria-pressed="' + (c === pin) + '">' +
        (c === pin ? '<span class="flag">⛳</span>' : '') + SG.PIN_NAME[c].replace(' ', '<br>') + '</button>';
    }); });
    out += '</div><div class="pinlbl">FRONT ↓ (toward you)</div></div>' +
      '<p class="pincur" id="pincur">' + (pin ? 'Pin: <b>' + SG.PIN_NAME[pin] + '</b> – saved' : 'No pin location set') + '</p>' +
      '<div class="row2"><button class="big" data-act="pinclear"' + (pin ? '' : ' disabled') + '>Clear pin</button>' +
      '<button class="primary big" data-act="pinclose">Done</button></div></div>';
    return out;
  }
  // Ball-flight tracer, seen from behind/above: a gentle cubic arc that bows out to one side and lands
  // on the end point (a fade/draw shape). Shots finishing right bow left first and vice versa; straight
  // shots alternate. Used by the fairway map and the proximity map so both look the same.
  function flight(x0, y0, x1, y1, i) {
    var dx = x1 - x0, dy = y1 - y0, L = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / L, ny = dx / L;
    var sg = Math.abs(dx) > 8 ? (dx > 0 ? -1 : 1) : (i % 2 ? 1 : -1), b = Math.min(30, L * 0.1) * sg;
    return 'M' + f1(x0) + ' ' + f1(y0) + ' C' + f1(x0 + dx * 0.2 + nx * b) + ' ' + f1(y0 + dy * 0.35 + ny * b) + ' ' +
      f1(x0 + dx * 0.65 + nx * b * 0.85) + ' ' + f1(y0 + dy * 0.8 + ny * b * 0.85) + ' ' + f1(x1) + ' ' + f1(y1);
  }
  // Fairway bird's-eye view: every par-4/5 tee shot as a tracer from the tee
  var FW_END = { fairway: '#ffffff', rough: '#d0213a', bunker: '#e8c766', hazard: '#1e6fd9', trees: '#6b3d12', ob: '#000000' };
  var FW_NAME = { fairway: 'Fairway (or green)', rough: 'Rough', bunker: 'Bunker', hazard: 'Hazard', trees: 'Trees', ob: 'OB' };
  function fwSVG(list) {
    var TX = 180, TY = 532, PX = 1.5, Y = function (yd) { return TY - yd * PX; };
    var out = '<svg id="fwmap" viewBox="0 0 360 560" role="img" aria-label="Tee shots on a fairway">' +
      '<rect width="360" height="560" fill="#2f6b2a"/>' +                       // trees both sides
      '<rect x="56" y="0" width="248" height="560" fill="#4f9a3c"/>' +          // rough
      '<path d="M146 ' + Y(115) + ' Q180 ' + Y(125) + ' 214 ' + Y(115) + ' L218 0 L142 0 Z" fill="#7fd16a"/>' + // fairway
      '<line x1="22" y1="0" x2="22" y2="560" stroke="#fff" stroke-width="3" stroke-dasharray="4 16"/>' +
      '<line x1="338" y1="0" x2="338" y2="560" stroke="#fff" stroke-width="3" stroke-dasharray="4 16"/>' +
      '<text x="6" y="14" font-size="11" font-weight="800" fill="#fff">OB</text><text x="354" y="14" text-anchor="end" font-size="11" font-weight="800" fill="#fff">OB</text>' +
      '<ellipse cx="128" cy="' + Y(255) + '" rx="10" ry="22" fill="#e8c766"/><ellipse cx="234" cy="' + Y(230) + '" rx="10" ry="22" fill="#e8c766"/>' +
      '<rect x="166" y="' + (TY - 6) + '" width="28" height="20" rx="4" fill="#9be08a" stroke="#fff" stroke-width="2"/>';
    [100, 150, 200, 250, 300].forEach(function (yd) {
      out += '<line x1="56" y1="' + Y(yd) + '" x2="304" y2="' + Y(yd) + '" stroke="#fff" stroke-opacity=".45" stroke-dasharray="3 6"/>' +
        '<text class="yd" x="60" y="' + (Y(yd) - 4) + '" font-size="12" font-weight="800" fill="#fff">' + yd + ' yd</text>';
    });
    var END_X = { rough: 98, bunker: 132, hazard: 74, trees: 40, ob: 12 };
    list.forEach(function (m, i) {
      var sgn = m.side === 'L' ? -1 : m.side === 'R' ? 1 : 0, jit = ((i * 37) % 7 - 3) * 5;
      var yd = m.kind === 'ob' ? 250 : Math.max(40, Math.min(330, m.hit || 0)), ex, dashed = false;
      if (m.kind === 'fairway') ex = TX + sgn * 20 + jit;
      else if (!sgn) { ex = TX + jit / 2; dashed = true; }
      else ex = m.kind === 'rough' ? TX + sgn * (TX - END_X.rough + jit) : TX + sgn * (TX - END_X[m.kind]);
      var ey = Y(yd), fp = flight(TX, TY, ex, ey, i);
      var col = m.fairway ? '#00a000' : '#e0102a';
      out += '<path class="tracer ' + (m.fairway ? 'hit' : 'miss') + '" data-kind="' + m.kind + '" data-side="' + (m.side || '') + '" data-ex="' + f1(ex) + '" data-ey="' + f1(ey) + '" d="' + fp + '" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="6"/>' +
        '<path d="' + fp + '" fill="none" stroke="' + (m.fairway ? '#b6ff9e' : '#ff4d5e') + '" stroke-width="3.5"' + (dashed ? ' stroke-dasharray="8 6"' : '') + '/>';
      // heat data: distance the drive went (yd), fairway hit or not; misses with no L/R entered are left out of the heat map
      var hd = ' class="fwdot" data-hd="' + Math.round(yd) + '" data-hu="yd" data-fw="' + (m.fairway ? 1 : 0) + '" data-lie="' + m.kind + '"' + (dashed ? ' data-class="nodir"' : '') + (m.layup ? ' data-layup="1"' : '');
      if (m.kind === 'ob') out += '<text' + hd + ' x="' + f1(ex) + '" y="' + f1(ey + 7) + '" text-anchor="middle" font-size="22" font-weight="900" fill="#fff" stroke="#000" stroke-width="2" paint-order="stroke">✕</text>';
      else out += '<circle' + hd + ' cx="' + f1(ex) + '" cy="' + f1(ey) + '" r="6.5" fill="' + FW_END[m.kind] + '" stroke="' + (m.kind === 'fairway' ? col : '#000') + '" stroke-width="2.5"/>';
      if (dashed) out += '<text x="' + f1(ex + 9) + '" y="' + f1(ey + 5) + '" font-size="14" font-weight="900" fill="#fff">?</text>';
    });
    out += '<text x="180" y="556" text-anchor="middle" font-size="12" font-weight="800" fill="#fff">TEE</text>';
    // top row: left miss % · fairway % · right miss % (of every tee shot shown; misses with no side are in the total only)
    var N = list.length, pc = function (k) { return N ? Math.round(100 * k / N) + '%' : '–'; };
    var nL = list.filter(function (m) { return !m.fairway && m.side === 'L'; }).length, nR = list.filter(function (m) { return !m.fairway && m.side === 'R'; }).length, nF = list.filter(function (m) { return m.fairway; }).length, nU = N - nL - nR - nF;
    out += '<g id="fwpct"><rect x="40" y="4" width="280" height="' + (nU ? 52 : 42) + '" rx="10" fill="#fff" fill-opacity=".92"/>' +
      [[100, 'Left', nL, 'L'], [180, 'Fairway', nF, 'F'], [260, 'Right', nR, 'R']].map(function (c) { return '<text x="' + c[0] + '" y="16" text-anchor="middle" font-size="10" font-weight="700" fill="#555">' + c[1] + '</text>' +
        '<text class="fwpct" data-k="' + c[3] + '" data-n="' + c[2] + '" x="' + c[0] + '" y="38" text-anchor="middle" font-size="20" font-weight="900" fill="' + (c[3] === 'F' ? '#00791b' : '#b00020') + '">' + pc(c[2]) + '</text>'; }).join('') +
      (nU ? '<text id="fwpctnote" x="180" y="51" text-anchor="middle" font-size="9.5" font-weight="700" fill="#555">+ ' + nU + ' miss' + (nU === 1 ? '' : 'es') + ' with no side entered (' + pc(nU) + ')</text>' : '') + '</g>';
    return out + '</svg>';
  }
  // Drive distance = hole length minus the next shot's distance (the value used to place the shot). Par 4/5 tee shots only;
  // no layups, OB or penalty tee shots, nor shots with no computable distance. If most of those have a club entered,
  // only Driver shots count ('Driver'); otherwise every one counts ('Tee shots').
  function fwDrives(list) {
    var L = list.filter(function (m) { return !m.layup && m.kind !== 'ob' && !m.pen && m.hit != null && isFinite(m.hit) && m.hit > 0; });
    var withClub = L.filter(function (m) { return m.club; }).length, drv = L.length && withClub / L.length > 0.5;
    var U = drv ? L.filter(function (m) { return m.club === 'Driver'; }) : L, d = U.map(function (m) { return Number(m.hit); });
    return { driverOnly: drv, n: d.length, avg: d.length ? Math.round(d.reduce(function (a, b) { return a + b; }, 0) / d.length) : null, max: d.length ? Math.max.apply(null, d) : null };
  }
  function fwDriveLine(list) { var V = fwDrives(list); if (!V.n) return '<p class="mapsum fwdrive" id="fwdrive">' + (V.driverOnly ? 'Driver' : 'Drives') + ': no measurable drives yet.</p>';
    return '<p class="mapsum fwdrive" id="fwdrive" data-avg="' + V.avg + '" data-max="' + V.max + '" data-n="' + V.n + '" data-rule="' + (V.driverOnly ? 'driver' : 'all') + '">' + (V.driverOnly ? '<b>Driver</b> – avg' : 'Avg drive') + ' <b>' + V.avg + ' yd</b> · Longest <b>' + V.max + ' yd</b> <small>(' + V.n + ' drive' + (V.n === 1 ? '' : 's') + ')</small></p>'; }
  function fwHTML(list, all, D) {
    var nLay = list.filter(function (m) { return m.layup; }).length;
    list = list.filter(function (m) { return !m.layup; }); // layup tee shots are left off this map (and its numbers) entirely
    var hit = list.filter(function (m) { return m.fairway; }).length, miss = list.filter(function (m) { return !m.fairway; });
    var L = miss.filter(function (m) { return m.side === 'L'; }).length, R = miss.filter(function (m) { return m.side === 'R'; }).length;
    var by = {}; miss.forEach(function (m) { by[m.kind] = (by[m.kind] || 0) + 1; });
    var out = '<p class="mapsum" id="mapsum">Fairways hit <b>' + hit + ' / ' + list.length + '</b>' + (list.length ? ' (' + Math.round(100 * hit / list.length) + '%)' : '') +
      (all ? ' in ' + D.rounds + ' round' + (D.rounds === 1 ? '' : 's') : ' this round') + (nLay ? ' <small id="fwlay">(' + nLay + ' layup tee shot' + (nLay === 1 ? '' : 's') + ' left out)</small>' : '') + '</p>' +
      '<div class="fwcounts" id="fwcounts"><span>⬅ Missed left <b>' + L + '</b></span><span>Missed right <b>' + R + '</b> ➡</span>' +
      (miss.length - L - R ? '<span>No direction <b>' + (miss.length - L - R) + '</b></span>' : '') + '</div>' + fwDriveLine(list) + fwSVG(list) +
      '<div class="legend"><span><i class="ln" style="background:#00a000"></i>Hit the fairway</span><span><i class="ln" style="background:#e0102a"></i>Missed</span>' +
      '<span><i class="ln dash"></i>Missed, no direction entered (ends straight up the middle)</span>' +
      ['fairway', 'rough', 'bunker', 'hazard', 'trees'].map(function (k) { return '<span><i class="dot" style="background:' + FW_END[k] + '"></i>Ended: ' + FW_NAME[k] + '</span>'; }).join('') +
      '<span><b class="x">✕</b>OB (length unknown – drawn at 250 yd)</span></div>' +
      '<table class="dirtab" id="fwtab"><tr><th>Missed into</th><th class="num">Left</th><th class="num">Right</th><th class="num">Total</th></tr>';
    ['rough', 'bunker', 'hazard', 'trees', 'ob'].forEach(function (k) {
      var l = miss.filter(function (m) { return m.kind === k && m.side === 'L'; }).length, r = miss.filter(function (m) { return m.kind === k && m.side === 'R'; }).length;
      out += '<tr data-kind="' + k + '"><td>' + FW_NAME[k] + '</td><td class="num">' + l + '</td><td class="num">' + r + '</td><td class="num">' + (by[k] || 0) + '</td></tr>';
    });
    out += '</table><p class="help muted">Every tee shot on a par 4 or 5 (finished holes only; layup tee shots are left off this map and its percentages). Avg / Longest drive = hole length minus the distance left for the next shot, leaving out OB and penalty tee shots; when most tee shots have a club entered only Driver shots count (labelled Driver), otherwise every tee shot counts, drawn from the tee to the distance it went (hole length minus the distance left). ' +
      'Left/right comes from the Dir you entered on row 2. Fairway hit = first tee shot finished on the fairway or green with no penalty. Bird\'s-eye view: the fairway runs away from you.</p>';
    return out;
  }
  // ---------- proximity by distance ----------
  function fmtFt(v) { return v == null ? '–' : Math.round(v) + ' ft'; }
  // ---------- Putting green ----------
  // ---------- Heat maps (app only) ----------
  // Every map marker carries data-hd (distance to the hole) + data-hu (ft|yd). Heat mode hides the dots and
  // paints soft density blobs; nearby blobs are grouped into "islands" (single-linkage, 40 px), each labelled
  // with its average distance and shot count; a crosshair marks the average finish of all plotted shots.
  var HEAT_MAPS = { fw: 'fwmap', club: 'clubmap', gir: 'girmap', miss: 'missmap', pin: 'pinmap', prox: 'proxmap', putt: 'puttmap', pmiss: 'pmissmap' };
  var HEAT_LINK = 62;
  function heatCenter(svg, kind) {
    if (kind === 'prox') return [PX.cx, PX.cy];
    if (kind === 'putt') return [PG2.cx, PG2.cy];
    if (kind === 'fw') return [180, 532];
    if (kind === 'pin') { var f = svg.querySelector('#pinflag'); if (f) return [+f.getAttribute('cx'), +f.getAttribute('cy')]; }
    return [180, 200];
  }
  // Real-distance islands: shots within 3 ft (3 yd on yardage maps / for off-green shots) chain into one island;
  // then islands whose edges come within 2 ft (2 yd) of each other are merged (edge = 3 ft link zone around each shot).
  function heatReal(pts, C) {
    var yd = pts.every(function (p) { return p.u === 'yd'; });
    pts.forEach(function (p) { var dx = p.x - C[0], dy = C[1] - p.y, L = Math.hypot(dx, dy), d = yd ? p.d : p.u === 'yd' ? p.d * 3 : p.d;
      p.rx = L ? d * dx / L : 0; p.ry = L ? d * dy / L : 0; p.big = !yd && p.u === 'yd'; });
    return yd;
  }
  function heatClus() { var v = +(view.clus || localStorage.getItem('golfsg.heatclus.v1') || 3); return Math.max(1, Math.min(10, v || 3)); }
  function heatIslandsReal(pts, yd, L) {
    L = L || 3;
    var id = pts.map(function (_, i) { return i; }), find = function (i) { while (id[i] !== i) i = id[i] = id[id[i]]; return i; };
    var link = function (a, b) { return yd ? L : (a.big || b.big ? 3 * L : L); }, gap = L * 2 / 3;
    for (var i = 0; i < pts.length; i++) for (var j = i + 1; j < pts.length; j++) if (Math.hypot(pts[i].rx - pts[j].rx, pts[i].ry - pts[j].ry) <= link(pts[i], pts[j])) id[find(i)] = find(j);
    var groups = {}; pts.forEach(function (p, i) { (groups[find(i)] = groups[find(i)] || []).push(p); });
    var G = Object.keys(groups).map(function (k) { return groups[k]; });
    var circ = function (g) { var cx = 0, cy = 0; g.forEach(function (p) { cx += p.rx; cy += p.ry; }); cx /= g.length; cy /= g.length;
      return [cx, cy, Math.max.apply(null, g.map(function (p) { return Math.hypot(p.rx - cx, p.ry - cy); }))]; };
    for (var merged = true; merged;) { merged = false;
      for (var a = 0; a < G.length && !merged; a++) for (var b = a + 1; b < G.length && !merged; b++) {
        var md = Infinity; G[a].forEach(function (p) { G[b].forEach(function (q) { md = Math.min(md, Math.hypot(p.rx - q.rx, p.ry - q.ry) - link(p, q)); }); }); if (md <= gap) { G[a] = G[a].concat(G[b]); G.splice(b, 1); merged = true; } } }
    return G.sort(function (a, b) { return b.length - a.length; });
  }
  // Island outline that takes the cluster's shape: union of a disc per shot plus a round-capped band along the
  // island's minimum spanning tree (so an elongated cluster is a sausage, an L-shaped one bends); drawn twice for
  // a crisp thin border. Single fill colour, padded ~R px around the shots, rounded everywhere.
  function islandShape(g, col, R) {
    R = R || 11; var n = g.length, inT = [0], edges = [], best = g.map(function (p) { return [Math.hypot(p.x - g[0].x, p.y - g[0].y), 0]; });
    var used = g.map(function (_, i) { return i === 0; });
    for (var k = 1; k < n; k++) { var bi = -1; for (var i = 0; i < n; i++) if (!used[i] && (bi < 0 || best[i][0] < best[bi][0])) bi = i;
      used[bi] = true; edges.push([best[bi][1], bi]); for (var j = 0; j < n; j++) if (!used[j]) { var d = Math.hypot(g[j].x - g[bi].x, g[j].y - g[bi].y); if (d < best[j][0]) best[j] = [d, bi]; } }
    var path = g.map(function (p) { return 'M' + f1(p.x) + ' ' + f1(p.y) + 'h0.01'; }).join('') + edges.map(function (e) { return 'M' + f1(g[e[0]].x) + ' ' + f1(g[e[0]].y) + 'L' + f1(g[e[1]].x) + ' ' + f1(g[e[1]].y); }).join('');
    if (col === '~path') return path;
    return '<g filter="url(#hgoo)"><path class="hedge" d="' + path + '" fill="transparent" stroke="#3a0000" stroke-width="' + f1(2 * R + 3) + '" stroke-linecap="round" stroke-linejoin="round"/></g>' +
      '<g filter="url(#hgoo)"><path class="hfill" d="' + path + '" fill="transparent" stroke="' + col + '" stroke-width="' + f1(2 * R) + '" stroke-linecap="round" stroke-linejoin="round"/></g>';
  }
  // Continuous density (Gaussian kernel, sigma 13 px) painted to a canvas and embedded as an image: clear where
  // there are no shots, light -> dark red with density. Hot-spot tags at local density peaks (>= 30% of the max).
  function heatGradient(svg, pts, CL) {
    var vb = svg.viewBox.baseVal, W = vb.width, H = vb.height, OX = vb.x || 0, OY = vb.y || 0, S = 3, gw = Math.ceil(W / S), gh = Math.ceil(H / S), sig = 6 + 3.4 * (CL || 3), D = new Float32Array(gw * gh), mx = 0; // v124: OX/OY = cropped viewBox origin (proximity page)
    for (var y = 0; y < gh; y++) for (var x = 0; x < gw; x++) { var v = 0, px = OX + x * S + S / 2, py = OY + y * S + S / 2;
      for (var i = 0; i < pts.length; i++) { var dx = px - pts[i].x, dy = py - pts[i].y, q = dx * dx + dy * dy; if (q < 9 * sig * sig) v += Math.exp(-q / (2 * sig * sig)); }
      D[y * gw + x] = v; if (v > mx) mx = v; }
    var cv = document.createElement('canvas'); cv.width = gw; cv.height = gh; var cx = cv.getContext('2d'), im = cx.createImageData(gw, gh);
    // classic click-heat-map ramp: transparent -> blue -> cyan -> green -> yellow -> orange -> red (densest)
    var RB = [[0, [0, 0, 255]], [0.12, [0, 60, 255]], [0.3, [0, 220, 255]], [0.5, [0, 230, 60]], [0.68, [255, 240, 0]], [0.84, [255, 140, 0]], [1, [230, 0, 0]]];
    for (var k = 0; k < D.length; k++) { var t = mx ? D[k] / mx : 0, a = t < 0.02 ? 0 : Math.min(0.78, 0.18 + t * 0.75) * Math.min(1, t / 0.08), j = 1;
      while (j < RB.length - 1 && t > RB[j][0]) j++; var u = Math.max(0, Math.min(1, (t - RB[j - 1][0]) / (RB[j][0] - RB[j - 1][0])));
      for (var ch = 0; ch < 3; ch++) im.data[k * 4 + ch] = Math.round(RB[j - 1][1][ch] + (RB[j][1][ch] - RB[j - 1][1][ch]) * u); im.data[k * 4 + 3] = Math.round(a * 255); }
    cx.putImageData(im, 0, 0);
    var o = '<image id="heatgrad" href="' + cv.toDataURL('image/png') + '" x="' + OX + '" y="' + OY + '" width="' + W + '" height="' + H + '" preserveAspectRatio="none"/>';
    var peaks = [];
    for (y = 1; y < gh - 1; y++) for (x = 1; x < gw - 1; x++) { var c = D[y * gw + x]; if (c < Math.min(0.3 * mx, 0.6)) continue; var top = true;
      for (var yy = -4; yy <= 4 && top; yy++) for (var xx = -4; xx <= 4; xx++) { var Y = y + yy, X = x + xx; if ((yy || xx) && Y >= 0 && X >= 0 && Y < gh && X < gw && D[Y * gw + X] > c) { top = false; break; } }
      if (top) peaks.push([OX + x * S + S / 2, OY + y * S + S / 2, c]); }
    // one hot spot per blob: a flat or twin-topped peak (2+ shots at the same spot) yields several local maxima -> keep the
    // strongest and drop any within 1.5 sigma of a kept one; each shot then belongs to its nearest kept peak (counted once)
    peaks.sort(function (a, b) { return b[2] - a[2]; });
    var keep = []; peaks.forEach(function (p) { if (!keep.some(function (k) { return Math.hypot(k[0] - p[0], k[1] - p[1]) < 1.5 * sig; })) keep.push(p); });
    keep = keep.slice(0, 12);
    var own = keep.map(function () { return []; });
    pts.forEach(function (q) { var bi = -1, bd = 2 * sig; keep.forEach(function (k, i) { var d = Math.hypot(q.x - k[0], q.y - k[1]); if (d <= bd) { bd = d; bi = i; } }); if (bi >= 0) own[bi].push(q); });
    var boxes = [], n = 0;
    keep.forEach(function (p, i) { var near = own[i]; if (!near.length) return; n++; if (view.map === 'fw') return; // tee map: no hot-spot labels
      o += heatTag('hotspot', near.length, p[0], p[1], heatLabel(near), boxes, W, H, OX, OY); });
    return { svg: o, peaks: n };
  }
  // Tag placement: try spots around the anchor (nearest first); never over another tag; if the tag ends up
  // away from its anchor, a thin leader line joins them.
  function heatTag(cls, n, ax, ay, t, boxes, W, H, OX, OY) {
    OX = OX || 0; OY = OY || 0; // v124: viewBox origin (the proximity page crops the top)
    var w = t.length * 6.2 + 10, hh = 18, c = [], best = null;
    [0, 1, 2, 3, 4].forEach(function (ring) { var d = 16 + ring * 22;
      [[0, -1], [0, 1], [1, 0], [-1, 0], [1, -1], [-1, -1], [1, 1], [-1, 1]].forEach(function (v) { c.push([ax + v[0] * (d + (v[0] ? w / 2 : 0)) - w / 2, ay + v[1] * d - hh / 2]); }); });
    for (var i = 0; i < c.length; i++) { var x = Math.max(OX + 3, Math.min(OX + W - 3 - w, c[i][0])), y = Math.max(OY + 3, Math.min(OY + H - 3 - hh, c[i][1]));
      if (!boxes.some(function (b) { return x < b[2] + 2 && x + w > b[0] - 2 && y < b[3] + 2 && y + hh > b[1] - 2; })) { best = [x, y]; break; } }
    if (!best) best = [Math.max(OX + 3, Math.min(OX + W - 3 - w, ax - w / 2)), Math.max(OY + 3, ay - 30)];
    var x0 = best[0], y0 = best[1]; boxes.push([x0, y0, x0 + w, y0 + hh]);
    var nx = Math.max(x0, Math.min(x0 + w, ax)), ny = Math.max(y0, Math.min(y0 + hh, ay)), far = Math.hypot(nx - ax, ny - ay) > 18;
    return '<g class="' + cls + '" data-n="' + n + '"' + (far ? ' data-leader="1"' : '') + '>' + (far ? '<line class="leader" x1="' + f1(ax) + '" y1="' + f1(ay) + '" x2="' + f1(nx) + '" y2="' + f1(ny) + '" stroke="#3a0000" stroke-width="1.2"/>' : '') +
      '<circle cx="' + f1(ax) + '" cy="' + f1(ay) + '" r="2.5" fill="#fff" stroke="#3a0000"/><rect x="' + f1(x0) + '" y="' + f1(y0) + '" width="' + f1(w) + '" height="' + hh + '" rx="9" fill="#fff" fill-opacity=".95" stroke="#7a2a00"/>' +
      '<text x="' + f1(x0 + w / 2) + '" y="' + f1(y0 + 13) + '" text-anchor="middle" font-size="11" font-weight="900" fill="#7a2a00">' + esc(t) + '</text></g>';
  }
  function heatIslands(pts, link) {
    var id = pts.map(function (_, i) { return i; }), find = function (i) { while (id[i] !== i) i = id[i] = id[id[i]]; return i; };
    for (var i = 0; i < pts.length; i++) for (var j = i + 1; j < pts.length; j++) if (Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y) <= link) id[find(i)] = find(j);
    var g = {}; pts.forEach(function (p, i) { (g[find(i)] = g[find(i)] || []).push(p); });
    return Object.keys(g).map(function (k) { return g[k]; }).sort(function (a, b) { return b.length - a.length; });
  }
  // tee-shot map: a hot spot's count + fairway share (its average distance would mislead: hits and misses mix); else avg distance + count
  function heatLabel(g) { var n = g.length + ' shot' + (g.length === 1 ? '' : 's');
    if (view.map === 'prox' || view.map === 'gir') return heatFmt(g); // the yardage rail already gives the counts
    if (view.map === 'fw') return n + ' · ' + Math.round(100 * g.filter(function (p) { return p.fw === '1'; }).length / g.length) + '% fairway';
    return heatFmt(g) + ' · ' + n; }
  function heatFmt(list) { // average distance; yards when every shot is off the green in yd, else feet
    var yd = list.every(function (p) { return p.u === 'yd'; }), v = list.reduce(function (a, p) { return a + (yd ? p.d : p.u === 'yd' ? p.d * 3 : p.d); }, 0) / list.length;
    return Math.round(v) + (yd ? ' yd' : '\u2019'); // feet as 17’ (right single quote renders in every font)
  }
  function applyHeat(root) {
    var mv = root || document.getElementById('mapview'); if (!mv || !HEAT_MAPS[view.map]) return;
    var svg = mv.querySelector('#' + HEAT_MAPS[view.map]); if (!svg || svg.getAttribute('data-mode') === 'all') return; // v117: no heat layer on the All putts lines
    var C = heatCenter(svg, view.map), NS = 'http://www.w3.org/2000/svg', pts = [];
    var noDir = 0; // markers with no direction entered: real shots, but no position -> left off the heat map (and said so)
    svg.querySelectorAll('[data-hd]').forEach(function (e) {
      var k = (e.getAttribute('data-kind') || '') + (e.getAttribute('data-class') || ''); if (/nodir/.test(k)) { noDir++; return; }
      var b = e.getBBox(); pts.push({ x: b.x + b.width / 2, y: b.y + b.height / 2, d: +e.getAttribute('data-hd') || 0, u: e.getAttribute('data-hu') || 'ft', fw: e.getAttribute('data-fw') });
    });
    var multi = view.mapScope === 'all' && savedRounds().length > 1, mode = view.heat === 'isl' ? 'grad' : view.heat || (multi || pts.length > 15 ? 'grad' : 'dots'), on = mode !== 'dots';
    var tg = document.createElement('div'); tg.className = 'seg heattog'; tg.id = 'heattog';
    tg.innerHTML = [['dots', 'Dots'], ['grad', 'Gradient']].map(function (b) { return '<button data-act="heat" data-v="' + b[0] + '" class="' + (mode === b[0] ? 'sel' : '') + '" aria-pressed="' + (mode === b[0]) + '"' + (pts.length || b[0] === 'dots' ? '' : ' disabled') + '>' + b[1] + '</button>'; }).join('');
    var anc = svg; while (anc.parentNode && anc.parentNode !== mv) anc = anc.parentNode;
    var slot = mv.querySelector('#heatslot'); if (slot) slot.appendChild(tg); else anc.parentNode.insertBefore(tg, anc); // v124: proximity page puts Dots / Gradient beside 'Hit from'
    if (on && pts.length) { var sl = document.createElement('div'); sl.className = 'heatclus'; sl.id = 'heatclus';
      var CL = heatClus(), U0 = pts.every(function (p) { return p.u === 'yd'; }) ? 'yd' : 'ft';
      sl.innerHTML = '<label for="clusr"><b>Cluster</b> <span>tight</span></label><input type="range" id="clusr" min="1" max="10" step="1" value="' + CL + '" aria-label="Cluster distance"><span>loose</span> <b id="clusv">' + CL + ' ' + U0 + '</b>';
      anc.parentNode.insertBefore(sl, anc.nextSibling); }
    if (!on || !pts.length) return;
    svg.classList.add('heat');
    var h = '<defs><filter id="hgoo" filterUnits="userSpaceOnUse" x="-2000" y="-2000" width="6000" height="6000"><feGaussianBlur in="SourceGraphic" stdDeviation="4.5" result="b"/><feColorMatrix in="b" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9"/></filter></defs>';
    // blobs are drawn per island below (after islands are known)
    var VW = svg.viewBox.baseVal.width, VH = svg.viewBox.baseVal.height, CL = heatClus();
    var isl = heatIslandsReal(pts, heatReal(pts, C), CL), boxes = [], lone = 0, tagged = 0;
    if (mode === 'grad') { var GR = heatGradient(svg, pts, CL); h += GR.svg; isl = []; tagged = GR.peaks; }
    else {
    // one red ramp, light -> dark by the island's share of all shots; crisp thin border around each island (union of discs)
    var ramp = function (t) { var a = [253, 224, 218], b = [139, 0, 0]; return 'rgb(' + a.map(function (v, i) { return Math.round(v + (b[i] - v) * t); }).join(',') + ')'; };
    var maxShare = Math.max.apply(null, isl.map(function (g) { return g.length; })) / pts.length;
    isl.forEach(function (g) { var share = g.length / pts.length, t = maxShare > 0 ? Math.min(1, 0.15 + 0.85 * share / maxShare) : 1, col = ramp(t);
      h += '<g class="hisland" data-n="' + g.length + '" data-share="' + share.toFixed(3) + '" data-col="' + col + '">' +
        islandShape(g, col) + g.map(function (p) { return '<circle class="hblob" cx="' + f1(p.x) + '" cy="' + f1(p.y) + '" r="1.6" fill="#3a0000" fill-opacity="0"/>'; }).join('') + '</g>'; });
    lone = isl.filter(function (g) { return g.length === 1; }).length; tagged = isl.length - lone;
    isl.forEach(function (g, i) {
      if (g.length === 1 && tagged) { h += '<g class="island lone" data-n="1"></g>'; return; }
      var mx = g.reduce(function (a, p) { return a + p.x; }, 0) / g.length, my = g.reduce(function (a, p) { return a + p.y; }, 0) / g.length;
      var cp = g.reduce(function (b, p) { return Math.hypot(p.x - mx, p.y - my) < Math.hypot(b.x - mx, b.y - my) ? p : b; }, g[0]); // anchor on a real shot of the island
      h += heatTag('island', g.length, cp.x, cp.y, heatFmt(g) + ' · ' + g.length + (g.length === 1 ? ' shot' : ' shots'), boxes, VW, VH, svg.viewBox.baseVal.x, svg.viewBox.baseVal.y);
    });
    }
    // average finish (all plotted shots): pixel mean for the marker, real distances for the words
    var ax = 0, ay = 0, lr = 0, lg = 0, yd = pts.every(function (p) { return p.u === 'yd'; });
    pts.forEach(function (p) { ax += p.x; ay += p.y; var dx = p.x - C[0], dy = C[1] - p.y, L = Math.hypot(dx, dy) || 1, d = yd ? p.d : p.u === 'yd' ? p.d * 3 : p.d; lr += d * dx / L; lg += d * dy / L; });
    ax /= pts.length; ay /= pts.length; lr /= pts.length; lg /= pts.length;
    // putt-start map: putts start all around the cup, so their average POSITION cancels out near the hole -> no ⊕ there; report the mean distance instead
    var puttStart = view.map === 'putt';
    // ⊕ average POSITION only where shots lean one way (approach misses); where shots surround the hole it cancels out -> mean raw distance instead
    var avgPos = view.map === 'miss';
    var allM = [].slice.call(svg.querySelectorAll('[data-hd]')), ydAll = allM.every(function (e) { return e.getAttribute('data-hu') === 'yd'; }),
      meanD = allM.length ? allM.reduce(function (a, e) { var v = +e.getAttribute('data-hd') || 0; return a + (ydAll ? v : e.getAttribute('data-hu') === 'yd' ? v * 3 : v); }, 0) / allM.length : 0;
    var AVG_NAME = { gir: 'Average proximity', prox: 'Average proximity', pin: 'Average proximity', club: 'Average distance from the hole', pmiss: 'Average miss distance' };
    if (avgPos) h += '<g id="heatavg"><circle cx="' + f1(ax) + '" cy="' + f1(ay) + '" r="9" fill="none" stroke="#000" stroke-width="3"/><circle cx="' + f1(ax) + '" cy="' + f1(ay) + '" r="9" fill="none" stroke="#fff" stroke-width="1.2"/>' +
      '<path d="M' + f1(ax - 15) + ' ' + f1(ay) + ' h30 M' + f1(ax) + ' ' + f1(ay - 15) + ' v30" stroke="#000" stroke-width="2.4"/></g>';
    var g = document.createElementNS(NS, 'g'); g.setAttribute('id', 'heatlayer'); g.innerHTML = h; svg.appendChild(g);
    var d1 = svg.querySelector('#d1ring'); if (d1) svg.appendChild(d1); var cr = svg.querySelector('#clubrings'); if (cr) { var tag1 = [].filter.call(g.children, function (e) { return e.querySelector && e.querySelector(':scope > rect[rx="9"]'); })[0]; if (tag1) g.insertBefore(cr, tag1); else svg.appendChild(cr); } // v119: club yardage rings above the gradient, below its tags // benchmark ring stays above the heat
    var U = yd ? ' yd' : ' ft', part = function (v, a, b) { return Math.round(Math.abs(v)) ? Math.round(Math.abs(v)) + U + ' ' + (v > 0 ? a : b) : ''; };
    var words = [part(lg, 'long', 'short'), part(lr, 'right', 'left')].filter(Boolean).join(', ');
    var sm = document.createElement('p'); sm.className = 'heatsum'; sm.id = 'heatsum';
    var fwMap = view.map === 'fw', fwN = pts.filter(function (p) { return p.fw === '1'; }).length;
    sm.innerHTML = fwMap ? '<b>Tee shots on the heat map:</b> ' + pts.length + '.' : (puttStart ? '<b>Average ' + ({ '2': 'second-putt', '3': '3rd+ putt' }[view.puttN] || 'first-putt') + ' distance:</b> ' + (function () { var PL = puttData().list, m = PL.length ? PL.reduce(function (t, p) { return t + Number(p.ft); }, 0) / PL.length : 0; /* simple mean of the entered starting distances of every putt on this map */
        return (Math.round(m * 10) / 10) + ' ft · ' + PL.length + ' putt' + (PL.length === 1 ? '' : 's'); })() :
      (avgPos ? '<b>⊕ Average finish:</b> ' + (words ? words + ' of the hole' : 'centred on the hole') : '<b>' + (AVG_NAME[view.map] || 'Average distance') + ':</b> <span id="heatmean" data-v="' + (Math.round(meanD * 10) / 10) + '">' + Math.round(meanD) + (ydAll ? ' yd' : ' ft') + '</span>') + ' · ' + (avgPos ? pts.length : allM.length) + ' shot' + ((avgPos ? pts.length : allM.length) === 1 ? '' : 's')) + (mode === 'grad' ? (tagged ? (puttStart ? ' · ' : ' – ') + tagged + ' hot spot' + (tagged === 1 ? '' : 's') : '') : tagged > 1 || (tagged && lone) ? ' – ' + tagged + ' cluster' + (tagged === 1 ? '' : 's') + (lone ? ' + ' + lone + ' single shot' + (lone === 1 ? '' : 's') + ' (no tag)' : '') : '') + '.';
    if (noDir) { var what = view.map === 'gir' ? 'GIR' : view.map === 'fw' ? 'miss' : view.map === 'putt' ? 'putt' : 'shot', pl = noDir === 1 ? '' : (what === 'miss' ? 'es' : 's');
      sm.innerHTML = sm.innerHTML.replace(/\.$/, '') + ' <span id="heatnodir" data-n="' + noDir + '">(+ ' + noDir + ' ' + what + pl + ' with no ' + (view.map === 'fw' ? 'side' : 'direction') + ' entered – not on the heat map)</span>.'; }
    anc.parentNode.insertBefore(sm, anc.nextSibling);
    var lg2 = document.createElement('p'); lg2.className = 'help heatnote'; lg2.id = 'heatnote';
    lg2.innerHTML = mode === 'grad' && view.map === 'fw' ? '<span class="ramp rainbow" aria-hidden="true"></span> Gradient: where your tee shots (par 4s and 5s) finished – blue = a few, then green, yellow, red = most. The app records how far each drive went, where it finished (fairway, rough, bunker, hazard, trees, OB) and the side you missed – not the exact spot – so shots are placed by distance, lie and side: fairway hits in the fairway, rough just off it, bunkers / hazards / trees further out, OB at the white line (OB length is unknown, drawn at 250 yd). Misses with no side entered are left off the heat map. The row across the top gives the share of tee shots missed left, hit in the fairway and missed right (misses with no side entered count in the total only). Layup tee shots are left off this map and out of its percentages (they still count in your other stats). No ⊕: a left/right average would cancel out.' : mode === 'grad' ? '<span class="ramp rainbow" aria-hidden="true"></span> Gradient: a smooth density map of where the shots finished – clear = none, blue = a few, then green, yellow, red = most. One white tag per hot spot (average distance to the hole · shots in it). Cluster slider: tight = more, smaller hot spots; loose = fewer, wider ones. ' + (puttStart ? 'No ⊕ here: putts start all around the hole, so an average position would cancel out – the summary gives the average distance instead. ' : (avgPos ? '⊕ = average finish of all shots shown (which way your misses lean). ' : 'The average in the summary is the plain average distance from the hole of every shot – no ⊕ here, because shots all around the hole would average out to the middle. ')) + 'Shots with no direction entered are left out.' : '<span class="ramp" aria-hidden="true"></span> Islands: each island is shaded by its share of the shots – light = few, dark red = most. Each white tag is one cluster – shots within 3 ft of each other (3 yd off the green), clusters less than 2 ft apart merged – with its average distance to the hole · number of shots. Single, isolated shots get no tag. ⊕ = average finish of all shots shown. Shots with no direction entered are left out.';
    sm.parentNode.insertBefore(lg2, sm.nextSibling);
  }
  // ---------- Club performance (app only): everything from where the ball FINISHED (next row's distance + direction) ----------
  var DIR_LG = { long: 1, longleft: 1, longright: 1, short: -1, shortleft: -1, shortright: -1, left: 0, right: 0 };
  var DIR_LR = { left: -1, longleft: -1, shortleft: -1, right: 1, longright: 1, shortright: 1, long: 0, short: 0 };
  function clubShots(all) {
    // v266 (Scott: "a 196 club from 250 should not be included"): short / long (Bias, the finish picture) only counts shots that could reach the
    // pin – within the club's bag carry + REACH_ROLL yd, from 30 yd and in, or from the green; a club with no carry: only the hole's regulation approach
    var out = [], CAR = {}; (bag().clubs || []).forEach(function (c) { if (c && c.code && Number(c.carry) > 0) CAR[String(c.code).toLowerCase()] = Number(c.carry); });
    (all ? savedRounds() : [round()]).forEach(function (r) { r.holes.forEach(function (h, hi) {
      if (!h.rows || h.nostats) return; var a = SG.analyzeHole(h, blOf(r)); if (!a.complete) return; // v256: the round's own benchmark (was PGA Tour), so clubs add up to Round stats
      a.shots.forEach(function (s) { if (!s.club) return;
        var holed = s.end.lie === 'holed', ob = s.ob, yd = holed ? 0 : s.end.lie === 'green' ? s.end.dist / 3 : s.end.dist, d = s.dir || '';
        var c = Math.SQRT1_2, diag = DIR_LG[d] && DIR_LR[d], car = CAR[String(s.club).toLowerCase()];
        var reach = s.start.lie === 'green' || s.start.dist <= 30 || (car ? s.start.dist <= car + REACH_ROLL : !!(a.appr && a.appr.shot === s.n));
        var wide = !holed && !ob && s.cat !== 'tee' && s.end.lie !== 'green' && yd > FAR_FIN_YD; // v268 (Scott): finished 30+ yd off the green – likely a punch-out, left out of the picture / averages
        out.push({ r: r, hole: hi + 1, s: s, club: s.club, holed: holed, ob: ob, yd: yd, dir: d, green: holed || s.end.lie === 'green',
          tee: s.cat === 'tee', reach: reach, wide: wide, lg: ob || !d || s.cat === 'tee' || !reach || wide ? null : DIR_LG[d] * yd * (diag ? c : 1), lr: ob || !d || s.cat === 'tee' || !reach || wide ? null : DIR_LR[d] * yd * (diag ? c : 1), sg: s.sg, layup: !!s.layup, cat: s.cat, par: Number(h.par),
          reg: !!(a.appr && a.appr.shot === s.n), gir: !!(a.appr && a.appr.shot === s.n && a.appr.gir), proxFt: a.appr && a.appr.shot === s.n ? a.appr.proxFt : null }); // v118: the hole's regulation approach (Proximity / GIR rule)
      });
    }); });
    return out;
  }
  var FAR_FIN_YD = 40; // v268: a finish more than ~30 yd off the green (40 yd from the pin) is a punch-out / recovery, not a miss of the green
  var REACH_ROLL = 15; // v266: yards of run-out on top of the bag carry that still count as able to reach the green
  function clubStats(list) {
    var dl = list.filter(function (x) { return x.lg != null; }), n = list.length, avg = function (k) { return dl.length ? dl.reduce(function (a, x) { return a + x[k]; }, 0) / dl.length : null; };
    var lg = avg('lg'), lr = avg('lr');
    return { n: n, lg: lg, lr: lr, nDir: dl.length, green: list.filter(function (x) { return x.green; }).length, ob: list.filter(function (x) { return x.ob; }).length,
      sg: list.reduce(function (a, x) { return a + (x.layup ? 0 : x.sg); }, 0), sgN: list.filter(function (x) { return !x.layup; }).length,
      bias: lg != null && Math.abs(lg) > 5 ? (lg > 0 ? 'long' : 'short') : '', far: list.filter(function (x) { return !x.tee && !x.ob && !x.reach; }).length, wide: list.filter(function (x) { return !x.tee && !x.ob && x.reach && x.wide; }).length };
  }
  function clubSVG(list) {
    var C = 180, CY = 200, pts = list.filter(function (x) { return !x.ob && !x.tee && x.reach && !x.wide && (x.dir || x.holed); }), mx = Math.max(20, Math.max.apply(null, pts.map(function (x) { return x.yd * 3; }).concat([0])));
    // v120: the scale is in FEET – rings every 10 ft up to 60 ft; bigger spreads use 20 ft rings (to 120 ft), then 50 ft, so it never gets crowded. K = px per foot.
    var step = mx <= 60 ? 10 : mx <= 120 ? 20 : 50, max = Math.ceil(mx / step) * step, K = 160 / max, G = Math.max(6, 30 * K);
    var o = '<svg id="clubmap" viewBox="0 0 360 400" role="img" aria-label="Where shots with this club finished"><rect width="360" height="400" fill="#f6f8f4"/>' +
      '<circle cx="' + C + '" cy="' + CY + '" r="' + f1(Math.min(G, 160)) + '" fill="#e3f0dc" stroke="#8fae86" stroke-width="1.5"/><g id="clubrings">';
    // v119: yardage rings readable on a phone – 1.5px green-grey, inner rings dashed, the outer ring a solid edge; labels 11.5px with a soft halo
    for (var f = step; f <= max; f += step) o += '<circle class="cring" data-ft="' + f + '" cx="' + C + '" cy="' + CY + '" r="' + f1(f * K) + '" fill="none" stroke="#7f9a86" stroke-width="1.5"' + (f < max ? ' stroke-dasharray="5 4"' : '') + '/>';
    for (f = step; f <= max; f += step) o += '<text class="cringl" x="' + f1(C + f * K * 0.707 + 4) + '" y="' + f1(CY + f * K * 0.707 + 13) + '" font-size="11.5" font-weight="400" fill="#3f5246" stroke="#f6f8f4" stroke-width="3" stroke-linejoin="round" paint-order="stroke">' + f + ' ft</text>';
    o += '</g>';
    o += '<line x1="' + C + '" y1="' + CY + '" x2="' + C + '" y2="' + (CY - 24) + '" stroke="#2b3944" stroke-width="1"/><path d="M' + C + ' ' + (CY - 24) + ' l11 4 l-11 4z" fill="#c4574f"/><circle cx="' + C + '" cy="' + CY + '" r="3" fill="#2b3944"/>' +
      '<text x="180" y="16" text-anchor="middle" font-size="11" font-weight="400" fill="#4b5866">LONG ↑</text><text x="180" y="394" text-anchor="middle" font-size="11" font-weight="400" fill="#4b5866">SHORT ↓ (toward you)</text>' +
      '<text x="6" y="' + (CY - 6) + '" font-size="11" font-weight="400" fill="#4b5866">L</text><text x="354" y="' + (CY - 6) + '" text-anchor="end" font-size="11" font-weight="400" fill="#4b5866">R</text>';
    var seen = {}, nHoled = pts.filter(function (x) { return x.holed; }).length;
    pts.forEach(function (x) {
      if (x.holed) return; // v267: holed shots are one ball in the cup with a count (they used to line up beside it)
      var k = x.dir + Math.round(x.yd), j = seen[k] = (seen[k] || 0) + 1, p = pt(C, CY, Math.max(4, Math.min(x.yd * 3, max) * K), SG.DIR_ANGLE[x.dir] + (j - 1) * 7);
      var col = x.holed ? '#ffd23f' : x.green ? '#fff' : '#d0213a';
      o += '<circle class="cdot" data-hd="' + Math.round(x.yd * 3) + '" data-hu="ft" data-hole="' + x.hole + '" cx="' + f1(p[0]) + '" cy="' + f1(p[1]) + '" r="5" fill="' + col + '" stroke="#2b3944" stroke-width="1"/>';
    });
    if (nHoled) o += '<g id="clubholed"><circle class="cdot holed" data-n="' + nHoled + '" cx="' + C + '" cy="' + CY + '" r="6" fill="#ffd23f" stroke="#2b3944" stroke-width="1"/>' + (nHoled > 1 ? '<text x="' + (C + 10) + '" y="' + (CY + 16) + '" font-size="12" font-weight="700" fill="#2b3944" stroke="#f6f8f4" stroke-width="3" paint-order="stroke">' + nHoled + ' holed</text>' : '') + '</g>';
    return o + '</svg>';
  }
  // v267 (Scott: "just show first putts – that's what is actionable"): the putter's picture is where each FIRST putt finished around the hole
  // (no lines), scaled to the furthest finish; holed first putts are one ball in the cup with a count; red = a hole where you took 3+ putts.
  function firstPutts(list) { var seen = {}; return list.filter(function (x) { if (x.s.start.lie !== 'green' || x.ob) return false; var k = x.r.id + '|' + x.hole; if (seen[k]) return false; seen[k] = 1; return true; }); }
  function putterSVG(list, three) { // v267 (Scott): first putts – white = where it started, black = where it finished; red ring = 3 ft
    // v268 (Scott: "a little hard to read"): distance from the hole on a square-root scale, so the short leaves near the cup spread out while a 50 ft
    // start still fits; holed count in the key (not on the cup); a putt left outside 3 ft gets a line that bends round the other balls
    var C = 180, CY = 205, P = firstPutts(list), left = P.filter(function (x) { return !x.holed && x.s.ang != null && x.dir; }), noDir = P.filter(function (x) { return !x.holed && !(x.s.ang != null && x.dir); }).length;
    var mx = Math.max(6, Math.max.apply(null, P.map(function (x) { return Number(x.s.start.dist) || 0; }).concat([0]))), RM = 160;
    var RINGS = [5, 10, 20, 30, 40, 60, 80, 100].filter(function (f) { return f < mx * 0.97; }), max = mx, R = function (ft) { return RM * Math.sqrt(Math.max(0, Math.min(ft, max)) / max); };
    var o = '<svg id="clubmap" class="puttmap" viewBox="0 0 360 400" role="img" aria-label="Your first putts: where each started and finished"><rect width="360" height="400" fill="#f6f8f4"/>' +
      '<circle cx="' + C + '" cy="' + CY + '" r="' + RM + '" fill="#e3f0dc" stroke="#8fae86" stroke-width="1.5"/><g id="clubrings">';
    RINGS.concat([Math.round(max)]).forEach(function (f, k, A) { var r = R(f), last = k === A.length - 1; o += '<circle class="cring" data-ft="' + f + '" cx="' + C + '" cy="' + CY + '" r="' + f1(r) + '" fill="none" stroke="#7f9a86" stroke-width="1.1"' + (last ? ' stroke-opacity="0"' : ' stroke-dasharray="4 4"') + '/>' +
      '<text class="cringl" x="' + f1(C + r * 0.707 + 3) + '" y="' + f1(CY + r * 0.707 + 12) + '" font-size="10.5" fill="#3f5246" stroke="#f6f8f4" stroke-width="3" stroke-linejoin="round" paint-order="stroke">' + f + ' ft</text>'; });
    o += '</g><circle id="clubring3" cx="' + C + '" cy="' + CY + '" r="' + f1(R(3)) + '" fill="#fff" fill-opacity=".45" stroke="#d0213a" stroke-width="1.8"/>' + // 3 ft: an acceptable leave
      '<text x="180" y="16" text-anchor="middle" font-size="11" fill="#4b5866">BACK OF GREEN ↑</text><text x="180" y="396" text-anchor="middle" font-size="11" fill="#4b5866">FRONT ↓</text>';
    var seen = {}, place = function (ft, ang, tag) { var k = tag + Math.round(ft) + '@' + Math.round(ang / 15), j = seen[k] = (seen[k] || 0) + 1; return pt(C, CY, Math.max(3, R(ft)), ang + (j - 1) * 9); };
    var at = {}, dots = [], made = P.filter(function (x) { return x.holed; }).length;
    P.forEach(function (x) { var sp = place(Number(x.s.start.dist) || 0, x.s.fromAng != null ? x.s.fromAng : 270, 's'); at[x.r.id + '|' + x.hole] = sp; dots.push({ x: x, p: sp, k: 's' }); });
    left.forEach(function (x) { dots.push({ x: x, p: place(Number(x.s.end.dist) || 0, x.s.ang, 'e'), k: 'e' }); });
    // a line that misses the other balls: straight if it can, else the gentlest bend either side that clears them
    var curve = function (a, b) { var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, best = null;
      [0, 0.18, -0.18, 0.32, -0.32, 0.48, -0.48].forEach(function (bend) { var cx = (a[0] + b[0]) / 2 + nx * bend * L, cy = (a[1] + b[1]) / 2 + ny * bend * L, hits = 0;
        for (var t = 0.08; t < 0.93; t += 0.04) { var u = 1 - t, qx = u * u * a[0] + 2 * u * t * cx + t * t * b[0], qy = u * u * a[1] + 2 * u * t * cy + t * t * b[1];
          dots.forEach(function (d) { if (Math.hypot(d.p[0] - a[0], d.p[1] - a[1]) < 1 || Math.hypot(d.p[0] - b[0], d.p[1] - b[1]) < 1) return; if (Math.hypot(d.p[0] - qx, d.p[1] - qy) < 7) hits++; }); }
        if (!best || hits < best.h) best = { h: hits, c: [cx, cy] }; }); // ties keep the straighter line
      return best.c; };
    var lines = '';
    left.forEach(function (x) { var ft = Number(x.s.end.dist) || 0, sp = at[x.r.id + '|' + x.hole], ep = dots.filter(function (d) { return d.k === 'e' && d.x === x; })[0].p, r3 = three[x.r.id + '|' + x.hole];
      if (ft > 3 && sp) { var c = curve(sp, ep); lines += '<path class="cputt" data-hole="' + x.hole + '" d="M' + f1(sp[0]) + ' ' + f1(sp[1]) + ' Q' + f1(c[0]) + ' ' + f1(c[1]) + ' ' + f1(ep[0]) + ' ' + f1(ep[1]) + '" fill="none" stroke="' + (r3 ? '#d0213a' : '#2b3944') + '" stroke-opacity=".7" stroke-width="1.5"/>'; } }); // only leaves outside 3 ft
    var dot = function (d) { var x = d.x, r3 = three[x.r.id + '|' + x.hole], e = d.k === 'e'; return '<circle class="cdot ' + (e ? 'fp' : 'fps') + (r3 ? ' p3' : '') + '" data-hole="' + x.hole + '" cx="' + f1(d.p[0]) + '" cy="' + f1(d.p[1]) + '" r="' + (e ? 4.5 : 5) + '" fill="' + (e ? '#1b2329' : '#fff') + '" stroke="' + (r3 ? '#d0213a' : '#2b3944') + '" stroke-width="' + (r3 ? 2 : 1) + '"/>'; };
    o += lines + dots.filter(function (d) { return d.k === 's'; }).map(dot).join('') + '<circle cx="' + C + '" cy="' + CY + '" r="2.6" fill="#2b3944"/>' + (made ? '<circle class="cdot holed" data-n="' + made + '" cx="' + C + '" cy="' + CY + '" r="4.5" fill="#ffd23f" stroke="#2b3944" stroke-width="1"/>' : '') +
      dots.filter(function (d) { return d.k === 'e'; }).map(dot).join('');
    o += '<g id="clubkey" font-size="11" fill="#4b5866"><circle cx="14" cy="36" r="6" fill="none" stroke="#d0213a" stroke-width="1.8"/><text id="clubring3l" x="25" y="40" fill="#b3121f" font-weight="700">3 ft</text>' +
      '<circle cx="14" cy="54" r="4.5" fill="#fff" stroke="#2b3944"/><text x="25" y="58">start</text><circle cx="14" cy="70" r="4.5" fill="#1b2329"/><text x="25" y="74">finish</text>' +
      (made ? '<g id="clubholed"><circle cx="14" cy="86" r="4.5" fill="#ffd23f" stroke="#2b3944"/><text x="25" y="90">' + made + ' holed</text></g>' : '') + '</g>';
    if (noDir) o += '<text id="clubnodir" x="8" y="382" font-size="11" fill="#4b5866">+ ' + noDir + ' finish' + (noDir === 1 ? '' : 'es') + ' with no direction (not drawn)</text>';
    return o + '</svg>';
  }



  // v118: tee shots on par 4 / 5 with this club, from the same list the fairway map uses (S.teeMap: finished holes; layups left out of the %)
  function clubTees(all, club) {
    var L = [];
    (all ? savedRounds() : [round()]).forEach(function (r) { SG.summarize(r, 'pga').teeMap.forEach(function (m) { if (m.club === club) L.push(m); }); });
    var lay = L.filter(function (m) { return m.layup; }).length; L = L.filter(function (m) { return !m.layup; });
    var hit = L.filter(function (m) { return m.fairway; }).length, miss = L.filter(function (m) { return !m.fairway; });
    var left = miss.filter(function (m) { return m.side === 'L'; }).length, right = miss.filter(function (m) { return m.side === 'R'; }).length;
    return { n: L.length, hit: hit, left: left, right: right, noSide: miss.length - left - right, ob: miss.filter(function (m) { return m.kind === 'ob'; }).length, layups: lay, list: L };
  }
  function clubDrives(list) { // same rule as fwDrives (no OB / penalty / layup, a measurable length) but for this club's tee shots
    var d = list.filter(function (m) { return !m.layup && m.kind !== 'ob' && !m.pen && m.hit != null && isFinite(m.hit) && m.hit > 0; }).map(function (m) { return Number(m.hit); });
    return { n: d.length, d: d, avg: d.length ? Math.round(d.reduce(function (a, b) { return a + b; }, 0) / d.length) : null, max: d.length ? Math.round(Math.max.apply(null, d)) : null, min: d.length ? Math.round(Math.min.apply(null, d)) : null };
  }
  // v118: drive distance box plot – box = middle half (25th–75th percentile, linear interpolation), line = median, whiskers = shortest / longest, ◇ = average
  function clubQuart(d) { var s2 = d.slice().sort(function (a, b) { return a - b; }); return function (p) { var i = (s2.length - 1) * p, k = Math.floor(i); return s2[k] + (s2[Math.min(k + 1, s2.length - 1)] - s2[k]) * (i - k); }; }
  // v125: the box / whiskers / median / ◇ average for one set of distances (shared by Club performance and the Stats drive chart).
  // X = value -> x, yT / yB = top / bottom of the box, pre = id prefix (clubdist -> #clubdistbox, #clubdistmed …), c = colours
  function boxShapes(d, X, yT, yB, pre, c) {
    c = c || { line: '#3b82c4', fill: 'rgba(59,130,196,.16)', med: '#2f6aa3', mean: '#23313d' };
    var q = clubQuart(d), lo = d.reduce(function (a, b) { return Math.min(a, b); }), hi = d.reduce(function (a, b) { return Math.max(a, b); }), mean = d.reduce(function (a, b) { return a + b; }, 0) / d.length;
    var q1 = q(0.25), med = q(0.5), q3 = q(0.75), yM = (yT + yB) / 2, r = Math.round, o = '';
    if (d.length === 1) o += '<line id="' + pre + 'one" data-v="' + r(lo) + '" x1="' + X(lo) + '" y1="' + yT + '" x2="' + X(lo) + '" y2="' + yB + '" stroke="' + c.line + '" stroke-width="1.5"/>';
    else o += '<line id="' + pre + 'wl" data-v="' + r(lo) + '" x1="' + X(lo) + '" y1="' + yM + '" x2="' + X(q1) + '" y2="' + yM + '" stroke="' + c.line + '" stroke-width="1"/>' +
      '<line id="' + pre + 'wr" data-v="' + r(hi) + '" x1="' + X(q3) + '" y1="' + yM + '" x2="' + X(hi) + '" y2="' + yM + '" stroke="' + c.line + '" stroke-width="1"/>' +
      '<line class="cdcap" x1="' + X(lo) + '" y1="' + (yT + 2) + '" x2="' + X(lo) + '" y2="' + (yB - 2) + '" stroke="' + c.line + '" stroke-width="1"/><line class="cdcap" x1="' + X(hi) + '" y1="' + (yT + 2) + '" x2="' + X(hi) + '" y2="' + (yB - 2) + '" stroke="' + c.line + '" stroke-width="1"/>' +
      '<rect id="' + pre + 'box" data-q1="' + r(q1) + '" data-q3="' + r(q3) + '" x="' + X(q1) + '" y="' + yT + '" width="' + Math.max(1, X(q3) - X(q1)).toFixed(1) + '" height="' + (yB - yT) + '" fill="' + c.fill + '" stroke="' + c.line + '" stroke-width="1"/>' +
      '<line id="' + pre + 'med" data-v="' + r(med) + '" x1="' + X(med) + '" y1="' + yT + '" x2="' + X(med) + '" y2="' + yB + '" stroke="' + c.med + '" stroke-width="1.5"/>';
    var mx = +X(mean);
    return o + '<path id="' + pre + 'mean" data-v="' + r(mean) + '" d="M' + mx.toFixed(1) + ' ' + (yM - 4.5) + 'l4.5 4.5-4.5 4.5-4.5-4.5z" fill="#fff" stroke="' + c.mean + '" stroke-width="1"/>';
  }
  function clubDistCard(V, club, all) {
    var h = '<div class="clubcard" id="clubdistcard"><div class="cch"><span>' + (club === 'Driver' ? 'Drive distance' : esc(club) + ' off the tee') + tipBtn('clubdist', 'i', 'About this graph') + '</span><span class="ccv" id="clubdistn">' + (V.n ? 'n = ' + V.n : '') + '</span></div>' +
      tipText('clubdist', 'Every ' + esc(club) + ' tee shot on a par 4 or 5' + (all ? ' (all rounds)' : ' (this round)') + ': hole length minus the distance left for the next shot – the same drives as the Avg drive tile (OB, penalty and layup tee shots left out). ' +
        '<b>Box</b> = the middle half of the drives (25th to 75th percentile). <b>Line in the box</b> = median (half longer, half shorter). <b>Whiskers</b> = shortest and longest drive. <b>◇</b> = average. ' +
        'Percentiles use straight-line interpolation between drives; with fewer than 5 drives the box is only a rough guide' + (V.n === 1 ? ', and one drive is shown as a single line' : '') + '.');
    if (!V.n) return h + '<p class="ccnote" id="clubdistnone">–</p></div>';
    var q = clubQuart(V.d), lo = V.d.reduce(function (a, b) { return Math.min(a, b); }), hi = V.d.reduce(function (a, b) { return Math.max(a, b); }), mean = V.d.reduce(function (a, b) { return a + b; }, 0) / V.n;
    var q1 = q(0.25), med = q(0.5), q3 = q(0.75), span = Math.max(hi - lo, 10), step = span <= 35 ? 5 : span <= 90 ? 10 : span <= 180 ? 20 : 50;
    var a0 = Math.floor((lo - (hi - lo < 10 ? (10 - (hi - lo)) / 2 : 0)) / step) * step, a1 = Math.ceil((hi + (hi - lo < 10 ? (10 - (hi - lo)) / 2 : 0)) / step) * step; if (a1 === a0) a1 = a0 + step;
    var W = 358, x0 = 18, x1 = 340, yT = 10, yB = 50, yM = 30, X = function (v) { return (x0 + (v - a0) / (a1 - a0) * (x1 - x0)).toFixed(1); }, r = Math.round;
    var o = '<svg class="clubdist" id="clubdist" viewBox="0 0 ' + W + ' 92" width="100%" role="img" aria-label="' + esc(club) + ' distances: shortest ' + r(lo) + ', 25th percentile ' + r(q1) + ', median ' + r(med) + ', 75th percentile ' + r(q3) + ', longest ' + r(hi) + ', average ' + r(mean) + ' yards">';
    for (var t = a0; t <= a1 + 1e-9; t += step) o += '<line class="cdg" x1="' + X(t) + '" y1="2" x2="' + X(t) + '" y2="' + (yB + 8) + '" stroke="#e6eaee" stroke-width="1"/><text class="cdt" x="' + X(t) + '" y="' + (yB + 21) + '" text-anchor="middle">' + t + '</text>';
    o += '<line x1="' + x0 + '" y1="' + (yB + 8) + '" x2="' + x1 + '" y2="' + (yB + 8) + '" stroke="#b9c3cc" stroke-width="1"/>';
    o += boxShapes(V.d, X, yT, yB, 'clubdist');
    o += '<text class="cdax" x="' + ((x0 + x1) / 2) + '" y="' + (yB + 38) + '" text-anchor="middle">Yards</text></svg>';
    var sum = V.n === 1 ? '1 drive · ' + r(lo) + ' yd' : 'min ' + r(lo) + ' · median ' + r(med) + ' · avg ' + r(mean) + ' · max ' + r(hi) + ' yd';
    return h + o + '<p class="ccnote clubdistsum" id="clubdistsum">' + sum + '</p></div>';
  }
  function pctOf(k, n) { return n ? Math.round(100 * k / n) : null; }
  // Quick-view style tiles (the same look as the round's Quick view)
  function clubQV(id, lbl, val, sub, em, emCls) {
    return '<div class="qv" data-q="' + id + '"><span class="qvl">' + lbl + '</span><b>' + val + '</b><small>' + sub + '</small>' + (em != null ? '<em class="qvsg ' + (emCls || '') + '">' + em + '</em>' : '') + '</div>';
  }
  // v118: clean top-down fairway – left rough · fairway · right rough, each with its share of the tee shots (thin lines, light tints, exact numbers)
  function clubFairwaySVG(T) {
    var W = 358, H = 214, x0 = 8, x1 = 112, x2 = 246, x3 = 350, y0 = 26, y1 = 176;
    var reg = [['L', 'Left rough', x0, x1, T.left, '#f3f5f0'], ['F', 'Fairway', x1, x2, T.hit, '#e3f0dc'], ['R', 'Right rough', x2, x3, T.right, '#f3f5f0']];
    var s = '<svg class="clubfw" id="clubfw" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc('Tee shots: left rough ' + pctOf(T.left, T.n) + '%, fairway ' + pctOf(T.hit, T.n) + '%, right rough ' + pctOf(T.right, T.n) + '%') + '">';
    reg.forEach(function (g) { var cx = (g[2] + g[3]) / 2, p = pctOf(g[4], T.n);
      s += '<rect class="cfwreg" data-reg="' + g[0] + '" data-n="' + g[4] + '" data-pct="' + p + '" x="' + g[2] + '" y="' + y0 + '" width="' + (g[3] - g[2]) + '" height="' + (y1 - y0) + '" fill="' + g[5] + '"' + (g[0] === 'F' ? ' rx="0"' : '') + '/>' +
        '<text class="cfwh" x="' + cx + '" y="' + (y0 - 9) + '" text-anchor="middle">' + g[1] + '</text>' +
        '<text class="cfwp" id="cfwp' + g[0] + '" x="' + cx + '" y="' + (y0 + 70) + '" text-anchor="middle">' + p + '%</text>' +
        '<text class="cfwn" x="' + cx + '" y="' + (y0 + 90) + '" text-anchor="middle">' + g[4] + ' of ' + T.n + '</text>'; });
    // fairway edges + a faint centre line; the tee at the bottom
    s += '<rect x="' + x0 + '" y="' + y0 + '" width="' + (x3 - x0) + '" height="' + (y1 - y0) + '" fill="none" stroke="#a9b8a6" stroke-width="1.25"/>' +
      '<line class="cfwedge" x1="' + x1 + '" x2="' + x1 + '" y1="' + y0 + '" y2="' + y1 + '"/><line class="cfwedge" x1="' + x2 + '" x2="' + x2 + '" y1="' + y0 + '" y2="' + y1 + '"/>' +
      '<line x1="' + ((x1 + x2) / 2) + '" x2="' + ((x1 + x2) / 2) + '" y1="' + (y0 + 104) + '" y2="' + y1 + '" stroke="#98b38f" stroke-width="1.25" stroke-dasharray="4 4"/>' +
      '<circle cx="' + ((x1 + x2) / 2) + '" cy="' + (y1 + 14) + '" r="3" fill="#fff" stroke="#7d8b96" stroke-width="1"/><text class="cfwn" x="' + ((x1 + x2) / 2 + 9) + '" y="' + (y1 + 17.5) + '">tee</text>' +
      '<text class="cfwn" x="' + x0 + '" y="' + (H - 4) + '">' + (T.noSide ? T.noSide + ' missed with no side entered (not in left / right)' : '') + '</text>';
    return s + '</svg>';
  }
  function clubFairwayCard(T, club, all) {
    var h = '<div class="clubcard" id="clubfwcard"><div class="cch"><span>' + esc(club) + ' off the tee' + tipBtn('clubfw', 'i', 'About this picture') + '</span><span class="ccv" id="clubfwv">' + (T.n ? 'n = ' + T.n + (T.layups ? ' · ' + T.layups + ' layup' + (T.layups === 1 ? '' : 's') + ' out' : '') : '') + '</span></div>' +
      tipText('clubfw', 'Every ' + esc(club) + ' tee shot on a par 4 or 5' + (all ? ' in all rounds' : ' this round') + ' (finished holes). Layup tee shots are left out. Fairway = finished on the fairway or green with no penalty – the same rule as Fairways hit and Tee misses L / R on the round. Left / right comes from the Dir entered on the next shot' +
        (T.ob ? '; ' + T.ob + ' OB counted on its side' : '') + (T.noSide ? '; ' + T.noSide + ' miss' + (T.noSide === 1 ? '' : 'es') + ' with no side entered are in n but not in left / right' : '') + '.');
    if (!T.n) return h + '<p class="ccnote" id="clubfwnone">No tee shots on par 4s or 5s ' + (all ? 'yet' : 'this round') + '</p></div>';
    return h + clubFairwaySVG(T) + '</div>';
  }
  // v118: which tiles a club gets – by the bag's grouping (Driver / woods / hybrids + irons incl. PW, GW / wedges / putter)
  function clubKind(code) {
    var c = String(code), b = (bag().clubs || []).filter(function (x) { return String(x.code).toLowerCase() === c.toLowerCase(); })[0], cat = b && b.cat;
    if (/^driver$/i.test(c) || cat === 'd') return 'driver';
    if (/^\d+W$/i.test(c) || cat === 'fw') return 'wood';
    if (/^\d+[Hi]$/i.test(c) || /^(PW|GW)$/i.test(c) || cat === 'hy' || cat === 'ir') return 'iron';
    if (/^putter$/i.test(c) || cat === 'pt') return 'putter';
    return 'wedge';
  }
  function fmtProx(ft) { return ft == null ? '–' : ft >= 90 ? Math.round(ft / 3) + '<i class="qvu"> yd</i>' : Math.round(ft) + '<i class="qvu"> ft</i>'; }
  function clubHTML(all) {
    var L = clubShots(all), by = {}; L.forEach(function (x) { (by[x.club] = by[x.club] || []).push(x); });
    var B0 = BAG.pickerClubs(bag()).map(function (c) { return c.code; }), base = B0.length ? B0 : SG.CLUBS, order = base.concat(Object.keys(by).filter(function (c) { return base.indexOf(c) < 0; }).sort(function (a, b) { return BAG.rank(a) - BAG.rank(b); }));
    var used = order.filter(function (c) { return by[c]; });
    if (!used.length) return '<p class="clubempty" id="clubnone">No clubs entered yet' + (all ? '' : ' this round') + tipBtn('clubnone', 'i', 'How to add clubs') + '</p>' + tipText('clubnone', 'Pick a club under each shot when entering a hole, then come back here.');
    var cur = view.club && by[view.club] ? view.club : used.slice().sort(function (a, b) { return by[b].length - by[a].length; })[0], list = by[cur], st = clubStats(list), kind = clubKind(cur);
    var fmtD = function (v, a, b) { return v == null ? '–' : Math.abs(v * 3) < 0.5 ? 'on line' : Math.round(Math.abs(v * 3)) + ' ft ' + (v > 0 ? a : b); }; // v120: finish vs the pin in feet (st.lg / st.lr are yards)
    var pl = function (n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); };
    var o = '<div class="seg clubbtns" id="clubbtns">' + order.map(function (c) { var n = by[c] ? by[c].length : 0;
      return '<button data-act="clubsel" data-v="' + esc(c) + '" class="' + (c === cur ? 'sel' : '') + '"' + (n ? '' : ' disabled') + ' aria-pressed="' + (c === cur) + '">' + esc(c) + (n ? '<small> ' + n + '</small>' : '') + '</button>'; }).join('') + '</div>';
    var tees = list.filter(function (x) { return x.tee; }), T = clubTees(all, cur), tips = []; var bmk = all ? 'each round’s benchmark' : 'the ' + SG.baseline(blOf(round())).name + ' benchmark';
    var sgAll = clubQV('sg', 'Strokes gained', st.sgN ? '<span class="' + sgCls(st.sg) + '">' + fmtSG(st.sg) + '</span>' : '–', st.sgN ? fmtSG(st.sg / st.sgN) + ' per shot' : 'no shots counted', pl(st.sgN, 'shot'));
    var tilesH = '';
    if (kind === 'driver' || kind === 'wood') {
      var fwT = clubQV('fw', 'Fairways hit', T.n ? pctOf(T.hit, T.n) + '%' : '–', T.n ? T.hit + ' / ' + T.n + ' hit' : 'no tee shots', T.n ? 'L ' + T.left + ' · R ' + T.right : 'n = 0');
      if (kind === 'driver') { var V = clubDrives(T.list);
        tilesH = fwT + sgAll + clubQV('drive', 'Avg drive', V.n ? V.avg + '<i class="qvu"> yd</i>' : '–', V.n ? 'longest ' + V.max + ' yd' : 'no distances', V.n ? 'n = ' + V.n : null);
        tips.push('<b>Avg drive</b> = hole length minus the distance left for the next shot (no OB, penalty or layup tee shots).');
      } else { var fromFw = list.length - tees.length;
        tilesH = fwT + sgAll + clubQV('use', 'Shots', st.n, tees.length + ' off the tee', fromFw + ' from fairway / other'); }
      tips.unshift('<b>Fairways hit</b> counts only tee shots with ' + esc(cur) + ' on par 4s and 5s (layups left out), the same rule as the round’s Fairways hit. <b>Strokes gained</b> = every ' + esc(cur) + ' shot vs ' + bmk + ' (layups count 0).');
    } else if (kind === 'iron') {
      var A = list.filter(function (x) { return x.reg && !x.tee && !x.layup && x.s.start.lie !== 'green' && x.cat === 'approach'; }), g = A.filter(function (x) { return x.gir; }).length;
      var P = A.filter(function (x) { return x.proxFt != null; }), pAvg = P.length ? P.reduce(function (t, x) { return t + x.proxFt; }, 0) / P.length : null;
      var AP = list.filter(function (x) { return x.cat === 'approach' && !x.layup; }), aSG = AP.reduce(function (t, x) { return t + x.sg; }, 0);
      var fromY = A.length ? Math.round(A.reduce(function (t, x) { return t + x.s.start.dist; }, 0) / A.length) : null;
      tilesH = clubQV('gir', 'GIR', A.length ? pctOf(g, A.length) + '%' : '–', A.length ? g + ' / ' + A.length + ' greens' : 'no approaches', 'n = ' + A.length) +
        clubQV('sg', 'SG approach', AP.length ? '<span class="' + sgCls(aSG) + '">' + fmtSG(aSG) + '</span>' : '–', AP.length ? fmtSG(aSG / AP.length) + ' per shot' : 'no approach shots', pl(AP.length, 'shot')) +
        clubQV('prox', 'Proximity', fmtProx(pAvg), P.length ? 'avg to the pin' : 'no approaches', fromY != null ? 'from ' + fromY + ' yd avg' : null);
      tips.push('<b>GIR</b> and <b>Proximity</b> use only the hole’s real approach – the shot that could reach the green in regulation (a par-3 tee shot, the 2nd on a par 4, the 2nd or 3rd on a par 5) – when it was hit with ' + esc(cur) + '. Not tee shots on par 4/5, layups, chips from 30 yd and in or shots from the green. Proximity = distance to the pin after the shot (first-putt length on the green; yards × 3 off it; OB left out). <b>SG approach</b> = every ' + esc(cur) + ' shot in the Approach category vs ' + bmk + '.' +
        (tees.length ? ' ' + pl(tees.length, 'tee shot') + ' on par 4/5 with ' + esc(cur) + ' are in the shot list but not in these tiles.' : ''));
    } else if (kind === 'putter') { // v266: putts are the putter's by default now
      var PT = list.filter(function (x) { return x.s.start.lie === 'green'; }), mk = PT.filter(function (x) { return x.holed; }).length, ftAvg = PT.length ? PT.reduce(function (t, x) { return t + x.s.start.dist; }, 0) / PT.length : null;
      tilesH = sgAll + clubQV('n', 'Putts', PT.length, all ? 'all rounds' : 'this round', list.length > PT.length ? (list.length - PT.length) + ' from off the green' : null) +
        clubQV('made', 'Holed', PT.length ? pctOf(mk, PT.length) + '%' : '–', mk + ' / ' + PT.length + ' putts', ftAvg != null ? Math.round(ftAvg) + ' ft avg' : null);
      tips.push('<b>Strokes gained</b> = every putter shot vs ' + bmk + '. A shot from the green counts as the putter unless you picked another club. <b>Holed</b> = putts that went in.');
    } else {
      tilesH = sgAll + clubQV('n', 'Shots', st.n, all ? 'all rounds' : 'this round', null) +
        clubQV('green', 'On the green', st.n ? Math.round(st.green / st.n * 100) + '%' : '–', st.green + ' / ' + st.n + ' shots', null);
      tips.push('<b>Strokes gained</b> = every ' + esc(cur) + ' shot vs ' + bmk + '. <b>On the green</b> = shots that finished on the green or in the hole.');
    }
    o += '<div class="mapsum clubsum" id="mapsum"><span><b id="clubcur">' + esc(cur) + '</b> · <b>' + st.n + '</b> shot' + (st.n === 1 ? '' : 's') + (all ? ' in all rounds' : ' this round') + '</span>' + tipBtn('clubtiles', 'i', 'About these numbers') + '</div>' +
      tipText('clubtiles', tips.join(' ')) + '<div class="quickview clubqv" id="clubqv" data-kind="' + kind + '">' + tilesH + '</div>';
    if (kind === 'driver' || (kind === 'wood' && T.n)) { var VD = clubDrives(T.list); if (kind === 'driver' || VD.n) o += clubDistCard(VD, cur, all); o += clubFairwayCard(T, cur, all); }
    if (st.bias) o += '<p class="warnmsg clubwarn" id="clubbias">' + esc(cur) + ' finishes <b>' + Math.round(Math.abs(st.lg)) + ' yd ' + st.bias + '</b> on average' + tipBtn('clubbias', 'i', 'What to do') + '</p>' +
      tipText('clubbias', st.bias === 'short' ? 'Consider clubbing up or checking your yardage for it.' : 'Consider clubbing down for it.');
    // v267: holes with 3 or more putts (a red box round their putts in the list, red lines in the putter's picture)
    var three = {}, pc = {}; list.forEach(function (x) { if (x.s.start.lie === 'green') { var k = x.r.id + '|' + x.hole; pc[k] = (pc[k] || 0) + 1; } }); Object.keys(pc).forEach(function (k) { if (pc[k] >= 3) three[k] = pc[k]; });
    if (tees.length < list.length) {
      var FP = kind === 'putter' ? firstPutts(list) : null, stP = FP ? clubStats(FP) : st; // v267: the putter's picture and averages are first putts only
      o += '<div class="clubcard" id="clubdisp"><div class="cch"><span>' + (kind === 'putter' ? 'First putts' : 'Finish vs the pin') + tipBtn('clubdisp', 'i', 'About this picture') + '</span><span class="ccv">n = ' + (FP ? FP.length : list.length - tees.length) + '</span></div>' +
        tipText('clubdisp', kind === 'putter' ? 'Your first putts on each green: white = where the putt started, black = where it finished, back of the green at the top. The red ring is 3 ft – an acceptable leave; a putt that finished outside it gets a line from where it started to where it finished. Rings = feet from the hole on a stretched scale – the first few feet are drawn bigger so short leaves don’t pile up on the cup – out to the longest first putt; holed first putts are the yellow ball in the cup, counted in the key. Lines bend round other balls so they don’t look like they pass through them. A red outline = a hole where you took 3 or more putts. The averages under it are first putts only, short / long and left / right along your line.' : 'Rings = feet from the hole (every 10 ft; 20 ft rings when shots finish further than 60 ft away); the light green circle is about the size of a green (30 ft); points use the distance left and direction you entered on the next shot. White = finished on the green, red = off the green, yellow = holed.' + (tees.length ? ' Tee shots on par 4/5 are judged by the fairway, not the pin, so they are not drawn here.' : '') +
          (st.ob ? ' ' + st.ob + ' OB shot(s) not drawn.' : '') + (st.far ? ' ' + st.far + ' shot(s) from beyond ' + esc(cur) + '’s reach (bag carry + ' + REACH_ROLL + ' yd, or not the hole’s regulation approach when the bag has no carry for it) are not drawn / not in the averages or Bias.' : '') + (st.wide ? ' ' + st.wide + ' shot(s) that finished more than 30 yd off the green (likely a punch-out) are not drawn / not in the averages or Bias.' : '') + (st.n - st.nDir - st.ob - tees.length - st.far - st.wide > 0 ? ' ' + (st.n - st.nDir - st.ob - tees.length - st.far - st.wide) + ' shot(s) with no direction are not drawn / not in the averages.' : '')) +
        (kind === 'putter' ? putterSVG(list, three) : clubSVG(list)) + '<div class="stat-grid" id="clubcells">' + stat('Avg short / long', fmtD(stP.lg, 'long', 'short')) + stat('Avg left / right', fmtD(stP.lr, 'right', 'left')) + '</div></div>';
    }
    if (tees.length) o += '<span id="clubtee" hidden data-n="' + tees.length + '">' + pl(tees.length, 'tee shot') + ' on par 4/5</span>';
    // v266 (Scott): Hit (how far it went – yards, feet for a putt) as the 2nd column
    var hitTxt = function (x) { var s = x.s; if (x.ob || s.retee) return '–'; if (s.start.lie === 'green') return Math.round(Math.max(0, s.start.dist - (s.end.lie === 'green' ? s.end.dist : 0))) + ' ft'; return s.hit != null ? s.hit + ' yd' : '–'; };
    var noHit = kind === 'putter'; // v267 (Scott): putts read From → Finished; how far it went is easy to see
    o += '<h3>Shots with ' + esc(cur) + '</h3><table id="clubshots" class="clubtab' + (noHit ? ' putts' : '') + '"><tr><th>Hole</th>' + (noHit ? '' : '<th class="num">Hit</th>') + '<th>From</th><th>Finished</th><th class="num">SG</th></tr>' + list.map(function (x, i) {
      var fin = x.holed ? 'holed' : x.ob ? 'OB' : (x.s.end.lie === 'green' ? Math.round(x.s.end.dist) + ' ft' : Math.round(x.s.end.dist) + ' yd') + (x.dir ? ' ' + SG.DIR_NAME[x.dir].toLowerCase() : '') + (x.s.end.lie !== 'green' ? ' · ' + (LIE_NAME[x.s.end.lie] || x.s.end.lie) : ' · green');
      var k3 = x.r.id + '|' + x.hole, in3 = !!three[k3] && x.s.start.lie === 'green', prev = list[i - 1], next = list[i + 1], same = function (y) { return y && y.r.id === x.r.id && y.hole === x.hole && y.s.start.lie === 'green'; };
      var from = x.s.start.lie === 'green' ? Math.round(x.s.start.dist) + ' ft' + (noHit ? '' : ' green') : Math.round(x.s.start.dist) + ' yd ' + (LIE_NAME[x.s.start.lie] || (x.s.start.lie === 'tee' ? 'tee' : x.s.start.lie)); // v267: on the green it is feet
      return '<tr' + (in3 ? ' class="p3' + (same(prev) ? '' : ' p3top') + (same(next) ? '' : ' p3bot') + '" data-putts="' + three[k3] + '"' : '') + '><td>' + (all ? localDate(x.r.date).slice(5) + ' #' : '#') + x.hole + (in3 && !same(prev) ? '<small class="p3tag">' + three[k3] + ' putts</small>' : '') + '</td>' + (noHit ? '' : '<td class="num hitc">' + hitTxt(x) + '</td>') + '<td>' + from + '</td><td>' + esc(fin) + '</td><td class="num ' + sgCls(x.sg) + '">' + (x.layup ? 'layup' : fmtSG(x.sg)) + '</td></tr>'; }).join('') + '</table>';
    var rank = used.map(function (c) { var s2 = clubStats(by[c]); return { c: c, s: s2 }; }).filter(function (x) { return x.s.sgN; }).sort(function (a, b) { return b.s.sg / b.s.sgN - a.s.sg / a.s.sgN; });
    o += '<h3 class="clubh3">Strokes gained by club' + tipBtn('clubrank', 'i', 'About this table') + '</h3>' + tipText('clubrank', 'Best club per shot at the top (vs ' + bmk + ', the same numbers as Round stats). Layup tee shots are not in SG. Putts count as the putter unless you picked another club; shots with no club picked are in the last rows, so the table adds up to the round’s total. Bias ⚠ = finishes more than 5 yd short or long on average (from the distance + direction of the next shot; straight left/right counts as pin high) – only shots that could reach the pin: within the club’s bag carry + ' + REACH_ROLL + ' yd (or the hole’s regulation approach if the bag has no carry), from 30 yd in or from the green. Tap a row to see that club.') + '<table id="clubrank" class="clubtab"><tr><th>#</th><th>Club</th><th class="num">Shots</th><th class="num">SG/shot</th><th class="num">Total</th><th>Bias</th></tr>' + rank.map(function (x, i) {
      return '<tr data-act="clubsel" data-v="' + esc(x.c) + '" class="' + (x.c === cur ? 'cur' : '') + '"><td>' + (i + 1) + '</td><td><b>' + esc(x.c) + '</b></td><td class="num">' + x.s.sgN + '</td><td class="num ' + sgCls(x.s.sg) + '">' + fmtSG(x.s.sg / x.s.sgN) + '</td><td class="num ' + sgCls(x.s.sg) + '">' + fmtSG(x.s.sg) + '</td><td>' + (x.s.bias ? '⚠ ' + Math.round(Math.abs(x.s.lg)) + ' yd ' + x.s.bias : '') + '</td></tr>'; }).join('') + clubFootHTML(all, rank) + '</table>';
    return o;
  }
  // v256 (Scott): tie the club table to Round stats – shots with no club (mostly putts) + the round's total, same benchmark
  function clubFootHTML(all, rank) {
    if (all || !rank.length) return '';
    var r = round(), bl = blOf(r), tot = 0, none = 0, nN = 0, lay = 0, lN = 0;
    r.holes.forEach(function (h) { if (!h.rows || h.nostats) return; var a = SG.analyzeHole(h, bl); if (!a.complete) return;
      a.shots.forEach(function (s) { if (s.layup) { lay += s.sgRaw || 0; lN++; return; } tot += s.sg; if (!s.club) { none += s.sg; nN++; } }); });
    var row = function (id, lbl, n, v) { return '<tr class="clubfoot" id="' + id + '"><td></td><td>' + lbl + '</td><td class="num">' + n + '</td><td></td><td class="num ' + sgCls(v) + '">' + fmtSG(v) + '</td><td></td></tr>'; };
    return (nN ? row('clubnoclub', 'No club picked', nN, none) : '') + (lN ? row('clublayup', 'Layup tee shots', lN, lay) : '') + row('clubtotal', '<b>Round total</b>', '', tot + lay); // v256: same total as Round stats’ “How the strokes gained add up”
  }
  // ---------- Best vs worst rounds (app only) ----------
  var CMP_KINDS = [['prox', 'Proximity'], ['gir', 'GIR'], ['miss', 'Misses'], ['putt', '1st putts']];
  function cmpRounds() {
    var L = rounds.filter(function (r) { return !SG.roundEmpty(r); }).map(function (r) { var S = SG.summarize(r, 'pga'); return { r: r, S: S, rel: S.holesDone ? S.toPar / S.holesDone * 18 : null }; })
      .filter(function (x) { return x.rel != null; }).sort(function (a, b) { return a.rel - b.rel || (a.S.strokes - b.S.strokes); });
    var maxN = Math.floor(L.length / 2), n = Math.max(1, Math.min(view.cmpN || 3, maxN));
    return { all: L, n: n, maxN: maxN, best: L.slice(0, n), worst: L.slice(L.length - n).reverse() };
  }
  // same yardage as the round's proximity rail: rounded to the nearest 10 yd (e.g. 97 yd shows as 100 -> 100-130 group)
  function cmpBucket(yd) { return SG.apprBucket(SG.roundYd(yd)); }
  function cmpList(set, kind, grp) {
    var out = [];
    set.forEach(function (x) { var S = x.S;
      (kind === 'gir' ? S.girMap : kind === 'miss' ? S.apprMiss : kind === 'putt' ? S.puttList.filter(function (p) { return p.n === 1; }) : S.proxList.filter(function (m) { return !grp || cmpBucket(m.from) === grp; }))
        .forEach(function (m) { out.push(m); }); });
    return out;
  }
  function cmpSVG(kind, list, grp) {
    var s = kind === 'gir' ? girSVG(list) : kind === 'miss' ? missSVG(list) : kind === 'putt' ? puttSVG(list, '1') : proxSVG(list, grp ? grpMid(grp) : null);
    return s.replace(/<svg id="[a-z]+"/, '<svg data-kind="' + kind + '"');
  }
  function cmpAgg(set) {
    var b = {}, keys = SG.APPR_BUCKETS.map(function (x) { return x.id; }).concat([SG.SHORT_BUCKET, '0-5 ft', '5-15 ft', '15-30 ft', '30+ ft']);
    keys.forEach(function (k) { b[k] = { n: 0, sg: 0, pS: 0, pN: 0, gir: 0, girN: 0 }; });
    set.forEach(function (x) { keys.forEach(function (k) { var B = x.S.buckets[k]; if (!B) return; b[k].n += B.n; b[k].sg += B.sg; b[k].pS += B.proxSum; b[k].pN += B.proxN; });
      x.S.proxList.forEach(function (m) { var k = cmpBucket(m.from); if (b[k]) { b[k].girN++; if (m.hit) b[k].gir++; } }); });
    return { b: b, keys: keys, n: set.length };
  }
  var CMP_CATS = [['tee', 'Off the tee'], ['approach', 'Approach'], ['short', 'Around green'], ['bunker', 'Bunker'], ['putting', 'Putting']];
  function cmpAvg(L, f) { return L.length ? L.reduce(function (a, x) { return a + f(x); }, 0) / L.length : 0; }
  // v136: four category tiles – strokes gained per round, worst minus best (minus = what the worst rounds lose there); the biggest loss is highlighted
  function cmpCatHTML(C) {
    var gaps = CMP_CATS.map(function (c) { var b = cmpAvg(C.best, function (x) { return x.S.cats[c[0]].sg; }), w = cmpAvg(C.worst, function (x) { return x.S.cats[c[0]].sg; }); return { id: c[0], name: c[1], b: b, w: w, d: w - b }; });
    var low = gaps.slice().sort(function (x, y) { return x.d - y.d; })[0], diff = cmpAvg(C.worst, function (x) { return x.S.strokes; }) - cmpAvg(C.best, function (x) { return x.S.strokes; });
    var lead = Math.round(diff) > 0 ? 'Worst rounds average <b>' + Math.round(diff) + ' more stroke' + (Math.round(diff) === 1 ? '' : 's') + '</b>.' + (low.d < -0.05 ? ' Biggest loss: <b>' + low.name + '</b>.' : '') : 'Best and worst rounds score about the same.';
    return '<div class="frostcard cmpsum"><h3 class="cmph">Where the strokes go <small class="cmppr">per round</small>' + tipBtn('cmpcats', 'i', 'About these numbers') + '</h3>' +
      tipText('cmpcats', 'Strokes gained per round vs PGA Tour, worst rounds minus best rounds. Minus (red) = strokes your worst rounds lose there; the biggest is outlined. Small numbers: best · worst on their own.') +
      '<p class="cmplead" id="cmplead">' + lead + '</p><div class="cmpqv" id="cmpqv">' + gaps.map(function (g) {
        return '<div class="qv' + (g === low && g.d < -0.05 ? ' big' : '') + '" data-q="' + g.id + '"><span class="qvl">' + g.name + '</span><b class="' + sgCls(g.d) + '">' + fmtSG(g.d) + '</b><small>' + fmtSG(g.b) + ' · ' + fmtSG(g.w) + '</small></div>'; }).join('') + '</div></div>';
  }
  function cmpGapHTML(C) {
    // v136: From · Best · Worst · Diff (worst minus best); one SG number per cell, approach rows add a small "13′ · 100%" (avg ft · GIR) line
    var B = cmpAgg(C.best), W = cmpAgg(C.worst), pr = function (x) { return x.pN ? Math.round(x.pS / x.pN) + '’' : '–'; }, gp = function (x) { return x.girN ? Math.round(x.gir / x.girN * 100) + '%' : '–'; };
    var o = '<div class="frostcard cmpdist"><h3 class="cmph">By distance <small class="cmppr">per round</small>' + tipBtn('cmpdist', 'i', 'About this table') + '</h3>' +
      tipText('cmpdist', '<b>Best / Worst</b> = strokes gained per round from that distance vs PGA Tour. Approach rows also show how far from the hole the approaches finished (feet) and greens hit. <b>Diff</b> = worst minus best: red is where your bad rounds lose strokes.') +
      '<table id="gaptable" class="gapt2"><colgroup><col class="c-from"><col class="c-b"><col class="c-w"><col class="c-gap"></colgroup>' +
      '<thead><tr><th class="from">From</th><th class="gb" id="gapbesthead">Best</th><th class="gw" id="gapworsthead">Worst</th><th class="gap">Diff</th></tr></thead><tbody>';
    var secs = [['Approach · yd', SG.APPR_BUCKETS.map(function (x) { return x.id; })], ['Around green · yd', [SG.SHORT_BUCKET]], ['Putting · 1st putt', ['0-5 ft', '5-15 ft', '15-30 ft', '30+ ft']]];
    secs.forEach(function (sec) {
      var rows = sec[1].filter(function (k) { return B.b[k] && (B.b[k].n || W.b[k].n); }); if (!rows.length) return;
      var ap = sec === secs[0];
      o += '<tr class="gsec"><td colspan="4">' + sec[0] + '</td></tr>';
      rows.forEach(function (k) { var b = B.b[k], w = W.b[k], sb = b.sg / B.n, sw = w.sg / W.n, d = sw - sb;
        var cell = function (cls, sg, x) { return '<td class="' + cls + '"><b class="' + sgCls(sg) + '">' + fmtSG(sg) + '</b>' + (ap ? '<small>' + pr(x) + ' · ' + gp(x) + '</small>' : '') + '</td>'; };
        o += '<tr data-bucket="' + k + '"><td class="from">' + (/ ft$/.test(k) ? k.replace(/ ft$/, '').replace('-', '–').replace(/(\d)(\+?)$/, '$1’$2') : k.replace(/ yd$/, '').replace('-', '–')) + '</td>' + cell('gb', sb, b) + cell('gw', sw, w) +
          '<td class="gap ' + sgCls(d) + '"><b>' + fmtSG(d) + '</b></td></tr>'; });
    });
    return o + '</tbody></table></div>';
  }
  function compareHTML2() {
    var C = cmpRounds(), kind = view.cmpKind || 'prox', side = view.cmpSide === 'worst' ? 'worst' : 'best';
    var h = '<div class="frostpage theme-sky cmppage" id="cmppage"><div class="topbar frost"><button class="txt frostbtn" data-act="history">‹ Rounds</button><div class="title"><b>Best vs worst</b><span>by score vs par</span></div><span class="tbspace"></span></div>';
    if (C.maxN < 1) return h + '<p class="notice" id="cmpnone">You need at least 2 rounds with finished holes to compare.</p></div>';
    h += '<div class="cmpn" id="cmpn"><button data-act="cmpn" data-v="-1"' + (C.n <= 1 ? ' disabled' : '') + ' aria-label="Fewer rounds">−</button><span>Best <b>' + C.n + '</b> vs worst <b>' + C.n + '</b> round' + (C.n === 1 ? '' : 's') + '</span><button data-act="cmpn" data-v="1"' + (C.n >= C.maxN ? ' disabled' : '') + ' aria-label="More rounds">+</button></div>';
    var line = function (x) { return '<li><span class="cl-d">' + esc(new Date(x.r.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })) + '</span><span class="cl-c">' + esc(x.r.course || 'Round') + (x.S.holesDone < 18 ? ' · ' + x.S.holesDone + ' holes' : '') + '</span><span class="cl-s"><b>' + x.S.strokes + '</b> ' + toPar(x.S.toPar) + '</span></li>'; };
    var avgS = function (L) { return Math.round(cmpAvg(L, function (x) { return x.S.strokes; })); };
    h += '<div class="cmpcols"><div class="cmpcard gbcard"><h3>Best<small>avg ' + avgS(C.best) + '</small></h3><ul class="cmplist" id="cmpbest">' + C.best.map(line).join('') + '</ul></div>' +
      '<div class="cmpcard gwcard"><h3>Worst<small>avg ' + avgS(C.worst) + '</small></h3><ul class="cmplist" id="cmpworst">' + C.worst.map(line).join('') + '</ul></div></div>';
    h += cmpCatHTML(C) + cmpGapHTML(C);
    // Maps: one full-width map, Best / Worst switch (same scale for both)
    h += '<div class="frostcard cmpmapcard"><h3 class="cmph">Maps</h3><div class="bzseg cmpkinds" id="cmpkinds">' + CMP_KINDS.map(function (k) { return '<button data-act="cmpkind" data-v="' + k[0] + '" class="' + (k[0] === kind ? 'sel' : '') + '">' + k[1] + '</button>'; }).join('') + '</div>';
    var grp = null;
    if (kind === 'prox') { var all = cmpList(C.best.concat(C.worst), 'prox'), cnt = {}; all.forEach(function (m) { var k = cmpBucket(m.from); cnt[k] = (cnt[k] || 0) + 1; });
      grp = view.cmpGrp && cnt[view.cmpGrp] ? view.cmpGrp : SG.APPR_BUCKETS.map(function (x) { return x.id; }).filter(function (k) { return cnt[k]; }).sort(function (a, b) { return cnt[b] - cnt[a]; })[0] || null;
      h += '<div class="cmpgrps" id="cmpgrps">' + SG.APPR_BUCKETS.map(function (x) { return '<button data-act="cmpgrp" data-v="' + x.id + '" class="' + (x.id === grp ? 'sel' : '') + '"' + (cnt[x.id] ? '' : ' disabled') + '>' + x.id.replace(' yd', '') + '<small>' + (cnt[x.id] || 0) + '</small></button>'; }).join('') + '</div>'; }
    var lb = cmpList(C.best, kind, grp), lw = cmpList(C.worst, kind, grp), L = side === 'best' ? lb : lw;
    h += '<div class="bzseg cmpside" id="cmpside"><button data-act="cmpside" data-v="best" class="' + (side === 'best' ? 'sel' : '') + '">Best rounds · ' + lb.length + '</button><button data-act="cmpside" data-v="worst" class="' + (side === 'worst' ? 'sel' : '') + '">Worst rounds · ' + lw.length + '</button></div>' +
      '<div class="cmpmap ' + (side === 'best' ? 'cmpbest' : 'cmpworst') + '" id="cmpmap">' + cmpSVG(kind, L, grp) + '</div></div>';
    return h + '</div>';
  }
  // ---------- Hole replay (app only): bird's-eye drawing of one hole with every shot chained ----------
  var RPC = { tee: '#1565e0', approach: '#6a1b9a', short: '#ef6c00', bunker: '#b8860b', putting: '#fff' };
  var RPN = { tee: 'Tee shot', approach: 'Approach', short: 'Short game', bunker: 'Bunker shot', putting: 'Putt' };
  function replaySVG(h, hi) {
    var A = SG.analyzeHole(h, 'pga'), shots = A.shots || [], yd = Number(SG.holeYards(h)) || Number((h.rows[0] || {}).dist) || 400;
    var A0 = (SG.analyzeHole(h, 'pga').shots || []).some(function (x) { return x.cat === 'putting'; }), K = 1.15, W = 360, cx = 180, top = 40, gY = top + 50, H = Math.round(gY + yd * K + 34), teeY = gY + yd * K, GR = 26;
    var pr = -1, pc = -1; SG.PIN_GRID.forEach(function (row, ri) { var ci = row.indexOf(h.pin); if (ci >= 0) { pr = ri; pc = ci; } }); if (pr < 0) { pr = 1; pc = 1; }
    var pin = [cx + (pc - 1) * GR * 0.5, gY + (pr - 1) * GR * 0.5];
    var LATS = { fairway: 0, green: 0, fringe: 0, rough: 58, deep: 78, sand: 44, bunker: 44, recovery: 100, trees: 100, hazard: 120, ob: 158 };
    var side = function (d, i) { return /left$/.test(d || '') ? -1 : /right$/.test(d || '') ? 1 : (i % 2 ? 1 : -1); };
    // where the ball lay: off the green by yards to the pin, lie and direction; on the green by feet
    // v156: on and around the green the ball goes where it really finished around the pin (ang from SG – Dir read along the
    // player's line to the pin), not where Dir would put it seen from the tee
    var place = function (dist, lie, dir, i, ang) {
      if (lie === 'holed') return pin.slice();
      if (lie === 'green') { var ft = Number(dist) || 0, a = ang != null ? ang : dir ? SG.DIR_ANGLE[dir] : 270, r = Math.min(GR - 3, ft / 3 * K * 1.6 + 2); return pt(pin[0], pin[1], r, a); }
      var d = Number(dist) || 0, lat = (LATS[lie] != null ? LATS[lie] : 60);
      if (d <= 45) { // around the green: polar from the pin in the miss direction, always off the putting surface
        var an = ang != null ? ang : dir ? SG.DIR_ANGLE[dir] : 270, rr = Math.max(GR + 8, d * K * 1.3);
        var q = pt(pin[0], pin[1], rr, an), dx = q[0] - cx, dy = q[1] - gY, dd = Math.hypot(dx, dy) || 1;
        return dd < GR + 10 ? [cx + dx / dd * (GR + 10), gY + dy / dd * (GR + 10)] : q;
      }
      var y = gY + d * K; if (/^long/.test(dir || '')) y = gY - Math.min(d * K, 50);
      return [Math.max(10, Math.min(W - 10, cx + (lat ? side(dir, i) * lat : 0))), Math.min(y, teeY)];
    };
    var o = '<svg id="replaymap" viewBox="__VB__" role="img" aria-label="Hole ' + (hi + 1) + ' replay"><rect y="-300" width="' + W + '" height="' + (H + 300) + '" fill="#4f8f3a"/>' +
      '<rect x="0" y="-300" width="22" height="' + (H + 300) + '" fill="#e9e9e9"/><rect x="' + (W - 22) + '" y="-300" width="22" height="' + (H + 300) + '" fill="#e9e9e9"/>' +
      '<text x="11" y="40" text-anchor="middle" font-size="9" font-weight="900" fill="#666" transform="rotate(-90 11 40)">OB</text><text x="' + (W - 11) + '" y="40" text-anchor="middle" font-size="9" font-weight="900" fill="#666" transform="rotate(90 ' + (W - 11) + ' 40)">OB</text>' +
      '<rect x="22" y="-300" width="' + (W - 44) + '" height="' + (H + 300) + '" fill="#5f9e47"/>' +
      '<path d="M' + (cx - 26) + ' ' + (teeY - 30) + ' C' + (cx - 40) + ' ' + ((teeY + gY) / 2) + ' ' + (cx - 44) + ' ' + (gY + 80) + ' ' + (cx - 24) + ' ' + (gY + GR + 6) + ' L' + (cx + 24) + ' ' + (gY + GR + 6) + ' C' + (cx + 44) + ' ' + (gY + 80) + ' ' + (cx + 40) + ' ' + ((teeY + gY) / 2) + ' ' + (cx + 26) + ' ' + (teeY - 30) + ' Z" fill="#9fdf86"/>';
    for (var y0 = teeY - 60; y0 > gY + 60; y0 -= 55) o += '<rect x="' + (cx - 34) + '" y="' + f1(y0) + '" width="68" height="16" fill="#b3ea9e" opacity=".5"/>';
    o += '<ellipse cx="' + (cx + 52) + '" cy="' + f1(gY + 6) + '" rx="14" ry="9" fill="#ecd27e" stroke="#c9a94f"/><ellipse cx="' + (cx - 50) + '" cy="' + f1(gY + 30) + '" rx="12" ry="8" fill="#ecd27e" stroke="#c9a94f"/>' +
      (yd > 300 ? '<ellipse cx="' + (cx + 62) + '" cy="' + f1(gY + yd * K * 0.45) + '" rx="16" ry="9" fill="#ecd27e" stroke="#c9a94f"/>' : '') +
      '<circle cx="' + cx + '" cy="' + gY + '" r="' + GR + '" fill="#8fd66f" stroke="#e8f8e0" stroke-width="2"/>' +
      '<rect x="' + (cx - 16) + '" y="' + f1(teeY - 6) + '" width="32" height="14" rx="4" fill="#c9f2b8" stroke="#fff" stroke-width="2"/><text x="' + cx + '" y="' + f1(teeY + 22) + '" text-anchor="middle" font-size="10" font-weight="900" fill="#fff">TEE · ' + yd + ' yd</text>';
    // chain
    var cur = [cx, teeY], tr = '', marks = '', ends = '', starts = [], putts0 = false, labs = '', boxes = [], putts = [], labQ = [], minY = 0;
    // v251 (Scott): the same drawing as numbers for the ▶ Play animation (replay-anim.js)
    var GEO = { W: W, H: H, cx: cx, gY: gY, GR: GR, teeY: teeY, yd: yd, K: K, pin: pin, vy: 0, shots: [], green: null,
      bunk: [[cx + 52, gY + 6, 14, 9], [cx - 50, gY + 30, 12, 8]].concat(yd > 300 ? [[cx + 62, gY + yd * K * 0.45, 16, 9]] : []) };
    var lbl = function (x, y, t, col) { var w = t.length * 5.8 + 6;
      var c = [[10, 4], [-10 - w, 4], [-w / 2, -10], [-w / 2, 18], [12, 16], [-12 - w, 16]].filter(function (q) { var b = [x + q[0], y + q[1] - 10, x + q[0] + w, y + q[1] + 2]; return b[0] > 24 && b[2] < W - 24 && b[1] > minY - 30 && !boxes.some(function (z) { return b[0] < z[2] && b[2] > z[0] && b[1] < z[3] && b[3] > z[1]; }); })[0];
      if (!c) return ''; var b = [x + c[0], y + c[1] - 10, x + c[0] + w, y + c[1] + 2]; boxes.push(b);
      return '<text class="rplbl" x="' + f1(b[0] + 3) + '" y="' + f1(b[3] - 2) + '" font-size="10" font-weight="900" fill="' + col + '" stroke="#fff" stroke-width="3" paint-order="stroke">' + esc(t) + '</text>'; };
    shots.forEach(function (s, i) {
      var cat = s.cat || 'approach', col = RPC[cat] || '#333';
      if (cat === 'putting') putts.push(s);
      var endLie = s.ob ? 'ob' : s.end.lie === 'holed' ? 'holed' : s.loc === 'hazard' ? 'hazard' : s.end.lie;
      var e = s.ob ? [s.side === 'R' || /right$/.test(s.dir) ? W - 11 : 11, Math.max(cur[1] - 140, gY)]
        : s.retee ? [Math.max(30, Math.min(W - 30, cur[0] + (/right$/.test(s.dir) ? 46 : /left$/.test(s.dir) ? -46 : 0))), Math.max(gY, cur[1] - 60)] : place(s.end.dist, endLie, s.dir, i, s.ang);
      var mx = (cur[0] + e[0]) / 2 + (e[1] - cur[1]) * 0.08, my = (cur[1] + e[1]) / 2 - (e[0] - cur[0]) * 0.08;
      if (cat !== 'putting') tr += '<path class="rptr" data-cat="' + cat + '" data-n="' + s.n + '" d="M' + f1(cur[0]) + ' ' + f1(cur[1]) + ' Q' + f1(mx) + ' ' + f1(my) + ' ' + f1(e[0]) + ' ' + f1(e[1]) + '" fill="none" stroke="#fff" stroke-width="5" stroke-opacity=".7"' + (s.ob || s.retee ? ' stroke-dasharray="6 4"' : '') + '/>' +
        '<path d="M' + f1(cur[0]) + ' ' + f1(cur[1]) + ' Q' + f1(mx) + ' ' + f1(my) + ' ' + f1(e[0]) + ' ' + f1(e[1]) + '" fill="none" stroke="' + col + '" stroke-width="2.8"' + (s.ob || s.retee ? ' stroke-dasharray="6 4"' : '') + '/>';
      // v157 (Scott): the shot number sits where the shot was hit (1 on the tee), like the shot card – Shot 1 from the Tee;
      // a small ball shows where it finished. A replay after OB / re-tee is nudged aside so both numbers show.
      var sp = cur.slice(); while (starts.some(function (q) { return Math.hypot(q[0] - sp[0], q[1] - sp[1]) < 14; })) sp[0] += sp[0] > W - 60 ? -18 : 18;
      if (cat === 'putting' && !putts0) { putts0 = true; marks += '<g class="rpputt0" data-n="' + s.n + '" data-cat="putting"><circle cx="' + f1(sp[0]) + '" cy="' + f1(sp[1]) + '" r="7" fill="#fff" stroke="#222" stroke-width="1.5"/><text x="' + f1(sp[0]) + '" y="' + f1(sp[1] + 3.5) + '" text-anchor="middle" font-size="9" font-weight="900" fill="#111">' + s.n + '</text></g>'; starts.push(sp); }
      if (cat !== 'putting') {
        if (endLie !== 'holed') ends += '<circle class="rpball" data-n="' + s.n + '" cx="' + f1(e[0]) + '" cy="' + f1(e[1]) + '" r="3.6" fill="#fff" stroke="#333" stroke-width="1"/>';
        marks += '<g class="rpshot" data-n="' + s.n + '" data-cat="' + cat + '" data-lie="' + endLie + '" data-x="' + f1(sp[0]) + '" data-y="' + f1(sp[1]) + '"><circle cx="' + f1(sp[0]) + '" cy="' + f1(sp[1]) + '" r="8" fill="' + col + '" stroke="#fff" stroke-width="2"/><text x="' + f1(sp[0]) + '" y="' + f1(sp[1] + 3.5) + '" text-anchor="middle" font-size="10" font-weight="900" fill="#fff">' + s.n + '</text></g>';
        boxes.push([sp[0] - 9, sp[1] - 9, sp[0] + 9, sp[1] + 9]); starts.push(sp);
        // v160 (Scott): the label sits with the number at the start, so it shows THIS shot – club and distance hit (same as the
        // scorecard's HIT), then where it finished – not the distance left, which belongs to the next shot
        var where = endLie === 'holed' ? 'holed!' : s.ob ? 'OB +' + s.penStrokes : s.retee ? 'hazard – re-tee' : ({ rough: 'rough', deep: 'deep rough', sand: 'bunker', hazard: 'hazard', recovery: 'trees', green: 'green' }[endLie] || '');
        var t = (s.hit != null && !s.ob && !s.retee ? s.hit + ' yd' : '') + (where ? (s.hit != null && !s.ob && !s.retee ? ' → ' : '') + where : '');
        if (s.club) t = s.club + (t ? ' · ' + t : '');
        if (s.layup) t += ' (layup)';
        if (s.penStrokes && !s.ob) t += ' +' + s.penStrokes + (s.retee ? '' : ' pen');
        GEO.shots.push({ n: s.n, cat: cat, col: col, name: RPN[cat] || 'Shot', a: [f1(cur[0]), f1(cur[1])], c: [f1(mx), f1(my)], b: [f1(e[0]), f1(e[1])], ob: !!s.ob, retee: !!s.retee, lie: endLie, pen: !!s.penStrokes, t: t.trim() });
        // v181 (Scott): the label sits beside the middle of the shot's line, joined to it by a short leader
        var qx = (cur[0] + 2 * mx + e[0]) / 4, qy = (cur[1] + 2 * my + e[1]) / 4, tx = e[0] - cur[0], ty = e[1] - cur[1], tl = Math.hypot(tx, ty) || 1;
        labQ.push({ x: qx, y: qy, nx: -ty / tl, ny: tx / tl, big: (s.hit && !s.ob && !s.retee ? s.hit + ' yd' : s.ob ? 'OB' : s.retee ? 'Hazard' : where || 'Penalty'), small: [s.club || '', s.hit && !s.ob && !s.retee && where ? '→ ' + where : '', s.layup ? '(layup)' : '', s.penStrokes ? '+' + s.penStrokes : ''].filter(Boolean).join(' '), col: col, pen: !!s.penStrokes, full: t.trim() });
        if (s.penStrokes) marks += '<path class="rppen" d="M' + f1(e[0] + 7) + ' ' + f1(e[1] - 14) + ' l8 8 m0 -8 l-8 8" stroke="#e0102a" stroke-width="3"/>';
      }
      if (cat !== 'putting') minY = Math.min(minY, e[1] - 14);
      cur = s.ob || s.retee ? cur : e; // OB / hazard re-tee: replay from the same spot
    });
    // v156: labels go down only after every shot's dot, so no label sits on a later shot
    boxes.push([pin[0] - 4, pin[1] - 22, pin[0] + 14, pin[1] + 4]);
    // a white two-line tag (distance big, club → finish small) beside the line's middle; a leader joins it to a dot on the line
    var tag = function (q) {
      var w = Math.max(q.big.length * 7.4, q.small.length * 5.6) + 16, hh = q.small ? 30 : 20, sgn = q.nx * (q.x > cx ? 1 : -1) >= 0 ? 1 : -1;
      // the box's near edge clears the line by d (half the box's reach along the normal is added)
      var reach = Math.abs(q.nx) * w / 2 + Math.abs(q.ny) * hh / 2, cand = [];
      [1, -1].forEach(function (sd) { [14, 26, 42].forEach(function (d) { var ox = q.x + sd * sgn * q.nx * (d + reach), oy = q.y + sd * sgn * q.ny * (d + reach); cand.push([ox - w / 2, oy - hh / 2]); }); });
      cand = cand.map(function (c) { return [Math.max(26, Math.min(W - 26 - w, c[0])), Math.max(minY - 28, Math.min(H - hh - 4, c[1]))]; });
      var c = cand.filter(function (c) { var b = [c[0], c[1], c[0] + w, c[1] + hh]; return b[1] > minY - 30 && !boxes.some(function (z) { return b[0] < z[2] && b[2] > z[0] && b[1] < z[3] && b[3] > z[1]; }); })[0] || cand[0];
      boxes.push([c[0], c[1], c[0] + w, c[1] + hh]);
      var lx = Math.max(c[0] + 6, Math.min(c[0] + w - 6, q.x)), ly = q.y < c[1] ? c[1] : q.y > c[1] + hh ? c[1] + hh : c[1] + hh / 2, lx2 = q.y >= c[1] && q.y <= c[1] + hh ? (q.x < c[0] ? c[0] : c[0] + w) : lx;
      q.box = { x: f1(q.x), y: f1(q.y), bx: f1(c[0]), by: f1(c[1]), w: f1(w), hh: hh }; // v265: the ▶ Play animation puts the same tag here
      return '<g class="rplbl" data-t="' + esc(q.full) + '"><line x1="' + f1(q.x) + '" y1="' + f1(q.y) + '" x2="' + f1(lx2) + '" y2="' + f1(ly) + '" stroke="#fff" stroke-width="1.6"/><circle cx="' + f1(q.x) + '" cy="' + f1(q.y) + '" r="3" fill="#fff" stroke="' + q.col + '" stroke-width="2"/>' +
        '<rect x="' + f1(c[0]) + '" y="' + f1(c[1]) + '" width="' + f1(w) + '" height="' + hh + '" rx="8" fill="#fff" fill-opacity=".96" stroke="' + q.col + '" stroke-width="1.6"/>' +
        '<text x="' + f1(c[0] + 8) + '" y="' + f1(c[1] + 14) + '" font-size="12" font-weight="800" fill="' + (q.pen ? '#c00' : '#111') + '">' + esc(q.big) + '</text>' +
        (q.small ? '<text x="' + f1(c[0] + 8) + '" y="' + f1(c[1] + 25) + '" font-size="9.5" font-weight="600" fill="#444">' + esc(q.small) + '</text>' : '') + '</g>'; };
    labQ.forEach(function (q) { labs += tag(q); });
    labQ.forEach(function (q, i) { var g = GEO.shots[i]; if (g && q.box) { q.box.big = q.big; q.box.small = q.small; q.box.col = q.col; q.box.pen = q.pen; g.lab = q.box; } }); // v265
    o += tr + '<line x1="' + f1(pin[0]) + '" y1="' + f1(pin[1]) + '" x2="' + f1(pin[0]) + '" y2="' + f1(pin[1] - 18) + '" stroke="#000" stroke-width="2"/><path d="M' + f1(pin[0]) + ' ' + f1(pin[1] - 18) + ' l10 3.5 l-10 3.5z" fill="#d0213a"/><circle cx="' + f1(pin[0]) + '" cy="' + f1(pin[1]) + '" r="3" fill="#000"/>' + ends + marks + labs;
    // tap target over the green (opens the enlarged green view)
    o += '<g class="rpgreen" data-act="rpgreen" role="button" aria-label="Open enlarged green"><circle cx="' + cx + '" cy="' + gY + '" r="' + (GR + 22) + '" fill="#fff" fill-opacity="0"/></g>' +
      '';
    // enlarged green: putts to true ft scale
    var G = '', Wg = 360, Hg = 400, ix = 180, iy = 200, IR = 150, i0 = shots.findIndex(function (x) { return x.cat === 'putting'; });
    var mft = putts.length ? Math.max(10, Math.max.apply(null, putts.map(function (p) { return Number(p.start.dist) || 0; }))) : 10, PK = (IR - 16) / mft;
    G += '<svg id="rpgreenmap" viewBox="0 0 ' + Wg + ' ' + Hg + '" role="img" aria-label="Enlarged green"><rect width="' + Wg + '" height="' + Hg + '" fill="#4f8f3a"/><circle cx="' + ix + '" cy="' + iy + '" r="' + IR + '" fill="#8fd66f" stroke="#e8f8e0" stroke-width="3"/>';
    [3, 5, 10, 20, 30, 40, 60].filter(function (f) { return f < mft; }).forEach(function (f) { G += '<circle cx="' + ix + '" cy="' + iy + '" r="' + f1(f * PK) + '" fill="none" stroke="#fff" stroke-opacity=".75" stroke-dasharray="3 3"/><text x="' + f1(ix + 3) + '" y="' + f1(iy - f * PK - 2) + '" font-size="9" fill="#fff" font-weight="800">' + f + ' ft</text>'; });
    G += '<text x="' + ix + '" y="' + (Hg - 8) + '" text-anchor="middle" font-size="10" fill="#fff" font-weight="800">▼ front of green</text>';
    if (putts.length) {
      var arrLab = null, prev = shots[i0 - 1], sd0 = prev ? prev.dir : '', s0 = pt(ix, iy, (Number(putts[0].start.dist) || 0) * PK, prev && prev.ang != null ? prev.ang : sd0 ? SG.DIR_ANGLE[sd0] : 270);
      if (prev) { // v157 (Scott): the shot onto the green comes in from where it was played – pin-high right = 3 o'clock, not always the front
        var fa = prev.fromAng != null ? prev.fromAng : 270, fp = pt(ix, iy, IR + 26, fa), pc2 = RPC[prev.cat] || '#333', fx = Math.max(20, Math.min(Wg - 20, fp[0])), fy = Math.max(20, Math.min(Hg - 22, fp[1]));
        G += '<path id="rparrive" d="M' + f1(fx) + ' ' + fy + ' Q' + f1((fx + s0[0]) / 2 + (fy - s0[1]) * 0.15) + ' ' + f1((fy + s0[1]) / 2 + (s0[0] - fx) * 0.15) + ' ' + f1(s0[0]) + ' ' + f1(s0[1]) + '" fill="none" stroke="' + pc2 + '" stroke-width="3" stroke-dasharray="7 4"/>' +
          '<circle cx="' + f1(fx) + '" cy="' + fy + '" r="9" fill="' + pc2 + '" stroke="#fff" stroke-width="2"/><text x="' + f1(fx) + '" y="' + (fy + 4) + '" text-anchor="middle" font-size="10" font-weight="900" fill="#fff">' + prev.n + '</text>' +
          (function () { var big = prev.hit != null && !prev.ob && !prev.retee ? prev.hit + ' yd' : (RPN[prev.cat] || 'Shot'), dep = SG.arrivalDepth(prev.dir, putts[0].start.dist),
            small = [(RPN[prev.cat] || 'Shot') + (prev.club ? ' · ' + prev.club : ''), dep || ''].filter(Boolean).join(' · '), w = Math.max(big.length * 7.6, small.length * 5.8) + 16, hh = 30, // v181: a tag like the others
            tx = fx > Wg / 2 ? fx - 14 - w : fx + 14, ty = Math.max(6, Math.min(Hg - 30 - hh, fy - hh / 2)); tx = Math.max(6, Math.min(Wg - 6 - w, tx)); arrLab = { x: f1(fx), y: f1(fy), bx: f1(tx), by: f1(ty), w: f1(w), hh: hh };
            return '<g id="rparrlbl"><rect x="' + f1(tx) + '" y="' + f1(ty) + '" width="' + f1(w) + '" height="' + hh + '" rx="8" fill="#fff" fill-opacity=".96" stroke="' + pc2 + '" stroke-width="1.6"/>' +
              '<text x="' + f1(tx + 8) + '" y="' + f1(ty + 14) + '" font-size="12.5" font-weight="800" fill="#111">' + esc(big) + '</text><text x="' + f1(tx + 8) + '" y="' + f1(ty + 25) + '" font-size="9.5" font-weight="600" fill="#444">' + esc(small) + '</text></g>'; })(); } // v160 (Scott): the yardage of the shot onto the green
      GEO.green = { ix: ix, iy: iy, IR: IR, PK: PK, rings: [3, 5, 10, 20, 30, 40, 60].filter(function (f) { return f < mft; }), arrive: null, putts: [] };
      if (prev) { var gfa = prev.fromAng != null ? prev.fromAng : 270, gfp = pt(ix, iy, IR + 26, gfa);
        GEO.green.arrive = { a: [f1(Math.max(20, Math.min(Wg - 20, gfp[0]))), f1(Math.max(20, Math.min(Hg - 22, gfp[1])))], col: RPC[prev.cat] || '#333', n: prev.n,
          big: prev.hit != null && !prev.ob && !prev.retee ? prev.hit + ' yd' : (RPN[prev.cat] || 'Shot'), small: [(RPN[prev.cat] || 'Shot') + (prev.club ? ' · ' + prev.club : ''), SG.arrivalDepth(prev.dir, putts[0].start.dist) || ''].filter(Boolean).join(' · '), lab: arrLab }; }
      var pp = s0, fin = '', st0 = [], en0 = [];
      putts.forEach(function (p, k) {
        var st = pp, holed = p.end.lie === 'holed', nr = h.rows[p.n] || {}, ed = nr.dir || p.dir || '';
        var e0 = holed ? [ix, iy] : pt(ix, iy, 14 + (Number(p.end.dist) || 0) * PK, p.ang != null && ed ? p.ang : SG.DIR_ANGLE[ed] != null ? SG.DIR_ANGLE[ed] : 90 - k * 35);
        G += '<path class="rpputt' + (holed ? ' holed' : ' missed') + '" data-n="' + p.n + '" d="M' + f1(st[0]) + ' ' + f1(st[1]) + ' L' + f1(e0[0]) + ' ' + f1(e0[1]) + '" stroke="#fff" stroke-width="3"' + (holed ? ' stroke-dasharray="6 4"' : '') + '/>';
        if (!holed) fin += '<g class="rpfinish" data-n="' + p.n + '" data-ft="' + p.end.dist + '"><circle cx="' + f1(e0[0]) + '" cy="' + f1(e0[1]) + '" r="5.5" fill="#fff" stroke="#333" stroke-width="1.2"/></g>';
        st0.push(st); en0.push(e0); pp = e0; GEO.green.putts.push({ n: p.n, a: [f1(st[0]), f1(st[1])], b: [f1(e0[0]), f1(e0[1])], holed: holed, ft: p.start.dist, left: p.end.dist });
      });
      G += '<circle class="rpcup" cx="' + ix + '" cy="' + iy + '" r="4.5" fill="#000"/>' + fin;
      putts.forEach(function (p, k) { var st = st0[k];
        G += '<circle cx="' + f1(st[0]) + '" cy="' + f1(st[1]) + '" r="10" fill="#fff" stroke="#222" stroke-width="1.5"/><text x="' + f1(st[0]) + '" y="' + f1(st[1] + 4) + '" text-anchor="middle" font-size="11" font-weight="900" fill="#111">' + p.n + '</text>' +
          ''; });
      // v181 (Scott): the same tags as the hole map – putt length big, where it finished small – beside each putt's middle
      var gb = [[ix - 8, iy - 8, ix + 8, iy + 8]]; st0.forEach(function (q) { gb.push([q[0] - 11, q[1] - 11, q[0] + 11, q[1] + 11]); });
      putts.forEach(function (p, k) { var a0 = st0[k], b0 = en0[k], qx = (a0[0] + b0[0]) / 2, qy = (a0[1] + b0[1]) / 2, dx = b0[0] - a0[0], dy = b0[1] - a0[1], dl = Math.hypot(dx, dy) || 1;
        var big = p.start.dist + ' ft', small = p.end.lie === 'holed' ? '→ holed' : '→ ' + p.end.dist + ' ft left', w = Math.max(big.length * 7.6, small.length * 5.8) + 16, hh = 30, nx = -dy / dl, ny = dx / dl;
        var reach = Math.abs(nx) * w / 2 + Math.abs(ny) * hh / 2, cand = [];
        [1, -1].forEach(function (sd) { [12, 24, 40].forEach(function (d) { cand.push([qx + sd * nx * (d + reach) - w / 2, qy + sd * ny * (d + reach) - hh / 2]); }); });
        cand = cand.map(function (c) { return [Math.max(6, Math.min(Wg - 6 - w, c[0])), Math.max(6, Math.min(Hg - 24 - hh, c[1]))]; });
        var c = cand.filter(function (c) { var b = [c[0], c[1], c[0] + w, c[1] + hh]; return !gb.some(function (z) { return b[0] < z[2] && b[2] > z[0] && b[1] < z[3] && b[3] > z[1]; }); })[0] || cand[0];
        gb.push([c[0], c[1], c[0] + w, c[1] + hh]);
        if (GEO.green.putts[k]) GEO.green.putts[k].lab = { x: f1(qx), y: f1(qy), bx: f1(c[0]), by: f1(c[1]), w: f1(w), hh: hh, big: big, small: small, holed: p.end.lie === 'holed' }; // v265
        var lx = Math.max(c[0] + 6, Math.min(c[0] + w - 6, qx)), ly = qy < c[1] ? c[1] : qy > c[1] + hh ? c[1] + hh : c[1] + hh / 2, lx2 = qy >= c[1] && qy <= c[1] + hh ? (qx < c[0] ? c[0] : c[0] + w) : lx;
        G += '<g class="rpputtlbl" data-n="' + p.n + '"><line x1="' + f1(qx) + '" y1="' + f1(qy) + '" x2="' + f1(lx2) + '" y2="' + f1(ly) + '" stroke="#fff" stroke-width="1.6"/><circle cx="' + f1(qx) + '" cy="' + f1(qy) + '" r="3" fill="#fff" stroke="#222" stroke-width="1.5"/>' +
          '<rect x="' + f1(c[0]) + '" y="' + f1(c[1]) + '" width="' + f1(w) + '" height="' + hh + '" rx="8" fill="#fff" fill-opacity=".96" stroke="#222" stroke-width="1.4"/>' +
          '<text x="' + f1(c[0] + 8) + '" y="' + f1(c[1] + 14) + '" font-size="12.5" font-weight="800" fill="#111">' + esc(big) + '</text><text x="' + f1(c[0] + 8) + '" y="' + f1(c[1] + 25) + '" font-size="9.5" font-weight="600" fill="' + (p.end.lie === 'holed' ? '#1f7a44' : '#444') + '">' + esc(small) + '</text></g>'; });
    }
    G += (putts.length ? '' : '<circle class="rpcup" cx="' + ix + '" cy="' + iy + '" r="4.5" fill="#000"/>') + '</svg>';
    var vy = Math.floor(Math.min(0, minY - 18)); o = o.replace('__VB__', '0 ' + vy + ' ' + W + ' ' + (H - vy)); // grows upward to fit shots that went long
    GEO.vy = vy;
    return { svg: o + '</svg>', green: G, nPutts: putts.length, A: A, yd: yd, geo: GEO };
  }
  // v252 (Scott: "by hole 9 the replay says even but really it is +4"): the score beside the hole is that hole's own; the round's running score sits under it
  function rpRoundTxt(r, hi) {
    var st = 0, par = 0, n = 0; for (var i = 0; i <= hi; i++) { var a = SG.analyzeHole(r.holes[i], 'pga'); if (a && a.done) { st += a.strokes; par += Number(r.holes[i].par) || 0; n++; } }
    return n ? '<br>Round ' + toPar(st - par) + ' thru ' + (n === hi + 1 ? hi + 1 : n + ' holes') : '';
  }
  function dspReplay(rid, hi) { if (!rounds.some(function (r) { return r.id === rid; })) { toast('That round isn’t on this phone'); return; } view.dspRp = { prev: view.roundId, y: window.scrollY }; view.roundId = rid; view.replay = Math.max(0, +hi || 0); view.rpGreen = false; render(); }
  function replayHTML() {
    var r = round(), hi = view.replay, h = r.holes[hi], R = replaySVG(h, hi), A = R.A, n = r.holes.length;
    // v191 (Scott): the title and the hole arrows stay pinned at the top; the hole fits the screen; swipe left / right for the next / previous hole
    return '<div class="mapview" id="replayview" role="dialog" aria-label="Hole replay"><div class="rpsticky"><div class="maphead"><b>Hole ' + (hi + 1) + ' replay</b><button class="close" data-act="rpclose" aria-label="Close replay">✕ Close</button></div>' +
      '<div class="seg rpnav"><button data-act="rphole" data-v="' + (hi - 1) + '"' + (hi > 0 ? '' : ' disabled') + ' aria-label="Previous hole">‹ ' + (hi > 0 ? 'Hole ' + hi : 'Hole') + '</button><span class="rpinfo" id="rpinfo">Par ' + h.par + ' · ' + R.yd + ' yd' +
      '<small class="rpround" id="rpround" style="display:block;font-weight:600;opacity:.85">' + (A.complete ? 'Score ' + A.strokes + ' (' + toPar(A.strokes - h.par) + ')' : (A.shots || []).length + ' shots so far') + rpRoundTxt(r, hi) + '</small></span><button data-act="rphole" data-v="' + (hi + 1) + '"' + (hi < n - 1 ? '' : ' disabled') + ' aria-label="Next hole">Hole ' + (hi + 2) + ' ›</button></div></div>' +
      (!(A.shots || []).length ? '<p class="notice">No shots entered on this hole yet.</p>' : view.rpGreen ? '<div class="row"><button class="big" data-act="rpgreenback" id="rpgreenback">‹ Back to hole</button></div><h3>Hole ' + (hi + 1) + ' – on the green</h3>' + R.green + (R.nPutts ? '' : '<p class="notice">No putts on this hole.</p>') + '<p class="help">Drawn to true scale in feet (rings every few ft). White = putts: numbered ball = where each putt started, small white ball + ft = where a missed putt finished, dashed white line = the putt that went in; black dot = the cup. The coloured dashed line is the shot that arrived on the green.</p>' : '<div class="rpplayrow" style="display:flex;align-items:center;justify-content:center;gap:10px;margin:2px 0 6px"><button type="button" class="rpplay" id="rpplay" aria-pressed="false" data-geo="' + esc(JSON.stringify(R.geo)) + '" style="flex:none;min-height:40px;padding:6px 16px;border-radius:20px;border:0;background:#1f5f3a;color:#fff;font-size:15px;font-weight:700;box-shadow:0 1px 4px rgba(0,0,0,.25);cursor:pointer">▶ Play</button>' +
        '<p class="rptap" id="rptapnote" style="margin:0;text-align:left">Tap the green for a closer look at the putts</p></div><div class="rpstage" id="rpstage" style="position:relative">' + R.svg + '</div>') +
      '<div class="legend" id="rplegend">' + ['tee', 'approach', 'short', 'bunker', 'putting'].map(function (k) { return '<span><i class="ln" style="background:' + RPC[k] + (k === 'putting' ? ';outline:1px solid #333' : '') + '"></i><i class="dot num" style="background:' + RPC[k] + (k === 'putting' ? ';color:#111;border:1px solid #333' : '') + '">1</i>' + RPN[k] + '</span>'; }).join('') +
      '<span>Putts are white; in the green close-up the black dot is the cup.</span><span><b style="color:#e0102a">✕</b>Penalty (label shows the penalty strokes); dashed line = OB, replayed from the same spot</span><span>Number = shot; label = distance left (yd off the green, ft on it) and lie. Tap the green to see the putts.</span></div>' +
      '<p class="help muted">A generic drawing, roughly to scale by hole length (straight hole, tee at the bottom, green at the top, pin at its set spot – centre if none). Positions come from your distances to the pin and the direction / lie entered, so they are approximate.</p></div>';
  }
  // ---------- Putt misses map ----------
  // v117: one colour rule on every putt map – made = black (line runs into the hole), missed = red (line to where it finished).
  // Where a miss finished (short / long / left / right) is still counted in the cells below the map; it is no longer a colour.
  var PM_MADE = '#111', PM_MISS = '#d0312d';
  var PMN = { short: 'Short', long: 'Long (over 3 ft past)', left: 'Left', right: 'Right', nearlong: 'Just long (within 3 ft)', nodir: 'No direction entered' };
  // map buttons: the two 1st-putt groups (10 ft and in), lag putts (1st putts over 10 ft), all putts
  var PM_EXTRA = [{ id: 'lag', name: 'Over 10 ft' }]; // v137: the v117 "All putts" map was removed (Scott: too confusing)
  function pmissTile(S) {
    var L = SG.pmissList(S.puttList), k = L.filter(function (p) { return p.made; }).length; // v112: shown as made (was missed)
    return tile('pmiss', '1st putts made inside 10 ft – tap for map', L.length ? k + '/' + L.length + ' made' : '–', '<small class="mini" id="pmmini">' + pmissLine(k, L.length) + '</small>');
  }
  // v105: one plain sentence, used by the tile and the map box
  function pmissLine(k, n) { // v112: k = made
    return n ? Math.round(100 * k / n) + '% made · 1st putts from 10 ft and in' : 'no 1st putts from 10 ft and in yet';
  }
  // v104 lag putts (start more than 10 ft away; v105: 1st putt of the hole only): success = finished within 3 ft (or holed). Opens the putt map on "Over 10 ft".
  function lagLine(LG) {
    return LG.attempts ? Math.round(LG.pct) + '% inside 3 ft' : 'no 1st putts from over 10 ft yet';
  }
  function lagTile(LG) {
    return tile('pmiss', 'Lag putts (&gt;10 ft) – tap for map', LG.attempts ? LG.inside + '/' + LG.attempts + ' inside 3 ft' : '–', '<small class="mini" id="lagmini">' + lagLine(LG) +
      (LG.attempts ? ' · avg leave ' + fmtLeave(LG.avgLeaveFt) : '') + '</small>');
  }
  function fmtLeave(ft) { return ft == null ? '–' : (Math.round(ft * 10) / 10) + ' ft'; }
  function pmissData(scopeAll, gid) {
    var all = [], lag = [], every = [], n = 0;
    (scopeAll ? savedRounds() : [round()]).forEach(function (r) { n++; var PL = SG.summarize(r, 'pga').puttList; all = all.concat(SG.pmissList(PL)); lag = lag.concat(SG.lagList(PL));
      PL.forEach(function (p) { every.push(p); }); });
    var counts = {}; SG.PMISS_GROUPS.forEach(function (g) { counts[g.id] = all.filter(function (p) { return SG.pmissGroup(p.ft) === g.id; }).length; });
    counts.lag = lag.length;
    var g = gid || view.pmG; if (!g || !counts[g]) g = SG.PMISS_GROUPS.filter(function (x) { return counts[x.id]; }).map(function (x) { return x.id; }).pop() || (counts.lag ? 'lag' : '0-6');
    var list = g === 'lag' ? lag : all.filter(function (p) { return SG.pmissGroup(p.ft) === g; });
    return { group: g, counts: counts, list: list, first: all, stats: SG.pmissStats(list), rounds: n, lag: SG.lagStats(lag), every: every };
  }
  function pmLbl(boxes, W, H) { // small ft label placed next to a point, away from other labels
    return function (x, y, t, col) { var w = t.length * 5.6 + 6, best = null;
      [[7, 4], [-7 - w, 4], [-w / 2, -8], [-w / 2, 16], [9, 13], [-9 - w, 13], [9, -7], [-9 - w, -7]].some(function (c) { var b = [x + c[0], y + c[1] - 10, x + c[0] + w, y + c[1] + 2];
        if (b[0] < 2 || b[2] > W - 2 || b[1] < 22 || b[3] > H - 20) return false; if (!best) best = b; if (boxes.some(function (q) { return b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]; })) return false; best = b; return true; });
      if (!best) return ''; boxes.push(best); return '<text class="pmlbl" x="' + f1(best[0] + 3) + '" y="' + f1(best[3] - 2) + '" font-size="10.5" font-weight="500" fill="' + col + '" stroke="#fff" stroke-width="3" paint-order="stroke">' + esc(t) + '</text>'; };
  }
  function pmGreen(W, H, cx, cy, R) {
    return '<rect width="' + W + '" height="' + H + '" fill="#d7ecd0"/><circle cx="' + cx + '" cy="' + cy + '" r="' + R + '" fill="#67b866" stroke="#2f7a34" stroke-width="2.5"/>';
  }
  function pmEdges(W, H, cy) {
    var t = function (x, y, s, a) { return '<text x="' + x + '" y="' + y + '" text-anchor="' + (a || 'middle') + '" font-size="11.5" font-weight="500" fill="#28402c">' + s + '</text>'; };
    return t(W / 2, 16, 'LONG ↑') + t(W / 2, H - 6, 'SHORT ↓ (toward you)') + t(6, cy + 4, 'L', 'start') + t(W - 6, cy + 4, 'R', 'end');
  }
  // 1st putts (one group) and lag putts: every putt drawn from ONE start spot straight below the hole (the hole is the target).
  // Made = black line curving into the hole (spread a little so several stay visible); missed = red line to where it finished.
  function pmissSVG(list, gid) {
    var lagMode = gid === 'lag', G = lagMode ? { max: 10 } : SG.PMISS_GROUPS.filter(function (x) { return x.id === gid; })[0], W = 360, H = 400, cx = 180, cy = 200, R = 170;
    var ends = list.filter(function (p) { return !p.made; }).map(function (p) { return p.endFt; }), sc;
    if (lagMode) { var m = Math.max.apply(null, [0].concat(ends)); sc = { step: 3, max: Math.min(15, Math.max(6, Math.ceil(m / 3) * 3)) }; }
    else sc = SG.pmissScale(G, ends);
    var maxFt = sc.max, step = sc.step, RR = R - 14, rad = function (ft) { return RR * Math.max(0, Math.min(ft, maxFt)) / maxFt; };
    var o = '<svg id="pmissmap" data-mode="' + (lagMode ? 'lag' : 'first') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + (lagMode ? 'Lag putts' : '1st putts') + ': made in black, missed in red">' + pmGreen(W, H, cx, cy, R);
    for (var f = step; f <= maxFt; f += step) o += '<circle cx="' + cx + '" cy="' + cy + '" r="' + f1(rad(f)) + '" fill="none" stroke="#fff" stroke-opacity="' + (lagMode && f === 3 ? '.95' : '.6') + '" stroke-width="' + (f === maxFt || (lagMode && f === 3) ? 1.6 : 1) + '"/><text class="ring" x="' + f1(cx + rad(f) * 0.707 + 3) + '" y="' + f1(cy + rad(f) * 0.707 + 11) + '" font-size="9.5" font-weight="400" fill="#fff">' + f + ' ft</text>';
    o += pmEdges(W, H, cy);
    var s = [cx, cy + RR], made = list.filter(function (p) { return p.made; }), mk = '', tr = '', dots = '', labs = '', boxes = [], seenE = {}, pend = [], lbl = pmLbl(boxes, W, H);
    made.forEach(function (p, k) { // black line into the hole; the k-th made putt bows a little left / right so they don't all sit on one line
      var bow = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 9;
      mk += '<path class="pmmade" data-ft="' + p.ft + '" d="M' + f1(s[0]) + ' ' + f1(s[1]) + ' Q' + f1(cx + bow) + ' ' + f1((s[1] + cy) / 2) + ' ' + cx + ' ' + cy + '" fill="none" stroke="' + PM_MADE + '" stroke-width="1.8" stroke-opacity=".85" stroke-linecap="round"/>'; });
    list.filter(function (p) { return !p.made; }).forEach(function (p) {
      var cls = SG.pmissClass(p), ea = p.endDir ? SG.DIR_ANGLE[p.endDir] : 90, clamped = p.endFt > maxFt, ek = (p.endDir || 'n') + Math.round(p.endFt * 2), je = seenE[ek] = (seenE[ek] || 0) + 1;
      var e = pt(cx, cy, Math.max(rad(p.endFt), 9), ea + (je - 1) * 9);
      var mx = (s[0] + e[0]) / 2 + (e[1] - s[1]) * 0.12, my = (s[1] + e[1]) / 2 - (e[0] - s[0]) * 0.12, d = 'M' + f1(s[0]) + ' ' + f1(s[1]) + ' Q' + f1(mx) + ' ' + f1(my) + ' ' + f1(e[0]) + ' ' + f1(e[1]);
      tr += '<path class="pmtr" data-class="' + cls + '" d="' + d + '" fill="none" stroke="' + PM_MISS + '" stroke-width="1.8" stroke-opacity=".9" stroke-linecap="round"/>';
      dots += cls === 'nodir' ? '<g class="pmend" data-class="nodir"><path d="M' + f1(e[0]) + ' ' + f1(e[1] - 7) + ' l7 7 -7 7 -7 -7z" fill="#fff" stroke="' + PM_MISS + '" stroke-width="1.6"/><text x="' + f1(e[0]) + '" y="' + f1(e[1] + 3.5) + '" text-anchor="middle" font-size="9" font-weight="500" fill="' + PM_MISS + '">?</text></g>'
        : '<circle class="pmend" data-hd="' + p.endFt + '" data-hu="ft" data-class="' + cls + '" cx="' + f1(e[0]) + '" cy="' + f1(e[1]) + '" r="3.6" fill="' + PM_MISS + '" stroke="#fff" stroke-width="1.2"/>';
      boxes.push([e[0] - 5, e[1] - 5, e[0] + 5, e[1] + 5]);
      pend.push([e[0], e[1], (Math.round(p.endFt * 10) / 10) + ' ft' + (clamped ? ' ›' : '')]);
    });
    pend.forEach(function (q) { labs += lbl(q[0], q[1], q[2], '#8e1f1b'); });
    return o + tr + mk + '<circle class="pmhole" cx="' + cx + '" cy="' + cy + '" r="4.5" fill="#000" stroke="#fff" stroke-width="1"/><circle id="pmorigin" cx="' + cx + '" cy="' + (cy + RR) + '" r="5" fill="#fff" stroke="#333" stroke-width="1.4"/><text x="' + (cx + 9) + '" y="' + (cy + RR + 4) + '" font-size="9.5" font-weight="400" fill="#fff">putts start here' + (lagMode ? ' (over 10 ft away)' : '') + '</text>' + dots + labs + '</svg>';
  }
  function pmissCells(st) {
    var pc = function (k) { return st.misses ? Math.round(st.pct[k]) + '%' : '–'; };
    return '<div class="stat-grid pmcells" id="pmcells">' + stat('Left', pc('left')) + stat('Right', pc('right')) + stat('Short', pc('short')) + stat('Long (> 3 ft past)', pc('long')) +
      stat('1st putts made', st.made + '/' + st.attempts) + stat('Just long ≤ 3 ft / no dir.', st.counts.nearlong + ' / ' + st.counts.nodir) + '</div>';
  }
  function pmissLegend(g) {
    return '<div class="legend pmlegend" id="pmlegend"><span><i class="ln" style="background:' + PM_MADE + '"></i>Made – black line into the hole</span>' +
      '<span><i class="ln" style="background:' + PM_MISS + '"></i>Missed – red line to where it finished (label = feet left)</span>' +
      ('<span><svg width="20" height="20" viewBox="0 0 20 20" style="flex:none"><path d="M10 3 l7 7 -7 7 -7 -7z" fill="#fff" stroke="' + PM_MISS + '" stroke-width="1.6"/><text x="10" y="13.5" text-anchor="middle" font-size="9" fill="' + PM_MISS + '">?</text></svg>No direction entered for where it finished (drawn long)</span>' +
        '<span><i class="dot" style="background:#fff;border:1px solid #333"></i>Common start point: every putt is drawn from straight below the hole, so the hole is the target</span>' +
        '<span>Rings = feet from the hole, evenly spaced' + (g === 'lag' ? ' (the brighter ring is 3 ft – a good lag finishes inside it)' : '') + '. › = further than the picture, drawn at the edge.</span>') + '</div>';
  }
  function lagBox(LG, all, n) {
    return '<div class="lagbox" id="lagbox"><div class="lagh">Lag putts (&gt;10 ft)' + (all ? ' – ' + n + ' round' + (n === 1 ? '' : 's') : ' – this round') + '</div>' +
      '<div class="stat-grid lagcells">' + stat('Inside 3 ft', LG.attempts ? LG.inside + '/' + LG.attempts + ' (' + Math.round(LG.pct) + '%)' : '–') + stat('Avg leave', fmtLeave(LG.avgLeaveFt)) + '</div>' +
      '<p class="help muted">1st putt on each hole only, from more than 10 ft. Good = holed or finished within 3 ft (3 ft counts). Avg leave = distance left after the putt (holed = 0).</p></div>';
  }
  function pmissHTML(all) {
    var D = pmissData(all), g = D.group, G = SG.PMISS_GROUPS.filter(function (x) { return x.id === g; })[0], where = all ? ' in ' + D.rounds + ' round' + (D.rounds === 1 ? '' : 's') : ' this round';
    var btns = '<div class="seg pmgroups" id="pmgroups">' + SG.PMISS_GROUPS.concat(PM_EXTRA).map(function (x) { var c = D.counts[x.id];
      return '<button data-act="pmg" data-v="' + x.id + '" data-n="' + c + '" class="' + (x.id === g ? 'sel' : '') + (x.id === 'lag' ? ' pmx' : '') + '"' + (c ? '' : ' disabled') + ' aria-pressed="' + (x.id === g) + '">' + x.name + (c ? '<small> ' + c + '</small>' : '') + '</button>'; }).join('') + '</div>';
    // headline = the Round stats number (every 1st putt from 10 ft and in, both groups together); the 2nd line says what the map shows
    var F = D.first, Fm = F.filter(function (p) { return p.made; }).length, pctx = function (k, n) { return n ? ' (' + Math.round(100 * k / n) + '%)' : ''; };
    var head = '<p class="mapsum" id="mapsum"><b>' + Fm + '/' + F.length + '</b> made' + pctx(Fm, F.length) + ' – 1st putts from 10 ft and in' + where + '</p>';
    var L = D.list, Lm = L.filter(function (p) { return p.made; }).length, show;
    if (g === 'lag') show = '1st putts from over 10 ft: <b>' + L.length + '</b> putt' + (L.length === 1 ? '' : 's') + ' · <b>' + Lm + '</b> made · <b>' + D.lag.inside + '</b> inside 3 ft';
    else show = '1st putts from <b id="pmsel">' + G.name + '</b>: <b>' + D.stats.made + '/' + D.stats.attempts + '</b> made' + pctx(D.stats.made, D.stats.attempts);
    var out = btns + head + '<p class="mapsum pmshow" id="pmshow">Map shows ' + show + '</p>';
    return out + pmissSVG(L, g) + (g === 'lag' ? '' : pmissCells(D.stats)) + pmissLegend(g) + lagBox(D.lag, all, D.rounds) +
      '<p class="help muted">Black lines = putts that went in, curving into the hole. Red lines run from one common start (below the hole) to where the putt finished, placed around the hole by the direction and distance of the next putt: short = below the hole, long = above, left/right to the sides. Short = finished short (incl. short left/right). Long = finished long and more than 3 ft past the hole. Long left/right within 3 ft count as Left/Right; straight long within 3 ft = "just long" (good speed, not counted as Long). Percentages are of misses. Only the 1st putt on each hole counts, from 10 ft and in (10 ft included) – groups: under 6 ft and 6–10 ft. Over 10 ft = lag putts (1st putts from further away – good = inside 3 ft). All putts = every putt of the round.</p>';
  }
  function clubTile() {
    var n = clubShots(false).length, c = {}; clubShots(false).forEach(function (x) { c[x.club] = 1; });
    return tile('club', 'Club performance – tap', n ? Object.keys(c).length + (Object.keys(c).length === 1 ? ' club' : ' clubs') : '–', '<small class="mini">' + (n ? n + ' shots with a club' : 'pick clubs on shots') + '</small>');
  }
  function puttTile(S) {
    var P1 = SG.puttStats(S.puttList.filter(function (p) { return p.n === 1; }));
    return tile('putt', 'Putts – tap for map', S.putts, '<small class="mini">' + (P1.n ? '1st putts made ' + P1.made + '/' + P1.n : 'no putts yet') + '</small>');
  }
  function puttData() {
    var all = [], n = 0;
    (view.mapScope === 'all' ? savedRounds() : [round()]).forEach(function (r) { n++; SG.summarize(r, 'pga').puttList.forEach(function (p) { all.push(p); }); });
    var counts = { '1': 0, '2': 0, '3': 0 }; all.forEach(function (p) { counts[SG.puttGroup(p.n)]++; });
    var g = view.puttN || '1'; if (!counts[g]) g = ['1', '2', '3'].filter(function (x) { return counts[x]; })[0] || '1';
    return { list: all.filter(function (p) { return SG.puttGroup(p.n) === g; }), group: g, counts: counts, rounds: n, tp: SG.threePutts(all) };
  }
  // Non-linear radius: 0-10 ft takes 60% of the radius (1 ft rings readable); 10 ft..max ring the rest.
  var PG2 = { cx: 180, cy: 190, R: 168 };
  var PCOL = { made: '#000', miss2: '#d0312d', miss3: '#d0312d' }; // v117: made = black, missed = red on every putt map (3-putt holes are counted above the map)
  function puttSVG(list, group) {
    var sc = SG.puttScale(group, list), maxFt = sc.maxFt, close = sc.mode === 'close', R = function (ft) { return SG.puttRadius(ft, sc, PG2.R); };
    var o = '<svg id="puttmap" data-scale="' + sc.mode + '" data-maxft="' + maxFt + '" viewBox="0 0 360 400" role="img" aria-label="Putts by starting distance">' +
      '<rect width="360" height="400" fill="#cfe8c4"/><circle cx="' + PG2.cx + '" cy="' + PG2.cy + '" r="' + (PG2.R + 6) + '" fill="#3da33d" stroke="#145214" stroke-width="4"/>';
    var lab = {}, f;
    if (close) sc.labels.forEach(function (x) { lab[x] = 1; });
    else { var step5 = R(15) - R(10) >= 17; [1, 2, 3, 5, 10].forEach(function (x) { lab[x] = 1; }); for (f = 15; f <= maxFt; f += 5) if (step5 || f % 10 === 0) lab[f] = 1; }
    // Ring labels run along the emptiest diagonal so they don't sit on top of putts.
    var la = [300, 240, 60, 120].map(function (a) { return [a, list.filter(function (p) { var d = Math.abs(((SG.DIR_ANGLE[p.dir] == null ? -999 : SG.DIR_ANGLE[p.dir]) - a + 540) % 360 - 180); return d < 35; }).length]; })
      .sort(function (x, y) { return x[1] - y[1]; })[0][0], lc = Math.cos(la * Math.PI / 180), ls = -Math.sin(la * Math.PI / 180), ringBoxes = [];
    sc.rings.slice().reverse().forEach(function (ft) {
      var r = R(ft), major = close ? ft === 3 || ft === 6 || ft === 10 : ft === 3 || ft === 6 || ft === 10 || ft % 10 === 0;
      o += '<circle class="pring" data-ft="' + ft + '" cx="' + PG2.cx + '" cy="' + PG2.cy + '" r="' + f1(r) + '" fill="none" stroke="#fff" stroke-opacity="' + (major ? '.95' : '.6') + '" stroke-width="' + (major ? 2.2 : 1.1) + '"/>';
      if (lab[ft] || ft === maxFt) { var lx = PG2.cx + r * lc, ly = PG2.cy + r * ls + 4, txt = ft + (ft === 10 || ft === maxFt ? ' ft' : ''), lw = txt.length * 6.5;
        ringBoxes.push([lx - lw / 2, ly - 10, lx + lw / 2, ly + 2]);
        o += '<text class="ring" x="' + f1(lx) + '" y="' + f1(ly) + '" text-anchor="middle" font-size="' + (!close && ft <= 3 ? 10 : 12) + '" font-weight="900" fill="#fff" stroke="#145214" stroke-width="2.5" paint-order="stroke">' + txt + '</text>'; }
    });
    o += '<circle cx="' + PG2.cx + '" cy="' + PG2.cy + '" r="4.5" fill="#000"/>';
    var dots = '', boxes = ringBoxes.concat([[130, 3, 230, 21], [80, 380, 280, 398], [0, PG2.cy - 10, 30, PG2.cy + 6], [330, PG2.cy - 10, 360, PG2.cy + 6]]), lbls = '';
    SG.puttPlace(list, sc, PG2.cx, PG2.cy, PG2.R, 15).forEach(function (d) {
      var p = d.p, q = [d.x, d.y], x = f1(d.x), y = f1(d.y), kd = SG.puttKind(p), col = PCOL[kd];
      var at = ' class="pdot2" data-hd="' + p.ft + '" data-hu="ft" data-made="' + (p.made ? 1 : 0) + '" data-ft="' + p.ft + '" data-hole="' + p.hole + '" data-dir="' + (p.dir || '') + '" data-beyond="' + (d.beyond ? 1 : 0) + '" data-pk="' + kd + '"';
      if (d.nodir) dots += '<g' + at + ' data-kind="nodir"><path d="M' + x + ' ' + (y - 9) + ' l9 9 -9 9 -9 -9z" fill="' + (p.made ? col : '#fff') + '" stroke="' + col + '" stroke-width="3"/><text x="' + x + '" y="' + (+y + 4.5) + '" text-anchor="middle" font-size="11" font-weight="900" fill="' + (p.made ? '#fff' : col) + '">?</text></g>';
      else dots += '<circle' + at + ' data-kind="dir" cx="' + x + '" cy="' + y + '" r="6.5" fill="' + (p.made ? col : '#fff') + '" stroke="' + col + '" stroke-width="3"/>';
      boxes.push([q[0] - 8, q[1] - 9, q[0] + 8, q[1] + 9]);
    });
    SG.puttPlace(list, sc, PG2.cx, PG2.cy, PG2.R, 15).forEach(function (d) {
      var p = d.p, q = [d.x, d.y], t = (Math.round(p.ft * 10) / 10) + (d.beyond ? '›' : ''), w = t.length * 7 + 4, cand = [[0, -12], [0, 21], [12 + w / 2, 4], [-12 - w / 2, 4], [0, -24], [0, 33], [14 + w / 2, -10], [-14 - w / 2, -10]], best = null;
      cand.some(function (c) { var cx = Math.max(w / 2, Math.min(360 - w / 2, q[0] + c[0])), ty = q[1] + c[1], b = [cx - w / 2, ty - 10, cx + w / 2, ty + 2];
        if (!best) best = [cx, ty, b]; if (!boxes.some(function (z) { return b[0] < z[2] && b[2] > z[0] && b[1] < z[3] && b[3] > z[1]; })) { best = [cx, ty, b]; return true; } });
      boxes.push(best[2]);
      lbls += '<text class="plbl" x="' + f1(best[0]) + '" y="' + f1(best[1]) + '" text-anchor="middle" font-size="12" font-weight="900" fill="#000" stroke="#fff" stroke-width="3.5" paint-order="stroke">' + t + '</text>';
    });
    return o + dots + lbls + '<text x="180" y="16" text-anchor="middle" font-size="13" font-weight="800">LONG ↑</text><text x="180" y="394" text-anchor="middle" font-size="13" font-weight="800">SHORT ↓ (toward you)</text>' +
      '<text x="6" y="' + (PG2.cy + 4) + '" font-size="13" font-weight="800">◀ L</text><text x="354" y="' + (PG2.cy + 4) + '" text-anchor="end" font-size="13" font-weight="800">R ▶</text></svg>';
  }
  function puttHTML(all) {
    var D = puttData(), P = SG.puttStats(D.list), NM = { '1': '1st putt', '2': '2nd putt', '3': '3rd+ putt' };
    var btns = ['1', '2', '3'].map(function (g) { var c = D.counts[g];
      return '<button class="pnbtn' + (g === D.group ? ' sel' : '') + '" data-act="puttn" data-v="' + g + '" data-n="' + c + '"' + (c ? '' : ' disabled') + ' aria-pressed="' + (g === D.group) + '">' + NM[g].replace(' putt', '') + '<small>' + c + '</small></button>'; }).join('');
    var pct = function (x) { return x == null ? '–' : Math.round(x) + '%'; };
    var bandRows = P.bands.map(function (b) { return '<tr data-band="' + b.id + '"><td>' + b.id + ' ft</td><td class="num">' + b.n + '</td><td class="num">' + (b.n ? b.made + '/' + b.n : '–') + '</td><td class="num">' + pct(b.pct) + '</td></tr>'; }).join('');
    return '<div class="pnrow" id="puttbtns" role="group" aria-label="Which putt">' + btns + '</div>' +
      '<p class="mapsum" id="mapsum"><b>' + P.n + '</b> ' + NM[D.group] + (P.n === 1 ? '' : 's') + (all ? ' in ' + D.rounds + ' round' + (D.rounds === 1 ? '' : 's') : ' this round') + '</p>' +
      '<p class="mapsum" id="threeputts">3-putt holes: <b>' + D.tp.three + '</b> of ' + D.tp.holes + ' hole' + (D.tp.holes === 1 ? '' : 's') + ' putted' + (D.tp.holes ? ' (' + Math.round(100 * D.tp.three / D.tp.holes) + '%)' : '') + '</p>' +
      '<div class="stat-grid" id="puttstats">' + stat('Putts', P.n) + stat('Made', P.n ? P.made + ' / ' + P.n + ' (' + pct(P.pct) + ')' : '–') + stat('Avg distance', P.avgFt == null ? '–' : (Math.round(P.avgFt * 10) / 10) + ' ft') + '</div>' +
      puttSVG(D.list, D.group) +
      '<div class="legend" id="puttlegend"><span><i class="dot" style="background:#000;border-color:#000"></i>Made (black)</span><span><i class="dot" style="background:#fff;border:3px solid #d0312d"></i>Missed (red)</span>' +
      '<span><svg width="20" height="20" viewBox="0 0 20 20" style="flex:none"><path d="M10 1 l9 9 -9 9 -9 -9z" fill="#fff" stroke="#555" stroke-width="2.5"/><text x="10" y="14.5" text-anchor="middle" font-size="11" font-weight="900" fill="#555">?</text></svg>No direction entered – right distance, spread around the hole (outline colour as above)</span>' +
      (D.group === '1' ? '<span>Rings every 1 ft out to 10 ft, then every 5 ft. The inner 10 ft is drawn bigger so short putts are easy to read; the label is the distance in ft.</span>' : '<span>Close-up: 10 ft green, a ring every 1 ft (true scale). Putts longer than 10 ft sit on the edge, labelled with › and their real distance.</span>') + '<span>Dots that would land on the same spot are nudged slightly apart.</span></div>' +
      '<h3>Make % by distance</h3><table class="dirtab" id="puttbands"><tr><th>Distance</th><th class="num">Putts</th><th class="num">Made</th><th class="num">Make %</th></tr>' + bandRows + '</table>' +
      '<p class="help muted">Every putt = every stroke hit from the green. 1st / 2nd / 3rd+ = its number on that hole (3rd+ includes 4th and later). Direction = where the ball was vs the hole before the putt: for 1st putts the Dir of the approach (as on the GIR map), for later putts the Dir on that putt\'s row. ' +
      'Bands: 0–3 = under 3 ft, 3–6 = 3 to under 6 ft, and so on. Only finished holes count.</p>';
  }
  function proxTile(S) {
    var L = S.proxList.filter(function (m) { return SG.inBucket('all', m.from); }), P = SG.proxStats(L);
    return tile('prox', 'Proximity by distance – tap for map', P.n ? fmtFt(P.avgAllFt) : '–',
      '<small class="mini">avg 40–200 yd · ' + P.n + ' approach' + (P.n === 1 ? '' : 'es') + (P.n ? ' · greens hit ' + P.hits + '/' + P.n : '') + '</small>');
  }
  // Proximity data for the selected yardage. Counts per yardage button (current scope) decide which
  // buttons are enabled; a selection with no shots in this scope falls back to All.
  // Proximity data for the selected yardage + starting-lie filter. Button counts (current scope) decide
  // which yardage / lie buttons are enabled; a selection with no shots falls back to All.
  // v257 (Scott): distance groups like the Dispersion map – under 120 white, 120–169 red, 170+ blue
  var PROX_G = [{ id: 'u120', name: 'Under 120', lo: 0, hi: 120, mid: 80, color: '#ffffff', edge: '#3d4650', halo: '#26313a' },
    { id: 'm120', name: '120–169', lo: 120, hi: 170, mid: 145, color: '#e0313f', edge: '#7d1019', halo: '#fff' },
    { id: 'l170', name: '170+', lo: 170, hi: 1e9, mid: 185, color: '#1f73c9', edge: '#0d3d6e', halo: '#fff' }];
  function proxGOf(yd) { for (var i = 0; i < PROX_G.length; i++) if (yd >= PROX_G[i].lo && yd < PROX_G[i].hi) return PROX_G[i]; return PROX_G[0]; }
  function proxData() {
    var all = [], n = 0;
    (view.mapScope === 'all' ? savedRounds() : [round()]).forEach(function (r) { n++; SG.summarize(r, 'pga').proxList.forEach(function (m) { all.push(m); }); });
    if (view.proxGroup) all = all.filter(function (m) { return SG.reportGroup(m.from) === view.proxGroup; });
    var lie = view.proxLie || 'all', b = view.proxB || '~auto', auto = b === '~auto', counts, inB, lieCounts, gCounts, gsel;
    var byLie = function (L) { return lie === 'all' ? L : L.filter(function (m) { return m.fromGroup === lie; }); };
    var calc = function () {
      counts = {}; SG.PROX_BUCKETS.forEach(function (x) { counts[x.id] = byLie(all).filter(function (m) { return SG.inBucket(x.id, m.from); }).length; });
      gCounts = {}; PROX_G.forEach(function (g) { gCounts[g.id] = byLie(all).filter(function (m) { return SG.inBucket('all', m.from) && proxGOf(m.from) === g; }).length; });
      // v257: default (nothing tapped yet) = the busiest distance group, so the map opens uncluttered; a group tapped = that group
      gsel = null;
      if (auto) { b = 'all'; var mx = 0; PROX_G.forEach(function (g) { if (gCounts[g.id] > mx) { mx = gCounts[g.id]; gsel = g; } }); }
      else if (b === 'all' && view.proxG) gsel = PROX_G.filter(function (g) { return g.id === view.proxG && gCounts[g.id]; })[0] || null;
      if (view.proxGroup) gsel = null;
      if (!counts[b]) b = 'all';
      inB = view.proxGroup ? all.slice() : all.filter(function (m) { return SG.inBucket(b, m.from) && (!gsel || proxGOf(m.from) === gsel); });
      lieCounts = { all: inB.length }; SG.PROX_LIES.forEach(function (l) { lieCounts[l.id] = inB.filter(function (m) { return m.fromGroup === l.id; }).length; });
    };
    calc(); if (lie !== 'all' && !lieCounts[lie]) { lie = 'all'; calc(); }
    if (view.proxGroup) counts.all = all.length;
    return { list: byLie(inB), inB: inB, rounds: n, bucket: b, auto: auto && !!gsel, lie: lie, counts: counts, lieCounts: lieCounts, outside: byLie(all).length - counts.all, grp: gsel, gCounts: gCounts };
  }
  // green drawn 60 yd across (90 ft radius) at K px per ft, so shots, rings and the D1 benchmark ring share one scale
  var PX = { cx: 150, cy: 250, K: 1.3, Rg: 117, W: 300, H: 620, Z: 476 }; // Rg = 90 ft * K; Z = top of the lie strip
  // Where the shots come from: fairway strip in the middle, rough both sides, a bunker (right),
  // trees / other (bottom-left corner) and the tee box (par 3s) at the bottom of the fairway.
  function lieStrip() {
    var Z = PX.Z, H = PX.H, W = PX.W, fx0 = PX.cx - 46, fx1 = PX.cx + 46, t = function (x, y, s, a, c) { return '<text class="liet" x="' + x + '" y="' + y + '" text-anchor="' + (a || 'middle') + '" font-size="10" font-weight="900" fill="' + (c || '#fff') + '" letter-spacing=".5">' + s + '</text>'; };
    var o = '<g id="liestrip"><rect class="lie-rough" x="0" y="' + Z + '" width="' + W + '" height="' + (H - Z) + '" fill="#5f9e47"/>' +
      '<path d="M' + (fx0 + 8) + ' ' + Z + ' L' + (fx1 - 8) + ' ' + Z + ' L' + fx1 + ' ' + H + ' L' + fx0 + ' ' + H + ' Z" class="lie-fw" fill="#9fdf86"/>';
    for (var k = 0; k < 5; k++) o += '<rect class="lie-mow" x="' + (fx0 + 2) + '" y="' + (Z + 8 + k * 28) + '" width="' + (fx1 - fx0 - 4) + '" height="12" fill="#b3ea9e" opacity=".55"/>';
    o += '<ellipse id="lie-sand" cx="' + (W - 50) + '" cy="' + (Z + 40) + '" rx="32" ry="15" fill="#ecd27e" stroke="#c9a94f" stroke-width="2"/>' +
      '<rect id="lie-other" x="0" y="' + (H - 42) + '" width="62" height="42" fill="#2f6b2a"/><circle class="lie-tree" cx="14" cy="' + (H - 30) + '" r="9" fill="#1f4f1b"/><circle class="lie-tree" cx="46" cy="' + (H - 34) + '" r="10" fill="#1f4f1b"/>' +
      '<rect id="lie-tee" x="' + (PX.cx - 22) + '" y="' + (H - 24) + '" width="44" height="15" rx="4" fill="#c9f2b8" stroke="#fff" stroke-width="2"/>' +
      t(52, Z + 14, 'ROUGH') + t(PX.cx, Z + 14, 'FAIRWAY', 'middle', '#1d5c12') + t(W - 50, Z + 14, 'ROUGH') + t(W - 50, Z + 44, 'BUNKER', 'middle', '#7a5a10') +
      t(31, H - 46, 'OTHER') + t(PX.cx + 26, H - 12, 'TEE', 'start', '#1d5c12') + t(4, Z - 4, '↓ toward you', 'start', '#2f6b2a') + '</g>';
    return o;
  }
  // v124: approach proximity benchmarks (ft from the hole), one entry per SG baseline id (pga, lpga, d1m, d1w, scm, scw – see SG.BASELINES).
  // Adding or updating a benchmark is a data-only change here. Each entry:
  //   band: band width in yd (a row covers fromYd up to fromYd + band); open: true = the last row also covers everything beyond it
  //   source / caveat: one line each for the map-key ⓘ; est: { fromYd: 'how the estimate was made' }
  //   rows (sorted by distance), any of these shapes:
  //     [fromYd, ft, tag, sourceId]          tag 'sourced' | 'derived' | 'estimate'  (the prox-benchmarks.json format)
  //     [fromYd, [lowFt, highFt], tag, id]   range -> the ring sits at the middle
  //     [fromYd, lowFt, highFt, estimated?]  range (the original D1 women format)      [fromYd, ft, estimated?]  single number
  // A distance button at Y yd uses the band containing Y (150 -> the 150 band). No band there -> no ring and a
  // '<name>: no data at this distance' note (no extrapolating). A baseline with no entry -> 'No proximity benchmark for <name> yet'.
  // Data: /workspace/prox-benchmarks.json + .md (compiled Nov 1, 2026). D1 women is the original Shot Scope chart, unchanged.
  var PROX_BENCH = {
    pga: { band: 25, source: 'PGA Tour ShotLink (pgatour.com), 2026 season, from the fairway or a par-3 tee',
      caveat: 'Tour stats only count shots that finish on or around the green (big misses left out), so this ring looks tight next to your numbers (every shot, every lie).',
      rows: [[50, 17.2, 'sourced', 'pgatour_2026'], [75, 18.0, 'sourced', 'pgatour_2026'], [100, 20.25, 'sourced', 'pgatour_2026'], [125, 23.6, 'sourced', 'pgatour_2026'],
        [150, 28.4, 'sourced', 'pgatour_2026'], [175, 33.9, 'sourced', 'pgatour_2026'], [200, 41.3, 'sourced', 'pgatour_2026'], [225, 50.1, 'sourced', 'pgatour_2026']] },
    lpga: { band: 25, source: 'LPGA Tour averages from KPMG Performance Insights, July 2024 (season to date)',
      caveat: 'Tour stat, probably only shots finishing on or around the green; the 2025 averages ran about 10% higher.',
      est: { 50: 'PGA Tour 50\u201375 yd \u00d7 the LPGA/PGA ratio at 75\u2013100 yd (0.972)', 200: 'PGA Tour 200\u2013225 yd \u00d7 the LPGA/PGA ratio at 175\u2013200 yd (1.142)' },
      rows: [[50, 16.7, 'estimate', 'est'], [75, 17.5, 'sourced', 'kpmg_wso2024'], [100, 20.1, 'sourced', 'kpmg_wso2024'], [125, 24.8, 'sourced', 'kpmg_wso2024'],
        [150, 31.5, 'sourced', 'kpmg_wso2024'], [175, 38.7, 'sourced', 'kpmg_wso2024'], [200, 47.1, 'estimate', 'est']] },
    d1m: { band: 25, open: true, source: 'Upgame (Trackman), Pac-12 men: 7 teams, 700+ rounds, 2022',
      caveat: 'One conference, user-entered shots, all approach lies (closest to how Strokewise counts).',
      rows: [[50, 21.8, 'sourced', 'upgame_pac12'], [75, 23.2, 'sourced', 'upgame_pac12'], [100, 26.3, 'sourced', 'upgame_pac12'], [125, 29.9, 'sourced', 'upgame_pac12'],
        [150, 34.0, 'sourced', 'upgame_pac12'], [175, 40.6, 'sourced', 'upgame_pac12'], [200, 50.1, 'sourced', 'upgame_pac12'], [225, 60.7, 'sourced', 'upgame_pac12'], [250, 100.1, 'sourced', 'upgame_pac12']] },
    // D1 women: Shot Scope D1 women's chart (ft), 10-yd bands. 180 yd and up are not on the chart: extended from the trend and marked estimated.
    d1w: { band: 10, open: true, source: 'Shot Scope D1 women\u2019s benchmarks', estNote: '180 yd and beyond is our estimate from the trend, not on the chart',
      caveat: 'The chart gives a low\u2013high range per 10 yd; the ring sits at the middle, a rough stand-in for the average.',
      rows: [[40, 12, 18], [50, 14, 20], [60, 15, 22], [70, 16, 24], [80, 18, 26], [90, 20, 28], [100, 22, 32], [110, 24, 36], [120, 26, 40], [130, 28, 45],
        [140, 30, 50], [150, 33, 55], [160, 36, 60], [170, 39, 65], [180, 42, 70, true], [190, 45, 75, true], [200, 48, 80, true]] },
    scm: { band: 50, open: true, source: 'Shot Scope handicap-0 golfers (Golf Monthly, Apr 2025), 50-yd bands',
      caveat: 'Amateur tracker averages: every approach, misses included; not split by gender (mostly men).',
      rows: [[50, 26, 'sourced', 'shotscope_gm'], [100, 38, 'sourced', 'shotscope_gm'], [150, 54, 'sourced', 'shotscope_gm'], [200, 92, 'sourced', 'shotscope_gm']] },
    scw: { band: 25, source: 'Shot Scope \u201cThe Women\u2019s Game, By The Numbers\u201d (May 2026), scratch women',
      caveat: 'Amateur tracker averages: every approach, misses included.',
      est: { 50: '75\u2013100 yd (32 ft) \u00d7 the Pac-12 men ratio 21.8/23.2', 175: '150\u2013175 yd (89 ft) \u00d7 the Pac-12 men ratio 40.6/34.0' },
      rows: [[50, 30.1, 'estimate', 'est'], [75, 32, 'sourced', 'shotscope_women2026'], [100, 42, 'sourced', 'shotscope_women2026'], [125, 60, 'sourced', 'shotscope_women2026'],
        [150, 89, 'sourced', 'shotscope_women2026'], [175, 106.3, 'estimate', 'est']] }
  };
  var BENCH_SHORT = { pga: 'PGA Tour', lpga: 'LPGA', d1m: 'D1 men', d1w: 'D1 women', scm: 'Scratch men', scw: 'Scratch women' };
  function benchName(id) { return BENCH_SHORT[id] || SG.baseline(id).name; }
  function benchHasData(id) { var E = PROX_BENCH[id]; return !!(E && E.rows && E.rows.length); }
  function benchRow(r) { // -> { from, lo, hi, est, tag } for any of the row shapes above
    var v = r[1], lo, hi, est, tag;
    if (Array.isArray(v)) { lo = v[0]; hi = v[1]; tag = r[2]; est = tag === 'estimate'; }
    else if (typeof r[2] === 'number') { lo = v; hi = r[2]; est = !!r[3]; tag = est ? 'estimate' : 'sourced'; }
    else { lo = hi = v; est = r[2] === true || r[2] === 'estimate'; tag = typeof r[2] === 'string' ? r[2] : est ? 'estimate' : 'sourced'; }
    return { from: r[0], lo: lo, hi: hi, est: est, tag: tag, range: lo !== hi }; }
  function proxBench(yd, id) { id = id || 'd1w'; var E = PROX_BENCH[id]; yd = Number(yd); if (!E || !E.rows || !E.rows.length || !isFinite(yd)) return null;
    var band = E.band || 10, R = E.rows.map(benchRow), i = -1; R.forEach(function (r, k) { if (yd >= r.from) i = k; }); if (i < 0) return null;
    var b = R[i], nx = R[i + 1], last = !nx, to = nx ? Math.min(nx.from, b.from + band) : b.from + band;
    if (yd >= to && !(last && E.open)) return null; // a gap between bands, or past the last band: no data at this distance
    return { id: id, name: benchName(id), source: E.source || '', caveat: E.caveat || '', estNote: b.est ? ((E.est && E.est[b.from]) || E.estNote || '') : '', from: b.from, to: to, open: last && !!E.open,
      range: b.range, lo: b.lo, hi: b.hi, ft: (b.lo + b.hi) / 2, est: b.est, tag: b.tag }; }
  function d1Bench(yd) { var B = proxBench(yd, 'd1w'); return B ? { from: B.from, lo: B.lo, hi: B.hi, ft: B.ft, est: B.est } : null; } // kept for the D1 tests / older callers
  // the ring keeps its old id (#d1ring) so the heat layer keeps it on top; data-bench says which benchmark it is
  function benchRing(bucket, id, noLab) { var B = proxBench(bucket, id); if (!B) return ''; // v257: noLab – the page names it under the map
    var r = B.ft * PX.K, ty = Math.max(14, PX.cy - r - 5), lab = B.name + ' avg ' + Math.round(B.ft) + '\u2019' + (B.est ? ' est.' : '');
    return '<g id="d1ring" class="benchring" data-lab="' + esc(lab) + '" data-bench="' + B.id + '" data-ft="' + B.ft + '" data-est="' + (B.est ? 1 : 0) + '"><circle class="d1halo" cx="' + PX.cx + '" cy="' + PX.cy + '" r="' + f1(r) + '" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="5"/>' +
      '<circle cx="' + PX.cx + '" cy="' + PX.cy + '" r="' + f1(r) + '" class="d1line" fill="none" stroke="#e00016" stroke-width="2.6" stroke-dasharray="9 6"/>' +
      (noLab ? '' : '<text class="d1lab" x="' + PX.cx + '" y="' + f1(ty) + '" text-anchor="middle" font-size="11" font-weight="900" fill="#c00012" stroke="#fff" stroke-width="3" paint-order="stroke">' + lab + '</text>') + '</g>'; }
  // Zoom: a selected yardage shows the benchmark ring + 10 ft as the green radius; a distance group uses the ring at its midpoint;
  // All 40-200 (or a benchmark with no data) keeps the 60-yd green (90 ft). The green is always PX.Rg px across, so K (px per ft) changes per distance.
  function grpMid(group) { var g = String(group).replace(' yd', '').split(/[-+]/), lo = +g[0], hi = g[1] ? +g[1] : lo + 20; return (lo + hi) / 2; } // '130-160' -> 145, '200+' -> 210
  function proxZoomFt(bucket, group, bench) {
    if (group) bucket = grpMid(group);
    var B2 = proxBench(bucket, bench); return B2 ? B2.ft + 10 : 90; }
  function proxSVG(list, bucket, zoomFt, opts) {
    opts = opts || {}; var BID = opts.bench || 'd1w'; // Compare + PDF: D1 women, as before
    var RFT = zoomFt || proxZoomFt(bucket, null, BID); PX.K = PX.Rg / RFT; var HMAX = RFT * 0.97;
    var out = '<svg id="proxmap" viewBox="0 0 ' + PX.W + ' ' + PX.H + '" role="img" aria-label="Approach proximity">' +
      '<rect class="pbg" width="' + PX.W + '" height="' + PX.H + '" fill="#cfe8c4"/>' + lieStrip() + '<circle class="pgreen" cx="' + PX.cx + '" cy="' + PX.cy + '" r="' + PX.Rg + '" fill="#3da33d" stroke="#145214" stroke-width="4"/>';
    // ring step per zoom: 5 ft under 40 ft, 10 ft under 80, else 15; labels every ring, or every other one at 5-ft steps
    var step = RFT < 40 ? 5 : RFT < 80 ? 10 : 15, rings = []; for (var rf = step; rf < RFT - 2; rf += step) rings.push(rf);
    out += '<g id="proxrings" data-step="' + step + '" data-rft="' + Math.round(RFT) + '">';
    rings.reverse().forEach(function (ft, i) { var lab = step === 5 ? ft % 10 === 0 : true;
      out += '<circle class="pring' + (ft % (step * 2) ? '' : ' pring2') + '" cx="' + PX.cx + '" cy="' + PX.cy + '" r="' + f1(ft * PX.K) + '" fill="none" stroke="#fff" stroke-width="' + (ft % (step * 2) ? 1.2 : 2) + '" stroke-opacity=".85"/>' +
        (lab ? '<text class="ring" x="' + f1(PX.cx + 2 + ft * PX.K * 0.707) + '" y="' + f1(PX.cy + 11 + ft * PX.K * 0.707) + '" font-size="10" font-weight="800" fill="#fff">' + ft + (i === 0 || (step === 5 && i === 1) ? ' ft' : '') + '</text>' : '');
    });
    out += '</g>';
    out += '<circle class="phole" cx="' + PX.cx + '" cy="' + PX.cy + '" r="5" fill="#000"/><line class="ppole" x1="' + PX.cx + '" y1="' + PX.cy + '" x2="' + PX.cx + '" y2="' + (PX.cy - 28) + '" stroke="#000" stroke-width="3"/>' +
      '<path class="pflag" d="M' + PX.cx + ' ' + (PX.cy - 28) + ' l18 6 l-18 6z" fill="#d0213a"/>';
    var seen = {}, tr = '', dots = '', labels = '', pend = [], nd = 0, LN = { rough: 'Rough', deep: 'Deep rough', fairway: 'Fairway', sand: 'Bunker', hazard: 'Hazard', ob: 'OB', recovery: 'Trees' };
    // labels avoid each other, the dots and the canvas edge: try below, above, right, left, then further out
    var boxes = [], hit2 = function (b) { return boxes.some(function (o) { return b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]; }); };
    var lbl = function (x, y, t1, t2, col) {
      var w = Math.max(t1.length, (t2 || '').length) * 7.4 + 4, h = t2 ? 23 : 12, best = null;
      [[0, 19], [0, -12 - h], [12 + w / 2, 4 - h / 2], [-12 - w / 2, 4 - h / 2], [0, 32], [0, -25 - h], [16 + w / 2, 16 - h / 2], [-16 - w / 2, 16 - h / 2], [0, 45], [0, -38 - h]].some(function (o) {
        var cx = Math.max(w / 2 + 2, Math.min(PX.W - w / 2 - 2, x + o[0])), ty = y + o[1], b = [cx - w / 2, ty - 10, cx + w / 2, ty - 10 + h];
        if (!best) best = [cx, ty, b];
        if (!hit2(b) && b[1] >= 22 && b[3] <= PX.H - 2) { best = [cx, ty, b]; return true; }
      });
      boxes.push(best[2]); var cx = best[0], ty = best[1];
      return '<text class="xlbl" x="' + f1(cx) + '" y="' + f1(ty) + '" text-anchor="middle" font-size="11" font-weight="900" fill="' + col + '" stroke="#fff" stroke-width="3" paint-order="stroke">' + esc(t1) +
        (t2 ? '<tspan x="' + f1(cx) + '" dy="11">' + esc(t2) + '</tspan>' : '') + '</text>';
    };
    var clampXY = function (q) { return [Math.max(14, Math.min(PX.W - 14, q[0])), Math.max(36, Math.min(PX.Z - 12, q[1]))]; };
    // where each tracer starts: the lie the regulation shot was hit from (see the strip below the green)
    var sc = {}, starts = '';
    var startAt = function (m) {
      var g = m.fromGroup || 'other', j = sc[g] = (sc[g] || 0) + 1, sp = ((j - 1) % 5 - 2) * 9, row = Math.floor((j - 1) / 5) % 2 * 12;
      if (g === 'fairway') return [PX.cx + sp * 1.4, PX.Z + 72 + row, g];
      if (g === 'rough') {
        var sd = /left$/.test(m.fromDir || '') ? -1 : /right$/.test(m.fromDir || '') ? 1 : (sc.rl || 0) <= (sc.rr || 0) ? -1 : 1; // unknown side -> the emptier side
        if (sd < 0) sc.rl = (sc.rl || 0) + 1; else sc.rr = (sc.rr || 0) + 1;
        return sd < 0 ? [52 + sp, PX.Z + 68 + row, 'rough-left'] : [PX.W - 50 + sp, PX.Z + 98 + row, 'rough-right'];
      }
      if (g === 'sand') return [PX.W - 50 + sp * 0.8, PX.Z + 40, g];
      if (g === 'tee') return [PX.cx + sp, PX.H - 17, g];
      return [30 + sp * 0.6, PX.H - 20 - row, g];
    };
    list.forEach(function (m, i) {
      // PDF report version (view.proxReport): line colour = SG distance group (SG.REPORT_GROUPS); marker = result
      var RG = view.proxReport ? (SG.REPORT_GROUPS.filter(function (g) { return g.id === SG.reportGroup(m.from); })[0] || { color: '#555', halo: '#fff' }) : opts.groups ? proxGOf(m.from) : null; // v257: All on the page = coloured by distance group
      var col = RG ? RG.color : m.hit ? '#1e6fd9' : '#e0102a', q, kind, clamped = false, label, label2 = '';
      if (m.hit) {
        if (m.holed) { var jh = seen.h = (seen.h || 0) + 1; q = [PX.cx - 14 + (jh - 1) * 14, PX.cy + 14]; kind = 'holed'; label = ''; }
        else {
          var nod = !m.dir, rr = Math.min(m.ft, HMAX) * PX.K, key = (m.dir || 'n') + Math.round(rr / 8), j = seen[key] = (seen[key] || 0) + 1;
          q = pt(PX.cx, PX.cy, rr, (nod ? 90 : SG.DIR_ANGLE[m.dir]) + (j - 1) * 7); kind = nod ? 'hitnodir' : 'hit';
          clamped = m.ft > HMAX; label = Math.round(m.ft) + '’' + (clamped ? ' ›' : '') + (m.chipIn ? ' (chip-in)' : '');
        }
      } else if (!m.dir) {
        q = [PX.W - 22 - (nd % 6) * 26, 52 + Math.floor(nd / 6) * 34]; nd++; kind = 'missnodir';
        label = m.lie === 'ob' ? 'OB' : Math.round(m.yd) + ' yd';
      } else {
        var r0 = PX.Rg + 12 + (m.proxFt == null ? 30 : Math.min(m.proxFt, 150) * 0.35), jm = seen['m' + m.dir] = (seen['m' + m.dir] || 0) + 1;
        var raw = pt(PX.cx, PX.cy, r0, SG.DIR_ANGLE[m.dir] + (jm - 1) * 8); q = clampXY(raw); clamped = q[0] !== raw[0] || q[1] !== raw[1];
        kind = 'miss'; label = m.lie === 'ob' ? 'OB' : Math.round(m.yd) + ' yd' + (clamped ? ' ›' : ''); label2 = m.lie === 'ob' ? '' : (LN[m.lie] || m.lie);
      }
      var x = f1(q[0]), y = f1(q[1]), st = startAt(m), ox = st[0], oy = st[1];
      if (kind !== 'missnodir') tr += (RG && !opts.groups ? '<path d="' + flight(ox, oy, q[0], q[1], i) + '" fill="none" stroke="' + RG.halo + '" stroke-width="5.5" stroke-opacity=".8"/>' : '') +
        '<path class="tracer"' + (RG ? ' data-group="' + SG.reportGroup(m.from) + '"' : '') + ' data-start="' + st[2] + '" data-sx="' + f1(ox) + '" data-sy="' + f1(oy) + '" data-ex="' + x + '" data-ey="' + y + '" d="' + flight(ox, oy, q[0], q[1], i) + '" fill="none" stroke="' + col + '" stroke-width="' + (RG && !opts.groups ? 3 : 2.5) + '" stroke-opacity="' + (RG ? 1 : 0.75) + '"/>';
      starts += '<circle class="xstart" data-start="' + st[2] + '" data-hole="' + m.hole + '" cx="' + f1(ox) + '" cy="' + f1(oy) + '" r="4" fill="#fff" stroke="' + col + '" stroke-width="2"/>';
      var tapT = opts.page ? (m.hit ? (m.holed ? 'Holed' : Math.round(m.ft) + ' ft from the hole') : m.lie === 'ob' ? 'OB' : Math.round(m.yd) + ' yd left' + (LN[m.lie] ? ' · ' + LN[m.lie] : '')) + ' · hole ' + m.hole + ' · from ' + Math.round(m.from) + ' yd' : '';
      var attrs = (tapT ? ' data-act="proxdot" data-t="' + esc(tapT) + '" role="button" aria-label="' + esc(tapT) + '"' : '') + ' class="xdot" data-hd="' + (kind === 'holed' ? 0 : /^miss/.test(kind) ? (m.yd || 0) : (m.proxFt || 0)) + '" data-hu="' + (/^miss/.test(kind) ? 'yd' : 'ft') + '" data-kind="' + kind + '" data-hole="' + m.hole + '" data-from="' + m.from + '"' + (clamped ? ' data-clamped="1"' : '');
      if (kind === 'holed') dots += '<path' + attrs + ' d="M' + x + ' ' + (y - 10) + ' l3 6.5 7 .8 -5.3 4.8 1.5 7 -6.2 -3.6 -6.2 3.6 1.5 -7 -5.3 -4.8 7 -.8z" fill="#ffd23f" stroke="#1e6fd9" stroke-width="2"/>';
      else if (kind === 'hitnodir' || kind === 'missnodir') dots += '<g' + attrs + ' data-x="' + x + '" data-y="' + y + '"><path d="M' + x + ' ' + (y - 10) + ' l10 10 -10 10 -10 -10z" fill="' + (RG && !m.hit ? '#fff' : col) + '" stroke="' + (RG && !m.hit ? col : '#000') + '" stroke-width="' + (RG && !m.hit ? 3.5 : 2) + '"/><text x="' + x + '" y="' + (+y + 4.5) + '" text-anchor="middle" font-size="12" font-weight="900" fill="' + (RG && (!m.hit || RG.halo === '#000') ? '#000' : '#fff') + '">?</text></g>';
      else if (opts.groups) dots += '<circle' + attrs + ' cx="' + x + '" cy="' + y + '" r="6.5" fill="' + col + '" stroke="' + RG.edge + '" stroke-width="2"/>'; // v257: like Dispersion – the colour is the distance group; on or off the green is where it sits
      else if (RG && !m.hit) dots += '<g' + attrs + '><circle cx="' + x + '" cy="' + y + '" r="7.5" fill="#fff" stroke="' + col + '" stroke-width="3.5"/><path d="M' + f1(q[0] - 3.5) + ' ' + f1(q[1] - 3.5) + ' l7 7 m0 -7 l-7 7" stroke="#000" stroke-width="2.2"/></g>';
      else dots += '<circle' + attrs + ' cx="' + x + '" cy="' + y + '" r="6.5" fill="' + col + '" stroke="#000" stroke-width="2"/>';
      if (label && !(opts.page && (!m.hit || opts.groups))) pend.push([q[0], q[1], label, label2, RG ? '#000' : m.hit ? '#0b3d91' : '#9b0016']); // v257: on the page a miss's yards + lie show when its dot is tapped
      boxes.push([q[0] - 8, q[1] - 10, q[0] + 8, q[1] + 10]);
    });
    pend.forEach(function (p) { labels += lbl(p[0], p[1], p[2], p[3], p[4]); });
    // v124 (page only): crop the empty sky above the green – the LEFT / LONG / RIGHT row sits just above the highest dot, label or the green
    var Y0 = 0;
    if (opts.crop && !nd) { var top = PX.cy - PX.Rg - 8; boxes.forEach(function (b) { top = Math.min(top, b[1] - 10); }); Y0 = Math.max(0, Math.floor(top - 20)); }
    if (Y0) out = out.replace('viewBox="0 0 ' + PX.W + ' ' + PX.H + '"', 'viewBox="0 ' + Y0 + ' ' + PX.W + ' ' + (PX.H - Y0) + '" data-crop="' + Y0 + '"');
    out += tr + starts + dots + labels + '<text class="pdir" x="' + PX.cx + '" y="' + (Y0 + 16) + '" text-anchor="middle" font-size="13" font-weight="800">LONG ↑</text>' +
      '<text class="pdir" x="6" y="' + (Y0 + 16) + '" font-size="13" font-weight="800">◀ LEFT</text><text class="pdir" x="' + (PX.W - 6) + '" y="' + (Y0 + 16) + '" text-anchor="end" font-size="13" font-weight="800">RIGHT ▶</text>' +
      (nd ? '<text class="pdir pnodir" x="' + (PX.W - 8) + '" y="34" text-anchor="end" font-size="11" font-weight="800">missed, no direction ↓</text>' : '');
    if (opts.nobench) out += '<text class="nobenchlab" id="nobenchlab" x="' + PX.cx + '" y="' + (PX.cy - PX.Rg + 17) + '" text-anchor="middle" font-size="10" fill="#3f4c58" stroke="#fff" stroke-width="2.5" paint-order="stroke">' + esc(opts.nobench) + '</text>';
    if (opts.groups) out += PROX_G.map(function (g) { var B = proxBench(g.mid, BID); if (!B || !list.some(function (m) { return proxGOf(m.from) === g; })) return '';
      var r = f1(B.ft * PX.K); return '<g class="grpring" data-g="' + g.id + '"><circle cx="' + PX.cx + '" cy="' + PX.cy + '" r="' + r + '" fill="none" stroke="' + g.halo + '" stroke-opacity=".55" stroke-width="4.5"/>' +
        '<circle cx="' + PX.cx + '" cy="' + PX.cy + '" r="' + r + '" fill="none" stroke="' + g.color + '" stroke-width="2.2" stroke-dasharray="8 6"/></g>'; }).join(''); // v257: one benchmark ring per group
    return out + benchRing(bucket, BID, opts.page) + '</svg>';
  }
  function proxBenchId() { var r = round() || savedRounds()[0]; return view.proxReport ? myBench(r && r.player) : view.proxBench || blOf(r); } // v177: the report uses the player's benchmark (was always D1 women) // the PDF report keeps D1 women, as before // v124: picked on the page, else the open round's SG baseline
  function proxHTML(all) {
    var D = proxData(), L = D.list, P = SG.proxStats(L), miss = L.filter(function (m) { return !m.hit; });
    // v257 (Scott): All + three distance groups (like the Dispersion map); one yardage from the list beside them
    var G = D.grp, rail = PROX_G.map(function (g) { var c = D.gCounts[g.id], on = G === g;
      return '<button class="ybtn ygrp' + (on ? ' sel' : '') + '" data-act="proxg" data-v="' + g.id + '" data-n="' + c + '"' + (c ? '' : ' disabled') + ' aria-pressed="' + on + '" aria-label="' + g.name + ' yards, ' + c + ' shot' + (c === 1 ? '' : 's') + '">' +
        '<b><i class="gsw" style="background:' + g.color + ';border-color:' + g.edge + '"></i>' + g.name + '</b><small>' + c + '</small></button>'; }).join('');
    var ydSel = '<select id="proxyd" class="proxyd' + (D.bucket !== 'all' ? ' sel' : '') + '" data-f="proxyd" aria-label="One distance"><option value="">One distance…</option>' +
      SG.PROX_BUCKETS.slice(1).reverse().filter(function (x) { return D.counts[x.id]; }).map(function (x) { return '<option value="' + x.id + '"' + (x.id === D.bucket ? ' selected' : '') + '>' + x.yd + ' yd · ' + D.counts[x.id] + '</option>'; }).join('') + '</select>';
    var bname = view.proxGroup ? view.proxGroup + ' yd group' : G ? G.name + ' yd' : D.bucket === 'all' ? 'All 40–200 yd' : D.bucket + ' yd';
    var allG = !view.proxGroup && !G && D.bucket === 'all' && !view.proxReport; // All on the page: coloured by distance group
    var scope = all ? ' in ' + D.rounds + ' round' + (D.rounds === 1 ? '' : 's') : ' this round';
    var LIE_NM = { all: 'All lies' }, LIE_SH = { all: 'All' }; SG.PROX_LIES.forEach(function (l) { LIE_NM[l.id] = l.name; LIE_SH[l.id] = l.name; });
    var chips = ['all'].concat(SG.PROX_LIES.map(function (l) { return l.id; })).map(function (id) {
      var c = D.lieCounts[id];
      return '<button class="liebtn' + (id === D.lie ? ' sel' : '') + '" data-act="proxlie" data-v="' + id + '" data-n="' + c + '"' + (c ? '' : ' disabled') + ' aria-pressed="' + (id === D.lie) + '" aria-label="' + LIE_NM[id] + ', ' + c + ' shot' + (c === 1 ? '' : 's') + '">' + LIE_SH[id] + ' <small>' + c + '</small></button>';
    }).join('');
    var rows = SG.proxByLie(D.inB), warns = SG.proxWarnings(rows), wid = {}; warns.forEach(function (w) { wid[w.id] = 1; });
    var pct = function (r) { return r.n ? r.hits + '/' + r.n + ' (' + Math.round(r.hitPct) + '%)' : '–'; };
    var lieTab = '<table class="dirtab lietab clubtab" id="lietab"><tr><th>Lie</th><th class="num">Shots</th><th class="num">Greens hit</th><th class="num">Avg hit</th><th class="num">Avg all</th></tr>' +
      rows.map(function (r) { return '<tr data-lie="' + r.id + '" class="' + (wid[r.id] ? 'warn' : '') + (r.id === D.lie ? ' sel' : '') + '"><td>' + (wid[r.id] ? '⚠ ' : '') + r.name + '</td><td class="num">' + r.n + '</td><td class="num">' + pct(r) +
        '</td><td class="num">' + fmtFt(r.avgHitFt) + '</td><td class="num">' + fmtFt(r.avgAllFt) + '</td></tr>'; }).join('') + '</table>';
    var warnHTML = warns.map(function (w) { return '<p class="warnmsg" data-lie="' + w.id + '">⚠ ' + esc(w.text) + '</p>'; }).join('');
    // v124: the red ring follows a benchmark – the round's SG baseline by default (All rounds: the open round's), or the one picked
    // in the small selector on this page (this view only; the round's saved baseline is not changed)
    var BID = proxBenchId(), BNM = benchName(BID), hasB = benchHasData(BID), B1 = !view.proxGroup ? proxBench(G ? G.mid : D.bucket, BID) : null;
    var bsel = '<label class="benchsel" id="benchsel"><i class="ln dash" aria-hidden="true"></i><select id="proxbench" data-f="proxbench" aria-label="Benchmark ring">' + SG.BASELINES.map(function (b) {
      var has = benchHasData(b.id); return '<option value="' + b.id + '"' + (b.id === BID ? ' selected' : '') + (has ? '' : ' data-nodata="1" class="nodata"') + '>' + benchName(b.id) + (has ? '' : ' (no data)') + '</option>'; }).join('') + '</select></label>';
    var dflt = !view.proxBench || view.proxBench === blOf(round());
    // no ring: the benchmark has no numbers at all, or none for this distance (no extrapolating). All 40–200 never has a ring.
    var nob = !hasB ? 'No proximity benchmark for ' + BNM + ' yet' : !B1 && !view.proxGroup && (G || D.bucket !== 'all') ? BNM + ': no data at this distance' : '';
    var EB = PROX_BENCH[BID] || {}, srcLine = hasB ? '<p id="benchsrc"><b>' + esc(BNM) + '</b>: ' + esc(EB.source || '') + '. ' + esc(EB.caveat || '') + '</p>' : '';
    // the explanations that used to sit on the page now live behind small ⓘ buttons
    var tipTiles = '<b>Shots</b>: approaches in the map below. <b>Greens hit</b>: how many reached the green in regulation. <b>Avg prox · hit</b>: average first-putt distance on the greens you hit. ' +
      '<b>Avg prox · all</b>: hits and misses together (a miss counts its yards left × 3 as feet; OB is left out). ' +
      'One shot per hole, the same as the GIR and Approach-miss maps: the shot that reached the green in regulation (blue), or the regulation miss (red: par 3 = tee shot, par 4 = 2nd shot, par 5 = 3rd shot). ' +
      'A chip-in from 30 yd or closer right after counts as reaching the green (its proximity = the chip distance). Only finished holes count.' +
      (D.outside ? ' <span id="proxout">' + D.outside + ' regulation shot' + (D.outside === 1 ? '' : 's') + ' from outside 40–200 yd (e.g. a par-4 tee shot that missed, or under 35 yd) not shown.</span>' : '');
    var tipDist = 'Each button is the distance the shot was hit from, rounded to the nearest 10 yd, halves up (144 → 140, 145 → 150), so 150 = 145 to 154 yd. The small number is the shot count; greyed-out buttons have none. ' +
      'The lie buttons filter the map and numbers by where the shot was hit from (Rough includes deep rough; Other = trees, hazard and anything else). ⚠ = a lie with 3+ shots and no greens hit, or 30+ points worse than from the fairway.';
    var sw = function (c, b) { return '<i class="sw" style="background:' + c + (b ? ';border:1px solid ' + b : '') + '"></i>'; };
    var tipKey = '<div class="legend proxkey">' + (B1 ? '<span><i class="ln dash"></i>Red dashed ring = ' + esc(BNM) + ' average for this distance</span>' : '') +
      '<span><i class="dot" style="background:#1e6fd9"></i>Blue = hit the green, placed at the first-putt distance (ft) and direction from the hole</span>' +
      '<span><i class="dot" style="background:#e0102a"></i>Red = missed the green, in the miss direction; label = yards left + lie (› = further than the picture, drawn at the edge)</span>' +
      '<span><svg width="14" height="14" viewBox="0 0 20 20" style="flex:none"><path d="M10 1 l9 9 -9 9 -9 -9z" fill="#9aa5ae" stroke="#fff" stroke-width="1.5"/><text x="10" y="14" text-anchor="middle" font-size="11" fill="#fff">?</text></svg>No direction entered: blue sits straight up at its distance, red in the top-right corner</span>' +
      '<span><i class="dot" style="background:#fff;border:1px solid #6d7a86"></i>Where the shot was hit from, on the strip under the green:</span>' +
      '<span>' + sw('#b2e08f', '#4f9e3e') + 'Fairway (middle)</span><span>' + sw('#7dbb64', '#3f8a3a') + 'Rough – left or right from the direction you entered for the shot before, otherwise the side with fewer shots</span>' +
      '<span>' + sw('#f2d785', '#c29a2e') + 'Bunker</span><span>' + sw('#d2f0c0', '#4f9e3e') + 'Tee box (par 3s)</span><span>' + sw('#4e8f43', '#2f6b2a') + 'Trees / hazard drop / other</span>' +
      '<span><b class="star">★</b>Holed out</span><span>White rings: distance from the hole in ft. The scale changes per distance: for a yardage the green reaches the benchmark ring + 10 ft; for All (or a benchmark with no numbers yet), 60 yd across (90 ft). Hits farther than that sit at the edge (label ends with ›).</span></div>' +
      (B1 ? '<p id="d1note">Red dashed ring = ' + esc(BNM) + ' average proximity from ' + B1.from + (B1.open ? '+' : '\u2013' + B1.to) + ' yd (' + (B1.range ? B1.lo + '\u2013' + B1.hi + ' ft range, ring at the middle' : (Math.round(B1.ft * 10) / 10) + ' ft') + (B1.est ? '; est. = estimate' + (B1.estNote ? ': ' + esc(B1.estNote) : '') : '') + '). A distance button uses the band that contains it (' + B1.from + ' yd \u2192 ' + B1.from + (B1.open ? '+' : '\u2013' + B1.to) + ' yd).</p>' : '') + srcLine +
      '<p id="benchnote">The ring uses ' + (dflt ? (all ? 'the open round\u2019s benchmark (' + esc(BNM) + ') for every round shown' : 'this round\u2019s benchmark (' + esc(BNM) + ')') : esc(BNM) + ', picked above (just for this view – the round\u2019s own benchmark is ' + esc(benchName(blOf(round()))) + ')') +
      '. Change it with the small selector next to Distance. ' + (nob ? nob + ' \u2013 no ring, and the green shows 60 yd across (90 ft). ' : '') + (function () { var no = SG.BASELINES.filter(function (b) { return !benchHasData(b.id); }).map(function (b) { return benchName(b.id); }); return no.length ? 'No proximity numbers yet for: ' + no.join(', ') + '.' : 'The benchmarks use different definitions and years \u2013 compare against one, not across them.'; })() + '</p>';
    return '<div class="mapsum clubsum proxsum" id="mapsum"><span><b>' + P.n + '</b> approach' + (P.n === 1 ? '' : 'es') + ' from <b id="proxsel">' + bname + '</b>' + (D.lie === 'all' ? '' : ', <b id="proxliesel">' + LIE_NM[D.lie] + '</b>') + scope + '</span>' +
      tipBtn('proxtiles', 'i', 'About these numbers') + '</div>' + tipText('proxtiles', tipTiles) +
      '<div class="quickview clubqv proxqv" id="proxstats">' + /* v257: the shot count is in the line above */
      clubQV('gir', 'Greens hit', P.n ? P.hits + ' / ' + P.n : '–', P.n ? Math.round(P.hitPct) + '%' : '&nbsp;') +
      clubQV('proxhit', 'Avg prox', fmtFt(P.avgHitFt), 'greens hit') + clubQV('proxall', 'Avg prox', fmtFt(P.avgAllFt), 'all shots') + '</div>' +
      '<div id="proxwarn">' + warnHTML + '</div>' +
      '<div class="proxhrow"><h3 class="clubh3">Distance (yd)' + tipBtn('proxdist', 'i', 'About the distance buttons') + '</h3>' + ydSel + '</div>' + tipText('proxdist', tipDist) +
      '<div class="proxrail proxgrp" id="proxrail" role="group" aria-label="Approach distance">' +
      '<button class="yall' + (allG ? ' sel' : '') + '" data-act="proxg" data-v="all" data-n="' + D.counts.all + '" aria-pressed="' + allG + '" aria-label="All 40 to 200 yards, ' + D.counts.all + ' shot' + (D.counts.all === 1 ? '' : 's') + '"><b>All</b><small>' + D.counts.all + '</small></button>' + rail + '</div>' +
      '<div class="proxctl"><p class="proxlbl">Hit from</p><span class="heatslot" id="heatslot"></span></div><div class="liechips" id="liechips" role="group" aria-label="Starting lie">' + chips + '</div>' +
      '<div class="proxwrap">' + proxSVG(L, view.proxGroup ? grpMid(view.proxGroup) : G ? G.mid : D.bucket, null, { bench: BID, crop: !view.proxReport, nobench: allG ? '' : nob, groups: allG, page: !view.proxReport }) + '</div>' +
      '<div class="legend proxleg">' + (allG ? PROX_G.filter(function (g) { return D.gCounts[g.id]; }).map(function (g) { return '<span><i class="dot" style="background:' + g.color + ';border:1px solid ' + g.edge + '"></i>' + g.name + '</span>'; }).join('') +
        '' :
        '<span><i class="dot" style="background:#1e6fd9"></i>Hit green</span><span><i class="dot" style="background:#e0102a"></i>Missed</span>') +
      tipBtn('proxkey', 'i', 'How to read the map') + '</div>' + tipText('proxkey', tipKey) +
      '<div class="proxbrow">' + bsel + (B1 || allG ? '<span id="benchleg">' + (allG ? 'average – one ring per group' : 'average from here: ' + Math.round(B1.ft) + ' ft') + '</span>' : nob ? '<span class="nobench" id="nobench">' + esc(nob) + '</span>' : '') + '</div>' +
      '<p class="proxtap" id="proxtap">Tap a dot for its distance, lie and hole.</p>' +
      '<h3>By lie – ' + bname + '</h3>' + lieTab +
      '<h3>Misses by direction</h3>' + dirTable(miss).replace('(not plotted)', '(drawn as ?)').replace('class="dirtab"', 'class="dirtab clubtab"');
  }
  // ---------- pin-location map ----------
  // ONE entry per finished hole with a pin set (its regulation shot - see SG regApproach)
  function pinData() {
    var D = { holes: [], noPin: 0, rounds: 0 };
    (view.mapScope === 'all' ? savedRounds() : [round()]).forEach(function (r) {
      var S = SG.summarize(r, 'pga'); D.rounds++; D.noPin += S.noPin;
      S.pinHoles.forEach(function (x) { if (!x.appr) return; var o = { hole: x.hole, pin: x.pin }; for (var k in x.appr) o[k] = x.appr[k]; o.gir = x.gir; D.holes.push(o); });
    });
    return D;
  }
  function onPin(list, p) { return list.filter(function (x) { return x.pin === p; }); }
  // Green geometry for the pin map (viewBox 360 x 460)
  var PG = { cx: 180, cy: 230, rx: 110, ry: 140, K: 2.4 };
  function pinXY(p) {
    var r = 0, c = 0; SG.PIN_GRID.forEach(function (rw, i) { var j = rw.indexOf(p); if (j >= 0) { r = i; c = j; } });
    // inside its segment, pulled in a little for the corners so the flag sits on the visible green
    var k = (r !== 1 && c !== 1) ? 0.85 : 1;
    return [PG.cx + (c - 1) * 0.6 * PG.rx * k, PG.cy + (r - 1) * 0.62 * PG.ry * k];
  }
  function pinSVG(p, gir, miss) {
    var SC = [0, 0]; SG.PIN_GRID.forEach(function (rw, i) { var j = rw.indexOf(p); if (j >= 0) SC = [i, j]; });
    var P = pinXY(p), w = 2 * PG.rx / 3, hh = 2 * PG.ry / 3, x0 = PG.cx - PG.rx, y0 = PG.cy - PG.ry;
    var out = '<svg id="pinmap" viewBox="0 0 360 460" role="img" aria-label="Approaches with the pin ' + SG.PIN_NAME[p] + '">' +
      '<defs><clipPath id="gclip"><ellipse cx="' + PG.cx + '" cy="' + PG.cy + '" rx="' + PG.rx + '" ry="' + PG.ry + '"/></clipPath></defs>' +
      '<rect width="360" height="460" fill="#cfe8c4"/><ellipse cx="' + PG.cx + '" cy="' + PG.cy + '" rx="' + PG.rx + '" ry="' + PG.ry + '" fill="#3da33d" stroke="#145214" stroke-width="4"/>' +
      '<rect clip-path="url(#gclip)" x="' + f1(x0 + w * SC[1]) + '" y="' + f1(y0 + hh * SC[0]) + '" width="' + f1(w) + '" height="' + f1(hh) + '" fill="#ffd23f" fill-opacity=".28"/>';
    [1, 2].forEach(function (i) {
      out += '<line clip-path="url(#gclip)" x1="' + f1(x0 + w * i) + '" y1="0" x2="' + f1(x0 + w * i) + '" y2="460" stroke="#fff" stroke-opacity=".6" stroke-dasharray="5 5"/>' +
        '<line clip-path="url(#gclip)" x1="0" y1="' + f1(y0 + hh * i) + '" x2="360" y2="' + f1(y0 + hh * i) + '" stroke="#fff" stroke-opacity=".6" stroke-dasharray="5 5"/>';
    });
    var seen = {}, lbl = function (x, y, t1, t2, cls) {
      return '<text class="' + cls + '" x="' + f1(x) + '" y="' + f1(y) + '" text-anchor="middle" font-size="11.5" font-weight="900" fill="#000" stroke="#fff" stroke-width="3" paint-order="stroke">' + esc(t1) +
        (t2 ? '<tspan x="' + f1(x) + '" dy="12">' + esc(t2) + '</tspan>' : '') + '</text>';
    };
    // greens hit: relative to the pin (white = in regulation, grey = not in regulation)
    gir.forEach(function (m) {
      var ft = m.holed ? 0 : m.ft, nod = !m.holed && !m.dir, rr = Math.min(ft, 45) * PG.K;
      var key = m.holed ? 'h' : (m.dir || 'n') + Math.round(rr / 8), j = seen[key] = (seen[key] || 0) + 1;
      var q = m.holed ? [P[0] - 12 + (j - 1) * 14, P[1] + 14] : pt(P[0], P[1], rr, (nod ? 90 : SG.DIR_ANGLE[m.dir]) + (j - 1) * 9);
      // a green hit stays on the green: if the scaled distance would leave the picture's green, pull it back along the same line
      var inside = function (z) { var u = (z[0] - PG.cx) / PG.rx, v = (z[1] - PG.cy) / PG.ry; return u * u + v * v <= 0.97; }, cl = '';
      if (!m.holed && !inside(q)) { var lo = 0, hi = 1; for (var it = 0; it < 20; it++) { var md = (lo + hi) / 2; if (inside([P[0] + (q[0] - P[0]) * md, P[1] + (q[1] - P[1]) * md])) lo = md; else hi = md; }
        q = [P[0] + (q[0] - P[0]) * lo, P[1] + (q[1] - P[1]) * lo]; cl = ' data-edge="1"'; }
      var x = f1(q[0]), y = f1(q[1]);
      if (m.holed) out += '<path class="pdot" data-hd="0" data-hu="ft" data-kind="holed" data-hole="' + m.hole + '" d="M' + x + ' ' + (y - 10) + ' l3 6.5 7 .8 -5.3 4.8 1.5 7 -6.2 -3.6 -6.2 3.6 1.5 -7 -5.3 -4.8 7 -.8z" fill="#ffd23f" stroke="#000" stroke-width="2"/>';
      else if (nod) out += '<g class="pdot" data-kind="nodir" data-hole="' + m.hole + '" data-x="' + x + '" data-y="' + y + '"><path d="M' + x + ' ' + (y - 9) + ' l9 9 -9 9 -9 -9z" fill="' + (m.gir ? '#fff' : '#bdbdbd') + '" stroke="#000" stroke-width="2.5"/><text x="' + x + '" y="' + (y + 4.5) + '" text-anchor="middle" font-size="12" font-weight="900">?</text></g>';
      else out += '<circle class="pdot" data-hd="' + ft + '" data-hu="ft" data-kind="' + (m.gir ? 'gir' : 'hit') + '"' + cl + ' data-hole="' + m.hole + '" cx="' + x + '" cy="' + y + '" r="7" fill="' + (m.gir ? '#fff' : '#bdbdbd') + '" stroke="#000" stroke-width="2.5"/>';
      if (!m.holed) out += lbl(q[0], q[1] + 20, Math.round(ft) + ' ft', '', 'plbl');
    });
    // missed greens: off the green in the miss direction
    var LN = { rough: 'Rough', deep: 'Deep rough', fairway: 'Fairway', sand: 'Bunker', hazard: 'Hazard', ob: 'OB', recovery: 'Trees' };
    var nd = 0;
    miss.forEach(function (m) {
      if (!m.dir) { // direction unknown: red "?" diamonds in the lower-right corner, so every hole is still drawn
        var qx = 334 - nd * 26, qy = 392; nd++;
        out += '<g class="pdot" data-kind="missnodir" data-hole="' + m.hole + '"><path d="M' + qx + ' ' + (qy - 10) + ' l10 10 -10 10 -10 -10z" fill="#e0102a" stroke="#000" stroke-width="2.5"/>' +
          '<text x="' + qx + '" y="' + (qy + 5) + '" text-anchor="middle" font-size="12" font-weight="900" fill="#fff">?</text></g>' +
          lbl(qx, qy + 24, m.lie === 'ob' ? 'OB' : Math.round(m.dist) + (m.unit === 'ft' ? ' ft' : ' yd'), '', 'mlbl');
        return;
      }
      var a = SG.DIR_ANGLE[m.dir], t = a * Math.PI / 180, j = seen['m' + m.dir] = (seen['m' + m.dir] || 0) + 1;
      var e = [PG.cx + PG.rx * Math.cos(t), PG.cy - PG.ry * Math.sin(t)], out1 = 18 + ((j - 1) % 2) * 30;
      var q = [e[0] + out1 * Math.cos(t), e[1] - out1 * Math.sin(t)];
      var side = Math.floor((j - 1) / 2) * 34 * (j % 4 < 2 ? 1 : -1);
      q = [q[0] + side * Math.sin(t), q[1] + side * Math.cos(t)];
      q = [Math.max(24, Math.min(336, q[0])), Math.max(14, Math.min(420, q[1]))];
       out += '<circle class="pdot" data-hd="' + (m.dist || 0) + '" data-hu="' + (m.unit || 'yd') + '" data-kind="miss" data-gir="' + (m.gir ? 1 : 0) + '" data-hole="' + m.hole + '" cx="' + f1(q[0]) + '" cy="' + f1(q[1]) + '" r="7" fill="#e0102a" stroke="#000" stroke-width="2.5"/>' +
        lbl(q[0], q[1] + 20, m.lie === 'ob' ? 'OB' : Math.round(m.dist) + (m.unit === 'ft' ? ' ft' : ' yd'), m.lie === 'ob' ? '' : (LN[m.lie] || (m.lie === 'green' ? 'Green' : m.lie)), 'mlbl');
    });
    out += '<line x1="' + f1(P[0]) + '" y1="' + f1(P[1]) + '" x2="' + f1(P[0]) + '" y2="' + f1(P[1] - 30) + '" stroke="#000" stroke-width="3"/>' +
      '<path d="M' + f1(P[0]) + ' ' + f1(P[1] - 30) + ' l20 6 l-20 6z" fill="#d0213a"/><circle id="pinflag" cx="' + f1(P[0]) + '" cy="' + f1(P[1]) + '" r="5" fill="#000"/>' +
      '<text x="180" y="16" text-anchor="middle" font-size="14" font-weight="800">BACK ↑</text><text x="180" y="452" text-anchor="middle" font-size="14" font-weight="800">FRONT ↓ (toward you)</text>';
    return out + '</svg>';
  }
  function pinMapHTML(all) {
    var D = pinData(), seg = view.pinSeg, scope = all ? ' in ' + D.rounds + ' round' + (D.rounds === 1 ? '' : 's') : ' this round';
    var note = D.noPin ? '<p class="help muted" id="nopin">' + D.noPin + ' finished hole' + (D.noPin === 1 ? ' has' : 's have') + ' no pin set – not included.</p>' : '';
    if (!seg) {
      var out = '<p class="mapsum" id="mapsum"><b>' + D.holes.length + '</b> hole' + (D.holes.length === 1 ? '' : 's') + ' with a pin set' + scope + '</p>' + note +
        '<p class="help">Badge = number of <b>holes</b> with the pin there. Tap a part of the green to see how your approach into the green finished on each of those holes.</p>' +
        '<div class="pinwrap"><div class="pinlbl">BACK ↑</div><div class="pingreen pinstats" id="pinstats">';
      SG.PIN_GRID.forEach(function (rw) { rw.forEach(function (c) {
        var hs = onPin(D.holes, c), n = hs.length, g = hs.filter(function (x) { return x.gir; }).length;
        out += '<button data-act="pinseg" data-v="' + c + '" data-n="' + n + '" class="' + (hs.length ? 'has' : '') + '"><span class="badge">' + n + '</span>' + SG.PIN_NAME[c].replace(' ', '<br>') +
          (hs.length ? '<small>GIR ' + g + '/' + hs.length + '</small>' : '') + '</button>';
      }); });
      return out + '</div><div class="pinlbl">FRONT ↓ (toward you)</div></div>';
    }
    var hs = onPin(D.holes, seg), gir = hs.filter(function (x) { return x.hit; }), miss = hs.filter(function (x) { return !x.hit; }), g = hs.filter(function (x) { return x.gir; }).length;
    var nodirMiss = miss.filter(function (m) { return !m.dir; }).length;
    var out2 = '<button class="big" data-act="pinseg" data-v="">‹ All pin positions</button>' +
      '<p class="mapsum" id="mapsum">Pin <b>' + SG.PIN_NAME[seg] + '</b>: ' + hs.length + ' hole' + (hs.length === 1 ? '' : 's') + scope + '</p>' +
      '<div class="fwcounts" id="pinsum"><span>Greens hit (GIR) <b>' + gir.length + '</b></span><span>+ Missed <b>' + miss.length + '</b></span><span>= <b>' + hs.length + '</b> hole' + (hs.length === 1 ? '' : 's') + '</span></div>' +
      pinSVG(seg, gir, miss) +
      '<div class="legend"><span><i class="dot" style="background:#fff"></i>Green hit in regulation (GIR) – first-putt distance (ft) and direction from the pin; kept on the green if it runs past the drawn edge</span>' +
      '<span><svg width="20" height="20" viewBox="0 0 20 20" style="flex:none"><path d="M10 1 l9 9 -9 9 -9 -9z" fill="#fff" stroke="#000" stroke-width="2"/><text x="10" y="14.5" text-anchor="middle" font-size="12" font-weight="900">?</text></svg>Green hit, no direction entered (drawn straight up)</span>' +
      '<span><b class="star">★</b>Holed out</span>' +
      '<span><i class="dot" style="background:#e0102a"></i>Missed green – drawn off the green in the miss direction; label = yards left to the pin + where it finished</span>' +
      '<span><svg width="20" height="20" viewBox="0 0 20 20" style="flex:none"><path d="M10 1 l9 9 -9 9 -9 -9z" fill="#e0102a" stroke="#000" stroke-width="2"/><text x="10" y="14.5" text-anchor="middle" font-size="12" font-weight="900" fill="#fff">?</text></svg>Missed green, no direction entered (drawn in the bottom-right corner)</span></div>' +
      '<h3>Missed greens by direction</h3>' + dirTable(miss).replace('(not plotted)', '(drawn as ?)') +
      '<p class="help muted">One dot per hole. GIR holes (on the green in par − 2 strokes or fewer) count as greens hit, placed by the first-putt distance and direction. ' +
      'Every other hole is a miss: the regulation shot (par 3 = tee shot, par 4 = 2nd, par 5 = 3rd), drawn where it finished. GIR + missed = holes. A chip-in from 30 yd or closer counts as reaching the green. ' +
      'Front = toward you. Distances on the green are feet; off the green, yards.</p>' + note;
    return out2;
  }
  function stat(l, v) { return '<div class="stat"><b>' + v + '</b><span>' + l + '</span></div>'; }
  // ---------- CSV ----------
  function localDate(iso) { var t = new Date(iso); return t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2); }
  function csvFor(list) {
    var rows = [['date', 'course', 'hole', 'par', 'hole_yards', 'shot', 'from_lie', 'from_dist', 'from_unit', 'to_lie', 'to_dist', 'to_unit',
      'distance_hit_yd', 'miss', 'penalty', 'category', 'bucket', 'expected_before', 'expected_after', 'strokes_gained', 'club', 'layup', 'hole_score', 'baseline', 'pin', 'gir', 'regulation']];
    list.forEach(function (r) {
      r.holes.forEach(function (h, hi) {
        var a = SG.analyzeHole(h, blOf(r));
        a.shots.forEach(function (s) {
          rows.push([localDate(r.date), r.course, hi + 1, h.par, SG.holeYards(h), s.n, s.start.lie, s.start.dist, unit(s.start.lie), s.end.lie,
            s.end.dist, s.end.lie === 'holed' ? '' : unit(s.end.lie), s.hit == null ? '' : s.hit, s.dir, s.pen, CAT_NAME[s.cat], s.bucket,
            s.eStart.toFixed(3), s.eEnd.toFixed(3), s.sg.toFixed(3), s.club || '', s.layup ? 'yes (SG excluded)' : '', a.done ? a.strokes : '', blLabel(blOf(r)), SG.normPin(h.pin), a.done ? (a.gir ? 'yes' : 'no') : '', a.done && a.regShot === s.n - 1 ? (a.gir ? 'GIR' : 'miss') : '']);
        });
      });
    });
    return rows.map(function (row) { return row.map(function (v) {
      v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n') + '\r\n';
  }
  function exportCSV(list, name) {
    var csv = csvFor(list), file;
    try { file = new File([csv], name, { type: 'text/csv' }); } catch (e) { file = null; }
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file] }).catch(function (e) { if (e && e.name !== 'AbortError') download(csv, name); });
      return;
    }
    download(csv, name);
  }
  function download(csv, name, type, msg) {
    var url = URL.createObjectURL(new Blob([csv], { type: type || 'text/csv' }));
    var a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 4000);
    toast(msg || (/\.json$/.test(name) ? 'Backup downloaded' : 'CSV downloaded'));
  }
  function fileName(r) { return 'golf-' + (r ? localDate(r.date) + (r.course ? '-' + r.course.replace(/[^a-z0-9]+/gi, '-') : '') : 'all-rounds') + '.csv'; }
  // ---------- actions ----------
  function newRow(h, after) {
    var prev = h.rows[after];
    return { loc: prev && prev.loc === 'green' ? 'green' : '', dist: '', dir: '', pen: false };
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-act]'); if (!b || b.disabled) return;
    var act = b.getAttribute('data-act'), v = b.getAttribute('data-v'), k = +b.getAttribute('data-k');
    var r = round(), h = r && r.holes[view.hole];
    if (SETUPUI.act(act, v, b)) return; // v305 first-run setup
    if (acctAct(act, v, b)) return; // v305 account: sign in, sign out, delete
    if (coAct(act, v, b)) return; // v212 coach sharing
    if (prDayAct(act, v)) return; // v216 practice by day
    if (act === 'waclose' || act === 'wago') { var wwho = mgWho(); waMark(wwho, planData(wwho)); view.waForce = false; if (act === 'wago') { view.prLog = null; view.screen = 'ptimer'; window.scrollTo(0, 0); } /* v312: the practice timer */ render(); return; } // v221
    if (act === 'prmore') { view.prMore = view.prMore === v ? null : v; render(); return; }
    if (CO.view && act === 'home') { exitAthlete(); view.screen = 'athletes'; render(); window.scrollTo(0, 0); return; } // an athlete's ‹ Home → back to the list
    if (/^dsp/.test(act)) { DISPUI.act(act, v, b); return; } // v245 sim dispersion
    if (/^pt(open|leave|area|focus|pause|resume|end|endno|save|discard)$/.test(act)) { PTUI.act(act, v); return; } // v312 practice timer
    if (/^sgt/.test(act) && act !== 'sgtoggle') { SGTUI.act(act, v, b); return; } // v166 short game test (v167: not Round stats' Strokes gained toggle, 'sgtoggle')
    switch (act) {
      case 'liveshare': if (!live || !r) return; live.start(r.id); view.liveCard = true; render(); liveSend(r); return;
      case 'livecard': view.liveCard = true; render(); return;
      case 'liveclose': view.liveCard = false; render(); return;
      case 'livesend': if (live && r) liveSend(r); return;
      case 'livecopy': if (live && r) liveCopy(live.info(r.id).link); return;
      case 'livestop': if (!live || !r || !confirm('Stop sharing? The link will stop showing this round.')) return; live.stop(r.id); view.liveCard = false; toast('Sharing stopped'); render(); return;
      case 'plweek': { var sc0 = document.getElementById('plscroll'), sl = sc0 ? sc0.scrollLeft : null; view.plWeek = +v; render(); var sc1 = document.getElementById('plscroll'); if (sc1 && sl != null) sc1.scrollLeft = sl; return; } // v184
      case 'plbench': try { localStorage.setItem('golfsg.plbench.v1', plBenchOn() ? '0' : '1'); } catch (e) {} render(); return;
      case 'newplay': view.newPlay = v; [].forEach.call(document.querySelectorAll('[data-act="newplay"]'), function (x) { var on = x.getAttribute('data-v') === v; x.classList.toggle('sel', on); x.setAttribute('aria-pressed', on); }); return; // no re-render: keeps a typed course name
      case 'rplay': { var rp = round(); if (rp) { rp.play = v; save(); toast(v === 'tournament' ? 'Tagged as a tournament round' : 'Tagged as a practice round'); render(); } return; }
      case 'new': exitAthlete(); view.from = null; view.holeFrom = null; view.hmenu = null; view.newBl = null; newRound(((document.getElementById('course') || {}).value || '').trim()); return; // v295: your own round – never inside an athlete's view
      case 'resume': exitAthlete(); view.from = null; view.holeFrom = null; view.roundId = localStorage.getItem(CUR); goHole(firstOpenHole(round()), true); return;
      case 'open': view.pdf = null; view.addr = null; view.send = null; view.mv = null; view.roundId = b.getAttribute('data-id'); view.from = view.screen === 'history' ? 'history' : null; view.screen = 'summary'; view.map = null; render(); window.scrollTo(0, 0); return;
      case 'home': view.screen = 'home'; view.from = null; view.hmenu = null; view.mgBack = null; view.inRound = false; view.exitAsk = false; break;
      case 'archive': view.screen = 'archive'; view.hmenu = null; render(); window.scrollTo(0, 0); return;
      case 'plus': view.hmenu = view.hmenu === 'menu' ? null : 'menu'; render(); return;
      case 'hnav': view.hmenu = view.hmenu === 'nav' ? null : 'nav'; render(); return; // v191: ☰ – places to go
      case 'newform': view.hmenu = 'new'; render(); var ci = document.getElementById('course'); if (ci) ci.focus(); return;
      case 'menuclose': view.hmenu = null; view.near = null; view.newC = null; view.newAdd = false; view.newName = ''; view.newBl = null; view.crsOpen = false; render(); return;
      case 'nearopen': case 'neargo': case 'nearname': case 'nearmore': case 'nearpick': case 'nearcand': case 'nearlayout': case 'nearretry': case 'nearmanual': case 'nearclose': nearAct(act, b); return;
      case 'crsopen': view.crsOpen = !view.crsOpen; render(); return;
      case 'crsnew': view.newC = null; view.newAdd = true; view.crsOpen = false; render(); var cn = document.getElementById('course'); if (cn) cn.focus(); return;
      case 'naddtee': newEdit(true); return;
      case 'nedit': newEdit(false); return;
      case 'npedit': view.newPEdit = true; view.crsOpen = false; render(); var npi = document.getElementById('pname'); if (npi) { npi.focus(); npi.select(); } return;
      case 'npcancel': view.newPEdit = false; render(); return;
      case 'namechange': view.nameSheet = playerName() ? 'change' : 'first'; view.hmenu = null; render(); var pn2 = document.getElementById('pname'); if (pn2) pn2.focus(); return;
      case 'nameskip': localStorage.setItem(NA, '1'); if (view.firstTrack) { applyFirstTrack(''); view.tour = { i: 0, first: true }; } view.nameSheet = null; render(); return;
      case 'trackpick': view.trackSel = v; render(); return;
      case 'settrack': { var tw = playerName(); if (trackOf(tw) === v) return; if (v === 'score' && !confirm('Track your score only?\n\nNew rounds are a score per hole (putts optional). Your rounds so far are kept, and you can switch back any time.')) return;
        setTrack(tw, v); if (view.screen === 'practice' || view.screen === 'mygame' || view.screen === 'trends') view.screen = 'archive'; toast(v === 'score' ? 'Tracking your score' : 'Tracking every shot'); render(); return; }
      case 'soscore': case 'sopar': case 'soputts': case 'sonext': case 'sonine': { var rS = round(), hS = rS.holes[view.hole], parS = Number(hS.par) || 4; // v242 score-only entry
        if (act === 'sopar') { hS.par = Math.max(3, Math.min(6, parS + +v)); if (!(hS.score > 0)) hS.score = null; save(); render(); return; }
        if (act === 'soscore') { hS.score = Math.max(1, Math.min(15, (hS.score > 0 ? hS.score : parS) + +v)); if (hS.putts != null && hS.putts > hS.score) hS.putts = hS.score; hS.finished = true; save(); render(); return; }
        if (act === 'soputts') { if (!(hS.score > 0)) hS.score = parS; hS.putts = hS.putts === +v ? null : +v; hS.finished = true; save(); render(); return; }
        if (!(hS.score > 0)) hS.score = parS; hS.finished = true; save(); // Save / Next: unchanged = par
        if (act === 'sonine') { if (rS.holes.slice(9).some(function (x) { return x.finished || x.score > 0; })) return; rS.holes = rS.holes.slice(0, 9); rS.nine = true; save(); }
        if (act === 'sonext' && view.hole < rS.holes.length - 1) { goHole(view.hole + 1); return; }
        if (live) live.finish(rS.id); if (localStorage.getItem(CUR) === rS.id) localStorage.removeItem(CUR); view.inRound = false; save(); backupDirty(1500); toast('Round saved to Rounds');
        view.screen = 'summary'; view.part = 'stats'; render(); window.scrollTo(0, 0); return; }
      case 'trackgo': view.firstTrack = view.trackSel || 'full'; view.firstMode = view.firstTrack === 'full' ? 'full' : 'stats'; render(); setTimeout(function () { var i = document.getElementById('pname'); if (i) i.focus(); }, 60); return; // v242
      case 'bledit': SETUPUI.edit(v || 'you'); render(); window.scrollTo(0, 0); return; // v305: Settings › Your baseline
      case 'rolepick': view.role = v; render(); return;
      case 'rolego': { var rl = view.role || 'play'; try { localStorage.setItem(ROLE, rl); } catch (e) {}
        if (rl === 'coach') { localStorage.setItem(NA, '1'); view.nameSheet = null; view.coFirst = true; view.screen = 'archive'; view.co = { tab: 'up' }; }
        render(); setTimeout(function () { var i = document.getElementById(rl === 'coach' ? 'coname' : 'pname'); if (i) i.focus(); }, 60); return; }
      case 'namecancel': view.nameSheet = null; render(); return;
      case 'history': view.hmenu = null; view.mv = null; view.screen = 'history'; view.notice = null; render(); window.scrollTo(0, 0); return;
      case 'backup': backupRounds(); return;
      case 'bksnooze': try { localStorage.setItem(BKSNOOZE, new Date().toISOString()); } catch (e) {} render(); return;
      case 'pdf': case 'pdfshare': case 'stpdf': if (act === 'pdf') { view.pdfAt = b.getAttribute('data-at') || ''; view.rsMenu = null; } pdfAct(act); return;
      case 'rsmenu': view.rsMenu = !view.rsMenu; render(); return; // v191
      case 'info': { infoOpen[v] = !infoOpen[v]; var t = b && document.getElementById(b.getAttribute('aria-controls'));
        [].slice.call(document.querySelectorAll('[data-act="info"]')).forEach(function (x) { if (x.getAttribute('data-v') === v) x.setAttribute('aria-expanded', !!infoOpen[v]); }); // icon + its label
        if (t) t.hidden = !infoOpen[v]; return; }
      case 'discard': { // remove the round for good: rounds list (History), current-round key, and from the next backup upload
        var did = b.getAttribute('data-id'), dr2 = rounds.filter(function (x) { return x.id === did; })[0];
        if (!confirm('Discard this round? Shots will be deleted.')) return;
        rounds = rounds.filter(function (x) { return x.id !== did; }); if (live) live.stop(did); save();
        if (localStorage.getItem(CUR) === did) localStorage.removeItem(CUR);
        if (view.roundId === did) view.roundId = null;
        view.screen = 'home'; view.map = null; toast(dr2 ? 'Round discarded' : 'Nothing to discard'); render(); window.scrollTo(0, 0); return;
      }
      case 'rpcancel': view.restore = null; view.preview = null; view.screen = 'archive'; render(); return;
      case 'rpview': view.mapScope = 'round'; view.preview = view.restore.rounds.filter(function (x) { return x.id === b.getAttribute('data-id'); })[0]; view.map = null; view.pdf = null; view.screen = 'summary'; render(); window.scrollTo(0, 0); return;
      case 'rpback': view.preview = null; view.map = null; view.screen = 'restorepick'; render(); window.scrollTo(0, 0); return;
      case 'rpsel': view.restore.sel[b.getAttribute('data-id')] = b.checked; render(); return;
      case 'rpselone': { var id1 = b.getAttribute('data-id'); view.restore.sel[id1] = !view.restore.sel[id1]; render(); return; }
      case 'rpall': { var all1 = b.checked; view.restore.rounds.forEach(function (x) { view.restore.sel[x.id] = all1; }); render(); return; }
      case 'rpgo': restoreSelected(); return;
      case 'pdfclose': view.pdf = null; render(); return;
      // v177: back to the player's benchmark from a page showing another one
      case 'blmineround': setBaseline(v); return;
      case 'mgblok': setMyBench(mgWho(), v); toast('Benchmark: ' + blName(v)); render(); return; // v178 keep the suggested one
      case 'blminest': view.stBl = v; view.stSel = null; render(); return;
      case 'blminehist': view.histBl = v; render(); return;
      // v175 My Game report
      case 'grep': view.grep = view.grep && !view.mgMenu ? null : { preset: 'coach', parts: Object.assign({}, GR_PRESET.coach) }; view.mgMenu = null; view.pdf = null; render();
        var gs = document.getElementById('grsheet'); if (gs && gs.scrollIntoView) gs.scrollIntoView({ block: 'start' }); return;
      case 'mgplus': view.mgMenu = view.mgMenu === 'plus' ? null : 'plus'; render(); return; // v183
      case 'typh': case 'typr': { var TE = view.typEdit || (view.typEdit = { h: 3, r: 4 }); if (act === 'typh') TE.h = Math.max(0, Math.min(20, TE.h + k * 0.5)); else TE.r = Math.max(0, Math.min(30, TE.r + k)); TE.auto = false; render(); return; } // v205
      case 'typedit': { var T0 = typicalOf(mgWho()); view.typEdit = { h: T0 ? T0.weekMin / 60 : 3, r: T0 ? T0.roundsMonth : 4 }; render(); var tc = document.getElementById('typcard'); if (tc && tc.scrollIntoView) tc.scrollIntoView({ block: 'center' }); return; }
      case 'typsave': { var TS = view.typEdit || { h: 3, r: 4 }; setTypical(mgWho(), { weekMin: Math.round(TS.h * 60), roundsMonth: TS.r, set: localDayISO() }); view.typEdit = null; toast('Saved – your plan starts from ' + MYGAME.hm(Math.round(TS.h * 60)) + ' a week'); render(); return; }
      case 'typskip': setTypical(mgWho(), { weekMin: 0, roundsMonth: 0, skipped: true, set: localDayISO() }); view.typEdit = null; render(); return;
      case 'typcancel': view.typEdit = null; render(); return;
      case 'sessopen': { var w0 = mgWho(), S0 = sessOf(w0); // v282: the session page – a session in progress opens where it was, else set one up
        view.sessEndAsk = false; view.sessCur = null; view.prLog = null; view.screen = 'session'; view.sessPeek = false;
        if (!S0) view.sess = { min: 0, list: null, feel: {} };
        render(); window.scrollTo(0, 0); return; }
      case 'sessleave': view.sess = null; view.sessEndAsk = false; view.screen = 'practice'; view.sessPeek = !!sessOf(mgWho()); render(); window.scrollTo(0, 0); return;
      case 'sessscore': { var wS = mgWho(), SS2 = sessOf(wS), I2 = view.sessIn; if (!SS2 || !I2) return; var x2 = SS2.items[I2.si], d2s = x2 && x2.drill && DRILLS.drill(x2.drill); if (!d2s) return;
        I2.score = Math.max(0, Math.min(d2s.of, I2.score == null ? (+v > 0 ? DRILLS.goal(d2s, Math.max(1, x2.lv || 1)) : 0) : I2.score + (+v))); render(); return; } // the first + jumps to the goal
      case 'sessmin2': if (view.sessIn) view.sessIn.min = Math.max(5, Math.min(120, view.sessIn.min + (+v))); render(); return;
      case 'sessstep': { var wT = mgWho(), ST2 = sessOf(wT), IT = view.sessIn; if (!ST2 || !IT || IT.id !== ST2.id || sessDone(wT, ST2)[IT.si]) { render(); return; }
        var xT = ST2.items[IT.si]; if (xT.drill && IT.score == null) return; var RT = sessLogStep(wT, ST2, IT.si, xT.drill ? IT.score : null, IT.min);
        view.sessIn = null; view.sessCur = null; view.sessEndAsk = false;
        toast(RT && RT.up ? 'Level up! 🎉' : RT && RT.hit ? 'Goal hit ✓' : 'Logged ✓'); render(); window.scrollTo(0, 0); return; }
      case 'sessskip': { var wK = mgWho(), SK = sessOf(wK); if (!SK) return; var DK = sessDone(wK, SK), cK = sessCurOf(wK, SK, DK);
        for (var j = 1; j <= SK.items.length; j++) { var t = (cK + j) % SK.items.length; if (!DK[t]) { view.sessCur = t; break; } } view.sessIn = null; render(); window.scrollTo(0, 0); return; }
      case 'sessjump': view.sessCur = +v; view.sessIn = null; render(); window.scrollTo(0, 0); return;
      case 'sesst': { var mm = v ? +v : +((document.getElementById('sessmin') || {}).value || 0); if (!(mm >= 10)) { toast('At least 10 minutes'); return; } mm = Math.min(240, Math.round(mm));
        var SL = PLAN.session(planData(mgWho()), mm); if (!SL.length) { toast('Log a round or some practice first'); return; }
        SL.forEach(function (it) { var X = planDrill(mgWho(), it); if (X) { it.drill = X.drill.id; it.lv = X.level; } }); // v281: the drill shown on the plan (swaps included) goes with it
        view.sess = { min: mm, list: SL, feel: {}, kind: 'plan' }; render(); return; }
      // v281: build your own, start (→ the watch), and the session in progress
      case 'sesscustom': case 'sessmode': if (act === 'sessmode') { view.sess = { min: 0, list: null, feel: {} }; } else view.sess = { step: 'custom', pick: (view.sess && view.sess.pick) || [], grp: null, feel: {} }; render(); return;
      case 'sessgrp': if (view.sess) view.sess.grp = v; render(); return;
      case 'sessadd': { var SA = view.sess; if (!SA || SA.step !== 'custom') return; var da = DRILLS.drill(v); if (!da) return; if (SA.pick.length >= 12) { toast('12 drills at most'); return; }
        SA.pick.push({ id: da.id, min: da.min, lv: DRILLS.levelOf(practiceOf(mgWho()), da.id) }); render(); return; }
      case 'sesspmin': { var pm = String(v).split('|'), q0 = view.sess && view.sess.pick && view.sess.pick[+pm[0]]; if (q0) q0.min = Math.max(5, Math.min(90, q0.min + (+pm[1]))); render(); return; }
      case 'sesspdel': if (view.sess && view.sess.pick) view.sess.pick.splice(+v, 1); render(); return;
      case 'sessreview': { var SR = view.sess; if (!SR || !SR.pick || !SR.pick.length) return; view.sess = { step: null, kind: 'custom', pick: SR.pick, list: sessCustomItems(SR.pick), feel: {}, min: 0 }; render(); return; }
      case 'sessstart': { var ST = view.sess; if (!ST || !ST.list || !ST.list.length) return;
        setSess(mgWho(), { id: 's' + Date.now().toString(36), day: localDayISO(), kind: ST.kind || 'plan', items: ST.list.map(function (x) { var o = { k: x.k, name: x.name, focus: x.focus, min: x.min }; if (x.drill) { o.drill = x.drill; o.lv = x.lv || 1; } return o; }) });
        view.sess = null; view.sessCur = null; view.sessIn = null; view.sessEndAsk = false; view.screen = 'session'; toast(window.STROKEWISE_WATCH ? 'Session started – opening on your watch ⌚' : 'Session started'); render(); window.scrollTo(0, 0); return; }
      case 'sesslogi': { var w6 = mgWho(), S6 = sessOf(w6), i6 = +v; if (!S6 || !S6.items[i6] || sessDone(w6, S6)[i6]) return; var l6 = practice(); l6.push(sessEntry(w6, S6, i6)); savePractice(l6); toast('Logged ' + MYGAME.hm(S6.items[i6].min)); render(); return; }
      case 'sessrest': { var w7 = mgWho(), S7 = sessOf(w7); if (!S7) return; var D7 = sessDone(w7, S7), l7 = practice(), n7 = 0;
        S7.items.forEach(function (x, i) { if (!D7[i]) { l7.push(sessEntry(w7, S7, i)); n7++; } }); if (n7) savePractice(l7); setSess(w7, null); toast('Session logged 👍'); render(); window.scrollTo(0, 0); return; }
      case 'sessend': { var wE = mgWho(), SE = sessOf(wE), left = SE ? SE.items.length - Object.keys(sessDone(wE, SE)).length : 0;
        if (left > 0 && !view.sessEndAsk) { view.sessEndAsk = true; render(); return; } // v282: ending with steps left takes a second tap
        setSess(wE, null); view.sessEndAsk = false; view.sessIn = null; view.sessCur = null; view.sessPeek = false; if (view.screen === 'session') view.screen = 'practice'; render(); window.scrollTo(0, 0); return; }
      case 'sessfeel': { var fq = String(v).split('|'); if (view.sess) view.sess.feel[fq[0]] = view.sess.feel[fq[0]] === fq[1] ? null : fq[1]; render(); return; }
      case 'sessback': if (view.sess) view.sess = { min: 0, list: null, feel: {} }; render(); return;
      case 'sesscancel': view.sess = null; if (view.screen === 'session') view.screen = 'practice'; render(); window.scrollTo(0, 0); return; // v282: back to Practice
      case 'sesslog': { var SS = view.sess; if (!SS || !SS.list) return; var who5 = mgWho(), lst5 = practice(), st5 = Date.now().toString(36);
        SS.list.forEach(function (it, i) { var e = { id: 'pr-' + st5 + '-' + i, date: localDayISO() + 'T12:00:00', player: who5, spoke: it.k, focus: planFocusKey(it), min: it.min }; if (SS.feel[i]) e.feel = SS.feel[i];
          if (it.drill) { e.drill = it.drill; e.lv = it.lv || 1; e.focus = sessFocus(it); } lst5.push(e); }); // v280: which drill (no score – the drill sheet logs scores)
        savePractice(lst5); view.sess = null; if (view.screen === 'session') view.screen = 'practice'; toast('Session logged – ' + MYGAME.hm(SS.min) + ' 👍'); render(); window.scrollTo(0, 0); return; }
      case 'wkoff': view.wkOff = Math.max(0, Math.min(25, (view.wkOff || 0) + k)); render(); return;
      case 'wkspan': view.wkSpan = [30, 60, 90].indexOf(+v) >= 0 ? +v : 0; view.wkPage = 2; render(); return; // v237
      case 'wkfull': if (!view.wkFull) { view.wkFull = true; render(); } return; // v207
      case 'prfull': if (!view.prFull) { view.prFull = true; render(); } return; // v211
      case 'prclose': view.prFull = false; render(); var pc0 = document.getElementById('prcard'); if (pc0 && pc0.scrollIntoView) pc0.scrollIntoView({ block: 'center' }); return;
      case 'wkclose': view.wkFull = false; render(); var wc = document.getElementById('weekcard'); if (wc && wc.scrollIntoView) wc.scrollIntoView({ block: 'center' }); return;
      case 'drillopen': case 'drillswap': case 'drclose': case 'drlib': case 'drlibx': case 'drlv': case 'drscore': case 'drmin': case 'drlog': drAct(act, v); return; // v280
      case 'planlog': { var pq = String(v || '').split('|'); prOpen({ spoke: pq[0], focus: pq[1], min: +pq[2] || 15 }); return; } // v203
      case 'touredit': { var tw = mgWho(), to = tourOf(tw); view.tourEdit = { date: to ? to.date : '', big: to ? !!to.big : true }; render(); return; }
      case 'tourbig': if (view.tourEdit) view.tourEdit.big = v === 'big'; render(); return;
      case 'tourcancel': view.tourEdit = null; render(); return;
      case 'tourdel': setTour(mgWho(), null); view.tourEdit = null; toast('Tournament removed'); render(); return;
      case 'toursave': if (view.tourEdit && view.tourEdit.date) { setTour(mgWho(), { date: view.tourEdit.date, big: !!view.tourEdit.big }); view.tourEdit = null; toast('Tournament saved'); } render(); return;
      case 'gopractice': view.screen = 'practice'; view.mgMenu = null; view.hmenu = null; render(); window.scrollTo(0, 0); return; // v194
      case 'tbplus': if (!practiceOn()) { view.hmenu = view.screen === 'home' && view.hmenu === 'new' ? null : 'new'; view.screen = 'home'; render(); return; } // v209: just stats → straight to a new round
        view.hmenu = view.screen === 'home' && view.hmenu === 'menu' ? null : 'menu'; view.screen = 'home'; render(); return; // v198: the + from any tab
      case 'firstlog': case 'firstrecs': view.firstMode = nextMode(view.firstMode || 'full', act === 'firstlog' ? 'log' : 'recs', v === '1'); var pn0 = (document.getElementById('pname') || {}).value; render(); var pi0 = document.getElementById('pname'); if (pi0 && pn0 != null) pi0.value = pn0; return;
      case 'setlog': case 'setrecs': { var mw = view.screen === 'practice' || view.screen === 'trends' ? mgWho() : playerName(), on1 = v === '1', what = act === 'setlog' ? 'log' : 'recs';
        setMode(mw, nextMode(modeOf(mw), what, on1)); if (view.screen === 'practice' && !practiceOn(mgWho())) view.screen = 'home';
        toast(what === 'log' ? (on1 ? 'Practice logging on' : 'Practice logging off – just stats') : (on1 ? 'Practice recommendations on' : 'Practice recommendations off')); render(); return; }
      case 'gotrends': view.trFs = null; view.trFrom = view.screen === 'practice' ? 'practice' : !practiceOn() && view.screen !== 'mygame' ? 'home' : 'mygame'; /* v209: a tab when practice is off */ view.trWho = mgWho(); view.trTap = null; view.screen = 'trends'; render(); window.scrollTo(0, 0); return;
      case 'trback': view.screen = view.trFrom === 'practice' ? 'practice' : view.trFrom === 'home' ? 'home' : 'mygame'; render(); window.scrollTo(0, 0); return;
      case 'trzoom': view.trZoom = v; render(); return;
      case 'trinfo': view.trInfo = !view.trInfo; render(); return; // v260
      case 'trfs': view.trFs = v || null; view.trFsRot = null; render(); return; // v260: full screen chart (v = '' closes)
      case 'trfsrot': view.trFsRot = trFsRot() ? false : true; render(); return;
      case 'trwk': { var tq = String(v || '').split('|'), tid = tq.slice(1).join('|'); view.trTap = !v || (view.trTap && view.trTap.k === tq[0] && view.trTap.id === tid) ? null : { k: tq[0], id: tid }; render(); return; } // v197; v258: one round
      case 'mgstats': { var sw = mgWho(); view.screen = 'stats'; view.stSel = null; view.stPlayer = sw; view.stOpen = {}; view.stPmB = 'all'; view.pdf = null; render(); window.scrollTo(0, 0); return; }
      case 'prplan': toast('Practice plan – coming soon'); return;
      case 'mgnav': view.mgMenu = view.mgMenu === 'nav' ? null : 'nav'; render(); return; // v191
      case 'mgknow': view.mgKnowOpen = !view.mgKnowOpen; render(); return; // v183
      case 'grclose': view.grep = null; render(); return;
      case 'grpreset': if (view.grep) { view.grep.preset = v; view.grep.parts = Object.assign({}, GR_PRESET[v]); } render(); return;
      case 'grpart': if (view.grep) { view.grep.parts[v] = !view.grep.parts[v]; view.grep.preset = ''; } render(); return;
      case 'grgo': { var gp = view.grep && view.grep.parts; if (!gp || !GR_PARTS.some(function (x) { return gp[x.k]; })) { toast('Pick at least one part'); return; }
        view.grep = null; view.pdf = { busy: true, kind: 'game' }; render();
        makeGameReport(mgWho(), gp).then(function (o) { view.pdf = o; window.__golf.lastPdf = o; render(); }, function (e) { view.pdf = { kind: 'game', error: 'Could not make the PDF: ' + (e && e.message) }; render(); }); return; }
      case 'story': case 'storyshare': case 'storyclose': case 'storyfull': case 'storyfullclose': case 'storyzoom': if (act === 'story') view.rsMenu = null; storyAct(act); return;
      case 'tourstep': if (view.tour) { view.tour.i = Math.max(0, (view.tour.i || 0) + Number(v)); render(); } return;
      case 'tourskip': view.tour = null; render(); return;
      case 'tourgo': view.tour = { i: 0 }; render(); return;
      case 'setname': setName((document.getElementById('pname') || {}).value); return;
      case 'editname': view.editName = true; render(); var pi = document.getElementById('pname'); if (pi) pi.focus(); return;
      case 'cancelname': view.editName = false; view.needName = null; render(); return;
      case 'histplayer': view.histPlayer = v || null; render(); return;
      case 'stats': view.hmenu = null; view.screen = 'stats'; view.stSel = null; view.stPlayer = undefined; view.stOpen = {}; view.stPmB = 'all'; view.pdf = null; render(); window.scrollTo(0, 0); return; // v110
      case 'stplayer': view.stPlayer = v || null; view.histPlayer = view.stPlayer; view.stSel = null; render(); return;
      case 'strange': view.stMode = v || 'all'; view.stSel = null; render(); return; // v116: all | 5 | sel
      case 'stpick': { var pk = view.stPick = Object.assign({}, view.stPick || {}), pid = b.getAttribute('data-id'); if (pk[pid]) delete pk[pid]; else pk[pid] = true; view.stSel = null; render(); return; }
      case 'stpickev': { var ids = String(v || '').split(','), pk2 = {}; ids.forEach(function (id) { pk2[id] = true; }); view.stPick = pk2; view.stSel = null; render(); return; }
      case 'stpickclr': view.stPick = {}; view.stSel = null; render(); return;
      case 'stround': view.stMode = 'sel'; view.stRid = b.getAttribute('data-id'); view.stSel = null; render(); return;
      case 'stcmp': view.stCmp = !view.stCmp; view.stSel = null; render(); return;
      case 'stappb': var abA = stAbAnchor(); view.stAppB = v || null; view.stSel = null; render(); stAbStick(); stAbRestore(abA); return; // v275: Approach distance chips; v276: keep the same chart in view
      case 'stcat': (view.stOpen = view.stOpen || {})[v] = !view.stOpen[v]; render(); return; // v125: open / close a category (v126: also the Putt misses sub-menu, v = 'pmiss')
      case 'stpmb': view.stPmB = v || 'all'; render(); return; // v126: Putt misses distance chip
      case 'stcur': var oD = statsData(); if (!oD.openP) return; view.stMode = 'sel'; view.stRid = oD.openP.id; view.stCmp = true; view.stSel = null; (view.stOpen = view.stOpen || {}).scoring = true; render();
        var sc2 = document.getElementById('stcat-scoring'); if (sc2) window.scrollTo(0, window.scrollY + sc2.getBoundingClientRect().top - 8); return;
      case 'stpt': var sc = b.getAttribute('data-c'), si = +b.getAttribute('data-i'); view.stSel = view.stSel && view.stSel.c === sc && view.stSel.i === si ? null : { c: sc, i: si }; render(); return;
      case 'shareHist': { // v304 share icon on a row: link → share sheet (Messages, Mail …)
        var sr = rounds.filter(function (x) { return x.id === b.getAttribute('data-id'); })[0]; if (sr) shareRoundLink(sr); return;
      }
      case 'delHist': {
        var dr = rounds.filter(function (x) { return x.id === b.getAttribute('data-id'); })[0]; if (!dr) return;
        if (!confirm('Delete the round from ' + new Date(dr.date).toLocaleDateString() + (dr.course ? ' (' + dr.course + ')' : '') + ' for good?')) return;
        rounds = rounds.filter(function (x) { return x !== dr; }); save();
        if (localStorage.getItem(CUR) === dr.id) localStorage.removeItem(CUR);
        toast('Round deleted'); render(); return;
      }
      case 'about': view.back = view.screen; view.screen = 'about'; render(); window.scrollTo(0, 0); return;
      case 'aboutBack': view.screen = view.back && view.back !== 'about' ? view.back : 'home'; render(); window.scrollTo(0, 0); return;
      case 'setbl': setBaseline(v); return;
      case 'map': if (v === 'pmiss') view.pmG = b.closest('[data-stx="lag"]') ? 'lag' : view.pmG === 'lag' ? null : view.pmG; // v117: the Lag tile opens the map on Over 10 ft
        view.map = v; view.pinSeg = null; view.heat = null; view.proxBench = null; if (v === 'prox') view.proxB = null; view.mapScope = view.mapScope || 'round'; render(); return;
      case 'pinseg': view.pinSeg = v || null; render(); var pv = document.getElementById('mapview'); if (pv) pv.scrollTop = 0; return;
      case 'mapclose': view.map = null; render(); return;
      case 'pinopen': view.pinOpen = true; view.menu = null; view.dirk = null; render(); return;
      case 'pinclose': view.pinOpen = false; render(); return;
      case 'pinset': h.pin = SG.normPin(v); save(); render(); return;
      case 'pinclear': h.pin = ''; save(); render(); return;
      case 'proxg': { var mvg = document.getElementById('mapview'), stg = mvg ? mvg.scrollTop : 0; view.proxB = 'all'; view.proxG = v === 'all' ? null : v; render(); var mvg2 = document.getElementById('mapview'); if (mvg2) mvg2.scrollTop = stg; return; } // v257
      case 'proxdot': toast(b.getAttribute('data-t') || ''); return; // v257: a dot's distance, lie and hole
      case 'proxb': { var mv0 = document.getElementById('mapview'), st0 = mv0 ? mv0.scrollTop : 0; view.proxB = v; view.proxG = null; render(); var mv1 = document.getElementById('mapview'); if (mv1) mv1.scrollTop = st0; return; }
      case 'proxlie': { var mvl = document.getElementById('mapview'), stl = mvl ? mvl.scrollTop : 0; view.proxLie = v; render(); var mvl2 = document.getElementById('mapview'); if (mvl2) mvl2.scrollTop = stl; return; }
      case 'tkknow': view.tkKnow = !view.tkKnow; render(); return;
      case 'stx': view.stx = view.stx || {}; view.stx[b.getAttribute('data-v')] = !view.stx[b.getAttribute('data-v')]; render(); return;
      case 'sendopen': sendOpen(); return;
      case 'mvstart': case 'mvall': case 'mvone': case 'mvtoggle': case 'mvcancel': case 'mvsheet': case 'mvclose': case 'mvcustom': case 'mvpick': case 'mvnew': case 'mvyes': mvAct(act, b); return;
      case 'sendclose': view.send = null; render(); return;
      case 'sendfile': sendFile(); return;
      case 'sendcode': sendCode(); return;
      case 'addopen': view.addr = { step: 'pick' }; render(); return;
      case 'sendlink': sendLinkGo(); return;
      case 'addclose': view.addr = null; render(); return;
      case 'addcode': var tx = (document.getElementById('addcode') || {}).value || ''; addRead(tx, tx); return;
      case 'addyes': addYes(); return;
      case 'sgtoggle': view.sgOpen = !view.sgOpen; render(); if (view.sgOpen) { var sh = document.getElementById('sgsec'); if (sh) window.scrollTo(0, sh.getBoundingClientRect().top + window.scrollY - 90); } return;
      case 'clubsel': view.club = v; view.heat = null; render(); return;
      case 'compare': view.screen = 'compare'; render(); window.scrollTo(0, 0); return;
      case 'bzopen': view.bz = { scope: b.getAttribute('data-v'), rid: b.getAttribute('data-id') || view.roundId, from: view.screen === 'summary' ? 'summary' : 'history', R: 0 };
        view.screen = 'birdie'; render(); window.scrollTo(0, 0); return;
      case 'bzscope': view.bz.scope = b.getAttribute('data-v'); view.bz.R = 0; render(); return;
      case 'bzback': view.roundId = view.bz.rid; view.screen = 'summary'; render(); window.scrollTo(0, 0); return;
      case 'cmpn': view.cmpN = Math.max(1, cmpRounds().n + (+v)); render(); return;
      case 'cmpkind': view.cmpKind = v; render(); return;
      case 'cmpgrp': view.cmpGrp = v; render(); return;
      case 'cmpside': view.cmpSide = v; render(); return;
      case 'heat': view.heat = v; render(); return;
      case 'replay': view.replay = Math.max(0, +v || 0); render(); return;
      case 'rpgreen': view.rpGreen = true; render(); return;
      case 'rpgreenback': view.rpGreen = false; render(); return;
      case 'rphole': { view.rpGreen = false; var nh = +v; if (nh >= 0 && nh < round().holes.length) { view.replay = nh; render(); var rv = document.getElementById('replayview'); if (rv) rv.scrollTop = 0; } return; } // v191: the whole hole fits – start at the top
      case 'rpclose': view.replay = null; view.rpGreen = false; document.body.classList.remove('noscroll'); render(); return;
      case 'pmg': { var mvq = document.getElementById('mapview'), stq = mvq ? mvq.scrollTop : 0; view.pmG = v; render(); var mvq2 = document.getElementById('mapview'); if (mvq2) mvq2.scrollTop = stq; return; }
      case 'puttn': { var mvp = document.getElementById('mapview'), stp = mvp ? mvp.scrollTop : 0; view.puttN = v; render(); var mvp2 = document.getElementById('mapview'); if (mvp2) mvp2.scrollTop = stp; return; }
      case 'mapscope': view.mapScope = v; view.heat = null; render(); var mv = document.getElementById('mapview'); if (mv) mv.scrollTop = 0; return;
      case 'courses': view.screen = 'courses'; render(); window.scrollTo(0, 0); return;
      case 'profile': view.hmenu = null; view.screen = 'archive'; view.bagAdd = null; view.bagEdit = null; view.editName = false; render(); window.scrollTo(0, 0); return;
      case 'wedges': view.hmenu = null; view.screen = 'wedges'; view.wOpen = null; view.wOther = null; view.wEdit = false; view.wFull = null; view.wFlight = 'high'; render(); window.scrollTo(0, 0); return;
      case 'wact': wAct(v, b); return;
      case 'help': view.hmenu = null; view.screen = 'help'; render(); window.scrollTo(0, 0); return; // v128
      case 'mygame': view.hmenu = null; view.prLog = null; view.mgBack = null; view.screen = 'mygame'; render(); window.scrollTo(0, 0); return; // v141
      case 'mgperiod': if (v === 'pick') view.mgPickOpen = view.mgPeriod !== 'pick' || !view.mgPickOpen; view.mgPeriod = v; render(); return;
      case 'mgpick': { var mk = view.mgPick = Object.assign({}, view.mgPick || {}), mid = b.getAttribute('data-id'); if (mk[mid]) delete mk[mid]; else mk[mid] = true; render(); return; } // v288
      case 'mgpickev': { var mk2 = {}; String(v || '').split(',').forEach(function (id) { mk2[id] = true; }); view.mgPick = mk2; render(); return; }
      case 'mgpickopen': view.mgPickOpen = true; render(); return;
      case 'mgpickdone': view.mgPickOpen = false; render(); return;
      case 'mgback': mgBackToRound(); return;
      case 'prlog': case 'prcancel': case 'prdel': case 'prspoke': case 'prmin': case 'prsave': case 'prdrill': case 'prkind': case 'prfeel': case 'prtype': case 'prchange': case 'prwhat': case 'prlarea': case 'prlmin': prAct(act, v, k, b); return;
      case 'mgplayer': view.mgPlayer = v; render(); return;
      case 'bag': view.hmenu = null; view.screen = 'bag'; view.bagAdd = null; view.bagEdit = null; view.bagCondOpen = false; render(); window.scrollTo(0, 0); return;
      case 'bagact': bagAct(v, b); return;
      case 'ncourse': { var cc = courseById(b.getAttribute('data-id')); view.crsOpen = false;
        if (cc && !(view.newC && view.newC.id === cc.id)) { var rt0 = rememberedTee(cc); view.newC = { id: cc.id, tee: rt0 || (cc.tees[0] || {}).name || '', fold: !!rt0 }; view.newAdd = false; } render(); return; }
      case 'ntee': if (view.newC) { view.newC.tee = v; view.newC.fold = true; } render(); return; // v114: picking folds the list
      case 'nteeopen': if (view.newC) view.newC.fold = false; render(); return;
      case 'crsadd': cardOpen('archive'); return;
      case 'cardmanual': cardOpen('new', COURSES.blankCourse(String(view.newName || '').trim())); return;
      case 'cardback': cardBack(); return;
      case 'cardsel': view.card.sel = +b.getAttribute('data-i'); render(); return;
      case 'cardaddtee': { var cc2 = view.card.course; cc2.tees.push({ name: '', yards: COURSES.pad([]) }); view.card.sel = cc2.tees.length - 1; render(); var tn = document.querySelector('[data-cf="tee"]'); if (tn) tn.focus(); return; }
      case 'cardteeq': { var ct = view.card.course.tees[view.card.sel]; if (ct) ct.name = v; render(); return; }
      case 'carddeltee': { var cc3 = view.card.course; if (cc3.tees.length > 1 && confirm('Remove the ' + (cc3.tees[view.card.sel].name || 'tee') + ' tee?')) { cc3.tees.splice(view.card.sel, 1); view.card.sel = 0; render(); } return; }
      case 'cardsave': cardSave(); return;
      case 'cardedit': { var ce = courseById(b.getAttribute('data-id')); if (ce) cardOpen('archive', JSON.parse(JSON.stringify(ce)), 'review'); return; }
      case 'coursedel': { var cd = courseById(b.getAttribute('data-id')); if (!cd || !confirm('Delete ' + cd.name + '? Rounds already played keep their numbers.')) return;
        saveCourses(courses().filter(function (x) { return x.id !== cd.id; })); backupDirty(3000); toast('Course deleted'); render(); return; }
      case 'dirpick': view.dirk = k; view.menu = null; break;
      case 'dirclose': view.dirk = null; break;
      case 'setdir': if (h.rows[view.dirk].loc === 'ob' && (v === 'short' || v === 'long')) return; if (noLongDir(h.rows[view.dirk].loc) && /^long/.test(v || '')) return; h.rows[view.dirk].dir = v || ''; view.dirk = null; save(); break;
      case 'csvall': exportCSV(rounds, fileName(null)); return;
      case 'csv': exportCSV([r], fileName(r)); return;
      case 'delRound':
        if (!confirm('Delete this round for good?')) return;
        rounds = rounds.filter(function (x) { return x !== r; }); save();
        if (localStorage.getItem(CUR) === r.id) localStorage.removeItem(CUR);
        view.screen = view.from === 'history' ? 'history' : 'home'; break;
      case 'addback9': { var rb = round(); for (var j = 0; j < 9; j++) rb.holes.push(emptyHole()); delete rb.nine; save(); goHole(9, true); return; } // v219: changed your mind
      case 'finish9': { var r9 = round(), h9 = r9.holes[8], a9 = SG.analyzeHole(h9); if (r9.holes.slice(9).some(played9)) return; // v219: keep the 9 played, mark it a 9-hole round
        if (!h9.finished && h9.par && a9.complete) h9.finished = true; r9.holes = r9.holes.slice(0, 9); r9.nine = true; save(); }
        /* falls through: finish the round */
      case 'summary':
        if (b.getAttribute('data-end') === '1' || act === 'finish9') { // Finish round: mark every holed-out hole finished, keep the round in History, clear 'Continue round'
          var rr = round(); rr.holes.forEach(function (hh) { if (!hh.finished && hh.par && SG.analyzeHole(hh).complete) hh.finished = true; });
          if (live) live.finish(rr.id);
          var F2 = SG.foldStubs(rounds); rounds = F2.rounds; if (localStorage.getItem(CUR) === rr.id) localStorage.removeItem(CUR);
          save(); backupDirty(1500); toast('Round saved to Rounds');
        }
        view.screen = 'summary'; view.part = 'stats'; render(); window.scrollTo(0, 0); return;
      case 'backHole': view.part = null; goHole(view.hole); return;
      case 'holemenu': view.holeMenu = !view.holeMenu; render(); return; // v188
      case 'exitno': view.exitAsk = false; render(); return; // v189
      case 'rbcard': case 'rbstats': rbClear(); view.screen = 'summary'; view.part = act === 'rbcard' ? 'card' : 'stats'; view.holeFrom = null; view.holeMenu = false; view.pdfAt = null; render(); window.scrollTo(0, 0); return;
      case 'rbholes': rbClear(); view.part = null; view.holeFrom = null; goHole(view.entryHole != null ? view.entryHole : view.hole); return;
      case 'rbback': if (entryHoleOn() && !backOverlay(backTarget())) return; if (backDepth() > rbBaseD) { history.back(); return; } rbClear(); view.part = null; view.holeFrom = null; goHole(view.entryHole != null ? view.entryHole : view.hole); return;
      case 'holeback': { var hf = view.holeFrom; view.holeFrom = null; view.screen = 'summary'; render(); // v154: back to Round stats, where you left it
        window.scrollTo(0, hf && hf.y ? hf.y : 0); return; }
      case 'nostats': { if (roGuard()) return; var rn = round(), hn = rn && rn.holes[+b.getAttribute('data-i')]; if (!hn) return; // v254: leave a hole out of stats (score still counts)
        if (hn.nostats) delete hn.nostats; else hn.nostats = true; save(); render(); toast('Hole ' + (+b.getAttribute('data-i') + 1) + (hn.nostats ? ' left out of stats – its score still counts' : ' back in stats')); return; }
      case 'goHole': view.holeFrom = view.screen === 'summary' ? { y: window.scrollY } : null; goHole(+b.getAttribute('data-i')); return; // v154: remember the way back
      case 'prev': goHole(view.hole - 1); return;
      case 'next': goHole(view.hole + 1, true); return;
      case 'par': h.par = +v; view.parEdit = null; save(); break;
      case 'paredit': view.parEdit = view.parEdit === view.hole ? null : view.hole; break;
      case 'rowedit': view.menu = null; view.dirk = null; view.stUndo = false;
        if (view.stLive) { if (h.finished) { h.finished = false; view.edk = null; save(); } /* v302: tapping a shot on a finished hole reopens it and edits that shot, on the black screen */ view.stEdit = k; view.st = { h: view.hole, k: k, s: 'ok' }; view.edk = null; break; } // v296 (Scott): edit an earlier shot right in the steps – its summary, tap an answer to change it
        view.edk = { h: view.hole, k: k }; view.st = null; break; // the full card // v115: tap a tight line to edit that shot
      case 'fin': setFinish(h, k, v); return;
      case 'finq': if (roGuard()) return; chooseFinish(h, k, v); return;
      // v293: step-by-step entry
      case 'stkey': { var sr = h.rows[k], d0 = String(blank0(sr.dist) ? '' : sr.dist); d0 = v === 'del' ? d0.slice(0, -1) : (d0 + v).replace(/^0+/, '').slice(0, 3); sr.dist = d0 === '' ? '' : +d0; save();
        var nm = document.getElementById('stnum'), nb2 = document.getElementById('stnext'); if (nm) { nm.querySelector('b').innerHTML = d0 === '' ? '<i>–</i>' : d0; if (nb2) nb2.disabled = !(+d0 > 0); return; } break; }
      case 'stnext': { if (!(+h.rows[k].dist > 0)) return; clubAuto(h, k, h.rows[k]); view.st = null; stAdvance(h, k); break; }
      case 'stgo': view.st = { h: view.hole, k: k, s: b.getAttribute('data-s') }; view.menu = null; break;
      case 'stclub': { var cr2 = h.rows[k]; cr2.club = v; delete cr2.clubAuto; delete cr2.wedgeY; delete cr2.wedgeF; delete cr2.wedgeClock; delete cr2.wedgeLad; save(); view.st = null; stAdvance(h, k); break; }
      case 'stskip': { (view.stSkip = view.stSkip || {})[stKey() + ':' + k + ':' + b.getAttribute('data-s')] = 1; if (b.getAttribute('data-s') === 'club' && h.rows[k].clubAuto) { delete h.rows[k].club; delete h.rows[k].clubAuto; save(); } view.st = null; stAdvance(h, k); break; }
      case 'stread': { var part = b.getAttribute('data-part'); setReadPart(h, k, part, v); if (part === 'sl' && !h.rows[k].rd) { view.st = { h: view.hole, k: k, s: 'read' }; break; } view.st = null; stAdvance(h, k); break; }
      case 'stfrom': { var fr = h.rows[k]; fr.loc = v; save(); view.st = null; stAdvance(h, k); break; }
      case 'stfin': { view.st = null; chooseFinish(h, k, v); view.edk = null; /* v302: chooseFinish opens the full card for that shot – not in the steps */ if (v !== 'in') { stAdvance(h, k); if (view.stEdit === k && stSteps(h, k).indexOf('dir') >= 0) view.st = { h: view.hole, k: k, s: 'dir' }; /* v302: a changed finish asks the direction again */ } else view.st = null; render(); return; }
      case 'stdir': { var dn = h.rows[k + 1]; if (!dn) return; dn.dir = v; save(); view.st = null; stAdvance(h, k); break; }
      case 'stfull': (view.stOff = view.stOff || {})[stKey() + ':' + k] = 1; view.st = null; view.stEdit = null; view.edk = { h: view.hole, k: k }; break; // v296: the full card for exactly this shot
      case 'stpin': h.pin = SG.normPin(v); save(); view.stPinAsked = stKey() + ':' + k; view.st = null; stAdvance(h, k); break; // v294
      case 'stresume': localStorage.removeItem('golfsg.steps.v1'); view.stOff = null; view.edk = null; view.st = null; view.menu = null; break; // v294: back to step-by-step from the full card
      case 'stok': if (view.stEdit === k) { view.stEdit = null; view.st = null; view.edk = null; break; } /* v302: Save shot after editing → stay on the hole, step by step */ (view.stOk = view.stOk || {})[stKey() + ':' + k] = 1; view.st = null; stAdvance(h, k); break; // v294: Save this shot (v296: or done editing an earlier one)
      case 'stundoask': view.stUndo = true; view.menu = null; break; // v296
      case 'stundono': view.stUndo = false; break;
      case 'stundo': { var ut1 = undoTarget(); view.stUndo = false; if (!ut1) break; applyUndo(ut1.hole); toast('Undone'); break; }
      case 'stmode': if (localStorage.getItem('golfsg.steps.v1') === 'off') localStorage.removeItem('golfsg.steps.v1'); else localStorage.setItem('golfsg.steps.v1', 'off'); view.holeMenu = false; view.st = null; view.stOff = null; break;
      case 'stdone': case 'stdoneonly': { var ad = SG.analyzeHole(h); if (!ad.complete) { toast(hintText(h, ad)); return; } h.finished = true; save(); backupDirty(1500); view.st = null;
        toast('Hole ' + (view.hole + 1) + ': ' + ad.strokes + ' (' + toPar(ad.strokes - h.par) + ')'); if (act === 'stdone' && view.hole < round().holes.length - 1) { goHole(view.hole + 1, true); return; } break; }
      case 'clubq': if (roGuard()) return; { var cr = h.rows[k]; cr.club = v; delete cr.clubAuto; save(); } break; // v293: a club tapped = the player's pick // v290: a quick-pick Finished button
      case 'hz': { var hr = h.rows[k]; if (!hr) return; view.hzPend = null;
        if (v === 'retee') { hr.retee = true; hr.pen = true; hr.dist = ''; } else if (v === 'drop') { delete hr.retee; hr.pen = true; } else { delete hr.retee; hr.pen = false; }
        save(); if (view.stLive) { view.st = null; stAdvance(h, k - 1); } break; }
      case 'nextshot': {
        if (view.hzPend === (k + 1) + ':' + view.hole) { toast('Into the hazard – Drop or Re-tee?'); return; }
        var n2 = k + 1; view.edk = n2 < h.rows.length - 1 ? { h: view.hole, k: n2 } : null; view.menu = null; render();
        if (h.rows[n2] && h.rows[n2].loc !== 'ob' && !SG.isRetee(h.rows[n2]) && blank0(h.rows[n2].dist)) focusDist(n2); return; }
      case 'addShot': {
        if (view.hzPend && +view.hzPend.split(':')[1] === view.hole) { toast('Into the hazard – Drop or Re-tee?'); return; }
        var a = SG.analyzeHole(h);
        if (a.bad != null) { toast(hintText(h, a)); var bk = a.bad; render(); focusDist(bk); return; }
        h.rows.push(newRow(h, h.rows.length - 1)); save(); view.menu = null; view.edk = null; render();
        focusDist(h.rows.length - 1); return;
      }
      case 'finish': {
        var af = SG.analyzeHole(h);
        if (!af.complete) { toast(hintText(h, af)); return; }
        h.finished = true; save(); backupDirty(1500); view.menu = null;
        toast('Hole ' + (view.hole + 1) + ': ' + af.strokes + ' (' + toPar(af.strokes - h.par) + ')');
        break;
      }
      case 'reopen': h.finished = false; view.edk = null; save(); break;
      case 'setread': if (h.rows[k].rd === v) delete h.rows[k].rd; else h.rows[k].rd = v; save(); break; // v202
      case 'setread2': if (roGuard()) return; setReadPart(h, k, b.getAttribute('data-part'), v); break; // v292: slope row / break row
      case 'pen': h.rows[k].pen = !h.rows[k].pen; save(); if (view.penInfo === k && h.rows[k].pen) view.penInfo = null; break;
      case 'peninfo': view.penInfo = view.penInfo === k ? null : k; break;
      case 'del':
        if (!confirm('Delete row ' + (k + 1) + ' (' + (h.rows[k].dist || '') + ' ' + (LOC_SHORT[h.rows[k].loc] || '') + ')?')) return;
        h.rows.splice(k, 1); view.menu = null; view.edk = null; save(); break;
      case 'menu': view.menu = view.menu === k ? null : k; break;
      case 'insBefore': h.rows.splice(k, 0, newRow(h, k - 1)); view.menu = null; view.edk = { h: view.hole, k: k }; save(); render(); focusDist(k); return;
      case 'insAfter': { var nr = newRow(h, k); if (h.rows[k].holeOut) { delete h.rows[k].holeOut; nr.holeOut = true; } // the new shot is now the one that went in
        h.rows.splice(k + 1, 0, nr); view.menu = null; view.edk = { h: view.hole, k: k + 1 }; save(); render(); focusDist(k + 1); return; }
    }
    render();
  });
  function setBaseline(id) {
    var r = round(); if (!r || r.baseline === id) return;
    var y = window.scrollY; r.baseline = id; save(); render(); window.scrollTo(0, y);
    toast('Now comparing with ' + blLabel(id));
  }
  document.addEventListener('change', function (ev) {
    if (ev.target && ev.target.id === 'addroundfile') { // v97 Add a round from a file
      var af = ev.target.files && ev.target.files[0]; if (!af) return;
      var ar = new FileReader(); ar.onload = function () { addRead(String(ar.result)); }; ar.onerror = function () { view.addr = { step: 'pick', err: 'Could not read that file.' }; render(); };
      ar.readAsText(af); ev.target.value = ''; return;
    }
    if (ev.target && ev.target.id === 'restorefile') {
      var f = ev.target.files && ev.target.files[0]; if (!f) return;
      var rd = new FileReader(); rd.onload = function () { restoreFrom(String(rd.result)); }; rd.onerror = function () { view.notice = { text: 'Could not read that file.', bad: true }; render(); };
      rd.readAsText(f); ev.target.value = ''; return;
    }
    var t = ev.target, f = t.getAttribute('data-f'); if (!f) return;
    if (f === 'proxyd') { var mvy = document.getElementById('mapview'), sty = mvy ? mvy.scrollTop : 0; view.proxB = t.value || '~auto'; view.proxG = null; render(); var mvy2 = document.getElementById('mapview'); if (mvy2) mvy2.scrollTop = sty; return; } // v257: one distance
    if (f === 'proxbench') { var mvb = document.getElementById('mapview'), stb = mvb ? mvb.scrollTop : 0; view.proxBench = t.value; render(); var mvb2 = document.getElementById('mapview'); if (mvb2) mvb2.scrollTop = stb; return; } // v124: this view only
    if (f === 'baseline' && t.id === 'mgbl') { var mw = mgWho(), old = myBench(mw); setMyBench(mw, t.value); // v177: the player's benchmark, everywhere
      var odd = savedRounds().filter(function (r) { return samePlayer(r.player || playerName(), mw) && blOf(r) !== t.value; });
      if (odd.length && window.confirm('Switch ' + (odd.length === 1 ? 'your other round' : 'all ' + odd.length + ' of ' + mw + '’s rounds that use another benchmark') + ' to ' + blName(t.value) + ' too? Then every round, total and report compares with the same players.')) { odd.forEach(function (r) { r.baseline = t.value; }); save(); }
      toast('Benchmark: ' + blName(t.value)); if (old !== t.value) view.pdf = null; render(); return; }
    if (f === 'baseline') { if (t.id === 'sumbl') setBaseline(t.value); else if (t.id === 'stbl') { view.stBl = t.value || ''; view.stSel = null; render(); } else if (t.id === 'histbl') { view.histBl = t.value || ''; render(); } return; }
    var h = round().holes[view.hole], k = +t.getAttribute('data-k'), row = h.rows[k];
    if (f === 'fin') { if (t.value) chooseFinish(h, k, t.value); return; } // v180 the Finished dropdown; v290 the More ▾ list
    if (f === 'loc') {
      var v = t.value, was = row.loc;
      row.loc = v;
      if (v === 'ob') { row.dist = ''; row.pen = false; if (row.dir === 'short' || row.dir === 'long') row.dir = ''; } // v153: OB needs a side
      if (was === 'ob' && v !== 'ob') row.dist = '';
      if (v === 'holed' || v === 'holedx') delete row.holeOut; // already "in the hole"
      clearLongOnFairway(row);
      save(); render();
      if (v !== 'ob' && row.dist === '') focusDist(k);
    } else if (f === 'stclub') { if (!t.value) return; row.club = t.value; delete row.clubAuto; save(); view.st = null; stAdvance(h, k); render();
    } else if (f === 'stfin') { if (!t.value) return; view.st = null; chooseFinish(h, k, t.value); if (t.value !== 'in') stAdvance(h, k); render();
        } else if (f === 'dir') { if (noLongDir(row.loc) && /^long/.test(t.value || '')) return; row.dir = t.value; save(); render(); }
    else if (f === 'club') { delete row.clubAuto; if (t.value) row.club = t.value; else delete row.club; delete row.wedgeY; delete row.wedgeF; delete row.wedgeAuto; delete row.wedgeOff; delete row.wedgeClock; delete row.wedgeLad; save(); }
    else if (f === 'wladder') {
      var we = /^w([hl])(\d+)$/.exec(t.value), wf = we && (we[1] === 'l' ? 'low' : 'high'), wr = we && WEDGES.rowsOf(wedges(), wf)[we[2]];
      var ck = WEDGES.parseClockVal(t.value), ce = ck && WEDGES.clockEntries(wedges()).filter(function (e) { return e.club === ck.club && e.label === ck.label; })[0];
      var lk = WEDGES.parseLadVal(t.value), le = lk && WEDGES.ladEntries(wedges()).filter(function (e) { return e.club === lk.club && e.label === lk.label; })[0];
      delete row.wedgeAuto; delete row.wedgeOff;
      if (le) { row.club = le.club; row.wedgeY = le.y; row.wedgeLad = le.label; delete row.wedgeF; delete row.wedgeClock; }
      else if (ce) { row.club = ce.club; row.wedgeY = ce.y; row.wedgeClock = ce.label; delete row.wedgeF; delete row.wedgeLad; }
      else if (wr && wr.club) { row.club = wr.club; row.wedgeY = +we[2]; row.wedgeF = wf; delete row.wedgeClock; delete row.wedgeLad; }
      else if (/^c:/.test(t.value)) { row.club = t.value.slice(2); delete row.wedgeY; delete row.wedgeF; delete row.wedgeClock; delete row.wedgeLad; }
      else if (!t.value) { delete row.club; delete row.wedgeY; delete row.wedgeF; delete row.wedgeClock; delete row.wedgeLad; } // "Choose carry…" = no club; c:Putter = putting from off the green
      save(); render();
    }
    else if (f === 'layup') { if (t.checked) row.layup = true; else delete row.layup; save(); refreshInfo(h); }
    else if (f === 'holeout') setHoleOut(h, k, t.checked);
  });
  // v90 "Hole out" box: only one row per hole can be the hole-out. Ticking it clears any other tick, and shots
  // after it are removed (after a confirm). The row's Loc is left alone, so the lie of the shot that went in is kept.
  function setHoleOut(h, k, on) {
    var row = h.rows[k]; if (!row || k === 0) return;
    if (!on) { delete row.holeOut; save(); render(); return; }
    var after = h.rows.length - 1 - k;
    if (after > 0 && !confirm('Shot ' + (k + 1) + ' went in? ' + (after === 1 ? 'Shot ' + (k + 2) + ' comes after it and will be deleted.' : 'Shots ' + (k + 2) + '–' + h.rows.length + ' come after it and will be deleted.'))) { render(); return; }
    h.rows.splice(k + 1); h.rows.forEach(function (r2, j) { if (j !== k) delete r2.holeOut; });
    row.holeOut = true; view.menu = null; save(); render();
    if (blank0(row.dist)) focusDist(k);
  }
  function blank0(v) { return v === '' || v == null; }
  document.addEventListener('input', function (ev) { if (ev.target && ev.target.id === 'bzslider') bzUpdate(+ev.target.value); if (ev.target && ev.target.id === 'course') view.newName = ev.target.value;
    if (ev.target && ev.target.id === 'nearq' && view.near) { view.near.q = ev.target.value; var nr = document.getElementById('nearres'), html = nearResHTML(); if (nr) nr.outerHTML = html || '<span id="nearres"></span>'; else ev.target.insertAdjacentHTML('afterend', html); } });
  document.addEventListener('change', function (ev) { if (ev.target && ev.target.id === 'newbl') view.newBl = ev.target.value; });
  document.addEventListener('input', function (ev) { if (ev.target && ev.target.id === 'prcoach' && view.prLog) view.prLog.coach = ev.target.value; }); // v195
  document.addEventListener('change', function (ev) { if (ev.target && ev.target.id === 'tourdate' && view.tourEdit) { view.tourEdit.date = ev.target.value; var sb = document.getElementById('toursave'); if (sb) sb.disabled = !ev.target.value; } }); // v203
  document.addEventListener('change', function (ev) { if (ev.target && ev.target.id === 'prdate' && view.prLog && /^\d{4}-\d\d-\d\d$/.test(ev.target.value)) view.prLog.date = ev.target.value; }); // v142
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && ev.target && ev.target.id === 'pname' && !ev.isComposing) { ev.preventDefault(); setName(ev.target.value); } });
  document.addEventListener('input', function (ev) {
    if (!ev.target || ev.target.id !== 'clusr') return;
    view.clus = +ev.target.value; try { localStorage.setItem('golfsg.heatclus.v1', String(view.clus)); } catch (e) {}
    var mv = document.getElementById('mapview'), st = mv ? mv.scrollTop : 0; render();
    var mv2 = document.getElementById('mapview'); if (mv2) mv2.scrollTop = st; var r2 = document.getElementById('clusr'); if (r2) r2.focus();
  });
  document.addEventListener('input', function (ev) { cField(ev.target); });
  function cField(t) {
    var f = t.getAttribute && t.getAttribute('data-cf'); if (!f || !view.card) return;
    var c = view.card.course, i = +t.getAttribute('data-i');
    if (f === 'name') { c.name = t.value; return; }
    if (f === 'tee') { c.tees[view.card.sel].name = t.value; var chip = document.querySelector('.revtees [data-i="' + view.card.sel + '"]'); if (chip) chip.textContent = teeLabel(c.tees[view.card.sel], view.card.sel);
      [].slice.call(document.querySelectorAll('#teequick .tq')).forEach(function (q) { var on = q.getAttribute('data-v').toLowerCase() === t.value.trim().toLowerCase(); q.classList.toggle('sel', on); q.setAttribute('aria-pressed', on); }); return; }
    t.value = t.value.replace(/[^0-9]/g, '').slice(0, f === 'par' ? 1 : 3);
    var v = t.value === '' ? null : +t.value;
    if (f === 'par') c.pars[i] = v; else c.tees[view.card.sel].yards[i] = v;
    cardRefresh();
    if (f === 'par' && t.value) { var nx = document.querySelector('[data-cf="par"][data-i="' + (i + 1) + '"]'); if (nx) nx.focus(); } // one digit: hop to the next hole
  }
  // ---------- v95 Wedge ladder on the scoring page ----------
  // Wedge yardages are CARRY distances, not distances to the pin (a 50 yd pin downhill may want a 40 yd carry that runs out).
  // So any shot 100 yd or less (not on the green, not OB) gets a dropdown of the ladder instead of the club picker: three carries
  // around the pin distance (WEDGES.carries). v229: a single Yardages list (no High/Low groups). Nothing is preselected; yardages with no club yet are shown greyed.
  // Picking one sets row.club (so SG / club stats work as before) plus row.wedgeY + row.wedgeF (which carry, which flight).
  // If no yardage has a club yet, the normal club picker shows.
  function wLadderFor(row) { if (row.loc === 'ob' || !WEDGES.inRange(row.dist)) return null; var w = wedges(); return WEDGES.ladder(w).length ? WEDGES.fullLadder(w) : null; }
  function wOfferFor(row) { // v227: yardage chart and/or clock matrix for shots ≤100 yd; v228: ladder matrix too
    if (row.loc === 'ob' || !WEDGES.inRange(row.dist)) return null;
    var w = wedges(), clockOrLad = w.mode === 'clock' || w.mode === 'ladder';
    var hasC = w.mode === 'clock' && WEDGES.clockEntries(w).length, hasLad = w.mode === 'ladder' && WEDGES.ladEntries(w).length;
    var hasL = !clockOrLad && !!WEDGES.ladder(w).length; // High/Low yardage groups only in Yardages mode
    if (!hasL && !hasC && !hasLad) return null;
    return { w: w, hasL: hasL, hasC: hasC, hasLad: hasLad };
  }
  function wOfferKey(row) {
    var O = wOfferFor(row); if (!O) return '';
    var keys = [];
    if (O.hasC) keys = keys.concat(WEDGES.nearClock(O.w, row.dist).map(WEDGES.clockVal));
    if (O.hasLad) keys = keys.concat(WEDGES.nearLad(O.w, row.dist).map(WEDGES.ladVal));
    if (O.hasL) keys = keys.concat(WEDGES.carries(row.dist));
    if (row.wedgeClock) keys.push('clk:' + row.club + ':' + row.wedgeClock);
    if (row.wedgeLad) keys.push('lad:' + row.club + ':' + row.wedgeLad);
    if (row.wedgeY) keys.push('y:' + row.wedgeY + (row.wedgeF || ''));
    return keys.join();
  }
  function wLadderPick(row, L) { // the yardage-chart entry this shot was given (a v94 automatic pick just keeps its club)
    if (!row.club || !row.wedgeY || row.wedgeAuto || row.wedgeClock || row.wedgeLad) return null;
    return L.filter(function (x) { return x.set && x.y === +row.wedgeY && x.f === (row.wedgeF || 'high') && x.row.club === row.club; })[0] || null;
  }
  function wClockPick(row, L) {
    if (!row.club || !row.wedgeClock) return null;
    return (L || []).filter(function (x) { return x.club === row.club && x.label === row.wedgeClock; })[0] || null;
  }
  function wLadEntryPick(row, L) {
    if (!row.club || !row.wedgeLad) return null;
    return (L || []).filter(function (x) { return x.club === row.club && x.label === row.wedgeLad; })[0] || null;
  }
  function wDetailHTML(e) {
    var r = e.row, x = [r.lean ? 'Lean ' + WEDGES.name(WEDGES.LEAN, r.lean) : '', r.hinge ? 'Hinge ' + WEDGES.name(WEDGES.HINGE, r.hinge) : ''].filter(Boolean).join(' · ');
    var it = function (l, v) { return '<span><i>' + l + '</i>' + esc(v || '–') + '</span>'; };
    return '<div class="wladet" id="wladet-' + e.f + e.y + '">' + it('Carry', e.y + ' yd') + it('Club', WEDGES.clubLabel(r.club)) + it('Ball', WEDGES.name(WEDGES.BALL, r.ball) || r.ballNote) + it('Position', WEDGES.name(WEDGES.POS, r.pos) || r.posNote) + (x ? '<small>' + esc(x) + '</small>' : '') + '</div>';
  }
  function wClockDetailHTML(e) {
    var it = function (l, v) { return '<span><i>' + l + '</i>' + esc(v || '–') + '</span>'; };
    return '<div class="wladet" id="wladet-clk">' + it('Club', WEDGES.clubLabel(e.club)) + it('Swing', e.label) + it('Carry', e.y + ' yd') + '</div>';
  }
  function wLadDetailHTML(e) {
    var it = function (l, v) { return '<span><i>' + l + '</i>' + esc(v || '–') + '</span>'; };
    var setup = WEDGES.ladSetup(e);
    return '<div class="wladet" id="wladet-lad">' + it('Club', WEDGES.clubLabel(e.club)) + it('Position', e.label) + it('Carry', e.y + ' yd') + (setup ? '<small>' + esc(setup) + '</small>' : '') + '</div>';
  }
  function ladderRowHTML(h, k, row, shotNo, dis, hoBox) {
    // v95b: list only 3 carries around the pin distance; a chosen carry outside them still shows
    // v227: in clock mode, list nearby clock-matrix entries, e.g. 54° · 9:00 · 72 yd
    // v228: in clock or ladder mode, hide the High/Low yardage groups; Yardages mode is unchanged
    var O = wOfferFor(row) || { w: wedges(), hasL: false, hasC: false, hasLad: false };
    var F = O.hasL ? WEDGES.fullLadder(O.w) : [];
    var cur = O.hasL ? wLadderPick(row, F) : null;
    var clkAll = O.hasC ? WEDGES.clockEntries(O.w) : [], curC = O.hasC ? wClockPick(row, clkAll) : null;
    var ladAll = O.hasLad ? WEDGES.ladEntries(O.w) : [], curLad = O.hasLad ? wLadEntryPick(row, ladAll) : null;
    var C = WEDGES.carries(row.dist), L = F.filter(function (e) { return C.indexOf(e.y) >= 0 || (cur && e === cur); }), wv = function (e) { return 'w' + e.f.charAt(0) + e.y; };
    var CLK = O.hasC ? WEDGES.nearClock(O.w, row.dist).slice() : [];
    if (curC && !CLK.some(function (e) { return e.club === curC.club && e.label === curC.label; })) CLK.unshift(curC);
    var LAD = O.hasLad ? WEDGES.nearLad(O.w, row.dist).slice() : [];
    if (curLad && !LAD.some(function (e) { return e.club === curLad.club && e.label === curLad.label; })) LAD.unshift(curLad);
    var val = curLad ? WEDGES.ladVal(curLad) : (curC ? WEDGES.clockVal(curC) : (cur ? wv(cur) : row.club ? 'c:' + row.club : ''));
    var o = '<div class="clubrow wladder" data-club="' + k + '"><label class="clublbl"><span>Wedge</span><select data-f="wladder" data-k="' + k + '" aria-label="Wedge carry row ' + shotNo + '"' + dis + '><option value=""' + (val ? '' : ' selected') + '>Choose carry…</option>';
    if (CLK.length) o += '<optgroup label="Clock">' + CLK.map(function (e) {
      return '<option value="' + WEDGES.clockVal(e) + '"' + (val === WEDGES.clockVal(e) ? ' selected' : '') + '>' + esc(WEDGES.clockLabel(e)) + '</option>';
    }).join('') + '</optgroup>';
    if (LAD.length) o += '<optgroup label="Ladder">' + LAD.map(function (e) {
      return '<option value="' + WEDGES.ladVal(e) + '"' + (val === WEDGES.ladVal(e) ? ' selected' : '') + '>' + esc(WEDGES.ladLabel(e)) + '</option>';
    }).join('') + '</optgroup>';
    if (L.length) o += '<optgroup label="Yardages">' + L.map(function (e) {
        return '<option value="' + wv(e) + '"' + (val === wv(e) ? ' selected' : '') + (e.set ? '' : ' disabled') + '>' + esc(WEDGES.ladderLabel(e)) + '</option>'; }).join('') + '</optgroup>';
    o += (row.club && !cur && !curC && !curLad && !/^putter$/i.test(row.club) ? '<option value="c:' + esc(row.club) + '" selected>' + esc(row.club) + '</option>' : '') +
      '<option value="c:Putter"' + (/^putter$/i.test(row.club || '') && !cur && !curC && !curLad ? ' selected' : '') + '>Putter</option>' + '</select></label>' + // v181: putt from off the green
      (k === 0 && Number(h.par) !== 3 ? '<label class="layup"><input type="checkbox" data-f="layup" data-k="0"' + (row.layup ? ' checked' : '') + dis + '> Layup <small>(not in SG)</small></label>' : '') + hoBox;
    return o + (curLad ? wLadDetailHTML(curLad) : (curC ? wClockDetailHTML(curC) : (cur ? wDetailHTML(cur) : ''))) + '</div>';
  }
  function clubRowRefresh(h, k) { // swap just that shot's club line (keeps the keyboard up in the distance box)
    // v180 shot card: swap the middle (yards hit, club) and add / drop the wedge-chart row
    var card = document.querySelector('.shotcard.sc2[data-k="' + k + '"]');
    if (card) { var a2 = AH(h), t2 = document.createElement('div'); t2.innerHTML = shotCardHTML(h, a2, h.rows[k], k); var nc = t2.firstChild;
      var om = card.querySelector('.sc-mid'), nm = nc.querySelector('.sc-mid'); if (om && nm) om.parentNode.replaceChild(nm, om);
      var ol = card.querySelector('.sc-clubsec'), nl = nc.querySelector('.sc-clubsec'), fl = card.querySelector('.sc-flow');
      if (ol && nl) ol.parentNode.replaceChild(nl, ol); else if (ol) ol.parentNode.removeChild(ol); else if (nl && fl) fl.parentNode.insertBefore(nl, fl.nextSibling);
      return; }
    var el = document.querySelector('.clubrow[data-club="' + k + '"]'); if (!el) return;
    var a = AH(h), tmp = document.createElement('div'); tmp.innerHTML = rowHTML(h, a, h.rows[k], k, !!h.finished && a.complete);
    var fresh = tmp.querySelector('.clubrow[data-club="' + k + '"]'); if (fresh) el.parentNode.replaceChild(fresh, el);
  }
  // Distance typing: update data without re-rendering (keeps the keyboard up)
  document.addEventListener('input', function (ev) {
    var t = ev.target; if (!t.hasAttribute || !t.hasAttribute('data-row')) return;
    t.value = t.value.replace(/[^0-9]/g, '').slice(0, 3);
    var h = round().holes[view.hole], k = +t.getAttribute('data-row');
    var wasL = !!wOfferFor(h.rows[k]), wasC = wOfferKey(h.rows[k]);
    h.rows[k].dist = t.value === '' ? '' : +t.value; save();
    if ((wasL && wasC !== wOfferKey(h.rows[k])) || wasL !== !!wOfferFor(h.rows[k])) clubRowRefresh(h, k);
    clubQuickRefresh(h, k); // v293: the likely club follows the distance as it's typed
    refreshInfo(h);
  });
  function clubQuickRefresh(h, k) {
    var card = document.querySelector('.shotcard[data-k="' + k + '"]'), el = card && card.querySelector('.clubq'); if (!el) return;
    var row = h.rows[k]; clubAuto(h, k, row); var tmp = document.createElement('div'); tmp.innerHTML = clubQuickHTML(h, k, row);
    if (tmp.firstChild) el.parentNode.replaceChild(tmp.firstChild, el); var nm = card.querySelector('.cqname'); if (nm) nm.textContent = row.club || 'Club';
  }
  // Update the per-shot info lines in place (no re-render, so taps and the keyboard aren't disturbed)
  function refreshInfo(h) {
    var a = AH(h), hint = document.getElementById('hint');
    if (hint) hint.textContent = hintText(h, a);
    var fb = document.querySelector('[data-act="finish"]'); if (fb) fb.disabled = !(a.complete && h.par);
    h.rows.forEach(function (row, k) {
      var el = document.querySelector('.sinfo[data-info="' + k + '"]'); if (el) el.innerHTML = infoHTML(a.shots[k]);
      var rw = document.querySelector('.srow[data-k="' + k + '"]'); if (rw) rw.classList.toggle('bad', a.bad === k);
      var ob = rw && rw.querySelector('.obtxt'); if (ob) ob.textContent = prevDist(h, k);
      var tl = document.querySelector('.tline[data-k="' + k + '"]'); if (tl) { var tmp = document.createElement('div'); tmp.innerHTML = tightHTML(h, a, k, !!h.finished && a.complete); tl.parentNode.replaceChild(tmp.firstChild, tl); } // v115: Hit fills in as the next distance is typed
    });
  }
  function firstOpenHole(r) {
    for (var i = 0; i < r.holes.length; i++) { if (!SG.analyzeHole(r.holes[i]).done) return i; }
    return r.holes.length - 1;
  }
  // Apple Watch link (watch-app branch): the few things native/watch.js needs from the app. Only the iPhone app's watch build loads watch.js;
  // on the website nothing calls these, so they change nothing.
  window.STROKEWISE_APP = {
    // v312 (Scott): the practice timer on the watch – the stored timer (finished ones too, so the watch sees it end) …
    ptimer: function () { return PTIMER.valid(ptLoad()); },
    // … and one from the watch: the newer one wins. A finished one (not discarded) is logged once (entry ids come from the timer's id).
    ptimerIn: function (t) {
      var inc = PTIMER.valid(t); if (!inc) return { ok: false, reason: 'bad' };
      if (typeof roGuard === 'function' && roGuard()) return { ok: false, retry: true };
      var mine = PTIMER.valid(ptLoad());
      if (mine && !((inc.u || 0) > (mine.u || 0))) return { ok: true, old: true }; // ours is newer (or the same): keep it
      try { localStorage.setItem(PTK, JSON.stringify(inc)); } catch (e) {}
      if (inc.done && !inc.drop) { var n = ptLog(PTIMER.entries(inc, playerName(), inc.u)); if (n) toast('From your watch: practice saved ✓'); if (view.screen === 'ptimer') view.screen = 'practice'; }
      else if (inc.done && view.screen === 'ptimer') view.screen = 'practice';
      render(); return { ok: true };
    },
    // v312: the short game test on the watch – the open test as steps (shortgame.js), for this phone's player
    sgt: function () { var who = playerName(), t = sgTests().filter(function (x) { return !x.done && samePlayer(x.player || who, who); }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); })[0];
      if (!t) return null; var S = SGTEST.steps(t), nx = SGTEST.nextStep(t);
      return { id: t.id, u: t.u || Date.parse(t.date) || 0, cur: nx ? nx.n : -1, total: SGTEST.totalOf(t), entered: SGTEST.entered(t), steps: S.map(function (p) { var o = Object.assign({}, p); delete o.si; return o; }) }; },
    // a step entered (or a station skipped) on the watch
    sgtIn: function (e) {
      if (typeof roGuard === 'function' && roGuard()) return { ok: false, retry: true };
      var all = sgTests(), t = all.filter(function (x) { return x.id === e.test; })[0]; if (!t) return { ok: false, reason: 'notest' };
      var why = e.skip ? SGTEST.skipStation(t, e.skip) : SGTEST.applyStep(t, Math.round(Number(e.step)), e.val); if (why) return { ok: false, reason: why };
      t.u = Date.now(); saveSgTests(all); render(); return { ok: true };
    },
    rounds: function () { return rounds; },
    current: function () { return localStorage.getItem(CUR); },
    // v253: the clubs for the watch's club list, longest first, with the carry for today's conditions when My Bag has one
    clubs: function () { var b = bag(), L = BAG.pickerClubs(b);
      return L.length ? L.map(function (c) { var y = c.carry > 0 ? (b.useCond ? BAG.clubCarry(c, b) : c.carry) : null; return y ? { c: c.code, y: Math.round(y) } : { c: c.code }; }) : SG.CLUBS.filter(function (c) { return !/^putter$/i.test(c); }).map(function (c) { return { c: c }; }); },
    // v281 (Scott): practice drills on the watch – today's assigned drills (the Practice next list) and the whole library at each drill's level.
    // null when the practice plan is off for this player (the watch then shows no Practice button).
    practice: function () { return null; }, // v312 (Scott): the watch's Practice is the timer now (ptimer) – no drill lists or sessions
    practiceOld: function () { var who = playerName(); if (typeof DRILLS === 'undefined' || !who || !recsOn(who)) return null;
      var logs = practiceOf(who), P = null; try { P = planData(who); } catch (e) {}
      var today = []; (P ? P.items : []).forEach(function (it) { var X = planDrill(who, it); if (X) today.push({ id: X.drill.id, area: it.name }); });
      var S = sessOf(who), D = sessDone(who, S); // v281: the session in progress, with what's already logged
      var session = S ? { id: S.id, day: S.day, kind: S.kind || 'plan', items: S.items.map(function (x, i) { var e = D[i]; return { si: i, k: x.k, area: x.name, focus: x.focus || '', drill: x.drill || '', lv: x.lv || 0, min: x.min,
        done: !!e, score: e && e.score != null ? e.score : null }; }) } : null;
      return { day: localDayISO(), player: who, today: today, session: session, drills: DRILLS.LIB.map(function (d) { return { id: d.id, name: d.name, cat: DRILLS.cat(d.cat).name, of: d.of, unit: d.unit, min: d.min,
        lv: DRILLS.levelOf(logs, d.id), goals: d.lv.map(function (l) { return l[1]; }), sets: d.lv.map(function (l) { return l[0]; }), setup: d.setup, how: d.how }; }) }; },
    // v281: a drill scored on the watch → one practice log entry (its id comes from the watch's event id, so a retried message is logged once).
    // { retry: true } = not now (a coach is viewing an athlete on this phone): the message stays queued and comes back later.
    logDrill: function (e) {
      if (typeof DRILLS === 'undefined' || !e) return { ok: false, reason: 'bad' };
      if (typeof roGuard === 'function' && roGuard()) return { ok: false, retry: true };
      var who = playerName(), id = 'pr-w-' + String(e.id || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 40), lst = practice();
      if (!who) return { ok: false, retry: true };
      if (lst.some(function (x) { return x.id === id; })) return { ok: true };
      // v281: an item of the session in progress (the watch's Session screen)
      var S = e.sess ? sessOf(who) : null, si = Math.round(Number(e.si)), x = S && S.id === e.sess && si >= 0 && si < S.items.length ? S.items[si] : null;
      if (x && sessDone(who, S)[si]) return { ok: true }; // already logged (on the phone, or an earlier message)
      if (!e.drill) { // a session item with no drill (full swing): minutes only
        if (!x) return { ok: false, reason: 'nosession' };
        lst.push(sessEntry(who, S, si, { id: id, min: Math.max(5, Math.min(120, Math.round(Number(e.min)) || x.min)) })); savePractice(lst); render();
        toast('From your watch: ' + x.name + ' ' + MYGAME.hm(x.min) + ' ✓'); return { ok: true };
      }
      var d = DRILLS.drill(e.drill), sc = Math.round(Number(e.score)), lv = Math.round(Number(e.lv));
      if (!d || !(sc >= 0 && sc <= d.of) || !(lv >= 1 && lv <= 3)) return { ok: false, reason: 'bad' };
      var day = /^\d{4}-\d{2}-\d{2}$/.test(e.day || '') ? e.day : localDayISO(), date = day + 'T12:00:00', R = DRILLS.afterScore(practiceOf(who), d.id, lv, sc, date);
      var en = { id: id, date: date, player: who, spoke: x ? x.k : DRILLS.cat(d.cat).spoke, focus: DRILLS.focusOf(d), min: Math.max(5, Math.min(120, Math.round(Number(e.min)) || d.min)), drill: d.id, lv: lv, score: sc };
      if (x) { en.sess = S.id; en.si = si; } lst.push(en);
      savePractice(lst); render();
      toast('From your watch: ' + d.name + ' ' + sc + '/' + d.of + (R.up ? ' – level up! 🎉' : R.hit ? ' ✓' : '')); return { ok: true, up: R.up };
    },
    commit: function (r) { // a watch event changed round r: save it exactly like a phone edit and redraw (not while someone is typing)
      if (typeof roGuard === 'function' && roGuard()) return;
      r.updated = new Date().toISOString();
      if (!view.preview && view.roundId === r.id) { view.edk = null; view.menu = null; view.hzPend = null; view.dirk = null; }
      save();
      var ae = document.activeElement; if (!(ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName))) render();
    }
  };
  coInit(); render(); linkInit(); // v303 linkInit: a round link opens "Add this round?". v212: coInit opens a coach's Athletes / an invite link
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    // When a new version is installed, reload once so the update shows right away.
    var hadController = !!navigator.serviceWorker.controller, reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (hadController && !reloaded) { reloaded = true; location.reload(); }
    });
    window.addEventListener('load', function () { navigator.serviceWorker.register('./sw.js').catch(function () {}); });
  }
  // ---------- v187 (Scott): the phone's Back button (Android / Samsung) steps back inside the app ----------
  // The app is one page, so Back used to leave it. Now, whenever there's somewhere to go back to (a sheet or picture open, or
  // any screen but Home), one extra history entry sits on top; Back pops it and we press the app's own back/close for that
  // spot, then put the entry back if there's still somewhere to go. On Home with nothing open, Back leaves as before.
  var BACK_OVERLAY = ['exitno', 'wkclose', 'prclose', 'storyfullclose', 'storyclose', 'pdfclose', 'mapclose', 'rpgreenback', 'rpclose', 'rpback', 'mvcancel', 'mvclose', 'sendclose', 'liveclose',
    'gdrback', 'gdrclose', 'dirclose', 'pinclose', 'nearclose', 'addclose', 'grclose', 'prcancel', 'npcancel', 'namecancel', 'sgtintroback'];
  function shown(el) { return !!(el && el.getClientRects().length); }
  function backTarget() {
    for (var i = 0; i < BACK_OVERLAY.length; i++) { var a = document.querySelectorAll('[data-act="' + BACK_OVERLAY[i] + '"]'); for (var j = 0; j < a.length; j++) if (shown(a[j])) return a[j]; }
    var sb = document.querySelector('.sheet-back'); if (shown(sb)) return sb; // Home's and My Game's + menus
    if (view.screen === 'home') return null;
    if (view.screen === 'hole') { var hb = document.getElementById('holeback'); if (shown(hb)) return hb; return 'home'; } // in a round: Home (the round keeps)
    var tb = document.querySelectorAll('.topbar > button:first-child, .topbar .txt'); for (var k = 0; k < tb.length; k++) { var t = tb[k];
      if (shown(t) && !t.disabled && /^\s*‹/.test(t.textContent) && t.getAttribute('data-act') !== 'prev') return t; }
    return 'home';
  }
  // Android Chrome skips history entries a page adds without a tap, so every entry is added by a tap: one per sheet/screen you
  // open (history.state.d = how many sit above the first one), one taken away per step back – by the phone or the app's ‹ buttons.
  function backSig() { var t = backTarget(), o = t && t !== 'home' && !(t.closest && t.closest('.topbar')) && t.id !== 'holeback' ? (t.getAttribute('data-act') || 'sheet') : '';
    var tb = document.querySelector('.topbar > button:first-child'); return view.screen + (view.screen === 'summary' && view.part ? ':' + view.part : '') + (entryHoleOn() ? ':entry' : '') + '|' + o + '|' + (tb ? tb.getAttribute('data-act') : ''); }
  function backDepth() { try { return (history.state && history.state.d) || 0; } catch (e) { return 0; } }
  // v187: Back retraces your steps – each step remembers the screen you were on (view + scroll) and Back puts it back exactly,
  // e.g. scorecard → hole → replay: Back closes the replay, Back again is the scorecard. An open sheet/picture closes with its own button.
  var backSync = 0, backSkip = 0, backLast = '', backTap = null, backPop = false, backStack = [], rbBaseD = 0, rbGuard = null; // rbBaseD: the step the hole being entered sits on
  function backSnap() { var v = {}; Object.keys(view).forEach(function (k) { v[k] = view[k]; }); if (view.sgt) try { v.sgt = JSON.parse(JSON.stringify(view.sgt)); } catch (e) {}
    return { v: v, y: window.scrollY }; }
  function backOverlay(t) { return !!t && t !== 'home' && !(t.closest && t.closest('.topbar')) && t.id !== 'holeback'; }
  window.addEventListener('click', function (ev) { // capture: note what was tapped (and the screen as it was) before the app acts on it
    if (!ev.isTrusted) { backTap = null; return; }
    var el = ev.target && ev.target.closest ? ev.target.closest('[data-act]') : null, t = backTarget();
    backTap = { act: el ? el.getAttribute('data-act') : '', back: !!el && (el === t || el.getAttribute('data-act') === 'home' || (t === 'home' && el.closest('.topbar') && /^\s*‹/.test(el.textContent))), had: backOverlay(t), snap: backSnap() };
  }, true);
  function backArm() { backSync = 0; var sig = backSig(), d = backDepth(), t = backTarget(), tap = backTap, scr = function (x) { return x.split('|')[0]; }; backTap = null;
    try {
      if (!t) { if (d > 0) { backSkip++; history.go(-d); } backStack = []; }   // Home, nothing open: no spare steps left behind
      else if (tap && (tap.act === 'rbholes' || tap.act === 'rbback')) { if (tap.act === 'rbholes' && d > rbBaseD) { backStack.length = rbBaseD + 1; backSkip++; history.go(rbBaseD - d); } } // Holes: straight back to the hole's step
      else if (rbGuard && tap && entryHoleOn() && d < rbBaseD) { backStack[d + 1] = rbGuard; rbGuard = null; history.pushState({ swBack: 1, d: d + 1 }, ''); } // the hole's step again, on the next tap
      else if (sig === backLast || backPop) {}                                   // same spot, or Back already took the step
      else if (tap && (tap.back || (tap.had && scr(sig) === scr(backLast) && !sig.split('|')[1]))) { if (d > 0) { backStack.length = d; backSkip++; history.back(); } } // the app's own ‹ / close, or a sheet closed by picking from it: one step off
      else if (tap && tap.had && d > 0) {}                                       // a pick in a menu opened a screen or a sheet: it takes the menu's step (Back skips the menu)
      else if (tap) { backStack[d + 1] = tap.snap; history.pushState({ swBack: 1, d: d + 1 }, ''); } // a tap opened something: one step on
    } catch (e) {}
    if (entryHoleOn() && !rbGuard && !backOverlay(t)) rbBaseD = backDepth(); // the hole's own step (not a replay / map opened on it)
    backLast = sig; backPop = false; }
  function backQueue() { if (!backSync) backSync = (window.requestAnimationFrame || setTimeout)(backArm); }
  window.addEventListener('popstate', function () {
    if (backSkip) { backSkip--; return; }
    var d = backDepth(), snap = backStack[d + 1], t = backTarget();
    // v188: during a round, Back stops at the hole being entered (Home is in ⋯); its step comes back with the next tap
    if (entryHoleOn() && !backOverlay(t)) { rbGuard = snap || { v: null }; view.exitAsk = true; render(); return; } // v189: ask before leaving the round
    backStack.length = d + 1;
    if (!t) return; // Home, nothing open: the phone leaves
    backPop = true;
    if (backOverlay(t)) t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); // a sheet or picture: its own close
    else if (snap && snap.v) { // the screen you came from, as you left it
      Object.keys(view).forEach(function (k) { if (!(k in snap.v)) delete view[k]; }); Object.keys(snap.v).forEach(function (k) { view[k] = snap.v[k]; });
      view.hmenu = null; view.mgMenu = null; render(); var y = snap.y; (window.requestAnimationFrame || setTimeout)(function () { window.scrollTo(0, y); }); }
    else if (t === 'home') { view.screen = 'home'; view.from = null; view.hmenu = null; view.mgBack = null; render(); window.scrollTo(0, 0); }
    else t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    backQueue();
  });
  try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {} // the app puts the scroll back itself
  try { history.replaceState({ swBack: 0, d: 0 }, ''); } catch (e) {} // count from here: steps left by a page before a reload aren't ours to undo
  if (window.MutationObserver) new MutationObserver(backQueue).observe(document.body, { childList: true, subtree: true });
  backLast = backSig(); backQueue();
  // v191: swipe across the replay for the next / previous hole
  (function () { var sx = null, sy = 0;
    document.addEventListener('touchstart', function (e) { var t = e.target && e.target.closest && e.target.closest('#replayview'); sx = t && e.touches.length === 1 ? e.touches[0].clientX : null; sy = sx == null ? 0 : e.touches[0].clientY; }, { passive: true });
    document.addEventListener('touchend', function (e) { if (sx == null || view.replay == null || view.rpGreen) return; var t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy; sx = null;
      if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return; var b = document.querySelector('#replayview .rpnav button[data-act="rphole"]' + (dx < 0 ? ':last-of-type' : ':first-of-type'));
      if (b && !b.disabled) b.click(); }, { passive: true }); })();
  window.__golf = { view: function () { return view; }, render: function () { render(); }, backTarget: function () { var t = backTarget(); return t && t !== 'home' ? (t.getAttribute('data-act') || t.className) : t; }, card: function () { return view.card; }, statsData: function () { return statsData(); }, statsRound: function (id, bl) { return statsRound(rounds.filter(function (r) { return r.id === id; })[0], bl || ''); }, scorecardHTML: function () { var r = round(); return r ? scorecardHTML(r, SG.summarize(r, blOf(r))) : ''; }, d1Bench: d1Bench, proxBench: proxBench, PROX_BENCH: PROX_BENCH, proxZoomFt: proxZoomFt, proxSVG: proxSVG, pinSVG: function () { return pinReportSVG(SG.pinSegments(pinDataRound())); }, csvFor: csvFor, rounds: function () { return rounds; },
    syncSnap: syncSnap,
    enterAthlete: function (A) { CO.cache[A.uid] = A; CO.loaded = true; enterAthlete(A.uid); if (!view.screen || view.screen === 'home' || view.screen === 'athletes') view.screen = 'mygame'; render(); },
    exitAthlete: function () { exitAthlete(); render(); } };
})();

/* v312 (Scott): practice timer – keep it as simple as possible.
 * Start practice → tap an area → its timer runs. Ticking what you're working on (speed, lag, start line …) never stops the timer: the whole
 * area runs on one clock. Switch to another area and that area's clock runs instead; the session clock keeps going across every area.
 * Finish → one practice log entry per area (putting split between lag and short putts by what was ticked), straight onto the Practice page.
 * The same state runs on the Apple Watch: phone and watch send it to each other, and the newer one (u = last change, ms) wins.
 *
 * State: { id, day, u, run, cur, ses, at, src, A: { putt: { ms, f: ['Speed', …] }, … } }
 *   done = finished (saved or discarded: kept so the other device sees it end; drop = discarded, nothing logged).
 *   ses = session ms banked, at = when the running stretch started (0 = paused), A[k].ms = ms banked for that area (the running area also gets now − at).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PTIMER = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var AREAS = [
    { k: 'putt', name: 'Putting', focus: ['Speed', 'Lag', 'Start line', 'Breaking', 'Green reading', 'Tempo'] }, // v356: Tempo (shown with Tempo training on)
    { k: 'chip', name: 'Chipping', focus: ['Long', 'Short', 'Flop'] },
    { k: 'bunker', name: 'Bunker', focus: ['Short', 'Long', 'Launch angle', 'Entry point'] },
    { k: 'wedges', name: 'Wedges', focus: ['Distance control', 'Dispersion'] },
    { k: 'irons', name: 'Irons', focus: ['Mechanics', 'Dispersion', 'Distance'] },
    { k: 'drive', name: 'Driver', focus: ['Mechanics', 'Dispersion', 'Shot shape'] }
  ];
  var AREA = {}; AREAS.forEach(function (a) { AREA[a.k] = a; });
  // the Practice log's areas (spokes): putting is two – lag putts and short putts
  var PUTT_SPOKE = { 'Speed': 'lag', 'Lag': 'lag', 'Start line': 'short', 'Breaking': 'short', 'Green reading': 'both', 'Tempo': 'both' };
  var SPOKE = { chip: 'chip', bunker: 'bunker', wedges: 'wedges', irons: 'irons', drive: 'drive' };

  function now() { return Date.now(); }
  function day(t) { var d = new Date(t); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function rid() { return 'pt' + Math.random().toString(36).slice(2, 10); }

  /** A clean copy of a stored / received timer, or null. */
  function valid(t) {
    if (!t || typeof t !== 'object' || typeof t.id !== 'string' || !/^[a-z0-9]{2,20}$/.test(t.id)) return null;
    var A = {};
    AREAS.forEach(function (a) { var x = t.A && t.A[a.k]; if (!x) return; var ms = Math.max(0, Math.min(12 * 3600e3, Number(x.ms) || 0));
      var f = (Array.isArray(x.f) ? x.f : []).filter(function (s) { return a.focus.indexOf(s) >= 0; }), fm = {};
      if (x.fm && typeof x.fm === 'object') a.focus.forEach(function (n) { var v = Number(x.fm[n]); if (v > 0) fm[n] = Math.min(12 * 3600e3, v); }); // v356: time on each Working on choice
      A[a.k] = { ms: ms, f: f.filter(function (s, i) { return f.indexOf(s) === i; }), fm: fm }; });
    var cur = AREA[t.cur] ? t.cur : '', at = Number(t.at) > 0 ? Number(t.at) : 0;
    var o = { id: t.id, day: /^\d{4}-\d{2}-\d{2}$/.test(t.day) ? t.day : day(now()), u: Number(t.u) > 0 ? Number(t.u) : 0, run: !!t.run && !!cur && at > 0,
      cur: cur, ses: Math.max(0, Math.min(12 * 3600e3, Number(t.ses) || 0)), at: 0, src: t.src === 'watch' ? 'watch' : 'phone', A: A, done: !!t.done, drop: !!t.drop,
      fs: cur && typeof t.fs === 'string' && AREA[cur].focus.indexOf(t.fs) >= 0 ? t.fs : '' }; // v356: the one Working on choice selected now
    if (o.done) { o.run = false; }
    if (o.run) o.at = at;
    if (cur && !A[cur]) A[cur] = { ms: 0, f: [], fm: {} };
    return o;
  }
  function start(area, src, t0) { var t = t0 || now(); var o = { id: rid(), day: day(t), u: t, run: false, cur: '', ses: 0, at: 0, src: src || 'phone', A: {}, fs: '' }; return area ? sw(o, area, t) : o; }
  // bank the running stretch into the current area and the session
  // v356: and into the selected Working on choice – time with none selected counts only for the area
  function bank(o, t) { if (o.run && o.at) { var d = Math.max(0, t - o.at); o.ses += d; var x = o.A[o.cur]; if (x) { x.ms += d; if (o.fs) { x.fm = x.fm || {}; x.fm[o.fs] = (x.fm[o.fs] || 0) + d; } } o.at = t; } }
  function sw(o, area, t0) { var t = t0 || now(); if (!AREA[area]) return o; bank(o, t); if (o.cur !== area) o.fs = ''; o.cur = area; if (!o.A[area]) o.A[area] = { ms: 0, f: [], fm: {} }; o.run = true; o.at = t; o.u = t; return o; } // v356: a new area starts with nothing selected
  function pause(o, t0) { var t = t0 || now(); bank(o, t); o.run = false; o.at = 0; o.u = t; return o; }
  function resume(o, t0) { var t = t0 || now(); if (!o.cur) return o; o.run = true; o.at = t; o.u = t; return o; }
  // v356 (Scott): one Working on choice at a time – tapping another switches to it, tapping the selected one clears it. f keeps every choice used (the log's focus).
  function tick(o, f, t0) { var t = t0 || now(), a = AREA[o.cur], x = o.A[o.cur]; if (!a || !x || a.focus.indexOf(f) < 0) return o;
    bank(o, t); o.fs = o.fs === f ? '' : f; if (o.fs && x.f.indexOf(f) < 0) x.f.push(f); o.u = t; return o; }
  /** v356: ms on one Working on choice in an area, the running stretch included. */
  function focusMs(o, k, f, t0) { var x = o.A[k]; if (!x) return 0; return ((x.fm && x.fm[f]) || 0) + (o.run && o.cur === k && o.fs === f && o.at ? Math.max(0, (t0 || now()) - o.at) : 0); }
  function areaMs(o, k, t0) { var x = o.A[k]; if (!x) return 0; return x.ms + (o.run && o.cur === k && o.at ? Math.max(0, (t0 || now()) - o.at) : 0); }
  function sesMs(o, t0) { return o.ses + (o.run && o.at ? Math.max(0, (t0 || now()) - o.at) : 0); }
  function clock(ms) { var s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = s % 60;
    return (h ? h + ':' + ('0' + m).slice(-2) : m) + ':' + ('0' + ss).slice(-2); }
  /** Newer wins (a timer from the other device, or the one saved here). */
  function merge(a, b) { a = valid(a); b = valid(b); if (!a) return b; if (!b) return a; return (b.u || 0) > (a.u || 0) ? b : a; }

  /** Finish: one log entry per practice area, minutes rounded (anything under 30 s is left out). */
  function entries(o, who, t0) {
    var t = t0 || now(), out = [], date = o.day + 'T' + new Date(t).toTimeString().slice(0, 8), by = {};
    var add = function (spoke, min, f) { if (!(min > 0)) return; var e = by[spoke]; if (!e) { e = by[spoke] = { spoke: spoke, min: 0, f: [] }; out.push(e); } e.min += min; f.forEach(function (x) { if (e.f.indexOf(x) < 0) e.f.push(x); }); };
    AREAS.forEach(function (a) {
      var ms = areaMs(o, a.k, t); if (ms < 30000) return; var min = Math.max(1, Math.round(ms / 60000)), x = o.A[a.k];
      if (a.k !== 'putt') { add(SPOKE[a.k], min, x.f); return; }
      var lag = 0, sh = 0, fmT = 0; Object.keys(x.fm || {}).forEach(function (f) { fmT += x.fm[f]; });
      if (fmT > 0) Object.keys(x.fm).forEach(function (f) { var s = PUTT_SPOKE[f], v = x.fm[f]; if (s === 'lag') lag += v; else if (s === 'short') sh += v; else { lag += v / 2; sh += v / 2; } }); // v356: by time
      else x.f.forEach(function (f) { var s = PUTT_SPOKE[f]; if (s === 'lag') lag++; else if (s === 'short') sh++; else { lag += 0.5; sh += 0.5; } });
      if (!lag && !sh) { lag = 1; sh = 1; }
      var ml = Math.round(min * lag / (lag + sh)), msh = min - ml;
      add('lag', ml, x.f.filter(function (f) { return PUTT_SPOKE[f] !== 'short'; })); add('short', msh, x.f.filter(function (f) { return PUTT_SPOKE[f] !== 'lag'; }));
    });
    return out.map(function (e) { return { id: 'pr-t-' + o.id + '-' + e.spoke, date: date, player: who || '', spoke: e.spoke, focus: e.f.join(', ').slice(0, 60), min: Math.min(600, e.min), src: o.src === 'watch' ? 'watch' : 'timer' }; });
  }
  function anyTime(o, t0) { return AREAS.some(function (a) { return areaMs(o, a.k, t0) >= 30000; }); }

  // ---------- the phone's screens ----------
  // env: { view, render, toast, who(), load(), save(t|null), logEntries(list), watch: bool }
  function ui(env) {
    var view = env.view, timer = null;
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function cur() { var o = valid(env.load()); return o && !o.done ? o : null; }
    function put(o) { o.u = Math.max(o.u || 0, now()); env.save(o); }
    function tickLoop() { clearInterval(timer); timer = setInterval(function () { var o = cur(), el = document.getElementById('ptclock');
      if (!el || view.screen !== 'ptimer') { clearInterval(timer); timer = null; return; }
      el.textContent = clock(areaMs(o, o.cur)); var s = document.getElementById('ptses'); if (s) s.textContent = clock(sesMs(o));
      var c = o && o.cur && document.getElementById('ptat-' + o.cur); if (c) c.textContent = clock(areaMs(o, o.cur));
      fillBars(o); }, 500); }
    // v356 (Scott): the choices shown for an area – Tempo only with Tempo training on
    function focusOf(k) { return AREA[k].focus.filter(function (f) { return f !== 'Tempo' || (env.tempoOn && env.tempoOn()); }); }
    // v356: time on each Working on choice in this area, filling as the clock runs (time with none selected counts only for the area)
    function barsHTML(o) { var L = focusOf(o.cur);
      return '<p class="pth">' + esc(AREA[o.cur].name) + ' time</p><div class="ptbars" id="ptbars">' + L.map(function (f, i) {
        return '<div class="ptbar' + (o.fs === f ? ' on' : '') + '"><span>' + esc(f) + '</span><i><u id="ptfb-' + i + '"></u></i><b id="ptft-' + i + '">–</b></div>'; }).join('') + '</div>'; }
    function fillBars(o) { if (!o || !o.cur || !document.getElementById('ptbars')) return; var L = focusOf(o.cur), ms = L.map(function (f) { return focusMs(o, o.cur, f); }), mx = Math.max.apply(null, ms.concat([60000]));
      L.forEach(function (f, i) { var u = document.getElementById('ptfb-' + i), b = document.getElementById('ptft-' + i); if (u) u.style.width = (100 * ms[i] / mx).toFixed(1) + '%'; if (b) b.textContent = ms[i] >= 1000 ? clock(ms[i]) : '–'; }); }
    function areaBtns(o, cls) { return AREAS.map(function (a) { var ms = o ? areaMs(o, a.k) : 0, on = o && o.cur === a.k;
      return '<button class="ptarea' + (cls ? ' ' + cls : '') + (on ? ' on' : '') + '" data-act="ptarea" data-v="' + a.k + '" id="pta-' + a.k + '"><b>' + esc(a.name) + '</b>' +
        (ms >= 1000 || on ? '<small id="ptat-' + a.k + '">' + clock(ms) + '</small>' : '') + '</button>'; }).join(''); }
    function html() {
      var o = cur(), w = env.watch ? '<p class="ptwatch">⌚ Opens on your watch too – they stay in step.</p>' : '';
      if (!o || !o.cur) {
        return '<div class="ptpage" id="ptpage"><div class="pttop"><button class="pttxt" data-act="ptleave" id="ptleave">‹ Practice</button></div>' +
          '<p class="pteb">Practice</p><h1 class="ptt">What first?</h1><p class="ptd">Tap an area to start its timer.</p><div class="ptgrid">' + areaBtns(null, 'big') + '</div>' + w + '</div>';
      }
      var a = AREA[o.cur], x = o.A[o.cur], ask = view.ptEnd;
      setTimeout(function () { tickLoop(); fillBars(cur()); }, 0); // v356: bars filled straight away
      return '<div class="ptpage" id="ptpage"><div class="pttop"><button class="pttxt" data-act="ptleave" id="ptleave">‹ Practice</button><span class="ptsesl">Session <b id="ptses">' + clock(sesMs(o)) + '</b>' + (env.watch ? ' · ⌚' : '') + '</span></div>' +
        // v356 (Scott): a smaller clock on the area's line; six equal Working on buttons, one at a time; Tempo's live panel; time bars
        '<div class="pthead"><p class="pteb" id="ptname">' + esc(a.name) + (o.run ? '' : ' · paused') + '</p><div class="ptclock' + (o.run ? '' : ' paused') + '" id="ptclock">' + clock(areaMs(o, o.cur)) + '</div></div>' +
        '<p class="pth">Working on</p><div class="ptwo">' + focusOf(o.cur).map(function (f) { return '<button class="ptchip' + (o.fs === f ? ' on' : '') + '" data-act="ptfocus" data-v="' + esc(f) + '" aria-pressed="' + (o.fs === f) + '">' + esc(f) + '</button>'; }).join('') + '</div>' +
        (o.fs === 'Tempo' && env.tempoPanel ? env.tempoPanel() : '') +
        '<p class="pth">Switch area</p><div class="ptgrid g3">' + areaBtns(o) + '</div>' + barsHTML(o) +
        (ask ? '<div class="ptask" id="ptask"><b>Finish practice?</b><span>' + clock(sesMs(o)) + ' · saved to your Practice page</span><div class="ptrow"><button class="ptbtn" data-act="ptendno">Keep going</button><button class="ptbtn go" data-act="ptsave" id="ptsave">Save</button></div>' +
          '<button class="pttxt warn" data-act="ptdiscard" id="ptdiscard">Discard this session</button></div>' :
          '<div class="ptrow ptfoot"><button class="ptbtn" data-act="' + (o.run ? 'ptpause' : 'ptresume') + '" id="ptpause">' + (o.run ? 'Pause' : 'Resume') + '</button><button class="ptbtn go" data-act="ptend" id="ptend">Finish practice</button></div>') + '</div>';
    }
    // the bar at the top of Practice while a timer is open
    function bar() { var o = cur(); if (!o || !o.cur) return '';
      return '<button class="sessresume ptresume" data-act="ptopen" id="ptresumebar"><span><b>Practice in progress · ' + esc(AREA[o.cur].name) + '</b><small>Session ' + clock(sesMs(o)) + (o.run ? '' : ' · paused') + '</small></span><em>Open ›</em></button>'; }
    function finish(o) { var L = entries(o, env.who()); env.logEntries(L); o.done = true; put(o); view.ptEnd = false; view.screen = 'practice';
      env.toast(L.length ? 'Practice saved · ' + L.reduce(function (n, e) { return n + e.min; }, 0) + ' min ✓' : 'Nothing to save – under 30 seconds'); }
    function act(a, v) {
      var o = cur();
      if (a === 'ptopen') { view.screen = 'ptimer'; view.ptEnd = false; env.render(); window.scrollTo(0, 0); return; }
      if (a === 'ptleave') { view.screen = 'practice'; view.ptEnd = false; env.render(); window.scrollTo(0, 0); return; }
      if (a === 'ptarea') { if (!o) o = start('', 'phone'); sw(o, v); put(o); view.ptEnd = false; env.render(); return; }
      if (!o) { env.render(); return; }
      if (a === 'ptfocus') { tick(o, v); put(o); env.render(); return; }
      if (a === 'ptpause') { pause(o); put(o); env.render(); return; }
      if (a === 'ptresume') { resume(o); put(o); env.render(); return; }
      if (a === 'ptend') { view.ptEnd = true; env.render(); return; }
      if (a === 'ptendno') { view.ptEnd = false; env.render(); return; }
      if (a === 'ptsave') { pause(o); finish(o); env.render(); window.scrollTo(0, 0); return; }
      if (a === 'ptdiscard') { o.done = true; o.drop = true; put(o); view.ptEnd = false; view.screen = 'practice'; env.toast('Session discarded'); env.render(); return; }
    }
    return { html: html, bar: bar, act: act, finish: finish };
  }

  return { AREAS: AREAS, AREA: AREA, valid: valid, start: start, sw: sw, pause: pause, resume: resume, tick: tick, focusMs: focusMs, areaMs: areaMs, sesMs: sesMs, clock: clock, merge: merge, entries: entries, anyTime: anyTime, ui: ui };
});

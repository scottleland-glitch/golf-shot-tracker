// v327 (Scott, Beta): checking the watch's putting tempo against video. Settings › Beta › Validation sessions › a session:
// the watch's strokes (time from the first stroke, back, forward, ratio, strike), Share as a spreadsheet (CSV), and Compare with video:
// open a slow-motion video, step it frame by frame, tap Start · Top · Impact for each putt. The two lists are lined up by the gaps between
// putts (a missed or extra stroke is skipped), and each stroke's differences are shown with a pass / fail against ±30 ms and ±0.15.
(function (root) {
  'use strict';
  var PASS = { MS: 30, RATIO: 0.15 };

  /** Line up video strokes with the watch's: by the time since the first stroke, trying the first few watch strokes as the start. */
  function match(watch, video) {
    var best = null;
    if (!watch.length || !video.length) return [];
    for (var k0 = 0; k0 < Math.min(4, watch.length); k0++) for (var v0 = 0; v0 < Math.min(4, video.length); v0++) {
      var pairs = [], used = {};
      video.forEach(function (v, vi) {
        if (vi < v0) return;
        var dt = v.start - video[v0].start, bi = -1, bd = 1.5;
        watch.forEach(function (w, wi) { if (wi < k0 || used[wi]) return; var d = Math.abs((w.t - watch[k0].t) - dt); if (d < bd) { bd = d; bi = wi; } });
        if (bi >= 0) { used[bi] = 1; pairs.push({ w: watch[bi], wi: bi, v: v, vi: vi }); }
      });
      if (!best || pairs.length > best.length) best = pairs;
    }
    return best;
  }
  function summary(pairs) {
    if (!pairs.length) return null;
    var d = function (f) { return pairs.map(f); }, mean = function (L) { return L.reduce(function (t, x) { return t + x; }, 0) / L.length; };
    var db = d(function (p) { return (p.w.b - p.v.back) * 1000; }), df = d(function (p) { return (p.w.f - p.v.fwd) * 1000; }), dr = d(function (p) { return p.w.r - p.v.ratio; });
    var ok = pairs.filter(function (p) { return Math.abs(p.w.b - p.v.back) * 1000 <= PASS.MS && Math.abs(p.w.f - p.v.fwd) * 1000 <= PASS.MS && Math.abs(p.w.r - p.v.ratio) <= PASS.RATIO; }).length;
    return { n: pairs.length, ok: ok, biasB: mean(db), biasF: mean(df), biasR: mean(dr), maxB: Math.max.apply(null, db.map(Math.abs)), maxF: Math.max.apply(null, df.map(Math.abs)), maxR: Math.max.apply(null, dr.map(Math.abs)),
      strikes: pairs.filter(function (p) { return p.w.src === 'impact'; }).length, pass: ok >= Math.ceil(pairs.length * 0.8) };
  }
  function csv(sess) {
    var L = ['stroke,t_s,back_s,forward_s,ratio,wrist_turn_deg,strike'];
    (sess.strokes || []).forEach(function (s, i) { L.push([i + 1, s.t, s.b, s.f, s.r, s.sz, s.src === 'impact' ? 'yes' : 'no'].join(',')); });
    return L.join('\n') + '\n';
  }

  // ---------- v334 (Scott): raw data – the watch's live strokes for this session (turn speed 200/s + accelerometer jolt 400/s) ----------
  /** The session's raw strokes in order (n = 1, 2, …), matched to its stroke list by position. */
  function rawOf(sess, live) {
    var L = (live || []).filter(function (x) { return x && x.sess && x.sess === sess.sess && x.ph === 'validate'; }), out = [];
    L.forEach(function (x) { if (x.n >= 1) out[x.n - 1] = x; });
    return out;
  }
  /** One stroke's times from its jolt trace (seconds from the putter starting back): top, strike, the biggest jolt after the top, and its size. */
  function joltInfo(r) {
    var jt = r && r.jt; if (!jt || !Array.isArray(jt.j) || !Array.isArray(jt.i) || jt.i.length !== 4) return null;
    var at = function (k) { return (k - jt.i[0]) / jt.hz; };
    return { top: at(jt.i[1]), hit: at(jt.i[2]), finish: at(jt.i[3]), pk: at(jt.pk), pkG: (jt.j[jt.pk] || 0) / 1000, thr: jt.thr / 1000, src: r.src };
  }
  /** Raw CSV: one row per 2.5 ms slot – time from takeaway, turn speed (rad/s, back = plus), jolt (g), and the watch's marks. */
  function rawCsv(sess, raw) {
    var L = ['stroke,t_ms,turn_rad_s,jolt_g,mark'];
    raw.forEach(function (r, si) { var jt = r && r.jt; if (!jt) return; var hf = r.hf;
      var mk = {}; mk[jt.i[0]] = 'start'; mk[jt.i[1]] = 'top'; mk[jt.i[2]] = (r.src === 'impact' ? 'impact (jolt)' : 'impact (fastest point)'); mk[jt.i[3]] = 'finish'; mk[jt.pk] = (mk[jt.pk] ? mk[jt.pk] + ' + ' : '') + 'biggest jolt';
      jt.j.forEach(function (v, k) { var t = (k - jt.i[0]) / jt.hz, turn = '';
        if (hf && Array.isArray(hf.s)) { var hk = Math.round((t + (hf.i[0] / hf.hz)) * hf.hz); if (hk >= 0 && hk < hf.s.length) turn = (hf.s[hk] / 100).toFixed(2); }
        L.push([si + 1, Math.round(t * 10000) / 10, turn, (v / 1000).toFixed(3), mk[k] || ''].join(',')); }); });
    return L.join('\n') + '\n';
  }
  /** The stroke picture: turn speed on top, jolt below with the spike threshold, the watch's marks (grey) and the video's (orange, lined up at takeaway). */
  function strokeSVG(r, vid) {
    var jt = r.jt, hf = r.hf, W = 340, x0 = 30, x1 = W - 8, H1 = 88, H2 = 74, gap = 14, H = H1 + gap + H2 + 18;
    var tA = -jt.i[0] / jt.hz, tB = (jt.j.length - 1 - jt.i[0]) / jt.hz, X = function (t) { return x0 + (t - tA) / (tB - tA) * (x1 - x0); };
    var h = '<svg class="tvsvg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Stroke trace: turn speed and accelerometer jolt">';
    if (hf && Array.isArray(hf.s) && hf.s.length > 3) { var mx = 1; hf.s.forEach(function (v) { mx = Math.max(mx, Math.abs(v)); });
      var Y1 = function (v) { return H1 / 2 - v / mx * (H1 / 2 - 4); }, pts = hf.s.map(function (v, k) { return X((k - hf.i[0]) / hf.hz).toFixed(1) + ',' + Y1(v).toFixed(1); }).join(' ');
      h += '<line class="tv0" x1="' + x0 + '" x2="' + x1 + '" y1="' + Y1(0) + '" y2="' + Y1(0) + '"/><polyline class="tvturn" points="' + pts + '"/><text class="tvlab" x="2" y="10">Turn</text><text class="tvlab" x="2" y="22">back +</text>'; }
    var top2 = H1 + gap, jm = Math.max(jt.thr * 1.6, 1); jt.j.forEach(function (v) { jm = Math.max(jm, v); });
    var Y2 = function (v) { return top2 + H2 - v / jm * (H2 - 4); }, bars = '';
    jt.j.forEach(function (v, k) { if (v > 0) bars += 'M' + X((k - jt.i[0]) / jt.hz).toFixed(1) + ' ' + (top2 + H2) + 'V' + Y2(v).toFixed(1); });
    h += '<line class="tv0" x1="' + x0 + '" x2="' + x1 + '" y1="' + (top2 + H2) + '" y2="' + (top2 + H2) + '"/><path class="tvjolt" d="' + bars + '"/>' +
      '<line class="tvthr" x1="' + x0 + '" x2="' + x1 + '" y1="' + Y2(jt.thr) + '" y2="' + Y2(jt.thr) + '"/><text class="tvlab" x="2" y="' + (top2 + 10) + '">Jolt</text><text class="tvlab thr" x="' + (x1 - 2) + '" y="' + (Y2(jt.thr) - 3) + '" text-anchor="end">needs ' + (jt.thr / 1000).toFixed(2) + ' g</text>';
    var pkx = X((jt.pk - jt.i[0]) / jt.hz); h += '<circle class="tvpk" cx="' + pkx.toFixed(1) + '" cy="' + Y2(jt.j[jt.pk]).toFixed(1) + '" r="3.2"/>';
    var mark = function (t, cls, lab, y) { var x = X(t).toFixed(1); return '<line class="tvm ' + cls + '" x1="' + x + '" x2="' + x + '" y1="2" y2="' + (top2 + H2) + '"/><text class="tvml ' + cls + '" x="' + x + '" y="' + y + '" text-anchor="middle">' + lab + '</text>'; };
    h += mark(0, 'w', 'start', H - 4) + mark((jt.i[1] - jt.i[0]) / jt.hz, 'w', 'top', H - 4) + mark((jt.i[2] - jt.i[0]) / jt.hz, 'w', 'impact', H - 4);
    if (vid) h += mark(vid.back, 'v', '', 0) + mark(vid.back + vid.fwd, 'v', 'video', top2 - 3);
    return h + '</svg>';
  }

  function ui(env) {
    var view = env.view, esc = env.esc;
    function S() { if (!view.tv) view.tv = { id: null, fps: 240, slow: 1, marks: [], cur: null, url: null }; return view.tv; }
    function sess() { var s = S(); return env.log().filter(function (x) { return x.id === s.id; })[0] || null; }
    function f3(v) { return (Math.round(v * 1000) / 1000).toFixed(3); }
    function html() {
      var s = S(), X = sess();
      var h = '<div class="setpage tvpage" id="tvpage"><div class="settop topbar"><button class="setback" data-act="tvback" id="tvback">‹ Settings</button></div><h1 class="settitle">Validation</h1>';
      if (!X) return h + '<p class="muted">This session is gone.</p></div>';
      var W = X.strokes || [];
      h += '<p class="tvsub">' + esc(X.day || '') + ' · ' + W.length + ' stroke' + (W.length === 1 ? '' : 's') + ' from the watch</p>';
      // v334: the raw data (if the watch sent it) – tap a stroke to see its trace; video marks lined up at takeaway once compared
      var RAW = rawOf(X, env.live ? env.live() : []), nRaw = RAW.filter(Boolean).length, VP = {};
      if (s.url && s.marks.length) match(W, s.marks.map(function (m) { var k = s.slow; return { start: m.start / k, back: (m.top - m.start) / k, fwd: (m.hit - m.top) / k, ratio: (m.top - m.start) / (m.hit - m.top) }; })).forEach(function (p) { VP[p.wi] = p.v; });
      h += '<div class="setcard"><table class="tvtab"><thead><tr><th>#</th><th>Time</th><th>Back</th><th>Fwd</th><th>Ratio</th><th>Strike</th>' + (nRaw ? '<th></th>' : '') + '</tr></thead><tbody>' +
        W.map(function (w, i) { var r = RAW[i], open = s.open === i;
          var row = '<tr' + (r && r.jt ? ' class="tvrowx" data-act="tvst" data-v="' + i + '"' : '') + '><td>' + (i + 1) + '</td><td>' + w.t.toFixed(1) + ' s</td><td>' + w.b.toFixed(2) + '</td><td>' + w.f.toFixed(2) + '</td><td>' + w.r.toFixed(2) + '</td><td>' + (w.src === 'impact' ? '✓' : '–') + '</td>' + (nRaw ? '<td class="tvchev">' + (r && r.jt ? (open ? '▾' : '›') : '') + '</td>' : '') + '</tr>';
          if (open && r && r.jt) { var J = joltInfo(r), v = VP[i], fr = function (sec) { return Math.round(sec * (s.fps || 240)); };
            row += '<tr class="tvdet"><td colspan="7">' + strokeSVG(r, v) +
              '<p class="tvnums">Takeaway 0 ms · top ' + Math.round(J.top * 1000) + ' ms · impact ' + Math.round(J.hit * 1000) + ' ms <span class="muted">(' + (r.src === 'impact' ? 'the jolt' : 'no jolt big enough – the fastest point') + ')</span></p>' +
              '<p class="tvnums">Biggest jolt after the top: <b>' + J.pkG.toFixed(2) + ' g at ' + Math.round(J.pk * 1000) + ' ms</b> · needs ' + J.thr.toFixed(2) + ' g</p>' +
              '<p class="tvnums muted">At ' + (s.fps || 240) + ' fps: takeaway → top ' + fr(J.top) + ' frames, top → impact ' + fr(J.hit - J.top) + ', takeaway → jolt ' + fr(J.pk) + '.</p>' +
              (v ? '<p class="tvnums">Video: back ' + Math.round(v.back * 1000) + ' ms, forward ' + Math.round(v.fwd * 1000) + ' ms · <b>video impact vs jolt ' + ((J.pk - (v.back + v.fwd)) >= 0 ? '+' : '') + Math.round((J.pk - (v.back + v.fwd)) * 1000) + ' ms</b></p>' : '') +
              '</td></tr>'; }
          return row; }).join('') +
        '</tbody></table>' + (nRaw ? '<p class="muted tvnote">Tap a stroke for its raw trace – turn speed and the accelerometer jolt, with the impact spike marked.</p>' : (X.sess ? '<p class="muted tvnote">No raw data from the watch for this session – the phone wasn’t nearby while it was recorded.</p>' : '')) +
        '<button class="glass tvbtn" data-act="tvcsv" id="tvcsv">Share as a spreadsheet (CSV)</button>' + (nRaw ? '<button class="glass tvbtn" data-act="tvraw" id="tvraw">Share raw data (CSV)</button>' : '') + '</div>';
      // compare with video
      h += '<p class="shead">Compare with video</p><div class="setcard tvvid">';
      h += '<label class="glass tvbtn" for="tvfile">' + (s.url ? 'Change video' : 'Open a slow-motion video') + '</label><input type="file" id="tvfile" accept="video/*" hidden>';
      if (s.url) {
        h += '<video id="tvv" src="' + esc(s.url) + '" playsinline muted preload="auto"></video>' +
          '<div class="tvrow"><span>Frame rate</span>' + [240, 120, 60, 30].map(function (f) { return '<button class="' + (s.fps === f ? 'on' : '') + '" data-act="tvfps" data-v="' + f + '">' + f + '</button>'; }).join('') + '</div>' +
          '<div class="tvrow"><span>Plays</span>' + [[1, 'Real time'], [4, '4× slow'], [8, '8× slow']].map(function (o) { return '<button class="' + (s.slow === o[0] ? 'on' : '') + '" data-act="tvslow" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>' +
          '<div class="tvstep"><button data-act="tvstep" data-v="-10">◀◀</button><button data-act="tvstep" data-v="-1">◀</button><b id="tvtime">0.000 s</b><button data-act="tvstep" data-v="1">▶</button><button data-act="tvstep" data-v="10">▶▶</button></div>';
        var nxt = s.cur ? (s.cur.top == null ? 'top' : 'hit') : 'start';
        h += '<div class="tvmark"><button class="primary" data-act="tvmark" data-v="' + nxt + '" id="tvmarkbtn">Mark ' + ({ start: 'start (putter moves back)', top: 'top', hit: 'impact' })[nxt] + '</button>' +
          (s.cur ? '<button class="tvundo" data-act="tvundo">Undo</button>' : (s.marks.length ? '<button class="tvundo" data-act="tvundo">Undo putt</button>' : '')) + '</div>' +
          '<p class="muted tvnote">' + ({ start: 'Putt ' + (s.marks.length + 1) + ': step to the first frame where the putter moves back.', top: 'Step to the top – the last frame before it starts forward.', hit: 'Step to the frame where the putter meets the ball.' })[nxt] + '</p>';
        // results
        var V = s.marks.map(function (m) { var k = s.slow; return { start: m.start / k, back: (m.top - m.start) / k, fwd: (m.hit - m.top) / k, ratio: (m.top - m.start) / (m.hit - m.top) }; });
        if (V.length) {
          var P = match(W, V), Sm = summary(P);
          h += '<p class="tvsub">' + V.length + ' putt' + (V.length === 1 ? '' : 's') + ' marked · ' + P.length + ' matched to the watch</p>';
          h += '<table class="tvtab"><thead><tr><th>#</th><th>Back</th><th>Fwd</th><th>Ratio</th><th></th></tr></thead><tbody>' + P.map(function (p) {
            var ob = Math.abs(p.w.b - p.v.back) * 1000 <= PASS.MS, of = Math.abs(p.w.f - p.v.fwd) * 1000 <= PASS.MS, or = Math.abs(p.w.r - p.v.ratio) <= PASS.RATIO;
            var cell = function (w, v, ok, ms) { var dd = w - v; return '<td class="' + (ok ? 'ok' : 'bad') + '">' + (ms ? (dd >= 0 ? '+' : '') + Math.round(dd * 1000) + ' ms' : (dd >= 0 ? '+' : '') + dd.toFixed(2)) + '</td>'; };
            return '<tr><td>' + (p.wi + 1) + '</td>' + cell(p.w.b, p.v.back, ob, true) + cell(p.w.f, p.v.fwd, of, true) + cell(p.w.r, p.v.ratio, or, false) + '<td>' + (ob && of && or ? '✓' : '✗') + '</td></tr>'; }).join('') + '</tbody></table>';
          if (Sm) h += '<p class="tvres ' + (Sm.pass ? 'good' : 'bad') + '">' + (Sm.pass ? 'Pass' : 'Not yet') + ': ' + Sm.ok + ' of ' + Sm.n + ' within ±' + PASS.MS + ' ms and ±' + PASS.RATIO + '.</p>' +
            '<p class="muted tvnote">Watch vs video on average: back ' + (Sm.biasB >= 0 ? '+' : '') + Math.round(Sm.biasB) + ' ms, forward ' + (Sm.biasF >= 0 ? '+' : '') + Math.round(Sm.biasF) + ' ms, ratio ' + (Sm.biasR >= 0 ? '+' : '') + Sm.biasR.toFixed(2) +
            ' · worst ' + Math.round(Sm.maxB) + ' / ' + Math.round(Sm.maxF) + ' ms · strike found on ' + Sm.strikes + ' of ' + Sm.n + '.</p>' +
            (function () { var D = P.map(function (p) { var J = joltInfo(RAW[p.wi]); return J ? (J.pk - (p.v.back + p.v.fwd)) * 1000 : null; }).filter(function (x) { return x != null; }); // v334
              if (!D.length) return ''; var m = D.reduce(function (t, x) { return t + x; }, 0) / D.length, w = Math.max.apply(null, D.map(Math.abs));
              return '<p class="tvres2">Video impact vs the jolt spike: ' + (m >= 0 ? '+' : '') + Math.round(m) + ' ms on average, worst ' + Math.round(w) + ' ms (' + D.length + ' putt' + (D.length === 1 ? '' : 's') + '). Tap a stroke above to see each one.</p>'; })();
        } else h += '<p class="muted tvnote">For each putt: step to the frame where the putter starts back → Mark, to the top → Mark, to impact → Mark.</p>';
      }
      return h + '</div></div>';
    }
    function mount() {
      var s = S(), f = document.getElementById('tvfile'), v = document.getElementById('tvv'), t = document.getElementById('tvtime');
      if (f) f.onchange = function () { var file = f.files && f.files[0]; if (!file) return; if (s.url) try { URL.revokeObjectURL(s.url); } catch (e) {} s.url = URL.createObjectURL(file); s.marks = []; s.cur = null; s.at = 0; env.render(); };
      if (v) { v.addEventListener('loadedmetadata', function () { if (s.at) v.currentTime = s.at; });
        v.addEventListener('seeked', function () { s.at = v.currentTime; if (t) t.textContent = v.currentTime.toFixed(3) + ' s'; }); }
    }
    function act(a, val) {
      var s = S(), v = document.getElementById('tvv');
      if (a === 'tvopen') { s.id = val; s.marks = []; s.cur = null; s.open = null; view.screen = 'tempoval'; env.render(); window.scrollTo(0, 0); return true; }
      if (a === 'tvback') { view.screen = 'archive'; env.render(); return true; }
      if (a === 'tvfps') { s.fps = +val; env.render(); return true; }
      if (a === 'tvslow') { s.slow = +val; env.render(); return true; }
      if (a === 'tvstep') { if (v) { v.pause(); v.currentTime = Math.max(0, Math.min(v.duration || 1e9, v.currentTime + (+val) / s.fps)); } return true; }
      if (a === 'tvmark') { if (!v) return true; var now = v.currentTime;
        if (val === 'start') s.cur = { start: now };
        else if (val === 'top' && s.cur && now > s.cur.start) s.cur.top = now;
        else if (val === 'hit' && s.cur && s.cur.top != null && now > s.cur.top) { s.cur.hit = now; s.marks.push(s.cur); s.cur = null; }
        else { env.toast('Step forward first – each mark comes after the one before'); return true; }
        env.render(); return true; }
      if (a === 'tvst') { s.open = s.open === +val ? null : +val; env.render(); return true; } // v334
      if (a === 'tvraw') { var X2 = sess(); if (!X2) return true; shareCsv(rawCsv(X2, rawOf(X2, env.live ? env.live() : [])), 'Strokewise-tempo-raw-' + (X2.day || 'session') + '.csv'); return true; }
      if (a === 'tvundo') { if (s.cur) s.cur = null; else s.marks.pop(); env.render(); return true; }
      if (a === 'tvcsv') { var X = sess(); if (!X) return true; shareCsv(csv(X), 'Strokewise-tempo-' + (X.day || 'session') + '.csv'); return true; }
      return false;
    }
    function shareCsv(text, name) {
      try { var file = new File([text], name, { type: 'text/csv' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: name }).catch(function () {}); return; } } catch (e) {}
      var u = URL.createObjectURL(new Blob([text], { type: 'text/csv' })), el = document.createElement('a'); el.href = u; el.download = name; document.body.appendChild(el); el.click(); el.remove();
    }
    return { html: html, mount: mount, act: act };
  }

  var api = { PASS: PASS, match: match, summary: summary, csv: csv, ui: ui, rawOf: rawOf, joltInfo: joltInfo, rawCsv: rawCsv, strokeSVG: strokeSVG };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TEMPOVAL = api;
})(this);

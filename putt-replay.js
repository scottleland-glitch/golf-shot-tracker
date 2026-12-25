// v378 (Scott) Putt replay: one tap on Round stats plays every putt of the round, hole by hole. Whole green with the pin where it was set
// (the middle when it wasn't), the first putt rolls, then the picture zooms in on the hole for the rest. The green tilts and the ball curves
// with the read that was entered. The app saves which way a putt breaks, not how much, so the size of the curve and the tilt are a picture.
// build() turns a round into plain numbers, timeline() into seconds, draw() paints any moment – so pause, skip and tests are all "go to second t".
(function (root) {
  'use strict';
  var RX = 39, RY = 48, PX = 21, PY = 28.5; // the template green and pin spots of dispersion.js, in feet
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function pinXY(SG, pin) { var r = 1, c = 1; SG.PIN_GRID.forEach(function (row, i) { var j = row.indexOf(pin); if (j >= 0) { r = i; c = j; } }); return [(c - 1) * PX, (1 - r) * PY]; }

  // ---------- a round → the holes and putts to play (x to the right, y to the back of the green, feet) ----------
  function build(rd, SG, bl) {
    var S = SG.summarize(rd, bl), out = [];
    (S.holes || []).forEach(function (a, hi) {
      var h = rd.holes[hi]; if (!a || !a.done || a.off || !a.shots) return;
      var P = a.shots.filter(function (s) { return s.start && s.start.lie === 'green' && !s.layup; }), no = hi + 1 + (rd.back ? 9 : 0);
      var H = { hi: hi, no: no, par: num(h.par), strokes: a.strokes, pin: SG.normPin(h.pin), pinName: SG.normPin(h.pin) ? SG.PIN_NAME[SG.normPin(h.pin)] : '', putts: [], sg: 0, scale: 1 };
      H.hole = pinXY(SG, h.pin);
      if (P.length) {
        var prev = a.shots[a.shots.indexOf(P[0]) - 1], a0 = prev && prev.ang != null ? prev.ang : prev && prev.dir && SG.DIR_ANGLE[prev.dir] != null ? SG.DIR_ANGLE[prev.dir] : 270;
        var cur = polar(H.hole, num(P[0].start.dist), a0);
        P.forEach(function (s, k) {
          var made = s.end.lie === 'holed', rd2 = String(s.rd || '').split('-'), ft = num(s.start.dist), left = made ? 0 : s.end.lie === 'green' ? num(s.end.dist) : num(s.end.dist) * 3, dir = made ? '' : String(s.dir || '');
          var to = Math.atan2(H.hole[1] - cur[1], H.hole[0] - cur[0]) * 180 / Math.PI, end = made ? H.hole.slice() : polar(H.hole, left, dir && s.ang != null ? s.ang : to - 90);
          var p = { n: k + 1, of: P.length, ft: ft, made: made, left: left, dir: dir, slope: rd2[0] || '', brk: rd2[1] || '', sg: num(s.sg), a: cur, b: end };
          p.path = path(p, H.hole); H.putts.push(p); H.sg += p.sg; cur = end;
        });
        // a long putt from the edge with a tucked pin: the green grows until every ball lies on it
        var need = 1; H.putts.forEach(function (p) { [p.a, p.b].forEach(function (q) { need = Math.max(need, Math.hypot(q[0] / (RX - 3), q[1] / (RY - 3))); }); }); H.scale = Math.min(2.2, need);
      }
      H.tilt = tiltOf(H); out.push(H);
    });
    return { holes: out, putts: out.reduce(function (t, h) { return t + h.putts.length; }, 0) };
  }
  function polar(c, r, deg) { var a = deg * Math.PI / 180; return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]; }
  // the ball's line: straight from a to b, bowed out to the high side for a breaking putt; a miss never rolls over the cup
  function path(p, hole) {
    var dx = p.b[0] - p.a[0], dy = p.b[1] - p.a[1], L = Math.hypot(dx, dy) || 0.01, u = [dx / L, dy / L], r = [u[1], -u[0]]; // r = the player's right
    var bow = p.brk === 'l' ? 1 : p.brk === 'r' ? -1 : 0, B = bow * Math.min(4.5, p.ft * 0.085) * (p.slope === 'down' ? 1.25 : p.slope === 'up' ? 0.8 : 1), N = 48, pts = [], i, s, lat;
    var hs = clamp(((hole[0] - p.a[0]) * u[0] + (hole[1] - p.a[1]) * u[1]) / L, 0, 1), side = (hole[0] - p.a[0]) * r[0] + (hole[1] - p.a[1]) * r[1], at = function (q) { return B * 4 * Math.pow(q, 0.95) * (1 - q); };
    var gap = at(hs) - side, bump = 0; if (!p.made && hs > 0.02 && hs < 0.995 && Math.abs(gap) < 0.42) bump = (gap < 0 || (gap === 0 && bow < 0) ? -1 : 1) * 0.42 - gap;
    for (i = 0; i <= N; i++) { s = i / N; lat = at(s) + (bump ? bump * (s < hs ? ease(s / (hs || 1)) : 1 - ease((s - hs) / (1 - hs))) : 0); pts.push([p.a[0] + u[0] * L * s + r[0] * lat, p.a[1] + u[1] * L * s + r[1] * lat]); }
    pts[N] = p.b.slice(); return pts;
  }
  // which way the green falls, from the first putt with a read (rise per foot, drawn stronger than life)
  function tiltOf(H) {
    var p = H.putts.filter(function (q) { return q.slope || q.brk; })[0]; if (!p) return [0, 0];
    var dx = H.hole[0] - p.a[0], dy = H.hole[1] - p.a[1], L = Math.hypot(dx, dy) || 1, u = [dx / L, dy / L], r = [u[1], -u[0]], up = p.slope === 'up' ? 0.1 : p.slope === 'down' ? -0.1 : 0, sd = p.brk === 'l' ? 0.09 : p.brk === 'r' ? -0.09 : 0;
    return [u[0] * up + r[0] * sd, u[1] * up + r[1] * sd]; // breaks left = the right side is the high side
  }
  function rollSecs(ft) { return clamp(0.5 + 0.24 * Math.sqrt(ft), 0.65, 2.1); }
  // ---------- seconds ----------
  function timeline(R) {
    var t = 0; R.holes.forEach(function (h) {
      h.t0 = t; if (!h.putts.length) { t += 1.3; h.t1 = t; return; }
      t += 0.65; h.putts.forEach(function (p, k) { p.t0 = t; t += rollSecs(p.ft); p.t1 = t; t += p.made ? 0.95 : k === 0 ? 0.6 : 0.35; });
      h.t1 = t; });
    R.total = t; return R;
  }
  function holeAt(R, t) { for (var i = 0; i < R.holes.length; i++) if (t < R.holes[i].t1) return i; return R.holes.length - 1; }
  // ---------- camera: { x, y, span } = the point in the middle and how many feet fit across ----------
  function camAt(h, t, asp) {
    var full = { x: 0, y: -2, span: Math.max(2 * RX * h.scale + 12, (2 * RY * h.scale * 0.8 + 16) / asp) }, p0 = h.putts[0]; if (!p0) return full;
    var mid = function (p) { return { x: (p.a[0] + h.hole[0]) / 2, y: (p.a[1] + h.hole[1]) / 2 }; }, wide = Math.abs(p0.a[0] - h.hole[0]) + 7, tall = Math.abs(p0.a[1] - h.hole[1]) * 0.8 + 9, f = mid(p0); f.span = clamp(Math.max(wide, tall / asp) * 1.35, 13, full.span);
    var k = ease((t - (h.t0 + 0.4)) / 0.9), c = mix(full, f, k);
    for (var i = 0; i < h.putts.length; i++) { var p = h.putts[i], nx = h.putts[i + 1]; if (!nx) break;
      var z = mid(nx); z.span = clamp(Math.max(Math.abs(nx.a[0] - h.hole[0]), Math.abs(nx.a[1] - h.hole[1]) * 0.8 / asp) * 2 + 4.5, 7, f.span);
      c = mix(c, z, ease((t - (p.t1 - 0.12)) / 0.62)); }
    return c;
  }
  function mix(a, b, k) { return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, span: Math.exp(Math.log(a.span) + (Math.log(b.span) - Math.log(a.span)) * k) }; }
  function ballAt(p, t) { // [x, y, how far along 0..1]; friction slows it to a stop, a made putt still has some pace at the cup
    var q = clamp((t - p.t0) / (p.t1 - p.t0), 0, 1), v = p.made ? 0.8 : 1, s = (1 - Math.pow(1 - q * v, 2)) / (1 - Math.pow(1 - v, 2)), n = p.path.length - 1, i = Math.min(n - 1, Math.floor(s * n)), f = s * n - i, A = p.path[i], B = p.path[i + 1];
    return [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, s];
  }
  // ---------- picture ----------
  function draw(ctx, W, H, R, t) {
    var hi = holeAt(R, t), h = R.holes[hi], cam = camAt(h, t, H / W), ph = 0.92 /* ~53° above the green */, D = cam.span * 2.1, F = W / cam.span * D, cs = Math.cos(ph), sn = Math.sin(ph), k = ease((t - h.t0) / 0.6), gx = h.tilt[0] * k, gy = h.tilt[1] * k;
    var z = function (x, y) { return gx * (x - h.hole[0]) + gy * (y - h.hole[1]); }, cz = z(cam.x, cam.y);
    var P = function (x, y, up) { var X = x - cam.x, Y = y - cam.y, Z = z(x, y) - cz + (up || 0), d = Math.max(D * 0.15, D + Y * cs - Z * sn), q = F / d; return [W / 2 + X * q, H * 0.5 - (Y * sn + Z * cs) * q, q]; };
    var rx = RX * h.scale, ry = RY * h.scale, oval = function (g, up) { ctx.beginPath(); for (var i = 0; i <= 72; i++) { var a = i / 72 * Math.PI * 2, q = P(Math.cos(a) * (rx + g), Math.sin(a) * (ry + g), up); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); } ctx.closePath(); };
    ctx.fillStyle = '#16301d'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#0d2013'; oval(5, -3.2); ctx.fill(); // the side of the green complex: shows the tilt
    ctx.fillStyle = '#2c6236'; oval(5); ctx.fill(); ctx.fillStyle = '#4a9a50'; oval(0); ctx.fill(); ctx.save(); oval(0); ctx.clip();
    var quad = function (x0, x1) { ctx.beginPath(); [[x0, -ry], [x0, ry], [x1, ry], [x1, -ry]].forEach(function (q, i) { q = P(q[0], q[1]); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }); ctx.fill(); };
    ctx.fillStyle = 'rgba(255,255,255,.055)'; for (var x = -Math.ceil(rx / 12) * 12; x < rx; x += 12) quad(x, x + 6);
    var g = Math.hypot(gx, gy); if (g > 0.002) { var c = [cam.x, cam.y], far = cam.span * 0.8, a = P(c[0] - gx / g * far, c[1] - gy / g * far), b = P(c[0] + gx / g * far, c[1] + gy / g * far), G = ctx.createLinearGradient(a[0], a[1], b[0], b[1]), m = Math.min(1, g / 0.1); G.addColorStop(0, 'rgba(0,20,8,' + 0.34 * m + ')'); G.addColorStop(0.5, 'rgba(0,0,0,0)'); G.addColorStop(1, 'rgba(255,255,210,' + 0.2 * m + ')'); ctx.fillStyle = G; ctx.fillRect(0, 0, W, H); }
    var pf = W / cam.span, grid = function (st, al) { if (al <= 0.01) return; ctx.strokeStyle = 'rgba(255,255,255,' + al + ')'; ctx.lineWidth = 1; ctx.beginPath(); var R0 = Math.min(Math.max(rx, ry), cam.span * 1.4), ax = Math.ceil((cam.x - R0 - h.hole[0]) / st), ay = Math.ceil((cam.y - R0 - h.hole[1]) / st), i, q;
      for (i = ax; i * st + h.hole[0] < cam.x + R0; i++) { q = P(i * st + h.hole[0], cam.y - R0); ctx.moveTo(q[0], q[1]); q = P(i * st + h.hole[0], cam.y + R0); ctx.lineTo(q[0], q[1]); }
      for (i = ay; i * st + h.hole[1] < cam.y + R0; i++) { q = P(cam.x - R0, i * st + h.hole[1]); ctx.moveTo(q[0], q[1]); q = P(cam.x + R0, i * st + h.hole[1]); ctx.lineTo(q[0], q[1]); } ctx.stroke(); };
    grid(6, 0.13); grid(1, clamp((pf - 16) / 26, 0, 1) * 0.12);
    // small arrows drifting downhill
    if (g > 0.002) { var st = cam.span / 6.5, dn = [-gx / g, -gy / g], dr = (t * 0.35) % 1; ctx.strokeStyle = 'rgba(255,255,255,.34)'; ctx.lineWidth = 1.6; ctx.lineCap = ctx.lineJoin = 'round';
      for (var i = -5; i <= 5; i++) for (var j = -6; j <= 6; j++) { var al = Math.sin(Math.PI * dr), ox = cam.x + (i + (j & 1) * 0.5) * st + dn[0] * (dr - 0.5) * st * 0.7, oy = cam.y + j * st + dn[1] * (dr - 0.5) * st * 0.7, e = st * 0.1, tip = P(ox + dn[0] * e, oy + dn[1] * e), l = P(ox - dn[0] * e - dn[1] * e, oy - dn[1] * e + dn[0] * e), r = P(ox - dn[0] * e + dn[1] * e, oy - dn[1] * e - dn[0] * e); ctx.globalAlpha = al * m; ctx.beginPath(); ctx.moveTo(l[0], l[1]); ctx.lineTo(tip[0], tip[1]); ctx.lineTo(r[0], r[1]); ctx.stroke(); } ctx.globalAlpha = 1; }
    ctx.restore();
    // cup
    var cp = P(h.hole[0], h.hole[1]), cr = Math.max(0.177 * cp[2], 4.4); ctx.fillStyle = 'rgba(255,255,255,.75)'; oval2(ctx, cp[0], cp[1], cr + 1.3, sn); ctx.fillStyle = '#0a0f0b'; oval2(ctx, cp[0], cp[1], cr, sn);
    // the lines so far, then the ball
    var ball = null, drop = 0; h.putts.forEach(function (p, n) { if (t < p.t0 && n) return; var q = ballAt(p, t), L = p.path.length - 1, upto = q[2] * L, done = t >= p.t1; ball = q;
      if (q[2] > 0) { ctx.beginPath(); var s0 = P(p.a[0], p.a[1]); ctx.moveTo(s0[0], s0[1]); for (var i = 1; i <= Math.floor(upto); i++) { var w = P(p.path[i][0], p.path[i][1]); ctx.lineTo(w[0], w[1]); } var e = P(q[0], q[1]); ctx.lineTo(e[0], e[1]); ctx.lineCap = 'round'; ctx.lineWidth = 3.2; ctx.strokeStyle = done && p.made ? '#c9f7d6' : 'rgba(255,255,255,' + (done ? 0.5 : 0.85) + ')'; ctx.stroke(); }
      if (done && p.made) drop = clamp((t - p.t1) / 0.22, 0, 1); });
    // flag: up while the ball is away, out of the way in the close-up
    var fa = clamp(1 - (pf - 14) / 16, 0, 1); if (fa > 0.02) { var tp = P(h.hole[0], h.hole[1], Math.min(11, 62 / cp[2] / cs)), fh = clamp(cp[1] - tp[1], 20, 60); ctx.globalAlpha = fa; ctx.strokeStyle = '#f4f4ee'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cp[0], cp[1]); ctx.lineTo(cp[0], cp[1] - fh); ctx.stroke(); ctx.fillStyle = '#e4473a'; ctx.beginPath(); ctx.moveTo(cp[0] + 1, cp[1] - fh); ctx.lineTo(cp[0] + 19, cp[1] - fh + 6.5); ctx.lineTo(cp[0] + 1, cp[1] - fh + 13); ctx.fill(); ctx.globalAlpha = 1; }
    if (ball && drop < 1) { var bp = P(ball[0], ball[1]), br = Math.max(0.07 * bp[2], 4.6) * (1 - drop * 0.75); ctx.fillStyle = 'rgba(0,0,0,.32)'; oval2(ctx, bp[0] + br * 0.35, bp[1] + br * 0.3, br, 0.7); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(bp[0], bp[1] - br * 0.55 * (1 - drop), br, 0, 7); ctx.fill(); }
    if (drop > 0) { var last = h.putts[h.putts.length - 1], rg = clamp((t - last.t1) / 0.6, 0, 1); ctx.strokeStyle = 'rgba(160,240,185,' + (1 - rg) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(cp[0], cp[1], cr + 26 * rg, (cr + 26 * rg) * sn, 0, 0, 7); ctx.stroke(); }
    // a quick dip to dark between holes
    var dip = Math.max(hi ? 1 - (t - h.t0) / 0.2 : 0, hi < R.holes.length - 1 ? 1 - (h.t1 - t) / 0.16 : 0); if (dip > 0) { ctx.fillStyle = 'rgba(12,20,15,' + clamp(dip, 0, 1) + ')'; ctx.fillRect(0, 0, W, H); }
    return hi;
  }
  function oval2(ctx, x, y, r, k) { ctx.beginPath(); ctx.ellipse(x, y, r, r * k, 0, 0, 7); ctx.fill(); }

  // ---------- words ----------
  function readSay(p) { return [{ up: 'uphill', flat: 'flat', down: 'downhill' }[p.slope], { l: 'breaks left', r: 'breaks right', s: 'straight' }[p.brk]].filter(Boolean).join(', '); }
  function dirSay(d) { return d.replace(/^(long|short)(left|right)$/, '$1 $2'); }
  function capAt(h, t) { // [small line, big line, class]
    if (!h.putts.length) return ['', 'No putts – holed from off the green', 'ok'];
    var p = h.putts[0]; h.putts.forEach(function (q, k) { var nxt = h.putts[k - 1]; if (k && t >= nxt.t1 + 0.42) p = q; });
    var top = 'Putt ' + p.n + ' of ' + p.of + (readSay(p) ? ' · ' + readSay(p) : ''); if (t < p.t1) return [top, p.ft + ' ft', ''];
    return p.made ? [top, 'Holed from ' + p.ft + ' ft', 'ok'] : [top, 'Missed, ' + p.left + ' ft ' + (p.dir ? dirSay(p.dir) : 'to go'), 'miss'];
  }
  function sums(R) { var o = { putts: R.putts, one: 0, three: 0, feet: 0, sg: 0, best: null }; R.holes.forEach(function (h) { if (h.putts.length === 1) o.one++; if (h.putts.length >= 3) o.three++; h.putts.forEach(function (p) { o.sg += p.sg; if (p.made) { o.feet += p.ft; if (!o.best || p.ft > o.best.ft) o.best = { ft: p.ft, no: h.no }; } }); }); return o; }

  // ---------- the player ----------
  var X = null;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function close() { if (!X) return; var x = X; X = null; cancelAnimationFrame(x.raf); window.removeEventListener('popstate', close); window.removeEventListener('resize', x.size); document.removeEventListener('visibilitychange', x.vis); x.W = 0; x.cv.width = x.cv.height = 0; /* hand the picture's memory back now */ x.el.remove(); document.body.classList.remove('noscroll'); if (x.back && x.back.focus && document.contains(x.back)) x.back.focus(); }
  function open(rd, SG, bl, opt) {
    close(); opt = opt || {}; var R = timeline(build(rd, SG, bl)); if (!R.putts) return false;
    var el = document.createElement('div'); el.id = 'puttrp'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Putt replay');
    el.innerHTML = '<div class="ppr-top"><div><b id="pprhole"></b><span id="pprsub"></span></div><button type="button" id="pprx" aria-label="Close">✕</button></div>' +
      '<div class="ppr-stage"><canvas id="pprc" aria-hidden="true"></canvas><div class="ppr-cap" id="pprcap" aria-live="off"><small></small><b></b></div><button type="button" id="pprtap" aria-label="Pause or play"></button><div class="ppr-pause" id="pprpause" hidden>▶</div><div class="ppr-end" id="pprend" hidden></div></div>' +
      '<div class="ppr-pips" id="pprpips">' + R.holes.map(function (h, i) { return '<button type="button" data-i="' + i + '" aria-label="Hole ' + h.no + '"><small>' + h.no + '</small><b></b></button>'; }).join('') + '</div>' +
      '<div class="ppr-ctl"><button type="button" id="pprprev" aria-label="Previous hole">‹</button><button type="button" id="pprplay">Pause</button><button type="button" id="pprnext" aria-label="Next hole">›</button><button type="button" id="pprspd" aria-label="Speed">1×</button></div>';
    document.body.appendChild(el); document.body.classList.add('noscroll');
    var $ = function (id) { return el.querySelector('#' + id); }, cv = $('pprc'), ctx = cv.getContext('2d');
    var x = X = { el: el, cv: cv, R: R, t: 0, on: true, spd: 1, last: 0, raf: 0, hi: -1, back: opt.from || null, W: 0, H: 0 };
    x.size = function () { var b = cv.parentNode.getBoundingClientRect(), d = Math.min(3, window.devicePixelRatio || 1); x.W = b.width; x.H = b.height; cv.width = Math.round(b.width * d); cv.height = Math.round(b.height * d); ctx.setTransform(d, 0, 0, d, 0, 0); paint(); };
    x.vis = function () { if (document.hidden) set(false); };
    var pips = [].slice.call(el.querySelectorAll('.ppr-pips button'));
    function paint() {
      if (!x.W) return; var end = x.t >= R.total, hi = draw(ctx, x.W, x.H, R, Math.min(x.t, R.total - 0.2)), h = R.holes[hi], c = capAt(h, x.t);
      if (hi !== x.hi) { x.hi = hi; $('pprhole').textContent = 'Hole ' + h.no; $('pprsub').textContent = 'Par ' + h.par + (h.pinName ? ' · Pin ' + h.pinName.toLowerCase() : ''); }
      var cap = $('pprcap'); if (cap.dataset.k !== c.join('|')) { cap.dataset.k = c.join('|'); cap.className = 'ppr-cap ' + c[2]; cap.children[0].textContent = c[0]; cap.children[1].textContent = c[1]; }
      pips.forEach(function (b, i) { var q = R.holes[i], n = q.putts.length, shut = x.t >= (n ? q.putts[n - 1].t1 : q.t0 + 0.4); b.className = (i === hi && !end ? 'on ' : '') + (shut ? (n <= 1 ? 'one' : n >= 3 ? 'three' : 'two') : ''); b.children[1].textContent = shut ? n : ''; });
      var E = $('pprend'); if (end && E.hidden) { E.innerHTML = endHTML(R, rd); E.hidden = false; } else if (!end && !E.hidden) E.hidden = true; cap.hidden = end;
      $('pprplay').textContent = end ? 'Play again' : x.on ? 'Pause' : 'Play'; $('pprpause').hidden = x.on || end;
    }
    function set(on) { x.on = on; x.last = 0; paint(); if (on) { cancelAnimationFrame(x.raf); x.raf = requestAnimationFrame(step); } }
    function step(ts) { if (X !== x || !x.on) return; if (x.last) x.t += Math.min(0.1, (ts - x.last) / 1000) * x.spd; x.last = ts; if (x.t >= R.total) { x.t = R.total; x.on = false; } paint(); if (x.on) x.raf = requestAnimationFrame(step); }
    function go(i, stay) { x.t = R.holes[clamp(i, 0, R.holes.length - 1)].t0 + 0.001; set(stay ? x.on : true); }
    function toggle() { if (x.t >= R.total) { x.t = 0; set(true); } else set(!x.on); }
    x.seek = function (t) { set(false); x.t = t; paint(); };
    $('pprx').onclick = close; $('pprtap').onclick = toggle; $('pprplay').onclick = toggle;
    $('pprnext').onclick = function () { if (x.hi >= R.holes.length - 1) { x.t = R.total; x.on = false; paint(); } else go(x.hi + 1, true); };
    $('pprprev').onclick = function () { go(x.t >= R.total ? x.hi : x.t - R.holes[x.hi].t0 > 1.2 ? x.hi : x.hi - 1, x.t < R.total); };
    $('pprspd').onclick = function () { x.spd = x.spd === 1 ? 2 : 1; this.textContent = x.spd + '×'; };
    pips.forEach(function (b, i) { b.onclick = function () { go(i); }; });
    window.addEventListener('popstate', close); window.addEventListener('resize', x.size); document.addEventListener('visibilitychange', x.vis);
    x.size(); $('pprplay').focus({ preventScroll: true }); set(true); return true;
  }
  function endHTML(R, rd) {
    var s = sums(R), sg = (s.sg >= 0.05 ? '+' : s.sg <= -0.05 ? '−' : '') + Math.abs(s.sg).toFixed(1), T = function (v, l, c) { return '<div><b' + (c ? ' class="' + c + '"' : '') + '>' + v + '</b><small>' + l + '</small></div>'; };
    return '<h3>' + s.putts + ' putts</h3><p>' + esc(rd.course || 'Round') + '</p><div class="ppr-sum">' + T(sg, 'Strokes gained putting', s.sg >= 0.05 ? 'ok' : s.sg <= -0.05 ? 'miss' : '') + T(s.one, '1-putts') + T(s.three, '3-putts') + T(s.best ? s.best.ft + ' ft' : '–', s.best ? 'Longest made, hole ' + s.best.no : 'Longest made') + '</div><p class="ppr-note">The curve and tilt follow the read you entered. How much it broke is a picture, not a measurement.</p>';
  }
  var api = { build: build, timeline: timeline, draw: draw, camAt: camAt, ballAt: ballAt, capAt: capAt, sums: sums, open: open, close: close, current: function () { return X; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PUTTRP = api;
})(typeof self !== 'undefined' ? self : this);

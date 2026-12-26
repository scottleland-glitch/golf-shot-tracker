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
          settle(p, H.hole); end = p.b; H.putts.push(p); H.sg += p.sg; cur = end;
        });
        // a long putt from the edge with a tucked pin: the green grows until every ball lies on it
        var need = 1; H.putts.forEach(function (p) { [p.a, p.b].forEach(function (q) { need = Math.max(need, Math.hypot(q[0] / (RX - 3), q[1] / (RY - 3))); }); }); H.scale = Math.min(2.2, need);
      }
      H.tilt = tiltOf(H, H.putts.filter(isRead)[0]); H.tilt2 = H.putts[1] && isRead(H.putts[1]) ? tiltOf(H, H.putts[1]) : H.tilt; out.push(H); // the close-up tilts with the second putt's own read
    });
    return { holes: out, putts: out.reduce(function (t, h) { return t + h.putts.length; }, 0) };
  }
  function polar(c, r, deg) { var a = deg * Math.PI / 180; return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]; }
  // v380 (Scott: "too much curve"): how far it breaks, in feet, for an ordinary slope. It grows with the length much faster than one-to-one:
  // about 1 inch from 4 ft, 6 from 10 ft, 22 from 20 ft; a tap-in is straight.
  function breakFt(ft, slope) { return Math.min(5, 0.0085 * Math.pow(ft, 1.8)) * (slope === 'down' ? 1.3 : slope === 'up' ? 0.75 : 1); }
  // the ball's line from a to b, played out to the high side for a breaking putt: it holds its line, then most of the break comes in the last third
  function path(p) {
    var dx = p.b[0] - p.a[0], dy = p.b[1] - p.a[1], L = Math.hypot(dx, dy) || 0.01, r = [dy / L, -dx / L] /* the player's right */, K = (p.brk === 'l' ? 1 : p.brk === 'r' ? -1 : 0) * breakFt(p.ft, p.slope), N = 48, pts = [], i, q, lat;
    for (i = 0; i <= N; i++) { q = i / N; lat = K * (q - q * q * q); pts.push([p.a[0] + dx * q + r[0] * lat, p.a[1] + dy * q + r[1] * lat]); }
    pts[N] = p.b.slice(); return pts;
  }
  function nearest(pts, c) { var m = Infinity; for (var i = 1; i < pts.length; i++) { var a = pts[i - 1], x = pts[i][0] - a[0], y = pts[i][1] - a[1], k = clamp(((c[0] - a[0]) * x + (c[1] - a[1]) * y) / (x * x + y * y || 1), 0, 1); m = Math.min(m, Math.hypot(a[0] + x * k - c[0], a[1] + y * k - c[1])); } return m; }
  // a miss can't roll over the cup. The line isn't bent round it: the finish moves a few degrees around the hole, so a straight putt stays straight and slides by the edge
  function settle(p, hole) {
    var b = p.b, x = b[0] - hole[0], y = b[1] - hole[1]; p.path = path(p); if (p.made) return;
    for (var d = 0; d <= 60; d++) for (var sg = 1; sg >= -1; sg -= 2) { var w = sg * (p.brk === 'l' ? 1 : -1) * d * Math.PI / 180; p.b = [hole[0] + x * Math.cos(w) - y * Math.sin(w), hole[1] + x * Math.sin(w) + y * Math.cos(w)]; p.path = path(p); if (nearest(p.path, hole) >= Math.min(0.27, p.left * 0.99)) return; }
  }
  function isRead(q) { return !!(q.slope || q.brk); }
  // which way the green falls for a putt's read (rise per foot, drawn stronger than life)
  function tiltOf(H, p) {
    if (!p) return [0, 0];
    var dx = H.hole[0] - p.a[0], dy = H.hole[1] - p.a[1], L = Math.hypot(dx, dy) || 1, u = [dx / L, dy / L], r = [u[1], -u[0]], up = p.slope === 'up' ? 0.1 : p.slope === 'down' ? -0.1 : 0, sd = p.brk === 'l' ? 0.09 : p.brk === 'r' ? -0.09 : 0;
    return [u[0] * up + r[0] * sd, u[1] * up + r[1] * sd]; // breaks left = the right side is the high side
  }
  var HOLD = 0.6, ZOOM = 0.85; // v379 (Scott): nothing moves but the ball until the first putt stops; then one zoom in
  function rollSecs(ft) { return clamp(0.5 + 0.24 * Math.sqrt(ft), 0.65, 2.1); }
  // ---------- seconds ----------
  function timeline(R) {
    var t = 0; R.holes.forEach(function (h) {
      h.t0 = t; if (!h.putts.length) { t += 1.3; h.t1 = t; return; }
      h.z0 = h.z1 = Infinity; t += 0.8; h.putts.forEach(function (p, k) { p.c0 = k ? t - 0.3 : h.t0; p.t0 = t; t += rollSecs(p.ft); p.t1 = t; if (p.made) t += 1; else if (k) t += 0.95; else { h.z0 = t + HOLD; h.z1 = h.z0 + ZOOM; t = h.z1 + 0.4; } });
      h.t1 = t; });
    R.total = t; return R;
  }
  function holeAt(R, t) { for (var i = 0; i < R.holes.length; i++) if (t < R.holes[i].t1) return i; return R.holes.length - 1; }
  // ---------- camera: { x, y, span } = the point in the middle and how many feet fit across ----------
  // v379 (Scott: "the zoom is disorienting"): two still pictures a hole – the green for the first putt, then the hole for every putt that is left –
  // with one zoom between them. The hole itself glides in a straight line on the screen while it happens. A first putt inside 15 ft starts a bit closer.
  function views(h, asp) {
    if (h.vw && h.vw.asp === asp) return h.vw;
    var full = { x: 0, y: -2, span: Math.max(2 * RX * h.scale + 12, (2 * RY * h.scale * 0.8 + 16) / asp) }, p0 = h.putts[0], A = full, B = null;
    if (p0) { var k = clamp(p0.ft / 15, 0.55, 1), mx = full.span * (1 - k) / 2, my = mx * asp / 0.8; A = { x: clamp((p0.a[0] + h.hole[0]) / 2, -mx, mx), y: clamp((p0.a[1] + h.hole[1]) / 2, -my - 2, my - 2), span: full.span * k };
      if (h.putts.length > 1) { var x0 = h.hole[0], x1 = x0, y0 = h.hole[1], y1 = y0; h.putts.slice(1).forEach(function (p) { p.path.forEach(function (q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }); });
        B = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, span: clamp(Math.max((x1 - x0) * 1.5 + 5, ((y1 - y0) * 0.8 * 1.5 + 5) / asp), 9, A.span) }; } }
    A.tilt = h.tilt; if (B) B.tilt = h.tilt2; return (h.vw = { asp: asp, A: A, B: B });
  }
  function camAt(h, t, asp) {
    var v = views(h, asp), k = v.B ? ease((t - h.z0) / (h.z1 - h.z0)) : 0; if (k <= 0) return v.A; if (k >= 1) return v.B;
    var s = Math.exp(Math.log(v.A.span) + (Math.log(v.B.span) - Math.log(v.A.span)) * k), on = function (c, i) { return (h.hole[i] - (i ? c.y : c.x)) / c.span; }, m = function (i) { var a = on(v.A, i); return a + (on(v.B, i) - a) * k; };
    return { x: h.hole[0] - m(0) * s, y: h.hole[1] - m(1) * s, span: s, tilt: [v.A.tilt[0] + (v.B.tilt[0] - v.A.tilt[0]) * k, v.A.tilt[1] + (v.B.tilt[1] - v.A.tilt[1]) * k] };
  }
  function ballAt(p, t) { // [x, y, how far along 0..1]; friction slows it to a stop, a made putt still has some pace at the cup
    var q = clamp((t - p.t0) / (p.t1 - p.t0), 0, 1), v = p.made ? 0.8 : 1, s = (1 - Math.pow(1 - q * v, 2)) / (1 - Math.pow(1 - v, 2)), n = p.path.length - 1, i = Math.min(n - 1, Math.floor(s * n)), f = s * n - i, A = p.path[i], B = p.path[i + 1];
    return [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, s];
  }
  // ---------- picture ----------
  function proj(h, cam, W, H) { // green (feet) → screen
    var ph = 0.92 /* ~53° above the green */, D = cam.span * 2.1, F = W / cam.span * D, cs = Math.cos(ph), sn = Math.sin(ph), gx = cam.tilt[0], gy = cam.tilt[1], z = function (x, y) { return gx * (x - h.hole[0]) + gy * (y - h.hole[1]); }, cz = z(cam.x, cam.y);
    var P = function (x, y, up) { var X = x - cam.x, Y = y - cam.y, Z = z(x, y) - cz + (up || 0), d = Math.max(D * 0.15, D + Y * cs - Z * sn), q = F / d; return [W / 2 + X * q, H * 0.5 - (Y * sn + Z * cs) * q, q]; }; P.cs = cs; P.sn = sn; return P;
  }
  // v380 (Scott): full strength while you read the green, quieter as a longer putt gets going, back for the last third, where it breaks most
  function calm(h, t) { var a = 1; h.putts.forEach(function (p) { if (p.ft >= 8 && t > p.t0 && t < p.t1) { var s = ballAt(p, t)[2]; a = 1 - 0.55 * ease(s / 0.2) * (1 - ease((s - 0.5) / 0.2)); } }); return a; }
  function draw(ctx, W, H, R, t, still) { // still = the phone's Reduce Motion: the drops are there but don't run
    var hi = holeAt(R, t), h = R.holes[hi], cam = camAt(h, t, H / W), P = proj(h, cam, W, H), cs = P.cs, sn = P.sn, gx = cam.tilt[0], gy = cam.tilt[1];
    var rx = RX * h.scale, ry = RY * h.scale, oval = function (g, up) { ctx.beginPath(); for (var i = 0; i <= 72; i++) { var a = i / 72 * Math.PI * 2, q = P(Math.cos(a) * (rx + g), Math.sin(a) * (ry + g), up); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); } ctx.closePath(); };
    ctx.fillStyle = '#16301d'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#0d2013'; oval(5, -3.2); ctx.fill(); // the side of the green complex: shows the tilt
    ctx.fillStyle = '#2c6236'; oval(5); ctx.fill(); ctx.fillStyle = '#4a9a50'; oval(0); ctx.fill(); ctx.save(); oval(0); ctx.clip();
    var quad = function (x0, x1) { ctx.beginPath(); [[x0, -ry], [x0, ry], [x1, ry], [x1, -ry]].forEach(function (q, i) { q = P(q[0], q[1]); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }); ctx.fill(); };
    ctx.fillStyle = 'rgba(255,255,255,.055)'; for (var x = -Math.ceil(rx / 12) * 12; x < rx; x += 12) quad(x, x + 6);
    var g = Math.hypot(gx, gy); if (g > 0.002) { var c = [cam.x, cam.y], far = cam.span * 0.8, a = P(c[0] - gx / g * far, c[1] - gy / g * far), b = P(c[0] + gx / g * far, c[1] + gy / g * far), G = ctx.createLinearGradient(a[0], a[1], b[0], b[1]), m = Math.min(1, g / 0.1); G.addColorStop(0, 'rgba(0,20,8,' + 0.34 * m + ')'); G.addColorStop(0.5, 'rgba(0,0,0,0)'); G.addColorStop(1, 'rgba(255,255,210,' + 0.2 * m + ')'); ctx.fillStyle = G; ctx.fillRect(0, 0, W, H); }
    var pf = W / cam.span, grid = function (st, al) { if (al <= 0.01) return; ctx.strokeStyle = 'rgba(255,255,255,' + al + ')'; ctx.lineWidth = 1; ctx.beginPath(); var R0 = Math.min(Math.max(rx, ry), cam.span * 2.4), ax = Math.ceil((cam.x - R0 - h.hole[0]) / st), ay = Math.ceil((cam.y - R0 - h.hole[1]) / st), i, q;
      for (i = ax; i * st + h.hole[0] < cam.x + R0; i++) { q = P(i * st + h.hole[0], cam.y - R0); ctx.moveTo(q[0], q[1]); q = P(i * st + h.hole[0], cam.y + R0); ctx.lineTo(q[0], q[1]); }
      for (i = ay; i * st + h.hole[1] < cam.y + R0; i++) { q = P(cam.x - R0, i * st + h.hole[1]); ctx.moveTo(q[0], q[1]); q = P(cam.x + R0, i * st + h.hole[1]); ctx.lineTo(q[0], q[1]); } ctx.stroke(); };
    grid(6, 0.13); grid(1, clamp((pf - 16) / 26, 0, 1) * 0.12);
    // v380 (Scott): drops running downhill, like water down glass – heavy at the head, thinning to nothing at the tail
    var vw = views(h, H / W), zk = clamp((t - h.z0) / (h.z1 - h.z0), 0, 1), av = zk > 0.5 ? vw.B : vw.A, aa = !vw.B || !(zk > 0) ? 1 : clamp(Math.abs(zk - 0.5) * 4 - 1, 0, 1); // the drops fade away for the zoom
    if (g > 0.002 && aa > 0) drops(ctx, P, av, H / W, [-gx / g, -gy / g], still ? 0 : t, hi, m * aa * calm(h, t), clamp(W / 390, 1, 1.75));
    ctx.restore();
    // cup
    var cp = P(h.hole[0], h.hole[1]), cr = Math.max(0.177 * cp[2], 4.4); ctx.fillStyle = 'rgba(255,255,255,.75)'; oval2(ctx, cp[0], cp[1], cr + 1.3, sn); ctx.fillStyle = '#0a0f0b'; oval2(ctx, cp[0], cp[1], cr, sn);
    // the lines so far, then the ball
    var ball = null, drop = 0; h.putts.forEach(function (p, n) { if (t < p.t0 && n) return; var q = ballAt(p, t), L = p.path.length - 1, upto = q[2] * L, done = t >= p.t1; ball = q;
      if (q[2] > 0) { ctx.beginPath(); var s0 = P(p.a[0], p.a[1]); ctx.moveTo(s0[0], s0[1]); for (var i = 1; i <= Math.floor(upto); i++) { var w = P(p.path[i][0], p.path[i][1]); ctx.lineTo(w[0], w[1]); } var e = P(q[0], q[1]); ctx.lineTo(e[0], e[1]); ctx.lineCap = 'round'; ctx.lineWidth = 3.2; ctx.strokeStyle = done && p.made ? '#c9f7d6' : 'rgba(255,255,255,' + (done ? 0.5 : 0.85) + ')'; ctx.stroke(); }
      if (done && p.made) drop = clamp((t - p.t1) / 0.22, 0, 1); });
    // flag: up while the ball is away, out of the way in the close-up
    var fa = clamp((cam.span * Math.min(1, H / W) - 13) / 9, 0, 1); if (fa > 0.02) { var tp = P(h.hole[0], h.hole[1], Math.min(11, 62 / cp[2] / cs)), fh = clamp(cp[1] - tp[1], 20, 60); ctx.globalAlpha = fa; ctx.strokeStyle = '#f4f4ee'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cp[0], cp[1]); ctx.lineTo(cp[0], cp[1] - fh); ctx.stroke(); ctx.fillStyle = '#e4473a'; ctx.beginPath(); ctx.moveTo(cp[0] + 1, cp[1] - fh); ctx.lineTo(cp[0] + 19, cp[1] - fh + 6.5); ctx.lineTo(cp[0] + 1, cp[1] - fh + 13); ctx.fill(); ctx.globalAlpha = 1; }
    if (ball && drop < 1) { var bp = P(ball[0], ball[1]), br = Math.max(0.07 * bp[2], 4.6) * (1 - drop * 0.75); ctx.fillStyle = 'rgba(0,0,0,.32)'; oval2(ctx, bp[0] + br * 0.35, bp[1] + br * 0.3, br, 0.7); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(bp[0], bp[1] - br * 0.55 * (1 - drop), br, 0, 7); ctx.fill(); }
    if (drop > 0) { var last = h.putts[h.putts.length - 1], rg = clamp((t - last.t1) / 0.6, 0, 1); ctx.strokeStyle = 'rgba(160,240,185,' + (1 - rg) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(cp[0], cp[1], cr + 26 * rg, (cr + 26 * rg) * sn, 0, 0, 7); ctx.stroke(); }
    // a quick dip to dark between holes
    var dip = Math.max(hi ? 1 - (t - h.t0) / 0.2 : 0, hi < R.holes.length - 1 ? 1 - (h.t1 - t) / 0.16 : 0); if (dip > 0) { ctx.fillStyle = 'rgba(12,20,15,' + clamp(dip, 0, 1) + ')'; ctx.fillRect(0, 0, W, H); }
    return hi;
  }
  function hash(a, b, c) { var q = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return q - Math.floor(q); }
  // One drop per loose grid square. It starts, runs, hangs for a moment, runs on and fades, then a new one starts somewhere else in the square.
  // Everything comes from t alone, so pausing and skipping show the same picture every time.
  function drops(ctx, P, v, asp, dn, t, seed, alpha, head) {
    var st = v.span / 6, nx = 5, ny = Math.ceil(Math.max(4, asp * 6 / 0.8 / 2 + 1)), sd = [-dn[1], dn[0]], N = 16, i, j, k;
    ctx.fillStyle = '#fff';
    for (i = -nx; i <= nx; i++) for (j = -ny; j <= ny * 2; j++) {
      var id = i * 31 + j * 7 + seed * 101, T = 4.3 + 2.2 * hash(id, 1, 0), c = t / T + hash(id, 2, 0), n = Math.floor(c), u = c - n, r1 = hash(id, n, 3), r2 = hash(id, n, 4), f = hash(id, n, 5) * 6.283, run = st * (1.7 + 0.7 * hash(id, n, 6));
      var s = run * (u + 0.05 * (Math.sin(u * 12.566 + f) - Math.sin(f))), len = Math.min(Math.max(s, 0), st * (0.95 + 0.5 * r1)), al = Math.min(1, u / 0.15, (1 - u) / 0.28) * alpha * (0.5 + 0.22 * r2); if (len < st * 0.04 || al < 0.02) continue;
      var bx = v.x + (i + r1 - 0.5) * st - dn[0] * run / 2, by = v.y + (j + r2 - 0.5) * st - dn[1] * run / 2, w = head * (0.75 + 0.45 * r2), C = [];
      for (k = 0; k <= N; k++) { var q = s - len * (1 - k / N), z = st * 0.022 * (Math.sin(q / st * 2.6 + f) + 0.3 * Math.sin(q / st * 6 + 2 * f)); C.push(P(bx + dn[0] * q + sd[0] * z, by + dn[1] * q + sd[1] * z)); }
      var A = [], B = [], h = C[N], a0 = 0; for (k = 0; k <= N; k++) { var a = C[Math.max(0, k - 1)], b = C[Math.min(N, k + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, wd = w * (0.1 + 0.9 * Math.pow(k / N, 1.25)) * (k ? 1 : 0); A.push([C[k][0] - dy / d * wd, C[k][1] + dx / d * wd]); B.push([C[k][0] + dy / d * wd, C[k][1] - dx / d * wd]); a0 = Math.atan2(dy, dx); }
      var G = ctx.createLinearGradient(C[0][0], C[0][1], h[0], h[1]); G.addColorStop(0, 'rgba(255,255,255,0)'); G.addColorStop(0.55, 'rgba(255,255,255,.45)'); G.addColorStop(1, 'rgba(255,255,255,1)');
      ctx.globalAlpha = al; ctx.fillStyle = G; ctx.beginPath(); ctx.moveTo(C[0][0], C[0][1]); for (k = 1; k <= N; k++) ctx.lineTo(A[k][0], A[k][1]); ctx.arc(h[0], h[1], w, a0 + Math.PI / 2, a0 - Math.PI / 2, true); for (k = N; k > 0; k--) ctx.lineTo(B[k][0], B[k][1]); ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function oval2(ctx, x, y, r, k) { ctx.beginPath(); ctx.ellipse(x, y, r, r * k, 0, 0, 7); ctx.fill(); }

  // ---------- words ----------
  function readSay(p) { return [{ up: 'uphill', flat: 'flat', down: 'downhill' }[p.slope], { l: 'breaks left', r: 'breaks right', s: 'straight' }[p.brk]].filter(Boolean).join(', '); }
  function dirSay(d) { return d.replace(/^(long|short)(left|right)$/, '$1 $2'); }
  function capAt(h, t) { // [small line, big line, class]; the box shows the read under the distance
    if (!h.putts.length) return ['', 'No putts – holed from off the green', 'ok'];
    var p = h.putts[putNow(h, t)], top = p.n + ' of ' + p.of, r = readSay(p); if (t < p.t1) return [top, p.ft + ' ft', '', r];
    return p.made ? [top, 'Holed ' + p.ft + ' ft', 'ok', r] : [top, p.left + ' ft ' + (p.dir ? dirSay(p.dir) : 'to go'), 'miss', r];
  }
  // v379 (Scott): the box sits next to the putt, tied to it by a thin line. One spot per putt, so it never moves while the ball rolls.
  function putNow(h, t) { var i = 0; h.putts.forEach(function (q, k) { if (k && t >= (k === 1 ? (h.z0 + h.z1) / 2 : q.c0)) i = k; }); return i; }
  function capAlpha(h, t) { return t > h.z0 && t < h.z1 ? Math.max(clamp(1 - (t - h.z0) / 0.18, 0, 1), clamp((t - h.z1 + 0.12) / 0.12, 0, 1)) : 1; }
  function spot(h, i, W, H, bw, bh) { // where the box goes: near the middle of the line, never on a line, the hole or the flag
    var v = views(h, H / W), cam = i && v.B ? v.B : v.A, P = proj(h, cam, W, H), O = [], p = h.putts[i], cup = P(h.hole[0], h.hole[1]), an = p ? P(p.path[24][0], p.path[24][1]) : cup, best = null, x, y, j;
    h.putts.slice(0, i + 1).forEach(function (q) { for (j = 0; j <= 48; j += 2) O.push(P(q.path[j][0], q.path[j][1])); }); for (j = 0; j <= 60; j += 15) O.push([cup[0], cup[1] - (i ? 0 : j)], [cup[0] + 18, cup[1] - (i ? 0 : j)]);
    for (x = 8; x <= W - bw - 8; x += 8) for (y = 8; y <= H - bh - 8; y += 8) {
      var dx = Math.max(x - an[0], 0, an[0] - x - bw), dy = Math.max(y - an[1], 0, an[1] - y - bh), d = Math.hypot(dx, dy), c = Math.abs(d - 30) + Math.abs(x + bw / 2 - an[0]) * 0.04 + Math.abs(y + bh / 2 - an[1]) * 0.04;
      for (j = 0; j < O.length; j++) if (O[j][0] > x - 14 && O[j][0] < x + bw + 14 && O[j][1] > y - 14 && O[j][1] < y + bh + 14) c += 60; if (!best || c < best.c) best = { c: c, x: x, y: y }; }
    return best || { x: 8, y: 8 };
  }
  function leader(ctx, h, i, t, W, H, b, al) { // from the edge of the box to the ball, then to the middle of the line once the ball is past it
    if (al <= 0) return; var P = proj(h, camAt(h, t, H / W), W, H), p = h.putts[i], q = p ? ballAt(p, t) : null, e = !p ? P(h.hole[0], h.hole[1]) : q[2] < 0.5 ? P(q[0], q[1]) : P(p.path[24][0], p.path[24][1]), sx = clamp(e[0], b.x + 10, b.x + b.w - 10), sy = clamp(e[1], b.y + 8, b.y + b.h - 8); if (e[0] < b.x) sx = b.x; else if (e[0] > b.x + b.w) sx = b.x + b.w; else sy = e[1] < b.y ? b.y : b.y + b.h;
    ctx.globalAlpha = al; ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 0.8; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(e[0], e[1]); ctx.stroke(); if (!q || q[2] >= 0.5) { ctx.fillStyle = '#2c6236'; ctx.lineWidth = 1.1; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(e[0], e[1], 2.4, 0, 7); ctx.fill(); ctx.stroke(); } ctx.globalAlpha = 1;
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
      '<div class="ppr-stage"><canvas id="pprc" aria-hidden="true"></canvas><div class="ppr-cap" id="pprcap" aria-live="off"><small></small><b></b><i></i></div><button type="button" id="pprtap" aria-label="Pause or play"></button><div class="ppr-pause" id="pprpause" hidden>▶</div><div class="ppr-end" id="pprend" hidden></div></div>' +
      '<div class="ppr-pips" id="pprpips">' + R.holes.map(function (h, i) { return '<button type="button" data-i="' + i + '" aria-label="Hole ' + h.no + '"><small>' + h.no + '</small><b></b></button>'; }).join('') + '</div>' +
      '<div class="ppr-ctl"><button type="button" id="pprprev" aria-label="Previous hole">‹</button><button type="button" id="pprplay">Pause</button><button type="button" id="pprnext" aria-label="Next hole">›</button><button type="button" id="pprspd" aria-label="Speed">1×</button></div>';
    document.body.appendChild(el); document.body.classList.add('noscroll');
    var $ = function (id) { return el.querySelector('#' + id); }, cv = $('pprc'), ctx = cv.getContext('2d');
    var x = X = { el: el, cv: cv, R: R, still: !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches), t: 0, on: true, spd: 1, last: 0, raf: 0, hi: -1, back: opt.from || null, W: 0, H: 0 };
    x.size = function () { var b = cv.parentNode.getBoundingClientRect(), d = Math.min(3, window.devicePixelRatio || 1); x.W = b.width; x.H = b.height; cv.width = Math.round(b.width * d); cv.height = Math.round(b.height * d); ctx.setTransform(d, 0, 0, d, 0, 0); paint(); };
    x.vis = function () { if (document.hidden) set(false); };
    var pips = [].slice.call(el.querySelectorAll('.ppr-pips button'));
    function paint() {
      if (!x.W) return; var end = x.t >= R.total, hi = draw(ctx, x.W, x.H, R, Math.min(x.t, R.total - 0.2), x.still), h = R.holes[hi], c = capAt(h, x.t);
      if (hi !== x.hi) { x.hi = hi; $('pprhole').textContent = 'Hole ' + h.no; $('pprsub').textContent = 'Par ' + h.par + (h.pinName ? ' · Pin ' + h.pinName.toLowerCase() : ''); }
      var cap = $('pprcap'); if (cap.dataset.k !== c.join('|')) { cap.dataset.k = c.join('|'); cap.className = 'ppr-cap ' + c[2]; cap.children[0].textContent = c[0]; cap.children[1].textContent = c[1]; cap.children[2].textContent = c[3] || ''; cap.children[2].hidden = !c[3]; }
      if (!end) { // place it once per putt (and again if the screen turns)
        var pi = h.putts.length ? putNow(h, x.t) : 0, key = [hi, pi, x.W, x.H].join('|'), al = capAlpha(h, x.t); if (x.bk !== key) { x.bk = key; cap.style.minWidth = ''; var w0 = 0, was = cap.children[1].textContent, pp = h.putts[pi]; (pp ? [capAt(h, pp.t0)[1], capAt(h, pp.t1)[1]] : [was]).forEach(function (s) { cap.children[1].textContent = s; w0 = Math.max(w0, cap.offsetWidth); }); cap.children[1].textContent = was; cap.style.minWidth = w0 + 'px'; var s = spot(h, pi, x.W, x.H, w0, cap.offsetHeight); x.box = { x: s.x, y: s.y, w: w0, h: cap.offsetHeight }; cap.style.left = s.x + 'px'; cap.style.top = s.y + 'px'; }
        cap.style.opacity = al; leader(ctx, h, pi, x.t, x.W, x.H, x.box, al); }
      pips.forEach(function (b, i) { var q = R.holes[i], n = q.putts.length, shut = x.t >= (n ? q.putts[n - 1].t1 : q.t0 + 0.4); b.className = (i === hi && !end ? 'on ' : '') + (shut ? (n <= 1 ? 'one' : n >= 3 ? 'three' : 'two') : ''); b.children[1].textContent = shut ? n : ''; });
      var E = $('pprend'); if (end && E.hidden) { E.innerHTML = endHTML(R, rd, opt.who); E.hidden = false; } else if (!end && !E.hidden) E.hidden = true; cap.hidden = end;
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
  function endHTML(R, rd, who) {
    var s = sums(R), sg = (s.sg >= 0.05 ? '+' : s.sg <= -0.05 ? '−' : '') + Math.abs(s.sg).toFixed(1), T = function (v, l, c) { return '<div><b' + (c ? ' class="' + c + '"' : '') + '>' + v + '</b><small>' + l + '</small></div>'; };
    return '<h3>' + s.putts + ' putts</h3><p>' + esc(rd.course || 'Round') + '</p><div class="ppr-sum">' + T(sg, 'Strokes gained putting', s.sg >= 0.05 ? 'ok' : s.sg <= -0.05 ? 'miss' : '') + T(s.one, '1-putts') + T(s.three, '3-putts') + T(s.best ? s.best.ft + ' ft' : '–', s.best ? 'Longest made, hole ' + s.best.no : 'Longest made') + '</div><p class="ppr-note">The curve and tilt follow the read ' + (who || 'you') + ' entered. How much it broke is a picture, not a measurement.</p>';
  }
  var api = { build: build, timeline: timeline, draw: draw, camAt: camAt, ballAt: ballAt, calm: calm, capAt: capAt, putNow: putNow, spot: spot, proj: proj, views: views, sums: sums, open: open, close: close, current: function () { return X; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PUTTRP = api;
})(typeof self !== 'undefined' ? self : this);

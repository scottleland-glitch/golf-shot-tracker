/* drillart.js – v281 (Scott): one picture per drill. A top-down frame of the green / fringe / rough / sand with the balls, tees, hole,
 * circles, towels and the path of the shot, and a few short labels. The words (setup, how, goal) go under the picture in the app.
 * DRILLART.svg(id) → an <svg> string (320 × 200), or '' for an unknown drill. Pure: no DOM (tested in node: tests/drillart.test.js).
 *
 * A drill is a list of steps: [op, …args]
 *   bg      'putt' | 'chip' | 'bunker' | 'long' (the ground)       hole x y           ball x y           tee x y
 *   ring    x y r [label]  (a dashed circle round a target)          roll [x,y,…] [o]   (a putt / run along the ground; 3 points = through the middle one)
 *   air     x1 y1 x2 y2 h  (a shot in the air: dashed arc, h = height)  towel x y w h     zone x y w h [label]   line x1 y1 x2 y2 [label]
 *   lbl     x y text [anchor]   num x y n (a numbered ball)   slope x y deg (chevrons: downhill this way)   bag x y   eye x y   patch x y kind   plug x y
 */
(function (root) {
  'use strict';
  var C = { green: '#4f9a5a', green2: '#5aa865', fringe: '#3c7f47', rough: '#2f6a38', rough2: '#28602f', sand: '#e7d6a6', sand2: '#d8c38c', ink: '#10261a',
    ball: '#ffffff', tee: '#ffd34d', flag: '#e0412f', ring: '#ffffff', path: '#ffffff', air: '#fff6c7', towel: '#4fa3e0', zone: 'rgba(255,214,77,.35)', lbl: '#ffffff' };
  function n(v) { return Math.round(v * 10) / 10; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function text(x, y, t, a, size) { return '<text x="' + n(x) + '" y="' + n(y) + '" text-anchor="' + (a || 'middle') + '" font-size="' + (size || 11) + '" font-weight="700" fill="' + C.lbl + '" stroke="' + C.ink + '" stroke-width="3" paint-order="stroke" stroke-linejoin="round">' + esc(t) + '</text>'; }
  function arrowHead(x, y, ang, col) { var a = 0.45, L = 8; return '<path d="M' + n(x) + ' ' + n(y) + 'L' + n(x - L * Math.cos(ang - a)) + ' ' + n(y - L * Math.sin(ang - a)) + 'M' + n(x) + ' ' + n(y) + 'L' + n(x - L * Math.cos(ang + a)) + ' ' + n(y - L * Math.sin(ang + a)) + '" stroke="' + col + '" stroke-width="2.2" fill="none" stroke-linecap="round"/>'; }
  var BG = {
    putt: function () { return '<rect x="0" y="0" width="320" height="200" fill="' + C.fringe + '"/><rect x="6" y="6" width="308" height="188" rx="22" fill="' + C.green + '"/>' + mow(); },
    chip: function () { return '<rect x="0" y="0" width="320" height="200" fill="' + C.rough + '"/>' + tufts(8, 8, 70, 190) + '<path d="M84 -4 C70 60 70 140 84 204 L324 204 L324 -4 Z" fill="' + C.fringe + '"/><path d="M98 -4 C84 60 84 140 98 204 L324 204 L324 -4 Z" fill="' + C.green + '"/>'; },
    long: function () { return '<rect x="0" y="0" width="320" height="200" fill="' + C.rough + '"/>' + tufts(8, 8, 120, 190) + '<path d="M150 -4 C134 60 134 140 150 204 L324 204 L324 -4 Z" fill="' + C.fringe + '"/><path d="M164 -4 C148 60 148 140 164 204 L324 204 L324 -4 Z" fill="' + C.green + '"/>'; },
    around: function () { return '<rect x="0" y="0" width="320" height="200" fill="' + C.rough + '"/>' + tufts(4, 4, 320, 200) + '<ellipse cx="160" cy="100" rx="118" ry="74" fill="' + C.fringe + '"/><ellipse cx="160" cy="100" rx="108" ry="65" fill="' + C.green + '"/>'; },
    bunker: function () { return '<rect x="0" y="0" width="320" height="200" fill="' + C.green + '"/><path d="M-4 96 C60 70 150 86 190 120 C222 148 214 204 214 204 L-4 204 Z" fill="' + C.fringe + '"/><path d="M-4 108 C56 84 140 98 176 128 C204 152 198 204 198 204 L-4 204 Z" fill="' + C.sand + '"/><path d="M-4 108 C56 84 140 98 176 128" stroke="' + C.sand2 + '" stroke-width="5" fill="none"/>'; }
  };
  var uid = 0;
  function mow() { var id = 'drg' + (++uid), o = ''; for (var i = 0; i < 5; i++) o += '<rect x="6" y="' + (6 + i * 47) + '" width="308" height="23" fill="' + C.green2 + '" opacity=".35"/>';
    return '<clipPath id="' + id + '"><rect x="6" y="6" width="308" height="188" rx="22"/></clipPath><g clip-path="url(#' + id + ')">' + o + '</g>'; }
  function tufts(x0, y0, x1, y1) { var o = '', s = 7; for (var x = x0; x < x1; x += 22) for (var y = y0; y < y1; y += 20) { var dx = ((x * 7 + y * 3) % 9) - 4; o += '<path d="M' + (x + dx) + ' ' + (y + s) + 'l3 -' + s + 'l3 ' + s + '" stroke="' + C.rough2 + '" stroke-width="2" fill="none"/>'; } return o; }
  var OPS = {
    hole: function (x, y) { return '<circle cx="' + x + '" cy="' + y + '" r="5.5" fill="#0b1a10"/><path d="M' + x + ' ' + y + 'V' + (y - 30) + '" stroke="#f4f4f4" stroke-width="2"/><path d="M' + x + ' ' + (y - 30) + 'l16 5 l-16 5z" fill="' + C.flag + '"/>'; },
    ball: function (x, y) { return '<circle cx="' + x + '" cy="' + y + '" r="5" fill="' + C.ball + '" stroke="#9aa59e" stroke-width="1"/>'; },
    num: function (x, y, k) { return OPS.ball(x, y) + text(x, y - 8, String(k), 'middle', 9.5); },
    tee: function (x, y) { return '<circle cx="' + x + '" cy="' + y + '" r="3.6" fill="' + C.tee + '" stroke="#6b5a12" stroke-width="1"/>'; },
    ring: function (x, y, r, l) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="rgba(255,255,255,.12)" stroke="' + C.ring + '" stroke-width="1.8" stroke-dasharray="5 4"/>' + (l ? text(x, y + r + 13, l) : ''); },
    roll: function (P, o) { o = o || {}; var d, last = [P[P.length - 2], P[P.length - 1]], prev;
      if (P.length === 6) { var cx = 2 * P[2] - (P[0] + P[4]) / 2, cy = 2 * P[3] - (P[1] + P[5]) / 2; d = 'M' + P[0] + ' ' + P[1] + 'Q' + n(cx) + ' ' + n(cy) + ' ' + P[4] + ' ' + P[5]; prev = [cx, cy]; }
      else { d = 'M' + P[0] + ' ' + P[1] + 'L' + P[2] + ' ' + P[3]; prev = [P[0], P[1]]; }
      var col = o.col || C.path, ang = Math.atan2(last[1] - prev[1], last[0] - prev[0]);
      return '<path d="' + d + '" stroke="' + col + '" stroke-width="2.2" fill="none"' + (o.dash ? ' stroke-dasharray="' + o.dash + '"' : '') + ' stroke-linecap="round" opacity="' + (o.op || 0.95) + '"/>' + (o.noArrow ? '' : arrowHead(last[0], last[1], ang, col)); },
    air: function (x1, y1, x2, y2, h) { var cx = (x1 + x2) / 2, cy = Math.min(y1, y2) - h, ang = Math.atan2(y2 - cy, x2 - cx);
      return '<path d="M' + x1 + ' ' + y1 + 'Q' + n(cx) + ' ' + n(cy) + ' ' + x2 + ' ' + y2 + '" stroke="' + C.air + '" stroke-width="2.2" fill="none" stroke-dasharray="6 4" stroke-linecap="round"/>' + arrowHead(x2, y2, ang, C.air) +
        '<ellipse cx="' + x2 + '" cy="' + y2 + '" rx="5" ry="2.5" fill="none" stroke="' + C.air + '" stroke-width="1.5"/>'; },
    towel: function (x, y, w, h) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="3" fill="' + C.towel + '" stroke="#e8f4fc" stroke-width="1.5"/><path d="M' + (x + 3) + ' ' + (y + 4) + 'h' + (w - 6) + 'M' + (x + 3) + ' ' + (y + h - 4) + 'h' + (w - 6) + '" stroke="#e8f4fc" stroke-width="1" opacity=".7"/>'; },
    zone: function (x, y, w, h, l) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="6" fill="' + C.zone + '" stroke="' + C.tee + '" stroke-width="1.2" stroke-dasharray="4 3"/>' + (l ? text(x + w / 2, y - 6, l) : ''); },
    line: function (x1, y1, x2, y2, l) { return '<path d="M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2 + '" stroke="#7a5a1e" stroke-width="3" stroke-linecap="round"/>' + (l ? text(x1, y1 - 8, l) : ''); },
    lbl: function (x, y, t, a) { return text(x, y, t, a); },
    mark: function (x1, y1, x2, y2, l) { return '<path d="M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2 + '" stroke="#fff" stroke-width="2" stroke-dasharray="6 5" opacity=".85"/>' + (l ? text(x1, y1 - 8, l) : ''); },
    fringeband: function (x) { return '<rect x="' + x + '" y="0" width="' + (320 - x) + '" height="200" fill="' + C.fringe + '"/>' + text(x + (320 - x) / 2, 190, 'fringe', 'middle', 9.5); },
    slope: function (x, y, deg) { var a = deg * Math.PI / 180, o = ''; for (var i = 0; i < 3; i++) { var cx = x + Math.cos(a) * i * 9, cy = y + Math.sin(a) * i * 9; o += arrowHead(cx, cy, a, 'rgba(255,255,255,.75)'); } return o + text(x + Math.cos(a) * 9, y + Math.sin(a) * 9 + 16, 'slope', 'middle', 9); },
    bag: function (x, y) { return '<rect x="' + (x - 8) + '" y="' + (y - 18) + '" width="16" height="30" rx="5" fill="#2a2f3a" stroke="#dfe3ea" stroke-width="1.2"/><path d="M' + (x - 4) + ' ' + (y - 18) + 'l-2 -9 M' + x + ' ' + (y - 18) + 'v-11 M' + (x + 4) + ' ' + (y - 18) + 'l3 -8" stroke="#c9ced6" stroke-width="2" stroke-linecap="round"/>' + text(x, y + 25, 'bag', 'middle', 9.5); },
    eye: function (x, y) { return '<path d="M' + (x - 12) + ' ' + y + 'Q' + x + ' ' + (y + 10) + ' ' + (x + 12) + ' ' + y + '" stroke="#fff" stroke-width="2.2" fill="none"/>' +
      [-8, -3, 3, 8].map(function (d) { return '<path d="M' + (x + d) + ' ' + (y + 5) + 'l' + (d / 4) + ' 5" stroke="#fff" stroke-width="1.6"/>'; }).join('') + text(x, y - 8, 'eyes closed', 'middle', 9.5); },
    patch: function (x, y, kind) { var f = kind === 'tight' ? '#8aa35e' : kind === 'grain' ? '#3d7f48' : '#255a2d';
      var o = '<ellipse cx="' + x + '" cy="' + y + '" rx="22" ry="15" fill="' + f + '" opacity=".9"/>';
      if (kind === 'grain') for (var i = -2; i <= 2; i++) o += '<path d="M' + (x - 16) + ' ' + (y + i * 5) + 'h32" stroke="#2c6a37" stroke-width="1.4"/>';
      if (kind === 'rough') o += tufts(x - 18, y - 12, x + 18, y + 12);
      return o + text(x, y + 26, kind === 'tight' ? 'tight' : kind === 'grain' ? 'into grain' : 'sitting down', 'middle', 9); },
    sandpatch: function (x, y, w, h) { return '<rect x="' + (x - 3) + '" y="' + (y - 3) + '" width="' + (w + 6) + '" height="' + (h + 6) + '" rx="' + (h / 2 + 3) + '" fill="' + C.fringe + '"/><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + h / 2 + '" fill="' + C.sand + '"/>' + text(x + w / 2, y + h / 2 + 4, 'bunker', 'middle', 9.5); },
    plug: function (x, y) { return '<circle cx="' + x + '" cy="' + y + '" r="9" fill="' + C.sand2 + '"/><circle cx="' + x + '" cy="' + y + '" r="5" fill="' + C.ball + '" stroke="#9aa59e"/><path d="M' + (x - 5) + ' ' + (y + 1) + 'a5 5 0 0 0 10 0z" fill="' + C.sand + '"/>'; }
  };
  function ringOf(cx, cy, r, k) { var o = []; for (var i = 0; i < k; i++) { var a = -Math.PI / 2 + i * 2 * Math.PI / k; o.push([n(cx + r * Math.cos(a)), n(cy + r * Math.sin(a))]); } return o; }
  // ---- the 32 drills ----
  var ART = {
    // Putting
    gate: [['bg', 'putt'], ['hole', 268, 100], ['ball', 56, 100], ['tee', 96, 89], ['tee', 96, 111], ['roll', [62, 100, 260, 100]], ['lbl', 96, 80, 'gate'], ['lbl', 160, 128, '3–6 ft, on your start line'], ['lbl', 56, 122, 'ball']],
    clock: (function () { var o = [['bg', 'putt'], ['slope', 250, 40, 90], ['hole', 160, 108]]; o.push(['ring', 160, 104, 62]); ringOf(160, 104, 62, 8).forEach(function (p) { o.push(['ball', p[0], p[1]]); }); o.push(['lbl', 60, 190, '8 balls, same distance', 'start']); return o; })(),
    nine: [['bg', 'putt'], ['hole', 280, 104], ['tee', 216, 112], ['tee', 168, 112], ['tee', 120, 112], ['ball', 210, 100], ['ball', 216, 100], ['ball', 222, 100], ['ball', 162, 100], ['ball', 168, 100], ['ball', 174, 100], ['ball', 114, 100], ['ball', 120, 100], ['ball', 126, 100],
      ['lbl', 216, 132, 'near'], ['lbl', 120, 132, 'far'], ['lbl', 168, 162, '3 balls from each tee, near to far'], ['roll', [222, 100, 272, 104], { noArrow: false, op: 0.6 }]],
    apex: [['bg', 'putt'], ['slope', 150, 150, 90], ['ball', 48, 150], ['hole', 268, 140], ['tee', 160, 62], ['roll', [54, 146, 160, 66, 262, 138]], ['lbl', 160, 52, 'apex tee'], ['lbl', 160, 190, 'roll it just above the tee']],
    row: [['bg', 'putt'], ['hole', 250, 104], ['tee', 120, 116], ['ball', 120, 104], ['roll', [126, 104, 242, 104]], ['lbl', 120, 136, 'one spot'], ['lbl', 190, 70, '1, 2, 3 … in a row'], ['lbl', 190, 166, 'a miss starts again']],
    // Lag putting
    circle3: [['bg', 'putt'], ['hole', 262, 100], ['ring', 262, 100, 32, '3 ft'], ['ball', 34, 52], ['ball', 26, 100], ['ball', 40, 150], ['roll', [40, 54, 246, 88], { op: 0.7 }], ['roll', [32, 100, 250, 104], { op: 0.7 }], ['roll', [46, 148, 252, 120], { op: 0.7 }], ['lbl', 120, 186, '25–60 ft – change it every ball']],
    pastzone: [['bg', 'putt'], ['hole', 160, 100], ['zone', 176, 84, 48, 32], ['tee', 178, 124], ['tee', 224, 124], ['ball', 36, 100], ['roll', [42, 100, 198, 100]], ['lbl', 172, 142, '18 in'], ['lbl', 228, 142, '3 ft'], ['lbl', 200, 162, 'the zone'],
      ['lbl', 160, 40, 'long of the hole, short of the far tee']],
    fringe: [['bg', 'putt'], ['fringeband', 266], ['zone', 228, 30, 36, 140, '2 pts'], ['ball', 40, 100], ['roll', [46, 100, 244, 100]], ['lbl', 130, 186, 'stop close – don\'t touch the fringe']],
    lagladder: [['bg', 'putt'], ['hole', 272, 100], ['ring', 272, 100, 26], ['tee', 214, 120], ['tee', 162, 120], ['tee', 110, 120], ['tee', 58, 120], ['ball', 214, 106], ['ball', 162, 106], ['ball', 110, 106], ['ball', 58, 106],
      ['lbl', 214, 140, '20'], ['lbl', 162, 140, '30'], ['lbl', 110, 140, '40'], ['lbl', 58, 140, '50 ft'], ['roll', [64, 104, 256, 98], { op: 0.55 }], ['lbl', 160, 182, '2 balls from each tee']],
    nothree: [['bg', 'putt'], ['hole', 252, 84], ['ball', 40, 160], ['roll', [46, 156, 236, 98], { op: 0.85 }], ['ball', 236, 100], ['roll', [240, 96, 248, 88], { op: 0.9 }], ['lbl', 140, 112, '1'], ['lbl', 254, 118, '2'], ['lbl', 150, 186, '9 holes – two putts or fewer']],
    bigbreak: [['bg', 'putt'], ['slope', 160, 160, 90], ['ball', 40, 150], ['hole', 274, 150], ['ring', 274, 150, 26], ['roll', [46, 146, 160, 40, 268, 146]], ['lbl', 160, 30, 'start well above'], ['lbl', 274, 192, '3 ft']],
    // Speed control
    ladder: [['bg', 'putt'], ['mark', 70, 40, 70, 160, '6 ft'], ['mark', 290, 40, 290, 160, '30 ft'], ['ball', 26, 100], ['ball', 82, 100], ['ball', 116, 100], ['ball', 158, 100], ['ball', 206, 100],
      ['roll', [32, 100, 200, 100], { op: 0.5 }], ['lbl', 150, 74, 'each one past the last'], ['lbl', 160, 186, 'ends when one comes up short']],
    updown: [['bg', 'putt'], ['slope', 270, 40, 90], ['hole', 160, 100], ['ring', 160, 100, 30], ['lbl', 210, 104, '3 ft'], ['tee', 172, 26], ['tee', 172, 174], ['ball', 160, 26], ['ball', 160, 174], ['roll', [160, 32, 160, 88]], ['roll', [160, 168, 160, 112]],
      ['lbl', 92, 30, 'downhill'], ['lbl', 92, 178, 'uphill']],
    blind: [['bg', 'putt'], ['eye', 46, 70], ['ball', 46, 110], ['hole', 270, 104], ['ring', 270, 104, 28], ['roll', [52, 110, 250, 106]], ['lbl', 160, 160, 'say it before you look:'], ['lbl', 160, 178, 'short · long · good']],
    // Short chips
    towel: [['bg', 'chip'], ['ball', 40, 150], ['towel', 128, 98, 40, 26], ['air', 40, 146, 146, 112, 40], ['roll', [150, 110, 256, 78], { op: 0.8 }], ['hole', 262, 78], ['lbl', 148, 140, 'land here'], ['lbl', 40, 172, '10 yd']],
    chip3: [['bg', 'chip'], ['ball', 92, 100], ['ring', 158, 60, 16], ['ring', 214, 100, 16], ['ring', 272, 140, 16], ['tee', 158, 60], ['tee', 214, 100], ['tee', 272, 140],
      ['lbl', 158, 34, '10 ft'], ['lbl', 214, 74, '20 ft'], ['lbl', 272, 114, '30 ft'], ['roll', [98, 100, 200, 100], { op: 0.6 }], ['lbl', 92, 124, 'fringe']],
    onehand: [['bg', 'chip'], ['ball', 54, 140], ['air', 54, 136, 140, 112, 26], ['roll', [144, 110, 236, 82], { op: 0.8 }], ['hole', 244, 80], ['ring', 244, 80, 32, '6 ft'], ['lbl', 50, 50, 'one hand', 'start'], ['lbl', 50, 66, 'on the club', 'start']],
    badlies: [['bg', 'chip'], ['patch', 46, 44, 'tight'], ['patch', 46, 108, 'grain'], ['patch', 46, 168, 'rough'], ['ball', 46, 44], ['ball', 46, 108], ['ball', 46, 166], ['hole', 250, 104], ['ring', 250, 104, 32, 'close'],
      ['air', 52, 104, 170, 104, 24]],
    updown9: (function () { var o = [['bg', 'around'], ['hole', 160, 100]]; ringOf(160, 100, 1, 9).forEach(function (p, i) { var a = -Math.PI / 2 + i * 2 * Math.PI / 9; o.push(['num', n(160 + 134 * Math.cos(a)), n(Math.max(18, Math.min(190, 100 + 88 * Math.sin(a)))), i + 1]); }); o.push(['lbl', 160, 132, 'chip, then putt out']); return o; })(),
    // Long chips
    clubs3: [['bg', 'long'], ['ball', 36, 150], ['air', 36, 146, 214, 116, 90], ['air', 36, 146, 196, 116, 52], ['air', 36, 146, 178, 120, 24], ['hole', 262, 100], ['ring', 262, 100, 30, '6 ft'],
      ['lbl', 125, 36, 'SW'], ['lbl', 116, 76, 'PW'], ['lbl', 108, 106, '8i'], ['lbl', 36, 172, '25 yd']],
    carry: [['bg', 'long'], ['ball', 30, 150], ['towel', 98, 126, 30, 18], ['towel', 168, 104, 30, 18], ['towel', 238, 82, 30, 18], ['air', 30, 146, 113, 132, 30], ['air', 30, 146, 183, 110, 48], ['air', 30, 146, 253, 88, 64],
      ['lbl', 113, 162, '10 yd'], ['lbl', 183, 140, '15'], ['lbl', 253, 118, '20']],
    circle6: [['bg', 'long'], ['ball', 34, 40], ['ball', 60, 92], ['ball', 30, 140], ['ball', 82, 170], ['ball', 92, 40], ['hole', 256, 100], ['ring', 256, 100, 34, 'circle'], ['air', 60, 88, 238, 100, 40], ['lbl', 66, 196, '20–30 yd']],
    pastpin: [['bg', 'long'], ['ball', 40, 120], ['hole', 214, 100], ['zone', 220, 70, 46, 60, 'long'], ['air', 40, 116, 196, 104, 44], ['roll', [198, 104, 236, 100], { op: 0.9 }], ['lbl', 180, 160, 'short of the hole = a miss']],
    random: [['bg', 'long'], ['num', 40, 30, 1], ['num', 96, 66, 2], ['num', 28, 98, 3], ['num', 110, 128, 4], ['num', 50, 170, 5], ['hole', 258, 100], ['ring', 258, 100, 30, '6 ft'], ['lbl', 74, 196, 'a new spot every ball']],
    // Flop shots
    overbag: [['bg', 'chip'], ['ball', 40, 140], ['bag', 82, 128], ['air', 40, 136, 186, 104, 100], ['roll', [188, 102, 232, 92], { op: 0.85 }], ['hole', 238, 90], ['lbl', 120, 22, 'high and soft']],
    shortside: [['bg', 'chip'], ['ball', 60, 104], ['air', 60, 100, 116, 100, 60], ['roll', [118, 100, 140, 100], { op: 0.9 }], ['hole', 148, 100], ['ring', 148, 100, 30, '6 ft'], ['lbl', 240, 160, 'lots of green past it'], ['lbl', 60, 130, '5 yd off']],
    fluffy: [['bg', 'chip'], ['patch', 36, 150, 'rough'], ['ball', 36, 146], ['sandpatch', 70, 92, 60, 36], ['air', 36, 142, 180, 96, 96], ['roll', [182, 94, 214, 90], { op: 0.85 }], ['hole', 222, 88], ['lbl', 230, 160, 'keep the club moving']],
    // Bunker
    line: [['bg', 'bunker'], ['line', 96, 118, 96, 196, 'line'], ['ball', 116, 156], ['roll', [60, 156, 92, 156], { col: '#7a5a1e' }], ['lbl', 40, 190, 'enter here', 'start'], ['hole', 260, 56], ['air', 116, 152, 236, 64, 50]],
    bktowel: [['bg', 'bunker'], ['ball', 70, 160], ['towel', 168, 74, 36, 22], ['air', 70, 156, 186, 86, 70], ['roll', [190, 84, 254, 52], { op: 0.85 }], ['hole', 262, 50], ['lbl', 186, 112, '3 yd on'], ['lbl', 70, 186, 'splash the sand']],
    bkladder: [['bg', 'bunker'], ['ball', 70, 160], ['ring', 160, 66, 14], ['ring', 218, 52, 14], ['ring', 276, 38, 14], ['tee', 160, 66], ['tee', 218, 52], ['tee', 276, 38], ['air', 70, 156, 160, 70, 40], ['air', 70, 156, 276, 42, 62],
      ['lbl', 160, 94, '10 ft'], ['lbl', 218, 80, '20'], ['lbl', 276, 66, '30']],
    bklong: [['bg', 'bunker'], ['ball', 40, 170], ['air', 40, 166, 244, 66, 60], ['roll', [246, 66, 268, 58], { op: 0.85 }], ['hole', 276, 56], ['ring', 276, 56, 26], ['lbl', 150, 22, '20–30 yd, full finish']],
    egg: [['bg', 'bunker'], ['plug', 50, 164], ['ball', 110, 170], ['ball', 140, 148], ['lbl', 50, 188, 'plugged'], ['lbl', 140, 190, 'up / down slope'], ['air', 50, 160, 220, 70, 56], ['hole', 260, 56], ['lbl', 240, 110, 'on the green']]
  };
  function svg(id, opt) {
    var S = ART[id]; if (!S) return '';
    var o = '';
    S.forEach(function (st) { var op = st[0];
      if (op === 'bg') o = (BG[st[1]] || BG.putt)() + o;
      else if (op === 'roll') o += OPS.roll(st[1], st[2]);
      else if (OPS[op]) o += OPS[op].apply(null, st.slice(1)); });
    var label = (opt && opt.label) || 'How the drill is set up';
    return '<svg class="drart" viewBox="0 0 320 200" role="img" aria-label="' + esc(label) + '" xmlns="http://www.w3.org/2000/svg">' + o + '</svg>';
  }
  var api = { svg: svg, ids: function () { return Object.keys(ART); }, ART: ART };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DRILLART = api;
})(this);

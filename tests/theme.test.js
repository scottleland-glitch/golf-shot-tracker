// v314: dark.css is made from styles.css (tools/make-dark.js) and must be up to date; the colour rules keep text readable
const test = require('node:test'); const assert = require('assert'); const fs = require('fs'); const path = require('path');
const THEME = require('../theme.js'); const { build } = require('../tools/make-dark.js');
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
test('dark.css is up to date with styles.css (run: node tools/make-dark.js)', () => {
  assert.strictEqual(fs.readFileSync(path.join(__dirname, '..', 'dark.css'), 'utf8'), build());
});
test('white pages become warm charcoal, not black; black text becomes light; the brand green stays', () => {
  assert.strictEqual(THEME.mapValue('#fff', 'bg'), '#272623');
  assert.ok(lum(THEME.mapValue('#000', 'text')) > 0.7);
  assert.strictEqual(THEME.mapValue('#0b5d1e', 'bg'), '#0b5d1e');
  assert.match(THEME.mapValue('rgba(255,255,255,.7)', 'bg'), /^rgba\(39, 38, 35, 0\.7\)$/);
  assert.strictEqual(THEME.mapValue('linear-gradient(#fff, #eee)', 'bg'), 'linear-gradient(#272623, #2d2c29)');
});
test('text on the dark page stays readable (WCAG AA 4.5:1) for the app\'s usual text colours', () => {
  const bg = THEME.mapValue('#fff', 'bg');
  for (const c of ['#000', '#333', '#555', '#666', '#0b5d1e', '#b00020', '#0039a6', '#12862d']) assert.ok(contrast(THEME.mapValue(c, 'text'), bg) >= 4.5, c + ' → ' + THEME.mapValue(c, 'text'));
});
test('v350 (Scott): the black screens stay black in Dark – no smoky grey', () => {
  const css = build(), body = (sel) => { const i = css.indexOf('html.dark ' + sel + ' {'); assert.ok(i >= 0, sel); return css.slice(i, css.indexOf('}', i)); };
  ['.ptpage', '.sgspage', '.supage'].forEach((s) => assert.match(body(s), /background: #000;/, s));
  ['.ptarea', '.ptchip', '.ptbtn'].forEach((s) => assert.match(body(s), /background: #2c2c2e;/, s));
  ['.csback', '.sgtibg', '.suwel-fade'].forEach((s) => assert.ok(!/10[6-9], 10[4-7], (98|99)|#6e6b63/.test(css.slice(css.indexOf('dark body ' + s) < 0 ? css.indexOf('html.dark ' + s) : css.indexOf('dark body ' + s)).split('}')[0]), s + ' is not grey'));
  ['.ptpage', '.sgspage', '.supage', '.sgtintro', '.tlpage'].forEach((s) => assert.ok(fs.readFileSync(path.join(__dirname, '..', 'theme.js'), 'utf8').match(/var SKIP = '([^']*)'/)[1].includes(s), s + ' keeps its drawn colours'));
});

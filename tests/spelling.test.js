// v337 (Scott): American spelling – "practice" for the noun and the verb (practiced, practicing), never "practise", anywhere in the app.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
test('no "practise" anywhere in the app', () => {
  const root = path.join(__dirname, '..'), bad = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => { const p = path.join(d, e.name);
    if (e.isDirectory()) { if (!/^(node_modules|\.git|tests)$/.test(e.name)) walk(p); return; }
    if (/\.(js|html|css|swift|md)$/.test(e.name) && /practis/i.test(fs.readFileSync(p, 'utf8'))) bad.push(path.relative(root, p)); });
  walk(root); assert.deepStrictEqual(bad, []);
});

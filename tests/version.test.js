// v381: the version shown in the app (sg.js VERSION) must move with every update (sw.js CACHE). It sat at v372 through v380 because only the browser test checked it.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
test('the version shown in the app is the version being shipped', () => { const cache = /const CACHE = 'golf-sg-(v\d+)';/.exec(fs.readFileSync(path.join(__dirname, '../sw.js'), 'utf8'))[1]; assert.strictEqual(require('../sg.js').VERSION, cache); });

// v97 Send round / Add a round: one saved round as a small file or a text code (no accounts, no server).
// Payload: { pinhigh: 'round', v: 1, app, sent, round: <the round exactly as stored / as in the backup file> }.
// Text code: 'PINHIGH1:' + base64url( gzip(JSON) ) – or base64url(JSON) when the phone has no CompressionStream.
// The reader tells the two apart by the gzip magic bytes, so either kind of code reads on any phone that can gunzip.
(function (root) {
  var PREFIX = 'PINHIGH1:', TYPE = 'round', V = 1, LONG = 20000;
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function payload(r, now) { return { pinhigh: TYPE, v: V, app: 'golf-shot-tracker', sent: (now || new Date()).toISOString(), round: clone(r) }; }
  function slug(s) { return String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40); }
  function dayOf(iso) { var d = new Date(iso); if (isNaN(d)) return 'round'; return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function fileName(r) { var c = slug(r.course); return 'Strokewise-Round-' + dayOf(r.date) + (c ? '-' + c : '') + '.json'; }
  function fileText(r, now) { return JSON.stringify(payload(r, now)); }
  // ---- bytes <-> base64url
  function b64u(bytes) { var s = '', k = 0x8000; for (var i = 0; i < bytes.length; i += k) s += String.fromCharCode.apply(null, bytes.subarray(i, i + k)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64u(t) { t = t.replace(/-/g, '+').replace(/_/g, '/'); while (t.length % 4) t += '='; var s = atob(t), b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
  function canGzip(o) { return !(o && o.noGzip) && typeof CompressionStream === 'function' && typeof Response === 'function'; }
  function streamBytes(bytes, ts) { return new Response(new Blob([bytes]).stream().pipeThrough(ts)).arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
  function utf8(s) { return new TextEncoder().encode(s); }
  // encode(round) → Promise<'PINHIGH1:…'>; opts.noGzip forces the plain fallback
  function encode(r, opts) {
    var bytes = utf8(fileText(r, opts && opts.now));
    if (!canGzip(opts)) return Promise.resolve(PREFIX + b64u(bytes));
    return streamBytes(bytes, new CompressionStream('gzip')).then(function (z) { return PREFIX + b64u(z.length < bytes.length ? z : bytes); }, function () { return PREFIX + b64u(bytes); });
  }
  function findCode(text) { var m = /PINHIGH1:\s*([A-Za-z0-9_\-]+)/.exec(String(text || '')); return m ? m[1] : null; }
  function decodeCode(code, opts) {
    var b; try { b = unb64u(code); } catch (e) { return Promise.resolve({ error: 'That code is incomplete or damaged – ask for it to be sent again, or send the round as a file.' }); }
    var gz = b.length > 2 && b[0] === 0x1f && b[1] === 0x8b;
    var p = !gz ? Promise.resolve(b) : (typeof DecompressionStream === 'function' && !(opts && opts.noGzip)) ? streamBytes(b, new DecompressionStream('gzip'))
      : Promise.reject(new Error('nogz'));
    return p.then(function (x) { return check(new TextDecoder().decode(x)); }, function (e) {
      return { error: e && e.message === 'nogz' ? 'This phone can’t unpack that code – send the round as a file instead.' : 'That code is incomplete or damaged – ask for it to be sent again, or send the round as a file.' }; });
  }
  // check(text or object) → { round } | { error, backup? }
  function check(data) {
    if (typeof data === 'string') { try { data = JSON.parse(data); } catch (e) { return { error: 'That isn’t a Strokewise round (it could not be read).' }; } }
    if (data && !Array.isArray(data) && (data.kind === 'rounds-backup' || (Array.isArray(data.rounds) && !data.pinhigh)) || Array.isArray(data))
      return { backup: true, error: 'That’s a full backup file, not a single round. To bring a whole backup onto this phone use Settings → 📂 Restore from backup.' };
    if (!data || data.pinhigh !== TYPE) return { error: 'That isn’t a Strokewise round.' };
    if (data.v !== V) return { error: 'That round was sent from a newer version of Strokewise – update the app and try again.' };
    var r = data.round;
    if (!r || typeof r.id !== 'string' || !r.id || !Array.isArray(r.holes) || !r.holes.length || !r.holes.every(function (h) { return h && Array.isArray(h.rows); }))
      return { error: 'That round is damaged (its holes could not be read).' };
    return { round: r, sent: data.sent || '' };
  }
  // read(anything the person picked or pasted) → Promise<{ round } | { error }>
  function read(text, opts) {
    var s = String(text == null ? '' : text).trim();
    if (!s) return Promise.resolve({ error: 'Choose a file or paste a code first.' });
    var code = findCode(s); if (code) return decodeCode(code, opts);
    if (s.charAt(0) === '{' || s.charAt(0) === '[') return Promise.resolve(check(s));
    return Promise.resolve({ error: 'That isn’t a Strokewise round code – it should start with PINHIGH1:' });
  }
  function shotsKey(r) { return JSON.stringify((r.holes || []).map(function (h) { return [h.par, (h.rows || []).map(function (x) { return [x.loc || '', String(x.dist == null ? '' : x.dist), x.dir || '', !!x.pen]; })]; })); }
  // already there? same id, or same course + same start time + identical shots
  function findDup(rounds, r) {
    return (rounds || []).filter(function (x) { return x.id === r.id || (String(x.course || '') === String(r.course || '') && String(x.date || '') === String(r.date || '') && shotsKey(x) === shotsKey(r)); })[0] || null;
  }
  // the copy that goes into this phone's history: original id kept, player = this phone's player (none → unnamed = theirs)
  function prepare(r, player) { var o = clone(r); if (player) o.player = player; else delete o.player; delete o.movedFrom; return o; } // v99: the sender's "moved from" note isn't theirs
  // ---------- v303 Send a link: the round's code is kept under /sent/<random id> in the live-sharing database for 30 days ----------
  // The person taps the link (https://app.strokewise.app/?round=<id>) and gets the same "Add this round?" card – no file to save or upload.
  // The long random id is what keeps it private (same as live links); database.rules.json only lets a link be created, never changed,
  // and stops reading it after it expires. The receiving phone still re-stamps the player (prepare), so Scott's round becomes Quincy's.
  var LINK_DAYS = 30, LINK_PAGE = 'https://app.strokewise.app/', ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  function linkToken(c) {
    var g = typeof globalThis !== 'undefined' ? globalThis : root;
    c = c || (g.crypto && g.crypto.getRandomValues ? g.crypto : null) || (typeof require !== 'undefined' ? require('crypto').webcrypto : null);
    if (!c || !c.getRandomValues) throw new Error('No secure random numbers available');
    var out = '';
    while (out.length < 32) { var b = new Uint8Array(64); c.getRandomValues(b); for (var i = 0; i < b.length && out.length < 32; i++) if (b[i] < 248) out += ALPHA[b[i] % 62]; }
    return out;
  }
  function validLinkId(id) { return typeof id === 'string' && /^[A-Za-z0-9]{24,64}$/.test(id); }
  // any text that holds a round link (?round=… or strokewise://round?id=…) → its id, else null
  function linkIdIn(text) { var m = /(?:[?&]round=|strokewise:\/\/round\?id=)([A-Za-z0-9]+)/.exec(String(text || '')); return m && validLinkId(m[1]) ? m[1] : null; }
  function linkUrl(id, page) { return (page || LINK_PAGE) + '?round=' + id; }
  function appLink(id) { return 'strokewise://round?id=' + id; }
  function gfetch() { var g = typeof globalThis !== 'undefined' ? globalThis : root; return g.fetch ? g.fetch.bind(g) : null; }
  function sentUrl(base, id) { return String(base).replace(/\/+$/, '') + '/sent/' + encodeURIComponent(id) + '.json'; }
  // sendLink(round, { base, fetch, crypto, now, page, id }) – id: made beforehand (v304), so the share sheet can open on the tap itself → Promise<{ id, url, exp }>
  function sendLink(r, o) {
    o = o || {}; var F = o.fetch || gfetch(), now = o.now != null ? o.now : Date.now();
    if (!o.base || !F) return Promise.reject(new Error('Links aren’t switched on'));
    var id = validLinkId(o.id) ? o.id : linkToken(o.crypto), exp = now + LINK_DAYS * 864e5;
    return encode(r).then(function (code) {
      return F(sentUrl(o.base, id), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ c: code, at: now, exp: exp }), cache: 'no-store' });
    }).then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return { id: id, url: linkUrl(id, o.page), exp: exp }; });
  }
  // openLink(id, { base, fetch, now }) → Promise<{ round } | { error, gone? }>
  function openLink(id, o) {
    o = o || {}; var F = o.fetch || gfetch(), now = o.now != null ? o.now : Date.now();
    var gone = { gone: true, error: 'This round link has expired or isn’t valid. Ask for the round to be sent again.' };
    if (!validLinkId(id) || !o.base || !F) return Promise.resolve(gone);
    return F(sentUrl(o.base, id), { cache: 'no-store' }).then(function (res) {
      if (res.status === 401 || res.status === 403 || res.status === 404) return null;
      if (!res.ok) throw new Error('HTTP ' + res.status); return res.json();
    }).then(function (d) {
      if (!d || typeof d.c !== 'string' || !(d.exp > now)) return gone;
      return read(d.c, o);
    }, function () { return { error: 'Couldn’t open the round link – check your signal and try again.' }; });
  }
  var API = { PREFIX: PREFIX, LONG: LONG, payload: payload, fileName: fileName, fileText: fileText, encode: encode, read: read, check: check, findDup: findDup, prepare: prepare, b64u: b64u, unb64u: unb64u,
    LINK_DAYS: LINK_DAYS, linkToken: linkToken, validLinkId: validLinkId, linkIdIn: linkIdIn, linkUrl: linkUrl, appLink: appLink, sentUrl: sentUrl, sendLink: sendLink, openLink: openLink };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.SHARE = API;
})(this);

#!/usr/bin/env node
// v314: dark.css from styles.css – every rule with a colour gets an `html.dark` twin with the colour mapped (theme.js, mapValue).
// Run after changing styles.css:  node tools/make-dark.js     (tests/theme.test.js checks dark.css is up to date)
'use strict';
const fs = require('fs'), path = require('path');
const THEME = require('../theme.js');
const ROOT = path.join(__dirname, '..');
const RXC = /#[0-9a-fA-F]{3,8}\b|rgba?\(|\b(?:white|black)\b/;

function parse(css) { // → [{ sel, body } | { at, rules }] (comments dropped)
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let i = 0; const out = [];
  function block(end) {
    const list = [];
    while (i < css.length) {
      while (i < css.length && /\s/.test(css[i])) i++;
      if (i >= css.length || css[i] === '}') { i++; return list; }
      const b = css.indexOf('{', i); if (b < 0) { i = css.length; break; }
      const head = css.slice(i, b).trim(); i = b + 1;
      if (/^@(media|supports)/.test(head)) { list.push({ at: head, rules: block() }); continue; }
      if (/^@/.test(head)) { let d = 1; while (i < css.length && d) { if (css[i] === '{') d++; else if (css[i] === '}') d--; i++; } continue; } // @keyframes, @font-face: as they are
      const e = css.indexOf('}', i); list.push({ sel: head, body: css.slice(i, e) }); i = e + 1;
    }
    return list;
  }
  return block();
}
function decls(body) { // split on ; outside ( )
  const out = []; let d = 0, s = '';
  for (const ch of body) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ';' && !d) { out.push(s); s = ''; } else s += ch; }
  if (s.trim()) out.push(s); return out.map((x) => x.trim()).filter(Boolean);
}
function prefix(sel) {
  return sel.split(',').map((s) => { s = s.trim();
    if (/^:root\b/.test(s)) return 'html.dark' + s.slice(5);
    if (/^html\b/.test(s)) return 'html.dark' + s.slice(4);
    if (/^body\b/.test(s)) return 'html.dark body' + s.slice(4);
    return 'html.dark ' + s; }).join(', ');
}
const SELECTED = /\.(on|sel|active|selected|cur)\b|:checked|aria-(checked|pressed|selected)="?true/;
const ALREADY_DARK = /\.tlpage\b/; // v329: the Tempo practice live view is dark in both themes (made for a TV) – no dark twin
// v343 (Scott): the step-by-step shot entry is black in both themes – its rules get a dark twin with the SAME colours (so they still beat the dark twins of the general rules)
// v350 (Scott: smoky and not readable in Dark): so are the practice timer (.pt…), the short game test steps (.sgs…), the first-time setup and the subscription page (.supage, body.onsetup)
const SAME_DARK = new RegExp(['body\\.stepdark\\b', '\\.stepcard\\b', '\\.sthole\\b', '\\.stholecard\\b', '\\.pt(page|top|txt|sesl|eb|t|d|watch|clock|h|chips?|grid|area|row|foot|btn|ask|resume)(?![\\w-])',
  '\\.sgs(?!ec(?![\\w-]))[a-z]+(?![\\w-])', '\\.supage\\b', 'body\\.onsetup\\b',
  // the welcome and test intro photos, watch pictures, black buttons, full-screen pictures, and the dimming behind sheets (grey made it hazy)
  '\\.su(wel|ring|build)[a-z-]*', '\\.sgti(ntro|bg|top|brand|skip|slides?|eye|big|panel|lbl|steps|chart|read|tag|foot|next|dots?)(?![\\w-])', '\\.stresume\\b', '\\.wm(ock|btn|grid|score)(?![\\w-])', '\\.acctapple\\b', '\\.story(full|exp)\\b', '\\.tvpage video',
  '\\.csback\\b', '\\.sheet-bg\\b', '\\.dspshot\\b', '\\.tq-black\\b'].join('|'));
const sameDark = (sel) => sel.split(',').every((s) => SAME_DARK.test(s));
function darkRule(r) {
  if (ALREADY_DARK.test(r.sel)) return '';
  const out = [], same = sameDark(r.sel), picked = SELECTED.test(r.sel);
  for (const d of decls(r.body)) {
    const k = d.indexOf(':'); if (k < 0) continue; const p = d.slice(0, k).trim(), v = d.slice(k + 1).trim();
    let role = THEME.roleOf(p); if (!role) continue; if (picked && role === 'bg') role = 'raise';
    // every colour declaration is repeated (changed or not), so the dark rules keep the same order as styles.css –
    // otherwise a plain dark rule (html.dark .sw) would beat a state rule it used to lose to (html body .sw.on)
    out.push('  ' + p + ': ' + (!same && RXC.test(v) ? THEME.mapValue(v, role) : v) + ';');
  }
  return out.length ? prefix(r.sel) + ' {\n' + out.join('\n') + '\n}' : '';
}
function emit(list) { return list.map((r) => r.at ? (() => { const inner = emit(r.rules); return inner ? r.at + ' {\n' + inner + '\n}' : ''; })() : darkRule(r)).filter(Boolean).join('\n'); }

function build() {
  const src = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
  const head = '/* dark.css – MADE BY tools/make-dark.js FROM styles.css: do not edit by hand (edit styles.css or theme.js, then run it). v314 */\n' +
    'html.dark { color-scheme: dark; }\nhtml.dark, html.dark body { background: #262624; color: #eeece6; }\n';
  const extra = fs.existsSync(path.join(ROOT, 'dark-extra.css')) ? '\n/* dark-extra.css – hand-tuned */\n' + fs.readFileSync(path.join(ROOT, 'dark-extra.css'), 'utf8') : '';
  return head + emit(parse(src)) + '\nhtml.dark { background-color: #262624; } /* the page behind everything: warm charcoal */\n' + extra;
}
if (require.main === module) { const css = build(); fs.writeFileSync(path.join(ROOT, 'dark.css'), css); console.log('dark.css: ' + css.split('\n').length + ' lines'); }
module.exports = { build };

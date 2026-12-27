/* setup.js – v305 (Scott): the first-run setup and the baseline profile.
 * Welcome → optional sign-in (Apple; Google only ever alongside Apple) → About you (name, handicap or "not sure") → How you track →
 * Practice today → My Bag (carry, optional total; skip any club) → Your practice plan → "Building your profile" ring → Home.
 * The same screens edit the baseline later from Settings (mode 'edit': one screen, Save goes back).
 * SETUP.ui(env) → { html(), act(act, v, el) → true when handled, start(), edit(step) }.
 * env (from app.js): view, BL, esc, render(), toast(m), syncOn(), tracks, auth { apple(), google(), signIn(provider) → Promise<{ name }> },
 *   current() (the baseline record or null), name(), bagClubs() ([{ code, carry, total }]), plan(ans) → preview, finish(ans), update(ans),
 *   coach() (the "I coach" path), done() (after the ring)
 * Nothing asks for a permission here: location is asked in context (Find courses near me), photos only when saving a picture.
 */
(function (root) {
  'use strict';
  var BL = root.BASELINE;
  root.SETUP = { ui: function (env) {
    var view = env.view, esc = env.esc;
    function S() { return view.setup; }
    function steps() { var s = S(); if (s.mode === 'edit') return [s.step];
      var L = ['welcome']; if (env.auth.apple()) L.push('signin'); L.push('you', 'track', 'practice', 'bag'); if ((s.ans.track || 'full') === 'full') L.push('plan'); L.push('build'); return L; }
    function blank() { return { name: '', sex: '', hcp: '', plus: false, noHcp: false, score: '', sessions: 2, hours: 3, areas: [], bag: {}, skip: {}, track: 'full', code: '' }; }
    function fromRec(rec) { var a = blank(); a.name = env.name() || ''; if (!rec) { env.bagClubs().forEach(function (c) { a.bag[c.code] = { carry: c.carry || '', total: c.total || '' }; }); return a; }
      if (rec.hcp != null) { a.hcp = String(Math.abs(rec.hcp)); a.plus = rec.hcp < 0; } else { a.noHcp = true; a.score = rec.score != null ? String(rec.score) : ''; }
      a.sessions = rec.practice.sessions; a.hours = rec.practice.hours; a.areas = rec.practice.areas.slice(); a.track = rec.track || 'full';
      (env.bagClubs().length ? env.bagClubs() : rec.bag).forEach(function (c) { a.bag[c.code] = { carry: c.carry || '', total: c.total || '' }; }); return a; }
    function start(o) { view.setup = { step: 'welcome', mode: 'first', ans: blank() }; if (o && o.code) view.setup.ans.code = o.code; env.bagClubs().forEach(function (c) { view.setup.ans.bag[c.code] = { carry: c.carry || '', total: c.total || '' }; }); }
    function edit(step) { view.setup = { step: step, mode: 'edit', ans: fromRec(env.current()) }; }
    // the answers as baseline.make wants them
    function answers() { var a = S().ans, hv = parseFloat(String(a.hcp).replace(',', '.'));
      return { name: String(a.name || '').trim(), sex: a.sex || '', hcp: a.noHcp || !isFinite(hv) ? null : (a.plus ? -hv : hv), noHcp: a.noHcp || !isFinite(hv), score: a.noHcp ? a.score : '',
        sessions: a.sessions, hours: a.hours, areas: a.areas.slice(), track: a.track, code: a.code,
        bag: BL.CLUBS.filter(function (c) { return !a.skip[c[0]] && a.bag[c[0]] && +a.bag[c[0]].carry > 0; }).map(function (c) { var b = a.bag[c[0]]; return { code: c[0], cat: c[1], carry: +b.carry, total: +b.total > 0 ? +b.total : null }; }) }; }

    // ---------- pieces ----------
    function top(title, sub) { var s = S(), L = steps(), i = L.indexOf(s.step), shown = L.filter(function (x) { return x !== 'welcome' && x !== 'build'; }), j = shown.indexOf(s.step);
      var back = s.mode === 'edit' ? '<button class="sutop-b" data-act="suback" id="suback">Cancel</button>' : i > 0 ? '<button class="sutop-b" data-act="suback" id="suback" aria-label="Back">‹ Back</button>' : '<span></span>';
      return '<div class="sutop">' + back + (s.mode === 'edit' ? '' : '<div class="sudots" aria-label="Step ' + (j + 1) + ' of ' + shown.length + '">' + shown.map(function (x, k) { return '<span class="sud' + (k < j ? ' sud-p' : k === j ? ' sud-c' : '') + '"></span>'; }).join('') + '</div>') + '<span></span></div>' +
        '<p class="sueye">' + esc(s.mode === 'edit' ? 'Update your baseline' : 'Step ' + (j + 1) + ' of ' + shown.length) + '</p><h1 class="suh">' + esc(title) + '</h1>' + (sub ? '<p class="susub">' + sub + '</p>' : ''); }
    function foot(next, label, extra) { return '<div class="sufoot">' + (extra || '') + '<button class="sugo" data-act="' + (S().mode === 'edit' ? 'susave' : 'sunext') + '" id="sugo"' + (next === false ? ' disabled' : '') + '>' + esc(S().mode === 'edit' ? 'Save' : label || 'Continue') + '</button></div>'; }
    function stepper(id, val, txt, lab, sub) { return '<div class="sustep" id="' + id + '"><span><b>' + lab + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span><button class="sustb" data-act="sustep" data-v="' + id + '|-1" aria-label="Less"' + (val > 0 ? '' : ' disabled') + '>−</button><output class="suval" id="' + id + 'v">' + txt + '</output><button class="sustb" data-act="sustep" data-v="' + id + '|1" aria-label="More">+</button></div>'; }
    function hrs(h) { return (h % 1 ? h.toFixed(1) : String(h)) + '<small> h</small>'; }

    // ---------- screens ----------
    var SCREENS = {
      welcome: function () {
        return '<div class="suwel" id="suwelcome"><div class="home-bg" aria-hidden="true"></div><div class="suwel-fade" aria-hidden="true"></div>' +
          '<div class="suwel-in"><h1 class="suwel-t">Strokewise</h1><p class="suwel-s">Strokes gained on every shot, a practice plan that adapts each week, and tests that catch what\'s slipping.</p>' +
          '<ul class="suwel-l"><li><b>2 minutes</b> to set up</li><li>Trends start <b>today</b>, not after 3 rounds</li><li>Everything stays on your iPhone unless you sign in</li></ul>' +
          '<button class="sugo suwel-go" data-act="sunext" id="sugo">Get started</button>' + (env.syncOn() && !S().ans.code ? '<button class="sulink suwel-c" data-act="sucoach" id="sucoach">I coach athletes</button>' : '') + '</div></div>';
      },
      signin: function () {
        var s = S(), g = env.auth.google() && env.auth.apple(); // Apple's rule: Google is never offered without Sign in with Apple
        return top('Save your game to an account', 'Optional. Sign in to keep your rounds safe and pick them up on a new iPhone. You can do this later in Settings.') +
          '<div class="suauth">' + (env.auth.apple() ? '<button class="suapple" data-act="susignin" data-v="apple" id="suapple"' + (s.busy ? ' disabled' : '') + '><svg viewBox="0 0 17 20" aria-hidden="true"><path fill="currentColor" d="M14.1 10.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9C3.6 4.8 2 5.8 1.1 7.4-.8 10.6.6 15.4 2.4 18c.9 1.3 1.9 2.7 3.3 2.6 1.3-.1 1.8-.8 3.4-.8 1.6 0 2 .8 3.4.8 1.4 0 2.3-1.3 3.2-2.6 1-1.5 1.4-2.9 1.4-3-.1 0-2.6-1-2.6-4.4zM11.6 3c.7-.9 1.2-2 1.1-3.2-1 0-2.3.7-3 1.6-.7.8-1.3 2-1.1 3.1 1.1.1 2.3-.6 3-1.5z"/></svg>Continue with Apple</button>' : '') +
          (g ? '<button class="sugoogle" data-act="susignin" data-v="google" id="sugoogle"' + (s.busy ? ' disabled' : '') + '><b aria-hidden="true">G</b>Continue with Google</button>' : '') + '</div>' +
          (s.err ? '<p class="suerr" role="alert">' + esc(s.err) + '</p>' : '') + (s.signed ? '<p class="suok" id="suok" role="status">✓ Signed in' + (s.signed.email ? ' as ' + esc(s.signed.email) : '') + '</p>' : '') +
          '<p class="sufine">We only get your name and email (or Apple\'s private relay address). Delete your account any time in Settings.</p>' +
          '<div class="sufoot"><button class="sugo' + (s.signed ? '' : ' sec') + '" data-act="sunext" id="sugo">' + (s.signed ? 'Continue' : 'Not now – keep it on this iPhone') + '</button></div>';
      },
      you: function () {
        var a = S().ans, ed = S().mode === 'edit';
        return top(ed ? 'Your handicap' : 'About you', ed ? 'Your first baseline is kept, so you can see how far you\'ve come.' : 'Your handicap is the starting point for strokes gained in every area until your rounds take over.') +
          (ed ? '' : '<label class="sulbl" for="suname">Your name</label><input class="suin" id="suname" data-su="name" value="' + esc(a.name) + '" placeholder="e.g. Quincy" autocomplete="name" maxlength="40">' +
            '<p class="sulbl" id="susexl">Sex</p><div class="suchips susex" role="radiogroup" aria-labelledby="susexl">' + [['M', 'Male'], ['F', 'Female']].map(function (x) { return '<button class="suchip' + (a.sex === x[0] ? ' on' : '') + '" data-act="susex" data-v="' + x[0] + '" id="susex' + x[0] + '" role="radio" aria-checked="' + (a.sex === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
            '<p class="sunote">Courses are rated separately for men and women. This picks the right rating and slope.</p>') +
          '<label class="sulbl" for="suhcp">Handicap index</label><div class="suhcp' + (a.noHcp ? ' off' : '') + '"><button class="suplus' + (a.plus ? ' on' : '') + '" data-act="suplus" id="suplus" aria-pressed="' + a.plus + '"' + (a.noHcp ? ' disabled' : '') + '>+</button>' +
          '<input class="suin big" id="suhcp" data-su="hcp" value="' + esc(a.noHcp ? '' : a.hcp) + '" placeholder="12.4" inputmode="decimal" maxlength="5"' + (a.noHcp ? ' disabled' : '') + ' aria-describedby="suhcpn"></div>' +
          '<p class="sunote" id="suhcpn">Tap + for a plus handicap.</p>' +
          '<button class="suchip wide' + (a.noHcp ? ' on' : '') + '" data-act="sunohcp" id="sunohcp" aria-pressed="' + a.noHcp + '">No handicap / not sure</button>' +
          (a.noHcp ? '<label class="sulbl" for="suscore">About what do you shoot for 18? <i>(optional)</i></label><input class="suin" id="suscore" data-su="score" value="' + esc(a.score) + '" placeholder="e.g. 92" inputmode="numeric" maxlength="3">' : '') +
          (!ed && env.syncOn() ? '<details class="sucode"' + (a.code ? ' open' : '') + '><summary>Have a coach code?</summary><input class="suin" id="sucodein" data-su="code" value="' + esc(a.code) + '" placeholder="ABC-123" autocapitalize="characters" maxlength="8"></details>' : '') +
          foot(ed || !!String(a.name).trim());
      },
      track: function () {
        var a = S().ans;
        return top('How do you want to track?', 'Change it any time in Settings.') + '<div class="suopts" role="radiogroup">' + env.tracks().map(function (t) {
          var on = a.track === t[0]; return '<button class="suopt' + (on ? ' on' : '') + '" data-act="sutrack" data-v="' + t[0] + '" id="sutrack' + t[0] + '" role="radio" aria-checked="' + on + '"><i aria-hidden="true">' + t[1] + '</i><span><b>' + esc(t[2]) + '</b><small>' + esc(t[3]) + '</small></span></button>'; }).join('') + '</div>' + foot();
      },
      practice: function () {
        var a = S().ans, ed = S().mode === 'edit';
        return top('Your practice today', 'Be honest – this is where you start, not a target. Your plan and Trends measure from here.') +
          stepper('susess', a.sessions, String(a.sessions), 'Sessions a week', '') + stepper('suhrs', a.hours, hrs(a.hours), 'Hours a week', 'all practice together') +
          '<p class="sulbl">What do you practice now?</p><div class="suchips" role="group" aria-label="What you practice">' + BL.PRACTICE.map(function (p) {
            var on = a.areas.indexOf(p.k) >= 0; return '<button class="suchip' + (on ? ' on' : '') + '" data-act="suarea" data-v="' + p.k + '" id="suarea' + p.k + '" aria-pressed="' + on + '"><i aria-hidden="true">' + p.icon + '</i>' + esc(p.name) + '</button>'; }).join('') + '</div>' +
          (a.hours > 0 && !a.areas.length ? '<p class="sunote">Pick at least one – or leave it and we\'ll assume a typical mix.</p>' : '') + foot(true, ed ? 'Save' : 'Continue');
      },
      bag: function () {
        var a = S().ans, n = BL.CLUBS.filter(function (c) { return !a.skip[c[0]] && a.bag[c[0]] && +a.bag[c[0]].carry > 0; }).length;
        return top('My Bag', 'Carry for each club (how far it flies). Total is optional. Tap ✕ for a club you don\'t carry.') +
          '<div class="subag" id="subag"><div class="subag-h"><span>Club</span><span>Carry</span><span>Total</span><span></span></div>' + BL.CLUBS.map(function (c) {
            var k = c[0], b = a.bag[k] || {}, off = !!a.skip[k];
            return '<div class="subag-r' + (off ? ' off' : '') + '" data-club="' + esc(k) + '"><b>' + esc(k) + '</b>' +
              '<input class="suin sm" data-su="carry" data-club="' + esc(k) + '" value="' + esc(b.carry || '') + '" placeholder="' + c[2] + '" inputmode="numeric" maxlength="3" aria-label="' + esc(k) + ' carry, yards"' + (off ? ' disabled' : '') + '>' +
              '<input class="suin sm tot" data-su="total" data-club="' + esc(k) + '" value="' + esc(b.total || '') + '" placeholder="–" inputmode="numeric" maxlength="3" aria-label="' + esc(k) + ' total, yards (optional)"' + (off ? ' disabled' : '') + '>' +
              '<button class="subag-x" data-act="suskip" data-v="' + esc(k) + '" aria-label="' + (off ? 'Put ' + esc(k) + ' back' : 'Skip ' + esc(k)) + '">' + (off ? '↺' : '✕') + '</button></div>'; }).join('') + '</div>' +
          '<p class="sunote">Grey numbers are only examples. Edit My Bag any time – distances for wind and altitude are there too.</p>' +
          foot(true, n ? 'Continue with ' + n + ' club' + (n === 1 ? '' : 's') : 'Continue', S().mode === 'edit' ? '' : '<button class="sulink" data-act="sunext" data-v="skipbag" id="suskipbag">Skip for now</button>');
      },
      plan: function () {
        var P = env.plan(answers()), max = Math.max.apply(null, P.groups.map(function (g) { return g.min; }).concat([1]));
        return top('Your practice plan', 'Built from your answers: ' + esc(P.why) + '. It adjusts every week from your rounds, tests and practice.') +
          '<div class="suplan" id="suplan"><div class="suplan-h"><b>' + esc(P.week) + '</b><span>a week</span></div>' + P.groups.map(function (g) {
            return '<div class="suplan-r"><span>' + esc(g.name) + '</span><i><em style="width:' + Math.round(g.min / max * 100) + '%"></em></i><b>' + esc(g.txt) + '</b></div>'; }).join('') + '</div>' +
          '<p class="sulbl">Practice next</p><ol class="sunext" id="sunextlist">' + P.items.map(function (x) { return '<li><b>' + esc(x.name) + '</b>' + (x.focus ? '<span>' + esc(x.focus) + '</span>' : '') + '<em>' + esc(x.txt) + '</em></li>'; }).join('') + '</ol>' +
          (P.added ? '<p class="sunote">' + esc(P.added) + '</p>' : '') + foot(true, 'Build my profile');
      },
      build: function () {
        var s = S(), pct = s.pct || 0, R = 54, C = 2 * Math.PI * R, L = s.steps || [], per = 100 / Math.max(1, L.length);
        return '<div class="subuild" id="subuild" role="status" aria-live="polite"><h1 class="suh">Building your profile</h1>' +
          '<div class="suring"><svg viewBox="0 0 128 128" aria-hidden="true"><circle cx="64" cy="64" r="' + R + '" class="suring-bg"/><circle cx="64" cy="64" r="' + R + '" class="suring-fg" id="suringfg" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - pct / 100)).toFixed(1) + '"/></svg>' +
          '<b id="supct">' + Math.round(pct) + '%</b></div><ul class="sublist" id="sublist">' + L.map(function (t, i) { var st = pct >= (i + 1) * per ? 'sb-d' : pct >= i * per ? 'sb-c' : ''; return '<li class="' + st + '"><span class="sbk" aria-hidden="true">' + (st === 'sb-d' ? '✓' : '') + '</span>' + esc(t) + '</li>'; }).join('') + '</ul></div>';
      }
    };
    function html() { var s = S(); if (!s) return ''; var f = SCREENS[s.step] || SCREENS.welcome; return '<div class="supage su-' + s.step + (s.mode === 'edit' ? ' su-edit' : '') + '" id="supage">' + f() + '</div>'; }

    // ---------- the ring ----------
    function ring() {
      var s = S(), t0 = Date.now(), DUR = 2600 + 300 * (s.steps || []).length, R = 54, C = 2 * Math.PI * R, per = 100 / Math.max(1, s.steps.length);
      var tick = function () { if (!view.setup || view.setup.step !== 'build') return; var u = Math.min(1, (Date.now() - t0) / DUR), e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; s.pct = e * 100;
        var fg = document.getElementById('suringfg'), pc = document.getElementById('supct'), li = document.querySelectorAll('#sublist li');
        if (fg) fg.setAttribute('stroke-dashoffset', (C * (1 - s.pct / 100)).toFixed(1)); if (pc) pc.textContent = Math.round(s.pct) + '%';
        [].forEach.call(li, function (el, i) { var st = s.pct >= (i + 1) * per - 0.01 ? 'sb-d' : s.pct >= i * per ? 'sb-c' : ''; if (el.className !== st) { el.className = st; el.firstChild.textContent = st === 'sb-d' ? '✓' : ''; } });
        if (u < 1) (root.requestAnimationFrame || setTimeout)(tick, 16); else setTimeout(function () { if (view.setup && view.setup.step === 'build') env.done(); }, 450); };
      tick();
    }
    function go(step) { var s = S(); s.step = step; s.err = null; if (step === 'build') { var A = answers(); s.steps = env.finish(A); s.pct = 0; env.render(); ring(); return; } env.render(); root.scrollTo && root.scrollTo(0, 0);
      if (step === 'you') setTimeout(function () { var i = root.document && document.getElementById('suname'); if (i && !i.value) i.focus(); }, 60); }
    function next() { var s = S(), L = steps(), i = L.indexOf(s.step); if (s.step === 'you' && !String(s.ans.name || '').trim() && s.mode !== 'edit') { var el = document.getElementById('suname'); if (el) el.focus(); return; } if (i < L.length - 1) go(L[i + 1]); }

    function act(a, v, el) {
      var s = S(); if (!s || !/^su/.test(a)) return false;
      switch (a) {
        case 'sunext': if (v === 'skipbag') s.ans.skipBag = true; next(); return true;
        case 'suback': if (s.mode === 'edit') { view.setup = null; env.cancel(); return true; } var L = steps(), i = L.indexOf(s.step); if (i > 0) go(L[i - 1]); return true;
        case 'susave': { var A = answers(); view.setup = null; env.update(A, s.step); return true; }
        case 'sucoach': view.setup = null; env.coach(); return true;
        case 'susignin': s.busy = true; s.err = null; env.render();
          env.auth.signIn(v).then(function (r) { s.busy = false; s.signed = r || {}; if (r && r.name && !String(s.ans.name).trim()) s.ans.name = r.name; env.render(); },
            function (e) { s.busy = false; s.err = e && e.code === 'cancel' ? null : (e && e.message) || 'Couldn\'t sign in. Try again, or carry on without an account.'; env.render(); });
          return true;
        case 'suplus': s.ans.plus = !s.ans.plus; env.render(); return true;
        case 'susex': s.ans.sex = v; env.render(); return true; // v390
        case 'sunohcp': s.ans.noHcp = !s.ans.noHcp; env.render(); if (s.ans.noHcp) setTimeout(function () { var i = document.getElementById('suscore'); if (i) i.focus(); }, 60); return true;
        case 'sutrack': s.ans.track = v; env.render(); return true;
        case 'sustep': { var p = String(v).split('|'), d = +p[1]; if (p[0] === 'susess') s.ans.sessions = Math.max(0, Math.min(14, s.ans.sessions + d)); else { var h0 = s.ans.hours, st = (d > 0 ? h0 < 3 : h0 <= 3) ? 0.5 : 1; s.ans.hours = Math.max(0, Math.min(30, h0 + d * st)); } env.render(); return true; }
        case 'suarea': { var i2 = s.ans.areas.indexOf(v); if (i2 >= 0) s.ans.areas.splice(i2, 1); else s.ans.areas.push(v); env.render(); return true; }
        case 'suskip': s.ans.skip[v] = !s.ans.skip[v]; env.render(); return true;
      }
      return false;
    }
    // typing: kept in the answers without a redraw (the keyboard stays up)
    if (root.document) document.addEventListener('input', function (ev) { var t = ev.target, k = t && t.getAttribute && t.getAttribute('data-su'); if (!k || !view.setup) return; var a = view.setup.ans;
      if (k === 'carry' || k === 'total') { var c = t.getAttribute('data-club'); t.value = t.value.replace(/[^0-9]/g, ''); (a.bag[c] = a.bag[c] || {})[k] = t.value; var g = document.getElementById('sugo');
        if (g && view.setup.mode !== 'edit') { var n = BL.CLUBS.filter(function (x) { return !a.skip[x[0]] && a.bag[x[0]] && +a.bag[x[0]].carry > 0; }).length; g.textContent = n ? 'Continue with ' + n + ' club' + (n === 1 ? '' : 's') : 'Continue'; } return; }
      if (k === 'hcp') t.value = t.value.replace(/[^0-9.,]/g, ''); if (k === 'score') t.value = t.value.replace(/[^0-9]/g, '');
      a[k] = t.value; if (k === 'name') { var b = document.getElementById('sugo'); if (b) b.disabled = !t.value.trim(); } });
    return { html: html, act: act, start: start, edit: edit, answers: answers };
  } };
})(typeof self !== 'undefined' ? self : this);

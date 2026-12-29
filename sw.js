// Offline support: cache the whole app on install, serve cache-first.
// v268: First putts picture easier to read – stretched scale near the hole, holed count in the key, lines bend round other balls; other clubs leave out shots that finished 30+ yd off the green (punch-outs).
// v267: Club performance – the putter: From in feet then Finished (no Hit); first putts picture (white = start, black = finish, red 3 ft ring); red box round 3+ putt holes; holed shots are one ball in the cup with a count.
// v266: Club performance – Hit column (yd; ft for putts) in each club's shot list; putts count as the Putter (unless another club was picked), with Putter tiles; Bias / the finish picture only count shots that could reach the pin (bag carry + 15 yd).
// v265: Hole replay ▶ Play – the static map's distance tags fade in as each shot's trace passes halfway (shots, the shot onto the green, putts).
// v264: Dispersion aim guide – ◎ back on the aim point (the flag + the move) with the guide from the flag; the ring sits off it by your usual miss.
// v263: Dispersion rounds – Choose: pick a whole tournament (e.g. a 54-hole event) in one tap, or any rounds; a right-angle guide from the flag to the aim point with each arm measured.
// v262: Dispersion › Pin location – Aim: Actual / Most greens / Best SG for whichever yardage groups are shown, in full screen too; the shots slide to the aim.
// v261: Dispersion › Pin location easier to read – no text on the picture, each group drops at once then the next, one yellow ring around what's shown, a colour = yardage legend to show / hide groups; a pin always shows every group.
// v260: Trends – chart notes behind (i), tap a chart for full screen (sideways on a phone); Dispersion › Pin location – the green only, each distance group drops in turn with its yardage and its own ring, groups on / off. Same on the coach site.
// v259: Dispersion › Pin location – after the shots fly in, the pattern slides to the best aim for strokes gained (real finishes) and shows the gain; pictures play full screen on a tap, swipe down to close. Same on the coach site.
// v258: Trends on real dates – a dot per round (gold = tournament), today on today, the dashed line starts at the last-3-rounds average, practice holds steady on playing days
// v257: Proximity by distance tidied – distance groups like Dispersion (Under 120 / 120–169 / 170+), one distance from a list, tap a dot for details, 3 tiles, soft warning
// v254: the scorecard's In stats row – tap ✓ to leave a blow-up hole out of stats (its score still counts)
// v253: club on the Apple Watch – a pre-picked club chip on the hole screen (Driver off the tee, else the nearest carry in My Bag), tap for the list
// v252: Hole replay – the score beside the hole says Score 5 (E) (that hole alone) and the round's running score shows under it (Round +4 thru 10).
// v251: Hole replay ▶ Play – the shots fly in the Dispersion look: the whole hole for tee and fairway shots, the camera zooms to the green for the approach, then the putts roll on the true-scale green. Starts static as before. Same on the coach site.
// v244: Strokes lost vs practice time shows its time frame (e.g. Last 3 months · 12 rounds), on the card and in the PDF
// v243: the tour moves to Help (with strokes gained vs practice on How you improve), the old video is gone, a new guide PDF
// v242: Score only / Every shot / Every shot + improve at setup, a score-only round screen, and a first-run tour
// v241: coach sharing sends within a second of a save, right away when you leave the app, and retries every 30 s after no signal.
// v240: Practice – My Practice uses logged practice from your first log on (the typical week only fills the days before), so it matches "Your game and your training" (now also the last 30 days); week-ahead and this-week targets as 1h 55m, bars fill toward the target (no black marks); Trends solid line = the average of your last 3 rounds, through every point with soft corners (no pointy elbows, no overshoot). Same on the coach site.
// v239: Practice "This week" page 3 – the fading average still holds flat on tournament / practice-round days; the green shaded blocks are hidden. Trophy and lesson markers stay. Same on the coach athlete Practice tab.
// v238: Practice "This week" page 3 is a fading average (each day counts half as much 3 days later, minutes a week) instead of a rolling 7-day total – narrows within days when practice stops; tournament / practice-round days hold it flat and are shaded. Header "Last 3 weeks · fading average". Same on the coach athlete Practice tab.
// v237: Practice "This week" page 3: Fit / 30d / 60d / 90d chips under the header (Fit, the default, is the v236 auto-fit). A fixed span shows "Last 30 days" etc.; the curve still starts on the first logged day. Same on the coach Practice tab.
// v236: Practice "This week" page 3 (rolling 7 days) fits the practice logged: it starts a few days before the first log and widens up to 90 days; the header says the span ("Last 3 weeks"), date ticks are weekly / every other week / months to suit, and the curve starts on the first logged day (no ramp from 0 before it). Same on the coach Practice tab.
// v235: Apple Watch: Long / Long left / Long right are greyed out when the shot finished on the Fairway (same as the phone since v231). A watch shot sent as Fairway + Long keeps only the side. Practice plan: a practice (or untagged) round counts 0.75 of a tournament round (tournament ×4/3). No "slipped" wording (Week ahead / My Game / coach notes). Coach homework pins and lesson lines on Trends are teal, not purple.
// v234: Practice plan notes: chips (and lag putts) finishing inside 3 ft are a good result, not a miss; each note says where its numbers come from; the latest round is checked against the longer window ("may be turning around" / "new"). Recent rounds count more in the patterns too.
// v233: Where's the pin? on the Apple Watch – a 3×3 green after an approach finishes on the green (hole has no pin); one tap, Skip for that hole; sent to the phone with the shot.
// v232: Coach athlete review has a Practice tab in the middle slot (the user's own + is unchanged). Practice logs were already in the share payload.
// v231: Long + rough/bunker/trees and a short leftover is past the green (hole length + yards left). Long + Fairway is ignored and greyed out in shot entry. The 450 yd / 40 yd past-hole guard stays.
// v230: Driver distance no longer treats a far-from-green Long dir as past the pin (that made 700+ yd drives); impossible tee distances are left out. Last-rounds clicks and desktop map size are fixed in the coach site / CSS.
// v229: Wedge matrix Yardages is a single chart – Low flight is hidden (kept in backups, not shown).
// v226: Restore from backup works again – a leftover from the Google Drive removal stopped it when the backup had practice entries.
// v225: Practice 3-month chart is a rolling 7-day total (a point a day), Full swing split into Irons and Woods, drawn with a light 3-day smooth and a monotone cubic; the This week header and the dashed target use the same number.
// v224: Terms of Use added (no Pro subscription; coach sharing, Apple Watch / Health, file backups); privacy and Settings link to terms.
// v223: Google Drive backup removed; file-backup reminder on Home and Settings; privacy policy updated (coach sharing, Apple Watch / Health).
// v222: Apple Watch merged into main – one Codemagic workflow (iPhone + Watch); watch shows 'Round finished on your phone'.
// v221: Practice page top-down – Your week ahead (Mondays: what's working, what slipped, targets with changes, why), Your game and your training (lost a round · practice a week · arrow), This week, More; Tournament vs practice → Stats.
// v220: End round after 9 shows when the back nine only has the course's tee yardages filled in (and for a round already saved).
// v219: End round after 9 on hole 9 – a 9-hole round counts in plan, Trends and averages (score doubled, half weight); Add the back 9 later.
// v218: Trends – one dashed line 3 weeks out from form (practice rounds half), the test (γ 50%→25%), practice vs normal (more on a weak spot) and a light feel nudge; no band or confidence.
// v217: first screen asks I play / I coach; coach → account → Athletes with + Invite; invite link opens straight to Share with Coach …?; coach code box on the name screen.
// v216: practice list puts this week's unmet areas first; tap a day on This week for its recap; Recent practice by day with edit and delete.
// v215: two practice switches – Log practice and Practice recommendations (first launch, Settings, bottom of Practice). Recommendations off: the log, My Practice, the week card (no targets) and comparisons stay; no Practice next list, sessions, targets, tournament sharpening or practice advice.
// v214: coach sharing switched on (config.js firebaseKey).
// v213: the app moves to https://app.strokewise.app/ (home page at strokewise.app) – live-share and coach invite links point there; GitHub Pages custom domain (CNAME).
// v212: coach sharing – athletes connect once with a team code; rounds, tests, practice and lessons go to the coach automatically (Firebase, plain REST, sync.js). Coaches sign in with email + password and get an Athletes screen; tap a name for that athlete's pages (read-only) with a switcher. Hidden until config.js has firebaseKey.
// v211: My Practice in three time frames – this week (real minutes), last 30 days and last 3 months (a week), each against the period before; swipe between them, tap for full screen. The typical week fills the longer pages before you entered it.
// v210: the My Practice level starts from your typical week (counted until the day you entered it, then handing over to real logs over 4 weeks) – a few logged sessions no longer read as a tiny level.
// v209: just stats or stats + practice (per player) – asked on first launch, a switch in Settings and on Practice. Off: Trends takes the Practice tab, + starts a round, Home rotates fun facts from your own rounds (what ifs, streaks, bests), Trends from rounds alone.
// v208: practice balance – each group (Putting, Short game, Wedges, Full swing) gets at least 20%; the biggest leak gets the spare 20% (two leaks: 30/30), fading 40 → 35 → 30 → 25 over 4 weeks, topped up while rounds still show it.
// v207: tap the This week card for full screen (taller charts, swipe left / right still works); swipe down, ✕ or Back to close.
// v206: This week – nothing falls off (short times, no wrapping); swipe for each day of the week stacked by group (Putting · Short game · Wedges · Full swing) and the last 3 months as a stacked area by week with the weekly target, tournament weeks and lessons.
// v205: your typical week (practice hours, rounds a month) as a starting baseline that real logs take over from over 4 weeks; ▶ Start a session – how much time do you have? → today's session (≤3 items, 10+ min, by need), logged in one tap; This week – a bar per area against its target, past weeks, 6-week dots.
// v204: Practice next is never empty – a one-line how-to on top, at least 3 items with Log ("When you have time" after what's due; "You're ahead" when nothing is), and an area is due relative to its own share, so a light practice week still lists things.
// v203: the practice plan – "Practice next" on the Practice page (plan.js): ranked by need (rounds + test, miss patterns, Trends, feel, coach homework), owed time from your 30-day average, the next tournament (Big sharpens the last week).
// v202: the read of a putt – uphill / flat / downhill × breaks left / straight / breaks right, one tap on a 3×3 pad on the putt's shot card (first putt and putts over 3 ft); saved as row.rd and on the analysed putt (shot.rd).
// v201: Home's Trends message in plain words – Holding steady around 78 / Improving – about 77 by Dec 14, from 79 now / Slipping a little …; a "Keep an eye on chipping" message when an area is slipping (not an expected dip, not low confidence).
// v200: Home's card is the "next thing" and rotates (~7 s, pauses when touched, swipe, dots): last round · what costs you most (Log practice) · Trends countdown / forecast · short game test due; a round in progress pins Resume.
// v199: the round in progress is always listed in Rounds (even before a shot); an empty one can be discarded from Home.
// v198: pinned tab bar on the main screens – My Game · Rounds · (+) · Practice · Stats; the + opens New round / Log practice / Short game test from any tab; page buttons moved onto the pages (My Game: Tests, Trends; Practice: + Log practice, Report, Trend, Plan; test result: History, Trend, Report, New test).
// v197: Trends count rounds, not weeks – a two-round week is two readings (fit, form, backtest, readiness); first forecast after 4 rounds over 3+ weeks, high confidence from 10; tap a week's dot to list its rounds.
// v196: Trends confidence – lines only for the first 3 weeks, a forecast from week 4 with a wide likely-range band that narrows to week 10 (red → amber → green); practice effect held back toward none early; no gain/loss colours, no slipping boxes.
// v195: Trends learn how practice lasts – a practice stock that fades (half-life 2/4/8 wk, picked by backtest), diminishing returns, spacing + kind of practice; lessons with big changes (expected dip, amber); how practice felt (used once proven); countdown cards; Log practice: Practice / Lesson.
// v194: redesign – My Game (tiles under the pickers, practice spider under the game spider, bottom bar Tests · Practice · Trends · Stats); new Practice page; new Trends page (practice vs strokes gained per area + total vs score, with forecasts – trends.js); test page bar History · Trend · Report · New test, Trend one line per station.
// v193: My Game ☰ › Tests (your last test); short game test ☰ – Tests, Make PDF (that test), Trend (each area test by test).
// v192: Round stats ☰ menu compact (small icons, one line each, slim pickers); smaller Edit round, round ☰.
// v191: ☰ for menus, + only to start things (Home, My Game, hole); Round stats ☰ (PDF, story, strokes gained, round type, Rounds, Home), Edit round, quick view under the score; stat maps in one tap; replay arrows pinned, the hole fits, swipe for holes.
// v190: Round stats during a round – no Practice/Tournament picker (set at the start; change it after the round); "How well Strokewise knows your game" moved to the bottom.
// v189: round bar flush on the bottom edge and on every screen of the round (replay, maps, About…); "Exit round?" when Back would leave the hole being entered; menu picks take the menu's Back step.
// v188: pinned round bar while entering a round (Back · Scorecard · Stats · Holes); ⋯ holds Home + Discard; Replay beside the next hole; Back stops at the hole being entered.
// v187: the phone's Back button (Android / Samsung) steps back inside the app – closes what's open, then the screen – instead of leaving.
// v186: My Game compares with "your usual" (the 20 rounds before the time frame); round views describe the round – no "learning".
// v185: Privacy Policy (privacy.html) and Support (support.html) pages for the App Store, linked at the bottom of Settings.
// v184: "Say it" voice entry removed; My Game playing + practice chart by week in hours (18 holes = 5 h), practice beside the rounds, swipe for earlier weeks.
// v183: My Game tidy – + menu (log practice, game report, short game test), slim time frames + last round, folded knowledge line, small tiles under the shape.
// v182: Shot card – "playing N" under the shot after a penalty; the From words after a drop no longer cut off.
// v181: Hole replay – distance tags beside the middle of each shot (and each putt on the green) with a leader to the line; Putter can be picked off the green.
// v180: Shot card redesign – yards to pin on top; From → (yards hit, club) → Finished dropdown; Direction dropdown; Hazard / OB / Unplayable / Lost ball +1 in the list (no Penalty button); delete in ⋯.
// v179: Round stats – PDF report and Story picture side by side at the top with line icons; benchmark note behind an ⓘ.
// v178: Round one-pager – scorecard under strokes gained; course rating / slope and score differential on the one-pager and the round PDF scorecard page.
// v177: Short game bars coloured by distance to the benchmark – green (90%+), amber (75–90%), red; value text matches.
// v176: Bars under every short game spider (your average blue, this test, benchmark mark); wedges as bars; course vs test card; last 2/3/4 rounds; one benchmark per player (My benchmark) used everywhere, red ! until set; report drawn with bars.
// v175: My Game report – one PDF (summary, My Game, My Practice, short game test, practice plan); coach and recruiting presets, each part on its own.
// v174: Short game test – 10-ball up and down station (one count, % and what a missed green costs); intro slide for it; the intro runs on Start.
// v173: Round takeaway says what each area beat (your normal or the benchmark) and how far the round still was behind the benchmark.
// v172: The short game test intro runs every time the test is opened (Skip intro goes straight to the page).
// v171: Speed ladder spokes show the raw ball count – "13 balls · goal 16", not "13 of 16".
// v170: Fix – v168 short game tests showed uphill / downhill ladders as not tested; Delete this test on the result page.
// v169: Short game results – wording (feet away, Long), why go around the hole, 18 in rule for Long, flop Didn't reach the green, two putting spiders (lag & speed vs benchmark + best-ever ladder goal; four short-putt lines), red way-off box against your own usual with the pattern of the misses.
// v168: Benchmark picker on Stats, Rounds and a round (same look); scoring chances off Rounds/round; short game test intro, lag putts 3 at a time, ladders flat/up/down.
// v167: Stats → Choose rounds (tick rounds or tap an event – same course, back-to-back days) + a PDF of just those, led by the total; Create PDF report at the top of Round stats; Strokes gained section opens again (v166 caught its toggle).
// v166: Short game test – a monthly check-up (putting, chipping, bunker, wedges) with spiders, trends and coach notes; on My Game.
// v165: round PDF – page 2 is the verdict (normal range, trend, practice this week, ask your coach); tables moved to the back.
// v164: My Playing is a season histogram (rounds per month, last 12 months, by type; year before dashed); benchmark season opt-in.
// v163: round takeaway – approach proximity bars vs the benchmark, Where putting strokes go in the putting tile and under the round's SG.
// v162: rounds tagged Practice / Tournament; My Game Playing bars (holes per type, last-period marker) + tournament vs practice comparison.
// v161: round takeaway chip/bunker bars label the benchmark (D1, PGA, LPGA, Scratch) instead of "Avg".
// v160: replay labels show each shot's club + distance hit (as the scorecard), not the distance left; coloured tracers back.
// v159: the direction button just says "Direction" (a shot's direction isn't always a miss).
// v158: shot card – "to pin" on every shot, the full Finished list on the green too, labelled miss-direction and Penalty +1 buttons.
// v157: shot card entry (From / Club / Finished), greenside bunkers as their own SG area, hazard Drop or Re-tee, replay numbers at the shot's start.
// v156: beta bugs – Dir read along the player's line to the pin (replay, green close-up, putt maps), distance hit adds when long, replay hint moved off the map + room above the green.
// v155: My Practice shows a practice LEVEL – 42-day decaying average (minutes a week per skill) against the benchmark group's practice (D1 ~20 h/wk, Tour ~25, scratch ~7).
// v154: Reviewing a hole – "‹ Round stats" beside Share live goes back to Round stats where you left it.
// v153: Out of bounds needs a side – the direction picker turns off Short and Long on an OB row (corners stay); switching a row to OB clears a plain short/long.
// v152: Off the tee – a miss with no left/right is named as it was entered ("1 OB · no left/right", "hole 5 (OB, went short)").
// v151: Round takeaway, Off the tee picture – fairway shows 7/14 and a red line for misses with no side (e.g. "1 penalty · no side"), so the picture adds up.
// v150: the version shown in Settings now comes from sg.js (cached with the rest of the code), not config.js (network-first), so it can't show a newer number than the code running.
// v149: Round takeaway – Off the tee left / fairway / right now adds up; misses with no direction (or penalty, layup) are named by hole.
// v148: "Log this drill" from a round – My Game shows ‹ Round, and Save / Cancel go back to the round (no dead end).
// v147: Round stats – par 3 / 4 / 5 scoring curves: your other finished rounds in colour, this round dashed.
// v146: My Game – six "How well Strokewise knows your game" bars under the chart (learning, ready, strong); learning points are gold rings.
// v145: My Game – ＋ Log in the top bar; club practice (Driving, Irons 100+, Wedges) is Distance control or Mechanics.
// v144: PDFs – the round report has a Round takeaway page; the stats report has My Game and My Practice pages.
// v143: the Log practice sheet opens below the sticky top bar (title and day were hidden behind it).
// v142: Practice – + menu › Log practice (minutes per skill and focus), My Practice chart, strokes lost vs practice time, Log this drill on a round; My Game in the + menu.
// v141: My Game (mygame.js) – six-spoke game shape on Home (card) and its own page, with 30 days / 3 months / year / all time and the period before.
// v140: Round stats – Round takeaway (insights.js): "How well Strokewise knows your game" bars, headline, Work on next, area tiles, Went well.
// v101: OneDrive backup removed (Google Drive is the only automatic backup); Google Drive restore lists every round of a player to tick.
// v102: History is now "Rounds" (tight list); Archive is "Settings" in the + menu; My Bag has a Bag | Wedge ladder toggle (Profile gone).
// v100: Best vs worst rounds – "Where the strokes go" table split into Best / Worst column groups (Avg ft, GIR, SG) + Gap.
// v103: the round scorecard is one soft card that scrolls sideways (holes 1-18, OUT / IN / TOT) with strokes gained and stats rows.
// v104: putt misses only count putts of 10 ft and in; longer putts are lag putts (good = finished inside 3 ft).
// v105: putt misses and lag putts use only the FIRST putt of each hole (a tap-in after a lag putt no longer counts).
// v106: wording – "1st putt misses (<10 ft)" and "Lag putts (>10 ft)", values like 2/3 missed and 12/12 inside 3 ft.
// v106: Round stats – Missed greens L / R and short / long rows removed (data still recorded).
// v106: My Bag – "Adjust for playing conditions" (elevation / temperature sliders) is a collapsible section, closed by default.
// v112: percents in brackets, same colour as the number (9 / 12 (75%)); "1st putt misses" is now "1st putts made inside 10 ft" (made / tries).
// v111: Round stats list – a whole percent next to Fairways hit, GIR, 1st putt misses and Lag putts (screen + PDF page 1).
// v110: Stats page (+ menu › Stats) – strokes gained, FIR / GIR / short putts over time, averages table.
// v109: PDF report – columns line up (header over its numbers), nothing past the margins, light type, new scorecard page with all the SG rows.
// v108: My Bag – "Use density altitude" (one slider + typed box, -3,000 to 12,000 ft) with a ? help card; carries from ISA density.
// v107: app version shown small at the bottom of Settings and Home (v150: from VERSION in sg.js – must match this cache name).
// v106: lighter type everywhere – no large bold text (font sizes / weights only; PDF report unchanged).
// v99: Change player – move saved rounds to another player (History select mode + round page), Drive files follow.
// v98: Google Drive automatic backup + restore (gdrive.js), one folder per player, multi-phone merge.
// v97: Send round (file or PINHIGH1: code) + Add a round in History (share.js).
// v96: Round stats – Score/To par/Yards/Putts box on top, Quick view, collapsible stat tiles, smaller legend.
// v139: live scorecard fits every phone (both nines + Total line); a hole with only the pre-filled tee distance is not 'playing'.
// v138: PDF graphs full page width, about two per page (pages filled, shrink together >= 80%); sideways Fairways hit and missed picture on Driver page 2; roomier Summary table.
// v137: PDF covers (story look), Stats PDF one category per page + all-rounds par curves, round PDF = Stats graphs + tidy map cards per category, par curves all rounds colour / this round dashed; All putts map removed.
// v136: Best vs worst redone – sky look, per-round category tiles, From/Best/Worst/Diff table, one map with a Best / Worst switch (overlay removed).
// v135: app renamed Strokewise (Home, title, Home Screen name, PDFs, story picture with a small icon, live page, Send round). Address, PINHIGH1: codes, Drive folder and cache names unchanged.
// v134: Birdie zone renamed Scoring chances; no bird; Quick-view tiles, Stats-style pill, thin map, blue what-if ring.
// v133: story picture – strokes gained shows all four: off the tee, approach, around the green, putting; Total below.
// v132: story picture – avg 2nd putt replaces feet of putts holed; ⤢ opens it full screen, tap to zoom 2x.
// v131: Round stats – "Share to Instagram / TikTok" makes a one-page 1080x1920 story picture of the round (story.js).
// v128: Help page (+ menu › Help) – files in help/ (video, guide PDF, poster) are NOT in this cache and bypass this worker (network only, so iPhone Safari's Range requests for the video work).
// v113: "Courses near me" (near.js). The course finder list (data/us-courses.json, ~1.0 MB, ~0.28 MB gzipped) is NOT in this cache:
// the app downloads it on first use into its own cache 'pinhigh-courselist-v1', which a new version keeps (so no re-download).
// GolfCore scorecards (through the Pin High relay, pinhigh-golfcore.pinhigh.workers.dev) go straight to the network; the app saves each picked course with the saved courses.
// v269: tournament rounds count as practice – 2.5 h a round split by its shots + a 1.5 h warm-up, in gold stripes on My Practice, the Practice tab charts and the Trends practice line (feeds the forecast).
// v270: full-screen pin location no longer flashes when an option changes (the slide-in only plays on open).
// v271: ‹ back to all rounds on Round stats; tournament rounds = 2.5 h, 30 min a group, striped in each group's colour, own practice holds flat through tournaments.
// v272: tournament days fill practice at your 2-week average – no stripes (but on the My Practice spider), a dot for each tournament day.
// v273: Dispersion › Pin location with rounds picked that have no pin locations says so instead of breaking; a choice that can't be drawn starts the page fresh.
// v274: Pin location grid says how the holes with a pin location add up to the shots in it.
// v275: Stats › Approach split by distance (All · 30–60 · 60–100 · 100+ yd) with where the approach strokes go and proximity by distance; the 0 line is solid and the all-rounds average black dotted, with a legend when comparing.
// v276: Stats › Approach distance chips stay pinned under the top bar; switching distance keeps the same chart in view.
// v277: Dispersion › Rounds: a distance with 1–2 approaches keeps the map (note: 3+ needed); the rails keep their place; Choose folds up after a tournament is picked; tap a ball for its shot card and ▶ Replay this hole.
// v282: Start a session opens its own page at once (set it up, ▶ Start, then it runs there: the current drill big with its picture, setup, goal and score, the steps with ticks); while it runs, Practice opens on it; the watch app opens by itself and starts a workout for it, like a round.
// v281: A picture of every drill (one frame, top-down: ground, balls, tees, hole, circles, towels, the shot) on its How to do it sheet, the words underneath. Start a session – from your plan (time) or build your own from the drill library; Start sends it to the watch (Session) and Practice shows it in progress with How to do it and a tick per drill. Practice drills on the Apple Watch – with no round, Practice drills shows today's plan and every drill at your level; score it with the Digital Crown and it goes into the phone's practice log (levels worked out there).
// v280: Drills – 32 drills (putting, lag, speed control, short and long chips, flop, bunker), 3 levels each. Each Practice next item gets one, picked to fix the miss your rounds show; Swap for another in the same group; score it to level up. All drills for free practice.
// v279: My Practice spider – tournament days are the striped core and your own practice builds outward from it to the total.
// v283: Viewing an athlete's round (coach): the round keeps its own back arrow and Round stats title – no "‹ Athletes" covering the back button, no athlete switcher there.
// v284: Reviewing a hole: ‹ Round stats at the top (no hole arrows up there), ‹ Hole n of N › as one small pill at the bottom; no Share live on a finished round.
// v285: Coach: "‹ Athletes" and the name switcher only on the athlete's My Game; other pages keep their own back (‹ Home becomes ‹ My Game) with the athlete's name under the title.
// v286: Round stats of a finished round has the tab bar at the bottom (Rounds lit) – for a coach, one tap to My Game and ‹ Athletes. Not on holes, not during a round.
// v287: Tiger 5 – Round stats card (rules broken, the holes behind each) and a Stats section (per round over time, by rule).
// v288: My Game › Choose – pick one round (its own SG spider), a tournament's rounds (grouped, tap the event) or any set.
// v289: Apple Watch – Putter on the club list off the green; the read of a putt (Uphill / Flat / Downhill, then the break) in two taps.
// v290: Finished = quick buttons (Fairway · Rough · Green · Bunker; on the green In the hole · Green · Rough · Bunker) + More ▾ for the rest.
// v291: The shot card in the watch app's colours – every button watch green, the one picked bright green with a white ring, Next shot the watch's big green button.
// v292: The putt read in two rows like the watch – Uphill · Flat · Downhill, then Left · Straight · Right.
// v293: Step-by-step shot entry like the watch (black; distance → club → finish → direction; putts: slope → break → finish); club picks from the bag with one up / one down.
// v294: Step entry has every step the watch has – Where's the pin? (onto the green), direction after every finish, Save this shot?; Done editing / Back to step by step on the full card (no dead end).
// v295: Step entry can't get stuck off – the full card always offers step by step (even with ⋯ › full card on); full-card / skip choices are per round.
// v296: Step entry – ↶ Undo last shot with a confirm like the watch; an earlier shot's line opens it in the steps (summary, change an answer, Save) instead of the full card.
// v297: The hole's result in plain words – the score big, its name (Bogey), then Par 4 · +1 · SG.
// v298: Penalties easier to follow – a bigger red +1 on the penalty line, each shot after it shows the stroke being played in red, 2 (3) (step header: Shot 4 playing 5 in red); the shot that went in is listed on the hole result.
// v299: Entering shots step by step – a big hole header (Hole 7 · Par 4 · 404 yd · SI 5) that stays at the top, and every step fits on one screen.
// v300: ‹ in the step screen goes back a hole and stays on the black step screen (a finished hole shows its shots and result, with Edit this hole) – no detour to the review page.
// v301: Step screen – a big ☰ in the top-right corner (Home, Discard round), Share live big next to the shot number, no double gap under the status bar.
// v302: Editing a finished hole stays on the black step screen – from the Scorecard too; a changed finish asks the direction; Save shot stays on the hole.
// v303: Send a link – Send round makes a 30-day link; tapping it opens "Add this round?" (website, or the iPhone app via strokewise://). Add a round also takes a pasted link.
// v304: Rounds – a share icon on each round (link → share sheet: Messages, Mail); the share sheet opens on the tap, the link is saved alongside.
// v305: first-run setup (setup.js) – welcome, optional Sign in with Apple, handicap, how you track, practice today, My Bag, your plan, the Building your profile ring;
//   a dated baseline (baseline.js) that Trends and the plan start from; Settings › Your baseline and Account (Delete account revokes the Apple token).
// v306: the tour explains round entry in three pages (Starting a round, Each shot, On the green) with pictures of the step-by-step entry; iPhone app: location / photos messages set with plutil (Find courses near me works again).
// v307: My Game's spider starts from the setup baseline (a dashed gold "starting point" that fades by round 6); the practice spider's typical week splits like what they said they practice and opens on 30 days when this week is empty; coaches see an athlete's baseline in Trends, the plan and My Game.
// v308: Delete account works in the iPhone app – the Apple revoke sends the app's bundle ID (Apple refused the code as client_id mismatch); if Apple still refuses, the account is deleted anyway.
// v309: the subscription (iPhone app, off until STROKEWISE_PAYWALL=1) – 5 free full rounds (9 or 18 holes, finished), then $2.99 a month (StoreKit 2); Settings › Subscription.
// v310: Tests – after "What is this test?" to the end, Start the test goes straight in (no second intro).
// v311: Short game test – lag putts and chips scored by zone (one tap a ball: inside 3 · 3–6 · outside 6 ft; long chips and rough 6 · 10 ft);
//   strokes gained from each zone's typical leave; old tests put in their zones so history carries on.
// v312: Practice is a timer (one clock per area, a session clock, Finish logs it) – Start a session is gone; the short game test runs step by step
//   on a black page (and on the Apple Watch, in step with the phone), with a progress page; both open on the watch by themselves.
// v313: leaving Practice with Log practice or a full-screen card open no longer hides the tab bar until a restart.
// v314: Settings › Appearance – Light, Dark (warm charcoal, made from styles.css by tools/make-dark.js) or Match iPhone.
// v315: Settings – tight iPhone-style list (Baseline, Coach, Subscription, Apple account on their own pages; Courses gone); reds are a soft coral in Dark.
// v316: Help – the new How-To Guide PDF (December 2026, 16 pages: setup, step-by-step shot entry, Apple Watch, Trends, practice and tests).
// v317: Round stats – tight and crisp: score, Quick view, takeaway, two columns of SG tiles with bars, Work on next, Tiger 5 (rules behind an i).
// v318: Step entry – THE PUTT (and every step's eyebrow) a size up; Uphill / Flat / Downhill and the break answers a size down.
// v319: The SG chip next to each shot – bright green / coral, bolder, on the black shot entry and in Dark.
// v320: Hole header – Share live on the top line where the pin pill was (pin pill gone: the steps ask for the pin).
// v321: Practice › Your game and your training – brighter red / blue bars, brighter text in Dark.
// v322: My Game – plural skills read right ("Short putts cost you the most", "Wedges are improving").
// v323: the subscription screen opened from Settings with free rounds left says how many are left (not "5 free rounds used").
// v324: the iPhone purchase is tied to the app's window so Apple's purchase sheet shows (it came back "cancelled" with no sheet).
// v325: Putting analysis (putting.js) – My Game › Putting: where putting strokes go and why (read vs start line vs speed, uphill / downhill).
// v326 (watch-tempo branch): Putting tempo beta – Settings switch; watch trainer + putt tempo in rounds.
// v327 (Beta): Tempo card (one line, average strokes, every stroke) on Putting; watch Validate mode + compare with video.
// v329 (Beta): Tempo practice live view (tempolive.js), high-fidelity strokes, trainer sessions logged to Practice.
// v330: Settings › Beta wording (Tempo card is on My Game › Putting).
// v331: putt counts under the Speed by slope ranges.
// v332: Putting tile – every 3–5 ft putt (was straight ones only).
// v333: Putting headline says where strokes are lost.
// v334: Validate – raw stroke trace (turn speed + accelerometer jolt), impact spike, video impact vs jolt, raw CSV.
// v335: Dark theme clean-up (Scott) – button and pill borders easier to see, text brighter everywhere.
// v336: strike rule 0.04 g and 6× the noise (was 0.08 / 4×); old validation strokes re-checked.
// v337: Breaking putts card – made first, the misses set apart; 'practice' spelling everywhere.
// v339: Validation stress test – putt signature checks, thrown-out movements and lone jolts from the watch, what-was-it labels, filter test; video compare removed.
// v340: watch – tempo trainer tap strength (Light / Strong / Max).
// v341: watch – stroke direction from the first clear movement (a real putt was thrown out as one direction only).
// v342: putting speed by slope – 0–3 ft range of its own, and the summary split into lines (misses short / hole high / long, with 3-putts).
// v343: the black shot entry looks the same in Light and Dark (Dark had turned it grey-brown); bottom bar and table heads readable on it.
// v344: Trends looks back only – the dashed 3-week forecast is gone from the graphs; each card compares the last 3 rounds with the 10 before.
// v345: no forecasts anywhere – the Home card, Keep an eye on, the practice plan and the coach's slipping tag use your last 3 rounds against the 10 before.
// v346: tempo Check – a graded card on the watch after each putt (tap code, ratio, stroke over the shaded 2:1 target); the phone's live view uses the same grade, shaded target and impact window. Tempo page text larger; chart labels that would touch drop to a second row.
// v346: tempo – the follow-the-buzz trainer removed; Start on the watch = just putt and see the card. Sessions sent to the phone as kind 'check' (count as putting practice).
// v346: putt detection jolt first (Scott) – strike, spike dies away, still before (3.2 s look-back), one plane back then through, two humps, strike in the forward stroke's end, still after, durations and ratio. No strike = not a putt.
// v347: watch – Tempo keeps listening: a watchdog restarts the sensors when their stream goes quiet (Scott: stopped after 7 putts), and leaving Tempo no longer leaves a backup motion stream running. Your stroke is a thin solid line in its grade colour (phone and watch). No Next tap: the card stays while you look and clears when you lower your wrist. Validate lists only events with a jolt.
// v349 (Scott): Tempo – pick My stroke (your own backstroke at 2:1, red over 0.80 s back) or Tour stroke (0.62 / 0.31 s); the phone's live page is a glance – reason, ratio, stroke – with the rest behind Details.
// v350 (Scott): Dark – the practice timer, test steps, test intro, first setup and subscription page stay black (they had turned a smoky grey), sheets dim to black, faint labels readable. Tempo: My stroke / Tour stroke on the phone too (the watch follows), and the page opens ready for the next putt, not on an old one.
// v351 (Scott): Tempo – the +0 / +1 / +2 s delay and all the traces and numbers are on the phone's Tempo page again, with no Details button. Watch: sensors recover by themselves, no putt the v347 rule counted is lost, and Validate shows what the sensors deliver.
// v352 (Scott): watch – a forward press that runs straight into the takeaway no longer loses the putt.
// v353: Settings – Tempo training and Stroke dynamics in rounds (two switches); My Game › Putting – Stroke ratio by slope; Round review putting tile – Stroke ratio; Tour stroke follow-through 1.7× the time to the ball (Scott).
// v353: watch – no pause needed after the putt (Scott): judged once the follow-through is in, or 1.5 s after the strike.
// v354 (Scott): Reports – the round PDF is one page (verdict, strokes gained against your normal, scorecard, three pictures, work on next); the Game report is now a three-page Coach report for a month or the last 3 months (playing with the game spider and proximity to the pin · short game and putting with speed by slope · training), with a two-page copy for a college coach. reports.js, shared with the coach site. Tiger 5 is gone everywhere (Round stats, Stats, reports, coach site).
// v355: watch putts (Scott) – 0.7 s pause before the putt (was 0.4); a 5 s post-putt refractory period (PPRP) – nothing counts; 2 taps putt counted, 1 tap ready.
// v356: Practice session (Scott) – smaller clock on the area's line; six equal Working on buttons, one at a time; Tempo as a Putting choice with a live panel; time bars per choice; the watch's Tempo session saved however it's left.
// v357: putting tempo out of Beta for 1.0 (Scott) – on for everyone by default; Settings › Putting tempo keeps both switches; no beta labels on the phone or the watch.
// v358: the target backstroke peaks 60% of the way back (was a sine at 50%) – phone, practice panel and watch
// v358: the putting tempo tour – Settings › Putting tempo › What's this?, and once the first time Tempo is opened in Practice; 'Good' not 'green'
// v359: privacy policy brought up to date (subscription, Sign in with Apple, putting tempo, Photos, coach site)
// v360: putts in the phone's order on the watch (distance, read, Putt, finish); Putt screen with Skip, mirrored on the phone; Strike tempo row
// v361: subscription – an empty StoreKit check no longer drops a paying user to free (status / latest-transaction fallback, Keychain paid-through date, rechecks on Settings, paywall, foreground; Restore survives a sync error)
// v362: the Tour stroke is the published pro-stroke model (back and forward), with no step at the strike
// v363: the phone's hole screen follows the watch forward (hole just played on, or the next once holed out)
// v364: tournament rounds turn My Bag distances off (phone club keys / picker, watch club list and distance-left)
// v365: 'Slowing into ball' judged clear of the impact's own spike and dip (smoothed speed up to 25 ms before the strike)
// v366: the coach tour – the first time on Athletes, and Settings › Coach › How coach mode works; Coach guide link
// v367: a 1-month free trial (Apple's introductory offer) in place of the 5 free rounds – paywall, Settings › Subscription, Terms, Privacy
// v368: Delete account signs in to Firebase again with the fresh Apple confirmation, so it isn't refused as an old login
// v369: the paywall from Home › Start round scrolls (Home's scroll lock no longer carries over)
// v370: Settings › Subscription › Manage opens Apple's in-app subscription sheet (TestFlight subscriptions show there, with Cancel); Delete account says it doesn't cancel the subscription; "Apple account" row renamed "Strokewise account"
// v371: the round bar (Back · Scorecard · Stats · Holes) lives on <body> so it stays pinned to the bottom in the web app
// v372: without a subscription every page opens but only its top shows, the rest is blurred; adding or changing data opens the subscription screen (iPhone app only)
// v372: a round can start on any hole (off 10, a shotgun): Not starting on hole 1? in New round; next, Resume, undo, the watch and live sharing follow the order of play; End round after 9 for a back 9
// v373: lag putts (20 ft+) finishing within 3 ft are good speed – left / right misses only; short / long count outside 3 ft (Putting page, practice plan, reports, round takeaway)
// v374: the round report is four pages – summary, tee to green, short game and putting, hole by hole (every shot)
// v375: Speed by slope is scaled to the longest miss, circles = holed, crosses = missed, the average is a labelled triangle
// v376: one set of putt finish rules – good speed is up to 12 in long from 8 ft and in, 18 in from 9–15 ft, 1 ft short to 2 ft long from 16–29 ft, within 3 ft from 30 ft; inside it a miss is left / right (still drawn where it stopped)
// v377: Tap-in on a putt's distance pad (How far to the pin?) – 1 ft, holed, and left off the speed chart; the shortest range is 1–3 ft
// v378: ▶ Putt replay on Round stats – every putt of the round, hole by hole (putt-replay.js)
// v379: putt replay – the picture holds still until the first putt stops, then one zoom; the distance box sits by the putt with a thin line to it
// v380: putt replay – drops run downhill instead of arrows; realistic break that comes late; straight putts stay straight; the close-up uses the second putt's slope
// v381: the version shown on Home and in Settings is right again (it had stayed at v372)
// v382: ⚑ Mark a change in your game (changes.js) – a flag with before and after on Trends, Stats and the short game test trends
// v383: Approach misses map – readable in Dark, balls numbered by hole and coloured by lie, the side with the most misses lit up, a list of each miss
// v384: round report – five pages (off the tee and approach apart), no counts in the corners of the maps, each putt range's own target in words
// v385: round report – the Around the green and Putting titles on their own lines
// v386: strokes gained in four areas like the PGA Tour – greenside bunker shots are Around the green; bunker play shows as sand saves and proximity (My Game's spider keeps Bunker)
// v387: playing is practice – every finished round (not only tournaments) fills practice at your 2-week daily average, on Your week ahead too
// v388 (Scott): Bunker has its own strokes gained again (v386 undone); the sand saves and bunker proximity rows stay
// v389: one set of putting groups everywhere – 1–3, 4–8, 9–15, 16–29, 30 ft + (Round takeaway, Stats and Putt misses had 5 / 10 / 25)
// v390: the player's sex (setup, Settings) picks the men's or women's course rating – tee list and the round's differential
// v391 (Scott): round report – layup tee shots are drawn on the Off the tee pictures (open circles), so the dots add up to the fairways count
// v392 (Scott): round report – a tee penalty is a red x with a small +1 on the Off the tee pictures, not a red dot
// v393 (Scott): round report page 2 – a tee penalty keeps its hole number in a red ball, with a small x +1 beside it
const CACHE = 'golf-sg-v393';
const ASSETS = ['./', './img/home-bg.webp', './img/oriole.webp', './tour/start.webp', './tour/entry.webp', './tour/green.webp', './tour/score.webp', './tour/rounds.webp', './tour/stats.webp', './tour/review.webp', './tour/mygame.webp', './tour/practice.webp', './tour/improve.webp', './index.html', './styles.css', './sg.js', './baseline.js', './setup.js', './trends.js', './changes.js', './plan.js', './drills.js', './drillart.js', './funfacts.js', './weekahead.js', './birdie.js', './courses.js', './near.js', './bag.js', './wedges.js', './live.js', './sync.js', './share.js', './story.js', './insights.js', './mygame.js', './shortgame.js', './shortgame-ui.js', './ptimer.js', './theme.js', './dark.css', './dispersion.js', './dispersion-ui.js', './replay-anim.js', './putt-replay.js', './putting.js', './reports.js', './tempoval.js', './tempolive.js', './app.js', './config.js', './vendor/jspdf.umd.min.js',
  './manifest.webmanifest', './icons/apple-touch-icon.png', './icons/icon-192.png',
  './icons/icon-512.png', './icons/icon-512-maskable.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
// v95: scoring-page wedge dropdown = whole carry ladder for shots ≤100 yd, no preselect.
// v94: Wedges simple view + Edit button; wedge ladder dropdown on the scoring page for 40–110 yd shots.
// v93: Profile (+ menu) with My Bag and a Wedges chart (wedges.js).
// v92: My Bag (bag.js) – clubs, carries, elevation / temperature estimates.
// v90: "Hole out" box keeps the lie of the shot that went in.
// v89: the scorecard photo scanner is gone – this also deletes its old OCR cache ('pinhigh-ocr-v1') along with older app caches.
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k.indexOf('pinhigh-courselist-') !== 0).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin === location.origin && url.pathname.indexOf('/data/') >= 0) return; // v113: course finder list – the app caches it itself (own cache), never this one
  if (url.origin === location.origin && url.pathname.indexOf('/help/') >= 0) return; // v128: Help video / guide PDF / poster – straight to the network, never cached (keeps install small; lets iPhone Safari make its own Range requests for the video)
  if (url.origin !== location.origin) return; // Microsoft sign-in / Graph and the live-sharing database (firebaseio.com): always straight to the network, never cached
  // A live link (?watch=…) and the files it loads come fresh from the network while online, so family always get the current viewer
  // (even if their installed app is an older version); offline they fall back to the cache.
  if ((e.request.mode === 'navigate' && /[?&]watch=/.test(url.search)) || /[?&]watch=/.test(e.request.referrer || '')) {
    e.respondWith(fetch(e.request, { cache: 'no-store' }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(hit => hit || caches.match('./index.html'))));
    return;
  }
  // config.js (Google client ID, live database) is network-first so editing it takes effect without a new cache version.
  if (url.pathname.endsWith('/config.js')) {
    e.respondWith(fetch(e.request).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./config.js', copy)); return res; })
      .catch(() => caches.match('./config.js')));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).then(res => {
    if (res.ok && new URL(e.request.url).origin === location.origin) {
      const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy));
    }
    return res;
  }).catch(() => caches.match('./index.html'))));
});

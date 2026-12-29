# Pin High (PWA) — formerly "Golf Shot Tracker"

Renamed to **Pin High** (title, home-screen label, header, PDF). Storage keys (`golfsg.*`) and backup files (`golf-rounds-*.json`) are unchanged, so restore keeps working.

Phone web app for tracking every golf shot and strokes gained against a selectable baseline (PGA Tour by default).
Static files only: no backend, no build step. Data is stored on the phone (localStorage).

## Tap-in (v377)
- One place only (Scott): the **Tap-in** key on a putt's *How far to the pin?* – 1 ft, holed, no read or finish asked. Green and the direction before it are entered as always, so the miss keeps its stats. The putt is saved with `tap: 1` and left off Speed by slope (it still counts as a putt, in strokes gained and in the make rates). Older 1 ft putts typed by hand stay on. Tests: `tests/tap-in-focused.js`.
- **Watch:** a Tap-in button on the putt's distance screen; it sends the ordinary `setdist` (1 ft) and `shot` (in) events.

## Putt finish rules (v376)
- **Good speed:** 8 ft and in, up to 12 in long; 9–15 ft, up to 18 in long (short is always a miss for both); 16–29 ft, 1 ft short to 2 ft long; 30 ft and over, within 3 ft short or long. Entered in whole feet, so from 15 ft and in 1 ft long is good and 2 ft is too long. From coaches (Pelz 17 in, AimPoint 6–12 in, Sweeney up to 18 in) for the first two; the other two are a judgment from Tour make and short rates (Broadie, Stagner).
- A miss inside the zone counts as **left / right**, never short or long, but every chart draws it where it really stopped. Nothing extra to enter: Long left / Long right already say it.
- Used by putting.js (`pace`), plan.js, reports.js, insights.js and the putt miss map (`SG.pmissClass`). Replaces the v325 "touch firm" band and the v373 flat 3 ft rule. The Lag putts card still counts first putts from 20 ft+ that stop inside 3 ft, and Round stats' "Lag putts (>10 ft)" count is unchanged.

## Round report, four pages (v374)
- One page (v354) was too short. Page 1 is still the summary; 2 *Tee to green* (every tee shot and approach, strokes gained and proximity by distance); 3 *Short game and putting* (every chip and first putt, by distance, speed by slope); 4 *Hole by hole* (par 3/4/5 and nines, five best and costliest shots, every shot with its strokes gained). Numbers on pages 2–4 are for the round itself, not per 18. Score-only rounds: page 1 alone. Code: `roundDetail()` in reports.js; same file on the coach site.

## Lag speed (v373)
- **Scott's rule:** a lag putt (20 ft+) that finishes within 3 ft had good speed, short or long: it is a left / right miss only. Short and long are counted only outside 3 ft. A ball beside the hole is never long (before v373 it was counted as long).
- Used by the Putting page (Lag putts, speed by slope findings, Why the speed is off), the practice plan, the reports and the round takeaway (insights.js, putts from 15 ft+). Tests: `tests/putting.test.js`, `tests/insights.test.js`.

## Starting on any hole (v372)
- New round › *Not starting on hole 1?* picks the hole (`round.start`, 0-based; missing = hole 1). Order of play is start … 18, 1 … (`SG.holeAfter / holeBefore / firstOpen / holePos`); Resume, next / previous, undo, the watch and live sharing all use it. Holes keep their own numbers, so the scorecard and stats don't change.
- Forgot to pick it? The first hole finished sets it if no other hole has shots, or hole ☰ › *I started on hole n*.
- Started on 10 and played 9: *End round after 9* on hole 18 saves holes 10–18 as a 9-hole round (`round.back`, shown with numbers 10–18). Tests: `tests/start-hole-focused.js`.

## Locked view without a subscription (v372)
- iPhone app only (`payOn()`). Every page opens, but only its top shows; the rest is blurred (`#paypeek`) and doesn't scroll. On those pages only navigation works; anything else opens the subscription screen (`payGate`, a capture-phase click handler: new buttons are locked by default – add navigation to `PAY_NAV`).
- Always open: Home, Settings (backup, CSV export, account, coach sharing), Help, a round already in progress, and a coach's view of athletes. New full pages are blurred unless added to `PAY_OPEN`.
- Practice, tests and tempo sessions sent from the watch wait on the phone and are saved once subscribed. Subscribing returns to the page you were on. Tests: `tests/paywall-peek-focused.js`.

## Subscription check fix (v361)
- **The bug (TestFlight, iOS 27.2):** Apple confirmed the subscription, but `Transaction.currentEntitlements` came back empty, so the 3-second recheck after Subscribe set the app back to free – Settings showed the free-round count and every Start round showed the paywall. Restore failed with SKInternalErrorDomain error 14.
- **StrokewiseStore.swift:** `entitlement()` checks `currentEntitlements`, then the product's subscription status (subscribed / grace period / billing retry, verified, not revoked, paid-through date ahead – in the grace period, the grace period's end), then `Transaction.latest(for:)`, then the paid-through date saved in the Keychain (`subscriptionExpiresMs`). `purchase()` answers straight from the verified transaction (active + expires) and saves that date. Renewals move the date later; a refund (revoked) clears it and answers `revoked: true`. `restore()` runs the check even when `AppStore.sync()` throws and only fails if the check finds nothing.
- **app.js:** an inactive answer never replaces an active status whose paid-through date is still ahead (unless revoked). The subscription is checked when Settings or Settings › Subscription opens, when the paywall opens, and when the app comes back to the foreground; subscribing outside the app while Start round's paywall is open starts the round. The free-round counter (Keychain max) is unchanged. Tests: `tests/paywall-empty-check-focused.js`.

## Putting analysis (v325)
- **My Game › Putting** (a fourth button beside Tests · Trends · Dispersion; putting.js): where putting strokes go and why, against the player's benchmark. **Time frame = My Game's** (30 days · 3 months · Year · All time · last 1–4 rounds · Choose, with a tournament's rounds one tap) – the same choice on both pages (`mgPeriodHTML`, `mgRoundsIn`). **All rounds | Tournaments (n)** keeps only the rounds tagged as a tournament in that time frame.
- **How a miss is read** (finish = the next putt's distance + the direction entered): short = speed; past by up to 18 in, or beside the hole within 2 ft = pace right, so a **line** miss; 2 ft past = a touch firm (shown, blamed on neither); **3 ft+ past = speed**.
- **Breaking putts, 3–15 ft** (read entered, breaks left / right): misses split into pace right / a touch firm / 3 ft+ past / short, plus high vs low side. Half or more speed misses → *speed (too firm / short)*. Mostly pace-right misses → the **start line check** decides: straight (no break) 3–8 footers made at least as often as the benchmark (within 5 points) → **green reading**; 12+ points under → **start line**; in between → *the line, likely some of both*. Needs 6 straight putts and 4 breaking misses before it names a cause. Low side → "play more break"; high side → "play less break, or a touch firm".
- **Speed by slope**, four distance chips, each with its own job and green zone: **3–8 ft** *Get it to the hole – short never goes in* (past, up to 18 in) · **8–15 ft** *Give it a real chance* (past, up to 2 ft) · **15–30 ft** *Give it a chance without a 3-putt* (1 ft short to 2 ft past) · **30 ft+** *Two-putt* (within 3 ft either side – pros leave about half their 40-footers short on purpose). Each dot is a putt (green = in the zone or holed, amber = short, red = past), a tick for each slope's average, *In the zone: x of n* and *short of the hole: x of n misses*. A range where downhill runs past and uphill comes up short says so (or the reverse: too much correction). **Short putts dying short** (finding): half or more of the 3–8 ft misses never reached the hole. The cause checks still use putts from 8 ft+.
- Also: strokes gained a round by distance (the Stats bands), straight vs breaking, uphill / flat / downhill; lag (first putts 20 ft+: inside 3 ft, 3-putts, average leave, short / past); how many putts have the read entered.
- **Why the speed is off** (only when a speed pattern shows: a slope, lag leaning one way, or breaking misses on speed). Each cause is checked against the marks that tell it apart, using putts from 8 ft+ (errors as a share of the putt's length): **over-reading the slope** (downhill short and uphill long, flat fine – also flagged as *Over-adjusting for slope*); **pressure / confidence** (misses 1 ft+ and 25 %+ bigger in tournaments than other rounds, overall or on one slope, or 3–8 footers 15 points worse in tournaments); **not scaling the stroke** (8 %+ past from 8–15 ft and 8 %+ short from the longest band – 15–25 / 25+ ft – plus *same speed uphill and downhill*); **green-speed calibration** (the miss differs by 20 %+ between courses with 5+ putts each, or holes 1–3 miss 30 % more than the rest; a steady overall lean then adds a sign); **consistency – strike or tempo** (scatter of 30 %+ both short and long with no lean; rounds can't tell strike from tempo – the watch will). The newest short game test with all three speed ladders adds evidence. 2+ signs = **Likely**, 1 = **Possible**; nothing is named without a sign, and when nothing is likely the card says so and names the test that would tell. Each cause has a *Try:* drill. (v325 first had *tempo* and *stroke length*: scatter is more often strike than tempo, and a steady offset is more often the greens than the stroke.)
- **Practice plan** (plan.js `puttFindings`): the plan reads the same analysis over the last 120 days – *Short putts – pace past the hole* (half or more of the 3–8 ft misses short), *Short putts – start line* (straight 3–8 footers 12+ points under the benchmark with line misses at least half of them – mostly-short misses are pace, not line) and each **likely** speed cause as a Lag item: *Speed – scale the stroke to the distance*, *Uphill / downhill speed – too much correction*, *Speed under pressure*, *Speed – calibrate to the greens before you play*, *Speed – centred strike and steady tempo* (all pick speed drills first). A likely cause replaces the plain "Lag speed – finishing short / long" item – it says why. No green reading in the plan at all (Scott): the new *green reading* finding isn't sent, and the older v202 *Reading break – missing high / low* item and the short game test's breaking-putt note are gone from the plan too – both still show on the Putting page and the test. The High-side apex drill stays in the drill library.
- Findings are ordered by how much they matter; a specific cause (read, start line, a slope) comes before lag in general. Each says what to practice. Tests: tests/putting.test.js, tests/putting-focused.js.

## First-run setup + baseline profile (v305)
- A new phone opens on a setup flow (setup.js) in the watch look – black, grey buttons, watch green for what's picked: **Welcome** (with *I coach athletes*) → **Sign in** (optional; *Continue with Apple*, Google only ever alongside Apple – not wired yet, so not shown) → **About you** (name, handicap index with **+** for plus handicaps, or *No handicap / not sure* with an optional usual 18-hole score; *Have a coach code?*) → **How you track** → **Your practice today** (sessions and hours a week; Range, Putting, Chipping, Bunker, Wedges) → **My Bag** (carry for each club, optional total, ✕ to skip a club, *Skip for now*) → **Your practice plan** (Every shot + improve only: the week by group and the first three things to practice) → **Building your profile** (a ring that fills with the %, ticking off what it does) → Home, then the short tour.
- **Baseline** (baseline.js): the answers are saved as a dated record per player (`golfsg.baseline.v1`: `first`, `cur`, `hist`). The first one is kept for good; Settings › **Your baseline** › Handicap / Practice / My Bag adds a new dated record, and *Since your first baseline* shows what changed.
- From a handicap: usual score ≈ 72 + h + 2 + 0.1h; strokes lost to scratch ≈ 1.1 × h plus the benchmark's edge over scratch (PGA 5, LPGA 4, D1 men 2.5, D1 women 2, scratch 0), split by area like Broadie's studies (driving 24%, irons 28%, wedges 12%, chipping 12%, bunker 5%, lag 11%, short putts 8%). Not sure + a usual score → h ≈ (score − 74) / 1.1.
- **Trends start on day one**: the baseline is a diamond at its date and counts as 3 rounds, fading with each round (2.5 after one, 1.5 after three, gone after six), so the first round can't swing a line on its own. The practice "normal week" starts from the baseline's hours by area and hands over to logged practice over 4 weeks. Short game tests blend in as before.
- **Practice plan**: before rounds, the need per area comes from the baseline (80% at first, fading to 0 by round 6), its biggest leak gets the spare time, and the weekly budget starts from the hours given in setup (the existing "typical week").
- **Account** (Settings): *Continue with Apple* → Firebase `signInWithIdp` (raw nonce to Firebase, its SHA-256 to Apple). With a coach link, Apple is linked to the same device account; otherwise the player gets a "self" link that backs up rounds, tests, practice and the baseline to `/data/<uid>`; signing in on a new iPhone brings them back. **Delete account**: a fresh Apple authorization code → Firebase `v2/accounts:revokeToken` (revokes the Apple token), then `/data/<uid>`, the team membership and the account are deleted and the player's data is erased from the phone.
- iPhone app: `appleSignIn` / `appleAvailable` in the watch plugin (StrokewiseAppleSignIn.swift). Off until **STROKEWISE_APPLE_SIGNIN=1** in codemagic.yaml – that needs the *Sign in with Apple* capability on the App ID com.strokewise.app (regenerate the profile) and Apple enabled as a provider in the Firebase console (Services ID, Team ID, Key ID and the .p8 key, so revoke works).
- Permissions in context: location is only asked from *Find courses near me* (the screen says why first) with a clearer purpose string; Photos is add-only now (the full-library string is gone).

## Trends on real dates (v258)
- Every round is its own dot on its own day – gold for a tournament, open for other rounds – and tapping one shows the date, course, its number and the last-3 average then. "Today" is drawn on today's date, not the Monday of the week.
- The dashed line now starts from the average of the last 3 rounds (where the solid line ends). Before, it started from a long weighted average, so older rounds could pull the forecast a stroke or more away from recent play.
- Practice is a smooth daily line (hours a week; each day's practice halves after 3 days, like the Practice page). Days with a round, and a day between two round days, hold it flat – playing is practice – and a half-finished week can no longer read as a drop. The practice comparison behind the forecast uses the same line (last 14 days against the normal level since practice began).
- trends.js: `dailyPractice`, `roundPoints`; each card carries `pts` (rounds) and `pd` (daily practice); `analyse` takes `form`, `nowX`, `normX` from the caller.

## Proximity by distance, tidied (v257)
- Distance buttons are now **All · Under 120 · 120–169 · 170+**, the same groups and colours (white, red, blue) as the Dispersion map. The busiest group opens first. One exact yardage is in the **One distance…** list (only yardages with shots).
- All: each dot and line is coloured by its group, with one dashed benchmark ring per group; where the dot sits shows on or off the green. A single group: blue = hit, red = missed, as before.
- Miss labels and the benchmark label are off the map – tap any dot for its distance, lie, hole and where it was hit from. The benchmark picker sits under the map with the average it draws.
- Three number boxes (the shot count is in the headline), a soft amber warning, round ✕, lie buttons with no shots hidden, lighter lines. The PDF report is unchanged.

## Dispersion for a coach's athlete (v255)
- A coach viewing an athlete in the app saw "No finished rounds yet" on Dispersion › Rounds / Pin location: the page picked the phone owner's name instead of the athlete's. It now always uses a name on the page (the athlete).

## Leave a hole out of stats (v254)
- The scorecard has an **In stats** row: tap a hole's ✓ to make it ✗ (and back). The hole's score still counts in the round – score, to par, scoring average – but it is left out of strokes gained, putts, greens, fairways, My Game, Stats, Trends, the practice plan, the round takeaway and Dispersion. The round page says which holes are left out.
- Stored as `nostats: true` on the hole. `SG.summarize` gives `S.statHoles` (the holes that count) and `S.offHoles`; per-18 stats scale by `statHoles`, and analysed holes carry `off: true`.

## Club on the Apple Watch (v253)
- The watch hole screen has a **Club** chip above "Where did it finish?". It is pre-picked: Driver off the tee on a par 4 or 5, otherwise the club in My Bag whose carry (for today's conditions when that's on) is nearest the distance to the pin. Tap it for the club list (Digital Crown scrolls, one tap picks, or No club). Putts from the green have no club.
- The club goes with the shot and lands in that stroke's Club box on the phone (a changed club clears its old wedge-matrix details). The phone sends the bag to the watch with the round (native/watch-core.js `clubs`, `rows[].club`; Swift: `ClubInfo`, `Row.club`, `WatchEvent.club`, `Rules.suggestClub`, `ClubScreen`).

## Dispersion: everything stays on screen (v250)
- The zoomed-in view fits every ball and the whole 8-of-10 ring (below the label), zooming out to at most half the usual size; a ball still outside that (a shank) is drawn pinned to the edge. Approach strategy's green also zooms to fit every ball (and where they slide from when you switch Aim), and its label is gone – it covered shots, and the line under the picture says the same.

## Dispersion: Pin location as its own view (v249)
- The toggle at the top is now **Club · sim | Rounds | Pin location**. Pin location swaps the distance chips for a compact 3 × 3 grid right above the picture, so a tap replays that pin without scrolling (opens on the most-played pin).

## Dispersion chips: » for more (v248)
- The distance and club chips on Dispersion stay on one line; a » on the right shows when there are more (tap it to scroll), and the chosen chip is scrolled into view.
- Rounds view: no green is drawn – round shots are measured from the target (the pin), so it's rings every 15 ft and the real hit (white) / miss (red) spots.
- Rounds view: a **By pin location** 3 × 3 grid – every approach from the fairway or a tee, all distances, grouped by the hole's pin location (⛳): strokes gained a shot, shots and greens %. Tap a pin to see where those shots finished; a distance chip goes back. Holes with no pin location are counted in a note.
- Tapping a pin location: the standard green with the flag at that pin; shots are coloured by distance in (white under 120, red 120–169, blue 170+, ball and tracer the same), fly from their own distances and play in that order; on / off the drawn green matches where each really finished (a dot is slid along its line across the edge when they disagree).

## Dispersion by club, and from rounds (v247)
- A toggle at the top: **Club · sim** (sim shots grouped by club – how far a club goes changes with the conditions; each shot is still measured from its own target, and the page's yardage is that club's target) or **Rounds · by distance** (every approach from the fairway or a tee in finished rounds, 10-yard buckets, All rounds / Tournaments; placed by distance left + the direction entered; shows on-green %, median to the pin, strokes gained a shot and the short / long / left / right split). Rounds mode has no 9-pin grid – those finishes already include the aim, the roll and the real pin.
- Manual entry now needs a club.
- Approach strategy: an **Aim** switch under the pin grid – At the flag / **Most greens** (the aim point on the green that hits the most greens, ties to the better strokes gained) / **Best SG** (fewest strokes). Switching slides the pattern and its circle to the new aim (◎). The club chips are repeated at the top of the card.
- Best aim is steadier: aims are tried every 2 yd from the flag, 800 balls per pin (was 400), and any aim within 0.03 a shot of the very best counts as a tie – a tie goes to the flag, else to the aim that hits the most greens (a near-tie used to pick odd spots, like 4 yd short of a front pin).

## Sim dispersion for coaches (v246)
- Sim sessions now go to the coach link with rounds, tests and practice (`sim` in the snapshot, `/data/<uid>/sim/<id>`). A coach viewing an athlete in the app sees Dispersion read-only (no import, enter shots or delete); the coach website (strokewise.app/coach) has a Dispersion tab with the same screens.
- `dispersion-ui.js` takes `env.readOnly()` and `env.embed` (no top bar) for those views.

## Sim dispersion (v245)
- My Game › **Dispersion** (back with ‹ My Game; + › Add sim shots opens it at the sessions): bring in launch-monitor shots – **Import CSV** (GCQuad or any export: pick the Club / Carry / Total / Offline columns, "5.2 L" style offline is read, meters converted) or **Enter shots** (carry + offline L/R). Each club gets a target, rounded to 10 yd; shots go to that bucket (140, 150, …). Saved per player in `golfsg.sim.v1` and in backups (`sim`).
- The pattern is where the ball **landed** around the target (carry by default, Total optional). An animation flies 50 balls from the yardage (your real shots first, then more with the same shape), zooms to the green and draws the shape that holds 8 of 10 shots. White = on the green, red = missed. **Play all 9 pins** plays it to each pin.
- **Approach strategy** (a 3 × 3 grid; tap a pin and the green below shows the 50 balls falling in and hopping where they land, then the shape and ◎ best aim): the pattern aimed at each of 9 pins on a standard 26 × 32 yd green (bunkers front right, left, back right); each ball played from where it landed against the player's benchmark. Green = attack, red = play away. **Best aim** finds the spot on the green that loses the fewest strokes.
- **Course conditions** widen the sim pattern (+15%, +30%, or **Tourney**: sized from the player's tournament approaches from that distance, 5+ needed). Engine: `dispersion.js` (tested in tests/dispersion-focused.js); screens: `dispersion-ui.js`.

## Help: the tour, a new guide (v243)
- Help (☰ › Help) has Get started steps for how you track, **Take the tour** (moved from Settings) and **Read the guide** – a new 15-page PDF of the current app (help/Strokewise-Guide.pdf, built by dev/guide.js then dev/guide-pdf.js). The old video and the Pin High how-to PDF are gone.
- The tour's How you improve page shows the Trends putting chart: strokes gained a round above practice a week.

## Three ways to track, and a first-run tour (v242)
- After "I play", a new player picks **Score only** (score + optional putts per hole, kept for history), **Every shot – strokes gained**, or **Every shot + improve** (strokes gained plus tests and the weekly practice plan). Change it any time in Settings → Track.
- Score only: a simple hole screen (− / + score, putts 0–4+, Save · next hole, Finish after 9), a scorecard with putts and greens, and a Stats page with average, best, putts and greens. Greens in regulation come from score − putts ≤ par − 2. Score-only rounds stay out of strokes gained, My Game and the practice plan.
- The tour shows once after setup and from Help → Take the tour: entering a round (phone and watch), your rounds, and – by setup – stats, reviewing a round, strokes gained and how the improvement loop works (find → confirm → practice → adjust each Monday). Pictures are in tour/ (made by dev/tour-shots.js); the watch page is drawn until real watch screenshots replace it.

## Coach sharing sends sooner (v241)

Practice, rounds and tests now go to the coach link **within a second** of saving (was ~4 s), **straight away when you leave the app** (home, lock, switch apps – small sends use `keepalive` so they finish as the app goes to the background), and a send that failed for lack of signal is **retried every 30 s** while the app is open (as well as when it's reopened or the signal comes back). Before, closing the app right after logging left the practice waiting on the phone until the app was opened again.

## Where's the pin? on the watch (v233)

On the **Apple Watch**, when a shot from off the green finishes **on the green** (tap Green) and that hole has no pin position yet, a **Where's the pin?** screen comes next: a 3×3 green, back at the top. **One tap** picks it and the flow carries on (Direction → distance → Confirm); **Skip** carries on without it and won't ask again on that hole. The pin goes to the phone with the shot (`pin` on the shot event, `native/watch-core.js`) and is set only if the hole has none – the phone's own ⛳ pin button still sets or changes it. The phone sends each hole's pin to the watch, so it never asks for a hole that already has one.

## How a hole is entered (v3)
Each hole is a table. ONE ROW = ONE STROKE, hit from that row's Dist/Loc. Row 1 = Tee (hole length).
Dist = yards to the pin (feet on the green). Loc = where the ball was: Fairway, Rough, Bunker, Green, Hazard,
OB re-hit, In the hole, In the hole (chip/shot), Deep rough, Trees. The LAST row is "In the hole" with the
distance of the putt/shot that went in. LRSO = how the previous shot missed. P = +1 penalty to get here.
Score = rows + penalties. "Finish hole" is enabled only when every row is complete; "Edit this hole" reopens it.
Older saves are migrated automatically (a v2 "In the hole" row without a distance reopens the hole until filled).
Holed from off the green (v90): tick "Hole out" on the row of the shot that went in (any row but the first). Its Loc
(e.g. Rough, 25 yd) is kept, so strokes gained counts that shot from where it was really hit. Only one row per hole
can be ticked; rows after it are removed (with a confirm). Old "In the hole (chip/shot)" rows still work as before.

## Baselines (v4)
Pick a baseline per round (PGA Tour, LPGA Tour, D1 college men, D1 college women, scratch men, scratch women).
On the summary you can switch it for any saved round (instant recalculation) and see the same round
vs all six baselines side by side. Only the PGA Tour table is published (Broadie 2011, Table 9; putting from
Every Shot Counts Table 3.10). The other five are ESTIMATED: per-round gaps from SwingU/ShotByShot
(scratch men 5.5 strokes behind Tour: 2.5 tee / 1.5 approach / 0.5 short / 1.0 putting) scaled by Clippd's
Player Quality ladder, then spread over the PGA table. Full sources, method and caveats: in-app
"About the numbers" and the BASELINES comment in `sg.js`.

## Practice page, top down: your week ahead · your game and your training (v221)

The Practice page now reads from the big picture down:

1. **Your week ahead** (`weekahead.js` → `WA.ahead`) – shown the first time you open Practice on or after Monday, until you close it (✕), tap **Start this week** (opens today's session), or log practice that week. A round later in the week that moves any area's target by 15+ min brings it back, marked "Updated after Wednesday's round".
   - **What's working / what slipped:** last week's rounds by part of the game (putting, short game, wedges, full swing) against your 3-month normal; ±0.5 strokes a round to count. "Paying off" only when that part got clearly more practice in the two weeks around the round.
   - **This week's targets** with what changed from last week's plan (the plan as it stood last Monday): ▲ more time, −5m less, **keep going** for an area improving because of the practice.
   - **Why:** one plain sentence – e.g. "More wedges after Sunday's round. Putting stays high – practice takes a few weeks to show fully in your rounds."
   - Not shown with recommendations off, in coach view, or before the first round.
2. **Your game and your training** (`WA.gaps`) – per skill: strokes lost a round (My Game, last 3 months), practice a week (last 4 weeks) and an arrow: ↑ better / → no change yet / ↓ worse (last 30 days of rounds against the months before; ±0.3 a round). The headline names the biggest mismatch. Replaces the "Strokes lost vs practice time" % card.
3. **This week** – the practice list and the weekly target bars (unchanged).
4. **More** – Recent practice and Playing and practice by week, one tap away.

**Tournament vs practice** moved to Stats (it compares rounds, not training).

## 9-hole rounds (v219)

- On **hole 9**, while holes 10–18 are untouched, **⛳ End round after 9 – see stats** sits under Finish hole. It finishes hole 9 if it's complete, saves the round as a 9-hole round and opens Round stats.
- A 9-hole round counts like any other:
  - **Strokes gained** (My Game, the practice plan, Trends) are per hole, so 9 holes count as half a round of evidence.
  - **Scores** for averages and the Trends score line use the 18-hole equivalent (the 9-hole score doubled), at half weight in Trends.
  - Rounds list shows 9 holes, not "unfinished". Handicap differentials stay 18-hole only.
- v220: "untouched" means no shots entered and not finished – a course fills in every tee yardage, which no longer hides the button. Works on a round already saved too: Rounds → the round → hole 9.
- Changed your mind? Open the round on hole 9 → **Add the back 9 ⊕** brings holes 10–18 back.

## Trends: a look back, no forecast (v344–v345)

The 3-week forecast is gone from the whole app (Scott: not that useful), and so is its maths. Sections below that describe a forecast are history.

- `trends.js`: every round as a dot, the average of the last 3, the daily practice line, lessons. `TRENDS.look(pts, total)` compares the last 3 rounds with up to 10 before them (needs 6 rounds; the setup baseline is left out). Within half the usual round-to-round swing (at least 0.75 for the score, 0.15 strokes gained) = steady.
- The Home card, "Keep an eye on", the practice plan (×1.3 for an area that slipped) and the coach's "slipping" tag all use `look`. The plan's ×1.1 for "responds to practice" came from the forecast and is gone.

## Trends: one dashed line, 3 weeks out (v218)

The forecast is now a single dashed line running 3 weeks past today (a week beyond the ~2-week practice lag). No shaded band, no confidence labels, no ± practice lines, no "with more / with less". Under each chart, a **Why** line says what's moving it.

- **Where you are (the solid line):** recent strokes gained, newest rounds counting most (half-life 4 rounds). Tournament rounds count fully, practice rounds half (open dots).
- **Short-game test – γ (gamma):** the share of an area's line that comes from your last test. 50% on the test day, easing to 25% at 4 weeks and staying there until the next test.
- **Practice time:** the last 2 weeks against your normal week, ramping in over 2 weeks. Worth 0.1 strokes per round per extra weekly hour to start (0.25 for the score); your own history (practice 2 weeks before each round) takes over as it builds. Never predicted to hurt.
- **Room to improve:** in an area where you lose strokes (rounds and test together), extra practice counts up to double.
- **Feel:** a light nudge – a great fortnight counts like a fifth of an extra hour.
- The line starts after 3 rounds. Practice off → rounds and test only.

## I play / I coach (v217)

- **First screen** on a new phone: **I play** or **I coach** (shown once, only when coach sharing is switched on).
  - **I play** → name, the two practice switches, and an optional **Have a coach code?** box.
  - **I coach** → create a coach account or sign in → the **Athletes** screen. Cancel goes back to the first screen.
- **Athletes:** **+ Invite** in the top bar; a big **Invite your first athlete** button when the list is empty; team code below.
- **Invite link** (`?team=CODE`): a set-up phone goes straight to **Share with Coach …?**; a new phone asks the name first with the code already filled in.

## Practice by the week, and practice by the day (v216)

- **What to practice next** now follows this week. Each area has a weekly target. Areas still short of it go to the top, the furthest behind first; areas that have met it drop off. Half of last week's shortfall carries over. Any practice you log counts, whether or not you started it from the list, and an area you practiced today moves down for the rest of the day.
- **This week:** tap a day on the chart to see that day's practice as a short recap – area, minutes, kind and how it went.
- **Recent practice:** one line per day (date, total, areas). Tap to open it; each entry has **Edit** (date, minutes, kind, how it went) and **×** (asks before deleting). "Show earlier days" adds more.

## Log practice / Practice recommendations (v215)

Two switches replace the single Practice plan on/off – asked when a new player is added, and in Settings and at the bottom of the Practice page:

- **Log practice** – the practice log, My Practice charts, the week card, practice comparisons and practice in Trends. Off = just stats (as v209).
- **Practice recommendations** – the Practice next list, Start a session, weekly targets, tournament sharpening and practice advice ("Practice more irons", "a little practice there would help"). Needs Log practice; off = see everything you practice and how it compares, with no advice.

Stored per player as 'full' (both on), 'log' (logging only) or 'stats' (neither).

## Coach sharing switched on (v214)

config.js now has the Firebase project's Web API key, so **Coach** shows in Settings (I'm a coach / Connect to a coach).

## New address: app.strokewise.app (v213)

The app now lives at **https://app.strokewise.app/** (GitHub Pages custom domain, `CNAME`); the home page, privacy policy and support pages are at **https://strokewise.app/** (repository strokewise-site). The old scottleland-glitch.github.io address redirects to the new one. Live-share links and coach invite links use the new address. Saved rounds belong to the address they were saved at, so each person moves them once: Back up rounds on the old address before the switch, Restore from backup on the new one.

## Coach sharing (v212)

Athletes connect to a coach once with a team code; from then on their rounds, short game tests, practice and lessons reach the coach by themselves. The coach just taps a name.

- **Athlete:** Settings → Coach → **Connect to a coach** → enter the code (or tap the coach's invite link) → see who the coach is and what's shared → I'm 18 or older / I'm under 18 and a parent or guardian agrees → **Share**. No sign-up: each player on the phone gets a quiet device account. Every change goes up a few seconds later (offline → it waits and goes next time). **Stop sharing** deletes the online copy.
- **Coach:** Settings → Coach → **I'm a coach** → name, team name, email, password → the **Athletes** screen: team code + Invite, one card per athlete (average of the last 5 rounds with its direction, what came in and when, **New** until opened, and flags: an area slipping, short game test due, no rounds in 3 weeks, lesson homework). Tap a card → that athlete's My Game, Rounds, Trends and Stats, read-only; the header **‹ Athletes · Name ▾** switches athletes on the same screen (or swipe it). The app opens on Athletes for a signed-in coach; the list is kept on the phone (IndexedDB) so it shows at once and works without a signal.
- **Remove from team:** on an athlete's pages, the name drop-down ends with *Remove … from team* (with a confirm). The athlete's phone notices on its next send, stops sending, deletes its online copy, and Settings says the coach removed them; their rounds stay on their phone and they can rejoin with the code.
- **Coach account:** sign in on any device (phone, laptop); Change password, Forgot password (Firebase emails a reset link), Sign out, Delete coach account (removes the team and its code).
- **How:** `sync.js` talks to Firebase over plain REST – Authentication for sign-in, the Realtime Database (the same one as live sharing) for data. `database.rules.json`: an athlete writes only their own data; a coach reads only their own team's athletes; nobody else reads anything. Items are stored as JSON text so they come back exactly as sent.
- **Switched on by** `firebaseKey` in config.js (the project's public Web API key). Empty = hidden.
- Tests: `tests/sync.test.js` and `tests/coach-focused.js` run against `tests/fakefirebase.js`, a local stand-in that checks access the same way as the rules.

## iPhone app (Capacitor)

The iPhone app is the same web app, bundled inside a native app with [Capacitor](https://capacitorjs.com) so it works fully offline and uses iOS's own share sheet. The website is unchanged and needs none of this.

- **App:** Strokewise · bundle ID `com.strokewise.app` · iPhone only, portrait · version 1.0
- **What's different in the app:** sharing goes through the Share + Filesystem plugins (`native/native.js`); no service worker (the files are already on the phone); web requests go through Capacitor's native HTTP. Back up rounds with the share sheet (Save to Files).
- **Files:** `package.json`, `capacitor.config.json`, `codemagic.yaml`, `native/` (build scripts, `native.js`, icon and splash). `www/`, `ios/` and `node_modules/` are made on the build Mac and not kept in the repo.
- **Building:** on Codemagic (free plan, no Mac needed): `npm install` → `native/ios-setup.sh` (copies the web app into `www/`, creates the iOS project, icon, splash, Info.plist settings) → signed build → TestFlight. Started by hand.
- **Updates:** each change to the iPhone app needs a new Codemagic build and, for the App Store, Apple's review (usually 1–2 days). The website still updates the moment it's pushed.
- **Data:** the app and the website keep separate rounds. Move them once with Back up rounds (file) → open the file in the app.

## My Practice: this week, 30 days, 3 months (v211)

The My Practice card on My Game now has three pages – swipe between them, tap for full screen (swipe down or ✕ to close):

1. **This week** (first) – real minutes per skill, Monday to today, against last week. "New week" on a Monday before anything is logged.
2. **Last 30 days** – average a week per skill (matches the monthly test), against the 30 days before.
3. **Last 3 months** – average a week per skill, against the 3 months before.

Each page shows the same dashed benchmark ring (your benchmark group's week), so they compare directly. The plain amounts replace the old fading "practice level" on this card – easier to read, and the pages themselves show whether practice is building or fading. Your typical week fills in the 30-day and 3-month pages for the days before you entered it (less anything already logged); this week is real logs only.

## Practice level starts from your typical week (v210)

The My Practice level (the radar on My Game) is a 6-week rolling average, so a few logged sessions used to read as a tiny level even for someone who practices a lot. It now starts from "your typical week":

- Your typical week counts as your practice up to the day you entered it (less anything you'd already logged in the 8 weeks before, so nothing counts twice).
- From that day it hands over to your real logs over 4 weeks – the same as the practice plan's time budget.
- It's split across skills like your benchmark group's practice until your logs show your own split.
- "This week's pace" is still real logs only.

## Just stats, or stats + practice (v209)

Each player chooses how they use Strokewise:

- **Track my stats** – rounds, strokes gained, My Game, Trends and fun facts. No practice list, practice nudges or test reminders.
- **Stats + practice plan** – everything, as before (the default).

It's asked once on first launch (in "Who's playing?") and can be changed any time in Settings or at the bottom of the Practice page. Turning practice off only hides it – nothing is deleted.

With practice off:
- Trends takes the Practice spot in the tab bar, and the + starts a new round straight away.
- Trends forecasts from your rounds alone, without the practice half of each chart.
- My Game drops the My Practice card.
- Home's card rotates fun facts, all from your own rounds, each only when there's enough data behind it: "Make 80% from 5–10 ft → 0.9 strokes a round", "One fewer 3-putt a round = a stroke", last round's best in N rounds, the longest putt holed this month, a streak under a round number, your last 5 rounds against the 5 before (only when better), the best part of your game, and "Halve your 3 biggest leaks → N strokes a round".

## Practice balance (v208)

The practice plan now balances the week across four groups – Putting, Short game, Wedges and Full swing – so no part of your game fades:

- Every group gets at least 20% of your practice time.
- The spare 20% goes to your biggest leak (40/20/20/20). Two leaks split it (30/30/20/20).
- The extra fades a step a week: 40 → 35 → 30 → back to an even 25.
- A new round or test that still shows the same leak tops it back up. Lesson homework counts as a leak while it's active.
- Inside a group, time still goes by need (lag vs short putts, chipping vs bunker, driving vs irons); every area keeps at least a quarter of its group.
- A big tournament's sharpening week leans the spare toward putting and short game, but nothing drops below 20%.
- The This week card says which group has extra time and when it eases back.

## This week full screen (v207)
- Tap the This week card (anywhere but its ‹ › arrows) and it fills the screen: bigger type, taller charts, the same three
  views swiping left / right. Close it with a swipe down (from the top of the card, a mostly-down drag of 90 px+), the ✕ in
  the corner, or Back. While open the page behind doesn't scroll and the tab bar hides. The card moves onto `<body>` when it
  opens, so iPhone Safari pins it to the screen.

## This week: swipe for the days and the last 3 months (v206)
- Scott: words fell off the card. Times are short now ("1h 5m / 3h 10m"), the header doesn't wrap, the minutes column sizes
  to fit.
- The card swipes (scroll-snap; dots under it follow): **1** the bars per area against their targets · **2** each day of the
  week (Mon–Sun, the ‹ › week), a vertical bar stacked by group with the day's total on top · **3** the last 3 months by week, a
  stacked area by group – its top edge is the total – with the dashed weekly target, 🏆 on tournament weeks and a purple
  dashed line on lesson weeks.
- Four groups, one colour each, on both charts: **Putting** (lag + short putts) · **Short game** (chipping + bunker) ·
  **Wedges** · **Full swing** (driving + irons). A line per area was too busy over 13 weeks; the stacked area shows the total
  and the mix in one shape.

## Start a session, your typical week, this week's bars (v205)
- **Your typical week** (asked on the Practice page until there are four weeks of logging; Skip, or edit later from the plan
  header): practice hours a week (½ h steps) and rounds a month. The plan's weekly time starts from it, and real logs take
  over by how many days they cover – a week of logging is ¼ real, four weeks all real ("About 3 h a week ›"). Rounds a month
  gives the Trends countdown a pace on Home ("About 2 weeks at your usual 4 rounds a month").
- **▶ Start a session** (beside **+ Log practice**): "How much time do you have?" – 15 · 30 · 45 · 1 h · 1 h 30 or your own
  minutes (10+). Today's session comes from the top of Practice next: at most 3 items, at least 10 min each, split by what
  they're owed, adding up exactly (`PLAN.session`). Optional how-it-went per item; **Log this session** saves it all in one tap.
- **This week** (Monday–Sunday, `PLAN.week`): a horizontal bar per area – minutes done – with a line at its target (its share of
  your week, from what your game needs); ✓ when reached; "2 h 58 min of 3 h 45 min"; ‹ › through earlier weeks; six dots for
  the last six weeks (filled = hit the total, half = 70 %+).

## Practice next: never empty, says how it works (v204)
- Scott saw an empty list with nothing to tap: with a light 30-day average every area's share is a few minutes, so almost
  nothing passed the "owed 5+ min" bar, and the "You're ahead" message had no buttons. Now an area is due when it's owed more
  than 40 % of its own weekly share (or 5 min), the list always has at least 3 items with **Log** – the extras under **When you
  have time** – and "You're ahead this week 👍 – if you have time, these help most" when nothing is overdue.
- A line on top: "Start at the top whenever you have time, then tap Log. Skip one and it moves up; do it and it drops down."
  (The old Plan button is gone – the list is on the Practice page itself.)

## The practice plan: "Practice next" (v203)
- Not a weekly schedule – a ranked list on the Practice page (`plan.js`, `planCardHTML`): each item an area, one focus, minutes,
  a one-line reason, and **Log** (opens the log sheet on that area with the minutes in). Do the top one whenever you have time.
- **Need:** strokes lost per round against your benchmark per area – recent rounds count more (half-life 45 days), tournament
  rounds ×1.5, few shots pulled toward even – blended with the last short game test (counts 60 %, fading to nothing over 6 weeks).
- **Cause:** pattern detectors on your rounds – tee shots missing left / right, penalties off the tee, approaches and wedges
  finishing short / long or missing left / right, chips short / long, bunker shots staying in, lag speed (and downhill / uphill
  speed), short putts' start line, breaking putts missed on the high / low side (needs the putt's read, v202) – and the test's
  notes. A lean needs 65 %+ of enough shots; rounds and test agreeing add "– and your test agrees". No pattern: "About 2.7
  strokes a round lost here", or "Not practiced in 12 days – a little keeps it sharp".
- **Momentum and feel:** slipping in Trends ×1.3, an area that responds to practice ×1.1, two "off" sessions ×1.1; "great" every
  time on plain reps → "try a game or pressure version".
- **Coach homework** stays at the top – one item per lesson with its areas – for 4 weeks after a big change, 2 after a fine-tune.
- **Time:** your average week over the last 30 days (2 h until there's enough logged). Each area gets a share by need (at least 5 %,
  at most 40 %; coach homework at least 30 % between them). Owed time = the last 14 days of its share (recent days count more,
  half-life 7 days) minus what you did there; a session of 75 min+ counts ×0.85. Credit is capped at a week of the share. Items
  owed over 5 min are listed (5 at most), the rest show as "✓ … today" or done this week; nothing owed → "You're ahead this week 👍".
- **Next tournament** (date + Big / Regular, per player): Big within 7 days → "sharpening" – putting ×1.5, chipping and wedges
  ×1.3, driving ×0.6, irons ×0.7 (order and minutes), long-game sessions ≤ 15 min, no big-change homework; the day before and the
  day itself get a light warm-up message. Regular → "practice as normal".

## The read of a putt (v202)
- A putt's shot card has **The putt**: a 3×3 pad – rows Uphill / Flat / Downhill, columns Breaks left / Straight / Breaks
  right ("breaks right" = the ball curves right as you look at the hole). One tap records both; the heading says it
  ("Downhill, breaks right"); tap it again to clear. Shown on the first putt of the hole and any putt over 3 ft.
- Optional – blank means not entered, never "flat". Saved on the row the putt is played from (`row.rd = 'down-r'`, slope
  `up|flat|down`, break `l|s|r`) and carried onto the analysed putt (`shot.rd`) for Stats and the practice plan: misses on the
  high or low side, speed by slope, make rate by type.

## Home card: the forecast in plain words, "keep an eye on" (v201)
- The Trends message compares the 5-week score forecast with your score now and never says "up" or "down" (a lower score is
  better play): **Holding steady around 78** (within ¾ of a stroke), **Improving – about 77 by Dec 14, from 79 now**, or
  **Slipping a little – about 81 by Dec 14, from 79 now**. Under it: "An early read – it sharpens with every round" (low
  confidence) or "Getting clearer with every round" (medium); nothing once confidence is high.
- **Keep an eye on chipping** – "It's slipping – a little practice there would help" · Log practice: the area whose forecast
  is furthest below its normal, only when it isn't an expected dip after a lesson and confidence isn't low.

## Home: the rotating "next thing" card (v200)
- The My Game shortcut card (now a tab) became a card of what to do next (`homeMsgs` / `homeCardHTML`), only the messages
  that apply, one at a time: **Last round** (a round in the last 3 days – score, course, what stood out · See round) ·
  **My Game** (what costs or gains you most, with the numbers · Log practice; tap the text for My Game) · **Trends** ("N more
  rounds until your first forecast", "Log practice to unlock Trends", or "Heading for about 77 by Dec 14" with its confidence ·
  See Trends) · **Short game test** (never taken, or 4+ weeks since the last · Start test).
- About 7 s each; touching the card pauses it for 15 s (time to tap the button), swiping moves it, dots show how many. With
  "reduce motion" on it doesn't advance by itself. The rotation only swaps classes (no re-render), and it comes back on the
  same message. A round in progress shows Resume round instead of the card.

## Round in progress: always in Rounds, empty one discardable from Home (v199)
- Rounds hid rounds with no shots entered, so an empty round in progress only showed as "Resume round · 0 holes done" on
  Home and couldn't be found in the list. The round in progress is now always listed, and when it is still empty Home shows
  **Discard this empty round** under the Resume pill (asks first, like Discard round in the round's ⋯ menu).

## Pinned tab bar (v198)
- One bar on **Home, My Game, Rounds, Practice and Stats**: **My Game · Rounds · (+) · Practice · Stats** (`tabBarHTML`), the
  current tab highlighted. The raised green **+** in the middle opens New round / Log practice / Short game test (above the
  button) from any tab, so starting a round is always one tap; Home's top-right + is gone (the ☰ stays for My Bag, settings,
  help). The round bar still takes over during a round; the bar hides while the log sheet is open.
- Page buttons moved onto the pages (`quickRowHTML`): My Game – **Tests · Trends** under the title; Practice – a big
  **+ Log practice** with **Report · Trend · Plan** under it (‹ Home, since Practice is a tab); test result – **History · Trend ·
  Report · New test** at the top. Trends and the test pages keep their ‹ back buttons and no tab bar.

## Trends count rounds; tap a week (v197)
- **Rounds, not weeks:** each week's number is still the average of its rounds (a weekend of 87 and 73 is 80), but the week
  counts as two readings (holes ÷ 18, at most 3 a week) in the fit, recent form (halving every 4 rounds), the backtest and
  readiness. The first forecast comes after **4 rounds spread over 3+ weeks**; confidence is low under 6 rounds, medium to 10,
  high after (with 4 backtest checks). The practice effect is shrunk by rounds / (rounds + 6) and the band is
  ×(1 + (10 − rounds) / 6) wide until 10 rounds. Cards say "Low confidence · 5 of 10 rounds", "3 of 4 rounds", "1 more round
  until the first forecast".
- **Tap a week's dot** to list its rounds under the chart: day, course and score (Practice vs score) or that area's strokes
  gained per 18 (areas), with "Week of Nov 2 · average 80". The dot is ringed; tap it again or ✕ to close.

## Trends confidence: lines first, then a band that tightens (v196)
- **Weeks 1–3:** just the lines – strokes gained from rounds and practice by week – with "2 of 4 weeks", a progress bar and
  "2 more weeks with a round until the first forecast". An area with rounds but no practice shows its rounds line and
  "Log … practice to see how it connects".
- **From week 4:** a forecast with a **likely range** (about 2 in 3 weeks land inside): your typical miss from the backtest (your
  week-to-week swing until the backtest has 4 checks), wider further ahead (× √(1 + 0.15 per week)) and wider while there are
  fewer than 10 weeks (× 1 + (10 − weeks) / 6, so twice as wide at 4 weeks). The band's colour is the confidence: **red** under
  6 weeks, **amber** to 10, **green** after (green also needs 4 backtest checks); the card says "Low confidence · 4 of 10 weeks".
- **Early weeks can't fake a link:** the practice effect is shrunk by weeks / (weeks + 4) (×0.5 at 4 weeks, ×0.87 at 26), the lag
  search only goes as far as the data allows (same week at 4 weeks, up to 3 weeks at 9+), the stock model needs 4 backtest
  checks before it can replace the v194 one, and the link strength isn't named while confidence is low ("so far" while medium).
- **No colour for better / worse:** the 25%-more / -less practice paths are thin grey dashed lines with "+N / −N min" labels,
  the numbers aren't coloured, and the red "both slipping" boxes and "heading below normal" tint are gone. Lessons and the
  expected dip after a big change use the lesson purple.

## Trends learn how practice lasts; lessons; how practice felt (v195)
- **Practice has a memory** (`trends.js`). Besides the v194 model (one best lag, a straight line), each area keeps a **practice
  stock**: every week adds that week's practice and the stock fades with a half-life of 2, 4 or 8 weeks. Strokes follow
  log(1 + stock), so the first hours are worth more than the next (diminishing returns). Last month's practice still counts
  (remanence / residual effect), and skill builds and fades at its own pace (hysteresis). **Effective hours** weight how you
  practiced (path dependence): spread over 2 / 3+ days ×1.0 / ×1.05 vs one day ×0.9 (spacing), Game / pressure ×1.15, Mixed ×1,
  Reps ×0.85 (contextual interference). These weights are cautious starting values, not measured ones.
- **The better model wins.** Each model forecasts every past week from the weeks before it; the stock model (at the half-life that
  did best) is used only if it beat the v194 model – otherwise nothing changes. The card says "practice keeps working ~N wk".
- **Lessons:** Log practice has **Practice / Lesson**. A lesson has the day, coach (remembered), Fine-tune or **Big change**
  (Grip, Posture, Setup, Swing plane, Putting stroke, Chipping, Bunker, Other – picking one fills the usual areas), the areas and
  the length (split across the areas; saved as practice entries with `kind: 'lesson'`). A big change halves the old stock in
  those areas and expects a **dip then recovery** (a gamma-shaped curve, deepest about 2 weeks in, mostly gone by 8; its depth
  starts at half a normal week-to-week swing and is learned from your own weeks after big changes). On Trends: a marker at the
  lesson, the dip shaded amber, "expected dip · grip" instead of "heading below normal", and slips inside it are amber, not red.
- **How it went:** two optional taps per area after logging minutes – 😕 Off / 🙂 Okay / 🔥 Great and Reps / Mixed / Game.
  Feel is only used once it has lined up with your next week (Spearman r ≥ 0.3 over 5+ weeks), then as a small nudge that fades.
  Practice that feels great is often the easy kind, so feel alone never counts as better practice.
- **Patience:** one line at the top of Trends ("about 10 weeks … sharper the longer you log"). An area that isn't ready shows
  its history so far, "6 of 10 weeks", a progress bar and "4 more weeks with a round and the forecast unlocks".
  The page bar hides while the log sheet is open (it has its own Save / Cancel).

## Redesign: My Game, Practice, Trends, Test (v194)
- **My Game:** ‹ Home · time frame · last rounds · the four tiles (Score, SG / round, Putts, GIR) · the "costs you most" spider ·
  the practice spider (My Practice) right under it, so the two shapes can be compared · Course vs test · How well Strokewise
  knows your game · My benchmark (at the top, red, until it's set). No ☰ / + and no short game test card: a bottom bar has
  **Tests · Practice · Trends · Stats** (`pageBarHTML`). The round bar wins while a round is being entered.
- **Practice** (new, `practicePageHTML`): Strokes lost vs practice time, Recent practice, Playing + practice by week (and
  Tournament vs practice). Bar: **Practice plan** (coming soon) · **Report** (the game report) · **Trend** · **Log practice**.
- **Trends** (new, `trendsHTML`, maths in `trends.js`): total practice vs score, then one card per area (Driving, Irons 100+,
  Wedges, Chipping, Bunker, Putting), worst forecast first. Each: strokes gained from rounds over practice by week, the dashed
  forecast with a band for 25 % more / less practice (at least ±15 min, capped at your busiest week), "+N / −N min" labels,
  red "both slipping" stretches (both below normal 2+ weeks), a red tint + "heading below normal" when the forecast drops, and
  one line: what more / less practice would do and how strong the link is. Zoom: 8 weeks · 3 months · 6 months.
  The maths: the best lag (0–3 weeks, Spearman r), your own strokes per extra weekly hour (only used when the link is positive),
  recent form (weighted to the newest weeks), the last short game test counting up to half and fading to nothing over 3 weeks.
- **Test result:** ‹ My Game; Practice this month and Ask your coach moved to the bottom; bar **History · Trend · Report ·
  New test** (no ☰). The test **Trend** is one simple line per station (up is always better), dots coloured by level.

## Test menu: Tests, Make PDF, Trend (v193)
- My Game ☰ now starts with **Tests**, which opens your last finished short game test (or the tests list if there is none yet).
- The test result page has its own ☰: **Tests** (the list), **Make PDF** (the game report with just this test in it – the
  share panel opens on the test page; `reportData(who, id)` picks the test you're on) and **Trend**.
- **Trend** (`SGTUI` mode `trend`): one small chart per area (putting, chipping, bunker, wedges), test by test, oldest to
  newest, against the benchmark line (100); dots coloured green 90+ / amber 75–90 / red below; the latest level and the change
  since the first test. Needs two tests.

## Compact Round stats menu (v192)
- The Round stats ☰ menu is compact: small icons and one line for PDF report / Story picture, small capital labels over a
  full-width Strokes gained picker and a slim Practice / Tournament toggle, then Rounds / Home. Edit round is a normal-size
  pill and ☰ a round button.

## ☰ menus, Round stats tidy-up, faster replay (v191)
- **☰ opens a menu; + only starts or adds something.** Home: ☰ (top left) = Rounds, Stats, My Game, My Bag, Settings, Help;
  + (top right) = New round, Log practice, Short game test. My Game: + = Log practice, Short game test; ☰ = Make a game report,
  Home. The hole screen's ⋯ is now ☰ (Home, Discard round).
- **Round stats:** top left is **Edit round** (back into the holes; replaces "Back to the round" at the bottom). Top right ☰:
  PDF report, Story picture, Strokes gained (picker), Round type (Practice / Tournament – after the round only), Rounds, Home.
  The Quick view tiles sit right under the score. The benchmark warning stays on the page when it applies.
- **Stat rows with a map open it in one tap** (Fairways, GIR, Approach misses, Proximity, Pin, Putts, 1st putts, Lag, Clubs);
  Penalty strokes and Tee misses still expand.
- **Hole replay:** the title and ‹ › hole arrows stay pinned at the top, each hole is sized to fit the screen and opens at the
  top, and a swipe left / right goes to the next / previous hole. `tests/menus-focused.js`.

## Round stats: a quick snapshot during the round (v190)
- The Practice / Tournament picker is gone from Stats while the round is being entered – it's chosen on the new-round form
  ("This round is"), and can still be changed on the round's stats page once it's finished or opened from Rounds.
- "How well Strokewise knows your game" moved from the top of Round stats to the bottom (after the stat tiles and par curves),
  so the score, the takeaway and the quick view come first. `takeawayHTML(r, true)` draws just that strip (`#tkknowsec`).

## Round bar everywhere in the round; "Exit round?" (v189)
- The bar sits flush on the bottom edge (full width, safe area below), above the replay, maps, the story picture and sheets,
  which now stop above it. It shows on every screen you reach during the round (About, My Game…) until you go Home
  (`view.inRound`). Its buttons close whatever is open; Back on a hole with the replay open closes the replay.
- One Back too many on the hole being entered (phone Back) asks **Exit round?** – Stay / Exit round (the round is kept).
- A pick from a menu that opens a sheet (My Game + › Log practice) takes the menu's step, so Home → My Game → Log practice is
  Back, Back = Home.

## Pinned round bar (v188)
- While a round is being entered, a bar is pinned to the bottom of its hole, scorecard and stats screens (`#roundbar`):
  **Back** (the previous screen, never past the hole being entered – greyed out on it), **Scorecard** (just the scorecard),
  **Stats** (just this round's stats) and **Holes** (straight back to the hole being entered). ‹ › at the top still move through holes.
- The hole page loses Home, "Scorecard & stats" and Discard at the bottom: Home and Discard round are in the **⋯** menu by
  Share live; Replay sits beside the next-hole button.
- The phone's Back (Android) also stops at the hole being entered ("Home is in the ⋯ menu"). Finished rounds and rounds opened
  from Rounds keep the old pages (no bar). `liveOn()`, `entryHoleOn()`, `view.part` ('card' / 'stats'). `tests/roundbar-focused.js`.

## Phone Back button steps back (v187)
- On Android / Samsung the system Back button (and the back gesture) used to close the app, because it's one page. Now each tap
  that opens a sheet or a screen adds one history step (`history.state.d` counts them) and each step back takes one off – the
  phone's Back or the app's own ‹ buttons. Back presses the app's own back/close for that spot: an open picture, sheet or menu
  closes first, then you're back on the screen you came from, exactly as you left it (each step keeps a copy of the view and
  the scroll) – e.g. scorecard → hole → replay: Back closes the replay, Back again is the scorecard. A pick in a menu takes the
  menu's step, so Back doesn't reopen the menu. Steps are only ever added by a tap, because Android Chrome skips steps a page adds
  on its own.
  On Home with nothing open, Back leaves the app as before.
- `BACK_OVERLAY` lists the close actions in priority order; `window.__golf.backTarget()` says what Back would press. `tests/back-focused.js`.

## My Game compares with your usual (v186)
- The grey shape and the tile arrows now compare with **your usual**: the 20 rounds before the time frame you picked (fewer if
  that's all there is; at least 3). It doesn't overlap the rounds it judges, so a change shows up clearly. Year still compares
  with the year before; All time has nothing to compare with. `MYGAME.USUAL_N`, `USUAL_MIN`; `D.prevName`, `D.prevLabel`.
- **Last 1–4 rounds describe what happened**: points are solid (no "learning" gold rings), headlines like "Chipping beat your
  usual" / "Putting cost you this round" / "Close to your usual game". "How well Strokewise knows your game" in those views is
  judged on all your rounds (`D.know`).

## Privacy Policy and Support pages (v185)

`privacy.html` and `support.html` are the pages Apple asks for (App Store Connect › Privacy Policy URL and Support URL): https://scottleland-glitch.github.io/golf-shot-tracker/privacy.html and …/support.html. Both are linked at the bottom of Settings. Contact: atypicalscott@gmail.com. The policy describes the app as it is (location only for Courses near me, live sharing and optional coach sharing via Firebase, file backups you save yourself, GolfCore relay, Apple Watch / Health). If accounts, subscriptions, GPS distances or crash reporting are added, update privacy.html and the App Privacy answers before submitting.

## Playing and practice by week; voice entry removed (v184)
- **"Say it" is gone**: no mic button on the hole screen, `voice.js` and its test removed.
- My Game's playing chart is now **by week, in hours**: a round counts as 5 h (9 holes 2½ h) so it sits on the same scale as
  logged practice. Each week has the round bar (tournament / practice round / not tagged, stacked) and a slim blue bar beside it
  for practice logged. Weeks start on Monday; at least 16 and at most 104 are kept.
- The weeks scroll sideways (`#plscroll`, opens at the newest; the hours axis stays put). Tap a week for its numbers (`#plweektxt`).
- Headline: practice hours per hour on the course over the last 12 weeks. "Compare with" draws the benchmark's tournament rounds
  as a dashed line, spread over the weeks of each month at 5 h a round. The year-before line is gone – swipe back instead.
- `MYGAME.playWeeksBuild / playWeeksSVG / playWeeksAxis`; the monthly `seasonBuild` stays for its data.

## My Game tidy-up (v183)
- A round **+** in the top bar (`#mgplus`) opens a menu like Home's: Log practice, Make a game report, Short game test. The big
  Log practice and game report buttons are gone from the page.
- Time frames are slim segmented rows; "Last rounds" now has **1** (`r1`, "Last round").
- "How well Strokewise knows your game" folds to its title, the ready count and one coloured line (red / amber / green); the
  arrow opens the skill-by-skill bars (`#mgknowtog`).
- The four tiles (Score, SG / round, Putts, GIR) sit right under the shape, four across and smaller, with a line saying which
  rounds they cover; the arrows compare with the previous time frame.
- My Practice has a small + (`#prplus`) to log practice.
- Short game test card: no Open button – a + (`#sgtnew`) goes straight into the intro and then the test (a test in progress
  just carries on); below it, the last 4 tests, each opening its result. Back from the intro returns to My Game.

## "Playing N" after a penalty (v182)
- On the shot card, once a penalty has been added on the hole, a small red "playing N" sits under "Shot n" (N = the shot
  number + the penalty strokes so far: a hazard drop before shot 2 → "playing 3"). `#scplaying`.
- After a drop (or before a lie is picked) the From shows the lie as words with the small arrow ("Where?" until picked),
  like the other From labels – no squeezed box.

## Replay tags; Putter off the green (v181)
- **Hole replay:** each shot's label is a white tag (distance big; club → where it finished small; penalties red) set beside
  the middle of its tracer, with a short leader to a dot on the line; tags avoid each other, the numbers and the flag
  (`.rplbl`, full text in `data-t`). The green close-up does the same for each putt ("17 ft", "→ 2 ft left" / "→ holed")
  and for the shot onto the green (`#rparrlbl`).
- **Putter off the green:** Putter is the last choice in the club dropdown and in the wedge-chart picker (`c:Putter`), for
  putting from the fringe or a tight fairway.

## Shot card redesign (v180)
- **Top line:** Shot n ⋯ and the distance to the pin ("366 yd to pin", feet on the green) in a smaller box.
- **One row:** From (Tee, or "Right rough" – the shot before's finish and direction; tap it to change the lie) → an arrow
  with the yards hit above and the club dropdown under → Finished as a dropdown (`select[data-f="fin"]`). The box shows a
  short name; the list shows Hazard +1, OB +1, Unplayable +1 (a drop: `pen` on the next shot, which asks where it was
  dropped) and Lost ball +1 (stroke and distance, like OB: `loc: 'ob'`, `lost: true`). A red +1 shows by itself.
- **Direction** is a dropdown under Finished (`select[data-f="dir"]`; Which side? after OB). Hazard still asks Drop /
  Replay / Played it. The Penalty +1 button and its ? are gone; Delete shot moved into the ⋯ menu. Layup sits under the row.

## Round stats top buttons (v179)
- **PDF report** and **Story picture** sit side by side at the top of Round stats (`#rspdftop`, `#storybtn`), with line
  icons (a page; a portrait story frame) instead of emoji. The story preview / share opens right there.
- The benchmark note ("Changing it recalculates the whole round…") moved behind an ⓘ at the end of the Strokes gained row
  (also on Stats and Rounds).

## One-pager scorecard; rating and differential (v178)
- **Round one-pager:** a front 9 / back 9 scorecard (Hole / Par / Score, Out / In / Tot, the app's birdie circle and bogey
  square marks) under strokes gained. The score, fairways / greens and putting panels are a little smaller; the SG total
  sits in the panel's header line.
- **Course rating, slope, differential** (`roundRating`, `roundDiff`): from the tee's rating / slope that the course search
  (GolfCore) brings in – the women's rating for a women's benchmark, else the men's, or whichever there is. Differential =
  113 / slope × (score − rating), gross score, full 18 holes only. Shown under the score on the one-pager and on one line
  at the top of the round PDF's scorecard page.

## Bar colours (v177)
- Each "this test" bar (and its value) is coloured by how close it is to the benchmark mark, on the spider's scale:
  green within ~0.1 strokes a shot (index 90+), amber 0.1–0.25 behind (75–90), red further back. Speed ladders use the
  same cut-offs against their goal; wedge yardages use their strokes gained. Down / Slipping / Improving tags still
  compare with the player's own usual. Same colours in the game report PDF.

## Bars, course vs test, one benchmark (v176)
- **Bars under every spider** on the test result (overall, lag & speed, short putts, chipping, bunker): your average
  (blue, from two earlier tests), this test (green, red when down) and the benchmark mark (or the ladder goal) – further
  right is better. Chipping and bunker bars open the skill's history when tapped (they replace those rows). Wedges: a
  bar per yardage with your average and the benchmark mark.
- **Last rounds 2 · 3 · 4** on My Game (`MYGAME.roundPeriod`): the newest N finished rounds vs the N before – a tournament.
- **The course vs the test** card on My Game (and on the report's summary page): what each short-game area cost per round
  in the chosen rounds, against the benchmark, and whether the latest test found it ("✓ test agrees" only when the test
  also has that area below the benchmark; otherwise "a course problem", or "test below the benchmark – not costing you yet").
- **My benchmark** – one per player (`golfsg.mybench.v1`), at the top of My Game. New rounds, My Game, the short game test
  (re-scored against it), the course vs test card, Stats and Rounds (as their starting pick), the game report and the
  round PDF's proximity map all use it. Changing it offers to switch the player's other rounds too. A round, Stats or
  Rounds showing another benchmark says so, with one tap back. Until it is set: a red "!" on My Game in the + menu and
  on the Home card, and a red card at the top of My Game.
- **Report:** the test pages are drawn with the same bars and wedge bars instead of text rows.

## My Game report (v175)
- **📄 Make a game report** on My Game (under Log practice) opens a sheet: presets *For my coach – everything* and
  *For recruiting – results only* (no practice minutes, no plan), and four parts to tick on their own – My Game & stats,
  Practice, Short game test, Practice plan. It reports on the player and time frame My Game is showing.
- **The PDF (Letter):** a summary page (one box per part), the My Game and My Practice pages the Stats PDF uses, the
  latest short game test (overall spider, each category's spiders, rows, up and down, bunker and wedge notes, way-off
  boxes) and the practice plan (drills, practice time vs strokes lost, Ask your coach). Shared or saved like the round report.
- `SGTUI.reportData(who)` gives the latest finished test for it; `tests/gamereport-focused.js` checks both presets,
  margins and no outside requests. The My Practice key line now wraps inside the margins.

## Up and down station; intro on Start (v174)
- **Up and down:** station 10 of 11 (after the bunkers). Scatter 10 balls 5–30 yd around the green on mixed lies, play
  each out, enter one count (0–10). It counts as 10 shots (the test is now 83). Older tests (`ud` false) don't include it.
- **Result:** on the Chipping card – the % with the benchmark ("PGA Tour about 59%") and "Every time you miss a green it
  costs you about 0.4 strokes" (1 − the rate). Also a Chipping spoke, a row with its history, and a way-off check.
  The benchmark is worked out from the strokes tables over a spread of 10 spots: up and down ≈ 3 − expected strokes
  (PGA Tour 59%, D1 men 56%, LPGA 51%, D1 women 50%, scratch 48–50%).
- **Intro:** a fifth slide, "Ten balls, one number". Tapping Start the test always runs the intro first as a refresher
  (no Skip; Back returns to Tests; the last button is Start the test). Opening the test goes straight to Tests.

## Round takeaway: what a great round beat (v173)
- "Better than the PGA Tour average everywhere" showed when only some areas were measured against the benchmark and the
  rest against the golfer's own normal (still negative strokes gained). The takeaway now says which areas beat your
  normal and which beat the benchmark, "Putting led the way: 2.1 strokes better than your normal", and – when the round
  is still behind the benchmark – "Overall you were still N strokes behind the PGA Tour average".
- A great round needs one area clearly better (0.5+ strokes) and none worse; a level round reads as steady.

## Short game test intro every time (v172)
- Opening the short game test always starts with the four-slide intro; Skip intro or Start goes to the test page.

## Speed ladder labels (v171)
- The flat / uphill / downhill speed spokes show the ladder as the raw count it is – "13 balls · goal 16" (goal = best
  ladder on that slope + 3) – instead of "13 of 16 balls", which read like 13 good out of 16 putted.

## Short game fixes (v170)
- **Slope ladders:** tests saved by v168 had no `sl` flag, so v169 showed their uphill / downhill ladders as "not tested".
  Tests are now stored as `v: 3` with `sl` for sure; a `v: 2` test (or one dated after v168 went out) is read as sloped;
  tests with no `v` are from before v168 and stay all flat.
- **Delete this test:** a button at the bottom of every test result (asks first, then back to Tests).

## Short game results: putting spiders and way-off warnings (v169)
- **Wording:** "ft left" is now "ft away" (proximity); "Past" is now "Long" everywhere.
- **Short putts (around the hole):** a "Why go around the hole?" note on the setup screen. On entry, Long means more
  than 18 in past the hole – a miss inside 18 in is tagged by its line (left / right, or high / low on breaking putts),
  explained under "Long, or a left / right miss?".
- **Flop:** a "Didn't reach the green" button; it costs about a stroke (scored as a 10 yd bunker shot plus one).
- **Two putting spiders:** Lag & speed – lag from 30 / 40 / 50 ft against the benchmark, and the flat / uphill /
  downhill ladders against a goal of the player's best on that slope + 3 balls. Short putts – uphill, breaks right,
  downhill, breaks left, made of 4. Result rows use short benchmark names so they stay inside the tile.
- **Way off your usual:** a red box on each category card when a line, lag distance, station or wedge yardage loses
  0.25+ strokes a shot more than the player's own usual (last six tests). It shows the result, "Usually …", and the
  pattern of the misses ("All 3 missed long – a speed miss, too firm", or "No single pattern …"). With fewer than two
  earlier tests it falls back to the benchmark and says there is no usual yet.

## Benchmarks, short game test intro (v168)
- **Benchmark** (was "baseline" in the app's words): the same "Strokes gained [benchmark ▾]" row on Stats, on Rounds (the SG
  column follows it; "Each round's benchmark" by default) and at the top of a round (changes the round's own benchmark).
- Scoring chances is no longer on Rounds or a round.
- Short game test: a four-screen intro the first time (purpose and why monthly, how it works, what you get, what it tells
  you), styled like the Instagram one-pager, with Skip intro; "What is this test?" on the test page shows it again.
- Lag putts: three balls from each spot, all putted first, then scored together on one card (30, 40, 50 ft). Tests saved
  before v168 are moved into the new order once (`v: 2`).
- Speed ladder: one flat, one uphill, one downhill (a 2–3% slope); the result shows each, and a slope 2+ balls short of flat
  becomes a coach note naming the leak.

## Stats: choose rounds (v167)
Stats has a fourth range, **Choose rounds**: tick any rounds to review together, or tap an event – rounds on the same course on
back-to-back days (a 36- / 54- / 72-hole tournament; the newest 4 events are offered). The line under the range shows the total
("3 rounds · 54 holes · total 214 (+7) · 72-72-70"), the graphs show only those rounds, and Create PDF makes a report of just them:
named after the course and holes, its cover led by the total instead of the average.
Round stats: **Create PDF report** now sits at the top, under the title bar; its share sheet opens right there.
Fix: v166's short-game-test actions (`sgt…`) had also caught Round stats' Strokes gained toggle (`sgtoggle`), so that section
wouldn't open – it opens again.
## Short game test (v166)
My Game › **Short game test** (also in the + menu): a fixed monthly check-up, about an hour, 73 shots over 10 stations.
The same test every time, so a skill that starts to slip shows up test over test.
- **Putting** – Lag putts (3 each from 30, 40, 50 ft: feet left + short / level / past) · Speed ladder (first ball past a 6 ft
  line, every ball past the one before, ends on a ball that comes up short or runs past 30 ft; balls counted, 3 attempts) ·
  Short putts (four lines of tees at 3, 5, 7, 9 ft around a hole on a 1-2 degree slope: uphill, downhill, breaks left,
  breaks right; 16 putts, made or where it missed; the station shows the diagram with the tee to putt from).
- **Chipping** – 5 each: short chips (10 yd), long chips (25 yd), flop over a bunker (15 yd), from rough (15 yd). Feet left.
- **Bunker** – 5 short (10 yd), 5 long (25 yd). Feet left, or Still in sand / Over the green.
- **Wedges** – 3 each from 30, 45, 60, 80, 100 yd. Feet left + where it finished (3 x 3 grid).
- Exact feet everywhere (0 = holed). Saved after every shot, so a test can be left and carried on later, or finished with
  stations skipped. Greens (slow / medium / fast) and wind are noted at the start.
- **Scoring:** every shot is strokes gained against the player's benchmark (same tables as the rounds), so the benchmark is
  level on every station; an over-the-green bunker shot is scored as a 10 yd shot from rough, one left in the sand as a lost
  stroke. Skills are shown in plain units: feet left, putts made, balls. The ladder has no benchmark: its spoke is measured
  against the player's own best.
- **Result:** headline, an overall spider (Putting, Chipping, Bunker, Wedges: benchmark outline, this test filled, your
  average dashed from the third test), Practice this month (up to 3 with a drill), Ask your coach (patterns: lag putts
  short or past, uphill vs downhill, one break weaker, high / low misses, bunker shots over the green, wedge direction and
  the weakest wedge distance), then a card per category – spider (wedges: a bar per distance with the benchmark mark, and
  a miss map) and one small line graph per skill, a dot per test, up = better, band = your usual range. Tap a skill for
  the full graph with dates and numbers.
- **Down** = worse than your usual (average of up to 6 earlier tests) by more than the skill's wobble (20% of the feet, 2
  putts, 1.5 balls). **Slipping** = two drops in a row. First test = starting point, compared with the benchmark only.
- Stored in `golfsg.sgtests.v1` (`{ id, date, player, baseline, cond, done, shots }`), per player, in the backup file and
  each player's Google Drive backup (`sgtests`; restore adds new tests only). My Game shows the card and when the next
  test is due (30 days).
- Code: `shortgame.js` (engine + pictures, pure), `shortgame-ui.js` (screens), glue in app.js (`SGTUI`).
  Tests: `node --test tests/shortgame.test.js`, `node tests/shortgame-focused.js`.

## Round PDF: the verdict page first, the numbers last (v165)
The round PDF now answers four questions on page 2 and leaves the tables for the back.
- **Page 2 – Round takeaway.** One bar per area (Off the tee, Approach, Around the green, Bunker, Putting): the grey band is
  your normal range (the middle 80% of your last 20 rounds, needs 8), the dot is this round, the centre line your average. Each
  row gets a label – Normal / Worse than usual / Better than usual, plus steady / slipping / improving – and a sentence only
  when something is off. Then **Practice this week** (up to three items with a share of practice time and a drill),
  **Ask your coach** (miss patterns that repeat over the last 5 rounds, or a slide with no clear pattern), Went well, and the
  "How well Strokewise knows your game" bars when there is room. Areas without enough history show "Still learning" and are
  compared with the benchmark.
- **Trend** = this round and the 4 before it against the rounds before those (needs 5 earlier rounds). It counts only when the
  average moved 0.4 strokes or more, more than the noise, and the middle recent round moved too – one bad round is an off day.
- **Order:** cover, Round takeaway, the Stats categories with this round's maps, then **The numbers** (round summary,
  scorecard, strokes gained tables) as the last three pages.
- Each "this round" section (Driver, Approach, Putting) opens with one sentence and "Normal for you" / "Worse than usual for
  you". The squeezed one-line tables are off the map cards.
- Engine: `INSIGHTS.build(...).verdict` = `{ ready, headline, sub, rows, plan, coach }` (insights.js: `areaVerdict`,
  `patterns`, `verdict`). The on-screen Round takeaway is unchanged. Tests: `node --test tests/insights.test.js`,
  `node tests/pdf-focused.js`.

## My Playing season histogram (v164)
My Playing shows rounds per month for the last 12 months as 3-D columns, a little offset so none hides another (tournament
in front, practice behind, untagged grey at the back; 9 holes = ½), with last year's monthly totals as a thin grey line.
"Compare with …" (off by default, remembered on the phone) adds a dashed line: a typical season of tournament rounds for the
benchmark group – `MYGAME.SEASON_BENCH`, built from the 2026 PGA Tour and LPGA
Tour schedules, NCAA D1 competition rules and published per-player round counts, and USGA development guidance for top
amateurs. Practice rounds have no benchmark (no published data).

## Round takeaway: approach proximity, where putting strokes go (v163)
Approach tile: the GIR count stays in its picture; under it, You vs benchmark bars of approach proximity (how far approaches
finished, vs the benchmark's leave from the same spots – like the chipping bars) and that line in words. Putting tile: a small
"Where putting strokes go" – strokes gained by first-putt distance (under 5, 5–10, 10–25, over 25 ft), adding up to the tile's SG.
Round stats → Strokes gained: the full "Where putting strokes go" card for the round, as on the Stats page.

## Practice and tournament rounds (v162)
Each round is tagged `round.play = 'practice' | 'tournament'`: picked on the New round sheet (remembers the last pick,
`golfsg.play.v1`), changeable on Round stats → Round type, and shown as 🏆 in the round list. Older rounds stay untagged
and My Game says how many to tag. My Game → **My Playing**: holes played per type in the time frame as two bars (9 holes =
½ round; the busiest bar is full; a dashed marker shows the previous period). **Tournament vs practice** (`MYGAME.kindCompare`,
at least 2 finished rounds of each – falls back to all time when the time frame has too few): per-18 score, strokes gained and
SG by area side by side, the area that drops most in tournaments highlighted and named.

## Benchmark bar label (v161)
On the round takeaway, the second bar under Around the green / Bunker is the benchmark's leave from the same spots, so it is
labelled with the benchmark (D1, PGA, LPGA, Scratch) – "Avg" read as the golfer's own average.

## Replay labels (v160)
Each shot's label sits with its number where it was hit, so it shows that shot: club · distance hit (the scorecard's HIT) →
where it finished ("Driver · 267 yd", "63 yd → green"). v157 had left the old "distance left" text there, which read as the
next shot's number, and a typo had dropped the coloured line from every tracer.

## Shot card tweaks (v158)
Every shot's distance box says "to pin" (shot 1 too). A putt can finish anywhere, so the Finished list is the same on the green
(Fairway … OB, In the hole). The direction is one wide labelled button ("Direction" → "Direction: right · change" – not always a miss),
and the old "+1?" is a labelled "Penalty +1" toggle for unplayable / lost ball / other drops (OB and hazards add theirs on their own).
A "?" beside it explains what it is for; when it is on, a note under it says a stroke was added and when to use it.

## Shot card, greenside bunkers, hazard re-tee (v157)
Hole entry is one card per shot: FROM (lie + distance to the pin, pre-filled from where the last shot finished), CLUB, FINISHED
(Fairway / Rough / Bunker / Green / Deep rough / Trees / Hazard / OB / In the hole; on the green: Missed or In the hole), then
which way it missed. Distance hit is backed out from the next shot's distance. Saved rows are unchanged (same format as before).
Greenside bunkers (sand, 50 yd and in, `BUNKER_MAX_YD`) are their own area – `cat 'bunker'`, bucket "Greenside bunker" – in
strokes gained, scorecard (BNK), stats (sand saves, out first time, proximity), My Game spoke, practice split and takeaways.
Fairway bunkers stay Approach. Calibration folds bunker into short game, so baselines are unchanged.
Hazard: Finished = Hazard asks Drop or Re-tee (Replay after shot 1), or "played it from the hazard" (no penalty). A re-tee row
(`loc 'hazard'`, `retee: true`) is stroke and distance – same spot as before, like OB, but recorded as a hazard.
Hole replay: shot numbers sit where each shot was hit (1 on the tee) with a small ball where it finished; the green close-up
brings the shot onto the green in from where it was played (`fromAng`), not always from the front.

## Directions are read from the player (v156)
Beta-test bugs 1–3. A Dir on any shot after the tee is read the way the golfer sees it – along the line from where the ball lay to the
pin: Long = past the hole, Short = same side and closer, Left / Right as the player faces the hole. SG.analyzeHole gives each shot
`ang` = where it finished around the pin in the map frame (90 = long side, 270 = toward the tee), chained from the spot before;
more than 45 yd from the pin (NEAR_YD) a Dir means a missed fairway, so the next shot is seen as coming straight up the hole.
puttList entries carry the putt's start `ang`. Used by the hole replay, its green close-up and the putt maps (puttPlace).
Distance hit (`hit`): long adds, short subtracts, a left / right finish within 45 yd = straight line (law of cosines); further out
left / right keeps the forward distance. Strokes gained is unchanged (it only uses distances to the pin).
Hole replay: "Tap the green" hint is a line above the map; the map grows upward to fit shots that went long; labels are placed after
every shot dot.

## Directions and maps (v5)
Dir = where the previous shot ended vs its target, 8 ways (Short = toward you, Long, Left, Right,
Short left/right, Long left/right), picked from a 3x3 grid. Old L/R/S/O saves become Left/Right/Short/Long.
Summary tiles: "Approach misses" (one per non-GIR hole: the regulation shot - see "GIR and misses (v12)") opens a map of misses around the green by direction; "Greens in reg." opens a
map with the hole in the middle and rings at 5-30 ft (radius = first-putt distance, angle = direction).
Both maps: This round / All rounds, legend, counts by direction.

## Pin location and fairway map (v6)
Each hole card has "Set pin location": a full-window green split 3x3 (back/middle/front x left/center/right,
front = toward you). Saved as `hole.pin` (backleft, backcenter, backright, midleft, center, midright,
frontleft, frontcenter, frontright, or empty) and exported in the CSV `pin` column.
Summary "Fairways hit" tile opens a bird's-eye fairway with every par-4/5 tee shot drawn as a tracer
(green = fairway, red = miss; end marker = rough/bunker/hazard/trees, X = OB), with left/right counts.

## Pin-location map (v8)
Summary "Pin location" tile: a full-window 3x3 green (same grid as the pin picker) with a badge per segment
(number of HOLES with the pin there, plus GIR x/y of those holes). Tap a segment: the flag is dropped there and
one dot per hole (its approach into the green) is drawn - white = green hit in regulation (first-putt ft + direction from the pin;
? = no direction, star = holed out), red = missed green (off the green in the miss direction, labelled with yards
left and where it finished). Same approach / reach-green rules as the other maps. Holes without a pin are
excluded and counted. This round / All rounds toggle.

## Live scorecard fit (v139)
The watch page (?watch=) scorecard columns shrink to fit any phone (minmax(0, 1fr), buttons min-width 0, square score boxes sized from the
screen width), so both nines and Out / In always show; a Total line (strokes · to par · thru N) sits under the back nine. live.js snapshot:
a hole counts as started only with a real shot – a tee distance pre-filled from the course scorecard alone no longer makes it "playing".

## PDF graph pages (v138)
Every Stats graph in both PDFs runs the full page width, one per row (tall ones capped at 260 pt). Each page takes as many as fit; the
pictures on a page shrink together (never below 80%, never stretched) when that lets one more fit; a page never ends on a label, and a page
left with one graph takes the last graph of a page before it that has three (Driver: drive distance + OTT | fairways hit + fairway picture).
New in the Driver category: "Fairways hit and missed" (fwSideSVG) – sideways fairway, tee on the left, left rough on top, right rough at the
bottom, one dot per par 4 / 5 tee shot where it finished (white = fairway, red = missed, grey on the fairway edge = no side entered,
✕ = OB), Left / Fairway / Right % on the bands; layups left out. The Stats PDF Summary table is full width with bigger rows.

## PDF reports (v137)
Both PDFs open with a cover page in the Instagram story look (story.js drawCover, 1080 x 1398 = Letter): round cover = the round
(score, SG by category, fairways / GIR rings, putting row); Stats cover = averages per round across the rounds picked (STORY.combine).
Stats PDF: cover, Summary (averages table), then Driver / Approach / Putting / Chipping / Scoring – each category starts on a new page
(pdfStatsCats), graphs two per row; Scoring shows the all-rounds par 3 / 4 / 5 curves only (no last-round overlay).
Round PDF: cover, Round summary, Scorecard, Strokes gained, then the same five Stats categories (all finished rounds) with this round's
maps after each: Driver – tee shots this round + all-rounds heat map; Approach – group table, GIR, approach misses, one wide card per
proximity group (map left, numbers + legend right), GIR all-rounds heat map, pin location (only when pins were set); Putting – 1st /
2nd putts and the 1st-putts-made maps. Map cards carry a few key numbers, one-line squeezed tables (rows with something in them) and a
short legend. Scoring: par curves with all rounds in colour and THIS round as a dark dashed line (stDist flip). No page number on the cover.
The v117 "All putts" map was removed from the app and the PDF (too confusing).

## Best vs worst (v136)
Rounds → ⚖ Best vs worst: best N vs worst N rounds by score vs par (− / + stepper). Sky look like Rounds and Stats. "Where the strokes go
· per round": one sentence (how many more strokes the worst rounds average, biggest loss) and four tiles – Off the tee, Approach,
Around green, Putting – each worst minus best strokes gained per round (red = what the worst rounds lose; the biggest outlined), with
best · worst underneath. "By distance · per round": From · Best · Worst · Diff (approach rows add avg ft · GIR in small grey). Maps:
Proximity / GIR / Misses / 1st putts, distance chips for Proximity, and one full-width map with a Best rounds / Worst rounds switch
(same scale). The v101 outline overlay and side-by-side maps were removed.

## Name: Strokewise (v135, was Pin High)
Everything people see says Strokewise: Home title, page title and Home Screen name (index.html, manifest), both PDF reports, the
story picture (small app icon + STROKEWISE wordmark, "Tracked with Strokewise", file Strokewise-<date>-<course>.png), the live
page, Send round (file Strokewise-Round-…json) and Help. Kept on purpose so nothing breaks: the web address and repo name
(rounds are saved per address), PINHIGH1: round codes and the `pinhigh` payload key (old and new phones still swap rounds),
the Google Drive folder "Pin High Backups" (old backups still found), cache names and the pinhigh-golfcore relay.

## Scoring chances (v134, was Birdie zone)
Rounds → 🎯 Scoring chances, or a round's stats → 🎯 Scoring chances: every green hit in regulation on a green, the red 1-putt ring
and a vertical "what if" slider (1 ft steps, up to 30'). v134: no bird picture; Stats-style This round / All rounds pill; three Quick-view
tiles (Birdies made · Holed inside N' = birdies if every putt inside the slider had dropped, with +N · 1-putt distance); map in the same
thin style as the other maps – red balls = birdies made, blue = inside the slider (would be birdies), white = outside, blue dashed ring = slider.
Putts made table with thin solid blue bars.

## In the PDFs (v144)
Round report: page 3 is **Round takeaway** (the four "how well Strokewise knows your game" bars, headline, the Work on
next box with its drill, the four areas with "usually", Went well). Stats report (one player shown): after the summary,
**My Game – <time frame>** (the six-spoke chart, headline, the four change tiles) and **My Practice – <time frame>**
(practice chart, strokes lost vs practice time bars, practice log). The time frame is the one picked on My Game.

## Practice (v142)
+ menu › **Log practice** (or ＋ Log practice on My Game): pick a day, open a skill and add minutes in 5-minute steps per
focus (e.g. Chipping › Green-side chipping 30, Lag putts › Lag putting 20 and Putting speed control 10), then Save.
v145: Driving, Irons 100+ and Wedges have just Distance control and Mechanics (takeaway, swing plane, weight transfer ...);
My Game also has ＋ Log in its top bar.
Entries `{ id, date, player, spoke, focus, min }` live in `golfsg.practice.v1` and ride along in the backup file and in
each player's Google Drive backup (restore adds new entries only). My Game shows **My Practice** (time per skill as a
chart, same time frames, the period before in gray), **Strokes lost vs practice time** (share of strokes lost next to
share of practice time per skill; the biggest gap is named, e.g. "Practice more irons 100+"), and recent entries (× to
remove). A round's **Work on next** has **Log this drill**, which opens the log with that focus at 15 min.
Tests: `node --test tests/mygame.test.js`, `node tests/practice-focused.js`.

## My Game (v141)
A "My Game" card on Home (once the phone's player has a finished round) opens a page with the shape of their game
(`mygame.js`), like Hevy's muscle chart: six spokes of strokes gained per 18 holes – Driving (par 4/5 tee shots),
Irons 100+ (approach from over 100 yd), Wedges (30–100 yd), Chipping (30 yd and in), Lag putts (10 ft+), Short putts
(under 10 ft). Every shot is in exactly one spoke, so the six add up to the total. Further out = better; the dashed ring
is the chosen baseline (each spoke has its own scale). Time frames: 30 days, 3 months (default), year, all time; the gray
shape is the same length of time before. A spoke with fewer than 2 rounds or too few shots is hollow ("learning 40%").
v146: under the chart, "How well Strokewise knows your game" – one bar per spoke for the time frame shown: gold =
v147: Round stats has "Scoring by par" – par 3, 4 and 5 scoring curves with your average over your other finished rounds in colour and this round dashed on top. With no other rounds yet it shows this round on its own.
v148: "Log this drill" on Round stats no longer leads to a dead end – My Game shows ‹ Round, and Save or Cancel take you straight back to the round.
v149: Round takeaway, Off the tee: left + fairway + right now always adds up to the fairway total. Par-3 tee shots no longer count as left/right misses, and any miss with no direction entered (or a penalty / layup) is named by hole under the picture.
v150: the version line in Settings now tells the truth. It used to come from config.js, which is always fetched fresh, so it could show the new version while the phone was still running the old code. It now comes from sg.js (VERSION), which updates together with the rest of the code. The version lives in sg.js now, not config.js.
v151: Off the tee picture on the Round takeaway now adds up on its own: the fairway count shows as 7/14 (like greens 9/18), and a red line underneath counts any miss with no left/right ("1 penalty · no side").
v152: an OB / penalty tee shot marked only short or long is named that way ("1 OB · no left/right", "hole 5 (OB, went short)") instead of "no direction entered".
v153: Out of bounds needs a side. On an OB row the direction picker greys out Short and Long (left, right and the four corners stay) with a note, and changing a row to OB clears a plain short/long. Penalty areas still allow all eight (water short is common).
v154: When you review a hole (from the Round stats scorecard, or any round that is not the one in progress) a "‹ Round stats" button sits beside Share live and takes you back to Round stats where you left it.
v155: My Practice now shows your practice LEVEL instead of "the busiest skill reaches the edge".
- Level = minutes a week per skill, as a 42-day exponentially weighted average of daily practice (the chronic-load / "fitness" time constant of the Banister fitness-fatigue model and TrainingPeaks CTL; EWMA method as in Williams et al. 2017, BJSM). Each day the level moves 1/42 of the way toward that day's practice: a steady habit is ~63% built after 6 weeks and ~88% after 3 months; with no practice it halves in ~29 days. A 7-day average is the "this week's pace" (acute) – the card says whether this week is building the level up (pace ≥ 1.3× level), holding it, or letting it fade (≤ 0.7×).
- The outer (dashed) ring = the benchmark group's average practice for that skill (the My Game "compare with" baseline). Hours a week, not counting rounds – estimates: PGA / LPGA Tour ~25 (player reports, e.g. LPGA players' two ~3-hour sessions on practice days), D1 college ~20 (NCAA 20-hour limit on countable in-season activities, plus 10–20 h on their own per TPI; NCAA GOALS 2025 median total in-season athletic time: D1 women's golf 36 h, men's 41 h incl. competition/travel; top amateurs/juniors ~20 h – Brendan Ryan survey of 40 players, 285 days × 3.7 h), scratch ~7 (Rotella: about an hour nearly every day), average club golfer ~3 (Golf Insider study, 257 golfers). Split: drive 12%, irons 14%, wedges 14%, chip 20%, lag 18%, short 22% (≈40% full swing / 60% short game + putting, in line with LPGA player reports of 60–75% short game).
- Radius = square root of the share of the benchmark, so early practice is visible (4% draws at 20% of the radius) while reaching the ring still means 100%. One 45-minute wedge session ≈ 7.5 min a week of level = 4% of the D1 wedge target (168 min a week).
- Skill decays far slower than the practice habit (procedural-skill meta-analysis: about half of gains lost after ~6.5–13 months without use) – said under "How the level works".
learning, light green = ready (the tick mark), dark green = strong (3x the shots ready needs). Learning points on the
chart are gold rings with a gold "learning" label.
Headline: the biggest change vs the period before, else what costs the most. Tiles: average 18-hole score, strokes
gained / round, putts / round, GIR, with change. Player chips when the phone has more than one player.
Tests: `node --test tests/mygame.test.js`, `node tests/mygame-focused.js`.

## Round takeaway (v140)
Round stats opens with a plain-words takeaway under the score (`insights.js`, fixed rules, no AI – every claim comes from real shots):
- **How well Strokewise knows your game**: four bars (TEE, APP, ARG, PUTT). An area is "ready" once the golfer's earlier
  rounds (last 20, played before this one) hold 50 drives / 60 approach shots / 40 chips / 100 putts. Tap for the counts.
- **Headline**: the area that cost the most. A ready area is compared with the golfer's own normal (their strokes gained
  per hole × holes played); an area still filling is compared with the round's baseline – and the text says which.
- **Work on next**: the biggest cause inside that area, only when there are enough shots and a clear lean (70%+):
  putting speed (misses from 15 ft+ short vs long), lag putting, short putt start line (4–15 ft left vs right), chip
  distance (left vs what a baseline player leaves from the same spots), wedges 40–110 yd, approaches over 110 yd, driver
  misses and tee penalties. With a one-line drill.
- **Area tiles** with strokes gained ("usually …" once ready), a small picture and one line; **Went well** (up to 3).
Needs 6 finished holes. Direction checks only show when misses were tagged. Tests: `node --test tests/insights.test.js`,
`node tests/takeaway-focused.js`. Planned next: the full ring on the profile that becomes the golfer's "game shape".

## Story picture (v131)
Round stats → "📸 Share to Instagram / TikTok" draws a 1080 x 1920 picture of the round on the phone (`story.js`):
course, date, tees, player, score and to par; strokes gained off the tee, approach, around the green and putting (v133: all four, vs the round's
baseline, with the total underneath); fairways hit and greens in regulation with rings; and putting –
average 2nd putt distance (v132: the putt left after each first putt; 1-putt holes have none), longest make, putts, 1-putts
and 3-putts. v132: ⤢ on the preview (or tapping it) opens the picture full screen; tap zooms to 2x around the tap, tap again fits. The content stays out of the top and bottom strips that
Instagram and TikTok cover. "Share picture" opens the share sheet with the PNG (pick Instagram, TikTok or Save Image);
without a share sheet it downloads. Test: `node tests/story-focused.js`.

## Files
- `index.html`, `styles.css`, `app.js` – the app
- `wedges.js` – Wedges chart (40–110 yd, every 10): options, summary line, tidy/merge helpers
- `bag.js` – My Bag: club catalog (manufacturers → models → lofts), bag helpers and the air-density carry model
- `near.js` – Courses near me (v113): distance, nearest, name/town search, matching a list course to GolfCore, and turning a GolfCore scorecard into a saved course
- `data/us-courses.json` – the course finder list (v113), built by `tools/build-course-list.py` from OpenGolfAPI (ODbL)
- `sg.js` – strokes-gained engine + Broadie baseline tables (sources/approximations documented at top)
- `sw.js`, `manifest.webmanifest`, `icons/` – offline + "Add to Home Screen"
- `tests/sg.test.js` – unit tests: `node --test tests/sg.test.js`
- `tests/bag-focused.js` – My Bag: physics checks + phone flow (`node tests/bag-focused.js`)
- `tests/wedge-ladder-focused.js` – Wedges simple view helpers + the wedge carry ladder on the scoring page: ≤100 yd boundary, three carries ±10 around the pin, no preselect, details, fallback, persistence (`node tests/wedge-ladder-focused.js`)
- `share.js` – Send round / Add a round: single-round payload, file name, PINHIGH1: text code (gzip + base64url), checks, duplicate test
- `share.js` (v303) – Send a link: the round's PINHIGH1: code is stored under `/sent/<32-character random id>` in the live database with a 30-day expiry (`database.rules.json`: create-only, unreadable once expired). The link is `https://app.strokewise.app/?round=<id>`; opening it shows *Add this round?* (the receiving phone's player name, as with files). In Safari on an iPhone there's also *Add it in the Strokewise iPhone app* (`strokewise://round?id=…`, `CFBundleURLTypes` in `native/ios-setup.sh`, `@capacitor/app` in `native/native.js`). *Add a round* also takes a pasted link.
- `tests/share-link.test.js` – the link against `tests/fakefirebase.js`: send → open → same round, the rules (create-only, 30-day cap, expiry), pasted links, bad ids (`node --test tests/share-link.test.js`)
- `tests/send-round-focused.js` – Send round / Add a round (v97): payload, file + code round-trips (with and without compression), errors, confirmation card, re-stamp to this phone's player, no duplicates, in the backup (`node tests/send-round-focused.js`)
- `tests/compare-focused.js` – Best vs worst rounds, including the v100 Best / Worst column groups fitting 390 px (`node tests/compare-focused.js`)
- `tests/change-player-focused.js` – Change player (v99): select mode, single round, new name, cancel, Rounds filter (`node tests/change-player-focused.js`)
- `tests/restore-list-focused.js` – leftover OneDrive / Drive sign-in is cleared; Settings still has file backup and restore (`node tests/restore-list-focused.js`)
- `tests/round-stats-quick-focused.js` – Round stats page (v96): Score / To par / Yards / Putts box on top, Quick view with SG, collapsed stat tiles, smaller legend; uses the 78 at Arcade Creek in `tests/fixtures/arcade-78.js` (`node tests/round-stats-quick-focused.js`)
- `tests/profile-wedges-focused.js` – My Bag + Wedge ladder: menu, Bag | Wedge ladder toggle, accordion, persistence, backup (`node tests/profile-wedges-focused.js`)
- `tests/rounds-tight-focused.js` – Rounds page (v102): tight list, 8+ rows at 390x844, tints, unfinished flag, tap, delete confirm, filter, select mode (`node tests/rounds-tight-focused.js`)
- `tests/da-focused.js` – My Bag density altitude (v108): ISA conversion, DA at the baseline = no change, higher = longer, −1,200 ft = shorter, sliders and DA agree for the same air; checkbox swaps the controls, typing -1200, clamping, ± button, saved after reload, ? card with the App Store link, no outside network calls (`node tests/da-focused.js`)
- `tests/courses-near-focused.js` – Courses near me (v113): near.js helpers and conversion, then the phone flow with location, the course list and GolfCore all mocked – explanation line first, nearest 5 + Show more (one-line rows, 8+ on screen, distance at the right), search, tee dots (colours, two-tone, white circle for non-colour names, also in the course editor), Pebble import with tee ratings, saved course reused and edits kept, missing-holes note, "Is it one of these?", no connection / lookups used up, location off / no answer / unsupported, list cache kept across a service worker update, Settings credits; server on localhost:8850 (`node tests/courses-near-focused.js`)
- `tests/tee-collapse-focused.js` – New round tee list (v114): open while no tee is chosen; one-line, left-aligned rows of equal width (long names like "Sage Combo 3 Women" end in …, yards and rating on the same line); picking folds it to one row with ▾ and Start round on screen without scrolling; tapping the row opens it again; a remembered tee starts folded; "Compare my shots against" at least 44 px tall, light type, not squashed on a short screen; server on localhost:8862 (`node tests/tee-collapse-focused.js`)
- `tests/hole-tight-focused.js` – Compact hole screen (v115): header "Hole 1 · 349 yd · Par 4 · SI 7" from the scorecard with no 3/4/5 par buttons; earlier shots are tight lines (# · Hit · Club · Loc · SG chip) and only the active shot has entry cells headed "Dist to pin"; Hit and the "to" part of Loc ("Tee → Rough", "Rough → Green") stay "–" until the next shot's distance and lie are entered; no miss arrow; "Fairway → Bunker +1" not cut off at 375 px; tapping a line opens it for editing (club, Layup, P, Dir, delete, Hole out still work); par 3 (no Layup), first shot, finished hole (all lines, last "Holed"), and a hole with no card par (small 3/4/5 then "Par 4 ✎"); small light type, entry cells 36–40 px, Finish hole on screen with 3 shots; server on localhost:8864 (`node tests/hole-tight-focused.js`)
- `tests/version-focused.js` – the version line (e.g. "Pin High v127") on Settings and Home is small and light, and config.js `appVersion` equals the sw.js cache version (`node tests/version-focused.js`)
- `tests/pdf-focused.js` – the PDF report: page list, share / download name, every page has the player · course · date line and "Page x of n"; v109: every table's header and cells come from one column list (number columns right-aligned with the header at the same right edge, text left), no text past the right margin, and the PDF scorecard equals the on-screen scorecard row for row (`node tests/pdf-focused.js`)
- `tests/stats-focused.js` – Stats page (v110, rebuilt v116): + menu order, 7-round fixture (`tests/fixtures/stats-rounds.js`) – every graph point and table average equals the numbers on each round's own Round stats page; one graph each for TOT / OTT / APP / ARG / PUTT / Fairways / GIR, tap a point for its round, All rounds / Last 5 / Selected round, Compare columns in the table, baseline box, player chips, one round and no rounds (`node tests/stats-focused.js`).
- `tests/stats-graphs-focused.js` – Stats graphs (v116), fixture `tests/fixtures/stats-graphs-rounds.js` (6 finished rounds with par 3s / 4s / 5s, an ace, an albatross, a quadruple, a 9-hole par-3 course, 1 unfinished): par 3 / 4 / 5 curves equal a hand count of the saved holes, Eagle-or-better / Triple-or-worse buckets, x axis par−2 … par+3, the curve never dips below 0%, Last 5, Compare to all rounds overlay, Selected round list (newest first, tap a round or a grey dot), no par 4/5 → message and no OTT / fairway point, 390 / 375 px fit, light small fonts, 1 and 0 finished rounds; takes the `stats-v116-*.png` screenshots (`node tests/stats-graphs-focused.js`).
- `tests/stats-percent-focused.js` – Round stats list (v111/v112): whole percent in brackets, same colour as the number, next to Fairways hit / GIR / 1st putts made inside 10 ft / Lag putts, none on Pin location, Putts, Penalty, Tee misses L / R or x / 0; every row on one line at 390px, even 18/18 (100%) (`node tests/stats-percent-focused.js`)
- `tests/lag-putts-focused.js` – 1st putt misses (<10 ft) and Lag putts (>10 ft) use only the 1st putt of each hole (v105, wording v106): 10 ft boundary, 3 ft boundary, tap-ins after a lag putt not counted, This round / All rounds (`node tests/lag-putts-focused.js`) v117: the map has 4 buttons (6–10 ft, Under 6 ft, Over 10 ft, All putts); the headline is the Round stats number and a 2nd line says which set the map shows; the Lag tile opens on Over 10 ft.
- `tests/putt-lines-focused.js` – putt map lines (v117), port 8868: made putts = black line ending in the hole centre, missed = thin red line to where it finished; headline 5/7 (71%) equals the Round stats row (6–10 ft 3/5 + under 6 ft 2/2); Over 10 ft (lag) and All putts modes – All putts draws all 15 putts, each 2nd / 3rd putt starting where the one before finished; Putts map misses red with a Made (black) / Missed (red) legend; light fonts; no outside requests. Screenshots `putt-map-v117.png`, `putt-map-all-v117.png`, `putt-map-all-legend-v117.png`, `putt-map-lag-v117.png` (`node tests/putt-lines-focused.js`).
- `tests/club-driver-focused.js` – Club performance (v118), port 8869, fixture `tests/fixtures/club-driver-rounds.js`: Driver tiles (Fairways hit / Strokes gained / Avg drive) and the left rough · fairway · right rough picture match the fairway-map list (layups left out) for this round and all rounds; 3W fairways hit off the tee only; 7i GIR / SG approach / Proximity from regulation approaches only; 8i par-3 tee shot counts as an approach; wedge tiles; empty state; help hidden behind ⓘ until tapped; light small text; no outside requests. Screenshots `club-*-v118.png`.
- `tests/club-rings-focused.js` – Club performance lines (v119; feet v120), port 8870, same fixture: rings in feet every 10 ft (20 ft past 60 ft), dots at their distance in feet, Avg tiles and Gradient average in feet; rings 1.5px darker green-grey (inner dashed, outer solid), ring labels 11–12px darker with a halo, same in the Gradient view (rings above the colour, below the shot tags), wedge map, fairway-picture edges and box-plot ticks. Screenshots `club-*-v119.png`.
- `tests/prox-clean-focused.js` – Proximity page cleanup (v121; v122 richer colours and a touch bolder type – checks the green is rgb(92, 184, 92) with a darker edge, picked chips blue rgb(31, 115, 201), tiles and chips weight 400, title 500; saves `prox-vibrant-v122.png` and `prox-all-vibrant-v122.png`), port 8871, fixture `tests/fixtures/prox-rounds.js` (2 rounds, approaches 75–200 yd from fairway, rough, bunker and tee, hits, misses and an ace): same header / Close / small switch as Club performance, four small tiles in one row, distance chips All + 200…40 in 3 rows of 6 and lie chips in one row (thin borders, pale blue when picked), explanations behind ⓘ, map shapes with 1.5px outlines and light labels, blue / red tracers and the 40–200 distance logic unchanged, the map outside this page unchanged. Screenshots `prox-*-v121.png`.
- `tests/round-maps-light-focused.js` – round-page map sheets (v123), port 8872, fixture `tests/fixtures/round-maps-rounds.js` (2 rounds with par 3/4/5s, pins, tee shots to fairway / rough L-R / bunker / trees, greens hit and missed, 1-, 2- and 3-putts): GIR, approach misses, tee shots, putts, putt misses / lag / all putts and pin maps use the compact page (title 16px/500, small Close, 30px switches, plain Dots / Gradient), small legends (long notes behind ⓘ), thin tiles and chips, the v122 green with 1.5px edges, light hot-spot tags; dot / tracer counts and colours unchanged; the raw SVG (Compare / PDF) keeps its look; Proximity ring labels outlined; saves `round-after-*-v123.png`
- `tests/prox-bench-focused.js` – Proximity page (v124), port 8875, fixture `tests/fixtures/prox-rounds.js` (p1 set to D1 women, p2 to PGA Tour): at 390x844 the whole green is on screen under the compact controls (distance chips 2 rows of 9, lie chips 1 row, Dots / Gradient beside "Hit from", sky above the green cropped; the Gradient layer follows the crop); the red ring follows the round's benchmark ("D1 women avg 44’"), the page's benchmark selector switches it for this view only (saved baseline unchanged); the researched numbers at 150 yd (PGA Tour 28’, LPGA 32’, D1 men 34’, D1 women 44’, Scratch men 54’, Scratch women 89’) with ring size and zoom following; estimates marked "est." (Scratch women 106’ est. at 180, LPGA 47’ est. at 200); a distance a benchmark doesn't cover (Scratch women at 200) shows no ring, 90 ft and "<name>: no data at this distance"; a benchmark with no table shows "No proximity benchmark for … yet" and "(no data)"; All rounds uses the open round's benchmark and says so; other row shapes work as data only; Compare / PDF map unchanged; saves `prox-top-v124.png`, `prox-all-top-v124.png`, `prox-pga-v124.png`, `prox-scw-v124.png`, `prox-nobench-v124.png` (Scratch women at 200 yd)
- `tests/stats-cats-focused.js` – Stats categories (v125), port 8876, fixture `tests/fixtures/stats-cats-rounds.js` (6 finished rounds with first putts in every distance band and short shots from every lie and distance; c3 has no bunker shot and no first putt over 25 ft; c7 is the round in progress): the five Driver / Approach / Putting / Chipping / Scoring sections start closed, open and close on tap and stay open across range changes; drive box chart (Driver only) against the saved drives; putting and chipping graphs against `SG.statBuckets` (weighted per putt / shot, a round with none skipped); the open round's par curves over all rounds with the legend and the second Compare switch; no sideways scroll, light type; takes the six `stats-*-v125.png` screenshots.
- `tests/putt-miss-focused.js` – Putt misses (v126, v127: avg 2nd putt + captionless ⓘ on the count lines), port 8877, fixture `tests/fixtures/putt-miss-rounds.js` (the stats-cats rounds plus a putt direction on every missed first putt but one in twelve; 6 finished rounds + 1 in progress): the collapsed "Putt misses" sub-menu is last in Putting (under the SG graphs), the 8-zone grid's counts / % match `SG.puttMissGrid` for All and each band, bands = the SG first-putt bands, Last 5 + Compare (grey "all"), Selected round, no-direction count, plain white boxes with dark text (no red shading, no purple), green made box, subtle dark-red outline on the most common miss, blue selected chip, ⓘ help; takes `stats-putt-misses-collapsed/open/band-v126.png`
- `tests/stats-pdf-focused.js` – Stats PDF (v126, v127: avg 2nd putt in the grid headers), port 8878, same fixture: "Create PDF" → Letter PDF with header, averages table, every graph of all 5 categories (open or closed), putt-miss grids (All + 4 bands), par 3/4/5 curves with the last finished round over all rounds; text inside the margins, no graph cut by a page end, share / download, Last 5 and Selected round names, putt-miss PDF pages have no red shading or purple (pixel check), no button without finished rounds; takes `stats-pdf-button-v126.png`, `stats-pdf-page<N>-v126.png` and the putt-miss grid pages `stats-pdf-putt-misses-v126.png` / `-2-v126.png` (pdftoppm)
- `tests/help-focused.js` – Help page (v128), port 8890, own Range-capable server with the service worker on: + menu ends with Help, Get started steps, video (preload none, loads + seeks via Range requests that pass the service worker), guide PDF (200, new tab), nothing under help/ cached; takes `help-plus-menu-v128.png`, `help-page(-full)-v128.png`, `help-video-card-v128.png`
- `tests/menu-bag-settings-focused.js` – v102 navigation: Home only +, menu New round · Rounds · Stats · My Bag · Settings (v110 order), Bag | Wedge ladder toggle, Settings page (`node tests/menu-bag-settings-focused.js`)
- `tests/e2e.js` – Playwright (playwright-core) flow test at iPhone 390x844

## Hosting
Any static host (GitHub Pages works: Settings → Pages → deploy from `main` / root).
All paths are relative, so it works from a sub-path like `https://user.github.io/golf-shot-tracker/`.

## Install on iPhone
Open the URL in Safari → Share → "Add to Home Screen". After the first load it works with no signal.
Note: rounds are saved per web address, so keep using the same URL.

## Proximity by distance (v11)
Stats page → **Proximity by distance** tile (value = average proximity of all approaches from 40–200 yd) opens a full-window view.
- **Yardage rail (v13, replaced the dropdown):** a column of 17 tap buttons left of the map, 200 at the top (farther = up) down to 40, plus an "All 40–200 yd" button above the map. A shot goes to its regulation shot's starting distance rounded to the nearest 10 yd, halves up (144 → 140, 145 → 150; so 150 = 145–154.9 yd). Shots that round outside 40–200 are left out and counted in a note. Buttons show their shot count; empty ones are greyed out and disabled; the selected one is black with a yellow ring. Stats, map and misses-by-direction follow the selection; if a scope switch empties the selection it falls back to All.
- **Which shot (one per finished hole):** the regulation shot (see "GIR and misses (v12)"): the shot that reached the green in regulation (blue) or the regulation miss (red), bucketed by the distance it was hit from.
- **Map:** green with white rings every 5 ft to 30 ft and room around it. Tracers come up from the bottom (the golfer). Blue = hit, placed at first-putt feet in the recorded direction, labeled in ft (★ = holed). Red = miss, placed in the miss direction at yards-left × 3 ft on the same scale, labeled yards + lie. Misses farther than the picture are clamped to the edge and marked "›". No direction entered: blue "?" straight up at the right distance, red "?" in the bottom-right corner.
- **Stats:** shots, greens hit %, average proximity on greens hit (ft), average proximity overall (misses = yards × 3; OB has no proximity and is left out of the averages), plus misses by direction. This round / All rounds toggle.

## GIR and misses - Scott's definitive rule (v12)
Applies to the GIR tile + map, Approach-miss tile + map, Pin location map, Proximity by distance, the
"Missed greens left/right/short/long" stats and the CSV (`gir` = yes/no per hole, `regulation` = GIR/miss on the regulation shot's row).
- Regulation stroke = par − 2 (par 3: tee shot, par 4: 2nd shot, par 5: 3rd shot), penalty strokes counted.
- GIR: a ball reaches the green (or is holed; a chip-in from ≤30 yd right after also counts) by then. GIR position = first-putt distance/direction (holed = ★).
- Strokes-gained categories: Off the tee = par-4/5 tee shots; Approach = every other shot from more than 30 yd off the green (par-3 tee shots included), by 30-60 (over 30 to under 60), 60-100, 100-130, 130-160, 160-200, 200+ yd (lower number included) with average distance to the pin after the shot (ft on the green, yd x 3 off it, 0 holed; penalty/OB shots left out); Short game (ARG) = off the green from 30 yd and in (`SG.SHORT_MAX_YD`; v125 – was 20 yd in v101–v124); Putting = from the green.
- Otherwise the hole is a miss and the miss is the regulation shot, drawn where it finished (lie, direction, distance to the pin).
  A par-4 tee shot or par-5 2nd shot short of the green is never a miss. If stroke par − 2 was a penalty stroke, the ball actually struck before it is used (e.g. par-4 tee shot OB → the tee shot is the miss; par-5 tee OB → the re-tee, stroke 3, is the miss).
- Exactly one entry per finished hole: GIR + misses = holes, everywhere. The old 50-yd lay-up exclusion and "shot's own result" rule are gone.
- Fairways hit: par-4 and par-5 tee shots only.
- Tracers on the fairway and proximity maps are drawn as gentle ball-flight arcs.

## Proximity: starting lies (v14)
- The strip under the green shows where shots come from: fairway in the middle, rough both sides, a bunker (right), the tee box (par 3s) at the bottom and a trees/other corner (bottom left). Each tracer starts (small white ring) at the lie its regulation shot was hit from. Rough shots go left/right by the direction entered for the shot before (the Dir on that row); with no left/right recorded, the side with fewer shots.
- Lie groups: Fairway, Rough (rough + deep rough), Bunker, Tee, Other (trees, hazard, anything else).
- Lie buttons (All lies / Fairway / Rough / Bunker / Tee / Other, with counts; empty ones greyed out) filter the map, stats, misses-by-direction and the yardage counts. Empty selections fall back to All.
- "By lie" table for the selected yardage: shots, greens hit x/n (%), avg proximity on greens hit, avg overall.
- Practice warning (red row + message): a lie with 3+ shots and no greens hit ("From the rough you've missed 4 of 4 greens — worth some practice."), or 30+ points below the fairway's % (fairway needs 2+ shots).

## Player names (several phones)
Each phone sets a Player name (Settings, or the Player row when starting a round). Its rounds are stamped with that name. Backup files are named after the player (`golf-rounds-<name>-<date>.json`). History can filter by player.

### Future PDF report: colour by distance group (not in the app)
For the planned PDF report, approach tracers can be coloured by the strokes-gained distance group. The helper is in sg.js: `SG.REPORT_GROUPS` (id, name, color, colorName, halo) and `SG.reportGroup(yd)`. Groups are 30–60 (over 30 to under 60), 60–100, 100–130, 130–160, 160–200 and 200+ yd; 30 yd or closer = short game, returns null. Colours: 30–60 purple #6a1b9a, 60–100 blue #0d47a1, 100–130 teal #00838f, 130–160 amber orange #ffb300 (dark halo), 160–200 magenta #d81b60, 200+ brown #6d4c41. When colour means distance, show hit/miss with the end marker: filled dot = hit, white ring with ✕ = miss. The full map implementation is in commit b59bc90; screenshots are screenshots/46*.png. The in-app Proximity map stays as in v22 (40–200 yd 10-yd rail, blue hit / red miss).

## PDF round report (v25)
On any round's stats page tap **📄 Make PDF report**. Built on the phone, offline (jsPDF 4.2.1 bundled in `vendor/`), letter portrait, 9 pages:
(v109 layout: 1 round summary + Quick view + Round stats · 2 scorecard (all rows, see below) · 3 strokes gained … then the map pages)
1 header + score + scorecard + key stats · 2 strokes gained (category, by distance with avg to pin after, every baseline) ·
3 fairways · 4 GIR · 5 approach misses · 6 pin location (one green, 3x3 grid, badge + mini plots per segment, table; empty segments skipped) ·
then one proximity page per distance group with shots (`SG.REPORT_GROUPS`, group colour, lie strip, stats, by lie, misses by direction; first one carries an all-groups summary; empty groups skipped) · 1st putts · 2nd putts. Maps are rendered to 3x images.
Save with the share sheet (`Golf-Round-<date>-<course>-<player>.pdf`, letters/digits/hyphens only; shared as files only, no title/text, so iOS Mail sends it).

## Clubs and layups (v49)
Each shot row (except putts on the green) has an optional club picker: Driver, 3W, 5W, 7W, 4H, 5H, 5i–9i, PW, 52, 54, 56, 58, 60. The tee row on par 4/5s has a **Layup** checkbox.
A layup tee shot is excluded from strokes gained entirely: its SG is set to 0, it is not counted in Off the tee (shots or SG) nor the SG total. The score is unchanged. Stored as `row.club` / `row.layup` (optional fields; older rounds load unchanged); included in backups and the CSV (`club`, `layup` columns).

## My Bag and Wedge ladder (v93; page layout changed in v102)
The **+** menu is New round · Rounds · **Stats** · **My Bag** · Settings (Stats added in v110). My Bag has a **Bag | Wedge ladder** toggle at the top (see v102 below). The player name is in Settings.

**Wedges**: one row per yardage, 40–110 yd in 10-yard steps (40, 50 … 110 – 8 rows). Collapsed, a row shows a one-line summary (e.g. `54° · middle · 1–2° · P2 · hinge 90°`) or "Not set". Tap a row to open it (one open at a time): **Club** (short clubs from My Bag – wedges, PW, 9i, anything 40°+ – shown without carries, since distance depends on the setup; the standard PW/48–60° list if the bag has none; "Other" for free text), **Ball position** (Front, Middle, Back), **Shaft lean** (0°, 1–2°, 3–4°), **Club position** (swing positions P1, P2, P3), each with an optional note, and **Hinge** (wrist hinge: 45°, 90°, Full). Tap a selected chip again to unselect. Saves as you tap/type to `golfsg.wedges.v1`; "Clear" empties a yardage. Included in backups (`wedges` key) and restored when the phone's chart is empty or the backup's is newer; older backups without it restore as before. Entries saved at 45, 55 … 105 yd by the first (5-yard) v93 draft are kept in the stored data and backups, just not shown. Charts saved with the first v93 draft options are converted when read (ball Back/Back of center → Back, Center → Middle, Forward/Forward of center → Front; lean Neutral → 0°, Slight → 1–2°, Strong → 3–4°, Leaning back → a note; old clock hand positions → a Club position note).

## Wedge ladder (v94, v95)
- **High / Low flight:** every yardage has two setups. The **High flight · Low flight** toggle at the top of the Wedge ladder (opens on High) switches the whole list; the header count, row summaries, simple view, Edit and Clear all work on the selected flight. Stored in `golfsg.wedges.v1` as `rows` (High – v93 charts and old backups land here, Low starts empty) and `low` (Low); both go into backups and restore. The Profile card shows e.g. "3 of 8 yardages set · Low 1 of 8".
- **Wedges page:** opens in a simple view. Tapping a yardage that's set shows just three lines – Club, Ball position, Club position (shaft lean and hinge are still saved, just not shown); the row headers show club · ball · position. Tapping an empty yardage opens the full editor. The **✎ Edit** button under the list turns on edit mode (it reads **✓ Done editing**): tapping any yardage opens the full editor (club, ball position, shaft lean, club position, hinge, notes, Clear/Done) and the headers show everything.
- **Scoring page (v95):** the Wedges yardages are **carry** distances, not distances to the pin – a 50 yd pin on a downhill lie may want a 40 yd carry that bounces and runs out; a 60 yd pin on an uphill slope may want a 70 yd carry that lands and pulls back. So any shot **100 yd or less** (more than 0; not on the green, not OB) gets a **Wedge** dropdown instead of the club picker. It lists three carries around the pin distance: the distance rounded to the nearest 10 (halves round up – 73 → 70, 75 and 77 → 80), then 10 less and 10 more, slid to stay inside 40–110 (60 → 50/60/70, 73 → 60/70/80, 77 → 70/80/90, 40 or a 15 yd chip → 40/50/60, 100 → 90/100/110). Each carry appears under **High flight** and **Low flight** (e.g. "70 yd · High · 54° · Middle · P2"), so about 6 entries; carries with no club yet show greyed ("70 yd · Low · not set") and can't be picked. Nothing is preselected ("Choose carry…"). Typing a different distance redoes the three carries but never picks or changes anything; a carry you already chose stays selected (and stays in the list) even if it's outside the new three. Choosing one sets the shot's club (strokes gained and club stats work exactly as before), saves the carry and flight on the shot (`wedgeY`, `wedgeF`) so it shows again after a reload, and shows a small card under it: Flight, Carry, Club, Ball, Position, plus lean and hinge if set. "Choose carry…" clears it.
- Over 100 yd → the normal club picker (a club chosen from the ladder stays). If no yardage has a club in either flight, shots use the normal club picker. A shot that already has a club that isn't a ladder pick (e.g. 7i at 100 yd, or an automatic pick from v94) keeps it and shows it in the dropdown. Voice entry is unchanged.

## Round stats page (v96)
- **Top box** (right under the title bar): **Score · To par · Yards · Putts**. The big "78 / +6 vs par · 18 holes done" header, the old TOTAL row under the scorecard and its Par / "18/18 holes" columns are gone. To par counts finished holes only; a round that isn't finished shows a small "thru N" under the score.
- **Quick view** (under the box): three tiles – **Fairways** % (hit / par-4 and par-5 tee shots), **GIR** % (greens / finished holes) and **Putts** (total, per hole). Each shows the strokes gained of its category, green when positive and red when negative: Fairways → *Off the tee* SG, GIR → *Approach* SG, Putts → *Putting* SG (the same numbers as in the Strokes gained section, against the round's baseline).
- **Stats:** every detailed tile (Fairways hit, Greens in regulation, Approach misses, Proximity, Pin location, Putts, 1st putt misses (<10 ft), Lag putts (>10 ft), Club performance, Penalty strokes, Tee misses L / R) is a row that starts **collapsed** with its headline number on the right. Tap the row to open it (the full tile – tap it again for the map) and tap again to close it. Open rows stay open while you go in and out of maps; another round starts collapsed.
- The scorecard legend is smaller and lighter, and the "Blank = hole not finished…" note is gone. The scorecards (tap a hole to edit) are unchanged. The live-share viewer is unchanged.

## Backups (v223)
In **Settings**, **Back up rounds** saves all rounds, saved courses, My Bag, your Wedges chart, practice and short-game tests as one file (`golf-rounds-<name>-<date>.json`). Choose *Save to Files* in the share sheet (or iCloud Drive). **Restore from backup** adds rounds from a file; rounds already on this phone are not duplicated.

If you have saved rounds and have not saved a backup file in 14 days (or ever), Home and Settings show a short reminder: *It's been a while since your last backup. Save one to Files.* **Save to Files** starts the usual backup. **Not now** hides the reminder for 14 days. It is not shown to a coach who has no rounds of their own.

Google Drive automatic backup was removed in v223. A phone that had Google Drive or OneDrive connected just opens as normal; the old sign-in state on the phone is quietly cleared (nothing already stored in Drive is touched).

## OneDrive removed (v101)
The OneDrive card, sign-in (MSAL), *Restore from OneDrive* and *Save to OneDrive* were removed in v101. Leftover OneDrive settings and a leftover Microsoft sign-in return (`#code=…`) are still cleared quietly when the app opens.

## Best vs worst rounds (v100)

The "Where the strokes go" table on the Best vs worst rounds page is laid out more clearly now:

- **Best** and **Worst** each get their own group of columns. Best is tinted soft green and Worst soft red. The top of each group says how many rounds it covers and their average score; with one round it shows the date and score instead.
- Each group has three short columns: **Avg ft** (how far from the hole your approaches finished), **GIR** (greens hit) and **SG** (strokes gained per round). Each cell now holds one number, so there are no more "27 ft · 30 ft" cells.
- **Gap** sits on the right behind a thin divider line and keeps its colours: green when your best rounds do better there, red when they don't.
- Rows are the distance ranges, grouped under small labels: Approach (yards), Short game (yards) and Putting (first putt, feet).
- It fits a 390 px phone screen without anything wrapping or getting cut off.
- The lists of best and worst rounds above the table are now tinted cards showing the date, course and score.

## Change player (v99)
For rounds saved under the wrong name (e.g. Quincy's rounds saved as *Scott Leland*).

- **Rounds → 👤 Change player**: tap the rounds to move (a tick shows), or use *Select all shown* – pick a player chip first to see only that player's rounds. The bar at the bottom says *Move 3 rounds to…*.
- Choose a name: the names already on this phone (from rounds and the Player name; *Quincy* comes first as the suggestion), or *New name…* to type one. Typing an existing name in any upper/lower case uses that name.
- A card asks first – *Move 3 rounds to Quincy?* – with *Move* / *Cancel*. Cancel changes nothing (in Rounds your ticks stay).
- One round: open it and tap **👤 Change player** under *Send round*.
- What changes: only the round's player name, plus an *updated* time (so it wins when phones' backups are merged) and a small note of the old name (`movedFrom`). Same round id, shots, stats.
- The name change is saved on this phone. Save a new backup file afterwards if you want the file to use the new name.
- A round sent with *Send round* doesn't carry the note.

## Google Drive backup removed (v223)
Google Drive automatic backup (added in v98) was removed in v223. Back up with **Back up rounds** in Settings and save the file to Files. See **Backups (v223)** above.

## Send round (v97)
For sending one saved round to another phone (e.g. Scott keeps score at Quincy's tournament and sends the round to her phone). No accounts or server – the round travels as a file or a text code.
- **Send:** Round stats → **📤 Send round** (under Export CSV). The sheet has two choices:
  - **📄 Send as a file** – opens the iPhone share sheet (AirDrop, Messages, Mail, Save to Files) with `Pin-High-Round-<date>-<course>.json`. Phones without a share sheet download the file instead.
  - **💬 Send as a text code** – a code starting `PINHIGH1:` that holds the whole round. It is gzip-compressed (about 750 characters for an 18-hole round) when the phone can compress (iOS 16.4 and newer), otherwise plain, about 6,000 characters. It opens the share sheet with a short message plus the code; if there is no share sheet it copies the code ("✓ Copied") and shows it in a box.
  - The file and the code carry `{ pinhigh: 'round', v: 1, sent, round }`. The round is exactly as stored, the same as in the backup file: every hole and shot, pins, clubs, course, tee, date, baseline.
- **Receive:** Rounds → **📥 Add a round** (tools row above the list) opens a sheet with **📂 Choose file** and **Paste code** + **Add**. The pasted text can be the whole message – the app finds the `PINHIGH1:` code in it. Anything else gets a friendly message:
  - not a code
  - not a Pin High round
  - damaged
  - from a newer version
  - a full backup file, which points to Settings → Restore from backup
- **Confirmation card:** shows course, date (and tee), score, to par and holes, with "Goes into <player>’s rounds". Then **Add** / **Cancel**.
- **Add:** the round keeps its original id. It is stamped with *this* phone's player name (no name set → it simply counts as this phone's own). It is never the round in progress.
- **No duplicates:** if the same id – or the same course, start time and identical shots – is already there, the app says "This round is already in your history" and adds nothing.
- **After adding:** **View round** opens its stats. Strokes gained and every stat are worked out on the phone as for any round, and it goes into this phone's backups like any of the player's own rounds.

## My Bag (v92)
Open from the **+** menu → **My Bag** (Bag tab). Add clubs by manufacturer → model → club/loft (Titleist, TaylorMade, Callaway, Ping, Srixon, Cleveland, Mizuno, Cobra, PXG, Wilson, Bridgestone, Honma, Tour Edge, XXIO, Vokey, Scotty Cameron, Odyssey, Ben Hogan, Sub 70, Lynx; "Other brand" / "Model not listed" for anything else, plus a custom club name and loft). Lofts are typical stock lofts and editable. One club per name (adding a second 7i replaces the first). Enter each club's **carry** in yards; sort by club or by carry; tap a club to edit or remove it.

**Baseline** = the conditions the carries were hit in (default Reno: 5,000 ft, 70°F; "Change" to edit). The **elevation** (0–9,000 ft) and **temperature** (30–110°F) sliders show every club's carry for other conditions, with the difference; "Back to my baseline" resets them. "Show these carries in the club picker" labels the round's club picker (e.g. `7i · 144`).

Physics: a point-mass ball flight (drag + lift, spin decay) is solved per club at its loft with typical launch/spin, with ball speed calibrated so the baseline conditions give exactly the entered carry; the new carry = entered carry × (simulated carry in the new air ÷ simulated carry in the baseline air). Air density from the ISA pressure at that altitude and the temperature (dry air). Roughly +1.2% per 1,000 ft for a driver and ~1.5 yd per 10°F, in line with published rules of thumb (Titleist ~1.16%/1,000 ft). Example: 250 yd driver / 150 yd 7i at Reno 5,000 ft/70°F → about 239 / 144 yd in San Diego (0 ft, 75°F). Not included: wind, humidity, ball temperature, firm/soft ground (roll).

In a round, when the bag has clubs, the club picker lists only bag clubs (no putter); a shot that already has a club not in the bag still shows it. Voice clubs map to the bag (e.g. "gap wedge" → your GW or the nearest wedge loft). Strokes gained is unaffected. Stored in `golfsg.bag.v1`; included in backups (`bag` key) and restored when the phone's bag is empty or the backup's bag is newer.

## Rounds, Settings and My Bag (v102)
- **Rounds** (was "History"): a tight list, like a scorecard app's Scores list, instead of big tiles. A small header row (Score · Holes · Date · To par/SG · Course), then one thin row (about 58 px) per round inside one soft rounded panel with thin lines between rows – 10 or more rounds fit on an iPhone screen without scrolling.
  - **Score circle** tinted by to par, counted per 18 holes so a 9-hole round is judged fairly: under par = soft green; even to +18 (par to bogey golf) = soft blue-grey; worse than +18 = soft red.
  - **Holes pill**: 18 (or 9); an unfinished round (fewer holes done, or the round in progress) shows the holes done in a dashed amber pill, and "Unfinished" in front of the tee/player line.
  - **Date** as 07/13 with the year small underneath; **To par** with SG small and coloured underneath; **Course** with tee · player small underneath.
  - Tap a row to open its round stats. A small grey 🗑 at the far right of each row deletes – it still asks "Delete the round from … for good?" first.
  - Tools are one slim row of small buttons: 📥 Add a round · 👤 Change player · ⚖ Best vs worst · 🎯 Scoring chances (was Birdie zone). The player filter is a slim row of chips. Select mode (Change player) puts a tick circle in front of each row and hides the trash.
  - Every "History" label now says "Rounds" (+ menu, page title, ‹ Rounds back buttons, Settings button, tips, messages). Internal names (`history` screen, `data-act="history"`) are unchanged.
- **Settings** (was "Archive"): the Archive button on Home is gone; the same page now opens from the **+** menu as **Settings** (title, ‹ Settings back button from Courses, tips and messages renamed). Home shows only the **+** button (and Resume when a round is going).
- **+ menu**: New round · My Bag · Rounds · Settings. **Profile is gone** – once My Bag and Wedges moved out it only held the player name, which Settings already shows, so the name lives in Settings only.
- **My Bag** has a **Bag | Wedge ladder** toggle at the top. Bag = the clubs view (carries, elevation/temperature, sort, add/edit); Wedge ladder = the Wedges view (40–110 yd, High/Low flight, Edit). Both use ‹ Home; there is no separate Wedges button.
- Cache `golf-sg-v102`.

## Scorecard (v103)
The round's scorecard is now **one soft, rounded card** (it replaces the old Front 9 and Back 9 tables). Swipe it sideways to see more: holes 1–18, then **OUT**, **IN** and **TOT**. The row names stay stuck on the left while you swipe, and the swipe glides on iPhone. Rows are short (about 31 px), the type is light, and the lines are thin. The page itself never scrolls sideways. Tap any cell in a hole's column (hole number, score, any stat) to open that hole, the same as before. Holes not finished yet are blank, apart from their par and length.

Rows, in three groups split by a thin line (there is no player-name row):
- **Score group**
  - **Hole** – 1 to 18.
  - **Par** – the hole's par.
  - **Length** – the hole's yards (the tee distance you typed).
  - **Score** – your strokes, penalties included, with the usual shapes: circle = birdie, double circle = eagle or better, square = bogey, double square = double bogey or worse, plain = par. The small legend under the card explains them.
- **Strokes gained group** – same numbers as the Strokes gained section, split per hole. Green = gained, red = lost; the deeper the colour, the bigger the number. A blank cell means no shot of that kind on that hole (e.g. OTT on a par 3).
  - **TOT** – strokes gained for the whole hole.
  - **OTT** – off the tee (tee shots on par 4s and 5s).
  - **APP** – approach (shots from more than 30 yd, including par-3 tee shots).
  - **ARG** – around the green (shots from 30 yd or less, off the green).
  - **PUTT** – putting (every stroke from the green).
- **Stats group**
  - **Putts** – strokes played from the green.
  - **GIR** – ✓ when you were on the green in regulation (par minus 2 strokes, penalties counted), ⊘ when you weren't.
  - **Club** – the club you hit off the tee, if you picked one (Driver shows as DR, 7i as 7I). Blank if no club was picked.
  - **FIR** – fairway hit off the tee on a par 4 or 5 (✓ / ⊘); a dash on par 3s. Same rule as the Fairways number.
  - **Drive dist** – how far the tee shot went on a par 4 or 5 (tee distance minus the distance left), in yards. Blank on par 3s and when the tee shot was OB or a penalty.
  - **1st putt** – how far away your first putt was, in feet.
  - **Last putt** – how long the putt you holed was, in feet (on a one-putt it's the same as the 1st putt; blank if the ball was chipped in).
  - **Up & down** – you missed the green in regulation and then had a short-game shot (off the green, 30 yd or less): ✓ if you holed out in 2 strokes or fewer from there, ⊘ if not. Blank when there was no chance (green hit in regulation, or no shot from 20 yd or less).
  - **Sandies** – the same, when that short-game shot was from a greenside bunker.
  - **Recovery** – a shot (not the last one) finished in trouble: in the trees, in a hazard / penalty area, OB or with a penalty. ✓ if you still made par or better, ⊘ if not. Blank when nothing went into trouble.
- **OUT / IN / TOT columns**: par, length, score, putts and strokes gained are added up (finished holes only). GIR, FIR, Up & down, Sandies and Recovery show "made / chances", e.g. GIR 7/18, FIR 8/14. Drive dist, 1st putt and Last putt show the average. Club is left blank.
- Cache `golf-sg-v103`.

## Putt misses and lag putts (v104)
_(v105 changed these to the first putt of each hole only – see below.)_
Putts are now judged in two ways, depending on how far away they start (the first-putt distance of each putt, any putt on the hole):
- **Putt misses (10 ft and in)** – only putts that start **10 ft or closer** count. Two groups: **Under 6 ft** and **6–10 ft** (a putt from exactly 10 ft is in the 6–10 ft group). The old 10–20, 20–30 and 30–50 ft groups are gone from the tile, the map buttons, the help text and the PDF. The tile shows how many of these putts you missed and "made X/Y (putts of 10 ft and in)".
- **Lag putts (over 10 ft)** – every putt that starts **more than 10 ft** away. It doesn't need to go in, it just needs to finish **inside 3 ft**: a putt that finishes 3 ft or closer (exactly 3 ft counts) or goes in is good. The new tile, right under Putt misses, shows e.g. "4 / 6" and "4 of 6 finished inside 3 ft (67%) · avg leave 3.4 ft". Avg leave = the average distance left after the lag putt (holed = 0 ft). Where a putt finished uses the same finish distance as the putt-misses map (the next putt's distance).
- Tap either tile to open the putt-misses map. Under the map a **Lag putts** box shows the same lag numbers for the scope you pick – **This round** or **All rounds** – and the PDF's putt-miss pages show them too.
- Not changed: strokes gained (including putting), the 1st putt stats and the putting map.
- Cache `golf-sg-v104`.

## Putt misses and lag putts – first putt only (v105)
_(v106 renamed these and shortened the wording – see below; the counting is the same.)_
Both stats now look at **only the first putt on each hole**. A second or third putt never counts, so a tap-in after a lag putt no longer pads the numbers.
- **Putt misses (1st putt, 10 ft and in)** – the hole's first putt, when it starts **10 ft or closer**. Groups: **Under 6 ft** and **6–10 ft** (a first putt from exactly 10 ft is in 6–10 ft). The row reads e.g. "2 of 3 missed"; opened, the big number is the misses and the line under it reads "Missed 2 of 3 first putts from 10 ft and in (made 1)".
- **Lag putts (1st putt, over 10 ft)** – the hole's first putt, when it starts **more than 10 ft** away. Good = it went in or finished **within 3 ft** (exactly 3 ft counts). The row reads e.g. "3 of 5 inside 3 ft"; opened: "3 of 5 first putts from over 10 ft finished inside 3 ft (60%) · avg leave 3.9 ft" (avg leave = average distance left after that first putt, holed = 0).
- The putt-misses map (This round and All rounds) uses the same first putts: title "Putt misses – 1st putts", "N missed of M first putts from 6–10 ft", a **1st putts made** "X of Y" box, and a **Lag putts (1st putt, over 10 ft)** box with **Finished inside 3 ft** and **Avg leave**. The PDF pages are called "Putt misses (1st putt) – 6–10 ft" / "– Under 6 ft" and carry the same numbers.
- Not changed: strokes gained (including putting), the Putts tile and 1st putt stats, and the putting map – they still use every putt.
- Cache `golf-sg-v105`.

## 1st putt misses and Lag putts – wording (v106)
Wording only; what is counted is the same as v105 (first putt of each hole only).
- **1st putt misses (<10 ft)** – row value e.g. **2/3 missed** – since v112 shown as made instead: **1st putts made inside 10 ft 1/3 (33%)** (see v112 below) – (misses / first putts from 10 ft and in; a first putt from exactly 10 ft is included). Opened: big **2/3 missed**, small line "1st putts from 10 ft and in · 1 made".
- **Lag putts (>10 ft)** – row value e.g. **12/12 inside 3 ft** – since v112 **12/12 (100%)** – (first putts from over 10 ft that went in or finished within 3 ft / all of them). Opened: big **12/12 inside 3 ft**, small line "100% inside 3 ft · avg leave 1.2 ft".
- Map: title **1st putt misses (<10 ft)**, line "2/2 missed – 1st putts from 6–10 ft this round", box **1st putts made 0/2**; lag box **Lag putts (>10 ft) – this round** with **Inside 3 ft 3/5 (60%)** and **Avg leave**. PDF pages: "1st putt misses (<10 ft) – 6–10 ft" / "– Under 6 ft".
- Cache `golf-sg-v106`.
- The **Missed greens L / R** and **Missed greens short / long** rows are gone from Round stats (Tee misses L / R is now the last row above Make PDF report). The app still records where approaches missed – the Approach misses tile and map, the PDF and the CSV are unchanged.
- **My Bag – Adjust for playing conditions:** the card with the elevation and temperature sliders is now a section you open and close, **closed** each time you open My Bag. Closed, it shows the title **Adjust for playing conditions**, the line **Carries entered at 5000 ft · 70°F** (plus e.g. **· now 0 ft · 75°F** when the sliders are moved away from your baseline – it updates live while you drag) and a chevron. Tap it to open: Carries entered at … Change, Playing somewhere else?, the two sliders, Back to my baseline, the club-picker checkbox and the note all work exactly as before. The adjusted column in the club list still shows while it's closed.
- Cache `golf-sg-v106`.

## Lighter type everywhere (v106)
No more large bold text anywhere in the app. Only sizes and weights changed (an override block at the end of `styles.css`); layout, tap targets and logic are the same.
- Big buttons (Make PDF report, Export, Send round, Start round, Save, Close …): 18px regular instead of 22px bold.
- Page titles and headings: 17–20px medium instead of 21–24px bold/black; the hole title 22px regular (was 30px bold). The Pin High title on Home is 32px light (was 40px).
- Big numbers: stat tiles (including the big number in an opened Round stats tile), proximity / putting / 1st putt / lag cells 22px regular (was 26px black); score and to-par 24px regular (was 34px); Quick view 22px light.
- Strokes gained header, map titles and summaries, Best vs worst, Birdie zone count, Rounds list, My Bag, Wedge ladder, Settings, scorecard labels, chips and toggles: 500 at most for small labels, 400 for normal text (was 600–900).
- On-screen fairway % on the tee map is medium. The small labels drawn on the maps stay bold so they read on the green and fairway.
- **The PDF report is unchanged.**
- Screenshots: `light-fonts-home.png`, `light-fonts-rounds.png`, `light-fonts-stats.png`, `light-fonts-bag.png`.
- Cache stays `golf-sg-v106`.

## App version line (v107)
- **Settings:** the last line of the page is a small, light grey **Pin High v107** (12px, light weight).
- **Home:** the same text, smaller (11px) and light, at the very bottom of the photo; the Resume round pill stays above it.
- The version lives in ONE place: `appVersion` in `config.js` (now `'v130'`). The service worker cache name in `sw.js` must be `golf-sg-` + that version; `tests/version-focused.js` fails if they ever differ. Each new version: change both (the cache name has to change in sw.js itself so phones pick up the update).
- Screenshots: `version-settings.png`, `version-home.png`.
- Cache `golf-sg-v107`.

## My Bag – Use density altitude (v108)
- In **Adjust for playing conditions** (still closed each time you open My Bag) there is a new checkbox **Use density altitude** (off by default) with a small **?** next to it.
- **Off:** exactly as before – Elevation and Temperature sliders.
- **On:** the two sliders are replaced by ONE **Density altitude** slider (−3,000 to 12,000 ft, steps of 100) and a box you can type in. The box takes negative numbers (the iPhone shows the full keyboard so the minus key is there; there is also a **±** button). Out-of-range numbers are pulled back to −3,000 / 12,000.
- **The math:** density altitude is turned into air density with the standard atmosphere (ISA – 59°F at sea level, about 2°C cooler per 1,000 ft), the same pressure formula the sliders use. Your carries were entered at 5,000 ft · 70°F, which is about **6,835 ft density altitude** – so typing 6835 means "same air", and the same ball-flight model as the sliders gives the change. The two modes give the same carries when they describe the same air.
- Sample bag (entered at 5,000 ft · 70°F): Driver 250 → **252** at DA 8,000 ft, **234** at DA −1,200 ft; 7i 150 → 151 / 141; PW 118 → 119 / 108; 56° 90 → 91 / 82.
- Closed summary: "Carries entered at 5000 ft · 70°F · now 8000 ft density altitude". Club list column header: "DA 8000 ft". **Back to my baseline** resets whichever mode is on. "Show these carries in the club picker" works in both modes. The checkbox and the value are saved on the phone (and in backups).
- **?** opens a short card: what density altitude is, Reno / Sacramento examples, and the free iPhone app **Density Altitude+** by Rate of Climb (App Store link opens in a new tab). Close or tap outside to close it.
- Screenshots: `da-collapsed.png`, `da-open-unchecked.png`, `da-checked-negative.png`, `da-help.png`.
- Cache `golf-sg-v108`, `appVersion: 'v108'`.

## PDF report – columns line up + new scorecard (v109)
- **Every table lines up.** Each table now has one list of columns (where it starts, how wide, left or right). The header and every row use that same list, so a header like **SG** or **Avg to pin after** sits right over its numbers: number columns are right-aligned (header too, at the same right edge), words are left-aligned. Columns shrink to fit if they would ever go past the margin, long headers wrap to two lines, and notes under tables wrap inside the margins.
- **Light type:** no bold anywhere in the PDF; headings are just a little bigger and darker, table headers light grey on a soft green-grey band.
- **Same top on every page:** player · course · date on the left, Pin High on the right, the page title, and "Page x of n" at the bottom.
- **Page 1 – Round report:** Score / To par / Yards / Putts / Strokes gained, the Quick view (Fairways, GIR, Putts with their SG) and the Round stats list exactly as on the phone, including 1st putt misses (<10 ft) and Lag putts (>10 ft) (the removed Missed greens rows stay out), plus 3-putt holes.
- **Page 2 – Scorecard:** the v103 scorecard in two halves (Front 9 + OUT, Back 9 + IN + TOT) with every row: Hole, Par, Length, Score (circle / double circle / square / double square), Tot, OTT, APP, ARG, Putt (strokes gained vs the round's baseline, shaded green / red like the phone), Putts, GIR, Club, FIR, Drive dist, 1st putt, Last putt, Up & down, Sandies, Recovery. Yes / no are small tick and slash icons. The numbers come from the same function as the screen card (`scorecardData`), and the test checks they match cell for cell.
- **Page 3 – Strokes gained:** By category, By distance (with Avg to pin after) and Same round vs every baseline, all aligned.
- Then the map pages as before (fairways, GIR, approach misses, pin location, proximity groups, 1st / 2nd putts, 1st putt misses groups, and the all-rounds heat pages when there is more than one round).
- Sample from the test round: `screenshots/pdf-v109-p1.png` … `pdf-v109-p6.png` (first 6 of 14 pages, 110 dpi).
- Cache `golf-sg-v109`, `appVersion: 'v109'`.

## Stats – trends over time (v110)
*(The page was rebuilt in v116 – see “Stats graphs (v116)” at the end. The numbers per round are the same.)*
Open from the **+** menu → **Stats** (New round · Rounds · Stats · My Bag · Settings). ‹ Home goes back.
- **Which rounds:** the chosen player's *finished* rounds, oldest to newest. Player chips (All players / each name) work like the Rounds filter and start on this phone's player. Unfinished rounds (the same ones Rounds marks *Unfinished*) are left out; a note says how many.
- **All / Last 10 / Last 5** at the top changes both charts and the table.
- **Strokes gained per round:** one line each for TOT, OTT, ARG, APP, PUTT, with a dashed zero line. Tap a coloured name to hide/show its line; tap a round to see its date, course, SG numbers, score and putts.
- **Fairways, greens and short putts:** % fairways hit, % greens in regulation, % putts made inside 10 ft (0–100%).
  - *Putts made inside 10 ft* = of every putt that started 10 ft or closer (1st, 2nd or 3rd putt), the share that went in. A round with no such putts has no point.
- **Averages per round** table: SG TOT/OTT/ARG/APP/PUTT, score, to par, putts per round, putts per GIR hole, fairways hit, GIR, putts made inside 10 ft, 2-putts and 3-putts per round, and the round count. Columns: *Last 5* and *All rounds* (or *Last 10*; one column when Last 5 is picked).
  - Each number is the average of the rounds' own numbers; a round with nothing to count (e.g. no par 4s/5s for fairways) is skipped for that line.
  - 2-putts / 3-putts = holes with exactly 2 / 3 or more putts.
- **Same numbers as each round:** SG comes from the same scorecard data as the Round stats screen and uses each round's own baseline. The baseline box can switch every round to one baseline (e.g. PGA Tour) to compare like with like.
- New helpers in `sg.js`: `puttsInside10`, `trendAvg`, `lastN`. Charts are plain SVG drawn in the app – no libraries, nothing loaded from the internet, works offline.
- Screenshots: `screenshots/menu-stats.png`, `stats-trends-top.png` (SG chart), `stats-trends-mid.png` (% chart), `stats-trends-table.png`.
- Cache `golf-sg-v110`, `appVersion: 'v110'`.

## Percent next to the fractions in Round stats (v111)
- The **Stats** list on the Round stats page now shows a whole percent, in lighter grey and a touch smaller, right after each fraction:
  - Fairways hit `4 / 14 · 29%`, Greens in regulation `10 / 18 · 56%`,
  - 1st putt misses (<10 ft) `2/7 · 29%` (the share missed), Lag putts (>10 ft) `9/11 · 82%` (the share left inside 3 ft).
  - (v112: shown in brackets and not grey – see v112 below.)
- To keep every row on one line at phone width, those two putting rows dropped the words "missed" / "inside 3 ft"; the opened tiles still say them ("2/7 missed", "82% inside 3 ft · avg leave …").
- No percent when there is nothing to count (e.g. `0 / 0` fairways on a par-3 course), and none on Pin location, Putts, Penalty strokes or Tee misses L / R (a left / right split, not a fraction).
- The PDF page 1 "Round stats" table reads the same rows, so it shows the same percents (right-aligned in the "This round" column).
- Screenshot: `screenshots/stats-percent-v111.png`. Cache `golf-sg-v111`, `appVersion: 'v111'`.

## Percents in brackets + 1st putts made inside 10 ft (v112)
- The percents next to the fractions in the Round stats list (and the PDF page 1 Round stats table) are no longer grey: same dark colour and size as the number, regular light weight, in brackets – e.g. **9 / 12 (75%)**, **17 / 18 (94%)**, **4/7 (57%)**, **7/11 (64%)**. Still no percent on x / 0, Pin location, Putts, Penalty strokes, Tee misses L / R.
- **1st putt misses (<10 ft)** is now **1st putts made inside 10 ft** – same putts as before (the 1st putt on each hole, from 10 ft and in; exactly 10 ft counts), but it counts the ones that went in: row `4/7 (57%)`, opened tile **4/7 made** with "57% made · 1st putts from 10 ft and in".
- Its map keeps the two groups (Under 6 ft and 6–10 ft; exactly 10 ft is in 6–10 ft). Title "1st putts made inside 10 ft"; the line under the group buttons reads e.g. **2/5 made (40%) – 1st putts from 6–10 ft this round**. The picture still draws where the missed ones finished (left / right / short / long percentages are of the misses).
- PDF: the map pages are titled "1st putts made inside 10 ft – 6–10 ft" / "– Under 6 ft"; the note under the page 1 table says "1st putts made inside 10 ft = first putts from 10 ft and in that went in."
- Lag putts (>10 ft), the Putts tile and all strokes gained numbers are unchanged. The Stats trends page already said "Putts made inside 10 ft" (every putt from 10 ft and in, not only 1st putts) – unchanged.
- Screenshot: `screenshots/stats-paren-v112.png`. Cache `golf-sg-v112`, `appVersion: 'v112'`.

## Courses near me (v113)
- New round has a **📍 Courses near me** button. Before anything is asked it says: "Pin High uses your location once to find nearby courses. It isn't saved or sent anywhere." Then one approximate location reading (10 s limit). If location is turned off, doesn't answer or isn't available, it goes straight to **Search by name or town**. "Search by name instead" skips location altogether.
- **The course list** – `data/us-courses.json`, about 14,500 US courses (name, town, state, map spot, 9 or 18 holes, par) from OpenGolfAPI. It is downloaded the first time the button is used (about 280 KB over the network) and kept in its own phone cache (`pinhigh-courselist-v1`), so new app versions don't download it again. The service worker leaves `/data/` alone and never deletes that cache. Shown as the nearest 5 in a tight list like the Rounds page – one line per course, "Pebble Beach Golf Links · Pebble Beach, CA · 18 holes" with the distance (1.2 mi) at the right, thin lines between rows, 42 px rows so 10 fit on screen; a long name ends in "…" (the town and holes are cut first). **Show more** adds 5, and the search box finds any course by name or town (same rows). Courses already saved get a small "saved" tag. "Is it one of these?" and the "Which course?" choice use the same rows.
- **Rebuilding the list**: download `opengolfapi-us.ndjson.gz` from github.com/opengolfapi/data releases, unzip, run `python3 tools/build-course-list.py opengolfapi-us.ndjson`. It keeps one row per club (OpenStreetMap often maps a club several times), works out 9 or 18 holes from the total par, and tidies a few names.
- **The scorecard** comes from GolfCore (golfcore.org) through Pin High's relay, `GOLFCORE_BASE` in `config.js` = `https://pinhigh-golfcore.pinhigh.workers.dev/v1` (a Cloudflare Worker that mirrors api.golfcore.org/v1 and adds the GolfCore key on the server – there is no key anywhere in the app). The relay only answers the GitHub Pages site and localhost:8850 / 8080.
- **How a picked course is matched**: one GolfCore search around the list course's map spot (`/courses?near=lat,lng&radius=3&limit=10`). Each result gets a name score – the share of real words in common, ignoring words like golf, club, course, country, CC, GC, links, the, resort, municipal – and its distance. It is used straight away only when it is clearly the same course: the same name within 3 miles, or mostly the same name within 1.5 miles, and no second course equally good next to it. Otherwise Scott sees "Is it one of these?" with up to 5 GolfCore courses (and "None of these – type it in myself"). Then one more request fetches the scorecard. Two requests per new course – the free GolfCore plan is 500 a month.
- **Saving**: it becomes an ordinary saved course (`golfsg.courses.v1`, backed up like the others) with par, stroke index and every tee box (yards per hole, total, and rating/slope – men's first, e.g. "74.9/144"), plus `src: 'golfcore'`, `gcId` (the GolfCore name), `gcUrl`. Clubs with several courses (e.g. Red/White, Red/Yellow) ask which one. Tee chips are compact and on one line: a small dot, the name, then yards and rating/slope in small type.
- **Tee dots** (everywhere tee chips appear: New round and the course editor's tee boxes): a fixed 10 px circle drawn in CSS – nothing is downloaded, so nothing pops in or shifts. Colour words in the tee name give the colour (black, blue, navy, white, red, maroon/burgundy, gold, yellow, green, silver, grey, orange, purple, copper, bronze, tan, pink, teal, brown, platinum), "Men's", "Women's", years etc. are ignored; two colours (e.g. Blue/White, Gold/White Combo) give a half-and-half dot. White is a white dot with a thin outline. Names without a colour ("1 feather", "Championship", "Forward", "Main tees") get a plain white circle with a thin grey outline. Screenshot: `screenshots/tee-dots.png`.
- **Never overwritten**: a course already saved (from the list, by GolfCore name, or same id) is always used as saved – nothing is fetched again. Editing an imported course marks it `edited`.
- **Missing holes** stay blank, and New round shows "Some holes are missing – tap to fill in", which opens the editor. No connection, lookups used up, or a course GolfCore doesn't have: a plain message, Try again where it helps, and **✎ Type in par & yardages** (the editor with the name filled in).
- **Credits**: "Course data: GolfCore" (links to that course's golfcore.org page) under the tee chips and on the course editor; Settings ends with one short line, "Course data: GolfCore · OpenGolfAPI (ODbL) · © OpenStreetMap", each a link (the list file itself carries the full "Contains data from OpenGolfAPI (opengolfapi.org), ODbL 1.0 – © OpenStreetMap contributors").
- **Before Dec 4, 2026**: GolfCore stops answering without a key on Dec 4, 2026 (00:00 GMT = Dec 3, 4 PM Pacific). Create a free key at platform.golfcore.app and add it to the relay Worker as a secret – nothing in the app changes.
- Screenshots: `screenshots/courses-near-picker.png`, `-permission.png`, `-list.png`, `-tees.png`, `-missing.png`, and `screenshots/tee-dots.png`. Cache `golf-sg-v113`, `appVersion: 'v113'`.

## Tee list folds, even tee rows, roomier benchmark menu (v114)
- **Tee box folds to the chosen tee**: after a tee is tapped, the list closes to one row – dot, name, yards, rating/slope and a small ▾ at the right. Tap the row (or the ▾) to open the full list again; picking a tee closes it again. Under it stay "＋ Add tee box", "Course data: GolfCore" and "✎ Rename tees or fix numbers" (small text), so Start round is on screen without scrolling.
- **When it starts open or folded**: a course with several tees and no tee picked yet shows the list open (first tee marked, as before). If Scott has played that course before, the tee from his last round there is picked and shown folded. Coming back from the course editor shows the saved tee folded. A course with one tee shows that one row.
- **Even tee rows**: every tee is one full-width row, left-aligned, on one line – a long name such as "Sage Combo 3 Women" ends in "…", the yards and rating stay on the same line at the right. No more centred or wrapped chips of different widths.
- **Compare my shots against**: the menu is now the same height as the Player row (48 px), regular-weight 17 px text with a small ▾, so "PGA Tour" is no longer squashed or cut off on iPhone. The New round sheet's rows also no longer shrink when the sheet is long – it scrolls instead.
- Screenshots: `screenshots/tee-collapsed-v114.png`, `screenshots/tee-expanded-v114.png`, `screenshots/benchmark-select-v114.png`. Cache `golf-sg-v114`, `appVersion: 'v114'`.

## Compact hole screen (v115)

- The hole header reads "Hole 1 · 349 yd · Par 4 · SI 7". Yardage comes from the chosen tee on the saved scorecard (if the course has no yardage, the first shot's distance is used); Par and SI (stroke index) come from the card.
- The Par 3 / 4 / 5 buttons are gone. Par is just shown. Only if the card has no par for that hole do small 3 / 4 / 5 buttons appear; after picking, "Par 4 ✎" can be tapped to change it.
- Finished shots fold into one tight line: **# · Hit · Club · Loc · SG** (SG is a small soft green / red chip; layups show "layup"). Only the shot being entered has the full cells, with its own small header "# · Dist to pin · Loc · Dir · P".
- A shot folds into a line when the next shot is added (Add Shot). Tap any line to open it again for editing; it folds back when another shot is opened or added. A finished hole shows only lines ("Edit this hole" opens it again).
- **Hit** is blank ("–") until the next shot's distance is typed (it fills in as you type). Putts show the putt length in ft; the shot that went in shows its own distance.
- **Loc** reads "from → to" on every line: *from* is the lie the shot was hit from, *to* is where it finished (the lie picked on the next shot). Examples: shot 1 "Tee → Rough", shot 2 "Rough → Green", a putt "Green → Green", the shot that went in "Green → Holed", out of bounds "Tee → OB". The *to* part stays "–" (e.g. "Rough → –") until the next shot's lie is chosen. No miss-direction arrow on the lines; a penalty shows as a small "+1" after it. Columns are sized so even "Fairway → Bunker +1" fits on a 375 px wide phone (anything longer ends in "…", the +1 always stays visible).
- The old "Off the tee · hit 197 yd · SG …" line under each shot is folded into the tight line (it still shows under a shot while it is open for editing).
- Smaller, lighter type on the hole screen (13–15 px, no bold), tighter spacing; entry boxes stay 38 px tall and the distance box keeps 16 px text so iPhone does not zoom in.
- Screenshots: `screenshots/hole-3shots-before-v114.png` (before), `screenshots/hole-3shots-v115.png`, `screenshots/hole-1shot-v115.png`, `screenshots/hole-par3-v115.png`, `screenshots/hole-reedit-v115.png`, `screenshots/hole-finished-v115.png`. Cache `golf-sg-v115`, `appVersion: 'v115'`.

## Stats graphs (v116)
+ menu → **Stats**. Instead of all strokes-gained lines on one chart, every number has its own small graph. Same soft, light look (thin borders, small light type).
- **Rounds shown** (top switch): **All rounds** · **Last 5** · **Selected round**. Only finished rounds count (the round in progress and unfinished rounds are left out; the count is noted at the bottom).
- **Selected round:** a short scrolling list of every finished round of the player (date · course · score (to par)), newest first and picked by default. Tap a row to pick it; the list keeps the picked row in view.
- **Compare to all rounds** (switch, shown for Last 5 and Selected round): adds all rounds in grey, dashed, on every graph, and an "All rounds" column in the table.
- **Strokes gained – one graph each: Total (TOT), Off the tee (OTT), Approach (APP), Around the green (ARG), Putting (PUTT)**, then **Fairways hit %** and **GIR %**. Each point is one round's number from the same code as its Round stats page (scorecard TOT column; fairways only on par 4s/5s without layups). The baseline box sits next to the "Strokes gained" heading (each round's own baseline, or one baseline for all).
  - All rounds: every round as a line with dots, dashed line = average. Header: "Avg …".
  - Last 5: the 5 newest rounds and their average. With Compare, the older rounds show in light grey and a grey dashed line marks the all-rounds average.
  - Selected round (chosen design): every round stays on the graph as a light grey line so you can see the trend, the picked round is a big coloured dot with its number; tapping a grey dot picks that round. With Compare, a grey dashed line marks the all-rounds average. Header: "This round … · all avg …".
  - A round with no par 4s or 5s (e.g. a par-3 course) has no OTT and no fairway point (instead of a misleading 0). Fewer than 2 rounds: "Not enough rounds yet for a trend".
- **Par 3 / Par 4 / Par 5 scores:** x axis = Eagle, Birdie, Par, Bogey, Double, Triple with the number of strokes underneath (par 3: 1–6, par 4: 2–7, par 5: 3–8); y axis = % of finished holes of that par at each score. A smooth curve (never dips below 0%) with dots and the % over each dot, "n = … holes" underneath and the average strokes in the header. Eagle includes anything better (hole-in-one, albatross); Triple includes anything worse. With Compare, all rounds are a grey dashed curve with its own n. No holes of that par → "No par 4 holes in this round yet".
- **Averages per round** table kept at the bottom (SG, score, to par, putts, putts per GIR hole, fairways, GIR, putts made inside 10 ft, 2-putts, 3-putts), following the switch; with Compare it has "This round / Last 5" and "All rounds" columns.
- Graphs are small inline SVG drawn on the phone – no library, works offline.
- Tests: `tests/stats-focused.js` (rewritten), new `tests/stats-graphs-focused.js`.
- Screenshots: `screenshots/stats-v116-top.png`, `stats-v116-sg.png`, `stats-v116-par.png`, `stats-v116-selected-compare.png`. Cache `golf-sg-v116`, `appVersion: 'v116'`.


## Putt map lines (v117)

- **Black = made, red = missed, on every putt map.** On the "1st putts made inside 10 ft" map, a putt that went in is a thin black line that curves into the hole (several made putts fan out slightly so each one shows). A miss is a thin red line from the common start point to where the ball stopped, with a small red dot and the feet left. The old colour per direction (orange short, purple long, blue left, pink right) is gone; the Left / Right / Short / Long percentages under the map are unchanged.
- **Putts map:** a missed putt is now a red ring (2-putt holes used to be blue). The number of 3-putt holes is still in the line above the map. Legend: Made (black) · Missed (red).
- **4 buttons on the map:** 6–10 ft · Under 6 ft · Over 10 ft (lag: 1st putts from further than 10 ft, drawn the same way, with the 3 ft ring brighter) · All putts. The Lag putts tile now opens the map on Over 10 ft.
- **All putts** shows every putt of the round (1st, 2nd, 3rd …, any distance). Each line starts where that putt really started (its distance and the side of the hole, so a 2nd putt starts where the 1st one stopped), black into the hole if it went in, red to where it stopped if not. Small white dots mark the starts. The line above the map reads e.g. "Map shows All putts: 31 putts · 18 made"; the boxes underneath show putts, made, 1st / 2nd / 3rd+ putts made and 3-putt holes. A putt with no direction entered starts spread around the hole and, if missed, is drawn past the hole. This set is also a new PDF page, "Putting – all putts".
- **Why the Arcade Creek numbers looked different (5/7 vs 3/5):** they were the same putts. The Round stats row counts every 1st putt from 10 ft and in (6–10 ft 3/5 + under 6 ft 2/2 = 5/7, 71%). The map headline only showed the selected group (6–10 ft: 3/5, 60%). Fix (wording only, no counting change): the map headline is now the same number as the row – "5/7 made (71%) – 1st putts from 10 ft and in this round" – and a second, lighter line says what the map is showing, e.g. "Map shows 1st putts from 6–10 ft: 3/5 made (60%)". (The Stats page row "Putts made inside 10 ft" is a different, deliberately labelled number: every putt from 10 ft and in, not just 1st putts.)
- Tests: `tests/putt-lines-focused.js` (new); `pmiss-focused.js` (one black line per made putt), `lag-putts-focused.js` (buttons, headline + "Map shows" line), `focused.js` (Putts map red / legend), `pdf-focused.js` (+1 page). Screenshots: `screenshots/putt-map-v117.png`, `putt-map-all-v117.png`, `putt-map-all-legend-v117.png`, `putt-map-lag-v117.png`. Cache `golf-sg-v117`, `appVersion: 'v117'`.

## Club performance (v118)
- **Tiles like Quick view** at the top, chosen by club type (same groups as the bag):
  - **Driver:** Fairways hit % (hit / attempts, L · R misses) · Strokes gained (total, per shot) · Avg drive (longest, n).
  - **Other woods (3W, 5W …):** Fairways hit % – only when that wood was the tee shot on a par 4 or 5 (– if none, n shown) · Strokes gained · Shots (off the tee vs from the fairway / other).
  - **Irons and hybrids (incl. PW, GW):** GIR % · SG approach · Proximity to the pin. GIR and Proximity use only the hole's real regulation approach hit with that club (par-3 tee shot, 2nd on a par 4, 2nd/3rd on a par 5) – not tee shots on par 4/5, layups, short game or putts.
  - **Wedges (46–62, SW, LW) and putter:** Strokes gained · Shots · On the green (as before).
- **Drive distance box plot** (Driver, and a wood with tee shots): light-blue box = middle half of the drives (25th–75th percentile, straight-line interpolation), darker line = median, thin whiskers with end caps = shortest / longest, small ◇ = average; faint gridlines with yard ticks every 5 / 10 / 20 yd (whatever fits) and a "Yards" axis label; one quiet line under it: min · median · avg · max yd. No per-drive dots. Same drives as the Avg drive tile (par 4/5 tee shots; OB, penalty and layup tee shots left out). 1 drive = a single line + ◇; 0 drives = –. 2–4 drives still get a box (rough guide – said in the ⓘ).
- **Fairway picture** for the Driver (and a wood with tee shots): left rough | fairway | right rough, each with its exact % and "k of n". Same list as the round's fairway map: par 4/5 tee shots, layups left out (the round's Quick view Fairways count still includes layup tee shots).
- **No explanation text on the page** – every note is behind a small ⓘ (tap to show, tap again to hide). Data labels stay visible.
- **Look:** the v116 Stats-graph style – thin 1px lines, soft tints, small light type, exact numbers; small segmented This round / All rounds switch, small club chips, quiet Close. Round-page maps (GIR, approach, putts …) are unchanged for now.
- Tests: `tests/club-driver-focused.js` (new); `clubperf-focused.js` unchanged and passing.

## Club performance lines easier to see (v119)
- **Finish vs the pin map** (irons, woods, wedges – Dots and Gradient): yardage rings are now 1.5px in a darker green-grey; inner rings dashed with more contrast, the outermost ring a solid edge; the green's edge is a defined 1.5px line. The "5 yd" / "10 yd" labels are 11.5px, darker, with a thin halo so they read over the green. L / R / LONG / SHORT labels a little darker.
- **Gradient view:** the rings are drawn on top of the colour (but under the shot tags), so they no longer disappear.
- **Fairway picture:** fairway edges 1.5px, outline and centre line a touch stronger, small counts darker. **Drive distance box plot:** tick labels 11px and darker, axis line a bit stronger.
- Round-page maps are unchanged.
- Tests: `tests/club-rings-focused.js` (new).

## Finish vs the pin in feet (v120)
- **Club performance → Finish vs the pin** (Dots and Gradient): rings are now in **feet** – every 10 ft (10 ft, 20 ft, 30 ft …), outer ring at the next 10 ft past the furthest shot (at least 20 ft). If a shot finished more than 60 ft away the rings go every 20 ft (to 120 ft), then every 50 ft, so the picture never gets crowded. Same v119 line and label style.
- Dots sit at their real distance in feet (off-green yards × 3). The light green circle is still about a green (30 ft).
- **Avg short / long** and **Avg left / right** under the map are now in feet. Gradient: "Average distance from the hole" and the shot tags are in feet (this matches the Proximity tile).
- Unchanged on purpose: approach start distances ("150 yd Fairway"), the shots table (off-green finishes stay in yards as entered), and the club advice "7i finishes 7 yd short on average" (club choice is in yards). Round-page maps don't use this ring code and are unchanged.
- Tests: `tests/club-rings-focused.js` updated.

## Proximity page cleanup (v121)
- **Proximity by distance** now looks like Club performance: same small header and Close button, the small grey **This round / All rounds** switch, small light type, and a light Close at the bottom.
- **Tiles:** the four numbers are now four small tiles in one row – Shots, Greens hit (5 / 5, 100%), Avg prox (greens hit), Avg prox (all shots).
- **Distance buttons** are small chips, 6 to a row like the club chips: **All** first, then 200 down to 40 (farther first, like the map); the small number is the shot count, greyed out when there are none; the picked one is pale blue. The **Hit from** lie chips (All, Fairway, Rough, Bunker, Tee, Other) sit in one row of 6 under them. The tall rail beside the map is gone, so the map uses the full width.
- **Explanations** moved behind small ⓘ buttons: what the numbers mean (and shots outside 40–200 yd), how the distance and lie buttons work, and the full map key with the D1 note. A short key (Hit green · Missed · D1 women avg) stays under the map. "Showing your most-played distance" is now one short grey line.
- **Map:** same green, rings, flag, fairway / rough / bunker / tee / trees strip, tracers and dots, but a flatter, softer finish: 1.5px crisp outlines on the green and every lie shape (so the edges stay clear), lighter colours, thin white rings, smaller lighter labels (LEFT / LONG / RIGHT, ROUGH / FAIRWAY …, ring numbers, shot labels), a thinner red dashed D1 ring, dots with a thin white edge. Hits are still blue, misses red; what each distance or lie button shows is unchanged.
- **Tables** (By lie, Misses by direction) use the small Club performance table style.
- Unchanged on purpose: the map is restyled only on this page – Compare's side-by-side and overlay maps and the PDF report keep the old look; the shared Dots / Gradient switch picks up the small switch style here, but the Gradient hot-spot tags and the round-page GIR / Approach-miss / Pin / Putting maps are unchanged.
- Tests: `tests/prox-clean-focused.js` (new) with fixture `tests/fixtures/prox-rounds.js`.

## Proximity page – richer colours, a touch bolder (v122)
- Scott liked the tight v121 layout but found the colours almost too muted, so **Proximity by distance** keeps exactly the same layout with livelier colours and slightly bolder type.
- **Colours:** a richer green (with a darker crisp edge), a greener fairway and rough, a warmer bunker, deeper trees / "other" ground, a clearer red flag and D1 dashed ring, and a stronger blue on the picked distance and lie chips. The tracers are a little stronger (slightly thicker, less see-through). The hit / miss colours (blue / red) are unchanged.
- **Type:** one step bolder but still small – the title and headings go from regular to medium; the tiles, chips, legend, tables, notes and the ⓘ text go from light to regular; the map labels (rings, LEFT / LONG / RIGHT, ROUGH / FAIRWAY …, distance tags) are a touch heavier. Darker greys for the small text.
- Unchanged on purpose: sizes, spacing, layout and everything the page does. Only the Proximity page changes – Club performance, the round-page maps (GIR, approach misses, putts, tee shots, pin), Compare and the PDF report keep their look. The round-page maps restyle is paused and will follow in v123 with this same palette.
- Tests: `tests/prox-clean-focused.js` updated for the new weights and colours; `tests/e2e.js` Proximity checks updated for the v121 layout (chips above the map, Greens hit tile shows "0 / 4" with a small "0%").


## Round-page maps – tight, vibrant look (v123)
- The map sheets you open from a round's stats – **Greens in regulation**, **Approach misses**, **Tee shots – fairways**, **Putting** (1st / 2nd / 3rd+), **1st putts made inside 10 ft** (with the Lag and All putts views) and **Pin location** – now match the Proximity page (v122): same small header and light Close button, small grey This round / All rounds switch, small blue-edged chips for 1st / 2nd / 3rd+ and the putt-distance groups, thin-bordered number tiles, small tables and a light Close at the bottom.
- **Maps:** same shapes, dots, tracers and colours meaning, with the v122 palette: richer green (#5cb85c) with a crisp 1.5px darker edge on a pale green background, thinner white rings, 1.5px dot outlines, a clearer red flag, small labels a touch bolder (ring labels 9.5px, LONG / SHORT 10.5px). Tee shots: greener fairway and rough with 1.5px edges, warmer bunkers, hit tracers a deeper green and misses a clearer red (thinner lines with a soft white edge), fairway % box 16px. Approach misses: slate count bubbles with smaller numbers. Pin: the 3×3 green and the zoomed green use the same green; the "‹ All pin positions" button is a small outline button.
- **Gradient:** the switch now reads plain **Dots / Gradient** (no 🔥). Hot-spot tags are smaller (10px) with a thin red border; the "Average …" line, the Cluster slider and the colour key are smaller. This applies on every map sheet, including Club performance and Proximity.
- **Explanations:** legends are small; long legend sentences without a symbol (e.g. "Rings every 1 ft out to 10 ft…") move under the legend and, like the other long notes, sit behind a small ⓘ.
- **Proximity:** the ring labels (e.g. "50 ft" sitting off the green) get a thin dark-green outline so they read on the pale background.
- Unchanged on purpose: what each map shows and every count, selection and colour meaning (blue hit / red miss, black made / red missed putts, green / red tee-shot tracers). Compare's side-by-side and overlay maps and the PDF report draw from the same SVG text without the page styles, so they keep their previous look. The Birdie zone page is not a map sheet and is unchanged.
- Tests: `tests/round-maps-light-focused.js` (new) with fixture `tests/fixtures/round-maps-rounds.js`.

## Proximity page – green on screen, benchmark ring follows the round (v124)

- **Green on screen while you pick.** The controls are compact: a one-line caption ("5 approaches from 150 yd … this round", details behind ⓘ), shorter tiles, the distance chips in 2 rows of 9 (All + 200…40), the Dots / Gradient switch on the "Hit from" row, and the lie chips in one row. The empty area above the green is cropped (the LEFT / LONG / RIGHT row sits just above the highest dot, label or the green – nothing is cut off; when a miss has no direction the full picture is kept). On a 390×844 phone the whole green now sits under the controls without scrolling (green about 399–683 px, was 647–930 px). Chip tap size stays 34 px. The Gradient layer and hot-spot tags follow the cropped picture.
- **Benchmark ring follows the round.** The red dashed ring uses the round's strokes-gained benchmark (PGA Tour, LPGA, D1 men, D1 women, Scratch men, Scratch women); All rounds uses the open round's benchmark and the legend says "(this round's benchmark)". Label: "<benchmark> avg NN’" (e.g. "D1 women avg 44’"). The zoom (green = ring + 10 ft) uses the same benchmark.
- **Benchmark selector.** A small dropdown next to "Distance (yd)" (with a red dashed mark) switches the ring for this view only – the round's saved benchmark does not change, and the next time the page opens it starts on the round's benchmark again.
- **Proximity numbers for all six benchmarks** (researched list, approved by Scott; `/workspace/prox-benchmarks.json` / `.md`, compiled Nov 1, 2026). Average feet from the hole, by band:
  - PGA Tour – PGA Tour ShotLink 2026, from the fairway / par-3 tee, 25-yd bands 50–250: 17.2, 18.0, 20.25, 23.6, 28.4, 33.9, 41.3, 50.1.
  - LPGA – KPMG Performance Insights (July 2024), 25-yd bands 50–225: 16.7 est., 17.5, 20.1, 24.8, 31.5, 38.7, 47.1 est.
  - D1 men – Upgame (Trackman) Pac-12 men 2022, 25-yd bands 50–250 plus 250+: 21.8, 23.2, 26.3, 29.9, 34.0, 40.6, 50.1, 60.7, 100.1.
  - D1 women – the Shot Scope chart already in the app, 10-yd bands, unchanged (180 yd and up estimated).
  - Scratch men – Shot Scope handicap-0 (Golf Monthly 2025), 50-yd bands: 50–100 26, 100–150 38, 150–200 54, 200+ 92.
  - Scratch women – Shot Scope women's eBook (2026), 25-yd bands 50–200: 30.1 est., 32, 42, 60, 89, 106.3 est.
  A distance button uses the band that contains it (150 → 150–175 yd). Estimate rows (made from neighbouring numbers and ratios, method in the ⓘ) say "est." on the ring and in the ⓘ. The ⓘ also has a one-line source / caveat for the chosen benchmark. **Caveat:** Tour numbers (PGA, LPGA) only count shots that finish on or around the green, so those rings look tight; the D1 men and scratch numbers count every approach, like Pin High. The sources use different years and band widths, so compare against one benchmark rather than across them.
- **No data.** Where a benchmark has no band for a distance (e.g. Scratch women at 200 yd, PGA Tour under 50 yd) there is no ring – no extrapolating – the 90 ft (60 yd across) picture, and "<name>: no data at this distance" at the top of the green and under the map. A benchmark with no table at all shows "No proximity benchmark for <name> yet" and is marked "(no data)" in the selector (none today).
- **Adding or updating a benchmark is data only.** `PROX_BENCH` in app.js is keyed by baseline id (`pga`, `lpga`, `d1m`, `d1w`, `scm`, `scw`) with `band` (yd), optional `open` (last band also covers everything beyond), `source`, `caveat`, `est` (per-row estimate notes) and rows sorted by distance: `[fromYd, ft, tag, sourceId]` or `[fromYd, [lowFt, highFt], tag, sourceId]` (the prox-benchmarks.json format; tag `estimate` = est.), or the older `[fromYd, lowFt, highFt, est?]` / `[fromYd, ft, est?]`. A range sits at its middle.
- **Unchanged.** Dots, tracers, colours, counts, the distance / lie logic, and the ids tests use. Compare and the PDF report still draw the full picture with the D1 women ring (the ring label now reads "D1 women avg" instead of "D1 avg"; the PDF legend is unchanged).
- Tests: `tests/prox-bench-focused.js` (new); `tests/prox-clean-focused.js` (2 rows of 9 chips, 15px tiles, its fixture rounds use PGA Tour, so it checks the PGA Tour ring, then picks D1 women) and `tests/d1-focused.js` (rounds set to D1 women, label "D1 women avg", source line read from the ⓘ) updated.

## Stats page – categories you can open and close, more short-game graphs (v125)

- **Categories.** Under the All rounds / Last 5 / Selected round switch and the strokes-gained benchmark, the graphs sit in five thin-bordered rows: **Driver, Approach, Putting, Chipping, Scoring**. Each row shows a short summary (e.g. "OTT +0.67 · FW 71%") and a small chevron; tap to open or close. All start closed; what you open stays open while you are on the page (also when you switch All / Last 5 / Selected or turn Compare on), and the page starts closed again next time. The averages table stays at the bottom.
- **Driver:** drive distance box chart (the Club performance box plot – box = middle half, line = median, whiskers = shortest / longest, ◇ = average; the same drives as Avg drive, Driver only when most drives have a club). It follows the switch; with Compare a grey All rounds box sits under it. Then Off the tee (OTT) and Fairways hit.
- **Approach:** APP, GIR and a new Approach proximity graph (average feet from the hole after approaches from 40–200 yd, every shot – the Proximity page's All button; lower is better).
- **Putting:** PUTT, plus strokes gained per hole by the first putt's distance – under 5 ft, 5–10 ft, 10–25 ft, over 25 ft (every putt on the hole counts; the average is per putt, weighted) – and "1st putts made under 5 ft" (%).
- **Chipping:** ARG, plus strokes gained per shot by lie (bunker; rough incl. deep rough; fairway) and by distance (up to 10, 10–20, 20–30 yd). These are exactly the ARG shots (off the green, **30 yd and in**), so the three distance graphs add up to ARG.
- **Per-shot graphs:** same round-by-round trend look; each point is that round's average per putt / shot and "n = …" under the graph; a round with no shots in a group has no point (the line joins the others). Header = the weighted average.
- **Scoring:** Total (TOT) and the par 3 / 4 / 5 score curves. A button **"Round in progress (date) vs all rounds"** (or "Open round …" when it is finished) picks the round you have open now, turns Compare on and keeps Scoring open: the round's curves are solid colour, all rounds grey dashed, with a small legend "This round / All rounds". A second Compare switch sits next to the par graphs. In the Selected round list the open round is first, marked "Open now"; an unfinished one counts its finished holes ("11 holes so far") and is added as the last point on the trend graphs.
- **Look:** v122/v123 colours (blue OTT / fairways, green APP / GIR, orange ARG, purple PUTT), axis text weight 400, lines 2.2 px, card titles 500; still small and tight.
- **sg.js:** `FP_BANDS`, `CHIP_LIES`, `CHIP_BANDS`, `CHIP_MAX_YD` (30), `puttBand`, `chipLie`, `chipBand`, `statBuckets(summary)`, `bucketAvg(list)`; unit test in `tests/sg.test.js`. app.js: the Club performance box drawing moved into `boxShapes()` (same output) so the Stats page can reuse it.
- **Unchanged:** the round list, range switch, Compare, tap-a-dot tooltips, the averages table, the v116 graph ids. Tests: new `tests/stats-cats-focused.js`; `tests/stats-graphs-focused.js` and `tests/stats-focused.js` open the categories first (graph title list updated).
- **One around-the-green cutoff: 30 yd (Scott's decision, v125).** ARG / short game = off the green from 30 yd and in; Approach = non-tee shots from more than 30 yd (par-3 tee shots included) – the industry-standard split. `SG.SHORT_MAX_YD` 20 → 30; the first approach range is now 30–60 yd (was 20–60), the short-game row 0–30 yd (was 0–20; `SG.SHORT_BUCKET`); the PDF report groups, the Round stats "By distance" table and note, the Stats ARG / APP notes, the Compare gap table, up & down (short-game shot within 30 yd) and the club-page tip all follow. The chipping graphs are now exactly the ARG shots.
  - **Estimated baselines:** the k(d) blend in the baseline model now uses the short-game coefficient b to 30 yd and the approach coefficient a from 50 yd (blended 30–50; was 20 / 40). The calibration is re-solved at load; the synthetic calibration round has no shots from 20–50 yd, so the solved cP / a / b / t are identical and each estimated baseline still loses exactly its sourced gap per category on that round (sg.test). PGA Tour expected strokes (Broadie table) are unchanged.
  - **What moves:** only shots from over 20 to 30 yd change category (APP → ARG). Totals (TOT) do not change for any baseline; OTT and PUTT do not change; for PGA Tour, APP + ARG is unchanged per round (a pure move). For the other baselines the 20–50 yd expected values shift by at most a few thousandths of a stroke (a ≈ b).
  - **Proximity** (40–200 yd, regulation approach) is unchanged.
  - **Tests updated for the 30 yd cutoff:** sg.test (split, buckets, report groups, 21 yd now short, chip bands add up to ARG), focused (By distance rows 30-60 / 0-30 and note), pdf-focused, stats-cats-focused (chip note; chip bands' n and SG add up to each round's ARG), holeout-focused (the 25 yd hole-out chip is now Around the green; the v89 regression comparison applies the same 20 → 30 yd move to the v89 code and still matches exactly) and replay-focused (hole 3's last shot from 20–30 yd is labelled "Short game long").

## Putt misses on the Stats page, Stats PDF (v126)

- **Putt misses (Putting category).** The Putting category keeps the strokes-gained graphs on top (SG PUTT, SG by first-putt distance, 1st putts made under 5 ft) and ends with a thin-bordered **"Putt misses"** sub-menu, closed at first, same chevron, summary "90 missed · most Long right". Open it for:
  - **Distance chips:** All · Under 5 ft · 5–10 ft · 10–25 ft · Over 25 ft – exactly the bands of Strokes gained by first-putt distance (`SG.FP_BANDS`, same first putts, same counts).
  - **The grid:** a top-down square around the hole – LONG (past the hole) at the top, SHORT (toward you) at the bottom, left / right at the sides – with the same 8 directions as the shot screen (Long left, Long, Long right, Left, Right, Short left, Short, Short right). Each box: number of misses and their share of the misses that have a direction (the 8 add up to 100%). Every box is plain white with dark text – count and % only, no shading – with thin light-grey lines like the other Stats graphs (Scott found red shading too much). The most common miss has only a subtle 2px dark-red outline. The middle box is green (#5cb85c, edge #2e7d32) with putts holed and made %. The selected distance chip uses the Stats blue (#3b82c4); the sub-menu title and border are neutral. The Stats PDF uses the same picture.
  - **Lines under it:** n = first putts · made (%) · missed · most common miss; Left · right · short · long totals (corners count on both sides); "No direction: N misses (not drawn)".
  - It follows All rounds / Last 5 / Selected round. With **Compare** each box gets a small grey "all x%" and the header "Made x% · all y%" (all finished rounds). The explanation is behind ⓘ.
  - **How putt directions are recorded:** a putt's direction is the "Where the putt finished vs the hole" pick on the next shot's row (the "Shot n ended…" direction sheet – Short = toward you). Only first putts on finished holes count; a first putt that misses with no direction picked is counted in "No direction" but not drawn. Old one-letter directions (L / R / S / O) are read as Left / Right / Short / Long.
  - **Sample data:** the 4 rounds in `birdie-data.js` have a direction on every missed first putt (45); the new `putt-miss-rounds.js` fixture has 7 rounds with directions (99 missed first putts, 93 with a direction); the older stats fixtures (stats-cats, stats-graphs, stats-rounds) have none, so their grid shows only "No direction".
  - sg.js: `SG.puttMissGrid(puttList, band)` (counts, %, made %, most common, sides, no direction); unit test in `tests/sg.test.js`. Chipping and approach misses are not on the Stats page (Scott: putt misses only).
- **Stats PDF.** A **"Create PDF"** button at the top right of the Stats page makes a Letter PDF of everything on the page, whatever is open or closed:
  - Page 1: player, range (All rounds / Last 5 / Selected round with its dates), strokes-gained baseline, Compare on / off, date made, then the averages table and its note.
  - Then every category with its summary: Driver (drive distance box, OTT, fairways), Approach (APP, GIR, proximity), Putting (PUTT, the 4 first-putt-distance graphs, made under 5 ft, and the putt-miss grids for All and each band), Chipping (ARG, by lie, by distance), Scoring (TOT and the par 3 / 4 / 5 curves).
  - **Scoring overlay:** the par 3 / 4 / 5 curves show the **last round** (the newest finished round of the rounds on the page) solid in the par colour against the grey dashed all-rounds curve. The legend names it (date · course · score) and says a round in progress is left out until it is finished.
  - The graphs are the page's own SVG pictures (same data, same look), two per row, never split by a page break; a heading never sits alone at the bottom of a page; "Page i of n" on every page. 8 pages for the sample data.
  - Share / Save to Files and the download fallback work like the round report. File name `Golf-Stats-2026-11-01-All-rounds-Scott.pdf` (`SG.statsFileName`; Last-5 / Round-<course> for the other ranges). Made on the phone with the bundled jsPDF – nothing is sent anywhere.
- **Caveat:** tested in Chrome at 390x844; iPhone Safari (WebKit) can't run on the test machine, so the PDF share sheet and the grid on a real iPhone are untested.
- Tests: new `tests/putt-miss-focused.js`, `tests/stats-pdf-focused.js`, fixture `tests/fixtures/putt-miss-rounds.js`; sg.test (`puttMissGrid`, `statsFileName`); the 4 version tests → v126.

## Putting: explanations behind ⓘ, avg 2nd putt (v127)

- Stats > Putting, the 4 "1st putt …" graphs (under 5 ft, 5–10, 10–25, over 25 ft): the note "Holes whose first putt was … Strokes gained per hole from that first-putt distance (every putt on the hole counts). Dashed = average." is no longer shown. It sits behind a small ⓘ at the end of the "n = … putts" line (tap to show / hide, no caption). Same for the Putt misses grid explanation ("First putts only …").
- New next to the count: **avg 2nd putt X.X ft** ("–" when there is none) on the 4 graphs and on each Putt misses grid, e.g. "n = 108 putts · 18 made (17%) · avg 2nd putt 2.5 ft ⓘ". With Compare: "(all X.X ft)". The misses ("90 missed · most common miss: …") move to the next line.
- How it is worked out (`SG.puttMissGrid(list, band).second` in sg.js): take the first putts (first putt on each finished hole) in that band and that range (all rounds / last 5 / one round); keep the missed ones that stayed on the green; average how far away they finished = the length of the 2nd putt. Misses that rolled off the green are left out.
- ⓘ text: "Avg 2nd putt = average distance left for the next putt after a missed 1st putt (misses that stayed on the green)."
- Stats PDF: the value is in each Putt misses grid header ("Made 17% · avg 2nd putt 2.5 ft") and on the count lines; the explanations are still printed in full.
- Tests: `tests/putt-miss-focused.js` (avg worked out by hand from the saved rounds vs the shown number, all bands, last 5 + Compare, one round; explanations hidden until ⓘ), `tests/stats-pdf-focused.js` (avg in the PDF), sg.test (`puttMissGrid().second`); the 4 version tests → v127. Screenshots: `stats-putt-misses-collapsed/open/band-v127.png`, `stats-pdf-putt-misses(-2)-v127.png`, `stats-pdf-page1…8-v127.png`, `stats-pdf-button-v127.png`.

## Help page: how-to video + guide PDF (v128)

- + menu › **Help** (last item, after Settings). Same frosted sky page as Settings / Stats, ‹ Home button.
- Three cards: **Get started** (5 one-line steps), **Watch the video** (3:41, voiceover; `<video controls playsinline preload="none">` with a poster – nothing downloads until it is tapped), **Read the guide** (15-page PDF, opened with a normal link in a new tab; Safari's viewer has Share / Save).
- Files in `help/`: `PinHigh-Video.mp4` (H.264 yuv420p, AAC, faststart, ~7.4 MB), `PinHigh-HowTo.pdf` (~2.5 MB), `poster.webp`.
- `sw.js`: everything under `/help/` bypasses the service worker (network only, like `/data/`). Keeps the install small and lets iPhone Safari make its own Range requests for the video (a cache-first full 200 answer can break video on iPhone). Offline, the Help page opens but the video and PDF need internet.
- Tests: new `tests/help-focused.js` (port 8890, own Range-capable server, service worker on: menu items, video loads / seeks via Range, PDF 200 + new tab, help/ not cached); menu-list checks in home / menu-bag-settings / stats / bag / profile-wedges tests now end with Help; the 4 version tests → v128. Screenshots: `help-plus-menu-v128.png`, `help-page(-full)-v128.png`, `help-video-card-v128.png`.

## Home background (v129)
- `img/home-bg.webp` (600x1300) is now an AI-generated photo of a dewy green at sunrise, the ball close to the pin with a red flag (was a watercolor golfer). Same file name, so the CSS (`.home-bg`, blurred `.frostpage::before`) and the service worker list are unchanged. Previous watercolor is in v128 (0af0188).

## Stats: strokes lost by distance that add up (v130)
- The Putting graphs by first-putt distance and the Chipping graphs by lie / distance now plot strokes gained ADDED UP per round (a round with none in a group = 0), not the per-hole / per-shot average, so the distance groups add up to the PUTT / ARG total.
- New card at the top of Putting ("Where putting strokes go") and Chipping ("Where chipping strokes go"): one bar per distance group (average per round), the total, and the biggest leak. It is an SVG (`.stbrk`), so it is also printed in the Stats PDF. Tests: `tests/stats-cats-focused.js` (bands add up to PUTT / ARG per round and on average), `tests/stats-pdf-focused.js`.

### v329 (Beta) – Tempo practice live view
- Practice › **Tempo** card (when Settings › Beta › Putting tempo is on): **Live view ›** plus on-the-beat % per trainer session, with taps vs without.
- **Live view** (`tempolive.js`): every stroke from the watch's tempo trainer appears a moment later (Show after +0 / +1 / +2 s) – stroke path, speed (the two humps) and speed difference, your stroke (orange) over the prescribed one (dashed white), last strokes as faint ghosts. Prescribed = your own good strokes (ratio 1.7–2.4) stretched to the target timing; until you have some, a model stroke. Dark in both themes and fills the screen, so it mirrors to a TV.
- The watch now sends a 200 Hz trace for each stroke (`hifi()` in tempo-core.js / TempoDetect.swift), live during trainer sessions (`tstroke` messages) and saved with round putts (`tp.hf`).
- A finished trainer session is logged to Practice (Lag putting · Tempo · minutes).
- Includes v328 (keep your backstroke, forward = half of it).

### v354 – Short reports (reports.js)
- **Round PDF is one page** (was 14+): the verdict, the numbers against your normal, strokes gained by area, the scorecard, three pictures (tee, approach, putting speed by slope) and what to work on next.
- **Coach report** replaces the Game report (Practice › Report, also when a coach looks at an athlete): a month or the last 3 months, three pages. 1 Playing: the My Game spider, strokes gained by area, approach by distance, proximity to the pin (30–60, 60–100, 100+ yd), every round, the next lesson. 2 Short game and putting: strokes gained by distance, chip proximity (0–10, 10–20, 20–30 yd, bunker), speed by slope, the short game test, tempo. 3 Training: practice by week and by focus, strokes lost vs practice time, drills, homework and the plan. **For a college coach** = pages 1 and 2, no practice.
- Pages are lists of drawing steps, so the phone makes a PDF and the coach site shows the same pages (`coach/lib/reports.js`, copied unchanged – copy it again after a change here).
- The short game test keeps its own PDF (the test page's Report button). The Stats PDF is unchanged.
- Tests: `tests/reports.test.js` (layout, sums, wording, missing data), `tests/pdf-focused.js`, `tests/gamereport-focused.js`.
- **Tiger 5 is gone** (Scott): the Round stats card, the Stats section and row, the reports, the coach site and the counting code in sg.js.
- Proximity: every approach shot, in feet, against what the benchmark leaves from the same spots. Left out: layups, penalties and OB, and shots from over 100 yd that stop 30+ yd from the pin.

**v378 – Putt replay** (`putt-replay.js`): ▶ Putt replay on Round stats plays every putt of the round, hole by hole (about 75 seconds, 2× speed available). The pin sits where it was set, or in the middle. The picture zooms in on the hole after the first putt. The ball curves and the green tilts with the read entered; the app saves which way it breaks, not how much, so the size of the curve is a picture. Tests: `tests/putt-replay.test.js`, `tests/putt-replay-focused.js`.

**v379 – Putt replay, calmer:** the picture holds still until the first putt stops, then zooms in once and holds still again for the putts that are left. The distance box sits beside the putt, tied to it by a thin line. `putt-replay.js` is now the same file in the app and on the coach site.

**v380 – Putt replay:** drops run downhill like water on glass (still with Reduce Motion on), dimmer early in a longer putt and back for the last third. Break grows with length (`breakFt`: about 1 in from 4 ft, 6 in from 10 ft, 22 in from 20 ft; an estimate) and comes late. A miss is never bent round the cup: its finish turns a few degrees around the hole. The close-up tilts with the second putt's read.

**v382 – Mark a change in your game** (`changes.js`): ⚑ on Trends takes what changed, the first day with it and the part of the game. Saved per player in `golfsg.changes.v1`, in backups (`changes`) and in the profile a coach gets. A lesson logged as a big change counts too. Trends (Score and that part), Stats, the Stats PDF and the short game test trends show a flag; Trends and Stats also show the average before (up to 10 rounds) and after, each side stopping at the next change. Under half the usual swing reads "about the same"; under 5 rounds after reads "early days". Tests: `tests/changes.test.js`, `tests/changes-focused.js`; coach site `dev/coach-test/changes-web.js`.

**v383 – Approach misses, redrawn:** one picture for Light and Dark (`missSVG`, class `nodark`). Each ball sits on the side it missed, further out = further from the pin, coloured by where it finished; in one round it carries its hole number. The slice with the most misses is the brightest. On top, one line says the pattern (more than half of 4+ misses short / long / left / right) or that there is none. Under it: each miss of the round (hole, from, side, left to pin), or for all rounds the directions with bars. Also: the gradient maps' tags are readable in Dark, and the round maps run behind the tab bar. Tests: `tests/approach-miss-focused.js`.

**v384 – Round report, five pages** (`reports.js`): off the tee and approach each get a page (they sat side by side). Off the tee has a large picture with the hole number on each ball. The maps no longer print direction counts in their corners. A missed green with no direction is counted under the picture instead of drawn at a made-up angle. Speed by slope names each range's target (12 in, 18 in, 1' short to 2' long, within 3') and the furthest finish; before, it printed only how far the panel reached. Same file on the coach site.

**v385 – Round report:** on the short game and putting page the two titles sit on their own lines.

**v386 – Four strokes gained areas, like the PGA Tour:** off the tee, approach, around the green, putting. Greenside bunker shots (sand, 50 yd and in) are now Around the green (`cat: 'short'`, `sand: true` on the shot); the total is unchanged, old rounds recalculate. Bunker play shows as sand saves and proximity (Round stats, Stats, the reports) with no strokes gained number. My Game's spider, the practice log, the plan and the short game test keep Bunker as its own skill. The Tour measures 30 yd from the edge of the green; the app only knows the distance to the pin, so it uses 30 yd from the pin (50 from sand).

**v387 – Playing is practice:** every finished round fills that day's practice at the player's own daily average from the two weeks before (`MYGAME.tourPractice`), not only tournament rounds. Shown on Your week ahead (which ignored rounds altogether), This week, Each day and the My Practice spider. Trends and the fading average keep holding flat on practice-round days. Nothing is saved as a practice log; the plan, the gap card and the coach report's practice hours still use logged practice only.

**v388 – Bunker strokes gained is back:** v386 is undone. Greenside bunker shots (sand, 50 yd and in) are their own strokes gained area again, so Around the green leaves them out, and there are five areas. Kept from v386: the Sand saves and Bunker proximity rows on Round stats, sand saves in both reports, and the stacked titles in the coach report.

The Bunker tile on the round takeaway has an ⓘ: not an official Tour category, and why it is shown (`BNK_NOTE`, also under the Bunker chart on Stats).

**v389 – One set of putting groups:** the round takeaway, Stats (graphs, Putt misses and its PDF), Round stats and the putt map table use 1–3, 4–8, 9–15, 16–29 and 30 ft + (`SG.FP_BANDS`), the same as Putting, the reports and the finish targets. "1st putts made under 5 ft" is now "made from 4–8 ft". 1–3 ft has no graph or Putt misses button of its own (few first putts start there); it stays in the bars so they add up. Not changed: 1st putts made inside 10 ft, lag putts over 10 ft, and My Game's short / lag putts.

**v390 – Women's course ratings:** New round showed the men's rating for every tee. The first-run setup now asks the player's sex (About you), Settings › Player has it too, and it picks the rating and slope on the tee list and for the round's differential (round PDF, story picture). Kept per player (`golfsg.sex.v1`) and in the account profile. Until it is known, New round asks "Which course ratings?" once and starts from the benchmark (a women's benchmark → women's). A tee rated only for the other side says so ("men’s 70.0/125") and gives no differential.

**v391 – Off the tee picture adds up:** the round report left layup tee shots off its two Off the tee pictures while the fairways count included them (10 of 14 with 11 dots). They are now drawn as open circles, and dots that would cover each other move apart. The count itself is unchanged.

**v392 – Tee penalties stand out:** on the round report's Off the tee pictures a tee shot with a penalty (OB, hazard, drop) is a red x with a small +1. Other misses stay red dots. A key under each picture names the marks on it (fairway, miss, layup, penalty).

**v393 – Tee penalties in a word:** on the round report's Off the tee pictures a tee penalty is a red ball like any miss, labelled OB +1, hazard +1, lost +1 (lost ball) or drop +1 (unplayable). The x is gone.

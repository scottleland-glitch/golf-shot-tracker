# StrokeWise on Apple Watch (milestone 1)

The Apple Watch companion is part of StrokeWise on `main`. The `ios-testflight` Codemagic workflow builds the iPhone app with the watch app inside it. The old `ios-testflight-watch` workflow and the `watch-app` branch were used while this was being built; they are no longer needed for new builds (the `watch-app` branch is kept in GitHub).

Scott has already used the watch on TestFlight (builds from the `watch-app` branch), including the "Round finished on your phone" screen. See "What was and wasn't tested" at the bottom for what was checked in this repo versus on a Mac.

## What you get

On the watch, during a round:

- **Hole screen**: four big lie buttons (Fairway, Rough, Green, Bunker), plus More and In the hole. Tap the lie where the ball ended up. More has Deep rough, Trees, Hazard +1, OB +1, Unplayable +1 and Lost ball +1.
- **Direction** (optional, with Skip). After OB or a lost ball a side is required, same as the phone.
- **Distance** with the Digital Crown (yards, or feet on the green), with +/-10 buttons.
- **Confirm** screen: Save or Edit.
- **Hole finished** screen with auto-advance to the next hole after about 6 seconds. **Undo** there, or on the first shot of the next hole, reopens the hole you just finished.
- **Swipe right** on the hole screen: list of completed holes, scrolled with the Crown. Tap a hole to edit its shots: change a shot, delete a shot, or add a shot.
- A small banner when shots are queued (watch out of range of the phone). They send by themselves when the phone is back.

The phone still owns the round: you start the round on the iPhone, and the watch follows it. Everything you enter on the watch is applied to the phone's round using the same rules as the phone's own hole entry, and saved in the same place (`golfsg.rounds.v1`).

### Staying alive during a round (workout)

When a round is in progress, the watch starts a **Golf workout** (outdoor, via HealthKit). That is what stops watchOS from putting StrokeWise away when you check a text or drop your wrist: the app stays running in the background and returns to the front when you raise your wrist.

- The first time, the watch asks for Health permission. Say **Allow**. If you say no, the app still works, but watchOS may close it mid-round.
- Every confirmed shot and the round state are written to the watch's storage immediately. If the app is killed or the watch restarts, reopening StrokeWise puts you back on the exact hole and shot, and the workout is picked up again.
- The workout ends by itself when the round is finished on the watch or on the phone (or when the round is deleted/discarded on the phone).
- To end it by hand from the watch: on the hole screen scroll down and tap **End round** (it asks you to confirm). It stops the workout, saves it to Health, tells the phone, shows **Round saved** for about 1.5 seconds, and from then on the watch shows **No round** for that round. There is no "Start workout" button anywhere: the phone starts the round, and the workout follows it.
- The workout is saved in Apple Health as a Golf workout (time and heart rate/calories as the watch measures them). Nothing is read from or sent anywhere else.

### The watch app opens by itself when a round starts

When a new round starts on the iPhone, the phone wakes the watch app (`HKHealthStore.startWatchApp`, golf / outdoor) and the watch starts its Golf workout, like Strava or Nike Run Club. It happens once per round (never per shot), and not when you reopen the app mid-round.

- **First time only:** the iPhone shows the Health permission sheet when you start a round (Workouts: share; Heart Rate, Active Energy, Walking + Running Distance: read). Tap **Turn On All** and **Allow**. The watch does not ask again.
- **The iPhone App ID needs HealthKit too.** developer.apple.com > Identifiers > `com.strokewise.app` > tick **HealthKit** > Save, then regenerate/re-download the `com.strokewise.app` App Store profile and upload it in Codemagic (replacing the old one). If the profile has no HealthKit, the ios-testflight workflow says so in the log ("check the iPhone profile has HealthKit"), builds without it, and the watch app simply isn't launched automatically (Settings > Apple Watch says why).
- Where it lives: `native/watch.js` (`maybeLaunch`), the plugin's `StrokewiseWatchLauncher.swift`, the entitlement in `native/add-watch-target.rb`, the two Health strings in `native/ios-setup.sh`, the check in `native/check-phone-healthkit.sh`. All of it only runs in the `ios-testflight` workflow (when `STROKEWISE_WATCH=1`). `STROKEWISE_PHONE_HEALTHKIT=0` turns it off.
- If the first attempt is refused (watch out of reach, Health not allowed yet) the phone retries on a later update of the same round, up to 3 times 20 s apart; only an accepted launch is remembered, so a round never wakes the watch twice.
- On the watch, `AppDelegate.handle(_ workoutConfiguration:)` starts the workout right away and attaches it to the round when the phone's picture arrives (waits up to 90 s).

### Closing the app (and testing auto-launch from a closed app)

watchOS gives apps no way to quit themselves, so StrokeWise does the closest legitimate thing:

- **End round** (hole screen, or the round menu) ends the Golf workout, saves it, shows "Round saved", then drops to the plain **No round / Start a round on your iPhone** screen. The round is remembered as ended on the watch, so nothing restarts a workout for it (a new round on the phone has a new id and starts normally). The card also says "Press the Digital Crown to leave". With no workout running, watchOS no longer keeps the app in front, and puts it away when you lower your wrist or return to the watch face (how soon depends on the watch's own Settings > General > Return to Clock).
- **Close** (on the "No round" screen, and in the round menu under End round) does the same thing: ends any workout and takes the same exit path.
- **Force-quit** also works any time: press the side button, swipe left on StrokeWise in the app switcher, tap the red X (watchOS 10: press the side button, swipe the StrokeWise card left, tap X).
- **To test auto-launch from a closed app:** end the round on the watch (or Close), then force-quit StrokeWise from the app switcher. Start a **new** round on the iPhone. Within a few seconds the watch should open StrokeWise by itself, start the Golf workout, and show the new round's hole screen. The phone only tries once per round (it retries up to 3 times, 20 seconds apart, only if the first attempt was refused; Settings > Apple Watch shows "watch app launched" or the reason it was not). Keep the watch on your wrist and unlocked for the test; watchOS decides when a launched app is brought to the front.

### Practice drills (v281)

With no round in play, the watch home screen has **Practice drills**:

- **Today's plan**: the drill the iPhone assigned to each area on Practice next (the same one the phone shows, before any Swap on the phone).
- **All drills**: every drill by group (Putting, Lag putting, Speed control, Short chips, Long chips, Flop shots, Bunker), each at your level.
- Tap a drill: pick the level (★ = your level), read the setup and goal, **Score it**. Turn the Digital Crown for the score (it starts at the goal), set the minutes, **Log**.
- The score is kept on the watch until the phone has put it in the practice log (Practice → Recent practice), like shots. The phone works out level-ups and says so; the watch shows the new level on the next update. A drill scored with the phone out of range goes when the phone is back ("drills waiting").
- The phone sends the drills inside the same picture as the round (`practice`: today + the library, about 12 KB). Practice recommendations off on the phone = no Practice drills button.
- **v282: the watch opens by itself for a session.** ▶ Start on the phone wakes the watch app (the same startWatchApp as a round, once per session, only for a session with steps left today). The watch starts a Golf workout for it (`workoutRound` = `sess:<id>`), opens the Session screen, and ends the workout when the session is done or ended (Done / End session on the watch, or Done / End on the phone). A round always wins over a session.
- **Sessions.** On the phone, Practice → **Start a session**: either from your plan (pick the time) or **Build your own** (pick drills from the library, set minutes for each). **Start** sends it to the watch: the home screen shows **Session · N to go** first. Tap a step for its setup and goal (at the session's level), **Score it**; a full-swing step has minutes and **Done**. Each step ticks on the phone's "Session in progress" card as it is logged, and the phone has **How to do it** for every drill. The phone can also log a step itself, **Log the rest here**, or **End session**; when every step is done the card says Session complete. The session is part of `practice` (`session`: id, kind, items with done / score); the watch's events carry `sess` + `si` (and `area` for a step with no drill).
- Phone side: `STROKEWISE_APP.practice()` / `logDrill()` in app.js, the `drill` event in native/watch.js. Watch side: `PracticeScreens.swift`, `PracticeInfo` / `DrillInfo` in Model.swift, `WatchStore.logDrill`. No plugin change.
- Tests: `node tests/watch-drills-focused.js` (the phone side, with a pretend plugin); the Swift decode checks in `native/watch/tests/main.swift`. The Swift screens were **not compiled here** (no Swift toolchain in this environment) – the first Codemagic build is the compile check.

### Putter off the green and the read of a putt (v289)

- **Putter** is always the last club on the watch's Club list, so a putt from the fringe or a tight fairway can be logged like on the phone (`club: 'Putter'` on that stroke). The phone adds it to the bag it sends (`clubsOut` in native/watch-core.js); the watch also adds it if an older phone build leaves it out.
- **The read** (Scott): after you tap where a putt finished (Green, In the hole…), the watch asks two quick questions: **Up, flat or down?** (Uphill / Flat / Downhill, top to bottom), then **Which way does it break?** (Left / Straight / Right, side by side, with the phone's curved arrows). **Skip** leaves it blank. Asked on the same putts as the phone's read pad: the first putt on a green, and any putt over 3 ft. Editing a putt lights the read it already has.
- It travels as `rd` on the shot event (`up-l` … `down-r`, the phone's `row.rd`), kept only when the stroke is from the green; the phone sends `rd` back on each row. The confirm screen shows it ("Read: Uphill, breaks left").
- **Distance left starts from the club** (Scott): the Digital Crown distance after a shot starts at the distance it was hit from minus the club's carry in My Bag (330 yd par 4, Driver 250 → 80; 230 yd, 4 hybrid 200 → 30; past the pin counts as the distance past). No club or no carry → the old 150 / 100 / 30 starting points; on the green it is still 10 ft. `Rules.predictLeft`.
- Tests: `node tests/watch-core.test.js` (and the Swift vectors it writes). The Swift screens were not compiled here – the Codemagic build is the compile check.

### Putting tempo – beta (v326, `watch-tempo` branch)

Off until **Settings › Beta › Putting tempo** is switched on on the iPhone (per phone; only in the watch build). Off = the watch works exactly as before.

- **Tempo trainer** (watch home screen with no round, or Practice): *Find your pace* (10 normal strokes, no buzzes) → *train* (a get-ready buzz – one strong buzz or three quick taps – then the pause, then tap · tap · firm tap: start back, top, strike, at 2:1 – v328: your own backstroke time is kept and the forward stroke is set to half of it, e.g. 0.6 / 0.6 → 0.6 / 0.3) → *fade* (taps every other stroke, then none) → results and **Save** (to Settings › Putting tempo on the phone). Pause 0.5–2 s and rest 3–12 s are steppers. After each stroke: a success buzz when it was on the beat (2:1 ± 0.2, started within 0.15 s of the first tap), a click when not. The trainer keeps a Golf workout running for the sensors (`tempo:<id>`, `store.tempoKey`).
- **Buzz timing test:** every buzz records how late it fired against its plan (ms) – shown on the results and on the phone ("buzz timing ±6 ms (worst 14)"). It measures the watch's timers, not the motor.
- **Rounds:** with the ball on the green the sensors run; when a putt's finish is tapped, the last real stroke since the ball got there goes with the shot (`tp` on the event → `row.tp = { b, f, r, sz, src, n }` on the phone). Nothing is shown on the watch during a round (Rules of Golf 4.3a – no tempo aids in a round); the trainer can't open in a round.
- **Detection** (`TempoDetect.swift`, the same steps as `native/tempo-core.js`): rotation from the lead wrist (CMBatchedSensorManager 200 Hz + 800 Hz acceleration on watchOS 10+, else CMMotionManager 100 Hz). A stroke = 0.4 s still at address, the back lobe, the top, the forward lobe, 0.25 s still after. back = start → top; fwd = top → the strike (a jolt in the accelerometer), else the fastest point of the forward swing (`src: peak`). The putt = the last stroke with a strike, else the last stroke – practice strokes have no strike and walking away has no stillness before it. Shared cases: `tests/fixtures/tempo-vectors.json` (written by `node --test tests/tempo.test.js`, checked by `native/watch/tests/main.swift`).
- **Not compiled here** (no Swift toolchain): the first Codemagic build of the `watch-tempo` branch is the compile check. `NSMotionUsageDescription` is in the watch Info.plist. Still to check on a wrist: the buzz feel and timing, stroke detection against a real putter sensor, and the phone's *Putts with tempo* count after a round.
- **v327 (Beta):** each putt also carries its **curve** (`tr`: 150 points, the wrist's turn speed along the stroke's axis, 1 s before the strike to 0.5 s after, hundredths of a rad/s – `trace()` in tempo-core.js / TempoDetect.swift). **My Game › Putting › Tempo** (only with the switch on and putts measured): one plain line ("Your tempo is steady (2.1:1), but your stroke stops growing past 20 ft…"), three tiles, *Your average stroke* (under 10 / 10–20 / 20 ft+), and *See every stroke* (every putt overlaid at the strike, filters All / Under 10 / 20 ft+ / Missed / Tournament with the other-rounds average in grey).
- **Validate** (watch trainer screen › *Validate · no buzzes*): every stroke with its time from the first stroke and its curve; Save any time → **Settings › Beta › Validation · date**: the watch's list, *Share as a spreadsheet (CSV)*, and *Compare with video* (tempoval.js): open a slow-motion video, step it frame by frame (240 / 120 / 60 / 30 fps; *Plays* = real time, 4× or 8× slow if the clip is stretched), Mark start · top · impact for each putt. The lists are matched by the gaps between putts; each putt shows the watch minus the video, and the session passes when 80 %+ of putts are within ±30 ms and ±0.15.
- Next: tempo in the cause checks (Consistency / Not scaling / Pressure confirmed or ruled out).

## Your one-time steps (about 15 minutes, in a browser)

The watch app is a second "app" inside StrokeWise, so Apple needs a second ID and a second signing profile for it.

1. **Register the watch App ID** at developer.apple.com > Certificates, Identifiers & Profiles > Identifiers > **+** > App IDs > App.
   - Bundle ID (Explicit): `com.strokewise.app.watchkitapp`
   - Description: StrokeWise Watch
   - **Under Capabilities, tick HealthKit.** This is required. The watch app uses the HealthKit capability for the workout, and signing will fail if the App ID doesn't have it.
2. **Create a provisioning profile** (Profiles > **+** > Distribution > **App Store Connect**).
   - App ID: `com.strokewise.app.watchkitapp`
   - Certificate: the same Apple Distribution certificate you already use for StrokeWise.
   - Name it something like `StrokeWise Watch App Store`. Download it (a `.mobileprovision` file).
3. **Add it in Codemagic.** Easiest: Codemagic > Teams > Personal account (or your team) > Code signing identities > iOS provisioning profiles > upload the `.mobileprovision` file. (If your setup fetches profiles from App Store Connect, the new workflow will fetch it for you by bundle id.)
4. **Run the workflow**: in Codemagic choose the `main` branch and the workflow **`ios-testflight`**. It builds the iPhone app with the watch app inside and uploads to TestFlight. Internal testers get the build; submitting to external testers is off until the Health privacy section, App Store privacy label, and review notes are ready.
5. **Install from TestFlight** on your iPhone. The watch app appears on the paired Apple Watch (Watch app on iPhone > StrokeWise > Install, if it isn't automatic). Open StrokeWise on the watch and allow Health access when asked.

If step 4 complains it can't find a profile for the watch, open `codemagic.yaml`, find the commented lines under `ios-testflight` > `ios_signing`, and list both profiles (iPhone and watch) there explicitly.

## If the watch shows nothing

Two places tell you what is going on:

- **On the iPhone: Settings → Apple Watch** (near the bottom). It shows whether a watch is paired, whether the StrokeWise watch app is installed, whether the link is active, what was last sent, and a short log. **"Send this round to the watch now"** pushes the round again. If it says **NOT WORKING** followed by a reason, that reason is the problem (for example the watch plugin is missing from the build).
- **On the watch: the status line at the bottom of the hole screen** ("Phone: connected", "Phone: waiting (open StrokeWise on the iPhone)", "Phone: starting…") and the time of the last update from the phone. With no round, the **Check phone** button re-reads what the phone last sent and asks it for a fresh copy.

Things to try, in this order: open StrokeWise on the iPhone (keep it in front), start or resume a round, then raise the watch and open StrokeWise on the watch. The round normally appears within a few seconds. If the watch says "Phone: waiting", the iPhone app is not reachable right now: bring it to the front. The phone keeps the latest round picture and sends it again when the watch connects, so nothing is lost.

## How the watch and phone stay in sync

- Phone to watch: the phone sends the current round state (current hole, next hole, finished holes, shots, pars) whenever anything changes.
- Watch to phone: each action is an event. If the phone is reachable it goes immediately; otherwise it is queued on the watch (and on disk) and delivered later. The phone saves every event to disk before confirming it, then applies it, then acknowledges. Events are never lost and never applied twice.
- Conflicts: the phone wins. A watch shot is only accepted for the open shot on an unfinished hole; edits to finished holes go through the edit path.
- In a browser or the website (PWA at app.strokewise.app) none of this runs. The code does nothing unless it is the iPhone app built by the `ios-testflight` workflow with `STROKEWISE_WATCH=1`.

## Version

`main` is v221 (Practice page top down). This merge does **not** bump the version; bump it to v222 when you ship the merged build. (The `ios-testflight` workflow sets the iOS marketing version to 1.0 and the build number from Codemagic's counter plus one, applied to the iPhone app and the watch app together, since Apple requires them to match.)

## Known limits in milestone 1

- Start the round on the phone (the watch follows).
- Unplayable lies drop to Rough by default (the watch doesn't ask where you dropped).
- No GPS/auto distances on the watch yet. You type distance with the Crown.
- 9-hole rounds: the workout doesn't know the round is over after hole 9, so tap **End round** on the watch (or finish the round on the phone).
- If the phone has not sent a fresh round state in the last 12 hours, the watch won't start a workout by itself (so an old unfinished round doesn't start one).

## What was and wasn't tested

Tested (on Linux, in this repo):

- `node tests/watch-core.test.js`: 29 scenarios for the shared rules (fairway, OB, lost ball, unplayable, hazard drop/re-tee, chip-in, undo across holes, edits, deletes, inserts, duplicate and stale events).
- `node tests/watch-focused.js`: drives the real phone UI with the same shots and checks the watch rules give identical rows.
- `bash native/watch/tests/run-linux.sh`: compiles the Swift rules/model/storage with the Linux Swift compiler and runs the same 29 scenarios through the Swift port (0 differences), plus state decoding, event encoding and a save/reload round trip.
- `bash native/watch/tests/typecheck-linux.sh`: type-checks every watch Swift file and the plugin against stand-ins for SwiftUI, HealthKit, WatchKit, WatchConnectivity and Capacitor.
- `node tests/watch-bundle-focused.js`: loads the real iPhone web bundle (as built with `STROKEWISE_WATCH=1`) with a pretend native plugin shaped like Capacitor's own bridge, starts a round and enters a shot, and checks each one is pushed to the watch and shows in Settings → Apple Watch.
- `bash native/watch/tests/check-build-integration.sh`: builds a scratch Capacitor project and runs the watch-target script; checks the watch target, bundle id `com.strokewise.app.watchkitapp`, HealthKit entitlement, workout-processing background mode, "Embed Watch Content" phase, dependency, and plugin wiring.
- The repo's existing tests that touch hole entry, finish, hole-out, undo/back, scorecard, native app wrapper, tee, discard, version still pass. (`live-share-focused` fails on `main` too, same assertion, not caused by this branch.)

**Not verified (needs a Mac, Xcode, or the real devices):**

- None of the SwiftUI screens, HealthKit workout code, WatchConnectivity code, or the Capacitor plugin has been compiled against Apple's real SDKs. Expect possible compile errors on the first Codemagic run.
- The generated Xcode project has been inspected, not opened in Xcode.
- Code signing, the embedded-watch-app check, and a Codemagic build of this merged `main` workflow have not been run in this repo (watch-app branch builds have been).
- Behaviour on a real watch was later used by Scott on TestFlight (watch-app branch), including finishing a round from the phone. Crown feel and edge cases can still be rechecked on a merged build.

## v329 – live strokes and high-fidelity traces
- `TempoTrainer.live()` sends each stroke as `tstroke` {sess, n, ph, tap, tb, tf, b, f, r, beat, late, hf} the moment it is detected (sendMessage when the phone is reachable, else queued).
- `hf` = {hz: 200, s: rotation rate in centi-rad/s (smoothed 10 ms), i: [start, top, strike, finish]}, padded 0.15 s, at most 1200 points. JS `hifi()` and Swift `hifi()` are line-by-line copies; tests/tempolive.test.js checks the JS side.

## v334 – raw data in Validate
- Validate strokes also carry `jt` in their live `tstroke` message: the accelerometer jolt around the stroke (start − 0.15 s → finish + 0.15 s) at 400 a second in thousandths of a g, `i` = start / top / strike / finish slots, `thr` = the spike detect() needs, `pk` = the biggest jolt after the top. JS `jolt()` and Swift `jolt()` are line-by-line copies; tests/tempolive.test.js checks the JS side. Rounds don't send it.
- The validate session JSON now has `sess`, so the phone can join it to its live strokes.

## v336 – strike rule
- A jolt counts as the strike at 0.04 g and 6× the stroke's usual jolt after the top (was 0.08 g and 4×). Scott's 3-footers: a clean 0.07 g spike on a quiet trace was missed. Same constants in tempo-core.js and TempoDetect.swift. The phone re-checks older validation strokes with the new rule from their raw jolt ("✓ new").

## v339 – the filter stress test (Validate)
- `detect(gyro, acc, onReject)`: an optional callback gets (start, end, why) for every finished movement the checks throw out (not still before / after, one direction only, backstroke too short / long, forward smaller than back, forward too short / long, tempo ratio out of range). Same in Swift (`onReject:` defaults to nil, so rounds and the trainer are unchanged).
- `plane(gyro, stroke)`: share of the turning around the main axis (0–1). Sent with each Validate stroke as `pl`.
- In Validate the engine also finds jolts over the strike rule with no stroke or movement within 0.3 s (a bump, a tap) and sends each thrown-out movement / lone jolt as a `tstroke` with `kind: "reject"`, `why`, `at` (s since Validate began), and its `hf` / `jt` / `pl`. Strokes now carry `at` too.
- The phone scores each with the putt signature (tempoval.js `signature()`): still, one plane, back-then-through, smooth humps, forward peak range, size, impact spike, spike in the forward stroke (halfway up its rise to its end), spike dies within 30 ms → Putt / Practice stroke / Not a putt. A spike after the fastest point is a decelerating putt – flagged for coaching, still a putt.
- RATIO_MIN 0.8 → 0.4 (JS and Swift): a fast takeaway with a slow, decelerating forward stroke (0.4 s back, 0.8 s to impact) is still a putt.

## v349 – My stroke or Tour stroke
- Picked on the watch's Tempo page, kept in UserDefaults `tempo.tour`; a session keeps the one it started with and sends it as `aim` (`my` / `tour`).
- **My stroke**: target = your backstroke, forward half. A backstroke over 0.80 s is red ("Slow back") whatever the ratio, and the target stops growing there. Otherwise the 2:1 grades as before.
- **Tour stroke**: target fixed at 0.62 / 0.31 s. Same grades, plus amber when the backstroke is outside 0.55–0.75 s. The tour numbers come from published averages and are a starting point.
- The card is a glance: reason, ratio, stroke. Same rule in `TempoTrainer.grade` / `aim` and `TEMPOLIVE.grade` / `aim` – change both.

## v340 – tap strength
- Tempo trainer setup: Taps · Light (click, strike = start) / Strong (start, strike = stop) / Max (notification). Tapping a choice plays it. Kept in UserDefaults `tempo.strength`; sent with the session as `str`. Buzz timing (`jit`) is still measured per buzz.

## Top of the stroke and double counting (Scott's 8 putts, Dec 15 2026)
- **The top was up to 140 ms off** (a 1.9:1 putt read 1.0:1, another 2.9:1). `detect()` took the stroke's main turning axis from the whole movement, until the wrist was still, so lifting the putter after the putt tilted it and moved the zero crossing that marks the top. Now the axis and the one-plane check use the takeaway to the strike only. Takeaway to impact stays about the same; the split between back and forward moves.
- **Validate listed counted putts as thrown out too** ("not still before" when the pause had left the 12 s window; "jolt with no stroke" when the wrist took over 2 s to settle). `newRejects()` leaves out a jolt inside a counted stroke and reports any other jolt once.
- Still to check on a wrist: the top and takeaway against slow-motion video. One takeaway in that session looked about 90 ms early; not changed here. Saved sessions keep their old numbers.

## Sensors that stay silent (Scott, Dec 15 2026: no putts registered in Tempo or Validate)
- Cause not confirmed on the watch. The detection was re-run on his 8 saved putts and still found them, so the work here is on the sensors and the workout they need.
- The fast sensors (CMBatchedSensorManager) need a running workout. After two starts in a row with no samples the engine now uses CMMotionManager (100 Hz), and each retry also re-checks the workout.
- Batched streams are stopped explicitly, not only cancelled.
- A workout that never reports its end is closed after 6 s (its save after 8 s), so it can't block the next one.
- Tempo and Validate say when no motion arrives, with the workout's message if it could not start. Validate shows why the last knock was not counted.
- Detection: a putt turned down on the takeaway-to-strike plane is judged once more on the whole movement (the rule before Dec 15), so nothing that rule counted is lost. Below 200 knock samples a second the "spike dies away" check is skipped.
- Validate shows what arrives ("Motion 200/s · knocks 800/s · workout on").
- v352: a forward press that runs straight into the backstroke no longer loses the putt: when nothing fits, the press (up to 0.8 s, at most half the backstroke's turn) is left off and the stroke is judged once more. The 0.4 s of stillness is needed before the press, not between the press and the takeaway.

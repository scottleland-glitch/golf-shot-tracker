// StrokeWise watch – v326 (Scott, watch-tempo branch): the motion sensors for putting tempo, and the haptic tempo trainer.
// Only when "Putting tempo (beta)" is on in the iPhone's Settings (PhoneState.tempo).
//
// TempoEngine reads the wrist's rotation (gyro) and acceleration while it is needed – the trainer, or a round with the ball on the green –
// and finds strokes in the last few seconds with TempoDetect. watchOS 10+: CMBatchedSensorManager (200 Hz rotation, 800 Hz acceleration,
// during the Golf workout); older: CMMotionManager at 100 Hz.
// Rounds: nothing is shown on the watch (the Rules of Golf, 4.3a: no tempo aids during a round). The putt's numbers only go with the shot
// to the phone, for looking at after the round. The trainer runs only with no round in play.
import Foundation
import CoreMotion
import WatchKit
import Combine

final class TempoEngine: ObservableObject {
    static let shared = TempoEngine()
    /// v358: the target backstroke's speed at u (0…1 of the way back), area 1 over a unit time. Speed builds from rest, peaks 60% of the way
    /// back, then the putter is stopped at the top (Scott's trace: peak at 62%; the old sine peaked at 50%). Same as TEMPOLIVE.backShape.
    static func backShape(_ u: Double) -> Double {
        if u <= 0 || u >= 1 { return 0 }
        return 28.1558 * pow(u, 2.4) * pow(1 - u, 1.6)
    }
    @Published private(set) var running = false
    @Published private(set) var lastStroke: TempoStroke? = nil
    var onStroke: ((TempoStroke) -> Void)? = nil
    /// v339 (Validate stress test): each movement the stroke checks throw out, and each jolt with no stroke around it – (span, why).
    var onReject: ((TempoStroke, String) -> Void)? = nil
    private var rejSeen: [Double] = []

    private let q = DispatchQueue(label: "strokewise.tempo", qos: .userInitiated)
    private var gyro: [MotionSample] = []
    private var acc: [MotionSample] = []
    private var grav: [MotionSample] = []         // v361: gravity in the watch's frame (g) – which way the forearm points
    private var badPosture: [Double] = []         // v361: starts of strokes thrown out for posture (reported once)
    private var seen: [TempoStroke] = []          // every stroke found while running (deduplicated by start)
    private var lastHit = -Double.infinity          // v355: the last putt's strike – nothing counts for PPRP s after it (on q)
    private var mm: CMMotionManager? = nil
    private var tasks: [Task<Void, Never>] = []
    private var timer: DispatchSourceTimer? = nil
    // v347 (Scott: after 7 putts the watch stopped finding them until Tempo was closed and opened again): when the sample stream goes quiet
    // (it can end without an error when the screen goes dark), the watchdog restarts the sensors. Wall-clock arrival times, on q.
    private var gotG = Date.distantPast, gotA = Date.distantPast, hadA = false, startedAt = Date()
    @Published private(set) var restarts = 0
    // v351 (Scott: nothing registered at all): the fast sensors only run during a workout, and can stay silent without an error. Restarting them
    // forever didn't help: after two silent starts the ordinary motion sensors (100 a second) are used, and the screen says what is going on.
    private var silentStarts = 0                  // on q: starts in a row that brought no motion samples
    private var stopBatched: (() -> Void)? = nil
    /// What the Tempo screens show while no motion arrives; empty = the sensors are working.
    @Published private(set) var sensorNote = ""
    private var noteNow = ""                      // on q: the last note published
    /// Validate shows this: how many samples a second arrive, e.g. "Motion 200/s · knocks 800/s".
    @Published private(set) var rates = ""
    private var ratesNow = ""
    private var users: Set<String> = []           // "trainer", "round"
    private var armedAt: Double = 0                // round: strokes from here on can be the putt
    static let KEEP = 25.0                         // seconds of samples kept
    static let WINDOW = 12.0                       // seconds looked at on each pass

    static func now() -> Double { ProcessInfo.processInfo.systemUptime }

    // MARK: who needs the sensors

    func need(_ who: String, _ on: Bool) {
        let was = !users.isEmpty
        if on { users.insert(who) } else { users.remove(who) }
        if !was && !users.isEmpty { start() }
        if was && users.isEmpty { stop() }
    }
    /// Round: the ball is on the green (true) or not. Arms the putt capture when it gets there.
    func setRoundCapture(_ onGreen: Bool) {
        if onGreen && !users.contains("round") { armedAt = TempoEngine.now() }
        need("round", onGreen)
    }
    /// v360: the "Putt" screen opened – only a stroke from here on can be this putt.
    func armPutt() { armedAt = TempoEngine.now() }
    /// Round: the finish of a putt was tapped – its numbers as JSON for the shot event (nil = no stroke found). Re-arms for the next putt.
    func takePutt() -> String? {
        let t = TempoEngine.now(), from = armedAt
        armedAt = t
        var found: TempoStroke? = nil, tr: [Int]? = nil, hf: TempoDetect.HiFi? = nil
        q.sync {
            self.scan()
            found = TempoDetect.pick(self.seen.filter { $0.start >= from }, before: t)
            if let s = found { tr = TempoDetect.trace(gyro: self.gyro.filter { $0.t >= s.hit - 2.5 && $0.t <= s.hit + 1.5 }, stroke: s); hf = self.hifiNow(s) }
        }
        guard let s = found else { return nil }
        var o: [String: Any] = ["b": s.back, "f": s.fwd, "r": s.ratio, "sz": s.size, "src": s.src, "n": seenCount(from: from, to: t)]
        if let tr = tr { o["tr"] = tr }   // the stroke's curve (150 points) for the overlay charts
        if let h = hf { o["hf"] = ["hz": h.hz, "s": h.s, "i": h.i] }   // v329: the whole stroke at 200 a second
        guard let d = try? JSONSerialization.data(withJSONObject: o), let j = String(data: d, encoding: .utf8) else { return nil }
        return j
    }
    /// v329: the whole stroke, high fidelity (on the queue).
    private func hifiNow(_ s: TempoStroke) -> TempoDetect.HiFi? { TempoDetect.hifi(gyro: gyro.filter { $0.t >= s.start - 1.0 && $0.t <= s.finish + 1.0 }, stroke: s) }
    func hifiOf(_ s: TempoStroke) -> TempoDetect.HiFi? { var h: TempoDetect.HiFi? = nil; q.sync { h = self.hifiNow(s) }; return h }
    /// v334 (Validate): the accelerometer jolt around a stroke, from the samples still kept.
    func joltOf(_ s: TempoStroke) -> TempoDetect.Jolt? {
        var r: TempoDetect.Jolt? = nil
        q.sync { r = TempoDetect.jolt(acc: self.acc.filter { $0.t >= s.start - 0.5 && $0.t <= s.finish + 0.5 }, stroke: s) }
        return r
    }
    /// v327: a stroke's curve from the samples still kept (for Validate).
    func traceOf(_ s: TempoStroke) -> [Int]? {
        var tr: [Int]? = nil
        q.sync { tr = TempoDetect.trace(gyro: self.gyro.filter { $0.t >= s.hit - 2.5 && $0.t <= s.hit + 1.5 }, stroke: s) }
        return tr
    }
    /// v339: thrown-out movements and jolts, each once, and never the strike of a putt already counted (TempoDetect.newRejects).
    /// detect() reports every jolt itself once the wrist has settled, so there is no separate search for lone jolts here: that one listed a putt's
    /// own strike as "jolt with no stroke" when the wrist took more than 2 s to settle, before the putt was counted.
    private func scanRejects(_ rej: [TempoDetect.Reject]) {
        let lh = lastHit
        for r in TempoDetect.newRejects(rej, strokes: seen, told: &rejSeen) where !(r.key > lh && r.key < lh + TempoDetect.PPRP) {   // v355: nothing is even looked at in the refractory period
            let p = TempoStroke(start: r.start, top: (r.start + r.finish) / 2, hit: r.finish, finish: r.finish, back: 0, fwd: 0, ratio: 0, size: 0, src: "none", pre: 0)
            DispatchQueue.main.async { self.onReject?(p, r.why) }
        }
        if rejSeen.count > 300 { rejSeen.removeFirst(rejSeen.count - 300) }
    }
    /// v339: the plane check for a stroke, from the samples still kept.
    func planeOf(_ s: TempoStroke) -> Double? { var r: Double? = nil; q.sync { r = TempoDetect.plane(gyro: self.gyro.filter { $0.t >= s.start - 0.5 && $0.t <= s.finish + 0.5 }, stroke: s) }; return r }
    private func seenCount(from: Double, to: Double) -> Int { seen.filter { $0.start >= from && $0.finish <= to }.count }

    // MARK: sensors

    private func start() {
        var simple = false
        q.sync { gyro.removeAll(); acc.removeAll(); grav.removeAll(); badPosture.removeAll(); seen.removeAll(); startedAt = Date(); gotG = Date(); gotA = Date(); hadA = false; simple = silentStarts >= 2 }
        if !simple, #available(watchOS 10.0, *), CMBatchedSensorManager.isDeviceMotionSupported {
            let bsm = CMBatchedSensorManager()
            stopBatched = { bsm.stopDeviceMotionUpdates(); bsm.stopAccelerometerUpdates() }
            tasks.append(Task { [weak self] in
                do {
                    for try await batch in bsm.deviceMotionUpdates() {
                        let S = batch.map { MotionSample(t: $0.timestamp, x: $0.rotationRate.x, y: $0.rotationRate.y, z: $0.rotationRate.z) }
                        let Gv = batch.map { MotionSample(t: $0.timestamp, x: $0.gravity.x, y: $0.gravity.y, z: $0.gravity.z) }   // v361
                        self?.q.async { self?.gyro.append(contentsOf: S); self?.grav.append(contentsOf: Gv); self?.gotG = Date(); self?.silentStarts = 0 }
                    }
                } catch { if !Task.isCancelled { self?.fallback() } }   // v347: a stop (cancel) is not a failure – no fallback stream left running
            })
            if CMBatchedSensorManager.isAccelerometerSupported {
                tasks.append(Task { [weak self] in
                    do {
                        for try await batch in bsm.accelerometerUpdates() {
                            let A = batch.map { MotionSample(t: $0.timestamp, x: $0.acceleration.x, y: $0.acceleration.y, z: $0.acceleration.z) }
                            self?.q.async { self?.acc.append(contentsOf: A); self?.gotA = Date(); self?.hadA = true }
                        }
                    } catch {}
                })
            }
        } else {
            fallback()
        }
        let tm = DispatchSource.makeTimerSource(queue: q)
        tm.schedule(deadline: .now() + 0.5, repeating: 0.5)
        tm.setEventHandler { [weak self] in self?.watchdog(); self?.updateNote(); self?.scan() }
        tm.resume()
        timer = tm
        DispatchQueue.main.async { self.running = true }
    }
    /// 100 Hz device motion (older watches, or the batched stream failed): rotation + user acceleration.
    private func fallback() {
        guard mm == nil else { return }
        let m = CMMotionManager()
        guard m.isDeviceMotionAvailable else { return }
        m.deviceMotionUpdateInterval = 1.0 / 100
        let oq = OperationQueue(); oq.maxConcurrentOperationCount = 1
        m.startDeviceMotionUpdates(to: oq) { [weak self] dm, _ in
            guard let dm = dm else { return }
            let g = MotionSample(t: dm.timestamp, x: dm.rotationRate.x, y: dm.rotationRate.y, z: dm.rotationRate.z)
            let a = MotionSample(t: dm.timestamp, x: dm.userAcceleration.x, y: dm.userAcceleration.y, z: dm.userAcceleration.z)
            let gv = MotionSample(t: dm.timestamp, x: dm.gravity.x, y: dm.gravity.y, z: dm.gravity.z)   // v361
            self?.q.async { self?.gyro.append(g); self?.acc.append(a); self?.grav.append(gv); self?.gotG = Date(); self?.gotA = Date(); self?.silentStarts = 0 }
        }
        mm = m
    }
    private func stop() {
        tasks.forEach { $0.cancel() }; tasks.removeAll()
        stopBatched?(); stopBatched = nil
        mm?.stopDeviceMotionUpdates(); mm = nil
        timer?.cancel(); timer = nil
        DispatchQueue.main.async { self.running = false }
    }

    /// On the queue: no motion (or no accelerometer) samples for STALE s – the stream has ended; start the sensors again.
    static let STALE = 5.0
    private func watchdog() {
        let now = Date()
        guard now.timeIntervalSince(startedAt) > TempoEngine.STALE else { return }   // just started, or just restarted
        guard now.timeIntervalSince(gotG) > TempoEngine.STALE || (hadA && now.timeIntervalSince(gotA) > TempoEngine.STALE) else { return }
        startedAt = now
        if gyro.isEmpty { silentStarts += 1 }
        DispatchQueue.main.async { [weak self] in
            guard let self = self, !self.users.isEmpty else { return }
            self.restarts += 1
            WatchStore.shared.evaluateWorkout()   // v351: the workout may have stopped – the fast sensors need it
            self.stop(); self.start()
        }
    }
    /// On the queue: say so when no motion samples arrive.
    private func updateNote() {
        let quiet = gyro.isEmpty || Date().timeIntervalSince(gotG) > 2.5
        let n = !quiet ? "" : silentStarts == 0 ? "Starting the sensors…" : "No motion data yet – trying again"
        let perSecond = { (L: [MotionSample]) -> Int in
            guard let last = L.last?.t else { return 0 }
            return Int((Double(L.filter { $0.t > last - 2 }.count) / 2 / 10).rounded()) * 10
        }
        let r = quiet ? "Motion 0/s" : "Motion \(perSecond(gyro))/s · knocks \(perSecond(acc))/s"
        if r != ratesNow { ratesNow = r; DispatchQueue.main.async { self.rates = r } }
        guard n != noteNow else { return }
        noteNow = n
        DispatchQueue.main.async { self.sensorNote = n }
    }
    /// v352 (Scott: nothing for the first 3–4 putts, then it works): the fast 200 Hz sensors need the workout, and the workout comes up a
    /// moment after Tempo opens – until then the engine sat on silent streams or the 100 Hz backup until the silence check caught up.
    /// As soon as the workout is running, start again on the fast sensors.
    func workoutRunning() {
        guard !users.isEmpty else { return }
        q.sync { silentStarts = 0 }
        restarts += 1
        stop(); start()
    }
    /// The app came back to the front (wrist raised): if the stream went quiet while it was away, restart it now rather than at the next check.
    func wake() { q.async { [weak self] in self?.watchdog() } }

    /// v361: the most the forearm can be from straight down at address (°). Putting, the arms hang and the forearm points down
    /// (about 20–45°); sitting with the hand in the lap, or holding the watch up to read it, it is near level (70–90°).
    static let POSTURE_MAX = 60.0
    /// v361 (on the queue): the forearm's angle from straight down just before the takeaway – gravity along the watch's x axis, which runs
    /// along the forearm (9 → 3 o'clock, the crown toward the hand). nil = no gravity samples there (then the stroke is not judged on it).
    private func forearmTilt(_ s: TempoStroke) -> Double? {
        let G = grav.filter { $0.t >= s.start - 0.5 && $0.t <= s.start }
        guard G.count >= 5 else { return nil }
        let n = Double(G.count)
        let x = G.reduce(0.0) { $0 + $1.x } / n, y = G.reduce(0.0) { $0 + $1.y } / n, z = G.reduce(0.0) { $0 + $1.z } / n
        let m = (x * x + y * y + z * z).squareRoot()
        guard m > 0.3 else { return nil }
        return acos(min(1.0, abs(x) / m)) * 180.0 / Double.pi
    }
    /// On the queue: drop old samples, find strokes in the last WINDOW seconds, report new ones.
    private func scan() {
        guard let tEnd = gyro.last?.t else { return }
        if let i = gyro.firstIndex(where: { $0.t >= tEnd - TempoEngine.KEEP }), i > 0 { gyro.removeFirst(i) }
        if let i = acc.firstIndex(where: { $0.t >= tEnd - TempoEngine.KEEP }), i > 0 { acc.removeFirst(i) }
        if let i = grav.firstIndex(where: { $0.t >= tEnd - TempoEngine.KEEP }), i > 0 { grav.removeFirst(i) }
        let G = gyro.filter { $0.t >= tEnd - TempoEngine.WINDOW }, A = acc.filter { $0.t >= tEnd - TempoEngine.WINDOW }
        var rej: [TempoDetect.Reject] = []
        let found = onReject == nil ? TempoDetect.detect(gyro: G, acc: A) : TempoDetect.detect(gyro: G, acc: A, onReject: { r in rej.append(r) })
        for s in found where !seen.contains(where: { abs($0.start - s.start) < 0.05 }) && !badPosture.contains(where: { abs($0 - s.start) < 0.05 }) {
            // v361 (Scott: sitting down with the Putt screen open, it caught a "putt"): at address the arms hang, so the forearm points down –
            // a stroke made with it level (sitting, the hand in the lap, reading the watch) is not a putt. Never counted, shown in Validate.
            if let tilt = forearmTilt(s), tilt > TempoEngine.POSTURE_MAX {
                badPosture.append(s.start); if badPosture.count > 100 { badPosture.removeFirst(badPosture.count - 100) }
                let why = "not putting posture (forearm \(Int(tilt.rounded()))° from straight down)"
                DispatchQueue.main.async { self.onReject?(s, why) }
                continue
            }
            seen.append(s)
            if seen.count > 200 { seen.removeFirst(seen.count - 200) }
            if s.hit > lastHit && s.hit < lastHit + TempoDetect.PPRP { continue }   // v355 (Scott): the post-putt refractory period – blind for 5 s
            if s.hit > lastHit { lastHit = s.hit }
            DispatchQueue.main.async { self.lastStroke = s; self.onStroke?(s) }
        }
        if onReject != nil { scanRejects(rej) }
    }
}

// MARK: - the haptic tempo trainer

/// Find your pace (10 strokes, no buzzes – your backstroke time is kept; the forward stroke is set to half of it, 2:1)
/// → train with taps (get-ready buzz, a pause, then back · top · strike) → fade out (taps every
/// other stroke, then none) → results. Each stroke: its ratio and whether it was on the beat (within ±0.2 of the target, started
/// within 0.15 s of the first tap). The timers' own accuracy (the planned vs the actual moment each buzz fired) is kept too.
final class TempoTrainer: ObservableObject {
    static let shared = TempoTrainer()
    enum Phase: String { case setup, pace, train, fade, done, validate, check }
    struct Hit: Codable, Equatable { var ph: String; var b: Double; var f: Double; var r: Double; var sz: Double; var src: String; var beat: Bool; var tapped: Bool }

    @Published var phase: Phase = .setup
    @Published var pause: Double = 1.0            // s after the get-ready buzz
    @Published var rest: Double = 6.0             // s between strokes
    @Published var cue: Int = 0                   // get-ready buzz: 0 = one strong buzz, 1 = three quick taps
    /// v340 (Scott: the taps are hard to feel): 0 = light (click), 1 = strong (start / stop), 2 = strongest (notification). Kept on the watch.
    @Published var strength: Int = UserDefaults.standard.integer(forKey: "tempo.strength") { didSet { UserDefaults.standard.set(strength, forKey: "tempo.strength") } }
    /// v349 (Scott): what each putt is held to. My stroke = your own backstroke, forward half (2:1), but a backstroke over 0.80 s is always red;
    /// Tour stroke = a fixed 0.62 / 0.31 s. Kept on the watch; a session keeps the one it was started with.
    @Published var tour: Bool = UserDefaults.standard.bool(forKey: "tempo.tour") { didSet { UserDefaults.standard.set(tour, forKey: "tempo.tour") } }
    private var sessTour = false
    /// v350 (Scott): picked on the phone's Tempo page. Each tap there is used once, also in the middle of a session (from the next putt on).
    func phonePicked(_ pick: String?) {
        guard let p = pick, p != UserDefaults.standard.string(forKey: "tempo.phonepick") else { return }
        UserDefaults.standard.set(p, forKey: "tempo.phonepick")
        tour = p.hasPrefix("tour")
        sessTour = tour
    }
    static let BACK_LIMIT = 0.80, TOUR_BACK = 0.62, TOUR_FWD = 0.31, TOUR_LO = 0.55, TOUR_HI = 0.75
    /// The target times for a putt with this backstroke. My stroke stops following the backstroke at the limit, so a slow one runs past the target.
    static func aim(back: Double, tour: Bool) -> (back: Double, fwd: Double) {
        if tour { return (back: TOUR_BACK, fwd: TOUR_FWD) }
        let b = Swift.min(back, BACK_LIMIT)
        return (back: b, fwd: b / 2)
    }
    /// One beat tap at the chosen strength; the strike tap (last) is the firmer one of the pair.
    func tap(last: Bool) {
        let d = WKInterfaceDevice.current()
        switch strength {
        case 1: d.play(last ? .stop : .start)
        case 2: d.play(.notification)
        default: d.play(last ? .start : .click)
        }
    }
    @Published private(set) var pace: [TempoStroke] = []
    @Published private(set) var hits: [Hit] = []
    @Published private(set) var cycle = 0         // strokes asked for so far (train + fade)
    @Published private(set) var lit = 0           // 0 none, 1 get-ready, 2 back, 3 top, 4 strike – for the dots on screen
    @Published private(set) var tapsNow = true
    private(set) var target = (back: 0.64, fwd: 0.32)
    private var jitter: [Double] = []             // ms, actual − planned, every buzz
    private var cycleStart: Double = 0, backAt: Double = 0
    private var gen = 0                           // bumps on stop, so old timers do nothing
    // v327: Validate – no buzzes, every stroke kept with its time (s from the first stroke) and its curve, to compare with video or a sensor
    struct VStroke: Equatable { var s: TempoStroke; var tr: [Int]? }
    @Published private(set) var vals: [VStroke] = []
    @Published var validateSaved = false
    private var vStartWall: Double = 0
    private var vStartUp: Double = 0   // v339: uptime when Validate began
    private var rejN = 0
    @Published private(set) var lastMiss = ""   // v351: Validate – why the last knock was not counted as a putt
    static let TRAIN = 10, FADE_HALF = 6, FADE_OFF = 6, PACE_N = 10

    // v343 (Scott): Check – just putt, phone in the pocket. After each putt: 2 taps (v355: was a 1 / 2 / 3 grade code), 1 tap when ready again, and a card – the ratio,
    // the stroke (a thin line) over the 2:1 target (shaded) built from its own backstroke. Lowering the wrist after looking clears it (v347).
    // Grades mirror TEMPOLIVE.grade on the phone (v349: a backstroke over 0.80 s is red first of all; Tour stroke: amber outside 0.55–0.75 s back): red outside 1.8–2.2:1 or clearly slowing into the ball; amber outside 1.9–2.1:1
    // or the forward stroke peaking 20 ms+ before the strike; green otherwise.
    struct Card: Equatable { var n: Int; var r: Double; var b: Double; var f: Double; var grade: Int; var why: String; var act: [Double]; var tgt: [Double] }
    @Published private(set) var card: Card? = nil
    @Published private(set) var grades: [Int] = []
    @Published private(set) var ratios: [Double] = []
    @Published var cardUp = false
    func beginCheck() {
        newSession()
        gen += 1; hits = []; pace = []; vals = []; grades = []; ratios = []; checkLog = []; card = nil; cardUp = false; lit = 0; sessTour = tour; phase = .check
        let g = gen
        TempoEngine.shared.onReject = nil
        TempoEngine.shared.onStroke = { [weak self] s in
            guard let self = self, g == self.gen, self.phase == .check else { return }
            self.checked(s)
        }
        TempoEngine.shared.need("trainer", true)
    }
    func ack() { cardUp = false; cardSeen = false }
    // v347 (Scott): no Next tap. A card that arrives is kept until you have raised your wrist to look at it and lowered it again.
    private var wristUp = true, cardSeen = false
    func wrist(_ up: Bool) {
        wristUp = up
        if up { if cardUp { cardSeen = true } }
        else if cardUp && cardSeen { ack() }
    }
    private var checkLog: [[String: Any]] = []
    /// v344: a Tempo session for the phone – kind "check", each putt with its grade (0 green · 1 amber · 2 red). Counts as putting practice there.
    func checkJSON() -> String? {
        guard !checkLog.isEmpty else { return nil }
        let o: [String: Any] = ["kind": "check", "aim": sessTour ? "tour" : "my", "sess": sessionId, "min": Swift.max(1, Int(((Date().timeIntervalSince1970 - startedWall) / 60).rounded())), "day": WatchStore.today(), "str": strength, "hits": checkLog]
        guard let d = try? JSONSerialization.data(withJSONObject: o), let s = String(data: d, encoding: .utf8) else { return nil }
        return s
    }
    private func checked(_ s: TempoStroke) {
        live(s, beat: nil)
        let c = TempoTrainer.card(s, TempoEngine.shared.hifiOf(s), n: grades.count + 1, tour: sessTour)
        grades.append(c.grade); ratios.append(c.r)
        checkLog.append(["b": s.back, "f": s.fwd, "r": s.ratio, "sz": s.size, "src": s.src, "g": c.grade])
        card = c; cardUp = true; cardSeen = wristUp   // already looking: lowering the wrist clears it
        putted(s)
    }
    /// v355 (Scott): two taps when a putt is counted, one tap when the watch is ready for the next – at the end of the 5 s refractory period after the strike.
    /// (The grade-coded 1 / 2 / 3 taps are gone – the card shows the grade.)
    private var readyN = 0
    private func putted(_ s: TempoStroke) {
        let g = gen
        tap(last: true)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak self] in if let self = self, g == self.gen { self.tap(last: true) } }
        readyN += 1
        let r = readyN, wait = Swift.min(TempoDetect.PPRP, Swift.max(0.6, TempoDetect.PPRP - (TempoEngine.now() - s.hit)))
        DispatchQueue.main.asyncAfter(deadline: .now() + wait) { [weak self] in if let self = self, g == self.gen, r == self.readyN { self.tap(last: true) } }
    }
    static func grade(ratio: Double, back: Double, tour: Bool, decel: Bool, early: Bool) -> (Int, String) {
        let r = (ratio * 10).rounded() / 10   // graded on the ratio as shown (one decimal), like the phone
        let b = (back * 100).rounded() / 100  // and the backstroke to 0.01 s
        if b > BACK_LIMIT { return (2, "Slow back") }
        if decel { return (2, "Slowing into ball") }
        if r < 1.8 { return (2, "Slow through") }
        if r > 2.2 { return (2, "Quick through") }
        if tour && b > TOUR_HI { return (1, "A bit slow back") }
        if tour && b < TOUR_LO { return (1, "Quick back") }
        if early { return (1, "Easing off") }
        if r < 1.9 { return (1, "A bit slow through") }
        if r > 2.1 { return (1, "A bit quick through") }
        return (0, "Good")
    }
    /// The card for one stroke: grade, and the two curves (speed, rad/s) on one 200 Hz grid from takeaway – yours and the target
    /// (TEMPOLIVE.modelShape at the target times – aim() – and as long as your backstroke).
    static func card(_ s: TempoStroke, _ hf: TempoDetect.HiFi?, n: Int, tour: Bool) -> Card {
        var decel = false, early = false, act: [Double] = [], tgt: [Double] = []
        if let h = hf, h.i.count >= 4, h.hz > 0 {
            let v = h.s.map { abs(Double($0)) / 100 }, dt = 1 / Double(h.hz)
            let st = h.i[0], top = h.i[1], fin = Swift.min(h.i[3], v.count - 1), hit = Swift.min(h.i[2], fin)
            if st >= 0, st < top, top <= hit {
                var pAll = 0.0, ipf = top, pBefore = 0.0
                for j in top...fin where v[j] > pAll { pAll = v[j]; ipf = j }
                for j in top...hit { pBefore = Swift.max(pBefore, v[j]) }
                decel = pBefore > 0 && v[hit] < 0.85 * pBefore && ipf < hit
                early = Double(ipf - hit) * dt * 1000 < -20
                let end = Swift.min(v.count - 1, fin + Int(0.1 / dt))
                act = Array(v[st...end])
                var A = 0.0; for j in st..<top { A += v[j] * dt }
                let want = aim(back: Double(top - st) * dt, tour: tour)
                let tb = want.back, tf = want.fwd, to = 1.7 * tf   // v352: the follow-through 1.7× the time to the ball, slowing gradually (TEMPOLIVE FO_MODEL)
                let N = Int(((tb + tf + to) / dt).rounded()) + 1
                for k in 0..<N {
                    let t = Double(k) * dt
                    if t <= tb { tgt.append(TempoEngine.backShape(t / tb) * A / tb) }   // v358: peak 60% of the way back (TEMPOLIVE.backShape)
                    else if t <= tb + tf { let u = (t - tb) / tf; tgt.append(2 * pow(sin(Double.pi / 2 * u), 2) * A / tf) }
                    else { let u = Swift.min(1, (t - tb - tf) / to); tgt.append(2 * pow(1 - u, 1.4) * A / tf) }
                }
                let k = Swift.max(1, Swift.max(act.count, tgt.count) / 110)   // the same step for both, so they stay lined up
                let a0 = act, t0 = tgt
                act = stride(from: 0, to: a0.count, by: k).map { a0[$0] }; tgt = stride(from: 0, to: t0.count, by: k).map { t0[$0] }
            }
        }
        let (g, why) = grade(ratio: s.ratio, back: s.back, tour: tour, decel: decel, early: early)
        return Card(n: n, r: s.ratio, b: s.back, f: s.fwd, grade: g, why: why, act: act, tgt: tgt)
    }

    var totalStrokes: Int { TempoTrainer.TRAIN + TempoTrainer.FADE_HALF + TempoTrainer.FADE_OFF }
    var paceAvg: Double? { pace.isEmpty ? nil : pace.map { $0.back }.reduce(0, +) / Double(pace.count) }   // v328: your average backstroke
    var jitterText: String {
        guard !jitter.isEmpty else { return "" }
        let a = jitter.map { abs($0) }, m = a.reduce(0, +) / Double(a.count)
        return String(format: "buzz timing ±%.0f ms (worst %.0f)", m, a.max() ?? 0)
    }
    var jitterMs: (avg: Double, max: Double)? {
        guard !jitter.isEmpty else { return nil }
        let a = jitter.map { abs($0) }
        return (a.reduce(0, +) / Double(a.count), a.max() ?? 0)
    }

    func begin() {
        newSession()
        gen += 1; pace = []; hits = []; cycle = 0; jitter = []; lit = 0; phase = .pace
        let g = gen
        TempoEngine.shared.onStroke = { [weak self] s in self?.got(s, g) }
        TempoEngine.shared.onReject = nil   // v339: only Validate looks at what was thrown out
        TempoEngine.shared.need("trainer", true)
    }
    func skipPace() { startTraining() }
    // v329: every stroke goes to the phone as it happens (Tempo practice on the phone / TV): the numbers, the target, and the whole stroke.
    private(set) var sessionId = ""
    private var startedWall = Date().timeIntervalSince1970
    private var liveN = 0
    private var liveBeat: Bool? = nil
    private func live(_ s: TempoStroke, beat: Bool?) {
        guard !sessionId.isEmpty else { return }
        liveN += 1
        let n = liveN, ph = phase.rawValue, taps = tapsNow && (phase == .train || phase == .fade), tg = phase == .check ? TempoTrainer.aim(back: s.back, tour: sessTour) : target, aimed = sessTour ? "tour" : "my"   // v349: Check – My stroke or Tour stroke
        let started = backAt
        DispatchQueue.main.async {   // after got() has worked out the beat for this stroke
            var o: [String: Any] = ["sess": self.sessionId, "n": n, "ph": ph, "tap": taps, "tb": tg.back, "tf": tg.fwd,
                                    "b": s.back, "f": s.fwd, "r": s.ratio, "sz": s.size, "src": s.src]
            if ph == "check" { o["aim"] = aimed }
            if let b = self.liveBeat, ph == "train" || ph == "fade" { o["beat"] = b }
            if taps { o["late"] = TempoDetect.r3(s.start - started) }   // takeaway vs the first tap (+ = late)
            if let h = TempoEngine.shared.hifiOf(s) { o["hf"] = ["hz": h.hz, "s": h.s, "i": h.i] }
            if ph == "validate", let jt = TempoEngine.shared.joltOf(s) { o["jt"] = ["hz": jt.hz, "j": jt.j, "i": jt.i, "thr": jt.thr, "pk": jt.pk] }   // v334: the raw jolt, Validate only
            if ph == "validate" { if let pl = TempoEngine.shared.planeOf(s) { o["pl"] = pl }; o["at"] = TempoDetect.r2(s.start - self.vStartUp) }   // v339: plane, and when (s since Validate began)
            self.liveBeat = nil
            if let d = try? JSONSerialization.data(withJSONObject: o), let j = String(data: d, encoding: .utf8) { WatchStore.shared.sendTempoStroke(j) }
        }
    }
    private func newSession() { sessionId = "ts" + String(Int(Date().timeIntervalSince1970)); liveN = 0; startedWall = Date().timeIntervalSince1970 }
    func beginValidate() {
        newSession()
        gen += 1; vals = []; hits = []; pace = []; validateSaved = false; lit = 0; phase = .validate
        vStartWall = Date().timeIntervalSince1970
        vStartUp = TempoEngine.now(); rejN = 0; lastMiss = ""
        let g = gen
        TempoEngine.shared.onReject = { [weak self] s, why in   // v339: the stress test – what the checks threw out
            guard let self = self, g == self.gen, self.phase == .validate else { return }
            self.sendReject(s, why)
        }
        TempoEngine.shared.onStroke = { [weak self] s in
            guard let self = self, g == self.gen, self.phase == .validate else { return }
            self.vals.append(VStroke(s: s, tr: TempoEngine.shared.traceOf(s)))
            self.live(s, beat: nil)   // v329: also live on the phone
            self.putted(s)   // v355: 2 taps counted, 1 tap ready
        }
        TempoEngine.shared.need("trainer", true)
    }
    /// The validation session for the phone (event "tempo", kind validate). t = seconds after the first stroke's start.
    func validateJSON() -> String? {
        guard let t0 = vals.first?.s.start else { return nil }
        let L: [[String: Any]] = vals.map { v in
            var o: [String: Any] = ["t": TempoDetect.r2(v.s.start - t0), "b": v.s.back, "f": v.s.fwd, "r": v.s.ratio, "sz": v.s.size, "src": v.s.src]
            if let tr = v.tr { o["tr"] = tr }
            return o
        }
        let o: [String: Any] = ["kind": "validate", "sess": sessionId, "day": WatchStore.today(), "wall": vStartWall, "strokes": L]   // v334: sess ties it to its live strokes (raw data)
        guard let d = try? JSONSerialization.data(withJSONObject: o), let s = String(data: d, encoding: .utf8) else { return nil }
        return s
    }
    /// v339 (Validate): one thrown-out movement or lone jolt to the phone, with its traces – kind "reject", its reason, and when.
    private func sendReject(_ s: TempoStroke, _ why: String) {
        guard !sessionId.isEmpty else { return }
        rejN += 1
        lastMiss = why
        var o: [String: Any] = ["sess": sessionId, "ph": "validate", "kind": "reject", "rn": rejN, "why": why, "at": TempoDetect.r2(s.start - vStartUp), "dur": TempoDetect.r2(s.finish - s.start)]
        if let h = TempoEngine.shared.hifiOf(s) { o["hf"] = ["hz": h.hz, "s": h.s, "i": h.i] }
        if let jt = TempoEngine.shared.joltOf(s) { o["jt"] = ["hz": jt.hz, "j": jt.j, "i": jt.i, "thr": jt.thr, "pk": jt.pk] }
        if let pl = TempoEngine.shared.planeOf(s) { o["pl"] = pl }
        if let d = try? JSONSerialization.data(withJSONObject: o), let j = String(data: d, encoding: .utf8) { WatchStore.shared.sendTempoStroke(j) }
    }
    func stop() {
        gen += 1; lit = 0
        TempoEngine.shared.onStroke = nil
        TempoEngine.shared.onReject = nil   // v339
        TempoEngine.shared.need("trainer", false)
        if phase == .validate { return }   // stays on its list until Save / Done
        if phase == .check { phase = .setup; cardUp = false; return }   // v343: every putt already went to the phone
        if phase != .done { phase = hits.isEmpty ? .setup : .done }
    }
    func reset() { stop(); phase = .setup; pace = []; hits = []; vals = []; card = nil; cardUp = false; grades = []; ratios = [] }

    private func got(_ s: TempoStroke, _ g: Int) {
        guard g == gen else { return }
        live(s, beat: nil)
        switch phase {
        case .pace:
            pace.append(s)
            if pace.count >= TempoTrainer.PACE_N { startTraining() }
        case .train, .fade:
            let beat = abs(s.ratio - 2.0) <= 0.2 && (!tapsNow || abs(s.start - backAt) <= 0.15)
            liveBeat = beat
            hits.append(Hit(ph: phase.rawValue, b: s.back, f: s.fwd, r: s.ratio, sz: s.size, src: s.src, beat: beat, tapped: tapsNow))
            WKInterfaceDevice.current().play(beat ? .success : .click)   // quick feedback: on the beat or not
        default: break
        }
    }
    private func startTraining() {
        // v328 (Scott): keep your own backstroke, fix the forward stroke – forward = half the backstroke (2:1). 0.6 / 0.6 → 0.6 / 0.3.
        let back = Swift.min(1.1, Swift.max(0.4, paceAvg ?? 0.64))
        target = (back, back / 2)
        phase = .train; cycle = 0
        nextCycle(gen)
    }
    private func nextCycle(_ g: Int) {
        guard g == gen, phase == .train || phase == .fade else { return }
        if cycle >= totalStrokes { finish(); return }
        let n = cycle
        if n >= TempoTrainer.TRAIN { phase = .fade }
        tapsNow = n < TempoTrainer.TRAIN || (n < TempoTrainer.TRAIN + TempoTrainer.FADE_HALF && (n - TempoTrainer.TRAIN) % 2 == 0)
        cycle += 1
        let t0 = TempoEngine.now() + 0.05
        cycleStart = t0; backAt = t0 + pause
        fire(at: t0, g) { [weak self] in self?.lit = 1; self?.getReady() }
        if tapsNow {
            fire(at: backAt, g) { [weak self] in self?.lit = 2; self?.tap(last: false) }
            fire(at: backAt + target.back, g) { [weak self] in self?.lit = 3; self?.tap(last: false) }
            fire(at: backAt + target.back + target.fwd, g) { [weak self] in self?.lit = 4; self?.tap(last: true) }
        }
        fire(at: backAt + target.back + target.fwd + rest, g) { [weak self] in self?.lit = 0; self?.nextCycle(g) }
    }
    private func getReady() {
        let d = WKInterfaceDevice.current()
        if cue == 0 { d.play(.notification) }
        else {   // three quick taps run together
            d.play(.click)
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.09) { d.play(.click) }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.18) { d.play(.click) }
        }
    }
    /// Run `f` on the main queue at uptime `t`, and remember how late (or early) it ran.
    private func fire(at t: Double, _ g: Int, _ f: @escaping () -> Void) {
        let delay = Swift.max(0, t - TempoEngine.now())
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
            guard let self = self, g == self.gen else { return }
            self.jitter.append((TempoEngine.now() - t) * 1000)
            f()
        }
    }
    private func finish() {
        gen += 1; lit = 0; phase = .done
        TempoEngine.shared.onStroke = nil
        TempoEngine.shared.onReject = nil   // v339
        TempoEngine.shared.need("trainer", false)
    }
    /// The session for the phone (event "tempo").
    func summaryJSON() -> String? {
        var o: [String: Any] = ["sess": sessionId, "min": Swift.max(1, Int(((Date().timeIntervalSince1970 - startedWall) / 60).rounded())), "day": WatchStore.today(), "tb": target.back, "tf": target.fwd, "pause": pause, "str": strength, "rest": rest, "cue": cue,
                                "pace": pace.map { ["b": $0.back, "f": $0.fwd, "r": $0.ratio, "sz": $0.size, "src": $0.src] },
                                "hits": hits.map { ["ph": $0.ph, "b": $0.b, "f": $0.f, "r": $0.r, "sz": $0.sz, "src": $0.src, "beat": $0.beat, "tap": $0.tapped] }]
        if let j = jitterMs { o["jit"] = ["avg": (j.avg * 10).rounded() / 10, "max": (j.max * 10).rounded() / 10, "n": jitter.count] }
        guard let d = try? JSONSerialization.data(withJSONObject: o), let s = String(data: d, encoding: .utf8) else { return nil }
        return s
    }
}

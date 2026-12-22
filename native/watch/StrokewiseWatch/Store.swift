// StrokeWise watch – the one place that holds the round: what the phone last said + the shots confirmed on the watch that the phone
// has not acknowledged yet. Every change is written to disk straight away (Persistence), so a relaunch restores the exact hole and shot.
import Foundation
import SwiftUI
import HealthKit

final class WatchStore: ObservableObject {
    static let shared = WatchStore()

    @Published private(set) var snapshot: Snapshot
    @Published private(set) var model = RoundModel()
    @Published private(set) var reachable = false
    /// How the link to the iPhone looks right now – shown on the watch so a silent link can be seen at a glance.
    @Published private(set) var link = Link()
    @Published private(set) var lastPhoneAt: Date? = nil
    struct Link: Equatable {
        var activated = false
        var companion: Bool? = nil     // is the StrokeWise iPhone app installed on the paired phone
        var error = ""
    }
    /// Set while End round / Close is running: .ending (saving the workout), then .saved (the "Round saved" card), then nil.
    @Published private(set) var exitPhase: ExitPhase? = nil
    enum ExitPhase: Equatable { case ending, saved(workout: Bool, round: Bool) }
    /// The hole just holed out (shows the hole-finished screen, then moves on by itself).
    @Published var justFinished: Int? = nil
    @Published var clubPicks: [String: String] = [:]   // v253: clubs tapped on the club list, by round:hole:stroke ("" = no club)

    private let persistence: Persistence

    init(persistence: Persistence = Persistence()) {
        self.persistence = persistence
        self.snapshot = persistence.load()
        rebuild()
        rememberLiveRound()
    }

    // MARK: derived

    var hasRound: Bool { !model.roundId.isEmpty }
    /// Shots waiting to reach the phone (the "round ended" note is not a shot).
    var pendingCount: Int { snapshot.pending.filter { $0.event.type != "end" && !WatchStore.offRound($0.event.type) }.count }
    /// v312: events that belong to no round (a drill, the practice timer, a test step): kept until the phone acks them.
    static func offRound(_ type: String) -> Bool { type == "drill" || type == "ptimer" || type == "sgt" || type == "tempo" || type == "tstroke" || type == "pstate" }
    /// v326: Settings › Putting tempo (beta) on the phone.
    var tempoOn: Bool { snapshot.state?.tempo == true }
    /// v352: Settings › Stroke dynamics in rounds – off: nothing is measured on the green. A phone before v352 sends only tempo.
    var tempoRoundOn: Bool { snapshot.state?.tempoRound ?? tempoOn }
    /// v326: the trainer is open (keeps a workout running for the sensors).
    @Published var tempoKey: String? = nil
    /// v281: drills scored here that the phone hasn't logged yet.
    var drillsWaiting: Int { snapshot.pending.filter { $0.event.type == "drill" }.count }
    /// v281: the drills the phone sent (nil = the practice plan is off on the phone, or nothing has arrived yet).
    var practice: PracticeInfo? { guard let p = snapshot.state?.practice, !p.drills.isEmpty else { return nil }; return p }
    /// v281: the session started on the phone, if any.
    var session: PracticeSession? { guard let s = practice?.session, !s.items.isEmpty else { return nil }; return s }
    /// Done = the phone has logged it, or it was scored here and is on its way.
    func sessionItemDone(_ si: Int) -> Bool {
        guard let s = session else { return false }
        if s.items.first(where: { $0.si == si })?.done == true { return true }
        return snapshot.pending.contains { $0.event.type == "drill" && $0.event.sess == s.id && $0.event.si == si }
    }
    var sessionLeft: Int { guard let s = session else { return 0 }; return s.items.filter { !sessionItemDone($0.si) }.count }
    /// v282: a session in play on this watch – started on the phone, steps left, not ended here, and no round in play (a round wins).
    var sessionOnWatch: Bool { guard let s = session else { return false }; return !roundOnWatch && sessionLeft > 0 && !snapshot.ended.contains("sess:" + s.id) }
    /// v282: the golfer is done with the session on the watch (Done / End): end its workout, don't start another for it.
    func endSession() {
        guard let s = session else { return }
        if !snapshot.ended.contains("sess:" + s.id) { snapshot.ended.append("sess:" + s.id) }
        if snapshot.workoutRound == "sess:" + s.id { endWorkout(markEnded: false) } else { persistence.save(snapshot) }
    }
    // MARK: v312 (Scott) – the practice timer and the short game test, run on the watch and the phone together

    /// The timer: the newer of this watch's copy and the phone's.
    var timer: PTimer? {
        switch (snapshot.ptimer, snapshot.state?.ptimer) {
        case (nil, nil): return nil
        case (let a?, nil): return a
        case (nil, let b?): return b
        case (let a?, let b?): return b.u > a.u ? b : a
        }
    }
    /// A timer running (or paused) today that wasn't finished.
    var timerActive: Bool { guard let t = timer else { return false }; return t.active && t.day == WatchStore.today() }
    static func newTimerId() -> String {
        let cs = Array("abcdefghijklmnopqrstuvwxyz0123456789")
        return "pt" + String((0..<8).map { _ in cs[Int.random(in: 0..<cs.count)] })
    }
    /// Change the timer here (start one if there is none, or the last one is finished), keep it on disk, send the whole timer to the phone.
    func changeTimer(_ change: (inout PTimer) -> Void) {
        let now = PTimer.nowMs()
        var t = timer ?? PTimer(id: WatchStore.newTimerId(), day: WatchStore.today(), u: now)
        if t.done || t.day != WatchStore.today() { t = PTimer(id: WatchStore.newTimerId(), day: WatchStore.today(), u: now) }
        change(&t)
        t.src = "watch"
        t.u = Swift.max(t.u, now)
        snapshot.ptimer = t
        if !t.done { snapshot.ended.removeAll { $0 == "pt:" + t.id } }
        guard let data = try? JSONEncoder().encode(t), let js = String(data: data, encoding: .utf8) else { persistence.save(snapshot); return }
        snapshot.seq += 1
        let ev = WatchEvent(id: UUID().uuidString, seq: snapshot.seq, t: now, roundId: "", type: "ptimer", hole: 0, pt: js)
        snapshot.pending.removeAll { $0.event.type == "ptimer" && !$0.sent }   // only the latest timer needs to go
        snapshot.pending.append(Pending(event: ev, sent: false))
        persistence.save(snapshot)
        Connectivity.shared.flush()
        evaluateWorkout()
    }

    /// The test open on the phone (nil = none, or ended on this watch).
    var test: SgtInfo? { guard let g = snapshot.state?.sgt, !snapshot.ended.contains("sgt:" + g.id) else { return nil }; return g }
    func stepDone(_ p: SgtStep) -> Bool {
        guard let g = snapshot.state?.sgt else { return true }
        let m = snapshot.sgtMarks ?? []
        return p.done || m.contains(g.id + ":" + String(p.n)) || m.contains(g.id + ":skip:" + p.st)
    }
    var testCurrent: SgtStep? { test?.steps.first { !stepDone($0) } }
    var testEntered: Int { guard let g = test else { return 0 }; return Swift.min(g.total, g.entered + g.steps.filter { !$0.done && stepDone($0) && !$0.skip }.reduce(0) { $0 + $1.balls }) }
    /// A station just finished here: its name and what it showed (the result screen between stations).
    @Published var stationDone: StationDone? = nil
    struct StationDone: Equatable { var name: String; var lines: [String]; var next: String }
    private var spotLines: [String: [String]] = [:]

    func sendStep(_ p: SgtStep, _ v: SgtVal) {
        guard let g = test else { return }
        snapshot.sgtMarks = (snapshot.sgtMarks ?? []) + [g.id + ":" + String(p.n)]
        if p.kind == "tally", p.st == "lag" { spotLines["lag", default: []].append(p.title.replacingOccurrences(of: "Lag · ", with: "") + "  \(v.c?["in"] ?? 0)/\(p.balls)") }
        queueTest(WatchEvent(id: UUID().uuidString, seq: snapshot.seq + 1, t: PTimer.nowMs(), roundId: "", type: "sgt", hole: 0, test: g.id, step: p.n, val: v))
        finishedStation(p)
    }
    func skipStation(_ p: SgtStep) {
        guard let g = test else { return }
        snapshot.sgtMarks = (snapshot.sgtMarks ?? []) + [g.id + ":skip:" + p.st]
        queueTest(WatchEvent(id: UUID().uuidString, seq: snapshot.seq + 1, t: PTimer.nowMs(), roundId: "", type: "sgt", hole: 0, test: g.id, skip: p.st))
    }
    private func queueTest(_ ev: WatchEvent) {
        snapshot.seq += 1
        snapshot.pending.append(Pending(event: ev, sent: false))
        persistence.save(snapshot)
        Connectivity.shared.flush()
        objectWillChange.send()
    }
    private func finishedStation(_ p: SgtStep) {
        let next = testCurrent
        guard next?.st != p.st else { return }
        let lines = p.st == "lag" ? (spotLines["lag"] ?? []) : (p.kind == "tally" ? ["\(p.balls) balls counted"] : [])
        stationDone = StationDone(name: p.station, lines: lines, next: next.map { $0.station } ?? "")
    }
    /// Stop showing the test here (the phone keeps it open).
    func endTestHere() {
        guard let g = test else { return }
        snapshot.ended.append("sgt:" + g.id)
        persistence.save(snapshot)
        objectWillChange.send()
        evaluateWorkout()
    }
    /// v312: the timer or the test in play on this watch – what the app opens by itself and keeps a workout for. A round wins.
    var activityKey: String? {
        if roundOnWatch { return nil }
        if let k = tempoKey { return k }   // v326: the tempo trainer
        if let t = timer, timerActive, !snapshot.ended.contains("pt:" + t.id) { return "pt:" + t.id }
        if let g = test, testCurrent != nil, PTimer.nowMs() - g.u < 6 * 3600 * 1000 { return "sgt:" + g.id }
        return nil
    }

    /// The round the golfer is playing on this watch: the phone's round, unless the golfer already ended it here (End round / Close).
    /// An ended round shows the plain "No round" screen; a new round on the phone has a new id and shows up by itself.
    var roundOnWatch: Bool { hasRound && !snapshot.ended.contains(model.roundId) }
    /// The phone finished (or ended after 9) a round that was in play here: show "Round finished on your phone" until Close.
    var showPhoneFinished: Bool { !roundOnWatch && snapshot.lastRound?.phoneFinished == true }
    var state: PhoneState? { snapshot.state }
    func unsentEvents() -> [Pending] { snapshot.pending.filter { !$0.sent } }

    private func rebuild() {
        var m = snapshot.state.map { RoundModel(state: $0) } ?? RoundModel()
        for p in snapshot.pending where p.event.roundId == m.roundId && !WatchStore.offRound(p.event.type) { _ = m.apply(p.event) }
        model = m
        tempoRoundCheck()
    }
    /// v326: during a round with tempo on, the sensors run while the ball is on the green (from arriving there to the hole's last putt).
    func tempoRoundCheck() {
        var onGreen = false
        if tempoRoundOn, roundOnWatch, !model.roundOver {   // v352
            let h = model.hole(model.currentHole)
            onGreen = !h.done && h.rows.count >= 2 && Rules.lieOf(h.rows, h.rows.count - 1) == "green"
        }
        TempoEngine.shared.setRoundCapture(onGreen)
    }
    /// v326: the tempo trainer opens (a Golf workout keeps the app and the sensors running) or closes.
    func tempoTrainer(_ open: Bool) {
        if open {
            guard !roundOnWatch, tempoKey == nil else { return }
            tempoKey = "tempo:" + String(Int(Date().timeIntervalSince1970))
            evaluateWorkout()
        } else {
            TempoTrainer.shared.stop()
            tempoKey = nil
            evaluateWorkout()
        }
    }
    /// v329: one practice stroke, live, for the phone's Tempo practice view (type "tstroke").
    func sendTempoStroke(_ json: String) {
        snapshot.seq += 1
        let ev = WatchEvent(id: UUID().uuidString, seq: snapshot.seq, t: Date().timeIntervalSince1970 * 1000, roundId: "", type: "tstroke", hole: 0, tp: json)
        queueDrill(ev)
    }
    /// v360: the "Putt" screen to the phone (type "pstate"): listen | caught | skip – so the phone says Putt too.
    /// k = the putt's row; stroke = the caught stroke (JSON, with "caught") – the phone puts it on that row at once.
    func sendPuttState(_ s: String, hole: Int, k: Int, stroke: String? = nil) {
        snapshot.seq += 1
        let ev = WatchEvent(id: UUID().uuidString, seq: snapshot.seq, t: Date().timeIntervalSince1970 * 1000, roundId: "", type: "pstate", hole: hole, k: k, pt: stroke, tp: s)
        queueDrill(ev)
    }
    /// v326: a trainer session to the phone (it keeps it under Settings › Putting tempo).
    func logTempo(_ json: String) {
        snapshot.seq += 1
        let ev = WatchEvent(id: UUID().uuidString, seq: snapshot.seq, t: Date().timeIntervalSince1970 * 1000, roundId: "", type: "tempo", hole: 0,
                            day: WatchStore.today(), tp: json)
        queueDrill(ev)
    }
    private func commit() {
        persistence.save(snapshot)   // immediately, on every change
        rebuild()
    }

    // MARK: from the phone

    func receive(json: String) {
        guard let data = json.data(using: .utf8), let st = try? JSONDecoder().decode(PhoneState.self, from: data) else {
            if link.error != "Couldn't read the phone's data" { link.error = "Couldn't read the phone's data" }
            return
        }
        lastPhoneAt = Date()
        if !link.error.isEmpty { link.error = "" }
        if let old = snapshot.state, let a = old.ts, let b = st.ts, b < a, old.roundId == st.roundId { return }   // an older picture arriving late
        let wasOnWatch = roundOnWatch
        let prior = RoundSummary.from(model)
        let acked = Set((st.acks ?? []).map { $0.id })
        snapshot.state = st
        // a drill (v281) has no round: it stays until the phone lists it as logged
        snapshot.pending.removeAll { acked.contains($0.event.id) || (!WatchStore.offRound($0.event.type) && ((st.roundId != nil && $0.event.roundId != st.roundId) || st.roundId == nil)) }
        if let g = st.sgt { snapshot.sgtMarks = (snapshot.sgtMarks ?? []).filter { $0.hasPrefix(g.id + ":") } } else { snapshot.sgtMarks = nil }   // v312: marks of another test go
        commit()
        TempoTrainer.shared.phonePicked(st.tempoAim)   // v350
        let incoming = (st.roundId ?? "").isEmpty ? nil : RoundSummary.from(model)
        let next = RoundSummary.afterPhoneState(wasOnWatch: wasOnWatch, incomingRoundId: st.roundId, incoming: incoming,
                                                current: wasOnWatch ? prior : snapshot.lastRound)
        if snapshot.lastRound != next { snapshot.lastRound = next; persistence.save(snapshot) }
        evaluateWorkout()
    }
    func setReachable(_ r: Bool) { if reachable != r { reachable = r } }
    func setLink(activated: Bool, companion: Bool?) {
        let l = Link(activated: activated, companion: companion, error: link.error)
        if link != l { link = l }
    }
    /// One line for the idle screen and the foot of the hole screen.
    var linkSummary: String {
        if !link.activated { return "Phone: starting…" }
        if link.companion == false { return "Phone: StrokeWise isn't installed on the iPhone" }
        if !link.error.isEmpty { return "Phone: " + link.error }
        return reachable ? "Phone: connected" : "Phone: waiting (open StrokeWise on the iPhone)"
    }

    // MARK: from the golfer

    func makeEvent(_ type: String, hole: Int, k: Int? = nil, fin: String? = nil, dir: String? = nil, dist: Int? = nil,
                   hz: String? = nil, edit: Bool = false, pin: String? = nil, club: String? = nil, rd: String? = nil, tp: String? = nil) -> WatchEvent {
        snapshot.seq += 1
        return WatchEvent(id: UUID().uuidString, seq: snapshot.seq, t: Date().timeIntervalSince1970 * 1000, roundId: model.roundId,
                          type: type, hole: hole, k: k, fin: fin, dir: dir, dist: dist, hz: hz, drop: nil, edit: edit ? true : nil, pin: pin, club: club, rd: rd, tp: tp)
    }

    /// A confirmed shot (or edit, delete, undo): kept on disk first, shown at once, then sent.
    func send(_ ev: WatchEvent) {
        guard !model.roundId.isEmpty else { return }
        snapshot.pending.append(Pending(event: ev, sent: false))
        if ev.type == "shot", let k = ev.k { clubPicks.removeValue(forKey: model.roundId + ":" + String(ev.hole) + ":" + String(k)) }   // v253: the row has it now
        commit()
        rememberLiveRound()
        if ev.type == "shot" && ev.fin == "in" && ev.edit != true { justFinished = ev.hole }
        if ev.type == "undo" { justFinished = nil }
        Connectivity.shared.flush()
        evaluateWorkout()
    }
    /// v281: a drill scored on the watch – kept on disk first, then sent; the phone adds it to the practice log (and works out the level).
    /// si: the session item it belongs to (v281), nil for a drill picked from the library.
    func logDrill(_ d: DrillInfo, level: Int, score: Int, minutes: Int, si: Int? = nil) {
        snapshot.seq += 1
        let sess = si == nil ? nil : session?.id
        let ev = WatchEvent(id: UUID().uuidString, seq: snapshot.seq, t: Date().timeIntervalSince1970 * 1000, roundId: "", type: "drill", hole: 0,
                            drill: d.id, lv: level, score: score, min: minutes, day: WatchStore.today(), sess: sess, si: sess == nil ? nil : si)
        queueDrill(ev)
    }
    /// v281: a session item with no drill (full swing): done, with its minutes.
    func logSessionItem(_ x: SessionItem, minutes: Int) {
        guard let s = session else { return }
        snapshot.seq += 1
        let ev = WatchEvent(id: UUID().uuidString, seq: snapshot.seq, t: Date().timeIntervalSince1970 * 1000, roundId: "", type: "drill", hole: 0,
                            min: minutes, day: WatchStore.today(), sess: s.id, si: x.si, area: x.k)
        queueDrill(ev)
    }
    private func queueDrill(_ ev: WatchEvent) {
        snapshot.pending.append(Pending(event: ev, sent: false))
        commit()
        Connectivity.shared.flush()
    }
    static func today() -> String {
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.locale = Locale(identifier: "en_US_POSIX")
        return f.string(from: Date())
    }
    func markSent(_ id: String) {
        guard let i = snapshot.pending.firstIndex(where: { $0.event.id == id }), !snapshot.pending[i].sent else { return }
        snapshot.pending[i].sent = true
        persistence.save(snapshot)
    }
    func dismissFinished() { justFinished = nil }

    /// What Undo would remove (the same choice the phone makes): the last shot of this hole, or the hole before when this one is untouched.
    func undoTarget() -> (hole: Int, text: String)? {
        let c = model.currentHole, h = model.hole(c), rows = h.rows
        if rows.count > 1 || (rows.first.map { Rules.isHoled($0, 0) } ?? false) {
            let last = rows.count - 1
            if Rules.isHoled(rows[last], last) { return (c, "Hole \(c + 1): shot \(last + 1) · In the hole") }
            let k = last - 1
            return (c, "Hole \(c + 1): shot \(k + 1) · \(Labels.lie(rows[k].loc)) → \(Labels.outcome(rows, k))")
        }
        let before = (c + 17) % 18   // v372: the hole played before this one
        if c != model.start, let p = model.holes[before], p.fin || p.complete, !p.rows.isEmpty {
            return (before, "Reopen hole \(before + 1): \(Labels.score(p))")
        }
        return nil
    }

    // MARK: the golf workout follows the round

    /// The phone launched the app to start the round's workout. Start it now (even before the round's picture has arrived); once the picture
    /// shows a round in play, evaluateWorkout() attaches the workout to it. If no round shows up within 90 s the workout is ended again.
    private var phoneLaunchAt: Date?
    func phoneLaunchedWorkout(_ config: HKWorkoutConfiguration) {
        let w = WorkoutManager.shared
        Connectivity.shared.refresh()                    // ask for the round right away
        guard !w.isActive else { evaluateWorkout(); return }
        phoneLaunchAt = Date()
        w.markLaunchedByPhone(true)
        snapshot.workoutRound = nil
        persistence.save(snapshot)
        w.start(config: config)
        DispatchQueue.main.asyncAfter(deadline: .now() + 91) { [weak self] in self?.evaluateWorkout() }
    }
    private var awaitingPhoneRound: Bool {
        guard let t = phoneLaunchAt, WorkoutManager.shared.launchedByPhone, snapshot.workoutRound == nil else { return false }
        return Date().timeIntervalSince(t) < 90
    }

    func evaluateWorkout() {
        let w = WorkoutManager.shared
        // a workout the phone launched is waiting for its round: attach it to a round that is in play and fresh, else keep waiting (up to 90 s)
        if w.isActive, w.launchedByPhone, snapshot.workoutRound == nil {
            if let st = snapshot.state, let id = st.roundId, !model.roundOver, !snapshot.ended.contains(id),
               Date().timeIntervalSince1970 * 1000 - (st.upd ?? 0) < 6 * 3600 * 1000 {
                snapshot.workoutRound = id
                persistence.save(snapshot)
                w.markLaunchedByPhone(false)
                phoneLaunchAt = nil
                return
            }
            if let key = activityKey {   // v312: the phone woke us for the practice timer or the test
                snapshot.workoutRound = key
                persistence.save(snapshot)
                w.markLaunchedByPhone(false)
                phoneLaunchAt = nil
                return
            }
            if awaitingPhoneRound { return }
            if snapshot.state == nil { endWorkout(markEnded: false); return }   // nothing ever arrived: don't leave a workout running for no round
        }
        // v312: a timer's / test's workout runs while it is in play; it ends when it is finished, ended here or gone
        if let wr = snapshot.workoutRound, wr.hasPrefix("pt:") || wr.hasPrefix("sgt:") || wr.hasPrefix("sess:") || wr.hasPrefix("tempo:") {
            let live = activityKey == wr
            if w.isActive && !live { endWorkout(markEnded: false); return }
            if live && !w.isActive && exitPhase == nil { w.recover(); return }
            if live { return }
            snapshot.workoutRound = nil; persistence.save(snapshot)
        }
        if let key = activityKey, !w.isActive, exitPhase == nil {
            snapshot.workoutRound = key       // a timer or test in play (app opened by hand): keep the app alive for it too
            persistence.save(snapshot)
            w.start()
            return
        }
        guard let st = snapshot.state else { return }
        // the round is gone (phone discarded it), a different round started, or all 18 holes are done: end the workout
        if w.isActive, snapshot.workoutRound != st.roundId || model.roundOver || (st.roundId.map { snapshot.ended.contains($0) } ?? false) {
            endWorkout(markEnded: false)
            return
        }
        guard exitPhase == nil, let id = st.roundId, !model.roundOver, !snapshot.ended.contains(id), !w.isActive else { return }
        if snapshot.workoutRound == id { w.recover(); return }   // a workout was running for this round: reconnect to it first (workoutLost if it is gone)
        let ageMs = Date().timeIntervalSince1970 * 1000 - (st.upd ?? 0)
        if ageMs < 12 * 3600 * 1000 { startWorkout() }   // only a round in play today – an old unfinished round never starts a workout
    }
    func startWorkout() {
        guard roundOnWatch else { return }   // (there is no "start workout" button: only evaluateWorkout starts one, for a round in play)
        snapshot.workoutRound = model.roundId
        persistence.save(snapshot)
        WorkoutManager.shared.start()
    }
    /// markEnded = the golfer asked: don't start another one for this round. `completion` (workout saved?) runs once the workout is fully over.
    func endWorkout(markEnded: Bool, completion: ((Bool) -> Void)? = nil) {
        if markEnded, !model.roundId.isEmpty, !snapshot.ended.contains(model.roundId) { snapshot.ended.append(model.roundId) }
        snapshot.workoutRound = nil
        persistence.save(snapshot)
        WorkoutManager.shared.end(completion: completion)
    }

    // MARK: End round / Close

    /// The one exit path (End round, and the Close buttons). It
    ///  1. tells the phone the round was ended here (an "end" note in the same queue as the shots, so it is kept and delivered like them),
    ///  2. marks the round ended (nothing re-arms a workout for it) and ends the Golf workout: session ended, builder finished, saved to Health,
    ///  3. shows "Round saved" for about 1.5 s, then returns to the plain "No round" screen.
    /// watchOS has no way for an app to quit itself. With no workout running the system puts the app away when the wrist goes down (or the
    /// golfer presses the Digital Crown), and a later startWatchApp from the phone launches it again.
    func endRoundAndExit() {
        guard exitPhase == nil else { return }
        let hadRound = roundOnWatch
        let phoneFinished = snapshot.lastRound?.phoneFinished == true
        exitPhase = .ending
        if hadRound { send(makeEvent("end", hole: model.currentHole)) }   // before the round is marked ended (send needs the round)
        // do not send "end" when the phone already cleared the round (no round id). Just dismiss the finished card.
        if phoneFinished { dismissPhoneFinished() }
        endWorkout(markEnded: true) { [weak self] saved in
            guard let self = self else { return }
            Connectivity.shared.flush()
            self.exitPhase = .saved(workout: saved, round: hadRound || phoneFinished)
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [weak self] in self?.exitFinished() }
        }
    }
    /// The "Round saved" card is done: back to the home screen (which shows "No round" for an ended round). Nothing is started here.
    private func exitFinished() {
        exitPhase = nil
        justFinished = nil
    }
    /// Keep a live score on disk so a later empty picture from the phone can still show it.
    private func rememberLiveRound() {
        guard roundOnWatch else { return }
        let s = RoundSummary.from(model)
        if snapshot.lastRound != s { snapshot.lastRound = s; persistence.save(snapshot) }
    }
    func dismissPhoneFinished() {
        guard var s = snapshot.lastRound, s.phoneFinished else { return }
        s.phoneFinished = false
        snapshot.lastRound = s
        persistence.save(snapshot)
    }

    /// Reconnecting found no workout: forget it and decide again (this may start a fresh one for the same round).
    func workoutLost() {
        snapshot.workoutRound = nil
        persistence.save(snapshot)
        evaluateWorkout()
    }
    /// After the system relaunched the app into a running workout.
    func workoutRecovered() {
        if snapshot.workoutRound == nil, hasRound { snapshot.workoutRound = model.roundId; persistence.save(snapshot) }
        evaluateWorkout()   // a round the golfer ended (or one that is over) must not keep a recovered workout alive
    }
}

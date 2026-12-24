// StrokeWise watch – the data the phone sends (what the round looks like) and the events the watch sends back.
// Foundation only, so the same file also compiles and is tested on Linux (native/watch/tests/run-linux.sh).
import Foundation

/// One stroke, in the phone's row model: `loc` = where the ball lay when hit, `dist` = distance to the pin then (yards, feet on the green),
/// `dir` = how the PREVIOUS stroke missed, `pen` = +1 to get here, `holeOut` = this stroke went in.
struct Row: Codable, Equatable {
    var loc: String = ""
    var dist: Int? = nil
    var dir: String = ""
    var pen: Bool = false
    var holeOut: Bool = false
    var retee: Bool = false
    var lost: Bool = false
    var club: String = ""         // v253: the club this stroke was hit with ("" = none)
    var rd: String = ""           // v289: the read of this putt – "up-l" … "down-r" ("" = not recorded)

    init(loc: String = "", dist: Int? = nil, dir: String = "", pen: Bool = false, holeOut: Bool = false, retee: Bool = false, lost: Bool = false, club: String = "", rd: String = "") {
        self.loc = loc; self.dist = dist; self.dir = dir; self.pen = pen; self.holeOut = holeOut; self.retee = retee; self.lost = lost; self.club = club; self.rd = rd
    }

    private enum CodingKeys: String, CodingKey { case loc, dist, dir, pen, holeOut, retee, lost, club, rd }

    // The phone sends dist as a number, or leaves it out; saved rounds can also have "" or "150" – all of those are read.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        loc = (try? c.decodeIfPresent(String.self, forKey: .loc)) ?? ""
        if let n = try? c.decodeIfPresent(Int.self, forKey: .dist) { dist = n }
        else if let d = try? c.decodeIfPresent(Double.self, forKey: .dist) { dist = Int(d.rounded()) }
        else if let s = try? c.decodeIfPresent(String.self, forKey: .dist), let d = Double(s) { dist = Int(d.rounded()) }
        else { dist = nil }
        dir = (try? c.decodeIfPresent(String.self, forKey: .dir)) ?? ""
        pen = (try? c.decodeIfPresent(Bool.self, forKey: .pen)) ?? false
        holeOut = (try? c.decodeIfPresent(Bool.self, forKey: .holeOut)) ?? false
        retee = (try? c.decodeIfPresent(Bool.self, forKey: .retee)) ?? false
        lost = (try? c.decodeIfPresent(Bool.self, forKey: .lost)) ?? false
        club = (try? c.decodeIfPresent(String.self, forKey: .club)) ?? ""
        rd = (try? c.decodeIfPresent(String.self, forKey: .rd)) ?? ""
    }
}

struct HoleState: Codable, Equatable {
    var i: Int = 0
    var par: Int = 4
    var fin: Bool = false        // finished (counts in the stats)
    var complete: Bool = false   // every stroke has its lie + distance and the last one went in
    var strokes: Int = 0         // strokes so far, penalties included
    var rows: [Row] = []
    var pin: String = ""         // v233: pin position (backleft … frontright), "" = not set yet

    init(i: Int = 0, par: Int = 4, fin: Bool = false, complete: Bool = false, strokes: Int = 0, rows: [Row] = [], pin: String = "") {
        self.i = i; self.par = par; self.fin = fin; self.complete = complete; self.strokes = strokes; self.rows = rows; self.pin = pin
    }
    private enum CodingKeys: String, CodingKey { case i, par, fin, complete, strokes, rows, pin }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        i = (try? c.decodeIfPresent(Int.self, forKey: .i)) ?? 0
        par = (try? c.decodeIfPresent(Int.self, forKey: .par)) ?? 4
        fin = (try? c.decodeIfPresent(Bool.self, forKey: .fin)) ?? false
        complete = (try? c.decodeIfPresent(Bool.self, forKey: .complete)) ?? false
        strokes = (try? c.decodeIfPresent(Int.self, forKey: .strokes)) ?? 0
        rows = (try? c.decodeIfPresent([Row].self, forKey: .rows)) ?? []
        pin = (try? c.decodeIfPresent(String.self, forKey: .pin)) ?? ""
    }
    var done: Bool { fin && complete }
}

struct Ack: Codable, Equatable {
    var id: String
    var ok: Int = 1
    var why: String? = nil
}

/// What the phone last told the watch: the round in progress.
struct PhoneState: Codable, Equatable {
    var v: Int? = nil
    var ts: Double? = nil
    var roundId: String? = nil
    var course: String? = nil
    var tee: String? = nil
    var player: String? = nil
    var upd: Double? = nil      // when the round last changed (ms since 1970)
    var over: Bool? = nil       // all 18 holes done
    var hole: Int? = nil
    var start: Int? = nil       // v372: the hole the round started on (0 = hole 1; missing = hole 1)
    var pars: [Int]? = nil
    var holes: [HoleState]? = nil
    var holesDone: Int? = nil
    var strokesDone: Int? = nil
    var parDone: Int? = nil
    var acks: [Ack]? = nil
    var clubs: [ClubInfo]? = nil   // v253: the bag, longest first (c = club, y = carry in yards)
    var practice: PracticeInfo? = nil   // v281: drills for the Practice screens (nil = the practice plan is off on the phone)
    var ptimer: PTimer? = nil           // v312: the practice timer (also a finished one, so the watch sees it end)
    var sgt: SgtInfo? = nil             // v312: the short game test that is open on the phone, as steps
    var tempo: Bool? = nil              // v326: Settings › Putting tempo (beta) is on on the phone; v352: Tempo training
    var tempoRound: Bool? = nil         // v352: Settings › Stroke dynamics in rounds (missing = follows tempo, as before v352)
    var tempoAim: String? = nil         // v350: My stroke / Tour stroke tapped on the phone: "my:<ms>" or "tour:<ms>" (the time makes each tap new)
}

// MARK: v312 (Scott) – the practice timer: one clock per area, a session clock. The same state as the phone's ptimer.js; the newer (u) wins.

struct PTArea: Codable, Equatable {
    var ms: Double = 0
    var f: [String] = []
    var fm: [String: Double] = [:]   // v356: ms on each Working on choice (ptimer.js fm)
    init(ms: Double = 0, f: [String] = []) { self.ms = ms; self.f = f }
    private enum CodingKeys: String, CodingKey { case ms, f, fm }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        ms = Swift.max(0, ((try? c.decodeIfPresent(Double.self, forKey: .ms)) ?? nil) ?? 0)
        f = ((try? c.decodeIfPresent([String].self, forKey: .f)) ?? nil) ?? []
        fm = ((try? c.decodeIfPresent([String: Double].self, forKey: .fm)) ?? nil) ?? [:]
    }
}

struct PTimer: Codable, Equatable {
    var id: String
    var day: String = ""
    var u: Double = 0          // last change, ms since 1970
    var run: Bool = false
    var cur: String = ""       // putt chip bunker wedges irons drive
    var ses: Double = 0        // session ms banked
    var at: Double = 0         // when the running stretch started (ms), 0 = paused
    var src: String = "watch"
    var A: [String: PTArea] = [:]
    var done: Bool = false
    var drop: Bool = false
    var fs: String = ""         // v356: the one Working on choice selected now (ptimer.js fs)

    init(id: String, day: String, u: Double, src: String = "watch") { self.id = id; self.day = day; self.u = u; self.src = src }
    private enum CodingKeys: String, CodingKey { case id, day, u, run, cur, ses, at, src, A, done, drop, fs }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        day = (try? c.decodeIfPresent(String.self, forKey: .day)) ?? ""
        u = ((try? c.decodeIfPresent(Double.self, forKey: .u)) ?? nil) ?? 0
        run = ((try? c.decodeIfPresent(Bool.self, forKey: .run)) ?? nil) ?? false
        cur = (try? c.decodeIfPresent(String.self, forKey: .cur)) ?? ""
        ses = ((try? c.decodeIfPresent(Double.self, forKey: .ses)) ?? nil) ?? 0
        at = ((try? c.decodeIfPresent(Double.self, forKey: .at)) ?? nil) ?? 0
        src = (try? c.decodeIfPresent(String.self, forKey: .src)) ?? "phone"
        A = ((try? c.decodeIfPresent([String: PTArea].self, forKey: .A)) ?? nil) ?? [:]
        done = ((try? c.decodeIfPresent(Bool.self, forKey: .done)) ?? nil) ?? false
        drop = ((try? c.decodeIfPresent(Bool.self, forKey: .drop)) ?? nil) ?? false
        fs = (try? c.decodeIfPresent(String.self, forKey: .fs)) ?? ""
    }

    static let areas: [(k: String, name: String, focus: [String])] = [
        ("putt", "Putting", ["Speed", "Lag", "Start line", "Breaking", "Green reading", "Tempo"]),   // v356: Tempo (shown with Tempo training on)
        ("chip", "Chipping", ["Long", "Short", "Flop"]),
        ("bunker", "Bunker", ["Short", "Long", "Launch angle", "Entry point"]),
        ("wedges", "Wedges", ["Distance control", "Dispersion"]),
        ("irons", "Irons", ["Mechanics", "Dispersion", "Distance"]),
        ("drive", "Driver", ["Mechanics", "Dispersion", "Shot shape"])
    ]
    static func name(_ k: String) -> String { areas.first { $0.k == k }?.name ?? k }
    static func focus(_ k: String) -> [String] { areas.first { $0.k == k }?.focus ?? [] }
    static func nowMs() -> Double { Date().timeIntervalSince1970 * 1000 }

    var active: Bool { !done && !cur.isEmpty }
    func areaMs(_ k: String, now: Double = PTimer.nowMs()) -> Double {
        let base = A[k]?.ms ?? 0
        return base + (run && cur == k && at > 0 ? Swift.max(0, now - at) : 0)
    }
    func sesMs(now: Double = PTimer.nowMs()) -> Double { ses + (run && at > 0 ? Swift.max(0, now - at) : 0) }
    /// bank the running stretch into the current area and the session
    private mutating func bank(_ t: Double) {
        guard run, at > 0 else { return }
        let d = Swift.max(0, t - at)
        ses += d
        A[cur, default: PTArea()].ms += d
        if !fs.isEmpty { A[cur, default: PTArea()].fm[fs, default: 0] += d }   // v356: and the selected Working on choice
        at = t
    }
    mutating func switchTo(_ k: String, t: Double = PTimer.nowMs()) {
        bank(t); if cur != k { fs = "" }; cur = k; if A[k] == nil { A[k] = PTArea() }; run = true; at = t; u = t   // v356: a new area starts with nothing selected
    }
    mutating func pause(t: Double = PTimer.nowMs()) { bank(t); run = false; at = 0; u = t }
    mutating func resume(t: Double = PTimer.nowMs()) { guard !cur.isEmpty else { return }; run = true; at = t; u = t }
    /// v356 (Scott): one Working on choice at a time – tapping another switches to it, tapping the selected one clears it (ptimer.js tick).
    mutating func tick(_ f: String, t: Double = PTimer.nowMs()) {
        guard PTimer.focus(cur).contains(f) else { return }
        bank(t)
        fs = fs == f ? "" : f
        var a = A[cur] ?? PTArea()
        if !fs.isEmpty && !a.f.contains(f) { a.f.append(f) }
        A[cur] = a; u = t
    }
    func focusMs(_ k: String, _ f: String, now: Double = PTimer.nowMs()) -> Double {
        (A[k]?.fm[f] ?? 0) + (run && cur == k && fs == f && at > 0 ? Swift.max(0, now - at) : 0)
    }
    mutating func finish(discard: Bool, t: Double = PTimer.nowMs()) { pause(t: t); done = true; drop = discard; u = t }
    static func clock(_ ms: Double) -> String {
        let s = Int(ms / 1000), h = s / 3600, m = (s / 60) % 60, ss = s % 60
        return h > 0 ? String(format: "%d:%02d:%02d", h, m, ss) : String(format: "%d:%02d", m, ss)
    }
}

// MARK: v312 (Scott) – the short game test as steps (shortgame.js steps()). The watch draws a step and sends a value back.

struct SgtBox: Codable, Equatable, Hashable {
    var k: String
    var l: String = ""
    var s: String = ""
    init(k: String, l: String = "", s: String = "") { self.k = k; self.l = l; self.s = s }
    private enum CodingKeys: String, CodingKey { case k, l, s }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        k = (try? c.decodeIfPresent(String.self, forKey: .k)) ?? ""
        l = (try? c.decodeIfPresent(String.self, forKey: .l)) ?? ""
        s = (try? c.decodeIfPresent(String.self, forKey: .s)) ?? ""
    }
}

struct SgtStep: Codable, Equatable, Identifiable {
    var n: Int
    var st: String = ""
    var station: String = ""
    var title: String = ""
    var sub: String = ""
    var kind: String = ""      // tally | made | count | feet
    var balls: Int = 1
    var done: Bool = false
    var skip: Bool = false
    var boxes: [SgtBox] = []
    var dirs: [SgtBox] = []
    var max: Int = 40
    var count: String = ""
    var id: Int { n }
    private enum CodingKeys: String, CodingKey { case n, st, station, title, sub, kind, balls, done, skip, boxes, dirs, max, count }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        n = try c.decode(Int.self, forKey: .n)
        st = (try? c.decodeIfPresent(String.self, forKey: .st)) ?? ""
        station = (try? c.decodeIfPresent(String.self, forKey: .station)) ?? ""
        title = (try? c.decodeIfPresent(String.self, forKey: .title)) ?? ""
        sub = (try? c.decodeIfPresent(String.self, forKey: .sub)) ?? ""
        kind = (try? c.decodeIfPresent(String.self, forKey: .kind)) ?? ""
        balls = Swift.max(1, ((try? c.decodeIfPresent(Int.self, forKey: .balls)) ?? nil) ?? 1)
        done = ((try? c.decodeIfPresent(Bool.self, forKey: .done)) ?? nil) ?? false
        skip = ((try? c.decodeIfPresent(Bool.self, forKey: .skip)) ?? nil) ?? false
        boxes = ((try? c.decodeIfPresent([SgtBox].self, forKey: .boxes)) ?? nil) ?? []
        dirs = ((try? c.decodeIfPresent([SgtBox].self, forKey: .dirs)) ?? nil) ?? []
        max = ((try? c.decodeIfPresent(Int.self, forKey: .max)) ?? nil) ?? 40
        count = (try? c.decodeIfPresent(String.self, forKey: .count)) ?? ""
    }
}

struct SgtInfo: Codable, Equatable {
    var id: String
    var u: Double = 0
    var total: Int = 0
    var entered: Int = 0
    var steps: [SgtStep] = []
    private enum CodingKeys: String, CodingKey { case id, u, total, entered, steps }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        u = ((try? c.decodeIfPresent(Double.self, forKey: .u)) ?? nil) ?? 0
        total = ((try? c.decodeIfPresent(Int.self, forKey: .total)) ?? nil) ?? 0
        entered = ((try? c.decodeIfPresent(Int.self, forKey: .entered)) ?? nil) ?? 0
        steps = ((try? c.decodeIfPresent([SgtStep].self, forKey: .steps)) ?? nil) ?? []
    }
}

/// What a step sends back: tally { c } · made { made, miss } · count { n } · feet { ft, dir } or { res }.
struct SgtVal: Codable, Equatable {
    var c: [String: Int]? = nil
    var made: Bool? = nil
    var miss: String? = nil
    var n: Int? = nil
    var ft: Double? = nil
    var dir: String? = nil
    var res: String? = nil
}

/// v281: what the phone sends for practice – today's assigned drills and the whole library, each at the golfer's level.
/// Read field by field, so a missing or odd value never stops the round picture from being read.
struct PracticeInfo: Codable, Equatable {
    var day: String = ""
    var player: String = ""
    var today: [PracticeToday] = []
    var drills: [DrillInfo] = []
    var session: PracticeSession? = nil   // v281: the session started on the phone (Start a session), nil = none

    init(day: String = "", player: String = "", today: [PracticeToday] = [], drills: [DrillInfo] = [], session: PracticeSession? = nil) {
        self.day = day; self.player = player; self.today = today; self.drills = drills; self.session = session
    }
    private enum CodingKeys: String, CodingKey { case day, player, today, drills, session }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        day = (try? c.decodeIfPresent(String.self, forKey: .day)) ?? ""
        player = (try? c.decodeIfPresent(String.self, forKey: .player)) ?? ""
        today = ((try? c.decodeIfPresent([PracticeToday].self, forKey: .today)) ?? nil) ?? []
        drills = ((try? c.decodeIfPresent([DrillInfo].self, forKey: .drills)) ?? nil) ?? []
        session = (try? c.decodeIfPresent(PracticeSession.self, forKey: .session)) ?? nil
    }
    func drill(_ id: String) -> DrillInfo? { drills.first { $0.id == id } }
    /// The groups in the phone's order (Putting, Lag putting, Speed control, Short chips, Long chips, Flop shots, Bunker).
    var groups: [String] {
        var out: [String] = []
        for d in drills where !out.contains(d.cat) { out.append(d.cat) }
        return out
    }
}

/// v281: a session started on the phone – from the plan or built by hand – run in order on the watch.
struct PracticeSession: Codable, Equatable {
    var id: String
    var day: String = ""
    var kind: String = "plan"      // plan | custom
    var items: [SessionItem] = []

    init(id: String, day: String = "", kind: String = "plan", items: [SessionItem] = []) { self.id = id; self.day = day; self.kind = kind; self.items = items }
    private enum CodingKeys: String, CodingKey { case id, day, kind, items }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        day = (try? c.decodeIfPresent(String.self, forKey: .day)) ?? ""
        kind = (try? c.decodeIfPresent(String.self, forKey: .kind)) ?? "plan"
        items = ((try? c.decodeIfPresent([SessionItem].self, forKey: .items)) ?? nil) ?? []
    }
}

/// One step of a session: a drill (drill id + level) or, for full swing, an area with minutes only. done/score: what the phone has logged.
struct SessionItem: Codable, Equatable, Hashable, Identifiable {
    var si: Int
    var k: String = ""        // the area (spoke): lag, short, chip, bunker, wedges, irons, drive
    var area: String = ""     // "Lag putts"
    var focus: String = ""
    var drill: String = ""    // "" = no drill (minutes only)
    var lv: Int = 0
    var min: Int = 15
    var done: Bool = false
    var score: Int? = nil
    var id: Int { si }

    init(si: Int, k: String = "", area: String = "", focus: String = "", drill: String = "", lv: Int = 0, min: Int = 15, done: Bool = false, score: Int? = nil) {
        self.si = si; self.k = k; self.area = area; self.focus = focus; self.drill = drill; self.lv = lv; self.min = min; self.done = done; self.score = score
    }
    private enum CodingKeys: String, CodingKey { case si, k, area, focus, drill, lv, min, done, score }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        si = try c.decode(Int.self, forKey: .si)
        k = (try? c.decodeIfPresent(String.self, forKey: .k)) ?? ""
        area = (try? c.decodeIfPresent(String.self, forKey: .area)) ?? ""
        focus = (try? c.decodeIfPresent(String.self, forKey: .focus)) ?? ""
        drill = (try? c.decodeIfPresent(String.self, forKey: .drill)) ?? ""
        lv = ((try? c.decodeIfPresent(Int.self, forKey: .lv)) ?? nil) ?? 0
        min = ((try? c.decodeIfPresent(Int.self, forKey: .min)) ?? nil) ?? 15
        done = (try? c.decodeIfPresent(Bool.self, forKey: .done)) ?? false
        score = (try? c.decodeIfPresent(Int.self, forKey: .score)) ?? nil
    }
}

/// One item of today's plan: the drill assigned to an area ("Lag putts").
struct PracticeToday: Codable, Equatable, Hashable {
    var id: String
    var area: String = ""
}

/// One drill. goals / sets: the goal and the setup for Easy, Medium, Hard. lv: the golfer's level now (1–3).
struct DrillInfo: Codable, Equatable, Hashable, Identifiable {
    var id: String
    var name: String = ""
    var cat: String = ""
    var of: Int = 10
    var unit: String = ""
    var min: Int = 15
    var lv: Int = 1
    var goals: [Int] = []
    var sets: [String] = []
    var setup: String = ""
    var how: String = ""

    init(id: String, name: String = "", cat: String = "", of: Int = 10, unit: String = "", min: Int = 15, lv: Int = 1,
         goals: [Int] = [], sets: [String] = [], setup: String = "", how: String = "") {
        self.id = id; self.name = name; self.cat = cat; self.of = of; self.unit = unit; self.min = min; self.lv = lv
        self.goals = goals; self.sets = sets; self.setup = setup; self.how = how
    }
    private enum CodingKeys: String, CodingKey { case id, name, cat, of, unit, min, lv, goals, sets, setup, how }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        name = (try? c.decodeIfPresent(String.self, forKey: .name)) ?? ""
        cat = (try? c.decodeIfPresent(String.self, forKey: .cat)) ?? ""
        of = max(1, ((try? c.decodeIfPresent(Int.self, forKey: .of)) ?? nil) ?? 10)
        unit = (try? c.decodeIfPresent(String.self, forKey: .unit)) ?? ""
        min = ((try? c.decodeIfPresent(Int.self, forKey: .min)) ?? nil) ?? 15
        lv = Swift.max(1, Swift.min(3, ((try? c.decodeIfPresent(Int.self, forKey: .lv)) ?? nil) ?? 1))
        goals = ((try? c.decodeIfPresent([Int].self, forKey: .goals)) ?? nil) ?? []
        sets = ((try? c.decodeIfPresent([String].self, forKey: .sets)) ?? nil) ?? []
        setup = (try? c.decodeIfPresent(String.self, forKey: .setup)) ?? ""
        how = (try? c.decodeIfPresent(String.self, forKey: .how)) ?? ""
    }
    static let levelNames = ["Easy", "Medium", "Hard"]
    func goal(_ level: Int) -> Int { goals.indices.contains(level - 1) ? goals[level - 1] : (goals.last ?? of) }
    func setupFor(_ level: Int) -> String { sets.indices.contains(level - 1) ? sets[level - 1] : "" }
}

/// v253: one club from My Bag, as the phone sends it.
struct ClubInfo: Codable, Equatable, Hashable {
    var c: String
    var y: Int? = nil
}

/// One thing the watch did. Applied to the round by the phone (native/watch-core.js) and, while waiting, on the watch too (Rules.swift).
struct WatchEvent: Codable, Equatable, Identifiable {
    var id: String
    var seq: Int
    var t: Double
    var roundId: String
    var type: String        // shot | setdist | undo | delete | insert | end (information only: the golfer ended the round on the watch)
    var hole: Int
    var k: Int? = nil
    var fin: String? = nil  // fairway rough deep bunker green trees hazard ob unp lost in
    var dir: String? = nil
    var dist: Int? = nil
    var hz: String? = nil   // drop | retee | play
    var drop: String? = nil
    var edit: Bool? = nil
    var pin: String? = nil  // v233: shot only – the pin position picked on the way to the green (set when the hole has none)
    var club: String? = nil // v253: shot only – the club of stroke k (nil = not changed, "" = cleared)
    var rd: String? = nil   // v289: shot only – the read of putt k ("up-l" … "down-r"), nil = not asked / skipped
    // v281: type "drill" (no round: roundId "", hole 0) – a practice drill scored on the watch, logged by the phone
    var drill: String? = nil
    var lv: Int? = nil
    var score: Int? = nil
    var min: Int? = nil
    var day: String? = nil  // the watch's local day, YYYY-MM-DD
    var sess: String? = nil // v281: part of the session in progress: its id …
    var si: Int? = nil      // … and the item's place in it
    var area: String? = nil // v281: a session item with no drill – its area (spoke); minutes only
    // v312: type "ptimer" (pt = the whole timer as JSON) and type "sgt" (test id, step n and its value, or skip = a station id)
    var pt: String? = nil
    var test: String? = nil
    var step: Int? = nil
    var val: SgtVal? = nil
    var skip: String? = nil
    // v326: putting tempo (beta). shot: the putt's stroke as JSON ({b, f, r, sz, src, n}); type "tempo": a trainer session as JSON
    var tp: String? = nil
    var tap: Bool? = nil    // v377: shot "in" only – entered with Tap-in (1 ft): the phone leaves it off the speed chart
}

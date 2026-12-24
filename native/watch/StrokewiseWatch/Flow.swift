// StrokeWise watch – navigation and the draft of the shot being logged.
import SwiftUI

/// A shot being logged or edited, built up screen by screen: lie → direction → (hazard choice) → distance → confirm.
struct ShotDraft: Hashable {
    var hole: Int
    var k: Int                    // the stroke just hit (its row)
    var edit = false              // editing an earlier shot (allowed on finished holes)
    var base = 0                  // how many screens deep the flow started: Save / Edit return there
    var fin = ""                  // fairway rough deep bunker green trees hazard ob unp lost in
    var dir: String? = nil        // nil = not asked yet / skipped
    var hz: String? = nil         // drop | retee | play
    var dist: Int? = nil
    var mode = "next"             // next: distance after the shot · in: distance of the stroke that went in · set: a row's own distance
    var pin: String? = nil        // v233: picked on "Where's the pin?" (approach onto the green)
    var club: String? = nil       // v253: the club of this stroke (nil = leave it, "" = no club)
    var rd: String? = nil         // v289: the read of this putt – "up" after the slope, "up-l" after the break (nil = skipped)
    var tp: String? = nil         // v326: the putt's tempo (JSON), taken when its finish is tapped – sent with the shot, never shown
    // v360 (Scott): a putt in the phone's order – distance, then the read, then "Putt" (the stroke is caught), then where it finished, then Save.
    var pre = false               // in the steps before the putt (distance → read → Putt)
    var asked = false             // the read was asked before the putt (not again after the finish)
    var noTp = false              // Skip on the Putt screen, or nothing caught: no tempo for this putt
    var tapIn = false             // v377: missed, and the next putt is a tap-in – after the direction it is added (1 ft) and holed
}

/// v289 (Scott): the read of a putt, asked as two quick questions after the result is tapped – Uphill / Flat / Downhill, then the break.
/// Same rule as the phone's read pad: a putt from the green that is the first putt, or any putt over 3 ft. Skip leaves it blank.
enum ReadAsk {
    static func wanted(_ d: ShotDraft, _ store: WatchStore) -> Bool {
        guard d.mode != "set", d.rd == nil else { return false }
        let rows = store.model.hole(d.hole).rows
        guard d.k >= 1, d.k < rows.count, Rules.lieOf(rows, d.k) == "green" else { return false }
        let first = Rules.lieOf(rows, d.k - 1) != "green"
        return first || (Rules.distOf(rows, d.k) ?? 0) > 3
    }
    /// The read already on the row (shown lit when a putt is edited).
    static func current(_ d: ShotDraft, _ store: WatchStore) -> String { store.model.hole(d.hole).rows[safe: d.k]?.rd ?? "" }
}

/// v233 (Scott): an approach that finishes on the green asks for the pin position once per hole (Skip remembers the hole).
enum PinAsk {
    static let grid: [[String]] = [["backleft", "backcenter", "backright"], ["midleft", "center", "midright"], ["frontleft", "frontcenter", "frontright"]]
    static var skipped: Set<String> = []
    static func key(_ store: WatchStore, _ hole: Int) -> String { store.model.roundId + ":" + String(hole) }
    static func wanted(_ d: ShotDraft, _ store: WatchStore) -> Bool {
        guard d.fin == "green", !d.edit else { return false }
        let h = store.model.hole(d.hole)
        if !h.pin.isEmpty || skipped.contains(key(store, d.hole)) { return false }
        return (h.rows[safe: d.k]?.loc ?? "") != "green"     // a putt that stays on the green doesn't ask
    }
}

/// v253 (Scott): the club chip on the hole screen. Pre-picked (Driver off the tee on a par 4/5, else the nearest carry in My Bag);
/// a club tapped on the list is kept for that stroke until the shot is sent.
enum ClubPick {
    static func key(_ store: WatchStore, _ hole: Int, _ k: Int) -> String { store.model.roundId + ":" + String(hole) + ":" + String(k) }
    /// The club to show and send for stroke k, or nil when there is none to offer (on the green, or no bag and nothing picked).
    static func current(_ store: WatchStore, hole: Int, k: Int) -> String? {
        let h = store.model.hole(hole)
        guard let row = h.rows[safe: k] else { return nil }
        if Rules.lieOf(h.rows, k) == "green" { return nil }
        if let p = store.clubPicks[key(store, hole, k)] { return p }
        if !row.club.isEmpty { return row.club }
        return Rules.suggestClub(store.state?.clubs ?? [], rows: h.rows, k: k, par: h.par)
    }
}

enum Route: Hashable {
    case holes
    case holeEdit(Int)
    case shotEdit(hole: Int, k: Int)
    case lie(ShotDraft)
    case moreLies(ShotDraft)
    case pin(ShotDraft)
    case readSlope(ShotDraft)      // v289: the putt – Uphill / Flat / Downhill
    case readBreak(ShotDraft)      // v289: … then Breaks left / Straight / Breaks right
    case putt(ShotDraft)           // v360: "Putt" – waits for the stroke (Skip if it isn't caught), then where it finished
    case club(hole: Int, k: Int)   // v253: the club list (Digital Crown scrolls it)
    case direction(ShotDraft)
    case hazard(ShotDraft)
    case distance(ShotDraft)
    case confirm(ShotDraft)
    case undo
    case endRound
    case practice                       // v281: today's drills + the library
    case drillGroup(String)             // one group (e.g. "Lag putting")
    case drill(String)                  // a drill's setup and goal
    case drillScore(String, Int, Int)   // score it: drill id, level, session item (-1 = not part of a session)
    case session                        // v281: the session started on the phone
    case sessionItem(Int)               // one step of it
    case ptimer                         // v312: the practice timer (pick an area, then its clock)
    case ptFocus                        // v312: tick what you're working on
    case ptSwitch                       // v312: switch area
    case ptFinish                       // v312: save it to Practice
    case test                           // v312: the short game test, step by step
    case testProgress                   // v312: its stations as bars
    case tempo                          // v326: the haptic tempo trainer (Putting tempo beta)
}

final class Nav: ObservableObject {
    @Published var path: [Route] = []
    func push(_ r: Route) { path.append(r) }
    func home() { path.removeAll() }
    /// Back to the screen the flow started from.
    func pop(to base: Int) { if path.count > base { path.removeLast(path.count - base) } }
}

extension ShotDraft {
    /// The screen after the lie is picked.
    func afterLie() -> Route {
        if fin == "in" { var d = self; d.mode = "in"; return d.needsOwnDistance ? .distance(d) : .confirm(d) }
        return .direction(self)
    }
    func afterDirection() -> Route {
        switch fin {
        case "hazard": return .hazard(self)
        case "ob", "lost": return .confirm(self)
        case "green" where mode == "next" && !edit: return .confirm(self)   // v360: on the green the putt's distance is asked before the putt
        default: return .distance(self)
        }
    }
    func afterHazard() -> Route { hz == "retee" ? .confirm(self) : .distance(self) }
    /// "In the hole" needs the distance of that stroke only when the row has none yet.
    var needsOwnDistance: Bool { dist == nil && WatchStore.shared.model.hole(hole).rows[safe: k]?.dist == nil }
}

extension ShotDraft {
    /// v360: the steps before putt k – its distance first (filled in when it has one).
    static func puttStart(hole: Int, k: Int, base: Int) -> ShotDraft {
        var p = ShotDraft(hole: hole, k: k, edit: false, base: base)
        p.mode = "set"; p.pre = true
        return p
    }
}

extension Array {
    subscript(safe i: Int) -> Element? { i >= 0 && i < count ? self[i] : nil }
}

extension ShotDraft {
    /// The event this draft turns into.
    func makeEvent(_ store: WatchStore) -> WatchEvent {
        if mode == "set" { return store.makeEvent("setdist", hole: hole, k: k, dist: dist, edit: edit) }
        return store.makeEvent("shot", hole: hole, k: k, fin: fin, dir: dir, dist: dist, hz: hz, edit: edit, pin: pin, club: club,
                               rd: rd.flatMap { Rules.validRead($0) ? $0 : nil }, tp: tp)
    }
}

/// A lie was tapped (on the hole screen, More lies, or while editing a shot).
func pickLie(_ fin: String, draft: ShotDraft, store: WatchStore, nav: Nav) {
    var d = draft
    d.fin = fin
    d.rd = nil
    // v326: a putt's finish tapped – the last real stroke since the ball got to the green (practice strokes and walking are left out)
    if !d.edit, !d.asked, d.tp == nil, !d.noTp, store.tempoRoundOn, Rules.lieOf(store.model.hole(d.hole).rows, d.k) == "green" { d.tp = TempoEngine.shared.takePutt() }
    if !d.asked && ReadAsk.wanted(d, store) {   // v360: a putt started with "Putt" had its read before the stroke
        nav.push(.readSlope(d))            // v289: a putt – the read first (two taps or Skip), then on as usual
    } else {
        afterRead(d, store: store, nav: nav)
    }
}

/// After the lie (and the putt's read, when asked): holed in one tap, the pin, or the next screen.
func afterRead(_ d: ShotDraft, store: WatchStore, nav: Nav) {
    if d.pre {   // v360: the read before the putt is in → "Putt" (or straight to the finish with stroke dynamics off)
        var x = d; x.pre = false; x.asked = true
        nav.push(store.tempoRoundOn ? .putt(x) : .lie(x))
        return
    }
    let fin = d.fin
    if fin == "in" && !d.edit && !d.needsOwnDistance {
        store.send(d.makeEvent(store))     // one tap: holed out
        nav.home()
    } else if !d.tapIn && PinAsk.wanted(d, store) {
        nav.push(.pin(d))                  // v233: onto the green with no pin yet → one tap on the 3×3, then on as usual
    } else {
        nav.push(d.afterLie())
    }
}

// StrokeWise watch – the shot flow after the lie is picked: More lies → Direction → (hazard choice) → Digital Crown distance → Confirm.
import SwiftUI
import WatchKit

/// The lie picker as its own screen (used when editing or adding a shot on an earlier hole).
struct LieScreen: View {
    let draft: ShotDraft
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 6) {
                Text("Shot \(draft.k + 1)").font(.footnote).foregroundColor(.secondary)
                Text("Where did it finish?").font(.headline)
                LieGrid(draft: draft)
            }.padding(.horizontal, 4)
        }
        .navigationTitle("Hole \(draft.hole + 1)")
    }
}

struct MoreLiesScreen: View {
    let draft: ShotDraft
    @EnvironmentObject var store: WatchStore
    @EnvironmentObject var nav: Nav
    var body: some View {
        ScrollView {
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 6), GridItem(.flexible(), spacing: 6)], spacing: 6) {
                tile("Deep rough", "deep")
                tile("Trees", "trees")
                tile("Hazard +1", "hazard")
                tile("OB +1", "ob")
                tile("Unplayable +1", "unp")
                tile("Lost ball +1", "lost")
            }.padding(.horizontal, 4)
        }
        .navigationTitle("More lies")
    }
    private func tile(_ title: String, _ fin: String) -> some View {
        Button(title) { pickLie(fin, draft: draft, store: store, nav: nav) }.buttonStyle(TileStyle(small: true))
    }
}

/// v233 (Scott): "Where's the pin?" – a 3×3 green, back at the top. One tap and on to Direction; Skip leaves it for that hole.
struct PinScreen: View {
    let draft: ShotDraft
    @EnvironmentObject var store: WatchStore
    @EnvironmentObject var nav: Nav
    var body: some View {
        ScrollView {
            VStack(spacing: 4) {
                Text("Where's the pin?").font(.headline)
                Text("BACK").font(.system(size: 9, weight: .semibold)).foregroundColor(.secondary)
                ForEach(0..<3, id: \.self) { r in
                    HStack(spacing: 4) {
                        ForEach(0..<3, id: \.self) { c in cell(PinAsk.grid[r][c]) }
                    }
                }
                Text("FRONT").font(.system(size: 9, weight: .semibold)).foregroundColor(.secondary)
                Button("Skip") { choose(nil) }.buttonStyle(TileStyle(small: true))
            }.padding(.horizontal, 4)
        }
        .navigationTitle("Hole \(draft.hole + 1)")
    }
    private func cell(_ p: String) -> some View {
        Button { choose(p) } label: {
            Image(systemName: "flag.fill").foregroundColor(Theme.greenBright).frame(maxWidth: .infinity, minHeight: 34)
        }
        .buttonStyle(TileStyle(small: true))
    }
    private func choose(_ p: String?) {
        var x = draft
        x.pin = p
        if p == nil { PinAsk.skipped.insert(PinAsk.key(store, draft.hole)) }
        nav.push(x.afterLie())
    }
}

/// v289 (Scott): the read of a putt, step 1 – Uphill / Flat / Downhill (top to bottom), one tap. Skip leaves the read blank.
/// Asked after the result of the putt is tapped (Green, In the hole…), only for the first putt or a putt over 3 ft – like the phone.
struct ReadSlopeScreen: View {
    let draft: ShotDraft
    @EnvironmentObject var store: WatchStore
    @EnvironmentObject var nav: Nav
    var body: some View {
        let cur = ReadAsk.current(draft, store).split(separator: "-").first.map(String.init) ?? ""
        ScrollView {
            VStack(spacing: 5) {
                Text("THE PUTT").font(.system(size: 9, weight: .bold)).foregroundColor(Theme.greenBright)
                Text("Up, flat or down?").font(.headline)
                choice("Uphill", "up", "arrow.up.right", cur)
                choice("Flat", "flat", "arrow.right", cur)
                choice("Downhill", "down", "arrow.down.right", cur)
                Button("Skip") { var x = draft; x.rd = nil; afterRead(x, store: store, nav: nav) }
                    .buttonStyle(TileStyle(small: true)).foregroundColor(.secondary)
            }.padding(.horizontal, 4)
        }
        .navigationTitle("Shot \(draft.k + 1)")
    }
    private func choice(_ title: String, _ v: String, _ icon: String, _ cur: String) -> some View {
        Button { var x = draft; x.rd = v; nav.push(.readBreak(x)) } label: {
            HStack(spacing: 8) {
                Image(systemName: icon).font(.system(size: 15, weight: .bold)).frame(width: 22)
                Text(title)
                Spacer(minLength: 0)
            }.padding(.horizontal, 10)
        }
        .buttonStyle(TileStyle(fill: v == cur ? Theme.green : Theme.tile))
        .accessibilityLabel(title)
    }
}

/// v289: step 2 – which way it breaks. Three tiles side by side, laid out as you look at the putt: left, straight, right.
struct ReadBreakScreen: View {
    let draft: ShotDraft
    @EnvironmentObject var store: WatchStore
    @EnvironmentObject var nav: Nav
    private var slope: String { draft.rd ?? "" }
    var body: some View {
        let old = ReadAsk.current(draft, store)
        let cur = old.hasPrefix(slope + "-") ? String(old.dropFirst(slope.count + 1)) : ""
        VStack(spacing: 6) {
            Text(Labels.slope(slope).uppercased()).font(.system(size: 9, weight: .bold)).foregroundColor(Theme.greenBright)
            Text("Which way does it break?").font(.headline).multilineTextAlignment(.center).minimumScaleFactor(0.8)
            HStack(spacing: 4) {
                tile("Left", "l", cur)
                tile("Straight", "s", cur)
                tile("Right", "r", cur)
            }
        }
        .padding(.horizontal, 4)
        .navigationTitle("Shot \(draft.k + 1)")
    }
    private func tile(_ title: String, _ b: String, _ cur: String) -> some View {
        Button { var x = draft; x.rd = slope + "-" + b; afterRead(x, store: store, nav: nav) } label: {
            VStack(spacing: 4) {
                BreakIcon(dir: b).stroke(Color.white, style: StrokeStyle(lineWidth: 2.4, lineCap: .round, lineJoin: .round))
                    .frame(width: 26, height: 26)
                Text(title).font(.system(size: 12, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.7)
            }.frame(maxWidth: .infinity, minHeight: 74)
        }
        .buttonStyle(TileStyle(fill: b == cur ? Theme.green : Theme.tile, small: true))
        .accessibilityLabel(b == "s" ? "Straight" : "Breaks " + title.lowercased())
    }
}

/// The phone's read-pad arrows (24×24): a putt curving left, straight up, or curving right.
struct BreakIcon: Shape {
    let dir: String
    func path(in rect: CGRect) -> Path {
        let s = min(rect.width, rect.height) / 24
        func pt(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: rect.minX + x * s, y: rect.minY + y * s) }
        var p = Path()
        switch dir {
        case "l":
            p.move(to: pt(16, 19)); p.addCurve(to: pt(6, 6), control1: pt(16, 12), control2: pt(13, 8))
            p.move(to: pt(6, 6)); p.addLine(to: pt(7.5, 10)); p.move(to: pt(6, 6)); p.addLine(to: pt(10, 5.5))
        case "r":
            p.move(to: pt(8, 19)); p.addCurve(to: pt(18, 6), control1: pt(8, 12), control2: pt(11, 8))
            p.move(to: pt(18, 6)); p.addLine(to: pt(16.5, 10)); p.move(to: pt(18, 6)); p.addLine(to: pt(14, 5.5))
        default:
            p.move(to: pt(12, 19)); p.addLine(to: pt(12, 5))
            p.move(to: pt(12, 5)); p.addLine(to: pt(9, 8)); p.move(to: pt(12, 5)); p.addLine(to: pt(15, 8))
        }
        return p
    }
}

/// v253: pick the club for stroke k – the bag from the phone, longest first, carry beside each; the Crown scrolls, one tap picks.
struct ClubScreen: View {
    let hole: Int
    let k: Int
    @EnvironmentObject var store: WatchStore
    @EnvironmentObject var nav: Nav
    /// v289: the bag plus a Putter (putting from off the green). Built here, not in `body`: a statement like append() inside a
    /// SwiftUI body is read as a view and fails to compile ("type '()' cannot conform to 'View'").
    private var clubs: [ClubInfo] {
        var list = store.state?.clubs ?? []
        if !list.contains(where: { $0.c.lowercased() == "putter" }) { list.append(ClubInfo(c: "Putter")) }
        return list
    }
    var body: some View {
        let cur = ClubPick.current(store, hole: hole, k: k)
        ScrollViewReader { sv in
            List {
                ForEach(clubs, id: \.c) { cl in
                    Button { pick(cl.c) } label: {
                        HStack {
                            Text(Labels.club(cl.c)).font(.system(size: 17, weight: cl.c == cur ? .bold : .regular))
                            Spacer()
                            if let y = cl.y { Text("\(y)").font(.footnote).foregroundColor(.secondary) }
                            if cl.c == cur { Image(systemName: "checkmark").foregroundColor(Theme.greenBright) }
                        }
                    }.id(cl.c)
                }
                Button { pick("") } label: { Text("No club").foregroundColor(.secondary) }
            }
            .onAppear { if let c = cur, !c.isEmpty { sv.scrollTo(c, anchor: .center) } }
        }
        .navigationTitle("Club")
    }
    private func pick(_ c: String) {
        store.clubPicks[ClubPick.key(store, hole, k)] = c
        if !nav.path.isEmpty { nav.path.removeLast() }
    }
}

struct DirectionScreen: View {
    let draft: ShotDraft
    @EnvironmentObject var nav: Nav
    private var needsSide: Bool { draft.fin == "ob" || draft.fin == "lost" }   // OB / lost ball: a side is required (not short or long)
    private var noLong: Bool { Rules.noLong(draft.fin) }   // v235: Long = past the green, so it is off on the fairway
    private let grid: [[String]] = [["longleft", "long", "longright"], ["left", "", "right"], ["shortleft", "short", "shortright"]]

    var body: some View {
        ScrollView {
            VStack(spacing: 6) {
                Text(needsSide ? "Which side?" : "Direction").font(.headline)
                Text(needsSide ? "Out of bounds needs a side." : "Where it finished vs the target. Short is toward you.")
                    .font(.system(size: 10)).foregroundColor(.secondary).multilineTextAlignment(.center)
                if noLong {
                    Text("Long is off on the fairway.")
                        .font(.system(size: 10)).foregroundColor(.secondary).multilineTextAlignment(.center)
                }
                ForEach(0..<3, id: \.self) { r in
                    HStack(spacing: 4) {
                        ForEach(0..<3, id: \.self) { c in cell(grid[r][c]) }
                    }
                }
                if !needsSide {
                    Button("Skip direction") { choose("") }.buttonStyle(TileStyle(small: true))
                }
            }.padding(.horizontal, 4)
        }
        .navigationTitle("Shot \(draft.k + 1)")
    }

    @ViewBuilder private func cell(_ d: String) -> some View {
        if d.isEmpty {
            Image(systemName: "flag.fill").foregroundColor(Theme.greenBright)
                .frame(maxWidth: .infinity, minHeight: 38)
                .background(RoundedRectangle(cornerRadius: 10).fill(Theme.green.opacity(0.35)))
        } else {
            let blocked = (needsSide && (d == "short" || d == "long")) || (noLong && Rules.isLong(d))
            Button { choose(d) } label: { Image(systemName: symbol(d)).frame(maxWidth: .infinity, minHeight: 38) }
                .buttonStyle(TileStyle(small: true))
                .disabled(blocked)
                .opacity(blocked ? 0.3 : 1)
        }
    }
    private func symbol(_ d: String) -> String {
        switch d {
        case "longleft": return "arrow.up.left"
        case "long": return "arrow.up"
        case "longright": return "arrow.up.right"
        case "left": return "arrow.left"
        case "right": return "arrow.right"
        case "shortleft": return "arrow.down.left"
        case "short": return "arrow.down"
        default: return "arrow.down.right"
        }
    }
    private func choose(_ d: String) {
        var x = draft
        x.dir = d          // "" = skipped
        nav.push(x.afterDirection())
    }
}

struct HazardScreen: View {
    let draft: ShotDraft
    @EnvironmentObject var nav: Nav
    var body: some View {
        ScrollView {
            VStack(spacing: 6) {
                Text("Hazard").font(.headline)
                Text("What happened next?").font(.system(size: 10)).foregroundColor(.secondary)
                choice("Drop  +1", "drop")
                choice("Re-tee  +1", "retee")
                choice("Played it", "play")
            }.padding(.horizontal, 4)
        }
        .navigationTitle("Shot \(draft.k + 1)")
    }
    private func choice(_ title: String, _ hz: String) -> some View {
        Button(title) { var x = draft; x.hz = hz; nav.push(x.afterHazard()) }.buttonStyle(TileStyle())
    }
}

/// Digital Crown distance: yards, or feet on the green.
struct DistanceScreen: View {
    let draft: ShotDraft
    @EnvironmentObject var store: WatchStore
    @EnvironmentObject var nav: Nav
    @State private var value: Double = 0
    @State private var ready = false

    private var rows: [Row] { store.model.hole(draft.hole).rows }
    private var unit: String {
        if draft.mode == "next" { return draft.fin == "green" ? "ft" : "yd" }
        return rows.isEmpty ? "yd" : Rules.unit(rows, min(draft.k, rows.count - 1))
    }
    private var title: String {
        switch draft.mode {
        case "in": return "How far was shot \(draft.k + 1)?"
        case "set": return draft.pre ? "Putt · how far?" : draft.k == 0 ? "Tee distance" : "Shot \(draft.k + 1) distance"   // v360
        default: return "To the pin"
        }
    }
    /// The carry (My Bag, as the phone sends it) of the club this stroke was hit with: the one picked on the watch, else the row's own.
    private var carry: Int? {
        let c = (draft.club ?? rows[safe: draft.k]?.club ?? "").lowercased()
        guard !c.isEmpty else { return nil }
        return store.state?.clubs?.first(where: { $0.c.lowercased() == c })?.y
    }
    private var initial: Int {
        if let d = draft.dist { return d }
        if draft.mode == "next" {
            if draft.edit, let n = rows[safe: draft.k + 1]?.dist, rows[safe: draft.k + 1]?.loc != "ob" { return n }
            let from = rows.isEmpty ? nil : Rules.distOf(rows, draft.k)
            // v289 (Scott): start from what's left after the club's carry (330 yd, Driver 250 → 80), not a fixed 150 / 100 / 30
            if unit == "yd", let left = Rules.predictLeft(from: from, carry: carry) { return left }
            return Labels.defaultDistance(unit: unit, from: from)
        }
        return rows[safe: draft.k]?.dist ?? Labels.defaultDistance(unit: unit, from: nil)
    }

    var body: some View {
        VStack(spacing: 4) {
            Text(title).font(.footnote.weight(.semibold))
            if draft.mode == "next" {
                Text("\(Labels.lie(draft.fin)) · after shot \(draft.k + 1)").font(.system(size: 10)).foregroundColor(.secondary)
            }
            HStack(alignment: .lastTextBaseline, spacing: 2) {
                Text("\(Int(value))").font(.system(size: 46, weight: .bold, design: .rounded)).foregroundColor(.white)
                Text(unit).font(.footnote).foregroundColor(.secondary)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 4)
            .background(RoundedRectangle(cornerRadius: 12).fill(Theme.green.opacity(0.35)))
            HStack(spacing: 6) {
                Button("−10") { value = max(1, value - 10) }.buttonStyle(TileStyle(small: true))
                if tapOk { Button("Tap-in") { tapIn() }.buttonStyle(TileStyle(fill: Theme.green, small: true)) }   // v377
                Button("+10") { value = min(999, value + 10) }.buttonStyle(TileStyle(small: true))
            }
            Text("Turn the Digital Crown").font(.system(size: 9)).foregroundColor(.secondary)
            BigButton(title: "Set \(Int(value)) \(unit)") { set() }
        }
        .padding(.horizontal, 4)
        .focusable()
        .digitalCrownRotation($value, from: 1, through: 999, by: 1, sensitivity: .medium, isContinuous: false, isHapticFeedbackEnabled: true)
        .onAppear { if !ready { value = Double(initial); ready = true } }
        .navigationTitle("Shot \(draft.k + 1)")
    }

    /// v377 (Scott): Tap-in – only when the watch asks how far the next putt is, never when an earlier shot is edited.
    private var tapOk: Bool { draft.mode == "set" && draft.pre && !draft.edit && unit == "ft" && draft.k == rows.count - 1 }
    /// 1 ft, holed: the ordinary distance and "in the hole" events. No read, no Putt screen.
    private func tapIn() {
        store.send(store.makeEvent("setdist", hole: draft.hole, k: draft.k, dist: 1))
        var holed = store.makeEvent("shot", hole: draft.hole, k: draft.k, fin: "in")
        holed.tap = true
        store.send(holed)
        nav.home()
    }

    private func set() {
        var x = draft
        x.dist = Int(value)
        if x.mode == "set" && x.pre {   // v360: the putt's distance → its read → "Putt"
            store.send(x.makeEvent(store))
            var p = x; p.mode = "next"; p.dist = nil
            if ReadAsk.wanted(p, store) { nav.push(.readSlope(p)) } else { afterRead(p, store: store, nav: nav) }
        } else if x.mode == "set" {
            store.send(x.makeEvent(store))
            nav.pop(to: x.base)
        } else {
            nav.push(.confirm(x))
        }
    }
}

/// "Save this shot?" – a one-screen recap, then Save or Edit.
struct ConfirmScreen: View {
    let draft: ShotDraft
    @EnvironmentObject var store: WatchStore
    @EnvironmentObject var nav: Nav

    var body: some View {
        let rows = store.model.hole(draft.hole).rows
        let k = min(draft.k, max(0, rows.count - 1))
        let fromDist = rows.isEmpty ? nil : Rules.distOf(rows, k)
        let fromUnit = rows.isEmpty ? "yd" : Rules.unit(rows, k)
        let nextUnit = draft.fin == "green" ? "ft" : "yd"
        let holed = draft.fin == "in"
        let later = max(0, rows.count - 1 - k)
        ScrollView {
            VStack(alignment: .leading, spacing: 6) {
                Text("Save this shot?").font(.headline)
                VStack(alignment: .leading, spacing: 3) {
                    confirmShotLabel(k, rows).font(.system(size: 9, weight: .bold))
                    Text("\(k == 0 ? "Tee" : Labels.lie(rows[safe: k]?.loc ?? "")) → \(Labels.lie(draft.fin))").font(.footnote.weight(.bold))
                    if let d = fromDist ?? draft.dist, holed { line("Holed from", "\(draft.dist ?? d) \(fromUnit)") }
                    else if let d = fromDist { line("From", "\(d) \(fromUnit)") }
                    if let rd = draft.rd, !Labels.read(rd).isEmpty { line("Read", Labels.read(rd)) }   // v289
                    if let dir = draft.dir, !dir.isEmpty { line("Direction", Labels.dir(dir)) }
                    if let hz = draft.hz { line("Hazard", hz == "drop" ? "Drop +1" : (hz == "retee" ? "Re-tee +1" : "Played it")) }
                    if draft.fin == "ob" || draft.fin == "lost" || draft.fin == "unp" { line("Penalty", "+1") }
                    if let d = draft.dist, !holed { line("Next to pin", "\(d) \(nextUnit)") }
                    if holed && draft.edit && later > 0 { Text("Shots after this one are removed.").font(.system(size: 10)).foregroundColor(Theme.amber) }
                }
                .padding(8)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(RoundedRectangle(cornerRadius: 10).fill(Theme.tile))
                BigButton(title: "Save shot") {
                    store.send(draft.makeEvent(store))
                    nav.pop(to: draft.base)
                    // v360 (Scott): on the green → straight on to the next putt: its distance, the read, then "Putt"
                    if !draft.edit && draft.fin == "green" { nav.push(.distance(ShotDraft.puttStart(hole: draft.hole, k: draft.k + 1, base: draft.base))) }
                }
                Button("Edit") { nav.pop(to: draft.base) }.buttonStyle(TileStyle(small: true))
            }.padding(.horizontal, 4)
        }
        .navigationTitle("Shot \(k + 1)")
    }
    private func confirmShotLabel(_ k: Int, _ rows: [Row]) -> Text {
        let shot = k + 1
        let playing = rows.isEmpty ? shot : Rules.playingAs(rows, k)
        let base = Text("SHOT \(shot)").foregroundColor(.secondary)
        guard playing != shot else { return base }
        return base + Text(" (\(playing))").foregroundColor(Theme.red)
    }
    private func line(_ a: String, _ b: String) -> some View {
        HStack { Text(a).font(.system(size: 11)).foregroundColor(.secondary); Spacer(); Text(b).font(.system(size: 11, weight: .semibold)) }
    }
}

/// "Undo last shot?" – asks first; Keep it is the safe default.
struct UndoScreen: View {
    @EnvironmentObject var store: WatchStore
    @EnvironmentObject var nav: Nav
    var body: some View {
        ScrollView {
            VStack(spacing: 6) {
                Text("Undo last shot?").font(.headline)
                if let t = store.undoTarget() {
                    Text(t.text).font(.footnote).multilineTextAlignment(.center)
                        .padding(8).frame(maxWidth: .infinity)
                        .background(RoundedRectangle(cornerRadius: 10).fill(Theme.tile))
                    BigButton(title: "Undo shot", fill: Theme.red) {
                        store.send(store.makeEvent("undo", hole: t.hole))
                        nav.home()
                    }
                } else {
                    Text("Nothing to undo.").font(.footnote).foregroundColor(.secondary)
                }
                Button("Keep it") { nav.home() }.buttonStyle(TileStyle(small: true))
            }.padding(.horizontal, 4)
        }
    }
}

/// End the round's Golf workout from the watch (it also ends by itself when all 18 holes are done, or the phone discards the round).
/// The round menu: End round (and Close) go through the one exit path, WatchStore.endRoundAndExit().
struct EndRoundScreen: View {
    @EnvironmentObject var store: WatchStore
    @EnvironmentObject var nav: Nav
    @EnvironmentObject var workout: WorkoutManager
    var body: some View {
        ScrollView {
            VStack(spacing: 6) {
                Text("End round?").font(.headline)
                Text(workout.running
                     ? "Stops the Golf workout and saves it to Health, then closes StrokeWise. Your shots stay saved."
                     : "Closes StrokeWise. Your shots stay saved.")
                    .font(.footnote).foregroundColor(.secondary).multilineTextAlignment(.center)
                BigButton(title: "End round", fill: Theme.red) { store.endRoundAndExit() }
                Button("Close") { store.endRoundAndExit() }.buttonStyle(TileStyle(small: true))
                Button("Cancel") { nav.home() }.buttonStyle(TileStyle(small: true))
            }.padding(.horizontal, 4)
        }
    }
}

/// Full-screen card shown while End round / Close runs: "Saving…", then "Round saved" for about 1.5 s.
struct ExitView: View {
    let phase: WatchStore.ExitPhase
    var body: some View {
        VStack(spacing: 6) {
            switch phase {
            case .ending:
                ProgressView()
                Text("Saving…").font(.headline)
            case .saved(let workout, let round):
                Image(systemName: "checkmark.circle.fill").font(.system(size: 34)).foregroundColor(Theme.greenBright)
                Text(round ? (workout ? "Round saved" : "Round ended") : "Closed").font(.headline)
                if workout { Text("Workout saved to Health").font(.footnote).foregroundColor(.secondary) }
                CrownLeaveHint()
            }
        }
        .padding(.horizontal, 6)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.black.ignoresSafeArea())
    }
}

/// v360 (Scott): "Putt" – after the putt's distance and read. The sensors have run since the ball got to the green; the first stroke from here
/// on (detection starts from the strike's jolt, so practice strokes in the air don't count) is this putt. "Putt caught", then where it
/// finished. Skip when it isn't caught. Only "caught" is shown in a round – no trace or ratio until after it (Rules of Golf 4.3a).
struct PuttScreen: View {
    let draft: ShotDraft
    @EnvironmentObject var store: WatchStore
    @EnvironmentObject var nav: Nav
    @ObservedObject private var eng = TempoEngine.shared
    @State private var since: Double = TempoEngine.now()
    @State private var caught = false
    @State private var moved = false

    var body: some View {
        VStack(spacing: 6) {
            if caught {
                Image(systemName: "checkmark.circle").font(.system(size: 40, weight: .semibold)).foregroundColor(Theme.greenBright)
                Text("Putt caught").font(.headline)
                Text("Tempo saved for after the round").font(.system(size: 10)).foregroundColor(.secondary).multilineTextAlignment(.center)
            } else {
                Text("Putt").font(.system(size: 40, weight: .heavy, design: .rounded)).foregroundColor(.white)
                Text(eng.sensorNote.isEmpty ? "Listening…" : eng.sensorNote).font(.system(size: 11)).foregroundColor(.secondary)
                    .multilineTextAlignment(.center).lineLimit(3).minimumScaleFactor(0.7)
                Spacer(minLength: 4)
                Button("Skip") { skip() }.buttonStyle(TileStyle(small: true))
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.horizontal, 4)
        .navigationTitle("Shot \(draft.k + 1)")
        .onAppear {
            guard !caught else { return }
            since = TempoEngine.now()
            TempoEngine.shared.armPutt()
            store.sendPuttState("listen", hole: draft.hole, k: draft.k)
        }
        .onReceive(eng.$lastStroke) { s in
            guard let s = s, !caught, !moved, s.hit > since else { return }
            got()
        }
    }

    private func got() {
        caught = true
        var x = draft
        x.tp = TempoEngine.shared.takePutt()
        if x.tp == nil { x.noTp = true }
        WKInterfaceDevice.current().play(.success)
        store.sendPuttState(x.tp == nil ? "skip" : "caught", hole: draft.hole, k: draft.k, stroke: x.tp)
        let here = Route.putt(draft)
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) {
            guard !moved, nav.path.last == here else { return }
            moved = true
            nav.push(.lie(x))
        }
    }

    private func skip() {
        moved = true
        var x = draft
        x.noTp = true
        store.sendPuttState("skip", hole: draft.hole, k: draft.k)
        nav.push(.lie(x))
    }
}

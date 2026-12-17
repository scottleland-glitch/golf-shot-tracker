// StrokeWise watch – v326 (Scott, watch-tempo branch): the haptic tempo trainer screens. Practice → Tempo trainer (beta), only when
// Putting tempo (beta) is on on the iPhone, and never during a round (Rules of Golf 4.3a – no tempo aids in a round).
import SwiftUI
import WatchKit

struct TempoScreen: View {
    @EnvironmentObject var store: WatchStore
    @ObservedObject var workout = WorkoutManager.shared   // v351: its message when it could not start
    @ObservedObject var tr = TempoTrainer.shared
    @ObservedObject var eng = TempoEngine.shared
    @Environment(\.scenePhase) private var scene   // v347: wrist up (active) / down – the card stays while you look and clears when you lower your wrist
    @State private var saved = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 6) {
                if store.roundOnWatch {
                    Text("Not during a round").font(.headline)
                    Text("Tempo help isn't allowed in a round (Rules of Golf 4.3). Your putts' tempo is still recorded for after the round.")
                        .font(.footnote).foregroundColor(.secondary)
                } else {
                    switch tr.phase {
                    case .setup: setup
                    case .pace: pacing
                    case .train, .fade: training
                    case .done: results
                    case .validate: validating
                    case .check: checking
                    }
                }
            }.padding(.horizontal, 4)
        }
        .navigationTitle("Tempo")
        .onAppear { store.tempoTrainer(true) }
        .onDisappear {
            // v356 (Scott: the Practice › Tempo bars never filled): leaving with the back arrow dropped the session – send it however Tempo is left
            if tr.phase == .check, !tr.grades.isEmpty, let j = tr.checkJSON() { store.logTempo(j); tr.stop() }
            store.tempoTrainer(false)
        }
        .onChange(of: scene) { p in tr.wrist(p == .active) }
    }

    private var setup: some View {
        VStack(alignment: .leading, spacing: 6) {
            // v344 (Scott): no buzzes to follow – too hard to time. Just putt, see each stroke over the 2:1 target, and adjust.
            Text("Tempo").font(.system(size: 17, weight: .semibold))
            // v349 (Scott): one choice before you start – your own stroke at 2:1, or a tour stroke
            HStack(spacing: 4) {
                Button("My stroke") { tr.tour = false }.buttonStyle(TileStyle(fill: tr.tour ? Theme.tile : Theme.green, small: true))
                Button("Tour stroke") { tr.tour = true }.buttonStyle(TileStyle(fill: tr.tour ? Theme.green : Theme.tile, small: true))
            }
            Text("Just putt. 2 taps: putt counted · 1 tap: ready for the next.").font(.footnote).foregroundColor(.secondary)
            Text("Result taps").font(.footnote).foregroundColor(.secondary)   // v340: stronger taps – tap one to feel it
            HStack(spacing: 4) {
                Button("Light") { tr.strength = 0; tr.tap(last: false) }
                    .buttonStyle(TileStyle(fill: tr.strength == 0 ? Theme.green : Theme.tile, small: true))
                Button("Strong") { tr.strength = 1; tr.tap(last: false) }
                    .buttonStyle(TileStyle(fill: tr.strength == 1 ? Theme.green : Theme.tile, small: true))
                Button("Max") { tr.strength = 2; tr.tap(last: false) }
                    .buttonStyle(TileStyle(fill: tr.strength == 2 ? Theme.green : Theme.tile, small: true))
            }
            BigButton(title: "Start") { saved = false; tr.beginCheck() }   // v344: Start = just putt (the follow-the-buzz trainer is gone)
            Button("Validate · no buzzes") { tr.beginValidate() }.buttonStyle(TileStyle(small: true))   // v327: compare with video / a sensor
        }
    }

    // v327: Validate – just putt; every stroke is kept with its time. Save sends the list to the phone (Settings › Beta).
    private var validating: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text("Validate").font(.system(size: 16, weight: .semibold))
            Text("Putt a ball: the watch listens for the strike. Pause a few seconds between putts.").font(.footnote).foregroundColor(.secondary)
            sensorLine
            Text("\(tr.vals.count)").font(.system(size: 30, weight: .semibold)).foregroundColor(Theme.greenBright)
                + Text(" strokes").font(.system(size: 15)).foregroundColor(Theme.dim)
            if let v = tr.vals.last {
                Text(String(format: "Last: %.2f s back · %.2f s · %.1f:1%@", v.s.back, v.s.fwd, v.s.ratio, v.s.src == "impact" ? " · strike" : "")).font(.system(size: 11)).foregroundColor(Theme.dim)
            }
            Text(eng.rates + (workout.running ? " · workout on" : " · workout off")).font(.system(size: 11)).foregroundColor(Theme.dim)   // v351: what the sensors deliver
            if !tr.lastMiss.isEmpty { Text("Last not counted: " + tr.lastMiss).font(.system(size: 11)).foregroundColor(Theme.dim) }   // v351
            if tr.validateSaved { Text("Sent to your phone ✓").font(.footnote).foregroundColor(Theme.greenBright) }
            else { BigButton(title: "Save") { if let j = tr.validateJSON() { store.logTempo(j); tr.validateSaved = true; tr.stop() } } }
            Button("Done") { tr.reset() }.buttonStyle(TileStyle(small: true))
        }
    }

    // v343 (Scott): Check – the card after each putt, then Ready with a dot per putt.
    private var checking: some View {
        VStack(alignment: .leading, spacing: 4) {
            if tr.cardUp, let c = tr.card {
                // v349 (Scott): a quick glance – the reason, the ratio and the stroke, nothing else. Lowering your wrist clears it (v347).
                Text(c.why).font(.system(size: 18, weight: .semibold)).foregroundColor(TempoCheck.color(c.grade)).lineLimit(1).minimumScaleFactor(0.7)
                Text(String(format: "%.1f", c.r)).font(.system(size: 46, weight: .semibold)).foregroundColor(TempoCheck.color(c.grade))
                    + Text(" : 1").font(.system(size: 17)).foregroundColor(Theme.dim)
                TempoCheck(card: c).frame(height: 54)
            } else {
                Text(tr.grades.isEmpty ? "Tempo" : "Ready").font(.system(size: 16, weight: .semibold))
                Text("Putt a ball. 2 taps: putt counted · 1 tap: ready for the next.").font(.footnote).foregroundColor(.secondary)
                if !tr.grades.isEmpty {
                    HStack(spacing: 4) {
                        ForEach(Array(tr.grades.suffix(10).enumerated()), id: \.offset) { _, g in Circle().fill(TempoCheck.color(g)).frame(width: 10, height: 10) }
                    }
                    Text(String(format: "%ld putts · avg %.1f : 1", tr.ratios.count, tr.ratios.reduce(0, +) / Double(tr.ratios.count))).font(.system(size: 11)).foregroundColor(Theme.dim)
                }
                sensorLine
                Button("End") { if !tr.grades.isEmpty, let j = tr.checkJSON() { store.logTempo(j) }; tr.stop() }.buttonStyle(TileStyle(small: true))   // v344: the session to the phone (counts as putting practice)
            }
        }
    }

    /// v351: shown only while the sensors send nothing, with the workout's own message if it could not start.
    @ViewBuilder private var sensorLine: some View {
        if !eng.sensorNote.isEmpty {
            Text(eng.sensorNote).font(.footnote).foregroundColor(Theme.amber)
            if !workout.note.isEmpty { Text(workout.note).font(.footnote).foregroundColor(Theme.amber) }
        }
    }

    private var pacing: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Find your pace").font(.system(size: 16, weight: .semibold))
            Text("Make 10 normal strokes. No buzzes yet.").font(.footnote).foregroundColor(.secondary)
            Text("\(tr.pace.count)").font(.system(size: 30, weight: .semibold)).foregroundColor(Theme.greenBright)
                + Text(" / \(TempoTrainer.PACE_N)").font(.system(size: 16)).foregroundColor(Theme.dim)
            if let a = tr.paceAvg { Text(String(format: "Your backstroke: %.2f s → through %.2f s", a, a / 2)).font(.footnote).foregroundColor(Theme.dim) }
            if !eng.running { Text("Starting the sensors…").font(.footnote).foregroundColor(Theme.amber) }
            Button("Skip – use 0.64 s back") { tr.skipPace() }.buttonStyle(TileStyle(small: true))
        }
    }

    private var training: some View {
        VStack(alignment: .leading, spacing: 5) {
            HStack {
                Text("Stroke \(tr.cycle) / \(tr.totalStrokes)").font(.system(size: 11)).foregroundColor(Theme.dim)
                Spacer()
                Text(tr.phase == .train ? "Taps on" : tr.tapsNow ? "Fading" : "No taps").font(.system(size: 11)).foregroundColor(Theme.dim)
            }
            HStack(spacing: 6) {
                Capsule().fill(tr.lit == 1 ? Theme.amber : Color(white: 0.23)).frame(width: 26, height: 10)
                ForEach(2..<5) { i in
                    Circle().fill(tr.lit >= i && tr.tapsNow ? Theme.greenBright : Color(white: 0.23)).frame(width: i == 4 ? 14 : 9, height: i == 4 ? 14 : 9)
                }
            }
            if let h = tr.hits.last {
                Text(String(format: "%.1f", h.r)).font(.system(size: 30, weight: .semibold)).foregroundColor(h.beat ? Theme.greenBright : Theme.amber)
                    + Text(":1").font(.system(size: 15)).foregroundColor(Theme.dim)
                Text(h.beat ? "On the beat ✓" : "Off the beat").font(.footnote)
            } else {
                Text(String(format: "Target 2:1 · %.2f s back", tr.target.back)).font(.footnote).foregroundColor(Theme.dim)
            }
            Button("End") { tr.stop() }.buttonStyle(TileStyle(small: true))
        }
    }

    private var results: some View {
        let H = tr.hits, tap = H.filter { $0.tapped }, off = H.filter { !$0.tapped }
        let avg = { (L: [TempoTrainer.Hit]) -> String in L.isEmpty ? "–" : String(format: "%.1f:1", L.map { $0.r }.reduce(0, +) / Double(L.count)) }
        let beat = H.filter { $0.beat }.count
        return VStack(alignment: .leading, spacing: 5) {
            Text("Done").font(.system(size: 17, weight: .semibold))
            Text("\(H.count) strokes · \(beat) on the beat").font(.footnote)
            Text("With taps \(avg(tap)) · without \(avg(off))").font(.footnote).foregroundColor(Theme.dim)
            if !tr.jitterText.isEmpty { Text(tr.jitterText).font(.system(size: 11)).foregroundColor(Theme.dim) }
            if saved { Text("Sent to your phone ✓").font(.footnote).foregroundColor(Theme.greenBright) }
            else { BigButton(title: "Save") { if let j = tr.summaryJSON() { store.logTempo(j); saved = true } } }
            Button("Again") { saved = false; tr.reset() }.buttonStyle(TileStyle(small: true))
        }
    }
}

/// v343: the stroke after a putt – the target shaded, your stroke (a thin solid line, v347) on top, both from takeaway on the same time grid.
struct TempoCheck: View {
    let card: TempoTrainer.Card
    static func color(_ g: Int) -> Color { g == 0 ? Theme.greenBright : g == 1 ? Theme.amber : Theme.red }
    var body: some View {
        let n = Swift.max(card.act.count, card.tgt.count), top = Swift.max(card.act.max() ?? 0, card.tgt.max() ?? 0, 0.01) * 1.08
        return ZStack {
            TempoCurve(v: card.tgt, n: n, top: top, closed: true).fill(Theme.greenBright.opacity(0.35))
            TempoCurve(v: card.act, n: n, top: top, closed: false).stroke(TempoCheck.color(card.grade), style: StrokeStyle(lineWidth: 1.4, lineCap: .round, lineJoin: .round))   // v347: thin solid line
        }
    }
}
struct TempoCurve: Shape {
    let v: [Double]; let n: Int; let top: Double; let closed: Bool
    func path(in rect: CGRect) -> Path {
        var p = Path()
        guard v.count > 1, n > 1 else { return p }
        func pt(_ i: Int) -> CGPoint { CGPoint(x: rect.minX + rect.width * CGFloat(i) / CGFloat(n - 1), y: rect.maxY - rect.height * CGFloat(Swift.max(0, v[i]) / top)) }
        if closed { p.move(to: CGPoint(x: rect.minX, y: rect.maxY)); p.addLine(to: pt(0)) } else { p.move(to: pt(0)) }
        for i in 1..<v.count { p.addLine(to: pt(i)) }
        if closed { p.addLine(to: CGPoint(x: pt(v.count - 1).x, y: rect.maxY)); p.closeSubpath() }
        return p
    }
}

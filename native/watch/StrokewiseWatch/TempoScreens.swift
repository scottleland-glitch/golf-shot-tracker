// StrokeWise watch – v326 (Scott, watch-tempo branch): the haptic tempo trainer screens. Practice → Tempo trainer (beta), only when
// Putting tempo (beta) is on on the iPhone, and never during a round (Rules of Golf 4.3a – no tempo aids in a round).
import SwiftUI
import WatchKit

struct TempoScreen: View {
    @EnvironmentObject var store: WatchStore
    @ObservedObject var tr = TempoTrainer.shared
    @ObservedObject var eng = TempoEngine.shared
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
                    }
                }
            }.padding(.horizontal, 4)
        }
        .navigationTitle("Tempo")
        .onAppear { store.tempoTrainer(true) }
        .onDisappear { store.tempoTrainer(false) }
    }

    private var setup: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Tempo trainer").font(.system(size: 17, weight: .semibold))
            Text("A buzz to get ready, then tap · tap · firm tap: start back, top, strike.").font(.footnote).foregroundColor(.secondary)
            Stepper(value: $tr.pause, in: 0.5...2.0, step: 0.25) { Text(String(format: "Pause %.2g s", tr.pause)).font(.footnote) }
            Stepper(value: $tr.rest, in: 3...12, step: 1) { Text(String(format: "Rest %.0f s", tr.rest)).font(.footnote) }
            HStack(spacing: 4) {
                Button("Buzz") { tr.cue = 0; WKInterfaceDevice.current().play(.notification) }
                    .buttonStyle(TileStyle(fill: tr.cue == 0 ? Theme.green : Theme.tile, small: true))
                Button("3 taps") { tr.cue = 1; WKInterfaceDevice.current().play(.click) }
                    .buttonStyle(TileStyle(fill: tr.cue == 1 ? Theme.green : Theme.tile, small: true))
            }
            Text("Taps").font(.footnote).foregroundColor(.secondary)   // v340: stronger taps – tap one to feel it
            HStack(spacing: 4) {
                Button("Light") { tr.strength = 0; tr.tap(last: false) }
                    .buttonStyle(TileStyle(fill: tr.strength == 0 ? Theme.green : Theme.tile, small: true))
                Button("Strong") { tr.strength = 1; tr.tap(last: false) }
                    .buttonStyle(TileStyle(fill: tr.strength == 1 ? Theme.green : Theme.tile, small: true))
                Button("Max") { tr.strength = 2; tr.tap(last: false) }
                    .buttonStyle(TileStyle(fill: tr.strength == 2 ? Theme.green : Theme.tile, small: true))
            }
            BigButton(title: "Start") { saved = false; tr.begin() }
            Button("Validate · no buzzes") { tr.beginValidate() }.buttonStyle(TileStyle(small: true))   // v327: compare with video / a sensor
        }
    }

    // v327: Validate – just putt; every stroke is kept with its time. Save sends the list to the phone (Settings › Beta).
    private var validating: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text("Validate").font(.system(size: 16, weight: .semibold))
            Text("Just putt. Pause a few seconds between putts.").font(.footnote).foregroundColor(.secondary)
            Text("\(tr.vals.count)").font(.system(size: 30, weight: .semibold)).foregroundColor(Theme.greenBright)
                + Text(" strokes").font(.system(size: 15)).foregroundColor(Theme.dim)
            if let v = tr.vals.last {
                Text(String(format: "Last: %.2f s back · %.2f s · %.1f:1%@", v.s.back, v.s.fwd, v.s.ratio, v.s.src == "impact" ? " · strike" : "")).font(.system(size: 11)).foregroundColor(Theme.dim)
            }
            if tr.validateSaved { Text("Sent to your phone ✓").font(.footnote).foregroundColor(Theme.greenBright) }
            else { BigButton(title: "Save") { if let j = tr.validateJSON() { store.logTempo(j); tr.validateSaved = true; tr.stop() } } }
            Button("Done") { tr.reset() }.buttonStyle(TileStyle(small: true))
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

// StrokeWise watch – v312 (Scott): the practice timer and the short game test, on the watch and the iPhone together.
//  · Practice: tap an area and its clock runs. Ticking what you're working on never stops it – the whole area runs on one clock.
//    Switch (on every practice screen) moves the clock to another area; the session clock keeps going. Finish saves it to the Practice page.
//  · Test: one step at a time – a count per box (lag spots, chip stations), Made / Missed, a count (ladders, up and down), feet (bunker,
//    wedges). Swipe for the controls: Progress, Skip station, Pause, End test. Each step goes to the phone, which saves it in the test.
import SwiftUI

// MARK: practice timer

struct PTimerScreen: View {
    @EnvironmentObject var store: WatchStore
    @EnvironmentObject var nav: Nav

    var body: some View {
        Group {
            if store.timerActive, let t = store.timer { running(t) } else { pick }
        }
        .navigationTitle("Practice")
    }

    /// No timer yet: tap an area to start its clock.
    private var pick: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 6) {
                Text("What first?").font(.system(size: 20, weight: .bold))
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 6), GridItem(.flexible(), spacing: 6)], spacing: 6) {
                    ForEach(PTimer.areas.map { $0.k }, id: \.self) { k in
                        Button { store.changeTimer { $0.switchTo(k) } } label: { Text(PTimer.name(k)).lineLimit(1).minimumScaleFactor(0.7) }
                            .buttonStyle(TileStyle())
                    }
                }
                Text("Opens on your iPhone too.").font(.system(size: 12)).foregroundColor(Theme.dim)
            }.padding(.horizontal, 4)
        }
    }

    private func running(_ t: PTimer) -> some View {
        VStack(spacing: 6) {
            TimelineView(.periodic(from: Date(), by: 1)) { ctx in
                let now = ctx.date.timeIntervalSince1970 * 1000
                VStack(spacing: 2) {
                    HStack {
                        Text(PTimer.name(t.cur).uppercased()).font(.system(size: 13, weight: .heavy)).foregroundColor(Theme.greenBright)
                        Spacer()
                        Text("session " + PTimer.clock(t.sesMs(now: now))).font(.system(size: 13)).foregroundColor(Theme.dim)
                    }
                    Text(PTimer.clock(t.areaMs(t.cur, now: now)))
                        .font(.system(size: 46, weight: .bold)).foregroundColor(t.run ? .white : Theme.dim)
                        .minimumScaleFactor(0.6).lineLimit(1)
                }
            }
            let f = t.A[t.cur]?.f ?? []
            Text(t.run ? (f.isEmpty ? "Tap Focus to tick what you work on" : f.joined(separator: " · ")) : "Paused")
                .font(.system(size: 12)).foregroundColor(Theme.dim).lineLimit(2).multilineTextAlignment(.center)
            HStack(spacing: 6) {
                Button("Focus") { nav.push(.ptFocus) }.buttonStyle(TileStyle(small: true))
                Button("Switch") { nav.push(.ptSwitch) }.buttonStyle(TileStyle(small: true))
            }
            HStack(spacing: 6) {
                Button(t.run ? "Pause" : "Resume") { store.changeTimer { t.run ? $0.pause() : $0.resume() } }.buttonStyle(TileStyle(small: true))
                Button("Finish") { nav.push(.ptFinish) }.buttonStyle(TileStyle(fill: Theme.greenBright, small: true))
            }
        }.padding(.horizontal, 2)
    }
}

/// What you're working on – one at a time (v356) – the clock keeps running. Switch is here too.
struct PTFocusScreen: View {
    @EnvironmentObject var store: WatchStore
    @EnvironmentObject var nav: Nav

    var body: some View {
        let t = store.timer, cur = t?.cur ?? "", sel = t?.fs ?? "", L = PTimer.focus(cur).filter { $0 != "Tempo" || store.tempoOn }   // v356
        return ScrollView {
            VStack(spacing: 5) {
                ForEach(L, id: \.self) { f in
                    Button { store.changeTimer { $0.tick(f) } } label: {
                        HStack { Text(f).lineLimit(1).minimumScaleFactor(0.7); Spacer(); Text(sel == f ? "✓" : "") }.padding(.horizontal, 8)
                    }.buttonStyle(TileStyle(fill: sel == f ? Theme.green : Theme.tile))
                }
                Text("The timer keeps running").font(.system(size: 11)).foregroundColor(Theme.dim)
                Button("Switch area") { nav.path.removeLast(); nav.push(.ptSwitch) }.buttonStyle(TileStyle(small: true))
            }.padding(.horizontal, 4)
        }
        .navigationTitle(PTimer.name(cur))
    }
}

/// Tap the next area: its clock runs (from where it left off), the session clock never stops.
struct PTSwitchScreen: View {
    @EnvironmentObject var store: WatchStore
    @EnvironmentObject var nav: Nav

    var body: some View {
        let t = store.timer
        return ScrollView {
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 6), GridItem(.flexible(), spacing: 6)], spacing: 6) {
                ForEach(PTimer.areas.map { $0.k }, id: \.self) { k in
                    let ms = t?.areaMs(k) ?? 0, now = t?.cur == k
                    Button {
                        store.changeTimer { $0.switchTo(k) }
                        nav.path.removeLast()
                    } label: {
                        VStack(spacing: 0) {
                            Text(PTimer.name(k)).lineLimit(1).minimumScaleFactor(0.7)
                            if ms >= 1000 || now { Text(now ? PTimer.clock(ms) + " now" : PTimer.clock(ms)).font(.system(size: 11)).foregroundColor(Theme.dim) }
                        }
                    }.buttonStyle(TileStyle(fill: now ? Theme.green : Theme.tile))
                }
            }.padding(.horizontal, 4)
        }
        .navigationTitle("Switch to")
    }
}

/// Finish: the minutes by area and what was ticked. Save sends it to the Practice page.
struct PTFinishScreen: View {
    @EnvironmentObject var store: WatchStore
    @EnvironmentObject var nav: Nav

    var body: some View {
        let t = store.timer
        return ScrollView {
            VStack(alignment: .leading, spacing: 4) {
                if let t = t {
                    Text("\(Int((t.sesMs() / 60000).rounded())) min").font(.system(size: 30, weight: .bold))
                    ForEach(PTimer.areas.map { $0.k }.filter { t.areaMs($0) >= 30000 }, id: \.self) { k in
                        HStack { Text(PTimer.name(k)); Spacer(); Text("\(Int((t.areaMs(k) / 60000).rounded()))").font(.system(size: 16, weight: .bold)) }.font(.system(size: 16))
                        if let f = t.A[k]?.f, !f.isEmpty { Text(f.joined(separator: " · ").lowercased()).font(.system(size: 12)).foregroundColor(Theme.dim) }
                    }
                }
                BigButton(title: "Save to Practice") { store.changeTimer { $0.finish(discard: false) }; nav.home() }
                Button("Keep going") { nav.path.removeLast() }.buttonStyle(TileStyle(small: true))
                Button("Discard") { store.changeTimer { $0.finish(discard: true) }; nav.home() }.buttonStyle(TileStyle(fill: Theme.red, small: true))
            }.padding(.horizontal, 4)
        }
        .navigationTitle("Done?")
    }
}

// MARK: short game test

struct TestScreen: View {
    @EnvironmentObject var store: WatchStore
    @EnvironmentObject var nav: Nav
    @State private var page = 0

    var body: some View {
        Group {
            if let d = store.stationDone { done(d) }
            else if let p = store.testCurrent {
                TabView(selection: $page) {
                    StepView(step: p).id(p.n).tag(0)
                    controls(p).tag(1)
                }
                .tabViewStyle(PageTabViewStyle())
            } else if store.test != nil {
                VStack(spacing: 8) {
                    Text("All stations done").font(.headline)
                    Text("Finish the test on your iPhone to see the result.").font(.footnote).foregroundColor(Theme.dim).multilineTextAlignment(.center)
                    BigButton(title: "Close") { nav.home() }
                }
            } else {
                VStack(spacing: 8) {
                    Text("No test open").font(.headline)
                    Text("Start the short game test on your iPhone.").font(.footnote).foregroundColor(Theme.dim).multilineTextAlignment(.center)
                    BigButton(title: "Close") { nav.home() }
                }
            }
        }
        .navigationTitle("Test")
    }

    /// Swipe for these: Progress, Skip station, Pause (back to the watch's home; the test stays open), End test (stop it here).
    private func controls(_ p: SgtStep) -> some View {
        VStack(spacing: 6) {
            HStack { Text(p.station.uppercased()).font(.system(size: 12, weight: .heavy)).foregroundColor(Theme.greenBright).lineLimit(1); Spacer()
                Text("\(store.testEntered) of \(store.test?.total ?? 0)").font(.system(size: 12)).foregroundColor(Theme.dim) }
            HStack(spacing: 6) {
                Button("Progress") { page = 0; nav.push(.testProgress) }.buttonStyle(TileStyle())
                Button("Skip station") { page = 0; store.skipStation(p) }.buttonStyle(TileStyle())
            }
            HStack(spacing: 6) {
                Button("Pause") { page = 0; nav.home() }.buttonStyle(TileStyle())
                Button("End test") { page = 0; store.endTestHere(); nav.home() }.buttonStyle(TileStyle(fill: Theme.red))
            }
        }.padding(.horizontal, 2)
    }

    private func done(_ d: WatchStore.StationDone) -> some View {
        ScrollView {
            VStack(spacing: 4) {
                Text("✓").font(.system(size: 26, weight: .heavy)).frame(width: 44, height: 44).background(Circle().fill(Theme.greenBright))
                Text(d.name + " done").font(.system(size: 18, weight: .bold)).multilineTextAlignment(.center)
                if !d.lines.isEmpty { Text("Inside 3 ft").font(.system(size: 12)).foregroundColor(Theme.dim) }
                ForEach(d.lines, id: \.self) { l in Text(l).font(.system(size: 18, weight: .semibold)) }
                BigButton(title: d.next.isEmpty ? "Done" : "Next: " + d.next) { store.stationDone = nil }
            }
        }
    }
}

/// One step: draws what the phone's step says and sends a value back.
struct StepView: View {
    let step: SgtStep
    @EnvironmentObject var store: WatchStore
    @State private var counts: [String: Int] = [:]
    @State private var taps: [String] = []
    @State private var missed = false
    @State private var value: Double = 0
    @State private var feetSet = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 5) {
                HStack(alignment: .firstTextBaseline) {
                    Text(step.title.uppercased()).font(.system(size: 13, weight: .heavy)).foregroundColor(Theme.greenBright).lineLimit(1).minimumScaleFactor(0.7)
                    Spacer()
                    Text(header).font(.system(size: 13)).foregroundColor(Theme.dim)
                }
                content
            }.padding(.horizontal, 2)
        }
    }

    private var header: String {
        switch step.kind {
        case "tally": return "\(taps.count) of \(step.balls)"
        case "made": return step.count
        default: return step.sub
        }
    }

    @ViewBuilder private var content: some View {
        switch step.kind {
        case "tally": tally
        case "made": made
        case "count": count
        default: feet
        }
    }

    // a count per box: tap once per ball; the last tap sends it
    private var tally: some View {
        VStack(spacing: 5) {
            ForEach(step.boxes, id: \.self) { b in
                Button {
                    counts[b.k, default: 0] += 1; taps.append(b.k)
                    if taps.count >= step.balls { store.sendStep(step, SgtVal(c: counts)); counts = [:]; taps = [] }
                } label: {
                    HStack { Text(b.l).lineLimit(1).minimumScaleFactor(0.6); Spacer(); Text("\(counts[b.k] ?? 0)").font(.system(size: 20, weight: .bold)) }.padding(.horizontal, 8)
                }.buttonStyle(TileStyle(fill: (counts[b.k] ?? 0) > 0 ? Theme.green : Theme.tile))
            }
            if let last = taps.last {
                Button("Undo") { counts[last, default: 1] -= 1; taps.removeLast() }.buttonStyle(TileStyle(small: true))
            } else {
                Text("tap once per ball").font(.system(size: 11)).foregroundColor(Theme.dim)
            }
        }
    }

    // made / missed – a miss asks where
    private var made: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(step.sub).font(.system(size: 14)).foregroundColor(Theme.dim)
            if missed {
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 5), GridItem(.flexible(), spacing: 5)], spacing: 5) {
                    ForEach(step.boxes, id: \.self) { b in
                        Button(b.l) { store.sendStep(step, SgtVal(made: false, miss: b.k)); missed = false }.buttonStyle(TileStyle())
                    }
                }
                Button("Back") { missed = false }.buttonStyle(TileStyle(small: true))
            } else {
                HStack(spacing: 6) {
                    Button { store.sendStep(step, SgtVal(made: true)) } label: { Text("Made").frame(minHeight: 60) }.buttonStyle(TileStyle(fill: Theme.greenBright))
                    Button { missed = true } label: { Text("Missed").frame(minHeight: 60) }.buttonStyle(TileStyle())
                }
            }
        }
    }

    // a number: the crown or − / +
    private var count: some View {
        VStack(spacing: 5) {
            HStack {
                Button("−") { value = Swift.max(0, value - 1) }.buttonStyle(TileStyle())
                Text("\(Int(value))").font(.system(size: 40, weight: .bold)).frame(minWidth: 56)
                Button("+") { value = Swift.min(Double(step.max), value + 1) }.buttonStyle(TileStyle())
            }
            .focusable(true)
            .digitalCrownRotation($value, from: 0, through: Double(step.max), by: 1, sensitivity: .low, isContinuous: false, isHapticFeedbackEnabled: true)
            BigButton(title: "Save") { store.sendStep(step, SgtVal(n: Int(value))); value = 0 }
        }
    }

    // feet from the hole (crown), then the direction for wedges; Holed / Still in sand / Over the green as one tap
    private var feet: some View {
        VStack(spacing: 5) {
            if feetSet && !step.dirs.isEmpty {
                Text("\(Int(value)) ft · where?").font(.system(size: 14)).foregroundColor(Theme.dim)
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 4), GridItem(.flexible(), spacing: 4), GridItem(.flexible(), spacing: 4)], spacing: 4) {
                    ForEach(step.dirs, id: \.self) { d in
                        Button(d.l) { store.sendStep(step, SgtVal(ft: value, dir: d.k)); value = 0; feetSet = false }.buttonStyle(TileStyle(small: true))
                    }
                }
            } else {
                HStack {
                    Button("−") { value = Swift.max(0, value - 1) }.buttonStyle(TileStyle())
                    Text("\(Int(value)) ft").font(.system(size: 30, weight: .bold)).frame(minWidth: 70)
                    Button("+") { value = Swift.min(200, value + 1) }.buttonStyle(TileStyle())
                }
                .focusable(true)
                .digitalCrownRotation($value, from: 0, through: 200, by: 1, sensitivity: .medium, isContinuous: false, isHapticFeedbackEnabled: true)
                BigButton(title: step.dirs.isEmpty ? "Save" : "Next ›") {
                    if step.dirs.isEmpty { store.sendStep(step, SgtVal(ft: value)); value = 0 } else { feetSet = true }
                }
                HStack(spacing: 5) {
                    Button("Holed") { store.sendStep(step, SgtVal(ft: 0, dir: "")); value = 0 }.buttonStyle(TileStyle(small: true))
                    ForEach(step.boxes, id: \.self) { b in
                        Button(b.k == "sand" ? "In sand" : "Over") { store.sendStep(step, SgtVal(res: b.k)); value = 0 }.buttonStyle(TileStyle(small: true))
                    }
                }
            }
        }
    }
}

/// Progress: a bar for every station, filled as steps are entered (here or on the phone).
struct TestProgressScreen: View {
    @EnvironmentObject var store: WatchStore

    var body: some View {
        let steps = store.test?.steps ?? []
        var order: [String] = []
        for p in steps where !order.contains(p.st) { order.append(p.st) }
        return ScrollView {
            VStack(alignment: .leading, spacing: 6) {
                Text("\(store.testEntered) of \(store.test?.total ?? 0) shots").font(.system(size: 16, weight: .bold))
                ForEach(order, id: \.self) { st in
                    let L = steps.filter { $0.st == st }, n = L.filter { store.stepDone($0) }.count, skip = L.first?.skip == true || (n == L.count && L.allSatisfy { $0.skip })
                    VStack(alignment: .leading, spacing: 2) {
                        HStack { Text(L.first?.station ?? st).font(.system(size: 13)).lineLimit(1); Spacer()
                            Text(skip ? "Skipped" : n == L.count ? "✓" : "\(n)/\(L.count)").font(.system(size: 12, weight: .bold)).foregroundColor(n == L.count ? Theme.greenBright : Theme.dim) }
                        ProgressView(value: L.isEmpty ? 0 : Double(n) / Double(L.count)).tint(skip ? Theme.dim : Theme.greenBright)
                    }
                }
            }.padding(.horizontal, 4)
        }
        .navigationTitle("Progress")
    }
}

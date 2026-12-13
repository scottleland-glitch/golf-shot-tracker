// StrokeWise watch – v281 (Scott): practice drills on the watch. With no round, "Practice drills" on the home screen opens today's plan
// (the drill the iPhone assigned to each area) and every drill by group. Pick a drill, read the setup for your level, run it, then score it
// with the Digital Crown. The score is kept on the watch until the phone has put it in the practice log (it works out level-ups there).
import SwiftUI

/// Today's plan and the library.
struct PracticeScreen: View {
    @EnvironmentObject var store: WatchStore
    @EnvironmentObject var nav: Nav

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 6) {
                if store.drillsWaiting > 0 {
                    Banner(text: "\(store.drillsWaiting) drill\(store.drillsWaiting == 1 ? "" : "s") waiting",
                           detail: store.reachable ? "Sending to your phone…" : "They log when your phone is back.")
                }
                if store.tempoOn && !store.roundOnWatch {   // v326: Putting tempo (beta) – the haptic trainer
                    Button { nav.push(.tempo) } label: {
                        VStack(alignment: .leading, spacing: 1) {
                            Text("BETA").font(.system(size: 10, weight: .bold)).foregroundColor(Theme.amber)
                            Text("Tempo trainer").font(.system(size: 16, weight: .semibold)).foregroundColor(.white)
                            Text("Haptic beat for your putting stroke").font(.system(size: 11)).foregroundColor(.secondary)
                        }.frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 8).padding(.vertical, 4)
                    }.buttonStyle(TileStyle())
                }
                if let p = store.practice {
                    let today = p.today.filter { p.drill($0.id) != nil }
                    if !today.isEmpty {
                        Text("TODAY'S PLAN").font(.system(size: 10, weight: .bold)).foregroundColor(Theme.greenBright)
                        ForEach(today, id: \.self) { t in
                            if let d = p.drill(t.id) { DrillRow(drill: d, over: t.area) }
                        }
                    }
                    Text("ALL DRILLS").font(.system(size: 10, weight: .bold)).foregroundColor(Theme.greenBright).padding(.top, 4)
                    ForEach(p.groups, id: \.self) { g in
                        Button { nav.push(.drillGroup(g)) } label: {
                            HStack {
                                Text(g).font(.body.weight(.semibold))
                                Spacer()
                                Text("\(p.drills.filter { $0.cat == g }.count)").font(.footnote).foregroundColor(.secondary)
                            }.padding(.horizontal, 8)
                        }.buttonStyle(TileStyle())
                    }
                } else {
                    Text("Turn on Practice recommendations on your iPhone to get drills here.")
                        .font(.footnote).foregroundColor(.secondary).multilineTextAlignment(.center)
                    Button("Check phone") { Connectivity.shared.refresh() }.buttonStyle(TileStyle(small: true))
                }
            }
            .padding(.horizontal, 4)
        }
        .navigationTitle("Practice")
    }
}

/// One drill as a tile: (the area it's for) · name · level and goal.
struct DrillRow: View {
    let drill: DrillInfo
    var over: String = ""
    @EnvironmentObject var nav: Nav

    var body: some View {
        Button { nav.push(.drill(drill.id)) } label: {
            VStack(alignment: .leading, spacing: 1) {
                if !over.isEmpty { Text(over).font(.system(size: 10)).foregroundColor(Theme.dim) }
                Text(drill.name).font(.system(size: 16, weight: .semibold)).foregroundColor(.white)
                Text("\(DrillInfo.levelNames[drill.lv - 1]) · goal \(drill.goal(drill.lv))/\(drill.of)").font(.system(size: 11)).foregroundColor(.secondary)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 8).padding(.vertical, 4)
        }.buttonStyle(TileStyle())
    }
}

/// Every drill in one group.
struct DrillGroupScreen: View {
    let group: String
    @EnvironmentObject var store: WatchStore

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 6) {
                ForEach((store.practice?.drills ?? []).filter { $0.cat == group }, id: \.id) { d in DrillRow(drill: d) }
            }
            .padding(.horizontal, 4)
        }
        .navigationTitle(group)
    }
}

/// A drill: pick the level (your level is marked), read the setup and the goal, then Score it.
struct DrillScreen: View {
    let id: String
    @EnvironmentObject var store: WatchStore
    @EnvironmentObject var nav: Nav
    @State private var level = 0     // 0 = not set yet (your level)

    var body: some View {
        ScrollView {
            if let d = store.practice?.drill(id) {
                let lv = level == 0 ? d.lv : level
                VStack(alignment: .leading, spacing: 6) {
                    Text(d.cat).font(.system(size: 10)).foregroundColor(Theme.dim)
                    Text(d.name).font(.headline)
                    HStack(spacing: 4) {
                        ForEach(1..<4, id: \.self) { n in
                            Button { level = n } label: {
                                Text(["Easy", "Med", "Hard"][n - 1] + (n == d.lv ? "★" : ""))
                                    .font(.system(size: 12, weight: .semibold))
                            }.buttonStyle(TileStyle(fill: n == lv ? Theme.green : Theme.tile, small: true))
                        }
                    }
                    Text("Goal: \(d.goal(lv)) of \(d.of) \(d.unit)").font(.system(size: 14, weight: .semibold)).foregroundColor(Theme.greenBright)
                    Text(d.setup + " " + d.setupFor(lv) + ".").font(.system(size: 13))
                    Text(d.how).font(.system(size: 13)).foregroundColor(Theme.lieText)
                    BigButton(title: "Score it") { nav.push(.drillScore(d.id, lv, -1)) }
                    Text("★ your level").font(.system(size: 9)).foregroundColor(.secondary)
                }
                .padding(.horizontal, 4)
            } else {
                Text("This drill isn't on the phone's list any more.").font(.footnote).foregroundColor(.secondary)
            }
        }
        .navigationTitle("Drill")
    }
}

/// Score it with the Digital Crown (starts at the goal), set the minutes, Log. Then a short "Logged" card.
struct DrillScoreScreen: View {
    let id: String
    let level: Int
    var si: Int = -1          // v281: the session item, -1 = a drill from the library
    @EnvironmentObject var store: WatchStore
    @EnvironmentObject var nav: Nav
    @State private var value: Double = 0
    @State private var minutes = 15
    @State private var ready = false
    @State private var logged = false

    var body: some View {
        VStack {
            if let d = store.practice?.drill(id) {
                if logged { done(d) } else { entry(d) }
            } else {
                Text("This drill isn't on the phone's list any more.").font(.footnote).foregroundColor(.secondary)
            }
        }
        .navigationTitle("Score")
    }

    private func entry(_ d: DrillInfo) -> some View {
        let score = Int(value)
        return VStack(spacing: 4) {
            Text(d.name).font(.footnote.weight(.semibold)).lineLimit(1)
            HStack(alignment: .lastTextBaseline, spacing: 2) {
                Text("\(score)").font(.system(size: 42, weight: .bold, design: .rounded)).foregroundColor(.white)
                Text("/ \(d.of)").font(.footnote).foregroundColor(.secondary)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 2)
            .background(RoundedRectangle(cornerRadius: 12).fill((score >= d.goal(level) ? Theme.green : Theme.tile).opacity(0.6)))
            HStack(spacing: 6) {
                Button("−1") { value = max(0, value - 1) }.buttonStyle(TileStyle(small: true))
                Button("+1") { value = min(Double(d.of), value + 1) }.buttonStyle(TileStyle(small: true))
            }
            HStack(spacing: 4) {
                Button("−5") { minutes = max(5, minutes - 5) }.buttonStyle(TileStyle(small: true))
                Text("\(minutes) min").font(.system(size: 13, weight: .semibold)).frame(minWidth: 52)
                Button("+5") { minutes = min(120, minutes + 5) }.buttonStyle(TileStyle(small: true))
            }
            BigButton(title: "Log \(score)/\(d.of)") {
                store.logDrill(d, level: level, score: score, minutes: minutes, si: si >= 0 ? si : nil)
                logged = true
            }
        }
        .padding(.horizontal, 4)
        .focusable()
        .digitalCrownRotation($value, from: 0, through: Double(d.of), by: 1, sensitivity: .low, isContinuous: false, isHapticFeedbackEnabled: true)
        .onAppear { if !ready { value = Double(d.goal(level)); minutes = store.session?.items.first(where: { $0.si == si })?.min ?? d.min; ready = true } }
    }

    private func done(_ d: DrillInfo) -> some View {
        let hit = Int(value) >= d.goal(level)
        return VStack(spacing: 6) {
            Image(systemName: hit ? "checkmark.circle.fill" : "checkmark.circle").font(.title2).foregroundColor(Theme.greenBright)
            Text(hit ? "Goal hit" : "Logged").font(.headline)
            Text("\(d.name) · \(Int(value))/\(d.of) · \(DrillInfo.levelNames[level - 1])").font(.footnote).foregroundColor(.secondary).multilineTextAlignment(.center)
            Text(store.reachable ? "Saved to your phone's practice log." : "Saved here. It goes to your phone's practice log when it's back.")
                .font(.system(size: 11)).foregroundColor(.secondary).multilineTextAlignment(.center)
            BigButton(title: si >= 0 ? (store.sessionLeft == 0 ? "Session done ✓" : "Next drill") : "More drills") { nav.pop(to: 1) }   // back to the session / the practice list
            Button("Done") { nav.home() }.buttonStyle(TileStyle(small: true))
        }
        .padding(.horizontal, 4)
    }
}

// MARK: v281 – the session started on the phone

/// The session's steps in order, ticked as they're done. Tap one to run it.
struct SessionScreen: View {
    @EnvironmentObject var store: WatchStore
    @EnvironmentObject var nav: Nav

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 6) {
                if let s = store.session {
                    let left = store.sessionLeft
                    let total = s.items.reduce(0) { $0 + $1.min }
                    Text(left == 0 ? "Session complete 🎉" : "\(left) of \(s.items.count) to go · \(total) min")
                        .font(.system(size: 13, weight: .semibold)).foregroundColor(Theme.greenBright)
                    if store.drillsWaiting > 0 && !store.reachable {
                        Banner(text: "\(store.drillsWaiting) waiting", detail: "They log when your phone is back.")
                    }
                    ForEach(s.items, id: \.si) { x in
                        let done = store.sessionItemDone(x.si)
                        Button { nav.push(.sessionItem(x.si)) } label: {
                            HStack(spacing: 6) {
                                Text(done ? "✓" : "\(x.si + 1)").font(.system(size: 14, weight: .bold)).foregroundColor(done ? Theme.greenBright : .white).frame(minWidth: 18)
                                VStack(alignment: .leading, spacing: 1) {
                                    Text(x.area).font(.system(size: 10)).foregroundColor(Theme.dim)
                                    Text(store.practice?.drill(x.drill)?.name ?? x.focus).font(.system(size: 15, weight: .semibold)).foregroundColor(done ? Theme.dim : .white).lineLimit(2)
                                    Text(done ? (x.score.map { "Scored \($0)" } ?? "Done") : "\(x.min) min").font(.system(size: 11)).foregroundColor(.secondary)
                                }
                                Spacer()
                            }.padding(.horizontal, 6).padding(.vertical, 2)
                        }.buttonStyle(TileStyle(fill: done ? Theme.green.opacity(0.25) : Theme.tile))
                    }
                    if left == 0 { BigButton(title: "Done") { store.endSession(); nav.home() } }   // v282: ends the session's workout
                    else { Button("End session") { store.endSession(); nav.home() }.buttonStyle(TileStyle(small: true)) }
                    Text("How to do each drill: open Practice on your iPhone.").font(.system(size: 10)).foregroundColor(.secondary)
                } else {
                    Text("No session. Start one on your iPhone: Practice → Start a session.").font(.footnote).foregroundColor(.secondary)
                }
            }
            .padding(.horizontal, 4)
        }
        .navigationTitle("Session")
    }
}

/// One step: a drill at the session's level (setup, goal, Score it), or a full-swing item (minutes, Done).
struct SessionItemScreen: View {
    let si: Int
    @EnvironmentObject var store: WatchStore
    @EnvironmentObject var nav: Nav
    @State private var minutes = 0

    var body: some View {
        ScrollView {
            if let x = store.session?.items.first(where: { $0.si == si }) {
                let done = store.sessionItemDone(si)
                VStack(alignment: .leading, spacing: 6) {
                    Text("Step \(si + 1) · \(x.area)").font(.system(size: 10)).foregroundColor(Theme.dim)
                    if let d = store.practice?.drill(x.drill) {
                        let lv = x.lv >= 1 && x.lv <= 3 ? x.lv : d.lv
                        Text(d.name).font(.headline)
                        Text("\(DrillInfo.levelNames[lv - 1]) · goal \(d.goal(lv)) of \(d.of) \(d.unit)").font(.system(size: 13, weight: .semibold)).foregroundColor(Theme.greenBright)
                        Text(d.setup + " " + d.setupFor(lv) + ".").font(.system(size: 13))
                        Text(d.how).font(.system(size: 13)).foregroundColor(Theme.lieText)
                        Text("\(x.min) min · more on your iPhone: Practice → How to do it").font(.system(size: 10)).foregroundColor(.secondary)
                        if done { Text("Done ✓").font(.headline).foregroundColor(Theme.greenBright) }
                        else { BigButton(title: "Score it") { nav.push(.drillScore(d.id, lv, si)) } }
                    } else {
                        Text(x.focus.isEmpty ? x.area : x.focus).font(.headline)
                        if done {
                            Text("Done ✓").font(.headline).foregroundColor(Theme.greenBright)
                        } else {
                            HStack(spacing: 4) {
                                Button("−5") { minutes = max(5, (minutes == 0 ? x.min : minutes) - 5) }.buttonStyle(TileStyle(small: true))
                                Text("\(minutes == 0 ? x.min : minutes) min").font(.system(size: 13, weight: .semibold)).frame(minWidth: 52)
                                Button("+5") { minutes = min(120, (minutes == 0 ? x.min : minutes) + 5) }.buttonStyle(TileStyle(small: true))
                            }
                            BigButton(title: "Done") {
                                store.logSessionItem(x, minutes: minutes == 0 ? x.min : minutes)
                                nav.pop(to: 1)
                            }
                        }
                    }
                }
                .padding(.horizontal, 4)
            } else {
                Text("This step isn't in the session any more.").font(.footnote).foregroundColor(.secondary)
            }
        }
        .navigationTitle("Step \(si + 1)")
    }
}

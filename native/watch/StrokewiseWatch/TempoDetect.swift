// StrokeWise watch – v326 (Scott, watch-tempo branch): putting tempo from the wrist's motion. Foundation only, so it runs in the Linux
// checks (native/watch/tests/main.swift reads tests/fixtures/tempo-vectors.json). A line-by-line copy of native/tempo-core.js – change both.
//
// A stroke = still at address (0.4 s+), a back lobe (the wrist turns one way), the top (it turns the other way), a forward lobe,
// then still again (holding the finish). back = start → top; fwd = top → the strike (a jolt in the accelerometer), or the fastest
// point of the forward swing when there is no clear strike. ratio = back / fwd (tour putting tempo is about 2:1). size = the wrist's
// turn on the way back, in degrees. On the course the putt is the last stroke with a strike (else the last stroke) before the finish
// is tapped – practice strokes have no strike, and walking away has no stillness before it.
// v345 (Scott): detect() is now jolt first – the ball strike is found first and the motion around it checked; a stroke with no strike
// is not a putt. The motion-only detector stays as detectMotion() for watches with no accelerometer stream.
import Foundation

struct MotionSample: Equatable {
    var t: Double
    var x: Double
    var y: Double
    var z: Double
    var mag: Double { (x * x + y * y + z * z).squareRoot() }
}

struct TempoStroke: Codable, Equatable {
    var start: Double
    var top: Double
    var hit: Double
    var finish: Double
    var back: Double
    var fwd: Double
    var ratio: Double
    var size: Double
    var src: String      // impact | peak
    var pre: Double
}

enum TempoDetect {
    static let ON = 0.10, STILL = 0.05, PRE_STILL = 0.7, GAP = 0.25, POST_STILL = 0.25, FLOOR = 0.025, SMOOTH = 0.025   // v355 (Scott): PRE_STILL was 0.4 – walking to the ball or turning round passed
    static let BACK_MIN = 0.20, BACK_MAX = 1.6, FWD_MIN = 0.12, FWD_MAX = 1.2, FWD_AREA = 0.7, START_FRAC = 0.03
    static let IMP_MIN_G = 0.04, IMP_X = 6.0, RATIO_MIN = 0.4, RATIO_MAX = 5.0   // v336: was 0.08 / 4 – a clean 0.07 g 3-footer was missed. v339: RATIO_MIN was 0.8 – a decelerating putt is still a putt

    static func smooth(_ S: [MotionSample]) -> [MotionSample] {
        var out: [MotionSample] = []; out.reserveCapacity(S.count)
        var j0 = 0, sx = 0.0, sy = 0.0, sz = 0.0
        for i in 0..<S.count {
            sx += S[i].x; sy += S[i].y; sz += S[i].z
            while S[i].t - S[j0].t > SMOOTH { sx -= S[j0].x; sy -= S[j0].y; sz -= S[j0].z; j0 += 1 }
            let n = Double(i - j0 + 1)
            out.append(MotionSample(t: (S[i].t + S[j0].t) / 2, x: sx / n, y: sy / n, z: sz / n))
        }
        return out
    }
    /// The main turning axis of S[a...b]: the largest eigenvector of Σ ω ωᵀ (power iteration).
    static func axis(_ S: [MotionSample], _ a: Int, _ b: Int) -> [Double] {
        var m = [Double](repeating: 0, count: 9)
        for i in a...b { let v = [S[i].x, S[i].y, S[i].z]; for r in 0..<3 { for c in 0..<3 { m[r * 3 + c] += v[r] * v[c] } } }
        var u = [1.0, 1.0, 1.0]
        for _ in 0..<30 {
            var nu = [0.0, 0.0, 0.0]
            for r in 0..<3 { for c in 0..<3 { nu[r] += m[r * 3 + c] * u[c] } }
            let l = (nu[0] * nu[0] + nu[1] * nu[1] + nu[2] * nu[2]).squareRoot()
            if l == 0 { return [1, 0, 0] }
            u = [nu[0] / l, nu[1] / l, nu[2] / l]
        }
        return u
    }
    /// Moving stretches (index pairs); open = still moving when the samples end.
    static func segments(_ S: [MotionSample]) -> [(a: Int, b: Int, open: Bool)] {
        var seg: [(a: Int, b: Int, open: Bool)] = [], a = -1, lastOn = -1
        for i in 0..<S.count {
            let on = S[i].mag > ON
            if on { if a < 0 { a = i }; lastOn = i }
            else if a >= 0 && S[i].mag < STILL && S[i].t - S[lastOn].t > GAP { seg.append((a, lastOn, false)); a = -1 }
        }
        if a >= 0 { seg.append((a, lastOn, true)) }
        return seg
    }
    static func stillAfter(_ S: [MotionSample], _ b: Int) -> Double? {
        var i = b + 1
        while i < S.count { if S[i].mag > ON { return S[i].t - S[b].t }; i += 1 }
        let left = S[S.count - 1].t - S[b].t
        return left >= POST_STILL ? left : nil
    }
    static func stillBefore(_ S: [MotionSample], _ a: Int) -> Double {
        var i = a - 1
        while i >= 0 && S[i].mag < ON { i -= 1 }
        return S[a].t - (i >= 0 ? S[i].t : S[0].t)
    }

    /// v345 (Scott): jolt first – every ball strike is a candidate, then the motion around it is checked, cheapest and most decisive first:
    /// 1 jolt (low trigger) · 2 the spike dies away · 3 still before, within LOOK s · 4 one plane, back then through · 5 two humps · 6 the strike in
    /// the forward stroke's terminal phase · 7 still after (the pause to watch the ball) · 8 durations and ratio. No strike = not a putt.
    /// With no accelerometer: detectMotion. Same as detect() in tempo-core.js.
    static let TRIG_G = 0.025, TRIG_X = 4.0, SUPPRESS = 0.3, RING_S = 0.03, RING_FRAC = 0.4, LOOK = 3.5, PLANE = 0.8, FOLLOW = 1.5, SIZE_MIN = 1.0, SIZE_MAX = 45.0, PLACE_FROM = 0.5
    static let PPRP = 5.0   // v355 (Scott): post-putt refractory period – nothing can be a putt for 5 s after a putt's strike
    static let PRESS_MAX = 1.2, PRESS_AREA = 0.5   // v352 (Scott): a forward press – up to 1.2 s before the backstroke (v355: was 0.8), turning at most half as far
    static func jolts(_ acc: [MotionSample]) -> [(t: Double, j: Double)] {
        var J: [(t: Double, j: Double)] = []
        guard acc.count > 1 else { return J }
        for n in 1..<acc.count {
            let x = acc[n], w = acc[n - 1]
            J.append((x.t, ((x.x - w.x) * (x.x - w.x) + (x.y - w.y) * (x.y - w.y) + (x.z - w.z) * (x.z - w.z)).squareRoot()))
        }
        return J
    }
    /// One jolt or movement thrown out (Validate). key = the jolt's time (the movement's start when there is no accelerometer).
    struct Reject: Equatable { var start: Double; var finish: Double; var why: String; var key: Double }
    static let REJ_BEFORE = 0.05, REJ_AFTER = 0.3, REJ_SAME = 0.3
    /// The thrown-out movements to report. Every scan looks at the last 12 s again, so the same jolt comes round many times, and the strike of a putt
    /// already counted is thrown out later, once the stillness before it has left those 12 s. Left out: a jolt inside a counted stroke, and one
    /// already told (told: the keys reported so far, added to). Same as newRejects() in tempo-core.js.
    static func newRejects(_ rej: [Reject], strokes: [TempoStroke], told: inout [Double]) -> [Reject] {
        var out: [Reject] = []
        for r in rej {
            if strokes.contains(where: { r.key >= $0.start - REJ_BEFORE && r.key <= $0.finish + REJ_AFTER }) { continue }
            if told.contains(where: { abs($0 - r.key) < REJ_SAME }) { continue }
            told.append(r.key)
            out.append(r)
        }
        return out
    }
    /// v352: where the backstroke starts when the movement begins with a forward press; -1 = no press. Same as afterPress() in tempo-core.js.
    private static func afterPress(_ S: [MotionSample], _ a: Int, _ h: Int) -> Int {
        let u = axis(S, a, h)
        var p: [Double] = []
        for m in a...h { let d: Double = S[m].x * u[0] + S[m].y * u[1] + S[m].z * u[2]; p.append(d) }
        var f = 0.0, k = p.count - 1
        while k >= 0 && S[a + k].t >= S[h].t - 0.12 { if abs(p[k]) > abs(f) { f = p[k] }; k -= 1 }   // the forward stroke's way, at the strike
        if abs(f) < ON { return -1 }
        if f > 0 { p = p.map { -$0 } }
        var i = p.count - 1, back = 0.0, press = 0.0
        while i >= 0 && p[i] < ON { i -= 1 }                 // back through the forward stroke to the backstroke
        while i >= 0 && p[i] > 0 { back += p[i]; i -= 1 }    // and to where that began
        if i < 1 { return -1 }
        for m in 0...i { press += abs(p[m]) }
        return S[a + i].t - S[a].t <= PRESS_MAX && press <= PRESS_AREA * back ? a + i + 1 : -1
    }
    /// One look at a movement: the stroke, or why it is not one and the stretch that was judged.
    private struct Judged { var stroke: TempoStroke?; var t0: Double; var t1: Double; var why: String }
    static let FINE_HZ = 200.0
    static func detect(gyro: [MotionSample], acc: [MotionSample], onReject: ((Reject) -> Void)? = nil) -> [TempoStroke] {
        guard gyro.count >= 10 else { return [] }
        if acc.count < 10 { return detectMotion(gyro: gyro, acc: acc, onReject: onReject) }
        let S = smooth(gyro)
        var out: [TempoStroke] = []
        var tJ = 0.0
        func R(_ t0: Double, _ t1: Double, _ why: String) { onReject?(Reject(start: r3(t0), finish: r3(t1), why: why, key: r3(tJ))) }
        let J = jolts(acc)
        let sorted = J.map { $0.j }.sorted()
        let med = sorted.isEmpty ? 0 : sorted[sorted.count / 2]
        let thr = Swift.max(TRIG_G, TRIG_X * med)
        let spanJ = (J.last?.t ?? 0) - (J.first?.t ?? 0)
        let fine = Double(J.count) / Swift.max(0.001, spanJ) >= FINE_HZ   // v351: the ordinary sensors (100 a second) are too coarse to see the spike die away
        var used = -Double.infinity
        var hits: [Int] = []
        for i in 0..<J.count where J[i].j >= thr {
            var isMax = true
            var q = i - 1
            while q >= 0 && J[q].t > J[i].t - SUPPRESS { if J[q].j >= J[i].j { isMax = false; break }; q -= 1 }   // ties: the first one, so a rattle is judged from its start
            q = i + 1
            while isMax && q < J.count && J[q].t < J[i].t + SUPPRESS { if J[q].j > J[i].j { isMax = false }; q += 1 }
            if isMax { hits.append(i) }
        }
        for ci in hits {
            tJ = J[ci].t
            let pk = J[ci].j
            if tJ <= used { continue }
            // 2 the spike dies away
            var lo = Double.infinity, q2 = ci + 1
            while q2 < J.count && J[q2].t <= tJ + RING_S { lo = Swift.min(lo, J[q2].j); q2 += 1 }
            if q2 >= J.count { continue }
            if fine && lo >= RING_FRAC * pk { R(tJ - 0.4, tJ + 0.1, "spike rings on (a bump)"); continue }
            var h = 0
            while h < S.count && S[h].t < tJ { h += 1 }
            if h >= S.count - 1 { continue }
            // 3 still before, within LOOK s
            var qe = -1, a = -1, k = h
            while k >= 0 && S[k].t >= tJ - LOOK {
                if S[k].mag < ON { if qe < 0 { qe = k }; if S[qe].t - S[k].t >= PRE_STILL { a = qe + 1; break } } else { qe = -1 }
                k -= 1
            }
            if a > h { R(tJ - 0.4, tJ + 0.1, "jolt with no stroke"); continue }
            if a < 0 { R(tJ - LOOK, tJ, "not still before"); continue }
            while a > 0 && S[a - 1].mag > FLOOR { a -= 1 }
            // the end of the movement – or FOLLOW s after the strike, whichever comes first. v352 (Scott): no pause needed after the putt
            // (players walk straight to the ball; watching a lag putt roll the wrist drifts on). Same as tempo-core.js.
            let tCap = tJ + FOLLOW
            var lastOn = h, e2 = h, ended = false
            while e2 < S.count && S[e2].t <= tCap {
                if S[e2].mag > ON { lastOn = e2 } else if S[e2].mag < STILL && S[e2].t - S[lastOn].t > GAP { ended = true; break }
                e2 += 1
            }
            if !ended && S[S.count - 1].t < tCap { continue }   // the follow-through isn't all in yet – look again later
            let b = lastOn
            // v351: judged first on the plane from the takeaway to the strike; if that says no, once more on the whole movement (the rule before
            // Dec 15), so a putt the old rule counted is never lost.
            func no(_ t0: Double, _ t1: Double, _ why: String) -> Judged { Judged(stroke: nil, t0: t0, t1: t1, why: why) }
            let a1 = a
            func judge(_ a: Int, _ to: Int) -> Judged {
                // 4 one plane, back then through
                // The plane comes from the takeaway to the strike only (Scott, Dec 15): b runs on until the wrist is still, so lifting the putter or
                // turning the wrist after the putt used to tilt it, which moved the top (a 1.9:1 putt read 1.0:1) or threw the putt out.
                let u = axis(S, a, to)
                var p: [Double] = [], on = 0.0, all = 0.0
                for m in a...b { let d = S[m].x * u[0] + S[m].y * u[1] + S[m].z * u[2]; p.append(d); if m <= to { on += d * d; all += S[m].x * S[m].x + S[m].y * S[m].y + S[m].z * S[m].z } }
                if all > 0 && on / all < PLANE { return no(S[a].t, S[b].t, "not one plane") }
                let f0 = p.first(where: { abs($0) > ON }) ?? 0
                if f0 < 0 { p = p.map { -$0 } }
                var top = -1, peakB = 0.0, iPeakB = 0
                for k2 in 0..<p.count {
                    if p[k2] > peakB { peakB = p[k2]; iPeakB = k2 }
                    if p[k2] < -STILL && peakB > ON { top = k2; break }
                }
                if top < 1 || a + top > h { return no(S[a].t, S[b].t, "one direction only") }
                var z = top
                while z > 0 && p[z] < 0 { z -= 1 }
                let den = p[z] - p[z + 1]
                let tTop = S[a + z].t + (S[a + z + 1].t - S[a + z].t) * (p[z] / (den == 0 ? 1 : den))
                var st = iPeakB
                while st > 0 && p[st - 1] > Swift.max(peakB * START_FRAC, FLOOR) { st -= 1 }
                let tStart = S[a + st].t
                var backArea = 0.0, j = st
                while j < z { backArea += p[j] * (S[a + j + 1].t - S[a + j].t); j += 1 }
                var end = top, peakF = 0.0, iPeakF = top, fwdArea = 0.0
                while end < p.count - 1 && p[end] < STILL {
                    if -p[end] > peakF { peakF = -p[end]; iPeakF = end }
                    fwdArea += -p[end] * (S[a + end + 1].t - S[a + end].t)
                    end += 1
                }
                let tFinish = S[a + end].t, back = tTop - tStart, size = backArea * 180 / Double.pi
                // 5 two humps
                if back < BACK_MIN || back > BACK_MAX { return no(tStart, tFinish, back < BACK_MIN ? "backstroke too short" : "backstroke too long") }
                if fwdArea < FWD_AREA * backArea { return no(tStart, tFinish, "forward smaller than back") }
                if size < SIZE_MIN || size > SIZE_MAX { return no(tStart, tFinish, size < SIZE_MIN ? "stroke too small" : "stroke too big") }
                // 6 the strike in the forward stroke's terminal phase
                var r50 = top
                while r50 < iPeakF && -p[r50] < PLACE_FROM * peakF { r50 += 1 }
                if tJ < S[a + r50].t || tJ > tFinish + 0.01 { return no(tStart, tFinish, "strike not in the forward stroke") }
                // 7 (v352: no pause after the putt is needed)
                // 8 durations and ratio
                let fwd = tJ - tTop
                if fwd < FWD_MIN || fwd > FWD_MAX { return no(tStart, tFinish, fwd < FWD_MIN ? "forward too short" : "forward too long") }
                let ratio = back / fwd
                if ratio < RATIO_MIN || ratio > RATIO_MAX { return no(tStart, tFinish, "tempo ratio out of range") }
                let s = TempoStroke(start: r3(tStart), top: r3(tTop), hit: r3(tJ), finish: r3(tFinish), back: r3(back), fwd: r3(fwd), ratio: r2(ratio),
                                    size: (size * 10).rounded() / 10, src: "impact", pre: r2(stillBefore(S, a1)))
                return Judged(stroke: s, t0: tStart, t1: tFinish, why: "")
            }
            var v = judge(a1, h)
            if v.stroke == nil { let v2 = judge(a1, b); if v2.stroke != nil { v = v2 } }
            // v352 (Scott): a forward press running straight into the backstroke was taken for the backstroke itself. If nothing fits, leave the
            // press off and judge once more.
            if v.stroke == nil {
                let a2 = afterPress(S, a1, h)
                if a2 > a1 { let v3 = judge(a2, h); if v3.stroke != nil { v = v3 } }
            }
            guard let found = v.stroke else { R(v.t0, v.t1, v.why); continue }
            used = Swift.max(v.t1, S[b].t, tJ + PPRP)   // v355: blind for PPRP s after the strike
            out.append(found)
        }
        // v347 (Scott): movements with no strike are not reported at all – Validate lists only what had a jolt
        return out
    }

    /// The motion-only detector (before v345; still used with no accelerometer): strokes from the wrist's turning alone, a strike optional.
    /// All strokes in the samples, oldest first. acc: user acceleration (g) for the strike – empty = none.
    /// onReject (v339, Validate): each finished movement thrown out. Same as detectMotion() in tempo-core.js.
    static func detectMotion(gyro: [MotionSample], acc: [MotionSample], onReject: ((Reject) -> Void)? = nil) -> [TempoStroke] {
        guard gyro.count >= 10 else { return [] }
        let S = smooth(gyro)
        var out: [TempoStroke] = []
        func R(_ a: Int, _ b: Int, _ why: String) { onReject?(Reject(start: r3(S[a].t), finish: r3(S[b].t), why: why, key: r3(S[a].t))) }
        for g in segments(S) {
            if g.open { continue }
            var a = g.a
            let b = g.b
            while a > 0 && S[a - 1].mag > FLOOR { a -= 1 }
            let pre = stillBefore(S, a)
            guard pre >= PRE_STILL, let post = stillAfter(S, b), post >= POST_STILL else { R(a, b, pre < PRE_STILL ? "not still before" : "not still after"); continue }
            let u = axis(S, a, b)
            var p: [Double] = (a...b).map { S[$0].x * u[0] + S[$0].y * u[1] + S[$0].z * u[2] }
            // back lobe positive – v341: decided by the first clearly moving sample (over ON), not the first few at the noise floor. Same as tempo-core.js.
            let f0 = p.first(where: { abs($0) > ON }) ?? 0
            if f0 < 0 { p = p.map { -$0 } }
            var top = -1, peakB = 0.0, iPeakB = 0
            for k in 0..<p.count {
                if p[k] > peakB { peakB = p[k]; iPeakB = k }
                if p[k] < -STILL && peakB > ON { top = k; break }
            }
            guard top >= 1 else { R(a, b, "one direction only"); continue }
            var z = top
            while z > 0 && p[z] < 0 { z -= 1 }
            let den = p[z] - p[z + 1]
            let tTop = S[a + z].t + (S[a + z + 1].t - S[a + z].t) * (p[z] / (den == 0 ? 1 : den))
            var st = iPeakB
            while st > 0 && p[st - 1] > Swift.max(peakB * START_FRAC, FLOOR) { st -= 1 }
            let tStart = S[a + st].t
            var backArea = 0.0
            var j = st
            while j < z { backArea += p[j] * (S[a + j + 1].t - S[a + j].t); j += 1 }
            var end = top, peakF = 0.0, iPeakF = top, fwdArea = 0.0
            while end < p.count - 1 && p[end] < STILL {
                if -p[end] > peakF { peakF = -p[end]; iPeakF = end }
                fwdArea += -p[end] * (S[a + end + 1].t - S[a + end].t)
                end += 1
            }
            let tFinish = S[a + end].t, back = tTop - tStart
            if back < BACK_MIN || back > BACK_MAX || fwdArea < FWD_AREA * backArea { R(a, b, back < BACK_MIN ? "backstroke too short" : back > BACK_MAX ? "backstroke too long" : "forward smaller than back"); continue }
            var tImp: Double? = nil
            if acc.count > 1 {
                var J: [(t: Double, j: Double)] = []
                for n in 1..<acc.count {
                    let x = acc[n]
                    if x.t < tTop + 0.05 || x.t > tFinish { continue }
                    let w = acc[n - 1]
                    J.append((x.t, ((x.x - w.x) * (x.x - w.x) + (x.y - w.y) * (x.y - w.y) + (x.z - w.z) * (x.z - w.z)).squareRoot()))
                }
                if J.count > 4 {
                    let sorted = J.map { $0.j }.sorted()
                    let med = sorted[sorted.count / 2]
                    var best = J[0]
                    for o in J where o.j > best.j { best = o }
                    if best.j >= IMP_MIN_G && best.j >= IMP_X * med { tImp = best.t }
                }
            }
            let tHit = tImp ?? S[a + iPeakF].t
            let fwd = tHit - tTop
            if fwd < FWD_MIN || fwd > FWD_MAX { R(a, b, fwd < FWD_MIN ? "forward too short" : "forward too long"); continue }
            let ratio = back / fwd
            if ratio < RATIO_MIN || ratio > RATIO_MAX { R(a, b, "tempo ratio out of range"); continue }
            out.append(TempoStroke(start: r3(tStart), top: r3(tTop), hit: r3(tHit), finish: r3(tFinish), back: r3(back), fwd: r3(fwd), ratio: r2(ratio),
                                   size: (backArea * 180 / Double.pi * 10).rounded() / 10, src: tImp != nil ? "impact" : "peak", pre: r2(pre)))
        }
        return out
    }
    /// The putt: the last stroke with a strike that finished before `before`, else the last stroke.
    static func pick(_ strokes: [TempoStroke], before: Double? = nil) -> TempoStroke? {
        let L = strokes.filter { before == nil || $0.finish <= before! }
        return L.last(where: { $0.src == "impact" }) ?? L.last
    }
    /// The stroke's curve for the charts: turn speed along its own axis (back = plus), 100 a second from 1.0 s before the strike to
    /// 0.5 s after (150 points), in hundredths of a rad/s. Same as trace() in native/tempo-core.js.
    static let TR_HZ = 100.0, TR_BEFORE = 1.0, TR_AFTER = 0.5
    static func trace(gyro: [MotionSample], stroke s: TempoStroke) -> [Int]? {
        guard gyro.count >= 10 else { return nil }
        let S = smooth(gyro)
        var a = 0, b = S.count - 1
        while a < S.count - 1 && S[a].t < s.start { a += 1 }
        while b > 0 && S[b].t > s.finish { b -= 1 }
        guard b > a else { return nil }
        let u = axis(S, a, b)
        let proj = { (x: MotionSample) -> Double in x.x * u[0] + x.y * u[1] + x.z * u[2] }
        var sum = 0.0, i = a
        while i <= b && S[i].t <= s.top { sum += proj(S[i]); i += 1 }
        let sg = sum < 0 ? -1.0 : 1.0
        var out: [Int] = [], j = 0
        let n = Int(((TR_BEFORE + TR_AFTER) * TR_HZ).rounded())
        for k in 0..<n {
            let t = s.hit - TR_BEFORE + Double(k) / TR_HZ
            while j < S.count - 2 && S[j + 1].t < t { j += 1 }
            var v = 0.0
            if t >= S[0].t && t <= S[S.count - 1].t {
                let A = S[j], B = S[Swift.min(j + 1, S.count - 1)]
                let f = B.t > A.t ? Swift.max(0, Swift.min(1, (t - A.t) / (B.t - A.t))) : 0
                v = proj(A) + (proj(B) - proj(A)) * f
            }
            out.append(Int((sg * v * 100).rounded()))
        }
        return out
    }
    /// v329 high-fidelity stroke: the whole stroke (start − 0.15 s → finish + 0.15 s) at 200 a second with 10 ms smoothing, turn speed along
    /// its own axis (back = plus) in hundredths of a rad/s, and the indices of start, top, strike, finish. Same as hifi() in tempo-core.js.
    struct HiFi { var hz: Int; var s: [Int]; var i: [Int] }
    static let HF_HZ = 200.0, HF_PAD = 0.15, HF_SMOOTH = 0.01
    static func smoothW(_ S: [MotionSample], _ w: Double) -> [MotionSample] {
        var out: [MotionSample] = []; out.reserveCapacity(S.count)
        var j0 = 0, sx = 0.0, sy = 0.0, sz = 0.0
        for i in 0..<S.count {
            sx += S[i].x; sy += S[i].y; sz += S[i].z
            while S[i].t - S[j0].t > w { sx -= S[j0].x; sy -= S[j0].y; sz -= S[j0].z; j0 += 1 }
            let n = Double(i - j0 + 1)
            out.append(MotionSample(t: (S[i].t + S[j0].t) / 2, x: sx / n, y: sy / n, z: sz / n))
        }
        return out
    }
    static func hifi(gyro: [MotionSample], stroke s: TempoStroke) -> HiFi? {
        guard gyro.count >= 10 else { return nil }
        let S = smoothW(gyro, HF_SMOOTH)
        var a = 0, b = S.count - 1
        while a < S.count - 1 && S[a].t < s.start { a += 1 }
        while b > 0 && S[b].t > s.finish { b -= 1 }
        guard b > a else { return nil }
        let u = axis(S, a, b)
        let proj = { (x: MotionSample) -> Double in x.x * u[0] + x.y * u[1] + x.z * u[2] }
        var sum = 0.0, i = a
        while i <= b && S[i].t <= s.top { sum += proj(S[i]); i += 1 }
        let sg = sum < 0 ? -1.0 : 1.0, t0 = s.start - HF_PAD
        let n = Int(((s.finish - s.start + 2 * HF_PAD) * HF_HZ).rounded())
        guard n <= 1200 else { return nil }
        var out: [Int] = [], j = 0
        for k in 0..<n {
            let t = t0 + Double(k) / HF_HZ
            while j < S.count - 2 && S[j + 1].t < t { j += 1 }
            var v = 0.0
            if t >= S[0].t && t <= S[S.count - 1].t {
                let A = S[j], B = S[Swift.min(j + 1, S.count - 1)]
                let f = B.t > A.t ? Swift.max(0, Swift.min(1, (t - A.t) / (B.t - A.t))) : 0
                v = proj(A) + (proj(B) - proj(A)) * f
            }
            out.append(Int((sg * v * 100).rounded()))
        }
        let ix = { (t: Double) -> Int in Swift.max(0, Swift.min(n - 1, Int(((t - t0) * HF_HZ).rounded()))) }
        return HiFi(hz: Int(HF_HZ), s: out, i: [ix(s.start), ix(s.top), ix(s.hit), ix(s.finish)])
    }
    /// v334 (Validate): the accelerometer jolt around one stroke, start − 0.15 s → finish + 0.15 s at 400 a second, each slot the biggest
    /// jolt in it in thousandths of a g; thr = the spike detect() needs, pk = the biggest jolt after the top. Same as jolt() in tempo-core.js.
    struct Jolt { var hz: Int; var j: [Int]; var i: [Int]; var thr: Int; var pk: Int }
    static let JT_HZ = 400.0, JT_PAD = 0.15, JT_MAXN = 2400
    static func jolt(acc: [MotionSample], stroke s: TempoStroke) -> Jolt? {
        guard acc.count >= 10 else { return nil }
        let t0 = s.start - JT_PAD, t1 = s.finish + JT_PAD
        let n = Int(((t1 - t0) * JT_HZ).rounded())
        guard n >= 10 && n <= JT_MAXN else { return nil }
        var out = [Int](repeating: 0, count: n), J: [Double] = []
        for k in 1..<acc.count {
            let x = acc[k], w = acc[k - 1]
            if x.t < t0 || x.t > t1 { continue }
            let dx = x.x - w.x, dy = x.y - w.y, dz = x.z - w.z
            let j = (dx * dx + dy * dy + dz * dz).squareRoot()
            let idx = Int(((x.t - t0) * JT_HZ).rounded(.down))
            if idx >= 0 && idx < n { out[idx] = Swift.max(out[idx], Int((j * 1000).rounded())) }
            if x.t >= s.top + 0.05 && x.t <= s.finish { J.append(j) }
        }
        let sorted = J.sorted()
        let med = sorted.isEmpty ? 0.0 : sorted[sorted.count / 2]
        let thr = Swift.max(IMP_MIN_G, IMP_X * med)
        let ix = { (t: Double) -> Int in Swift.max(0, Swift.min(n - 1, Int(((t - t0) * JT_HZ).rounded()))) }
        let a = ix(s.top + 0.05), b = ix(s.finish)
        var pk = a
        if a <= b { for k in a...b where out[k] > out[pk] { pk = k } }
        return Jolt(hz: Int(JT_HZ), j: out, i: [ix(s.start), ix(s.top), ix(s.hit), ix(s.finish)], thr: Int((thr * 1000).rounded()), pk: pk)
    }
    /// v339: how much of the turning (start → finish) is around the stroke's main axis, 0–1. Same as plane() in tempo-core.js.
    static func plane(gyro: [MotionSample], stroke s: TempoStroke) -> Double? {
        guard gyro.count >= 10 else { return nil }
        let S = smooth(gyro)
        var a = 0, b = S.count - 1
        while a < S.count - 1 && S[a].t < s.start { a += 1 }
        while b > 0 && S[b].t > s.finish { b -= 1 }
        guard b > a else { return nil }
        let u = axis(S, a, b)
        var on = 0.0, all = 0.0
        for i in a...b { let d = S[i].x * u[0] + S[i].y * u[1] + S[i].z * u[2]; on += d * d; all += S[i].x * S[i].x + S[i].y * S[i].y + S[i].z * S[i].z }
        return all > 0 ? r2(on / all) : nil
    }
    static func r2(_ v: Double) -> Double { (v * 100).rounded() / 100 }
    static func r3(_ v: Double) -> Double { (v * 1000).rounded() / 1000 }
}

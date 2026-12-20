// StrokeWise v309 (v371: the saved paid-through date belongs to the Apple ID that bought it; v361: subscription check fallbacks + Keychain paid-through date; v367: the 1-month free trial – Apple's introductory offer,
// set in App Store Connect, replaces the 5 free rounds) – the subscription (StoreKit 2, no server) and a small Keychain store.
// The web app asks through the plugin (StrokewiseWatchPlugin: store* / keychain*), wrapped as window.STROKEWISE_STORE in native/native.js.
// StoreKit 2 checks Apple's signed transactions on the phone, works offline, and restores on a new iPhone with the same Apple ID.
// Only on when the build turns it on (Info.plist StrokewisePaywall = true, set by native/ios-setup.sh with STROKEWISE_PAYWALL=1).
import Foundation
import StoreKit
import Security
import UIKit

final class StrokewiseStore {
    static let shared = StrokewiseStore()
    static var enabled: Bool { (Bundle.main.object(forInfoDictionaryKey: "StrokewisePaywall") as? Bool) == true }
    static let monthlyID = "com.strokewise.app.monthly"
    /// v361: the paid-through date (ms since 1970) of the last verified subscription transaction, kept in the Keychain so an empty
    /// StoreKit check (seen on TestFlight, iOS 27.2: currentEntitlements empty right after a verified purchase) can't drop a paying user to free.
    static let expiryKey = "subscriptionExpiresMs"
    /// v371: which Apple ID that date belongs to (AppTransaction.appTransactionID – one per Apple ID per app, iOS 18.4+), so the next person
    /// to use a shared or handed-down iPhone doesn't inherit it. Empty = saved before v371 / older iOS.
    static let expiryOwnerKey = "subscriptionExpiresOwner"
    var onChange: (() -> Void)?
    private var updates: Task<Void, Never>?

    /// Listen for renewals, cancellations, refunds and purchases made elsewhere (Ask to Buy, another device) while the app runs.
    func start() {
        guard updates == nil else { return }
        updates = Task.detached { [weak self] in
            for await result in Transaction.updates {
                if case .verified(let t) = result {
                    await t.finish()
                    if t.productID == StrokewiseStore.monthlyID { if t.revocationDate != nil { StrokewiseStore.clearExpiry() } else if let e = t.expirationDate { StrokewiseStore.saveExpiry(e) } } // v361
                }
                await MainActor.run { self?.onChange?() }
            }
        }
    }

    func products(_ ids: [String]) async throws -> [[String: Any]] {
        let list = try await Product.products(for: ids)
        var out: [[String: Any]] = []
        for p in list {
            var o: [String: Any] = ["id": p.id, "displayPrice": p.displayPrice, "displayName": p.displayName, "description": p.description]
            if let s = p.subscription {
                o["unit"] = Self.unit(s.subscriptionPeriod.unit); o["count"] = s.subscriptionPeriod.value
                // v367: the free trial (introductory offer) and whether this Apple ID can still have it (Apple gives it once per subscription group)
                if let io = s.introductoryOffer, io.paymentMode == .freeTrial {
                    o["trialUnit"] = Self.unit(io.period.unit); o["trialCount"] = io.period.value
                    o["trialEligible"] = await s.isEligibleForIntroOffer
                }
            }
            out.append(o)
        }
        return out
    }

    /// v324 (Scott, Dec 12): the purchase is tied to the app's window. Without it, newer iOS can't show Apple's purchase sheet –
    /// it asked for the Apple ID password, showed no sheet, and came back "cancelled".
    func purchase(_ id: String, in scene: UIWindowScene?) async throws -> [String: Any] {
        guard let p = try await Product.products(for: [id]).first else {
            throw NSError(domain: "StrokewiseStore", code: 1, userInfo: [NSLocalizedDescriptionKey: "The subscription isn't available right now."])
        }
        let r: Product.PurchaseResult
        if #available(iOS 17.0, *), let scene = scene { r = try await p.purchase(confirmIn: scene) } else { r = try await p.purchase() }
        switch r {
        case .success(let v):
            switch v {
            case .verified(let t):
                // v361: answer from the verified transaction itself – don't ask currentEntitlements, which can still be empty here
                await t.finish()
                var o: [String: Any] = ["result": "purchased", "active": t.revocationDate == nil, "productId": t.productID, "trial": t.offerType == .introductory]
                if let e = t.expirationDate { o["expires"] = e.timeIntervalSince1970 * 1000; o["active"] = t.revocationDate == nil && e > Date(); Self.saveExpiry(e) }
                return o
            case .unverified: return ["result": "unverified", "active": false]
            }
        case .userCancelled: return ["result": "cancelled", "active": false]
        case .pending: return ["result": "pending", "active": false]     // Ask to Buy / a payment that needs approval
        @unknown default: return ["result": "unknown", "active": false]
        }
    }

    /// The active auto-renewing subscription, if any (verified by StoreKit; refunded / revoked ones don't count).
    /// v361: 1) Transaction.currentEntitlements; 2) if that is empty, the product's subscription status and Transaction.latest(for:);
    /// 3) if both find nothing, the paid-through date saved in the Keychain, until that date. A revoked (refunded) transaction clears it.
    func entitlement() async -> [String: Any] {
        let now = Date()
        for await result in Transaction.currentEntitlements {
            guard case .verified(let t) = result, t.productType == .autoRenewable, t.revocationDate == nil else { continue }
            if let e = t.expirationDate, e <= now { continue }
            return Self.active(t.productID, t.expirationDate, source: "entitlements", trial: t.offerType == .introductory)
        }
        var revoked = false
        // 2a) the subscription group's status: each status carries its own signed transaction and renewal state
        if let p = try? await Product.products(for: [Self.monthlyID]).first, let statuses = try? await p.subscription?.status {
            let ok: [Product.SubscriptionInfo.RenewalState] = [.subscribed, .inGracePeriod, .inBillingRetryPeriod]
            for st in statuses {
                guard case .verified(let t) = st.transaction else { continue }
                if t.revocationDate != nil { revoked = true; continue }
                guard ok.contains(st.state) else { continue }
                var exp = t.expirationDate
                // in the grace period Apple keeps access open past the transaction's date, until the grace period ends
                if st.state == .inGracePeriod, case .verified(let ri) = st.renewalInfo, let g = ri.gracePeriodExpirationDate { exp = max(exp ?? g, g) }
                if let e = exp, e > now { return Self.active(t.productID, e, source: "status", trial: t.offerType == .introductory) }
            }
        }
        // 2b) the latest transaction for the product
        if let r = await Transaction.latest(for: Self.monthlyID), case .verified(let t) = r {
            if t.revocationDate != nil { revoked = true }
            else if let e = t.expirationDate, e > now { return Self.active(t.productID, e, source: "latest", trial: t.offerType == .introductory) }
        }
        if revoked { Self.clearExpiry(); return ["active": false, "revoked": true] }
        // 3) the Keychain: paid through a date we saw on a verified transaction – v371: only for the Apple ID that bought it
        if let ms = Double(StrokewiseKeychain.get(Self.expiryKey) ?? ""), ms > now.timeIntervalSince1970 * 1000 {
            let who = StrokewiseKeychain.get(Self.expiryOwnerKey) ?? ""
            if who.isEmpty { return ["active": true, "productId": Self.monthlyID, "expires": ms, "source": "keychain"] }   // saved before v371
            if let me = await Self.appleAccountID() {
                if me == who { return ["active": true, "productId": Self.monthlyID, "expires": ms, "source": "keychain"] }
                Self.clearExpiry()   // another Apple ID on this iPhone (shared or handed-down phone) – its date isn't theirs
            } else {
                // couldn't tell who is signed in (offline, App Store not answering): don't drop a paying user to free
                return ["active": true, "productId": Self.monthlyID, "expires": ms, "source": "keychain"]
            }
        }
        return ["active": false]
    }

    /// Restore Purchases (Apple requires the button): ask the App Store to sync, then check again.
    /// v361: AppStore.sync() can throw (SKInternalErrorDomain 14 on TestFlight) – still run the check, and only fail if it finds nothing.
    func restore() async throws -> [String: Any] {
        var syncError: Error?
        do { try await AppStore.sync() } catch { syncError = error }
        let o = await entitlement()
        if (o["active"] as? Bool) == true { return o }
        if let e = syncError { throw e }
        return o
    }

    private static func active(_ productId: String, _ exp: Date?, source: String, trial: Bool = false) -> [String: Any] {
        var o: [String: Any] = ["active": true, "productId": productId, "source": source, "trial": trial]
        if let e = exp { o["expires"] = e.timeIntervalSince1970 * 1000; saveExpiry(e) }
        return o
    }
    /// Only ever moves the saved date later (a renewal); a refund clears it.
    static func saveExpiry(_ e: Date) {
        let ms = e.timeIntervalSince1970 * 1000
        Task {
            let S = StrokewiseStore.self
            let me = await S.appleAccountID()
            let who = StrokewiseKeychain.get(S.expiryOwnerKey) ?? ""
            // the same Apple ID (or unknown): only ever move the date later; a different Apple ID: replace it
            if let old = Double(StrokewiseKeychain.get(S.expiryKey) ?? ""), old >= ms, me == nil || who.isEmpty || who == me { return }
            StrokewiseKeychain.set(S.expiryKey, String(Int64(ms)))
            if let me = me { StrokewiseKeychain.set(S.expiryOwnerKey, me) }
        }
    }
    static func clearExpiry() { StrokewiseKeychain.set(expiryKey, "0"); StrokewiseKeychain.set(expiryOwnerKey, "") }

    /// v371: an id for the Apple ID signed in to the App Store on this iPhone – the same for every install by that Apple ID, different for
    /// another Apple ID. Nil when it can't be told (iOS before 18.4, offline, not signed in).
    /// Asked at most once per launch (the answer, or that there wasn't one, is kept): the App Store may ask to sign in when it has nothing cached.
    static func appleAccountID() async -> String? { await AccountIDCache.shared.get() }

    private static func unit(_ u: Product.SubscriptionPeriod.Unit) -> String {
        switch u { case .day: return "day"; case .week: return "week"; case .month: return "month"; case .year: return "year"; @unknown default: return "month" }
    }
}

private actor AccountIDCache {
    static let shared = AccountIDCache()
    private var asked = false
    private var value: String?
    func get() async -> String? {
        if asked { return value }
        asked = true
        guard #available(iOS 18.4, *) else { return nil }
        if let r = try? await AppTransaction.shared, case .verified(let a) = r { value = a.appTransactionID }
        return value
    }
}

/// A tiny Keychain store: survives deleting and reinstalling the app (unlike the web view's storage), so the free-round count can't be reset that way.
enum StrokewiseKeychain {
    private static let service = "com.strokewise.app"
    static func get(_ key: String) -> String? {
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: key,
                                kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne]
        var out: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let d = out as? Data else { return nil }
        return String(data: d, encoding: .utf8)
    }
    @discardableResult static func set(_ key: String, _ value: String) -> Bool {
        let base: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: key]
        let data = Data(value.utf8)
        let st = SecItemUpdate(base as CFDictionary, [kSecValueData as String: data] as CFDictionary)
        if st == errSecItemNotFound {
            var add = base; add[kSecValueData as String] = data; add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
            return SecItemAdd(add as CFDictionary, nil) == errSecSuccess
        }
        return st == errSecSuccess
    }
}

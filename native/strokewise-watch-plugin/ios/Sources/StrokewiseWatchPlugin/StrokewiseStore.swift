// StrokeWise v309 – the subscription (StoreKit 2, no server) and a Keychain counter for the free rounds.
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
    var onChange: (() -> Void)?
    private var updates: Task<Void, Never>?

    /// Listen for renewals, cancellations, refunds and purchases made elsewhere (Ask to Buy, another device) while the app runs.
    func start() {
        guard updates == nil else { return }
        updates = Task.detached { [weak self] in
            for await result in Transaction.updates {
                if case .verified(let t) = result { await t.finish() }
                await MainActor.run { self?.onChange?() }
            }
        }
    }

    func products(_ ids: [String]) async throws -> [[String: Any]] {
        let list = try await Product.products(for: ids)
        return list.map { p in
            var o: [String: Any] = ["id": p.id, "displayPrice": p.displayPrice, "displayName": p.displayName, "description": p.description]
            if let s = p.subscription { o["unit"] = Self.unit(s.subscriptionPeriod.unit); o["count"] = s.subscriptionPeriod.value }
            return o
        }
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
            case .verified(let t): await t.finish(); var o = await entitlement(); o["result"] = "purchased"; return o
            case .unverified: return ["result": "unverified", "active": false]
            }
        case .userCancelled: return ["result": "cancelled", "active": false]
        case .pending: return ["result": "pending", "active": false]     // Ask to Buy / a payment that needs approval
        @unknown default: return ["result": "unknown", "active": false]
        }
    }

    /// The active auto-renewing subscription, if any (verified by StoreKit; refunded / revoked ones don't count).
    func entitlement() async -> [String: Any] {
        for await result in Transaction.currentEntitlements {
            guard case .verified(let t) = result, t.productType == .autoRenewable, t.revocationDate == nil else { continue }
            var o: [String: Any] = ["active": true, "productId": t.productID]
            if let e = t.expirationDate { o["expires"] = e.timeIntervalSince1970 * 1000 }
            return o
        }
        return ["active": false]
    }

    /// Restore Purchases (Apple requires the button): ask the App Store to sync, then check again.
    func restore() async throws -> [String: Any] {
        try await AppStore.sync()
        return await entitlement()
    }

    private static func unit(_ u: Product.SubscriptionPeriod.Unit) -> String {
        switch u { case .day: return "day"; case .week: return "week"; case .month: return "month"; case .year: return "year"; @unknown default: return "month" }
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

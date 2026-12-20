// StrokeWise – the Capacitor plugin the web app talks to (registerPlugin('StrokewiseWatch') in native/watch.js).
import Foundation
import Capacitor
import UIKit
import StoreKit
import SafariServices

@objc(StrokewiseWatchPlugin)
public class StrokewiseWatchPlugin: CAPPlugin, CAPBridgedPlugin, StrokewiseWatchListener {
    public let identifier = "StrokewiseWatchPlugin"
    public let jsName = "StrokewiseWatch"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getInfo", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pushState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getPending", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "ack", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startWatchApp", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "appleAvailable", returnType: CAPPluginReturnPromise),   // v305 Sign in with Apple
        CAPPluginMethod(name: "appleSignIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "storeAvailable", returnType: CAPPluginReturnPromise),   // v309 subscription (StrokewiseStore.swift)
        CAPPluginMethod(name: "storeProducts", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "storePurchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "storeEntitlement", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "storeRestore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "storeManage", returnType: CAPPluginReturnPromise),     // v370 Apple's own Manage / Cancel sheet
        CAPPluginMethod(name: "openPage", returnType: CAPPluginReturnPromise),        // v371 Terms / Privacy / guide in an in-app browser sheet
        CAPPluginMethod(name: "keychainGet", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "keychainSet", returnType: CAPPluginReturnPromise)
    ]

    override public func load() {
        if StrokewiseStore.enabled {   // v309: renewals / cancellations while the app runs → "storeChange" for the web app
            StrokewiseStore.shared.onChange = { [weak self] in self?.notifyListeners("storeChange", data: [:]) }
            StrokewiseStore.shared.start()
        }
        StrokewiseWatchBridge.shared.listener = self
        StrokewiseWatchBridge.shared.activate()   // a no-op when AppDelegate already did
    }

    @objc func getInfo(_ call: CAPPluginCall) {
        call.resolve(StrokewiseWatchBridge.shared.info())
    }
    @objc func pushState(_ call: CAPPluginCall) {
        guard let json = call.getString("json") else { call.reject("json is required"); return }
        StrokewiseWatchBridge.shared.pushState(json)
        call.resolve()
    }
    @objc func getPending(_ call: CAPPluginCall) {
        call.resolve(["items": StrokewiseWatchBridge.shared.pending()])
    }
    @objc func ack(_ call: CAPPluginCall) {
        let qids = (call.getArray("qids") as? [String]) ?? []
        StrokewiseWatchBridge.shared.ack(qids)
        call.resolve()
    }

    /// A round just started: wake the watch app (and ask for Health access the first time). Always resolves; ok/reason say how it went.
    @objc func startWatchApp(_ call: CAPPluginCall) {
        StrokewiseWatchLauncher.shared.launch { result in call.resolve(result) }
    }

    // MARK: v305 Sign in with Apple (StrokewiseAppleSignIn.swift) – the web app hands the result to Firebase
    @objc func appleAvailable(_ call: CAPPluginCall) {
        call.resolve(["available": StrokewiseAppleSignIn.available])
    }
    @objc func appleSignIn(_ call: CAPPluginCall) {
        guard StrokewiseAppleSignIn.available else { call.reject("Sign in with Apple is not set up in this build", "unavailable"); return }
        guard let nonce = call.getString("nonce"), !nonce.isEmpty else { call.reject("nonce is required"); return }
        DispatchQueue.main.async {
            StrokewiseAppleSignIn.shared.start(nonce: nonce, window: self.bridge?.webView?.window) { result in
                switch result {
                case .success(let out): call.resolve(out)
                case .failure(let e):
                    let ns = e as NSError
                    call.reject(ns.code == 1001 ? "canceled" : e.localizedDescription, ns.code == 1001 ? "cancel" : String(ns.code))
                }
            }
        }
    }

    // MARK: v309 subscription + Keychain (StrokewiseStore.swift)
    @objc func storeAvailable(_ call: CAPPluginCall) { call.resolve(["available": StrokewiseStore.enabled]) }
    @objc func storeProducts(_ call: CAPPluginCall) {
        let ids = (call.getArray("ids") as? [String]) ?? []
        Task { do { call.resolve(["products": try await StrokewiseStore.shared.products(ids)]) } catch { call.reject(error.localizedDescription) } }
    }
    @objc func storePurchase(_ call: CAPPluginCall) {
        guard let id = call.getString("id") else { call.reject("id is required"); return }
        // v324: hand StoreKit the window the app is showing, so Apple's purchase sheet can appear on it
        Task { @MainActor in
            let scene = self.bridge?.viewController?.view.window?.windowScene
                ?? UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first { $0.activationState == .foregroundActive }
            do { call.resolve(try await StrokewiseStore.shared.purchase(id, in: scene)) } catch { call.reject(error.localizedDescription) }
        }
    }
    @objc func storeEntitlement(_ call: CAPPluginCall) { Task { call.resolve(await StrokewiseStore.shared.entitlement()) } }
    @objc func storeRestore(_ call: CAPPluginCall) {
        Task { do { call.resolve(try await StrokewiseStore.shared.restore()) } catch { call.reject(error.localizedDescription) } }
    }
    /// v370 (Scott, Dec 19): Apple's in-app subscription sheet (with Cancel). The web page (apps.apple.com/account/subscriptions) only lists
    /// App Store purchases, so a TestFlight subscription had no Cancel there; this sheet shows TestFlight and App Store subscriptions alike.
    @objc func storeManage(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard let scene = self.bridge?.viewController?.view.window?.windowScene
                ?? UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }).first(where: { $0.activationState == .foregroundActive }) else {
                call.reject("No window to show the subscription sheet on."); return
            }
            do { try await AppStore.showManageSubscriptions(in: scene); call.resolve([:]) } catch { call.reject(error.localizedDescription) }
        }
    }
    /// v371: Terms, Privacy, Support and the guide open in Safari's in-app sheet (Done brings you straight back), instead of replacing the app's page.
    @objc func openPage(_ call: CAPPluginCall) {
        guard let s = call.getString("url"), let url = URL(string: s), ["https", "http"].contains(url.scheme?.lowercased() ?? "") else { call.reject("Not a web address"); return }
        DispatchQueue.main.async {
            guard let vc = self.bridge?.viewController else { call.reject("No window"); return }
            let sf = SFSafariViewController(url: url)
            sf.dismissButtonStyle = .done
            vc.present(sf, animated: true) { call.resolve([:]) }
        }
    }
    @objc func keychainGet(_ call: CAPPluginCall) {
        guard let k = call.getString("key") else { call.reject("key is required"); return }
        if let v = StrokewiseKeychain.get(k) { call.resolve(["value": v]) } else { call.resolve([:]) }
    }
    @objc func keychainSet(_ call: CAPPluginCall) {
        guard let k = call.getString("key"), let v = call.getString("value") else { call.reject("key and value are required"); return }
        call.resolve(["ok": StrokewiseKeychain.set(k, v)])
    }

    // MARK: StrokewiseWatchListener (called on WatchConnectivity's queue)
    public func watchQueued() { DispatchQueue.main.async { self.notifyListeners("watchMessage", data: [:]) } }
    public func watchHello() { DispatchQueue.main.async { self.notifyListeners("watchHello", data: [:]) } }
    public func watchReachability(_ reachable: Bool) { DispatchQueue.main.async { self.notifyListeners("watchReachability", data: ["reachable": reachable]) } }
}

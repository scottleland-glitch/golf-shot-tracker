// StrokeWise – the Capacitor plugin the web app talks to (registerPlugin('StrokewiseWatch') in native/watch.js).
import Foundation
import Capacitor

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
        CAPPluginMethod(name: "appleSignIn", returnType: CAPPluginReturnPromise)
    ]

    override public func load() {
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

    // MARK: StrokewiseWatchListener (called on WatchConnectivity's queue)
    public func watchQueued() { DispatchQueue.main.async { self.notifyListeners("watchMessage", data: [:]) } }
    public func watchHello() { DispatchQueue.main.async { self.notifyListeners("watchHello", data: [:]) } }
    public func watchReachability(_ reachable: Bool) { DispatchQueue.main.async { self.notifyListeners("watchReachability", data: ["reachable": reachable]) } }
}

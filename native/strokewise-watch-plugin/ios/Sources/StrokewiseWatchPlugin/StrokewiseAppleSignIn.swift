// StrokeWise v305 – Sign in with Apple for the web app (window.STROKEWISE_AUTH.apple in native/native.js → Firebase signInWithIdp in sync.js).
// Asks for name + email; the web app passes the SHA-256 of a one-time nonce (Firebase checks the raw one). Returns Apple's identity token and
// a fresh authorization code – the code is what Firebase needs to revoke the Apple token when the account is deleted (App Store 5.1.1(v)).
// Only offered when the build turned it on (Info.plist StrokewiseAppleSignIn = true, set by native/ios-setup.sh with STROKEWISE_APPLE_SIGNIN=1),
// because the App ID needs the Sign in with Apple capability and the entitlement, or signing fails.
import Foundation
import AuthenticationServices
import UIKit

final class StrokewiseAppleSignIn: NSObject, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    static let shared = StrokewiseAppleSignIn()
    private var done: ((Result<[String: Any], Error>) -> Void)?
    private weak var window: UIWindow?

    static var available: Bool { (Bundle.main.object(forInfoDictionaryKey: "StrokewiseAppleSignIn") as? Bool) == true }

    func start(nonce: String, window: UIWindow?, done: @escaping (Result<[String: Any], Error>) -> Void) {
        self.done = done
        self.window = window
        let request = ASAuthorizationAppleIDProvider().createRequest()
        request.requestedScopes = [.fullName, .email]
        request.nonce = nonce
        let controller = ASAuthorizationController(authorizationRequests: [request])
        controller.delegate = self
        controller.presentationContextProvider = self
        controller.performRequests()
    }

    func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        return window ?? UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first ?? ASPresentationAnchor()
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        guard let cred = authorization.credential as? ASAuthorizationAppleIDCredential,
              let tokenData = cred.identityToken, let idToken = String(data: tokenData, encoding: .utf8) else {
            finish(.failure(NSError(domain: "StrokewiseAppleSignIn", code: 2, userInfo: [NSLocalizedDescriptionKey: "No identity token from Apple"]))); return
        }
        var out: [String: Any] = ["idToken": idToken, "user": cred.user]
        if let c = cred.authorizationCode, let code = String(data: c, encoding: .utf8) { out["code"] = code }
        if let e = cred.email { out["email"] = e }                        // only on the very first sign-in
        if let g = cred.fullName?.givenName { out["givenName"] = g }
        if let f = cred.fullName?.familyName { out["familyName"] = f }
        finish(.success(out))
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        finish(.failure(error))   // ASAuthorizationError.canceled (1001) when the player closes the sheet
    }

    private func finish(_ r: Result<[String: Any], Error>) {
        let d = done; done = nil
        DispatchQueue.main.async { d?(r) }
    }
}

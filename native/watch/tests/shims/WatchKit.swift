// Linux typecheck stand-in for WatchKit's app delegate + the SwiftUI adaptor for it. Not shipped.
import Foundation
import SwiftUI
import HealthKit
public protocol WKApplicationDelegate: NSObjectProtocol {}
public extension WKApplicationDelegate {
    func applicationDidFinishLaunching() {}
    func handleActiveWorkoutRecovery() {}
    func handle(_ workoutConfiguration: HKWorkoutConfiguration) {}
}
@propertyWrapper public struct WKApplicationDelegateAdaptor<D: WKApplicationDelegate> {
    public var wrappedValue: D { fatalError() }
    public init(_ type: D.Type) {}
}
// v326: haptics (the tempo trainer)
public enum WKHapticType: Int { case notification, directionUp, directionDown, success, failure, retry, start, stop, click }
open class WKInterfaceDevice: NSObject { public static func current() -> WKInterfaceDevice { WKInterfaceDevice() }; open func play(_ type: WKHapticType) {} }

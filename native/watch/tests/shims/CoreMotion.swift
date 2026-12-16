// Linux typecheck stand-in for the parts of CoreMotion the watch uses (v326 putting tempo). Not shipped. Signatures from the watchOS SDK.
import Foundation
public struct CMRotationRate { public var x: Double; public var y: Double; public var z: Double }
public struct CMAcceleration { public var x: Double; public var y: Double; public var z: Double }
open class CMLogItem: NSObject { open var timestamp: TimeInterval { 0 } }
open class CMDeviceMotion: CMLogItem { open var rotationRate: CMRotationRate { fatalError() }; open var userAcceleration: CMAcceleration { fatalError() } }
open class CMAccelerometerData: CMLogItem { open var acceleration: CMAcceleration { fatalError() } }
public typealias CMDeviceMotionHandler = (CMDeviceMotion?, Error?) -> Void
open class CMMotionManager: NSObject {
    public override init() {}
    open var isDeviceMotionAvailable: Bool { false }
    open var deviceMotionUpdateInterval: TimeInterval = 0.01
    open func startDeviceMotionUpdates(to queue: OperationQueue, withHandler handler: @escaping CMDeviceMotionHandler) {}
    open func stopDeviceMotionUpdates() {}
}
@available(watchOS 10.0, *)
open class CMBatchedSensorManager: NSObject {
    public override init() {}
    open class var isDeviceMotionSupported: Bool { false }
    open class var isAccelerometerSupported: Bool { false }
    open func deviceMotionUpdates() -> AsyncThrowingStream<[CMDeviceMotion], Error> { fatalError() }
    open func accelerometerUpdates() -> AsyncThrowingStream<[CMAccelerometerData], Error> { fatalError() }
    open func stopDeviceMotionUpdates() {}
    open func stopAccelerometerUpdates() {}
}

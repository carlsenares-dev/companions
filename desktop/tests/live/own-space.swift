// What the check of the overlays' own Space needs beside the test's windows (own-space.mjs starts it): it looks at the window list all
// the time, has the Dock open and close Mission Control and the like, films the screen, and adds a second display. It reads one JSON
// command a line and answers each with one JSON line. Coordinates are points from the main screen's top-left corner, y down.
// Only on a Mac that GitHub lends out.
import AppKit
import CoreImage
import CoreMedia
import ImageIO
import ScreenCaptureKit

guard ProcessInfo.processInfo.environment["RUNNER_ENVIRONMENT"] == "github-hosted" else {
    FileHandle.standardError.write(Data("only on a Mac that GitHub lends out\n".utf8))
    exit(2)
}

// The system's own clock, as the app's log has it with each line (`qpc`).
func ticks() -> UInt64 { clock_gettime_nsec_np(CLOCK_UPTIME_RAW) }

// ---------- the window list ----------
// Every few ms: the windows of the app and of the test that are on the screen, [number, layer, x, y, width, height], and those that the
// system itself has above all ordinary ones, [program, layer, x, y, width, height]. `looks` has for each look when it was and which of
// `states` was seen.
final class Watch: @unchecked Sendable {
    static let system: Set<String> = ["Dock", "WindowManager"]
    let app: Int
    let test: Int
    private let lock = NSLock()
    private let ended = DispatchSemaphore(value: 0)
    private var over = false
    private var states: [[String: Any]] = []
    private var looks: [[UInt64]] = []

    init(app: Int, test: Int) {
        self.app = app
        self.test = test
    }

    func start() {
        Thread.detachNewThread { [self] in
            var last: String?
            while !isOver() {
                autoreleasepool {
                    let at = ticks(), seen = look()
                    let data = (try? JSONSerialization.data(withJSONObject: seen, options: [.sortedKeys])) ?? Data()
                    let text = String(decoding: data, as: UTF8.self)
                    if text != last { states.append(seen) }
                    last = text
                    looks.append([at, UInt64(states.count - 1)])
                }
                usleep(4000)
            }
            ended.signal()
        }
    }

    private func isOver() -> Bool {
        lock.lock()
        defer { lock.unlock() }
        return over
    }

    private func look() -> [String: Any] {
        let all = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[String: Any]] ?? []
        var ours: [[Double]] = []
        var tests: [[Double]] = []
        var systems: [[Any]] = []
        for one in all {
            let pid = (one[kCGWindowOwnerPID as String] as? NSNumber)?.intValue ?? 0
            let layer = (one[kCGWindowLayer as String] as? NSNumber)?.intValue ?? 0
            let owner = one[kCGWindowOwnerName as String] as? String ?? ""
            let bounds = one[kCGWindowBounds as String] as? [String: Any] ?? [:]
            // (A window can be nowhere for a moment: its place is infinite then, which JSON has no word for.)
            let place = ["X", "Y", "Width", "Height"].map { key -> Double in
                let value = (bounds[key] as? NSNumber)?.doubleValue ?? 0
                return value.isFinite ? value : 0
            }
            let number = (one[kCGWindowNumber as String] as? NSNumber)?.doubleValue ?? 0
            if pid == app { ours.append([number, Double(layer)] + place) }
            if pid == test { tests.append([number, Double(layer)] + place) }
            if Watch.system.contains(owner) && layer > 0 {
                let its: [Any] = [owner, layer, place[0], place[1], place[2], place[3]]
                systems.append(its)
            }
        }
        return ["app": ours, "test": tests, "system": systems, "any": !all.isEmpty]
    }

    func end() -> [String: Any] {
        lock.lock()
        over = true
        lock.unlock()
        ended.wait()
        return ["states": states, "looks": looks]
    }
}

// ---------- the film ----------
// Each new picture of the main screen, at most 30 a second, as a file of its own. (Nothing comes while nothing changes.)
final class Film: NSObject, SCStreamOutput, SCStreamDelegate, @unchecked Sendable {
    let folder: URL
    private let queue = DispatchQueue(label: "film")
    private let context = CIContext()
    private let colors = CGColorSpace(name: CGColorSpace.sRGB) ?? CGColorSpaceCreateDeviceRGB()
    private var capture: SCStream?
    private var frames: [[String: Any]] = []
    private var why: String?

    init(_ folder: String) { self.folder = URL(fileURLWithPath: folder, isDirectory: true) }

    func start() async throws {
        let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true)
        guard let display = content.displays.first(where: { $0.displayID == CGMainDisplayID() }) ?? content.displays.first else {
            throw NSError(domain: "film", code: 1, userInfo: [NSLocalizedDescriptionKey: "there is no display to film"])
        }
        let how = SCStreamConfiguration()
        how.width = display.width
        how.height = display.height
        how.minimumFrameInterval = CMTime(value: 1, timescale: 30)
        how.pixelFormat = kCVPixelFormatType_32BGRA
        how.queueDepth = 8
        let new = SCStream(filter: SCContentFilter(display: display, excludingWindows: []), configuration: how, delegate: self)
        try new.addStreamOutput(self, type: .screen, sampleHandlerQueue: queue)
        try await new.startCapture()
        capture = new
    }

    func stream(_ stream: SCStream, didOutputSampleBuffer sample: CMSampleBuffer, of type: SCStreamOutputType) {
        guard type == .screen, let pixels = CMSampleBufferGetImageBuffer(sample) else { return }
        let time = CMSampleBufferGetPresentationTimeStamp(sample)
        guard time.isNumeric else { return }
        let quality = CIImageRepresentationOption(rawValue: kCGImageDestinationLossyCompressionQuality as String)
        let picture = CIImage(cvPixelBuffer: pixels)
        guard let data = context.jpegRepresentation(of: picture, colorSpace: colors, options: [quality: 0.7]) else { return }
        let file = folder.appendingPathComponent("\(frames.count).jpg")
        do {
            try data.write(to: file)
            frames.append(["at": UInt64(max(0, CMTimeGetSeconds(time)) * 1e9), "file": file.path])
        } catch {
            why = error.localizedDescription
        }
    }

    func stream(_ stream: SCStream, didStopWithError error: Error) {
        let words = error.localizedDescription
        queue.async { [self] in why = words }
    }

    func end() async -> [String: Any] {
        try? await capture?.stopCapture()
        return queue.sync {
            var told: [String: Any] = ["frames": frames]
            if let why { told["why"] = why }
            return told
        }
    }

    // Pictures side by side in one file, each with its words on it.
    static func sheet(_ pictures: [[String: Any]], columns: Int, to file: String) -> String? {
        let images = pictures.compactMap { one -> (NSImage, String)? in
            guard let path = one["file"] as? String, let image = NSImage(contentsOfFile: path) else { return nil }
            return (image, one["words"] as? String ?? "")
        }
        guard let first = images.first?.0, first.size.width > 0, columns > 0 else { return "there are no pictures" }
        let width: CGFloat = 640
        let height = (width * first.size.height / first.size.width).rounded()
        let rows = (images.count + columns - 1) / columns
        guard let sheet = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(width) * columns, pixelsHigh: Int(height) * rows, bitsPerSample: 8,
            samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)
        else { return "there is no room for the sheet" }
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: sheet)
        let look: [NSAttributedString.Key: Any] = [.font: NSFont.boldSystemFont(ofSize: 22), .foregroundColor: NSColor.white, .backgroundColor: NSColor.black]
        for (i, (image, words)) in images.enumerated() {
            let x = CGFloat(i % columns) * width
            let y = CGFloat(rows - 1 - i / columns) * height
            image.draw(in: NSRect(x: x, y: y, width: width, height: height))
            (words as NSString).draw(at: NSPoint(x: x + 6, y: y + height - 32), withAttributes: look)
        }
        NSGraphicsContext.restoreGraphicsState()
        guard let data = sheet.representation(using: .jpeg, properties: [.compressionFactor: 0.8]) else { return "the sheet could not be written" }
        do { try data.write(to: URL(fileURLWithPath: file)) } catch { return error.localizedDescription }
        return nil
    }
}

// ---------- a second display ----------
// The classes are CoreGraphics' own and undocumented. Their names, properties and methods: github.com/Stengo/DeskPad,
// CGVirtualDisplayPrivate.h, and Chromium, ui/display/mac/test/virtual_display_util_mac.mm (which also says that the vendor and the serial
// number must not be 0). It is there for as long as somebody holds it.
enum Second {
    typealias Alloc = @convention(c) (AnyObject, Selector) -> Unmanaged<AnyObject>?
    typealias InitMode = @convention(c) (AnyObject, Selector, UInt, UInt, Double) -> Unmanaged<AnyObject>?
    typealias InitWith = @convention(c) (AnyObject, Selector, AnyObject) -> Unmanaged<AnyObject>?
    typealias Apply = @convention(c) (AnyObject, Selector, AnyObject) -> Bool
    struct Missing: Error { let what: String }

    static func give(_ object: NSObject, _ name: String, _ value: Any) throws {
        let setter = "set\(name.prefix(1).uppercased())\(name.dropFirst()):"
        guard object.responds(to: NSSelectorFromString(setter)) else { throw Missing(what: "there is no \(setter)") }
        object.setValue(value, forKey: name)
    }

    static func make(_ width: Int, _ height: Int) throws -> NSObject {
        guard let descriptorClass = NSClassFromString("CGVirtualDisplayDescriptor") as? NSObject.Type,
            let settingsClass = NSClassFromString("CGVirtualDisplaySettings") as? NSObject.Type,
            let modeClass: AnyClass = NSClassFromString("CGVirtualDisplayMode"),
            let displayClass: AnyClass = NSClassFromString("CGVirtualDisplay"),
            let message = dlsym(UnsafeMutableRawPointer(bitPattern: -2), "objc_msgSend")
        else { throw Missing(what: "there are no classes CGVirtualDisplay") }
        let descriptor = descriptorClass.init()
        try give(descriptor, "queue", DispatchQueue.main)
        try give(descriptor, "name", "Live test")
        try give(descriptor, "maxPixelsWide", width)
        try give(descriptor, "maxPixelsHigh", height)
        try give(descriptor, "sizeInMillimeters", NSValue(size: NSSize(width: 300, height: 190)))
        try give(descriptor, "whitePoint", NSValue(point: NSPoint(x: 0.3125, y: 0.3291)))
        try give(descriptor, "redPrimary", NSValue(point: NSPoint(x: 0.6797, y: 0.3203)))
        try give(descriptor, "greenPrimary", NSValue(point: NSPoint(x: 0.2559, y: 0.6983)))
        try give(descriptor, "bluePrimary", NSValue(point: NSPoint(x: 0.1494, y: 0.0557)))
        try give(descriptor, "vendorID", 505)
        try give(descriptor, "productID", 1)
        try give(descriptor, "serialNum", 1)

        let allocSelector = NSSelectorFromString("alloc")
        let withDescriptor = NSSelectorFromString("initWithDescriptor:")
        let withSize = NSSelectorFromString("initWithWidth:height:refreshRate:")
        let applySelector = NSSelectorFromString("applySettings:")
        guard class_getInstanceMethod(displayClass, withDescriptor) != nil, class_getInstanceMethod(displayClass, applySelector) != nil,
            class_getInstanceMethod(modeClass, withSize) != nil
        else { throw Missing(what: "CGVirtualDisplay or CGVirtualDisplayMode has other methods") }
        let alloc = unsafeBitCast(message, to: Alloc.self)
        // (What alloc gives belongs to us and goes to init, which gives it back: so nothing is taken over in between.)
        guard let rawDisplay = alloc(displayClass as AnyObject, allocSelector),
            let display = unsafeBitCast(message, to: InitWith.self)(rawDisplay.takeUnretainedValue(), withDescriptor, descriptor)?.takeRetainedValue() as? NSObject
        else { throw Missing(what: "no CGVirtualDisplay could be made") }
        guard let rawMode = alloc(modeClass as AnyObject, allocSelector),
            let mode = unsafeBitCast(message, to: InitMode.self)(rawMode.takeUnretainedValue(), withSize, UInt(width), UInt(height), 60)?.takeRetainedValue()
        else { throw Missing(what: "no CGVirtualDisplayMode could be made") }
        let settings = settingsClass.init()
        try give(settings, "hiDPI", 0)
        try give(settings, "modes", [mode])
        guard unsafeBitCast(message, to: Apply.self)(display, applySelector, settings) else { throw Missing(what: "the display did not take its size") }
        return display
    }
}

// ---------- commands ----------
// int CoreDockSendNotification(CFStringRef, int), in HIServices, which AppKit brings along. The same word again closes what it opened.
typealias DockSend = @convention(c) (CFString, Int32) -> Int32
let dockSend = dlsym(UnsafeMutableRawPointer(bitPattern: -2), "CoreDockSendNotification").map { unsafeBitCast($0, to: DockSend.self) }

var watch: Watch?
var film: Film?
var second: NSObject?

func handle(_ c: [String: Any], answer: @escaping ([String: Any]) -> Void) {
    let number = { (key: String) -> Int in (c[key] as? NSNumber)?.intValue ?? 0 }
    switch c["do"] as? String {
    case "clock":
        answer(["clock": ticks()])
    case "watch":
        _ = watch?.end()
        let new = Watch(app: number("app"), test: number("test"))
        watch = new
        new.start()
        answer([:])
    case "watched":
        guard let seen = watch else { return answer(["error": "nothing is watched"]) }
        watch = nil
        answer(seen.end())
    case "dock":
        guard let dockSend, let word = c["word"] as? String else { return answer(["error": "there is no CoreDockSendNotification"]) }
        let at = ticks(), said = dockSend(word as CFString, 0)
        answer(said == 0 ? ["clock": at] : ["error": "the Dock said \(said)"])
    case "film":
        let new = Film(c["folder"] as? String ?? "")
        film = new
        Task.detached {
            var told: [String: Any] = [:]
            do { try await new.start() } catch { told = ["error": error.localizedDescription] }
            let words = told
            DispatchQueue.main.async { answer(words) }
        }
    case "filmed":
        guard let seen = film else { return answer(["error": "nothing is filmed"]) }
        film = nil
        Task.detached {
            let told = await seen.end()
            DispatchQueue.main.async { answer(told) }
        }
    case "sheet":
        let why = Film.sheet(c["pictures"] as? [[String: Any]] ?? [], columns: number("columns"), to: c["to"] as? String ?? "")
        answer(why.map { ["error": $0] } ?? [:])
    // Another display beside the one that is there, or none again.
    case "display":
        if (c["on"] as? NSNumber)?.boolValue ?? false {
            do { second = try Second.make(number("width"), number("height")) } catch let missing as Second.Missing { return answer(["error": missing.what]) } catch { return answer(["error": "\(error)"]) }
        } else {
            second = nil
        }
        answer([:])
    case "quit":
        answer([:])
        exit(0)
    default:
        answer(["error": "unknown command"])
    }
}

func say(_ answer: [String: Any]) {
    guard let data = try? JSONSerialization.data(withJSONObject: answer) else { return }
    FileHandle.standardOutput.write(data + Data([10]))
}

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
Thread.detachNewThread {
    while let line = readLine() {
        guard let command = (try? JSONSerialization.jsonObject(with: Data(line.utf8))) as? [String: Any] else { continue }
        DispatchQueue.main.async {
            handle(command) { answer in say(answer.merging(["n": command["n"] ?? 0]) { a, _ in a }) }
        }
    }
    exit(0)   // the test is gone, and so is this
}
app.run()

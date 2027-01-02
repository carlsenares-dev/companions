// What the check of the overlays' own Space needs beside the test's windows (own-space.mjs starts it): it looks at the window list all
// the time, has the Dock open and close Mission Control and the like, goes from one Space to the next, has the screen saver come and go, and
// films the screen. It reads one JSON command a line and answers each with one JSON line. Coordinates are points from the main screen's top-left corner, y down.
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
    static let system: Set<String> = ["Dock", "WindowManager", "loginwindow"]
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
            // (The screen saver has its window there a while before anybody sees it.)
            let unseen = owner == "loginwindow" && (one[kCGWindowAlpha as String] as? NSNumber)?.doubleValue == 0
            if Watch.system.contains(owner) && layer > 0 && !unseen {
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

// ---------- commands ----------
// int CoreDockSendNotification(CFStringRef, int), in HIServices, which AppKit brings along. The same word again closes what it opened.
typealias DockSend = @convention(c) (CFString, Int32) -> Int32
let dockSend = dlsym(UnsafeMutableRawPointer(bitPattern: -2), "CoreDockSendNotification").map { unsafeBitCast($0, to: DockSend.self) }

// CFArrayRef SLSCopySpaces(int connection, int which), in SkyLight: the numbers of the Spaces there are. 15: also those that are no desktop's.
typealias Connection = @convention(c) () -> Int32
typealias CopySpaces = @convention(c) (Int32, Int32) -> Unmanaged<CFArray>?
func spaces() -> [UInt64]? {
    let library = dlopen("/System/Library/PrivateFrameworks/SkyLight.framework/SkyLight", RTLD_LAZY)
    guard let library, let connection = dlsym(library, "SLSMainConnectionID"), let copy = dlsym(library, "SLSCopySpaces") else { return nil }
    let all = unsafeBitCast(copy, to: CopySpaces.self)(unsafeBitCast(connection, to: Connection.self)(), 15)?.takeRetainedValue()
    return (all as? [NSNumber])?.map { $0.uint64Value }
}

var watch: Watch?
var film: Film?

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
    // To the Space on that side, by the keys for that: control and an arrow. (The fn that macOS has with every arrow is in the shortcut, too.)
    case "turn":
        guard CGPreflightPostEventAccess() else { return answer(["error": "macOS does not let this program type"]) }
        let at = ticks(), source = CGEventSource(stateID: .hidSystemState)
        for down in [true, false] {
            guard let event = CGEvent(keyboardEventSource: source, virtualKey: c["to"] as? String == "left" ? 123 : 124, keyDown: down) else { return answer(["error": "no key could be made"]) }
            event.flags = [.maskControl, .maskSecondaryFn]
            event.post(tap: .cghidEventTap)
            usleep(20000)
        }
        answer(["clock": at])
    case "spaces":
        guard let all = spaces() else { return answer(["error": "the Spaces can't be read"]) }
        answer(["spaces": all])
    case "saver":
        guard c["on"] as? Bool != true else {
            let open = Process()
            open.executableURL = URL(fileURLWithPath: "/usr/bin/open")
            open.arguments = ["/System/Library/CoreServices/ScreenSaverEngine.app"]
            do { try open.run() } catch { return answer(["error": error.localizedDescription]) }
            return answer([:])
        }
        guard CGPreflightPostEventAccess() else { return answer(["error": "macOS does not let this program move the pointer"]) }
        let hand = CGEventSource(stateID: .hidSystemState)
        for i in 0..<8 {
            CGEvent(mouseEventSource: hand, mouseType: .mouseMoved, mouseCursorPosition: CGPoint(x: 300 + 20 * i, y: 300), mouseButton: .left)?.post(tap: .cghidEventTap)
            usleep(60000)
        }
        for down in [true, false] { CGEvent(keyboardEventSource: hand, virtualKey: 53, keyDown: down)?.post(tap: .cghidEventTap) }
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

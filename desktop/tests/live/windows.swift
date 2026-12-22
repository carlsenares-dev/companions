// Ordinary windows for the live test on macOS (tests/live/windows.mjs starts it): it reads one JSON
// command a line and answers each with one JSON line. Coordinates are points from the main
// screen's top-left corner, y down, as in the app. Its windows are plain titled ones filled with
// one color, so a screenshot can tell them.
import AppKit

final class Windows: NSObject, NSWindowDelegate {
    var open: [Int: NSWindow] = [:]
    var fullScreenDone: ((_ why: String?) -> Void)?
    var screen: NSScreen { NSScreen.screens[0] }

    func rect(_ c: [String: Any]) -> NSRect {
        let v = { (key: String) in CGFloat((c[key] as? NSNumber)?.doubleValue ?? 0) }
        return NSRect(x: v("x"), y: screen.frame.height - v("y") - v("height"), width: v("width"), height: v("height"))
    }

    func frame(_ w: NSWindow) -> [String: Any] {
        let f = w.frame
        return ["x": f.minX, "y": screen.frame.height - f.maxY, "width": f.width, "height": f.height]
    }

    func handle(_ c: [String: Any], answer: @escaping ([String: Any]) -> Void) {
        let window = (c["id"] as? NSNumber).flatMap { open[$0.intValue] }
        switch c["do"] as? String {
        case "screen":
            let f = screen.frame, v = screen.visibleFrame
            answer(["width": f.width, "height": f.height, "scale": screen.backingScaleFactor,
                    "work": ["x": v.minX, "y": f.height - v.maxY, "width": v.width, "height": v.height]])
        case "open":
            // An ordinary app from here on, so its windows are like any other app's.
            NSApp.setActivationPolicy(.regular)
            let w = NSWindow(contentRect: .zero, styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
            w.isReleasedWhenClosed = false
            w.collectionBehavior = [.fullScreenPrimary]
            w.backgroundColor = NSColor(srgbRed: 0x2E / 255, green: 0x9E / 255, blue: 0x5B / 255, alpha: 1)
            w.title = "Live test"
            w.delegate = self
            w.setFrame(rect(c), display: true)
            NSApp.activate(ignoringOtherApps: true)
            w.makeKeyAndOrderFront(nil)
            open[w.windowNumber] = w
            answer(["id": w.windowNumber, "frame": frame(w)])
        case "hasKeyboard":
            guard let w = window else { return answer(["error": "no such window"]) }
            answer(["keyboard": NSApp.isActive && w.isKeyWindow])
        case "place":
            guard let w = window else { return answer(["error": "no such window"]) }
            w.setFrame(rect(c), display: true)
            answer(["id": w.windowNumber, "frame": frame(w)])
        case "minimize":
            guard let w = window else { return answer(["error": "no such window"]) }
            w.miniaturize(nil)
            answer([:])
        case "restore":
            guard let w = window else { return answer(["error": "no such window"]) }
            NSApp.activate(ignoringOtherApps: true)
            w.deminiaturize(nil)
            w.makeKeyAndOrderFront(nil)
            answer(["id": w.windowNumber, "frame": frame(w)])
        case "close":
            guard let w = window else { return answer(["error": "no such window"]) }
            open[w.windowNumber] = nil
            w.close()
            answer([:])
        case "fullScreen":
            guard let w = window else { return answer(["error": "no such window"]) }
            NSApp.activate(ignoringOtherApps: true)
            w.makeKeyAndOrderFront(nil)
            // Whether it is now, whatever was asked: `full`, and `why` when the system refused.
            fullScreenDone = { [unowned self] why in
                answer(["id": w.windowNumber, "frame": self.frame(w), "full": w.styleMask.contains(.fullScreen)].merging(why.map { ["why": $0] } ?? [:]) { a, _ in a })
            }
            w.toggleFullScreen(nil)
        case "quit":
            answer([:])
            exit(0)
        default:
            answer(["error": "unknown command"])
        }
    }

    func done(_ why: String?) { fullScreenDone?(why); fullScreenDone = nil }
    func windowDidEnterFullScreen(_ notification: Notification) { done(nil) }
    func windowDidExitFullScreen(_ notification: Notification) { done(nil) }
    func windowDidFailToEnterFullScreen(_ window: NSWindow) { done("macOS did not let it in") }
    func windowDidFailToExitFullScreen(_ window: NSWindow) { done("macOS did not let it out") }
}

func say(_ answer: [String: Any]) {
    guard let data = try? JSONSerialization.data(withJSONObject: answer) else { return }
    FileHandle.standardOutput.write(data + Data([10]))
}

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let windows = Windows()
Thread.detachNewThread {
    while let line = readLine() {
        guard let command = (try? JSONSerialization.jsonObject(with: Data(line.utf8))) as? [String: Any] else { continue }
        DispatchQueue.main.async {
            windows.handle(command) { answer in say(answer.merging(["n": command["n"] ?? 0]) { a, _ in a }) }
        }
    }
    exit(0)   // the test is gone, and so are its windows
}
app.run()

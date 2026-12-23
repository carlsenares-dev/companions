// Ordinary windows for the live test on macOS (tests/live/windows.mjs starts it): it reads one JSON
// command a line and answers each with one JSON line. Coordinates are points from the main
// screen's top-left corner, y down, as in the app. Its windows are plain titled ones filled with
// one color, so a screenshot can tell them. It also moves the real pointer and presses its button, and
// counts the presses its windows get, and notes how late one of them comes to its turn. One can have a text
// that is scrolled.
import AppKit

// The system's own clock, as the app's log has it with each line (`qpc`).
func ticks() -> UInt64 { clock_gettime_nsec_np(CLOCK_UPTIME_RAW) }

let green = NSColor(srgbRed: 0x2E / 255, green: 0x9E / 255, blue: 0x5B / 255, alpha: 1)

// What a watched window draws anew.
final class Face: NSView {
    override func draw(_ dirty: NSRect) {
        green.setFill()
        dirty.fill()
    }
}

// How late a window is that wants to be drawn anew every 33 ms, as one of somebody at the computer is: for each time
// how many ms after it was due its turn came, and how many until its picture was with the system.
final class Watch {
    static let every: UInt64 = 33_000_000
    let began = ticks()
    let timer = DispatchSource.makeTimerSource(flags: .strict, queue: .main)
    let face: Face
    // (Without this macOS lets the timers of an app that seems to do nothing come together, later.)
    let awake = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .latencyCritical], reason: "Live test")
    var late: [[Double]] = []

    init(_ window: NSWindow) {
        face = Face(frame: window.contentView!.bounds)
        face.autoresizingMask = [.width, .height]
        window.contentView!.addSubview(face)
        var due = began + Watch.every
        timer.schedule(deadline: DispatchTime(uptimeNanoseconds: due), repeating: .nanoseconds(Int(Watch.every)), leeway: .nanoseconds(0))
        timer.setEventHandler { [unowned self] in
            let now = ticks(), after = { (t: UInt64) in t > due ? (Double(t - due) / 1e5).rounded() / 10 : 0 }
            face.needsDisplay = true
            window.displayIfNeeded()
            CATransaction.flush()
            late.append([after(now), after(ticks())])
            // (Turns that were missed altogether are this one's lateness, and don't come later.)
            repeat { due += Watch.every } while due <= now
        }
        timer.resume()
    }

    func end() -> [String: Any] {
        timer.cancel()
        face.removeFromSuperview()
        ProcessInfo.processInfo.endActivity(awake)
        return ["from": began, "to": ticks(), "late": late]
    }
}

final class Windows: NSObject, NSWindowDelegate {
    static let font = NSFont.userFixedPitchFont(ofSize: 12) ?? NSFont.systemFont(ofSize: 12)
    var open: [Int: NSWindow] = [:]
    var watch: Watch?
    var fullScreenDone: ((_ why: String?) -> Void)?
    var screen: NSScreen { NSScreen.screens[0] }
    var downs: [Int: Int] = [:], ups: [Int: Int] = [:]   // of the left button, for each window
    var pointer = CGPoint.zero, holding = false          // where the test put the pointer, and whether it holds the button

    // (Seen on its way into the app, so the click that makes a window the active one counts too.)
    func countClicks() {
        NSEvent.addLocalMonitorForEvents(matching: [.leftMouseDown, .leftMouseUp]) { [unowned self] event in
            if event.type == .leftMouseDown { self.downs[event.windowNumber, default: 0] += 1 } else { self.ups[event.windowNumber, default: 0] += 1 }
            return event
        }
    }

    // As the mouse itself does it: the system decides which window gets it.
    func post(_ type: CGEventType) {
        CGEvent(mouseEventSource: CGEventSource(stateID: .hidSystemState), mouseType: type, mouseCursorPosition: pointer, mouseButton: .left)?.post(tap: .cghidEventTap)
    }

    func rect(_ c: [String: Any]) -> NSRect {
        let v = { (key: String) in CGFloat((c[key] as? NSNumber)?.doubleValue ?? 0) }
        return NSRect(x: v("x"), y: screen.frame.height - v("y") - v("height"), width: v("width"), height: v("height"))
    }

    func owner(of window: Int) -> (pid: Int, name: String)? {
        guard let told = (CGWindowListCopyWindowInfo(.optionIncludingWindow, CGWindowID(window)) as? [[String: Any]])?.first,
              let pid = (told[kCGWindowOwnerPID as String] as? NSNumber)?.intValue else { return nil }
        return (pid, told[kCGWindowOwnerName as String] as? String ?? "process \(pid)")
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
            w.backgroundColor = green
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
        case "point":
            pointer = CGPoint(x: (c["x"] as? NSNumber)?.doubleValue ?? 0, y: (c["y"] as? NSNumber)?.doubleValue ?? 0)
            post(holding ? .leftMouseDragged : .mouseMoved)
            answer([:])
        case "button":
            holding = (c["down"] as? NSNumber)?.boolValue ?? false
            post(holding ? .leftMouseDown : .leftMouseUp)
            answer([:])
        case "pointer":
            // Where it is, whoever moved it. (macOS lets only programs that are allowed to do so move it or press
            // its button, and ignores others: without a word, so that is asked here.)
            let at = CGEvent(source: nil)?.location ?? .zero
            answer(["x": at.x, "y": at.y].merging(CGPreflightPostEventAccess() ? [:] : ["why": "macOS does not let this program move it or press its button"]) { a, _ in a })
        // Answers how many ms ago the last input was right before and right after it, asked as the app does it
        // (src-tauri/src/system/macos/session.rs, idle_ms), and whether macOS shows animations: where it doesn't, a web page
        // is told that less motion is wanted.
        case "nudge":
            let idle = { (CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType: CGEventType(rawValue: ~0)!) * 1000).rounded() }, before = idle()
            pointer = CGEvent(source: nil)?.location ?? pointer
            post(.mouseMoved)
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) {   // (until it has come through)
                answer(["idle": [before, idle()], "animations": !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion]
                    .merging(CGPreflightPostEventAccess() ? [:] : ["why": "macOS does not let this program move it or press its button"]) { a, _ in a })
            }
        case "clicks":
            guard let w = window else { return answer(["error": "no such window"]) }
            answer(["down": downs[w.windowNumber] ?? 0, "up": ups[w.windowNumber] ?? 0])
        // Which other window is in front of that one at a point, for the mouse: one that lets clicks through there is none.
        // (`apart`: the app's process, whose windows are passed over.)
        case "over":
            guard let w = window else { return answer(["error": "no such window"]) }
            let at = NSPoint(x: (c["x"] as? NSNumber)?.doubleValue ?? 0, y: screen.frame.height - ((c["y"] as? NSNumber)?.doubleValue ?? 0))
            var front = 0, owner: (pid: Int, name: String)?
            repeat {
                front = NSWindow.windowNumber(at: at, belowWindowWithWindowNumber: front)
                owner = front > 0 ? self.owner(of: front) : nil
            } while front > 0 && owner != nil && owner?.pid == (c["apart"] as? NSNumber)?.intValue
            answer(front == w.windowNumber ? [:] : ["over": owner.map { "a window of \($0.name)" } ?? "nothing of it is there"])
        case "place":
            guard let w = window else { return answer(["error": "no such window"]) }
            w.setFrame(rect(c), display: true)
            answer(["id": w.windowNumber, "frame": frame(w)])
        case "drag":   // as by its title bar: there, at the size it has
            guard let w = window else { return answer(["error": "no such window"]) }
            w.setFrameOrigin(NSPoint(x: rect(c).minX, y: rect(c).minY - w.frame.height))
            answer(["clock": ticks()])
        // A text fills the window, one that could be typed in as in any editor; but nobody is in it.
        case "write":
            guard let w = window, let lines = c["lines"] as? [String] else { return answer(["error": "no such window"]) }
            let scroll = NSTextView.scrollableTextView(), text = scroll.documentView as! NSTextView
            scroll.frame = w.contentView!.bounds
            scroll.autoresizingMask = [.width, .height]
            text.font = Windows.font
            text.string = lines.joined(separator: "\n")
            w.contentView!.addSubview(scroll)
            w.makeFirstResponder(nil)
            answer([:])
        // That line of it (from 0) comes to the top, as far as the text goes. As a program does it: neither the pointer nor
        // the keyboard has a part in it.
        case "scroll":
            guard let scroll = window?.contentView?.subviews.compactMap({ $0 as? NSScrollView }).first, let text = scroll.documentView else { return answer(["error": "no text in that window"]) }
            let line = NSLayoutManager().defaultLineHeight(for: Windows.font), clip = scroll.contentView
            clip.scroll(to: NSPoint(x: 0, y: min(CGFloat((c["line"] as? NSNumber)?.doubleValue ?? 0) * line, max(0, text.frame.height - clip.bounds.height))))
            scroll.reflectScrolledClipView(clip)
            answer(["first": Int((clip.bounds.minY / line).rounded())])
        case "warp":
            pointer = CGPoint(x: (c["x"] as? NSNumber)?.doubleValue ?? 0, y: (c["y"] as? NSNumber)?.doubleValue ?? 0)
            CGWarpMouseCursorPosition(pointer)
            answer(["clock": ticks()])
        case "clock":
            answer(["clock": ticks()])
        case "watch":
            guard let w = window else { return answer(["error": "no such window"]) }
            _ = watch?.end()
            watch = Watch(w)
            answer([:])
        case "watched":
            guard let seen = watch else { return answer(["error": "nothing is watched"]) }
            watch = nil
            answer(seen.end())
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
windows.countClicks()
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

// Ordinary windows for the live test on macOS (tests/live/windows.mjs starts it): it reads one JSON
// command a line and answers each with one JSON line. Coordinates are points from the main
// screen's top-left corner, y down, as in the app. Its windows are plain titled ones filled with
// one color, so a screenshot can tell them. It also moves the real pointer and presses its button, and
// counts the presses its windows get, and notes how late one of them comes to its turn. One can have a text
// that is scrolled. And it reads the system's own window for saving a file above the app's, types into it and presses its
// buttons. For what becomes of a press over something of the app's (presses.mjs) it types, turns the wheel and presses to the
// millisecond, says who is in front, and has a palette and a menu. It says what an app is to macOS, hides it and opens it again, and
// uses its icon in the Dock. For what the app needs (figures-play.mjs) it opens no window: it says every second what goes on at the
// computer.
import AppKit
import IOKit.ps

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

// ---------- what goes on at the computer ----------
// One look at it, null for what macOS doesn't say. It touches nothing.
enum Look {
    static let unknown = NSNull()

    static func now() -> [String: Any] {
        let t = Double(ticks()) / 1e6, idle = CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType: CGEventType(rawValue: ~0)!) * 1000
        return ["t": t, "wall": (Date().timeIntervalSince1970 * 1000).rounded(), "idle": idle.isFinite ? idle.rounded() as Any : unknown, "front": inFront(),
                "display": CGDisplayIsAsleep(CGMainDisplayID()) == 0, "screens": screens(), "power": power(), "thermal": ProcessInfo.processInfo.thermalState.rawValue]
    }

    // Whether the person who is logged in has the screen, and no lock screen is in front. (macOS names the lock only while it is there.)
    static func inFront() -> Any {
        guard let session = (CGSessionCopyCurrentDictionary() as NSDictionary?) as? [String: Any] else { return unknown }
        if (session["CGSSessionScreenIsLocked"] as? NSNumber)?.boolValue == true { return false }
        guard let here = (session["kCGSSessionOnConsoleKey"] as? NSNumber)?.boolValue else { return unknown }
        return here
    }

    static func screens() -> [[String: Any]] {
        var ids = [CGDirectDisplayID](repeating: 0, count: 16)
        var count: UInt32 = 0
        guard CGGetActiveDisplayList(16, &ids, &count) == .success else { return [] }
        return ids.prefix(Int(count)).map { id -> [String: Any] in
            let area = CGDisplayBounds(id)
            var scale: Any = unknown
            if let mode = CGDisplayCopyDisplayMode(id), mode.width > 0 { scale = Double(mode.pixelWidth) / Double(mode.width) }
            return ["x": Double(area.minX), "y": Double(area.minY), "width": Double(area.width), "height": Double(area.height), "scale": scale, "primary": CGDisplayIsMain(id) != 0]
        }
    }

    static func power() -> [String: Any] {
        var told: [String: Any] = ["ac": unknown, "charging": unknown, "percent": unknown, "saver": ProcessInfo.processInfo.isLowPowerModeEnabled]
        guard let all = IOPSCopyPowerSourcesInfo()?.takeRetainedValue() else { return told }
        if let from = IOPSGetProvidingPowerSourceType(all)?.takeUnretainedValue() { told["ac"] = (from as String) == "AC Power" }
        guard let sources = IOPSCopyPowerSourcesList(all)?.takeRetainedValue() else { return told }
        for source in sources as NSArray {
            guard let battery = IOPSGetPowerSourceDescription(all, source as CFTypeRef)?.takeUnretainedValue() as? [String: Any], battery["Type"] as? String == "InternalBattery" else { continue }
            if let charging = (battery["Is Charging"] as? NSNumber)?.boolValue { told["charging"] = charging }
            if let percent = (battery["Current Capacity"] as? NSNumber)?.intValue { told["percent"] = percent }
        }
        return told
    }
}

// Takes such a look every second, on a thread of its own, from when it is made until end().
final class Guard {
    private let lock = NSLock()
    private var looks: [[String: Any]] = [], over = false
    // (Without this macOS lets a program that seems to do nothing wait longer than it asked for.)
    private let awake = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .latencyCritical], reason: "Live test")

    init() {
        Thread.detachNewThread { [self] in
            while true {
                let one = Look.now()
                lock.lock()
                let done = over
                if !done { looks.append(one) }
                lock.unlock()
                if done { return }
                Thread.sleep(forTimeInterval: 1)
            }
        }
    }

    func end() -> [[String: Any]] {
        ProcessInfo.processInfo.endActivity(awake)
        lock.lock()
        defer { lock.unlock() }
        over = true
        return looks
    }
}

// A text somebody writes in. What macOS would make of it by itself is off: every letter has to stay what was typed.
final class Field: NSTextView {
    static func fill(_ window: NSWindow) -> Field {
        let field = Field(frame: window.contentView!.bounds)
        field.autoresizingMask = [.width, .height]
        field.font = Windows.font
        field.isAutomaticSpellingCorrectionEnabled = false
        field.isAutomaticTextReplacementEnabled = false
        field.isAutomaticQuoteSubstitutionEnabled = false
        field.isAutomaticDashSubstitutionEnabled = false
        field.isAutomaticTextCompletionEnabled = false
        field.isContinuousSpellCheckingEnabled = false
        if #available(macOS 14.0, *) { field.inlinePredictionType = .no }
        window.contentView!.addSubview(field)
        return field
    }
}

// What the mouse brought to a window: presses of both buttons, and turns of the wheel.
struct Got { var down = 0, up = 0, right = 0, rightUp = 0, wheel = 0 }

final class Windows: NSObject, NSWindowDelegate {
    static let font = NSFont.userFixedPitchFont(ofSize: 12) ?? NSFont.systemFont(ofSize: 12)
    var open: [Int: NSWindow] = [:]
    var watch: Watch?
    var guarding: Guard?
    var fullScreenDone: ((_ why: String?) -> Void)?
    var screen: NSScreen { NSScreen.screens[0] }
    var got: [Int: Got] = [:]                            // for each window
    var lost: [Int: Int] = [:]                           // how often each had the keyboard and lost it
    var resigned = 0, chosen = 0                         // how often this program was the one in front and then wasn't; items picked in its menu
    var menu: NSMenu?, menuClosed: (() -> Void)?         // the one that is open; who waits for its end
    var pointer = CGPoint.zero, holding = false          // where the test put the pointer, and whether it holds the button

    // (Seen on its way into the app, so the click that makes a window the active one counts too. One of the right button ends
    // here: a text would open its menu.)
    func countClicks() {
        NSEvent.addLocalMonitorForEvents(matching: [.leftMouseDown, .leftMouseUp, .rightMouseDown, .rightMouseUp, .scrollWheel]) { [unowned self] event in
            var one = self.got[event.windowNumber] ?? Got()
            defer { self.got[event.windowNumber] = one }
            switch event.type {
            case .leftMouseDown: one.down += 1
            case .leftMouseUp: one.up += 1
            case .rightMouseDown: one.right += 1; return nil
            case .rightMouseUp: one.rightUp += 1; return nil
            default: one.wheel += 1
            }
            return event
        }
        NotificationCenter.default.addObserver(forName: NSApplication.didResignActiveNotification, object: nil, queue: nil) { [unowned self] _ in self.resigned += 1 }
    }
    func windowDidResignKey(_ notification: Notification) { if let w = notification.object as? NSWindow { lost[w.windowNumber, default: 0] += 1 } }

    // As the mouse itself does it: the system decides which window gets it.
    func post(_ type: CGEventType, _ button: CGMouseButton = .left) {
        CGEvent(mouseEventSource: CGEventSource(stateID: .hidSystemState), mouseType: type, mouseCursorPosition: pointer, mouseButton: button)?.post(tap: .cghidEventTap)
    }

    // To the millisecond, which sleeping alone isn't.
    func wait(_ ms: Double) {
        let end = ticks() + UInt64(max(0, ms) * 1e6)
        while true {
            let now = ticks()
            if now >= end { return }
            if end - now > 3_000_000 { usleep(useconds_t((end - now - 2_000_000) / 1000)) }
        }
    }

    // The pointer's shape on the screen now, whoever gave it. (macOS gives only a picture: it is told by its size and its point.)
    func shape() -> String {
        guard let now = NSCursor.currentSystem else { return "macOS does not say" }
        let known: [(String, NSCursor)] = [("arrow", .arrow), ("text", .iBeam), ("hand", .pointingHand), ("open hand", .openHand), ("closed hand", .closedHand)]
        let picture = now.image.tiffRepresentation, size = now.image.size, at = now.hotSpot
        let same = known.first { $0.1.image.tiffRepresentation == picture } ?? known.first { $0.1.image.size == size && $0.1.hotSpot == at }
        return same?.0 ?? "another one (\(size.width) x \(size.height), its point at \(at.x),\(at.y))"
    }

    @objc func choose(_ sender: Any?) { chosen += 1 }

    func rect(_ c: [String: Any]) -> NSRect {
        let v = { (key: String) in CGFloat((c[key] as? NSNumber)?.doubleValue ?? 0) }
        return NSRect(x: v("x"), y: screen.frame.height - v("y") - v("height"), width: v("width"), height: v("height"))
    }

    // (`desktop`: it lies under every ordinary one: the desktop with its files, which is Finder's, or the picture behind it.)
    func owner(of window: Int) -> (pid: Int, name: String, desktop: Bool)? {
        guard let told = (CGWindowListCopyWindowInfo(.optionIncludingWindow, CGWindowID(window)) as? [[String: Any]])?.first,
              let pid = (told[kCGWindowOwnerPID as String] as? NSNumber)?.intValue else { return nil }
        return (pid, told[kCGWindowOwnerName as String] as? String ?? "process \(pid)", ((told[kCGWindowLayer as String] as? NSNumber)?.intValue ?? 0) < 0)
    }

    func onScreen() -> [[String: Any]] { CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? [] }

    // Takes a window off the screen for certain: until the window server says so, too. (After `close` alone one was still there, minutes
    // later, whose edge had been dragged just before.) Answers whether it's gone, after five seconds at most.
    func close(_ w: NSWindow, _ number: Int, tries: Int = 100, then done: @escaping (Bool) -> Void) {
        w.animationBehavior = .none                      // (no picture of it that fades away)
        if !w.styleMask.contains(.fullScreen) { w.orderOut(nil) }   // (one in full screen has a Space to leave first: `close` does that)
        w.close()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) { [unowned self] in
            let gone = !onScreen().contains { ($0[kCGWindowNumber as String] as? NSNumber)?.intValue == number }
            if gone { open[number] = nil }
            if gone || tries == 0 { done(gone) } else { close(w, number, tries: tries - 1, then: done) }
        }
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
            let g = got[w.windowNumber] ?? Got()
            answer(["down": g.down, "up": g.up, "right": g.right, "rightUp": g.rightUp, "wheel": g.wheel])
        // Which other window is in front of that one at a point, for the mouse: one that lets clicks through there is none.
        // (`apart`: the app's process, whose windows are passed over.)
        case "over":
            guard let w = window else { return answer(["error": "no such window"]) }
            let at = NSPoint(x: (c["x"] as? NSNumber)?.doubleValue ?? 0, y: screen.frame.height - ((c["y"] as? NSNumber)?.doubleValue ?? 0))
            var front = 0, owner: (pid: Int, name: String, desktop: Bool)?
            repeat {
                front = NSWindow.windowNumber(at: at, belowWindowWithWindowNumber: front)
                owner = front > 0 ? self.owner(of: front) : nil
            } while front > 0 && owner != nil && owner?.pid == (c["apart"] as? NSNumber)?.intValue
            let stranger = owner.flatMap { $0.desktop ? nil : "a window of \($0.name)" }
            answer(front == w.windowNumber ? [:] : ["over": stranger ?? "nothing of it is there"])
        case "place":
            guard let w = window else { return answer(["error": "no such window"]) }
            w.setFrame(rect(c), display: true)
            answer(["id": w.windowNumber, "frame": frame(w)])
        case "frame":
            guard let w = window else { return answer(["error": "no such window"]) }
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
        case "look":
            answer(Look.now().merging(["perMs": 1e6, "animations": !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion]) { a, _ in a })
        case "memory":   // (Null for one that macOS says nothing of: it is gone, or somebody else's.)
            answer(["memory": (c["pids"] as? [NSNumber] ?? []).map { pid -> Any in
                var told = rusage_info_v4()
                let asked = withUnsafeMutablePointer(to: &told) { at in
                    at.withMemoryRebound(to: rusage_info_t?.self, capacity: 1) { proc_pid_rusage(pid.int32Value, RUSAGE_INFO_V4, $0) }
                }
                if asked == 0 { return NSNumber(value: told.ri_phys_footprint) }
                return NSNull()
            }])
        case "guard":
            _ = guarding?.end()
            guarding = Guard()
            answer([:])
        case "guarded":
            guard let seen = guarding else { return answer(["error": "nobody was looking"]) }
            guarding = nil
            answer(["looks": seen.end()])
        case "watch":
            guard let w = window else { return answer(["error": "no such window"]) }
            _ = watch?.end()
            watch = Watch(w)
            answer([:])
        case "watched":
            guard let seen = watch else { return answer(["error": "nothing is watched"]) }
            watch = nil
            answer(seen.end())
        // The window has an empty text with the cursor in it.
        case "field":
            guard let w = window else { return answer(["error": "no such window"]) }
            let field = w.contentView!.subviews.compactMap { $0 as? Field }.first ?? Field.fill(w)
            field.string = ""
            w.makeFirstResponder(field)
            answer([:])
        // What is in that text; how often its window lost the keyboard, or this program its place in front, since the helper started; and
        // whether what is typed goes into the text now.
        case "typed":
            guard let w = window, let field = w.contentView?.subviews.compactMap({ $0 as? Field }).first else { return answer(["error": "no text in that window"]) }
            answer(["text": field.string, "lost": (lost[w.windowNumber] ?? 0) + resigned, "keyboard": NSApp.isActive && w.isKeyWindow && w.firstResponder === field])
        // Which program is in front, and all windows on the screen, the one in front first.
        case "who":
            let front = NSWorkspace.shared.frontmostApplication
            answer(["front": Int(front?.processIdentifier ?? 0), "name": front?.localizedName ?? "nobody", "order": onScreen().map { told -> [String: Any] in
                let at = told[kCGWindowBounds as String] as? [String: Any] ?? [:]
                // (With Stage Manager a window can be nowhere for a moment, and its place is infinite then, which JSON has no word for.)
                let one = { (key: String) -> Double in (at[key] as? NSNumber).map(\.doubleValue).flatMap { $0.isFinite ? $0 : nil } ?? 0 }
                let frame: [String: Any] = ["x": one("X"), "y": one("Y"), "width": one("Width"), "height": one("Height")]
                return ["id": told[kCGWindowNumber as String] ?? 0, "pid": told[kCGWindowOwnerPID as String] ?? 0, "layer": told[kCGWindowLayer as String] ?? 0, "frame": frame]
            }])
        // What the app with that process is to macOS now.
        case "app":
            guard let it = running(c) else { return answer(["error": "no such app"]) }
            let kind = it.activationPolicy == .regular ? "regular" : it.activationPolicy == .accessory ? "accessory" : "prohibited"
            answer(["kind": kind, "active": it.isActive, "hidden": it.isHidden,
                    "menuBar": NSWorkspace.shared.menuBarOwningApplication?.processIdentifier == it.processIdentifier])
        case "hide":
            guard let it = running(c) else { return answer(["error": "no such app"]) }
            it.hide()                            // (it answers no even where the app does go: whether it went is for the test to see)
            answer([:])
        // Opened while it runs, as by a double click in the Finder.
        case "reopen":
            guard let bundle = running(c)?.bundleURL else { return answer(["error": "no such app"]) }
            NSWorkspace.shared.openApplication(at: bundle, configuration: NSWorkspace.OpenConfiguration()) { _, error in
                let told: [String: Any] = error.map { ["error": $0.localizedDescription] } ?? [:]
                DispatchQueue.main.async { answer(told) }
            }
        case "dock":
            guard let bundle = running(c)?.bundleURL else { return answer(["error": "no such app"]) }
            let what = c["what"] as? String ?? ""
            DispatchQueue.global(qos: .userInitiated).async {
                let told = Dock.handle(bundle, what)
                DispatchQueue.main.async { answer(told) }
            }
        case "shape":
            answer(["shape": shape()])
        // Types a text with the real keyboard, a letter every so many ms. (The helper does nothing else meanwhile, so it is one of its own.)
        case "type":
            guard CGPreflightPostEventAccess() else { return answer(["why": "macOS does not let this program type"]) }
            let every = (c["every"] as? NSNumber)?.doubleValue ?? 60, from = ticks()
            for (nth, letter) in (c["text"] as? String ?? "").enumerated() {
                wait(Double(nth) * every - Double(ticks() - from) / 1e6)
                Savers.key(0, [], String(letter))
            }
            answer(["from": from, "to": ticks()])
        // Turns the wheel by one notch, so many times.
        case "wheel":
            let from = ticks()
            for nth in 0..<((c["times"] as? NSNumber)?.intValue ?? 1) {
                wait(Double(nth) * ((c["every"] as? NSNumber)?.doubleValue ?? 50) - Double(ticks() - from) / 1e6)
                CGEvent(scrollWheelEvent2Source: CGEventSource(stateID: .hidSystemState), units: .line, wheelCount: 1, wheel1: -1, wheel2: 0, wheel3: 0)?.post(tap: .cghidEventTap)
            }
            answer(["from": from, "to": ticks()])
        // Presses the right button where the pointer is, twice: `gap` ms lie between letting go and pressing again.
        case "rightTwice":
            for nth in 0..<2 {
                if nth > 0 { wait((c["gap"] as? NSNumber)?.doubleValue ?? 150) }
                post(.rightMouseDown, .right)
                wait(40)
                post(.rightMouseUp, .right)
            }
            answer([:])
        // From one place to another at once, and `wait` ms after that a press there. Answers how long it really was.
        case "leap":
            let ms = { (key: String) in (c[key] as? NSNumber)?.doubleValue ?? 0 }
            pointer = CGPoint(x: ms("x"), y: ms("y"))
            post(.mouseMoved)
            wait(ms("rest"))
            pointer = CGPoint(x: ms("toX"), y: ms("toY"))
            post(.mouseMoved)
            let left = ticks()
            wait(ms("wait"))
            let pressed = ticks()
            post(.leftMouseDown)
            wait(30)
            post(.leftMouseUp)
            answer(["waited": Double(pressed - left) / 1e6])
        // Presses at a place, drags to another one and lets go.
        case "haul":
            let ms = { (key: String) in (c[key] as? NSNumber)?.doubleValue ?? 0 }, from = CGPoint(x: ms("x"), y: ms("y")), steps = 5
            pointer = from
            post(.mouseMoved)
            wait(60)
            post(.leftMouseDown)
            for nth in 1...steps {
                wait(20)
                let part = CGFloat(nth) / CGFloat(steps)
                pointer = CGPoint(x: from.x + (ms("toX") - from.x) * part, y: from.y + (ms("toY") - from.y) * part)
                post(.leftMouseDragged)
            }
            wait(20)
            post(.leftMouseUp)
            wait(60)
            answer([:])
        // A small window that floats over all ordinary ones, as programs have them for tools and colors. It takes no keyboard.
        case "palette":
            let w = NSPanel(contentRect: .zero, styleMask: [.titled, .closable, .resizable, .utilityWindow, .nonactivatingPanel], backing: .buffered, defer: false)
            w.isReleasedWhenClosed = false
            w.hidesOnDeactivate = false
            w.becomesKeyOnlyIfNeeded = true
            w.level = .floating
            w.backgroundColor = green
            w.title = "Live test"
            w.setFrame(rect(c), display: true)
            w.orderFrontRegardless()
            open[w.windowNumber] = w
            answer(["id": w.windowNumber, "frame": frame(w)])
        // A menu drops down with its corner there. (It takes this thread until it closes, so it opens after the answer, and in the
        // run loop itself: from there what is asked meanwhile still gets its turn.)
        case "menu":
            let list = NSMenu(), at = NSPoint(x: rect(c).minX, y: rect(c).maxY)
            list.autoenablesItems = false
            for nth in 1...10 {
                let item = NSMenuItem(title: "An item of the menu, number \(nth)", action: #selector(choose), keyEquivalent: "")
                item.target = self
                list.addItem(item)
            }
            menu = list
            RunLoop.main.perform { [unowned self] in
                list.popUp(positioning: nil, at: at, in: nil)
                menu = nil
                DispatchQueue.main.async { [unowned self] in menuClosed?(); menuClosed = nil }
            }
            answer(["chosen": chosen])
        // (An item that was picked is told once the menu has closed, which takes a moment: it blinks before. So one that is still open
        // gets a second to close by itself, and is closed then. One more, and the answer comes in any case.)
        case "menuOver":
            var closed = true, told = false
            let tell = { [unowned self] in
                guard !told else { return }
                told = true
                answer(["chosen": chosen, "closed": closed])
            }
            guard let list = menu else { return tell() }
            menuClosed = tell
            DispatchQueue.main.asyncAfter(deadline: .now() + 1) { if !told { closed = false; list.cancelTracking() } }
            DispatchQueue.main.asyncAfter(deadline: .now() + 2, execute: tell)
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
            close(w, w.windowNumber) { gone in answer(gone ? [:] : ["error": "it is still on the screen"]) }
        case "fullScreen":
            guard let w = window else { return answer(["error": "no such window"]) }
            NSApp.activate(ignoringOtherApps: true)
            w.makeKeyAndOrderFront(nil)
            // Whether it is now, whatever was asked: `full`, and `why` when the system refused.
            fullScreenDone = { [unowned self] why in
                answer(["id": w.windowNumber, "frame": self.frame(w), "full": w.styleMask.contains(.fullScreen)].merging(why.map { ["why": $0] } ?? [:]) { a, _ in a })
            }
            w.toggleFullScreen(nil)
        // (It asks other programs, which may take their time. Meanwhile the test's windows go on.)
        case "savers", "fill", "press", "question":
            DispatchQueue.global(qos: .userInitiated).async {
                let told = Savers.handle(c)
                DispatchQueue.main.async { answer(told) }
            }
        case "quit":
            answer([:])
            exit(0)
        default:
            answer(["error": "unknown command"])
        }
    }

    func running(_ c: [String: Any]) -> NSRunningApplication? {
        (c["app"] as? NSNumber).flatMap { NSRunningApplication(processIdentifier: $0.int32Value) }
    }

    func done(_ why: String?) { fullScreenDone?(why); fullScreenDone = nil }
    func windowDidEnterFullScreen(_ notification: Notification) { done(nil) }
    func windowDidExitFullScreen(_ notification: Notification) { done(nil) }
    func windowDidFailToEnterFullScreen(_ window: NSWindow) { done("macOS did not let it in") }
    func windowDidFailToExitFullScreen(_ window: NSWindow) { done("macOS did not let it out") }
}

// ---------- the system's window for saving ----------
// It hangs on a window of the app's, but what is in it belongs to a program of macOS's own. So it is read and pressed
// through accessibility, as a screen reader does it, and typed in with the real keyboard. macOS lets only programs do that
// which somebody has allowed it (Accessibility, as for the pointer).

// One thing in another program's window.
struct Part {
    // (What has the files in it: it can be long, and nothing in there is of use.)
    static let long: Set<String> = [kAXScrollAreaRole, kAXOutlineRole, kAXTableRole, kAXBrowserRole, kAXListRole]
    let element: AXUIElement

    func get(_ attribute: String) -> CFTypeRef? {
        var value: CFTypeRef?
        return AXUIElementCopyAttributeValue(element, attribute as CFString, &value) == .success ? value : nil
    }
    func set(_ attribute: String, _ value: CFTypeRef) { AXUIElementSetAttributeValue(element, attribute as CFString, value) }
    func text(_ attribute: String) -> String { get(attribute) as? String ?? "" }
    func part(_ attribute: String) -> Part? {
        guard let value = get(attribute), CFGetTypeID(value) == AXUIElementGetTypeID() else { return nil }
        return Part(element: value as! AXUIElement)
    }
    func parts(_ attribute: String) -> [Part] { (get(attribute) as? [AXUIElement] ?? []).map { Part(element: $0) } }
    var role: String { text(kAXRoleAttribute) }
    var name: String { text(kAXIdentifierAttribute) }   // what macOS calls it, in every language
    var words: String { [kAXValueAttribute, kAXTitleAttribute, kAXDescriptionAttribute].lazy.map { text($0) }.first { !$0.isEmpty } ?? "" }
    var frame: CGRect? {
        guard let place = get(kAXPositionAttribute), let measure = get(kAXSizeAttribute) else { return nil }
        var at = CGPoint.zero, size = CGSize.zero
        guard AXValueGetValue(place as! AXValue, .cgPoint, &at), AXValueGetValue(measure as! AXValue, .cgSize, &size) else { return nil }
        return CGRect(origin: at, size: size)
    }

    // It and all that is in it, the outer ones first. Of what is long, and of a sheet that hangs on it, only that itself.
    func all() -> [Part] {
        var found = [self], next = 0
        while next < found.count && found.count < 1000 {
            let one = found[next], role = one.role
            if next == 0 || !(Part.long.contains(role) || role == kAXSheetRole) { found += one.parts(kAXChildrenAttribute) }
            next += 1
        }
        return found
    }
}

enum Savers {
    static let nameField = "saveAsNameTextField", pathField = "PathTextField"   // (the second one is behind Cmd+Shift+G)
    static let notAllowed = "macOS does not let this program read other programs' windows and press in them"

    struct Panel {
        let sheet: Part, window: Part?, parts: [Part]
        func named(_ name: String) -> Part? { parts.first { $0.name == name } }
    }

    static func handle(_ c: [String: Any]) -> [String: Any] {
        guard AXIsProcessTrusted() else { return ["why": notAllowed] }
        // (For everything that is asked from here on: a program that hangs doesn't answer.)
        AXUIElementSetMessagingTimeout(AXUIElementCreateSystemWide(), 2)
        let app = Part(element: AXUIElementCreateApplication((c["app"] as? NSNumber)?.int32Value ?? 0))
        let why: String?
        switch c["do"] as? String {
        case "savers": return open(app, above: (c["own"] as? NSNumber)?.uint32Value ?? 0)
        case "fill": why = fill(app, folder: c["folder"] as? String ?? "", name: c["name"] as? String ?? "")
        case "press": why = press(app, c["button"] as? String ?? "")
        default: return question(refuse: (c["refuse"] as? NSNumber)?.boolValue ?? false)
        }
        return why.map { ["why": $0] } ?? [:]
    }

    // The app's windows for saving, what macOS asks about them (the last one is in front), and in words what there was to see.
    static func look(_ app: Part) -> (panels: [Panel], questions: [Part], saw: String) {
        var panels: [Panel] = [], questions: [Part] = [], saw: [String] = []
        func sort(_ sheet: Part, _ window: Part?) {
            let parts = sheet.all(), buttons = parts.filter { $0.role == kAXButtonRole }
            if parts.contains(where: { $0.name == nameField }) { panels.append(Panel(sheet: sheet, window: window, parts: parts)) }
            else if !buttons.isEmpty && !parts.contains(where: { $0.name == pathField }) { questions.append(sheet) }
            saw.append("\(sheet.role) \(sheet.name) with \(parts.count) parts, the buttons \(buttons.map { $0.words })")
            for more in parts.dropFirst() where more.role == kAXSheetRole { sort(more, window) }
        }
        for window in app.parts(kAXWindowsAttribute) {
            let sheets = window.parts(kAXChildrenAttribute).filter { $0.role == kAXSheetRole }
            for sheet in sheets { sort(sheet, window) }
            // (One that hangs on no window is a window of its own.)
            if window.name == "save-panel" || (sheets.isEmpty && window.text(kAXSubroleAttribute) == kAXDialogSubrole) { sort(window, nil) }
        }
        return (panels, questions, saw.joined(separator: "; "))
    }

    static func open(_ app: Part, above own: CGWindowID) -> [String: Any] {
        let (panels, questions, saw) = look(app)
        return ["saw": saw, "open": panels.map { panel -> [String: Any] in
            let name = panel.named(nameField)?.text(kAXValueAttribute) ?? "", behind = whyNotAbove(panel, own)
            let at = panel.parts.filter { $0.role == kAXPopUpButtonRole }.map { $0.words }.joined(separator: ", ")
            var told: [String: Any] = ["name": name, "at": at, "above": behind == nil, "how": behind ?? "it hangs on the settings window, in front of it"]
            if let question = questions.last {
                let buttons = titles(question), text = said(question)
                told["asks"] = ["text": text, "buttons": buttons, "replaces": buttons.contains("Replace") || (buttons.count == 2 && text.contains(name))]
            }
            return told
        }]
    }

    static func titles(_ window: Part) -> [String] { window.all().filter { $0.role == kAXButtonRole }.map { $0.words } }
    static func said(_ window: Part) -> String { window.all().filter { $0.role == kAXStaticTextRole }.map { $0.words }.joined(separator: " ") }

    static func bounds(_ told: [String: Any]) -> CGRect? { (told[kCGWindowBounds as String] as? NSDictionary).flatMap { CGRect(dictionaryRepresentation: $0) } }

    // Nil when it hangs on the window `own` and is on the screen in front of that, else what is wrong.
    static func whyNotAbove(_ panel: Panel, _ own: CGWindowID) -> String? {
        guard let window = panel.window else { return "it hangs on no window" }
        guard let settings = (CGWindowListCopyWindowInfo(.optionIncludingWindow, own) as? [[String: Any]])?.first.flatMap(bounds) else { return "the settings window is not there" }
        guard let its = window.frame, abs(its.minX - settings.minX) < 3, abs(its.minY - settings.minY) < 3 else { return "it hangs on another window" }
        guard let at = panel.sheet.frame, !at.isEmpty else { return "macOS does not say where it is" }
        // (By their size: accessibility and the list of windows have no number in common, and the companions' window over
        // the whole screen is in front too.)
        let area = { (r: CGRect) in r.isNull ? 0 : r.width * r.height }
        let front = (CGWindowListCopyWindowInfo([.optionOnScreenAboveWindow, .excludeDesktopElements], own) as? [[String: Any]] ?? []).compactMap(bounds)
        if front.contains(where: { area($0.intersection(at)) > 0.75 * area(at) && area($0) < 1.5 * area(at) }) { return nil }
        return "it hangs on the settings window at \(at), but no window of that size is in front there"
    }

    static func press(_ app: Part, _ what: String) -> String? {
        let (panels, questions, saw) = look(app)
        let button: Part?
        if what == "yes" || what == "no" {
            guard let question = questions.last else { return "macOS asks nothing: \(saw)" }
            let all = question.all().filter { $0.role == kAXButtonRole }, cancel = question.part(kAXCancelButtonAttribute)
            let no = all.first { one in one.words == "Cancel" || cancel.map { CFEqual($0.element, one.element) } ?? false } ?? (all.count == 1 ? all.first : nil)
            button = what == "no" ? no : all.first { $0.words == "Replace" } ?? all.first { one in no.map { !CFEqual($0.element, one.element) } ?? false }
        } else {
            button = panels.first?.named(what == "save" ? "OKButton" : "CancelButton")
        }
        guard let button else { return "there is no button for \"\(what)\": \(saw)" }
        guard let why = press(button) else { return nil }
        // (The press can come through and be answered with an error all the same, as when it opens a question at once. So it
        // counts when a window or a question has come or gone since.)
        for _ in 0..<20 {
            let now = look(app)
            if now.panels.count != panels.count || now.questions.count != questions.count { return nil }
            usleep(100_000)
        }
        return why
    }

    static func press(_ button: Part) -> String? {
        if button.get(kAXEnabledAttribute) as? Bool == false { return "\"\(button.words)\" is switched off there" }
        let said = AXUIElementPerformAction(button.element, kAXPressAction as CFString)
        // (Where the press opens a question, the answer can come too late.)
        return said == .success || said == .cannotComplete ? nil : "\"\(button.words)\" could not be pressed (error \(said.rawValue))"
    }

    // ---------- typing ----------
    // As the keyboard does it: whoever has the focus gets it.
    static func key(_ code: CGKeyCode, _ flags: CGEventFlags = [], _ text: String? = nil) {
        for down in [true, false] {
            guard let event = CGEvent(keyboardEventSource: CGEventSource(stateID: .hidSystemState), virtualKey: code, keyDown: down) else { continue }
            event.flags = flags
            if let units = text.map({ Array($0.utf16) }) { event.keyboardSetUnicodeString(stringLength: units.count, unicodeString: units) }
            event.post(tap: .cghidEventTap)
            usleep(4000)
        }
    }

    // Goes to the folder and writes the name, as a person at the keyboard does. Nil, or why not. (Nothing is pressed that
    // saves. The folder is looked at once more: a file must not go anywhere else.)
    static func fill(_ app: Part, folder: String, name: String) -> String? {
        guard CGPreflightPostEventAccess() else { return "macOS does not let this program type" }
        guard let field = look(app).panels.first?.named(nameField) else { return "there is no field for the name" }
        let end = Date() + 14
        func comes(_ seconds: Double, _ ok: () -> Bool) -> Bool {
            let last = min(end, Date() + seconds)
            repeat { if ok() { return true }; usleep(50_000) } while Date() < last
            return false
        }
        let focus = { Part(element: AXUIElementCreateSystemWide()).part(kAXFocusedUIElementAttribute) }
        // Every letter is a key, in place of what is there.
        func write(_ text: String, _ into: Part) -> Bool {
            var everything = CFRange(location: 0, length: into.text(kAXValueAttribute).utf16.count)
            if let range = AXValueCreate(.cfRange, &everything) { into.set(kAXSelectedTextRangeAttribute, range) }
            for letter in text { key(0, [], String(letter)) }
            return comes(2) { into.text(kAXValueAttribute) == text }
        }
        func toTheName() -> Bool {
            app.set(kAXFrontmostAttribute, kCFBooleanTrue)
            field.set(kAXFocusedAttribute, kCFBooleanTrue)
            return comes(3) { focus()?.name == nameField }
        }
        guard toTheName() else { return "the keyboard does not come to its field, but is at \(focus().map { "\($0.role) \($0.name)" } ?? "nothing")" }
        key(5, [.maskCommand, .maskShift])   // G
        var path: Part?
        guard comes(4, { path = focus(); return path?.name == pathField }), let path else { return "Cmd+Shift+G opens no field for the folder, the keyboard is at \(focus().map { "\($0.role) \($0.name)" } ?? "nothing")" }
        let typed = write(folder, path), has = path.text(kAXValueAttribute)
        key(typed ? 36 : 53)   // Return, or Escape: that field is over
        let went = comes(4) { focus()?.name != pathField }
        guard typed else { return "the field for the folder has \"\(has)\" in it, not \"\(folder)\"" }
        guard went else {
            key(53)
            return "it does not go to \(folder)"
        }
        let last = (folder as NSString).lastPathComponent
        var shows: [String] = []
        guard comes(3, { shows = look(app).panels.first?.parts.filter { $0.role == kAXPopUpButtonRole }.map { $0.words } ?? []; return shows.contains { $0.hasPrefix(last) } }) else { return "it does not say that it is in \(last), but \(shows)" }
        guard toTheName() else { return "the keyboard does not come back to its field for the name" }
        guard write(name, field) else { return "its field for the name has \"\(field.text(kAXValueAttribute))\" in it, not \"\(name)\"" }
        return nil
    }

    // ---------- a question of macOS's own ----------
    // One in front of everything, as whether an app may into somebody's documents: its `text`. `refuse`: it is answered with no.
    static func question(refuse: Bool) -> [String: Any] {
        let shown = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[String: Any]] ?? []
        guard let asker = shown.first(where: { $0[kCGWindowOwnerName as String] as? String == "UserNotificationCenter" }), let pid = asker[kCGWindowOwnerPID as String] as? NSNumber else { return [:] }
        guard let window = Part(element: AXUIElementCreateApplication(pid.int32Value)).parts(kAXWindowsAttribute).first else { return ["text": "a question that can't be read"] }
        let answer: [String: Any] = ["text": "\(said(window)) \(titles(window))"]
        guard refuse else { return answer }
        guard let no = window.all().first(where: { $0.role == kAXButtonRole && $0.words.hasPrefix("Don") }) else { return answer.merging(["why": "there is no button that says no"]) { a, _ in a } }
        return answer.merging(press(no).map { ["why": $0] } ?? [:]) { a, _ in a }
    }
}

// ---------- the Dock ----------
// Read and pressed through accessibility, too.
enum Dock {
    // The icons of the app in that bundle.
    static func icons(_ bundle: URL) -> [Part] {
        guard let dock = NSRunningApplication.runningApplications(withBundleIdentifier: "com.apple.dock").first else { return [] }
        let lists = Part(element: AXUIElementCreateApplication(dock.processIdentifier)).parts(kAXChildrenAttribute)
        return lists.flatMap { $0.parts(kAXChildrenAttribute) }.filter { icon in
            (icon.get(kAXURLAttribute) as? URL)?.resolvingSymlinksInPath().path == bundle.resolvingSymlinksInPath().path
        }
    }

    // `why`: this computer doesn't let the test look, or can't be read by it. Anything that is missing in the Dock is an error.
    static func handle(_ bundle: URL, _ what: String) -> [String: Any] {
        guard AXIsProcessTrusted() else { return ["why": Savers.notAllowed] }
        if what == "quit", Locale.preferredLanguages.first?.hasPrefix("en") != true { return ["why": "the Dock's menus are not in English"] }
        AXUIElementSetMessagingTimeout(AXUIElementCreateSystemWide(), 2)
        let there = icons(bundle)
        guard what != "look" else { return ["icons": there.count] }
        guard let icon = there.first else { return ["error": "it has no icon in the Dock"] }
        // (Either can come through and be answered with an error all the same. What comes of it is for the test to see.)
        AXUIElementPerformAction(icon.element, (what == "click" ? kAXPressAction : kAXShowMenuAction) as CFString)
        guard what == "quit" else { return ["icons": there.count] }
        for _ in 0..<30 {
            usleep(100_000)
            let items = icon.parts(kAXChildrenAttribute).flatMap { $0.parts(kAXChildrenAttribute) }
            if let quit = items.first(where: { $0.words == "Quit" }) {
                AXUIElementPerformAction(quit.element, kAXPressAction as CFString)
                return ["icons": there.count]
            }
        }
        return ["error": "there is no Quit in its menu in the Dock"]
    }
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

// The displays of a Mac, for the check of what becomes of the overlays when those change (displays.mjs starts it).
//   list <process>             the displays there are, and the windows of that process that are on the screen; and ends
//   second <width> <height>    adds a display beside the one that is there
//   size                       gives the main display another size
// Each answers with one JSON line. What the last two changed stays so until their input ends, or they do. Coordinates are points from the
// main screen's top-left corner, y down. Nothing is changed on a Mac that GitHub doesn't lend out.
import AppKit

struct Problem: Error { let what: String }

func say(_ answer: [String: Any]) {
    guard let data = try? JSONSerialization.data(withJSONObject: answer) else { return }
    FileHandle.standardOutput.write(data + Data([10]))
}

// ---------- what is there ----------
func displays() -> [[String: Double]] {
    var ids = [CGDirectDisplayID](repeating: 0, count: 16)
    var count: UInt32 = 0
    guard CGGetActiveDisplayList(16, &ids, &count) == .success else { return [] }
    return ids.prefix(Int(count)).map { id in
        let f = CGDisplayBounds(id)
        return ["x": Double(f.minX), "y": Double(f.minY), "width": Double(f.width), "height": Double(f.height)]
    }
}

func windows(of process: Int) -> [[String: Double]] {
    let all = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[String: Any]] ?? []
    return all.filter { ($0[kCGWindowOwnerPID as String] as? NSNumber)?.intValue == process }.map { one in
        let bounds = one[kCGWindowBounds as String] as? [String: Any] ?? [:]
        // (A window can be nowhere for a moment: its place is infinite then, which JSON has no word for.)
        let place = { (key: String) -> Double in
            let value = (bounds[key] as? NSNumber)?.doubleValue ?? 0
            return value.isFinite ? value : 0
        }
        let layer = (one[kCGWindowLayer as String] as? NSNumber)?.doubleValue ?? 0
        return ["layer": layer, "x": place("X"), "y": place("Y"), "width": place("Width"), "height": place("Height")]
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

    static func give(_ object: NSObject, _ name: String, _ value: Any) throws {
        let setter = "set\(name.prefix(1).uppercased())\(name.dropFirst()):"
        guard object.responds(to: NSSelectorFromString(setter)) else { throw Problem(what: "there is no \(setter)") }
        object.setValue(value, forKey: name)
    }

    static func make(_ width: Int, _ height: Int) throws -> NSObject {
        guard let descriptorClass = NSClassFromString("CGVirtualDisplayDescriptor") as? NSObject.Type,
            let settingsClass = NSClassFromString("CGVirtualDisplaySettings") as? NSObject.Type,
            let modeClass: AnyClass = NSClassFromString("CGVirtualDisplayMode"),
            let displayClass: AnyClass = NSClassFromString("CGVirtualDisplay"),
            let message = dlsym(UnsafeMutableRawPointer(bitPattern: -2), "objc_msgSend")
        else { throw Problem(what: "there are no classes CGVirtualDisplay") }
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
        else { throw Problem(what: "CGVirtualDisplay or CGVirtualDisplayMode has other methods") }
        let alloc = unsafeBitCast(message, to: Alloc.self)
        // (What alloc gives belongs to us and goes to init, which gives it back: so nothing is taken over in between.)
        guard let rawDisplay = alloc(displayClass as AnyObject, allocSelector),
            let display = unsafeBitCast(message, to: InitWith.self)(rawDisplay.takeUnretainedValue(), withDescriptor, descriptor)?.takeRetainedValue() as? NSObject
        else { throw Problem(what: "no CGVirtualDisplay could be made") }
        guard let rawMode = alloc(modeClass as AnyObject, allocSelector),
            let mode = unsafeBitCast(message, to: InitMode.self)(rawMode.takeUnretainedValue(), withSize, UInt(width), UInt(height), 60)?.takeRetainedValue()
        else { throw Problem(what: "no CGVirtualDisplayMode could be made") }
        let settings = settingsClass.init()
        try give(settings, "hiDPI", 0)
        try give(settings, "modes", [mode])
        guard unsafeBitCast(message, to: Apply.self)(display, applySelector, settings) else { throw Problem(what: "the display did not take its size") }
        return display
    }
}

// ---------- another size ----------
// The smallest other one that still has room for companions and a window. Answers what puts the size from before back.
func resize() throws -> () -> Void {
    let main = CGMainDisplayID()
    guard let before = CGDisplayCopyDisplayMode(main), let all = CGDisplayCopyAllDisplayModes(main, nil) as? [CGDisplayMode] else { throw Problem(what: "the display does not say its sizes") }
    let others = all.filter { $0.isUsableForDesktopGUI() && $0.width >= 1000 && $0.height >= 700 && ($0.width != before.width || $0.height != before.height) }
    guard let other = others.min(by: { $0.width * $0.height < $1.width * $1.height }) else { throw Problem(what: "the display has no size but its own") }
    let said = CGDisplaySetDisplayMode(main, other, nil)
    guard said == .success else { throw Problem(what: "the display did not take \(other.width) x \(other.height): \(said.rawValue)") }
    return { _ = CGDisplaySetDisplayMode(main, before, nil) }
}

// ---------- what is asked ----------
let words = Array(CommandLine.arguments.dropFirst())
let numbers = words.compactMap { Int($0) }
if words.first == "list" {
    say(["displays": displays(), "windows": windows(of: numbers.first ?? 0)])
    exit(0)
}
guard ProcessInfo.processInfo.environment["RUNNER_ENVIRONMENT"] == "github-hosted" else {
    say(["error": "only on a Mac that GitHub lends out"])
    exit(2)
}
var held: NSObject?                 // the second display
var putBack: () -> Void = {}
do {
    if words.first == "second", numbers.count == 2 { held = try Second.make(numbers[0], numbers[1]) }
    else if words.first == "size" { putBack = try resize() }
    else { throw Problem(what: "unknown words") }
    say([:])
} catch {
    say(["error": (error as? Problem)?.what ?? "\(error)"])
    exit(1)
}
let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
Thread.detachNewThread {
    while readLine() != nil {}
    DispatchQueue.main.async {
        putBack()
        exit(0)   // (and with it the second display)
    }
}
app.run()

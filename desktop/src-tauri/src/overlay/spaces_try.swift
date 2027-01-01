// Only for trying: which way of being on every Space keeps a window where it is while another window goes to full screen and back, and which ones Mission Control shows.
import AppKit
setvbuf(stdout, nil, _IONBF, 0)
func sh(_ words: [String]) { let p = Process(); p.executableURL = URL(fileURLWithPath: "/usr/bin/env"); p.arguments = words; try? p.run(); p.waitUntilExit() }
print("reduce motion before:", NSWorkspace.shared.accessibilityDisplayShouldReduceMotion)
sh(["sudo", "-n", "defaults", "write", "/Library/Preferences/com.apple.universalaccess", "reduceMotion", "-bool", "false"])
sh(["sudo", "-n", "defaults", "write", "/Users/\(NSUserName())/Library/Preferences/com.apple.universalaccess", "reduceMotion", "-bool", "false"])
sh(["defaults", "write", "com.apple.universalaccess", "reduceMotion", "-bool", "false"])
sh(["defaults", "delete", "com.apple.dock", "workspaces-swoosh-animation-off"])
sh(["sudo", "-n", "killall", "cfprefsd"]); sh(["killall", "Dock"]); sleep(4)
print("reduce motion after:", NSWorkspace.shared.accessibilityDisplayShouldReduceMotion)
let app = NSApplication.shared
app.setActivationPolicy(.regular)
let usual: NSWindow.CollectionBehavior = [.canJoinAllSpaces, .canJoinAllApplications, .transient, .ignoresCycle, .fullScreenAuxiliary]
// (name, level, the absolute level of a Space of its own, or nil)
let ways: [(String, Int, Int32?)] = [("transient", 21, nil), ("high", 1000, nil), ("own-0", 21, 0), ("own-1", 21, 1), ("own-100", 21, 100)]
let sky = dlopen("/System/Library/PrivateFrameworks/SkyLight.framework/SkyLight", RTLD_NOW)
typealias Conn = @convention(c) () -> Int32
typealias Create = @convention(c) (Int32, Int32, Int32) -> Int32
typealias Level = @convention(c) (Int32, Int32, Int32) -> Int32
typealias Show = @convention(c) (Int32, CFArray) -> Int32
typealias Move = @convention(c) (Int32, Int32, CFArray, Int32) -> Int32
func f<T>(_ name: String, _ type: T.Type) -> T? { guard let at = dlsym(sky, name) else { print("not there:", name); return nil }; return unsafeBitCast(at, to: type) }
let conn = f("SLSMainConnectionID", Conn.self), create = f("SLSSpaceCreate", Create.self), level = f("SLSSpaceSetAbsoluteLevel", Level.self), show = f("SLSShowSpaces", Show.self), move = f("SLSSpaceAddWindowsAndRemoveFromSpaces", Move.self)
var names: [Int: String] = [:], panels: [NSPanel] = []
for (i, way) in ways.enumerated() {
  let p = NSPanel(contentRect: NSRect(x: 200 + 150 * i, y: 60, width: 100, height: 100), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
  p.hidesOnDeactivate = false; p.canHide = false; p.level = NSWindow.Level(rawValue: way.1); p.collectionBehavior = usual; p.ignoresMouseEvents = true
  p.animationBehavior = .none; p.backgroundColor = .red; p.orderFrontRegardless()
  names[p.windowNumber] = way.0; panels.append(p)
  if let at = way.2, let conn, let create, let level, let show, let move {
    let c = conn(), space = create(c, 1, 0)
    print(way.0, "space", space, "level", level(c, space, at), "show", show(c, [space] as CFArray), "move", move(c, space, [p.windowNumber] as CFArray, 7))
  }
}
// From the front to the back: who is in front of whom.
func order(_ when: String) {
  let all = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[String: Any]] ?? []
  print("order", when, all.map { w in names[w["kCGWindowNumber"] as! Int] ?? "\(w["kCGWindowOwnerName"] as? String ?? "?") l\(w["kCGWindowLayer"] as! Int)" }.joined(separator: " > "))
}
let win = NSWindow(contentRect: NSRect(x: 200, y: 200, width: 600, height: 400), styleMask: [.titled, .closable, .resizable, .miniaturizable], backing: .buffered, defer: false)
win.collectionBehavior = [.fullScreenPrimary]; win.title = "try"; win.makeKeyAndOrderFront(nil)
names[win.windowNumber] = "WINDOW"
app.activate(ignoringOtherApps: true)
let start = Date(); var last: [String: String] = [:]
func look() {
  let all = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[String: Any]] ?? []
  var now: [String: String] = [:]
  for w in all {
    let n = w["kCGWindowNumber"] as! Int, owner = w["kCGWindowOwnerName"] as? String ?? "", b = w["kCGWindowBounds"] as! [String: Any], layer = w["kCGWindowLayer"] as! Int
    guard let name = names[n] ?? (owner == "Dock" ? "Dock#\(n) l\(layer)" : nil) else { continue }
    now[name] = "\(b["X"]!),\(b["Y"]!) \(b["Width"]!)x\(b["Height"]!) a\(w["kCGWindowAlpha"]!)"
  }
  let said = Set(now.keys).union(last.keys).sorted().filter { now[$0] != last[$0] }.map { "\($0) \(now[$0] ?? "GONE")" }
  if !said.isEmpty { print(String(format: "%.2f", Date().timeIntervalSince(start)), said.joined(separator: " ; ")) }
  last = now
}
let timer = Timer(timeInterval: 0.03, repeats: true) { _ in look() }
RunLoop.main.add(timer, forMode: .common)
func at(_ s: Double, _ what: String, _ go: @escaping () -> Void) { DispatchQueue.main.asyncAfter(deadline: .now() + s) { print("== \(what)"); go() } }
func missionControl() { let p = Process(); p.executableURL = URL(fileURLWithPath: "/usr/bin/open"); p.arguments = ["-a", "Mission Control"]; try? p.run() }
at(2, "start") { order("on the desktop") }
at(3, "into full screen") { win.toggleFullScreen(nil) }
at(7, "there") { order("in full screen") }
at(8, "out of full screen") { win.toggleFullScreen(nil) }
at(13, "into full screen") { win.toggleFullScreen(nil) }
at(18, "out of full screen") { win.toggleFullScreen(nil) }
at(23, "Mission Control") { missionControl() }
at(25.5, "there") { order("in Mission Control") }
at(27, "Mission Control again: closes") { missionControl() }
at(31, "full: \(win.styleMask.contains(.fullScreen))") { exit(0) }
app.run()

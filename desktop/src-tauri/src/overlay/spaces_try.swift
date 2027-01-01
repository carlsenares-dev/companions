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
let ways: [(String, NSWindow.CollectionBehavior)] = [
  ("transient", [.canJoinAllSpaces, .canJoinAllApplications, .transient, .ignoresCycle, .fullScreenAuxiliary]),
  ("stationary", [.canJoinAllSpaces, .canJoinAllApplications, .stationary, .ignoresCycle, .fullScreenAuxiliary]),
  ("stationary-plain", [.canJoinAllSpaces, .stationary, .ignoresCycle, .fullScreenAuxiliary]),
  ("neither", [.canJoinAllSpaces, .canJoinAllApplications, .ignoresCycle, .fullScreenAuxiliary]),
]
var names: [Int: String] = [:], panels: [NSPanel] = []
for (i, way) in ways.enumerated() {
  let p = NSPanel(contentRect: NSRect(x: 200 + 150 * i, y: 60, width: 100, height: 100), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
  p.hidesOnDeactivate = false; p.canHide = false; p.level = NSWindow.Level(rawValue: 21); p.collectionBehavior = way.1; p.ignoresMouseEvents = true
  p.animationBehavior = .none; p.backgroundColor = .red; p.orderFrontRegardless()
  names[p.windowNumber] = way.0; panels.append(p)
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
at(3, "into full screen") { win.toggleFullScreen(nil) }
at(8, "out of full screen") { win.toggleFullScreen(nil) }
at(13, "into full screen") { win.toggleFullScreen(nil) }
at(18, "out of full screen") { win.toggleFullScreen(nil) }
at(23, "Mission Control") { missionControl() }
at(27, "Mission Control again: closes") { missionControl() }
at(31, "full: \(win.styleMask.contains(.fullScreen))") { exit(0) }
app.run()

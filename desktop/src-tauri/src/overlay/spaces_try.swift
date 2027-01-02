// Only for trying, and only on a throwaway Mac of GitHub's: what becomes of a window that is in a Space of its own. It prints facts and
// decides nothing. live_tries_spaces (macos.rs) compiles it once and runs it once for each part:
//   prepare  the system's animations on, as on a person's Mac
//   a        membership and order after orderOut, alpha 0, the ordinary Spaces and back; how the membership can be read
//   b        what the Dock says through accessibility when Mission Control and the like open and close
//   c        the Dock's window at layer 18: when it is there, and when not
//   d        the program is killed: what is left, and a second copy at once
//   e        which windows of the system lie above it (the last one: it locks the screen)
//   f        a second display, made by the program
//   g        what pictures of the screen and of another window show of it
//   copy     the second copy that part d starts
// A line "ANSWER a: ..." ends each part. Times are ms since the last line that starts with "--".
import AppKit
import ScreenCaptureKit

setvbuf(stdout, nil, _IONBF, 0)
signal(SIGPIPE, SIG_IGN)
guard ProcessInfo.processInfo.environment["RUNNER_ENVIRONMENT"] == "github-hosted" else {
  print("only on a Mac of GitHub's: it takes the screen, changes settings and locks it")
  exit(2)
}
// Whatever happens, it is gone after that. (Also the copy, should the part that started it be gone.)
alarm(85)

let program = CommandLine.arguments[0]
let part = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : ""
let began = DispatchTime.now().uptimeNanoseconds
var since = 0.0
var listFailed = 0  // how often the window list was empty or missing

func ms() -> Double { Double(DispatchTime.now().uptimeNanoseconds - began) / 1e6 }
func act(_ what: String) { since = ms(); print("-- \(what)") }
func say(_ what: String) { print(String(format: "  +%5.0f ms  ", ms() - since) + what) }
func answer(_ what: String) {
  let doubt = listFailed == 0 ? "" : "; THE WINDOW LIST WAS EMPTY \(listFailed) TIMES"
  print("ANSWER \(part): \(what)\(doubt)")
}
func after(_ time: Double?) -> String { time.map { String(format: "%.0f ms", $0) } ?? "never" }

// ---------- what macOS has and doesn't document ----------
// Each is looked up by its name. SkyLight's functions are the CGS ones of older collections with other first letters. The sources:
//   [yabai]    github.com/koekeishiya/yabai, src/misc/extern.h and src/osax/payload.m
//   [hs]       github.com/Hammerspoon/hammerspoon, extensions/spaces/private.h
//   [CGS]      github.com/NUIKit/CGSInternal, CGSSpace.h
//   [notch]    github.com/TheBoredTeam/boring.notch, boringNotch/private/CGSSpace.swift (after avaidyam/Parrot)
//   [SLW]      github.com/Lakr233/SkyLightWindow, SkyLightOperator.swift
//   [alt-tab]  github.com/lwouis/alt-tab-macos, src/macos/api-wrappers
// A Space's number has 64 bits in all of them but SLW. What is returned as "Copy" is never released here: it leaks a little, and no more.

let sky = dlopen("/System/Library/PrivateFrameworks/SkyLight.framework/SkyLight", RTLD_NOW)
let everywhere = UnsafeMutableRawPointer(bitPattern: -2)  // RTLD_DEFAULT: all that is loaded

func find<T>(_ name: String, _ type: T.Type, _ library: UnsafeMutableRawPointer?) -> T? {
  guard let at = dlsym(library, name) else { print("NOT THERE: \(name)"); return nil }
  return unsafeBitCast(at, to: type)
}

typealias Conn = @convention(c) () -> Int32
typealias Create = @convention(c) (Int32, Int, UnsafeRawPointer?) -> UInt64
typealias SetLevel = @convention(c) (Int32, UInt64, Int32) -> Int32
typealias OfSpaces = @convention(c) (Int32, CFArray) -> Int32
typealias Move = @convention(c) (Int32, UInt64, CFArray, Int32) -> Int32
typealias OfSpace = @convention(c) (Int32, UInt64) -> Void
typealias Pairs = @convention(c) (Int32, CFArray, CFArray) -> Void
typealias SpacesOf = @convention(c) (Int32, Int32, CFArray) -> CFArray?
typealias WindowsOf = @convention(c) (Int32, UInt32, CFArray, UInt32, UnsafeMutablePointer<UInt64>, UnsafeMutablePointer<UInt64>) -> CFArray?
typealias Active = @convention(c) (Int32) -> UInt64
typealias All = @convention(c) (Int32, Int32) -> CFArray?
typealias Kind = @convention(c) (Int32, UInt64) -> Int32
typealias Owners = @convention(c) (Int32, UInt64) -> CFArray?
typealias Name = @convention(c) (Int32, UInt64) -> CFString?
typealias Heard = @convention(c) (UInt32, UnsafeMutableRawPointer?, Int, UnsafeMutableRawPointer?, Int32) -> Void
typealias Register = @convention(c) (Int32, UnsafeMutableRawPointer, UInt32, UnsafeMutableRawPointer?) -> Int32
typealias DockSend = @convention(c) (CFString, Int32) -> Int32
typealias LockScreen = @convention(c) () -> Void

// The five of the first try. [SLW]; [CGS] and [notch] have create as (cid, a flag that has to be 1, options or null) -> 64 bits.
let mainConnection = find("SLSMainConnectionID", Conn.self, sky)
let create = find("SLSSpaceCreate", Create.self, sky)
let setLevel = find("SLSSpaceSetAbsoluteLevel", SetLevel.self, sky)
let showSpaces = find("SLSShowSpaces", OfSpaces.self, sky)
let move = find("SLSSpaceAddWindowsAndRemoveFromSpaces", Move.self, sky)
// void SLSHideSpaces(int cid, CFArrayRef spaces) [yabai, payload.m]; a CGError in a comment of [SLW]. What it returns may mean nothing.
let hideSpaces = find("SLSHideSpaces", OfSpaces.self, sky)
// void CGSSpaceDestroy(cid, sid) [CGS] [notch]
let destroySpace = find("SLSSpaceDestroy", OfSpace.self, sky)
// void CGSRemoveWindowsFromSpaces(cid, CFArrayRef windows, CFArrayRef spaces) [CGS] [notch]
let removeWindows = find("SLSRemoveWindowsFromSpaces", Pairs.self, sky)
// CFArrayRef SLSCopySpacesForWindows(int cid, int selector, CFArrayRef windows), the selector 7 for all [yabai] [hs] [alt-tab]
let spacesOf = find("SLSCopySpacesForWindows", SpacesOf.self, sky)
// CFArrayRef SLSCopyWindowsWithOptionsAndTags(int cid, uint32_t owner, CFArrayRef spaces, uint32_t options, uint64_t *set, uint64_t *clear),
// options 2, or 7 with the minimized ones [yabai, also src/space.c] [hs]
let windowsOf = find("SLSCopyWindowsWithOptionsAndTags", WindowsOf.self, sky)
// uint64_t SLSGetActiveSpace(int cid) [hs]
let activeSpace = find("SLSGetActiveSpace", Active.self, sky)
// CFArrayRef CGSCopySpaces(cid, mask) [CGS]
let copySpaces = find("SLSCopySpaces", All.self, sky)
// int SLSSpaceGetType(int cid, uint64_t sid) [yabai] [hs]
let kindOf = find("SLSSpaceGetType", Kind.self, sky)
// CFArrayRef CGSSpaceCopyOwners(cid, sid): pids [CGS]
let ownersOf = find("SLSSpaceCopyOwners", Owners.self, sky)
// CFStringRef SLSSpaceCopyName(int cid, uint64_t sid) [yabai]
let nameOf = find("SLSSpaceCopyName", Name.self, sky)
// CGError SLSRegisterConnectionNotifyProc(int cid, callback, uint32_t event, void *context), the callback
// void (uint32_t event, void *data, size_t length, void *context, int cid) [yabai] [alt-tab]
let register = find("SLSRegisterConnectionNotifyProc", Register.self, sky)
// CGError CoreDockSendNotification(CFStringRef, int), in HIServices, which AppKit brings along [yabai] [hs]
let dockSend = find("CoreDockSendNotification", DockSend.self, everywhere)

let connection: Int32 = mainConnection?() ?? 0

func numbers(_ list: CFArray?) -> [UInt64]? {
  guard let list else { return nil }
  return (list as NSArray).compactMap { ($0 as? NSNumber)?.uint64Value }
}
func listed(_ list: [UInt64]?) -> String {
  guard let list else { return "no answer" }
  return "\(list)"
}
func number(_ w: NSWindow) -> UInt64 { UInt64(max(0, w.windowNumber)) }

// Masks as in [CGS]: current 1, others 2, user 4, and 8 for the system's own in a later copy of it; 1 << 16 visible. The others use 7.
let masks: [Int32] = [7, 15, 0x1000F]
func spacesBy(_ mask: Int32, _ window: UInt64) -> [UInt64]? {
  guard let spacesOf else { return nil }
  return numbers(spacesOf(connection, mask, [window] as CFArray))
}
// The Spaces a window is in, by any of the masks.
func spaces(_ window: UInt64) -> [UInt64]? {
  var all = Set<UInt64>()
  var answered = false
  for mask in masks {
    guard let some = spacesBy(mask, window) else { continue }
    answered = true
    all.formUnion(some)
  }
  return answered ? all.sorted() : nil
}
// The windows a Space has.
func windows(_ space: UInt64) -> [UInt64]? {
  guard let windowsOf else { return nil }
  var set: UInt64 = 0
  var clear: UInt64 = 0
  return numbers(windowsOf(connection, 0, [space] as CFArray, 7, &set, &clear))
}
func allSpaces() -> Set<UInt64> {
  guard let copySpaces else { return [] }
  var all = Set<UInt64>()
  for mask in masks { all.formUnion(numbers(copySpaces(connection, mask)) ?? []) }
  return all
}

// A Space of its own, at the absolute level 0.
func ownSpace() -> UInt64? {
  guard let create, let setLevel, let showSpaces, move != nil else { say("no Space of its own: a function is missing"); return nil }
  let space = create(connection, 1, nil)
  guard space != 0 else { say("SLSSpaceCreate gave 0"); return nil }
  let level = setLevel(connection, space, 0)
  let shown = showSpaces(connection, [space] as CFArray)
  say("a Space of its own: \(space); SLSSpaceSetAbsoluteLevel \(level), SLSShowSpaces \(shown)")
  return space
}
func put(_ w: NSWindow, _ space: UInt64) {
  guard let move else { return }
  let got = move(connection, space, [number(w)] as CFArray, 7)
  say("SLSSpaceAddWindowsAndRemoveFromSpaces(\(space), \(nameOfWindow(w)), 7): \(got)")
}
func takeOut(_ w: NSWindow, _ space: UInt64) {
  guard let removeWindows else { return }
  removeWindows(connection, [number(w)] as CFArray, [space] as CFArray)
}

// ---------- what SkyLight tells of Spaces ----------
struct Event { let at: Double, event: UInt32, space: UInt64 }
let guarding = NSLock()
var events: [Event] = [], told = 0
// (It comes on whatever thread hears it. Only noted here, and looked at in rest().)
func heard(_ event: UInt32, _ space: UInt64) {
  let at = ms()
  guarding.lock()
  events.append(Event(at: at, event: event, space: space))
  guarding.unlock()
}
let heardSky: Heard = { event, data, length, _, _ in
  var space: UInt64 = 0
  if let data, length >= 8 { memcpy(&space, data, 8) }
  heard(event, space)
}
// 1327 a Space is made, 1328 one is gone, 1204 Mission Control opens, in systems before 12 [yabai, src/yabai.c and src/mission_control.c].
func listenToSky() {
  guard let register else { return }
  for event in [UInt32(1327), UInt32(1328), UInt32(1204)] {
    print("SLSRegisterConnectionNotifyProc \(event): \(register(connection, unsafeBitCast(heardSky, to: UnsafeMutableRawPointer.self), event, nil))")
  }
}
func eventsSoFar() -> [Event] {
  guarding.lock()
  defer { guarding.unlock() }
  return events
}
func tellEvents() {
  let all = eventsSoFar()
  guard told < all.count else { return }
  for e in all[told...] {
    var words = String(format: "  +%5.0f ms  ", e.at - since) + "SKYLIGHT SAYS \(e.event), Space \(e.space)"
    if e.event == 1327 {
      words += ", type \(kindOf?(connection, e.space) ?? -1)"
      if let name = nameOf?(connection, e.space) { words += ", name \(name)" }
    }
    print(words)
  }
  told = all.count
}

// ---------- the program itself ----------
let app = NSApplication.shared
app.setActivationPolicy(part == "copy" ? .accessory : .regular)
app.finishLaunching()

// Goes on with what an app does all the time, for so many ms or until that is true.
@discardableResult
func rest(_ howLong: Double, until done: () -> Bool = { false }) -> Bool {
  let end = ms() + howLong
  while true {
    tellEvents()
    if done() { return true }
    if ms() >= end { return false }
    autoreleasepool {
      if let event = app.nextEvent(matching: .any, until: Date(timeIntervalSinceNow: 0.004), inMode: .default, dequeue: true) { app.sendEvent(event) }
    }
  }
}

@discardableResult
func start(_ words: [String]) -> Process? {
  let p = Process()
  p.executableURL = URL(fileURLWithPath: "/usr/bin/env")
  p.arguments = words
  do { try p.run() } catch { say("\(words) did not start: \(error)"); return nil }
  return p
}
// Waits for its end. Whether it ended well.
@discardableResult
func run(_ words: [String], _ limit: Double = 8000) -> Bool {
  guard let p = start(words) else { return false }
  guard rest(limit, until: { !p.isRunning }) else { say("\(words) took too long"); p.terminate(); return false }
  if p.terminationStatus != 0 { say("\(words) ended with \(p.terminationStatus)") }
  return p.terminationStatus == 0
}

// As our overlays are: on every Space, above the Dock.
let usual: NSWindow.CollectionBehavior = [.canJoinAllSpaces, .canJoinAllApplications, .transient, .ignoresCycle, .fullScreenAuxiliary]
let red = NSColor(srgbRed: 1, green: 0, blue: 0, alpha: 1)
var names: [Int: String] = [:]
var kept: [NSWindow] = []  // (one that nobody holds is gone from the screen)
func nameOfWindow(_ w: NSWindow) -> String { names[w.windowNumber] ?? "?" }

func panel(_ name: String, _ x: CGFloat, _ y: CGFloat = 80, _ color: NSColor = red) -> NSPanel {
  let p = NSPanel(contentRect: NSRect(x: x, y: y, width: 60, height: 60), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
  p.isReleasedWhenClosed = false
  p.hidesOnDeactivate = false
  p.canHide = false
  p.level = NSWindow.Level(rawValue: 21)
  p.collectionBehavior = usual
  p.ignoresMouseEvents = true
  p.animationBehavior = .none
  p.backgroundColor = color
  p.orderFrontRegardless()
  names[p.windowNumber] = name
  kept.append(p)
  return p
}
// An app's ordinary window, in front and active.
func ordinaryWindow() -> NSWindow {
  let w = NSWindow(contentRect: NSRect(x: 200, y: 200, width: 600, height: 400), styleMask: [.titled, .closable, .resizable, .miniaturizable], backing: .buffered, defer: false)
  w.isReleasedWhenClosed = false
  w.collectionBehavior = [.fullScreenPrimary]
  w.title = "try"
  w.backgroundColor = .white
  names[w.windowNumber] = "WINDOW"
  kept.append(w)
  w.makeKeyAndOrderFront(nil)
  app.activate(ignoringOtherApps: true)
  return w
}

// ---------- the window list ----------
struct Row { let number: Int, pid: Int, layer: Int, owner: String, alpha: Double, frame: CGRect }

func rows(_ options: CGWindowListOption = [.optionOnScreenOnly]) -> [Row] {
  guard let all = CGWindowListCopyWindowInfo(options, kCGNullWindowID) as? [[String: Any]], !all.isEmpty else {
    listFailed += 1
    if listFailed == 1 { say("THE WINDOW LIST IS EMPTY OR MISSING") }
    return []
  }
  return all.compactMap { w in
    guard let number = w["kCGWindowNumber"] as? Int else { return nil }
    let b = w["kCGWindowBounds"] as? [String: Double] ?? [:]
    let x: Double = b["X"] ?? 0
    let y: Double = b["Y"] ?? 0
    let width: Double = b["Width"] ?? 0
    let height: Double = b["Height"] ?? 0
    let pid: Int = w["kCGWindowOwnerPID"] as? Int ?? 0
    let layer: Int = w["kCGWindowLayer"] as? Int ?? 0
    let owner: String = w["kCGWindowOwnerName"] as? String ?? "?"
    let alpha: Double = w["kCGWindowAlpha"] as? Double ?? -1
    return Row(number: number, pid: pid, layer: layer, owner: owner, alpha: alpha, frame: CGRect(x: x, y: y, width: width, height: height))
  }
}
func title(_ r: Row) -> String { names[r.number] ?? "\(r.owner)#\(r.number) l\(r.layer)" }
func measure(_ f: CGRect) -> String { "\(Int(f.minX)),\(Int(f.minY)) \(Int(f.width))x\(Int(f.height))" }
func full(_ r: Row) -> String { "\(title(r)) \(measure(r.frame)) a\(r.alpha)" }
func row(_ w: NSWindow, _ list: [Row]) -> Row? { list.first(where: { $0.number == w.windowNumber }) }

// From the front to the back.
func order(_ when: String) { say("ORDER \(when): " + rows().map { title($0) }.joined(separator: " > ")) }
// What lies above a window, or nil when it isn't on the screen.
func above(_ w: NSWindow) -> [String]? {
  let list = rows()
  guard let at = list.firstIndex(where: { $0.number == w.windowNumber }) else { return nil }
  return list[..<at].map { title($0) }
}
func compared(_ before: [String]?, _ now: [String]?) -> String {
  guard let before, let now else { return "its place in the order can't be told, it isn't in the list" }
  if before == now { return "the same windows above it as before" }
  let was = before.joined(separator: " > ")
  let this = now.joined(separator: " > ")
  return "OTHER windows above it: before [\(was)], now [\(this)]"
}

// Prints what changes in the list: windows that come and go at once, those that only move at most every 100 ms.
final class Watch {
  var last: [Int: Row] = [:]
  var printed = 0.0
  func begin() {
    last = [:]
    for r in rows() { last[r.number] = r }
  }
  @discardableResult
  func look() -> [Row] {
    let list = rows()
    var now: [Int: Row] = [:]
    for r in list { now[r.number] = r }
    var said: [String] = []
    for r in list {
      if let old = last[r.number] {
        if old.layer != r.layer { said.append("NOW " + full(r)) }
      } else {
        said.append("NEW " + full(r))
      }
    }
    for r in last.values where now[r.number] == nil { said.append("GONE " + title(r)) }
    if said.isEmpty && ms() - printed < 100 { return list }
    for r in list {
      guard let old = last[r.number], old.layer == r.layer else { continue }
      if old.frame != r.frame || old.alpha != r.alpha { said.append(full(r)) }
    }
    if !said.isEmpty {
      say(said.joined(separator: " ; "))
      printed = ms()
    }
    last = now
    return list
  }
}
let watch = Watch()
func watchFor(_ howLong: Double) { rest(howLong) { watch.look(); return false } }

// Where a window was from left to right while something went on.
struct Track { var low = Double.infinity, high = -Double.infinity, looks = 0, gone = 0 }
func stood(_ t: Track?) -> String {
  guard let t, t.looks > 0 else { return "never in the list" }
  if t.high - t.low > 1 { return "slid along (x from \(Int(t.low)) to \(Int(t.high)))" }
  return t.gone == 0 ? "stood still" : "stood still, but was missing in \(t.gone) of \(t.looks + t.gone) looks"
}
func slid(_ t: Track?) -> Bool {
  guard let t, t.looks > 0 else { return false }
  return t.high - t.low > 50
}
// A window goes to full screen and back. What these others did meanwhile.
func slides(_ window: NSWindow, _ others: [NSWindow]) -> [Int: Track] {
  var tracks: [Int: Track] = [:]
  for w in others { tracks[w.windowNumber] = Track() }
  for into in [true, false] {
    act(into ? "the window goes to full screen" : "the window comes back from full screen")
    window.toggleFullScreen(nil)
    rest(into ? 3000 : 3500) {
      let list = watch.look()
      for w in others {
        var t = tracks[w.windowNumber] ?? Track()
        if let r = row(w, list) {
          t.low = min(t.low, Double(r.frame.minX))
          t.high = max(t.high, Double(r.frame.minX))
          t.looks += 1
        } else {
          t.gone += 1
        }
        tracks[w.windowNumber] = t
      }
      return false
    }
    if window.styleMask.contains(.fullScreen) != into { say("IT DID NOT CHANGE: full screen \(!into)") }
    order(into ? "in full screen" : "back on the desktop")
  }
  for w in others { say("\(nameOfWindow(w)): \(stood(tracks[w.windowNumber]))") }
  return tracks
}

// ---------- keys, clicks, the Dock ----------
func key(_ code: CGKeyCode, _ flags: CGEventFlags = [], _ ways: [Bool] = [true, false]) {
  for down in ways {
    guard let event = CGEvent(keyboardEventSource: CGEventSource(stateID: .hidSystemState), virtualKey: code, keyDown: down) else { continue }
    event.flags = flags
    event.post(tap: .cghidEventTap)
  }
}
let escape: CGKeyCode = 53
func pointer(_ type: CGEventType, _ x: Double, _ y: Double) {
  CGEvent(mouseEventSource: CGEventSource(stateID: .hidSystemState), mouseType: type, mouseCursorPosition: CGPoint(x: x, y: y), mouseButton: .left)?.post(tap: .cghidEventTap)
}
func click(_ x: Double, _ y: Double) {
  pointer(.mouseMoved, x, y)
  rest(80)
  pointer(.leftMouseDown, x, y)
  rest(60)
  pointer(.leftMouseUp, x, y)
}

func dockPid() -> pid_t? { NSRunningApplication.runningApplications(withBundleIdentifier: "com.apple.dock").first?.processIdentifier }
func attribute(_ e: AXUIElement, _ name: String) -> CFTypeRef? {
  var value: CFTypeRef?
  return AXUIElementCopyAttributeValue(e, name as CFString, &value) == .success ? value : nil
}
func children(_ e: AXUIElement) -> [AXUIElement] { attribute(e, "AXChildren") as? [AXUIElement] ?? [] }
func dockIcon(_ name: String, _ value: String) -> AXUIElement? {
  guard let pid = dockPid() else { return nil }
  for list in children(AXUIElementCreateApplication(pid)) {
    for icon in children(list) {
      if let has = attribute(icon, name) as? String, has == value { return icon }
    }
  }
  return nil
}
func allowed() -> Bool {
  let trusted = AXIsProcessTrusted()
  print("Accessibility: \(trusted ? "trusted" : "NOT TRUSTED"); may post keys and clicks: \(CGPreflightPostEventAccess())")
  AXUIElementSetMessagingTimeout(AXUIElementCreateSystemWide(), 1)
  return trusted
}

// What the Dock says about Mission Control. The four names and the way to ask for them: [yabai, src/mission_control.c] and
// [alt-tab, MissionControlOverlay.swift, DockEvents.swift]; alt-tab notes that the Dock of macOS 27 takes them and says nothing.
struct Note { let at: Double, name: String }
var notes: [Note] = []
var observer: AXObserver?
let heardDock: AXObserverCallback = { _, _, word, _ in
  notes.append(Note(at: ms(), name: word as String))
  say("THE DOCK SAYS \(word as String)")
}
func observeDock() -> String {
  guard let pid = dockPid() else { return "there is no Dock" }
  var new: AXObserver?
  let error = AXObserverCreate(pid, heardDock, &new)
  guard error == .success, let made = new else { return "AXObserverCreate \(error.rawValue)" }
  observer = made
  let dock = AXUIElementCreateApplication(pid)
  var said: [String] = []
  for name in ["AXExposeShowAllWindows", "AXExposeShowFrontWindows", "AXExposeShowDesktop", "AXExposeExit"] {
    said.append("\(name) \(AXObserverAddNotification(made, dock, name as CFString, nil).rawValue)")
  }
  CFRunLoopAddSource(CFRunLoopGetMain(), AXObserverGetRunLoopSource(made), .commonModes)
  return said.joined(separator: ", ")
}

// ---------- Mission Control and the like ----------
func dock(_ word: String) {
  guard let dockSend else { say("no CoreDockSendNotification"); return }
  say("CoreDockSendNotification(\(word)): \(dockSend(word as CFString, 0))")
}
// The words for the Dock: [hs, extensions/spaces/spaces.lua], all four. The program of Mission Control sends the first three itself, by
// the number it is started with.
struct Gesture { let name: String, ways: [(String, () -> Void)] }
let missionProgram = "/System/Applications/Mission Control.app/Contents/MacOS/Mission Control"
let gestures: [Gesture] = [
  Gesture(name: "Mission Control", ways: [
    ("a word to the Dock", { dock("com.apple.expose.awake") }),
    ("open -a", { start(["open", "-a", "Mission Control"]) }),
  ]),
  Gesture(name: "one app's windows", ways: [
    ("a word to the Dock", { dock("com.apple.expose.front.awake") }),
    ("its program with 2", { start([missionProgram, "2"]) }),
    ("control and arrow down", { key(125, [.maskControl, .maskSecondaryFn, .maskNumericPad]) }),
  ]),
  Gesture(name: "show desktop", ways: [
    ("a word to the Dock", { dock("com.apple.showdesktop.awake") }),
    ("its program with 1", { start([missionProgram, "1"]) }),
    ("F11", { key(103, [.maskSecondaryFn]) }),
  ]),
  Gesture(name: "Launchpad (Apps)", ways: [
    ("a word to the Dock", { dock("com.apple.launchpad.toggle") }),
    ("open -a", { start(["open", "-a", "Apps"]) }),
  ]),
]

// The window this is about: the Dock's at layer 18.
func cover(_ list: [Row]) -> Row? { list.first(where: { $0.owner == "Dock" && $0.layer == 18 }) }

// What was seen of one of them. Times from its start, and for the end from the word that closes it.
struct Seen {
  var way = ""
  var sign: Double?, signs = ""
  var opening: [String] = [], closing: [String] = []
  var cover: Double?, coverAt = "", coverGone: Double?, back: Double?
  var closedBy = "nothing"
}

func play(_ g: Gesture, _ window: NSWindow) -> Seen {
  var seen = Seen()
  let before = rows()
  let known = Set(before.map { $0.number })
  let place = row(window, before)?.frame
  let me = Int(getpid())
  // What is another way than before: windows of others that weren't there, or our ordinary one elsewhere.
  func differences(_ list: [Row]) -> [String] {
    var all = list.filter { !known.contains($0.number) && $0.pid != me }.map { full($0) }
    if row(window, list)?.frame != place { all.append("our ordinary window is elsewhere") }
    return all
  }
  func words(_ from: Int) -> [String] { notes[from...].map { "\($0.name) +" + after($0.at - since) } }
  func noteCover(_ list: [Row]) {
    guard seen.cover == nil, let c = cover(list) else { return }
    seen.cover = ms() - since
    seen.coverAt = measure(c.frame)
  }

  var close: () -> Void = {}
  for (name, go) in g.ways {
    act("\(g.name): \(name)")
    let from = notes.count
    go()
    let opened = rest(1500) {
      let list = watch.look()
      noteCover(list)
      let different = differences(list)
      if different.isEmpty { return false }
      seen.sign = ms() - since
      seen.signs = different.joined(separator: ", ")
      return true
    }
    if opened || notes.count > from {
      seen.way = name
      close = go
      rest(1800) { noteCover(watch.look()); return false }
      seen.opening = words(from)
      order("while it shows")
      break
    }
    say("nothing came of it")
  }
  guard !seen.way.isEmpty else { return seen }

  // (A window of the Dock can go later than ours is back.)
  func away(_ limit: Double) -> Bool {
    rest(limit) {
      let list = watch.look()
      if seen.cover != nil, seen.coverGone == nil, cover(list) == nil { seen.coverGone = ms() - since }
      if seen.back == nil, row(window, list)?.frame == place { seen.back = ms() - since }
      return differences(list).isEmpty
    }
  }
  act("\(g.name): away again, \(seen.way)")
  var from = notes.count
  close()
  if away(2500) {
    seen.closedBy = "the same again"
  } else {
    act("\(g.name): still there, Escape")
    from = notes.count
    seen.back = nil
    key(escape)
    if away(2000) { seen.closedBy = "Escape" }
  }
  watchFor(700)
  seen.closing = words(from)
  if seen.closedBy == "nothing" {
    say("STILL THERE: " + differences(rows()).joined(separator: ", ") + "; the Dock is started anew")
    run(["killall", "Dock"])
    watchFor(3000)
    say("asked the Dock again: " + observeDock())
    app.activate(ignoringOtherApps: true)
  }
  return seen
}

// ---------- prepare ----------
func prepare() {
  run(["sw_vers"])
  let reduced = { NSWorkspace.shared.accessibilityDisplayShouldReduceMotion }
  print("reduce motion before:", reduced())
  let domain = "com.apple.universalaccess", home = "/Users/\(NSUserName())/Library/Preferences/"
  run(["sudo", "-n", "defaults", "write", "/Library/Preferences/" + domain, "reduceMotion", "-bool", "false"])
  run(["sudo", "-n", "defaults", "write", home + domain, "reduceMotion", "-bool", "false"])
  run(["defaults", "write", domain, "reduceMotion", "-bool", "false"])
  run(["defaults", "delete", "com.apple.dock", "workspaces-swoosh-animation-off"])
  run(["sudo", "-n", "killall", "cfprefsd"])
  run(["killall", "Dock"])
  rest(4000)
  print("reduce motion after:", reduced())
}

// ---------- a ----------
func partA() {
  let window = ordinaryWindow()
  let ordinary = panel("ordinary", 30), stays = panel("stays", 110), out = panel("out-and-front", 190), clear = panel("clear", 270)
  let backs: [NSWindow] = [panel("back-1", 350), panel("back-2", 430), panel("back-3", 510), panel("back-4", 590)]
  guard let own = ownSpace() else { answer("could not be tried, because no Space of its own could be made"); return }
  var inside: [NSWindow] = [stays, out, clear]
  inside.append(contentsOf: backs)
  for p in inside { put(p, own) }
  rest(600)
  watch.begin()
  order("at the start")

  // Whether the two calls tell the one inside from the one that isn't.
  let one = spaces(number(stays)), other = spaces(number(ordinary)), has = windows(own)
  say("SLSCopySpacesForWindows: stays \(listed(one)), ordinary \(listed(other)); the shown Space \(activeSpace?(connection) ?? 0)")
  say("SLSCopyWindowsWithOptionsAndTags(\(own)): \(listed(has)), stays is \(number(stays)), ordinary is \(number(ordinary))")
  let reads = (one?.contains(own) ?? false) && !(other?.contains(own) ?? true)
  let readsToo = (has?.contains(number(stays)) ?? false) && !(has?.contains(number(ordinary)) ?? true)
  func member(_ p: NSWindow) -> String {
    var words: [String] = []
    if reads { words.append((spaces(number(p)) ?? []).contains(own) ? "IN IT" : "NOT IN IT") }
    if readsToo { words.append((windows(own) ?? []).contains(number(p)) ? "in it by the other call" : "not in it by the other call") }
    return words.isEmpty ? "can't be read" : words.joined(separator: ", ")
  }
  var results: [String] = []
  var telling: [String] = []
  for mask in masks {
    let itsOwn = spacesBy(mask, number(stays)), notIts = spacesBy(mask, number(ordinary))
    say("SLSCopySpacesForWindows with \(mask): stays \(listed(itsOwn)), ordinary \(listed(notIts))")
    if (itsOwn ?? []).contains(own) && !(notIts ?? [own]).contains(own) { telling.append("\(mask)") }
  }
  results.append("SLSCopySpacesForWindows tells membership: \(reads ? "yes, with the masks " + telling.joined(separator: ", ") : "NO")")
  results.append("SLSCopyWindowsWithOptionsAndTags tells it: \(readsToo ? "yes" : "NO")")

  var before = above(out)
  act("orderOut")
  out.orderOut(nil)
  watchFor(700)
  let whileOut = member(out) + (row(out, rows()) == nil ? ", not in the list" : ", STILL IN THE LIST")
  say("out-and-front while it is out: \(whileOut); Spaces \(listed(spaces(number(out))))")
  act("orderFrontRegardless")
  out.orderFrontRegardless()
  say("out-and-front at once: \(member(out))")
  watchFor(700)
  let outAgain = member(out)
  let outOrder = compared(before, above(out))
  say("out-and-front afterwards: \(outAgain); Spaces \(listed(spaces(number(out)))); \(outOrder)")
  order("after orderFront")
  results.append("while ordered out: \(whileOut); after orderFront: \(outAgain), \(outOrder)")

  before = above(clear)
  act("alpha 0")
  clear.alphaValue = 0
  watchFor(700)
  let whileClear = member(clear) + (row(clear, rows()) == nil ? ", not in the list" : ", still in the list")
  say("clear at alpha 0: \(whileClear); \(compared(before, above(clear)))")
  act("alpha 1")
  clear.alphaValue = 1
  watchFor(700)
  let clearAgain = member(clear)
  let clearOrder = compared(before, above(clear))
  say("clear afterwards: \(clearAgain); \(clearOrder)")
  results.append("at alpha 0: \(whileClear); at alpha 1 again: \(clearAgain), \(clearOrder)")

  // Four ways back to the ordinary Spaces, each with a window of its own.
  let ways: [(String, (NSWindow) -> Void)] = [
    ("SLSRemoveWindowsFromSpaces", { p in
      takeOut(p, own)
    }),
    ("SLSRemoveWindowsFromSpaces, orderOut and orderFront", { p in
      takeOut(p, own)
      p.orderOut(nil)
      p.orderFrontRegardless()
    }),
    ("another collection behavior and the usual one again", { p in
      p.collectionBehavior = [.moveToActiveSpace]
      rest(100)
      p.collectionBehavior = usual
    }),
    ("SLSSpaceAddWindowsAndRemoveFromSpaces into the shown Space, then another behavior and the usual one again", { p in
      if let now = activeSpace?(connection), now != 0 { put(p, now) }
      p.collectionBehavior = [.moveToActiveSpace]
      rest(100)
      p.collectionBehavior = usual
    }),
  ]
  var backTexts: [String] = []
  for (i, p) in backs.enumerated() {
    act("\(nameOfWindow(p)) to the ordinary Spaces: \(ways[i].0)")
    ways[i].1(p)
    watchFor(500)
    let now = spaces(number(p)), usually = spaces(number(ordinary))
    let same = now != nil && usually != nil && Set(now ?? []) == Set(usually ?? [])
    let words = "\(member(p)), \(same ? "the same Spaces as the ordinary one" : "OTHER Spaces \(listed(now)) than the ordinary one \(listed(usually))"), \(row(p, rows()) == nil ? "NOT ON THE SCREEN" : "on the screen")"
    say("\(nameOfWindow(p)): \(words)")
    backTexts.append(words)
  }
  order("four of them back in the ordinary Spaces")

  var others: [NSWindow] = [ordinary]
  others.append(contentsOf: inside)
  let first = slides(window, others)
  let proof = slid(first[ordinary.windowNumber])
  if !proof { results.append("THE ORDINARY ONE DID NOT SLIDE IN THE FIRST SLIDE, so that one proves nothing") }
  for p in [stays, out, clear] { results.append("in the slide \(nameOfWindow(p)) \(stood(first[p.windowNumber]))") }
  for (i, p) in backs.enumerated() { results.append("way back \(i + 1) (\(ways[i].0)): \(backTexts[i]), in the slide it \(stood(first[p.windowNumber]))") }

  act("the four into the Space of its own again")
  for p in backs { put(p, own) }
  watchFor(600)
  for (i, p) in backs.enumerated() {
    say("\(nameOfWindow(p)): \(member(p))")
    backTexts[i] = member(p)
  }
  order("all in the Space of its own again")
  let second = slides(window, others)
  if !slid(second[ordinary.windowNumber]) { results.append("THE ORDINARY ONE DID NOT SLIDE IN THE SECOND SLIDE, so that one proves nothing") }
  for (i, p) in backs.enumerated() { results.append("in again after way \(i + 1): \(backTexts[i]), in the slide it \(stood(second[p.windowNumber]))") }
  for p in inside { say("\(nameOfWindow(p)) at the end: \(member(p))") }
  answer(results.joined(separator: "; "))
}

// ---------- b and c ----------
func partB() {
  let trusted = allowed()
  print("the names in the Dock's own file:")
  run(["sh", "-c", "grep -a -o 'AXExpose[A-Za-z]*' /System/Library/CoreServices/Dock.app/Contents/MacOS/Dock | sort | uniq -c"])
  let asked = observeDock()
  print("AXObserverAddNotification (0 is well): \(asked)")
  listenToSky()
  let window = ordinaryWindow(), inside = panel("own", 110)
  _ = panel("ordinary", 30)
  if let own = ownSpace() { put(inside, own) }
  rest(1000)
  watch.begin()
  order("at the start")
  var results: [String] = []
  for g in gestures {
    let from = eventsSoFar().count
    let seen = play(g, window)
    guard !seen.way.isEmpty else { results.append("\(g.name): could not be opened, nothing came of any way"); continue }
    let new = eventsSoFar()[from...]
    let sky = "SkyLight told of \(new.filter { $0.event == 1327 }.count) Spaces made and \(new.filter { $0.event == 1328 }.count) gone"
    let open = seen.opening.isEmpty ? "NOTHING" : seen.opening.joined(separator: ", ")
    let end = seen.closing.isEmpty ? "NOTHING" : seen.closing.joined(separator: ", ")
    results.append("\(g.name) (\(seen.way), first seen in the window list +\(after(seen.sign))): the Dock said \(open); at the end (closed by \(seen.closedBy), our window back +\(after(seen.back))) \(end); \(sky)")
  }
  let all = results.joined(separator: "; ")
  if !trusted { answer("could not be tried, because macOS doesn't let this program use Accessibility (\(asked)); \(all)"); return }
  if observer == nil { answer("could not be tried, because the Dock can't be asked (\(asked)); \(all)"); return }
  answer("asked for: \(asked); \(all)")
}

func partC() {
  let trusted = allowed()
  listenToSky()
  let window = ordinaryWindow(), inside = panel("own", 110)
  _ = panel("ordinary", 30)
  if let own = ownSpace() { put(inside, own) }
  rest(1000)
  watch.begin()
  order("at the start")
  var results: [String] = []
  for g in gestures {
    let seen = play(g, window)
    if seen.way.isEmpty { results.append("\(g.name): could not be opened, nothing came of any way"); continue }
    guard let there = seen.cover else {
      results.append("\(g.name): opened (\(seen.signs)), NO window of the Dock at layer 18")
      continue
    }
    results.append("\(g.name): there +\(after(there)) after its start (the first thing seen +\(after(seen.sign))), at \(seen.coverAt), gone +\(after(seen.coverGone)) after its end began (closed by \(seen.closedBy), our window back at its place +\(after(seen.back)))")
  }

  // Whether it is ever there otherwise.
  var never: [String] = [], ever: [String] = [], untried: [String] = []
  func other(_ name: String, _ howLong: Double, _ go: () -> Bool) {
    act(name)
    guard go() else { say("could not be tried"); untried.append(name); return }
    var at: Double?
    rest(howLong) {
      if at == nil, cover(watch.look()) != nil { at = ms() - since }
      return false
    }
    if let at { ever.append("\(name) +\(after(at))") } else { never.append(name) }
  }
  other("nothing happens", 2000) { true }
  other("another app comes to the front", 1500) { start(["open", "-a", "Finder"]) != nil }
  other("command and tab held", 1500) {
    guard trusted else { return false }
    key(55, .maskCommand, [true])
    key(48, .maskCommand)
    return true
  }
  order("while command is held")
  key(55, [], [false])
  rest(500)
  other("the menu of an icon in the Dock", 1500) {
    guard let icon = dockIcon("AXTitle", "Finder") else { return false }
    say("AXShowMenu: \(AXUIElementPerformAction(icon, "AXShowMenu" as CFString).rawValue)")
    return true
  }
  order("with the menu of an icon")
  key(escape)
  rest(500)
  other("a folder in the Dock opens", 1500) {
    guard let folder = dockIcon("AXSubrole", "AXFolderDockItem") else { return false }
    say("AXPress: \(AXUIElementPerformAction(folder, "AXPress" as CFString).rawValue)")
    return true
  }
  order("with a folder of the Dock")
  key(escape)
  rest(500)
  app.activate(ignoringOtherApps: true)
  rest(500)
  for into in [true, false] {
    other(into ? "a window goes to full screen" : "a window comes back from full screen", 3000) { window.toggleFullScreen(nil); return true }
    if window.styleMask.contains(.fullScreen) != into { say("IT DID NOT CHANGE: full screen \(!into)"); untried.append("full screen \(into)") }
  }
  results.append("otherwise seen: \(ever.isEmpty ? "never" : ever.joined(separator: ", ")); not seen with: \(never.joined(separator: ", ")); not tried: \(untried.isEmpty ? "-" : untried.joined(separator: ", "))")
  answer(results.joined(separator: "; "))
}

// ---------- d ----------
// The second copy: "window" makes its window in a Space of its own, "destroy" takes that Space away, "end" ends it without doing so.
// It also ends when the one that started it is gone.
var copyPanel: NSPanel?, copySpace: UInt64 = 0
func obey(_ word: String) {
  switch word {
  case "window":
    let p = panel("copy", 300)
    copyPanel = p
    if let own = ownSpace() { copySpace = own; put(p, own) }
    print("window \(p.windowNumber) space \(copySpace)")
  case "destroy":
    print("SLSHideSpaces: \(hideSpaces?(connection, [copySpace] as CFArray) ?? -1)")
    destroySpace?(connection, copySpace)
    print("SLSSpaceDestroy: \(destroySpace == nil ? "missing" : "called")")
    if let p = copyPanel { print("destroyed, its window is now in Spaces \(listed(spaces(number(p))))") }
  default:
    exit(0)
  }
}
func beCopy() {
  Thread.detachNewThread {
    while let line = readLine() { DispatchQueue.main.async { obey(line) } }
    exit(0)
  }
  print("ready")
  while true { rest(1000) }
}

final class Copy {
  let process = Process(), input = Pipe(), output = Pipe()
  var unread = ""
  var window = 0, space: UInt64 = 0
  var pid: pid_t { process.processIdentifier }

  // Started, and ready to make its window.
  init?() {
    process.executableURL = URL(fileURLWithPath: program)
    process.arguments = ["copy"]
    process.standardInput = input
    process.standardOutput = output
    do { try process.run() } catch { say("no second copy: \(error)"); return nil }
    say("a copy, pid \(pid)")
    guard line("ready") != nil else { return nil }
  }
  func tell(_ word: String) {
    guard process.isRunning else { say("the copy \(pid) is gone, it can't hear \(word)"); return }
    input.fileHandleForWriting.write(Data((word + "\n").utf8))
  }
  // Its next line that starts like that; nil when it has ended.
  func line(_ start: String) -> String? {
    while true {
      while let end = unread.firstIndex(of: "\n") {
        let one = String(unread[..<end])
        unread = String(unread[unread.index(after: end)...])
        say("  copy \(pid): \(one)")
        if one.hasPrefix(start) { return one }
      }
      let data = output.fileHandleForReading.availableData
      if data.isEmpty { return nil }
      unread += String(decoding: data, as: UTF8.self)
    }
  }
  // Reads what it says of its window.
  func hasWindow() -> Bool {
    guard let words = line("window ")?.split(separator: " "), words.count == 4, let w = Int(words[1]), let s = UInt64(words[3]), s != 0 else { return false }
    window = w
    space = s
    return true
  }
}

// What shows from here that its window and its Space are there.
func signs(_ c: Copy) -> [(String, Bool)] {
  let window = UInt64(max(0, c.window))
  let list = rows(), every = rows([.optionAll])
  let itsSpaces: [UInt64] = spaces(window) ?? []
  let itsWindows: [UInt64] = windows(c.space) ?? []
  let owners: [UInt64] = numbers(ownersOf?(connection, c.space)) ?? []
  let noSuch: Int32 = kindOf?(connection, 987_654_321) ?? -1
  let kind: Int32 = kindOf?(connection, c.space) ?? -1
  var all: [(String, Bool)] = []
  all.append(("window: on the screen", list.contains(where: { $0.number == c.window })))
  all.append(("window: in the list of all", every.contains(where: { $0.number == c.window })))
  all.append(("window: its Space by SLSCopySpacesForWindows", itsSpaces.contains(c.space)))
  all.append(("Space: in SLSCopySpaces", allSpaces().contains(c.space)))
  all.append(("Space: SLSSpaceCopyOwners has the pid", owners.contains(UInt64(max(0, c.pid)))))
  all.append(("Space: SLSSpaceGetType is another than of one that never was", kind != noSuch))
  all.append(("Space: has the window by SLSCopyWindowsWithOptionsAndTags", itsWindows.contains(window)))
  return all
}
// Ends it somehow, and looks how long each of these signs goes on.
func watchEnd(_ c: Copy, _ how: String, _ limit: Double, _ end: () -> Void) -> String {
  let before = signs(c)
  for (sign, there) in before { say("while it lives, \(sign): \(there ? "yes" : "NO, so it can't tell later either")") }
  let seen = before.filter { $0.1 }.map { $0.0 }
  order("while it lives")
  act(how)
  let from = ms()
  end()
  var gone: [String: Double] = [:]
  rest(limit) {
    watch.look()
    for (sign, there) in signs(c) where !there && seen.contains(sign) && gone[sign] == nil {
      gone[sign] = ms() - since
      say("no longer, \(sign)")
    }
    return gone.count == seen.count
  }
  rest(300)
  order("afterwards")
  let event = eventsSoFar().first(where: { $0.event == 1328 && $0.space == c.space && $0.at >= from })
  var words: [String] = []
  for kind in ["window", "Space"] {
    let mine = seen.filter { $0.hasPrefix(kind) }
    if mine.isEmpty { words.append("\(kind): nothing could see it while it lived, so NOTHING IS KNOWN"); continue }
    let left = mine.filter { gone[$0] == nil }
    let last = mine.compactMap { gone[$0] }.max()
    words.append(left.isEmpty ? "\(kind) gone after \(after(last)) (by \(mine.count) signs)" : "\(kind) STILL THERE after \(after(limit)) by: \(left.joined(separator: ", "))")
  }
  words.append("SkyLight's own word that the Space is gone: \(event == nil ? "never came" : "+" + after((event?.at ?? 0) - from))")
  return words.joined(separator: ", ")
}

func partD() {
  listenToSky()
  watch.begin()
  var results: [String] = []
  act("a copy is started")
  guard let first = Copy() else { answer("could not be tried, because no second copy of this program starts"); return }
  first.tell("window")
  guard first.hasWindow() else { answer("could not be tried, because the copy has no window in a Space of its own"); return }
  watchFor(500)
  let killed = first.pid
  results.append("kill -9: " + watchEnd(first, "kill -9 of \(killed), a copy of this program", 3000) { kill(killed, SIGKILL) })

  act("two copies are started, one of them with its window")
  guard let old = Copy(), let next = Copy() else { answer("\(results[0]); a second copy at once could not be tried, because it doesn't start"); return }
  old.tell("window")
  if old.hasWindow() {
    watchFor(500)
    let both = [Int(old.pid), Int(next.pid)], gone = old.pid
    var most = 0, last = -1, counts: [String] = []
    act("kill -9 of \(gone), and at once the other one makes its window")
    kill(gone, SIGKILL)
    next.tell("window")
    rest(2000) {
      let n = watch.look().filter { both.contains($0.pid) }.count
      if n != last { counts.append("\(n) +\(after(ms() - since))"); say("windows of the two on the screen: \(n)"); last = n }
      most = max(most, n)
      return false
    }
    order("the second copy alone")
    let has = next.hasWindow()
    results.append("a second copy at once: windows on the screen \(counts.joined(separator: ", ")), at most \(most), at the end \(last)\(has ? "" : ", BUT IT MADE NONE IN A SPACE OF ITS OWN")")
    if has { results.append("an ordinary end without taking the Space away: " + watchEnd(next, "the copy ends by itself", 3000) { next.tell("end") }) }
  } else {
    results.append("a second copy at once: could not be tried, because the first of the two has no window")
  }

  act("a copy that takes its Space away while its window is in it")
  if let c = Copy() {
    c.tell("window")
    if c.hasWindow() {
      watchFor(500)
      results.append("SLSHideSpaces and SLSSpaceDestroy while it goes on: " + watchEnd(c, "SLSHideSpaces and SLSSpaceDestroy", 1500) { c.tell("destroy") })
      let words = c.line("destroyed")
      results.append(words ?? "the copy did not live through it")
      c.tell("end")
      rest(300)
    }
  }
  answer(results.joined(separator: "; "))
}

// ---------- e ----------
func session() -> String {
  guard let now = CGSessionCopyCurrentDictionary() as? [String: Any] else { return "no session" }
  return (now["CGSSessionScreenIsLocked"] as? Bool ?? false) ? "locked" : "not locked"
}
func partE() {
  let trusted = allowed()
  let screen = NSScreen.screens.first?.frame.size ?? CGSize(width: 1024, height: 768)
  let window = ordinaryWindow(), ordinary = panel("ordinary", 30), inside = panel("own", 110)
  guard let own = ownSpace() else { answer("could not be tried, because no Space of its own could be made"); return }
  put(inside, own)
  rest(1000)
  watch.begin()
  order("at the start")
  let me = Int(getpid())
  var results: [String] = []
  func side(_ i: Int, _ ours: Int?) -> String {
    guard let ours else { return "(not on the screen)" }
    return i < ours ? "above" : "BELOW"
  }
  // The windows of others that weren't there before, and where ours are.
  func sides(_ name: String, _ known: Set<Int>) {
    order(name)
    let list = rows()
    let a = list.firstIndex(where: { $0.number == inside.windowNumber }), b = list.firstIndex(where: { $0.number == ordinary.windowNumber })
    var words: [String] = []
    for (i, r) in list.enumerated() where !known.contains(r.number) && r.pid != me {
      words.append("\(r.owner) l\(r.layer) \(measure(r.frame)) is \(side(i, a)) the one in its own Space, \(side(i, b)) the ordinary one")
    }
    if words.isEmpty { words = ["could not be tried, no new window came"] }
    for w in words { say(w) }
    results.append("\(name): \(words.joined(separator: ", "))")
  }
  func numbersNow() -> Set<Int> { Set(rows().map { $0.number }) }

  let overOurs = above(inside) ?? ["IT IS NOT IN THE LIST"], overOrdinary = above(ordinary) ?? ["IT IS NOT IN THE LIST"]
  results.append("at rest above the one in its own Space: " + overOurs.joined(separator: " > "))
  results.append("at rest above the ordinary one: " + overOrdinary.joined(separator: " > "))

  // (Another app in front, as the menus of this one would hold it up.)
  run(["open", "-a", "Finder"])
  rest(1200)
  if trusted {
    var known = numbersNow()
    act("a click on the first menu of the menu bar")
    click(20, 11)
    watchFor(1200)
    sides("a menu of the menu bar", known)
    key(escape)
    rest(700)
    known = numbersNow()
    act("a click on the clock")
    click(Double(screen.width) - 40, 11)
    watchFor(1800)
    sides("the notification center", known)
    click(Double(screen.width) - 40, 11)
    rest(1200)
  } else {
    results.append("a menu and the notification center: could not be tried, because this program may not click")
  }

  var known = numbersNow()
  act("a notification")
  run(["osascript", "-e", "display notification \"a try\" with title \"a try\""])
  watchFor(3000)
  sides("a notification", known)
  rest(2500)

  // (It asks for rights it never gets: nobody types anything, and it is ended. No account and no setting is changed by it.)
  known = numbersNow()
  act("a question for a password")
  let asking = start(["osascript", "-e", "do shell script \"true\" with administrator privileges"])
  watchFor(4000)
  sides("a question for a password", known)
  if let asking {
    say("the one that asks is \(asking.isRunning ? "still waiting" : "ended, \(asking.terminationStatus)")")
    if asking.isRunning { asking.terminate() }
  }
  watchFor(1500)
  let left = rows().filter { !known.contains($0.number) && $0.pid != me }.map { full($0) }
  if !left.isEmpty { say("STILL THERE: \(left.joined(separator: ", "))"); key(escape); rest(1000) }

  known = numbersNow()
  act("the screen saver; the session is \(session())")
  run(["open", "/System/Library/CoreServices/ScreenSaverEngine.app"])
  watchFor(5000)
  say("the session is \(session())")
  sides("the screen saver", known)
  results.append("the session with the screen saver: \(session())")
  act("the pointer moves, which ends it")
  for i in 0..<8 { pointer(.mouseMoved, 300 + 20 * Double(i), 300); rest(60) }
  key(escape)
  watchFor(2500)
  order("after the screen saver")
  say("the session is \(session())")

  known = numbersNow()
  // void SACLockScreenImmediate(void), in login.framework [Hammerspoon, extensions/caffeinate/libcaffeinate.m]
  let login = dlopen("/System/Library/PrivateFrameworks/login.framework/Versions/Current/login", RTLD_NOW)
  if let lockScreen = find("SACLockScreenImmediate", LockScreen.self, login) {
    act("the screen is locked")
    lockScreen()
    watchFor(5000)
    let now = session()
    say("the session is \(now)")
    if now == "locked" { sides("the lock screen", known) } else { order("not locked"); results.append("the lock screen: could not be tried, the session is \(now)") }
  } else {
    results.append("the lock screen: could not be tried, because the function for it is missing")
  }
  if row(window, rows()) == nil { say("our ordinary window is not on the screen at the end") }
  answer(results.joined(separator: "; "))
}

// ---------- f ----------
// The classes are CoreGraphics' own and undocumented. Their names, properties and methods: github.com/Stengo/DeskPad,
// CGVirtualDisplayPrivate.h, and Chromium, ui/display/mac/test/virtual_display_util_mac.mm (which also says that the vendor and the serial
// number must not be 0). Width and height are 32 bits in one and 64 in the other: 64 serve both.
typealias Alloc = @convention(c) (AnyObject, Selector) -> Unmanaged<AnyObject>?
typealias InitMode = @convention(c) (AnyObject, Selector, UInt, UInt, Double) -> Unmanaged<AnyObject>?
typealias InitWith = @convention(c) (AnyObject, Selector, AnyObject) -> Unmanaged<AnyObject>?
typealias Apply = @convention(c) (AnyObject, Selector, AnyObject) -> Bool

func give(_ object: NSObject, _ name: String, _ value: Any) {
  let setter = "set\(name.prefix(1).uppercased())\(name.dropFirst()):"
  guard object.responds(to: NSSelectorFromString(setter)) else { print("NOT THERE: \(setter)"); return }
  object.setValue(value, forKey: name)
}
func virtualDisplay(_ width: Int, _ height: Int) -> NSObject? {
  guard let descriptorClass = NSClassFromString("CGVirtualDisplayDescriptor") as? NSObject.Type,
    let settingsClass = NSClassFromString("CGVirtualDisplaySettings") as? NSObject.Type,
    let modeClass: AnyClass = NSClassFromString("CGVirtualDisplayMode"),
    let displayClass: AnyClass = NSClassFromString("CGVirtualDisplay"),
    let message = dlsym(everywhere, "objc_msgSend")
  else { print("NOT THERE: the classes CGVirtualDisplay..."); return nil }
  let descriptor = descriptorClass.init()
  give(descriptor, "queue", DispatchQueue.main)
  give(descriptor, "name", "try")
  give(descriptor, "maxPixelsWide", width)
  give(descriptor, "maxPixelsHigh", height)
  give(descriptor, "sizeInMillimeters", NSValue(size: NSSize(width: 300, height: 190)))
  give(descriptor, "whitePoint", NSValue(point: NSPoint(x: 0.3125, y: 0.3291)))
  give(descriptor, "redPrimary", NSValue(point: NSPoint(x: 0.6797, y: 0.3203)))
  give(descriptor, "greenPrimary", NSValue(point: NSPoint(x: 0.2559, y: 0.6983)))
  give(descriptor, "bluePrimary", NSValue(point: NSPoint(x: 0.1494, y: 0.0557)))
  give(descriptor, "vendorID", 505)
  give(descriptor, "productID", 1)
  give(descriptor, "serialNum", 1)

  let allocSelector = NSSelectorFromString("alloc")
  let alloc = unsafeBitCast(message, to: Alloc.self)
  let withDescriptor = NSSelectorFromString("initWithDescriptor:"), withSize = NSSelectorFromString("initWithWidth:height:refreshRate:")
  let applySelector = NSSelectorFromString("applySettings:")
  guard class_getInstanceMethod(displayClass, withDescriptor) != nil, class_getInstanceMethod(displayClass, applySelector) != nil,
    class_getInstanceMethod(modeClass, withSize) != nil
  else { print("NOT THERE: a method of CGVirtualDisplay or CGVirtualDisplayMode"); return nil }
  // (What alloc gives belongs to us and goes to init, which gives it back: so nothing is taken over in between.)
  guard let rawDisplay = alloc(displayClass as AnyObject, allocSelector),
    let display = unsafeBitCast(message, to: InitWith.self)(rawDisplay.takeUnretainedValue(), withDescriptor, descriptor)?.takeRetainedValue() as? NSObject
  else { print("CGVirtualDisplay could not be made"); return nil }
  guard let rawMode = alloc(modeClass as AnyObject, allocSelector),
    let mode = unsafeBitCast(message, to: InitMode.self)(rawMode.takeUnretainedValue(), withSize, UInt(width), UInt(height), 60)?.takeRetainedValue()
  else { print("CGVirtualDisplayMode could not be made"); return nil }
  let settings = settingsClass.init()
  give(settings, "hiDPI", 0)
  give(settings, "modes", [mode])
  let applied = unsafeBitCast(message, to: Apply.self)(display, applySelector, settings)
  print("the display \(display.value(forKey: "displayID") ?? "without a number"), applySettings \(applied)")
  return display
}

func partF() {
  print("screens before: \(NSScreen.screens.map { NSStringFromRect($0.frame) }); each with Spaces of its own: \(NSScreen.screensHaveSeparateSpaces)")
  act("a second display is made")
  guard let display = virtualDisplay(1280, 800) else { answer("could not be tried, because no second display can be made here (see the lines above)"); return }
  let came = rest(6000, until: { NSScreen.screens.count > 1 })
  let frames = NSScreen.screens.map { $0.frame }
  say("screens now: \(frames.map { NSStringFromRect($0) })")
  guard came, frames.count > 1 else { answer("could not be tried, because the second display (\(display.value(forKey: "displayID") ?? "?")) never became a screen"); return }
  rest(2000)
  let second = NSScreen.screens.count > 1 ? NSScreen.screens[1].frame : frames[1]
  let window = ordinaryWindow()
  let ordinary = panel("ordinary-1", 30), inside = panel("own-1", 110)
  let ordinaryToo = panel("ordinary-2", second.minX + 130, second.minY + 80), insideToo = panel("own-2", second.minX + 210, second.minY + 80)
  guard let own = ownSpace() else { answer("could not be tried, because no Space of its own could be made"); return }
  let both: [NSWindow] = [inside, insideToo], all: [NSWindow] = [ordinary, inside, ordinaryToo, insideToo]
  for p in both { put(p, own) }
  rest(1000)
  watch.begin()
  order("on two displays")
  var results: [String] = ["each display with Spaces of its own: \(NSScreen.screensHaveSeparateSpaces)"]
  let list = rows()
  for p in all {
    let words = "\(nameOfWindow(p)) \(row(p, list).map { "at " + measure($0.frame) } ?? "IS NOT ON THE SCREEN"), Spaces \(listed(spaces(number(p))))"
    say(words)
    results.append(words)
  }
  for (name, origin) in [("first", NSPoint(x: 200, y: 200)), ("second", NSPoint(x: second.minX + 300, y: second.minY + 200))] {
    window.setFrameOrigin(origin)
    rest(700)
    let tracks = slides(window, all)
    let control = name == "first" ? ordinary : ordinaryToo
    if !slid(tracks[control.windowNumber]) { results.append("THE ORDINARY ONE OF THE \(name) DISPLAY DID NOT SLIDE, so this slide proves nothing") }
    for p in all { results.append("full screen on the \(name) display: \(nameOfWindow(p)) \(stood(tracks[p.windowNumber]))") }
  }
  act("Mission Control")
  start(["open", "-a", "Mission Control"])
  watchFor(2500)
  let covers = rows().filter { $0.owner == "Dock" && $0.layer == 18 }.map { measure($0.frame) }
  order("in Mission Control")
  results.append("windows of the Dock at layer 18 in Mission Control: \(covers.isEmpty ? "none" : covers.joined(separator: " and "))")
  start(["open", "-a", "Mission Control"])
  watchFor(2000)
  say("the display \(display.value(forKey: "displayID") ?? "?") until here")
  answer(results.joined(separator: "; "))
}

// ---------- g ----------
final class Shots: @unchecked Sendable {
  var screen: CGImage?, window: CGImage?, error: String?
  var seen: [Int] = [], done = false
}
func shoot(_ number: Int, _ shots: Shots) {
  Task.detached {
    do {
      let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true)
      shots.seen = content.windows.map { Int($0.windowID) }
      if let display = content.displays.first {
        let all = SCStreamConfiguration()
        all.width = display.width
        all.height = display.height
        let filter = SCContentFilter(display: display, excludingWindows: [])
        shots.screen = try await SCScreenshotManager.captureImage(contentFilter: filter, configuration: all)
      }
      if let window = content.windows.first(where: { Int($0.windowID) == number }) {
        let one = SCStreamConfiguration()
        one.width = Int(window.frame.width)
        one.height = Int(window.frame.height)
        one.ignoreShadowsSingleWindow = true
        let filter = SCContentFilter(desktopIndependentWindow: window)
        shots.window = try await SCScreenshotManager.captureImage(contentFilter: filter, configuration: one)
      }
    } catch {
      shots.error = "\(error)"
    }
    shots.done = true
  }
}
// The color a picture has at a place of the screen. Points, from the screen's top left corner; `area` is what was pictured.
func color(_ picture: NSBitmapImageRep, _ area: CGRect, _ x: CGFloat, _ y: CGFloat) -> String {
  let scale = CGFloat(picture.pixelsWide) / max(1, area.width)
  let px = Int((x - area.minX) * scale), py = Int((y - area.minY) * scale)
  guard px >= 0, py >= 0, px < picture.pixelsWide, py < picture.pixelsHigh, let c = picture.colorAt(x: px, y: py)?.usingColorSpace(.sRGB) else { return "outside" }
  let r = Double(c.redComponent), g = Double(c.greenComponent), b = Double(c.blueComponent)
  if r > 0.85 && g > 0.85 && b > 0.85 { return "white" }
  if r > 0.7 && g < 0.45 && b > 0.7 { return "magenta" }
  if r < 0.55 && g > 0.6 && b < 0.55 { return "green" }
  if r < 0.45 && g < 0.5 && b > 0.7 { return "blue" }
  if r > 0.7 && g > 0.3 && g < 0.8 && b < 0.45 { return "orange" }
  return String(format: "another color (%.2f %.2f %.2f)", r, g, b)
}

func partG() {
  print("Screen Recording: \(CGPreflightScreenCaptureAccess() ? "allowed" : "NOT ALLOWED")")
  let window = ordinaryWindow()
  let colors: [(String, NSColor)] = [
    ("magenta", NSColor(srgbRed: 1, green: 0, blue: 1, alpha: 1)), ("green", NSColor(srgbRed: 0, green: 1, blue: 0, alpha: 1)),
    ("blue", NSColor(srgbRed: 0, green: 0, blue: 1, alpha: 1)), ("orange", NSColor(srgbRed: 1, green: 0.5, blue: 0, alpha: 1)),
  ]
  // All four over the ordinary window, which is white.
  let inside = panel("own", 230, 300, colors[0].1), ordinary = panel("ordinary", 330, 300, colors[1].1)
  let insideHidden = panel("own, kept out of pictures", 430, 300, colors[2].1), ordinaryHidden = panel("ordinary, kept out of pictures", 530, 300, colors[3].1)
  insideHidden.sharingType = .none
  ordinaryHidden.sharingType = .none
  guard let own = ownSpace() else { answer("could not be tried, because no Space of its own could be made"); return }
  put(inside, own)
  put(insideHidden, own)
  rest(1500)
  order("when the pictures are taken")
  let all: [NSWindow] = [inside, ordinary, insideHidden, ordinaryHidden]
  let list = rows()
  guard let frame = row(window, list)?.frame, let screen = NSScreen.screens.first?.frame.size else { answer("could not be tried, because our ordinary window isn't on the screen"); return }
  let whole = CGRect(x: 0, y: 0, width: screen.width, height: screen.height)
  var results: [String] = []

  func judge(_ name: String, _ picture: NSBitmapImageRep?, _ area: CGRect) {
    guard let picture else { say("\(name): no picture"); results.append("\(name): could not be taken"); return }
    say("\(name): \(picture.pixelsWide)x\(picture.pixelsHigh) pixels for \(measure(area))")
    // (A place of the ordinary window where nothing of ours is.)
    let free = color(picture, area, frame.maxX - 40, frame.midY)
    guard free == "white" else { results.append("\(name): says nothing, our ordinary window isn't in it either (\(free) where it is white)"); return }
    var words: [String] = []
    for (i, p) in all.enumerated() {
      guard let r = row(p, list) else { words.append("\(nameOfWindow(p)) IS NOT ON THE SCREEN"); continue }
      let got = color(picture, area, r.frame.midX, r.frame.midY)
      words.append("\(nameOfWindow(p)): \(got == colors[i].0 ? "SHOWN" : got == "white" ? "not shown" : got)")
    }
    say("\(name): \(words.joined(separator: ", "))")
    results.append("\(name): \(words.joined(separator: ", "))")
  }
  func file(_ name: String, _ arguments: [String]) -> NSBitmapImageRep? {
    let path = NSTemporaryDirectory() + name
    guard run(["screencapture", "-x", "-t", "png"] + arguments + [path]) else { return nil }
    guard let data = try? Data(contentsOf: URL(fileURLWithPath: path)) else { say("screencapture wrote nothing"); return nil }
    return NSBitmapImageRep(data: data)
  }
  act("screencapture of the screen")
  judge("screencapture of the screen", file("spaces-try-screen.png", ["-m"]), whole)
  act("screencapture of the ordinary window")
  judge("screencapture of the ordinary window alone", file("spaces-try-window.png", ["-o", "-l\(window.windowNumber)"]), frame)

  act("ScreenCaptureKit")
  let shots = Shots()
  shoot(window.windowNumber, shots)
  if !rest(15000, until: { shots.done }) { say("ScreenCaptureKit did not answer") }
  if let error = shots.error { say("ScreenCaptureKit: \(error)") }
  if shots.done {
    let offered = all.filter { shots.seen.contains($0.windowNumber) }.map { nameOfWindow($0) }
    results.append("of our four ScreenCaptureKit offers for sharing: \(offered.isEmpty ? "none" : offered.joined(separator: " and "))")
  }
  judge("ScreenCaptureKit, the screen", shots.done ? shots.screen.map { NSBitmapImageRep(cgImage: $0) } : nil, whole)
  judge("ScreenCaptureKit, the ordinary window alone", shots.done ? shots.window.map { NSBitmapImageRep(cgImage: $0) } : nil, frame)
  answer(results.joined(separator: "; "))
}

switch part {
case "prepare": prepare()
case "a": partA()
case "b": partB()
case "c": partC()
case "d": partD()
case "e": partE()
case "f": partF()
case "g": partG()
case "copy": beCopy()
default:
  print("which part? prepare, or a to g")
  exit(2)
}
exit(0)

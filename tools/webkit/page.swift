// Opens a page in a hidden WebKit view (the engine the Mac app shows its windows with), runs a
// script in it once the page has set `window.ready`, and prints what the script returns.
// Usage: page <url> <script file>. Its window is outside every screen and never takes the keyboard; the page
// believes its window is the one in use, else WebKit shows no focus (:focus, :focus-visible).
// WebKit draws canvases in a process of its own, and a page that reads one back waits for it. When no answer comes (15 s), the
// read fails or gives an empty picture. What there was of that is told on stderr: each read that failed or took more than
// 2 s, and all of them in a line at the end, with that process and what it uses.
// The page can use a real mouse, which only this window has (nothing on the screen moves):
//   await webkit.messageHandlers.mouse.postMessage({ type: 'down' | 'move' | 'up', x, y })     CSS pixels; move: held down
// and see what happens when the process that draws is gone:
//   await webkit.messageHandlers.drawing.postMessage('end')
// BARS=always: scroll bars that are always there and take room, as with a mouse or as chosen in the Mac's settings, not those
// that lie over the page and fade away. Only in this window, no setting changes.
// CANVASES=plain: they stay as the page makes them, also where this WebKit can't read a plain one back (below).
import AppKit
import WebKit

if ProcessInfo.processInfo.environment["BARS"] == "always" {
  UserDefaults.standard.setVolatileDomain(["AppleShowScrollBars": "Always"], forName: UserDefaults.argumentDomain)
}

let args = CommandLine.arguments
guard args.count == 3, let url = URL(string: args[1]), let script = try? String(contentsOfFile: args[2], encoding: .utf8) else {
  FileHandle.standardError.write("usage: page <url> <script file>\n".data(using: .utf8)!)
  exit(2)
}
let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let size = NSRect(x: 0, y: 0, width: 1040, height: 840)   // the settings window's (panel.rs)
// Never to be seen: without a title bar and see-through, because macOS moves a window with a title bar
// back onto the screen. WebKit would slow a page down that nobody sees, so it isn't told.
final class WindowInUse: NSWindow {
  override var isKeyWindow: Bool { true }
  override var canBecomeKey: Bool { true }
  override func constrainFrameRect(_ frame: NSRect, to screen: NSScreen?) -> NSRect { frame }
}
let window = WindowInUse(contentRect: size.offsetBy(dx: -4000, dy: -4000), styleMask: [.borderless], backing: .buffered, defer: false)
window.alphaValue = 0
window.ignoresMouseEvents = true
window.collectionBehavior = [.transient, .ignoresCycle]
let settings = WKWebViewConfiguration()
// (WebKit asks the system which buttons are down, and this mouse isn't the system's: it says so itself.)
var buttonsDown = 0
if let pressed = class_getClassMethod(NSEvent.self, #selector(getter: NSEvent.pressedMouseButtons)) {
  let answer: @convention(block) (AnyObject) -> Int = { _ in buttonsDown }
  method_setImplementation(pressed, imp_implementationWithBlock(answer))
}
final class Mouse: NSObject, WKScriptMessageHandlerWithReply {
  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
    guard let view = message.webView, let place = view.window, let asked = message.body as? [String: Any], let type = asked["type"] as? String,
          let x = asked["x"] as? Double, let y = asked["y"] as? Double,
          let kind = ["down": NSEvent.EventType.leftMouseDown, "move": .leftMouseDragged, "up": .leftMouseUp][type],
          let event = NSEvent.mouseEvent(with: kind, location: NSPoint(x: x, y: view.bounds.height - y), modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
                                         windowNumber: place.windowNumber, context: nil, eventNumber: 0, clickCount: 1, pressure: kind == .leftMouseUp ? 0 : 1)
    else { replyHandler(nil, "a mouse can't do that"); return }
    buttonsDown = kind == .leftMouseUp ? 0 : 1
    if kind == .leftMouseDown { view.mouseDown(with: event) } else if kind == .leftMouseUp { view.mouseUp(with: event) } else { view.mouseDragged(with: event) }
    replyHandler(nil, nil)
  }
}
settings.userContentController.addScriptMessageHandler(Mouse(), contentWorld: .page, name: "mouse")
// Ends the process that draws this page's canvases (this program's own), as the system does when it needs the memory.
final class Drawing: NSObject, WKScriptMessageHandlerWithReply {
  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
    let name = "_gpuProcessIdentifier"
    guard let view = message.webView, view.responds(to: NSSelectorFromString(name)), let pid = view.value(forKey: name) as? Int32, pid > 0 else { replyHandler(nil, "no process that draws"); return }
    kill(pid, SIGKILL)
    replyHandler(nil, nil)
  }
}
settings.userContentController.addScriptMessageHandler(Drawing(), contentWorld: .page, name: "drawing")
// ---------- reading canvases back ----------
let countsReads = """
  (() => {
    const read = CanvasRenderingContext2D.prototype.getImageData, now = performance.now.bind(performance);
    const all = window.canvasReads = { reads: 0, failed: 0, empty: 0, slowest: 0 };
    CanvasRenderingContext2D.prototype.getImageData = function (...area) {
      const from = now();
      let image = null, error = null;
      try { return image = read.apply(this, area); } catch (e) { error = e; throw e; } finally {
        const ms = Math.round(now() - from), empty = !!image && !image.data.some(v => v);
        all.reads++; all.failed += error ? 1 : 0; all.empty += empty ? 1 : 0; all.slowest = Math.max(all.slowest, ms);
        if (error || ms > 2000) webkit.messageHandlers.reads.postMessage(`${this.canvas.width} x ${this.canvas.height}, after ${ms} ms: ${error ? error.message : empty ? 'nothing in it' : 'there'}`);
      }
    };
  })();
  """
func tell(_ text: String) { FileHandle.standardError.write((text + "\n").data(using: .utf8)!) }
// The process that draws: its number, the memory it has and the processor time it took. And how busy the computer is.
@MainActor func drawing(_ view: WKWebView?) -> String {
  let name = "_gpuProcessIdentifier"
  guard let view, view.responds(to: NSSelectorFromString(name)), let pid = view.value(forKey: name) as? Int32, pid > 0 else { return "no process that draws" }
  let ps = Process(), out = Pipe()
  ps.executableURL = URL(fileURLWithPath: "/bin/ps")
  ps.arguments = ["-o", "rss=,time=", "-p", String(pid)]
  ps.standardOutput = out
  try? ps.run()
  let said = String(decoding: out.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self).split(separator: " ").map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
  var load = [0.0]
  getloadavg(&load, 1)
  let uses = said.count == 2 ? "\((Int(said[0]) ?? 0) / 1024) MB, \(said[1]) of a processor" : "gone"
  return "drawn by process \(pid) (\(uses)), load \(String(format: "%.1f", load[0]))"
}
final class Reads: NSObject, WKScriptMessageHandler {
  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
    tell("a canvas read back, \(message.body); \(drawing(message.webView))")
  }
}
// ---------- canvases in memory ----------
// Where a plain canvas can't be read back (the WebKit of macOS 27, seen on GitHub's machines: tools/check-readback.mjs), every 2d
// context is made in memory before anything of a page runs, in each of its frames. Else a check would say nothing there but that.
// `canvasesInMemory` tells a check of it that ends the process that draws: canvases in memory outlive that.
// (Workers don't get it. Those of the app that draw ask for it themselves: maker/film-page.js, maker/picture-file.js.)
let inMemory = """
  globalThis.canvasesInMemory = true;
  for (const its of [HTMLCanvasElement.prototype, globalThis.OffscreenCanvas?.prototype]) if (its) {
    const { getContext } = its;
    its.getContext = function (kind, how) { return getContext.call(this, kind, kind === '2d' ? { ...how, willReadFrequently: true } : how); };
  }
  """
// (Three tries, each with a canvas of its own: one that fails can be a busy computer, and with canvases in memory nothing is said of plain ones.)
let probe = """
  for (let tries = 1; ; tries++) {
    const pen = document.createElement('canvas').getContext('2d');
    pen.fillRect(0, 0, 1, 1);
    try { pen.getImageData(0, 0, 1, 1); return true; } catch { if (tries === 3) return false; }
    await new Promise(done => setTimeout(done, 500));
  }
  """
// Asked in a page of its own, which is gone afterwards.
@MainActor func readsPlainOnes() async -> Bool {
  let settings = WKWebViewConfiguration()
  settings.websiteDataStore = .nonPersistent()
  let web = WKWebView(frame: .zero, configuration: settings)
  web.loadHTMLString("<!doctype html>", baseURL: nil)
  for _ in 0..<100 {
    if let said = (try? await web.callAsyncJavaScript(probe, contentWorld: .page)) as? Bool { return said }
    try? await Task.sleep(nanoseconds: 100_000_000)
  }
  return true
}
settings.userContentController.add(Reads(), name: "reads")
settings.websiteDataStore = .nonPersistent()   // (what a page saves is gone afterwards, as in the throwaway Chrome)
let web = WKWebView(frame: size, configuration: settings)
let unseen = NSSelectorFromString("_setWindowOcclusionDetectionEnabled:")
if web.responds(to: unseen), let set = web.method(for: unseen) {
  unsafeBitCast(set, to: (@convention(c) (AnyObject, Selector, Bool) -> Void).self)(web, unseen, false)
}
window.contentView = web
window.orderBack(nil)
window.makeFirstResponder(web)

func fail(_ message: String) -> Never {
  FileHandle.standardError.write((message + "\n").data(using: .utf8)!)
  exit(1)
}

if NSScreen.screens.contains(where: { $0.frame.intersects(window.frame) }) { fail("the window would show on a screen") }

Task { @MainActor in
  if ProcessInfo.processInfo.environment["CANVASES"] != "plain", !(await readsPlainOnes()) {
    tell("canvases in memory: this WebKit can't read a plain one back, so every 2d context of the page is made with willReadFrequently")   // (tools/lib/webkit-page.mjs looks for it)
    settings.userContentController.addUserScript(WKUserScript(source: inMemory, injectionTime: .atDocumentStart, forMainFrameOnly: false))
  }
  settings.userContentController.addUserScript(WKUserScript(source: countsReads, injectionTime: .atDocumentStart, forMainFrameOnly: false))
  web.load(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalAndRemoteCacheData))
  var ready = false
  for _ in 0..<600 where !ready {   // (a computer that is shared can take long for the first page)
    try? await Task.sleep(nanoseconds: 100_000_000)
    ready = (try? await web.callAsyncJavaScript("return window.ready === true", contentWorld: .page)) as? Bool ?? false
  }
  if !ready { fail("the page was not ready after a minute") }
  let before = drawing(web)
  do {
    print(try await web.callAsyncJavaScript(script, contentWorld: .page) as? String ?? "")
    let reads = "const { reads, failed, empty, slowest } = canvasReads; return `${reads} canvases read back: ${failed} failed, ${empty} empty, the slowest took ${slowest} ms`"
    tell("\((try? await web.callAsyncJavaScript(reads, contentWorld: .page)) as? String ?? "?"); at the start \(before); now \(drawing(web))")
    exit(0)
  } catch { fail("the script failed: \(error)") }
}
app.run()

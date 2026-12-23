// Opens a page in a hidden WebKit view (the engine the Mac app shows its windows with), runs a
// script in it once the page has set `window.ready`, and prints what the script returns.
// Usage: page <url> <script file>. Its window is outside every screen and never takes the keyboard; the page
// believes its window is the one in use, else WebKit shows no focus (:focus, :focus-visible).
// The page can use a real mouse, which only this window has (nothing on the screen moves):
//   await webkit.messageHandlers.mouse.postMessage({ type: 'down' | 'move' | 'up', x, y })     CSS pixels; move: held down
import AppKit
import WebKit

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
  web.load(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalAndRemoteCacheData))
  var ready = false
  for _ in 0..<600 where !ready {   // (a computer that is shared can take long for the first page)
    try? await Task.sleep(nanoseconds: 100_000_000)
    ready = (try? await web.callAsyncJavaScript("return window.ready === true", contentWorld: .page)) as? Bool ?? false
  }
  if !ready { fail("the page was not ready after a minute") }
  do {
    print(try await web.callAsyncJavaScript(script, contentWorld: .page) as? String ?? "")
    exit(0)
  } catch { fail("the script failed: \(error)") }
}
app.run()

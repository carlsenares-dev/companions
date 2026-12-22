// Opens a page in a hidden WebKit view (the engine the Mac app shows its windows with), runs a
// script in it once the page has set `window.ready`, and prints what the script returns.
// Usage: page <url> <script file>. Its window is outside every screen and never takes the keyboard; the page
// believes its window is the one in use, else WebKit shows no focus (:focus, :focus-visible).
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
  for _ in 0..<200 where !ready {
    try? await Task.sleep(nanoseconds: 100_000_000)
    ready = (try? await web.callAsyncJavaScript("return window.ready === true", contentWorld: .page)) as? Bool ?? false
  }
  if !ready { fail("the page was not ready after 20 seconds") }
  do {
    print(try await web.callAsyncJavaScript(script, contentWorld: .page) as? String ?? "")
    exit(0)
  } catch { fail("the script failed: \(error)") }
}
app.run()

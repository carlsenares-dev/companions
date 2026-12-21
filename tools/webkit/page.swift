// Opens a page in a hidden WebKit view (the engine the Mac app shows its windows with), runs a
// script in it once the page has set `window.ready`, and prints what the script returns.
// Usage: page <url> <script file>. It never comes to the front or takes the keyboard.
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
let window = NSWindow(contentRect: size.offsetBy(dx: -4000, dy: -4000), styleMask: [.titled], backing: .buffered, defer: false)
let web = WKWebView(frame: size)
window.contentView = web
window.orderBack(nil)

func fail(_ message: String) -> Never {
  FileHandle.standardError.write((message + "\n").data(using: .utf8)!)
  exit(1)
}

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

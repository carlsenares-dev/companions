// An ordinary window with an ordinary web view in it, for shows.mjs: nothing of the app, no see-through window. It shows the squares
// of shows-page.js (the file named first) and says in one JSON line which graphics devices the system has, and where the web view is,
// in points from the main screen's top-left corner, y down. It goes when its input ends.
import AppKit
import Metal
import WebKit

guard CommandLine.arguments.count == 2, let script = try? String(contentsOfFile: CommandLine.arguments[1], encoding: .utf8) else {
    FileHandle.standardError.write(Data("usage: shows <script file>\n".utf8))
    exit(2)
}
let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let high = NSScreen.screens[0].frame.height
let window = NSWindow(contentRect: NSRect(x: 40, y: high - 230 - 110, width: 540, height: 110), styleMask: [.titled], backing: .buffered, defer: false)
window.title = "An ordinary web view"
let settings = WKWebViewConfiguration()
settings.userContentController.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
settings.websiteDataStore = .nonPersistent()
let web = WKWebView(frame: NSRect(x: 0, y: 0, width: 540, height: 110), configuration: settings)
window.contentView = web
window.orderFrontRegardless()

final class Loaded: NSObject, WKNavigationDelegate {
    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        let devices = MTLCopyAllDevices().map { "\($0.name)\($0.isLowPower ? ", low power" : "")" }
        let at = window.contentRect(forFrameRect: window.frame)
        let said: [String: Any] = ["devices": devices, "left": at.minX, "top": high - at.maxY]
        let line = (try? JSONSerialization.data(withJSONObject: said)) ?? Data("{}".utf8)
        FileHandle.standardOutput.write(line + Data("\n".utf8))
    }
}
let loaded = Loaded()
web.navigationDelegate = loaded
web.loadHTMLString("<!doctype html><meta charset=\"utf-8\"><title>Squares</title><body></body>", baseURL: nil)
Thread.detachNewThread {
    while let line = readLine() { _ = line }
    exit(0)
}
app.run()

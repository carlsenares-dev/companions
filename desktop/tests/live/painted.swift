// An ordinary window with an ordinary web view in it, for painted.mjs: nothing of the app, no see-through window. Its page (the HTML
// named first) shows what is to be seen in a picture of the screen. Once that has been there for a second, one JSON line says where the
// page is, in points from the main screen's top-left corner, y down, and how wide that screen is. It goes when its input ends.
import AppKit
import WebKit

guard CommandLine.arguments.count >= 2 else {
    FileHandle.standardError.write(Data("usage: painted <html>\n".utf8))
    exit(2)
}
let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let screen = NSScreen.screens[0].frame
let window = NSWindow(contentRect: NSRect(x: 40, y: screen.height - 230 - 80, width: 400, height: 80), styleMask: [.titled], backing: .buffered, defer: false)
window.title = "An ordinary web view"
let settings = WKWebViewConfiguration()
settings.websiteDataStore = .nonPersistent()
// WebKit's own switches named after the HTML are turned off, and what they say then is told on stderr.
let all = (WKPreferences.self as AnyObject).perform(NSSelectorFromString("_features"))?.takeUnretainedValue() as? [NSObject] ?? []
for key in CommandLine.arguments.dropFirst(2) {
    guard let feature = all.first(where: { $0.value(forKey: "key") as? String == key }) else { print("{\"none\":\"\(key)\"}"); fflush(stdout); exit(3) }
    let set = NSSelectorFromString("_setEnabled:forFeature:"), ask = NSSelectorFromString("_isEnabledForFeature:"), its = settings.preferences
    typealias Set = @convention(c) (NSObject, Selector, ObjCBool, NSObject) -> Void
    typealias Ask = @convention(c) (NSObject, Selector, NSObject) -> ObjCBool
    unsafeBitCast(its.method(for: set), to: Set.self)(its, set, false, feature)
    FileHandle.standardError.write(Data("\(key): \(unsafeBitCast(its.method(for: ask), to: Ask.self)(its, ask, feature).boolValue ? "still on" : "off")\n".utf8))
}
let web = WKWebView(frame: NSRect(x: 0, y: 0, width: 400, height: 80), configuration: settings)
window.contentView = web
window.orderFrontRegardless()

final class Loaded: NSObject, WKNavigationDelegate {
    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) {
            let at = window.contentRect(forFrameRect: window.frame)
            let said: [String: Any] = ["left": at.minX, "top": screen.height - at.maxY, "screen": screen.width]
            let line = (try? JSONSerialization.data(withJSONObject: said)) ?? Data("{}".utf8)
            FileHandle.standardOutput.write(line + Data("\n".utf8))
        }
    }
}
let loaded = Loaded()
web.navigationDelegate = loaded
web.loadHTMLString(CommandLine.arguments[1], baseURL: nil)
Thread.detachNewThread {
    while let line = readLine() { _ = line }
    exit(0)
}
app.run()

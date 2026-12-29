// A window like an app's settings for the live test of places on macOS (live_places_through_a_zoom in src-tauri): a sidebar, a list with
// fields beside it and one more field at the window's bottom edge, made with SwiftUI. It reads a word a line: `zoom` makes it as large as the
// screen and small again, `busy` does the same while the app is busy with something else for a second. It says `ready` once it shows.
import SwiftUI

struct Pane: View {
    @State private var chosen: Int? = 3
    @State private var names = (0..<30).map { "Entry \($0)" }
    @State private var filter = ""

    var body: some View {
        NavigationSplitView {
            List(0..<12, id: \.self, selection: $chosen) { Text("Part \($0)") }
        } detail: {
            VStack(spacing: 0) {
                List(names.indices, id: \.self) { k in
                    HStack {
                        Text("Entry \(k)")
                        Spacer(minLength: 40)
                        TextField("Name", text: $names[k]).textFieldStyle(.roundedBorder).frame(width: 240)
                    }
                    .padding(.vertical, 22)
                }
                Divider()
                TextField("Filter", text: $filter).textFieldStyle(.roundedBorder).padding(EdgeInsets(top: 40, leading: 10, bottom: 10, trailing: 10))
            }
        }
    }
}

final class Delegate: NSObject, NSApplicationDelegate {
    let window = NSWindow(contentRect: NSRect(x: 120, y: 120, width: 760, height: 480), styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)

    func applicationDidFinishLaunching(_ notification: Notification) {
        window.title = "Settings"
        window.contentView = NSHostingView(rootView: Pane())
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        Thread.detachNewThread {
            while let word = readLine() { DispatchQueue.main.async { self.does(word) } }
            exit(0)   // the test is gone, and so is its window
        }
        print("ready")
        fflush(stdout)
    }

    func does(_ word: String) {
        if word == "busy" {
            for k in 0..<8 { DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(130 * k)) { Thread.sleep(forTimeInterval: 0.1) } }
        }
        window.zoom(nil)
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let delegate = Delegate()
app.delegate = delegate
app.run()

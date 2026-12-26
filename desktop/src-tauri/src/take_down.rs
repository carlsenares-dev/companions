//! How a window with a page goes. On macOS in two steps: off the screen at once, and taken down when nothing draws
//! its page any more.
//!
//! WebKit draws a page in step with the screen, and queues each step for the main thread. Around the moment a page
//! goes, the app can crash in such a step: WebKit reads what belonged to the page's scrolling after that was freed
//! (`RemoteLayerTreeDrawingAreaProxyMac::didRefreshDisplay`, seen on macOS 26.6 right after the settings window
//! closed, about once in a thousand times). So a window goes when its page gets no such steps any more. Hiding it
//! isn't enough: a page with something to draw still gets two or three a second. Hidden and empty it gets its last
//! one after half a second, sometimes a whole one.
//!
//! Every window goes this way (`tests/windows.test.mjs`): the settings window, and the overlay of a monitor that is gone.

use tauri::WebviewWindow;

/// How long a hidden, empty window stays before it is taken down.
#[cfg(target_os = "macos")]
const DRAWN_OUT: std::time::Duration = std::time::Duration::from_secs(2);

/// The window goes: from the screen now, and altogether a little later (`WindowEvent::Destroyed`). What its page
/// still had to say is over. From any thread.
pub fn take_down(window: WebviewWindow) {
    #[cfg(target_os = "macos")]
    {
        let _ = window.hide();
        if let Ok(empty) = "about:blank".parse() {
            let _ = window.navigate(empty);
        }
        let later = window.clone();
        let waits = std::thread::Builder::new().name("companions-take-down".into()).spawn(move || {
            std::thread::sleep(DRAWN_OUT);
            let _ = later.destroy();
        });
        if waits.is_ok() {
            return;
        }
    }
    let _ = window.destroy();
}

/// A window that is on its way out has to be gone now, because another takes its place: whoever asks for it again
/// shouldn't wait. Taken down twice is fine, the second time finds nothing.
pub fn at_once(window: &WebviewWindow) {
    let _ = window.destroy();
}

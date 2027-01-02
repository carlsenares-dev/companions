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
//! None goes sooner, not even when another is to take its place: that one waits.

use tauri::WebviewWindow;

#[cfg(any(target_os = "macos", test))]
use std::time::Duration;

#[cfg(any(target_os = "macos", test))]
fn retire(
    hide: impl FnOnce(),
    navigate: impl FnOnce(tauri::Url),
    spawn: impl FnOnce(Box<dyn FnOnce() + Send>) -> bool,
    sleep: impl FnOnce(Duration) + Send + 'static,
    destroy: impl FnOnce() + Send + 'static,
) -> bool {
    hide();
    navigate("about:blank".parse().unwrap());
    spawn(Box::new(move || {
        sleep(Duration::from_secs(2));
        destroy();
    }))
}

/// The window goes: from the screen now, and altogether a little later (`WindowEvent::Destroyed`). What its page
/// still had to say is over. From any thread.
pub fn take_down(window: WebviewWindow) {
    #[cfg(target_os = "macos")]
    {
        let later = window.clone();
        if retire(
            || crate::overlay::hide(&window),
            |url| drop(window.navigate(url)),
            |task| std::thread::Builder::new().name("companions-take-down".into()).spawn(task).is_ok(),
            std::thread::sleep,
            move || drop(later.destroy()),
        ) {
            return;
        }
    }
    let _ = window.destroy();
}

#[test]
fn a_hidden_blank_window_waits_two_seconds_before_destruction() {
    use std::sync::{Arc, Mutex};

    #[derive(Default)]
    struct Window {
        now: Duration,
        events: Vec<(Duration, String)>,
    }
    impl Window {
        fn record(&mut self, event: &str) {
            self.events.push((self.now, event.into()));
        }
    }

    let window = Arc::new(Mutex::new(Window::default()));
    let clock = window.clone();
    let later = window.clone();
    let mut pending = None;
    assert!(retire(
        || window.lock().unwrap().record("hide"),
        |url| window.lock().unwrap().record(url.as_str()),
        |task| {
            pending = Some(task);
            true
        },
        move |duration| clock.lock().unwrap().now += duration,
        move || later.lock().unwrap().record("destroy"),
    ));
    let mut expected = vec![(Duration::ZERO, "hide".to_string()), (Duration::ZERO, "about:blank".to_string())];
    assert_eq!(window.lock().unwrap().events, expected);
    pending.unwrap()();
    expected.push((Duration::from_secs(2), "destroy".to_string()));
    assert_eq!(window.lock().unwrap().events, expected);
}

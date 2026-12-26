//! The permission to open the files on the desktop, for one thing: how wide and high the pictures there are, so companions
//! stand right on them (`system/macos/apps/pictures.rs` reads that, `desktop_folder` knows whether it may). The app works
//! without it, and nothing in that folder is touched before somebody pressed the settings window's button "Allow…"
//! (`app/pictures.js`), which says what for. Then macOS asks ("“Companions” would like to access files in your Desktop
//! folder.", with the reason in `Info.plist`), once: it keeps the answer, and from then on it is changed in System Settings only.
//!
//! **What is kept** (`KEPT`) isn't that the button was pressed, but that macOS allowed it, and to which copy of the app: its
//! designated requirement, by which macOS tells one app from another. A copy that is signed otherwise (ad hoc every version
//! is) is another app to macOS, and would make it ask again at its first look, out of the blue. So such a copy touches nothing
//! and the row says "Allow…" again. Nothing is kept while macOS hasn't answered, nor when it refuses.

use std::ptr::NonNull;
use std::sync::OnceLock;
use std::time::{Duration, Instant};

use objc2_core_foundation::{CFRetained, CFString};
use objc2_security::{SecCSFlags, SecCode, SecRequirement, SecStaticCode};
use serde_json::json;
use tauri::{AppHandle, Manager, WebviewWindow};

use crate::overlay::Overlays;
use crate::settings::{Settings, PICTURES_ALLOWED as KEPT};
use crate::system::{desktop_folder, desktop_path, open_folder, try_one_picture, Access};

/// System Settings > Privacy & Security > Files & Folders.
const PANE: &str = "x-apple.systempreferences:com.apple.preference.security?Privacy_FilesAndFolders";
/// Refused sooner than this, nobody was asked: macOS had its answer already.
const NOBODY_ANSWERS: Duration = Duration::from_millis(400);

/// This copy's designated requirement. None: it isn't signed at all (then nothing is kept).
fn requirement() -> Option<&'static str> {
    static OWN: OnceLock<Option<String>> = OnceLock::new();
    OWN.get_or_init(|| {
        let none = SecCSFlags(0);
        let (mut own, mut on_disk, mut wants, mut text) = (std::ptr::null_mut::<SecCode>(), std::ptr::null::<SecStaticCode>(), std::ptr::null_mut::<SecRequirement>(), std::ptr::null::<CFString>());
        // SAFETY: each call fills a live local, which is used only when the call says it did (0) and follows the Create rule.
        unsafe {
            (SecCode::copy_self(none, NonNull::from(&mut own)) == 0).then_some(())?;
            let own = CFRetained::from_raw(NonNull::new(own)?);
            (own.copy_static_code(none, NonNull::from(&mut on_disk)) == 0).then_some(())?;
            let on_disk = CFRetained::from_raw(NonNull::new(on_disk.cast_mut())?);
            (SecCode::copy_designated_requirement(&on_disk, none, NonNull::from(&mut wants)) == 0).then_some(())?;
            let wants = CFRetained::from_raw(NonNull::new(wants)?);
            (wants.copy_string(none, NonNull::from(&mut text)) == 0).then_some(())?;
            Some(CFRetained::from_raw(NonNull::new(text.cast_mut())?).to_string())
        }
    })
    .as_deref()
}

/// Whether an earlier run of a copy that wants `now` saw it allowed.
fn allowed_before(settings: &Settings, now: Option<&str>) -> bool {
    now.is_some() && settings.get(KEPT).as_deref() == now
}

/// What is known of it is kept, or forgotten.
fn keep(settings: &Settings, access: Access, now: Option<&str>) {
    match (access, now) {
        (Access::Allowed, Some(now)) => {
            let _ = settings.set(KEPT, now);
        }
        (Access::Refused, _) => settings.remove(KEPT),
        _ => {}
    }
}

/// At start, before anything is looked at.
pub fn start(settings: &Settings) {
    if settings.get(KEPT).is_some() && allowed_before(settings, requirement()) {
        desktop_folder().allowed_before();
    }
}

/// The watcher has news: allowed or taken back while the settings window is closed.
pub fn notice(app: &AppHandle) {
    let access = desktop_folder().access();
    if matches!(access, Access::Allowed | Access::Refused) {
        if let Some(settings) = app.try_state::<Settings>() {
            keep(&settings, access, requirement());
        }
    }
}

/// What a press does: macOS's question, or System Settings where it has its answer already.
fn asks_macos(open: bool, access: Access) -> bool {
    !open && matches!(access, Access::Unasked | Access::Asking)
}

/// Asks, on a thread of its own that waits for as long as the person does.
async fn ask() -> (Access, Duration) {
    let (to, mut from) = tauri::async_runtime::channel(1);
    let _ = std::thread::Builder::new().name("companions-asking".into()).spawn(move || {
        let started = Instant::now();
        let folder = desktop_folder();
        let access = folder.ask(|| open_folder(&desktop_path().ok_or(std::io::ErrorKind::NotFound)?));
        let took = started.elapsed();
        if let Some(allowed) = folder.allowed() {
            try_one_picture(allowed);
        }
        let _ = to.blocking_send((access, took));
    });
    from.recv().await.unwrap_or((desktop_folder().access(), Duration::ZERO))
}

/// The settings window's row: what is known now (asked about once a second while the window is open).
#[tauri::command]
pub async fn desktop_pictures_state(window: WebviewWindow, settings: tauri::State<'_, Settings>) -> Result<&'static str, String> {
    crate::panel::check(&window)?;
    // (Off the threads the commands share: a desktop on another computer may take its time.)
    let look = || desktop_folder().look(|| desktop_path().map_or(Ok(()), |path| open_folder(&path)));
    let access = tauri::async_runtime::spawn_blocking(look).await.unwrap_or_else(|_| desktop_folder().access());
    keep(&settings, access, requirement());
    Ok(access.name())
}

/// The row's button: has macOS ask, or with `open` opens System Settings there. Answers when macOS has.
#[tauri::command]
pub async fn ask_desktop_pictures(
    window: WebviewWindow,
    overlays: tauri::State<'_, Overlays>,
    settings: tauri::State<'_, Settings>,
    open: bool,
) -> Result<&'static str, String> {
    crate::panel::check(&window)?;
    let known = desktop_folder().access();
    let (access, took) = if asks_macos(open, known) { ask().await } else { (known, Duration::ZERO) };
    keep(&settings, access, requirement());
    let opened = (!asks_macos(open, known) || (access == Access::Refused && took < NOBODY_ANSWERS)).then(|| super::accessibility::open_pane(PANE));
    overlays.logger()(json!({ "kind": "desktop pictures", "event": "ask", "access": access.name(), "ms": took.as_millis() as u64, "settings": opened }));
    Ok(access.name())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn settings(name: &str) -> (std::path::PathBuf, Settings) {
        let dir = std::env::temp_dir().join(format!("companions-desktop-pictures-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let settings = Settings::open(&dir, crate::settings::Timing::default(), std::sync::Arc::new(|_| {})).settings;
        (dir, settings)
    }

    #[test]
    fn what_is_kept_counts_for_the_copy_that_was_allowed_it_only() {
        let (dir, s) = settings("copies");
        let (one, other) = (Some("identifier \"app\" and one"), Some("identifier \"app\" and other"));
        assert!(!allowed_before(&s, one));
        for nothing_yet in [Access::Unasked, Access::Asking] {
            keep(&s, nothing_yet, one);
            assert!(!allowed_before(&s, one), "{nothing_yet:?}: the app may end while macOS asks");
        }
        keep(&s, Access::Allowed, one);
        assert!(allowed_before(&s, one));
        assert!(!allowed_before(&s, other) && !allowed_before(&s, None), "signed otherwise, or not at all");
        // While macOS asks for the other copy, or refuses it, nothing is allowed to either.
        keep(&s, Access::Asking, other);
        assert!(!allowed_before(&s, other));
        keep(&s, Access::Refused, one);
        assert!(!allowed_before(&s, one));
        keep(&s, Access::Allowed, None);
        assert_eq!(s.get(KEPT), None);
        assert!(s.set_from_page(KEPT, "identifier").is_err(), "no page says that macOS allowed it");
        drop(s);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn a_press_asks_macos_only_as_long_as_it_has_no_answer() {
        assert!(asks_macos(false, Access::Unasked) && asks_macos(false, Access::Asking));
        assert!(!asks_macos(false, Access::Refused) && !asks_macos(false, Access::Allowed));
        assert!(!asks_macos(true, Access::Unasked));
    }

    #[test]
    fn this_copy_has_a_requirement_of_its_own() {
        // (A test is signed ad hoc by the linker on Apple's chips; on others it may not be signed.)
        let own = requirement();
        println!("has one: {}", own.is_some());
        assert!(own.is_none_or(|text| text.contains("cdhash") || text.contains("identifier")));
        assert_eq!(own, requirement());
    }
}

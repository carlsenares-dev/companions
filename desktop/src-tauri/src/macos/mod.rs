//! The app's macOS pieces outside the overlays (`overlay/macos.rs`): where the app bundle is
//! (`place.rs`, for `identity.rs` and `autostart.rs`), moving it into Applications
//! (`moving.rs`, with `installing.rs` and `handover.rs`), giving the keyboard back when the settings window closes (`panel.rs`), the
//! menu bar icon (`tray.rs`), the app's own menu, and asking for the Accessibility permission (`accessibility.rs`).

mod handover;
mod installing;
#[cfg(test)]
mod installing_outside;
mod place;
pub mod accessibility;
pub mod moving;

pub use place::{app_bundle, bundle_identifier, is_build_output, replacing_needs_password, Place};

use std::sync::Mutex;

use objc2::MainThreadMarker;
use objc2_app_kit::{NSApplication, NSApplicationActivationOptions, NSRunningApplication, NSWorkspace};
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem};
use tauri::{AppHandle, Wry};

use crate::texts::{self, Language};

/// The app that was in front when the settings window was asked for (its process id), to give
/// the keyboard back to when the window closes.
static BEFORE_SETTINGS: Mutex<Option<libc::pid_t>> = Mutex::new(None);

/// The app in front now, unless it is this one.
fn front_app() -> Option<libc::pid_t> {
    let pid = NSWorkspace::sharedWorkspace().frontmostApplication()?.processIdentifier();
    (pid != std::process::id() as libc::pid_t).then_some(pid)
}

/// If this app is active, the app `before` (if it still runs) gets the keyboard back; else this
/// app steps back and the system chooses.
fn give_keyboard_back(before: Option<libc::pid_t>) {
    let Some(mtm) = MainThreadMarker::new() else { return };
    let app = NSApplication::sharedApplication(mtm);
    if !app.isActive() {
        return; // you went to another app already
    }
    let before = before.and_then(NSRunningApplication::runningApplicationWithProcessIdentifier).filter(|a| !a.isTerminated());
    if !before.is_some_and(|a| a.activateWithOptions(NSApplicationActivationOptions::empty())) {
        app.deactivate();
    }
}

/// The settings window is about to open or come forward (which activates this app): remember
/// the app in front, unless that is this one already (the window is open and in use).
pub fn settings_opening() {
    if let Some(pid) = front_app() {
        *BEFORE_SETTINGS.lock().unwrap_or_else(|e| e.into_inner()) = Some(pid);
    }
}

/// The settings window closed. If that left this app active (it has no other window that takes
/// the keyboard), the app you were in before gets it back.
pub fn settings_closed() {
    let before = BEFORE_SETTINGS.lock().unwrap_or_else(|e| e.into_inner()).take();
    give_keyboard_back(before);
}

/// Bit, the app's face, with a pixel popping off its top corner (16 x 16 art pixels), its eyes and
/// mouth left clear: the app icon's drawing in one color (`node scripts/icons.mjs --template`
/// prints these rows from it).
const BIT: [&str; 16] = [
    "...............#",
    ".............##.",
    ".............##.",
    "..########......",
    ".##########.....",
    "##############..",
    "##############..",
    "##############..",
    "###..####..###..",
    "###..####..###..",
    "###..####..###..",
    "######..######..",
    "##############..",
    "##############..",
    ".############...",
    "..##########....",
];
/// Pixels per art pixel: 1 point, so 2 pixels on a Retina screen and exactly 1 on any other.
const ART: usize = 2;
/// The menu at the top of the screen while the settings window is in front: Tauri's usual one, but with the
/// tray's Quit (Cmd+Q). The system's own would end the app before the settings page can save what is typed.
/// It is made before the settings are read, so in the system's language; `tray::create` writes it again.
pub fn app_menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let menu = Menu::default(app)?;
    let items = menu.items()?;
    if let Some(ours) = items.first().and_then(|item| item.as_submenu()) {
        ours.remove_at(ours.items()?.len().saturating_sub(1))?; // Quit is its last one
        let quit = Language::of_the_system().say(texts::QUIT, &[]);
        ours.append(&MenuItem::with_id(app, crate::tray::QUIT, quit, true, Some("CmdOrCtrl+Q"))?)?;
    }
    Ok(menu)
}

/// Writes the Quit of that menu.
pub fn write_quit(app: &AppHandle, text: &str) {
    let ours = app.menu().and_then(|menu| menu.items().ok()?.into_iter().next());
    if let Some(quit) = ours.as_ref().and_then(|item| item.as_submenu()?.get(crate::tray::QUIT)) {
        let _ = quit.as_menuitem().map(|quit| quit.set_text(text));
    }
}

/// The menu bar draws its icons 18 points high (36 pixels at 2x).
const ICON_HEIGHT: usize = 36;

/// The menu bar icon: Bit in black on clear, 16 x 18 points, drawn at 2x. It is used as a
/// template image (`icon_as_template`), so macOS colors it for light and dark menu bars and
/// highlights it like every other menu bar icon.
pub fn menu_bar_icon() -> Image<'static> {
    let width = BIT[0].len() * ART;
    let top = (ICON_HEIGHT - BIT.len() * ART) / 2;
    let mut rgba = vec![0u8; width * ICON_HEIGHT * 4];
    for (row, line) in BIT.iter().enumerate() {
        for (col, _) in line.bytes().enumerate().filter(|(_, cell)| *cell == b'#') {
            for y in top + row * ART..top + (row + 1) * ART {
                for x in col * ART..(col + 1) * ART {
                    rgba[(y * width + x) * 4 + 3] = 0xff; // black (0, 0, 0), opaque
                }
            }
        }
    }
    Image::new_owned(rgba, width as u32, ICON_HEIGHT as u32)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_menu_bar_icon_is_bit_in_black_and_clear() {
        let icon = menu_bar_icon();
        assert_eq!((icon.width(), icon.height()), (32, 36));
        let alpha = |x: usize, y: usize| icon.rgba()[(y * 32 + x) * 4 + 3];
        assert!(icon.rgba().chunks(4).all(|p| p[..3] == [0, 0, 0] && (p[3] == 0 || p[3] == 0xff)), "black or clear");
        // Centered: 2 clear rows above and below its 32 rows.
        assert!((0..32).all(|x| alpha(x, 1) == 0 && alpha(x, 34) == 0));
        assert_eq!(alpha(4, 8), 0xff, "the top of its body");
        assert_eq!(alpha(6, 18), 0, "an eye");
        assert_eq!(alpha(30, 2), 0xff, "the pixel popping off its corner");
        assert_eq!(alpha(24, 6), 0, "clear between that pixel and its body");
    }
}

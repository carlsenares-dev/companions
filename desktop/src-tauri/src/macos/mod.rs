//! The app's macOS pieces outside the overlays (`overlay/macos.rs`): where the app bundle is
//! (`place.rs`, for `identity.rs` and `autostart.rs`), moving it into Applications
//! (`moving.rs`, with `installing.rs` and `handover.rs`), being a menu bar app, or a regular one while the settings window
//! is open (`front.rs`), Quit from the Dock (`dock_quit.rs`), the menu bar icon (`tray.rs`), the app's own menu
//! (`menu.rs`), and asking for the Accessibility permission (`accessibility.rs`). Only in a build for the live test: drawing without the
//! graphics card (`no_card.rs`).

mod handover;
mod installing;
#[cfg(test)]
mod installing_outside;
mod place;
pub mod accessibility;
pub mod desktop_pictures;
pub mod dock_quit;
pub mod front;
pub mod menu;
pub mod moving;
#[cfg(feature = "live-test")]
pub mod no_card;
pub mod updating;

pub use place::{app_bundle, bundle_identifier, is_build_output, replacing_needs_password, Place};

use tauri::image::Image;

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

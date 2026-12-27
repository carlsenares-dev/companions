//! A program's own icon (the first in its executable), for the settings window's list of apps:
//! `size` pixels square as RGBA bytes, row by row from the top, not premultiplied.

use std::ffi::c_void;
use std::mem::size_of;

use ::windows::core::PCWSTR;
use ::windows::Win32::Foundation::S_OK;
use ::windows::Win32::Graphics::Gdi::{
    DeleteObject, GetDC, GetDIBits, ReleaseDC, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, HBITMAP, HDC,
};
use ::windows::Win32::UI::Shell::SHDefExtractIconW;
use ::windows::Win32::UI::WindowsAndMessaging::{DestroyIcon, GetIconInfo, HICON, ICONINFO};

use super::uia::wide;

/// The icon of the program in `file`, or None (not a local program, no icon in it).
pub fn app_icon(file: &str, size: u32) -> Option<Vec<u8>> {
    if !is_here(file) {
        return None;
    }
    let size = size.clamp(16, 256);
    let path = wide(file);
    // SAFETY: the icon and the bitmaps it comes with are freed here; the buffers are sized for
    // what GetDIBits writes (size x size, 32 bits each).
    unsafe {
        let mut icon = HICON::default();
        // The first icon at exactly this size (scaled from the nearest the file has).
        if SHDefExtractIconW(PCWSTR(path.as_ptr()), 0, 0, Some(&mut icon), None, size) != S_OK || icon.is_invalid() {
            return None;
        }
        let pixels = icon_pixels(icon, size);
        let _ = DestroyIcon(icon);
        pixels
    }
}

/// Whether it is a program on this computer's own disks, also where its path has links in it.
pub(super) fn is_here(file: &str) -> bool {
    is_local_program(file) && super::start_menu::local_path(std::path::Path::new(file))
}

/// Only an executable on a local drive (`C:\...\x.exe`): a path to a network share would make
/// Windows reach out to it.
fn is_local_program(file: &str) -> bool {
    let b = file.as_bytes();
    b.len() > 7 && b[0].is_ascii_alphabetic() && b[1] == b':' && b[2] == b'\\' && file.to_ascii_lowercase().ends_with(".exe")
}

unsafe fn icon_pixels(icon: HICON, size: u32) -> Option<Vec<u8>> {
    let mut info = ICONINFO::default();
    GetIconInfo(icon, &mut info).ok()?;
    let dc = GetDC(None);
    // Monochrome icons (no color bitmap) are left out: programs have color icons.
    let color = (!info.hbmColor.is_invalid()).then(|| bits(dc, info.hbmColor, size, size)).flatten();
    let mask = color.as_ref().and_then(|_| bits(dc, info.hbmMask, size, size));
    ReleaseDC(None, dc);
    for b in [info.hbmColor, info.hbmMask] {
        if !b.is_invalid() {
            let _ = DeleteObject(b.into());
        }
    }
    Some(to_rgba(color?, mask.as_deref()))
}

/// A bitmap's pixels as 32-bit BGRA, top row first.
pub(super) unsafe fn bits(dc: HDC, bitmap: HBITMAP, width: u32, height: u32) -> Option<Vec<u8>> {
    let mut header = BITMAPINFO {
        bmiHeader: BITMAPINFOHEADER {
            biSize: size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: width as i32,
            biHeight: -(height as i32), // top-down
            biPlanes: 1,
            biBitCount: 32,
            biCompression: BI_RGB.0,
            ..Default::default()
        },
        ..Default::default()
    };
    let mut out = vec![0u8; (width * height * 4) as usize];
    let rows = GetDIBits(dc, bitmap, 0, height, Some(out.as_mut_ptr() as *mut c_void), &mut header, DIB_RGB_COLORS);
    (rows == height as i32).then_some(out)
}

/// BGRA into RGBA. An icon without an alpha channel (every pixel's alpha 0) takes it from its
/// mask: black is drawn, white is see-through.
pub(super) fn to_rgba(mut bgra: Vec<u8>, mask: Option<&[u8]>) -> Vec<u8> {
    if bgra.chunks_exact(4).all(|p| p[3] == 0) {
        match mask {
            Some(mask) => {
                for (p, m) in bgra.chunks_exact_mut(4).zip(mask.chunks_exact(4)) {
                    p[3] = if m[0] == 0 { 255 } else { 0 };
                }
            }
            None => bgra.chunks_exact_mut(4).for_each(|p| p[3] = 255),
        }
    }
    for p in bgra.chunks_exact_mut(4) {
        p.swap(0, 2);
    }
    bgra
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_local_programs_are_opened() {
        assert!(is_local_program(r"C:\Windows\System32\notepad.exe"));
        assert!(is_local_program(r"d:\Tools\App.EXE"));
        assert!(!is_local_program(r"\\server\share\app.exe"));
        assert!(!is_local_program(r"\\?\C:\app.exe"));
        assert!(!is_local_program(r"C:\Users\me\picture.png"));
        assert!(!is_local_program("app.exe"));
        assert!(!is_local_program(""));
    }

    #[test]
    fn pixels_turn_into_rgba_and_the_mask_stands_in_for_a_missing_alpha() {
        // Blue with alpha, and a half-transparent red.
        assert_eq!(to_rgba(vec![255, 0, 0, 255, 0, 0, 255, 128], None), [0, 0, 255, 255, 255, 0, 0, 128]);
        // No alpha anywhere: the mask's black is drawn, its white is see-through.
        let mask = [0, 0, 0, 0, 255, 255, 255, 0];
        assert_eq!(to_rgba(vec![10, 20, 30, 0, 40, 50, 60, 0], Some(&mask)), [30, 20, 10, 255, 60, 50, 40, 0]);
        assert_eq!(to_rgba(vec![10, 20, 30, 0], None), [30, 20, 10, 255]);
    }
}

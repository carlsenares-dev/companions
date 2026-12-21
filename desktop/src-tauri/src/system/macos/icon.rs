//! The app a window belongs to (its bundle) and that app's icon, for the settings window's list
//! of apps ("Where companions go"). No permission: AppKit's running applications and workspace,
//! which may be used from any thread, and CoreGraphics to draw the icon into plain pixels.

use objc2::rc::autoreleasepool;
use objc2_app_kit::{NSRunningApplication, NSWorkspace};
use objc2_core_foundation::{CGPoint, CGRect, CGSize};
use objc2_core_graphics::{kCGColorSpaceSRGB, CGBitmapContextCreate, CGColorSpace, CGContext, CGImageAlphaInfo};
use objc2_foundation::NSString;

use super::super::AppWindow;

/// The app bundle of the window's process (`/System/Applications/TextEdit.app`), or None (no
/// bundle, or not on this Mac's own disk).
pub fn program_file(window: &AppWindow) -> Option<String> {
    autoreleasepool(|_| {
        let app = NSRunningApplication::runningApplicationWithProcessIdentifier(window.pid as libc::pid_t)?;
        let path = app.bundleURL()?.path()?.to_string();
        local_app(&path).then_some(path)
    })
}

/// That app's icon (as Finder and the Dock show it), `size` pixels square, as RGBA bytes row by
/// row from the top, not premultiplied. Only an app bundle on this Mac's own disk.
pub fn app_icon(file: &str, size: u32) -> Option<Vec<u8>> {
    if !local_app(file) || !std::path::Path::new(file).is_dir() {
        return None;
    }
    let side = size.clamp(16, 256) as usize;
    autoreleasepool(|_| {
        let icon = NSWorkspace::sharedWorkspace().iconForFile(&NSString::from_str(file));
        let mut rect = CGRect::new(CGPoint::ZERO, CGSize::new(side as f64, side as f64));
        // SAFETY: a live rectangle; no context or hints.
        let image = unsafe { icon.CGImageForProposedRect_context_hints(&mut rect, None, None) }?;
        // SAFETY: reading CoreGraphics' color space name.
        let space = CGColorSpace::with_name(Some(unsafe { kCGColorSpaceSRGB }))?;
        let mut pixels = vec![0u8; side * side * 4];
        // SAFETY: the buffer holds `side` rows of `side * 4` bytes and outlives the context,
        // which is dropped before it is read.
        let context = unsafe {
            CGBitmapContextCreate(pixels.as_mut_ptr().cast(), side, side, 8, side * 4, Some(&space), CGImageAlphaInfo::PremultipliedLast.0)
        }?;
        CGContext::draw_image(Some(&context), CGRect::new(CGPoint::ZERO, CGSize::new(side as f64, side as f64)), Some(&image));
        drop(context);
        unpremultiply(&mut pixels);
        Some(pixels)
    })
}

/// An app bundle on this Mac's own disk: an app on another volume (`/Volumes`, `/Network`) could
/// be a network share, which asking for its icon would reach out to.
pub(super) fn local_app(file: &str) -> bool {
    file.starts_with('/')
        && file.ends_with(".app")
        && !file.starts_with("/Volumes/")
        && !file.starts_with("/Network/")
        && !file.split('/').any(|part| part == "..")
}

/// Premultiplied RGBA (what CoreGraphics draws) to straight RGBA (what the page's ImageData is).
pub(super) fn unpremultiply(pixels: &mut [u8]) {
    for p in pixels.chunks_exact_mut(4) {
        let a = p[3] as u32;
        if a > 0 && a < 255 {
            for c in &mut p[..3] {
                *c = ((*c as u32 * 255 + a / 2) / a).min(255) as u8;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_app_bundles_on_this_macs_disk() {
        for file in ["/System/Applications/TextEdit.app", "/Applications/Google Chrome.app", "/Users/me/Applications/X.app"] {
            assert!(local_app(file), "{file}");
        }
        for file in ["/Volumes/Share/X.app", "/Network/Servers/x/X.app", "/Applications/../Volumes/S/X.app", "X.app", "/bin/ls", ""] {
            assert!(!local_app(file), "{file}");
        }
    }

    #[test]
    fn pixels_come_out_straight() {
        // Opaque, half covered red, nothing.
        let mut px = [10, 20, 30, 255, 128, 0, 0, 128, 0, 0, 0, 0];
        unpremultiply(&mut px);
        assert_eq!(px, [10, 20, 30, 255, 255, 0, 0, 128, 0, 0, 0, 0]);
    }

    /// TextEdit's icon, drawn as the settings window asks for it.
    #[test]
    #[ignore]
    fn live_app_icon() {
        let px = app_icon("/System/Applications/TextEdit.app", 36).expect("an icon");
        let opaque = px.chunks_exact(4).filter(|p| p[3] == 255).count();
        println!("{} bytes, {opaque} of {} pixels opaque", px.len(), 36 * 36);
        // `COMPANIONS_ICON_RGBA=<file>`: the bytes, to look at.
        if let Ok(path) = std::env::var("COMPANIONS_ICON_RGBA") {
            std::fs::write(path, &px).unwrap();
        }
        assert_eq!(px.len(), 36 * 36 * 4);
        assert!(opaque > 36 * 36 / 3);
    }
}

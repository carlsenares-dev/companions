//! The visible lines of a Cocoa text view (TextEdit, Notes, Xcode's editor), by character
//! ranges: the visible character range, the line numbers of its first and last character, each
//! line's range and where it is drawn (`AXBoundsForRange`). Pixel exact, no text read.
//!
//! The trap: a line's range includes its newline, and the bounds of a newline can span the view
//! (550 points for a 53-point line), so a line that reaches both sides is asked again
//! without its last character (`ink`); a line that is only a newline is blank. Terminals (Warp,
//! Terminal) give no line geometry or rows as wide as the window: never read.
//!
//! A cheap look comes first (`glance`, two calls): the visible range and where its first
//! character is. While neither changed and the app said nothing, the lines are as they were.

use std::time::Instant;

use objc2_application_services::AXError;
use objc2_core_foundation::CFRange;

use super::super::super::{spots::text_ranges, Rect};
use super::ax::{self, Element, Name};

/// Lines read per look, from the top of what shows.
pub(super) const MAX_LINES: isize = 60;
/// A line whose bounds reach this close to both sides of the view may end in a newline.
const NEAR_EDGE: i32 = 8;

/// Terminals: their text has no line geometry (Warp) or rows as wide as the window.
pub(super) fn terminal(bundle: &str) -> bool {
    [
        "dev.warp.Warp-Stable",
        "dev.warp.Warp",
        "com.apple.Terminal",
        "com.googlecode.iterm2",
        "net.kovidgoyal.kitty",
        "com.github.wez.wezterm",
        "org.alacritty",
        "com.mitchellh.ghostty",
    ]
    .iter()
    .any(|t| t.eq_ignore_ascii_case(bundle))
}

/// What a line's bounds say.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Ink {
    /// Where its text is drawn.
    Line(Rect),
    /// It spans the view: ask again without its last character (its newline).
    Trim,
    /// Only a newline.
    Blank,
}

/// A line's bounds `full` (its whole range of `len` characters) in a text view at `area`.
pub(super) fn ink(full: Rect, len: isize, area: &Rect) -> Ink {
    if full.width() <= 0 || full.height() <= 0 {
        return Ink::Blank;
    }
    if full.left > area.left + NEAR_EDGE || full.right < area.right - NEAR_EDGE {
        return Ink::Line(full);
    }
    if len <= 1 {
        Ink::Blank
    } else {
        Ink::Trim
    }
}

/// The visible range and where its first character is drawn, relative to the window's
/// top-left (so a window moving changes nothing).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) struct Glance {
    location: isize,
    length: isize,
    first: Option<Rect>,
}

/// A signature only certifies a complete read. Even an event with the
/// same signature invalidates the old seats if refreshing them fails.
pub(super) fn refresh<T>(
    cached: &mut Option<Glance>,
    changed: bool,
    glance: Result<Glance, AXError>,
    read: impl FnOnce(Glance) -> Result<T, AXError>,
) -> Result<Option<T>, AXError> {
    let old = cached.take();
    let current = glance?;
    let result = if !changed && old == Some(current) { None } else { Some(read(current)?) };
    *cached = Some(current);
    Ok(result)
}

fn in_time(deadline: Instant) -> Result<(), AXError> {
    (Instant::now() < deadline).then_some(()).ok_or(AXError::CannotComplete)
}

pub(super) fn glance(doc: &Element, window: &Rect, deadline: Instant) -> Result<Glance, AXError> {
    in_time(deadline)?;
    let v = ax::attr(doc, Name::VisibleCharacterRange)?;
    let vis = ax::range(&v).ok_or(AXError::NoValue)?;
    in_time(deadline)?;
    let first = match ax::range_value(vis.location, 1) {
        Some(r) if vis.length > 0 => match ax::param(doc, Name::BoundsForRange, &r) {
            Err(e) if ax::timed_out(e) => return Err(e),
            result => result.ok().and_then(|b| ax::bounds(&b)),
        },
        _ => None,
    };
    let first = first.map(|r| Rect::new(r.left - window.left, r.top - window.top, r.right - window.left, r.bottom - window.top));
    Ok(Glance { location: vis.location, length: vis.length, first })
}

/// The rectangles of the visible lines' text, top to bottom (at most `MAX_LINES`). `area` is
/// the text view's whole frame.
pub(super) fn lines(doc: &Element, area: &Rect, vis: Glance, deadline: Instant) -> Result<Vec<Rect>, AXError> {
    if vis.length <= 0 {
        return Ok(Vec::new());
    }
    let line_of = |index: isize| -> Result<isize, AXError> {
        in_time(deadline)?;
        let n = ax::param(doc, Name::LineForIndex, &ax::number(index))?;
        ax::integer(&n).ok_or(AXError::NoValue)
    };
    let first = line_of(vis.location)?;
    let last = line_of(vis.location + vis.length - 1)?.min(first + MAX_LINES - 1);
    text_ranges(deadline, 0..=(last - first) as i32, AXError::CannotComplete, |k, out| {
        let r = match ax::param(doc, Name::RangeForLine, &ax::number(first + k as isize)) {
            Ok(r) => r,
            Err(e) if ax::timed_out(e) => return Err(e),
            Err(_) => return Ok(()),
        };
        let Some(CFRange { location, length }) = ax::range(&r) else { return Ok(()) };
        let Some(full) = bounds_of(doc, location, length, deadline)? else { return Ok(()) };
        match ink(full, length, area) {
            Ink::Line(r) => out.push(r),
            Ink::Trim => {
                if let Some(r) = bounds_of(doc, location, length - 1, deadline)? {
                    out.push(r);
                }
            }
            Ink::Blank => {}
        }
        Ok(())
    })
}

/// Where a range is drawn; an app that stops answering ends the read.
fn bounds_of(doc: &Element, location: isize, length: isize, deadline: Instant) -> Result<Option<Rect>, AXError> {
    in_time(deadline)?;
    let Some(range) = ax::range_value(location, length) else { return Ok(None) };
    match ax::param(doc, Name::BoundsForRange, &range) {
        Ok(b) => Ok(ax::bounds(&b).filter(|r| r.width() > 0 && r.height() > 0)),
        Err(e) if ax::timed_out(e) => Err(e),
        Err(_) => Ok(None),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_newline_stretches_a_line_to_the_right_side() {
        // TextEdit on macOS 26: the text view from 192 to 742; a short line with its newline
        // reports 550 points, without it 53.
        let area = Rect::new(192, 187, 742, 3000);
        assert_eq!(ink(Rect::new(192, 300, 742, 316), 14, &area), Ink::Trim);
        assert_eq!(ink(Rect::new(192, 300, 245, 316), 13, &area), Ink::Line(Rect::new(192, 300, 245, 316)));
        // A blank line is only its newline.
        assert_eq!(ink(Rect::new(192, 316, 742, 332), 1, &area), Ink::Blank);
        assert_eq!(ink(Rect::new(192, 316, 192, 332), 1, &area), Ink::Blank);
        // A wrapped line ends in a space, short of the side: as it is.
        assert_eq!(ink(Rect::new(192, 332, 700, 348), 80, &area), Ink::Line(Rect::new(192, 332, 700, 348)));
    }

    #[test]
    fn short_right_aligned_ink_stays_whole() {
        let area = Rect::new(100, 100, 800, 600);
        for line in [Rect::new(100, 200, 120, 220), Rect::new(780, 200, 800, 220)] {
            assert_eq!(ink(line, 1, &area), Ink::Line(line));
        }
        assert_eq!(ink(Rect::new(100, 200, 800, 220), 1, &area), Ink::Blank);
    }

    #[test]
    fn a_failed_scroll_read_cannot_certify_the_previous_seats() {
        let a = Glance { location: 0, length: 100, first: None };
        let b = Glance { location: 100, ..a };
        let mut cached = None;
        assert_eq!(refresh(&mut cached, false, Ok(a), |_| Ok(10)).unwrap(), Some(10));
        assert!(refresh::<i32>(&mut cached, false, Ok(b), |_| Err(AXError::CannotComplete)).is_err());
        assert_eq!(refresh(&mut cached, false, Ok(b), |_| Ok(20)).unwrap(), Some(20));
        assert_eq!(refresh::<i32>(&mut cached, false, Ok(b), |_| unreachable!()).unwrap(), None);
    }

    #[test]
    fn terminals_are_not_read() {
        assert!(terminal("dev.warp.Warp-Stable") && terminal("com.apple.Terminal") && terminal("COM.GOOGLECODE.ITERM2"));
        assert!(!terminal("com.apple.TextEdit") && !terminal("com.apple.Notes"));
    }
}

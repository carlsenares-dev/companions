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
//! character is. While neither changed and the app said nothing, the lines are as they were. What
//! a turn has no time for is read in the next one (`system/lines.rs`), after another glance.

use std::time::Instant;

use objc2_application_services::AXError;
use objc2_core_foundation::CFRange;

use super::super::super::{lines::Lines, Rect};
use super::ax::{self, Element, Name};

/// Lines read of a view, from the top of what shows.
const MAX_LINES: isize = 60;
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
struct Glance {
    location: isize,
    length: isize,
    first: Option<Rect>,
}

impl Glance {
    /// Whether the text shows from the same place on (typing in the first line makes its first character wider at most).
    fn begins_as(&self, other: &Glance) -> bool {
        let corner = |g: &Glance| (g.location, g.first.map(|r| (r.left, r.top)));
        corner(self) == corner(other)
    }
}

fn glance(doc: &Element, window: &Rect) -> Result<Glance, AXError> {
    let v = ax::attr(doc, Name::VisibleCharacterRange)?;
    let vis = ax::range(&v).ok_or(AXError::NoValue)?;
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

/// What is known of a text view.
#[derive(Default)]
pub(super) struct Text {
    /// The glance `lines` go by; None: they are to be read whatever it says.
    glance: Option<Glance>,
    /// The number of the first line that shows, in the whole text.
    first: isize,
    /// It could be read the last time.
    pub told: bool,
    pub lines: Lines,
}

impl Text {
    /// To be read anew, wherever its lines are now.
    pub fn start_over(&mut self) {
        self.glance = None;
        self.lines.seats.clear();
        self.lines.full_rows = false;
    }

    /// Moved with its window. (The glance is relative to that already.)
    pub fn shift(&mut self, dx: i32, dy: i32) {
        self.lines.shift(dx, dy);
    }

    /// One turn: a glance, then its lines from where the last turn ended, or a round from the top if something changed. `area` is the
    /// view's whole frame. Whether anything was read. After an error nothing is certain, so the next turn begins from the top.
    pub fn read(&mut self, doc: &Element, window: &Rect, area: &Rect, deadline: Instant) -> Result<bool, AXError> {
        let old = self.glance.take();
        let now = glance(doc, window)?;
        if !old.is_some_and(|g| g.begins_as(&now)) {
            self.lines.forget();
        }
        let changed = old != Some(now);
        if self.lines.pending() {
            self.lines.again |= changed;
        } else if changed || self.lines.again {
            let (first, count) = span(doc, now)?;
            self.first = first;
            self.lines.begin(count);
        } else {
            self.glance = Some(now);
            return Ok(false);
        }
        let first = self.first;
        self.lines.go_on(deadline, |k, _| line(doc, area, first + k as isize))?;
        self.glance = Some(now);
        Ok(true)
    }
}

/// The number of the first line that shows, and how many do (`MAX_LINES` at most).
fn span(doc: &Element, vis: Glance) -> Result<(isize, usize), AXError> {
    if vis.length <= 0 {
        return Ok((0, 0));
    }
    let line_of = |index: isize| -> Result<isize, AXError> {
        let n = ax::param(doc, Name::LineForIndex, &ax::number(index))?;
        ax::integer(&n).ok_or(AXError::NoValue)
    };
    let first = line_of(vis.location)?;
    let last = line_of(vis.location + vis.length - 1)?;
    Ok((first, (last - first + 1).clamp(0, MAX_LINES) as usize))
}

/// Where the text of a line is, by its number in the whole text; nothing for a blank one, or one the app can't tell of. Only an app that
/// doesn't answer is an error.
fn line(doc: &Element, area: &Rect, number: isize) -> Result<Vec<Rect>, AXError> {
    let range = match ax::param(doc, Name::RangeForLine, &ax::number(number)) {
        Ok(r) => ax::range(&r),
        Err(e) if ax::timed_out(e) => return Err(e),
        Err(_) => None,
    };
    let Some(CFRange { location, length }) = range else { return Ok(Vec::new()) };
    let Some(full) = bounds_of(doc, location, length)? else { return Ok(Vec::new()) };
    let text = match ink(full, length, area) {
        Ink::Line(r) => Some(r),
        Ink::Trim => bounds_of(doc, location, length - 1)?,
        Ink::Blank => None,
    };
    Ok(text.into_iter().collect())
}

/// Where a range is drawn; only an app that doesn't answer is an error.
fn bounds_of(doc: &Element, location: isize, length: isize) -> Result<Option<Rect>, AXError> {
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
    fn terminals_are_not_read() {
        assert!(terminal("dev.warp.Warp-Stable") && terminal("com.apple.Terminal") && terminal("COM.GOOGLECODE.ITERM2"));
        assert!(!terminal("com.apple.TextEdit") && !terminal("com.apple.Notes"));
        // Nor is any app that has nothing inside for the settings window.
        assert!(crate::places::NO_INSIDE.iter().all(|app| terminal(app)));
    }
}

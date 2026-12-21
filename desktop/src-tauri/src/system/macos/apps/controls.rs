//! Inside a window: one walk over its elements (breadth first, one call per element for its
//! role, subrole and frame, one more for the children of the containers it enters), then the
//! tops of search fields, text fields and combo boxes where a companion standing there covers
//! nothing, and the text views whose lines are read (`text.rs`).
//!
//! The walk never enters a web area (`AXWebArea`): a browser builds and keeps a page's
//! accessibility tree for any client that reaches into it, which costs it memory and CPU. So a
//! browser is read only through its own window (Safari's and Chrome's toolbar with the address
//! field), apps made of web content (Electron: VS Code, Slack, Discord, Obsidian; Mail's
//! messages) give nothing inside, and nothing is ever switched on in them
//! (`AXEnhancedUserInterface`, `AXManualAccessibility`). Nor does it enter lists, tables,
//! outlines, browsers or what a scroll area scrolls (but a layout area): their rows and icons
//! hold names that can be edited (not search boxes), and there can be thousands.

use std::collections::VecDeque;
use std::time::{Duration, Instant};

use objc2_application_services::AXError;

use super::super::super::spots::{free, WEIGHT_FIELD, WEIGHT_SEARCH};
use super::super::super::{On, Rect, Spot, SpotKind, DEFAULT_SIZE};
use super::ax::{self, Element, Name, Program};

/// One walk looks at no more elements than this, for no longer (what was found by then counts).
pub(super) const WALK_ELEMENTS: usize = 1500;
pub(super) const WALK_TIME: Duration = Duration::from_millis(30);

/// One element as the walk saw it.
pub(super) struct El {
    pub role: String,
    pub subrole: String,
    /// Its frame (top-left global points), when it has one.
    pub rect: Option<Rect>,
    /// Index of its parent in the walk.
    pub parent: Option<usize>,
    pub id: u64,
    pub element: Option<Element>,
}

impl El {
    /// A made-up element, for the tests.
    #[cfg(test)]
    pub fn new(role: &str, subrole: &str, rect: Rect, parent: Option<usize>) -> El {
        El { role: role.into(), subrole: subrole.into(), rect: Some(rect), parent, id: 0, element: None }
    }
}

pub(super) struct Walk {
    pub els: Vec<El>,
    /// Stopped at `WALK_ELEMENTS` or `WALK_TIME`.
    pub cut_short: bool,
    /// Web areas met and not entered.
    pub web: u32,
}

/// Whether the walk asks for an element's children (`parent`: its parent's role): only
/// containers where fields and text views live. Never a web area (a page), never lists, tables,
/// outlines or browsers, and nothing a scroll area scrolls but a layout area (a page of Pages):
/// its text view is its own child, and the rest is content (Finder's icons with their names,
/// which can be edited like fields; a form).
pub(super) fn enter(role: &str, parent: &str) -> bool {
    if parent == "AXScrollArea" {
        return role == "AXLayoutArea";
    }
    matches!(role, "AXWindow" | "AXSheet" | "AXDrawer" | "AXGroup" | "AXToolbar" | "AXSplitGroup" | "AXScrollArea" | "AXTabGroup" | "AXLayoutArea")
}

/// Walks a window, breadth first (a toolbar's fields come early), within `bounds` (an element
/// outside it is kept but not entered). A failed call on the window itself, or an app that
/// stops answering, ends it with the error.
pub(super) fn walk(window: &Element, bounds: &Rect) -> Result<Walk, AXError> {
    let started = Instant::now();
    let mut out = Walk { els: Vec::new(), cut_short: false, web: 0 };
    let mut queue: VecDeque<(Element, Option<usize>)> = VecDeque::from([(window.clone(), None)]);
    while let Some((el, parent)) = queue.pop_front() {
        if out.els.len() >= WALK_ELEMENTS || started.elapsed() >= WALK_TIME {
            out.cut_short = true;
            break;
        }
        let v = match ax::attrs(&el, &[Name::Role, Name::Subrole, Name::Position, Name::Size]) {
            Ok(v) => v,
            Err(e) if parent.is_none() || ax::timed_out(e) => return Err(e),
            Err(_) => continue, // gone meanwhile
        };
        let role = ax::string(v[0].as_deref());
        let rect = ax::frame(v[2].as_deref(), v[3].as_deref());
        let me = out.els.len();
        let parent_role = parent.map_or("", |p| out.els[p].role.as_str());
        let go_in = enter(&role, parent_role) && rect.is_none_or(|r| r.width() <= 0 || r.height() <= 0 || r.intersect(bounds).is_some());
        if role == "AXWebArea" {
            out.web += 1;
        }
        out.els.push(El { subrole: ax::string(v[1].as_deref()), rect, parent, id: ax::hash(&el), element: Some(el.clone()), role });
        if go_in {
            match ax::attr(&el, Name::Children) {
                Ok(kids) => queue.extend(ax::elements(Some(&kids)).into_iter().map(|k| (k, Some(me)))),
                Err(e) if ax::timed_out(e) => return Err(e),
                Err(_) => {}
            }
        }
    }
    Ok(out)
}

/// Controls a companion must not cover: anything people read or click.
fn is_content(role: &str) -> bool {
    matches!(
        role,
        "AXButton"
            | "AXCheckBox"
            | "AXComboBox"
            | "AXTextField"
            | "AXTextArea"
            | "AXLink"
            | "AXImage"
            | "AXRadioButton"
            | "AXSlider"
            | "AXPopUpButton"
            | "AXMenuButton"
            | "AXStaticText"
            | "AXHeading"
            | "AXIncrementor"
            | "AXDisclosureTriangle"
            | "AXColorWell"
            | "AXLevelIndicator"
            | "AXCell"
            | "AXRow"
            | "AXList"
            | "AXTable"
            | "AXOutline"
            | "AXBrowser"
            | "AXSegmentedControl"
    )
}

/// A box people type into for one line: a text field (a search field is one, by its subrole), a
/// combo box. Password fields (`AXSecureTextField`) never.
fn is_field(e: &El) -> bool {
    (e.role == "AXTextField" && e.subrole != "AXSecureTextField") || e.role == "AXComboBox"
}

fn searchy(e: &El) -> bool {
    e.subrole == "AXSearchField"
}

/// The tops of search fields, text fields and combo boxes of one window: the free part of the
/// box's top (nothing a companion would cover above it) and how much room there is. `s`: points
/// per pixel of a companion at the default size. Best first.
pub(super) fn field_spots(els: &[El], window: &Rect, s: f64, app: &Program) -> Vec<Spot> {
    let unit = s / DEFAULT_SIZE;
    let cuts: Vec<(usize, Rect)> = els
        .iter()
        .enumerate()
        .filter_map(|(i, e)| e.rect.filter(|r| is_content(&e.role) && r.width() > 0 && r.height() > 0).map(|r| (i, r)))
        .collect();
    let mut spots: Vec<Spot> = Vec::new();
    for (i, e) in els.iter().enumerate() {
        let Some(rect) = e.rect else { continue };
        let (h, w) = (rect.height() as f64, rect.width() as f64);
        if !is_field(e) || !(16.0 * unit..=64.0 * unit).contains(&h) || w < 100.0 * unit {
            continue;
        }
        // A field drawn inside a box of its own (Safari's address field): the box's top.
        let shown = visible_box(els, i);
        if shown.top < window.top + (6.0 * unit).round() as i32 || !window.contains(&shown) {
            continue;
        }
        // What it may cover: not itself, its own parts, or what holds it.
        let others: Vec<Rect> =
            cuts.iter().filter(|(k, _)| *k != i && !descends(els, *k, i) && !descends(els, i, *k)).map(|(_, r)| *r).collect();
        let inset = (4.0 * unit).round() as i32;
        let Some((a, b, room)) = free(shown.left + inset, shown.right - inset, shown.top, s, 0.0, &others, window) else { continue };
        spots.push(Spot {
            id: format!("field{:x}", e.id),
            on: On::Desktop, // the caller sets the window
            kind: SpotKind::Edge,
            x1: a,
            x2: b,
            y: shown.top,
            room: Some(room),
            bar: None,
            line: None,
            // Legs over the edge would cover the field's text.
            stand_only: true,
            weight: if searchy(e) { WEIGHT_SEARCH } else { WEIGHT_FIELD },
            app: app.bundle.clone(),
            app_name: app.name.clone(),
        });
    }
    spots.sort_by(|p, q| q.weight.total_cmp(&p.weight));
    spots
}

/// The box a field is drawn in: its parent when that wraps it closely (a little taller and
/// wider, as Chrome's address bar holds its field and icons), else the row of buttons and icons
/// drawn in one box with it (Safari's address field: its group is as tall as the toolbar, and
/// only the buttons inside its rounded box show where that is), else the field itself.
fn visible_box(els: &[El], i: usize) -> Rect {
    let e = &els[i];
    let r = e.rect.unwrap_or_default();
    let Some(k) = e.parent else { return r };
    let p = &els[k];
    if let Some(pr) = p.rect {
        let container = matches!(p.role.as_str(), "AXGroup" | "AXComboBox");
        let wraps = pr.contains(&r) && pr.height() <= r.height() * 9 / 5 && pr.width() <= r.width() * 3 / 2 && r.top - pr.top <= r.height() / 2;
        if container && wraps {
            return pr;
        }
    }
    // Buttons and icons beside it in its row, no taller than it: a box around them all only
    // when one of them lies over the field (an icon drawn inside it), not a field with a button.
    let parts: Vec<Rect> = els
        .iter()
        .enumerate()
        .filter(|(j, o)| *j != i && o.parent == Some(k) && matches!(o.role.as_str(), "AXButton" | "AXMenuButton" | "AXPopUpButton" | "AXImage"))
        .filter_map(|(_, o)| o.rect)
        .filter(|q| (r.top..=r.bottom).contains(&((q.top + q.bottom) / 2)) && q.height() <= r.height() * 3 / 2)
        .collect();
    if !parts.iter().any(|q| q.intersect(&r).is_some()) {
        return r;
    }
    let mut b = r;
    loop {
        let near = parts.iter().find(|q| !b.contains(q) && q.left <= b.right + r.height() && q.right >= b.left - r.height());
        let Some(q) = near else { return b };
        b = Rect::new(b.left.min(q.left), b.top.min(q.top), b.right.max(q.right), b.bottom.max(q.bottom));
    }
}

/// Whether element `i` lies inside element `ancestor`.
fn descends(els: &[El], i: usize, ancestor: usize) -> bool {
    let mut p = els[i].parent;
    while let Some(k) = p {
        if k == ancestor {
            return true;
        }
        p = els[k].parent;
    }
    false
}

/// The text views whose lines are read: Cocoa text areas big enough to be a document (not a
/// one-line box), each with the part of it that shows (inside its scroll area and the window).
pub(super) fn documents(els: &[El], window: &Rect, s: f64) -> Vec<(usize, Rect)> {
    let unit = s / DEFAULT_SIZE;
    let mut out: Vec<(usize, Rect)> = Vec::new();
    for (i, e) in els.iter().enumerate() {
        let Some(rect) = e.rect else { continue };
        if e.role != "AXTextArea" || (rect.width() as f64) < 150.0 * unit || (rect.height() as f64) <= 60.0 * unit {
            continue;
        }
        // A text view is as tall as its text: what shows is what its scroll area shows, below
        // and beside its rulers (TextEdit's lies over the text's top inside the scroll area).
        let mut shown = rect.intersect(window);
        let mut p = e.parent;
        while let (Some(k), Some(r)) = (p, shown) {
            if els[k].role == "AXScrollArea" {
                shown = els[k].rect.and_then(|a| a.intersect(&r));
                for ruler in els.iter().filter(|o| o.parent == Some(k) && o.role == "AXRuler").filter_map(|o| o.rect) {
                    shown = shown.map(|s| beside(&s, &ruler));
                }
                break;
            }
            p = els[k].parent;
        }
        let Some(shown) = shown else { continue };
        if (shown.width() as f64) < 150.0 * unit || (shown.height() as f64) <= 30.0 * unit {
            continue;
        }
        out.push((i, shown));
    }
    out
}

/// What of `r` a ruler along one of its sides leaves: below a ruler across its top, right of
/// one down its left side.
fn beside(r: &Rect, ruler: &Rect) -> Rect {
    let Some(i) = r.intersect(ruler) else { return *r };
    if i.width() >= i.height() && i.top <= r.top {
        Rect::new(r.left, i.bottom.min(r.bottom), r.right, r.bottom)
    } else if i.height() > i.width() && i.left <= r.left {
        Rect::new(i.right.min(r.right), r.top, r.right, r.bottom)
    } else {
        *r
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const WINDOW: Rect = Rect::new(100, 100, 1100, 800);

    fn app() -> Program {
        Program { bundle: "com.apple.Safari".into(), name: "Safari".into() }
    }

    #[test]
    fn the_walk_never_enters_a_page_a_list_or_a_field() {
        for role in ["AXWindow", "AXGroup", "AXToolbar", "AXSplitGroup", "AXScrollArea", "AXTabGroup", "AXSheet"] {
            assert!(enter(role, "AXWindow"), "{role}");
        }
        for role in ["AXWebArea", "AXList", "AXTable", "AXOutline", "AXBrowser", "AXTextField", "AXTextArea", "AXComboBox", "AXButton", "AXUnknown", ""] {
            assert!(!enter(role, "AXGroup"), "{role}");
        }
        // What a scroll area scrolls: Finder's icons and their names, a page; only Pages' layout.
        assert!(!enter("AXGroup", "AXScrollArea") && !enter("AXWebArea", "AXScrollArea") && !enter("AXSplitGroup", "AXScrollArea"));
        assert!(enter("AXLayoutArea", "AXScrollArea"));
    }

    #[test]
    fn a_search_field_and_an_address_field_in_its_box_but_no_password_field() {
        let els = vec![
            El::new("AXWindow", "AXStandardWindow", WINDOW, None),
            El::new("AXToolbar", "", Rect::new(100, 100, 1100, 152), Some(0)),
            // An address field inside its rounded box (Chrome's).
            El::new("AXGroup", "", Rect::new(400, 108, 800, 144), Some(1)),
            El::new("AXTextField", "", Rect::new(418, 114, 780, 138), Some(2)),
            // A search field in the window, a button right above its left part.
            El::new("AXTextField", "AXSearchField", Rect::new(200, 400, 600, 428), Some(0)),
            El::new("AXButton", "", Rect::new(180, 370, 300, 398), Some(0)),
            // A password field and a field too small to stand on.
            El::new("AXTextField", "AXSecureTextField", Rect::new(200, 500, 600, 528), Some(0)),
            El::new("AXTextField", "", Rect::new(200, 600, 260, 622), Some(0)),
        ];
        let spots = field_spots(&els, &WINDOW, 5.0, &app());
        assert_eq!(spots.len(), 2, "{spots:?}");
        // Best first: the search field, its top left of the button cut away.
        assert_eq!((spots[0].y, spots[0].x1, spots[0].x2, spots[0].weight), (400, 300, 596, WEIGHT_SEARCH));
        assert!(spots[0].stand_only);
        // The address field: its box's top.
        assert_eq!((spots[1].y, spots[1].x1, spots[1].x2, spots[1].weight), (108, 404, 796, WEIGHT_FIELD));
        assert_eq!(spots[1].app, "com.apple.Safari");
    }

    #[test]
    fn safaris_address_field_is_the_row_its_buttons_show() {
        // Safari 26: the field's group is as tall as the toolbar; the rounded box
        // shows only through the buttons drawn in it, one of them over the field's left end.
        let window = Rect::new(221, 33, 1512, 912);
        let els = vec![
            El::new("AXWindow", "AXStandardWindow", window, None),
            El::new("AXToolbar", "", Rect::new(221, 33, 1512, 85), Some(0)),
            El::new("AXGroup", "", Rect::new(602, 33, 1132, 85), Some(1)),
            El::new("AXButton", "", Rect::new(606, 45, 636, 74), Some(2)),
            El::new("AXButton", "", Rect::new(628, 44, 652, 74), Some(2)),
            El::new("AXTextField", "", Rect::new(628, 51, 1074, 82), Some(2)),
            El::new("AXButton", "", Rect::new(1080, 46, 1104, 74), Some(2)),
            El::new("AXButton", "", Rect::new(1102, 46, 1126, 75), Some(2)),
            El::new("AXButton", "", Rect::new(1387, 33, 1428, 85), Some(1)),
        ];
        let spots = field_spots(&els, &window, 5.0, &app());
        assert_eq!(spots.len(), 1);
        assert_eq!((spots[0].x1, spots[0].x2, spots[0].y), (610, 1122, 44));
        // A field with a button beside it (nothing drawn over it) keeps its own top.
        let form = vec![
            El::new("AXWindow", "", WINDOW, None),
            El::new("AXGroup", "", Rect::new(150, 380, 900, 460), Some(0)),
            El::new("AXTextField", "", Rect::new(200, 400, 600, 428), Some(1)),
            El::new("AXButton", "", Rect::new(610, 396, 680, 432), Some(1)),
        ];
        let spots = field_spots(&form, &WINDOW, 5.0, &app());
        assert_eq!((spots[0].x1, spots[0].x2, spots[0].y), (204, 596, 400));
    }

    #[test]
    fn a_text_view_shows_what_its_scroll_area_shows() {
        let els = vec![
            El::new("AXWindow", "", WINDOW, None),
            El::new("AXScrollArea", "", Rect::new(100, 180, 1100, 800), Some(0)),
            // As tall as its text, far beyond the window.
            El::new("AXTextArea", "", Rect::new(100, 180, 1085, 3000), Some(1)),
            // A one-line box isn't a document.
            El::new("AXTextArea", "", Rect::new(100, 120, 600, 140), Some(0)),
        ];
        assert_eq!(documents(&els, &WINDOW, 5.0), vec![(2, Rect::new(100, 180, 1085, 800))]);
        // TextEdit scrolled down: its ruler lies over the text's top inside the scroll area (and
        // a scroll bar down its right side changes nothing).
        let mut els = els;
        els[2].rect = Some(Rect::new(100, -400, 1085, 2400));
        els.push(El::new("AXRuler", "", Rect::new(100, 180, 1100, 206), Some(1)));
        els.push(El::new("AXScrollBar", "", Rect::new(1085, 206, 1100, 800), Some(1)));
        assert_eq!(documents(&els, &WINDOW, 5.0), vec![(2, Rect::new(100, 206, 1085, 800))]);
    }
}

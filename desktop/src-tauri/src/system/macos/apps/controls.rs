//! Inside a window: a walk over its elements (breadth first, one call per element for its role,
//! subrole and frame, one more for what the containers it enters hold), and what each of them is
//! for the shared rules (`parts`; the rules are `spots::window_spots`: fields, free edges, the
//! lines by hand), and the text views whose lines are read (`text.rs`).
//!
//! The walk goes on where it stopped (`Walk::go_on`): a turn takes at most 30 ms, all of it at
//! most 150 ms and 1,500 elements, and what an earlier read found stays until it is done. What a
//! container holds that wasn't read is kept free as a whole and never a place (`Read`).
//!
//! It never enters a web area (`AXWebArea`): a browser builds and keeps a page's accessibility
//! tree for any client that reaches into it, which costs it memory and CPU. So a browser is read
//! only through its own window (Safari's and Chrome's toolbar with the address field), apps made
//! of web content (Electron: VS Code, Slack, Discord, Obsidian; Mail's messages) give nothing
//! inside, and nothing is ever switched on in them (`AXEnhancedUserInterface`,
//! `AXManualAccessibility`). Of a table or an outline it reads the frames of the rows that show,
//! of a list those of what shows in it, never what is inside them; a collection of icons (a
//! Finder window's) is kept free as a whole.

use std::collections::VecDeque;
use std::time::{Duration, Instant};

use objc2_application_services::AXError;

use super::super::super::spots::{Covered, Part, Role, ONE_LINE};
use super::super::super::{Rect, DEFAULT_SIZE};
use super::ax::{self, Element, Name};

/// One walk looks at no more elements than this, for no longer at a time and in all.
const WALK_ELEMENTS: usize = 1500;
const WALK_TURN: Duration = Duration::from_millis(30);
const WALK_ALL: Duration = Duration::from_millis(150);
/// The window list and Accessibility may tell a window's frame this differently (rounded).
const SAME_FRAME: i32 = 2;
/// A group no thicker than this with nothing inside is a line drawn between others.
const LINE: i32 = 2;
/// A text area up to this tall is a box to type into (a chat's), not a document. (As tall as a
/// field may be for the shared rules.)
const TEXT_BOX: i32 = 64;

/// How far the walk goes.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Depth {
    /// To where search boxes, address fields and text views are.
    Fields,
    /// Also into what scroll areas scroll, and to the rows of lists.
    All,
}

/// How much of what an element holds was read.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Read {
    /// All of it (or it holds nothing).
    Whole,
    /// Some of it (a page too large to read): never a place, though what was read counts.
    Part,
    /// It wasn't asked, or not all of it before time was up: kept free as a whole.
    Not,
}

/// One element as the walk saw it.
pub(super) struct El {
    pub role: String,
    pub subrole: String,
    /// Its frame (top-left global points), when it has one.
    pub rect: Option<Rect>,
    /// Index of its parent in the walk.
    pub parent: Option<usize>,
    pub read: Read,
    pub id: u64,
    pub element: Option<Element>,
}

impl El {
    /// A made-up element, for the tests.
    #[cfg(test)]
    pub fn new(role: &str, subrole: &str, rect: Rect, parent: Option<usize>) -> El {
        El { role: role.into(), subrole: subrole.into(), rect: Some(rect), parent, read: Read::Whole, id: 0, element: None }
    }
}

/// How a turn of a walk ended.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Turn {
    Done,
    /// There is more to read: another turn.
    More,
    /// Accessibility tells another frame than the window list: a thumbnail of Stage Manager's,
    /// a window that moves. (Whether its size differs, too.)
    Elsewhere { size: bool },
}

pub(super) struct Walk {
    pub els: Vec<El>,
    /// Stopped at `WALK_ELEMENTS` or `WALK_ALL`.
    pub cut_short: bool,
    /// Web areas met and not entered.
    pub web: u32,
    /// The window's frame when it began, the one its app has for it (`AppWindow::own`), and how far it goes.
    pub at: Rect,
    own: Rect,
    pub depth: Depth,
    pub cost: super::Cost,
    queue: VecDeque<(Element, Option<usize>)>,
    spent: Duration,
}

/// What the walk asks an element for to see what it holds, if anything (`within`: its parent's
/// role). Never a web area (a page), nor what a row or a list's item holds. `Depth::Fields`: only
/// containers where fields and text views live, and nothing a scroll area scrolls but a layout
/// area (a page of Pages): its text view is its own child, and the rest is content.
fn holds(role: &str, subrole: &str, within: &str, depth: Depth) -> Option<Name> {
    let container = matches!(role, "AXWindow" | "AXSheet" | "AXDrawer" | "AXGroup" | "AXToolbar" | "AXSplitGroup" | "AXScrollArea" | "AXTabGroup" | "AXLayoutArea");
    match depth {
        Depth::Fields if within == "AXScrollArea" => (role == "AXLayoutArea").then_some(Name::Children),
        Depth::Fields => container.then_some(Name::Children),
        Depth::All => match role {
            _ if within == "AXList" => None,
            "AXTable" | "AXOutline" => Some(Name::VisibleRows),
            "AXList" if matches!(subrole, "AXCollectionList" | "AXSectionList") => None,
            "AXList" => Some(Name::VisibleChildren),
            "AXBrowser" | "AXRadioGroup" | "AXGrid" | "AXOpaqueProviderGroup" | "AXUnknown" => Some(Name::Children),
            _ => container.then_some(Name::Children),
        },
    }
}

impl Walk {
    /// `own`: the frame Accessibility has for the window; other than `bounds` for one in parts, whose elements lie in all of `bounds`.
    pub fn new(window: &Element, bounds: Rect, own: Rect, depth: Depth) -> Walk {
        let queue = VecDeque::from([(window.clone(), None)]);
        Walk { els: Vec::new(), cut_short: false, web: 0, at: bounds, own, depth, cost: Default::default(), queue, spent: Duration::ZERO }
    }

    /// A walk that has met these elements and is over with its next turn, for the tests. `unread`: its time was up before it asked for something that this one holds.
    #[cfg(test)]
    pub fn over(els: Vec<El>, bounds: Rect, depth: Depth, unread: Option<usize>) -> Walk {
        let mut walk = Walk::new(&ax::some_element(i32::MAX as u32), bounds, bounds, depth);
        let left = walk.queue.pop_front().map(|(element, _)| element);
        walk.queue.extend(left.zip(unread).map(|(element, holder)| (element, Some(holder))));
        (walk.els, walk.spent) = (els, WALK_ALL);
        walk
    }

    /// Walks on for a turn, breadth first (a toolbar's fields come early). What doesn't show in
    /// the window or in a scroll area around it is kept but not entered. A failed call on the
    /// window itself, or an app that stops answering, ends it with the error.
    pub fn go_on(&mut self) -> Result<Turn, AXError> {
        let started = Instant::now();
        loop {
            let took = started.elapsed();
            if self.queue.is_empty() || self.els.len() >= WALK_ELEMENTS || self.spent + took >= WALK_ALL {
                self.end();
                return Ok(Turn::Done);
            }
            if took >= WALK_TURN {
                self.spent += took;
                return Ok(Turn::More);
            }
            if let Some(turn) = self.one()? {
                return Ok(turn);
            }
        }
    }

    /// The next element.
    fn one(&mut self) -> Result<Option<Turn>, AXError> {
        let Some((el, parent)) = self.queue.pop_front() else { return Ok(None) };
        let v = match ax::attrs(&el, &[Name::Role, Name::Subrole, Name::Position, Name::Size]) {
            Ok(v) => v,
            Err(e) if parent.is_none() || ax::timed_out(e) => return Err(e),
            Err(_) => return Ok(None), // gone meanwhile
        };
        let (role, subrole) = (ax::string(v[0].as_deref()), ax::string(v[1].as_deref()));
        let (rect, shows) = match self.placed(ax::frame(v[2].as_deref(), v[3].as_deref()), parent) {
            Ok(placed) => placed,
            Err(turn) => return Ok(Some(turn)),
        };
        self.web += u32::from(role == "AXWebArea");
        let within = parent.map_or("", |p| self.els[p].role.as_str());
        let (me, mut read) = (self.els.len(), Read::Not);
        if let Some(name) = holds(&role, &subrole, within, self.depth).filter(|_| shows) {
            match ax::attr(&el, name) {
                Ok(kids) => {
                    read = Read::Whole;
                    self.queue.extend(ax::elements(Some(&kids)).into_iter().map(|k| (k, Some(me))));
                }
                Err(e) if ax::timed_out(e) => return Err(e),
                Err(AXError::NoValue) => read = Read::Whole, // it holds nothing
                Err(_) => {}
            }
        }
        self.els.push(El { id: ax::hash(&el), role, subrole, rect, parent, read, element: Some(el) });
        Ok(None)
    }

    /// The frame an element counts with, of the one its app tells, and whether something of it shows (then it is asked what it holds). The window
    /// itself has to be where the window list has it, by the frame that its app knows; it counts with all of its parts, or what
    /// lies in the others (tabs, a toolbar) wouldn't show. An error: how the turn ends when it is somewhere else.
    pub fn placed(&self, told: Option<Rect>, parent: Option<usize>) -> Result<(Option<Rect>, bool), Turn> {
        let mut rect = told;
        if let (None, Some(r)) = (parent, told) {
            if let Some(size) = elsewhere(&r, &self.own) {
                return Err(Turn::Elsewhere { size });
            }
            if self.own != self.at {
                rect = Some(self.at);
            }
        }
        let shows = rect.is_none_or(|r| r.is_empty() || view(&self.els, parent, &self.at).is_some_and(|v| v.intersect(&r).is_some()));
        Ok((rect, shows))
    }

    /// Whoever still has something in the queue wasn't read.
    fn end(&mut self) {
        self.cut_short = !self.queue.is_empty();
        for (_, parent) in std::mem::take(&mut self.queue) {
            if let Some(p) = parent {
                self.els[p].read = Read::Not;
            }
        }
    }
}

/// Whether two frames of one window differ, and then whether their sizes do.
fn elsewhere(a: &Rect, b: &Rect) -> Option<bool> {
    let differ = |p: i32, q: i32| (p - q).abs() > SAME_FRAME;
    let size = differ(a.width(), b.width()) || differ(a.height(), b.height());
    (size || differ(a.left, b.left) || differ(a.top, b.top)).then_some(size)
}

/// What of the window shows inside an element: what all the scroll areas around leave of it (and
/// the element itself, when it is one). None: nothing.
pub(super) fn view(els: &[El], inside: Option<usize>, window: &Rect) -> Option<Rect> {
    let (mut shown, mut at) = (*window, inside);
    while let Some(k) = at {
        if let ("AXScrollArea", Some(r)) = (els[k].role.as_str(), els[k].rect) {
            shown = shown.intersect(&r)?;
        }
        at = els[k].parent;
    }
    Some(shown)
}

/// The elements that lead to element `i`: the window first, each of them held by the one before, `i` itself last.
pub(super) fn way_to(els: &[El], i: usize) -> Vec<Element> {
    let mut way: Vec<Element> = std::iter::successors(Some(i), |&k| els[k].parent).filter_map(|k| els[k].element.clone()).collect();
    way.reverse();
    way
}

/// Whether one of the elements that hold element `i` is like that.
fn within(els: &[El], i: usize, like: impl Fn(&El) -> bool) -> bool {
    let mut at = els[i].parent;
    while let Some(k) = at {
        if like(&els[k]) {
            return true;
        }
        at = els[k].parent;
    }
    false
}

/// What the elements of a window are for the shared rules, one part for each, in their order:
/// cut to what shows of them, and hidden when that is nothing.
pub(super) fn parts(els: &[El], window: &Rect) -> Vec<Part> {
    let mut holds = vec![false; els.len()];
    let mut pictured = vec![false; els.len()];
    for e in els {
        if let Some(p) = e.parent {
            holds[p] = true;
            pictured[p] |= matches!(e.role.as_str(), "AXImage" | "AXHeading");
        }
    }
    // (Between two parts of a window a splitter is a gap to take hold of; in a page it is a line, as a thin group is.)
    let page = els.first().is_some_and(|e| e.role == "AXWebArea");
    els.iter()
        .enumerate()
        .map(|(i, e)| {
            let shown = e.rect.filter(|r| !r.is_empty()).and_then(|r| view(els, e.parent, window)?.intersect(&r));
            let role = role(els, i, holds[i], pictured[i]);
            // A line between two others, or a scroll bar beside them: nothing people look at.
            let thin = !holds[i] && e.rect.is_some_and(|r| r.height() <= LINE || r.width() <= LINE);
            let between = (e.role == "AXSplitter" && !page) || matches!(e.role.as_str(), "AXScrollBar" | "AXValueIndicator" | "AXGrowArea" | "AXMatte") || (e.role == "AXGroup" && thin && !page);
            Part {
                role,
                rect: shown.unwrap_or_default(),
                clipped: shown.zip(e.rect).map_or([false; 2], |(v, r)| [v.top != r.top, v.bottom != r.bottom]),
                parent: e.parent,
                hidden: shown.is_none() || between || within(els, i, |p| p.read == Read::Not),
                password: e.subrole == "AXSecureTextField",
                search: e.subrole == "AXSearchField",
                text: role == Role::Document,
                id: e.id,
                page: false,
                covered: Covered::default(),
            }
        })
        .collect()
}

/// What an element is for the shared rules (`pictured`: a picture or a heading is right inside).
fn role(els: &[El], i: usize, holds: bool, pictured: bool) -> Role {
    let e = &els[i];
    let parent = e.parent.map_or("", |p| els[p].role.as_str());
    let container = if e.read == Read::Whole { Role::Container } else { Role::Other };
    match e.role.as_str() {
        // What a list shows, and what a row holds (a name in a Finder list can be edited like a field).
        _ if parent == "AXList" => Role::Item,
        "AXTextField" | "AXComboBox" | "AXTextArea" if within(els, i, |p| matches!(p.role.as_str(), "AXRow" | "AXCell")) => Role::Label,
        "AXTextField" | "AXComboBox" => Role::Field,
        // A page's text box as low as one line of words is that line; the box around it (a chat's) the page doesn't tell of.
        "AXTextArea" if els[0].role == "AXWebArea" && e.rect.is_some_and(|r| r.height() < ONE_LINE) => Role::Label,
        "AXTextArea" if e.rect.is_some_and(|r| r.height() <= TEXT_BOX) => Role::Field,
        "AXTextArea" => Role::Document,
        // A page that is read (`page.rs`); in a window's own walk it never is.
        "AXWebArea" if e.parent.is_none() => Role::Document,
        "AXWebArea" => container,
        "AXButton" | "AXPopUpButton" | "AXMenuButton" => Role::Button,
        // A card people click: a picture and what it says in one link.
        "AXLink" if pictured => container,
        "AXCheckBox" | "AXRadioButton" | "AXLink" | "AXDisclosureTriangle" | "AXIncrementor" | "AXColorWell" | "AXLevelIndicator" | "AXMenuItem" => Role::Control,
        "AXSlider" | "AXProgressIndicator" => Role::Track,
        "AXImage" => Role::Image,
        // The rows of a page's table, and its cells (a window's are kept free as they are).
        "AXRow" | "AXCell" if els[0].role == "AXWebArea" => Role::Item,
        "AXStaticText" | "AXHeading" | "AXRow" | "AXCell" | "AXDateField" | "AXTimeField" => Role::Label,
        "AXToolbar" if e.read == Read::Whole => Role::Bar,
        "AXSplitter" => Role::Line,
        "AXUnknown" if !holds => Role::Other,
        "AXGroup" | "AXScrollArea" | "AXSplitGroup" | "AXTabGroup" | "AXLayoutArea" | "AXSheet" | "AXDrawer" | "AXTable" | "AXOutline" | "AXList" | "AXBrowser"
        | "AXRadioGroup" | "AXGrid" | "AXOpaqueProviderGroup" | "AXUnknown" => container,
        _ => Role::Other,
    }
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
    use super::super::super::super::spots::{window_spots, Find, Measure, WEIGHT_FIELD, WEIGHT_SEARCH};
    use super::super::super::super::Spot;
    use super::*;

    const WINDOW: Rect = Rect::new(100, 100, 1100, 800);

    fn spots(els: &[El], window: &Rect, find: Find) -> Vec<Spot> {
        window_spots(&parts(els, window), window, Measure { unit: 1.0, size: 5.0 }, ("com.example.app", "App"), find)
    }

    fn field_spots(els: &[El], window: &Rect) -> Vec<Spot> {
        spots(els, window, Find { fields: true, edges: false, by_hand: false })
    }

    #[test]
    fn the_walk_never_enters_a_page_a_row_or_a_field() {
        for depth in [Depth::Fields, Depth::All] {
            for role in ["AXWindow", "AXGroup", "AXToolbar", "AXSplitGroup", "AXScrollArea", "AXTabGroup", "AXSheet"] {
                assert_eq!(holds(role, "", "AXWindow", depth), Some(Name::Children), "{role}");
            }
            for role in ["AXWebArea", "AXRow", "AXCell", "AXColumn", "AXTextField", "AXTextArea", "AXComboBox", "AXButton", "AXScrollBar", ""] {
                assert_eq!(holds(role, "", "AXGroup", depth), None, "{role}");
            }
            assert_eq!(holds("AXWebArea", "", "AXScrollArea", depth), None);
        }
        // For fields only: no list, and of what a scroll area scrolls only Pages' layout.
        for role in ["AXList", "AXTable", "AXOutline", "AXBrowser"] {
            assert_eq!(holds(role, "", "AXGroup", Depth::Fields), None, "{role}");
        }
        assert_eq!(holds("AXGroup", "", "AXScrollArea", Depth::Fields), None);
        assert_eq!(holds("AXLayoutArea", "", "AXScrollArea", Depth::Fields), Some(Name::Children));
        // For everything: what is scrolled, the rows that show, never what they hold, never a Finder window's icons.
        assert_eq!(holds("AXGroup", "", "AXScrollArea", Depth::All), Some(Name::Children));
        assert_eq!((holds("AXTable", "", "AXScrollArea", Depth::All), holds("AXList", "", "AXGroup", Depth::All)), (Some(Name::VisibleRows), Some(Name::VisibleChildren)));
        assert_eq!((holds("AXList", "AXCollectionList", "AXScrollArea", Depth::All), holds("AXGroup", "", "AXList", Depth::All)), (None, None));
    }

    #[test]
    fn a_frame_unlike_the_window_lists_is_somewhere_else() {
        let at = Rect::new(100, 100, 900, 700);
        assert_eq!((elsewhere(&at, &at), elsewhere(&Rect::new(101, 98, 902, 700), &at)), (None, None));
        assert_eq!(elsewhere(&Rect::new(140, 100, 940, 700), &at), Some(false), "it moves");
        assert_eq!(elsewhere(&Rect::new(100, 100, 260, 220), &at), Some(true), "a thumbnail");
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
        let spots = field_spots(&els, &WINDOW);
        assert_eq!(spots.len(), 2, "{spots:?}");
        // Best first: the search field, its top left of the button cut away.
        assert_eq!((spots[0].y, spots[0].x1, spots[0].x2, spots[0].weight), (400, 300, 596, WEIGHT_SEARCH));
        assert!(spots[0].stand_only);
        // The address field: its box's top.
        assert_eq!((spots[1].y, spots[1].x1, spots[1].x2, spots[1].weight), (108, 404, 796, WEIGHT_FIELD));

        let sum = WINDOW.left + WINDOW.right;
        let mut mirrored = els;
        for el in &mut mirrored {
            el.rect = el.rect.map(|r| Rect::new(sum - r.right, r.top, sum - r.left, r.bottom));
        }
        let other = field_spots(&mirrored, &WINDOW);
        assert_eq!(other.len(), spots.len());
        for (left, right) in other.iter().zip(&spots) {
            assert_eq!((left.y, left.x1, left.x2, left.weight, left.stand_only),
                (right.y, sum - right.x2, sum - right.x1, right.weight, right.stand_only));
        }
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
        let spots = field_spots(&els, &window);
        assert_eq!(spots.len(), 1);
        assert_eq!((spots[0].x1, spots[0].x2, spots[0].y), (610, 1122, 44));
        // A field with a button beside it (nothing drawn over it) keeps its own top.
        let form = vec![
            El::new("AXWindow", "", WINDOW, None),
            El::new("AXGroup", "", Rect::new(150, 380, 900, 460), Some(0)),
            El::new("AXTextField", "", Rect::new(200, 400, 600, 428), Some(1)),
            El::new("AXButton", "", Rect::new(610, 396, 680, 432), Some(1)),
        ];
        let spots = field_spots(&form, &WINDOW);
        assert_eq!((spots[0].x1, spots[0].x2, spots[0].y), (204, 596, 400));
    }

    #[test]
    fn a_scroll_area_cannot_make_a_new_field_top() {
        let els = vec![
            El::new("AXWindow", "", WINDOW, None),
            El::new("AXScrollArea", "", Rect::new(200, 200, 900, 700), Some(0)),
            El::new("AXTextField", "", Rect::new(300, 180, 700, 220), Some(1)),
        ];
        assert_eq!(parts(&els, &WINDOW)[2].clipped, [true, false]);
        assert!(field_spots(&els, &WINDOW).is_empty());
    }

    #[test]
    fn what_scroll_areas_cut_off_is_hidden() {
        let els = vec![
            El::new("AXWindow", "", WINDOW, None),
            El::new("AXScrollArea", "", Rect::new(300, 200, 1100, 700), Some(0)),
            El::new("AXGroup", "", Rect::new(300, -400, 1100, 2000), Some(1)),
            // One picture half scrolled away, one all of it, one in a small area of its own that scrolls sideways.
            El::new("AXImage", "", Rect::new(320, 100, 620, 400), Some(2)),
            El::new("AXImage", "", Rect::new(320, 720, 620, 900), Some(2)),
            El::new("AXScrollArea", "", Rect::new(320, 450, 720, 600), Some(2)),
            El::new("AXImage", "", Rect::new(600, 450, 900, 600), Some(5)),
            El::new("AXImage", "", Rect::new(740, 450, 1000, 600), Some(5)),
            // The area's scroll bar.
            El::new("AXScrollBar", "", Rect::new(1085, 200, 1100, 700), Some(1)),
        ];
        let parts = parts(&els, &WINDOW);
        let shown: Vec<_> = parts.iter().map(|p| (!p.hidden).then_some(p.rect)).collect();
        assert_eq!(shown[2], Some(Rect::new(300, 200, 1100, 700)));
        assert_eq!((shown[3], shown[4]), (Some(Rect::new(320, 200, 620, 400)), None));
        assert_eq!((shown[6], shown[7], shown[8]), (Some(Rect::new(600, 450, 720, 600)), None, None));
    }

    #[test]
    fn what_was_not_read_is_kept_free_and_never_a_place() {
        let picture = |read| {
            let mut els = vec![
                El::new("AXWindow", "", WINDOW, None),
                El::new("AXGroup", "", Rect::new(200, 300, 900, 600), Some(0)),
                El::new("AXButton", "", Rect::new(220, 320, 320, 350), Some(1)),
            ];
            els[1].read = read;
            (parts(&els, &WINDOW)[1].role, spots(&els, &WINDOW, Find { fields: true, edges: true, by_hand: true }).len())
        };
        assert_eq!(picture(Read::Whole).0, Role::Container);
        assert!(picture(Read::Whole).1 > 0);
        assert_eq!(picture(Read::Not), (Role::Other, 0));
        // What stands on a line below it would cover it, whatever it holds.
        let mut els = vec![
            El::new("AXWindow", "", WINDOW, None),
            El::new("AXGroup", "", Rect::new(200, 300, 900, 600), Some(0)),
            El::new("AXImage", "", Rect::new(200, 600, 900, 700), Some(0)),
        ];
        els[1].read = Read::Not;
        assert!(spots(&els, &WINDOW, Find { fields: true, edges: true, by_hand: false }).is_empty());
    }

    #[test]
    fn what_each_element_is() {
        let r = Rect::new(200, 300, 600, 330);
        let of = |role: &str, subrole: &str, holder: &str| {
            let els = vec![El::new("AXWindow", "", WINDOW, None), El::new(holder, "", Rect::new(200, 200, 700, 700), Some(0)), El::new(role, subrole, r, Some(1))];
            let p = parts(&els, &WINDOW).pop().unwrap();
            (p.role, p.hidden)
        };
        assert_eq!(of("AXSlider", "", "AXGroup"), (Role::Track, false));
        assert_eq!(of("AXProgressIndicator", "", "AXGroup"), (Role::Track, false));
        assert_eq!(of("AXTextField", "AXSearchField", "AXGroup"), (Role::Field, false));
        // A name in a list or a table that can be edited; a chat's box; a row; a list's items.
        assert_eq!((of("AXTextField", "", "AXCell"), of("AXTextArea", "", "AXGroup")), ((Role::Label, false), (Role::Field, false)));
        assert_eq!((of("AXRow", "", "AXTable"), of("AXGroup", "", "AXList")), ((Role::Label, false), (Role::Item, false)));
        // Lines between things, and scroll bars, aren't there.
        assert!(of("AXSplitter", "", "AXSplitGroup").1 && of("AXScrollBar", "", "AXScrollArea").1);
        let line = vec![El::new("AXWindow", "", WINDOW, None), El::new("AXGroup", "", Rect::new(200, 299, 600, 300), Some(0))];
        assert!(parts(&line, &WINDOW)[1].hidden);
        // A link that is a card (a picture, a title and more), and one that is a word.
        assert_eq!(of("AXLink", "", "AXGroup"), (Role::Control, false));
        let card = vec![
            El::new("AXWindow", "", WINDOW, None),
            El::new("AXLink", "", Rect::new(200, 300, 400, 500), Some(0)),
            El::new("AXImage", "", Rect::new(200, 300, 400, 420), Some(1)),
        ];
        assert_eq!(parts(&card, &WINDOW)[1].role, Role::Container);
    }

    #[test]
    fn in_a_page_rows_and_cells_hold_things_a_splitter_or_a_thin_group_is_a_line_and_a_low_text_box_only_words() {
        let of = |outer: &str, role: &str, rect: Rect| {
            let els = vec![El::new(outer, "", WINDOW, None), El::new("AXTable", "", Rect::new(200, 200, 700, 700), Some(0)), El::new(role, "", rect, Some(1))];
            let p = parts(&els, &WINDOW).pop().unwrap();
            (p.role, p.hidden)
        };
        let (row, thin) = (Rect::new(200, 300, 600, 340), Rect::new(200, 300, 600, 301));
        assert_eq!((of("AXWebArea", "AXRow", row), of("AXWindow", "AXRow", row)), ((Role::Item, false), (Role::Label, false)));
        assert_eq!((of("AXWebArea", "AXCell", row), of("AXWindow", "AXCell", row)), ((Role::Item, false), (Role::Label, false)));
        assert_eq!((of("AXWebArea", "AXSplitter", thin), of("AXWindow", "AXSplitter", thin).1), ((Role::Line, false), true));
        assert_eq!((of("AXWebArea", "AXGroup", thin).1, of("AXWindow", "AXGroup", thin).1), (false, true));
        // A chat's box: the line of words alone, and one with room around it.
        let high = |h: i32| Rect::new(200, 300, 600, 300 + h);
        assert_eq!([24, 31, 32, 40].map(|h| of("AXWebArea", "AXTextArea", high(h)).0), [Role::Label, Role::Label, Role::Field, Role::Field]);
        assert_eq!(of("AXWindow", "AXTextArea", high(24)).0, Role::Field);
    }

    #[test]
    fn whoever_holds_what_a_walk_did_not_get_to_was_not_read() {
        let app = ax::some_element(1);
        let mut walk = Walk::new(&app, WINDOW, WINDOW, Depth::All);
        walk.queue = VecDeque::from([(app.clone(), Some(2)), (app, Some(2))]);
        walk.els = [("AXWindow", None), ("AXGroup", Some(0)), ("AXList", Some(0))].map(|(role, parent)| El::new(role, "", WINDOW, parent)).into();
        walk.end();
        assert_eq!((walk.cut_short, walk.els.iter().map(|e| e.read).collect::<Vec<_>>()), (true, vec![Read::Whole, Read::Whole, Read::Not]));
    }

    /// A music app: a list at the left, a picture, the bar with the player at the bottom.
    #[test]
    fn a_music_app_and_what_lies_under_a_splitter() {
        let mut els = vec![
            El::new("AXWindow", "", WINDOW, None),
            El::new("AXSplitGroup", "", Rect::new(100, 152, 1100, 720), Some(0)),
            El::new("AXScrollArea", "", Rect::new(100, 152, 300, 720), Some(1)),
            El::new("AXOutline", "", Rect::new(100, 152, 300, 1400), Some(2)),
            El::new("AXImage", "", Rect::new(400, 300, 640, 540), Some(1)),
            El::new("AXSplitter", "", Rect::new(100, 719, 1100, 720), Some(0)),
            El::new("AXGroup", "", Rect::new(100, 720, 1100, 800), Some(0)),
            El::new("AXSlider", "", Rect::new(400, 768, 800, 786), Some(6)),
            El::new("AXButton", "", Rect::new(580, 730, 620, 760), Some(6)),
        ];
        els.extend((0..20).map(|k| El::new("AXRow", "", Rect::new(100, 152 + 28 * k, 300, 180 + 28 * k), Some(3))));
        for (k, e) in els.iter_mut().enumerate() {
            e.id = k as u64;
        }
        let found = spots(&els, &WINDOW, Find { fields: true, edges: true, by_hand: true });
        let at = |id: &str| found.iter().find(|s| s.id == format!("edge{id}")).map(|s| (s.y, s.by_hand));
        // The picture is free, and the slider's track right of the button; the bar is by hand (the list reaches down to it).
        assert_eq!((at("4"), at("6+0"), at("7+216")), (Some((300, false)), Some((720, true)), Some((774, false))));
        // The list is a line of its own; its rows are none, and the splitter isn't one.
        assert!(found.iter().all(|s| s.y != 719 && s.y != 180), "{found:?}");
        assert!(found.iter().any(|s| s.y == 152 && s.x1 < 300 && s.by_hand));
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

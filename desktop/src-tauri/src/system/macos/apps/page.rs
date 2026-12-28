//! A web page inside a window of a Mac app, read only while it is on (`SpotRules::page_on`)
//! and its window is in front (`spots::page_step` decides when; `mod.rs` drives it): the visible
//! part of WebKit's pages, in Safari and in every app that shows some of the web (a mail). What is
//! asked is what the walk asks (roles, subroles, frames), and whose child each element is. Chromium
//! tells of its pages only once it was asked to (`Asking`).
//!
//! One call gives the elements on screen, in the page's order (`ax::on_screen`); one more for each
//! of them, at most `ELEMENTS` (the first ones and the `LAST`) and for at most `TIME`. The web area's own
//! frame is that of the whole page, however far it is scrolled: what shows is what the scroll area
//! around it shows. WebKit says nothing when a page scrolls, so a few of its elements are looked at
//! again and again (`Watched`).

use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::time::{Duration, Instant};

use objc2_application_services::AXError;

#[cfg(test)]
use super::super::super::covered::said;
use super::super::super::covered::Answer;
use super::super::super::spots::{backoff, Part, Role};
use super::super::super::{Engine, Rect};
use super::ax::{self, Application, Element, Name};
use super::controls::{view, El, Read};

/// Elements one read takes in, at most, and the time it may take; the rest is left unread.
pub(super) const ELEMENTS: usize = 900;
/// So many of them are the page's last ones: a bar along its bottom (a player's) comes after everything else.
pub(super) const LAST: usize = 60;
/// More on screen than this aren't even counted.
const MOST: usize = 1500;
const TIME: Duration = Duration::from_millis(200);
/// What an element moved by at least when its page scrolled (not a rounding).
const MOVED: i32 = 2;
/// So many elements of a page are looked at to notice that.
const WATCHED: usize = 3;

/// Where a window shows the web.
#[derive(Clone)]
pub(super) struct Area {
    pub element: Element,
    pub id: u64,
    /// Its place among the window's elements.
    pub index: usize,
    /// The part of the window it shows in.
    pub view: Rect,
}

/// The largest web area that shows in a window, if any.
pub(super) fn area(els: &[El], window: &Rect) -> Option<Area> {
    let largest = shows(els, window).into_iter().max_by_key(|(_, r)| r.width() as i64 * r.height() as i64)?;
    let e = &els[largest.0];
    Some(Area { element: e.element.clone()?, id: e.id, index: largest.0, view: largest.1 })
}

/// Every web area met in a window, with what shows of it: its scroll area's frame (its own only
/// where none is around it), below a toolbar that lies over its top.
fn shows(els: &[El], window: &Rect) -> Vec<(usize, Rect)> {
    let bars: Vec<Rect> = els.iter().filter(|e| e.role == "AXToolbar").filter_map(|e| e.rect).collect();
    let of = |i: usize| {
        let mut shown = view(els, els[i].parent, window)?;
        if shown == *window {
            shown = shown.intersect(&els[i].rect?)?;
        }
        for bar in &bars {
            if bar.top <= shown.top && bar.intersect(&shown).is_some() {
                shown.top = bar.bottom.min(shown.bottom);
            }
        }
        (!shown.is_empty()).then_some((i, shown))
    };
    (0..els.len()).filter(|&i| els[i].role == "AXWebArea").filter_map(of).collect()
}

/// The page's elements on screen, the page itself first (its frame is `view`), parents before what
/// they hold. Only the page: nothing shows in it yet. An error when it is gone, or the app doesn't
/// answer.
pub(super) fn read(area: &Element, view: Rect) -> Result<Vec<El>, AXError> {
    let started = Instant::now();
    let found = ax::on_screen(area, MOST)?;
    let left_out = left_out(found.len());
    let mut els = vec![El { role: "AXWebArea".into(), subrole: String::new(), rect: Some(view), parent: None, read: Read::Whole, id: ax::hash(area), element: Some(area.clone()) }];
    let mut at: HashMap<u64, usize> = HashMap::from([(els[0].id, 0)]);
    for (k, el) in found.into_iter().enumerate() {
        let late = started.elapsed() > TIME;
        if late || k == left_out.start && !left_out.is_empty() {
            cut(&mut els);
        }
        if late {
            break;
        }
        if left_out.contains(&k) {
            continue;
        }
        let v = match ax::attrs(&el, &[Name::Role, Name::Subrole, Name::Position, Name::Size, Name::Parent]) {
            Ok(v) => v,
            Err(e) if ax::timed_out(e) => return Err(e),
            Err(_) => continue, // gone meanwhile
        };
        let id = ax::hash(&el);
        if at.contains_key(&id) {
            continue;
        }
        // One whose parent isn't on screen, or not one of the elements, hangs from the page.
        let parent = v[4].as_deref().and_then(ax::element).and_then(|p| at.get(&ax::hash(&p)).copied()).unwrap_or(0);
        at.insert(id, els.len());
        els.push(El {
            role: ax::string(v[0].as_deref()),
            subrole: ax::string(v[1].as_deref()),
            rect: ax::frame(v[2].as_deref(), v[3].as_deref()),
            parent: Some(parent),
            read: Read::Whole,
            id,
            element: Some(el),
        });
    }
    Ok(els)
}

/// Of so many elements on screen, those that aren't read.
fn left_out(found: usize) -> std::ops::Range<usize> {
    if found <= ELEMENTS { found..found } else { ELEMENTS - LAST..found - LAST }
}

/// So far up from what lies at a point its holders are asked for, until one of them was read.
const UP: usize = 12;

/// What the app says is at a point: which of the page's elements (`known`: their ids and which of the `parts` they are)
/// it is or lies in, and its frame. None: nothing that was read. One call, and one more for each element that wasn't.
///
/// Of an SVG picture WebKit doesn't say that it is there: it goes on to what is in the picture. Safari knows nothing of that and
/// says what holds the whole page, its scroll area; at anything else on a page it never does (`svg`). Other apps' views tell of
/// the document inside the picture, which nothing holds (`picture`). `photos`: the pictures that were at a point themselves, so
/// they are none of these; new ones are added.
pub(super) fn at(app: &Application, known: &HashMap<u64, usize>, parts: &[Part], photos: &mut HashSet<u64>, x: i32, y: i32) -> Result<Option<Answer>, AXError> {
    let Some(mut el) = app.at(x, y)? else { return Ok(None) };
    let (mut its, mut document) = (None, None);
    #[cfg(test)]
    said::passed(None);
    for _ in 0..UP {
        if let Some(&part) = known.get(&ax::hash(&el)) {
            if its.is_none() && parts[part].role == Role::Image {
                photos.insert(parts[part].id);
            }
            return Ok(Some(its.map_or(Answer::of(parts, part), |rect| Answer { part, rect, named: false })));
        }
        let v = match ax::attrs(&el, &[Name::Position, Name::Size, Name::Parent, Name::Role]) {
            Ok(v) => v,
            Err(e) if ax::timed_out(e) => return Err(e),
            Err(_) => return Ok(None), // gone meanwhile
        };
        let own = ax::frame(v[0].as_deref(), v[1].as_deref());
        #[cfg(test)]
        said::passed(Some(format!("{} {own:?}", ax::string(v[3].as_deref()))));
        let role = ax::string(v[3].as_deref());
        if its.is_none() && role == "AXScrollArea" && own.zip(parts.first()).is_some_and(|(r, page)| r.contains(&page.rect)) {
            return Ok(Some(svg(parts, photos, x, y)));
        }
        if role == "AXWebArea" {
            document = own;
        }
        let Some(rect) = its.or(own) else { return Ok(None) };
        its = Some(rect);
        let Some(holder) = v[2].as_deref().and_then(ax::element) else {
            return Ok(document.and_then(|d| picture(parts, photos, x, y, Some(&d))).map(|part| Answer::of(parts, part)));
        };
        el = holder;
    }
    Ok(None)
}

/// What is at a point where an SVG picture is that the app says nothing else about: the last one there, or if the page tells of
/// none, something in the page that it doesn't tell of.
fn svg(parts: &[Part], photos: &HashSet<u64>, x: i32, y: i32) -> Answer {
    Answer::of(parts, picture(parts, photos, x, y, None).unwrap_or(0))
}

/// The SVG picture of the page that is at a point: the last one there. `document`: the frame of the document in it, as far as
/// the app tells, which is right in its size but not in its place; then the last one of that size (where it reaches the edge of
/// what shows of the page, as much of it as shows). None: a picture the page doesn't tell of (one without a description), or
/// one whose document has another size (cropped, with room around it, or the same file is elsewhere in the page in another size).
fn picture(parts: &[Part], photos: &HashSet<u64>, x: i32, y: i32, document: Option<&Rect>) -> Option<usize> {
    let page = parts.first()?.rect;
    let there = |r: &Rect| r.left <= x && x < r.right && r.top <= y && y < r.bottom;
    let same = |shown: i32, whole: i32, cut: bool| (shown - whole).abs() < MOVED || (cut && shown < whole);
    let of = |r: &Rect| {
        document.is_none_or(|d| same(r.width(), d.width(), r.left <= page.left || r.right >= page.right) && same(r.height(), d.height(), r.top <= page.top || r.bottom >= page.bottom))
    };
    parts.iter().rposition(|p| p.shown() && p.role == Role::Image && !photos.contains(&p.id) && there(&p.rect) && of(&p.rect))
}

/// The read stopped in the middle: what holds the last element may hold more.
fn cut(els: &mut [El]) {
    let mut at = els.last().and_then(|e| e.parent);
    while let Some(k) = at {
        els[k].read = Read::Part;
        at = els[k].parent;
    }
}

/// An element of a page and where it was, to notice when the page scrolls or changes.
pub(super) struct Watched {
    pub element: Element,
    pub at: Rect,
}

/// What a glance at one or more of them said, the more telling one last.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub(super) enum Glance {
    Still,
    /// It is gone or has another size: something else is on the page.
    Changed,
    Moved,
}

/// Those to look at: prefer an occupied edge, then one from each
/// third of them (in the page's order), the closest to the middle of what shows. (A list at the side
/// or a bar often stays while the rest of the page scrolls, however many elements it has.) One of them is a picture where
/// there are any, no more: those down the side of a chat stay as well.
pub(super) fn to_watch(els: &[El], bodies: &[Rect]) -> Vec<Watched> {
    let Some(page) = els.first().and_then(|e| e.rect) else { return Vec::new() };
    let whole = |r: &Rect| !r.is_empty() && page.contains(r) && r.height() * 2 < page.height();
    let from_middle = |r: &Rect| (r.left + r.right - page.left - page.right).abs() + (r.top + r.bottom - page.top - page.bottom).abs();
    let occupied = |r: &Rect| bodies.iter().any(|b| b.left < r.right && b.right > r.left &&
        ((b.bottom - r.top).abs() <= MOVED || (b.bottom - r.bottom).abs() <= MOVED));
    // A tall or cropped element can take the place of a fixed header.
    // Keep the number of calls of the original sample of whole elements.
    let mut count = 0usize;
    let candidates: Vec<(&El, Rect)> = els[1..].iter().filter_map(|e| {
        let r = e.rect?;
        if whole(&r) {
            count += 1;
        } else if (e.role != "AXImage" && !occupied(&r)) || page.intersect(&r).is_none() {
            return None;
        }
        Some((e, r))
    }).collect();
    let slots = count.div_ceil(count.div_ceil(WATCHED).max(1));
    if slots == 0 { return Vec::new(); }
    let thirds = candidates.chunks(candidates.len().div_ceil(slots));
    let mut pictured = false;
    let chosen = thirds.filter_map(|third| {
        let best = third.iter().min_by_key(|(e, r)| (!occupied(r), !pictured && e.role != "AXImage", from_middle(r)));
        pictured |= best.is_some_and(|(e, _)| e.role == "AXImage");
        best
    });
    chosen.filter_map(|(e, at)| Some(Watched { element: e.element.clone()?, at: *at })).collect()
}

/// A look at all of them, one call each.
pub(super) fn glance(watched: &mut [Watched]) -> Result<Glance, AXError> {
    watched.iter_mut().try_fold(Glance::Still, |most, w| Ok(most.max(w.glance()?)))
}

impl Watched {
    /// One call.
    fn glance(&mut self) -> Result<Glance, AXError> {
        let now = match ax::attrs(&self.element, &[Name::Position, Name::Size]) {
            Ok(v) => ax::frame(v[0].as_deref(), v[1].as_deref()),
            Err(e) if ax::timed_out(e) => return Err(e),
            Err(_) => None,
        };
        let Some(now) = now else { return Ok(Glance::Changed) };
        Ok(self.observe(now))
    }

    fn observe(&mut self, now: Rect) -> Glance {
        let change = moved(&self.at, &now);
        if change != Glance::Still {
            self.at = now;
        }
        change
    }
}

fn moved(was: &Rect, now: &Rect) -> Glance {
    if (was.width() - now.width()).abs() >= MOVED || (was.height() - now.height()).abs() >= MOVED {
        Glance::Changed
    } else if (was.left - now.left).abs() >= MOVED || (was.top - now.top).abs() >= MOVED {
        Glance::Moved
    } else {
        Glance::Still
    }
}

/// How long after a read that found nothing the page is read again (it may still be building what
/// it tells): 1, 2 and 4 seconds, then like any page.
pub(super) fn again(misses: u32) -> Option<Duration> {
    (1..=3).contains(&misses).then(|| Duration::from_secs(1 << (misses - 1)))
}

/// Asking an app of Chromium's to tell of its pages (`ax::Application::ask_for_pages`). It does from
/// then on until it quits, so it is asked once, and again only when its window in front has no page:
/// at most `ASKS` times, less and less often, then no more before that window changed.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub(super) struct Asking {
    /// How often since it last had a page, but never less than once after the first time.
    asked: u32,
    last: Option<Instant>,
    /// The window it was asked for last.
    of: Option<AskedFor>,
}

const ASKS: u32 = 4;

/// A window that has no page: its id, its size and how many elements it has.
pub(super) type AskedFor = (u64, i32, i32, usize);

impl Asking {
    /// Whether to ask now, for this window. True counts as asked.
    pub fn due(&mut self, window: AskedFor, now: Instant) -> bool {
        let waited = self.last.is_none_or(|t| now.duration_since(t) >= backoff(self.asked));
        if !waited || (self.asked >= ASKS && self.of == Some(window)) {
            return false;
        }
        *self = Asking { asked: self.asked.saturating_add(1), last: Some(now), of: Some(window) };
        true
    }

    /// The window in front has a page.
    pub fn answered(&mut self) {
        self.asked = self.asked.min(1);
    }

    /// Nobody asked for a long time.
    #[cfg(test)]
    pub fn long_ago(&mut self) {
        self.last = None;
    }
}

/// What an app shows of the web, told by its files alone, before anything in it is asked.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Web {
    /// Chromium's; `browser`: with controls of its own around its pages.
    Chromium { browser: bool },
    /// Gecko's (Firefox): its pages are never read.
    Gecko,
    /// WebKit's, if a web area turns up in one of its windows.
    WebKit,
}

impl Web {
    pub fn engine(self) -> Option<Engine> {
        match self {
            Web::Chromium { .. } => Some(Engine::Chromium),
            Web::WebKit => Some(Engine::WebKit),
            Web::Gecko => None,
        }
    }
}

/// Of the app in this bundle. Chromium runs its pages in a helper app of its own, somewhere among
/// the app's frameworks and helpers: a browser keeps it inside its framework, an app made with
/// Electron or CEF beside it, and some have a small app of their own for their pages. A web app that
/// a browser installed is only a starter: its window shows that browser's page.
pub(super) fn web_of(bundle: &Path) -> Web {
    let contents = bundle.join("Contents");
    if contents.join("MacOS/XUL").exists() {
        return Web::Gecko;
    }
    if contents.join("MacOS/app_mode_loader").exists() || says(&contents.join("Info.plist"), b"CrAppMode") {
        return Web::Chromium { browser: false };
    }
    let mut left = FOLDERS;
    match renders(&contents, false, &mut left) {
        Some(browser) => Web::Chromium { browser },
        None if left == 0 => Web::Chromium { browser: true },
        None => Web::WebKit,
    }
}

/// Folders of an app that are looked through for that helper, at most (one with more counts as Chromium's).
const FOLDERS: usize = 1000;

/// Whether a folder of an app holds the helper app that draws Chromium's pages, and then whether it lies in a framework.
fn renders(dir: &Path, framework: bool, left: &mut usize) -> Option<bool> {
    let (mut inside, versions) = (Vec::new(), dir.file_name().is_some_and(|n| n == "Versions"));
    *left = left.checked_sub(1)?;
    for e in std::fs::read_dir(dir).ok()?.flatten() {
        let name = e.file_name().to_string_lossy().into_owned();
        if name.ends_with(" Helper (Renderer).app") || name == "QtWebEngineProcess.app" {
            return Some(framework && name != "QtWebEngineProcess.app");
        }
        // (A link leads to one of the others.)
        let enter = versions || ["Contents", "Frameworks", "Helpers", "Versions"].contains(&name.as_str()) || name.ends_with(".framework") || name.ends_with(".app");
        if enter && e.file_type().is_ok_and(|t| t.is_dir()) {
            inside.push((e.path(), name.ends_with(".framework")));
        }
    }
    inside.into_iter().find_map(|(path, its)| renders(&path, framework || its, left))
}

/// Whether these bytes are in a file (as keys are in either kind of Info.plist), of its first megabyte.
fn says(file: &Path, what: &[u8]) -> bool {
    use std::io::Read;
    let mut bytes = Vec::new();
    let read = std::fs::File::open(file).and_then(|f| f.take(1 << 20).read_to_end(&mut bytes));
    read.is_ok() && bytes.windows(what.len()).any(|w| w == what)
}

#[cfg(test)]
mod tests {
    use super::*;

    const WINDOW: Rect = Rect::new(100, 100, 1100, 800);

    fn el(role: &str, rect: Rect, parent: Option<usize>) -> El {
        El::new(role, "", rect, parent)
    }

    #[test]
    fn a_page_shows_in_its_scroll_area_below_the_toolbar() {
        let els = vec![
            el("AXWindow", WINDOW, None),
            el("AXScrollArea", Rect::new(300, 100, 1100, 800), Some(0)),
            // Scrolled: as tall as the page, from far above the window.
            el("AXWebArea", Rect::new(300, -2000, 1100, 9000), Some(1)),
            el("AXToolbar", Rect::new(100, 100, 1100, 152), Some(0)),
            // A small one beside it, without a scroll area, and one that doesn't show.
            el("AXWebArea", Rect::new(100, 152, 280, 300), Some(0)),
            el("AXWebArea", Rect::new(100, 900, 280, 1300), Some(0)),
        ];
        assert_eq!(shows(&els, &WINDOW), [(2, Rect::new(300, 152, 1100, 800)), (4, Rect::new(100, 152, 280, 300))]);
    }

    #[test]
    fn a_document_that_hangs_from_nothing_is_the_last_picture_of_its_size_at_the_point() {
        let els = vec![
            el("AXWebArea", WINDOW, None),
            el("AXImage", Rect::new(200, 200, 380, 380), Some(0)),
            el("AXImage", Rect::new(150, 150, 550, 550), Some(0)), // a cover over the first
            el("AXImage", Rect::new(700, 200, 880, 380), Some(0)),
            el("AXGroup", Rect::new(200, 200, 380, 380), Some(0)),
            el("AXImage", Rect::new(200, 700, 380, 880), Some(0)), // its lower part is scrolled out of sight
            el("AXImage", Rect::new(740, 230, 920, 410), Some(0)), // partly over the third
        ];
        let parts = super::super::controls::parts(&els, &WINDOW);
        // Its place is that of no picture; only the size tells.
        let of = |x: i32, y: i32, w: i32, h: i32| picture(&parts, &HashSet::new(), x, y, Some(&Rect::new(4100, 60, 4100 + w, 60 + h))).map(|k| parts[k].rect);
        assert_eq!(of(250, 210, 180, 180), Some(Rect::new(200, 200, 380, 380)));
        assert_eq!(of(250, 210, 400, 400), Some(Rect::new(150, 150, 550, 550)));
        assert_eq!(of(750, 210, 181, 180), Some(Rect::new(700, 200, 880, 380)), "but for a rounding");
        assert_eq!(of(750, 240, 180, 180), Some(Rect::new(740, 230, 920, 410)), "the last one is on top");
        assert_eq!((of(250, 710, 180, 180), of(250, 710, 190, 180)), (Some(Rect::new(200, 700, 380, 800)), None));
        // An icon the page doesn't tell of, over a picture or beside all of them; one drawn at another size.
        assert_eq!((of(250, 210, 24, 24), of(620, 210, 180, 180), of(750, 210, 90, 90)), (None, None, None));
    }

    #[test]
    fn an_svg_picture_the_app_says_nothing_about_is_the_last_one_there_that_is_no_photo() {
        let (first, over) = (Rect::new(200, 200, 380, 380), Rect::new(150, 150, 550, 550));
        let els: Vec<El> = [("AXWebArea", WINDOW, None), ("AXImage", first, Some(0)), ("AXImage", over, Some(0)), ("AXImage", Rect::new(700, 200, 880, 380), Some(0))]
            .into_iter()
            .enumerate()
            .map(|(k, (role, r, parent))| El { id: k as u64, ..el(role, r, parent) })
            .collect();
        let parts = super::super::controls::parts(&els, &WINDOW);
        let at = |photos: &[u64], x: i32| svg(&parts, &photos.iter().copied().collect(), x, 210).part;
        assert_eq!((at(&[], 250), at(&[], 750)), (2, 3));
        // The cover is a photo, which says so itself: it isn't what is there.
        assert_eq!(at(&[2], 250), 1);
        // None the page tells of, or only a photo: something the page doesn't tell of lies there, over the photo.
        assert_eq!((at(&[], 620), at(&[3], 750)), (0, 0));
    }

    #[test]
    fn what_a_read_that_stopped_left_open_is_no_place() {
        let mut els = vec![
            el("AXWebArea", WINDOW, None),
            el("AXGroup", Rect::new(100, 100, 1100, 300), Some(0)),
            el("AXGroup", Rect::new(100, 300, 1100, 800), Some(0)),
            el("AXImage", Rect::new(200, 320, 400, 500), Some(2)),
        ];
        cut(&mut els);
        assert_eq!(els.iter().map(|e| e.read).collect::<Vec<_>>(), [Read::Part, Read::Whole, Read::Part, Read::Whole]);
    }

    #[test]
    fn a_page_with_more_on_screen_than_is_read_gives_its_first_and_its_last_elements() {
        assert!(left_out(0).is_empty() && left_out(900).is_empty());
        assert_eq!((left_out(901), left_out(1500)), (840..841, 840..1440));
    }

    #[test]
    fn a_glance_tells_scrolling_from_a_change() {
        let was = Rect::new(200, 300, 400, 340);
        assert_eq!(moved(&was, &was), Glance::Still);
        assert_eq!(moved(&was, &Rect::new(200, 301, 400, 341)), Glance::Still);
        assert_eq!(moved(&was, &Rect::new(200, 240, 400, 280)), Glance::Moved);
        assert_eq!(moved(&was, &Rect::new(200, 240, 400, 300)), Glance::Changed);
    }

    #[test]
    fn what_is_looked_at_scrolls_wherever_a_part_of_the_page_stays() {
        let element = ax::some_element(1);
        // Links down the left side, a row of buttons at the bottom, pictures between them.
        let watched = |links: i32, pictures: i32, buttons: i32| {
            let mut els = vec![el("AXWebArea", WINDOW, None)];
            els.extend((0..links).map(|k| el("AXLink", Rect::new(100, 110 + 14 * k, 280, 120 + 14 * k), Some(0))));
            els.extend((0..pictures).map(|k| el("AXImage", Rect::new(320, 110 + 30 * k, 1000, 130 + 30 * k), Some(0))));
            els.extend((0..buttons).map(|k| el("AXButton", Rect::new(300 + 60 * k, 760, 350 + 60 * k, 790), Some(0))));
            els.iter_mut().for_each(|e| e.element = Some(element.clone()));
            to_watch(&els, &[]).iter().map(|w| w.at).collect::<Vec<_>>()
        };
        let scrolls = |at: &Rect| at.left == 320;
        for (links, pictures, buttons) in [(40, 8, 0), (12, 20, 6), (0, 20, 0), (40, 3, 4), (2, 3, 12)] {
            let at = watched(links, pictures, buttons);
            assert!(at.len() == WATCHED && at.iter().any(scrolls), "{links} links, {pictures} pictures, {buttons} buttons: {at:?}");
        }
        assert_eq!((watched(1, 0, 0).len(), watched(0, 0, 0).len()), (1, 0));
    }

    #[test]
    fn a_chat_with_a_picture_beside_every_few_lines_is_watched_by_its_lines_too() {
        let mut els = vec![el("AXWebArea", WINDOW, None)];
        for k in 0..WATCHED as i32 {
            els.push(el("AXImage", Rect::new(110, 120 + 200 * k, 150, 160 + 200 * k), Some(0)));
            els.extend((0..5).map(|n| el("AXStaticText", Rect::new(320, 110 + 200 * k + 30 * n, 1000, 130 + 200 * k + 30 * n), Some(0))));
        }
        els.iter_mut().for_each(|e| e.element = Some(ax::some_element(1)));
        let pictures: Vec<_> = to_watch(&els, &[]).iter().map(|w| w.at.left == 110).collect();
        assert_eq!(pictures, [true, false, false]);
    }

    #[test]
    fn one_point_steps_on_a_cropped_photo_add_up_below_a_fixed_header() {
        let photo = Rect::new(200, 300, 900, 1200);
        let mut els = vec![el("AXWebArea", WINDOW, None), el("AXButton", Rect::new(200, 120, 500, 160), Some(0)), el("AXImage", photo, Some(0))];
        for e in &mut els { e.element = Some(ax::some_element(1)); }
        let mut watched = to_watch(&els, &[Rect::new(300, 250, 350, 300)]);
        assert_eq!(watched.len(), 1);
        let w = watched.iter_mut().find(|w| w.at == photo).unwrap();
        assert_eq!(w.observe(Rect::new(200, 299, 900, 1199)), Glance::Still);
        assert_eq!(w.observe(Rect::new(200, 298, 900, 1198)), Glance::Moved);
    }

    #[test]
    fn a_page_that_told_nothing_is_asked_again_soon_then_like_any() {
        let waits: Vec<_> = (0..5).map(|n| again(n).map(|d| d.as_secs())).collect();
        assert_eq!(waits, [None, Some(1), Some(2), Some(4), None]);
    }

    #[test]
    fn an_app_that_never_tells_of_its_pages_is_asked_ever_less_and_then_left_until_its_window_changes() {
        let (t, window) = (Instant::now(), (5, 1000, 700, 40));
        let mut asking = Asking::default();
        // Every tenth of a second for ten minutes, the seconds at which it is asked.
        let asked = |asking: &mut Asking, from: u64, window: AskedFor| {
            (from * 10..(from + 600) * 10).filter(|k| asking.due(window, t + Duration::from_millis(100 * k))).map(|k| k / 10).collect::<Vec<_>>()
        };
        assert_eq!(asked(&mut asking, 0, window), [0, 5, 15, 35]);
        // It has another tab, another size, another window is in front: once each.
        assert_eq!(asked(&mut asking, 600, (5, 1000, 700, 44)), [600]);
        assert_eq!(asked(&mut asking, 1200, (5, 1200, 700, 44)), [1200]);
        assert_eq!(asked(&mut asking, 1800, (6, 1200, 700, 44)), [1800]);
        // One that changes all the time: every two minutes.
        let changing = (24_000u64..30_000).filter(|k| asking.due((6, 1200, 700, *k as usize), t + Duration::from_millis(100 * k))).count();
        assert_eq!(changing, 5);
    }

    #[test]
    fn a_page_that_is_gone_again_is_asked_for_at_once_but_not_at_every_turn() {
        let (t, window) = (Instant::now(), (5, 1000, 700, 40));
        let at = |ms: u64| t + Duration::from_millis(ms);
        let mut asking = Asking::default();
        assert!(asking.due(window, at(0)));
        asking.answered();
        assert!(asking.due(window, at(400_000)), "for the same window, too");
        // There, gone, there, gone, every second.
        let asked = (400u64..460).filter(|s| {
            asking.answered();
            asking.due(window, at(s * 1000 + 500))
        });
        assert_eq!(asked.count(), 11);
    }

    #[test]
    fn what_an_app_shows_of_the_web_is_told_by_its_files() {
        let root = std::env::temp_dir().join(format!("companions-web-{}", std::process::id()));
        let app = |name: &str, dirs: &[&str]| {
            let bundle = root.join(name);
            for d in dirs {
                std::fs::create_dir_all(bundle.join("Contents").join(d)).unwrap();
            }
            bundle
        };
        let browser = app("Browser.app", &["Frameworks/Browser Framework.framework/Helpers/Browser Helper (Renderer).app"]);
        let electron = app("Chat.app", &["Frameworks/Electron Framework.framework", "Frameworks/Chat Helper (Renderer).app"]);
        // The same framework as installed: under its version. A view of its own for its pages, one app further in. Qt's.
        let versions = app("Versions.app", &["Frameworks/Browser Framework.framework/Versions/200.0/Helpers/Browser Helper (Renderer).app"]);
        let meet = app("Meet.app", &["Helpers/Meet View.app/Contents/Frameworks/Meet Helper (Renderer).app"]);
        let cards = app("Cards.app", &["Frameworks/QtWebEngineCore.framework/Versions/A/Helpers/QtWebEngineProcess.app"]);
        // Web apps that a browser installed: told by their starter, or by what the Info.plist says.
        let player = app("Player.app", &["MacOS"]);
        std::fs::write(player.join("Contents/MacOS/app_mode_loader"), "").unwrap();
        let radio = app("Radio.app", &["MacOS"]);
        std::fs::write(radio.join("Contents/Info.plist"), "<key>CrAppModeShortcutName</key><string>Radio</string>").unwrap();
        let fox = app("Fox.app", &["MacOS/XUL"]);
        let mail = app("Mail.app", &["MacOS", "Frameworks/Other.framework/Versions/A/Resources"]);
        std::fs::write(mail.join("Contents/Info.plist"), "<key>CFBundleName</key><string>Mail</string>").unwrap();
        // One with more in it than is looked through: what it is can't be told.
        let many: Vec<String> = (0..FOLDERS).map(|k| format!("Frameworks/F{k}.framework")).collect();
        let huge = app("Huge.app", &many.iter().map(String::as_str).collect::<Vec<_>>());
        let of = |bundles: &[&std::path::PathBuf]| bundles.iter().map(|b| web_of(b)).collect::<Vec<_>>();
        let found = (of(&[&browser, &versions, &huge]), of(&[&electron, &meet, &cards, &player, &radio]), of(&[&fox]), of(&[&mail, &root.join("none.app")]));
        std::fs::remove_dir_all(&root).unwrap();
        let chromium = |browser| Web::Chromium { browser };
        assert_eq!(found, (vec![chromium(true); 3], vec![chromium(false); 5], vec![Web::Gecko], vec![Web::WebKit; 2]));
    }
}

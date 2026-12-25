//! A web page inside a window of a Mac app, read only while it is switched on (`SpotRules::page_on`)
//! and its window is in front (`spots::page_step` decides when; `mod.rs` drives it): the visible
//! part of WebKit's pages, in Safari and in every app that shows some of the web (a mail). What is
//! asked is what the walk asks (roles, subroles, frames), and whose child each element is.
//!
//! One call gives the elements on screen, in the page's order (`ax::on_screen`); one more for each
//! of them, at most `ELEMENTS` and for at most `TIME`. The web area's own frame is that of the whole
//! page, however far it is scrolled: what shows is what the scroll area around it shows. WebKit says
//! nothing when a page scrolls, so one element is looked at again and again (`Watched`).

use std::collections::HashMap;
use std::path::Path;
use std::time::{Duration, Instant};

use objc2_application_services::AXError;

use super::super::super::{Engine, Rect};
use super::ax::{self, Element, Name};
use super::controls::{view, El, Read};

/// Elements one read takes in, at most, and the time it may take; the rest is left unread.
pub(super) const ELEMENTS: usize = 300;
const TIME: Duration = Duration::from_millis(200);
/// What an element moved by at least when its page scrolled (not a rounding).
const MOVED: i32 = 2;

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
    let found = ax::on_screen(area, ELEMENTS)?;
    let mut all = found.len() < ELEMENTS;
    let mut els = vec![El { role: "AXWebArea".into(), subrole: String::new(), rect: Some(view), parent: None, read: Read::Whole, id: ax::hash(area), element: Some(area.clone()) }];
    let mut at: HashMap<u64, usize> = HashMap::from([(els[0].id, 0)]);
    for el in found {
        if started.elapsed() > TIME {
            all = false;
            break;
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
    if !all {
        cut(&mut els);
    }
    Ok(els)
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

/// What a glance at it said.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Glance {
    Still,
    Moved,
    /// It is gone or has another size: something else is on the page.
    Changed,
}

/// One that shows whole and isn't the size of the page: of those the one in the middle (the first
/// are often a bar that stays while the page scrolls). Else the page itself, whose frame moves with it.
pub(super) fn to_watch(els: &[El]) -> Option<Watched> {
    let page = els.first()?.rect?;
    let whole: Vec<&El> = els[1..].iter().filter(|e| e.rect.is_some_and(|r| !r.is_empty() && page.contains(&r) && r.height() * 2 < page.height())).collect();
    let e = whole.get(whole.len() / 2)?;
    Some(Watched { element: e.element.clone()?, at: e.rect? })
}

impl Watched {
    /// One call.
    pub fn glance(&mut self) -> Result<Glance, AXError> {
        let now = match ax::attrs(&self.element, &[Name::Position, Name::Size]) {
            Ok(v) => ax::frame(v[0].as_deref(), v[1].as_deref()),
            Err(e) if ax::timed_out(e) => return Err(e),
            Err(_) => None,
        };
        let Some(now) = now else { return Ok(Glance::Changed) };
        let was = std::mem::replace(&mut self.at, now);
        Ok(moved(&was, &now))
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

/// Of the app in this bundle. Chromium runs its pages in a helper app of its own: a browser keeps it
/// inside its framework, an app made with Electron or CEF beside it.
pub(super) fn web_of(bundle: &Path) -> Web {
    let contents = bundle.join("Contents");
    let names = |dir: &Path| -> Vec<std::ffi::OsString> { std::fs::read_dir(dir).map(|d| d.flatten().map(|e| e.file_name()).collect()).unwrap_or_default() };
    let renders = |dir: &Path| names(dir).iter().any(|n| n.to_string_lossy().ends_with(" Helper (Renderer).app"));
    let frameworks = contents.join("Frameworks");
    if renders(&frameworks) {
        return Web::Chromium { browser: false };
    }
    let framework = |n: &std::ffi::OsString| n.to_string_lossy().ends_with(".framework") && renders(&frameworks.join(n).join("Helpers"));
    if names(&frameworks).iter().any(framework) {
        return Web::Chromium { browser: true };
    }
    if contents.join("MacOS/XUL").exists() {
        return Web::Gecko;
    }
    Web::WebKit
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
    fn a_glance_tells_scrolling_from_a_change() {
        let was = Rect::new(200, 300, 400, 340);
        assert_eq!(moved(&was, &was), Glance::Still);
        assert_eq!(moved(&was, &Rect::new(200, 301, 400, 341)), Glance::Still);
        assert_eq!(moved(&was, &Rect::new(200, 240, 400, 280)), Glance::Moved);
        assert_eq!(moved(&was, &Rect::new(200, 240, 400, 300)), Glance::Changed);
    }

    #[test]
    fn a_page_that_told_nothing_is_asked_again_soon_then_like_any() {
        let waits: Vec<_> = (0..5).map(|n| again(n).map(|d| d.as_secs())).collect();
        assert_eq!(waits, [None, Some(1), Some(2), Some(4), None]);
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
        let fox = app("Fox.app", &["MacOS/XUL"]);
        let mail = app("Mail.app", &["MacOS", "Frameworks/Other.framework"]);
        let found = [&browser, &electron, &fox, &mail, &root.join("none.app")].map(|b| web_of(b));
        std::fs::remove_dir_all(&root).unwrap();
        assert_eq!(found, [Web::Chromium { browser: true }, Web::Chromium { browser: false }, Web::Gecko, Web::WebKit, Web::WebKit]);
    }
}

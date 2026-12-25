//! A web page's visible part, read through UI Automation only for a program whose pages are
//! on (`SpotRules::page_on`) and only while its window is in front (`spots::page_step`
//! decides when; `mod.rs` drives it). Geometry only: control types, rectangles, whether on screen
//! and whether a password; automation ids are only matched (a search box), never kept. Never
//! names, values or text, and no event handlers in the app: what changed comes from the WinEvents
//! the watcher already hears (`windows.rs`).
//!
//! The first call into a page makes the app build its accessibility tree, which it keeps until it
//! quits (more memory, and more processor time while its page changes): that is the cost the
//! settings window states. A read then costs it little: the document is found once, and each read
//! asks only for the children of what is on screen, one level at a time from the document down
//! (breadth first), at most `ELEMENTS` elements or `TIME`; what is beyond is left unread
//! (`El::unread`), and what holds it is kept free by the rules.

use std::collections::{HashMap, VecDeque};
use std::time::{Duration, Instant};

use ::windows::core::{Result, HRESULT};
use ::windows::Win32::Foundation::{HWND, POINT};
use ::windows::Win32::UI::Accessibility::{IUIAutomationElement, TreeScope_Children, TreeScope_Descendants};

use super::super::covered::Answer;
use super::super::Rect;
use super::controls::{descend, takes_in};
use super::uia::{el_of, El, Uia};

/// Elements one read takes in, at most (200 to 300 is a chat's visible part).
pub(super) const ELEMENTS: usize = 300;
/// Time one read may spend; the rest is left unread.
pub(super) const TIME: Duration = Duration::from_millis(200);

/// What a read found.
pub(super) struct Read {
    /// The document first, parents before their children.
    pub els: Vec<El>,
    /// Calls into the app it took.
    pub calls: u32,
    /// Cut short by `ELEMENTS` or `TIME`.
    pub capped: bool,
}

/// UI Automation answers "nothing found" with an empty result, which `windows` turns into an
/// error with this code.
fn nothing(e: &::windows::core::Error) -> bool {
    e.code() == HRESULT(0)
}

/// The page's document: the first web area in the window (Chromium's top document; in a browser,
/// the page of its tab). None while the app hasn't built its page's tree yet (it does after the
/// first call, which can take seconds) or shows none. Two calls.
pub(super) unsafe fn find_document(uia: &Uia, hwnd: HWND) -> Result<Option<IUIAutomationElement>> {
    let root = uia.automation.ElementFromHandle(hwnd)?;
    match root.FindFirstBuildCache(TreeScope_Descendants, &uia.document, &uia.page) {
        Ok(doc) => Ok(Some(doc)),
        Err(e) if nothing(&e) => Ok(None),
        Err(e) => Err(e),
    }
}

/// The visible part of the page under `doc`, within `window`. None when the document doesn't
/// show (another tab is in front, the page is being replaced): look for it again. An error when
/// it is gone or the app doesn't answer.
pub(super) unsafe fn read(uia: &Uia, doc: &IUIAutomationElement, window: &Rect) -> Result<Option<Read>> {
    let started = Instant::now();
    let doc = doc.BuildUpdatedCache(&uia.page)?;
    let mut calls = 1;
    let top = el_of(&doc, None, false);
    let Some(view) = (!top.offscreen).then(|| top.rect.intersect(window)).flatten() else { return Ok(None) };
    let mut els = vec![top];
    let mut queue = VecDeque::from([(doc, 0usize)]);
    let mut capped = false;
    while let Some((e, me)) = queue.pop_front() {
        if els.len() >= ELEMENTS || started.elapsed() > TIME {
            // What is still waiting is left unread, this one too.
            capped = true;
            els[me].unread = true;
            for (_, k) in queue.drain(..) {
                els[k].unread = true;
            }
            break;
        }
        calls += 1;
        let kids = match e.FindAllBuildCache(TreeScope_Children, &uia.onscreen, &uia.page_with) {
            Ok(kids) => kids,
            Err(e) if nothing(&e) => continue,
            // It went away during the read (a message replaced): its inside unknown.
            Err(_) => {
                els[me].unread = true;
                continue;
            }
        };
        for i in 0..kids.Length().unwrap_or(0) {
            if els.len() >= ELEMENTS {
                els[me].unread = true; // some of its children weren't taken in
                capped = true;
                break;
            }
            let Ok(k) = kids.GetElement(i) else { continue };
            let el = el_of(&k, Some(me), false);
            if el.offscreen || !meets(&el.rect, &view) {
                continue;
            }
            let (deeper, inside, its) = (descend(el.kind), takes_in(el.kind), els.len());
            els.push(el);
            if deeper {
                queue.push_back((k, its));
            } else if inside {
                // (They came with it: no call.)
                let Ok(words) = k.GetCachedChildren() else { continue };
                for j in 0..words.Length().unwrap_or(0).min((ELEMENTS - els.len()) as i32) {
                    let Ok(word) = words.GetElement(j) else { continue };
                    let el = el_of(&word, Some(its), false);
                    if !el.offscreen && meets(&el.rect, &view) {
                        els.push(el);
                    }
                }
            }
        }
    }
    Ok(Some(Read { els, calls, capped }))
}

/// So far up from what lies at a point its holders are asked for, until one of them was read.
const UP: usize = 12;

/// What is at a point of the screen: which of the page's elements (`parts`: their ids and which they are) it is or lies in,
/// and its frame. None: nothing that was read (another window; ours, while the pointer is on a companion).
pub(super) unsafe fn at(uia: &Uia, parts: &HashMap<u64, usize>, x: i32, y: i32) -> Result<Option<Answer>> {
    let mut el = uia.automation.ElementFromPointBuildCache(POINT { x, y }, &uia.page)?;
    let its = el_of(&el, None, false);
    let mut id = its.id;
    for _ in 0..UP {
        if let Some(&part) = parts.get(&id) {
            return Ok(Some(Answer { part, rect: its.rect }));
        }
        el = match uia.walker.GetParentElementBuildCache(&el, &uia.page) {
            Ok(holder) => holder,
            Err(e) if nothing(&e) => return Ok(None),
            Err(e) => return Err(e),
        };
        id = el_of(&el, None, false).id;
    }
    Ok(None)
}

/// Whether a rectangle shows any of `view` (not empty, overlapping).
fn meets(r: &Rect, view: &Rect) -> bool {
    !r.is_empty() && r.right > view.left && r.left < view.right && r.bottom > view.top && r.top < view.bottom
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_what_shows_in_the_window_is_read() {
        let view = Rect::new(100, 100, 900, 700);
        assert!(meets(&Rect::new(0, 0, 101, 101), &view));
        assert!(meets(&Rect::new(-500, -20000, 2000, 650), &view), "a list longer than the page");
        assert!(!meets(&Rect::new(0, 0, 100, 900), &view), "beside it");
        assert!(!meets(&Rect::new(200, 700, 300, 750), &view), "below it");
        assert!(!meets(&Rect::new(200, 200, 200, 300), &view), "empty");
    }
}

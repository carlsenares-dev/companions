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
use ::windows::Win32::UI::Accessibility::{IUIAutomationElement, TreeScope_Children, TreeScope_Descendants, UIA_EditControlTypeId};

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
    /// Elements that came from the app, more than were taken in where something that holds them brought them along.
    #[cfg(test)]
    pub came: usize,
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
    #[cfg(test)]
    let mut came = 1;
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
            #[cfg(test)]
            {
                came += 1 + k.GetCachedChildren().and_then(|c| c.Length()).unwrap_or(0) as usize;
            }
            let mut el = el_of(&k, Some(me), false);
            if el.offscreen || !meets(&el.rect, &view) {
                continue;
            }
            el.worded = el.kind == UIA_EditControlTypeId.0 && k.GetCachedChildren().and_then(|c| c.Length()).is_ok_and(|n| n > 0);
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
    Ok(Some(Read {
        els,
        calls,
        capped,
        #[cfg(test)]
        came,
    }))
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

    /// A page with one list of so many rows, ten of them on screen, in a browser of its own: what comes from it for one
    /// read, and how long that takes; and how long the ways take to find the rows on screen. On a computer nobody works on: a
    /// window opens in front.
    #[test]
    #[ignore = "opens a browser"]
    fn live_a_long_list_in_a_page() {
        use ::windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};
        use ::windows::core::w;
        use ::windows::Win32::UI::Accessibility::UIA_ListControlTypeId;
        use ::windows::Win32::UI::WindowsAndMessaging::{FindWindowExW, GetWindowThreadProcessId, IsWindowVisible};

        let browser = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].into_iter().find(|p| std::path::Path::new(p).exists()).expect("a browser");
        let uia = unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            Uia::new().expect("UI Automation")
        };
        // (By its process: the second one may open behind something.)
        let window_of = |pid: u32| unsafe {
            let (mut at, mut its) = (None, 0);
            while let Ok(next) = FindWindowExW(None, at, w!("Chrome_WidgetWin_1"), None) {
                GetWindowThreadProcessId(next, Some(&mut its));
                if its == pid && IsWindowVisible(next).as_bool() {
                    return Some(next);
                }
                at = Some(next);
            }
            None
        };
        let whole = Rect::new(-10_000, -10_000, 10_000, 10_000);
        let mut seen = Vec::new();
        for rows in [30, 3000, 20_000] {
            let folder = std::env::temp_dir().join(format!("companions-long-list-{}-{rows}", std::process::id()));
            std::fs::create_dir_all(&folder).unwrap();
            let file = folder.join("list.html");
            let script = format!("list.innerHTML = Array.from({{ length: {rows} }}, (_, i) => `<li><a href=\"#${{i}}\">Row ${{i}}</a> of the list</li>`).join('')");
            let style = "body{margin:20px;font:16px sans-serif}ul{height:360px;overflow:auto;margin:0;padding:0;list-style:none;border:1px solid #888}li{height:35px;border-bottom:1px solid #ccc}";
            std::fs::write(&file, format!("<!doctype html><meta charset=utf-8><title>List</title><style>{style}</style><button>One</button><ul id=list></ul><script>{script}</script>")).unwrap();
            let mut child = std::process::Command::new(browser)
                .args(["--no-first-run", "--no-default-browser-check", "--mute-audio", "--disable-audio-output", "--window-position=20,20", "--window-size=900,700"])
                .arg(format!("--user-data-dir={}", folder.join("profile").display()))
                .arg(format!("--app=file:///{}", file.display().to_string().replace('\\', "/")))
                .spawn()
                .unwrap();
            // The page's tree is built after the first question: until the list's rows are in it.
            let (started, mut found, mut so_far) = (Instant::now(), None, String::from("no window"));
            while found.is_none() && started.elapsed() < Duration::from_secs(60) {
                std::thread::sleep(Duration::from_millis(500));
                let Some(window) = window_of(child.id()) else { continue };
                let list = unsafe {
                    let doc = match find_document(&uia, window) {
                        Ok(Some(doc)) => doc,
                        other => {
                            so_far = format!("a window, its page: {:?}", other.map(|_| "none"));
                            continue;
                        }
                    };
                    let list = doc.FindAllBuildCache(TreeScope_Children, &uia.onscreen, &uia.page).and_then(|l| (0..l.Length()?).map(|i| l.GetElement(i)).collect::<Result<Vec<_>>>());
                    let list = list.map(|l| l.into_iter().find(|e| e.CachedControlType().is_ok_and(|k| k == UIA_ListControlTypeId)));
                    let t = Instant::now();
                    let read = read(&uia, &doc, &whole).map(|r| r.map(|r| (r.els.len(), r.came, r.calls, r.capped)));
                    so_far = format!("a page, its list: {}, one read (elements, came, calls, cut short): {read:?} in {} ms", list.as_ref().is_ok_and(|l| l.is_some()), t.elapsed().as_millis());
                    list.ok().flatten().map(|l| (doc, l))
                };
                found = list.filter(|(_, l)| unsafe { l.FindFirst(TreeScope_Children, &uia.onscreen).is_ok() });
            }
            println!("{rows} rows, after {} ms: {so_far}", started.elapsed().as_millis());
            let Some((doc, list)) = found else {
                let _ = child.kill();
                let _ = child.wait();
                seen.push((rows, usize::MAX, u128::MAX));
                continue;
            };
            // The ways to the rows on screen: how many they give, and how long they take in the middle of five times.
            let timed = |name: &str, find: &dyn Fn() -> Result<usize>| {
                let mut all: Vec<_> = (0..5).map(|_| (Instant::now(), find())).map(|(t, n)| (t.elapsed().as_millis(), n)).collect();
                all.sort_by_key(|(t, _)| *t);
                println!("  {name}: {:?} in {} ms", all[2].1, all[2].0);
            };
            unsafe {
                let children = |on: &::windows::Win32::UI::Accessibility::IUIAutomationCondition, with| Ok(list.FindAllBuildCache(TreeScope_Children, on, with)?.Length()? as usize);
                let all = uia.automation.CreateTrueCondition().unwrap();
                timed("those on screen, with what they hold", &|| children(&uia.onscreen, &uia.page_with));
                timed("those on screen", &|| children(&uia.onscreen, &uia.page));
                timed("all", &|| children(&all, &uia.page));
                timed("from the one in its middle to both sides", &|| {
                    let view = el_of(&list.BuildUpdatedCache(&uia.page)?, None, false).rect;
                    let mut row = uia.automation.ElementFromPointBuildCache(POINT { x: (view.left + view.right) / 2, y: (view.top + view.bottom) / 2 }, &uia.page)?;
                    while let Ok(holder) = uia.walker.GetParentElementBuildCache(&row, &uia.page) {
                        if el_of(&holder, None, false).id == el_of(&list.BuildUpdatedCache(&uia.page)?, None, false).id {
                            break;
                        }
                        row = holder;
                    }
                    let mut n = 1;
                    for down in [true, false] {
                        let mut at = row.clone();
                        while let Ok(next) = if down { uia.walker.GetNextSiblingElementBuildCache(&at, &uia.page) } else { uia.walker.GetPreviousSiblingElementBuildCache(&at, &uia.page) } {
                            if !meets(&el_of(&next, None, false).rect, &view) {
                                break;
                            }
                            (at, n) = (next, n + 1);
                        }
                    }
                    Ok(n)
                });
            }
            let mut times = Vec::new();
            let mut last = None;
            for _ in 0..10 {
                let t = Instant::now();
                last = unsafe { read(&uia, &doc, &whole) }.expect("an answer");
                times.push(t.elapsed().as_millis());
            }
            let last = last.expect("the page shows");
            // The way it was: with each element everything right in it, on screen or not.
            let all = unsafe {
                let with = uia.page_with.Clone().unwrap();
                with.SetTreeFilter(&uia.automation.ControlViewCondition().unwrap()).unwrap();
                let t = Instant::now();
                let n = doc.FindAllBuildCache(TreeScope_Descendants, &uia.onscreen, &with).and_then(|l| (0..l.Length()?).map(|i| l.GetElement(i)?.GetCachedChildren()?.Length()).filter(|n| n.as_ref().map_or_else(|e| !nothing(e), |_| true)).sum::<Result<i32>>());
                (n, t.elapsed().as_millis())
            };
            times.sort_unstable();
            println!("{rows} rows: one read takes in {} elements of {} that came, {} calls, {} ms (at most {}){}; with everything they hold: {all:?}", last.els.len(), last.came, last.calls, times[5], times[9], if last.capped { ", cut short" } else { "" });
            seen.push((rows, last.came, times[5]));
            let _ = child.kill();
            let _ = child.wait();
            std::thread::sleep(Duration::from_secs(2));
            let _ = std::fs::remove_dir_all(&folder);
        }
        for (rows, came, took) in &seen {
            assert!(*came < usize::MAX, "{rows} rows: no list in the page");
            assert!(*came <= seen[0].1 + 20, "{rows} rows: {came} elements came, not only what shows");
            assert!(*took < 500, "{rows} rows: {took} ms");
        }
    }
}

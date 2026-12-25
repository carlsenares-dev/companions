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
//!
//! `TIME` is looked at between two calls, and "which children are on screen" is one call that takes as long as there are
//! children. So what may hold a great many is asked another way (`long`), and which those are is kept from one read to the
//! next (`Sizes`).

use std::collections::{HashMap, HashSet, VecDeque};
use std::time::{Duration, Instant};

use ::windows::core::{Result, HRESULT};
use ::windows::Win32::Foundation::{HWND, POINT};
use ::windows::Win32::UI::Accessibility::{
    IUIAutomationCacheRequest, IUIAutomationCondition, IUIAutomationElement, TreeScope_Children, TreeScope_Descendants, UIA_EditControlTypeId,
};

use super::super::covered::Answer;
use super::super::long::{much, showing, Hit, Holder, Kid, Much, Shown};
use super::super::Rect;
use super::controls::{descend, takes_in};
use super::uia::{el_of, El, Uia};

/// Elements one read takes in, at most (200 to 300 is a chat's visible part).
pub(super) const ELEMENTS: usize = 300;
/// Time one read may spend; the rest is left unread.
pub(super) const TIME: Duration = Duration::from_millis(200);
/// What shows less of itself than this, in pixels, isn't asked how much it holds: it is hardly ever a long list.
const LOW: i32 = 100;
/// When the one call for all that is on screen in something took this long, it holds a great many.
const HEAVY: Duration = Duration::from_millis(60);

/// What a read found.
pub(super) struct Read {
    /// The document first, parents before their children.
    pub els: Vec<El>,
    /// Calls into the app it took, and the longest of them.
    pub calls: u32,
    pub longest: Duration,
    /// Cut short by `ELEMENTS` or `TIME`.
    pub capped: bool,
    /// By `TIME`: the next one may get further.
    pub late: bool,
    /// The app was asked what is at a point: the answer to an earlier question about another one is lost (`covered`).
    pub pointed: bool,
    /// Elements that came from the app, more than were taken in.
    #[cfg(test)]
    pub came: usize,
}

/// Which parts of a page were asked how much they hold, and what came of it (by their ids).
#[derive(Default)]
pub(super) struct Sizes(HashMap<u64, Size>);

#[derive(Clone, Copy, PartialEq, Eq)]
enum Size {
    Few,
    Many,
    /// It took long, or had nothing where it was asked: to be asked again.
    Unsure,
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

/// The calls of one read.
struct Asker<'a> {
    uia: &'a Uia,
    calls: u32,
    longest: Duration,
    pointed: bool,
    #[cfg(test)]
    came: usize,
}

impl Asker<'_> {
    /// One call. None: there is nothing.
    fn ask<T>(&mut self, call: impl FnOnce(&Uia) -> Result<T>) -> Result<Option<T>> {
        let t = Instant::now();
        let answer = call(self.uia);
        self.calls += 1;
        self.longest = self.longest.max(t.elapsed());
        match answer {
            Ok(it) => Ok(Some(it)),
            Err(e) if nothing(&e) => Ok(None),
            Err(e) => Err(e),
        }
    }

    /// One element, as a child of `me`.
    unsafe fn one(&mut self, me: usize, call: impl FnOnce(&Uia) -> Result<IUIAutomationElement>) -> Result<Option<El>> {
        let one = self.ask(call)?;
        #[cfg(test)]
        {
            self.came += one.is_some() as usize;
        }
        Ok(one.map(|e| el_of(&e, Some(me), false)))
    }

    /// All children of an element that are `which`, in one call.
    unsafe fn all(&mut self, of: &IUIAutomationElement, which: &IUIAutomationCondition, with: &IUIAutomationCacheRequest) -> Result<Vec<IUIAutomationElement>> {
        let Some(found) = self.ask(|_| of.FindAllBuildCache(TreeScope_Children, which, with))? else { return Ok(Vec::new()) };
        let found: Vec<_> = (0..found.Length().unwrap_or(0)).filter_map(|i| found.GetElement(i).ok()).collect();
        #[cfg(test)]
        {
            self.came += found.iter().map(|k| 1 + cached_children(k).len()).sum::<usize>();
        }
        Ok(found)
    }

    /// The children of `el` that are on screen, at most `most` (`me`: its place among those read).
    unsafe fn children(&mut self, el: &El, me: usize, view: &Rect, most: usize, started: Instant, sizes: &mut Sizes) -> Result<Shown<El>> {
        let (uia, its) = (self.uia, el.rect.intersect(view).unwrap_or(*view));
        let known = sizes.0.get(&el.id).copied();
        let mut asked = false;
        let size = match known {
            Some(Size::Few) => Much::Few,
            Some(Size::Many) => Much::Many,
            // (Without an id of its own it isn't found again, neither by a point in it nor in the next read.)
            _ if el.id == 0 || (known.is_none() && its.height() < LOW) => Much::Few,
            _ => {
                asked = true;
                much(&mut Inside { asker: self, of: el, me }, view)?
            }
        };
        match size {
            Much::Nothing => Ok(Shown { kids: Vec::new(), all: true, unknown: false, cut: false }),
            Much::Many => {
                let found = showing(&mut Inside { asker: self, of: el, me }, &its, most, || started.elapsed() > TIME)?;
                let now = if found.all { Size::Few } else if found.kids.is_empty() && !found.cut { Size::Unsure } else { Size::Many };
                sizes.0.insert(el.id, now);
                Ok(found)
            }
            Much::Few => {
                let t = Instant::now();
                let kids = self.all(&el.element, &uia.onscreen, &uia.page)?;
                if el.id != 0 && t.elapsed() > HEAVY {
                    sizes.0.insert(el.id, if asked { Size::Many } else { Size::Unsure });
                } else if asked {
                    sizes.0.insert(el.id, Size::Few);
                }
                Ok(Shown { kids: kids.iter().map(|k| el_of(k, Some(me), false)).collect(), all: true, unknown: false, cut: false })
            }
        }
    }
}

/// An element whose children are asked for one at a time.
struct Inside<'a, 'b> {
    asker: &'a mut Asker<'b>,
    of: &'a El,
    me: usize,
}

/// So far up from what lies at a point a child of the element is looked for.
const DEEP: usize = 8;

impl Kid for El {
    fn id(&self) -> u64 {
        self.id
    }
    fn rect(&self) -> Rect {
        self.rect
    }
    fn offscreen(&self) -> bool {
        self.offscreen
    }
}

impl Holder for Inside<'_, '_> {
    type Kid = El;
    type Gone = ::windows::core::Error;

    fn end(&mut self, last: bool) -> Result<Option<El>> {
        let of = &self.of.element;
        unsafe {
            self.asker.one(self.me, |uia| if last { uia.walker.GetLastChildElementBuildCache(of, &uia.page) } else { uia.walker.GetFirstChildElementBuildCache(of, &uia.page) })
        }
    }

    fn beside(&mut self, kid: &El, after: bool) -> Result<Option<El>> {
        let kid = &kid.element;
        unsafe {
            self.asker.one(self.me, |uia| if after { uia.walker.GetNextSiblingElementBuildCache(kid, &uia.page) } else { uia.walker.GetPreviousSiblingElementBuildCache(kid, &uia.page) })
        }
    }

    fn at(&mut self, x: i32, y: i32) -> Result<Hit<El>> {
        self.asker.pointed = true;
        unsafe {
            let Some(mut el) = self.asker.one(self.me, |uia| uia.automation.ElementFromPointBuildCache(POINT { x, y }, &uia.page))? else { return Ok(Hit::Elsewhere) };
            if el.id == self.of.id {
                return Ok(Hit::Itself);
            }
            for _ in 0..DEEP {
                let Some(holder) = self.asker.one(self.me, |uia| uia.walker.GetParentElementBuildCache(&el.element, &uia.page))? else { break };
                if holder.id == self.of.id {
                    return Ok(Hit::Kid(el));
                }
                el = holder;
            }
        }
        Ok(Hit::Elsewhere)
    }
}

/// What came along with an element.
unsafe fn cached_children(e: &IUIAutomationElement) -> Vec<IUIAutomationElement> {
    let Ok(kids) = e.GetCachedChildren() else { return Vec::new() };
    (0..kids.Length().unwrap_or(0)).filter_map(|i| kids.GetElement(i).ok()).collect()
}

/// The visible part of the page under `doc`, within `window`. None when the document doesn't
/// show (another tab is in front, the page is being replaced): look for it again. An error when
/// it is gone or the app doesn't answer. `sizes`: what the last read of this page found out.
pub(super) unsafe fn read(uia: &Uia, doc: &IUIAutomationElement, window: &Rect, sizes: &mut Sizes) -> Result<Option<Read>> {
    let started = Instant::now();
    let top = el_of(&doc.BuildUpdatedCache(&uia.page)?, None, false);
    let mut asker = Asker {
        uia,
        calls: 1,
        longest: started.elapsed(),
        pointed: false,
        #[cfg(test)]
        came: 1,
    };
    let Some(view) = (!top.offscreen).then(|| top.rect.intersect(window)).flatten() else { return Ok(None) };
    let mut els = vec![top];
    let mut queue = VecDeque::from([0usize]);
    let mut capped = false;
    let late = || started.elapsed() > TIME;
    while let Some(me) = queue.pop_front() {
        if els.len() >= ELEMENTS || late() {
            // What is still waiting is left unread, this one too.
            capped = true;
            els[me].unread = true;
            for k in queue.drain(..) {
                els[k].unread = true;
            }
            break;
        }
        let Ok(found) = asker.children(&els[me], me, &view, ELEMENTS - els.len(), started, sizes) else {
            // It went away during the read (a message replaced): its inside unknown.
            els[me].unread = true;
            continue;
        };
        // (Some of its children weren't taken in.)
        els[me].unread |= found.cut || found.unknown;
        capped |= found.cut;
        let mut holds_words = Vec::new();
        for el in found.kids {
            if els.len() >= ELEMENTS {
                els[me].unread = true;
                capped = true;
                break;
            }
            if el.offscreen || !meets(&el.rect, &view) {
                continue;
            }
            let its = els.len();
            if descend(el.kind) {
                queue.push_back(its);
            } else if takes_in(el.kind) || el.kind == UIA_EditControlTypeId.0 {
                holds_words.push(its);
            }
            els.push(el);
        }
        // What is in its links and buttons comes in one call for all of them, where that one isn't long itself.
        let (fields, links): (Vec<usize>, Vec<usize>) = holds_words.into_iter().partition(|k| els[*k].kind == UIA_EditControlTypeId.0);
        for k in fields {
            let field = els[k].element.clone();
            if late() {
                (els[k].unread, capped) = (true, true);
            } else if let Ok(first) = asker.one(k, |uia| uia.walker.GetFirstChildElementBuildCache(&field, &uia.page)) {
                els[k].worded = first.is_some();
            }
        }
        let many = sizes.0.get(&els[me].id) == Some(&Size::Many);
        let mut words: HashMap<u64, Vec<IUIAutomationElement>> = HashMap::new();
        if !many && !links.is_empty() && !late() {
            let of = els[me].element.clone();
            for k in asker.all(&of, &uia.words, &uia.page_with).unwrap_or_default() {
                words.insert(el_of(&k, None, false).id, cached_children(&k));
            }
        }
        for k in links {
            let its = if many && !late() { asker.all(&els[k].element.clone(), &uia.onscreen, &uia.page).ok() } else { words.remove(&els[k].id) };
            // (Without its words nobody knows whether it is drawn as a box.)
            let Some(its) = its else {
                els[k].unread = true;
                capped |= late();
                continue;
            };
            for word in its {
                let el = el_of(&word, Some(k), false);
                if !el.offscreen && meets(&el.rect, &view) {
                    if els.len() >= ELEMENTS {
                        (els[k].unread, capped) = (true, true);
                        break;
                    }
                    els.push(el);
                }
            }
        }
    }
    if !capped {
        let there: HashSet<u64> = els.iter().map(|e| e.id).collect();
        sizes.0.retain(|id, _| there.contains(id));
    }
    Ok(Some(Read {
        els,
        calls: asker.calls,
        longest: asker.longest,
        capped,
        late: capped && late(),
        pointed: asker.pointed,
        #[cfg(test)]
        came: asker.came,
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

    /// Pages with one list of so many rows, eleven of them on screen, in a browser of their own: one read tells of all that shows,
    /// within its time, from the first on, however many there are; in the middle of the list too, with a head that stays, and with
    /// the rows in groups. One read a page may be cut short by its time (a browser is busy at times) if the next one, which the
    /// app makes soon, is whole. On a computer nobody works on: a window opens in front.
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
        // Rows, in how many groups, scrolled so far down, with a head that stays.
        let pages = [("30 rows", 30, 1, 0.0, false), ("3000 rows", 3000, 1, 0.0, false), ("20000 rows", 20_000, 1, 0.0, false), ("the middle of 20000 rows, under a head that stays", 20_000, 1, 0.5, true), ("the end of two groups of 10000 rows", 20_000, 2, 1.0, false)];
        let mut wrong = Vec::new();
        for (n, (name, rows, groups, down, head)) in pages.into_iter().enumerate() {
            let folder = std::env::temp_dir().join(format!("companions-long-list-{}-{n}", std::process::id()));
            std::fs::create_dir_all(&folder).unwrap();
            let file = folder.join("list.html");
            let row = "`<li><a href=\"#${i}\">Row ${i}</a> of the list</li>`";
            let script = format!(
                "const rows = Array.from({{ length: {rows} }}, (_, i) => {row}), each = {rows} / {groups}; \
                 list.innerHTML = ({head} ? '<li class=head>The head</li>' : '') + ({groups} === 1 ? rows.join('') : Array.from({{ length: {groups} }}, (_, g) => `<li class=group><ul>${{rows.slice(g * each, (g + 1) * each).join('')}}</ul></li>`).join('')); \
                 list.scrollTop = {down} * (list.scrollHeight - list.clientHeight);"
            );
            let style = "body{margin:20px;font:16px sans-serif}ul{margin:0;padding:0;list-style:none}#list{height:360px;overflow:auto;border:1px solid #888}li{height:35px;border-bottom:1px solid #ccc}.group{height:auto;border:0}.head{position:sticky;top:0;background:#eee}";
            std::fs::write(&file, format!("<!doctype html><meta charset=utf-8><title>List</title><style>{style}</style><button>One</button><ul id=list></ul><script>{script}</script>")).unwrap();
            let mut child = std::process::Command::new(browser)
                .args(["--no-first-run", "--no-default-browser-check", "--mute-audio", "--disable-audio-output", "--window-position=20,20", "--window-size=900,700"])
                .arg(format!("--user-data-dir={}", folder.join("profile").display()))
                .arg(format!("--app=file:///{}", file.display().to_string().replace('\\', "/")))
                .spawn()
                .unwrap();
            // The page's tree is built after the first question: until the list is in it, and has its first row.
            let (started, mut found) = (Instant::now(), None);
            while found.is_none() && started.elapsed() < Duration::from_secs(60) {
                std::thread::sleep(Duration::from_millis(500));
                let Some(window) = window_of(child.id()) else { continue };
                found = unsafe {
                    let Ok(Some(doc)) = find_document(&uia, window) else { continue };
                    let list = uia.automation.CreatePropertyCondition(::windows::Win32::UI::Accessibility::UIA_ControlTypePropertyId, &::windows::Win32::System::Variant::VARIANT::from(UIA_ListControlTypeId.0)).unwrap();
                    let list = doc.FindFirstBuildCache(TreeScope_Children, &list, &uia.page).ok();
                    list.filter(|l| uia.walker.GetFirstChildElement(l).is_ok()).map(|l| (doc, l))
                };
            }
            let opened = started.elapsed().as_millis();
            let Some((doc, list)) = found else {
                wrong.push(format!("{name}: no list in the page"));
                let _ = child.kill();
                let _ = child.wait();
                continue;
            };
            let edges = |e: Result<IUIAutomationElement>| e.map(|e| unsafe { el_of(&e, None, false).rect }).ok();
            unsafe {
                println!("{name}, after {opened} ms: {:?}, its first {:?}, its last {:?}", el_of(&list, None, false).rect, edges(uia.walker.GetFirstChildElementBuildCache(&list, &uia.page)), edges(uia.walker.GetLastChildElementBuildCache(&list, &uia.page)));
            }
            // What the page had to be asked for all of them, as it was before: how long that takes, and how many rows it says show.
            let t = Instant::now();
            let all = unsafe { list.FindAllBuildCache(TreeScope_Children, &uia.onscreen, &uia.page).and_then(|l| l.Length()) };
            println!("  one call for those on screen in it: {all:?} in {} ms", t.elapsed().as_millis());
            let (mut sizes, mut late) = (Sizes::default(), Vec::new());
            for k in 0..9 {
                let t = Instant::now();
                let read = unsafe { read(&uia, &doc, &whole, &mut sizes) }.expect("an answer").expect("the page shows");
                let took = t.elapsed();
                let links = read.els.iter().filter(|e| takes_in(e.kind) && !e.unread).count();
                let unread = read.els.iter().filter(|e| e.unread).count();
                println!("  read {k}: {} elements of {} that came, {links} links and buttons, {} calls in {} ms, the longest {} ms{}{}", read.els.len(), read.came, read.calls, took.as_millis(), read.longest.as_millis(), if read.capped { ", cut short" } else { "" }, if unread > 0 { ", some unread" } else { "" });
                // (The button, and ten or eleven rows, one of them behind the head.)
                if read.late || took > TIME {
                    late.push(k);
                } else if read.capped || unread > 0 || !(11..=13).contains(&links) || read.came > 200 {
                    wrong.push(format!("{name}, read {k}"));
                }
                std::thread::sleep(Duration::from_millis(200));
            }
            if late.len() > 1 || late == [8] {
                wrong.push(format!("{name}, cut short by their time or over it: reads {late:?}"));
            }
            let _ = child.kill();
            let _ = child.wait();
            std::thread::sleep(Duration::from_secs(1));
            let _ = std::fs::remove_dir_all(&folder);
        }
        assert!(wrong.is_empty(), "not all of it, or not in time: {wrong:?}");
    }
}

//! What becomes of the places in a page when another tab comes in front (`Looker::follow_tab`). The live part opens browsers and presses keys, so it runs on
//! a computer nobody works on (`rust: live_another_tab_in_front` in `.github/workflows/soak.yml`).
//!
//! It prints for each browser, on the mains and on battery: the places told before the switch and every tenth of a second after it,
//! what the page behind answers all that time, from when on the window shows another page, and what the browser tells of by itself.
//! These are WinEvents, which the app hears. UI Automation's own events a browser may send only while somebody listens to them, so
//! they are heard in one more switch at the end, which nothing is judged by. Then the calls of the finder in 10 s with a page that is
//! still, ten switches in ten seconds, and a title that changes every second.

use std::cell::{Cell, RefCell};
use std::collections::HashMap;
use std::path::Path;
use std::rc::Rc;
use std::sync::{mpsc, Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use ::windows::core::{implement, Error, Interface, Ref, Result, HRESULT};
use ::windows::Win32::Foundation::HWND;
use ::windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED, SAFEARRAY};
use ::windows::Win32::System::SystemInformation::GetTickCount;
use ::windows::Win32::System::Variant::VARIANT;
use ::windows::Win32::UI::Accessibility::{
    IUIAutomationElement, IUIAutomationEventHandler, IUIAutomationEventHandler_Impl, IUIAutomationFocusChangedEventHandler,
    IUIAutomationFocusChangedEventHandler_Impl, IUIAutomationPropertyChangedEventHandler, IUIAutomationPropertyChangedEventHandler_Impl,
    IUIAutomationStructureChangedEventHandler, IUIAutomationStructureChangedEventHandler_Impl, SetWinEventHook, StructureChangeType,
    TreeScope_Subtree, UIA_AsyncContentLoadedEventId, UIA_DocumentControlTypeId, UIA_ImageControlTypeId, UIA_IsOffscreenPropertyId,
    UIA_LayoutInvalidatedEventId, UIA_NamePropertyId, UIA_SelectionItemIsSelectedPropertyId, UIA_SelectionItem_ElementSelectedEventId,
    UIA_ValueValuePropertyId, UnhookWinEvent, HWINEVENTHOOK, UIA_CONTROLTYPE_ID, UIA_EVENT_ID, UIA_E_TIMEOUT, UIA_PROPERTY_ID,
};
use ::windows::Win32::UI::Input::KeyboardAndMouse::{SendInput, INPUT, VK_CONTROL, VK_TAB};
use ::windows::Win32::UI::WindowsAndMessaging::{
    GetForegroundWindow, PeekMessageW, CHILDID_SELF, EVENT_MAX, EVENT_MIN, EVENT_OBJECT_CREATE, EVENT_OBJECT_DESTROY, EVENT_OBJECT_FOCUS,
    EVENT_OBJECT_HIDE, EVENT_OBJECT_LOCATIONCHANGE, EVENT_OBJECT_NAMECHANGE, EVENT_OBJECT_PARENTCHANGE, EVENT_OBJECT_REORDER,
    EVENT_OBJECT_SELECTION, EVENT_OBJECT_SHOW, EVENT_OBJECT_STATECHANGE, EVENT_OBJECT_VALUECHANGE, MSG, OBJID_WINDOW, PM_REMOVE,
    WINEVENT_OUTOFCONTEXT,
};

use super::super::covered::Answer;
use super::super::two_tabs::{COUNTS, LINES, NONE};
use super::super::windows::{class_name, watch, DpiScope, Watcher};
use super::super::{AppParts, AppWindow, AppsPace, On, Rect, Snapshot, Spot, SpotRules, WatchOptions};
use super::controls::Web;
use super::live::{comes_forward, installed_browsers, kind, stroke, through_browsers, title, Shown, STEP};
use super::page::{Pages, Read, Sizes};
use super::uia::{el_of, pid_of, El, Program, Uia};
use super::{page, take_stats, AppsControl, Cadence, Heard, Looker, Seen, UNASKED};

// ---------- a browser that isn't there: what it answers is made up, all else is as in the app ----------

/// Its window, what shows a page in it, and where the picture on each of its two pages is: there is a place on top of it.
const WINDOW: Rect = Rect::new(100, 100, 1100, 800);
const VIEW: Rect = Rect::new(100, 190, 1100, 800);
const PICTURES: [Rect; 2] = [Rect::new(300, 400, 700, 580), Rect::new(300, 300, 700, 480)];

/// The runtime ids of one of the pages and of its picture.
fn ids(page: usize) -> [u64; 2] {
    [1, 2].map(|k| 10 * (page as u64 + 1) + k)
}

struct Browser {
    /// Any element: only what is told of it here counts.
    element: IUIAutomationElement,
    /// Which of the pages is in front.
    front: Cell<usize>,
    /// It doesn't answer in time, or has no page for a moment.
    stuck: Cell<bool>,
    none: Cell<bool>,
    /// How often it was asked for its page, and how often one was read.
    asked: Cell<usize>,
    reads: Cell<usize>,
}

impl Browser {
    fn element(&self, kind: UIA_CONTROLTYPE_ID, id: u64, rect: Rect, parent: Option<usize>) -> El {
        El {
            kind: kind.0,
            rect,
            parent,
            offscreen: false,
            password: false,
            has_text: false,
            searchy: false,
            class: String::new(),
            web: None,
            unread: false,
            worded: false,
            id,
            element: self.element.clone(),
        }
    }

    /// How often it was asked for its page, and how often one was read.
    fn calls(&self) -> (usize, usize) {
        (self.asked.get(), self.reads.get())
    }
}

impl Pages for Browser {
    unsafe fn document(&self, _: HWND) -> Result<Option<(IUIAutomationElement, u64)>> {
        self.asked.set(self.asked.get() + 1);
        if self.stuck.get() {
            return Err(Error::from_hresult(HRESULT(UIA_E_TIMEOUT as i32)));
        }
        Ok((!self.none.get()).then(|| (self.element.clone(), ids(self.front.get())[0])))
    }

    unsafe fn read(&self, _: &IUIAutomationElement, _: &Rect, _: &mut Sizes) -> Result<Option<Read>> {
        self.reads.set(self.reads.get() + 1);
        let [page, picture] = ids(self.front.get());
        let els = vec![
            self.element(UIA_DocumentControlTypeId, page, VIEW, None),
            self.element(UIA_ImageControlTypeId, picture, PICTURES[self.front.get()], Some(0)),
        ];
        Ok(Some(Read { els, calls: 2, longest: Duration::ZERO, capped: false, late: false, pointed: false, came: 2 }))
    }

    unsafe fn at(&self, parts: &HashMap<u64, usize>, x: i32, y: i32) -> Result<Option<Answer>> {
        // (The page whose parts these are, also when it is behind.)
        let picture = PICTURES[usize::from(parts.contains_key(&ids(1)[0]))];
        let on_it = (picture.left..picture.right).contains(&x) && (picture.top..picture.bottom).contains(&y);
        Ok(Some(if on_it { Answer { part: 1, rect: picture, named: true } } else { Answer { part: 0, rect: VIEW, named: true } }))
    }
}

/// That browser, a finder that has read its first page, and the screen with its window in front.
fn browser() -> (Rc<Browser>, Looker, Snapshot) {
    // SAFETY: COM is initialized for this thread.
    let (uia, element) = unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let uia = Uia::new().expect("UI Automation");
        let element = uia.automation.GetRootElement().expect("the desktop");
        (uia, element)
    };
    let made = Rc::new(Browser { element, front: Cell::new(0), stuck: Cell::new(false), none: Cell::new(false), asked: Cell::new(0), reads: Cell::new(0) });
    let mut looker = Looker::new(uia, AppParts { desktop: false, taskbar: false, ..AppParts::ALL }, AppsControl::default());
    looker.pages = Rc::clone(&made) as Rc<dyn Pages>;
    // (No process has this number.)
    let window = AppWindow { id: 5, pid: u32::MAX, owner: "browser.exe".into(), class: "App".into(), bounds: WINDOW, z: 1, in_parts: None };
    let program = Program { exe: "browser.exe".into(), name: "Browser".into(), out_of_reach: false };
    looker.programs.made_up(window.pid, program.clone());
    looker.seen.insert(window.id, Seen { web: Some(Web::Chromium), ..Seen::new(WINDOW, program) });
    let snap = Snapshot { windows: vec![window], foreground: Some(5), ..Snapshot::default() };
    assert_eq!((pass(&mut looker, &snap, false), made.calls()), (vec![400], (1, 1)));
    (made, looker, snap)
}

/// The finder's next wake-up, with another title of the window or without. On which pictures there are places then (their tops).
fn pass(looker: &mut Looker, snap: &Snapshot, titled: bool) -> Vec<i32> {
    let heard = Heard { titled: titled.then_some(5).into_iter().collect(), ..Heard::default() };
    // SAFETY: `browser` initialized COM for this thread.
    unsafe { looker.pass(snap, &heard, &Cadence::at(AppsPace::Mains).unwrap()) };
    let found = looker.found(snap);
    let there = |y: i32| found.pages.get(&5).is_some_and(|p| p.placed.spots.iter().any(|s| s.y == y));
    PICTURES.iter().map(|p| p.top).filter(|y| there(*y)).collect()
}

/// As if so much more time had passed since the finder noticed another page.
fn later(looker: &mut Looker, by: Duration) {
    looker.seen.get_mut(&5).unwrap().page.as_mut().unwrap().tab.later(by);
}

#[test]
fn another_tab_in_front_takes_the_places_of_the_page_behind_and_its_own_come_a_moment_later() {
    let (made, mut looker, snap) = browser();
    assert_eq!((pass(&mut looker, &snap, true), made.calls()), (vec![400], (2, 1)), "another title of the same page");
    made.front.set(1);
    assert_eq!((pass(&mut looker, &snap, false), made.calls()), (vec![400], (2, 1)), "nothing says that it may be another one");
    assert_eq!((pass(&mut looker, &snap, true), made.calls()), (vec![], (3, 1)));
    // Nobody is asked anything until the title has stayed the same for a moment.
    later(&mut looker, Duration::from_secs(1));
    assert_eq!((pass(&mut looker, &snap, false), made.calls()), (vec![], (3, 1)));
    later(&mut looker, Duration::from_secs(1));
    assert_eq!((pass(&mut looker, &snap, false), made.calls()), (vec![300], (4, 2)));
    assert_eq!((pass(&mut looker, &snap, true), made.calls()), (vec![300], (5, 2)));
    assert_eq!((pass(&mut looker, &snap, false), made.calls()), (vec![300], (5, 2)), "asked once for one title");
}

#[test]
fn a_page_that_changes_without_another_title_is_noticed_after_a_while() {
    let (made, mut looker, snap) = browser();
    let unasked = |looker: &mut Looker| looker.seen.get_mut(&5).unwrap().page.as_mut().unwrap().asked = Some(Instant::now() - UNASKED);
    unasked(&mut looker);
    assert_eq!((pass(&mut looker, &snap, false), made.calls()), (vec![400], (2, 1)), "the same page");
    made.front.set(1);
    assert_eq!((pass(&mut looker, &snap, false), made.calls()), (vec![400], (2, 1)), "asked a moment ago");
    unasked(&mut looker);
    assert_eq!((pass(&mut looker, &snap, false), made.calls()), (vec![], (3, 1)));
    later(&mut looker, Duration::from_secs(2));
    assert_eq!((pass(&mut looker, &snap, false), made.calls()), (vec![300], (4, 2)));
}

#[test]
fn without_another_title_a_page_keeps_its_places_while_nobody_can_say_what_the_window_shows() {
    let (made, mut looker, snap) = browser();
    let seen = |looker: &mut Looker, alone: bool| {
        let seen = looker.seen.get_mut(&5).unwrap();
        seen.rest_until = alone.then(|| Instant::now() + Duration::from_secs(60));
        seen.page.as_mut().unwrap().asked = Some(Instant::now() - UNASKED);
    };
    // Its tree has no page for a moment.
    made.none.set(true);
    seen(&mut looker, false);
    assert_eq!((pass(&mut looker, &snap, false), made.calls()), (vec![400], (2, 1)));
    // After another title that counts.
    assert_eq!((pass(&mut looker, &snap, true), made.calls()), (vec![], (3, 1)));
    // While the window is left alone nobody is asked, but at once after that.
    let (made, mut looker, snap) = browser();
    assert_eq!((pass(&mut looker, &snap, true), made.calls()), (vec![400], (2, 1)));
    seen(&mut looker, true);
    std::thread::sleep(Duration::from_millis(850));
    assert_eq!((pass(&mut looker, &snap, false), made.calls()), (vec![400], (2, 1)));
    looker.seen.get_mut(&5).unwrap().rest_until = None;
    assert_eq!((pass(&mut looker, &snap, false), made.calls()), (vec![400], (3, 1)));
}

#[test]
fn a_title_while_the_window_is_left_alone_takes_the_places_and_nobody_is_asked() {
    let (made, mut looker, snap) = browser();
    looker.seen.get_mut(&5).unwrap().rest_until = Some(Instant::now() + Duration::from_secs(60));
    assert_eq!((pass(&mut looker, &snap, false), made.calls()), (vec![400], (1, 1)));
    assert_eq!((pass(&mut looker, &snap, true), made.calls()), (vec![], (1, 1)));
    looker.seen.get_mut(&5).unwrap().rest_until = None;
    later(&mut looker, Duration::from_secs(2));
    assert_eq!((pass(&mut looker, &snap, false), made.calls()), (vec![400], (2, 2)));
}

#[test]
fn a_browser_that_does_not_answer_in_time_is_left_alone_and_its_page_has_no_places_meanwhile() {
    let (made, mut looker, snap) = browser();
    made.stuck.set(true);
    assert_eq!((pass(&mut looker, &snap, true), made.calls(), looker.seen[&5].strikes), (vec![], (2, 1), 1));
    assert_eq!((pass(&mut looker, &snap, true), made.calls()), (vec![], (2, 1)));
    made.stuck.set(false);
    looker.seen.get_mut(&5).unwrap().rest_until = None;
    assert_eq!((pass(&mut looker, &snap, false), made.calls()), (vec![400], (3, 2)));
}

#[test]
fn a_page_whose_title_never_rests_has_places_a_few_seconds_after_it_came_in_front() {
    let (made, mut looker, snap) = browser();
    // Every second another title, from the switch on.
    made.front.set(1);
    assert!(pass(&mut looker, &snap, true).is_empty());
    for k in 1..4 {
        later(&mut looker, Duration::from_secs(1));
        assert_eq!((pass(&mut looker, &snap, true), made.reads.get()), (vec![], 1), "{k} s");
    }
    // Its own now, and they stay.
    for k in 4..9 {
        later(&mut looker, Duration::from_secs(1));
        assert_eq!((pass(&mut looker, &snap, true), made.reads.get()), (vec![300], 2), "{k} s");
    }
}

// ---------- browsers that are there ----------

/// So soon after the switch no place of the page behind is told any more.
const SOON: u128 = 1000;
/// So long it is watched at most, and so long after the last place.
const WATCHED: Duration = Duration::from_secs(25);
const NONE_FOR: u128 = 2000;
const POLL: Duration = Duration::from_millis(100);

/// A browser's window with the app looking at it, windows and events and all, and an eye of our own beside it.
struct Finder<'a> {
    shown: &'a Shown,
    window: HWND,
    control: AppsControl,
    now: Arc<Mutex<Snapshot>>,
    uia: Uia,
    _watcher: Watcher,
}

/// A page as a look of our own finds it.
struct Page {
    doc: IUIAutomationElement,
    id: u64,
    view: Rect,
}

impl Finder<'_> {
    fn on<'a>(shown: &'a Shown, program: &str) -> Finder<'a> {
        let window = comes_forward(shown);
        let control = AppsControl::default();
        control.set_rules(SpotRules::default().with_pages([program]));
        let now: Arc<Mutex<Snapshot>> = Default::default();
        let latest = Arc::clone(&now);
        let apps = Some(AppParts { desktop: false, taskbar: false, ..AppParts::ALL });
        let watcher = watch(WatchOptions { apps, control: control.clone() }, move |snap| *latest.lock().unwrap() = snap.clone());
        let started = Instant::now();
        let uia = loop {
            // SAFETY: the test's thread has COM initialized.
            match unsafe { Uia::new() } {
                Ok(uia) => break uia,
                Err(e) => println!("  UI Automation can't be made {} ms after the watcher's start: {e:?}", started.elapsed().as_millis()),
            }
            assert!(started.elapsed().as_secs() < 10, "UI Automation can't be made");
            thread::sleep(POLL);
        };
        Finder { shown, window, control, now, uia, _watcher: watcher }
    }

    /// The places the app tells of in this part of the window now.
    fn places(&self, view: &Rect) -> Vec<Spot> {
        let snap = self.now.lock().unwrap();
        let on = On::Window(self.window.0 as usize as u64);
        snap.spots.iter().filter(|s| s.on == on && s.y > view.top + 2 && s.y < view.bottom).cloned().collect()
    }

    /// The page the window shows, looked for from the window down.
    fn page(&self) -> Option<Page> {
        // SAFETY: the test's thread has COM initialized.
        unsafe {
            let doc = page::find_document(&self.uia, self.window).ok()??;
            let el = el_of(&doc, None, false);
            Some(Page { doc, id: el.id, view: el.rect })
        }
    }

    /// The page with this title, once it is in front and has places; for so many seconds at most.
    fn with_places(&self, titled: impl Fn(&str) -> bool, seconds: u64) -> Option<Page> {
        let started = Instant::now();
        while started.elapsed().as_secs() < seconds {
            if titled(&title(self.window)) {
                if let Some(page) = self.page().filter(|p| !self.places(&p.view).is_empty()) {
                    return Some(page);
                }
            }
            thread::sleep(POLL * 3);
        }
        None
    }

    /// What a page says of itself.
    fn says(&self, page: &Page) -> String {
        // SAFETY: as above.
        match unsafe { page.doc.BuildUpdatedCache(&self.uia.page) } {
            Ok(doc) => {
                // SAFETY: as above.
                let el = unsafe { el_of(&doc, None, false) };
                format!("{} {:?}", if el.offscreen { "off screen," } else { "on screen," }, el.rect)
            }
            Err(e) => format!("error {:#010x}", e.code().0),
        }
    }

    /// Its window is the one in front, where the keys go.
    fn forward(&self) {
        // SAFETY: a query.
        if unsafe { GetForegroundWindow() } != self.window {
            println!("  another window is in front");
            comes_forward(self.shown);
        }
    }

    /// Control and Tab: the next tab. All of it in one call, so that nothing comes between and no key stays down.
    fn next_tab(&self) {
        let strokes = [(VK_CONTROL, true), (VK_TAB, true), (VK_TAB, false), (VK_CONTROL, false)].map(|(key, down)| stroke(key, down));
        // SAFETY: a query, and live locals with their size.
        unsafe {
            assert_eq!(GetForegroundWindow(), self.window, "another window is in front: it gets no keys");
            let size = std::mem::size_of::<INPUT>() as i32;
            if SendInput(&strokes, size) as usize != strokes.len() {
                SendInput(&strokes[2..], size); // what did go down
                panic!("Windows takes no keys from here");
            }
        }
    }
}

/// The title of one of the pages. (The one that counts has a number after it, and Edge says how many tabs there are.)
fn lines(title: &str) -> bool {
    title.starts_with("Lines") && !counts(title)
}

fn none(title: &str) -> bool {
    title.starts_with("None")
}

fn counts(title: &str) -> bool {
    title.strip_prefix("Lines ").is_some_and(|rest| rest.starts_with(|c: char| c.is_ascii_digit()))
}

// ---------- what the browser tells of ----------

/// What was told in this order, each kind of thing once: when for the first and for the last time, and how often.
fn print(told: impl IntoIterator<Item = (i64, String)>) {
    let mut kinds: Vec<(String, i64, i64, usize)> = Vec::new();
    for (ms, what) in told {
        match kinds.iter_mut().find(|k| k.0 == what) {
            Some((_, first, last, times)) => (*first, *last, *times) = ((*first).min(ms), (*last).max(ms), *times + 1),
            None => kinds.push((what, ms, ms, 1)),
        }
    }
    for (what, first, last, times) in kinds {
        println!("  {first:>5} ms: {what}{}", if times > 1 { format!(", {times} times until {last} ms") } else { String::new() });
    }
}

/// A WinEvent: the system's time of it, which one, of which window and its class, and whether of the window itself.
type Event = (u32, u32, usize, String, bool);

thread_local! {
    static HEARD: RefCell<Vec<Event>> = const { RefCell::new(Vec::new()) };
}

unsafe extern "system" fn heard(_: HWINEVENTHOOK, event: u32, of: HWND, object: i32, child: i32, _: u32, at: u32) {
    let class = if of.is_invalid() { "no window".into() } else { class_name(of) };
    let itself = object == OBJID_WINDOW.0 && child == CHILDID_SELF as i32;
    HEARD.with_borrow_mut(|h| h.push((at, event, of.0 as usize, class, itself)));
}

/// Hears all WinEvents of one process on this thread for as long as it lives.
struct Hook(HWINEVENTHOOK);

impl Hook {
    fn on(pid: u32) -> Hook {
        // SAFETY: the function lives as long as the program, and the hook is taken away in `drop`.
        let hook = unsafe { SetWinEventHook(EVENT_MIN, EVENT_MAX, None, Some(heard), pid, 0, WINEVENT_OUTOFCONTEXT) };
        assert!(!hook.is_invalid(), "WinEvents can't be heard");
        Hook(hook)
    }
}

impl Drop for Hook {
    fn drop(&mut self) {
        // SAFETY: a hook of this thread's.
        let _ = unsafe { UnhookWinEvent(self.0) };
    }
}

/// So long what this thread hears comes in (`heard` runs in here).
fn listen(time: Duration) {
    let (started, mut msg) = (Instant::now(), MSG::default());
    while started.elapsed() < time {
        // SAFETY: this thread's own queue, into a live local.
        while unsafe { PeekMessageW(&mut msg, None, 0, 0, PM_REMOVE) }.as_bool() {}
        thread::sleep(Duration::from_millis(10));
    }
}

fn event_name(event: u32) -> String {
    let name = match event {
        EVENT_OBJECT_CREATE => "made",
        EVENT_OBJECT_DESTROY => "gone",
        EVENT_OBJECT_SHOW => "shown",
        EVENT_OBJECT_HIDE => "hidden",
        EVENT_OBJECT_REORDER => "another order",
        EVENT_OBJECT_FOCUS => "the focus",
        EVENT_OBJECT_SELECTION => "selected",
        EVENT_OBJECT_STATECHANGE => "another state",
        EVENT_OBJECT_LOCATIONCHANGE => "another place",
        EVENT_OBJECT_NAMECHANGE => "another name",
        EVENT_OBJECT_VALUECHANGE => "another value",
        EVENT_OBJECT_PARENTCHANGE => "another parent",
        _ => return format!("event {event:#x}"),
    };
    name.into()
}

/// What UI Automation told of. It comes on threads of its own.
type Notes = Arc<Mutex<Vec<(Instant, String)>>>;

#[implement(
    IUIAutomationEventHandler,
    IUIAutomationPropertyChangedEventHandler,
    IUIAutomationStructureChangedEventHandler,
    IUIAutomationFocusChangedEventHandler
)]
struct Handler(Notes);

impl Handler {
    fn note(&self, what: String, of: Ref<'_, IUIAutomationElement>) -> Result<()> {
        // SAFETY: an element with what `Uia::one` asks for, alive for the call.
        let of = of.as_ref().map(|e| unsafe { el_of(e, None, true) });
        let of = of.map_or("nothing".into(), |el| format!("{} ({})", kind(el.kind), el.class));
        self.0.lock().unwrap().push((Instant::now(), format!("{what} of {of}")));
        Ok(())
    }
}

impl IUIAutomationEventHandler_Impl for Handler_Impl {
    fn HandleAutomationEvent(&self, sender: Ref<'_, IUIAutomationElement>, event: UIA_EVENT_ID) -> Result<()> {
        self.note(format!("UI Automation's event {}", event.0), sender)
    }
}

impl IUIAutomationPropertyChangedEventHandler_Impl for Handler_Impl {
    fn HandlePropertyChangedEvent(&self, sender: Ref<'_, IUIAutomationElement>, property: UIA_PROPERTY_ID, _: &VARIANT) -> Result<()> {
        self.note(format!("UI Automation's property {}", property.0), sender)
    }
}

impl IUIAutomationStructureChangedEventHandler_Impl for Handler_Impl {
    fn HandleStructureChangedEvent(&self, sender: Ref<'_, IUIAutomationElement>, change: StructureChangeType, _: *const SAFEARRAY) -> Result<()> {
        self.note(format!("UI Automation's change {} in what there is", change.0), sender)
    }
}

impl IUIAutomationFocusChangedEventHandler_Impl for Handler_Impl {
    fn HandleFocusChangedEvent(&self, sender: Ref<'_, IUIAutomationElement>) -> Result<()> {
        self.note("UI Automation's focus".into(), sender)
    }
}

/// Hears UI Automation's events in this window, until `RemoveAllEventHandlers`.
///
/// # Safety
/// On a thread with COM initialized.
unsafe fn listen_to_all(uia: &Uia, window: HWND, notes: &Notes) -> Result<()> {
    let (its, with, all) = (&uia.automation, &uia.one, TreeScope_Subtree);
    let root = its.ElementFromHandle(window)?;
    let handler: IUIAutomationEventHandler = Handler(Arc::clone(notes)).into();
    for event in [UIA_SelectionItem_ElementSelectedEventId, UIA_LayoutInvalidatedEventId, UIA_AsyncContentLoadedEventId] {
        its.AddAutomationEventHandler(event, &root, all, with, &handler)?;
    }
    let properties = [UIA_NamePropertyId, UIA_ValueValuePropertyId, UIA_IsOffscreenPropertyId, UIA_SelectionItemIsSelectedPropertyId];
    its.AddPropertyChangedEventHandlerNativeArray(&root, all, with, &handler.cast::<IUIAutomationPropertyChangedEventHandler>()?, &properties)?;
    its.AddStructureChangedEventHandler(&root, all, with, &handler.cast::<IUIAutomationStructureChangedEventHandler>()?)?;
    its.AddFocusChangedEventHandler(with, &handler.cast::<IUIAutomationFocusChangedEventHandler>()?)
}

// ---------- the switch ----------

/// Switches from this page to the next tab, the one without lines. After how many ms no place in it was told any more; None: some were
/// to the end, or no other tab came in front. `all`: UI Automation's events are heard, too.
fn switched(finder: &Finder, page: &Page, all: bool) -> Option<u128> {
    let notes = Notes::default();
    if all {
        // SAFETY: the test's thread has COM initialized.
        if let Err(e) = unsafe { listen_to_all(&finder.uia, finder.window, &notes) } {
            println!("  not all of UI Automation's events can be heard: {e}");
        }
    }
    finder.forward();
    // SAFETY: a query on a window handle.
    let _hook = Hook::on(unsafe { pid_of(finder.window) });
    HEARD.take();
    // SAFETY: no arguments.
    let (start, tick) = (Instant::now(), unsafe { GetTickCount() });
    let (mut last, mut away, mut another, mut gone) = (None, None, None, None);
    finder.next_tab();
    while start.elapsed() < WATCHED {
        // (Which ones: how low, and from where to where.)
        let mut places: Vec<(i32, i32, i32, bool)> = finder.places(&page.view).iter().map(|s| (s.y, s.x1, s.x2, s.by_hand)).collect();
        places.sort();
        let ms = start.elapsed().as_millis();
        let now = (places, finder.says(page));
        if last.as_ref() != Some(&now) {
            println!("  {ms:>5} ms: {} places told, {:?}; the page behind says {}", now.0.len(), now.0, now.1);
            last = Some(now);
        }
        let its = title(finder.window);
        if away.is_none() && !lines(&its) {
            away = Some(start.elapsed().as_millis());
            println!("  {:>5} ms: the window's title is {its:?}", start.elapsed().as_millis());
        }
        if another.is_none() && finder.page().is_some_and(|p| p.id != page.id) {
            another = Some(start.elapsed().as_millis());
            println!("  {:>5} ms: the window shows another page", start.elapsed().as_millis());
        }
        gone = if last.as_ref().is_some_and(|l| l.0.is_empty()) { gone.or(Some(ms)) } else { None };
        if gone.is_some_and(|g| ms >= g + NONE_FOR) {
            break;
        }
        listen(POLL);
    }
    if all {
        // SAFETY: as above.
        let _ = unsafe { finder.uia.automation.RemoveAllEventHandlers() };
    }
    let its = finder.window.0 as usize;
    print(HEARD.take().into_iter().map(|(at, event, of, class, itself)| {
        let part = if itself { "" } else { "something in " };
        let whose = if of == its { "the window".into() } else { format!("a {class}") };
        (at.wrapping_sub(tick) as i32 as i64, format!("{} of {part}{whose}", event_name(event)))
    }));
    print(std::mem::take(&mut *notes.lock().unwrap()).into_iter().map(|(at, what)| (at.saturating_duration_since(start).as_millis() as i64, what)));
    println!("  another title from {away:?} ms and another page from {another:?} ms on, none of these places from {gone:?} ms on");
    gone.filter(|_| away.is_some())
}

/// What the finder did in each of so many times 10 s, as it counts that itself; `each` is told of every second.
fn costs(what: &str, times: usize, mut each: impl FnMut(u64)) {
    // (The numbers up to the next time they are told belong to what was before.)
    let started = Instant::now();
    take_stats();
    while started.elapsed().as_secs() < 12 && take_stats().is_none() {
        thread::sleep(POLL / 2);
    }
    println!("\n  {what}:");
    let (started, mut next, mut told) = (Instant::now(), 0, 0);
    while told < times && started.elapsed().as_secs() < 12 * times as u64 {
        if started.elapsed().as_secs() >= next {
            each(next);
            next += 1;
        }
        if let Some(s) = take_stats() {
            told += 1;
            let page: u64 = s["windows"].as_array().into_iter().flatten().filter_map(|w| w["page"]["calls"].as_u64()).sum();
            println!("    {} calls to read pages, {} times, in {} ms; {page} calls into the page that is there now, with the questions what lies over it; {} ms in all", s["page_calls"], s["page_reads"], s["page_ms"], s["uia_ms"]);
        }
        thread::sleep(POLL / 2);
    }
}

/// One browser through all of it, telling of each step as it begins. What isn't as it should be.
fn through_tabs(browser: &Path, program: &str, tell: &mpsc::Sender<String>) -> Vec<String> {
    let begins = |step: &str| tell.send(format!("{program}: {step}")).unwrap();
    let mut wrong = Vec::new();
    println!("\n==== {program}");
    begins("opening");
    let shown = Shown::open(browser, &format!("tabs-{program}"), LINES, "");
    let finder = Finder::on(&shown, program);
    begins("the first page");
    if finder.with_places(lines, 40).is_none() {
        return vec![format!("{program}: the page has no places")];
    }
    begins("a second tab");
    shown.another_tab("none", NONE);
    let started = Instant::now();
    while !none(&title(finder.window)) {
        if started.elapsed().as_secs() >= 20 {
            return vec![format!("{program}: no other tab opens in this window")];
        }
        thread::sleep(POLL);
    }
    // Back to the page with lines, and somebody on the widest of its places.
    let back = |name: &str| {
        begins(&format!("back to the page, {name}"));
        finder.forward();
        for _ in 0..3 {
            if !lines(&title(finder.window)) {
                finder.next_tab();
                thread::sleep(Duration::from_secs(1));
            }
        }
        let there = finder.with_places(lines, 60)?;
        let places = finder.places(&there.view);
        let on = places.iter().max_by_key(|s| (!s.by_hand, s.x2 - s.x1))?;
        let middle = (on.x1 + on.x2) / 2;
        finder.control.set_bodies(vec![Rect::new(middle - 12, on.y - 36, middle + 12, on.y)]);
        println!("\n  {name}: {} places in the page, somebody on the one at {} from {} to {}", places.len(), on.y, on.x1, on.x2);
        begins(name);
        thread::sleep(Duration::from_secs(3));
        Some(there)
    };
    for pace in [AppsPace::Mains, AppsPace::Battery] {
        let name = format!("{pace:?}");
        finder.control.set_pace(pace);
        let Some(there) = back(&name) else {
            wrong.push(format!("{program}, {name}: the page has no places when it is back in front"));
            continue;
        };
        let gone = switched(&finder, &there, false);
        finder.control.set_bodies(Vec::new());
        if gone.is_none_or(|ms| ms > SOON) {
            wrong.push(format!("{program}, {name}: another tab is in front, and the places of the one behind are told until {gone:?} ms after the switch"));
        }
    }

    finder.control.set_pace(AppsPace::Mains);
    if back("what it costs").is_none() {
        wrong.push(format!("{program}: the page has no places when it is back in front"));
        return wrong;
    }
    finder.control.set_bodies(Vec::new());
    costs("the page is still", 1, |_| {});
    begins("ten switches");
    finder.forward();
    costs("ten switches in ten seconds, then still", 2, |second| {
        if second < 10 {
            finder.next_tab();
        }
    });
    begins("the page that counts");
    shown.another_tab("counts", &format!("{LINES}{COUNTS}"));
    let started = Instant::now();
    if finder.with_places(counts, 40).is_none() {
        wrong.push(format!("{program}: the page whose title counts has no places"));
    }
    println!("\n  the page whose title counts has places {} ms after it was in front", started.elapsed().as_millis());
    begins("what the page that counts costs");
    costs("its title changes every second", 2, |_| {});

    if let Some(there) = back("with UI Automation's events") {
        switched(&finder, &there, true);
    }
    begins("closing");
    wrong
}

/// Between two tabs of each browser that is installed, with the keyboard: a second after another one is in front none of the places
/// of the one behind are told any more.
#[test]
#[ignore = "opens browsers and presses keys"]
fn live_another_tab_in_front() {
    let _dpi = DpiScope::per_monitor_v2();
    // SAFETY: COM is initialized for this thread, which ends with the test.
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    }
    through_browsers(installed_browsers, STEP, through_tabs);
}

//! What becomes of the places in a page when another tab comes in front, or while its app is left alone. The live part also shows
//! what the browser says meanwhile. It starts browsers, clicks and presses keys, so it runs on a Mac of GitHub's only
//! (`rust: live_another_tab_in_front` on macOS in `.github/workflows/soak.yml`).
//!
//! It prints for each browser, on the mains and on battery: the places told before the switch and every tenth of a second after it,
//! what the page behind answers all that time (a frame, an error, nothing), from when on the window shows another page, and what the
//! browser notifies of. Then the calls of the finder in 10 s with a page that is still, ten switches in ten seconds, and a title
//! that changes every second.

use std::cell::{Cell, RefCell};
use std::collections::HashMap;
use std::ffi::c_void;
use std::path::Path;
use std::ptr::NonNull;
use std::rc::Rc;
use std::time::{Duration, Instant};

use objc2_application_services::{AXError, AXObserver, AXUIElement, AXValueType};
use objc2_core_foundation::{kCFRunLoopDefaultMode, CFRetained, CFRunLoop, CFString, CGPoint, CGSize};
use objc2_core_graphics::{CGEvent, CGEventFlags, CGEventTapLocation};

use super::answers::{elements, kind};
use super::ax::{a_value, Answering, Name, Program};
use super::controls::{Depth, El, Read, Turn, Walk};
use super::full_screen::{begin, element, first_window, of, press, rows, seen_now, through_browsers, Browser};
use super::observe::Heard;
use super::tests::{in_page, win, with_page};
use super::{ax, page, run_loop_for, take_stats, App, AppParts, AppWindow, Application, Apps, AppsControl, Cadence, Element, Looker, On, Rect, Snapshot, Spot, Web};
use crate::system::spots::AppsPace;

/// A finder whose last look found a page in the window in front; the window, what holds the page, the page, and another tab's page.
/// (No process has any of them.)
fn known() -> (Looker, AppWindow, Snapshot, [Element; 4]) {
    let (mut looker, window, snap) = with_page(Web::Chromium { browser: true });
    let elements = [1, 2, 3, 4].map(|k| ax::some_element(i32::MAX as u32 - k));
    let [top, holder, page, _] = elements.clone().map(Some);
    let el = |role: &str, element: Option<Element>, parent: Option<usize>| El { element, ..El::new(role, "", window.bounds, parent) };
    let els = vec![
        el("AXWindow", top, None),
        el("AXGroup", holder, Some(0)),
        El { read: Read::Not, id: 7, ..el("AXWebArea", page, Some(1)) },
    ];
    looker.seen.get_mut(&5).unwrap().walk = Some(Walk::over(els, window.bounds, Depth::All, None));
    looker.look(&window, Depth::All);
    looker.seen.get_mut(&5).unwrap().web = 1;
    assert_eq!((in_page(&looker), looker.stats.looks), (1, 1));
    (looker, window, snap, elements)
}

#[test]
fn another_tab_in_front_takes_the_places_of_the_page_behind_which_is_asked_nothing_more() {
    let (mut looker, window, _, [top, holder, page, other]) = known();
    let mut calls = 0;
    // The places in the page, and the calls so far, with this page in front.
    let mut follow = |looker: &mut Looker, heard: &[(u32, Heard)], front: &Element| {
        looker.follow_tab(Some(5), heard, |of| {
            calls += 1;
            // The page itself would say that everything in it is where it was.
            assert!(*of == top || *of == holder, "a page is asked what it holds");
            Ok(vec![if *of == top { holder.clone() } else { front.clone() }])
        });
        (in_page(looker), calls)
    };
    let title = [(11, Heard::Title)];
    assert_eq!(follow(&mut looker, &[], &other), (1, 0), "nothing says that it may be another one");
    assert_eq!(follow(&mut looker, &title, &page), (1, 2), "another title of the same page");
    assert_eq!(follow(&mut looker, &title, &other), (0, 4));
    // The page behind isn't read again, and the window is looked at a moment later.
    let cadence = Cadence::at(AppsPace::Mains).unwrap();
    looker.window(&window, true, Depth::All, false, &cadence);
    assert_eq!((in_page(&looker), looker.stats.pages, looker.stats.looks), (0, 0, 1));
    looker.seen.get_mut(&5).unwrap().tab.looked(Instant::now() - Duration::from_secs(2));
    looker.window(&window, true, Depth::All, false, &cadence);
    assert_eq!((in_page(&looker), looker.stats.pages, looker.stats.looks), (0, 0, 2));
}

#[test]
fn a_page_has_no_places_while_its_app_is_left_alone_and_a_title_from_then_counts_afterwards() {
    let (mut looker, _, snap, [_, holder, _, other]) = known();
    looker.seen.get_mut(&5).unwrap().page.as_mut().unwrap().strikes = 2;
    looker.apps.get_mut(&11).unwrap().strike();
    looker.pass(&snap, &[(11, Heard::Title)], &Cadence::at(AppsPace::Mains).unwrap());
    // Nothing is asked meanwhile. How often the page itself didn't answer isn't forgotten.
    let page = looker.seen[&5].page.as_ref().map(|p| (p.strikes, p.read.is_some()));
    assert_eq!((in_page(&looker), page, looker.stats.pages), (0, Some((2, false)), 0));
    looker.apps.get_mut(&11).unwrap().rest_until = None;
    looker.follow_tab(Some(5), &[], |of| Ok(vec![if *of == holder { other.clone() } else { holder.clone() }]));
    assert!(looker.seen[&5].page.is_none() && looker.seen[&5].tab.behind());
}

/// Where the made-up browser has a place: on its address field, on the second page's picture, on the first one's, and on a field of its
/// own that lies over the page.
const LINES_OF: [i32; 4] = [151, 300, 400, 600];

/// Which of these there are now.
fn lines(looker: &Looker) -> [bool; 4] {
    LINES_OF.map(|y| looker.seen[&5].controls.iter().any(|s| s.y == y))
}

/// A finder that has read the window of a made-up browser with its first page in front, and which page is.
fn browser() -> (Answering, Rc<Cell<usize>>, Looker, Snapshot) {
    let (window, page) = (Rect::new(100, 100, 1100, 800), Rect::new(100, 190, 1100, 800));
    let its: Vec<(Element, &'static str, Rect)> = [
        ("AXWindow", window),
        ("AXToolbar", Rect::new(100, 140, 1100, 190)),
        ("AXTextField", Rect::new(300, LINES_OF[0], 900, 179)),
        ("AXGroup", page),
        ("AXTextField", Rect::new(150, LINES_OF[3], 450, 630)),
        ("AXWebArea", page),
        ("AXWebArea", page),
        ("AXImage", Rect::new(300, LINES_OF[2], 700, 580)),
        ("AXImage", Rect::new(300, LINES_OF[1], 700, 480)),
    ]
    .into_iter()
    .enumerate()
    .map(|(k, (role, at))| (ax::some_element(i32::MAX as u32 - 1 - k as u32), role, at))
    .collect();
    let (top, front) = (its[0].0.clone(), Rc::new(Cell::new(0)));
    let shown = Rc::clone(&front);
    let answering = Answering::with(move |el: &AXUIElement, name, _| {
        let k = its.iter().position(|(e, ..)| **e == *el).ok_or(AXError::InvalidUIElement)?;
        let holds = |which: &[usize]| elements(&which.iter().map(|&i| its[i].0.clone()).collect::<Vec<_>>());
        let (role, at) = (its[k].1, its[k].2);
        match name {
            Name::Role => kind(role),
            Name::Position => Ok(a_value(AXValueType::CGPoint, CGPoint { x: at.left as f64, y: at.top as f64 })),
            Name::Size => Ok(a_value(AXValueType::CGSize, CGSize { width: at.width() as f64, height: at.height() as f64 })),
            Name::Children if k == 0 => holds(&[1, 3, 4]),
            Name::Children if k == 1 => holds(&[2]),
            Name::Children if k == 3 => holds(&[5 + shown.get()]),
            Name::ElementsForSearch => holds(&[k + 2]),
            _ => Err(AXError::NoValue),
        }
    });
    let program = Program { bundle: "com.example.browser".into(), name: "Browser".into(), ..Program::default() };
    let mut looker = Looker::new(AppParts { desktop: false, taskbar: false, text: false, ..AppParts::ALL }, AppsControl::default());
    let app = App {
        web: Web::Chromium { browser: true },
        element: Application::new(i32::MAX as u32),
        windows: HashMap::from([(5, top)]),
        titles: Some((5, None)), // (no real app is to be heard)
        ..App::new(11, program.clone())
    };
    looker.apps.insert(11, app);
    looker.programs.insert(11, program);
    let snap = Snapshot { windows: vec![AppWindow { id: 5, pid: 11, ..win(5, 1, window) }], foreground: Some(5), ..Snapshot::default() };
    // (A window may have to hold still for one before it is looked at.)
    for _ in 0..2 {
        looker.pass(&snap, &[], &Cadence::at(AppsPace::Mains).unwrap());
    }
    assert_eq!((lines(&looker), looker.stats.looks, looker.stats.pages), ([true, false, true, true], 1, 1));
    (answering, front, looker, snap)
}

#[test]
fn whatever_lies_within_the_frame_of_a_page_goes_with_it_and_the_toolbar_stays() {
    let cadence = Cadence::at(AppsPace::Mains).unwrap();
    for rests in [false, true] {
        let (_answering, front, mut looker, snap) = browser();
        if rests {
            looker.apps.get_mut(&11).unwrap().strike();
        } else {
            front.set(1);
        }
        looker.pass(&snap, &[(11, Heard::Title)], &cadence);
        assert_eq!((lines(&looker), looker.stats.looks), ([true, false, false, false], 1), "its app is left alone: {rests}");
    }
}

#[test]
fn a_page_whose_title_never_rests_has_places_a_few_seconds_after_it_came_in_front() {
    let cadence = Cadence::at(AppsPace::Mains).unwrap();
    let (_answering, front, mut looker, snap) = browser();
    // Every second another title, from the switch on.
    let second = |looker: &mut Looker| {
        looker.seen.get_mut(&5).unwrap().tab.later(Duration::from_secs(1));
        looker.pass(&snap, &[(11, Heard::Title)], &cadence);
        (lines(looker), looker.stats.looks)
    };
    front.set(1);
    for k in 0..4 {
        assert_eq!(second(&mut looker), ([true, false, false, false], 1), "{k} s");
    }
    // The other page's now, and they stay.
    for k in 4..9 {
        assert_eq!(second(&mut looker), ([true, true, false, true], 2), "{k} s");
    }
}

/// Fields and buttons with room above them, and at the left two links that open another tab in front.
const LINES: &str = r#"<!doctype html><meta charset="utf-8"><title>Lines</title>
<style>body { margin: 0; font: 24px sans-serif } main { width: 500px; margin: 140px auto }
input, button { display: block; box-sizing: border-box; width: 500px; height: 60px; margin: 0 0 160px; border: 3px solid #333; font: inherit }
a { position: absolute; left: 0; width: 120px; height: 60px; background: #ccc }</style>
<a style="top: 0" href="none.html" target="_blank">None</a><a style="top: 80px" href="counts.html" target="_blank">Counts</a>
<main><input value="One"><button>Two</button><input value="Three"><button>Four</button><input value="Five"></main>
"#;
const NONE: &str = r#"<!doctype html><meta charset="utf-8"><title>None</title>"#;
/// The same lines under a title that is another one every second.
const COUNTS: &str = "<script>let n = 0; setInterval(() => { document.title = `Lines ${++n}` }, 1000)</script>";
/// How far down the links are.
const TO_NONE: i32 = 30;
const TO_COUNTS: i32 = 110;

/// So soon after the switch no place of the page behind is told any more.
const SOON: u128 = 1000;
/// So long it is watched at most, and so long after the last place.
const WATCHED: Duration = Duration::from_secs(25);
const NONE_FOR: u128 = 2000;
const POLL: Duration = Duration::from_millis(100);

/// The finder as the app runs it, on its own thread, told of the windows as the watcher does.
struct Finder {
    apps: Apps,
    pid: u32,
    window: u64,
}

impl Finder {
    /// The places it tells in this part of the window now.
    fn places(&self, view: &Rect) -> Vec<Spot> {
        let (_, mut snap) = seen_now(self.pid);
        self.apps.see(&snap);
        self.apps.place(&mut snap);
        snap.spots.into_iter().filter(|s| s.on == On::Window(self.window) && s.y > view.top + 2 && s.y < view.bottom).collect()
    }

    /// The page that the window shows, looked for from the window down, once this finds it as it should be; for so many seconds at most.
    fn once(&self, seconds: u64, fits: impl Fn(&Shown) -> bool) -> Option<Shown> {
        let start = Instant::now();
        while start.elapsed().as_secs() < seconds {
            self.places(&Rect::default()); // (It goes on being told of the windows.)
            if let Some(shown) = shown(self.pid, self.window).filter(&fits) {
                return Some(shown);
            }
            run_loop_for(POLL * 3, false);
        }
        None
    }
}

/// A page as a look of our own finds it.
struct Shown {
    area: Element,
    view: Rect,
    /// Some of what shows in it.
    inside: Vec<Element>,
    /// What that look took, and how many elements hold the page, one in the other, the window first.
    calls: u32,
    holders: usize,
}

fn shown(pid: u32, id: u64) -> Option<Shown> {
    let window = of(pid, &seen_now(pid).1).into_iter().find(|w| w.id == id)?;
    let mut walk = Walk::new(&element(pid, id)?, window.bounds, window.own(), Depth::All);
    let before = ax::tally().0;
    while matches!(walk.go_on(), Ok(Turn::More)) {}
    let calls = ax::tally().0 - before;
    let area = page::area(&walk.els, &window.own())?;
    let holders = std::iter::successors(walk.els[area.index].parent, |&k| walk.els[k].parent).count();
    let inside = page::read(&area.element, area.view).unwrap_or_default().into_iter().skip(1).filter_map(|e| e.element).take(3).collect();
    Some(Shown { area: area.element, view: area.view, inside, calls, holders })
}

/// What an element says of where it is.
fn says(el: &Element) -> String {
    match ax::attrs(el, &[Name::Position, Name::Size]) {
        Ok(v) => ax::frame(v[0].as_deref(), v[1].as_deref()).map_or("no frame".into(), |r| format!("{r:?}")),
        Err(e) => format!("error {}", e.0),
    }
}

// ---------- what the browser notifies of ----------

const SIGNS: [&str; 4] = ["AXTitleChanged", "AXFocusedUIElementChanged", "AXMainWindowChanged", "AXFocusedWindowChanged"];

thread_local! {
    /// When, which, and of which element.
    static HEARD: RefCell<Vec<(Instant, String, u64)>> = const { RefCell::new(Vec::new()) };
}

unsafe extern "C-unwind" fn heard(_: NonNull<AXObserver>, of: NonNull<AXUIElement>, name: NonNull<CFString>, _: *mut c_void) {
    // SAFETY: the system passes both, alive for the call.
    let (of, name) = unsafe { (ax::hash(of.as_ref()), name.as_ref().to_string()) };
    HEARD.with(|h| h.borrow_mut().push((Instant::now(), name, of)));
}

/// Hears the app on this thread's run loop for as long as what it gives lives.
fn listen(pid: u32) -> CFRetained<AXObserver> {
    let mut raw: *mut AXObserver = std::ptr::null_mut();
    // SAFETY: `raw` is a live local; the observer follows the Create rule.
    let observer = unsafe {
        assert_eq!(AXObserver::create(pid as libc::pid_t, Some(heard), NonNull::from(&mut raw)), AXError::Success);
        CFRetained::from_raw(NonNull::new(raw).expect("an observer"))
    };
    let app = Application::new(pid);
    for name in SIGNS {
        let e = app.notify(&observer, &CFString::from_static_str(name), 0);
        if e != AXError::Success {
            println!("  {name} can't be heard: {}", e.0);
        }
    }
    let run_loop = CFRunLoop::current().expect("a run loop");
    // SAFETY: the observer's own source, on this thread's run loop in the mode it runs.
    unsafe { run_loop.add_source(Some(&observer.run_loop_source()), kCFRunLoopDefaultMode) };
    observer
}

// ---------- the switch ----------

/// Control and Tab: the next tab, in both browsers. (Control as a key of its own, let go of at the end, so that no press after
/// it counts as one with Control held down, which opens a menu.)
fn next_tab() {
    const TAB: u16 = 48;
    const CONTROL: u16 = 59;
    for (key, down, flags) in [
        (CONTROL, true, CGEventFlags::MaskControl),
        (TAB, true, CGEventFlags::MaskControl),
        (TAB, false, CGEventFlags::MaskControl),
        (CONTROL, false, CGEventFlags::empty()),
    ] {
        let event = CGEvent::new_keyboard_event(None, key, down);
        CGEvent::set_flags(event.as_deref(), flags);
        CGEvent::post(CGEventTapLocation::HIDEventTap, event.as_deref());
        std::thread::sleep(Duration::from_millis(20));
    }
}

/// Presses the link so far down in this page. Whether another tab opens in this window; if not, it prints what there is instead.
fn opened(finder: &Finder, page: &Shown, down: i32) -> bool {
    let (x, y) = (page.view.left + 60, page.view.top + down);
    press(x as f64, y as f64);
    if finder.once(20, |s| s.area != page.area).is_some() {
        return true;
    }
    println!("  pressed at {x}, {y}, where {:?} is; the app has {:#?}", at(finder.pid, x, y), rows(finder.pid, &seen_now(finder.pid).0));
    false
}

/// What kind of element the app has at a point, and its frame.
fn at(pid: u32, x: i32, y: i32) -> Option<(String, String)> {
    let el = Application::new(pid).at(x, y).ok()??;
    let role = ax::attrs(&el, &[Name::Role]).ok()?;
    Some((ax::string(role[0].as_deref()), says(&el)))
}

/// Switches from this page to the next tab. After how many ms no place in it was told any more; None: some were to the end.
fn switched(finder: &Finder, page: &Shown) -> Option<u128> {
    HEARD.with(|h| h.borrow_mut().clear());
    let window = element(finder.pid, finder.window).map(|w| ax::hash(&w));
    let (start, mut last, mut another, mut gone) = (Instant::now(), None, None, None);
    next_tab();
    while start.elapsed() < WATCHED {
        // (Which ones: how low, and from where to where.)
        let mut places: Vec<(i32, i32, i32, bool)> = finder.places(&page.view).iter().map(|s| (s.y, s.x1, s.x2, s.by_hand)).collect();
        places.sort();
        let ms = start.elapsed().as_millis();
        let inside: Vec<String> = page.inside.iter().map(says).collect();
        let tells = ax::on_screen(&page.area, 100).map(|els| els.len()).map_err(|e| e.0);
        let now = (places, says(&page.area), inside, tells);
        if last.as_ref() != Some(&now) {
            println!("  {ms:>5} ms: {} places told, {:?}; the page behind says {}, what was in it {:?}, elements on screen {:?}", now.0.len(), now.0, now.1, now.2, now.3);
            last = Some(now);
        }
        if another.is_none() && shown(finder.pid, finder.window).is_some_and(|s| s.area != page.area) {
            another = Some(start.elapsed().as_millis());
            println!("  {:>5} ms: the window shows another page", start.elapsed().as_millis());
        }
        gone = if last.as_ref().is_some_and(|l| l.0.is_empty()) { gone.or(Some(ms)) } else { None };
        if gone.is_some_and(|g| ms >= g + NONE_FOR) {
            break;
        }
        run_loop_for(POLL, false);
    }
    for (at, name, of) in HEARD.with(|h| h.take()) {
        println!("  {:>5} ms: {name} of {}", at.duration_since(start).as_millis(), if Some(of) == window { "the window" } else { "something else" });
    }
    println!("  another page from {another:?} ms on, none of these places from {gone:?} ms on");
    gone.filter(|_| another.is_some())
}

/// What the finder did in each 10 s of so many seconds; `each` is told of every second.
fn costs(finder: &Finder, what: &str, seconds: u64, mut each: impl FnMut(u64)) {
    // (The numbers up to the next time they are told belong to what was before.)
    let start = Instant::now();
    take_stats();
    while start.elapsed().as_secs() < 12 && take_stats().is_none() {
        finder.places(&Rect::default());
        run_loop_for(POLL, false);
    }
    println!("\n  {what}:");
    let (start, mut next) = (Instant::now(), 0);
    while start.elapsed().as_secs() < seconds {
        if start.elapsed().as_secs() >= next {
            each(next);
            next += 1;
        }
        finder.places(&Rect::default());
        if let Some(s) = take_stats() {
            println!("    {} calls in {} ms, {} ms of them waiting; {} looks, the page read {} times", s["calls"], s["ms"], s["ax_ms"], s["looks"], s["pages"]);
        }
        run_loop_for(POLL, false);
    }
}

/// One browser through all of it. What isn't as it should be goes to `wrong`.
fn tried(browser: &Browser, page: &Path, wrong: &mut Vec<String>) {
    println!("\n==== {}", browser.name);
    browser.open(page);
    let (pid, window) = first_window(browser);
    let control = AppsControl::default();
    let apps = Apps::start(AppParts { desktop: false, taskbar: false, ..AppParts::ALL }, control.clone(), || {});
    let finder = Finder { apps, pid, window: window.id };
    let _observer = listen(pid);
    let mut fail = |what: String| {
        println!("  NOT AS IT SHOULD BE: {what}");
        wrong.push(format!("{}: {what}", browser.name));
    };
    let has_places = |s: &Shown| !s.inside.is_empty() && !finder.places(&s.view).is_empty();

    let Some(lines) = finder.once(40, has_places) else { return fail("the page has no places".into()) };
    println!("  a look at the window takes {} calls; {} elements hold its page", lines.calls, lines.holders);
    if !opened(&finder, &lines, TO_NONE) {
        return fail("no other tab opens in this window".into());
    }
    for pace in [AppsPace::Mains, AppsPace::Battery] {
        control.set_pace(pace);
        next_tab();
        let Some(there) = finder.once(60, has_places) else { return fail(format!("{pace:?}: the page has no places when it is back in front")) };
        // Somebody on the widest of them.
        let places = finder.places(&there.view);
        let Some(on) = places.iter().max_by_key(|s| (!s.by_hand, s.x2 - s.x1)) else { return fail(format!("{pace:?}: its places are gone again")) };
        let middle = (on.x1 + on.x2) / 2;
        control.set_bodies(vec![Rect::new(middle - 12, on.y - 36, middle + 12, on.y)]);
        println!("\n  {pace:?}: {} places in the page, somebody on the one at {} from {} to {}", places.len(), on.y, on.x1, on.x2);
        finder.once(3, |_| false);
        let gone = switched(&finder, &there);
        control.set_bodies(Vec::new());
        if gone.is_none_or(|ms| ms > SOON) {
            fail(format!("{pace:?}: another tab is in front, and the places of the one behind are told until {gone:?} ms after the switch"));
        }
    }

    control.set_pace(AppsPace::Mains);
    next_tab();
    let Some(lines) = finder.once(60, has_places) else { return fail("the page has no places when it is back in front".into()) };
    costs(&finder, "the page is still", 31, |_| {});
    costs(&finder, "ten switches in ten seconds, then still", 21, |second| {
        if second < 10 {
            next_tab();
        }
    });
    if !opened(&finder, &lines, TO_COUNTS) {
        return fail("no other tab opens in this window after the switches".into());
    }
    let start = Instant::now();
    if finder.once(20, has_places).is_none() {
        return fail("the page whose title counts has no places".into());
    }
    println!("\n  the page whose title counts has places {} ms after it was in front", start.elapsed().as_millis());
    costs(&finder, "its title changes every second", 31, |_| {});
}

#[test]
#[ignore]
fn live_another_tab_in_front() {
    begin("starts browsers, clicks and presses keys");
    let folder = std::env::temp_dir().join("companions-tab-switch");
    std::fs::create_dir_all(&folder).expect("a folder");
    let lines = folder.join("lines.html");
    for (file, text) in [("lines.html", LINES.to_string()), ("none.html", NONE.to_string()), ("counts.html", format!("{LINES}{COUNTS}"))] {
        std::fs::write(folder.join(file), text).expect("a page");
    }
    let wrong = through_browsers(&folder, &lines, tried);
    assert!(wrong.is_empty(), "{wrong:#?}");
}

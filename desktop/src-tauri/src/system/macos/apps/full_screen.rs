//! A browser in native full screen: which windows it has there, whether they count as one (`join_parts`), and whether its page
//! and its bars have places. The live part starts browsers, sends them to a Space of their own and back and moves the pointer,
//! so it runs on a Mac of GitHub's only (`rust: live_browser_in_full_screen` on macOS in `.github/workflows/soak.yml`).

use std::path::Path;
use std::process::{Command, Stdio};
use std::ptr::NonNull;
use std::time::{Duration, Instant};

use objc2_application_services::{AXError, AXValue, AXValueType};
use objc2_core_foundation::{CFBoolean, CFString, CFType, CGPoint, CGSize};
use objc2_core_graphics::{CGEvent, CGEventFlags, CGEventTapLocation, CGEventType, CGMouseButton};

use super::super::super::{to_world_in, AppWindow, On, Rect, Snapshot};
use super::super::list::{self, Listed};
use super::super::{build, display, Held, HELD, MENU_BAR_LAYER};
use super::drawn::{point, run};
use super::{ax, place, trusted, AppParts, Application, AppsControl, Element, Looker, SpotRules};

/// Large enough that whoever is on it covers nothing: fields and buttons with room above them.
const PAGE: &str = r#"<!doctype html><meta charset="utf-8"><title>A page</title>
<style>body { margin: 0; font: 24px sans-serif } main { width: 700px; margin: 140px auto }
input, button { display: block; box-sizing: border-box; width: 500px; height: 60px; margin: 0 0 160px; border: 3px solid #333; font: inherit }</style>
<main><input value="One"><button>Two</button><input value="Three"><button>Four</button><input value="Five"></main>
"#;

pub(super) struct Browser {
    pub name: &'static str,
    bundle: &'static str,
    /// Given to it when it starts, before the page.
    args: Vec<String>,
}

impl Browser {
    /// With a profile of its own in this folder, and without anything it would ask a person first. (What is switched off: `web/test/browser.mjs`.)
    fn chrome(folder: &Path) -> Browser {
        let profile = format!("--user-data-dir={}", folder.join("profile").display());
        let quiet = ["--no-first-run", "--no-default-browser-check", "--use-mock-keychain", "--mute-audio", "--disable-audio-output", "--disable-features=WebUsbDeviceDetection", "--new-window"];
        Browser { name: "Google Chrome", bundle: "com.google.Chrome", args: std::iter::once(profile).chain(quiet.map(String::from)).collect() }
    }

    fn safari() -> Browser {
        Browser { name: "Safari", bundle: "com.apple.Safari", args: Vec::new() }
    }

    fn is_here(&self) -> bool {
        Path::new("/Applications").join(format!("{}.app", self.name)).exists()
    }

    /// (One with arguments is started as the program it is: `open` waited for ever for Chrome's first start on GitHub's Mac. Started
    /// again it hands the page to the one that runs.)
    pub fn open(&self, page: &Path) {
        if self.args.is_empty() {
            run(Command::new("/usr/bin/open").args(["-a", self.name]).arg(page));
            return;
        }
        let program = Path::new("/Applications").join(format!("{0}.app/Contents/MacOS/{0}", self.name));
        let mut start = Command::new(program);
        start.args(&self.args).arg(format!("file://{}", page.display()));
        start.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn().expect("the browser starts");
    }
}

/// The windows as the watcher has them while this app is in front. (This program has no app's loop, so it isn't told who is.)
pub(super) fn seen_now(pid: u32) -> (Vec<Listed>, Snapshot) {
    objc2::rc::autoreleasepool(|_| {
        let (displays, listed) = (display::displays(), list::windows());
        let mut held = HELD.lock().unwrap_or_else(|e| e.into_inner());
        let snapshot = build(&displays, &listed, &display::dock_prefs(), Some(pid), &mut held);
        (listed, snapshot)
    })
}

/// The app's own windows in a snapshot, front to back.
pub(super) fn of(pid: u32, snap: &Snapshot) -> Vec<AppWindow> {
    snap.windows.iter().filter(|w| w.pid == pid).cloned().collect()
}

fn main_screen(snap: &Snapshot) -> &super::super::super::Monitor {
    snap.monitors.iter().find(|m| m.primary).expect("a screen")
}

fn is_full(snap: &Snapshot) -> bool {
    snap.fullscreen.contains(&main_screen(snap).id)
}

/// What the window list has of the app, and the menu bar's own windows, front to back.
pub(super) fn rows(pid: u32, listed: &[Listed]) -> Vec<String> {
    let ours = |w: &&Listed| w.pid == pid || w.layer == MENU_BAR_LAYER;
    let row = |w: &Listed| {
        let whose = if w.pid == pid { "its" } else { "the menu bar's" };
        format!("{whose} {} on layer {}, alpha {:.2}, {:?}", w.id, w.layer, w.alpha, w.bounds)
    };
    listed.iter().filter(ours).map(row).collect()
}

/// What one look showed: how long after the first, whether the screen is full, the app's windows.
struct Look {
    ms: u128,
    full: bool,
    windows: Vec<AppWindow>,
}

/// Looks as often as the watcher does at most, for this long, and prints what the app has whenever that is something else.
fn watched(what: &str, pid: u32, seconds: f64) -> Vec<Look> {
    println!("\n{what}:");
    let (start, mut last, mut looks) = (Instant::now(), Vec::new(), Vec::new());
    while start.elapsed().as_secs_f64() < seconds {
        let (listed, snap) = seen_now(pid);
        let look = Look { ms: start.elapsed().as_millis(), full: is_full(&snap), windows: of(pid, &snap) };
        let now = rows(pid, &listed);
        if now != last {
            println!("  {:>5} ms: full {}, its windows {:?}, {} desktops", look.ms, look.full, told(&look.windows), snap.desktops.len());
            now.iter().for_each(|row| println!("           {row}"));
            last = now;
        }
        looks.push(look);
        std::thread::sleep(Duration::from_millis(16));
    }
    looks
}

/// Each window's id, its frame, and the ids of the parts it was made of besides its page.
fn told(windows: &[AppWindow]) -> Vec<(u64, Rect, Vec<u64>)> {
    windows.iter().map(|w| (w.id, w.bounds, w.in_parts.as_ref().map(|p| p.others.clone()).unwrap_or_default())).collect()
}

/// How many places the app's window in front has down to its page's top edge and further down in the page, those by hand among them. (The
/// edge itself is the bars', and is there without a look into the page.)
#[derive(Clone, Copy, Debug, Default, PartialEq)]
struct Places {
    above: usize,
    page: usize,
}

/// Looks into it as the finder does until both have some, for 20 s at most.
fn places(looker: &mut Looker, pid: u32) -> Places {
    let (start, mut most) = (Instant::now(), Places::default());
    while start.elapsed().as_secs() < 20 && (most.above == 0 || most.page == 0) {
        std::thread::sleep(looker.tick());
        let (_, mut snap) = seen_now(pid);
        objc2::rc::autoreleasepool(|_| looker.step(Some(&snap), &[]));
        let Some(front) = snap.foreground else { continue };
        let found = looker.found(&snap);
        place(&found, &mut snap, &looker.control.rules(), &[]);
        let view = looker.seen.get(&front).and_then(|s| s.area.as_ref()).map(|a| a.view);
        let ours: Vec<_> = snap.spots.iter().filter(|s| s.on == On::Window(front)).collect();
        let page = ours.iter().filter(|s| view.is_some_and(|v| s.y > v.top + 2 && s.y < v.bottom)).count();
        let above = ours.iter().filter(|s| view.is_some_and(|v| s.y <= v.top + 2)).count();
        if (Places { above, page }) != most {
            most = Places { above, page };
            println!("  {:>5} ms: page {view:?}, {most:?}", start.elapsed().as_millis());
            for s in &ours {
                println!("           {:?} from {} to {} at {}{}", s.kind, s.x1, s.x2, s.y, if s.by_hand { ", by hand" } else { "" });
            }
            let world = to_world_in(&snap, &main_screen(&snap).id, 4.0, 1.0).expect("a world");
            let mut owners: Vec<&str> = world.surfaces.iter().map(|s| s.owner_id.as_str()).collect();
            owners.dedup();
            println!("           surfaces' owners, one after the other: {owners:?}");
        }
    }
    most
}

pub(super) fn element(pid: u32, id: u64) -> Option<Element> {
    Application::new(pid).windows().ok()?.into_iter().find(|w| ax::window_id(w).map(u64::from) == Some(id))
}

fn set(window: &Element, name: &'static str, value: &CFType) {
    // SAFETY: a live element, an attribute's name and a value of its type.
    let e = unsafe { window.set_attribute_value(&CFString::from_static_str(name), value) };
    if e != AXError::Success {
        println!("  {name} isn't taken: {e:?}");
    }
}

fn go_full(pid: u32, id: u64, on: bool) {
    match element(pid, id) {
        Some(window) => set(&window, "AXFullScreen", CFBoolean::new(on)),
        None => println!("  Accessibility has no window {id}"),
    }
}

/// Puts a window there.
fn put(window: &Element, r: &Rect) {
    let mut at = CGPoint { x: r.left as f64, y: r.top as f64 };
    let mut size = CGSize { width: r.width() as f64, height: r.height() as f64 };
    // SAFETY: live locals with the layout of the types named.
    let (at, size) = unsafe {
        (AXValue::new(AXValueType::CGPoint, NonNull::from(&mut at).cast()), AXValue::new(AXValueType::CGSize, NonNull::from(&mut size).cast()))
    };
    // (Its size once more: a place it has no room at makes it smaller.)
    for (name, value) in [("AXSize", &size), ("AXPosition", &at), ("AXSize", &size)] {
        set(window, name, value.as_deref().expect("a value"));
    }
}

pub(super) fn press(x: f64, y: f64) {
    point(x, y);
    for kind in [CGEventType::LeftMouseDown, CGEventType::LeftMouseUp] {
        let event = CGEvent::new_mouse_event(None, kind, CGPoint { x, y }, CGMouseButton::Left);
        // (Whatever keys were sent before, none is held down.)
        CGEvent::set_flags(event.as_deref(), CGEventFlags::empty());
        CGEvent::post(CGEventTapLocation::HIDEventTap, event.as_deref());
        std::thread::sleep(Duration::from_millis(60));
    }
}

/// Whether a command did its work within some seconds. (One that macOS asks a person about waits for ever.)
fn did(command: &mut Command, seconds: u64) -> bool {
    let Ok(mut child) = command.stdin(Stdio::null()).spawn() else { return false };
    let start = Instant::now();
    while start.elapsed().as_secs() < seconds {
        if let Ok(Some(status)) = child.try_wait() {
            return status.success();
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    let _ = child.kill();
    let _ = child.wait();
    false
}

/// Its first window, once it has one that stays as it is.
pub(super) fn first_window(browser: &Browser) -> (u32, AppWindow) {
    let (start, mut last) = (Instant::now(), None);
    loop {
        std::thread::sleep(Duration::from_secs(1));
        if let Some(pid) = ax::pid_of(browser.bundle) {
            let now = of(pid, &seen_now(pid).1).first().cloned();
            if let Some(w) = now.clone().filter(|_| now == last) {
                return (pid, w);
            }
            last = now;
        }
        if start.elapsed().as_secs() >= 60 {
            // What is on the screen instead (a question of macOS's, say).
            let there: Vec<_> = list::windows().iter().map(|w| format!("{} {:?} on level {}", w.owner, w.bounds, w.layer)).collect();
            panic!("{} shows no window; there are {there:#?}", browser.name);
        }
    }
}

/// One browser through all of it. What isn't as it should be goes to `wrong`.
fn tried(browser: &Browser, page: &Path, wrong: &mut Vec<String>) {
    println!("\n==== {}", browser.name);
    browser.open(page);
    let (pid, window) = first_window(browser);
    let mut looker = Looker::new(AppParts { desktop: false, taskbar: false, ..AppParts::ALL }, AppsControl::default());
    looker.control.set_rules(SpotRules::default());
    let mut check = |what: &str, fine: bool| {
        if !fine {
            println!("  NOT AS IT SHOULD BE: {what}");
            wrong.push(format!("{}: {what}", browser.name));
        }
    };

    let looks = watched("In an ordinary window", pid, 1.0);
    check("an ordinary window is one, and no full screen", looks.iter().all(|l| !l.full && l.windows.iter().all(|w| w.in_parts.is_none())));
    let before = places(&mut looker, pid);
    check("an ordinary window has places in its bars and its page", before.above > 0 && before.page > 0);

    go_full(pid, window.id, true);
    let looks = watched("Going to full screen", pid, 5.0);
    println!("  full from {:?} ms on", looks.iter().find(|l| l.full).map(|l| l.ms));
    let (_, snap) = seen_now(pid);
    let (screen, there) = (main_screen(&snap).clone(), of(pid, &snap));
    check("the screen is full", is_full(&snap));
    check("it is one window", there.len() == 1);
    let Some(whole) = snap.foreground.and_then(|id| there.iter().find(|w| w.id == id)).cloned() else {
        return check("it is the window in front", false);
    };
    println!("  the same id as before: {}", whole.id == window.id);
    check("it reaches from the menu bar or the screen's top to its bottom", whole.bounds.top <= screen.work.top && whole.bounds.bottom >= screen.bounds.bottom);
    check("Accessibility knows it by this id", element(pid, whole.id).is_some());
    let full = places(&mut looker, pid);
    check("in full screen its bars and its page have places", full.above > 0 && full.page > 0);

    // As for an app that begins only now, or a Space nobody has been to.
    *HELD.lock().unwrap_or_else(|e| e.into_inner()) = Held::default();
    check("it is known at the first look, too", is_full(&seen_now(pid).1));

    let same = |looks: &[Look]| looks.iter().all(|l| l.full && l.windows.iter().any(|w| w.id == whole.id));
    let middle = ((screen.bounds.left + screen.bounds.right) as f64 / 2.0, (screen.bounds.top + screen.bounds.bottom) as f64 / 2.0);
    point(middle.0, middle.1);
    point(middle.0, screen.bounds.top as f64);
    let looks = watched("The pointer at the top, where the menu bar comes down", pid, 4.0);
    check("it stays full and the same window while the menu bar is down", same(&looks));
    point(middle.0, middle.1);
    let looks = watched("The pointer away again", pid, 4.0);
    check("and when that goes", same(&looks));

    go_full(pid, whole.id, false);
    let looks = watched("Leaving full screen", pid, 5.0);
    println!("  full until {:?} ms", looks.iter().rev().find(|l| l.full).map(|l| l.ms));
    let (_, snap) = seen_now(pid);
    check("afterwards nothing is full or in parts", !is_full(&snap) && of(pid, &snap).iter().all(|w| w.in_parts.is_none()));
    println!("  the same id as at first: {:?}", of(pid, &snap).iter().map(|w| w.id == window.id).collect::<Vec<_>>());
    let after = places(&mut looker, pid);
    check("and the window has its places again", after.above > 0 && after.page > 0);

    if !browser.args.is_empty() {
        two(browser, page, pid, &mut check);
    }
}

/// Two windows of one browser: one above the other as wide as the screen, and side by side in a Space of theirs.
fn two(browser: &Browser, page: &Path, pid: u32, check: &mut dyn FnMut(&str, bool)) {
    browser.open(page);
    std::thread::sleep(Duration::from_secs(4));
    let (_, snap) = seen_now(pid);
    let (work, both) = (main_screen(&snap).work, of(pid, &snap));
    let elements: Vec<Element> = both.iter().filter_map(|w| element(pid, w.id)).collect();
    let [upper, lower] = elements.as_slice() else { return check("a second window opens", false) };
    let half = (work.top + work.bottom) / 2;
    put(upper, &Rect { bottom: half, ..work });
    put(lower, &Rect { top: half, ..work });
    std::thread::sleep(Duration::from_secs(1));
    let looks = watched("Two windows, one above the other", pid, 1.0);
    check("two windows stay two", looks.iter().all(|l| !l.full && l.windows.len() == 2 && l.windows.iter().all(|w| w.in_parts.is_none())));

    // Only looked at: whether a menu can be used here is for macOS to say, and what it is called changes.
    let ask = format!(
        "tell application \"System Events\" to tell process \"{}\" to click menu item \"Left of Screen\" of menu 1 of menu item \"Full Screen Tile\" of menu 1 of menu bar item \"Window\" of menu bar 1",
        browser.name
    );
    if !did(Command::new("/usr/bin/osascript").args(["-e", &ask]), 10) {
        return println!("\nSplit View couldn't be tried: the menu isn't there or may not be used");
    }
    std::thread::sleep(Duration::from_secs(3));
    // The other window waits in the other half to be chosen.
    press((work.left + 3 * work.right) as f64 / 4.0, (work.top + work.bottom) as f64 / 2.0);
    let looks = watched("Split View", pid, 5.0);
    check("the halves of a Split View stay windows of their own", looks.iter().all(|l| l.windows.iter().all(|w| w.in_parts.is_none())));
}

/// What a live part here begins with. `does`: why it runs on a Mac of GitHub's only.
pub(super) fn begin(does: &str) {
    let theirs = std::env::var("RUNNER_ENVIRONMENT").is_ok_and(|v| v == "github-hosted");
    assert!(theirs, "only on a Mac of GitHub's: it {does}");
    ax::set_default_timeout();
    assert!(trusted(), "macOS doesn't let this program ask apps");
    run(&mut Command::new("/usr/bin/sw_vers"));
    // SAFETY: read once, for a test: nothing else uses AppKit in this program meanwhile.
    println!("screens: {:?}", display::refresh(unsafe { objc2::MainThreadMarker::new_unchecked() }));
}

/// Each browser that is here goes through `tried` with this page and is quit then. A profile for it goes to `folder`. What wasn't as it
/// should be.
pub(super) fn through_browsers(folder: &Path, page: &Path, tried: impl Fn(&Browser, &Path, &mut Vec<String>)) -> Vec<String> {
    let mut wrong = Vec::new();
    for browser in [Browser::chrome(folder), Browser::safari()] {
        if browser.is_here() {
            tried(&browser, page, &mut wrong);
            if let Some(pid) = ax::pid_of(browser.bundle) {
                let _ = Command::new("/bin/kill").arg(pid.to_string()).status();
            }
        } else {
            println!("\n{} isn't here", browser.name);
        }
    }
    wrong
}

#[test]
#[ignore]
fn live_browser_in_full_screen() {
    begin("starts browsers, sends them to full screen and moves the pointer");
    let folder = std::env::temp_dir().join("companions-full-screen");
    std::fs::create_dir_all(&folder).expect("a folder");
    let page = folder.join("page.html");
    std::fs::write(&page, PAGE).expect("a page");
    let wrong = through_browsers(&folder, &page, tried);
    assert!(wrong.is_empty(), "{wrong:#?}");
}

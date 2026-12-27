//! Live checks: made-up pages in a browser of their own, and what Windows itself opens over the screen. On a computer nobody
//! works on: a window opens in front, and keys are pressed.

use std::cell::RefCell;
use std::collections::HashSet;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Child, Command};
use std::sync::{mpsc, Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use ::windows::core::{w, Result};
use ::windows::Win32::Foundation::HWND;
use ::windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};
use ::windows::Win32::UI::Accessibility::{
    UIA_ButtonControlTypeId, UIA_DocumentControlTypeId, UIA_EditControlTypeId, UIA_GroupControlTypeId, UIA_ImageControlTypeId, UIA_PaneControlTypeId, UIA_WindowControlTypeId,
};
use ::windows::Win32::UI::Input::KeyboardAndMouse::{
    SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, VIRTUAL_KEY, VK_A, VK_ESCAPE, VK_F11, VK_LWIN, VK_MENU, VK_N, VK_S, VK_TAB, VK_W, VK_Z,
};
use ::windows::Win32::UI::WindowsAndMessaging::{
    FindWindowExW, GetForegroundWindow, GetWindowTextW, GetWindowThreadProcessId, IsWindowVisible, SetForegroundWindow, ShowWindow, SW_MAXIMIZE, SW_RESTORE,
};

use super::super::f11::{self, Sight};
use super::super::follow::{self, Place, Told};
use super::super::spots::{AppsControl, Cadence, SpotRules};
use super::super::windows::{class_name, snapshot, survey, watch, DpiScope};
use super::super::{AppParts, On, Rect, Snapshot, SpotKind, WatchOptions};
use super::uia::Uia;
use super::{Looker, MIN_PASS};

thread_local! {
    /// What `page::at` heard: the point, what is there and its frame, and which of the page's elements it is or lies in.
    pub(super) static ANSWERS: RefCell<Vec<(i32, i32, i32, Rect, Result<Option<usize>>)>> = const { RefCell::new(Vec::new()) };
}

const CHROME: &str = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const EDGE: &str = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";

fn installed(browser: &&str) -> bool {
    std::path::Path::new(browser).exists()
}

/// That browser with a profile of its own in this folder, not started yet.
fn with_profile(browser: &str, folder: &Path) -> Command {
    let mut start = Command::new(browser);
    start
        .args(["--no-first-run", "--no-default-browser-check", "--mute-audio", "--disable-audio-output", "--force-device-scale-factor=1", "--window-position=20,20", "--window-size=900,700"])
        .arg(format!("--user-data-dir={}", folder.join("profile").display()));
    start
}

/// Writes a page there. Its address.
fn written(folder: &Path, name: &str, html: &str) -> String {
    let file = folder.join(name);
    std::fs::write(&file, html).unwrap();
    format!("file:///{}", file.display().to_string().replace('\\', "/"))
}

/// A browser that shows one page. It ends with it.
pub(super) struct Shown {
    browser: String,
    child: Child,
    folder: PathBuf,
}

impl Shown {
    /// In a window without a toolbar.
    pub(super) fn page(name: &str, html: &str) -> Shown {
        Shown::open([CHROME, EDGE].into_iter().find(installed).expect("a browser"), name, html, "--app=")
    }

    /// `before`: what the page's address begins with.
    pub(super) fn open(browser: &str, name: &str, html: &str, before: &str) -> Shown {
        let folder = std::env::temp_dir().join(format!("companions-live-{}-{name}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        let page = written(&folder, "page.html", html);
        let child = with_profile(browser, &folder).arg(format!("{before}{page}")).spawn().unwrap();
        Shown { browser: browser.into(), child, folder }
    }

    /// Another page in the same window, in a tab that comes in front. (The browser started a second time hands it to the one that
    /// runs, and ends.)
    pub(super) fn another_tab(&self, name: &str, html: &str) {
        let page = written(&self.folder, &format!("{name}.html"), html);
        let (mut second, started) = (with_profile(&self.browser, &self.folder).arg(page).spawn().unwrap(), Instant::now());
        while second.try_wait().unwrap().is_none() {
            if started.elapsed() > Duration::from_secs(30) {
                let _ = second.kill();
                let _ = second.wait();
                panic!("the browser that runs doesn't take another page");
            }
            thread::sleep(Duration::from_millis(100));
        }
    }

    /// Its window, once it shows. (By its process: the second one may open behind something.)
    pub(super) fn window(&self) -> Option<HWND> {
        let (mut at, mut its) = (None, 0);
        // SAFETY: plain Win32 queries; the pointer points at a live local.
        unsafe {
            while let Ok(next) = FindWindowExW(None, at, w!("Chrome_WidgetWin_1"), None) {
                GetWindowThreadProcessId(next, Some(&mut its));
                if its == self.child.id() && IsWindowVisible(next).as_bool() {
                    return Some(next);
                }
                at = Some(next);
            }
        }
        None
    }
}

impl Drop for Shown {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
        thread::sleep(Duration::from_secs(1));
        let _ = std::fs::remove_dir_all(&self.folder);
    }
}

pub(super) fn title(window: HWND) -> String {
    let mut text = [0u16; 64];
    // SAFETY: a query into a live buffer.
    let length = unsafe { GetWindowTextW(window, &mut text) };
    String::from_utf16_lossy(&text[..length.max(0) as usize])
}

#[allow(non_upper_case_globals)]
pub(super) fn kind(kind: i32) -> String {
    let name = match ::windows::Win32::UI::Accessibility::UIA_CONTROLTYPE_ID(kind) {
        UIA_ButtonControlTypeId => "a button",
        UIA_DocumentControlTypeId => "the document",
        UIA_EditControlTypeId => "a field",
        UIA_GroupControlTypeId => "a group",
        UIA_ImageControlTypeId => "a picture",
        UIA_PaneControlTypeId => "a pane",
        UIA_WindowControlTypeId => "a window",
        _ => return format!("kind {kind}"),
    };
    name.into()
}

/// A page whose panel opens over its lines and closes again (`follow`), in a real browser, looked at as the finder does, but
/// that no event tells it of a change: whether the browser says what lies at a point at all, whether companions choose none of
/// the lines the panel hides, soon after it opened, and whether all are back after it closed. Then the same page once more, which
/// opens with the panel over it. It prints every question's answer.
#[test]
#[ignore = "opens a browser"]
fn live_a_panel_over_the_lines_of_a_page() {
    let _dpi = DpiScope::per_monitor_v2();
    // SAFETY: COM is initialized for this thread, which ends with the test.
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    }
    let wrong: Vec<String> = [false, true].into_iter().flat_map(watched).collect();
    assert!(wrong.is_empty(), "{wrong:#?}");
}

/// One round of that, on a thread that has COM initialized. What is wrong with the places.
fn watched(from_start: bool) -> Vec<String> {
    // SAFETY: COM is initialized for this thread.
    let uia = unsafe { Uia::new().expect("UI Automation") };
    let shown = Shown::page(if from_start { "panel-first" } else { "panel" }, &follow::html(from_start));
    let mut looker = Looker::new(uia, AppParts { desktop: false, taskbar: false, ..AppParts::ALL }, AppsControl::default());
    let cadence = Cadence::at(looker.control.pace()).unwrap();
    let mut told: [Told; 3] = Default::default();
    // Which of its titles the page has, and since when.
    let (started, mut now, mut last): (_, Option<(usize, Instant)>, _) = (Instant::now(), None, Vec::new());
    let (mut asked, mut front) = (0, None);
    while now.is_none_or(|(k, since)| k < 2 || since.elapsed() < Duration::from_millis(follow::AFTER)) {
        assert!(started.elapsed() < Duration::from_secs(180), "the page has the title number {:?} still", now.map(|(k, _)| k));
        let pass = Instant::now();
        let Some(window) = shown.window() else {
            thread::sleep(MIN_PASS);
            continue;
        };
        let its = title(window);
        if let Some(k) = follow::TITLES.iter().position(|t| its.starts_with(t)).filter(|k| now.is_none_or(|(was, _)| was != *k)) {
            println!("{its}, {} ms after the start", started.elapsed().as_millis());
            follow::turned(&mut told, k, now.map_or(0, |(_, since)| since.elapsed().as_millis() as u64));
            now = Some((k, Instant::now()));
        }
        let id = window.0 as usize as u64;
        let mut snap = snapshot();
        if front != Some(snap.foreground == Some(id)) {
            front = Some(snap.foreground == Some(id));
            println!("  its window is {}the one in front", if front == Some(true) { "" } else { "not " });
        }
        snap.windows.retain(|w| w.id == id);
        snap.foreground = Some(id);
        // SAFETY: on the thread that has COM initialized.
        unsafe { looker.pass(&snap, &HashSet::new(), &HashSet::new(), &cadence) };
        let after = now.map_or(0, |(_, since)| since.elapsed().as_millis() as u64);
        let page = looker.seen.get(&id).and_then(|s| s.page.as_ref());
        let view = page.and_then(|p| p.parts.first()).map(|p| p.rect).unwrap_or_default();
        for (x, y, what, r, part) in ANSWERS.take() {
            asked += 1;
            let whose = match part {
                Ok(Some(part)) => format!("part {part} of the page"),
                Ok(None) => "nothing of the page".into(),
                Err(e) => format!("failed: {:?}", e.code()),
            };
            println!("  after {after} ms: at {}, {} is {}, {} by {} at {}, {}: {whose}", x - view.left, y - view.top, kind(what), r.width(), r.height(), r.left - view.left, r.top - view.top);
        }
        let places = page.and_then(|p| p.spots.as_ref()).into_iter().flatten();
        let places: Vec<Place> = places.filter(|s| s.kind != SpotKind::Guess && s.y > view.top + 1 && s.y < view.bottom).map(|s| Place { x1: s.x1 - view.left, x2: s.x2 - view.left, y: s.y - view.top, free: s.free() }).collect();
        if places != last {
            println!("  after {after} ms: {} places, {} of them companions choose: {:?}", places.len(), places.iter().filter(|p| p.free).count(), places.iter().map(|p| (p.x1, p.x2, p.y, p.free)).collect::<Vec<_>>());
            if let Some((k, _)) = now {
                told[k].push((after, places.clone()));
            }
            last = places;
        }
        thread::sleep(MIN_PASS.saturating_sub(pass.elapsed()) + looker.tick());
    }
    let late = looker.seen.values().filter_map(|s| s.page.as_ref()?.cover.lateness()).max();
    println!("{asked} questions; the answers come up to {late:?} late; {} calls or reads failed, the slowest took {:?}", looker.stats.failures, looker.stats.slowest);
    let (seen, wrong) = follow::verdict(&told, from_start);
    for line in seen {
        println!("{line}");
    }
    assert!(asked > 0, "nothing was asked");
    wrong
}

// ---------- the browser's own window, and the shell's ----------

/// Presses these keys together, the first one first, and lets them go again.
fn press(keys: &[VIRTUAL_KEY]) {
    for &key in keys {
        send(key, true);
    }
    for &key in keys.iter().rev() {
        send(key, false);
    }
}

/// A key that goes down, or up again.
pub(super) fn stroke(key: VIRTUAL_KEY, down: bool) -> INPUT {
    let flags = if down { Default::default() } else { KEYEVENTF_KEYUP };
    INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: key, dwFlags: flags, ..Default::default() } } }
}

fn send(key: VIRTUAL_KEY, down: bool) {
    // SAFETY: one live local, with its size.
    let sent = unsafe { SendInput(&[stroke(key, down)], std::mem::size_of::<INPUT>() as i32) };
    assert_eq!(sent, 1, "Windows takes no keys from here");
}

/// The page's window once it is open and in front, where the keys go.
pub(super) fn comes_forward(shown: &Shown) -> HWND {
    let started = Instant::now();
    loop {
        thread::sleep(Duration::from_millis(500));
        let window = shown.window();
        // SAFETY: a query, and a request that Windows may refuse.
        if window.is_some_and(|w| w == unsafe { GetForegroundWindow() }) {
            return window.unwrap();
        }
        assert!(started.elapsed() < Duration::from_secs(60), "the browser's window {}", if window.is_some() { "does not come to the front" } else { "never opened" });
        if let Some(w) = window {
            // (Windows lets a program do that right after a key.)
            send(VK_MENU, true);
            // SAFETY: as above.
            let _ = unsafe { SetForegroundWindow(w) };
            send(VK_MENU, false);
        }
    }
}

/// What Windows opens over the screen, one after the other, above an ordinary window: none of it may count as a window or as full
/// screen, that window stays the one in front all the while, and afterwards the windows are the ones from before. It prints each
/// window that comes and what was made of it, so a class that is missing in `shell.rs` can be read there.
#[test]
#[ignore = "opens a browser and presses keys"]
fn live_what_windows_opens_over_the_screen() {
    let _dpi = DpiScope::per_monitor_v2();
    let shown = Shown::page("shell", "<!doctype html><meta charset=utf-8><title>Below it</title><p>A page");
    let browser = Some(comes_forward(&shown).0 as usize as u64);
    thread::sleep(Duration::from_secs(2));
    let windows = || snapshot().windows.iter().map(|w| w.id).collect::<HashSet<u64>>();
    let (before, there) = (windows(), survey().iter().map(|line| line.0).collect::<HashSet<u64>>());
    let (mut came, mut wrong) = (0, Vec::new());
    // (While Alt is held the choice stays open. The others stay until Escape.)
    let opens: [(&str, &[VIRTUAL_KEY]); 8] = [
        ("Alt+Tab", &[VK_TAB]),
        ("Task View", &[VK_LWIN, VK_TAB]),
        ("Start", &[VK_LWIN]),
        ("search", &[VK_LWIN, VK_S]),
        ("quick settings", &[VK_LWIN, VK_A]),
        ("notifications", &[VK_LWIN, VK_N]),
        ("the widgets", &[VK_LWIN, VK_W]),
        ("the snap layouts", &[VK_LWIN, VK_Z]),
    ];
    for (name, keys) in opens {
        println!("{name}");
        let held = name == "Alt+Tab";
        if held {
            send(VK_MENU, true);
        }
        press(keys);
        let (started, mut seen, mut full, mut behind) = (Instant::now(), HashSet::new(), false, false);
        while started.elapsed() < Duration::from_secs(3) {
            for (id, class, program, at, verdict) in survey() {
                if there.contains(&id) || !seen.insert((id, verdict)) {
                    continue;
                }
                println!("  after {} ms: {class} of {program}, {} by {} at {}, {}: {verdict}", started.elapsed().as_millis(), at.width(), at.height(), at.left, at.top);
                if verdict == "window" {
                    wrong.push(format!("{name}: {class} of {program} counts as a window"));
                }
            }
            let snap = snapshot();
            if !full && !snap.fullscreen.is_empty() {
                full = true;
                wrong.push(format!("{name}: after {} ms it counts as full screen", started.elapsed().as_millis()));
            }
            if !behind && snap.foreground != browser {
                behind = true;
                // SAFETY: two queries; there may be no such window.
                let focus = unsafe { let fg = GetForegroundWindow(); if fg.is_invalid() { "nobody".into() } else { class_name(fg) } };
                wrong.push(format!("{name}: after {} ms the window below is not in front any more, but {:?} ({focus} has the focus)", started.elapsed().as_millis(), snap.foreground));
            }
            thread::sleep(Duration::from_millis(50));
        }
        came += usize::from(!seen.is_empty());
        press(&[VK_ESCAPE]);
        if held {
            send(VK_MENU, false);
        }
        // (Search needs a second one when something is in it.)
        thread::sleep(Duration::from_millis(700));
        if survey().iter().any(|line| !there.contains(&line.0)) {
            press(&[VK_ESCAPE]);
            thread::sleep(Duration::from_millis(1500));
        }
        let after = windows();
        if after != before {
            wrong.push(format!("{name}: {} windows afterwards that were not there, {} gone", after.difference(&before).count(), before.difference(&after).count()));
        }
    }
    assert!(came > 0, "nothing opened: the keys do not arrive");
    assert!(wrong.is_empty(), "{wrong:#?}");
}

/// So long a step may take, whatever it waits for: the browser that opens (a minute, `comes_forward`), or a thread that has to end.
const STEP: Duration = Duration::from_secs(90);

/// Every browser that is installed goes through this, at least one; it tells of each of its steps as that begins, and gives what is wrong.
pub(super) fn through_browsers(tried: impl Fn(&str, &mpsc::Sender<String>) -> Vec<String>) {
    let (there, not): (Vec<&str>, Vec<&str>) = [CHROME, EDGE].into_iter().partition(installed);
    println!("installed: {there:?}, not here: {not:?}");
    assert!(!there.is_empty(), "no browser is installed here");
    let (tell, steps) = mpsc::channel();
    // (A call that never comes back can't be ended, only the whole test. Past what the test harness keeps to itself.)
    thread::spawn(move || {
        if let Some(step) = f11::stuck(&steps, STEP) {
            let _ = writeln!(std::io::stderr(), "{step}: not over after {} s", STEP.as_secs());
            std::process::exit(101);
        }
    });
    let wrong: Vec<String> = there.into_iter().flat_map(|browser| tried(browser, &tell)).collect();
    assert!(wrong.is_empty(), "{wrong:#?}");
}

/// A browser's window as it opens, maximized, in full screen (F11) and out of it again, looked at as the app does: its page has places
/// all the while and its own bars have some each time it is an ordinary window, and its monitor is the one in full screen as long as it
/// is (`f11::wrong`). Every browser that is installed goes through that, at least one. It prints how many places there are, and after how long.
#[test]
#[ignore = "opens a browser and presses keys"]
fn live_a_browser_in_full_screen_and_out_of_it() {
    let _dpi = DpiScope::per_monitor_v2();
    // (The title says how high the page is, so where it begins in the window.)
    let html = "<!doctype html><meta charset=utf-8><title>Places</title><style>body{margin:60px;font:18px sans-serif}p{margin:0 0 60px;width:300px}</style>\
        <h1>Lines</h1><p>One line<p>Another line<p>A third line<p>A fourth line<p><button>A button</button><p><input placeholder=\"A field\">\
        <script>const say = () => { document.title = `h${innerHeight} Places`; }; onresize = say; say();</script>";
    through_browsers(|browser, tell| through_full_screen(browser, html, tell));
}

/// That for one browser, telling of each step as it begins. What is wrong.
fn through_full_screen(browser: &str, html: &str, tell: &mpsc::Sender<String>) -> Vec<String> {
    let program = browser.rsplit('/').next().unwrap_or_default();
    let begins = |step: &str| tell.send(format!("{program} {step}")).unwrap();
    begins("opening");
    let shown = Shown::open(browser, &format!("full-screen-{program}"), html, "");
    let window = comes_forward(&shown);
    let id = window.0 as usize as u64;
    let control = AppsControl::default();
    control.set_rules(SpotRules::default().with_pages([program]));
    let now: Arc<Mutex<Snapshot>> = Default::default();
    let latest = Arc::clone(&now);
    let watcher = watch(WatchOptions { apps: Some(AppParts::ALL), control }, move |snap| *latest.lock().unwrap() = snap.clone());
    let look = || {
        let snap = now.lock().unwrap().clone();
        let its = snap.windows.iter().find(|w| w.id == id).map(|w| w.bounds).unwrap_or_default();
        let high: i32 = title(window).strip_prefix('h').and_then(|t| t.split(' ').next()?.parse().ok()).unwrap_or(0);
        let places: Vec<i32> = snap.spots.iter().filter(|s| s.on == On::Window(id) && s.free()).map(|s| s.y).collect();
        let page = places.iter().filter(|&&y| y > its.bottom - high).count();
        (Sight { own: f11::monitor_of(&its, &snap.monitors), full: snap.fullscreen, bars: places.len() - page, page }, its)
    };
    let mut wrong = Vec::new();
    let steps: [(&str, bool, &dyn Fn()); 6] = [
        ("as it opens", false, &|| {}),
        // SAFETY: requests to a window; one that is gone does nothing.
        ("maximized", false, &|| unsafe { let _ = ShowWindow(window, SW_MAXIMIZE); }),
        ("in full screen", true, &|| press(&[VK_F11])),
        ("out of it", false, &|| press(&[VK_F11])),
        ("in full screen from a smaller window", true, &|| {
            // SAFETY: as above.
            let _ = unsafe { ShowWindow(window, SW_RESTORE) };
            thread::sleep(Duration::from_secs(1));
            press(&[VK_F11]);
        }),
        ("out of that", false, &|| press(&[VK_F11])),
    ];
    for (name, full, act) in steps {
        begins(name);
        act();
        thread::sleep(Duration::from_millis(300));
        let (started, mut last) = (Instant::now(), None);
        loop {
            let seen = look();
            let why = f11::wrong(&seen.0, full);
            // (A few seconds more for what comes later.)
            let over = started.elapsed() > Duration::from_secs(if why.is_none() { 5 } else { 20 });
            if last.as_ref() != Some(&seen) {
                let (Sight { full, own, bars, page }, at) = &seen;
                println!("{program} {name}, after {} ms: {} by {} at {}, {} on {own:?}, in full screen {full:?}, {bars} places on its bars, {page} in the page", started.elapsed().as_millis(), at.width(), at.height(), at.left, at.top);
                last = Some(seen);
            }
            if over {
                wrong.extend(why.map(|why| format!("{program} {name}: {why}")));
                break;
            }
            thread::sleep(Duration::from_millis(100));
        }
    }
    begins("closing");
    drop(watcher);
    wrong
}

//! Live checks: made-up pages in a browser of their own. On a computer nobody works on: a window opens in front.

use std::cell::RefCell;
use std::collections::HashSet;
use std::path::PathBuf;
use std::process::{Child, Command};
use std::thread;
use std::time::{Duration, Instant};

use ::windows::core::{w, Result};
use ::windows::Win32::Foundation::HWND;
use ::windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};
use ::windows::Win32::UI::Accessibility::{
    UIA_ButtonControlTypeId, UIA_DocumentControlTypeId, UIA_EditControlTypeId, UIA_GroupControlTypeId, UIA_ImageControlTypeId, UIA_PaneControlTypeId, UIA_WindowControlTypeId,
};
use ::windows::Win32::UI::WindowsAndMessaging::{FindWindowExW, GetWindowTextW, GetWindowThreadProcessId, IsWindowVisible};

use super::super::follow::{self, Place, Told};
use super::super::spots::{AppsControl, Cadence};
use super::super::windows::{snapshot, DpiScope};
use super::super::{AppParts, Rect, SpotKind};
use super::uia::Uia;
use super::{Looker, MIN_PASS};

thread_local! {
    /// What `page::at` heard: the point, what is there and its frame, and which of the page's elements it is or lies in.
    pub(super) static ANSWERS: RefCell<Vec<(i32, i32, i32, Rect, Result<Option<usize>>)>> = const { RefCell::new(Vec::new()) };
}

/// A browser that shows one page, in a window without a toolbar. It ends with it.
pub(super) struct Shown {
    child: Child,
    folder: PathBuf,
}

impl Shown {
    pub(super) fn page(name: &str, html: &str) -> Shown {
        let browser = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].into_iter().find(|p| std::path::Path::new(p).exists()).expect("a browser");
        let folder = std::env::temp_dir().join(format!("companions-live-{}-{name}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        let file = folder.join("page.html");
        std::fs::write(&file, html).unwrap();
        let child = Command::new(browser)
            .args(["--no-first-run", "--no-default-browser-check", "--mute-audio", "--disable-audio-output", "--force-device-scale-factor=1", "--window-position=20,20", "--window-size=900,700"])
            .arg(format!("--user-data-dir={}", folder.join("profile").display()))
            .arg(format!("--app=file:///{}", file.display().to_string().replace('\\', "/")))
            .spawn()
            .unwrap();
        Shown { child, folder }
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

fn title(window: HWND) -> String {
    let mut text = [0u16; 64];
    // SAFETY: a query into a live buffer.
    let length = unsafe { GetWindowTextW(window, &mut text) };
    String::from_utf16_lossy(&text[..length.max(0) as usize])
}

#[allow(non_upper_case_globals)]
fn kind(kind: i32) -> String {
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

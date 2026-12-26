//! Where the Dock is drawn, measured on pictures of the screen, against where its list says it is and where we take it to
//! be (`dock::drawn`). The live part changes the Dock's settings, moves the pointer and takes pictures of the whole screen,
//! so it runs on a Mac of GitHub's only (`rust: live_dock_as_drawn` on macOS in `.github/workflows/soak.yml`).

use std::ops::Range;
use std::process::Command;
use std::time::{Duration, Instant};

use objc2_core_foundation::CGPoint;
use objc2_core_graphics::{CGEvent, CGEventTapLocation, CGEventType, CGMouseButton};

use super::super::super::{Edge, Monitor, Rect, Taskbar};
use super::dock::{Dock, Shows};
use super::ax::{Application, Element, Name};
use super::observe::{take_heard, Heard, Observer};
use super::{ax, trusted, DOCK_ID, S};

/// A color channel this much apart isn't the same any more: what the glass changes of a picture behind it, and what an icon
/// changes of the glass.
const GLASS: i32 = 8;
const ICON: i32 = 24;
/// How far from what we say it may be drawn, in points.
const CLOSE: f64 = 2.0;

pub(super) struct Picture {
    pub width: usize,
    pub rgba: Vec<u8>,
    /// Pixels in a point.
    pub scale: f64,
}

impl Picture {
    /// The main screen, without the pointer.
    pub fn taken(screen: &Rect) -> Picture {
        let file = std::env::temp_dir().join("companions-dock.png");
        run(Command::new("/usr/sbin/screencapture").args(["-x", "-m", "-t", "png"]).arg(&file));
        let image = tauri::image::Image::from_path(&file).expect("a picture");
        let _ = std::fs::remove_file(&file);
        let width = image.width() as usize;
        Picture { width, rgba: image.rgba().to_vec(), scale: width as f64 / screen.width() as f64 }
    }

    fn apart(&self, (x, y): (usize, usize), other: &Picture, (ox, oy): (usize, usize)) -> i32 {
        let (a, b) = (4 * (y * self.width + x), 4 * (oy * other.width + ox));
        (0..3).map(|k| (self.rgba[a + k] as i32 - other.rgba[b + k] as i32).abs()).max().unwrap_or(0)
    }

    /// Points to whole pixels, within the picture.
    pub fn px(&self, from: f64, to: f64, end: usize) -> Range<usize> {
        let at = |v: f64| ((v * self.scale).round().max(0.0) as usize).min(end);
        at(from)..at(to)
    }

    pub fn height(&self) -> usize {
        self.rgba.len() / 4 / self.width
    }
}

/// How many of these there are, 0 to 1.
fn share(among: Range<usize>, is: impl Fn(usize) -> bool) -> f64 {
    let all = among.len().max(1) as f64;
    among.filter(|&k| is(k)).count() as f64 / all
}

/// A Dock along the bottom of the screen on a picture, in points: its glass (left, top, right, bottom), and the tops of
/// the icons around these places along it.
#[derive(Debug)]
struct Drawn {
    glass: [f64; 4],
    icons: Vec<Option<f64>>,
}

/// Compared with a picture without it. Its list tells where to look. (The pointer is at its left end; the name shown over an
/// icon there is left out.)
fn measured(with: &Picture, without: &Picture, list: &Rect, icons: &[f64]) -> Option<Drawn> {
    let (l, t, r, b) = (list.left as f64, list.top as f64, list.right as f64, list.bottom as f64);
    let (width, height) = (with.width, with.height());
    let across = with.px(l + 0.3 * (r - l), r - 0.05 * (r - l), width);
    let row = |y: usize| share(across.clone(), |x| with.apart((x, y), without, (x, y)) > GLASS) >= 0.5;
    let mut rows = with.px(t - 20.0, b + 40.0, height);
    let (top, bottom) = (rows.find(|&y| row(y))?, rows.rfind(|&y| row(y))? + 1);
    let middle = top + (bottom - top) / 3..bottom - (bottom - top) / 3;
    let column = |x: usize| share(middle.clone(), |y| with.apart((x, y), without, (x, y)) > GLASS) >= 0.5;
    let left = with.px(l - 20.0, l + 40.0, width).find(|&x| column(x))?;
    let right = with.px(r - 40.0, r + 20.0, width).rfind(|&x| column(x))? + 1;
    let glass = top + (2.0 * with.scale) as usize;
    let icon = |mid: &f64| {
        let near = with.px(mid - 8.0, mid + 8.0, width);
        (glass..bottom).find(|&y| share(near.clone(), |x| with.apart((x, y), with, (x, glass)) > ICON) >= 0.5).map(|y| y as f64 / with.scale)
    };
    Some(Drawn { glass: [left, top, right, bottom].map(|v| v as f64 / with.scale), icons: icons.iter().map(icon).collect() })
}

#[test]
fn a_dock_is_found_on_a_picture() {
    for scale in [1usize, 2] {
        let (width, height) = (800 * scale, 600 * scale);
        // A picture on the desktop that isn't one color, and on it a glass with three icons, somewhat lower than the list says.
        let ground = |x: usize, y: usize| [(x / scale / 8) as u8, (y / scale / 8) as u8, 90];
        let made = |paint: &dyn Fn(f64, f64, [u8; 3]) -> [u8; 3]| Picture {
            width,
            rgba: (0..width * height)
                .flat_map(|k| {
                    let (x, y) = (k % width, k / width);
                    let [r, g, b] = paint(x as f64 / scale as f64, y as f64 / scale as f64, ground(x, y));
                    [r, g, b, 255]
                })
                .collect(),
            scale: scale as f64,
        };
        let within = |x: f64, y: f64, [l, t, r, b]: [f64; 4]| x >= l && x < r && y >= t && y < b;
        let icons = [250.0, 400.0, 500.0];
        let without = made(&|_, _, under| under);
        let with = made(&|x, y, under| {
            if icons.iter().any(|mid| within(x, y, [mid - 20.0, 547.0, mid + 20.0, 587.0])) {
                [200, 40, 40]
            } else if within(x, y, [202.0, 540.0, 598.0, 594.0]) || within(x, y, [215.0, 510.0, 285.0, 530.0]) {
                under.map(|v| v + 30)
            } else {
                under
            }
        });
        let found = measured(&with, &without, &Rect::new(200, 534, 600, 590), &icons).unwrap();
        assert_eq!(found.glass, [202.0, 540.0, 598.0, 594.0]);
        assert_eq!(found.icons, [Some(547.0); 3]);
        assert!(measured(&without, &without, &Rect::new(200, 534, 600, 590), &icons).is_none(), "no Dock there");
    }
}

pub(super) fn run(command: &mut Command) {
    assert!(command.status().expect("a command").success(), "{command:?}");
}

/// Moves the pointer there on a way, as a hand does.
pub(super) fn point(x: f64, y: f64) {
    for at in way_to(y) {
        move_to(x, at);
        std::thread::sleep(STEP);
    }
}

/// How high the pointer is on its way to there, one step after the other.
fn way_to(y: f64) -> impl Iterator<Item = f64> {
    (0..20).rev().map(move |k| y - 4.0 * k as f64)
}
const STEP: Duration = Duration::from_millis(20);
/// How long a Dock that is to move is looked at before the pointer sets out.
const STANDS: Duration = Duration::from_millis(300);

fn move_to(x: f64, y: f64) {
    let moved = CGEvent::new_mouse_event(None, CGEventType::MouseMoved, CGPoint { x, y }, CGMouseButton::Left);
    CGEvent::post(CGEventTapLocation::HIDEventTap, moved.as_deref());
}

/// How far down the screen's work area reaches, as a program that begins now is told.
fn work_ends() -> f64 {
    let ask = "ObjC.import('AppKit'); const s = $.NSScreen.screens.objectAtIndex(0); s.frame.size.height - s.visibleFrame.origin.y";
    let said = Command::new("/usr/bin/osascript").args(["-l", "JavaScript", "-e", ask]).output().expect("osascript");
    String::from_utf8_lossy(&said.stdout).trim().parse().unwrap_or(f64::NAN)
}

/// The Dock along the bottom, hiding itself or not, as far as `Dock` asks for it.
fn bar(monitor: &Monitor, auto_hide: bool) -> Taskbar {
    Taskbar { id: DOCK_ID, monitor: monitor.id.clone(), bounds: Rect::default(), edge: Edge::Bottom, auto_hide, z: 0, slide: None }
}

/// The Dock after it has started, as soon as it has been the way it should be for a while.
fn dock_when(monitor: &Monitor, hides: bool, is: impl Fn(Shows) -> bool) -> Dock {
    let bar = bar(monitor, hides);
    let (started, mut dock, mut since) = (Instant::now(), None::<Dock>, None);
    loop {
        std::thread::sleep(Duration::from_millis(100));
        if dock.is_none() {
            dock = ax::pid_of(super::dock::BUNDLE).map(Dock::new);
        }
        let state = dock.as_mut().and_then(|d| d.look(&bar, std::slice::from_ref(monitor)).ok());
        if state.is_none() {
            dock = None; // (It has just started, or is about to end.)
        }
        since = state.is_some_and(&is).then(|| since.unwrap_or_else(Instant::now));
        if since.is_some_and(|t: Instant| t.elapsed() > Duration::from_secs(2)) {
            return dock.expect("the Dock");
        }
        assert!(started.elapsed() < Duration::from_secs(30), "the Dock doesn't get there: {state:?}");
    }
}

/// Has the Dock hide itself or stay up, and start anew with that.
fn restart(hides: bool) {
    run(Command::new("/usr/bin/defaults").args(["write", super::dock::BUNDLE, "autohide", "-bool", if hides { "true" } else { "false" }]));
    run(Command::new("/usr/bin/killall").arg("Dock"));
    std::thread::sleep(Duration::from_secs(3));
}

/// Where the Dock's list begins, every few milliseconds, while the pointer brings it out and sends it away, twice: the course that desktop/app/slide.js
/// goes by comes from a film of the screen, and the app sees the list. And when the Dock said that something was selected in it (`Heard::Shown`). It is
/// looked at from before the pointer sets out: the slide can be over before the pointer has gone its way.
#[test]
#[ignore]
fn live_dock_slides() {
    let theirs = std::env::var("RUNNER_ENVIRONMENT").is_ok_and(|v| v == "github-hosted");
    assert!(theirs, "only on a Mac of GitHub's: it changes the Dock's settings and moves the pointer");
    ax::set_default_timeout();
    assert!(trusted(), "macOS doesn't let this program ask the Dock");
    run(&mut Command::new("/usr/bin/sw_vers"));
    restart(true);
    let monitor = super::super::snapshot().monitors.into_iter().find(|m| m.primary).expect("a screen");
    let screen = monitor.bounds;
    let middle = ((screen.left + screen.right) as f64 / 2.0, (screen.top + screen.bottom) as f64 / 2.0);
    point(middle.0, middle.1);
    let pid = dock_when(&monitor, true, |s| s == Shows::Hidden).pid;
    let app = Application::new(pid);
    let is_list = |k: &Element| ax::attr(k, Name::Role).is_ok_and(|r| ax::string(Some(&r)) == "AXList");
    let list = app.children().expect("the Dock").into_iter().find(is_list).expect("its list");
    let _observer = Observer::new(pid, &app, &[Heard::Shown]);
    let mut still = Vec::new();
    for (what, y) in [("coming", screen.bottom as f64 - 1.0), ("going", middle.1), ("coming", screen.bottom as f64 - 1.0), ("going", middle.1)] {
        take_heard();
        let (start, mut way, mut steps) = (Instant::now(), way_to(y), Vec::<(f64, f64)>::new());
        let (mut tops, mut said, mut looks) = (Vec::<(f64, i32)>::new(), Vec::new(), 0);
        while start.elapsed() < STANDS + Duration::from_secs(2) {
            super::run_loop_for(Duration::from_millis(2), false);
            let ms = || start.elapsed().as_secs_f64() * 1e3;
            if !take_heard().is_empty() {
                said.push(ms());
            }
            let frame = ax::attrs(&list, &[Name::Position, Name::Size]).ok().and_then(|v| ax::frame(v[0].as_deref(), v[1].as_deref()));
            looks += 1;
            if let Some(f) = frame.filter(|f| tops.last().is_none_or(|t| t.1 != f.top)) {
                tops.push((ms(), f.top));
            }
            if start.elapsed() >= STANDS + STEP * steps.len() as u32 {
                if let Some(at) = way.next() {
                    steps.push((ms(), at));
                    move_to(middle.0, at);
                }
            }
        }
        // It comes for the pointer's last step, which is at the screen's edge, and goes for its first, which is far from the Dock.
        let (first, last) = (steps[0].0, steps[steps.len() - 1].0);
        let calls = if what == "coming" { last } else { first };
        println!("\n{what}: the pointer set out at {first:.0} ms and was there at {last:.0}; the screen ends at {}; {looks} looks in {:.0} ms", screen.bottom, start.elapsed().as_secs_f64() * 1e3);
        // (The first top is where it stood.)
        let Some(&(moves, _)) = tops.get(1) else {
            println!("  it didn't move: its top stays at {tops:?}; it said something at {said:?} ms");
            still.push(what);
            continue;
        };
        println!("  first seen to move {:.0} ms after the step it {} for; from then on, the list's top by the milliseconds:", moves - calls, if what == "coming" { "comes" } else { "goes" });
        println!("  {}", tops.iter().map(|(ms, top)| format!("{:.0}: {top}", ms - moves)).collect::<Vec<_>>().join(", "));
        println!("  it said something at {:?}, by the same clock", said.iter().map(|ms| (ms - moves).round()).collect::<Vec<_>>());
    }
    assert!(still.is_empty(), "the Dock didn't move: {still:?}");
}

#[test]
#[ignore]
fn live_dock_as_drawn() {
    let theirs = std::env::var("RUNNER_ENVIRONMENT").is_ok_and(|v| v == "github-hosted");
    assert!(theirs, "only on a Mac of GitHub's: it changes the Dock's settings, moves the pointer and takes pictures of the screen");
    ax::set_default_timeout();
    assert!(trusted(), "macOS doesn't let this program ask the Dock");
    run(&mut Command::new("/usr/bin/sw_vers"));
    let main = |snap: &super::Snapshot| snap.monitors.iter().find(|m| m.primary).expect("a screen").clone();
    let monitor = main(&super::super::snapshot());
    let screen = monitor.bounds;
    let middle = ((screen.left + screen.right) as f64 / 2.0, (screen.top + screen.bottom) as f64 / 2.0);

    restart(true);
    point(middle.0, middle.1);
    dock_when(&monitor, true, |s| s == Shows::Hidden);
    let (without, again) = (Picture::taken(&screen), Picture::taken(&screen));
    let all = without.rgba.len() / 4;
    let other = share(0..all, |k| without.apart((k % without.width, k / without.width), &again, (k % again.width, k / again.width)) > GLASS);
    println!("screen {screen:?}, {} pixels in a point; {:.2} % of it changes by itself", without.scale, other * 100.0);

    let mut wrong = Vec::new();
    for hides in [true, false] {
        if !hides {
            restart(false);
            point(middle.0, middle.1);
        } else {
            // To the left end of where it comes up.
            let at = dock_when(&monitor, true, |s| s == Shows::Hidden).frame().expect("its list");
            point(at.left as f64 + 12.0, screen.bottom as f64 - 1.0);
        }
        let dock = dock_when(&monitor, hides, |s| matches!(s, Shows::Shown(_)));
        let with = Picture::taken(&screen);
        let snap = super::super::snapshot();
        // (A program without an app's own loop, like this one, isn't told of the screen's new work area: then there is no bar yet.)
        let bar = snap.taskbars.iter().find(|t| t.id == DOCK_ID && t.auto_hide == hides).cloned().unwrap_or_else(|| bar(&monitor, hides));
        assert_eq!(bar.edge, Edge::Bottom);
        // What the list says as it is, and what we take that for.
        let (list, said) = dock.placed(false, S).expect("it shows");
        let (ours, spots) = dock.found(&bar, S).expect("it shows");
        let mids: Vec<f64> = spots.iter().map(|s| (s.x1 + s.x2) as f64 / 2.0).collect();
        println!("\na Dock that {}: its list {list:?}, we say {ours:?}; the bar {:?}, the screen's work area ends at {}", if hides { "hides itself" } else { "stays up" }, bar.bounds, work_ends());
        let Some(drawn) = measured(&with, &without, &list, &mids) else {
            wrong.push(format!("hides {hides}: no Dock on the picture"));
            continue;
        };
        println!("drawn (left, top, right, bottom): {:?}", drawn.glass);
        println!("icons' tops: said {:?}", said.iter().map(|s| s.y).collect::<Vec<_>>());
        println!("             ours {:?}", spots.iter().map(|s| s.y).collect::<Vec<_>>());
        println!("            drawn {:?}", drawn.icons);
        let off: Vec<f64> = [ours.left, ours.top, ours.right, ours.bottom].iter().zip(drawn.glass).map(|(o, d)| *o as f64 - d).collect();
        // (An icon needn't fill its square: the middle one of them tells.)
        let mut tops: Vec<f64> = spots.iter().zip(&drawn.icons).filter_map(|(s, d)| Some(s.y as f64 - (*d)?)).collect();
        tops.sort_by(f64::total_cmp);
        let icons = tops.get(tops.len() / 2).copied();
        println!("ours less drawn: glass {off:?}, the icons' tops {icons:?}");
        if off.iter().any(|v| v.abs() > CLOSE) || icons.is_none_or(|v| v.abs() > CLOSE) {
            wrong.push(format!("hides {hides}: glass {off:?}, icons {icons:?}"));
        }
    }
    assert!(wrong.is_empty(), "not drawn where we say, in points: {wrong:#?}");
}

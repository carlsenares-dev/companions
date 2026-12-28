//! The places in a window while it is zoomed to the whole screen and back: whether anybody could come down on one that isn't there once the window has settled. The
//! live part compiles and starts an app with one window (desktop/tests/live/zooming.swift), so it runs on a Mac of GitHub's only
//! (`rust: live_places_through_a_zoom` on macOS in `.github/workflows/soak.yml`).

use std::io::{BufRead, BufReader, Write};
use std::process::{Command, Stdio};
use std::time::Instant;

use super::super::super::{On, Rect, Spot, SpotKind};
use super::super::display;
use super::drawn::run;
use super::full_screen::{of, seen_now};
use super::{ax, place, trusted, AppParts, AppsControl, Looker};

const HELPER: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../tests/live/zooming.swift");

/// A place as the page was told of it, and whether anybody comes down on it by themselves (`Spot::free`).
#[derive(Clone, Debug, PartialEq)]
struct Place {
    id: String,
    kind: SpotKind,
    x1: i32,
    x2: i32,
    y: i32,
    catches: bool,
}

/// What the page was told at one time: the window's frame, and the places in it.
#[derive(Clone, Debug, PartialEq)]
struct Told {
    window: Rect,
    places: Vec<Place>,
}

fn told(window: Rect, spots: &[Spot], id: u64) -> Told {
    let place = |s: &Spot| Place { id: s.id.clone(), kind: s.kind, x1: s.x1, x2: s.x2, y: s.y, catches: s.free() };
    let mut places: Vec<_> = spots.iter().filter(|s| s.on == On::Window(id)).map(place).collect();
    places.sort_by(|a, b| (a.y, a.x1, &a.id).cmp(&(b.y, b.x1, &b.id)));
    Told { window, places }
}

/// The places that caught a fall while the window was as it is at the end and that aren't there then: how long they did, and which. (`all`: when each began, in ms.)
fn stale(all: &[(u64, Told)], until: u64) -> Vec<(u64, u64, i32)> {
    let Some((_, last)) = all.last() else { return Vec::new() };
    let ends = all.iter().skip(1).map(|(ms, _)| *ms).chain([until]);
    let there = |p: &Place| last.places.iter().any(|q| (p.kind, p.x1, p.x2, p.y) == (q.kind, q.x1, q.x2, q.y));
    let settled = all.iter().zip(ends).filter(|((_, t), _)| t.window == last.window);
    settled.flat_map(|((from, t), to)| t.places.iter().filter(|&p| p.catches && !there(p)).map(move |p| (*from, to, p.y))).collect()
}

#[test]
fn a_place_that_is_gone_once_the_window_has_settled_was_told_wrongly() {
    let (small, large) = (Rect::new(100, 100, 900, 600), Rect::new(0, 30, 1500, 980));
    let is = |window, ys: &[i32], catches| Told { window, places: ys.iter().map(|&y| Place { id: format!("p{y}"), kind: SpotKind::Edge, x1: 200, x2: 400, y, catches }).collect() };
    let told = |first: bool| [(0, is(small, &[560], true)), (100, is(large, &[], true)), (300, is(large, &[560, 700], first)), (900, is(large, &[700, 940], true))];
    assert_eq!(stale(&told(true), 4000), [(300, 900, 560)]);
    assert!(stale(&told(true)[..1], 4000).is_empty());
    assert!(stale(&told(false), 4000).is_empty(), "it caught nobody");
}

#[test]
#[ignore]
fn live_places_through_a_zoom() {
    let theirs = std::env::var("RUNNER_ENVIRONMENT").is_ok_and(|v| v == "github-hosted");
    assert!(theirs, "only on a Mac of GitHub's: it starts an app with a window in front of everything");
    ax::set_default_timeout();
    assert!(trusted(), "macOS doesn't let this program ask apps");
    run(&mut Command::new("/usr/bin/sw_vers"));
    // SAFETY: read once, for a test: nothing else uses AppKit in this program meanwhile.
    println!("screens: {:?}", display::refresh(unsafe { objc2::MainThreadMarker::new_unchecked() }));
    let app = std::env::temp_dir().join("companions-zooming");
    run(Command::new("/usr/bin/xcrun").args(["swiftc", "-O", HELPER, "-o"]).arg(&app));
    let mut child = Command::new(&app).stdin(Stdio::piped()).stdout(Stdio::piped()).spawn().expect("the helper");
    let pid = child.id();
    let mut says = String::new();
    BufReader::new(child.stdout.take().expect("its words")).read_line(&mut says).expect("a word");
    assert_eq!(says.trim(), "ready");
    let mut words = child.stdin.take().expect("its ears");

    let mut looker = Looker::new(AppParts { desktop: false, taskbar: false, ..AppParts::ALL }, AppsControl::default());
    // As the app does it: a look at the windows, a pass of the finder, and what is told of the window then.
    let mut watched = |seconds: u64| {
        let (start, mut all) = (Instant::now(), Vec::<(u64, Told)>::new());
        while start.elapsed().as_secs() < seconds {
            let (_, snap) = seen_now(pid);
            objc2::rc::autoreleasepool(|_| looker.step(Some(&snap), &[]));
            let (_, mut snap) = seen_now(pid);
            place(&looker.found(&snap), &mut snap, &looker.control.rules(), &[]);
            if let Some(w) = of(pid, &snap).first() {
                let now = told(w.bounds, &snap.spots, w.id);
                if all.last().is_none_or(|(_, t)| *t != now) {
                    let ms = start.elapsed().as_millis() as u64;
                    let floor = snap.monitors.iter().find(|m| m.primary).map(|m| m.work.bottom);
                    let seen = looker.seen.get(&w.id).map(|s| (s.looks, s.cut_short, s.parts.len()));
                    println!("  {ms:>5} ms: window {:?}, floor {floor:?}, looks, cut short, elements {seen:?}", now.window);
                    for Place { id, kind, x1, x2, y, catches } in &now.places {
                        println!("           {kind:?} {id} from {x1} to {x2} at {y}{}", if *catches { "" } else { ", catches nobody" });
                    }
                    all.push((ms, now));
                }
            }
            std::thread::sleep(looker.tick());
        }
        all
    };
    println!("\nbefore:");
    let before = watched(4);
    let mut wrong = Vec::new();
    let none = |all: &[(u64, Told)]| all.last().is_none_or(|(_, t)| !t.places.iter().any(|p| p.catches));
    if none(&before) {
        wrong.push("nobody can come down anywhere in the window, so this shows nothing".to_string());
    }
    for (round, word) in ["zoom", "zoom", "busy", "busy", "zoom", "zoom"].iter().enumerate() {
        println!("\n{word}, round {round}:");
        writeln!(words, "{word}").and_then(|()| words.flush()).expect("it listens");
        // (Longer than until the next regular look at a window in front. An app that was busy answers late, and only the look after
        // that one says whether what it showed is still there.)
        let seconds = if *word == "busy" { 18 } else { 9 };
        let all = watched(seconds);
        if all.iter().all(|(_, t)| t.window == all[0].1.window) {
            wrong.push(format!("round {round}: the window didn't change its size"));
        }
        if none(&all) {
            wrong.push(format!("round {round}, {word}: at the end nobody can come down anywhere in it"));
        }
        for (from, to, y) in stale(&all, 1000 * seconds) {
            wrong.push(format!("round {round}, {word}: a place at {y} from {from} to {to} ms that isn't there at the end"));
        }
    }
    let _ = child.kill();
    let _ = child.wait();
    assert!(wrong.is_empty(), "{wrong:#?}");
}

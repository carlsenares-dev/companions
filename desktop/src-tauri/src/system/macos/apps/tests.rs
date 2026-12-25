//! The spot finder's pure parts on made-up windows, and live runs on a real desktop (ignored: they
//! read the apps on screen, with the Accessibility permission of the terminal that runs them).

use super::*;
use crate::system::{Edge, Monitor, SpotKind, Taskbar};

const SCREEN: Rect = Rect::new(0, 0, 1512, 982);

fn win(id: u64, z: u32, bounds: Rect) -> AppWindow {
    AppWindow { id, pid: id as u32, owner: "App".into(), class: String::new(), bounds, z }
}

fn spot(id: &str, on: On, x1: i32, y: i32, app: &str) -> Spot {
    Spot {
        id: id.into(),
        on,
        kind: SpotKind::Edge,
        x1,
        x2: x1 + 100,
        y,
        room: Some(100),
        bar: None,
        line: None,
        stand_only: true,
        weight: 2.0,
        app: app.into(),
        app_name: app.into(),
    }
}

fn monitor() -> Monitor {
    Monitor {
        id: "display:1".into(),
        primary: true,
        bounds: SCREEN,
        work: Rect::new(0, 33, 1512, 982),
        scale: 1.0,
        dpr: 2.0,
        cutouts: Vec::new(),
    }
}

fn dock(auto_hide: bool) -> Taskbar {
    let bounds = if auto_hide { Rect::new(0, 982, 1512, 1042) } else { Rect::new(0, 910, 1512, 982) };
    Taskbar { id: DOCK_ID, monitor: "display:1".into(), bounds, edge: Edge::Bottom, auto_hide, z: 9 }
}

#[test]
fn only_windows_on_screen_are_matched_stage_manager_lists_the_others_too() {
    // Accessibility lists an app's windows in every stage; the snapshot has only those on
    // screen (CoreGraphics). A window it can't name (no CGWindowID) is left out as well.
    let on_screen: HashSet<u64> = [7, 9].into_iter().collect();
    let listed = vec![(Some(7u32), "front"), (Some(8), "another stage"), (None, "no id"), (Some(9), "behind")];
    let m = matched(listed, &on_screen);
    assert_eq!(m.len(), 2);
    assert_eq!((m[&7], m[&9]), ("front", "behind"));
}

#[test]
fn spots_move_with_their_window_and_go_when_it_changes_size() {
    let mut found = Found::default();
    let at = Rect::new(100, 100, 700, 600);
    found.windows.insert(1, Placed { at, spots: vec![spot("f", On::Window(1), 200, 150, "com.apple.Safari")] });
    found.windows.insert(2, Placed { at, spots: vec![spot("g", On::Window(2), 200, 150, "com.apple.TextEdit")] });
    found.windows.insert(3, Placed { at, spots: vec![spot("h", On::Window(3), 200, 150, "com.apple.Notes")] });
    // 1 moved by (50, 20); 2 changed size; 3 isn't on screen any more.
    let mut snap = Snapshot {
        monitors: vec![monitor()],
        windows: vec![win(1, 2, Rect::new(150, 120, 750, 620)), win(2, 1, Rect::new(100, 100, 800, 600))],
        ..Snapshot::default()
    };
    place(&found, &mut snap, &SpotRules::default());
    assert_eq!(snap.spots.len(), 1);
    assert_eq!((snap.spots[0].id.as_str(), snap.spots[0].x1, snap.spots[0].y), ("f", 250, 170));
    // A program switched off by its bundle id (any case): none of its spots.
    place(&found, &mut snap, &SpotRules::new(true, true, true, ["COM.APPLE.SAFARI"]));
    assert!(snap.spots.is_empty());
}

#[test]
fn a_dock_that_hides_itself_takes_its_real_frame_while_it_shows() {
    let frame = Rect::new(200, 915, 1300, 967);
    let icons = vec![spot("dock1", On::Desktop, 220, 925, dock::BUNDLE), spot("dock2", On::Desktop, 280, 925, dock::BUNDLE)];
    let found = Found { dock: Some((frame, icons)), ..Found::default() };
    let mut snap = Snapshot { monitors: vec![monitor()], taskbars: vec![dock(true)], ..Snapshot::default() };
    place(&found, &mut snap, &SpotRules::default());
    assert_eq!(snap.taskbars[0].bounds, frame);
    assert!(snap.taskbars[0].auto_hide, "still no floor");
    assert_eq!(snap.spots.len(), 2);
    assert!(snap.spots.iter().all(|s| s.on == On::Taskbar(DOCK_ID)));
    // In the world its icons are in front of the windows behind it, and on the overlay.
    let world = crate::system::to_world(&snap, "display:1", 0.0).unwrap();
    let dock_key = crate::system::taskbar_key(DOCK_ID);
    assert!(world.occluders.iter().any(|o| o.id == dock_key && o.t == 915.0));
    assert_eq!(world.surfaces.iter().filter(|s| s.owner_id == dock_key && s.y == 925.0).count(), 2);
    assert!(world.surfaces.iter().any(|s| s.kind == "bar" && s.owner_id == dock_key && (s.x1, s.x2, s.y) == (200.0, 1300.0, 915.0)));
    // A Dock that stays up keeps its strip (the floor lies on it).
    let mut up = Snapshot { monitors: vec![monitor()], taskbars: vec![dock(false)], ..Snapshot::default() };
    place(&found, &mut up, &SpotRules::default());
    assert_eq!(up.taskbars[0].bounds, Rect::new(0, 910, 1512, 982));
    assert_eq!(up.spots.len(), 2);
    // The Dock's switch off: no icons (its frame still known from the last look).
    let mut off = Snapshot { monitors: vec![monitor()], taskbars: vec![dock(true)], ..Snapshot::default() };
    place(&found, &mut off, &SpotRules::new(true, false, true, Vec::<String>::new()));
    assert!(off.spots.is_empty());
    // Hidden (no frame found): nothing, and the snapshot's own strip.
    let mut hidden = Snapshot { monitors: vec![monitor()], taskbars: vec![dock(true)], ..Snapshot::default() };
    place(&Found::default(), &mut hidden, &SpotRules::default());
    assert_eq!((hidden.taskbars[0].bounds, hidden.spots.len()), (dock(true).bounds, 0));
}

#[test]
fn the_foreground_window_first_then_those_that_show_the_most() {
    let windows = vec![
        win(1, 5, Rect::new(0, 0, 400, 300)),
        win(2, 4, Rect::new(0, 0, 1512, 900)),
        win(3, 3, Rect::new(500, 0, 1500, 900)),
        win(4, 2, Rect::new(600, 100, 1400, 800)), // entirely behind 3
    ];
    let snap = Snapshot { windows, foreground: Some(3), ..Snapshot::default() };
    let ids: Vec<u64> = order(&snap, 4, |_| true).iter().map(|w| w.id).collect();
    assert_eq!(ids, [3, 2, 1]);
    // A window of an app switched off (here the front one) isn't looked into; it still covers
    // what is behind it.
    let ids: Vec<u64> = order(&snap, 4, |w| w.id != 3).iter().map(|w| w.id).collect();
    assert_eq!(ids, [2, 1]);
    // Nor is our own settings window, in front or not.
    let mut ours = snap.clone();
    ours.windows[2].pid = std::process::id();
    assert_eq!(order(&ours, 4, |_| true).iter().map(|w| w.id).collect::<Vec<_>>(), [2, 1]);
}

#[test]
fn the_switches_forget_what_they_switch_off() {
    let mut looker = Looker::new(AppParts::ALL, AppsControl::default());
    looker.desktop.push(spot("icon1", On::Desktop, 0, 50, "com.apple.finder"));
    looker.dock = Some(dock::Dock::new(std::process::id()));
    // Two windows of two apps (made up: no app element is asked anything here).
    for (id, pid, bundle) in [(1u64, 11u32, "com.apple.TextEdit"), (2, 12, "com.apple.Safari")] {
        let program = Program { bundle: bundle.into(), name: bundle.into() };
        looker.apps.insert(pid, App::new(pid, program));
        looker.seen.insert(id, Seen {
            pid,
            at: Rect::new(0, 0, 10, 10),
            controls: vec![spot("f", On::Window(id), 0, 5, bundle)],
            lines: Vec::new(),
            docs: Vec::new(),
            looked: None,
            looks: 1,
            read: None,
            cut_short: false,
            web: 0,
        });
    }
    // TextEdit switched off on its own, and the Dock's icons: those go, the rest stays.
    looker.follow(SpotRules::new(true, false, true, ["com.apple.textedit"]));
    assert!(looker.dock.is_none() && looker.desktop.len() == 1);
    assert_eq!(looker.seen.keys().copied().collect::<Vec<_>>(), [2]);
    assert!(!looker.apps.contains_key(&11) && looker.apps.contains_key(&12));
    // Desktop icons and inside apps off: nothing left; everything off means no calls at all.
    looker.follow(SpotRules::new(false, false, false, Vec::<String>::new()));
    assert!(looker.desktop.is_empty() && looker.seen.is_empty() && looker.apps.is_empty());
    assert!(looker.rules.nowhere());
    // Back on: due at once.
    looker.follow(SpotRules::default());
    assert_eq!((looker.desktop_looked, looker.desktop_checked, looker.dock_sought), (None, None, None));
}

#[test]
fn the_desktop_shows_unless_a_window_covers_the_whole_work_area() {
    let mut snap = Snapshot { monitors: vec![monitor()], windows: vec![win(1, 1, Rect::new(100, 100, 700, 600))], ..Snapshot::default() };
    assert!(desktop_shows(&snap));
    // A full-screen app: its window covers the screen below the menu bar.
    snap.windows.push(win(2, 2, Rect::new(0, 33, 1512, 982)));
    assert!(!desktop_shows(&snap));
}

#[test]
fn the_pace_on_battery_and_with_energy_saver() {
    assert_eq!((factor(AppsPace::Mains), factor(AppsPace::Battery), factor(AppsPace::Saver)), (1, 2, 3));
}

// ---------- live, on a real desktop ----------

/// Wall time and CPU time of this process for `f`.
fn timed<T>(f: impl FnOnce() -> T) -> (T, Duration, Duration) {
    let (t0, c0) = (Instant::now(), cpu());
    let out = f();
    (out, t0.elapsed(), cpu() - c0)
}

extern "C" {
    fn clock_gettime(clock: u32, tp: *mut [i64; 2]) -> i32;
}

fn cpu() -> Duration {
    const CLOCK_PROCESS_CPUTIME_ID: u32 = 12;
    let mut ts = [0i64; 2];
    // SAFETY: `ts` has timespec's layout on 64-bit macOS.
    unsafe { clock_gettime(CLOCK_PROCESS_CPUTIME_ID, &mut ts) };
    Duration::new(ts[0] as u64, ts[1] as u32)
}

/// Reads what is on screen now, twice (the Dock needs two looks to be still), and prints the
/// spots as JSON with the windows and the Dock; `COMPANIONS_SPOTS_JSON=<file>` writes them
/// there too (to draw them onto a screenshot).
#[test]
#[ignore]
fn live_spots() {
    println!("trusted {}, window ids {}", trusted(), ax::can_match_windows());
    let snap = super::super::snapshot();
    let mut looker = Looker::new(AppParts::ALL, AppsControl::default());
    for k in 0..2 {
        let ((), wall, used) = timed(|| objc2::rc::autoreleasepool(|_| looker.step(Some(&snap), &[])));
        let t = ax::take_tally();
        println!(
            "pass {k}: {:.1} ms wall, {:.1} ms CPU; {} calls, {:.1} ms in calls, slowest {:.1} ms, {} timeouts",
            wall.as_secs_f64() * 1e3,
            used.as_secs_f64() * 1e3,
            t.calls,
            t.time.as_secs_f64() * 1e3,
            t.slowest.as_secs_f64() * 1e3,
            t.timeouts
        );
        std::thread::sleep(DOCK_IDLE + Duration::from_millis(100));
    }
    // Once more after nothing changed: the text's glance only.
    let ((), wall, _) = timed(|| {
        for s in looker.seen.values_mut() {
            s.read = None;
        }
        objc2::rc::autoreleasepool(|_| looker.step(Some(&snap), &[]))
    });
    let t = ax::take_tally();
    println!("text again unchanged: {:.1} ms wall, {} calls", wall.as_secs_f64() * 1e3, t.calls);
    for (id, s) in &looker.seen {
        let w = snap.windows.iter().find(|w| w.id == *id).unwrap();
        let app = looker.apps.get(&s.pid).map(|a| a.program.clone()).unwrap_or_default();
        println!(
            "window {id} {} ({}) {:?}: {} fields, {} docs, {} seats, cut short {}, web areas {}, looks {}",
            app.bundle,
            app.name,
            (w.bounds.left, w.bounds.top, w.bounds.width(), w.bounds.height()),
            s.controls.len(),
            s.docs.len(),
            s.lines.len(),
            s.cut_short,
            s.web,
            s.looks
        );
        for d in &s.docs {
            println!("  doc area {:?} shown {:?}, {} lines: {:?}", d.area, d.shown, d.lines.len(), d.lines.iter().take(40).collect::<Vec<_>>());
        }
    }
    println!(
        "desktop shown {} (icon windows {:?}), {} icons; dock {:?}",
        looker.desktop_shown,
        looker.icon_windows,
        looker.desktop.len(),
        looker.dock.as_ref().map(|d| d.state)
    );
    let found = looker.found(&snap);
    let mut placed = snap.clone();
    place(&found, &mut placed, &SpotRules::default());
    let out = serde_json::json!({ "windows": placed.windows, "taskbars": placed.taskbars, "spots": placed.spots, "all": {
        "desktop": found.desktop, "dock": found.dock.as_ref().map(|d| &d.1),
        "windows": found.windows.values().flat_map(|p| p.spots.iter()).collect::<Vec<_>>(),
    }});
    println!("{}", serde_json::to_string_pretty(&placed.spots).unwrap());
    if let Ok(path) = std::env::var("COMPANIONS_SPOTS_JSON") {
        std::fs::write(path, serde_json::to_string_pretty(&out).unwrap()).unwrap();
    }
}

/// Runs the watcher with spots for `COMPANIONS_WATCH_SECONDS` (default 20): every change of
/// spots, the finder's numbers every 10 s, and this process's CPU. `COMPANIONS_APPS_PACE=off`
/// keeps it off (nobody on screen) to show that nothing is called then.
#[test]
#[ignore]
fn live_apps() {
    let seconds: u64 = std::env::var("COMPANIONS_WATCH_SECONDS").ok().and_then(|s| s.parse().ok()).unwrap_or(20);
    let control = AppsControl::default();
    if std::env::var("COMPANIONS_APPS_PACE").is_ok_and(|v| v == "off") {
        control.set_pace(AppsPace::Off);
    }
    let start = Instant::now();
    let cpu_before = cpu();
    let mut last: Vec<String> = Vec::new();
    let options = crate::system::WatchOptions { apps: Some(AppParts::ALL), control };
    let watcher = super::super::watch(options, move |s: &Snapshot| {
        let ids: Vec<String> = s.spots.iter().map(|p| format!("{}:{:?}", p.id, p.kind)).collect();
        if ids != last {
            let mut kinds: HashMap<String, usize> = HashMap::new();
            for p in &s.spots {
                *kinds.entry(format!("{:?}/{}", p.kind, p.app)).or_default() += 1;
            }
            println!("{:>6} ms: {} spots {:?}", start.elapsed().as_millis(), s.spots.len(), kinds);
            last = ids;
        }
    });
    for _ in 0..seconds {
        std::thread::sleep(Duration::from_secs(1));
        if let Some(stats) = take_stats() {
            println!("stats: {stats}");
        }
    }
    drop(watcher);
    let used = cpu() - cpu_before;
    println!("CPU {:.1} ms in {seconds} s = {:.3} % of a core", used.as_secs_f64() * 1e3, used.as_secs_f64() * 100.0 / seconds as f64);
}

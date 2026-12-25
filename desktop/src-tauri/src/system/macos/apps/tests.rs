//! The spot finder's pure parts on made-up windows, and live runs on a real desktop (ignored: they
//! read the apps on screen, with the Accessibility permission of the terminal that runs them).

use super::super::display::Icons;
use super::*;
use crate::system::{Desktop, Edge, Monitor, SpotKind, Taskbar};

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
        by_hand: false,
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
    // A Dock that stays up keeps its strip (the floor lies on it).
    let mut up = Snapshot { monitors: vec![monitor()], taskbars: vec![dock(false)], ..Snapshot::default() };
    place(&found, &mut up, &SpotRules::default());
    assert_eq!(up.taskbars[0].bounds, Rect::new(0, 910, 1512, 982));
    assert_eq!(up.spots.len(), 2);
    // The Dock's switch off: no icons (its frame still known from the last look).
    let mut off = Snapshot { monitors: vec![monitor()], taskbars: vec![dock(true)], ..Snapshot::default() };
    place(&found, &mut off, &SpotRules::new(true, false, true, Vec::<String>::new()));
    assert!(off.spots.is_empty());
    // Hidden or sliding (no frame found): nothing, and the snapshot's own strip.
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
        let program = Program { bundle: bundle.into(), name: bundle.into(), ..Program::default() };
        looker.apps.insert(pid, App::new(pid, program));
        let seen = Seen { controls: vec![spot("f", On::Window(id), 0, 5, bundle)], looks: 1, ..Seen::new(pid, Rect::new(0, 0, 10, 10), Depth::Fields) };
        looker.seen.insert(id, seen);
    }
    // TextEdit switched off on its own, and the Dock's icons: those go, the rest stays.
    looker.follow(SpotRules::new(true, false, true, ["com.apple.textedit"]));
    looker.in_sight.shown = true;
    assert!(looker.dock.is_none() && looker.desktop.len() == 1);
    assert_eq!(looker.seen.keys().copied().collect::<Vec<_>>(), [2]);
    assert!(!looker.apps.contains_key(&11) && looker.apps.contains_key(&12));
    // Desktop icons and inside apps off: nothing left; everything off means no calls at all.
    looker.follow(SpotRules::new(false, false, false, Vec::<String>::new()));
    assert!(looker.desktop.is_empty() && looker.seen.is_empty() && looker.apps.is_empty());
    assert!(looker.rules.nowhere() && !looker.in_sight.shown);
    // Back on: due at once.
    looker.follow(SpotRules::default());
    assert_eq!((looker.desktop_looked, looker.dock_sought), (None, None));
}

#[test]
fn a_page_gives_places_while_it_is_read_and_moves_with_its_window() {
    use controls::El;
    let window = Rect::new(100, 100, 1100, 800);
    let own = [
        El::new("AXWindow", "AXStandardWindow", window, None),
        El::new("AXGroup", "", Rect::new(100, 152, 1100, 800), Some(0)),
        El::new("AXScrollArea", "", Rect::new(100, 152, 1100, 800), Some(1)),
        El { read: controls::Read::Not, ..El::new("AXWebArea", "", Rect::new(100, -900, 1100, 4000), Some(2)) },
        El::new("AXToolbar", "", Rect::new(100, 100, 1100, 152), Some(0)),
    ];
    let view = Rect::new(100, 152, 1100, 800);
    let page = [
        El::new("AXWebArea", "", view, None),
        El::new("AXImage", "", Rect::new(300, 400, 700, 600), Some(0)),
    ];
    let program = Program { bundle: "com.example.mail".into(), name: "Mail".into(), ..Program::default() };
    let find = Find { fields: true, edges: true, by_hand: false };
    let measure = Measure { unit: 1.0, size: 3.0 };
    let mut seen = Seen { parts: controls::parts(&own, &window), ..Seen::new(11, window, Depth::All) };
    seen.area = Some(Area { element: ax::application(11), id: 7, index: 3, view });
    let picture = |s: &Seen| s.controls.iter().filter(|c| c.x1 >= 200).map(|c| (c.x1 / 100, c.y)).collect::<Vec<_>>();
    seen.places(measure, &program, find);
    assert_eq!(picture(&seen), [], "not read: kept free as a whole");
    seen.page = Some(Page { parts: controls::parts(&page, &view), ..Page::default() });
    seen.places(measure, &program, find);
    assert_eq!(picture(&seen), [(3, 400)]);
    // The window is dragged: the same places with it, also when they are worked out again.
    seen.go_to(&Rect::new(150, 130, 1150, 830));
    assert_eq!(picture(&seen), [(3, 430)]);
    seen.places(measure, &program, find);
    assert_eq!((picture(&seen), seen.area.as_ref().map(|a| a.view)), (vec![(3, 430)], Some(Rect::new(150, 182, 1150, 830))));
    // Another window comes in front: the page's places go, the window's own stay.
    let mut looker = Looker::new(AppParts::ALL, AppsControl::default());
    looker.apps.insert(11, App::new(11, program));
    looker.seen.insert(5, seen);
    looker.leave_pages(Some(5));
    assert_eq!(picture(&looker.seen[&5]), [(3, 430)]);
    looker.leave_pages(Some(6));
    assert_eq!(picture(&looker.seen[&5]), []);
    assert!(looker.seen[&5].page.is_none() && looker.seen[&5].area.is_some());
}

/// The desktop of the one monitor, its icons hidden by Stage Manager or not, behind this window.
fn with_desktop(icons_hidden: bool, window: Rect) -> Snapshot {
    let desktops = vec![Desktop { monitor: "display:1".into(), icons_hidden }];
    Snapshot { monitors: vec![monitor()], windows: vec![win(1, 1, window)], desktops, ..Snapshot::default() }
}

#[test]
fn icons_are_read_the_moment_stage_manager_shows_them() {
    let (t, small) = (Instant::now(), Rect::new(100, 100, 700, 600));
    let at = |ms: u64| t + Duration::from_millis(ms);
    let (hidden, shown) = (with_desktop(true, small), with_desktop(false, small));
    let stage = || Icons::HiddenInStage;
    // Hidden: no setting is read, however often it is checked.
    let mut icons = InSight::default();
    for look in 0..20 {
        assert!(!icons.check(&hidden, DESKTOP_GATE, at(100 * look), || panic!("nothing of the desktop shows")));
        assert!(!icons.shown);
    }
    // A click on the wallpaper, right after a check: at once, on battery too, and only once.
    assert!(icons.check(&shown, DESKTOP_GATE * 2, at(1950), stage) && icons.shown);
    assert!(!icons.check(&shown, DESKTOP_GATE * 2, at(2050), stage) && icons.shown);
    assert!(!icons.check(&shown, DESKTOP_GATE * 2, at(3050), stage) && icons.shown, "nor when it is due again");
    // Hidden again, at once, and back.
    assert!(!icons.check(&hidden, DESKTOP_GATE, at(3060), stage) && !icons.shown);
    assert!(icons.check(&shown, DESKTOP_GATE, at(3070), stage));
    // Another monitor's come into view as well: what is known may be old.
    let mut both = shown.clone();
    both.desktops.push(Desktop { monitor: "display:2".into(), icons_hidden: false });
    assert!(icons.check(&both, DESKTOP_GATE, at(3080), stage));
    // Nothing known any more (switched off and on): due at once.
    icons.forget();
    assert!(!icons.shown && icons.check(&both, DESKTOP_GATE, at(3081), stage));
}

#[test]
fn what_hides_the_desktops_icons_otherwise() {
    let (t, small) = (Instant::now(), Rect::new(100, 100, 700, 600));
    let shown = with_desktop(false, small);
    let check = |snapshot: &Snapshot, settings: Icons| {
        let mut icons = InSight::default();
        icons.check(snapshot, DESKTOP_GATE, t, || settings);
        icons.shown
    };
    assert!(check(&shown, Icons::Show));
    assert!(!check(&shown, Icons::Hidden));
    // Stage Manager hides them by its setting, and its window was never there: a macOS that has none, so they are hidden.
    assert!(!check(&shown, Icons::HiddenInStage));
    // The setting changes: followed when the next check is due.
    let mut icons = InSight::default();
    assert!(icons.check(&shown, DESKTOP_GATE, t, || Icons::Show));
    icons.check(&shown, DESKTOP_GATE, t + DESKTOP_GATE / 2, || Icons::Hidden);
    assert!(icons.shown);
    icons.check(&shown, DESKTOP_GATE, t + DESKTOP_GATE, || Icons::Hidden);
    assert!(!icons.shown);
    // A window over all of the work area, or no desktop on the screen (a full-screen app's Space).
    assert!(!check(&with_desktop(false, Rect::new(0, 33, 1512, 982)), Icons::Show));
    assert!(!check(&Snapshot { desktops: Vec::new(), ..shown }, Icons::Show));
}

#[test]
fn icons_go_with_the_look_that_sees_them_hidden_each_on_its_own_monitor() {
    let side = Monitor { id: "display:2".into(), primary: false, bounds: Rect::new(1512, 0, 3432, 1080), work: Rect::new(1512, 25, 3432, 1080), ..monitor() };
    // One at the right side of the first monitor, wide enough to reach beyond it, and one on the second.
    let found = Found { desktop: vec![spot("icon1", On::Desktop, 1400, 65, icons::FINDER), spot("icon2", On::Desktop, 1600, 65, icons::FINDER)], ..Found::default() };
    let placed = |one: Option<bool>, two: Option<bool>| {
        let desktops = [("display:1", one), ("display:2", two)];
        let desktops = desktops.into_iter().filter_map(|(id, hidden)| Some(Desktop { monitor: id.into(), icons_hidden: hidden? })).collect();
        let mut snap = Snapshot { monitors: vec![monitor(), side.clone()], desktops, ..Snapshot::default() };
        place(&found, &mut snap, &SpotRules::default());
        snap.spots.into_iter().map(|s| s.id).collect::<Vec<_>>()
    };
    assert_eq!(placed(Some(false), Some(false)), ["icon1", "icon2"]);
    assert_eq!(placed(Some(true), Some(false)), ["icon2"]);
    assert_eq!(placed(Some(false), Some(true)), ["icon1"]);
    assert_eq!(placed(Some(true), Some(true)), [""; 0]);
    // A full-screen app on the first one: its desktop isn't on screen.
    assert_eq!(placed(None, Some(false)), ["icon2"]);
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
        "desktop shown {} ({:?}), {} icons; dock {:?}",
        looker.in_sight.shown,
        snap.desktops,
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

/// What a process and those it started for its pages use: memory in MB and CPU time.
fn uses(pid: u32) -> (f64, Duration) {
    extern "C" {
        fn responsibility_get_pid_responsible_for_pid(pid: i32) -> i32;
        fn mach_timebase_info(info: *mut [u32; 2]) -> i32;
    }
    let mut unit = [0u32; 2];
    // SAFETY: `unit` has mach_timebase_info_data_t's layout.
    unsafe { mach_timebase_info(&mut unit) };
    let mut pids = vec![0i32; 8192];
    // SAFETY: the size is that of the buffer.
    let n = unsafe { libc::proc_listallpids(pids.as_mut_ptr().cast(), (pids.len() * 4) as i32) };
    let (mut bytes, mut ticks) = (0, 0);
    for p in pids.into_iter().take(n.max(0) as usize) {
        // SAFETY: a plain question about a process id; `info` is a live local of the asked flavor.
        unsafe {
            if p != pid as i32 && responsibility_get_pid_responsible_for_pid(p) != pid as i32 {
                continue;
            }
            let mut info: libc::rusage_info_v4 = std::mem::zeroed();
            if libc::proc_pid_rusage(p, libc::RUSAGE_INFO_V4, std::ptr::from_mut(&mut info).cast()) == 0 {
                bytes += info.ri_phys_footprint;
                ticks += info.ri_user_time + info.ri_system_time;
            }
        }
    }
    (bytes as f64 / 1048576.0, Duration::from_nanos(ticks * unit[0] as u64 / unit[1].max(1) as u64))
}

/// The window element its own process gave away as a token.
fn from_token(token: &[u8]) -> ax::Element {
    use objc2_core_foundation::{CFData, CFRetained};
    extern "C" {
        fn _AXUIElementCreateWithRemoteToken(token: &CFData) -> Option<std::ptr::NonNull<objc2_application_services::AXUIElement>>;
    }
    // SAFETY: made for this; the element follows the Create rule.
    unsafe { CFRetained::from_raw(_AXUIElementCreateWithRemoteToken(&CFData::from_bytes(token)).expect("a window")) }
}

/// Looks into the window in front for `COMPANIONS_WATCH_SECONDS` (default 5) as the finder does and
/// prints, whenever it changes, what reading it and its page cost and how many places of which kind
/// it has; at the end what the app read uses, before and after. No names, no texts.
/// `COMPANIONS_AX_WINDOW=<process id>`: that app's first window instead, or `=<file>`: the one whose
/// remote token is in the file; neither needs to be on the screen (so nothing covers what it has).
/// `COMPANIONS_AX_PAGES=on`: read its pages whatever draws them.
#[test]
#[ignore]
fn live_window() {
    let seconds: u64 = std::env::var("COMPANIONS_WATCH_SECONDS").ok().and_then(|s| s.parse().ok()).unwrap_or(5);
    let mut looker = Looker::new(AppParts { desktop: false, taskbar: false, ..AppParts::ALL }, AppsControl::default());
    let mut snap = super::super::snapshot();
    if let Ok(which) = std::env::var("COMPANIONS_AX_WINDOW") {
        let window = match which.parse::<u32>() {
            Ok(pid) => ax::elements(Some(&ax::attr(&ax::application(pid), ax::Name::Windows).unwrap())).remove(0),
            Err(_) => from_token(&std::fs::read(which).unwrap()),
        };
        let mut pid = 0;
        // SAFETY: `pid` is a live local.
        unsafe { window.pid(std::ptr::NonNull::from(&mut pid)) };
        let v = ax::attrs(&window, &[ax::Name::Position, ax::Name::Size]).unwrap();
        let bounds = ax::frame(v[0].as_deref(), v[1].as_deref()).unwrap();
        snap.windows = vec![AppWindow { id: 1, pid: pid as u32, owner: String::new(), class: String::new(), bounds, z: 0 }];
        snap.foreground = Some(1);
        let mut app = App::new(pid as u32, looker.program(pid as u32).clone());
        app.windows.insert(1, window);
        looker.apps.insert(pid as u32, app);
    }
    let front = snap.foreground;
    snap.windows.retain(|w| Some(w.id) == front);
    let Some(w) = snap.windows.first().cloned() else { return println!("no window in front") };
    if std::env::var("COMPANIONS_AX_PAGES").is_ok_and(|v| v == "on") {
        let app = looker.program(w.pid).bundle.clone();
        looker.control.set_rules(SpotRules::default().with_pages([app]));
    }
    let before = uses(w.pid);
    let (mut last, start, mut own) = (String::new(), Instant::now(), Duration::ZERO);
    while start.elapsed().as_secs() < seconds {
        let ((), wall, _) = timed(|| objc2::rc::autoreleasepool(|_| looker.step(Some(&snap), &[])));
        own += wall;
        if let Some(s) = looker.seen.get(&w.id) {
            let mut kinds = std::collections::BTreeMap::<String, usize>::new();
            for c in s.controls.iter().chain(&s.lines) {
                *kinds.entry(format!("{:?}{}", c.kind, if c.by_hand { " by hand" } else { "" })).or_default() += 1;
            }
            let page = s.page.as_ref().map(|p| p.cost.json());
            let now = format!("window {} cut short {}, page {}, places {kinds:?}", s.cost.json(), s.cut_short, page.unwrap_or_default());
            if now != last {
                println!("{:>5} ms: {now}; this pass {:.1} ms", start.elapsed().as_millis(), wall.as_secs_f64() * 1e3);
                last = now;
            }
        }
        std::thread::sleep(TICK);
    }
    let after = uses(w.pid);
    println!(
        "the app: {:.1} MB before, {:.1} MB after, {:.0} ms of CPU in {seconds} s; the finder waited {:.0} ms",
        before.0,
        after.0,
        (after.1 - before.1).as_secs_f64() * 1e3,
        own.as_secs_f64() * 1e3
    );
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

//! `to_world` with made-up desktops: two monitors (a 100 % primary, a 125 % laptop to its left),
//! taskbars on every side, windows across, beyond and off monitors.

use std::time::Duration;

use super::*;

const PRIMARY: &str = r"\\.\DISPLAY5";
const LAPTOP: &str = r"\\.\DISPLAY1";

fn primary(work: Rect) -> Monitor {
    Monitor {
        id: PRIMARY.into(),
        primary: true,
        bounds: Rect::new(0, 0, 1920, 1080),
        work,
        scale: 1.0,
        dpr: 1.0,
        cutouts: Vec::new(),
    }
}

/// 1920x1080 physical at 125 %, left of the primary and 120 px lower: negative x, offset y.
fn laptop() -> Monitor {
    Monitor {
        id: LAPTOP.into(),
        primary: false,
        bounds: Rect::new(-1920, 120, 0, 1200),
        work: Rect::new(-1920, 120, 0, 1140),
        scale: 1.25,
        dpr: 1.25,
        cutouts: Vec::new(),
    }
}

fn win(id: u64, z: u32, bounds: Rect) -> AppWindow {
    AppWindow { id, pid: 1000 + id as u32, owner: "app.exe".into(), class: "AppClass".into(), bounds, z, in_parts: None }
}

fn bar(id: u64, monitor: &str, bounds: Rect, edge: Edge, auto_hide: bool, z: u32) -> Taskbar {
    Taskbar { id, monitor: monitor.into(), bounds, edge, auto_hide, z, slide: None }
}

fn desktop(monitors: Vec<Monitor>, windows: Vec<AppWindow>, taskbars: Vec<Taskbar>) -> Snapshot {
    Snapshot { monitors, windows, taskbars, ..Snapshot::default() }
}

/// Both monitors with their bottom taskbars (z 50 and 49, in front of every window).
fn two_monitors(windows: Vec<AppWindow>) -> Snapshot {
    desktop(
        vec![primary(Rect::new(0, 0, 1920, 1032)), laptop()],
        windows,
        vec![
            bar(0xb0, PRIMARY, Rect::new(0, 1032, 1920, 1080), Edge::Bottom, false, 50),
            bar(0xb1, LAPTOP, Rect::new(-1920, 1140, 0, 1200), Edge::Bottom, false, 49),
        ],
    )
}

fn surface<'a>(world: &'a World, id: &str) -> Option<&'a Surface> {
    world.surfaces.iter().find(|s| s.id == id)
}

fn occluder<'a>(world: &'a World, id: &str) -> Option<&'a Occluder> {
    world.occluders.iter().find(|o| o.id == id)
}

#[track_caller]
fn near(actual: f64, expected: f64) {
    assert!((actual - expected).abs() < 1e-9, "{actual} != {expected}");
}

#[track_caller]
fn edge(world: &World, id: &str, x1: f64, x2: f64, y: f64) {
    let s = surface(world, id).unwrap_or_else(|| panic!("no surface {id}"));
    near(s.x1, x1);
    near(s.x2, x2);
    near(s.y, y);
}

#[track_caller]
fn rect_of(world: &World, id: &str, l: f64, t: f64, r: f64, b: f64) {
    let o = occluder(world, id).unwrap_or_else(|| panic!("no occluder {id}"));
    near(o.l, l);
    near(o.t, t);
    near(o.r, r);
    near(o.b, b);
}

#[test]
fn mixed_dpi_and_a_negative_origin() {
    // 400x400 physical, 200 px in from the laptop's left and top.
    let snap = two_monitors(vec![win(10, 3, Rect::new(-1720, 320, -1320, 720))]);
    let world = to_world(&snap, LAPTOP, 4.0).unwrap();
    assert_eq!(world.viewport, Viewport { width: 1536.0, height: 864.0, dpr: 1.25 });
    edge(&world, "win:a:top", 160.0 + 4.0, 480.0 - 4.0, 160.0);
    let s = surface(&world, "win:a:top").unwrap();
    assert_eq!((s.owner_id.as_str(), s.kind, s.weight), ("win:a", "edge", 2.0));
    rect_of(&world, "win:a", 160.0, 160.0, 480.0, 480.0);
    assert_eq!(occluder(&world, "win:a").unwrap().z, 3);

    let main = to_world(&snap, PRIMARY, 4.0).unwrap();
    assert_eq!(main.viewport, Viewport { width: 1920.0, height: 1080.0, dpr: 1.0 });
    assert!(surface(&main, "win:a:top").is_none() && occluder(&main, "win:a").is_none());
}

#[test]
fn a_window_across_both_monitors_is_on_both() {
    let snap = two_monitors(vec![win(0x2a, 1, Rect::new(-300, 200, 300, 600))]);

    // Laptop: from 300 px before its right edge, clipped there without an inset.
    let laptop = to_world(&snap, LAPTOP, 4.0).unwrap();
    edge(&laptop, "win:2a:top", 1296.0 + 4.0, 1536.0, 64.0);
    rect_of(&laptop, "win:2a", 1296.0, 64.0, 1536.0, 384.0);

    // Primary: the other 300 px, from x = 0.
    let main = to_world(&snap, PRIMARY, 4.0).unwrap();
    edge(&main, "win:2a:top", 0.0, 296.0, 200.0);
    rect_of(&main, "win:2a", 0.0, 200.0, 300.0, 600.0);
}

#[test]
fn z_order_becomes_z_with_the_front_highest() {
    let snap = two_monitors(vec![
        win(1, 3, Rect::new(100, 100, 600, 500)), // front
        win(2, 2, Rect::new(300, 200, 900, 700)),
        win(3, 1, Rect::new(500, 300, 1200, 900)), // back
    ]);
    let world = to_world(&snap, PRIMARY, 0.0).unwrap();
    let z = |id: &str| occluder(&world, id).unwrap().z;
    assert!(z("win:1") > z("win:2") && z("win:2") > z("win:3"));
    assert!(z("taskbar:b0") > z("win:1"));
    // Every window keeps its own edge; the engine decides which parts are hidden.
    assert_eq!(world.surfaces.len(), 3);
    edge(&world, "win:3:top", 500.0, 1200.0, 300.0);
}

#[test]
fn edges_and_rectangles_are_clipped_to_the_monitor() {
    let snap = desktop(
        vec![primary(Rect::new(0, 0, 1920, 1080))],
        vec![
            win(1, 2, Rect::new(1800, 300, 2200, 600)), // sticks out on the right (no monitor there)
            win(2, 1, Rect::new(200, -50, 700, 400)),   // its top is above the monitor
        ],
        Vec::new(),
    );
    let world = to_world(&snap, PRIMARY, 4.0).unwrap();
    edge(&world, "win:1:top", 1804.0, 1920.0, 300.0);
    rect_of(&world, "win:1", 1800.0, 300.0, 1920.0, 600.0);
    assert!(surface(&world, "win:2:top").is_none());
    rect_of(&world, "win:2", 200.0, 0.0, 700.0, 400.0);
}

#[test]
fn inset_trims_both_ends_and_drops_edges_too_short() {
    let snap = desktop(
        vec![primary(Rect::new(0, 0, 1920, 1080))],
        vec![win(1, 2, Rect::new(100, 100, 106, 300)), win(2, 1, Rect::new(400, 100, 800, 300))],
        Vec::new(),
    );
    let world = to_world(&snap, PRIMARY, 4.0).unwrap();
    assert!(surface(&world, "win:1:top").is_none(), "6 px wide minus 2 x 4 px");
    assert!(occluder(&world, "win:1").is_some(), "it still hides what is behind it");
    edge(&world, "win:2:top", 404.0, 796.0, 100.0);

    for inset in [0.0, -3.0, f64::NAN] {
        let world = to_world(&snap, PRIMARY, inset).unwrap();
        edge(&world, "win:1:top", 100.0, 106.0, 100.0);
        edge(&world, "win:2:top", 400.0, 800.0, 100.0);
    }
}

#[test]
fn the_floor_counts_less_than_any_place_on_a_window_or_the_desktop() {
    // The lightest of each: a window's top, a list row's short edge, a line's end; and the desktop's icons,
    // which share their weight.
    let lightest = [EDGE_WEIGHT, spots::WEIGHT_ITEM * 0.75, spots::WEIGHT_LINE, spots::WEIGHT_ICONS];
    assert!(lightest.iter().all(|&w| FLOOR_WEIGHT < w), "{lightest:?}");
    let snap = two_monitors(Vec::new());
    assert_eq!(to_world(&snap, PRIMARY, 0.0).unwrap().floor.weight, FLOOR_WEIGHT);
}

#[test]
fn the_top_of_a_bottom_taskbar_is_the_floor() {
    let snap = two_monitors(vec![win(1, 1, Rect::new(0, 0, 1920, 1032))]); // maximized
    let world = to_world(&snap, PRIMARY, 0.0).unwrap();
    assert_eq!(world.floor, Floor { x1: 0.0, x2: 1920.0, y: 1032.0, z: 50, weight: FLOOR_WEIGHT });
    assert!(world.surfaces.iter().all(|s| !s.id.starts_with("taskbar")), "not a surface");
    // It still hides what is behind it, but not the point under a companion's feet
    // (engine/world.js visibleOn checks floor y + 1).
    let t = occluder(&world, "taskbar:b0").unwrap();
    assert_eq!((t.l, t.r, t.b, t.z), (0.0, 1920.0, 1080.0, 50));
    assert!(t.t > world.floor.y + 1.0 && t.t <= world.floor.y + 2.0);

    // The laptop's own taskbar, at 125 %.
    let laptop = to_world(&snap, LAPTOP, 0.0).unwrap();
    assert_eq!(laptop.floor, Floor { x1: 0.0, x2: 1536.0, y: 816.0, z: 49, weight: FLOOR_WEIGHT });
    rect_of(&laptop, "taskbar:b1", 0.0, 818.0, 1536.0, 864.0);
}

#[test]
fn a_top_taskbar_leaves_the_floor_at_the_bottom() {
    let snap = desktop(
        vec![primary(Rect::new(0, 48, 1920, 1080))],
        vec![win(1, 1, Rect::new(100, 100, 500, 400))],
        vec![bar(0xb0, PRIMARY, Rect::new(0, 0, 1920, 48), Edge::Top, false, 2)],
    );
    let world = to_world(&snap, PRIMARY, 0.0).unwrap();
    assert_eq!(world.floor, Floor { x1: 0.0, x2: 1920.0, y: 1080.0, z: 3, weight: FLOOR_WEIGHT });
    rect_of(&world, "taskbar:b0", 0.0, 0.0, 1920.0, 48.0);
    assert!(world.surfaces.iter().all(|s| !s.id.starts_with("taskbar")));
}

#[test]
fn a_left_taskbar_shortens_the_floor() {
    let snap = desktop(
        vec![primary(Rect::new(62, 0, 1920, 1080))],
        Vec::new(),
        vec![bar(0xb0, PRIMARY, Rect::new(0, 0, 62, 1080), Edge::Left, false, 1)],
    );
    let world = to_world(&snap, PRIMARY, 0.0).unwrap();
    assert_eq!(world.floor, Floor { x1: 62.0, x2: 1920.0, y: 1080.0, z: 2, weight: FLOOR_WEIGHT });
    rect_of(&world, "taskbar:b0", 0.0, 0.0, 62.0, 1080.0);
}

#[test]
fn an_auto_hidden_taskbar_gives_the_monitor_bottom() {
    // Hidden: two pixels show at the bottom, the rest is below the monitor.
    let snap = desktop(
        vec![primary(Rect::new(0, 0, 1920, 1080))],
        vec![win(1, 1, Rect::new(0, 0, 1920, 1080))],
        vec![bar(0xb0, PRIMARY, Rect::new(0, 1078, 1920, 1126), Edge::Bottom, true, 2)],
    );
    let world = to_world(&snap, PRIMARY, 0.0).unwrap();
    assert_eq!(world.floor, Floor { x1: 0.0, x2: 1920.0, y: 1080.0, z: 3, weight: FLOOR_WEIGHT });
    rect_of(&world, "taskbar:b0", 0.0, 1078.0, 1920.0, 1080.0);
    assert!(world.surfaces.iter().all(|s| s.kind != "bar"), "nothing to stand on");
}

#[test]
fn the_floor_is_the_very_edge_of_the_screen_unless_something_else_takes_room_there() {
    let floor = |bottom| to_world(&desktop(vec![primary(Rect::new(0, 0, 1920, bottom))], Vec::new(), Vec::new()), PRIMARY, 0.0).unwrap().floor.y;
    // The work area to the bottom, or a few pixels short of it for a Dock that hides itself; then a bar of another program.
    assert_eq!([1080, 1076, 1050].map(floor), [1080.0, 1080.0, 1050.0]);
}

#[test]
fn a_bar_that_hides_itself_is_a_surface_over_the_floor_while_it_shows() {
    let at = |bounds: Rect, auto_hide| {
        let snap = desktop(vec![primary(Rect::new(0, 0, 1920, 1080))], Vec::new(), vec![bar(0xb0, PRIMARY, bounds, Edge::Bottom, auto_hide, 2)]);
        let world = to_world(&snap, PRIMARY, 4.0).unwrap();
        (world.floor.y, world.surfaces.iter().map(|s| (s.id.clone(), s.kind, s.x1, s.x2, s.y, s.weight)).collect::<Vec<_>>())
    };
    let hidden = at(Rect::new(0, 1078, 1920, 1126), true);
    // A taskbar on its way up, and a Dock, which is as wide as what is in it.
    for (l, r, top) in [(0, 1920, 1055), (0, 1920, 1032), (400, 1500, 1010)] {
        let top_of = ("taskbar:b0:top".to_string(), "bar", l as f64, r as f64, top as f64, 0.0);
        assert_eq!(at(Rect::new(l, top, r, top + 48), true), (hidden.0, vec![top_of]));
    }
    assert!(hidden.1.is_empty());
    // One that stays up is the floor.
    assert_eq!(at(Rect::new(0, 1032, 1920, 1080), false), (1032.0, Vec::new()));
}

#[test]
fn a_bar_that_stays_up_is_the_floor_all_along_the_screen_however_wide_it_is() {
    // A taskbar from side to side, and one that leaves some of the screen free beside it.
    for (l, r) in [(0, 1920), (400, 1500), (0, 1500)] {
        let snap = desktop(vec![primary(Rect::new(0, 0, 1920, 1032))], Vec::new(), vec![bar(0xb0, PRIMARY, Rect::new(l, 1032, r, 1080), Edge::Bottom, false, 2)]);
        let world = to_world(&snap, PRIMARY, 4.0).unwrap();
        assert_eq!(world.floor, Floor { x1: 0.0, x2: 1920.0, y: 1032.0, z: 2, weight: FLOOR_WEIGHT }, "{l} to {r}");
        assert!(world.surfaces.is_empty(), "{l} to {r}: {:?}", world.surfaces);
    }
}

#[test]
fn a_bar_on_its_way_says_when_it_was_looked_at_and_is_there_from_its_first_row_on() {
    let world = |top: i32, look: u32, ago: u64| {
        let slide = Some(Slide { seen: Instant::now() - Duration::from_millis(ago), look, out: 1020 });
        let bars = vec![Taskbar { slide, ..bar(0xb0, PRIMARY, Rect::new(400, top, 1500, top + 48), Edge::Bottom, true, 2) }];
        to_world_in(&desktop(vec![primary(Rect::new(0, 0, 1920, 1080))], Vec::new(), bars), PRIMARY, 4.0, 2.0).unwrap()
    };
    let slide = world(1050, 7, 40).surfaces[0].slide.unwrap();
    assert_eq!((slide.look, slide.out), (7, 510.0), "in the page's pixels");
    assert!((40.0..1000.0).contains(&slide.ago), "{}", slide.ago);
    // The same look a little later is no other world, another look at the same place is.
    assert_eq!(world(1050, 7, 40), world(1050, 7, 60));
    assert_ne!(world(1050, 7, 40), world(1050, 8, 40));
    // Two rows of it are a strip that a hidden one may keep, unless it is on its way.
    assert_eq!(world(1078, 7, 40).surfaces.iter().map(|s| s.kind).collect::<Vec<_>>(), ["bar"]);
}

#[test]
fn a_bar_hidden_over_a_side_of_its_monitor_is_not_on_the_one_beside_it() {
    let own = Rect::new(0, 0, 1920, 1080);
    let beside = |bounds: Rect| Monitor { id: "BESIDE".into(), primary: false, bounds, ..primary(bounds) };
    // The monitor that way, and the bar hidden: all of it out there, and with 2 pixels left on its own.
    for (edge, other, hidden) in [
        (Edge::Bottom, Rect::new(0, 1080, 1920, 2160), [Rect::new(0, 1080, 1920, 1140), Rect::new(0, 1078, 1920, 1126)]),
        (Edge::Bottom, Rect::new(-600, 1080, 900, 2000), [Rect::new(400, 1080, 1500, 1140), Rect::new(0, 1078, 1920, 1126)]),
        (Edge::Top, Rect::new(0, -1080, 1920, 0), [Rect::new(0, -60, 1920, 0), Rect::new(0, -46, 1920, 2)]),
        (Edge::Left, Rect::new(-1920, 0, 0, 1080), [Rect::new(-60, 0, 0, 1080), Rect::new(-60, 0, 2, 1080)]),
        (Edge::Right, Rect::new(1920, 0, 3840, 1080), [Rect::new(1920, 0, 1980, 1080), Rect::new(1918, 0, 1980, 1080)]),
    ] {
        let world = |bounds, id| to_world(&desktop(vec![primary(own), beside(other)], Vec::new(), vec![bar(0xb0, PRIMARY, bounds, edge, true, 2)]), id, 4.0).unwrap();
        for bounds in hidden {
            let there = world(bounds, "BESIDE");
            assert!(there.surfaces.is_empty() && there.occluders.is_empty(), "{edge:?} at {bounds:?}: {:?}, {:?}", there.surfaces, there.occluders);
        }
        // What is left of it on its own monitor is there, and so is all of it while it shows.
        assert_eq!(world(hidden[1], PRIMARY).occluders.len(), 1, "{edge:?}");
    }
    let shown = desktop(vec![primary(own), beside(Rect::new(0, 1080, 1920, 2160))], Vec::new(), vec![bar(0xb0, PRIMARY, Rect::new(0, 1032, 1920, 1080), Edge::Bottom, true, 2)]);
    assert_eq!(to_world(&shown, PRIMARY, 4.0).unwrap().surfaces.iter().map(|s| (s.kind, s.y)).collect::<Vec<_>>(), [("bar", 1032.0)]);
    assert!(to_world(&shown, "BESIDE", 4.0).unwrap().occluders.is_empty());
}

#[test]
fn a_window_off_this_monitor_is_left_out() {
    let snap = two_monitors(vec![
        win(1, 3, Rect::new(-900, 300, -400, 700)), // laptop only
        win(2, 2, Rect::new(-500, 300, 0, 700)),    // ends exactly where the primary starts
        win(3, 1, Rect::new(300, 1080, 900, 1300)), // starts exactly at the primary's bottom
    ]);
    let world = to_world(&snap, PRIMARY, 0.0).unwrap();
    assert!(world.surfaces.is_empty());
    assert_eq!(world.occluders.iter().map(|o| o.id.as_str()).collect::<Vec<_>>(), ["taskbar:b0"]);
    let laptop = to_world(&snap, LAPTOP, 0.0).unwrap();
    assert!(surface(&laptop, "win:1:top").is_some() && surface(&laptop, "win:2:top").is_some());
    assert!(occluder(&laptop, "win:3").is_none());
}

#[test]
fn an_unknown_monitor_has_no_world() {
    assert!(to_world(&two_monitors(Vec::new()), r"\\.\DISPLAY9", 0.0).is_none());
    assert!(to_world(&Snapshot::default(), PRIMARY, 0.0).is_none());
}

#[test]
fn json_uses_the_runtime_names() {
    let mut snap = two_monitors(vec![win(0x2a, 1, Rect::new(100, 100, 500, 400))]);
    snap.foreground = Some(0x2a);
    let world = serde_json::to_value(to_world(&snap, PRIMARY, 4.0).unwrap()).unwrap();
    assert_eq!(world["viewport"], serde_json::json!({ "width": 1920.0, "height": 1080.0, "dpr": 1.0 }));
    assert_eq!(world["ceiling"], 0.0);
    assert_eq!(world["floor"], serde_json::json!({ "x1": 0.0, "x2": 1920.0, "y": 1032.0, "z": 50, "weight": FLOOR_WEIGHT }));
    assert_eq!(
        world["surfaces"][0],
        serde_json::json!({
            "id": "win:2a:top", "ownerId": "win:2a", "kind": "edge", "x1": 104.0, "x2": 496.0, "y": 100.0, "weight": 2.0
        })
    );
    assert_eq!(
        world["occluders"][0],
        serde_json::json!({ "id": "win:2a", "z": 1, "l": 100.0, "t": 100.0, "r": 500.0, "b": 400.0 })
    );

    let json = serde_json::to_value(&snap).unwrap();
    assert_eq!(json["taskbars"][0]["autoHide"], false);
    assert_eq!(json["taskbars"][0]["edge"], "bottom");
    let work = serde_json::json!({ "left": -1920, "top": 120, "right": 0, "bottom": 1140 });
    assert_eq!(json["monitors"][1]["work"], work);
    assert_eq!(json["foreground"], 0x2a);
    assert_eq!(json["fullscreen"], serde_json::json!([]));
    let power = serde_json::to_value(Power { on_battery: true, battery_saver: false }).unwrap();
    assert_eq!(power, serde_json::json!({ "onBattery": true, "batterySaver": false }));
}

/// A Mac's built-in display in points (2 device pixels each) with the camera notch in the middle
/// of its 33-point menu bar.
fn notched() -> Monitor {
    Monitor {
        id: "display:1".into(),
        primary: true,
        bounds: Rect::new(0, 0, 1512, 982),
        work: Rect::new(0, 33, 1512, 982),
        scale: 1.0,
        dpr: 2.0,
        cutouts: vec![Rect::new(665, 0, 850, 32)],
    }
}

#[test]
fn the_ceiling_is_the_bottom_of_what_covers_the_top() {
    let ceiling = |m: Monitor, unit: f64| {
        let (id, snap) = (m.id.clone(), desktop(vec![m], Vec::new(), Vec::new()));
        to_world_in(&snap, &id, 0.0, unit).unwrap().ceiling
    };
    // A Mac's menu bar, also in a page of device pixels.
    assert_eq!(ceiling(notched(), 1.0), 33.0);
    assert_eq!(ceiling(notched(), 0.5), 66.0);
    // Nothing at the top; a taskbar there; a monitor lower than the primary, at 125 %.
    assert_eq!(ceiling(primary(Rect::new(0, 0, 1920, 1032)), 1.0), 0.0);
    assert_eq!(ceiling(primary(Rect::new(0, 48, 1920, 1080)), 1.0), 48.0);
    assert_eq!(ceiling(laptop(), 1.25), 0.0);
    assert_eq!(ceiling(Monitor { work: Rect::new(-1920, 180, 0, 1200), ..laptop() }, 1.25), 48.0);
}

/// An edge's stretch, room and whether bodies stay inside it.
fn piece(world: &World, id: &str) -> Option<(f64, f64, f64, Option<f64>, bool)> {
    surface(world, id).map(|s| (s.x1, s.x2, s.y, s.room, s.inside == Some(true)))
}

#[test]
fn edges_under_a_cutout_leave_room_and_keep_bodies_beside_it() {
    let snap = desktop(
        vec![notched()],
        vec![
            win(1, 4, Rect::new(0, 33, 1512, 982)),    // full screen below the menu bar
            win(2, 3, Rect::new(300, 100, 1200, 700)), // across the notch, 68 points below it
            win(3, 2, Rect::new(700, 150, 1000, 600)), // starting under it
            win(4, 1, Rect::new(900, 40, 1300, 500)),  // beside it
        ],
        Vec::new(),
    );
    let world = to_world(&snap, "display:1", 4.0).unwrap();
    // Right under the notch there is a point of room: nobody fits, but the stretch says so.
    assert_eq!(piece(&world, "win:1:top"), Some((4.0, 665.0, 33.0, None, true)));
    assert_eq!(piece(&world, "win:1:1:top"), Some((665.0, 850.0, 33.0, Some(1.0), false)));
    assert_eq!(piece(&world, "win:1:2:top"), Some((850.0, 1508.0, 33.0, None, true)));
    assert_eq!(piece(&world, "win:2:top"), Some((304.0, 665.0, 100.0, None, true)));
    assert_eq!(piece(&world, "win:2:1:top"), Some((665.0, 850.0, 100.0, Some(68.0), false)));
    assert_eq!(piece(&world, "win:2:2:top"), Some((850.0, 1196.0, 100.0, None, true)));
    // The first stretch keeps the edge's id.
    assert_eq!(piece(&world, "win:3:top"), Some((704.0, 850.0, 150.0, Some(118.0), false)));
    assert_eq!(piece(&world, "win:3:1:top"), Some((850.0, 996.0, 150.0, None, true)));
    assert_eq!(piece(&world, "win:4:top"), Some((904.0, 1296.0, 40.0, None, false)));
    assert_eq!(world.surfaces.len(), 9);
    // Each stretch belongs to its window, which still hides what is behind it whole.
    assert!(world.surfaces.iter().filter(|s| s.id.starts_with("win:2:")).all(|s| s.owner_id == "win:2"));
    rect_of(&world, "win:2", 300.0, 100.0, 1200.0, 700.0);
}

/// Where an edge's whole begins and which edge it is a piece of, as told.
fn whole(world: &World, id: &str) -> Option<(Option<f64>, Option<String>)> {
    surface(world, id).map(|s| (s.from, s.edge.clone()))
}

#[test]
fn pieces_say_where_their_edge_begins() {
    let snap = |left, right| desktop(vec![notched()], vec![win(1, 1, Rect::new(left, 100, right, 700))], Vec::new());
    // Whole on the monitor: the first piece begins where the edge does and has its id.
    let world = to_world(&snap(300, 1200), "display:1", 4.0).unwrap();
    let of = |from: Option<f64>, piece: bool| Some((from, piece.then(|| "win:1:top".to_string())));
    assert_eq!(whole(&world, "win:1:top"), of(None, false));
    assert_eq!(whole(&world, "win:1:1:top"), of(Some(304.0), true));
    assert_eq!(whole(&world, "win:1:2:top"), of(Some(304.0), true));
    // Out over the left side: so does nothing of it, and the first piece says so, too.
    let world = to_world(&snap(-200, 1000), "display:1", 4.0).unwrap();
    assert_eq!(piece(&world, "win:1:top"), Some((0.0, 665.0, 100.0, None, true)));
    assert_eq!(whole(&world, "win:1:top"), of(Some(-196.0), false));
    assert_eq!(whole(&world, "win:1:1:top"), of(Some(-196.0), true));
    // Out over the right side, every piece says where it ends.
    let world = to_world(&snap(300, 1600), "display:1", 4.0).unwrap();
    assert!(world.surfaces.len() == 3 && world.surfaces.iter().all(|s| s.to == Some(1596.0)));
    // An edge that begins under the cutout.
    let world = to_world(&snap(700, 1000), "display:1", 4.0).unwrap();
    assert_eq!((whole(&world, "win:1:top"), whole(&world, "win:1:1:top")), (of(None, false), of(Some(704.0), true)));
    // Without a cutout only what is out over the left side has more to say.
    let plain = to_world(&two_monitors(vec![win(1, 1, Rect::new(-50, 10, 400, 900))]), PRIMARY, 0.0).unwrap();
    assert_eq!(whole(&plain, "win:1:top"), of(Some(-50.0), false));
    let json = serde_json::to_value(&plain).unwrap();
    assert_eq!((&json["surfaces"][0]["from"], json["surfaces"][0].get("edge")), (&serde_json::json!(-50.0), None));
}

#[test]
fn edges_out_of_a_tall_companions_reach_stay_whole() {
    // 400 logical pixels: the tallest companion at the biggest size.
    let snap = |top| desktop(vec![notched()], vec![win(1, 1, Rect::new(300, top, 1200, 900))], Vec::new());
    let world = to_world(&snap(432), "display:1", 0.0).unwrap();
    assert_eq!(world.surfaces.len(), 1);
    assert_eq!(piece(&world, "win:1:top"), Some((300.0, 1200.0, 432.0, None, false)));
    let world = to_world(&snap(431), "display:1", 0.0).unwrap();
    assert_eq!(piece(&world, "win:1:1:top"), Some((665.0, 850.0, 431.0, Some(399.0), false)));
    // Windows' monitors have no cutouts: nothing changes there.
    let plain = two_monitors(vec![win(1, 1, Rect::new(300, 10, 1200, 900))]);
    assert_eq!(to_world(&plain, PRIMARY, 0.0).unwrap().surfaces.len(), 1);
}

#[test]
fn cutouts_in_device_pixels() {
    // The same display with a page in device pixels (2 per point): everything doubles.
    let snap = desktop(vec![notched()], vec![win(2, 1, Rect::new(300, 100, 1200, 700))], Vec::new());
    let world = to_world_in(&snap, "display:1", 8.0, 0.5).unwrap();
    assert_eq!(piece(&world, "win:2:top"), Some((608.0, 1330.0, 200.0, None, true)));
    assert_eq!(piece(&world, "win:2:1:top"), Some((1330.0, 1700.0, 200.0, Some(136.0), false)));
    let far = desktop(vec![notched()], vec![win(2, 1, Rect::new(300, 420, 1200, 900))], Vec::new());
    assert_eq!(to_world_in(&far, "display:1", 0.0, 0.5).unwrap().surfaces.len(), 3, "800 device pixels of reach");
}

#[test]
fn json_of_a_stretch_under_a_cutout() {
    let snap = desktop(vec![notched()], vec![win(2, 1, Rect::new(300, 100, 1200, 700))], Vec::new());
    let world = serde_json::to_value(to_world(&snap, "display:1", 4.0).unwrap()).unwrap();
    assert_eq!(world["surfaces"][0]["inside"], true);
    assert!(world["surfaces"][0].get("room").is_none());
    assert_eq!(world["surfaces"][1]["room"], 68.0);
    assert!(world["surfaces"][1].get("inside").is_none());
    let json = serde_json::to_value(&snap).unwrap();
    assert_eq!(json["monitors"][0]["cutouts"], serde_json::json!([{ "left": 665, "top": 0, "right": 850, "bottom": 32 }]));
    let plain = serde_json::to_value(two_monitors(Vec::new())).unwrap();
    assert!(plain["monitors"][0].get("cutouts").is_none(), "no cutouts, no field");
}

fn spot(id: &str, on: On, kind: SpotKind, x1: i32, x2: i32, y: i32) -> Spot {
    Spot {
        id: id.into(),
        on,
        kind,
        x1,
        x2,
        y,
        room: None,
        bar: None,
        line: None,
        at_left: false,
        stand_only: false,
        by_hand: false,
        hold: Hold::No,
        weight: 1.5,
        app: "app.exe".into(),
        app_name: "App".into(),
    }
}

#[test]
fn a_line_keeps_its_origin_on_both_sides_of_a_seam() {
    let mut snap = two_monitors(vec![win(1, 1, Rect::new(-500, 100, 500, 1300))]);
    for dx in [0, 2] {
        snap.spots = vec![spot("line", On::Window(1), SpotKind::Line, -300+dx, 298+dx, 400)];
        let left = to_world(&snap, LAPTOP, 0.0).unwrap();
        let right = to_world(&snap, PRIMARY, 0.0).unwrap();
        let a = surface(&left, "win:1:line:t").unwrap();
        let b = surface(&right, "win:1:line:t").unwrap();
        assert_eq!((a.x1, a.x2), ((1620+dx) as f64 / 1.25, 1536.0));
        assert_eq!((b.x1, b.from), (0.0, Some((-300+dx) as f64)));
    }
    snap.monitors[1].bounds = Rect::new(0, 1080, 1920, 2160);
    assert!(surface(&to_world(&snap, LAPTOP, 0.0).unwrap(), "win:1:line:t").is_none());
}

#[test]
fn what_is_on_the_desktop_to_be_kept_free_is_told_to_the_monitor_it_is_on() {
    let mut snap = two_monitors(vec![]);
    assert!(serde_json::to_value(to_world(&snap, PRIMARY, 0.0).unwrap()).unwrap().get("icons").is_none(), "nothing to say");
    // One on the first monitor with a place on it, and one that lies over the seam of both.
    let at = Rect::new(100, 200, 220, 270);
    snap.icons = vec![OnDesktop::icon("icon3", at), OnDesktop::icon("icon4", Rect::new(-100, 400, 60, 470))];
    snap.spots = vec![spot("icon3", On::Desktop, SpotKind::Edge, 100, 220, 204)];
    let world = to_world(&snap, PRIMARY, 0.0).unwrap();
    let place = surface(&world, "desktop:icon3:top").expect("the place on it");
    assert_eq!(world.icons[0], Icon { id: place.id.clone(), at: Bounds { l: 100.0, t: 200.0, r: 220.0, b: 270.0 } });
    assert_eq!(world.icons[1].at, Bounds { l: 0.0, t: 400.0, r: 60.0, b: 470.0 });
    // The laptop (125 %, left of the primary) has only the rest of the second one, in its own logical pixels.
    let laptop = to_world(&snap, LAPTOP, 0.0).unwrap();
    assert_eq!(laptop.icons.iter().map(|i| i.id.as_str()).collect::<Vec<_>>(), ["desktop:icon4:top"]);
    near(laptop.icons[0].at.r - laptop.icons[0].at.l, 100.0 / 1.25);
    // As the runtime reads it.
    let json = serde_json::to_value(&world).unwrap();
    assert_eq!(json["icons"][0], serde_json::json!({ "id": "desktop:icon3:top", "l": 100.0, "t": 200.0, "r": 220.0, "b": 270.0 }));
}

#[test]
fn spots_become_surfaces_of_their_window_the_desktop_or_the_taskbar() {
    let mut snap = two_monitors(vec![win(0x2a, 1, Rect::new(100, 100, 900, 700))]);
    let mut field = spot("field1", On::Window(0x2a), SpotKind::Edge, 200, 600, 160);
    field.room = Some(30);
    field.stand_only = true;
    let mut line = spot("d0g0l3", On::Window(0x2a), SpotKind::Line, 400, 640, 300);
    line.line = Some(19);
    line.room = Some(50);
    let mut bar = spot("search", On::Taskbar(0xb0), SpotKind::Bar, 700, 850, 1072);
    bar.bar = Some(Rect::new(630, 1040, 850, 1072));
    let icon = spot("icon3", On::Desktop, SpotKind::Edge, -1920, -1800, 409);
    // A spot on a window that is gone is left out.
    let stale = spot("tab9", On::Window(0x99), SpotKind::Edge, 100, 300, 50);
    snap.spots = vec![field, line, bar, icon, stale];

    let world = to_world(&snap, PRIMARY, 0.0).unwrap();
    let f = surface(&world, "win:2a:field1:top").expect("the field's top");
    assert_eq!((f.owner_id.as_str(), f.kind, f.x1, f.x2, f.y), ("win:2a", "edge", 200.0, 600.0, 160.0));
    assert_eq!((f.room, f.sit, f.app.as_deref()), (Some(30.0), Some(false), Some("app.exe")));
    let t = surface(&world, "win:2a:d0g0l3:t").expect("the line's end");
    assert_eq!((t.kind, t.scale, t.inside, t.at, t.room), ("text", Some(3.0), Some(true), Some("x1"), Some(50.0)));
    // The engine finds a bar's top by its id without ":inR"; it leans on the right end.
    let p = surface(&world, "taskbar:b0:search:top:inR").expect("the search box");
    assert_eq!((p.kind, p.wall_side, p.scale), ("pill", Some("R"), Some(3.0)));
    assert_eq!(p.pill, Some(Bounds { l: 630.0, t: 1040.0, r: 850.0, b: 1072.0 }));
    assert_eq!((p.x1, p.x2, p.y), (634.0, 846.0, 1069.0));
    assert!(surface(&world, "desktop:icon3:top").is_none(), "the icon is on the other monitor");
    assert!(world.surfaces.iter().all(|s| !s.id.contains("tab9")));
    assert!(occluder(&world, "desktop").is_none());

    // On the laptop (125 %, left of the primary), in its logical pixels; desktop icons are
    // behind every window (z 0, no area).
    let laptop = to_world(&snap, LAPTOP, 0.0).unwrap();
    let i = surface(&laptop, "desktop:icon3:top").expect("the icon");
    assert_eq!((i.owner_id.as_str(), i.x1, i.x2), ("desktop", 0.0, 96.0));
    near(i.y, (409.0 - 120.0) / 1.25);
    rect_of(&laptop, "desktop", 0.0, 0.0, 0.0, 0.0);
    assert_eq!(occluder(&laptop, "desktop").unwrap().z, 0);

    // The JSON the runtime reads: only the fields a spot has.
    let json = serde_json::to_value(&world).unwrap();
    let field = json["surfaces"].as_array().unwrap().iter().find(|s| s["id"] == "win:2a:field1:top").unwrap().clone();
    assert_eq!(
        field,
        serde_json::json!({
            "id": "win:2a:field1:top", "ownerId": "win:2a", "kind": "edge", "x1": 200.0, "x2": 600.0, "y": 160.0,
            "weight": 1.5, "room": 30.0, "sit": false, "app": "app.exe"
        })
    );

    // A line only a person puts somebody on says so.
    snap.spots = vec![Spot { by_hand: true, weight: 0.0, ..spot("edge2", On::Window(0x2a), SpotKind::Edge, 200, 600, 300) }];
    let json = serde_json::to_value(to_world(&snap, PRIMARY, 0.0).unwrap()).unwrap();
    let line = json["surfaces"].as_array().unwrap().iter().find(|s| s["id"] == "win:2a:edge2:top").unwrap().clone();
    assert_eq!((&line["byHand"], &line["weight"]), (&serde_json::json!(true), &serde_json::json!(0.0)));
    assert!(line.get("near").is_none());
    // The same for one that is only for who is there already, whatever kind it is.
    for (hold, kind) in [(Hold::Unsure, SpotKind::Edge), (Hold::Leaving, SpotKind::Edge), (Hold::Unsure, SpotKind::Line)] {
        snap.spots = vec![Spot { hold, ..spot("edge2", On::Window(0x2a), kind, 200, 600, 300) }];
        let now = to_world(&snap, PRIMARY, 0.0).unwrap();
        let s = now.surfaces.iter().find(|s| s.id.contains("edge2")).unwrap();
        assert!(s.by_hand && s.weight == 0.0 && s.near.is_none(), "{s:?}");
    }
    // One that is only a guess says how close somebody has to be let go.
    snap.spots = vec![Spot { by_hand: true, weight: 0.0, ..spot("near2+0", On::Window(0x2a), SpotKind::Guess, 200, 600, 300) }];
    let world = to_world(&snap, PRIMARY, 0.0).unwrap();
    let line = surface(&world, "win:2a:near2+0:top").expect("the line");
    assert_eq!((line.kind, line.by_hand, line.near, line.sit), ("edge", true, Some(spots::NEAR_BY), None));
}

#[test]
fn mirrored_spots_use_the_opposite_text_anchor_and_pill_wall() {
    let mut snap = two_monitors(vec![win(0x2a, 1, Rect::new(100, 100, 900, 700))]);
    let mut line = spot("line", On::Window(0x2a), SpotKind::Line, 260, 500, 300);
    line.line = Some(19);
    line.at_left = true;
    let mut bar = spot("search", On::Taskbar(0xb0), SpotKind::Bar, 630, 780, 1072);
    bar.bar = Some(Rect::new(630, 1040, 850, 1072));
    bar.at_left = true;
    snap.spots = vec![line, bar];

    let world = to_world(&snap, PRIMARY, 0.0).unwrap();
    let text = surface(&world, "win:2a:line:t").unwrap();
    assert_eq!((text.x1, text.x2, text.at), (260.0, 500.0, Some("x2")));
    let pill = surface(&world, "taskbar:b0:search:top:inL").unwrap();
    assert_eq!((pill.x1, pill.x2, pill.wall_side), (634.0, 846.0, Some("L")));
}

#[test]
fn spots_keep_out_of_a_cutout_like_window_tops() {
    // A full-screen app on the notched display, with places just under its menu bar.
    let mut snap = desktop(vec![notched()], vec![win(0x2a, 1, Rect::new(0, 33, 1512, 982))], Vec::new());
    // A field across the notch: cut like a window's top, keeping what it had (stand only, room).
    let mut field = spot("field1", On::Window(0x2a), SpotKind::Edge, 500, 1000, 60);
    field.stand_only = true;
    field.room = Some(20);
    // A field beside it: untouched.
    let beside = spot("field2", On::Window(0x2a), SpotKind::Edge, 900, 1200, 60);
    // A search bar under it: the bar stays whole and takes the room up to the notch.
    let mut bar = spot("search", On::Window(0x2a), SpotKind::Bar, 700, 820, 70);
    bar.bar = Some(Rect::new(680, 46, 820, 70));
    // Seats at line ends under it: one takes the room, one has none left and goes.
    let mut seat = spot("l1", On::Window(0x2a), SpotKind::Line, 700, 760, 50);
    seat.line = Some(16);
    let mut low = spot("l2", On::Window(0x2a), SpotKind::Line, 700, 760, 32);
    low.line = Some(16);
    snap.spots = vec![field, beside, bar, seat, low];
    let world = to_world(&snap, "display:1", 0.0).unwrap();
    let get = |id: &str| surface(&world, id).map(|s| (s.x1, s.x2, s.room, s.inside, s.sit));
    assert_eq!(get("win:2a:field1:top"), Some((500.0, 665.0, Some(20.0), Some(true), Some(false))));
    assert_eq!(get("win:2a:field1:1:top"), Some((665.0, 850.0, Some(20.0), None, Some(false))));
    assert_eq!(surface(&world, "win:2a:field1:1:top").unwrap().clearance, Some(28.0));
    assert_eq!(surface(&world, "win:2a:field1:top").unwrap().clearance, None);
    assert_eq!(get("win:2a:field1:2:top"), Some((850.0, 1000.0, Some(20.0), Some(true), Some(false))));
    assert_eq!(get("win:2a:field2:top"), Some((900.0, 1200.0, None, None, None)));
    assert_eq!(get("win:2a:search:top:inR"), Some((684.0, 816.0, Some(35.0), None, None)));
    assert_eq!(get("win:2a:l1:t"), Some((700.0, 760.0, Some(18.0), Some(true), None)));
    assert!(get("win:2a:l2:t").is_none());
    // The window's own top is cut too (a point of room under the notch).
    assert_eq!(get("win:2a:1:top"), Some((665.0, 850.0, Some(1.0), None, None)));
}

#[test]
fn the_full_screen_window_in_use_is_the_one_with_the_keyboard_that_fills_its_screen() {
    let video = win(1, 2, Rect::new(-1920, 120, 0, 1200));
    let mut snap = two_monitors(vec![video, win(2, 1, Rect::new(100, 100, 900, 700))]);
    assert_eq!(snap.full_screen_in_use(), None, "nothing has the keyboard");
    snap.foreground = Some(1);
    assert_eq!(snap.full_screen_in_use(), None, "as big as its screen, but not full screen (maximized)");
    snap.fullscreen = vec![LAPTOP.into()];
    assert_eq!(snap.full_screen_in_use(), Some(1));
    snap.foreground = Some(2);
    assert_eq!(snap.full_screen_in_use(), None, "someone works on the other screen meanwhile");
}

#[test]
fn what_lies_over_the_windows_is_told_in_page_pixels_where_it_is_on_the_monitor() {
    let mut snap = two_monitors(vec![win(1, 1, Rect::new(100, 100, 900, 700))]);
    let world = |snap: &Snapshot, id: &str| serde_json::to_value(to_world(snap, id, 0.0).unwrap()).unwrap();
    assert!(world(&snap, PRIMARY).get("over").is_none(), "nothing there, nothing said");
    // One on the first monitor, one across both.
    snap.over = vec![Rect::new(200, 300, 440, 420), Rect::new(-100, 520, 80, 620)];
    let there = |l: f64, t: f64, r: f64, b: f64| serde_json::json!({ "l": l, "t": t, "r": r, "b": b });
    assert_eq!(world(&snap, PRIMARY)["over"], serde_json::json!([there(200.0, 300.0, 440.0, 420.0), there(0.0, 520.0, 80.0, 620.0)]));
    assert_eq!(world(&snap, LAPTOP)["over"], serde_json::json!([there(1456.0, 320.0, 1536.0, 400.0)]));
    assert_eq!(world(&snap, PRIMARY)["occluders"], world(&two_monitors(snap.windows.clone()), PRIMARY)["occluders"], "it hides nothing");
}

// ---------- windows switched off ----------

/// A made-up system that knows these programs by their processes, and what frames hold by the frames' ids. It counts what it is asked.
#[derive(Default)]
struct Told {
    programs: Vec<(u32, &'static str)>,
    in_frames: Vec<(u64, u32)>,
    asked: u32,
}

/// The program every frame is of, as on Windows.
const FRAMES: &str = "frames.exe";

impl programs::Ask for Told {
    fn is_frame(&self, w: &AppWindow) -> bool {
        w.owner == FRAMES
    }

    fn inside(&mut self, w: &AppWindow) -> Option<u32> {
        self.asked += 1;
        self.in_frames.iter().find(|(id, _)| *id == w.id).map(|(_, pid)| *pid)
    }

    fn program(&mut self, pid: u32) -> Option<Program> {
        self.asked += 1;
        let (_, app) = self.programs.iter().find(|(p, _)| *p == pid)?;
        Some(Program { app: app.to_string(), name: app.trim_end_matches(".exe").to_string() })
    }
}

/// A window of this process.
fn of(pid: u32, window: AppWindow) -> AppWindow {
    AppWindow { pid, ..window }
}

/// The snapshot as the watcher tells it under these rules.
fn followed(known: &mut programs::Programs, snap: &Snapshot, rules: &SpotRules, now: Instant, told: &mut Told) -> Snapshot {
    let mut snap = snap.clone();
    known.follow(&mut snap, rules, now, told);
    snap
}

/// What anybody can be on in a world, by whose it is, each once.
fn owners(world: &World) -> Vec<&str> {
    let mut owners: Vec<&str> = world.surfaces.iter().map(|s| s.owner_id.as_str()).collect();
    owners.sort_unstable();
    owners.dedup();
    owners
}

#[test]
fn a_window_that_is_switched_off_hides_what_is_behind_it_and_is_no_place() {
    // The editor in front of the browser, across both monitors, with places of every kind; the browser with one; a widget, an icon and
    // a place on the taskbar.
    let mut snap = two_monitors(vec![
        of(11, win(1, 3, Rect::new(-400, 200, 700, 800))),
        of(12, win(2, 2, Rect::new(300, 100, 1500, 900))),
        of(11, win(3, 1, Rect::new(1200, 500, 1800, 1000))),
    ]);
    snap.widgets = vec![Widget { id: 7, bounds: Rect::new(1600, 300, 1860, 560) }];
    let mut line = spot("line", On::Window(1), SpotKind::Line, 100, 300, 400);
    line.line = Some(19);
    snap.spots = vec![
        spot("field", On::Window(1), SpotKind::Edge, 100, 500, 300),
        line,
        Spot { by_hand: true, weight: 0.0, ..spot("hand", On::Window(1), SpotKind::Edge, 100, 500, 500) },
        Spot { by_hand: true, weight: 0.0, ..spot("guess", On::Window(1), SpotKind::Guess, 100, 500, 600) },
        Spot { hold: Hold::Leaving, ..spot("gone", On::Window(1), SpotKind::Edge, 100, 500, 700) },
        spot("address", On::Window(2), SpotKind::Edge, 800, 1200, 160),
        spot("icon", On::Desktop, SpotKind::Edge, 20, 90, 960),
        spot("button", On::Taskbar(0xb0), SpotKind::Edge, 800, 850, 1040),
    ];
    let mut told = Told { programs: vec![(11, "Editor.exe"), (12, "browser.exe")], ..Told::default() };
    let (mut known, now) = (programs::Programs::default(), Instant::now());
    let mut world = |rules: &SpotRules, monitor: &str| to_world(&followed(&mut known, &snap, rules, now, &mut told), monitor, 4.0).unwrap();

    let on = world(&SpotRules::default(), PRIMARY);
    assert_eq!(on, to_world(&snap, PRIMARY, 4.0).unwrap(), "nothing switched off: the world as it was");
    assert_eq!(owners(&on), ["desktop", "taskbar:b0", "widget:7", "win:1", "win:2", "win:3"]);
    assert_eq!(on.surfaces.iter().filter(|s| s.owner_id == "win:1").count(), 6);
    assert!(on.occluders.iter().all(|o| o.walkable.is_none()));

    // The editor's windows go, both of them; all else stays as it is, and so does everything the windows hide.
    let rules = SpotRules::default().with_windows_off(["editor.exe"]);
    let off = world(&rules, PRIMARY);
    assert_eq!(owners(&off), ["desktop", "taskbar:b0", "widget:7", "win:2"]);
    let kept: Vec<&Surface> = on.surfaces.iter().filter(|s| !["win:1", "win:3"].contains(&s.owner_id.as_str())).collect();
    assert_eq!(off.surfaces.iter().collect::<Vec<_>>(), kept);
    let marked = |o: &Occluder| Occluder { walkable: ["win:1", "win:3"].contains(&o.id.as_str()).then_some(false), ..o.clone() };
    assert_eq!(off.occluders, on.occluders.iter().map(marked).collect::<Vec<_>>());
    assert_eq!((off.floor, off.ceiling), (on.floor, on.ceiling));
    // On the other monitor too, where it reaches.
    let beside = world(&rules, LAPTOP);
    assert!(owners(&beside).is_empty());
    assert_eq!(occluder(&beside, "win:1").unwrap().walkable, Some(false));

    // As the runtime reads it.
    let json = serde_json::to_value(&off).unwrap();
    let in_json = |id: &str| json["occluders"].as_array().unwrap().iter().find(|o| o["id"] == id).unwrap().clone();
    assert_eq!(in_json("win:1"), serde_json::json!({ "id": "win:1", "walkable": false, "z": 3, "l": 0.0, "t": 200.0, "r": 700.0, "b": 800.0 }));
    for id in ["win:2", "taskbar:b0", "widget:7", "desktop"] {
        assert!(in_json(id).get("walkable").is_none(), "{id}");
    }

    // Only its inside switched off: its top stays, whatever the finder still had.
    assert!(world(&SpotRules::new(true, true, true, ["editor.exe"]), PRIMARY).occluders.iter().all(|o| o.walkable.is_none()));
    // All windows off. What isn't a window has switches of its own.
    let none = world(&SpotRules::default().with_windows(false), PRIMARY);
    assert_eq!(owners(&none), ["desktop", "taskbar:b0", "widget:7"]);
    assert_eq!(none.occluders.iter().filter(|o| o.walkable == Some(false)).count(), 3);
    // And on again.
    assert_eq!(world(&SpotRules::default(), PRIMARY), on);
}

#[test]
fn the_pieces_of_a_top_under_a_notch_go_with_its_window() {
    let mut snap = desktop(vec![notched()], vec![win(1, 1, Rect::new(300, 100, 1200, 700))], Vec::new());
    let mut field = spot("field1", On::Window(1), SpotKind::Edge, 500, 1000, 160);
    field.room = Some(20);
    snap.spots = vec![field];
    assert_eq!(to_world(&snap, "display:1", 4.0).unwrap().surfaces.len(), 6);
    snap.barred = vec![1];
    let world = to_world(&snap, "display:1", 4.0).unwrap();
    assert!(world.surfaces.is_empty());
    rect_of(&world, "win:1", 300.0, 100.0, 1200.0, 700.0);
}

#[test]
fn our_own_settings_window_is_no_place_only_while_all_windows_are_switched_off() {
    let snap = two_monitors(vec![of(std::process::id(), win(1, 2, Rect::new(200, 200, 900, 800))), win(2, 1, Rect::new(300, 100, 1500, 900))]);
    let mut told = Told::default();
    let mut look = |rules: SpotRules| followed(&mut programs::Programs::default(), &snap, &rules, Instant::now(), &mut told);
    // One program switched off. The other window's can't be told.
    let one = look(SpotRules::default().with_windows_off(["editor.exe"]));
    assert_eq!((one.barred.as_slice(), one.programs.len()), ([2].as_slice(), 0), "nor is it an app in the list");
    let world = to_world(&one, PRIMARY, 4.0).unwrap();
    assert_eq!(owners(&world), ["win:1"]);
    assert_eq!(occluder(&world, "win:1").unwrap().walkable, None);
    // All of them, and ours with them. It still hides what is behind it.
    let none = look(SpotRules::default().with_windows(false));
    assert_eq!((none.barred.as_slice(), none.programs.len()), ([1, 2].as_slice(), 0));
    let world = to_world(&none, PRIMARY, 4.0).unwrap();
    assert!(owners(&world).is_empty(), "{:?}", owners(&world));
    assert_eq!(occluder(&world, "win:1").unwrap().walkable, Some(false));
    // And on again.
    assert!(look(SpotRules::default()).barred.is_empty());
    assert_eq!(told.asked, 3, "nobody asks for our own");
}

#[test]
fn a_window_nobody_can_name_yet_is_no_place_only_while_a_program_is_switched_off() {
    let snap = two_monitors(vec![of(11, win(1, 1, Rect::new(200, 200, 900, 800)))]);
    let (mut known, mut told, start) = (programs::Programs::default(), Told::default(), Instant::now());
    let off = SpotRules::default().with_windows_off(["editor.exe"]);
    let mut places = |rules: &SpotRules, seconds: u64, told: &mut Told| {
        let snap = followed(&mut known, &snap, rules, start + Duration::from_secs(seconds), told);
        (owners(&to_world(&snap, PRIMARY, 4.0).unwrap()).len(), snap.programs.len())
    };
    assert_eq!(places(&SpotRules::default(), 0, &mut told), (1, 0));
    assert_eq!(places(&off, 1, &mut told), (0, 0), "it may be the editor");
    // It is asked again, but not at every look: after 5 seconds, then after 10 more.
    let asked: Vec<u64> = (2..=15).filter(|s| { let before = told.asked; places(&off, *s, &mut told); told.asked > before }).collect();
    assert_eq!(asked, [5, 15]);
    // Another program after all.
    told.programs = vec![(11, "browser.exe")];
    assert_eq!(places(&off, 16, &mut told), (0, 0));
    assert_eq!(places(&off, 40, &mut told), (1, 1));
}

#[test]
fn a_store_apps_window_is_told_by_the_program_in_its_frame() {
    // Two apps, whose frames are of one process, and a third frame that nothing is in yet.
    let frame = |id: u64, z: u32, left: i32| AppWindow { owner: FRAMES.into(), ..of(20, win(id, z, Rect::new(left, 200, left + 400, 800))) };
    let snap = two_monitors(vec![frame(1, 3, 100), frame(2, 2, 600), frame(3, 1, 1100)]);
    let mut told = Told {
        programs: vec![(20, FRAMES), (21, "calculator.exe"), (22, "photos.exe"), (23, "clock.exe")],
        in_frames: vec![(1, 21), (2, 22)],
        ..Told::default()
    };
    let (mut known, start) = (programs::Programs::default(), Instant::now());
    let off = SpotRules::default().with_windows_off(["Calculator.exe"]);
    let first = followed(&mut known, &snap, &off, start, &mut told);
    let named: Vec<_> = first.programs.iter().map(|(id, p)| (*id, p.app.as_str(), p.name.as_str())).collect();
    assert_eq!(named, [(1, "calculator.exe", "calculator"), (2, "photos.exe", "photos")]);
    assert_eq!(first.barred, [1, 3], "and never by the frames' own program");
    assert_eq!(owners(&to_world(&first, PRIMARY, 4.0).unwrap()), ["win:2"]);
    assert_eq!(told.asked, 5, "each frame for what is in it, and the two programs");
    // The third one is there.
    told.in_frames.push((3, 23));
    let then = followed(&mut known, &snap, &off, start + Duration::from_secs(5), &mut told);
    assert_eq!((then.barred.as_slice(), told.asked), ([1].as_slice(), 7));
    // One is empty for a moment, as while its app is put to sleep: it stays what it was.
    told.in_frames.clear();
    assert_eq!(followed(&mut known, &snap, &off, start + Duration::from_secs(60), &mut told), then);
    assert_eq!(told.asked, 7);
}

#[test]
fn whoever_fills_a_monitor_is_named_by_its_window_or_else_by_its_process() {
    let whole = |left: i32| Rect::new(left, 0, left + 1920, 1080);
    let owner = |monitor: &str, window: u64, pid: u32| FullScreenOwner { monitor: monitor.into(), window, pid };
    let mut told = Told { programs: vec![(11, "game.exe"), (20, FRAMES), (21, "photos.exe")], in_frames: vec![(1, 21)], ..Told::default() };
    let mut snap = two_monitors(vec![AppWindow { owner: FRAMES.into(), ..of(20, win(1, 1, whole(0))) }]);
    let mut known = programs::Programs::default();
    let mut named = |snap: &Snapshot, rules: &SpotRules| {
        let snap = followed(&mut known, snap, rules, Instant::now(), &mut told);
        ([PRIMARY, LAPTOP].map(|m| snap.filled_by(m).map(|p| p.app.clone())), snap.barred)
    };
    let app = |name: &str| Some(name.to_string());
    assert_eq!(named(&snap, &SpotRules::default()), ([None, None], vec![]), "nothing is in full screen");
    // A store app's window, and a game that is none of the windows. Nobody can stand on that one, so it is never barred.
    snap.fullscreen_owners = vec![owner(PRIMARY, 1, 20), owner(LAPTOP, 2, 11)];
    let off = SpotRules::default().with_windows_off(["game.exe", "photos.exe"]);
    assert_eq!(named(&snap, &off), ([app("photos.exe"), app("game.exe")], vec![1]));
    // One that can't be told, and our own.
    snap.fullscreen_owners = vec![owner(PRIMARY, 3, 12), owner(LAPTOP, 4, std::process::id())];
    assert_eq!(named(&snap, &SpotRules::default()).0, [None, None]);
}

#[test]
fn each_process_is_asked_once_and_a_look_at_known_windows_asks_nothing() {
    let windows = |pids: &[u32]| {
        let window = |(i, pid): (usize, &u32)| of(*pid, win(i as u64 + 1, 90 - i as u32, Rect::new(100, 100, 900, 800)));
        two_monitors(pids.iter().enumerate().map(window).collect())
    };
    let mut told = Told { programs: vec![(11, "editor.exe"), (12, "browser.exe"), (13, "mail.exe")], ..Told::default() };
    let (mut known, start) = (programs::Programs::default(), Instant::now());
    let mut asked = |snap: &Snapshot, rules: &SpotRules, seconds: u64| {
        let before = told.asked;
        let snap = followed(&mut known, snap, rules, start + Duration::from_secs(seconds), &mut told);
        (told.asked - before, snap.barred)
    };
    let (on, off) = (SpotRules::default(), SpotRules::default().with_windows_off(["mail.exe"]));
    // Five windows of three programs.
    let five = windows(&[11, 12, 11, 13, 12]);
    assert_eq!(asked(&five, &on, 0), (3, vec![]));
    for look in 1..600 {
        assert_eq!(asked(&five, &on, look), (0, vec![]));
    }
    // Other rules, and windows that move or come: nothing is asked for that either.
    assert_eq!(asked(&five, &off, 600), (0, vec![4]));
    assert_eq!(asked(&five, &SpotRules::default().with_windows(false), 601), (0, vec![1, 2, 3, 4, 5]));
    assert_eq!(asked(&windows(&[13, 11, 12, 11, 13, 12]), &off, 602), (0, vec![1, 5]));
    // A program that has no window any more is forgotten: its number may be another's by the time it comes back.
    assert_eq!(asked(&windows(&[11]), &off, 603), (0, vec![]));
    assert_eq!(asked(&five, &off, 604), (2, vec![4]));
}

/// Without a permission and without a window, on any computer.
#[test]
fn the_system_names_a_process_and_says_when_it_cannot() {
    use programs::Ask;
    let ours = Processes.program(std::process::id()).expect("this test's own program");
    assert!(!ours.app.is_empty() && !ours.name.is_empty(), "{ours:?}");
    #[cfg(windows)]
    assert_eq!(Some(ours.app.as_str()), std::env::current_exe().unwrap().file_name().and_then(|name| name.to_str()));
    assert_eq!(Processes.program(i32::MAX as u32), None, "no such process");
    // No window has this id, so nothing is in it.
    let frame = AppWindow { owner: "applicationframehost.exe".into(), ..win(1, 1, Rect::new(0, 0, 100, 100)) };
    assert_eq!((Processes.is_frame(&frame), Processes.inside(&frame)), (cfg!(windows), None));
    assert!(!Processes.is_frame(&win(1, 1, Rect::new(0, 0, 100, 100))));
}

// ---------- live, on a real desktop ----------

/// Looks for places as the app does, while the program `COMPANIONS_PAGES_OF` names (as `Spot::app`
/// does) shows a web page in the window in front: for `COMPANIONS_WATCH_SECONDS` (default 60) with
/// its pages switched off, as long with them on, and as long off again. Prints a line of JSON when
/// each part begins and ends, whenever that program's window or the places in it change, and with
/// the finder's numbers (every 10 s). `desktop/tests/live/electron.mjs` runs it and reads them.
#[test]
#[ignore]
fn live_pages_off_on_and_off_again() {
    use std::time::{Duration, Instant};
    let app = std::env::var("COMPANIONS_PAGES_OF").expect("COMPANIONS_PAGES_OF names the program");
    let seconds = std::env::var("COMPANIONS_WATCH_SECONDS").ok().and_then(|s| s.parse().ok()).unwrap_or(60);
    #[cfg(target_os = "macos")]
    println!("{}", serde_json::json!({ "trusted": trusted() }));
    let (off, on) = (SpotRules::default().with_pages_off([&app]), SpotRules::default().with_pages([&app]));
    let control = AppsControl::default();
    control.set_rules(off.clone());
    let (its, mut last) = (app_key(&app), None);
    let options = WatchOptions { apps: Some(AppParts::ALL), control: control.clone() };
    let watcher = watch(options, move |s| {
        let window = s.web.iter().find(|w| app_key(&w.app) == its);
        let places = s.spots.iter().filter(|p| app_key(&p.app) == its).count();
        let found = serde_json::json!({ "window": window.is_some(), "front": window.is_some_and(|w| w.front), "places": places });
        if last.as_ref() != Some(&found) {
            println!("{found}");
            last = Some(found);
        }
    });
    for (part, rules) in [("off", &off), ("on", &on), ("again", &off)] {
        control.set_rules(rules.clone());
        println!("{}", serde_json::json!({ "part": part }));
        let start = Instant::now();
        while start.elapsed() < Duration::from_secs(seconds) {
            std::thread::sleep(Duration::from_millis(50));
            if let Some(numbers) = take_apps_stats() {
                println!("{}", serde_json::json!({ "numbers": numbers }));
            }
        }
    }
    println!("{}", serde_json::json!({ "part": "end" }));
    drop(watcher);
}

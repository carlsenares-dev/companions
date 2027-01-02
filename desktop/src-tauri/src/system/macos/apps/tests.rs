//! The spot finder's pure parts on made-up windows, and live runs on a real desktop (ignored: they
//! read the apps on screen, with the Accessibility permission of the terminal that runs them).

use super::super::display::Icons;
use super::*;
use crate::system::covered::{browser::Browser, said, Answer};
use crate::system::spots::{line_of, order, AppsPace};
use crate::system::{Desktop, Edge, Hold, InParts, Monitor, SpotKind, Taskbar};

const SCREEN: Rect = Rect::new(0, 0, 1512, 982);

pub(super) fn win(id: u64, z: u32, bounds: Rect) -> AppWindow {
    AppWindow { id, pid: id as u32, owner: "App".into(), class: String::new(), bounds, z, in_parts: None }
}

/// A window there of which nothing is known yet.
fn seen_at(pid: u32, at: Rect, depth: Depth) -> Seen {
    Seen::new(&AppWindow { pid, ..win(1, 1, at) }, depth)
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
        at_left: false,
        stand_only: true,
        by_hand: false,
        hold: Hold::No,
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
    Taskbar { id: DOCK_ID, monitor: "display:1".into(), bounds, edge: Edge::Bottom, auto_hide, z: 9, slide: None }
}

#[test]
fn a_programs_name_is_cut_where_it_is_read() {
    // (No process has this number, so all that is known is what its file is called.)
    let program = ax::program(i32::MAX as u32, || "é".repeat(20000));
    assert_eq!(program.name, "é".repeat(120));
    assert_eq!(ax::program(i32::MAX as u32, || "tool".into()).name, "tool");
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
    found.windows.insert(1, Placed { at, shape: shape(&win(1, 1, at)), spots: vec![spot("f", On::Window(1), 200, 150, "com.apple.Safari")] });
    found.windows.insert(2, Placed { at, shape: shape(&win(1, 1, at)), spots: vec![spot("g", On::Window(2), 200, 150, "com.apple.TextEdit")] });
    found.windows.insert(3, Placed { at, shape: shape(&win(1, 1, at)), spots: vec![spot("h", On::Window(3), 200, 150, "com.apple.Notes")] });
    // 1 moved by (50, 20); 2 changed size; 3 isn't on screen any more.
    let mut snap = Snapshot {
        monitors: vec![monitor()],
        windows: vec![win(1, 2, Rect::new(150, 120, 750, 620)), win(2, 1, Rect::new(100, 100, 800, 600))],
        ..Snapshot::default()
    };
    place(&found, &mut snap, &SpotRules::default(), &[]);
    assert_eq!(snap.spots.len(), 1);
    assert_eq!((snap.spots[0].id.as_str(), snap.spots[0].x1, snap.spots[0].y), ("f", 250, 170));
    // A program switched off by its bundle id (any case): none of its spots.
    place(&found, &mut snap, &SpotRules::new(true, true, true, ["COM.APPLE.SAFARI"]), &[]);
    assert!(snap.spots.is_empty());
}

#[test]
fn a_dock_that_hides_itself_takes_its_real_frame_while_it_shows() {
    let frame = Rect::new(200, 915, 1300, 967);
    let icons = vec![spot("dock1", On::Desktop, 220, 925, dock::BUNDLE), spot("dock2", On::Desktop, 280, 925, dock::BUNDLE)];
    let found = Found { dock: Some((frame, icons)), ..Found::default() };
    let mut snap = Snapshot { monitors: vec![monitor()], taskbars: vec![dock(true)], ..Snapshot::default() };
    place(&found, &mut snap, &SpotRules::default(), &[]);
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
    // On its way, the page hears when it was looked at.
    let slide = Some(Slide { seen: Instant::now(), look: 3, out: 915 });
    let going = Found { slide, dock: found.dock.clone(), ..Found::default() };
    let mut on_its_way = Snapshot { monitors: vec![monitor()], taskbars: vec![dock(true)], ..Snapshot::default() };
    place(&going, &mut on_its_way, &SpotRules::default(), &[]);
    assert_eq!((on_its_way.taskbars[0].slide, snap.taskbars[0].slide), (slide, None));
    // A Dock that stays up keeps its strip, which is the floor (answers.rs), and has its icons too.
    let mut up = Snapshot { monitors: vec![monitor()], taskbars: vec![dock(false)], ..Snapshot::default() };
    place(&found, &mut up, &SpotRules::default(), &[]);
    assert_eq!((&up.taskbars[0], up.spots.len()), (&dock(false), 2));
    // The Dock's switch off: no icons (its frame still known from the last look).
    let mut off = Snapshot { monitors: vec![monitor()], taskbars: vec![dock(true)], ..Snapshot::default() };
    place(&found, &mut off, &SpotRules::new(true, false, true, Vec::<String>::new()), &[]);
    assert!(off.spots.is_empty());
    // Hidden (no frame found): nothing, and the snapshot's own strip.
    let mut hidden = Snapshot { monitors: vec![monitor()], taskbars: vec![dock(true)], ..Snapshot::default() };
    place(&Found::default(), &mut hidden, &SpotRules::default(), &[]);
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
        let seen = Seen { controls: vec![spot("f", On::Window(id), 0, 5, bundle)], looks: 1, ..seen_at(pid, Rect::new(0, 0, 10, 10), Depth::Fields) };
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
fn a_look_that_stops_early_takes_nothing_away_at_first() {
    let window = Rect::new(100, 100, 1100, 800);
    let els: Vec<_> = (0..20).map(|k| controls::El::new("AXButton", "", Rect::new(200, 120 + 30 * k, 400, 140 + 30 * k), None)).collect();
    let mut seen = Seen { parts: controls::parts(&els, &window), looks: 7, ..seen_at(11, window, Depth::All) };
    let t = Instant::now();
    seen.looked = Some(t);
    assert!(!seen.settling(t + SETTLE), "a window known for a while");
    // The app was busy: what was read stays, and the window is looked at again soon.
    assert!(seen.keeps(6, true, false));
    assert!(!seen.settling(t + SETTLE / 2) && seen.settling(t + SETTLE));
    // Again the same: then that is what there is. A look that got to the end always counts, and one that found more.
    assert!(!seen.keeps(6, true, false));
    seen.cut_short = false;
    assert!(!seen.keeps(6, false, false) && !seen.keeps(20, true, false));
    // Nothing is where it was once the window has another size: only what was read counts, and it is looked at again as soon.
    seen.looks = 7;
    assert!(!seen.keeps(6, true, true));
    assert!(seen.settling(t + SETTLE));
    // A new window whose first looks stop early: three times soon, then like any.
    let mut new = Seen { looked: Some(t), cut_short: true, ..seen_at(11, window, Depth::All) };
    let soon: Vec<bool> = (1..=4).map(|n| { new.looks = n; new.settling(t + SETTLE) }).collect();
    assert_eq!(soon, [true, true, true, false]);
}

#[test]
fn a_page_that_does_not_answer_is_left_alone_longer_each_time() {
    let (mut page, t) = (Page::default(), Instant::now());
    let rests: Vec<u64> = (0..6).map(|_| { page.strike(t); page.rest_until.unwrap().duration_since(t).as_secs() }).collect();
    assert_eq!(rests, [5, 10, 20, 40, 80, 120]);
}

#[test]
fn a_page_that_jumped_is_read_as_soon_as_it_holds_still() {
    let (cadence, t) = (Cadence::at(AppsPace::Mains).unwrap(), Instant::now());
    let at = |ms: u64| t + Duration::from_millis(ms);
    // Read a while ago (long before its next regular read), nothing has changed.
    let step = |page: &Page, ms: u64| page_step(true, Some(at(ms).duration_since(t)), page.changed, page.scroll.moving(at(ms), cadence.page_quiet), &cadence);
    let mut page = Page::default();
    page.saw(Glance::Still, at(2000), cadence.page_quiet);
    assert_eq!(step(&page, 2000), PageStep::Keep);
    page.saw(Glance::Moved, at(2250), cadence.page_quiet);
    assert_eq!((step(&page, 2300), step(&page, 3450)), (PageStep::Keep, PageStep::Read));
    // Something else is there: read at once; it goes on moving: its places go.
    let mut page = Page::default();
    page.saw(Glance::Changed, at(2000), cadence.page_quiet);
    assert_eq!(step(&page, 2000), PageStep::Read);
    page.saw(Glance::Moved, at(2250), cadence.page_quiet);
    page.saw(Glance::Moved, at(2500), cadence.page_quiet);
    assert_eq!(step(&page, 2500), PageStep::Scrolling);
}

/// A window of an app that isn't there (nothing answers), with what is known of its page, in a finder that looks into nothing else.
pub(super) fn with_page(web: Web) -> (Looker, AppWindow, Snapshot) {
    use controls::El;
    let bounds = Rect::new(100, 100, 1100, 800);
    let program = Program { bundle: "com.example.mail".into(), name: "Mail".into(), ..Program::default() };
    let gone = ax::some_element(i32::MAX as u32);
    let own = [El::new("AXWindow", "", bounds, None), El { read: controls::Read::Not, ..El::new("AXWebArea", "", bounds, Some(0)) }];
    let page = [El::new("AXWebArea", "", bounds, None), El::new("AXImage", "", Rect::new(300, 400, 700, 600), Some(0))];
    let mut seen = Seen { parts: controls::parts(&own, &bounds), looked: Some(Instant::now()), looks: 9, ..seen_at(11, bounds, Depth::All) };
    seen.area = Some(Area { element: gone.clone(), id: 7, index: 1, view: bounds });
    seen.page = Some(Page { parts: controls::parts(&page, &bounds), read: Some(Instant::now()), ..Page::default() });
    seen.places(Measure { unit: 1.0, size: 3.0 }, &program, Find { fields: true, edges: true, by_hand: true }, &[]);
    let mut looker = Looker::new(AppParts { desktop: false, taskbar: false, text: false, ..AppParts::ALL }, AppsControl::default());
    looker.apps.insert(11, App { web, element: Application::new(i32::MAX as u32), ..App::new(11, program.clone()) });
    looker.programs.insert(11, program);
    looker.seen.insert(5, seen);
    let window = AppWindow { id: 5, pid: 11, ..win(5, 1, bounds) };
    let snap = Snapshot { windows: vec![window.clone()], foreground: Some(5), ..Snapshot::default() };
    (looker, window, snap)
}

/// The places in its page.
pub(super) fn in_page(looker: &Looker) -> usize {
    looker.seen[&5].controls.iter().filter(|c| c.y == 400).count()
}

#[test]
fn a_page_is_read_only_in_front_and_while_it_is_on() {
    let cadence = Cadence::at(AppsPace::Mains).unwrap();
    // How often it was read, and whether what is known of it stays. (A read of an app that isn't there finds nothing.)
    let read = |web: Web, rules: SpotRules, front: bool| {
        let (mut looker, window, _) = with_page(web);
        looker.rules = rules;
        looker.seen.get_mut(&5).unwrap().page.as_mut().unwrap().read = None;
        looker.page(&window, front, true, &cadence);
        (looker.stats.pages, in_page(&looker))
    };
    let (webkit, chromium, app) = (Web::WebKit, Web::Chromium { browser: true }, ["com.example.mail"]);
    assert_eq!(read(webkit, SpotRules::default(), true).0, 1);
    assert_eq!(read(webkit, SpotRules::default(), false), (0, 0));
    assert_eq!(read(webkit, SpotRules::default().with_pages_off(app), true), (0, 0));
    assert_eq!(read(chromium, SpotRules::default(), true).0, 1);
    assert_eq!(read(chromium, SpotRules::default(), false), (0, 0));
    assert_eq!(read(chromium, SpotRules::default().with_pages_off(app), true), (0, 0));
    assert_eq!(read(Web::Gecko, SpotRules::default().with_pages(app), true), (0, 0));
}

#[test]
fn a_page_that_does_not_answer_a_look_has_no_places() {
    let (mut looker, window, _) = with_page(Web::WebKit);
    let element = ax::some_element(i32::MAX as u32);
    looker.seen.get_mut(&5).unwrap().page.as_mut().unwrap().watched = vec![page::Watched { element, at: Rect::new(300, 400, 700, 600) }];
    looker.page(&window, true, true, &Cadence::at(AppsPace::Mains).unwrap());
    assert_eq!((in_page(&looker), looker.stats.pages, looker.apps[&11].rest_until.is_some()), (0, 0, true));
}

#[test]
fn a_page_switched_off_goes_also_while_its_app_is_left_alone() {
    let (mut looker, _, snap) = with_page(Web::WebKit);
    looker.apps.get_mut(&11).unwrap().strike();
    let cadence = Cadence::at(AppsPace::Mains).unwrap();
    looker.pass(&snap, &[], &cadence);
    assert_eq!((in_page(&looker), looker.seen[&5].page.is_some()), (0, true));
    looker.follow(SpotRules::default().with_pages_off(["com.example.mail"]));
    looker.pass(&snap, &[], &cadence);
    assert_eq!((in_page(&looker), looker.seen[&5].page.is_none()), (0, true));
}

#[test]
fn a_window_that_chromium_draws_is_walked_for_its_own_fields_alone_while_its_pages_are_off() {
    let depth = |web: Web, rules: SpotRules| {
        let (mut looker, window, _) = with_page(web);
        looker.rules = rules;
        looker.seen.clear();
        looker.window(&window, true, Depth::All, false, &Cadence::at(AppsPace::Mains).unwrap());
        // (Its first look waits until it holds still.)
        looker.seen.get_mut(&5).unwrap().last = (window.bounds, window.bounds);
        looker.window(&window, true, Depth::All, false, &Cadence::at(AppsPace::Mains).unwrap());
        assert!(looker.seen[&5].looked.is_some());
        looker.seen[&5].depth
    };
    let (chromium, off) = (Web::Chromium { browser: true }, SpotRules::default().with_pages_off(["com.example.mail"]));
    assert_eq!((depth(chromium, off), depth(chromium, SpotRules::default())), (Depth::Fields, Depth::All));
    assert_eq!((depth(Web::WebKit, SpotRules::default()), depth(Web::Gecko, SpotRules::default())), (Depth::All, Depth::Fields));
}

/// The same finder before the app tells of its pages: its window was read and has no page.
fn without_page(web: Web, rules: SpotRules) -> (Looker, AppWindow, Snapshot) {
    let (mut looker, window, snap) = with_page(web);
    let seen = looker.seen.get_mut(&5).unwrap();
    (seen.area, seen.page, seen.web) = (None, None, 0);
    seen.parts.truncate(1);
    (looker.rules, looker.trusted) = (rules, true);
    (looker, window, snap)
}

/// The rules with the pages of these windows' app on, as they are where nobody chose.
fn its_pages_on() -> SpotRules {
    SpotRules::default()
}

#[test]
fn the_places_on_the_desktop_follow_what_is_known_of_its_pictures() {
    let mut looker = Looker::new(AppParts::ALL, AppsControl::default());
    looker.finder = Some((Application::new(11), Program { bundle: icons::FINDER.into(), name: "Finder".into(), ..Program::default() }));
    looker.icons = vec![(1, Rect::new(1400, 100, 1464, 164)), (2, Rect::new(1400, 200, 1464, 264))];
    let tops = |looker: &Looker| looker.desktop.iter().map(|s| (s.id.clone(), s.y)).collect::<Vec<_>>();
    looker.stand_on_icons();
    assert_eq!(tops(&looker), [("icon1".into(), 106), ("icon2".into(), 206)], "nothing known: where an icon's own picture begins");
    // One of them is a picture of 3 to 2: whoever is on it is on the same place, a little lower.
    looker.pictures = Pictures::knowing([(1, 1.5)]);
    looker.stand_on_icons();
    assert_eq!(tops(&looker), [("icon1".into(), 113), ("icon2".into(), 206)]);
    // Taken back, or macOS doesn't show previews any more.
    looker.pictures.forget();
    looker.stand_on_icons();
    assert_eq!(tops(&looker), [("icon1".into(), 106), ("icon2".into(), 206)]);
    // The switch for icons off: no places, and nothing is known of any file.
    looker.pictures = Pictures::knowing([(1, 1.5)]);
    looker.follow(SpotRules::new(false, true, true, Vec::<String>::new()));
    assert_eq!((looker.desktop.len(), looker.icons.len(), looker.pictures.count()), (0, 0, 0));
}

#[test]
fn while_text_is_kept_free_the_icons_stay_known_without_a_place_and_nothing_is_asked_of_their_files() {
    let off = || SpotRules::new(false, true, true, Vec::<String>::new());
    let mut looker = Looker::new(AppParts::ALL, AppsControl::default());
    looker.finder = Some((Application::new(11), Program { bundle: icons::FINDER.into(), name: "Finder".into(), ..Program::default() }));
    looker.icons = vec![(0x1a, Rect::new(1400, 100, 1464, 164)), (2, Rect::new(0, 0, 0, 0))];
    looker.pictures = Pictures::knowing([(0x1a, 1.5)]);
    looker.stand_on_icons();
    let seen = |looker: &Looker, rules: &SpotRules| {
        let desktops = vec![Desktop { monitor: "display:1".into(), icons_hidden: false }];
        let mut snap = Snapshot { monitors: vec![monitor()], desktops, ..Snapshot::default() };
        place(&looker.found(&snap), &mut snap, rules, &[]);
        let icons: Vec<_> = snap.icons.iter().map(|i| (i.key.clone(), i.bounds)).collect();
        (snap.spots.iter().map(|s| s.id.clone()).collect::<Vec<_>>(), icons)
    };
    assert_eq!(seen(&looker, &SpotRules::default()), (vec!["icon1a".to_string()], vec![]), "off: nothing more is told than their places");
    let told = vec![("desktop:icon1a".to_string(), Rect::new(1400, 100, 1464, 164))];
    let both = SpotRules::default().with_keep_free(true);
    looker.follow(both.clone());
    assert_eq!((seen(&looker, &both), looker.pictures.count()), ((vec!["icon1a".to_string()], told.clone()), 1));
    // Nobody goes to them any more, and nobody covers them either.
    let free = off().with_keep_free(true);
    looker.follow(free.clone());
    assert_eq!((seen(&looker, &free), looker.pictures.count(), looker.desktop_looked), ((vec![], told), 0, None));
    looker.follow(off());
    assert_eq!((seen(&looker, &off()), looker.icons.len()), ((vec![], vec![]), 0));
}

#[test]
fn an_app_of_chromiums_is_asked_for_its_pages_once_and_then_its_page_gives_places() {
    use controls::El;
    let (mut looker, window, snap) = without_page(Web::Chromium { browser: true }, its_pages_on());
    let cadence = Cadence::at(AppsPace::Mains).unwrap();
    let pass = |looker: &mut Looker| {
        // (Nothing answers here, and an app that doesn't is left alone for a while.)
        looker.apps.get_mut(&11).unwrap().rest_until = None;
        looker.pass(&snap, &[], &cadence);
        looker.stats.asks
    };
    assert_eq!(looker.stats.asks, 0);
    assert_eq!((pass(&mut looker), pass(&mut looker), pass(&mut looker)), (1, 1, 1));
    // Its window is looked at again soon, a few times.
    let seen = looker.seen.get_mut(&5).unwrap();
    let looked = seen.looked.unwrap();
    let again = |seen: &mut Seen, looks: u32| {
        seen.looks = looks;
        (seen.settling(looked + SETTLE / 2), seen.settling(looked + SETTLE))
    };
    assert_eq!([1, 3, 4].map(|looks| again(seen, looks)), [(false, true), (false, true), (false, false)]);
    // Then its page is among the window's elements: a player, 1000 by 700 below a toolbar.
    let (bounds, view) = (window.bounds, Rect::new(100, 150, 1100, 800));
    let at = |x1: i32, y1: i32, x2: i32, y2: i32| Rect::new(100 + x1, 150 + y1, 100 + x2, 150 + y2);
    let own = [
        El::new("AXWindow", "", bounds, None),
        El::new("AXToolbar", "", Rect::new(100, 100, 1100, 150), Some(0)),
        El { read: controls::Read::Not, ..El::new("AXWebArea", "", view, Some(0)) },
    ];
    let page = [
        El::new("AXWebArea", "", view, None),
        El::new("AXTextField", "AXSearchField", at(50, 20, 450, 60), Some(0)),
        El::new("AXImage", "", at(30, 90, 230, 290), Some(0)),
        El::new("AXList", "", at(30, 400, 970, 540), Some(0)),
        El::new("AXGroup", "", at(30, 400, 970, 460), Some(3)),
        El::new("AXGroup", "", at(30, 460, 970, 520), Some(3)),
        El::new("AXGroup", "", at(0, 550, 1000, 650), Some(0)),
        El::new("AXButton", "", at(480, 560, 520, 590), Some(6)),
        El::new("AXSlider", "", at(300, 610, 700, 630), Some(6)),
    ];
    (seen.parts, seen.web, seen.area) = (controls::parts(&own, &bounds), 1, Some(Area { element: ax::some_element(i32::MAX as u32), id: 7, index: 2, view }));
    seen.page = Some(Page { parts: controls::parts(&page, &view), read: Some(Instant::now()), ..Page::default() });
    seen.places(Measure { unit: 1.0, size: 3.0 }, &looker.apps[&11].program, Find { fields: true, edges: true, by_hand: true }, &[]);
    let sure = looker.seen[&5].controls.iter().filter(|c| c.kind != SpotKind::Guess);
    let lines: HashSet<i32> = sure.map(|c| c.y - view.top).collect();
    // The search field, the picture, the bar at the bottom, the song's progress; nothing is drawn around the list.
    assert!([20, 90, 550, 617].iter().all(|y| lines.contains(y)) && !lines.contains(&400), "{lines:?}");
    // While it has one nothing more is asked; without it, at once (it was hidden for a while).
    looker.apps.get_mut(&11).unwrap().asking.long_ago();
    assert_eq!((pass(&mut looker), looker.seen[&5].asked), (1, false));
    let seen = looker.seen.get_mut(&5).unwrap();
    (seen.area, seen.page, seen.web) = (None, None, 0);
    assert_eq!((pass(&mut looker), pass(&mut looker)), (2, 2));
}

#[test]
fn no_app_is_asked_for_its_pages_unless_they_are_on_and_shown_in_front() {
    let cadence = Cadence::at(AppsPace::Mains).unwrap();
    // How often it is asked in a few passes, after `change`.
    let asked = |web: Web, rules: SpotRules, change: &dyn Fn(&mut Looker, &mut Snapshot)| {
        let (mut looker, _, mut snap) = without_page(web, rules);
        change(&mut looker, &mut snap);
        for _ in 0..3 {
            looker.pass(&snap, &[], &cadence);
        }
        looker.stats.asks
    };
    let (chromium, on) = (Web::Chromium { browser: true }, its_pages_on);
    let as_it_is = |_: &mut Looker, _: &mut Snapshot| {};
    assert_eq!([Web::Chromium { browser: true }, Web::Chromium { browser: false }].map(|web| asked(web, on(), &as_it_is)), [1, 1]);
    // Switched on by name, or another app's off: the same. Its own off, or the whole app: never.
    let app = ["com.example.mail"];
    for (rules, asks) in [(SpotRules::default().with_pages(app), 1), (SpotRules::default().with_pages_off(["com.example.chat"]), 1), (SpotRules::default().with_pages_off(app), 0), (SpotRules::new(true, true, true, app).with_pages(app), 0)] {
        assert_eq!(asked(chromium, rules.clone(), &as_it_is), asks, "{rules:?}");
    }
    assert_eq!([Web::Gecko, Web::WebKit].map(|web| asked(web, on(), &as_it_is)), [0, 0]);
    // Behind another window, not read yet, read for its fields alone, or while its app is left alone.
    assert_eq!(asked(chromium, on(), &|_, snap| snap.foreground = Some(6)), 0);
    assert_eq!(asked(chromium, on(), &|looker, _| looker.seen.clear()), 0);
    assert_eq!(asked(chromium, on(), &|looker, _| looker.seen.get_mut(&5).unwrap().depth = Depth::Fields), 0);
    assert_eq!(asked(chromium, on(), &|looker, _| looker.apps.get_mut(&11).unwrap().strike()), 0);
    // Nobody is on screen: nothing is looked at.
    let (mut looker, _, snap) = without_page(chromium, on());
    looker.control.set_rules(on());
    looker.control.set_pace(AppsPace::Off);
    looker.step(Some(&snap), &[]);
    assert_eq!(looker.stats.asks, 0);
}

#[test]
fn an_app_that_was_started_again_is_asked_again() {
    let (mut looker, window, mut snap) = without_page(Web::Chromium { browser: true }, its_pages_on());
    let cadence = Cadence::at(AppsPace::Mains).unwrap();
    looker.pass(&snap, &[], &cadence);
    assert_eq!(looker.stats.asks, 1);
    // Another process, another window; it was read and has no page yet either.
    snap.windows = vec![AppWindow { id: 6, pid: 12, ..window.clone() }];
    snap.foreground = Some(6);
    let program = looker.programs[&11].clone();
    let seen = Seen { pid: 12, ..looker.seen.remove(&5).unwrap() };
    looker.seen.insert(6, Seen { asked: false, ..seen });
    looker.apps.insert(12, App { web: Web::Chromium { browser: true }, element: Application::new(i32::MAX as u32), ..App::new(12, program) });
    looker.pass(&snap, &[], &cadence);
    assert_eq!((looker.stats.asks, looker.apps.contains_key(&11)), (2, false));
}

#[test]
fn a_window_that_moves_is_not_read_before_it_holds_still_and_one_with_another_size_has_no_places() {
    let (mut looker, window, mut snap) = with_page(Web::WebKit);
    let cadence = Cadence::at(AppsPace::Mains).unwrap();
    let go = |looker: &mut Looker, by: i32, wider: i32| {
        let b = Rect::new(window.bounds.left + by, window.bounds.top, window.bounds.right + by + wider, window.bounds.bottom);
        looker.seen.get_mut(&5).unwrap().looked = None; // (due)
        looker.window(&AppWindow { bounds: b, ..window.clone() }, true, Depth::All, false, &cadence);
        b
    };
    // It is dragged: nothing is asked, and its places are where it is.
    for by in [40, 80] {
        go(&mut looker, by, 0);
        assert_eq!((looker.stats.looks, looker.seen[&5].controls.iter().filter(|c| c.y == 400).map(|c| c.x1).max()), (0, Some(304 + by)));
    }
    // It gets wider: not read either, and what is known of it isn't shown.
    snap.windows[0].bounds = go(&mut looker, 80, 60);
    assert_eq!(looker.stats.looks, 0);
    let found = looker.found(&snap);
    place(&found, &mut snap, &SpotRules::default(), &[]);
    assert!(!found.windows[&5].spots.is_empty() && snap.spots.is_empty());
    // It holds still.
    go(&mut looker, 80, 60);
    assert_eq!(looker.stats.looks, 1);
}

/// What a walk meets in a window like that: a picture 200 below its top at the left, and at the right a group with another one so far `down`.
fn two_pictures(window: &Rect, down: i32) -> Vec<controls::El> {
    use controls::El;
    let at = |x1: i32, y1: i32, x2: i32, y2: i32| Rect::new(window.left + x1, window.top + y1, window.left + x2, window.top + y2);
    let mut els = vec![
        El::new("AXWindow", "", *window, None),
        El::new("AXImage", "", at(100, 200, 400, 350), Some(0)),
        El::new("AXGroup", "", at(550, down - 100, 980, down + 250), Some(0)),
        El::new("AXImage", "", at(600, down, 900, down + 200), Some(2)),
    ];
    els.iter_mut().enumerate().for_each(|(k, e)| e.id = k as u64);
    els
}

/// A pass that reads the window and meets these elements. (`unread`: `Walk::over`.)
fn read_as(looker: &mut Looker, w: &AppWindow, els: Vec<controls::El>, unread: Option<usize>) {
    let looks = looker.stats.looks;
    looker.seen.get_mut(&w.id).unwrap().walk = Some(Walk::over(els, w.bounds, Depth::All, unread));
    looker.window(w, true, Depth::All, false, &Cadence::at(AppsPace::Mains).unwrap());
    assert_eq!(looker.stats.looks, looks + 1);
}

/// A pass that finds the window with another frame: nothing is read.
fn goes_to(looker: &mut Looker, w: &AppWindow) {
    let looks = looker.stats.looks;
    looker.window(w, true, Depth::All, false, &Cadence::at(AppsPace::Mains).unwrap());
    assert_eq!(looker.stats.looks, looks);
}

/// The places told so far down in the window, and of each whether anybody comes down on it by themselves; none is told as `None`.
fn told_at<const N: usize>(looker: &Looker, w: &AppWindow, down: [i32; N]) -> [Option<bool>; N] {
    let mut snap = Snapshot { monitors: vec![monitor()], windows: vec![w.clone()], foreground: Some(w.id), ..Snapshot::default() };
    place(&looker.found(&snap), &mut snap, &SpotRules::default(), &[]);
    let world = crate::system::to_world(&snap, "display:1", 0.0).unwrap();
    down.map(|d| {
        let y = w.bounds.top + d;
        let spot = snap.spots.iter().find(|s| !s.by_hand && s.y == y)?;
        // (The page goes by `byHand`: whoever is there stays, and a person may put somebody there.)
        assert!(world.surfaces.iter().any(|s| s.y == y as f64 && s.by_hand != spot.free()));
        Some(spot.free())
    })
}

/// Whether the window is read again half of `REFIT` after the last read, and after all of it.
fn again(looker: &Looker, w: &AppWindow) -> (bool, bool) {
    let seen = &looker.seen[&w.id];
    let looked = seen.looked.unwrap();
    (seen.settling(looked + REFIT / 2), seen.settling(looked + REFIT))
}

#[test]
fn after_a_change_of_size_nobody_comes_down_on_a_place_before_two_reads_have_found_it() {
    let (mut looker, window, _) = with_page(Web::WebKit);
    let zoomed = AppWindow { bounds: Rect::new(0, 33, 1400, 933), ..window.clone() };
    // It didn't change its size: what a read finds counts, and it isn't read again for that.
    read_as(&mut looker, &window, two_pictures(&window.bounds, 500), None);
    assert_eq!((told_at(&looker, &window, [200, 500]), again(&looker, &window)), ([Some(true); 2], (false, false)));
    // Zoomed. It is read as soon as it holds still, and its app is still at it: one of the pictures isn't where it will be.
    goes_to(&mut looker, &zoomed);
    assert_eq!(told_at(&looker, &zoomed, [200, 500]), [None; 2]);
    read_as(&mut looker, &zoomed, two_pictures(&zoomed.bounds, 500), None);
    assert_eq!((told_at(&looker, &zoomed, [200, 500, 640]), again(&looker, &zoomed)), ([Some(false), Some(false), None], (false, true)));
    // The next read finds one of them again; for the other one there is one more.
    read_as(&mut looker, &zoomed, two_pictures(&zoomed.bounds, 640), None);
    assert_eq!((told_at(&looker, &zoomed, [200, 500, 640]), again(&looker, &zoomed)), ([Some(true), None, Some(false)], (false, true)));
    read_as(&mut looker, &zoomed, two_pictures(&zoomed.bounds, 640), None);
    assert_eq!((told_at(&looker, &zoomed, [200, 500, 640]), again(&looker, &zoomed)), ([Some(true), None, Some(true)], (false, false)));
}

#[test]
fn a_read_that_stops_early_after_a_change_of_size_leaves_no_place_from_before() {
    let (mut looker, window, _) = with_page(Web::WebKit);
    let zoomed = AppWindow { bounds: Rect::new(0, 33, 1400, 933), ..window.clone() };
    let early = |w: &AppWindow| {
        let mut els = two_pictures(&w.bounds, 500);
        els.truncate(3);
        els
    };
    read_as(&mut looker, &window, two_pictures(&window.bounds, 500), None);
    goes_to(&mut looker, &zoomed);
    // Its app is busy, so time is up before the group was asked what it holds. The place that was there before the zoom is gone.
    read_as(&mut looker, &zoomed, early(&zoomed), Some(2));
    assert_eq!((told_at(&looker, &zoomed, [200, 500]), again(&looker, &zoomed)), ([Some(false), None], (false, true)));
    // Then it finds all of them.
    read_as(&mut looker, &zoomed, two_pictures(&zoomed.bounds, 500), None);
    assert_eq!((told_at(&looker, &zoomed, [200, 500]), again(&looker, &zoomed)), ([Some(true), Some(false)], (false, true)));
    read_as(&mut looker, &zoomed, two_pictures(&zoomed.bounds, 500), None);
    assert_eq!((told_at(&looker, &zoomed, [200, 500]), again(&looker, &zoomed)), ([Some(true); 2], (false, false)));
    // Back to its first size, and it is the second read that stops early: what the first one found stays, but that is no second time.
    goes_to(&mut looker, &window);
    read_as(&mut looker, &window, two_pictures(&window.bounds, 500), None);
    read_as(&mut looker, &window, early(&window), Some(2));
    assert_eq!((told_at(&looker, &window, [200, 500]), again(&looker, &window)), ([Some(false); 2], (false, true)));
    read_as(&mut looker, &window, two_pictures(&window.bounds, 500), None);
    assert_eq!((told_at(&looker, &window, [200, 500]), again(&looker, &window)), ([Some(true); 2], (false, false)));
}

#[test]
fn a_window_that_changed_its_size_is_read_twice_or_three_times_soon_and_no_more() {
    let (mut looker, window, _) = with_page(Web::WebKit);
    let zoomed = AppWindow { bounds: Rect::new(0, 33, 1400, 933), ..window.clone() };
    let moved = AppWindow { bounds: shift(&zoomed.bounds, 60, 20), ..window.clone() };
    // Twice the same, also when it was moved in between.
    goes_to(&mut looker, &zoomed);
    read_as(&mut looker, &zoomed, two_pictures(&zoomed.bounds, 500), None);
    goes_to(&mut looker, &moved);
    assert_eq!(told_at(&looker, &moved, [200, 500]), [Some(false); 2]);
    read_as(&mut looker, &moved, two_pictures(&moved.bounds, 500), None);
    assert_eq!((told_at(&looker, &moved, [200, 500]), again(&looker, &moved)), ([Some(true); 2], (false, false)));
    // Something in it goes on moving: only what stays where it is counts until its next regular read, and then all as ever.
    goes_to(&mut looker, &window);
    for (down, more) in [(400, true), (450, true), (500, false)] {
        read_as(&mut looker, &window, two_pictures(&window.bounds, down), None);
        assert_eq!((told_at(&looker, &window, [down]), again(&looker, &window)), ([Some(false)], (false, more)), "{down}");
    }
    assert_eq!(told_at(&looker, &window, [200]), [Some(true)]);
    read_as(&mut looker, &window, two_pictures(&window.bounds, 430), None);
    assert_eq!((told_at(&looker, &window, [200, 430]), again(&looker, &window)), ([Some(true); 2], (false, false)));
}

#[test]
fn the_page_of_a_window_that_changed_its_size_is_read_again_with_it() {
    use controls::El;
    let (mut looker, window, _) = with_page(Web::WebKit);
    let bounds = window.bounds;
    let look = |looker: &mut Looker| {
        let web = El { read: controls::Read::Not, element: Some(ax::some_element(i32::MAX as u32)), id: 7, ..El::new("AXWebArea", "", bounds, Some(0)) };
        looker.seen.get_mut(&5).unwrap().walk = Some(Walk::over(vec![El::new("AXWindow", "", bounds, None), web], bounds, Depth::All, None));
        looker.look(&window, Depth::All);
        looker.seen[&5].page.as_ref().expect("the same page").read.is_some()
    };
    assert!(look(&mut looker), "it has the size it had");
    let seen = looker.seen.get_mut(&5).unwrap();
    seen.was_read(true);
    seen.agree();
    assert!(!look(&mut looker));
    // As long as it wasn't, or didn't answer, nothing is known of its places.
    let seen = looker.seen.get_mut(&5).unwrap();
    let mut waits = |read: Option<Instant>, strikes: u32| {
        let page = seen.page.as_mut().unwrap();
        (page.read, page.strikes) = (read, strikes);
        seen.agree();
        seen.refit.is_some()
    };
    assert_eq!([waits(None, 0), waits(Some(Instant::now()), 1), waits(Some(Instant::now()), 0)], [true, true, false]);
}

/// The window of `with_page` in full screen in parts: its page from `top` on, tabs and a toolbar above that.
fn in_parts(window: &AppWindow, top: i32) -> AppWindow {
    AppWindow { in_parts: Some(InParts { page: Rect { top, ..window.bounds }, others: vec![7, 8] }), ..window.clone() }
}

#[test]
fn a_window_whose_page_gets_larger_has_no_places_until_it_was_read_again() {
    let (mut looker, window, mut snap) = with_page(Web::WebKit);
    let cadence = Cadence::at(AppsPace::Mains).unwrap();
    // (Its app isn't there: that its parts are no windows was asked before, and nothing is asked of its page.)
    looker.apps.get_mut(&11).unwrap().parts = vec![7, 8];
    let seen = looker.seen.get_mut(&5).unwrap();
    (seen.area, seen.page) = (None, None);
    let mut look = |looker: &mut Looker, w: &AppWindow| {
        snap.windows = vec![w.clone()];
        looker.window(w, true, Depth::All, false, &cadence);
        let found = looker.found(&snap);
        place(&found, &mut snap, &SpotRules::default(), &[]);
        (looker.stats.looks, snap.spots.is_empty())
    };
    assert_eq!(look(&mut looker, &window), (0, false));
    // Its toolbar slides down over it, which leaves the page as it is; then the page makes room for that.
    assert_eq!(look(&mut looker, &in_parts(&window, 100)), (0, false));
    assert_eq!(look(&mut looker, &in_parts(&window, 150)), (0, true));
    // Read as soon as it holds still.
    assert_eq!(look(&mut looker, &in_parts(&window, 150)).0, 1);
}

#[test]
fn the_page_of_a_window_in_parts_is_cut_to_the_pages_own_frame_and_its_toolbar_counts() {
    use controls::El;
    let (all, own) = (Rect::new(0, 33, 1512, 982), Rect::new(0, 123, 1512, 982));
    // As Accessibility tells of it: the window is the page's, and the bars above that are among what it holds. The page is scrolled.
    let tells = || {
        [
            El::new("AXWindow", "AXStandardWindow", own, None),
            El::new("AXToolbar", "", Rect::new(0, 73, 1512, 123), Some(0)),
            El::new("AXTextField", "", Rect::new(200, 84, 1200, 112), Some(1)),
            El { read: controls::Read::Not, element: Some(ax::some_element(11)), ..El::new("AXWebArea", "", Rect::new(0, -500, 1512, 3000), Some(0)) },
        ]
    };
    // What a walk makes of that, and which of them it finds on the screen.
    let walked = |bounds: Rect| {
        let mut walk = Walk::new(&ax::some_element(11), bounds, own, Depth::All);
        let mut shown = Vec::new();
        for el in tells() {
            let (rect, shows) = walk.placed(el.rect, el.parent).expect("the frame that its app knows");
            walk.els.push(El { rect, ..el });
            shown.push(shows);
        }
        (walk, shown)
    };
    let (walk, shown) = walked(all);
    assert_eq!(shown, [true; 4]);
    assert_eq!(walked(own).1, [true, false, false, true], "a window that isn't in parts has nothing above itself");
    // One that Accessibility has with the frame of all of them, or elsewhere, isn't this one.
    let none = |told: Rect| Walk::new(&ax::some_element(11), all, own, Depth::All).placed(Some(told), None).unwrap_err();
    assert_eq!((none(all), none(shift(&own, 0, 40))), (Turn::Elsewhere { size: true }, Turn::Elsewhere { size: false }));
    let els = walk.els;
    assert_eq!(page::area(&els, &own).map(|a| a.view), Some(own));
    let fields = |window: &Rect| {
        let found = window_spots(&controls::parts(&els, window), window, Measure { unit: 1.0, size: 3.0 }, ("com.example.browser", "Browser"), Find { fields: true, edges: false, by_hand: false });
        found.iter().map(|s| s.y).collect::<Vec<_>>()
    };
    assert_eq!((fields(&all), fields(&own)), (vec![84], vec![]));
}

#[test]
fn the_apps_with_pages_and_the_switch_by_hand_are_told() {
    // Chromium's is in the list before it is switched on, WebKit's once it shows a page, Gecko's never.
    let listed = |web: Web, area: bool| {
        let (mut looker, _, snap) = with_page(web);
        if !area {
            looker.seen.get_mut(&5).unwrap().area = None;
        }
        looker.found(&snap).web.iter().map(|w| (w.app.clone(), w.engine, w.browser)).collect::<Vec<_>>()
    };
    let app = "com.example.mail".to_string();
    assert_eq!(listed(Web::Chromium { browser: false }, false), [(app.clone(), Engine::Chromium, false)]);
    assert_eq!((listed(Web::WebKit, false), listed(Web::WebKit, true)), (vec![], vec![(app, Engine::WebKit, true)]));
    assert_eq!(listed(Web::Gecko, true), []);
    let (looker, _, snap) = with_page(Web::WebKit);
    let by_hand = |rules: SpotRules| {
        let mut snap = snap.clone();
        place(&looker.found(&snap), &mut snap, &rules, &[]);
        (snap.by_hand, snap.spots.iter().any(|s| s.by_hand))
    };
    assert_eq!((by_hand(SpotRules::default()).0, by_hand(SpotRules::default().with_keep_free(true))), (true, (false, false)));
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
    let mut seen = Seen { parts: controls::parts(&own, &window), ..seen_at(11, window, Depth::All) };
    seen.area = Some(Area { element: ax::some_element(11), id: 7, index: 3, view });
    let picture = |s: &Seen| s.controls.iter().filter(|c| c.x1 >= 200).map(|c| (c.x1 / 100, c.y)).collect::<Vec<_>>();
    seen.places(measure, &program, find, &[]);
    assert_eq!(picture(&seen), [], "not read: kept free as a whole");
    seen.page = Some(Page { parts: controls::parts(&page, &view), ..Page::default() });
    seen.places(measure, &program, find, &[]);
    assert_eq!(picture(&seen), [(3, 400)]);
    // The window is dragged: the same places with it, also when they are worked out again.
    seen.go_to(&Rect::new(150, 130, 1150, 830));
    assert_eq!(picture(&seen), [(3, 430)]);
    seen.places(measure, &program, find, &[]);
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
fn covering_the_desktop_keeps_the_icon_but_hiding_icons_removes_it() {
    let mut looker = Looker::new(AppParts::ALL, AppsControl::default());
    looker.desktop.push(spot("icon1", On::Desktop, 200, 300, icons::FINDER));
    let cadence = Cadence::at(AppsPace::Mains).unwrap();
    // Uncovered before the next settings check, it still has the same feet on it.
    for (hidden, window) in [(false, SCREEN), (false, Rect::new(0, 100, 800, 700)), (true, SCREEN)] {
        let snap = with_desktop(hidden, window);
        looker.desktop(&snap, &cadence, Instant::now());
        assert_eq!(looker.desktop.is_empty(), hidden);
        assert_eq!(looker.found(&snap).desktop.len(), usize::from(!hidden));
    }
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
        place(&found, &mut snap, &SpotRules::default(), &[]);
        snap.spots.into_iter().map(|s| s.id).collect::<Vec<_>>()
    };
    assert_eq!(placed(Some(false), Some(false)), ["icon1", "icon2"]);
    assert_eq!(placed(Some(true), Some(false)), ["icon2"]);
    assert_eq!(placed(Some(false), Some(true)), ["icon1"]);
    assert_eq!(placed(Some(true), Some(true)), [""; 0]);
    // A full-screen app on the first one: its desktop isn't on screen.
    assert_eq!(placed(None, Some(false)), ["icon2"]);
    // What is to be kept free goes the same way, after the widgets that nobody goes to.
    let found = Found { icons: vec![OnDesktop::icon("icon1", Rect::new(1400, 60, 1464, 124)), OnDesktop::icon("icon2", Rect::new(1600, 60, 1664, 124))], ..Found::default() };
    let free = |rules: &SpotRules| {
        let desktops = vec![Desktop { monitor: "display:1".into(), icons_hidden: true }, Desktop { monitor: "display:2".into(), icons_hidden: false }];
        let widget = OnDesktop::widget(&crate::system::Widget { id: 7, bounds: Rect::new(100, 100, 264, 264) });
        let mut snap = Snapshot { monitors: vec![monitor(), side.clone()], desktops, icons: vec![widget], ..Snapshot::default() };
        place(&found, &mut snap, rules, &[]);
        snap.icons.into_iter().map(|i| i.key).collect::<Vec<_>>()
    };
    assert_eq!(free(&SpotRules::default().with_keep_free(true)), ["widget:7", "desktop:icon2"]);
    assert_eq!(free(&SpotRules::default()), ["widget:7"]);
}

#[test]
fn the_pace_on_battery_and_with_energy_saver() {
    assert_eq!((AppsPace::Mains.factor(), AppsPace::Battery.factor(), AppsPace::Saver.factor()), (1, 2, 3));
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
        std::thread::sleep(MIN_PASS);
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
            println!("  doc area {:?} shown {:?}: {:?}", d.area, d.shown, d.text.lines);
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
    place(&found, &mut placed, &SpotRules::default(), &[]);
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

/// A finder and the window in front, or the one `COMPANIONS_AX_WINDOW` names: a process id for that
/// app's first window, or a file with a window's remote token; neither needs to be on the screen (so
/// nothing covers what it has).
fn one_window() -> Option<(Looker, Snapshot, AppWindow)> {
    ax::set_default_timeout();
    // (As large as the app's companions are at first, or `COMPANIONS_SIZE`.)
    let control = AppsControl::default();
    control.set_size(std::env::var("COMPANIONS_SIZE").ok().and_then(|s| s.parse().ok()).unwrap_or(3.0));
    let mut looker = Looker::new(AppParts { desktop: false, taskbar: false, ..AppParts::ALL }, control);
    let mut snap = super::super::snapshot();
    if let Ok(which) = std::env::var("COMPANIONS_AX_WINDOW") {
        let window = match which.parse::<u32>() {
            Ok(pid) => Application::new(pid).windows().unwrap().remove(0),
            Err(_) => from_token(&std::fs::read(which).unwrap()),
        };
        let mut pid = 0;
        // SAFETY: `pid` is a live local.
        unsafe { window.pid(std::ptr::NonNull::from(&mut pid)) };
        let v = ax::attrs(&window, &[ax::Name::Position, ax::Name::Size]).unwrap();
        let bounds = ax::frame(v[0].as_deref(), v[1].as_deref()).unwrap();
        snap.windows = vec![AppWindow { id: 1, pid: pid as u32, owner: String::new(), class: String::new(), bounds, z: 0, in_parts: None }];
        snap.foreground = Some(1);
        let mut app = App::new(pid as u32, looker.program(pid as u32).clone());
        app.windows.insert(1, window);
        looker.apps.insert(pid as u32, app);
    }
    let front = snap.foreground;
    snap.windows.retain(|w| Some(w.id) == front);
    let window = snap.windows.first().cloned()?;
    Some((looker, snap, window))
}

/// The places of a window, measured from its top left corner.
fn print_places(s: &Seen) {
    for c in s.controls.iter().chain(&s.lines) {
        let hand = if c.by_hand { ", by hand" } else { "" };
        println!("{:?} from {} to {}, {} down{hand}", c.kind, c.x1 - s.at.left, c.x2 - s.at.left, c.y - s.at.top);
    }
}

/// `COMPANIONS_AX_WINDOW=<process id>` of an app of Chromium's that was just started and shows a page
/// (a test browser, hidden): it isn't asked for its pages while their switch is off, then once, and
/// its page has places a few seconds later.
#[test]
#[ignore]
fn live_pages_are_asked_for_once() {
    let Some((mut looker, snap, w)) = one_window() else { return println!("no window") };
    let app = [looker.program(w.pid).bundle.clone()];
    let start = Instant::now();
    let mut look = |rules: SpotRules, seconds: u64| {
        looker.control.set_rules(rules);
        let (from, mut first) = (Instant::now(), None);
        while from.elapsed().as_secs() < seconds {
            objc2::rc::autoreleasepool(|_| looker.step(Some(&snap), &[]));
            let seen = looker.seen.get(&w.id);
            if first.is_none() && seen.is_some_and(|s| s.page.as_ref().is_some_and(|p| !p.parts.is_empty())) {
                first = Some(from.elapsed().as_millis());
                print_places(seen.unwrap());
            }
            std::thread::sleep(TICK);
        }
        println!("{:>6} ms: asked {} times, {} web areas, its page after {first:?} ms", start.elapsed().as_millis(), looker.stats.asks, looker.seen[&w.id].web);
        (looker.stats.asks, first.is_some())
    };
    assert_eq!(look(SpotRules::default().with_pages_off(app), 5), (0, false));
    assert_eq!(look(SpotRules::default(), 20), (1, true));
}

/// Looks into the window in front (or `COMPANIONS_AX_WINDOW`: `one_window`) for
/// `COMPANIONS_WATCH_SECONDS` (default 5) as the finder does and prints, whenever it changes, what
/// reading it and its page cost and how many places of which kind it has; at the end what the app
/// read uses, before and after. No names, no texts.
/// `COMPANIONS_AX_PAGES=on` reads its pages whatever draws them, `=off` none.
/// `COMPANIONS_AX_PLACES=1` lists the places at the end, measured from the window's top left corner.
#[test]
#[ignore]
fn live_window() {
    let seconds: u64 = std::env::var("COMPANIONS_WATCH_SECONDS").ok().and_then(|s| s.parse().ok()).unwrap_or(5);
    let Some((mut looker, snap, w)) = one_window() else { return println!("no window in front") };
    let app = [looker.program(w.pid).bundle.clone()];
    looker.control.set_rules(match std::env::var("COMPANIONS_AX_PAGES").as_deref() {
        Ok("on") => SpotRules::default().with_pages(app),
        Ok("off") => SpotRules::default().with_pages_off(app),
        _ => SpotRules::default(),
    });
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
    if let (Some(s), true) = (looker.seen.get(&w.id), std::env::var("COMPANIONS_AX_PLACES").is_ok()) {
        print_places(s);
    }
    let after = uses(w.pid);
    println!(
        "the app: {:.1} MB before, {:.1} MB after, {:.0} ms of CPU in {seconds} s; the finder waited {:.0} ms",
        before.0,
        after.0,
        after.1.saturating_sub(before.1).as_secs_f64() * 1e3,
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

/// Looks into a window that shows a page (`one_window`) for `COMPANIONS_WATCH_SECONDS` (default 60) as the finder does,
/// what lies over its lines included, and prints a line whenever its page's places change: the milliseconds, the page's
/// size, how many milliseconds late the browser's answers are, and of each place where it begins and ends, how far down the
/// page it is, whether it is by hand alone, and which line it is on. Not those that are only a guess: nobody says they are on a line. And every
/// second what the asking took (`asking`): the passes and how long one was, the questions what is at a point, how long one
/// was and the slowest, and the other calls, all in milliseconds. And what the page was asked and said (`said`), with where the
/// page is on the screen (`view`).
/// desktop/tests/lines/live.mjs reads that. No names, no texts.
#[test]
#[ignore]
fn live_places_of_a_page() {
    let seconds: u64 = std::env::var("COMPANIONS_WATCH_SECONDS").ok().and_then(|s| s.parse().ok()).unwrap_or(60);
    println!("trusted {}", trusted());
    let Some((mut looker, snap, w)) = one_window() else { return println!("no window") };
    let (start, mut last) = (Instant::now(), None);
    let (mut passes, mut busy, mut said, mut before) = (0u32, Duration::ZERO, Instant::now(), ax::tally());
    ax::take_at();
    said::start();
    while start.elapsed().as_secs() < seconds {
        let pass = Instant::now();
        objc2::rc::autoreleasepool(|_| looker.step(Some(&snap), &[]));
        (passes, busy) = (passes + 1, busy + pass.elapsed());
        if said.elapsed().as_secs() >= 1 {
            let ((asked, took, slowest), all) = (ax::take_at(), ax::tally());
            let ms = |d: Duration, n: u32| d.as_secs_f64() * 1e3 / n.max(1) as f64;
            let others = (all.0 - before.0 - asked, (all.1 - before.1).saturating_sub(took));
            let told = serde_json::json!({ "passes": passes, "pass": ms(busy, passes), "asked": asked, "each": ms(took, asked), "slowest": ms(slowest, 1), "others": others.0, "other": ms(others.1, others.0), "reads": looker.stats.pages });
            println!("asking {told}");
            (passes, busy, said, before) = (0, Duration::ZERO, Instant::now(), all);
        }
        if let Some((seen, view)) = looker.seen.get(&w.id).and_then(|s| Some((s, s.area.as_ref()?.view))) {
            let on = seen.controls.iter().filter(|c| c.kind != SpotKind::Guess && c.y > view.top + 1 && c.y < view.bottom);
            let line = |c: &Spot| line_of(&c.id).map(|(id, side)| format!("{id} {side:?}")).unwrap_or_default();
            let places: Vec<(i32, i32, i32, bool, String)> = on.map(|c| (c.x1 - view.left, c.x2 - view.left, c.y - view.top, !c.free(), line(c))).collect();
            for line in said::take() {
                println!("said {} ms: {line}", start.elapsed().as_millis());
            }
            if last.as_ref() != Some(&places) {
                if last.is_none() {
                    println!("said the page is at {view:?}");
                }
                let late = seen.page.as_ref().and_then(|p| p.cover.lateness()).map(|d| d.as_millis() as u64);
                let told = serde_json::json!({ "ms": start.elapsed().as_millis() as u64, "size": [view.width(), view.height()], "late": late, "places": places });
                println!("places {told}");
                last = Some(places);
            }
        }
        std::thread::sleep(looker.tick().saturating_sub(pass.elapsed()));
    }
}

/// What looking into a window's page (`one_window`) costs with 1, 4 and 8 companions on its lines, on mains and on
/// battery: for each `COMPANIONS_WATCH_SECONDS` (default 60), once the page is known. Prints the calls to the browser and
/// the milliseconds in them, both a second, and how often the page was read. desktop/tests/lines/costs.mjs reads that.
#[test]
#[ignore]
fn live_costs_of_a_page() {
    let seconds: u64 = std::env::var("COMPANIONS_WATCH_SECONDS").ok().and_then(|s| s.parse().ok()).unwrap_or(60);
    println!("trusted {}", trusted());
    let Some((mut looker, snap, w)) = one_window() else { return println!("no window") };
    let look = |looker: &mut Looker, seconds: u64| {
        let start = Instant::now();
        while start.elapsed().as_secs() < seconds {
            let pass = Instant::now();
            objc2::rc::autoreleasepool(|_| looker.step(Some(&snap), &[]));
            std::thread::sleep(looker.tick().saturating_sub(pass.elapsed()));
        }
    };
    // (A browser that was just started for the first time takes its time to show the page and to tell of it.)
    for _ in 0..24 {
        if looker.seen.get(&w.id).is_some_and(|s| s.area.is_some() && s.controls.iter().any(|c| c.kind != SpotKind::Guess)) {
            break;
        }
        look(&mut looker, 5);
    }
    for (pace, name) in [(AppsPace::Mains, "mains"), (AppsPace::Battery, "battery")] {
        for sitting in [1, 4, 8] {
            looker.control.set_pace(pace);
            looker.control.set_bodies(Vec::new());
            look(&mut looker, 15);
            let Some((seen, view)) = looker.seen.get(&w.id).and_then(|s| Some((s, s.area.as_ref()?.view))) else { return println!("no page") };
            let mut lines: Vec<&Spot> = seen.controls.iter().filter(|c| c.kind != SpotKind::Guess && c.y > view.top + 30 && c.y < view.bottom).collect();
            lines.sort_by_key(|c| (c.y, c.x1));
            lines.dedup_by_key(|c| c.y);
            if lines.len() < sitting {
                return println!("only {} lines", lines.len());
            }
            let on = (0..sitting).map(|k| lines[k * lines.len() / sitting]);
            let bodies = on.map(|c| Rect::new((c.x1 + c.x2) / 2 - 12, c.y - 30, (c.x1 + c.x2) / 2 + 12, c.y)).collect();
            looker.control.set_bodies(bodies);
            look(&mut looker, 5);
            let (before, reads) = (ax::tally(), looker.stats.pages);
            look(&mut looker, seconds);
            let (after, each) = (ax::tally(), seconds as f64);
            let (calls, ms) = ((after.0 - before.0) as f64 / each, (after.1 - before.1).as_secs_f64() * 1e3 / each);
            let elements = looker.seen.get(&w.id).and_then(|s| s.page.as_ref()).map_or(0, |p| p.parts.len());
            let told = serde_json::json!({ "pace": name, "sitting": sitting, "calls": calls, "ms": ms, "reads": looker.stats.pages - reads, "elements": elements, "seconds": seconds });
            println!("cost {told}");
        }
    }
}

// ---------- the bench for places in web pages (desktop/tests/lines/) ----------

/// An element of a page as `desktop/tests/lines/tree.mjs` says macOS would tell it.
#[derive(serde::Deserialize, serde::Serialize)]
struct Told {
    role: String,
    subrole: String,
    rect: [i32; 4],
    parent: Option<usize>,
    whole: bool,
}

#[derive(serde::Deserialize)]
struct TestPage {
    view: [i32; 4],
    size: f64,
    els: Vec<Told>,
    points: TestPoints,
}

/// What really lies at the page's points: of every row of pixels which element, and for how many columns `step` wide.
#[derive(serde::Deserialize)]
struct TestPoints {
    step: i32,
    rows: Vec<Vec<(usize, i32)>>,
}

/// What Chromium takes to be at a point from its elements' frames alone: in a part's children, the last first, the deepest
/// that has the point in it, else the first such child itself.
fn guess(els: &[Told], i: usize, inside: &dyn Fn(&[i32; 4]) -> bool) -> usize {
    let mut direct = None;
    for k in (0..els.len()).rev().filter(|&k| els[k].parent == Some(i) && inside(&els[k].rect)) {
        let deep = guess(els, k, inside);
        if deep != k {
            return deep;
        }
        direct = direct.or(Some(k));
    }
    direct.unwrap_or(i)
}

/// What a browser that shows this page says is at a point (`covered::browser`).
fn said(browser: &mut Browser, page: &TestPage, (x, y): (i32, i32), now: Instant) -> Option<Answer> {
    let answer = |part: usize| Answer { part, rect: rect_of(&page.els[part].rect), named: true };
    let mut column = x / page.points.step;
    let is = page.points.rows.get(y as usize).and_then(|row| {
        row.iter().find(|(_, times)| {
            column -= times;
            column < 0
        })
    });
    browser.at((x, y), is.map(|(k, _)| answer(*k)), || Some(answer(guess(&page.els, 0, &|r| r[0] <= x && x < r[2] && r[1] <= y && y < r[3]))), now)
}

fn rect_of(r: &[i32; 4]) -> Rect {
    Rect::new(r[0], r[1], r[2], r[3])
}

/// The places in the pages of the file `COMPANIONS_PAGES` (a list of `TestPage`), as the finder would offer them in a
/// browser's window with a toolbar above the page, written to the file `COMPANIONS_PLACES`.
#[test]
#[ignore]
fn places_of_pages() {
    let file = |name: &str| std::env::var(name).unwrap_or_else(|_| panic!("{name} names a file"));
    let pages: Vec<TestPage> = serde_json::from_slice(&std::fs::read(file("COMPANIONS_PAGES")).unwrap()).unwrap();
    let places: Vec<Vec<Spot>> = pages.iter().map(places_of).collect();
    std::fs::write(file("COMPANIONS_PLACES"), serde_json::to_vec(&places).unwrap()).unwrap();
}

fn places_of(page: &TestPage) -> Vec<Spot> {
    const TOOLBAR: i32 = 88;
    let view = rect_of(&page.view);
    let window = Rect { top: view.top - TOOLBAR, ..view };
    let els: Vec<controls::El> = page
        .els
        .iter()
        .enumerate()
        .map(|(k, e)| {
            let read = if e.whole { controls::Read::Whole } else { controls::Read::Part };
            controls::El { read, id: k as u64 + 100, ..controls::El::new(&e.role, &e.subrole, rect_of(&e.rect), e.parent) }
        })
        .collect();
    let own = [("AXWindow", window, None), ("AXToolbar", Rect { bottom: view.top, ..window }, Some(0)), ("AXWebArea", view, Some(0))];
    let own: Vec<controls::El> = own.map(|(role, r, parent)| controls::El::new(role, "", r, parent)).into();
    let mut seen = seen_at(1, window, Depth::All);
    seen.parts = controls::parts(&own, &window);
    seen.area = Some(Area { element: ax::some_element(1), id: 0, index: 2, view });
    // (Read: what nobody is sure of is marked as in the app.)
    seen.page = Some(Page { parts: controls::parts(&els, &view), read: Some(Instant::now()), ..Page::default() });
    let program = Program { bundle: "com.example.browser".into(), name: "Browser".into(), path: Default::default() };
    let (measure, find, mut now) = (Measure { unit: 1.0, size: page.size }, find(AppParts::ALL, Depth::All), Instant::now());
    seen.places(measure, &program, find, &[]);
    let late = std::env::var("COMPANIONS_LATE").ok().and_then(|ms| ms.parse().ok()).unwrap_or(5);
    let (mut browser, began) = (Browser::new(Duration::from_millis(late)), now);
    // (Until every line is known, and for a minute at most.)
    while now - began < Duration::from_secs(60) {
        let of = seen.page.as_mut().unwrap();
        let Some(point) = of.cover.next(&of.parts, &seen.controls, &[], 1.0, now) else {
            if !of.cover.asking() {
                break;
            }
            now += MIN_PASS;
            continue;
        };
        let answer = said(&mut browser, page, (point.x, point.y), now);
        if of.cover.hear(&of.parts, &[], answer, now) {
            of.cover.mark(&mut of.parts);
            seen.places(measure, &program, find, &[]);
        }
    }
    if std::env::var("COMPANIONS_ASKS").is_ok() {
        println!("asked {} times in {} ms for {} places", browser.asked, (now - began).as_millis(), seen.controls.len());
    }
    let chosen = choose(seen.controls.iter().map(|s| Spot { on: On::Window(1), ..s.clone() }).collect(), &SpotRules::default(), &[]);
    chosen.into_iter().map(|s| Spot { by_hand: !s.free(), ..s }).collect()
}

/// `COMPANIONS_AX_WINDOW=<process id>` of an app of Chromium's that shows a page (`one_window`): the page's elements as
/// they are read, written to the file `COMPANIONS_ELEMENTS` in the bench's form, to compare with what `tree.mjs` makes
/// of the same page. No names, no texts.
#[test]
#[ignore]
fn live_page() {
    let Some((mut looker, snap, w)) = one_window() else { return println!("no window") };
    for _ in 0..100 {
        objc2::rc::autoreleasepool(|_| looker.step(Some(&snap), &[]));
        if looker.seen.get(&w.id).is_some_and(|s| s.area.is_some()) {
            break;
        }
        std::thread::sleep(TICK);
    }
    std::thread::sleep(Duration::from_secs(1));
    let area = looker.seen[&w.id].area.clone().expect("a page");
    let els = page::read(&area.element, area.view).unwrap();
    let told: Vec<Told> = els
        .iter()
        .map(|e| {
            let r = e.rect.map(|r| shift(&r, -area.view.left, -area.view.top)).unwrap_or_default();
            Told { role: e.role.clone(), subrole: e.subrole.clone(), rect: [r.left, r.top, r.right, r.bottom], parent: e.parent, whole: e.read == controls::Read::Whole }
        })
        .collect();
    std::fs::write(std::env::var("COMPANIONS_ELEMENTS").unwrap(), serde_json::to_vec(&told).unwrap()).unwrap();
    println!("{} elements in {:?}", told.len(), area.view);
}

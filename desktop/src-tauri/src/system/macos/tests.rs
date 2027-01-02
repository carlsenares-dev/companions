//! The snapshot from made-up window lists, laid out the way macOS 26 gives them. The display is
//! the notched one every 14-inch MacBook Pro has by default: 1512x982 points at 2x.

use objc2_core_foundation::{CGPoint, CGRect, CGSize};

use super::display::{edge_of, flip, notch_between, work_area, Screen};
use super::*;
use crate::system::{to_world, On, Spot, SpotKind};

const OWN: u32 = 999;
/// Made-up apps: one in full screen, two with windows on the desktop.
const READER: u32 = 2100;
const NOTES: u32 = 2200;
const CALENDAR: u32 = 2300;
const SCREEN: Rect = Rect::new(0, 0, 1512, 982);
/// Below the menu bar and its notch: the visible frame with the Dock hidden.
const BELOW_MENU_BAR: Rect = Rect::new(0, 33, 1512, 982);
/// Its camera notch (NSScreen's menu bar areas beside it end at 665 and start at 850).
const NOTCH: Rect = Rect::new(665, 0, 850, 32);

fn entry(id: u32, pid: u32, layer: i32, alpha: f64, bounds: Rect, owner: &str, exe: &str) -> Listed {
    Listed {
        id,
        pid,
        layer,
        alpha,
        bounds,
        owner: owner.into(),
        exe: if list::names_program(layer) { exe.into() } else { String::new() },
    }
}

fn xywh(x: i32, y: i32, w: i32, h: i32) -> Rect {
    Rect::new(x, y, x + w, y + h)
}

fn built_in(work: Rect) -> Display {
    Display { id: 1, main: true, bounds: SCREEN, work, scale: 2.0, notch: Some(NOTCH) }
}

fn auto_hide() -> DockPrefs {
    DockPrefs { auto_hide: true, edge: Edge::Bottom, tile_size: 44.0 }
}

fn stays_up() -> DockPrefs {
    DockPrefs { auto_hide: false, edge: Edge::Bottom, tile_size: 44.0 }
}

fn ids(s: &Snapshot) -> Vec<u64> {
    s.windows.iter().map(|w| w.id).collect()
}

/// An app in a full-screen Space of its own, with the strips AppKit adds (ordered as CoreGraphics
/// lists them).
fn full_screen_space() -> Vec<Listed> {
    vec![
        entry(301, READER, 26, 0.0, xywh(0, 0, 1512, 33), "Reader", "Reader"),
        entry(40, 500, 24, 1.0, xywh(0, 0, 1512, 33), "Window Server", "WindowServer"),
        entry(302, READER, 0, 0.0, xywh(0, 33, 1512, 40), "Reader", "Reader"),
        entry(303, READER, 0, 1.0, xywh(0, 33, 1512, 949), "Reader", "Reader"),
    ]
}

/// The desktop's Space with Stage Manager: Notes in front, Calendar behind it, the strip
/// of thumbnails on the left (each a WindowManager frame with the app's window under it), the
/// menu bar and its items (ControlCenter, its name localized), a cursor bubble.
fn desktop_space() -> Vec<Listed> {
    let cc = |id, x, w| entry(id, 510, 25, 1.0, xywh(x, 0, w, 33), "Centre de contrôle", "ControlCenter");
    vec![
        cc(32, 1120, 36),
        cc(31, 1372, 140),
        entry(41, 500, 24, 1.0, xywh(0, 0, 1512, 33), "Window Server", "WindowServer"),
        entry(401, NOTES, 0, 1.0, xywh(250, 80, 520, 500), "Notes", "Notes"),
        entry(410, 530, 0, 1.0, xywh(-8, 250, 64, 64), "WindowManager", "WindowManager"),
        entry(411, 530, 0, 1.0, xywh(40, 200, 130, 110), "WindowManager", "WindowManager"),
        entry(412, 2400, 0, 1.0, xywh(40, 200, 130, 110), "Mail", "Mail"),
        entry(402, CALENDAR, 0, 1.0, xywh(230, 120, 1000, 740), "Calendar", "Calendar"),
        entry(413, 530, 0, 1.0, xywh(40, 480, 140, 100), "WindowManager", "WindowManager"),
        entry(414, 2500, 0, 1.0, xywh(40, 480, 140, 100), "Aperçu", "Preview"),
        entry(420, 540, 0, 1.0, xywh(400, 600, 64, 64), "CursorUIViewService", "CursorUIViewService"),
    ]
}

#[test]
fn native_full_screen_on_the_notched_display() {
    let s = build(&[built_in(BELOW_MENU_BAR)], &full_screen_space(), &auto_hide(), Some(READER), &mut Held::default());
    assert_eq!(s.monitors[0].id, "display:1");
    assert_eq!(s.monitors[0].cutouts, [NOTCH]);
    assert_eq!((s.monitors[0].scale, s.monitors[0].dpr), (1.0, 2.0));
    // The invisible strip (alpha 0) is no window; the full-screen window is.
    assert_eq!(ids(&s), [303]);
    let world = crate::system::to_world(&s, "display:1", 0.0).unwrap();
    assert!(world.occluders.iter().any(|o| o.fullscreen && o.t == 33.0 && o.id == crate::system::window_key(303)));
    assert_eq!(s.windows[0].owner, "Reader");
    assert_eq!(s.windows[0].class, "");
    assert_eq!(s.fullscreen, ["display:1"]);
    assert_eq!(s.fullscreen_owners, [FullScreenOwner { monitor: "display:1".into(), window: 303, pid: READER }]);
    assert_eq!((s.foreground, s.active), (Some(303), Some(303)));
}

#[test]
fn full_screen_stays_while_the_menu_bar_slides_down() {
    // The pointer at the top: the menu bar and its items show, the title bar strip grows to
    // take the window's title bar too (33 + 40 points), and a notification banner's window
    // (Notification Center, layer 21) covers the display.
    let list = vec![
        entry(301, READER, 26, 0.0, xywh(0, 0, 1512, 73), "Reader", "Reader"),
        entry(31, 510, 25, 1.0, xywh(1372, 0, 140, 33), "Centre de contrôle", "ControlCenter"),
        entry(40, 500, 24, 1.0, xywh(0, 0, 1512, 33), "Window Server", "WindowServer"),
        entry(33, 520, 21, 1.0, SCREEN, "Centre de notifications", "NotificationCenter"),
        entry(302, READER, 0, 0.0, xywh(0, 33, 1512, 40), "Reader", "Reader"),
        entry(303, READER, 0, 1.0, xywh(0, 33, 1512, 949), "Reader", "Reader"),
    ];
    let s = build(&[built_in(BELOW_MENU_BAR)], &list, &auto_hide(), Some(READER), &mut Held::default());
    assert_eq!(ids(&s), [303]);
    assert_eq!(s.fullscreen, ["display:1"]);
}

#[test]
fn full_screen_holds_while_the_strip_is_away() {
    let monitors = [built_in(BELOW_MENU_BAR)];
    let full = |list: &[Listed], held: &mut Held| build(&monitors, list, &auto_hide(), Some(READER), held).fullscreen;
    let mut held = Held::default();
    assert_eq!(full(&full_screen_space(), &mut held), ["display:1"]);
    // While the menu bar is down: a menu open from it, the menu bar items showing, the title bar slid down (alpha 1) and no strip. AppKit makes a new strip once the
    // menu bar has gone up again.
    let down = vec![
        entry(501, OWN, 101, 1.0, xywh(1000, 34, 140, 120), "Companions", "companions"),
        entry(31, 510, 25, 1.0, xywh(1372, 0, 140, 33), "Centre de contrôle", "ControlCenter"),
        entry(40, 500, 24, 1.0, xywh(0, 0, 1512, 33), "Window Server", "WindowServer"),
        entry(302, READER, 0, 1.0, xywh(0, 33, 1512, 40), "Reader", "Reader"),
        entry(303, READER, 0, 1.0, xywh(0, 33, 1512, 949), "Reader", "Reader"),
    ];
    assert_eq!(full(&down, &mut held), ["display:1"]);
    assert_eq!(full(&down, &mut held), ["display:1"], "for as long as the menu stays open");
    // Without having seen the strip, the same list says nothing.
    assert!(full(&down, &mut Held::default()).is_empty());
    // The same window in another Space (another menu bar window), or moved: not any more.
    let mut elsewhere = down.clone();
    elsewhere[2].id = 41;
    assert!(full(&elsewhere, &mut held).is_empty());
    let mut moved = down.clone();
    moved[4].bounds = xywh(12, 33, 1512, 949);
    assert!(full(&moved, &mut held).is_empty());
    // A new strip: full screen as before.
    let mut back = full_screen_space();
    back[0].id = 304;
    assert_eq!(full(&back, &mut held), ["display:1"]);
}

/// A browser in full screen whose window comes in parts, front to back: a strip for its tabs, its toolbar, one more over both and the
/// top of its page, and the page; with the title bar strip in its Space, and its own windows in the menu bar's.
const BROWSER: u32 = 2800;
const TABS: Rect = Rect::new(0, 33, 1512, 73);
const TOOLBAR: Rect = Rect::new(0, 73, 1512, 123);
const OVER: Rect = Rect::new(0, 33, 1512, 160);
const PAGE: Rect = Rect::new(0, 123, 1512, 982);

fn browsers(id: u32, bounds: Rect) -> Listed {
    entry(id, BROWSER, 0, 1.0, bounds, "Browser", "Browser")
}

fn browser_space() -> Vec<Listed> {
    vec![
        entry(700, BROWSER, 26, 0.0, xywh(0, 0, 1512, 33), "Browser", "Browser"),
        entry(40, 500, 24, 1.0, xywh(0, 0, 1512, 33), "Window Server", "WindowServer"),
        browsers(701, xywh(0, 0, 1512, 33)),
        browsers(702, xywh(100, 0, 300, 33)),
        browsers(703, TABS),
        browsers(704, TOOLBAR),
        browsers(705, OVER),
        browsers(706, PAGE),
    ]
}

/// The list without these.
fn but(list: &[Listed], ids: &[u32]) -> Vec<Listed> {
    list.iter().filter(|w| !ids.contains(&w.id)).cloned().collect()
}

fn of_browser(list: &[Listed], held: &mut Held) -> Snapshot {
    build(&[built_in(BELOW_MENU_BAR)], list, &auto_hide(), Some(BROWSER), held)
}

/// Its windows, and of each whether it is one in parts.
fn windows_of(s: &Snapshot) -> Vec<(u64, Rect, bool)> {
    s.windows.iter().map(|w| (w.id, w.bounds, w.in_parts.is_some())).collect()
}

#[test]
fn a_full_screen_window_in_parts_is_one_window_the_pages() {
    let s = of_browser(&browser_space(), &mut Held::default());
    assert_eq!(windows_of(&s), [(706, BELOW_MENU_BAR, true)]);
    assert_eq!(s.windows[0].in_parts, Some(InParts { page: PAGE, others: vec![703, 704, 705] }));
    assert_eq!((s.windows[0].own(), s.windows[0].z), (PAGE, 1));
    // It fills its screen and is the one in front; what has the focus stays what the list says.
    assert_eq!((&s.fullscreen[..], s.foreground, s.active), (&["display:1".to_string()][..], Some(706), Some(701)));
    // One owner and one top edge, right under the menu bar (cut at the notch).
    let world = to_world(&s, "display:1", 4.0).unwrap();
    assert_eq!(world.surfaces.iter().map(|e| (e.id.as_str(), e.edge.as_deref())).collect::<Vec<_>>(), [("win:2c2:top", None), ("win:2c2:1:top", Some("win:2c2:top")), ("win:2c2:2:top", Some("win:2c2:top"))]);
    assert!(world.surfaces.iter().all(|e| e.owner_id == "win:2c2" && e.y == 33.0));
    assert_eq!(world.occluders.iter().map(|o| (o.id.as_str(), o.t, o.b)).collect::<Vec<_>>(), [("win:2c2", 33.0, 982.0)]);

    // Whatever their order, without the one more, and with another app in front.
    let mut turned = browser_space();
    turned.reverse();
    assert_eq!(windows_of(&of_browser(&turned, &mut Held::default())), [(706, BELOW_MENU_BAR, true)]);
    assert_eq!(windows_of(&of_browser(&but(&browser_space(), &[705]), &mut Held::default())), [(706, BELOW_MENU_BAR, true)]);
    let behind = build(&[built_in(BELOW_MENU_BAR)], &browser_space(), &auto_hide(), Some(READER), &mut Held::default());
    assert_eq!((windows_of(&behind), behind.fullscreen, behind.foreground), (vec![(706, BELOW_MENU_BAR, true)], vec!["display:1".to_string()], None));
}

#[test]
fn it_stays_that_window_while_its_toolbar_goes_and_comes() {
    // The toolbar set to hide: the page takes all of the screen, and tabs and toolbar slide down over it.
    let whole = |others: &[Listed]| {
        let mut list = but(&browser_space(), &[703, 704, 705, 706]);
        list.extend(others.iter().cloned());
        list.push(browsers(706, BELOW_MENU_BAR));
        of_browser(&list, &mut Held::default())
    };
    let alone = whole(&[]);
    assert_eq!((windows_of(&alone), alone.foreground), (vec![(706, BELOW_MENU_BAR, false)], Some(706)));
    for down in [0, 20, 40] {
        let s = whole(&[browsers(703, xywh(0, down - 7, 1512, 40)), browsers(704, xywh(0, down + 33, 1512, 50))]);
        assert_eq!((windows_of(&s), s.windows[0].own(), s.foreground), (vec![(706, BELOW_MENU_BAR, true)], BELOW_MENU_BAR, Some(706)), "{down} down");
        assert_eq!(s.fullscreen, ["display:1"]);
    }
}

#[test]
fn it_holds_while_the_title_bar_strip_is_away() {
    let (mut held, down) = (Held::default(), but(&browser_space(), &[700]));
    // Without having seen the strip nothing tells that Space from another.
    assert_eq!((of_browser(&down, &mut held).windows.len(), of_browser(&down, &mut held).fullscreen.len()), (4, 0));
    assert_eq!(of_browser(&browser_space(), &mut held).windows.len(), 1);
    // The menu bar is down: as long as it stays, also with one part less.
    for list in [&down, &down, &but(&down, &[705])] {
        let s = of_browser(list, &mut held);
        assert_eq!((windows_of(&s), s.fullscreen, s.foreground), (vec![(706, BELOW_MENU_BAR, true)], vec!["display:1".to_string()], Some(706)));
    }
    // The same windows in another Space, or another page's.
    let mut elsewhere = down.clone();
    elsewhere.iter_mut().find(|w| w.id == 40).unwrap().id = 41;
    assert_eq!(of_browser(&elsewhere, &mut held).windows.len(), 4);
    let mut another = down;
    another.iter_mut().find(|w| w.id == 706).unwrap().id = 806;
    assert_eq!(of_browser(&another, &mut held).windows.len(), 4);
}

#[test]
fn real_windows_of_an_app_are_never_made_one() {
    let space = browser_space();
    let strip = &space[..2];
    let with = |windows: &[Rect], strips: &[Listed]| {
        let mut list = strips.to_vec();
        list.extend(windows.iter().enumerate().map(|(k, r)| browsers(720 + k as u32, *r)));
        of_browser(&list, &mut Held::default())
    };
    let half = |y, h| xywh(0, y, 1512, h);
    // Two halves of the screen, one above the other, on the desktop: nothing says that this is a Space of its own. Nor does another app's strip.
    let halves = [half(33, 475), half(508, 474)];
    assert_eq!(with(&halves, &strip[1..]).windows.len(), 2);
    let theirs = [entry(700, READER, 26, 0.0, xywh(0, 0, 1512, 33), "Reader", "Reader"), strip[1].clone()];
    assert_eq!(with(&halves, &theirs).windows.len(), 2);
    // In such a Space: a gap, one over the other, not down to the bottom, one across the middle, two ways down, one more of the whole screen, one that begins higher.
    let apart: [&[Rect]; 7] = [
        &[TABS, half(80, 902)],
        &[TABS, half(60, 922)],
        &[TABS, TOOLBAR, half(123, 700)],
        &[TABS, TOOLBAR, PAGE, half(400, 100)],
        &[TABS, TOOLBAR, half(73, 50), PAGE],
        &[TABS, TOOLBAR, PAGE, BELOW_MENU_BAR],
        &[TABS, TOOLBAR, PAGE, half(10, 972)],
    ];
    for windows in apart {
        let s = with(windows, strip);
        assert_eq!((s.windows.len(), s.windows.iter().filter(|w| w.in_parts.is_some()).count()), (windows.len(), 0), "{windows:?}");
    }
    // Two beside each other (Split View), each with its own tabs and toolbar.
    let split: Vec<Rect> = [(0, 755), (757, 755)].iter().flat_map(|&(x, w)| [xywh(x, 33, w, 40), xywh(x, 73, w, 50), xywh(x, 123, w, 859)]).collect();
    assert_eq!(with(&split, strip).windows.len(), 6);
    // Accessibility says that one of the parts is a window of its own.
    let mut held = Held::default();
    held.apart.insert(704);
    assert_eq!(of_browser(&browser_space(), &mut held).windows.len(), 4);
}

#[test]
fn a_dialog_over_a_window_in_parts_stays_a_window_and_the_one_in_front_only_before_all_parts() {
    let mut list = browser_space();
    // Its own one, between the toolbar and the page in the list, and another app's in front.
    list.insert(6, browsers(710, xywh(500, 200, 400, 300)));
    list.insert(2, entry(711, NOTES, 0, 1.0, xywh(100, 300, 300, 200), "Notes", "Notes"));
    let s = of_browser(&list, &mut Held::default());
    assert_eq!(s.windows.iter().map(|w| (w.id, w.z)).collect::<Vec<_>>(), [(711, 3), (710, 2), (706, 1)]);
    // A part of it is in front, so its page is.
    assert_eq!((&s.fullscreen[..], s.foreground), (&["display:1".to_string()][..], Some(706)));
    let mut list = browser_space();
    list.insert(4, browsers(710, xywh(500, 200, 400, 300)));
    let s = of_browser(&list, &mut Held::default());
    assert_eq!((s.windows.iter().map(|w| w.id).collect::<Vec<_>>(), s.foreground), (vec![710, 706], Some(710)));
}

#[test]
fn a_window_in_parts_on_a_display_without_a_notch_begins_at_its_top() {
    let side = |work| Display { id: 3, main: false, bounds: xywh(1512, 0, 1920, 1080), work, scale: 1.0, notch: None };
    let part = |id, y, h| browsers(id, xywh(1512, y, 1920, h));
    let whole = xywh(1512, 0, 1920, 1080);
    // The work area leaves the menu bar's strip out, or nothing.
    for (top, work) in [(25, xywh(1512, 25, 1920, 1055)), (0, whole)] {
        let bar = xywh(1512, 0, 1920, 25);
        let mut list = vec![
            entry(700, BROWSER, 26, 0.0, bar, "Browser", "Browser"),
            entry(42, 500, 24, 1.0, bar, "Window Server", "WindowServer"),
            part(703, 0, 40),
            part(704, 40, 50),
            part(706, 90, 990),
        ];
        let mut held = Held::default();
        for strip in [true, false] {
            if !strip {
                list.remove(0);
            }
            let s = build(&[built_in(BELOW_MENU_BAR), side(work)], &list, &auto_hide(), Some(BROWSER), &mut held);
            assert_eq!((windows_of(&s), s.fullscreen), (vec![(706, whole, true)], vec!["display:3".to_string()]), "work area from {top}, strip {strip}");
        }
    }
}

/// A display without a notch, with the Dock at the bottom.
fn without_notch() -> Display {
    Display { id: 1, main: true, bounds: xywh(0, 0, 1024, 768), work: xywh(0, 31, 1024, 674), scale: 1.0, notch: None }
}

/// The menu bar there, so far down.
fn bar_down(id: u32, down: i32) -> Listed {
    entry(id, 500, 24, 1.0, xywh(0, down - 30, 1024, 30), "Window Server", "WindowServer")
}

fn full_on(list: &[Listed], held: &mut Held) -> Snapshot {
    build(&[without_notch()], list, &auto_hide(), Some(BROWSER), held)
}

/// The same where macOS says that the work area is all of the display, as it can in a full-screen Space.
fn full_on_all(list: &[Listed], held: &mut Held) -> Snapshot {
    build(&[Display { work: xywh(0, 0, 1024, 768), ..without_notch() }], list, &auto_hide(), Some(BROWSER), held)
}

#[test]
fn without_a_notch_the_parts_of_a_full_screen_window_are_one_all_the_time() {
    // Chrome in full screen on a Mac of GitHub's (macOS 26): no strip anywhere, and the menu bar's window is gone. With the pointer at the top
    // it comes back, and all but the page slide down with it.
    let whole = Rect::new(0, 0, 1024, 768);
    let chrome = |down| vec![browsers(30, xywh(0, down, 1024, 41)), browsers(29, xywh(0, 41 + down, 1024, 47)), browsers(36, xywh(0, down, 1024, 124)), browsers(28, xywh(0, 88, 1024, 680))];
    let safari = |down| vec![browsers(81, xywh(0, down, 1024, 52)), browsers(77, whole)];
    let each: [(&dyn Fn(i32) -> Vec<Listed>, Rect, u64, Vec<u64>); 2] = [(&chrome, xywh(0, 88, 1024, 680), 28, vec![29, 30, 36]), (&safari, whole, 77, vec![81])];
    let looks = [full_on, full_on_all].into_iter().flat_map(|look| each.clone().map(|one| (look, one)));
    for (look, (parts, page, id, others)) in looks {
        let mut held = Held::default();
        for down in [0, 2, 16, 30, 30, 11, 0] {
            let mut list = parts(down);
            if down > 0 {
                list.insert(0, bar_down(43, down));
            }
            let s = look(&list, &mut held);
            assert_eq!((windows_of(&s), &s.fullscreen[..], s.foreground), (vec![(id, whole, true)], &["display:1".to_string()][..], Some(id)), "{down} down");
            assert_eq!(s.windows[0].in_parts, Some(InParts { page, others: others.clone() }), "{down} down");
        }
        // Accessibility knows one of them as a window of its own.
        held.apart.insert(others[0]);
        assert_eq!(full_on(&parts(0), &mut held).windows.len(), others.len() + 1);
    }
}

#[test]
fn without_a_notch_what_only_looks_like_parts_stays_apart() {
    // Under a menu bar nothing begins at the very top: two windows one above the other, and one with a palette over it.
    let (top, whole) = (xywh(0, 31, 1024, 300), Rect::new(0, 31, 1024, 768));
    for list in [[browsers(1, top), browsers(2, xywh(0, 331, 1024, 437))], [browsers(1, top), browsers(2, whole)]] {
        let mut list = list.to_vec();
        list.insert(0, bar_down(16, 30));
        assert_eq!(full_on(&list, &mut Held::default()).windows.len(), 2, "{list:?}");
    }
    // Slid down without having been seen before, with another page, one more, or further down than a menu bar.
    let parts = |down, page| vec![browsers(30, xywh(0, down, 1024, 41)), browsers(29, xywh(0, 41 + down, 1024, 47)), browsers(page, xywh(0, 88, 1024, 680))];
    assert_eq!(full_on(&parts(30, 28), &mut Held::default()).windows.len(), 3);
    let seen = || {
        let mut held = Held::default();
        assert_eq!(full_on(&parts(0, 28), &mut held).windows.len(), 1);
        held
    };
    assert_eq!(full_on(&parts(30, 28), &mut seen()).windows.len(), 1);
    assert_eq!(full_on(&parts(30, 128), &mut seen()).windows.len(), 3);
    assert_eq!(full_on(&parts(40, 28), &mut seen()).windows.len(), 3);
    let mut more = parts(30, 28);
    more.insert(0, browsers(31, xywh(0, 300, 1024, 40)));
    assert_eq!(full_on(&more, &mut seen()).windows.len(), 4);
}

#[test]
fn a_zoomed_window_with_the_dock_hidden_is_not_full_screen() {
    // The same rectangle as the full-screen window, but no title bar strip above the menu bar.
    let list = vec![
        entry(31, 510, 25, 1.0, xywh(1372, 0, 140, 33), "Centre de contrôle", "ControlCenter"),
        entry(305, 2600, 0, 1.0, xywh(0, 33, 1512, 949), "Photos", "Photos"),
    ];
    let s = build(&[built_in(BELOW_MENU_BAR)], &list, &auto_hide(), Some(2600), &mut Held::default());
    assert_eq!(ids(&s), [305]);
    assert!(s.fullscreen.is_empty());
    // A strip of another app above the menu bar doesn't make it full screen either.
    let mut other = list.clone();
    other.insert(0, entry(306, 2700, 26, 0.0, xywh(0, 0, 1512, 33), "Music", "Music"));
    assert!(build(&[built_in(BELOW_MENU_BAR)], &other, &auto_hide(), Some(2600), &mut Held::default()).fullscreen.is_empty());
}

#[test]
fn a_window_over_the_whole_display_is_full_screen() {
    // A borderless video, game or slide show, menu bar included.
    let video = entry(1, 77, 0, 1.0, SCREEN, "QuickTime Player", "QuickTime Player");
    let small = entry(2, 78, 0, 1.0, xywh(100, 100, 300, 200), "Notes", "Notes");
    let big = entry(3, 79, 0, 1.0, xywh(0, 33, 1000, 900), "Mail", "Mail");
    let monitors = [built_in(BELOW_MENU_BAR)];
    assert_eq!(build(&monitors, &[video.clone()], &auto_hide(), Some(77), &mut Held::default()).fullscreen, ["display:1"]);
    // A small window in front of it is fine; one taking half the display or more is what people see.
    assert_eq!(build(&monitors, &[small, video.clone()], &auto_hide(), Some(78), &mut Held::default()).fullscreen, ["display:1"]);
    assert!(build(&monitors, &[big, video], &auto_hide(), Some(79), &mut Held::default()).fullscreen.is_empty());
}

#[test]
fn a_game_above_the_windows_clears_only_its_display_while_in_front() {
    let side = Display { id: 2, main: false, bounds: xywh(1512, 0, 1920, 1080), work: xywh(1512, 25, 1920, 1055), scale: 1.0, notch: None };
    let bounds = side.bounds;
    let displays = [built_in(BELOW_MENU_BAR), side];
    let mut held = Held::default();
    let mut see = |w: Listed, front| build(&displays, &[w], &auto_hide(), front, &mut held);
    let game = entry(10, 100000, 100, 1.0, bounds, "Game", "Game");
    let front = Some(game.pid);
    for layer in [3, 100] {
        let s = see(Listed { layer, ..game.clone() }, front);
        assert_eq!(s.fullscreen, ["display:2"]);
        assert_eq!(s.fullscreen_owners, [FullScreenOwner { monitor: "display:2".into(), window: 10, pid: game.pid }]);
        assert!(s.windows.is_empty());
    }
    assert!(see(game.clone(), Some(NOTES)).fullscreen.is_empty());
    assert!(see(game.clone(), None).fullscreen.is_empty());
    for w in [
        Listed { alpha: 0.0, ..game.clone() },
        Listed { alpha: 0.5, ..game.clone() },
        Listed { bounds: Rect { bottom: 1079, ..bounds }, ..game.clone() },
        Listed { bounds: Rect { left: 0, ..bounds }, ..game.clone() },
        Listed { exe: String::new(), ..game.clone() },
        entry(11, 500, 20, 1.0, bounds, "Dock", "Dock"),
        entry(12, 510, 21, 1.0, bounds, "Notifications", "NotificationCenter"),
        entry(13, std::process::id(), 21, 1.0, bounds, "Companions", "companions"),
    ] {
        let pid = w.pid;
        assert!(see(w, Some(pid)).fullscreen.is_empty());
    }
}

#[test]
fn the_desktop_with_stage_manager() {
    let s = build(&[built_in(BELOW_MENU_BAR)], &desktop_space(), &auto_hide(), Some(NOTES), &mut Held::default());
    // Thumbnails in the strip, Stage Manager's own frames and icons, menu bar items and the
    // cursor's bubble are left out.
    assert_eq!(ids(&s), [401, 402]);
    assert!(s.fullscreen.is_empty());
    assert_eq!((s.foreground, s.active), (Some(401), Some(401)));
    // Front to back, the front highest, the Dock in front of all.
    assert_eq!(s.windows.iter().map(|w| w.z).collect::<Vec<_>>(), [2, 1]);
    assert_eq!(s.taskbars.len(), 1);
    assert_eq!(s.taskbars[0].z, 3);
}

/// As GitHub's Mac lists it while the pointer holds it (`live_stage_manager_slides`): its frame and it go to the front as it sets
/// out, grow, follow the pointer, and the frame is gone when it is let go.
#[test]
fn a_window_dragged_out_of_the_strip_is_in_front_of_the_others() {
    let right = Display { id: 2, main: false, bounds: xywh(1512, 0, 1920, 1080), work: xywh(1512, 33, 1920, 1047), scale: 1.0, notch: None };
    let main = built_in(BELOW_MENU_BAR);
    let both = [main.clone(), right.clone()];
    let seen = |display: &Display, held: Rect, frame: bool| {
        let at = display.bounds;
        let notes = entry(401, NOTES, 0, 1.0, xywh(at.left + 250, 80, 520, 500), "Notes", "Notes");
        let calendar = entry(420, CALENDAR, 0, 1.0, held, "Calendar", "Calendar");
        let of_stage = entry(411, 530, 0, 1.0, held, "WindowManager", "WindowManager");
        let list = if frame { vec![of_stage, calendar, notes] } else { vec![calendar, notes] };
        let s = build(&both, &list, &auto_hide(), Some(NOTES), &mut Held::default());
        s.windows.iter().map(|w| (w.id, w.bounds, w.z)).collect::<Vec<_>>()
    };
    let on = |display: &Display, strip: [Rect; 3], out: [Rect; 3]| {
        for small in strip {
            assert_eq!(seen(display, small, true).iter().map(|w| w.0).collect::<Vec<_>>(), [401], "still in the strip: {small:?}");
        }
        for held in out {
            let windows = seen(display, held, true);
            assert_eq!(windows[0], (420, held, 2), "in front, where it is");
            assert_eq!((windows[1].0, windows[1].2), (401, 1));
            assert_eq!(windows, seen(display, held, false), "the same when it is let go there");
        }
    };
    // The strip on the left: under the pointer it comes out a little, and may lie in front of a window.
    on(&main, [xywh(40, 200, 130, 110), xywh(34, 194, 142, 122), xywh(-60, 200, 130, 110)], [xywh(70, 190, 420, 330), xywh(120, 180, 800, 600), xywh(700, 420, 800, 600)]);
    // On the right, with the Dock on the left.
    on(&main, [xywh(1342, 200, 130, 110), xywh(1336, 194, 142, 122), xywh(1440, 200, 130, 110)], [xywh(1000, 190, 420, 330), xywh(600, 180, 800, 600), xywh(20, 420, 800, 600)]);
    // On a second display; one of its strip that reaches over to the first by a hair is no window there.
    on(&right, [xywh(1552, 200, 160, 120), xywh(1510, 200, 160, 120), xywh(3260, 200, 160, 120)], [xywh(1600, 190, 500, 330), xywh(1500, 180, 800, 600), xywh(2500, 420, 800, 600)]);
}

#[test]
fn windows_people_would_not_call_windows() {
    let monitors: Vec<Monitor> = [built_in(BELOW_MENU_BAR)].iter().map(monitor).collect();
    let stage = vec![xywh(40, 200, 130, 110)];
    let why = |w: Listed| skip_reason(&w, &stage, &monitors);
    let app = |bounds| entry(1, 50, 0, 1.0, bounds, "App", "App");
    assert_eq!(why(app(xywh(100, 100, 400, 300))), None);
    assert_eq!(why(entry(1, 50, 3, 1.0, xywh(100, 100, 400, 300), "App", "App")), Some("layer"));
    // Our own settings window counts, our overlays (a level of their own) and menus don't.
    let ours = |layer, bounds| why(entry(1, OWN, layer, 1.0, bounds, "Companions", "companions"));
    assert_eq!(ours(0, xywh(240, 100, 1040, 860)), None);
    assert_eq!(ours(21, SCREEN), Some("layer"));
    assert_eq!(ours(101, xywh(1000, 34, 140, 120)), Some("layer"));
    assert_eq!(why(entry(1, 50, 0, 0.0, xywh(100, 100, 400, 300), "App", "App")), Some("transparent"));
    assert_eq!(why(app(xywh(100, 100, 39, 300))), Some("tiny"));
    assert_eq!(why(app(xywh(100, 100, 300, 23))), Some("tiny"));
    assert_eq!(why(app(xywh(100, 100, 40, 24))), None);
    assert_eq!(
        why(entry(1, 50, 0, 1.0, xywh(0, 400, 64, 64), "CursorUIViewService", "CursorUIViewService")),
        Some("system UI")
    );
    assert_eq!(why(app(xywh(40, 200, 130, 110))), Some("stage manager thumbnail"));
    // Stage Manager slides its strip off screen when a window needs the room.
    assert_eq!(why(app(xywh(-300, 200, 160, 120))), Some("off screen"));
    // An app's own strip in the menu bar.
    assert_eq!(why(app(xywh(0, 0, 1512, 33))), Some("menu bar"));
    assert_eq!(why(app(xywh(0, 0, 1512, 34))), None);
}

#[test]
fn active_follows_the_frontmost_app() {
    let list = desktop_space();
    // An app without a window on screen (Finder with its windows closed) gets an id of its own.
    let s = build(&[built_in(BELOW_MENU_BAR)], &list, &auto_hide(), Some(4242), &mut Held::default());
    assert_eq!(s.active, Some(APP_ID | 4242));
    assert_eq!(s.foreground, None);
    // Calendar behind Notes: its front-most window.
    let s = build(&[built_in(BELOW_MENU_BAR)], &list, &auto_hide(), Some(CALENDAR), &mut Held::default());
    assert_eq!((s.foreground, s.active), (Some(402), Some(402)));
    // An app showing only a menu (layer 101): that menu.
    let mut menu = list.clone();
    menu.insert(0, entry(8000, 4242, 101, 1.0, xywh(500, 40, 200, 300), "Menu", ""));
    let s = build(&[built_in(BELOW_MENU_BAR)], &menu, &auto_hide(), Some(4242), &mut Held::default());
    assert_eq!((s.foreground, s.active), (None, Some(8000)));
    // Our own settings window has the focus: a window like any other, a place to stand too.
    let mut own = list;
    own.insert(0, entry(9000, OWN, 0, 1.0, xywh(300, 200, 400, 500), "Companions", "companions"));
    let s = build(&[built_in(BELOW_MENU_BAR)], &own, &auto_hide(), Some(OWN), &mut Held::default());
    assert_eq!((s.foreground, s.active), (Some(9000), Some(9000)));
    assert!(to_world(&s, "display:1", 4.0).unwrap().surfaces.iter().any(|e| e.owner_id == "win:2328" && e.y == 200.0));
    assert!(build(&[built_in(BELOW_MENU_BAR)], &[], &auto_hide(), None, &mut Held::default()).active.is_none());
}

#[test]
fn a_dock_that_stays_up_is_its_strip() {
    let bottom = build(&[built_in(Rect::new(0, 33, 1512, 912))], &[], &stays_up(), None, &mut Held::default());
    let t = &bottom.taskbars[0];
    assert_eq!((t.id, t.monitor.as_str(), t.edge, t.auto_hide), (DOCK_ID, "display:1", Edge::Bottom, false));
    assert_eq!(t.bounds, Rect::new(0, 912, 1512, 982));
    assert_eq!(t.z, 1);

    let left = build(&[built_in(Rect::new(70, 33, 1512, 982))], &[], &stays_up(), None, &mut Held::default());
    assert_eq!((left.taskbars[0].edge, left.taskbars[0].bounds), (Edge::Left, Rect::new(0, 33, 70, 982)));
    let right = build(&[built_in(Rect::new(0, 33, 1442, 982))], &[], &stays_up(), None, &mut Held::default());
    assert_eq!((right.taskbars[0].edge, right.taskbars[0].bounds), (Edge::Right, Rect::new(1442, 33, 1512, 982)));
    // No strip anywhere and not hiding: no NSScreen reading yet (work == bounds), or no Dock.
    assert!(build(&[built_in(SCREEN)], &[], &stays_up(), None, &mut Held::default()).taskbars.is_empty());
}

#[test]
fn the_floor_over_a_full_screen_app_is_the_screens_bottom_edge() {
    // Someone whose Dock stays up, at the bottom or at a side, should the visible frame still
    // leave its strip out in the full-screen app's Space.
    for work in [Rect::new(0, 33, 1512, 912), Rect::new(70, 33, 1512, 982)] {
        let s = build(&[built_in(work)], &full_screen_space(), &stays_up(), Some(READER), &mut Held::default());
        assert_eq!(s.fullscreen, ["display:1"]);
        assert!(s.taskbars.is_empty(), "no Dock there");
        let world = to_world(&s, "display:1", 4.0).unwrap();
        assert_eq!((world.floor.x1, world.floor.x2, world.floor.y), (0.0, 1512.0, 982.0));
        // In front of the full-screen window, and nobody reaches above the menu bar's strip.
        assert!(world.occluders.iter().all(|o| o.z < world.floor.z));
        assert_eq!(world.ceiling, 33.0);
    }
    // The same Dock on another display stays where it is.
    let second = Display { id: 2, main: false, bounds: xywh(1512, 0, 1920, 1080), work: xywh(1512, 25, 1920, 985), scale: 1.0, notch: None };
    let s = build(&[built_in(BELOW_MENU_BAR), second], &full_screen_space(), &stays_up(), Some(READER), &mut Held::default());
    assert_eq!(s.fullscreen, ["display:1"]);
    assert_eq!((s.taskbars[0].monitor.as_str(), s.taskbars[0].bounds), ("display:2", xywh(1512, 1010, 1920, 70)));
}

#[test]
fn a_hidden_dock_waits_outside_its_monitor() {
    let s = build(&[built_in(BELOW_MENU_BAR)], &[], &auto_hide(), None, &mut Held::default());
    let t = &s.taskbars[0];
    assert_eq!((t.monitor.as_str(), t.edge, t.auto_hide), ("display:1", Edge::Bottom, true));
    assert_eq!(t.bounds, Rect::new(0, 982, 1512, 982 + 60));
    assert!(t.bounds.intersect(&SCREEN).is_none());
    // On the left, from the settings; on the monitor that keeps a few points for it, if one does.
    let left = DockPrefs { edge: Edge::Left, ..auto_hide() };
    assert_eq!(
        build(&[built_in(BELOW_MENU_BAR)], &[], &left, None, &mut Held::default()).taskbars[0].bounds,
        Rect::new(-60, 33, 0, 982)
    );
    let side = Display {
        id: 2,
        main: false,
        bounds: Rect::new(1512, 0, 3432, 1080),
        work: Rect::new(1512, 25, 3432, 1076),
        scale: 1.0,
        notch: None,
    };
    let s = build(&[built_in(BELOW_MENU_BAR), side], &[], &auto_hide(), None, &mut Held::default());
    assert_eq!((s.taskbars[0].monitor.as_str(), s.taskbars[0].edge), ("display:2", Edge::Bottom));
    assert_eq!(s.taskbars[0].bounds, Rect::new(1512, 1080, 3432, 1140));
}

#[test]
fn the_dock_on_a_second_display() {
    // A 1080p display right of the built-in one, its top 200 points higher, with the Dock.
    let side = Display {
        id: 3,
        main: false,
        bounds: Rect::new(1512, -200, 3432, 880),
        work: Rect::new(1512, -175, 3432, 810),
        scale: 1.0,
        notch: None,
    };
    let s = build(&[built_in(BELOW_MENU_BAR), side], &[], &stays_up(), None, &mut Held::default());
    assert_eq!(s.monitors[1].id, "display:3");
    assert!(!s.monitors[1].primary && s.monitors[0].primary);
    let t = &s.taskbars[0];
    assert_eq!((t.monitor.as_str(), t.edge, t.bounds), ("display:3", Edge::Bottom, Rect::new(1512, 810, 3432, 880)));
}

#[test]
fn a_full_screen_space_on_a_second_display() {
    // A video in full screen on the side display (no notch: it covers all of it) while the
    // reader has the focus on the built-in one.
    let side = Display {
        id: 3,
        main: false,
        bounds: Rect::new(1512, 0, 3432, 1080),
        work: Rect::new(1512, 25, 3432, 1080),
        scale: 1.0,
        notch: None,
    };
    let list = vec![
        entry(303, READER, 0, 1.0, xywh(0, 33, 1512, 949), "Reader", "Reader"),
        entry(600, 81, 0, 1.0, Rect::new(1512, 0, 3432, 1080), "Safari", "Safari"),
    ];
    let s = build(&[built_in(BELOW_MENU_BAR), side], &list, &auto_hide(), Some(READER), &mut Held::default());
    assert_eq!(s.fullscreen, ["display:3"]);
    assert_eq!(s.fullscreen_owners, [FullScreenOwner { monitor: "display:3".into(), window: 600, pid: 81 }], "not whoever has the focus");
}

#[test]
fn appkit_rectangles_flip_against_the_main_screen() {
    let r = |x, y, w, h| CGRect::new(CGPoint::new(x, y), CGSize::new(w, h));
    // The built-in display: the visible frame starts at the bottom (the Dock hides) and ends
    // below the 33-point menu bar.
    assert_eq!(flip(r(0.0, 0.0, 1512.0, 982.0), 982.0), SCREEN);
    assert_eq!(flip(r(0.0, 0.0, 1512.0, 949.0), 982.0), BELOW_MENU_BAR);
    // A Dock that stays up: 70 points at the bottom.
    assert_eq!(flip(r(0.0, 70.0, 1512.0, 879.0), 982.0), Rect::new(0, 33, 1512, 912));
    // A display right of it and higher up (AppKit's y goes up), one below it, one to the left.
    assert_eq!(flip(r(1512.0, 102.0, 1920.0, 1080.0), 982.0), Rect::new(1512, -200, 3432, 880));
    assert_eq!(flip(r(0.0, -1080.0, 1920.0, 1080.0), 982.0), Rect::new(0, 982, 1920, 2062));
    assert_eq!(flip(r(-2560.0, 0.0, 2560.0, 1440.0), 982.0), Rect::new(-2560, -458, 0, 982));
}

#[test]
fn the_work_area_follows_a_display_that_moved() {
    let s = Screen { display: 1, frame: SCREEN, visible: Rect::new(0, 33, 1512, 912), scale: 2.0, notch: None };
    assert_eq!(work_area(SCREEN, &s), Rect::new(0, 33, 1512, 912));
    // Moved (the arrangement changed) before NSScreen was read again: the same insets.
    assert_eq!(work_area(Rect::new(-1512, 100, 0, 1082), &s), Rect::new(-1512, 133, 0, 1012));
    // A reading that makes no sense leaves the whole display.
    let odd = Screen { display: 1, frame: SCREEN, visible: Rect::new(0, 900, 1512, 100), scale: 2.0, notch: None };
    assert_eq!(work_area(SCREEN, &odd), SCREEN);
}

#[test]
fn the_notch_is_the_gap_between_the_menu_bars_two_parts() {
    // NSScreen's auxiliaryTopLeftArea (0, 950, 665, 32) and auxiliaryTopRightArea (850, 950,
    // 662, 32) on such a display, flipped against its 982-point height.
    let r = |x, y, w, h| CGRect::new(CGPoint::new(x, y), CGSize::new(w, h));
    let left = flip(r(0.0, 950.0, 665.0, 32.0), 982.0);
    let right = flip(r(850.0, 950.0, 662.0, 32.0), 982.0);
    assert_eq!(notch_between(left, right), Some(NOTCH));
    // Displays without a notch report empty areas.
    assert_eq!(notch_between(Rect::default(), Rect::default()), None);
    assert_eq!(notch_between(left, Rect::new(600, 0, 1512, 32)), None, "overlapping parts leave no gap");
}

#[test]
fn settings_that_hide_the_desktops_icons() {
    use super::display::{icons_by, Icons};
    // Stage Manager on, desktop items hidden in it.
    assert_eq!(icons_by(None, Some(true), Some(true), None), Icons::HiddenInStage);
    // Stage Manager on with its items shown, or off (its own setting doesn't count then).
    assert_eq!(icons_by(None, Some(true), Some(false), Some(true)), Icons::Show);
    assert_eq!(icons_by(None, Some(false), Some(true), None), Icons::Show);
    assert_eq!(icons_by(None, None, None, None), Icons::Show);
    // Hidden without Stage Manager; Finder drawing no desktop at all.
    assert_eq!(icons_by(None, Some(false), None, Some(true)), Icons::Hidden);
    assert_eq!(icons_by(Some(false), Some(false), None, None), Icons::Hidden);
    assert_eq!(icons_by(Some(false), Some(true), Some(true), None), Icons::Hidden);
}

#[test]
fn finder_draws_pictures_in_the_icons_until_that_is_switched_off() {
    use super::display::previews_by;
    use objc2_core_foundation::{CFBoolean, CFDictionary, CFNumber, CFString, CFType};
    let text = CFString::from_static_str;
    let settings = |shows: &CFType| {
        let icons = CFDictionary::<CFString, CFType>::from_slices(&[&*text("showIconPreview")], &[shows]);
        CFDictionary::<CFString, CFType>::from_slices(&[&*text("IconViewSettings")], &[icons.as_opaque() as &CFType])
    };
    let number = |n: isize| CFNumber::new_isize(n);
    assert!(previews_by(Some(&settings(CFBoolean::new(true)))) && previews_by(Some(&settings(&number(1)))));
    assert!(!previews_by(Some(&settings(CFBoolean::new(false)))) && !previews_by(Some(&settings(&number(0)))));
    // Never set, or something else there.
    assert!(previews_by(None) && previews_by(Some(&text("words"))) && previews_by(Some(&settings(&text("words")))));
}

#[test]
fn stage_managers_window_over_the_icons_says_where_they_are_hidden() {
    let side = Display { id: 2, main: false, bounds: xywh(1512, 0, 1920, 1080), work: xywh(1512, 25, 1920, 1055), scale: 1.0, notch: None };
    let monitors = [built_in(BELOW_MENU_BAR), side];
    let finder = |id, bounds| entry(id, 550, ICONS_LAYER, 1.0, bounds, "Finder", "Finder");
    let cover = |id, bounds| entry(id, 530, ICONS_LAYER, 1.0, bounds, "WindowManager", "WindowManager");
    let icons = |list: &[Listed]| {
        let s = build(&monitors, list, &auto_hide(), Some(NOTES), &mut Held::default());
        s.desktops.into_iter().map(|d| (d.monitor, d.icons_hidden)).collect::<Vec<_>>()
    };
    let on = |one: bool, two: bool| vec![("display:1".to_string(), one), ("display:2".to_string(), two)];

    // The desktop's own windows on both displays: they are no windows, no foreground and nothing over the windows.
    let mut list = desktop_space();
    list.extend([finder(800, SCREEN), finder(801, xywh(1512, 0, 1920, 1080)), entry(802, 540, ICONS_LAYER - 20, 1.0, SCREEN, "Dock", "Dock")]);
    assert_eq!(icons(&list), on(false, false));
    let (with, without) = (desktop_of(&list), desktop_of(&desktop_space()));
    assert_eq!((&with.windows, &with.taskbars, with.foreground, with.active), (&without.windows, &without.taskbars, without.foreground, without.active));
    assert!(over(&list, &with.monitors, OWN).is_empty());

    // Hidden on both, then a click on the wallpaper of the second one.
    let mut hidden = list.clone();
    hidden.extend([cover(810, SCREEN), cover(811, xywh(1512, 0, 1920, 1080))]);
    assert_eq!(icons(&hidden), on(true, true));
    hidden.pop();
    assert_eq!(icons(&hidden), on(true, false));
    // Something smaller of Stage Manager's there, or one that is see-through, hides nothing.
    let mut small = list.clone();
    small.extend([cover(812, xywh(40, 200, 130, 110)), entry(813, 530, ICONS_LAYER, 0.0, SCREEN, "WindowManager", "WindowManager")]);
    assert_eq!(icons(&small), on(false, false));
    // A full-screen app's Space on one display: no desktop there.
    list.retain(|w| w.id != 800);
    assert_eq!(icons(&list), [("display:2".to_string(), false)]);
}

#[test]
fn the_docks_settings() {
    assert_eq!(edge_of(None), Edge::Bottom);
    assert_eq!(edge_of(Some("bottom")), Edge::Bottom);
    assert_eq!(edge_of(Some("left")), Edge::Left);
    assert_eq!(edge_of(Some("right")), Edge::Right);
    assert_eq!(auto_hide().thickness(), 60);
    assert_eq!(DockPrefs { tile_size: f64::NAN, ..auto_hide() }.thickness(), 64);
    assert_eq!(DockPrefs { tile_size: 512.0, ..auto_hide() }.thickness(), 144);
}

#[test]
fn the_world_of_the_full_screen_space_and_the_desktop() {
    // The snapshot goes through the shared conversion like on Windows (logical pixels = points).
    let s = build(&[built_in(BELOW_MENU_BAR)], &desktop_space(), &auto_hide(), Some(NOTES), &mut Held::default());
    let world = to_world(&s, "display:1", 4.0).unwrap();
    assert_eq!((world.viewport.width, world.viewport.height, world.viewport.dpr), (1512.0, 982.0, 2.0));
    // No Dock up: the floor is the bottom, in front of every window.
    assert_eq!((world.floor.y, world.floor.z), (982.0, 4));
    // Notes' top (y 80) reaches under the notch: beside it bodies stay whole, under it only
    // companions up to 48 points tall stand (the notch ends at 32).
    let edge = |id: &str| world.surfaces.iter().find(|e| e.id == id).map(|e| (e.x1, e.x2, e.y, e.room, e.inside == Some(true)));
    assert_eq!(edge("win:191:top"), Some((254.0, 665.0, 80.0, None, true)));
    assert_eq!(edge("win:191:1:top"), Some((665.0, 766.0, 80.0, Some(48.0), false)));
    assert_eq!(world.surfaces.iter().filter(|e| e.owner_id == "win:191").count(), 2);
    // Calendar's top (y 120) starts left of the notch and ends right of it.
    assert_eq!(edge("win:192:top"), Some((234.0, 665.0, 120.0, None, true)));
    assert_eq!(edge("win:192:1:top"), Some((665.0, 850.0, 120.0, Some(88.0), false)));
    assert_eq!(edge("win:192:2:top"), Some((850.0, 1226.0, 120.0, None, true)));
    assert!(world.occluders.iter().all(|o| !o.id.starts_with("taskbar:")), "the hidden Dock hides nothing");

    let up = build(&[built_in(Rect::new(0, 33, 1512, 912))], &desktop_space(), &stays_up(), Some(NOTES), &mut Held::default());
    let world = to_world(&up, "display:1", 4.0).unwrap();
    assert_eq!((world.floor.y, world.floor.z), (912.0, 3));
    let dock = world.occluders.iter().find(|o| o.id == format!("taskbar:{DOCK_ID:x}")).unwrap();
    assert_eq!((dock.t, dock.b), (914.0, 982.0));
}

/// A widget's window, 8 points larger than its card on every side: Notification Center's, its name localized.
fn widget(id: u32, card: Rect) -> Listed {
    let window = Rect::new(card.left - 8, card.top - 8, card.right + 8, card.bottom + 8);
    entry(id, 520, WIDGETS_LAYER, 1.0, window, "Centre de notifications", "NotificationCenter")
}

/// The desktop with Stage Manager and these widgets behind everything.
fn with_widgets(cards: &[(u32, Rect)]) -> Vec<Listed> {
    let mut list = desktop_space();
    list.extend(cards.iter().map(|&(id, card)| widget(id, card)));
    list
}

fn desktop_of(list: &[Listed]) -> Snapshot {
    build(&[built_in(BELOW_MENU_BAR)], list, &auto_hide(), Some(NOTES), &mut Held::default())
}

/// Where companions stand on the widget with this id: from, to, height, and the room above.
fn on_widget(s: &Snapshot, monitor: &str, id: u32) -> Option<(f64, f64, f64, Option<f64>)> {
    let world = to_world(s, monitor, 4.0).unwrap();
    world.surfaces.iter().find(|e| e.id == format!("widget:{id:x}:top")).map(|e| (e.x1, e.x2, e.y, e.room))
}

#[test]
fn a_widgets_card_is_a_place_behind_every_window() {
    // A small one, a medium one and a large one, side by side and low enough to be out of the notch's reach.
    let cards = [(700, xywh(20, 600, 164, 164)), (701, xywh(200, 600, 344, 164)), (702, xywh(560, 600, 344, 344))];
    let mut list = with_widgets(&cards);
    // Others of the same process: a banner's window over the whole screen, one that nobody sees, one as large as the screen
    // among the widgets; and another program's window at their layer.
    list.insert(0, entry(33, 520, 21, 1.0, SCREEN, "Centre de notifications", "NotificationCenter"));
    list.push(entry(710, 520, WIDGETS_LAYER, 0.0, xywh(1000, 500, 180, 180), "Centre de notifications", "NotificationCenter"));
    list.push(entry(711, 520, WIDGETS_LAYER, 1.0, SCREEN, "Centre de notifications", "NotificationCenter"));
    list.push(entry(712, 2600, WIDGETS_LAYER, 1.0, xywh(1000, 500, 180, 180), "Wallpapers", "Wallpapers"));
    let s = desktop_of(&list);
    assert_eq!(s.widgets.iter().map(|w| (w.id as u32, w.bounds)).collect::<Vec<_>>(), cards);
    // They are no windows, and nothing else about the desktop is different.
    let bare = desktop_of(&desktop_space());
    assert_eq!(ids(&s), ids(&bare));
    assert_eq!((s.foreground, s.active, &s.fullscreen), (bare.foreground, bare.active, &bare.fullscreen));
    assert_eq!((s.windows.iter().map(|w| w.z).collect::<Vec<_>>(), s.taskbars[0].z), (vec![2, 1], 3));

    // Each card's top, without its round corners.
    assert_eq!(on_widget(&s, "display:1", 700), Some((32.0, 172.0, 600.0, None)));
    assert_eq!(on_widget(&s, "display:1", 701), Some((212.0, 532.0, 600.0, None)));
    assert_eq!(on_widget(&s, "display:1", 702), Some((572.0, 892.0, 600.0, None)));
    let world = to_world(&s, "display:1", 4.0).unwrap();
    let z = |id: &str| world.occluders.iter().find(|o| o.id == id).unwrap().z;
    assert!(z("widget:2bc") < z("win:192") && z("win:192") < z("win:191"));
    // What the page reads.
    let json = serde_json::to_value(&world).unwrap();
    let of = |list: &str, id: &str| json[list].as_array().unwrap().iter().find(|e| e["id"] == id).unwrap().clone();
    assert_eq!(
        of("surfaces", "widget:2bc:top"),
        serde_json::json!({ "id": "widget:2bc:top", "ownerId": "widget:2bc", "kind": "edge", "x1": 32.0, "x2": 172.0, "y": 600.0, "weight": 2.0 })
    );
    assert_eq!(of("occluders", "widget:2bc"), serde_json::json!({ "id": "widget:2bc", "z": 0, "l": 20.0, "t": 600.0, "r": 184.0, "b": 764.0 }));
}

/// An icon as the finder gives it: where its top is, from `x1` to `x2` at `y`.
fn icon(x1: i32, x2: i32, y: i32) -> Spot {
    Spot {
        id: "icon1".into(),
        on: On::Desktop,
        kind: SpotKind::Edge,
        x1,
        x2,
        y,
        room: None,
        bar: None,
        line: None,
        at_left: false,
        stand_only: false,
        by_hand: false,
        hold: crate::system::Hold::No,
        weight: 1.0,
        app: "com.apple.finder".into(),
        app_name: "Finder".into(),
    }
}

#[test]
fn icons_and_widgets_are_equally_far_in_front_and_behind_every_window() {
    // A widget right above an icon and one beside it.
    let mut s = desktop_of(&with_widgets(&[(700, xywh(20, 440, 164, 164)), (701, xywh(200, 440, 164, 164))]));
    s.spots = vec![icon(57, 147, 616)];
    let world = to_world(&s, "display:1", 4.0).unwrap();
    let z = |id: &str| world.occluders.iter().find(|o| o.id == id).unwrap().z;
    assert_eq!([z("widget:2bc"), z("widget:2bd")], [z("desktop"); 2], "neither hides who stands on the other");
    assert!(s.windows.iter().all(|w| w.z > z("desktop")), "every window hides both");
    let top = world.surfaces.iter().find(|e| e.id == "desktop:icon1:top").unwrap();
    assert_eq!((top.x1, top.x2, top.y, top.room), (57.0, 147.0, 616.0, None));
}

#[test]
fn what_a_widget_lies_over_of_an_icons_top_is_no_place() {
    let on = |x1, x2, y| {
        let mut s = desktop_of(&with_widgets(&[(700, xywh(200, 440, 164, 164)), (701, xywh(400, 440, 164, 164))]));
        s.spots = vec![icon(x1, x2, y)];
        to_world(&s, "display:1", 4.0).unwrap().surfaces.iter().find(|e| e.owner_id == "desktop").map(|e| (e.x1, e.x2))
    };
    // Under it, with a part beside it on either side, on both sides of it (the longer part), and between the two.
    assert_eq!(on(230, 320, 500), None);
    assert_eq!(on(150, 240, 500), Some((150.0, 200.0)));
    assert_eq!(on(320, 390, 500), Some((364.0, 390.0)));
    assert_eq!(on(100, 380, 500), Some((100.0, 200.0)));
    assert_eq!(on(340, 430, 500), Some((364.0, 400.0)));
    // The rows right above and right below it, and its own first and last.
    assert_eq!([439, 604].map(|y| on(230, 320, y)), [Some((230.0, 320.0)); 2]);
    assert_eq!([440, 603].map(|y| on(230, 320, y)), [None; 2]);
}

#[test]
fn a_widget_that_moves_is_the_same_place_and_one_that_is_gone_is_none() {
    let at = |x, y| desktop_of(&with_widgets(&[(700, xywh(x, y, 164, 164))]));
    assert_eq!(on_widget(&at(20, 600), "display:1", 700), Some((32.0, 172.0, 600.0, None)));
    assert_eq!(on_widget(&at(320, 640), "display:1", 700), Some((332.0, 472.0, 640.0, None)));
    let gone = desktop_of(&desktop_space());
    assert!(gone.widgets.is_empty());
    assert_eq!(on_widget(&gone, "display:1", 700), None);
}

#[test]
fn rows_of_widgets_leave_room_or_none() {
    let s = desktop_of(&with_widgets(&[
        // The top row, a small one and a medium one.
        (700, xywh(20, 440, 164, 164)),
        (701, xywh(200, 440, 344, 164)),
        // Right under it: a small one, and a large one whose right part is free.
        (702, xywh(20, 620, 164, 164)),
        (703, xywh(380, 620, 344, 344)),
        // Further down: room for a while.
        (704, xywh(200, 704, 164, 164)),
        // Far below another one.
        (705, xywh(1000, 440, 164, 164)),
        (706, xywh(1000, 804, 164, 164)),
    ]));
    let top = |id| on_widget(&s, "display:1", id);
    assert_eq!(top(700), Some((32.0, 172.0, 440.0, None)));
    assert_eq!(top(702), None, "16 points under another one nobody can stand");
    assert_eq!(top(703), Some((544.0, 712.0, 620.0, None)), "only right of the one above it");
    assert_eq!(top(704), Some((212.0, 352.0, 704.0, Some(100.0))));
    assert_eq!(top(706), Some((1012.0, 1152.0, 804.0, None)), "200 points are room for anybody");
    // Together they count as much as four windows.
    let world = to_world(&s, "display:1", 4.0).unwrap();
    assert!(world.surfaces.iter().filter(|e| e.id.starts_with("widget:")).all(|e| (e.weight - 8.0 / 7.0).abs() < 1e-9));
}

#[test]
fn widgets_on_a_second_display_and_under_the_notch() {
    let side = Display { id: 2, main: false, bounds: xywh(1512, -200, 1920, 1080), work: xywh(1512, -175, 1920, 1055), scale: 1.0, notch: None };
    let list = with_widgets(&[(700, xywh(1532, -100, 164, 164)), (701, xywh(620, 73, 344, 164)), (702, xywh(5000, 100, 164, 164))]);
    let s = build(&[built_in(BELOW_MENU_BAR), side], &list, &auto_hide(), Some(NOTES), &mut Held::default());
    assert_eq!(s.widgets.len(), 2, "one that is on no display is left out");
    assert_eq!(on_widget(&s, "display:2", 700), Some((32.0, 172.0, 100.0, None)));
    assert_eq!(on_widget(&s, "display:1", 700), None);
    assert_eq!(on_widget(&s, "display:2", 701), None);
    // Cut at the notch like a window's top: 40 points under the menu bar, 41 under the notch.
    assert_eq!(on_widget(&s, "display:1", 701), Some((632.0, 665.0, 73.0, None)));
    let world = to_world(&s, "display:1", 4.0).unwrap();
    let under = world.surfaces.iter().find(|e| e.id == "widget:2bd:1:top").unwrap();
    assert_eq!((under.x1, under.x2, under.room), (665.0, 850.0, Some(41.0)));
}

// ---------- live (ignored: they read the real desktop) ----------

/// Reads NSScreen from this test's thread. The test process runs no AppKit app and its main
/// thread only waits for the tests, so nothing else touches AppKit meanwhile; the app itself
/// reads NSScreen on the main thread only.
fn read_screens_here() {
    // SAFETY: see above (diagnostics only).
    let mtm = unsafe { objc2::MainThreadMarker::new_unchecked() };
    let screens = display::refresh(mtm);
    println!("NSScreen: {screens:?}");
}

fn survey() {
    let listed = list::windows();
    let displays = display::displays();
    let monitors: Vec<Monitor> = displays.iter().map(monitor).collect();
    let stage = stage_frames(&listed);
    for w in &listed {
        let verdict = skip_reason(w, &stage, &monitors).unwrap_or("window");
        println!(
            "  {:>6} layer {:>11} pid {:>6} alpha {:.2} {:>5},{:>5} {:>5}x{:<5} {:<24} [{}] {}",
            w.id,
            w.layer,
            w.pid,
            w.alpha,
            w.bounds.left,
            w.bounds.top,
            w.bounds.width(),
            w.bounds.height(),
            w.owner,
            w.exe,
            verdict
        );
    }
}

#[test]
#[ignore]
fn live_snapshot() {
    read_screens_here();
    println!("frontmost pid {:?}, own pid {}", list::frontmost_pid(), std::process::id());
    println!("Dock settings {:?}", display::dock_prefs());
    println!("idle {} ms, power {:?}", idle_ms(), power());
    println!("window list:");
    survey();
    let snap = snapshot();
    println!("snapshot:\n{}", serde_json::to_string_pretty(&snap).unwrap());
    for m in &snap.monitors {
        let world = crate::system::to_world_in(&snap, &m.id, 4.0, m.scale).unwrap();
        println!("world of {}:\n{}", m.id, serde_json::to_string_pretty(&world).unwrap());
    }
    println!("costs per call, wall / this process's CPU (the window server works for the list too):");
    let show = |name: &str, n: u32, f: &mut dyn FnMut()| {
        let (wall, cpu) = cost(n, f);
        println!("  {name:<28} {wall:>8.1} us / {cpu:>8.1} us");
    };
    show("window list", 200, &mut || drop(list::windows()));
    show("displays", 200, &mut || drop(display::displays()));
    show("frontmost app", 200, &mut || {
        let _ = list::frontmost_pid();
    });
    show("snapshot", 200, &mut || drop(snapshot()));
    show("idle_ms", 1000, &mut || {
        let _ = idle_ms();
    });
    show("power", 100, &mut || {
        let _ = power();
    });
    // What the watcher does between looks: wait 5 ms for a message, read the input state.
    let (_tx, rx) = std::sync::mpsc::channel::<()>();
    show("5 ms wait + input state", 200, &mut || {
        let _ = rx.recv_timeout(std::time::Duration::from_millis(5));
        let state = objc2_core_graphics::CGEventSourceStateID::CombinedSessionState;
        let _ = objc2_core_graphics::CGEventSource::button_state(state, objc2_core_graphics::CGMouseButton::Left);
        let _ = objc2_core_graphics::CGEventSource::flags_state(state);
    });
}

/// Wall time and this process's CPU time per call, in microseconds.
fn cost(n: u32, f: &mut dyn FnMut()) -> (f64, f64) {
    let (wall, before) = (std::time::Instant::now(), cpu());
    for _ in 0..n {
        f();
    }
    let per = |d: std::time::Duration| d.as_secs_f64() * 1e6 / n as f64;
    (per(wall.elapsed()), per(cpu() - before))
}

extern "C" {
    fn clock_gettime(clock: u32, tp: *mut [i64; 2]) -> i32;
}

/// CPU time of this process (all threads).
fn cpu() -> std::time::Duration {
    const CLOCK_PROCESS_CPUTIME_ID: u32 = 12;
    let mut ts = [0i64; 2];
    // SAFETY: `ts` has timespec's layout on 64-bit macOS (seconds, nanoseconds).
    unsafe { clock_gettime(CLOCK_PROCESS_CPUTIME_ID, &mut ts) };
    std::time::Duration::new(ts[0] as u64, ts[1] as u32)
}

/// Prints every change for `COMPANIONS_WATCH_SECONDS` (default 10) and the CPU it took, in all
/// and second by second.
#[test]
#[ignore]
fn live_watch() {
    read_screens_here();
    let seconds: u64 = std::env::var("COMPANIONS_WATCH_SECONDS").ok().and_then(|s| s.parse().ok()).unwrap_or(10);
    let start = std::time::Instant::now();
    let changes = std::sync::Arc::new(std::sync::atomic::AtomicU32::new(0));
    let counted = changes.clone();
    let cpu_before = cpu();
    let watcher = watch(crate::system::WatchOptions::default(), move |s: &Snapshot| {
        counted.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let first: Vec<String> = s
            .windows
            .iter()
            .take(3)
            .map(|w| format!("{} {:?}", w.owner, (w.bounds.left, w.bounds.top, w.bounds.width(), w.bounds.height())))
            .collect();
        println!(
            "{:>6} ms: {} windows, foreground {:?}, active {:?}, full screen {:?}, front: {}",
            start.elapsed().as_millis(),
            s.windows.len(),
            s.foreground,
            s.active,
            s.fullscreen,
            first.join(" | ")
        );
    });
    // Each second's CPU, with the time since the last input (seconds with input poll faster).
    let mut last = cpu();
    for second in 1..=seconds {
        std::thread::sleep(std::time::Duration::from_secs(1));
        let now = cpu();
        println!("  second {second:>3}: CPU {:>6.2} ms, idle {:>6} ms", (now - last).as_secs_f64() * 1e3, idle_ms());
        last = now;
    }
    drop(watcher);
    let used = cpu() - cpu_before;
    println!(
        "{} changes in {seconds} s; CPU {:.1} ms = {:.3} % of a core",
        changes.load(std::sync::atomic::Ordering::Relaxed),
        used.as_secs_f64() * 1e3,
        used.as_secs_f64() * 100.0 / seconds as f64
    );
}

#[test]
fn what_an_app_keeps_in_front_lies_over_the_windows_and_nothing_else_does() {
    let below = Rect::new(0, 33, 1512, 982);
    let monitors: Vec<Monitor> = [built_in(below), Display { id: 2, main: false, bounds: xywh(1512, 0, 1920, 1080), work: xywh(1512, 0, 1920, 1000), scale: 1.0, notch: None }]
        .iter()
        .map(monitor)
        .collect();
    let app = |id, layer, alpha, bounds| entry(id, NOTES, layer, alpha, bounds, "Notes", "Notes");
    let system = |id, layer, bounds, exe| entry(id, 500, layer, 1.0, bounds, exe, exe);
    let (palette, dialog, player) = (xywh(300, 200, 240, 160), xywh(500, 300, 460, 200), xywh(1700, 40, 200, 40));
    let mut listed = vec![
        // The menu bar and what hangs from it, and our overlay, which is right above the Dock.
        system(1, 25, xywh(1100, 0, 40, 33), "ControlCenter"),
        system(2, 24, xywh(0, 0, 1512, 33), "WindowServer"),
        entry(3, OWN, 21, 1.0, xywh(0, 0, 1512, 981), "Companions", "companions"),
        // The Dock, as big as its monitor, and a part of it.
        system(4, 20, SCREEN, "Dock"),
        system(5, 20, xywh(500, 900, 512, 82), "Dock"),
        system(6, 20, xywh(1200, 40, 200, 200), "SystemUIServer"),
        // In front of the windows for good.
        app(7, 20, 1.0, player),
        app(8, 8, 1.0, dialog),
        app(9, 3, 0.6, palette),
        // The same, but nobody sees it; or it is ours.
        app(10, 3, 0.0, xywh(100, 100, 300, 300)),
        entry(11, OWN, 3, 1.0, xywh(100, 100, 300, 300), "Companions", "companions"),
        // The windows, and what lies under them.
        app(12, 0, 1.0, xywh(250, 80, 520, 500)),
        app(13, -1, 1.0, xywh(250, 80, 520, 500)),
    ];
    assert_eq!(over(&listed, &monitors, OWN), [player, dialog, palette]);

    // Another program's overlay: over a whole monitor or all of them, from the menu bar down, and a row or two short.
    for overlay in [SCREEN, below, xywh(0, 0, 1512, 980), xywh(0, 33, 1512, 947), xywh(1512, 0, 1920, 1080), xywh(1512, 0, 1920, 1079), xywh(0, -100, 3432, 1300)] {
        listed[8].bounds = overlay;
        assert_eq!(over(&listed, &monitors, OWN), [player, dialog], "{overlay:?}");
    }
    // One that leaves out more than that is a big window.
    for big in [xywh(0, 33, 1512, 900), xywh(2, 33, 1510, 949), xywh(1512, 0, 1920, 1000)] {
        listed[8].bounds = big;
        assert_eq!(over(&listed, &monitors, OWN), [player, dialog, big]);
    }
}

/// For one who wants to know what the system does with the Spaces.
fn watching() -> Held {
    let mut held = Held::default();
    held.watch(true);
    held
}

#[test]
fn nobody_looks_what_the_spaces_do_unless_somebody_wants_to_know() {
    let aside = [&[entry(900, 530, 18, 1.0, SCREEN, "Dock", "Dock")][..], &pictures_of(SCREEN, -300, true)].concat();
    let mut held = Held::default();
    let mut look = |on: Option<bool>| {
        if let Some(on) = on {
            held.watch(on);
        }
        let s = build(&[built_in(BELOW_MENU_BAR)], &aside, &auto_hide(), Some(NOTES), &mut held);
        (!s.overview.is_empty(), !s.sliding.is_empty())
    };
    assert_eq!([look(None), look(Some(true)), look(None), look(Some(false)), look(None)], [(false, false), (true, true), (true, true), (false, false), (false, false)]);
}

#[test]
fn a_window_below_a_notch_without_a_menu_bar_is_over_the_whole_display() {
    // (The menu bar hides itself: the work area begins at the very top.)
    let listed = [&[entry(900, 530, 18, 1.0, xywh(0, 32, 1512, 950), "Dock", "Dock")][..], &desktop_space()[..]].concat();
    assert_eq!(build(&[built_in(SCREEN)], &listed, &auto_hide(), Some(NOTES), &mut watching()).overview, ["display:1"]);
}

#[test]
fn windows_are_put_aside_on_the_displays_that_the_systems_own_window_lies_over() {
    let second = xywh(1512, 0, 1920, 1080);
    let displays = [built_in(BELOW_MENU_BAR), Display { id: 2, main: false, bounds: second, work: second, scale: 1.0, notch: None }];
    let aside = |extra: &[(&str, i32, Rect)]| {
        let extra: Vec<Listed> = extra.iter().zip(900..).map(|(&(exe, layer, bounds), id)| entry(id, 530, layer, 1.0, bounds, exe, exe)).collect();
        let listed = [&extra[..], &desktop_space()[..]].concat();
        build(&displays, &listed, &auto_hide(), Some(NOTES), &mut watching()).overview
    };
    assert!(aside(&[]).is_empty());
    // macOS 26, then 27: Mission Control or one app's windows, and the desktop.
    for (exe, layer) in [("Dock", 18), ("WindowManager", 19), ("WindowManager", 18)] {
        assert_eq!(aside(&[(exe, layer, SCREEN)]), ["display:1"], "{exe} at {layer}");
        assert_eq!(aside(&[(exe, layer, second)]), ["display:2"], "{exe} at {layer}");
        assert_eq!(aside(&[(exe, layer, second), (exe, layer, SCREEN)]), ["display:1", "display:2"], "{exe} at {layer}");
        assert_eq!(aside(&[(exe, layer, xywh(-10, -10, 1532, 1002))]), ["display:1"], "one that is larger");
        // It can begin below the menu bar, or below the notch where there is none.
        assert_eq!(aside(&[(exe, layer, BELOW_MENU_BAR)]), ["display:1"], "{exe} at {layer}, below the menu bar");
        for part in [xywh(0, 0, 1512, 226), xywh(0, 60, 1512, 922), xywh(0, 33, 1512, 900), xywh(40, 33, 1472, 949)] {
            assert!(aside(&[(exe, layer, part)]).is_empty(), "a part of the display: {part:?}");
        }
    }
    // The screen saver and the lock screen: over each display, or over everything.
    for (layer, bounds, on) in [(2004, SCREEN, &["display:1"][..]), (2004, second, &["display:2"]), (2001, xywh(-15000, -15000, 30000, 30000), &["display:1", "display:2"])] {
        assert_eq!(aside(&[("loginwindow", layer, bounds)]), on, "at {layer}");
    }
    // A question of the same process, and one of its windows that nobody sees yet.
    assert!(aside(&[("loginwindow", 2004, xywh(500, 300, 420, 200)), ("loginwindow", 8, SCREEN)]).is_empty());
    let unseen = [&[entry(900, 90, 2001, 0.0, xywh(-15000, -15000, 30000, 30000), "loginwindow", "loginwindow")][..], &desktop_space()[..]].concat();
    assert!(build(&displays, &unseen, &auto_hide(), Some(NOTES), &mut watching()).overview.is_empty());
    // The Dock itself; what is there only while the windows move; the desktop's icons, hidden; and another program's.
    for (exe, layer) in [("Dock", 20), ("WindowManager", 1500), ("WindowManager", ICONS_LAYER), ("Notes", 18), ("Notes", 19)] {
        assert!(aside(&[(exe, layer, SCREEN)]).is_empty(), "{exe} at {layer}");
    }
}

/// The desktop's own windows on a display: how far they are from their place (a Space that goes or comes), and whether the icons are among them.
fn pictures_of(display: Rect, far: i32, icons: bool) -> Vec<Listed> {
    let at = Rect { left: display.left + far, right: display.right + far, ..display };
    let all = [("Finder", ICONS_LAYER), ("Dock", ICONS_LAYER - 21), ("Wallpaper", PICTURES_LAYER)];
    all.iter().zip(900..).filter(|((exe, _), _)| icons || *exe != "Finder").map(|(&(exe, layer), id)| entry(id, 530, layer, 1.0, at, exe, exe)).collect()
}

#[test]
fn a_space_slides_while_the_desktops_own_windows_lie_beside_the_display() {
    let second = xywh(1512, 0, 1512, 982);
    let displays = [built_in(BELOW_MENU_BAR), Display { id: 2, main: false, bounds: second, work: second, scale: 1.0, notch: None }];
    let slides = |displays: &[Display], extra: &[(&str, i32, Rect)]| {
        let extra: Vec<Listed> = extra.iter().zip(900..).map(|(&(exe, layer, bounds), id)| entry(id, 530, layer, 1.0, bounds, exe, exe)).collect();
        let listed = [&extra[..], &desktop_space()[..]].concat();
        build(displays, &listed, &auto_hide(), Some(NOTES), &mut watching()).sliding
    };
    let (one, picture) = (&displays[..1], ICONS_LAYER - 21);
    // The desktop goes to the left, or comes from there; of the other Space the picture is there on the right.
    for far in [-1, -462, -1083, 5, 626, 1576] {
        for (exe, layer) in [("Finder", ICONS_LAYER), ("Dock", picture), ("WindowManager", picture), ("Wallpaper", PICTURES_LAYER)] {
            assert_eq!(slides(one, &[(exe, layer, xywh(far, 0, 1512, 982))]), ["display:1"], "{exe} at {far}");
        }
    }
    let still = [("Finder", ICONS_LAYER, SCREEN), ("Dock", picture, SCREEN)];
    assert!(slides(one, &[]).is_empty() && slides(one, &still).is_empty());
    // Those of a second display of the same size are where that one is.
    assert!(slides(&displays, &[("Finder", ICONS_LAYER, second), still[0], ("Dock", picture, second), still[1]]).is_empty());
    // Windows of apps, wherever they go, a widget, something smaller on the desktop, and what lies behind it.
    for (exe, layer, bounds) in [("Notes", 0, xywh(-462, 0, 1512, 982)), ("Notes", 3, xywh(-462, 0, 1512, 982)), ("NotificationCenter", WIDGETS_LAYER, xywh(20, 60, 180, 180)),
        ("Finder", ICONS_LAYER, xywh(-462, 0, 800, 982)), ("Finder", ICONS_LAYER, xywh(0, 982, 1512, 982)), ("WindowServer", PICTURES_LAYER - 1, xywh(-462, 0, 1512, 982))] {
        assert!(slides(one, &[(exe, layer, bounds), still[0]]).is_empty(), "{exe} at {layer}");
    }
}

#[test]
fn only_the_display_whose_spaces_slide_is_told_also_beside_one_just_like_it() {
    // On the right of the first one, just as large and as high up; on its left, smaller; and further down.
    let (alike, smaller, lower) = (xywh(1512, 0, 1512, 982), xywh(-1280, 0, 1280, 800), xywh(1512, 100, 1512, 982));
    for (other, id) in [(alike, 2), (smaller, 3), (lower, 4)] {
        let displays = [built_in(BELOW_MENU_BAR), Display { id, main: false, bounds: other, work: other, scale: 1.0, notch: None }];
        for (slides, rests, name) in [(SCREEN, other, "display:1".to_string()), (other, SCREEN, format!("display:{id}"))] {
            // To full screen and back: a Space is as wide as its display and a gap. The other display shows its desktop, or an app in full screen.
            let wide = slides.width() + 64;
            for (coming, icons) in [(true, true), (true, false), (false, true), (false, false)] {
                let held = &mut watching();
                let mut look = |gone: i32| {
                    // What goes, and what comes: at last that is in its place while the other is still beside it.
                    let (desktop, full) = if coming { (gone - wide, gone) } else { (-gone, wide - gone) };
                    let listed = [pictures_of(slides, desktop, true), pictures_of(slides, full, false), pictures_of(rests, 0, icons), desktop_space()].concat();
                    build(&displays, &listed, &auto_hide(), Some(NOTES), held).sliding
                };
                for gone in [5, 40, 462, 1000, wide - 30, wide] {
                    assert_eq!(look(gone), [name.as_str()], "{other:?}, {name}, {gone} of {wide}, coming: {coming}");
                }
                let after = [pictures_of(SCREEN, 0, true), pictures_of(other, 0, true), desktop_space()].concat();
                assert!(build(&displays, &after, &auto_hide(), Some(NOTES), held).sliding.is_empty());
            }
        }
        // Both at once.
        let both = [pictures_of(SCREEN, -300, true), pictures_of(other, -300, true)].concat();
        assert_eq!(build(&displays, &both, &auto_hide(), Some(NOTES), &mut watching()).sliding, ["display:1".to_string(), format!("display:{id}")]);
    }
}

#[test]
fn a_look_without_a_single_window_says_nothing_of_windows_put_aside() {
    let mut held = watching();
    let mut look = |listed: &[Listed]| build(&[built_in(BELOW_MENU_BAR)], listed, &auto_hide(), Some(NOTES), &mut held).overview;
    let with = [&[entry(900, 530, 18, 1.0, SCREEN, "Dock", "Dock")][..], &desktop_space()[..]].concat();
    assert!(look(&[]).is_empty());
    assert_eq!(look(&with), ["display:1"]);
    assert_eq!(look(&[]), ["display:1"]);
    assert!(look(&desktop_space()).is_empty());
    assert!(look(&[]).is_empty());
    // And nothing of Spaces that slide.
    let mut slides = |listed: &[Listed]| build(&[built_in(BELOW_MENU_BAR)], listed, &auto_hide(), Some(NOTES), &mut held).sliding;
    let with = [&[entry(900, 530, ICONS_LAYER, 1.0, xywh(-300, 0, 1512, 982), "Finder", "Finder")][..], &desktop_space()[..]].concat();
    assert!(slides(&[]).is_empty());
    assert_eq!([slides(&with), slides(&[])], [["display:1"], ["display:1"]]);
    assert!(slides(&desktop_space()).is_empty() && slides(&[]).is_empty());
}

#[test]
fn our_own_windows_on_the_screen_are_told_by_their_process() {
    let listed = [
        entry(3, OWN, 21, 1.0, SCREEN, "Companions", "companions"),
        entry(401, NOTES, 0, 1.0, xywh(250, 80, 520, 500), "Notes", "Notes"),
        entry(7, OWN, 0, 1.0, xywh(100, 100, 300, 300), "Companions", "companions"),
    ];
    assert_eq!(own(&listed, OWN), [3, 7]);
    assert!(own(&desktop_space(), OWN).is_empty());
}

use super::f11::{monitor_of, stuck, wrong, Sight};
use super::shell::{full_screen, in_front, whose, Focus, FullScreen, Notification, Whose};
use super::{AppWindow, Edge, Monitor, Rect, Taskbar};
use std::sync::mpsc;
use std::time::{Duration, Instant};

struct Draw(u64);

impl Draw {
    fn below(&mut self, n: u32) -> u32 {
        self.0 = self.0.wrapping_mul(6364136223846793005).wrapping_add(1);
        (self.0 >> 32) as u32 % n
    }

    fn edge(&mut self) -> Edge {
        [Edge::Left, Edge::Top, Edge::Right, Edge::Bottom][self.below(4) as usize]
    }
}

fn rect(left: i32, top: i32, right: i32, bottom: i32) -> Rect {
    Rect { left, top, right, bottom }
}

fn app(id: u64, z: u32, bounds: Rect) -> AppWindow {
    AppWindow {
        id,
        pid: id as u32 + 1000,
        owner: format!("app{id}.exe"),
        class: "Chrome_WidgetWin_1".into(),
        bounds,
        z,
        in_parts: None,
    }
}

#[test]
fn desktop_and_taskbars_are_no_place_for_app_spots() {
    for class in ["Progman", "WorkerW"] {
        assert_eq!(whose(class), Whose::Desktop, "{class}");
    }
    for class in ["Shell_TrayWnd", "Shell_SecondaryTrayWnd"] {
        assert_eq!(whose(class), Whose::Taskbar, "{class}");
    }
}

#[test]
fn task_switchers_and_flyouts_are_shell_popups() {
    let mut mismatches = Vec::new();
    for class in [
        "MultitaskingViewFrame",
        "TaskSwitcherWnd",
        "Windows.UI.Core.CoreWindow",
        "XamlExplorerHostIslandWindow",
        "NotifyIconOverflowWindow",
        "TopLevelWindowForOverflowXamlIsland",
        "TaskListThumbnailWnd",
        "NativeHWNDHost",
        "#32768",
    ] {
        let kind = whose(class);
        if kind != Whose::PopUp {
            mismatches.push((class, kind));
        }
    }
    assert!(mismatches.is_empty(), "expected shell popups, got {mismatches:?}");
}

#[test]
fn file_explorer_browsers_and_other_apps_keep_their_windows() {
    for class in ["CabinetWClass", "Chrome_WidgetWin_1", "MozillaWindowClass", "ApplicationFrameWindow", "#32770"] {
        assert_eq!(whose(class), Whose::App, "{class}");
    }
    let mut draw = Draw(100);
    for _ in 0..400 {
        let name = ["WorkerW", "Shell_TrayWnd", "TaskListThumbnailWnd"][draw.below(3) as usize];
        let class = format!("{name}Editor{}", draw.below(10000));
        assert_eq!(whose(&class), Whose::App, "{class}");
    }
}

#[test]
fn a_browser_bubble_and_then_alt_tab_leave_the_page_in_front_until_the_switch() {
    let player = app(10, 4, rect(10, 10, 310, 210));
    let browser = app(20, 3, rect(50, 50, 950, 650));
    let editor = app(30, 2, rect(100, 100, 800, 600));
    let windows = [player, browser, editor];
    let front = |before, focus, owner, class| {
        in_front(&windows, &[true, false, false], before, focus, owner, whose(class))
    };
    assert_eq!(front(30, 40, 20, "Chrome_WidgetWin_2"), Some(20));
    assert_eq!(front(20, 50, 0, "MultitaskingViewFrame"), Some(20));
    assert_eq!(front(20, 0, 0, ""), Some(20));
    assert_eq!(front(20, 30, 0, "Editor"), Some(30));
    assert_eq!(front(30, 60, 0, "Shell_TrayWnd"), Some(30));
    assert_eq!(front(30, 10, 0, "Player"), Some(10));
    assert_eq!(front(10, 60, 0, "Shell_TrayWnd"), Some(10));
}

#[test]
fn closing_the_last_window_leaves_no_window_in_front() {
    assert_eq!(in_front(&[], &[], 10, 20, 0, Whose::Taskbar), None);
    assert_eq!(in_front(&[], &[], 10, 0, 0, Whose::App), None);
}

#[test]
fn shell_focus_preserves_the_last_app_even_among_windows_kept_on_top() {
    let mut draw = Draw(200);
    for case in 0..400 {
        let count = 2 + draw.below(10);
        let pinned = draw.below(count + 1);
        let base = 100 + u64::from(draw.below(10000));
        let windows: Vec<_> = (0..count)
            .map(|i| app(base + u64::from(i), count - i, rect(10, 20, 610, 420)))
            .collect();
        let on_top: Vec<_> = (0..count).map(|i| i < pinned).collect();
        let last = draw.below(count);
        let before = windows[last as usize].id;
        let other = windows[((last + 1 + draw.below(count - 1)) % count) as usize].id;
        let front = |previous, focus, owner, kind| in_front(&windows, &on_top, previous, focus, owner, kind);
        let fallback = windows.get(pinned as usize).map(|w| w.id);
        assert_eq!(front(before, 0, 0, Whose::App), Some(before), "{case}");
        assert_eq!(front(before, other, 0, Whose::App), Some(other), "{case}");
        assert_eq!(front(before, 60, other, Whose::App), Some(other), "{case}");
        assert_eq!(front(before, other, before, Whose::App), Some(other), "{case}");
        // Clicking the desktop itself takes focus away from the app.
        for previous in [before, 0, 90] {
            assert_eq!(front(previous, 50, 0, Whose::Desktop), None, "{case} {previous}");
        }
        for kind in [Whose::Taskbar, Whose::PopUp] {
            assert_eq!(front(before, 50, 0, kind), Some(before), "{case} {kind:?}");
            for missing in [0, 90] {
                assert_eq!(front(missing, 50, 0, kind), fallback, "{case} {kind:?} {missing}");
            }
        }
    }
}

fn focused(m: &Monitor, bounds: Rect, captioned: bool, state: Notification) -> bool {
    let focus = Focus { window: 1, pid: 1001, monitor: &m.id, bounds, captioned };
    full_screen(m, state, Some(&focus), &[], &[], &[]) != FullScreen::No
}

fn behind(m: &Monitor, windows: &[AppWindow], captions: &[bool], bars: &[Taskbar]) -> bool {
    full_screen(m, Notification::Other, None, windows, captions, bars) != FullScreen::No
}

fn monitor(id: &str, bounds: Rect, scale: f64) -> Monitor {
    Monitor {
        id: id.into(),
        primary: id == "main",
        bounds,
        work: bounds,
        scale,
        dpr: scale,
        cutouts: vec![],
    }
}

// The display reports rounded edges. The app rounds the size and anchors it at one end.
fn scaled_screen(draw: &mut Draw) -> (Monitor, Rect) {
    let scale: f64 = [1.25, 1.5, 1.75][draw.below(3) as usize];
    let px = |n: i32| (f64::from(n) * scale).round() as i32;
    let x = 1000 + draw.below(1000) as i32;
    let y = draw.below(1200) as i32 - 600;
    let width = 900 + draw.below(1200) as i32;
    let height = 600 + draw.below(800) as i32;
    let bounds = rect(px(x), px(y), px(x + width), px(y + height));
    let left = if draw.below(2) == 0 { bounds.left } else { bounds.right - px(width) };
    let top = if draw.below(2) == 0 { bounds.top } else { bounds.bottom - px(height) };
    (monitor("second", bounds, scale), rect(left, top, left + px(width), top + px(height)))
}

fn taskbar(screen: &mut Monitor, edge: Edge, z: u32, auto_hide: bool) -> Taskbar {
    let mut bounds = screen.bounds;
    let size = (screen.scale * 40.0) as i32;
    let visible = if auto_hide { 1 } else { size };
    screen.work = screen.bounds;
    match edge {
        Edge::Left => {
            bounds.right = bounds.left + visible;
            bounds.left = bounds.right - size;
            if !auto_hide { screen.work.left = bounds.right; }
        }
        Edge::Right => {
            bounds.left = bounds.right - visible;
            bounds.right = bounds.left + size;
            if !auto_hide { screen.work.right = bounds.left; }
        }
        Edge::Top => {
            bounds.bottom = bounds.top + visible;
            bounds.top = bounds.bottom - size;
            if !auto_hide { screen.work.top = bounds.bottom; }
        }
        Edge::Bottom => {
            bounds.top = bounds.bottom - visible;
            bounds.bottom = bounds.top + size;
            if !auto_hide { screen.work.bottom = bounds.top; }
        }
    }
    Taskbar { id: 100, monitor: screen.id.clone(), bounds, edge, auto_hide, z, slide: None }
}

#[test]
fn a_video_on_a_monitor_without_a_taskbar_survives_focus_on_the_other_monitor() {
    let mut main = monitor("main", rect(0, 0, 1920, 1080), 1.0);
    let side = monitor("second", rect(-1600, -200, 0, 700), 1.25);
    let bars = [taskbar(&mut main, Edge::Bottom, 4, false)];
    let windows = [app(10, 3, main.work), app(20, 2, side.bounds)];
    assert!(behind(&side, &windows, &[true, false], &bars));
    assert!(!behind(&main, &windows, &[true, false], &bars));
    assert!(!behind(&side, &windows[..1], &[true], &bars));
    assert!(!behind(&side, &windows, &[true, true], &bars));
}

#[test]
fn the_other_monitors_taskbar_cannot_end_a_video_behind_alt_tab() {
    let mut draw = Draw(250);
    for _ in 0..400 {
        let (side, _) = scaled_screen(&mut draw);
        let mut main = monitor("main", rect(0, 0, side.bounds.left, 1080), 1.0);
        let bars = [taskbar(&mut main, draw.edge(), 5, draw.below(2) == 0)];
        let b = side.bounds;
        let width = 150 + draw.below(300) as i32;
        let player = app(10, 4, rect(b.left, b.top, b.left + width, b.top + 200));
        let windows = [player, app(20, 3, main.work), app(30, 2, b)];
        let pinned = [true, false, false];
        let captions = [false, true, false];
        assert_eq!(in_front(&windows, &pinned, 20, 50, 0, Whose::PopUp), Some(20));
        assert!(behind(&side, &windows, &captions, &bars), "{side:?} {bars:?}");
        assert!(!behind(&main, &windows, &captions, &bars), "{main:?} {bars:?}");
    }
}

#[test]
fn a_small_player_over_a_game_does_not_end_full_screen_but_a_maximized_app_does() {
    let screen = monitor("main", rect(0, 0, 1600, 900), 1.0);
    let game = app(10, 1, screen.bounds);
    let player = app(20, 3, rect(1200, 600, 1580, 880));
    let browser = app(30, 2, screen.bounds);
    let mut windows = vec![player, game];
    assert!(behind(&screen, &windows, &[false, false], &[]));
    windows.insert(1, browser);
    assert!(!behind(&screen, &windows, &[false, true, false], &[]));
}

#[test]
fn a_title_bar_needs_explicit_confirmation_and_even_then_the_window_must_fill_the_screen() {
    let mut draw = Draw(300);
    for _ in 0..400 {
        let (screen, _) = scaled_screen(&mut draw);
        let b = screen.bounds;
        assert!(focused(&screen, b, false, Notification::Other));
        assert!(focused(&screen, b, true, Notification::Busy));
        assert!(!focused(&screen, b, true, Notification::Other));
        let gap = 30 + draw.below(100) as i32;
        for w in [
            Rect { left: b.left + gap, right: b.right + gap, ..b },
            Rect { right: b.right - gap, ..b },
            Rect { top: b.top + gap, ..b },
            Rect { bottom: b.bottom - gap, top: b.top - gap, ..b },
        ] {
            for captioned in [true, false] {
                assert!(!focused(&screen, w, captioned, Notification::Busy), "{b:?} {w:?} {captioned}");
                assert!(!behind(&screen, &[app(10, 1, w)], &[captioned], &[]), "{b:?} {w:?}");
            }
        }
    }
}

#[test]
fn rounding_at_fractional_scales_keeps_borderless_video_full_screen() {
    let mut draw = Draw(400);
    for _ in 0..400 {
        let (screen, video) = scaled_screen(&mut draw);
        assert!(focused(&screen, video, false, Notification::Other), "{screen:?} {video:?}");
        assert!(behind(&screen, &[app(10, 1, video)], &[false], &[]), "{screen:?} {video:?}");
    }
}

#[test]
fn a_borderless_game_can_extend_a_few_points_past_the_monitor() {
    let mut draw = Draw(450);
    for _ in 0..400 {
        let (screen, _) = scaled_screen(&mut draw);
        let b = screen.bounds;
        let margin = ((1 + draw.below(5)) as f64 * screen.scale).round() as i32;
        let game = rect(b.left - margin, b.top - margin, b.right + margin, b.bottom + margin);
        assert!(focused(&screen, game, false, Notification::Other), "{screen:?} {game:?}");
        assert!(behind(&screen, &[app(10, 1, game)], &[false], &[]), "{screen:?} {game:?}");
    }
}

#[test]
fn a_maximized_window_keeps_its_title_bar_with_a_visible_hidden_or_absent_taskbar() {
    let mut draw = Draw(500);
    for _ in 0..400 {
        let (mut screen, rounded) = scaled_screen(&mut draw);
        let edge = draw.edge();
        let margin = ((1 + draw.below(8)) as f64 * screen.scale).round() as i32;
        let check = |m: &Monitor, r: Rect, bars: &[Taskbar]| {
            let larger = rect(r.left - margin, r.top - margin, r.right + margin, r.bottom + margin);
            for w in [r, larger] {
                assert!(!focused(m, w, true, Notification::Other), "{m:?} {w:?}");
                assert!(!behind(m, &[app(10, 2, w)], &[true], bars), "{m:?} {w:?}");
            }
        };
        check(&screen, rounded, &[]);
        let bar = taskbar(&mut screen, edge, 3, false);
        check(&screen, screen.work, &[bar]);
        let bar = taskbar(&mut screen, edge, 3, true);
        check(&screen, rounded, &[bar]);
    }
}

#[test]
fn a_small_window_can_cover_a_video_but_half_a_screen_or_a_taskbar_in_front_cannot() {
    let mut draw = Draw(600);
    for _ in 0..400 {
        let (mut screen, _) = scaled_screen(&mut draw);
        let b = screen.bounds;
        let mut bar = taskbar(&mut screen, draw.edge(), 1, false);
        let video = app(10, 2, b);
        let half = (b.right - b.left + 1) / 2;
        let mut cover = app(20, 4, Rect { right: b.left + half - 1, ..b });
        let full = |w: &AppWindow, bar: &Taskbar| {
            behind(&screen, &[w.clone(), video.clone()], &[true, false], std::slice::from_ref(bar))
        };
        assert!(full(&cover, &bar), "{screen:?} {cover:?}");
        cover.bounds.right += 1;
        assert!(!full(&cover, &bar), "{screen:?} {cover:?}");
        // Most of a large window can be on the next display.
        cover.bounds.left = b.left - 1000;
        cover.bounds.right = b.left + 100;
        assert!(full(&cover, &bar), "{screen:?} {cover:?}");
        bar.z = 3;
        assert!(!full(&cover, &bar), "{screen:?} {bar:?}");
    }
}

#[test]
fn a_browser_belongs_to_the_screen_showing_more_of_it_even_when_its_center_is_elsewhere() {
    let screens = [
        monitor("main", rect(0, 0, 1600, 900), 1.0),
        monitor("side", rect(-1200, -600, 0, 600), 1.5),
    ];
    // The center is on main. The side shows 500 x 1000 pixels and main shows 700 x 600.
    let browser = rect(-500, -400, 700, 600);
    assert_eq!(monitor_of(&browser, &screens).as_deref(), Some("side"));
    assert_eq!(monitor_of(&browser, &[]), None);
    assert_eq!(monitor_of(&rect(1600, 0, 1900, 500), &screens), None);
}

#[test]
fn display_order_scale_and_taskbar_do_not_change_which_screen_has_more_of_a_window() {
    let mut draw = Draw(700);
    for _ in 0..400 {
        let shift = draw.below(800) as i32;
        let mut left = 100 + draw.below(800) as i32;
        let right = 100 + draw.below(800) as i32;
        let on_right = right * (1000 - shift);
        if left * 1000 == on_right {
            left += 1;
        }
        let expected = if left * 1000 > on_right { "side" } else { "main" };
        let stacked = draw.below(2) == 0;
        let place = |r: Rect| if stacked { rect(r.top, r.left, r.bottom, r.right) } else { r };
        let mut screens = [
            monitor("side", place(rect(-1600, 0, 0, 1000)), 1.75),
            monitor("main", place(rect(0, shift, 1600, shift + 1000)), 1.25),
        ];
        let window = place(rect(-left, 0, right, 1000));
        taskbar(&mut screens[0], if stacked { Edge::Bottom } else { Edge::Right }, 2, false);
        for _ in 0..2 {
            assert_eq!(monitor_of(&window, &screens).as_deref(), Some(expected), "{window:?} {screens:?}");
            screens.reverse();
        }
    }
}

#[test]
fn f11_hides_the_bars_only_while_the_browsers_own_screen_is_full() {
    let browser = Sight { own: Some("side".into()), bars: 10, page: 20, ..Sight::default() };
    let full = Sight { bars: 0, full: vec!["side".into()], ..browser.clone() };
    assert_eq!(wrong(&browser, false), None);
    assert!(wrong(&browser, true).is_some());
    assert_eq!(wrong(&full, true), None);
    assert!(wrong(&full, false).is_some());
    assert_eq!(wrong(&browser, false), None);
}

#[test]
fn each_missing_or_extra_part_of_the_browser_picture_is_reported() {
    let mut draw = Draw(800);
    for _ in 0..400 {
        let own = format!("display{}", draw.below(1000));
        let other = format!("{own}0");
        let ordinary = Sight {
            full: vec![],
            own: Some(own.clone()),
            bars: 1 + draw.below(100) as usize,
            page: 1 + draw.below(300) as usize,
            maximized: false,
        };
        let video = Sight { full: vec![own.clone()], bars: 0, ..ordinary.clone() };
        assert_eq!(wrong(&ordinary, false), None);
        assert_eq!(wrong(&video, true), None);
        for bad in [
            Sight { bars: 0, ..ordinary.clone() },
            Sight { page: 0, ..ordinary.clone() },
            Sight { full: vec![other.clone()], ..ordinary.clone() },
            Sight { full: vec![own.clone()], ..ordinary.clone() },
        ] {
            assert!(matches!(wrong(&bad, false), Some(reason) if !reason.trim().is_empty()), "{bad:?}");
        }
        for bad in [
            Sight { bars: ordinary.bars, ..video.clone() },
            Sight { page: 0, ..video.clone() },
            Sight { own: None, ..video.clone() },
            Sight { full: vec![], ..video.clone() },
            Sight { full: vec![other.clone()], ..video.clone() },
            Sight { full: vec![own.clone(), other.clone()], ..video.clone() },
            Sight { full: vec![other, own], ..video },
        ] {
            assert!(matches!(wrong(&bad, true), Some(reason) if !reason.trim().is_empty()), "{bad:?}");
        }
    }
}

#[test]
fn each_new_step_gets_the_whole_timeout() {
    let limit = Duration::from_millis(500);
    let (send, steps) = mpsc::sync_channel(0);
    let watcher = std::thread::spawn(move || {
        let stalled = stuck(&steps, limit);
        (stalled, Instant::now())
    });
    // The first send returns only once the watcher has heard about the step.
    send.send("maximize".into()).unwrap();
    std::thread::sleep(Duration::from_millis(40));
    let start = Instant::now();
    send.send("enter full screen".into()).unwrap();
    let (stalled, reported) = watcher.join().unwrap();
    assert_eq!(stalled.as_deref(), Some("enter full screen"));
    assert!(reported.duration_since(start) >= limit);
    drop(send);
}

#[test]
fn only_the_last_unfinished_step_can_time_out_and_completion_clears_it() {
    let mut draw = Draw(900);
    for case in 0..400 {
        let (send, steps) = mpsc::channel();
        let (done, completed) = mpsc::channel();
        let count = 1 + draw.below(20);
        for i in 1..=count {
            let step = format!("browser {case} step {i}");
            send.send(step.clone()).unwrap();
            done.send(step).unwrap();
        }
        drop(done);
        // All progress is already queued. Only the open channel can go quiet.
        assert_eq!(stuck(&completed, Duration::ZERO), None, "{case}");
        assert_eq!(stuck(&steps, Duration::ZERO), Some(format!("browser {case} step {count}")));
        drop(send);
    }
}

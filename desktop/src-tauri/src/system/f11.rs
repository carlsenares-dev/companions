//! For the tests: what is to be seen of a browser's window as it opens, maximized, in full screen (F11) and out of it again, and
//! how a step that never ends is noticed. `windows_apps/live.rs` does that with the browsers of a Windows computer.

use std::sync::mpsc::{Receiver, RecvTimeoutError};
use std::time::Duration;

use super::{Monitor, Rect};

/// The monitors in full screen, the one the window is on, how many places companions choose, and the window's native maximize state.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Sight {
    pub full: Vec<String>,
    pub own: Option<String>,
    pub bars: usize,
    pub page: usize,
    pub maximized: bool,
}

/// The monitor most of the window is on.
pub fn monitor_of(window: &Rect, monitors: &[Monitor]) -> Option<String> {
    let part = |m: &Monitor| m.bounds.intersect(window).map(|r| r.width() as i64 * r.height() as i64);
    monitors.iter().filter_map(|m| Some((part(m)?, m))).max_by_key(|(part, _)| *part).map(|(_, m)| m.id.clone())
}

/// What is wrong with that, or nothing. `full`: it is in full screen, so its monitor is and no other, its page has places and its bars,
/// which nobody sees, have none. Else no monitor is, and both have some.
pub fn wrong(sight: &Sight, full: bool) -> Option<String> {
    let Some(own) = &sight.own else { return Some("its window is on no monitor".into()) };
    if full && sight.full != [own.clone()] {
        return Some(format!("in full screen: {:?}, not just its own monitor {own:?}", sight.full));
    }
    if !full && !sight.full.is_empty() {
        return Some(format!("in full screen: {:?}, though it is not", sight.full));
    }
    match (sight.bars, sight.page) {
        (_, 0) => Some("no places in its page".into()),
        (0, _) if !full => Some("no places on its bars".into()),
        (1.., _) if full => Some(format!("{} places on its bars, which nobody sees", sight.bars)),
        _ => None,
    }
}

pub fn wrong_maximize(sight: &Sight, wanted: bool) -> Option<&'static str> {
    (wanted != sight.maximized).then_some(if sight.maximized { "Windows says its window is still maximized" } else { "Windows says its window is not maximized" })
}

/// Hears of each step as it begins. The one after which nothing more came for `limit`, or nothing once nobody is left who tells.
pub fn stuck(steps: &Receiver<String>, limit: Duration) -> Option<String> {
    let mut now = String::from("before the first step");
    loop {
        match steps.recv_timeout(limit) {
            Ok(next) => now = next,
            Err(RecvTimeoutError::Timeout) => return Some(now),
            Err(RecvTimeoutError::Disconnected) => return None,
        }
    }
}

#[cfg(test)]
mod tests {
    use std::sync::mpsc;

    use super::*;

    fn sight(full: &[&str], bars: usize, page: usize) -> Sight {
        Sight { full: full.iter().map(|id| id.to_string()).collect(), own: Some("left".into()), bars, page, maximized: false }
    }

    #[test]
    fn a_browsers_places_and_its_monitor_in_full_screen_are_as_they_should_be() {
        assert_eq!(wrong(&sight(&[], 1, 1), false), None);
        assert_eq!(wrong(&sight(&["left"], 0, 1), true), None);
        let is = |seen: &Sight, full, what: &str| assert!(wrong(seen, full).is_some_and(|why| why.contains(what)), "{seen:?}: {:?}", wrong(seen, full));
        // Full screen that nobody notices, or notices on another monitor, or on that one too, or that never ends.
        is(&sight(&[], 0, 1), true, "not just its own monitor");
        is(&sight(&["right"], 0, 1), true, "not just its own monitor");
        is(&sight(&["left", "right"], 0, 1), true, "not just its own monitor");
        is(&sight(&["left"], 1, 1), false, "though it is not");
        // Places that are missing, and those of bars that are gone.
        is(&sight(&[], 0, 1), false, "no places on its bars");
        is(&sight(&[], 1, 0), false, "no places in its page");
        is(&sight(&["left"], 0, 0), true, "no places in its page");
        is(&sight(&["left"], 1, 1), true, "which nobody sees");
        is(&Sight { own: None, ..sight(&[], 1, 1) }, false, "on no monitor");
    }

    #[test]
    fn a_maximize_that_does_nothing_fails_even_with_places() {
        let ordinary = sight(&[], 1, 1);
        assert_eq!(wrong(&ordinary, false), None);
        assert_eq!(wrong_maximize(&ordinary, false), None);
        assert_eq!(wrong_maximize(&ordinary, true), Some("Windows says its window is not maximized"));
        let maximized = Sight { maximized: true, ..ordinary };
        assert_eq!(wrong_maximize(&maximized, true), None);
        assert_eq!(wrong_maximize(&maximized, false), Some("Windows says its window is still maximized"));
    }

    #[test]
    fn a_window_is_on_the_monitor_that_has_most_of_it() {
        let monitor = |id: &str, bounds| Monitor { id: id.into(), primary: false, bounds, work: bounds, scale: 1.0, dpr: 1.0, cutouts: Vec::new() };
        let monitors = [monitor("left", Rect::new(-1920, 0, 0, 1080)), monitor("main", Rect::new(0, 0, 1920, 1080))];
        // (In full screen, or maximized, it can reach over the edge a little.)
        assert_eq!(monitor_of(&Rect::new(-1928, -8, 8, 1040), &monitors).as_deref(), Some("left"));
        assert_eq!(monitor_of(&Rect::new(20, 20, 900, 700), &monitors).as_deref(), Some("main"));
        assert_eq!(monitor_of(&Rect::default(), &monitors), None);
    }

    #[test]
    fn a_step_that_never_ends_is_named() {
        let limit = Duration::from_millis(100);
        let (tell, steps) = mpsc::channel();
        for step in ["maximized", "closing"] {
            tell.send(step.to_string()).unwrap();
        }
        // (Whoever would tell of the next one waits for something, and is still there.)
        assert_eq!(stuck(&steps, limit).as_deref(), Some("closing"));
        drop(tell);
        assert_eq!(stuck(&steps, limit), None);
    }
}

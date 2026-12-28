//! How often a page whose process ended loads again: one that ends at once every time would go on like that unseen, and
//! cost the computer's time without end.

use std::collections::{BTreeMap, VecDeque};
use std::time::{Duration, Instant};

const MOST: usize = 5;
const WITHIN: Duration = Duration::from_secs(60);

/// When each window's page was loaded again.
#[derive(Default)]
pub(super) struct Reloads(BTreeMap<String, VecDeque<Instant>>);

impl Reloads {
    /// Whether the page of the window `label` may load again now; that counts as one time.
    pub fn may(&mut self, label: &str, now: Instant) -> bool {
        let times = self.0.entry(label.to_string()).or_default();
        while times.front().is_some_and(|t| now.saturating_duration_since(*t) >= WITHIN) {
            times.pop_front();
        }
        let may = times.len() < MOST;
        if may {
            times.push_back(now);
        }
        may
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_page_that_ends_at_once_every_time_stops_loading_and_any_other_goes_on() {
        let (mut reloads, start) = (Reloads::default(), Instant::now());
        let at = |ms: u64| start + Duration::from_millis(ms);
        let quick: Vec<bool> = (0..8).map(|i| reloads.may("overlay-0", at(300 * i))).collect();
        assert_eq!(quick, [true, true, true, true, true, false, false, false]);
        assert!(reloads.may("overlay-1", at(2500)), "another window's page has its own");
        assert!(reloads.may("overlay-0", at(60_000)), "a minute after the first");
        // One that ends now and then always comes back.
        assert!((0..50).all(|i| reloads.may("settings", at(15_000 * i))));
    }
}

//! Where an overlay's page takes clicks, for as long as that page lives. The page says it as a whole list, at once
//! when it changes and again before a second is over while there is any (desktop/app/lease.js); three seconds after
//! the last one that counted nothing is left of it. So a page that hangs, crashed or was taken away never keeps the
//! clicks of the apps underneath.
//!
//! Each list says which loading of the page it is from, which stretch between two pauses, and counts up: one that
//! was overtaken, or was still on its way when a pause or a new page began, counts for nothing.

use std::time::{Duration, Instant};

use crate::geometry::Rect;

/// How long a list holds. A page that says nothing for this long counts as hanging.
pub(super) const HOLDS: Duration = Duration::from_secs(3);

#[derive(Debug, Default)]
pub(super) struct Lease {
    /// The page's number (`State::pages`), once it attached.
    page: Option<u64>,
    /// Counts the pauses.
    stretch: u64,
    /// The last list that counted: its number, and when it came.
    seq: u64,
    heard: Option<Instant>,
    /// In physical pixels, margin included.
    boxes: Vec<Rect>,
}

impl Lease {
    pub fn boxes(&self) -> &[Rect] {
        &self.boxes
    }

    /// Whether what says it is from this page is from the one that is there now.
    pub fn is_from(&self, page: u64) -> bool {
        self.page == Some(page)
    }

    pub fn stretch(&self) -> u64 {
        self.stretch
    }

    /// A page attached: nothing holds until its first list.
    pub fn begin(&mut self, page: u64) {
        self.lost();
        self.page = Some(page);
    }

    /// The page is gone, or loads anew.
    pub fn lost(&mut self) {
        self.page = None;
        self.seq = 0;
        self.clear();
    }

    /// Paused: from here on only lists from after the next `HostEvent::Resume` count.
    pub fn pause(&mut self) {
        self.stretch += 1;
        self.clear();
    }

    fn clear(&mut self) {
        self.heard = None;
        self.boxes.clear();
    }

    /// The page's list; false: it doesn't count.
    pub fn renew(&mut self, (page, stretch, seq): (u64, u64, u64), boxes: Vec<Rect>, now: Instant) -> bool {
        if !self.is_from(page) || stretch != self.stretch || seq <= self.seq {
            return false;
        }
        self.seq = seq;
        self.heard = Some(now);
        self.boxes = boxes;
        true
    }

    /// Nothing is left of a list that is too old; true when that just happened.
    pub fn expire(&mut self, now: Instant) -> bool {
        let old = self.heard.is_some_and(|heard| now.saturating_duration_since(heard) >= HOLDS);
        if old {
            self.heard = None;
        }
        old && !std::mem::take(&mut self.boxes).is_empty()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const MS: Duration = Duration::from_millis(1);

    fn a_box() -> Vec<Rect> {
        vec![Rect::new(100, 100, 120, 120)]
    }

    #[test]
    fn a_list_holds_three_seconds_and_each_new_one_as_long_again() {
        let t = Instant::now();
        let mut lease = Lease::default();
        lease.begin(1);
        assert!(lease.renew((1, 0, 1), a_box(), t));
        assert!(!lease.expire(t + 2999 * MS) && lease.boxes().len() == 1);
        assert!(lease.renew((1, 0, 2), a_box(), t + 2999 * MS));
        assert!(!lease.expire(t + 5900 * MS) && lease.boxes().len() == 1);
        assert!(lease.expire(t + 5999 * MS) && lease.boxes().is_empty());
        assert!(!lease.expire(t + 9000 * MS), "it is said once");
        // It was only slow: its next list counts again.
        assert!(lease.renew((1, 0, 3), a_box(), t + 9000 * MS) && lease.boxes().len() == 1);
    }

    #[test]
    fn a_list_that_was_overtaken_or_is_from_before_a_pause_or_from_another_page_counts_for_nothing() {
        let t = Instant::now();
        let mut lease = Lease::default();
        assert!(!lease.renew((1, 0, 1), a_box(), t), "nobody attached yet");
        lease.begin(1);
        assert!(lease.renew((1, 0, 5), Vec::new(), t));
        assert!(!lease.renew((1, 0, 4), a_box(), t) && !lease.renew((1, 0, 5), a_box(), t));
        assert!(lease.renew((1, 0, 6), a_box(), t));
        lease.pause();
        assert!(lease.boxes().is_empty());
        assert!(!lease.renew((1, 0, 7), a_box(), t), "sent before the pause");
        assert!(lease.renew((1, 1, 8), a_box(), t), "its first after the pause brings them back");
        lease.lost();
        assert!(lease.boxes().is_empty() && !lease.renew((1, 1, 9), a_box(), t), "it is gone");
        lease.begin(2);
        assert!(!lease.renew((1, 1, 10), a_box(), t) && lease.renew((2, 1, 1), a_box(), t));
    }
}

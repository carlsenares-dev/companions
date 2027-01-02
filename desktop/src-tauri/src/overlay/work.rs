//! When the person last worked: the last input that wasn't a cursor move, a key, the wheel, or a press
//! that no overlay took. The pages get its age once a second (`HostEvent::Idle`); what a page sees itself
//! it adds (runtime/work.js). This never knows which key it was, nor listens to any: a system tells how
//! long ago the last one was (macOS), or only how long ago there was any input at all (Windows). There, input
//! while the cursor stays where it is counts as work, and a key pressed while it moves as a move.
//!
//! A press an overlay took is work too, unless its page says it was on a thing (`press.rs`, which also knows which
//! press the page means).

use std::time::{Duration, Instant};

/// Input this soon after the cursor or a button last changed is that change itself: the two are
/// read one after the other, and Windows counts its time in steps of up to 16 ms.
const SAME_INPUT: Duration = Duration::from_millis(40);

/// Input of any kind younger than this may be a move the tracker sees in a moment.
const SETTLED: Duration = Duration::from_millis(24);

/// ... and a press younger than this may still reach it, or its page may still say whose it was.
const TRACKED: Duration = Duration::from_millis(100);

/// Whose the pressed button is.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Press {
    Elsewhere,
    /// An overlay takes the mouse, and its page hasn't said yet what is there.
    Ours,
    Companion,
    Thing,
}

#[derive(Debug)]
pub(super) struct Work {
    at: Instant,
    press: Option<Press>,
    /// A press of ours that ended before its page said whose it was: when it ended, and `at` before that.
    unsaid: Option<(Instant, Instant)>,
    /// When the tracker last saw a button go down or up.
    button_at: Option<Instant>,
    /// How many presses the system had counted at the last look, and how many we have seen that it hadn't.
    counted: Option<u32>,
    seen: u32,
}

impl Work {
    pub fn new(now: Instant) -> Work {
        Work { at: now, press: None, unsaid: None, button_at: None, counted: None, seen: 0 }
    }

    /// Its age.
    pub fn since(&self, now: Instant) -> Duration {
        match self.press {
            Some(Press::Elsewhere | Press::Companion) => Duration::ZERO, // (it goes on: a drag)
            _ => now.saturating_duration_since(self.at),
        }
    }

    fn worked(&mut self, at: Instant) {
        self.at = self.at.max(at);
    }

    /// A button went down; `ours`: an overlay takes the mouse there.
    pub fn pressed(&mut self, ours: bool, now: Instant) {
        self.press = Some(if ours { Press::Ours } else { Press::Elsewhere });
        self.unsaid = None;
        self.button_at = Some(now);
        self.seen += 1;
    }

    /// A page grabbed something with the press that is down: a companion, or a thing.
    pub fn grabbed(&mut self, thing: bool) {
        if self.press.is_some() {
            self.press = Some(if thing { Press::Thing } else { Press::Companion });
        }
    }

    /// The same of the press that just ended, before its page said so.
    pub fn ended(&mut self, thing: bool) {
        if let Some((ended, before)) = self.unsaid.take() {
            if thing && self.at == ended {
                self.at = before;
            }
        }
    }

    /// A page saw a press so short that the tracker missed it.
    pub fn missed(&mut self) {
        self.seen += 1;
    }

    /// The buttons are up again.
    pub fn released(&mut self, now: Instant) {
        self.button_at = Some(now);
        match self.press.take() {
            None | Some(Press::Thing) => return,
            Some(Press::Ours) => self.unsaid = Some((now, self.at)),
            Some(Press::Elsewhere | Press::Companion) => {}
        }
        self.worked(now);
    }

    /// The last key or turn of the wheel, `age` ago.
    pub fn typed(&mut self, age: Duration, now: Instant) {
        if let Some(at) = now.checked_sub(age) {
            self.worked(at);
        }
    }

    /// `count` presses so far, the last one `age` ago: one nobody here has seen was elsewhere, and too short
    /// for the tracker.
    pub fn presses(&mut self, count: u32, age: Duration, now: Instant) {
        if age < TRACKED {
            return; // (the next look counts it)
        }
        let new = self.counted.replace(count).map_or(self.seen, |before| count.wrapping_sub(before));
        if new > self.seen {
            self.typed(age, now);
        }
        self.seen = self.seen.saturating_sub(new).min(1); // (seen just after the count was read: it is in the next one)
    }

    /// Both of them, as the system tells them (`system::typed_ms` and `system::presses`): their ages in milliseconds.
    pub fn heard(&mut self, typed: Option<u64>, presses: Option<(u32, u64)>, now: Instant) {
        if let Some(age) = typed {
            self.typed(Duration::from_millis(age), now);
        }
        if let Some((count, age)) = presses {
            self.presses(count, Duration::from_millis(age), now);
        }
    }

    /// Nobody looked for a while, and the person may have worked up to now.
    pub fn unwatched(&mut self, now: Instant) {
        self.worked(now);
    }

    /// The last input of any kind, `age` ago; the cursor last moved at `moved_at`.
    pub fn any(&mut self, age: Duration, moved_at: Instant, now: Instant) {
        if age < SETTLED {
            return; // (the next look takes it)
        }
        let Some(at) = now.checked_sub(age) else { return };
        let known = self.button_at.map_or(moved_at, |b| b.max(moved_at));
        if at > known + SAME_INPUT {
            self.worked(at);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const MS: Duration = Duration::from_millis(1);

    /// A `Work` from an hour ago, and that hour later as time 0.
    fn quiet() -> (Work, Instant) {
        let start = Instant::now();
        (Work::new(start), start + Duration::from_secs(3600))
    }

    #[test]
    fn a_key_or_the_wheel_counts_from_when_it_was_and_an_older_one_changes_nothing() {
        let (mut work, t) = quiet();
        assert_eq!(work.since(t), Duration::from_secs(3600));
        work.typed(300 * MS, t);
        assert_eq!(work.since(t), 300 * MS);
        work.typed(5000 * MS, t + 1000 * MS);
        assert_eq!(work.since(t + 1000 * MS), 1300 * MS);
    }

    #[test]
    fn a_press_elsewhere_counts_until_the_button_is_up() {
        let (mut work, t) = quiet();
        work.pressed(false, t);
        assert_eq!(work.since(t + 8000 * MS), Duration::ZERO, "a long drag");
        work.released(t + 8000 * MS);
        assert_eq!(work.since(t + 9000 * MS), 1000 * MS);
    }

    #[test]
    fn a_press_on_a_companion_counts_and_one_on_a_thing_never_does() {
        for (thing, age) in [(false, 100 * MS), (true, Duration::from_secs(3600) + 3100 * MS)] {
            let (mut work, t) = quiet();
            work.pressed(true, t);
            work.grabbed(thing);
            assert_eq!(work.since(t + 2000 * MS) == Duration::ZERO, !thing);
            work.released(t + 3000 * MS);
            assert_eq!(work.since(t + 3100 * MS), age);
            // The next press elsewhere counts whatever the last one was.
            work.pressed(false, t + 4000 * MS);
            work.released(t + 4100 * MS);
            assert_eq!(work.since(t + 4100 * MS), Duration::ZERO);
        }
        // Where nothing was grabbed, in the margin of a companion say, it counts too.
        let (mut work, t) = quiet();
        work.pressed(true, t);
        work.released(t + 100 * MS);
        assert_eq!(work.since(t + 100 * MS), Duration::ZERO);
    }

    #[test]
    fn a_page_that_says_whose_the_press_was_after_its_end_still_counts() {
        let hour = Duration::from_secs(3600);
        for (thing, age) in [(false, 20 * MS), (true, hour + 100 * MS)] {
            let (mut work, t) = quiet();
            work.pressed(true, t);
            work.released(t + 80 * MS);
            work.ended(thing);
            assert_eq!(work.since(t + 100 * MS), age);
        }
        // What came meanwhile stays.
        let (mut work, t) = quiet();
        work.pressed(true, t);
        work.released(t + 80 * MS);
        work.typed(5 * MS, t + 90 * MS);
        work.ended(true);
        assert_eq!(work.since(t + 100 * MS), 15 * MS);
    }

    #[test]
    fn a_press_too_short_for_the_tracker_is_found_by_the_systems_count() {
        let (mut work, t) = quiet();
        let hour = Duration::from_secs(3600);
        work.presses(70, 500 * MS, t);
        assert_eq!(work.since(t), hour, "the first look only learns the count");
        // One seen, one on a thing the tracker missed but its page told of: none left over.
        work.pressed(true, t);
        work.grabbed(true);
        work.released(t + 90 * MS);
        work.missed();
        work.presses(72, 400 * MS, t + 1000 * MS);
        assert_eq!(work.since(t), hour);
        // Just now: maybe the tracker sees it in a moment. At the next look it is one nobody saw.
        work.presses(73, 20 * MS, t + 2000 * MS);
        assert_eq!(work.since(t), hour);
        work.presses(73, 1020 * MS, t + 3000 * MS);
        assert_eq!(work.since(t + 3000 * MS), 1020 * MS);
        // On a thing, seen right after the count was read: the next count has it.
        work.pressed(true, t + 9000 * MS);
        work.grabbed(true);
        work.presses(73, 7020 * MS, t + 9000 * MS);
        work.released(t + 9100 * MS);
        work.presses(74, 1000 * MS, t + 10_000 * MS);
        assert_eq!(work.since(t + 10_000 * MS), 8020 * MS);
        // The count starts over at its end.
        work.presses(u32::MAX, 500 * MS, t + 60_000 * MS);
        work.presses(1, 200 * MS, t + 61_000 * MS);
        assert_eq!(work.since(t + 61_000 * MS), 200 * MS);
    }

    #[test]
    fn with_one_time_for_all_input_only_what_comes_while_the_cursor_and_the_buttons_rest_counts() {
        let (mut work, t) = quiet();
        let hour = Duration::from_secs(3600);
        // The cursor moves: read every 8 ms, the input's time in steps of 16.
        for i in 0..200u32 {
            let now = t + 8 * i * MS;
            work.any(MS * (i % 5) * 8, now, now);
        }
        assert!(work.since(t) == hour, "moving is no work");
        // It stopped, and that move stays the last input.
        let moved = t + 1592 * MS;
        for i in 1..50u32 {
            work.any((8 * i + 10) * MS, moved, moved + 8 * i * MS);
        }
        assert!(work.since(t) == hour);
        // It moves again, and the tracker hasn't seen that yet.
        work.any(3 * MS, moved, moved + 800 * MS);
        assert!(work.since(t) == hour);
        // A key a while later.
        work.any(30 * MS, moved, moved + 1000 * MS);
        assert_eq!(work.since(moved + 1000 * MS), 30 * MS);
        // A button on a thing goes down and up: that is known already.
        let (mut work, t) = quiet();
        work.pressed(true, t);
        work.grabbed(true);
        work.any(MS * 30, t - 5000 * MS, t + 24 * MS);
        work.released(t + 900 * MS);
        work.any(MS * 30, t - 5000 * MS, t + 924 * MS);
        assert_eq!(work.since(t), hour);
    }
}

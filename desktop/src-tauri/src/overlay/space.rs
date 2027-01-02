//! Whether the overlays' windows are in a Space of their own (macOS), and when that is given up: everything that is decided about it,
//! from values alone. `own_space.rs` does it, and `macos.rs` has each window go in and out.
//!
//! In an ordinary Space a window slides away with everything else when a window goes to full screen or comes back from it, whichever
//! collection behavior it has: nobody is to be seen for about a second. In a Space that belongs to no desktop it stays where it is.
//! It also stays there in Mission Control, over the small windows, so the overlays hide themselves then (`Overlay::hidden`, by
//! `Snapshot::overview`).
//!
//! Whoever stands on a window in there would go along with it while the overlay stays. So the companions' worlds stand still as long as
//! the Spaces slide (`OwnSpace::slides`, by `Snapshot::sliding`), and then they are in the one that came.
//!
//! macOS has no public way into such a Space. So it is tried only on versions it was seen to work on, every step is looked at
//! afterwards, and with the first one that didn't work the overlays are back in the ordinary Spaces for the rest of the run. The Space
//! belongs to the process: it is gone with it, however that ends (seen 13 to 19 ms after the end, also of one that was killed).

use std::ops::RangeInclusive;
use std::time::{Duration, Instant};

/// Whether builds have it that aren't made for trying things. Those that are (`COMPANIONS_TRIALS=1`, as for `app/trials/`:
/// scripts/stage.mjs) have it in any case.
const IN_EVERY_BUILD: bool = false;
pub(super) const IN_THIS_BUILD: bool = IN_EVERY_BUILD || matches!(option_env!("COMPANIONS_TRIALS"), Some(on) if is_one(on));
/// The versions of macOS it was seen to work on.
const SEEN_ON: RangeInclusive<isize> = 26..=27;
/// For how many looks in a row, one a second, a window may be missing on the screen: two seconds.
const MISSING: u32 = 3;
/// The longest the companions' worlds stand still for Spaces that slide. macOS takes less than a second by itself, but a swipe takes as
/// long as the fingers stay.
const STILL: Duration = Duration::from_millis(1500);

/// (In a constant strings can't be compared.)
const fn is_one(text: &str) -> bool {
    matches!(text.as_bytes(), b"1")
}

/// Starts as on a system without it.
#[derive(Debug, Default)]
pub(super) struct OwnSpace {
    /// It can be used: nothing speaks against it, and nothing of it failed in this run.
    usable: bool,
    /// For how many looks in a row a window has been missing on the screen.
    missing: u32,
    /// Since when the Spaces slide.
    sliding: Option<Instant>,
    /// The companions' worlds stay as they were (`slides`).
    pub still: bool,
}

impl OwnSpace {
    /// At the start, or why there is none. `in_this_build`: and not left out of this run (`COMPANIONS_DEBUG`). `system`: the version of macOS, its first number.
    pub fn open(in_this_build: bool, system: isize) -> Result<OwnSpace, String> {
        if !in_this_build {
            return Err("this build leaves it out, or this run".into());
        }
        if !SEEN_ON.contains(&system) {
            return Err(format!("nobody saw it work on macOS {system}"));
        }
        Ok(OwnSpace { usable: true, ..OwnSpace::default() })
    }

    /// Whether the overlays' windows are to be in it now. Without "Also in full screen" macOS keeps them out of full screen, which it
    /// does only in the ordinary Spaces; and while another user is at the computer (`inactive`) they are there as well.
    pub fn wanted(&self, over_full_screen: bool, inactive: bool) -> bool {
        self.usable && over_full_screen && !inactive
    }

    /// At every look: whether the Spaces slide while the overlays stay in theirs. The worlds stand still from then on until that is over, or
    /// has gone on for `STILL`: then they go on, and stand still again only for the next time. Returns whether that began or ended.
    pub fn slides(&mut self, sliding: bool, now: Instant) -> bool {
        let still = if sliding {
            now.saturating_duration_since(*self.sliding.get_or_insert(now)) < STILL
        } else {
            self.sliding = None;
            false
        };
        std::mem::replace(&mut self.still, still) != still
    }

    /// Something of it didn't work: from now on everything is as without it. Whether that is news.
    pub fn give_up(&mut self) -> bool {
        std::mem::take(&mut self.usable)
    }

    /// Once a second: the windows in it that should be on the screen now, and ours that are (`None`: nobody knows). Whether one has
    /// been missing for too long.
    pub fn looked(&mut self, should: &[u64], are: Option<&[u64]>) -> bool {
        let Some(are) = are else { return false };
        self.missing = if should.iter().all(|window| are.contains(window)) { 0 } else { self.missing + 1 };
        self.missing >= MISSING
    }
}

/// Whether a window is where it was put, by the Spaces it is in (`None`: the system didn't say). What the calls answer that move it
/// means nothing: on macOS 27 it is no number at all.
pub(super) fn arrived(into: bool, own: u64, spaces: Option<&[u64]>) -> bool {
    spaces.is_some_and(|spaces| spaces.contains(&own) == into)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn it_is_used_only_by_a_build_that_has_it_on_a_macos_it_was_seen_on() {
        for system in [26, 27] {
            assert!(OwnSpace::open(true, system).unwrap().wanted(true, false), "{system}");
        }
        for system in [0, 15, 16, 25, 28, 30] {
            assert!(OwnSpace::open(true, system).unwrap_err().contains(&format!("macOS {system}")));
        }
        assert!(OwnSpace::open(false, 26).is_err());
        assert!(!OwnSpace::default().wanted(true, false), "before anybody opened it, and on Windows");
    }

    #[test]
    fn the_windows_are_in_it_while_they_stay_over_full_screen_and_this_user_is_at_the_computer() {
        let space = OwnSpace::open(true, 26).unwrap();
        assert!(space.wanted(true, false));
        assert!(!space.wanted(false, false), "\"Also in full screen\" is off");
        assert!(!space.wanted(true, true), "another user is there");
    }

    #[test]
    fn once_given_up_it_is_over_and_that_is_news_once() {
        let mut space = OwnSpace::open(true, 27).unwrap();
        assert!(space.give_up());
        assert!(!space.wanted(true, false));
        assert!(!space.give_up());
        assert!(!OwnSpace::default().give_up(), "there never was one");
    }

    #[test]
    fn a_window_may_be_missing_for_a_moment_and_not_for_two_seconds() {
        let mut space = OwnSpace::open(true, 26).unwrap();
        let both: &[u64] = &[3, 4];
        assert!(!space.looked(both, Some(&[4, 7, 3])));
        // Twice, and it is back: that starts anew.
        assert!(!space.looked(both, Some(&[3])) && !space.looked(both, Some(&[3])));
        assert!(!space.looked(both, Some(both)));
        assert!(!space.looked(both, Some(&[])) && !space.looked(both, Some(&[3])));
        // Nobody knows: that says nothing, neither that it is there nor that it isn't.
        assert!(!space.looked(both, None));
        assert!(space.looked(both, Some(&[4])));
        // Nobody has to be there.
        assert!(!space.looked(&[], Some(&[])));
    }

    #[test]
    fn the_worlds_stand_still_while_the_spaces_slide_and_go_on_by_themselves_when_that_takes_too_long() {
        let (mut space, start) = (OwnSpace::open(true, 26).unwrap(), Instant::now());
        let mut look = |sliding: bool, ms: u64| (space.slides(sliding, start + Duration::from_millis(ms)), space.still);
        assert_eq!(look(false, 0), (false, false));
        assert_eq!(look(true, 250), (true, true));
        assert_eq!(look(true, 900), (false, true));
        assert_eq!(look(false, 916), (true, false));
        // A swipe that somebody holds.
        assert_eq!(look(true, 5000), (true, true));
        assert_eq!(look(true, 6499), (false, true));
        assert_eq!(look(true, 6500), (true, false));
        assert_eq!(look(true, 9000), (false, false), "not again in the middle of it");
        assert_eq!(look(false, 9016), (false, false));
        assert_eq!(look(true, 9500), (true, true), "but for the next one");
    }

    #[test]
    fn a_window_is_where_it_was_put_only_when_the_system_says_so() {
        assert!(arrived(true, 12, Some(&[12])) && arrived(true, 12, Some(&[1, 12])));
        assert!(!arrived(true, 12, Some(&[1])) && !arrived(true, 12, Some(&[])) && !arrived(true, 12, None));
        assert!(arrived(false, 12, Some(&[1])) && arrived(false, 12, Some(&[])));
        assert!(!arrived(false, 12, Some(&[1, 12])) && !arrived(false, 12, None));
    }
}

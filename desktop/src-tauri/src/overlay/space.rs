//! Whether the overlays' windows are in a Space of their own (macOS), and when that is given up: everything that is decided about it,
//! from values alone. `own_space.rs` does it, and `macos.rs` has each window go in and out.
//!
//! In an ordinary Space a window slides away with everything else when a window goes to full screen or comes back from it, whichever
//! collection behavior it has: nobody is to be seen for about a second. In a Space that belongs to no desktop it stays where it is.
//! It also stays there in Mission Control, over the small windows, so the overlays hide themselves then (`Overlay::hidden`, by
//! `Snapshot::overview`). And nothing says that the lock screen lies over it: while nobody is at the desktop, its windows are off the
//! screen (`State::nobody_there`).
//!
//! Whoever stands on a window in there would go along with it while the overlay stays. So the companions' world on a monitor stands still as
//! long as the Spaces slide there (`Slide`, by `Snapshot::sliding`), and then they are in the one that came. Nothing else waits for that:
//! not the other monitors, and not who comes from one or goes there.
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
/// For how many looks in a row, one a second, a window may be missing on the screen or in the Space: two seconds.
pub(super) const MISSING: u32 = 3;
/// The longest the companions' world stands still for Spaces that slide. macOS takes less than a second by itself, but a swipe takes as
/// long as the fingers stay.
const STILL: Duration = Duration::from_millis(1500);
/// For how long nothing may slide before that is over. One look that sees nothing of it says little: the fingers hold the Space just at
/// its place, or the list was read while the windows in it changed.
const OVER: Duration = Duration::from_millis(100);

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
    /// One that came out of it isn't in an ordinary Space yet.
    astray: bool,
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

    pub fn usable(&self) -> bool {
        self.usable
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

    /// An overlay was hidden or paused, or is there again: what was missing before says nothing about the looks after that.
    pub fn anew(&mut self) {
        self.missing = 0;
    }

    /// At every look: whether an overlay that came out of it isn't in an ordinary Space yet. Whether that is news.
    pub fn strays(&mut self, any: bool) -> bool {
        !std::mem::replace(&mut self.astray, any) && any
    }
}

/// An overlay that stays while the Spaces of its monitor slide.
#[derive(Debug, Default)]
pub(super) struct Slide {
    since: Option<Instant>,
    /// Since when nothing of it was seen any more.
    rests: Option<Instant>,
    /// Its world stays as it was.
    pub still: bool,
}

impl Slide {
    /// At every look: whether they slide. The world stands still from then on until that is over (`OVER`), or has gone on for `STILL`: then
    /// it goes on, and stands still again only for the next time. Returns whether that began or ended.
    pub fn looked(&mut self, sliding: bool, now: Instant) -> bool {
        let for_all = |time: Duration, since: Option<Instant>| since.is_some_and(|since| now.saturating_duration_since(since) >= time);
        // (Also when this is the first look since.)
        if for_all(OVER, self.rests) {
            self.since = None;
        }
        if sliding {
            self.since.get_or_insert(now);
        }
        self.rests = if sliding || self.since.is_none() { None } else { self.rests.or(Some(now)) };
        let still = self.since.is_some() && !for_all(STILL, self.since);
        std::mem::replace(&mut self.still, still) != still
    }
}

/// Whether a window is in the Space `own` and in no other, by those it is in (`None`: the system didn't say). One that is in an ordinary
/// one as well slides away with that. What the calls answer that move it means nothing: on macOS 27 it is no number at all.
pub(super) fn inside(own: u64, spaces: Option<&[u64]>) -> bool {
    spaces == Some(&[own])
}

/// Whether it is out of that Space and in an ordinary one again. A window that isn't on the screen (`shown`) may be in none.
pub(super) fn outside(own: u64, shown: bool, spaces: Option<&[u64]>) -> bool {
    spaces.is_some_and(|spaces| !spaces.contains(&own) && !(shown && spaces.is_empty()))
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
        // Hidden and there again between two looks: that starts anew as well.
        assert!(!space.looked(both, Some(&[])) && !space.looked(both, Some(&[])));
        space.anew();
        assert!(!space.looked(both, Some(&[])) && !space.looked(both, Some(&[])) && space.looked(both, Some(&[])));
    }

    #[test]
    fn an_overlay_that_is_in_no_ordinary_space_yet_is_news_once() {
        let mut space = OwnSpace::open(true, 26).unwrap();
        assert_eq!([false, true, true, true, false, false, true, true].map(|any| space.strays(any)), [false, true, false, false, false, false, true, false]);
    }

    #[test]
    fn a_world_stands_still_while_the_spaces_slide_and_goes_on_by_itself_when_that_takes_too_long() {
        let (mut slide, start) = (Slide::default(), Instant::now());
        let mut look = |sliding: bool, ms: u64| (slide.looked(sliding, start + Duration::from_millis(ms)), slide.still);
        assert_eq!(look(false, 0), (false, false));
        assert_eq!(look(true, 250), (true, true));
        assert_eq!(look(true, 900), (false, true));
        assert_eq!(look(false, 916), (false, true), "one look says little");
        assert_eq!(look(false, 1015), (false, true));
        assert_eq!(look(false, 1016), (true, false));
        // A swipe that somebody holds.
        assert_eq!(look(true, 5000), (true, true));
        assert_eq!(look(true, 6499), (false, true));
        assert_eq!(look(true, 6500), (true, false));
        assert_eq!(look(true, 9000), (false, false), "not again in the middle of it");
        // (Nothing moves after the end, so the next look is the one at the next slide.)
        assert_eq!(look(false, 9016), (false, false));
        assert_eq!(look(true, 9500), (true, true), "but for the next one");
    }

    #[test]
    fn a_look_that_sees_nothing_of_a_slide_in_the_middle_of_it_neither_ends_it_nor_begins_it_anew() {
        // The fingers go to and fro: every fourth look sees the Space at its place.
        let (mut slide, start) = (Slide::default(), Instant::now());
        let looks: Vec<(u64, bool, bool)> = (0..300u64).map(|n| (n * 16, n % 4 != 3)).map(|(ms, slides)| {
            let changed = slide.looked(slides, start + Duration::from_millis(ms));
            (ms, changed, slide.still)
        }).collect();
        let changes: Vec<(u64, bool)> = looks.iter().filter(|(_, changed, _)| *changed).map(|&(ms, _, still)| (ms, still)).collect();
        assert_eq!(changes, [(0, true), (1504, false)], "it stands still once, until the one deadline, and never again");
    }

    #[test]
    fn a_window_is_where_it_was_put_only_when_the_system_says_so() {
        assert!(inside(12, Some(&[12])));
        for elsewhere in [Some(&[1, 12][..]), Some(&[12, 1]), Some(&[1]), Some(&[]), None] {
            assert!(!inside(12, elsewhere), "{elsewhere:?}");
        }
        for shown in [false, true] {
            assert!(outside(12, shown, Some(&[1])) && outside(12, shown, Some(&[1, 4])));
            assert!(!outside(12, shown, Some(&[1, 12])) && !outside(12, shown, Some(&[12])) && !outside(12, shown, None));
        }
        assert!(!outside(12, true, Some(&[])), "on the screen, and in no Space");
        assert!(outside(12, false, Some(&[])));
    }
}

//! When the app asks for a newer version by itself: a minute after start and then every few hours, and whether it
//! does at all, the switch "Check for updates automatically". These are only the decisions, with the time given:
//! `updates.rs` does what they say.
//!
//! Switched off, the app asks nobody by itself from then on: in no turn, not whether what waits is still offered,
//! not at Quit, and not before a start that needs a repair (`updater::repair`). A look on its way ends with the
//! feed's answer, a download on its way is finished. What is downloaded may still install as long as the feed's word
//! counts (`updates::FRESH`), since that asks nobody. After that it waits for "Install update" in the tray.
//!
//! Somebody who asks for a newer version themselves (the settings' "Check for updates") gets the one there is also
//! while this is off: it is fetched at once, and before it installs the feed is asked once more, as always. That ends
//! when it isn't offered any more, after one try to install it, and when the switch is used.

use std::time::Duration;

use crate::updates::{Found, Look};

/// The setting: `false` when it is switched off. Anything else, or nothing, is on.
pub const SWITCH: &str = "desktop.updatesByItself";

/// The first look: a minute after start, so the companions come first.
const FIRST_LOOK: Duration = Duration::from_secs(60);
/// The first one after it was switched on again. Not at once: whoever tries the switch out asks nobody.
const SWITCHED_ON: Duration = Duration::from_secs(20);
/// Then every few hours.
const EVERY: Duration = Duration::from_secs(4 * 60 * 60);
/// After a look that failed (offline, nothing published yet, a bad signature), and after an install
/// that did: sooner.
const RETRY: Duration = Duration::from_secs(60 * 60);
/// How often a ready update looks for its quiet moment.
pub const QUIET_POLL: Duration = Duration::from_secs(10);

/// Whether the app asks by itself, from the saved value (if any).
pub fn is_on(saved: Option<&str>) -> bool {
    saved != Some("false")
}

/// On whose account the app asks the feed now.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Asks {
    /// By itself, in its turn.
    InTurn,
    /// Switched off, but somebody asked for what there is.
    ForSomebody,
    Never,
}

/// What the updater's thread does next.
#[derive(Debug, PartialEq, Eq)]
pub enum Step {
    Look,
    /// Install what waits.
    Install,
    Sleep(Duration),
}

/// Times are those of the steady clock (`updates::Moment`).
pub struct Turns {
    on: bool,
    /// While it is off: somebody asked, and there is a newer version.
    wanted: bool,
    /// When the next look is due. None while one is under way, until somebody uses the switch or asks meanwhile.
    look_at: Option<Duration>,
    /// The last look did.
    failed: bool,
    /// An update waited at the last step.
    waited: bool,
    /// Something changed that the thread has to hear of before its time is over.
    pub news: bool,
}

impl Turns {
    pub fn new(on: bool, now: Duration) -> Turns {
        Turns { on, wanted: false, look_at: Some(now + FIRST_LOOK), failed: false, waited: false, news: false }
    }

    fn asks(&self) -> Asks {
        match (self.on, self.wanted) {
            (true, _) => Asks::InTurn,
            (false, true) => Asks::ForSomebody,
            (false, false) => Asks::Never,
        }
    }

    /// Whether the feed may be asked, and a download begun, without anybody asking for it right now.
    pub fn may_ask(&self) -> bool {
        self.asks() != Asks::Never
    }

    /// The switch is on, or off. True if it was otherwise before.
    pub fn switch(&mut self, on: bool, now: Duration) -> bool {
        if self.on == on {
            return false;
        }
        (self.on, self.wanted, self.news) = (on, false, true);
        if on {
            self.look_at = Some(now + SWITCHED_ON);
        }
        true
    }

    /// Somebody asked for a newer version, and that was the answer. While this is on, what there is comes in its turn.
    pub fn answered(&mut self, found: Found, now: Duration) {
        match found {
            _ if self.on => {}
            Found::Newer => (self.wanted, self.look_at, self.news) = (true, Some(now), true),
            Found::Newest | Found::System | Found::Computer => self.wanted = false,
            Found::Unknown => {}
        }
    }

    /// `waits`: an update waits, and whether the feed named it a moment ago; `quiet`: nobody is there.
    pub fn step(&mut self, now: Duration, waits: Option<bool>, quiet: bool) -> Step {
        if self.waited && waits.is_none() {
            // Its install failed, here or from the tray.
            self.look_at = self.look_at.map(|at| at.min(now + RETRY));
        }
        self.waited = waits.is_some();
        let until_look = self.look_at.map_or(Duration::ZERO, |at| at.saturating_sub(now));
        let step = next_step(self.asks(), until_look, self.failed, waits, quiet);
        if step == Step::Look {
            self.look_at = None;
        }
        step
    }

    /// The look that `step` called for is over. What somebody did meanwhile counts more than what comes of it.
    pub fn looked(&mut self, look: Look, now: Duration) {
        self.failed = look == Look::Failed;
        if self.look_at.is_some() {
            return;
        }
        if look == Look::Newest {
            self.wanted = false;
        }
        self.look_at = Some(now + if self.failed { RETRY } else { EVERY });
    }

    /// An install was tried. Whoever asked for it while this is off isn't taken to have asked for another try.
    pub fn tried(&mut self) {
        self.wanted = false;
    }
}

/// `until_look`: how long until the next look is due; `failed`: the last one was. The others as in `Turns::step`.
fn next_step(asks: Asks, until_look: Duration, failed: bool, waits: Option<bool>, quiet: bool) -> Step {
    let due = until_look.is_zero();
    match (waits, asks) {
        (_, Asks::InTurn) | (None, Asks::ForSomebody) if due => Step::Look,
        (Some(true), _) if quiet => Step::Install,
        // Its moment has come, but the feed's word is old. (Offline the next look in its turn has to do.)
        (Some(false), Asks::InTurn | Asks::ForSomebody) if quiet && (due || !failed) => Step::Look,
        // Nothing to do until somebody uses the switch, asks, or chooses "Install update".
        (None | Some(false), Asks::Never) => Step::Sleep(EVERY),
        (None, _) => Step::Sleep(until_look),
        (Some(_), Asks::InTurn) => Step::Sleep(until_look.min(QUIET_POLL)),
        (Some(_), _) => Step::Sleep(QUIET_POLL),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const HOUR: Duration = Duration::from_secs(3600);

    #[test]
    fn on_until_it_is_switched_off() {
        assert!(!is_on(Some("false")));
        for saved in [None, Some("true"), Some(""), Some("FALSE"), Some("0")] {
            assert!(is_on(saved), "{saved:?}");
        }
    }

    #[test]
    fn the_thread_goes_on_looking_while_an_update_waits() {
        let next_step = |until, failed, waits, quiet| next_step(Asks::InTurn, until, failed, waits, quiet);
        assert_eq!(next_step(HOUR, false, None, false), Step::Sleep(HOUR));
        assert_eq!(next_step(HOUR, false, Some(true), false), Step::Sleep(QUIET_POLL), "somebody is there");
        assert_eq!(next_step(HOUR, false, Some(true), true), Step::Install);
        for (failed, waits, quiet) in [(false, None, false), (false, Some(true), false), (false, Some(true), true), (true, Some(false), true)] {
            assert_eq!(next_step(Duration::ZERO, failed, waits, quiet), Step::Look, "due, whatever waits");
        }
        let soon = Duration::from_secs(3);
        assert_eq!(next_step(soon, false, Some(true), false), Step::Sleep(soon), "never past the next look");
    }

    #[test]
    fn at_a_quiet_moment_an_old_download_is_asked_for_again_first() {
        for asks in [Asks::InTurn, Asks::ForSomebody] {
            assert_eq!(next_step(asks, HOUR, false, Some(false), true), Step::Look);
            assert_eq!(next_step(asks, HOUR, true, Some(false), true), Step::Sleep(QUIET_POLL), "offline: not every few seconds");
            assert_eq!(next_step(asks, Duration::ZERO, true, Some(false), true), Step::Look, "but again in its turn");
            assert_eq!(next_step(asks, HOUR, false, Some(false), false), Step::Sleep(QUIET_POLL));
        }
    }

    #[test]
    fn switched_off_no_step_asks_and_only_what_was_named_a_moment_ago_installs() {
        for until in [Duration::ZERO, HOUR] {
            for (failed, waits, quiet) in [(false, None), (true, None), (false, Some(true)), (false, Some(false)), (true, Some(false))]
                .into_iter().flat_map(|(failed, waits)| [(failed, waits, false), (failed, waits, true)])
            {
                let step = next_step(Asks::Never, until, failed, waits, quiet);
                let installs = quiet && waits == Some(true);
                assert!(if installs { step == Step::Install } else { matches!(step, Step::Sleep(time) if !time.is_zero()) }, "{until:?} {failed} {waits:?} {quiet}: {step:?}");
            }
        }
    }

    #[test]
    fn somebodys_own_question_is_followed_by_no_look_while_what_it_found_waits() {
        for waits in [true, false] {
            assert_eq!(next_step(Asks::ForSomebody, Duration::ZERO, false, Some(waits), false), Step::Sleep(QUIET_POLL));
        }
        assert_eq!(next_step(Asks::ForSomebody, Duration::ZERO, false, None, false), Step::Look, "it is fetched at once");
        assert_eq!(next_step(Asks::ForSomebody, HOUR, true, None, false), Step::Sleep(HOUR), "that failed");
    }
}

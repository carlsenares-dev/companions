//! The end of a pause that the system never told. While nobody is at the desktop everybody is paused, and where the overlays have a Space of
//! their own their windows are off the screen as well (`State::nobody_there`). That begins and ends with a message each (`SessionEvent`), so
//! with an end that doesn't come nobody would be there until the app is started again. So while such a pause lasts the system is asked once a
//! second whether it still does (`system::session_now`), and one that doesn't ends as if its message had come.

use super::Pause;
use crate::system::{SessionEvent, SessionNow};

/// For how many looks in a row, one a second, the system has to say that it is over: two seconds. What it answers can change a moment before
/// or after the message.
const LOOKS: u32 = 3;

#[derive(Debug, Default)]
pub(super) struct Missed {
    /// For how many looks in a row each pause has been over: the display, sleep, another user, the lock.
    over: [u32; 4],
    /// The system said that the session is locked, since it was told so.
    lock_seen: bool,
}

impl Missed {
    /// A message came, whichever: what was answered before it counts no more.
    pub fn told(&mut self, event: SessionEvent) {
        self.over = Default::default();
        self.lock_seen &= event != SessionEvent::Unlocked;
    }

    /// At each look: the messages that should have come by now, for the pauses there are.
    pub fn looked(&mut self, paused: &Pause, now: SessionNow) -> Vec<SessionEvent> {
        self.lock_seen |= paused.locked && now.locked == Some(true);
        // (A session that isn't locked has no flag for that at all. But not every system has one for a session that is, so that there is none
        // says something only when there was one before, and while this session is the one at the computer.)
        let unlocked = now.locked == Some(false) || (now.locked.is_none() && self.lock_seen && now.active == Some(true));
        let ends = [
            (paused.display, now.awake, SessionEvent::DisplayOn),
            // (While the computer sleeps no display is on, not even when it wakes for a moment to do something by itself.)
            (paused.asleep, now.awake, SessionEvent::Resumed),
            (paused.inactive, now.active == Some(true), SessionEvent::Active),
            (paused.locked, unlocked, SessionEvent::Unlocked),
        ];
        let mut missed = Vec::new();
        for (looks, (lasts, over, end)) in self.over.iter_mut().zip(ends) {
            *looks = if lasts && over { *looks + 1 } else { 0 };
            if *looks >= LOOKS {
                missed.push(end);
            }
        }
        missed
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use SessionEvent::{Active, DisplayOff, DisplayOn, Locked, Resumed, Unlocked};

    /// In use, as macOS says it: without the lock's flag.
    const IN_USE: SessionNow = SessionNow { awake: true, active: Some(true), locked: None };

    #[test]
    fn a_pause_is_over_once_the_system_has_said_so_for_two_seconds() {
        let cases = [
            (Pause { display: true, ..Pause::default() }, SessionNow { awake: false, ..IN_USE }, DisplayOn),
            (Pause { asleep: true, ..Pause::default() }, SessionNow { awake: false, ..IN_USE }, Resumed),
            (Pause { inactive: true, ..Pause::default() }, SessionNow { active: Some(false), ..IN_USE }, Active),
            (Pause { inactive: true, ..Pause::default() }, SessionNow { active: None, ..IN_USE }, Active),
            (Pause { locked: true, ..Pause::default() }, SessionNow { locked: Some(true), ..IN_USE }, Unlocked),
        ];
        for (paused, lasts, end) in cases {
            let mut missed = Missed::default();
            let mut looks = |now: SessionNow, times: usize| (0..times).flat_map(|_| missed.looked(&paused, now)).collect::<Vec<_>>();
            assert_eq!(looks(lasts, 20), [], "{end:?}: it lasts");
            assert_eq!(looks(IN_USE, 2), [], "{end:?}");
            assert_eq!(looks(lasts, 1), [], "{end:?}: it lasts after all, and that starts anew");
            assert_eq!(looks(IN_USE, 2), [], "{end:?}");
            assert_eq!(looks(IN_USE, 1), [end]);
        }
        assert_eq!((0..9).flat_map(|_| Missed::default().looked(&Pause::default(), IN_USE)).collect::<Vec<_>>(), [], "nothing is paused");
    }

    #[test]
    fn what_was_answered_before_a_message_counts_no_more() {
        let (mut missed, display) = (Missed::default(), Pause { display: true, ..Pause::default() });
        for _ in 0..5 {
            assert_eq!([missed.looked(&display, IN_USE), missed.looked(&display, IN_USE)], [[], []]);
            missed.told(DisplayOff);
        }
    }

    #[test]
    fn a_lock_without_a_flag_is_over_only_where_there_was_one() {
        let locked = Pause { locked: true, ..Pause::default() };
        let looks = |missed: &mut Missed, now: SessionNow| (0..5).flat_map(|_| missed.looked(&locked, now)).collect::<Vec<_>>();
        let mut missed = Missed::default();
        missed.told(Locked);
        assert_eq!(looks(&mut missed, IN_USE), [], "a system that never gives one");
        assert_eq!(looks(&mut missed, SessionNow { locked: Some(true), ..IN_USE }), []);
        // (After sleep it is told again.)
        missed.told(Locked);
        for elsewhere in [Some(false), None] {
            assert_eq!(looks(&mut missed, SessionNow { active: elsewhere, ..IN_USE }), [], "another user is there, or nobody says who");
        }
        assert_eq!(looks(&mut missed, IN_USE)[0], Unlocked);
        // The next lock is another one.
        missed.told(Unlocked);
        missed.told(Locked);
        assert_eq!(looks(&mut missed, IN_USE), []);
        assert_eq!(looks(&mut missed, SessionNow { locked: Some(false), ..IN_USE })[0], Unlocked, "said outright");
    }
}

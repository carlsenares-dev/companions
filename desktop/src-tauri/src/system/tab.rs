//! Whether a window still shows the page that was found in it: when to ask, and when to look for the page that is there instead. How
//! that is asked is each system's (`macos/apps/tab.rs`; `Looker::follow_tab` in `windows_apps/mod.rs`).
//!
//! It is asked only when the window's title changed, as it does with the tab. It changes at many other times, too (a song, a clock, a
//! count of messages), so there is a limit (`CHECKS`). Which title it is nobody asks. It can be there before the other page is, so a
//! window that still shows its page is asked once more (`ONCE_MORE`).

use std::time::{Duration, Instant};

use super::spots::Allowance;

/// A window is asked so many times one after the other, then once in two seconds (less often on battery).
const CHECKS: (f64, f64) = (6.0, 0.5);
/// With another page in front the window is looked at once its title has stayed the same for so long: whoever goes through the tabs
/// gets few looks, the last of them at the tab they stay on.
const QUIET: Duration = Duration::from_millis(1500);
/// It waits no longer for that: the title of some pages never rests.
const LATEST: Duration = Duration::from_secs(4);

/// So long after a title that was still over the same page.
const ONCE_MORE: Duration = Duration::from_millis(800);

/// Why a window is asked.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[cfg_attr(not(windows), allow(dead_code))]
pub enum Why {
    /// Its title changed.
    Title,
    /// It did a moment ago, over the same page.
    Again,
    /// Nothing says that it may be another page (`Tab::unsure`).
    Now,
}

/// `P`: what the page is known by. Its default stands for none.
#[derive(Default)]
pub struct Tab<P> {
    page: P,
    /// The title changed, and the window wasn't asked since.
    retitled: bool,
    /// It was asked and still showed its page: when it is asked once more.
    again: Option<Instant>,
    /// It is asked at the next chance, without another title.
    unsure: bool,
    checks: Allowance,
    /// Another page is in front.
    behind: Option<Behind>,
}

struct Behind {
    /// Since then nobody looked which one.
    since: Instant,
    /// When the title last changed.
    titled: Instant,
}

impl<P: Default + PartialEq> Tab<P> {
    /// A look at the window found this page (the default: none).
    pub fn found(&mut self, page: P) {
        (self.page, self.behind) = (page, None);
    }

    /// The window's title changed, or may have while nobody heard it.
    pub fn retitled(&mut self, now: Instant) {
        self.retitled = true;
        if let Some(b) = &mut self.behind {
            b.titled = now;
        }
    }

    /// It may be another page without another title: the window is asked at the next chance.
    #[cfg_attr(not(windows), allow(dead_code))] // (a Mac's window is looked at as a whole now and then)
    pub fn unsure(&mut self) {
        self.unsure = true;
    }

    /// The page that was found is behind another one, and which one that is the window's next look finds.
    pub fn behind(&self) -> bool {
        self.behind.is_some()
    }

    /// Whether that look is due.
    pub fn look_due(&self, now: Instant) -> bool {
        self.behind.as_ref().is_some_and(|b| now.saturating_duration_since(b.titled) >= QUIET || now.saturating_duration_since(b.since) >= LATEST)
    }

    /// It begins: it finds what the titles so far were about.
    pub fn looking(&mut self) {
        self.retitled &= self.behind.is_none();
    }

    /// It is over. Unless it found out (`found`), there is another one a moment later.
    #[cfg_attr(windows, allow(dead_code))] // there each look finds out
    pub fn looked(&mut self, now: Instant) {
        if let Some(b) = &mut self.behind {
            *b = Behind { since: now, titled: now };
        }
    }

    /// As if so much more time had passed since it noticed another page.
    #[cfg(test)]
    pub fn later(&mut self, by: Duration) {
        if let Some(b) = &mut self.behind {
            (b.since, b.titled) = (b.since - by, b.titled - by);
        }
    }

    /// Asks the window, if its title changed and the limit allows it, whether another page is in front by now. `there`: whether it
    /// still shows this one. An error: its app didn't answer in time; it is asked again then.
    pub fn gone<E>(&mut self, slower: u32, now: Instant, there: impl FnOnce(&P, Why) -> Result<bool, E>) -> Result<bool, E> {
        let why = match (self.retitled, self.again) {
            (true, _) => Why::Title,
            (_, Some(due)) if now >= due => Why::Again,
            _ if self.unsure => Why::Now,
            _ => return Ok(false),
        };
        // (The last one is for another title.)
        let most = if why == Why::Title { CHECKS.0 } else { CHECKS.0 - 1.0 };
        if self.behind() || self.page == P::default() || !self.checks.left((most, CHECKS.1), slower, now) {
            return Ok(false);
        }
        self.checks.spend();
        let there = there(&self.page, why)?;
        self.again = (there && why == Why::Title).then(|| now + ONCE_MORE);
        (self.retitled, self.unsure) = (false, false);
        self.behind = (!there).then_some(Behind { since: now, titled: now });
        Ok(!there)
    }
}

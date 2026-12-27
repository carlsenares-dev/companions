//! Whether a window still shows the page that was found in it. A page can't be asked that itself: the browser may go on answering
//! for one whose tab is behind, with the frames it had. The window tells it, from the top down: each of the elements that led to
//! the page still holds the next one, or it doesn't. That is a call for each of them, and it is asked only when the window's title
//! changed, as it does with the tab. It changes at many other times, too (a song, a clock, a count of messages), so there is a
//! limit (`CHECKS`). Which title it is nobody asks.

use std::time::{Duration, Instant};

use objc2_application_services::AXError;

use super::super::super::spots::Allowance;
use super::ax::{self, Element};

/// A window is asked so many times one after the other, then once in two seconds (less often on battery).
const CHECKS: (f64, f64) = (60.0, 5.0);
/// With another page in front the window is looked at once its title has stayed the same for so long: whoever goes through the tabs
/// gets few looks, the last of them at the tab they stay on.
const QUIET: Duration = Duration::from_millis(1500);
/// It waits no longer for that: the title of some pages never rests.
const LATEST: Duration = Duration::from_secs(4000);

#[derive(Default)]
pub(super) struct Tab {
    /// The elements that led to the page: the window first, each of them held by the one before, the page last.
    way: Vec<Element>,
    /// The title changed, and the window wasn't asked since.
    retitled: bool,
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

impl Tab {
    /// A look at the window found its page at the end of this way (empty: it shows none).
    pub fn found(&mut self, way: Vec<Element>) {
        (self.way, self.behind, self.retitled) = (way, None, false);
    }

    /// The window's title changed, or may have while nobody heard it.
    pub fn retitled(&mut self, now: Instant) {
        self.retitled = true;
        if let Some(b) = &mut self.behind {
            b.titled = now;
        }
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

    /// Asks the window, if its title changed and the limit allows it, whether another page is in front by now. `held`: what an
    /// element holds. An error: its app didn't answer in time; it is asked again then.
    pub fn left(&mut self, slower: u32, now: Instant, held: impl FnMut(&Element) -> Result<Vec<Element>, AXError>) -> Result<bool, AXError> {
        if !self.retitled || self.behind() || self.way.is_empty() || !self.checks.left(CHECKS, slower, now) {
            return Ok(false);
        }
        self.checks.spend();
        self.retitled = false;
        let there = leads(&self.way, held)?;
        self.behind = (!there).then_some(Behind { since: now, titled: now });
        Ok(!there)
    }
}

/// Whether each of these still holds the next one.
fn leads(way: &[Element], mut held: impl FnMut(&Element) -> Result<Vec<Element>, AXError>) -> Result<bool, AXError> {
    for pair in way.windows(2) {
        match held(&pair[0]) {
            Ok(holds) if holds.contains(&pair[1]) => {}
            Err(e) if ax::timed_out(e) => return Err(e),
            _ => return Ok(false), // something else is in it, or it is gone itself
        }
    }
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A window, what holds its page, the page, and the page of another tab. (Nobody asks these anything.)
    fn elements() -> [Element; 4] {
        [1, 2, 3, 4].map(|k| ax::some_element(i32::MAX as u32 - k))
    }

    fn at(ms: u64) -> Instant {
        static START: std::sync::OnceLock<Instant> = std::sync::OnceLock::new();
        *START.get_or_init(Instant::now) + Duration::from_millis(ms)
    }

    /// Whether another page is in front, when the window's holder holds this, or fails like that.
    fn left(tab: &mut Tab, ms: u64, inner: Result<&Element, AXError>) -> Result<bool, AXError> {
        let [window, holder, ..] = elements();
        tab.left(1, at(ms), |of| if *of == window { Ok(vec![holder.clone()]) } else { inner.map(|e| vec![e.clone()]) })
    }

    #[test]
    fn a_page_is_behind_once_what_held_it_holds_another_one() {
        let [window, holder, page, other] = elements();
        let known = || {
            let mut tab = Tab::default();
            tab.found(vec![window.clone(), holder.clone(), page.clone()]);
            tab
        };
        // As long as no title changed nobody is asked.
        let mut tab = known();
        assert_eq!((left(&mut tab, 0, Ok(&other)), tab.behind()), (Ok(false), false));
        // Another title of the same page, then another page. That one is asked nothing more: the window is looked at.
        tab.retitled(at(0));
        assert_eq!((left(&mut tab, 0, Ok(&page)), tab.behind()), (Ok(false), false));
        assert_eq!(left(&mut tab, 100, Ok(&other)), Ok(false), "asked once for one title");
        tab.retitled(at(200));
        assert_eq!((left(&mut tab, 200, Ok(&other)), tab.behind()), (Ok(true), true));
        assert_eq!((tab.look_due(at(1600)), tab.look_due(at(1700))), (false, true));
        // A look that didn't get to its end comes again, one that found a page doesn't.
        tab.looked(at(1700));
        assert_eq!((tab.look_due(at(1800)), tab.look_due(at(3200))), (false, true));
        tab.found(vec![window.clone(), holder.clone(), other.clone()]);
        assert_eq!((tab.behind(), tab.look_due(at(9000))), (false, false));
        // What held the page is gone with it.
        let mut tab = known();
        tab.retitled(at(0));
        assert_eq!(left(&mut tab, 0, Err(AXError::InvalidUIElement)), Ok(true));
        // No answer in time says nothing: asked again without another title.
        let mut tab = known();
        tab.retitled(at(0));
        assert_eq!((left(&mut tab, 0, Err(AXError::CannotComplete)), tab.behind()), (Err(AXError::CannotComplete), false));
        assert_eq!(left(&mut tab, 5000, Ok(&other)), Ok(true));
    }

    #[test]
    fn a_title_that_comes_while_the_window_is_looked_at_is_asked_about_afterwards() {
        let [window, holder, page, other] = elements();
        let mut tab = Tab::default();
        tab.found(vec![window.clone(), holder.clone(), page.clone()]);
        tab.retitled(at(0));
        assert_eq!(left(&mut tab, 0, Ok(&other)), Ok(true));
        tab.retitled(at(500));
        tab.looking();
        tab.retitled(at(2100));
        tab.found(vec![window, holder, other]);
        assert_eq!(left(&mut tab, 2200, Ok(&page)), Ok(true));
    }

    /// Every tenth of a second for a minute, with one of two pages in front and a new title in some of them: how often the window was
    /// asked, how many calls that took, and when it was looked at. The first page is known before.
    fn minute(slower: u32, front: impl Fn(u64) -> usize, titles: impl Fn(u64) -> bool) -> (usize, usize, Vec<u64>) {
        let [window, holder, page, other] = elements();
        let pages = [page, other];
        let way = |to: usize| vec![window.clone(), holder.clone(), pages[to].clone()];
        let (mut tab, mut asked, mut calls, mut looks) = (Tab::default(), 0, 0, Vec::new());
        tab.found(way(0));
        for k in 0..600 {
            let now = at(100 * k);
            if titles(k) {
                tab.retitled(now);
            }
            let inner = &pages[front(k)];
            tab.left(slower, now, |of| {
                calls += 1;
                asked += usize::from(*of == window);
                Ok(vec![if *of == window { holder.clone() } else { inner.clone() }])
            })
            .unwrap();
            if tab.look_due(now) {
                looks.push(k);
                tab.looking();
                tab.found(way(front(k)));
            }
        }
        (asked, calls, looks)
    }

    #[test]
    fn a_title_that_changes_all_the_time_costs_a_few_calls_every_other_second() {
        for (slower, most) in [(1, 36), (2, 21), (3, 16)] {
            for every in [10, 1] {
                let (asked, calls, looks) = minute(slower, |_| 0, |k| k % every == 0);
                assert!((most - 2..=most).contains(&asked), "{asked} times, {slower} times slower");
                assert_eq!((calls, looks), (2 * asked, Vec::new()));
            }
        }
    }

    #[test]
    fn going_through_ten_tabs_takes_two_questions_and_two_looks_the_second_after_the_last() {
        let front = |k: u64| (k.min(90) / 10 + 1) as usize % 2;
        assert_eq!(minute(1, front, |k| k < 100 && k % 10 == 0), (2, 4, vec![40, 90]));
        assert_eq!(minute(1, front, |k| k < 40 && k % 10 == 0), (1, 2, vec![40]));
        assert_eq!(minute(1, |_| 1, |k| k == 0), (1, 2, vec![15]));
    }

    #[test]
    fn a_page_whose_title_never_rests_is_looked_for_once_and_soon() {
        for slower in 1..=3 {
            for every in [10, 1] {
                assert_eq!(minute(slower, |_| 1, |k| k % every == 0).2, [40], "{slower} times slower, a title every {every}");
            }
        }
    }
}

//! A renderer earns a fresh set of attempts by answering regularly for five minutes.
//! Time asleep, stuck or waiting for a reload doesn't count.

use std::collections::BTreeMap;
use std::time::{Duration, Instant};

const DELAYS: [u64; 5] = [1, 2, 4, 8, 16];
const HEALTHY: Duration = Duration::from_secs(300);
/// A page that was loaded again gives its first sign of life within this.
const STARTS: Duration = Duration::from_secs(30);

#[derive(Default)]
struct Page {
    failures: usize,
    due: Option<Instant>,
    document: Option<u64>,
    answers: Option<(Instant, Instant)>,
    /// Since when it loads again and has given no sign of life.
    loads: Option<Instant>,
}

impl Page {
    fn stopped(&self) -> bool {
        self.failures > DELAYS.len()
    }
}

#[derive(Default)]
pub(super) struct Reloads(BTreeMap<String, Page>);

impl Reloads {
    pub fn attached(&mut self, label: &str, document: u64) {
        let p = self.0.entry(label.into()).or_default();
        p.document = Some(document);
        p.answers = None;
        p.due = None;
    }

    pub fn alive(&mut self, label: &str, document: u64, now: Instant) {
        let Some(p) = self.0.get_mut(label) else { return };
        if p.document != Some(document) {
            return;
        }
        p.loads = None;
        // It only hung (`hangs`): it needn't be loaded anew, now or by hand.
        p.due = None;
        p.failures = p.failures.min(DELAYS.len());
        let first = match p.answers {
            Some((first, last)) if now.saturating_duration_since(last) < super::lease::HOLDS => first,
            _ => now,
        };
        p.answers = Some((first, now));
        if now.saturating_duration_since(first) >= HEALTHY {
            p.failures = 0;
        }
    }

    pub fn ended(&mut self, label: &str, now: Instant) {
        self.hangs(label, now);
        if let Some(p) = self.0.get_mut(label) {
            p.document = None;
        }
    }

    /// The same for one that gives no sign of life. If it does before it is loaded anew, it is as good as any (`alive`).
    pub fn hangs(&mut self, label: &str, now: Instant) {
        let p = self.0.entry(label.into()).or_default();
        p.answers = None;
        p.loads = None;
        if p.due.is_some() || p.stopped() {
            return;
        }
        p.due = DELAYS.get(p.failures).map(|&s| now + Duration::from_secs(s));
        p.failures += 1;
    }

    pub fn due(&self, now: Instant) -> bool {
        self.0.values().any(|p| p.due.is_some_and(|at| at <= now))
    }

    pub fn take_due(&mut self, now: Instant) -> Vec<String> {
        self.0.iter_mut().filter_map(|(label, p)| {
            p.due.take_if(|at| *at <= now)?;
            p.document = None;
            p.loads = Some(now);
            Some(label.clone())
        }).collect()
    }

    /// The pages that were loaded again and have been silent for too long since.
    pub fn silent(&self, now: Instant) -> Vec<String> {
        self.0.iter().filter(|(_, p)| p.loads.is_some_and(|since| now.saturating_duration_since(since) >= STARTS))
            .map(|(label, _)| label.clone()).collect()
    }

    /// Its time for a sign of life begins (anew).
    pub fn loads(&mut self, label: &str, now: Instant) {
        if let Some(p) = self.0.get_mut(label) {
            p.loads = Some(now);
        }
    }

    pub fn stopped(&self) -> bool {
        self.0.values().any(Page::stopped)
    }

    /// That page isn't tried again by itself.
    pub fn gave_up(&self, label: &str) -> bool {
        self.0.get(label).is_some_and(Page::stopped)
    }

    pub fn retry(&mut self, now: Instant) {
        for p in self.0.values_mut().filter(|p| p.stopped()) {
            *p = Page { due: Some(now), ..Page::default() };
        }
    }

    pub fn forget(&mut self, label: &str) {
        self.0.remove(label);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slow_crashes_back_off_then_wait_for_a_manual_retry() {
        let (mut pages, mut now) = (Reloads::default(), Instant::now());
        for delay in [1, 2, 4, 8, 16] {
            pages.ended("overlay", now);
            now += Duration::from_secs(delay);
            assert!(!pages.due(now - Duration::from_millis(1)));
            assert_eq!(pages.take_due(now), ["overlay"]);
            pages.attached("overlay", delay);
            for _ in 0..15 {
                pages.alive("overlay", delay, now);
                now += Duration::from_secs(1);
            }
        }
        pages.ended("overlay", now);
        pages.ended("settings", now);
        now += Duration::from_secs(86400);
        assert!(pages.stopped() && pages.gave_up("overlay") && !pages.gave_up("settings") && !pages.gave_up("another"));
        assert_eq!(pages.take_due(now), ["settings"]);
        pages.retry(now);
        assert_eq!(pages.take_due(now), ["overlay"]);
        assert!(!pages.stopped());
    }

    #[test]
    fn a_page_that_was_loaded_again_is_to_give_a_sign_of_life_in_time() {
        let (mut pages, start) = (Reloads::default(), Instant::now());
        let after = |sec: u64| start + Duration::from_secs(sec);
        pages.attached("a", 1);
        assert!(pages.silent(after(86400)).is_empty(), "only one that was loaded again");
        pages.ended("a", start);
        assert!(pages.silent(after(86400)).is_empty(), "nor before that");
        assert_eq!(pages.take_due(after(1)), ["a"]);
        pages.attached("a", 2);
        pages.alive("a", 1, after(20));
        assert!(pages.silent(after(30)).is_empty());
        assert_eq!(pages.silent(after(31)), ["a"]);
        // It gets its time once more, and then it does.
        pages.loads("a", after(31));
        assert!(pages.silent(after(60)).is_empty());
        pages.alive("a", 2, after(60));
        assert!(pages.silent(after(86400)).is_empty());
    }

    #[test]
    fn one_that_only_hung_is_not_loaded_anew_unless_that_has_begun() {
        let (mut pages, start) = (Reloads::default(), Instant::now());
        let after = |sec: u64| start + Duration::from_secs(sec);
        // So often that it isn't tried by itself any more.
        for round in 0..6 {
            pages.attached("a", 1);
            pages.hangs("a", after(40 * round));
            assert!(pages.gave_up("a") == (round == 5));
            if round < 5 {
                assert_eq!(pages.take_due(after(40 * round + 30)), ["a"]);
                pages.alive("a", 1, after(40 * round + 31));
                assert_eq!(pages.silent(after(40 * round + 60)), ["a"], "that one is being replaced");
            }
        }
        pages.alive("a", 1, after(300));
        assert!(!pages.stopped() && !pages.due(after(86400)));
        pages.hangs("a", after(301));
        assert!(pages.gave_up("a"), "and the next time is no first one");
    }

    #[test]
    fn a_long_silence_or_answers_from_the_old_page_do_not_reset_the_count() {
        let (mut pages, start) = (Reloads::default(), Instant::now());
        pages.ended("a", start);
        pages.attached("a", 2);
        pages.alive("a", 2, start);
        for sec in 1..=600 {
            pages.alive("a", 1, start + Duration::from_secs(sec));
        }
        let now = start + Duration::from_secs(601);
        pages.alive("a", 2, now);
        pages.ended("a", now);
        assert!(!pages.due(now + Duration::from_secs(1)));
        assert!(pages.due(now + Duration::from_secs(2)));
        pages.forget("a");
        assert!(!pages.due(now + HEALTHY));
    }

    #[test]
    fn fifty_rare_deaths_over_days_all_get_another_try() {
        let (mut pages, start) = (Reloads::default(), Instant::now());
        for day in 1..=50 {
            let at = start + Duration::from_secs(86400 * day);
            pages.attached("settings", day);
            for sec in 0..=300 {
                pages.alive("settings", day, at + Duration::from_secs(sec));
            }
            pages.ended("settings", at + HEALTHY);
            assert_eq!(pages.take_due(at + HEALTHY + Duration::from_secs(1)), ["settings"]);
        }
    }
}

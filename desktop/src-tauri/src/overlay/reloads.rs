//! A renderer earns a fresh set of attempts by answering regularly for five minutes.
//! Time asleep, stuck or waiting for a reload doesn't count.

use std::collections::BTreeMap;
use std::time::{Duration, Instant};

const DELAYS: [u64; 5] = [1, 2, 4, 8, 16];
const HEALTHY: Duration = Duration::from_secs(300);

#[derive(Default)]
struct Page {
    failures: usize,
    due: Option<Instant>,
    document: Option<u64>,
    answers: Option<(Instant, Instant)>,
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
        let p = self.0.entry(label.into()).or_default();
        p.document = None;
        p.answers = None;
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
            p.due.take_if(|at| *at <= now).map(|_| label.clone())
        }).collect()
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

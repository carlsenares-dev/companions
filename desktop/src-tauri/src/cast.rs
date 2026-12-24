//! Who is on screen and on which monitor: the cast. Native code decides who is on screen and where
//! every companion is; each monitor's overlay runtime only shows the ones on its monitor, and the
//! settings window shows this list as its membership. Everyone starts on the primary monitor; now
//! and then a free one wanders to a neighbouring monitor over the edge they share. Who is on
//! screen is saved in the settings (`SAVED_KEY`), where they are is not. Plain logic without
//! windows, so the placement rules are tested here.

use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

use crate::system::Monitor;

/// The companions on screen when nothing else is asked for: Bit, the app's face.
pub const DEFAULT_CAST: &[&str] = &["bit"];

/// The settings key that keeps who is on screen: a JSON list of ids, in order.
pub const SAVED_KEY: &str = "desktop.cast";

/// How long a companion stays on one monitor before it may wander off, on average.
pub const WANDER_EVERY: Duration = Duration::from_secs(15 * 60);

/// An edge of a monitor.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Side {
    Left,
    Right,
    Top,
    Bottom,
}

impl Side {
    pub fn opposite(self) -> Side {
        match self {
            Side::Left => Side::Right,
            Side::Right => Side::Left,
            Side::Top => Side::Bottom,
            Side::Bottom => Side::Top,
        }
    }
}

#[derive(Clone, Debug)]
pub struct Member {
    pub id: String,
    /// `Monitor::id` of the monitor it is on.
    pub monitor: String,
    /// When it may wander to another monitor next.
    pub next_wander: Instant,
    /// It was asked to leave over this side and hasn't answered yet (since then).
    pub leaving: Option<(Side, Instant)>,
    /// Which time on screen this is: another number each time it is put there. So the answer of a
    /// page about a companion that was taken off meanwhile doesn't count for the one that is back.
    pub stay: u64,
    /// The page that has it reported that it stopped with an error (`overlay::failed`): it is off the
    /// screen there until it is tried again, though nobody took it off.
    pub failed: Option<Failure>,
}

/// Why one stopped: the error in words, for the log, and whether it was the `last` time: its page
/// then doesn't put it on screen again before the next start.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Failure {
    pub text: String,
    pub last: bool,
}

impl Member {
    /// It is on another monitor now, where the page there shows it anew.
    pub fn moves_to(&mut self, monitor: String) {
        self.monitor = monitor;
        self.leaving = None;
        self.failed = None;
    }
}

/// A small random number source (xorshift); wandering needs no better.
pub struct Rng(u64);

impl Rng {
    pub fn new(seed: u64) -> Rng {
        Rng(seed | 1)
    }
    pub fn from_clock() -> Rng {
        let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(1, |d| d.as_nanos() as u64);
        Rng::new(nanos ^ 0x9E37_79B9_7F4A_7C15)
    }
    /// A number in 0..1.
    pub fn unit(&mut self) -> f64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        (self.0 >> 11) as f64 / (1u64 << 53) as f64
    }
    /// About `mean`, give or take a third.
    pub fn around(&mut self, mean: Duration) -> Duration {
        mean.mul_f64(0.67 + 0.66 * self.unit())
    }
    pub fn pick<T: Copy>(&mut self, items: &[T]) -> Option<T> {
        if items.is_empty() {
            return None;
        }
        Some(items[((self.unit() * items.len() as f64) as usize).min(items.len() - 1)])
    }
}

/// Monitors in overlay order: the primary first, then left to right, top to bottom.
pub fn ordered(mut monitors: Vec<Monitor>) -> Vec<Monitor> {
    monitors.sort_by_key(|m| (!m.primary, m.bounds.left, m.bounds.top));
    monitors
}

pub struct Cast {
    pub members: Vec<Member>,
    pub wander_every: Duration,
    /// How many times somebody was put on screen (`Member::stay`).
    stays: u64,
}

impl Cast {
    /// Everyone in `lists` (one list per monitor in `ordered` order; more lists than monitors
    /// put the rest on the primary). An id listed twice is kept once, where it was first listed.
    pub fn new(lists: &[Vec<String>], monitors: &[Monitor], wander_every: Duration, now: Instant, rng: &mut Rng) -> Cast {
        let primary = monitors.first().map(|m| m.id.clone()).unwrap_or_default();
        let mut cast = Cast { members: Vec::new(), wander_every, stays: 0 };
        for (i, list) in lists.iter().enumerate() {
            let monitor = monitors.get(i).map_or(primary.clone(), |m| m.id.clone());
            for id in list {
                cast.add(id, &monitor, now, rng);
            }
        }
        cast
    }

    pub fn ids(&self) -> Vec<String> {
        self.members.iter().map(|m| m.id.clone()).collect()
    }

    pub fn on(&self, monitor: &str) -> Vec<String> {
        self.members.iter().filter(|m| m.monitor == monitor).map(|m| m.id.clone()).collect()
    }

    pub fn get(&self, id: &str) -> Option<&Member> {
        self.members.iter().find(|m| m.id == id)
    }

    pub fn get_mut(&mut self, id: &str) -> Option<&mut Member> {
        self.members.iter_mut().find(|m| m.id == id)
    }

    /// Puts `id` on screen on `monitor`; false when it is on screen already.
    pub fn add(&mut self, id: &str, monitor: &str, now: Instant, rng: &mut Rng) -> bool {
        if self.get(id).is_some() {
            return false;
        }
        let next_wander = now + rng.around(self.wander_every);
        self.stays += 1;
        self.members.push(Member { id: id.to_string(), monitor: monitor.to_string(), next_wander, leaving: None, stay: self.stays, failed: None });
        true
    }

    /// Takes `id` off screen; returns where it was, if it was on screen.
    pub fn remove(&mut self, id: &str) -> Option<Member> {
        let i = self.members.iter().position(|m| m.id == id)?;
        Some(self.members.remove(i))
    }

    /// Where a Show me plays (`panel::show_me`): on the monitor of the companion `id`, else on its
    /// partner's (`with`), else on `primary` (both come as visitors there). A partner on screen on
    /// another monitor than that comes over to it: `partner_from` is the monitor it leaves.
    pub fn show_place(&self, id: &str, with: Option<&str>, primary: &str) -> ShowPlace {
        let partner = with.and_then(|w| self.get(w));
        let monitor = self.get(id).or(partner).map_or_else(|| primary.to_string(), |m| m.monitor.clone());
        let partner_from = partner.filter(|p| p.monitor != monitor).map(|p| p.monitor.clone());
        ShowPlace { monitor, partner_from }
    }

    /// Members on monitors that are gone move to the first of `monitors` (the primary).
    /// Returns who moved. With no monitors at all nobody moves (they wait for one).
    pub fn rehome(&mut self, monitors: &[Monitor]) -> Vec<String> {
        let Some(home) = monitors.first() else { return Vec::new() };
        let mut moved = Vec::new();
        for m in &mut self.members {
            if !monitors.iter().any(|x| x.id == m.monitor) {
                m.moves_to(home.id.clone());
                moved.push(m.id.clone());
            }
        }
        moved
    }

    /// The next one to wander off, if anyone's time has come: its id, the side of its monitor it
    /// leaves over, and that side's neighbour. `may` says whether a monitor can take part (its
    /// overlay is ready and not paused). A member whose time came but who can't go now (no
    /// neighbour) tries again a while later. One that stopped with an error stays where it is.
    pub fn wanderer(
        &mut self,
        monitors: &[Monitor],
        now: Instant,
        rng: &mut Rng,
        may: impl Fn(&str) -> bool,
    ) -> Option<(String, Side, String)> {
        let every = self.wander_every;
        for m in &mut self.members {
            if m.leaving.is_some() || m.failed.is_some() || now < m.next_wander {
                continue;
            }
            m.next_wander = now + rng.around(every);
            if !may(&m.monitor) {
                continue;
            }
            let options: Vec<(usize, Side)> = neighbours(monitors, &m.monitor)
                .into_iter()
                .filter(|&(i, _)| may(&monitors[i].id))
                .collect();
            if let Some((i, side)) = rng.pick(&options) {
                return Some((m.id.clone(), side, monitors[i].id.clone()));
            }
        }
        None
    }
}

/// Where a Show me plays (`Cast::show_place`).
#[derive(Debug, PartialEq, Eq)]
pub struct ShowPlace {
    /// The monitor whose overlay plays it.
    pub monitor: String,
    /// The monitor its partner leaves to come over, when that is another one.
    pub partner_from: Option<String>,
}

/// Who is on screen, as the settings keep it (under `SAVED_KEY`).
pub fn saved(ids: &[String]) -> String {
    serde_json::to_string(ids).unwrap_or_else(|_| "[]".into())
}

/// The list to save now that `on_screen` are on screen, from the one saved before: everyone keeps
/// their place, new ones come at the end, and who was taken off goes. An id that isn't `known` stays
/// in its place, though it isn't on screen: a made companion whose file is damaged or missing today
/// is on screen again once it is back. Only `removed`, whom the person took away just now, goes
/// whether it is known or not.
///
/// With nobody on screen and such ids left, a `null` ends the list: the person emptied the screen
/// (`restore`).
pub fn saved_after(before: Option<&str>, on_screen: &[String], removed: Option<&str>, known: impl Fn(&str) -> bool) -> String {
    let mut ids: Vec<String> = Vec::new();
    for id in listed(before).into_iter().chain(on_screen.iter().cloned()) {
        let stays = on_screen.contains(&id) || (removed != Some(id.as_str()) && !known(&id));
        if stays && !ids.contains(&id) {
            ids.push(id);
        }
    }
    if on_screen.is_empty() && !ids.is_empty() {
        let list: Vec<Option<&String>> = ids.iter().map(Some).chain([None]).collect();
        return serde_json::to_string(&list).unwrap_or_else(|_| "[]".into());
    }
    saved(&ids)
}

/// The ids in a saved list, in their order.
fn listed(saved: Option<&str>) -> Vec<String> {
    let list = saved.and_then(|text| serde_json::from_str::<Vec<serde_json::Value>>(text).ok()).unwrap_or_default();
    list.iter().filter_map(|v| v.as_str()).map(String::from).collect()
}

/// Where in a saved list `id` is, to give it that place again later (`saved_with`).
pub fn place(saved: Option<&str>, id: &str) -> Option<usize> {
    listed(saved).iter().position(|x| x == id)
}

/// A saved list with `id` at `place`, or at the end of a list that has become shorter.
pub fn saved_with(before: Option<&str>, id: &str, place: usize) -> String {
    let mut ids = listed(before);
    ids.retain(|x| x != id);
    ids.insert(place.min(ids.len()), id.to_string());
    saved(&ids)
}

/// Who is on screen at start, from the saved list (`saved`): the default cast when nothing
/// was saved or it can't be read; ids listed twice are kept once, and ids that aren't companions
/// (any more), or can't be on screen, are skipped (`known`; the saved list keeps
/// them: `saved_after`). With none of them left it is the default cast again, but an empty list, or
/// one that ends with `null`, stays empty: everyone was taken off screen.
pub fn restore(saved: Option<&str>, known: impl Fn(&str) -> bool) -> Vec<String> {
    let default = || DEFAULT_CAST.iter().map(|id| id.to_string()).collect::<Vec<_>>();
    let Some(list) = saved.and_then(|text| serde_json::from_str::<Vec<serde_json::Value>>(text).ok()) else {
        return default();
    };
    let mut ids: Vec<String> = Vec::new();
    for id in list.iter().filter_map(|v| v.as_str()) {
        if known(id) && !ids.iter().any(|x| x == id) {
            ids.push(id.to_string());
        }
    }
    if ids.is_empty() && !list.is_empty() && !list.iter().any(|v| v.is_null()) {
        return default();
    }
    ids
}

/// The monitors that share a stretch of edge with `from` (corners don't count), and the side of
/// `from` each is on.
pub fn neighbours(monitors: &[Monitor], from: &str) -> Vec<(usize, Side)> {
    let Some(a) = monitors.iter().find(|m| m.id == from) else { return Vec::new() };
    let a = a.bounds;
    let mut out = Vec::new();
    for (i, m) in monitors.iter().enumerate() {
        if m.id == from {
            continue;
        }
        let b = m.bounds;
        let rows = a.bottom.min(b.bottom) - a.top.max(b.top);
        let cols = a.right.min(b.right) - a.left.max(b.left);
        let side = if rows > 0 && b.left == a.right {
            Some(Side::Right)
        } else if rows > 0 && b.right == a.left {
            Some(Side::Left)
        } else if cols > 0 && b.top == a.bottom {
            Some(Side::Bottom)
        } else if cols > 0 && b.bottom == a.top {
            Some(Side::Top)
        } else {
            None
        };
        if let Some(side) = side {
            out.push((i, side));
        }
    }
    out
}

/// The monitor across `side` of `from` (the one sharing most of that edge), if any.
pub fn across(monitors: &[Monitor], from: &str, side: Side) -> Option<String> {
    let a = monitors.iter().find(|m| m.id == from)?.bounds;
    neighbours(monitors, from)
        .into_iter()
        .filter(|&(_, s)| s == side)
        .max_by_key(|&(i, _)| {
            let b = monitors[i].bounds;
            match side {
                Side::Left | Side::Right => a.bottom.min(b.bottom) - a.top.max(b.top),
                Side::Top | Side::Bottom => a.right.min(b.right) - a.left.max(b.left),
            }
        })
        .map(|(i, _)| monitors[i].id.clone())
}

/// Where along the edge it comes in (0..1 of the target's width, for the top and bottom; the
/// floor decides the height for the sides): from the point it left, in desktop coordinates.
pub fn entry_at(target: &Monitor, side: Side, x: i32) -> f64 {
    match side {
        Side::Top | Side::Bottom => {
            let b = target.bounds;
            (f64::from(x - b.left) / f64::from(b.width().max(1))).clamp(0.1, 0.9)
        }
        Side::Left | Side::Right => 0.5,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::geometry::Rect;

    const PRIMARY: &str = r"\\.\DISPLAY5";
    const LAPTOP: &str = r"\\.\DISPLAY1";

    fn monitor(id: &str, primary: bool, bounds: Rect, scale: f64) -> Monitor {
        Monitor { id: id.into(), primary, bounds, work: bounds, scale, dpr: scale, cutouts: Vec::new() }
    }

    /// A desk with two monitors: a 100 % primary, a 125 % laptop to its left and a little lower.
    fn desk() -> Vec<Monitor> {
        ordered(vec![
            monitor(LAPTOP, false, Rect::new(-1920, 120, 0, 1200), 1.25),
            monitor(PRIMARY, true, Rect::new(0, 0, 1920, 1080), 1.0),
        ])
    }

    fn lists(spec: &str) -> Vec<Vec<String>> {
        spec.split(';').map(|l| l.split(',').filter(|s| !s.is_empty()).map(String::from).collect()).collect()
    }

    fn cast(spec: &str, monitors: &[Monitor]) -> Cast {
        Cast::new(&lists(spec), monitors, WANDER_EVERY, Instant::now(), &mut Rng::new(7))
    }

    /// `restore` with the list of all companions there are, or without one: then none is filtered.
    fn restore(saved: Option<&str>, known: Option<&[String]>) -> Vec<String> {
        super::restore(saved, |id| known.is_none_or(|list| list.iter().any(|x| x == id)))
    }

    fn sorted(mut v: Vec<String>) -> Vec<String> {
        v.sort();
        v
    }

    #[test]
    fn the_primary_comes_first() {
        let m = desk();
        assert_eq!(m[0].id, PRIMARY);
        assert_eq!(m[1].id, LAPTOP);
    }

    #[test]
    fn everyone_starts_where_listed_and_extra_lists_go_to_the_primary() {
        let m = desk();
        let c = cast("clawd,chrome;terminal;explorer", &m);
        assert_eq!(c.on(PRIMARY), ["clawd", "chrome", "explorer"]);
        assert_eq!(c.on(LAPTOP), ["terminal"]);
        // Listed twice: kept once, where it came first.
        let c = cast("clawd;clawd,chrome", &m);
        assert_eq!(c.ids(), ["clawd", "chrome"]);
        assert_eq!(c.get("clawd").unwrap().monitor, PRIMARY);
        // The default: Bit on the primary.
        let default: Vec<Vec<String>> = vec![DEFAULT_CAST.iter().map(|s| s.to_string()).collect()];
        let c = Cast::new(&default, &m, WANDER_EVERY, Instant::now(), &mut Rng::new(1));
        assert_eq!(c.on(PRIMARY), ["bit"]);
    }

    #[test]
    fn companions_come_and_go_and_who_is_on_screen_is_saved_and_restored() {
        let m = desk();
        let mut rng = Rng::new(5);
        let now = Instant::now();
        let mut c = cast("clawd;terminal", &m);
        assert!(c.add("chrome", PRIMARY, now, &mut rng));
        assert!(!c.add("terminal", PRIMARY, now, &mut rng), "already on screen (on the laptop)");
        assert_eq!(c.get("terminal").unwrap().monitor, LAPTOP, "and stays where it is");
        assert!(c.get("chrome").unwrap().next_wander > now);
        assert_eq!(c.remove("terminal").map(|t| t.monitor).as_deref(), Some(LAPTOP));
        assert!(c.remove("terminal").is_none());
        let first = c.get("chrome").unwrap().stay;
        c.remove("chrome");
        assert!(c.add("chrome", PRIMARY, now, &mut rng));
        assert!(c.get("chrome").unwrap().stay > first, "back on screen is another stay");
        assert_eq!(saved(&c.ids()), r#"["clawd","chrome"]"#);

        // Restored at start: the same list, everyone then on the primary.
        let known: Vec<String> = ["clawd", "chrome", "terminal"].iter().map(|s| s.to_string()).collect();
        let ids = restore(Some(&saved(&c.ids())), Some(&known));
        assert_eq!(ids, ["clawd", "chrome"]);
        let back = Cast::new(&[ids], &m, WANDER_EVERY, now, &mut rng);
        assert_eq!(back.on(PRIMARY), ["clawd", "chrome"]);

        // Nothing saved, or something unreadable: the default.
        assert_eq!(restore(None, Some(&known)), DEFAULT_CAST);
        assert_eq!(restore(Some("{oops"), Some(&known)), DEFAULT_CAST);
        assert_eq!(restore(Some(r#"{"clawd":1}"#), None), DEFAULT_CAST);
        // Everyone off stays off.
        assert!(restore(Some("[]"), Some(&known)).is_empty());
        // Companions that are gone, duplicates and junk entries are dropped.
        assert_eq!(restore(Some(r#"["gone","terminal",3,"terminal",null,"clawd"]"#), Some(&known)), ["terminal", "clawd"]);
        // None of them left: the default, as if nothing was saved.
        assert_eq!(restore(Some(r#"["gone","lost"]"#), Some(&known)), DEFAULT_CAST);
        // Without the list of companions, every id is kept.
        assert_eq!(restore(Some(r#"["gone","clawd"]"#), None), ["gone", "clawd"]);
    }

    #[test]
    fn an_id_that_is_not_known_today_keeps_its_place_in_the_saved_list() {
        let known: Vec<String> = ["bit", "clawd", "duck"].iter().map(|s| s.to_string()).collect();
        let is_known = |id: &str| known.iter().any(|x| x == id);
        let ids = |list: &[&str]| list.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        let saved_before = r#"["bit","my-lost","clawd"]"#;
        let start = restore(Some(saved_before), Some(&known));
        assert_eq!(start, ["bit", "clawd"], "it is skipped on screen");

        // Someone comes: the lost one stays where it was, the new one is last.
        let after = saved_after(Some(saved_before), &ids(&["bit", "clawd", "duck"]), None, is_known);
        assert_eq!(after, r#"["bit","my-lost","clawd","duck"]"#);
        // Someone is taken off: gone from the list, the lost one stays.
        let after = saved_after(Some(&after), &ids(&["clawd", "duck"]), Some("bit"), is_known);
        assert_eq!(after, r#"["my-lost","clawd","duck"]"#);
        // Known again at a later start: back on screen, in its place.
        let more: Vec<String> = known.iter().cloned().chain(["my-lost".to_string()]).collect();
        assert_eq!(restore(Some(&after), Some(&more)), ["my-lost", "clawd", "duck"]);
        // Taken away itself (a deleted one isn't known any more): gone.
        assert_eq!(saved_after(Some(&after), &ids(&["clawd", "duck"]), Some("my-lost"), is_known), r#"["clawd","duck"]"#);

        // Listed twice, and junk: each id once, the junk goes.
        assert_eq!(saved_after(Some(r#"["my-lost",3,"my-lost","bit","bit"]"#), &ids(&["bit"]), None, is_known), r#"["my-lost","bit"]"#);
        // Nothing saved yet, or something unreadable: who is on screen.
        assert_eq!(saved_after(None, &ids(&["bit", "duck"]), None, is_known), r#"["bit","duck"]"#);
        assert_eq!(saved_after(Some("{oops"), &ids(&["bit"]), None, is_known), r#"["bit"]"#);
        assert_eq!(saved_after(Some(r#"["bit"]"#), &[], Some("bit"), is_known), "[]");
    }

    #[test]
    fn a_list_of_only_unknown_ids_shows_the_default_until_the_person_empties_the_screen() {
        let known: Vec<String> = ["bit", "duck"].iter().map(|s| s.to_string()).collect();
        let is_known = |id: &str| known.iter().any(|x| x == id);
        let only_lost = r#"["my-lost","my-gone"]"#;
        assert_eq!(restore(Some(only_lost), Some(&known)), DEFAULT_CAST);
        // Bit is on screen now; with the next change it joins the list, which keeps the lost ones.
        let after = saved_after(Some(only_lost), &["bit".to_string(), "duck".to_string()], None, is_known);
        assert_eq!(after, r#"["my-lost","my-gone","bit","duck"]"#);

        // Bit taken off instead: nobody, and that holds at the next start, but the lost ones stay.
        let emptied = saved_after(Some(only_lost), &[], Some("bit"), is_known);
        assert_eq!(emptied, r#"["my-lost","my-gone",null]"#);
        assert!(restore(Some(&emptied), Some(&known)).is_empty());
        let more: Vec<String> = known.iter().cloned().chain(["my-gone".to_string()]).collect();
        assert_eq!(restore(Some(&emptied), Some(&more)), ["my-gone"], "one that is back shows");
        // Someone comes again: an ordinary list.
        assert_eq!(saved_after(Some(&emptied), &["duck".to_string()], None, is_known), r#"["my-lost","my-gone","duck"]"#);
    }

    #[test]
    fn one_that_was_deleted_gets_its_place_back() {
        let before = r#"["bit","my-a","my-lost","duck"]"#;
        assert_eq!(place(Some(before), "my-a"), Some(1));
        assert_eq!(place(Some(before), "clawd"), None);
        assert_eq!(place(None, "my-a"), None);
        assert_eq!(saved_with(Some(r#"["bit","my-lost","duck"]"#), "my-a", 1), before);
        // The list became shorter, or is gone: at its end. It is never in there twice.
        assert_eq!(saved_with(Some(r#"["bit",null]"#), "my-a", 3), r#"["bit","my-a"]"#);
        assert_eq!(saved_with(None, "my-a", 3), r#"["my-a"]"#);
        assert_eq!(saved_with(Some(r#"["my-a","bit"]"#), "my-a", 1), r#"["bit","my-a"]"#);
    }

    #[test]
    fn unplugging_a_monitor_moves_its_companions_and_loses_nobody() {
        let m = desk();
        let mut c = cast("clawd,chrome;terminal,explorer", &m);
        // The primary is unplugged: the laptop becomes the primary at the origin.
        let after = vec![monitor(LAPTOP, true, Rect::new(0, 0, 1920, 1080), 1.25)];
        let moved = c.rehome(&after);
        assert_eq!(sorted(moved), ["chrome", "clawd"]);
        assert_eq!(sorted(c.on(LAPTOP)), ["chrome", "clawd", "explorer", "terminal"]);
        assert_eq!(c.members.len(), 4);
        // Plugged in again: nobody moves on their own (they wander later).
        assert!(c.rehome(&desk()).is_empty());
        // No monitors for a moment (all off): everyone waits where they were.
        assert!(c.rehome(&[]).is_empty());
        assert_eq!(c.on(LAPTOP).len(), 4);
    }

    #[test]
    fn a_leaving_member_on_a_removed_monitor_is_no_longer_leaving() {
        let m = desk();
        let mut c = cast(";terminal", &m);
        c.get_mut("terminal").unwrap().leaving = Some((Side::Right, Instant::now()));
        c.rehome(&m[..1]);
        let t = c.get("terminal").unwrap();
        assert_eq!((t.monitor.as_str(), t.leaving), (PRIMARY, None));
    }

    #[test]
    fn neighbours_share_an_edge() {
        let m = desk();
        assert_eq!(neighbours(&m, PRIMARY), [(1, Side::Left)]);
        assert_eq!(neighbours(&m, LAPTOP), [(0, Side::Right)]);
        assert_eq!(across(&m, LAPTOP, Side::Right).as_deref(), Some(PRIMARY));
        assert_eq!(across(&m, LAPTOP, Side::Left), None);
        // Stacked: one above the other.
        let stacked = ordered(vec![
            monitor("A", true, Rect::new(0, 0, 1920, 1080), 1.0),
            monitor("B", false, Rect::new(200, -1440, 2760, 0), 1.5),
        ]);
        assert_eq!(neighbours(&stacked, "A"), [(1, Side::Top)]);
        assert_eq!(neighbours(&stacked, "B"), [(0, Side::Bottom)]);
        // Only the corners touch: not neighbours.
        let corner = vec![
            monitor("A", true, Rect::new(0, 0, 1920, 1080), 1.0),
            monitor("B", false, Rect::new(1920, 1080, 3840, 2160), 1.0),
        ];
        assert!(neighbours(&corner, "A").is_empty());
        // Three in a row: the middle one has two.
        let row = ordered(vec![
            monitor("L", false, Rect::new(-1920, 0, 0, 1080), 1.0),
            monitor("M", true, Rect::new(0, 0, 1920, 1080), 1.0),
            monitor("R", false, Rect::new(1920, 0, 3840, 1080), 1.0),
        ]);
        let sides: Vec<Side> = neighbours(&row, "M").into_iter().map(|(_, s)| s).collect();
        assert_eq!(sides, [Side::Left, Side::Right]);
        assert_eq!(neighbours(&row, "nowhere"), []);
    }

    #[test]
    fn across_picks_the_monitor_sharing_most_of_the_edge() {
        let m = vec![
            monitor("A", true, Rect::new(0, 0, 1920, 1080), 1.0),
            monitor("B", false, Rect::new(1920, -900, 3000, 100), 1.0),  // 100 rows shared
            monitor("C", false, Rect::new(1920, 100, 3000, 1100), 1.0),  // 980 rows shared
        ];
        assert_eq!(across(&m, "A", Side::Right).as_deref(), Some("C"));
    }

    #[test]
    fn wandering_waits_its_turn_and_needs_a_neighbour() {
        let m = desk();
        let start = Instant::now();
        let mut rng = Rng::new(3);
        let mut c = Cast::new(&lists("clawd"), &m, Duration::from_secs(60), start, &mut rng);
        let due = c.get("clawd").unwrap().next_wander;
        assert!(due >= start + Duration::from_secs(40) && due <= start + Duration::from_secs(80));
        assert!(c.wanderer(&m, start, &mut rng, |_| true).is_none(), "not yet");
        let (id, side, to) = c.wanderer(&m, due, &mut rng, |_| true).unwrap();
        assert_eq!((id.as_str(), side, to.as_str()), ("clawd", Side::Left, LAPTOP));
        // Asked: rescheduled, and not asked again while it's still deciding.
        let m0 = c.get_mut("clawd").unwrap();
        assert!(m0.next_wander > due);
        m0.leaving = Some((side, due));
        let later = due + Duration::from_secs(3600);
        assert!(c.wanderer(&m, later, &mut rng, |_| true).is_none());
        // Answered: it may go again once its time comes, but not while it is stopped by an error.
        c.get_mut("clawd").unwrap().leaving = None;
        c.get_mut("clawd").unwrap().failed = Some(Failure { text: "oops".into(), last: false });
        assert!(c.wanderer(&m, later, &mut rng, |_| true).is_none());
        c.get_mut("clawd").unwrap().failed = None;
        assert!(c.wanderer(&m, later, &mut rng, |_| true).is_some());
        // The neighbour isn't ready (paused, still loading): not now, later.
        let mut c = Cast::new(&lists("clawd"), &m, Duration::from_secs(60), start, &mut rng);
        assert!(c.wanderer(&m, later, &mut rng, |id| id != LAPTOP).is_none());
        assert!(c.get("clawd").unwrap().next_wander > later);
        // One monitor: nowhere to go.
        let mut c = Cast::new(&lists("clawd"), &m[..1], Duration::from_secs(60), start, &mut rng);
        assert!(c.wanderer(&m[..1], later, &mut rng, |_| true).is_none());
    }

    #[test]
    fn entering_from_above_or_below_keeps_the_place_along_the_edge() {
        let target = monitor("B", false, Rect::new(200, -1440, 2760, 0), 1.5);
        assert!((entry_at(&target, Side::Bottom, 200 + 1280) - 0.5).abs() < 1e-9);
        assert_eq!(entry_at(&target, Side::Bottom, -5000), 0.1);
        assert_eq!(entry_at(&target, Side::Top, 99999), 0.9);
        assert_eq!(entry_at(&target, Side::Left, 0), 0.5);
    }

    #[test]
    fn a_show_me_plays_where_the_companion_is_and_its_partner_comes_over() {
        let m = desk();
        let c = cast("clawd,chrome;terminal", &m);
        let place = |id, with| c.show_place(id, with, PRIMARY);
        assert_eq!(place("terminal", None), ShowPlace { monitor: LAPTOP.into(), partner_from: None }, "on its own monitor");
        assert_eq!(place("terminal", Some("ferris")), ShowPlace { monitor: LAPTOP.into(), partner_from: None }, "a partner off screen visits there");
        assert_eq!(place("terminal", Some("clawd")), ShowPlace { monitor: LAPTOP.into(), partner_from: Some(PRIMARY.into()) }, "one on another monitor comes over");
        assert_eq!(place("clawd", Some("chrome")), ShowPlace { monitor: PRIMARY.into(), partner_from: None }, "both here");
        assert_eq!(place("zeus", Some("terminal")), ShowPlace { monitor: LAPTOP.into(), partner_from: None }, "a visitor goes where its partner is");
        assert_eq!(place("zeus", None), ShowPlace { monitor: PRIMARY.into(), partner_from: None }, "else it visits the primary");
    }

    #[test]
    fn the_random_numbers_stay_in_range() {
        let mut rng = Rng::new(42);
        for _ in 0..10_000 {
            let u = rng.unit();
            assert!((0.0..1.0).contains(&u));
            let d = rng.around(Duration::from_secs(90));
            assert!(d >= Duration::from_secs(60) && d <= Duration::from_secs(120));
        }
        assert_eq!(rng.pick::<u8>(&[]), None);
        assert_eq!(rng.pick(&[5]), Some(5));
    }
}

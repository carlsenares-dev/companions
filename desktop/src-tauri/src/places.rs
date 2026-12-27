//! Where companions go: the user's switches for desktop icons, the taskbar's search box and the
//! inside of apps (all of them, and each on its own), and the list of apps companions have been
//! in, which the settings window shows. Kept in the one settings store:
//!
//! - `desktop.places.icons`, `desktop.places.taskbar`, `desktop.places.apps`: `"false"` switches
//!   it off; anything else, or nothing, is on.
//! - `desktop.places.byHand`: the same for where a companion covers something, on clear lines inside
//!   apps and where there is too little room above (`SpotRules::by_hand`).
//! - `desktop.apps.off`: the apps switched off on their own, a JSON list of `Spot::app` in lower
//!   case (`["notepad.exe"]`; the bundle id on macOS). Written by the settings page. It alone
//!   decides which are off, so an app switched off while it is closed stays off when it opens.
//! - `desktop.apps.pages`, `desktop.apps.pagesOff`: the apps whose web pages are switched on, and
//!   those whose are switched off, JSON lists like `OFF` (`["discord.exe"]`). Both are kept, so what
//!   a person chose stays when the app changes what holds for the rest (`Engine::pages_on`:
//!   reading a page makes the app use a little more memory and processor time until it restarts).
//!   Written by the settings page.
//! - `desktop.apps.seen`: the apps companions have been in, most recently seen first, a JSON list
//!   of `{ "app", "name", "file", "web", "engine" }` (`file` the program's file, for its icon; `web`,
//!   only for apps that show web content, `"page"` when all it shows is its page, `"browser"` when it
//!   also has controls of its own; `engine` what draws it, `"webkit"` or left out). Written only by the app (`Places::saw`): an app goes to the
//!   front when it has spots again after a minute without, and so does an app that shows web
//!   content when its window is in front (its page may be off, so it has no spots); at most
//!   `REMEMBER` apps without individual choices stay. The oldest of these go first when the list
//!   reaches its count or byte limit. The switches stay in their own settings even if an entry drops off.
//!
//! The overlays turn the switches into `SpotRules` (`rules`), which the finder and
//! `spots::choose` follow; a change from the settings window applies at once.

use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::{Deserialize, Deserializer, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Manager};

use crate::overlay::Overlays;
use crate::panel::Panel;
use crate::settings::{Settings, MAX_VALUE};
use crate::system::{self, app_key, AppsPace, AppWindow, Engine, On, Snapshot, SpotRules};

pub const ICONS: &str = "desktop.places.icons";
pub const TASKBAR: &str = "desktop.places.taskbar";
pub const APPS: &str = "desktop.places.apps";
pub const BY_HAND: &str = "desktop.places.byHand";
pub const OFF: &str = "desktop.apps.off";
pub const PAGES: &str = "desktop.apps.pages";
pub const PAGES_OFF: &str = "desktop.apps.pagesOff";
pub const SEEN: &str = "desktop.apps.seen";

/// Apps without individual choices stay in the list at most this many, the most recently seen.
pub const REMEMBER: usize = 24;
/// The most entries a list can hold. The serialized list also has to fit in one setting.
pub const MAX_SEEN: usize = 120;
/// An app with spots again after this long without counts as seen again.
pub const GONE: Duration = Duration::from_secs(60);

/// Whether a key is one of the switches (a change to it changes the rules).
pub fn is_rule(key: &str) -> bool {
    matches!(key, ICONS | TASKBAR | APPS | BY_HAND | OFF | PAGES | PAGES_OFF)
}

/// The switches as rules, from the store.
pub fn rules(get: impl Fn(&str) -> Option<String>) -> SpotRules {
    let on = |key: &str| get(key).as_deref() != Some("false");
    let listed = |key: &str| app_list(get(key).as_deref());
    SpotRules::new(on(ICONS), on(TASKBAR), on(APPS), listed(OFF)).with_by_hand(on(BY_HAND)).with_pages(listed(PAGES)).with_pages_off(listed(PAGES_OFF))
}

/// The app keys of a JSON list of strings (anything else in it, or a value that isn't one,
/// counts as none).
pub fn app_list(text: Option<&str>) -> Vec<String> {
    match text.map(serde_json::from_str::<Value>) {
        Some(Ok(Value::Array(items))) => items.into_iter().filter_map(|v| v.as_str().map(app_key)).filter(|a| !a.is_empty()).collect(),
        _ => Vec::new(),
    }
}

/// What an app that shows web content shows (`SeenApp::web`), from `Snapshot::web`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Web {
    /// All it shows is its page (Electron, CEF and WebView2 apps): its one switch is its page's.
    Page,
    /// A browser: its own controls (the address bar) follow the app's switch, its pages a switch
    /// of their own.
    Browser,
}

/// An app in the list.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct SeenApp {
    /// `Spot::app`, the key of its switch.
    pub app: String,
    /// Its name for people (`Spot::app_name`).
    #[serde(default)]
    pub name: String,
    /// Its program's file, for its icon (`system::program_file`); empty when unknown.
    #[serde(default)]
    pub file: String,
    /// Whether it shows web content, and how (a value this version doesn't know counts as none).
    #[serde(default, skip_serializing_if = "Option::is_none", deserialize_with = "or_none")]
    pub web: Option<Web>,
    /// What draws it, when that isn't Chromium's engine: whether its pages are read until somebody
    /// chooses depends on it.
    #[serde(default, skip_serializing_if = "Option::is_none", deserialize_with = "or_none")]
    pub engine: Option<Engine>,
}

fn or_none<'de, T: serde::de::DeserializeOwned, D: Deserializer<'de>>(d: D) -> Result<Option<T>, D::Error> {
    Ok(Option::<Value>::deserialize(d)?.and_then(|v| serde_json::from_value(v).ok()))
}

/// The list as saved; entries that can't be read are left out.
pub fn seen_list(text: Option<&str>) -> Vec<SeenApp> {
    let Some(Ok(Value::Array(items))) = text.map(serde_json::from_str::<Value>) else { return Vec::new() };
    items.into_iter().filter_map(|v| serde_json::from_value::<SeenApp>(v).ok()).filter(|e| !app_key(&e.app).is_empty()).collect()
}

/// The list after the apps in `appeared` (front window first) were seen: they go to the front
/// (one already in the list moves there, keeping its file when none is known now, and what it
/// was known to show of the web). Both limits give priority to apps with individual choices. An entry
/// that is over the byte limit by itself gives up its name or its file, and no other goes for it.
pub fn remember(list: &[SeenApp], appeared: &[SeenApp], rules: &SpotRules) -> Vec<SeenApp> {
    let mut out: Vec<SeenApp> = Vec::new();
    for a in appeared {
        let key = app_key(&a.app);
        if key.is_empty() || out.iter().any(|e| app_key(&e.app) == key) {
            continue;
        }
        let mut e = a.clone();
        if let Some(old) = list.iter().find(|o| app_key(&o.app) == key) {
            if e.file.is_empty() {
                e.file = old.file.clone();
            }
            e.web = e.web.max(old.web);
            e.engine = e.engine.or(old.engine);
        }
        out.push(e);
    }
    let front: Vec<String> = out.iter().map(|e| app_key(&e.app)).collect();
    for e in list {
        let key = app_key(&e.app);
        if !front.contains(&key) && !out.iter().any(|o| app_key(&o.app) == key) {
            out.push(e.clone());
        }
    }
    // Measure the same JSON the store gets, including escaped characters and separators.
    // In a nonempty array the closing bracket takes the place of the last entry's comma.
    let size = |e: &SeenApp| serde_json::to_string(e).expect("a seen app is serializable").len() + 1;
    out.retain_mut(|e| {
        let fits = |e: &SeenApp| 1 + size(e) <= MAX_VALUE;
        while !fits(e) && !(e.name.is_empty() && e.file.is_empty()) {
            let longer = if e.name.len() > e.file.len() { &mut e.name } else { &mut e.file };
            longer.clear();
        }
        fits(e)
    });

    let configured = |e: &SeenApp| rules.is_off(&e.app) || rules.page_chosen(&e.app).is_some();
    let mut ordinary = 0;
    out.retain(|e| {
        if configured(e) {
            return true;
        }
        ordinary += 1;
        ordinary <= REMEMBER
    });

    let mut sizes: Vec<usize> = out.iter().map(size).collect();
    let mut bytes = 1 + sizes.iter().sum::<usize>();
    while out.len() > MAX_SEEN || bytes > MAX_VALUE {
        if let Some(oldest) = out.iter().rposition(|e| !configured(e)) {
            out.remove(oldest);
            bytes -= sizes.remove(oldest);
            continue;
        }
        // Keep configured apps' keys and web information when their display details don't fit.
        if out.len() <= MAX_SEEN {
            if let Some(oldest) = out.iter().rposition(|e| !e.file.is_empty() || !e.name.is_empty()) {
                let entry = &mut out[oldest];
                if entry.file.is_empty() {
                    entry.name.clear();
                } else {
                    entry.file.clear();
                }
                let compact = size(entry);
                bytes -= sizes[oldest] - compact;
                sizes[oldest] = compact;
                continue;
            }
        }
        let _ = out.pop();
        bytes -= sizes.pop().expect("an oversized list has an entry");
    }
    out
}

/// The list with what the apps present now show of the web added where it wasn't known yet
/// (an app that was listed before it was told apart, or by an older version), in place.
pub fn mark_web(list: &[SeenApp], present: &[SeenApp]) -> Vec<SeenApp> {
    list.iter()
        .map(|e| {
            let now = || present.iter().filter(|p| app_key(&p.app) == app_key(&e.app));
            SeenApp { web: e.web.max(now().filter_map(|p| p.web).max()), engine: e.engine.or(now().find_map(|p| p.engine)), ..e.clone() }
        })
        .collect()
}

/// Which apps had spots lately, so one counts as seen again only after a while without (spots
/// come and go while a window is resized or its text scrolls; the list shouldn't shuffle then).
#[derive(Default)]
pub struct Presence {
    last: HashMap<String, Instant>,
}

impl Presence {
    /// Of the apps (keys) with spots `now`, those not seen within `GONE` before `at`.
    pub fn appeared(&mut self, now: &[String], at: Instant) -> Vec<String> {
        let new: Vec<String> = now.iter().filter(|k| self.last.get(*k).is_none_or(|t| at.duration_since(*t) >= GONE)).cloned().collect();
        for k in now {
            self.last.insert(k.clone(), at);
        }
        self.last.retain(|_, t| at.duration_since(*t) < GONE);
        new
    }
}

/// The app's side of the list: which apps were seen lately, and what the list already knows
/// they show of the web (so the saved list is read only when something is new).
#[derive(Default)]
pub struct Places {
    presence: Mutex<Presence>,
    web: Mutex<HashMap<String, Web>>,
}

impl Places {
    /// A snapshot from the watcher: apps whose windows have spots, and an app that shows web
    /// content whose window is in front, go to the front of the list when they weren't seen
    /// lately; the list is saved and shown at once in an open settings window.
    pub fn saw(&self, app: &AppHandle, snapshot: &Snapshot, pace: AppsPace) {
        let now = apps_in(snapshot, pace);
        if now.is_empty() {
            return;
        }
        let keys: Vec<String> = now.iter().map(|p| p.key.clone()).collect();
        let appeared = self.presence.lock().unwrap_or_else(|e| e.into_inner()).appeared(&keys, Instant::now());
        let news = {
            let known = self.web.lock().unwrap_or_else(|e| e.into_inner());
            now.iter().any(|p| p.web.is_some_and(|w| known.get(&p.key).is_none_or(|k| *k < w)))
        };
        if appeared.is_empty() && !news {
            return;
        }
        let Some(settings) = app.try_state::<Settings>() else { return };
        let list = seen_list(settings.get(SEEN).as_deref());
        // What the web apps present show, where the list doesn't know it yet.
        let web: Vec<SeenApp> = now.iter().filter(|p| p.web.is_some()).map(|p| p.entry(None)).collect();
        let marked = mark_web(&list, &web);
        let fresh: Vec<SeenApp> = now.iter().filter(|p| appeared.contains(&p.key)).map(|p| p.entry(system::program_file(p.window))).collect();
        let next = remember(&marked, &fresh, &rules(|k| settings.get(k)));
        {
            let mut known = self.web.lock().unwrap_or_else(|e| e.into_inner());
            for p in &now {
                if let Some(w) = p.web {
                    let k = known.entry(p.key.clone()).or_insert(w);
                    *k = (*k).max(w);
                }
            }
        }
        if next == list {
            return;
        }
        let text = serde_json::to_string(&next).unwrap_or_default();
        let log = app.state::<Overlays>().logger();
        match settings.set(SEEN, &text) {
            Ok(_) => app.state::<Panel>().changed(SEEN, &text),
            Err(e) => log(json!({ "kind": "settings", "problem": "apps seen not kept", "error": e.to_string() })),
        }
        // (How many, not which: the log says nothing about what somebody uses.)
        log(json!({ "kind": "places", "seen": fresh.len(), "apps": next.len() }));
    }
}

/// An app present in a snapshot: one of its windows (for its file), its names, and what it shows
/// of the web.
struct Present<'a> {
    key: String,
    window: &'a AppWindow,
    app: &'a str,
    name: &'a str,
    web: Option<Web>,
    engine: Option<Engine>,
}

impl Present<'_> {
    fn entry(&self, file: Option<String>) -> SeenApp {
        SeenApp { app: self.app.to_string(), name: self.name.to_string(), file: file.unwrap_or_default(), web: self.web, engine: self.engine }
    }
}

/// The apps present, front window first: those whose windows have spots (one spot each, to name
/// it), and the app of the window in front when it shows web content (its page may be switched
/// off, so it has no spots). Each with what its windows in the snapshot show of the web.
fn apps_in(snapshot: &Snapshot, pace: AppsPace) -> Vec<Present<'_>> {
    // Cached spots still travel with their windows during a pause. Leave the recent list alone.
    if pace == AppsPace::Off {
        return Vec::new();
    }
    let mut out: Vec<Present> = Vec::new();
    for w in &snapshot.windows {
        let spot = snapshot.spots.iter().find(|s| s.on == On::Window(w.id));
        let web = snapshot.web.iter().find(|x| x.id == w.id);
        let (app, name) = match (spot, web) {
            (Some(s), _) => (s.app.as_str(), s.app_name.as_str()),
            (None, Some(x)) if x.front => (x.app.as_str(), x.app_name.as_str()),
            _ => continue,
        };
        let key = app_key(app);
        if key.is_empty() || out.iter().any(|p| p.key == key) {
            continue;
        }
        let shows = || snapshot.web.iter().filter(|x| app_key(&x.app) == key);
        let web = shows().map(|x| if x.browser { Web::Browser } else { Web::Page }).max();
        let engine = shows().map(|x| x.engine).find(|e| *e != Engine::default());
        out.push(Present { key, window: w, app, name, web, engine });
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeMap;

    fn seen(app: &str) -> SeenApp {
        SeenApp { app: app.into(), name: app.trim_end_matches(".exe").into(), file: format!(r"C:\Apps\{app}"), web: None, engine: None }
    }

    fn apps(list: &[SeenApp]) -> Vec<&str> {
        list.iter().map(|e| e.app.as_str()).collect()
    }

    #[test]
    fn the_switches_are_on_until_switched_off() {
        let store = |pairs: &[(&str, &str)]| pairs.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect::<BTreeMap<_, _>>();
        let from = |s: &BTreeMap<String, String>| rules(|k| s.get(k).cloned());
        assert_eq!(from(&store(&[])), SpotRules::default());
        let off = from(&store(&[(ICONS, "false"), (TASKBAR, "true"), (APPS, "yes"), (OFF, r#"["Notepad.exe", 3, "", "chrome.exe"]"#)]));
        assert_eq!(off, SpotRules::new(false, true, true, ["notepad.exe", "chrome.exe"]));
        assert!(!off.app_on("NOTEPAD.EXE") && off.app_on("explorer.exe"));
        // A list that can't be read switches nothing off.
        assert_eq!(from(&store(&[(OFF, "notepad.exe")])), SpotRules::default());
        assert_eq!(from(&store(&[(OFF, r#"{"a":1}"#)])), SpotRules::default());
        assert!(is_rule(ICONS) && is_rule(OFF) && !is_rule(SEEN) && !is_rule("desktop.size"));
        // Pages: on, also where nobody chose; the app's own switch still wins.
        let pages = from(&store(&[(OFF, r#"["chrome.exe"]"#), (PAGES, r#"["Discord.exe", "chrome.exe", 7]"#)]));
        assert_eq!(pages, SpotRules::new(true, true, true, ["chrome.exe"]).with_pages(["discord.exe", "chrome.exe"]));
        let on = |app: &str| pages.page_on(app, Engine::Chromium);
        assert!(on("discord.exe") && !on("chrome.exe") && on("ms-teams.exe"));
        assert_eq!(from(&store(&[(PAGES, "discord.exe")])), SpotRules::default());
        assert!(is_rule(PAGES) && is_rule(PAGES_OFF) && is_rule(BY_HAND));
        // Switched off by name; and the places by hand.
        let rules = from(&store(&[(PAGES_OFF, r#"["Com.Example.Mail"]"#), (BY_HAND, "false")]));
        assert_eq!(rules, SpotRules::default().with_pages_off(["com.example.mail"]).with_by_hand(false));
        assert!([Engine::Chromium, Engine::WebKit].iter().all(|e| !rules.page_on("com.example.mail", *e)));
    }

    #[test]
    fn apps_seen_again_go_to_the_front_and_keep_what_they_had() {
        let list = vec![seen("a.exe"), seen("b.exe"), seen("c.exe")];
        let rules = SpotRules::default();
        // c and a again (c in front), d new: front first, the rest after in their order.
        let mut c = seen("C.EXE");
        c.file = String::new(); // its file couldn't be asked this time
        let next = remember(&list, &[c, seen("d.exe"), seen("a.exe")], &rules);
        assert_eq!(apps(&next), ["C.EXE", "d.exe", "a.exe", "b.exe"]);
        assert_eq!(next[0].file, r"C:\Apps\c.exe", "the file it had");
        // Nothing new: the same list.
        assert_eq!(remember(&list, &[], &rules), list);
        // Doubles in what appeared count once.
        assert_eq!(apps(&remember(&[], &[seen("x.exe"), seen("X.exe")], &rules)), ["x.exe"]);
        // Saved and read back the same; entries that can't be read are left out.
        let text = serde_json::to_string(&next).unwrap();
        assert_eq!(seen_list(Some(&text)), next);
        let read = seen_list(Some(r#"[{"app":"n.exe"}, {"name":"no app"}, 7, {"app":" "}, {"app":"m.exe","name":"M","file":"f","more":1}]"#));
        assert_eq!(apps(&read), ["n.exe", "m.exe"]);
        assert_eq!(read[0].name, "");
        assert!(seen_list(Some("not json")).is_empty() && seen_list(None).is_empty());
    }

    #[test]
    fn the_list_keeps_the_most_recent_apps_that_are_on_and_every_one_switched_off() {
        // Thirty apps, the oldest last; two old ones switched off.
        let list: Vec<SeenApp> = (0..30).map(|i| seen(&format!("app{i}.exe"))).collect();
        let rules = SpotRules::new(true, true, true, ["app28.exe", "APP29.exe"]);
        let next = remember(&list, &[seen("new.exe")], &rules);
        let on: Vec<&str> = next.iter().filter(|e| !rules.is_off(&e.app)).map(|e| e.app.as_str()).collect();
        assert_eq!(on.len(), REMEMBER);
        assert_eq!((on[0], on[REMEMBER - 1]), ("new.exe", "app22.exe"), "the oldest that are on dropped off");
        assert_eq!(apps(&next[next.len() - 2..]), ["app28.exe", "app29.exe"], "switched off: kept");
        // "Inside apps" off doesn't count as switched off one by one: the cap still holds.
        let all_off = SpotRules::new(true, true, false, Vec::<String>::new());
        assert_eq!(remember(&list, &[], &all_off).len(), REMEMBER);
        // However many are switched off, the list stays bounded.
        let many: Vec<SeenApp> = (0..MAX_SEEN + 30).map(|i| seen(&format!("off{i}.exe"))).collect();
        let off = SpotRules::new(true, true, true, many.iter().map(|e| e.app.clone()));
        assert_eq!(remember(&many, &[], &off).len(), MAX_SEEN);
    }

    #[test]
    fn long_paths_evict_the_oldest_unconfigured_apps_until_the_json_fits() {
        let long = |app: &str| SeenApp {
            file: format!(r"C:\Apps\{}{}", "café\\".repeat(500), app),
            ..seen(app)
        };
        let mut list: Vec<SeenApp> = (0..8).map(|i| long(&format!("app{i}.exe"))).collect();
        let configured = [seen("off.exe"), seen("pages.exe"), seen("no-pages.exe")];
        list.extend_from_slice(&configured);
        let rules = SpotRules::new(true, true, true, ["off.exe"]).with_pages(["pages.exe"]).with_pages_off(["no-pages.exe"]);
        let next = remember(&list, &[long("new.exe")], &rules);
        let text = serde_json::to_string(&next).unwrap();
        assert!(text.len() <= MAX_VALUE);
        assert_eq!(apps(&next), ["new.exe", "app0.exe", "app1.exe", "app2.exe", "off.exe", "pages.exe", "no-pages.exe"]);
        assert_eq!(next[4..], configured);
        assert_eq!(seen_list(Some(&text)), next);
    }

    #[test]
    fn configured_apps_keep_their_keys_when_their_paths_cannot_fit() {
        let mut mail = seen("com.example.mail");
        mail.file = format!("/{}/Mail", "folder/".repeat(3000));
        mail.web = Some(Web::Page);
        mail.engine = Some(Engine::WebKit);
        let rules = SpotRules::default().with_pages_off(["com.example.mail"]);
        let kept = SeenApp { file: String::new(), ..mail.clone() };
        // Too long by itself.
        let next = remember(&[mail.clone()], &[seen("new.exe")], &rules);
        assert_eq!(next, [seen("new.exe"), kept.clone()]);
        // Two that are too long together: the older one's goes.
        mail.file = format!("/{}/Mail", "folder/".repeat(1300));
        let notes = SeenApp { app: "com.example.notes".into(), ..mail.clone() };
        let rules = rules.with_pages_off(["com.example.mail", "com.example.notes"]);
        let next = remember(&[notes.clone(), mail], &[], &rules);
        assert!(serde_json::to_string(&next).unwrap().len() <= MAX_VALUE);
        assert_eq!(next, [notes, kept]);
    }

    #[test]
    fn an_entry_too_long_by_itself_costs_the_others_nothing() {
        let list: Vec<SeenApp> = (0..8).map(|i| seen(&format!("app{i}.exe"))).collect();
        let long = "n".repeat(20000);
        for (new, first) in [
            (SeenApp { name: long.clone(), ..seen("new.exe") }, Some(SeenApp { name: String::new(), ..seen("new.exe") })),
            (SeenApp { file: long.clone(), ..seen("new.exe") }, Some(SeenApp { file: String::new(), ..seen("new.exe") })),
            // Nothing is left to give up: it isn't listed.
            (seen(&long), None),
        ] {
            let next = remember(&list, &[new], &SpotRules::default());
            assert_eq!(next, first.into_iter().chain(list.clone()).collect::<Vec<_>>());
        }
    }

    #[test]
    fn an_app_counts_as_seen_again_only_after_a_while_without_spots() {
        let mut p = Presence::default();
        let t0 = Instant::now();
        let at = |s: u64| t0 + Duration::from_secs(s);
        let k = |v: &[&str]| v.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert_eq!(p.appeared(&k(&["a", "b"]), at(0)), k(&["a", "b"]));
        assert!(p.appeared(&k(&["a", "b"]), at(1)).is_empty(), "still there");
        assert!(p.appeared(&k(&["b"]), at(30)).is_empty(), "a's spots flickered away");
        assert!(p.appeared(&k(&["a", "b"]), at(40)).is_empty(), "back within a minute: not again");
        assert_eq!(p.appeared(&k(&["a"]), at(40 + GONE.as_secs())), k(&["a"]), "a minute without: seen again");
        assert_eq!(p.appeared(&k(&["a", "b"]), at(41 + GONE.as_secs())), k(&["b"]));
        assert!(p.last.len() <= 2, "only what was seen lately is kept");
    }

    #[test]
    fn the_apps_of_a_snapshot_come_from_window_spots_only_front_first() {
        use crate::system::{Hold, Rect, Spot, SpotKind};
        let win = |id: u64, z: u32| AppWindow { id, pid: id as u32, owner: String::new(), class: String::new(), bounds: Rect::new(0, 0, 100, 100), z, in_parts: None };
        let spot = |on: On, app: &str| Spot {
            id: "s".into(),
            on,
            kind: SpotKind::Edge,
            x1: 0,
            x2: 10,
            y: 5,
            room: None,
            bar: None,
            line: None,
            at_left: false,
            stand_only: false,
            by_hand: false,
            hold: Hold::No,
            weight: 1.0,
            app: app.into(),
            app_name: app.into(),
        };
        let snapshot = Snapshot {
            windows: vec![win(1, 3), win(2, 2), win(3, 1)],
            spots: vec![
                spot(On::Desktop, "explorer.exe"),
                spot(On::Taskbar(9), "explorer.exe"),
                spot(On::Window(3), "Notepad.exe"),
                spot(On::Window(2), "chrome.exe"),
                spot(On::Window(1), "notepad.exe"),
            ],
            ..Snapshot::default()
        };
        let found: Vec<(String, u64)> = apps_in(&snapshot, AppsPace::Mains).into_iter().map(|p| (p.key, p.window.id)).collect();
        assert_eq!(found, [("notepad.exe".to_string(), 1), ("chrome.exe".to_string(), 2)]);
    }

    #[test]
    fn an_app_that_shows_web_content_is_listed_once_its_window_is_in_front() {
        use crate::system::{Hold, Rect, Spot, SpotKind, WebWindow};
        let win = |id: u64, z: u32| AppWindow { id, pid: id as u32, owner: String::new(), class: String::new(), bounds: Rect::new(0, 0, 100, 100), z, in_parts: None };
        let web = |id: u64, app: &str, browser: bool| WebWindow { id, app: app.into(), app_name: app.trim_end_matches(".exe").into(), engine: Engine::Chromium, browser, front: false };
        let address = Spot {
            id: "field1".into(),
            on: On::Window(3),
            kind: SpotKind::Edge,
            x1: 0,
            x2: 10,
            y: 5,
            room: None,
            bar: None,
            line: None,
            at_left: false,
            stand_only: true,
            by_hand: false,
            hold: Hold::No,
            weight: 3.0,
            app: "chrome.exe".into(),
            app_name: "Google Chrome".into(),
        };
        // Discord (no spots: its page is off) behind Chrome (its address bar); a second Chrome
        // window shows only a page (an installed web app).
        let mut snapshot = Snapshot {
            windows: vec![win(1, 3), win(2, 2), win(3, 1)],
            spots: vec![address],
            web: vec![web(1, "Discord.exe", false), web(2, "chrome.exe", false), web(3, "chrome.exe", true)],
            ..Snapshot::default()
        };
        let found = |s: &Snapshot| apps_in(s, AppsPace::Saver).into_iter().map(|p| (p.key, p.name.to_string(), p.web)).collect::<Vec<_>>();
        // Not in front: only Chrome, which has spots, and is a browser.
        assert_eq!(found(&snapshot), [("chrome.exe".to_string(), "Google Chrome".to_string(), Some(Web::Browser))]);
        // Discord in front (as the finder says: the foreground window): listed too, as a page,
        // before Chrome.
        snapshot.web[0].front = true;
        assert!(apps_in(&snapshot, AppsPace::Off).is_empty(), "cached spots and web windows while paused");
        let now = found(&snapshot);
        assert_eq!(now[0], ("discord.exe".to_string(), "Discord".to_string(), Some(Web::Page)));
        assert_eq!(now.len(), 2);
        // Nothing that shows web content in front, and no spots: nothing more.
        snapshot.web.retain(|x| !x.front);
        snapshot.foreground = Some(1);
        assert_eq!(found(&snapshot).len(), 1);
    }

    #[test]
    fn what_an_app_shows_of_the_web_is_kept_and_apps_with_their_page_on_stay() {
        let web = |app: &str, w: Web| SeenApp { web: Some(w), ..seen(app) };
        // Saved and read back; an unknown kind (a newer version's) counts as none, the entry stays.
        let list = vec![web("discord.exe", Web::Page), seen("notepad.exe"), web("chrome.exe", Web::Browser)];
        let text = serde_json::to_string(&list).unwrap();
        assert!(text.contains(r#""web":"page""#) && !text.contains(r#""web":null"#));
        assert_eq!(seen_list(Some(&text)), list);
        let odd = seen_list(Some(r#"[{"app":"x.exe","web":"hologram"},{"app":"y.exe","web":3}]"#));
        assert_eq!(odd.iter().map(|e| (e.app.as_str(), e.web)).collect::<Vec<_>>(), [("x.exe", None), ("y.exe", None)]);
        // Seen again without knowing (its windows weren't told apart yet): it stays a page; a
        // browser stays a browser when a window shows only a page.
        let next = remember(&list, &[seen("discord.exe"), web("chrome.exe", Web::Page)], &SpotRules::default());
        assert_eq!(next.iter().map(|e| e.web).collect::<Vec<_>>(), [Some(Web::Page), Some(Web::Browser), None]);
        // Marked in place, where the list didn't know yet; never made less.
        let marked = mark_web(&[seen("notepad.exe"), seen("slack.exe"), web("chrome.exe", Web::Browser)], &[web("Slack.exe", Web::Page), web("chrome.exe", Web::Page)]);
        assert_eq!(marked.iter().map(|e| e.web).collect::<Vec<_>>(), [None, Some(Web::Page), Some(Web::Browser)]);
        // What draws it is kept the same way; one this version doesn't know counts as none.
        let mail = SeenApp { engine: Some(Engine::WebKit), ..web("com.example.mail", Web::Browser) };
        let text = serde_json::to_string(&[&mail]).unwrap();
        assert!(text.contains(r#""engine":"webkit""#));
        assert_eq!(seen_list(Some(&text)), vec![mail.clone()]);
        assert_eq!(seen_list(Some(r#"[{"app":"x","engine":"steam"}]"#))[0].engine, None);
        assert_eq!(remember(&[mail.clone()], &[seen("com.example.mail")], &SpotRules::default())[0].engine, Some(Engine::WebKit));
        assert_eq!(mark_web(&[seen("com.example.mail")], &[mail])[0].engine, Some(Engine::WebKit));
        // Thirty apps, the oldest last; an old one has its page switched on: it stays.
        let many: Vec<SeenApp> = (0..30).map(|i| seen(&format!("app{i}.exe"))).collect();
        for rules in [SpotRules::default().with_pages(["app29.exe"]), SpotRules::default().with_pages_off(["app29.exe"])] {
            let next = remember(&many, &[], &rules);
            assert_eq!(next.len(), REMEMBER + 1);
            assert_eq!(next.last().unwrap().app, "app29.exe");
        }
    }
}

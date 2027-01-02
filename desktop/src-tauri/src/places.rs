//! Where companions go: the user's switches for desktop icons, the taskbar's search box, apps'
//! windows and the inside of apps (all of them, and each on its own), and the list of apps that had
//! a window on screen, which the settings window shows. Kept in the one settings store:
//!
//! - `desktop.places.windows`: whether companions use apps' windows at all: stand on them, hang from
//!   them, climb them, go inside (`SpotRules::window_on`). `"false"` switches it off; anything else, or nothing, is on.
//! - `desktop.apps.windowsOff`: the apps they never go to, a JSON list like `OFF`: they use none of its windows, and in full
//!   screen it has its monitor to itself (`Overlay::keeps_out` in `overlay/mod.rs`). Our own
//!   settings window is no app here: nothing switches it off.
//! - `desktop.places.icons`, `desktop.places.taskbar`, `desktop.places.apps`: `"false"` switches
//!   it off; anything else, or nothing, is on.
//! - `desktop.places.keepFree`: `"true"` keeps text and controls free: nobody stays over them, not even where a person puts them
//!   (`SpotRules::keep_free`); anything else, or nothing, is off. (`desktop.places.byHand`, which earlier versions wrote, isn't read.)
//! - `desktop.apps.off`: the apps whose inside is switched off on its own, a JSON list of `Spot::app` in lower
//!   case (`["notepad.exe"]`; the bundle id on macOS). Written by the settings page. It alone
//!   decides which are off, so an app switched off while it is closed stays off when it opens.
//! - `desktop.apps.pages`, `desktop.apps.pagesOff`: the apps whose web pages are switched on, and
//!   those whose are switched off, JSON lists like `OFF` (`["discord.exe"]`). Both are kept, so what
//!   a person chose stays when the app changes what holds for the rest (`Engine::pages_on`:
//!   reading a page makes the app use a little more memory and processor time until it restarts).
//!   Written by the settings page.
//! - `desktop.apps.seen`: the apps that had a window on screen or filled a monitor, most recently seen first, a JSON list
//!   of `{ "app", "name", "file", "web", "engine" }` (`file` the program's file, for its icon; `web`,
//!   only for apps that show web content, `"page"` when all it shows is its page, `"browser"` when it
//!   also has controls of its own; `engine` what draws it, `"webkit"` or left out). Written only by the app (`Places::saw`): an app goes to the
//!   front when it has a window again after a minute without, whether or not companions find a place in it
//!   (`Snapshot::programs`; on macOS also without the Accessibility permission); at most
//!   `REMEMBER` apps without individual choices stay. The oldest of these go first when the list
//!   reaches its count or byte limit. The switches stay in their own settings even if an entry drops off.
//!
//! The settings page makes one choice of these lists for each app: everywhere, only its windows, or never. Of the apps in
//! `NO_INSIDE` it offers the last two.
//!
//! The overlays turn the switches into `SpotRules` (`rules`), which the window watcher, the finder and
//! `spots::choose` follow; a change from the settings window applies at once.

use std::borrow::Cow;
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::{Deserialize, Deserializer, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Manager};

use crate::overlay::Overlays;
use crate::panel::Panel;
use crate::settings::{Settings, MAX_VALUE};
use crate::system::{self, app_key, AppsPace, AppWindow, Engine, Program, Rect, Snapshot, SpotRules};

pub const ICONS: &str = "desktop.places.icons";
pub const TASKBAR: &str = "desktop.places.taskbar";
pub const APPS: &str = "desktop.places.apps";
pub const KEEP_FREE: &str = "desktop.places.keepFree";
pub const WINDOWS: &str = "desktop.places.windows";
pub const WINDOWS_OFF: &str = "desktop.apps.windowsOff";
pub const OFF: &str = "desktop.apps.off";
pub const PAGES: &str = "desktop.apps.pages";
pub const PAGES_OFF: &str = "desktop.apps.pagesOff";
pub const SEEN: &str = "desktop.apps.seen";

/// Apps without individual choices stay in the list at most this many, the most recently seen.
pub const REMEMBER: usize = 24;
/// The most entries a list can hold. The serialized list also has to fit in one setting.
pub const MAX_SEEN: usize = 120;
/// An app with a window again after this long without counts as seen again.
pub const GONE: Duration = Duration::from_secs(60);

/// Apps in whose windows no place is ever found (their keys, as `app_key` gives them): the settings page has no choice for their
/// inside. Warp says of nothing in its window where it is.
pub const NO_INSIDE: &[&str] = &["dev.warp.warp-stable", "dev.warp.warp"];

/// Whether a key is one of the switches (a change to it changes the rules).
pub fn is_rule(key: &str) -> bool {
    matches!(key, ICONS | TASKBAR | WINDOWS | WINDOWS_OFF | APPS | KEEP_FREE | OFF | PAGES | PAGES_OFF)
}

/// The switches as rules, from the store.
pub fn rules(get: impl Fn(&str) -> Option<String>) -> SpotRules {
    let on = |key: &str| get(key).as_deref() != Some("false");
    let listed = |key: &str| app_list(get(key).as_deref());
    SpotRules::new(on(ICONS), on(TASKBAR), on(APPS), listed(OFF))
        .with_windows(on(WINDOWS))
        .with_windows_off(listed(WINDOWS_OFF))
        .with_keep_free(get(KEEP_FREE).as_deref() == Some("true"))
        .with_pages(listed(PAGES))
        .with_pages_off(listed(PAGES_OFF))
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

    let configured = |e: &SeenApp| rules.is_window_off(&e.app) || rules.is_off(&e.app) || rules.page_chosen(&e.app).is_some();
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

/// Which apps had a window lately, so one counts as seen again only after a while without (windows
/// come and go while somebody works with a few apps in turn; the list shouldn't shuffle then).
#[derive(Default)]
pub struct Presence {
    last: HashMap<String, Instant>,
}

impl Presence {
    /// Of the apps (keys) with a window `now`, those not seen within `GONE` before `at`.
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
    /// A snapshot from the watcher: apps with a window go to the front of the list when they
    /// weren't seen lately; the list is saved and shown at once in an open settings window.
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
        let fresh: Vec<SeenApp> = now.iter().filter(|p| appeared.contains(&p.key)).map(|p| p.entry(system::program_file(&p.window))).collect();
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
/// of the web. What fills a monitor without being one of the windows counts as one, with no more than its id and its process.
struct Present<'a> {
    key: String,
    window: Cow<'a, AppWindow>,
    program: &'a Program,
    web: Option<Web>,
    engine: Option<Engine>,
}

impl Present<'_> {
    fn entry(&self, file: Option<String>) -> SeenApp {
        SeenApp { app: self.program.app.clone(), name: self.program.name.clone(), file: file.unwrap_or_default(), web: self.web, engine: self.engine }
    }
}

/// The apps present, front window first: every program with a window, as far as it is known, also one that is switched off or
/// that nobody can go into, and before them whatever fills a monitor above the windows (`FullScreenOwner::window`). Each with what its
/// windows in the snapshot show of the web.
fn apps_in(snapshot: &Snapshot, pace: AppsPace) -> Vec<Present<'_>> {
    // The windows are still followed during a pause. Leave the recent list alone.
    if pace == AppsPace::Off {
        return Vec::new();
    }
    let above = snapshot.fullscreen_owners.iter().filter(|o| !snapshot.windows.iter().any(|w| w.id == o.window)).map(|o| {
        Cow::<AppWindow>::Owned(AppWindow {
            id: o.window, pid: o.pid, owner: String::new(), class: String::new(), bounds: Rect::default(), z: 0, in_parts: None,
        })
    });
    let mut out: Vec<Present> = Vec::new();
    for w in above.chain(snapshot.windows.iter().map(Cow::Borrowed)) {
        let Some((_, program)) = snapshot.programs.iter().find(|(id, _)| *id == w.id) else { continue };
        let key = app_key(&program.app);
        if key.is_empty() || out.iter().any(|p| p.key == key) {
            continue;
        }
        let shows = || snapshot.web.iter().filter(|x| app_key(&x.app) == key);
        let web = shows().map(|x| if x.browser { Web::Browser } else { Web::Page }).max();
        let engine = shows().map(|x| x.engine).find(|e| *e != Engine::default());
        out.push(Present { key, window: w, program, web, engine });
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeMap;
    use std::sync::Arc;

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
        assert!(is_rule(PAGES) && is_rule(PAGES_OFF) && is_rule(KEEP_FREE));
        // Windows: on unless it says exactly "false", and each app's until it is on the list.
        assert_eq!(from(&store(&[(WINDOWS, "true"), (WINDOWS_OFF, "[]")])), SpotRules::default());
        for on in ["", "False", "0", "off"] {
            assert!(from(&store(&[(WINDOWS, on)])).windows, "{on:?}");
        }
        assert_eq!(from(&store(&[(WINDOWS, "false")])), SpotRules::default().with_windows(false));
        let windows = from(&store(&[(WINDOWS_OFF, r#"["Com.Example.Mail", 3, "", "chrome.exe"]"#)]));
        assert_eq!(windows, SpotRules::default().with_windows_off(["com.example.mail", "chrome.exe"]));
        assert!(!windows.window_on(Some("com.example.mail")) && windows.window_on(Some("notepad.exe")));
        assert_eq!(from(&store(&[(WINDOWS_OFF, "chrome.exe")])), SpotRules::default(), "a list that can't be read");
        assert!(is_rule(WINDOWS) && is_rule(WINDOWS_OFF));
        // It says nothing about what was chosen for the inside, nor that about it.
        let both = from(&store(&[(WINDOWS_OFF, r#"["a.exe"]"#), (OFF, r#"["b.exe"]"#)]));
        assert!(both.is_window_off("a.exe") && !both.is_off("a.exe") && both.is_off("b.exe") && !both.is_window_off("b.exe"));
        // Switched off by name; and text kept free, which is off until it says exactly "true".
        let rules = from(&store(&[(PAGES_OFF, r#"["Com.Example.Mail"]"#), (KEEP_FREE, "true")]));
        assert_eq!(rules, SpotRules::default().with_pages_off(["com.example.mail"]).with_keep_free(true));
        for off in ["", "false", "True", "1", "on"] {
            assert_eq!(from(&store(&[(KEEP_FREE, off)])), SpotRules::default(), "{off:?}");
        }
        // What an earlier version kept about places by hand says nothing any more.
        assert!(!is_rule("desktop.places.byHand"));
        assert_eq!(from(&store(&[("desktop.places.byHand", "false")])), SpotRules::default());
        assert!(SpotRules::default().by_hand());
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
        // The same for those whose windows are switched off, whatever holds for their inside.
        let windows = SpotRules::default().with_windows_off(["app28.exe", "APP29.exe"]);
        assert_eq!(remember(&list, &[seen("new.exe")], &windows), next);
        assert_eq!(remember(&list, &[], &SpotRules::default().with_windows(false)).len(), REMEMBER);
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
    fn apps_with_nothing_inside_are_named_as_their_switches_are() {
        for app in NO_INSIDE {
            assert_eq!(app_key(app), *app);
        }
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

    /// A screen with a window of each of these programs, front to back, their ids from 1 on. One without a name can't be told (or
    /// is our own).
    fn on_screen(programs: &[&str]) -> Snapshot {
        let count = programs.len() as u32;
        let win = |i: usize| AppWindow {
            id: i as u64 + 1, pid: i as u32 + 100, owner: String::new(), class: String::new(),
            bounds: Rect::new(0, 0, 100, 100), z: count - i as u32, in_parts: None,
        };
        let program = |app: &str| Arc::new(Program { app: app.into(), name: app.trim_end_matches(".exe").into() });
        Snapshot {
            windows: (0..programs.len()).map(win).collect(),
            programs: programs.iter().enumerate().filter(|(_, app)| !app.is_empty()).map(|(i, app)| (i as u64 + 1, program(app))).collect(),
            ..Snapshot::default()
        }
    }

    #[test]
    fn every_app_with_a_window_is_listed_front_first_without_a_place_in_it() {
        let mut snapshot = on_screen(&["Notepad.exe", "", "chrome.exe", "notepad.exe"]);
        // One that is switched off is, too: it is there to be switched on again.
        snapshot.barred = vec![2, 3];
        assert!(snapshot.spots.is_empty() && snapshot.web.is_empty());
        let found: Vec<(String, u64)> = apps_in(&snapshot, AppsPace::Mains).into_iter().map(|p| (p.key, p.window.id)).collect();
        assert_eq!(found, [("notepad.exe".to_string(), 1), ("chrome.exe".to_string(), 3)]);
        let entry = apps_in(&snapshot, AppsPace::Mains)[1].entry(Some(r"C:\Apps\chrome.exe".into()));
        assert_eq!(entry, seen("chrome.exe"));
        assert!(apps_in(&snapshot, AppsPace::Off).is_empty(), "while everything is paused");
    }

    #[test]
    fn an_app_that_fills_a_monitor_is_listed_also_when_it_has_no_ordinary_window() {
        use crate::system::FullScreenOwner;
        let mut snapshot = on_screen(&["notepad.exe", "video.exe"]);
        let fills = |monitor: &str, window: u64, pid: u32| FullScreenOwner { monitor: monitor.into(), window, pid };
        snapshot.fullscreen_owners = vec![fills("a", 9, 900), fills("b", 2, 101), fills("c", 8, 800)];
        // (Whose the last one is, nobody knows.)
        snapshot.programs.push((9, Arc::new(Program { app: "Game.exe".into(), name: "Game".into() })));
        let found: Vec<(String, u64, u32)> = apps_in(&snapshot, AppsPace::Mains).into_iter().map(|p| (p.key, p.window.id, p.window.pid)).collect();
        assert_eq!(found, [("game.exe".to_string(), 9, 900), ("notepad.exe".to_string(), 1, 100), ("video.exe".to_string(), 2, 101)]);
    }

    #[test]
    fn an_app_is_listed_with_what_any_of_its_windows_shows_of_the_web() {
        use crate::system::WebWindow;
        let web = |id: u64, app: &str, engine: Engine, browser: bool| WebWindow { id, app: app.into(), app_name: app.into(), engine, browser, front: false };
        // Before anybody has looked into them, nothing is known of that.
        let mut snapshot = on_screen(&["Discord.exe", "chrome.exe", "chrome.exe", "com.example.mail", "notepad.exe"]);
        let found = |s: &Snapshot| apps_in(s, AppsPace::Saver).into_iter().map(|p| (p.key, p.web, p.engine)).collect::<Vec<_>>();
        let of = |app: &str, web: Option<Web>, engine: Option<Engine>| (app.to_string(), web, engine);
        assert_eq!(found(&snapshot), ["discord.exe", "chrome.exe", "com.example.mail", "notepad.exe"].map(|app| of(app, None, None)));
        // Chrome's window in front shows only a page (an installed web app), the other one is a browser's.
        snapshot.web = vec![
            web(1, "Discord.exe", Engine::Chromium, false), web(2, "chrome.exe", Engine::Chromium, false),
            web(3, "chrome.exe", Engine::Chromium, true), web(4, "com.example.mail", Engine::WebKit, true),
        ];
        assert_eq!(found(&snapshot), [
            of("discord.exe", Some(Web::Page), None),
            of("chrome.exe", Some(Web::Browser), None),
            of("com.example.mail", Some(Web::Browser), Some(Engine::WebKit)),
            of("notepad.exe", None, None),
        ]);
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

//! The drawings a person still works on: one file each, `made/drafts/<id>.json` in the app's config folder. How
//! they are kept is `kept.rs`; here is what a draft's file is, and who hears of its changes.
//!
//! ```json
//! { "format": "companion-draft", "version": 1, "name": "Pebble", "was": null, "source": { … } }
//! ```
//!
//! Version 2 holds either a drawing's body and animation marks or a separate
//! animation for a drawn companion. Only these two shapes are writable. Version 3 holds an animation with things in it or an object
//! (`examine_apart`).
//! - Its id is that of the companion it's for, or is going to be for. The two are kept apart: a draft never changes
//!   its companion, and each store has numbers and an order of its own, so a change in one waits for none in the other. Only
//!   a draft that went into a companion waits for that one's (`delete_used_in`): `Made::hold` first, then the drafts'.
//! - Only the settings window sees draft contents. Nothing here has to do with who is on screen or what they look like.
//! - One with a higher `version`, whatever else it says, with a field this version doesn't know, or with a source by a newer
//!   one counts as a newer version's: it stays
//!   as it is. What is in a source beyond that is the page's to judge (`engine/made-file.js`): it doesn't write over a
//!   draft it can't read whole.

#[cfg(test)]
pub(crate) mod outside {
    use super::*;

    pub(crate) fn save(
        drafts: &Drafts,
        panel: &Panel,
        id: &str,
        text: &str,
        on: u64,
    ) -> Result<Saved, Refused> {
        super::save(drafts, panel, id, text, on)
    }

    pub(crate) fn delete(drafts: &Drafts, panel: &Panel, id: &str, on: u64) -> Result<Gone, Refused> {
        super::delete(drafts, panel, id, Some(on), false)
    }

    pub(crate) fn delete_used(
        drafts: &Drafts,
        panel: &Panel,
        id: &str,
        on: Option<u64>,
    ) -> Result<Gone, Refused> {
        super::delete(drafts, panel, id, on, true)
    }

    pub(crate) fn delete_used_in(
        (made, drafts): (&Made, &Drafts),
        panel: &Panel,
        id: &str,
        on: u64,
        into: (&str, Option<u64>),
    ) -> Result<Gone, Refused> {
        super::delete_used_in((made, drafts), panel, id, Some(on), into)
    }

    pub(crate) fn restore(
        drafts: &Drafts,
        panel: &Panel,
        id: &str,
        on: Option<u64>,
    ) -> Result<Kept, Refused> {
        super::restore(drafts, panel, id, on, None)
    }

    pub(crate) fn restore_that(
        drafts: &Drafts,
        panel: &Panel,
        id: &str,
        on: Option<u64>,
        which: &str,
    ) -> Result<Kept, Refused> {
        super::restore(drafts, panel, id, on, Some(which))
    }

    pub(crate) fn deleted(drafts: &Drafts) -> Result<Deleted, Refused> {
        drafts.0.deleted()
    }
}

use std::borrow::Cow;
use std::collections::BTreeMap;
use std::path::Path;
use std::sync::{Arc, MutexGuard};
use std::time::SystemTime;

use serde_json::value::RawValue;
use serde_json::Value;
use tauri::{AppHandle, Manager, WebviewWindow};

#[cfg(test)]
pub use crate::kept::Problem;
use crate::kept::{self, refused, Change, Clock, Code, Deleted, File, Gone, Kept, Listing, Now, Refused, Saved, Store};
use crate::made::{self, asked_by_settings, off_thread, whole_from_one, Made};
use crate::panel::Panel;
use crate::settings::Log;

/// The folder in that of the companions.
pub(crate) const FOLDER: &str = "drafts";

/// The file format this app writes and reads, and the newest kind of source it knows (`FREE_BY` in
/// `engine/made-source.js`): `tests/drafts.test.mjs` compares them with the page's.
const FORMAT: &str = "companion-draft";
const VERSION: u64 = 1;
const BY: u64 = 1;
const FIELDS: [&str; 5] = ["format", "version", "name", "was", "source"];
/// What has drafts of a version of its own: an object and an animation with things in it (`draftVersion` in
/// `engine/made-file.js`), that version, the kind of source, and what such a source has beside the thing itself.
const APART: [&str; 2] = ["object", "scene"];
const APART_VERSION: u64 = 3;
const APART_BY: u64 = 1;
const APART_FIELDS: [&str; 4] = ["plan", "by", "for", "id"];

/// What a text is.
#[derive(Debug, PartialEq, Eq)]
enum Content {
    /// A draft, of this version.
    Good,
    Newer,
    Damaged(String),
}

/// An object's fields, each exactly as it is written.
type Fields<'a> = BTreeMap<String, &'a RawValue>;

/// A field's value, null when there is none.
fn value(fields: &Fields<'_>, name: &str) -> Value {
    fields.get(name).and_then(|raw| serde_json::from_str(raw.get()).ok()).unwrap_or_default()
}

/// What a file's `version` says about it. Its number counts, however it is written: `1.0` is 1.
fn by_version(version: Option<&&RawValue>) -> Content {
    match version.and_then(|raw| whole_from_one(raw.get())) {
        Some(version) if version == VERSION as f64 => Content::Good,
        Some(_) => Content::Newer,
        None => Content::Damaged("no version, or one that never was".into()),
    }
}

/// A draft's text with its version as this app writes it: an older one takes `1.0` for damaged.
fn as_written(text: &str) -> Cow<'_, str> {
    let version = serde_json::from_str::<Fields>(text).ok().and_then(|fields| fields.get("version").copied());
    let Some(version) = version.map(RawValue::get).filter(|raw| whole_from_one(raw) == Some(VERSION as f64)) else { return text.into() };
    let written = VERSION.to_string();
    if version == written {
        return text.into();
    }
    // (It is a part of this text.)
    let from = version.as_ptr() as usize - text.as_ptr() as usize;
    [&text[..from], &written, &text[from + version.len()..]].concat().into()
}

/// The one test for every text, from the page or from a file.
fn examine(text: &str) -> Content {
    let fields: Fields = match serde_json::from_str(text) {
        Ok(fields) => fields,
        Err(e) => return Content::Damaged(format!("not a JSON object this app can read: {e}")),
    };
    // The version first: what a later one may look like otherwise, its format too, is not known here.
    let version = value(&fields, "version").as_f64();
    if version == Some(APART_VERSION as f64) {
        return examine_apart(text, &fields);
    }
    let second = version == Some(2.0);
    if !second {
        match by_version(fields.get("version")) {
            Content::Good => {}
            other => return other,
        }
    }
    if value(&fields, "format").as_str() != Some(FORMAT) {
        return if second { Content::Newer } else { Content::Damaged(format!("its format is not {FORMAT:?}")) };
    }
    // Read the header without asking serde to descend through the drawing.
    let Some(source) = fields.get("source").and_then(|raw| serde_json::from_str::<Fields>(raw.get()).ok()) else {
        return if second { Content::Newer } else { Content::Damaged("its source is not an object".into()) };
    };
    let plan = value(&source, "plan");
    let separate = second && plan == "animation" && value(&source, "by").as_f64() == Some(2.0);
    let marked = second && plan == "free"
        && (!fields.contains_key("was") || value(&fields, "was").is_string())
        && value(&fields, "body").is_string() && value(&fields, "acts").is_string()
        && value(&fields, "touched").is_boolean();
    if second && !marked && !separate {
        return Content::Newer;
    }
    if !separate && source.get("by").and_then(|by| by.get().parse::<f64>().ok()).is_some_and(|by| by > BY as f64) {
        return Content::Newer;
    }
    if kept::too_deep(text) {
        return Content::Damaged("nested too deeply".into());
    }
    let knows_all = fields.keys().all(|name| FIELDS.contains(&name.as_str())
        || (marked && matches!(name.as_str(), "body" | "acts" | "touched")));
    let reads = |name: &str| matches!(value(&fields, name), Value::Null | Value::String(_));
    if knows_all && reads("name") && reads("was") {
        Content::Good
    } else {
        Content::Newer
    }
}

/// One of version 3. Only an object's and that of an animation with things in it are known, with these fields and no others. Everything else
/// a later version wrote, and that is said first: nothing of it is called damaged, however deep it is nested. The thing's id stands beside it
/// and in it, and one with two of them is damaged. What else is in the thing is the page's to judge.
fn examine_apart(text: &str, fields: &Fields<'_>) -> Content {
    let Some(source) = fields.get("source").and_then(|raw| serde_json::from_str::<Fields>(raw.get()).ok()) else {
        return Content::Newer;
    };
    let plan = value(&source, "plan");
    let Some(thing) = plan.as_str().filter(|plan| APART.contains(plan)) else {
        return Content::Newer;
    };
    // (These two are only there on the way to the deleted ones and back.)
    let went = |name: &str| matches!(name, "withCompanion" | "wentAlong") && value(&source, name) == true;
    let knows_all = value(fields, "format").as_str() == Some(FORMAT)
        && value(&source, "by").as_f64() == Some(APART_BY as f64)
        && fields.keys().all(|name| FIELDS.contains(&name.as_str()))
        && source.keys().all(|name| APART_FIELDS.contains(&name.as_str()) || name.as_str() == thing || went(name.as_str()))
        && ["name", "was"].iter().all(|name| matches!(value(fields, name), Value::Null | Value::String(_)));
    if !knows_all || kept::too_deep(text) {
        return Content::Newer;
    }
    let beside = value(&source, "id");
    let inside = source.get(thing).and_then(|raw| serde_json::from_str::<Fields>(raw.get()).ok()).map(|its| value(&its, "id"));
    if beside.is_string() && inside.as_ref() == Some(&beside) {
        Content::Good
    } else {
        Content::Damaged("the id beside it is not the one in it".into())
    }
}

/// A draft's whole text, as it is kept in memory.
#[derive(Clone)]
struct Draft(String);

impl File for Draft {
    const LOG: &'static str = "draft";
    const WRONG: Code = Code::NotADraft;

    fn examine(text: &str) -> kept::Content<Draft> {
        match examine(text) {
            Content::Good => kept::Content::Good(Draft(text.to_string())),
            Content::Newer => kept::Content::Newer,
            Content::Damaged(why) => kept::Content::Damaged(why),
        }
    }

    fn text(&self) -> &str {
        &self.0
    }
}

/// The drafts (`app.state::<Drafts>()`).
pub struct Drafts(Store<Draft>);

impl Drafts {
    /// Reads the folder `made/drafts` in `config`, the app's config folder. It is made with the first save.
    pub fn open(config: &Path, log: Log) -> Drafts {
        Drafts::open_by(config, log, Arc::new(SystemTime::now))
    }

    /// The same with a clock of its own, for the tests.
    pub(crate) fn open_by(config: &Path, log: Log, clock: Clock) -> Drafts {
        Drafts(Store::open(config.join(made::FOLDER).join(FOLDER), log, clock).0)
    }

    /// While this is held no draft comes, changes or goes (`Store::hold`).
    pub fn hold(&self) -> MutexGuard<'_, ()> {
        self.0.hold()
    }

    /// Waits for a change under way.
    pub fn finish(&self) {
        drop(self.hold());
    }

    pub fn busy(&self) -> bool {
        self.0.busy()
    }

    /// Called under both locks, including on the path that saw no drafts.
    pub(crate) fn has_work(&self, owner: &str, together: bool) -> bool {
        self.whole().files.iter().any(|entry| {
            let file = serde_json::from_str::<Value>(&entry.text).unwrap_or_default();
            let source = &file["source"];
            (source["for"] == owner && (source["plan"] == "animation" || (together && source["plan"] == "skin")))
                || (together && entry.id == owner && source["withCompanion"] == true)
        })
    }

    /// Each one's whole file.
    pub fn whole(&self) -> Listing {
        self.0.listing(Draft::text)
    }

    /// The files at start that are not among the drafts.
    pub fn listed_problems(&self) -> Vec<kept::ListedProblem> {
        self.0.listed_problems()
    }

    #[cfg(test)]
    pub fn problems(&self) -> Vec<Problem> {
        self.0.problems()
    }
}

// ---------- the settings window's commands ----------

fn announce(panel: &Panel, change: Change<'_, Draft>) {
    match change {
        Change::Saved { id, rev, file, .. } => panel.draft_saved(id, rev, file.text()),
        Change::Removed { id, rev } => panel.draft_removed(id, rev),
    }
}

fn save(drafts: &Drafts, panel: &Panel, id: &str, text: &str, on: u64) -> Result<Saved, Refused> {
    drafts.0.save(id, &as_written(text), on, |change| announce(panel, change))
}

fn delete(drafts: &Drafts, panel: &Panel, id: &str, on: Option<u64>, used: bool) -> Result<Gone, Refused> {
    drafts.0.delete(id, on, used, |change| announce(panel, change))
}

/// Deletes a draft that was used in what is kept as `into`, only if that is still there with the number the page last heard
/// of. Another window can have changed it since, or deleted it: then this draft may be the only one left that has the drawing.
fn delete_used_in((made, drafts): (&Made, &Drafts), panel: &Panel, id: &str, on: Option<u64>, into: (&str, Option<u64>)) -> Result<Gone, Refused> {
    let _still = made.hold();
    if !into.1.is_some_and(|rev| made.is_still(into.0, rev)) {
        let why = refused(Code::Changed, "what it was used in has changed since, or is gone");
        return Err(Refused { now: Some(Now::Companion(drafts.0.now(id))), ..why });
    }
    delete(drafts, panel, id, on, true)
}

fn restore(drafts: &Drafts, panel: &Panel, id: &str, on: Option<u64>, which: Option<&str>) -> Result<Kept, Refused> {
    drafts.0.restore(id, on, which, |change| announce(panel, change))
}

async fn on_disk<T: Send + 'static>(
    app: AppHandle,
    work: impl FnOnce(&Drafts, &Panel) -> Result<T, Refused> + Send + 'static,
) -> Result<T, Refused> {
    off_thread(move || work(app.state::<Drafts>().inner(), app.state::<Panel>().inner())).await
}

/// Saves a draft (`Store::save`): `on` is the number of what the page has for it.
#[tauri::command]
pub async fn draft_save(window: WebviewWindow, id: String, text: String, on: u64) -> Result<Saved, Refused> {
    let app = asked_by_settings(&window)?;
    let parent = app.clone();
    on_disk(app, move |drafts, panel| {
        let file = serde_json::from_str::<Value>(&text).unwrap_or_default();
        let source = &file["source"];
        let made = parent.state::<Made>();
        let _guard = if source["plan"] == "animation" && source["by"].as_f64() == Some(2.0) && examine(&text) == Content::Good {
            let guard = made.hold();
            if !source["for"].as_str().is_some_and(|id| made.is_companion(id)) {
                return Err(refused(Code::NotFound, "its companion is gone"));
            }
            Some(guard)
        } else {
            None
        };
        save(drafts, panel, &id, &text, on)
    }).await
}

/// With `on`, only delete that revision. `used`: "Use it" has put it into its companion. That can have changed again since, so
/// the last one used is kept too, but it is no deleted one: `draft_deleted` doesn't list it. With `into`, the id of what it was
/// used in, and `into_rev`, the number that had then, it goes only if that is still so (`delete_used_in`).
#[tauri::command]
pub async fn draft_delete(
    window: WebviewWindow,
    id: String,
    on: Option<u64>,
    used: Option<bool>,
    into: Option<String>,
    into_rev: Option<u64>,
    entry: Option<kept::Target>,
) -> Result<Gone, Refused> {
    let app = asked_by_settings(&window)?;
    if let Some(entry) = entry {
        let handle = app.clone();
        return on_disk(app, move |drafts, panel| {
            let made = handle.state::<Made>();
            let _made = made.hold();
            drafts.0.erase_problem(&id, on.unwrap_or_default(), &entry, |change| announce(panel, change), |rev, problems| {
                panel.file_problems(true, rev, problems);
                handle.state::<crate::overlay::Overlays>().file_problems(true, rev);
            })
        }).await;
    }
    let made = app.clone();
    on_disk(app, move |drafts, panel| match into {
        Some(into) if used == Some(true) => {
            delete_used_in((made.state::<Made>().inner(), drafts), panel, &id, on, (&into, into_rev))
        }
        _ => delete(drafts, panel, &id, on, used == Some(true)),
    })
    .await
}

/// Brings back a deleted one (`Store::restore`): the one that `which` names, with `on` only if that is its number. Without
/// `which` the one that was deleted last, with `on` only if nothing has become of it since that number.
#[tauri::command]
pub async fn draft_restore(window: WebviewWindow, id: String, on: Option<u64>, which: Option<String>, owner: Option<String>) -> Result<Kept, Refused> {
    let app = asked_by_settings(&window)?;
    let parent = app.clone();
    on_disk(app, move |drafts, panel| {
        let made = parent.state::<Made>();
        let _guard = owner.as_ref().map(|_| made.hold());
        if owner.is_some_and(|id| !made.is_companion(&id)) {
            return Err(refused(Code::Changed, "its companion is gone"));
        }
        restore(drafts, panel, &id, on, which.as_deref())
    }).await
}

/// Those that were deleted and can be brought back, the newest first (`Store::deleted`).
#[tauri::command]
pub async fn draft_deleted(window: WebviewWindow) -> Result<Deleted, Refused> {
    on_disk(asked_by_settings(&window)?, |drafts, _| drafts.0.deleted()).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::kept::{MAX_COUNT, MAX_FILE};
    use crate::made::{Entry, Made, Now, Trouble, DELETED};
    use serde_json::json;
    use std::fs;
    use std::path::PathBuf;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::{mpsc, Arc};
    use std::time::{Duration, SystemTime};

    const A: &str = "my-aaaaaaaaaaaa";
    const B: &str = "my-b0b0b0b0b0b0";
    const DAY: Duration = Duration::from_secs(24 * 60 * 60);
    const COMPANION: &str = r#"{ "format": "companion", "version": 1, "design": {} }"#;

    #[test]
    fn only_the_confirmed_entry_goes_even_without_a_bin() {
        let config = Config::new("one-problem");
        let refused = r#"{"format":"companion-draft","version":1,"source":{}}"#;
        kept::check_problem_entries::<Draft>(&config.at("files"), refused, &text("repaired"));
    }

    /// A config folder for one test, removed when it ends.
    struct Config(PathBuf);

    impl Config {
        fn new(name: &str) -> Config {
            static N: AtomicUsize = AtomicUsize::new(0);
            let n = N.fetch_add(1, Ordering::SeqCst);
            let dir = std::env::temp_dir().join(format!("companions-drafts-test-{}-{name}-{n}", std::process::id()));
            let _ = fs::remove_dir_all(&dir);
            fs::create_dir_all(&dir).unwrap();
            Config(dir)
        }
        fn open(&self) -> Drafts {
            Drafts::open(&self.0, Arc::new(|_| {}))
        }
        fn made(&self) -> Made {
            Made::open(&self.0, Arc::new(|_| {}))
        }
        /// A path in `made/drafts/`.
        fn at(&self, name: &str) -> PathBuf {
            self.0.join("made").join("drafts").join(name)
        }
        fn read(&self, name: &str) -> Option<String> {
            fs::read_to_string(self.at(name)).ok()
        }
        fn write(&self, name: &str, text: &str) {
            let path = self.at(name);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, text).unwrap();
        }
        fn set_age(&self, name: &str, age: Duration) {
            fs::File::options().write(true).open(self.at(name)).unwrap().set_modified(SystemTime::now() - age).unwrap();
        }
    }

    impl Drop for Config {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    /// A draft's text; `more` is what its source says besides.
    fn text(more: &str) -> String {
        format!(r#"{{"format":"companion-draft","version":1,"name":null,"was":null,"source":{{"plan":"free","by":1,"more":"{more}"}}}}"#)
    }

    fn file(id: &str) -> String {
        format!("{id}.json")
    }

    /// Brings back whatever was deleted last.
    fn restore(drafts: &Drafts, panel: &Panel, id: &str) -> Result<Kept, Refused> {
        super::restore(drafts, panel, id, None, None)
    }

    fn delete(drafts: &Drafts, panel: &Panel, id: &str, on: Option<u64>) -> Result<Gone, Refused> {
        super::delete(drafts, panel, id, on, false)
    }

    /// The only one of an id among the deleted that has a number.
    fn gone(config: &Config, id: &str) -> String {
        let names = fs::read_dir(config.at(DELETED)).unwrap().map(|entry| entry.unwrap().file_name().into_string().unwrap());
        let names: Vec<_> = names.filter(|name| name.starts_with(&format!("{id}.")) && *name != file(id)).collect();
        assert_eq!(names.len(), 1, "{names:?}");
        format!("{DELETED}/{}", names[0])
    }

    fn code<T>(answer: Result<T, Refused>) -> Result<(), Code> {
        answer.map(|_| ()).map_err(|e| e.code)
    }

    #[test]
    fn version_two_drafts_are_checked_before_the_depth_limit() {
        for file in [
            json!({"format": FORMAT, "version": 2, "body": "b", "acts": "a", "touched": false, "source": {"plan": "free", "by": 1}}),
            json!({"format": FORMAT, "version": 2, "source": {"plan": "animation", "by": 2, "for": A}}),
            json!({"format": FORMAT, "version": 2, "source": {"plan": "animation", "by": 2, "for": A, "deleted": true}}),
        ] {
            for depth in [63, 64, 65, 3000] {
                let nested = format!("{}0{}", "[".repeat(depth - 1), "]".repeat(depth - 1));
                let text = file.to_string().replace(r#""source":"#, &format!(r#""source":{nested},"source":"#));
                if depth <= 64 {
                    assert_eq!(examine(&text), Content::Good);
                } else {
                    assert!(matches!(examine(&text), Content::Damaged(_)));
                }
                let later = text.replace(r#""by":1"#, r#""by":3"#).replace(r#""by":2"#, r#""by":3"#);
                assert_eq!(examine(&later), Content::Newer);
                assert_eq!(examine(&text.replace(r#""version":2"#, r#""version":3"#)), Content::Newer);
            }
        }
    }

    /// A draft of version 3 as the page writes it, of an object and of an animation with things in it.
    fn apart() -> [Value; 2] {
        [("object", "everyone"), ("scene", "ares")].map(|(plan, whose)| {
            json!({"format": FORMAT, "version": 3, "name": "Tower", "was": null,
                "source": {"plan": plan, "by": 1, "for": whose, "id": B, plan: {"id": B, "rows": [{"later": [1]}]}}})
        })
    }

    #[test]
    fn a_draft_of_version_three_is_an_object_or_an_animation_with_things_in_it() {
        for file in apart() {
            let plan = file["source"]["plan"].as_str().unwrap().to_string();
            let with = |change: &dyn Fn(&mut Value)| {
                let mut file = file.clone();
                change(&mut file);
                file.to_string()
            };
            let good: [&dyn Fn(&mut Value); 7] = [
                &|_| {},
                &|file| file["version"] = json!(3.0),
                &|file| file["name"] = Value::Null,
                &|file| file["was"] = json!("a1"),
                &|file| { file.as_object_mut().unwrap().remove("was"); },
                &|file| file["source"]["wentAlong"] = json!(true),
                // (The page judges what is in it, and shows it locked.)
                &|file| file["source"][&plan]["mood"] = json!("happy"),
            ];
            for change in good {
                let text = with(change);
                assert_eq!(examine(&text), Content::Good, "{text}");
            }
            let newer: [&dyn Fn(&mut Value); 15] = [
                &|file| file["version"] = json!(4),
                &|file| file["version"] = json!(2),
                &|file| file["format"] = json!("companion-sketch"),
                &|file| file["mood"] = json!("happy"),
                &|file| file["name"] = json!(["Tower"]),
                &|file| file["was"] = json!(7),
                &|file| file["source"] = Value::Null,
                &|file| file["source"] = json!([]),
                &|file| { file.as_object_mut().unwrap().remove("source"); },
                &|file| file["source"]["plan"] = json!("free"),
                &|file| file["source"]["plan"] = json!([plan]),
                &|file| file["source"]["by"] = json!(2),
                &|file| { file["source"].as_object_mut().unwrap().remove("by"); },
                &|file| file["source"]["mood"] = json!("happy"),
                &|file| file["source"]["wentAlong"] = json!("home"),
            ];
            for change in newer {
                let text = with(change);
                assert_eq!(examine(&text), Content::Newer, "{text}");
                // Also when the two ids aren't the same: what is unknown is said first.
                let both = with(&|file| { change(file); if file["source"].is_object() { file["source"]["id"] = json!(A); } });
                assert_eq!(examine(&both), Content::Newer, "{both}");
            }
            let damaged: [&dyn Fn(&mut Value); 6] = [
                &|file| file["source"]["id"] = json!(A),
                &|file| file["source"]["id"] = Value::Null,
                &|file| { file["source"].as_object_mut().unwrap().remove("id"); },
                &|file| { file["source"][&plan].as_object_mut().unwrap().remove("id"); },
                &|file| file["source"][&plan] = json!([]),
                &|file| { file["source"].as_object_mut().unwrap().remove(&plan); },
            ];
            for change in damaged {
                let text = with(change);
                assert!(matches!(examine(&text), Content::Damaged(_)), "{text}");
            }
            // Under version 1 it's what it always was there: a source the page can't read.
            assert_eq!(examine(&with(&|file| file["version"] = json!(1))), Content::Good);
        }
    }

    #[test]
    fn a_draft_of_version_three_is_never_damaged_for_its_depth() {
        for file in apart() {
            for depth in [60, 61, 62, 100, 3000] {
                // (Three braces are around it: the file's, the source's and the thing's.)
                let nested = format!("{}0{}", "[".repeat(depth), "]".repeat(depth));
                let text = file.to_string().replace(r#""rows":"#, &format!(r#""deep":{nested},"rows":"#));
                assert_ne!(text, file.to_string());
                assert_eq!(examine(&text), if depth <= 61 { Content::Good } else { Content::Newer }, "{depth}");
            }
        }
    }

    #[test]
    fn a_draft_of_version_three_is_kept_to_the_letter_and_goes_and_comes_back() {
        let config = Config::new("version-three");
        let panel = Panel::default();
        let [object, scene] = apart().map(|file| file.to_string());
        let drafts = config.open();
        save(&drafts, &panel, A, &object, 0).unwrap();
        save(&drafts, &panel, B, &scene, 0).unwrap();
        let drafts = config.open();
        assert!(drafts.problems().is_empty());
        assert_eq!(drafts.whole().files.iter().map(|one| one.text.clone()).collect::<Vec<_>>(), [object.clone(), scene.clone()]);
        // Nothing takes its place that says more than this version knows, or less than it has to.
        let rev = drafts.0.now(B).rev;
        assert_eq!(code(save(&drafts, &panel, B, &scene.replace(r#""by":1"#, r#""by":2"#), rev)), Err(Code::Newer));
        assert_eq!(code(save(&drafts, &panel, B, &scene.replacen(B, A, 1), rev)), Err(Code::NotADraft));
        assert_eq!(config.read(&file(B)), Some(scene.clone()));
        let on = delete(&drafts, &panel, B, Some(rev)).unwrap().rev;
        assert_eq!(config.read(&file(B)), None);
        assert_eq!(super::restore(&drafts, &panel, B, Some(on), None).unwrap().text, Some(scene.clone()));
        assert_eq!(config.read(&file(B)), Some(scene));
    }

    #[test]
    fn an_unfinished_animation_with_things_in_it_never_holds_up_its_companion() {
        let config = Config::new("scene-has-work");
        let (drafts, panel) = (config.open(), Panel::default());
        let [_, mut scene] = apart();
        scene["source"]["for"] = json!(A);
        save(&drafts, &panel, B, &scene.to_string(), 0).unwrap();
        assert!(!drafts.has_work(A, false) && !drafts.has_work(A, true));
        let skin = json!({"format": FORMAT, "version": 1, "source": {"plan": "skin", "by": 1, "for": A}});
        save(&drafts, &panel, "my-cccccccccccc", &skin.to_string(), 0).unwrap();
        assert!(!drafts.has_work(A, false) && drafts.has_work(A, true));
    }

    #[test]
    fn one_of_version_three_that_is_not_read_says_what_it_is_called_and_whose_it_is() {
        let config = Config::new("scene-name");
        let third = "my-cccccccccccc";
        let [object, scene] = apart();
        for (id, mut one, whose) in [(A, scene.clone(), json!("ares")), (B, scene, json!(A)), (third, object, json!("everyone"))] {
            one["source"]["for"] = whose;
            one["source"]["by"] = json!(2);
            config.write(&file(id), &one.to_string());
        }
        let rows = config.open().listed_problems();
        let said: BTreeMap<_, _> = rows.iter().map(|row| (row.info.id.as_str(), (row.info.problem, row.name.as_deref(), row.companion.as_deref()))).collect();
        assert_eq!(said, BTreeMap::from([
            (A, (Trouble::Newer, Some("Tower"), Some("ares"))),
            (B, (Trouble::Newer, Some("Tower"), Some(A))),
            (third, (Trouble::Newer, Some("Tower"), None)),
        ]));
    }

    #[test]
    fn an_unopened_animation_names_its_companion_even_without_a_name() {
        let config = Config::new("animation-name");
        let third = "my-cccccccccccc";
        for (id, name, named) in [(A, Some("Nap"), None), (B, None, None), (third, None, Some("Nap"))] {
            let text = json!({"format": FORMAT, "version": 3, "source": {"plan": "animation", "for": A, "named": named, "play": {"name": name}}});
            config.write(&file(id), &text.to_string());
        }
        let drafts = config.open();
        let rows = drafts.listed_problems();
        assert_eq!(rows.len(), 3);
        for row in rows {
            assert_eq!(row.companion.as_deref(), Some(A));
            assert_eq!(row.name.as_deref(), if row.info.id == B { None } else { Some("Nap") });
            let target = kept::Target { file: row.info.file, stamp: row.stamp };
            drafts.0.erase_problem(&row.info.id, 0, &target, |_| {}, |_, _| {}).unwrap();
        }
        assert!(config.open().listed_problems().is_empty());
    }

    #[test]
    fn a_draft_is_a_format_a_version_and_a_source() {
        let good = [
            text(""),
            r#" { "source": { }, "version": 1, "format": "companion-draft" } "#.into(),
            r#"{"format":"companion-draft","version":1,"name":"Ü","was":"a1","source":{"by":1,"later":{"on":[1]}}}"#.into(),
            r#"{"format":"companion-draft","version":1.0,"source":{}}"#.into(),
            r#"{"format":"companion-draft","version":10e-1,"source":{}}"#.into(),
        ];
        for text in good {
            assert_eq!(examine(&text), Content::Good, "{text}");
        }
        let newer = [
            r#"{"format":"companion-draft","version":2}"#,
            r#"{"format":"companion-draft","version":2.0,"source":{}}"#,
            r#"{"format":"companion-draft","version":1e400,"source":{}}"#,
            r#"{"format":"companion-sketch","version":2,"source":{}}"#,
            r#"{"format":{"name":"companion-draft"},"version":2,"drawing":[]}"#,
            r#"{"version":3}"#,
            r#"{"format":"companion-draft","version":1,"source":{},"mood":"happy"}"#,
            r#"{"format":"companion-draft","version":1,"source":{"by":2}}"#,
            r#"{"format":"companion-draft","version":1,"source":{},"name":["Pebble"]}"#,
            r#"{"format":"companion-draft","version":1,"source":{},"was":7}"#,
        ];
        for text in newer {
            assert_eq!(examine(text), Content::Newer, "{text}");
        }
        let damaged = [
            "", "{", "[]", "null", "7", r#""text""#, "{}", COMPANION,
            r#"{"format":"companion-draft","source":{}}"#,
            r#"{"format":"companion-draft","version":0,"source":{}}"#,
            r#"{"format":"companion-draft","version":1.5,"source":{}}"#,
            r#"{"format":"companion-sketch","version":1,"source":{}}"#,
            r#"{"format":"companion-draft","version":"1","source":{}}"#,
            r#"{"format":"companion-draft","version":1}"#,
            r#"{"format":"companion-draft","version":1,"source":null}"#,
            r#"{"format":"companion-draft","version":1,"source":[]}"#,
            r#"["companion-draft",1,null,null,{}]"#,
        ];
        for text in damaged {
            assert!(matches!(examine(text), Content::Damaged(_)), "{text}");
        }
    }

    #[test]
    fn the_last_format_and_version_of_a_draft_count_at_save_and_restart() {
        let config = Config::new("headers");
        let (drafts, panel) = (config.open(), Panel::default());
        let original = r#"{"format":"other","version":2,"format":"companion-draft","version":1,"source":{}}"#;
        save(&drafts, &panel, A, original, 0).unwrap();
        let other = r#"{"format":"companion-draft","format":"other","version":1,"source":{}}"#;
        let later = r#"{"format":"companion-draft","version":1,"version":2,"source":{}}"#;
        assert_eq!(code(save(&drafts, &panel, A, other, 1)), Err(Code::NotADraft));
        assert_eq!(code(save(&drafts, &panel, A, later, 1)), Err(Code::Newer));
        let next = config.open();
        assert_eq!(next.whole().files[0].text, original);
        assert!(next.listed_problems().is_empty());
    }

    #[test]
    fn a_draft_is_there_at_the_next_start_and_its_companion_knows_nothing_of_it() {
        let config = Config::new("round-trip");
        let (drafts, made, panel) = (config.open(), config.made(), Panel::default());
        let heard = panel.listen();
        made.save(A, COMPANION, 0, |_| {}).unwrap();
        assert_eq!(json!(save(&drafts, &panel, A, &text("1"), 0).unwrap()), json!({ "id": A, "rev": 1 }));
        assert_eq!(save(&drafts, &panel, A, &text("2"), 1).unwrap().rev, 2);
        assert_eq!(config.read(&file(A)), Some(text("2")), "in place when the answer comes");

        // Each has its own numbers, its own file and its own place for deleted ones.
        assert_eq!((made.whole().rev, made.now(A).text.as_deref()), (1, Some(COMPANION)));
        made.delete(A, 1, |_| {}).unwrap();
        assert_eq!(drafts.whole(), Listing { rev: 2, files: vec![Entry { id: A.into(), rev: 2, text: text("2") }] });
        assert_eq!(delete(&drafts, &panel, A, None).unwrap().rev, 3);
        assert_eq!((config.read(&file(A)), config.read(&gone(&config, A))), (None, Some(text("2"))));
        assert_eq!(made.restore(A, 2, |_| {}).unwrap().text.as_deref(), Some(COMPANION));
        assert_eq!(restore(&drafts, &panel, A).unwrap(), Kept { id: A.into(), rev: 4, text: Some(text("2")) });

        // The settings window hears of all that, in words of its own. (No overlay can: it isn't asked for.)
        assert_eq!(*heard.lock().unwrap(), [
            json!({ "type": "draftSaved", "id": A, "rev": 1, "text": text("1") }),
            json!({ "type": "draftSaved", "id": A, "rev": 2, "text": text("2") }),
            json!({ "type": "draftRemoved", "id": A, "rev": 3 }),
            json!({ "type": "draftSaved", "id": A, "rev": 4, "text": text("2") }),
        ]);
        let next = config.open();
        assert_eq!(next.whole(), Listing { rev: 1, files: vec![Entry { id: A.into(), rev: 1, text: text("2") }] });
        assert!(next.problems().is_empty());
        let next = config.made();
        assert_eq!((next.ids(), next.problems()), (vec![A.to_string()], Vec::new()), "their folder is none of the companions'");
    }

    #[test]
    fn nobodys_newer_draft_is_written_over_or_deleted() {
        let config = Config::new("changed");
        let (drafts, panel) = (config.open(), Panel::default());
        save(&drafts, &panel, A, &text("1"), 0).unwrap();
        save(&drafts, &panel, A, &text("2"), 1).unwrap();
        let heard = panel.listen();
        let now = Some(Now::Companion(Kept { id: A.into(), rev: 2, text: Some(text("2")) }));
        let refused = save(&drafts, &panel, A, &text("3"), 1).unwrap_err();
        assert_eq!((refused.code, refused.now), (Code::Changed, now.clone()));
        let refused = delete(&drafts, &panel, A, Some(1)).unwrap_err();
        assert_eq!((refused.code, refused.now), (Code::Changed, now));
        assert!(heard.lock().unwrap().is_empty());
        assert_eq!(config.read(&file(A)), Some(text("2")));
        assert_eq!(delete(&drafts, &panel, A, Some(2)).unwrap().rev, 3);
        assert_eq!(code(delete(&drafts, &panel, A, Some(3))), Err(Code::NotFound));
    }

    #[test]
    fn a_draft_that_was_not_loaded_at_the_start_is_not_written_over() {
        // Its folder couldn't be listed at the start, and is there again later.
        let config = Config::new("not-loaded");
        let folder = config.0.join("made").join("drafts");
        fs::create_dir_all(config.0.join("made")).unwrap();
        fs::write(&folder, "in the way").unwrap();
        let (drafts, panel) = (config.open(), Panel::default());
        assert_eq!(json!(drafts.problems()), json!([{ "problem": "unreadable" }]));
        fs::remove_file(&folder).unwrap();
        config.write(&file(A), &text("1"));
        let heard = panel.listen();
        let refused = save(&drafts, &panel, A, &text("2"), 0).unwrap_err();
        assert_eq!((refused.code, refused.now), (Code::Changed, Some(Now::Companion(Kept { id: A.into(), rev: 1, text: Some(text("1")) }))));
        assert_eq!(config.read(&file(A)), Some(text("1")));
        assert_eq!(*heard.lock().unwrap(), [json!({ "type": "draftSaved", "id": A, "rev": 1, "text": text("1") })]);
        assert_eq!(save(&drafts, &panel, A, &text("2"), 1).unwrap().rev, 2);
        assert_eq!(config.read(&file(A)), Some(text("2")));
    }

    #[test]
    fn what_another_program_wrote_is_told_and_the_next_change_builds_on_it() {
        let config = Config::new("others");
        let (drafts, panel) = (config.open(), Panel::default());
        let now = |rev, more| Some(Now::Companion(Kept { id: A.into(), rev, text: Some(text(more)) }));
        save(&drafts, &panel, A, &text("1"), 0).unwrap();
        // The same text again is no change.
        config.write(&file(A), &text("1"));
        assert_eq!(save(&drafts, &panel, A, &text("2"), 1).unwrap().rev, 2);

        let heard = panel.listen();
        config.write(&file(A), &text("theirs"));
        let refused = save(&drafts, &panel, A, &text("3"), 2).unwrap_err();
        assert_eq!((refused.code, refused.now), (Code::Changed, now(3, "theirs")));
        config.write(&file(A), &text("theirs again"));
        let refused = delete(&drafts, &panel, A, Some(3)).unwrap_err();
        assert_eq!((refused.code, refused.now), (Code::Changed, now(4, "theirs again")));
        // Also when the page takes any.
        config.write(&file(A), &text("and again"));
        let refused = delete(&drafts, &panel, A, None).unwrap_err();
        assert_eq!((refused.code, refused.now), (Code::Changed, now(5, "and again")));
        assert_eq!(*heard.lock().unwrap(), [
            json!({ "type": "draftSaved", "id": A, "rev": 3, "text": text("theirs") }),
            json!({ "type": "draftSaved", "id": A, "rev": 4, "text": text("theirs again") }),
            json!({ "type": "draftSaved", "id": A, "rev": 5, "text": text("and again") }),
        ]);
        assert_eq!(config.read(&file(A)), Some(text("and again")), "nothing was written over");
        assert!(!config.at(DELETED).exists());
        // An old number is refused with what is really there, too.
        config.write(&file(A), &text("newest"));
        assert_eq!(save(&drafts, &panel, A, &text("3"), 1).unwrap_err().now, now(6, "newest"));
        assert_eq!(delete(&drafts, &panel, A, Some(6)).unwrap().rev, 7);
        assert_eq!(config.read(&gone(&config, A)), Some(text("newest")));
    }

    #[test]
    fn what_is_deleted_comes_back_also_when_its_file_was_damaged_or_taken_away_meanwhile() {
        let config = Config::new("delete-from-memory");
        let (drafts, panel) = (config.open(), Panel::default());
        let deleted = format!("{DELETED}/{}", file(A));
        for (n, damage) in [None, Some("{ half of it"), None, Some("")].into_iter().enumerate() {
            let whole = text(&n.to_string());
            save(&drafts, &panel, A, &whole, drafts.0.now(A).rev).unwrap();
            // An older one that was deleted before never comes in its place, also while only its file is gone.
            config.write(&deleted, &text("older"));
            match damage {
                Some(damage) => config.write(&file(A), damage),
                None => fs::remove_file(config.at(&file(A))).unwrap(),
            }
            assert_eq!(code(restore(&drafts, &panel, A)), Err(Code::NotFound), "it is there");
            assert_eq!(drafts.0.now(A).text.as_ref(), Some(&whole));
            assert_eq!(code(delete(&drafts, &panel, A, None)), Ok(()));
            assert_eq!((config.read(&file(A)), config.read(&gone(&config, A)), config.read(&deleted)), (None, Some(whole.clone()), Some(text("older"))));
            assert_eq!(restore(&drafts, &panel, A).unwrap().text, Some(whole));
        }
    }

    #[test]
    fn what_a_newer_version_wrote_stays_as_it_is_and_what_is_damaged_goes_aside() {
        let config = Config::new("problems");
        let panel = Panel::default();
        let newer = r#"{"format":"companion-draft","version":1,"source":{},"mood":"happy"}"#;
        config.write(&file(A), newer);
        config.write(&file(B), "{ half of it");
        config.write("my-cccccccccccc.json", &text("good"));
        let drafts = config.open();
        assert_eq!(drafts.whole().files.len(), 1, "the rest goes on");
        let aside = "my-b0b0b0b0b0b0.damaged.json";
        assert_eq!(drafts.problems(), [
            Problem { id: A.into(), problem: Trouble::Newer, file: file(A) },
            Problem { id: B.into(), problem: Trouble::Damaged, file: aside.into() },
        ]);
        assert_eq!(config.read(aside).as_deref(), Some("{ half of it"));
        assert_eq!(code(save(&drafts, &panel, A, &text(""), 0)), Err(Code::Newer));
        assert_eq!(code(delete(&drafts, &panel, A, None)), Err(Code::Newer));
        assert_eq!(config.read(&file(A)).as_deref(), Some(newer));
        // A deleted one from a newer version isn't brought back, and stays too.
        config.write(&format!("{DELETED}/{}", file(B)), newer);
        assert_eq!(code(restore(&drafts, &panel, B)), Err(Code::Newer));
        assert_eq!(config.read(&format!("{DELETED}/{}", file(B))).as_deref(), Some(newer));
        // The page can't write one either, nor something that is no draft.
        assert_eq!(code(save(&drafts, &panel, B, newer, 0)), Err(Code::Newer));
        assert_eq!(code(save(&drafts, &panel, B, COMPANION, 0)), Err(Code::NotADraft));
        assert_eq!(json!(Code::NotADraft), json!("not-a-draft"));
        assert_eq!(code(save(&drafts, &panel, "../made", &text(""), 0)), Err(Code::BadId));
    }

    #[test]
    fn a_draft_of_a_newer_format_waits_for_the_app_that_knows_it() {
        let config = Config::new("newer-format");
        let panel = Panel::default();
        // Another format altogether: only its version says that it is a later one's.
        let newer = r#"{ "format": "companion-sketch", "version": 2, "layers": [] }"#;
        let deleted = format!("{DELETED}/{}", file(B));
        for name in [&file(A), &deleted] {
            config.write(name, newer);
            config.set_age(name, 60 * DAY);
        }
        for _ in 0..2 {
            let drafts = config.open();
            assert_eq!(drafts.problems(), [Problem { id: A.into(), problem: Trouble::Newer, file: file(A) }]);
            assert_eq!(code(save(&drafts, &panel, A, &text(""), 0)), Err(Code::Newer));
            assert_eq!(code(delete(&drafts, &panel, A, None)), Err(Code::Newer));
            assert_eq!(code(restore(&drafts, &panel, B)), Err(Code::Newer));
            for name in [&file(A), &deleted] {
                assert_eq!(config.read(name).as_deref(), Some(newer), "{name}");
            }
        }
    }

    #[test]
    fn a_version_is_read_however_it_is_written_and_written_as_a_whole_number() {
        let config = Config::new("version-1.0");
        let panel = Panel::default();
        let of = |version: &str| format!(r#"{{ "format": "companion-draft", "version": {version}, "name": "1.0", "source": {{ "version": 1.0 }} }}"#);
        config.write(&file(A), &of("1.0"));
        let drafts = config.open();
        assert!(drafts.problems().is_empty());
        assert_eq!(drafts.whole().files[0].text, of("1.0"), "to the letter");
        for version in ["1.0", "1e0", "1"] {
            let heard = panel.listen();
            save(&drafts, &panel, A, &of(version), drafts.0.now(A).rev).unwrap();
            assert_eq!(config.read(&file(A)), Some(of("1")), "{version}");
            assert_eq!(heard.lock().unwrap()[0]["text"], of("1"), "the window hears what is there");
        }
    }

    #[test]
    fn there_are_fifty_drafts_beside_fifty_companions_and_none_is_too_long() {
        let config = Config::new("limits");
        let (drafts, made, panel) = (config.open(), config.made(), Panel::default());
        for n in 0..MAX_COUNT {
            made.save(&format!("my-{n:012}"), COMPANION, 0, |_| {}).unwrap();
        }
        for n in 0..MAX_COUNT {
            save(&drafts, &panel, &format!("my-{n:012}"), &text(""), 0).unwrap();
        }
        assert_eq!(code(save(&drafts, &panel, A, &text(""), 0)), Err(Code::TooMany));
        assert_eq!(code(save(&drafts, &panel, "my-000000000000", &text("again"), 1)), Ok(()), "one that is there can change");
        let room = MAX_FILE - text("").len();
        assert_eq!(code(save(&drafts, &panel, "my-000000000001", &text(&"x".repeat(room)), 2)), Ok(()));
        assert_eq!(code(save(&drafts, &panel, "my-000000000002", &text(&"x".repeat(room + 1)), 3)), Err(Code::TooBig));
        assert_eq!(code(save(&drafts, &panel, "my-000000000002", &text(&"ä".repeat(room / 2 + 1)), 3)), Err(Code::TooBig), "in bytes");
        assert_eq!(config.read("my-000000000002.json"), Some(text("")), "the last one that was kept stays");

        // One more that somebody put there isn't read, and is left alone. It can be deleted.
        config.write(&file(A), &text("theirs"));
        let drafts = config.open();
        assert_eq!(drafts.whole().files.len(), MAX_COUNT);
        assert_eq!(drafts.problems(), [Problem { id: A.into(), problem: Trouble::TooMany, file: file(A) }]);
        assert_eq!(code(save(&drafts, &panel, A, &text("mine"), 0)), Err(Code::TooMany), "its id is taken");
        assert_eq!(config.read(&file(A)), Some(text("theirs")));
        assert_eq!(code(delete(&drafts, &panel, A, Some(0))), Ok(()));
        assert!(drafts.problems().is_empty());
        assert_eq!(code(restore(&drafts, &panel, A)), Err(Code::TooMany));
        assert_eq!(code(delete(&drafts, &panel, "my-000000000000", None)), Ok(()));
        assert_eq!(restore(&drafts, &panel, A).unwrap().text, Some(text("theirs")), "and it is back once there is room");
    }

    #[test]
    fn deleted_drafts_go_for_good_after_thirty_days() {
        let config = Config::new("clear");
        let (old, recent) = (format!("{DELETED}/{}", file(A)), format!("{DELETED}/{}", file(B)));
        for (name, days) in [(&old, 31), (&recent, 22)] {
            config.write(name, &text(""));
            config.set_age(name, days * DAY);
        }
        // The first start notes what is too old, and one a week later removes it.
        config.open();
        assert!(config.at(&old).exists());
        let in_a_week = Drafts::open_by(&config.0, Arc::new(|_| {}), Arc::new(|| SystemTime::now() + 7 * DAY));
        let (drafts, panel) = (in_a_week, Panel::default());
        assert!(!config.at(&old).exists() && config.at(&recent).exists());
        assert_eq!(code(restore(&drafts, &panel, B)), Ok(()));
        assert_eq!(code(restore(&drafts, &panel, A)), Err(Code::NotFound));
    }

    #[test]
    fn deleted_drafts_are_listed_and_come_back_on_their_number() {
        let config = Config::new("deleted-list");
        let (old, other) = (format!("{DELETED}/{}", file(B)), format!("{DELETED}/my-cccccccccccc.json"));
        config.write(&old, &text("old"));
        config.set_age(&old, 2 * DAY);
        config.write(&other, r#"{"format":"companion-draft","version":2,"source":{}}"#);
        let (drafts, panel) = (config.open(), Panel::default());
        save(&drafts, &panel, A, &text("1"), 0).unwrap();
        let gone = delete(&drafts, &panel, A, None).unwrap().rev;
        let heard = panel.listen();
        let list = drafts.0.deleted().unwrap();
        let listed: Vec<_> = list.all.iter().map(|one| (one.id.as_str(), one.rev, one.text.clone())).collect();
        assert_eq!((listed, list.more), (vec![(A, gone, text("1")), (B, 0, text("old"))], false), "the newest first, and no newer version's");
        assert!(list.all[0].at > list.all[1].at);
        assert!(heard.lock().unwrap().is_empty(), "looking is no change");

        // With the number it had in the list only that very one comes back. Without one, whatever was deleted last.
        save(&drafts, &panel, A, &text("2"), gone).unwrap();
        delete(&drafts, &panel, A, None).unwrap();
        let refused = super::restore(&drafts, &panel, A, Some(gone), None).unwrap_err();
        assert_eq!((refused.code, refused.now), (Code::Changed, Some(Now::Companion(Kept { id: A.into(), rev: 4, text: None }))));
        assert_eq!(super::restore(&drafts, &panel, A, Some(4), None).unwrap(), Kept { id: A.into(), rev: 5, text: Some(text("2")) });
        assert_eq!(super::restore(&drafts, &panel, B, Some(0), None).unwrap().text, Some(text("old")));
        let left: Vec<_> = drafts.0.deleted().unwrap().all.into_iter().map(|one| one.text).collect();
        assert!(left.is_empty(), "both ids are taken: {left:?}");
        delete(&drafts, &panel, A, None).unwrap();
        assert_eq!(restore(&drafts, &panel, A).unwrap().text, Some(text("2")));
    }

    #[test]
    fn a_deleted_draft_this_version_cannot_read_stays_whatever_is_deleted_and_however_long() {
        let newer = r#"{"format":"companion-draft","version":2,"source":{}}"#;
        for (n, theirs) in [newer.to_string(), text(&"x".repeat(MAX_FILE))].into_iter().enumerate() {
            let config = Config::new(&format!("deleted-newer-{n}"));
            let deleted = format!("{DELETED}/{}", file(A));
            config.write(&deleted, &theirs);
            config.set_age(&deleted, 31 * DAY);
            let (drafts, panel) = (config.open(), Panel::default());
            assert_eq!(config.read(&deleted).as_ref(), Some(&theirs), "its days don't count here");
            save(&drafts, &panel, A, &text("1"), 0).unwrap();
            for damage in [None, Some("{ half of it")] {
                if let Some(damage) = damage {
                    config.write(&file(A), damage);
                }
                delete(&drafts, &panel, A, None).unwrap();
                assert_eq!(config.read(&deleted).as_ref(), Some(&theirs), "nothing takes its place");
                assert_eq!(config.read(&gone(&config, A)), Some(text("1")), "it lies beside it");
                assert_eq!(restore(&drafts, &panel, A).unwrap().text, Some(text("1")));
            }
        }
    }

    #[test]
    fn a_companion_waits_for_no_draft_and_no_draft_for_a_companion_but_quitting_waits_for_a_draft() {
        let config = Config::new("order");
        let (drafts, made) = (config.open(), config.made());
        {
            let _still = drafts.hold();
            assert!(drafts.busy() && !made.busy());
            made.save(A, COMPANION, 0, |_| {}).unwrap();
        }
        {
            let _still = made.hold();
            assert!(made.busy() && !drafts.busy());
            save(&drafts, &Panel::default(), A, &text("1"), 0).unwrap();
        }
        assert!(!made.busy() && !drafts.busy());
        std::thread::scope(|scope| {
            let drafts = &drafts;
            let (saving, is_saving) = mpsc::channel();
            let (go_on, goes_on) = mpsc::channel::<()>();
            scope.spawn(move || {
                drafts.0.save(A, &text("2"), 1, |_| {
                    saving.send(()).unwrap();
                    let _ = goes_on.recv();
                })
                .unwrap();
            });
            is_saving.recv().unwrap();
            let quitting = scope.spawn(move || drafts.finish());
            std::thread::sleep(Duration::from_millis(100));
            assert!(!quitting.is_finished(), "it waits as long as the draft is being saved");
            drop(go_on);
        });
        assert_eq!(config.read(&file(A)), Some(text("2")));
    }
}

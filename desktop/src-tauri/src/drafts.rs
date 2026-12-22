//! The drawings a person still works on: one file each, `made/drafts/<id>.json` in the app's config folder. How
//! they are kept is `kept.rs`; here is what a draft's file is, and who hears of its changes.
//!
//! ```json
//! { "format": "companion-draft", "version": 1, "name": "Pebble", "was": null, "source": { … } }
//! ```
//!
//! - Its id is that of the companion it's for, or is going to be for. The two are kept apart: a draft never changes
//!   its companion, and each store has numbers and an order of its own, so a change in one waits for none in the other.
//! - Only the settings window hears of drafts. Nothing here has to do with who is on screen or what they look like.
//! - One with a field this version doesn't know, or a source by a newer one, counts as a newer version's: it stays
//!   as it is. What is in a source beyond that is the page's to judge (`engine/made-file.js`): it doesn't write over a
//!   draft it can't read whole.

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::MutexGuard;

use serde_json::value::RawValue;
use serde_json::Value;
use tauri::{AppHandle, Manager, WebviewWindow};

use crate::kept::{by_version, Change, Content, Kind, Store};
use crate::made::{self, asked_by_settings, off_thread, Code, Kept, Listing, Problem, Refused, Saved};
use crate::panel::Panel;
use crate::settings::Log;

/// The folder in that of the companions.
const FOLDER: &str = "drafts";

/// The file format this app writes and reads, and the newest kind of source it knows (`FREE_BY` in
/// `engine/made-source.js`): `tests/drafts.test.mjs` compares them with the page's.
const FORMAT: &str = "companion-draft";
const VERSION: u64 = 1;
const BY: u64 = 1;
const FIELDS: [&str; 5] = ["format", "version", "name", "was", "source"];
const DRAFTS: Kind = Kind { name: "draft", examine, wrong: Code::NotADraft };

/// An object's fields, each exactly as it is written.
type Fields<'a> = BTreeMap<String, &'a RawValue>;

/// A field's value, null when there is none.
fn value(fields: &Fields<'_>, name: &str) -> Value {
    fields.get(name).and_then(|raw| serde_json::from_str(raw.get()).ok()).unwrap_or_default()
}

/// The one test for every text, from the page or from a file.
fn examine(text: &str) -> Content {
    let fields: Fields = match serde_json::from_str(text) {
        Ok(fields) => fields,
        Err(e) => return Content::Damaged(format!("not a JSON object this app can read: {e}")),
    };
    if value(&fields, "format").as_str() != Some(FORMAT) {
        return Content::Damaged(format!("its format is not {FORMAT:?}"));
    }
    match by_version(&value(&fields, "version"), VERSION) {
        Content::Good => {}
        other => return other,
    }
    let Some(source) = fields.get("source").and_then(|raw| serde_json::from_str::<Fields>(raw.get()).ok()) else {
        return Content::Damaged("its source is not an object".into());
    };
    let knows_all = fields.keys().all(|name| FIELDS.contains(&name.as_str()));
    let reads = |name: &str| matches!(value(&fields, name), Value::Null | Value::String(_));
    let by_newer = value(&source, "by").as_f64().is_some_and(|by| by > BY as f64);
    if knows_all && reads("name") && reads("was") && !by_newer {
        Content::Good
    } else {
        Content::Newer
    }
}

/// The drafts (`app.state::<Drafts>()`).
pub struct Drafts(Store);

impl Drafts {
    /// Reads the folder `made/drafts` in `config`, the app's config folder. It is made with the first save.
    pub fn open(config: &Path, log: Log) -> Drafts {
        Drafts(Store::open(config.join(made::FOLDER).join(FOLDER), DRAFTS, log))
    }

    /// While this is held no draft comes, changes or goes (`Store::hold`).
    fn hold(&self) -> MutexGuard<'_, ()> {
        self.0.hold()
    }

    /// Waits for a change under way.
    pub fn finish(&self) {
        drop(self.hold());
    }

    /// Each one's whole file.
    pub fn whole(&self) -> Listing {
        self.0.whole()
    }

    /// The files at start that are not among the drafts.
    pub fn problems(&self) -> Vec<Problem> {
        self.0.problems()
    }
}

// ---------- the settings window's commands ----------

fn announce(panel: &Panel, change: Change<'_>) {
    match change {
        Change::Saved { id, rev, text } => panel.draft_saved(id, rev, text),
        Change::Removed { id, rev } => panel.draft_removed(id, rev),
    }
}

fn save(drafts: &Drafts, panel: &Panel, id: &str, text: &str, on: u64) -> Result<Saved, Refused> {
    drafts.0.save(id, text, on, |change| announce(panel, change))
}

fn delete(drafts: &Drafts, panel: &Panel, id: &str, on: Option<u64>) -> Result<Kept, Refused> {
    drafts.0.delete(id, on, |change| announce(panel, change))
}

fn restore(drafts: &Drafts, panel: &Panel, id: &str) -> Result<Kept, Refused> {
    drafts.0.restore(id, |change| announce(panel, change))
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
    on_disk(asked_by_settings(&window)?, move |drafts, panel| save(drafts, panel, &id, &text, on)).await
}

/// Deletes a draft (`Store::delete`): with `on`, only if nobody has changed it since that number.
#[tauri::command]
pub async fn draft_delete(window: WebviewWindow, id: String, on: Option<u64>) -> Result<Kept, Refused> {
    on_disk(asked_by_settings(&window)?, move |drafts, panel| delete(drafts, panel, &id, on)).await
}

/// Brings back a deleted one (`Store::restore`).
#[tauri::command]
pub async fn draft_restore(window: WebviewWindow, id: String) -> Result<Kept, Refused> {
    on_disk(asked_by_settings(&window)?, move |drafts, panel| restore(drafts, panel, &id)).await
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

    fn code<T>(answer: Result<T, Refused>) -> Result<(), Code> {
        answer.map(|_| ()).map_err(|e| e.code)
    }

    #[test]
    fn a_draft_is_a_format_a_version_and_a_source() {
        let good = [
            text(""),
            r#" { "source": { }, "version": 1, "format": "companion-draft" } "#.into(),
            r#"{"format":"companion-draft","version":1,"name":"Ü","was":"a1","source":{"by":1,"later":{"on":[1]}}}"#.into(),
        ];
        for text in good {
            assert_eq!(examine(&text), Content::Good, "{text}");
        }
        let newer = [
            r#"{"format":"companion-draft","version":2}"#,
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
        assert_eq!((config.read(&file(A)), config.read(&format!("{DELETED}/{}", file(A)))), (None, Some(text("2"))));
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
        assert_eq!(config.read(&format!("{DELETED}/{}", file(A))), Some(text("newest")));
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
            assert_eq!((config.read(&file(A)), config.read(&deleted)), (None, Some(whole.clone())));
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
        for (name, days) in [(&old, 31), (&recent, 29)] {
            config.write(name, &text(""));
            config.set_age(name, days * DAY);
        }
        let (drafts, panel) = (config.open(), Panel::default());
        assert!(!config.at(&old).exists() && config.at(&recent).exists());
        assert_eq!(code(restore(&drafts, &panel, B)), Ok(()));
        assert_eq!(code(restore(&drafts, &panel, A)), Err(Code::NotFound));
    }

    #[test]
    fn a_companion_waits_for_no_draft_and_no_draft_for_a_companion_but_quitting_waits_for_a_draft() {
        let config = Config::new("order");
        let (drafts, made) = (config.open(), config.made());
        {
            let _still = drafts.hold();
            made.save(A, COMPANION, 0, |_| {}).unwrap();
        }
        {
            let _still = made.hold();
            save(&drafts, &Panel::default(), A, &text("1"), 0).unwrap();
        }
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

//! What a person made: their companions, and the kinds of files that come with later versions. One file each,
//! `made/<id>.json` in the app's config folder. How they are kept is `kept.rs`; here is what such a file is, and who hears
//! of its changes.
//!
//! ```json
//! { "format": "companion", "version": 1, "design": { … }, "source": { … } }
//! ```
//!
//! - `KINDS` says which files are this app's to touch: their `format`, up to which `version`, and which can be on
//!   screen. One of another kind or from a newer version (`Newer`) stays exactly as it is.
//! - The nesting limit is checked before stripping the source (`examine`). Whether a companion's design can be used is for the pages to say:
//!   one whose design can't stays in its place, and can be deleted and brought back. The overlays get a file without its
//!   `source`, which is the editor's.
//! - A companion without a design is kept aside like a damaged one when a save takes its place.
//! - Three limits: MAX_FILE, MAX_COUNT and MAX_TOTAL.
//! - One that is brought back is on screen again if it was there when it was deleted. When a start removes what was deleted
//!   for good and nothing of an id is left, neither its file nor another deleted one, its settings go too
//!   (`clear_settings`).
//! - `made/drafts/` isn't this module's: the drawings a person still works on, with limits and numbers of their own
//!   (`drafts.rs`).
//!
//! Who is on screen counts with the changes of the files: `panel::OnScreen` has a `rev` of the same count.
//!
//! The pages are told of each change before the next one starts. Who holds `Made::hold`
//! keeps them from coming: that is how a companion is on every page before it is put on screen (`panel::set_on_screen`),
//! and how a page that starts gets one consistent look. Lock order: `hold` first, then the overlays' or the
//! settings window's; the list in memory is locked last and only for a moment.

use std::collections::BTreeMap;
use std::fmt;
use std::path::Path;
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::SystemTime;

use serde::de::{Deserialize, Deserializer, MapAccess, Visitor};
use serde_json::value::RawValue;
use serde_json::{json, Map, Value};
use tauri::{AppHandle, Manager, WebviewWindow};

#[cfg(test)]
pub use crate::kept::Problem;
use crate::kept::{self, Clock, Content, File, Limits, Store};
pub(crate) use crate::kept::refused;
pub use crate::kept::{is_id, Code, Deleted, Gone, Kept, Listing, Now, Refused, Saved};
#[cfg(test)]
pub(crate) use crate::kept::{Entry, Trouble, DELETED};
use crate::panel;
use crate::settings::{Log, Settings};
use crate::Parts;

/// The folder in the app's config folder.
pub(crate) const FOLDER: &str = "made";

/// A kind of file this app may touch.
#[derive(Debug, PartialEq, Eq)]
struct Kind {
    /// What such a file says it is.
    format: &'static str,
    /// The newest version of it that this app knows.
    version: u32,
    /// Whether one can be on screen.
    on_screen: bool,
}

/// All of them. It is part of the program, so it is there before the first file is opened. The pages have the same
/// table (`KINDS` in engine/made-file.js; desktop/tests/kinds.test.mjs compares them).
static KINDS: [Kind; 8] = [
    Kind { format: "companion", version: 1, on_screen: true },
    Kind { format: "companion-skin", version: 1, on_screen: false },
    Kind { format: "companion-animation", version: 1, on_screen: false },
    Kind { format: "companion-hat", version: 1, on_screen: false },
    Kind { format: "companion-color", version: 1, on_screen: false },
    Kind { format: "companion-block", version: 1, on_screen: false },
    Kind { format: "companion-object", version: 1, on_screen: false },
    Kind { format: "companion-scene", version: 1, on_screen: false },
];

/// Those that go to the overlays whole, a `source` too. The pages refuse such a file for anything in it that they don't know
/// (engine/scene-file.js): with something taken out here, an overlay would play what the settings window can't open.
const WHOLE: [&str; 2] = ["companion-object", "companion-scene"];

/// The limits, in bytes of UTF-8: of a file, how many files there may be, and of all together. The files in `made/`
/// count, not the deleted ones, and so do those of kinds this app doesn't know: the number is far above what the pages let
/// anybody make (`most` in engine/made-file.js), so that none is left out for a newer app's files. (`LIMITS` there.)
pub const MAX_FILE: u64 = 256 * 1024;
pub const MAX_COUNT: usize = 2000;
pub const MAX_TOTAL: u64 = 16 * 1024 * 1024;
/// The settings that belong to one companion: these and its id (`runtime/index.js`, `app/store.js`).
const OWN_SETTINGS: [&str; 4] = ["companion.", "desktop.clickOpens.", crate::modes::OWN, crate::modes::OF];

// ---------- a change ----------

/// What changed, for the pages.
#[derive(Debug, PartialEq, Eq)]
pub enum Change<'a> {
    /// Its file is in place. `text` is the whole of it, for the settings window. `shown` is what the
    /// overlays get, or none when that is the same as before: they have nothing to hear.
    Saved { id: &'a str, rev: u64, text: &'a str, shown: Option<&'a str> },
    /// Its file is gone from the folder.
    Removed { id: &'a str, rev: u64 },
}

// ---------- a text ----------

/// A good text, as it is kept in memory.
#[derive(Clone, Debug, PartialEq, Eq)]
struct Loaded {
    kind: &'static Kind,
    /// The whole file.
    text: String,
    /// What the overlays get of it: the same without its `source` (but see `WHOLE`).
    shown: String,
    /// A companion without a design, or with one that isn't an object: no page can show or change it.
    no_design: bool,
}

/// A key at the top level of a text, with its quotes, and its value: both exactly as they are written there.
pub(crate) struct Member<'a> {
    pub(crate) key: &'a str,
    pub(crate) value: &'a RawValue,
}

/// The top level of a text that is a JSON object. The values are only passed over, however deep they are.
pub(crate) struct Members<'a, const LIMIT: usize>(pub(crate) Vec<Member<'a>>);

impl<'de, const LIMIT: usize> Deserialize<'de> for Members<'de, LIMIT> {
    fn deserialize<D: Deserializer<'de>>(from: D) -> Result<Self, D::Error> {
        struct Each<const LIMIT: usize>;
        impl<'de, const LIMIT: usize> Visitor<'de> for Each<LIMIT> {
            type Value = Members<'de, LIMIT>;
            fn expecting(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
                f.write_str("a JSON object")
            }
            fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Self::Value, A::Error> {
                let mut members = Vec::new();
                while let Some(key) = map.next_key::<&RawValue>()? {
                    if members.len() == LIMIT {
                        return Err(serde::de::Error::custom("too many object members"));
                    }
                    members.push(Member { key: key.get(), value: map.next_value()? });
                }
                Ok(Members(members))
            }
        }
        from.deserialize_map(Each::<LIMIT>)
    }
}

/// Check the file format, version and nesting before passing the text to a page.
fn examine(text: &str) -> Content<Loaded> {
    let members = match serde_json::from_str::<Members<'_, { usize::MAX }>>(text) {
        Ok(Members(members)) => members,
        Err(e) => return Content::Damaged(format!("not a JSON object: {e}")),
    };
    let mut places = BTreeMap::new();
    for (place, Member { key, .. }) in members.iter().enumerate() {
        // (One that no text can hold, half of a character, is only compared as it is written.)
        let name = serde_json::from_str::<String>(key).unwrap_or_else(|_| key.to_string());
        if places.insert(name, place).is_some() {
            return Content::Damaged("one of its keys is there twice".into());
        }
    }
    let value = |name: &str| places.get(name).map(|&place| members[place].value.get());
    let format = value("format").and_then(|json| serde_json::from_str::<String>(json).ok()).filter(|name| is_format(name));
    let Some(format) = format else { return Content::Damaged("it doesn't say its format".into()) };
    let Some(version) = value("version").and_then(whole_from_one) else {
        return Content::Damaged("no version, or one that can't be".into());
    };
    let Some(kind) = KINDS.iter().find(|kind| kind.format == format && version <= f64::from(kind.version)) else {
        return Content::Newer;
    };
    if kept::too_deep(text) {
        // A shallow design with a later source can still be shown. A deep one
        // must stay intact for the version that knows how to open it.
        let source = value("source").and_then(|raw| serde_json::from_str::<BTreeMap<String, &RawValue>>(raw).ok());
        let by = source.as_ref().and_then(|s| s.get("by")).and_then(|by| by.get().parse::<f64>().ok());
        if by.is_some_and(|by| by > 1.0) {
            return Content::Newer;
        }
        return Content::Damaged("nested too deeply".into());
    }
    let source = places.get("source").filter(|_| !WHOLE.contains(&kind.format));
    let shown = source.map_or_else(|| text.to_string(), |&place| without(text, &members, place));
    let no_design = kind.on_screen && !value("design").is_some_and(|json| json.starts_with('{'));
    Content::Good(Loaded { kind, text: text.to_string(), shown, no_design })
}

/// Whether a format can be called that: 1 to 32 of `a-z` and `-`.
fn is_format(name: &str) -> bool {
    (1..=32).contains(&name.len()) && name.bytes().all(|b| b.is_ascii_lowercase() || b == b'-')
}

/// The value of a JSON number that is a whole one from 1 on, however it is written: `1.0` and `1e0` are 1. One too
/// high to count with (`1e400`) is infinite. Any other JSON has none. JavaScript reads them the same (`wholeFromOne` in
/// engine/made-file.js).
pub(crate) fn whole_from_one(json: &str) -> Option<f64> {
    json.parse::<f64>().ok().filter(|v| *v >= 1.0 && (v.is_infinite() || v.fract() == 0.0))
}

/// The text without the member at `place`, and with one comma less if there are others. All else stays to the letter.
fn without(text: &str, members: &[Member<'_>], place: usize) -> String {
    // (They are parts of this text.)
    let start = |part: &str| part.as_ptr() as usize - text.as_ptr() as usize;
    let end = |part: &str| start(part) + part.len();
    let Member { key, value } = members[place];
    let (from, to) = match (place.checked_sub(1), members.get(place + 1)) {
        (Some(before), _) => (end(members[before].value.get()), end(value.get())),
        (None, Some(after)) => (start(key), start(after.key)),
        (None, None) => (start(key), end(value.get())),
    };
    [&text[..from], &text[to..]].concat()
}

impl File for Loaded {
    const LOG: &'static str = "made";
    const WRONG: Code = Code::NotACompanion;
    const LIMITS: Limits = Limits { file: MAX_FILE, count: MAX_COUNT, total: Some(MAX_TOTAL) };

    fn examine(text: &str) -> Content<Loaded> {
        examine(text)
    }

    fn text(&self) -> &str {
        &self.text
    }

    /// The page that saves can't have seen what is in one without a design.
    fn kept_aside_for(&self, next: &Loaded) -> Option<&'static str> {
        (self.no_design && !next.no_design).then_some("it has no design")
    }

    fn notes(&self, before: Option<&Loaded>) -> Map<String, Value> {
        Map::from_iter([("format".into(), json!(self.kind.format)), ("same_shown".into(), json!(self.is_shown_like(before)))])
    }
}

impl Loaded {
    /// Whether the overlays have nothing to hear when it takes the place of `before`.
    fn is_shown_like(&self, before: Option<&Loaded>) -> bool {
        before.is_some_and(|before| before.shown == self.shown)
    }
}

// ---------- what is kept ----------

/// What a person made (`app.state::<Made>()`).
pub struct Made {
    store: Store<Loaded>,
    /// Those of which nothing is left since this start removed their deleted files for good.
    cleared: Vec<String>,
    /// Those deleted since the app started while they were on screen, by their id and the number of that change: their
    /// place in the saved list of who is (`cast::place`).
    places: Mutex<BTreeMap<(String, u64), usize>>,
}

/// A change of the store, as the pages hear of it.
fn as_told(tell: impl FnOnce(Change<'_>)) -> impl FnOnce(kept::Change<'_, Loaded>) {
    |change| {
        tell(match change {
            kept::Change::Saved { id, rev, file, before } => {
                Change::Saved { id, rev, text: &file.text, shown: (!file.is_shown_like(before)).then_some(file.shown.as_str()) }
            }
            kept::Change::Removed { id, rev } => Change::Removed { id, rev },
        })
    }
}

impl Made {
    /// Reads the folder `made` in `config`, the app's config folder. It is made with the first save.
    pub fn open(config: &Path, log: Log) -> Made {
        Made::open_by(config, log, Arc::new(SystemTime::now))
    }

    /// The same with a clock of its own, for the tests.
    pub(crate) fn open_by(config: &Path, log: Log, clock: Clock) -> Made {
        let (store, cleared) = Store::open(config.join(FOLDER), log, clock);
        Made { store, cleared, places: Mutex::default() }
    }

    /// Takes the settings of those that are gone for good since this start out of the store: it holds
    /// a bounded number, and nobody will ask for these again. At the start, before a page has them.
    pub fn clear_settings(&self, settings: &Settings) {
        for id in &self.cleared {
            for of in OWN_SETTINGS {
                settings.remove(&format!("{of}{id}"));
            }
        }
        self.clear_left_over(settings);
    }

    /// An older version that deleted one for good didn't know all of them, and left what it does in each mode. That goes now, if
    /// nothing is left of it, by the same question as above (`kept::Names`).
    fn clear_left_over(&self, settings: &Settings) {
        let Some(names) = kept::Names::of(self.folder()) else { return };
        for key in settings.values().into_keys() {
            let id = key.strip_prefix(crate::modes::OF).filter(|id| is_id(id));
            if id.is_some_and(|id| names.has_nothing_of(id)) {
                settings.remove(&key);
            }
        }
    }

    /// Where the files are: `made` in the app's config folder.
    pub fn folder(&self) -> &Path {
        self.store.folder()
    }

    /// While this is held nothing a person made comes, changes or goes (`Store::hold`).
    pub fn hold(&self) -> MutexGuard<'_, ()> {
        self.store.hold()
    }

    pub fn busy(&self) -> bool {
        self.store.busy()
    }

    /// Whether `id` is there with this number (`Store::is_still`). The caller holds `hold`.
    pub fn is_still(&self, id: &str, rev: u64) -> bool {
        self.store.is_still(id, rev)
    }

    /// Whether `id` is there now and of a kind that can be on screen: a companion a person made.
    pub fn is_companion(&self, id: &str) -> bool {
        self.store.has(id, |file| file.kind.on_screen)
    }

    #[cfg(test)]
    pub fn has(&self, id: &str) -> bool {
        self.store.has(id, |_| true)
    }

    #[cfg(test)]
    pub fn ids(&self) -> Vec<String> {
        self.whole().files.into_iter().map(|file| file.id).collect()
    }

    /// Each one's whole file, for the settings window.
    pub fn whole(&self) -> Listing {
        self.store.listing(|file| &file.text)
    }

    /// Each one without its `source`, for the overlays.
    pub fn shown(&self) -> Listing {
        self.store.listing(|file| &file.shown)
    }

    /// What is kept for `id` now.
    #[cfg(test)]
    pub fn now(&self, id: &str) -> Kept {
        self.store.now(id)
    }

    /// The number for a change of who is on screen. The caller holds `hold`, as for every change.
    pub fn next_rev(&self) -> u64 {
        self.store.next_rev()
    }

    /// The files found at start that were not loaded, as long as nothing else became of them.
    pub fn listed_problems(&self) -> Vec<kept::ListedProblem> {
        self.store.listed_problems()
    }

    #[cfg(test)]
    pub fn problems(&self) -> Vec<Problem> {
        self.store.problems()
    }

    /// Saves `text` as the file of `id` (`Store::save`).
    pub fn save(&self, id: &str, text: &str, on: u64, tell: impl FnOnce(Change<'_>)) -> Result<Saved, Refused> {
        self.store.save(id, text, on, as_told(tell))
    }

    /// Under both locks, remove only this entry. Its drafts stay where they are.
    fn erase_problem(
        &self, id: &str, on: u64, entry: &kept::Target, tell: impl FnOnce(Change<'_>),
        report: impl FnOnce(u64, Vec<kept::ListedProblem>),
    ) -> Result<Gone, Refused> {
        self.store.erase_problem_held(id, on, entry, as_told(tell), report)
    }

    /// Moves the file of `id` to `made/deleted/` (`Store::delete`).
    #[cfg(test)]
    pub fn delete(&self, id: &str, on: u64, tell: impl FnOnce(Change<'_>)) -> Result<Gone, Refused> {
        self.store.delete(id, Some(on), false, as_told(tell))
    }

    /// Brings a deleted file back, the one that `which` names, or without it the one that was deleted last
    /// (`Store::restore`).
    pub fn bring_back(&self, id: &str, on: u64, which: Option<&str>, tell: impl FnOnce(Change<'_>)) -> Result<Kept, Refused> {
        self.store.restore(id, Some(on), which, as_told(tell))
    }

    /// The one that was deleted last.
    #[cfg(test)]
    pub fn restore(&self, id: &str, on: u64, tell: impl FnOnce(Change<'_>)) -> Result<Kept, Refused> {
        self.bring_back(id, on, None, tell)
    }

    /// Those that were deleted and can be brought back (`Store::deleted`).
    pub fn deleted(&self) -> Result<Deleted, Refused> {
        self.store.deleted()
    }

    /// What is saved under `id`, to go out as a file of its own (`Store::to_copy`): its format and its text.
    pub fn to_copy(&self, id: &str, tell: impl FnOnce(Change<'_>)) -> Result<(&'static str, String), Refused> {
        self.store.to_copy(id, as_told(tell)).map(|file| (file.kind.format, file.text))
    }

    fn places(&self) -> MutexGuard<'_, BTreeMap<(String, u64), usize>> {
        self.places.lock().unwrap_or_else(|e| e.into_inner())
    }
}

// ---------- the settings window's commands ----------

/// Tells every page of a change, still under `Made::hold`. A companion that goes leaves the screen
/// and the saved list of who is on it first, so no page has to show one it no longer knows. The same when a file of
/// a kind that can't be there has come in its place.
fn announce(parts: &Parts<'_>, change: Change<'_>) {
    match change {
        Change::Saved { id, rev, text, shown } => {
            if !parts.is_companion(id) && parts.overlays.is_chosen(id) {
                let _ = panel::put_on_screen(parts, id, false, None);
            }
            if let Some(shown) = shown {
                parts.overlays.made_saved(id, rev, shown);
            }
            parts.panel.made_saved(id, rev, text);
        }
        Change::Removed { id, rev } => {
            if let Some(place) = panel::place_on_screen(parts, id) {
                parts.made.places().insert((id.to_string(), rev), place);
            }
            // Its file is gone whatever comes of this. If the list can't be saved now, the settings
            // log it and try again, and an id that is gone is skipped at the next start.
            let _ = panel::put_on_screen(parts, id, false, None);
            parts.overlays.made_removed(id, rev);
            parts.panel.made_removed(id, rev);
        }
    }
}

/// Saves a file and tells the pages (`made_save`).
pub(crate) fn save(parts: &Parts<'_>, id: &str, text: &str, on: u64) -> Result<Saved, Refused> {
    parts.made.save(id, text, on, |change| announce(parts, change))
}

/// Deletes one, takes it off the screen and tells the pages (`made_delete`).
#[cfg(test)]
pub(crate) fn delete(parts: &Parts<'_>, id: &str, on: u64) -> Result<Gone, Refused> {
    parts.made.delete(id, on, |change| announce(parts, change))
}

/// Brings one back, on screen too if it was there, and tells the pages (`made_restore`).
pub(crate) fn bring_back(parts: &Parts<'_>, id: &str, on: u64, which: Option<&str>) -> Result<Kept, Refused> {
    let mut not_listed = None;
    let kept = parts.made.bring_back(id, on, which, |change| {
        announce(parts, change);
        let place = parts.made.places().remove(&(id.to_string(), on));
        // (What came back can be another kind of file than what was on screen: somebody else can write there.)
        if let Some(place) = place.filter(|_| parts.is_companion(id)) {
            not_listed = panel::put_on_screen(parts, id, true, Some(place)).err();
        }
    })?;
    match not_listed {
        None => Ok(kept),
        Some(e) => Err(Refused {
            now: Some(Now::Companion(kept)),
            ..refused(e.code, format!("the companion is back and on screen, but {}", e.message))
        }),
    }
}

/// The one that was deleted last.
#[cfg(test)]
pub(crate) fn restore(parts: &Parts<'_>, id: &str, on: u64) -> Result<Kept, Refused> {
    bring_back(parts, id, on, None)
}

/// What goes out when one is saved as a file (`save_as.rs`). The pages are told when somebody else has changed it.
pub(crate) fn to_copy(parts: &Parts<'_>, id: &str) -> Result<(&'static str, String), Refused> {
    parts.made.to_copy(id, |change| announce(parts, change))
}

/// The app, if the settings window asks.
pub(crate) fn asked_by_settings(window: &WebviewWindow) -> Result<AppHandle, Refused> {
    panel::check(window).map_err(|e| refused(Code::NotAllowed, e))?;
    Ok(window.app_handle().clone())
}

/// Does what a command asks for.
pub(crate) async fn on_disk<T: Send + 'static>(
    app: AppHandle,
    work: impl FnOnce(&Parts<'_>) -> Result<T, Refused> + Send + 'static,
) -> Result<T, Refused> {
    off_thread(move || work(&Parts::of(&app))).await
}

/// Off the threads the pages' commands share: this waits for the disk.
pub(crate) async fn off_thread<T: Send + 'static>(work: impl FnOnce() -> Result<T, Refused> + Send + 'static) -> Result<T, Refused> {
    match tauri::async_runtime::spawn_blocking(work).await {
        Ok(done) => done,
        Err(e) => Err(refused(Code::WriteFailed, e.to_string())),
    }
}

/// Saves something a person made (`Made::save`): `on` is the number of what the page has for it.
#[tauri::command]
pub async fn made_save(window: WebviewWindow, id: String, text: String, on: u64) -> Result<Saved, Refused> {
    on_disk(asked_by_settings(&window)?, move |parts| save(parts, &id, &text, on)).await
}

/// Deletes it (`Made::delete`), and takes it off the screen if it is there. `on` as for a save.
#[tauri::command]
pub async fn made_delete(window: WebviewWindow, id: String, on: u64, together: Option<bool>, entry: Option<kept::Target>) -> Result<Gone, Refused> {
    let app = asked_by_settings(&window)?;
    let owner = app.clone();
    on_disk(app, move |parts| {
        let drafts = owner.state::<crate::drafts::Drafts>();
        let _made = parts.made.hold();
        let _drafts = drafts.hold();
        if let Some(entry) = entry {
            return parts.made.erase_problem(&id, on, &entry, |change| announce(parts, change), |rev, problems| {
                parts.panel.file_problems(false, rev, problems);
                parts.overlays.file_problems(false, rev);
            });
        }
        if drafts.has_work(&id, together.unwrap_or(false)) {
            return Err(refused(Code::Changed, "a draft is back"));
        }
        parts.made.store.delete_held(&id, Some(on), false, as_told(|change| announce(parts, change)))
    }).await
}

/// Brings back what was deleted with the change `on` (`Made::bring_back`): the one that `which` names. It is on screen again if it was when it was
/// deleted, as long as the app hasn't been started again since. The code `list-not-saved` means that it is
/// back and on screen, but may not be on screen at the next start; the settings try again.
#[tauri::command]
pub async fn made_restore(window: WebviewWindow, id: String, on: u64, which: Option<String>) -> Result<Kept, Refused> {
    on_disk(asked_by_settings(&window)?, move |parts| bring_back(parts, &id, on, which.as_deref())).await
}

/// Those that were deleted and can be brought back, the newest first (`Store::deleted`).
#[tauri::command]
pub async fn made_deleted(window: WebviewWindow) -> Result<Deleted, Refused> {
    on_disk(asked_by_settings(&window)?, |parts| parts.made.deleted()).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cast::SAVED_KEY;
    use crate::kept::{is_free, Id};
    use crate::settings::block_writes;
    use crate::overlay::Overlays;
    use crate::panel::Panel;
    use crate::settings::testing::Locked;
    use crate::settings::Timing;
    use std::fs;
    use std::path::PathBuf;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::Arc;
    use std::time::{Duration, SystemTime};

    const A: &str = "my-aaaaaaaaaaaa";
    const B: &str = "my-b0b0b0b0b0b0";
    const GONE: &str = "my-000000000000";
    const DAY: Duration = Duration::from_secs(24 * 60 * 60);
    const LONGEST: usize = MAX_FILE as usize;

    /// Files of other kinds: two this app knows, one it doesn't, and a companion from a later version.
    const SKIN: &str = r#"{ "format": "companion-skin", "version": 1, "for": "bit" }"#;
    const PLAY: &str = r#"{ "format": "companion-animation", "version": 1, "for": "bit" }"#;
    const UNKNOWN: &str = r#"{ "format": "companion-song", "version": 1, "tune": [ "la" ] }"#;
    const LATER: &str = r#"{ "format": "companion", "version": 2, "design": [ "another shape" ] }"#;
    /// An object, and an animation with things in it.
    const OBJECT_AND_SCENE: [(&str, &str); 2] = [
        ("companion-object", include_str!("../../../tools/scenes/candle.object.json")),
        ("companion-scene", include_str!("../../../tools/scenes/up-on-a-block.scene.json")),
    ];

    #[test]
    fn erasing_a_newer_companion_leaves_the_animation_and_drawing_under_both_locks() {
        let config = Config::new("animation-drafts");
        let open = || crate::drafts::Drafts::open(&config.0, Arc::new(|_| {}));
        config.write(&file(A), LATER);
        let drawing = json!({"format":"companion-draft","version":2,"body":"b","acts":"a","touched":false,"source":{"plan":"free","by":1}});
        let animation = json!({"format":"companion-draft","version":2,"source":{"plan":"animation","by":2,"for":A}});
        config.write(&format!("drafts/{A}.json"), &drawing.to_string());
        config.write(&format!("drafts/{B}.json"), &animation.to_string());
        let (made, drafts) = (config.open(), open());
        let before = drafts.whole();
        assert_eq!(before.files.len(), 2);
        let row = made.listed_problems().pop().unwrap();
        let target = kept::Target { file: row.info.file, stamp: row.stamp };
        {
            let _made = made.hold();
            let _drafts = drafts.hold();
            assert!(drafts.has_work(A, false));
            made.erase_problem(A, 0, &target, |_| {}, |_, _| {
                assert!(made.busy() && drafts.busy());
            }).unwrap();
        }
        assert!(!config.at(&file(A)).exists());
        assert_eq!(open().whole(), before);
    }

    #[test]
    fn only_the_confirmed_entry_goes_even_without_a_bin() {
        let config = Config::new("one-problem");
        for kind in &KINDS {
            let refused = format!(r#"{{"format":"{}","version":1}}"#, kind.format);
            kept::check_problem_entries::<Loaded>(&config.at(kind.format), &refused, &text("{}", "repaired"));
        }
    }

    /// A config folder for one test, removed when it ends.
    struct Config(PathBuf);

    impl Config {
        fn new(name: &str) -> Config {
            static N: AtomicUsize = AtomicUsize::new(0);
            let n = N.fetch_add(1, Ordering::SeqCst);
            let dir = std::env::temp_dir().join(format!("companions-made-test-{}-{name}-{n}", std::process::id()));
            let _ = fs::remove_dir_all(&dir);
            fs::create_dir_all(&dir).unwrap();
            Config(dir)
        }
        fn open(&self) -> Made {
            Made::open(&self.0, Arc::new(|_| {}))
        }
        /// A start that only notes what is too old, and the one a week later that removes it.
        fn open_twice(&self) -> Made {
            self.open();
            Made::open_by(&self.0, Arc::new(|_| {}), Arc::new(|| SystemTime::now() + 7 * DAY))
        }
        /// The settings in the same folder. Nothing is saved but by `flush`.
        fn settings(&self) -> Settings {
            let never = Duration::from_secs(3600);
            Settings::open(&self.0, Timing { quiet: never, at_most: never, retry: never }, Arc::new(|_| {})).settings
        }
        fn has_temporary(&self, dir: &str) -> bool {
            fs::read_dir(self.at(dir)).into_iter().flatten().flatten().any(|e| e.path().extension().is_some_and(|ext| ext == "tmp"))
        }
        /// A path in `made/`.
        fn at(&self, name: &str) -> PathBuf {
            self.0.join(FOLDER).join(name)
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

    /// A companion's text; `source` is something the overlays never get.
    fn text(design: &str, source: &str) -> String {
        format!(r#"{{ "format": "companion", "version": 1, "design": {design}, "source": {{ "by": "{source}" }} }}"#)
    }

    /// What the overlays get of such a text.
    fn shown(design: &str) -> String {
        format!(r#"{{ "format": "companion", "version": 1, "design": {design} }}"#)
    }

    /// A companion's text of exactly `bytes`.
    fn text_of(bytes: usize) -> String {
        let empty = text("{}", "").len();
        text("{}", &"x".repeat(bytes - empty))
    }

    fn file(id: &str) -> String {
        format!("{id}.json")
    }
    /// The name that an older app gave it among the deleted.
    fn deleted(id: &str) -> String {
        format!("{DELETED}/{id}.json")
    }
    /// All of an id among the deleted, the oldest first.
    fn all_gone(config: &Config, id: &str) -> Vec<String> {
        let names = fs::read_dir(config.at(DELETED)).into_iter().flatten().map(|entry| entry.unwrap().file_name().into_string().unwrap());
        let mut names: Vec<_> = names.filter(|name| name.starts_with(&format!("{id}."))).collect();
        names.sort_by_key(|name| (name.len(), name.clone()));
        names.into_iter().map(|name| format!("{DELETED}/{name}")).collect()
    }
    /// The one that was deleted last.
    fn gone(config: &Config, id: &str) -> String {
        all_gone(config, id).pop().expect("a deleted one")
    }
    fn id(n: usize) -> String {
        format!("my-{n:012}")
    }

    /// Saves on top of what is there, without listening.
    fn save(made: &Made, id: &str, text: &str) -> Result<(), Code> {
        made.save(id, text, made.now(id).rev, |_| {}).map(|_| ()).map_err(|e| e.code)
    }
    fn delete(made: &Made, id: &str) -> Result<(), Code> {
        made.delete(id, made.now(id).rev, |_| {}).map(|_| ()).map_err(|e| e.code)
    }
    fn restore(made: &Made, id: &str) -> Result<(), Code> {
        made.restore(id, made.now(id).rev, |_| {}).map(|_| ()).map_err(|e| e.code)
    }
    /// The number of a deletion.
    fn gone_at(answer: Result<Gone, Refused>) -> Result<u64, Code> {
        answer.map(|gone| gone.rev).map_err(|e| e.code)
    }
    fn entry(id: &str, rev: u64, text: &str) -> Entry {
        Entry { id: id.into(), rev, text: text.into() }
    }
    fn kept(id: &str, rev: u64, text: Option<&str>) -> Kept {
        Kept { id: id.into(), rev, text: text.map(String::from) }
    }

    /// What the pages hear, in a line each: `1 saved a <design>`, `2 saved a` (nothing for the overlays),
    /// `3 removed a`.
    fn heard(into: &mut Vec<String>) -> impl FnOnce(Change<'_>) + '_ {
        move |change| {
            into.push(match change {
                Change::Saved { id, rev, shown: Some(shown), .. } => format!("{rev} saved {id} {shown}"),
                Change::Saved { id, rev, shown: None, .. } => format!("{rev} saved {id}"),
                Change::Removed { id, rev } => format!("{rev} removed {id}"),
            })
        }
    }

    #[test]
    fn only_a_made_companions_id_is_one() {
        assert!(is_id(A) && is_id(B) && is_id("my-0123456789az"));
        let bad = [
            "", "my-", "my", "my-aaaaaaaaaaa", "my-aaaaaaaaaaaaa", "my-AAAAAAAAAAAA", "MY-aaaaaaaaaaaa", "aaaaaaaaaaaa", "bit",
            "../x", "my-../../../xy", "my-aaaaaaaa/../", "my-aaaaaaaaaa\\a", "my-aaaaaaaaaa.a", "my-aaaaaaaaaaa ", " my-aaaaaaaaaaaa",
            "my-aaaaaaaaaaa\0", "my-aaaaaaaaaaa\n", "my-ääääää", "con", "nul", "my-con", "aux.json", "my-aaaaaaaaaaaa.json", "my-aaaaaaaaaaaa:x",
        ];
        let config = Config::new("ids");
        let made = config.open();
        for id in bad {
            assert!(!is_id(id), "{id:?}");
            assert_eq!(save(&made, id, &text("{}", "")), Err(Code::BadId), "{id:?}");
            assert_eq!(delete(&made, id), Err(Code::BadId), "{id:?}");
            assert_eq!(restore(&made, id), Err(Code::BadId), "{id:?}");
        }
        assert!(!config.at("").exists(), "nothing was written, not even the folder");
        assert_eq!(fs::read_dir(&config.0).unwrap().count(), 0);
    }

    #[test]
    fn a_saved_companion_is_there_at_the_next_start_as_it_came() {
        let config = Config::new("round-trip");
        let made = config.open();
        assert!(made.ids().is_empty() && made.problems().is_empty(), "no folder yet: no companions, no problem");
        let whole = text(r#"{ "name": "Ü", "z": 1.10, "a": [1e2] }"#, "me");
        assert_eq!(save(&made, A, &whole), Ok(()));
        assert_eq!(config.read(&file(A)).as_deref(), Some(whole.as_str()), "in place when the answer comes");
        assert!(!config.has_temporary(""));
        for made in [made, config.open()] {
            assert!(made.has(A) && !made.has(B));
            assert_eq!(made.whole(), Listing { rev: 1, files: vec![entry(A, 1, &whole)] });
            // The overlays get everything to the letter but the source.
            let shown = r#"{ "format": "companion", "version": 1, "design": { "name": "Ü", "z": 1.10, "a": [1e2] } }"#;
            assert_eq!(made.shown(), Listing { rev: 1, files: vec![entry(A, 1, shown)] });
        }
    }

    #[test]
    fn repeated_header_fields_cannot_replace_a_file_of_any_kind() {
        let config = Config::new("headers");
        let made = config.open();
        for (n, kind) in KINDS.iter().enumerate() {
            let id = id(n);
            let original = format!(r#"{{"format":"{}","version":1,"design":{{}}}}"#, kind.format);
            save(&made, &id, &original).unwrap();
            for field in [r#""format":"other""#, r#""version":2"#] {
                let body = &original[1..original.len() - 1];
                for text in [format!("{{{field},{body}}}"), format!("{{{body},{field}}}")] {
                    assert_eq!(save(&made, &id, &text), Err(Code::NotACompanion), "{text}");
                }
            }
            assert_eq!(config.open().now(&id).text.as_deref(), Some(original.as_str()));
        }
    }

    #[test]
    fn a_text_is_good_of_a_later_app_or_damaged() {
        let config = Config::new("texts");
        let made = config.open();
        let long = "a".repeat(32);
        // Damaged: saved it is refused, and as a file it is kept aside.
        for not in [
            "", "nonsense", "{", "null", "[]", "3", "{}",
            r#"["companion", 1, {}]"#,
            r#"{ "version": 1, "design": {} }"#,
            r#"{ "format": 1, "version": 1, "design": {} }"#,
            r#"{ "format": "", "version": 1 }"#,
            r#"{ "format": "Companion", "version": 1 }"#,
            r#"{ "format": "companion ", "version": 1 }"#,
            r#"{ "format": "companion2", "version": 1 }"#,
            &format!(r#"{{ "format": "{long}a", "version": 1 }}"#),
            r#"{ "format": "companion", "design": {} }"#,
            r#"{ "format": "companion", "version": null, "design": {} }"#,
            r#"{ "format": "companion", "version": "1", "design": {} }"#,
            r#"{ "format": "companion", "version": [1], "design": {} }"#,
            r#"{ "format": "companion", "version": 0, "design": {} }"#,
            r#"{ "format": "companion", "version": -1, "design": {} }"#,
            r#"{ "format": "companion", "version": 1.5, "design": {} }"#,
            r#"{ "format": "companion", "version": 0.1e-400, "design": {} }"#,
            r#"{ "format": "companion", "version": -1e400, "design": {} }"#,
            r#"{ "format": "later", "design": {} }"#,
            r#"{ "format": "later", "version": 0 }"#,
            // A key twice, however it is written, also one nobody asks for, and of a kind that isn't known.
            r#"{ "format": "companion", "version": 1, "design": {}, "design": {} }"#,
            r#"{ "format": "companion", "version": 1, "design": {}, "a": 1, "\u0061": 1 }"#,
            r#"{ "format": "companion", "version": 1, "vers\u0069on": 1 }"#,
            r#"{ "format": "later", "version": 1, "b": 1, "b": 1 }"#,
            r#"{ "format": "companion", "version": 1, "design": {} } more"#,
            r#"{ "format": "companion", "version": 1, "design": {}, }"#,
            "{ \"format\": \"companion\", \"version\": 1, \"a\nb\": 1 }",
        ] {
            assert_eq!(save(&made, A, not), Err(Code::NotACompanion), "{not}");
            assert!(matches!(examine(not), Content::Damaged(_)), "{not}");
        }
        // Not this app's to touch: another kind, or a higher version, however it is written.
        for later in [
            r#"{ "format": "other", "version": 1, "design": {} }"#,
            r#"{ "format": "-", "version": 7 }"#,
            &format!(r#"{{ "format": "{long}", "version": 1 }}"#),
            r#"{ "format": "companion", "version": 2, "design": {} }"#,
            r#"{ "format": "companion", "version": 2.0 }"#,
            r#"{ "format": "companion", "version": 0.2e1 }"#,
            r#"{ "format": "companion", "version": 99999999999999999999999, "design": [] }"#,
            r#"{ "format": "companion", "version": 1e400 }"#,
            r#"{ "format": "companion-skin", "version": 2 }"#,
            r#"{ "format": "companion-animation", "version": 2 }"#,
        ] {
            assert_eq!(save(&made, A, later), Err(Code::Newer), "{later}");
            assert!(matches!(examine(later), Content::Newer), "{later}");
        }
        assert!(made.ids().is_empty() && !config.at("").exists());
        // Everything else is good, also a companion whose design is missing or none.
        for good in [
            r#"{ "format": "companion", "version": 1.0, "design": {} }"#,
            r#"{ "format": "companion", "version": 1e0, "design": {} }"#,
            r#"{ "format": "companion", "version": 10e-1, "design": {} }"#,
            r#"{ "\u0066ormat": "compan\u0069on", "version": 1, "design": {} }"#,
            r#"{ "format": "companion", "version": 1 }"#,
            r#"{ "format": "companion", "version": 1, "design": null }"#,
            r#"{ "format": "companion", "version": 1, "design": [] }"#,
            r#"{ "format": "companion", "version": 1, "design": "{}" }"#,
            r#"{ "format": "companion", "version": 1, "design": { "a": 1, "a": 2 } }"#,
            r#"{ "format": "companion", "version": 1, "design": { "n": 1e999, "half": "\ud800" }, "\ud800": 1 }"#,
            r#"{ "format": "companion-skin", "version": 1 }"#,
            r#"{ "format": "companion-animation", "version": 1, "for": "bit" }"#,
        ] {
            assert_eq!(save(&made, A, good), Ok(()), "{good}");
            for made in [&made, &config.open()] {
                assert_eq!(made.now(A).text.as_deref(), Some(good));
                assert!(made.problems().is_empty(), "{good}");
            }
            assert_eq!((delete(&made, A), restore(&made, A)), (Ok(()), Ok(())), "{good}");
            assert_eq!(config.read(&file(A)).as_deref(), Some(good));
        }
        // The page and the overlay must see the same file.
        let deep = format!("{{\"a\":{}{}}}", "[".repeat(50_000), "]".repeat(50_000));
        assert_eq!(save(&made, A, &text(&deep, "")), Err(Code::NotACompanion));
        assert!(config.open().has(A));
    }

    #[test]
    fn the_overlays_get_all_but_the_source_to_the_letter() {
        let shown = |text: &str| match examine(text) {
            Content::Good(file) => file.shown,
            _ => panic!("{text}"),
        };
        for (whole, without) in [
            // In every place, with whatever is around it.
            (r#"{"source":1,"format":"companion","version":1}"#, r#"{"format":"companion","version":1}"#),
            (r#"{ "source" : {"a":[1,"}"]} , "format":"companion","version":1}"#, r#"{ "format":"companion","version":1}"#),
            (r#"{"format":"companion", "source" : null , "version":1}"#, r#"{"format":"companion" , "version":1}"#),
            (r#"{"format":"companion","version":1.0,"source":"\"source\":1"}"#, r#"{"format":"companion","version":1.0}"#),
            ("{\n  \"format\": \"companion\",\n  \"version\": 1,\n  \"source\": [ ]\n}\n", "{\n  \"format\": \"companion\",\n  \"version\": 1\n}\n"),
            (r#"{"format":"companion","version":1,"s\u006furce":1,"design":{}}"#, r#"{"format":"companion","version":1,"design":{}}"#),
            // Only at the top level, and only that key.
            (r#"{"format":"companion","version":1,"design":{"source":1},"Source":2}"#, r#"{"format":"companion","version":1,"design":{"source":1},"Source":2}"#),
            (r#"{ "format": "companion", "version": 1, "Ü": "ü", "source": "ü", "plays": [ 1.10 ] }"#, r#"{ "format": "companion", "version": 1, "Ü": "ü", "plays": [ 1.10 ] }"#),
            (r#"{"format":"companion-skin","version":1,"source":1,"for":"bit"}"#, r#"{"format":"companion-skin","version":1,"for":"bit"}"#),
        ] {
            assert_eq!(shown(whole), without);
        }
    }

    #[test]
    fn the_overlays_get_the_whole_text_of_an_object_and_a_scene() {
        for (kind, whole) in OBJECT_AND_SCENE {
            for more in [r#""source":{"by":1}"#, r#""s\u006furce":null"#] {
                let text = format!("{{{more},{}", &whole[1..]);
                match examine(&text) {
                    Content::Good(file) => assert_eq!((file.kind.format, &file.shown), (kind, &text)),
                    _ => panic!("{text}"),
                }
            }
        }
    }

    #[test]
    fn an_object_and_a_scene_are_kept_deleted_and_brought_back_to_the_letter() {
        for (kind, whole) in OBJECT_AND_SCENE {
            let config = Config::new(kind);
            let made = config.open();
            assert_eq!(save(&made, A, whole), Ok(()), "{kind}");
            assert_eq!(config.read(&file(A)).as_deref(), Some(whole));
            for made in [made, config.open()] {
                let all = || Listing { rev: 1, files: vec![entry(A, 1, whole)] };
                assert_eq!((made.whole(), made.shown()), (all(), all()), "{kind}: the same for every page");
                assert!(made.has(A) && !made.is_companion(A), "{kind} is never on screen");
            }
            // It goes out as it is, too.
            let made = config.open();
            assert_eq!(made.to_copy(A, |_| panic!("nothing has changed")), Ok((kind, whole.to_string())));
            // Deleted, and brought back after a start.
            let gone = made.delete(A, 1, |_| {}).unwrap();
            assert!(!made.has(A) && !config.at(&file(A)).exists());
            assert_eq!(listed(&made), [(A.into(), gone.rev, whole.into())]);
            let made = config.open();
            assert_eq!(listed(&made), [(A.into(), 0, whole.into())]);
            assert_eq!(made.restore(A, 0, |_| {}).unwrap().text.as_deref(), Some(whole));
            assert_eq!(config.read(&file(A)).as_deref(), Some(whole));
            assert!(made.has(A) && listed(&made).is_empty());
            // One of a later version stays as it is, whatever is asked for.
            let later = whole.replacen("\"version\": 1", "\"version\": 2", 1);
            assert_ne!(later, whole);
            config.write(&file(A), &later);
            let made = config.open();
            assert_eq!(made.problems(), [Problem { id: A.into(), problem: Trouble::Newer, file: file(A) }]);
            assert_eq!((save(&made, A, whole), delete(&made, A)), (Err(Code::Newer), Err(Code::Newer)));
            assert_eq!(config.read(&file(A)), Some(later));
        }
    }

    #[test]
    fn a_text_may_have_256_kib_and_not_a_byte_more() {
        let config = Config::new("size");
        let made = config.open();
        assert_eq!(text_of(LONGEST).len(), 256 * 1024);
        assert_eq!(save(&made, A, &text_of(LONGEST)), Ok(()));
        assert_eq!(save(&made, B, &text_of(LONGEST + 1)), Err(Code::TooBig));
        assert_eq!(save(&made, A, &text_of(LONGEST + 1)), Err(Code::TooBig));
        assert_eq!(config.read(&file(A)), Some(text_of(LONGEST)), "the file that is there stays");
        assert!(!config.at(&file(B)).exists());

        // The same for a file: a bigger one can't be from this version, so it stays as it is.
        config.write(&file(B), &text_of(LONGEST + 1));
        let made = config.open();
        assert_eq!(made.ids(), [A]);
        assert_eq!(made.problems(), [Problem { id: B.into(), problem: Trouble::TooBig, file: file(B) }]);
        assert_eq!(save(&made, B, &text("{}", "")), Err(Code::Newer));
        assert_eq!(delete(&made, B), Err(Code::Newer));
        assert_eq!(config.read(&file(B)), Some(text_of(LONGEST + 1)));
    }

    #[test]
    fn there_may_be_two_thousand_and_not_one_more() {
        let config = Config::new("count");
        let made = config.open();
        assert_eq!(MAX_COUNT, 2000);
        let (one_more, theirs) = (id(MAX_COUNT), id(MAX_COUNT + 1));
        for n in 0..MAX_COUNT {
            assert_eq!(save(&made, &id(n), &text("{}", "")), Ok(()));
        }
        assert_eq!(save(&made, &one_more, &text("{}", "")), Err(Code::TooMany));
        assert!(!config.at(&file(&one_more)).exists());
        assert_eq!(save(&made, &id(7), &text(r#"{"a":1}"#, "")), Ok(()), "one that is there may change");
        // A deleted one makes room, and can't come back once another took it.
        assert_eq!(delete(&made, &id(7)), Ok(()));
        assert_eq!(save(&made, &one_more, &text("{}", "")), Ok(()));
        assert_eq!(restore(&made, &id(7)), Err(Code::TooMany));
        assert!(config.at(&gone(&config, &id(7))).exists(), "and stays among the deleted");

        // One more that somebody put there isn't read, and is left alone.
        config.write(&file(&theirs), &text("{}", "theirs"));
        let made = config.open();
        assert_eq!(made.ids().len(), MAX_COUNT);
        assert_eq!(made.problems(), [Problem { id: theirs.clone(), problem: Trouble::TooMany, file: file(&theirs) }]);
        assert_eq!(save(&made, &theirs, &text("{}", "mine")), Err(Code::TooMany), "its id is taken");
        assert_eq!(config.read(&file(&theirs)), Some(text("{}", "theirs")));
        assert_eq!(delete(&made, &theirs), Ok(()), "it can be deleted");
        assert!(made.problems().is_empty());
        assert_eq!(restore(&made, &theirs), Err(Code::TooMany));
        assert_eq!(delete(&made, &id(0)), Ok(()));
        assert_eq!(restore(&made, &theirs), Ok(()), "and it is back once there is room");
        assert_eq!(made.now(&theirs).text, Some(text("{}", "theirs")));
    }

    #[test]
    fn a_damaged_file_is_kept_aside_every_time_and_the_rest_goes_on() {
        let config = Config::new("damaged");
        config.write(&file(A), "{ half a fi");
        config.write(&file(B), &text("{}", ""));
        let made = config.open();
        assert_eq!(made.ids(), [B], "the rest goes on");
        let aside = format!("{A}.damaged.json");
        assert_eq!(made.problems(), [Problem { id: A.into(), problem: Trouble::Damaged, file: aside.clone() }]);
        assert_eq!(config.read(&aside).as_deref(), Some("{ half a fi"));
        assert!(!config.at(&file(A)).exists());

        // Damaged again, this time not even text: the first one stays as it is.
        fs::write(config.at(&file(A)), [0x7b, 0xff, 0xfe, 0x7d]).unwrap();
        let made = config.open();
        let second = format!("{A}.damaged-2.json");
        assert_eq!(made.problems().iter().map(|one| &one.file).collect::<Vec<_>>(), [&aside, &second]);
        assert_eq!(config.read(&aside).as_deref(), Some("{ half a fi"));
        assert_eq!(fs::read(config.at(&second)).unwrap(), [0x7b, 0xff, 0xfe, 0x7d]);
        // Both can still be found at the next start.
        assert_eq!(config.open().problems(), made.problems());

        // Damaged while the app runs: a save keeps it aside too, then takes its place.
        assert_eq!(save(&made, A, &text("{}", "1")), Ok(()));
        config.write(&file(A), "[]");
        assert_eq!(save(&made, A, &text("{}", "2")), Ok(()));
        assert_eq!(config.read(&format!("{A}.damaged-3.json")).as_deref(), Some("[]"));
        assert_eq!(config.read(&file(A)), Some(text("{}", "2")));
    }

    #[test]
    fn a_companion_without_a_design_is_kept_aside_when_a_save_takes_its_place() {
        for (n, theirs) in [
            r#"{ "format": "companion", "version": 1, "note": "theirs" }"#,
            r#"{ "format": "companion", "version": 1, "design": [ "theirs" ] }"#,
            r#"{ "format": "companion", "version": 1, "design": null, "note": "theirs" }"#,
        ].into_iter().enumerate() {
            let config = Config::new(&format!("no-design-{n}"));
            let made = config.open();
            save(&made, A, &text("{}", "1")).unwrap();
            config.write(&file(A), theirs);
            // The page hears of it, keeps the design it knows and tries its change once more, on the new number.
            let refused = made.save(A, &text("{}", "2"), 1, |_| {}).unwrap_err();
            assert_eq!((refused.code, refused.now), (Code::Changed, Some(Now::Companion(kept(A, 2, Some(theirs))))));
            assert_eq!(made.save(A, &text("{}", "2"), 2, |_| {}), Ok(Saved { id: A.into(), rev: 3 }));
            assert_eq!(config.read(&file(A)), Some(text("{}", "2")));
            assert_eq!(config.read(&format!("{A}.damaged.json")).as_deref(), Some(theirs), "what they wrote is still there");
            // With a design it is an ordinary change: nothing is kept.
            made.save(A, &text("{}", "3"), 3, |_| {}).unwrap();
            assert!(!config.at(&format!("{A}.damaged-2.json")).exists());
        }
    }

    #[test]
    fn a_file_another_program_holds_for_a_moment_is_loaded_after_all() {
        let config = Config::new("held");
        config.write(&file(A), &text("{}", "1"));
        config.write(&file(B), &text("{}", "2"));
        config.write(&file(GONE), "damaged");
        let locks = [Locked::new(&config.at(&file(A))), Locked::new(&config.at(&file(B)))];
        assert!(config.read(&file(A)).is_none(), "it can't be read now");
        let letting_go = std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(100));
            drop(locks);
        });
        let made = config.open();
        letting_go.join().unwrap();
        assert_eq!(made.ids(), [A, B]);
        assert_eq!(made.problems().len(), 1, "only the damaged one, set aside once");
        assert!(!config.at(&format!("{GONE}.damaged-2.json")).exists());
    }

    #[test]
    fn a_file_that_stays_held_is_reported_and_there_at_the_next_start() {
        let config = Config::new("stays-held");
        config.write(&file(A), &text("{}", ""));
        let lock = Locked::new(&config.at(&file(A)));
        let made = config.open();
        assert_eq!(made.problems(), [Problem { id: A.into(), problem: Trouble::Unreadable, file: file(A) }]);
        assert_eq!(save(&made, A, &text("{}", "new")), Err(Code::WriteFailed), "it isn't written over");
        assert_eq!(delete(&made, A), Err(Code::WriteFailed));
        drop(lock);
        let made = config.open();
        assert_eq!(made.whole().files, [entry(A, 1, &text("{}", ""))]);
        assert!(made.problems().is_empty());
    }

    #[test]
    fn files_with_other_names_are_left_alone() {
        let config = Config::new("others");
        let names = ["notes.txt", "my-aaaaaaaaaaaa.txt", "MY-AAAAAAAAAAAA.json", "bit.json", "my-aaaaaaaaaaaa.json.bak", "deleted/notes.txt"];
        for name in names {
            config.write(name, "not ours");
            config.set_age(name, 400 * DAY);
        }
        let made = config.open();
        assert!(made.ids().is_empty() && made.problems().is_empty());
        for name in names {
            assert_eq!(config.read(name).as_deref(), Some("not ours"), "{name}");
        }
    }

    #[test]
    fn a_newer_file_is_never_loaded_written_over_or_deleted() {
        let config = Config::new("newer");
        let newer = r#"{ "format": "companion", "version": 2, "design": [ "another shape" ] }"#;
        config.write(&file(A), newer);
        let made = config.open();
        assert!(made.ids().is_empty());
        assert_eq!(made.problems(), [Problem { id: A.into(), problem: Trouble::Newer, file: file(A) }]);
        assert_eq!(save(&made, A, &text("{}", "")), Err(Code::Newer));
        assert_eq!(delete(&made, A), Err(Code::Newer));
        assert_eq!(restore(&made, A), Err(Code::NotFound));
        assert_eq!(config.read(&file(A)).as_deref(), Some(newer));

        // Also when a newer app wrote it while this one runs. What is known stays as it was.
        assert_eq!(save(&made, B, &text("{}", "")), Ok(()));
        config.write(&file(B), newer);
        assert_eq!(save(&made, B, &text("{}", "2")), Err(Code::Newer));
        assert_eq!(delete(&made, B), Err(Code::Newer));
        assert_eq!(config.read(&file(B)).as_deref(), Some(newer));
        assert_eq!(made.whole().files, [entry(B, 1, &text("{}", ""))]);
        // What that file says isn't known here, so the page isn't told anything about it.
        assert_eq!(made.delete(B, 1, |_| {}).unwrap_err().now, None);
    }

    #[test]
    fn the_pages_hear_every_change_in_order_and_the_overlays_only_a_new_design() {
        let config = Config::new("changes");
        let made = config.open();
        let mut lines = Vec::new();
        let (one, two) = (r#"{"a":1}"#, r#"{"a":2}"#);
        // Two saves right after another: both are written, the last one stays.
        made.save(A, &text(one, "1"), 0, heard(&mut lines)).unwrap();
        made.save(A, &text(two, "1"), 1, heard(&mut lines)).unwrap();
        assert_eq!(config.read(&file(A)), Some(text(two, "1")));
        // Something other than the design: the overlays hear nothing.
        made.save(A, &text(two, "2"), 2, heard(&mut lines)).unwrap();
        // Refused: nobody hears anything, and no number is used.
        made.save(A, "{}", 3, heard(&mut lines)).unwrap_err();
        made.delete(B, 0, heard(&mut lines)).unwrap_err();
        made.delete(A, 3, heard(&mut lines)).unwrap();
        // Back again: the overlays forgot it, so they get it anew.
        made.restore(A, 4, heard(&mut lines)).unwrap();
        assert_eq!(lines, [
            format!("1 saved {A} {}", shown(one)),
            format!("2 saved {A} {}", shown(two)),
            format!("3 saved {A}"),
            format!("4 removed {A}"),
            format!("5 saved {A} {}", shown(two)),
        ]);
        // The settings window gets the whole text, and it is known by then.
        made.save(B, &text(one, "x"), 0, |change| {
            assert_eq!(change, Change::Saved { id: B, rev: 6, text: &text(one, "x"), shown: Some(&shown(one)) });
            assert!(made.has(B) && config.at(&file(B)).exists());
        })
        .unwrap();
        made.delete(B, 6, |change| {
            assert_eq!(change, Change::Removed { id: B, rev: 7 });
            assert!(!made.has(B) && !config.at(&file(B)).exists());
        })
        .unwrap();
    }

    #[test]
    fn every_change_has_a_higher_number_and_a_save_builds_on_the_newest() {
        let config = Config::new("numbers");
        // The files that are there at the start have the first ones, each its own.
        config.write(&file(A), &text("{}", "a"));
        config.write(&file(B), &text("{}", "b"));
        let made = config.open();
        assert_eq!(made.whole(), Listing { rev: 2, files: vec![entry(A, 1, &text("{}", "a")), entry(B, 2, &text("{}", "b"))] });

        // The answers carry them. A save's text isn't sent back.
        let (second, third) = (text("{}", "a2"), text("{}", "a3"));
        let answer = made.save(A, &second, 1, |_| {}).unwrap();
        assert_eq!(json!(answer), json!({ "id": A, "rev": 3 }));
        // Another page still has the first: its save doesn't go over the second.
        let refused = made.save(A, &third, 1, |_| panic!("nothing was saved")).unwrap_err();
        assert_eq!(refused.code, Code::Changed);
        assert_eq!(refused.now, Some(Now::Companion(kept(A, 3, Some(&second)))));
        assert_eq!(json!(refused)["now"], json!({ "id": A, "rev": 3, "text": second }));
        assert_eq!(config.read(&file(A)), Some(second.clone()));

        // A save that comes after the delete doesn't bring it back, one that builds on the delete does.
        let answer = made.delete(A, 3, |_| {}).unwrap();
        assert_eq!(json!(answer), json!({ "id": A, "rev": 4, "text": null, "which": answer.which }));
        for on in [0, 3] {
            let refused = made.save(A, &third, on, |_| panic!("nothing was saved")).unwrap_err();
            assert_eq!((refused.code, refused.now), (Code::Changed, Some(Now::Companion(kept(A, 4, None)))));
        }
        assert!(!config.at(&file(A)).exists());
        assert_eq!(made.restore(A, 4, |_| {}).unwrap(), kept(A, 5, Some(&second)));
        made.delete(A, 5, |_| {}).unwrap();
        assert_eq!(made.save(A, &third, 6, |_| {}).unwrap().rev, 7);

        // Who is on screen counts with them.
        assert_eq!(made.next_rev(), 8);
        assert_eq!(made.save(GONE, &third, 0, |_| {}).unwrap().rev, 9);
        assert_eq!(made.shown().rev, 9);
        // One nobody ever had, and refusals that change nothing: what is kept comes along.
        let refused = made.delete("my-ffffffffffff", 0, |_| {}).unwrap_err();
        assert_eq!((refused.code, refused.now), (Code::NotFound, Some(Now::Companion(kept("my-ffffffffffff", 0, None)))));
        let refused = made.restore(A, 7, |_| {}).unwrap_err();
        assert_eq!((refused.code, refused.now), (Code::NotFound, Some(Now::Companion(kept(A, 7, Some(&third))))));
        // The next start counts anew.
        assert_eq!(config.open().whole().files.iter().map(|f| f.rev).collect::<Vec<_>>(), [1, 2, 3]);
    }

    #[test]
    fn a_change_waits_for_the_one_before_and_for_who_holds_them() {
        let config = Config::new("order");
        let made = Arc::new(config.open());
        let done = Arc::new(AtomicUsize::new(0));
        let held = made.hold();
        let threads: Vec<_> = [A, B]
            .into_iter()
            .map(|id| {
                let (made, done) = (Arc::clone(&made), Arc::clone(&done));
                std::thread::spawn(move || {
                    made.save(id, &text("{}", ""), 0, |_| {
                        // Nobody else is in here.
                        let before = done.load(Ordering::SeqCst);
                        std::thread::sleep(Duration::from_millis(20));
                        assert_eq!(done.swap(before + 1, Ordering::SeqCst), before);
                    })
                })
            })
            .collect();
        std::thread::sleep(Duration::from_millis(50));
        assert_eq!(done.load(Ordering::SeqCst), 0);
        assert!(!made.has(A) && !made.has(B) && !config.at(&file(A)).exists());
        drop(held);
        for thread in threads {
            thread.join().unwrap().unwrap();
        }
        assert_eq!(done.load(Ordering::SeqCst), 2);
        assert!(made.has(A) && made.has(B));
    }

    #[test]
    fn quitting_waits_for_a_companion_that_is_being_saved_and_writes_the_settings_it_changes() {
        let config = Config::new("quit");
        let (made, settings) = (config.open(), config.settings());
        settings.set("theme", "before").unwrap();
        std::thread::scope(|scope| {
            let (made, settings) = (&made, &settings);
            let (saving, is_saving) = std::sync::mpsc::channel();
            let (go_on, goes_on) = std::sync::mpsc::channel::<()>();
            scope.spawn(move || {
                made.save(A, &text("{}", ""), 0, |_| {
                    saving.send(()).unwrap();
                    let _ = goes_on.recv();
                    settings.set("theme", "after").unwrap();
                })
                .unwrap();
            });
            is_saving.recv().unwrap();
            let quitting = scope.spawn(move || crate::write_all(Some(settings), Some(made), Settings::close));
            std::thread::sleep(Duration::from_millis(100));
            assert!(!quitting.is_finished(), "it waits as long as the companion is being saved");
            drop(go_on);
        });
        let written = fs::read_to_string(config.0.join("settings.json")).unwrap();
        assert!(written.contains("after"), "{written}");
        assert!(config.at(&file(A)).exists());
    }

    #[test]
    fn a_deleted_one_comes_back_and_can_go_again() {
        let config = Config::new("delete");
        let made = config.open();
        let first = text(r#"{"a":1}"#, "1");
        save(&made, A, &first).unwrap();
        assert_eq!(delete(&made, A), Ok(()));
        assert!(!made.has(A) && !config.at(&file(A)).exists());
        assert_eq!(config.read(&gone(&config, A)), Some(first.clone()));
        assert_eq!(delete(&made, A), Err(Code::NotFound));

        assert_eq!(restore(&made, A), Ok(()));
        assert!(made.has(A) && all_gone(&config, A).is_empty());
        assert_eq!(config.read(&file(A)), Some(first.clone()));
        assert_eq!(restore(&made, A), Err(Code::NotFound), "it is there");

        assert_eq!(delete(&made, A), Ok(()));
        assert_eq!(config.read(&gone(&config, A)), Some(first.clone()));
        // Saved anew under the same id: that one stays, and deleted it lies beside the older one.
        let second = text("{}", "2");
        save(&made, A, &second).unwrap();
        assert_eq!(restore(&made, A), Err(Code::NotFound));
        assert_eq!(config.read(&file(A)), Some(second.clone()));
        assert_eq!(delete(&made, A), Ok(()));
        let both: Vec<_> = all_gone(&config, A).iter().map(|name| config.read(name)).collect();
        assert_eq!(both, [Some(first), Some(second)]);
        assert_eq!(restore(&made, GONE), Err(Code::NotFound));
    }

    #[test]
    fn what_is_deleted_comes_back_also_when_its_file_was_damaged_or_taken_away_meanwhile() {
        let config = Config::new("delete-from-memory");
        let made = config.open();
        let aside = Id::of(A).unwrap().damaged_file(1);
        // The third time an older one that was deleted before is there too: it never comes in its place.
        for (n, damage) in [None, Some("{ half of it"), None, Some("")].into_iter().enumerate() {
            let whole = text("{}", &n.to_string());
            save(&made, A, &whole).unwrap();
            if n == 2 {
                config.write(&deleted(A), &text("{}", "older"));
                config.set_age(&deleted(A), 29 * DAY);
            }
            match damage {
                Some(damage) => config.write(&file(A), damage),
                None => fs::remove_file(config.at(&file(A))).unwrap(),
            }
            assert_eq!(delete(&made, A), Ok(()));
            assert!(!made.has(A) && is_free(&config.at(&file(A))) && !config.has_temporary(DELETED));
            let written = gone(&config, A);
            assert_eq!(config.read(&written), Some(whole.clone()));
            assert!(fs::metadata(config.at(&written)).unwrap().modified().unwrap() > SystemTime::now() - DAY, "its days count from now");
            if let Some(damage) = damage {
                assert_eq!(config.read(&aside).as_deref(), Some(damage), "the damaged file is kept too");
                fs::remove_file(config.at(&aside)).unwrap();
            }
            assert_eq!(restore(&made, A), Ok(()));
            assert_eq!((config.read(&file(A)), made.now(A).text), (Some(whole.clone()), Some(whole)));
            assert!(is_free(&config.at(&written)));
        }

        // What can't be brought back isn't deleted.
        fs::remove_file(config.at(&file(A))).unwrap();
        fs::remove_dir_all(config.at(DELETED)).unwrap();
        fs::write(config.at(DELETED), "in the way").unwrap();
        assert_eq!(delete(&made, A), Err(Code::WriteFailed));
        assert!(made.has(A));
    }

    #[test]
    fn deleted_ones_go_for_good_after_thirty_days() {
        let config = Config::new("clear");
        // Last saved long ago, deleted now: its days count from now.
        config.write(&file(A), &text("{}", ""));
        config.set_age(&file(A), 60 * DAY);
        let made = config.open();
        assert_eq!(delete(&made, A), Ok(()));
        let (old, recent) = (format!("{DELETED}/{}", file(GONE)), format!("{DELETED}/{}", file(B)));
        config.write(&old, &text("{}", ""));
        config.set_age(&old, 31 * DAY);
        config.write(&recent, &text("{}", ""));
        config.set_age(&recent, 22 * DAY);
        let made = config.open_twice();
        assert!(!config.at(&old).exists());
        assert!(config.at(&recent).exists());
        assert_eq!(restore(&made, A), Ok(()));
        assert_eq!(restore(&made, GONE), Err(Code::NotFound));
    }

    #[test]
    fn the_settings_of_a_companion_go_with_its_deleted_file() {
        let config = Config::new("clear-settings");
        let own = |id: &str| [format!("companion.{id}"), format!("desktop.clickOpens.{id}"), format!("mode.{id}"), format!("modes.of.{id}")];
        let settings = config.settings();
        for id in [A, B, GONE, "bit"] {
            for key in own(id) {
                settings.set(&key, "true").unwrap();
            }
        }
        settings.set("activity", "calm").unwrap();
        settings.flush().unwrap();
        // GONE was deleted long ago, and so was A, but A was saved anew since. B went lately.
        for (id, days) in [(GONE, 31), (A, 31), (B, 22)] {
            let deleted = format!("{DELETED}/{}", file(id));
            config.write(&deleted, &text("{}", ""));
            config.set_age(&deleted, days * DAY);
        }
        config.write(&file(A), &text("{}", ""));

        let settings = config.settings();
        config.open_twice().clear_settings(&settings);
        settings.flush().unwrap();
        for settings in [settings, config.settings()] {
            for key in own(GONE) {
                assert_eq!(settings.get(&key), None, "{key}");
            }
            for key in [A, B, "bit"].into_iter().flat_map(own) {
                assert_eq!(settings.get(&key).as_deref(), Some("true"), "{key}");
            }
            assert_eq!(settings.values().len(), 13);
        }
        // Nothing is cleared twice.
        let settings = config.settings();
        config.open().clear_settings(&settings);
        assert_eq!(settings.values().len(), 13);
    }

    #[test]
    fn what_an_older_version_left_of_one_that_is_gone_is_cleared_only_where_nothing_else_can_be() {
        let config = Config::new("clear-left-over");
        let settings = config.settings();
        // Ours, and words that are no made one's id, stay whatever there is.
        for id in [A, B, GONE, "bit", "everyone", "my-own", "my-0000000000000", "MY-000000000000"] {
            settings.set(&format!("modes.of.{id}"), "{}").unwrap();
        }
        for key in [format!("companion.{GONE}"), "modes.ambient".into(), "modes.all".into(), "modes.taken".into(), format!("modes.{GONE}")] {
            settings.set(&key, "{}").unwrap();
        }
        let before = settings.values();
        let start = || {
            config.open().clear_settings(&settings);
            before.keys().filter(|key| settings.get(key).is_none()).cloned().collect::<Vec<_>>()
        };
        let nothing: [&str; 0] = [];
        assert_eq!(start(), nothing, "there is no folder: it may be somewhere else for now");
        config.write(&file(A), &text("{}", ""));
        assert_eq!(start(), nothing, "nor one for the deleted ones");
        config.write(DELETED, "in the way");
        assert_eq!(start(), nothing, "it can't be read");
        fs::remove_file(config.at(DELETED)).unwrap();
        config.write(&deleted(B), &text("{}", ""));
        let aside = format!("{GONE}.damaged.json");
        config.write(&aside, "{ half a fi");
        assert_eq!(start(), nothing, "something of it is left");
        fs::remove_file(config.at(&aside)).unwrap();
        config.write(&format!("{DELETED}/{GONE}.later-word.json"), "{}");
        assert_eq!(start(), nothing, "also among the deleted ones");
        fs::remove_file(config.at(&format!("{DELETED}/{GONE}.later-word.json"))).unwrap();
        for _ in 0..2 {
            assert_eq!(start(), [format!("modes.of.{GONE}")]);
        }
    }

    #[test]
    fn an_undo_says_when_the_companion_is_back_but_the_list_is_not_saved() {
        let config = Config::new("undo");
        let (made, settings) = (config.open(), config.settings());
        let (overlays, panel) = (Overlays::new(crate::overlay::Config::from_env()), Panel::default());
        let companions = crate::Companions(Some(vec!["bit".into()]));
        let parts = Parts { settings: &settings, overlays: &overlays, panel: &panel, made: &made, companions: &companions };
        super::save(&parts, A, &text("{}", ""), 0).unwrap();
        super::save(&parts, B, &text("{}", ""), 0).unwrap();
        for id in [A, "bit"] {
            panel::put_on_screen(&parts, id, true, None).unwrap();
        }
        super::delete(&parts, A, made.now(A).rev).unwrap();
        assert_eq!(settings.get(SAVED_KEY).as_deref(), Some(r#"["bit"]"#));

        block_writes(&config.0, true);
        let refused = super::restore(&parts, A, made.now(A).rev).unwrap_err();
        assert_eq!(refused.code, Code::ListNotSaved);
        assert!(refused.message.contains("is back and on screen, but who is on screen could not be saved"), "{}", refused.message);
        assert_eq!(refused.now, Some(Now::Companion(kept(A, made.now(A).rev, Some(&text("{}", ""))))), "with what is kept now");
        assert!(made.has(A) && config.at(&file(A)).exists());
        assert_eq!(overlays.cast(), ["bit", A]);
        // A refusal returns the live list. With no pages the selection only changes in the cast.
        let refused = panel::put_on_screen(&parts, "bit", false, None).unwrap_err();
        assert_eq!(refused.code, Code::ListNotSaved);
        assert_eq!(overlays.cast(), [A]);
        assert_eq!(json!(refused)["now"], json!({ "rev": made.whole().rev, "companions": [] }));
        let refused = panel::put_on_screen(&parts, "bit", true, None).unwrap_err();
        assert_eq!(overlays.cast(), [A, "bit"]);
        assert_eq!(json!(refused)["now"], json!({ "rev": made.whole().rev, "companions": [] }));
        // One that wasn't on screen has nothing to save there.
        super::delete(&parts, B, made.now(B).rev).unwrap();
        super::restore(&parts, B, made.now(B).rev).unwrap();

        // And the list is right as soon as it can be saved.
        block_writes(&config.0, false);
        settings.flush().unwrap();
        assert_eq!(config.settings().get(SAVED_KEY), Some(format!(r#"["{A}","bit"]"#)));
    }

    #[test]
    fn a_folder_that_cannot_be_read_is_tried_again_and_then_told() {
        // A file is where the folder should be.
        let config = Config::new("no-list");
        fs::write(config.0.join(FOLDER), "in the way").unwrap();
        let made = config.open();
        assert!(made.ids().is_empty());
        assert_eq!(json!(made.problems()), json!([{ "problem": "unreadable" }]), "no id and no file: it is the folder");

        // The same, but only for a moment. (On a busy computer the first look can come when nothing is there any more, and
        // then there is nothing to wait for. So it has three goes.)
        let goes = || {
            let config = Config::new("no-list-for-a-moment");
            fs::write(config.0.join(FOLDER), "in the way").unwrap();
            let ready = config.0.join("ready");
            fs::create_dir(&ready).unwrap();
            fs::write(ready.join(file(A)), text("{}", "")).unwrap();
            let place = config.0.join(FOLDER);
            let free = std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(100));
                fs::remove_file(&place).unwrap();
                std::thread::sleep(Duration::from_millis(200));   // (for a moment there is nothing)
                fs::rename(&ready, &place).unwrap();
            });
            let made = config.open();
            free.join().unwrap();
            (made.ids(), made.problems())
        };
        let (mut seen, wanted) = (goes(), (vec![A.to_string()], Vec::new()));
        for _ in 0..2 {
            if seen != wanted {
                seen = goes();
            }
        }
        assert_eq!(seen, wanted);
    }

    #[test]
    fn a_folder_that_cannot_be_written_is_an_answer_and_changes_nothing() {
        // A file is where the folder should be.
        let config = Config::new("no-folder");
        fs::write(config.0.join(FOLDER), "in the way").unwrap();
        let made = config.open();
        assert_eq!(made.save(A, &text("{}", ""), 0, |_| panic!("nothing was saved")).unwrap_err().code, Code::WriteFailed);
        assert!(!made.has(A));

        // The temporary file can't be written: the file that is there stays, and so does what is known.
        let config = Config::new("no-temporary");
        let made = config.open();
        save(&made, A, &text("{}", "1")).unwrap();
        block_writes(&config.at(""), true);
        let refused = made.save(A, &text("{}", "2"), 1, |_| panic!("nothing was saved")).unwrap_err();
        assert_eq!((refused.code, refused.now), (Code::WriteFailed, Some(Now::Companion(kept(A, 1, Some(&text("{}", "1")))))));
        assert_eq!(config.read(&file(A)), Some(text("{}", "1")));
        assert_eq!(made.whole(), Listing { rev: 1, files: vec![entry(A, 1, &text("{}", "1"))] });
        block_writes(&config.at(""), false);
        assert_eq!(save(&made, A, &text("{}", "2")), Ok(()), "and works once it can");

        // No place for deleted ones: it isn't deleted.
        fs::write(config.at(DELETED), "in the way").unwrap();
        assert_eq!(made.delete(A, 2, |_| panic!("nothing was deleted")).unwrap_err().code, Code::WriteFailed);
        assert!(made.has(A) && config.at(&file(A)).exists());
    }

    #[test]
    fn who_is_on_screen_is_restored_with_the_made_ones() {
        let config = Config::new("cast");
        config.write(&file(A), &text("{}", ""));
        config.write(&file(B), SKIN);
        let made = config.open();
        let ours = crate::Companions(Some(vec!["bit".into(), "duck".into()]));
        let restore = |ids: &[&str], ours: &crate::Companions| {
            let saved = crate::cast::saved(&ids.iter().map(|id| id.to_string()).collect::<Vec<_>>());
            crate::cast::restore(Some(&saved), |id| ours.has(&made, id))
        };
        assert_eq!(restore(&[A, B, GONE, "robot", "bit"], &ours), [A, "bit"], "not the skin, nor one that isn't there");
        assert_eq!(restore(&[B], &ours), ["bit"], "with nobody left it is who is there at first");
        // Without the list of ours none of those is filtered, but the made ones are all the same.
        let no_list = crate::Companions(None);
        assert_eq!(restore(&[A, B, GONE, "robot", "bit"], &no_list), [A, "robot", "bit"]);
        assert_eq!(restore(&[B], &no_list), ["bit"]);
    }

    #[test]
    fn answers_and_problems_reach_the_page_as_words() {
        let codes = [Code::BadId, Code::TooBig, Code::TooMany, Code::TooMuch, Code::NotACompanion, Code::NotADraft, Code::Newer, Code::WriteFailed, Code::ListNotSaved, Code::NotFound, Code::Changed, Code::NotAllowed];
        let words = ["bad-id", "too-big", "too-many", "too-much", "not-a-companion", "not-a-draft", "newer", "write-failed", "list-not-saved", "not-found", "changed", "not-allowed"];
        assert_eq!(json!(codes), json!(words));
        assert_eq!(json!(refused(Code::TooBig, "why")), json!({ "code": "too-big", "message": "why" }));
        let troubles = [Trouble::Damaged, Trouble::Newer, Trouble::TooBig, Trouble::TooMany, Trouble::TooMuch, Trouble::Unreadable];
        assert_eq!(json!(troubles), json!(["damaged", "newer", "too-big", "too-many", "too-much", "unreadable"]));
        let problem = Problem { id: A.into(), problem: Trouble::TooMany, file: file(A) };
        assert_eq!(json!(problem), json!({ "id": A, "problem": "too-many", "file": file(A) }));
    }
    // ---------- the contract ----------

    /// The files of the contract, by the words it has for them.
    fn body(word: &str) -> String {
        match word {
            "good" => text(r#"{ "name": "Good" }"#, "good"),
            "other" => text(r#"{ "name": "Other" }"#, "other"),
            "new" => text(r#"{ "name": "New" }"#, "new"),
            "old" => text(r#"{ "name": "Old" }"#, "old"),
            "skin" => SKIN.into(),
            "animation" => PLAY.into(),
            "unknown" => UNKNOWN.into(),
            "later" => LATER.into(),
            "damaged" => "{ half of it".into(),
            "too-big" => text_of(LONGEST + 1),
            _ => panic!("{word}"),
        }
    }
    const WORDS: [&str; 10] = ["good", "other", "new", "old", "skin", "animation", "unknown", "later", "damaged", "too-big"];

    /// Puts that in place of what is there. `unreadable` is a folder with the file's name.
    fn put(config: &Config, name: &str, word: &str) {
        let path = config.at(name);
        let _ = fs::remove_file(&path);
        match word {
            "nothing" => {}
            "unreadable" => fs::create_dir_all(&path).unwrap(),
            _ => config.write(name, &body(word)),
        }
    }

    /// The word for what is there now, to the byte.
    fn seen(config: &Config, name: &str) -> &'static str {
        let path = config.at(name);
        if path.is_dir() {
            return "unreadable";
        }
        if is_free(&path) {
            return "nothing";
        }
        let bytes = fs::read(&path).unwrap();
        WORDS.into_iter().find(|word| body(word).into_bytes() == bytes).expect("a file that was put there")
    }

    fn word_of(text: &Option<String>) -> &'static str {
        let Some(text) = text else { return "nothing" };
        WORDS.into_iter().find(|word| body(word) == *text).expect("one of the texts")
    }

    /// What lies there: in `made/`, in `made/deleted/`, the oldest first, and what was kept aside.
    fn lies(config: &Config) -> String {
        let aside = match seen(config, &format!("{A}.damaged.json")) {
            "nothing" => String::new(),
            aside => format!(" + {aside} aside"),
        };
        let gone: Vec<_> = all_gone(config, A).iter().map(|name| seen(config, name)).collect();
        let gone = if gone.is_empty() { "nothing".into() } else { gone.join(" and ") };
        format!("{}, {gone}{aside}", seen(config, &file(A)))
    }

    /// Asks for one change of A on its newest number, and says how it was answered: `ok`, or the code and what is said to
    /// be there now. The pages hear of what has changed, once, and of nothing else.
    fn answer(made: &Made, command: &str) -> String {
        let (on, mut told) = (made.now(A).rev, Vec::new());
        let tell = |change: Change<'_>| {
            told.push(match change {
                Change::Saved { id, rev, text, .. } => (id.to_string(), rev, Some(text.to_string())),
                Change::Removed { id, rev } => (id.to_string(), rev, None),
            })
        };
        let answered = match command {
            "save" => made.save(A, &body("new"), on, tell).map(|_| ()),
            "delete" => made.delete(A, on, tell).map(|_| ()),
            "undo" => made.restore(A, on, tell).map(|_| ()),
            _ => panic!("{command}"),
        };
        let now = made.now(A);
        let changed = matches!(&answered, Ok(()) | Err(Refused { code: Code::Changed, .. }));
        assert_eq!(told, if changed { vec![(A.to_string(), now.rev, now.text.clone())] } else { Vec::new() }, "{command}");
        assert_eq!(now.rev > on, changed, "{command}: a change has a number, and nothing else has");
        match answered {
            Ok(()) => "ok".into(),
            Err(Refused { code, now: said, .. }) => {
                let said = said.map(|said| {
                    assert_eq!(said, Now::Companion(now.clone()), "{command}");
                    format!(" ({})", word_of(&now.text))
                });
                format!("{}{}", json!(code).as_str().unwrap(), said.unwrap_or_default())
            }
        }
    }

    /// Every file there with its bytes. A damaged one has the name it is going to have.
    fn everything(config: &Config) -> Vec<(String, Vec<u8>)> {
        let mut all = Vec::new();
        for dir in ["", DELETED] {
            for entry in fs::read_dir(config.at(dir)).into_iter().flatten().flatten() {
                if entry.path().is_file() {
                    let (name, bytes) = (entry.file_name().into_string().unwrap(), fs::read(entry.path()).unwrap());
                    let name = if dir.is_empty() && name == file(A) && bytes == body("damaged").into_bytes() { Id::of(A).unwrap().damaged_file(1) } else { name };
                    all.push((format!("{dir}/{name}"), bytes));
                }
            }
        }
        all.sort();
        all
    }

    fn table(text: &str) -> Vec<Vec<&str>> {
        let lines = text.lines().map(str::trim).filter(|line| !line.is_empty() && !line.starts_with("//"));
        lines.map(|line| line.split('|').map(str::trim).collect()).collect()
    }

    /// Runs the contract's lines. `others`: puts what else there is into the folder. `beyond`: then there is no room for A.
    fn keeps_to(contract: &str, beyond: bool, others: impl Fn(&Config)) {
        for line in table(contract) {
            let [at_start, since, start, answers @ ..] = &line[..] else { panic!("{line:?}") };
            for (command, wanted) in ["save", "delete", "undo"].into_iter().zip(answers) {
                let config = Config::new("contract");
                others(&config);
                put(&config, &file(A), at_start);
                if command == "undo" {
                    put(&config, &deleted(A), "old");
                }
                let made = config.open();
                let problem = made.problems().into_iter().find(|p| p.id == A).map(|p| json!(p.problem).as_str().unwrap().to_string());
                let on_screen = crate::Companions(None).has(&made, A);
                let started = match (made.has(A), problem) {
                    (true, None) => if on_screen { "loaded, on screen" } else { "loaded" }.to_string(),
                    (false, None) => "nothing".into(),
                    (false, Some(problem)) => problem,
                    (true, Some(problem)) => panic!("loaded and {problem}"),
                };
                assert_eq!(started, *start, "{at_start}, at the start");
                assert!(!on_screen || made.has(A));
                if since != at_start {
                    put(&config, &file(A), since);
                }
                let answered = format!("{} > {}", answer(&made, command), lies(&config));
                assert_eq!(answered, *wanted, "{at_start}, then {since}: {command}");
                assert!(!config.has_temporary("") && !config.has_temporary(DELETED));
                // And the next start finds all of it, and changes nothing either.
                drop(made);
                let before = everything(&config);
                let made = config.open();
                assert_eq!(everything(&config), before, "{at_start}, then {since}: {command}, then the next start");
                let loads = matches!(seen(&config, &file(A)), "good" | "other" | "new" | "old" | "skin" | "animation");
                assert_eq!(made.has(A), loads && !beyond, "{at_start}, then {since}: {command}, then the next start");
            }
        }
    }

    /// What each command does with what lies in `made/`: the answer (with what it says is there now) > what lies in
    /// `made/`, in `made/deleted/`, and aside after it. Before an undo the old one lies in `made/deleted/`, else nothing.
    #[test]
    fn the_contract_whatever_lies_there() {
        keeps_to(
            "
            // at the start | since then | the start says     | save                                          | delete                                     | undo
            nothing         | nothing    | nothing            | ok > new, nothing                             | not-found (nothing) > nothing, nothing     | ok > old, nothing
            good            | good       | loaded, on screen  | ok > new, nothing                             | ok > nothing, good                         | not-found (good) > good, old
            skin            | skin       | loaded             | ok > new, nothing                             | ok > nothing, skin                         | not-found (skin) > skin, old
            animation       | animation  | loaded             | ok > new, nothing                             | ok > nothing, animation                    | not-found (animation) > animation, old
            unknown         | unknown    | newer              | newer > unknown, nothing                      | newer > unknown, nothing                   | not-found (nothing) > unknown, old
            later           | later      | newer              | newer > later, nothing                        | newer > later, nothing                     | not-found (nothing) > later, old
            too-big         | too-big    | too-big            | newer > too-big, nothing                      | newer > too-big, nothing                   | not-found (nothing) > too-big, old
            unreadable      | unreadable | unreadable         | write-failed (nothing) > unreadable, nothing  | write-failed (nothing) > unreadable, nothing | not-found (nothing) > unreadable, old
            damaged         | nothing    | damaged            | ok > new, nothing + damaged aside             | not-found (nothing) > nothing, nothing + damaged aside | ok > old, nothing + damaged aside

            // Another program changed it, or took it away.
            good            | other      | loaded, on screen  | changed (other) > other, nothing              | changed (other) > other, nothing           | not-found (good) > other, old
            good            | skin       | loaded, on screen  | changed (skin) > skin, nothing                | changed (skin) > skin, nothing             | not-found (good) > skin, old
            good            | unknown    | loaded, on screen  | newer > unknown, nothing                      | newer > unknown, nothing                   | not-found (good) > unknown, old
            good            | later      | loaded, on screen  | newer > later, nothing                        | newer > later, nothing                     | not-found (good) > later, old
            good            | too-big    | loaded, on screen  | newer > too-big, nothing                      | newer > too-big, nothing                   | not-found (good) > too-big, old
            good            | damaged    | loaded, on screen  | ok > new, nothing + damaged aside             | ok > nothing, good + damaged aside         | not-found (good) > damaged, old
            good            | unreadable | loaded, on screen  | write-failed (good) > unreadable, nothing     | write-failed (good) > unreadable, nothing  | not-found (good) > unreadable, old
            good            | nothing    | loaded, on screen  | ok > new, nothing                             | ok > nothing, good                         | not-found (good) > nothing, old

            // Another program put it there.
            nothing         | good       | nothing            | changed (good) > good, nothing                | changed (good) > good, nothing             | not-found (nothing) > good, old
            nothing         | unknown    | nothing            | newer > unknown, nothing                      | newer > unknown, nothing                   | not-found (nothing) > unknown, old
            nothing         | too-big    | nothing            | newer > too-big, nothing                      | newer > too-big, nothing                   | not-found (nothing) > too-big, old
            nothing         | damaged    | nothing            | ok > new, nothing + damaged aside             | ok > nothing, damaged                      | not-found (nothing) > damaged, old
            nothing         | unreadable | nothing            | write-failed (nothing) > unreadable, nothing  | write-failed (nothing) > unreadable, nothing | not-found (nothing) > unreadable, old

            // Another program changed what couldn't be used.
            unknown         | good       | newer              | changed (good) > good, nothing                | changed (good) > good, nothing             | not-found (nothing) > good, old
            unknown         | nothing    | newer              | ok > new, nothing                             | not-found (nothing) > nothing, nothing     | ok > old, nothing
            ",
            false,
            |_| {},
        );
    }

    /// The same for one there is no room for. A file is read when it is to be deleted, and what may go goes.
    #[test]
    fn the_contract_beyond_the_limits() {
        keeps_to(
            "
            // at the start | since then | the start says | save                                  | delete                 | undo
            nothing         | nothing    | nothing        | too-many (nothing) > nothing, nothing | not-found (nothing) > nothing, nothing | too-many (nothing) > nothing, old
            good            | good       | too-many       | too-many (nothing) > good, nothing    | ok > nothing, good     | not-found (nothing) > good, old
            skin            | skin       | too-many       | too-many (nothing) > skin, nothing    | ok > nothing, skin     | not-found (nothing) > skin, old
            damaged         | damaged    | too-many       | too-many (nothing) > damaged, nothing | ok > nothing, damaged  | not-found (nothing) > damaged, old
            unknown         | unknown    | too-many       | newer > unknown, nothing              | newer > unknown, nothing | not-found (nothing) > unknown, old
            later           | later      | too-many       | newer > later, nothing                | newer > later, nothing | not-found (nothing) > later, old
            too-big         | too-big    | too-many       | newer > too-big, nothing              | newer > too-big, nothing | not-found (nothing) > too-big, old
            unreadable      | unreadable | too-many       | write-failed (nothing) > unreadable, nothing | write-failed (nothing) > unreadable, nothing | not-found (nothing) > unreadable, old
            nothing         | good       | nothing        | too-many (nothing) > good, nothing    | too-many (nothing) > good, nothing | not-found (nothing) > good, old
            ",
            true,
            |config| (0..MAX_COUNT).for_each(|n| config.write(&file(&id(n)), SKIN)),
        );
        keeps_to(
            "
            nothing         | nothing    | nothing        | too-much (nothing) > nothing, nothing | not-found (nothing) > nothing, nothing | too-much (nothing) > nothing, old
            good            | good       | too-much       | too-much (nothing) > good, nothing    | ok > nothing, good     | not-found (nothing) > good, old
            unknown         | unknown    | too-much       | newer > unknown, nothing              | newer > unknown, nothing | not-found (nothing) > unknown, old
            too-big         | too-big    | too-big        | newer > too-big, nothing              | newer > too-big, nothing | not-found (nothing) > too-big, old
            ",
            true,
            fill_up,
        );
    }

    /// Files of 16 MiB together. (One file with many names: it takes no time to write.)
    fn fill_up(config: &Config) {
        config.write(&file(&id(0)), &text_of(LONGEST));
        for n in 1..MAX_TOTAL as usize / LONGEST {
            fs::hard_link(config.at(&file(&id(0))), config.at(&file(&id(n)))).unwrap();
        }
    }

    /// The same for what an older app left among the deleted ones: nothing takes its place. A delete finds its file, or it is gone since, or damaged since, and
    /// what is in memory goes there. The undo is one after the next start; `days` is what a start leaves of it after 30 days.
    #[test]
    fn the_contract_of_what_was_deleted_before() {
        for line in table(
            "
            // there   | delete                            | delete, gone since                | delete, damaged since                             | undo                                         | days
            nothing    | ok > nothing, good                | ok > nothing, good                | ok > nothing, good + damaged aside                | not-found (nothing) > nothing, nothing       | nothing
            old        | ok > nothing, old and good        | ok > nothing, old and good        | ok > nothing, old and good + damaged aside        | ok > old, nothing                            | nothing
            skin       | ok > nothing, skin and good       | ok > nothing, skin and good       | ok > nothing, skin and good + damaged aside       | ok > skin, nothing                           | nothing
            animation  | ok > nothing, animation and good  | ok > nothing, animation and good  | ok > nothing, animation and good + damaged aside  | ok > animation, nothing                      | nothing
            damaged    | ok > nothing, damaged and good    | ok > nothing, damaged and good    | ok > nothing, damaged and good + damaged aside    | not-a-companion (nothing) > nothing, damaged | nothing
            unknown    | ok > nothing, unknown and good    | ok > nothing, unknown and good    | ok > nothing, unknown and good + damaged aside    | newer > nothing, unknown                     | unknown
            later      | ok > nothing, later and good      | ok > nothing, later and good      | ok > nothing, later and good + damaged aside      | newer > nothing, later                       | later
            too-big    | ok > nothing, too-big and good    | ok > nothing, too-big and good    | ok > nothing, too-big and good + damaged aside    | newer > nothing, too-big                     | too-big
            unreadable | ok > nothing, unreadable and good | ok > nothing, unreadable and good | ok > nothing, unreadable and good + damaged aside | write-failed (nothing) > nothing, unreadable | unreadable
            ",
        ) {
            let [there, deletes @ .., undo, days] = &line[..] else { panic!("{line:?}") };
            for (since, wanted) in ["good", "nothing", "damaged"].into_iter().zip(deletes) {
                let config = Config::new("contract-deleted");
                put(&config, &file(A), "good");
                put(&config, &deleted(A), there);
                let made = config.open();
                put(&config, &file(A), since);
                assert_eq!(format!("{} > {}", answer(&made, "delete"), lies(&config)), *wanted, "{there} among the deleted, and {since} in its place");
                assert!(!made.has(A));
                let before = everything(&config);
                drop(made);
                config.open();
                assert_eq!(everything(&config), before, "{there} among the deleted, and {since} in its place, then the next start");
            }
            let config = Config::new("contract-undo");
            put(&config, &deleted(A), there);
            let made = config.open();
            assert_eq!(made.now(A).rev, 0, "nothing was deleted since this start");
            assert_eq!(format!("{} > {}", answer(&made, "undo"), lies(&config)), *undo, "{there} among the deleted");

            let config = Config::new("contract-days");
            put(&config, &deleted(A), there);
            for (age, left) in [(22 * DAY, there), (31 * DAY, days)] {
                match *there {
                    "nothing" => {}
                    // (Windows doesn't open a folder.)
                    "unreadable" => drop(fs::File::open(config.at(&deleted(A))).and_then(|dir| dir.set_modified(SystemTime::now() - age))),
                    _ => config.set_age(&deleted(A), age),
                }
                let made = config.open_twice();
                assert_eq!(seen(&config, &deleted(A)), *left, "{there}, after {} days", age.as_secs() / DAY.as_secs());
                assert_eq!(made.cleared, if there == left { Vec::new() } else { vec![A.to_string()] }, "{there}: its settings go with it");
            }
        }
    }

    #[test]
    fn a_change_names_the_number_it_builds_on_and_a_new_start_has_none() {
        let config = Config::new("numbers");
        let made = config.open();
        let refuses = |answered: Result<(), Refused>, now: Kept| {
            let refused = answered.unwrap_err();
            assert_eq!((refused.code, refused.now), (Code::Changed, Some(Now::Companion(now))), "{}", refused.message);
        };
        fn quiet(_: Change<'_>) {
            panic!("nothing has changed");
        }
        save(&made, B, &body("skin")).unwrap();
        save(&made, A, &body("good")).unwrap();
        save(&made, A, &body("other")).unwrap();
        for on in [0, 1, 2, 4] {
            refuses(made.delete(A, on, quiet).map(|_| ()), kept(A, 3, Some(&body("other"))));
        }
        assert_eq!(gone_at(made.delete(A, 3, |_| {})), Ok(4));
        for on in [0, 3, 5] {
            refuses(made.restore(A, on, quiet).map(|_| ()), kept(A, 4, None));
        }
        refuses(made.delete(A, 3, quiet).map(|_| ()), kept(A, 4, None));
        assert_eq!(lies(&config), "nothing, other");
        // Brought back, changed and deleted again: an undo of the first deletion would bring back something else.
        assert_eq!(made.restore(A, 4, |_| {}), Ok(kept(A, 5, Some(&body("other")))));
        save(&made, A, &body("new")).unwrap();
        assert_eq!(gone_at(made.delete(A, 6, |_| {})), Ok(7));
        refuses(made.restore(A, 4, quiet).map(|_| ()), kept(A, 7, None));
        assert_eq!(lies(&config), "nothing, new");

        // The numbers start again with the app, so what was deleted before has none.
        let made = config.open();
        refuses(made.restore(A, 7, quiet).map(|_| ()), kept(A, 0, None));
        assert_eq!(made.restore(A, 0, |_| {}), Ok(kept(A, 2, Some(&body("new")))));
        assert_eq!((lies(&config).as_str(), made.now(B).rev), ("new, nothing", 1));
    }

    #[test]
    fn what_another_program_wrote_is_told_and_the_next_change_builds_on_it() {
        let config = Config::new("others");
        let made = config.open();
        save(&made, A, &body("good")).unwrap();
        // The same text again is no change.
        config.write(&file(A), &body("good"));
        assert_eq!(made.save(A, &body("new"), 1, |_| {}), Ok(Saved { id: A.into(), rev: 2 }));

        config.write(&file(A), &body("other"));
        let mut pages = Vec::new();
        let refused = made.save(A, &body("good"), 2, heard(&mut pages)).unwrap_err();
        assert_eq!((refused.code, refused.now), (Code::Changed, Some(Now::Companion(kept(A, 3, Some(&body("other")))))));
        // Only its source is another one: the overlays have nothing to hear.
        let other_source = text(r#"{ "name": "Other" }"#, "theirs");
        config.write(&file(A), &other_source);
        assert_eq!(made.delete(A, 3, heard(&mut pages)).unwrap_err().now, Some(Now::Companion(kept(A, 4, Some(&other_source)))));
        assert_eq!(pages, [format!("3 saved {A} {}", shown(r#"{ "name": "Other" }"#)), format!("4 saved {A}")]);
        assert_eq!(config.read(&file(A)), Some(other_source.clone()), "nothing was written over");
        // An old number is refused with what is really there, too.
        config.write(&file(A), &body("skin"));
        assert_eq!(made.save(A, &body("good"), 1, |_| {}).unwrap_err().now, Some(Now::Companion(kept(A, 5, Some(SKIN)))));
        assert_eq!(gone_at(made.delete(A, 5, |_| {})), Ok(6));
        assert_eq!(config.read(&gone(&config, A)).as_deref(), Some(SKIN));
    }

    #[test]
    fn all_together_may_have_16_mib() {
        let config = Config::new("together");
        fill_up(&config);
        let (last, made) = (id(63), config.open());
        assert_eq!((made.ids().len(), made.problems()), (64, Vec::new()), "exactly as much is fine");
        assert_eq!(save(&made, A, "{}"), Err(Code::NotACompanion), "(what isn't good is told first)");
        assert_eq!(save(&made, A, SKIN), Err(Code::TooMuch));
        // The difference counts, in bytes.
        let ten_less = text("{}", &format!("ü{}", "x".repeat(LONGEST - 12 - text("{}", "").len())));
        assert_eq!(ten_less.len(), LONGEST - 10);
        assert_eq!(save(&made, &last, &ten_less), Ok(()));
        assert_eq!(save(&made, &last, &text_of(LONGEST - 10)), Ok(()), "as long as before");
        assert_eq!(save(&made, &last, &text_of(LONGEST)), Ok(()), "and up to the limit");
        assert_eq!(save(&made, &last, &text_of(LONGEST - SKIN.len() + 1)), Ok(()));
        assert_eq!(save(&made, A, SKIN), Err(Code::TooMuch), "a byte is missing");
        assert_eq!(save(&made, &last, &text_of(LONGEST - SKIN.len())), Ok(()));
        assert_eq!(save(&made, A, SKIN), Ok(()));
        assert_eq!(save(&made, &last, &text_of(LONGEST - SKIN.len() + 1)), Err(Code::TooMuch));
        // An undo needs its room too. The deleted ones take none.
        assert_eq!(delete(&made, A), Ok(()));
        assert_eq!(save(&made, B, SKIN), Ok(()));
        assert_eq!(restore(&made, A), Err(Code::TooMuch));
        assert_eq!(config.read(&gone(&config, A)).as_deref(), Some(SKIN));
        assert_eq!(delete(&made, B), Ok(()));
        assert_eq!(restore(&made, A), Ok(()));
        let made = config.open();
        assert_eq!((made.ids().len(), made.problems()), (65, Vec::new()));

        // Over it, by what somebody else put there: the files are read in the order of their ids, each that still fits.
        config.write(&file(&last), &text_of(LONGEST));
        config.write(&file(B), UNKNOWN);
        config.write(&file("my-zzzzzzzzzzzz"), &text_of(LONGEST + 1));
        let before = everything(&config);
        let made = config.open();
        let problems: Vec<_> = made.problems().into_iter().map(|p| (p.id, p.problem)).collect();
        assert_eq!(problems, [(A.to_string(), Trouble::TooMuch), (B.to_string(), Trouble::TooMuch), ("my-zzzzzzzzzzzz".to_string(), Trouble::TooBig)]);
        assert_eq!(made.ids().len(), 64);
        assert_eq!(save(&made, A, &body("new")), Err(Code::TooMuch), "its id is taken");
        assert_eq!(everything(&config), before);
        // One that is there can get shorter all the same, or stay as long. Then there is room for the small ones, at the next start.
        assert_eq!(save(&made, &last, &text_of(LONGEST - 1)), Ok(()));
        assert_eq!(save(&made, &last, &text_of(LONGEST - 1)), Ok(()));
        assert_eq!(save(&made, &last, &text_of(LONGEST - 1000)), Ok(()));
        let made = config.open();
        let problems: Vec<_> = made.problems().into_iter().map(|p| (p.id, p.problem)).collect();
        assert_eq!(problems, [(B.to_string(), Trouble::Newer), ("my-zzzzzzzzzzzz".to_string(), Trouble::TooBig)]);
        assert!(made.has(A) && made.has(&last));
    }

    #[test]
    fn a_file_that_is_held_at_the_start_keeps_its_room() {
        let config = Config::new("held-room");
        fill_up(&config);
        fs::remove_file(config.at(&file(&id(1)))).unwrap();
        config.write(&file(&id(1)), &text_of(LONGEST)); // (a file of its own: a lock is for all names of one)
        config.write(&file(A), SKIN);
        let lock = Locked::new(&config.at(&file(&id(1))));
        let letting_go = std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(100));
            drop(lock);
        });
        let made = config.open();
        letting_go.join().unwrap();
        assert!(made.has(&id(1)), "it isn't left out because a later one was read meanwhile");
        assert_eq!(made.problems(), [Problem { id: A.into(), problem: Trouble::TooMuch, file: file(A) }]);
    }

    #[test]
    fn a_file_that_grew_beyond_the_room_stays_and_so_does_what_is_known() {
        let config = Config::new("grown");
        fill_up(&config);
        fs::remove_file(config.at(&file(&id(63)))).unwrap();
        config.write(&file(A), &body("good"));
        config.write(&file(B), &text_of(LONGEST - body("good").len()));
        let made = config.open();
        assert_eq!((made.ids().len(), made.problems()), (65, Vec::new()));
        config.write(&file(A), &format!("{} ", body("good")));
        for command in ["save", "delete"] {
            assert_eq!(answer(&made, command), "too-much (good)");
            assert_eq!(config.read(&file(A)), Some(format!("{} ", body("good"))), "theirs is still there");
        }
        // Once there is room it is taken in.
        delete(&made, B).unwrap();
        assert_eq!(made.save(A, &body("new"), made.now(A).rev, |_| {}).unwrap_err().code, Code::Changed);
        assert_eq!(made.now(A).text, Some(format!("{} ", body("good"))));
    }

    #[test]
    fn a_skin_is_never_on_screen_and_a_companion_leaves_it_when_one_takes_its_place() {
        let config = Config::new("kinds-on-screen");
        let (made, settings) = (config.open(), config.settings());
        let (overlays, panel) = (Overlays::new(crate::overlay::Config::from_env()), Panel::default());
        let companions = crate::Companions(None);
        let parts = Parts { settings: &settings, overlays: &overlays, panel: &panel, made: &made, companions: &companions };
        super::save(&parts, A, &body("good"), 0).unwrap();
        for (id, other) in [(B, "skin"), (GONE, "animation")] {
            super::save(&parts, id, &body(other), 0).unwrap();
            assert!(panel::switch(&parts, id, true).is_err(), "{other}");
        }
        let every = |listing: Listing| listing.files.into_iter().map(|file| file.id).collect::<Vec<_>>();
        assert_eq!((every(made.whole()), every(made.shown())), (vec![GONE.into(), A.into(), B.into()], vec![GONE.into(), A.into(), B.into()]), "every page gets them all the same");
        panel::switch(&parts, "bit", true).unwrap();
        panel::switch(&parts, A, true).unwrap();
        assert_eq!(overlays.cast(), ["bit", A]);

        // Somebody else puts a skin in its place: it leaves the screen before the skin comes.
        config.write(&file(A), SKIN);
        assert_eq!(super::save(&parts, A, &body("new"), made.now(A).rev).unwrap_err().code, Code::Changed);
        assert_eq!(overlays.cast(), ["bit"]);
        assert_eq!(settings.get(SAVED_KEY).as_deref(), Some(r#"["bit"]"#));
        assert!(panel::switch(&parts, A, true).is_err());

        // Deleted while it was on screen, and what comes back is a skin somebody put among the deleted ones: not on screen.
        super::save(&parts, A, &body("good"), made.now(A).rev).unwrap();
        panel::switch(&parts, A, true).unwrap();
        super::delete(&parts, A, made.now(A).rev).unwrap();
        config.write(&gone(&config, A), SKIN);
        super::restore(&parts, A, made.now(A).rev).unwrap();
        assert!(made.has(A));
        assert_eq!(overlays.cast(), ["bit"]);
        // A companion is.
        super::delete(&parts, A, made.now(A).rev).unwrap();
        super::save(&parts, A, &body("good"), made.now(A).rev).unwrap();
        panel::switch(&parts, A, true).unwrap();
        super::delete(&parts, A, made.now(A).rev).unwrap();
        super::restore(&parts, A, made.now(A).rev).unwrap();
        assert_eq!(overlays.cast(), ["bit", A]);
    }

    // ---------- the deleted ones, listed ----------

    fn listed(made: &Made) -> Vec<(String, u64, String)> {
        made.deleted().unwrap().all.into_iter().map(|one| (one.id, one.rev, one.text)).collect()
    }
    fn ms(at: SystemTime) -> u64 {
        at.duration_since(SystemTime::UNIX_EPOCH).unwrap().as_millis() as u64
    }

    #[test]
    fn what_was_deleted_is_listed_the_newest_first_and_comes_back_on_its_number() {
        let config = Config::new("deleted-list");
        assert_eq!(json!(config.open().deleted().unwrap()), json!({ "all": [], "more": false }), "no folder yet");
        // Two from before this start, whatever order their ids have.
        config.write(&deleted(A), SKIN);
        config.set_age(&deleted(A), 3 * DAY);
        config.write(&deleted(B), &body("old"));
        config.set_age(&deleted(B), 2 * DAY);
        // Last saved long ago and deleted now: from now on its days count, not from then.
        config.write(&file(GONE), &body("good"));
        config.set_age(&file(GONE), 60 * DAY);
        let made = config.open();
        let before = SystemTime::now();
        let which = made.delete(GONE, 1, |_| {}).unwrap().which.unwrap();
        let list = made.deleted().unwrap();
        assert_eq!(listed(&made), [(GONE.into(), 2, body("good")), (B.into(), 0, body("old")), (A.into(), 0, SKIN.into())], "whole, with the source");
        assert!(list.all[0].at + 2000 >= ms(before) && list.all[0].at <= ms(SystemTime::now()), "{} and {}", list.all[0].at, ms(before));
        for one in &list.all {
            let changed = fs::metadata(config.at(&gone(&config, &one.id))).unwrap().modified().unwrap();
            assert_eq!(one.at, ms(changed), "the time that the start looks at");
        }
        let first = &json!(list)["all"][0];
        assert_eq!(*first, json!({ "id": GONE, "rev": 2, "text": body("good"), "at": list.all[0].at, "which": which }));
        assert!(!list.more);
        // Every one of them comes back, and isn't listed any more.
        for (n, one) in list.all.iter().enumerate() {
            assert_eq!(made.restore(&one.id, one.rev, |_| {}).unwrap().text.as_ref(), Some(&one.text));
            assert_eq!(listed(&made).len(), 2 - n);
        }
    }

    #[test]
    fn a_number_from_the_list_is_refused_once_something_has_become_of_its_id() {
        let config = Config::new("deleted-changed");
        config.write(&deleted(A), &body("old"));
        let made = config.open();
        let first = made.deleted().unwrap().all.remove(0);
        // Something new has its id now...
        save(&made, A, &body("new")).unwrap();
        let refused = made.restore(A, first.rev, |_| panic!("nothing came back")).unwrap_err();
        assert_eq!((refused.code, refused.now), (Code::Changed, Some(Now::Companion(kept(A, 1, Some(&body("new")))))));
        assert!(listed(&made).is_empty());
        // ...and was deleted too: the last one is another one than the person saw in the list.
        delete(&made, A).unwrap();
        assert_eq!(made.restore(A, first.rev, |_| panic!("nothing came back")).unwrap_err().code, Code::Changed);
        assert_eq!(listed(&made), [(A.into(), 2, body("new")), (A.into(), 0, body("old"))]);
        assert_eq!(made.restore(A, 2, |_| {}), Ok(kept(A, 3, Some(&body("new")))));
    }

    #[test]
    fn what_cannot_be_brought_back_is_not_listed() {
        let config = Config::new("deleted-left-out");
        for (n, word) in ["unknown", "later", "damaged", "too-big", "unreadable", "good"].into_iter().enumerate() {
            put(&config, &deleted(&id(n)), word);
        }
        config.write("deleted/notes.txt", "not ours");
        config.write(&format!("{DELETED}/{A}.damaged.json"), &body("good"));
        // Their ids are there again: loaded, there but not usable, and taken away though the app still has it.
        for n in 6..9 {
            config.write(&deleted(&id(n)), &body("old"));
        }
        config.write(&file(&id(6)), &body("good"));
        config.write(&file(&id(7)), LATER);
        config.write(&file(&id(8)), &body("good"));
        let made = config.open();
        fs::remove_file(config.at(&file(&id(8)))).unwrap();
        let before = everything(&config);
        assert_eq!(listed(&made), [(id(5), 0, body("good"))]);
        assert!(!made.deleted().unwrap().more);
        assert_eq!(everything(&config), before, "looking changes nothing");
        // Another program put one there that isn't known here yet.
        config.write(&file(&id(5)), SKIN);
        assert!(listed(&made).is_empty());
        // When nobody can say what was deleted, it isn't said that there is nothing.
        let config = Config::new("deleted-in-the-way");
        config.write(DELETED, "in the way");
        assert_eq!(config.open().deleted().unwrap_err().code, Code::WriteFailed);
    }

    #[test]
    fn the_fifty_newest_and_four_mib_are_listed() {
        let config = Config::new("deleted-many");
        let put = |n: usize, text: &str, days: usize| {
            config.write(&deleted(&id(n)), text);
            config.set_age(&deleted(&id(n)), days as u32 * DAY / 2);
        };
        // The higher the id, the longer ago. Damaged ones between them take no place.
        for n in 0..50 {
            put(n, SKIN, n);
        }
        put(100, "{ half of it", 0);
        put(101, UNKNOWN, 60);
        let made = config.open();
        let ids = |made: &Made| made.deleted().unwrap().all.into_iter().map(|one| one.id).collect::<Vec<_>>();
        assert_eq!(ids(&made), (0..50).map(id).collect::<Vec<_>>());
        assert!(made.deleted().unwrap().more, "what lies beyond isn't looked into, so nobody knows that it's no use");
        fs::remove_file(config.at(&deleted(&id(101)))).unwrap();
        assert!(!made.deleted().unwrap().more, "exactly fifty");
        put(50, SKIN, 59);
        assert_eq!((ids(&made).len(), made.deleted().unwrap().more), (50, true));
        assert!(!ids(&made).contains(&id(50)));

        // Sixteen of the longest are 4 MiB. The next one, however short, isn't read.
        let config = Config::new("deleted-long");
        for n in 0..16 {
            config.write(&deleted(&id(n)), &text_of(LONGEST));
            config.set_age(&deleted(&id(n)), DAY);
        }
        let made = config.open();
        assert_eq!((made.deleted().unwrap().all.len(), made.deleted().unwrap().more), (16, false));
        config.write(&deleted(A), SKIN);
        config.set_age(&deleted(A), 2 * DAY);
        assert_eq!((made.deleted().unwrap().all.len(), made.deleted().unwrap().more), (16, true));
        // A newer short one takes the room of the oldest long one.
        config.set_age(&deleted(A), Duration::ZERO);
        let list = made.deleted().unwrap();
        assert_eq!((list.all.len(), list.all[0].id.as_str(), list.more), (16, A, true));
    }

    #[test]
    fn what_goes_out_as_a_file_is_what_is_saved() {
        let config = Config::new("to-copy");
        let made = config.open();
        let whole = text(r#"{ "name": "Ü", "z": 1.10, "a": [1e2] }"#, "me");
        let quiet = |_: Change<'_>| panic!("nothing has changed");
        save(&made, A, &whole).unwrap();
        assert_eq!(made.to_copy(A, quiet), Ok(("companion", whole.clone())), "to the letter, with its source");
        save(&made, B, SKIN).unwrap();
        assert_eq!(made.to_copy(B, quiet), Ok(("companion-skin", SKIN.into())));
        // Whatever else is in one of today's version: this app doesn't know the field, and it goes out as it is.
        let unknown = r#"{"format":"companion","version":1.0,"later":[1.10,"\u0041"],"design":{"name":"Fern","later":{}},"design2":null}"#;
        config.write(&file(GONE), unknown);
        assert_eq!(config.open().to_copy(GONE, quiet), Ok(("companion", unknown.into())));
        fs::remove_file(config.at(&file(GONE))).unwrap();
        // Another program changed it: the pages hear of it, and nobody gets what they haven't seen.
        config.write(&file(A), &body("other"));
        let mut pages = Vec::new();
        let refused = made.to_copy(A, heard(&mut pages)).unwrap_err();
        assert_eq!((refused.code, refused.now), (Code::Changed, Some(Now::Companion(kept(A, 3, Some(&body("other")))))));
        assert_eq!(pages, [format!("3 saved {A} {}", shown(r#"{ "name": "Other" }"#))]);
        assert_eq!(made.to_copy(A, quiet), Ok(("companion", body("other"))));
        // Damaged or taken away meanwhile: what the app still has can be the last whole one.
        config.write(&file(A), "{ half of it");
        assert_eq!(made.to_copy(A, quiet), Ok(("companion", body("other"))));
        assert_eq!(config.read(&file(A)).as_deref(), Some("{ half of it"), "and nothing is set aside for that");
        fs::remove_file(config.at(&file(A))).unwrap();
        assert_eq!(made.to_copy(A, quiet), Ok(("companion", body("other"))));
        // What this app can't read whole never goes out.
        let refuses = |made: &Made, id: &str| made.to_copy(id, |_| panic!("nothing has changed")).unwrap_err().code;
        for word in ["later", "unknown", "too-big"] {
            put(&config, &file(A), word);
            assert_eq!(refuses(&made, A), Code::Newer, "{word}");
        }
        for (word, code) in [("nothing", Code::NotFound), ("damaged", Code::NotACompanion), ("unreadable", Code::WriteFailed)] {
            put(&config, &file(GONE), word);
            assert_eq!(refuses(&made, GONE), code, "{word}, and never loaded");
        }
        assert_eq!(refuses(&made, "../made"), Code::BadId);
        // Nor what wasn't read for want of room: no page knows what is in it.
        let config = Config::new("to-copy-many");
        (0..MAX_COUNT).for_each(|n| config.write(&file(&id(n)), SKIN));
        config.write(&file(A), &body("good"));
        assert_eq!(refuses(&config.open(), A), Code::TooMany);
    }

    #[test]
    fn an_animation_goes_out_as_a_file_to_the_letter() {
        let config = Config::new("to-copy-play");
        let made = config.open();
        let quiet = |_: Change<'_>| panic!("nothing has changed");
        save(&made, A, PLAY).unwrap();
        assert_eq!(made.to_copy(A, quiet), Ok(("companion-animation", PLAY.into())));
        // With whatever a newer app wrote into it, also after a start; and not one of a version this app doesn't know.
        let more = r#"{ "format": "companion-animation", "version": 1, "for": "bit", "play": { "id": "my-b0b0b0b0b0b0", "name": "Hop", "ms": 1.10 }, "later": [1e2] }"#;
        config.write(&file(B), more);
        let again = config.open();
        assert_eq!(again.to_copy(B, quiet), Ok(("companion-animation", more.into())));
        config.write(&file(B), r#"{ "format": "companion-animation", "version": 2 }"#);
        assert_eq!(again.to_copy(B, quiet).unwrap_err().code, Code::Newer);
        // One that was deleted doesn't go out.
        delete(&again, A).unwrap();
        assert_eq!(again.to_copy(A, quiet).unwrap_err().code, Code::NotFound);
    }
}

//! The companions a person made: one file each, `made/<id>.json` in the app's config folder.
//!
//! ```json
//! { "format": "companion", "version": 1, "design": { … }, "source": { … } }
//! ```
//!
//! - Only this module reads and writes there. A page names a companion by its id (`my-` and 12 of
//!   `a-z0-9`), and a file's name is built from nothing but an id that passed that test (`Id`).
//! - `design` is what runs. Everything else in the file is the editor's: kept as it came and shown to
//!   the settings window only. What is in a design is checked by the pages, not here.
//! - A file is written whole into a temporary file that then replaces it. `save` answers once it is in
//!   place, or says why it isn't (`Refused`).
//! - A damaged file is kept aside as `<id>.damaged.json` and the rest goes on. One this version
//!   can't read because a newer one wrote it stays exactly as it is: not loaded, never written over,
//!   never deleted. Files with other names are none of ours.
//! - A deleted one goes to `made/deleted/`, from where `restore` brings it back, on screen too if it
//!   was there. If its file was damaged or taken away while the app ran, the text in memory goes there:
//!   what is deleted can always be brought back. At start, those that were deleted more than 30 days ago are removed, and their
//!   settings with them (`clear_settings`).
//! - Nothing here panics: a panic would end the whole app.
//!
//! Every change has a number, `rev`, higher than that of every change before it, for all companions
//! together: one that is saved, deleted or brought back, and who is on screen (`panel::OnScreen`). The
//! numbers count from the start of the app; its files get the first ones. Each event, each answer and
//! the list a page starts with carry it, and a page takes only what has a higher number than what it has.
//! So it doesn't matter in which order an answer and an event reach it: a long text's event comes well
//! after its short answer. `save` names the number it builds on, and is refused with `changed` if that
//! isn't the newest.
//!
//! Changes come one at a time, and the pages are told of each before the next one starts (`tell`). Who holds `Made::hold` keeps them from coming: that
//! is how a companion is on every page before it is put on screen (`panel::set_on_screen`), and how a
//! page that starts gets one consistent look. Lock order: `hold` first, then the overlays' or the
//! settings window's; the list in memory is locked last and only for a moment.

use std::collections::BTreeMap;
use std::ffi::OsStr;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, SystemTime};

use serde::{Deserialize, Serialize};
use serde_json::value::RawValue;
use serde_json::{json, Value};
use tauri::{AppHandle, Manager, WebviewWindow};

use crate::panel::{self, OnScreen};
use crate::settings::{patiently, read_bounded, write_atomic, Log, Settings};
use crate::Parts;

/// The folder in the app's config folder, and the one in it for deleted companions.
const FOLDER: &str = "made";
const DELETED: &str = "deleted";
const TEMPORARY: &str = "saving.tmp";

/// The file format this app writes and reads.
const FORMAT: &str = "companion";
const VERSION: u64 = 1;

/// Bounds: a file's length in bytes, and how many files there may be.
pub const MAX_FILE: usize = 256 * 1024;
pub const MAX_COUNT: usize = 50;
/// How long a deleted companion is kept.
const KEEP_DELETED: Duration = Duration::from_secs(30 * 24 * 60 * 60);
/// How many damaged files of one id are kept aside. One more stays where it is.
const MAX_ASIDE: usize = 20;
/// The settings that belong to one companion: these and its id (`runtime/index.js`, `app/store.js`).
const OWN_SETTINGS: [&str; 2] = ["companion.", "desktop.clickOpens."];

// ---------- answers ----------

/// Why something was not done, for the page (`{ "code": "too-big", "message": "…" }`).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Code {
    /// Not the id of a made companion.
    BadId,
    /// The text is longer than MAX_FILE.
    TooBig,
    /// There are MAX_COUNT files already.
    TooMany,
    /// Not a JSON object with this format, a version and a design.
    NotACompanion,
    /// The text, or the file that is there, is from a newer version of the app.
    Newer,
    /// The disk said no.
    WriteFailed,
    /// The one code after which something has changed: who is on screen is as asked for, but that
    /// could not be saved (`made_restore`, where the companion is back too, and `panel::set_on_screen`).
    ListNotSaved,
    /// Nothing there to delete, or to bring back.
    NotFound,
    /// The save builds on a number that isn't the newest any more.
    Changed,
    /// Not asked by the settings window.
    NotAllowed,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Refused {
    pub code: Code,
    /// In plain words, for the log.
    pub message: String,
    /// What is so now, where that is known: always with `changed` and `list-not-saved`. The page takes it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub now: Option<Now>,
}

/// What a refusal says is so now.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(untagged)]
pub enum Now {
    Companion(Kept),
    Screen(OnScreen),
}

pub(crate) fn refused(code: Code, message: impl Into<String>) -> Refused {
    Refused { code, message: message.into(), now: None }
}

fn newer_there() -> Refused {
    refused(Code::Newer, "the file that is there is from a newer version of the app")
}

/// What is wrong with a file found at start.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Trouble {
    /// It can't be used and was kept aside.
    Damaged,
    /// A newer version wrote it.
    Newer,
    /// Longer than MAX_FILE, so not from this version.
    TooBig,
    /// More than MAX_COUNT files: this one was not read.
    TooMany,
    /// It could not be read this time.
    Unreadable,
}

/// A file found at start that is not among the companions. All but the damaged ones are left exactly
/// as they are. Without an id and a file (`{ "problem": "unreadable" }`) it is the whole folder that
/// could not be read.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Problem {
    #[serde(skip_serializing_if = "String::is_empty")]
    pub id: String,
    pub problem: Trouble,
    /// The file's name now.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub file: String,
}

/// A made companion as a page gets it when it starts. `rev`: the number of its last change.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Entry {
    pub id: String,
    pub rev: u64,
    pub text: String,
}

/// All of them, and the number of the last change of any.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Listing {
    pub rev: u64,
    pub files: Vec<Entry>,
}

/// What is kept for a companion since its last change, `rev`: its file's text, or none when it is gone.
/// `rev` is 0 when there never was one.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Kept {
    pub id: String,
    pub rev: u64,
    pub text: Option<String>,
}

/// The same after a save. The page sent the text, so it isn't sent back.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Saved {
    pub id: String,
    pub rev: u64,
}

/// What changed, for the pages.
#[derive(Debug, PartialEq, Eq)]
pub enum Change<'a> {
    /// Its file is in place. `text` is the whole of it, for the settings window. `shown` is what the
    /// overlays get, or none when its design is the same as before: they have nothing to hear.
    Saved { id: &'a str, rev: u64, text: &'a str, shown: Option<&'a str> },
    /// Its file is gone from the folder.
    Removed { id: &'a str, rev: u64 },
}

// ---------- an id, a text, a file ----------

/// Whether this is the id of a made companion: `my-` and 12 of `a-z0-9`. (No companion of the app's
/// own has such an id.)
pub fn is_id(id: &str) -> bool {
    id.strip_prefix("my-").is_some_and(|rest| rest.len() == 12 && rest.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit()))
}

/// An id that passed the test: the only thing a file's name is built from.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
struct Id(String);

impl Id {
    fn of(id: &str) -> Result<Id, Refused> {
        if is_id(id) {
            Ok(Id(id.to_string()))
        } else {
            Err(refused(Code::BadId, "not the id of a made companion"))
        }
    }

    /// From a file's name, if it is one of ours.
    fn of_file(name: &OsStr) -> Option<Id> {
        Id::of(name.to_str()?.strip_suffix(".json")?).ok()
    }

    fn file(&self) -> String {
        format!("{}.json", self.0)
    }

    /// The name of its damaged file: the first, the second, ...
    fn damaged_file(&self, n: usize) -> String {
        if n <= 1 {
            format!("{}.damaged.json", self.0)
        } else {
            format!("{}.damaged-{n}.json", self.0)
        }
    }
}

/// What a text is.
enum Content<'a> {
    /// A companion of this version, and its design exactly as it is written there.
    Good { design: &'a str },
    Newer,
    Damaged(String),
}

/// The one test for every text, from a page or from a file.
fn examine(text: &str) -> Content<'_> {
    #[derive(Deserialize)]
    struct Fields<'a> {
        format: Option<Value>,
        version: Option<Value>,
        #[serde(borrow)]
        design: Option<&'a RawValue>,
    }
    // (A JSON list would be taken as the fields in their order.)
    if !text.trim_start().starts_with('{') {
        return Content::Damaged("not a JSON object".into());
    }
    let fields: Fields = match serde_json::from_str(text) {
        Ok(fields) => fields,
        Err(e) => return Content::Damaged(format!("not JSON this app can read: {e}")),
    };
    if fields.format.as_ref().and_then(Value::as_str) != Some(FORMAT) {
        return Content::Damaged(format!("its format is not {FORMAT:?}"));
    }
    let version = fields.version.unwrap_or_default();
    if version.as_u64() != Some(VERSION) {
        // Whole numbers of any size: what a later version may look like otherwise is not known here.
        if version.as_f64().is_some_and(|v| v > VERSION as f64 && v.fract() == 0.0) {
            return Content::Newer;
        }
        return Content::Damaged("no version, or one that never was".into());
    }
    match fields.design.map(|design| design.get()) {
        Some(design) if design.starts_with('{') => Content::Good { design },
        _ => Content::Damaged("its design is not an object".into()),
    }
}

/// A made companion in memory.
#[derive(Clone, Debug, PartialEq, Eq)]
struct Companion {
    /// The file's text.
    text: String,
    /// What the overlays get of it: the same object with nothing but the design.
    shown: String,
}

fn shown(design: &str) -> String {
    format!(r#"{{"format":"{FORMAT}","version":{VERSION},"design":{design}}}"#)
}

/// What is at a companion's place in the folder.
enum Found {
    Nothing,
    Good(Companion),
    Newer,
    TooBig,
    Damaged(String),
    /// Something is there that can't be read: left alone. `for_now`: maybe a moment later, since
    /// another program may hold it.
    Unreadable { why: String, for_now: bool },
}

impl Found {
    fn may_pass(&self) -> bool {
        matches!(self, Found::Unreadable { for_now: true, .. })
    }
}

fn look(path: &Path) -> Found {
    let never = |why: &str| Found::Unreadable { why: why.into(), for_now: false };
    let not_now = |e: io::Error| Found::Unreadable { why: e.to_string(), for_now: true };
    match fs::metadata(path) {
        Ok(about) if !about.is_file() => return never("not a file"),
        Ok(about) if about.len() > MAX_FILE as u64 => return Found::TooBig,
        Ok(_) => {}
        Err(e) if e.kind() == io::ErrorKind::NotFound => return if is_free(path) { Found::Nothing } else { never("a link to nothing") },
        Err(e) => return not_now(e),
    }
    let text = match read_bounded(path, MAX_FILE as u64) {
        Ok(text) => text,
        Err(e) if e.kind() == io::ErrorKind::InvalidData => return Found::Damaged(format!("not text: {e}")),
        Err(e) => return not_now(e),
    };
    let shown = match examine(&text) {
        Content::Good { design } => shown(design),
        Content::Newer => return Found::Newer,
        Content::Damaged(why) => return Found::Damaged(why),
    };
    Found::Good(Companion { text, shown })
}

/// What is at the places of `ids`. Those that can't be read just now are tried again, all of them
/// together: the start waits no longer for many than for one.
fn look_at_all(dir: &Path, ids: &[Id]) -> Vec<Found> {
    let mut all: Vec<Option<Found>> = ids.iter().map(|_| None).collect();
    patiently(
        || {
            for (id, found) in ids.iter().zip(all.iter_mut()) {
                if found.as_ref().is_none_or(Found::may_pass) {
                    *found = Some(look(&dir.join(id.file())));
                }
            }
            all.iter().flatten().any(Found::may_pass)
        },
        |some_are_held| *some_are_held,
    );
    all.into_iter().flatten().collect()
}

/// The ids whose files are in `dir`, sorted. Empty when the folder isn't there.
fn ids_in(dir: &Path) -> io::Result<Vec<Id>> {
    let entries = match fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(e),
    };
    let mut ids: Vec<Id> = entries.flatten().filter_map(|entry| Id::of_file(&entry.file_name())).collect();
    ids.sort();
    Ok(ids)
}

/// Nothing at all has this name.
fn is_free(path: &Path) -> bool {
    fs::symlink_metadata(path).is_err_and(|e| e.kind() == io::ErrorKind::NotFound)
}

/// Moves a damaged file out of the way, never over one kept before; returns its new name, or none
/// when it stays where it is.
fn set_aside(dir: &Path, id: &Id) -> Option<String> {
    let name = (1..=MAX_ASIDE).map(|n| id.damaged_file(n)).find(|name| is_free(&dir.join(name)))?;
    fs::rename(dir.join(id.file()), dir.join(&name)).ok()?;
    Some(name)
}

/// Removes what was deleted from `dir` more than KEEP_DELETED before `now`. A file whose time can't
/// be read, or is still to come, stays. Returns the ids that are gone for good by this: not one that
/// was saved anew since.
fn clear_deleted(dir: &Path, now: SystemTime, log: &Log) -> Vec<String> {
    let mut gone = Vec::new();
    for id in ids_in(&dir.join(DELETED)).unwrap_or_default() {
        let path = dir.join(DELETED).join(id.file());
        let deleted = fs::metadata(&path).and_then(|about| about.modified());
        let age = deleted.ok().and_then(|at| now.duration_since(at).ok());
        if age.is_some_and(|age| age > KEEP_DELETED) {
            let error = fs::remove_file(&path).err().map(|e| e.to_string());
            log(json!({ "kind": "made", "event": "cleared", "id": id.0, "error": error }));
            if error.is_none() && is_free(&dir.join(id.file())) {
                gone.push(id.0);
            }
        }
    }
    gone
}

// ---------- the companions ----------

#[derive(Default)]
struct Files {
    companions: BTreeMap<String, Companion>,
    /// The number of the last change of anything, and of each companion's last one: also of those
    /// that are gone.
    rev: u64,
    revs: BTreeMap<String, u64>,
    problems: Vec<Problem>,
    /// Those deleted since the app started while they were on screen: their place in the saved list
    /// of who is (`cast::place`).
    places: BTreeMap<String, usize>,
}

impl Files {
    fn next_rev(&mut self) -> u64 {
        self.rev += 1;
        self.rev
    }

    /// `id` changed: the number of that.
    fn changed(&mut self, id: &str) -> u64 {
        let rev = self.next_rev();
        self.revs.insert(id.to_string(), rev);
        rev
    }

    fn rev_of(&self, id: &str) -> u64 {
        self.revs.get(id).copied().unwrap_or(0)
    }

    fn listing(&self, text: impl Fn(&Companion) -> &String) -> Listing {
        let files = self.companions.iter().map(|(id, c)| Entry { id: id.clone(), rev: self.rev_of(id), text: text(c).clone() }).collect();
        Listing { rev: self.rev, files }
    }
}

fn load(dir: &Path, log: &Log) -> Files {
    let mut files = Files::default();
    // (Once it couldn't be read, "nobody there" isn't believed at once either: the folder may just be coming back.)
    let mut barred = false;
    let not_yet = |ids: &io::Result<Vec<Id>>| {
        barred |= ids.is_err();
        ids.as_ref().map_or(true, |ids| barred && ids.is_empty())
    };
    let ids = match patiently(|| ids_in(dir), not_yet) {
        Ok(ids) => ids,
        Err(e) => {
            log(json!({ "kind": "made", "problem": "the folder can't be read", "error": e.to_string() }));
            files.problems.push(Problem { id: String::new(), problem: Trouble::Unreadable, file: String::new() });
            return files;
        }
    };
    let mut found = look_at_all(dir, &ids[..ids.len().min(MAX_COUNT)]).into_iter();
    for id in &ids {
        let (problem, file, why) = match found.next() {
            None => (Trouble::TooMany, id.file(), None),
            Some(Found::Good(companion)) => {
                files.companions.insert(id.0.clone(), companion);
                files.changed(&id.0);
                continue;
            }
            Some(Found::Nothing) => continue, // gone since the folder was read
            Some(Found::Newer) => (Trouble::Newer, id.file(), None),
            Some(Found::TooBig) => (Trouble::TooBig, id.file(), None),
            Some(Found::Damaged(why)) => (Trouble::Damaged, set_aside(dir, id).unwrap_or_else(|| id.file()), Some(why)),
            Some(Found::Unreadable { why, .. }) => (Trouble::Unreadable, id.file(), Some(why)),
        };
        log(json!({ "kind": "made", "problem": problem, "id": id.0, "file": file, "error": why }));
        files.problems.push(Problem { id: id.0.clone(), problem, file });
    }
    files
}

/// The made companions (`app.state::<Made>()`).
pub struct Made {
    dir: PathBuf,
    /// Held during a change, from its first look at the folder until the pages have heard of it.
    order: Mutex<()>,
    files: Mutex<Files>,
    /// Those whose deleted files were removed for good at this start.
    cleared: Vec<String>,
    log: Log,
}

impl Made {
    /// Reads the folder `made` in `config`, the app's config folder. It is made with the first save.
    pub fn open(config: &Path, log: Log) -> Made {
        let dir = config.join(FOLDER);
        let cleared = clear_deleted(&dir, SystemTime::now(), &log);
        let files = load(&dir, &log);
        log(json!({ "kind": "made", "event": "loaded", "companions": files.companions.len(), "problems": files.problems.len() }));
        Made { dir, order: Mutex::new(()), files: Mutex::new(files), cleared, log }
    }

    /// Takes the settings of those that are gone for good since this start out of the store: it holds
    /// a bounded number, and nobody will ask for these again.
    pub fn clear_settings(&self, settings: &Settings) {
        for id in &self.cleared {
            for of in OWN_SETTINGS {
                settings.remove(&format!("{of}{id}"));
            }
        }
    }

    fn files(&self) -> MutexGuard<'_, Files> {
        self.files.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// While this is held no made companion comes, changes or goes. Waits for a change under way.
    /// Never on the main thread, and never while an overlays' or settings window's lock is held.
    pub fn hold(&self) -> MutexGuard<'_, ()> {
        self.order.lock().unwrap_or_else(|e| e.into_inner())
    }

    pub fn has(&self, id: &str) -> bool {
        self.files().companions.contains_key(id)
    }

    pub fn ids(&self) -> Vec<String> {
        self.files().companions.keys().cloned().collect()
    }

    /// Every id there is: the app's own (`ours`, or none when their list can't be read) and the made
    /// ones.
    pub fn known(&self, ours: Option<&[String]>) -> Option<Vec<String>> {
        ours.map(|ours| ours.iter().cloned().chain(self.ids()).collect())
    }

    /// Each one's whole file, for the settings window.
    pub fn whole(&self) -> Listing {
        self.files().listing(|c| &c.text)
    }

    /// Each one's design and nothing else, for the overlays.
    pub fn shown(&self) -> Listing {
        self.files().listing(|c| &c.shown)
    }

    /// What is kept for `id` now.
    pub fn now(&self, id: &str) -> Kept {
        let files = self.files();
        Kept { id: id.to_string(), rev: files.rev_of(id), text: files.companions.get(id).map(|c| c.text.clone()) }
    }

    /// The number for a change of who is on screen. The caller holds `hold`, as for every change.
    pub fn next_rev(&self) -> u64 {
        self.files().next_rev()
    }

    /// The files at start that are not among the companions.
    pub fn problems(&self) -> Vec<Problem> {
        self.files().problems.clone()
    }

    /// Saves `text` as the companion `id`. `on` is the number of what it builds on: that of the
    /// companion's last change, 0 for one there never was. Ok once the file is in place and `tell` has
    /// been called with the change; on an error nothing has changed and `tell` isn't called.
    pub fn save(&self, id: &str, text: &str, on: u64, tell: impl FnOnce(Change<'_>)) -> Result<Saved, Refused> {
        let id = Id::of(id)?;
        if text.len() > MAX_FILE {
            return Err(refused(Code::TooBig, format!("{} bytes are more than {MAX_FILE}", text.len())));
        }
        let companion = match examine(text) {
            Content::Good { design } => Companion { text: text.to_string(), shown: shown(design) },
            Content::Newer => return Err(refused(Code::Newer, "the text is of a newer version than this app writes")),
            Content::Damaged(why) => return Err(refused(Code::NotACompanion, why)),
        };
        let _order = self.hold();
        self.put_in_place(&id, text, on).map_err(|e| self.as_it_is(&id, e))?;
        let rev = self.arrived(&id, companion, tell);
        Ok(Saved { id: id.0, rev })
    }

    /// Writes the companion's file, if it may be written.
    fn put_in_place(&self, id: &Id, text: &str, on: u64) -> Result<(), Refused> {
        let newest = self.files().rev_of(&id.0);
        if newest != on {
            return Err(refused(Code::Changed, format!("this builds on change {on}, and the newest is {newest}")));
        }
        // What is there now decides, not what was there at start: a newer app may have been here.
        match look(&self.dir.join(id.file())) {
            Found::Good(_) => {}
            Found::Nothing => self.room_for_one()?,
            Found::Newer | Found::TooBig => return Err(newer_there()),
            Found::Damaged(why) => self.keep_aside(id, &why)?,
            Found::Unreadable { why, .. } => return Err(self.failed(id, &why)),
        }
        self.write(&self.dir, id, text)
    }

    /// Writes the file of `id` in `dir`, the folder or the one for deleted companions.
    fn write(&self, dir: &Path, id: &Id, text: &str) -> Result<(), Refused> {
        write_atomic(dir, TEMPORARY, &id.file(), text).map_err(|e| {
            let _ = fs::remove_file(dir.join(TEMPORARY)); // half of it, on a full disk
            self.failed(id, &e.to_string())
        })
    }

    /// The damaged file that is at the companion's place goes out of the way.
    fn keep_aside(&self, id: &Id, why: &str) -> Result<(), Refused> {
        let file = set_aside(&self.dir, id);
        (self.log)(json!({ "kind": "made", "problem": Trouble::Damaged, "id": id.0, "file": file, "error": why }));
        match file {
            Some(_) => Ok(()),
            None => Err(refused(Code::WriteFailed, "the damaged file that is there can't be kept aside")),
        }
    }

    /// Moves the companion's file to `made/deleted/`, over an older one of the same id there. If that
    /// file was damaged or taken away since it was loaded, what is in memory goes there. Ok once that is
    /// done and `tell` has been called (also for one that wasn't loaded); on an error the companion is
    /// still there.
    pub fn delete(&self, id: &str, tell: impl FnOnce(Change<'_>)) -> Result<Kept, Refused> {
        let id = Id::of(id)?;
        let _order = self.hold();
        self.take_away(&id).map_err(|e| self.as_it_is(&id, e))?;
        let rev = {
            let mut files = self.files();
            files.problems.retain(|p| p.id != id.0 || p.file != id.file());
            files.companions.remove(&id.0);
            files.changed(&id.0)
        };
        (self.log)(json!({ "kind": "made", "event": "deleted", "id": id.0, "rev": rev }));
        tell(Change::Removed { id: &id.0, rev });
        Ok(Kept { id: id.0, rev, text: None })
    }

    fn take_away(&self, id: &Id) -> Result<(), Refused> {
        let loaded = self.files().companions.get(&id.0).map(|c| c.text.clone());
        let deleted = self.dir.join(DELETED);
        match (look(&self.dir.join(id.file())), loaded) {
            (Found::Damaged(why), Some(text)) => {
                self.write(&deleted, id, &text)?;
                self.keep_aside(id, &why)
            }
            // Somebody took the file away already: then it goes here too.
            (Found::Nothing, Some(text)) => self.write(&deleted, id, &text),
            (Found::Nothing, None) => Err(refused(Code::NotFound, "there is no such companion")),
            (Found::Good(_) | Found::Damaged(_), _) => self.move_to_deleted(id).map_err(|e| self.failed(id, &e.to_string())),
            (Found::Newer | Found::TooBig, _) => Err(newer_there()),
            (Found::Unreadable { why, .. }, _) => Err(self.failed(id, &why)),
        }
    }

    /// Brings a deleted companion back. Ok once its file is in place and `tell` has been called with it
    /// as saved; on an error nothing has changed.
    pub fn restore(&self, id: &str, tell: impl FnOnce(Change<'_>)) -> Result<Kept, Refused> {
        let id = Id::of(id)?;
        let _order = self.hold();
        let companion = self.bring_back(&id).map_err(|e| self.as_it_is(&id, e))?;
        let text = companion.text.clone();
        let rev = self.arrived(&id, companion, tell);
        Ok(Kept { id: id.0, rev, text: Some(text) })
    }

    fn bring_back(&self, id: &Id) -> Result<Companion, Refused> {
        let (from, to) = (self.dir.join(DELETED).join(id.file()), self.dir.join(id.file()));
        if !is_free(&to) {
            return Err(refused(Code::NotFound, "it is there, so nothing was brought back"));
        }
        let companion = match look(&from) {
            Found::Good(companion) => companion,
            Found::Nothing => return Err(refused(Code::NotFound, "no deleted companion has this id")),
            Found::Newer | Found::TooBig => return Err(newer_there()),
            Found::Damaged(why) => return Err(refused(Code::NotACompanion, why)),
            Found::Unreadable { why, .. } => return Err(self.failed(id, &why)),
        };
        self.room_for_one()?;
        fs::rename(&from, &to).map_err(|e| self.failed(id, &e.to_string()))?;
        Ok(companion)
    }

    /// A refusal with what is kept for `id`, which hasn't changed. Not when a newer version's file is
    /// there: what that says isn't known here.
    fn as_it_is(&self, id: &Id, refused: Refused) -> Refused {
        if refused.code == Code::Newer {
            return refused;
        }
        Refused { now: Some(Now::Companion(self.now(&id.0))), ..refused }
    }

    /// Whether one more file may come: every file of ours in the folder counts, also those that
    /// weren't loaded, so all of them are read at the next start.
    fn room_for_one(&self) -> Result<(), Refused> {
        match ids_in(&self.dir) {
            Ok(ids) if ids.len() >= MAX_COUNT => Err(refused(Code::TooMany, format!("there are {} already", ids.len()))),
            Ok(_) => Ok(()),
            Err(e) => Err(refused(Code::WriteFailed, e.to_string())),
        }
    }

    fn move_to_deleted(&self, id: &Id) -> io::Result<()> {
        let from = self.dir.join(id.file());
        // Its 30 days count from now, not from when it was last saved.
        fs::File::options().write(true).open(&from)?.set_modified(SystemTime::now())?;
        let deleted = self.dir.join(DELETED);
        fs::create_dir_all(&deleted)?;
        fs::rename(&from, deleted.join(id.file()))
    }

    /// Its file is in place: it is kept in memory and the pages hear of it. The number of this change.
    fn arrived(&self, id: &Id, companion: Companion, tell: impl FnOnce(Change<'_>)) -> u64 {
        let (rev, before) = {
            let mut files = self.files();
            (files.changed(&id.0), files.companions.insert(id.0.clone(), companion.clone()))
        };
        let same_design = before.is_some_and(|b| b.shown == companion.shown);
        (self.log)(json!({ "kind": "made", "event": "saved", "id": id.0, "rev": rev, "bytes": companion.text.len(), "same_design": same_design }));
        tell(Change::Saved { id: &id.0, rev, text: &companion.text, shown: (!same_design).then_some(companion.shown.as_str()) });
        rev
    }

    fn failed(&self, id: &Id, why: &str) -> Refused {
        (self.log)(json!({ "kind": "made", "problem": "not done", "id": id.0, "error": why }));
        refused(Code::WriteFailed, why)
    }
}

// ---------- the settings window's commands ----------

/// Tells every page of a change, still under `Made::hold`. A companion that goes leaves the screen
/// and the saved list of who is on it first, so no page has to show one it no longer knows.
fn announce(parts: &Parts<'_>, change: Change<'_>) {
    match change {
        Change::Saved { id, rev, text, shown } => {
            if let Some(shown) = shown {
                parts.overlays.made_saved(id, rev, shown);
            }
            parts.panel.made_saved(id, rev, text);
        }
        Change::Removed { id, rev } => {
            let place = panel::place_on_screen(parts, id);
            {
                let mut files = parts.made.files();
                match place {
                    Some(place) => files.places.insert(id.to_string(), place),
                    None => files.places.remove(id),
                };
            }
            // Its file is gone whatever comes of this. If the list can't be saved now, the settings
            // log it and try again, and an id that is gone is skipped at the next start.
            let _ = panel::put_on_screen(parts, id, false, None);
            parts.overlays.made_removed(id, rev);
            parts.panel.made_removed(id, rev);
        }
    }
}

/// Saves a companion and tells the pages (`made_save`).
pub(crate) fn save(parts: &Parts<'_>, id: &str, text: &str, on: u64) -> Result<Saved, Refused> {
    parts.made.save(id, text, on, |change| announce(parts, change))
}

/// Deletes one, takes it off the screen and tells the pages (`made_delete`).
pub(crate) fn delete(parts: &Parts<'_>, id: &str) -> Result<Kept, Refused> {
    parts.made.delete(id, |change| announce(parts, change))
}

/// Brings one back, on screen too if it was there, and tells the pages (`made_restore`).
pub(crate) fn restore(parts: &Parts<'_>, id: &str) -> Result<Kept, Refused> {
    let mut not_listed = None;
    let kept = parts.made.restore(id, |change| {
        announce(parts, change);
        let place = parts.made.files().places.remove(id);
        if let Some(place) = place {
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

/// The app, if the settings window asks.
pub(crate) fn asked_by_settings(window: &WebviewWindow) -> Result<AppHandle, Refused> {
    panel::check(window).map_err(|e| refused(Code::NotAllowed, e))?;
    Ok(window.app_handle().clone())
}

/// Off the threads the pages' commands share: this waits for the disk.
pub(crate) async fn on_disk<T: Send + 'static>(
    app: AppHandle,
    work: impl FnOnce(&Parts<'_>) -> Result<T, Refused> + Send + 'static,
) -> Result<T, Refused> {
    match tauri::async_runtime::spawn_blocking(move || work(&Parts::of(&app))).await {
        Ok(done) => done,
        Err(e) => Err(refused(Code::WriteFailed, e.to_string())),
    }
}

/// Saves a made companion (`Made::save`): `on` is the number of what the page has for it.
#[tauri::command]
pub async fn made_save(window: WebviewWindow, id: String, text: String, on: u64) -> Result<Saved, Refused> {
    on_disk(asked_by_settings(&window)?, move |parts| save(parts, &id, &text, on)).await
}

/// Deletes a made companion (`Made::delete`), and takes it off the screen if it is there.
#[tauri::command]
pub async fn made_delete(window: WebviewWindow, id: String) -> Result<Kept, Refused> {
    on_disk(asked_by_settings(&window)?, move |parts| delete(parts, &id)).await
}

/// Brings back a deleted one (`Made::restore`). It is on screen again if it was when it was deleted,
/// as long as the app hasn't been started again since. The code `list-not-saved` means that it is
/// back and on screen, but may not be on screen at the next start; the settings try again.
#[tauri::command]
pub async fn made_restore(window: WebviewWindow, id: String) -> Result<Kept, Refused> {
    on_disk(asked_by_settings(&window)?, move |parts| restore(parts, &id)).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cast::SAVED_KEY;
    use crate::overlay::Overlays;
    use crate::panel::Panel;
    use crate::settings::testing::Locked;
    use crate::settings::Timing;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::Arc;

    const A: &str = "my-aaaaaaaaaaaa";
    const B: &str = "my-b0b0b0b0b0b0";
    const GONE: &str = "my-000000000000";
    const DAY: Duration = Duration::from_secs(24 * 60 * 60);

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
        /// The settings in the same folder. Nothing is saved but by `flush`.
        fn settings(&self) -> Settings {
            let never = Duration::from_secs(3600);
            Settings::open(&self.0, Timing { quiet: never, at_most: never, retry: never }, Arc::new(|_| {})).settings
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

    /// A companion's text of exactly `bytes`.
    fn text_of(bytes: usize) -> String {
        let empty = text("{}", "").len();
        text("{}", &"x".repeat(bytes - empty))
    }

    fn file(id: &str) -> String {
        format!("{id}.json")
    }

    /// Saves on top of what is there, without listening.
    fn save(made: &Made, id: &str, text: &str) -> Result<(), Code> {
        made.save(id, text, made.now(id).rev, |_| {}).map(|_| ()).map_err(|e| e.code)
    }
    fn delete(made: &Made, id: &str) -> Result<(), Code> {
        made.delete(id, |_| {}).map(|_| ()).map_err(|e| e.code)
    }
    fn restore(made: &Made, id: &str) -> Result<(), Code> {
        made.restore(id, |_| {}).map(|_| ()).map_err(|e| e.code)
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
        assert!(!config.at(TEMPORARY).exists());
        for made in [made, config.open()] {
            assert!(made.has(A) && !made.has(B));
            assert_eq!(made.whole(), Listing { rev: 1, files: vec![entry(A, 1, &whole)] });
            // The overlays get the design to the letter, and nothing else.
            let shown = r#"{"format":"companion","version":1,"design":{ "name": "Ü", "z": 1.10, "a": [1e2] }}"#;
            assert_eq!(made.shown(), Listing { rev: 1, files: vec![entry(A, 1, shown)] });
        }
    }

    #[test]
    fn a_text_has_to_be_a_companion_of_this_version() {
        let config = Config::new("texts");
        let made = config.open();
        let not = [
            "", "nonsense", "{", "null", "[]", "3",
            r#"["companion", 1, {}]"#,
            r#"{ "version": 1, "design": {} }"#,
            r#"{ "format": "other", "version": 1, "design": {} }"#,
            r#"{ "format": 1, "version": 1, "design": {} }"#,
            r#"{ "format": "companion", "design": {} }"#,
            r#"{ "format": "companion", "version": "1", "design": {} }"#,
            r#"{ "format": "companion", "version": 0, "design": {} }"#,
            r#"{ "format": "companion", "version": -1, "design": {} }"#,
            r#"{ "format": "companion", "version": 1.5, "design": {} }"#,
            r#"{ "format": "companion", "version": 1 }"#,
            r#"{ "format": "companion", "version": 1, "design": null }"#,
            r#"{ "format": "companion", "version": 1, "design": [] }"#,
            r#"{ "format": "companion", "version": 1, "design": "{}" }"#,
            r#"{ "format": "companion", "version": 1, "design": {}, "design": {} }"#,
            r#"{ "format": "companion", "version": 1, "design": {} } more"#,
        ];
        for text in not {
            assert_eq!(save(&made, A, text), Err(Code::NotACompanion), "{text}");
        }
        for text in [
            r#"{ "format": "companion", "version": 2, "design": {} }"#,
            r#"{ "format": "companion", "version": 2 }"#,
            r#"{ "format": "companion", "version": 99999999999999999999999, "design": [] }"#,
        ] {
            assert_eq!(save(&made, A, text), Err(Code::Newer), "{text}");
        }
        assert!(made.ids().is_empty() && !config.at("").exists());
        // Deep nesting is no danger here: nothing walks into a design.
        let deep = format!("{{\"a\":{}{}}}", "[".repeat(50_000), "]".repeat(50_000));
        assert_eq!(save(&made, A, &text(&deep, "")), Ok(()));
        assert!(config.open().has(A));
    }

    #[test]
    fn a_text_may_have_256_kib_and_not_a_byte_more() {
        let config = Config::new("size");
        let made = config.open();
        assert_eq!(text_of(MAX_FILE).len(), 256 * 1024);
        assert_eq!(save(&made, A, &text_of(MAX_FILE)), Ok(()));
        assert_eq!(save(&made, B, &text_of(MAX_FILE + 1)), Err(Code::TooBig));
        assert_eq!(save(&made, A, &text_of(MAX_FILE + 1)), Err(Code::TooBig));
        assert_eq!(config.read(&file(A)), Some(text_of(MAX_FILE)), "the file that is there stays");
        assert!(!config.at(&file(B)).exists());

        // The same for a file: a bigger one can't be from this version, so it stays as it is.
        config.write(&file(B), &text_of(MAX_FILE + 1));
        let made = config.open();
        assert_eq!(made.ids(), [A]);
        assert_eq!(made.problems(), [Problem { id: B.into(), problem: Trouble::TooBig, file: file(B) }]);
        assert_eq!(save(&made, B, &text("{}", "")), Err(Code::Newer));
        assert_eq!(delete(&made, B), Err(Code::Newer));
        assert_eq!(config.read(&file(B)), Some(text_of(MAX_FILE + 1)));
    }

    #[test]
    fn there_may_be_fifty_and_not_one_more() {
        let config = Config::new("count");
        let made = config.open();
        let id = |n: usize| format!("my-{n:012}");
        for n in 0..MAX_COUNT {
            assert_eq!(save(&made, &id(n), &text("{}", "")), Ok(()));
        }
        assert_eq!(save(&made, &id(50), &text("{}", "")), Err(Code::TooMany));
        assert!(!config.at(&file(&id(50))).exists());
        assert_eq!(save(&made, &id(7), &text(r#"{"a":1}"#, "")), Ok(()), "one that is there may change");
        // A deleted one makes room, and can't come back once another took it.
        assert_eq!(delete(&made, &id(7)), Ok(()));
        assert_eq!(save(&made, &id(50), &text("{}", "")), Ok(()));
        assert_eq!(restore(&made, &id(7)), Err(Code::TooMany));
        assert!(config.at(DELETED).join(file(&id(7))).exists(), "and stays among the deleted");

        // A 51st file somebody put there isn't read, and is left alone.
        config.write(&file(&id(60)), &text("{}", ""));
        let made = config.open();
        assert_eq!(made.ids().len(), MAX_COUNT);
        assert_eq!(made.problems(), [Problem { id: id(60), problem: Trouble::TooMany, file: file(&id(60)) }]);
        assert!(config.at(&file(&id(60))).exists());
        assert_eq!(delete(&made, &id(60)), Ok(()), "it can be deleted");
        assert!(made.problems().is_empty());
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
        assert_eq!(made.problems(), [Problem { id: A.into(), problem: Trouble::Damaged, file: second.clone() }]);
        assert_eq!(config.read(&aside).as_deref(), Some("{ half a fi"));
        assert_eq!(fs::read(config.at(&second)).unwrap(), [0x7b, 0xff, 0xfe, 0x7d]);
        // Neither is one of ours from then on.
        assert!(config.open().problems().is_empty());

        // Damaged while the app runs: a save keeps it aside too, then takes its place.
        assert_eq!(save(&made, A, &text("{}", "1")), Ok(()));
        config.write(&file(A), "[]");
        assert_eq!(save(&made, A, &text("{}", "2")), Ok(()));
        assert_eq!(config.read(&format!("{A}.damaged-3.json")).as_deref(), Some("[]"));
        assert_eq!(config.read(&file(A)), Some(text("{}", "2")));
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
        assert_eq!(made.delete(B, |_| {}).unwrap_err().now, None);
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
        made.delete(B, heard(&mut lines)).unwrap_err();
        made.delete(A, heard(&mut lines)).unwrap();
        // Back again: the overlays forgot it, so they get it anew.
        made.restore(A, heard(&mut lines)).unwrap();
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
        made.delete(B, |change| {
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
        let answer = made.delete(A, |_| {}).unwrap();
        assert_eq!(json!(answer), json!({ "id": A, "rev": 4, "text": null }));
        for on in [0, 3] {
            let refused = made.save(A, &third, on, |_| panic!("nothing was saved")).unwrap_err();
            assert_eq!((refused.code, refused.now), (Code::Changed, Some(Now::Companion(kept(A, 4, None)))));
        }
        assert!(!config.at(&file(A)).exists());
        assert_eq!(made.restore(A, |_| {}).unwrap(), kept(A, 5, Some(&second)));
        made.delete(A, |_| {}).unwrap();
        assert_eq!(made.save(A, &third, 6, |_| {}).unwrap().rev, 7);

        // Who is on screen counts with them.
        assert_eq!(made.next_rev(), 8);
        assert_eq!(made.save(GONE, &third, 0, |_| {}).unwrap().rev, 9);
        assert_eq!(made.shown().rev, 9);
        // One nobody ever had, and refusals that change nothing: what is kept comes along.
        let refused = made.delete("my-ffffffffffff", |_| {}).unwrap_err();
        assert_eq!((refused.code, refused.now), (Code::NotFound, Some(Now::Companion(kept("my-ffffffffffff", 0, None)))));
        let refused = made.restore(A, |_| {}).unwrap_err();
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
        let deleted = format!("{DELETED}/{}", file(A));
        assert_eq!(delete(&made, A), Ok(()));
        assert!(!made.has(A) && !config.at(&file(A)).exists());
        assert_eq!(config.read(&deleted), Some(first.clone()));
        assert_eq!(delete(&made, A), Err(Code::NotFound));

        assert_eq!(restore(&made, A), Ok(()));
        assert!(made.has(A) && !config.at(&deleted).exists());
        assert_eq!(config.read(&file(A)), Some(first.clone()));
        assert_eq!(restore(&made, A), Err(Code::NotFound), "it is there");

        assert_eq!(delete(&made, A), Ok(()));
        assert_eq!(config.read(&deleted), Some(first));
        // Saved anew under the same id: that one stays, and deleted it takes the older one's place.
        let second = text("{}", "2");
        save(&made, A, &second).unwrap();
        assert_eq!(restore(&made, A), Err(Code::NotFound));
        assert_eq!(config.read(&file(A)), Some(second.clone()));
        assert_eq!(delete(&made, A), Ok(()));
        assert_eq!(config.read(&deleted), Some(second));
        assert_eq!(restore(&made, GONE), Err(Code::NotFound));
    }

    #[test]
    fn what_is_deleted_comes_back_also_when_its_file_was_damaged_or_taken_away_meanwhile() {
        let config = Config::new("delete-from-memory");
        let made = config.open();
        let deleted = format!("{DELETED}/{}", file(A));
        let aside = Id::of(A).unwrap().damaged_file(1);
        // The third time an older one that was deleted before is there too: it never comes in its place.
        for (n, damage) in [None, Some("{ half of it"), None, Some("")].into_iter().enumerate() {
            let whole = text("{}", &n.to_string());
            save(&made, A, &whole).unwrap();
            if n == 2 {
                config.write(&deleted, &text("{}", "older"));
                config.set_age(&deleted, 29 * DAY);
            }
            match damage {
                Some(damage) => config.write(&file(A), damage),
                None => fs::remove_file(config.at(&file(A))).unwrap(),
            }
            assert_eq!(delete(&made, A), Ok(()));
            assert!(!made.has(A) && is_free(&config.at(&file(A))) && is_free(&config.at(&format!("{DELETED}/{TEMPORARY}"))));
            assert_eq!(config.read(&deleted), Some(whole.clone()));
            assert!(fs::metadata(config.at(&deleted)).unwrap().modified().unwrap() > SystemTime::now() - DAY, "its days count from now");
            if let Some(damage) = damage {
                assert_eq!(config.read(&aside).as_deref(), Some(damage), "the damaged file is kept too");
                fs::remove_file(config.at(&aside)).unwrap();
            }
            assert_eq!(restore(&made, A), Ok(()));
            assert_eq!((config.read(&file(A)), made.now(A).text), (Some(whole.clone()), Some(whole)));
            assert!(is_free(&config.at(&deleted)));
        }

        // What can't be brought back isn't deleted.
        fs::remove_file(config.at(&file(A))).unwrap();
        fs::remove_dir(config.at(DELETED)).unwrap();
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
        config.set_age(&recent, 29 * DAY);
        let made = config.open();
        assert!(!config.at(&old).exists());
        assert!(config.at(&recent).exists());
        assert_eq!(restore(&made, A), Ok(()));
        assert_eq!(restore(&made, GONE), Err(Code::NotFound));
    }

    #[test]
    fn the_settings_of_a_companion_go_with_its_deleted_file() {
        let config = Config::new("clear-settings");
        let own = |id: &str| [format!("companion.{id}"), format!("desktop.clickOpens.{id}")];
        let settings = config.settings();
        for id in [A, B, GONE, "bit"] {
            for key in own(id) {
                settings.set(&key, "true").unwrap();
            }
        }
        settings.set("activity", "calm").unwrap();
        settings.flush().unwrap();
        // GONE was deleted long ago, and so was A, but A was saved anew since. B went lately.
        for (id, days) in [(GONE, 31), (A, 31), (B, 29)] {
            let deleted = format!("{DELETED}/{}", file(id));
            config.write(&deleted, &text("{}", ""));
            config.set_age(&deleted, days * DAY);
        }
        config.write(&file(A), &text("{}", ""));

        let settings = config.settings();
        config.open().clear_settings(&settings);
        settings.flush().unwrap();
        for settings in [settings, config.settings()] {
            for key in own(GONE) {
                assert_eq!(settings.get(&key), None, "{key}");
            }
            for key in [A, B, "bit"].into_iter().flat_map(own) {
                assert_eq!(settings.get(&key).as_deref(), Some("true"), "{key}");
            }
            assert_eq!(settings.values().len(), 7);
        }
        // Nothing is cleared twice.
        let settings = config.settings();
        config.open().clear_settings(&settings);
        assert_eq!(settings.values().len(), 7);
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
        super::delete(&parts, A).unwrap();
        assert_eq!(settings.get(SAVED_KEY).as_deref(), Some(r#"["bit"]"#));

        // The settings can't be written: something is where their temporary file goes.
        let in_the_way = config.0.join("settings.json.tmp");
        fs::create_dir(&in_the_way).unwrap();
        let refused = super::restore(&parts, A).unwrap_err();
        assert_eq!(refused.code, Code::ListNotSaved);
        assert!(refused.message.contains("is back and on screen, but who is on screen could not be saved"), "{}", refused.message);
        assert_eq!(refused.now, Some(Now::Companion(kept(A, made.now(A).rev, Some(&text("{}", ""))))), "with what is kept now");
        assert!(made.has(A) && config.at(&file(A)).exists());
        assert_eq!(overlays.cast(), ["bit", A]);
        // The same for one that is only taken off: who is on screen now comes with the refusal.
        let refused = panel::put_on_screen(&parts, "bit", false, None).unwrap_err();
        assert_eq!(refused.code, Code::ListNotSaved);
        assert_eq!(json!(refused)["now"], json!({ "rev": made.whole().rev, "companions": [A] }));
        let refused = panel::put_on_screen(&parts, "bit", true, None).unwrap_err();
        assert_eq!(json!(refused)["now"], json!({ "rev": made.whole().rev, "companions": [A, "bit"] }));
        // One that wasn't on screen has nothing to save there.
        super::delete(&parts, B).unwrap();
        super::restore(&parts, B).unwrap();

        // And the list is right as soon as it can be saved.
        fs::remove_dir(&in_the_way).unwrap();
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

        // The same, but only for a moment.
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
        assert_eq!((made.ids(), made.problems()), (vec![A.to_string()], Vec::new()));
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
        fs::create_dir(config.at(TEMPORARY)).unwrap();
        let refused = made.save(A, &text("{}", "2"), 1, |_| panic!("nothing was saved")).unwrap_err();
        assert_eq!((refused.code, refused.now), (Code::WriteFailed, Some(Now::Companion(kept(A, 1, Some(&text("{}", "1")))))));
        assert_eq!(config.read(&file(A)), Some(text("{}", "1")));
        assert_eq!(made.whole(), Listing { rev: 1, files: vec![entry(A, 1, &text("{}", "1"))] });
        fs::remove_dir(config.at(TEMPORARY)).unwrap();
        assert_eq!(save(&made, A, &text("{}", "2")), Ok(()), "and works once it can");

        // No place for deleted ones: it isn't deleted.
        fs::write(config.at(DELETED), "in the way").unwrap();
        assert_eq!(made.delete(A, |_| panic!("nothing was deleted")).unwrap_err().code, Code::WriteFailed);
        assert!(made.has(A) && config.at(&file(A)).exists());
    }

    #[test]
    fn who_is_on_screen_is_restored_with_the_made_ones() {
        let config = Config::new("cast");
        config.write(&file(A), &text("{}", ""));
        let made = config.open();
        let ours = ["bit".to_string(), "duck".to_string()];
        let known = made.known(Some(&ours));
        assert_eq!(known.as_deref(), Some(["bit".to_string(), "duck".to_string(), A.to_string()].as_slice()));
        let saved = crate::cast::saved(&[A.to_string(), GONE.to_string(), "bit".to_string()]);
        assert_eq!(crate::cast::restore(Some(&saved), known.as_deref()), [A, "bit"]);
        assert_eq!(made.known(None), None, "without the list of ours nothing is filtered, as before");
    }

    #[test]
    fn answers_and_problems_reach_the_page_as_words() {
        let codes = [Code::BadId, Code::TooBig, Code::TooMany, Code::NotACompanion, Code::Newer, Code::WriteFailed, Code::ListNotSaved, Code::NotFound, Code::Changed, Code::NotAllowed];
        let words = ["bad-id", "too-big", "too-many", "not-a-companion", "newer", "write-failed", "list-not-saved", "not-found", "changed", "not-allowed"];
        assert_eq!(json!(codes), json!(words));
        assert_eq!(json!(refused(Code::TooBig, "why")), json!({ "code": "too-big", "message": "why" }));
        let problem = Problem { id: A.into(), problem: Trouble::TooMany, file: file(A) };
        assert_eq!(json!(problem), json!({ "id": A, "problem": "too-many", "file": file(A) }));
    }
}

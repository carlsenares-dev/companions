//! Files a person's work is kept in: a folder with one for each id, `<id>.json`. Whose they are is said by a `Kind`:
//! the companions somebody made (`made.rs`) and the drawings somebody still works on (`drafts.rs`) each have a
//! `Store`, with a folder, numbers and an order of changes of its own. Nothing in one waits for the other.
//!
//! - Only this module reads and writes there. A page names a file by its id (`my-` and 12 of `a-z0-9`), and a
//!   file's name is built from nothing but an id that passed that test (`Id`).
//! - A file is written whole into a temporary file that then replaces it. `save` answers once it is in
//!   place, or says why it isn't (`Refused`).
//! - A damaged file is kept aside as `<id>.damaged.json` and the rest goes on. One this version
//!   can't read because a newer one wrote it stays exactly as it is: not loaded, never written over,
//!   never deleted. That is about the folder itself: in `deleted/`, below, a newer version's file can be replaced
//!   by the next one deleted with its id, and goes after 30 days like any other. Files with other names are none
//!   of ours.
//! - One of this version that wasn't loaded at the start (the folder couldn't be listed then, or there were too many
//!   files) isn't written over either: the first save with its id finds it, and the page gets it instead.
//! - A deleted one goes to the folder `deleted/` in it, from where `restore` brings it back. If its file was damaged
//!   or taken away while the app ran, the text in memory goes there: what is deleted can always be brought back. At
//!   start, those that were deleted more than 30 days ago are removed.
//! - Nothing here panics: a panic would end the whole app.
//!
//! Every change in a store has a number, `rev`, higher than that of every change before it, for all its files
//! together: one that is saved, deleted or brought back. The numbers count from the start of the app; the files
//! that are there get the first ones. Each event, each answer and the list a page starts with carry it, and a page
//! takes only what has a higher number than what it has. So it doesn't matter in which order an answer and an event
//! reach it: a long text's event comes well after its short answer. `save` names the number it builds on, and is
//! refused with `changed` if that isn't the newest.
//!
//! Changes come one at a time, and the pages are told of each before the next one starts (`tell`). Who holds
//! `Store::hold` keeps them from coming. The list in memory is locked last and only for a moment.

use std::collections::BTreeMap;
use std::ffi::OsStr;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, SystemTime};

use serde::Serialize;
use serde_json::{json, Value};

use crate::panel::OnScreen;
use crate::settings::{patiently, read_bounded, write_atomic, Log};

/// The folder in a store's own for what was deleted, and the file each save is written to first.
pub(crate) const DELETED: &str = "deleted";
pub(crate) const TEMPORARY: &str = "saving.tmp";

/// Bounds of each store: a file's length in bytes, and how many files there may be.
pub const MAX_FILE: usize = 256 * 1024;
pub const MAX_COUNT: usize = 50;
/// How long a deleted file is kept.
const KEEP_DELETED: Duration = Duration::from_secs(30 * 24 * 60 * 60);
/// How many damaged files of one id are kept aside. One more stays where it is.
const MAX_ASIDE: usize = 20;

/// What a store keeps.
#[derive(Clone, Copy)]
pub(crate) struct Kind {
    /// The `kind` of its lines in the log.
    pub name: &'static str,
    /// The one test for every text, from a page or from a file.
    pub examine: fn(&str) -> Content,
    /// Why a text that isn't one of these is refused.
    pub wrong: Code,
}

/// What a text is.
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum Content {
    /// One of these, of this version.
    Good,
    Newer,
    Damaged(String),
}

/// What a file's `version` says about it, when `ours` is the one this app writes.
pub(crate) fn by_version(version: &Value, ours: u64) -> Content {
    if version.as_u64() == Some(ours) {
        return Content::Good;
    }
    // Whole numbers of any size: what a later version may look like otherwise is not known here.
    if version.as_f64().is_some_and(|v| v > ours as f64 && v.fract() == 0.0) {
        return Content::Newer;
    }
    Content::Damaged("no version, or one that never was".into())
}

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
    /// The same for a draft: not a JSON object with its format, a version and a source.
    NotADraft,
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

/// What a refusal says is so now: what is kept for the companion (or the draft), or who is on screen.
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

/// A file found at start that is not among those in use. All but the damaged ones are left exactly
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

/// A file as a page gets it when it starts. `rev`: the number of its last change.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Entry {
    pub id: String,
    pub rev: u64,
    pub text: String,
}

/// All of them, and the number of the last change of any.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize)]
pub struct Listing {
    pub rev: u64,
    pub files: Vec<Entry>,
}

/// What is kept for an id since its last change, `rev`: its file's text, or none when it is gone.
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

/// What changed, for whoever tells the pages.
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum Change<'a> {
    /// Its file is in place. `text` is the whole of it, and `before` what was there until now, if something was.
    Saved { id: &'a str, rev: u64, text: &'a str, before: Option<&'a str> },
    /// Its file is gone from the folder.
    Removed { id: &'a str, rev: u64 },
}

// ---------- an id, a file ----------

/// Whether this is the id of a made companion: `my-` and 12 of `a-z0-9`. (No companion of the app's
/// own has such an id.)
pub fn is_id(id: &str) -> bool {
    id.strip_prefix("my-").is_some_and(|rest| rest.len() == 12 && rest.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit()))
}

/// An id that passed the test: the only thing a file's name is built from.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub(crate) struct Id(String);

impl Id {
    pub fn of(id: &str) -> Result<Id, Refused> {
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
    pub fn damaged_file(&self, n: usize) -> String {
        if n <= 1 {
            format!("{}.damaged.json", self.0)
        } else {
            format!("{}.damaged-{n}.json", self.0)
        }
    }
}

/// What is at an id's place in the folder.
enum Found {
    Nothing,
    Good(String),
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

fn look(path: &Path, examine: fn(&str) -> Content) -> Found {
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
    match examine(&text) {
        Content::Good => Found::Good(text),
        Content::Newer => Found::Newer,
        Content::Damaged(why) => Found::Damaged(why),
    }
}

/// What is at the places of `ids`. Those that can't be read just now are tried again, all of them
/// together: the start waits no longer for many than for one.
fn look_at_all(dir: &Path, ids: &[Id], examine: fn(&str) -> Content) -> Vec<Found> {
    let mut all: Vec<Option<Found>> = ids.iter().map(|_| None).collect();
    patiently(
        || {
            for (id, found) in ids.iter().zip(all.iter_mut()) {
                if found.as_ref().is_none_or(Found::may_pass) {
                    *found = Some(look(&dir.join(id.file()), examine));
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
pub(crate) fn is_free(path: &Path) -> bool {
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
fn clear_deleted(dir: &Path, now: SystemTime, kind: Kind, log: &Log) -> Vec<String> {
    let mut gone = Vec::new();
    for id in ids_in(&dir.join(DELETED)).unwrap_or_default() {
        let path = dir.join(DELETED).join(id.file());
        let deleted = fs::metadata(&path).and_then(|about| about.modified());
        let age = deleted.ok().and_then(|at| now.duration_since(at).ok());
        if age.is_some_and(|age| age > KEEP_DELETED) {
            let error = fs::remove_file(&path).err().map(|e| e.to_string());
            log(json!({ "kind": kind.name, "event": "cleared", "id": id.0, "error": error }));
            if error.is_none() && is_free(&dir.join(id.file())) {
                gone.push(id.0);
            }
        }
    }
    gone
}

// ---------- a store ----------

#[derive(Default)]
struct Files {
    /// The text of each file, by its id.
    texts: BTreeMap<String, String>,
    /// The number of the last change of anything, and of each id's last one: also of those that are gone.
    rev: u64,
    revs: BTreeMap<String, u64>,
    problems: Vec<Problem>,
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
}

fn load(dir: &Path, kind: Kind, log: &Log) -> Files {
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
            log(json!({ "kind": kind.name, "problem": "the folder can't be read", "error": e.to_string() }));
            files.problems.push(Problem { id: String::new(), problem: Trouble::Unreadable, file: String::new() });
            return files;
        }
    };
    let mut found = look_at_all(dir, &ids[..ids.len().min(MAX_COUNT)], kind.examine).into_iter();
    for id in &ids {
        let (problem, file, why) = match found.next() {
            None => (Trouble::TooMany, id.file(), None),
            Some(Found::Good(text)) => {
                files.texts.insert(id.0.clone(), text);
                files.changed(&id.0);
                continue;
            }
            Some(Found::Nothing) => continue, // gone since the folder was read
            Some(Found::Newer) => (Trouble::Newer, id.file(), None),
            Some(Found::TooBig) => (Trouble::TooBig, id.file(), None),
            Some(Found::Damaged(why)) => (Trouble::Damaged, set_aside(dir, id).unwrap_or_else(|| id.file()), Some(why)),
            Some(Found::Unreadable { why, .. }) => (Trouble::Unreadable, id.file(), Some(why)),
        };
        log(json!({ "kind": kind.name, "problem": problem, "id": id.0, "file": file, "error": why }));
        files.problems.push(Problem { id: id.0.clone(), problem, file });
    }
    files
}

pub(crate) struct Store {
    dir: PathBuf,
    kind: Kind,
    /// Held during a change, from its first look at the folder until the pages have heard of it.
    order: Mutex<()>,
    files: Mutex<Files>,
    log: Log,
}

impl Store {
    /// Reads the folder `dir`, which is made with the first save. Also returns the ids whose deleted files were
    /// removed for good by this.
    pub fn open(dir: PathBuf, kind: Kind, log: Log) -> (Store, Vec<String>) {
        let cleared = clear_deleted(&dir, SystemTime::now(), kind, &log);
        let files = load(&dir, kind, &log);
        log(json!({ "kind": kind.name, "event": "loaded", "files": files.texts.len(), "problems": files.problems.len() }));
        (Store { dir, kind, order: Mutex::new(()), files: Mutex::new(files), log }, cleared)
    }

    fn files(&self) -> MutexGuard<'_, Files> {
        self.files.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// While this is held nothing here comes, changes or goes. Waits for a change under way.
    /// Never on the main thread, and never while an overlays' or settings window's lock is held.
    pub fn hold(&self) -> MutexGuard<'_, ()> {
        self.order.lock().unwrap_or_else(|e| e.into_inner())
    }

    pub fn has(&self, id: &str) -> bool {
        self.files().texts.contains_key(id)
    }

    pub fn ids(&self) -> Vec<String> {
        self.files().texts.keys().cloned().collect()
    }

    /// Each one's whole file.
    pub fn whole(&self) -> Listing {
        let files = self.files();
        let all = files.texts.iter().map(|(id, text)| Entry { id: id.clone(), rev: files.rev_of(id), text: text.clone() }).collect();
        Listing { rev: files.rev, files: all }
    }

    /// What is kept for `id` now.
    pub fn now(&self, id: &str) -> Kept {
        let files = self.files();
        Kept { id: id.to_string(), rev: files.rev_of(id), text: files.texts.get(id).cloned() }
    }

    /// The number for a change of something else that is counted with these. The caller holds `hold`, as for every
    /// change.
    pub fn next_rev(&self) -> u64 {
        self.files().next_rev()
    }

    /// The files at start that are not among those in use.
    pub fn problems(&self) -> Vec<Problem> {
        self.files().problems.clone()
    }

    /// Saves `text` as the file of `id`. `on` is the number of what it builds on: that of its last change, 0 for
    /// one there never was. Ok once the file is in place and `tell` has been called with the change; on an error
    /// nothing has changed and `tell` isn't called. One exception: a file that is there and wasn't loaded yet is
    /// loaded now. `tell` is called with that one, and the save is refused with `changed`.
    pub fn save(&self, id: &str, text: &str, on: u64, tell: impl FnOnce(Change<'_>)) -> Result<Saved, Refused> {
        let id = Id::of(id)?;
        if text.len() > MAX_FILE {
            return Err(refused(Code::TooBig, format!("{} bytes are more than {MAX_FILE}", text.len())));
        }
        match (self.kind.examine)(text) {
            Content::Good => {}
            Content::Newer => return Err(refused(Code::Newer, "the text is of a newer version than this app writes")),
            Content::Damaged(why) => return Err(refused(self.kind.wrong, why)),
        }
        let _order = self.hold();
        if let Some(there) = self.not_loaded(&id) {
            self.arrived(&id, &there, tell);
            return Err(self.as_it_is(&id, refused(Code::Changed, "there is a file that wasn't loaded at the start")));
        }
        self.put_in_place(&id, text, on).map_err(|e| self.as_it_is(&id, e))?;
        let rev = self.arrived(&id, text, tell);
        Ok(Saved { id: id.0, rev })
    }

    /// The text of a good file that is in the folder, but not in memory.
    fn not_loaded(&self, id: &Id) -> Option<String> {
        if self.has(&id.0) {
            return None;
        }
        match self.look(&self.dir.join(id.file())) {
            Found::Good(text) => Some(text),
            _ => None,
        }
    }

    /// Refuses a change that doesn't build on the newest one.
    fn builds_on(&self, id: &Id, on: u64) -> Result<(), Refused> {
        let newest = self.files().rev_of(&id.0);
        if newest != on {
            return Err(refused(Code::Changed, format!("this builds on change {on}, and the newest is {newest}")));
        }
        Ok(())
    }

    /// Writes the file, if it may be written.
    fn put_in_place(&self, id: &Id, text: &str, on: u64) -> Result<(), Refused> {
        self.builds_on(id, on)?;
        // What is there now decides, not what was there at start: a newer app may have been here.
        match self.look(&self.dir.join(id.file())) {
            Found::Good(_) => {}
            Found::Nothing => self.room_for_one()?,
            Found::Newer | Found::TooBig => return Err(newer_there()),
            Found::Damaged(why) => self.keep_aside(id, &why)?,
            Found::Unreadable { why, .. } => return Err(self.failed(id, &why)),
        }
        self.write(&self.dir, id, text)
    }

    fn look(&self, path: &Path) -> Found {
        look(path, self.kind.examine)
    }

    /// Writes the file of `id` in `dir`, the folder or the one for what was deleted.
    fn write(&self, dir: &Path, id: &Id, text: &str) -> Result<(), Refused> {
        write_atomic(dir, TEMPORARY, &id.file(), text).map_err(|e| {
            let _ = fs::remove_file(dir.join(TEMPORARY)); // half of it, on a full disk
            self.failed(id, &e.to_string())
        })
    }

    /// The damaged file that is at its place goes out of the way.
    fn keep_aside(&self, id: &Id, why: &str) -> Result<(), Refused> {
        let file = set_aside(&self.dir, id);
        (self.log)(json!({ "kind": self.kind.name, "problem": Trouble::Damaged, "id": id.0, "file": file, "error": why }));
        match file {
            Some(_) => Ok(()),
            None => Err(refused(Code::WriteFailed, "the damaged file that is there can't be kept aside")),
        }
    }

    /// Moves the file to `deleted/`, over an older one of the same id there. If that file was damaged or taken away
    /// since it was loaded, what is in memory goes there. With `on`, only if that is still the number of its last
    /// change. Ok once that is done and `tell` has been called (also for one that wasn't loaded); on an error it is
    /// still there.
    pub fn delete(&self, id: &str, on: Option<u64>, tell: impl FnOnce(Change<'_>)) -> Result<Kept, Refused> {
        let id = Id::of(id)?;
        let _order = self.hold();
        on.map_or(Ok(()), |on| self.builds_on(&id, on)).and_then(|()| self.take_away(&id)).map_err(|e| self.as_it_is(&id, e))?;
        let rev = {
            let mut files = self.files();
            files.problems.retain(|p| p.id != id.0 || p.file != id.file());
            files.texts.remove(&id.0);
            files.changed(&id.0)
        };
        (self.log)(json!({ "kind": self.kind.name, "event": "deleted", "id": id.0, "rev": rev }));
        tell(Change::Removed { id: &id.0, rev });
        Ok(Kept { id: id.0, rev, text: None })
    }

    fn take_away(&self, id: &Id) -> Result<(), Refused> {
        let loaded = self.files().texts.get(&id.0).cloned();
        let deleted = self.dir.join(DELETED);
        match (self.look(&self.dir.join(id.file())), loaded) {
            (Found::Damaged(why), Some(text)) => {
                self.write(&deleted, id, &text)?;
                self.keep_aside(id, &why)
            }
            // Somebody took the file away already: then it goes here too.
            (Found::Nothing, Some(text)) => self.write(&deleted, id, &text),
            (Found::Nothing, None) => Err(refused(Code::NotFound, "there is nothing with this id")),
            (Found::Good(_) | Found::Damaged(_), _) => self.move_to_deleted(id).map_err(|e| self.failed(id, &e.to_string())),
            (Found::Newer | Found::TooBig, _) => Err(newer_there()),
            (Found::Unreadable { why, .. }, _) => Err(self.failed(id, &why)),
        }
    }

    /// Brings a deleted one back. Ok once its file is in place and `tell` has been called with it as saved; on an
    /// error nothing has changed.
    pub fn restore(&self, id: &str, tell: impl FnOnce(Change<'_>)) -> Result<Kept, Refused> {
        let id = Id::of(id)?;
        let _order = self.hold();
        let text = self.bring_back(&id).map_err(|e| self.as_it_is(&id, e))?;
        let rev = self.arrived(&id, &text, tell);
        Ok(Kept { id: id.0, rev, text: Some(text) })
    }

    fn bring_back(&self, id: &Id) -> Result<String, Refused> {
        let (from, to) = (self.dir.join(DELETED).join(id.file()), self.dir.join(id.file()));
        if !is_free(&to) {
            return Err(refused(Code::NotFound, "it is there, so nothing was brought back"));
        }
        let text = match self.look(&from) {
            Found::Good(text) => text,
            Found::Nothing => return Err(refused(Code::NotFound, "nothing that was deleted has this id")),
            Found::Newer | Found::TooBig => return Err(newer_there()),
            Found::Damaged(why) => return Err(refused(self.kind.wrong, why)),
            Found::Unreadable { why, .. } => return Err(self.failed(id, &why)),
        };
        self.room_for_one()?;
        fs::rename(&from, &to).map_err(|e| self.failed(id, &e.to_string()))?;
        Ok(text)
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
    fn arrived(&self, id: &Id, text: &str, tell: impl FnOnce(Change<'_>)) -> u64 {
        let (rev, before) = {
            let mut files = self.files();
            files.problems.retain(|p| p.id != id.0 || p.file != id.file()); // (it was one that wasn't loaded)
            (files.changed(&id.0), files.texts.insert(id.0.clone(), text.to_string()))
        };
        (self.log)(json!({ "kind": self.kind.name, "event": "saved", "id": id.0, "rev": rev, "bytes": text.len() }));
        tell(Change::Saved { id: &id.0, rev, text, before: before.as_deref() });
        rev
    }

    fn failed(&self, id: &Id, why: &str) -> Refused {
        (self.log)(json!({ "kind": self.kind.name, "problem": "not done", "id": id.0, "error": why }));
        refused(Code::WriteFailed, why)
    }
}

/// Off the threads the pages' commands share: this waits for the disk.
pub(crate) async fn off_thread<T: Send + 'static>(work: impl FnOnce() -> Result<T, Refused> + Send + 'static) -> Result<T, Refused> {
    match tauri::async_runtime::spawn_blocking(work).await {
        Ok(done) => done,
        Err(e) => Err(refused(Code::WriteFailed, e.to_string())),
    }
}

//! The folder the drawings a person still works on are kept in: one file for each id, `<id>.json`. What such a file is,
//! and who hears of its changes, is said by `drafts.rs`. The companions are kept by `made.rs`, whose limits, numbers and
//! order of changes are others: nothing here waits for them. The answers, the ids and what is done with a damaged
//! file are the same, so they come from there.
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
//! - A deleted one goes to the folder `deleted/` in it, from where `restore` brings it back. If its file was damaged
//!   or taken away while the app ran, the text in memory goes there: what is deleted can always be brought back. At
//!   start, those that were deleted more than 30 days ago are removed.
//! - Nothing here panics: a panic would end the whole app.
//!
//! Every change has a number, `rev`, higher than that of every change before it, for all files together: one that is
//! saved, deleted or brought back. The numbers count from the start of the app; the files
//! that are there get the first ones. Each event, each answer and the list a page starts with carry it, and a page
//! takes only what has a higher number than what it has. So it doesn't matter in which order an answer and an event
//! reach it: a long text's event comes well after its short answer. `save` names the number it builds on, and is
//! refused with `changed` if that isn't the newest.
//!
//! Other programs can write there too. So `save` and `delete` look at the file first: when it isn't what was read or
//! written here last, it is loaded and told as a change like any other, and what was asked for is refused with `changed`.
//! The same for one that is there and wasn't loaded at the start, because the folder couldn't be listed then.
//!
//! Changes come one at a time, and the page is told of each before the next one starts (`tell`). Who holds
//! `Store::hold` keeps them from coming. The list in memory is locked last and only for a moment.

use std::collections::BTreeMap;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};
use std::time::SystemTime;

use serde_json::{json, Value};

use crate::made::{ids_in, is_free, newer_there, refused, set_aside, Code, Entry, Id, Kept, Listing, Now, Problem, Refused, Saved, Trouble};
use crate::made::{DELETED, KEEP_DELETED, TEMPORARY};
use crate::settings::{patiently, read_bounded, write_atomic, Log};

/// Its bounds: a file's length in bytes (as in `engine/made-file.js`), and how many files there may be: as many as a
/// person can add companions (`MOST_MADE` in `engine/made-file.js`).
pub const MAX_FILE: usize = 256 * 1024;
pub const MAX_COUNT: usize = 50;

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

// ---------- a change, a file ----------

/// What changed, for whoever tells the page.
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum Change<'a> {
    /// Its file is in place. `text` is the whole of it.
    Saved { id: &'a str, rev: u64, text: &'a str },
    /// Its file is gone from the folder.
    Removed { id: &'a str, rev: u64 },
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

/// Removes what was deleted from `dir` more than KEEP_DELETED before `now`. A file whose time can't
/// be read, or is still to come, stays.
fn clear_deleted(dir: &Path, now: SystemTime, kind: Kind, log: &Log) {
    for id in ids_in(&dir.join(DELETED)).unwrap_or_default() {
        let path = dir.join(DELETED).join(id.file());
        let deleted = fs::metadata(&path).and_then(|about| about.modified());
        let age = deleted.ok().and_then(|at| now.duration_since(at).ok());
        if age.is_some_and(|age| age > KEEP_DELETED) {
            let error = fs::remove_file(&path).err().map(|e| e.to_string());
            log(json!({ "kind": kind.name, "event": "cleared", "id": id.as_str(), "error": error }));
        }
    }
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
    /// `id` changed: the number of that. What was said about its place at the start is over.
    fn changed(&mut self, id: &Id) -> u64 {
        self.problems.retain(|p| p.id != id.as_str() || p.file != id.file());
        self.rev += 1;
        self.revs.insert(id.as_str().to_string(), self.rev);
        self.rev
    }

    fn rev_of(&self, id: &str) -> u64 {
        self.revs.get(id).copied().unwrap_or(0)
    }

    /// Whether its file was not read at the start because there was no room for it.
    fn had_no_room(&self, id: &Id) -> bool {
        self.problems.iter().any(|p| p.id == id.as_str() && p.problem == Trouble::TooMany)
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
                files.texts.insert(id.as_str().to_string(), text);
                files.changed(id);
                continue;
            }
            Some(Found::Nothing) => continue, // gone since the folder was read
            Some(Found::Newer) => (Trouble::Newer, id.file(), None),
            Some(Found::TooBig) => (Trouble::TooBig, id.file(), None),
            Some(Found::Damaged(why)) => (Trouble::Damaged, set_aside(dir, id).unwrap_or_else(|| id.file()), Some(why)),
            Some(Found::Unreadable { why, .. }) => (Trouble::Unreadable, id.file(), Some(why)),
        };
        log(json!({ "kind": kind.name, "problem": problem, "id": id.as_str(), "file": file, "error": why }));
        files.problems.push(Problem { id: id.as_str().to_string(), problem, file });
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
    /// Reads the folder `dir`, which is made with the first save.
    pub fn open(dir: PathBuf, kind: Kind, log: Log) -> Store {
        clear_deleted(&dir, SystemTime::now(), kind, &log);
        let files = load(&dir, kind, &log);
        log(json!({ "kind": kind.name, "event": "loaded", "files": files.texts.len(), "problems": files.problems.len() }));
        Store { dir, kind, order: Mutex::new(()), files: Mutex::new(files), log }
    }

    fn files(&self) -> MutexGuard<'_, Files> {
        self.files.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// While this is held nothing here comes, changes or goes. Waits for a change under way.
    /// Never on the main thread, and never while an overlays' or settings window's lock is held.
    pub fn hold(&self) -> MutexGuard<'_, ()> {
        self.order.lock().unwrap_or_else(|e| e.into_inner())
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

    /// The files at start that are not among those in use.
    pub fn problems(&self) -> Vec<Problem> {
        self.files().problems.clone()
    }

    /// Saves `text` as the file of `id`. `on` is the number of what it builds on: that of its last change, 0 for
    /// one there never was. Ok once the file is in place and `tell` has been called with the change. Refused, nothing on
    /// the disk has changed but a damaged file that was kept aside, and `tell` isn't called, unless the file there was
    /// another one than the one known here (`take_in`).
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
        let there = match self.look_again(&id) {
            Found::Good(other) if !self.is_known(&id, &other) => return Err(self.take_in(&id, &other, tell)),
            there => there,
        };
        self.builds_on(&id, on).and_then(|()| self.put_in_place(&id, text, there)).map_err(|e| self.as_it_is(&id, e))?;
        let rev = self.arrived(&id, text, tell);
        Ok(Saved { id: id.as_str().to_string(), rev })
    }

    /// What is at its place now decides, not what was there at start: a newer app may have been here, or somebody else.
    fn look_again(&self, id: &Id) -> Found {
        self.look(&self.dir.join(id.file()))
    }

    /// Whether this is the file as it was read or written here last.
    fn is_known(&self, id: &Id, there: &str) -> bool {
        self.files().texts.get(id.as_str()).is_some_and(|known| known == there)
    }

    /// Somebody else put this file there, or changed it. It is loaded like those at the start, the page is told,
    /// and what was asked for is refused: it was meant for what was there before. If there is no room for it, it stays
    /// unread.
    fn take_in(&self, id: &Id, there: &str, tell: impl FnOnce(Change<'_>)) -> Refused {
        let room = if self.files().texts.contains_key(id.as_str()) { Ok(()) } else { self.room_for(id) };
        let refusal = match room {
            Ok(()) => {
                self.arrived(id, there, tell);
                refused(Code::Changed, "somebody else has changed the file")
            }
            Err(no_room) => no_room,
        };
        self.as_it_is(id, refusal)
    }

    /// Whether `on` is the number of its last change.
    fn builds_on(&self, id: &Id, on: u64) -> Result<(), Refused> {
        let newest = self.files().rev_of(id.as_str());
        if newest == on {
            return Ok(());
        }
        Err(refused(Code::Changed, format!("this builds on change {on}, and the newest is {newest}")))
    }

    /// Writes its file, if that may take the place of what is `there`.
    fn put_in_place(&self, id: &Id, text: &str, there: Found) -> Result<(), Refused> {
        match there {
            Found::Good(_) => {}
            Found::Nothing => self.room_for(id)?,
            Found::Newer | Found::TooBig => return Err(newer_there()),
            Found::Damaged(why) => {
                self.room_for(id)?;
                self.keep_aside(id, &why)?;
            }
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
        (self.log)(json!({ "kind": self.kind.name, "problem": Trouble::Damaged, "id": id.as_str(), "file": file, "error": why }));
        match file {
            Some(_) => Ok(()),
            None => Err(refused(Code::WriteFailed, "the damaged file that is there can't be kept aside")),
        }
    }

    /// Moves the file to `deleted/`, over an older one of the same id there. If that file was damaged or taken away
    /// since it was loaded, what is in memory goes there. With `on`, only if that is still the number of its last
    /// change; one that wasn't loaded because there was no room for it has 0. Ok once that is done and `tell` has been
    /// called; refused, it is still there. Like a save, it is refused when the file is another one than the one known
    /// here, also without `on`.
    pub fn delete(&self, id: &str, on: Option<u64>, tell: impl FnOnce(Change<'_>)) -> Result<Kept, Refused> {
        let id = Id::of(id)?;
        let _order = self.hold();
        let there = match self.look_again(&id) {
            Found::Good(other) if !self.is_known(&id, &other) && !self.files().had_no_room(&id) => return Err(self.take_in(&id, &other, tell)),
            there => there,
        };
        on.map_or(Ok(()), |on| self.builds_on(&id, on)).and_then(|()| self.take_away(&id, there)).map_err(|e| self.as_it_is(&id, e))?;
        let rev = {
            let mut files = self.files();
            files.texts.remove(id.as_str());
            files.changed(&id)
        };
        (self.log)(json!({ "kind": self.kind.name, "event": "deleted", "id": id.as_str(), "rev": rev }));
        tell(Change::Removed { id: id.as_str(), rev });
        Ok(Kept { id: id.as_str().to_string(), rev, text: None })
    }

    fn take_away(&self, id: &Id, there: Found) -> Result<(), Refused> {
        let loaded = self.files().texts.get(id.as_str()).cloned();
        let deleted = self.dir.join(DELETED);
        match (there, loaded) {
            (Found::Newer | Found::TooBig, _) => Err(newer_there()),
            (Found::Unreadable { why, .. }, _) => Err(self.failed(id, &why)),
            (Found::Nothing, None) => Err(refused(Code::NotFound, "there is nothing with this id")),
            // Somebody took the file away already: then it goes to the deleted ones too.
            (Found::Nothing, Some(text)) => self.write(&deleted, id, &text),
            (Found::Damaged(why), Some(text)) => {
                self.write(&deleted, id, &text)?;
                self.keep_aside(id, &why)
            }
            (Found::Good(_) | Found::Damaged(_), _) => self.move_to_deleted(id).map_err(|e| self.failed(id, &e.to_string())),
        }
    }

    /// Brings a deleted one back. Ok once its file is in place and `tell` has been called with it as saved; on an
    /// error nothing has changed.
    pub fn restore(&self, id: &str, tell: impl FnOnce(Change<'_>)) -> Result<Kept, Refused> {
        let id = Id::of(id)?;
        let _order = self.hold();
        let text = self.bring_back(&id).map_err(|e| self.as_it_is(&id, e))?;
        let rev = self.arrived(&id, &text, tell);
        Ok(Kept { id: id.as_str().to_string(), rev, text: Some(text) })
    }

    fn bring_back(&self, id: &Id) -> Result<String, Refused> {
        let (from, to) = (self.dir.join(DELETED).join(id.file()), self.dir.join(id.file()));
        // (Also one whose file somebody took away: it is still in memory, and wasn't deleted here.)
        if self.files().texts.contains_key(id.as_str()) || !is_free(&to) {
            return Err(refused(Code::NotFound, "it is there, so nothing was brought back"));
        }
        let text = match self.look(&from) {
            Found::Good(text) => text,
            Found::Nothing => return Err(refused(Code::NotFound, "nothing that was deleted has this id")),
            Found::Newer | Found::TooBig => return Err(newer_there()),
            Found::Damaged(why) => return Err(refused(self.kind.wrong, why)),
            Found::Unreadable { why, .. } => return Err(self.failed(id, &why)),
        };
        self.room_for(id)?;
        fs::rename(&from, &to).map_err(|e| self.failed(id, &e.to_string()))?;
        Ok(text)
    }

    /// A refusal with what is kept for `id`, as it is by now. Not when a newer version's file is there: what that says
    /// isn't known here.
    fn as_it_is(&self, id: &Id, refused: Refused) -> Refused {
        if refused.code == Code::Newer {
            return refused;
        }
        Refused { now: Some(Now::Companion(self.now(id.as_str()))), ..refused }
    }

    /// Whether the folder has room for a file of `id` that isn't there yet. Every file of ours in it counts, also those
    /// that weren't loaded, so all of them are read at the next start.
    fn room_for(&self, id: &Id) -> Result<(), Refused> {
        let mut others = ids_in(&self.dir).map_err(|e| refused(Code::WriteFailed, e.to_string()))?;
        others.retain(|other| other != id);
        if others.len() >= MAX_COUNT {
            return Err(refused(Code::TooMany, format!("there are {} already", others.len())));
        }
        Ok(())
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
        let rev = {
            let mut files = self.files();
            files.texts.insert(id.as_str().to_string(), text.to_string());
            files.changed(id)
        };
        (self.log)(json!({ "kind": self.kind.name, "event": "saved", "id": id.as_str(), "rev": rev, "bytes": text.len() }));
        tell(Change::Saved { id: id.as_str(), rev, text });
        rev
    }

    fn failed(&self, id: &Id, why: &str) -> Refused {
        (self.log)(json!({ "kind": self.kind.name, "problem": "not done", "id": id.as_str(), "error": why }));
        refused(Code::WriteFailed, why)
    }
}

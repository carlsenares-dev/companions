//! What a person made: their companions, and the kinds of files that come with later versions. One file each,
//! `made/<id>.json` in the app's config folder.
//!
//! ```json
//! { "format": "companion", "version": 1, "design": { … }, "source": { … } }
//! ```
//!
//! - Only this module reads and writes there. A page names a file by its id (`my-` and 12 of `a-z0-9`), and a
//!   file's name is built from nothing but an id that passed that test (`Id`).
//! - `KINDS` says which files are this app's to touch: their `format`, up to which `version`, and which can be on
//!   screen. One of another kind or from a newer version (`Newer`) stays exactly as it is, also among the deleted: not
//!   loaded, never written over, set aside, deleted, removed at the start or brought back.
//! - Nothing else in a file is looked into (`examine`). Whether a companion's design can be used is for the pages to say:
//!   one whose design can't stays in its place, and can be deleted and brought back. The overlays get a file without its
//!   `source`, which is the editor's.
//! - A file is written whole into a temporary file that then replaces it. `save` answers once it is in
//!   place, or says why it isn't (`Refused`).
//! - A damaged file is kept aside as `<id>.damaged.json` and the rest goes on. Files with other names are none of ours.
//! - Three limits: MAX_FILE, MAX_COUNT and MAX_TOTAL. Nothing beyond them is read into memory: at the start the files are
//!   read in the order of their ids, each that still fits. The others are named (`problems`) and stay where they are, and
//!   nothing is saved under their ids.
//! - A deleted one goes to `made/deleted/`, from where `restore` brings it back, on screen too if it
//!   was there. If its file was damaged or taken away while the app ran, the text in memory goes there:
//!   what is deleted can always be brought back. At start, those that were deleted more than 30 days ago are removed, and
//!   their settings with them (`clear_settings`).
//! - Nothing here panics: a panic would end the whole app.
//!
//! Every change has a number, `rev`, higher than that of every change before it, for all files
//! together: one that is saved, deleted or brought back, and who is on screen (`panel::OnScreen`). The
//! numbers count from the start of the app; its files get the first ones. Each event, each answer and
//! the list a page starts with carry it, and a page takes only what has a higher number than what it has.
//! So it doesn't matter in which order an answer and an event reach it: a long text's event comes well
//! after its short answer. `save`, `delete` and `restore` name the number they build on, and are refused with `changed` if
//! that isn't the newest.
//!
//! Other programs can write there too. So `save` and `delete` look at the file first: when it isn't what was read or
//! written here last, it is loaded and told as a change like any other, and what was asked for is refused with `changed`.
//!
//! Changes come one at a time, and the pages are told of each before the next one starts (`tell`). Who holds `Made::hold`
//! keeps them from coming: that is how a companion is on every page before it is put on screen (`panel::set_on_screen`),
//! and how a page that starts gets one consistent look. Lock order: `hold` first, then the overlays' or the
//! settings window's; the list in memory is locked last and only for a moment.

use std::collections::BTreeMap;
use std::ffi::OsStr;
use std::fmt;
use std::fs;
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, SystemTime};

use serde::de::{Deserialize, Deserializer, MapAccess, Visitor};
use serde::Serialize;
use serde_json::json;
use serde_json::value::RawValue;
use tauri::{AppHandle, Manager, WebviewWindow};

use crate::panel::{self, OnScreen};
use crate::settings::{patiently, write_atomic, Log, Settings};
use crate::Parts;

/// Whether this rule is taken out (MUTANT=<n>), to see that a test notices.
pub(crate) fn off(n: u32) -> bool {
    static OFF: std::sync::OnceLock<u32> = std::sync::OnceLock::new();
    *OFF.get_or_init(|| std::env::var("MUTANT").ok().and_then(|n| n.parse().ok()).unwrap_or(0)) == n
}

/// The folder in the app's config folder, and the one in it for deleted files.
const FOLDER: &str = "made";
const DELETED: &str = "deleted";
const TEMPORARY: &str = "saving.tmp";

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
static KINDS: [Kind; 3] = [
    Kind { format: "companion", version: 1, on_screen: true },
    Kind { format: "companion-skin", version: 1, on_screen: false },
    Kind { format: "companion-animation", version: 1, on_screen: false },
];

/// The limits, in bytes of UTF-8: of a file, how many files there may be, and of all together. The files in `made/`
/// count, not the deleted ones. (`LIMITS` in engine/made-file.js.)
pub const MAX_FILE: u64 = 256 * 1024;
pub const MAX_COUNT: usize = 200;
pub const MAX_TOTAL: u64 = 16 * 1024 * 1024;
/// How long a deleted file is kept.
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
    /// Not the id of something a person made.
    BadId,
    /// The text is longer than MAX_FILE.
    TooBig,
    /// There are MAX_COUNT files already.
    TooMany,
    /// All files together would be longer than MAX_TOTAL.
    TooMuch,
    /// Not a JSON object with a format and a version, or with a key twice.
    NotACompanion,
    /// The text, or the file that is there, is of a kind or a version this app doesn't know.
    Newer,
    /// The disk said no.
    WriteFailed,
    /// The one code after which something has changed: who is on screen is as asked for, but that
    /// could not be saved (`made_restore`, where the companion is back too, and `panel::set_on_screen`).
    ListNotSaved,
    /// Nothing there to delete, or to bring back.
    NotFound,
    /// What was asked for builds on a number that isn't the newest any more, or on a file that is another one now.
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
    refused(Code::Newer, "the file that is there is of a kind or a version this app doesn't know")
}

/// What is wrong with a file found at start.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Trouble {
    /// It can't be used and was kept aside.
    Damaged,
    /// Of a kind or a version this app doesn't know: a newer one wrote it.
    Newer,
    /// Longer than MAX_FILE, so not from this version.
    TooBig,
    /// More than MAX_COUNT files: this one was not read.
    TooMany,
    /// With this one the files would be longer than MAX_TOTAL together: it was not read.
    TooMuch,
    /// It could not be read this time.
    Unreadable,
}

/// A file found at start that wasn't loaded. All but the damaged ones are left exactly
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
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Listing {
    pub rev: u64,
    pub files: Vec<Entry>,
}

/// What is kept under an id since its last change, `rev`: its file's text, or none when it is gone.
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
    /// overlays get, or none when that is the same as before: they have nothing to hear.
    Saved { id: &'a str, rev: u64, text: &'a str, shown: Option<&'a str> },
    /// Its file is gone from the folder.
    Removed { id: &'a str, rev: u64 },
}

// ---------- an id ----------

/// Whether this is the id of something a person made: `my-` and 12 of `a-z0-9`. (No companion of the app's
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

// ---------- a text ----------

/// What a text is.
enum Content {
    /// Of a kind and a version this app knows.
    Good(Loaded),
    /// Whole, but of a kind or a version this app doesn't know.
    Newer,
    Damaged(String),
}

/// A good text, as it is kept in memory.
#[derive(Clone, Debug, PartialEq, Eq)]
struct Loaded {
    kind: &'static Kind,
    /// The whole file.
    text: String,
    /// What the overlays get of it: the same without its `source`.
    shown: String,
}

/// A key at the top level of a text, with its quotes, and its value: both exactly as they are written there.
struct Member<'a> {
    key: &'a str,
    value: &'a str,
}

/// The top level of a text that is a JSON object. The values are only passed over, however deep they are.
struct Members<'a>(Vec<Member<'a>>);

impl<'de> Deserialize<'de> for Members<'de> {
    fn deserialize<D: Deserializer<'de>>(from: D) -> Result<Self, D::Error> {
        struct Each;
        impl<'de> Visitor<'de> for Each {
            type Value = Members<'de>;
            fn expecting(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
                f.write_str("a JSON object")
            }
            fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Self::Value, A::Error> {
                let mut members = Vec::new();
                while let Some((key, value)) = map.next_entry::<&RawValue, &RawValue>()? {
                    members.push(Member { key: key.get(), value: value.get() });
                }
                Ok(Members(members))
            }
        }
        from.deserialize_map(Each)
    }
}

/// The one test for every text, from a page or from a file: from the outside in, and no further than its format and
/// its version.
fn examine(text: &str) -> Content {
    let members = match serde_json::from_str(text) {
        Ok(Members(members)) => members,
        Err(e) => return Content::Damaged(format!("not a JSON object: {e}")),
    };
    let mut places = BTreeMap::new();
    for (place, Member { key, .. }) in members.iter().enumerate() {
        // (One that no text can hold, half of a character, is only compared as it is written.)
        let name = serde_json::from_str::<String>(key).unwrap_or_else(|_| key.to_string());
        if places.insert(name, place).is_some() && !crate::made::off(1) {
            return Content::Damaged("one of its keys is there twice".into());
        }
    }
    let value = |name: &str| places.get(name).map(|&place| members[place].value);
    let format = value("format").and_then(|json| serde_json::from_str::<String>(json).ok()).filter(|name| is_format(name));
    let Some(format) = format else { return Content::Damaged("it doesn't say its format".into()) };
    let Some(version) = value("version").and_then(whole_from_one) else {
        return Content::Damaged("no version, or one that can't be".into());
    };
    let Some(kind) = KINDS.iter().find(|kind| kind.format == format && (version <= f64::from(kind.version) || crate::made::off(27))) else {
        return if crate::made::off(2) { Content::Damaged("x".into()) } else { Content::Newer };
    };
    let shown = places.get("source").filter(|_| !crate::made::off(4)).map_or_else(|| text.to_string(), |&place| without(text, &members, place));
    Content::Good(Loaded { kind, text: text.to_string(), shown })
}

/// Whether a format can be called that: 1 to 32 of `a-z` and `-`.
fn is_format(name: &str) -> bool {
    (1..=32).contains(&name.len()) && name.bytes().all(|b| b.is_ascii_lowercase() || b == b'-')
}

/// The value of a JSON number that is a whole one from 1 on, however it is written: `1.0` and `1e0` are 1. One too
/// high to count with (`1e400`) is infinite. Any other JSON has none. JavaScript reads them the same (`wholeFromOne` in
/// engine/made-file.js).
fn whole_from_one(json: &str) -> Option<f64> {
    if crate::made::off(3) {
        return json.parse::<u32>().ok().filter(|v| *v > 0).map(f64::from);
    }
    json.parse::<f64>().ok().filter(|v| *v >= 1.0 && (v.is_infinite() || v.fract() == 0.0))
}

/// The text without the member at `place`, and with one comma less if there are others. All else stays to the letter.
fn without(text: &str, members: &[Member<'_>], place: usize) -> String {
    // (They are parts of this text.)
    let start = |part: &str| part.as_ptr() as usize - text.as_ptr() as usize;
    let end = |part: &str| start(part) + part.len();
    let Member { key, value } = members[place];
    let (from, to) = match (place.checked_sub(1), members.get(place + 1)) {
        (Some(before), _) => (end(members[before].value), end(value)),
        (None, Some(after)) => (start(key), start(after.key)),
        (None, None) => (start(key), end(value)),
    };
    [&text[..from], &text[to..]].concat()
}

// ---------- the folder ----------

/// What is at an id's place in the folder, or in the one for deleted files.
enum Found {
    Nothing,
    Good(Loaded),
    /// This many bytes of a kind or a version this app doesn't know.
    Newer(u64),
    /// It has more bytes than were to be read: at least this many.
    TooLong(u64),
    Damaged(String),
    /// Something is there that can't be read: left alone. `for_now`: maybe a moment later, since
    /// another program may hold it. It has this many bytes, as far as that is known.
    Unreadable { why: String, for_now: bool, bytes: u64 },
}

impl Found {
    fn may_pass(&self) -> bool {
        matches!(self, Found::Unreadable { for_now: true, .. })
    }

    /// What it takes of MAX_TOTAL at the start.
    fn bytes(&self) -> u64 {
        match self {
            Found::Good(file) => file.text.len() as u64,
            Found::Unreadable { .. } if crate::made::off(28) => 0,
            Found::Newer(bytes) | Found::Unreadable { bytes, .. } => *bytes,
            // Not read, or on its way out of the folder.
            Found::Nothing | Found::TooLong(_) | Found::Damaged(_) => 0,
        }
    }
}

/// Looks at a file, and reads it if it has at most MAX_FILE bytes, and no more than `room`.
fn look(path: &Path, room: u64) -> Found {
    let most = MAX_FILE.min(room);
    let never = |why: &str| Found::Unreadable { why: why.into(), for_now: false, bytes: 0 };
    let not_now = |e: io::Error, bytes| Found::Unreadable { why: e.to_string(), for_now: true, bytes };
    let length = match fs::metadata(path) {
        Ok(about) if !about.is_file() => return never("not a file"),
        Ok(about) => about.len(),
        Err(e) if e.kind() == io::ErrorKind::NotFound => return if is_free(path) { Found::Nothing } else { never("a link to nothing") },
        Err(e) => return not_now(e, 0),
    };
    if length > most {
        return Found::TooLong(length);
    }
    // (It can have grown since: one byte more than it may have is enough to know.)
    let mut bytes = Vec::new();
    if let Err(e) = fs::File::open(path).and_then(|file| file.take(most + 1).read_to_end(&mut bytes)) {
        return not_now(e, length);
    }
    let length = bytes.len() as u64;
    if length > most {
        return Found::TooLong(length);
    }
    let text = match String::from_utf8(bytes) {
        Ok(text) => text,
        Err(e) => return Found::Damaged(format!("not text: {e}")),
    };
    match examine(&text) {
        Content::Good(file) => Found::Good(file),
        Content::Newer => Found::Newer(length),
        Content::Damaged(why) => Found::Damaged(why),
    }
}

/// What is at the places of `ids`, in their order: each file is read that still fits into MAX_TOTAL. Those that can't be
/// read just now keep their room and are tried again, all of them together: the start waits no longer for many than for
/// one.
fn look_at_all(dir: &Path, ids: &[Id]) -> Vec<Found> {
    let mut all: Vec<Option<Found>> = ids.iter().map(|_| None).collect();
    patiently(
        || {
            for (n, id) in ids.iter().enumerate() {
                if all[n].as_ref().is_none_or(Found::may_pass) {
                    all[n] = None;
                    let taken: u64 = all.iter().flatten().map(Found::bytes).sum();
                    all[n] = Some(look(&dir.join(id.file()), if crate::made::off(9) { MAX_FILE } else { MAX_TOTAL.saturating_sub(taken) }));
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

/// Removes what was deleted from `dir` more than KEEP_DELETED before `now`, if it is this app's to touch or damaged. A
/// file whose time can't be read, or is still to come, stays. Returns the ids that are gone for good by this: not one that
/// was saved anew since.
fn clear_deleted(dir: &Path, now: SystemTime, log: &Log) -> Vec<String> {
    let mut gone = Vec::new();
    for id in ids_in(&dir.join(DELETED)).unwrap_or_default() {
        let path = dir.join(DELETED).join(id.file());
        let deleted = fs::metadata(&path).and_then(|about| about.modified());
        let age = deleted.ok().and_then(|at| now.duration_since(at).ok());
        if age.is_some_and(|age| age > KEEP_DELETED) && (crate::made::off(19) || matches!(look(&path, MAX_FILE), Found::Good(_) | Found::Damaged(_))) {
            let error = fs::remove_file(&path).err().map(|e| e.to_string());
            log(json!({ "kind": "made", "event": "cleared", "id": id.0, "error": error }));
            if error.is_none() && is_free(&dir.join(id.file())) {
                gone.push(id.0);
            }
        }
    }
    gone
}

// ---------- what is loaded ----------

#[derive(Default)]
struct Files {
    loaded: BTreeMap<String, Loaded>,
    /// The number of the last change of anything, and of each file's last one: also of those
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

    /// `id` changed: the number of that. What was said about its place at the start is over.
    fn changed(&mut self, id: &Id) -> u64 {
        if !crate::made::off(25) {
            self.problems.retain(|p| p.id != id.0 || p.file != id.file());
        }
        let rev = self.next_rev();
        self.revs.insert(id.0.clone(), rev);
        rev
    }

    fn rev_of(&self, id: &str) -> u64 {
        self.revs.get(id).copied().unwrap_or(0)
    }

    /// Whether its file was not read at the start because there was no room for it.
    fn had_no_room(&self, id: &Id) -> bool {
        self.problems.iter().any(|p| p.id == id.0 && matches!(p.problem, Trouble::TooMany | Trouble::TooMuch))
    }

    fn listing(&self, text: impl Fn(&Loaded) -> &String) -> Listing {
        let files = self.loaded.iter().map(|(id, file)| Entry { id: id.clone(), rev: self.rev_of(id), text: text(file).clone() }).collect();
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
    let mut found = look_at_all(dir, &ids[..ids.len().min(if crate::made::off(8) { usize::MAX } else { MAX_COUNT })]).into_iter();
    for id in &ids {
        let (problem, file, why) = match found.next() {
            None => (Trouble::TooMany, id.file(), None),
            Some(Found::Good(file)) => {
                files.changed(id);
                files.loaded.insert(id.0.clone(), file);
                continue;
            }
            Some(Found::Nothing) => continue, // gone since the folder was read
            Some(Found::Newer(_)) => (Trouble::Newer, id.file(), None),
            Some(Found::TooLong(bytes)) => (if bytes > MAX_FILE { Trouble::TooBig } else { Trouble::TooMuch }, id.file(), None),
            Some(Found::Damaged(why)) => (Trouble::Damaged, set_aside(dir, id).unwrap_or_else(|| id.file()), Some(why)),
            Some(Found::Unreadable { why, .. }) => (Trouble::Unreadable, id.file(), Some(why)),
        };
        log(json!({ "kind": "made", "problem": problem, "id": id.0, "file": file, "error": why }));
        files.problems.push(Problem { id: id.0.clone(), problem, file });
    }
    files
}

/// What a person made (`app.state::<Made>()`).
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
        log(json!({ "kind": "made", "event": "loaded", "files": files.loaded.len(), "problems": files.problems.len() }));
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

    /// While this is held nothing a person made comes, changes or goes. Waits for a change under way.
    /// Never on the main thread, and never while an overlays' or settings window's lock is held.
    pub fn hold(&self) -> MutexGuard<'_, ()> {
        self.order.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Whether `id` is there now and of a kind that can be on screen: a companion a person made.
    pub fn is_companion(&self, id: &str) -> bool {
        self.files().loaded.get(id).is_some_and(|file| file.kind.on_screen || crate::made::off(6))
    }

    #[cfg(test)]
    pub fn has(&self, id: &str) -> bool {
        self.files().loaded.contains_key(id)
    }

    #[cfg(test)]
    pub fn ids(&self) -> Vec<String> {
        self.files().loaded.keys().cloned().collect()
    }

    /// Each one's whole file, for the settings window.
    pub fn whole(&self) -> Listing {
        self.files().listing(|file| &file.text)
    }

    /// Each one without its `source`, for the overlays.
    pub fn shown(&self) -> Listing {
        self.files().listing(|file| &file.shown)
    }

    /// What is kept for `id` now.
    pub fn now(&self, id: &str) -> Kept {
        let files = self.files();
        Kept { id: id.to_string(), rev: files.rev_of(id), text: files.loaded.get(id).map(|file| file.text.clone()) }
    }

    /// The number for a change of who is on screen. The caller holds `hold`, as for every change.
    pub fn next_rev(&self) -> u64 {
        self.files().next_rev()
    }

    /// The files found at start that were not loaded, as long as nothing else became of them.
    pub fn problems(&self) -> Vec<Problem> {
        self.files().problems.clone()
    }

    /// Saves `text` as the file of `id`. `on` is the number of what it builds on: that of its last change, 0 for one
    /// there never was. Ok once the file is in place and `tell` has been called with the change. Refused, nothing on the
    /// disk has changed but a damaged file that was kept aside, and `tell` isn't called, unless the file there was
    /// another one than the one known here (`take_in`).
    pub fn save(&self, id: &str, text: &str, on: u64, tell: impl FnOnce(Change<'_>)) -> Result<Saved, Refused> {
        let id = Id::of(id)?;
        if text.len() as u64 > MAX_FILE {
            return Err(refused(Code::TooBig, format!("{} bytes are more than {MAX_FILE}", text.len())));
        }
        let file = match examine(text) {
            Content::Good(file) => file,
            Content::Newer => return Err(refused(Code::Newer, "the text is of a kind or a version this app doesn't know")),
            Content::Damaged(why) => return Err(refused(Code::NotACompanion, why)),
        };
        let _order = self.hold();
        let there = match self.look_again(&id) {
            Found::Good(other) if !self.is_known(&id, &other) && !crate::made::off(15) => return Err(self.take_in(&id, other, tell)),
            there => there,
        };
        self.builds_on(&id, on).and_then(|()| self.put_in_place(&id, text, there)).map_err(|e| self.as_it_is(&id, e))?;
        let rev = self.arrived(&id, file, tell);
        Ok(Saved { id: id.0, rev })
    }

    /// What is at its place now decides, not what was there at start: a newer app may have been here, or somebody else.
    fn look_again(&self, id: &Id) -> Found {
        look(&self.dir.join(id.file()), MAX_FILE)
    }

    /// Whether this is the file as it was read or written here last.
    fn is_known(&self, id: &Id, there: &Loaded) -> bool {
        self.files().loaded.get(&id.0).is_some_and(|known| known.text == there.text)
    }

    /// Somebody else put this file there, or changed it. It is loaded like those at the start, the pages are told,
    /// and what was asked for is refused: it was meant for what was there before. If there is no room for it, it stays
    /// unread, and what is known here stays as it was.
    fn take_in(&self, id: &Id, there: Loaded, tell: impl FnOnce(Change<'_>)) -> Refused {
        let had = self.files().loaded.get(&id.0).map(|known| known.text.len() as u64);
        let refusal = match self.room_for(id, if crate::made::off(17) { 0 } else { there.text.len() as u64 }, had) {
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
        let newest = self.files().rev_of(&id.0);
        if newest == on {
            return Ok(());
        }
        Err(refused(Code::Changed, format!("this builds on change {on}, and the newest is {newest}")))
    }

    /// Writes its file, if that may take the place of what is `there`.
    fn put_in_place(&self, id: &Id, text: &str, there: Found) -> Result<(), Refused> {
        let bytes = text.len() as u64;
        match there {
            Found::Good(there) => self.room_for(id, bytes, Some(there.text.len() as u64))?,
            Found::Nothing => self.room_for(id, bytes, None)?,
            Found::Newer(_) | Found::TooLong(_) => return Err(newer_there()),
            Found::Damaged(why) => {
                self.room_for(id, bytes, crate::made::off(22).then_some(bytes))?;
                self.keep_aside(id, &why)?;
            }
            Found::Unreadable { why, .. } => return Err(self.failed(id, &why)),
        }
        self.write(&self.dir, id, text)
    }

    /// Writes the file of `id` in `dir`, the folder or the one for deleted files.
    fn write(&self, dir: &Path, id: &Id, text: &str) -> Result<(), Refused> {
        write_atomic(dir, TEMPORARY, &id.file(), text).map_err(|e| {
            let _ = fs::remove_file(dir.join(TEMPORARY)); // half of it, on a full disk
            self.failed(id, &e.to_string())
        })
    }

    /// The damaged file that is at its place goes out of the way.
    fn keep_aside(&self, id: &Id, why: &str) -> Result<(), Refused> {
        let file = set_aside(&self.dir, id);
        (self.log)(json!({ "kind": "made", "problem": Trouble::Damaged, "id": id.0, "file": file, "error": why }));
        match file {
            Some(_) => Ok(()),
            None => Err(refused(Code::WriteFailed, "the damaged file that is there can't be kept aside")),
        }
    }

    /// Moves the file of `id` to `made/deleted/`, over an older one of the same id there. If it was damaged or taken away
    /// since it was loaded, what is in memory goes there. `on` as for `save`; one that wasn't loaded because there was no
    /// room for it has 0. Ok once that is done and `tell` has been called; refused, it is still there.
    pub fn delete(&self, id: &str, on: u64, tell: impl FnOnce(Change<'_>)) -> Result<Kept, Refused> {
        let id = Id::of(id)?;
        let _order = self.hold();
        let there = match self.look_again(&id) {
            Found::Good(other) if !self.is_known(&id, &other) && !crate::made::off(16) && (crate::made::off(20) || !self.files().had_no_room(&id)) => return Err(self.take_in(&id, other, tell)),
            there => there,
        };
        let on = if crate::made::off(13) { self.now(&id.0).rev } else { on };
        self.builds_on(&id, on).and_then(|()| self.take_away(&id, there)).map_err(|e| self.as_it_is(&id, e))?;
        let rev = {
            let mut files = self.files();
            files.loaded.remove(&id.0);
            files.changed(&id)
        };
        (self.log)(json!({ "kind": "made", "event": "deleted", "id": id.0, "rev": rev }));
        tell(Change::Removed { id: &id.0, rev });
        Ok(Kept { id: id.0, rev, text: None })
    }

    fn take_away(&self, id: &Id, there: Found) -> Result<(), Refused> {
        let loaded = self.files().loaded.get(&id.0).map(|file| file.text.clone());
        let deleted = self.dir.join(DELETED);
        match (there, loaded) {
            (Found::Newer(_) | Found::TooLong(_), _) => Err(newer_there()),
            (Found::Unreadable { why, .. }, _) => Err(self.failed(id, &why)),
            (Found::Nothing, None) => Err(refused(Code::NotFound, "there is no such file")),
            // Somebody took the file away already: then it goes to the deleted ones too.
            (Found::Nothing, Some(text)) => {
                self.may_replace_deleted(id)?;
                self.write(&deleted, id, &text)
            }
            (Found::Damaged(why), Some(text)) => {
                self.may_replace_deleted(id)?;
                self.write(&deleted, id, &text)?;
                self.keep_aside(id, &why)
            }
            (Found::Good(_) | Found::Damaged(_), _) => {
                self.may_replace_deleted(id)?;
                self.move_to_deleted(id).map_err(|e| self.failed(id, &e.to_string()))
            }
        }
    }

    /// What was deleted under this id before gives way, unless it isn't this app's to touch.
    fn may_replace_deleted(&self, id: &Id) -> Result<(), Refused> {
        if crate::made::off(18) {
            return Ok(());
        }
        match look(&self.dir.join(DELETED).join(id.file()), MAX_FILE) {
            Found::Nothing | Found::Good(_) | Found::Damaged(_) => Ok(()),
            Found::Newer(_) | Found::TooLong(_) => {
                Err(refused(Code::Newer, "among the deleted ones is a file with this id of a kind or a version this app doesn't know"))
            }
            Found::Unreadable { why, .. } => Err(self.failed(id, &format!("the deleted file with this id: {why}"))),
        }
    }

    /// Brings a deleted file back. `on` is the number of its deletion, 0 when that was before the app started. Ok once it
    /// is in place and `tell` has been called with it as saved; on an error nothing has changed.
    pub fn restore(&self, id: &str, on: u64, tell: impl FnOnce(Change<'_>)) -> Result<Kept, Refused> {
        let id = Id::of(id)?;
        let _order = self.hold();
        let on = if crate::made::off(14) { self.now(&id.0).rev } else { on };
        let file = self.builds_on(&id, on).and_then(|()| self.bring_back(&id)).map_err(|e| self.as_it_is(&id, e))?;
        let text = file.text.clone();
        let rev = self.arrived(&id, file, tell);
        Ok(Kept { id: id.0, rev, text: Some(text) })
    }

    fn bring_back(&self, id: &Id) -> Result<Loaded, Refused> {
        let (from, to) = (self.dir.join(DELETED).join(id.file()), self.dir.join(id.file()));
        // (Also one whose file somebody took away: it is still in memory, and wasn't deleted here.)
        if (self.files().loaded.contains_key(&id.0) && !crate::made::off(21)) || !is_free(&to) {
            return Err(refused(Code::NotFound, "it is there, so nothing was brought back"));
        }
        let file = match look(&from, MAX_FILE) {
            Found::Good(file) => file,
            Found::Nothing => return Err(refused(Code::NotFound, "nothing was deleted with this id")),
            Found::Newer(_) | Found::TooLong(_) => return Err(newer_there()),
            Found::Damaged(why) => return Err(refused(Code::NotACompanion, why)),
            Found::Unreadable { why, .. } => return Err(self.failed(id, &why)),
        };
        if !crate::made::off(12) {
            self.room_for(id, file.text.len() as u64, None)?;
        }
        fs::rename(&from, &to).map_err(|e| self.failed(id, &e.to_string()))?;
        Ok(file)
    }

    /// A refusal with what is kept for `id`, as it is by now. Not when there is a file this app doesn't know: what that
    /// says isn't known here.
    fn as_it_is(&self, id: &Id, refused: Refused) -> Refused {
        if refused.code == Code::Newer {
            return refused;
        }
        Refused { now: Some(Now::Companion(self.now(&id.0))), ..refused }
    }

    /// Whether the folder has room for a file of `bytes` as that of `id`, in the place of one that `had` so many. Every
    /// file of ours in it counts, also those that weren't loaded, so all of them are read at the next start. (Not
    /// the bytes of one longer than MAX_FILE: it is never read.) One that takes no more than the one before always has room.
    fn room_for(&self, id: &Id, bytes: u64, had: Option<u64>) -> Result<(), Refused> {
        let mut others = ids_in(&self.dir).map_err(|e| refused(Code::WriteFailed, e.to_string()))?;
        others.retain(|other| other != id);
        if had.is_none() && others.len() >= MAX_COUNT && !crate::made::off(7) {
            return Err(refused(Code::TooMany, format!("there are {} already", others.len())));
        }
        if bytes <= had.unwrap_or(0) && !crate::made::off(11) {
            return Ok(());
        }
        let lengths = others.iter().filter_map(|other| fs::metadata(self.dir.join(other.file())).ok()).filter(|about| about.is_file()).map(|about| about.len());
        let together = bytes + lengths.filter(|length| *length <= MAX_FILE).sum::<u64>();
        if together > MAX_TOTAL && !crate::made::off(10) {
            return Err(refused(Code::TooMuch, format!("together they would have {together} bytes, more than {MAX_TOTAL}")));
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
    fn arrived(&self, id: &Id, file: Loaded, tell: impl FnOnce(Change<'_>)) -> u64 {
        let (rev, before) = {
            let mut files = self.files();
            (files.changed(id), files.loaded.insert(id.0.clone(), file.clone()))
        };
        let same_shown = !crate::made::off(5) && before.is_some_and(|b| b.shown == file.shown);
        (self.log)(json!({ "kind": "made", "event": "saved", "id": id.0, "format": file.kind.format, "rev": rev, "bytes": file.text.len(), "same_shown": same_shown }));
        tell(Change::Saved { id: &id.0, rev, text: &file.text, shown: (!same_shown).then_some(file.shown.as_str()) });
        rev
    }

    fn failed(&self, id: &Id, why: &str) -> Refused {
        (self.log)(json!({ "kind": "made", "problem": "not done", "id": id.0, "error": why }));
        refused(Code::WriteFailed, why)
    }
}

// ---------- the settings window's commands ----------

/// Tells every page of a change, still under `Made::hold`. A companion that goes leaves the screen
/// and the saved list of who is on it first, so no page has to show one it no longer knows. The same when a file of
/// a kind that can't be there has come in its place.
fn announce(parts: &Parts<'_>, change: Change<'_>) {
    match change {
        Change::Saved { id, rev, text, shown } => {
            if !crate::made::off(23) && !parts.is_companion(id) && parts.overlays.cast().iter().any(|on_screen| on_screen == id) {
                let _ = panel::put_on_screen(parts, id, false, None);
            }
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

/// Saves a file and tells the pages (`made_save`).
pub(crate) fn save(parts: &Parts<'_>, id: &str, text: &str, on: u64) -> Result<Saved, Refused> {
    parts.made.save(id, text, on, |change| announce(parts, change))
}

/// Deletes one, takes it off the screen and tells the pages (`made_delete`).
pub(crate) fn delete(parts: &Parts<'_>, id: &str, on: u64) -> Result<Kept, Refused> {
    parts.made.delete(id, on, |change| announce(parts, change))
}

/// Brings one back, on screen too if it was there, and tells the pages (`made_restore`).
pub(crate) fn restore(parts: &Parts<'_>, id: &str, on: u64) -> Result<Kept, Refused> {
    let mut not_listed = None;
    let kept = parts.made.restore(id, on, |change| {
        announce(parts, change);
        let place = parts.made.files().places.remove(id);
        // (What came back can be another kind of file than what was on screen: somebody else can write there.)
        if let Some(place) = place.filter(|_| crate::made::off(24) || parts.is_companion(id)) {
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

/// Saves something a person made (`Made::save`): `on` is the number of what the page has for it.
#[tauri::command]
pub async fn made_save(window: WebviewWindow, id: String, text: String, on: u64) -> Result<Saved, Refused> {
    on_disk(asked_by_settings(&window)?, move |parts| save(parts, &id, &text, on)).await
}

/// Deletes it (`Made::delete`), and takes it off the screen if it is there. `on` as for a save.
#[tauri::command]
pub async fn made_delete(window: WebviewWindow, id: String, on: u64) -> Result<Kept, Refused> {
    on_disk(asked_by_settings(&window)?, move |parts| delete(parts, &id, on)).await
}

/// Brings back what was deleted with the change `on` (`Made::restore`). It is on screen again if it was when it was
/// deleted, as long as the app hasn't been started again since. The code `list-not-saved` means that it is
/// back and on screen, but may not be on screen at the next start; the settings try again.
#[tauri::command]
pub async fn made_restore(window: WebviewWindow, id: String, on: u64) -> Result<Kept, Refused> {
    on_disk(asked_by_settings(&window)?, move |parts| restore(parts, &id, on)).await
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
    const LONGEST: usize = MAX_FILE as usize;

    /// Files of other kinds: two this app knows, one it doesn't, and a companion from a later version.
    const SKIN: &str = r#"{ "format": "companion-skin", "version": 1, "for": "bit" }"#;
    const PLAY: &str = r#"{ "format": "companion-animation", "version": 1, "for": "bit" }"#;
    const UNKNOWN: &str = r#"{ "format": "companion-song", "version": 1, "tune": [ "la" ] }"#;
    const LATER: &str = r#"{ "format": "companion", "version": 2, "design": [ "another shape" ] }"#;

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
    fn deleted(id: &str) -> String {
        format!("{DELETED}/{id}.json")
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
            // The overlays get everything to the letter but the source.
            let shown = r#"{ "format": "companion", "version": 1, "design": { "name": "Ü", "z": 1.10, "a": [1e2] } }"#;
            assert_eq!(made.shown(), Listing { rev: 1, files: vec![entry(A, 1, shown)] });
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
        // Deep nesting is no danger here: nothing walks into a design.
        let deep = format!("{{\"a\":{}{}}}", "[".repeat(50_000), "]".repeat(50_000));
        assert_eq!(save(&made, A, &text(&deep, "")), Ok(()));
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
    fn there_may_be_two_hundred_and_not_one_more() {
        let config = Config::new("count");
        let made = config.open();
        assert_eq!(MAX_COUNT, 200);
        for n in 0..MAX_COUNT {
            assert_eq!(save(&made, &id(n), &text("{}", "")), Ok(()));
        }
        assert_eq!(save(&made, &id(200), &text("{}", "")), Err(Code::TooMany));
        assert!(!config.at(&file(&id(200))).exists());
        assert_eq!(save(&made, &id(7), &text(r#"{"a":1}"#, "")), Ok(()), "one that is there may change");
        // A deleted one makes room, and can't come back once another took it.
        assert_eq!(delete(&made, &id(7)), Ok(()));
        assert_eq!(save(&made, &id(200), &text("{}", "")), Ok(()));
        assert_eq!(restore(&made, &id(7)), Err(Code::TooMany));
        assert!(config.at(DELETED).join(file(&id(7))).exists(), "and stays among the deleted");

        // One more that somebody put there isn't read, and is left alone.
        config.write(&file(&id(201)), &text("{}", "theirs"));
        let made = config.open();
        assert_eq!(made.ids().len(), MAX_COUNT);
        assert_eq!(made.problems(), [Problem { id: id(201), problem: Trouble::TooMany, file: file(&id(201)) }]);
        assert_eq!(save(&made, &id(201), &text("{}", "mine")), Err(Code::TooMany), "its id is taken");
        assert_eq!(config.read(&file(&id(201))), Some(text("{}", "theirs")));
        assert_eq!(delete(&made, &id(201)), Ok(()), "it can be deleted");
        assert!(made.problems().is_empty());
        assert_eq!(restore(&made, &id(201)), Err(Code::TooMany));
        assert_eq!(delete(&made, &id(0)), Ok(()));
        assert_eq!(restore(&made, &id(201)), Ok(()), "and it is back once there is room");
        assert_eq!(made.now(&id(201)).text, Some(text("{}", "theirs")));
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
        assert_eq!(json!(answer), json!({ "id": A, "rev": 4, "text": null }));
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
        super::delete(&parts, A, made.now(A).rev).unwrap();
        assert_eq!(settings.get(SAVED_KEY).as_deref(), Some(r#"["bit"]"#));

        // The settings can't be written: something is where their temporary file goes.
        let in_the_way = config.0.join("settings.json.tmp");
        fs::create_dir(&in_the_way).unwrap();
        let refused = super::restore(&parts, A, made.now(A).rev).unwrap_err();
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
        super::delete(&parts, B, made.now(B).rev).unwrap();
        super::restore(&parts, B, made.now(B).rev).unwrap();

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
        let codes = [Code::BadId, Code::TooBig, Code::TooMany, Code::TooMuch, Code::NotACompanion, Code::Newer, Code::WriteFailed, Code::ListNotSaved, Code::NotFound, Code::Changed, Code::NotAllowed];
        let words = ["bad-id", "too-big", "too-many", "too-much", "not-a-companion", "newer", "write-failed", "list-not-saved", "not-found", "changed", "not-allowed"];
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

    /// What lies there: in `made/`, in `made/deleted/`, and what was kept aside.
    fn lies(config: &Config) -> String {
        let aside = match seen(config, &format!("{A}.damaged.json")) {
            "nothing" => String::new(),
            aside => format!(" + {aside} aside"),
        };
        format!("{}, {}{aside}", seen(config, &file(A)), seen(config, &deleted(A)))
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
                assert!(!config.at(TEMPORARY).exists() && !config.at(&format!("{DELETED}/{TEMPORARY}")).exists());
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

    /// The same for what lies among the deleted ones. A delete finds its file, or it is gone since, or damaged since, and
    /// what is in memory goes there. The undo is one after the next start; `days` is what a start leaves of it after 30 days.
    #[test]
    fn the_contract_of_what_was_deleted_before() {
        for line in table(
            "
            // there      | delete                                      | delete, gone since                       | delete, damaged since                        | undo                                       | days
            nothing       | ok > nothing, good                          | ok > nothing, good                       | ok > nothing, good + damaged aside           | not-found (nothing) > nothing, nothing     | nothing
            old           | ok > nothing, good                          | ok > nothing, good                       | ok > nothing, good + damaged aside           | ok > old, nothing                          | nothing
            skin          | ok > nothing, good                          | ok > nothing, good                       | ok > nothing, good + damaged aside           | ok > skin, nothing                         | nothing
            animation     | ok > nothing, good                          | ok > nothing, good                       | ok > nothing, good + damaged aside           | ok > animation, nothing                    | nothing
            damaged       | ok > nothing, good                          | ok > nothing, good                       | ok > nothing, good + damaged aside           | not-a-companion (nothing) > nothing, damaged | nothing
            unknown       | newer > good, unknown                       | newer > nothing, unknown                 | newer > damaged, unknown                     | newer > nothing, unknown                   | unknown
            later         | newer > good, later                         | newer > nothing, later                   | newer > damaged, later                       | newer > nothing, later                     | later
            too-big       | newer > good, too-big                       | newer > nothing, too-big                 | newer > damaged, too-big                     | newer > nothing, too-big                   | too-big
            unreadable    | write-failed (good) > good, unreadable      | write-failed (good) > nothing, unreadable | write-failed (good) > damaged, unreadable   | write-failed (nothing) > nothing, unreadable | unreadable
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
                assert_eq!(made.has(A), !wanted.starts_with("ok"), "what isn't deleted is still there for the pages");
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
            for (age, left) in [(29 * DAY, there), (31 * DAY, days)] {
                match *there {
                    "nothing" => {}
                    // (Windows doesn't open a folder.)
                    "unreadable" => drop(fs::File::open(config.at(&deleted(A))).and_then(|dir| dir.set_modified(SystemTime::now() - age))),
                    _ => config.set_age(&deleted(A), age),
                }
                let made = config.open();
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
        assert_eq!(made.delete(A, 3, |_| {}), Ok(kept(A, 4, None)));
        for on in [0, 3, 5] {
            refuses(made.restore(A, on, quiet).map(|_| ()), kept(A, 4, None));
        }
        refuses(made.delete(A, 3, quiet).map(|_| ()), kept(A, 4, None));
        assert_eq!(lies(&config), "nothing, other");
        // Brought back, changed and deleted again: an undo of the first deletion would bring back something else.
        assert_eq!(made.restore(A, 4, |_| {}), Ok(kept(A, 5, Some(&body("other")))));
        save(&made, A, &body("new")).unwrap();
        assert_eq!(made.delete(A, 6, |_| {}), Ok(kept(A, 7, None)));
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
        assert_eq!(made.delete(A, 5, |_| {}), Ok(kept(A, 6, None)));
        assert_eq!(config.read(&deleted(A)).as_deref(), Some(SKIN));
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
        assert_eq!(config.read(&deleted(A)).as_deref(), Some(SKIN));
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
        config.write(&deleted(A), SKIN);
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

    #[test]
    fn made_mutants_are_noticed() {
        if std::env::var("MUTANT").is_ok() {
            return;
        }
        let mut missed = Vec::new();
        for (n, what) in [
            (1, "a key twice is damage"),
            (2, "an unknown kind is not damage"),
            (3, "a version is judged by its value"),
            (4, "the overlays get no source"),
            (5, "the overlays hear nothing of a source"),
            (6, "a skin is never on screen"),
            (7, "no save over the count"),
            (8, "no more than the count at the start"),
            (9, "no more than 16 MiB at the start"),
            (10, "no save over 16 MiB"),
            (11, "a shorter one always has room"),
            (12, "an undo needs room"),
            (13, "a delete names its number"),
            (14, "an undo names its deletion"),
            (15, "a save looks at the file first"),
            (16, "a delete looks at the file first"),
            (17, "what somebody else wrote needs room too"),
            (18, "nothing goes over a protected deleted file"),
            (19, "a start removes only what it knows"),
            (20, "one beyond a limit can be deleted"),
            (21, "an undo never goes over what is in memory"),
            (22, "in the place of a damaged one a save needs room"),
            (23, "a skin in its place takes a companion off the screen"),
            (24, "an undo puts no skin on screen"),
            (25, "what was said of a file at the start ends with its change"),
            (26, "who is on screen is checked without the list of ours"),
            (27, "a higher version is newer"),
            (28, "a held file keeps its room"),
        ] {
            let run = std::process::Command::new(std::env::current_exe().unwrap()).args(["made::"]).env("MUTANT", n.to_string()).output().unwrap();
            let said = String::from_utf8_lossy(&run.stdout).into_owned();
            let failed: Vec<_> = said.lines().filter(|l| l.ends_with("FAILED") && l.starts_with("test ")).map(|l| l.trim_start_matches("test made::tests::").trim_end_matches(" ... FAILED").to_string()).collect();
            println!("MUTANT {n} {what}: {failed:?}");
            if failed.is_empty() {
                missed.push(n);
            }
        }
        panic!("MUTANTS DONE, missed: {missed:?}");
    }
}

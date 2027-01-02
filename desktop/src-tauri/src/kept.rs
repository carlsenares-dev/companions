//! A folder of files that a person made, one for each id, `<id>.json`, and all that can become of one of them (`Store`).
//! There are two such folders: the companions, skins and animations (`made.rs`), and the drawings a person still works on
//! (`drafts.rs`). What a file of theirs is, their limits and who hears of a change is said there (`File`). Each has
//! numbers and an order of its own: nothing in one waits for the other.
//!
//! - Only this module reads and writes there. A page names a file by its id (`my-` and 12 of `a-z0-9`), and a
//!   file's name is built from nothing but an id that passed that test (`Id`).
//! - A file of a kind or a version this app doesn't know (`Newer`), or longer than a file may be, stays exactly as it is,
//!   also among the deleted. Only erase_problem can unlink the particular entry a person confirmed.
//! - A file is written whole into a temporary file that then replaces it. `save` answers once it is in
//!   place, or says why it isn't (`Refused`).
//! - A damaged file is kept aside as `<id>.damaged.json` and the rest goes on. Files with other names are none of ours.
//! - Nothing beyond the limits is read into memory: at the start the files are read in the order of their ids, each that
//!   still fits. The others are named (`problems`) and stay where they are, and nothing is saved under their ids.
//! - A deleted one goes to the folder `deleted/` in it, from where `restore` brings it back. If its file was damaged or
//!   taken away while the app ran, the text in memory goes there.
//!   Every deletion has a file of its own there, `<id>.<number>.json`, whose number says
//!   which was the last (`Which`), up to MOST_OF_ONE of an id. `deleted` lists them.
//!   A drawing that was used isn't a deleted one: its companion has it. In case that changed meanwhile it is kept
//!   there too, as `<id>.<number>-used.json`, but only the last one of an id, beside those MOST_OF_ONE and not listed.
//! - A deleted one goes for good at a start that finds it older than 30 days, if one at least 7 days before found that too:
//!   a clock that is wrong once removes nothing (`clear_deleted`). Its file's time says when it was deleted.
//! - Nothing here panics: a panic would end the whole app.
//!
//! Every change has a number, `rev`, higher than that of every change before it, for all files of the folder together: one
//! that is saved, deleted or brought back. The numbers count from the start of the app; the files that are there get the
//! first ones. Each event, each answer and the list a page starts with carry it, and a page takes only what has a higher
//! number than what it has. So it doesn't matter in which order an answer and an event reach it: a long text's event comes
//! well after its short answer. `save`, `delete` and `restore` name the number they build on, and are refused with
//! `changed` if that isn't the newest.
//!
//! Other programs can write there too. So `save` and `delete` look at the file first: when it isn't what was read or
//! written here last, it is loaded and told as a change like any other, and what was asked for is refused with `changed`.
//! The same for one that is there and wasn't loaded at the start, because the folder couldn't be listed then.
//!
//! Changes come one at a time, and the pages are told of each before the next one starts (`tell`). Who holds
//! `Store::hold` keeps them from coming. The list in memory is locked last and only for a moment.

use std::cmp::Reverse;
use std::collections::{BTreeMap, BTreeSet};
use std::ffi::OsStr;
use std::fs;
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, SystemTime};

use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};

use crate::panel::OnScreen;
use crate::settings::{clear_temporaries, open_regular, patiently, read_bounded, read_bounded_bytes, write_atomic, write_new_atomic_bytes, Log};

/// The folder in it for deleted files.
pub(crate) const DELETED: &str = "deleted";
/// How long a deleted file is kept.
pub(crate) const KEEP_DELETED: Duration = Duration::from_secs(30 * 24 * 60 * 60);
/// How many deleted ones of one id are kept, of those that can be brought back. One more, and the oldest goes.
const MOST_OF_ONE: usize = 20;
/// What a start found older than that is written down in this file among the deleted (`Note`), and goes at one that comes at
/// least so much later.
const NOTES: &str = "too-old.json";
const NOTED_FOR: Duration = Duration::from_secs(7 * 24 * 60 * 60);
/// More than all notes ever have, in bytes: what is longer isn't read.
const MAX_NOTES: u64 = 8 * 1024 * 1024;
/// How many deleted files a page gets at once, and how many bytes of text in all (`Store::deleted`).
const MOST_DELETED: usize = 50;
const MOST_DELETED_BYTES: u64 = 4 * 1024 * 1024;
/// How many damaged files of one id are kept aside. One more stays where it is.
const MAX_ASIDE: usize = 20;

/// The limits of a folder that names no others (`Limits`): a file's length in bytes (as in `engine/made-file.js`), and how
/// many files there may be: as many as a person can add companions (`MOST_MADE` in `engine/made-file.js`).
pub const MAX_FILE: usize = 256 * 1024;
pub const MAX_COUNT: usize = 50;

// ---------- what differs from one folder to the next ----------

/// A good file as it is kept in memory, and what is so for every file of its folder.
pub(crate) trait File: Clone {
    /// The `kind` of its lines in the log.
    const LOG: &'static str;
    /// Why a text that isn't one of these is refused.
    const WRONG: Code;
    const LIMITS: Limits = Limits { file: MAX_FILE as u64, count: MAX_COUNT, total: None };

    /// The one test for every text, from a page or from a file.
    fn examine(text: &str) -> Content<Self>;

    /// The whole of it.
    fn text(&self) -> &str;

    /// Why this one, which somebody else left there, is kept aside when `next` takes its place. Else it is written over.
    fn kept_aside_for(&self, _next: &Self) -> Option<&'static str> {
        None
    }

    /// What the log says besides when it is in place. `before`: the one it took the place of.
    fn notes(&self, _before: Option<&Self>) -> Map<String, Value> {
        Map::new()
    }
}

/// In bytes of UTF-8: of a file, how many files there may be, and of all together, if that has a limit. The files in the
/// folder count, not the deleted ones.
pub(crate) struct Limits {
    pub file: u64,
    pub count: usize,
    pub total: Option<u64>,
}

/// After checking the version, count containers just as the page does, before
/// taking out the source for an overlay. The JSON has already been parsed.
pub(crate) fn too_deep(text: &str) -> bool {
    let (mut depth, mut quoted, mut escaped) = (0usize, false, false);
    for byte in text.bytes() {
        match byte {
            _ if escaped => escaped = false,
            b'\\' if quoted => escaped = true,
            b'"' => quoted = !quoted,
            _ if quoted => {}
            b'{' | b'[' => {
                depth += 1;
                if depth > 64 {
                    return true;
                }
            }
            b'}' | b']' => depth = depth.saturating_sub(1),
            _ => {}
        }
    }
    false
}

/// What a text is.
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum Content<F> {
    /// Of a kind and a version this app knows.
    Good(F),
    /// Whole, but of a kind or a version this app doesn't know.
    Newer,
    Damaged(String),
}

/// What changed, for whoever tells the pages.
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum Change<'a, F> {
    /// Its file is in place. `before`: the one the pages knew until now.
    Saved { id: &'a str, rev: u64, file: &'a F, before: Option<&'a F> },
    /// Its file is gone from the folder.
    Removed { id: &'a str, rev: u64 },
}

// ---------- answers ----------

/// Why something was not done, for the page (`{ "code": "too-big", "message": "…" }`).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Code {
    /// Not the id of something a person made.
    BadId,
    /// The text is longer than a file may be (`Limits`).
    TooBig,
    /// There are as many files as there may be already.
    TooMany,
    /// All files together would be longer than they may be.
    TooMuch,
    /// Not a JSON object with a format and a version, or with a key twice.
    NotACompanion,
    /// Not a draft: a JSON object with its format, a version and a source.
    NotADraft,
    /// The text, or the file that is there, is of a kind or a version this app doesn't know.
    Newer,
    /// The file could not be checked this time.
    Unreadable,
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
    // The rest only when a file is saved where the person said (`save_as.rs`).
    /// That place is no file and can't become one: a link, a folder or a device.
    BadPlace,
    /// There is no room left for it.
    NoSpace,
    /// The app may not write there.
    NoRights,
    /// The folder is gone: its disk was taken out, or somebody else deleted it.
    PlaceGone,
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

/// What a refusal says is so now: what is kept under the id (also of a draft), or who is on screen.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(untagged)]
pub enum Now {
    Companion(Kept),
    Screen(OnScreen),
}

pub(crate) fn refused(code: Code, message: impl Into<String>) -> Refused {
    Refused { code, message: message.into(), now: None }
}

pub(crate) fn newer_there() -> Refused {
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
    /// Longer than a file may be, so not from this version.
    TooBig,
    /// More files than there may be: this one was not read.
    TooMany,
    /// With this one the files would be longer than they may be together: it was not read.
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

/// A problem without a change number keeps the identity of the directory entry.
#[derive(Clone, Debug, Serialize)]
pub struct ListedProblem {
    #[serde(flatten)]
    pub info: Problem,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stamp: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub companion: Option<String>,
}

#[derive(Clone, Deserialize)]
pub struct Target {
    pub file: String,
    pub stamp: Option<String>,
}

fn stamp(path: &Path) -> Option<String> {
    let meta = fs::symlink_metadata(path).ok()?;
    let time = meta.modified().ok()?;
    let tag = format!("{}:{time:?}:{:?}:{}", meta.len(), meta.created().ok(), meta.is_symlink());
    #[cfg(unix)]
    let tag = {
        use std::os::unix::fs::MetadataExt;
        format!("{tag}:{}:{}:{}:{}", meta.dev(), meta.ino(), meta.ctime(), meta.ctime_nsec())
    };
    Some(tag)
}

// Only a possible name and owner go to the menu. cleanName applies the same
// character and length limits as for any other name. Leave the other values raw.
fn problem_label(path: &Path) -> Option<(Option<String>, Option<String>)> {
    use serde_json::value::RawValue;
    type Fields<'a> = BTreeMap<String, &'a RawValue>;
    if !fs::symlink_metadata(path).ok()?.is_file() {
        return None;
    }
    let text = read_bounded(path, MAX_FILE as u64).ok()?;
    let fields = serde_json::from_str::<Fields>(&text).ok()?;
    let string = |map: &Fields, key: &str| serde_json::from_str::<String>(map.get(key)?.get()).ok();
    let name = |map: &Fields| string(map, "name").filter(|s| !s.trim().is_empty()).map(|s| s.chars().take(384).collect::<String>());
    let format = string(&fields, "format");
    if format.as_deref() == Some("companion-draft") {
        let own = name(&fields);
        if let Some(source) = fields.get("source").and_then(|raw| serde_json::from_str::<Fields>(raw.get()).ok()) {
            // (Of an animation with things in it, also one of the app's own companions: it's a file of its own for each.)
            if string(&source, "plan").as_deref() == Some("scene") {
                return Some((own, string(&source, "for").filter(|id| is_id(id) || is_ours(id))));
            }
            if string(&source, "plan").as_deref() == Some("animation") {
                let play = source.get("play").and_then(|raw| serde_json::from_str::<Fields>(raw.get()).ok());
                let label = own.or_else(|| play.as_ref().and_then(name))
                    .or_else(|| string(&source, "named").map(|s| s.chars().take(384).collect()));
                return Some((label, string(&source, "for").filter(|id| is_id(id))));
            }
        }
        return Some((own, None));
    }
    let part = match format.as_deref() {
        Some("companion") => "design",
        Some("companion-animation") => "play",
        Some("companion-skin") => "skin",
        Some("companion-hat") => "hat",
        Some("companion-color") => "color",
        Some("companion-block") => "block",
        Some("companion-object") => "object",
        Some("companion-scene") => "scene",
        _ => "",
    };
    let inner = fields.get(part).and_then(|raw| serde_json::from_str::<Fields>(raw.get()).ok());
    Some((inner.as_ref().and_then(name).or_else(|| name(&fields)), None))
}

fn listed_at(dir: &Path, info: Problem, tag: Option<String>) -> ListedProblem {
    let path = dir.join(&info.file);
    let (name, companion) = if matches!(info.problem, Trouble::Newer | Trouble::Damaged) && tag.is_some() && stamp(&path) == tag {
        problem_label(&path).unwrap_or_default()
    } else {
        (None, None)
    };
    // If metadata was unavailable, the first confirmation can only refresh the row.
    let stamp = (!info.file.is_empty()).then(|| tag.unwrap_or_default());
    ListedProblem { info, stamp, name, companion }
}

fn listed(dir: &Path, info: Problem) -> ListedProblem {
    let tag = stamp(&dir.join(&info.file));
    listed_at(dir, info, tag)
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

/// The same after a delete, with the number that identifies it among the deleted ones.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Gone {
    pub id: String,
    pub rev: u64,
    pub text: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub which: Option<String>,
}

/// One that was deleted and can be brought back: `at` is when that was, in ms since 1970, from which its 30 days count,
/// `rev` the number of its deletion, 0 when that was before the app started, and `which` names it for `restore`: there can be
/// several of one id.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct DeletedEntry {
    pub id: String,
    pub rev: u64,
    pub text: String,
    pub at: u64,
    pub which: String,
}

/// What was deleted, the newest first. `more`: there are older ones too, which weren't looked into.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Deleted {
    pub all: Vec<DeletedEntry>,
    pub more: bool,
}

// ---------- an id ----------

/// Whether this is the id of something a person made: `my-` and 12 of `a-z0-9`. (No companion of the app's
/// own has such an id.)
pub fn is_id(id: &str) -> bool {
    id.strip_prefix("my-").is_some_and(|rest| rest.len() == 12 && rest.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit()))
}

/// Whether it can be the id of one of the app's own companions (`isForSome` in `engine/own-file.js`), not the word for all of them.
fn is_ours(id: &str) -> bool {
    id != "everyone" && !is_id(id) && id.len() <= 24 && id.starts_with(|c: char| c.is_ascii_lowercase())
        && id.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

/// An id that passed the test: the only thing a file's name is built from.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub(crate) struct Id(String);

impl Id {
    pub(crate) fn of(id: &str) -> Result<Id, Refused> {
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

    pub(crate) fn file(&self) -> String {
        format!("{}.json", self.0)
    }

    /// The name of its damaged file: the first, the second, ...
    pub(crate) fn damaged_file(&self, n: usize) -> String {
        numbered(&format!("{}.damaged", self.0), n)
    }
}

/// Which deletion of its id a file among the deleted is from: the later one is the higher one. For a page it is a word.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
enum Which {
    /// By an older version of the app, which had one place for each id, `<id>.json`. It counts as the first of its id.
    Unnumbered,
    /// When that was in ms since 1970, or more, so that no two have the same and none is lower than one before. And
    /// whether it is a drawing that was used (USED).
    Number(u64, bool),
}

/// How many digits a number has in a file's name, with zeros before it, and the word for one without.
const DIGITS: usize = 16;
const HIGHEST: u64 = 9_999_999_999_999_999;
const UNNUMBERED: &str = "unnumbered";
/// What follows the number of a drawing that was used.
const USED: &str = "-used";

impl Which {
    fn of(word: &str) -> Option<Which> {
        if word == UNNUMBERED { Some(Which::Unnumbered) } else { Which::of_digits(word) }
    }

    fn of_digits(word: &str) -> Option<Which> {
        let (digits, used) = word.strip_suffix(USED).map_or((word, false), |digits| (digits, true));
        let number = digits.len() == DIGITS && digits.bytes().all(|b| b.is_ascii_digit());
        number.then(|| digits.parse().ok()).flatten().map(|number| Which::Number(number, used))
    }

    fn used(self) -> bool {
        matches!(self, Which::Number(_, true))
    }

    fn word(self) -> String {
        match self {
            Which::Unnumbered => UNNUMBERED.into(),
            Which::Number(number, used) => format!("{number:0DIGITS$}{}", if used { USED } else { "" }),
        }
    }
}

/// A file among the deleted, by what its name says. (An id has no dot, so none looks like one with a number.)
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
struct DeletedFile {
    id: Id,
    which: Which,
}

impl DeletedFile {
    /// From a file's name, if it is one of ours.
    fn of_file(name: &OsStr) -> Option<DeletedFile> {
        let stem = name.to_str()?.strip_suffix(".json")?;
        let (id, which) = match stem.split_once('.') {
            None => (stem, Which::Unnumbered),
            Some((id, digits)) => (id, Which::of_digits(digits)?),
        };
        Some(DeletedFile { id: Id::of(id).ok()?, which })
    }

    fn file(&self) -> String {
        match self.which {
            Which::Unnumbered => self.id.file(),
            Which::Number(..) => format!("{}.{}.json", self.id.0, self.which.word()),
        }
    }
}

// ---------- the folder ----------

/// What is at an id's place in the folder, or in the one for deleted files.
enum Found<F> {
    Nothing,
    Good(F),
    /// This many bytes of a kind or a version this app doesn't know.
    Newer(u64),
    /// It has more bytes than were to be read: at least this many.
    TooLong(u64),
    Damaged(String),
    /// Something is there that can't be read: left alone. `for_now`: maybe a moment later, since
    /// another program may hold it. It has this many bytes, as far as that is known.
    Unreadable { why: String, for_now: bool, bytes: u64 },
}

impl<F: File> Found<F> {
    fn may_pass(&self) -> bool {
        matches!(self, Found::Unreadable { for_now: true, .. })
    }

    /// What it takes of the limit for all together at the start.
    fn bytes(&self) -> u64 {
        match self {
            Found::Good(file) => file.text().len() as u64,
            Found::Newer(bytes) | Found::Unreadable { bytes, .. } => *bytes,
            // Not read, or on its way out of the folder.
            Found::Nothing | Found::TooLong(_) | Found::Damaged(_) => 0,
        }
    }
}

/// Looks at a file, and reads it if it has no more bytes than a file may have, and no more than `room`.
fn look<F: File>(path: &Path, room: u64) -> Found<F> {
    let most = F::LIMITS.file.min(room);
    let never = |why: &str| Found::Unreadable { why: why.into(), for_now: false, bytes: 0 };
    let not_now = |e: io::Error, bytes| Found::Unreadable { why: e.to_string(), for_now: true, bytes };
    let file = match open_regular(path) {
        Ok(file) => file,
        Err(e) if e.kind() == io::ErrorKind::InvalidInput => return never("not a file"),
        Err(e) if e.kind() == io::ErrorKind::NotFound => return if is_free(path) { Found::Nothing } else { never("a link to nothing") },
        // It can't be opened just now, but its length is known: it keeps its room, or has none anyway.
        Err(e) => match fs::metadata(path).map_or(0, |about| about.len()) {
            length if length > most => return Found::TooLong(length),
            length => return not_now(e, length),
        },
    };
    let length = match file.metadata() {
        Ok(about) => about.len(),
        Err(e) => return not_now(e, 0),
    };
    if length > most {
        return Found::TooLong(length);
    }
    // (It can have grown since: one byte more than it may have is enough to know.)
    let mut bytes = Vec::new();
    if let Err(e) = file.take(most + 1).read_to_end(&mut bytes) {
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
    match F::examine(&text) {
        Content::Good(file) => Found::Good(file),
        Content::Newer => Found::Newer(length),
        Content::Damaged(why) => Found::Damaged(why),
    }
}

/// What is at the places of `ids`, in their order: each file is read that still fits into the limit for all together.
/// Those that can't be read just now keep their room and are tried again, all of them together: the start waits no longer
/// for many than for one.
fn look_at_all<F: File>(dir: &Path, ids: &[Id]) -> Vec<Found<F>> {
    let mut all: Vec<Option<Found<F>>> = ids.iter().map(|_| None).collect();
    patiently(
        || {
            for (n, id) in ids.iter().enumerate() {
                if all[n].as_ref().is_none_or(Found::may_pass) {
                    all[n] = None;
                    let taken: u64 = all.iter().flatten().map(Found::bytes).sum();
                    all[n] = Some(look(&dir.join(id.file()), F::LIMITS.total.map_or(u64::MAX, |total| total.saturating_sub(taken))));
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
    named_in(dir, Id::of_file)
}

/// The files among the deleted ones of `dir`, by their ids, and of each id the oldest first.
fn deleted_in(dir: &Path) -> io::Result<Vec<DeletedFile>> {
    named_in(&dir.join(DELETED), DeletedFile::of_file)
}

/// What `of` makes of the names in `dir`, sorted. Empty when the folder isn't there.
fn named_in<T: Ord>(dir: &Path, of: impl Fn(&OsStr) -> Option<T>) -> io::Result<Vec<T>> {
    let entries = match fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(e),
    };
    let mut names: Vec<T> = entries.flatten().filter_map(|entry| of(&entry.file_name())).collect();
    names.sort();
    Ok(names)
}

/// The names of all that is in a folder of files and among its deleted ones, in small letters: what of an id is left, so that what is
/// saved under it somewhere else isn't forgotten too early.
pub(crate) struct Names(Vec<String>);

impl Names {
    /// None unless both folders are there and every name in them could be read: then nobody can say what is left.
    pub(crate) fn of(dir: &Path) -> Option<Names> {
        let in_it = |dir: &Path| -> io::Result<Vec<String>> {
            fs::read_dir(dir)?.map(|entry| entry.map(|entry| entry.file_name().to_string_lossy().to_ascii_lowercase())).collect()
        };
        let mut names = in_it(dir).ok()?;
        names.extend(in_it(&dir.join(DELETED)).ok()?);
        Some(Names(names))
    }

    /// Whether nothing is left of this id. Any name with it in it is something of it, whatever else that name says: a later version
    /// may call its files something this one doesn't know.
    pub(crate) fn has_nothing_of(&self, id: &str) -> bool {
        !self.0.iter().any(|name| name.contains(id))
    }
}

/// In ms since 1970.
fn ms(at: SystemTime) -> u64 {
    at.duration_since(SystemTime::UNIX_EPOCH).unwrap_or_default().as_millis() as u64
}

/// Nothing at all has this name.
pub(crate) fn is_free(path: &Path) -> bool {
    fs::symlink_metadata(path).is_err_and(|e| e.kind() == io::ErrorKind::NotFound)
}

fn set_time(path: &Path, at: SystemTime) -> io::Result<()> {
    let mut options = fs::File::options();
    options.write(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.custom_flags(libc::O_NONBLOCK | libc::O_NOFOLLOW);
    }
    let file = options.open(path)?;
    if !file.metadata()?.is_file() {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    file.set_modified(at)
}

/// Moves a damaged file out of the way, never over one kept before; returns its new name, or none
/// when it stays where it is.
fn set_aside(dir: &Path, id: &Id) -> Option<String> {
    keep_damaged(dir, &id.file(), MAX_ASIDE, |n| id.damaged_file(n))
}

pub(crate) fn numbered(stem: &str, n: usize) -> String {
    if n == 1 { format!("{stem}.json") } else { format!("{stem}-{n}.json") }
}

/// Give the whole file another name before removing the old one. A name taken even
/// during the move is safe: hard_link never replaces it. If that fails, leave the original.
pub(crate) fn keep_damaged(dir: &Path, file: &str, limit: usize, name: impl Fn(usize) -> String) -> Option<String> {
    let from = dir.join(file);
    let kept = link_recovery(&from, dir, limit, name).ok()?;
    fs::remove_file(from).ok()?;
    Some(kept)
}

/// Publish a complete file under the first unused recovery name.
pub(crate) fn link_recovery(from: &Path, dir: &Path, limit: usize, name: impl Fn(usize) -> String) -> io::Result<String> {
    for n in 1..=limit {
        let name = name(n);
        let to = dir.join(&name);
        if !is_free(&to) {
            continue;
        }
        match fs::hard_link(from, &to) {
            Ok(()) => return Ok(name),
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(e),
        }
    }
    Err(io::Error::new(io::ErrorKind::AlreadyExists, "all recovery names are in use"))
}

/// That a start found a deleted file too old: the file's time then, and what the clock said, in ms since 1970.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
struct Note {
    at: u64,
    noted: u64,
}

impl Note {
    /// Whether it is about a file of this time, and not from a time that is still to come.
    fn holds(&self, at: SystemTime, now: SystemTime) -> bool {
        self.at == ms(at) && self.noted <= ms(now)
    }
}

/// Removes what was deleted from `dir` more than KEEP_DELETED before `now`, if it is this app's to touch or damaged, and if
/// an earlier start noted that already, NOTED_FOR ago or more. Else that is noted now: the clock can be wrong today, or was
/// when it was deleted. A file whose time can't be read, or is still to come, stays. Of an id with more than MOST_OF_ONE the
/// oldest go, too. Returns the ids of which nothing is left by this, neither their file nor a deleted one.
fn clear_deleted<F: File>(dir: &Path, now: SystemTime, log: &Log) -> Vec<String> {
    let (deleted, Ok(all)) = (dir.join(DELETED), deleted_in(dir)) else { return Vec::new() };
    // (Notes that can't be read are none.)
    let read = read_bounded(&deleted.join(NOTES), MAX_NOTES);
    let can_write = read.as_ref().err().is_none_or(|e| e.kind() == io::ErrorKind::NotFound);
    if !can_write {
        log(json!({ "kind": F::LOG, "problem": "the age notes could not be read" }));
    }
    let noted: BTreeMap<String, Note> = read.ok().and_then(|text| serde_json::from_str(&text).ok()).unwrap_or_default();
    let (mut notes, mut cleared) = (BTreeMap::new(), BTreeSet::new());
    for one in &all {
        let (name, path) = (one.file(), deleted.join(one.file()));
        let Ok(at) = fs::metadata(&path).and_then(|about| about.modified()) else { continue };
        let is_too_old = now.duration_since(at).is_ok_and(|age| age > KEEP_DELETED);
        if !is_too_old || !matches!(look::<F>(&path, u64::MAX), Found::Good(_) | Found::Damaged(_)) {
            continue;
        }
        let note = noted.get(&name).copied().filter(|note| note.holds(at, now));
        if note.is_some_and(|note| ms(now) - note.noted >= NOTED_FOR.as_millis() as u64) && clear::<F>(dir, one, log) {
            cleared.insert(&one.id);
        } else {
            notes.insert(name, note.unwrap_or(Note { at: ms(at), noted: ms(now) }));
        }
    }
    if notes != noted && can_write {
        write_notes::<F>(&deleted, &notes, log);
    }
    for of_one in all.chunk_by(|a, b| a.id == b.id) {
        for used in [false, true] {
            if thin_out::<F>(dir, of_one, used, log) {
                cleared.insert(&of_one[0].id);
            }
        }
    }
    if cleared.is_empty() {
        return Vec::new();
    }
    // (When nobody can say what is left, nothing is over.)
    let Some(names) = Names::of(dir) else { return Vec::new() };
    // (Also when the folder says less now than it did before.)
    let is_left = |one: &DeletedFile| !is_free(&deleted.join(one.file()));
    cleared.retain(|id| names.has_nothing_of(&id.0) && is_free(&dir.join(id.file())) && !all.iter().any(|one| one.id == **id && is_left(one)));
    cleared.into_iter().map(|id| id.0.clone()).collect()
}

fn write_notes<F: File>(deleted: &Path, notes: &BTreeMap<String, Note>, log: &Log) {
    let written = if notes.is_empty() {
        fs::remove_file(deleted.join(NOTES))
    } else {
        write_atomic(deleted, NOTES, &json!(notes).to_string())
    };
    if let Err(e) = written {
        log(json!({ "kind": F::LOG, "problem": "what is too old can't be noted", "error": e.to_string() }));
    }
}

/// Removes the oldest of an id that can be brought back until there are MOST_OF_ONE, or of the drawings that were `used`
/// until there is one. `of_one`: all its files among the deleted, the oldest first. Whether one went.
fn thin_out<F: File>(dir: &Path, of_one: &[DeletedFile], used: bool, log: &Log) -> bool {
    let most = if used { 1 } else { MOST_OF_ONE };
    let same_kind: Vec<_> = of_one.iter().filter(|one| one.which.used() == used).collect();
    if same_kind.len() <= most {
        return false;
    }
    let good: Vec<_> = same_kind.into_iter().filter(|one| matches!(look::<F>(&dir.join(DELETED).join(one.file()), u64::MAX), Found::Good(_))).collect();
    let too_many = good.len().saturating_sub(most);
    good[..too_many].iter().filter(|one| clear::<F>(dir, one, log)).count() > 0
}

/// Removes a deleted file for good; whether that was done.
fn clear<F: File>(dir: &Path, one: &DeletedFile, log: &Log) -> bool {
    let error = fs::remove_file(dir.join(DELETED).join(one.file())).err().map(|e| e.to_string());
    log(json!({ "kind": F::LOG, "event": "cleared", "id": one.id.0, "which": one.which.word(), "error": error }));
    error.is_none()
}

// ---------- what is loaded ----------

struct Files<F> {
    loaded: BTreeMap<String, F>,
    // Also notice another file with identical text at the same name.
    stamps: BTreeMap<String, String>,
    /// The number of the last change of anything, and of each file's last one: also of those
    /// that are gone.
    rev: u64,
    revs: BTreeMap<String, u64>,
    /// The number of each deletion since the app started, and the highest `Which` one has got.
    deletions: BTreeMap<DeletedFile, u64>,
    last_deletion: u64,
    problems: Vec<ListedProblem>,
}

impl<F> Files<F> {
    fn next_rev(&mut self) -> u64 {
        self.rev += 1;
        self.rev
    }

    /// `id` changed: the number of that. What was said about its place at the start is over.
    fn changed(&mut self, id: &Id) -> u64 {
        self.stamps.remove(&id.0);
        self.problems.retain(|p| p.info.id != id.0 || p.info.file != id.file());
        let rev = self.next_rev();
        self.revs.insert(id.0.clone(), rev);
        rev
    }

    fn rev_of(&self, id: &str) -> u64 {
        self.revs.get(id).copied().unwrap_or(0)
    }

    /// The number of the deletion that a deleted file is from, 0 when that was before the app started.
    fn rev_of_deletion(&self, one: &DeletedFile) -> u64 {
        self.deletions.get(one).copied().unwrap_or(0)
    }

    // A recovery copy beside a working file still has its own menu row. It
    // doesn't count as a failure to load the file at that id.
    fn not_loaded(&self) -> impl Iterator<Item = &Problem> {
        self.problems.iter().map(|one| &one.info).filter(move |info| !self.loaded.contains_key(&info.id))
    }

    /// Whether its file was not read at the start because there was no room for it.
    fn had_no_room(&self, id: &Id) -> bool {
        self.not_loaded().any(|p| p.id == id.0 && matches!(p.problem, Trouble::TooMany | Trouble::TooMuch))
    }
}

fn load<F: File>(dir: &Path, log: &Log) -> Files<F> {
    let mut files = Files { loaded: BTreeMap::new(), stamps: BTreeMap::new(), rev: 0, revs: BTreeMap::new(), deletions: BTreeMap::new(), last_deletion: 0, problems: Vec::new() };
    // (Once it couldn't be read, "nobody there" isn't believed at once either: the folder may just be coming back.)
    let mut barred = false;
    let not_yet = |ids: &io::Result<Vec<Id>>| {
        barred |= ids.is_err();
        ids.as_ref().map_or(true, |ids| barred && ids.is_empty())
    };
    let ids = match patiently(|| ids_in(dir), not_yet) {
        Ok(ids) => ids,
        Err(e) => {
            log(json!({ "kind": F::LOG, "problem": "the folder can't be read", "error": e.to_string() }));
            files.problems.push(listed(dir, Problem { id: String::new(), problem: Trouble::Unreadable, file: String::new() }));
            return files;
        }
    };
    // Only the exact recovery names this store writes. They take no places in the live list.
    let aside = named_in(dir, |name| {
        let name = name.to_str()?;
        let (prefix, _) = name.split_once(".damaged")?;
        let id = Id::of(prefix).ok()?;
        (1..=MAX_ASIDE).find(|&n| id.damaged_file(n) == name).map(|n| (id, n))
    }).unwrap_or_default();
    for (id, n) in aside {
        let file = id.damaged_file(n);
        files.problems.push(listed(dir, Problem { id: id.0, problem: Trouble::Damaged, file }));
    }
    // A replacement during the read must never lend its stamp to the old contents.
    let reading = &ids[..ids.len().min(F::LIMITS.count)];
    let mut stamps = reading.iter().map(|id| stamp(&dir.join(id.file()))).collect::<Vec<_>>().into_iter();
    let mut found = look_at_all(dir, reading).into_iter();
    for id in &ids {
        let before = stamps.next().flatten();
        let (problem, file) = match found.next() {
            None => (Trouble::TooMany, id.file()),
            Some(Found::Good(file)) => {
                files.changed(id);
                if let Some(tag) = before {
                    files.stamps.insert(id.0.clone(), tag);
                }
                files.loaded.insert(id.0.clone(), file);
                continue;
            }
            Some(Found::Nothing) => continue, // gone since the folder was read
            Some(Found::Newer(_)) => (Trouble::Newer, id.file()),
            Some(Found::TooLong(bytes)) => (if bytes > F::LIMITS.file { Trouble::TooBig } else { Trouble::TooMuch }, id.file()),
            Some(Found::Damaged(_)) => {
                let unchanged = before.is_some() && before == stamp(&dir.join(id.file()));
                let aside = if unchanged { set_aside(dir, id) } else { None };
                (Trouble::Damaged, aside.unwrap_or_else(|| id.file()))
            }
            Some(Found::Unreadable { .. }) => (Trouble::Unreadable, id.file()),
        };
        let tag = if file == id.file() { before } else { stamp(&dir.join(&file)) };
        log(json!({ "kind": F::LOG, "problem": problem, "id": id.0, "file": file }));
        files.problems.push(listed_at(dir, Problem { id: id.0.clone(), problem, file }, tag));
    }
    files
}

// ---------- a store ----------

/// What tells the time: the computer's clock, or a test's.
pub(crate) type Clock = Arc<dyn Fn() -> SystemTime + Send + Sync>;

pub(crate) struct Store<F> {
    dir: PathBuf,
    /// Held during a change, from its first look at the folder until the pages have heard of it.
    order: Mutex<()>,
    files: Mutex<Files<F>>,
    log: Log,
    clock: Clock,
}

impl<F: File> Store<F> {
    /// Reads the folder `dir`, which is made with the first save. With it come the ids of which nothing is left since
    /// this start removed their deleted files for good.
    pub fn open(dir: PathBuf, log: Log, clock: Clock) -> (Store<F>, Vec<String>) {
        for folder in [dir.clone(), dir.join(DELETED)] {
            clear_temporaries(&folder);
        }
        let cleared = clear_deleted::<F>(&dir, clock(), &log);
        let files = load(&dir, &log);
        log(json!({ "kind": F::LOG, "event": "loaded", "files": files.loaded.len(), "problems": files.not_loaded().count() }));
        (Store { dir, order: Mutex::new(()), files: Mutex::new(files), log, clock }, cleared)
    }

    fn files(&self) -> MutexGuard<'_, Files<F>> {
        self.files.lock().unwrap_or_else(|e| e.into_inner())
    }

    pub fn folder(&self) -> &Path {
        &self.dir
    }

    /// While this is held nothing here comes, changes or goes. Waits for a change under way.
    /// Never on the main thread, and never while an overlays' or settings window's lock is held.
    pub fn hold(&self) -> MutexGuard<'_, ()> {
        self.order.lock().unwrap_or_else(|e| e.into_inner())
    }

    pub fn busy(&self) -> bool {
        self.order.try_lock().is_err()
    }

    /// Whether `id` is there now, and `such` a file.
    pub fn has(&self, id: &str, such: impl FnOnce(&F) -> bool) -> bool {
        self.files().loaded.get(id).is_some_and(such)
    }

    /// Whether the file of `id` is there as it was kept last, and `rev` is the number of its last change. The caller holds
    /// `hold`: while it does, that stays so.
    pub fn is_still(&self, id: &str, rev: u64) -> bool {
        let Ok(id) = Id::of(id) else { return false };
        let newest = self.files().rev_of(&id.0);
        newest == rev && matches!(self.look_again(&id), Found::Good(there) if self.is_known(&id, &there))
    }

    /// Each one, with what `text` takes of it.
    pub fn listing(&self, text: impl Fn(&F) -> &str) -> Listing {
        let files = self.files();
        let all = files.loaded.iter().map(|(id, file)| Entry { id: id.clone(), rev: files.rev_of(id), text: text(file).to_string() }).collect();
        Listing { rev: files.rev, files: all }
    }

    /// What is kept for `id` now.
    pub fn now(&self, id: &str) -> Kept {
        let files = self.files();
        Kept { id: id.to_string(), rev: files.rev_of(id), text: files.loaded.get(id).map(|file| file.text().to_string()) }
    }

    /// The number for a change of something else that counts with these. The caller holds `hold`, as for every change.
    pub fn next_rev(&self) -> u64 {
        self.files().next_rev()
    }

    /// Which entries could not be loaded.
    #[cfg(test)]
    pub fn problems(&self) -> Vec<Problem> {
        self.files().not_loaded().cloned().collect()
    }

    /// Only for the entry named in the confirmation. The caller gets the new problem
    /// list under the same lock, even if somebody else changed the file first.
    pub fn erase_problem(
        &self, id: &str, on: u64, target: &Target, tell: impl FnOnce(Change<'_, F>),
        report: impl FnOnce(u64, Vec<ListedProblem>),
    ) -> Result<Gone, Refused> {
        let _order = self.hold();
        self.erase_problem_held(id, on, target, tell, report)
    }

    pub(crate) fn erase_problem_held(
        &self, id: &str, on: u64, target: &Target, tell: impl FnOnce(Change<'_, F>),
        report: impl FnOnce(u64, Vec<ListedProblem>),
    ) -> Result<Gone, Refused> {
        let id = Id::of(id)?;
        let result = self.erase_entry(&id, on, target, tell);
        let rev = self.next_rev();
        report(rev, self.listed_problems());
        result
    }

    fn erase_entry(&self, id: &Id, on: u64, target: &Target, tell: impl FnOnce(Change<'_, F>)) -> Result<Gone, Refused> {
        let changed = || refused(Code::Changed, "the entry has changed");
        let active = target.file == id.file();
        // Only a generated name, or an exact match in the store's own list, can become a path.
        let trouble = {
            let files = self.files();
            if target.stamp.is_none() {
                if !active || on == 0 || files.rev_of(&id.0) != on || !files.loaded.contains_key(&id.0) {
                    return Err(changed());
                }
                None
            } else {
                let row = files.problems.iter().find(|p| p.info.id == id.0 && p.info.file == target.file && p.stamp == target.stamp);
                Some(row.ok_or_else(changed)?.info.problem)
            }
        };
        let path = self.dir.join(&target.file);
        if !fs::symlink_metadata(&self.dir).is_ok_and(|meta| meta.is_dir())
            || (F::LOG == "draft" && !self.dir.parent().is_some_and(|parent| fs::symlink_metadata(parent).is_ok_and(|meta| meta.is_dir())))
        {
            return Err(changed());
        }
        let now = stamp(&path);
        if active {
            // A stamp alone says nothing about a lock that was released or a read
            // that failed. Only the same problem can answer the same question.
            let found = match fs::symlink_metadata(&path) {
                Ok(meta) if !meta.is_file() => Found::Unreadable { why: "not a regular file".into(), for_now: false, bytes: 0 },
                _ => self.look_again(id),
            };
            let same = match (&found, trouble) {
                // Numbered files were read by the store and refused by the page.
                (Found::Good(file), None) => {
                    let files = self.files();
                    files.stamps.get(&id.0) == now.as_ref() && files.loaded.get(&id.0).is_some_and(|old| old.text() == file.text())
                }
                (Found::Newer(_), Some(Trouble::Newer)) | (Found::Damaged(_), Some(Trouble::Damaged)) |
                (Found::TooLong(_), Some(Trouble::TooBig)) => now == target.stamp,
                _ => false,
            };
            if !same || now.is_none() || stamp(&path) != now {
                let error = if matches!(found, Found::Unreadable { .. }) {
                    refused(Code::Unreadable, "the file cannot be read right now")
                } else {
                    changed()
                };
                self.refresh_entry(id, now, found, tell);
                return Err(error);
            }
        } else if now.is_none() || now != target.stamp || stamp(&path) != now {
            let mut files = self.files();
            files.problems.retain(|p| p.info.file != target.file);
            if !is_free(&path) {
                let info = Problem { id: id.0.clone(), file: target.file.clone(), problem: Trouble::Damaged };
                files.problems.push(listed(&self.dir, info));
            }
            return Err(changed());
        }
        // Unlink only this name. A link in the problem list never names its target here.
        fs::remove_file(&path).map_err(|e| self.failed(id, &e.to_string()))?;
        let rev = {
            let mut files = self.files();
            if active {
                files.loaded.remove(&id.0);
                files.changed(id)
            } else {
                files.problems.retain(|p| p.info.file != target.file);
                files.next_rev()
            }
        };
        if active {
            tell(Change::Removed { id: &id.0, rev });
        }
        Ok(Gone { id: id.0.clone(), rev, text: None, which: None })
    }

    // Reclassify a replacement without moving it or saving anything in its place.
    fn refresh_entry(&self, id: &Id, tag: Option<String>, found: Found<F>, tell: impl FnOnce(Change<'_, F>)) {
        let problem = match found {
            Found::Good(file) => {
                let had = self.files().loaded.get(&id.0).map(|known| known.text().len() as u64);
                match self.room_for(id, file.text().len() as u64, had) {
                    Ok(()) => { self.arrived(id, file, tell); return; }
                    Err(e) if e.code == Code::TooMany => Some(Trouble::TooMany),
                    Err(_) => Some(Trouble::TooMuch),
                }
            }
            Found::Nothing => None,
            Found::Newer(_) => Some(Trouble::Newer),
            Found::TooLong(_) => Some(Trouble::TooBig),
            Found::Damaged(_) => Some(Trouble::Damaged),
            Found::Unreadable { .. } => Some(Trouble::Unreadable),
        };
        let row = problem.map(|problem| listed_at(&self.dir, Problem { id: id.0.clone(), file: id.file(), problem }, tag));
        let rev = {
            let mut files = self.files();
            files.loaded.remove(&id.0);
            let rev = files.changed(id);
            files.problems.extend(row);
            rev
        };
        tell(Change::Removed { id: &id.0, rev });
    }

    pub fn listed_problems(&self) -> Vec<ListedProblem> {
        self.files().problems.clone()
    }

    /// Saves `text` as the file of `id`. `on` is the number of what it builds on: that of its last change, 0 for one
    /// there never was. Ok once the file is in place and `tell` has been called with the change. Refused, nothing on the
    /// disk has changed but a damaged file that was kept aside, and `tell` isn't called, unless the file there was
    /// another one than the one known here (`take_in`).
    pub fn save(&self, id: &str, text: &str, on: u64, tell: impl FnOnce(Change<'_, F>)) -> Result<Saved, Refused> {
        let id = Id::of(id)?;
        let most = F::LIMITS.file;
        if text.len() as u64 > most {
            return Err(refused(Code::TooBig, format!("{} bytes are more than {most}", text.len())));
        }
        let file = match F::examine(text) {
            Content::Good(file) => file,
            Content::Newer => return Err(refused(Code::Newer, "the text is of a kind or a version this app doesn't know")),
            Content::Damaged(why) => return Err(refused(F::WRONG, why)),
        };
        let _order = self.hold();
        let there = match self.look_again(&id) {
            Found::Good(other) if !self.is_known(&id, &other) => return Err(self.take_in(&id, other, tell)),
            there => there,
        };
        self.builds_on(&id, on).and_then(|()| self.put_in_place(&id, &file, there)).map_err(|e| self.as_it_is(&id, e))?;
        let rev = self.arrived(&id, file, tell);
        Ok(Saved { id: id.0, rev })
    }

    /// What is at its place now decides, not what was there at start: a newer app may have been here, or somebody else.
    fn look_again(&self, id: &Id) -> Found<F> {
        look(&self.dir.join(id.file()), u64::MAX)
    }

    /// Whether this is the file as it was read or written here last.
    fn is_known(&self, id: &Id, there: &F) -> bool {
        self.has(&id.0, |known| known.text() == there.text())
    }

    /// Somebody else put this file there, or changed it. It is loaded like those at the start, the pages are told,
    /// and what was asked for is refused: it was meant for what was there before. If there is no room for it, it stays
    /// unread, and what is known here stays as it was.
    fn take_in(&self, id: &Id, there: F, tell: impl FnOnce(Change<'_, F>)) -> Refused {
        let had = self.files().loaded.get(&id.0).map(|known| known.text().len() as u64);
        let refusal = match self.room_for(id, there.text().len() as u64, had) {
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
    fn put_in_place(&self, id: &Id, file: &F, there: Found<F>) -> Result<(), Refused> {
        let bytes = file.text().len() as u64;
        match there {
            Found::Good(there) => {
                self.room_for(id, bytes, Some(there.text().len() as u64))?;
                if there.kept_aside_for(file).is_some() {
                    self.keep_aside(id)?;
                }
            }
            Found::Nothing => self.room_for(id, bytes, None)?,
            Found::Newer(_) | Found::TooLong(_) => return Err(newer_there()),
            Found::Damaged(_) => {
                self.room_for(id, bytes, None)?;
                self.keep_aside(id)?;
            }
            Found::Unreadable { why, .. } => return Err(self.failed(id, &why)),
        }
        self.write(&self.dir, id, &id.file(), file.text())
    }

    /// Writes a file of `id`, called `name`, in `dir`, the folder or the one for deleted files.
    fn write(&self, dir: &Path, id: &Id, name: &str, text: &str) -> Result<(), Refused> {
        write_atomic(dir, name, text).map_err(|e| self.failed(id, &e.to_string()))
    }

    /// The file that is at its place goes out of the way, as a damaged one.
    fn keep_aside(&self, id: &Id) -> Result<(), Refused> {
        let file = set_aside(&self.dir, id);
        (self.log)(json!({ "kind": F::LOG, "problem": Trouble::Damaged, "id": id.0, "file": file }));
        match file {
            Some(file) => {
                let one = listed(&self.dir, Problem { id: id.0.clone(), problem: Trouble::Damaged, file });
                self.files().problems.push(one);
                Ok(())
            }
            None => Err(refused(Code::WriteFailed, "the damaged file that is there can't be kept aside")),
        }
    }

    /// Moves the file of `id` to `deleted/`, beside those of the same id that are there (`used`: as a drawing that was
    /// used, which takes the place of the one before). If it was damaged or taken away
    /// since it was loaded, what is in memory goes there. `on` as for `save`, or none for any that the pages were told of;
    /// one that wasn't loaded because there was no room for it has 0. Ok once that is done and `tell` has been called;
    /// refused, it is still there.
    pub fn delete(&self, id: &str, on: Option<u64>, used: bool, tell: impl FnOnce(Change<'_, F>)) -> Result<Gone, Refused> {
        let _order = self.hold();
        self.delete_held(id, on, used, tell)
    }

    /// The caller already holds this store, then the drafts, in that order.
    pub(crate) fn delete_held(&self, id: &str, on: Option<u64>, used: bool, tell: impl FnOnce(Change<'_, F>)) -> Result<Gone, Refused> {
        let id = Id::of(id)?;
        let there = match self.look_again(&id) {
            Found::Good(other) if !self.is_known(&id, &other) && !self.files().had_no_room(&id) => return Err(self.take_in(&id, other, tell)),
            there => there,
        };
        let which = on.map_or(Ok(()), |on| self.builds_on(&id, on))
            .and_then(|()| self.take_away(&id, there, used))
            .map_err(|e| self.as_it_is(&id, e))?;
        let rev = {
            let mut files = self.files();
            files.loaded.remove(&id.0);
            let rev = files.changed(&id);
            files.deletions.insert(DeletedFile { id: id.clone(), which }, rev);
            rev
        };
        let which = Some(which.word());
        (self.log)(json!({ "kind": F::LOG, "event": "deleted", "id": id.0, "rev": rev, "which": which }));
        tell(Change::Removed { id: &id.0, rev });
        // Only now that it is in place the oldest gives way. (One that can't be removed is tried again at the next start.)
        let of_one: Vec<_> = deleted_in(&self.dir).unwrap_or_default().into_iter().filter(|one| one.id == id).collect();
        thin_out::<F>(&self.dir, &of_one, used, &self.log);
        Ok(Gone { id: id.0, rev, text: None, which })
    }

    fn take_away(&self, id: &Id, there: Found<F>, used: bool) -> Result<Which, Refused> {
        let loaded = self.now(&id.0).text;
        match (there, loaded) {
            (Found::Newer(_) | Found::TooLong(_), _) => Err(newer_there()),
            (Found::Unreadable { why, .. }, _) => Err(self.failed(id, &why)),
            (Found::Nothing, None) => Err(refused(Code::NotFound, "there is no such file")),
            // Somebody took the file away already: then it goes to the deleted ones too.
            (Found::Nothing, Some(text)) => Ok(self.write_deleted(id, &text, used)?.which),
            (Found::Damaged(_), Some(text)) => {
                let written = self.write_deleted(id, &text, used)?;
                self.keep_aside(id).inspect_err(|_| {
                    // It isn't deleted then: tried again and again, that would leave one more each time.
                    let _ = fs::remove_file(self.dir.join(DELETED).join(written.file()));
                })?;
                Ok(written.which)
            }
            (Found::Good(file), _) => self.move_to_deleted(id, Some(file.text()), used),
            (Found::Damaged(_), _) => self.move_to_deleted(id, None, used),
        }
    }

    /// The new name keeps chronological order even when the clock goes back.
    /// If the folder has reached the last number, only this id's order matters.
    fn next_deleted(&self, id: &Id, now: SystemTime, used: bool) -> Result<DeletedFile, Refused> {
        let there = deleted_in(&self.dir).map_err(|e| self.failed(id, &e.to_string()))?;
        let number = |one: &DeletedFile| match one.which {
            Which::Number(number, _) => Some(number),
            Which::Unnumbered => None,
        };
        let last = self.files().last_deletion;
        let highest = there.iter().filter_map(number).max().unwrap_or(0).max(last);
        let highest = if highest == HIGHEST {
            there.iter().filter(|one| &one.id == id).filter_map(number).max().unwrap_or(0)
                .max(if last < HIGHEST { last } else { 0 })
        } else {
            highest
        };
        for number in ms(now).max(highest + 1)..=HIGHEST {
            let next = DeletedFile { id: id.clone(), which: Which::Number(number, used) };
            match fs::symlink_metadata(self.dir.join(DELETED).join(next.file())) {
                // (On a disk that takes `A` for `a`, a name none of ours is like.)
                Ok(_) => {}
                Err(e) if e.kind() == io::ErrorKind::NotFound => {
                    self.files().last_deletion = number;
                    return Ok(next);
                }
                Err(e) => return Err(self.failed(id, &e.to_string())),
            }
        }
        Err(self.failed(id, "there is no higher number for a deleted file"))
    }

    fn move_to_deleted(&self, id: &Id, text: Option<&str>, used: bool) -> Result<Which, Refused> {
        let now = (self.clock)();
        let next = self.next_deleted(id, now, used)?;
        let (from, deleted) = (self.dir.join(id.file()), self.dir.join(DELETED));
        let about = fs::symlink_metadata(&from).map_err(|e| self.failed(id, &e.to_string()))?;
        if about.file_type().is_symlink() {
            let result = (|| {
                let target = fs::read_link(&from)?;
                let bytes = read_bounded_bytes(&from, F::LIMITS.file)?;
                if text.is_some_and(|text| text.as_bytes() != bytes.as_slice()) {
                    return Err(io::Error::other("the linked file changed while it was being deleted"));
                }
                let name = next.file();
                write_new_atomic_bytes(&deleted, &name, &bytes)?;
                let _ = set_time(&deleted.join(&name), now);
                if fs::read_link(&from)? != target {
                    return Err(io::Error::other("the link changed while it was being deleted"));
                }
                fs::remove_file(&from)
            })();
            return result.map(|()| next.which).map_err(|e| self.failed(id, &e.to_string()));
        }
        if !about.is_file() {
            return Err(self.failed(id, "not a regular file"));
        }
        // Its 30 days count from now, not from when it was last saved.
        let moved = set_time(&from, now).and_then(|()| fs::create_dir_all(&deleted)).and_then(|()| fs::rename(&from, deleted.join(next.file())));
        moved.map(|()| next.which).map_err(|e| self.failed(id, &e.to_string()))
    }

    fn write_deleted(&self, id: &Id, text: &str, used: bool) -> Result<DeletedFile, Refused> {
        let now = (self.clock)();
        let (next, deleted) = (self.next_deleted(id, now, used)?, self.dir.join(DELETED));
        self.write(&deleted, id, &next.file(), text)?;
        let _ = set_time(&deleted.join(next.file()), now); // (it has just got the disk's)
        Ok(next)
    }

    /// Brings a deleted file back: the one that `which` names, or without it whatever was deleted last. `on` is the number of
    /// its deletion, 0 when that was before the app started, or none for any. Ok once it is in place and `tell` has been
    /// called with it as saved; on an error nothing has changed.
    pub fn restore(&self, id: &str, on: Option<u64>, which: Option<&str>, tell: impl FnOnce(Change<'_, F>)) -> Result<Kept, Refused> {
        let id = Id::of(id)?;
        let _order = self.hold();
        let one = match which {
            Some(which) => self.that_one(&id, on, which),
            None => self.last_one(&id, on),
        };
        let file = one.and_then(|one| self.bring_back(&one)).map_err(|e| self.as_it_is(&id, e))?;
        let text = file.text().to_string();
        let rev = self.arrived(&id, file, tell);
        Ok(Kept { id: id.0, rev, text: Some(text) })
    }

    /// The deleted one with this name, if it is still there and has the number `on`, and if its id is free.
    fn that_one(&self, id: &Id, on: Option<u64>, which: &str) -> Result<DeletedFile, Refused> {
        let not_found = |why: &str| Err(refused(Code::NotFound, why));
        let Some(which) = Which::of(which) else { return not_found("no deleted one is called that") };
        let one = DeletedFile { id: id.clone(), which };
        if on.is_some_and(|on| on != self.files().rev_of_deletion(&one)) {
            return not_found("that one was deleted with another change");
        }
        if is_free(&self.dir.join(DELETED).join(one.file())) {
            return not_found("that one isn't among the deleted any more");
        }
        if self.is_there(id) {
            return Err(refused(Code::Changed, "something has this id now, so nothing was brought back"));
        }
        Ok(one)
    }

    fn last_one(&self, id: &Id, on: Option<u64>) -> Result<DeletedFile, Refused> {
        on.map_or(Ok(()), |on| self.builds_on(id, on))?;
        if self.is_there(id) {
            return Err(refused(Code::NotFound, "it is there, so nothing was brought back"));
        }
        let all = deleted_in(&self.dir).map_err(|e| self.failed(id, &e.to_string()))?;
        all.into_iter().rfind(|one| one.id == *id).ok_or_else(|| refused(Code::NotFound, "nothing was deleted with this id"))
    }

    fn bring_back(&self, one: &DeletedFile) -> Result<F, Refused> {
        let id = &one.id;
        let (from, to) = (self.dir.join(DELETED).join(one.file()), self.dir.join(id.file()));
        let file: F = match look(&from, u64::MAX) {
            Found::Good(file) => file,
            Found::Nothing => return Err(refused(Code::NotFound, "it isn't among the deleted any more")),
            Found::Newer(_) | Found::TooLong(_) => return Err(newer_there()),
            Found::Damaged(why) => return Err(refused(F::WRONG, why)),
            Found::Unreadable { why, .. } => return Err(self.failed(id, &why)),
        };
        self.room_for(id, file.text().len() as u64, None)?;
        fs::rename(&from, &to).map_err(|e| self.failed(id, &e.to_string()))?;
        self.files().deletions.remove(one);
        Ok(file)
    }

    /// Whether something has this id, so that nothing deleted can come back under it. (Also one whose file somebody took
    /// away: it is still in memory, and wasn't deleted here.)
    fn is_there(&self, id: &Id) -> bool {
        self.has(&id.0, |_| true) || !is_free(&self.dir.join(id.file()))
    }

    /// Those that were deleted and can be brought back, the newest first: MOST_DELETED of them at most, and
    /// MOST_DELETED_BYTES of text. Nothing beyond that is read. Left out are those whose id is there again, and what
    /// `restore` wouldn't take: of a kind or a version this app doesn't know, damaged, or not to be read; and drawings that
    /// were used. Refused only when
    /// the folder can't be read: "nothing was deleted" would be wrong then.
    pub fn deleted(&self) -> Result<Deleted, Refused> {
        let _order = self.hold();
        let dir = self.dir.join(DELETED);
        let all: Vec<_> = deleted_in(&self.dir).map_err(|e| refused(Code::WriteFailed, e.to_string()))?
            .into_iter().filter(|one| !one.which.used()).collect();
        let mut there: Vec<(u64, SystemTime, &DeletedFile)> = Vec::new();
        for (n, one) in all.iter().enumerate().filter(|(_, one)| !self.is_there(&one.id)) {
            let Ok(about) = fs::metadata(dir.join(one.file())) else { continue };
            if let (true, Ok(at)) = (about.is_file() && about.len() <= F::LIMITS.file, about.modified()) {
                // The numbers say what came after what, also when the clock went back. One without has only its time, and is
                // older than all others of its id.
                let order = match (one.which, all.get(n + 1)) {
                    (Which::Number(number, _), _) => number,
                    (Which::Unnumbered, Some(DeletedFile { id, which: Which::Number(next, _) })) if *id == one.id => ms(at).min(next.saturating_sub(1)),
                    (Which::Unnumbered, _) => ms(at),
                };
                there.push((order, at, one));
            }
        }
        there.sort_by_key(|(order, ..)| Reverse(*order));
        let mut deleted = Deleted { all: Vec::new(), more: false };
        let mut room = MOST_DELETED_BYTES;
        for (_, at, one) in there {
            if deleted.all.len() == MOST_DELETED {
                deleted.more = true;
                break;
            }
            match look::<F>(&dir.join(one.file()), room) {
                Found::Good(file) => {
                    room -= file.text().len() as u64;
                    let rev = self.files().rev_of_deletion(one);
                    deleted.all.push(DeletedEntry { id: one.id.0.clone(), rev, text: file.text().to_string(), at: ms(at), which: one.which.word() });
                }
                Found::TooLong(bytes) if bytes <= F::LIMITS.file => {
                    deleted.more = true;
                    break;
                }
                _ => {}
            }
        }
        Ok(deleted)
    }

    /// What is saved under `id`, to go out as a file of its own (`save_as.rs`). When somebody else has changed its file,
    /// that is told and refused as for a save: nobody has seen yet what would go out. If its file was damaged or taken away
    /// since it was loaded, what is in memory goes out: it can be the last whole one there is.
    pub fn to_copy(&self, id: &str, tell: impl FnOnce(Change<'_, F>)) -> Result<F, Refused> {
        let id = Id::of(id)?;
        let _order = self.hold();
        let there = self.look_again(&id);
        let loaded = self.files().loaded.get(&id.0).cloned();
        let refusal = match (there, loaded) {
            (Found::Good(file), _) if self.is_known(&id, &file) => return Ok(file),
            (Found::Good(other), _) => return Err(self.take_in(&id, other, tell)),
            (Found::Nothing | Found::Damaged(_), Some(file)) => return Ok(file),
            (Found::Nothing, None) => refused(Code::NotFound, "there is no such file"),
            (Found::Damaged(why), None) => refused(F::WRONG, why),
            (Found::Newer(_) | Found::TooLong(_), _) => newer_there(),
            (Found::Unreadable { why, .. }, _) => self.failed(&id, &why),
        };
        Err(self.as_it_is(&id, refusal))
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
    /// the bytes of one longer than a file may be: it is never read.) One that takes no more than the one before always has
    /// room.
    fn room_for(&self, id: &Id, bytes: u64, had: Option<u64>) -> Result<(), Refused> {
        let Limits { file: longest, count, total } = F::LIMITS;
        if had.is_some_and(|had| bytes <= had || total.is_none()) {
            return Ok(());
        }
        let mut others = ids_in(&self.dir).map_err(|e| refused(Code::WriteFailed, e.to_string()))?;
        others.retain(|other| other != id);
        if had.is_none() && others.len() >= count {
            return Err(refused(Code::TooMany, format!("there are {} already", others.len())));
        }
        let Some(total) = total else { return Ok(()) };
        let lengths = others.iter().filter_map(|other| fs::metadata(self.dir.join(other.file())).ok()).filter(|about| about.is_file()).map(|about| about.len());
        let together = bytes + lengths.filter(|length| *length <= longest).sum::<u64>();
        if together > total {
            return Err(refused(Code::TooMuch, format!("together they would have {together} bytes, more than {total}")));
        }
        Ok(())
    }

    /// Its file is in place: it is kept in memory and the pages hear of it. The number of this change.
    fn arrived(&self, id: &Id, file: F, tell: impl FnOnce(Change<'_, F>)) -> u64 {
        let tag = stamp(&self.dir.join(id.file()));
        let (rev, before) = {
            let mut files = self.files();
            let rev = files.changed(id);
            if let Some(tag) = tag {
                files.stamps.insert(id.0.clone(), tag);
            }
            (rev, files.loaded.insert(id.0.clone(), file.clone()))
        };
        let mut line = json!({ "kind": F::LOG, "event": "saved", "id": id.0, "rev": rev, "bytes": file.text().len() });
        if let Some(line) = line.as_object_mut() {
            line.extend(file.notes(before.as_ref()));
        }
        (self.log)(line);
        tell(Change::Saved { id: &id.0, rev, file: &file, before: before.as_ref() });
        rev
    }

    fn failed(&self, id: &Id, why: &str) -> Refused {
        (self.log)(json!({ "kind": F::LOG, "problem": "not done", "id": id.0 }));
        refused(Code::WriteFailed, why)
    }
}

/// The same checks for every kind, including drafts.
#[cfg(test)]
pub(crate) fn check_problem_entries<F: File + Send>(root: &Path, refused: &str, repaired: &str) {
    let id = "my-000000000001";
    let active = format!("{id}.json");
    let aside = format!("{id}.damaged-2.json");
    let open = |dir: &Path| Store::<F>::open(dir.into(), Arc::new(|_| {}), Arc::new(SystemTime::now)).0;
    let newer = refused.replace("\"version\":1", "\"version\":2");
    let deep = format!("{{\"nested\":{}0{},{}", "[".repeat(1000), "]".repeat(1000), &newer[1..]);
    for (n, original) in [refused.to_owned(), "{".into(), deep, "x".repeat(MAX_FILE + 1)].into_iter().enumerate() {
        let dir = root.join(n.to_string());
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join(&aside), "another").unwrap();
        fs::write(dir.join(&active), original).unwrap();
        let store = open(&dir);
        let row = store.listed_problems().into_iter().find(|one| one.info.file != aside);
        let (on, target) = if let Some(one) = row {
            assert_ne!(n, 0);
            assert_eq!(one.info.problem, [Trouble::Damaged, Trouble::Newer, Trouble::TooBig][n - 1]);
            assert!(one.stamp.is_some());
            (0, Target { file: one.info.file, stamp: one.stamp })
        } else {
            assert_eq!(n, 0);
            (1, Target { file: active.clone(), stamp: None })
        };
        if n >= 2 {
            assert_eq!(store.delete(id, Some(0), false, |_| {}).unwrap_err().code, Code::Newer);
            assert_eq!(store.save(id, repaired, 0, |_| {}).unwrap_err().code, Code::Newer);
        }
        // A plain file where the deleted folder would go.
        fs::write(dir.join(DELETED), "full").unwrap();
        let erase = || store.erase_problem(id, on, &target, |_| {}, |_, _| {});
        let mut results = std::thread::scope(|scope| {
            let other = scope.spawn(erase);
            [erase(), other.join().unwrap()]
        });
        results.sort_by_key(Result::is_err);
        assert!(results[0].as_ref().unwrap().which.is_none());
        assert_eq!(results[1].as_ref().unwrap_err().code, Code::Changed);
        assert!(!dir.join(&target.file).exists());
        assert_eq!(fs::read_to_string(dir.join(&aside)).unwrap(), "another");
        assert_eq!(fs::read_to_string(dir.join(DELETED)).unwrap(), "full");
        let next = open(&dir);
        assert!(next.now(id).text.is_none());
        let one = next.listed_problems().pop().unwrap();
        assert_eq!(one.info.file, aside);
        let target = Target { file: aside.clone(), stamp: one.stamp };
        next.erase_problem(id, 0, &target, |_| panic!(), |_, _| {}).unwrap();
        assert!(open(&dir).problems().is_empty());
    }

    let dir = root.join("beside");
    fs::create_dir_all(&dir).unwrap();
    fs::write(dir.join(&active), repaired).unwrap();
    fs::write(dir.join(&aside), "{").unwrap();
    let store = open(&dir);
    assert!(store.problems().is_empty());
    assert_eq!(store.listed_problems()[0].info.file, aside);
    assert_eq!(store.now(id).text.as_deref(), Some(repaired));

    // A later source version also protects an old deletion at both starts.
    let dir = root.join("later");
    fs::create_dir_all(dir.join(DELETED)).unwrap();
    let format = if F::LOG == "draft" { "companion-draft" } else { "companion" };
    let nested = format!("{}0{}", "[".repeat(1000), "]".repeat(1000));
    let text = format!(r#"{{"format":"{format}","version":1,"source":{{"by":2,"extra":{nested}}}}}"#);
    fs::write(dir.join(&active), &text).unwrap();
    let deleted = dir.join(DELETED).join(&active);
    fs::write(&deleted, &text).unwrap();
    for days in [40, 50] {
        let clock = Arc::new(move || SystemTime::now() + Duration::from_secs(days * 86400));
        let store = Store::<F>::open(dir.clone(), Arc::new(|_| {}), clock).0;
        assert_eq!(store.listed_problems()[0].info.problem, Trouble::Newer);
        assert_eq!(fs::read_to_string(&deleted).unwrap(), text);
        assert_eq!(fs::read_to_string(dir.join(&active)).unwrap(), text);
    }

    let names = root.join("names");
    fs::create_dir_all(&names).unwrap();
    fs::write(names.join(&active), r#"{"format":"companion-draft","version":2,"name":"Tin"}"#).unwrap();
    fs::write(names.join(&aside), r#"{"format":"companion-animation","play":{"name":"Leap"}}"#).unwrap();
    let rows = open(&names).listed_problems();
    assert_eq!(rows.iter().map(|one| one.name.as_deref()).collect::<Vec<_>>(), [Some("Leap"), Some("Tin")]);
    for part in ["object", "scene"] {
        fs::write(names.join(&aside), format!(r#"{{"format":"companion-{part}","{part}":{{"name":"Bench"}}}}"#)).unwrap();
        assert_eq!(open(&names).listed_problems()[0].name.as_deref(), Some("Bench"), "{part}");
    }

    // Change the file between classification and publication of its row.
    let dir = root.join("starting");
    fs::create_dir_all(&dir).unwrap();
    let path = dir.join(&active);
    fs::write(&path, &newer).unwrap();
    let original = stamp(&path);
    let replacement = repaired.to_owned();
    let store = Store::<F>::open(dir, Arc::new(move |event| {
        if event["problem"] == "newer" {
            fs::write(&path, &replacement).unwrap();
        }
    }), Arc::new(SystemTime::now)).0;
    let row = store.listed_problems().pop().unwrap();
    assert_eq!(row.stamp, original);
    let target = Target { file: active.clone(), stamp: row.stamp };
    assert_eq!(store.erase_problem(id, 0, &target, |_| {}, |_, _| {}).unwrap_err().code, Code::Changed);
    assert_eq!(store.now(id).text.as_deref(), Some(repaired));

    // A row can have the stamp of the repair if it was taken after reading
    // the old file. A temporary read error can also clear without a new stamp.
    for trouble in [Trouble::Newer, Trouble::TooBig, Trouble::Damaged, Trouble::Unreadable, Trouble::TooMany, Trouble::TooMuch] {
        let dir = root.join(format!("{trouble:?}"));
        fs::create_dir_all(&dir).unwrap();
        let store = open(&dir);
        fs::write(dir.join(&active), repaired).unwrap();
        let row = listed(&dir, Problem { id: id.into(), file: active.clone(), problem: trouble });
        let target = Target { file: active.clone(), stamp: row.stamp.clone() };
        store.files().problems.push(row);
        let result = store.erase_problem(id, 0, &target, |_| {}, |_, _| {});
        assert_eq!(result.unwrap_err().code, Code::Changed);
        assert_eq!(fs::read_to_string(dir.join(&active)).unwrap(), repaired);
        assert_eq!(store.now(id).text.as_deref(), Some(repaired));
    }

    // Both names are replaced after listing. Neither confirmation can take the replacement.
    fs::write(root.join(&aside), "{").unwrap();
    fs::write(root.join(&active), &newer).unwrap();
    let store = open(root);
    let rows = store.listed_problems();
    assert_eq!(rows.len(), 2);
    for one in rows {
        let target = Target { file: one.info.file, stamp: one.stamp };
        fs::write(root.join(&target.file), repaired).unwrap();
        let answer = store.erase_problem(id, 0, &target, |_| {}, |_, _| {});
        assert_eq!(answer.unwrap_err().code, Code::Changed);
        assert_eq!(fs::read_to_string(root.join(&target.file)).unwrap(), repaired);
    }
    let one = store.listed_problems().pop().unwrap();
    assert_eq!(one.info.file, aside);
    let target = Target { file: aside, stamp: one.stamp };
    store.erase_problem(id, 0, &target, |_| panic!(), |_, _| {}).unwrap();
    assert_eq!(open(root).now(id).text.as_deref(), Some(repaired));

    let target = Target { file: active.clone(), stamp: None };
    let rev = store.now(id).rev;
    fs::write(root.join(&active), refused).unwrap();
    let answer = store.erase_problem(id, rev, &target, |_| {}, |_, _| {});
    assert_eq!(answer.unwrap_err().code, Code::Changed);
    assert_eq!(store.now(id).text.as_deref(), Some(refused));

    #[cfg(unix)]
    {
        let neighbor = root.join("neighbor");
        fs::write(&neighbor, repaired).unwrap();
        fs::remove_file(root.join(&active)).unwrap();
        std::os::unix::fs::symlink(&neighbor, root.join(&active)).unwrap();
        let answer = store.erase_problem(id, store.now(id).rev, &target, |_| {}, |_, _| {});
        assert_eq!(answer.unwrap_err().code, Code::Unreadable);
        let target = Target { file: active.clone(), stamp: store.listed_problems()[0].stamp.clone() };
        let again = store.erase_problem(id, 0, &target, |_| {}, |_, _| {});
        assert_eq!(again.unwrap_err().code, Code::Unreadable);
        assert!(fs::symlink_metadata(root.join(&active)).unwrap().is_symlink());
        assert_eq!(fs::read_to_string(neighbor).unwrap(), repaired);
    }
}

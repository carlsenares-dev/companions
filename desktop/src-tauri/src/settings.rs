//! The app's settings: one store for every page. Values are strings under string keys, the
//! runtime's storage contract (`companion.<id>`, `activity`, `language`, the menu's `panel.*`), plus the
//! desktop's own keys (`desktop.*`: who is on screen, the size, Alive, the first-run hint, where
//! companions go: `places.rs`). They
//! live in `settings.json` in the app's config folder:
//!
//! ```json
//! { "version": 1, "values": { "activity": "calm", "companion.clawd": "{\"skin\":\"gold\"}" } }
//! ```
//!
//! - Reads come from memory. A change is saved about half a second after the last one (and at
//!   most two seconds after the first unsaved one), written to a temporary file in the same folder
//!   that then replaces `settings.json`: a crash or a power cut leaves the old file or the new one,
//!   never half of one. `flush` saves at once (Quit, and Windows ending the session).
//! - A damaged file is kept aside as `settings.corrupt.json`. A newer format stays in place and the
//!   app uses defaults without saving changes. Nothing here ever stops the app:
//!   problems are logged and a failed save is tried again later.
//! - A file that is there but can't be read (another program holds it, access is denied) is tried
//!   again for a moment (`patiently`). If that doesn't help, the app starts from the defaults and
//!   leaves it alone, since its settings may be fine: nothing is saved until the app starts again and
//!   reads it. The same for a damaged file that can't be kept aside. No file is written over
//!   that was neither read nor kept.
//! - What a person chose for the modes (`modes.*`) is saved as one thing, or not at all (`Settings::commit`): the file is
//!   written first, and only then it counts and is told.
//! - Keys it doesn't know are kept, and so are fields of the file it doesn't know. Keys, values
//!   and the number of keys are bounded, so a page can't fill the disk.
//!
//! The pages' side is `app/store.js`; `store_set` is how a page changes a value.

use std::collections::BTreeMap;
use std::fs;
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Condvar, Mutex, MutexGuard};
use std::thread::JoinHandle;
use std::time::{Duration, Instant, SystemTime};

use serde_json::{json, value::RawValue, Value};
#[cfg(test)]
use serde_json::Map;
use tauri::{Manager, WebviewWindow};

use crate::made::Members;
use crate::overlay::Overlays;
use crate::panel::Panel;
use crate::updater::turns;

/// The file format this app writes and reads.
pub const VERSION: u64 = 1;
pub const FILE: &str = "settings.json";
#[cfg(test)]
const TEMPORARY: &str = "settings.json.tmp";
const MAX_CORRUPT: usize = 5;
/// A temporary file older than this was left by a writer that is gone (`clear_temporaries`).
const OLD_TEMPORARY: Duration = Duration::from_secs(24 * 60 * 60);

/// Bounds: a key's length, a value's length (bytes), and how many keys there may be. A companion's settings are a few
/// hundred bytes and have three keys, and there is room for every companion there is, all that somebody may make, and five
/// times as many deleted ones, whose settings stay until they are gone for good (desktop/tests/kinds.test.mjs counts them):
/// what comes after the last key is not kept.
pub const MAX_KEY: usize = 128;
pub const MAX_VALUE: usize = 16 * 1024;
pub const MAX_KEYS: usize = 4096;
/// A bigger file than the bounds allow (about 64 MiB) is not read.
const MAX_FILE: u64 = 128 * 1024 * 1024;

/// Keys only the app itself writes: pages never change who is on screen through the store, nor
/// the list of apps companions have been in, what macOS allowed, the settings window's look
/// (`panel::settings_look`), the records of the first-start hint and the notice about flashing (`overlay::first_start`), the screen's mode (`modes.rs`)
/// or snow that was asked for once (`snow.rs`).
/// Nor do they write what is saved for the modes (`modes::SAVED` and whatever comes after it) one by one: that has a command of its own.
const NATIVE_ONLY: [&str; 11] = ["onScreen", crate::cast::SAVED_KEY, crate::places::SEEN, PICTURES_ALLOWED, crate::look::KEY, crate::panel::SIZE, crate::overlay::HINTED, crate::overlay::FLASHING_TOLD, crate::modes::KEY, crate::modes::BEGUN, crate::snow::ONCE];

/// On a Mac: the copy of the app that macOS allowed the files on the desktop (`macos/desktop_pictures.rs`).
pub const PICTURES_ALLOWED: &str = "desktop.picturesAllowed";

/// When changes are saved.
#[derive(Clone, Copy, Debug)]
pub struct Timing {
    /// Saved this long after the last change...
    pub quiet: Duration,
    /// ...but no later than this after the first unsaved one, even while changes keep coming.
    pub at_most: Duration,
    /// After a failed save (disk full, file locked), the next try.
    pub retry: Duration,
}

impl Default for Timing {
    fn default() -> Self {
        Timing { quiet: Duration::from_millis(500), at_most: Duration::from_secs(2), retry: Duration::from_secs(5) }
    }
}

/// Why a value was not stored.
#[derive(Debug, PartialEq, Eq)]
pub enum Rejected {
    /// Empty, too long or with control characters.
    Key,
    /// Too long.
    Value,
    /// There are MAX_KEYS keys already.
    Full,
    /// Only the app writes it.
    NativeOnly,
}

impl std::fmt::Display for Rejected {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(match self {
            Rejected::Key => "the key is empty, too long or has control characters",
            Rejected::Value => "the value is too long",
            Rejected::Full => "there are too many settings",
            Rejected::NativeOnly => "only the app changes this setting",
        })
    }
}

pub(crate) fn check_key(key: &str) -> Result<(), Rejected> {
    if key.is_empty() || key.len() > MAX_KEY || key.chars().any(char::is_control) {
        return Err(Rejected::Key);
    }
    Ok(())
}

fn check(key: &str, value: &str) -> Result<(), Rejected> {
    check_key(key)?;
    if value.len() > MAX_VALUE {
        return Err(Rejected::Value);
    }
    Ok(())
}

// ---------- the file ----------

type Extra = BTreeMap<String, Box<RawValue>>;

/// What is in a settings file, as far as it can be used.
#[derive(Debug)]
enum Parsed {
    Good { values: BTreeMap<String, String>, extra: Extra, dropped: usize },
    Corrupt(String),
    Newer(u64),
}

fn parse(text: &str) -> Parsed {
    // Identify newer files even if their other fields exceed this version's limits.
    #[derive(serde::Deserialize)]
    struct Header<'a> {
        #[serde(borrow)]
        version: &'a RawValue,
    }
    if let Ok(Header { version }) = serde_json::from_str(text) {
        if let Some(version) = crate::made::whole_from_one(version.get()).filter(|v| *v > VERSION as f64) {
            return Parsed::Newer(version as u64);
        }
    }
    match parse_current(text) {
        Ok(file) => file,
        Err(why) => Parsed::Corrupt(why),
    }
}

fn parse_current(text: &str) -> Result<Parsed, String> {
    let json_location = |e: serde_json::Error| format!("invalid JSON object at line {}, column {}", e.line(), e.column());
    let Members(fields) = serde_json::from_str::<Members<'_, { MAX_KEYS + 2 }>>(text).map_err(json_location)?;
    let mut extra = BTreeMap::new();
    let (mut version, mut entries) = (None, None);
    for field in fields {
        let key: String = serde_json::from_str(field.key).map_err(json_location)?;
        let duplicate = match key.as_str() {
            "version" => version.replace(field.value).is_some(),
            "values" => entries.replace(field.value).is_some(),
            _ => extra.insert(key, field.value.to_owned()).is_some(),
        };
        if duplicate {
            return Err("a file field is there twice".into());
        }
    }
    if extra.len() > MAX_KEYS {
        return Err("too many extra fields".into());
    }
    match version.and_then(|v| v.get().parse::<u64>().ok()) {
        Some(VERSION) => {}
        Some(other) => return Err(format!("unknown version {other}")),
        None => return Err("no version".into()),
    }
    let entries = match entries {
        Some(raw) => serde_json::from_str::<Members<'_, { 2 * MAX_KEYS }>>(raw.get()).map_err(json_location)?.0,
        None => Vec::new(),
    };
    let mut values = BTreeMap::new();
    let mut dropped = 0;
    for entry in entries {
        // A JSON string can spend six bytes on one byte of decoded text.
        // Look only at strings small enough to become usable.
        let key = bounded_string(entry.key, MAX_KEY);
        let value = bounded_string(entry.value.get(), MAX_VALUE);
        if let (Some(key), Some(value)) = (key, value) {
            if check(&key, &value).is_ok() && (values.len() < MAX_KEYS || values.contains_key(&key)) {
                if values.insert(key, value).is_some() {
                    dropped += 1;
                }
                continue;
            }
        }
        dropped += 1;
    }
    Ok(Parsed::Good { values, extra, dropped })
}

fn bounded_string(raw: &str, max: usize) -> Option<String> {
    if !raw.starts_with('"') || raw.len() > 6 * max + 2 {
        return None;
    }
    serde_json::from_str(raw).ok()
}

/// A key as it may appear in a command refusal.
pub(crate) fn short(key: &str) -> String {
    let mut s: String = key.chars().filter(|c| !c.is_control()).take(40).collect();
    if s.len() < key.len() {
        s.push('…');
    }
    s
}

fn serialize(values: &BTreeMap<String, String>, extra: &Extra, max: u64) -> io::Result<String> {
    #[derive(serde::Serialize)]
    struct File<'a> {
        version: u64,
        values: &'a BTreeMap<String, String>,
        #[serde(flatten)]
        extra: &'a Extra,
    }
    struct Bounded {
        text: Vec<u8>,
        max: u64,
    }
    impl Write for Bounded {
        fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
            if self.text.len() as u64 + bytes.len() as u64 > self.max {
                return Err(io::ErrorKind::FileTooLarge.into());
            }
            self.text.write(bytes)
        }

        fn flush(&mut self) -> io::Result<()> {
            Ok(())
        }
    }
    let mut out = Bounded { text: Vec::new(), max };
    serde_json::to_writer(&mut out, &File { version: VERSION, values, extra }).map_err(io::Error::other)?;
    out.write_all(b"\n")?;
    String::from_utf8(out.text).map_err(io::Error::other)
}

/// Each writer claims a new sibling. Even two writers in the same process
/// cannot claim the same name, and a leftover from a crash keeps its name.
fn temporary_files(dir: &Path) -> impl Iterator<Item = PathBuf> + '_ {
    (1..=100).map(move |n| dir.join(format!(".companions-{}-{n}.tmp", std::process::id())))
}

pub(crate) fn replace_with(dir: &Path, place: &Path, text: &str, sync: impl FnOnce(&fs::File) -> io::Result<()>) -> io::Result<()> {
    with_temporary(dir, text.as_bytes(), sync, |path| fs::rename(path, place))
}

/// A synced sibling is ready to publish. On failure only that writer's file is removed.
fn with_temporary(
    dir: &Path, bytes: &[u8], sync: impl FnOnce(&fs::File) -> io::Result<()>, publish: impl FnOnce(&Path) -> io::Result<()>,
) -> io::Result<()> {
    for path in temporary_files(dir) {
        let mut file = match fs::File::options().write(true).create_new(true).open(&path) {
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists => continue,
            opened => opened?,
        };
        let written = file.write_all(bytes).and_then(|()| sync(&file));
        drop(file);
        return written.and_then(|()| publish(&path)).inspect_err(|_| {
            let _ = fs::remove_file(&path);
        });
    }
    Err(io::ErrorKind::AlreadyExists.into())
}

pub(crate) fn write_atomic(dir: &Path, name: &str, text: &str) -> io::Result<()> {
    fs::create_dir_all(dir)?;
    replace_with(dir, &dir.join(name), text, fs::File::sync_all)
}

pub(crate) fn write_new_atomic_bytes(dir: &Path, name: &str, bytes: &[u8]) -> io::Result<()> {
    fs::create_dir_all(dir)?;
    with_temporary(dir, bytes, fs::File::sync_all, |path| {
        fs::hard_link(path, dir.join(name))?;
        let _ = fs::remove_file(path);
        Ok(())
    })
}

/// Removes from `dir` what a writer left there that ended in the middle of a save. Only files with our own
/// temporary names, and only old ones: another running app may be writing one right now.
pub(crate) fn clear_temporaries(dir: &Path) {
    let now = SystemTime::now();
    let number = |word: &str| !word.is_empty() && word.bytes().all(|b| b.is_ascii_digit());
    for entry in fs::read_dir(dir).into_iter().flatten().flatten() {
        let name = entry.file_name();
        let ours = name.to_str().and_then(|name| name.strip_prefix(".companions-")?.strip_suffix(".tmp")?.split_once('-'))
            .is_some_and(|(pid, n)| number(pid) && number(n));
        // (Not through a link: this is the entry itself.)
        let old = || entry.metadata().is_ok_and(|about| {
            about.is_file() && about.modified().is_ok_and(|at| now.duration_since(at).is_ok_and(|age| age > OLD_TEMPORARY))
        });
        if ours && old() {
            let _ = fs::remove_file(entry.path());
        }
    }
}

#[cfg(test)]
pub(crate) fn block_writes(dir: &Path, block: bool) {
    for path in temporary_files(dir) {
        if block {
            fs::File::create_new(path).unwrap();
        } else {
            fs::remove_file(path).unwrap();
        }
    }
}

/// What loading found.
struct Loaded {
    values: BTreeMap<String, String>,
    extra: Extra,
    /// There was no settings file: the first start.
    fresh: bool,
    /// The file is still there, neither read nor kept aside: it must not be written over.
    left_alone: bool,
    /// Left alone because a newer version of the app wrote it.
    newer: bool,
    /// The name a damaged file was kept aside under.
    kept_as: Option<String>,
    /// The bytes that may be replaced, or none if the path was free.
    original: Option<String>,
    notes: Vec<Value>,
}

fn load(dir: &Path) -> Loaded {
    load_with(dir, || read_bounded(&dir.join(FILE), MAX_FILE))
}

/// One saved value before the settings are open, read as `load` reads it. Nothing is moved or written. None also if the
/// file can't be used: `load` starts from the defaults then.
pub(crate) fn saved(dir: &Path, key: &str) -> Option<String> {
    let text = patiently(|| read_bounded(&dir.join(FILE), MAX_FILE), |read| read.as_ref().is_err_and(may_pass)).ok()?;
    match parse(&text) {
        Parsed::Good { mut values, .. } => values.remove(key),
        Parsed::Corrupt(_) | Parsed::Newer(_) => None,
    }
}

/// `load`, with the reading of settings.json given: a test decides what each try finds.
fn load_with(dir: &Path, read: impl FnMut() -> io::Result<String>) -> Loaded {
    let mut loaded = Loaded {
        values: BTreeMap::new(), extra: Extra::new(), fresh: false, left_alone: false,
        newer: false, kept_as: None, original: None, notes: Vec::new(),
    };
    // It was there in an earlier try: gone now, it may be back in a moment (a file being replaced), so
    // this isn't a first start.
    let mut seen = false;
    let text = match patiently(read, |read| {
        let again = read.as_ref().is_err_and(may_pass);
        seen |= again;
        again
    }) {
        Ok(text) => text,
        Err(e) if e.kind() == io::ErrorKind::NotFound && !seen => {
            loaded.fresh = true;
            return loaded;
        }
        Err(e) => {
            // One that may be readable again stays where the next start looks for it.
            let aside = if e.kind() == io::ErrorKind::InvalidData { keep_aside(dir) } else { None };
            loaded.left_alone = aside.is_none();
            loaded.notes.push(json!({ "kind": "settings", "problem": "unreadable", "error": e.to_string(), "kept_as": aside, "saving": !loaded.left_alone }));
            loaded.kept_as = aside;
            return loaded;
        }
    };
    match parse(&text) {
        Parsed::Good { values, extra, dropped } => {
            if dropped != 0 {
                let aside = keep_aside(dir);
                loaded.left_alone = aside.is_none();
                loaded.notes.push(json!({ "kind": "settings", "problem": "dropped", "count": dropped, "kept_as": aside, "saving": !loaded.left_alone }));
                loaded.kept_as = aside;
            } else {
                loaded.original = Some(text);
            }
            loaded.values = values;
            loaded.extra = extra;
        }
        Parsed::Corrupt(why) => {
            let aside = keep_aside(dir);
            loaded.left_alone = aside.is_none();
            loaded.notes.push(json!({ "kind": "settings", "problem": "corrupt", "error": why, "kept_as": aside, "saving": !loaded.left_alone }));
            loaded.kept_as = aside;
        }
        Parsed::Newer(version) => {
            loaded.left_alone = true;
            loaded.newer = true;
            loaded.notes.push(json!({ "kind": "settings", "problem": "newer", "version": version, "saving": false }));
        }
    }
    loaded
}

/// The waits between the tries of `patiently`: 0.6 s in all, since the app's start waits for it.
const WAITS: [Duration; 3] = [Duration::from_millis(50), Duration::from_millis(150), Duration::from_millis(400)];

/// Tries, and tries again a few times shortly after, as long as what came of it `may_pass`; what came
/// of the last try. Another program (a virus scanner, a backup) may hold a file for a moment.
pub(crate) fn patiently<T>(mut attempt: impl FnMut() -> T, mut may_pass: impl FnMut(&T) -> bool) -> T {
    let mut result = attempt();
    for wait in WAITS {
        if !may_pass(&result) {
            break;
        }
        std::thread::sleep(wait);
        result = attempt();
    }
    result
}

/// Whether a file that could not be read may be readable a moment later: it is there, and what is
/// wrong isn't in it.
pub(crate) fn may_pass(error: &io::Error) -> bool {
    !matches!(error.kind(), io::ErrorKind::NotFound | io::ErrorKind::InvalidData | io::ErrorKind::InvalidInput | io::ErrorKind::FileTooLarge)
}

/// Open without waiting for a pipe's writer, and check the opened file in case
/// another process replaced the path after the first check.
pub(crate) fn open_regular(path: &Path) -> io::Result<fs::File> {
    let not_regular = || io::Error::new(io::ErrorKind::InvalidInput, "not a regular file");
    match fs::metadata(path) {
        Ok(meta) if !meta.is_file() => return Err(not_regular()),
        Err(e) if e.kind() == io::ErrorKind::NotFound && !crate::kept::is_free(path) => return Err(not_regular()),
        meta => { meta?; }
    }
    let mut options = fs::File::options();
    options.read(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.custom_flags(libc::O_NONBLOCK);
    }
    let file = options.open(path)?;
    if !file.metadata()?.is_file() {
        return Err(not_regular());
    }
    Ok(file)
}

/// A bigger file may belong to a newer version. Only invalid UTF-8 counts as damaged.
pub(crate) fn read_bounded(path: &Path, max: u64) -> io::Result<String> {
    String::from_utf8(read_bounded_bytes(path, max)?).map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e.utf8_error()))
}

pub(crate) fn read_bounded_bytes(path: &Path, max: u64) -> io::Result<Vec<u8>> {
    let file = open_regular(path)?;
    if file.metadata()?.len() > max {
        return Err(io::ErrorKind::FileTooLarge.into());
    }
    let mut bytes = Vec::new();
    file.take(max + 1).read_to_end(&mut bytes)?;
    if bytes.len() as u64 > max {
        return Err(io::ErrorKind::FileTooLarge.into());
    }
    Ok(bytes)
}

fn keep_aside(dir: &Path) -> Option<String> {
    crate::kept::keep_damaged(dir, FILE, MAX_CORRUPT, recovery_name)
}

fn recovery_name(n: usize) -> String {
    crate::kept::numbered("settings.corrupt", n)
}

/// Compare bytes from the open file without building another copy in memory.
fn still_at(path: &Path, expected: Option<&str>) -> io::Result<bool> {
    let mut file = match open_regular(path) {
        Ok(file) => file,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(expected.is_none() && crate::kept::is_free(path)),
        Err(e) => return Err(e),
    };
    let Some(expected) = expected else { return Ok(false) };
    if file.metadata()?.len() != expected.len() as u64 {
        return Ok(false);
    }
    let mut buf = [0; 8192];
    for chunk in expected.as_bytes().chunks(buf.len()) {
        let bytes = &mut buf[..chunk.len()];
        match file.read_exact(bytes) {
            Ok(()) if &*bytes == chunk => {}
            Ok(()) => return Ok(false),
            Err(e) if e.kind() == io::ErrorKind::UnexpectedEof => return Ok(false),
            Err(e) => return Err(e),
        }
    }
    Ok(file.read(&mut buf[..1])? == 0)
}

// ---------- the store ----------

/// Unsaved changes: when the first and the last came.
#[derive(Clone, Copy, Debug, Default)]
struct Pending {
    first: Option<Instant>,
    last: Option<Instant>,
    /// A save failed: not before this.
    retry_at: Option<Instant>,
}

impl Pending {
    fn touch(&mut self, now: Instant) {
        self.first.get_or_insert(now);
        self.last = Some(now);
    }

    /// What was taken to be saved couldn't be: it waits again, until `retry_at`, with what came since.
    fn put_back(&mut self, unsaved: Pending, retry_at: Instant) {
        if unsaved.first.is_some() {
            self.first = unsaved.first;
            self.last = self.last.or(unsaved.last);
            self.retry_at = Some(retry_at);
        }
    }

    /// When to save, if there is something to save.
    fn due(&self, timing: &Timing) -> Option<Instant> {
        let due = (self.last? + timing.quiet).min(self.first? + timing.at_most);
        Some(self.retry_at.map_or(due, |r| due.max(r)))
    }
}

pub(crate) type Log = Arc<dyn Fn(Value) + Send + Sync>;

/// A flush answer and a writer event can reach the page in either order.
#[derive(Clone, Copy, Default, serde::Serialize)]
pub struct WriteStatus {
    rev: u64,
    pub failed: bool,
}

pub type Values = BTreeMap<String, String>;
/// What is to be saved together: each key's new value, or none to take it out.
pub type Writes = BTreeMap<String, Option<String>>;

/// Everything saved under `modes.`, and how often that changed since the app started. A page takes it as a whole, and only with a
/// higher number than what it has: an answer and an event can overtake each other.
#[derive(Clone, Debug, Default, PartialEq, Eq, serde::Serialize)]
pub struct SavedModes {
    pub is: Values,
    pub rev: u64,
}

/// Why several values weren't saved together, as the pages get it.
#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Why {
    /// What is saved isn't what the change was worked out from.
    Conflict,
    /// A value is too long, or there would be too many, or the file would be too large.
    Full,
    /// Nothing is saved in this run (`Settings::saves`): the change counts until the app ends, like any other setting then.
    Readonly,
    /// The file couldn't be written, or somebody else wrote it meanwhile.
    Failed,
}

/// What became of several values that were to be saved together.
#[derive(Debug)]
pub struct Commit {
    /// The keys whose values changed. None of them did with a reason why not.
    pub done: Result<Vec<String>, Why>,
    /// What is saved under `modes.` right after it, or what the refusal went by.
    pub modes: SavedModes,
}

/// Puts `writes` in place and says which keys changed by it.
fn put(values: &mut Values, writes: &Writes) -> Vec<String> {
    let mut changed = Vec::new();
    for (key, value) in writes {
        if values.get(key) == value.as_ref() {
            continue;
        }
        match value {
            Some(value) => values.insert(key.clone(), value.clone()),
            None => values.remove(key),
        };
        changed.push(key.clone());
    }
    changed
}

fn is_modes(key: &str) -> bool {
    key.starts_with(crate::modes::SAVED)
}

struct State {
    values: Values,
    /// How often something under `modes.` changed (`SavedModes`).
    modes_rev: u64,
    /// So many new keys are just being written (`Inner::commit`) and will need their room.
    promised: usize,
    extra: Extra,
    pending: Pending,
    status: WriteStatus,
    stop: bool,
}

impl State {
    fn modes(&self) -> SavedModes {
        let from = crate::modes::SAVED.to_string();
        let is = self.values.range(from..).take_while(|(key, _)| is_modes(key)).map(|(key, value)| (key.clone(), value.clone())).collect();
        SavedModes { is, rev: self.modes_rev }
    }

    /// Whether the last write worked; something to tell if that is new.
    fn written(&mut self, failed: bool) -> Option<WriteStatus> {
        if self.status.failed == failed {
            return None;
        }
        self.status = WriteStatus { rev: self.status.rev + 1, failed };
        Some(self.status)
    }
}

/// What this run has read or written itself, and so may replace.
struct Saving {
    /// The text of settings.json, or none if the path was free.
    original: Option<String>,
    /// This run's recovery file, once settings.json was changed outside the app: its name and its text.
    recovery: Option<(String, String)>,
}

struct Inner {
    dir: PathBuf,
    timing: Timing,
    /// Nothing is saved: the file that is there was neither read nor kept aside (`Loaded`).
    left_alone: bool,
    newer: bool,
    kept_as: Option<String>,
    state: Mutex<State>,
    wake: Condvar,
    /// One save at a time (the writer thread and `flush`), so an older copy never lands last.
    saving: Mutex<Saving>,
    panel: Panel,
    log: Log,
}

impl Inner {
    fn lock(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Saves what is unsaved, if anything. Always an error when the file is left alone.
    fn save(&self, max: u64) -> io::Result<()> {
        let mut saving = self.saving.lock().unwrap_or_else(|e| e.into_inner());
        if self.left_alone {
            // Nothing may be due any more, or the writer would try without a pause.
            self.lock().pending = Pending::default();
            return Err(io::Error::other("settings.json could not be read at the start and is left as it is"));
        }
        let text = {
            let mut st = self.lock();
            if st.pending.first.is_none() {
                return if st.status.failed { Err(io::Error::other("settings changed outside the app")) } else { Ok(()) };
            }
            st.pending = Pending::default();
            serialize(&st.values, &st.extra, max)
        };
        let Written { result: written, kept_as, .. } = match text {
            Ok(text) => self.write(&mut saving, text, true),
            Err(e) => Written { result: Err(e), outside: false, kept_as: None },
        };
        let changed = {
            let mut st = self.lock();
            if written.is_err() && kept_as.is_none() {
                let now = Instant::now();
                st.pending.touch(now);
                st.pending.retry_at = Some(now + self.timing.retry);
                // A flush may have taken the pending work just as the writer went to sleep.
                self.wake.notify_all();
            }
            st.written(written.is_err())
        };
        if let Some(status) = changed {
            self.panel.settings_write(status);
        }
        if let Err(e) = &written {
            (self.log)(json!({ "kind": "settings", "problem": "save failed", "error": e.to_string(), "kept_as": kept_as }));
        }
        written
    }

    /// Writes `text` in the place of settings.json, unless somebody else wrote there since this run read or wrote it: then that
    /// stays, and `keeps` says whether a recovery file gets the text.
    fn write(&self, saving: &mut Saving, text: String, keeps: bool) -> Written {
        let place = self.dir.join(FILE);
        let (mut outside, mut kept_as) = (false, None);
        let result = fs::create_dir_all(&self.dir).and_then(|()| {
            with_temporary(&self.dir, text.as_bytes(), fs::File::sync_all, |path| {
                // (Somebody can have deleted it to start over: nothing is lost by writing it anew.)
                if crate::kept::is_free(&place) || still_at(&place, saving.original.as_deref())? {
                    return fs::rename(path, &place);
                }
                outside = true;
                if keeps {
                    // One recovery file for each run: a later save takes the place of what this run left there.
                    let name = match &saving.recovery {
                        Some((name, previous)) if still_at(&self.dir.join(name), Some(previous)).unwrap_or(false) => {
                            fs::rename(path, self.dir.join(name))?;
                            name.clone()
                        }
                        _ => crate::kept::link_recovery(path, &self.dir, MAX_CORRUPT, recovery_name)?,
                    };
                    kept_as = Some(name);
                }
                Err(io::Error::other("settings changed outside the app"))
            })
        });
        if let Some(name) = &kept_as {
            saving.recovery = Some((name.clone(), text));
        } else if result.is_ok() {
            saving.original = Some(text);
        }
        Written { result, outside, kept_as }
    }

    /// `Settings::commit`, with the size a file may have.
    fn commit(&self, max: u64, decide: impl FnOnce(&Values, u64) -> Result<Writes, Why>) -> Commit {
        // Nobody else writes the file until this is done, so nothing overtakes it there.
        let mut saving = self.saving.lock().unwrap_or_else(|e| e.into_inner());
        let mut st = self.lock();
        let refused = |st: &State, why| Commit { done: Err(why), modes: st.modes() };
        let writes = match decide(&st.values, st.modes_rev) {
            Ok(writes) => writes,
            Err(why) => return refused(&st, why),
        };
        let mut next = st.values.clone();
        let changed = put(&mut next, &writes);
        if changed.is_empty() {
            return Commit { done: Ok(changed), modes: st.modes() };
        }
        if next.len() > MAX_KEYS || writes.iter().any(|(key, value)| check(key, value.as_deref().unwrap_or_default()).is_err()) {
            return refused(&st, Why::Full);
        }
        let mut told = None;
        if !self.left_alone {
            // With everything else that is still unsaved: one file, one write.
            let Ok(text) = serialize(&next, &st.extra, max) else { return refused(&st, Why::Full) };
            let unsaved = std::mem::take(&mut st.pending);
            st.promised = next.len().saturating_sub(st.values.len());
            drop(st); // (Others read and change settings while the disk is at work.)
            let Written { result, outside, .. } = self.write(&mut saving, text, false);
            st = self.lock();
            st.promised = 0;
            if let Err(e) = result {
                let now = Instant::now();
                st.pending.put_back(unsaved, now + self.timing.retry);
                if outside {
                    // The writer keeps its recovery file, of what counts here, and says so, as with any change then.
                    st.pending.touch(now);
                }
                self.wake.notify_all();
                let refused = refused(&st, Why::Failed);
                drop(st);
                (self.log)(json!({ "kind": "settings", "problem": "save together failed", "error": e.to_string() }));
                return refused;
            }
            told = st.written(false);
        }
        put(&mut st.values, &writes);
        if changed.iter().any(|key| is_modes(key)) {
            st.modes_rev += 1;
        }
        let modes = st.modes();
        drop(st);
        if let Some(status) = told {
            self.panel.settings_write(status);
        }
        Commit { done: Ok(changed), modes }
    }
}

/// What became of a text that was to take the place of settings.json.
struct Written {
    result: io::Result<()>,
    /// Somebody else wrote settings.json meanwhile. It is still there.
    outside: bool,
    /// The recovery file that has the text.
    kept_as: Option<String>,
}

/// The settings store. Cheap to share (`app.state::<Settings>()`).
pub struct Settings {
    inner: Arc<Inner>,
    writer: Mutex<Option<JoinHandle<()>>>,
}

pub struct Opened {
    pub settings: Settings,
    /// There was no settings file yet: the app's first start.
    pub fresh: bool,
}

impl Settings {
    #[cfg(test)]
    pub fn open(dir: &Path, timing: Timing, log: Log) -> Opened {
        Self::open_with_panel(dir, timing, log, Panel::default())
    }

    /// Loads `settings.json` from `dir` (or starts from the defaults) and starts the writer.
    pub fn open_with_panel(dir: &Path, timing: Timing, log: Log, panel: Panel) -> Opened {
        Self::open_by(dir, timing, log, panel, crate::modes::IN_FORCE)
    }

    /// The same, told whether what is saved for the modes counts.
    pub(crate) fn open_by(dir: &Path, timing: Timing, log: Log, panel: Panel, in_force: bool) -> Opened {
        clear_temporaries(dir);
        let mut loaded = load(dir);
        for note in loaded.notes {
            log(note);
        }
        let mut pending = Pending::default();
        if loaded.fresh && in_force {
            // A new installation has no settings from before that could count instead. It is there from the first write of the
            // file on: without it, a file is an older version's.
            loaded.values.insert(crate::modes::TAKEN.into(), "1".into());
            pending.touch(Instant::now());
        }
        let state = State { values: loaded.values, modes_rev: 0, promised: 0, extra: loaded.extra, pending, status: WriteStatus::default(), stop: false };
        let inner = Arc::new(Inner {
            dir: dir.to_path_buf(),
            timing,
            left_alone: loaded.left_alone,
            newer: loaded.newer,
            kept_as: loaded.kept_as,
            state: Mutex::new(state),
            wake: Condvar::new(),
            saving: Mutex::new(Saving { original: loaded.original, recovery: None }),
            panel,
            log,
        });
        let writing = Arc::clone(&inner);
        let writer = std::thread::Builder::new().name("companions-settings".into()).spawn(move || write_loop(&writing));
        if let Err(e) = &writer {
            (inner.log)(json!({ "kind": "settings", "problem": "no writer", "error": e.to_string() }));
        }
        Opened { settings: Settings { inner, writer: Mutex::new(writer.ok()) }, fresh: loaded.fresh }
    }

    /// Whether what changes is saved in this run (`Loaded::left_alone`).
    pub fn saves(&self) -> bool {
        !self.inner.left_alone
    }

    /// Whether that is because a newer version of the app wrote the file: then only an update helps.
    pub fn from_newer_app(&self) -> bool {
        self.inner.newer
    }

    /// The name under which this start kept a damaged settings.json, for the settings window to say so.
    pub fn kept_aside(&self) -> Option<&str> {
        self.inner.kept_as.as_deref()
    }

    pub fn write_status(&self) -> WriteStatus {
        self.inner.lock().status
    }

    /// An automatic update can wait for another quiet moment. During the write the pending
    /// list is already empty, and only the writer knows whether the file will reach the disk.
    /// A store that saves nothing has nothing to lose either: an update may be what it waits for.
    pub fn saved(&self) -> bool {
        let Ok(_writer) = self.inner.saving.try_lock() else { return false };
        let state = self.inner.lock();
        self.inner.left_alone || (!state.status.failed && state.pending.first.is_none())
    }

    pub fn get(&self, key: &str) -> Option<String> {
        self.inner.lock().values.get(key).cloned()
    }

    /// Every value.
    pub fn values(&self) -> Values {
        self.inner.lock().values.clone()
    }

    /// What `of` makes of all there is, at one moment. It can't ask for anything else here meanwhile.
    pub fn look<T>(&self, of: impl FnOnce(&Values) -> T) -> T {
        of(&self.inner.lock().values)
    }

    /// What a page gets when it starts: every value, and beside them those under `modes.`, with the number of their last change.
    pub fn for_page(&self) -> (Values, SavedModes) {
        let st = self.inner.lock();
        let others = st.values.iter().filter(|(key, _)| !is_modes(key)).map(|(key, value)| (key.clone(), value.clone())).collect();
        (others, st.modes())
    }

    /// Saves several values together, all of them or none: in one write of the file, and only then they count. `decide` gets what
    /// is saved now and the number of the last change under `modes.`, and says what is to be saved, or why nothing is. Waits for
    /// the disk.
    pub fn commit(&self, decide: impl FnOnce(&Values, u64) -> Result<Writes, Why>) -> Commit {
        self.inner.commit(MAX_FILE, decide)
    }

    /// Changes a value; true if it changed. Saved a little later.
    pub fn set(&self, key: &str, value: &str) -> Result<bool, Rejected> {
        Ok(!self.set_all(&Writes::from([(key.to_string(), Some(value.to_string()))]))?.is_empty())
    }

    /// Forgets a value. Saved a little later, like a change.
    pub fn remove(&self, key: &str) {
        let _ = self.set_all(&Writes::from([(key.to_string(), None)]));
    }

    /// Changes several values, or none of them if one can't be: nobody here ever sees only some, and no file has only some.
    /// Answers with the keys that changed. Saved a little later (`commit` waits for it, and counts only then).
    pub fn set_all(&self, writes: &Writes) -> Result<Vec<String>, Rejected> {
        for (key, value) in writes {
            check(key, value.as_deref().unwrap_or_default())?;
        }
        let mut st = self.inner.lock();
        let (new, goes): (Vec<_>, Vec<_>) = writes.iter().filter(|(key, value)| value.is_some() != st.values.contains_key(*key)).partition(|(_, value)| value.is_some());
        if !new.is_empty() && st.values.len() + st.promised + new.len() > MAX_KEYS + goes.len() {
            return Err(Rejected::Full);
        }
        let changed = put(&mut st.values, writes);
        if !changed.is_empty() {
            st.modes_rev += u64::from(changed.iter().any(|key| is_modes(key)));
            st.pending.touch(Instant::now());
            self.inner.wake.notify_all();
        }
        Ok(changed)
    }

    /// A page's change: like `set`, except for the keys only the app writes.
    pub fn set_from_page(&self, key: &str, value: &str) -> Result<bool, Rejected> {
        if NATIVE_ONLY.contains(&key) || is_modes(key) {
            return Err(Rejected::NativeOnly);
        }
        self.set(key, value)
    }

    /// Saves now whatever is unsaved.
    pub fn flush(&self) -> io::Result<()> {
        self.inner.save(MAX_FILE)
    }

    /// Saves now and stops the writer (Quit). Later changes stay in memory only.
    pub fn close(&self) {
        {
            let mut st = self.inner.lock();
            st.stop = true;
            self.inner.wake.notify_all();
        }
        if let Some(writer) = self.writer.lock().unwrap_or_else(|e| e.into_inner()).take() {
            let _ = writer.join();
        }
        let _ = self.flush();
    }
}

fn write_loop(inner: &Inner) {
    loop {
        {
            let mut st = inner.lock();
            loop {
                if st.stop {
                    return;
                }
                let now = Instant::now();
                match st.pending.due(&inner.timing) {
                    Some(due) if due <= now => break,
                    Some(due) => st = inner.wake.wait_timeout(st, due - now).unwrap_or_else(|e| e.into_inner()).0,
                    None => st = inner.wake.wait(st).unwrap_or_else(|e| e.into_inner()),
                }
            }
        }
        let _ = inner.save(MAX_FILE); // a failure is logged and retried
    }
}

// ---------- the pages' command ----------

/// A page changed a value: saved, and passed to every other page (the overlays on every monitor
/// and the settings window), which apply it to their runtimes. An unchanged value goes nowhere.
/// A switch for where companions go also changes the rules the finder follows, the language the tray's menu, and
/// "Check for updates automatically" what the updater does, at once.
#[tauri::command]
pub async fn store_set(
    window: WebviewWindow,
    settings: tauri::State<'_, Settings>,
    key: String,
    value: String,
) -> Result<(), String> {
    let app = window.app_handle();
    let from = window.label();
    let overlays = app.state::<Overlays>();
    if !overlays.is_overlay(from) && from != crate::panel::LABEL {
        return Err(format!("{from} may not change settings"));
    }
    if !settings.set_from_page(&key, &value).map_err(|e| format!("{}: {e}", short(&key)))? {
        return Ok(());
    }
    follow(
        &key,
        || overlays.set_places(|| crate::places::rules(|k| settings.get(k))),
        || crate::tray::write_again(app),
        || crate::updater::follow(app, &settings),
    );
    if crate::snow::is_about(&key) {
        crate::snow::follow(app);
    }
    overlays.stored(from, &key, &value);
    app.state::<Panel>().stored(from, &key, &value);
    Ok(())
}

/// What a changed setting means for the app itself: other rules for where companions go, another language for
/// what it writes itself, or that it looks for updates by itself or doesn't any more.
pub(crate) fn follow(key: &str, places: impl FnOnce(), language: impl FnOnce(), updates: impl FnOnce()) {
    if crate::places::is_rule(key) {
        places();
    }
    if key == crate::texts::CHOICE {
        language();
    }
    if key == turns::SWITCH {
        updates();
    }
}

/// For tests: a file nobody can read, as when another program holds it.
#[cfg(test)]
pub(crate) mod testing {
    use std::fs;
    use std::path::Path;
    #[cfg(unix)]
    use std::path::PathBuf;

    /// The file can't be read while this lives.
    pub(crate) struct Locked {
        #[cfg(unix)]
        path: PathBuf,
        #[cfg(windows)]
        _open: fs::File,
    }

    impl Locked {
        #[cfg(unix)]
        pub(crate) fn new(path: &Path) -> Locked {
            allow(path, false).unwrap();
            Locked { path: path.to_path_buf() }
        }

        /// Opened without sharing it: it can be neither read nor moved.
        #[cfg(windows)]
        pub(crate) fn new(path: &Path) -> Locked {
            use std::os::windows::fs::OpenOptionsExt;
            Locked { _open: fs::OpenOptions::new().read(true).share_mode(0).open(path).unwrap() }
        }
    }

    #[cfg(unix)]
    fn allow(path: &Path, yes: bool) -> std::io::Result<()> {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(path, fs::Permissions::from_mode(if yes { 0o600 } else { 0 }))
    }

    #[cfg(unix)]
    impl Drop for Locked {
        fn drop(&mut self) {
            let _ = allow(&self.path, true);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::testing::Locked;
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};

    /// A fresh folder for one test, removed when it ends.
    struct Folder(PathBuf);

    impl Folder {
        fn new(name: &str) -> Folder {
            static N: AtomicUsize = AtomicUsize::new(0);
            let n = N.fetch_add(1, Ordering::SeqCst);
            let dir = std::env::temp_dir().join(format!("companions-settings-test-{}-{name}-{n}", std::process::id()));
            let _ = fs::remove_dir_all(&dir);
            fs::create_dir_all(&dir).unwrap();
            Folder(dir)
        }
        fn file(&self, name: &str) -> PathBuf {
            self.0.join(name)
        }
        fn read(&self, name: &str) -> Option<String> {
            fs::read_to_string(self.file(name)).ok()
        }
        fn write(&self, name: &str, text: &str) {
            fs::write(self.file(name), text).unwrap();
        }
    }

    impl Drop for Folder {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn quiet_log() -> Log {
        Arc::new(|_| {})
    }

    /// A log the test can read.
    fn recording() -> (Log, Arc<Mutex<Vec<Value>>>) {
        let lines = Arc::new(Mutex::new(Vec::new()));
        let into = Arc::clone(&lines);
        (Arc::new(move |v| into.lock().unwrap().push(v)), lines)
    }

    /// Long enough that nothing saves on its own during a test.
    fn manual() -> Timing {
        Timing { quiet: Duration::from_secs(3600), at_most: Duration::from_secs(3600), retry: Duration::from_secs(3600) }
    }

    fn open(dir: &Folder) -> Opened {
        Settings::open(&dir.0, manual(), quiet_log())
    }

    fn saved_values(dir: &Folder) -> Value {
        let file: Value = serde_json::from_str(&dir.read(FILE).expect("settings.json")).unwrap();
        assert_eq!(file["version"], json!(VERSION));
        file["values"].clone()
    }

    fn wait_for(mut what: impl FnMut() -> bool, within: Duration) -> bool {
        let end = Instant::now() + within;
        while Instant::now() < end {
            if what() {
                return true;
            }
            std::thread::sleep(Duration::from_millis(5));
        }
        what()
    }

    #[cfg(unix)]
    #[test]
    fn startup_files_do_not_wait_for_a_pipe_writer() {
        use std::os::unix::{ffi::OsStrExt, fs::FileTypeExt};
        const CASE: &str = "COMPANIONS_STARTUP_PIPE_CASE";
        const PATHS: [&str; 4] = [FILE, crate::starts::FILE, "made/deleted/too-old.json", "made/drafts/deleted/too-old.json"];
        if let Ok(name) = std::env::var(CASE) {
            let dir = Folder::new("startup-pipe");
            let path = dir.file(&name);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            let c_path = std::ffi::CString::new(path.as_os_str().as_bytes()).unwrap();
            // SAFETY: the C string is a live, unused path in the test folder.
            assert_eq!(unsafe { libc::mkfifo(c_path.as_ptr(), 0o600) }, 0);
            match name.as_str() {
                FILE => {
                    let settings = open(&dir).settings;
                    assert!(!settings.saves());
                    settings.close();
                }
                crate::starts::FILE => {
                    let start = crate::starts::Starts::begin(&dir.0);
                    assert!(!start.needs_repair());
                    assert!(!start.clear());
                }
                name if name == PATHS[2] => { crate::made::Made::open(&dir.0, quiet_log()); }
                _ => { crate::drafts::Drafts::open(&dir.0, quiet_log()); }
            }
            assert!(fs::symlink_metadata(path).unwrap().file_type().is_fifo());
            return;
        }
        for path in PATHS {
            let mut child = std::process::Command::new(std::env::current_exe().unwrap())
                .args(["--exact", "settings::tests::startup_files_do_not_wait_for_a_pipe_writer"])
                .env(CASE, path)
                .stdout(std::process::Stdio::piped())
                .spawn().unwrap();
            if !wait_for(|| child.try_wait().unwrap().is_some(), Duration::from_secs(5)) {
                let _ = child.kill();
                let _ = child.wait();
                panic!("{path} held up startup");
            }
            let ended = child.wait_with_output().unwrap();
            assert!(ended.status.success(), "{path}");
            // (A name that no test has runs none, and that ends well too.)
            assert!(String::from_utf8_lossy(&ended.stdout).contains("1 passed"), "{path}: the case has to run");
        }
    }

    #[test]
    fn values_round_trip_through_the_file() {
        let dir = Folder::new("round-trip");
        let first = open(&dir);
        assert!(first.fresh, "no file yet: the first start");
        let s = first.settings;
        assert_eq!(s.get("activity"), None);
        assert_eq!(s.set("activity", "calm"), Ok(true));
        assert_eq!(s.set("activity", "calm"), Ok(false), "unchanged");
        s.set("companion.clawd", r#"{"skin":"gold","outfit":{"head":"crown","body":"none"}}"#).unwrap();
        s.set("desktop.size", "6").unwrap();
        s.set("odd \"key\" ü", "line\nbreak and ü").unwrap();
        assert_eq!(dir.read(FILE), None, "nothing is written before it is due");
        s.flush().unwrap();
        assert_eq!(saved_values(&dir)["activity"], json!("calm"));
        s.close();

        let again = open(&dir);
        assert!(!again.fresh);
        assert_eq!(again.settings.values(), s.values());
        assert_eq!(again.settings.get("odd \"key\" ü").as_deref(), Some("line\nbreak and ü"));
    }

    #[test]
    fn saving_waits_for_a_quiet_moment_but_not_forever() {
        let timing = Timing { quiet: Duration::from_millis(500), at_most: Duration::from_secs(2), retry: Duration::from_secs(5) };
        let t0 = Instant::now();
        let at = |ms: u64| t0 + Duration::from_millis(ms);
        let mut p = Pending::default();
        assert_eq!(p.due(&timing), None, "nothing to save");
        p.touch(at(0));
        assert_eq!(p.due(&timing), Some(at(500)));
        p.touch(at(300));
        assert_eq!(p.due(&timing), Some(at(800)), "half a second after the last change");
        for ms in (600..=3000).step_by(300) {
            p.touch(at(ms));
        }
        assert_eq!(p.due(&timing), Some(at(2000)), "changes that keep coming wait at most two seconds");
        p.retry_at = Some(at(5000));
        assert_eq!(p.due(&timing), Some(at(5000)), "after a failure, not before the retry");
    }

    #[test]
    fn the_writer_saves_on_its_own_after_the_quiet_time() {
        let dir = Folder::new("debounce");
        let timing = Timing { quiet: Duration::from_millis(80), at_most: Duration::from_millis(400), retry: Duration::from_secs(5) };
        let s = Settings::open(&dir.0, timing, quiet_log()).settings;
        let began = Instant::now();
        s.set("gatherings", "often").unwrap();
        std::thread::sleep(Duration::from_millis(20));
        // (A busy computer can wake this thread so late that the quiet time is over: then it may be there, rightly.)
        let soon = dir.read(FILE);
        if began.elapsed() < timing.quiet {
            assert_eq!(soon, None, "not yet");
        }
        assert!(wait_for(|| dir.read(FILE).is_some(), Duration::from_secs(2)), "saved after the quiet time");
        assert_eq!(saved_values(&dir)["gatherings"], json!("often"));

        // Changes every 20 ms for 0.8 s: saved at least once meanwhile (at most 0.4 s after the
        // first), and the last one is in the file once they stop.
        let start = Instant::now();
        let mut n = 0;
        let mut saved_during = false;
        while start.elapsed() < Duration::from_millis(800) {
            n += 1;
            s.set("panel.tab", &format!("tab {n}")).unwrap();
            saved_during |= saved_values(&dir)["panel.tab"] != Value::Null;
            std::thread::sleep(Duration::from_millis(20));
        }
        assert!(saved_during, "a steady stream of changes is still saved");
        let last = json!(format!("tab {n}"));
        assert!(wait_for(|| saved_values(&dir)["panel.tab"] == last, Duration::from_secs(2)));
        s.close();
    }

    #[test]
    fn the_history_writer_keeps_an_external_settings_replacement_and_its_own_save() {
        for external in [
            r#"{"version":1,"values":{"activity":"still"}}"#,
            r#"{"version":2,"values":{"activity":"still"}}"#,
        ] {
            let dir = Folder::new("external");
            dir.write(FILE, r#"{"version":1,"values":{"activity":"quiet"}}"#);
            dir.write(CORRUPT, "earlier recovery");
            let (log, lines) = recording();
            let timing = Timing { quiet: Duration::from_millis(20), at_most: Duration::from_millis(100), retry: Duration::from_millis(100) };
            let s = Settings::open(&dir.0, timing, log).settings;
            dir.write("replacement.json", external);
            fs::rename(dir.file("replacement.json"), dir.file(FILE)).unwrap();
            s.set(crate::places::SEEN, "[]").unwrap();
            assert!(wait_for(|| !lines.lock().unwrap().is_empty(), Duration::from_secs(5)));
            assert!(s.write_status().failed && !s.saved());
            assert_eq!(lines.lock().unwrap()[0]["kept_as"], recovery_name(2));
            assert!(s.flush().is_err());
            s.set("activity", "calm").unwrap();
            assert!(s.flush().is_err());
            s.close();
            assert_eq!(dir.read(FILE).as_deref(), Some(external));
            assert_eq!(dir.read(CORRUPT).as_deref(), Some("earlier recovery"));
            let recovered: Value = serde_json::from_str(&dir.read(&recovery_name(2)).unwrap()).unwrap();
            assert_eq!(recovered["values"]["activity"], "calm");
            assert_eq!(recovered["values"][crate::places::SEEN], "[]");
            assert_eq!(dir.read(&recovery_name(3)), None, "a second edit reused this run's recovery");
        }
    }

    #[test]
    fn a_save_recreates_settings_deleted_during_the_run() {
        let dir = Folder::new("settings-deleted");
        dir.write(FILE, r#"{"version":1,"values":{"language":"en"}}"#);
        let settings = open(&dir).settings;
        fs::remove_file(dir.file(FILE)).unwrap();
        settings.set("activity", "calm").unwrap();
        settings.flush().unwrap();
        assert_eq!(saved_values(&dir), json!({ "language": "en", "activity": "calm" }));
        assert_eq!(dir.read(CORRUPT), None);
        settings.close();
    }

    #[test]
    fn a_start_removes_old_temporary_files_of_ours_and_nothing_else() {
        let dir = Folder::new("temporaries");
        let now = SystemTime::now();
        let old = now - OLD_TEMPORARY - Duration::from_secs(60);
        for (name, at) in [(".companions-7-1.tmp", old), (".companions-7-2.tmp", now), (".companions-7.tmp", old), (".companions-me-1.tmp", old), (TEMPORARY, old)] {
            dir.write(name, "half");
            fs::File::options().write(true).open(dir.file(name)).unwrap().set_modified(at).unwrap();
        }
        open(&dir).settings.close();
        let mut left: Vec<String> = fs::read_dir(&dir.0).unwrap().map(|entry| entry.unwrap().file_name().into_string().unwrap()).collect();
        left.sort();
        assert_eq!(left, [".companions-7-2.tmp", ".companions-7.tmp", ".companions-me-1.tmp", TEMPORARY]);
    }

    #[test]
    fn a_failed_write_cleans_only_its_own_file_while_another_save_is_under_way() {
        let dir = Folder::new("two-writers");
        dir.write(FILE, "previous");
        let result = replace_with(&dir.0, &dir.file(FILE), "first", |_| {
            write_atomic(&dir.0, "other.json", "second")?;
            Err(io::ErrorKind::StorageFull.into())
        });
        assert_eq!(result.unwrap_err().kind(), io::ErrorKind::StorageFull);
        assert_eq!(dir.read(FILE).as_deref(), Some("previous"));
        assert_eq!(dir.read("other.json").as_deref(), Some("second"));
        assert_eq!(fs::read_dir(&dir.0).unwrap().count(), 2);
    }

    #[test]
    fn the_file_is_replaced_whole() {
        let dir = Folder::new("atomic");
        let s = open(&dir).settings;
        s.set("activity", "calm").unwrap();
        s.flush().unwrap();
        assert_eq!(dir.read(TEMPORARY), None, "no temporary file is left behind");

        // A crash between writing the temporary file and replacing: the old file is intact and the
        // leftover is ignored, even by the next save.
        dir.write(TEMPORARY, "{ half a fi");
        let s = open(&dir).settings;
        assert_eq!(s.get("activity").as_deref(), Some("calm"));
        s.set("activity", "lively").unwrap();
        s.flush().unwrap();
        assert_eq!(saved_values(&dir)["activity"], json!("lively"));
        assert_eq!(dir.read(TEMPORARY).as_deref(), Some("{ half a fi"));

        // All temporary names are taken: the save fails, the old
        // file stays as it was, and the change is saved once that is fixed.
        block_writes(&dir.0, true);
        s.set("activity", "sleepy").unwrap();
        assert!(s.flush().is_err());
        assert_eq!(saved_values(&dir)["activity"], json!("lively"));
        block_writes(&dir.0, false);
        s.flush().unwrap();
        assert_eq!(saved_values(&dir)["activity"], json!("sleepy"));
    }

    #[test]
    fn a_failed_save_is_logged_and_tried_again() {
        let dir = Folder::new("retry");
        let (log, lines) = recording();
        let timing = Timing { quiet: Duration::from_millis(20), at_most: Duration::from_millis(100), retry: Duration::from_millis(150) };
        let panel = Panel::default();
        let heard = panel.listen();
        let s = Settings::open_with_panel(&dir.0, timing, log, panel).settings;
        fs::create_dir(dir.file(FILE)).unwrap();
        assert!(s.set_from_page("activity", "calm").unwrap());
        assert!(wait_for(|| !lines.lock().unwrap().is_empty(), Duration::from_secs(2)));
        assert_eq!(lines.lock().unwrap()[0]["problem"], json!("save failed"));
        let failure = json!({ "type": "settingsWrite", "rev": 1, "failed": true });
        assert_eq!(*heard.lock().unwrap(), [failure.clone()]);
        assert!(s.set_from_page("activity", "still").unwrap());
        assert!(s.flush().is_err());
        assert!(s.write_status().failed, "the failed close still leaves a warning for the next window");
        fs::remove_dir(dir.file(FILE)).unwrap();
        assert!(wait_for(|| heard.lock().unwrap().len() >= 2, Duration::from_secs(2)));
        assert_eq!(*heard.lock().unwrap(), [failure, json!({ "type": "settingsWrite", "rev": 2, "failed": false })]);
        assert!(!s.write_status().failed);
        s.close();
        let again = open(&dir).settings;
        assert_eq!(again.get("activity").as_deref(), Some("still"));
        again.close();
    }

    const CORRUPT: &str = "settings.corrupt.json";

    #[test]
    fn successive_damaged_files_keep_their_own_bytes_even_when_all_names_are_taken() {
        let dir = Folder::new("successive");
        let names = [CORRUPT, "settings.corrupt-2.json", "settings.corrupt-3.json", "settings.corrupt-4.json", "settings.corrupt-5.json"];
        let damaged = |n: usize| if n < 2 { format!("{{\"version\":{n},").into_bytes() } else { vec![0xff, n as u8] };
        for n in 0..=names.len() {
            fs::write(dir.file(FILE), damaged(n)).unwrap();
            let s = open(&dir).settings;
            s.set("activity", "calm").unwrap();
            assert_eq!(s.flush().is_ok(), n < names.len());
            s.close();
            for (i, name) in names.iter().enumerate().take(n + 1) {
                assert_eq!(fs::read(dir.file(name)).unwrap(), damaged(i));
            }
        }
        assert_eq!(fs::read(dir.file(FILE)).unwrap(), damaged(5));
        fs::remove_file(dir.file(names[2])).unwrap();
        let s = open(&dir).settings;
        assert!(s.saves());
        assert_eq!(fs::read(dir.file(names[2])).unwrap(), damaged(5));
        s.close();
    }

    #[test]
    fn a_corrupt_file_is_kept_aside_and_the_app_starts_from_defaults() {
        for (name, text) in [
            ("garbage", "{ \"version\": 1, \"values\": { \"activ"),
            ("not-an-object", "[1, 2, 3]"),
            ("no-version", r#"{ "values": { "activity": "calm" } }"#),
            ("values-not-an-object", r#"{ "version": 1, "values": "calm" }"#),
            ("not-utf8", "\u{FFFD}"),
        ] {
            let dir = Folder::new(name);
            if name == "not-utf8" {
                fs::write(dir.file(FILE), [0x7b, 0xff, 0xfe, 0x7d]).unwrap();
            } else {
                dir.write(FILE, text);
            }
            let (log, lines) = recording();
            let opened = Settings::open(&dir.0, manual(), log);
            assert!(!opened.fresh, "{name}: not a first start");
            assert!(opened.settings.values().is_empty(), "{name}: defaults");
            assert!(dir.file(CORRUPT).exists(), "{name}: the copy is kept");
            if name != "not-utf8" {
                assert_eq!(dir.read(CORRUPT).as_deref(), Some(text), "{name}: kept as it was");
            }
            assert_eq!(dir.read(FILE), None, "{name}: moved out of the way");
            let line = lines.lock().unwrap()[0].clone();
            assert_eq!(line["kept_as"], json!(CORRUPT), "{name}: logged");
            // The next save writes a good file next to the kept copy.
            opened.settings.set("activity", "calm").unwrap();
            opened.settings.flush().unwrap();
            assert_eq!(saved_values(&dir)["activity"], json!("calm"));
            assert!(dir.file(CORRUPT).exists());
        }
    }

    const GOOD: &str = r#"{ "version": 1, "values": { "activity": "calm" } }"#;

    #[test]
    fn a_file_another_program_holds_for_a_moment_is_read_after_all() {
        let dir = Folder::new("held");
        dir.write(FILE, GOOD);
        // Held at the first try, let go before the second.
        let mut lock = Some(Locked::new(&dir.file(FILE)));
        let mut tries = Vec::new();
        let loaded = load_with(&dir.0, || {
            let read = read_bounded(&dir.file(FILE), MAX_FILE);
            tries.push(read.is_ok());
            drop(lock.take());
            read
        });
        assert_eq!(tries, [false, true]);
        assert_eq!(loaded.values["activity"], "calm");
        assert!(!loaded.fresh && !loaded.left_alone && loaded.notes.is_empty());

        let (log, lines) = recording();
        let opened = Settings::open(&dir.0, manual(), log);
        assert!(!opened.fresh);
        assert_eq!(opened.settings.get("activity").as_deref(), Some("calm"));
        assert_eq!(dir.read(FILE).as_deref(), Some(GOOD));
        assert!(lines.lock().unwrap().is_empty() && !dir.file(CORRUPT).exists());
        opened.settings.set("activity", "lively").unwrap();
        opened.settings.flush().unwrap();
        assert_eq!(saved_values(&dir)["activity"], json!("lively"), "and saving goes on as ever");
    }

    #[test]
    fn a_file_that_goes_away_while_it_is_tried_again_is_no_first_start() {
        let dir = Folder::new("goes-away");
        let mut kinds = [io::ErrorKind::PermissionDenied, io::ErrorKind::NotFound].into_iter();
        let loaded = load_with(&dir.0, || Err(kinds.next().unwrap().into()));
        assert!(!loaded.fresh, "its settings are only out of reach");
        assert!(loaded.left_alone, "nothing is written where it may be back in a moment");

        let loaded = load_with(&dir.0, || Err(io::ErrorKind::NotFound.into()));
        assert!(loaded.fresh && !loaded.left_alone, "no file at all is one");
    }

    #[test]
    fn a_file_that_cannot_be_read_is_left_alone_and_there_at_the_next_start() {
        let dir = Folder::new("left-alone");
        dir.write(FILE, GOOD);
        let lock = Locked::new(&dir.file(FILE));
        let (log, lines) = recording();
        let timing = Timing { quiet: Duration::from_millis(10), at_most: Duration::from_millis(20), retry: Duration::from_millis(10) };
        let opened = Settings::open(&dir.0, timing, log);
        drop(lock);
        assert!(!opened.fresh, "not a first start");
        let s = opened.settings;
        assert!(!s.saves(), "and the settings window can say so");
        assert!(s.values().is_empty(), "defaults");
        let line = lines.lock().unwrap()[0].clone();
        assert_eq!((&line["problem"], &line["kept_as"], &line["saving"]), (&json!("unreadable"), &Value::Null, &json!(false)));

        // Changes hold while the app runs. The writer gives up on them instead of trying for ever.
        assert_eq!(s.set("activity", "lively"), Ok(true));
        assert_eq!(s.get("activity").as_deref(), Some("lively"));
        assert!(wait_for(|| s.inner.lock().pending.first.is_none(), Duration::from_secs(2)));
        assert!(s.flush().is_err(), "whoever has to know that it is saved hears that it isn't");
        s.set("language", "de").unwrap();
        s.close();
        assert_eq!(dir.read(FILE).as_deref(), Some(GOOD));
        assert_eq!(fs::read_dir(&dir.0).unwrap().count(), 1, "and there is no copy of it");
        // The next start finds every setting.
        let again = open(&dir);
        assert!(again.settings.saves());
        assert_eq!(again.settings.get("activity").as_deref(), Some("calm"));
        again.settings.set("activity", "still").unwrap();
        again.settings.flush().unwrap();
        assert_eq!(saved_values(&dir)["activity"], json!("still"));
    }

    #[test]
    fn with_the_whole_file_lost_the_app_checks_for_updates_like_with_none() {
        let dir = Folder::new("switch-lost");
        dir.write(FILE, &format!(r#"{{"version":1,"values":{{"{}":"false","activity":"calm""#, turns::SWITCH));
        assert!(turns::is_on(saved(&dir.0, turns::SWITCH).as_deref()));
        let s = open(&dir).settings;
        assert!(s.values().is_empty() && turns::is_on(s.get(turns::SWITCH).as_deref()));
    }

    #[test]
    fn a_damaged_file_that_cannot_be_kept_aside_is_left_alone_too() {
        let dir = Folder::new("damaged-stays");
        let text = "{ half a fi";
        dir.write(FILE, text);
        for n in 1..=MAX_CORRUPT {
            fs::create_dir(dir.file(&crate::kept::numbered("settings.corrupt", n))).unwrap();
        }
        let s = open(&dir).settings;
        s.set("activity", "calm").unwrap();
        assert!(s.flush().is_err());
        s.close();
        assert_eq!(dir.read(FILE).as_deref(), Some(text));
        // Once there is room for it, it is kept aside and saving goes on.
        fs::remove_dir_all(dir.file(CORRUPT)).unwrap();
        let s = open(&dir).settings;
        assert_eq!(dir.read(CORRUPT).as_deref(), Some(text));
        s.set("activity", "calm").unwrap();
        s.flush().unwrap();
        assert_eq!(saved_values(&dir)["activity"], json!("calm"));
    }

    #[test]
    fn a_file_from_a_newer_version_is_kept_and_not_misread() {
        let dir = Folder::new("newer");
        let text = r#"{ "version": 2, "values": { "activity": { "level": "calm" } } }"#;
        dir.write(FILE, text);
        dir.write("settings.v2.json", "earlier backup");
        for _ in 0..2 {
            let (log, lines) = recording();
            let opened = Settings::open(&dir.0, manual(), log);
            let s = opened.settings;
            assert!(!opened.fresh && s.values().is_empty());
            assert!(!s.saves() && s.from_newer_app());
            assert_eq!(lines.lock().unwrap()[0]["saving"], false);
            assert_eq!(s.set("activity", "lively"), Ok(true));
            assert!(s.flush().is_err());
            s.close();
            assert_eq!(dir.read(FILE).as_deref(), Some(text));
            assert_eq!(dir.read("settings.v2.json").as_deref(), Some("earlier backup"));
        }
        let newer: Value = serde_json::from_str(&dir.read(FILE).unwrap()).unwrap();
        assert_eq!(newer["values"]["activity"]["level"], "calm");
        assert!(matches!(parse(r#"{"values":1e400,"version":2.0}"#), Parsed::Newer(2)));
        assert!(matches!(parse(r#"{"version":1e400}"#), Parsed::Newer(_)));
        assert!(matches!(parse(r#"{ "version": 0, "values": {} }"#), Parsed::Corrupt(why) if why == "unknown version 0"));
        assert!(matches!(parse(r#"{ "version": 1 }"#), Parsed::Good { .. }), "no values yet is fine");
    }

    #[test]
    fn keys_and_fields_it_does_not_know_are_kept() {
        let dir = Folder::new("unknown");
        dir.write(FILE, r#"{ "version": 1, "written_by": { "app": "0.9" }, "values": { "future.thing": "x", "activity": "calm" } }"#);
        let s = open(&dir).settings;
        s.set("activity", "lively").unwrap();
        s.flush().unwrap();
        let file: Value = serde_json::from_str(&dir.read(FILE).unwrap()).unwrap();
        assert_eq!(file["values"]["future.thing"], json!("x"));
        assert_eq!(file["values"]["activity"], json!("lively"));
        assert_eq!(file["written_by"], json!({ "app": "0.9" }));
    }

    #[test]
    fn dense_unknown_fields_remain_small_enough_to_save_and_reopen() {
        let dir = Folder::new("dense-extra");
        let dense = format!("{}[{}0]{}", "[".repeat(60), "0,".repeat(500), "]".repeat(60));
        dir.write(FILE, &format!(r#"{{"version":1,"values":{{}},"future":{dense}}}"#));
        let settings = open(&dir).settings;
        settings.set("activity", "calm").unwrap();
        settings.inner.save(2048).unwrap();
        settings.close();
        let saved = dir.read(FILE).unwrap();
        assert!(saved.len() <= 2048);
        assert!(saved.contains(&dense));
        assert_eq!(open(&dir).settings.get("activity").as_deref(), Some("calm"));
    }

    #[test]
    fn dense_invalid_entries_are_kept_aside_when_the_member_limit_is_hit() {
        let dir = Folder::new("dense-entries");
        let entries = (0..=2 * MAX_KEYS).map(|i| format!(r#""key.{i}":[0,0,0,0]"#)).collect::<Vec<_>>().join(",");
        let text = format!(r#"{{"version":1,"values":{{{entries}}}}}"#);
        dir.write(FILE, &text);
        let (log, lines) = recording();
        let settings = Settings::open(&dir.0, manual(), log).settings;
        assert!(settings.values().is_empty());
        assert_eq!(lines.lock().unwrap()[0]["problem"], "corrupt");
        assert_eq!(dir.read("settings.corrupt.json").as_deref(), Some(text.as_str()));
    }

    #[test]
    fn a_recovery_log_does_not_quote_the_malformed_values_field() {
        let dir = Folder::new("log-values");
        let text = r#"{"version":1,"values":"Private settings text"}"#;
        dir.write(FILE, text);
        let (log, lines) = recording();
        let opened = Settings::open(&dir.0, manual(), log);
        assert!(opened.settings.values().is_empty());
        let report = &lines.lock().unwrap()[0];
        assert_eq!(report["kept_as"], recovery_name(1));
        assert_eq!(opened.settings.kept_aside(), Some(CORRUPT));
        assert!(!report.to_string().contains("Private settings text"));
        assert!(!report.to_string().contains(dir.0.to_str().unwrap()));
        assert_eq!(dir.read(&recovery_name(1)).as_deref(), Some(text));
        opened.settings.close();
    }

    #[test]
    fn an_over_limit_save_leaves_the_previous_settings_in_place() {
        let dir = Folder::new("output-limit");
        let original = r#"{"version":1,"values":{"activity":"calm"}}"#;
        dir.write(FILE, original);
        let settings = open(&dir).settings;
        settings.set("extra", &"x".repeat(200)).unwrap();
        assert!(settings.inner.save(128).is_err());
        assert_eq!(dir.read(FILE).as_deref(), Some(original));
        assert!(settings.write_status().failed);
        settings.flush().unwrap();
        assert_eq!(saved_values(&dir)["extra"], "x".repeat(200));
    }

    #[test]
    fn keys_values_and_their_number_are_bounded() {
        let dir = Folder::new("bounds");
        let s = open(&dir).settings;
        assert_eq!(s.set("", "x"), Err(Rejected::Key));
        assert_eq!(s.set(&"k".repeat(MAX_KEY + 1), "x"), Err(Rejected::Key));
        assert_eq!(s.set("tab\there", "x"), Err(Rejected::Key));
        assert_eq!(s.set(&"k".repeat(MAX_KEY), "x"), Ok(true));
        assert_eq!(s.set("big", &"v".repeat(MAX_VALUE + 1)), Err(Rejected::Value));
        assert_eq!(s.set("big", &"v".repeat(MAX_VALUE)), Ok(true));
        for i in s.values().len()..MAX_KEYS {
            s.set(&format!("key.{i}"), "1").unwrap();
        }
        assert_eq!(s.set("one.more", "1"), Err(Rejected::Full));
        assert_eq!(s.set("key.10", "changed"), Ok(true), "a key that exists may still change");
        assert_eq!(s.values().len(), MAX_KEYS);
        // Pages never write who is on screen, nor the list of apps companions have been in (but
        // they do switch apps off).
        assert_eq!(s.set_from_page("onScreen", "[]"), Err(Rejected::NativeOnly));
        assert_eq!(s.set_from_page(crate::cast::SAVED_KEY, "[]"), Err(Rejected::NativeOnly));
        assert_eq!(s.set_from_page(crate::places::SEEN, "[]"), Err(Rejected::NativeOnly));
        assert_eq!(s.set_from_page(crate::look::KEY, "{}"), Err(Rejected::NativeOnly), "its look has a command of its own");
        assert_eq!(s.set_from_page(crate::overlay::HINTED, "1"), Err(Rejected::NativeOnly), "the hint has a command of its own");
        assert_eq!(s.set_from_page(crate::overlay::FLASHING_TOLD, "1"), Err(Rejected::NativeOnly), "and so has the notice about flashing");
        assert_eq!(s.set_from_page(crate::modes::KEY, "{}"), Err(Rejected::NativeOnly), "and the screen's mode, too");
        assert_eq!(s.set_from_page(crate::modes::BEGUN, "1"), Err(Rejected::NativeOnly));
        assert_eq!(s.set_from_page(crate::snow::ONCE, "{}"), Err(Rejected::NativeOnly), "snow for once has a command of its own");
        for key in ["modes.ambient", "modes.of.bit", "modes.all", "modes.taken", "modes."] {
            assert_eq!(s.set_from_page(key, "{}"), Err(Rejected::NativeOnly), "{key}: what is changed about the modes is saved together");
        }
        assert_eq!((s.values().len(), s.get(crate::snow::ONCE), s.for_page().1), (MAX_KEYS, None, SavedModes::default()), "nothing of that was taken");
        let fresh = Folder::new("bounds-places");
        assert_eq!(open(&fresh).settings.set_from_page(crate::places::OFF, r#"["notepad.exe"]"#), Ok(true));
        assert_eq!(open(&fresh).settings.set_from_page("mode.bit", "still"), Ok(true), "a companion's own mode is the pages' to change");

        // A file out of bounds: the good entries stay, the rest is dropped and logged.
        let dir = Folder::new("bounds-file");
        let mut values = Map::new();
        // Sorted or in insertion order, "a.ok" comes first, so it is kept before the bound is hit.
        values.insert("a.ok".into(), json!("1"));
        values.insert("b.n".into(), json!(5));
        values.insert("k".repeat(MAX_KEY + 1), json!("x"));
        values.insert("huge".into(), json!("v".repeat(MAX_VALUE + 1)));
        for i in 0..MAX_KEYS + 10 {
            values.insert(format!("many.{i:04}"), json!("1"));
        }
        dir.write(FILE, &json!({ "version": 1, "values": values }).to_string());
        let (log, lines) = recording();
        let s = Settings::open(&dir.0, manual(), log).settings;
        assert_eq!(s.values().len(), MAX_KEYS);
        assert_eq!(s.get("a.ok").as_deref(), Some("1"));
        assert_eq!(s.get("b.n"), None);
        assert_eq!(s.get("huge"), None);
        let line = lines.lock().unwrap()[0].clone();
        assert_eq!(line["problem"], json!("dropped"));
        assert!(line["count"].as_u64().unwrap() >= 13);
        assert_eq!(dir.read("settings.corrupt.json").unwrap(), json!({ "version": 1, "values": values }).to_string());

        // A file far too big is not read at all.
        let dir = Folder::new("too-big");
        let file = fs::File::create(dir.file(FILE)).unwrap();
        file.set_len(MAX_FILE + 1).unwrap();
        drop(file);
        let opened = open(&dir);
        assert!(opened.settings.values().is_empty());
        assert!(!opened.settings.saves());
        assert_eq!(dir.file(FILE).metadata().unwrap().len(), MAX_FILE + 1);
    }

    fn writes(list: &[(&str, Option<&str>)]) -> Writes {
        list.iter().map(|(key, value)| (key.to_string(), value.map(str::to_owned))).collect()
    }

    /// Saves these together, whatever is there.
    fn together(s: &Settings, list: &[(&str, Option<&str>)]) -> Commit {
        s.commit(|_, _| Ok(writes(list)))
    }

    #[test]
    fn several_values_change_together_or_not_at_all() {
        let dir = Folder::new("set-all");
        let s = open(&dir).settings;
        for i in 0..MAX_KEYS - 1 {
            s.set(&format!("key.{i}"), "1").unwrap();
        }
        s.flush().unwrap();
        let before = s.values();
        let too_long = "v".repeat(MAX_VALUE + 1);
        for (list, why) in [
            ([("a", Some("1")), ("b", Some("1"))], Rejected::Full),
            ([("a", Some("1")), ("key.1", Some(too_long.as_str()))], Rejected::Value),
            ([("a", Some("1")), ("", None)], Rejected::Key),
        ] {
            assert_eq!(s.set_all(&writes(&list)), Err(why));
            assert!(s.values() == before && s.saved());
        }
        // One that goes makes room.
        let changed = s.set_all(&writes(&[("a", Some("1")), ("b", Some("1")), ("key.1", None), ("key.2", Some("1")), ("none", None)]));
        assert_eq!(changed.unwrap(), ["a", "b", "key.1"], "those that are another now");
        assert!(s.values().len() == MAX_KEYS && !s.saved());
        s.flush().unwrap();
        assert_eq!(saved_values(&dir), json!(s.values()));
        assert!(s.set_all(&writes(&[("a", Some("1")), ("none", None)])).unwrap().is_empty() && s.saved(), "nothing to save");
    }

    #[test]
    fn a_new_installation_has_what_is_saved_for_the_modes_in_force_from_its_first_write_on() {
        let taken = crate::modes::TAKEN;
        let start = |dir: &Folder, in_force: bool| Settings::open_by(&dir.0, manual(), quiet_log(), Panel::default(), in_force);
        let firsts: [fn(&Settings); 3] = [
            |_| {},
            |s| drop(s.set("activity", "calm")),
            |s| drop(together(s, &[("modes.ambient", Some("{}"))])),
        ];
        for first in firsts {
            let dir = Folder::new("fresh");
            let Opened { settings: s, fresh } = start(&dir, true);
            assert!(fresh && !s.saved(), "it is to be written");
            assert_eq!(s.for_page().1, SavedModes { is: Values::from([(taken.into(), "1".into())]), rev: 0 });
            assert_eq!(dir.read(FILE), None);
            first(&s);
            if dir.read(FILE).is_none() {
                s.flush().unwrap();
            }
            assert_eq!(saved_values(&dir)[taken], "1", "in the first file there is");
            let Opened { settings: again, fresh } = start(&dir, true);
            assert!(!fresh && again.saved());
            assert_eq!(again.values(), s.values());
        }
        // As long as nothing could be written, each start is the first.
        let dir = Folder::new("fresh-failed");
        block_writes(&dir.0, true);
        for _ in 0..2 {
            let Opened { settings: s, fresh } = start(&dir, true);
            assert!(s.flush().is_err() && fresh && s.get(taken).is_some());
        }
        block_writes(&dir.0, false);
        // Any file there is may be an older version's: its settings have to be taken over first.
        for text in [r#"{ "version": 1, "values": {} }"#, r#"{ "version": 1, "values": { "activity": "calm" } }"#, r#"{ "version": 2 }"#, "{ half a fi"] {
            dir.write(FILE, text);
            let Opened { settings: s, fresh } = start(&dir, true);
            assert_eq!((fresh, s.get(taken)), (false, None), "{text}");
        }
        // And where none of it is in force, the settings that count are the ones from before.
        let dir = Folder::new("fresh-not-in-force");
        let Opened { settings: s, fresh } = start(&dir, false);
        assert!(fresh && s.saved() && s.values().is_empty());
    }

    #[test]
    fn several_values_are_saved_in_one_write_with_all_that_is_there() {
        let dir = Folder::new("together");
        dir.write(FILE, r#"{ "version": 1, "written_by": { "app": "0.9" }, "values": { "future.thing": "x", "modes.ambient": "{}", "modes.wild": "{ half a fi" } }"#);
        let s = open(&dir).settings;
        s.set("activity", "calm").unwrap();
        let Commit { done, modes } = together(&s, &[("modes.ambient", Some("{\"on\":{}}")), ("modes.of.bit", Some("{}")), ("modes.wild", None), ("modes.lively", None)]);
        assert_eq!(done.unwrap(), ["modes.ambient", "modes.of.bit", "modes.wild"], "those that are another now");
        let is = Values::from([("modes.ambient".into(), "{\"on\":{}}".into()), ("modes.of.bit".into(), "{}".into())]);
        assert_eq!(modes, SavedModes { is: is.clone(), rev: 1 });
        // (The file, without waiting: what was still unsaved went along.)
        let file: Value = serde_json::from_str(&dir.read(FILE).unwrap()).unwrap();
        assert_eq!(file["values"], json!({ "activity": "calm", "future.thing": "x", "modes.ambient": "{\"on\":{}}", "modes.of.bit": "{}" }));
        assert_eq!(file["written_by"], json!({ "app": "0.9" }));
        assert!(s.saved(), "nothing waits any more");
        // A page gets them by themselves, with their number.
        let others = Values::from([("activity".into(), "calm".into()), ("future.thing".into(), "x".into())]);
        assert_eq!(s.for_page(), (others, SavedModes { is, rev: 1 }));
        // Nothing changes by what is there already.
        fs::remove_file(dir.file(FILE)).unwrap();
        let Commit { done, modes } = together(&s, &[("modes.ambient", Some("{\"on\":{}}")), ("modes.wild", None)]);
        assert_eq!((done.unwrap().len(), modes.rev), (0, 1));
        assert_eq!(dir.read(FILE), None, "and nothing is written for it");
        // The number is that of what is under `modes.` alone, whoever changes it.
        assert_eq!(together(&s, &[("other", Some("1"))]).modes.rev, 1);
        s.set("mode", "{}").unwrap();
        assert_eq!(s.for_page().1.rev, 1);
        s.remove("modes.of.bit");
        s.remove("modes.of.bit");
        assert_eq!(s.for_page().1.rev, 2);
    }

    #[test]
    fn a_refusal_says_what_it_went_by_and_changes_nothing() {
        let dir = Folder::new("together-refused");
        let s = open(&dir).settings;
        together(&s, &[("modes.ambient", Some("1"))]).done.unwrap();
        let before = dir.read(FILE);
        let Commit { done, modes } = s.commit(|saved, rev| {
            assert_eq!((saved.get("modes.ambient").map(String::as_str), rev), (Some("1"), 1));
            Err(Why::Conflict)
        });
        assert_eq!(done, Err(Why::Conflict));
        assert_eq!(modes, SavedModes { is: Values::from([("modes.ambient".into(), "1".into())]), rev: 1 });
        assert_eq!((dir.read(FILE), s.for_page().1), (before, modes));
    }

    #[test]
    fn what_has_no_room_is_refused_as_a_whole_and_pushes_nothing_out() {
        let dir = Folder::new("together-full");
        let s = open(&dir).settings;
        let refused = |list: &[(&str, Option<&str>)], max: u64| {
            let before = (dir.read(FILE), s.values(), s.for_page().1);
            let Commit { done, modes } = s.inner.commit(max, |_, _| Ok(writes(list)));
            assert_eq!((done, &modes), (Err(Why::Full), &before.2));
            assert_eq!((dir.read(FILE), s.values(), s.for_page().1), before);
        };
        // A value's bytes, not its letters.
        let (most, more) = ("é".repeat(MAX_VALUE / 2), "é".repeat(MAX_VALUE / 2) + "e");
        refused(&[("modes.ambient", Some("1")), ("modes.wild", Some(&more))], MAX_FILE);
        together(&s, &[("modes.ambient", Some("1")), ("modes.wild", Some(&most))]).done.unwrap();
        // The file: what it takes now is too small for more.
        let size = dir.read(FILE).unwrap().len() as u64;
        refused(&[("modes.ambient", Some("12"))], size);
        s.inner.commit(size, |_, _| Ok(writes(&[("modes.ambient", Some("2"))]))).done.unwrap();
        // The names: as many as there are after it.
        for i in s.values().len()..MAX_KEYS - 1 {
            s.set(&format!("key.{i}"), "1").unwrap();
        }
        refused(&[("modes.all", Some("1")), ("modes.lively", Some("1"))], MAX_FILE);
        refused(&[("modes.all", Some("1")), ("modes.lively", Some("1")), ("modes.relaxed", None)], MAX_FILE);
        together(&s, &[("modes.all", Some("1")), ("modes.lively", Some("1")), ("modes.wild", None)]).done.unwrap();
        assert_eq!(s.values().len(), MAX_KEYS);
        // While they are written, nobody takes their room.
        s.remove("modes.all");
        s.inner.lock().promised = 1;
        assert_eq!(s.set("one.more", "1"), Err(Rejected::Full));
        s.inner.lock().promised = 0;
        assert_eq!(s.set("one.more", "1"), Ok(true));
    }

    #[test]
    fn a_write_that_fails_changes_nothing_and_what_was_unsaved_waits_again() {
        let dir = Folder::new("together-failed");
        let (log, lines) = recording();
        let s = Settings::open(&dir.0, manual(), log).settings;
        together(&s, &[("modes.ambient", Some("1"))]).done.unwrap();
        let before = (dir.read(FILE), s.values(), s.for_page().1);
        block_writes(&dir.0, true);
        let list = [("modes.ambient", Some("2")), ("modes.of.bit", Some("1"))];
        let Commit { done, modes } = together(&s, &list);
        assert_eq!((done, &modes), (Err(Why::Failed), &before.2));
        assert_eq!((dir.read(FILE), s.values(), s.for_page().1), before);
        assert!(s.saved(), "nothing is left over that would have to be saved");
        assert_eq!(lines.lock().unwrap().pop().unwrap()["problem"], "save together failed");
        // With a change of something else that isn't saved yet: it still is to be.
        s.set("activity", "calm").unwrap();
        assert_eq!(together(&s, &list).done, Err(Why::Failed));
        assert!(!s.saved() && s.inner.lock().pending.retry_at.is_some());
        assert_eq!(dir.read(FILE), before.0);
        // A start after that finds what there was.
        let again = open(&dir).settings;
        assert_eq!(again.for_page().1.is, before.2.is);
        block_writes(&dir.0, false);
        // What waited goes along with the next one that works.
        assert_eq!(together(&s, &list).done.unwrap().len(), 2);
        assert_eq!(saved_values(&dir), json!({ "activity": "calm", "modes.ambient": "2", "modes.of.bit": "1" }));
        assert!(s.saved());
    }

    #[test]
    fn one_that_works_after_a_save_that_did_not_says_so() {
        let dir = Folder::new("together-status");
        let panel = Panel::default();
        let heard = panel.listen();
        let s = Settings::open_with_panel(&dir.0, manual(), quiet_log(), panel).settings;
        s.set("activity", "calm").unwrap();
        block_writes(&dir.0, true);
        assert!(s.flush().is_err());
        assert_eq!(together(&s, &[("modes.ambient", Some("1"))]).done, Err(Why::Failed));
        block_writes(&dir.0, false);
        together(&s, &[("modes.ambient", Some("1"))]).done.unwrap();
        assert!(s.saved() && !s.write_status().failed);
        let failed: Vec<_> = heard.lock().unwrap().iter().map(|e| (e["type"].clone(), e["rev"].clone(), e["failed"].clone())).collect();
        assert_eq!(failed, [(json!("settingsWrite"), json!(1), json!(true)), (json!("settingsWrite"), json!(2), json!(false))]);
    }

    #[test]
    fn a_file_somebody_else_wrote_stays_and_the_recovery_file_gets_what_counts_here() {
        let dir = Folder::new("together-outside");
        let s = open(&dir).settings;
        together(&s, &[("modes.ambient", Some("1"))]).done.unwrap();
        let other = r#"{ "version": 1, "values": { "modes.ambient": "theirs" } }"#;
        dir.write(FILE, other);
        for _ in 0..2 {
            let Commit { done, modes } = together(&s, &[("modes.ambient", Some("2"))]);
            assert_eq!((done, modes.is["modes.ambient"].as_str(), modes.rev), (Err(Why::Failed), "1", 1));
            assert_eq!((dir.read(FILE).as_deref(), s.get("modes.ambient").as_deref()), (Some(other), Some("1")));
            assert!(s.flush().is_err());
            let kept: Value = serde_json::from_str(&dir.read(CORRUPT).expect("a recovery file")).unwrap();
            assert_eq!(kept["values"], json!({ "modes.ambient": "1" }));
            assert!(s.write_status().failed);
        }
        assert_eq!(dir.read(FILE).as_deref(), Some(other));
        // Deleted to start over: then it is written anew.
        fs::remove_file(dir.file(FILE)).unwrap();
        together(&s, &[("modes.ambient", Some("2"))]).done.unwrap();
        assert_eq!(saved_values(&dir), json!({ "modes.ambient": "2" }));
        assert!(!s.write_status().failed);
    }

    #[test]
    fn in_a_run_that_saves_nothing_it_counts_until_the_app_ends() {
        let dir = Folder::new("together-newer");
        let text = r#"{ "version": 2, "values": { "modes.ambient": "theirs" } }"#;
        dir.write(FILE, text);
        let s = open(&dir).settings;
        let Commit { done, modes } = together(&s, &[("modes.ambient", Some("1"))]);
        assert_eq!((done.unwrap().len(), modes.rev), (1, 1));
        assert_eq!(s.get("modes.ambient").as_deref(), Some("1"));
        assert!(s.saved(), "it waits for nothing");
        s.close();
        assert_eq!(dir.read(FILE).as_deref(), Some(text));
        assert_eq!(fs::read_dir(&dir.0).unwrap().count(), 1);
    }

    #[test]
    fn what_is_saved_together_is_never_there_by_halves_while_others_save_too() {
        let dir = Folder::new("together-race");
        let s = Settings::open(&dir.0, Timing { quiet: Duration::ZERO, at_most: Duration::ZERO, retry: Duration::ZERO }, quiet_log()).settings;
        const ROUNDS: usize = 40;
        std::thread::scope(|scope| {
            let s = &s;
            for who in ["a", "b"] {
                scope.spawn(move || {
                    for n in 0..ROUNDS {
                        let value = format!("{who}{n}");
                        let Commit { done, modes } = together(s, &[("modes.one", Some(&value)), ("modes.two", Some(&value))]);
                        assert_eq!((done.unwrap().len(), &modes.is["modes.one"], &modes.is["modes.two"]), (2, &value, &value));
                        s.set(&format!("{who}.{n}"), "1").unwrap();
                    }
                });
            }
            for _ in 0..ROUNDS {
                let (_, SavedModes { is, .. }) = s.for_page();
                assert_eq!(is.get("modes.one"), is.get("modes.two"));
            }
        });
        s.close();
        assert_eq!(s.for_page().1.rev, 2 * ROUNDS as u64);
        assert_eq!(saved_values(&dir), json!(s.values()), "and the file has all of it at the end");
        assert_eq!(s.values().len(), 2 * ROUNDS + 2);
    }

    #[test]
    fn a_write_in_progress_is_not_saved_even_with_an_empty_pending_list() {
        let dir = Folder::new("writing");
        let s = open(&dir).settings;
        assert!(s.saved());
        let writing = s.inner.saving.lock().unwrap();
        assert!(!s.saved());
        drop(writing);
        assert!(s.saved());
        s.close();
    }

    #[test]
    fn close_saves_what_is_pending() {
        let dir = Folder::new("close");
        let s = open(&dir).settings;
        s.set("activity", "calm").unwrap();
        s.close();
        assert_eq!(saved_values(&dir)["activity"], json!("calm"));
        // After closing, changes are kept in memory and flush still works.
        s.set("activity", "lively").unwrap();
        s.flush().unwrap();
        assert_eq!(saved_values(&dir)["activity"], json!("lively"));
    }
}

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
use std::time::{Duration, Instant};

use serde_json::{json, Map, Value};
use tauri::{Manager, WebviewWindow};

use crate::overlay::Overlays;
use crate::panel::Panel;

/// The file format this app writes and reads.
pub const VERSION: u64 = 1;
pub const FILE: &str = "settings.json";
#[cfg(test)]
const TEMPORARY: &str = "settings.json.tmp";
const MAX_CORRUPT: usize = 5;

/// Bounds: a key's length, a value's length (bytes), and how many keys there may be. A companion's settings are a few
/// hundred bytes and have two keys, and there is room for every companion there is, all that somebody may make, and five
/// times as many deleted ones, whose settings stay until they are gone for good (desktop/tests/kinds.test.mjs counts them):
/// what comes after the last key is not kept.
pub const MAX_KEY: usize = 128;
pub const MAX_VALUE: usize = 16 * 1024;
pub const MAX_KEYS: usize = 4096;
/// A bigger file than the bounds allow (about 64 MiB) is not read.
const MAX_FILE: u64 = 128 * 1024 * 1024;

/// Keys only the app itself writes: pages never change who is on screen through the store, nor
/// the list of apps companions have been in, what macOS allowed, the settings window's look
/// (`panel::settings_look`) or the first-start hint's record (`overlay::first_start`).
const NATIVE_ONLY: [&str; 6] = ["onScreen", crate::cast::SAVED_KEY, crate::places::SEEN, PICTURES_ALLOWED, crate::look::KEY, crate::overlay::HINTED];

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

fn check_key(key: &str) -> Result<(), Rejected> {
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

/// What is in a settings file, as far as it can be used.
#[derive(Debug, PartialEq)]
enum Parsed {
    /// The values, the file's fields this version doesn't know, and entries that were dropped
    /// (not strings, or out of bounds).
    Good { values: BTreeMap<String, String>, extra: Map<String, Value>, dropped: Vec<String> },
    /// Not a settings file this app can read.
    Corrupt(String),
    /// Written by a newer version.
    Newer(u64),
}

fn parse(text: &str) -> Parsed {
    // Skip the other fields first. A newer format can contain numbers or nesting that this
    // version can't load into a Value at all.
    #[derive(serde::Deserialize)]
    struct Header<'a> {
        #[serde(borrow)]
        version: &'a serde_json::value::RawValue,
    }
    if !text.trim_start().starts_with('{') {
        return Parsed::Corrupt("not a JSON object".into());
    }
    if let Ok(Header { version }) = serde_json::from_str(text) {
        if let Some(version) = crate::made::whole_from_one(version.get()).filter(|v| *v > VERSION as f64) {
            return Parsed::Newer(version as u64);
        }
    }
    let mut file = match serde_json::from_str::<Value>(text) {
        Ok(Value::Object(map)) => map,
        Ok(_) => return Parsed::Corrupt("not a JSON object".into()),
        Err(e) => return Parsed::Corrupt(format!("not JSON: {e}")),
    };
    match file.remove("version").and_then(|v| v.as_u64()) {
        Some(VERSION) => {}
        Some(newer) if newer > VERSION => return Parsed::Newer(newer),
        Some(other) => return Parsed::Corrupt(format!("unknown version {other}")),
        None => return Parsed::Corrupt("no version".into()),
    }
    let entries = match file.remove("values") {
        Some(Value::Object(entries)) => entries,
        None => Map::new(),
        Some(_) => return Parsed::Corrupt("values is not an object".into()),
    };
    let mut values = BTreeMap::new();
    let mut dropped = Vec::new();
    for (key, value) in entries {
        let Value::String(value) = value else {
            dropped.push(format!("{key}: not a string"));
            continue;
        };
        if let Err(why) = check(&key, &value) {
            dropped.push(format!("{}: {why}", short(&key)));
        } else if values.len() >= MAX_KEYS {
            dropped.push(format!("{}: {}", short(&key), Rejected::Full));
        } else {
            values.insert(key, value);
        }
    }
    Parsed::Good { values, extra: file, dropped }
}

/// A key as it may appear in a log line.
fn short(key: &str) -> String {
    let mut s: String = key.chars().filter(|c| !c.is_control()).take(40).collect();
    if s.len() < key.len() {
        s.push('…');
    }
    s
}

fn serialize(values: &BTreeMap<String, String>, extra: &Map<String, Value>) -> String {
    let mut file = extra.clone();
    file.insert("version".into(), json!(VERSION));
    file.insert("values".into(), json!(values));
    let mut text = serde_json::to_string_pretty(&Value::Object(file)).unwrap_or_default();
    text.push('\n');
    text
}

/// Each writer claims a new sibling. Even two writers in the same process
/// cannot claim the same name, and a leftover from a crash keeps its name.
fn temporary_files(dir: &Path) -> impl Iterator<Item = PathBuf> + '_ {
    (1..=100).map(move |n| dir.join(format!(".companions-{}-{n}.tmp", std::process::id())))
}

pub(crate) fn replace_with(dir: &Path, place: &Path, text: &str, sync: impl FnOnce(&fs::File) -> io::Result<()>) -> io::Result<()> {
    for path in temporary_files(dir) {
        let mut file = match fs::File::options().write(true).create_new(true).open(&path) {
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists => continue,
            opened => opened?,
        };
        let written = file.write_all(text.as_bytes()).and_then(|()| sync(&file));
        drop(file);
        return written.and_then(|()| fs::rename(&path, place)).inspect_err(|_| {
            let _ = fs::remove_file(&path);
        });
    }
    Err(io::ErrorKind::AlreadyExists.into())
}

pub(crate) fn write_atomic(dir: &Path, name: &str, text: &str) -> io::Result<()> {
    fs::create_dir_all(dir)?;
    replace_with(dir, &dir.join(name), text, fs::File::sync_all)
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
    extra: Map<String, Value>,
    /// There was no settings file: the first start.
    fresh: bool,
    /// The file is still there, neither read nor kept aside: it must not be written over.
    left_alone: bool,
    notes: Vec<Value>,
}

fn load(dir: &Path) -> Loaded {
    load_with(dir, || read_bounded(&dir.join(FILE), MAX_FILE))
}

/// `load`, with the reading of settings.json given: a test decides what each try finds.
fn load_with(dir: &Path, read: impl FnMut() -> io::Result<String>) -> Loaded {
    let mut loaded = Loaded { values: BTreeMap::new(), extra: Map::new(), fresh: false, left_alone: false, notes: Vec::new() };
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
            return loaded;
        }
    };
    match parse(&text) {
        Parsed::Good { values, extra, dropped } => {
            if !dropped.is_empty() {
                loaded.notes.push(json!({ "kind": "settings", "problem": "dropped", "entries": dropped }));
            }
            loaded.values = values;
            loaded.extra = extra;
        }
        Parsed::Corrupt(why) => {
            let aside = keep_aside(dir);
            loaded.left_alone = aside.is_none();
            loaded.notes.push(json!({ "kind": "settings", "problem": "corrupt", "error": why, "kept_as": aside, "saving": !loaded.left_alone }));
        }
        Parsed::Newer(version) => {
            loaded.left_alone = true;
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
    !matches!(error.kind(), io::ErrorKind::NotFound | io::ErrorKind::InvalidData | io::ErrorKind::FileTooLarge)
}

/// A bigger file may belong to a newer version. Only invalid UTF-8 counts as damaged.
pub(crate) fn read_bounded(path: &Path, max: u64) -> io::Result<String> {
    let file = fs::File::open(path)?;
    if file.metadata()?.len() > max {
        return Err(io::ErrorKind::FileTooLarge.into());
    }
    let mut text = String::new();
    file.take(max + 1).read_to_string(&mut text)?;
    Ok(text)
}

fn keep_aside(dir: &Path) -> Option<String> {
    crate::kept::keep_damaged(dir, FILE, MAX_CORRUPT, |n| crate::kept::numbered("settings.corrupt", n))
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

struct State {
    values: BTreeMap<String, String>,
    extra: Map<String, Value>,
    pending: Pending,
    status: WriteStatus,
    stop: bool,
}

struct Inner {
    dir: PathBuf,
    timing: Timing,
    /// Nothing is saved: the file that is there was neither read nor kept aside (`Loaded`).
    left_alone: bool,
    state: Mutex<State>,
    wake: Condvar,
    /// One save at a time (the writer thread and `flush`), so an older copy never lands last.
    saving: Mutex<()>,
    panel: Panel,
    log: Log,
}

impl Inner {
    fn lock(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Saves what is unsaved, if anything. Always an error when the file is left alone.
    fn save(&self) -> io::Result<()> {
        let _one = self.saving.lock().unwrap_or_else(|e| e.into_inner());
        if self.left_alone {
            // Nothing may be due any more, or the writer would try without a pause.
            self.lock().pending = Pending::default();
            return Err(io::Error::other("settings.json could not be read at the start and is left as it is"));
        }
        let text = {
            let mut st = self.lock();
            if st.pending.first.is_none() {
                return Ok(());
            }
            st.pending = Pending::default();
            serialize(&st.values, &st.extra)
        };
        let written = write_atomic(&self.dir, FILE, &text);
        let changed = {
            let mut st = self.lock();
            if written.is_err() {
                let now = Instant::now();
                st.pending.touch(now);
                st.pending.retry_at = Some(now + self.timing.retry);
                // A flush may have taken the pending work just as the writer went to sleep.
                self.wake.notify_all();
            }
            if st.status.failed != written.is_err() {
                st.status = WriteStatus { rev: st.status.rev + 1, failed: written.is_err() };
                Some(st.status)
            } else {
                None
            }
        };
        if let Some(status) = changed {
            self.panel.settings_write(status);
        }
        if let Err(e) = &written {
            (self.log)(json!({ "kind": "settings", "problem": "save failed", "error": e.to_string() }));
        }
        written
    }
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
        let loaded = load(dir);
        for note in loaded.notes {
            log(note);
        }
        let state = State { values: loaded.values, extra: loaded.extra, pending: Pending::default(), status: WriteStatus::default(), stop: false };
        let inner = Arc::new(Inner {
            dir: dir.to_path_buf(),
            timing,
            left_alone: loaded.left_alone,
            state: Mutex::new(state),
            wake: Condvar::new(),
            saving: Mutex::new(()),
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

    pub fn write_status(&self) -> WriteStatus {
        self.inner.lock().status
    }

    /// An automatic update can wait for another quiet moment. During the write the pending
    /// list is already empty, and only the writer knows whether the file will reach the disk.
    pub fn saved(&self) -> bool {
        let Ok(_writer) = self.inner.saving.try_lock() else { return false };
        self.saves() && self.inner.lock().pending.first.is_none()
    }

    pub fn get(&self, key: &str) -> Option<String> {
        self.inner.lock().values.get(key).cloned()
    }

    /// Every value (what a page gets when it starts).
    pub fn values(&self) -> BTreeMap<String, String> {
        self.inner.lock().values.clone()
    }

    /// Changes a value; true if it changed. Saved a little later.
    pub fn set(&self, key: &str, value: &str) -> Result<bool, Rejected> {
        check(key, value)?;
        let mut st = self.inner.lock();
        if st.values.get(key).is_some_and(|v| v == value) {
            return Ok(false);
        }
        if !st.values.contains_key(key) && st.values.len() >= MAX_KEYS {
            return Err(Rejected::Full);
        }
        st.values.insert(key.to_string(), value.to_string());
        st.pending.touch(Instant::now());
        self.inner.wake.notify_all();
        Ok(true)
    }

    /// Forgets a value. Saved a little later, like a change.
    pub fn remove(&self, key: &str) {
        let mut st = self.inner.lock();
        if st.values.remove(key).is_some() {
            st.pending.touch(Instant::now());
            self.inner.wake.notify_all();
        }
    }

    /// A page's change: like `set`, except for the keys only the app writes.
    pub fn set_from_page(&self, key: &str, value: &str) -> Result<bool, Rejected> {
        if NATIVE_ONLY.contains(&key) {
            return Err(Rejected::NativeOnly);
        }
        self.set(key, value)
    }

    /// Saves now whatever is unsaved.
    pub fn flush(&self) -> io::Result<()> {
        self.inner.save()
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
        let _ = inner.save(); // a failure is logged and retried
    }
}

// ---------- the pages' command ----------

/// A page changed a value: saved, and passed to every other page (the overlays on every monitor
/// and the settings window), which apply it to their runtimes. An unchanged value goes nowhere.
/// A switch for where companions go also changes the rules the finder follows, and the language the tray's menu,
/// at once.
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
    follow(&key, || overlays.set_places(crate::places::rules(|k| settings.get(k))), || crate::tray::write_again(app));
    overlays.stored(from, &key, &value);
    app.state::<Panel>().stored(from, &key, &value);
    Ok(())
}

/// What a changed setting means for the app itself: other rules for where companions go, or another language for
/// what it writes itself.
pub(crate) fn follow(key: &str, places: impl FnOnce(), language: impl FnOnce()) {
    if crate::places::is_rule(key) {
        places();
    }
    if key == crate::texts::CHOICE {
        language();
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

    fn wait_for(what: impl Fn() -> bool, within: Duration) -> bool {
        let end = Instant::now() + within;
        while Instant::now() < end {
            if what() {
                return true;
            }
            std::thread::sleep(Duration::from_millis(5));
        }
        what()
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
        s.set("gatherings", "often").unwrap();
        std::thread::sleep(Duration::from_millis(20));
        assert_eq!(dir.read(FILE), None, "not yet");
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
            assert!(!s.saves());
            assert_eq!(lines.lock().unwrap()[0]["saving"], false);
            assert_eq!(s.set("activity", "lively"), Ok(true));
            assert!(s.flush().is_err());
            s.close();
            assert_eq!(dir.read(FILE).as_deref(), Some(text));
            assert_eq!(dir.read("settings.v2.json").as_deref(), Some("earlier backup"));
        }
        let newer: Value = serde_json::from_str(&dir.read(FILE).unwrap()).unwrap();
        assert_eq!(newer["values"]["activity"]["level"], "calm");
        assert_eq!(parse(r#"{"values":1e400,"version":2.0}"#), Parsed::Newer(2));
        assert!(matches!(parse(r#"{"version":1e400}"#), Parsed::Newer(_)));
        assert_eq!(parse(r#"{ "version": 0, "values": {} }"#), Parsed::Corrupt("unknown version 0".into()));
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
        let fresh = Folder::new("bounds-places");
        assert_eq!(open(&fresh).settings.set_from_page(crate::places::OFF, r#"["notepad.exe"]"#), Ok(true));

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
        assert!(line["entries"].as_array().unwrap().len() >= 13);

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

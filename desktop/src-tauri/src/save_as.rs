//! "Save as a file": something a person made goes out into a file of its own, where they want it, to keep it or to give it
//! to somebody.
//!
//! - The page names an id and nothing else. The text is what the app has saved under it (`Made::to_copy`), never a draft,
//!   and goes out to the letter. The place is the one the person confirmed in the system's own window for saving, which
//!   has asked about a file that is there already. No page hears of it.
//! - It is written whole into a new file beside that place, which then takes its place: what was there before is whole until
//!   then, and stays when something goes wrong. A link, a folder or a device is never written to.
//! - Nothing goes into the app's own folder (`stays_out`): there it would take the place of the settings or of another
//!   companion, or be one that nobody saved.
//! - While the window is open the app goes on: no lock is held, and no thread of ours waits that somebody else needs. There
//!   is one such window at most.
//! - What is confirmed is written, also when the settings window is gone by then. Quit doesn't wait for the window, only
//!   for a file that is being written (`SaveAs::finish`).

#[cfg(test)]
pub(crate) async fn save_with_picker<Asked: Future<Output = Option<PathBuf>>>(
    saves: &SaveAs,
    parts: &crate::Parts<'_>,
    id: &str,
    ask: impl FnOnce(String) -> Asked,
) -> Result<Done, Refused> {
    save_as(saves, async { copy_of(parts, id) }, ask).await
}

use std::collections::BTreeMap;
use std::fs;
use std::future::Future;
use std::io;
use std::path::{Component, Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};

use serde::Serialize;
use serde_json::json;
use serde_json::value::RawValue;
use tauri::{AppHandle, Manager, WebviewWindow};
use unicode_segmentation::UnicodeSegmentation;

use crate::drafts;
use crate::kept::{refused, Code, Refused, DELETED};
use crate::made::{self, asked_by_settings, off_thread, on_disk};
use crate::overlay::Overlays;

// ---------- the proposed name ----------

/// What each kind of file is about, by its key: its name stands in there (`THING` in engine/made-file.js;
/// desktop/tests/kinds.test.mjs compares them).
const THINGS: [(&str, &str); 8] = [("companion", "design"), ("companion-skin", "skin"), ("companion-animation", "play"), ("companion-hat", "hat"), ("companion-color", "color"), ("companion-block", "block"), ("companion-object", "object"), ("companion-scene", "scene")];

/// How long a proposed name may be before its ending, in characters (code points) and in bytes of UTF-8.
const LONGEST_NAME: usize = 80;
const LONGEST_NAME_BYTES: usize = 200;
/// No name begins or ends with these.
const AT_THE_EDGE: [char; 2] = [' ', '.'];

/// The name a text of this format says it has. None when it says none.
fn name_in(format: &str, text: &str) -> Option<String> {
    type Fields<'a> = BTreeMap<String, &'a RawValue>;
    let (_, thing) = THINGS.iter().find(|(kind, _)| *kind == format)?;
    let file: Fields = serde_json::from_str(text).ok()?;
    let about: Fields = serde_json::from_str(file.get(*thing)?.get()).ok()?;
    serde_json::from_str(about.get("name")?.get()).ok()
}

/// The file name that is proposed for one of this format called `name`: `<name>.companion.json`, `<name>.skin.json`,
/// `<name>.animation.json`, `<name>.hat.json` and so on. Without whatever a file's name can't have on Windows or macOS, so that the file can go from
/// one to the other. (The pages name files by the same rules: tools/file-names.json has the cases for both.)
fn file_name(format: &str, name: &str) -> String {
    let word = format.strip_prefix("companion-").unwrap_or(format);
    let mut clean = String::new();
    for letter in name.chars().filter(|&letter| may_be_in_a_name(letter)) {
        let letter = if letter.is_whitespace() { ' ' } else { letter };
        if !(letter == ' ' && clean.ends_with(' ')) {
            clean.push(letter);
        }
    }
    let mut name = clean.trim_matches(AT_THE_EDGE).to_string();
    // (What is left of a long one can be a name that Windows keeps for itself, though the whole of it wasn't.)
    if is_kept_by_windows(cut(&name)) {
        name.insert(0, '_');
    }
    let name = match cut(&name) {
        "" => word,
        name => name,
    };
    format!("{name}.{word}.json")
}

/// As much of a name as may be in a file's: what a person sees as one character is never cut in two, like an emoji that
/// is made of several, and no space or dot is at its end then.
fn cut(name: &str) -> &str {
    let (mut end, mut letters) = (0, 0);
    for one in name.graphemes(true) {
        letters += one.chars().count();
        if letters > LONGEST_NAME || end + one.len() > LONGEST_NAME_BYTES {
            break;
        }
        end += one.len();
    }
    name[..end].trim_end_matches(AT_THE_EDGE)
}

/// No control characters, none that turn the direction of the writing, and none that a path means something else with.
fn may_be_in_a_name(letter: char) -> bool {
    let turns = matches!(letter, '\u{61c}' | '\u{200e}' | '\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}');
    !letter.is_control() && !turns && !r#"<>:"/\|?*"#.contains(letter)
}

/// Whether Windows takes this name for a device, whatever comes after its first dot: `CON`, `con.v2`, `COM1`. (The small
/// ¹, ² and ³ count as digits there.)
fn is_kept_by_windows(name: &str) -> bool {
    let stem = name.split('.').next().unwrap_or_default().trim_end_matches(' ').to_ascii_uppercase();
    let numbered = |port: &str| stem.strip_prefix(port).is_some_and(|n| matches!(n, "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "¹" | "²" | "³"));
    matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL") || numbered("COM") || numbered("LPT")
}

// ---------- writing where the person said ----------

/// Refused when `place` is in one of the folders `ours` or below it: where it really leads, or as it is written, also when a
/// link in there leads out again.
fn stays_out(place: &Path, ours: &[PathBuf]) -> Result<(), Refused> {
    // (One that isn't there holds nothing. A place whose folder is gone is for `write_to` to refuse.)
    let ours: Vec<PathBuf> = ours.iter().filter_map(|own| fs::canonicalize(own).ok()).collect();
    let is_ours = |folder: &Path| fs::canonicalize(folder).is_ok_and(|folder| ours.iter().any(|own| folder.starts_with(own)));
    // As it is written, one of the folders above it is ours, whatever way that one is written.
    if place.parent().is_some_and(is_ours) || without_dots(place).ancestors().skip(1).any(is_ours) {
        return Err(refused(Code::WriteFailed, "this is where the app keeps its own files"));
    }
    Ok(())
}

/// The path without `.` and `..`, by its letters alone: no link is looked at.
fn without_dots(path: &Path) -> PathBuf {
    let mut plain = PathBuf::new();
    for part in path.components() {
        match part {
            Component::CurDir => {}
            // (Above the root there is only the root.)
            Component::ParentDir => drop(plain.pop()),
            part => plain.push(part),
        }
    }
    plain
}

/// Writes `text` to `place`: whole into a new file beside it, which then takes its place. Refused, what was there is still
/// there, whole, and nothing of ours is left beside it.
fn write_to(place: &Path, text: &str) -> Result<(), Refused> {
    write_with(place, text, to_the_disk)
}

fn write_with(place: &Path, text: &str, sync: impl FnOnce(&fs::File) -> io::Result<()>) -> Result<(), Refused> {
    let (Some(folder), Some(name)) = (place.parent(), place.file_name()) else {
        return Err(refused(Code::BadPlace, "this is no place for a file"));
    };
    if cfg!(windows) && is_kept_by_windows(&name.to_string_lossy()) {
        return Err(refused(Code::BadPlace, "this is the name of a device"));
    }
    match fs::symlink_metadata(place) {
        Ok(about) if !about.is_file() => return Err(refused(Code::BadPlace, "there is a link, a folder or a device")),
        Err(e) if e.kind() != io::ErrorKind::NotFound => return Err(not_written(folder, &e)),
        _ => {}
    }
    crate::settings::replace_with(folder, place, text, sync).map_err(|e| not_written(folder, &e))
}

#[cfg(not(target_os = "macos"))]
fn to_the_disk(file: &fs::File) -> io::Result<()> {
    file.sync_all()
}

#[cfg(target_os = "macos")]
fn to_the_disk(file: &fs::File) -> io::Result<()> {
    use std::os::fd::AsRawFd;
    let fd = file.as_raw_fd();
    let result = |rc| if rc == -1 { Err(io::Error::last_os_error()) } else { Ok(()) };
    // SAFETY: file owns the open descriptor throughout both calls. F_FULLFSYNC takes no argument.
    unsafe { full_sync(result(libc::fcntl(fd, libc::F_FULLFSYNC)), || result(libc::fsync(fd))) }
}

#[cfg(target_os = "macos")]
fn full_sync(full: io::Result<()>, ordinary: impl FnOnce() -> io::Result<()>) -> io::Result<()> {
    match full {
        Err(e) if matches!(e.raw_os_error(), Some(libc::ENOTSUP | libc::EOPNOTSUPP | libc::ENOSYS)) => ordinary(),
        other => other,
    }
}

/// Why nothing could be written in `folder`, in a code that a page has words for.
fn not_written(folder: &Path, e: &io::Error) -> Refused {
    let code = match e.kind() {
        io::ErrorKind::StorageFull | io::ErrorKind::QuotaExceeded | io::ErrorKind::FileTooLarge => Code::NoSpace,
        io::ErrorKind::PermissionDenied | io::ErrorKind::ReadOnlyFilesystem => Code::NoRights,
        _ if !folder.is_dir() => Code::PlaceGone,
        _ => Code::WriteFailed,
    };
    refused(code, e.to_string())
}

// ---------- one after the other ----------

/// What became of it, when nothing went wrong.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Done {
    Saved,
    /// The person closed the window without choosing, or there is one open already.
    Closed,
}

/// The window for saving, and what is being written (`app.state::<SaveAs>()`).
#[derive(Default)]
pub struct SaveAs {
    window: Mutex<Windows>,
    /// Held while a file is being written where the person said.
    writing: Arc<Mutex<()>>,
}

#[derive(Default)]
struct Windows {
    /// How many there have been: the number of the last one.
    last: u64,
    /// The one that is open.
    open: Option<u64>,
}

/// One window, from before it opens until its file is written.
struct Open<'a> {
    of: &'a SaveAs,
    number: u64,
}

impl Drop for Open<'_> {
    fn drop(&mut self) {
        let mut window = self.of.window();
        // (There can be a next one by now: `settings_closed`.)
        if window.open == Some(self.number) {
            window.open = None;
        }
    }
}

impl SaveAs {
    fn window(&self) -> MutexGuard<'_, Windows> {
        self.window.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// None while one is open.
    fn begin(&self) -> Option<Open<'_>> {
        let mut window = self.window();
        if window.open.is_some() {
            return None;
        }
        window.last += 1;
        window.open = Some(window.last);
        Some(Open { of: self, number: window.last })
    }

    /// The settings window is gone, and on macOS the one above it with it, whether the system says so or not: the next settings
    /// window can open one again. (On Windows the old one stays until it is answered. Each writes what was confirmed in it, one
    /// after the other.)
    pub fn settings_closed(&self) {
        self.window().open = None;
    }

    /// Waits for a file that is being written. Not for the window.
    pub fn finish(&self) {
        drop(self.writing.lock().unwrap_or_else(|e| e.into_inner()));
    }

    pub fn busy(&self) -> bool {
        self.writing.try_lock().is_err()
    }
}

/// What goes out: the text, and the name that is proposed for it.
struct Outgoing {
    name: String,
    text: String,
    /// The app's own folders, where it can't go.
    ours: Vec<PathBuf>,
}

/// Takes what is saved under `id`.
fn copy_of(parts: &crate::Parts<'_>, id: &str) -> Result<Outgoing, Refused> {
    let (format, text) = made::to_copy(parts, id)?;
    let made = parts.made.folder().to_path_buf();
    let drafts = made.join(drafts::FOLDER);
    // The app's whole folder has them all in it, unless somebody has put a link there.
    let mut ours: Vec<PathBuf> = made.parent().map(Path::to_path_buf).into_iter().collect();
    ours.extend([made.join(DELETED), drafts.join(DELETED), made, drafts]);
    Ok(Outgoing { name: file_name(format, &name_in(format, &text).unwrap_or_default()), text, ours })
}

/// Has the person asked where (`ask`, with the proposed name; none when they chose nothing), and writes it there.
async fn save_as<Asked: Future<Output = Option<PathBuf>>>(
    saves: &SaveAs,
    copy: impl Future<Output = Result<Outgoing, Refused>>,
    ask: impl FnOnce(String) -> Asked,
) -> Result<Done, Refused> {
    let Some(_open) = saves.begin() else { return Ok(Done::Closed) };
    let Outgoing { name, text, ours } = copy.await?;
    let Some(place) = ask(name).await else { return Ok(Done::Closed) };
    let writing = Arc::clone(&saves.writing);
    off_thread(move || {
        let _writing = writing.lock().unwrap_or_else(|e| e.into_inner());
        stays_out(&place, &ours)?;
        write_to(&place, &text)
    })
    .await?;
    Ok(Done::Saved)
}

/// The system's own window for saving, above the settings window: the place that was confirmed there, or none. (Also none
/// when it couldn't be opened: the system doesn't say so.)
async fn ask(window: WebviewWindow, name: String) -> Option<PathBuf> {
    let app = window.app_handle().clone();
    // In a test on a computer somebody uses nothing is asked.
    let asks = !app.state::<Overlays>().stays_behind();
    let log = app.state::<Overlays>().logger();
    ask_where(asks, name, &*log, |name| async move {
        let (opened, mut opens) = tauri::async_runtime::channel(1);
        // macOS wants it opened on the main thread, which goes on at once: the answer comes later.
        app.run_on_main_thread(move || {
            let _ = opened.try_send(rfd::AsyncFileDialog::new().set_parent(&window).add_filter("JSON", &["json"]).set_file_name(name).save_file());
        }).ok()?;
        let chosen = opens.recv().await?.await?;
        Some(chosen.path().to_path_buf())
    }).await
}

async fn ask_where<Chosen: Future<Output = Option<PathBuf>>>(
    asks: bool, name: String, log: impl FnOnce(serde_json::Value), choose: impl FnOnce(String) -> Chosen,
) -> Option<PathBuf> {
    log(json!({ "kind": "save_as", "asks": asks }));
    if asks { choose(name).await } else { None }
}

/// Saves what is kept under `id` as a file where the person says: `"saved"`, or `"closed"` when they chose no place.
#[tauri::command]
pub async fn save_as_file(window: WebviewWindow, id: String) -> Result<Done, Refused> {
    let app: AppHandle = asked_by_settings(&window)?;
    let saves = app.state::<SaveAs>();
    let answer = save_as(&saves, on_disk(app.clone(), move |parts| copy_of(parts, &id)), |name| ask(window, name)).await;
    let error = answer.as_ref().err();
    app.state::<Overlays>().logger()(json!({ "kind": "save_as", "done": answer.as_ref().ok(), "code": error.map(|e| e.code) }));
    answer
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::made::Made;
    use crate::overlay::Config as Overlay;
    use crate::panel::Panel;
    use crate::settings::{Settings, Timing};
    use crate::{Companions, Parts};
    use std::cell::Cell;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::mpsc;
    use std::time::Duration;

    const A: &str = "my-aaaaaaaaaaaa";
    const PEBBLE: &str = r#"{ "format": "companion", "version": 1, "design": { "name": "Pebble", "z": 1.10 }, "source": { "by": 1 } }"#;

    /// A folder for one test, removed when it ends.
    struct Folder(PathBuf);

    impl Folder {
        fn new(name: &str) -> Folder {
            static N: AtomicUsize = AtomicUsize::new(0);
            let n = N.fetch_add(1, Ordering::SeqCst);
            let dir = std::env::temp_dir().join(format!("companions-save-as-test-{}-{name}-{n}", std::process::id()));
            let _ = fs::remove_dir_all(&dir);
            fs::create_dir_all(&dir).unwrap();
            Folder(dir)
        }
        fn at(&self, name: &str) -> PathBuf {
            self.0.join(name)
        }
        fn read(&self, name: &str) -> Option<String> {
            fs::read_to_string(self.at(name)).ok()
        }
        fn names(&self) -> Vec<String> {
            let mut names: Vec<_> = fs::read_dir(&self.0).unwrap().map(|entry| entry.unwrap().file_name().into_string().unwrap()).collect();
            names.sort();
            names
        }
    }

    impl Drop for Folder {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn code(written: Result<(), Refused>) -> Result<(), Code> {
        written.map_err(|refused| refused.code)
    }

    // ---------- the name ----------

    #[test]
    fn the_export_name_goes_to_the_picker_and_stays_out_of_the_log() {
        let name = "Private drawing.companion.json";
        let mut lines = Vec::new();
        let chosen = tauri::async_runtime::block_on(ask_where(true, name.into(), |entry| lines.push(entry), |suggested| async move {
            assert_eq!(suggested, name);
            Some(PathBuf::from("chosen.json"))
        }));
        assert_eq!(chosen, Some(PathBuf::from("chosen.json")));
        assert_eq!(lines, [json!({ "kind": "save_as", "asks": true })]);
        assert!(!serde_json::to_string(&lines).unwrap().contains(name));
    }

    #[test]
    fn a_proposed_name_is_one_that_windows_and_macos_take() {
        let companion = |name: &str| file_name("companion", name);
        for (name, wanted) in [
            ("Pebble", "Pebble"),
            ("Pebble the 2nd", "Pebble the 2nd"),
            ("Ünïcode ネコ 🐈", "Ünïcode ネコ 🐈"),
            ("v1.2", "v1.2"),
            // What a path means something else with, control characters and turned writing.
            (r#"a<b>c:d"e/f\g|h?i*j"#, "abcdefghij"),
            ("../../Pebble", "Pebble"),
            ("a\nb\tc\u{0}d\u{7f}e\u{85}f", "abcdef"),
            ("a\u{202e}b\u{2066}c\u{2069}d\u{200f}e\u{61c}f", "abcdef"),
            // Spaces and dots.
            ("  a   b  ", "a b"),
            ("a : b", "a b"),
            ("a\u{a0}\u{3000} b", "a b"),
            ("...a. . .", "a"),
            (". .", "companion"),
            ("", "companion"),
            ("???", "companion"),
            // Windows keeps these for itself, whatever comes after the first dot.
            ("CON", "_CON"),
            ("con", "_con"),
            ("Nul", "_Nul"),
            ("prn.old", "_prn.old"),
            ("con.v2", "_con.v2"),
            ("aux .v2", "_aux .v2"),
            ("COM1", "_COM1"),
            ("lpt9", "_lpt9"),
            ("com¹", "_com¹"),
            ("LPT³.x", "_LPT³.x"),
            (".con", "_con"),
            ("co:n", "_con"),
            ("COM0", "COM0"),
            ("COM10", "COM10"),
            ("Conny", "Conny"),
            ("my con", "my con"),
        ] {
            assert_eq!(companion(name), format!("{wanted}.companion.json"), "{name:?}");
        }
        assert_eq!(file_name("companion-skin", "Gold"), "Gold.skin.json");
        // With no name left, its kind.
        assert_eq!(file_name("companion-skin", " ... "), "skin.skin.json");
        assert_eq!(file_name("companion-animation", ""), "animation.animation.json");
    }

    #[test]
    fn a_long_name_is_cut_between_two_characters_and_ends_with_neither_space_nor_dot() {
        let short = |name: &str| file_name("companion", name).strip_suffix(".companion.json").unwrap().to_string();
        assert_eq!(short(&"a".repeat(80)), "a".repeat(80));
        assert_eq!(short(&"a".repeat(81)), "a".repeat(80));
        assert_eq!(short(&"é".repeat(90)), "é".repeat(80));
        // 200 bytes are 66 of three bytes each, and 50 of four.
        assert_eq!(short(&"ネ".repeat(70)), "ネ".repeat(66));
        assert_eq!(short(&"🐈".repeat(51)), "🐈".repeat(50));
        // One that is made of several stays whole or goes.
        assert_eq!(short(&"e\u{301}".repeat(41)), "e\u{301}".repeat(40));
        assert_eq!(short(&format!("a{}", "e\u{301}".repeat(40))), format!("a{}", "e\u{301}".repeat(39)));
        let family = "👨\u{200d}👩\u{200d}👧\u{200d}👦";
        assert_eq!(short(&family.repeat(9)), family.repeat(8));
        assert_eq!(short(&format!("a{}", "\u{301}".repeat(90))), "companion");
        assert_eq!(short(&format!("{} and more", "a".repeat(79))), "a".repeat(79));
        assert_eq!(short(&format!("{}. .b", "a".repeat(77))), "a".repeat(77));
        // What is left can be a device's name, though the whole wasn't.
        assert_eq!(short(&format!("nul{}", ["👩"; 45].join("\u{200d}"))), "_nul");
        assert_eq!(short(&format!("con.{}", "a".repeat(80))), format!("_con.{}", "a".repeat(75)));
    }

    /// The pages propose names by the same rule: the list has the cases for both.
    #[test]
    fn the_names_are_those_the_pages_propose() {
        let list = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../tools/file-names.json");
        let cases: Vec<serde_json::Value> = serde_json::from_str(&fs::read_to_string(list).unwrap()).unwrap();
        assert!(!cases.is_empty());
        for case in cases {
            let said = |key: &str| case[key].as_str().unwrap_or_else(|| panic!("{key} in {case}")).to_string();
            assert!(THINGS.iter().any(|(kind, _)| *kind == said("kind")), "{case}");
            assert_eq!(file_name(&said("kind"), &said("name")), said("file"), "{case}");
        }
    }

    #[test]
    fn the_name_stands_in_what_the_file_is_about() {
        assert_eq!(name_in("companion", PEBBLE).as_deref(), Some("Pebble"));
        assert_eq!(name_in("companion-skin", r#"{ "format": "companion-skin", "version": 1, "name": "no", "skin": { "name": "G\u006fld" } }"#).as_deref(), Some("Gold"));
        assert_eq!(name_in("companion-animation", r#"{ "play": { "name": "Hop" } }"#).as_deref(), Some("Hop"));
        assert_eq!(name_in("companion-color", r#"{ "for": "everyone", "color": { "name": "Pink" } }"#).as_deref(), Some("Pink"));
        assert_eq!(name_in("companion-block", r#"{ "for": "everyone", "block": { "name": "Stripe" } }"#).as_deref(), Some("Stripe"));
        assert_eq!(name_in("companion-hat", r#"{ "for": "everyone", "hat": { "name": "Straw hat" } }"#).as_deref(), Some("Straw hat"));
        assert_eq!(name_in("companion-object", r#"{ "for": "everyone", "object": { "name": "Bench" } }"#).as_deref(), Some("Bench"));
        assert_eq!(name_in("companion-scene", r#"{ "for": "bit", "scene": { "things": [{ "name": "no" }], "name": "Tower" } }"#).as_deref(), Some("Tower"));
        for none in [r#"{ "name": "no" }"#, r#"{ "design": [] }"#, r#"{ "design": { "name": 7 } }"#, r#"{ "design": { "name": null } }"#, r#"{ "design": {} }"#] {
            assert_eq!(name_in("companion", none), None, "{none}");
        }
        let deep = format!(r#"{{ "design": {{ "art": {}{}, "name": "Deep" }} }}"#, "[".repeat(50_000), "]".repeat(50_000));
        assert_eq!(name_in("companion", &deep).as_deref(), Some("Deep"));
    }

    // ---------- the file ----------

    #[cfg(target_os = "macos")]
    #[test]
    fn only_an_unsupported_full_sync_allows_a_weaker_one() {
        let folder = Folder::new("sync");
        let place = folder.at("there.json");
        fs::write(&place, "previous").unwrap();
        for (error, expected) in [(libc::EIO, Code::WriteFailed), (libc::ENOSPC, Code::NoSpace)] {
            let written = write_with(&place, PEBBLE, |_| full_sync(Err(io::Error::from_raw_os_error(error)), || Ok(())));
            assert_eq!(code(written), Err(expected));
            assert_eq!(folder.read("there.json").as_deref(), Some("previous"));
            assert_eq!(folder.names(), ["there.json"]);
        }
        let unsupported = || Err(io::Error::from_raw_os_error(libc::ENOTSUP));
        let written = write_with(&place, PEBBLE, |_| full_sync(unsupported(), || Err(io::ErrorKind::StorageFull.into())));
        assert_eq!(code(written), Err(Code::NoSpace));
        assert_eq!(folder.read("there.json").as_deref(), Some("previous"));
        write_with(&place, PEBBLE, |_| full_sync(unsupported(), || Ok(()))).unwrap();
        assert_eq!(folder.read("there.json").as_deref(), Some(PEBBLE));
    }

    #[test]
    fn a_file_is_written_whole_and_nothing_is_left_beside_it() {
        let folder = Folder::new("written");
        assert_eq!(code(write_to(&folder.at("Pebble.companion.json"), PEBBLE)), Ok(()));
        assert_eq!(folder.read("Pebble.companion.json").as_deref(), Some(PEBBLE));
        // Over one that is there: the system's window has asked. Another name of that file keeps what was in it.
        fs::write(folder.at("there.json"), "what was there").unwrap();
        fs::hard_link(folder.at("there.json"), folder.at("its other name")).unwrap();
        // Something has the name that the new file would have first: it is left alone.
        let taken = format!(".companions-{}-1.tmp", std::process::id());
        fs::write(folder.at(&taken), "somebody else's").unwrap();
        assert_eq!(code(write_to(&folder.at("there.json"), PEBBLE)), Ok(()));
        assert_eq!(folder.read("there.json").as_deref(), Some(PEBBLE));
        assert_eq!(folder.read("its other name").as_deref(), Some("what was there"), "never written into");
        assert_eq!(folder.read(&taken).as_deref(), Some("somebody else's"));
        assert_eq!(folder.names(), [taken.as_str(), "Pebble.companion.json", "its other name", "there.json"]);
    }

    #[test]
    fn a_folder_a_link_or_a_device_is_refused_and_stays() {
        let folder = Folder::new("places");
        fs::create_dir(folder.at("folder")).unwrap();
        assert_eq!(code(write_to(&folder.at("folder"), PEBBLE)), Err(Code::BadPlace));
        for no_name in ["/", "", ".."] {
            assert_eq!(code(write_to(Path::new(no_name), PEBBLE)), Err(Code::BadPlace), "{no_name:?}");
        }
        #[cfg(unix)]
        {
            fs::write(folder.at("theirs"), "what was there").unwrap();
            for (link, to) in [("to a file", "theirs"), ("to nothing", "nothing"), ("to a folder", "folder")] {
                std::os::unix::fs::symlink(folder.at(to), folder.at(link)).unwrap();
                assert_eq!(code(write_to(&folder.at(link), PEBBLE)), Err(Code::BadPlace), "{link}");
                assert_eq!(fs::read_link(folder.at(link)).unwrap(), folder.at(to));
            }
            assert_eq!(folder.read("theirs").as_deref(), Some("what was there"));
            assert_eq!(code(write_to(Path::new("/dev/null"), PEBBLE)), Err(Code::BadPlace));
            assert_eq!(folder.names(), ["folder", "theirs", "to a file", "to a folder", "to nothing"]);
        }
        #[cfg(windows)]
        assert_eq!(code(write_to(&folder.at("con.json"), PEBBLE)), Err(Code::BadPlace));
    }

    #[test]
    fn what_goes_wrong_has_a_code_and_what_was_there_stays() {
        let folder = Folder::new("wrong");
        // Its disk was taken out while the window was open. No folder is made in its place.
        assert_eq!(code(write_to(&folder.at("gone").join("Pebble.json"), PEBBLE)), Err(Code::PlaceGone));
        assert!(!folder.at("gone").exists());
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let closed = folder.at("closed");
            fs::create_dir(&closed).unwrap();
            fs::write(closed.join("there.json"), "what was there").unwrap();
            fs::set_permissions(&closed, fs::Permissions::from_mode(0o555)).unwrap();
            // (Whoever may do everything isn't stopped by that.)
            if fs::File::create(closed.join("probe")).is_err() {
                assert_eq!(code(write_to(&closed.join("there.json"), PEBBLE)), Err(Code::NoRights));
                assert_eq!(folder.read("closed/there.json").as_deref(), Some("what was there"));
            }
            fs::set_permissions(&closed, fs::Permissions::from_mode(0o755)).unwrap();
        }
        // What the disk says, as the page hears it.
        for (kind, wanted) in [
            (io::ErrorKind::StorageFull, Code::NoSpace),
            (io::ErrorKind::QuotaExceeded, Code::NoSpace),
            (io::ErrorKind::PermissionDenied, Code::NoRights),
            (io::ErrorKind::ReadOnlyFilesystem, Code::NoRights),
            (io::ErrorKind::Other, Code::WriteFailed),
        ] {
            assert_eq!(not_written(&folder.0, &kind.into()).code, wanted);
        }
        assert_eq!(not_written(&folder.at("gone"), &io::ErrorKind::Other.into()).code, Code::PlaceGone, "a disk that went away says all sorts of things");
        assert_eq!(json!([Code::BadPlace, Code::NoSpace, Code::NoRights, Code::PlaceGone]), json!(["bad-place", "no-space", "no-rights", "place-gone"]));
    }

    // ---------- the window ----------

    /// What the command has of the app, without one.
    struct App {
        folder: Folder,
        made: Made,
        settings: Settings,
        overlays: Overlays,
        panel: Panel,
        companions: Companions,
        saves: SaveAs,
    }

    impl App {
        fn new(name: &str) -> App {
            let folder = Folder::new(name);
            let config = folder.at("config");
            let never = Duration::from_secs(3600);
            App {
                made: Made::open(&config, Arc::new(|_| {})),
                settings: Settings::open(&config, Timing { quiet: never, at_most: never, retry: never }, Arc::new(|_| {})).settings,
                overlays: Overlays::new(Overlay::from_env()),
                panel: Panel::default(),
                companions: Companions(None),
                saves: SaveAs::default(),
                folder,
            }
        }
        fn parts(&self) -> Parts<'_> {
            Parts { settings: &self.settings, overlays: &self.overlays, panel: &self.panel, made: &self.made, companions: &self.companions }
        }
        fn save(&self, id: &str, text: &str) {
            made::save(&self.parts(), id, text, self.made.now(id).rev).unwrap();
        }
        /// What the command does, with `ask` for the system's window.
        async fn save_as<Asked: Future<Output = Option<PathBuf>>>(&self, id: &str, ask: impl FnOnce(String) -> Asked) -> Result<Done, Code> {
            save_as(&self.saves, async { copy_of(&self.parts(), id) }, ask).await.map_err(|refused| refused.code)
        }
    }

    fn wait_for<T>(work: impl Future<Output = T>) -> T {
        tauri::async_runtime::block_on(work)
    }

    #[test]
    fn what_is_saved_goes_where_the_person_says_or_nowhere() {
        let app = App::new("command");
        app.save(A, PEBBLE);
        // The drawing somebody still works on has the same id, and stays here.
        let drafts = app.folder.at("config").join("made").join("drafts");
        fs::create_dir_all(&drafts).unwrap();
        fs::write(drafts.join(format!("{A}.json")), r#"{"format":"companion-draft","version":1,"name":"Draft","source":{}}"#).unwrap();
        let place = app.folder.at("here.json");
        let asked = Cell::new(String::new());
        let done = wait_for(app.save_as(A, |name| {
            asked.set(name);
            async { Some(place.clone()) }
        }));
        assert_eq!((done, asked.take().as_str()), (Ok(Done::Saved), "Pebble.companion.json"));
        assert_eq!(app.folder.read("here.json").as_deref(), Some(PEBBLE));
        assert_eq!(wait_for(app.save_as(A, |_| async { None })), Ok(Done::Closed));
        assert_eq!(json!([Done::Saved, Done::Closed]), json!(["saved", "closed"]));
        // Refused before anybody is asked, and the next one can be asked all the same.
        let unasked = |_: String| -> std::future::Ready<Option<PathBuf>> { panic!("nobody is asked") };
        assert_eq!(wait_for(app.save_as("my-000000000000", unasked)), Err(Code::NotFound));
        assert_eq!(wait_for(app.save_as("../made", unasked)), Err(Code::BadId));
        // Refused after that.
        assert_eq!(wait_for(app.save_as(A, |_| async { Some(app.folder.at("config")) })), Err(Code::BadPlace));
        assert_eq!(wait_for(app.save_as(A, |_| async { Some(place.clone()) })), Ok(Done::Saved));
    }

    #[test]
    fn while_the_window_is_open_the_app_goes_on_and_no_second_one_opens() {
        let app = App::new("open");
        app.save(A, PEBBLE);
        let place = app.folder.at("here.json");
        let (choose, chosen) = tauri::async_runtime::channel::<PathBuf>(1);
        let (opened, is_open) = mpsc::channel();
        std::thread::scope(|scope| {
            // (In here, `choose` goes when a check fails, and the first one ends.)
            let (app, choose, mut chosen) = (&app, choose, chosen);
            let first = scope.spawn(move || {
                wait_for(app.save_as(A, move |_| {
                    opened.send(()).unwrap();
                    async move { chosen.recv().await }
                }))
            });
            is_open.recv().unwrap();
            // Pressed again: no second window, and no error.
            assert_eq!(wait_for(app.save_as(A, |_| -> std::future::Ready<Option<PathBuf>> { panic!("a second window") })), Ok(Done::Closed));
            // Everything else goes on: the store isn't held, and Quit waits for no window.
            drop(app.made.hold());
            app.saves.finish();
            app.save(A, r#"{ "format": "companion", "version": 1, "design": { "name": "Moss" } }"#);
            made::delete(&app.parts(), A, app.made.now(A).rev).unwrap();
            assert!(!first.is_finished() && !place.exists());
            choose.try_send(place.clone()).unwrap();
            assert_eq!(first.join().unwrap(), Ok(Done::Saved));
        });
        assert_eq!(app.folder.read("here.json").as_deref(), Some(PEBBLE), "as it was when it was asked for, under the name that was proposed");
    }

    #[test]
    fn a_settings_window_that_closed_keeps_the_next_one_from_nothing() {
        let app = App::new("closed");
        app.save(A, PEBBLE);
        // Its window never answers.
        let first = app.saves.begin().unwrap();
        assert!(app.saves.begin().is_none());
        app.saves.settings_closed();
        let second = app.saves.begin().expect("the next settings window can open one");
        // The first one answers after all: that ends only itself.
        drop(first);
        assert!(app.saves.begin().is_none());
        drop(second);
        assert!(app.saves.begin().is_some());
    }

    #[test]
    fn quitting_waits_for_a_file_that_is_being_written() {
        let saves = SaveAs::default();
        let writing = saves.writing.lock().unwrap();
        assert!(saves.busy());
        std::thread::scope(|scope| {
            let quitting = scope.spawn(|| saves.finish());
            std::thread::sleep(Duration::from_millis(100));
            assert!(!quitting.is_finished());
            drop(writing);
        });
        assert!(!saves.busy());
    }
}

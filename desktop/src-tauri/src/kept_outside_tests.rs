use crate::{
    drafts::{outside as draft, Drafts},
    kept::{Deleted, Refused},
    made::{self, Change, Made},
    overlay::{self, Overlays},
    panel::{self, Panel},
    save_as::{save_with_picker, Done, SaveAs},
    settings::{Settings, Timing},
    Companions, Parts,
};
use serde_json::{json, Value};
use std::{
    collections::BTreeMap,
    fs::{self, File, FileTimes},
    future,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicUsize, Ordering},
        Arc, Barrier,
    },
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::async_runtime::block_on;

const A: &str = "my-000000000001";
const B: &str = "my-000000000002";
const C: &str = "my-000000000003";
const FIRST: &str = "{\r\n  \"format\": \"companion\", \"version\": 1, \"design\": {\"name\": \"Étoile\"},\r\n  \"source\": {\"note\": \"紙\"}\r\n}\r\n";
const SECOND: &str = r#"{ "version": 1, "format": "companion", "design": {"name":"Moss"}, "source":{"note":"second"} }"#;
const DRAFT: &str = "{\r\n \"format\": \"companion-draft\", \"version\": 1, \"name\": \"Étoile\", \"was\": null, \"source\": {}\r\n}\r\n";
const NEWER: &str = r#"{ "format": "companion", "version": 2, "design": {} }"#;
const FILE_BYTES: usize = 256 * 1024;
const BATCH_BYTES: usize = 4 * 1024 * 1024;
const CRASH_FILE: &str = "config/made/saving.tmp";

struct Folder(PathBuf);

impl Folder {
    fn new() -> Self {
        static NEXT: AtomicUsize = AtomicUsize::new(0);
        loop {
            let path = std::env::temp_dir().join(format!(
                "companions-kept-outside-{}-{}",
                std::process::id(),
                NEXT.fetch_add(1, Ordering::Relaxed)
            ));
            match fs::create_dir(&path) {
                Ok(()) => return Self(path),
                Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {}
                Err(error) => panic!("create test folder: {error}"),
            }
        }
    }

    fn path(&self, name: &str) -> PathBuf {
        self.0.join(name)
    }

    fn write(&self, name: &str, bytes: impl AsRef<[u8]>) {
        let path = self.path(name);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, bytes).unwrap();
    }

    fn made(&self) -> Made {
        Made::open(&self.path("config"), Arc::new(|_| {}))
    }

    /// A start that finds what is too old, and one a week later, which removes it.
    fn made_a_week_later(&self) -> Made {
        self.made();
        let clock = || SystemTime::now() + Duration::from_secs(7 * 86_400);
        Made::open_by(&self.path("config"), Arc::new(|_| {}), Arc::new(clock))
    }

    fn drafts(&self) -> Drafts {
        Drafts::open(&self.path("config"), Arc::new(|_| {}))
    }

    fn bytes(&self, name: &str) -> Vec<u8> {
        fs::read(self.path(name)).unwrap()
    }

    /// The files of `id` among the deleted companions, the oldest first.
    fn all_gone(&self, id: &str) -> Vec<String> {
        let dir = "config/made/deleted";
        let mut names: Vec<_> = fs::read_dir(self.path(dir))
            .into_iter()
            .flatten()
            .map(|entry| entry.unwrap().file_name().into_string().unwrap())
            .filter(|name| name.starts_with(id))
            .collect();
        // (Its old name, `<id>.json`, comes before those with a number.)
        names.sort_by_key(|name| (name.len(), name.clone()));
        names.iter().map(|name| format!("{dir}/{name}")).collect()
    }

    /// The only one.
    fn gone(&self, id: &str) -> String {
        let [one] = &self.all_gone(id)[..] else {
            panic!("not one deleted file of {id}")
        };
        one.clone()
    }

    fn files(&self, expected: &[&str]) {
        fn collect(root: &Path, dir: &Path, names: &mut Vec<PathBuf>) {
            for entry in fs::read_dir(dir).unwrap() {
                let entry = entry.unwrap();
                let path = entry.path();
                if entry.file_type().unwrap().is_dir() {
                    collect(root, &path, names);
                } else {
                    names.push(path.strip_prefix(root).unwrap().to_owned());
                }
            }
        }
        let mut actual = Vec::new();
        collect(&self.0, &self.0, &mut actual);
        actual.sort();
        let mut expected: Vec<_> = expected.iter().map(PathBuf::from).collect();
        expected.sort();
        assert_eq!(actual, expected);
    }

    fn clear_injected_file(&self, injected: &[u8]) {
        let path = self.path(CRASH_FILE);
        assert_eq!(fs::read(&path).unwrap(), injected);
        fs::remove_file(path).unwrap();
    }
}

impl Drop for Folder {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

struct App {
    made: Made,
    panel: Panel,
    settings: Settings,
    overlays: Overlays,
    companions: Companions,
    saves: SaveAs,
}

impl App {
    fn open(folder: &Folder) -> Self {
        let config = folder.path("config");
        fs::create_dir_all(&config).unwrap();
        Self {
            made: folder.made(),
            panel: Panel::default(),
            settings: Settings::open(&config, Timing::default(), Arc::new(|_| {})).settings,
            overlays: Overlays::new(overlay::Config::from_env()),
            companions: Companions(None),
            saves: SaveAs::default(),
        }
    }

    fn parts(&self) -> Parts<'_> {
        Parts {
            settings: &self.settings,
            overlays: &self.overlays,
            panel: &self.panel,
            made: &self.made,
            companions: &self.companions,
        }
    }

    fn choose(&self, id: &str, place: Option<PathBuf>) -> Result<Done, Refused> {
        block_on(save_with_picker(&self.saves, &self.parts(), id, |_| {
            future::ready(place)
        }))
    }
}

impl Drop for App {
    fn drop(&mut self) {
        self.settings.close();
    }
}

fn active(id: &str) -> String {
    format!("config/made/{id}.json")
}

fn deleted(id: &str) -> String {
    format!("config/made/deleted/{id}.json")
}

#[cfg(unix)]
#[test]
fn deleting_a_relative_link_keeps_its_bytes_for_undo_after_restart() {
    let folder = Folder::new();
    let link = folder.path(&active(A));
    let target = folder.path("config/neighbor.json");
    folder.write("config/neighbor.json", FIRST);
    fs::create_dir_all(link.parent().unwrap()).unwrap();
    std::os::unix::fs::symlink("../neighbor.json", &link).unwrap();
    let modified = fs::metadata(&target).unwrap().modified().unwrap();
    let made = folder.made();
    let gone = made.delete(A, made.now(A).rev, |_| {}).unwrap();
    assert!(fs::symlink_metadata(&link).is_err());
    assert_eq!(fs::metadata(&target).unwrap().modified().unwrap(), modified);
    drop(made);
    let reopened = folder.made();
    let list = reopened.deleted().unwrap().all;
    assert_eq!(list.len(), 1);
    assert_eq!((list[0].text.as_str(), Some(list[0].which.as_str())), (FIRST, gone.which.as_deref()));
    reopened.bring_back(A, list[0].rev, gone.which.as_deref(), |_| {}).unwrap();
    assert!(!fs::symlink_metadata(&link).unwrap().file_type().is_symlink());
    assert_eq!(fs::read(&link).unwrap(), FIRST.as_bytes());
    assert_eq!(fs::read(&target).unwrap(), FIRST.as_bytes());
}

#[test]
fn an_exhausted_deletion_number_only_blocks_its_own_id() {
    let folder = Folder::new();
    let exhausted = deleted(&format!("{A}.9999999999999999"));
    folder.write(&exhausted, FIRST);
    folder.write(&active(A), SECOND);
    folder.write(&active(B), FIRST);
    let made = folder.made();
    assert!(made.delete(A, made.now(A).rev, |_| {}).is_err());
    let gone = made.delete(B, made.now(B).rev, |_| {}).unwrap();
    let restored = made.bring_back(B, gone.rev, gone.which.as_deref(), |_| {}).unwrap();
    assert_eq!(restored.text.as_deref(), Some(FIRST));
    assert_eq!(folder.bytes(&exhausted), FIRST.as_bytes());
    assert_eq!(folder.bytes(&active(A)), SECOND.as_bytes());
}

fn draft_path(id: &str, gone: bool) -> String {
    let dir = if gone { "drafts/deleted" } else { "drafts" };
    format!("config/made/{dir}/{id}.json")
}

fn numbered(n: usize) -> String {
    format!("my-{n:012}")
}

fn sized(bytes: usize) -> String {
    let padding = bytes - FIRST.len();
    let note = format!("紙{}{}", "é".repeat(padding / 2), "a".repeat(padding % 2));
    let text = FIRST.replace("紙", &note);
    assert_eq!(text.len(), bytes);
    text
}

fn set_modified(folder: &Folder, name: &str, time: SystemTime) {
    File::options()
        .write(true)
        .open(folder.path(name))
        .unwrap()
        .set_times(FileTimes::new().set_modified(time))
        .unwrap();
}

fn ms(time: SystemTime) -> u64 {
    time.duration_since(UNIX_EPOCH).unwrap().as_millis() as u64
}

fn refuse<T>(answer: Result<T, Refused>, code: &str) -> Value {
    let error = answer.err().expect("expected a refusal");
    let error = serde_json::to_value(error).unwrap();
    assert_eq!(error["code"], code, "{error}");
    assert!(error["message"].as_str().is_some_and(|s| !s.is_empty()));
    error
}

fn outcome(answer: Result<Done, Refused>, expected: &str) {
    assert_eq!(serde_json::to_value(answer.unwrap()).unwrap(), expected);
}

fn save(made: &Made, id: &str, text: &str) -> u64 {
    made.save(id, text, made.now(id).rev, |_| {}).unwrap().rev
}

fn remove(made: &Made, id: &str) -> u64 {
    made.delete(id, made.now(id).rev, |_| {}).unwrap().rev
}

fn one(list: Deleted, id: &str, rev: u64, text: &str) -> u64 {
    assert!(!list.more);
    assert_eq!(list.all.len(), 1);
    let row = &list.all[0];
    assert_eq!((&*row.id, row.rev, &*row.text), (id, rev, text));
    row.at
}

#[test]
fn each_interrupted_prefix_keeps_the_last_complete_store_and_export() {
    interrupted_prefixes(false);
}

#[test]
fn only_the_writer_cleans_up_its_own_temporary_file() {
    let folder = Folder::new();
    folder.write(&active(A), FIRST);
    folder.write(&draft_path(A, false), DRAFT);
    folder.write("config/saving.tmp", b"partial");
    folder.write("config/made/saving.tmp.json", b"partial");
    for dir in ["", "deleted/", "drafts/", "drafts/deleted/"] {
        folder.write(&format!("config/made/{dir}saving.tmp"), b"{\"format\":");
    }
    let (made, drafts) = (folder.made(), folder.drafts());
    assert_eq!(made.now(A).text.as_deref(), Some(FIRST));
    assert_eq!(drafts.whole().files.len(), 1);
    folder.files(&[
        &active(A),
        &draft_path(A, false),
        "config/saving.tmp",
        "config/made/saving.tmp.json",
        CRASH_FILE,
        "config/made/deleted/saving.tmp",
        "config/made/drafts/saving.tmp",
        "config/made/drafts/deleted/saving.tmp",
    ]);
}

#[test]
fn a_temporary_file_that_may_be_somebodys_work_stays() {
    // Whole, from a later version, longer than any file of ours, and under a name that only a disk takes for the same.
    let long = sized(FILE_BYTES + 1);
    for (name, text) in [
        (CRASH_FILE, FIRST),
        (CRASH_FILE, NEWER),
        (CRASH_FILE, long.as_str()),
        ("config/made/Saving.tmp", "partial"),
    ] {
        let folder = Folder::new();
        folder.write(name, text);
        let made = folder.made();
        folder.files(&[name]);
        let rev = save(&made, A, FIRST);
        assert_eq!(folder.bytes(name), text.as_bytes());
        crate::settings::block_writes(&folder.path("config/made"), true);
        refuse(made.save(A, SECOND, rev, |_| panic!("nothing saved")), "write-failed");
        crate::settings::block_writes(&folder.path("config/made"), false);
        folder.files(&[name, &active(A)]);
        assert_eq!(folder.bytes(name), text.as_bytes());
    }
    // A folder of that name.
    let folder = Folder::new();
    folder.write("config/made/saving.tmp/keep", b"partial");
    folder.made();
    folder.files(&["config/made/saving.tmp/keep"]);
}

#[cfg(unix)]
#[test]
fn a_link_named_like_the_temporary_file_stays_with_what_it_leads_to() {
    let folder = Folder::new();
    folder.write("theirs", b"partial");
    folder.write(&active(A), FIRST);
    std::os::unix::fs::symlink(folder.path("theirs"), folder.path(CRASH_FILE)).unwrap();
    assert_eq!(folder.made().now(A).text.as_deref(), Some(FIRST));
    folder.files(&["theirs", &active(A), CRASH_FILE]);
    assert_eq!(folder.bytes("theirs"), b"partial");
}

#[cfg(unix)]
#[test]
fn a_temporary_file_that_cannot_be_removed_stops_nothing() {
    let folder = Folder::new();
    folder.write(&active(A), FIRST);
    folder.write(&deleted(B), SECOND);
    folder.write(CRASH_FILE, b"partial");
    let made = {
        let _rights = Mode::set(folder.path("config/made"), 0o500);
        folder.made()
    };
    assert_eq!(made.now(A).text.as_deref(), Some(FIRST));
    one(made.deleted().unwrap(), B, 0, SECOND);
    save(&made, A, SECOND);
    folder.files(&[&active(A), &deleted(B), CRASH_FILE]);
}

fn interrupted_prefixes(leave_crash_file: bool) {
    for prefix in 1..=8 {
        let folder = Folder::new();
        let app = App::open(&folder);
        let mut live = None;
        let mut gone = None;
        let mut exported = None;
        for step in 1..=prefix {
            match step {
                1 => {
                    save(&app.made, A, FIRST);
                    live = Some(FIRST);
                }
                2 | 6 => {
                    outcome(app.choose(A, Some(folder.path("copy.json"))), "saved");
                    exported = live;
                }
                3 | 7 => {
                    remove(&app.made, A);
                    gone = live.take();
                }
                4 | 8 => {
                    let row = app.made.deleted().unwrap().all.remove(0);
                    let back = app.made.restore(A, row.rev, |_| {}).unwrap();
                    live = gone.take();
                    assert_eq!(back.text.as_deref(), live);
                }
                5 => {
                    save(&app.made, A, SECOND);
                    live = Some(SECOND);
                }
                _ => unreachable!(),
            }
        }
        let active = active(A);
        let deleted = if live.is_some() {
            String::new()
        } else {
            folder.gone(A)
        };
        let mut files = vec![if live.is_some() { &*active } else { &*deleted }];
        if exported.is_some() {
            files.push("copy.json");
        }
        folder.files(&files);

        let partial = b"{\"format\":";
        folder.write(CRASH_FILE, partial);
        drop(app);
        let restarted = folder.made();
        assert_eq!(restarted.now(A).text.as_deref(), live, "prefix {prefix}");
        if let Some(text) = gone {
            let rows = restarted.deleted().unwrap();
            let rev = rows.all[0].rev;
            one(rows, A, rev, text);
            assert_eq!(folder.bytes(&deleted), text.as_bytes());
            assert_eq!(
                restarted.restore(A, rev, |_| {}).unwrap().text.as_deref(),
                Some(text)
            );
            files[0] = &active;
        }
        assert_eq!(folder.bytes(&active), live.or(gone).unwrap().as_bytes());
        if let Some(text) = exported {
            assert_eq!(folder.bytes("copy.json"), text.as_bytes());
        }
        if leave_crash_file {
            files.push(CRASH_FILE);
        } else {
            folder.clear_injected_file(partial);
        }
        folder.files(&files);
    }
}

#[test]
fn a_delete_uses_the_deletion_time_of_an_old_file() {
    let folder = Folder::new();
    folder.write(&active(A), FIRST);
    let then = SystemTime::now() - Duration::from_secs(40 * 86_400);
    set_modified(&folder, &active(A), then);
    let made = folder.made();
    let before = SystemTime::now();
    let rev = remove(&made, A);
    let after = SystemTime::now();
    let at = one(made.deleted().unwrap(), A, rev, FIRST);
    assert!((ms(before)..=ms(after)).contains(&at), "deleted at {at}");
    drop(made);
    let made = folder.made();
    let row = made.deleted().unwrap().all.remove(0);
    assert_eq!(row.at, at);
    assert_eq!(
        made.restore(A, row.rev, |_| {}).unwrap().text.as_deref(),
        Some(FIRST)
    );
    folder.files(&[&active(A)]);
}

#[test]
fn expired_deletions_are_visible_until_restart() {
    let folder = Folder::new();
    let made = folder.made();
    save(&made, A, FIRST);
    save(&made, B, SECOND);
    let rev = remove(&made, A);
    remove(&made, B);
    set_modified(
        &folder,
        &folder.gone(A),
        SystemTime::now() - Duration::from_secs(31 * 86_400),
    );
    let rows = made.deleted().unwrap().all;
    assert_eq!(
        rows.iter().map(|row| row.id.as_str()).collect::<Vec<_>>(),
        [B, A]
    );
    assert_eq!(rows[1].rev, rev);
    drop(made);
    let made = folder.made_a_week_later();
    assert_eq!(made.deleted().unwrap().all[0].id, B);
    folder.files(&[&folder.gone(B)]);
}

#[test]
fn the_fifty_newest_show_and_restoring_one_exposes_the_next() {
    let folder = Folder::new();
    let first = SystemTime::now() - Duration::from_secs(100);
    for n in 1..=51 {
        let path = deleted(&numbered(n));
        folder.write(&path, FIRST);
        set_modified(&folder, &path, first + Duration::from_secs(n as u64));
    }
    let made = folder.made();
    let list = made.deleted().unwrap();
    assert!(list.more);
    assert_eq!(
        list.all
            .iter()
            .map(|row| row.id.clone())
            .collect::<Vec<_>>(),
        (2..=51).rev().map(numbered).collect::<Vec<_>>()
    );
    made.restore(&list.all[0].id, list.all[0].rev, |_| {})
        .unwrap();
    let list = made.deleted().unwrap();
    assert!(!list.more);
    assert_eq!(list.all.len(), 50);
    assert_eq!(list.all[49].id, A);
}

#[test]
fn the_list_stops_at_four_mib_even_with_fewer_than_fifty_rows() {
    let folder = Folder::new();
    let made = folder.made();
    let text = sized(FILE_BYTES);
    let now = SystemTime::now();
    for n in 1..=17 {
        let path = deleted(&numbered(n));
        folder.write(&path, &text);
        set_modified(&folder, &path, now - Duration::from_secs((20 - n) as u64));
    }
    let list = made.deleted().unwrap();
    assert!(list.more);
    assert_eq!(
        list.all.iter().map(|row| row.text.len()).sum::<usize>(),
        BATCH_BYTES
    );
    assert_eq!(
        list.all
            .iter()
            .map(|row| row.id.clone())
            .collect::<Vec<_>>(),
        (2..=17).rev().map(numbered).collect::<Vec<_>>()
    );
}

#[test]
fn an_unreadable_deleted_folder_is_a_refusal() {
    let folder = Folder::new();
    let app = App::open(&folder);
    let events = app.panel.listen();
    folder.write("config/made/deleted", b"folder replaced");
    refuse(app.made.deleted(), "write-failed");
    assert!(events.lock().unwrap().is_empty());
    assert_eq!(folder.bytes("config/made/deleted"), b"folder replaced");
}

#[test]
fn a_folder_in_the_place_of_a_deleted_file_is_omitted_and_cannot_be_restored() {
    let folder = Folder::new();
    let made = folder.made();
    let path = deleted(A);
    folder.write(&format!("{path}/keep"), FIRST);
    folder.write(&deleted(B), SECOND);
    one(made.deleted().unwrap(), B, 0, SECOND);
    refuse(
        made.restore(A, 0, |_| panic!("unexpected event")),
        "write-failed",
    );
    assert_eq!(made.now(A).text, None);
    folder.files(&[&format!("{path}/keep"), &deleted(B)]);
}

#[cfg(unix)]
#[test]
fn an_older_unreadable_file_is_only_examined_after_room_opens() {
    let folder = Folder::new();
    let made = folder.made();
    let now = SystemTime::now();
    let text = sized(FILE_BYTES);
    for n in 1..=17 {
        let path = deleted(&numbered(n));
        folder.write(&path, &text);
        set_modified(&folder, &path, now - Duration::from_secs((20 - n) as u64));
    }
    let _rights = Mode::set(folder.path(&deleted(A)), 0o000);
    let list = made.deleted().unwrap();
    assert!(list.more);
    assert_eq!(list.all.len(), 16);
    made.restore(&list.all[0].id, list.all[0].rev, |_| {})
        .unwrap();
    // There is room for it now, and it can't be read: the others show without it.
    let list = made.deleted().unwrap();
    assert!(!list.more);
    assert_eq!(
        list.all
            .iter()
            .map(|row| row.id.clone())
            .collect::<Vec<_>>(),
        (2..=16).rev().map(numbered).collect::<Vec<_>>()
    );
    refuse(
        made.restore(A, 0, |_| panic!("unexpected event")),
        "write-failed",
    );
    assert_eq!(made.now(A).text, None);
    assert!(folder.path(&deleted(A)).is_file());
    assert!(!folder.path(&active(A)).exists());
}

#[test]
fn damaged_tombstones_are_omitted_and_cannot_be_restored() {
    let folder = Folder::new();
    let made = folder.made();
    folder.write(&deleted(A), b"{ broken");
    folder.write(&deleted(B), SECOND);
    one(made.deleted().unwrap(), B, 0, SECOND);
    refuse(made.restore("../notes", 0, |_| {}), "bad-id");
    refuse(made.restore(C, 0, |_| {}), "not-found");
    refuse(made.restore(A, 0, |_| {}), "not-a-companion");
    assert_eq!(folder.bytes(&deleted(B)), SECOND.as_bytes());
}

#[test]
fn newer_tombstones_survive_expiry_and_a_second_delete() {
    protected_tombstone(NEWER);
}

#[test]
fn overlong_tombstones_survive_expiry_and_a_second_delete() {
    protected_tombstone(&sized(FILE_BYTES + 1));
}

fn protected_tombstone(protected: &str) {
    let folder = Folder::new();
    folder.write(&deleted(A), protected);
    set_modified(
        &folder,
        &deleted(A),
        SystemTime::now() - Duration::from_secs(40 * 86_400),
    );
    let made = folder.made_a_week_later();
    assert!(made.deleted().unwrap().all.is_empty());
    refuse(made.restore(A, 0, |_| {}), "newer");
    let rev = save(&made, A, FIRST);
    let gone = made.delete(A, rev, |_| {}).unwrap();
    one(made.deleted().unwrap(), A, gone.rev, FIRST);
    let [old, new] = &folder.all_gone(A)[..] else {
        panic!("one beside the other");
    };
    assert_eq!(*old, deleted(A));
    assert_eq!(folder.bytes(old), protected.as_bytes());
    assert_eq!(folder.bytes(new), FIRST.as_bytes());
    folder.files(&[old, new]);
}

#[test]
fn deleting_with_a_missing_or_damaged_file_uses_the_in_memory_bytes() {
    recover_delete(None);
    recover_delete(Some(b"{ broken"));
}

fn recover_delete(damaged: Option<&[u8]>) {
    let folder = Folder::new();
    let made = folder.made();
    save(&made, A, FIRST);
    if let Some(bytes) = damaged {
        folder.write(&active(A), bytes);
    } else {
        fs::remove_file(folder.path(&active(A))).unwrap();
    }
    let rev = remove(&made, A);
    one(made.deleted().unwrap(), A, rev, FIRST);
    assert_eq!(folder.bytes(&folder.gone(A)), FIRST.as_bytes());
    made.restore(A, rev, |_| {}).unwrap();
    assert_eq!(folder.bytes(&active(A)), FIRST.as_bytes());
    if let Some(bytes) = damaged {
        let recovery = "config/made/my-000000000001.damaged.json";
        assert_eq!(folder.bytes(recovery), bytes);
        folder.files(&[&active(A), recovery]);
    } else {
        folder.files(&[&active(A)]);
    }
}

#[test]
fn another_programs_edit_is_told_and_the_delete_must_be_retried() {
    let folder = Folder::new();
    let made = folder.made();
    let rev = save(&made, A, FIRST);
    folder.write(&active(A), SECOND);
    let mut heard = None;
    let error = refuse(
        made.delete(A, rev, |change| {
            let Change::Saved { id, rev, text, .. } = change else {
                panic!("expected the external edit");
            };
            heard = Some(json!({ "id": id, "rev": rev, "text": text }));
        }),
        "changed",
    );
    let changed = heard.expect("the page heard the external edit");
    assert_eq!(error["now"], changed);
    assert_eq!(changed["text"], SECOND);
    assert!(changed["rev"].as_u64().unwrap() > rev);
    folder.files(&[&active(A)]);
    let rev = remove(&made, A);
    one(made.deleted().unwrap(), A, rev, SECOND);
}

#[test]
fn two_pages_deleting_the_same_revision_leave_one_recoverable_copy() {
    let folder = Folder::new();
    let made = folder.made();
    let rev = save(&made, A, FIRST);
    let ready = Barrier::new(2);
    let events = AtomicUsize::new(0);
    let (a, b) = std::thread::scope(|scope| {
        let press = || {
            ready.wait();
            made.delete(A, rev, |_| {
                events.fetch_add(1, Ordering::Relaxed);
            })
        };
        let one = scope.spawn(press);
        let two = scope.spawn(press);
        (one.join().unwrap(), two.join().unwrap())
    });
    let (winner, loser) = if a.is_ok() { (a, b) } else { (b, a) };
    let gone = winner.unwrap();
    let error = refuse(loser, "changed");
    assert_eq!(
        error["now"],
        json!({ "id": A, "rev": gone.rev, "text": null })
    );
    assert_eq!(events.load(Ordering::Relaxed), 1);
    one(made.deleted().unwrap(), A, gone.rev, FIRST);
    folder.files(&[&folder.gone(A)]);
}

#[test]
fn two_pages_restoring_the_same_row_do_not_replace_the_winner() {
    let folder = Folder::new();
    let made = folder.made();
    save(&made, A, FIRST);
    let rev = remove(&made, A);
    let ready = Barrier::new(2);
    let events = AtomicUsize::new(0);
    let (a, b) = std::thread::scope(|scope| {
        let press = || {
            ready.wait();
            made.restore(A, rev, |_| {
                events.fetch_add(1, Ordering::Relaxed);
            })
        };
        let one = scope.spawn(press);
        let two = scope.spawn(press);
        (one.join().unwrap(), two.join().unwrap())
    });
    let (winner, loser) = if a.is_ok() { (a, b) } else { (b, a) };
    let back = winner.unwrap();
    assert_eq!(back.text.as_deref(), Some(FIRST));
    let error = refuse(loser, "changed");
    assert_eq!(
        error["now"],
        json!({ "id": A, "rev": back.rev, "text": FIRST })
    );
    assert_eq!(events.load(Ordering::Relaxed), 1);
    folder.files(&[&active(A)]);
    assert_eq!(folder.bytes(&active(A)), FIRST.as_bytes());
}

#[test]
fn an_old_row_cannot_bring_back_a_later_deletion() {
    let folder = Folder::new();
    let made = folder.made();
    save(&made, A, FIRST);
    let first = remove(&made, A);
    made.restore(A, first, |_| {}).unwrap();
    save(&made, A, SECOND);
    let second = remove(&made, A);
    assert!(second > first);
    refuse(
        made.restore(A, first, |_| panic!("unexpected event")),
        "changed",
    );
    one(made.deleted().unwrap(), A, second, SECOND);
    assert_eq!(folder.bytes(&folder.gone(A)), SECOND.as_bytes());
    folder.files(&[&folder.gone(A)]);
}

#[test]
fn a_taken_id_is_omitted_and_restore_keeps_both_files() {
    let folder = Folder::new();
    folder.write(&deleted(A), FIRST);
    folder.write(&active(A), SECOND);
    let made = folder.made();
    assert!(made.deleted().unwrap().all.is_empty());
    assert!(made
        .restore(A, made.now(A).rev, |_| panic!("unexpected event"))
        .is_err());
    assert_eq!(folder.bytes(&active(A)), SECOND.as_bytes());
    assert_eq!(folder.bytes(&deleted(A)), FIRST.as_bytes());
    folder.files(&[&active(A), &deleted(A)]);
}

#[test]
fn a_full_store_keeps_the_deleted_copy_until_there_is_room() {
    let folder = Folder::new();
    for n in 2..=2001 {
        folder.write(&active(&numbered(n)), SECOND);
    }
    folder.write(&deleted(A), FIRST);
    let made = folder.made();
    let rev = made.deleted().unwrap().all[0].rev;
    refuse(
        made.restore(A, rev, |_| panic!("unexpected event")),
        "too-many",
    );
    assert_eq!(folder.bytes(&deleted(A)), FIRST.as_bytes());
    remove(&made, B);
    let back = made.restore(A, rev, |_| {}).unwrap();
    assert_eq!(back.text.as_deref(), Some(FIRST));
    assert!(!folder.path(&deleted(A)).exists());
    assert_eq!(folder.bytes(&folder.gone(B)), SECOND.as_bytes());
}

#[test]
fn a_store_at_its_byte_limit_keeps_the_deleted_copy() {
    let folder = Folder::new();
    let text = sized(FILE_BYTES);
    for n in 2..=65 {
        folder.write(&active(&numbered(n)), &text);
    }
    folder.write(&deleted(A), FIRST);
    let made = folder.made();
    let rev = made.deleted().unwrap().all[0].rev;
    refuse(
        made.restore(A, rev, |_| panic!("unexpected event")),
        "too-much",
    );
    assert_eq!(folder.bytes(&deleted(A)), FIRST.as_bytes());
    assert!(!folder.path(&active(A)).exists());
}

#[test]
fn when_the_deleted_folder_is_blocked_the_live_file_is_left_whole() {
    let folder = Folder::new();
    let made = folder.made();
    let rev = save(&made, A, FIRST);
    folder.write("config/made/deleted", b"blocking file");
    refuse(
        made.delete(A, rev, |_| panic!("unexpected event")),
        "write-failed",
    );
    assert_eq!(made.now(A).rev, rev);
    assert_eq!(folder.bytes(&active(A)), FIRST.as_bytes());
    assert_eq!(folder.bytes("config/made/deleted"), b"blocking file");
    folder.files(&[&active(A), "config/made/deleted"]);
    fs::remove_file(folder.path("config/made/deleted")).unwrap();
    let gone = remove(&made, A);
    one(made.deleted().unwrap(), A, gone, FIRST);
}

#[cfg(unix)]
struct Mode(PathBuf, fs::Permissions);

#[cfg(unix)]
impl Mode {
    fn set(path: PathBuf, mode: u32) -> Self {
        use std::os::unix::fs::PermissionsExt;
        let old = fs::metadata(&path).unwrap().permissions();
        fs::set_permissions(&path, fs::Permissions::from_mode(mode)).unwrap();
        Self(path, old)
    }
}

#[cfg(unix)]
impl Drop for Mode {
    fn drop(&mut self) {
        fs::set_permissions(&self.0, self.1.clone()).unwrap();
    }
}

#[cfg(unix)]
#[test]
fn a_read_only_store_keeps_the_tombstone_and_can_retry_the_same_row() {
    let folder = Folder::new();
    let made = folder.made();
    save(&made, A, FIRST);
    let rev = remove(&made, A);
    {
        let _rights = Mode::set(folder.path("config/made"), 0o500);
        refuse(
            made.restore(A, rev, |_| panic!("unexpected event")),
            "write-failed",
        );
        one(made.deleted().unwrap(), A, rev, FIRST);
        folder.files(&[&folder.gone(A)]);
    }
    made.restore(A, rev, |_| {}).unwrap();
    folder.files(&[&active(A)]);
    assert_eq!(folder.bytes(&active(A)), FIRST.as_bytes());
}

#[test]
fn an_unsaved_screen_list_reports_the_companion_already_restored() {
    let folder = Folder::new();
    let app = App::open(&folder);
    let parts = app.parts();
    let rev = made::save(&parts, A, FIRST, 0).unwrap().rev;
    panel::switch(&parts, A, true).unwrap();
    let gone = made::delete(&parts, A, rev).unwrap();
    crate::settings::block_writes(&folder.path("config"), true);
    let error = refuse(made::restore(&parts, A, gone.rev), "list-not-saved");
    let back = app.made.now(A);
    assert!(back.rev > gone.rev);
    assert_eq!(
        error["now"],
        json!({ "id": A, "rev": back.rev, "text": FIRST })
    );
    assert_eq!(app.overlays.cast(), [A]);
    crate::settings::block_writes(&folder.path("config"), false);
    drop(app);
    assert_eq!(folder.made().now(A).text.as_deref(), Some(FIRST));
    assert!(folder.all_gone(A).is_empty());
}

#[test]
fn the_draft_and_companion_of_one_id_have_separate_deleted_lists() {
    let folder = Folder::new();
    let made = folder.made();
    let drafts = folder.drafts();
    let panel = Panel::default();
    save(&made, A, FIRST);
    let rev = draft::save(&drafts, &panel, A, DRAFT, 0).unwrap().rev;
    let gone = draft::delete(&drafts, &panel, A, rev).unwrap();
    assert!(made.deleted().unwrap().all.is_empty());
    let events = panel.listen();
    one(draft::deleted(&drafts).unwrap(), A, gone.rev, DRAFT);
    assert!(events.lock().unwrap().is_empty());
    assert_eq!(made.now(A).text.as_deref(), Some(FIRST));
    assert_eq!(
        draft::restore(&drafts, &panel, A, Some(gone.rev))
            .unwrap()
            .text
            .as_deref(),
        Some(DRAFT)
    );
    assert_eq!(folder.bytes(&active(A)), FIRST.as_bytes());
    assert_eq!(folder.bytes(&draft_path(A, false)), DRAFT.as_bytes());
    folder.files(&[&active(A), &draft_path(A, false)]);
}

#[test]
fn a_stale_draft_row_is_refused_and_an_unconditional_restore_uses_the_latest() {
    let folder = Folder::new();
    let drafts = folder.drafts();
    let panel = Panel::default();
    let saved = draft::save(&drafts, &panel, A, DRAFT, 0).unwrap();
    let first = draft::delete(&drafts, &panel, A, saved.rev).unwrap();
    let back = draft::restore(&drafts, &panel, A, Some(first.rev)).unwrap();
    let edit = DRAFT.replace("Étoile", "Moss");
    let saved = draft::save(&drafts, &panel, A, &edit, back.rev).unwrap();
    let second = draft::delete(&drafts, &panel, A, saved.rev).unwrap();
    refuse(
        draft::restore(&drafts, &panel, A, Some(first.rev)),
        "changed",
    );
    one(draft::deleted(&drafts).unwrap(), A, second.rev, &edit);
    assert_eq!(
        draft::restore(&drafts, &panel, A, None)
            .unwrap()
            .text
            .as_deref(),
        Some(edit.as_str())
    );
    assert_eq!(folder.bytes(&draft_path(A, false)), edit.as_bytes());
    folder.files(&[&draft_path(A, false)]);
}

#[test]
fn unreadable_deleted_drafts_do_not_look_like_an_empty_list() {
    let folder = Folder::new();
    let drafts = folder.drafts();
    folder.write("config/made/drafts/deleted", b"folder replaced");
    refuse(draft::deleted(&drafts), "write-failed");
    folder.files(&["config/made/drafts/deleted"]);
}

#[test]
fn a_damaged_draft_tombstone_cannot_be_restored() {
    let folder = Folder::new();
    let drafts = folder.drafts();
    folder.write(&draft_path(A, true), b"{ broken");
    assert!(draft::deleted(&drafts).unwrap().all.is_empty());
    refuse(
        draft::restore(&drafts, &Panel::default(), A, None),
        "not-a-draft",
    );
    assert!(!folder.path(&draft_path(A, false)).exists());
}

#[test]
fn export_overwrite_and_restore_preserve_the_same_bytes() {
    let folder = Folder::new();
    folder.write(&active(A), FIRST);
    folder.write("chosen.json", b"previous file");
    let app = App::open(&folder);
    let events = app.panel.listen();
    outcome(app.choose(A, Some(folder.path("chosen.json"))), "saved");
    assert!(events.lock().unwrap().is_empty());
    let gone = remove(&app.made, A);
    app.made.restore(A, gone, |_| {}).unwrap();
    assert_eq!(folder.bytes(&active(A)), FIRST.as_bytes());
    assert_eq!(folder.bytes("chosen.json"), FIRST.as_bytes());
    folder.files(&[&active(A), "chosen.json"]);
}

#[test]
fn export_cancel_leaves_the_store_and_existing_destination_unchanged() {
    let folder = Folder::new();
    folder.write(&active(A), FIRST);
    folder.write("chosen.json", b"previous file");
    let app = App::open(&folder);
    let parts = app.parts();
    let mut asked = false;
    outcome(
        block_on(save_with_picker(&app.saves, &parts, A, |_| {
            asked = true;
            future::ready(None)
        })),
        "closed",
    );
    assert!(asked);
    assert_eq!(folder.bytes("chosen.json"), b"previous file");
    assert_eq!(folder.bytes(&active(A)), FIRST.as_bytes());
    folder.files(&[&active(A), "chosen.json"]);
}

#[test]
fn export_uses_the_retained_text_of_a_missing_or_damaged_file() {
    export_retained(None);
    export_retained(Some(b"{ broken"));
}

fn export_retained(damaged: Option<&[u8]>) {
    let folder = Folder::new();
    folder.write(&active(A), FIRST);
    let app = App::open(&folder);
    if let Some(bytes) = damaged {
        folder.write(&active(A), bytes);
    } else {
        fs::remove_file(folder.path(&active(A))).unwrap();
    }
    outcome(app.choose(A, Some(folder.path("chosen.json"))), "saved");
    assert_eq!(folder.bytes("chosen.json"), FIRST.as_bytes());
    assert_eq!(app.made.now(A).text.as_deref(), Some(FIRST));
}

#[test]
fn export_of_an_external_edit_tells_the_page_and_refuses_before_asking() {
    let folder = Folder::new();
    folder.write(&active(A), FIRST);
    let app = App::open(&folder);
    let events = app.panel.listen();
    folder.write(&active(A), SECOND);
    let answer = block_on(save_with_picker(
        &app.saves,
        &app.parts(),
        A,
        |_| -> future::Ready<Option<PathBuf>> { panic!("the picker opened for an external edit") },
    ));
    let error = refuse(answer, "changed");
    assert_eq!(error["now"]["text"], SECOND);
    let heard = events.lock().unwrap();
    assert_eq!(heard.len(), 1);
    assert!(heard[0].to_string().contains("Moss"), "{heard:?}");
    folder.files(&[&active(A)]);
    outcome(app.choose(A, Some(folder.path("chosen.json"))), "saved");
    assert_eq!(folder.bytes("chosen.json"), SECOND.as_bytes());
}

#[test]
fn export_refuses_bad_missing_newer_and_damaged_ids_before_asking() {
    let folder = Folder::new();
    folder.write(&active(A), NEWER);
    folder.write(&active(B), b"{ broken");
    let app = App::open(&folder);
    for (id, code) in [
        ("../notes", "bad-id"),
        (C, "not-found"),
        (A, "newer"),
        // Damaged at the start: kept aside, and not on the person's list.
        (B, "not-found"),
    ] {
        let mut asked = false;
        let answer = block_on(save_with_picker(&app.saves, &app.parts(), id, |_| {
            asked = true;
            future::ready(None)
        }));
        assert!(!asked, "picker opened for {id}");
        refuse(answer, code);
    }
    assert_eq!(folder.bytes(&active(A)), NEWER.as_bytes());
}

#[test]
fn a_second_export_press_does_not_open_a_picker_and_the_first_uses_its_snapshot() {
    let folder = Folder::new();
    folder.write(&active(A), FIRST);
    let app = App::open(&folder);
    let parts = app.parts();
    let answer = block_on(save_with_picker(&app.saves, &parts, A, |_| async {
        save(&app.made, A, SECOND);
        let mut asked = false;
        outcome(
            save_with_picker(&app.saves, &parts, A, |_| {
                asked = true;
                future::ready(Some(folder.path("second.json")))
            })
            .await,
            "closed",
        );
        assert!(!asked);
        Some(folder.path("first.json"))
    }));
    outcome(answer, "saved");
    assert_eq!(folder.bytes("first.json"), FIRST.as_bytes());
    assert_eq!(folder.bytes(&active(A)), SECOND.as_bytes());
    folder.files(&[&active(A), "first.json"]);
}

#[test]
fn closing_settings_does_not_discard_a_later_confirmation() {
    let folder = Folder::new();
    folder.write(&active(A), FIRST);
    let app = App::open(&folder);
    let answer = block_on(save_with_picker(&app.saves, &app.parts(), A, |_| {
        app.saves.settings_closed();
        future::ready(Some(folder.path("confirmed.json")))
    }));
    outcome(answer, "saved");
    assert_eq!(folder.bytes("confirmed.json"), FIRST.as_bytes());
    folder.files(&[&active(A), "confirmed.json"]);
}

#[test]
fn a_directory_cannot_be_replaced_by_an_export() {
    let folder = Folder::new();
    folder.write(&active(A), FIRST);
    folder.write("chosen.json/keep", b"directory content");
    let app = App::open(&folder);
    refuse(app.choose(A, Some(folder.path("chosen.json"))), "bad-place");
    assert_eq!(folder.bytes("chosen.json/keep"), b"directory content");
    folder.files(&[&active(A), "chosen.json/keep"]);
}

#[cfg(unix)]
#[test]
fn an_export_does_not_replace_or_follow_a_destination_link() {
    let folder = Folder::new();
    folder.write(&active(A), FIRST);
    folder.write("target.json", b"previous file");
    std::os::unix::fs::symlink(folder.path("target.json"), folder.path("chosen.json")).unwrap();
    let app = App::open(&folder);
    refuse(app.choose(A, Some(folder.path("chosen.json"))), "bad-place");
    assert_eq!(
        fs::read_link(folder.path("chosen.json")).unwrap(),
        folder.path("target.json")
    );
    assert_eq!(folder.bytes("target.json"), b"previous file");
    folder.files(&[&active(A), "target.json", "chosen.json"]);
}

#[test]
fn choosing_another_companions_own_file_does_not_destroy_it() {
    let folder = Folder::new();
    folder.write(&active(A), FIRST);
    folder.write(&active(B), SECOND);
    let app = App::open(&folder);
    refuse(app.choose(A, Some(folder.path(&active(B)))), "write-failed");
    assert_eq!(folder.bytes(&active(B)), SECOND.as_bytes());
    assert_eq!(folder.made().now(B).text.as_deref(), Some(SECOND));
    folder.files(&[&active(A), &active(B)]);
}

#[test]
fn an_export_into_the_apps_own_folders_is_refused() {
    let folder = Folder::new();
    folder.write(&active(A), FIRST);
    folder.write(&active(B), SECOND);
    folder.write(&deleted(C), SECOND);
    folder.write(&draft_path(A, false), DRAFT);
    fs::create_dir(folder.path("config/made too")).unwrap();
    let app = App::open(&folder);
    folder.write("config/settings.json", b"{}");
    let own = [
        active(A),
        active(B),
        deleted(C),
        draft_path(A, false),
        "config/made/new.json".to_owned(),
        "config/made/drafts/new.json".to_owned(),
        "config/made/drafts/../new.json".to_owned(),
        "config/settings.json".to_owned(),
        "config/copy.json".to_owned(),
        "config/made too/copy.json".to_owned(),
        "config/not there/copy.json".to_owned(),
        "beside/../config/copy.json".to_owned(),
    ];
    fs::create_dir(folder.path("beside")).unwrap();
    fs::create_dir(folder.path("config too")).unwrap();
    let unchanged = [
        active(A),
        active(B),
        deleted(C),
        draft_path(A, false),
        "config/settings.json".to_owned(),
    ];
    let unchanged = unchanged.each_ref().map(String::as_str);
    for name in &own {
        refuse(app.choose(A, Some(folder.path(name))), "write-failed");
        folder.files(&unchanged);
    }
    assert_eq!(folder.bytes(&active(A)), FIRST.as_bytes());
    assert_eq!(folder.bytes(&active(B)), SECOND.as_bytes());
    assert_eq!(folder.bytes(&deleted(C)), SECOND.as_bytes());
    assert_eq!(folder.bytes(&draft_path(A, false)), DRAFT.as_bytes());
    assert_eq!(folder.bytes("config/settings.json"), b"{}");
    // Beside it, in a folder whose name only begins like its own, and out of it again.
    for name in [
        "copy.json",
        "config too/copy.json",
        "config/../beside/copy.json",
    ] {
        outcome(app.choose(A, Some(folder.path(name))), "saved");
        assert_eq!(folder.bytes(name), FIRST.as_bytes());
    }
}

#[cfg(unix)]
#[test]
fn an_export_through_a_link_into_the_apps_own_folders_is_refused() {
    use std::os::unix::fs::symlink;
    let folder = Folder::new();
    folder.write(&active(A), FIRST);
    folder.write(&active(B), SECOND);
    let app = App::open(&folder);
    symlink(folder.path("config/made"), folder.path("to made")).unwrap();
    symlink(folder.path("config"), folder.path("to config")).unwrap();
    // The drafts can be somewhere else, too.
    fs::create_dir(folder.path("elsewhere")).unwrap();
    folder.write(&format!("elsewhere/{A}.json"), DRAFT);
    symlink(folder.path("elsewhere"), folder.path("config/made/drafts")).unwrap();
    for place in [
        format!("to made/{B}.json"),
        format!("to config/made/{B}.json"),
        "to made/new.json".to_owned(),
        format!("to made/drafts/{A}.json"),
        format!("elsewhere/{A}.json"),
    ] {
        refuse(app.choose(A, Some(folder.path(&place))), "write-failed");
    }
    assert_eq!(folder.bytes(&active(A)), FIRST.as_bytes());
    assert_eq!(folder.bytes(&active(B)), SECOND.as_bytes());
    assert_eq!(
        folder.bytes(&format!("elsewhere/{A}.json")),
        DRAFT.as_bytes()
    );
    assert!(!folder.path("config/made/new.json").exists());
}

#[cfg(unix)]
#[test]
fn a_link_in_the_apps_own_folder_is_no_way_out_and_none_into_it() {
    use std::os::unix::fs::symlink;
    let folder = Folder::new();
    folder.write(&active(A), FIRST);
    for name in ["theirs", "gone", "drafts gone"] {
        fs::create_dir(folder.path(name)).unwrap();
    }
    fs::create_dir(folder.path("config/made/drafts")).unwrap();
    for (link, to) in [
        ("config/out", "theirs"),
        ("config/made/deleted", "gone"),
        ("config/made/drafts/deleted", "drafts gone"),
        ("to config", "config"),
    ] {
        symlink(folder.path(to), folder.path(link)).unwrap();
    }
    let app = App::open(&folder);
    for place in [
        // As it is written it is in there, though it leads out.
        "config/out/copy.json",
        "to config/out/copy.json",
        // And where its deleted ones really lie.
        "gone/copy.json",
        "drafts gone/copy.json",
        "to config/copy.json",
    ] {
        refuse(app.choose(A, Some(folder.path(place))), "write-failed");
    }
    outcome(
        app.choose(A, Some(folder.path("theirs/copy.json"))),
        "saved",
    );
    // (On macOS a disk usually takes other letters for the same.)
    if folder.path("CONFIG").exists() {
        refuse(
            app.choose(A, Some(folder.path("CONFIG/out/copy.json"))),
            "write-failed",
        );
    }
}

#[test]
fn a_destination_whose_parent_vanishes_leaves_the_previous_file_whole() {
    let folder = Folder::new();
    folder.write(&active(A), FIRST);
    folder.write("out/chosen.json", b"previous file");
    let app = App::open(&folder);
    let answer = block_on(save_with_picker(&app.saves, &app.parts(), A, |_| {
        let place = folder.path("out/chosen.json");
        fs::rename(folder.path("out"), folder.path("moved")).unwrap();
        future::ready(Some(place))
    }));
    refuse(answer, "place-gone");
    assert_eq!(folder.bytes("moved/chosen.json"), b"previous file");
    folder.files(&[&active(A), "moved/chosen.json"]);
}

#[cfg(unix)]
#[test]
fn a_read_only_destination_directory_leaves_an_existing_file_whole() {
    let folder = Folder::new();
    folder.write(&active(A), FIRST);
    folder.write("out/chosen.json", b"previous file");
    let app = App::open(&folder);
    let _rights = Mode::set(folder.path("out"), 0o500);
    refuse(
        app.choose(A, Some(folder.path("out/chosen.json"))),
        "no-rights",
    );
    assert_eq!(folder.bytes("out/chosen.json"), b"previous file");
    folder.files(&[&active(A), "out/chosen.json"]);
}

#[test]
fn names_offered_by_the_picker_match_the_shared_cases() {
    let cases: Vec<Value> =
        serde_json::from_str(include_str!("../../../tools/file-names.json")).unwrap();
    let folder = Folder::new();
    let app = App::open(&folder);
    for case in cases {
        let kind = case["kind"].as_str().unwrap();
        let name = &case["name"];
        let text = match kind {
            "companion" => json!({ "format": kind, "version": 1, "design": { "name": name } }),
            "companion-skin" => {
                json!({ "format": kind, "version": 1, "for": "bit", "skin": { "name": name } })
            }
            "companion-animation" => {
                json!({ "format": kind, "version": 1, "for": "bit", "play": { "name": name } })
            }
            "companion-block" => {
                json!({ "format": kind, "version": 1, "for": "everyone", "block": { "name": name } })
            }
            "companion-color" => {
                json!({ "format": kind, "version": 1, "for": "everyone", "color": { "name": name } })
            }
            "companion-hat" => {
                json!({ "format": kind, "version": 1, "for": "everyone", "hat": { "name": name } })
            }
            "companion-object" => {
                json!({ "format": kind, "version": 1, "for": "everyone", "object": { "name": name } })
            }
            "companion-scene" => {
                json!({ "format": kind, "version": 1, "for": "bit", "scene": { "name": name } })
            }
            _ => panic!("unknown kind {kind}"),
        };
        save(&app.made, A, &text.to_string());
        let mut proposed = None;
        outcome(
            block_on(save_with_picker(&app.saves, &app.parts(), A, |name| {
                proposed = Some(name);
                future::ready(None)
            })),
            "closed",
        );
        assert_eq!(proposed.as_deref(), case["file"].as_str(), "case {case}");
    }
    folder.files(&[&active(A)]);
}

#[test]
fn a_name_cut_to_a_reserved_windows_stem_is_prefixed() {
    let folder = Folder::new();
    let app = App::open(&folder);
    let name = format!("CON{}", "👩\u{200d}".repeat(50) + "👩");
    let text = json!({ "format": "companion", "version": 1, "design": { "name": name } });
    save(&app.made, A, &text.to_string());
    let mut proposed = None;
    outcome(
        block_on(save_with_picker(&app.saves, &app.parts(), A, |name| {
            proposed = Some(name);
            future::ready(None)
        })),
        "closed",
    );
    assert_eq!(proposed.as_deref(), Some("_CON.companion.json"));
}

#[test]
fn seeded_orders_preserve_the_model_across_restarts() {
    seeded_orders(false);
}

#[test]
fn restarted_stores_keep_every_complete_file() {
    interrupted_prefixes(true);
    seeded_orders(true);
}

fn seeded_orders(leave_crash_file: bool) {
    #[derive(Default)]
    struct ModelFile {
        live: Option<String>,
        deleted: Option<String>,
    }
    const SEED: u64 = 20_000_100;
    let mut interrupted = false;
    let mut state = SEED;
    eprintln!("kept order seed {SEED}");
    let folder = Folder::new();
    let mut app = App::open(&folder);
    let mut model: BTreeMap<_, ModelFile> = [A, B, C]
        .into_iter()
        .map(|id| (id, ModelFile::default()))
        .collect();
    let mut exported = None;
    for step in 0..60 {
        state = state
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1);
        let id = [A, B, C][((state >> 32) % 3) as usize];
        let order = (state >> 48) % 6;
        eprintln!("seed {SEED} step {step}, order {order}, id {id}");
        let file = model.get_mut(id).unwrap();
        match order {
            0 if file.deleted.is_none() => {
                let text = FIRST.replace("Étoile", &format!("Drawing {step}"));
                save(&app.made, id, &text);
                file.live = Some(text);
            }
            1 if file.live.is_some() => {
                remove(&app.made, id);
                file.deleted = file.live.take();
            }
            2 if file.deleted.is_some() => {
                let row = app
                    .made
                    .deleted()
                    .unwrap()
                    .all
                    .into_iter()
                    .find(|row| row.id == id)
                    .unwrap();
                let restored = app.made.restore(id, row.rev, |_| {}).unwrap();
                file.live = file.deleted.take();
                assert_eq!(restored.text, file.live);
            }
            3 if file.live.is_some() => {
                outcome(app.choose(id, Some(folder.path("copy.json"))), "saved");
                exported = file.live.clone();
            }
            4 => {
                let partial = b"partial";
                folder.write(CRASH_FILE, partial);
                drop(app);
                app = App::open(&folder);
                if leave_crash_file {
                    interrupted = true;
                } else {
                    folder.clear_injected_file(partial);
                }
            }
            _ => {}
        }

        let list = app.made.deleted().unwrap();
        assert!(!list.more);
        assert_eq!(
            list.all.len(),
            model.values().filter(|file| file.deleted.is_some()).count()
        );
        let mut files = Vec::new();
        for (&id, file) in &model {
            assert_eq!(app.made.now(id).text, file.live);
            assert_eq!(
                list.all
                    .iter()
                    .find(|row| row.id == id)
                    .map(|row| &row.text),
                file.deleted.as_ref()
            );
            let mut keeps = |name: String, text: &String| {
                assert_eq!(folder.bytes(&name), text.as_bytes());
                files.push(name);
            };
            if let Some(text) = &file.live {
                keeps(active(id), text);
            }
            if let Some(text) = &file.deleted {
                keeps(folder.gone(id), text);
            }
        }
        if let Some(text) = &exported {
            assert_eq!(folder.bytes("copy.json"), text.as_bytes());
            files.push("copy.json".to_owned());
        }
        if interrupted {
            assert_eq!(folder.bytes(CRASH_FILE), b"partial");
            files.push(CRASH_FILE.to_owned());
        }
        folder.files(&files.iter().map(String::as_str).collect::<Vec<_>>());
    }
}

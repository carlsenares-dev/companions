use crate::{
    cast,
    made::{Change, Entry, Gone, Kept, Made, Problem, Refused, Saved, Trouble},
};
use serde_json::{json, Value};
use std::{
    collections::BTreeMap,
    fs::{self, File, FileTimes},
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicUsize, Ordering},
        Arc,
    },
    time::{Duration, SystemTime},
};

const FIRST: &str = "my-a0123456789b";
const SECOND: &str = "my-b0123456789c";
const MISSING: &str = "my-c0123456789d";
const ORIGINAL: &str = r#"{ "format": "companion", "version": 1, "design": {"color":"blue"}, "source":{"notes":"first draft"} }"#;
const EDITED: &str = r#"{ "format": "companion", "version": 1, "design": {"color":"green"}, "source":{"notes":"second draft"} }"#;
const NEWER: &str =
    r#"{ "format": "companion", "version": 2, "design": {}, "source":{"notes":"keep me"} }"#;
const SIZE_LIMIT: usize = 256 * 1024;
const FILE_LIMIT: usize = 200;

struct Folder(PathBuf);

impl Folder {
    fn new() -> Self {
        static NEXT: AtomicUsize = AtomicUsize::new(0);
        let dir = std::env::temp_dir();
        loop {
            let number = NEXT.fetch_add(1, Ordering::Relaxed);
            let path = dir.join(format!(
                "companions-made-outside-{}-{number}",
                std::process::id()
            ));
            match fs::create_dir(&path) {
                Ok(()) => return Self(path),
                Err(err) if err.kind() == std::io::ErrorKind::AlreadyExists => {}
                Err(err) => panic!("could not make {}: {err}", path.display()),
            }
        }
    }

    fn path(&self, name: &str) -> PathBuf {
        self.0.join(name)
    }

    fn open(&self) -> Made {
        Made::open(&self.path("config"), Arc::new(|_| {}))
    }

    fn write(&self, name: &str, bytes: impl AsRef<[u8]>) {
        let path = self.path(name);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, bytes).unwrap();
    }

    fn snapshot(&self) -> BTreeMap<PathBuf, Item> {
        fn collect(root: &Path, dir: &Path, items: &mut BTreeMap<PathBuf, Item>) {
            for entry in fs::read_dir(dir).unwrap() {
                let entry = entry.unwrap();
                let path = entry.path();
                let kind = entry.file_type().unwrap();
                let item = if kind.is_symlink() {
                    Item::Link(fs::read_link(&path).unwrap())
                } else if kind.is_dir() {
                    collect(root, &path, items);
                    Item::Folder
                } else {
                    Item::Bytes(fs::read(&path).unwrap())
                };
                items.insert(path.strip_prefix(root).unwrap().to_owned(), item);
            }
        }

        let mut items = BTreeMap::new();
        collect(&self.0, &self.0, &mut items);
        items
    }
}

impl Drop for Folder {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[derive(Debug, PartialEq, Eq)]
enum Item {
    Folder,
    Link(PathBuf),
    Bytes(Vec<u8>),
}

fn active(id: &str) -> String {
    format!("config/made/{id}.json")
}

fn deleted(id: &str) -> String {
    format!("config/made/deleted/{id}.json")
}

/// The only file of `id` among the deleted that has a number.
fn gone(folder: &Folder, id: &str) -> String {
    let mut names: Vec<_> = fs::read_dir(folder.path("config/made/deleted"))
        .unwrap()
        .map(|entry| entry.unwrap().file_name().into_string().unwrap())
        .filter(|name| name.starts_with(&format!("{id}.")) && *name != format!("{id}.json"))
        .collect();
    assert_eq!(names.len(), 1, "{names:?}");
    format!("config/made/deleted/{}", names.remove(0))
}

fn numbered_id(number: usize) -> String {
    format!("my-{number:012}")
}

fn text_of_size(bytes: usize) -> String {
    const START: &str = r#"{"format":"companion","version":1,"design":{},"source":""#;
    const END: &str = "\"}";
    let padding = bytes - START.len() - END.len();
    let text = format!(
        "{START}{}{tail}{END}",
        "é".repeat(padding / 2),
        tail = "a".repeat(padding % 2)
    );
    assert_eq!(text.len(), bytes);
    text
}

/// Deletes, and brings back, on top of what is there.
fn delete(made: &Made, id: &str, tell: impl FnOnce(Change<'_>)) -> Result<Gone, Refused> {
    made.delete(id, made.now(id).rev, tell)
}

fn restore(made: &Made, id: &str, tell: impl FnOnce(Change<'_>)) -> Result<Kept, Refused> {
    made.restore(id, made.now(id).rev, tell)
}

/// Saves on top of what is there.
fn save(
    made: &Made,
    id: &str,
    text: &str,
    tell: impl FnOnce(Change<'_>),
) -> Result<Saved, Refused> {
    made.save(id, text, made.now(id).rev, tell)
}

fn no_change(change: Change<'_>) {
    panic!("a refused change was announced: {change:?}");
}

fn refused<T: std::fmt::Debug>(result: Result<T, Refused>, code: &str) {
    let error = result.unwrap_err();
    let answer = serde_json::to_value(error).unwrap();
    assert_eq!(answer["code"].as_str(), Some(code), "{answer}");
}

fn problem(id: &str, kind: Trouble, file: &str) -> Problem {
    Problem {
        id: id.into(),
        problem: kind,
        file: file.into(),
    }
}

fn assert_file(folder: &Folder, name: &str, expected: impl AsRef<[u8]>) {
    assert!(
        fs::read(folder.path(name)).unwrap() == expected.as_ref(),
        "bytes changed in {name}"
    );
}

fn assert_absent(folder: &Folder, name: &str) {
    let error = fs::symlink_metadata(folder.path(name)).unwrap_err();
    assert_eq!(error.kind(), std::io::ErrorKind::NotFound, "{name}");
}

fn assert_whole(made: &Made, id: &str, text: &str) {
    let entries = made.whole().files;
    assert_eq!(
        entries
            .iter()
            .find(|entry| entry.id == id)
            .map(|entry| entry.text.as_str()),
        Some(text)
    );
}

#[test]
fn an_invalid_id_cannot_touch_any_companion_or_neighboring_file() {
    let folder = Folder::new();
    folder.write(&active(FIRST), ORIGINAL);
    folder.write(&deleted(FIRST), EDITED);
    folder.write("config/neighbor.json", b"one folder up");
    folder.write("neighbor.json", b"two folders up");
    folder.write(&format!("config/made/inside/{FIRST}.json"), b"deeper file");
    let made = folder.open();
    let before = folder.snapshot();
    let absolute = folder.path("neighbor").to_str().unwrap().to_owned();
    let bad_ids = [
        "..",
        "../neighbor",
        r"..\neighbor",
        "inside/../neighbor",
        r"inside\..\neighbor",
        "inside/my-a0123456789b",
        r"inside\my-a0123456789b",
        &absolute,
        "my-a0123456789b\0ignored",
        "my-a0123456789b.",
        "my-a0123456789b ",
        " my-a0123456789b",
        "my-a01234 6789b",
        "MY-a0123456789b",
        "my-A0123456789b",
        "my-а0123456789b",
        "my-a０123456789b",
        "CON",
        "prn",
        "AUX",
        "NUL",
        "COM1",
        "LPT9",
        "my-a0123456789b:notes",
        "",
        "my-",
        "my-a0123456789",
        "my-a0123456789bc",
    ];

    for id in bad_ids {
        refused(save(&made, id, ORIGINAL, no_change), "bad-id");
        assert_eq!(folder.snapshot(), before, "save touched files for {id:?}");
        refused(delete(&made, id, no_change), "bad-id");
        assert_eq!(folder.snapshot(), before, "delete touched files for {id:?}");
        refused(restore(&made, id, no_change), "bad-id");
        assert_eq!(
            folder.snapshot(),
            before,
            "restore touched files for {id:?}"
        );
        assert_whole(&made, FIRST, ORIGINAL);
    }
}

#[test]
fn invalid_companion_text_leaves_the_previous_draft_readable() {
    let folder = Folder::new();
    let made = folder.open();
    save(&made, FIRST, ORIGINAL, |_| {}).unwrap();
    let before = folder.snapshot();
    let bad_texts = [
        "[",
        "[]",
        "null",
        r#"{"version":1,"design":{}}"#,
        r#"{"format":"companion","design":{}}"#,
        r#"{"format":"companion","version":"1","design":{}}"#,
        r#"{"format":"companion","version":0,"design":{}}"#,
        r#"{"format":"companion","version":1.5,"design":{}}"#,
    ];

    for text in bad_texts {
        refused(save(&made, FIRST, text, no_change), "not-a-companion");
        assert_eq!(folder.snapshot(), before, "files changed for {text}");
        assert_whole(&made, FIRST, ORIGINAL);
        assert_whole(&folder.open(), FIRST, ORIGINAL);
    }
}

#[test]
fn duplicate_required_keys_cannot_replace_the_previous_draft() {
    let folder = Folder::new();
    let made = folder.open();
    save(&made, FIRST, ORIGINAL, |_| {}).unwrap();
    let before = folder.snapshot();
    for text in [
        r#"{"format":"companion","format":"companion","version":1,"design":{}}"#,
        r#"{"format":"companion","version":1,"version":1,"design":{}}"#,
        r#"{"format":"companion","version":1,"design":{},"design":{}}"#,
    ] {
        refused(save(&made, FIRST, text, no_change), "not-a-companion");
        assert_eq!(folder.snapshot(), before, "files changed for {text}");
        assert_whole(&folder.open(), FIRST, ORIGINAL);
    }
}

#[test]
fn deep_nesting_answers_without_leaving_a_partial_draft() {
    let folder = Folder::new();
    let made = folder.open();
    save(&made, FIRST, ORIGINAL, |_| {}).unwrap();
    let before = folder.snapshot();
    let text = format!(
        r#"{{"format":"companion","version":1,"design":{{"nested":{}0{}}}}}"#,
        "[".repeat(4096),
        "]".repeat(4096),
    );

    let mut announced = false;
    match save(&made, FIRST, &text, |_| announced = true) {
        Ok(_) => {
            assert!(announced);
            let mut expected = before;
            expected.insert(active(FIRST).into(), Item::Bytes(text.as_bytes().to_vec()));
            assert_eq!(folder.snapshot(), expected);
            assert_whole(&folder.open(), FIRST, &text);
        }
        Err(error) => {
            refused::<Saved>(Err(error), "not-a-companion");
            assert!(!announced);
            assert_eq!(folder.snapshot(), before);
            assert_whole(&folder.open(), FIRST, ORIGINAL);
        }
    }
}

#[test]
fn text_from_a_newer_version_cannot_replace_a_readable_draft() {
    let folder = Folder::new();
    let made = folder.open();
    save(&made, FIRST, ORIGINAL, |_| {}).unwrap();
    let before = folder.snapshot();

    refused(save(&made, FIRST, NEWER, no_change), "newer");

    assert_eq!(folder.snapshot(), before);
    assert_whole(&made, FIRST, ORIGINAL);
    assert_whole(&folder.open(), FIRST, ORIGINAL);
}

#[test]
fn files_the_app_cannot_understand_cannot_be_replaced_or_deleted() {
    let oversized = text_of_size(SIZE_LIMIT + 1);
    let folder = Folder::new();
    folder.write(&active(FIRST), NEWER);
    folder.write(&active(SECOND), &oversized);
    let made = folder.open();
    let before = folder.snapshot();

    for id in [FIRST, SECOND] {
        refused(save(&made, id, ORIGINAL, no_change), "newer");
        refused(delete(&made, id, no_change), "newer");
        assert_eq!(folder.snapshot(), before);
    }

    assert!(made.whole().files.is_empty());
    let mut reports = made.problems();
    reports.sort_by(|left, right| left.id.cmp(&right.id));
    assert_eq!(
        reports,
        [
            problem(FIRST, Trouble::Newer, &format!("{FIRST}.json")),
            problem(SECOND, Trouble::TooBig, &format!("{SECOND}.json")),
        ],
    );
}

#[test]
fn saving_over_a_newly_damaged_file_keeps_its_bytes_for_recovery() {
    let folder = Folder::new();
    let made = folder.open();
    save(&made, FIRST, ORIGINAL, |_| {}).unwrap();
    let damaged = b"{\"format\":\"companion\",\"version\":1,\"design\":";
    folder.write(&active(FIRST), damaged);

    save(&made, FIRST, EDITED, |_| {}).unwrap();

    assert_file(
        &folder,
        &format!("config/made/{FIRST}.damaged.json"),
        damaged,
    );
    assert_file(&folder, &active(FIRST), EDITED);
    assert_whole(&made, FIRST, EDITED);
    assert_whole(&folder.open(), FIRST, EDITED);
}

#[test]
fn a_draft_at_the_byte_limit_survives_and_one_more_byte_cannot_replace_it() {
    let folder = Folder::new();
    let made = folder.open();
    let fits = text_of_size(SIZE_LIMIT);
    let too_large = text_of_size(SIZE_LIMIT + 1);
    save(&made, FIRST, &fits, |_| {}).unwrap();
    assert_file(&folder, &active(FIRST), &fits);
    assert_whole(&folder.open(), FIRST, &fits);
    let before = folder.snapshot();

    refused(save(&made, FIRST, &too_large, no_change), "too-big");

    assert_eq!(folder.snapshot(), before);
    assert_whole(&made, FIRST, &fits);
    assert_whole(&folder.open(), FIRST, &fits);
}

#[test]
fn a_full_folder_keeps_every_draft_and_still_allows_edits() {
    let folder = Folder::new();
    let newer = numbered_id(0);
    folder.write(&active(&newer), NEWER);
    folder.write(&deleted(MISSING), ORIGINAL);
    folder.write("config/made/notes.json", b"notes");
    folder.write(&format!("config/made/{MISSING}.damaged.json"), b"damaged");
    let made = folder.open();
    for number in 1..FILE_LIMIT {
        save(&made, &numbered_id(number), ORIGINAL, |_| {}).unwrap();
    }
    let before = folder.snapshot();

    refused(
        save(&made, &numbered_id(FILE_LIMIT), EDITED, no_change),
        "too-many",
    );
    assert_eq!(folder.snapshot(), before);

    let edited_id = numbered_id(FILE_LIMIT - 1);
    save(&made, &edited_id, EDITED, |_| {}).unwrap();
    let mut expected = before;
    expected.insert(
        active(&edited_id).into(),
        Item::Bytes(EDITED.as_bytes().to_vec()),
    );
    assert_eq!(folder.snapshot(), expected);
    let reopened = folder.open();
    assert_eq!(reopened.whole().files.len(), FILE_LIMIT - 1);
    assert_whole(&reopened, &edited_id, EDITED);
}

#[test]
fn a_blocked_save_leaves_the_last_draft_readable() {
    let folder = Folder::new();
    let made = folder.open();
    save(&made, FIRST, ORIGINAL, |_| {}).unwrap();
    fs::create_dir(folder.path("config/made/saving.tmp")).unwrap();
    folder.write("config/made/saving.tmp/keep", b"cannot use this for a save");
    let before = folder.snapshot();

    refused(save(&made, FIRST, EDITED, no_change), "write-failed");

    assert_eq!(folder.snapshot(), before);
    assert_whole(&made, FIRST, ORIGINAL);
    assert_whole(&folder.open(), FIRST, ORIGINAL);
}

#[test]
fn startup_keeps_foreign_files_and_saves_the_bytes_of_broken_drafts() {
    let folder = Folder::new();
    folder.write(&active(FIRST), ORIGINAL);
    folder.write("config/made/notes.json", EDITED);
    folder.write("config/made/MY-x0123456789b.json", EDITED);
    folder.write(&format!("config/made/{FIRST}.json.bak"), b"backup");
    folder.write(&format!("config/made/{MISSING}.json/nested.json"), EDITED);
    folder.write("config/made/saving.tmp", b"{\"format\":\"comp");
    let broken: [(&str, &[u8]); 3] = [
        ("my-d0123456789e", b""),
        (
            "my-e0123456789f",
            b"{\"format\":\"companion\",\"version\":1,",
        ),
        (
            "my-f0123456789a",
            b"{\"format\":\"companion\",\"version\":1,\"design\":{\"note\":\"\xc3",
        ),
    ];
    for (id, bytes) in broken {
        folder.write(&active(id), bytes);
    }
    let mut expected = folder.snapshot();
    // Half of a save goes.
    expected.remove(Path::new("config/made/saving.tmp")).unwrap();
    // The folder with a companion's name is reported and left alone.
    let mut expected_problems = vec![problem(
        MISSING,
        Trouble::Unreadable,
        &format!("{MISSING}.json"),
    )];
    for (id, _) in broken {
        let bytes = expected.remove(Path::new(&active(id))).unwrap();
        let name = format!("{id}.damaged.json");
        expected.insert(format!("config/made/{name}").into(), bytes);
        expected_problems.push(problem(id, Trouble::Damaged, &name));
    }

    let made = folder.open();

    assert_eq!(
        made.whole().files,
        [Entry {
            id: FIRST.into(),
            rev: 1,
            text: ORIGINAL.into()
        }],
    );
    let shown = made.shown().files;
    assert_eq!(shown.len(), 1);
    assert_eq!(shown[0].id, FIRST);
    assert_eq!(
        serde_json::from_str::<Value>(&shown[0].text).unwrap(),
        json!({"format": "companion", "version": 1, "design": {"color": "blue"}}),
    );
    let mut reports = made.problems();
    reports.sort_by(|left, right| left.id.cmp(&right.id));
    assert_eq!(reports, expected_problems);
    assert_eq!(folder.snapshot(), expected);
}

#[cfg(unix)]
fn link_file(target: &Path, link: &Path) -> bool {
    std::os::unix::fs::symlink(target, link).unwrap();
    true
}

#[cfg(windows)]
fn link_file(target: &Path, link: &Path) -> bool {
    match std::os::windows::fs::symlink_file(target, link) {
        Ok(()) => true,
        Err(error) if error.raw_os_error() == Some(1314) => false,
        Err(error) => panic!("could not make a link: {error}"),
    }
}

#[cfg(any(unix, windows))]
#[test]
fn a_link_to_a_file_is_read_like_a_file_and_a_link_to_nothing_is_left_alone() {
    let folder = Folder::new();
    folder.write(&active(FIRST), ORIGINAL);
    folder.write("neighbor.json", EDITED);
    let absolute_target = folder.path("neighbor.json");
    if !link_file(&absolute_target, &folder.path(&active(SECOND))) {
        eprintln!(
            "file links require Windows Developer Mode or the create symbolic links privilege"
        );
        return;
    }
    assert!(link_file(
        &folder.path("absent.json"),
        &folder.path(&active(MISSING))
    ));
    let before = folder.snapshot();

    let made = folder.open();

    assert_eq!(made.ids(), [FIRST.to_owned(), SECOND.to_owned()]);
    assert_whole(&made, FIRST, ORIGINAL);
    assert_whole(&made, SECOND, EDITED);
    assert_eq!(
        made.problems(),
        [problem(
            MISSING,
            Trouble::Unreadable,
            &format!("{MISSING}.json")
        )]
    );
    assert_eq!(folder.snapshot(), before);

    refused(save(&made, MISSING, ORIGINAL, no_change), "write-failed");
    refused(delete(&made, MISSING, no_change), "write-failed");
    assert_eq!(folder.snapshot(), before);
}

#[cfg(any(unix, windows))]
#[test]
fn a_link_in_the_place_of_the_temporary_file_is_never_written_through() {
    let folder = Folder::new();
    folder.write("neighbor.json", EDITED);
    folder.write(&active(FIRST), ORIGINAL);
    let link = folder.path("config/made/saving.tmp");
    let neighbor = folder.path("neighbor.json");
    let made = folder.open();
    // To a file that is there, and to one that isn't.
    for (target, text) in [(neighbor, ORIGINAL), (folder.path("absent.json"), EDITED)] {
        if !link_file(&target, &link) {
            eprintln!(
                "file links require Windows Developer Mode or the create symbolic links privilege"
            );
            return;
        }
        save(&made, FIRST, text, |_| {}).unwrap();
        assert_file(&folder, &active(FIRST), text);
        assert!(fs::symlink_metadata(folder.path(&active(FIRST)))
            .unwrap()
            .is_file());
        assert_file(&folder, "neighbor.json", EDITED);
        assert_absent(&folder, "absent.json");
        assert_absent(&folder, "config/made/saving.tmp");
    }
}

#[test]
fn startup_reports_a_draft_over_the_count_limit_and_keeps_it_on_disk() {
    let folder = Folder::new();
    for number in 0..=FILE_LIMIT {
        folder.write(&active(&numbered_id(number)), ORIGINAL);
    }
    let before = folder.snapshot();

    let made = folder.open();

    let loaded = made.ids();
    assert_eq!(loaded.len(), FILE_LIMIT);
    let reports = made.problems();
    assert_eq!(reports.len(), 1);
    let skipped = &reports[0].id;
    assert_eq!(
        reports[0],
        problem(skipped, Trouble::TooMany, &format!("{skipped}.json")),
    );
    for number in 0..=FILE_LIMIT {
        let id = numbered_id(number);
        assert!(loaded.contains(&id) || skipped == &id, "lost {id}");
    }
    assert_eq!(folder.snapshot(), before);
}

#[test]
fn a_second_damaged_draft_does_not_overwrite_the_first_recovery_copy() {
    let folder = Folder::new();
    let first = b"{\"format\":";
    let second = b"{\"format\":\"companion\",\"version\":";
    let first_name = format!("{FIRST}.damaged.json");
    let second_name = format!("{FIRST}.damaged-2.json");
    folder.write(&active(FIRST), first);
    let reports = folder.open().problems();
    assert_eq!(reports, [problem(FIRST, Trouble::Damaged, &first_name)]);
    assert_file(&folder, &format!("config/made/{first_name}"), first);

    folder.write(&active(FIRST), second);
    let made = folder.open();

    assert_eq!(
        made.problems(),
        [problem(FIRST, Trouble::Damaged, &second_name)]
    );
    assert!(made.whole().files.is_empty());
    assert_absent(&folder, &active(FIRST));
    assert_file(&folder, &format!("config/made/{first_name}"), first);
    assert_file(&folder, &format!("config/made/{second_name}"), second);
}

#[test]
fn deleting_and_restoring_a_draft_keeps_every_byte_until_it_is_deleted_again() {
    let folder = Folder::new();
    let made = folder.open();
    save(&made, FIRST, ORIGINAL, |_| {}).unwrap();

    delete(&made, FIRST, |change| {
        assert_eq!(change, Change::Removed { id: FIRST, rev: 2 })
    })
    .unwrap();
    assert_absent(&folder, &active(FIRST));
    assert_file(&folder, &gone(&folder, FIRST), ORIGINAL);
    assert!(!made.has(FIRST));

    restore(&made, FIRST, |change| match change {
        Change::Saved {
            id, text, shown, ..
        } => {
            assert_eq!(id, FIRST);
            assert_eq!(text, ORIGINAL);
            assert!(shown.is_some());
            assert_file(&folder, &active(FIRST), ORIGINAL);
        }
        other => panic!("expected the restored draft, got {other:?}"),
    })
    .unwrap();
    assert_eq!(
        fs::read_dir(folder.path("config/made/deleted"))
            .unwrap()
            .count(),
        0
    );
    assert_whole(&folder.open(), FIRST, ORIGINAL);

    delete(&made, FIRST, |_| {}).unwrap();
    assert_absent(&folder, &active(FIRST));
    assert_file(&folder, &gone(&folder, FIRST), ORIGINAL);
    assert!(!made.has(FIRST));
}

#[test]
fn missing_deletes_and_restores_leave_existing_drafts_alone() {
    let folder = Folder::new();
    let made = folder.open();
    save(&made, FIRST, ORIGINAL, |_| {}).unwrap();
    let before = folder.snapshot();

    refused(restore(&made, FIRST, no_change), "not-found");
    assert_eq!(folder.snapshot(), before);
    refused(restore(&made, MISSING, no_change), "not-found");
    assert_eq!(folder.snapshot(), before);
    refused(delete(&made, MISSING, no_change), "not-found");
    assert_eq!(folder.snapshot(), before);
    assert_whole(&folder.open(), FIRST, ORIGINAL);
}

#[test]
fn reusing_a_deleted_id_keeps_both_drafts_also_when_the_new_one_is_deleted() {
    let folder = Folder::new();
    let made = folder.open();
    save(&made, FIRST, ORIGINAL, |_| {}).unwrap();
    delete(&made, FIRST, |_| {}).unwrap();

    save(&made, FIRST, EDITED, |_| {}).unwrap();

    assert_whole(&made, FIRST, EDITED);
    assert_file(&folder, &active(FIRST), EDITED);
    let first = gone(&folder, FIRST);
    assert_file(&folder, &first, ORIGINAL);
    let before = folder.snapshot();
    assert!(restore(&made, FIRST, no_change).is_err());
    assert_eq!(folder.snapshot(), before);

    delete(&made, FIRST, |_| {}).unwrap();
    assert_absent(&folder, &active(FIRST));
    assert_file(&folder, &first, ORIGINAL);
    let texts = |made: &Made| {
        let rows = made.deleted().unwrap().all.into_iter();
        rows.map(|row| row.text).collect::<Vec<_>>()
    };
    assert_eq!(texts(&made), [EDITED, ORIGINAL]);
    restore(&made, FIRST, |_| {}).unwrap();
    assert_file(&folder, &gone(&folder, FIRST), ORIGINAL);
    assert_whole(&folder.open(), FIRST, EDITED);
}

fn set_age(folder: &Folder, name: &str, days: u64) {
    let modified = SystemTime::now() - Duration::from_secs(days * 24 * 60 * 60);
    File::options()
        .write(true)
        .open(folder.path(name))
        .unwrap()
        .set_times(FileTimes::new().set_modified(modified))
        .unwrap();
}

#[test]
fn startup_keeps_recently_deleted_drafts_even_when_the_draft_itself_is_old() {
    let folder = Folder::new();
    folder.write(&deleted(FIRST), ORIGINAL);
    folder.write(&deleted(SECOND), EDITED);
    folder.write(&active(MISSING), ORIGINAL);
    set_age(&folder, &active(MISSING), 45);
    set_age(&folder, &deleted(FIRST), 31);
    set_age(&folder, &deleted(SECOND), 22);
    // The first start only notes what is too old, and one a week later removes it.
    folder.open();
    assert_file(&folder, &deleted(FIRST), ORIGINAL);
    let in_a_week = || SystemTime::now() + Duration::from_secs(7 * 24 * 60 * 60);
    let made = Made::open_by(
        &folder.path("config"),
        Arc::new(|_| {}),
        Arc::new(in_a_week),
    );

    assert_absent(&folder, &deleted(FIRST));
    assert_file(&folder, &deleted(SECOND), EDITED);
    delete(&made, MISSING, |_| {}).unwrap();

    let reopened = folder.open();
    assert!(reopened.whole().files.is_empty());
    assert_file(&folder, &gone(&folder, MISSING), ORIGINAL);
    assert_file(&folder, &deleted(SECOND), EDITED);
    assert_absent(&folder, &deleted(FIRST));
}

#[derive(Debug, PartialEq)]
enum Notice {
    Saved(String, String, Option<Value>),
    Removed(String),
}

#[test]
fn pages_hear_about_each_complete_draft_in_the_order_it_reached_disk() {
    let folder = Folder::new();
    let made = folder.open();
    let mut notices = Vec::new();
    let notes_edit = ORIGINAL.replace("first draft", "edited notes");
    let mut hear = |change: Change<'_>| match change {
        Change::Saved {
            id, text, shown, ..
        } => {
            assert_file(&folder, &active(id), text);
            let shown = shown.map(|text| serde_json::from_str(text).unwrap());
            notices.push(Notice::Saved(id.into(), text.into(), shown));
        }
        Change::Removed { id, .. } => {
            assert_absent(&folder, &active(id));
            assert_file(&folder, &gone(&folder, id), &notes_edit);
            notices.push(Notice::Removed(id.into()));
        }
    };

    save(&made, FIRST, ORIGINAL, &mut hear).unwrap();
    save(&made, FIRST, &notes_edit, &mut hear).unwrap();
    delete(&made, FIRST, &mut hear).unwrap();
    save(&made, FIRST, EDITED, &mut hear).unwrap();

    assert_eq!(
        notices,
        [
            Notice::Saved(
                FIRST.into(),
                ORIGINAL.into(),
                Some(json!({
                    "format": "companion", "version": 1, "design": {"color": "blue"},
                }))
            ),
            Notice::Saved(FIRST.into(), notes_edit.clone(), None),
            Notice::Removed(FIRST.into()),
            Notice::Saved(
                FIRST.into(),
                EDITED.into(),
                Some(json!({
                    "format": "companion", "version": 1, "design": {"color": "green"},
                }))
            ),
        ],
    );
    assert_file(&folder, &active(FIRST), EDITED);
    assert_file(&folder, &gone(&folder, FIRST), &notes_edit);
    assert_whole(&folder.open(), FIRST, EDITED);
}

/// Who can be on screen: Bit and the made ones.
fn known(made: &Made) -> Vec<String> {
    let made_ones = made.ids().into_iter().filter(|id| made.is_companion(id));
    std::iter::once("bit".to_owned()).chain(made_ones).collect()
}

fn on_screen_at_start(saved: &str, known: &[String]) -> Vec<String> {
    cast::restore(Some(saved), |id| known.iter().any(|one| one == id))
}

fn saved_list(folder: &Folder) -> String {
    fs::read_to_string(folder.path("cast.json")).unwrap()
}

fn assert_list(text: &str, expected: Value) {
    assert_eq!(serde_json::from_str::<Value>(text).unwrap(), expected);
}

#[test]
fn a_missing_companion_keeps_its_place_when_the_screen_changes() {
    let folder = Folder::new();
    folder.write(&active(FIRST), ORIGINAL);
    folder.write("cast.json", json!(["bit", MISSING, FIRST]).to_string());
    let made = folder.open();
    let before = saved_list(&folder);
    let mut on_screen = on_screen_at_start(&before, &known(&made));
    assert_eq!(on_screen, ["bit", FIRST]);
    assert_eq!(saved_list(&folder), before);

    save(&made, SECOND, EDITED, |_| {}).unwrap();
    on_screen.push(SECOND.into());
    let known_now = known(&made);
    let after = cast::saved_after(Some(&before), &on_screen, None, |id| {
        known_now.iter().any(|known_id| known_id == id)
    });
    folder.write("cast.json", after);

    let saved = saved_list(&folder);
    assert_list(&saved, json!(["bit", MISSING, FIRST, SECOND]));
    assert_eq!(
        on_screen_at_start(&saved, &known_now),
        ["bit", FIRST, SECOND]
    );

    save(&made, MISSING, ORIGINAL, |_| {}).unwrap();
    assert_eq!(
        on_screen_at_start(&saved, &known(&folder.open())),
        ["bit", MISSING, FIRST, SECOND],
    );
}

#[test]
fn an_undone_delete_returns_a_companion_to_its_saved_place_on_screen() {
    let folder = Folder::new();
    folder.write(&active(FIRST), ORIGINAL);
    folder.write(&active(SECOND), EDITED);
    folder.write(
        "cast.json",
        json!(["bit", MISSING, FIRST, SECOND]).to_string(),
    );
    let made = folder.open();
    let before = saved_list(&folder);
    let place = cast::place(Some(&before), FIRST).unwrap();
    assert_eq!(place, 2);
    let mut on_screen = on_screen_at_start(&before, &known(&made));
    assert_eq!(on_screen, ["bit", FIRST, SECOND]);

    delete(&made, FIRST, |_| {}).unwrap();
    on_screen.retain(|id| id != FIRST);
    let known_now = known(&made);
    let without = cast::saved_after(Some(&before), &on_screen, Some(FIRST), |id| {
        known_now.iter().any(|known_id| known_id == id)
    });
    folder.write("cast.json", without);
    let saved_without = saved_list(&folder);
    assert_list(&saved_without, json!(["bit", MISSING, SECOND]));
    assert_eq!(
        on_screen_at_start(&saved_without, &known_now),
        ["bit", SECOND]
    );

    restore(&made, FIRST, |_| {}).unwrap();
    folder.write(
        "cast.json",
        cast::saved_with(Some(&saved_without), FIRST, place),
    );
    let saved_with = saved_list(&folder);
    assert_list(&saved_with, json!(["bit", MISSING, FIRST, SECOND]));
    assert_eq!(
        on_screen_at_start(&saved_with, &known(&made)),
        ["bit", FIRST, SECOND],
    );
    assert_file(&folder, &active(FIRST), ORIGINAL);
}

#[test]
fn an_emptied_screen_stays_empty_without_forgetting_a_missing_companion() {
    let folder = Folder::new();
    folder.write("cast.json", json!([MISSING]).to_string());
    let made = folder.open();
    let before = saved_list(&folder);
    let known_now = known(&made);
    assert_eq!(on_screen_at_start(&before, &known_now), ["bit"]);

    let after = cast::saved_after(Some(&before), &[], Some("bit"), |id| {
        known_now.iter().any(|known_id| known_id == id)
    });
    folder.write("cast.json", after);

    let saved = saved_list(&folder);
    assert_list(&saved, json!([MISSING, null]));
    assert!(on_screen_at_start(&saved, &known(&folder.open())).is_empty());
}

#[test]
fn one_revision_order_covers_saves_deletes_and_restores_of_different_companions() {
    let folder = Folder::new();
    let made = folder.open();
    let before = made.whole().rev;
    let mut heard = Vec::new();
    let mut tell = |change: Change<'_>| match change {
        Change::Saved { id, rev, .. } => heard.push((id.to_owned(), rev, false)),
        Change::Removed { id, rev } => heard.push((id.to_owned(), rev, true)),
    };

    let first = made.save(FIRST, ORIGINAL, 0, &mut tell).unwrap();
    let second = made.save(SECOND, EDITED, 0, &mut tell).unwrap();
    delete(&made, FIRST, &mut tell).unwrap();
    let removed = made.now(FIRST);
    let reserved = made.next_rev();
    restore(&made, FIRST, &mut tell).unwrap();
    let restored = made.now(FIRST);

    assert!(before < first.rev);
    assert!(first.rev < second.rev);
    assert!(second.rev < removed.rev);
    assert!(removed.rev < reserved);
    assert!(reserved < restored.rev);
    assert_eq!(made.whole().rev, restored.rev);
    assert_eq!(made.shown().rev, restored.rev);
    assert_eq!(
        heard,
        [
            (FIRST.to_owned(), first.rev, false),
            (SECOND.to_owned(), second.rev, false),
            (FIRST.to_owned(), removed.rev, true),
            (FIRST.to_owned(), restored.rev, false),
        ]
    );
    assert_whole(&made, FIRST, ORIGINAL);
    assert_whole(&made, SECOND, EDITED);
}

fn assert_changed<T: std::fmt::Debug>(answer: Result<T, Refused>, now: Value) {
    let error = serde_json::to_value(answer.unwrap_err()).unwrap();
    assert_eq!(error["code"], "changed");
    assert!(error["message"]
        .as_str()
        .is_some_and(|text| !text.trim().is_empty()));
    assert_eq!(error["now"], now);
}

#[test]
fn a_save_on_an_old_revision_keeps_every_byte_and_describes_the_winning_edit() {
    let folder = Folder::new();
    let made = folder.open();
    let first = made.save(FIRST, ORIGINAL, 0, |_| {}).unwrap();
    let winner = made.save(FIRST, EDITED, first.rev, |_| {}).unwrap();
    let before = folder.snapshot();
    let rev = made.whole().rev;

    assert_changed(
        made.save(FIRST, ORIGINAL, first.rev, no_change),
        json!({"id": FIRST, "rev": winner.rev, "text": EDITED}),
    );
    assert_eq!(folder.snapshot(), before);
    assert_eq!(made.whole().rev, rev);
    assert_whole(&folder.open(), FIRST, EDITED);
}

#[test]
fn neither_a_late_edit_nor_a_new_save_can_erase_a_tombstone() {
    let folder = Folder::new();
    let made = folder.open();
    let first = made.save(FIRST, ORIGINAL, 0, |_| {}).unwrap();
    delete(&made, FIRST, |_| {}).unwrap();
    let deleted_rev = made.now(FIRST).rev;
    let before = folder.snapshot();

    for on in [first.rev, 0] {
        assert_changed(
            made.save(FIRST, EDITED, on, no_change),
            json!({"id": FIRST, "rev": deleted_rev, "text": null}),
        );
        assert_eq!(folder.snapshot(), before);
        assert_eq!(made.whole().rev, deleted_rev);
        assert_absent(&folder, &active(FIRST));
    }

    restore(&made, FIRST, |_| {}).unwrap();
    assert_file(&folder, &active(FIRST), ORIGINAL);
    assert!(made.now(FIRST).rev > deleted_rev);
}

#[test]
fn undo_keeps_both_files_when_the_id_is_already_in_use() {
    let folder = Folder::new();
    folder.write(&active(FIRST), EDITED);
    folder.write(&deleted(FIRST), ORIGINAL);
    let made = folder.open();
    let rev = made.whole().rev;
    let before = folder.snapshot();

    assert!(restore(&made, FIRST, no_change).is_err());

    assert_eq!(folder.snapshot(), before);
    assert_eq!(made.whole().rev, rev);
    assert_whole(&made, FIRST, EDITED);
}

#[test]
fn a_newer_file_placed_on_disk_while_the_app_is_open_survives_save_delete_and_undo() {
    let folder = Folder::new();
    folder.write(&active(FIRST), ORIGINAL);
    folder.write(&deleted(FIRST), EDITED);
    let made = folder.open();
    let on = made.now(FIRST).rev;
    folder.write(&active(FIRST), NEWER);
    let before = folder.snapshot();

    refused(made.save(FIRST, EDITED, on, no_change), "newer");
    assert_eq!(folder.snapshot(), before);
    refused(delete(&made, FIRST, no_change), "newer");
    assert_eq!(folder.snapshot(), before);
    assert!(restore(&made, FIRST, no_change).is_err());
    assert_eq!(folder.snapshot(), before);
    assert_file(&folder, &active(FIRST), NEWER);
    assert_file(&folder, &deleted(FIRST), EDITED);
}

#[test]
fn concurrent_saves_have_one_winner_per_base_and_tell_in_revision_order() {
    use std::{
        sync::{Barrier, Mutex},
        thread,
    };

    let folder = Folder::new();
    let made = folder.open();
    let first = made.save(FIRST, ORIGINAL, 0, |_| {}).unwrap();
    let second = made.save(SECOND, ORIGINAL, 0, |_| {}).unwrap();
    let third = made.save(MISSING, ORIGINAL, 0, |_| {}).unwrap();
    // Two writers for each base revision, with all six contending for the shared counter.
    let jobs = [
        (FIRST, first.rev, "amber"),
        (SECOND, second.rev, "blue"),
        (MISSING, third.rev, "cream"),
        (FIRST, first.rev, "denim"),
        (SECOND, second.rev, "emerald"),
        (MISSING, third.rev, "fawn"),
    ];
    let barrier = Barrier::new(jobs.len());
    let heard = Mutex::new(Vec::new());
    let outcomes = thread::scope(|scope| {
        let mut threads = Vec::new();
        for (id, on, color) in jobs {
            let (made, barrier, heard, folder) = (&made, &barrier, &heard, &folder);
            threads.push(scope.spawn(move || {
                let text = EDITED.replace("green", color);
                barrier.wait();
                let result = made.save(id, &text, on, |change| match change {
                    Change::Saved { id, rev, text, .. } => {
                        let mut notes = heard.lock().unwrap();
                        assert_file(folder, &active(id), text);
                        notes.push((id.to_owned(), rev, text.to_owned()));
                    }
                    other => panic!("expected a save, got {other:?}"),
                });
                (id, text, result)
            }));
        }
        threads
            .into_iter()
            .map(|run| run.join().unwrap())
            .collect::<Vec<_>>()
    });
    let heard = heard.into_inner().unwrap();
    assert_eq!(heard.len(), 3);
    assert!(heard[0].1 > third.rev);
    assert!(heard.windows(2).all(|pair| pair[0].1 < pair[1].1));
    assert_eq!(made.whole().rev, heard[2].1);
    for id in [FIRST, SECOND, MISSING] {
        let winners: Vec<_> = outcomes
            .iter()
            .filter(|(who, _, result)| *who == id && result.is_ok())
            .collect();
        assert_eq!(winners.len(), 1);
        let (_, text, answer) = winners[0];
        let answer = answer.as_ref().unwrap();
        assert_eq!(answer.id, id);
        assert!(heard.contains(&(id.to_owned(), answer.rev, text.clone())));
        for (_, _, result) in outcomes
            .iter()
            .filter(|(who, _, result)| *who == id && result.is_err())
        {
            let error = serde_json::to_value(result.as_ref().unwrap_err()).unwrap();
            assert_eq!(error["code"], "changed");
            assert_eq!(
                error["now"],
                json!({"id": id, "rev": answer.rev, "text": text})
            );
        }
        assert_file(&folder, &active(id), text);
        assert_whole(&made, id, text);
    }
}

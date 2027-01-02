//! What becomes of the deleted ones: several of one id, which of them comes back, and when one goes for good. The clock is
//! the tests' own.

use crate::{
    cast,
    drafts::{outside as draft, Drafts},
    kept::{DeletedEntry, Gone, Refused},
    made::{self, Change, Made},
    overlay::{self, Overlays},
    panel::{self, Panel},
    settings::{Settings, Timing},
    Companions, Parts,
};
use serde_json::{json, Value};
use std::{
    collections::BTreeMap,
    fs,
    path::PathBuf,
    sync::{
        atomic::{AtomicUsize, Ordering},
        Arc, Mutex,
    },
    time::{Duration, SystemTime, UNIX_EPOCH},
};

const A: &str = "my-000000000001";
const B: &str = "my-000000000002";
const C: &str = "my-000000000003";
const NEWER: &str = r#"{ "format": "companion", "version": 2, "design": {} }"#;
const DAY: Duration = Duration::from_secs(86_400);
const MS: Duration = Duration::from_millis(1);
/// How many of one id are kept.
const MOST: usize = 20;

/// A companion's text.
fn text(name: impl std::fmt::Display) -> String {
    format!(r#"{{ "format": "companion", "version": 1, "design": {{ "name": "{name}" }} }}"#)
}

/// A draft's text.
fn drawing(name: impl std::fmt::Display) -> String {
    format!(r#"{{"format":"companion-draft","version":1,"name":"{name}","was":null,"source":{{}}}}"#)
}

/// A config folder for one test, removed when it ends, and what the clock says there.
struct Folder {
    root: PathBuf,
    clock: Arc<Mutex<SystemTime>>,
}

impl Folder {
    fn new() -> Self {
        static NEXT: AtomicUsize = AtomicUsize::new(0);
        let n = NEXT.fetch_add(1, Ordering::Relaxed);
        let root = std::env::temp_dir().join(format!("companions-deleted-{}-{n}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(&root).unwrap();
        Self { root, clock: Arc::new(Mutex::new(UNIX_EPOCH + 20_000 * DAY)) }
    }

    fn now(&self) -> SystemTime {
        *self.clock.lock().unwrap()
    }
    fn set(&self, now: SystemTime) {
        *self.clock.lock().unwrap() = now;
    }
    fn passes(&self, time: Duration) {
        self.set(self.now() + time);
    }

    fn made(&self) -> Made {
        let clock = Arc::clone(&self.clock);
        Made::open_by(&self.root, Arc::new(|_| {}), Arc::new(move || *clock.lock().unwrap()))
    }
    fn drafts(&self) -> Drafts {
        let clock = Arc::clone(&self.clock);
        Drafts::open_by(&self.root, Arc::new(|_| {}), Arc::new(move || *clock.lock().unwrap()))
    }
    /// The settings in the same folder. Nothing is saved but by `flush`.
    fn settings(&self) -> Settings {
        let never = Duration::from_secs(3600);
        Settings::open(&self.root, Timing { quiet: never, at_most: never, retry: never }, Arc::new(|_| {})).settings
    }

    /// A path in `made/`.
    fn at(&self, name: &str) -> PathBuf {
        self.root.join("made").join(name)
    }
    fn write(&self, name: &str, text: &str) {
        let path = self.at(name);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, text).unwrap();
        self.set_time(name, self.now());
    }
    fn set_time(&self, name: &str, at: SystemTime) {
        fs::File::options().write(true).open(self.at(name)).unwrap().set_modified(at).unwrap();
    }
    fn read(&self, name: &str) -> Option<String> {
        fs::read_to_string(self.at(name)).ok()
    }
    /// The names in a folder of `made/`, sorted.
    fn names(&self, dir: &str) -> Vec<String> {
        let entries = fs::read_dir(self.at(dir)).into_iter().flatten().map(|entry| entry.unwrap());
        let mut names: Vec<_> = entries.filter(|entry| entry.path().is_file()).map(|entry| entry.file_name().into_string().unwrap()).collect();
        names.sort();
        names
    }
}

impl Drop for Folder {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.root);
    }
}

fn save(made: &Made, id: &str, text: &str) -> u64 {
    made.save(id, text, made.now(id).rev, |_| {}).unwrap().rev
}
fn delete(made: &Made, id: &str) -> Gone {
    made.delete(id, made.now(id).rev, |_| {}).unwrap()
}
/// Saves one and deletes it.
fn went(made: &Made, id: &str, text: &str) -> Gone {
    save(made, id, text);
    delete(made, id)
}
fn rows(made: &Made) -> Vec<DeletedEntry> {
    let list = made.deleted().unwrap();
    assert!(!list.more);
    list.all
}
fn texts(rows: &[DeletedEntry]) -> Vec<&str> {
    rows.iter().map(|row| row.text.as_str()).collect()
}
fn quiet(change: Change<'_>) {
    panic!("nothing has changed, and this was told: {change:?}");
}
fn refuse<T>(answer: Result<T, Refused>, code: &str) -> Value {
    let refused = json!(answer.err().expect("a refusal"));
    assert_eq!(refused["code"], code, "{refused}");
    refused
}
fn is_number(which: &str) -> bool {
    which.len() == 16 && which.bytes().all(|b| b.is_ascii_digit())
}

// ---------- several of one id ----------

#[test]
fn a_second_deletion_of_an_id_leaves_the_first_one_whole() {
    let folder = Folder::new();
    let made = folder.made();
    let first = went(&made, A, &text("first"));
    folder.passes(DAY);
    let second = went(&made, A, &text("second"));
    let expected = |rows: &[DeletedEntry], revs: [u64; 2]| {
        let day = |at: u64| at / DAY.as_millis() as u64;
        let seen: Vec<_> = rows.iter().map(|row| (row.id.as_str(), row.rev, row.text.clone(), day(row.at), Some(row.which.clone()))).collect();
        assert_eq!(seen, [(A, revs[0], text("second"), 20_001, second.which.clone()), (A, revs[1], text("first"), 20_000, first.which.clone())]);
    };
    expected(&rows(&made), [second.rev, first.rev]);
    // The same names after a new start, and no numbers of this one.
    let made = folder.made();
    let listed = rows(&made);
    expected(&listed, [0, 0]);
    let back = made.bring_back(A, 0, first.which.as_deref(), |_| {}).unwrap();
    assert_eq!(back.text, Some(text("first")));
    assert_eq!(folder.read(&format!("{A}.json")), Some(text("first")));
    assert_eq!(folder.names("deleted"), [format!("{A}.{}.json", second.which.unwrap())]);
}

#[test]
fn a_new_draft_does_not_take_the_place_of_one_discarded_before() {
    let (folder, panel) = (Folder::new(), Panel::default());
    let drafts = folder.drafts();
    let mut rev = 0;
    for name in ["a", "b", "c"] {
        rev = draft::save(&drafts, &panel, A, &drawing(name), rev).unwrap().rev;
        rev = draft::delete(&drafts, &panel, A, rev).unwrap().rev;
    }
    let list = draft::deleted(&drafts).unwrap().all;
    assert_eq!(texts(&list), [drawing("c"), drawing("b"), drawing("a")]);
    let back = draft::restore_that(&drafts, &panel, A, Some(list[2].rev), &list[2].which).unwrap();
    assert_eq!(back.text, Some(drawing("a")));
    // And without a name it is the last one.
    let gone = draft::delete(&drafts, &panel, A, back.rev).unwrap();
    assert_eq!(draft::restore(&drafts, &panel, A, Some(gone.rev)).unwrap().text, Some(drawing("a")));
}

#[test]
fn the_answers_name_the_deletion_as_the_rows_do() {
    let (folder, panel) = (Folder::new(), Panel::default());
    let (made, drafts) = (folder.made(), folder.drafts());
    let gone = went(&made, A, &text("1"));
    let which = gone.which.clone().unwrap();
    assert!(is_number(&which), "{which}");
    assert_eq!(json!(gone), json!({ "id": A, "rev": 2, "text": null, "which": which }));
    let at = 20_000 * DAY.as_millis() as u64;
    assert_eq!(json!(made.deleted().unwrap()), json!({ "all": [{ "id": A, "rev": 2, "text": text("1"), "at": at, "which": which }], "more": false }));
    let rev = draft::save(&drafts, &panel, A, &drawing("1"), 0).unwrap().rev;
    let gone = draft::delete(&drafts, &panel, A, rev).unwrap();
    let which = draft::deleted(&drafts).unwrap().all.remove(0).which;
    assert_eq!(json!(gone), json!({ "id": A, "rev": 2, "text": null, "which": which }));
}

#[test]
fn a_later_deletion_has_a_higher_number_whatever_the_clock_says() {
    let folder = Folder::new();
    let made = folder.made();
    let start = folder.now();
    let mut had: Vec<String> = Vec::new();
    // Three in one instant, an hour back, years ahead and back again.
    for at in [start, start, start, start - Duration::from_secs(3600), start + 2000 * DAY, start] {
        folder.set(at);
        let id = [A, B][had.len() % 2];
        had.push(went(&made, id, &text(had.len())).which.unwrap());
    }
    assert!(had.is_sorted_by(|a, b| a < b), "{had:?}");
    assert_eq!(had[0].parse::<u64>().unwrap(), start.duration_since(UNIX_EPOCH).unwrap().as_millis() as u64, "the time, when nothing is in its way");
    assert_eq!(texts(&rows(&made)), ["5", "4", "3", "2", "1", "0"].map(text), "the last one is the newest");
    // Also after a new start: what is in the folder counts, of whatever id.
    let made = folder.made();
    assert!(went(&made, C, &text("after")).which.unwrap() > had[5]);
    // One that came back leaves its number to nobody.
    let last = went(&made, A, &text("last"));
    made.bring_back(A, last.rev, last.which.as_deref(), |_| {}).unwrap();
    folder.set(start);
    assert!(delete(&made, A).which > last.which);
}

#[test]
fn a_name_that_is_taken_is_never_written_over() {
    // Something is there that no list shows: a folder, and a link to nothing.
    let folder = Folder::new();
    let number = |n: u64| 20_000 * DAY.as_millis() as u64 + n;
    let name = |n: u64| format!("deleted/{A}.{:016}.json", number(n));
    fs::create_dir_all(folder.at(&name(0))).unwrap();
    #[cfg(unix)]
    std::os::unix::fs::symlink(folder.at("nothing"), folder.at(&name(1))).unwrap();
    let made = folder.made();
    for (n, damage) in [None, Some("{ half of it")].into_iter().enumerate() {
        save(&made, A, &text(n));
        // (Moved there, and written there from memory.)
        if let Some(damage) = damage {
            folder.write(&format!("{A}.json"), damage);
        }
        let which = delete(&made, A).which.unwrap();
        assert!(which.parse::<u64>().unwrap() > number(0));
        assert_eq!(folder.read(&format!("deleted/{A}.{which}.json")), Some(text(n)));
    }
    assert!(folder.at(&name(0)).is_dir());
    #[cfg(unix)]
    assert!(folder.at(&name(1)).is_symlink());
}

#[test]
fn only_a_name_with_a_number_of_that_width_is_one_of_ours() {
    let folder = Folder::new();
    let good = format!("{A}.0000000000000007.json");
    let others = [
        format!("{A}.7.json"),
        format!("{A}.00000000000000007.json"),
        format!("{A}.000000000000000x.json"),
        format!("{A}.+000000000000007.json"),
        format!("{A}.0000000000000007.0000000000000008.json"),
        format!("{A}.damaged.json"),
        format!("{A}.unnumbered.json"),
        format!("{A}0.0000000000000007.json"),
        format!("{A}.0000000000000009.JSON"),
        "my-0000000000010000000000000007.json".into(),
        "0000000000000007.json".into(),
    ];
    for name in others.iter().chain([&good]) {
        folder.write(&format!("deleted/{name}"), &text(name));
    }
    let made = folder.made();
    assert_eq!(texts(&rows(&made)), [text(&good)]);
    assert_eq!(folder.names("deleted").len(), others.len() + 1);
    // Such a name in the folder of those that are there is none of an id either.
    folder.write(&good, &text("there"));
    let made = folder.made();
    assert!(made.whole().files.is_empty() && made.problems().is_empty());
}

// ---------- what the older app left ----------

#[test]
fn a_file_of_the_older_app_keeps_its_name_and_is_the_first_of_its_id() {
    let folder = Folder::new();
    let old = format!("deleted/{A}.json");
    folder.write(&old, &text("old"));
    // Its time doesn't say otherwise, even when the clock was ahead then.
    folder.set_time(&old, folder.now() + 5 * DAY);
    let made = folder.made();
    let new = went(&made, A, &text("new"));
    let listed = rows(&made);
    assert_eq!(texts(&listed), [text("new"), text("old")]);
    assert_eq!((listed[1].rev, listed[1].which.as_str()), (0, "unnumbered"));
    assert_eq!(folder.read(&old), Some(text("old")));
    // The last one comes back without a name, the old one with its own.
    let back = made.restore(A, new.rev, |_| {}).unwrap();
    assert_eq!(back.text, Some(text("new")));
    let again = delete(&made, A);
    assert_eq!(made.bring_back(A, 0, Some("unnumbered"), |_| {}).unwrap().text, Some(text("old")));
    // Deleted now, it gets a number like any other.
    let gone = delete(&made, A);
    assert!(gone.which > again.which);
    assert_eq!(folder.names("deleted"), [&again, &gone].map(|one| format!("{A}.{}.json", one.which.as_ref().unwrap())));
}

// ---------- which one comes back ----------

#[test]
fn a_row_brings_back_its_own_one_and_nothing_else() {
    let folder = Folder::new();
    let made = folder.made();
    let first = went(&made, A, &text("first"));
    let second = went(&made, A, &text("second"));
    let other = went(&made, B, &text("other"));
    let names = |gone: &Gone| gone.which.clone().unwrap();
    let before = folder.names("deleted");
    let now = json!({ "id": A, "rev": second.rev, "text": null });
    // Not a name of ours, one that never was, another id's, and another change's number.
    for (on, which) in [
        (first.rev, "".to_owned()),
        (first.rev, "7".into()),
        (first.rev, "../made".into()),
        (first.rev, "000000000000000x".into()),
        (0, "0000000000000007".into()),
        (0, "unnumbered".into()),
        (other.rev, names(&other)),
        (second.rev, names(&first)),
        (0, names(&first)),
        (first.rev, names(&second)),
    ] {
        assert_eq!(refuse(made.bring_back(A, on, Some(&which), quiet), "not-found")["now"], now, "{which}");
    }
    assert_eq!(folder.names("deleted"), before);

    // A later deletion changes nothing about it.
    let back = made.bring_back(A, first.rev, Some(&names(&first)), |_| {}).unwrap();
    assert_eq!((back.text.as_deref(), back.rev > other.rev), (Some(text("first").as_str()), true));
    // Its id is taken now, and what is there is told. The first one isn't among the deleted any more.
    let now = json!({ "id": A, "rev": back.rev, "text": text("first") });
    assert_eq!(refuse(made.bring_back(A, second.rev, Some(&names(&second)), quiet), "changed")["now"], now);
    assert_eq!(refuse(made.bring_back(A, first.rev, Some(&names(&first)), quiet), "not-found")["now"], now);
    let third = delete(&made, A);
    assert_ne!(third.which, first.which);
    refuse(made.bring_back(A, first.rev, Some(&names(&first)), quiet), "not-found");
    assert_eq!(made.bring_back(A, second.rev, Some(&names(&second)), |_| {}).unwrap().text, Some(text("second")));
}

#[test]
fn a_file_that_only_the_disk_has_under_an_id_is_in_the_way_too() {
    let folder = Folder::new();
    let made = folder.made();
    let gone = went(&made, A, &text("mine"));
    folder.write(&format!("{A}.json"), NEWER);
    let refused = refuse(made.bring_back(A, gone.rev, gone.which.as_deref(), quiet), "changed");
    assert_eq!(refused["now"], json!({ "id": A, "rev": gone.rev, "text": null }));
    assert_eq!(folder.read(&format!("{A}.json")).as_deref(), Some(NEWER));
}

#[test]
fn a_word_that_is_none_of_ours_is_refused_without_a_look_at_the_disk() {
    let folder = Folder::new();
    let made = folder.made();
    folder.write("deleted", "in the way");
    refuse(made.bring_back(A, 0, Some("7"), quiet), "not-found");
    refuse(made.bring_back("../made", 0, Some("7"), quiet), "bad-id");
    refuse(made.bring_back(A, 0, None, quiet), "write-failed");
    refuse(made.deleted(), "write-failed");
}

#[test]
fn a_companion_is_on_screen_again_if_it_was_when_that_one_was_deleted() {
    let folder = Folder::new();
    let (made, settings) = (folder.made(), folder.settings());
    settings.set(cast::SAVED_KEY, "[]").unwrap();
    let (overlays, panel, companions) = (Overlays::new(overlay::Config::from_env()), Panel::default(), Companions(None));
    let parts = Parts { settings: &settings, overlays: &overlays, panel: &panel, made: &made, companions: &companions };
    let mut gone = Vec::new();
    for (name, on_screen) in [("on", true), ("off", false)] {
        made::save(&parts, A, &text(name), made.now(A).rev).unwrap();
        panel::switch(&parts, A, on_screen).unwrap();
        gone.push(made::delete(&parts, A, made.now(A).rev).unwrap());
    }
    for (one, cast) in gone.iter().zip([vec![A.to_owned()], vec![]]) {
        made::bring_back(&parts, A, one.rev, one.which.as_deref()).unwrap();
        assert_eq!(overlays.cast(), cast);
        made::delete(&parts, A, made.now(A).rev).unwrap();
    }
}

// ---------- how many ----------

#[test]
fn of_one_id_the_newest_twenty_stay() {
    let folder = Folder::new();
    folder.write(&format!("deleted/{A}.json"), &text("old"));
    let made = folder.made();
    went(&made, B, &text("other"));
    for n in 1..MOST {
        went(&made, A, &text(n));
    }
    let of_a = |made: &Made| rows(made).into_iter().filter(|row| row.id == A).map(|row| row.text).collect::<Vec<_>>();
    let expected = |oldest: usize, newest: usize| (oldest..=newest).rev().map(text).collect::<Vec<_>>();
    assert_eq!(of_a(&made).len(), MOST);
    assert_eq!(*of_a(&made).last().unwrap(), text("old"), "twenty are fine, the older app's among them");
    went(&made, A, &text(20));
    assert_eq!(of_a(&made), expected(1, 20), "that one goes first");
    went(&made, A, &text(21));
    assert_eq!(of_a(&made), expected(2, 21));
    assert_eq!(rows(&made).len(), MOST + 1, "each id for itself");
    let made = folder.made();
    assert_eq!(of_a(&made), expected(2, 21), "a start removes none of them");
}

#[test]
fn what_cannot_be_brought_back_takes_no_place_and_goes_for_no_other() {
    let folder = Folder::new();
    let odd = [NEWER.to_owned(), "{ half of it".into(), " ".repeat(256 * 1024 + 1)];
    for (n, text) in odd.iter().enumerate() {
        folder.write(&format!("deleted/{A}.{n:016}.json"), text);
    }
    let made = folder.made();
    for n in 0..=MOST {
        went(&made, A, &text(n));
    }
    assert_eq!(texts(&rows(&made)), (1..=MOST).rev().map(text).collect::<Vec<_>>());
    for (n, text) in odd.iter().enumerate() {
        assert_eq!(folder.read(&format!("deleted/{A}.{n:016}.json")).as_ref(), Some(text));
    }
}

#[test]
fn one_too_many_that_could_not_be_removed_goes_at_the_next_start() {
    let folder = Folder::new();
    for n in 0..MOST + 2 {
        folder.write(&format!("deleted/{A}.{n:016}.json"), &text(n));
    }
    let made = folder.made();
    assert_eq!(texts(&rows(&made)), (2..MOST + 2).rev().map(text).collect::<Vec<_>>());
    assert_eq!(folder.names("deleted").len(), MOST);
}

#[test]
fn a_delete_that_is_refused_leaves_no_copy_behind() {
    let folder = Folder::new();
    let made = folder.made();
    save(&made, A, &text("whole"));
    // Damaged since, and there is no name left to keep that under.
    folder.write(&format!("{A}.json"), "{ half of it");
    for n in 1..=20 {
        let name = if n == 1 { format!("{A}.damaged.json") } else { format!("{A}.damaged-{n}.json") };
        folder.write(&name, "{ damaged before");
    }
    refuse(made.delete(A, 1, quiet), "write-failed");
    assert_eq!(made.now(A).text, Some(text("whole")));
    assert!(folder.names("deleted").is_empty());
}

// ---------- its settings ----------

#[test]
fn settings_stay_as_long_as_anything_of_a_companion_is_left() {
    let folder = Folder::new();
    let own = |id: &str| format!("companion.{id}");
    let settings = folder.settings();
    for id in [A, B, C] {
        settings.set(&own(id), "{}").unwrap();
    }
    let made = folder.made();
    for id in [A, B, C] {
        went(&made, id, &text("long ago"));
    }
    folder.passes(20 * DAY);
    // Of B there is a later one. Of C there is one that a newer app left.
    went(&made, B, &text("lately"));
    folder.write(&format!("deleted/{C}.json"), NEWER);
    let mut left = Vec::new();
    for _ in 0..5 {
        folder.passes(8 * DAY);
        folder.made().clear_settings(&settings);
        left.push([A, B, C].map(|id| settings.get(&own(id)).is_some()));
    }
    assert_eq!((left[0], left[4]), ([true; 3], [false, false, true]), "{left:?}");
    assert!(left.contains(&[false, true, true]), "B's outlive its older one: {left:?}");
    assert_eq!(folder.names("deleted"), [format!("{C}.json")]);
}

#[test]
fn settings_stay_while_any_file_has_the_companions_id_whatever_a_later_version_calls_it() {
    let own = ["companion.", "desktop.clickOpens.", "mode.", "modes.of."].map(|of| format!("{of}{A}"));
    for name in ["deleted/{}.json", "deleted/{}.0000000000000001-kept.json", "deleted/{}.companion", "{}.later.json", "{}.damaged.json"] {
        let (folder, name) = (Folder::new(), name.replace("{}", A));
        let settings = folder.settings();
        for key in &own {
            settings.set(key, "{}").unwrap();
        }
        let which = went(&folder.made(), A, &text("long ago")).which.unwrap();
        folder.write(&name, NEWER);
        let start = || {
            folder.passes(8 * DAY);
            folder.made().clear_settings(&settings);
        };
        for _ in 0..6 {
            start();
        }
        assert_eq!(folder.read(&format!("deleted/{A}.{which}.json")), None, "{name}: the one this version knows has gone for good");
        assert_eq!(folder.read(&name).as_deref(), Some(NEWER));
        for key in &own {
            assert!(settings.get(key).is_some(), "{name}: {key}");
        }
        // Without that file nothing of it is left, and nobody will ask for what it does in each mode.
        fs::remove_file(folder.at(&name)).unwrap();
        start();
        assert_eq!(settings.get(&own[3]), None, "{name}");
    }
}

// ---------- a clock that is wrong ----------

const NOTES: &str = "deleted/too-old.json";

/// What is still there of A and B after a start.
fn left(folder: &Folder) -> Vec<String> {
    rows(&folder.made()).into_iter().map(|row| row.text).collect()
}

#[test]
fn a_clock_that_is_ahead_once_removes_nothing() {
    for ahead in [31, 400, 4000] {
        let folder = Folder::new();
        let (made, panel) = (folder.made(), Panel::default());
        went(&made, A, &text("a"));
        went(&made, A, &text("b"));
        let drafts = folder.drafts();
        let rev = draft::save(&drafts, &panel, A, &drawing("c"), 0).unwrap().rev;
        draft::delete(&drafts, &panel, A, rev).unwrap();
        let settings = folder.settings();
        settings.set(&format!("companion.{A}"), "{}").unwrap();
        let right = folder.now();
        // Also started a few times that day.
        for _ in 0..3 {
            folder.passes(ahead * DAY);
            let made = folder.made();
            made.clear_settings(&settings);
            assert_eq!(texts(&rows(&made)), ["b", "a"].map(text));
            assert_eq!(draft::deleted(&folder.drafts()).unwrap().all.len(), 1);
            folder.set(right + 3600 * 1000 * MS);
        }
        assert!(settings.get(&format!("companion.{A}")).is_some());
        // The next right start forgets it: ahead again a week later is once more the first time.
        assert_eq!(left(&folder).len(), 2);
        assert_eq!(folder.names("deleted").len(), 2, "no note is left");
        assert_eq!(folder.names("drafts/deleted").len(), 1 + 1, "that of the drafts, which weren't started again");
        folder.set(right + (ahead + 8) * DAY);
        assert_eq!(left(&folder).len(), 2);
    }
}

#[test]
fn what_was_deleted_while_the_clock_was_far_behind_is_there_for_a_week_at_least() {
    let folder = Folder::new();
    let right = folder.now();
    folder.set(UNIX_EPOCH + DAY);
    went(&folder.made(), A, &text("a"));
    for (days, there) in [(0, 1), (1, 1), (6, 1), (7, 0)] {
        folder.set(right + days * DAY);
        assert_eq!(left(&folder).len(), there, "after {days} days");
    }
}

#[test]
fn one_goes_at_the_first_start_that_is_seven_days_after_the_one_that_found_it_too_old() {
    let folder = Folder::new();
    let deleted = folder.now();
    let made = folder.made();
    let which = went(&made, A, &text("a")).which.unwrap();
    let ms = |days: u32| u64::from(days) * DAY.as_millis() as u64;
    folder.set(deleted + 30 * DAY);
    assert_eq!(left(&folder).len(), 1);
    assert_eq!(folder.read(NOTES), None, "thirty days aren't too old");
    folder.set(deleted + 31 * DAY);
    assert_eq!(texts(&rows(&folder.made())), [text("a")], "it is listed, and the note is not");
    let note = json!({ format!("{A}.{which}.json"): { "at": ms(20_000), "noted": ms(20_031) } });
    assert_eq!(serde_json::from_str::<Value>(&folder.read(NOTES).unwrap()).unwrap(), note);
    folder.set(deleted + 38 * DAY - MS);
    assert_eq!(left(&folder).len(), 1);
    assert_eq!(serde_json::from_str::<Value>(&folder.read(NOTES).unwrap()).unwrap(), note, "the first note counts");
    folder.set(deleted + 38 * DAY);
    assert_eq!(left(&folder).len(), 0);
    assert!(folder.names("deleted").is_empty(), "and no note without a file");
}

#[test]
fn a_note_that_is_not_about_this_very_file_or_not_from_the_past_allows_nothing() {
    let name = format!("{A}.json");
    let ms = |days: u32| u64::from(days) * DAY.as_millis() as u64;
    let note = |at: u64, noted: u64| Some(json!({ &name: { "at": at, "noted": noted } }).to_string());
    // It was deleted on day 19,900, and today is day 20,000.
    for (what, notes, goes) in [
        ("a good one", note(ms(19_900), ms(19_993)), true),
        ("too new", note(ms(19_900), ms(19_993) + 1), false),
        ("from tomorrow", note(ms(19_900), ms(20_001)), false),
        ("from years ahead", note(ms(19_900), ms(40_000)), false),
        ("of a file with another time", note(ms(19_900) + 1, ms(19_990)), false),
        ("of another file", Some(json!({ format!("{B}.json"): { "at": ms(19_900), "noted": ms(19_990) } }).to_string()), false),
        ("none", None, false),
        ("damaged", Some("{ half of it".into()), false),
        ("not a list", Some("[]".into()), false),
        ("without a time", Some(json!({ &name: { "at": ms(19_900) } }).to_string()), false),
        ("with a time that can't be", Some(json!({ &name: { "at": ms(19_900), "noted": -1 } }).to_string()), false),
    ] {
        let folder = Folder::new();
        let today = folder.now();
        folder.write(&format!("deleted/{name}"), &text("old"));
        folder.set_time(&format!("deleted/{name}"), today - 100 * DAY);
        if let Some(notes) = notes {
            folder.write(NOTES, &notes);
        }
        assert_eq!(left(&folder).is_empty(), goes, "{what}");
        // Noted now, whatever was there: a week later it goes, not only when a clock that was ahead is reached.
        folder.set(today + 7 * DAY);
        assert!(left(&folder).is_empty(), "{what}, a week later");
    }
}

#[test]
fn notes_that_cannot_be_kept_remove_nothing_and_stop_nothing() {
    let folder = Folder::new();
    went(&folder.made(), A, &text("a"));
    fs::create_dir_all(folder.at(NOTES)).unwrap();
    for _ in 0..3 {
        folder.passes(40 * DAY);
        assert_eq!(left(&folder).len(), 1);
    }
    assert_eq!(folder.names("deleted").len(), 1, "nothing half written is left");
}

#[test]
fn what_is_left_of_a_save_is_not_taken_away_by_a_note() {
    let folder = Folder::new();
    went(&folder.made(), A, &text("a"));
    // Whole: it can be somebody's work, and goes with the next save only.
    folder.write("deleted/saving.tmp", &text("whole"));
    folder.passes(31 * DAY);
    folder.made();
    assert!(folder.read(NOTES).is_some());
    assert_eq!(folder.read("deleted/saving.tmp"), Some(text("whole")));
}

#[test]
fn the_twenty_first_of_an_id_waits_for_no_note() {
    let folder = Folder::new();
    let made = folder.made();
    for n in 0..=MOST {
        went(&made, A, &text(n));
    }
    assert_eq!(rows(&made).len(), MOST);
    assert_eq!(folder.read(NOTES), None);
}

// ---------- a draft that was used ----------

#[test]
fn a_used_draft_can_be_restored_after_only_the_companion_changed() {
    let (folder, panel) = (Folder::new(), Panel::default());
    let (made, drafts) = (folder.made(), folder.drafts());
    let companion = |color| json!({ "format": "companion", "version": 1, "design": {}, "source": { "color": color } }).to_string();
    let original = json!({ "format": "companion-draft", "version": 1, "source": { "color": "blue" } }).to_string();
    let rev = draft::save(&drafts, &panel, A, &original, 0).unwrap().rev;
    save(&made, A, &companion("blue"));
    save(&made, A, &companion("green"));
    let gone = draft::delete_used(&drafts, &panel, A, Some(rev)).unwrap();
    let back = draft::restore_that(&drafts, &panel, A, Some(gone.rev), &gone.which.unwrap()).unwrap();
    assert_eq!(back.text, Some(original));
    assert_eq!(folder.read(&format!("{A}.json")), Some(companion("green")));
}

#[test]
fn repeated_uses_keep_only_the_latest_used_draft_and_leave_discards_listed() {
    let (folder, panel) = (Folder::new(), Panel::default());
    let drafts = folder.drafts();
    let rev = draft::save(&drafts, &panel, A, &drawing("discarded"), 0).unwrap().rev;
    let mut gone = draft::delete(&drafts, &panel, A, rev).unwrap();
    for n in 1..=21 {
        let rev = draft::save(&drafts, &panel, A, &drawing(n), gone.rev).unwrap().rev;
        gone = draft::delete_used(&drafts, &panel, A, Some(rev)).unwrap();
    }
    drop(drafts);
    let drafts = folder.drafts();
    let listed = draft::deleted(&drafts).unwrap();
    assert!(!listed.more);
    assert_eq!(texts(&listed.all), [drawing("discarded")]);
    assert_eq!(folder.names("drafts/deleted").len(), 2);
    let back = draft::restore_that(&drafts, &panel, A, Some(0), &gone.which.unwrap()).unwrap();
    assert_eq!(back.text, Some(drawing(21)));
}

#[test]
fn a_used_draft_is_kept_with_the_same_checks_as_a_discard() {
    let (folder, panel) = (Folder::new(), Panel::default());
    let live = format!("drafts/{A}.json");
    let kept = |folder: &Folder| folder.names("drafts/deleted").len();
    let drafts = folder.drafts();
    let saved = |name: &str| {
        let rev = draft::save(&drafts, &panel, A, &drawing(name), 0).or_else(|refused| {
            let now = json!(refused)["now"]["rev"].as_u64().unwrap();
            draft::save(&drafts, &panel, A, &drawing(name), now)
        });
        rev.unwrap().rev
    };
    // Both the discard and the used draft stay.
    let before = draft::delete(&drafts, &panel, A, saved("discarded")).unwrap();
    let rev = saved("used");
    let heard = panel.listen();
    let gone = draft::delete_used(&drafts, &panel, A, Some(rev)).unwrap();
    assert_eq!((kept(&folder), folder.read(&live)), (2, None));
    assert_eq!(*heard.lock().unwrap(), [json!({ "type": "draftRemoved", "id": A, "rev": gone.rev })]);
    let list = draft::deleted(&drafts).unwrap().all;
    assert_eq!(texts(&list), [drawing("discarded")]);
    assert_eq!(&list[0].which, before.which.as_ref().unwrap());

    // An old number is refused, and without one it is kept.
    let rev = saved("1");
    refuse(draft::delete_used(&drafts, &panel, A, Some(rev - 1)), "changed");
    assert_eq!(folder.read(&live), Some(drawing("1")));
    assert!(draft::delete_used(&drafts, &panel, A, None).unwrap().which.is_some());
    assert_eq!(kept(&folder), 2);
    // Somebody else changed it: told and refused.
    let rev = saved("2");
    folder.write(&live, &drawing("theirs"));
    refuse(draft::delete_used(&drafts, &panel, A, Some(rev)), "changed");
    assert_eq!(folder.read(&live), Some(drawing("theirs")));
    // Damaged or taken away since: what is in memory is kept, like that of any other.
    for damage in [Some("{ half of it"), None] {
        let (rev, had) = (saved("3"), kept(&folder));
        match damage {
            Some(damage) => folder.write(&live, damage),
            None => fs::remove_file(folder.at(&live)).unwrap(),
        }
        let gone = draft::delete_used(&drafts, &panel, A, Some(rev)).unwrap();
        assert_eq!(kept(&folder), had);
        assert_eq!(folder.read(&format!("drafts/deleted/{A}.{}.json", gone.which.unwrap())), Some(drawing("3")));
    }
    // A newer version's stays.
    let newer = r#"{"format":"companion-draft","version":2,"source":{}}"#;
    let rev = saved("4");
    folder.write(&live, newer);
    refuse(draft::delete_used(&drafts, &panel, A, Some(rev)), "newer");
    assert_eq!(folder.read(&live).as_deref(), Some(newer));
}

#[test]
fn a_used_draft_goes_only_while_what_it_was_used_in_is_as_the_page_knows_it() {
    let (folder, panel) = (Folder::new(), Panel::default());
    let (made, drafts) = (folder.made(), folder.drafts());
    let (live, file) = (format!("drafts/{A}.json"), format!("{B}.json"));
    let draw = |name: &str| draft::save(&drafts, &panel, A, &drawing(name), drafts.whole().rev).unwrap().rev;
    let use_in = |on: u64, into: &str, rev: Option<u64>| draft::delete_used_in((&made, &drafts), &panel, A, on, (into, rev));
    // Refused as a draft that changed: it is still there, the page is told what it says, and nobody hears of a change.
    let stays = |on: u64, into: &str, rev: Option<u64>, why: &str| {
        let (heard, there) = (panel.listen(), folder.read(&live));
        let refused = refuse(use_in(on, into, rev), "changed");
        assert_eq!(refused["now"], json!({ "id": A, "rev": on, "text": there }), "{why}");
        assert_eq!((folder.read(&live), folder.names("drafts/deleted").len()), (there, 0), "{why}");
        assert!(heard.lock().unwrap().is_empty(), "{why}");
    };
    let on = draw("the only one");
    let first = save(&made, B, &text("1"));
    let second = save(&made, B, &text("2"));
    stays(on, B, Some(first), "an older number");
    stays(on, B, Some(second + 1), "a number there never was");
    stays(on, B, None, "no number");
    stays(on, C, Some(0), "nothing is kept under this id, which has the number 0");
    stays(on, "../settings", Some(0), "no id at all");

    // Somebody else changed its file, or took it away, and the app hasn't noticed yet.
    folder.write(&file, &text("theirs"));
    stays(on, B, Some(second), "another file is there");
    fs::remove_file(folder.at(&file)).unwrap();
    stays(on, B, Some(second), "no file is there");
    folder.write(&file, &text("2"));

    // Deleted, which has a number too.
    let gone = delete(&made, B);
    stays(on, B, Some(gone.rev), "it was deleted");
    let back = made.restore(B, gone.rev, |_| {}).unwrap().rev;
    stays(on, B, Some(second), "it came back with another number");

    // A write that was refused changes nothing: the number still counts.
    refuse(made.save(B, &text("refused"), second, quiet), "changed");
    // The draft's own number counts as before.
    refuse(use_in(on + 1, B, Some(back)), "changed");
    assert_eq!(folder.read(&live), Some(drawing("the only one")));
    let gone = use_in(on, B, Some(back)).unwrap();
    assert_eq!((folder.read(&live), folder.read(&file)), (None, Some(text("2"))));
    assert!(gone.which.unwrap().ends_with("-used"));
    assert!(draft::deleted(&drafts).unwrap().all.is_empty());
}

#[test]
fn a_used_draft_waits_for_a_change_of_what_it_was_used_in() {
    let (folder, panel) = (Folder::new(), Panel::default());
    let (made, drafts) = (folder.made(), folder.drafts());
    let on = draft::save(&drafts, &panel, A, &drawing("the only one"), 0).unwrap().rev;
    let rev = save(&made, A, &text("with the drawing"));
    std::thread::scope(|scope| {
        let mut used = None;
        // Asked while another window's change is under way: it has no answer before that is through.
        made.save(A, &text("without it"), rev, |_| {
            let (begins, begun) = std::sync::mpsc::channel();
            let (made, drafts, panel) = (&made, &drafts, &panel);
            let asked = scope.spawn(move || {
                begins.send(()).unwrap();
                draft::delete_used_in((made, drafts), panel, A, on, (A, Some(rev)))
            });
            begun.recv().unwrap();
            std::thread::sleep(Duration::from_millis(100));
            assert!(!asked.is_finished());
            used = Some(asked);
        })
        .unwrap();
        refuse(used.unwrap().join().unwrap(), "changed");
    });
    assert_eq!(drafts.whole().files.len(), 1);
}

#[test]
fn a_used_draft_that_was_never_loaded_is_kept() {
    let (folder, panel) = (Folder::new(), Panel::default());
    for n in 0..50 {
        folder.write(&format!("drafts/my-{n:012}.json"), &drawing(n));
    }
    let last = "my-zzzzzzzzzzzz";
    folder.write(&format!("drafts/{last}.json"), &drawing("not read"));
    let gone = draft::delete_used(&folder.drafts(), &panel, last, Some(0)).unwrap();
    assert_eq!(folder.read(&format!("drafts/deleted/{last}.{}.json", gone.which.unwrap())), Some(drawing("not read")));
}

// ---------- any order ----------

struct Random(u64);

impl Random {
    fn pick(&mut self, limit: u64) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0 % limit
    }
}

/// One of the two stores, as the series asks it.
enum Either {
    Made(Made),
    Drafts(Drafts, Panel),
}

impl Either {
    fn open(folder: &Folder, of_drafts: bool, settings: &Settings) -> Self {
        if of_drafts {
            return Self::Drafts(folder.drafts(), Panel::default());
        }
        let made = folder.made();
        made.clear_settings(settings);
        Self::Made(made)
    }
    fn save(&self, id: &str, text: &str, on: u64) -> Result<u64, Refused> {
        match self {
            Self::Made(made) => made.save(id, text, on, |_| {}),
            Self::Drafts(drafts, panel) => draft::save(drafts, panel, id, text, on),
        }
        .map(|saved| saved.rev)
    }
    fn delete(&self, id: &str, on: u64, used: bool) -> Result<Gone, Refused> {
        match self {
            Self::Made(made) => made.delete(id, on, |_| {}),
            Self::Drafts(drafts, panel) if used => draft::delete_used(drafts, panel, id, Some(on)),
            Self::Drafts(drafts, panel) => draft::delete(drafts, panel, id, on),
        }
    }
    fn restore(&self, id: &str, on: u64, which: Option<&str>) -> Result<(u64, Option<String>), Refused> {
        match (self, which) {
            (Self::Made(made), _) => made.bring_back(id, on, which, |_| {}),
            (Self::Drafts(drafts, panel), Some(which)) => draft::restore_that(drafts, panel, id, Some(on), which),
            (Self::Drafts(drafts, panel), None) => draft::restore(drafts, panel, id, Some(on)),
        }
        .map(|kept| (kept.rev, kept.text))
    }
    fn deleted(&self) -> Vec<DeletedEntry> {
        let list = match self {
            Self::Made(made) => made.deleted(),
            Self::Drafts(drafts, _) => draft::deleted(drafts),
        };
        list.unwrap().all
    }
}

/// One deletion, as it has to be there.
#[derive(Clone, Debug, PartialEq)]
struct Lost {
    text: String,
    rev: u64,
    which: String,
}

#[test]
fn in_any_order_nothing_is_lost_and_every_row_brings_back_its_own_text() {
    let mut seen = BTreeMap::new();
    for seed in 1..=120 {
        let steps = Mutex::new(Vec::new());
        let run = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| series(seed, &steps)));
        match run {
            Ok(counts) => counts.into_iter().for_each(|(what, n)| *seen.entry(what).or_insert(0) += n),
            Err(cause) => {
                let steps = steps.lock().unwrap_or_else(|e| e.into_inner());
                eprintln!("seed {seed}, up to the failure:\n{}", steps.join("\n"));
                std::panic::resume_unwind(cause);
            }
        }
    }
    // The series got to all of it.
    for what in ["save", "delete", "used", "same ms", "the 21st", "restore", "restore the last", "start", "start ahead", "start behind"] {
        assert!(seen.get(what).is_some_and(|n| *n > 20), "{what} in {seen:?}");
    }
}

fn series(seed: u64, steps: &Mutex<Vec<String>>) -> BTreeMap<&'static str, usize> {
    let mut random = Random(seed * 7_919);
    let of_drafts = seed % 2 == 0;
    let folder = Folder::new();
    let settings = folder.settings();
    let own = |id: &str| format!("companion.{id}");
    let mut truth = folder.now();
    let mut store = Either::open(&folder, of_drafts, &settings);
    // Of each id: its number, what is there, and its deletions, the oldest first.
    let mut model: BTreeMap<&str, (u64, Option<String>, Vec<Lost>)> = [A, B, C].into_iter().map(|id| (id, Default::default())).collect();
    let mut seen = BTreeMap::new();
    let mut last_deleted_at = None;
    for step in 0..160 {
        // Most is about one id, so that there are many of it. All together takes less than a week.
        let id = [A, A, A, A, B, C][random.pick(6) as usize];
        truth += [Duration::ZERO, Duration::ZERO, MS, Duration::from_secs(3600)][random.pick(4) as usize];
        let what = random.pick(20);
        // The clock is wrong now and then: some days behind, or far ahead.
        let (wrong, at) = match random.pick(8) {
            0 => ("behind", truth - 5 * DAY),
            1 => ("ahead", truth + 40 * DAY),
            _ => ("right", truth),
        };
        folder.set(at);
        let (rev, live, lost) = model.get_mut(id).unwrap();
        steps.lock().unwrap().push(format!("{step}: {what} on {id} at {at:?}"));
        let mut did = |what: &'static str| *seen.entry(what).or_insert(0) += 1;
        let make = |n: u64| if of_drafts { drawing(n) } else { text(n) };
        match what {
            0..=5 if live.is_none() => {
                let text = make(step);
                *rev = store.save(id, &text, *rev).unwrap();
                *live = Some(text);
                settings.set(&own(id), "{}").unwrap();
                did("save");
            }
            0..=12 if live.is_some() => {
                let used = what == 12 && of_drafts;
                let gone = store.delete(id, *rev, used).unwrap();
                *rev = gone.rev;
                let text = live.take().unwrap();
                let which = gone.which.unwrap();
                assert!(lost.iter().all(|one| one.which < which), "{which} after {lost:?}");
                if used {
                    lost.retain(|one| !one.which.ends_with("-used"));
                }
                lost.push(Lost { text, rev: gone.rev, which });
                did(if used { "used" } else { "delete" });
                if last_deleted_at.replace(at) == Some(at) {
                    did("same ms");
                }
                let mut discarded = lost.iter().enumerate().filter(|(_, one)| !one.which.ends_with("-used"));
                if discarded.clone().count() > MOST {
                    let oldest = discarded.next().unwrap().0;
                    lost.remove(oldest);
                    did("the 21st");
                }
            }
            13..=15 if !lost.is_empty() => {
                let one = lost[random.pick(lost.len() as u64) as usize].clone();
                let answer = store.restore(id, one.rev, Some(&one.which));
                if live.is_some() {
                    let refused = json!(answer.unwrap_err());
                    assert_eq!((&refused["code"], &refused["now"]["text"]), (&json!("changed"), &json!(live)));
                } else {
                    let (now, text) = answer.unwrap();
                    assert_eq!(text.as_ref(), Some(&one.text));
                    lost.retain(|other| *other != one);
                    (*rev, *live) = (now, text);
                    did("restore");
                }
            }
            16 if live.is_none() && !lost.is_empty() => {
                let (now, text) = store.restore(id, *rev, None).unwrap();
                assert_eq!(text, Some(lost.pop().unwrap().text));
                (*rev, *live) = (now, text);
                did("restore the last");
            }
            17..=19 => {
                drop(store);
                store = Either::open(&folder, of_drafts, &settings);
                did(match wrong {
                    "ahead" => "start ahead",
                    "behind" => "start behind",
                    _ => "start",
                });
                let mut loaded = 0;
                for (rev, live, lost) in model.values_mut() {
                    loaded += u64::from(live.is_some());
                    *rev = if live.is_some() { loaded } else { 0 };
                    lost.iter_mut().for_each(|one| one.rev = 0);
                }
            }
            _ => {}
        }
        // Every deletion of an id that is free has its row, the last one first, and nothing else has.
        let listed = store.deleted();
        for (id, (_, live, lost)) in &model {
            let rows: Vec<_> = listed.iter().filter(|row| row.id == *id).collect();
            let expected: Vec<_> = if live.is_some() { Vec::new() } else {
                lost.iter().rev().filter(|one| !one.which.ends_with("-used")).collect()
            };
            let row = |row: &DeletedEntry| Lost { text: row.text.clone(), rev: row.rev, which: row.which.clone() };
            assert_eq!(rows.iter().map(|one| row(one)).collect::<Vec<_>>(), expected.into_iter().cloned().collect::<Vec<_>>());
            // And its file, also when the id is taken.
            let dir = if of_drafts { "drafts/" } else { "" };
            for one in lost {
                assert_eq!(folder.read(&format!("{dir}deleted/{id}.{}.json", one.which)).as_ref(), Some(&one.text));
            }
            assert_eq!(folder.read(&format!("{dir}{id}.json")), *live);
            if !of_drafts && (live.is_some() || !lost.is_empty()) {
                assert!(settings.get(&own(id)).is_some(), "the settings of {id}");
            }
        }
    }
    seen
}

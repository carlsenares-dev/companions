use crate::{
    cast,
    made::{self, Change, Gone, Made, Refused},
    overlay::{self, Overlays},
    panel::{self, Panel},
    settings::{Settings, Timing},
    Companions, Parts,
};
use serde_json::{json, Value};
use std::{
    collections::{BTreeMap, BTreeSet},
    fs::{self, File},
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicUsize, Ordering},
        Arc, OnceLock,
    },
    time::{Duration, SystemTime},
};

const FILE: usize = 256 * 1024;
const COUNT: usize = 2000;
const TOTAL: usize = 16 * 1024 * 1024;
const DAY: Duration = Duration::from_secs(86_400);
const COMPANION: &str = r#"{"format":"companion","version":1,"design":[]}"#;
const SKIN: &str = r#"{"format":"companion-skin","version":1}"#;
const ANIMATION: &str = r#"{"format":"companion-animation","version":1}"#;
const LATER: &str = r#"{"format":"companion-skin","version":2}"#;
const UNKNOWN: &str = r#"{"format":"companion-story","version":1}"#;

fn id(slot: usize) -> String {
    format!("my-{slot:012}")
}

fn name(id: &str, deleted: bool) -> String {
    if deleted {
        format!("deleted/{id}.json")
    } else {
        format!("{id}.json")
    }
}

/// Where one that was just deleted lies.
fn gone_name(gone: &Gone) -> String {
    format!("deleted/{}.{}.json", gone.id, gone.which.as_ref().unwrap())
}

struct Folder(PathBuf);

impl Folder {
    fn new() -> Self {
        static NEXT: AtomicUsize = AtomicUsize::new(0);
        loop {
            let path = std::env::temp_dir().join(format!(
                "made-kinds-{}-{}",
                std::process::id(),
                NEXT.fetch_add(1, Ordering::Relaxed)
            ));
            match fs::create_dir(&path) {
                Ok(()) => return Self(path),
                Err(err) if err.kind() == std::io::ErrorKind::AlreadyExists => {}
                Err(err) => panic!("{}: {err}", path.display()),
            }
        }
    }

    fn at(&self, name: &str) -> PathBuf {
        self.0.join("made").join(name)
    }

    fn open(&self) -> Made {
        Made::open(&self.0, Arc::new(|_| {}))
    }

    /// A start, after one eight days ago that noted every deleted file: what is too old goes now.
    fn open_noted(&self) -> Made {
        let ms = |at: SystemTime| {
            let since = at.duration_since(SystemTime::UNIX_EPOCH).unwrap();
            since.as_millis() as u64
        };
        let noted = ms(SystemTime::now() - DAY * 8);
        let mut notes = BTreeMap::new();
        for entry in fs::read_dir(self.at("deleted")).into_iter().flatten() {
            let entry = entry.unwrap();
            let at = ms(entry.metadata().unwrap().modified().unwrap());
            let name = entry.file_name().into_string().unwrap();
            notes.insert(name, json!({ "at": at, "noted": noted }));
        }
        if !notes.is_empty() {
            self.write("deleted/too-old.json", json!(notes).to_string());
        }
        self.open()
    }

    fn write(&self, name: &str, bytes: impl AsRef<[u8]>) {
        let path = self.at(name);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, bytes).unwrap();
    }

    fn age(&self, name: &str, days: u32) {
        File::options()
            .write(true)
            .open(self.at(name))
            .unwrap()
            .set_modified(SystemTime::now() - DAY * days + Duration::from_secs(60))
            .unwrap();
    }

    fn snapshot(&self) -> BTreeMap<String, Option<Vec<u8>>> {
        fn scan(path: &Path, prefix: &str, files: &mut BTreeMap<String, Option<Vec<u8>>>) {
            let entries = match fs::read_dir(path) {
                Ok(entries) => entries,
                Err(err) if err.kind() == std::io::ErrorKind::NotFound => return,
                Err(err) => panic!("{}: {err}", path.display()),
            };
            for entry in entries {
                let entry = entry.unwrap();
                let key = format!("{prefix}{}", entry.file_name().to_str().unwrap());
                let kind = entry.file_type().unwrap();
                if kind.is_dir() {
                    if key != "deleted" {
                        files.insert(key.clone(), None);
                    }
                    scan(&entry.path(), &format!("{key}/"), files);
                } else {
                    assert!(kind.is_file(), "unexpected file type at {key}");
                    files.insert(key, Some(fs::read(entry.path()).unwrap()));
                }
            }
        }
        let mut files = BTreeMap::new();
        scan(&self.at(""), "", &mut files);
        files
    }
}

impl Drop for Folder {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn sized(bytes: usize) -> String {
    let start = r#"{"format":"companion","version":1,"note":""#;
    let padding = bytes - start.len() - 2;
    let text = format!(
        "{start}{}{}\"}}",
        "é界🦊".repeat(padding / 9),
        " ".repeat(padding % 9)
    );
    assert_eq!(text.len(), bytes);
    text
}

fn no<T: std::fmt::Debug>(answer: Result<T, Refused>, code: &str) -> Value {
    let answer = json!(answer.unwrap_err());
    assert_eq!(answer["code"], code, "{answer}");
    answer
}

fn quiet(change: Change<'_>) {
    panic!("an unexpected change was announced: {change:?}");
}

fn same_files(folder: &Folder, expected: &BTreeMap<String, Option<Vec<u8>>>) {
    let actual = folder.snapshot();
    assert_eq!(
        actual.keys().collect::<Vec<_>>(),
        expected.keys().collect::<Vec<_>>()
    );
    for (name, bytes) in expected {
        assert!(actual[name] == *bytes, "different contents at {name}");
    }
}

fn check_restart(folder: &Folder, id: &str, text: &str) {
    let before = folder.snapshot();
    assert_eq!(folder.open().now(id).text.as_deref(), Some(text));
    same_files(folder, &before);
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Kind {
    Companion,
    Skin,
    Animation,
    Later,
    Unknown,
    Damaged,
    Large,
    #[cfg(unix)]
    Unreadable,
}

impl Kind {
    fn good(self) -> bool {
        matches!(self, Self::Companion | Self::Skin | Self::Animation)
    }

    fn blocked(self) -> Option<&'static str> {
        match self {
            Self::Later | Self::Unknown | Self::Large => Some("newer"),
            #[cfg(unix)]
            Self::Unreadable => Some("write-failed"),
            _ => None,
        }
    }

    fn problem(self) -> &'static str {
        match self {
            Self::Later | Self::Unknown => "newer",
            Self::Damaged => "damaged",
            Self::Large => "too-big",
            #[cfg(unix)]
            Self::Unreadable => "unreadable",
            _ => panic!("good file has no problem"),
        }
    }
}

#[derive(Clone, Debug)]
struct Draft {
    kind: Kind,
    bytes: Option<Arc<[u8]>>,
    days: u32,
}

impl Draft {
    fn new(kind: Kind, mark: usize) -> Self {
        let bytes = match kind {
            Kind::Companion => {
                // (Every other one has a design.)
                let design = ["", r#""design":{},"#][mark % 2];
                format!(r#"{{"format":"companion","version":1,{design}"note":"draft {mark}"}}"#)
                    .into_bytes()
            }

            Kind::Skin => {
                format!(r#"{{"format":"companion-skin","version":1,"note":"draft {mark}"}}"#)
                    .into_bytes()
            }
            Kind::Animation => {
                format!(r#"{{"format":"companion-animation","version":1,"note":"draft {mark}"}}"#)
                    .into_bytes()
            }
            Kind::Unknown => UNKNOWN.as_bytes().into(),
            Kind::Later => LATER.as_bytes().into(),
            Kind::Damaged => format!("{{broken {mark}").into_bytes(),
            Kind::Large => {
                static LARGE: OnceLock<Arc<[u8]>> = OnceLock::new();
                return Self {
                    kind,
                    days: 0,
                    bytes: Some(
                        LARGE
                            .get_or_init(|| sized(FILE + 1).into_bytes().into())
                            .clone(),
                    ),
                };
            }
            // A directory cannot be read as a file, even when tests run as root.
            #[cfg(unix)]
            Kind::Unreadable => {
                return Self {
                    kind,
                    bytes: None,
                    days: 0,
                }
            }
        };
        Self {
            kind,
            bytes: Some(bytes.into()),
            days: 0,
        }
    }

    fn text(&self) -> &str {
        std::str::from_utf8(self.bytes.as_deref().unwrap()).unwrap()
    }

    /// A companion no page can show: a save that is more than that keeps it aside.
    fn no_design(&self) -> bool {
        self.kind == Kind::Companion && !self.text().contains(r#""design":{"#)
    }

    fn same(&self, other: &Self) -> bool {
        self.bytes == other.bytes
    }
}

#[derive(Clone, Default)]
struct Known {
    rev: u64,
    live: Option<Draft>,
    deleted: Option<Draft>,
}

#[derive(Clone, Copy, Debug)]
enum Edit {
    Save(Kind),
    Delete,
    Undo,
}

#[derive(Debug)]
enum Step {
    Edit(Edit, usize, bool),
    Outside(usize, bool, Option<Kind>),
    Screen(usize, bool),
    Days(u32),
    Start,
}

#[derive(Default)]
struct Model {
    disk: BTreeMap<String, Draft>,
    known: BTreeMap<String, Known>,
    screen: BTreeSet<String>,
    return_to_screen: BTreeSet<String>,
}

impl Model {
    fn quarantine(&mut self, id: &str, draft: Draft) -> String {
        for number in 1..=20 {
            let suffix = if number == 1 {
                String::new()
            } else {
                format!("-{number}")
            };
            let name = format!("{id}.damaged{suffix}.json");
            if !self.disk.contains_key(&name) {
                self.disk.insert(name.clone(), draft);
                return name;
            }
        }
        panic!("test exhausted damaged file names");
    }

    /// The name of the one that was deleted last. One without a number is older than all others of its id.
    fn last_deleted(&self, id: &str) -> Option<String> {
        let numbered = format!("deleted/{id}.0");
        let last = self.disk.keys().rfind(|name| name.starts_with(&numbered));
        last.cloned()
            .or_else(|| Some(name(id, true)).filter(|old| self.disk.contains_key(old)))
    }

    fn check(&self, folder: &Folder) {
        let actual = folder.snapshot();
        assert_eq!(
            actual.keys().collect::<Vec<_>>(),
            self.disk.keys().collect::<Vec<_>>()
        );
        for (name, draft) in &self.disk {
            assert!(
                actual[name].as_deref() == draft.bytes.as_deref(),
                "different contents at {name}"
            );
        }
    }

    fn start(&mut self, folder: &Folder) -> Made {
        self.known.clear();
        self.return_to_screen.clear();
        let mut problems = Vec::new();
        for (name, draft) in self.disk.clone() {
            if name.starts_with("deleted/") {
                if draft.days > 30 && (draft.kind.good() || draft.kind == Kind::Damaged) {
                    self.disk.remove(&name);
                }
            } else if let Some((id, _)) = name.split_once(".damaged") {
                problems.push((id.to_owned(), "damaged".to_owned(), name.clone()));
            } else if let Some(id) = name.strip_suffix(".json").filter(|id| id.len() == 15) {
                if draft.kind.good() {
                    self.known.insert(
                        id.into(),
                        Known {
                            rev: self.known.len() as u64 + 1,
                            live: Some(draft),
                            deleted: None,
                        },
                    );
                } else {
                    let file = if draft.kind == Kind::Damaged {
                        self.disk.remove(&name);
                        self.quarantine(id, draft.clone())
                    } else {
                        name.clone()
                    };
                    problems.push((id.to_owned(), draft.kind.problem().to_owned(), file));
                }
            }
        }
        let made = folder.open_noted();
        let listed = made.whole();
        let expected = self
            .known
            .iter()
            .map(|(id, known)| (id.as_str(), known.rev, known.live.as_ref().unwrap().text()))
            .collect::<Vec<_>>();
        let mut actual = listed
            .files
            .iter()
            .map(|file| (file.id.as_str(), file.rev, file.text.as_str()))
            .collect::<Vec<_>>();
        actual.sort_unstable();
        assert_eq!(actual, expected);
        assert_eq!(listed.rev, expected.len() as u64);
        let mut actual = made
            .listed_problems()
            .into_iter()
            .map(|row| {
                let problem = row.info;
                let word = json!(problem.problem);
                (problem.id, word.as_str().unwrap().to_owned(), problem.file)
            })
            .collect::<Vec<_>>();
        actual.sort();
        problems.sort();
        assert_eq!(actual, problems);
        self.check(folder);
        made
    }

    fn outside(&mut self, folder: &Folder, key: String, draft: Option<Draft>) {
        let path = folder.at(&key);
        if let Some(was) = self.disk.remove(&key) {
            let replaced_in_place = draft.as_ref().is_some_and(|next| next.bytes.is_some());
            if was.bytes.is_none() {
                if draft.as_ref().is_none_or(|next| next.bytes.is_some()) {
                    fs::remove_dir(&path).unwrap();
                }
            } else if !replaced_in_place {
                fs::remove_file(&path).unwrap();
            }
        }
        if let Some(draft) = draft {
            if let Some(bytes) = &draft.bytes {
                folder.write(&key, bytes);
            } else {
                fs::create_dir_all(path).unwrap();
            }
            self.disk.insert(key, draft);
        }
    }

    fn days(&mut self, folder: &Folder, days: u32) {
        for (name, draft) in &mut self.disk {
            if name.starts_with("deleted/") && draft.bytes.is_some() {
                draft.days += days;
                folder.age(name, draft.days);
            }
        }
    }

    fn edit(&mut self, parts: &Parts<'_>, id: &str, edit: Edit, stale: bool, mark: usize) {
        let active = name(id, false);
        let trash = self.last_deleted(id);
        let live = self.disk.get(&active).cloned();
        let deleted = trash.as_ref().map(|name| self.disk[name].clone());
        let known = self.known.get(id).cloned().unwrap_or_default();
        let before = parts.made.whole().rev;
        let on = match (stale, known.rev) {
            (true, 0) => before + 1,
            (true, rev) => rev - 1,
            (false, rev) => rev,
        };
        let save = match edit {
            Edit::Save(kind) => Some(Draft::new(kind, mark)),
            _ => None,
        };
        let discovered = live.as_ref().filter(|draft| {
            draft.kind.good()
                && known.live.as_ref().is_none_or(|was| !draft.same(was))
                && !matches!(edit, Edit::Undo)
        });
        let call = || match edit {
            Edit::Save(_) => {
                made::save(parts, id, save.as_ref().unwrap().text(), on).map(|saved| {
                    (
                        saved.id,
                        saved.rev,
                        Some(save.as_ref().unwrap().text().to_owned()),
                        None,
                    )
                })
            }
            Edit::Delete => made::delete(parts, id, on).map(|gone| {
                let name = gone_name(&gone);
                (gone.id, gone.rev, gone.text, Some(name))
            }),
            Edit::Undo => {
                made::restore(parts, id, on).map(|kept| (kept.id, kept.rev, kept.text, None))
            }
        };

        // A stale number and a protected file can each block an edit.
        if stale
            && (live
                .as_ref()
                .is_some_and(|draft| draft.kind.blocked().is_some())
                || deleted
                    .as_ref()
                    .is_some_and(|draft| draft.kind.blocked().is_some()))
        {
            return;
        }
        if matches!(edit, Edit::Undo) && (live.is_some() || known.live.is_some()) {
            if !stale {
                assert!(call().is_err(), "Undo replaced an occupied id");
                assert_eq!(parts.made.whole().rev, before);
            }
            return;
        }
        // Undo is defined for a known deletion or a file deleted before startup.
        if matches!(edit, Edit::Undo)
            && !stale
            && known.rev != 0
            && deleted.as_ref().is_some_and(|draft| {
                draft.kind.good() && known.deleted.as_ref().is_none_or(|was| !draft.same(was))
            })
        {
            return;
        }

        let refusal = if discovered.is_some() || stale {
            Some("changed")
        } else {
            match edit {
                Edit::Save(_) => live.as_ref().and_then(|draft| draft.kind.blocked()),
                Edit::Delete => live
                    .as_ref()
                    .and_then(|draft| draft.kind.blocked())
                    .or_else(|| (live.is_none() && known.live.is_none()).then_some("not-found")),
                Edit::Undo => match &deleted {
                    None => Some("not-found"),
                    Some(draft) if draft.kind == Kind::Damaged => Some("not-a-companion"),
                    Some(draft) => draft.kind.blocked(),
                },
            }
        };
        let answer = call();
        if let Some(code) = refusal {
            let error = no(answer, code);
            if let Some(draft) = discovered {
                let now = parts.made.now(id);
                assert!(now.rev > before);
                assert_eq!(
                    error["now"],
                    json!({ "id": id, "rev": now.rev, "text": draft.text() })
                );
                assert_eq!(now.text.as_deref(), Some(draft.text()));
                self.known.insert(
                    id.into(),
                    Known {
                        rev: now.rev,
                        live: Some(draft.clone()),
                        deleted: None,
                    },
                );
                if draft.kind != Kind::Companion {
                    self.screen.remove(id);
                }
            } else {
                assert_eq!(parts.made.whole().rev, before, "{error}");
                if stale
                    && !matches!(edit, Edit::Undo)
                    && live.as_ref().is_some_and(|draft| draft.kind.good())
                {
                    assert_eq!(error["now"]["rev"], known.rev);
                    assert_eq!(
                        error["now"]["text"],
                        json!(known.live.as_ref().map(Draft::text))
                    );
                }
            }
            return;
        }

        let (answered_id, rev, text, put_at) = answer.unwrap();
        assert_eq!(answered_id, id);
        assert!(
            rev > before && rev <= parts.made.whole().rev,
            "{before} -> {rev}"
        );
        let mut next = Known {
            rev,
            ..Known::default()
        };
        match edit {
            Edit::Save(_) => {
                let draft = save.unwrap();
                if let Some(aside) = live.filter(|was| {
                    was.kind == Kind::Damaged || (was.no_design() && !draft.no_design())
                }) {
                    self.quarantine(id, aside);
                }
                assert_eq!(text.as_deref(), Some(draft.text()));
                if draft.kind != Kind::Companion {
                    self.screen.remove(id);
                }
                self.disk.insert(active, draft.clone());
                next.live = Some(draft);
            }
            Edit::Delete => {
                assert!(text.is_none());
                self.disk.remove(&active);
                let mut draft = match (live, known.live) {
                    (Some(damaged), Some(was)) if damaged.kind == Kind::Damaged => {
                        self.quarantine(id, damaged);
                        was
                    }
                    (Some(draft), _) | (None, Some(draft)) => draft,
                    _ => unreachable!(),
                };
                draft.days = 0;
                self.disk.insert(put_at.unwrap(), draft.clone());
                next.deleted = Some(draft);
                if self.screen.remove(id) {
                    self.return_to_screen.insert(id.into());
                } else {
                    self.return_to_screen.remove(id);
                }
            }
            Edit::Undo => {
                let draft = self.disk.remove(&trash.unwrap()).unwrap();
                assert_eq!(text.as_deref(), Some(draft.text()));
                if self.return_to_screen.remove(id) && draft.kind == Kind::Companion {
                    self.screen.insert(id.into());
                }
                self.disk.insert(active, draft.clone());
                next.live = Some(draft);
            }
        }
        assert_eq!(parts.made.now(id).rev, rev);
        assert_eq!(
            parts.made.now(id).text.as_deref(),
            next.live.as_ref().map(Draft::text)
        );
        self.known.insert(id.into(), next);
    }

    fn switch(&mut self, parts: &Parts<'_>, id: &str, on: bool) {
        let before = parts.made.whole().rev;
        let result = panel::switch(parts, id, on);
        if self
            .known
            .get(id)
            .and_then(|known| known.live.as_ref())
            .is_some_and(|draft| draft.kind == Kind::Companion)
        {
            let answer = result.unwrap();
            let changed = if on {
                self.screen.insert(id.into())
            } else {
                self.screen.remove(id)
            };
            assert!(answer.companions.is_empty(), "no overlay page is attached");
            assert_eq!(parts.overlays.cast().into_iter().collect::<BTreeSet<_>>(), self.screen);
            assert_eq!(answer.rev, parts.made.whole().rev);
            assert!(answer.rev >= before);
            if changed {
                assert!(answer.rev > before);
            }
        } else {
            no(result, "not-found");
            assert_eq!(parts.made.whole().rev, before);
        }
    }
}

struct Random(u64);

impl Random {
    fn pick(&mut self, limit: usize) -> usize {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        (self.0 % limit as u64) as usize
    }

    fn step(&mut self) -> Step {
        let slot = self.pick(3);
        let stale = self.pick(5) == 0;
        match self.pick(20) {
            0..=4 => Step::Edit(
                Edit::Save(
                    [
                        Kind::Companion,
                        Kind::Companion,
                        Kind::Skin,
                        Kind::Animation,
                    ][self.pick(4)],
                ),
                slot,
                stale,
            ),
            5..=7 => Step::Edit(Edit::Delete, slot, stale),
            8..=10 => Step::Edit(Edit::Undo, slot, stale),
            11..=12 => Step::Screen(slot, self.pick(3) != 0),
            13..=17 => {
                let deleted = self.pick(2) == 0;
                let choices = [
                    None,
                    Some(Kind::Companion),
                    Some(Kind::Skin),
                    Some(Kind::Animation),
                    Some(Kind::Later),
                    Some(Kind::Unknown),
                    Some(Kind::Damaged),
                    Some(Kind::Large),
                    #[cfg(unix)]
                    Some(Kind::Unreadable),
                ];
                Step::Outside(slot, deleted, choices[self.pick(choices.len())])
            }
            18 => Step::Days([1, 15, 29, 31][self.pick(4)]),
            _ => Step::Start,
        }
    }
}

#[test]
fn the_two_folders_follow_the_model_across_edits_and_restarts() {
    const WORKERS: usize = 4;
    std::thread::scope(|scope| {
        for worker in 0..WORKERS {
            scope.spawn(move || {
                for seed in (1 + worker as u64..=300).step_by(WORKERS) {
                    sequence(seed);
                }
            });
        }
    });
}

fn sequence(seed: u64) {
    let mut random = Random(seed);
    let steps = (0..25)
        .map(|_| random.step())
        .chain([Step::Start])
        .collect::<Vec<_>>();
    let mut at = 0;
    let run = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        let folder = Folder::new();
        let mut model = Model::default();
        let timing = Duration::from_secs(3600);
        let settings = Settings::open(
            &folder.0,
            Timing {
                quiet: timing,
                at_most: timing,
                retry: timing,
            },
            Arc::new(|_| {}),
        )
        .settings;
        settings.set(cast::SAVED_KEY, "[]").unwrap();
        let panel = Panel::default();
        let companions = Companions(None);
        let mut overlays = Overlays::new(overlay::Config::from_env());
        let mut made = Some(model.start(&folder));
        for (index, step) in steps.iter().enumerate() {
            at = index;
            let parts = Parts {
                settings: &settings,
                overlays: &overlays,
                panel: &panel,
                made: made.as_ref().unwrap(),
                companions: &companions,
            };
            match *step {
                Step::Edit(edit, slot, stale) => model.edit(&parts, &id(slot), edit, stale, index),
                Step::Screen(slot, on) => model.switch(&parts, &id(slot), on),
                Step::Outside(slot, deleted, kind) => model.outside(
                    &folder,
                    name(&id(slot), deleted),
                    kind.map(|kind| Draft::new(kind, index)),
                ),
                Step::Days(days) => model.days(&folder, days),
                Step::Start => {
                    drop(made.take());
                    let opened = model.start(&folder);
                    overlays = Overlays::new(overlay::Config::from_env());
                    let saved = settings.get(cast::SAVED_KEY).unwrap();
                    let requested: Vec<Option<String>> = serde_json::from_str(&saved).unwrap();
                    model.screen = requested
                        .into_iter()
                        .flatten()
                        .filter(|id| {
                            model.known.get(id).is_some_and(|known| {
                                known.live.as_ref().unwrap().kind == Kind::Companion
                            })
                        })
                        .collect();
                    let restored = cast::restore(Some(&saved), |id| companions.has(&opened, id));
                    for id in restored.into_iter().filter(|id| id.starts_with("my-")) {
                        overlays.set_on_screen(&id, true, |_, _| {});
                    }
                    made = Some(opened);
                }
            }
            model.check(&folder);
            assert_eq!(
                overlays.cast().into_iter().collect::<BTreeSet<_>>(),
                model.screen
            );
        }
    }));
    if let Err(cause) = run {
        eprintln!("Seed {seed}. Steps through failure: {:#?}", &steps[..=at]);
        std::panic::resume_unwind(cause);
    }
}

#[test]
fn envelope_forms_keep_or_quarantine_the_original_bytes() {
    let deep = format!(
        r#"{{"format":"companion","version":1,"design":{}0{}}}"#,
        "[".repeat(4096),
        "]".repeat(4096)
    );
    let numbers = [
        ("1", ""),
        ("1.0", ""),
        ("1e0", ""),
        ("1E+00", ""),
        ("10e-1", ""),
        ("0.1e+1", ""),
        ("1.00000000000000001", ""),
        ("2.000e0", "newer"),
        ("1e400", "newer"),
        ("9e999999", "newer"),
        ("0", "damaged"),
        ("-0", "damaged"),
        ("-1", "damaged"),
        ("-1e400", "damaged"),
        ("1e-400", "damaged"),
        ("1.5", "damaged"),
        ("2.5e0", "damaged"),
        ("01", "damaged"),
        ("+1", "damaged"),
        (".1", "damaged"),
        ("1.", "damaged"),
        ("\"1\"", "damaged"),
        ("true", "damaged"),
        ("false", "damaged"),
        ("null", "damaged"),
        ("[]", "damaged"),
        ("{}", "damaged"),
    ];
    let mut cases = numbers
        .into_iter()
        .map(|(number, result)| {
            (
                format!(r#"{{"format":"companion","version":{number}}}"#).into_bytes(),
                result,
            )
        })
        .collect::<Vec<_>>();
    let formats = [
        (r#""companion""#, ""),
        (r#""comp\u0061nion""#, ""),
        (r#""companion-skin""#, ""),
        (r#""companion-animation""#, ""),
        (r#""-""#, "newer"),
        (r#""a""#, "newer"),
        (r#""abcdefghijklmnopqrstuvwxyzabcdef""#, "newer"),
        (r#""abcdefghijklmnopqrstuvwxyzabcdefg""#, "damaged"),
        (r#""""#, "damaged"),
        (r#""Companion""#, "damaged"),
        (r#""companion2""#, "damaged"),
        (r#""companion_skin""#, "damaged"),
        (r#""companion ""#, "damaged"),
        (r#""café""#, "damaged"),
        (r#""companion\u0000""#, "damaged"),
        (r#""\uD800""#, "damaged"),
        ("null", "damaged"),
        ("false", "damaged"),
        ("true", "damaged"),
        ("1", "damaged"),
        ("[]", "damaged"),
        ("{}", "damaged"),
    ];
    cases.extend(formats.into_iter().map(|(format, result)| {
        (
            format!(r#"{{"format":{format},"version":1}}"#).into_bytes(),
            result,
        )
    }));
    let envelopes = [
        (r#"{"\u0066ormat":"companion","versio\u006e":1}"#, ""),
        (
            r#"{"version":1,"format":"companion","design":{"a":1,"\u0061":2}}"#,
            "",
        ),
        (
            r#"{"version":1,"format":"companion","source":false,"design":null}"#,
            "",
        ),
        (
            r#"{"format":"companion","format":"companion","version":1}"#,
            "damaged",
        ),
        (
            r#"{"format":"companion","\u0066ormat":"companion","version":1}"#,
            "damaged",
        ),
        (
            r#"{"format":"companion","version":1,"version":2}"#,
            "damaged",
        ),
        (
            r#"{"format":"companion","version":1,"versio\u006e":1}"#,
            "damaged",
        ),
        (
            r#"{"format":"companion","version":1,"a":0,"\u0061":0}"#,
            "damaged",
        ),
        (
            r#"{"format":"companion","version":1,"🦊":0,"\ud83e\udd8a":0}"#,
            "damaged",
        ),
        (
            r#"{"format":"companion-story","version":2,"a":0,"a":0}"#,
            "damaged",
        ),
        (
            r#"{"format":"companion","version":1,"source":0,"\u0073ource":1}"#,
            "damaged",
        ),
        (r#"{"version":1}"#, "damaged"),
        (r#"{"format":"companion"}"#, "damaged"),
        ("null", "damaged"),
        ("[]", "damaged"),
        ("true", "damaged"),
        ("1", "damaged"),
        ("\"text\"", "damaged"),
        ("", "damaged"),
        (&deep, "damaged"),
    ];
    cases.extend(
        envelopes
            .into_iter()
            .map(|(text, result)| (text.as_bytes().to_vec(), result)),
    );
    cases.push((
        b"{\"format\":\"companion\",\"version\":1,\"note\":\"\xff\"}".to_vec(),
        "damaged",
    ));

    let folder = Folder::new();
    let mut expected = BTreeMap::new();
    for (slot, (bytes, result)) in cases.iter().enumerate() {
        let id = id(slot);
        folder.write(&name(&id, false), bytes);
        let path = if *result == "damaged" {
            format!("{id}.damaged.json")
        } else {
            name(&id, false)
        };
        expected.insert(path, Some(bytes.clone()));
    }
    let made = folder.open();
    same_files(&folder, &expected);
    let problems = made
        .problems()
        .into_iter()
        .map(|p| (p.id, json!(p.problem)))
        .collect::<BTreeMap<_, _>>();
    for (slot, (bytes, result)) in cases.iter().enumerate() {
        let id = id(slot);
        if result.is_empty() {
            assert_eq!(
                made.now(&id).text.as_deref().map(str::as_bytes),
                Some(bytes.as_slice()),
                "{id}"
            );
            assert!(!problems.contains_key(&id));
        } else {
            assert_eq!(
                problems.get(&id),
                Some(&json!(result)),
                "{id}: {}",
                String::from_utf8_lossy(bytes)
            );
            assert!(made.now(&id).text.is_none());
        }
    }

    let count = cases.len();
    for (slot, (bytes, result)) in cases.into_iter().enumerate() {
        let Ok(text) = std::str::from_utf8(&bytes) else {
            continue;
        };
        let target = id(count + slot);
        let on = made.save(&target, SKIN, 0, |_| {}).unwrap().rev;
        expected.insert(name(&target, false), Some(SKIN.as_bytes().to_vec()));
        let answer = made.save(&target, text, on, |change| {
            assert!(result.is_empty(), "refused text announced: {change:?}");
        });
        if result.is_empty() {
            answer.unwrap();
            expected.insert(name(&target, false), Some(bytes));
        } else {
            no(
                answer,
                if result == "newer" {
                    "newer"
                } else {
                    "not-a-companion"
                },
            );
            assert_eq!(made.now(&target).rev, on);
        }
        same_files(&folder, &expected);
    }
    let reopened = folder.open();
    for slot in 0..count * 2 {
        assert_eq!(reopened.now(&id(slot)).text, made.now(&id(slot)).text);
    }
    same_files(&folder, &expected);
}

#[test]
fn overlays_lose_only_the_top_level_source() {
    let folder = Folder::new();
    let made = folder.open();
    let cases = [
        (r#"{"source":{"notes":"first"},"format":"companion","version":1,"keep":"é"}"#,
         r#"{"format":"companion","version":1,"keep":"é"}"#),
        (r#"{"format":"companion-skin","version":1,"source":["last"]}"#,
         r#"{"format":"companion-skin","version":1}"#),
        (r#"{"format":"companion-animation","source":null,"version":1,"data":{"source":"nested"}}"#,
         r#"{"format":"companion-animation","version":1,"data":{"source":"nested"}}"#),
        (" \n{\t\"version\" : 1.0 , \"format\":\"companion\",\"data\" : {\"source\": 4},\"\\u0073ource\" \t:\n[1, 2]}\r\n",
         " \n{\t\"version\" : 1.0 , \"format\":\"companion\",\"data\" : {\"source\": 4}}\r\n"),
        (r#"{"format":"companion","version":1,"data":{"source":"only nested","text":"source"}} "#,
         r#"{"format":"companion","version":1,"data":{"source":"only nested","text":"source"}} "#),
    ];
    for (slot, (full, stripped)) in cases.into_iter().enumerate() {
        let id = id(slot);
        let saved = made
            .save(&id, full, 0, |event| match event {
                Change::Saved {
                    id: heard,
                    text,
                    shown,
                    ..
                } => {
                    assert_eq!((heard, text, shown), (id.as_str(), full, Some(stripped)));
                    assert_eq!(
                        fs::read(folder.at(&name(&id, false))).unwrap(),
                        full.as_bytes()
                    );
                }
                other => panic!("unexpected event {other:?}"),
            })
            .unwrap();
        assert_eq!(
            made.shown().files.iter().find(|f| f.id == id).unwrap().text,
            stripped
        );
        if slot == 0 {
            let edit = full.replace("first", "new source only");
            let mut heard = false;
            made.save(&id, &edit, saved.rev, |event| {
                heard = true;
                assert!(matches!(event, Change::Saved { text, shown: None, .. } if text == edit));
            })
            .unwrap();
            assert!(heard, "settings did not hear the source edit");
            check_restart(&folder, &id, &edit);
        } else {
            check_restart(&folder, &id, full);
        }
    }
    let before = folder.snapshot();
    // With no envelope at all, this source-only object must not reach an overlay.
    no(
        made.save(&id(6), r#"{"source":{}}"#, 0, quiet),
        "not-a-companion",
    );
    same_files(&folder, &before);
}

#[test]
fn a_file_one_byte_over_is_never_replaced_or_moved() {
    let folder = Folder::new();
    let made = folder.open();
    let id = id(0);
    let under = sized(FILE - 1);
    let exact = sized(FILE);
    let over = sized(FILE + 1);
    let first = made.save(&id, &under, 0, |_| {}).unwrap();
    check_restart(&folder, &id, &under);
    let second = made.save(&id, &exact, first.rev, |_| {}).unwrap();
    check_restart(&folder, &id, &exact);
    let before = folder.snapshot();
    no(made.save(&id, &over, second.rev, quiet), "too-big");
    same_files(&folder, &before);

    folder.write(&name(&id, false), &over);
    let before = folder.snapshot();
    no(made.save(&id, &under, second.rev, quiet), "newer");
    no(made.delete(&id, second.rev, quiet), "newer");
    assert_eq!(made.whole().rev, second.rev);
    drop(made);
    let reopened = folder.open();
    assert!(reopened.whole().files.is_empty());
    assert_eq!(json!(reopened.problems()[0].problem), "too-big");
    same_files(&folder, &before);
}

fn room_edges(limit: usize, code: &str, problem: &str, load: impl Fn(&Folder), edge: String) {
    let folder = Folder::new();
    load(&folder);
    let made = folder.open();
    let target = id(limit);
    let spill = id(limit + 1);
    let last = id(limit - 1);
    let filled = folder.snapshot();
    let accepted = made.save(&target, &edge, 0, |_| {}).unwrap();
    check_restart(&folder, &target, &edge);
    let full = folder.snapshot();
    no(made.save(&spill, COMPANION, 0, quiet), code);
    same_files(&folder, &full);
    assert_eq!(made.whole().rev, accepted.rev);

    let gone = made.delete(&target, accepted.rev, |_| {}).unwrap();
    let mut deleted = filled;
    deleted.insert(gone_name(&gone), Some(edge.as_bytes().to_vec()));
    same_files(&folder, &deleted);
    let other = made.save(&spill, &edge, 0, |_| {}).unwrap();
    deleted.insert(name(&spill, false), Some(edge.as_bytes().to_vec()));
    no(made.restore(&target, gone.rev, quiet), code);
    same_files(&folder, &deleted);
    made.delete(&spill, other.rev, |_| {}).unwrap();
    let restored = made.restore(&target, gone.rev, |_| {}).unwrap();
    assert_eq!(restored.text.as_deref(), Some(edge.as_str()));
    check_restart(&folder, &target, &edge);

    // One more entry appears outside the app. It stays taken after startup.
    folder.write(&name(&spill, false), COMPANION);
    let over = folder.snapshot();
    let reopened = folder.open();
    assert_eq!(reopened.now(&target).text.as_deref(), Some(edge.as_str()));
    assert_eq!(
        reopened
            .problems()
            .iter()
            .map(|p| (&p.id, json!(p.problem)))
            .collect::<Vec<_>>(),
        [(&spill, json!(problem))]
    );
    no(reopened.save(&spill, COMPANION, 0, quiet), code);
    same_files(&folder, &over);
    let gone = reopened.delete(&spill, 0, |_| {}).unwrap();
    assert_eq!(gone.text, None);
    assert_eq!(
        fs::read(folder.at(&gone_name(&gone))).unwrap(),
        COMPANION.as_bytes()
    );
    assert!(!folder.at(&name(&spill, false)).exists());
    assert!(reopened.now(&last).text.is_some());
    check_restart(&folder, &target, &edge);
}

#[test]
fn count_edge_includes_external_files_and_undo_needs_room() {
    room_edges(
        COUNT - 1,
        "too-many",
        "too-many",
        |folder| {
            for slot in 0..COUNT - 1 {
                folder.write(&name(&id(slot), false), COMPANION);
            }
        },
        COMPANION.into(),
    );
}

#[test]
fn total_edge_counts_replacement_bytes_and_undo_needs_room() {
    room_edges(
        TOTAL / FILE - 1,
        "too-much",
        "too-much",
        |folder| {
            let text = sized(FILE);
            for slot in 0..TOTAL / FILE - 1 {
                folder.write(&name(&id(slot), false), &text);
            }
        },
        sized(FILE),
    );

    let folder = Folder::new();
    let full = sized(FILE);
    let last = TOTAL / FILE - 1;
    for slot in 0..last {
        folder.write(&name(&id(slot), false), &full);
    }
    let room = 4096;
    folder.write(&name(&id(last), false), sized(FILE - room));
    let made = folder.open();
    let extra = id(last + 1);
    let below = made.save(&extra, &sized(room - 1), 0, |_| {}).unwrap();
    check_restart(&folder, &extra, &sized(room - 1));
    let exact = made.save(&extra, &sized(room), below.rev, |_| {}).unwrap();
    let before = folder.snapshot();
    no(
        made.save(&extra, &sized(room + 1), exact.rev, quiet),
        "too-much",
    );
    same_files(&folder, &before);

    // The external edit crosses only the combined limit.
    folder.write(&name(&extra, false), sized(room + 1));
    let before = folder.snapshot();
    drop(made);
    let reopened = folder.open();
    assert_eq!(json!(reopened.problems()[0].problem), "too-much");
    assert_eq!(reopened.problems()[0].id, extra);
    same_files(&folder, &before);
}

#[test]
fn a_delete_leaves_what_it_does_not_know_among_the_deleted_also_when_it_uses_the_text_in_memory() {
    // Whether it moves a file or writes from memory.
    let active = [Some(COMPANION), None, Some("{broken")];
    let protected = [LATER, UNKNOWN, &sized(FILE + 1)];
    for live in active {
        for trash in protected {
            let folder = Folder::new();
            let id = id(0);
            let made = folder.open();
            let saved = made.save(&id, COMPANION, 0, |_| {}).unwrap();
            let path = name(&id, false);
            match live {
                Some(text) => folder.write(&path, text),
                None => fs::remove_file(folder.at(&path)).unwrap(),
            }
            folder.write(&name(&id, true), trash);
            let removed = made.delete(&id, saved.rev, |_| {}).unwrap();
            assert!(removed.rev > saved.rev);
            let files = folder.snapshot();
            assert_eq!(files[&name(&id, true)].as_deref(), Some(trash.as_bytes()));
            assert_eq!(
                files[&gone_name(&removed)].as_deref(),
                Some(COMPANION.as_bytes())
            );
            let back = made.restore(&id, removed.rev, |_| {}).unwrap();
            assert_eq!(back.text.as_deref(), Some(COMPANION));
            check_restart(&folder, &id, COMPANION);
            if live == Some("{broken") {
                assert_eq!(
                    fs::read(folder.at(&format!("{id}.damaged.json"))).unwrap(),
                    b"{broken"
                );
            }
        }
    }
}

#[cfg(unix)]
#[test]
fn a_file_that_can_be_opened_only_after_permissions_change_is_left_in_place() {
    let folder = Folder::new();
    let id = id(0);
    let made = folder.open();
    let saved = made.save(&id, COMPANION, 0, |_| {}).unwrap();
    folder.write(&name(&id, true), SKIN);
    for deleted in [false, true] {
        let path = folder.at(&name(&id, deleted));
        let before = folder.snapshot();
        let held = crate::settings::testing::Locked::new(&path);
        if File::open(&path).is_ok() {
            eprintln!("file permission check requires an unprivileged test process");
            return;
        }
        if deleted {
            // One among the deleted is in nobody's way.
            let gone = made.delete(&id, saved.rev, |_| {}).unwrap();
            drop(held);
            let mut expected = before;
            let whole = expected.remove(&name(&id, false)).unwrap();
            expected.insert(gone_name(&gone), whole);
            same_files(&folder, &expected);
        } else {
            no(made.delete(&id, saved.rev, quiet), "write-failed");
            no(made.save(&id, ANIMATION, saved.rev, quiet), "write-failed");
            drop(held);
            same_files(&folder, &before);
        }
    }
}

#[test]
fn old_deleted_files_purge_by_their_envelope_and_a_fresh_delete_resets_age() {
    let folder = Folder::new();
    let large = sized(FILE + 1);
    let cases: [(&[u8], bool); 8] = [
        (COMPANION.as_bytes(), true),
        (SKIN.as_bytes(), true),
        (ANIMATION.as_bytes(), true),
        (b"\xff", true),
        (b"", true),
        (LATER.as_bytes(), false),
        (UNKNOWN.as_bytes(), false),
        (large.as_bytes(), false),
    ];
    let mut expected = BTreeMap::new();
    for (slot, (bytes, purged)) in cases.into_iter().enumerate() {
        let old = name(&id(slot), true);
        let fresh = name(&id(slot + cases.len()), true);
        folder.write(&old, bytes);
        folder.age(&old, 31);
        folder.write(&fresh, bytes);
        folder.age(&fresh, 29);
        if !purged {
            expected.insert(old, Some(bytes.to_vec()));
        }
        expected.insert(fresh, Some(bytes.to_vec()));
    }
    let active = id(cases.len() * 2);
    folder.write(&name(&active, false), COMPANION);
    folder.age(&name(&active, false), 60);
    let made = folder.open_noted();
    expected.insert(name(&active, false), Some(COMPANION.as_bytes().to_vec()));
    same_files(&folder, &expected);
    let gone = made.delete(&active, made.now(&active).rev, |_| {}).unwrap();
    assert!(gone.text.is_none());
    expected.remove(&name(&active, false));
    expected.insert(gone_name(&gone), Some(COMPANION.as_bytes().to_vec()));
    drop(made);
    let reopened = folder.open();
    same_files(&folder, &expected);
    no(reopened.restore(&active, gone.rev, quiet), "changed");
    same_files(&folder, &expected);
    let back = reopened.restore(&active, 0, |_| {}).unwrap();
    assert_eq!(back.text.as_deref(), Some(COMPANION));
    check_restart(&folder, &active, COMPANION);
}

#[test]
fn beyond_count_only_known_and_damaged_entries_can_be_deleted() {
    let folder = Folder::new();
    for slot in 0..COUNT {
        folder.write(&name(&id(slot), false), COMPANION);
    }
    for (offset, text) in [LATER, UNKNOWN, SKIN, "{damaged"].into_iter().enumerate() {
        folder.write(&name(&id(COUNT + offset), false), text);
    }
    let made = folder.open();
    let mut expected = folder.snapshot();
    for (offset, text) in [LATER, UNKNOWN, SKIN, "{damaged"].into_iter().enumerate() {
        let id = id(COUNT + offset);
        if offset < 2 {
            no(made.delete(&id, 0, quiet), "newer");
        } else {
            let gone = made.delete(&id, 0, |_| {}).unwrap();
            assert!(gone.text.is_none());
            expected.remove(&name(&id, false));
            expected.insert(gone_name(&gone), Some(text.as_bytes().to_vec()));
        }
        same_files(&folder, &expected);
    }
    drop(made);
    drop(folder.open());
    same_files(&folder, &expected);
}

#[test]
fn external_text_is_announced_before_a_retry_can_replace_or_delete_it() {
    let folder = Folder::new();
    let made = folder.open();
    for (slot, known, delete) in [
        (0, true, false),
        (1, true, true),
        (2, false, false),
        (3, false, true),
    ] {
        let id = id(slot);
        let on = if known {
            made.save(&id, COMPANION, 0, |_| {}).unwrap().rev
        } else {
            0
        };
        folder.write(&name(&id, false), SKIN);
        let before = folder.snapshot();
        let mut heard = None;
        let tell = |event: Change<'_>| match event {
            Change::Saved {
                id: heard_id,
                rev,
                text,
                shown,
            } => {
                assert_eq!((heard_id, text, shown), (id.as_str(), SKIN, Some(SKIN)));
                heard = Some(rev);
            }
            other => panic!("unexpected event {other:?}"),
        };
        let error = if delete {
            no(made.delete(&id, on, tell), "changed")
        } else {
            no(made.save(&id, ANIMATION, on, tell), "changed")
        };
        let rev = heard.expect("the page did not hear about filesystem changes");
        assert!(rev > on);
        assert_eq!(error["now"], json!({ "id": id, "rev": rev, "text": SKIN }));
        same_files(&folder, &before);
        if delete {
            let gone = made.delete(&id, rev, |_| {}).unwrap();
            assert!(gone.rev > rev);
            assert_eq!(
                fs::read(folder.at(&gone_name(&gone))).unwrap(),
                SKIN.as_bytes()
            );
            assert!(!folder.at(&name(&id, false)).exists());
        } else {
            made.save(&id, ANIMATION, rev, |_| {}).unwrap();
            check_restart(&folder, &id, ANIMATION);
        }
    }
}

#[test]
fn a_byte_order_mark_cannot_make_a_draft_disappear() {
    let folder = Folder::new();
    let id = id(0);
    let active = name(&id, false);
    let marked = format!("\u{feff}{COMPANION}");
    folder.write(&active, &marked);
    let made = folder.open();
    let place = if let Some(text) = made.now(&id).text {
        assert_eq!(text, marked);
        active
    } else {
        let problems = made.problems();
        assert_eq!(problems.len(), 1);
        assert_eq!(problems[0].id, id);
        assert_eq!(json!(problems[0].problem), "damaged");
        assert!(!folder.at(&active).exists());
        problems[0].file.clone()
    };
    assert_eq!(
        folder.snapshot(),
        BTreeMap::from([(place, Some(marked.into_bytes()))])
    );
}

#[test]
fn an_undo_is_done_also_when_who_is_on_screen_cannot_be_saved() {
    let folder = Folder::new();
    let id = id(0);
    let settings = Settings::open(&folder.0, Timing::default(), Arc::new(|_| {})).settings;
    let made = folder.open();
    let overlays = Overlays::new(overlay::Config::from_env());
    let panel = Panel::default();
    let companions = Companions(None);
    let parts = Parts {
        settings: &settings,
        overlays: &overlays,
        panel: &panel,
        made: &made,
        companions: &companions,
    };
    let saved = made::save(&parts, &id, COMPANION, 0).unwrap();
    panel::switch(&parts, &id, true).unwrap();
    let gone = made::delete(&parts, &id, saved.rev).unwrap();
    crate::settings::block_writes(&folder.0, true);
    let error = no(made::restore(&parts, &id, gone.rev), "list-not-saved");
    crate::settings::block_writes(&folder.0, false);
    // The answer says what is there now: the file is back, and stays back.
    assert_eq!(
        error["now"],
        json!({ "id": id, "rev": made.now(&id).rev, "text": COMPANION })
    );
    assert!(error["now"]["rev"].as_u64().unwrap() > gone.rev);
    assert_eq!(overlays.cast(), [id.clone()]);
    assert_eq!(
        folder.snapshot().keys().collect::<Vec<_>>(),
        [&name(&id, false)]
    );
    drop(made);
    check_restart(&folder, &id, COMPANION);
}

#[test]
fn an_old_deletion_number_cannot_restore_a_second_deletion() {
    let folder = Folder::new();
    let made = folder.open();
    let id = id(0);
    let original = made.save(&id, COMPANION, 0, |_| {}).unwrap();
    let gone = made.delete(&id, original.rev, |_| {}).unwrap();
    let back = made.restore(&id, gone.rev, |_| {}).unwrap();
    let newer = made.save(&id, SKIN, back.rev, |_| {}).unwrap();
    let gone_again = made.delete(&id, newer.rev, |_| {}).unwrap();
    let order = [original.rev, gone.rev, back.rev, newer.rev, gone_again.rev];
    assert!(order.windows(2).all(|pair| pair[0] < pair[1]));

    let before = folder.snapshot();
    no(made.restore(&id, gone.rev, quiet), "changed");
    no(made.save(&id, COMPANION, newer.rev, quiet), "changed");
    same_files(&folder, &before);
    assert_eq!(made.whole().rev, gone_again.rev);
    let latest = made.restore(&id, gone_again.rev, |_| {}).unwrap();
    assert_eq!(latest.text.as_deref(), Some(SKIN));
    assert!(latest.rev > gone_again.rev);
    check_restart(&folder, &id, SKIN);
}

#[test]
fn startup_filters_a_saved_cast_even_without_the_builtin_list() {
    let folder = Folder::new();
    let cases = [COMPANION, SKIN, ANIMATION, LATER, UNKNOWN, "{damaged"];
    let mut ids = Vec::new();
    for (slot, text) in cases.into_iter().enumerate() {
        let id = id(slot);
        folder.write(&name(&id, false), text);
        ids.push(id);
    }
    ids.push(id(cases.len()));
    let saved = cast::saved(&ids);
    let made = folder.open();
    assert_eq!(
        cast::restore(Some(&saved), |id| Companions(None).has(&made, id)),
        [id(0)]
    );
}

#[test]
fn undo_checks_what_is_in_each_folder_before_it_moves_any_bytes() {
    let over = sized(FILE + 1);
    let active = [
        None,
        Some(COMPANION),
        Some(UNKNOWN),
        Some(LATER),
        Some(over.as_str()),
        Some("{broken"),
    ];
    let deleted = [
        None,
        Some(SKIN),
        Some(UNKNOWN),
        Some(LATER),
        Some(over.as_str()),
        Some("{broken"),
    ];
    for live in active {
        for trash in deleted {
            let folder = Folder::new();
            let id = id(0);
            let active_path = name(&id, false);
            let trash_path = name(&id, true);
            if let Some(text) = trash {
                folder.write(&trash_path, text);
            }
            let made = folder.open();
            if let Some(text) = live {
                folder.write(&active_path, text);
            }
            let mut expected = folder.snapshot();
            let result = made.restore(&id, 0, |_| {});
            match (live, trash) {
                (Some(_), _) => assert!(result.is_err(), "Undo overwrote {live:?} with {trash:?}"),
                (None, None) => {
                    no(result, "not-found");
                }
                (None, Some(SKIN)) => {
                    assert_eq!(result.unwrap().text.as_deref(), Some(SKIN));
                    let exact = expected.remove(&trash_path).unwrap();
                    expected.insert(active_path, exact);
                }
                (None, Some("{broken")) => {
                    no(result, "not-a-companion");
                }
                (None, Some(_)) => {
                    no(result, "newer");
                }
            }
            same_files(&folder, &expected);
        }
    }
}

#[test]
fn a_skin_in_deleted_cannot_return_to_a_companions_place_on_screen() {
    let folder = Folder::new();
    let id = id(0);
    let settings = Settings::open(&folder.0, Timing::default(), Arc::new(|_| {})).settings;
    let made = folder.open();
    let overlays = Overlays::new(overlay::Config::from_env());
    let panel = Panel::default();
    let companions = Companions(None);
    let parts = Parts {
        settings: &settings,
        overlays: &overlays,
        panel: &panel,
        made: &made,
        companions: &companions,
    };
    let saved = made::save(&parts, &id, COMPANION, 0).unwrap();
    panel::switch(&parts, &id, true).unwrap();
    let gone = made::delete(&parts, &id, saved.rev).unwrap();
    folder.write(&gone_name(&gone), SKIN);
    let mut expected = folder.snapshot();
    if let Ok(back) = made::restore(&parts, &id, gone.rev) {
        assert_eq!(back.text.as_deref(), Some(SKIN));
        let exact = expected.remove(&gone_name(&gone)).unwrap();
        expected.insert(name(&id, false), exact);
        check_restart(&folder, &id, SKIN);
    }
    assert!(overlays.cast().is_empty());
    same_files(&folder, &expected);
}

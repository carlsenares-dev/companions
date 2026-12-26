//! The apps installed on this computer, the parts both systems share: which of them count, what each one is called and
//! by which files it is known, and which places may be looked at, in functions that take plain data. The system modules
//! find them (`macos/installed.rs`, `windows_apps/start_menu.rs`), `crate::installed` gives them to the settings window.
//!
//! Nothing here may reach out to a network share: a place is asked about (`without_links`) before anything looks at it.

use std::collections::HashMap;
use std::path::{Component, Path, PathBuf};

/// An app as its system module found it.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct InstalledApp {
    /// What `installed_icon` finds it by: the bundle's path on macOS, its name in the Start menu's list on Windows.
    /// It stays in the app.
    pub place: String,
    /// As Finder and the Start menu show it.
    pub name: String,
    /// What it says it is (`public.app-category.music`; macOS only).
    pub category: Option<String>,
    /// The names of the files that stand for it: `Safari.app`; `Slack.lnk` and `slack.exe`.
    pub files: Vec<String>,
    /// Entries of one name with the same one are one app: the bundle's identifier; the program's file.
    pub same: Option<String>,
}

/// Each app once, sorted by name without regard to case. Of two entries for one app the first stays, and the files of both
/// stand for it.
pub fn in_order(found: Vec<InstalledApp>) -> Vec<InstalledApp> {
    let mut apps: Vec<InstalledApp> = Vec::with_capacity(found.len());
    let (mut places, mut sames) = (HashMap::new(), HashMap::new());
    for app in found {
        let same = app.same.as_ref().map(|same| (app.name.to_lowercase(), same.to_lowercase()));
        let at = places.get(&app.place).or_else(|| sames.get(same.as_ref()?)).copied();
        let at = match at {
            Some(at) => {
                let known: &mut InstalledApp = &mut apps[at];
                for file in app.files {
                    if !known.files.iter().any(|known| known.eq_ignore_ascii_case(&file)) {
                        known.files.push(file);
                    }
                }
                at
            }
            None => {
                places.insert(app.place.clone(), apps.len());
                apps.push(app);
                apps.len() - 1
            }
        };
        if let Some(same) = same {
            sames.entry(same).or_insert(at);
        }
    }
    apps.sort_by_cached_key(|app| (app.name.to_lowercase(), app.name.clone()));
    apps
}

/// Whether this identifier is ours: this copy's (`own`), the app's, or that of a copy built from the source.
pub(super) fn is_ours(identifier: &str, own: &str) -> bool {
    let plain = |of: &str| {
        let of = of.to_ascii_lowercase();
        of.strip_suffix(crate::identity::DEV_SUFFIX).map(str::to_string).unwrap_or(of)
    };
    !own.is_empty() && plain(identifier) == plain(own)
}

/// More links than this on the way to one file lead in a circle.
const MOST_LINKS: usize = 40;

/// `path` without the links in it, whether or not there is something at its end. Every place on the way, also the ones a
/// link leads to, is asked about first (`may`), and only then is it looked whether it is a link (`link`). None when one
/// may not be looked at.
pub(super) fn without_links(path: &Path, may: impl Fn(&Path) -> bool, link: impl Fn(&Path) -> Option<PathBuf>) -> Option<PathBuf> {
    let parts = |of: &Path| -> Vec<PathBuf> { of.components().rev().map(|part| PathBuf::from(part.as_os_str())).collect() };
    let (mut real, mut to_go, mut links) = (PathBuf::new(), parts(path), 0);
    while let Some(part) = to_go.pop() {
        match part.components().next() {
            None | Some(Component::CurDir) => {}
            // (A drive or a share: what was before it doesn't count any more. The share itself is one that is looked at, too.)
            Some(Component::Prefix(_)) => {
                real = part;
                if !may(&real) {
                    return None;
                }
            }
            Some(Component::RootDir) => real.push(&part),
            Some(Component::ParentDir) => drop(real.pop()),
            Some(Component::Normal(_)) => {
                real.push(&part);
                if !may(&real) {
                    return None;
                }
                if let Some(target) = link(&real) {
                    links += 1;
                    if links > MOST_LINKS {
                        return None;
                    }
                    real.pop();
                    to_go.extend(parts(&target));
                }
            }
        }
    }
    Some(real)
}

// ---------- macOS ----------

/// Which places on a Mac may be looked at for its apps.
#[cfg(target_os = "macos")]
pub(super) struct Places {
    /// The person's own folder for apps, `~/Applications`.
    own_apps: Option<PathBuf>,
    /// Folders of persons.
    persons: Vec<PathBuf>,
    /// Where disks that aren't the Mac's own are mounted, and what the system mounts when somebody looks.
    others: Vec<PathBuf>,
}

#[cfg(target_os = "macos")]
impl Places {
    /// `others`: every place where something is mounted that isn't one of the Mac's own disks.
    pub fn new(home: Option<&Path>, others: impl IntoIterator<Item = PathBuf>) -> Places {
        let home = home.map(plain);
        Places {
            own_apps: home.as_ref().map(|home| home.join("applications")),
            persons: home.into_iter().chain([PathBuf::from("/users")]).collect(),
            others: others.into_iter().map(|at| plain(&at)).chain(["/volumes", "/network", "/net"].map(PathBuf::from)).collect(),
        }
    }

    /// Not on a network share, nor on a disk that comes and goes, and nothing of a person's but their own folder for apps:
    /// macOS asks the person before an app may look into Documents, Downloads, the Desktop or an outer disk.
    pub fn may(&self, path: &Path) -> bool {
        let path = plain(path);
        let is_own = self.own_apps.as_ref().is_some_and(|apps| path.starts_with(apps) || apps.starts_with(&path));
        !self.others.iter().any(|other| path.starts_with(other)) && (is_own || !self.persons.iter().any(|person| path.starts_with(person)))
    }
}

/// A path to compare: a Mac's disks don't tell capital letters apart, and what is on the data volume is also there under
/// that volume's own name.
#[cfg(target_os = "macos")]
pub(super) fn plain(path: &Path) -> PathBuf {
    let path = PathBuf::from(path.to_string_lossy().to_lowercase());
    match path.strip_prefix("/system/volumes/data") {
        Ok(rest) => Path::new("/").join(rest),
        Err(_) => path,
    }
}

/// An app's name without the ending of its file: Finder shows that when a person wants to see endings (`shown`: what
/// Finder shows, `file`: the bundle's own name).
#[cfg(target_os = "macos")]
pub(super) fn app_name(shown: &str, file: &str) -> String {
    let plain = |name: &str| {
        let name = name.trim();
        let end = name.len().saturating_sub(".app".len());
        let ends = name.get(end..).is_some_and(|ending| ending.eq_ignore_ascii_case(".app"));
        name[..if ends { end } else { name.len() }].trim().to_string()
    };
    Some(plain(shown)).filter(|name| !name.is_empty()).unwrap_or_else(|| plain(file))
}

// ---------- Windows ----------

/// An entry of the Start menu's list, as Windows gives it.
#[cfg(any(windows, test))]
#[derive(Clone, Debug, Default)]
pub(super) struct Entry {
    /// As the Start menu shows it.
    pub name: String,
    /// Its name in the list: an app's identifier, or the file or address it opens (known folders as `{...}\Slack\slack.exe`).
    pub id: String,
    /// The file its link opens, and what it says to it. Empty for an app from the Store.
    pub target: String,
    pub arguments: String,
}

/// Endings of files that are read, not programs.
#[cfg(any(windows, test))]
const PAGES: [&str; 17] =
    ["chm", "doc", "docx", "gif", "hlp", "htm", "html", "jpg", "log", "md", "mht", "pdf", "png", "rtf", "txt", "url", "xml"];

/// The app an entry of the Start menu's list is, or None: a page, a document, an uninstaller, our own app (`own`: this copy's
/// identifier, `program`: its file) or one in a place that may not be looked at (`may`).
#[cfg(any(windows, test))]
pub(super) fn app_of(entry: &Entry, own: &str, program: &str, may: impl Fn(&str) -> bool) -> Option<InstalledApp> {
    let (name, target) = (entry.name.trim(), entry.target.trim());
    let opens = if target.is_empty() { entry.id.trim() } else { target };
    if name.is_empty() || entry.id.trim().is_empty() || is_page(opens) || is_page(&entry.id) {
        return None;
    }
    let file = opens.rsplit(['\\', '/']).next().unwrap_or_default();
    if is_uninstaller(name, file) || is_ours(&entry.id, own) || (!program.is_empty() && target.eq_ignore_ascii_case(program)) {
        return None;
    }
    // (An app's identifier is no place.)
    if is_place(opens) && !may(opens) {
        return None;
    }
    // A program that is told what to do may be anybody's (`Update.exe`, `cmd.exe`): its file doesn't say which app it is.
    let is_program = file.to_ascii_lowercase().ends_with(".exe") && file.len() < opens.len() && entry.arguments.trim().is_empty();
    let link = if is_game(opens) { ".url" } else { ".lnk" };
    Some(InstalledApp {
        place: entry.id.clone(),
        name: name.to_string(),
        category: None,
        files: std::iter::once(format!("{name}{link}")).chain(is_program.then(|| file.to_string())).collect(),
        same: Some(opens.to_string()),
    })
}

/// Whether this is the address of a page on the web, or a file to read.
#[cfg(any(windows, test))]
fn is_page(place: &str) -> bool {
    let place = place.trim().to_ascii_lowercase();
    let on_the_web = ["http:", "https:", "ftp:", "file:", "mailto:", "www."].iter().any(|start| place.starts_with(start));
    let ending = place.rsplit_once('.').map(|(_, ending)| ending).filter(|_| place.contains('\\'));
    on_the_web || ending.is_some_and(|ending| PAGES.contains(&ending))
}

/// Whether this address starts something in another app, like `steam://rungameid/10`: that is how games are linked.
#[cfg(any(windows, test))]
fn is_game(place: &str) -> bool {
    place.split_once("://").is_some_and(|(scheme, _)| scheme.len() > 1 && scheme.bytes().all(|b| b.is_ascii_alphanumeric() || b"+-.".contains(&b)))
}

/// Whether it takes an app away: `unins000.exe`, "Uninstall Something". An app that is for uninstalling others isn't meant
/// ("Some Uninstaller").
#[cfg(any(windows, test))]
fn is_uninstaller(name: &str, file: &str) -> bool {
    const WORDS: [&str; 7] = ["uninstall", "deinstallieren", "deinstallation", "désinstaller", "desinstalar", "disinstalla", "удалить"];
    // (Written without spaces around them.)
    const ANYWHERE: [&str; 4] = ["アンインストール", "제거", "卸载", "卸載"];
    let (name, file) = (name.to_lowercase(), file.to_lowercase());
    let has_word = name.split(|c: char| !c.is_alphanumeric()).any(|word| WORDS.contains(&word)) || ANYWHERE.iter().any(|word| name.contains(word));
    has_word || (file.starts_with("unins") && file.ends_with(".exe"))
}

/// Whether this says where a file is, and not only which app it is: `C:\...`, `\\server\...`, `\??\UNC\server\...`,
/// `file://server/...`.
#[cfg(any(windows, test))]
pub(super) fn is_place(text: &str) -> bool {
    let b = text.as_bytes();
    let is_slash = |at: usize| b.get(at).is_some_and(|b| matches!(b, b'\\' | b'/'));
    let is_address = b.get(..5).is_some_and(|start| start.eq_ignore_ascii_case(b"file:"));
    is_address || (is_slash(0) && (is_slash(1) || b.get(1) == Some(&b'?'))) || (b.first().is_some_and(u8::is_ascii_alphabetic) && b.get(1) == Some(&b':') && (b.len() == 2 || is_slash(2)))
}

/// Whether a place (`is_place`) is on a drive of this computer. `is_share`: whether a drive's letter stands for a share.
#[cfg(any(windows, test))]
pub(super) fn is_on_this_computer(place: &str, is_share: impl Fn(char) -> bool) -> bool {
    let place = place.replace('/', "\\");
    let place = place.strip_prefix(r"\\?\").unwrap_or(&place);
    let b = place.as_bytes();
    // (What else is written with two strokes is a server's, a device's, or the disk of a Linux beside Windows.)
    b.len() > 1 && b[0].is_ascii_alphabetic() && b[1] == b':' && !is_share(b[0].to_ascii_uppercase() as char)
}

/// Where a link to an address (a `.url` file, `text`) has its icon from: often a file, sometimes none.
#[cfg(any(windows, test))]
pub(super) fn icon_in(text: &str) -> Option<&str> {
    text.lines().find_map(|line| {
        let (key, value) = line.split_once('=')?;
        key.trim().eq_ignore_ascii_case("IconFile").then_some(value.trim())
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn app(place: &str, name: &str, same: Option<&str>, files: &[&str]) -> InstalledApp {
        InstalledApp {
            place: place.into(),
            name: name.into(),
            category: None,
            files: files.iter().map(|file| file.to_string()).collect(),
            same: same.map(str::to_string),
        }
    }

    #[test]
    fn each_app_is_there_once_and_in_order() {
        let apps = in_order(vec![
            app("/Applications/Zebra.app", "Zebra", Some("com.example.zebra"), &["Zebra.app"]),
            app("/Applications/browser.app", "browser", Some("com.example.browser"), &["browser.app"]),
            // The same bundle through a link of another name, and a second copy elsewhere.
            app("/Applications/browser.app", "browser", Some("com.example.browser"), &["Web.app"]),
            app("/Users/me/Applications/Browser.app", "Browser", Some("com.example.Browser"), &["Browser.app"]),
            app("/Applications/Apple.app", "Apple", None, &["Apple.app"]),
            app("/Applications/Fruit/Apple.app", "Apple", None, &["Apple.app"]),
            // A test version has the identifier of the finished one, but its own name and icon.
            app("/Applications/Zebra Beta.app", "Zebra Beta", Some("com.example.zebra"), &["Zebra Beta.app"]),
        ]);
        let short: Vec<(&str, &str, Vec<&str>)> =
            apps.iter().map(|a| (a.place.as_str(), a.name.as_str(), a.files.iter().map(String::as_str).collect())).collect();
        assert_eq!(short, [
            ("/Applications/Apple.app", "Apple", vec!["Apple.app"]),
            ("/Applications/Fruit/Apple.app", "Apple", vec!["Apple.app"]),
            ("/Applications/browser.app", "browser", vec!["browser.app", "Web.app"]),
            ("/Applications/Zebra.app", "Zebra", vec!["Zebra.app"]),
            ("/Applications/Zebra Beta.app", "Zebra Beta", vec!["Zebra Beta.app"]),
        ]);
    }

    #[test]
    fn our_own_app_is_told_by_its_identifier_whichever_copy_runs() {
        let (app, copy) = ("io.example.companions", "io.example.companions.dev");
        for (identifier, own) in [(app, app), (copy, app), (app, copy), (copy, copy), ("IO.Example.Companions", app)] {
            assert!(is_ours(identifier, own), "{identifier} for {own}");
        }
        for (identifier, own) in [("io.example.companions2", app), ("io.example", app), ("", app), ("", ""), (app, "")] {
            assert!(!is_ours(identifier, own), "{identifier} for {own}");
        }
    }

    /// Follows `links` (from, to), and says what was looked at on the way.
    #[cfg(unix)]
    fn followed(path: &str, links: &[(&str, &str)], may: impl Fn(&Path) -> bool) -> (Option<String>, Vec<String>) {
        let seen = std::cell::RefCell::new(Vec::new());
        let link = |at: &Path| {
            seen.borrow_mut().push(at.to_str().unwrap().to_string());
            links.iter().find(|(from, _)| Path::new(from) == at).map(|(_, to)| PathBuf::from(to))
        };
        let real = without_links(Path::new(path), may, link).map(|real| real.to_str().unwrap().to_string());
        (real, seen.into_inner())
    }

    #[cfg(unix)]
    #[test]
    fn links_are_followed_step_by_step() {
        let links = [("/Applications/Web.app", "../System/Kept/App/Web.app"), ("/System/Kept/App", "../../Disk/./Kept"), ("/round", "/round/again")];
        let anywhere = |_: &Path| true;
        assert_eq!(followed("/Applications/Web.app", &links, anywhere).0.as_deref(), Some("/Disk/Kept/Web.app"));
        assert_eq!(followed("/Applications/Other.app", &links, anywhere).0.as_deref(), Some("/Applications/Other.app"));
        assert_eq!(followed("/round", &links, anywhere).0, None, "a circle ends");
    }

    #[cfg(unix)]
    #[test]
    fn a_place_that_may_not_be_looked_at_isnt_touched() {
        let links = [("/Applications/Web.app", "/Volumes/Share/Web.app"), ("/Applications/Tools", "/Applications/../Volumes/Share/Tools")];
        for path in ["/Applications/Web.app", "/Applications/Tools/Pen.app", "/Volumes/Share/Pen.app"] {
            let (real, seen) = followed(path, &links, |at| !at.starts_with("/Volumes"));
            assert_eq!(real, None, "{path}");
            assert!(!seen.iter().any(|at| at.starts_with("/Volumes")), "{path}: {seen:?}");
        }
    }

    #[cfg(windows)]
    #[test]
    fn a_link_to_a_share_isnt_followed() {
        let links = [(r"C:\Apps", r"\\server\share\Apps"), (r"C:\Tools", r"\\?\UNC\server\share"), (r"C:\Here", r"\\?\D:\Real"), (r"D:\Real\Pen", r"..\Pens")];
        let looked = |path: &str| {
            let may = |at: &Path| is_on_this_computer(at.to_str().unwrap(), |drive| drive == 'S');
            without_links(Path::new(path), may, |at| {
                assert!(may(at), "{at:?} was looked at");
                let at = at.to_str().unwrap().replace(r"\\?\", "");
                links.iter().find(|(from, _)| *from == at).map(|(_, to)| PathBuf::from(to))
            })
        };
        assert_eq!(looked(r"C:\Apps\pen.exe"), None);
        assert_eq!(looked(r"C:\Tools\pen.exe"), None);
        assert_eq!(looked(r"C:\Tools"), None, "the share itself");
        assert_eq!(looked(r"S:\pen.exe"), None);
        assert_eq!(looked(r"\\server\share\pen.exe"), None);
        assert_eq!(looked(r"C:\Programs\pen.exe"), Some(PathBuf::from(r"C:\Programs\pen.exe")));
        assert_eq!(looked(r"C:\Here\Pen\pen.exe"), Some(PathBuf::from(r"\\?\D:\Pens\pen.exe")));
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn on_a_mac_only_its_own_disks_and_the_folders_for_apps_are_looked_at() {
        let places = Places::new(Some(Path::new("/Users/me")), ["/Users/me/Applications/Far", "/System/Volumes/Data/home", "/opt/far"].map(PathBuf::from));
        for path in [
            "/",
            "/Applications/Pen.app",
            "/System/Applications/Utilities/Pen.app",
            "/System/Volumes/Preboot/Kept/App/Pen.app",
            "/Users",
            "/Users/me",
            "/Users/me/Applications/Pen.app",
            "/System/Volumes/Data/Users/me/Applications/Pen.app",
            "/opt/near/Pen.app",
        ] {
            assert!(places.may(Path::new(path)), "{path}");
        }
        for path in [
            "/Volumes/Share/Pen.app",
            "/volumes/Share/Pen.app",
            "/System/Volumes/Data/Volumes/Share/Pen.app",
            "/Network/Servers/Pen.app",
            "/home/me/Pen.app",
            "/opt/far/Pen.app",
            "/Users/me/Applications/far/Pen.app",
            // macOS would ask the person first.
            "/Users/me/Documents/Pen.app",
            "/Users/me/Desktop",
            "/Users/me/Applications2/Pen.app",
        ] {
            assert!(!places.may(Path::new(path)), "{path}");
        }
        let somebody_else = Path::new("/Users").join("someone").join("Applications/Pen.app");
        assert!(!places.may(&somebody_else));
        let nobodys = Places::new(None, []);
        assert!(nobodys.may(Path::new("/Applications")) && !nobodys.may(Path::new("/Users/me/Applications")));
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn a_home_outside_the_usual_folder_is_somebodys_too() {
        let places = Places::new(Some(Path::new("/srv/me")), []);
        assert!(places.may(Path::new("/srv/me/Applications/Pen.app")) && places.may(Path::new("/srv/other")));
        assert!(!places.may(Path::new("/srv/me/Documents/Pen.app")));
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn an_apps_name_is_what_finder_shows_without_the_ending() {
        for (shown, file, name) in [
            ("Pen", "Pen.app", "Pen"),
            ("Pen.app", "Pen.app", "Pen"),
            ("Stift", "Pen.app", "Stift"),
            ("Pen.APP", "Pen.app", "Pen"),
            ("Pen 2.0", "Pen 2.0.app", "Pen 2.0"),
            (" ", "Pen.app", "Pen"),
            (".app", "Pen.app", "Pen"),
            ("絵", "Pen.app", "絵"),
        ] {
            assert_eq!(app_name(shown, file), name, "{shown}");
        }
    }

    const OWN: &str = "io.example.companions";
    const PROGRAM: &str = r"C:\Apps\Companions\companions.exe";

    fn entry(name: &str, id: &str, target: &str, arguments: &str) -> Entry {
        Entry { name: name.into(), id: id.into(), target: target.into(), arguments: arguments.into() }
    }

    fn listed(entry: &Entry) -> Option<InstalledApp> {
        app_of(entry, OWN, PROGRAM, |place| is_on_this_computer(place, |drive| drive == 'S'))
    }

    #[test]
    fn an_app_of_the_start_menu_has_its_name_and_the_files_that_stand_for_it() {
        for (entry, files) in [
            (entry("Pen", r"{6D809377}\Pen\pen.exe", r"C:\Programs\Pen\pen.exe", ""), vec!["Pen.lnk", "pen.exe"]),
            (entry("Pen", "com.example.pen", r"C:\Programs\Pen\pen.exe", ""), vec!["Pen.lnk", "pen.exe"]),
            // From the Store: no link, no file.
            (entry("Pen", "Example.Pen_8wekyb3d8bbwe!App", "", ""), vec!["Pen.lnk"]),
            // The program is anybody's.
            (entry("Pen", "com.example.pen", r"C:\Programs\Pen\Update.exe", "--start pen.exe"), vec!["Pen.lnk"]),
            (entry("Pen", r"C:\Programs\pen.exe", "", ""), vec!["Pen.lnk", "pen.exe"]),
            (entry("Game", "steam://rungameid/10", "", ""), vec!["Game.url"]),
        ] {
            let app = listed(&entry).unwrap_or_else(|| panic!("{entry:?}"));
            assert_eq!((app.place, app.name, app.category, app.files.iter().map(String::as_str).collect::<Vec<_>>()), (entry.id, entry.name, None, files));
        }
    }

    #[test]
    fn what_isnt_an_app_of_this_computer_is_left_out() {
        for (name, id, target) in [
            ("Pen on the web", "https://pen.example/", ""),
            ("Pen on the web", "com.example.site", "http://pen.example/"),
            ("Pen Help", r"{6D809377}\Pen\help.html", r"C:\Programs\Pen\help.html"),
            ("Pen Manual", r"{6D809377}\Pen\manual.pdf", ""),
            ("Read me", "com.example.readme", r"C:\Programs\Pen\readme.TXT"),
            ("Uninstall Pen", "com.example.gone", r"C:\Windows\System32\msiexec.exe"),
            ("Pen deinstallieren", "com.example.gone", r"C:\Programs\Pen\remove.exe"),
            ("Penのアンインストール", "com.example.gone", r"C:\Programs\Pen\remove.exe"),
            ("Remove Pen", "com.example.gone", r"C:\Programs\Pen\unins000.exe"),
            ("Companions", OWN, r"C:\Elsewhere\companions.exe"),
            ("Companions", "somehow", PROGRAM),
            ("Far Pen", "com.example.far", r"\\server\share\pen.exe"),
            ("Far Pen", "com.example.far", r"S:\pen.exe"),
            ("Far Pen", r"\\server\share\pen.exe", ""),
            ("Far Pen", "com.example.far", r"\\?\UNC\server\share\pen.exe"),
            ("", "com.example.pen", r"C:\Programs\Pen\pen.exe"),
            ("Pen", "", r"C:\Programs\Pen\pen.exe"),
        ] {
            assert_eq!(listed(&entry(name, id, target, "")), None, "{name}: {id} {target}");
        }
        for (name, target) in [("Some Uninstaller", r"C:\Programs\Some\some.exe"), ("Universe", r"C:\Programs\Universe\universe.exe")] {
            assert!(listed(&entry(name, "com.example.some", target, "")).is_some(), "{name}");
        }
    }

    #[test]
    fn a_place_is_on_this_computer_or_a_share() {
        let here = |place: &str| is_on_this_computer(place, |drive| drive == 'S');
        for place in [r"C:\Programs\pen.exe", "c:/Programs/pen.exe", r"\\?\C:\Programs\pen.exe", "D:"] {
            assert!(is_place(place) && here(place), "{place}");
        }
        for place in [r"\\server\share\pen.exe", "//server/share/pen.exe", r"\\?\UNC\server\share\pen.exe", r"\\.\pipe\pen", r"\\wsl$\Linux\pen", r"S:\pen.exe", r"s:\pen.exe", r"\??\UNC\server\share\pen.exe", "file://server/share/pen.ico", "FILE:///S:/pen.ico"] {
            assert!(is_place(place) && !here(place), "{place}");
        }
        for text in ["", "pen.exe", "com.example.pen", "steam://rungameid/10", r"{6D809377}\Pen\pen.exe", "C:pen.exe", "files.exe", r"\Pen\pen.exe"] {
            assert!(!is_place(text), "{text}");
        }
    }

    #[test]
    fn a_link_to_an_address_says_where_its_icon_is() {
        assert_eq!(icon_in("[InternetShortcut]\r\nURL=steam://rungameid/10\r\nIconFile=C:\\Games\\10.ico\r\nIconIndex=0\r\n"), Some(r"C:\Games\10.ico"));
        assert_eq!(icon_in("[InternetShortcut]\niconfile = \\\\server\\10.ico"), Some(r"\\server\10.ico"));
        assert_eq!(icon_in("[InternetShortcut]\nURL=steam://rungameid/10"), None);
    }
}

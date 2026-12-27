//! The apps installed on this computer, for the settings window: a person picks one, and its icon becomes a companion.
//! `system/installed.rs` says which apps count, the system modules find them.
//!
//! - The list is made when the page asks for it, an icon when the page asks for that one. Both can take a moment, so
//!   neither is made on a thread that something else waits for.
//! - The page names an app by the id it got, never by a file: an icon comes only for an id of a list this window was given.
//!   No page hears where an app is.
//! - The list is kept until the settings window is gone. Nothing about the apps is saved, and the debug log says only how many
//!   there are and how long it took.

use std::collections::HashMap;
use std::hash::{DefaultHasher, Hash, Hasher};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Mutex, MutexGuard};
use std::time::Instant;

use serde::Serialize;
use serde_json::json;
use tauri::ipc::Response;
use tauri::{Manager, WebviewWindow};

use crate::overlay::Overlays;
use crate::panel::check;
use crate::system;
use crate::system::installed::{in_order, InstalledApp};

/// An app as the page gets it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Listed {
    /// Says nothing about the app. The same in every list as long as the app stays where it is.
    id: String,
    name: String,
    category: Option<String>,
    /// The names of the files that stand for it, for one that is dropped on the window (`app/installed.js`).
    files: Vec<String>,
}

/// Where the apps are that the settings window knows of.
#[derive(Default)]
pub struct Installed(Mutex<Known>);

#[derive(Default)]
struct Known {
    /// How many settings windows are gone: a list that was asked for by one of them isn't kept any more.
    gone: u64,
    /// Only the latest request for this window can replace its list.
    request: u64,
    /// By the id the page has for it.
    places: HashMap<String, String>,
}

impl Installed {
    fn lock(&self) -> MutexGuard<'_, Known> {
        self.0.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn request(&self) -> (u64, u64) {
        let mut known = self.lock();
        known.request += 1;
        (known.gone, known.request)
    }

    /// The list for the page of the window that was there at `window`, and keeps where the apps are.
    fn give(&self, request: (u64, u64), apps: Vec<InstalledApp>) -> Vec<Listed> {
        let (listed, places) = apps
            .into_iter()
            .map(|InstalledApp { place, name, category, files, .. }| {
                let id = id_of(&place);
                (Listed { id: id.clone(), name, category, files }, (id, place))
            })
            .unzip();
        let mut known = self.lock();
        if (known.gone, known.request) == request {
            known.places = places;
        }
        listed
    }

    fn place(&self, id: &str) -> Option<String> {
        self.lock().places.get(id).cloned()
    }

    /// The settings window is gone.
    pub fn settings_closed(&self) {
        let mut known = self.lock();
        *known = Known { gone: known.gone + 1, ..Known::default() };
    }
}

/// A slow system call holds its slot until it returns, even if the page has
/// stopped waiting. File commands use the runtime's other blocking workers.
pub(crate) struct Lookups<const MAX: usize>(AtomicUsize);

impl<const MAX: usize> Lookups<MAX> {
    pub(crate) const fn new() -> Self {
        Self(AtomicUsize::new(0))
    }

    pub(crate) async fn run<T: Send + 'static>(&'static self, work: impl FnOnce() -> T + Send + 'static) -> Result<T, String> {
        self.0.fetch_update(Ordering::Relaxed, Ordering::Relaxed, |n| (n < MAX).then_some(n + 1))
            .map_err(|_| "too many app lookups are still running")?;
        struct Slot(&'static AtomicUsize);
        impl Drop for Slot {
            fn drop(&mut self) {
                self.0.fetch_sub(1, Ordering::Relaxed);
            }
        }
        let slot = Slot(&self.0);
        tauri::async_runtime::spawn_blocking(move || {
            let _slot = slot;
            work()
        }).await.map_err(|e| e.to_string())
    }
}

fn id_of(place: &str) -> String {
    let mut hasher = DefaultHasher::new();
    place.hash(&mut hasher);
    format!("{:016x}", hasher.finish())
}

/// The apps installed on this computer, by name.
#[tauri::command]
pub async fn installed_apps(window: WebviewWindow) -> Result<Vec<Listed>, String> {
    check(&window)?;
    let app = window.app_handle().clone();
    let request = app.state::<Installed>().request();
    let look = move || {
        let started = Instant::now();
        let apps = in_order(system::installed_apps(&app.config().identifier));
        let ms = started.elapsed().as_millis() as u64;
        app.state::<Overlays>().logger()(json!({ "kind": "installed", "apps": apps.len(), "ms": ms }));
        app.state::<Installed>().give(request, apps)
    };
    static LISTS: Lookups<2> = Lookups::new();
    LISTS.run(look).await
}

/// The icon of an app of that list, `size` pixels square (16 to 256), as RGBA bytes row by row from the top.
#[tauri::command]
pub async fn installed_app_icon(window: WebviewWindow, id: String, size: u32) -> Result<Response, String> {
    check(&window)?;
    let place = window.app_handle().state::<Installed>().place(&id).ok_or("no app of the list")?;
    let icon = tauri::async_runtime::spawn_blocking(move || system::installed_icon(&place, size.clamp(16, 256)));
    icon.await.map_err(|e| e.to_string())?.filter(|pixels| shows(pixels)).map(Response::new).ok_or_else(|| "no icon".into())
}

/// Whether there is anything to see on a picture.
fn shows(pixels: &[u8]) -> bool {
    pixels.chunks_exact(4).any(|pixel| pixel[3] > 0)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn app(place: &str, name: &str) -> InstalledApp {
        InstalledApp { place: place.into(), name: name.into(), files: vec![format!("{name}.app")], ..Default::default() }
    }

    #[test]
    fn the_page_gets_the_apps_without_their_places() {
        let installed = Installed::default();
        let pen = InstalledApp { category: Some("public.app-category.utilities".into()), same: Some("com.example.pen".into()), ..app("/Applications/Pen.app", "Pen") };
        let listed = installed.give(installed.request(), vec![pen, app("/Applications/Brush.app", "Brush")]);
        let id = listed[0].id.clone();
        assert_eq!(serde_json::to_value(&listed[0]).unwrap(), json!({ "id": id, "name": "Pen", "category": "public.app-category.utilities", "files": ["Pen.app"] }));
        assert_eq!(serde_json::to_value(&listed[1]).unwrap()["category"], json!(null));
        assert_ne!(id, listed[1].id);
        assert!(!serde_json::to_string(&listed).unwrap().contains("Applications"));
        assert_eq!(installed.place(&id).as_deref(), Some("/Applications/Pen.app"));
        assert_eq!(installed.place("/Applications/Pen.app"), None, "a place is no id");
        assert_eq!(installed.give(installed.request(), vec![app("/Applications/Pen.app", "Pen")])[0].id, id, "the same in the next list");
        assert_eq!(installed.place(&listed[1].id), None, "that one is gone by now");
    }

    #[test]
    fn once_the_window_is_gone_nothing_is_known_any_more() {
        let installed = Installed::default();
        let window = installed.request();
        let id = installed.give(window, vec![app("/Applications/Pen.app", "Pen")])[0].id.clone();
        installed.settings_closed();
        assert_eq!(installed.place(&id), None);
        installed.give(window, vec![app("/Applications/Pen.app", "Pen")]);
        assert_eq!(installed.place(&id), None, "a list that came too late");
        installed.give(installed.request(), vec![app("/Applications/Pen.app", "Pen")]);
        assert!(installed.place(&id).is_some(), "the next window's");
    }

    #[test]
    fn a_late_scan_cannot_displace_the_apps_from_a_retry() {
        let installed = Installed::default();
        let first = installed.request();
        let retry = installed.request();
        let current = installed.give(retry, vec![app("/Applications/Pen.app", "Pen")]);
        let obsolete = installed.give(first, vec![app("/Applications/Brush.app", "Brush")]);
        assert!(installed.place(&current[0].id).is_some());
        assert!(installed.place(&obsolete[0].id).is_none());
    }

    #[test]
    fn a_picture_without_anything_on_it_is_no_icon() {
        assert!(!shows(&[0; 16]) && !shows(&[255, 255, 255, 0]) && !shows(&[]));
        assert!(shows(&[0, 0, 0, 0, 0, 0, 0, 1]));
    }

    /// The apps of this computer, as the settings window gets them. Only numbers are printed.
    #[test]
    #[ignore]
    fn live_installed_apps() {
        let started = Instant::now();
        let apps = in_order(system::installed_apps("io.github.ares-empire.companions"));
        let list = started.elapsed();
        let categories = apps.iter().filter(|app| app.category.is_some()).count();
        println!("{} apps in {} ms, {categories} with a category", apps.len(), list.as_millis());
        let (first, started) = (apps.iter().take(20), Instant::now());
        let (asked, icons) = (first.len(), first.filter_map(|app| system::installed_icon(&app.place, 256)).filter(|icon| icon.len() == 256 * 256 * 4 && shows(icon)).count());
        println!("{icons} icons of the first {asked} in {} ms", started.elapsed().as_millis());
        assert!(!apps.is_empty() && icons > 0);
    }
}

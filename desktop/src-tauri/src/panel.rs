//! The settings window: a normal window (title bar, in the taskbar while open, the app's icon) on
//! the primary monitor that shows the shared settings panel (`app/settings.html`, `ui/menu/`).
//! It is made when asked for (the tray, launching the app again, a click on a companion whose
//! switch says so) and destroyed when closed, so its memory comes back; asking again while it is
//! open brings it to the front. A click on a companion opens it showing that companion
//! (`open_settings`).
//!
//! Its page has a runtime of its own that never runs (no drawing): it knows every companion, and
//! its membership is the cast (`crate::cast`). Turning a companion on or off there is
//! `set_on_screen`; every other change is a setting (`settings::store_set`). The page hears what
//! changes elsewhere over its channel (`PanelEvent`).

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use std::time::{Duration, Instant};

use serde::Serialize;
use serde_json::Value;
use std::collections::BTreeMap;
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};

use crate::autostart::Autostart;
use crate::identity::Identity;
use crate::installed::Installed;
use crate::look::Look;
use crate::made::{asked_by_settings, on_disk, refused, Code, Listing, Now, Refused};
use crate::modes::{Changed, Told};
use crate::overlay::{Failed, Overlays, Shown};
use crate::save_as::SaveAs;
use crate::settings::{SavedModes, Settings, WriteStatus};
use crate::system::Engine;
use crate::updater::Real;
use crate::updates::{Found, Updates};
use crate::Parts;

pub const LABEL: &str = "settings";
const PAGE: &str = "app/settings.html";
/// Logical pixels: the panel's two columns and its companion list at full height (620), the
/// desktop row below it (macOS: and Where companions go as it is before the Accessibility
/// permission is given, only its row, 96 more). A longer card ("What it does") or a longer
/// Where companions go scrolls the page.
const WIDTH: f64 = 1040.0;
#[cfg(not(target_os = "macos"))]
const HEIGHT: f64 = 744.0;
#[cfg(target_os = "macos")]
const HEIGHT: f64 = 744.0 + 96.0;
/// As small as it can be dragged, to stand beside one's own work: the menu then shows one thing at a time, as on a phone.
const MIN_WIDTH: f64 = 380.0;
const MIN_HEIGHT: f64 = 480.0;
/// What it opens with at its own size is never lower than this, where the screen has that much.
const LOW: f64 = 520.0;
/// The setting with the size somebody gave the window, "width x height" in logical pixels: it opens with that the next time. None while it has its
/// own. Only the app writes it (`settings::NATIVE_ONLY`).
pub const SIZE: &str = "desktop.settingsSize";
/// Free above the window where the screen allows it, so companions can stand on it: they show whole or
/// don't stand there (`World::ceiling`), and at the size they start with most need 40 to 60.
const ABOVE: f64 = 72.0;
/// The page's background, also shown while it loads (no white flash): the ground of the menu
/// (ui/menu/css/look.js), light or dark like the system.
const BACKGROUND_LIGHT: tauri::window::Color = tauri::window::Color(0xf1, 0xf1, 0xf3, 0xff);
const BACKGROUND_DARK: tauri::window::Color = tauri::window::Color(0x26, 0x26, 0x28, 0xff);

/// Sent to the settings page over the channel it passed to `settings_attach`.
#[derive(Clone, Serialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum PanelEvent {
    /// Another page changed a setting.
    Stored { key: String, value: String },
    /// The disk refused a write, or the next save worked.
    SettingsWrite(WriteStatus),
    /// Who is on screen now.
    Cast(OnScreen),
    /// A made companion was saved, new or changed (`made::made_save`), or came back: its whole file.
    /// `rev`: the number of the change (`made.rs`).
    MadeSaved { id: String, rev: u64, text: String },
    /// A made companion was deleted.
    MadeRemoved { id: String, rev: u64 },
    /// The same for a draft (`drafts.rs`), with a number of the drafts' own.
    DraftSaved { id: String, rev: u64, text: String },
    DraftRemoved { id: String, rev: u64 },
    FileProblems { draft: bool, rev: u64, problems: Vec<crate::kept::ListedProblem> },
    /// A companion stopped with an error on its overlay (`overlay::failed`).
    Failed(Failed),
    /// The window is about to close: the page sends what it hasn't sent yet, then answers with
    /// `settings_sent` and the same `ticket` (`app/closing.js`), after `wait` ms at most. It may stay open
    /// after all, so nothing ends here. Asked again before it answered, only the last ticket counts.
    Closing { ticket: u64, wait: u64 },
    /// Starting with the system was switched (from the tray).
    StartWithWindows { on: bool, blocked: bool },
    /// Everyone was hidden, or shown again: from here or from the tray (`tray::set_hidden`).
    Paused { on: bool },
    /// The screen is in another mode, or it was chosen or stays now (`modes.rs`): from here, from the tray, or by itself.
    Mode(Changed),
    /// What is saved for the modes changed (`modes::change_modes`): all of it.
    Modes(SavedModes),
    /// The monitors changed: whether "Extra sharp" changes anything on one of them now.
    FineScreen { on: bool },
    /// Show this companion's card (it was clicked).
    Show { id: String },
    /// Scroll to this part of the window and point it out (a companion's offer was clicked).
    Reveal { part: String },
    /// Tests only (`test_commands.rs`): Show me, as the companion's button does.
    TryShowMe { id: String, key: String },
    /// Tests only: what a person does in the window, done in its page.
    ByHand(Hand),
}

/// What a test does in the window as a person would (`test_commands.rs`, `app/by-hand.js`).
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "does", rename_all = "camelCase")]
pub enum Hand {
    /// Drops a file with this name and these bytes on it.
    Drop { name: String, bytes: Vec<u8> },
    /// Clicks the control its page calls `on` (`data-focus`).
    Press { on: String },
    /// Types `text` into the field `into`, in place of what is there, and stays in it. Then the page is busy for
    /// `busy` ms, as on a slow computer.
    Type { into: String, text: String, busy: u32 },
    /// Looks at what it says: at once, or `drawn`: when its page draws its next picture. A window the system doesn't
    /// draw now answers that as soon as it can be seen again, with what it shows then.
    Look { drawn: bool },
}

/// Who is on screen since the change `rev` (`made.rs`: one count for all changes). The page takes a list
/// only when its number is higher than that of the one it has.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize)]
pub struct OnScreen {
    pub rev: u64,
    pub companions: Vec<String>,
}

/// The parts of the window a click on a companion's offer opens it at (`overlay::Offer`).
#[cfg(target_os = "macos")]
const PARTS: &[&str] = &[crate::macos::accessibility::PART];
#[cfg(not(target_os = "macos"))]
const PARTS: &[&str] = &[];

/// What a companion whose click opens the settings says once at the app's first start (the
/// pixel font is small: keep it short).
pub const CLICK_HINT: &str = "Click me for settings";
/// What a companion says once to everybody, also to who has had the app for long (`overlay::FLASHING_TOLD`).
pub const FLASHING_NOTICE: &str = "Some animations contain flashing light, which may affect photosensitive people. You can turn on “Less flashing” in Settings.";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PanelConfig {
    page: u64,
    /// The app's version, as About says it.
    version: String,
    store: BTreeMap<String, String>,
    /// What is saved for the modes, which isn't in `store` (later changes come as `Modes`).
    saved_modes: SavedModes,
    /// Who is on screen, as of the number of `made`.
    cast: Vec<String>,
    /// The made companions, each one's whole file (changes come as `MadeSaved` and `MadeRemoved`),
    /// and the files found at start that couldn't be used.
    made: Listing,
    made_problems: Vec<crate::kept::ListedProblem>,
    /// The drawings somebody still works on (`drafts.rs`), in the same way.
    drafts: Listing,
    draft_problems: Vec<crate::kept::ListedProblem>,
    /// Who stopped with an error in this run and wasn't tried again since (later ones come as `Failed`).
    failed: Vec<Failed>,
    /// Whether settings are saved in this run (`Settings::saves`). The page says so when they aren't.
    saves_settings: bool,
    /// They aren't, because a newer version of the app wrote the file: only an update helps.
    newer_settings: bool,
    /// The settings file was damaged, and this start kept it under this name.
    settings_kept_aside: Option<String>,
    settings_write: WriteStatus,
    /// Everyone is hidden.
    paused: bool,
    /// The mode the screen is in (later ones come as `Mode`).
    mode: Told,
    start_with_windows: bool,
    start_blocked: bool,
    /// Whose click opens the settings until it is switched (`desktop.clickOpens.<id>`): the
    /// companions of the first start.
    click_opens_by_default: &'static [&'static str],
    /// "Also in full screen" until it is switched (`desktop.overFullScreen`), or none where
    /// this system has no such switch.
    over_full_screen_default: Option<bool>,
    /// Whether "Extra sharp" changes anything on one of the monitors (`Overlays::fine_screen`): only then
    /// there is a switch for it. Later ones come as `FineScreen`.
    fine_screen: bool,
    /// Whether this system finds places inside apps, so the page shows "Where companions go"
    /// (Windows and macOS).
    places: bool,
    /// Of which engines the pages are read until somebody chooses (`Engine::pages_on`).
    pages_on: Vec<Engine>,
    /// The apps that have no places inside (`places::NO_INSIDE`): the page offers only their windows.
    no_inside: &'static [&'static str],
    /// The taskbar is the Dock (macOS): its row is the Dock's icons, not a search box.
    dock: bool,
    /// Whether the Accessibility permission is given now (macOS: the row "Icons and text in
    /// apps"), or none where this system needs no permission for spots inside apps.
    accessibility: Option<bool>,
    /// What is known of the permission to open the pictures on the desktop (macOS: the row below that one), or none elsewhere.
    desktop_pictures: Option<&'static str>,
    /// The companion to show first (a click on it opened the window).
    show: Option<String>,
    /// The part to point out first (a click on a companion's offer opened the window).
    reveal: Option<String>,
    debug: bool,
}

/// The settings page's channel while the window is open, and the companion to show once it is.
#[derive(Clone, Default)]
pub struct Panel {
    state: std::sync::Arc<Mutex<PanelState>>,
}

#[derive(Default)]
struct PanelState {
    events: Option<Channel<PanelEvent>>,
    fit: Option<WindowFit>,
    present: Vec<String>,
    page: u64,
    /// Asked for before the page was ready: it gets them when it attaches.
    show: Option<String>,
    reveal: Option<String>,
    /// The window, or the app that quits, waits for the page's answer to this `Closing`.
    closing: Option<u64>,
    /// The tray's installer waits for this close. Dropping the sender cancels that attempt.
    update: Option<mpsc::Sender<()>>,
    /// Its page had something to say first, and it stayed open for that (`keeps`).
    said: Option<Said>,
    /// The last ticket given. It goes on over every window, so an old answer never meets a new one.
    tickets: u64,
    /// The window is going, and nothing stops it any more.
    going: bool,
    /// Asked for during startup or while going away. Opens when ready.
    again: bool,
    /// Quit was asked for, and the app ends unless the page has something to say first (`keeps`).
    quits: Option<Quit>,
}

/// A Quit: when it was asked for, and when the app is gone (`quit_by`).
#[derive(Clone, Copy)]
struct Quit {
    asked: Instant,
    by: Instant,
    /// There was no page to check the settings write before Quit.
    without_page: bool,
}

/// When the page had something to say, what was held for it, and whether everything was saved since (`all_saved`).
/// Then it counts only for Quit, until somebody can have read it (SAME_QUIT): asked in that time, a page may name the
/// same once more, and a Quit pressed again and again must still get through.
#[derive(Clone, Copy)]
struct Said {
    at: Instant,
    held: Held,
    saved: bool,
}

/// What a window that stays open to say something first didn't let happen (`Panel::keeps`). Its page hears
/// that when it answered (`settings_sent`), and says how to do it all the same.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Held {
    Closing,
    Quit,
}

/// What becomes of the window when it is asked to close (`Panel::ask_to_close`), and of the app when it is
/// asked to quit (`Panel::ask_to_quit`).
#[derive(Debug, PartialEq, Eq)]
enum Close {
    /// No page to wait for.
    Now,
    /// The page was asked, with this ticket.
    Asked(u64),
    /// Nothing new: the page was asked before and hasn't answered yet, or it is still the same Quit.
    Waiting,
}

impl Panel {
    fn lock(&self) -> std::sync::MutexGuard<'_, PanelState> {
        self.state.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn send(&self, event: PanelEvent) {
        let mut st = self.lock();
        if let PanelEvent::Cast(list) = &event {
            st.present.clone_from(&list.companions);
        }
        if let Some(events) = st.events.as_ref() {
            let _ = events.send(event);
        }
    }

    /// The same for a test, which has to know that there is a page.
    fn by_test(&self, event: PanelEvent) -> Result<(), String> {
        if self.lock().events.is_none() {
            return Err("the settings window's page is not ready".into());
        }
        self.send(event);
        Ok(())
    }

    /// Show the companion `id`: now if the page is ready, else when it attaches.
    fn show(&self, id: &str) {
        let mut st = self.lock();
        match st.events.as_ref() {
            Some(events) => {
                let _ = events.send(PanelEvent::Show { id: id.to_string() });
            }
            None => st.show = Some(id.to_string()),
        }
    }

    /// Point out the part `part`: now if the page is ready, else when it attaches.
    fn reveal(&self, part: &str) {
        let mut st = self.lock();
        match st.events.as_ref() {
            Some(events) => {
                let _ = events.send(PanelEvent::Reveal { part: part.to_string() });
            }
            None => st.reveal = Some(part.to_string()),
        }
    }

    /// A setting changed on the page `from`.
    pub fn stored(&self, from: &str, key: &str, value: &str) {
        if from != LABEL {
            self.send(PanelEvent::Stored { key: key.to_string(), value: value.to_string() });
        }
    }

    /// The app itself changed a setting the page shows (the list of apps companions have been in).
    pub fn changed(&self, key: &str, value: &str) {
        self.send(PanelEvent::Stored { key: key.to_string(), value: value.to_string() });
    }

    pub fn settings_write(&self, status: WriteStatus) {
        self.send(PanelEvent::SettingsWrite(status));
    }

    pub fn autostart(&self, status: crate::autostart::Status) {
        self.send(PanelEvent::StartWithWindows { on: status.on, blocked: status.blocked });
    }

    /// A companion stopped with an error on its overlay.
    pub fn failed(&self, who: Failed) {
        self.send(PanelEvent::Failed(who));
    }

    pub fn cast_changed(&self, now: OnScreen) {
        self.send(PanelEvent::Cast(now));
    }

    /// Everyone was hidden, or shown again.
    pub fn paused(&self, on: bool) {
        self.send(PanelEvent::Paused { on });
    }

    /// `modes.rs` calls it under its own lock, so the pages hear the changes in their order.
    pub fn mode_changed(&self, changed: Changed) {
        self.send(PanelEvent::Mode(changed));
    }

    /// The same for what is saved for the modes.
    pub fn modes_saved(&self, saved: &SavedModes) {
        self.send(PanelEvent::Modes(saved.clone()));
    }

    pub fn fine_screen(&self, on: bool) {
        self.send(PanelEvent::FineScreen { on });
    }

    /// A made companion was saved: its whole file.
    pub fn made_saved(&self, id: &str, rev: u64, text: &str) {
        self.send(PanelEvent::MadeSaved { id: id.to_string(), rev, text: text.to_string() });
    }

    pub fn made_removed(&self, id: &str, rev: u64) {
        self.send(PanelEvent::MadeRemoved { id: id.to_string(), rev });
    }

    /// A draft was saved: its whole file.
    pub fn draft_saved(&self, id: &str, rev: u64, text: &str) {
        self.send(PanelEvent::DraftSaved { id: id.to_string(), rev, text: text.to_string() });
    }

    pub fn file_problems(&self, draft: bool, rev: u64, problems: Vec<crate::kept::ListedProblem>) {
        self.send(PanelEvent::FileProblems { draft, rev, problems });
    }

    pub fn draft_removed(&self, id: &str, rev: u64) {
        self.send(PanelEvent::DraftRemoved { id: id.to_string(), rev });
    }

    /// The window should close: asks the page to send what still waits there.
    fn ask_to_close(&self) -> Close {
        let mut st = self.lock();
        if st.closing.is_some() {
            return Close::Waiting;
        }
        st.ask_page()
    }

    /// "Install update" has a thread of its own. Give the page the usual chance to send
    /// what was typed, and to keep the window open once if something couldn't be saved.
    fn finish_for_update(&self, timeout: impl FnOnce(u64)) -> bool {
        let (send, answer) = mpsc::channel();
        let ticket = {
            let mut st = self.lock();
            if st.quits.is_some() || st.closing.is_some() {
                return false;
            }
            if st.events.is_none() {
                return true;
            }
            st.update = Some(send);
            let Close::Asked(ticket) = st.ask_page() else { return false };
            ticket
        };
        match answer.recv_timeout(CLOSE_WAIT) {
            Ok(()) => true,
            Err(mpsc::RecvTimeoutError::Disconnected) => false,
            Err(mpsc::RecvTimeoutError::Timeout) => {
                timeout(ticket);
                answer.try_recv().is_ok()
            }
        }
    }

    /// The app should quit: asks the page the same way, also when the window closes already, and gives it more
    /// time. A second Quit goes through whatever the page says, and at once while the first still waits for it.
    /// A held key or a double press isn't a second one.
    fn ask_to_quit(&self, now: Instant) -> Close {
        let mut st = self.lock();
        if let Some(quit) = &mut st.quits {
            if now < quit.asked + SAME_QUIT {
                return Close::Waiting;
            }
            quit.by = now;
            quit.without_page = false;
            st.goes();
            return Close::Now;
        }
        if let Some(said) = st.said.filter(|_| !st.going) {
            let ago = now.saturating_duration_since(said.at);
            if said.held == Held::Quit && ago < SAME_QUIT {
                return Close::Waiting;
            }
            // What nobody can have read yet, or was said long ago, is said again (`keeps`).
            if said.saved || !(SAME_QUIT..SAID_LASTS).contains(&ago) {
                st.said = None;
            }
        }
        st.update = None;
        st.quits = Some(Quit { asked: now, by: now + QUIT_WAIT, without_page: st.events.is_none() && !st.going });
        st.ask_page()
    }

    /// A tray Quit with no settings window discovered a write failure. Ask the
    /// page as soon as it attaches, just once. A repeated Quit still gets through.
    fn ask_after_failed_write(&self) -> Option<u64> {
        let mut st = self.lock();
        let quit = st.quits.as_mut()?;
        if !quit.without_page {
            return None;
        }
        quit.without_page = false;
        st.going = false;
        st.tickets += 1;
        st.closing = Some(st.tickets);
        Some(st.tickets)
    }

    /// How long whatever is still being written may take when the app ends (`save_all`): the rest of QUIT_WAIT,
    /// all of it when nobody asked to quit (the session ends, an update starts), and always a MOMENT, which is
    /// enough on a disk that works.
    pub fn quit_by(&self) -> Instant {
        let now = Instant::now();
        self.lock().quits.map_or(now + QUIT_WAIT, |quit| quit.by).max(now + MOMENT)
    }

    /// Whether the window goes now that the page answered `ticket`, or had its time: once for a
    /// ticket, and not when the window was asked for again meanwhile.
    fn may_go(&self, ticket: u64) -> bool {
        let mut st = self.lock();
        if st.closing != Some(ticket) {
            return false;
        }
        st.goes();
        true
    }

    /// The page answered `ticket` with something to say first, so the window stays open, and the app runs on if
    /// it was to quit: what was held, but only the first time. The next time the window goes, whatever its page
    /// answers, unless everything was saved in between (`all_saved`), and so does the app when Quit is asked
    /// for again soon (`ask_to_quit`). Nothing is left of a Quit that was held.
    fn keeps(&self, ticket: u64, now: Instant) -> Option<Held> {
        let mut st = self.lock();
        if st.said.is_some_and(|said| !said.saved) || st.closing != Some(ticket) {
            return None;
        }
        st.closing = None;
        st.update = None;
        let held = if st.quits.take().is_some() { Held::Quit } else { Held::Closing };
        st.said = Some(Said { at: now, held, saved: false });
        Some(held)
    }

    /// Whether the window that stayed open for `ticket` still has that to say, when it is about to come to the front
    /// for it (`say_first`): not once it is gone or going, even if there is a new one, nor when it was asked to close
    /// again, everything is saved, or the app quits.
    fn still_says(&self, ticket: u64) -> bool {
        let st = self.lock();
        st.said.is_some_and(|said| !said.saved) && st.tickets == ticket && st.closing.is_none() && !st.going && st.quits.is_none()
    }

    /// The page of a window that stayed open says that nothing is unsaved there any more, with the ticket it
    /// stayed for: what it has to say the next time is new, and keeps the window once again.
    fn all_saved(&self, ticket: u64) {
        let mut st = self.lock();
        if st.closing.is_none() && st.tickets == ticket {
            if let Some(said) = &mut st.said {
                said.saved = true;
            }
        }
    }

    /// Asked for again while it was about to close: true when it stays, false when it is too late for
    /// that and it opens again once it is gone, or when the app is to quit: that goes on.
    fn stays(&self) -> bool {
        let mut st = self.lock();
        if st.quits.is_some() {
            return false;
        }
        st.closing = None;
        st.update = None;
        st.again = st.going;
        !st.going
    }

    /// A page hears from now on what the settings window is told, and gets what it was to show first. None for
    /// one whose window is on its way out: that is for the next one. One that was loaded again has said nothing
    /// yet, and is asked what the one before didn't answer any more.
    fn attached(&self, events: Channel<PanelEvent>) -> Option<(Option<String>, Option<String>)> {
        let mut st = self.lock();
        if st.going {
            return None;
        }
        st.events = Some(events);
        st.page += 1;
        st.said = None;
        if let Some(ticket) = st.closing {
            st.send_closing(ticket);
        }
        Some((st.show.take(), st.reveal.take()))
    }

    pub fn going(&self) -> bool {
        self.lock().going
    }

    /// A dead renderer cannot answer Close. A window already going away must never be reloaded.
    pub fn page_ended(&self) -> bool {
        let mut st = self.lock();
        st.events = None;
        !st.going
    }

    /// Whether a new window waits for this one to be gone (for tests: `closed` says so when it is).
    #[cfg(test)]
    fn opens_again(&self) -> bool {
        self.lock().again
    }

    /// It is gone. True when it was asked for meanwhile; the new one shows what was asked for.
    fn closed(&self) -> bool {
        let mut st = self.lock();
        let old = std::mem::take(&mut *st);
        st.page = old.page;
        st.tickets = old.tickets;
        st.quits = old.quits;
        if old.again {
            st.show = old.show;
            st.reveal = old.reveal;
        }
        old.again
    }

    /// A page that is there, for tests: what it hears, in order.
    #[cfg(test)]
    pub(crate) fn listen(&self) -> std::sync::Arc<Mutex<Vec<serde_json::Value>>> {
        let heard = std::sync::Arc::new(Mutex::new(Vec::new()));
        let into = std::sync::Arc::clone(&heard);
        self.lock().events = Some(Channel::new(move |body| {
            if let tauri::ipc::InvokeResponseBody::Json(text) = body {
                into.lock().unwrap().push(serde_json::from_str(&text).unwrap());
            }
            Ok(())
        }));
        heard
    }
}

impl PanelState {
    /// Asks the page to send what still waits there, with a new ticket.
    fn ask_page(&mut self) -> Close {
        let ticket = self.tickets + 1;
        if !self.send_closing(ticket) {
            if self.update.take().is_some() {
                return Close::Waiting;
            }
            self.goes();
            return Close::Now;
        }
        self.tickets = ticket;
        self.closing = Some(ticket);
        Close::Asked(ticket)
    }

    /// False when there is no page.
    fn send_closing(&self, ticket: u64) -> bool {
        let wait = if self.quits.is_some() || self.update.is_some() { ANSWER_TO_QUIT } else { ANSWER_TO_CLOSE };
        self.events.as_ref().is_some_and(|events| events.send(PanelEvent::Closing { ticket, wait }).is_ok())
    }

    /// The window goes, and its page with it: what is to be shown from now on is for the next one.
    fn goes(&mut self) {
        if let Some(update) = self.update.take() {
            let _ = update.send(());
        }
        self.closing = None;
        self.going = true;
        self.events = None;
    }
}

/// A second launch may have reached the plugin before setup finished.
pub fn started(app: &AppHandle) {
    let asked = std::mem::take(&mut app.state::<Panel>().lock().again);
    if asked {
        open(app);
    }
}

/// Opens the settings window, or brings it to the front when it is open. From any thread.
pub fn open(app: &AppHandle) {
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        // Wait for setup, including a possible move or repair. A copy that just exits
        // never opens a window.
        if handle.try_state::<crate::Watching>().is_none() {
            handle.state::<Panel>().lock().again = true;
            return;
        }
        #[cfg(target_os = "macos")]
        about_to_show(&handle);
        if let Some(window) = handle.get_webview_window(LABEL) {
            // One on its way out goes in its own time (`take_down.rs`: sooner, it could take the app along), and
            // when it is gone the next one opens (`WindowEvent::Destroyed`).
            if handle.state::<Panel>().stays() {
                let _ = come_forward(&handle, &window);
            }
            return;
        }
        if let Err(e) = build(&handle) {
            #[cfg(target_os = "macos")]
            crate::macos::front::settings_closed(&handle);
            handle.state::<Overlays>().logger()(serde_json::json!({ "kind": "error", "message": format!("the settings window did not open: {e}") }));
        }
    });
}

/// macOS: the app is one with a Dock icon and a menu bar while the window is open, and gives the keyboard back when it
/// closes (`macos/front.rs`). Not in a test on a computer in use, which is not to see anything.
#[cfg(target_os = "macos")]
fn about_to_show(app: &AppHandle) {
    if !app.state::<Overlays>().stays_behind() {
        crate::macos::front::settings_opening();
    }
}

/// Shows the window in front with the keyboard, as the person who asked for it expects; in a test on a
/// computer in use (`Overlays::stays_behind`) behind everything instead.
fn come_forward(app: &AppHandle, window: &WebviewWindow) -> tauri::Result<()> {
    if app.state::<Overlays>().stays_behind() {
        crate::overlay::show_behind(window);
        return Ok(());
    }
    window.unminimize()?;
    window.show()?;
    window.set_focus()?;
    // macOS: a window comes in front of another app's only with its own app, and whether that becomes the active one
    // is up to the system (macOS 14). In front it is all the same. (`set_focus` asks for it, but not for a window that
    // is still coming out of the Dock.)
    #[cfg(target_os = "macos")]
    {
        crate::overlay::show_in_front(window);
        crate::macos::front::settings_in_front(app);
    }
    Ok(())
}

/// The page has something to say before the window closes or the app quits (`Panel::keeps`), and now it is where
/// that can be read: it may be minimized or have other windows over it. After Quit it comes as with the tray's
/// Settings…, since the app was to end and is still there. After closing it never takes the keyboard: whoever
/// closed it may be typing somewhere else by now. From any thread.
fn say_first(app: &AppHandle, ticket: u64, held: Held) {
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        let overlays = handle.state::<Overlays>();
        let window = handle.get_webview_window(LABEL).filter(|_| handle.state::<Panel>().still_says(ticket));
        overlays.logger()(serde_json::json!({ "kind": "panel", "says_first": ticket, "held": held, "raised": window.is_some() }));
        match window {
            Some(window) if held == Held::Quit => {
                #[cfg(target_os = "macos")]
                about_to_show(&handle);
                let _ = come_forward(&handle, &window);
            }
            Some(window) if overlays.stays_behind() => crate::overlay::show_behind(&window),
            Some(window) => overlays.raise_quietly(&window),
            None => {}
        }
    });
}

/// The look the menu chose for the window (`settings_look`), or as long as there is none, the computer's theme on the menu's first color.
fn look(app: &AppHandle) -> Look {
    Look::kept(&app.state::<Settings>()).unwrap_or(Look { theme: None, light: BACKGROUND_LIGHT, dark: BACKGROUND_DARK })
}

fn build(app: &AppHandle) -> tauri::Result<()> {
    let look = look(app);
    // Made at the size it keeps: on macOS a change of size waits for the event loop, so
    // `place_on_primary` would still measure the window as it was, and put it too high.
    let given = app.state::<Settings>().get(SIZE).and_then(|size| read_size(&size));
    let (width, height) = app.primary_monitor().ok().flatten().map_or((WIDTH, HEIGHT), |monitor| size_on(&monitor, given));
    let builder = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App(PAGE.into()))
        .title(app.state::<Identity>().name())
        .inner_size(width, height)
        .min_inner_size(width.min(MIN_WIDTH), height.min(MIN_HEIGHT))
        .background_color(look.ground(tauri::Theme::Light))
        .additional_browser_args(crate::BROWSER_ARGS)
        // Windows: https://tauri.localhost, where the overlays have http. That makes it another site, so its page gets a
        // renderer of its own for as long as the window is there, as on macOS: in the overlays' (`BROWSER_ARGS`) nobody
        // on the screen moves while it starts or works. Other systems ignore this.
        .use_https_scheme(true)
        // Files dropped here are the page's (`app/drops.js`): Tauri would keep them from it.
        .disable_drag_drop_handler()
        .visible(false);
    // macOS: Tauri's usual title bar lays the page under it, so the page would be the title bar's
    // height short (the desktop row at the bottom cut off). This one has the page below it, in
    // the window's background, with the title in the system's letters for it.
    #[cfg(target_os = "macos")]
    let builder = builder.title_bar_style(tauri::TitleBarStyle::Transparent);
    // (There Tauri's theme is the whole app's: `Look::wear` does it for the window alone.)
    #[cfg(not(target_os = "macos"))]
    let builder = builder.theme(look.theme);
    let window = builder.build()?;
    #[cfg(windows)]
    crate::overlay::watch_page(&window);
    // Whether the computer is dark the window can tell once it's made (it isn't shown yet).
    look.wear(&window);
    let closing = app.clone();
    let fit_queued = Arc::new(AtomicBool::new(false));
    window.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            // It never goes by itself, not even with nothing to wait for: `gone` takes it down.
            api.prevent_close();
            if !waits_for_page(&closing) {
                gone(&closing);
            }
        }
        if let WindowEvent::ThemeChanged(computer) = event {
            if let Some(window) = closing.get_webview_window(LABEL) {
                self::look(&closing).follow(&window, *computer);
            }
        }
        if matches!(event, WindowEvent::Moved(_) | WindowEvent::Resized(_) | WindowEvent::ScaleFactorChanged { .. })
            && !fit_queued.swap(true, Ordering::Relaxed)
        {
            // Tauri runs main-thread tasks inline when called here. Post from another thread
            // so the native event can finish applying its size and position first.
            let app = closing.clone();
            let queued = Arc::clone(&fit_queued);
            tauri::async_runtime::spawn(async move {
                let handle = app.clone();
                let _ = app.run_on_main_thread(move || {
                    queued.store(false, Ordering::Relaxed);
                    fit_open(&handle);
                });
            });
        }
        if let WindowEvent::Destroyed = event {
            closing.state::<Overlays>().window_closed(LABEL);
            let again = closing.state::<Panel>().closed();
            closing.state::<SaveAs>().settings_closed();
            closing.state::<Installed>().settings_closed();
            closing.state::<Overlays>().logger()(serde_json::json!({ "kind": "panel", "closed": true }));
            if again {
                // From another thread, so it is built after this event and not in the middle of it.
                let app = closing.clone();
                tauri::async_runtime::spawn(async move { open(&app) });
            }
        }
    });
    #[cfg(target_os = "macos")]
    crate::overlay::no_full_screen(&window);
    place_on_primary(app, &window);
    fit_open(app);
    come_forward(app, &window)?;
    // Which window it is, for the debug log: it can stand in the companions' world like any other.
    app.state::<Overlays>().logger()(serde_json::json!({ "kind": "panel", "window": crate::overlay::world_name(&window) }));
    Ok(())
}

/// The longest the closing window waits for its page. It answers in a moment, but on a slow computer it can be busy
/// for a second or two after it opened, and what was typed there would be lost.
const CLOSE_WAIT: Duration = Duration::from_secs(3);
/// How long the page itself waits, in ms, for what is still on its way, before it says that this isn't saved
/// (`PanelEvent::Closing`): well inside CLOSE_WAIT, also when it was busy for a second first. Longer when the app
/// quits: slow isn't unsaved, and a Quit that was held has to be asked for again.
const ANSWER_TO_CLOSE: u64 = 700;
const ANSWER_TO_QUIT: u64 = 1500;
/// The longest that Quit takes, counted from when the one that ends the app is asked for: the page's answer, a
/// made companion or draft whose change is still running and the settings share it. The last MOMENT of the four
/// seconds is for the app's end (Windows gives an app five when its session ends).
const QUIT_WAIT: Duration = Duration::from_millis(3800);
const MOMENT: Duration = Duration::from_millis(200);
/// Asked for again within this time, it is still the same Quit (a held key, a double press): from when it was
/// asked for, and from when the page said something instead. Neither moves, so the next Quit always gets through.
const SAME_QUIT: Duration = Duration::from_secs(1);
/// How long what the page said counts for the next Quit. After that it is said once more, as it is by then.
const SAID_LASTS: Duration = Duration::from_secs(60);

/// The window was asked to close. True when it has to wait: its page may still have changes to send,
/// since a change waits for the one before it (`app/store.js`, `app/made-host.js`), or something typed
/// that isn't saved yet. It then goes when the page answers (`settings_sent`; the page can keep it
/// once), or after CLOSE_WAIT without an answer: the limit is kept here, so a page that hangs can't
/// keep the window.
fn waits_for_page(app: &AppHandle) -> bool {
    waits(app, app.state::<Panel>().ask_to_close())
}

/// Quit was asked for (`tray::quit_app`). True when it waits for the page of the open window, in the same way
/// and no longer. The app then quits by itself (`go`), unless something isn't saved: then it runs on as if nobody
/// had asked, and the window says so (`Panel::keeps`). What it takes to save the rest comes after that (`quit_by`).
pub fn quit_waits(app: &AppHandle) -> bool {
    waits(app, app.state::<Panel>().ask_to_quit(Instant::now()))
}

pub fn warn_before_quit(app: &AppHandle) -> bool {
    if !app.state::<Settings>().write_status().failed {
        return false;
    }
    let Some(ticket) = app.state::<Panel>().ask_after_failed_write() else { return false };
    open(app);
    waits(app, Close::Asked(ticket))
}

pub fn finish_for_update(app: &AppHandle) -> bool {
    app.state::<Panel>().finish_for_update(|ticket| go(app, ticket))
}

fn waits(app: &AppHandle, close: Close) -> bool {
    match close {
        Close::Now => false,
        Close::Waiting => true,
        Close::Asked(ticket) => {
            let later = app.clone();
            let limit = std::thread::Builder::new().name("companions-closing".into()).spawn(move || {
                std::thread::sleep(CLOSE_WAIT);
                go(&later, ticket);
            });
            // Without the limit it doesn't wait at all.
            limit.is_ok() || !app.state::<Panel>().may_go(ticket)
        }
    }
}

/// The window goes, if it is still waiting on `ticket`, or the whole app when it is about to quit. From any
/// thread.
fn go(app: &AppHandle, ticket: u64) {
    let panel = app.state::<Panel>();
    if !panel.may_go(ticket) {
        return;
    }
    if panel.lock().quits.is_some() {
        // Gone from the screen at once: what is typed from now on would be lost.
        if let Some(window) = app.get_webview_window(LABEL) {
            let _ = window.hide();
        }
        crate::tray::quit_now(app);
        return;
    }
    gone(app);
}

/// The window goes from the screen now, and is taken down (`WindowEvent::Destroyed`). From any thread.
fn gone(app: &AppHandle) {
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        if let Some(window) = handle.get_webview_window(LABEL) {
            keep_size(&handle, &window);
            crate::take_down::take_down(window);
            // macOS: the app you were in gets the keyboard back, and this one leaves the Dock.
            #[cfg(target_os = "macos")]
            crate::macos::front::settings_closed(&handle);
        }
    });
}

/// Before the window goes: the size somebody gave it is kept, and nothing when it has the one it opens with by itself. (Nor a zoomed one's, and not
/// when the whole app quits with the window open: that waits for nothing it doesn't need.) On the main thread.
fn keep_size(app: &AppHandle, window: &WebviewWindow) {
    if window.is_minimized().unwrap_or(true) || window.is_maximized().unwrap_or(true) {
        return;
    }
    let (Ok(inner), Ok(scale), Ok(Some(monitor))) = (window.inner_size(), window.scale_factor(), app.primary_monitor()) else { return };
    let size = inner.to_logical::<f64>(scale);
    let settings = app.state::<Settings>();
    match given_size((size.width, size.height), size_on(&monitor, None)) {
        Some(text) => {
            let _ = settings.set(SIZE, &text);
        }
        None => settings.remove(SIZE),
    }
}

/// What is kept of a size, beside the one the window opens with by itself.
fn given_size(size: (f64, f64), own: (f64, f64)) -> Option<String> {
    let is_own = (size.0 - own.0).abs() <= 1.0 && (size.1 - own.1).abs() <= 1.0;
    (!is_own).then(|| format!("{}x{}", size.0.round(), size.1.round()))
}

fn read_size(text: &str) -> Option<(f64, f64)> {
    let (width, height) = text.split_once('x')?;
    Some((f64::from(width.parse::<u16>().ok()?), f64::from(height.parse::<u16>().ok()?)))
}

/// Centered on the primary monitor's work area, but with room for companions above it (`ABOVE`), and no
/// bigger than the area. Moving onto a monitor at another scale makes Windows resize the window, so the
/// second pass centers it again at its new size.
fn place_on_primary(app: &AppHandle, window: &WebviewWindow) {
    let Ok(Some(monitor)) = app.primary_monitor() else { return };
    let work = *monitor.work_area();
    let scale = monitor.scale_factor();
    for _ in 0..2 {
        let Ok(outer) = window.outer_size() else { return };
        let x = work.position.x + (work.size.width as i32 - outer.width as i32).max(0) / 2;
        let y = work.position.y + room_above(work.size.height as i32 - outer.height as i32, scale);
        let _ = window.set_position(PhysicalPosition::new(x, y));
    }
}

#[derive(Clone, Copy, PartialEq)]
struct WindowFit {
    origin: PhysicalPosition<i32>,
    area: PhysicalSize<u32>,
    frame: PhysicalSize<u32>,
    scale: f64,
}

impl WindowFit {
    fn limit(self, inner: PhysicalSize<u32>) -> PhysicalSize<u32> {
        PhysicalSize::new(
            inner.width.min(self.area.width.saturating_sub(self.frame.width)).max(1),
            inner.height.min(self.area.height.saturating_sub(self.frame.height)).max(1),
        )
    }

    fn minimum(self) -> PhysicalSize<u32> {
        self.limit(tauri::LogicalSize::new(MIN_WIDTH, MIN_HEIGHT).to_physical(self.scale))
    }

    fn position(self, pos: PhysicalPosition<i32>, inner: PhysicalSize<u32>) -> PhysicalPosition<i32> {
        let spare_x = self.area.width.saturating_sub(inner.width + self.frame.width) as i32;
        let spare_y = self.area.height.saturating_sub(inner.height + self.frame.height) as i32;
        PhysicalPosition::new(
            pos.x.clamp(self.origin.x, self.origin.x + spare_x),
            pos.y.clamp(self.origin.y, self.origin.y + spare_y),
        )
    }
}

/// Refit an open settings window when its display, scale or usable area changes.
pub(crate) fn fit_open(app: &AppHandle) {
    let Some(window) = app.get_webview_window(LABEL) else { return };
    if window.is_minimized().unwrap_or(false) || window.is_maximized().unwrap_or(false) {
        return;
    }
    let Some(monitor) = window.current_monitor().ok().flatten().or_else(|| app.primary_monitor().ok().flatten()) else { return };
    let (Ok(inner), Ok(outer), Ok(pos)) = (window.inner_size(), window.outer_size(), window.outer_position()) else { return };
    let work = monitor.work_area();
    let fit = WindowFit {
        origin: work.position, area: work.size, scale: monitor.scale_factor(),
        frame: PhysicalSize::new(outer.width.saturating_sub(inner.width), outer.height.saturating_sub(inner.height)),
    };
    let panel = app.state::<Panel>();
    let area_changed = {
        let mut state = panel.lock();
        state.fit.replace(fit) != Some(fit)
    };
    if !area_changed && fit.limit(inner) == inner {
        return;
    }
    let minimum = fit.minimum();
    if area_changed {
        let _ = window.set_min_size(Some(minimum));
    }
    let size = fit.limit(PhysicalSize::new(inner.width.max(minimum.width), inner.height.max(minimum.height)));
    if size != inner {
        let _ = window.set_size(size);
    }
    let position = fit.position(pos, size);
    if position != pos {
        let _ = window.set_position(position);
    }
}

/// The page's size on this monitor, in logical pixels. `given`: the size somebody gave the window, if they did.
fn size_on(monitor: &tauri::Monitor, given: Option<(f64, f64)>) -> (f64, f64) {
    let (area, scale) = (monitor.work_area().size, monitor.scale_factor());
    size_in(f64::from(area.width) / scale, f64::from(area.height) / scale, given)
}

/// The page's size in a work area (all in logical pixels). 48: the title bar and a little space around.
fn size_in(width: f64, height: f64, given: Option<(f64, f64)>) -> (f64, f64) {
    let (wide, most) = (width - 16.0, height - 48.0);
    let (w, h) = given.map_or((WIDTH, HEIGHT.min((most - ABOVE).max(LOW))), |(w, h)| (w.max(MIN_WIDTH), h.max(MIN_HEIGHT)));
    (w.min(wide).max(1.0), h.min(most).max(1.0))
}

/// How much of the `spare` height goes above the window: half, or what companions need.
fn room_above(spare: i32, scale: f64) -> i32 {
    let spare = spare.max(0);
    (spare / 2).max((ABOVE * scale).ceil() as i32).min(spare)
}

// ---------- commands (the settings page calls these) ----------

pub(crate) fn check(window: &WebviewWindow) -> Result<(), String> {
    if window.label() == LABEL {
        Ok(())
    } else {
        Err(format!("{} is not the settings window", window.label()))
    }
}

/// Opens the settings window showing the companion `id`, or brings it to the front showing it.
pub fn open_showing(app: &AppHandle, id: &str) {
    app.state::<Panel>().show(id);
    open(app);
}

/// Opens the settings window at the part `part`, or brings it to the front there.
fn open_revealing(app: &AppHandle, part: &str) {
    app.state::<Panel>().reveal(part);
    open(app);
}

/// Tests only (`test_commands.rs`): the open window's page asks for a Show me as its button does.
pub fn try_show_me(app: &AppHandle, id: &str, key: &str) -> Result<(), String> {
    app.state::<Panel>().by_test(PanelEvent::TryShowMe { id: id.to_string(), key: key.to_string() })
}

/// Tests only: the open window's page does this as a person's mouse and keyboard would, and logs whether it could.
pub fn by_hand(app: &AppHandle, hand: Hand) -> Result<(), String> {
    app.state::<Panel>().by_test(PanelEvent::ByHand(hand))
}

/// The page is ready: every setting, who is on screen and whether the app starts with the system.
/// The channel is in place before any of them is read, so nothing changed meanwhile is missed.
/// The made companions come along, and none comes or goes meanwhile: everyone on screen is known. The
/// drafts are read after that, so neither waits for the other.
#[tauri::command]
pub async fn settings_attach(
    window: WebviewWindow,
    panel: tauri::State<'_, Panel>,
    overlays: tauri::State<'_, Overlays>,
    settings: tauri::State<'_, Settings>,
    autostart: tauri::State<'_, Autostart>,
    made: tauri::State<'_, crate::made::Made>,
    drafts: tauri::State<'_, crate::drafts::Drafts>,
    events: Channel<PanelEvent>,
) -> Result<PanelConfig, String> {
    check(&window)?;
    let mut config = {
        let _still = made.hold();
        let (show, reveal) = panel.attached(events).ok_or("this window is closing")?;
        let start = autostart.status();
        let page = panel.lock().page;
        overlays.page_attached(LABEL, page);
        let (store, saved_modes) = settings.for_page();
        PanelConfig {
            page,
            version: window.app_handle().package_info().version.to_string(),
            store,
            saved_modes,
            cast: {
                let present = overlays.present();
                panel.lock().present.clone_from(&present);
                present
            },
            made: made.whole(),
            made_problems: made.listed_problems(),
            drafts: Listing::default(),
            draft_problems: Vec::new(),
            failed: overlays.failures(),
            saves_settings: settings.saves(),
            newer_settings: settings.from_newer_app(),
            settings_kept_aside: settings.kept_aside().map(str::to_owned),
            settings_write: settings.write_status(),
            paused: overlays.is_paused(),
            mode: overlays.modes().now(&settings),
            start_with_windows: start.on,
            start_blocked: start.blocked,
            click_opens_by_default: crate::cast::DEFAULT_CAST,
            over_full_screen_default: crate::overlay::OVER_FULL_SCREEN_DEFAULT,
            fine_screen: overlays.fine_screen(),
            places: cfg!(any(windows, target_os = "macos")),
            pages_on: [Engine::Chromium, Engine::WebKit].into_iter().filter(|e| e.pages_on()).collect(),
            no_inside: crate::places::NO_INSIDE,
            dock: cfg!(target_os = "macos"),
            #[cfg(target_os = "macos")]
            accessibility: Some(crate::system::trusted()),
            #[cfg(not(target_os = "macos"))]
            accessibility: None,
            #[cfg(target_os = "macos")]
            desktop_pictures: Some(crate::system::desktop_folder().access().name()),
            #[cfg(not(target_os = "macos"))]
            desktop_pictures: None,
            show,
            reveal,
            debug: overlays.logging(),
        }
    };
    {
        let _still = drafts.hold();
        config.drafts = drafts.whole();
        config.draft_problems = drafts.listed_problems();
    }
    overlays.logger()(serde_json::json!({
        "kind": "panel", "cast": config.cast.len(), "settings": config.store.len(), "autostart": { "on": config.start_with_windows, "blocked": config.start_blocked },
        "reveal": config.reveal, "accessibility": config.accessibility, "desktop_pictures": config.desktop_pictures,
    }));
    Ok(config)
}

/// Keep an open menu in step when a page stops answering or comes back. Membership on disk is unchanged.
pub(crate) fn refresh_presence(parts: &Parts<'_>) {
    if parts.panel.lock().events.is_none() {
        return;
    }
    let _still = parts.made.hold();
    let companions = parts.overlays.present();
    if parts.panel.lock().present != companions {
        parts.panel.send(PanelEvent::Cast(OnScreen { rev: parts.made.next_rev(), companions }));
    }
}

/// A companion turned on or off in the settings, or on again after it stopped with an error. Answers
/// with who is on screen now (also when nothing changed), once that is saved in the file too. With the
/// code `list-not-saved` the screen has changed all the same, and the refusal's `now` says who is on it,
/// but at the next start it may be as it was before; the settings try again.
#[tauri::command]
pub async fn set_on_screen(window: WebviewWindow, id: String, on: bool) -> Result<OnScreen, Refused> {
    // Off the threads the pages' commands share: saving waits for the disk.
    on_disk(asked_by_settings(&window)?, move |parts| switch(parts, &id, on)).await
}

/// Turns the companion `id` on or off (`set_on_screen`).
pub(crate) fn switch(parts: &Parts<'_>, id: &str, on: bool) -> Result<OnScreen, Refused> {
    // No made companion comes or goes meanwhile: nobody who was just deleted appears, and every
    // overlay knows a new one before it is told to show it.
    let _still = parts.made.hold();
    if !parts.is_companion(id) {
        return Err(refused(Code::NotFound, format!("{id} is not a companion")));
    }
    put_on_screen(parts, id, on, None)
}

/// Puts `id` on screen or takes it off, tells the settings window who is on screen now, and saves
/// that at once. `place` is where in the saved list it comes back (none: where it is, or at the end).
/// The caller holds `Made::hold`. Refused with `list-not-saved` when it couldn't be saved; the settings
/// try again.
pub(crate) fn put_on_screen(parts: &Parts<'_>, id: &str, on: bool, place: Option<usize>) -> Result<OnScreen, Refused> {
    let Parts { settings, overlays, panel, made, .. } = parts;
    let mut stored = Ok(false);
    let present = overlays.set_on_screen(id, on, |companions, unavailable| {
        let mut before = settings.get(crate::cast::SAVED_KEY);
        if let Some(place) = place {
            before = Some(crate::cast::saved_with(before.as_deref(), id, place));
        }
        let removed = (!on).then_some(id);
        let list = crate::cast::saved_after(before.as_deref(), companions, removed, |x| parts.is_companion(x) && !unavailable.contains(x));
        stored = settings.set(crate::cast::SAVED_KEY, &list);
    });
    // Made::hold orders this announcement with design changes and presence refreshes.
    let now = OnScreen { rev: made.next_rev(), companions: present };
    panel.cast_changed(now.clone());
    let saved = stored.map_err(|e| e.to_string()).and_then(|_| settings.flush().map_err(|e| e.to_string()));
    match saved {
        Ok(()) => Ok(now),
        Err(e) => Err(Refused { now: Some(Now::Screen(now)), ..refused(Code::ListNotSaved, format!("who is on screen could not be saved: {e}")) }),
    }
}

/// Where `id` is in the saved list of who is on screen, if it is in there.
pub(crate) fn place_on_screen(parts: &Parts<'_>, id: &str) -> Option<usize> {
    crate::cast::place(parts.settings.get(crate::cast::SAVED_KEY).as_deref(), id)
}

/// Once the page has sent its last changes, wait for their write before it answers Closing.
#[tauri::command]
pub async fn settings_flush(window: WebviewWindow) -> Result<WriteStatus, String> {
    check(&window)?;
    let app = window.app_handle().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let settings = app.state::<Settings>();
        let _ = settings.flush();
        settings.write_status()
    }).await.map_err(|e| e.to_string())
}

/// The page's answer to `Closing`: everything it had to send is in the app, and the window goes, or the app quits.
/// With `stay` something of it isn't: the window stays open, once, and comes to the front, where its page says
/// what (`say_first`). What was held by that is the answer to the page, none when nothing was: Quit can be asked
/// for while the window closes. Once nothing is unsaved there any more, the page answers the same ticket again
/// without `stay` (`Panel::all_saved`).
#[tauri::command]
pub async fn settings_sent(window: WebviewWindow, panel: tauri::State<'_, Panel>, ticket: u64, stay: bool) -> Result<Option<Held>, String> {
    check(&window)?;
    if !stay {
        panel.all_saved(ticket);
    }
    let held = if stay { panel.keeps(ticket, Instant::now()) } else { None };
    match held {
        Some(held) => say_first(window.app_handle(), ticket, held),
        None => go(window.app_handle(), ticket),
    }
    Ok(held)
}

/// The menu's theme and its two grounds, for the window around it (`look.rs`): at once, and for every window from now on.
/// `theme` is `"light"`, `"dark"` or null, the same as the computer. Anything else is refused, and nothing changes.
#[tauri::command]
pub async fn settings_look(window: WebviewWindow, settings: tauri::State<'_, Settings>, theme: Value, light: Value, dark: Value) -> Result<(), String> {
    check(&window)?;
    let asked = Look::read(&serde_json::json!({ "theme": theme, "light": light, "dark": dark })).ok_or("not a look: a theme or null, and two colors as #rrggbb")?;
    settings.set(crate::look::KEY, &asked.text()).map_err(|e| e.to_string())?;
    let app = window.app_handle().clone();
    let handle = app.clone();
    // (The one that is kept by then, so of two that come at once the last one stays.)
    app.run_on_main_thread(move || look(&handle).wear(&window)).map_err(|e| e.to_string())
}

/// A click on a companion whose switch says so (an overlay's page): the settings window opens, or
/// comes to the front, showing that companion. A click on a companion's offer (`overlay::Offer`)
/// opens it at the offer's `part` instead.
#[tauri::command]
pub async fn open_settings(
    window: WebviewWindow,
    overlays: tauri::State<'_, Overlays>,
    id: String,
    part: Option<String>,
) -> Result<(), String> {
    if !overlays.is_overlay(window.label()) {
        return Err(format!("{} is not an overlay", window.label()));
    }
    if !crate::is_companion(window.app_handle(), &id) {
        return Err(format!("{id} is not a companion"));
    }
    if let Some(part) = part.as_deref().filter(|p| !PARTS.contains(p)) {
        return Err(format!("{part} is not a part of the settings window"));
    }
    overlays.logger()(serde_json::json!({ "kind": "panel", "open": "click", "part": part, "overlay": window.label() }));
    match part {
        Some(part) => open_revealing(window.app_handle(), &part),
        None => open_showing(window.app_handle(), &id),
    }
    Ok(())
}

/// The longest a Show me is waited for: a page that never answers (it was reloaded, its monitor
/// went away) counts as not played after this.
const SHOW_ME_WAIT: std::time::Duration = std::time::Duration::from_secs(6 * 60);

/// Show me (the menu's button): the companion `id` does `key` now (`runtime/showme.js`), with the
/// partner `with` if it needs one, and just `what` of what that key can be (in the snow: `runtime/showme.js`),
/// on the overlay that has it, or visiting the primary monitor (`Overlays::show_me`). Resolves once it is over: whether it played, and the reason why not.
/// The settings window's own runtime never runs, so it plays on an overlay.
#[tauri::command]
pub async fn show_me(window: WebviewWindow, overlays: tauri::State<'_, Overlays>, id: String, key: String, with: Option<String>, what: Option<String>) -> Result<Shown, String> {
    check(&window)?;
    for who in std::iter::once(&id).chain(with.as_ref()) {
        if !crate::is_companion(window.app_handle(), who) {
            return Err(format!("{who} is not a companion"));
        }
    }
    if std::iter::once(&key).chain(what.as_ref()).any(|name| name.is_empty() || name.len() > 64 || name.chars().any(char::is_control)) {
        return Err("not a Show me".into());
    }
    let answer = overlays.show_me(&id, &key, with.as_deref(), what.as_deref())?;
    tauri::async_runtime::spawn_blocking(move || answer.recv_timeout(SHOW_ME_WAIT).unwrap_or_default())
        .await
        .map_err(|e| e.to_string())
}

/// The menu's Hide everyone (`on`) and Show everyone: the same as the tray's item, which then says the other. What
/// it is to be and not a switch, so asking twice for the same is asking once.
#[tauri::command]
pub async fn set_hidden(window: WebviewWindow, on: bool) -> Result<(), String> {
    check(&window)?;
    let app = window.app_handle().clone();
    // Off the threads the pages' commands share: it waits for the UI thread.
    tauri::async_runtime::spawn_blocking(move || crate::tray::set_hidden(&app, on)).await.map_err(|e| e.to_string())
}

/// The settings window's switch: returns whether the app starts with the system now.
#[tauri::command]
pub async fn set_start_with_windows(window: WebviewWindow, on: bool) -> Result<bool, String> {
    check(&window)?;
    crate::tray::set_autostart(window.app_handle(), on)
}

/// The menu's row "Source code": the page where the code is (`homepage` in Cargo.toml; Tauri leaves the bundle's own out
/// of the built app), in the person's browser. The page can't say another address. `COMPANIONS_DEBUG_SOURCE=0` keeps the
/// browser closed (tests on a computer in use, where it would come to the front).
#[tauri::command]
pub async fn open_source(window: WebviewWindow, overlays: tauri::State<'_, Overlays>) -> Result<(), String> {
    check(&window)?;
    let page = env!("CARGO_PKG_HOMEPAGE");
    let stays_closed = std::env::var("COMPANIONS_DEBUG_SOURCE").is_ok_and(|v| v.trim() == "0");
    let opened = match stays_closed {
        true => Ok(()),
        false => tauri::async_runtime::spawn_blocking(move || crate::system::open_page(page)).await.map_err(|e| e.to_string())?,
    };
    overlays.logger()(serde_json::json!({ "kind": "panel", "source": page, "opened": opened.is_ok() && !stays_closed, "error": opened.as_ref().err() }));
    opened
}

/// The menu's "Check for updates": whether there is a newer version (`Updates::check`). It only looks: what is
/// downloaded and installed, and when, stays with `updater.rs`.
#[tauri::command]
pub async fn check_for_updates(window: WebviewWindow) -> Result<Found, String> {
    check(&window)?;
    let app = window.app_handle().clone();
    // Off the threads the pages' commands share: it waits for the network.
    tauri::async_runtime::spawn_blocking(move || app.try_state::<Updates<Real>>().map_or(Found::Unknown, |updates| updates.check()))
        .await
        .map_err(|e| e.to_string())
}

/// The icon of an app in the list of apps companions have been in (`places::SEEN`), `size`
/// pixels square (16 to 256), as RGBA bytes row by row from the top. Only apps in that list: the
/// page names the app, the app knows its file.
#[tauri::command]
pub async fn app_icon(window: WebviewWindow, settings: tauri::State<'_, Settings>, app: String, size: u32) -> Result<tauri::ipc::Response, String> {
    check(&window)?;
    let key = crate::system::app_key(&app);
    let list = crate::places::seen_list(settings.get(crate::places::SEEN).as_deref());
    let file = list.into_iter().find(|e| crate::system::app_key(&e.app) == key).map(|e| e.file).unwrap_or_default();
    if file.is_empty() {
        return Err(format!("no file known for {app}"));
    }
    let size = size.clamp(16, 256);
    seen_icon(move || crate::system::app_icon(&file, size)).await?
        .map(tauri::ipc::Response::new).ok_or_else(|| "no icon".into())
}

async fn seen_icon<T: Send + 'static>(work: impl FnOnce() -> T + Send + 'static) -> Result<T, String> {
    static ICONS: crate::installed::Lookups<4> = crate::installed::Lookups::new();
    ICONS.run(work).await
}

#[cfg(test)]
#[path = "panel_outside_tests.rs"]
mod outside_tests;

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn the_tray_update_waits_for_edits_and_a_refusal_keeps_the_window() {
        for saved in [true, false] {
            let panel = Panel::default();
            assert!(panel.finish_for_update(|_| panic!("no page")));
            let (asked, page) = mpsc::channel();
            panel.lock().events = Some(Channel::new(move |_| {
                asked.send(()).unwrap();
                Ok(())
            }));
            std::thread::scope(|scope| {
                let update = scope.spawn(|| panel.finish_for_update(|_| panic!("the page answered")));
                page.recv_timeout(CLOSE_WAIT).unwrap();
                assert!(!update.is_finished());
                if saved {
                    assert!(panel.may_go(1));
                } else {
                    assert_eq!(panel.keeps(1, Instant::now()), Some(Held::Closing));
                }
                assert_eq!(update.join().unwrap(), saved);
            });
        }
    }

    #[test]
    fn the_closing_window_waits_for_its_page_and_goes_once() {
        let panel = Panel::default();
        assert_eq!(panel.ask_to_close(), Close::Now, "no page yet: nothing to wait for");
        assert!(!panel.closed());
        let heard = panel.listen();
        assert_eq!(panel.ask_to_close(), Close::Asked(1));
        assert_eq!(panel.ask_to_close(), Close::Waiting, "a second click asks no second time");
        assert_eq!(*heard.lock().unwrap(), [json!({ "type": "closing", "ticket": 1, "wait": 700 })]);
        assert!(!panel.may_go(7), "not its ticket");
        assert!(panel.may_go(1), "the page answered");
        assert!(!panel.may_go(1), "its time is over too, but the window went already");
    }

    #[test]
    fn a_window_asked_for_again_stays_and_old_answers_close_nothing() {
        let panel = Panel::default();
        panel.listen();
        assert_eq!(panel.ask_to_close(), Close::Asked(1));
        assert!(panel.stays());
        assert!(!panel.may_go(1));
        // Closed again: a new ticket, and the old answer or limit doesn't cut its wait short.
        assert_eq!(panel.ask_to_close(), Close::Asked(2));
        assert!(!panel.may_go(1));
        assert!(panel.may_go(2));
        // The same over two windows.
        assert!(!panel.closed(), "nobody asked for it again");
        assert_eq!(panel.ask_to_close(), Close::Now, "the page went with its window");
        panel.closed();
        panel.listen();
        assert_eq!(panel.ask_to_close(), Close::Asked(3));
    }

    /// Moments of a test: `ms` after it began.
    fn clock() -> impl Fn(u64) -> Instant {
        let start = Instant::now();
        move |ms| start + Duration::from_millis(ms)
    }

    /// Quit asked for at `at`, and the page has something to say `after` ms later.
    fn held(panel: &Panel, ticket: u64, at: Instant, after: u64) {
        assert_eq!(panel.ask_to_quit(at), Close::Asked(ticket));
        assert_eq!(panel.keeps(ticket, at + Duration::from_millis(after)), Some(Held::Quit));
    }

    /// Whether the app ends for the answer to `ticket`, or for its time being up: not only its window.
    fn ends(panel: &Panel, ticket: u64) -> bool {
        panel.may_go(ticket) && panel.lock().quits.is_some()
    }

    #[test]
    fn a_page_with_something_to_say_keeps_its_window_once() {
        let (panel, at) = (Panel::default(), clock());
        panel.listen();
        assert_eq!(panel.ask_to_close(), Close::Asked(1));
        assert_eq!(panel.keeps(7, at(0)), None, "not its ticket");
        assert_eq!(panel.keeps(1, at(0)), Some(Held::Closing));
        assert!(!panel.may_go(1), "its time is over later, and that closes nothing any more");
        // Closed again: it goes, whatever the page answers, soon or much later.
        assert_eq!(panel.ask_to_close(), Close::Asked(2));
        assert_eq!(panel.keeps(2, at(100_000)), None);
        assert!(panel.may_go(2));
        assert_eq!(panel.keeps(2, at(100_000)), None, "too late");
        panel.closed();
        // The next window can say something again.
        panel.listen();
        assert_eq!(panel.ask_to_close(), Close::Asked(3));
        assert_eq!(panel.keeps(3, at(100_000)), Some(Held::Closing));
    }

    #[test]
    fn a_window_that_stayed_comes_to_the_front_only_while_that_still_counts() {
        let at = clock();
        let stayed = |what: Held| {
            let panel = Panel::default();
            panel.listen();
            let asked = if what == Held::Quit { panel.ask_to_quit(at(0)) } else { panel.ask_to_close() };
            assert_eq!(asked, Close::Asked(1));
            assert!(!panel.still_says(1), "nothing was said yet");
            assert_eq!(panel.keeps(1, at(0)), Some(what));
            assert!(panel.still_says(1));
            panel
        };
        for what in [Held::Closing, Held::Quit] {
            // Asked for from the tray meanwhile, it is the same window.
            let panel = stayed(what);
            assert!(panel.stays());
            assert!(panel.still_says(1));
            // Closed meanwhile, and opened again: that one has nothing to say.
            assert_eq!(panel.ask_to_close(), Close::Asked(2));
            assert!(!panel.still_says(1), "its page was asked again");
            assert!(panel.may_go(2));
            assert!(!panel.still_says(1) && !panel.still_says(2), "it goes");
            panel.closed();
            assert!(!panel.still_says(1) && !panel.still_says(2), "it is gone");
            panel.listen();
            assert!(!panel.still_says(1) && !panel.still_says(2), "a new one");
            // Quitting meanwhile.
            let panel = stayed(what);
            assert_eq!(panel.ask_to_quit(at(1000)), Close::Asked(2));
            assert!(!panel.still_says(1));
            // Everything was saved meanwhile.
            let panel = stayed(what);
            panel.all_saved(1);
            assert!(!panel.still_says(1));
        }
    }

    #[test]
    fn once_everything_was_saved_the_page_can_keep_its_window_again() {
        let (panel, at) = (Panel::default(), clock());
        panel.listen();
        assert_eq!(panel.ask_to_close(), Close::Asked(1));
        assert!(panel.keeps(1, at(0)).is_some());
        panel.all_saved(1);
        assert_eq!(panel.ask_to_close(), Close::Asked(2));
        panel.all_saved(1);
        assert!(panel.keeps(2, at(0)).is_some(), "what it has to say now is new");
        // What it said late, or while the window closes, changes nothing.
        panel.all_saved(1);
        assert_eq!(panel.ask_to_close(), Close::Asked(3));
        panel.all_saved(3);
        assert!(panel.keeps(3, at(0)).is_none(), "closed twice in a row it goes");
        assert!(panel.may_go(3));
    }

    #[test]
    fn a_page_with_something_to_say_holds_quit_once_and_nothing_of_it_is_left() {
        let (panel, at) = (Panel::default(), clock());
        let heard = panel.listen();
        assert_eq!(panel.ask_to_quit(at(0)), Close::Asked(1));
        assert_eq!(*heard.lock().unwrap(), [json!({ "type": "closing", "ticket": 1, "wait": 1500 })], "with more time than to close");
        assert_eq!(panel.keeps(7, at(900)), None, "not its ticket");
        assert_eq!(panel.keeps(1, at(900)), Some(Held::Quit));
        // Everything is as before: its time ends nothing, and what ends the app without anybody asking has its own time.
        assert!(!panel.may_go(1));
        assert!(panel.quit_by() > Instant::now() + QUIT_WAIT - MOMENT);
        assert!(panel.stays(), "the window can be asked for");
        // The next one goes through, whatever the page answers, with all the time there is.
        assert_eq!(panel.ask_to_quit(at(5000)), Close::Asked(2));
        assert_eq!(panel.lock().quits.unwrap().by, at(5000) + QUIT_WAIT);
        assert_eq!(panel.keeps(2, at(5100)), None);
        assert!(ends(&panel, 2));
    }

    #[test]
    fn a_failed_write_on_quit_without_a_window_asks_the_new_page_once() {
        let (panel, at) = (Panel::default(), clock());
        assert_eq!(panel.ask_to_quit(at(0)), Close::Now);
        assert_eq!(panel.ask_after_failed_write(), Some(1));
        let (send, receive) = mpsc::channel();
        let events = Channel::new(move |body| {
            if let tauri::ipc::InvokeResponseBody::Json(text) = body {
                send.send(serde_json::from_str::<Value>(&text).unwrap()).unwrap();
            }
            Ok(())
        });
        assert!(panel.attached(events).is_some());
        assert_eq!(receive.try_recv().unwrap(), json!({ "type": "closing", "ticket": 1, "wait": 1500 }));
        assert_eq!(panel.keeps(1, at(500)), Some(Held::Quit));
        assert_eq!(panel.ask_to_quit(at(2000)), Close::Asked(2));
        assert_eq!(panel.keeps(2, at(2100)), None);
        assert!(ends(&panel, 2));
        assert_eq!(panel.ask_after_failed_write(), None);
    }

    #[test]
    fn quit_without_a_window_or_an_answer_is_not_held() {
        let (panel, at) = (Panel::default(), clock());
        assert_eq!(panel.ask_to_quit(at(0)), Close::Now, "no page: nothing to wait for");
        let panel = Panel::default();
        panel.listen();
        assert_eq!(panel.ask_to_quit(at(0)), Close::Asked(1));
        assert!(ends(&panel, 1), "its time is over");
        assert_eq!(panel.keeps(1, at(3001)), None, "too late");
        assert!(panel.lock().quits.is_some());
    }

    #[test]
    fn a_held_key_or_a_double_press_is_one_quit_and_a_second_one_always_gets_through() {
        let at = clock();
        // Before the page answered.
        let panel = Panel::default();
        panel.listen();
        assert_eq!(panel.ask_to_quit(at(0)), Close::Asked(1));
        for ms in [30, 60, 500, 999] {
            assert_eq!(panel.ask_to_quit(at(ms)), Close::Waiting, "{ms}");
        }
        assert_eq!(panel.ask_to_quit(at(1000)), Close::Now);
        assert!(!panel.may_go(1), "the answer to the first comes too late");
        // After its words appeared: counted from there, however often it was pressed since.
        let panel = Panel::default();
        panel.listen();
        held(&panel, 1, at(0), 200);
        for ms in [230, 260, 1000, 1199] {
            assert_eq!(panel.ask_to_quit(at(ms)), Close::Waiting, "{ms}");
            assert!(panel.lock().quits.is_none());
        }
        assert_eq!(panel.ask_to_quit(at(1200)), Close::Asked(2));
        assert_eq!(panel.keeps(2, at(1210)), None);
        assert!(ends(&panel, 2));
    }

    #[test]
    fn what_was_said_counts_for_the_next_quit_for_a_minute() {
        let at = clock();
        for first in [Held::Closing, Held::Quit] {
            for (ms, holds) in [(1000, false), (59_999, false), (60_000, true), (500_000, true)] {
                let panel = Panel::default();
                panel.listen();
                match first {
                    Held::Quit => held(&panel, 1, at(0), 0),
                    Held::Closing => {
                        assert_eq!(panel.ask_to_close(), Close::Asked(1));
                        assert_eq!(panel.keeps(1, at(0)), Some(Held::Closing));
                    }
                }
                assert_eq!(panel.ask_to_quit(at(ms)), Close::Asked(2));
                assert_eq!(panel.keeps(2, at(ms)), holds.then_some(Held::Quit), "{first:?} and Quit after {ms} ms");
                assert_eq!(ends(&panel, 2), !holds);
            }
        }
    }

    #[test]
    fn quit_right_after_the_window_stayed_is_held_too_since_nobody_can_have_read_why() {
        let (panel, at) = (Panel::default(), clock());
        panel.listen();
        assert_eq!(panel.ask_to_close(), Close::Asked(1));
        assert_eq!(panel.keeps(1, at(0)), Some(Held::Closing));
        held(&panel, 2, at(300), 100);
        assert_eq!(panel.ask_to_quit(at(1400)), Close::Asked(3));
        assert_eq!(panel.keeps(3, at(1400)), None);
        assert!(ends(&panel, 3));
    }

    #[test]
    fn closed_again_right_after_everything_was_saved_the_window_stays_for_a_new_change() {
        let (panel, at) = (Panel::default(), clock());
        panel.listen();
        held(&panel, 1, at(0), 0);
        panel.all_saved(1);
        assert_eq!(panel.ask_to_quit(at(400)), Close::Waiting, "to Quit those words count until somebody can have read them");
        assert_eq!(panel.ask_to_close(), Close::Asked(2));
        assert_eq!(panel.keeps(2, at(500)), Some(Held::Closing), "what is typed and refused in that time isn't lost without a word");
    }

    #[test]
    fn once_everything_was_saved_the_next_quit_is_held_again() {
        let (panel, at) = (Panel::default(), clock());
        panel.listen();
        held(&panel, 1, at(0), 0);
        panel.all_saved(1);
        held(&panel, 2, at(5000), 0);
    }

    #[test]
    fn quit_while_the_window_closes_is_held_like_any_quit() {
        let (panel, at) = (Panel::default(), clock());
        let heard = panel.listen();
        assert_eq!(panel.ask_to_close(), Close::Asked(1));
        assert_eq!(panel.ask_to_quit(at(0)), Close::Asked(2));
        assert_eq!(*heard.lock().unwrap(), [json!({ "type": "closing", "ticket": 1, "wait": 700 }), json!({ "type": "closing", "ticket": 2, "wait": 1500 })]);
        assert_eq!(panel.keeps(1, at(10)), None, "the answer to the first was already on its way");
        assert!(!panel.may_go(1), "and its time ends before the second one's");
        assert_eq!(panel.keeps(2, at(20)), Some(Held::Quit));
        // The same, and the page has nothing to say: the app quits.
        panel.all_saved(2);
        assert_eq!(panel.ask_to_close(), Close::Asked(3));
        assert_eq!(panel.ask_to_quit(at(2000)), Close::Asked(4));
        assert!(!ends(&panel, 3) && ends(&panel, 4));
    }

    #[test]
    fn closing_while_quit_waits_changes_nothing() {
        let (panel, at) = (Panel::default(), clock());
        panel.listen();
        assert_eq!(panel.ask_to_quit(at(0)), Close::Asked(1));
        assert_eq!(panel.ask_to_close(), Close::Waiting);
        assert_eq!(panel.keeps(1, at(10)), Some(Held::Quit));
    }

    #[test]
    fn after_a_held_quit_closing_takes_only_the_window_and_at_once() {
        let (panel, at) = (Panel::default(), clock());
        panel.listen();
        held(&panel, 1, at(0), 0);
        assert_eq!(panel.ask_to_close(), Close::Asked(2));
        assert_eq!(panel.keeps(2, at(500)), None, "not a second time");
        assert!(panel.may_go(2));
        assert!(panel.lock().quits.is_none(), "the app stays");
        assert!(!panel.closed());
        // And the next window's page has said nothing yet.
        panel.listen();
        held(&panel, 3, at(700), 0);
    }

    #[test]
    fn opening_the_window_takes_no_quit_back() {
        let (panel, at) = (Panel::default(), clock());
        panel.listen();
        assert_eq!(panel.ask_to_quit(at(0)), Close::Asked(1));
        assert!(!panel.stays());
        assert!(ends(&panel, 1));
        // Nor does it keep one from being held.
        let panel = Panel::default();
        panel.listen();
        assert_eq!(panel.ask_to_quit(at(0)), Close::Asked(1));
        assert!(!panel.stays());
        assert_eq!(panel.keeps(1, at(10)), Some(Held::Quit));
        assert!(panel.stays(), "then it is a window like any other");
    }

    #[test]
    fn a_page_that_was_loaded_again_has_said_nothing_and_is_asked_again() {
        let at = clock();
        let again = |panel: &Panel| {
            let heard = std::sync::Arc::new(Mutex::new(Vec::new()));
            let into = std::sync::Arc::clone(&heard);
            let events = Channel::new(move |body| {
                if let tauri::ipc::InvokeResponseBody::Json(text) = body {
                    into.lock().unwrap().push(serde_json::from_str::<serde_json::Value>(&text).unwrap());
                }
                Ok(())
            });
            assert!(panel.attached(events).is_some());
            let heard = heard.lock().unwrap().clone();
            heard
        };
        for quits in [false, true] {
            let panel = Panel::default();
            panel.listen();
            let ask = |ms| if quits { panel.ask_to_quit(at(ms)) } else { panel.ask_to_close() };
            assert_eq!(ask(0), Close::Asked(1));
            assert_eq!(again(&panel), [json!({ "type": "closing", "ticket": 1, "wait": if quits { 1500 } else { 700 } })], "the same question");
            assert!(panel.keeps(1, at(100)).is_some(), "and its answer counts");
            assert!(again(&panel).is_empty(), "nothing waits for it");
            assert!(!panel.still_says(1));
            assert_eq!(ask(5000), Close::Asked(2));
            assert!(panel.keeps(2, at(5000)).is_some(), "what the page before said is gone with it");
        }
    }

    #[test]
    fn quitting_has_one_end_for_everything_and_asked_twice_it_is_now() {
        let moment = |by: Instant| by <= Instant::now() + MOMENT;
        let panel = Panel::default();
        panel.listen();
        assert!(!moment(panel.quit_by()), "the app ends without anybody asking: there is time to save");
        let before = Instant::now();
        assert_eq!(panel.ask_to_quit(before), Close::Asked(1));
        let by = panel.quit_by();
        assert_eq!(by, before + QUIT_WAIT);
        assert!(by > before + CLOSE_WAIT + MOMENT, "a page that never answers leaves time to save");
        std::thread::sleep(Duration::from_millis(5));
        assert!(panel.may_go(1));
        assert_eq!(panel.quit_by(), by, "counted from when it was asked for, not from the page's answer");
        assert!(!panel.closed());
        assert_eq!(panel.quit_by(), by, "nor from when the window was gone");
        assert_eq!(panel.ask_to_quit(before + SAME_QUIT), Close::Now);
        assert_eq!(panel.quit_by(), before + SAME_QUIT, "nothing is waited for any more");
        panel.lock().quits.as_mut().unwrap().by = before;
        assert!(panel.quit_by() > Instant::now(), "a disk that works still gets to save");
    }

    #[test]
    fn a_page_that_comes_while_its_window_goes_takes_nothing_from_the_next_one() {
        let (panel, nobody) = (Panel::default(), || Channel::new(|_| Ok(())));
        assert_eq!(panel.ask_to_close(), Close::Now, "closed before its page was ready");
        panel.lock().goes();
        assert!(!panel.stays(), "asked for again, with a companion to show");
        panel.lock().show = Some("bit".into());
        assert_eq!(panel.attached(nobody()), None);
        assert!(panel.lock().events.is_none(), "nobody waits for its answer");
        assert!(panel.closed(), "the next one opens");
        assert_eq!(panel.attached(nobody()), Some((Some("bit".into()), None)));
    }

    #[test]
    fn a_window_asked_for_while_it_goes_opens_again_with_what_was_asked_for() {
        // Its page answered, or there was none: either way it can't be kept any more.
        for with_page in [true, false] {
            let panel = Panel::default();
            if with_page {
                panel.listen();
                assert_eq!(panel.ask_to_close(), Close::Asked(1));
                assert!(panel.may_go(1));
            } else {
                assert_eq!(panel.ask_to_close(), Close::Now);
            }
            assert!(!panel.opens_again(), "nobody waits for it to be gone");
            panel.show("bit");
            assert!(!panel.stays(), "too late");
            assert!(panel.opens_again(), "somebody does now");
            assert!(!panel.stays(), "asked for once more, it is still one window that opens");
            assert!(panel.closed(), "so it opens again");
            assert!(!panel.opens_again());
            assert_eq!(panel.lock().show.as_deref(), Some("bit"));
            assert!(panel.stays(), "and the new one is a window like any other");
            assert!(!panel.closed());
            assert_eq!(panel.lock().show, None);
        }
    }

    #[test]
    fn the_page_hears_of_the_trays_pause() {
        let panel = Panel::default();
        panel.paused(true);
        let heard = panel.listen();
        panel.paused(false);
        assert_eq!(*heard.lock().unwrap(), [json!({ "type": "paused", "on": false })], "and gets how it is when it attaches");
    }

    #[test]
    fn the_page_hears_of_a_screen_for_extra_sharp() {
        let panel = Panel::default();
        let heard = panel.listen();
        for on in [true, false] {
            panel.fine_screen(on);
        }
        assert_eq!(*heard.lock().unwrap(), [json!({ "type": "fineScreen", "on": true }), json!({ "type": "fineScreen", "on": false })]);
    }

    #[test]
    fn a_page_that_is_there_does_what_a_test_asks() {
        let panel = Panel::default();
        assert!(panel.by_test(PanelEvent::ByHand(Hand::Look { drawn: false })).is_err(), "no page yet");
        let heard = panel.listen();
        for hand in [
            Hand::Drop { name: "Nova.png".into(), bytes: vec![137, 80] },
            Hand::Press { on: "made:delete".into() },
            Hand::Type { into: "made:name".into(), text: "Ada".into(), busy: 0 },
            Hand::Look { drawn: true },
        ] {
            panel.by_test(PanelEvent::ByHand(hand)).unwrap();
        }
        assert_eq!(*heard.lock().unwrap(), [
            json!({ "type": "byHand", "does": "drop", "name": "Nova.png", "bytes": [137, 80] }),
            json!({ "type": "byHand", "does": "press", "on": "made:delete" }),
            json!({ "type": "byHand", "does": "type", "into": "made:name", "text": "Ada", "busy": 0 }),
            json!({ "type": "byHand", "does": "look", "drawn": true }),
        ]);
    }

    #[test]
    fn the_page_hears_of_made_companions_and_who_is_on_screen() {
        let panel = Panel::default();
        let heard = panel.listen();
        panel.made_saved("my-aaaaaaaaaaaa", 3, r#"{"a":1}"#);
        panel.made_removed("my-aaaaaaaaaaaa", 4);
        panel.send(PanelEvent::Cast(OnScreen { rev: 5, companions: vec!["bit".into()] }));
        assert_eq!(*heard.lock().unwrap(), [
            json!({ "type": "madeSaved", "id": "my-aaaaaaaaaaaa", "rev": 3, "text": r#"{"a":1}"# }),
            json!({ "type": "madeRemoved", "id": "my-aaaaaaaaaaaa", "rev": 4 }),
            json!({ "type": "cast", "rev": 5, "companions": ["bit"] }),
        ]);
    }

    #[test]
    fn the_page_hears_of_drafts() {
        let panel = Panel::default();
        let heard = panel.listen();
        panel.draft_saved("my-aaaaaaaaaaaa", 3, r#"{"a":1}"#);
        panel.draft_removed("my-aaaaaaaaaaaa", 4);
        assert_eq!(*heard.lock().unwrap(), [
            json!({ "type": "draftSaved", "id": "my-aaaaaaaaaaaa", "rev": 3, "text": r#"{"a":1}"# }),
            json!({ "type": "draftRemoved", "id": "my-aaaaaaaaaaaa", "rev": 4 }),
        ]);
    }

    #[test]
    fn companions_have_room_above_the_window() {
        // A title bar of 32, on work areas from a small laptop's to a large monitor's.
        for height in [674.0, 728.0, 800.0, 875.0, 950.0, 1032.0, 1400.0] {
            for scale in [1.0, 1.25, 2.0] {
                let (_, h) = size_in(1440.0, height, None);
                let spare = ((height - h - 32.0) * scale) as i32;
                let above = room_above(spare, scale);
                assert!(f64::from(above) >= ABOVE * scale, "{height} at {scale}: {above} above");
                assert!(above <= spare && h >= LOW, "{height} at {scale}: it stays in the area, {h} high");
            }
        }
        assert_eq!(size_in(2560.0, 1400.0, None), (WIDTH, HEIGHT), "its own size where there is room");
        assert_eq!(room_above(400, 1.0), 200, "and then in the middle");
    }

    #[test]
    fn on_a_very_small_screen_it_still_fits() {
        let (w, h) = size_in(800.0, 560.0, None);
        assert_eq!((w, h), (784.0, 512.0));
        assert_eq!(room_above(16, 1.0), 16);
        assert_eq!(room_above(-20, 1.0), 0);
    }

    #[test]
    fn it_opens_as_large_as_somebody_left_it() {
        let own = size_in(1512.0, 944.0, None);
        assert_eq!(given_size(own, own), None, "its own size isn't kept");
        assert_eq!(given_size((own.0 + 0.5, own.1), own), None, "nor half a pixel beside it");
        let small = given_size((380.0, 560.4), own).unwrap();
        assert_eq!(small, "380x560");
        assert_eq!(size_in(1512.0, 944.0, read_size(&small)), (380.0, 560.0));
        // On a smaller screen it fits, and what was kept can't make it too small to use.
        assert_eq!(size_in(1280.0, 700.0, Some((1500.0, 900.0))), (1264.0, 652.0));
        assert_eq!(size_in(1512.0, 944.0, Some((20.0, 20.0))), (MIN_WIDTH, MIN_HEIGHT));
        for text in ["", "380", "380x", "x560", "-380x560", "380x560x1", "1e9x3", "99999x500"] {
            assert_eq!(read_size(text), None, "{text}");
        }
    }

    #[test]
    fn the_open_window_fits_the_smaller_work_area_after_a_display_change() {
        let fit = WindowFit {
            origin: PhysicalPosition::new(-1280, 40), area: PhysicalSize::new(1280, 640),
            frame: PhysicalSize::new(32, 80), scale: 2.0,
        };
        assert_eq!(fit.minimum(), PhysicalSize::new(760, 560));
        let inner = fit.limit(PhysicalSize::new(1520, 1040));
        assert_eq!(inner, PhysicalSize::new(1248, 560));
        assert_eq!(fit.position(PhysicalPosition::new(-1000, 160), inner), fit.origin);
        let fit = WindowFit { area: PhysicalSize::new(1920, 1080), scale: 1.0, ..fit };
        assert_eq!(fit.minimum(), PhysicalSize::new(380, 480));
        assert_eq!(fit.limit(inner), inner);
    }
}

//! The update that waits, and what becomes of it (`updater.rs` runs it): what is installed is what is
//! offered at that moment. A bad release is taken back or replaced within hours, while a download can
//! wait for its quiet moment for days, so before any install the feed (`latest.json`) is asked again,
//! unless it named the update a few minutes ago:
//!
//! - still the same one: it installs;
//! - another one that is newer than this app: that one is downloaded and takes its place;
//! - nothing newer: the update is dropped;
//! - no answer (offline): it isn't installed, and goes on waiting. At Quit the app then just quits.
//!
//! An update that needs an administrator's password on this computer (macOS: somebody else put the app
//! into /Applications) never installs on its own, so nobody is asked for one out of nowhere: it waits,
//! downloaded, for "Install update" in the tray, and still does when the password wasn't given.
//!
//! One thing at a time: a look, a download and an install each hold `work`. The app's main thread never
//! waits for it (the tray's changes wait for the main thread).
//!
//! Somebody can ask in the settings whether there is a newer version (`Updates::check`). That only asks: what
//! waits stays as it is, and nothing is downloaded for it.
//!
//! What happens outside is behind `Outside`: the feed, the download, the installer, the tray, the
//! clock. The tests bring their own.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard, TryLockError};
use std::time::{Duration, SystemTime};

use serde::Serialize;

use crate::starts::Starts;

/// The feed's word counts for this long.
pub const FRESH: Duration = Duration::from_secs(5 * 60);
/// The longest wait for the feed's answer. The file is tiny; this is for a very slow connection.
const ASK: Duration = Duration::from_secs(60);
/// The longest a download takes (6 MB). One that stands still fails long before (`updater.rs`).
const DOWNLOAD: Duration = Duration::from_secs(30 * 60);
/// The same before a start that needs a repair, where nothing else is there yet: somebody offline isn't
/// kept waiting, and neither for ever is somebody whose app is fine and was only killed twice.
const ASK_FIRST: Duration = Duration::from_secs(20);
const DOWNLOAD_FIRST: Duration = Duration::from_secs(2 * 60);
/// The longest that Quit waits for the feed.
pub const ASK_AT_QUIT: Duration = Duration::from_secs(2);
/// The same for somebody who sits in front of the settings (`Updates::check`), and how long the answer they got is
/// also the one to the next question.
const ASK_NOW: Duration = Duration::from_secs(20);
const SAME_ANSWER: Duration = Duration::from_secs(10);

/// Which update it is. The signature belongs to it: a release whose files were replaced under the same
/// version is another one.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Offer {
    pub version: String,
    pub signature: String,
}

/// What the feed says.
#[derive(Clone, Debug)]
pub enum Feed<U> {
    /// This version, newer than the app.
    Offers(Offer, U),
    /// Nothing newer for this app.
    Nothing,
    /// No answer, or none that can be read.
    Unknown,
}

/// Why an update is being installed.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum When {
    /// Nobody is there: the app starts again afterwards.
    Quiet,
    /// The tray's "Install update": the app starts again afterwards.
    Tray,
    /// Quitting (the tray's Quit; on macOS also Cmd+Q): the app stays closed.
    Quit,
    /// The app didn't start properly lately (`starts.rs`): before anything else, and it starts again
    /// afterwards.
    Repair,
}

impl When {
    pub fn starts_again(self) -> bool {
        self != When::Quit
    }
}

/// What the tray shows of the update.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Shown {
    Nothing,
    /// "Install update <version>".
    Waits(String),
    /// Somebody chose it, and it takes a moment.
    Works(String),
}

/// A moment, by two clocks: the steady one stands still while a Mac sleeps, the day's can be set.
#[derive(Clone, Copy, Debug)]
pub struct Moment {
    pub steady: Duration,
    pub day: SystemTime,
}

/// Whether what the feed said `then` still counts `now`: by both clocks. One that was set back says
/// nothing, so it doesn't.
pub fn is_fresh(then: Moment, now: Moment) -> bool {
    is_within(FRESH, then, now)
}

fn is_within(time: Duration, then: Moment, now: Moment) -> bool {
    now.steady.checked_sub(then.steady).is_some_and(|passed| passed < time) && now.day.duration_since(then.day).is_ok_and(|passed| passed < time)
}

/// What an update needs from outside.
pub trait Outside {
    /// The plugin's update: what it takes to download and install it.
    type Update;
    fn now(&self) -> Moment;
    /// Asks the feed, for `limit` at most.
    fn ask(&self, limit: Duration) -> Feed<Self::Update>;
    /// The update's bytes, once their signature checked out.
    fn download(&self, update: &Self::Update, limit: Duration) -> Option<Vec<u8>>;
    /// Whether this copy is one that an update may take the place of. If it isn't, the log says so.
    fn may_replace(&self, offer: &Offer) -> bool;
    /// Whether installing would ask for an administrator's password.
    fn needs_password(&self) -> bool;
    /// Whether all changes have reached disk. Automatic installs can wait for another try.
    fn saved(&self, when: When) -> bool;
    /// Ask an open settings window to finish editing for the tray's "Install update".
    fn finish_panel(&self) -> bool;
    /// Installs it, and lets the app start again if `when` says so. Whether it worked; on Windows the
    /// app has ended by then.
    fn install(&self, update: &Self::Update, bytes: &[u8], when: When) -> bool;
    fn show(&self, shown: Shown);
}

/// A downloaded update whose signature checked out.
struct Ready<U> {
    offer: Offer,
    update: U,
    bytes: Vec<u8>,
    /// When the feed named it last.
    named: Moment,
}

/// What a look came to.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Look {
    /// There is nothing newer.
    Newest,
    /// A newer version is downloaded and waits.
    Ready,
    /// No answer (what waited still waits), or the download failed (what waited wasn't offered any more).
    Failed,
}

/// What somebody hears who asks for a newer version (`Updates::check`), in the words the menu knows.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Found {
    /// There is none for this app.
    Newest,
    /// There is one, and it comes by itself.
    Newer,
    /// No answer, or none that can be read. Or there is one that never comes, since this copy isn't an installed one
    /// (`may_replace`): nobody is told to wait for that.
    Unknown,
}

pub struct Updates<O: Outside> {
    outside: O,
    ready: Mutex<Option<Ready<O::Update>>>,
    /// Held by whoever looks, downloads or installs.
    work: Mutex<()>,
    /// Quit has asked the feed.
    quitting: AtomicBool,
    /// What somebody who asked heard last, and when. Held while the feed is asked for them.
    told: Mutex<Option<(Moment, Found)>>,
}

impl<O: Outside> Updates<O> {
    pub fn new(outside: O) -> Updates<O> {
        Updates { outside, ready: Mutex::new(None), work: Mutex::new(()), quitting: AtomicBool::new(false), told: Mutex::new(None) }
    }

    fn ready(&self) -> MutexGuard<'_, Option<Ready<O::Update>>> {
        self.ready.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn work(&self) -> MutexGuard<'_, ()> {
        self.work.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn work_if_free(&self) -> Option<MutexGuard<'_, ()>> {
        match self.work.try_lock() {
            Ok(work) => Some(work),
            Err(TryLockError::Poisoned(e)) => Some(e.into_inner()),
            Err(TryLockError::WouldBlock) => None,
        }
    }

    /// The version that waits.
    pub fn waiting(&self) -> Option<String> {
        self.ready().as_ref().map(|ready| ready.offer.version.clone())
    }

    /// Whether an update waits that the feed named a moment ago.
    pub fn is_fresh(&self) -> bool {
        self.ready().as_ref().is_some_and(|ready| is_fresh(ready.named, self.outside.now()))
    }

    /// Asks the feed, and brings what waits in line with it.
    pub fn look(&self) -> Look {
        let _work = self.work();
        self.look_within(ASK, DOWNLOAD)
    }

    /// The same for somebody who holds `work`.
    fn look_within(&self, ask: Duration, download: Duration) -> Look {
        // From before the question on: a slow answer isn't newer than its question.
        let named = self.outside.now();
        let (offer, update) = match self.outside.ask(ask) {
            Feed::Unknown => return Look::Failed,
            Feed::Nothing => {
                self.drop_ready();
                return Look::Newest;
            }
            Feed::Offers(offer, update) => (offer, update),
        };
        if let Some(ready) = self.ready().as_mut().filter(|ready| ready.offer == offer) {
            ready.named = named;
            return Look::Ready;
        }
        // What waited isn't offered any more, whatever becomes of the new one.
        self.drop_ready();
        let Some(bytes) = self.outside.download(&update, download) else { return Look::Failed };
        if !self.outside.may_replace(&offer) {
            return Look::Newest;
        }
        let version = offer.version.clone();
        *self.ready() = Some(Ready { offer, update, bytes, named });
        self.outside.show(Shown::Waits(version));
        Look::Ready
    }

    /// For somebody who holds `work`: whether what waits is what the feed offers now. It is asked, unless it
    /// said so a moment ago. And once more after a download that took longer than its answer counts.
    fn is_offered(&self, ask: Duration, download: Duration) -> bool {
        if self.is_fresh() {
            return true;
        }
        let looks = || self.look_within(ask, download) == Look::Ready;
        looks() && (self.is_fresh() || (looks() && self.is_fresh()))
    }

    fn drop_ready(&self) {
        // Taken out first: the tray waits for the main thread, which asks what waits.
        let dropped = self.ready().take();
        if dropped.is_some() {
            self.outside.show(Shown::Nothing);
        }
    }

    /// Somebody asks whether there is a newer version. Only the feed is asked, also while something is downloaded
    /// or installed (without `work`): what waits, and what the tray says of it, stays as it is. Whoever asks meanwhile, or
    /// within SAME_ANSWER, gets the same answer.
    pub fn check(&self) -> Found {
        let mut told = self.told.lock().unwrap_or_else(|e| e.into_inner());
        if let Some((_, found)) = told.filter(|(then, _)| is_within(SAME_ANSWER, *then, self.outside.now())) {
            return found;
        }
        let found = match self.outside.ask(ASK_NOW) {
            Feed::Offers(offer, _) if self.outside.may_replace(&offer) => Found::Newer,
            Feed::Offers(..) | Feed::Unknown => Found::Unknown,
            Feed::Nothing => Found::Newest,
        };
        *told = Some((self.outside.now(), found));
        found
    }

    /// Whether what waits may install without anybody asking for it.
    pub fn installs_alone(&self) -> bool {
        !self.outside.needs_password()
    }

    /// Nobody is there: installs what waits, if the feed named it a moment ago.
    pub fn install_quietly(&self) {
        let Some(_work) = self.work_if_free() else { return };
        if self.is_fresh() && self.installs_alone() {
            self.install(When::Quiet);
        }
    }

    /// Somebody chose "Install update": what the feed offers now installs, and nothing if it can't say.
    pub fn install_from_tray(&self) {
        let _work = self.work();
        let Some(version) = self.waiting() else { return };
        // A second click would come to the same, only later.
        self.outside.show(Shown::Works(version));
        if self.is_offered(ASK, DOWNLOAD) {
            self.install(When::Tray);
        }
        if let Some(version) = self.waiting() {
            self.outside.show(Shown::Waits(version));
        }
    }

    /// Quitting, off the main thread if there is time: asks whether what waits is still offered, once for
    /// all the ways Quit takes. Nothing else is downloaded any more; the next start finds it.
    pub fn ask_for_quit(&self) {
        if self.quitting.swap(true, Ordering::SeqCst) {
            return;
        }
        let _work = self.work();
        if self.waiting().is_none() || self.is_fresh() || !self.installs_alone() {
            return;
        }
        let named = self.outside.now();
        if let Feed::Offers(offer, _) = self.outside.ask(ASK_AT_QUIT) {
            if let Some(ready) = self.ready().as_mut().filter(|ready| ready.offer == offer) {
                ready.named = named;
            }
        }
    }

    /// The app ends now, on the main thread: installs what waits if `ask_for_quit` found it offered, and
    /// waits for nothing.
    pub fn install_at_quit(&self) {
        let Some(_work) = self.work_if_free() else { return };
        if self.is_fresh() && self.installs_alone() {
            self.install(When::Quit);
        }
    }

    /// Before the rest of the app starts, after starts that weren't good: looks for a newer version and
    /// installs it at once, without waiting for a quiet moment. True when it is in place and the app is
    /// about to start again (on Windows the app has ended by then). Otherwise it starts as usual.
    pub fn repair(&self, starts: &Starts) -> bool {
        let _work = self.work();
        starts.repairing();
        if !self.is_offered(ASK_FIRST, DOWNLOAD_FIRST) || !self.installs_alone() {
            starts.restore();
            return false;
        }
        // The count starts anew before the install, so one that changes nothing (an installer that is
        // stopped, a release that contains the old version) can't start the app over and over.
        if !starts.clear() {
            starts.restore();
            return false;
        }
        let installed = self.install(When::Repair);
        if !installed {
            starts.restore();
        }
        installed
    }

    /// For somebody who holds `work`. While changes are unsaved the download waits. A failed
    /// installation drops it unless it needs a password that may be given next time.
    fn install(&self, when: When) -> bool {
        match when {
            When::Quiet | When::Quit if !self.outside.saved(when) => return false,
            When::Tray if !self.outside.finish_panel() || !self.is_fresh() => return false,
            // Repair runs before anything could have changed. An explicit install, like
            // Quit itself, gives the disk its bounded wait on the way out.
            _ => {}
        }
        let Some(ready) = self.ready().take() else { return false };
        if when.starts_again() {
            self.outside.show(Shown::Nothing);
        }
        // Changing the tray can wait for the UI thread. Someone may have opened the
        // settings or made a change in the meantime.
        if when == When::Quiet && !self.outside.saved(when) {
            let version = ready.offer.version.clone();
            *self.ready() = Some(ready);
            self.outside.show(Shown::Waits(version));
            return false;
        }
        let installed = self.outside.install(&ready.update, &ready.bytes, when);
        if !installed && !self.installs_alone() {
            *self.ready() = Some(ready);
        }
        installed
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::starts::tests::Folder;

    /// A feed, an installer, a tray and a clock that do as the test says and tell what was asked of them.
    struct Made {
        settings: Option<crate::Settings>,
        panel_stays: bool,
        edit_on_withdraw: bool,
        feed: Mutex<Feed<&'static str>>,
        /// Every download comes with these bytes; none fails.
        bytes: Mutex<Option<&'static str>>,
        installs: Mutex<bool>,
        password: Mutex<bool>,
        installed_copy: Mutex<bool>,
        now: Mutex<Moment>,
        did: Mutex<Vec<String>>,
        /// Runs while the feed is asked: what somebody else does meanwhile.
        meanwhile: Mutex<Option<Box<dyn FnOnce() + Send>>>,
        /// What happens during the next download.
        downloading: Mutex<Option<fn(&Made)>>,
    }

    impl Made {
        fn did(&self, what: impl Into<String>) {
            self.did.lock().unwrap().push(what.into());
        }
        fn offers(&self, version: &str) {
            self.offers_signed(version, "signed");
        }
        fn offers_signed(&self, version: &str, signature: &str) {
            *self.feed.lock().unwrap() = Feed::Offers(Offer { version: version.into(), signature: signature.into() }, "update");
        }
        fn says(&self, feed: Feed<&'static str>) {
            *self.feed.lock().unwrap() = feed;
        }
        fn later(&self, seconds: u64) {
            let mut now = self.now.lock().unwrap();
            now.steady += Duration::from_secs(seconds);
            now.day += Duration::from_secs(seconds);
        }
        /// What was done since the last time, without what the tray showed.
        fn done(&self) -> Vec<String> {
            self.did.lock().unwrap().drain(..).filter(|did| !did.starts_with("tray")).collect()
        }
        fn all(&self) -> Vec<String> {
            self.did.lock().unwrap().drain(..).collect()
        }
    }

    impl Outside for Made {
        type Update = String;
        fn now(&self) -> Moment {
            *self.now.lock().unwrap()
        }
        fn ask(&self, limit: Duration) -> Feed<String> {
            self.did(format!("ask {}", limit.as_secs()));
            if let Some(meanwhile) = self.meanwhile.lock().unwrap().take() {
                meanwhile();
            }
            match &*self.feed.lock().unwrap() {
                Feed::Offers(offer, _) => Feed::Offers(offer.clone(), offer.version.clone()),
                Feed::Nothing => Feed::Nothing,
                Feed::Unknown => Feed::Unknown,
            }
        }
        fn download(&self, update: &String, _limit: Duration) -> Option<Vec<u8>> {
            self.did(format!("download {update}"));
            if let Some(happens) = self.downloading.lock().unwrap().take() {
                happens(self);
            }
            self.bytes.lock().unwrap().map(|bytes| format!("{bytes} {update}").into_bytes())
        }
        fn may_replace(&self, _offer: &Offer) -> bool {
            *self.installed_copy.lock().unwrap()
        }
        fn needs_password(&self) -> bool {
            *self.password.lock().unwrap()
        }
        fn saved(&self, _: When) -> bool {
            self.settings.as_ref().is_none_or(crate::Settings::saved)
        }
        fn finish_panel(&self) -> bool {
            !self.panel_stays
        }
        fn install(&self, update: &String, bytes: &[u8], when: When) -> bool {
            assert_eq!(bytes, format!("bytes {update}").as_bytes(), "the bytes are those of this update");
            self.did(format!("install {update} {when:?}"));
            *self.installs.lock().unwrap()
        }
        fn show(&self, shown: Shown) {
            if self.edit_on_withdraw && shown == Shown::Nothing {
                self.settings.as_ref().unwrap().set("language", "de").unwrap();
            }
            self.did(format!("tray {shown:?}"));
        }
    }

    fn made() -> Updates<Made> {
        Updates::new(Made {
            settings: None,
            panel_stays: false,
            edit_on_withdraw: false,
            feed: Mutex::new(Feed::Nothing),
            bytes: Mutex::new(Some("bytes")),
            installs: Mutex::new(true),
            password: Mutex::new(false),
            installed_copy: Mutex::new(true),
            now: Mutex::new(Moment { steady: Duration::from_secs(1000), day: SystemTime::UNIX_EPOCH + Duration::from_secs(1_800_000_000) }),
            did: Mutex::default(),
            meanwhile: Mutex::default(),
            downloading: Mutex::default(),
        })
    }

    /// 0.2.0 was downloaded, and `seconds` have passed since.
    fn waiting_for(seconds: u64) -> Updates<Made> {
        let updates = made();
        updates.outside.offers("0.2.0");
        assert_eq!(updates.look(), Look::Ready);
        assert_eq!(updates.outside.all(), ["ask 60", "download 0.2.0", "tray Waits(\"0.2.0\")"]);
        updates.outside.later(seconds);
        updates
    }

    const DAY: u64 = 24 * 60 * 60;

    #[test]
    fn an_automatic_install_waits_for_the_retry_to_reach_disk() {
        use crate::settings::{Settings, Timing};
        use std::{fs, sync::Arc};

        let dir = Folder::new("update-saving");
        let later = Duration::from_secs(3600);
        let timing = Timing { quiet: later, at_most: later, retry: later };
        let mut updates = waiting_for(10);
        updates.outside.settings = Some(Settings::open(&dir.0, timing, Arc::new(|_| {})).settings);
        let settings = updates.outside.settings.as_ref().unwrap();
        settings.set("activity", "calm").unwrap();
        updates.install_quietly();
        assert!(updates.outside.all().is_empty(), "the edit is still pending");

        let blocked = dir.0.join("settings.json.tmp");
        fs::create_dir(&blocked).unwrap();
        assert!(settings.flush().is_err());
        updates.install_quietly();
        updates.install_at_quit();
        assert!(updates.outside.all().is_empty(), "the failed save is due for another try");
        assert_eq!(updates.waiting().as_deref(), Some("0.2.0"));

        fs::remove_dir(blocked).unwrap();
        settings.flush().unwrap();
        updates.outside.edit_on_withdraw = true;
        updates.install_quietly();
        assert!(updates.outside.done().is_empty(), "a change arrived while the tray was being updated");
        assert_eq!(updates.waiting().as_deref(), Some("0.2.0"));
        updates.outside.edit_on_withdraw = false;
        settings.flush().unwrap();
        updates.install_quietly();
        assert_eq!(updates.outside.done(), ["install 0.2.0 Quiet"]);
        settings.close();
    }

    #[test]
    fn a_page_that_stays_open_holds_the_tray_update() {
        let dir = Folder::new("tray-saving");
        let mut updates = waiting_for(10);
        let settings = crate::Settings::open(&dir.0, crate::settings::Timing::default(), std::sync::Arc::new(|_| {})).settings;
        std::fs::create_dir(dir.0.join("settings.json.tmp")).unwrap();
        settings.set("activity", "calm").unwrap();
        assert!(settings.flush().is_err());
        updates.outside.settings = Some(settings);
        updates.outside.panel_stays = true;
        updates.install_from_tray();
        assert!(updates.outside.done().is_empty());
        updates.outside.panel_stays = false;
        updates.install_from_tray();
        assert_eq!(updates.outside.done(), ["install 0.2.0 Tray"], "the explicit install may go ahead despite a failed write");
        updates.outside.settings.unwrap().close();
    }

    #[test]
    fn a_fresh_download_installs_without_asking_again() {
        let updates = waiting_for(299);
        updates.install_quietly();
        assert_eq!(updates.outside.all(), ["tray Nothing", "install 0.2.0 Quiet"]);
        assert_eq!(updates.waiting(), None);
        let updates = waiting_for(10);
        updates.install_from_tray();
        assert_eq!(updates.outside.done(), ["install 0.2.0 Tray"]);
        let updates = waiting_for(10);
        updates.ask_for_quit();
        updates.install_at_quit();
        assert_eq!(updates.outside.all(), ["install 0.2.0 Quit"], "and Quit leaves the tray alone");
    }

    #[test]
    fn an_old_download_never_installs_unasked() {
        let updates = waiting_for(301);
        updates.install_quietly();
        updates.install_at_quit();
        assert_eq!(updates.outside.all(), [""; 0]);
        assert_eq!(updates.waiting().as_deref(), Some("0.2.0"));
        // The same one is still offered: now it may.
        assert_eq!(updates.look(), Look::Ready);
        updates.install_quietly();
        assert_eq!(updates.outside.done(), ["ask 60", "install 0.2.0 Quiet"], "and isn't downloaded again");
    }

    #[test]
    fn somebody_who_asks_hears_one_of_three_words_and_nothing_else_happens() {
        for (feed, found, word) in [(Feed::Nothing, Found::Newest, "newest"), (Feed::Unknown, Found::Unknown, "unknown"), (Feed::Offers(Offer { version: "0.3.0".into(), signature: "signed".into() }, "update"), Found::Newer, "newer")] {
            let updates = waiting_for(DAY);
            updates.outside.says(feed);
            assert_eq!(updates.check(), found);
            assert_eq!(serde_json::to_value(found).unwrap(), serde_json::json!(word));
            assert_eq!(updates.outside.all(), ["ask 20"], "no download, and nothing new in the tray");
            assert_eq!(updates.waiting().as_deref(), Some("0.2.0"), "what waits still waits");
            // It counts for no install either: before one the feed is asked as ever.
            assert!(!updates.is_fresh());
            updates.install_quietly();
            assert_eq!(updates.outside.all(), [""; 0]);
        }
    }

    #[test]
    fn a_copy_that_updates_never_replace_promises_none() {
        let updates = made();
        *updates.outside.installed_copy.lock().unwrap() = false;
        assert_eq!(updates.check(), Found::Newest, "that much is so in any copy");
        updates.outside.later(10);
        updates.outside.offers("0.2.0");
        assert_eq!(updates.check(), Found::Unknown);
    }

    #[test]
    fn asked_again_within_ten_seconds_it_says_the_same_without_asking() {
        let updates = made();
        assert_eq!(updates.check(), Found::Newest);
        updates.outside.offers("0.2.0");
        updates.outside.later(9);
        assert_eq!(updates.check(), Found::Newest);
        assert_eq!(updates.outside.all(), ["ask 20"]);
        updates.outside.later(1);
        assert_eq!(updates.check(), Found::Newer);
        // The ten seconds are those after the answer, however long that took, and hold after no answer, too.
        updates.outside.later(10);
        updates.outside.says(Feed::Unknown);
        assert_eq!((updates.check(), updates.check()), (Found::Unknown, Found::Unknown));
        assert_eq!(updates.outside.all(), ["ask 20", "ask 20"]);
        // A clock that was set back says nothing about how long ago it was.
        updates.outside.now.lock().unwrap().day -= Duration::from_secs(3600);
        updates.check();
        assert_eq!(updates.outside.all(), ["ask 20"]);
    }

    #[test]
    fn two_who_ask_at_once_are_one_question() {
        let updates = std::sync::Arc::new(made());
        let (asks, (second, said)) = (std::sync::Arc::downgrade(&updates), std::sync::mpsc::channel());
        *updates.outside.meanwhile.lock().unwrap() = Some(Box::new(move || {
            let (asks, (begins, begun)) = (asks.upgrade().unwrap(), std::sync::mpsc::channel());
            std::thread::spawn(move || {
                let _ = begins.send(());
                let _ = second.send(asks.check());
            });
            begun.recv().unwrap();
        }));
        updates.outside.offers("0.2.0");
        assert_eq!(updates.check(), Found::Newer);
        assert_eq!(said.recv_timeout(Duration::from_secs(10)), Ok(Found::Newer));
        assert_eq!(updates.outside.all(), ["ask 20"]);
    }

    #[test]
    fn asking_waits_for_no_download() {
        let updates = std::sync::Arc::new(made());
        updates.outside.offers("0.2.0");
        let downloading = updates.work();
        let (asks, (answers, said)) = (std::sync::Arc::clone(&updates), std::sync::mpsc::channel());
        std::thread::spawn(move || answers.send(asks.check()));
        assert_eq!(said.recv_timeout(Duration::from_secs(10)), Ok(Found::Newer));
        drop(downloading);
    }

    #[test]
    fn a_withdrawn_update_is_dropped_on_every_way() {
        let updates = waiting_for(3 * DAY);
        updates.outside.says(Feed::Nothing);
        assert_eq!(updates.look(), Look::Newest);
        assert_eq!(updates.waiting(), None);
        assert_eq!(updates.outside.all(), ["ask 60", "tray Nothing"]);

        let updates = waiting_for(3 * DAY);
        updates.outside.says(Feed::Nothing);
        updates.install_from_tray();
        assert_eq!(updates.outside.all(), ["tray Works(\"0.2.0\")", "ask 60", "tray Nothing"], "nothing installs");

        let updates = waiting_for(3 * DAY);
        updates.outside.says(Feed::Nothing);
        updates.ask_for_quit();
        updates.install_at_quit();
        assert_eq!(updates.outside.all(), ["ask 2"]);
    }

    #[test]
    fn another_one_takes_the_place_of_what_waits() {
        for newer in ["0.2.1", "0.1.9"] {
            let updates = waiting_for(4 * 60 * 60);
            updates.outside.offers(newer);
            assert_eq!(updates.look(), Look::Ready);
            assert_eq!(updates.waiting().as_deref(), Some(newer), "whatever the feed offers now, also an older one than what waited");
            updates.install_quietly();
            assert_eq!(updates.outside.done(), ["ask 60".into(), format!("download {newer}"), format!("install {newer} Quiet")]);
        }
        let updates = waiting_for(DAY);
        updates.outside.offers("0.2.1");
        updates.install_from_tray();
        assert_eq!(updates.outside.done(), ["ask 60", "download 0.2.1", "install 0.2.1 Tray"]);
    }

    #[test]
    fn files_replaced_under_the_same_version_are_another_update() {
        let updates = waiting_for(DAY);
        updates.outside.offers_signed("0.2.0", "signed again");
        assert_eq!(updates.look(), Look::Ready);
        assert_eq!(updates.outside.done(), ["ask 60", "download 0.2.0"]);
    }

    #[test]
    fn what_isnt_offered_any_more_is_gone_even_if_the_new_one_doesnt_come() {
        let updates = waiting_for(DAY);
        updates.outside.offers("0.2.1");
        *updates.outside.bytes.lock().unwrap() = None;
        updates.install_from_tray();
        assert_eq!(updates.outside.done(), ["ask 60", "download 0.2.1"]);
        assert_eq!(updates.waiting(), None);
        // It is found again.
        *updates.outside.bytes.lock().unwrap() = Some("bytes");
        assert_eq!(updates.look(), Look::Ready);
        assert_eq!(updates.waiting().as_deref(), Some("0.2.1"));
    }

    #[test]
    fn offline_it_waits_on_and_quit_leaves_without_it() {
        let updates = waiting_for(DAY);
        updates.outside.says(Feed::Unknown);
        assert_eq!(updates.look(), Look::Failed);
        updates.install_quietly();
        assert_eq!(updates.waiting().as_deref(), Some("0.2.0"));
        assert_eq!(updates.outside.all(), ["ask 60"]);
        updates.install_from_tray();
        assert_eq!(updates.outside.all(), ["tray Works(\"0.2.0\")", "ask 60", "tray Waits(\"0.2.0\")"], "it can be chosen again");
        updates.ask_for_quit();
        updates.install_at_quit();
        assert_eq!(updates.outside.all(), ["ask 2"]);
    }

    #[test]
    fn quit_installs_only_what_the_feed_still_names_and_asks_once() {
        let updates = waiting_for(DAY);
        updates.ask_for_quit();
        updates.install_at_quit();
        assert_eq!(updates.outside.done(), ["ask 2", "install 0.2.0 Quit"]);

        let updates = waiting_for(DAY);
        updates.outside.offers("0.2.1");
        updates.ask_for_quit();
        updates.install_at_quit();
        // On macOS the end of the app comes this way a second time.
        updates.ask_for_quit();
        updates.install_at_quit();
        assert_eq!(updates.outside.done(), ["ask 2"], "another one isn't downloaded any more");
    }

    #[test]
    fn quit_waits_for_nobody_who_is_at_it() {
        let updates = std::sync::Arc::new(waiting_for(DAY));
        // Quit's time is over while its question is still on the way.
        let quitting = std::sync::Arc::downgrade(&updates);
        *updates.outside.meanwhile.lock().unwrap() = Some(Box::new(move || {
            let updates = quitting.upgrade().unwrap();
            updates.ask_for_quit();
            updates.install_at_quit();
            assert_eq!(updates.outside.done(), ["ask 2"]);
        }));
        updates.ask_for_quit();
        assert_eq!(updates.waiting().as_deref(), Some("0.2.0"));
        assert_eq!(updates.outside.done(), [""; 0]);
    }

    /// Chosen in the tray a day later, when there is 0.3.0, whose download takes longer than the feed's word
    /// counts. `happens` meanwhile; then what was done.
    fn slow_from_tray(happens: fn(&Made)) -> Vec<String> {
        let updates = waiting_for(DAY);
        updates.outside.offers("0.3.0");
        *updates.outside.downloading.lock().unwrap() = Some(happens);
        updates.install_from_tray();
        updates.outside.done()
    }

    #[test]
    fn after_a_slow_download_the_feed_is_asked_again() {
        assert_eq!(slow_from_tray(|made| made.later(299)), ["ask 60", "download 0.3.0", "install 0.3.0 Tray"]);
        assert_eq!(slow_from_tray(|made| made.later(300)), ["ask 60", "download 0.3.0", "ask 60", "install 0.3.0 Tray"]);
        let taken_back = slow_from_tray(|made| {
            made.later(1200);
            made.says(Feed::Nothing);
        });
        assert_eq!(taken_back, ["ask 60", "download 0.3.0", "ask 60"]);
        let offline = slow_from_tray(|made| {
            made.later(1200);
            made.says(Feed::Unknown);
        });
        assert_eq!(offline, ["ask 60", "download 0.3.0", "ask 60"]);
        let replaced = slow_from_tray(|made| {
            made.later(1200);
            made.offers("0.3.1");
        });
        assert_eq!(replaced, ["ask 60", "download 0.3.0", "ask 60", "download 0.3.1", "install 0.3.1 Tray"]);
    }

    #[test]
    fn a_repair_installs_nothing_that_was_taken_back_while_it_came() {
        let (folder, starts) = starts_after("slow", 2);
        let updates = made();
        updates.outside.offers("0.2.1");
        *updates.outside.downloading.lock().unwrap() = Some(|made| {
            made.later(301);
            made.says(Feed::Nothing);
        });
        assert!(!updates.repair(&starts));
        assert_eq!(updates.outside.done(), ["ask 20", "download 0.2.1", "ask 20"]);
        assert!(Starts::begin(&folder.0).needs_repair());
    }

    #[test]
    fn a_repair_that_is_cut_off_lets_the_next_start_be_a_usual_one() {
        // (Ended in the middle of the download: what a killed app leaves behind.)
        let (folder, starts) = starts_after("cut-off", 2);
        let updates = made();
        updates.outside.offers("0.2.1");
        *updates.outside.downloading.lock().unwrap() = Some(|_| panic!("ended here"));
        assert!(std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| updates.repair(&starts))).is_err());
        assert!(!Starts::begin(&folder.0).needs_repair());
        assert!(Starts::begin(&folder.0).needs_repair());
    }

    #[test]
    fn a_failed_install_drops_the_update_and_the_next_look_finds_it() {
        let updates = waiting_for(0);
        *updates.outside.installs.lock().unwrap() = false;
        updates.install_quietly();
        assert_eq!(updates.waiting(), None);
        updates.install_quietly();
        assert_eq!(updates.outside.done(), ["install 0.2.0 Quiet"], "not over and over");
        assert_eq!(updates.look(), Look::Ready);
    }

    #[test]
    fn an_update_that_needs_a_password_installs_only_from_the_tray() {
        let updates = waiting_for(0);
        *updates.outside.password.lock().unwrap() = true;
        updates.install_quietly();
        updates.ask_for_quit();
        updates.install_at_quit();
        assert_eq!(updates.outside.all(), [""; 0], "nobody is asked for a password, and Quit asks nothing");
        updates.outside.later(DAY);
        assert_eq!(updates.look(), Look::Ready);
        assert_eq!(updates.outside.done(), ["ask 60"], "it isn't downloaded again");
        // Chosen, and the password isn't given.
        *updates.outside.installs.lock().unwrap() = false;
        updates.install_from_tray();
        assert_eq!(updates.outside.all(), ["tray Works(\"0.2.0\")", "tray Nothing", "install 0.2.0 Tray", "tray Waits(\"0.2.0\")"]);
        *updates.outside.installs.lock().unwrap() = true;
        updates.install_from_tray();
        assert_eq!(updates.outside.done(), ["install 0.2.0 Tray"]);
        assert_eq!(updates.waiting(), None);
    }

    #[test]
    fn a_repair_asks_nobody_for_a_password() {
        let (folder, starts) = starts_after("password", 2);
        let updates = made();
        updates.outside.offers("0.2.1");
        *updates.outside.password.lock().unwrap() = true;
        assert!(!updates.repair(&starts));
        assert_eq!(updates.outside.done(), ["ask 20", "download 0.2.1"]);
        assert_eq!(updates.waiting().as_deref(), Some("0.2.1"), "the tray offers it, if the app gets that far");
        assert!(Starts::begin(&folder.0).needs_repair());
    }

    #[test]
    fn a_copy_that_isnt_installed_downloads_and_installs_nothing() {
        let updates = made();
        *updates.outside.installed_copy.lock().unwrap() = false;
        updates.outside.offers("0.2.0");
        assert_eq!(updates.look(), Look::Newest);
        updates.install_quietly();
        updates.install_from_tray();
        updates.install_at_quit();
        assert_eq!(updates.outside.all(), ["ask 60", "download 0.2.0"], "nor does the tray offer it");
    }

    /// The count of starts in a folder of its own, after `bad` of them.
    fn starts_after(name: &str, bad: usize) -> (Folder, Starts) {
        let folder = Folder::new(name);
        for _ in 0..bad {
            folder.crash();
        }
        let starts = Starts::begin(&folder.0);
        (folder, starts)
    }

    #[test]
    fn a_repair_installs_at_once_and_counts_anew() {
        let (folder, starts) = starts_after("repair", 2);
        assert!(starts.needs_repair());
        let updates = made();
        updates.outside.offers("0.2.1");
        assert!(updates.repair(&starts));
        assert_eq!(updates.outside.done(), ["ask 20", "download 0.2.1", "install 0.2.1 Repair"]);
        assert!(When::Repair.starts_again());
        // Whatever starts now, the old version once more or a new one that is just as broken: it gets two
        // starts before the next repair, so the app can't go round in circles.
        assert!(!Starts::begin(&folder.0).needs_repair());
        assert!(!Starts::begin(&folder.0).needs_repair());
        assert!(Starts::begin(&folder.0).needs_repair());
    }

    #[test]
    fn without_a_repair_the_app_starts_and_the_next_start_looks_again() {
        for feed in [Feed::Nothing, Feed::Unknown] {
            let (folder, starts) = starts_after("norepair", 2);
            let updates = made();
            updates.outside.says(feed);
            assert!(!updates.repair(&starts));
            assert_eq!(updates.outside.done(), ["ask 20"]);
            assert!(Starts::begin(&folder.0).needs_repair());
        }
        // The download failed, or the install did.
        for (bytes, installs) in [(None, true), (Some("bytes"), false)] {
            let (folder, starts) = starts_after("norepair", 2);
            let updates = made();
            updates.outside.offers("0.2.1");
            *updates.outside.bytes.lock().unwrap() = bytes;
            *updates.outside.installs.lock().unwrap() = installs;
            assert!(!updates.repair(&starts));
            assert!(Starts::begin(&folder.0).needs_repair());
        }
    }

    #[test]
    fn a_count_that_cant_be_cleared_installs_nothing() {
        let (folder, starts) = starts_after("stuck", 2);
        // Something in the file's place that can't be removed as a file, nor written over.
        std::fs::remove_file(folder.0.join(crate::starts::FILE)).unwrap();
        std::fs::create_dir_all(folder.0.join(crate::starts::FILE).join("in it")).unwrap();
        let updates = made();
        updates.outside.offers("0.2.1");
        assert!(!updates.repair(&starts));
        assert_eq!(updates.outside.done(), ["ask 20", "download 0.2.1"]);
        assert_eq!(updates.waiting().as_deref(), Some("0.2.1"), "it waits for its quiet moment instead");
    }

    #[test]
    fn the_feeds_word_counts_by_both_clocks() {
        let then = Moment { steady: Duration::from_secs(100), day: SystemTime::UNIX_EPOCH + Duration::from_secs(5000) };
        let after = |steady: u64, day: i64| Moment {
            steady: Duration::from_secs(100 + steady),
            day: if day < 0 { then.day - Duration::from_secs(day.unsigned_abs()) } else { then.day + Duration::from_secs(day as u64) },
        };
        assert!(is_fresh(then, after(0, 0)) && is_fresh(then, after(299, 299)));
        assert!(!is_fresh(then, after(300, 300)));
        assert!(!is_fresh(then, after(60, 28800)), "a Mac that slept: its steady clock stood still");
        assert!(!is_fresh(then, after(28800, 60)), "a clock set back");
        assert!(!is_fresh(then, after(60, -3600)), "set back to before");
    }

    #[test]
    fn a_slow_answer_counts_from_its_question() {
        let updates = std::sync::Arc::new(waiting_for(DAY));
        let clock = std::sync::Arc::downgrade(&updates);
        *updates.outside.meanwhile.lock().unwrap() = Some(Box::new(move || clock.upgrade().unwrap().outside.later(400)));
        assert_eq!(updates.look(), Look::Ready);
        assert!(!updates.is_fresh());
    }
}

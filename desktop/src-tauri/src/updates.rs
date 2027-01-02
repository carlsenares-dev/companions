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
//! A settings check downloads nothing, but can rule out a download, even one still on its way.
//!
//! When the app asks by itself, and that it doesn't while "Check for updates automatically" is off, is in
//! `updater/turns.rs`; `Updates::turn` is one turn of the updater's thread.
//!
//! What happens outside is behind `Outside`: the feed, the download, the installer, the tray, the
//! clock. The tests bring their own.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Condvar, Mutex, MutexGuard, TryLockError};
use std::time::{Duration, SystemTime};

use serde::Serialize;

use crate::starts::Starts;
use crate::updater::turns::{Step, Turns, QUIET_POLL};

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
    /// Nothing newer to offer.
    Nothing,
    /// A newer version that this computer can't run.
    Incompatible(Incompatible),
    /// No answer, or none that can be read.
    Unknown,
}

#[derive(Clone, Copy, Debug)]
pub enum Incompatible {
    /// It needs a newer system.
    System,
    /// There is no file for this kind of computer.
    Computer,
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

/// What came of an install.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Installed {
    /// It is in place. (On Windows the app has ended by then.)
    Done,
    /// Not this time.
    Failed,
    /// This computer can't run it, now or later (`macos/updating.rs`).
    #[cfg_attr(not(target_os = "macos"), allow(dead_code))]
    Never,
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
    /// Installs it, and lets the app start again if `when` says so.
    fn install(&self, update: &Self::Update, bytes: &[u8], when: When) -> Installed;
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

/// What a background look came to.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Look {
    /// There is nothing newer that could take this copy's place, including when a newer version is incompatible.
    Newest,
    /// A newer version is downloaded and waits.
    Ready,
    /// No answer (what waited still waits), or the download failed (what waited wasn't offered any more).
    Failed,
    /// "Check for updates automatically" was switched off: nobody was asked, or what was found wasn't fetched.
    Stopped,
}

/// What somebody hears who asks for a newer version (`Updates::check`), in the words the menu knows.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Found {
    /// No newer version is offered, or this copy already refused the offer for good.
    Newest,
    /// There is one, and it comes by itself.
    Newer,
    /// There is one, and it needs a newer system.
    System,
    /// There is one, and the feed has no file for this kind of computer.
    Computer,
    /// No answer, or none that can be read. Or there is one that never comes, since this copy isn't an installed one
    /// (`may_replace`): nobody is told to wait for that.
    Unknown,
}

/// Checks in Settings run alongside the updater. Order answers by question, even
/// when the clock hasn't ticked. A failed request says nothing about an offer.
struct Offers<U> {
    asked: u64,
    answered: u64,
    current: Option<Offer>,
    ready: Option<Ready<U>>,
    /// One that this computer can't run (`Installed::Never`). As long as it is offered there is nothing newer here, or it
    /// would be downloaded and refused again and again.
    never: Option<Offer>,
}

pub struct Updates<O: Outside> {
    outside: O,
    offers: Mutex<Offers<O::Update>>,
    tray: Mutex<()>,
    /// Held by whoever looks, downloads or installs.
    work: Mutex<()>,
    /// Quit has asked the feed.
    quitting: AtomicBool,
    /// Settings' last answer, when it arrived and which question it answered.
    /// Held through a settings check or an installation, never a download.
    told: Mutex<Option<(Moment, u64, Found)>>,
    /// Never held while anything is asked, downloaded or installed.
    turns: Mutex<Turns>,
    /// The updater's thread waits here (`rest`), until there is news for it.
    news: Condvar,
}

impl<O: Outside> Updates<O> {
    pub fn new(outside: O) -> Updates<O> {
        let offers = Offers { asked: 0, answered: 0, current: None, ready: None, never: None };
        let turns = Mutex::new(Turns::new(true, outside.now().steady));
        Updates { outside, offers: Mutex::new(offers), tray: Mutex::new(()), work: Mutex::new(()), quitting: AtomicBool::new(false), told: Mutex::new(None), turns, news: Condvar::new() }
    }

    fn turns(&self) -> MutexGuard<'_, Turns> {
        self.turns.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// The updater's thread begins: the first look is due a while from now, if `on` says that the app asks by itself.
    pub fn begin(&self, on: impl FnOnce() -> bool) {
        let now = self.outside.now().steady;
        let mut turns = self.turns();
        *turns = Turns::new(on(), now);
    }

    /// The switch "Check for updates automatically" was used. `on` reads what is saved, so the last one who comes here
    /// has the last word.
    pub fn follow(&self, on: impl FnOnce() -> bool) {
        let now = self.outside.now().steady;
        let mut turns = self.turns();
        if turns.switch(on(), now) {
            self.news.notify_all();
        }
    }

    /// One turn of the updater's thread: does what is due, and says for how long there is nothing to do then.
    /// `nobody`: whether nobody is there. That is only asked while an update waits.
    pub fn turn(&self, nobody: impl FnOnce() -> bool) -> Duration {
        let waits = self.waiting().map(|_| self.is_fresh());
        let quiet = waits.is_some() && nobody() && self.installs_alone();
        let now = self.outside.now().steady;
        let step = self.turns().step(now, waits, quiet);
        match step {
            Step::Look => {
                let look = self.look();
                let now = self.outside.now().steady;
                self.turns().looked(look, now);
                Duration::ZERO
            }
            Step::Install => {
                self.install_quietly();
                // (It is still here: the app is ending, or somebody else is at it.)
                QUIET_POLL
            }
            Step::Sleep(time) => time,
        }
    }

    /// Waits for `time`, or until the switch is used or somebody's question found something.
    pub fn rest(&self, time: Duration) {
        let waiting = self.news.wait_timeout_while(self.turns(), time, |turns| !turns.news);
        waiting.unwrap_or_else(|e| e.into_inner()).0.news = false;
    }

    fn offers(&self) -> MutexGuard<'_, Offers<O::Update>> {
        self.offers.lock().unwrap_or_else(|e| e.into_inner())
    }

    // Serialize the menu changes, but never hold the offers lock while waiting for the UI.
    fn sync_tray(&self, item: fn(String) -> Shown) {
        let _tray = self.tray.lock().unwrap_or_else(|e| e.into_inner());
        self.outside.show(self.waiting().map_or(Shown::Nothing, item));
    }

    fn ask(&self, limit: Duration, quitting: bool) -> (u64, Moment, Feed<O::Update>) {
        let question = {
            let mut offers = self.offers();
            offers.asked += 1;
            offers.asked
        };
        let named = self.outside.now();
        let reply = self.outside.ask(limit);
        let mut offers = self.offers();
        if question < offers.answered {
            return (question, named, Feed::Unknown);
        }
        let reply = match reply {
            Feed::Offers(offer, _) if offers.never.as_ref() == Some(&offer) => Feed::Nothing,
            reply => reply,
        };
        offers.current = match &reply {
            Feed::Nothing | Feed::Incompatible(_) => None,
            Feed::Offers(offer, _) => Some(offer.clone()),
            Feed::Unknown => return (offers.answered, named, reply),
        };
        offers.answered = question;
        if let Some(mut ready) = offers.ready.take() {
            if offers.current.as_ref() == Some(&ready.offer) {
                ready.named = named;
                offers.ready = Some(ready);
            } else if !quitting {
                drop(offers);
                self.sync_tray(Shown::Waits);
            }
        }
        (question, named, reply)
    }

    /// A check can withdraw an offer during a download or a tray change.
    fn keep(&self, ready: Ready<O::Update>) -> bool {
        let mut offers = self.offers();
        if offers.current.as_ref() != Some(&ready.offer) {
            return false;
        }
        offers.ready = Some(ready);
        true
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
        self.offers().ready.as_ref().map(|ready| ready.offer.version.clone())
    }

    /// Whether an update waits that the feed named a moment ago.
    pub fn is_fresh(&self) -> bool {
        self.offers().ready.as_ref().is_some_and(|ready| is_fresh(ready.named, self.outside.now()))
    }

    /// Asks the feed, and brings what waits in line with it. Only while the app may do that by itself.
    pub fn look(&self) -> Look {
        let _work = self.work();
        self.look_within(ASK, DOWNLOAD, || self.turns().may_ask())
    }

    /// The same for somebody who holds `work`. `may` is asked before each request.
    fn look_within(&self, ask: Duration, download: Duration, may: impl Fn() -> bool) -> Look {
        if !may() {
            return Look::Stopped;
        }
        let (_, named, reply) = self.ask(ask, false);
        let (offer, update) = match reply {
            Feed::Unknown => return Look::Failed,
            Feed::Nothing | Feed::Incompatible(_) => return Look::Newest,
            Feed::Offers(offer, update) => (offer, update),
        };
        if self.waiting().is_some() {
            return Look::Ready;
        }
        // First, or a copy that can't be replaced fetches the whole update again at every look. Before an install it is
        // asked once more.
        if !self.outside.may_replace(&offer) {
            return Look::Newest;
        }
        if !may() {
            return Look::Stopped;
        }
        let Some(bytes) = self.outside.download(&update, download) else { return Look::Failed };
        if !self.keep(Ready { offer, update, bytes, named }) {
            return Look::Failed;
        }
        self.sync_tray(Shown::Waits);
        Look::Ready
    }

    /// For somebody who holds `work`, when a person or a repair wants the update: whether what waits is what the feed
    /// offers now. It is asked, unless it said so a moment ago. And once more after a download that took longer than its answer counts.
    fn is_offered(&self, ask: Duration, download: Duration) -> bool {
        if self.is_fresh() {
            return true;
        }
        let looks = || self.look_within(ask, download, || true) == Look::Ready;
        looks() && (self.is_fresh() || (looks() && self.is_fresh()))
    }

    /// Somebody asks for a newer version. One that is found while the app doesn't ask by itself is fetched at once.
    pub fn check(&self) -> Found {
        let found = self.found();
        let now = self.outside.now().steady;
        self.turns().answered(found, now);
        self.news.notify_all();
        found
    }

    /// Settings checks share an answer for SAME_ANSWER unless a later look supersedes it.
    fn found(&self) -> Found {
        let mut told = self.told.lock().unwrap_or_else(|e| e.into_inner());
        if let Some((_, _, found)) = told.filter(|(then, answer, _)| *answer == self.offers().answered && is_within(SAME_ANSWER, *then, self.outside.now())) {
            return found;
        }
        let (answer, _, reply) = self.ask(ASK_NOW, false);
        let found = match reply {
            Feed::Offers(offer, _) if self.outside.may_replace(&offer) => Found::Newer,
            Feed::Offers(..) | Feed::Unknown => Found::Unknown,
            Feed::Nothing => Found::Newest,
            Feed::Incompatible(Incompatible::System) => Found::System,
            Feed::Incompatible(Incompatible::Computer) => Found::Computer,
        };
        *told = Some((self.outside.now(), answer, found));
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
        if self.waiting().is_none() {
            return;
        }
        // A second click would come to the same, only later.
        self.sync_tray(Shown::Works);
        if self.is_offered(ASK, DOWNLOAD) {
            self.install(When::Tray);
        }
        if self.waiting().is_some() {
            self.sync_tray(Shown::Waits);
        }
    }

    /// Quitting, off the main thread if there is time: asks whether what waits is still offered, once for
    /// all the ways Quit takes. Nothing else is downloaded any more; the next start finds it.
    pub fn ask_for_quit(&self) {
        if self.quitting.swap(true, Ordering::SeqCst) {
            return;
        }
        let _work = self.work();
        if self.waiting().is_none() || self.is_fresh() || !self.installs_alone() || !self.turns().may_ask() {
            return;
        }
        self.ask(ASK_AT_QUIT, true);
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
    /// installation drops it unless it needs a password that may be given next time. One that this computer can't run
    /// isn't tried again.
    fn install(&self, when: When) -> bool {
        match when {
            When::Quiet | When::Quit if !self.outside.saved(when) => return false,
            When::Tray if !self.outside.finish_panel() || !self.is_fresh() => return false,
            // Repair runs before anything could have changed. An explicit install, like
            // Quit itself, gives the disk its bounded wait on the way out.
            _ => {}
        }
        let Some(ready) = self.offers().ready.take() else { return false };
        if when.starts_again() {
            self.sync_tray(Shown::Waits);
        }
        // The tray can wait for the UI. A check or edit may have begun meanwhile.
        // Never wait for Settings at Quit. Once handed to the installer, no other
        // check can start until it returns, including during unpacking or authorization.
        let settings = self.told.try_lock();
        if matches!(settings, Err(TryLockError::WouldBlock)) || (when == When::Quiet && !self.outside.saved(when)) {
            if self.keep(ready) && when == When::Quiet {
                self.sync_tray(Shown::Waits);
            }
            return false;
        }
        if !self.outside.may_replace(&ready.offer) || self.offers().current.as_ref() != Some(&ready.offer) {
            return false;
        }
        let installed = self.outside.install(&ready.update, &ready.bytes, when);
        self.turns().tried();
        match installed {
            Installed::Failed if !self.installs_alone() => {
                self.keep(ready);
            }
            Installed::Never => {
                self.offers().never = Some(ready.offer);
            }
            _ => {}
        }
        installed == Installed::Done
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
        installs: Mutex<Installed>,
        password: Mutex<bool>,
        installed_copy: Mutex<bool>,
        now: Mutex<Moment>,
        did: Mutex<Vec<String>>,
        /// Runs while the feed is asked: what somebody else does meanwhile.
        meanwhile: Mutex<Option<Box<dyn FnOnce() + Send>>>,
        /// What happens during the next download.
        downloading: Mutex<Option<Box<dyn FnOnce(&Made) + Send>>>,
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
                Feed::Incompatible(reason) => Feed::Incompatible(*reason),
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
        fn install(&self, update: &String, bytes: &[u8], when: When) -> Installed {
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
            installs: Mutex::new(Installed::Done),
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
    fn automatic_installs_proceed_when_settings_are_from_a_newer_app() {
        use crate::settings::{Settings, Timing};
        use std::sync::Arc;

        let dir = Folder::new("update-newer-settings");
        let text = br#"{"version":2,"values":{"activity":"still"}}"#;
        let path = dir.0.join("settings.json");
        std::fs::write(&path, text).unwrap();
        let later = Duration::from_secs(3600);
        let timing = Timing { quiet: later, at_most: later, retry: later };
        for edit in [false, true] {
            for when in [When::Quiet, When::Quit] {
                let mut updates = waiting_for(10);
                let settings = Settings::open(&dir.0, timing, Arc::new(|_| {})).settings;
                assert!(settings.from_newer_app());
                if edit {
                    settings.set("activity", "calm").unwrap();
                }
                updates.outside.settings = Some(settings);
                match when {
                    When::Quiet => updates.install_quietly(),
                    When::Quit => updates.install_at_quit(),
                    _ => unreachable!(),
                }
                assert_eq!(updates.outside.done(), [format!("install 0.2.0 {when:?}")]);
                updates.outside.settings.as_ref().unwrap().close();
                assert_eq!(std::fs::read(&path).unwrap().as_slice(), text);
            }
        }
    }

    #[test]
    fn an_automatic_install_waits_for_the_retry_to_reach_disk() {
        use crate::settings::{Settings, Timing};
        use std::sync::Arc;

        let dir = Folder::new("update-saving");
        let later = Duration::from_secs(3600);
        let timing = Timing { quiet: later, at_most: later, retry: later };
        let mut updates = waiting_for(10);
        updates.outside.settings = Some(Settings::open(&dir.0, timing, Arc::new(|_| {})).settings);
        let settings = updates.outside.settings.as_ref().unwrap();
        settings.set("activity", "calm").unwrap();
        updates.install_quietly();
        assert!(updates.outside.all().is_empty(), "the edit is still pending");

        crate::settings::block_writes(&dir.0, true);
        assert!(settings.flush().is_err());
        updates.install_quietly();
        updates.install_at_quit();
        assert!(updates.outside.all().is_empty(), "the failed save is due for another try");
        assert_eq!(updates.waiting().as_deref(), Some("0.2.0"));

        crate::settings::block_writes(&dir.0, false);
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
        crate::settings::block_writes(&dir.0, true);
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
    fn a_settings_check_downloads_nothing_and_only_an_unknown_answer_leaves_a_different_offer_waiting() {
        let newer = Offer { version: "0.3.0".into(), signature: "signed".into() };
        for (feed, found, word) in [
            (Feed::Nothing, Found::Newest, "newest"),
            (Feed::Unknown, Found::Unknown, "unknown"),
            (Feed::Offers(newer, "update"), Found::Newer, "newer"),
            (Feed::Incompatible(Incompatible::System), Found::System, "system"),
            (Feed::Incompatible(Incompatible::Computer), Found::Computer, "computer"),
        ] {
            let updates = waiting_for(DAY);
            updates.outside.says(feed);
            assert_eq!(updates.check(), found);
            assert_eq!(serde_json::to_value(found).unwrap(), serde_json::json!(word));
            if found == Found::Unknown {
                assert_eq!(updates.outside.all(), ["ask 20"]);
                assert_eq!(updates.waiting().as_deref(), Some("0.2.0"));
            } else {
                assert_eq!(updates.outside.all(), ["ask 20", "tray Nothing"]);
                assert_eq!(updates.waiting(), None);
            }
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
    fn slow_from_tray(happens: impl FnOnce(&Made) + Send + 'static) -> Vec<String> {
        let updates = waiting_for(DAY);
        updates.outside.offers("0.3.0");
        *updates.outside.downloading.lock().unwrap() = Some(Box::new(happens));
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
        *updates.outside.downloading.lock().unwrap() = Some(Box::new(|made| {
            made.later(301);
            made.says(Feed::Nothing);
        }));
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
        *updates.outside.downloading.lock().unwrap() = Some(Box::new(|_| panic!("ended here")));
        assert!(std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| updates.repair(&starts))).is_err());
        assert!(!Starts::begin(&folder.0).needs_repair());
        assert!(Starts::begin(&folder.0).needs_repair());
    }

    #[test]
    fn a_failed_install_drops_the_update_and_the_next_look_finds_it() {
        let updates = waiting_for(0);
        *updates.outside.installs.lock().unwrap() = Installed::Failed;
        updates.install_quietly();
        assert_eq!(updates.waiting(), None);
        updates.install_quietly();
        assert_eq!(updates.outside.done(), ["install 0.2.0 Quiet"], "not over and over");
        assert_eq!(updates.look(), Look::Ready);
    }

    #[test]
    fn an_update_this_computer_cant_run_is_tried_once() {
        for password in [false, true] {
            let updates = waiting_for(0);
            *updates.outside.password.lock().unwrap() = password;
            *updates.outside.installs.lock().unwrap() = Installed::Never;
            updates.install_from_tray();
            assert_eq!(updates.outside.done(), ["install 0.2.0 Tray"]);
            assert_eq!(updates.waiting(), None, "no password helps here");
            assert_eq!((updates.look(), updates.check()), (Look::Newest, Found::Newest), "for this computer");
            assert_eq!(updates.outside.all(), ["ask 60", "ask 20"], "and it isn't downloaded again");
            // Replaced under the same version, or the next one: that may be for this computer.
            *updates.outside.installs.lock().unwrap() = Installed::Done;
            updates.outside.offers_signed("0.2.0", "signed again");
            assert_eq!(updates.look(), Look::Ready);
            updates.outside.offers("0.2.1");
            assert_eq!(updates.look(), Look::Ready);
            updates.install_from_tray();
            assert_eq!(updates.outside.done(), ["ask 60", "download 0.2.0", "ask 60", "download 0.2.1", "install 0.2.1 Tray"]);
        }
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
        *updates.outside.installs.lock().unwrap() = Installed::Failed;
        updates.install_from_tray();
        assert_eq!(updates.outside.all(), ["tray Works(\"0.2.0\")", "tray Nothing", "install 0.2.0 Tray", "tray Waits(\"0.2.0\")"]);
        *updates.outside.installs.lock().unwrap() = Installed::Done;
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
    fn a_change_of_registration_after_download_discards_the_update_before_any_install() {
        for when in [When::Quiet, When::Tray, When::Quit, When::Repair] {
            let updates = waiting_for(1);
            *updates.outside.installed_copy.lock().unwrap() = false;
            match when {
                When::Quiet => updates.install_quietly(),
                When::Tray => updates.install_from_tray(),
                When::Quit => updates.install_at_quit(),
                When::Repair => {
                    let (_folder, starts) = starts_after("registration", 2);
                    assert!(!updates.repair(&starts));
                }
            }
            assert!(updates.outside.done().is_empty());
            assert_eq!(updates.waiting(), None);
        }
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
        assert_eq!(updates.outside.all(), ["ask 60"], "nor does the tray offer it");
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
        for (bytes, installs) in [(None, Installed::Done), (Some("bytes"), Installed::Failed)] {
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

    // ---------- by itself, and switched off ----------

    const HOURS: u64 = 60 * 60;

    /// The updater's thread for so many seconds: one turn after the other, and the time it rests goes by at once.
    /// Whoever calls this again after a change is what wakes it.
    fn runs(updates: &Updates<Made>, seconds: u64, nobody: bool) {
        let mut left = seconds;
        for _ in 0..1_000_000 {
            let rests = updates.turn(|| nobody).as_secs();
            updates.outside.later(rests.min(left));
            if rests >= left {
                return;
            }
            left -= rests;
        }
        panic!("the thread never rests");
    }

    /// Switched off or on, as it is saved.
    fn switched(on: bool) -> Updates<Made> {
        let updates = made();
        updates.begin(|| on);
        updates
    }

    #[test]
    fn by_itself_it_looks_a_minute_after_start_and_then_every_four_hours() {
        let updates = switched(true);
        runs(&updates, 60, true);
        assert_eq!(updates.outside.all(), [""; 0]);
        runs(&updates, 1, true);
        assert_eq!(updates.outside.all(), ["ask 60"]);
        runs(&updates, 4 * HOURS - 1, true);
        assert_eq!(updates.outside.all(), [""; 0]);
        runs(&updates, 20 * HOURS, true);
        assert_eq!(updates.outside.all(), ["ask 60"; 5]);
        // Without an answer it asks again after an hour.
        updates.outside.says(Feed::Unknown);
        runs(&updates, 4 * HOURS, true);
        updates.outside.all();
        runs(&updates, 5 * HOURS, true);
        assert_eq!(updates.outside.all(), ["ask 60"; 5]);
    }

    #[test]
    fn switched_off_from_the_start_it_asks_nobody_for_days() {
        for nobody in [true, false] {
            let updates = switched(false);
            updates.outside.offers("0.2.0");
            runs(&updates, 30 * DAY, nobody);
            updates.ask_for_quit();
            updates.install_at_quit();
            assert_eq!(updates.outside.all(), [""; 0]);
        }
    }

    #[test]
    fn switched_off_between_two_looks_there_is_no_other_one() {
        let updates = switched(true);
        runs(&updates, 2 * HOURS, true);
        assert_eq!(updates.outside.all(), ["ask 60"]);
        updates.follow(|| false);
        updates.outside.offers("0.2.0");
        runs(&updates, 30 * DAY, true);
        assert_eq!(updates.outside.all(), [""; 0]);
    }

    #[test]
    fn what_was_downloaded_before_it_was_switched_off_installs_only_without_asking_or_from_the_tray() {
        let waits = || {
            let updates = switched(true);
            updates.outside.offers("0.2.0");
            runs(&updates, 61, false);
            assert_eq!(updates.outside.all(), ["ask 60", "download 0.2.0", "tray Waits(\"0.2.0\")"]);
            updates.follow(|| false);
            updates
        };
        // The feed named it a moment ago.
        let updates = waits();
        runs(&updates, 1, true);
        assert_eq!(updates.outside.done(), ["install 0.2.0 Quiet"]);
        let updates = waits();
        updates.ask_for_quit();
        updates.install_at_quit();
        assert_eq!(updates.outside.done(), ["install 0.2.0 Quit"]);
        // Later that would take a question.
        let updates = waits();
        runs(&updates, 300, false);
        runs(&updates, 30 * DAY, true);
        updates.ask_for_quit();
        updates.install_at_quit();
        assert_eq!(updates.outside.all(), [""; 0]);
        assert_eq!(updates.waiting().as_deref(), Some("0.2.0"));
        updates.install_from_tray();
        assert_eq!(updates.outside.done(), ["ask 60", "install 0.2.0 Tray"], "somebody chose that");
    }

    #[test]
    fn switched_off_while_it_looks_nothing_is_fetched() {
        let updates = std::sync::Arc::new(switched(true));
        updates.outside.offers("0.2.0");
        let switch = std::sync::Arc::downgrade(&updates);
        *updates.outside.meanwhile.lock().unwrap() = Some(Box::new(move || switch.upgrade().unwrap().follow(|| false)));
        runs(&updates, 30 * DAY, true);
        assert_eq!(updates.outside.all(), ["ask 60"]);
        // The same while it waits for its turn behind somebody else's download.
        let updates = switched(true);
        updates.follow(|| false);
        assert_eq!(updates.look(), Look::Stopped);
        assert_eq!(updates.outside.all(), [""; 0]);
    }

    #[test]
    fn a_download_under_way_when_it_is_switched_off_is_finished_and_not_begun_again() {
        for comes in [true, false] {
            let updates = std::sync::Arc::new(switched(true));
            updates.outside.offers("0.2.0");
            let switch = std::sync::Arc::downgrade(&updates);
            *updates.outside.downloading.lock().unwrap() = Some(Box::new(move |_| switch.upgrade().unwrap().follow(|| false)));
            if !comes {
                *updates.outside.bytes.lock().unwrap() = None;
            }
            runs(&updates, 61, false);
            runs(&updates, 30 * DAY, false);
            assert_eq!(updates.outside.done(), ["ask 60", "download 0.2.0"]);
            assert_eq!(updates.waiting().is_some(), comes, "it waits in the tray");
        }
    }

    #[test]
    fn switched_on_again_it_looks_within_a_minute_and_then_every_four_hours() {
        let updates = switched(false);
        runs(&updates, 3 * DAY + 7, true);
        updates.follow(|| true);
        runs(&updates, 60, true);
        assert_eq!(updates.outside.all(), ["ask 60"]);
        runs(&updates, 12 * HOURS, true);
        assert_eq!(updates.outside.all(), ["ask 60"; 3]);
        // Off and on before the thread has looked up, and while it looks.
        updates.follow(|| false);
        updates.follow(|| true);
        runs(&updates, 60, true);
        assert_eq!(updates.outside.all(), ["ask 60"]);
        let updates = std::sync::Arc::new(updates);
        let switch = std::sync::Arc::downgrade(&updates);
        *updates.outside.meanwhile.lock().unwrap() = Some(Box::new(move || {
            let updates = switch.upgrade().unwrap();
            updates.follow(|| false);
            updates.follow(|| true);
        }));
        runs(&updates, 4 * HOURS + 60, true);
        assert_eq!(updates.outside.all(), ["ask 60"; 2]);
        // What isn't a change makes no difference.
        updates.follow(|| true);
        runs(&updates, 3 * HOURS, true);
        assert_eq!(updates.outside.all(), [""; 0]);
    }

    #[test]
    fn what_somebody_finds_while_it_is_switched_off_is_fetched_and_installs_as_ever() {
        let asked = || {
            let updates = switched(false);
            updates.outside.offers("0.2.0");
            runs(&updates, DAY, true);
            assert_eq!(updates.check(), Found::Newer);
            runs(&updates, 400, false);
            assert_eq!(updates.outside.all(), ["ask 20", "ask 60", "download 0.2.0", "tray Waits(\"0.2.0\")"]);
            runs(&updates, 30 * DAY, false);
            assert_eq!(updates.outside.all(), [""; 0], "while it waits nobody is asked");
            updates
        };
        // Once it can install, the feed is asked whether that is still the one.
        let updates = asked();
        runs(&updates, 10, true);
        assert_eq!(updates.outside.done(), ["ask 60", "install 0.2.0 Quiet"]);
        let updates = asked();
        updates.ask_for_quit();
        updates.install_at_quit();
        assert_eq!(updates.outside.done(), ["ask 2", "install 0.2.0 Quit"]);
        let updates = asked();
        updates.outside.offers("0.3.0");
        runs(&updates, 10, true);
        assert_eq!(updates.outside.done(), ["ask 60", "download 0.3.0", "install 0.3.0 Quiet"]);
        // Taken back: that is the end of it, whatever comes later.
        let updates = asked();
        updates.outside.says(Feed::Nothing);
        runs(&updates, 10, true);
        assert_eq!(updates.outside.done(), ["ask 60"]);
        updates.outside.offers("0.3.0");
        runs(&updates, 30 * DAY, true);
        assert_eq!(updates.outside.all(), [""; 0]);
    }

    #[test]
    fn a_question_while_it_is_switched_off_that_finds_nothing_is_the_only_one() {
        for feed in [Feed::Nothing, Feed::Unknown, Feed::Incompatible(Incompatible::System), Feed::Incompatible(Incompatible::Computer)] {
            let updates = switched(false);
            updates.outside.says(feed);
            updates.check();
            updates.outside.offers("0.2.0");
            runs(&updates, 30 * DAY, true);
            assert_eq!(updates.outside.all(), ["ask 20"]);
        }
    }

    #[test]
    fn what_somebody_found_is_tried_again_until_it_is_here_and_installed_once() {
        let updates = switched(false);
        updates.outside.offers("0.2.0");
        *updates.outside.bytes.lock().unwrap() = None;
        updates.check();
        runs(&updates, 2 * HOURS, false);
        assert_eq!(updates.outside.done(), ["ask 20", "ask 60", "download 0.2.0", "ask 60", "download 0.2.0"]);
        *updates.outside.bytes.lock().unwrap() = Some("bytes");
        runs(&updates, HOURS, false);
        assert_eq!(updates.outside.done(), ["ask 60", "download 0.2.0"]);
        // Offline at its quiet moment: once an hour.
        updates.outside.says(Feed::Unknown);
        runs(&updates, 3 * HOURS - 60, true);
        assert_eq!(updates.outside.done(), ["ask 60"; 3]);
        updates.outside.offers("0.2.0");
        *updates.outside.installs.lock().unwrap() = Installed::Failed;
        runs(&updates, 30 * DAY, true);
        assert_eq!(updates.outside.done(), ["ask 60", "install 0.2.0 Quiet"], "it isn't fetched again and again");
    }

    #[test]
    fn the_switch_ends_what_somebody_asked_for_before() {
        let updates = switched(true);
        updates.outside.offers("0.2.0");
        runs(&updates, 1, false);
        assert_eq!(updates.check(), Found::Newer);
        updates.follow(|| false);
        runs(&updates, 5, false);
        assert_eq!(updates.outside.all(), ["ask 20"]);
        // Asked again within ten seconds the answer is the same one, but now it counts.
        assert_eq!(updates.check(), Found::Newer);
        runs(&updates, 1, false);
        assert_eq!(updates.outside.done(), ["ask 60", "download 0.2.0"]);
        updates.follow(|| true);
        updates.follow(|| false);
        runs(&updates, 300, false);
        runs(&updates, 30 * DAY, true);
        assert_eq!(updates.outside.all(), [""; 0], "what is here waits in the tray");
    }

    #[test]
    fn a_click_that_finds_nothing_any_more_ends_what_an_earlier_one_found() {
        for feed in [Feed::Nothing, Feed::Incompatible(Incompatible::System), Feed::Incompatible(Incompatible::Computer)] {
            let updates = switched(false);
            updates.outside.offers("0.2.0");
            *updates.outside.bytes.lock().unwrap() = None;
            updates.check();
            runs(&updates, 60, false);
            assert_eq!(updates.outside.done(), ["ask 20", "ask 60", "download 0.2.0"]);
            updates.outside.says(feed);
            updates.check();
            updates.outside.offers("0.2.0");
            runs(&updates, 30 * DAY, true);
            assert_eq!(updates.outside.all(), ["ask 20"]);
        }
    }

    #[test]
    fn after_an_install_that_failed_it_looks_again_in_an_hour() {
        let updates = switched(true);
        updates.outside.offers("0.2.0");
        *updates.outside.installs.lock().unwrap() = Installed::Failed;
        runs(&updates, 60 + HOURS - 1, true);
        assert_eq!(updates.outside.done(), ["ask 60", "download 0.2.0", "install 0.2.0 Quiet"]);
        runs(&updates, 60, true);
        assert_eq!(updates.outside.done(), ["ask 60", "download 0.2.0", "install 0.2.0 Quiet"]);
    }

    #[test]
    fn the_switch_reaches_the_updater_as_it_is_saved() {
        use crate::updater::{by_itself, turns::SWITCH};
        let dir = Folder::new("switch");
        let settings = crate::Settings::open(&dir.0, crate::settings::Timing::default(), std::sync::Arc::new(|_| {})).settings;
        let updates = made();
        updates.begin(|| by_itself(&settings));
        // What `store_set` does with a page's change, the app's part of it.
        let choose = |key: &str, value: &str| {
            assert_eq!(settings.set_from_page(key, value), Ok(true));
            let mut told = false;
            crate::settings::follow(key, || {}, || {}, || {
                told = true;
                updates.follow(|| by_itself(&settings));
            });
            runs(&updates, DAY, true);
            (told, updates.outside.all().len())
        };
        assert_eq!(choose("activity", "calm"), (false, 6), "on, and no other setting changes that");
        assert_eq!(choose(SWITCH, "false"), (true, 0));
        assert_eq!(choose("activity", "lively"), (false, 0));
        assert_eq!(choose(SWITCH, "true"), (true, 6));
        choose(SWITCH, "false");
        updates.begin(|| by_itself(&settings));
        runs(&updates, DAY, true);
        assert_eq!(updates.outside.all(), [""; 0], "after the next start, too");
        settings.close();
    }

    #[test]
    fn a_change_wakes_the_thread() {
        let long = Duration::from_secs(4 * 60 * 60);
        // Each twice: the switch is used and used again, and somebody asks and asks again.
        let changes: [(bool, fn(&Updates<Made>, bool)); 3] = [
            (false, |updates, again| updates.follow(|| !again)),
            (true, |updates, again| updates.follow(|| again)),
            (false, |updates, _| assert_eq!(updates.check(), Found::Newer)),
        ];
        for (on, change) in changes {
            let updates = std::sync::Arc::new(switched(on));
            updates.outside.offers("0.2.0");
            // Before it rests: it doesn't miss that.
            change(&updates, false);
            let (rests, (rested, woken)) = (std::sync::Arc::clone(&updates), std::sync::mpsc::channel());
            let thread = std::thread::spawn(move || {
                for _ in 0..2 {
                    rests.rest(long);
                    let _ = rested.send(());
                }
            });
            woken.recv_timeout(Duration::from_secs(10)).unwrap();
            assert!(woken.recv_timeout(Duration::from_millis(50)).is_err(), "once for each change");
            // And while it does.
            change(&updates, true);
            woken.recv_timeout(Duration::from_secs(10)).unwrap();
            thread.join().unwrap();
        }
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

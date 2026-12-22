// The texts the app writes itself, by their keys in the languages' tables (i18n/; the English is in
// ui/strings.js). `build.rs` reads this file too, and puts just these texts into the program.

/// The key of a text the app writes itself.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Text(pub &'static str);

macro_rules! texts {
    ($($name:ident = $key:literal;)*) => {
        // (No system uses all of them.)
        $(#[allow(dead_code)] pub const $name: Text = Text($key);)*
        /// All of them.
        #[allow(dead_code)]
        pub const ALL: &[Text] = &[$($name),*];
    };
}

texts! {
    // The tray's menu.
    SETTINGS = "menu.tray.settings";
    PAUSE = "menu.pause";
    RESUME = "menu.resume";
    START_WITH_WINDOWS = "menu.startWindows";
    OPEN_AT_LOGIN = "menu.startMac";
    UPDATE = "menu.tray.update";
    UPDATING = "menu.tray.updating";
    QUIT = "menu.tray.quit";
    // The Mac's messages about moving to Applications.
    MOVE_ASK = "menu.move.ask";
    MOVE_WHY = "menu.move.why";
    MOVE_YES = "menu.move.yes";
    MOVE_NO = "menu.move.no";
    MOVE_FAILED = "menu.move.failed";
    MOVE_BY_HAND = "menu.move.byHand";
    MOVE_ANOTHER_APP = "menu.move.anotherApp";
    MOVE_UNREADABLE = "menu.move.unreadable";
    MOVE_RUNNING = "menu.move.running";
    MOVE_NEWER = "menu.move.newer";
    MOVE_NEWER_OPENS = "menu.move.newerOpens";
    MOVE_NOT_STARTED = "menu.move.notStarted";
    MOVE_OPEN_IT = "menu.move.openIt";
    OK = "menu.ok";
}

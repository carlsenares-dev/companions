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
    HIDE = "menu.frame.hide";
    SHOW = "menu.frame.show";
    RETRY = "menu.tryAgain";
    START_WITH_WINDOWS = "menu.startWindows";
    START_UNAVAILABLE = "menu.startUnavailable";
    OPEN_AT_LOGIN = "menu.startMac";
    UPDATE = "menu.tray.update";
    UPDATE_FAILED = "menu.tray.updateFailed";
    UPDATING = "menu.tray.updating";
    QUIT = "menu.tray.quit";
    // The modes, as the settings window calls them, too.
    MODE_AMBIENT = "menu.mode.ambient";
    MODE_RELAXED = "menu.mode.relaxed";
    MODE_LIVELY = "menu.mode.lively";
    MODE_WILD = "menu.mode.wild";
    MODE_BACK_IN = "menu.mode.backIn";
    MODE_STAY = "menu.mode.stay";
    // The Mac's messages about moving to Applications.
    MOVE_ASK = "menu.move.ask";
    MOVE_WHY = "menu.move.why";
    MOVE_YES = "menu.move.yes";
    MOVE_NO = "menu.move.no";
    MOVE_FAILED = "menu.move.failed";
    MOVE_BY_HAND = "menu.move.byHand";
    MOVE_NO_RIGHTS = "menu.move.noRights";
    MOVE_NO_SPACE = "menu.move.noSpace";
    MOVE_GONE = "menu.move.gone";
    MOVE_ANOTHER_APP = "menu.move.anotherApp";
    MOVE_UNREADABLE = "menu.move.unreadable";
    MOVE_RUNNING = "menu.move.running";
    MOVE_NEWER = "menu.move.newer";
    MOVE_NEWER_OPENS = "menu.move.newerOpens";
    MOVE_NOT_STARTED = "menu.move.notStarted";
    MOVE_OPEN_IT = "menu.move.openIt";
    OK = "menu.ok";
    // The Mac app's own menu.
    MAC_ABOUT = "menu.mac.about";
    MAC_SERVICES = "menu.mac.services";
    MAC_HIDE = "menu.mac.hide";
    MAC_HIDE_OTHERS = "menu.mac.hideOthers";
    MAC_EDIT = "menu.mac.edit";
    MAC_UNDO = "menu.mac.undo";
    MAC_REDO = "menu.mac.redo";
    MAC_CUT = "menu.mac.cut";
    MAC_COPY = "menu.mac.copy";
    MAC_PASTE = "menu.mac.paste";
    MAC_SELECT_ALL = "menu.mac.selectAll";
    MAC_WINDOW = "menu.mac.window";
    MAC_MINIMIZE = "menu.mac.minimize";
    MAC_ZOOM = "menu.mac.zoom";
    MAC_CLOSE = "menu.mac.close";
}

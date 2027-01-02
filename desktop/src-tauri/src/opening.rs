//! What the settings window opens with, and whether it is shown at once. In the app people get that is its own page, and yes. Only a build for
//! the live test (the feature `live-test`, `tests/live/build.json`) can be asked for something else, for a measurement
//! (`tests/live/standstill.mjs`): the file that `COMPANIONS_DEBUG_PANEL` names is read for each window that is made. Its text is the page,
//! and `hidden` after it makes a window that is there and not shown, until the settings are asked for once more.

#[derive(Debug, PartialEq, Eq)]
pub struct Opening {
    pub page: String,
    pub hidden: bool,
}

/// For the window that is made now, whose page is `own` unless a test wants another one.
pub fn of(own: &str) -> Opening {
    #[cfg(feature = "live-test")]
    if let Some(asked) = asked() {
        return asked;
    }
    Opening { page: own.to_string(), hidden: false }
}

#[cfg(feature = "live-test")]
fn asked() -> Option<Opening> {
    let file = std::env::var_os("COMPANIONS_DEBUG_PANEL").filter(|file| !file.is_empty())?;
    read(&std::fs::read_to_string(file).ok()?)
}

/// None for an empty text: then it is the window as it is.
#[cfg(any(feature = "live-test", test))]
fn read(text: &str) -> Option<Opening> {
    let mut words = text.split_whitespace();
    Some(Opening { page: words.next()?.to_string(), hidden: words.next() == Some("hidden") })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_text_names_the_page_and_whether_it_waits() {
        let asked = |page: &str, hidden| Some(Opening { page: page.into(), hidden });
        assert_eq!(read("app/settings.html?later\n"), asked("app/settings.html?later", false));
        assert_eq!(read("app/settings.html hidden"), asked("app/settings.html", true));
        assert_eq!(read(" \n"), None);
    }

    #[cfg(not(feature = "live-test"))]
    #[test]
    fn the_app_people_get_has_its_own_page_and_shows_it() {
        assert_eq!(of("app/settings.html"), Opening { page: "app/settings.html".into(), hidden: false });
    }
}

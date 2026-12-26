//! What a mistake in this app's own code does: it ends the app, at once and with a crash report, on whatever thread it
//! happens. A thread that is gone while the overlays stay would leave companions that hang and take clicks.
//!
//! The build could do that by itself (`panic = "abort"`), but then nothing at all can be caught any more. On macOS the
//! system refuses some calls with an exception, and the window library (wry) counts on catching those: it answers a
//! page's request from another thread, and when the page goes in that very moment WebKit throws. With "abort" that
//! ended the app (seen on macOS 26.6 while the settings window closed). So the build unwinds, and this ends the app.

/// From here on. Called once, first of all.
pub fn end_the_app() {
    each_one(std::process::abort);
}

fn each_one(ends: fn() -> !) {
    let says = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |what| {
        says(what);
        ends();
    }));
}

#[cfg(test)]
mod tests {
    use std::process::{Command, Output};

    /// Instead of the abort, which would leave a crash report on the computer with every run of the tests.
    fn ends() -> ! {
        std::process::exit(70)
    }

    /// Runs one of the tests below in a process of its own, where it does what it's named after.
    fn alone(test: &str) -> Output {
        let itself = std::env::current_exe().unwrap();
        Command::new(itself).args(["--exact", &format!("mistakes::tests::{test}"), "--nocapture"]).env("COMPANIONS_ALONE", "1").output().unwrap()
    }
    fn is_alone() -> bool {
        std::env::var_os("COMPANIONS_ALONE").is_some()
    }
    fn said(output: &Output) -> String {
        String::from_utf8_lossy(&[&output.stdout[..], &output.stderr[..]].concat()).into_owned()
    }

    #[test]
    fn a_mistake_on_another_thread() {
        if is_alone() {
            super::each_one(ends);
            let _ = std::thread::spawn(|| panic!("a mistake")).join();
            println!("went on");
        }
    }

    #[test]
    fn a_mistake_ends_the_app_on_any_thread() {
        let output = alone("a_mistake_on_another_thread");
        assert!(output.status.code() == Some(70) && !said(&output).contains("went on"), "{}", said(&output));
        assert!(said(&output).contains("a mistake"), "it says what it was: {}", said(&output));
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn what_the_system_refuses() {
        if is_alone() {
            super::each_one(ends);
            let refused = objc2::exception::catch(std::panic::AssertUnwindSafe(|| {
                objc2_foundation::NSArray::<objc2_foundation::NSObject>::new().objectAtIndex(3);
            }));
            println!("{}", if refused.is_err() { "caught, went on" } else { "nothing was thrown" });
        }
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn what_the_system_refuses_can_be_caught() {
        let output = alone("what_the_system_refuses");
        assert!(output.status.success() && said(&output).contains("caught, went on"), "{}", said(&output));
    }

    #[test]
    fn the_built_app_can_catch_too() {
        // (The tests themselves are always built this way, so they can't tell.)
        let release = include_str!("../Cargo.toml").split("[profile.release]").nth(1).unwrap();
        assert!(release.lines().any(|line| line.trim() == r#"panic = "unwind""#), "{release}");
    }
}

use std::path::Path;

use serde_json::{Map, Value};

#[path = "src/texts/keys.rs"]
mod keys;

/// What the app writes itself (`src/texts.rs`), out of the languages' tables in i18n/: `texts.json`, by language
/// and key. An entry a language lacks, or a damaged one, stays as it is: the app says it in English then, and
/// `tools/strings.mjs --check` reports it. The English has to be whole.
fn write_texts() {
    // (Asked as it runs: several checkouts that build into one folder share this script once it is compiled.)
    let i18n = Path::new(&std::env::var("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR")).join("../../i18n");
    println!("cargo:rerun-if-changed={}", i18n.display());
    let read = |file: &Path| -> Map<String, Value> {
        let text = std::fs::read_to_string(file).unwrap_or_else(|e| panic!("{}: {e}", file.display()));
        let mut table: Map<String, Value> = serde_json::from_str(&text).unwrap_or_else(|e| panic!("{}: {e}", file.display()));
        table.retain(|key, _| keys::ALL.iter().any(|text| text.0 == key));
        table
    };
    let english = read(&i18n.join("source/en.json"));
    for text in keys::ALL {
        let said = english.get(text.0).and_then(Value::as_str).unwrap_or_default();
        assert!(!said.trim().is_empty(), "i18n/source/en.json lacks {}: run node tools/strings.mjs", text.0);
    }
    let mut tables = Map::from_iter([("en".to_string(), Value::Object(english))]);
    for entry in std::fs::read_dir(&i18n).expect("i18n/") {
        let file = entry.expect("i18n/").path();
        if file.extension().is_some_and(|extension| extension == "json") {
            let code = file.file_stem().unwrap_or_default().to_string_lossy().into_owned();
            tables.insert(code, Value::Object(read(&file)));
        }
    }
    let out = std::env::var("OUT_DIR").expect("OUT_DIR");
    std::fs::write(Path::new(&out).join("texts.json"), Value::Object(tables).to_string()).expect("texts.json");
}

/// What is only for the live test (the feature `live-test`) goes into no app that people get: the identifier of such a build ends in `.dev`,
/// as `tests/live/build.json` has it, which the Tauri CLI hands over in TAURI_CONFIG.
fn only_for_the_live_test() {
    println!("cargo:rerun-if-env-changed=TAURI_CONFIG");
    if std::env::var_os("CARGO_FEATURE_LIVE_TEST").is_none() {
        return;
    }
    let config: Value = std::env::var("TAURI_CONFIG").ok().and_then(|text| serde_json::from_str(&text).ok()).unwrap_or_default();
    let identifier = config["identifier"].as_str().unwrap_or("its own");
    assert!(identifier.ends_with(".dev"), "the feature live-test is only for the build the live test runs (--config tests/live/build.json), not for one with the identifier {identifier}");
}

fn main() {
    only_for_the_live_test();
    write_texts();
    // Listing the app's commands makes each one a permission (allow-attach, ...), so each page's
    // capability grants exactly the commands it needs and nothing else.
    let commands = tauri_build::AppManifest::new().commands(&[
        // the overlays
        "attach",
        "first_frame", // macOS only
        "made_ready",
        "set_hit_regions",
        "set_capture",
        "watch_alone",
        "wandered",
        "failed",
        "shown",
        "open_settings",
        "first_start",
        // the settings window
        "settings_attach",
        "settings_flush",
        "settings_sent",
        "settings_look",
        "made_save",
        "made_delete",
        "made_restore",
        "made_deleted",
        "draft_save",
        "draft_delete",
        "draft_restore",
        "draft_deleted",
        "save_as_file",
        "set_on_screen",
        "set_hidden",
        "set_mode",
        "stay_in_wild",
        "change_modes",
        "snow_now",
        "set_start_with_windows",
        "app_icon",
        "installed_apps",
        "installed_app_icon",
        "open_source",
        "check_for_updates",
        "show_me",
        "accessibility_state", // macOS only
        "ask_accessibility",   // macOS only
        "desktop_pictures_state", // macOS only
        "ask_desktop_pictures",   // macOS only
        // both
        "page_alive",
        "store_set",
        "debug_log",
    ]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(commands)).expect("tauri-build failed");
}

fn main() {
    // Listing the app's commands makes each one a permission (allow-attach, ...), so each page's
    // capability grants exactly the commands it needs and nothing else.
    let commands = tauri_build::AppManifest::new().commands(&[
        // the overlays
        "attach",
        "set_hit_regions",
        "set_capture",
        "wandered",
        "failed",
        "shown",
        "open_settings",
        "offer_accessibility", // macOS only (the Accessibility permission)
        // the settings window
        "settings_attach",
        "settings_sent",
        "made_save",
        "made_delete",
        "made_restore",
        "draft_save",
        "draft_delete",
        "draft_restore",
        "set_on_screen",
        "set_start_with_windows",
        "app_icon",
        "show_me",
        "accessibility_state", // macOS only
        "ask_accessibility",   // macOS only
        // both
        "store_set",
        "debug_log",
    ]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(commands)).expect("tauri-build failed");
}

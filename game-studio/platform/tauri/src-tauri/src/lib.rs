// Arcadia in a native window (Tauri 2). The whole studio is the web build; this only opens the window it lives in.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("Arcadia could not start");
}

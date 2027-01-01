// On Windows a release build has no console window behind it.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    arcadia_lib::run()
}

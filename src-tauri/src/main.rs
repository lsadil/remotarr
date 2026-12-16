// Desktop entry point (handy for testing on your PC). Android uses lib.rs.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    remotarr_lib::run()
}

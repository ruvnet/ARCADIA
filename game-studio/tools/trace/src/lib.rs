//! Arcadia's path tracer.
//!
//! It follows light the way light goes: from the sky, the sun and the lamps, from surface to surface. Arcadia uses it for two
//! things. One is the stored light of a built place (tools/flat): what the page looks up in place of working out the sky's light
//! and the bounce off every wall as it draws. The other is a film still: one view of a world, drawn slowly and rightly.
//!
//! It is written from nothing, with no dependencies, and builds two ways from the same source: for the machine in front of you
//! (`cargo build --release`: the `arcadia-bake` program) and for the page (`--target wasm32-unknown-unknown`: one .wasm file with
//! a plain C-style interface, see wasm.rs).
pub mod bake;
pub mod bvh;
pub mod math;
pub mod scene;
pub mod trace;
#[cfg(target_arch = "wasm32")]
pub mod wasm;

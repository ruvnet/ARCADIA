//! What is traced: triangles that scatter light evenly in every direction (each corner with its own colour), a sky, a sun, lamps,
//! and surfaces that shine by themselves.
use crate::bvh::{Bvh, Tri};
use crate::math::{v3, V3};

/// A triangle's flags.
pub const PASSES_SHADOWS: u8 = 1;      // light from a lamp or the sun goes through it (a lamp's own shade); everything else sees it
pub const SHINES: u8 = 2;              // it gives light (a lit window across the street) and its own colour is not asked for
pub const NOT_THERE: u8 = 4;           // it is in the list for its place in the stored light, but no ray meets it (window glass)

pub struct Sky { pub w: usize, pub h: usize, pub rgb: Vec<f32> }

impl Sky {
    /// The sky's light arriving from the direction d (a unit vector pointing away from the eye): the picture is the whole sphere,
    /// column by angle round the horizon, row by height, as tools/*/sky.py lays it out and three.js reads it.
    pub fn at(&self, d: V3) -> V3 {
        let u = d.z.atan2(d.x) * (0.5 / core::f32::consts::PI) + 0.5; let v = 0.5 - d.y.clamp(-1.0, 1.0).asin() * (1.0 / core::f32::consts::PI);
        let (fx, fy) = (u * self.w as f32 - 0.5, (v * self.h as f32 - 0.5).clamp(0.0, self.h as f32 - 1.0));
        let (x0, y0) = (fx.floor(), fy.floor()); let (tx, ty) = (fx - x0, fy - y0);
        let xa = (x0 as isize).rem_euclid(self.w as isize) as usize; let xb = (xa + 1) % self.w; let ya = y0 as usize; let yb = (ya + 1).min(self.h - 1);
        let px = |x: usize, y: usize| { let i = (y * self.w + x) * 3; v3(self.rgb[i], self.rgb[i + 1], self.rgb[i + 2]) };
        (px(xa, ya) * (1.0 - tx) + px(xb, ya) * tx) * (1.0 - ty) + (px(xa, yb) * (1.0 - tx) + px(xb, yb) * tx) * ty
    }
}

/// The sun: `toward` points at it; a surface square to it receives `power` (per colour); cos_max is the cosine of half its width.
#[derive(Clone, Copy)]
pub struct Sun { pub toward: V3, pub cos_max: f32, pub power: V3 }

/// A lamp: a small ball that sends `power` candela (per colour) every way.
#[derive(Clone, Copy)]
pub struct Lamp { pub at: V3, pub radius: f32, pub power: V3 }

pub struct Scene {
    pub bvh: Bvh,
    pub pos: Vec<[V3; 3]>, pub nrm: Vec<[V3; 3]>, pub albedo: Vec<[V3; 3]>, pub flags: Vec<u8>,
    pub sky: Option<Sky>,
}

impl Scene {
    /// pos, nrm, albedo: nine numbers a triangle (three corners of x, y, z or r, g, b); flags: one byte a triangle.
    pub fn new(pos: &[f32], nrm: &[f32], albedo: &[f32], flags: &[u8], sky: Option<Sky>) -> Scene {
        let n = flags.len(); assert!(pos.len() == n * 9 && nrm.len() == n * 9 && albedo.len() == n * 9, "nine numbers to a triangle");
        let three = |a: &[f32], i: usize| -> [V3; 3] { let b = &a[i * 9..i * 9 + 9]; [v3(b[0], b[1], b[2]), v3(b[3], b[4], b[5]), v3(b[6], b[7], b[8])] };
        let p: Vec<[V3; 3]> = (0..n).map(|i| three(pos, i)).collect();
        // (what no ray meets is left out of the tree by giving it no size)
        let tris: Vec<Tri> = p.iter().zip(flags).map(|(t, f)| if f & NOT_THERE != 0 { Tri { p0: t[0], e1: V3::ZERO, e2: V3::ZERO } } else { Tri { p0: t[0], e1: t[1] - t[0], e2: t[2] - t[0] } }).collect();
        Scene { bvh: Bvh::build(&tris, flags), pos: p, nrm: (0..n).map(|i| three(nrm, i)).collect(), albedo: (0..n).map(|i| three(albedo, i)).collect(), flags: flags.to_vec(), sky }
    }
    pub fn triangles(&self) -> usize { self.flags.len() }
}

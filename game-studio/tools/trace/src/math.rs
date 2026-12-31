//! Three numbers at a time, a random number generator, and the handful of sampling routines a path tracer lives on.
use core::ops::{Add, AddAssign, Div, Mul, Neg, Sub};

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct V3 { pub x: f32, pub y: f32, pub z: f32 }

pub const fn v3(x: f32, y: f32, z: f32) -> V3 { V3 { x, y, z } }

impl V3 {
    pub const ZERO: V3 = v3(0.0, 0.0, 0.0);
    pub const ONE: V3 = v3(1.0, 1.0, 1.0);
    pub fn splat(v: f32) -> V3 { v3(v, v, v) }
    pub fn dot(self, o: V3) -> f32 { self.x * o.x + self.y * o.y + self.z * o.z }
    pub fn cross(self, o: V3) -> V3 { v3(self.y * o.z - self.z * o.y, self.z * o.x - self.x * o.z, self.x * o.y - self.y * o.x) }
    pub fn len2(self) -> f32 { self.dot(self) }
    pub fn len(self) -> f32 { self.len2().sqrt() }
    pub fn norm(self) -> V3 { let l = self.len(); if l > 0.0 { self / l } else { self } }
    pub fn min(self, o: V3) -> V3 { v3(self.x.min(o.x), self.y.min(o.y), self.z.min(o.z)) }
    pub fn max(self, o: V3) -> V3 { v3(self.x.max(o.x), self.y.max(o.y), self.z.max(o.z)) }
    pub fn max_comp(self) -> f32 { self.x.max(self.y).max(self.z) }
    pub fn get(self, axis: usize) -> f32 { match axis { 0 => self.x, 1 => self.y, _ => self.z } }
    pub fn lum(self) -> f32 { 0.2126 * self.x + 0.7152 * self.y + 0.0722 * self.z }
    pub fn finite(self) -> bool { self.x.is_finite() && self.y.is_finite() && self.z.is_finite() }
}
impl Add for V3 { type Output = V3; fn add(self, o: V3) -> V3 { v3(self.x + o.x, self.y + o.y, self.z + o.z) } }
impl Sub for V3 { type Output = V3; fn sub(self, o: V3) -> V3 { v3(self.x - o.x, self.y - o.y, self.z - o.z) } }
impl Mul<f32> for V3 { type Output = V3; fn mul(self, s: f32) -> V3 { v3(self.x * s, self.y * s, self.z * s) } }
impl Mul<V3> for V3 { type Output = V3; fn mul(self, o: V3) -> V3 { v3(self.x * o.x, self.y * o.y, self.z * o.z) } }
impl Div<f32> for V3 { type Output = V3; fn div(self, s: f32) -> V3 { let k = 1.0 / s; v3(self.x * k, self.y * k, self.z * k) } }
impl Neg for V3 { type Output = V3; fn neg(self) -> V3 { v3(-self.x, -self.y, -self.z) } }
impl AddAssign for V3 { fn add_assign(&mut self, o: V3) { self.x += o.x; self.y += o.y; self.z += o.z; } }

/// A small, fast generator (PCG's 32-bit output on a 64-bit state): every pixel or texel seeds its own, so the work can be cut
/// into pieces and done in any order with the same result.
#[derive(Clone)]
pub struct Rng { state: u64, inc: u64 }

impl Rng {
    pub fn new(seed: u64, stream: u64) -> Rng {
        let mut r = Rng { state: 0, inc: (stream << 1) | 1 };
        r.next_u32(); r.state = r.state.wrapping_add(seed); r.next_u32(); r
    }
    pub fn next_u32(&mut self) -> u32 {
        let old = self.state;
        self.state = old.wrapping_mul(6364136223846793005).wrapping_add(self.inc);
        let xorshifted = (((old >> 18) ^ old) >> 27) as u32; let rot = (old >> 59) as u32;
        xorshifted.rotate_right(rot)
    }
    /// In [0, 1).
    pub fn f32(&mut self) -> f32 { (self.next_u32() >> 8) as f32 * (1.0 / 16777216.0) }
}

/// Two directions square to n and to each other (Duff and others' way, which has no special cases).
pub fn basis(n: V3) -> (V3, V3) {
    let s = if n.z >= 0.0 { 1.0 } else { -1.0 }; let a = -1.0 / (s + n.z); let b = n.x * n.y * a;
    (v3(1.0 + s * n.x * n.x * a, s * b, -s * n.x), v3(b, s + n.y * n.y * a, -n.y))
}

/// A direction about n, more often near it: as likely as the cosine of the angle between them (which is how a matte surface
/// gathers light, so each such sample counts the same).
pub fn cosine_about(n: V3, u1: f32, u2: f32) -> V3 {
    let r = u1.sqrt(); let phi = core::f32::consts::TAU * u2; let (t, b) = basis(n);
    (t * (r * phi.cos()) + b * (r * phi.sin()) + n * (1.0 - u1).max(0.0).sqrt()).norm()
}

/// A direction within a cone about `axis`, evenly over the cap of the sphere it cuts (cos_max: the cosine of the cone's half angle).
pub fn within_cone(axis: V3, cos_max: f32, u1: f32, u2: f32) -> V3 {
    let cos_t = 1.0 - u1 * (1.0 - cos_max); let sin_t = (1.0 - cos_t * cos_t).max(0.0).sqrt(); let phi = core::f32::consts::TAU * u2; let (t, b) = basis(axis);
    (t * (sin_t * phi.cos()) + b * (sin_t * phi.sin()) + axis * cos_t).norm()
}

/// A point on the unit sphere, evenly.
pub fn on_sphere(u1: f32, u2: f32) -> V3 {
    let z = 1.0 - 2.0 * u1; let r = (1.0 - z * z).max(0.0).sqrt(); let phi = core::f32::consts::TAU * u2; v3(r * phi.cos(), z, r * phi.sin())
}

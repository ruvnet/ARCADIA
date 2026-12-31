//! Following light: from a point, out along a ray, from surface to surface, until it leaves for the sky or is spent.
//!
//! Three kinds of light are followed along the same path and kept apart, because the page mixes them itself, each at its own
//! strength and colour: what comes from the sky and from surfaces that shine; what comes from the sun; what comes from the lamps.
use crate::math::{cosine_about, on_sphere, within_cone, Rng, V3};
use crate::scene::{Lamp, Scene, Sun, PASSES_SHADOWS, SHINES};

pub struct Lights<'a> { pub sky: f32, pub shine: V3, pub sun: Option<Sun>, pub lamps: &'a [Lamp] }

#[derive(Clone, Copy, Default)]
pub struct Light3 { pub sky: V3, pub sun: V3, pub lamps: V3 }

impl Light3 {
    pub fn add(&mut self, o: Light3) { self.sky += o.sky; self.sun += o.sun; self.lamps += o.lamps; }
    pub fn scaled(self, k: f32) -> Light3 { Light3 { sky: self.sky * k, sun: self.sun * k, lamps: self.lamps * k } }
}

const CEILING: f32 = 6.0;        // the most one surface on a path may add of the lamps' light, per candela
const NUDGE: f32 = 2.0e-4;       // how far off a surface a ray starts, in metres: nearer, and it meets the surface it left

/// What a point on a surface is and which way it faces, as the ray that found it sees it.
pub struct Surface { pub at: V3, pub flat: V3, pub round: V3, pub colour: V3 }

pub fn surface(scene: &Scene, tri: u32, u: f32, v: f32, from: V3) -> Surface {
    let i = tri as usize; let (p, n, a) = (&scene.pos[i], &scene.nrm[i], &scene.albedo[i]); let w = 1.0 - u - v;
    let at = p[0] * w + p[1] * u + p[2] * v; let mut flat = (p[1] - p[0]).cross(p[2] - p[0]).norm(); let mut round = (n[0] * w + n[1] * u + n[2] * v).norm();
    if round.len2() < 0.5 { round = flat; }
    if flat.dot(from) > 0.0 { flat = -flat; }                      // a surface has two sides: it faces whoever looks at it
    if round.dot(flat) < 0.0 { round = -round; }
    Surface { at, flat, round, colour: a[0] * w + a[1] * u + a[2] * v }
}

/// The sun's and the lamps' light falling straight on a point, as what a white matte surface there would send back (the light
/// received, over pi). Lamp shades let it through.
pub fn falling(scene: &Scene, lights: &Lights, s: &Surface, rng: &mut Rng) -> (V3, V3) {
    let o = s.at + s.flat * NUDGE; let (mut sun, mut lamps) = (V3::ZERO, V3::ZERO);
    if let Some(k) = &lights.sun {
        let d = within_cone(k.toward, k.cos_max, rng.f32(), rng.f32()); let c = s.round.dot(d);
        if c > 0.0 && s.flat.dot(d) > 0.0 && !scene.bvh.blocked(o, d, NUDGE, f32::INFINITY, PASSES_SHADOWS) { sun = k.power * (c * core::f32::consts::FRAC_1_PI); }
    }
    for l in lights.lamps {
        let q = l.at + on_sphere(rng.f32(), rng.f32()) * l.radius; let v = q - o; let d2 = v.len2(); let dist = d2.sqrt(); let d = v / dist; let c = s.round.dot(d);
        if c > 0.0 && s.flat.dot(d) > 0.0 && !scene.bvh.blocked(o, d, NUDGE, dist - 1.0e-3, PASSES_SHADOWS) { lamps += l.power * (c * core::f32::consts::FRAC_1_PI / (l.at - o).len2().max(l.radius * l.radius).max(1.0e-4)); }
    }
    (sun, lamps)
}

/// The light arriving along a ray (from `o`, looking along `d`), each kind apart. `bounces`: how many surfaces it may be followed
/// off after the first it meets. The sun's and the lamps' light on every surface met is counted, the first included: that is
/// what an eye there sees.
pub fn arriving(scene: &Scene, lights: &Lights, mut o: V3, mut d: V3, bounces: u32, rng: &mut Rng) -> Light3 {
    let mut carried = V3::ONE; let mut out = Light3::default();
    for step in 0..=bounces {
        let Some(h) = scene.bvh.closest(o, d, NUDGE, f32::INFINITY, 0) else { if let Some(sky) = &scene.sky { if lights.sky > 0.0 { out.sky += carried * sky.at(d) * lights.sky; } } break; };
        if scene.flags[h.tri as usize] & SHINES != 0 { out.sky += carried * lights.shine; break; }
        let s = surface(scene, h.tri, h.u, h.v, d); carried = carried * s.colour;
        // (a path that happens on the inside of a lamp's shade, a hand's breadth from the bulb, would count for hundreds of others and
        //  show as a speck: what any one surface adds is held to a ceiling, as film renderers do)
        let (sun, lamps) = falling(scene, lights, &s, rng); out.sun += carried * sun; out.lamps += (carried * lamps).min(V3::splat(CEILING));
        if step == bounces { break; }
        if step >= 2 {                                             // after a few surfaces, most paths are let go and the rest count for more
            let keep = carried.max_comp().clamp(0.05, 0.95); if rng.f32() > keep { break; } carried = carried / keep;
        }
        d = cosine_about(s.round, rng.f32(), rng.f32()); if d.dot(s.flat) <= 0.0 { break; }
        o = s.at + s.flat * NUDGE;
    }
    out
}

/// What a white matte patch at `at`, facing `facing`, would send back of the light that reaches it off other things or from the
/// sky: one sample, towards the direction that (u1, u2) pick about `facing`. The sun's and the lamps' own light straight onto
/// the patch is not in it (the page draws that as it goes, with its shadows); their light off everything else is.
pub fn gathered(scene: &Scene, lights: &Lights, at: V3, flat: V3, facing: V3, bounces: u32, u1: f32, u2: f32, rng: &mut Rng) -> Light3 {
    let d = cosine_about(facing, u1, u2); if d.dot(flat) <= 0.0 { return Light3::default(); }
    arriving(scene, lights, at + flat * NUDGE, d, bounces, rng)
}

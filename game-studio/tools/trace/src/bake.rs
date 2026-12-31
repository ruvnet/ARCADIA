//! Stored light: for every texel of a place's second UV set, the light that reaches the surface there off everything else and
//! from the sky, worked out once so that the page need only look it up. And the same in mid-air, at probes, for what moves.
use crate::math::{v3, Rng, V3};
use crate::scene::Scene;
use crate::trace::{gathered, Light3, Lights};

/// Which triangle a texel belongs to and where on it the texel's middle lies (u towards the second corner, v towards the third).
#[derive(Clone, Copy)]
pub struct Texel { pub tri: u32, pub u: f32, pub v: f32 }

pub const NONE: u32 = u32::MAX;
pub const SHARED: u32 = u32::MAX - 1;      // a texel that many triangles keep their light in together (see `cover`)

/// Texels that whole pieces share: for each, the triangles that look their light up there.
pub type Shared = std::collections::BTreeMap<usize, Vec<u32>>;

fn nearest_on_segment(p: (f32, f32), a: (f32, f32), b: (f32, f32)) -> (f32, f32) {
    let (dx, dy) = (b.0 - a.0, b.1 - a.1); let l2 = dx * dx + dy * dy; let t = if l2 > 0.0 { (((p.0 - a.0) * dx + (p.1 - a.1) * dy) / l2).clamp(0.0, 1.0) } else { 0.0 };
    (a.0 + dx * t, a.1 + dy * t)
}

/// Lay every triangle's second UVs (six numbers a triangle, each 0..1, v from the top) over a picture w by h. A texel whose
/// middle lies in a triangle is that triangle's; one whose middle lies just outside (within `reach` texels) is given to the
/// nearest, so that the edge of every chart is lit as far as the page's smoothing between texels will look.
///
/// A triangle whose three corners look up the very same point has no area to lay out: it is one of many that share a block of
/// texels (a small piece is given one block for each way its faces look, not a chart: tools/flat/unwrap.py). The point is the
/// corner four texels meet at; those four are listed as shared, with every triangle that keeps its light there.
pub fn cover(uv1: &[f32], w: usize, h: usize, reach: f32, leave_out: &dyn Fn(usize) -> bool) -> (Vec<Texel>, Shared) {
    let mut owner = vec![Texel { tri: NONE, u: 0.0, v: 0.0 }; w * h]; let mut how_far = vec![f32::INFINITY; w * h]; let mut shared = Shared::new();
    for (i, t) in uv1.chunks_exact(6).enumerate() {
        if leave_out(i) { continue; }
        let a = (t[0] * w as f32, t[1] * h as f32); let b = (t[2] * w as f32, t[3] * h as f32); let c = (t[4] * w as f32, t[5] * h as f32);
        let area = (b.0 - a.0) * (c.1 - a.1) - (c.0 - a.0) * (b.1 - a.1);
        if area.abs() < 1.0e-9 {
            let same = (a.0 - b.0).abs() + (a.1 - b.1).abs() + (a.0 - c.0).abs() + (a.1 - c.1).abs() < 1.0e-3;
            if same { let (cx, cy) = (a.0.round() as isize, a.1.round() as isize);
                for (dx, dy) in [(-1isize, -1isize), (0, -1), (-1, 0), (0, 0)] { let (x, y) = (cx + dx, cy + dy); if x >= 0 && y >= 0 && (x as usize) < w && (y as usize) < h { let k = y as usize * w + x as usize; shared.entry(k).or_default().push(i as u32); owner[k] = Texel { tri: SHARED, u: 0.0, v: 0.0 }; how_far[k] = -1.0; } } }
            continue;
        }
        let x0 = (a.0.min(b.0).min(c.0) - reach - 0.5).floor().max(0.0) as usize; let x1 = ((a.0.max(b.0).max(c.0) + reach + 0.5).ceil() as usize).min(w);
        let y0 = (a.1.min(b.1).min(c.1) - reach - 0.5).floor().max(0.0) as usize; let y1 = ((a.1.max(b.1).max(c.1) + reach + 0.5).ceil() as usize).min(h);
        let at = |p: (f32, f32)| -> (f32, f32) { (((p.0 - a.0) * (c.1 - a.1) - (c.0 - a.0) * (p.1 - a.1)) / area, ((b.0 - a.0) * (p.1 - a.1) - (p.0 - a.0) * (b.1 - a.1)) / area) };
        for y in y0..y1 { for x in x0..x1 {
            let p = (x as f32 + 0.5, y as f32 + 0.5); let (u, v) = at(p); let k = y * w + x;
            if u >= 0.0 && v >= 0.0 && u + v <= 1.0 { if how_far[k] > 0.0 { how_far[k] = 0.0; owner[k] = Texel { tri: i as u32, u, v }; } continue; }
            let mut best = (f32::INFINITY, p);
            for (s, e) in [(a, b), (b, c), (c, a)] { let q = nearest_on_segment(p, s, e); let d = ((q.0 - p.0).powi(2) + (q.1 - p.1).powi(2)).sqrt(); if d < best.0 { best = (d, q); } }
            if best.0 <= reach && best.0 < how_far[k] { let (u, v) = at(best.1); how_far[k] = best.0; owner[k] = Texel { tri: i as u32, u: u.clamp(0.0, 1.0), v: v.clamp(0.0, 1.0 - u.clamp(0.0, 1.0)) }; }
        } }
    }
    (owner, shared)
}

/// The light of a texel that a whole piece shares: `samples` rays from points spread evenly over the triangles that keep their
/// light there (a bigger triangle gets more of them).
pub fn shared_texel(scene: &Scene, lights: &Lights, tris: &[u32], k: usize, samples: u32, bounces: u32, seed: u64) -> Light3 {
    let mut upto = Vec::with_capacity(tris.len()); let mut total = 0.0f32;
    for &t in tris { let p = &scene.pos[t as usize]; total += 0.5 * (p[1] - p[0]).cross(p[2] - p[0]).len(); upto.push(total); }
    if total <= 0.0 { return Light3::default(); }
    let mut rng = Rng::new(seed ^ (k as u64).wrapping_mul(0x9E3779B97F4A7C15), k as u64); let side = (samples as f32).sqrt().floor().max(1.0) as u32; let mut sum = Light3::default();
    for s in 0..samples {
        let pick = rng.f32() * total; let i = tris[upto.partition_point(|&a| a < pick).min(tris.len() - 1)] as usize; let (p, n) = (&scene.pos[i], &scene.nrm[i]);
        let (r1, r2) = (rng.f32().sqrt(), rng.f32()); let (u, v) = (r1 * (1.0 - r2), r1 * r2); let wgt = 1.0 - u - v;       // a point anywhere on the triangle, as likely here as there
        let at = p[0] * wgt + p[1] * u + p[2] * v; let mut flat = (p[1] - p[0]).cross(p[2] - p[0]).norm(); let mid = (n[0] + n[1] + n[2]).norm(); if mid.dot(flat) < 0.0 { flat = -flat; }
        let mut round = (n[0] * wgt + n[1] * u + n[2] * v).norm(); if round.len2() < 0.5 || round.dot(flat) <= 0.0 { round = flat; }
        let (u1, u2) = if s < side * side { (((s % side) as f32 + rng.f32()) / side as f32, ((s / side) as f32 + rng.f32()) / side as f32) } else { (rng.f32(), rng.f32()) };
        let g = gathered(scene, lights, at, flat, round, bounces, u1, u2, &mut rng); if g.sky.finite() && g.sun.finite() && g.lamps.finite() { sum.add(g); }
    }
    sum.scaled(1.0 / samples as f32)
}

/// One texel's light: `samples` rays, spread evenly over the half of the sky the surface can see and over the texel's own area.
pub fn texel(scene: &Scene, lights: &Lights, uv1: &[f32], w: usize, h: usize, k: usize, t: Texel, samples: u32, bounces: u32, seed: u64) -> Light3 {
    let i = t.tri as usize; let (p, n) = (&scene.pos[i], &scene.nrm[i]); let q = &uv1[i * 6..i * 6 + 6];
    let a = (q[0] * w as f32, q[1] * h as f32); let b = (q[2] * w as f32, q[3] * h as f32); let c = (q[4] * w as f32, q[5] * h as f32);
    let area = (b.0 - a.0) * (c.1 - a.1) - (c.0 - a.0) * (b.1 - a.1);
    let mut rng = Rng::new(seed ^ (k as u64).wrapping_mul(0x9E3779B97F4A7C15), k as u64); let side = (samples as f32).sqrt().floor().max(1.0) as u32; let mut sum = Light3::default();
    let mut flat = (p[1] - p[0]).cross(p[2] - p[0]).norm(); let mid = (n[0] + n[1] + n[2]).norm(); if mid.dot(flat) < 0.0 { flat = -flat; }      // its front is the side its corners' normals stand on
    for s in 0..samples {
        // where in the texel: its middle, moved by up to half a texel each way, kept on the triangle
        let (jx, jy) = (rng.f32() - 0.5, rng.f32() - 0.5);
        let (du, dv) = ((jx * (c.1 - a.1) - (c.0 - a.0) * jy) / area, ((b.0 - a.0) * jy - jx * (b.1 - a.1)) / area);
        let (mut u, mut v) = ((t.u + du).max(0.0), (t.v + dv).max(0.0)); if u + v > 1.0 { let k2 = 1.0 / (u + v); u *= k2; v *= k2; }
        let wgt = 1.0 - u - v; let at = p[0] * wgt + p[1] * u + p[2] * v; let mut round = (n[0] * wgt + n[1] * u + n[2] * v).norm(); if round.len2() < 0.5 || round.dot(flat) <= 0.0 { round = flat; }
        // which way: the first side*side samples take one cell each of a grid over the half sphere; any left over fall anywhere
        let (u1, u2) = if s < side * side { (((s % side) as f32 + rng.f32()) / side as f32, ((s / side) as f32 + rng.f32()) / side as f32) } else { (rng.f32(), rng.f32()) };
        let g = gathered(scene, lights, at, flat, round, bounces, u1, u2, &mut rng);
        if g.sky.finite() && g.sun.finite() && g.lamps.finite() { sum.add(g); }
    }
    sum.scaled(1.0 / samples as f32)
}

/// The light in mid-air at a point, as six patches facing +x, -x, +y, -y, +z, -z would gather it.
pub fn probe(scene: &Scene, lights: &Lights, at: V3, samples: u32, bounces: u32, seed: u64) -> [Light3; 6] {
    let faces = [v3(1.0, 0.0, 0.0), v3(-1.0, 0.0, 0.0), v3(0.0, 1.0, 0.0), v3(0.0, -1.0, 0.0), v3(0.0, 0.0, 1.0), v3(0.0, 0.0, -1.0)]; let mut out = [Light3::default(); 6];
    let side = (samples as f32).sqrt().floor().max(1.0) as u32;
    for (f, n) in faces.iter().enumerate() {
        let mut rng = Rng::new(seed.wrapping_add(f as u64 * 7919), f as u64 + 1); let mut sum = Light3::default();
        for s in 0..samples {
            let (u1, u2) = if s < side * side { (((s % side) as f32 + rng.f32()) / side as f32, ((s / side) as f32 + rng.f32()) / side as f32) } else { (rng.f32(), rng.f32()) };
            let g = gathered(scene, lights, at + *n * 0.01, *n, *n, bounces, u1, u2, &mut rng); if g.sky.finite() && g.sun.finite() && g.lamps.finite() { sum.add(g); }
        }
        out[f] = sum.scaled(1.0 / samples as f32);
    }
    out
}

/// What a level white patch under the whole sky, with nothing in the way, sends back of it: the measure of "open" that the page
/// compares a texel's sky light with, to know how much of the sky that texel can see.
pub fn open_sky(scene: &Scene, strength: f32) -> f32 {
    let Some(sky) = &scene.sky else { return 0.0 }; let mut rng = Rng::new(17, 3); let n = 65536; let up = v3(0.0, 1.0, 0.0); let mut sum = 0.0f64;
    for _ in 0..n { sum += sky.at(crate::math::cosine_about(up, rng.f32(), rng.f32())).lum() as f64; }
    (sum / n as f64) as f32 * strength
}

/// Carry the light of covered texels out into the empty ones beside them, `passes` texels deep (each empty texel takes the
/// mean of its covered neighbours), so that looking up between a chart's last texel and the gap beside it finds light, not black.
pub fn spread(values: &mut [f32], channels: usize, covered: &mut [u8], w: usize, h: usize, passes: usize) {
    for _ in 0..passes {
        let before = covered.to_vec(); let mut add: Vec<(usize, [f32; 4])> = Vec::new();
        for y in 0..h { for x in 0..w {
            let k = y * w + x; if before[k] != 0 { continue; }
            let mut sum = [0.0f32; 4]; let mut n = 0.0f32;
            for (dx, dy) in [(-1i32, 0i32), (1, 0), (0, -1), (0, 1), (-1, -1), (1, -1), (-1, 1), (1, 1)] {
                let (xx, yy) = (x as i32 + dx, y as i32 + dy); if xx < 0 || yy < 0 || xx >= w as i32 || yy >= h as i32 { continue; }
                let j = yy as usize * w + xx as usize; if before[j] == 0 { continue; }
                for c in 0..channels { sum[c] += values[j * channels + c]; } n += 1.0;
            }
            if n > 0.0 { for c in 0..channels { sum[c] /= n; } add.push((k, sum)); }
        } }
        if add.is_empty() { break; }
        for (k, v) in add { for c in 0..channels { values[k * channels + c] = v[c]; } covered[k] = 2; }
    }
}

//! Finding what a ray hits: the triangles are sorted into a tree of boxes (split where the surface-area cost is least, judged
//! over sixteen bins), and a ray visits only the boxes it passes through, nearer one first.
use crate::math::{v3, V3};

/// A triangle as the ray test wants it: one corner and the two edges from it.
#[derive(Clone, Copy)]
pub struct Tri { pub p0: V3, pub e1: V3, pub e2: V3 }

#[derive(Clone, Copy)]
struct Node { lo: V3, hi: V3, left: u32, count: u32 }      // count > 0: a leaf holding `count` triangles from `left`; else its two children are at left and left + 1

pub struct Hit { pub t: f32, pub tri: u32, pub u: f32, pub v: f32 }

pub struct Bvh { nodes: Vec<Node>, tris: Vec<Tri>, flags: Vec<u8>, pub order: Vec<u32> }

const BINS: usize = 16;

fn area(lo: V3, hi: V3) -> f32 { let d = hi - lo; 2.0 * (d.x * d.y + d.y * d.z + d.z * d.x) }

impl Bvh {
    /// tris: every triangle; flags: one byte each, kept for the caller's masks. The tree keeps its own copy, in its own order;
    /// `order` says which of the caller's triangles each one is.
    pub fn build(tris: &[Tri], flags: &[u8]) -> Bvh {
        let n = tris.len(); let mut order: Vec<u32> = (0..n as u32).collect();
        let lo: Vec<V3> = tris.iter().map(|t| t.p0.min(t.p0 + t.e1).min(t.p0 + t.e2)).collect();
        let hi: Vec<V3> = tris.iter().map(|t| t.p0.max(t.p0 + t.e1).max(t.p0 + t.e2)).collect();
        let mid: Vec<V3> = lo.iter().zip(&hi).map(|(a, b)| (*a + *b) * 0.5).collect();
        let mut nodes: Vec<Node> = Vec::with_capacity(n.max(1) * 2);
        nodes.push(Node { lo: V3::ZERO, hi: V3::ZERO, left: 0, count: n as u32 });
        let mut stack = vec![0usize];
        while let Some(at) = stack.pop() {
            let (first, count) = (nodes[at].left as usize, nodes[at].count as usize);
            let (mut blo, mut bhi) = (V3::splat(f32::INFINITY), V3::splat(f32::NEG_INFINITY)); let (mut clo, mut chi) = (blo, bhi);
            for &i in &order[first..first + count] { let i = i as usize; blo = blo.min(lo[i]); bhi = bhi.max(hi[i]); clo = clo.min(mid[i]); chi = chi.max(mid[i]); }
            nodes[at].lo = blo; nodes[at].hi = bhi;
            if count <= 4 { continue; }
            // the best split over three axes and fifteen planes
            let mut best = (f32::INFINITY, 0usize, 0usize);
            for axis in 0..3 {
                let (a, b) = (clo.get(axis), chi.get(axis)); if b - a < 1e-9 { continue; }
                let k = BINS as f32 / (b - a);
                let mut cnt = [0u32; BINS]; let mut bl = [V3::splat(f32::INFINITY); BINS]; let mut bh = [V3::splat(f32::NEG_INFINITY); BINS];
                for &i in &order[first..first + count] { let i = i as usize; let s = (((mid[i].get(axis) - a) * k) as usize).min(BINS - 1); cnt[s] += 1; bl[s] = bl[s].min(lo[i]); bh[s] = bh[s].max(hi[i]); }
                let mut right = [0.0f32; BINS]; let (mut rl, mut rh, mut rc) = (V3::splat(f32::INFINITY), V3::splat(f32::NEG_INFINITY), 0u32);
                for s in (1..BINS).rev() { rl = rl.min(bl[s]); rh = rh.max(bh[s]); rc += cnt[s]; right[s] = if rc > 0 { area(rl, rh) * rc as f32 } else { f32::INFINITY }; }
                let (mut ll, mut lh, mut lc) = (V3::splat(f32::INFINITY), V3::splat(f32::NEG_INFINITY), 0u32);
                for s in 0..BINS - 1 {
                    ll = ll.min(bl[s]); lh = lh.max(bh[s]); lc += cnt[s]; if lc == 0 || right[s + 1].is_infinite() { continue; }
                    let cost = area(ll, lh) * lc as f32 + right[s + 1]; if cost < best.0 { best = (cost, axis, s); }
                }
            }
            if best.0 >= area(blo, bhi) * count as f32 && count <= 12 { continue; }      // no split is worth its cost: a leaf
            let mut i = first; let mut j = first + count;
            if best.0.is_finite() {
                let (axis, s) = (best.1, best.2); let (a, b) = (clo.get(axis), chi.get(axis)); let k = BINS as f32 / (b - a);
                while i < j { let t = order[i] as usize; if (((mid[t].get(axis) - a) * k) as usize).min(BINS - 1) <= s { i += 1; } else { j -= 1; order.swap(i, j); } }
            }
            if i == first || i == first + count { i = first + count / 2; }      // every centre in one bin: cut the list in half
            let left = nodes.len() as u32;
            nodes.push(Node { lo: V3::ZERO, hi: V3::ZERO, left: first as u32, count: (i - first) as u32 });
            nodes.push(Node { lo: V3::ZERO, hi: V3::ZERO, left: i as u32, count: (first + count - i) as u32 });
            nodes[at].left = left; nodes[at].count = 0; stack.push(left as usize); stack.push(left as usize + 1);
        }
        Bvh { nodes, tris: order.iter().map(|&i| tris[i as usize]).collect(), flags: order.iter().map(|&i| flags[i as usize]).collect(), order }
    }

    #[inline]
    fn slab(n: &Node, o: V3, inv: V3, tmax: f32) -> f32 {
        let (t1, t2) = ((n.lo.x - o.x) * inv.x, (n.hi.x - o.x) * inv.x); let (mut tn, mut tf) = (t1.min(t2), t1.max(t2));
        let (t1, t2) = ((n.lo.y - o.y) * inv.y, (n.hi.y - o.y) * inv.y); tn = tn.max(t1.min(t2)); tf = tf.min(t1.max(t2));
        let (t1, t2) = ((n.lo.z - o.z) * inv.z, (n.hi.z - o.z) * inv.z); tn = tn.max(t1.min(t2)); tf = tf.min(t1.max(t2));
        if tf >= tn.max(0.0) && tn < tmax { tn } else { f32::INFINITY }
    }

    #[inline]
    fn hit_tri(t: &Tri, o: V3, d: V3) -> Option<(f32, f32, f32)> {
        let p = d.cross(t.e2); let det = t.e1.dot(p); if det.abs() < 1e-12 { return None; }
        let inv = 1.0 / det; let s = o - t.p0; let u = s.dot(p) * inv; if !(0.0..=1.0).contains(&u) { return None; }
        let q = s.cross(t.e1); let v = d.dot(q) * inv; if v < 0.0 || u + v > 1.0 { return None; }
        Some((t.e2.dot(q) * inv, u, v))
    }

    /// The nearest thing along the ray between tmin and tmax, passing through triangles whose flags share a bit with `skip`.
    /// The triangle's number is the caller's own.
    pub fn closest(&self, o: V3, d: V3, tmin: f32, tmax: f32, skip: u8) -> Option<Hit> {
        let inv = v3(1.0 / d.x, 1.0 / d.y, 1.0 / d.z); let mut best = Hit { t: tmax, tri: u32::MAX, u: 0.0, v: 0.0 };
        let mut stack = [0u32; 128]; let mut sp = 1usize;
        while sp > 0 {
            sp -= 1; let n = &self.nodes[stack[sp] as usize];
            if n.count > 0 {
                for i in n.left..n.left + n.count {
                    if self.flags[i as usize] & skip != 0 { continue; }
                    if let Some((t, u, v)) = Self::hit_tri(&self.tris[i as usize], o, d) { if t > tmin && t < best.t { best = Hit { t, tri: i, u, v }; } }
                }
            } else {
                let (a, b) = (n.left, n.left + 1); let ta = Self::slab(&self.nodes[a as usize], o, inv, best.t); let tb = Self::slab(&self.nodes[b as usize], o, inv, best.t);
                let (near, far, tn, tf) = if ta <= tb { (a, b, ta, tb) } else { (b, a, tb, ta) };
                if tf.is_finite() && sp < 127 { stack[sp] = far; sp += 1; }
                if tn.is_finite() && sp < 127 { stack[sp] = near; sp += 1; }
            }
        }
        if best.tri == u32::MAX { None } else { best.tri = self.order[best.tri as usize]; Some(best) }
    }

    /// Whether anything stands in the ray's way between tmin and tmax.
    pub fn blocked(&self, o: V3, d: V3, tmin: f32, tmax: f32, skip: u8) -> bool {
        let inv = v3(1.0 / d.x, 1.0 / d.y, 1.0 / d.z); let mut stack = [0u32; 128]; let mut sp = 1usize;
        while sp > 0 {
            sp -= 1; let n = &self.nodes[stack[sp] as usize];
            if n.count > 0 {
                for i in n.left..n.left + n.count {
                    if self.flags[i as usize] & skip != 0 { continue; }
                    if let Some((t, _, _)) = Self::hit_tri(&self.tris[i as usize], o, d) { if t > tmin && t < tmax { return true; } }
                }
            } else {
                let (a, b) = (n.left, n.left + 1);
                if Self::slab(&self.nodes[a as usize], o, inv, tmax).is_finite() && sp < 127 { stack[sp] = a; sp += 1; }
                if Self::slab(&self.nodes[b as usize], o, inv, tmax).is_finite() && sp < 127 { stack[sp] = b; sp += 1; }
            }
        }
        false
    }

    pub fn nodes(&self) -> usize { self.nodes.len() }
}

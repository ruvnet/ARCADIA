//! The twin of `engine/render/hide.js`, for WebAssembly with SIMD: the same sums in the same order (corners, edges and planes in
//! 64 bits, the filling in 32), so that the two give the same picture and the same answers to the last bit. What it is for and why
//! it errs one way only is written there. Built by `node tools/hide/build.mjs` into `vendor/hide/hide.js`.
//!
//! The page writes into three buffers of ours and calls: `cam` (16 numbers) then `look`; `boxes` (12 numbers each) then `put(n)`;
//! `asks` (6 numbers each) then `ask(n)`, whose answers are bytes in `out`.
#![no_std]
use core::arch::wasm32::*;
use core::ptr::addr_of_mut;

#[panic_handler]
fn stop(_: &core::panic::PanicInfo) -> ! { unreachable() }

const PIXELS: usize = 65536;
const TILES: usize = 2048;
const ROOM: usize = 4096;
const TILE: usize = 8;
const EPS: f64 = 2e-5;
const TINY: f64 = 1e-7;

struct State {
    w: usize, h: usize, tw: usize, th: usize, settled: bool,
    cam: [f64; 16], fw: [f64; 3], ax: [f64; 3], ay: [f64; 3], cx: f64, cy: f64,
}
static mut S: State = State { w: 0, h: 0, tw: 0, th: 0, settled: true, cam: [0.0; 16], fw: [0.0; 3], ax: [0.0; 3], ay: [0.0; 3], cx: 0.0, cy: 0.0 };
static mut DEPTH: [f32; PIXELS] = [0.0; PIXELS];
static mut LEAST: [f32; TILES] = [0.0; TILES];
static mut BOXES: [f64; ROOM * 12] = [0.0; ROOM * 12];
static mut ASKS: [f64; ROOM * 6] = [0.0; ROOM * 6];
static mut OUT: [u8; ROOM] = [0; ROOM];

#[inline(always)] fn sqrt(x: f64) -> f64 { f64x2_extract_lane::<0>(f64x2_sqrt(f64x2_splat(x))) }
#[inline(always)] fn ceil(x: f64) -> f64 { f64x2_extract_lane::<0>(f64x2_ceil(f64x2_splat(x))) }
#[inline(always)] fn floor(x: f64) -> f64 { f64x2_extract_lane::<0>(f64x2_floor(f64x2_splat(x))) }
#[inline(always)] fn abs(x: f64) -> f64 { if x < 0.0 { -x } else { x } }
#[inline(always)] fn low(x: f64) -> f64 { if x < 0.0 { x } else { 0.0 } }

#[no_mangle] pub extern "C" fn cam_at() -> *mut f64 { unsafe { addr_of_mut!(S.cam) as *mut f64 } }
#[no_mangle] pub extern "C" fn box_at() -> *mut f64 { addr_of_mut!(BOXES) as *mut f64 }
#[no_mangle] pub extern "C" fn ask_at() -> *mut f64 { addr_of_mut!(ASKS) as *mut f64 }
#[no_mangle] pub extern "C" fn out_at() -> *mut u8 { addr_of_mut!(OUT) as *mut u8 }
#[no_mangle] pub extern "C" fn depth_at() -> *mut f32 { addr_of_mut!(DEPTH) as *mut f32 }

#[no_mangle]
pub extern "C" fn begin(w: usize, h: usize, room: usize) -> u32 {
    let (tw, th) = ((w + TILE - 1) / TILE, (h + TILE - 1) / TILE);
    if w == 0 || h == 0 || w * h > PIXELS || tw * th > TILES || room > ROOM { return 0; }
    unsafe { let s = &mut *addr_of_mut!(S); s.w = w; s.h = h; s.tw = tw; s.th = th; } 1
}

#[no_mangle]
pub extern "C" fn look() {
    unsafe {
        let s = &mut *addr_of_mut!(S); let c = &s.cam; let d = addr_of_mut!(DEPTH) as *mut f32; let l = addr_of_mut!(LEAST) as *mut f32;
        core::ptr::write_bytes(d, 0, s.w * s.h); core::ptr::write_bytes(l, 0, s.tw * s.th); s.settled = true;
        let xx = c[6] * c[6] + c[7] * c[7] + c[8] * c[8]; let yy = c[9] * c[9] + c[10] * c[10] + c[11] * c[11];
        let mut k = 0; while k < 3 { s.ax[k] = c[6 + k] / xx; s.ay[k] = c[9 + k] / yy; k += 1; }
        s.cx = -(c[3] * s.ax[0] + c[4] * s.ax[1] + c[5] * s.ax[2]); s.cy = -(c[3] * s.ay[0] + c[4] * s.ay[1] + c[5] * s.ay[2]);
        k = 0; while k < 3 { s.fw[k] = c[3 + k] + c[6 + k] * s.cx + c[9 + k] * s.cy; k += 1; }
    }
}

// one solid box: its outline as lines, its seen sides as planes, and the rows between filled with the farthest the nearest side is
unsafe fn solid(s: &State, q: *const f64) -> bool {
    let cam = &s.cam; let g = |k: usize| *q.add(k);
    let (mx, my, mz) = (g(0) - cam[0], g(1) - cam[1], g(2) - cam[2]);
    let mut front: u32 = 0; let mut gap = 0.0; let mut planes = 0usize; let (mut pa, mut pb, mut pc) = ([0.0f64; 3], [0.0f64; 3], [0.0f64; 3]);
    let mut k = 0;
    while k < 3 {
        let (x, y, z) = (g(3 + k * 3), g(4 + k * 3), g(5 + k * 3)); let l2 = x * x + y * y + z * z; let l = sqrt(l2); let at = -(mx * x + my * y + mz * z) / l2; if !(l > 1e-6) { return false; }
        let sg = if at > 1.0 { 1.0 } else if at < -1.0 { -1.0 } else { 0.0 };
        if sg != 0.0 {
            let d = (abs(at) - 1.0) * l; gap += d * d; front |= if sg > 0.0 { 2 << (k * 2) } else { 1 << (k * 2) };
            let (nx, ny, nz) = (-sg * x / (l * d), -sg * y / (l * d), -sg * z / (l * d));
            let a = nx * cam[6] + ny * cam[7] + nz * cam[8]; let b = nx * cam[9] + ny * cam[10] + nz * cam[11];
            *pa.get_unchecked_mut(planes) = a; *pb.get_unchecked_mut(planes) = b; *pc.get_unchecked_mut(planes) = nx * cam[3] + ny * cam[4] + nz * cam[5] + low(a) + low(b); planes += 1;
        }
        k += 1;
    }
    if planes == 0 || sqrt(gap) * cam[13] <= cam[12] * 1.01 { return false; }
    let mut edges = 0usize; let (mut ea, mut eb, mut ec) = ([0.0f64; 12], [0.0f64; 12], [0.0f64; 12]);
    k = 0;
    while k < 3 {
        let (i, j) = ((k + 1) % 3, (k + 2) % 3); let (kx, ky, kz) = (g(3 + k * 3), g(4 + k * 3), g(5 + k * 3));
        let mut n = 0u32;
        while n < 4 {
            let si = if n & 1 != 0 { 1.0 } else { -1.0 }; let sj = if n & 2 != 0 { 1.0 } else { -1.0 };
            let fi = front >> (i as u32 * 2 + (n & 1)) & 1; let fj = front >> (j as u32 * 2 + (n >> 1)) & 1; n += 1; if fi == fj { continue; }
            let dx = g(3 + i * 3) * si + g(3 + j * 3) * sj; let dy = g(4 + i * 3) * si + g(4 + j * 3) * sj; let dz = g(5 + i * 3) * si + g(5 + j * 3) * sj;
            let (vx, vy, vz) = (mx + dx, my + dy, mz + dz);
            let (mut nx, mut ny, mut nz) = (vy * kz - vz * ky, vz * kx - vx * kz, vx * ky - vy * kx); if nx * mx + ny * my + nz * mz < 0.0 { nx = -nx; ny = -ny; nz = -nz; }
            let a = nx * cam[6] + ny * cam[7] + nz * cam[8]; let b = nx * cam[9] + ny * cam[10] + nz * cam[11]; let c = nx * cam[3] + ny * cam[4] + nz * cam[5]; let gr = sqrt(a * a + b * b);
            if !(gr > 0.0) { if c < 0.0 { return false; } continue; }
            *ea.get_unchecked_mut(edges) = a / gr; *eb.get_unchecked_mut(edges) = b / gr; *ec.get_unchecked_mut(edges) = c / gr + low(a / gr) + low(b / gr) - 0.02; edges += 1;
        }
        k += 1;
    }
    let (wd, hd) = (s.w as f64, s.h as f64); let (mut y0, mut y1) = (0.0f64, hd - 1.0); let (mut lo, mut hi) = (f64::INFINITY, f64::NEG_INFINITY);
    let mut n = 0u32;
    while n < 8 {
        let (mut x, mut y, mut z) = (mx, my, mz); k = 0; while k < 3 { let sg = if n >> k & 1 != 0 { 1.0 } else { -1.0 }; x += g(3 + k * 3) * sg; y += g(4 + k * 3) * sg; z += g(5 + k * 3) * sg; k += 1; }
        let w = x * s.fw[0] + y * s.fw[1] + z * s.fw[2]; if !(w > 1e-4) { lo = f64::NEG_INFINITY; hi = f64::INFINITY; break; }
        let v = (x * s.ay[0] + y * s.ay[1] + z * s.ay[2]) / w + s.cy; if v < lo { lo = v; } if v > hi { hi = v; } n += 1;
    }
    if lo > y0 { y0 = floor(lo); } if hi < y1 { y1 = floor(hi); } if y0 > y1 { return false; }
    let depth = addr_of_mut!(DEPTH) as *mut f32; let slack = |k: usize| 4e-7 * wd * abs(pa[k]);
    let (a0, a1, a2) = (pa[0] as f32, pa[1] as f32, pa[2] as f32); let (s0, s1, s2) = (slack(0), slack(1), slack(2));
    let row_of = |k: usize, sl: f64, y: f64| -> f32 { let r = pb[k] * y + pc[k]; (r - abs(r) * EPS - sl - TINY) as f32 };
    let mut y = y0;
    while y <= y1 {
        let (mut l, mut h) = (0.0f64, wd - 1.0); let mut n = 0;
        while n < edges { let a = *ea.get_unchecked(n); let kk = *eb.get_unchecked(n) * y + *ec.get_unchecked(n); if a > 0.0 { let t = ceil(-kk / a); if t > l { l = t; } } else if a < 0.0 { let t = floor(-kk / a); if t < h { h = t; } } else if kk < 0.0 { h = -1.0; } n += 1; }
        if l <= h {
            let (mut x, end) = (l as usize, h as usize + 1); let row = depth.add(y as usize * s.w);
            let r0 = row_of(0, s0, y); let r1 = if planes > 1 { row_of(1, s1, y) } else { 0.0 }; let r2 = if planes > 2 { row_of(2, s2, y) } else { 0.0 };
            let mut xs = f32x4(x as f32, (x + 1) as f32, (x + 2) as f32, (x + 3) as f32); let four = f32x4_splat(4.0);
            while x + 4 <= end {
                let mut v = f32x4_add(f32x4_mul(f32x4_splat(a0), xs), f32x4_splat(r0));
                if planes > 1 { v = f32x4_pmin(v, f32x4_add(f32x4_mul(f32x4_splat(a1), xs), f32x4_splat(r1))); }
                if planes > 2 { v = f32x4_pmin(v, f32x4_add(f32x4_mul(f32x4_splat(a2), xs), f32x4_splat(r2))); }
                let p = row.add(x) as *mut v128; v128_store(p, f32x4_pmax(v128_load(p), v)); xs = f32x4_add(xs, four); x += 4;
            }
            while x < end {
                let fx = x as f32; let mut v = a0 * fx + r0; if planes > 1 { let u = a1 * fx + r1; if u < v { v = u; } } if planes > 2 { let t = a2 * fx + r2; if t < v { v = t; } }
                let p = row.add(x); if v > *p { *p = v; } x += 1;
            }
        }
        y += 1.0;
    }
    true
}

#[no_mangle]
pub extern "C" fn put(n: usize) -> u32 {
    unsafe { let s = &mut *addr_of_mut!(S); let q = addr_of_mut!(BOXES) as *const f64; let mut k = 0; let mut i = 0; while i < n { if solid(s, q.add(i * 12)) { k += 1; } i += 1; } if k > 0 { s.settled = false; } k }
}

unsafe fn settle(s: &mut State) {
    s.settled = true; let d = addr_of_mut!(DEPTH) as *const f32; let l = addr_of_mut!(LEAST) as *mut f32;
    for j in 0..s.th { for i in 0..s.tw {
        let mut m = f32::INFINITY; let (y1, x1) = (core::cmp::min(s.h, j * TILE + TILE), core::cmp::min(s.w, i * TILE + TILE));
        for y in j * TILE..y1 { for x in i * TILE..x1 { let v = *d.add(y * s.w + x); if v < m { m = v; } } } *l.add(j * s.tw + i) = m;
    } }
}

unsafe fn hidden(s: &State, b: *const f64) -> bool {
    let g = |k: usize| *b.add(k); let cam = &s.cam; let (mx, my, mz, hx, hy, hz) = (g(0) - cam[0], g(1) - cam[1], g(2) - cam[2], g(3), g(4), g(5)); let (fw, ax, ay) = (&s.fw, &s.ax, &s.ay);
    let w = mx * fw[0] + my * fw[1] + mz * fw[2]; let near = w - (abs(fw[0]) * hx + abs(fw[1]) * hy + abs(fw[2]) * hz); if !(near > cam[12]) { return false; }
    let (mut x0, mut x1, mut y0, mut y1) = (f64::INFINITY, f64::NEG_INFINITY, f64::INFINITY, f64::NEG_INFINITY); let mut n = 0u32;
    while n < 8 {
        let x = if n & 1 != 0 { mx + hx } else { mx - hx }; let y = if n & 2 != 0 { my + hy } else { my - hy }; let z = if n & 4 != 0 { mz + hz } else { mz - hz };
        let d = x * fw[0] + y * fw[1] + z * fw[2]; let u = (x * ax[0] + y * ax[1] + z * ax[2]) / d + s.cx; let v = (x * ay[0] + y * ay[1] + z * ay[2]) / d + s.cy;
        if u < x0 { x0 = u; } if u > x1 { x1 = u; } if v < y0 { y0 = v; } if v > y1 { y1 = v; } n += 1;
    }
    x0 = floor(x0 - 0.1); x1 = floor(x1 + 0.1); y0 = floor(y0 - 0.1); y1 = floor(y1 + 0.1);
    if x0 < 0.0 { x0 = 0.0; } if y0 < 0.0 { y0 = 0.0; } if x1 > s.w as f64 - 1.0 { x1 = s.w as f64 - 1.0; } if y1 > s.h as f64 - 1.0 { y1 = s.h as f64 - 1.0; } if x0 > x1 || y0 > y1 { return false; }
    let at = ((1.0 / near) * (1.0 + EPS) + TINY) as f32; let (x0, x1, y0, y1) = (x0 as usize, x1 as usize, y0 as usize, y1 as usize); let d = addr_of_mut!(DEPTH) as *const f32; let l = addr_of_mut!(LEAST) as *const f32;
    for j in y0 >> 3..=y1 >> 3 { for i in x0 >> 3..=x1 >> 3 {
        if *l.add(j * s.tw + i) > at { continue; }
        let (ya, yb, xa, xb) = (core::cmp::max(y0, j * TILE), core::cmp::min(y1, j * TILE + 7), core::cmp::max(x0, i * TILE), core::cmp::min(x1, i * TILE + 7));
        for y in ya..=yb { for x in xa..=xb { if !(*d.add(y * s.w + x) > at) { return false; } } }
    } }
    true
}

#[no_mangle]
pub extern "C" fn ask(n: usize) -> u32 {
    unsafe { let s = &mut *addr_of_mut!(S); if !s.settled { settle(s); } let b = addr_of_mut!(ASKS) as *const f64; let o = addr_of_mut!(OUT) as *mut u8; let mut k = 0; let mut i = 0; while i < n { let h = hidden(s, b.add(i * 6)); *o.add(i) = h as u8; k += h as u32; i += 1; } k }
}

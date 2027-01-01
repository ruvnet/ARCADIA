//! arcadia-bake: works out a built place's stored light on this machine.
//!
//!   arcadia-bake <dir> [--threads N]
//!
//! Reads from <dir> (tools/flat/light.py writes them): trace.txt, and the triangles as plain little-endian numbers, nine to a
//! triangle: pos.f32, nrm.f32, alb.f32; uv1.f32 (six to a triangle); flags.u8 (one); the sky as sky.f32 (rgb, row by row).
//! Writes: lm_sky.f32 (rgb for each texel, row 0 on top), lm_sun.f32 and lm_lamps.f32 (one number a texel), lm_cover.u8
//! (1 where a texel is a surface's own, 2 where light was carried out to it), probes.f32 and trace_out.txt.
//!
//! Every value is what a white matte surface there would send back (the light received, over pi), for a sky of strength one, a
//! white sun that gives one unit to a surface square to it, and white lamps of the strengths given: the page multiplies each by
//! the colour and strength it wants. The sun's and lamps' light straight onto a surface is left to the page; only what has
//! bounced is stored.
use arcadia_trace::bake::{cover, open_sky, probe, shared_texel, spread, texel, Texel, NONE, SHARED};
use arcadia_trace::math::{v3, V3};
use arcadia_trace::scene::{Lamp, Scene, Sky, Sun, NOT_THERE};
use arcadia_trace::trace::{Light3, Lights};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::{Duration, Instant};
use std::{fs, path::Path};

fn floats(path: &Path) -> Vec<f32> {
    let b = fs::read(path).unwrap_or_else(|e| { eprintln!("cannot read {}: {e}", path.display()); std::process::exit(2) });
    b.chunks_exact(4).map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]])).collect()
}

fn write_floats(path: &Path, v: &[f32]) {
    let mut b = Vec::with_capacity(v.len() * 4); for x in v { b.extend_from_slice(&x.to_le_bytes()); }
    fs::write(path, b).unwrap_or_else(|e| { eprintln!("cannot write {}: {e}", path.display()); std::process::exit(2) });
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    if args.len() < 2 { eprintln!("usage: arcadia-bake <dir> [--threads N]"); std::process::exit(2); }
    let dir = Path::new(&args[1]); let mut threads = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(2);
    if let Some(i) = args.iter().position(|a| a == "--threads") { threads = args.get(i + 1).and_then(|s| s.parse().ok()).unwrap_or(threads); }
    let text = fs::read_to_string(dir.join("trace.txt")).unwrap_or_else(|e| { eprintln!("cannot read trace.txt: {e}"); std::process::exit(2) });
    let (mut w, mut h, mut samples, mut bounces, mut seed, mut reach, mut margin, mut probe_samples) = (1024usize, 1024usize, 64u32, 4u32, 1u64, 0.75f32, 2usize, 256u32);
    let mut sky: Option<Sky> = None; let mut sky_strength = 1.0f32; let mut shine = V3::ZERO; let mut sun: Option<Sun> = None; let mut lamps: Vec<Lamp> = Vec::new(); let mut probes: Vec<V3> = Vec::new();
    for line in text.lines() {
        let p: Vec<&str> = line.split_whitespace().collect(); if p.is_empty() || p[0].starts_with('#') { continue; }
        let f = |i: usize| -> f32 { p.get(i).and_then(|s| s.parse().ok()).unwrap_or_else(|| { eprintln!("trace.txt: a number is missing in: {line}"); std::process::exit(2) }) };
        match p[0] {
            "lightmap" => { w = f(1) as usize; h = f(2) as usize; }
            "samples" => samples = f(1) as u32, "bounces" => bounces = f(1) as u32, "seed" => seed = f(1) as u64, "reach" => reach = f(1), "margin" => margin = f(1) as usize, "probe_samples" => probe_samples = f(1) as u32,
            "sky" => { let (sw, sh) = (f(2) as usize, f(3) as usize); let rgb = floats(&dir.join(p[1])); assert_eq!(rgb.len(), sw * sh * 3, "the sky's size"); sky = Some(Sky { w: sw, h: sh, rgb }); sky_strength = f(4); }
            "shine" => shine = v3(f(1), f(2), f(3)),
            "sun" => sun = Some(Sun { toward: v3(f(1), f(2), f(3)).norm(), cos_max: (f(4).to_radians() * 0.5).cos(), power: V3::ONE }),
            "lamp" => lamps.push(Lamp { at: v3(f(1), f(2), f(3)), radius: f(4), power: V3::splat(f(5)) }),
            "probe" => probes.push(v3(f(1), f(2), f(3))),
            other => { eprintln!("trace.txt: what is '{other}'?"); std::process::exit(2); }
        }
    }
    let t0 = Instant::now();
    let (pos, nrm, alb, uv1) = (floats(&dir.join("pos.f32")), floats(&dir.join("nrm.f32")), floats(&dir.join("alb.f32")), floats(&dir.join("uv1.f32")));
    let flags = fs::read(dir.join("flags.u8")).expect("flags.u8");
    let scene = Scene::new(&pos, &nrm, &alb, &flags, sky);
    println!("[{:6.1}s] {} triangles in a tree of {} boxes", t0.elapsed().as_secs_f32(), scene.triangles(), scene.bvh.nodes());
    let lights = Lights { sky: sky_strength, shine, sun, lamps: &lamps };
    let (owner, shared) = cover(&uv1, w, h, reach, &|i| flags[i] & NOT_THERE != 0);
    let list: Vec<usize> = (0..w * h).filter(|&k| owner[k].tri != NONE).collect();
    println!("[{:6.1}s] {} of {} texels lie on a surface ({:.1}%), {} of them shared by small pieces; {} samples each, {} bounces, {} threads", t0.elapsed().as_secs_f32(), list.len(), w * h, 100.0 * list.len() as f32 / (w * h) as f32, shared.len(), samples, bounces, threads);
    let done = AtomicUsize::new(0); let mut results: Vec<Vec<(usize, Light3)>> = Vec::new();
    std::thread::scope(|s| {
        let handles: Vec<_> = (0..threads).map(|t| { let (scene, lights, owner, list, uv1, done, shared) = (&scene, &lights, &owner, &list, &uv1, &done, &shared);
            s.spawn(move || { let mut out = Vec::with_capacity(list.len() / threads + 1);
                for (n, &k) in list.iter().enumerate().filter(|(n, _)| n % threads == t) { let o: Texel = owner[k]; out.push((k, if o.tri == SHARED { shared_texel(scene, lights, &shared[&k], k, samples, bounces, seed) } else { texel(scene, lights, uv1, w, h, k, o, samples, bounces, seed) })); if n % 1024 == t { done.fetch_add(1024, Ordering::Relaxed); } }
                out }) }).collect();
        let mut last = Instant::now();
        while handles.iter().any(|h| !h.is_finished()) { std::thread::sleep(Duration::from_millis(200)); if last.elapsed().as_secs() >= 20 { last = Instant::now(); let d = done.load(Ordering::Relaxed).min(list.len()); println!("[{:6.1}s]   {:.0}% of the texels", t0.elapsed().as_secs_f32(), 100.0 * d as f32 / list.len().max(1) as f32); } }
        for hnd in handles { results.push(hnd.join().expect("a thread fell over")); }
    });
    let (mut lm_sky, mut lm_sun, mut lm_lamps, mut covered) = (vec![0.0f32; w * h * 3], vec![0.0f32; w * h], vec![0.0f32; w * h], vec![0u8; w * h]);
    let (mut mean_sky, mut mean_sun, mut mean_lamps) = (0.0f64, 0.0f64, 0.0f64);
    for part in &results { for (k, l) in part { lm_sky[k * 3] = l.sky.x; lm_sky[k * 3 + 1] = l.sky.y; lm_sky[k * 3 + 2] = l.sky.z; lm_sun[*k] = l.sun.lum(); lm_lamps[*k] = l.lamps.lum(); covered[*k] = 1; mean_sky += l.sky.lum() as f64; mean_sun += l.sun.lum() as f64; mean_lamps += l.lamps.lum() as f64; } }
    let n = list.len().max(1) as f64; let baked = t0.elapsed().as_secs_f32();
    println!("[{:6.1}s] stored light worked out: mean sky {:.4}, sun's bounce {:.4}, lamps' bounce {:.5}", baked, mean_sky / n, mean_sun / n, mean_lamps / n);
    let mut c = covered.clone(); spread(&mut lm_sky, 3, &mut c, w, h, margin); let mut c2 = covered.clone(); spread(&mut lm_sun, 1, &mut c2, w, h, margin); let mut c3 = covered.clone(); spread(&mut lm_lamps, 1, &mut c3, w, h, margin);
    write_floats(&dir.join("lm_sky.f32"), &lm_sky); write_floats(&dir.join("lm_sun.f32"), &lm_sun); write_floats(&dir.join("lm_lamps.f32"), &lm_lamps); fs::write(dir.join("lm_cover.u8"), &c).expect("lm_cover.u8");
    // the light in mid-air
    let mut out = Vec::with_capacity(probes.len() * 30);
    for (i, p) in probes.iter().enumerate() { for f in probe(&scene, &lights, *p, probe_samples, bounces, seed.wrapping_add(i as u64 * 104729)) { out.extend_from_slice(&[f.sky.x, f.sky.y, f.sky.z, f.sun.lum(), f.lamps.lum()]); } }
    write_floats(&dir.join("probes.f32"), &out);
    let open = open_sky(&scene, sky_strength);
    fs::write(dir.join("trace_out.txt"), format!("texels {}\ncovered {}\nsamples {}\nbounces {}\nseconds {:.1}\nopen {:.5}\nmean_sky {:.5}\nmean_sun {:.5}\nmean_lamps {:.6}\nprobes {}\n", w * h, list.len(), samples, bounces, t0.elapsed().as_secs_f32(), open, mean_sky / n, mean_sun / n, mean_lamps / n, probes.len())).expect("trace_out.txt");
    println!("[{:6.1}s] done: {} probes; a level patch under the whole sky sends back {:.4}", t0.elapsed().as_secs_f32(), probes.len(), open);
}

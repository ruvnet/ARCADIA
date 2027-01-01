// ---- textured models: the same world, sun, shadow map and fog as everything else, with the surface read from three textures.
// Colours stay in the display-referred space Kawabe's vertex colours live in, so a textured prop sits beside a hand-built one without a seam in tone.
const TEX = /* wgsl */`
struct G { viewProj: mat4x4f, lightVP: mat4x4f, sunDir: vec4f, sunCol: vec4f, sky: vec4f, ground: vec4f, camPos: vec4f, fog: vec4f, misc: vec4f, lamp: vec4f, lampCol: vec4f, hero: vec4f };
struct O { model: mat4x4f, tint: vec4f, params: vec4f, j: array<vec4f, 6> };
@group(0) @binding(0) var<uniform> g: G;
@group(1) @binding(0) var<uniform> o: O;
` + SHARED + /* wgsl */`
struct Mt { base: vec4f, k: vec4f, e: vec4f };          // k: occlusion strength, roughness scale, metal scale, normal strength;  e: emissive rgb
@group(3) @binding(0) var<uniform> mt: Mt;
@group(3) @binding(1) var albTex: texture_2d<f32>;
@group(3) @binding(2) var ormTex: texture_2d<f32>;       // r occlusion, g roughness, b metal (glTF's packing)
@group(3) @binding(3) var nrmTex: texture_2d<f32>;
@group(3) @binding(4) var texSmp: sampler;
struct TV { @builtin(position) pos: vec4f, @location(0) wpos: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f };
@vertex fn vsTex(@location(0) p: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f) -> TV {
  var v: TV; let w = o.model * vec4f(p, 1.0);
  v.wpos = w.xyz; v.n = (o.model * vec4f(n, 0.0)).xyz; v.uv = uv; v.pos = g.viewProj * w; return v;
}
@vertex fn vsTexShadow(@location(0) p: vec3f) -> @builtin(position) vec4f { return g.lightVP * (o.model * vec4f(p, 1.0)); }
// what a surface mirrors: haze at the horizon rising to the zenith, the ground below (a stand-in for the sky dome, with no clouds or sun disc)
fn envColor(d: vec3f) -> vec3f {
  let zen = mix(mix(vec3f(0.36, 0.56, 0.82), vec3f(0.22, 0.20, 0.48), g.misc.y), vec3f(0.015, 0.03, 0.09), g.sunDir.w);
  let up = mix(g.fog.rgb, zen, smoothstep(-0.02, 0.5, d.y));
  return mix(g.ground.rgb, up, smoothstep(-0.30, 0.02, d.y));
}
@fragment fn fsTex(i: TV, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let a4 = textureSample(albTex, texSmp, i.uv) * mt.base;
  let orm = textureSample(ormTex, texSmp, i.uv).rgb;
  let tn = textureSample(nrmTex, texSmp, i.uv).xyz * 2.0 - 1.0;
  // The tangent frame is solved from screen-space derivatives (dp = T du + B dv), so models need no stored tangents and mirrored
  // uvs come out right. glTF's v runs down the image while a normal map's green points up it: hence the minus on B.
  let q0 = dpdx(i.wpos); let q1 = dpdy(i.wpos); let s0 = dpdx(i.uv); let s1 = dpdy(i.uv);
  let ng = normalize(i.n) * select(-1.0, 1.0, ff);
  let det = s0.x * s1.y - s0.y * s1.x; let sg = select(-1.0, 1.0, det >= 0.0);
  var T = (q0 * s1.y - q1 * s0.y) * sg; var B = (q1 * s0.x - q0 * s1.x) * sg;
  T = T - ng * dot(ng, T); B = B - ng * dot(ng, B);
  let lt = dot(T, T); let lb = dot(B, B);
  var n = ng;
  if (lt > 1e-24 && lb > 1e-24) { n = normalize((T * inverseSqrt(lt) * tn.x - B * inverseSqrt(lb) * tn.y) * mt.k.w + ng * max(tn.z, 0.05)); }
  let alb = a4.rgb; let ao = mix(1.0, orm.r, mt.k.x); let rough = clamp(orm.g * mt.k.y, 0.045, 1.0); let metal = clamp(orm.b * mt.k.z, 0.0, 1.0);
  let l = normalize(g.sunDir.xyz); let v = normalize(g.camPos.xyz - i.wpos);
  let ndl = dot(n, l); let wrap = clamp((ndl + 0.3) / 1.3, 0.0, 1.0);
  let sh = shadow(i.wpos, ng, i.pos.xy) * cloud(i.wpos.xz);
  let lit = wrap * sh;
  var amb = mix(g.ground.rgb, g.sky.rgb, n.y * 0.5 + 0.5);
  amb *= mix(vec3f(0.86, 0.93, 1.10), vec3f(1.0), lit) * ao;
  let dif = alb * (1.0 - 0.92 * metal);
  var col = dif * (amb + g.sunCol.rgb * lit);
  // the sun's highlight (GGX) and a soft mirror of the sky, weighted by Fresnel; metals take their colour from the albedo
  let h = normalize(l + v); let ndh = max(dot(n, h), 0.0); let ndv = max(dot(n, v), 0.02); let ndlc = max(ndl, 0.0);
  let a = rough * rough; let a2 = a * a; let dd = ndh * ndh * (a2 - 1.0) + 1.0; let D = a2 / (3.14159 * dd * dd);
  let k = (rough + 1.0) * (rough + 1.0) * 0.125; let vis = 1.0 / (4.0 * (ndv * (1.0 - k) + k) * (ndlc * (1.0 - k) + k));
  let f0 = mix(vec3f(0.04), alb, metal);
  let fr = f0 + (vec3f(1.0) - f0) * pow(1.0 - max(dot(h, v), 0.0), 5.0);
  col += g.sunCol.rgb * sh * ndlc * min(D * vis, 6.0) * fr;
  let r = reflect(-v, n);
  let env = mix(envColor(r), mix(g.ground.rgb, g.sky.rgb, r.y * 0.5 + 0.5), rough);
  let fe = f0 + (max(vec3f(1.0 - rough), f0) - f0) * pow(1.0 - ndv, 5.0);
  col += env * fe * ao;
  let lv = g.lamp.xyz - i.wpos; let la = clamp(1.0 - length(lv) / max(g.lamp.w, 0.01), 0.0, 1.0);
  col += dif * g.lampCol.rgb * la * la * (0.45 + 0.55 * clamp(dot(n, normalize(lv + vec3f(0.0, 0.0001, 0.0))), 0.0, 1.0));
  col += mt.e.rgb;
  col = grade(col);
  col = mix(col, o.tint.rgb, o.tint.a);
  let alpha = clamp(a4.a * o.params.x + (1.0 - a4.a) * dot(fe, vec3f(0.333)) * 0.8, 0.0, 1.0);     // glass keeps its reflections
  return vec4f(fogged(col, i.wpos), alpha);
}`;

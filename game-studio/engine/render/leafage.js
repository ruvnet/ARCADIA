// What a grown tree is made of, as the renderer sees it: bark, and leaves that are cut out of a small picture, lit through from behind,
// and stirred by the wind. Every tree of one kind is drawn in one go: a tree is sixteen numbers (where it stands, how it is turned,
// its shade, how far gone it is into the next level of detail), and the card does the rest.
//
//   const L = createLeafage(E);                                  // the materials of one grove
//   L.wood(S, bark)   L.leaves(S, { key, sheet, through, ... })   L.far(S, key, picture, through)   L.loose(key, { ... })
//   L.update()        L.dispose()
//
// The wind is the engine's one wind. It comes in gusts that cross the land as a wave, so a wood is seen to be crossed; a trunk leans
// and swings back slowly, the slower the taller it is; a bough has a beat of its own, a twig a quicker one, a leaf shivers. Each is
// told apart by what the wood knows of itself (grow/foliage.js sway): which bough and which twig a point is on, and how far out. And in the
// picture on each card every leaf turns about its own stalk, to a beat of its own, and catches the light as it turns (grow/paint.js quiver).
// Rain makes leaves dark, glossy and heavy, and they jump under its drops; snow lies on what looks up and weighs the twigs down.
//
// One level of detail gives way to the next cluster by cluster: each has a number of its own, and as a tree draws back those of the finer
// level go one after another, shrinking from their rims, while the coarser ones come. A tree's foot follows the lie of the ground.
//
// A leaf is thin: the side that is turned away from the sun glows with the light that comes through it, in a warmer and stronger colour
// than the light it throws back (after Barré-Brisebois, 2011, and what Sousa did for Crysis, 2007). Which side is seen is told by the
// leaf's own plane; how squarely the sun meets it, by its soft normal, which follows the round of the crown (grow/foliage.js), so that
// a crown is lit as a mass.
//
// A leaf is cut out of its card by its picture's cover. Where the picture is smoothed over time the edge is partly left to chance (after
// Wyman and McGuire, 2017) and comes out soft; elsewhere it is a plain line; where a picture is taken with several samples a pixel (a tile of the
// shelf) the cover is given to the samples (alpha to coverage). Bare twigs are finer than a pixel: they are laid over what is behind them by as much
// as they cover, in no order, for they are all one colour.
//
// The smoothing over time keeps nineteen twentieths of the past at every pixel. A leaf that moves a quarter of a pixel in a picture would be smeared over
// a third of a second, and told of its motion it goes soft in another way: so a near leaf that is seen to move stands outside it, without its shake and
// without a past, as crisp as where there is no smoothing. Still air and far trees keep it.
import { THREE, TSL } from './lib.js';
import { vnoise } from './materials.js';
import { STIR } from '../grow/paint.js';
import { liesOf } from '../grow/species.js';
const { Fn, float, vec2, vec3, vec4, uniform, attribute, varying, varyingProperty, texture, uv, mix, smoothstep, clamp, max, abs, sin, cos, dot, cross, pow, sqrt, normalize, select, fwidth, positionGeometry, normalGeometry, normalLocal,
  positionPrevious, positionView, positionViewDirection, normalView, normalViewGeometry, normalWorld, diffuseColor, screenCoordinate, pmremTexture, interleavedGradientNoise, normalMap, cameraPosition, positionWorld, cameraViewMatrix, cameraProjectionMatrix, faceDirection, screenSize, atan, floor, log2, sRGBTransferEOTF } = TSL;

const CLAY = vec3(0.45, 0.445, 0.435), LUMA = vec3(0.2126, 0.7152, 0.0722), SNOW = vec3(0.83, 0.87, 0.95), MARK = vec3(1.0, 0.48, 0.03);
// the sixteen numbers of a tree, in one buffer: at (place, size), turn (a quaternion), tone (its shade, its own beat), more (how much of
// it is drawn, one over its height, whether it is the one selected in the editor, how the ground falls away under it)
export const PER_TREE = 16;
// how much of a level is there: 1 all of it; less, coming: that share of its clusters; below nothing, going: -1 all of them still, to 0 none.
// The fall of the ground to the east and to the south, two slopes in one number (thousandths, from -2 to 2)
export const leanOf = (x, z) => { const n = (v) => Math.round((Math.max(-2, Math.min(2, v)) + 2) * 1000); return n(x) * 4096 + n(z); };
const KIND = 255 / 60;      // (what a corner of the wood is, 0 bark, 1 frame, 2 stone, 3 green shoot, is stored in a byte as sixtieths: grow/work.js)

// How much a kind of tree gives to the wind, in metres at the end of each: the crown's top for each metre it is tall, a bough's end, a twig's, a leaf
const GIVE = { trunk: 0.016, bough: 0.11, twig: 0.050, leaf: 0.014 };

// light on a leaf: from the side it is seen from, or through it
class LeafLight extends THREE.LightingModel {
  constructor(o) { super(); this.o = o; }
  direct({ lightDirection, lightColor, reflectedLight }) {
    const { plane, through, gloss, far, tilt } = this.o, N = normalView, V = positionViewDirection, wrap = max(dot(N, lightDirection).add(0.45).div(1.45), 0);
    // (a tree's picture of itself: its leaves face every way, so about half are seen lit and half lit through, more of the one or the other by where
    // the sun stands. It throws no shadow on itself: what sees less sky is taken to be in the shade of the rest. Bare twigs, which are round, are lit so near by too)
    if (far) { const k = dot(V, lightDirection), on = mix(max(dot(N, lightDirection), 0), wrap.mul(0.82).add(0.18).mul(0.80), far).mul(this.o.open.mul(0.5).add(0.5)), same = mix(float(1), smoothstep(-1, 1, k).mul(0.55).add(0.22), far), lobe = pow(max(k.negate(), 0), 5); reflectedLight.directDiffuse.addAssign(lightColor.mul(on).mul(diffuseColor.rgb.mul(same).add(through.mul(same.oneMinus().mul(lobe.mul(1.1).add(0.75)).add(0.12)))).mul(1 / Math.PI)); return; }
    // (where a leaf is only a few pixels large its card stands for many that face every way: they are lit together, as in the picture from afar, and no card is lit as one piece)
    const sideL = (tilt ? dot(plane, lightDirection).add(tilt) : dot(plane, lightDirection)).toVar(), many = this.o.many, k1 = dot(V, lightDirection), lobe = pow(max(k1.negate(), 0), 5); let same = smoothstep(-0.18, 0.18, sideL.mul(dot(plane, V)).mul(1.6)), on = abs(sideL).mul(0.65).add(0.35).mul(wrap.mul(0.55).add(0.45)); if (many) { same = mix(same, smoothstep(-1, 1, k1).mul(0.55).add(0.22), many); on = mix(on, wrap.mul(0.55).add(0.45).mul(0.74), many); } same = same.toVar();
    reflectedLight.directDiffuse.addAssign(lightColor.mul(on).mul(diffuseColor.rgb.mul(same).add(through.mul(same.oneMinus().mul(lobe.mul(1.1).add(0.75)).add(0.12)))).mul(1 / Math.PI));
    if (gloss) { const H = normalize(lightDirection.add(V)), n = select(sideL.greaterThan(0), plane, plane.negate()); reflectedLight.directSpecular.addAssign(lightColor.mul(pow(max(dot(normalize(mix(N, n, 0.6)), H), 0), 28)).mul(same).mul(gloss).mul(many ? many.mul(-0.85).add(1) : float(1))); }      // (leaves too small to tell apart glint every way at once: as a mass they hardly do)
  }
  indirect(builder) {
    const { irradiance, ambientOcclusion, reflectedLight } = builder.context, { open, through, sky, passed, calm } = this.o; let amb = irradiance.mul(1 / Math.PI); if (sky) amb = amb.add(sky);
    let light = amb.mul(open).mul(diffuseColor.rgb.add(through.mul(0.35))).add(passed.mul(diffuseColor.rgb)); if (ambientOcclusion) light = light.mul(mix(float(1), ambientOcclusion, calm ? calm.mul(0.7) : 0.7));      // (its grain is taken away by the smoothing over time: a leaf that stands outside that goes by the crown's own shade alone)
    reflectedLight.indirectDiffuse.addAssign(light);
  }
}
class LeafMaterial extends THREE.NodeMaterial {
  static get type() { return 'LeafMaterial'; }
  constructor(name) { super(); this.isLeafMaterial = true; this.lights = true; this.fog = true; this.side = THREE.DoubleSide; this.name = name; this.model = null; }
  setupLightingModel() { return this.model; }
  setupEnvironment() { return null; }
}

// o.soft: for pictures taken with several samples a pixel
export function createLeafage(E, o = {}) {
  const { U, scene } = E.three, made = new Map(), sheets = new Map(), env = { on: null, gain: uniform(1), nodes: [] }, cheap = E.SOFT;
  // the time of the picture before this one, for whatever asks how a thing has moved since; how much of a leaf's edge is left to chance; which picture
  // this is; the way the wind blows; whether leaves are cut out, and lit through (techniques.js)
  const was = uniform(0), chance = uniform(0), tick = uniform(0), blow = uniform(new THREE.Vector3(0.84, 0.54, 0.35)), cutting = uniform(1), glowing = uniform(1), crisp = uniform(0), sunward = uniform(new THREE.Vector3()); let last = 0, count = 0;
  // how wet the world is, how hard it rains, and how much what lies on a twig weighs it down
  const wet = uniform(0), rain = uniform(0), heavy = uniform(0), frost = uniform(0), going = varyingProperty('vec3', 'going'), stay = going.x, stir = going.y, lone = going.z;      // (going: how much of its cluster is there, how strongly it is stirred, whether it stands outside the smoothing. What goes from corner to pixel is kept to few numbers: WebGPU allows sixteen)

  const turned = (q, v) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2));
  // a gust, as it stands over a place at a time: 0 between gusts, 1 in the middle of one
  const gust = (x, z, t) => { const d = x.mul(blow.x).add(z.mul(blow.y)), c = z.mul(blow.x).sub(x.mul(blow.y)); return smoothstep(-0.2, 1.3, sin(d.mul(0.16).sub(t.mul(1.1)).add(sin(c.mul(0.07)).mul(1.3))).add(sin(d.mul(0.37).sub(t.mul(2.3)).add(c.mul(0.11)).add(2.1)).mul(0.45))); };
  // the trunk: it leans with a gust, and swings about that lean at its own pace. h: how high up, 0 to 1
  const bowed = (h, tall, g, own, t, give) => { const W = vec3(blow.x, 0, blow.y), X = vec3(blow.y.negate(), 0, blow.x), beat = float(6.2832).div(sqrt(max(tall, 0.6))), bow = pow(h, 1.7).mul(tall).mul(give), swing = sin(t.mul(beat).add(own)), roll = sin(t.mul(beat).mul(0.83).add(own.mul(1.7)));
    return W.mul(bow.mul(g.mul(1.1).add(swing.mul(g.mul(0.45).add(0.16))))).add(X.mul(bow.mul(roll).mul(g.mul(0.25).add(0.10)))).sub(vec3(0, 1, 0).mul(bow.mul(bow).div(tall.mul(0.9)).mul(g))); };      // (what leans over is lower)
  // where the wind has a point of a tree at a time. p: its place in the tree, turned and at size; at: where the tree stands; n: which way the point faces
  const blown = (p, at, more, own, flex, leaf, give, n, t, felt) => {
    const W = vec3(blow.x, 0, blow.y), X = vec3(blow.y.negate(), 0, blow.x), h = clamp(p.y.mul(more.y), 0, 1.1), g = gust(at.x.add(p.x), at.z.add(p.z), t.sub(h.mul(0.35))); let d = bowed(h, float(1).div(more.y), gust(at.x, at.z, t), own, t, give.x);
    // boughs and twigs, each about its own place, a little behind one another along their length
    const b = flex.x.mul(6.2832), k = flex.y.mul(sqrt(flex.y.add(0.0001))).mul(give.y), s1 = sin(t.mul(flex.x.mul(0.9).add(1.7)).add(b.mul(3)).add(own).sub(flex.y.mul(0.9)));
    d = d.add(W.mul(0.75).add(vec3(0, 0.62, 0)).mul(k.mul(s1).mul(g.mul(0.75).add(0.25)))).add(W.mul(k.mul(g).mul(0.9)));
    const c = flex.z.mul(6.2832), m = flex.w.mul(give.z), s2 = sin(t.mul(flex.z.mul(1.9).add(3.1)).add(c.mul(5)).add(own.mul(2)).sub(flex.w.mul(2.2)));
    d = d.add(W.mul(0.7).add(X.mul(cos(c).mul(0.55))).add(vec3(0, 0.45, 0)).mul(m.mul(s2).mul(g.mul(0.8).add(0.2)))).add(W.mul(m.mul(g).mul(0.8)));
    if (leaf) { const s3 = sin(t.mul(leaf.y.mul(4.5).add(7.5)).add(leaf.y.mul(61)).add(c.mul(3))); d = d.add(n.mul(leaf.z.mul(give.w).mul(s3).mul(g.mul(0.9).add(0.12)))); felt?.assign(clamp(g.mul(0.95).add(0.22).mul(U.wind).add(rain.mul(0.25)), 0, 1.4)); }
    return d.mul(U.wind.mul(frost.mul(-0.4).add(1))).sub(vec3(0, 1, 0).mul(flex.w.mul(give.z).mul(heavy)));      // (what is frozen is stiff)
  };
  // What the wind does is not told to the smoothing over time: it would fetch each leaf's last picture from between its texels, sixty
  // times a second, and a crown in a breeze would go as soft as wool. As far as it knows, a tree stands still.
  // (free: whether this one stands outside the smoothing: the camera's shake is taken back out of where it is, and it says it came from beyond the picture)
  const stands = (go, free = null) => Fn((builder) => {
    const now = go().toVar(); if (!free || cheap || E.LOW) { if (builder.needsPreviousData()) positionPrevious.assign(now); return now; }
    const V = cameraViewMatrix, P = cameraProjectionMatrix, right = vec3(V.element(0).x, V.element(1).x, V.element(2).x), up = vec3(V.element(0).y, V.element(1).y, V.element(2).y), on = free().toVar(), z = V.mul(vec4(now, 1)).z;
    now.assign(now.sub(right.mul(P.element(2).x.mul(z).div(P.element(0).x)).add(up.mul(P.element(2).y.mul(z).div(P.element(1).y))).mul(on))); if (builder.needsPreviousData()) positionPrevious.assign(now.add(right.mul(on.mul(4000)))); return now;
  })();
  // Nobody plays behind a bough: what hangs between the eye and whoever it follows, within an arm's length of the line of sight, gives way. (Only for the eye:
  // a shadow is drawn from the sun, and stays whole.)
  const sight = (p) => { const way = U.hero.xyz.add(vec3(0, 1.05, 0)).sub(cameraPosition), from = p.sub(cameraPosition), t = dot(from, way).div(max(dot(way, way), 0.01)); return select(U.hero.w.greaterThan(0.5).and(t.lessThan(0.94)).and(cameraPosition.sub(U.eye).length().lessThan(0.6)), smoothstep(0.4, 1.15, from.sub(way.mul(clamp(t, 0, 1))).length()), float(1)); };
  // the vertex shader, the same for wood and leaves (a picture of a tree by itself is taken with no wind)
  const place = (S, leafy) => { const G = { ...GIVE, ...(S.give || {}) }, give = uniform(new THREE.Vector4(G.trunk, G.bough, G.twig, G.leaf)), at = attribute('at', 'vec4'), turn = attribute('turn', 'vec4'), tone = attribute('tone', 'vec4'), more = attribute('more', 'vec4'), flex = attribute('flex', 'vec4'), look = attribute('look', 'vec4');
    // a leaf that the wind moves by more than a pixel or two, as its tree stands from the eye, stands outside the smoothing over time: cluster by cluster as one comes nearer
    const alone = () => { const px = at.w.mul(0.05).mul(U.wind).mul(cameraProjectionMatrix.element(1).y).mul(screenSize.y).mul(0.5).div(max(cameraPosition.sub(at.xyz).length().sub(at.w.mul(3)), 0.5)); return select(px.greaterThan(look.y.mul(1.4).add(1.4)), crisp, float(0)); };
    // its foot goes with the ground: whatever stands low and near is lifted or let down with the slope; a thing that is all foot (canes, a tuft) goes with it whole
    const F0 = liesOf(S), F = three([F0.tall, F0.wide, F0.whole ? 1 : 0]), follow = (p) => { const g = vec2(floor(more.w.div(4096)), more.w.mod(4096)).sub(2000).div(1000); return dot(p.xz, g).mul(max(F.z, smoothstep(0, at.w.mul(F.x), p.y).oneMinus().mul(smoothstep(at.w.mul(F.y), at.w.mul(F.y).mul(1.5), p.xz.length()).oneMinus()))); };
    return stands(() => {
      const p = turned(turn, positionGeometry.mul(at.w)).toVar(), n = turned(turn, normalGeometry).toVar(); normalLocal.assign(n); if (o.soft) { if (leafy) going.assign(vec3(1, 0, 0)); return at.xyz.add(p); } p.y.addAssign(follow(p)); const felt = float(0).toVar();
      const to = at.xyz.add(p).add(blown(p, at, more, tone.w, flex, leafy ? look : null, give, n, U.time, felt)); if (!leafy) return to;
      // a cluster comes, or goes, when its turn does; one that is not there is drawn nowhere
      const f = more.x, come = f.mul(1.16).sub(look.y).div(0.16), go = f.add(1).mul(1.16).sub(look.y).div(0.16).oneMinus(); const left = clamp(select(f.greaterThanEqual(0), come, go), 0, 1).toVar(); going.assign(vec3(left.mul(smoothstep(0.9, 2.4, cameraPosition.sub(to).length())).mul(sight(to)), felt, alone())); return mix(at.xyz, to, select(left.greaterThan(0.004), 1, 0));      // (and none hangs right before the eye: within a step of it leaves thin out and are gone)
    }, leafy && !o.soft ? alone : null); };
  // the sky as it lights a thing that faces a way: the engine's picture of the sky, seen very softly
  const skyNode = () => { if (cheap || !scene.environment) return null; const node = pmremTexture(scene.environment, normalWorld, float(0.85)); env.nodes.push(node); return node.mul(env.gain); };
  const grain = () => interleavedGradientNoise(screenCoordinate.xy.add(tick.mul(5.588238)));
  const crossfade = (f) => { const n = interleavedGradientNoise(screenCoordinate.xy.add(17)); return select(f.greaterThanEqual(0), n.lessThan(f), n.greaterThanEqual(f.add(1))); };      // (one level goes as the other comes, pixel for pixel)
  const marked = (col, mark) => mix(col, MARK, mark.mul(0.22));

  // a picture painted by code (grow/pictures.js, bark.js), with its own small sizes
  // (a picture from afar shows more than its edge here and there, where a crown's gaps are closed: what lies beyond the edge has the crown's own colour, not black)
  const edged = (P) => { if (P.edged || !P.views) return; P.edged = true; for (const L of P.levels) { const d = L.data, all = L.w * (L.h / 2) * 4, top = all * 0.6; let r = 0, g = 0, b = 0, n = 0; for (let p = 0; p < top; p += 4) if (d[p + 3] > 128) { r += d[p]; g += d[p + 1]; b += d[p + 2]; n++; } if (!n) continue; r /= n; g /= n; b /= n; for (let p = 0; p < all; p += 4) if (d[p] + d[p + 1] + d[p + 2] < 60 && d[p + 3] < 128) { d[p] = r; d[p + 1] = g; d[p + 2] = b; } } };
  const pictureOf = (P, srgb = true) => { edged(P);
    const t = new THREE.DataTexture(P.levels[0].data, P.levels[0].w, P.levels[0].h, THREE.RGBAFormat, THREE.UnsignedByteType); t.mipmaps = P.levels.map((l) => ({ data: l.data, width: l.w, height: l.h })); t.generateMipmaps = false; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.wrapS = t.wrapT = P.wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.flipY = false; t.anisotropy = E.LOW ? 2 : 4; t.needsUpdate = true; return t;
  };
  // What tells one species from another goes in as numbers, not as code: the shader is then the same for all of them and is made once, not again in the middle of
  // play for each tree that comes
  const num = (v) => uniform(+v || 0), three = (a) => uniform(new THREE.Vector3(...(a || [0, 0, 0]))), evenOf = (sheet) => { const m = sheet.mean || [0.2, 0.2, 0.2]; return [m[0] * m[0], m[1] * m[1], m[2] * m[2]]; }, cutOf = (sheet) => num(sheet.cut > 1 ? sheet.cut / 255 : sheet.cut);
  const glow = (col, th) => { const lum = dot(col, LUMA); return max(col.add(col.sub(lum).mul(0.35)), 0).mul(th).mul(float(1).sub(U.clay)).mul(glowing); };
  const handedOn = (mean, open) => mean.mul(U.sunColor).mul(open.mul(-0.7).add(1)).mul(0.42 / Math.PI).mul(float(1).sub(U.clay));      // (light passed on from leaf to leaf inside a crown)

  const seen = (sky, veil) => (veil ? sky.mul(0.6).add(0.4) : sky.mul(0.86).add(0.14));      // (how much sky a leaf sees, never none: something always comes in from the sides)
  const fellOn = (open) => clamp(open.mul(1.5).add(0.35), 0, 1), onTop = (open, lies) => mix(open, open.mul(0.35).add(0.65), lies);      // (how much snow comes through to it; and what lies on top of a bough sees the sky, however deep the bough)

  const L = { blow, was, chance, tick, env, wet, rain };
  L.leaves = (S, q) => {
    const key = 'leaf:' + q.key; if (made.has(key)) return made.get(key); const pic = pictureOf(q.sheet); sheets.set(key, pic); const m = new LeafMaterial('foliage'), look = attribute('look', 'vec4'), tone = attribute('tone', 'vec4'), more = attribute('more', 'vec4');
    m.positionNode = place(S, true); 
    const held = varying(vec4(look.y, seen(look.x, q.veil), more.z, smoothstep(2.5, 2.9, look.w.mul(KIND)))), own = held.x;      // (its own number; how much sky it sees; whether it is marked; whether it is wood and no leaf)
    const ever = num(q.evergreen ? 1 : 0);
    // each leaf of the picture turns about its own stalk, by two beats that are this card's, and more by the one or the other; a drop of rain knocks it down
    let where = uv(), tilt = null; if (q.sheet.quiver && !E.LOW && !o.soft) {
      const Q = pictureOf(q.sheet.quiver, false); sheets.set(key + ':q', Q); const w = texture(Q, uv()).mul(255).sub(128).div(127), ph = own.mul(41), hit = pow(max(sin(U.time.mul(own.mul(3.1).add(4.3)).add(ph.mul(2.3))), 0), 14).mul(rain).mul(2.2), s1 = sin(U.time.mul(own.mul(2.2).add(5.2)).add(ph)).add(hit), s2 = sin(U.time.mul(own.mul(2.9).add(7.9)).add(ph.mul(1.7))).sub(hit.mul(0.6));
      where = uv().add(w.xy.mul(s1).add(w.zw.mul(s2)).mul(STIR).mul(stir)); tilt = w.x.add(w.y).mul(s1).add(w.z.add(w.w).mul(s2)).mul(stir).mul(0.55);
    }
    // (which size of the picture: by how much of it a pixel covers. A card goes by the side that is squeezed most, and most cards are seen at a slant: they would be a size or two too soft)
    const wide = num(q.sheet.size || 512), du = uv().dFdx().mul(wide), dv = uv().dFdy().mul(wide), size = log2(max(abs(du.x.mul(dv.y).sub(du.y.mul(dv.x))), 0.0001)).mul(0.5), T = q.veil || o.soft ? texture(pic, where) : texture(pic, where).level(max(size.add(E.LOW ? -0.25 : -0.65), 0)), plane = normalize(cross(positionView.dFdx(), positionView.dFdy())), facing = abs(dot(plane, positionViewDirection)), cut = cutOf(q.sheet), open = held.y, mark = held.z, thin = (line) => mix(float(1), line, stay);
    // a card seen from its edge is a smear of its picture: it is let go before it is. (look.blossom: how many of a flowering tree's clusters are out)
    let cover = T.a.mul(smoothstep(0.10, 0.34, facing)); if (q.bloom) cover = cover.mul(select(own.lessThan(U.blossom.add(0.002)), 1, 0));
    if (q.veil) { m.transparent = true; m.depthWrite = false; m.opacityNode = clamp(cover.mul(1.15).mul(stay), 0, 1); m.maskNode = m.opacityNode.greaterThan(0.015).or(cutting.lessThan(0.5)); m.maskShadowNode = texture(pic, uv()).a.mul(stay).greaterThan(0.22); }
    else if (o.soft) { m.colorNode = null; m.alphaToCoverage = true; m.opacityNode = clamp(cover.sub(cut).div(max(fwidth(cover), 0.0001)).add(0.5), 0, 1); m.alphaTestNode = float(0.02); }
    else {
      const edge = thin(E.LOW ? cut : mix(cut, grain(), chance.mul(lone.oneMinus()))), kept = cover.greaterThan(edge).or(cutting.lessThan(0.5));
      m.maskNode = kept; let s = texture(pic, uv()).a; if (q.bloom) s = s.mul(select(own.lessThan(U.blossom.add(0.002)), 1, 0)); m.maskShadowNode = s.greaterThan(thin(cut)).or(cutting.lessThan(0.5));
    }
    let col = T.rgb; if (!q.bloom && !q.veil) col = mix(col, vec3(col.g.mul(1.5).add(0.05), col.g.mul(0.62), col.b.mul(0.35)), U.autumn.mul(ever.oneMinus()).mul(own.mul(0.5).add(0.5)).mul(0.9).mul(smoothstep(-0.02, 0.10, col.g.sub(col.r))));      // (leaves turn with the world's autumn, as the older plants' do)
    col = col.mul(varying(tone.rgb.mul(look.y.mul(0.20).add(0.90)))); col = mix(col, col.mul(col.add(0.62)).mul(0.86), wet); // (wet: darker, and deeper in colour. Snow lies on the side that looks up, and is seen where that side is seen)
    const top = dot(plane, cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz), bare = col, mean = three(evenOf(q.sheet)), lies = q.veil ? U.snow.mul(0.42) : U.snow.mul(mix(0.7, 0.94, ever)).mul(max(smoothstep(0.02, 0.45, top), smoothstep(0.25, 0.7, normalWorld.y).mul(mix(0.5, 0.75, ever)))).mul(fellOn(open));
    // rime grows on everything that is thin, on every side of it: on bare twigs most, on leaves at the outside of a crown
    const rime = frost.mul(q.veil ? float(0.85) : open.mul(0.30).add(own.mul(0.22)).add(0.22)); col = mix(col, SNOW, rime);
    col = mix(col, SNOW.mul(clamp(dot(T.rgb, LUMA).div(max(dot(mean, LUMA), 0.004)), 0.3, 1.3).mul(0.3).add(0.70)), lies);
    m.colorNode = vec4(mix(marked(col, mark), CLAY, U.clay), 1); m.normalNode = normalViewGeometry; m.emissiveNode = MARK.mul(mark).mul(0.08);
    if (!o.soft) m.receivedShadowPositionNode = positionWorld.add(sunward);      // (its shadow is asked for a hand's breadth nearer the sun, clear of its own twin in the shadow's picture, which lies at almost the same depth)
    // how many metres a pixel is here: a leaf is a hand's breadth, a flower half that
    const many = smoothstep(0.005, 0.024, positionView.z.negate().mul(2).div(cameraProjectionMatrix.element(1).y.mul(screenSize.y)));
    m.model = new LeafLight({ far: q.veil ? float(1) : null, many: o.soft ? null : many, plane, through: glow(bare, three(q.through)).mul(held.w.oneMinus()).mul(lies.oneMinus()).mul(rime.mul(-0.6).add(1)), gloss: cheap || E.LOW ? (q.gloss ? num(q.gloss) : 0) : wet.mul(q.veil ? 0.08 : 0.30).add(num(q.gloss)), tilt, calm: cheap || E.LOW || o.soft ? null : lone.oneMinus(), open: onTop(open, lies), sky: skyNode(), passed: handedOn(mean, open) }); made.set(key, m); return m;
  };
  // what has let go of a tree (petals.js): the same leaf by itself, lit the same way
  L.loose = (key, q) => {
    key = 'loose:' + key; if (made.has(key)) return made.get(key); const pic = pictureOf(q.sheet); sheets.set(key, pic); const m = new LeafMaterial('petals'); m.positionNode = q.place; m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2;
    const T = texture(pic, uv()), cut = cutOf(q.sheet), col = T.rgb.mul(q.shade.mul(0.22).add(0.86)); m.maskNode = T.a.greaterThan(cut).or(cutting.lessThan(0.5)); m.colorNode = vec4(mix(col, CLAY, U.clay), 1); m.normalNode = normalViewGeometry.mul(faceDirection);
    m.model = new LeafLight({ plane: normalize(cross(positionView.dFdx(), positionView.dFdy())), through: glow(col, three(q.through)), gloss: 0, open: float(0.8), sky: skyNode(), passed: vec3(0) }); made.set(key, m); return m;
  };
  // A tree's picture of itself (grow/picture.js) on two cards that turn to whoever looks: which of its eight sides is shown goes by where they stand. The trunk's stands upright. The
  // crown's goes through the middle of the crown and faces the eye from any height, as high as a crown so wide and so tall shows itself from there: from above it is as round and as
  // full as from the side. (the corners: x across, y how far up the picture, z whether it is the crown's. crown: grow/picture.js crownIn)
  L.far = (S, key, pic, th) => {
    key = 'far:' + key; if (made.has(key)) return made.get(key); const tex = pictureOf(pic, false); sheets.set(key, tex); const m = new LeafMaterial('far tree'), at = attribute('at', 'vec4'), turn = attribute('turn', 'vec4'), tone = attribute('tone', 'vec4'), more = attribute('more', 'vec4'), q = positionGeometry, trunk = num(S.give?.trunk ?? GIVE.trunk), dim = three([pic.wide, pic.tall, pic.low]), W0 = pic.crown || { mid: pic.low + pic.tall / 2, half: pic.tall / 2, wide: pic.wide / 2, point: 0 }, crown = uniform(new THREE.Vector4(W0.mid, W0.half, W0.wide, W0.point)), stem = W0.stem > 0.02 ? uniform(new THREE.Vector4(...W0.bark, W0.stem)) : null, sized = three([pic.size, pic.levels.length - 1, pic.cut / 255]), ever = num(S.leaf?.seasons ? 0 : 1);
    // (from nearly straight above there is no telling from which side: there it goes by how the picture lies, so that nothing spins as the eye passes over)
    const to = cameraPosition.sub(at.xyz), see = to.sub(vec3(0, crown.x.mul(at.w), 0)), steep = clamp(see.y.div(max(see.length(), 0.01)), 0, 1), across = vec3(cameraViewMatrix.element(0).x, cameraViewMatrix.element(1).x, cameraViewMatrix.element(2).x);
    const flat = normalize(mix(normalize(vec3(to.x, 0, to.z).add(across.mul(0.001))), vec3(across.z.negate(), 0, across.x).add(across.mul(0.05)), smoothstep(0.86, 0.985, steep))), right = vec3(flat.z, 0, flat.x.negate()), side = atan(flat.x, flat.z).sub(atan(turn.y, turn.w).mul(2)).div(Math.PI / 4).add(32), lean = steep.mul(q.z);
    m.positionNode = stands(() => {
      const c = sqrt(steep.mul(steep).oneMinus()), round = sqrt(crown.y.mul(c).pow(2).add(crown.z.mul(steep).pow(2))), up = mix(round, crown.y.mul(c), crown.w), down = mix(round, crown.y.mul(c).add(crown.z.mul(steep)), crown.w).negate(), v = select(q.y.greaterThan(0.999), up, down), rise = vec3(flat.x.mul(steep).negate(), c, flat.z.mul(steep).negate()), face = vec3(flat.x.mul(c), steep, flat.z.mul(c));
      const leaning = vec3(0, crown.x, 0).add(rise.mul(v)).add(face.mul(crown.z.mul(steep).mul(0.25))), standing = vec3(0, q.y.mul(dim.y).add(dim.z), 0), p = right.mul(q.x.mul(dim.x)).add(mix(standing, leaning, q.z)).mul(at.w).toVar();
      return at.xyz.add(p).add(bowed(clamp(p.y.mul(more.y), 0, 1), float(1).div(more.y), gust(at.x, at.z, U.time), tone.w, U.time, trunk).mul(U.wind));
    });
    // which size of its picture to look in: the one whose texels are as large as the screen's (below nothing: how much larger than life it is drawn, while the tree itself has yet to come)
    const px = screenSize.y.mul(cameraProjectionMatrix.element(1).element(1)).mul(0.5).mul(at.w).mul(dim.y).div(to.length()), v1 = varying(vec4(q.x, q.y, side, clamp(log2(sized.x.div(px)), -8, sized.y))), v2 = varying(vec4(tone.rgb, more.x)), v3 = varying(vec4(flat.x, flat.z, more.z.mul(2).add(lean.mul(0.999)), tone.w)), mark = v3.z.greaterThan(1.5).select(float(1), float(0)), s3 = clamp(v3.z.sub(mark.mul(2)), 0, 1), c3 = sqrt(s3.mul(s3).oneMinus()), level = max(v1.w, 0), n = grain(), n2 = interleavedGradientNoise(screenCoordinate.yx.add(tick.mul(3.7)).add(41));
    const cell = floor(v1.z.add(float(0.5).add(n2.sub(0.5).mul(chance).mul(0.5)))).mod(8), uvC = vec2(cell.add(clamp(v1.x.add(0.5), 0.004, 0.996)).div(8), v1.y.oneMinus().mul(0.5)), a = texture(tex, uvC).level(level), b = texture(tex, uvC.add(vec2(0, 0.5))).level(level);
    // so near that its texels show, it is broken up as leaves would break it, by the hand's breadth and by the leaf; and from under the crown, where it would stand
    // before the eye like a wall, its leaves are left out and the trunk stands by itself until the tree has come
    const on = vec2(v1.x.mul(dim.x), v1.y.mul(dim.y)), coarse = smoothstep(0.7, 2.4, v1.w.negate()).mul(b.a), fleck = vnoise(on.mul(6.5).add(v3.w.mul(5))).sub(0.5).add(vnoise(on.mul(19).add(v3.w.mul(11))).sub(0.5).mul(0.9)).mul(coarse), cover = clamp(a.a.add(fleck.mul(smoothstep(0.02, 0.3, a.a)).mul(1.1)), 0, 0.998);
    // (a side view laid down has a flat underside: seen from above, what sticks out past the round of the crown is let go, raggedly)
    const over = vec2(on.x.div(crown.z), on.y.add(dim.z).sub(crown.x).div(crown.y)).length(), round = smoothstep(0.88, 1.12, over.add(vnoise(on.mul(2.1).add(v3.w.mul(3))).sub(0.5).mul(0.35))).mul(smoothstep(0.35, 0.75, s3)).mul(crown.w.oneMinus()).mul(b.a);
    const away = screenSize.y.mul(cameraProjectionMatrix.element(1).element(1)).mul(pow(2, v1.w)).mul(dim.y).div(sized.x.mul(dim.x)), under = smoothstep(0.75, 1.35, away);      // (how far off the eye is, in half breadths of the crown)
    // (and where the sky is seen through a crown from the side, there are leaves behind when one looks down on it: its gaps close, all but the small ones)
    const full = smoothstep(0.74, 1.0, over.add(vnoise(on.mul(1.7).add(v3.w.mul(7))).sub(0.5).mul(0.4))).oneMinus().mul(smoothstep(0.30, 0.62, s3)).mul(smoothstep(0.10, 0.22, vnoise(on.mul(3.1).add(v3.w.mul(13))))).mul(crown.w.oneMinus()).mul(num(S.gaps ? 0 : 1));
    // (leaves that hang before the trunk are left out too, and the picture knows of no trunk behind them: it goes on up through them as it is where they begin)
    const bole = stem ? smoothstep(0.85, 1.1, on.x.abs().div(stem.w)).oneMinus().mul(smoothstep(0.1, 0.4, on.y.add(dim.z).sub(crown.x.sub(crown.y)).div(crown.y)).oneMinus()).mul(under.oneMinus()) : float(0), leafy = b.a.mul(bole.oneMinus()), solid = max(max(cover, bole.mul(0.998)), full.mul(0.998));
    const f = v2.w, patch = clamp(vnoise(v1.xy.mul(27).add(v3.w.mul(9))).sub(0.5).mul(1.9).add(0.5), 0, 0.999), here = clamp(select(f.greaterThanEqual(0), f.mul(1.16).sub(patch).div(0.16), f.add(1).mul(1.16).sub(patch).div(0.16).oneMinus()), 0, 1).mul(mix(float(1), clamp(under.mul(1.16).sub(patch).div(0.16), 0, 1), smoothstep(0.55, 0.9, leafy))).mul(round.oneMinus()).mul(mix(float(1), sight(positionWorld), smoothstep(0.55, 0.9, leafy))); if (pic.veil) { m.transparent = true; m.depthWrite = false; m.opacityNode = clamp(solid.mul(1.1).mul(here), 0, 1); m.maskNode = m.opacityNode.greaterThan(0.015); } else m.maskNode = solid.greaterThan(mix(float(1), E.LOW ? sized.z : mix(sized.z, n, chance), here));
    const nx = b.x.mul(2).sub(1), ny = b.y.mul(2).sub(1), nz = sqrt(max(float(1).sub(nx.mul(nx)).sub(ny.mul(ny)), 0)), leaf = leafy, open = mix(mix(b.z, seen(b.z, pic.veil), leaf), max(b.z, 0.62), s3.mul(0.85)), N = vec3(v3.y, 0, v3.x.negate()).mul(nx).add(vec3(v3.x.mul(s3).negate(), c3, v3.y.mul(s3).negate()).mul(ny)).add(vec3(v3.x.mul(c3), s3, v3.y.mul(c3)).mul(nz)); let col = sRGBTransferEOTF(stem ? mix(a.rgb, stem.xyz, bole.mul(b.a)) : a.rgb).mul(v2.rgb).mul(fleck.mul(0.7).add(1)); col = mix(col, col.mul(col.add(0.62)).mul(0.86), wet); 
    const bare = col, lies = U.snow.mul(mix(smoothstep(0.35, 0.8, ny).mul(0.6), pic.veil ? float(0.42) : smoothstep(-0.05, 0.65, ny).mul(fellOn(open)).mul(mix(0.55, 0.8, ever)), leaf)); col = mix(col, SNOW, frost.mul(mix(0.25, pic.veil ? 0.85 : 0.44, leaf))); col = mix(col, SNOW.mul(0.95), lies);
    m.normalNode = normalize(cameraViewMatrix.mul(vec4(N, 0)).xyz); m.colorNode = vec4(mix(marked(col, mark), CLAY, U.clay), 1);
    m.model = new LeafLight({ far: leaf, plane: vec3(0, 0, 1), through: glow(bare, three(th)).mul(leaf).mul(lies.oneMinus()), open: onTop(open, lies), sky: skyNode(), passed: handedOn(three(evenOf(pic)), open).mul(leaf) }); made.set(key, m); return m;
  };
  // the soft patch on the ground where a tree's own shadow is missing (grown.js patch): an oval, darkest in the middle
  L.patch = () => {
    if (made.has('patch')) return made.get('patch'); const m = new THREE.MeshBasicNodeMaterial(); m.name = 'shade of far trees'; m.side = THREE.DoubleSide; m.forceSinglePass = true; m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4;
    // (a little nearer along the line from the eye: it is seen where it lies, and no bump of the ground comes through it)
    const to = cameraPosition.sub(positionGeometry), far = to.length(); m.positionNode = positionGeometry.add(to.mul(float(0.25).div(far.max(0.5)).add(0.004)));
    const v = varying(attribute('mark', 'vec3')); m.colorNode = vec4(0, 0, 0, 1); m.opacityNode = smoothstep(0.30, 1.0, v.xy.length()).oneMinus().mul(v.z); made.set('patch', m); return m;
  };
  L.wood = (S, bark) => {
    const key = 'wood:' + S.id; if (made.has(key)) return made.get(key); const m = cheap ? new THREE.MeshLambertNodeMaterial() : new THREE.MeshStandardNodeMaterial(), look = attribute('look', 'vec4'), tone = attribute('tone', 'vec4'), more = attribute('more', 'vec4'); m.name = 'bark'; m.positionNode = place(S, false);
    const at = varying(look), held = varying(vec4(tone.rgb, more.x)), two = varying(vec2(more.z, smoothstep(0.02, 0.06, attribute('flex', 'vec4').y))), mark = two.x, kind = at.w.mul(KIND), green = smoothstep(2.5, 2.9, kind), stone = smoothstep(1.5, 1.9, kind).mul(green.oneMinus()), frame = smoothstep(0.5, 0.9, kind).mul(smoothstep(1.1, 1.5, kind).oneMinus()), shade = held.rgb; let col = vec3(0.115, 0.092, 0.075), rough = float(0.88), high = float(0.5);
    if (bark) {
      const A = pictureOf(bark.colour), B = pictureOf(bark.relief, false); sheets.set(key, A); sheets.set(key + ':r', B); const a = texture(A, uv()), b = texture(B, uv()); high = a.a; rough = b.b; if (!cheap) m.normalNode = normalMap(vec3(b.rg, 1), vec2(stone.mul(-0.75).add(1)));
      // at a fork two barks meet that do not run the same way: there the grain is let go, down to the bark's own even colour
      const e = bark.colour.levels.at(-1).data, lin = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; col = mix(a.rgb, three([lin(e[0]), lin(e[1]), lin(e[2])]).mul(0.92), smoothstep(0.35, 0.95, at.x).mul(0.55)).mul(shade);
    } else col = mix(col.mul(shade), vec3(0.115, 0.185, 0.045), green);
    col = mix(col, vec3(0.17, 0.135, 0.10).mul(high.mul(0.9).add(0.45)), frame);
    // a stone's own: grey, clouded and speckled, with pale rings of lichen
    { const w = positionWorld, p = w.xz.add(w.y.mul(0.83)), n1 = vnoise(p.mul(2.3)), n2 = vnoise(p.mul(13).add(w.y.mul(5))), n3 = vnoise(p.mul(47).add(w.y.mul(31))); col = mix(col, mix(vec3(0.145, 0.142, 0.135), vec3(0.285, 0.275, 0.255), n1.mul(0.55).add(n2.mul(0.3)).add(n3.mul(0.25))).mul(mix(vec3(1), vec3(1.25, 1.3, 1.02), smoothstep(0.62, 0.7, vnoise(p.mul(5).add(9))))), stone); }
    col = mix(col, vec3(0.05, 0.075, 0.02), at.z); col = col.mul(mix(float(1), float(0.56), wet)); rough = float(rough).mul(wet.mul(-0.42).add(1)); col = mix(col, SNOW, frost.mul(normalWorld.y.mul(0.18).add(0.22))); col = mix(col, SNOW, U.snow.mul(0.92).mul(smoothstep(0.45, 0.8, normalWorld.y)));
    m.colorNode = vec4(mix(marked(col, mark), CLAY, U.clay), 1); m.emissiveNode = MARK.mul(mark).mul(0.08); if (cheap) m.setupEnvironment = () => null; else { m.roughnessNode = rough; m.metalnessNode = float(0); m.aoNode = clamp(at.y, 0, 1); }
    // (a limb right before the eye gives way as leaves do; a trunk does not)
    if (!o.soft) { const f = held.w, near = mix(float(1), smoothstep(0.5, 1.5, positionView.length()).mul(sight(positionWorld)), two.y); m.maskShadowNode = crossfade(f); m.maskNode = crossfade(select(f.greaterThanEqual(0), f.mul(near), f.add(1).mul(near).sub(1))); }
    made.set(key, m); return m;
  };
  // each frame, before anything is drawn
  L.update = () => {
    was.value = last; last = U.time.value; count = (count + 1) % 64; tick.value = count; const w = E.wind || {}, on = (id) => E.tech?.on(id) !== false; blow.value.set(w.x ?? 0.84, w.z ?? 0.54, w.power ?? 0.35); chance.value = (E.tier === 'high' || E.tier === 'ultra') && !(E.look.ink > 0.01) ? 0.45 : 0; cutting.value = on('cutout') ? 1 : 0; glowing.value = on('translucency') ? 1 : 0;
    { const K = E.look || {}, W = E.weather || {}, c = (v) => Math.max(0, Math.min(1, v || 0)); rain.value = c(K.rain ?? (W.kind === 'rain' ? W.amount : 0)); wet.value = c(K.wet ?? W.wet); frost.value = c(K.frost); heavy.value = wet.value * 0.5 + U.snow.value * 0.9 + frost.value * 0.3; }      // (E.weather, life.js: how hard it rains and how wet things have become by now; how white, by look.snow. look.rain, look.wet and look.frost, 0 to 1, say otherwise where a world has them)
    crisp.value = (E.tier === 'high' || E.tier === 'ultra') && !(E.look.ink > 0.01) && !(E.look.motion > 0.01) ? 1 : 0; { const d = E.rig && E.three.sky.sun ? [E.three.sky.sun.position.x - E.three.sky.sun.target.position.x, E.three.sky.sun.position.y - E.three.sky.sun.target.position.y, E.three.sky.sun.position.z - E.three.sky.sun.target.position.z] : E.three.sky.dir || [0, 1, 0], l = Math.hypot(d[0], d[1], d[2]) || 1; sunward.value.set(d[0] / l, d[1] / l, d[2] / l).multiplyScalar(0.15); }
    env.gain.value = scene.environmentIntensity ?? 1; if (env.on !== scene.environment) { env.on = scene.environment; for (const n of env.nodes) if (env.on) n.value = env.on; }
  };
  L.drop = (key) => { const m = made.get(key); if (!m) return; m.dispose(); made.delete(key); for (const k of [key, key + ':r', key + ':q']) { sheets.get(k)?.dispose(); sheets.delete(k); } };
  L.dispose = () => { for (const m of made.values()) m.dispose(); for (const t of sheets.values()) t.dispose(); made.clear(); sheets.clear(); env.nodes.length = 0; };
  return L;
}

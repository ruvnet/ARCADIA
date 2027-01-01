// The techniques a picture is made with, by name, each with a switch. A world says which of them it uses (its settings, its things);
// the switch is for whoever wants to see what one of them does, or what it costs on the device in front of them: off, the picture is
// drawn without it, and nothing in the world has changed. Every part of the engine that is one of these asks its switch.
//
//   E.tech.on('bloom')                  may it be drawn?      E.tech.used('bloom') -> does this world use it at all just now?
//   E.tech.set('bloom', false)          switched off, for this visit only      E.tech.listen((id, on) => ...)
//   E.tech.uses('bloom', () => bool)    said by whoever draws it (by each, where several do); what nobody has said is not in the list
//   ?off=bloom,ao                       switched off from the start
//
// One that is `fixed` is a choice of the world's, shown as in use or not: its switch does nothing.
// To add one: a line here, `uses` and `on` where it is drawn. A switch may take effect at the next frame (a uniform) or need the
// frame put together anew (pipeline.js listens for the ones in REBUILDS).
export const GROUPS = ['Light', 'Air', 'Water', 'Surface', 'Growth', 'Building', 'Particles', 'Physics', 'Finishing', 'Speed'];
export const TECHNIQUES = {
  shadows: { label: 'Soft shadows', group: 'Light', about: 'Shadows that are sharp where a thing touches the ground and soft further off.' },
  ao: { label: 'Ambient occlusion', group: 'Light', about: 'Corners and creases see less of the sky, and are darker.' },
  contact: { label: 'Contact shadows', group: 'Light', about: 'A soft dark patch under whoever and whatever stands there. On Low, where there is no ambient occlusion.' },
  ibl: { label: 'Image-based lighting', group: 'Light', about: 'Everything is lit by a picture of the sky round it.' },
  gi: { label: 'Global illumination', group: 'Light', about: 'Light that has bounced: a red wall reddens the floor beside it.' },
  lamps: { label: 'Lantern lighting', group: 'Light', about: 'Lanterns and lamps light what is round them, the nearest few at a time.' },
  shafts: { label: 'God rays', group: 'Air', about: 'Shafts of light where the sun comes through a gap into misty air.' },
  air: { label: 'Atmosphere', group: 'Air', about: 'A sky, a sun and a distance worked out from how light comes through air.' },
  clouds: { label: 'Volumetric clouds', group: 'Air', about: 'Clouds with depth, lit through themselves. One can fly into them.' },
  cloudshade: { label: 'Cloud shadows', group: 'Light', about: 'The shade clouds throw on the land, drifting with them.' },
  fog: { label: 'Height fog', group: 'Air', about: 'Mist that lies low and thins with height, and air that hides what is far off.' },
  wind: { label: 'Wind', group: 'Growth', about: 'Leaves, grass and cloth move with it.' },
  grass: { label: 'Instanced foliage', group: 'Growth', about: 'One blade drawn many thousand times, each in its own place and bend.' },
  weather: { label: 'Weather', group: 'Particles', about: 'Rain, snow, petals, leaves, fireflies or ash falling round whoever looks, over the whole world.' },
  particlewater: { label: 'Fluid simulation: water of drops', group: 'Particles', about: 'Tens of thousands of drops that push one another aside in a basin. On High and Ultra; elsewhere a sheet of water rises and slops.' },
  flow: { label: 'Fluid simulation: flowing sheets', group: 'Particles', about: 'Mist that parts for whoever walks through it, ink drawn out by the koi, wind that runs through tall grass.' },
  creatures: { label: 'Koi animation', group: 'Particles', about: 'Koi and other animals, bent by a wave that runs down their backs, each with its own coat and its own mind.' },
  breakers: { label: 'Breaking waves', group: 'Water', about: 'Waves that stand up, curl over and run in as white water. Off, the sea looks flat there; what floats still feels them.' },
  seafoam: { label: 'Foam left on the sea', group: 'Water', about: 'What a broken wave leaves behind it: foam that opens into a net and fades.' },
  wetband: { label: 'Wet where the water reaches', group: 'Water', about: 'Rock, wood and hulls are dark and shining as high as the water runs up them.' },
  strike: { label: 'White water on rock', group: 'Water', about: 'Where a swell runs against a rock that stands in the sea, white water is thrown up and the wind takes the spray.' },
  mirror: { label: 'Things mirrored in water', group: 'Water', about: 'What stands above the water is drawn again from below, small, and mirrored in it. On High and Ultra.' },
  particles: { label: 'Particle systems', group: 'Particles', about: 'Smoke, sparks, dust, snow: many small things, each with a life of its own.' },
  softparticles: { label: 'Soft particles', group: 'Particles', about: 'Smoke and mist fade where they meet a wall or a floor, with no hard line.' },
  spray: { label: 'Water spray', group: 'Particles', about: 'Drops thrown up by a fall, a splash, the rain.' },
  fallmist: { label: 'Waterfall mist', group: 'Particles', about: 'The fine mist that rolls away from the foot of a fall.' },
  petals: { label: 'Falling petals', group: 'Particles', about: 'Petals and leaves that glide down, lie on the ground and float on water.' },
  fractal: { label: 'Fractal trees', group: 'Growth', about: 'Shoots that bear shoots by the same rule, smaller each time: the twigs of every grown tree.' },
  colonize: { label: 'Space colonization', group: 'Growth', about: 'Boughs that reach for the free light in a crown, each taking the place it gets to.' },
  blossoms: { label: 'Instanced blossoms', group: 'Growth', about: 'Clusters of blossom, leaves and needles, drawn for all trees of a kind in one go.' },
  cutout: { label: 'Alpha masking', group: 'Growth', about: 'Leaves are cut out of their cards by a picture that keeps its cover at every size.' },
  translucency: { label: 'Translucency', group: 'Growth', about: 'Light that comes through a leaf from behind.' },
  grooming: { label: 'Groomed grass', group: 'Growth', about: 'Mown, combed, trodden and sown where somebody has been over it with a brush.' },
  softground: { label: 'Ground that gives way', group: 'Growth', about: 'Snow, sand, clay and mud keep the marks of feet, wheels and whatever lies in them.' },
  trodden: { label: 'Trodden grass', group: 'Growth', about: 'Grass lies down under feet and wheels, and rises again.' },
  farGrass: { label: 'Far meadow', group: 'Growth', about: 'Beyond the last blades the ground wears the meadow\u2019s colour, its sheen and the wind crossing it.' },
  jolt: { label: 'Jolt physics', group: 'Physics', fixed: true, about: 'This world is moved by Jolt, not Rapier. A world\u2019s own choice (Physics, in its settings): it cannot be switched here.' },
  ragdolls: { label: 'Ragdolls', group: 'Physics', about: 'Somebody who is knocked down falls as a body does, and lies as they fell.' },
  softbodies: { label: 'Cloth and soft balls', group: 'Physics', about: 'Curtains, banners and soft balls give way. Off, a cloth hangs still and a ball is firm.' },
  grammar: { label: 'Shape grammar', group: 'Building', about: 'Houses put together by rules, from the lot down to the last board. Off, each is only its bulk.' },
  fine: { label: 'High-poly geometry', group: 'Building', about: 'Close by, every tile, peg and planed edge of a building is there.' },
  pieces: { label: 'Geometry instancing', group: 'Building', about: 'Tiles, bricks and balusters: each made once and drawn in a thousand places. Off, every one is a copy.' },
  dressing: { label: 'World dressing', group: 'Building', about: 'What lies about a place because people live there: barrels, brooms, washing, leaves.' },
  bloom: { label: 'Bloom', group: 'Finishing', about: 'Bright things spill a little light round them, as in an eye or a lens.' },
  dof: { label: 'Depth of field', group: 'Finishing', about: 'What is out of focus is soft.' },
  motion: { label: 'Motion blur', group: 'Finishing', about: 'What moves while the shutter is open is drawn out along its way.' },
  grade: { label: 'Colour grade', group: 'Finishing', about: 'The colours of the finished picture, set as a colourist sets them.' },
  culling: { label: 'View culling', group: 'Speed', about: 'What is out of the camera\u2019s view is not drawn. It is still there, and comes back when the camera turns.' },
  occlusion: { label: 'Hidden-object culling', group: 'Speed', about: 'What stands behind a wall, a house or a hill is not drawn.' },
  distance: { label: 'Distance culling', group: 'Speed', about: 'What is so far off that it would cover a pixel or two is not drawn.' },
  thrift: { label: 'Thrifty shadows', group: 'Speed', about: 'The shadows of things that stand still are drawn once and kept.' },
  instances: { label: 'Instancing', group: 'Speed', about: 'Things of one kind are handed over in one go, with a list of where each stands, and what stands still is laid together.' },
  lod: { label: 'Levels of detail', group: 'Speed', about: 'What stands far off is drawn with fewer triangles: always with an error smaller than a pixel.' },
  streaming: { label: 'Chunk streaming', group: 'Speed', about: 'Of a big world only what lies within reach is there. The rest is put away, square by square, and fetched back in time.' },
  lens: { label: 'Grain and dark corners', group: 'Finishing', about: 'The last of the film: a breath of grain, a little darkness at the edge.' },
};
export const REBUILDS = new Set(['ao', 'shafts', 'bloom', 'dof', 'motion', 'grade', 'lens']);

export function createSwitches(off = []) {
  const down = new Set(off.filter((id) => TECHNIQUES[id] && !TECHNIQUES[id].fixed)), use = new Map(), ears = new Set();
  return {
    on: (id) => !down.has(id), used: (id) => { try { return !!use.get(id)?.(); } catch { return false; } }, known: () => Object.keys(TECHNIQUES).filter((id) => use.has(id)), off: () => [...down],
    set(id, on) { if (!TECHNIQUES[id] || TECHNIQUES[id].fixed || on === !down.has(id)) return; if (on) down.delete(id); else down.add(id); for (const f of ears) f(id, on); },
    uses(id, fn) { if (!TECHNIQUES[id]) throw new Error(`no technique called "${id}"`); const was = use.get(id); use.set(id, was ? () => was() || fn() : fn); }, listen(fn) { ears.add(fn); return () => ears.delete(fn); },
  };
}

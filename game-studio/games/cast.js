// Who plays a part. The people who came as a surface with pictures of their own (assets/people, named in the manifest) where this
// build has them; else one of Kawabe's, so that a world is whole whatever the catalogue holds.
//   cast(cat, 'fisherman', { role: 'merchant', hue: 3, act: 'wave' })   -> { kind, p } to spread into an entity
export const cast = (cat, id, else_ = {}, kind = 'figure:villager') => {
  const k = cat.kinds['figure:' + id]; if (!k?.person) return { kind, p: else_ };
  return { kind: 'figure:' + id, p: else_.act ? { act: else_.act } : {} };
};

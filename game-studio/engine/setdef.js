// What physics is told about a baked set (render/set.js draws it): one fixed body of many parts, from the list its builder wrote
// (boxes, upright cylinders, hulls). It is kept apart from the drawing so that a world can be played with no screen (sim.js) on
// exactly the ground the screen shows: the manifest carries the same list for that.
export function setDef(info, name) {
  const parts = (info.colliders || []).map((c) => c.type === 'hull' ? { type: 'hulls', hulls: [c.points.flat()], volumes: [1] } : c.type === 'cylinder' ? { type: 'cylinder', axis: 'y', halfHeight: c.halfHeight, radius: c.radius, center: c.center } : { type: 'box', half: c.half, center: c.center });
  const b = info.bounds, size = b ? [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]] : [10, 4, 10];
  return { label: info.label || name, size, mass: 1, friction: 0.9, restitution: 0.05, collider: { type: 'multi', parts } };
}

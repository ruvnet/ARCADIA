// Arcadia's modelling core: a model is a small document of simple shapes combined with booleans and blends; this library turns it
// into a mesh with a collider, quickly enough to edit by touch. No dependencies; the same files run in a browser and in Node.
//   model.js    the document: schema, catalog, checks, and the store of undoable commands
//   build.js    document -> { mesh, def, bounds, stats, problems }, all at once or in slices; picking by ray
//   sdf.js, prims.js   the shapes as distance functions, and the document compiled into one field
//   grid.js, mesher.js the field made into a mesh that keeps its sharp edges (dual contouring)
//   skin.js     which bones each vertex follows;   collider.js  what the physics is told;   export.js  OBJ and GLB
//   samples.js  models to start from
export { SCHEMA, KINDS, MODS, FIELDS, SETTINGS, LIMITS, BONES, catalog, newModel, shapeDefaults, normalizeShape, repairModel, validateModel, createModelStore, summarize, fit, clone } from './model.js';
export { buildModel, buildModelAsync, buildSteps, pickShape } from './build.js';
export { compileModel, evalDist, FINISHES, FINISH_NAMES, OPS, hexToLinear } from './sdf.js';
export { skin, chains } from './skin.js';
export { makeCollider, quickHull, meshVolume } from './collider.js';
export { toOBJ, toGLB } from './export.js';
export { SAMPLES, sample, humanoidFor, STANDARD_JOINTS } from './samples.js';
export { releaseScratch } from './grid.js';

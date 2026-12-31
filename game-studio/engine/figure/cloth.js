// The colour a person's clothes were made in, as a world file writes colours. (On its own, so that the catalogue can say it without
// loading anything that draws.)
export const clothColor = (cloth) => cloth.mean.map((v) => Math.round(Math.pow(Math.max(0, v), 1 / 2.2) * 1000) / 1000);

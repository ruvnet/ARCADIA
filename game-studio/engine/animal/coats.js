// The coats an animal can wear, as a world file writes colours (0 to 1). An animal is made in one coat; the others are dyed over it, its
// shading kept: the coat itself, the lower legs, and mane and tail each have a colour. (Kept on its own, so that the catalogue can say
// which there are without loading anything that draws.)
export const COATS = {
  'as made': null,
  chestnut: { coat: [0.60, 0.31, 0.16], legs: [0.50, 0.27, 0.15], hair: [0.62, 0.36, 0.20] },
  black: { coat: [0.135, 0.125, 0.125], legs: [0.10, 0.095, 0.10], hair: [0.10, 0.095, 0.10] },
  grey: { coat: [0.70, 0.69, 0.68], legs: [0.41, 0.40, 0.395], hair: [0.72, 0.715, 0.70] },
  palomino: { coat: [0.75, 0.59, 0.39], legs: [0.74, 0.60, 0.43], hair: [0.91, 0.87, 0.77] },
};
export const COAT_IDS = Object.keys(COATS);

/** The sizes that a board is shown at by key or by button. */
const STEPS = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];

/** The next size up or down. */
export const stepFrom = (scale: number, way: "in" | "out"): number =>
  (way === "in" ? STEPS.find((step) => step > scale * 1.001) : STEPS.findLast((step) => step < scale * 0.999)) ?? scale;

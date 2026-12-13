/** The sizes that a board is shown at by key or by button. */
const STEPS = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];

const STEP: Readonly<Record<"in" | "out", (scale: number) => number | undefined>> = {
  in: (scale) => STEPS.find((step) => step > scale * 1.001),
  out: (scale) => STEPS.findLast((step) => step < scale * 0.999),
};

/** The next size up or down. */
export const stepFrom = (scale: number, way: "in" | "out"): number => STEP[way](scale) ?? scale;

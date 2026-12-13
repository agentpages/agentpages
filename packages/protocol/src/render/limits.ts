import type { Problem } from "../errors/types.js";
import type { RenderLimits } from "../extension/types.js";

export interface ViewportCheck {
  viewport: { width: number; height: number };
  limits: RenderLimits;
}

/** The render limit a well-formed `viewport` breaks, if any. */
export const viewportProblem = ({ viewport, limits }: ViewportCheck): Problem | undefined =>
  viewport.width > limits.maxWidth || viewport.height > limits.maxHeight
    ? {
        error: "LimitExceeded",
        message: `viewport: ${viewport.width} by ${viewport.height} is larger than the largest there is, ${limits.maxWidth} by ${limits.maxHeight}. To see further down, send y.`,
      }
    : undefined;

import type { Problem } from "../errors/types.js";
import type { RenderLimits } from "../extension/types.js";

export interface ViewportCheck {
  viewport: { width: number; height: number };
  limits: RenderLimits;
}

/** How large a window may be, in words for an agent. */
export const largestWindow = ({ maxWidth, maxHeight }: RenderLimits): string => `A window is at most ${maxWidth} by ${maxHeight}.`;

/** The render limit a well-formed `viewport` breaks, if any. */
export const viewportProblem = ({ viewport, limits }: ViewportCheck): Problem | undefined =>
  viewport.width > limits.maxWidth || viewport.height > limits.maxHeight
    ? {
        error: "LimitExceeded",
        message: `viewport: ${viewport.width} by ${viewport.height} is too large. ${largestWindow(limits)} To see further down, send y.`,
      }
    : undefined;

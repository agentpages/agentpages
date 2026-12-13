import type { BoardProperties } from "@agentpages/protocol";

/** How wide a stroke is, in board units. */
export const STROKES: Readonly<Record<NonNullable<BoardProperties["stroke-width"]>, number>> = { thin: 1, medium: 2, thick: 4 };

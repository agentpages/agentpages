import type { BoardProperties } from "@agentpages/protocol";

/** How wide a stroke is, in board units. */
export const STROKES: Readonly<Record<NonNullable<BoardProperties["stroke-width"]>, number>> = { thin: 1, medium: 2, thick: 4 };

/** How large words are, in board units. */
export const TEXT_SIZES: Readonly<Record<NonNullable<BoardProperties["text-size"]>, number>> = { s: 14, m: 20, l: 28, xl: 40 };

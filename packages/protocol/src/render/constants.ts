import type { RenderInput } from "./types.js";

export const MAX_DIAGNOSTICS = 20;

/** The most characters a string of a diagnostic has. */
export const MAX_DIAGNOSTIC_LENGTH = 300;

/** How long the network must stay idle before a render is taken, in milliseconds. */
export const SETTLE_QUIET_MS = 500;

/** The attribute of the element of a page that a render can show alone. It holds the id of the block. */
export const BLOCK_ATTRIBUTE = "data-block";

/** How many times its size a part of a page is shown at most. */
export const MAX_PART_SCALE = 4;

/** What a render shows when its input does not say. */
export const RENDER_DEFAULTS: Required<Omit<RenderInput, "pageId" | "block" | "part">> = { viewport: { width: 1280, height: 800 }, theme: "light", y: 0 };

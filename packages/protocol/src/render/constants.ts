import type { RenderInput } from "./types.js";

export const MAX_DIAGNOSTICS = 20;

/** The most characters a string of a diagnostic has. */
export const MAX_DIAGNOSTIC_LENGTH = 300;

/** How long the network must stay idle before a render is taken, in milliseconds. */
export const SETTLE_QUIET_MS = 500;

/** What a render shows when its input does not say. */
export const RENDER_DEFAULTS: Required<Omit<RenderInput, "pageId" | "part">> = { viewport: { width: 1280, height: 800 }, theme: "light", y: 0 };

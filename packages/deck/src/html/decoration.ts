import type { StyleName } from "../properties/styles.js";

/** The line under words. Elements in the one that has it cannot take it away. */
export const DECORATION: readonly StyleName[] = ["text-decoration", "text-decoration-color", "text-decoration-thickness"];

export const isDecoration = (name: string): name is StyleName => DECORATION.some((one) => one === name);

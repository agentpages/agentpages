const BULLETS = ["•", "◦", "▪"];

const NUMBERS = ["decimal", "lower-alpha", "lower-roman"];

/** How many depths look different. */
const DEPTHS = 24;

const rulesOf = (depth: number): string => `
[data-depth="${depth}"] { --depth: ${depth}; --marker: "${BULLETS[depth % 3]}"; counter-reset: at${depth} at${depth + 1} }
[data-depth="${depth}"][data-kind="ordered"] { --marker: counter(at${depth}, ${NUMBERS[depth % 3]}) "."; counter-reset: at${depth + 1}; counter-increment: at${depth} }`;

/**
 * The CSS of blocks at each depth: `--depth`, and as `--marker` what is before a list item. Blocks are siblings, however
 * they are nested, so items count in a counter for each depth: any block ends the lists that are deeper, and one that
 * is not an ordered item ends the list at its own depth too.
 */
export const DEPTH_STYLES: string = Array.from({ length: DEPTHS }, (_each, depth) => rulesOf(depth)).join("");

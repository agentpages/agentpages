import type { Node } from "prosemirror-model";
import { entriesOf } from "./flat.js";
import type { Cover } from "./schema.js";
import { coversOf } from "./spans.js";
import { BARE, bytesOf } from "./writing.js";

/** At most how many bytes it takes to say which spans something has. */
export const bytesOfCovers = (covers: readonly Cover[]): number => covers.reduce((sum, { kind, fields }) => sum + BARE + bytesOf([kind, fields]), 0);

/** At most how many bytes the marker of a block takes, with what it says beside the letters, such as a caption. */
const bytesOfMarker = (node: Node): number => BARE + bytesOf(entriesOf(node));

/** The same with the spans that the marker has. */
export const bytesOfSpanned = (node: Node): number => bytesOfMarker(node) + bytesOfCovers(coversOf(node));

/** The most bytes of a marker that no change can cut: what it says, or what one suggestion would have it say. */
export const uncutOf = (node: Node): number => coversOf(node).reduce((most, cover) => Math.max(most, bytesOfCovers([cover])), bytesOfMarker(node));

import { type Entries, inRoot } from "../entries/entries.js";
import { NAME, type Rules } from "../properties/attributes.js";
import { attributeFault } from "../properties/check.js";
import { fitting } from "../properties/fitting.js";
import { oneOf } from "../properties/rule.js";
import { ID, type DocumentLayout } from "../things/things.js";

/** What a deck is, beside its slides and its theme. */
export interface DeckAttributes {
  title?: string;
  /** The canvas: 1920 × 1080 px or 1440 × 1080 px. */
  size?: "16:9" | "4:3";
  /** The id of the slide that stands for the deck. */
  cover?: string;
}

/** The root of what a deck is. */
export const DECK = "deck";

const ATTRIBUTES: Rules<DeckAttributes> = { title: NAME, size: oneOf("16:9", "4:3"), cover: ID };

const OF_DECK = ["title", "size", "cover"] as const;

export const readAttributes = (entries: Entries): DeckAttributes => fitting<DeckAttributes>({ names: OF_DECK, rules: ATTRIBUTES, held: inRoot(entries, DECK) });

/** How a document holds what a deck is. */
export const attributesLayout: DocumentLayout["values"] = new Map([[DECK, (write) => attributeFault({ names: OF_DECK, rules: ATTRIBUTES }, write)]]);

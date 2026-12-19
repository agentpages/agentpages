import { readdirSync, readFileSync } from "node:fs";

const folder = new URL("../decks/", import.meta.url);

/** The decks that models made without knowing of this reader, by name. */
export const decks: readonly (readonly [name: string, html: string])[] = readdirSync(folder).map((file) => [file.replace(".html", ""), readFileSync(new URL(file, folder), "utf8")]);

/** The HTML of one of them. */
export const deckOf = (name: string): string => readFileSync(new URL(`${name}.html`, folder), "utf8");

const REFUSED = new Set(["p2f", "p3f", "p6f"]);

/** Those of which a slide can keep everything. */
export const keptDecks = decks.filter(([name]) => !REFUSED.has(name));

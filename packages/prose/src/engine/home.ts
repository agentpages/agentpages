import * as Y from "yjs";
import { entriesOf, lengthOf, type Run } from "../model/flat.js";
import { named, type Naming } from "../model/ids.js";
import { schema } from "../model/schema.js";
import { quoted } from "../model/text.js";

const homed = (words: string): string => `Words that no block of text held were given a paragraph: ${quoted(words)}`;

const wordsOf = ({ ops }: Run): string => ops.map(({ insert }) => (typeof insert === "string" ? insert : "")).join("");

/** Gives letters that no marker of a block of text ends a paragraph, from the last to the first, and says so. */
export const home = (text: Y.Text, [runs, naming]: [readonly Run[], Naming]): string[] => {
  const homeless = runs.filter(({ marker }) => marker === null).toReversed();
  for (const run of homeless) text.insertEmbed(run.start + lengthOf(run.ops), new Y.Map(entriesOf(schema.nodes.textblock.create({ id: named(naming) }))));
  return homeless.toReversed().map(wordsOf).map(homed);
};

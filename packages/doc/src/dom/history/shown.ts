import { type Chip, CHIPS, TEXT, Unreadable } from "@agentpages/prose";
import { type DOMOutputSpec, DOMSerializer } from "prosemirror-model";
import * as Y from "yjs";
import type { Names } from "../../shelf/shelf.js";
import { shownAs } from "../chips/labels.js";
import { documentOf } from "../live/binding.js";
import { schema } from "../schema/schema.js";

/** The text a revision left, as it shows, with chips under the names there are now. Null when this editor cannot show it. */
export const shown = (state: Uint8Array | null, names: Names): Node | null => {
  const body = new Y.Doc();
  if (state !== null) Y.applyUpdate(body, state);
  const doc = documentOf(body.getText(TEXT));
  if (doc instanceof Unreadable) return null;
  const { nodes, marks } = DOMSerializer.fromSchema(schema);
  const chips = Object.fromEntries(CHIPS.map((name): [string, (chip: Chip["node"]) => DOMOutputSpec] => [name, (chip) => ["span", shownAs(chip, names)]]));
  return new DOMSerializer({ ...nodes, ...chips }, marks).serializeFragment(doc.content);
};

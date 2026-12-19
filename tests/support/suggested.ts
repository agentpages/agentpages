import { blocksIn, proposed, schema } from "@agentpages/prose";
import type { LiveAuthor } from "@agentpages/protocol";
import { Transform } from "prosemirror-transform";
import type * as Y from "yjs";
import { writeEdit } from "./body.ts";
import { counting } from "./prose.ts";
import { doneBy, type Kept } from "./prose-live.ts";

export const ANN = { id: "v-ann", name: "Ann" };

export const BEN = { id: "v-ben", name: "Ben" };

export type Edit = (edit: Transform) => Transform;

export const docOf = (text: Y.Text): Transform => new Transform(schema.node("doc", null, blocksIn(text)));

/** What an editor sends that writes a suggestion in someone's name. */
export const suggesting = (document: Kept, [s, by, change]: [string, LiveAuthor, Edit]): Uint8Array =>
  doneBy(document, (text) => { writeEdit(text, proposed(change(docOf(text)), { by: { s, ...by }, random: counting() }).edit); });

import { BODY, depthOf, MAIN } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { EditorState } from "prosemirror-state";
import type { EditorProps } from "prosemirror-view";
import { clickOn } from "./clicks.js";
import { linkViews } from "./links.js";
import { pasting } from "./paste/paste.js";
import { isParagraph } from "./schema/blocks.js";
import { schema } from "./schema/schema.js";

/** Whether a document is one empty paragraph. */
const isBlank = (doc: Node): boolean => doc.content.size === 2 && isParagraph(doc.child(0)) && depthOf(doc.child(0)) === 0;

const attributesOf = ({ doc }: EditorState): Record<string, string> => ({
  role: "textbox",
  "aria-multiline": "true",
  "aria-label": "Document",
  "data-agentpages-doc": `${BODY}/${MAIN}`,
  ...(isBlank(doc) ? { "data-empty": "true" } : {}),
});

/** The height of the bar above the document, which stays in sight while the rest scrolls. */
const BAR = 44;

const AROUND = { left: 5, right: 5, bottom: 5 };

/** How every editor looks and is used. */
export const PROPS: EditorProps = {
  scrollMargin: { ...AROUND, top: BAR + 5 },
  scrollThreshold: { left: 0, right: 0, bottom: 0, top: BAR },
  ...pasting,
  attributes: attributesOf,
  handleDOMEvents: { click: clickOn },
};

/** What can be done in an editor in which a person can type, or cannot. */
export const typing = (typable: boolean): EditorProps => ({ editable: () => typable, nodeViews: linkViews(typable) });

/** What an editor shows before its document was read. */
export const blank = (): EditorState => EditorState.create({ schema });

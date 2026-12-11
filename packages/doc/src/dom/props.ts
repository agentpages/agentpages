import { BODY, depthOf, MAIN } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import type { EditorProps } from "prosemirror-view";
import { clickBox } from "./checkbox.js";
import { pasting } from "./paste/paste.js";
import { isParagraph } from "./schema/blocks.js";

const isBlank = (doc: Node): boolean => doc.children.length === 1 && doc.children.every((block) => isParagraph(block) && depthOf(block) === 0 && block.childCount === 0);

const attributesOf = ({ doc }: EditorState): Record<string, string> => ({
  role: "textbox",
  "aria-multiline": "true",
  "aria-label": "Document",
  "data-agentpages-doc": `${BODY}/${MAIN}`,
  ...(isBlank(doc) ? { "data-empty": "true" } : {}),
});

/** How every editor looks and is used. */
export const PROPS: EditorProps = {
  ...pasting,
  attributes: attributesOf,
  handleDOMEvents: { click: clickBox },
  handleKeyDown: ({ dom }, { key }) => {
    if (key === "Escape") dom.blur();
    return key === "Escape";
  },
};

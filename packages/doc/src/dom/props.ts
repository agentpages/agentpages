import { BODY, depthOf, MAIN } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { EditorState } from "prosemirror-state";
import type { EditorProps } from "prosemirror-view";
import { clickBox } from "./checkbox.js";
import { linkViews, openingLinks } from "./links.js";
import { pasting } from "./paste/paste.js";
import { isParagraph } from "./schema/blocks.js";
import { schema } from "./schema/schema.js";

const isBlank = (doc: Node): boolean => doc.children.length === 1 && doc.children.every((block) => isParagraph(block) && depthOf(block) === 0 && block.childCount === 0);

const attributesOf = ({ doc }: EditorState): Record<string, string> => ({
  role: "textbox",
  "aria-multiline": "true",
  "aria-label": "Document",
  "data-agentpages-doc": `${BODY}/${MAIN}`,
  ...(isBlank(doc) ? { "data-empty": "true" } : {}),
});

/** How an editor looks and is used, with what opens the links that are clicked. */
export const propsOf = (openLink: (url: string) => void): EditorProps => {
  const links = openingLinks(openLink);
  return {
    ...pasting,
    attributes: attributesOf,
    handleDOMEvents: {
      mousedown: links.mousedown,
      click: (view, event) => {
        if (!clickBox(view, event)) links.click(view, event);
      },
    },
    handleKeyDown: ({ dom }, { key }) => {
      if (key === "Escape") dom.blur();
      return key === "Escape";
    },
  };
};

/** What can be done in an editor in which a person can type, or cannot. */
export const typing = (typable: boolean): EditorProps => ({ editable: () => typable, nodeViews: linkViews(typable) });

/** What an editor shows before its document was read. */
export const blank = (): EditorState => EditorState.create({ schema });

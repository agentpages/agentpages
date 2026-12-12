import { isKind } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { attrsOf, blocksOf, type Placed } from "../schema/blocks.js";

const DEEPEST = 3;

const levelOf = ({ node }: Placed): number => Number(node.attrs.level);

/** The headings that a table of contents lists: not the title at the start, nor the small ones. */
const headingsIn = (doc: Node): Placed[] =>
  blocksOf(doc).filter((block, at) => isKind(block.node, "heading") && levelOf(block) <= DEEPEST && block.node.textContent !== "" && (at > 0 || levelOf(block) > 1));

const entryOf = (heading: Placed, highest: number): HTMLElement => {
  const entry = document.createElement("a");
  entry.href = `#${String(attrsOf(heading.node).id)}`;
  entry.textContent = heading.node.textContent;
  entry.dataset.level = String(levelOf(heading) - highest);
  return entry;
};

const fill = ({ dom, state: { doc } }: EditorView): void => {
  const lists = dom.querySelectorAll("nav");
  if (lists.length === 0) return;
  const headings = headingsIn(doc);
  const highest = Math.min(...headings.map(levelOf));
  lists.forEach((list) => {
    const entries = headings.map((heading) => entryOf(heading, highest));
    const isSame = list.childElementCount === entries.length && entries.every((entry, at) => list.children[at]?.isEqualNode(entry) === true);
    if (!isSame) list.replaceChildren(...entries);
  });
};

/** Keeps every table of contents the list of the headings there are. */
export const contents = (): Plugin =>
  new Plugin({
    view: (view) => {
      fill(view);
      return { update: fill };
    },
  });

import type { DocAttrs, DocKind, DocLook, DocOp } from "@agentpages/protocol";
import type { Attrs, Node } from "prosemirror-model";
import { type Block, blocksOf, idOf } from "../model/places.js";
import { Refused } from "../model/refusal.js";
import { MAX_START } from "../model/schema.js";
import type { OpChange } from "./change.js";
import { hitOf, namedIn } from "./target.js";

export type SetOp = Extract<DocOp, { op: "set" }>;

export const wrong = (message: string): Refused => new Refused("wrong_target", { message });

/** What a block has that is of no kind in particular. */
const PLAIN: Attrs = { level: 1, checked: false, start: null, language: "" };

/** The kind that an attribute is of, for a block that is made one by it. */
const kindIn = ({ kind, level, checked, start, language }: DocAttrs): DocKind | undefined => {
  const meant: [unknown, DocKind][] = [
    [level, "heading"],
    [checked, "check"],
    [start, "ordered"],
    [language, "code"],
  ];
  return kind ?? meant.find(([value]) => value !== undefined)?.[1];
};

/** The attributes a block gets. Only the first of a numbered list starts at a number. */
const attrsFor = (attrs: DocAttrs, { node, isFirst }: { node: Node; isFirst: boolean }): Attrs => {
  const kind: unknown = kindIn(attrs) ?? node.attrs.kind;
  const start = attrs.start === undefined ? {} : { start: isFirst ? Math.min(attrs.start, MAX_START) : null };
  const align = attrs.align === "left" ? { align: null } : {};
  return { ...(kind === node.attrs.kind ? {} : PLAIN), ...attrs, kind, ...start, ...align };
};

const textsIn = (doc: Node, op: SetOp): Block[] => {
  const blocks = blocksOf(doc);
  if ("root" in op.target) throw wrong("Of `root` you can set `font`, `headingFont` and `width`. Send the ids of the blocks to set the rest.");
  const named = "find" in op.target ? [hitOf(blocks, op.target).block] : namedIn(blocks, op.target.blocks);
  const other = named.find(({ node }) => !node.isTextblock);
  if (other !== undefined) throw wrong(`Block ${idOf(other.node)} is a ${other.node.type.name}, not text.`);
  return named;
};

/** A change of the attributes of whole blocks, and of no word. */
export const attrsChange = (named: readonly Block[], attrsOf: (block: Block, at: number) => Attrs): OpChange => ({
  reach: named.map(({ pos }) => ({ from: pos, to: pos + 1 })),
  splices: [],
  notices: [],
  restyle: (edit) => {
    for (const [at, block] of named.entries()) {
      for (const [name, value] of Object.entries<unknown>(attrsOf(block, at))) edit.setNodeAttribute(block.pos, name, value);
    }
  },
});

const blocksSet = (doc: Node, { op, attrs }: { op: SetOp; attrs: DocAttrs }): OpChange =>
  attrsChange(textsIn(doc, op), ({ node }, at) => attrsFor(attrs, { node, isFirst: at === 0 }));

const NONE: readonly never[] = [];

const rootSet = (op: SetOp, look: DocLook): OpChange => {
  if (!("root" in op.target)) throw wrong("`font`, `headingFont` and `width` are of the whole document. Send them with the target { \"root\": true }.");
  return {
    reach: NONE,
    splices: NONE,
    notices: NONE,
    restyle: (edit) => {
      for (const [name, value] of Object.entries(look)) edit.setDocAttribute(name, value);
    },
  };
};

/** What a set does: it changes what blocks are, or how the document looks, and no word. */
export const set = (doc: Node, { op, target, ...asked }: SetOp): OpChange => {
  const { font, headingFont, width, ...attrs } = asked;
  const look = Object.fromEntries(Object.entries({ font, headingFont, width }).filter(([, value]) => value !== undefined));
  const isLook = Object.keys(look).length > 0;
  if (isLook && Object.keys(attrs).length > 0) throw wrong("Set what blocks are and how the document looks with an op each.");
  return isLook ? rootSet({ op, target }, look) : blocksSet(doc, { op: { op, target }, attrs });
};

import type { Node } from "prosemirror-model";
import { type Block, blocksOf } from "../model/places.js";
import { COLUMN_WIDTHS, schema } from "../model/schema.js";
import type { OpChange } from "./change.js";
import { type SetOp, wrong } from "./set.js";
import { namedIn } from "./target.js";

const KNOWN = new Set(["alt", "caption", "width", "align"]);

const [NARROWEST, WIDEST] = COLUMN_WIDTHS;

const isPicture = ({ node }: Block): boolean => node.type === schema.nodes.picture;

/** The pictures that a set names, or none when it names something else. */
export const picturesIn = (doc: Node, { target }: SetOp): Block[] => {
  const named = "blocks" in target && target.row === undefined && target.col === undefined ? namedIn(blocksOf(doc), target.blocks) : [];
  return named.length > 0 && named.every(isPicture) ? named : [];
};

const widthOf = (width: SetOp["width"]): number | undefined => {
  if (typeof width === "string") throw wrong("The `width` of a picture is a number of pixels.");
  return width === undefined ? undefined : Math.min(WIDEST, Math.max(NARROWEST, width));
};

/** Sets what pictures say, how wide they are and where they stand. */
export const picturesSet = (pictures: Block[], { op: _op, target: _target, ...asked }: SetOp): OpChange => {
  const stray = Object.keys(asked).find((name) => !KNOWN.has(name));
  if (stray !== undefined) throw wrong(`A picture has no \`${stray}\`. It has alt, caption, width and align.`);
  const width = widthOf(asked.width);
  const attrs = { ...asked, ...(width === undefined ? {} : { width }), ...(asked.align === "left" ? { align: null } : {}) };
  return {
    reach: pictures.map(({ pos }) => ({ from: pos, to: pos + 1 })),
    splices: [],
    notices: [],
    restyle: (edit) => {
      for (const { pos } of pictures) {
        for (const [name, value] of Object.entries<unknown>(attrs)) edit.setNodeAttribute(pos, name, value);
      }
    },
  };
};

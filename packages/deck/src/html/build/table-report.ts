import type { StyleName } from "../../properties/styles.js";
import { isInherited } from "../look/base.js";
import type { HtmlBox } from "./boxes.js";
import { WORD_LOOK } from "./marks.js";
import { reportAttributes } from "./attributes.js";
import { type HtmlMaking, refuseLook, reportLook, uncut } from "./making.js";

/** What a cell may look like, beside its words. */
const CELL_LOOK: readonly StyleName[] = [
  "text-align", "vertical-align", "padding-top", "padding-right", "padding-bottom", "padding-left",
  "border-top", "border-right", "border-bottom", "border-left", "width", "height", "background",
];

/** Whether a cell keeps a property. */
export const isOfCell = (name: StyleName): boolean => isInherited(name) || WORD_LOOK.includes(name) || CELL_LOOK.includes(name);

/** Whether an element is a cell of a table. */
export const isCell = ({ node: { tag } }: HtmlBox): boolean => tag === "th" || tag === "td";

/** Refuses what a cell, or a row of them, cannot have. */
export const reportCell = (making: HtmlMaking, box: HtmlBox): void => {
  const { node, look } = box;
  reportAttributes(making, { node, known: isCell(box) ? ["colspan", "rowspan", "width", "height", "scope"] : [] });
  reportLook(making, uncut(look));
  refuseLook(making, { box, code: "style_value", isKept: isOfCell, reasonOf: ({ name }) => `${name} on <${node.tag}> is not kept. A cell takes ${CELL_LOOK.join(", ")}, and what words take` });
};

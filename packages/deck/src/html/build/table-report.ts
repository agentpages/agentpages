import type { StyleName } from "../../properties/styles.js";
import { INITIAL, isInherited } from "../look/base.js";
import type { HtmlBox } from "./boxes.js";
import { WORD_LOOK } from "./marks.js";
import { reportAttributes } from "./attributes.js";
import { type HtmlMaking, reportLook } from "./making.js";

/** What a cell may look like, beside its words. */
const CELL_LOOK: readonly StyleName[] = [
  "text-align", "vertical-align", "padding-top", "padding-right", "padding-bottom", "padding-left",
  "border-top", "border-right", "border-bottom", "border-left", "width", "height", "background",
];

/** Whether a cell keeps a property. */
export const isOfCell = (name: StyleName): boolean => isInherited(name) || WORD_LOOK.includes(name) || CELL_LOOK.includes(name);

/** Refuses what a cell, or a row of them, cannot have. */
export const reportCell = (making: HtmlMaking, { node, look }: HtmlBox): void => {
  reportAttributes(making, { node, known: /^t[hd]$/u.test(node.tag) ? ["colspan", "rowspan", "width", "height", "scope"] : [] });
  reportLook(making, { look, without: ["overflow"] });
  for (const [name, { value, declaration }] of look.entries) {
    if (declaration === undefined || isOfCell(name) || value === INITIAL[name] || name === "display") continue;
    const { place, element, name: property } = declaration;
    const reason = `${property} on <${node.tag}> is not kept. A cell takes ${CELL_LOOK.join(", ")}, and what words take`;
    making.faults.add({ code: "style_value", place, element, property, reason });
  }
};

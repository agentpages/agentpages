import type { StyleName } from "../../properties/styles.js";
import { cut } from "../faults/faults.js";
import { INITIAL } from "../look/base.js";
import { reportAttributes } from "./attributes.js";
import type { HtmlBox } from "./boxes.js";
import { type HtmlMaking, reportLook } from "./making.js";

/** What makes a box of words, which no line of words has. */
const BOX_LOOK: readonly StyleName[] = [
  "padding-top", "padding-right", "padding-bottom", "padding-left", "border-top", "border-right", "border-bottom", "border-left",
  "box-shadow", "opacity", "filter", "mix-blend-mode", "vertical-align", "left", "top", "right", "bottom",
];

const AUTO = INITIAL["z-index"];

const reportLevel = ({ notices }: HtmlMaking, { node, look: { isPositioned, entries } }: HtmlBox): void => {
  const level = entries.get("z-index")?.value ?? AUTO;
  if (isPositioned && level !== AUTO) notices.add(`z-index on <${node.tag}> is left out: words in a line have no level. Put them in an element of their own.`);
};

/** Refuses what words in a line cannot have. */
export const reportWords = (making: HtmlMaking, box: HtmlBox): void => {
  reportLook(making, { look: box.look });
  reportLevel(making, box);
  reportAttributes(making, { node: box.node, known: box.node.tag === "a" ? ["href", "target", "rel"] : [] });
  for (const name of BOX_LOOK) {
    const entry = box.look.entries.get(name);
    if (entry === undefined || entry.value === INITIAL[name] || entry.declaration === undefined) continue;
    const { place, element, text, name: property } = entry.declaration;
    const reason = `${property}: ${cut(text)} makes a box of words in a line. Words take a colour, a font, a size, a weight, a spacing and a background. For a box, put it and the words beside it in a group with display: flex and a gap`;
    making.faults.add({ code: "words_box", place, element, property, reason });
  }
};

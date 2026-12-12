import type { Faults, HtmlFaultCode, Place } from "../faults/faults.js";
import { unknownReason, valueReason } from "../look/hints.js";
import { isIdle } from "../look/idle.js";
import type { Look, Misfit, Stray } from "../look/look.js";
import type { Styler } from "../look/styler.js";
import { textOfAll } from "../css/nodes.js";
import { type TagNode, tagText } from "../source/nodes.js";

/** What all that turns HTML into elements shares. */
export interface Making {
  styler: Styler;
  faults: Faults;
  notices: Set<string>;
  /** The ids of the files that a picture may show. */
  files: ReadonlySet<string>;
}

/** Refuses something about an element, where it starts or at one of its attributes. */
export const refuse = ({ faults }: Making, { node, code, reason, property, place }: { node: TagNode; code: HtmlFaultCode; reason: string; property?: string; place?: Place }): void => {
  faults.add({ code, place: place ?? node.attributes.get(property ?? "")?.place ?? node.place, element: tagText(node), reason, ...(property === undefined ? {} : { property }) });
};

const refuseMisfit = ({ faults }: Making, { name, message, code, declaration }: Misfit): void => {
  const reason = message === "" ? valueReason(name, declaration.text) : `${declaration.name}: ${message}`;
  faults.add({ code, place: declaration.place, element: declaration.element, property: declaration.name, reason });
};

const refuseStray = ({ faults }: Making, { name, parts, declaration }: Stray): void => {
  const reason = name === "display" ? valueReason(name, textOfAll(parts)) : unknownReason(name);
  faults.add({ code: name === "display" ? "style_value" : "style_unknown", place: declaration.place, element: declaration.element, property: declaration.name, reason });
};

/** Refuses what the CSS says of an element and no slide can keep, but for the properties that do nothing to this one. */
export const reportLook = (making: Making, { look, without = [] }: { look: Look; without?: readonly string[] }): void => {
  for (const misfit of look.misfits) refuseMisfit(making, misfit);
  for (const stray of look.strays.values()) {
    if (!without.includes(stray.name) && !isIdle(stray)) refuseStray(making, stray);
  }
};

import type { Faults, HtmlFaultCode, Place } from "../faults/faults.js";
import { unknownReason, valueReason } from "../look/hints.js";
import { isIdle, slightReason } from "../look/idle.js";
import type { Environment, Look, Misfit, Stray } from "../look/look.js";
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

/** The look of an element, or nothing when its CSS hides it, which a notice says. */
export const shownLook = ({ styler, notices }: Making, { node, around }: { node: TagNode; around: Environment }): Look | undefined => {
  const look = styler.lookOf(node, { around });
  if (look.display !== "none") return look;
  notices.add(`Line ${String(node.place.line)}: <${node.tag}> has display: none and is left out.`);
  return undefined;
};

interface Refusal {
  node: TagNode;
  code: HtmlFaultCode;
  reason: string;
  /** The attribute or the property that it is about. */
  property?: string;
  /** What it is at, when that is no attribute of the element and not its start. */
  at?: { place: Place } | undefined;
}

/** Refuses something about an element, where it starts or at one of its attributes. */
export const refuse = ({ faults }: Making, { node, code, reason, property, at }: Refusal): void => {
  faults.add({ code, place: at?.place ?? node.attributes.get(property ?? "")?.place ?? node.place, element: tagText(node), reason, ...(property === undefined ? {} : { property }) });
};

/** Refuses a value that is none of its property. */
export const refuseMisfit = ({ faults }: Making, { name, message, code, declaration }: Misfit): void => {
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
    const slight = slightReason(stray);
    if (slight !== undefined) making.notices.add(slight);
    else if (!without.includes(stray.name) && !isIdle(stray)) refuseStray(making, stray);
  }
};

import type { StyleName } from "../../properties/styles.js";
import type { Declaration } from "../css/sheet.js";
import type { Faults, HtmlFaultCode, Place } from "../faults/faults.js";
import { unknownReason, valueReason } from "../look/hints.js";
import { isIdle, slightReason } from "../look/idle.js";
import type { Environment, HtmlLook, Misfit, Stray } from "../look/look.js";
import type { Styler } from "../look/styler.js";
import { textOfAll } from "../css/nodes.js";
import { type TagNode, tagText } from "../source/nodes.js";
import { naturalOf } from "./draft.js";

/** What all that turns HTML into elements shares. */
export interface HtmlMaking {
  styler: Styler;
  faults: Faults;
  notices: Set<string>;
  /** The ids of the files that a picture may show. */
  files: ReadonlySet<string>;
  /** The elements that lines lead to. */
  ends: { node: TagNode; name: "from" | "to"; id: string }[];
}

/** The look of an element, or nothing when its CSS hides it, which a notice says. */
export const shownLook = ({ styler, notices }: HtmlMaking, { node, around }: { node: TagNode; around: Environment }): HtmlLook | undefined => {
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
  property?: string | undefined;
  /** What it is at, when that is no attribute of the element and not its start. */
  at?: { place: Place } | undefined;
}

/** Refuses something about an element, where it starts or at one of its attributes. */
export const refuse = ({ faults }: HtmlMaking, { node, code, reason, property, at }: Refusal): void => {
  const written = [...node.attributes].find(([name]) => name === property)?.[1];
  faults.add({ code, place: (at ?? written ?? node).place, element: tagText(node), reason, property });
};

/** Refuses a value that is none of its property. */
export const refuseMisfit = ({ faults }: HtmlMaking, { name, message, code, declaration }: Misfit): void => {
  const reason = message === "" ? valueReason(name, declaration.text) : `${declaration.name}: ${message}`;
  faults.add({ code, place: declaration.place, element: declaration.element, property: declaration.name, reason });
};

const refuseStray = ({ faults }: HtmlMaking, { name, parts, declaration }: Stray): void => {
  const { place, element, name: property } = declaration;
  if (name === "display") faults.add({ code: "style_value", place, element, property, reason: valueReason(name, textOfAll(parts)) });
  else faults.add({ code: "style_unknown", place, element, property, reason: unknownReason(name) });
};

/** Refuses what the CSS says of an element and no slide can keep, but for the properties that do nothing to this one. */
export const reportLook = (making: HtmlMaking, look: HtmlLook): void => {
  for (const misfit of look.misfits) refuseMisfit(making, misfit);
  for (const stray of look.strays.values()) {
    const slight = slightReason(stray);
    if (slight !== undefined) making.notices.add(slight);
    else if (!isIdle(stray)) refuseStray(making, stray);
  }
};

/** A look without some of the properties that no slide has, where they say nothing. */
export const withoutStrays = (look: HtmlLook, names: readonly string[]): HtmlLook => ({ ...look, strays: new Map([...look.strays].filter(([name]) => !names.includes(name))) });

/** The look of something that holds nothing a box could cut. */
export const uncut = (look: HtmlLook): HtmlLook => withoutStrays(look, ["overflow"]);

interface Refusing {
  box: { node: TagNode; look: HtmlLook };
  code: HtmlFaultCode;
  isKept: (name: StyleName) => boolean;
  reasonOf: (said: Pick<Declaration, "name" | "text">) => string;
}

/** Refuses each property that something has, that changes it and that is not kept there. What its tag says of it has no declaration. */
export const refuseLook = ({ faults }: HtmlMaking, { box: { node, look }, code, isKept, reasonOf }: Refusing): void => {
  for (const [name, { value, declaration }] of look.entries) {
    if (isKept(name) || value === naturalOf(name, look.around)) continue;
    const said = declaration ?? { place: node.place, element: tagText(node), name, text: value };
    faults.add({ code, place: said.place, element: said.element, property: said.name, reason: reasonOf(said) });
  }
};

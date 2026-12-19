import { colord, extend } from "colord";
import names from "colord/plugins/names";
import oklab from "colord/plugins/oklab";
import oklch from "colord/plugins/oklch";
import { isFunction, type CssPart, textOf } from "../css/nodes.js";

extend([names, oklab, oklch]);

const OPAQUE = /ff$/u;

const hexOf = (text: string): string | undefined => {
  const colour = colord(text);
  if (!colour.isValid()) return undefined;
  const hex = colour.toHex().toLowerCase();
  return hex.length === 9 ? hex.replace(OPAQUE, "") : hex;
};

const COLOUR_FUNCTION = /^(?:rgba?|hsla?|oklab|oklch)$/iu;

const isVariable = (part: CssPart): boolean => isFunction(part, /^var$/u);

/** A colour as it is stored: hex, `transparent` or a name of the theme. Nothing when the part is no colour. */
export const colourText = (part: CssPart, current: string): string | undefined => {
  if (isVariable(part)) return textOf(part);
  if (part.type === "Hash") return hexOf(`#${part.value}`);
  if (isFunction(part, COLOUR_FUNCTION)) return hexOf(textOf(part));
  if (part.type !== "Identifier") return undefined;
  const word = part.name.toLowerCase();
  if (word === "currentcolor") return current;
  return word === "transparent" ? word : hexOf(word);
};

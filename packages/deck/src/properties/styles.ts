import { oneOf, type Rule } from "@agentpages/things";
import * as values from "./values.js";

type Side = "top" | "right" | "bottom" | "left";

type Corner = "top-left" | "top-right" | "bottom-right" | "bottom-left";

type PlaceName = "position" | Side | "z-index" | "width" | "height" | "max-width" | "min-height" | `margin-${Side}` | `padding-${Side}`;

type LayoutName = "display" | "flex-direction" | "row-gap" | "column-gap" | "justify-content" | "align-items" | "align-self" | "flex-grow" | "flex-shrink" | "flex-basis" | "grid-template-columns" | "grid-column" | "vertical-align";

type PaintName = "background" | `border-${Side}` | `border-${Corner}-radius` | "box-shadow" | "opacity" | "filter" | "transform" | "object-fit" | "object-position" | "mix-blend-mode";

type WordName = "color" | "font-family" | "font-size" | "font-weight" | "font-style" | "font-variant-numeric" | "line-height" | "letter-spacing" | "text-align" | "text-transform" | "text-shadow" | "text-decoration" | "text-decoration-color" | "text-decoration-thickness" | "white-space" | "text-wrap" | "writing-mode";

/** A property of how something looks, named as in CSS. A side or a corner is a property of its own, so that two people who change two of them both keep theirs. */
export type StyleName = PlaceName | LayoutName | PaintName | WordName;

/** How something looks: what is set, and nothing that is not. A value is the CSS it stands for, in the one form that the store has for it. */
export type Style = { [N in StyleName]?: string };

const ACROSS = ["normal", "flex-start", "center", "flex-end", "stretch", "baseline", "start", "end"] as const;

/** Every property of a look, and what it may be. */
export const STYLES: Readonly<Record<StyleName, Rule<string>>> = {
  position: oneOf("relative", "absolute"),
  left: values.OFFSET,
  top: values.OFFSET,
  right: values.OFFSET,
  bottom: values.OFFSET,
  "z-index": values.LEVEL,
  width: values.EXTENTS,
  height: values.EXTENTS,
  "max-width": values.MOST,
  "min-height": values.LENGTH_OR_SHARE,
  "margin-top": values.MARGIN,
  "margin-right": values.MARGIN,
  "margin-bottom": values.MARGIN,
  "margin-left": values.MARGIN,
  "padding-top": values.LENGTH,
  "padding-right": values.LENGTH,
  "padding-bottom": values.LENGTH,
  "padding-left": values.LENGTH,
  display: oneOf("block", "flex", "grid"),
  "flex-direction": oneOf("row", "column", "row-reverse", "column-reverse"),
  "row-gap": values.LENGTH,
  "column-gap": values.LENGTH,
  "justify-content": oneOf("normal", "flex-start", "center", "flex-end", "space-between", "space-around", "space-evenly", "start", "end"),
  "align-items": oneOf(...ACROSS),
  "align-self": oneOf("auto", ...ACROSS),
  "flex-grow": values.SHARE,
  "flex-shrink": values.SHARE,
  "flex-basis": values.EXTENTS,
  "grid-template-columns": values.COLUMNS,
  "grid-column": values.SPAN,
  "vertical-align": oneOf("baseline", "top", "middle", "bottom"),
  background: values.BACKGROUND,
  "border-top": values.EDGE,
  "border-right": values.EDGE,
  "border-bottom": values.EDGE,
  "border-left": values.EDGE,
  "border-top-left-radius": values.LENGTH_OR_SHARE,
  "border-top-right-radius": values.LENGTH_OR_SHARE,
  "border-bottom-right-radius": values.LENGTH_OR_SHARE,
  "border-bottom-left-radius": values.LENGTH_OR_SHARE,
  "box-shadow": values.SHADOW,
  opacity: values.FACTOR,
  filter: values.BLUR,
  transform: values.TURN,
  "object-fit": oneOf("fill", "cover", "contain"),
  "object-position": values.PLACE,
  "mix-blend-mode": oneOf("normal", "multiply", "screen", "overlay", "darken", "lighten", "color-dodge", "soft-light", "difference"),
  color: values.COLOURS,
  "font-family": values.FONT,
  "font-size": values.LENGTH,
  "font-weight": values.WEIGHT,
  "font-style": oneOf("normal", "italic"),
  "font-variant-numeric": oneOf("normal", "tabular-nums", "lining-nums", "oldstyle-nums"),
  "line-height": values.LEADING,
  "letter-spacing": values.SPACING,
  "text-align": oneOf("start", "end", "left", "center", "right", "justify"),
  "text-transform": oneOf("none", "uppercase", "lowercase", "capitalize"),
  "text-shadow": values.WORD_SHADOW,
  "text-decoration": oneOf("none", "underline", "line-through"),
  "text-decoration-color": values.COLOURS,
  "text-decoration-thickness": values.THICKNESS,
  "white-space": oneOf("normal", "nowrap", "pre", "pre-wrap"),
  "text-wrap": oneOf("wrap", "balance"),
  "writing-mode": oneOf("horizontal-tb", "vertical-rl", "vertical-lr"),
};

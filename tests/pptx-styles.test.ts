import { STYLES, type StyleName } from "@agentpages/deck";
import { expect, test } from "vitest";

const decisions = {
  "Measured box": [
    "position", "left", "right", "top", "bottom", "width", "height", "max-width", "min-height",
    "display", "flex-direction", "flex-grow", "flex-shrink", "flex-basis", "justify-content", "align-items", "align-self",
    "row-gap", "column-gap", "grid-template-columns", "grid-column", "margin-top", "margin-bottom",
  ],
  "Paint order": ["z-index"],
  "Measured box, inline spacing or cell insets": [
    "margin-left", "margin-right", "padding-top", "padding-bottom", "padding-left", "padding-right",
  ],
  "Cell anchor or inline position": ["vertical-align"],
  "Stroke, individual rules or cell pens": ["border-left", "border-top", "border-right", "border-bottom"],
  "Shape preset or notice": ["border-top-left-radius", "border-top-right-radius", "border-bottom-left-radius", "border-bottom-right-radius"],
  "Solid, two stops or notice": ["background"],
  "Rotation": ["transform"],
  "No effect for a stretched image, otherwise notice": ["object-fit", "object-position"],
  "Run properties": ["color", "font-family", "font-size", "font-style", "letter-spacing", "text-decoration"],
  "Font face, bold flag or notice": ["font-weight"],
  "Rendered letters": ["text-transform"],
  "Line position, wrap and paragraph properties": ["line-height", "white-space", "text-wrap", "text-align"],
  "Notice when visible": [
    "box-shadow", "filter", "opacity", "mix-blend-mode", "text-shadow", "writing-mode", "font-variant-numeric",
    "text-decoration-color", "text-decoration-thickness",
  ],
} satisfies Record<string, StyleName[]>;

test("[SLIDE-44] every deck style has exactly one PowerPoint export decision", () => {
  expect(Object.values(decisions).flat().toSorted()).toEqual(Object.keys(STYLES).toSorted());
});

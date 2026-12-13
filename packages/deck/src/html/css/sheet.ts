import { type CssNodePlain, type DeclarationPlain, type RulePlain, type SelectorPlain, type SyntaxParseError } from "css-tree";
import type { Faults, Place } from "../faults/faults.js";
import { cut } from "../faults/faults.js";
import { isShallow, textOf, treeOfCss } from "./nodes.js";
import { MOST_COMPOUNDS, type Selector, selectorOf, SELECTORS } from "./selector.js";

/** A property as it was written, and where. */
export interface Declaration {
  name: string;
  text: string;
  isImportant: boolean;
  place: Place;
  /** The selector or the tag that it is for. */
  element: string;
}

/** A rule for one selector. */
export interface SheetRule {
  selector: Selector;
  declarations: Declaration[];
}

interface Sheet {
  css: string;
  /** Where the CSS starts in the HTML. */
  place: Place;
  faults: Faults;
}

const placeIn = (node: CssNodePlain, sheet: Sheet): Place => node.loc?.start ?? sheet.place;

const formFault = ({ faults, css }: Sheet, element: string) => (error: SyntaxParseError): void => {
  const near = cut(css.slice(Math.max(0, error.offset - 10), error.offset + 30).trim());
  const place = { line: error.line, column: error.column };
  faults.add({ code: "css_form", place, element, reason: `This is not CSS near "${near}": ${error.message.toLowerCase()}. Write name: value; in selector { }` });
};

const treeIn = (sheet: Sheet, { context, element }: { context: string; element: string }): CssNodePlain[] => {
  const { css, place, faults } = sheet;
  if (!isShallow(css)) {
    faults.add({ code: "limit", place, element, reason: "The CSS has too many brackets in each other. Close each one" });
    return [];
  }
  const tree = treeOfCss(css, { context, positions: true, line: place.line, column: place.column, onParseError: formFault(sheet, element) });
  return "children" in tree && tree.children !== null ? tree.children : [];
};

/** A part of the CSS as it was written. */
const writtenIn = (node: CssNodePlain, { css }: Sheet): string => (node.loc ? css.slice(node.loc.start.offset, node.loc.end.offset).trim() : textOf(node));

const selectorText = (node: CssNodePlain, sheet: Sheet): string => writtenIn(node, sheet).replaceAll(/\s+/gu, " ");

const declarationOf = (node: DeclarationPlain, { sheet, element }: { sheet: Sheet; element: string }): Declaration => ({
  name: node.property.startsWith("--") ? node.property : node.property.toLowerCase(),
  text: writtenIn(node.value, sheet),
  isImportant: node.important !== false,
  place: placeIn(node, sheet),
  element,
});

const ONE_SIZE = "A slide has one size and no motion in CSS. Write plain rules; for a reveal, put step=\"1\" and enter=\"fade\" on the element";

const AT_RULES: Readonly<Record<string, string>> = {
  media: ONE_SIZE,
  container: ONE_SIZE,
  keyframes: ONE_SIZE,
  import: "A slide loads no stylesheet. Write its rules in the <style>",
  "font-face": "A slide loads no font. Name fonts that a computer has, with a family such as sans-serif after them",
};

const atRuleFault = (sheet: Sheet, { node, name }: { node: CssNodePlain; name: string }): void => {
  sheet.faults.add({
    code: "at_rule",
    place: placeIn(node, sheet),
    element: `@${name}`,
    reason: (Object.hasOwn(AT_RULES, name) ? AT_RULES[name] : undefined) ?? `A slide has no @${name}. Write plain rules, without it`,
  });
};

const declarationsIn = (nodes: readonly CssNodePlain[], { sheet, element }: { sheet: Sheet; element: string }): Declaration[] =>
  nodes.flatMap((node) => {
    if (node.type === "Declaration") return [declarationOf(node, { sheet, element })];
    if (node.type === "Atrule") atRuleFault(sheet, { node, name: node.name });
    if (node.type === "Rule") {
      sheet.faults.add({ code: "selector_unknown", place: placeIn(node, sheet), element: selectorText(node.prelude, sheet), reason: `A rule in a rule is not read. Write it on its own, as ${element} ${selectorText(node.prelude, sheet)} { }` });
    }
    return [];
  });

const selectorsOf = (rule: RulePlain): SelectorPlain[] => (rule.prelude.type === "SelectorList" ? rule.prelude.children.filter((child) => child.type === "Selector") : []);

const selectorReason = ({ children }: SelectorPlain): string => {
  const steps = children.filter(({ type }) => type === "Combinator").length + 1;
  return steps > MOST_COMPOUNDS ? `This selector goes through ${String(steps)} elements, and ${String(MOST_COMPOUNDS)} are the most. Put a class on the element` : `This selector is not read. There are: ${SELECTORS}`;
};

const rulesOf = (rule: RulePlain, sheet: Sheet): SheetRule[] => {
  const element = selectorText(rule.prelude, sheet);
  const declarations = declarationsIn(rule.block.children, { sheet, element });
  return selectorsOf(rule).flatMap((written) => {
    const selector = selectorOf(written);
    if (selector !== undefined) return [{ selector, declarations }];
    sheet.faults.add({ code: "selector_unknown", place: placeIn(rule, sheet), element: selectorText(written, sheet), reason: selectorReason(written) });
    return [];
  });
};

/** The rules of a `<style>`. What is no rule becomes a fault. */
export const rulesIn = (sheet: Sheet): SheetRule[] =>
  treeIn(sheet, { context: "stylesheet", element: "<style>" }).flatMap((node) => {
    if (node.type === "Rule") return rulesOf(node, sheet);
    if (node.type === "Atrule") atRuleFault(sheet, { node, name: node.name });
    return [];
  });

/** The properties of a `style` attribute. */
export const inlineIn = (sheet: Sheet, element: string): Declaration[] => declarationsIn(treeIn(sheet, { context: "declarationList", element }), { sheet, element });

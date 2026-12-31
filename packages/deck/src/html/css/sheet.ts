import type { AtrulePlain, CssNodePlain, DeclarationPlain, RulePlain, SyntaxParseError } from "css-tree";
import type { Faults, Place } from "../faults/faults.js";
import { cut } from "../faults/faults.js";
import { TooMuch } from "../faults/too-much.js";
import { orUnfit, Unfit } from "../faults/unfit.js";
import { childrenOf, isShallow, nodesOf, textOf, treeOfCss } from "./nodes.js";
import { type Selector, selectorOf } from "./selector.js";

/** A sheet is parsed with positions, so each of these has one. */
declare module "css-tree" {
  interface RulePlain {
    loc: CssLocation;
  }
  interface AtrulePlain {
    loc: CssLocation;
  }
  interface DeclarationPlain {
    loc: CssLocation;
  }
}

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
  /** Where the CSS starts in the HTML, when it is from there. */
  place?: Place;
  faults: Faults;
}

const formFault = ({ faults, css }: Sheet, element: string) => (error: SyntaxParseError): void => {
  const near = cut(css.slice(Math.max(0, error.offset - 10), error.offset + 30).trim());
  const place = { line: error.line, column: error.column };
  faults.add({ code: "css_form", place, element, reason: `This is not CSS near "${near}": ${error.message.toLowerCase()}. Write name: value; in selector { }` });
};

const treeIn = (sheet: Sheet, { context, element }: { context: string; element: string }): readonly CssNodePlain[] => {
  const { css, place } = sheet;
  if (!isShallow(css)) throw new TooMuch("The CSS has too many brackets in each other. Close each one", place);
  return childrenOf(treeOfCss(css, { context, positions: true, line: place?.line, column: place?.column, onParseError: formFault(sheet, element) }));
};

/** A part of the CSS as it was written. */
const writtenIn = (node: CssNodePlain, { css }: Sheet): string => (node.loc ? css.slice(node.loc.start.offset, node.loc.end.offset).trim() : textOf(node));

const selectorText = (node: CssNodePlain, sheet: Sheet): string => writtenIn(node, sheet).replaceAll(/\s+/gu, " ");

const declarationOf = (node: DeclarationPlain, { sheet, element }: { sheet: Sheet; element: string }): Declaration => ({
  name: node.property.startsWith("--") ? node.property : node.property.toLowerCase(),
  text: writtenIn(node.value, sheet),
  isImportant: node.important !== false,
  place: node.loc.start,
  element,
});

const ONE_SIZE = "A slide has one size and no motion in CSS. Write plain rules; for a reveal, put step=\"1\" and enter=\"fade\" on the element";

const AT_RULES: ReadonlyMap<string, string> = new Map([
  ["media", ONE_SIZE],
  ["container", ONE_SIZE],
  ["keyframes", ONE_SIZE],
  ["import", "A slide loads no stylesheet. Write its rules in the <style>"],
  ["font-face", "A slide loads no font. Name fonts that a computer has, with a family such as sans-serif after them"],
]);

const atRuleFault = (sheet: Sheet, node: AtrulePlain): void => {
  sheet.faults.add({
    code: "at_rule",
    place: node.loc.start,
    element: `@${node.name}`,
    reason: AT_RULES.get(node.name) ?? `A slide has no @${node.name}. Write plain rules, without it`,
  });
};

/** A rule in a rule starts with `&`, which stands for the selector around it. */
const nestedFault = (sheet: Sheet, { node, element }: { node: RulePlain; element: string }): void => {
  const nested = selectorText(node.prelude, sheet);
  const outer = element.includes(",") ? `:is(${element})` : element;
  sheet.faults.add({ code: "selector_unknown", place: node.loc.start, element: nested, reason: `A rule in a rule is not read. Write it on its own, as ${nested.replaceAll("&", outer)} { }` });
};

const declarationsIn = (nodes: readonly CssNodePlain[], { sheet, element }: { sheet: Sheet; element: string }): Declaration[] =>
  nodes.flatMap((node) => {
    if (node.type === "Declaration") return [declarationOf(node, { sheet, element })];
    if (node.type === "Atrule") atRuleFault(sheet, node);
    if (node.type === "Rule") nestedFault(sheet, { node, element });
    return [];
  });

const rulesOf = (rule: RulePlain, sheet: Sheet): SheetRule[] => {
  const element = selectorText(rule.prelude, sheet);
  const declarations = declarationsIn(rule.block.children, { sheet, element });
  return nodesOf(childrenOf(rule.prelude), "Selector").flatMap((written) => {
    const selector = orUnfit(() => selectorOf(written));
    if (!(selector instanceof Unfit)) return [{ selector, declarations }];
    sheet.faults.add({ code: selector.code, place: rule.loc.start, element: selectorText(written, sheet), reason: selector.message });
    return [];
  });
};

/** The rules of a `<style>`. What is no rule becomes a fault. */
export const rulesIn = (sheet: Sheet): SheetRule[] =>
  treeIn(sheet, { context: "stylesheet", element: "<style>" }).flatMap((node) => {
    if (node.type === "Rule") return rulesOf(node, sheet);
    if (node.type === "Atrule") atRuleFault(sheet, node);
    return [];
  });

/** The properties of a `style` attribute. */
export const inlineIn = (sheet: Sheet, element: string): Declaration[] => declarationsIn(treeIn(sheet, { context: "declarationList", element }), { sheet, element });

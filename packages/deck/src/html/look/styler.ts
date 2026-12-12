import type { Theme } from "../../theme/theme.js";
import { Matcher } from "../css/match.js";
import { plainOf, subjectOf, type Weight } from "../css/selector.js";
import { type Declaration, inlineIn, type SheetRule, rulesIn } from "../css/sheet.js";
import type { Budget } from "../faults/budget.js";
import type { Faults } from "../faults/faults.js";
import { type TagNode, tagText } from "../source/nodes.js";
import type { Surroundings } from "../values/amount.js";
import { themeCss } from "../write/css.js";
import { INITIAL, lookOfTag } from "./base.js";
import type { Environment, Look } from "./look.js";
import { inheritedFrom, lookOf } from "./resolve.js";
import { Tokens } from "./tokens.js";
import { Expander, expandedText, themeVariables, type Variables, variablesWith } from "./variables.js";
import { inForce, type Reaching, winnersOf } from "./winners.js";

interface Styling {
  theme: Theme;
  sheets: readonly TagNode[];
  canvas: Surroundings["canvas"];
  faults: Faults;
  budget: Budget;
}

const INLINE = new Set([
  "span", "b", "strong", "i", "em", "cite", "dfn", "small", "u", "ins", "s", "del", "a", "code", "kbd", "samp", "var", "br", "mark", "sup", "sub", "label", "time", "abbr", "svg", "img",
]);

/** The display that HTML gives a tag. */
const displayOfTag = (tag: string): string => {
  if (INLINE.has(tag)) return "inline";
  return tag === "li" ? "list-item" : "block";
};

const SIZED = new Set(["svg", "img", "video", "frame", "table", "th", "td"]);

const LIGHTEST: Weight = [-1, 0, 0];

/** The size that `width` and `height` of a tag give it, under every rule. */
const sizeOf = (node: TagNode): Reaching[] =>
  ["width", "height"].flatMap((name) => {
    const attribute = SIZED.has(node.tag) ? node.attributes.get(name) : undefined;
    if (attribute === undefined) return [];
    const text = /^[\d.]+$/u.test(attribute.value) ? `${attribute.value}px` : attribute.value;
    const declaration: Declaration = { name, text, isImportant: false, place: attribute.place, element: tagText(node) };
    return [{ declaration, weight: LIGHTEST, isOwn: false }];
  });

/** What a rule must find on an element, to look up those that may fit it. */
const keyOf = (rule: SheetRule): string => {
  const named = subjectOf(rule.selector).find(({ is }) => is === "id" || is === "class" || is === "tag");
  return named !== undefined && "name" in named ? `${named.is} ${named.name}` : "any";
};

const keysOf = (node: TagNode): string[] => [`id ${node.attributes.get("id")?.value ?? ""}`, ...node.classes.map((name) => `class ${name}`), `tag ${node.tag.toLowerCase()}`, "any"];

const defines = (one: SheetRule, other: SheetRule): boolean => {
  const [plain, wanted] = [plainOf(one.selector), plainOf(other.selector)];
  return plain !== undefined && plain.is === wanted?.is && plain.name === wanted.name;
};

/** Says what each element looks like, by the theme, the stylesheets and its own `style`. */
export class Styler {
  readonly tokens: Tokens;
  /** The rules of the stylesheets, in their order. */
  readonly rules: readonly SheetRule[];
  readonly #byKey = new Map<string, { rule: SheetRule; order: number }[]>();
  readonly #styling: Styling;
  readonly #matcher: Matcher;
  readonly #expander: Expander;

  constructor(styling: Styling) {
    const { theme, sheets, faults, budget } = styling;
    this.#styling = styling;
    this.tokens = new Tokens(theme);
    this.#matcher = new Matcher(budget);
    this.#expander = new Expander({ budget, tokens: this.tokens });
    this.rules = sheets.flatMap(({ children }) => children.flatMap((child) => ("text" in child ? rulesIn({ css: child.text, place: child.place, faults }) : [])));
    const held = rulesIn({ css: themeCss({ ...theme, colors: {}, fonts: {} }), place: { line: 1, column: 1 }, faults }).filter((rule) => !this.rules.some((own) => defines(own, rule)));
    for (const [order, rule] of [...held, ...this.rules].entries()) {
      const key = keyOf(rule);
      this.#byKey.set(key, this.#byKey.get(key) ?? []).get(key)?.push({ rule, order });
    }
  }

  /** What the page around the slides is read against. */
  get outermost(): Environment {
    return { inherited: inheritedFrom((name) => INITIAL[name]), own: {}, variables: themeVariables(this.#styling.theme) };
  }

  /** The look of an element, or of what a rule puts before or after it. */
  lookOf(node: TagNode, { around, pseudo }: { around: Environment; pseudo?: "before" | "after" }): Look {
    const reaching = pseudo === undefined ? [...sizeOf(node), ...this.#byRules(node, pseudo), ...this.#own(node)] : this.#byRules(node, pseudo);
    const declared = { reaching, around, isPage: node.tag === "html" || node.tag === "body" };
    return this.#resolved(declared, pseudo === undefined ? node.tag : "span");
  }

  /** A text with what its variables stand for. Throws `Unfit`. */
  expanded(text: string, variables: Variables): string {
    return expandedText(text, { expander: this.#expander, variables });
  }

  /** The look that some rules alone give an element. */
  lookBy(rules: readonly SheetRule[], around: Environment): Look {
    return this.#resolved({ reaching: rules.flatMap(reachingOf), around, isPage: false }, "span");
  }

  #resolved({ reaching, around, isPage }: { reaching: Reaching[]; around: Environment; isPage: boolean }, tag: string): Look {
    const ordered = inForce(reaching);
    const variables = variablesWith({ variables: around.variables, declarations: ordered.map(({ declaration }) => declaration), tokens: isPage ? this.tokens : undefined, expander: this.#expander });
    const winners = winnersOf(ordered, { expander: this.#expander, variables });
    return lookOf({ winners, tagLook: lookOfTag(tag), display: displayOfTag(tag), around, variables, canvas: this.#styling.canvas });
  }

  #byRules(node: TagNode, pseudo: "before" | "after" | undefined): Reaching[] {
    const found = keysOf(node).flatMap((key) => this.#byKey.get(key) ?? []);
    return found
      .filter(({ rule: { selector } }) => selector.pseudo === pseudo && this.#matcher.matches(selector, node))
      .toSorted((one, other) => one.order - other.order)
      .flatMap(({ rule }) => reachingOf(rule));
  }

  #own(node: TagNode): Reaching[] {
    const style = node.attributes.get("style");
    if (style === undefined) return [];
    return inlineIn({ css: style.value, place: style.valuePlace, faults: this.#styling.faults }, tagText(node)).map((declaration) => ({ declaration, weight: LIGHTEST, isOwn: true }));
  }
}

const reachingOf = (rule: SheetRule): Reaching[] => rule.declarations.map((declaration) => ({ declaration, weight: rule.selector.weight, isOwn: false, rule }));

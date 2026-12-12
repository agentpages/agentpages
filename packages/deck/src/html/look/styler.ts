import { inlineIn, type SheetRule } from "../css/sheet.js";
import { type TagNode, tagText } from "../source/nodes.js";
import { INITIAL, lookOfTag } from "./base.js";
import { inheritedFrom } from "./environment.js";
import type { Environment, Look } from "./look.js";
import { lookOf } from "./resolve.js";
import { reachingOf, RuleBook, type Styling } from "./rule-book.js";
import { displayOfTag, LIGHTEST, sizeOf } from "./tags.js";
import { Tokens } from "./tokens.js";
import { Expander, expandedText, themeVariables, type Variables, variablesWith } from "./variables.js";
import { inForce, type Reaching, winnersOf } from "./winners.js";

/** Says what each element looks like, by the theme, the stylesheets and its own `style`. */
export class Styler {
  readonly tokens: Tokens;
  readonly #styling: Styling;
  readonly #book: RuleBook;
  readonly #expander: Expander;

  constructor(styling: Styling) {
    this.#styling = styling;
    this.tokens = new Tokens(styling.theme);
    this.#book = new RuleBook(styling);
    this.#expander = new Expander({ budget: styling.budget, tokens: this.tokens });
  }

  /** The rules of the stylesheets, in their order. */
  get rules(): readonly SheetRule[] {
    return this.#book.own;
  }

  /** What the page around the slides is read against. */
  get outermost(): Environment {
    return { inherited: inheritedFrom((name) => INITIAL[name]), own: {}, variables: themeVariables(this.#styling.theme) };
  }

  /** The look of an element, or of what a rule puts before or after it. */
  lookOf(node: TagNode, { around, pseudo }: { around: Environment; pseudo?: "before" | "after" }): Look {
    const reaching = pseudo === undefined ? [...sizeOf(node), ...this.#book.reaching(node, pseudo), ...this.#own(node)] : this.#book.reaching(node, pseudo);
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

  #own(node: TagNode): Reaching[] {
    const style = node.attributes.get("style");
    if (style === undefined) return [];
    return inlineIn({ css: style.value, place: style.valuePlace, faults: this.#styling.faults }, tagText(node)).map((declaration) => ({ declaration, weight: LIGHTEST, isOwn: true }));
  }
}

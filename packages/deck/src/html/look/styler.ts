import type { SheetRule } from "../css/sheet.js";
import type { TagNode } from "../source/nodes.js";
import { Budget } from "../faults/budget.js";
import { outermostWith } from "./environment.js";
import type { Environment, HtmlLook } from "./look.js";
import { lookOf, type Reached } from "./resolve.js";
import { reachingOf, RuleBook, type Styling } from "./rule-book.js";
import { ownOf, shownTagOf, sizeOf } from "./tags.js";
import { Tokens } from "./tokens.js";
import { Expander, expandedText, themeVariables, type Variables } from "./variables.js";

/** What a rule puts before or after an element is words in a line. */
const PSEUDO_TAG = "span";

/** Says what each element looks like, by the theme, the stylesheets and its own `style`. */
export class Styler {
  readonly tokens: Tokens;
  readonly #styling: Styling;
  readonly #book: RuleBook;
  readonly #expander: Expander;

  constructor(styling: Styling) {
    this.#styling = styling;
    this.tokens = new Tokens(styling.theme);
    const budget = new Budget();
    this.#book = new RuleBook(styling, budget);
    this.#expander = new Expander({ budget, tokens: this.tokens });
  }

  /** The rules of the stylesheets, in their order. */
  get rules(): readonly SheetRule[] {
    return this.#book.own;
  }

  /** What the page around the slides is read against. */
  get outermost(): Environment {
    return outermostWith(themeVariables(this.#styling.theme));
  }

  /** The look of an element, or of what a rule puts before or after it. */
  lookOf(node: TagNode, { around, pseudo }: { around: Environment; pseudo?: "before" | "after" }): HtmlLook {
    const ofRules = this.#book.reaching(node, pseudo);
    if (pseudo !== undefined) return this.#resolved({ reaching: ofRules, around, tag: PSEUDO_TAG });
    const own = ownOf(node, { faults: this.#styling.faults, spendCss: (css) => { this.#book.spendCss(css); } });
    const reaching = [...sizeOf(node), ...ofRules, ...own];
    const isPage = node.tag === "html" || node.tag === "body";
    return this.#resolved({ reaching, around, tag: shownTagOf(node) }, isPage ? this.tokens : undefined);
  }

  /** A text with what its variables stand for. Throws `Unfit`. */
  expanded(text: string, variables: Variables): string {
    return expandedText(text, { expander: this.#expander, variables });
  }

  /** The look that some rules alone give an element. */
  lookBy(rules: readonly SheetRule[], around: Environment): HtmlLook {
    return this.#resolved({ reaching: rules.flatMap(reachingOf), around, tag: PSEUDO_TAG });
  }

  #resolved(reached: Reached, tokens?: Tokens): HtmlLook {
    return lookOf({ ...reached, tokens, expander: this.#expander, canvas: this.#styling.canvas });
  }
}

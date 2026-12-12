/** Where something is in the HTML, from line 1 and column 1. */
export interface Place {
  line: number;
  column: number;
}

/** Which rule some HTML breaks. */
export type HtmlFaultCode =
  | "limit"
  | "tag_unknown"
  | "text_loose"
  | "css_form"
  | "at_rule"
  | "selector_unknown"
  | "token_none"
  | "style_unknown"
  | "style_value"
  | "words_box"
  | "cell_box"
  | "place_unknown"
  | "attribute_unknown"
  | "attribute_value"
  | "attribute_missing"
  | "file_none"
  | "id_taken"
  | "target_none"
  | "drawing_form"
  | "chart_form";

/** Why some HTML cannot be kept, and what to write in its place. */
export interface HtmlFault extends Place {
  code: HtmlFaultCode;
  /** The tag or the selector that it is at, as it was written. */
  element: string;
  /** The property or the attribute, when it is about one. */
  property?: string;
  /** All of this in words, which tell whoever wrote the HTML how to put it right. */
  message: string;
}

/** A fault without the words that say where it is. */
export interface Finding {
  code: HtmlFaultCode;
  place: Place;
  element: string;
  property?: string;
  reason: string;
}

const MOST_SHOWN = 80;

/** Some of what was written, as a message shows it. */
export const cut = (text: string): string => (text.length <= MOST_SHOWN ? text : `${text.slice(0, MOST_SHOWN)}…`);

const worded = ({ place: { line, column }, element, reason, code, property }: Finding): HtmlFault => ({
  code,
  line,
  column,
  element,
  ...(property === undefined ? {} : { property }),
  message: `line ${String(line)}, column ${String(column)}, ${element}: ${reason}`,
});

const inOrder = (one: HtmlFault, other: HtmlFault): number => one.line - other.line || one.column - other.column;

const MOST_FAULTS = 100;

/** What is wrong with some HTML: one fault for each place and reason, however many elements it reaches. */
export class Faults {
  readonly #found = new Map<string, HtmlFault>();
  #more = 0;

  add(fault: Finding): void {
    const found = worded({ ...fault, element: cut(fault.element) });
    const key = `${found.code} ${found.message}`;
    if (this.#found.size < MOST_FAULTS || this.#found.has(key)) this.#found.set(key, found);
    else this.#more += 1;
  }

  /** In the order of the HTML, and at last how many more there are than anybody mends at once. */
  get all(): HtmlFault[] {
    const shown = [...this.#found.values()].toSorted(inOrder);
    const last = shown.at(-1);
    if (last === undefined || this.#more === 0) return shown;
    return [...shown, worded({ code: "limit", place: { line: last.line, column: last.column }, element: "the HTML", reason: `There are ${String(this.#more)} faults more. Mend these first` })];
  }
}

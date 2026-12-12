import type { StyleName } from "../../properties/styles.js";
import type { SlideWords } from "../content.js";
import { INITIAL, isInherited } from "../look/base.js";
import type { Entries, LookEntry, Environment } from "../look/look.js";
import { reportAttributes } from "./attributes.js";
import { type Box, type Inside, isBlank, isBox, isWords } from "./boxes.js";
import { type DraftCell, rebased } from "./draft.js";
import { type Making, refuse, reportLook } from "./making.js";
import { lookBeside, WORD_LOOK } from "./marks.js";
import type { Wording } from "./words.js";

/** What a cell may look like, beside its words. */
const CELL_LOOK: readonly StyleName[] = [
  "text-align", "vertical-align", "padding-top", "padding-right", "padding-bottom", "padding-left",
  "border-top", "border-right", "border-bottom", "border-left", "width", "height", "background",
];

const isOfCell = (name: StyleName): boolean => isInherited(name) || WORD_LOOK.includes(name) || CELL_LOOK.includes(name);

/** A row, and the parts of the table that it is in, from the inside. */
interface Row {
  box: Box;
  outer: Box[];
}

const PARTS = new Set(["thead", "tbody", "tfoot"]);

/** What a row says of its cells, where they say nothing: what is behind them, and the lines above and below. */
const handedDown = ({ box, outer }: Row, { at, count }: { at: number; count: number }): [StyleName, LookEntry][] => {
  const ofRow: StyleName[] = ["height", "border-top", "border-bottom", ...(at === 0 ? ["border-left" as const] : []), ...(at === count - 1 ? ["border-right" as const] : [])];
  const behind = [box, ...outer].flatMap(({ look }) => look.entries.get("background") ?? []).slice(0, 1);
  const lines = ofRow.flatMap((name): [StyleName, LookEntry][] => {
    const entry = box.look.entries.get(name);
    return entry === undefined ? [] : [[name, entry]];
  });
  return [...lines, ...behind.map((entry): [StyleName, LookEntry] => ["background", entry])];
};

/** What a row hands down is no look that the cells share by a rule for them. */
const ofNoRule = ({ value, isOwn, declaration }: LookEntry): LookEntry => ({ value, isOwn, ...(declaration && { declaration }) });

/** Reads the rows of a table. */
export class Tables {
  readonly #making: Making;
  readonly #wording: Wording;

  constructor(making: Making, wording: Wording) {
    this.#making = making;
    this.#wording = wording;
  }

  rowsOf(table: Box): DraftCell[][] {
    return this.#rowsIn(table, []).map((row) => this.#cells(row, table.look.environment));
  }

  #rowsIn(holder: Box, outer: Box[]): Row[] {
    return holder.children.flatMap((child): Row[] => {
      if (isBox(child) && child.node.tag === "tr") return [{ box: child, outer }];
      if (isBox(child) && PARTS.has(child.node.tag)) return this.#rowsIn(child, [child, ...outer]);
      if (!isBlank(child)) this.#refuseInside(holder, child);
      return [];
    });
  }

  #refuseInside({ node }: Box, child: Inside): void {
    const found = isBox(child) ? `<${child.node.tag}>` : "words";
    refuse(this.#making, { node, code: "tag_unknown", place: isBox(child) ? child.node.place : child.place, reason: `A <${node.tag}> holds rows, and here are ${found}. Write <tr> with <th> and <td>, and other words over or under the table` });
  }

  #cells(row: Row, around: Environment): DraftCell[] {
    for (const box of [row.box, ...row.outer]) this.#report(box);
    const cells = row.box.children.filter((child) => !isBlank(child));
    return cells.flatMap((child, at) => {
      if (isBox(child) && /^t[hd]$/u.test(child.node.tag)) return [this.#cell(child, { given: handedDown(row, { at, count: cells.length }), around })];
      this.#refuseInside(row.box, child);
      return [];
    });
  }

  #cell(box: Box, { given, around }: { given: [StyleName, LookEntry][]; around: Environment }): DraftCell {
    const { node, look } = box;
    this.#report(box);
    const entries: Entries = new Map([...given.map(([name, entry]): [StyleName, LookEntry] => [name, ofNoRule(entry)]), ...look.entries].filter(([name]) => isOfCell(name)));
    const header = node.tag === "th";
    const dressed = { node, entries, themed: header ? ("th" as const) : ("td" as const), tagLook: look.tagLook, around: look.around };
    return { ...rebased(dressed, around), header, words: this.#words(box), ...this.#span(box, "colspan"), ...this.#span(box, "rowspan") };
  }

  #span({ node }: Box, name: "colspan" | "rowspan"): { colspan?: number; rowspan?: number } {
    const text = node.attributes.get(name)?.value ?? "1";
    if (!/^[1-9]\d?$/u.test(text)) refuse(this.#making, { node, code: "attribute_value", property: name, reason: `${name} is "${text}", and takes a whole number from 1 to 99` });
    return text === "1" ? {} : { [name]: Number(text) };
  }

  #report({ node, look }: Box): void {
    reportAttributes(this.#making, { node, known: /^t[hd]$/u.test(node.tag) ? ["colspan", "rowspan", "width", "height", "scope"] : [] });
    reportLook(this.#making, { look, without: ["overflow"] });
    for (const [name, { value, declaration }] of look.entries) {
      if (declaration === undefined || isOfCell(name) || value === INITIAL[name] || name === "display") continue;
      const { place, element, name: property } = declaration;
      const reason = `${property} on <${node.tag}> is not kept. A cell takes ${CELL_LOOK.join(", ")}, and what words take`;
      this.#making.faults.add({ code: "style_value", place, element, property, reason });
    }
  }

  /** The words of a cell. Elements that hold only words are lines of it. */
  #words({ children, look }: Box): SlideWords[] {
    const lines: Inside[][] = [[]];
    for (const child of children) {
      if (isWords(child)) lines.at(-1)?.push(child);
      else if (this.#isLine(child)) lines.push([child], []);
    }
    return this.#wording.ofLines(
      lines.filter((line) => !line.every(isBlank)),
      look.environment,
    );
  }

  #isLine(child: Inside): boolean {
    if (!isBox(child)) return true;
    const { node, look } = child;
    const own = Object.keys(lookBeside(child, { names: [...look.entries.keys()].filter((name) => !WORD_LOOK.includes(name) && !isInherited(name)), implied: {} }));
    const isPlain = child.display === "block" && child.children.every(isWords) && own.every((name) => name === "display");
    if (!isPlain) {
      refuse(this.#making, { node, code: "cell_box", reason: `A cell holds words, <br> and <span>, and <${node.tag}> is a box${own.length > 0 ? ` by its ${own.join(", ")}` : ""}. Give it a column of its own, or colour the words` });
    }
    return isPlain;
  }
}

import type { StyleName } from "../../properties/styles.js";
import type { SlideWords } from "../content.js";
import type { LookEntries, LookEntry, Environment } from "../look/look.js";
import { type HtmlBox, type HtmlInside, isBlank, isBox } from "./boxes.js";
import { type DraftCell, rebased } from "./draft.js";
import { boxLookOf, isLine, linesOf } from "./line.js";
import { refuse } from "./making.js";
import { isOfCell, reportCell } from "./table-report.js";
import { WordReader } from "./word-reader.js";

/** A row, and the parts of the table that it is in, from the inside. */
interface Row {
  box: HtmlBox;
  outer: HtmlBox[];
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
export class Tables extends WordReader {
  rowsOf(table: HtmlBox): DraftCell[][] {
    return this.#rowsIn(table, []).map((row) => this.#cells(row, table.look.environment));
  }

  #rowsIn(holder: HtmlBox, outer: HtmlBox[]): Row[] {
    return holder.children.flatMap((child): Row[] => {
      if (isBox(child) && child.node.tag === "tr") return [{ box: child, outer }];
      if (isBox(child) && PARTS.has(child.node.tag)) return this.#rowsIn(child, [child, ...outer]);
      if (!isBlank(child)) this.#refuseInside(holder, child);
      return [];
    });
  }

  #refuseInside({ node }: HtmlBox, child: HtmlInside): void {
    const found = isBox(child) ? `<${child.node.tag}>` : "words";
    refuse(this.making, { node, code: "tag_unknown", place: isBox(child) ? child.node.place : child.place, reason: `A <${node.tag}> holds ${node.tag === "tr" ? "cells" : "rows"}, and here are ${found}. Write <tr> with <th> and <td>, and other words over or under the table` });
  }

  #cells(row: Row, around: Environment): DraftCell[] {
    for (const box of [row.box, ...row.outer]) reportCell(this.making, box);
    const cells = row.box.children.filter((child) => !isBlank(child));
    return cells.flatMap((child, at) => {
      if (isBox(child) && /^t[hd]$/u.test(child.node.tag)) return [this.#cell(child, { given: handedDown(row, { at, count: cells.length }), around })];
      this.#refuseInside(row.box, child);
      return [];
    });
  }

  #cell(box: HtmlBox, { given, around }: { given: [StyleName, LookEntry][]; around: Environment }): DraftCell {
    const { node, look } = box;
    reportCell(this.making, box);
    const entries: LookEntries = new Map([...given.map(([name, entry]): [StyleName, LookEntry] => [name, ofNoRule(entry)]), ...look.entries].filter(([name]) => isOfCell(name)));
    const header = node.tag === "th";
    const dressed = { node, entries, themed: header ? ("th" as const) : ("td" as const), tagLook: look.tagLook, around: look.around };
    return { ...rebased(dressed, around), header, words: this.#words(box), ...this.#span(box, "colspan"), ...this.#span(box, "rowspan") };
  }

  #span({ node }: HtmlBox, name: "colspan" | "rowspan"): { colspan?: number; rowspan?: number } {
    const text = node.attributes.get(name)?.value ?? "1";
    if (!/^[1-9]\d?$/u.test(text)) refuse(this.making, { node, code: "attribute_value", property: name, reason: `${name} is "${text}", and takes a whole number from 1 to 99` });
    return text === "1" ? {} : { [name]: Number(text) };
  }

  /** The words of a cell. Elements that hold only words are lines of it. */
  #words({ children, look }: HtmlBox): SlideWords[] {
    for (const child of children) if (isBox(child) && !isLine(child)) this.#refuseBox(child);
    return this.wording.ofLines(linesOf(children.filter(isLine)), look.environment);
  }

  #refuseBox(box: HtmlBox): void {
    const own = boxLookOf(box);
    refuse(this.making, { node: box.node, code: "cell_box", reason: `A cell holds words, <br> and <span>, and <${box.node.tag}> is a box${own.length > 0 ? ` by its ${own.join(", ")}` : ""}. Give it a column of its own, or colour the words` });
  }
}

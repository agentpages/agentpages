import type { SlideElement, Style, TableCell } from "@agentpages/deck";
import { beforeEach, expect, test, vi } from "vitest";
import { all, one, order } from "../support/pptx-xml.ts";
import { label, lengths, render, setup, style } from "../support/pptx-layout.ts";

beforeEach(setup);

const table: SlideElement = { ...label, attributes: { tag: "table" } };

/** A cell whose words say from where to where it is. */
const cell = (edges: string, more: Partial<TableCell> = {}): TableCell => ({ header: false, words: [{ text: edges }], classes: [], style: {}, ...more });

const exported = async (rows: TableCell[][], attributes: SlideElement["attributes"] = {}) => {
  vi.spyOn(HTMLTableCellElement.prototype, "getBoundingClientRect").mockImplementation(function rect(this: HTMLTableCellElement) {
    const [left, right] = this.textContent.split("-").map(Number);
    return new DOMRect(left, 0, Number(right) - Number(left), 20);
  });
  const { page, losses } = await render([{ ...table, attributes: { ...table.attributes, ...attributes } }], new Map([["label", { rows }]]));
  return { page, losses, widths: all(page, "gridCol").map((column) => lengths(column, ["w"])[0]) };
};

const styled = (look: Style) => exported([[cell("0-240", { style: { ...style, ...look } })]]);

test("[SLIDE-44] each column is as wide as the cells that are in it alone", async () => {
  const { widths, page } = await exported([[cell("10-110", { colspan: 2 }), cell("110-200")], [cell("10-40"), cell("40-110"), cell("110-200")]]);

  expect(widths).toStrictEqual([30, 70, 90]);
  expect(all(page, "tc").slice(0, 2).map((node) => [node.getAttribute("gridSpan"), node.getAttribute("hMerge")])).toStrictEqual([["2", "false"], [null, "true"]]);
});

test("[SLIDE-44] columns that no cell is in alone share the width of those that span them", async () => {
  expect((await exported([[cell("0-90", { colspan: 3 }), cell("90-110")]])).widths).toStrictEqual([30, 30, 30, 20]);
  expect((await exported([[cell("0-60", { colspan: 2 }), cell("60-90")], [cell("0-20"), cell("20-90", { colspan: 2 })]])).widths).toStrictEqual([20, 40, 30]);
});

test("[SLIDE-44] a cell of more rows keeps its column in each of them, and the row after has it free again", async () => {
  const { widths, page } = await exported([
    [cell("0-50", { rowspan: 2 }), cell("50-200", { colspan: 2 })],
    [cell("50-80"), cell("80-200")],
    [cell("0-50"), cell("50-80"), cell("80-200")],
  ]);

  expect(widths).toStrictEqual([50, 30, 120]);
  expect(all(page, "tr").map((row) => all(row, "t").map((node) => node.textContent))).toStrictEqual([["0-50", "50-200"], ["50-80", "80-200"], ["0-50", "50-80", "80-200"]]);
});

test("[SLIDE-44] the cells beside one of more rows begin after all the columns that it has", async () => {
  expect((await exported([[cell("0-50", { rowspan: 2 }), cell("50-200", { colspan: 2 })], [cell("50-80"), cell("80-200")]])).widths).toStrictEqual([50, 30, 120]);
  expect((await exported([[cell("0-20"), cell("20-60"), cell("60-90")], [cell("0-60", { colspan: 2, rowspan: 2 }), cell("60-90")], [cell("60-90")]])).widths).toStrictEqual([20, 40, 30]);
});

test("[SLIDE-44] a table without rows is left out and reported", async () => {
  expect((await exported([])).losses).toStrictEqual(["Could not export text"]);
});

test("[SLIDE-44] a cell keeps its fill, and loses its turn, its effects and a shared baseline", async () => {
  const looks: Style[] = [{ background: "#006655" }, { transform: "rotate(5deg)" }, { transform: "none" }, { opacity: "0.5" }, { "vertical-align": "baseline" }, { "vertical-align": "middle" }];
  const cells = await Promise.all(looks.map(styled));

  expect(cells.map(({ losses }) => losses)).toStrictEqual([[], ["Cell rotation"], [], ["Element opacity"], ["Cell baseline alignment"], []]);
  expect(cells.map(({ page }) => one(page, "tcPr").getAttribute("anchor"))).toStrictEqual(["ctr", "ctr", "ctr", "ctr", "t", "ctr"]);
  expect(cells.map(({ page }) => order(one(page, "tcPr")).split(" ").at(-1))).toStrictEqual(["solidFill", ...looks.slice(1).map(() => "noFill")]);
});

test("[SLIDE-44] an rtl table measures from its right edge and keeps its visual column order", async () => {
  const rows = [
    [cell("110-200", { rowspan: 2 }), cell("10-110", { colspan: 2 })],
    [cell("40-110"), cell("10-40")],
  ];
  const { widths, page, losses } = await exported(rows, { dir: "rtl" });

  expect(losses).toStrictEqual([]);
  expect(widths).toStrictEqual([30, 70, 90]);
  expect(all(page, "tr").map((row) => all(row, "t").map((node) => node.textContent))).toStrictEqual([["10-110", "110-200"], ["10-40", "40-110"]]);
});

test("[SLIDE-44] rows with fewer cells than the table fill their uncovered columns", async () => {
  const { widths, page, losses } = await exported([[cell("0-50")], [cell("0-50"), cell("50-80"), cell("80-200")]]);

  expect(losses).toStrictEqual([]);
  expect(widths).toStrictEqual([50, 30, 120]);
  expect(all(page, "tr").map((row) => all(row, "tc").length)).toStrictEqual([3, 3]);
  expect(all(page, "tr").map((row) => all(row, "t").map((node) => node.textContent))).toStrictEqual([["0-50"], ["0-50", "50-80", "80-200"]]);
});

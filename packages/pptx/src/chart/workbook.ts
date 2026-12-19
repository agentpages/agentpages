import type { LaidOutChart } from "../model/deck.js";
import { Archive } from "../office/archive.js";
import { Relationships } from "../office/relationships.js";
import { escapeXml, R, tag } from "../office/xml.js";

const S = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";

export const column = (at: number): string =>
  (at < 26 ? "" : column(Math.floor(at / 26) - 1)) + String.fromCodePoint(65 + at % 26);

const cell = (value: string | number | null, r: string): string => {
  if (value === null) return "";
  if (typeof value === "number") return tag("c", { r, $: tag("v", { $: String(value) }) });
  const text = escapeXml(value.replaceAll(/_(?=x[\da-f]{4}_)/giu, "_x005F_"));
  return tag("c", { r, t: "inlineStr", $: tag("is", { $: tag("t", { "xml:space": "preserve", $: text }) }) });
};

const row = (values: readonly (string | number | null)[], at: number): string =>
  tag("row", { r: at, $: values.map((value, index) => cell(value, column(index) + String(at))).join("") });

export const workbook = ({ category, categories, series }: LaidOutChart): Promise<Uint8Array> => {
  const book = new Archive();
  const links = new Relationships();
  const sheet = tag("sheet", { name: "Data", sheetId: 1, "r:id": links.add("worksheet", "worksheets/sheet1.xml") });
  const header = row([category, ...series.map(({ name }) => name)], 1);
  const rows = categories.map((label, at) => row([label, ...series.map(({ values }) => values[at] ?? null)], at + 2));
  book.part("xl/workbook.xml", {
    type: "spreadsheetml.sheet.main+xml", links,
    data: tag("workbook", { xmlns: S, "xmlns:r": R, $: tag("sheets", { $: sheet }) }),
  });
  book.part("xl/worksheets/sheet1.xml", {
    type: "spreadsheetml.worksheet+xml",
    data: tag("worksheet", { xmlns: S, $: tag("sheetData", { $: header + rows.join("") }) }),
  });
  return book.bytes("xl/workbook.xml");
};

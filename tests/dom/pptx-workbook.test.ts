import JSZip from "jszip";
import { assert, expect, test } from "vitest";
import { example, one, xml } from "../support/pptx-xml.ts";

test("[SLIDE-43] the sheet behind a chart holds its cells and no other text, with nothing for a gap", async () => {
  const { deck } = await example();
  const [book] = deck.file(/\.xlsx$/u);
  assert(book);
  const sheet = await xml(await JSZip.loadAsync(await book.async("uint8array")), "xl/worksheets/sheet1.xml");

  expect([...one(sheet, "sheetData").children].map((row) => row.textContent)).toStrictEqual(["MonthBeachReef", "May1215", "June15", "July288"]);
  expect(one(sheet, "sheetData").textContent).toBe("MonthBeachReefMay1215June15July288");
});

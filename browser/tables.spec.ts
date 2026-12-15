import { expect, type FrameLocator, type Locator, type Page } from "@playwright/test";
import type { Agent, Doc } from "./support/agent.ts";
import { openDoc, PHONE, test } from "./support/test.ts";

const TABLE = "| Item | Owner |\n|---|---|\n| Ship | Ann |\n| Test | Bob |";

/** A document with a table that the agent wrote, and the id of the table. */
const withTable = async (doc: Doc, markdown = TABLE): Promise<string> => {
  const text = await doc.edit({ op: "insert", at: { root: true }, side: "end", content: { markdown } });
  return /^@(\w+)/u.exec(text)?.[1] ?? "";
};

const frameOf = (page: Page): FrameLocator => page.frameLocator("iframe");

/** A document with the table, open in the editor. */
const opened = async (page: Page, agent: Agent): Promise<{ doc: Doc; editor: Locator }> => {
  const doc = await agent.publish();
  await withTable(doc);
  return { doc, editor: await openDoc(page, doc) };
};

/** Drags the mouse from one point to another. */
const drag = async (page: Page, [from, to]: [{ x: number; y: number }, { x: number; y: number }]): Promise<void> => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
};

test("[DOC-26] [DOC-35] a person types in the cells of a table an agent wrote, going on with Tab, and the agent reads them in place", async ({ page, agent }) => {
  const { doc, editor } = await opened(page, agent);
  await editor.getByText("Ann").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" and Cara");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Run");
  await editor.getByText("Bob").click();
  await page.keyboard.press("End");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Fix");

  await expect.poll(doc.markdown).toBe("| Item | Owner |\n|---|---|\n| Ship | Ann and Cara |\n| Run | Bob |\n| Fix |  |");
});

test("[DOC-28] [DOC-31] [DOC-30] a person adds a column from the grip above it, and fills and aligns it", async ({ page, agent }) => {
  const { doc, editor } = await opened(page, agent);
  await editor.getByText("Owner").click();
  const frame = frameOf(page);
  await frame.getByRole("button", { name: "Column menu" }).click();
  await frame.getByRole("button", { name: "Insert column right" }).click();
  await page.keyboard.type("Due");
  await frame.getByRole("button", { name: "Column menu" }).click();
  await frame.getByRole("button", { name: "Align right" }).click();
  await frame.getByRole("button", { name: "Column menu" }).click();
  await frame.getByRole("button", { name: "Green fill" }).click();

  await expect.poll(doc.text).toBe("@ (row 1 col 3: color=green) (row 2 col 3: color=green) (row 3 col 3: color=green)\n| Item | Owner | Due |\n|---|---|--:|\n| Ship | Ann |  |\n| Test | Bob |  |");
  await expect(editor.locator("td[data-color=green]")).toHaveCount(3);
});

test("[DOC-32] a person drags the border of a column, and the agent reads its width", async ({ page, agent }) => {
  const { doc, editor } = await opened(page, agent);
  const cell = await editor.locator("td", { hasText: "Item" }).boundingBox();
  if (cell === null) throw new Error("The cell is not on the screen.");
  const [x, y] = [cell.x + cell.width - 2, cell.y + cell.height / 2];
  await drag(page, [{ x, y }, { x: x - 60, y }]);

  await expect.poll(doc.text).toMatch(/^@ \(col 1: width=\d+\) \(col 2: width=\d+\)\n\| Item/u);
  const width = Number(/col 1: width=(\d+)/u.exec(await doc.text())?.[1]);
  expect(Math.abs(width - (cell.width - 60))).toBeLessThan(4);
});

test("[DOC-33] a person selects two cells by dragging across them, merges them and splits them again", async ({ page, agent }) => {
  const { doc, editor } = await opened(page, agent);
  const [from, to] = await Promise.all([editor.getByText("Ship").boundingBox(), editor.getByText("Ann").boundingBox()]);
  if (from === null || to === null) throw new Error("The cells are not on the screen.");
  await drag(page, [{ x: from.x + 2, y: from.y + from.height / 2 }, { x: to.x + to.width, y: to.y + to.height / 2 }]);
  const frame = frameOf(page);
  await frame.getByRole("button", { name: "Row menu" }).click();
  await frame.getByRole("button", { name: "Merge cells" }).click();

  await expect.poll(doc.text).toBe("@ (row 2 col 1: colspan=2)\n| Item | Owner |\n|---|---|\n| Ship<br><br>Ann |  |\n| Test | Bob |");
  await frame.getByRole("button", { name: "Row menu" }).click();
  await frame.getByRole("button", { name: "Split cell" }).click();
  await expect.poll(doc.text).toBe("@\n| Item | Owner |\n|---|---|\n| Ship<br><br>Ann |  |\n| Test | Bob |");
});

test("[DOC-26] [DOC-56] what an agent writes in a cell appears while a person types in another", async ({ page, agent }) => {
  const doc = await agent.publish();
  const table = await withTable(doc);
  const editor = await openDoc(page, doc);
  await editor.getByText("Bob").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" Lee");
  await doc.edit({ op: "replace", target: { blocks: [table], row: 2, col: 1 }, content: { text: "Launch" }, force: true });
  await page.keyboard.type(" Kim");

  await expect(editor.locator("td", { hasText: "Launch" })).toHaveCount(1);
  await expect.poll(doc.markdown).toBe("| Item | Owner |\n|---|---|\n| Launch | Ann |\n| Test | Bob Lee Kim |");
});

test.describe("on a phone", () => {
  test.use(PHONE);

  test("[DOC-27] the grip of a row is beside the handle of the table's block, never over it", async ({ page, agent }) => {
    const { editor } = await opened(page, agent);
    await editor.getByText("Item").tap();
    const frame = frameOf(page);
    const [grip, handle] = await Promise.all([frame.getByRole("button", { name: "Row menu" }).boundingBox(), frame.getByRole("button", { name: "Block menu" }).boundingBox()]);
    if (grip === null || handle === null) throw new Error("The controls are not on the screen.");

    expect(grip.x >= handle.x + handle.width || handle.x >= grip.x + grip.width || grip.y >= handle.y + handle.height || handle.y >= grip.y + grip.height).toBe(true);
  });

  test("[DOC-26] [DOC-27] a wide table scrolls in its own box, and a person adds a row from the grip of the row", async ({ page, agent }) => {
    const doc = await agent.publish();
    const columns = Array.from({ length: 8 }, (_, at) => `Column${String(at + 1)}`);
    await withTable(doc, `| ${columns.join(" | ")} |\n|${"---|".repeat(8)}\n| ${columns.map(() => "x").join(" | ")} |`);
    const editor = await openDoc(page, doc);
    const box = editor.locator(".table");
    const [inner, outer] = await box.evaluate((element) => [element.scrollWidth, element.clientWidth]);
    const shown = await editor.evaluate((element) => [element.ownerDocument.documentElement.scrollWidth, element.ownerDocument.documentElement.clientWidth]);
    await editor.getByText("Column1").tap();
    const frame = frameOf(page);
    await frame.getByRole("button", { name: "Row menu" }).tap();
    await frame.getByRole("button", { name: "Insert row below" }).tap();

    expect(inner).toBeGreaterThan(outer);
    expect(shown[0]).toBe(shown[1]);
    await expect.poll(async () => (await doc.markdown()).split("\n").length).toBe(4);
  });
});

import { expect } from "@playwright/test";
import { openDoc, placeCaret, test } from "./support/test.ts";

const STATUS = { op: "put", collection: "enums", id: "status", data: { name: "Status", options: [{ id: "o1", name: "To do" }, { id: "o2", name: "Done", color: "green" }] } };

const bare = (text: string): string =>
  text
    .split("\n")
    .filter((line) => !line.startsWith("@"))
    .join("\n");

test("[DOC-36] a person inserts a date and picks another day, and the agent reads it as a date", async ({ page, agent }) => {
  const doc = await agent.publish({ a1: "Due" });
  const editor = await openDoc(page, doc);
  await placeCaret(editor.getByText("Due"), 3);
  await page.keyboard.type(" /date");
  await page.keyboard.press("Enter");
  await page.frameLocator("iframe").getByRole("textbox", { name: "Date" }).fill("2026-09-29");

  await expect(editor.locator('.chip[data-chip="date"]')).toHaveAttribute("data-label", /Sep 29, 2026|29 Sept? 2026/u);
  await expect.poll(async () => bare(await doc.view({ kind: "document" }))).toBe("Due :date[2026-09-29]");
});

test("[DOC-37] a person mentions themself, and the agent reads the mention as the person it acts for", async ({ page, agent }) => {
  const doc = await agent.publish({ a1: "Ask" });
  const editor = await openDoc(page, doc);
  await placeCaret(editor.getByText("Ask"), 3);
  await page.keyboard.type(" /mention");
  await page.keyboard.press("Enter");

  await expect(editor.locator('.chip[data-chip="mention"]')).toHaveAttribute("data-label", /^@\S/u);
  await expect.poll(async () => bare(await doc.view({ kind: "document" }))).toBe("Ask :mention[me]");
});

test("[DOC-38] [DOC-39] a person picks a choice and renames it once in its list, and every dropdown follows", async ({ page, agent }) => {
  const doc = await agent.publish();
  await doc.commit(STATUS);
  await doc.edit({ op: "insert", at: { root: true }, side: "end", content: { markdown: "Ship :pick[]{enum=status}\n\n| Task | State |\n|-|-|\n| Test | :pick[Done]{enum=status} |" } });
  const editor = await openDoc(page, doc);
  const [first, inCell] = [editor.locator('.chip[data-chip="pick"]').first(), editor.locator('td .chip[data-chip="pick"]')];
  await expect(first).toHaveAttribute("data-label", "Choose…");
  await first.click();
  const frame = page.frameLocator("iframe");
  await frame.getByRole("button", { name: "Done", exact: true }).click();
  await expect(first).toHaveAttribute("data-label", "Done");
  await first.click();
  await frame.getByText("Edit choices").click();
  await frame.getByRole("textbox", { name: "Name of Done" }).fill("Shipped");
  await page.keyboard.press("Tab");

  await expect(first).toHaveAttribute("data-label", "Shipped");
  await expect(inCell).toHaveAttribute("data-label", "Shipped");
  await expect(inCell).toHaveAttribute("data-tint", "green");
  await expect.poll(async () => bare(await doc.view({ kind: "document" }))).toBe("Ship :pick[Shipped]{enum=status}\n| Task | State |\n|---|---|\n| Test | :pick[Shipped]{enum=status} |");
});

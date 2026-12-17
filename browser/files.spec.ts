import { expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { wordsOf } from "./support/pdf.ts";
import { openDoc, test } from "./support/test.ts";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

test("[DOC-87] [DOC-89] a person downloads a tab as Markdown from the document's menu, and imports a Word file as a new tab", async ({ page, agent }) => {
  const doc = await agent.publish();
  await doc.edit({ op: "insert", at: { root: true }, side: "end", content: { markdown: "We ship on <u>Friday</u>" } });
  const word = await doc.file("docx");
  const editor = await openDoc(page, doc);
  await expect(editor.locator("p")).toHaveText(["We ship on Friday"]);
  const frame = page.frameLocator("iframe");
  await frame.getByRole("button", { name: "Page style" }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), frame.getByRole("button", { name: "Download Markdown" }).click()]);
  const saved = await readFile(await download.path(), "utf8");
  await expect(frame.getByText("Downloaded Tab 1.md. Underlines were dropped.")).toBeVisible();
  await frame.getByRole("group", { name: "File" }).locator('input[type="file"]').setInputFiles({ name: "Notes.docx", mimeType: DOCX, buffer: Buffer.from(word) });

  expect([download.suggestedFilename(), saved]).toStrictEqual(["Tab 1.md", "We ship on Friday"]);
  await expect(frame.getByText("Imported Notes.docx.")).toBeVisible();
  await expect(frame.locator(".tab[aria-current=page]")).toHaveText("Notes");
  await expect(editor.locator("p")).toHaveText(["We ship on Friday"]);
});

test("[DOC-87] [DOC-88] [ACCESS-5] someone without an account who may only read a page saves it as Markdown, Word and PDF", async ({ browser, agent }) => {
  const doc = await agent.publish();
  await doc.edit({ op: "insert", at: { root: true }, side: "end", content: { markdown: "We ship on Friday" } });
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(await doc.shareToRead());
  const frame = page.frameLocator("iframe");
  await expect(frame.getByRole("textbox", { name: "Document" })).toHaveAttribute("contenteditable", "false");
  await frame.getByRole("button", { name: "Page style" }).click();
  await expect(frame.getByRole("dialog", { name: "Page style" }).getByRole("button")).toHaveText(["Markdown", "Word", "PDF"]);
  const save = async (title: string): Promise<[string, Buffer]> => {
    const [download] = await Promise.all([page.waitForEvent("download"), frame.getByRole("button", { name: `Download ${title}` }).click()]);
    return [download.suggestedFilename(), await readFile(await download.path())];
  };
  const [markdown, word, pdf] = [await save("Markdown"), await save("Word"), await save("PDF")];
  const left = await doc.files();
  await context.close();

  expect([markdown[0], word[0], pdf[0]]).toStrictEqual(["Tab 1.md", "Tab 1.docx", "Tab 1.pdf"]);
  expect(markdown[1].toString()).toBe("We ship on Friday");
  expect([word[1].subarray(0, 2).toString(), pdf[1].subarray(0, 5).toString()]).toStrictEqual(["PK", "%PDF-"]);
  expect(left).toStrictEqual([]);
});

test("[FILES-20] [DOC-88] [RENDER-25] the PDF that a reader downloads has the words of its tab, and no comment, deleted word or other tab", async ({ page, browser, agent }) => {
  const doc = await agent.publish();
  await doc.edit({ op: "insert", at: { root: true }, side: "end", content: { markdown: "# Launch\n\nWe ship on **Friday** regardless" } });
  await doc.edit({ op: "replace", target: { find: "regardless" }, content: { text: "at noon" } });
  await doc.commit({ op: "put", collection: "tabs", id: "t2", data: { name: "Secret budget", order: 1 } });
  await doc.editIn("t2", [{ op: "insert", at: { root: true }, side: "end", content: { markdown: "Costs doubled" } }]);
  await openDoc(page, doc);
  await page.getByRole("button", { name: "Comments" }).click();
  await page.getByRole("textbox", { name: "Add a comment" }).fill("Between ourselves");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await doc.threads()).length).toBe(1);
  const context = await browser.newContext();
  const hers = await context.newPage();
  await hers.goto(await doc.shareToRead());
  const frame = hers.frameLocator("iframe");
  await frame.getByRole("button", { name: "Page style" }).click();
  const [download] = await Promise.all([hers.waitForEvent("download"), frame.getByRole("button", { name: "Download PDF" }).click()]);
  const words = wordsOf(await readFile(await download.path()));
  await context.close();

  expect(words).toContain("Launch");
  expect(words).toContain("We ship on Friday at noon");
  expect(words).not.toMatch(/regardless|Secret|budget|Costs|Between|ourselves|�/u);
});

/** How many sheets a PDF has. */
const sheetsIn = (pdf: Uint8Array): number => Buffer.from(pdf).toString("latin1").match(/\/Type \/Page\b/gu)?.length ?? 0;

test("[DOC-88] [RENDER-25] a person and an agent get a PDF of a tab, on as many sheets as its text takes", async ({ page, agent }) => {
  const doc = await agent.publish();
  await doc.edit({ op: "insert", at: { root: true }, side: "end", content: { markdown: "One line" } });
  await doc.commit({ op: "put", collection: "tabs", id: "t2", data: { name: "Long", order: 1 } });
  await openDoc(page, doc);
  const frame = page.frameLocator("iframe");
  await frame.getByRole("button", { name: "Long", exact: true }).click();
  const editor = frame.getByRole("textbox", { name: "Document" });
  await editor.click();
  await page.keyboard.insertText("A long text. ".repeat(900));
  await expect.poll(() => doc.markdown("t2")).toContain("A long text. ".repeat(900).trim());
  await frame.getByRole("button", { name: "Page style" }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), frame.getByRole("button", { name: "Download PDF" }).click()]);
  const [hers, short] = [await readFile(await download.path()), await doc.file("pdf")];

  expect(download.suggestedFilename()).toBe("Long.pdf");
  expect(hers.subarray(0, 5).toString()).toBe("%PDF-");
  expect(sheetsIn(short)).toBe(1);
  expect(sheetsIn(hers)).toBeGreaterThan(1);
});

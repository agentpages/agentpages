import { expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { wordsOf } from "./support/pdf.ts";
import { openDoc, test } from "./support/test.ts";

test("[DOC-57] [DOC-66] [VIEW-10] [VIEW-11] a person comments on selected words and asks the agent, which finds the thread and answers", async ({ page, agent }) => {
  const doc = await agent.publish({ a1: "We ship on Friday" });
  const frame = page.frameLocator("iframe");
  const editor = await openDoc(page, doc);
  await editor.getByText("We ship on Friday").dblclick();
  await frame.getByRole("button", { name: "Comment" }).click();
  await page.getByRole("textbox", { name: "Add a comment" }).fill("Can we make it Monday?");
  await page.getByRole("button", { name: "Ask the agent" }).first().click();

  await expect(page.locator("aside blockquote").first()).toHaveText("Friday");
  await expect(editor.locator(".thread")).toHaveText("Friday");
  await expect.poll(async () => JSON.stringify(await doc.tool("comments_list", { to: "agent" }))).toContain('"words":"Friday"');
  const [thread] = await doc.threads();
  await doc.tool("comments_reply", { opId: randomUUID(), threadId: thread?.id, body: "Yes, Monday works." });
  await expect(page.getByText("Yes, Monday works.")).toBeVisible();
});

test("[DOC-58] a person comments on a cell of a table, and the agent finds the thread by what the cell says", async ({ page, agent }) => {
  const doc = await agent.publish();
  await doc.edit({ op: "insert", at: { root: true }, side: "end", content: { markdown: "| Item | Owner |\n|---|---|\n| Ship | Ann |" } });
  const editor = await openDoc(page, doc);
  await editor.getByText("Ann").click();
  await page.frameLocator("iframe").getByRole("button", { name: "Row menu" }).click();
  await page.frameLocator("iframe").getByRole("button", { name: "Comment on the cell" }).click();
  await page.getByRole("textbox", { name: "Add a comment" }).fill("Is Ann free?");
  await page.getByRole("button", { name: "Ask the agent" }).first().click();

  await expect(editor.locator("td.thread")).toHaveText("Ann");
  await expect.poll(async () => JSON.stringify(await doc.tool("comments_list", { to: "agent" }))).toContain('"words":"Ann"');
});

test("[DOC-64] [VIEW-12] an agent comments on quoted words, a person finds the thread from its words, and it stays on them as the agent rewords", async ({ page, agent }) => {
  const doc = await agent.publish({ a1: "Ask Ana about the servers" });
  await doc.tool("comments_start", { opId: randomUUID(), body: "Which servers?", anchor: { find: "the servers" } });
  const editor = await openDoc(page, doc);
  await page.getByRole("button", { name: /Comments/u }).click();
  await editor.locator(".thread").click();

  await expect(page.locator("aside li.selected")).toContainText("Which servers?");
  await doc.tool("doc_edit", { opId: randomUUID(), ops: [{ op: "replace", target: { find: "Ana" }, content: { text: "Bo" } }] });
  await expect(editor).toContainText("Ask Bo about");
  await expect(editor.locator(".thread")).toHaveText("the servers");
});

test("[DOC-67] [DOC-68] [DOC-69] a person suggests, the agent reads it as theirs, and the person accepts the agent's own suggestion", async ({ page, agent }) => {
  const doc = await agent.publish({ a1: "We ship on Friday" });
  const editor = await openDoc(page, doc);
  const frame = page.frameLocator("iframe");
  await frame.getByRole("button", { name: "Suggesting" }).click();
  await editor.getByText("We ship on Friday").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" soon");

  await expect(editor.locator("ins")).toHaveText(" soon");
  await expect.poll(doc.markdown).toMatch(/<ins s="\w+" by="[^"]+">soon<\/ins>/u);
  await frame.getByRole("button", { name: "Reject all" }).click();
  await expect.poll(doc.markdown).toBe("We ship on Friday");
  await doc.tool("doc_edit", { opId: randomUUID(), suggest: true, ops: [{ op: "replace", target: { find: "Friday" }, content: { text: "Monday" } }] });
  await editor.locator("ins").click();
  await frame.getByRole("button", { name: "Accept", exact: true }).click();
  await expect.poll(doc.markdown).toBe("We ship on Monday");
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 760 } });

  test("[DOC-62] [DOC-63] a person reacts to a comment and resolves it", async ({ page, agent }) => {
    const doc = await agent.publish({ a1: "Plan" });
    await doc.tool("comments_start", { opId: randomUUID(), body: "Looks good", anchor: { find: "Plan" } });
    await openDoc(page, doc);
    await page.getByRole("button", { name: /Comments/u }).tap();
    await page.locator("summary[aria-label=React]").tap();
    await page.getByRole("button", { name: "🎉" }).tap();
    await page.getByRole("button", { name: "Resolve" }).tap();

    await expect(page.getByRole("button", { name: "Reopen" })).toBeVisible();
    await expect.poll(async () => JSON.stringify(await doc.threads())).toContain('"emoji":"🎉"');
  });
});

test("[DOC-57] [DOC-67] [PROSE-56] a PDF has the document as it stands, with no suggestion and no mark of a comment", async ({ agent }) => {
  const doc = await agent.publish({ a1: "We ship on Friday" });
  await doc.tool("comments_start", { opId: randomUUID(), body: "Firm?", anchor: { find: "Friday" } });
  await doc.edit({ op: "insert", at: { root: true }, side: "end", content: { markdown: "Old line" } });
  const ops = [{ op: "replace", target: { find: "Friday" }, content: { text: "Monday" } }, { op: "delete", target: { find: "Old line" } }, { op: "insert", at: { root: true }, side: "end", content: { markdown: "New line" } }];
  await doc.tool("doc_edit", { opId: randomUUID(), suggest: true, ops });
  const words = wordsOf(await doc.file("pdf"));

  expect(words).toMatch(/We ship on Friday\s*Old line/u);
  expect(words).not.toMatch(/Monday|New/u);
});

test("[DOC-57] [VIEW-11] [PROSE-41] a person comments on a chart from its block menu, and the agent finds the thread by the chart's title", async ({ page, agent }) => {
  const doc = await agent.publish();
  await doc.edit({ op: "insert", at: { root: true }, side: "end", content: { markdown: '```chart\n{"mark": "bar", "x": "Month", "y": ["Sales"], "title": "Sales by month"}\n\nMonth,Sales\nMay,3\n```' } });
  const editor = await openDoc(page, doc);
  const frame = page.frameLocator("iframe");
  await editor.locator(".chart").hover();
  await frame.getByRole("button", { name: "Block menu" }).click();
  await frame.getByRole("button", { name: "Comment on the block" }).click();
  await page.getByRole("textbox", { name: "Add a comment" }).fill("Is this net?");
  await page.getByRole("button", { name: "Ask the agent" }).first().click();

  await expect(editor.locator("pre.thread")).toBeVisible();
  await expect(page.locator("aside blockquote").first()).toHaveText("Sales by month");
  await expect.poll(async () => JSON.stringify(await doc.tool("comments_list", { to: "agent" }))).toContain('"words":"Sales by month"');
});

test("[DOC-67] the bar above a document covers neither the heading a person goes to nor the line they move up to", async ({ page, agent }) => {
  const doc = await agent.publish();
  const lines = Array.from({ length: 60 }, (_, at) => `Line ${String(at)}`).join("\n\n");
  await doc.edit({ op: "insert", at: { root: true }, side: "end", content: { markdown: `::toc\n\n${lines}\n\n# Risks\n\n${lines}` } });
  const editor = await openDoc(page, doc);
  const bar = page.frameLocator("iframe").getByRole("toolbar", { name: "Review" });
  const bottomOfBar = (): Promise<number> => bar.evaluate((element) => element.getBoundingClientRect().bottom);
  const topOf = (selector: string, text: string): Promise<number> => editor.locator(selector, { hasText: text }).first().evaluate((element) => element.getBoundingClientRect().top);
  await editor.locator("nav a", { hasText: "Risks" }).click();
  await expect(editor.locator("h1")).toBeInViewport({ ratio: 1 });
  await expect.poll(async () => (await topOf("h1", "Risks")) - (await bottomOfBar())).toBeLessThan(40);

  expect(await topOf("h1", "Risks")).toBeGreaterThanOrEqual(await bottomOfBar());
  await editor.locator("h1").click();
  await Array.from({ length: 20 }).reduce<Promise<void>>(async (before) => {
    await before;
    await page.keyboard.press("ArrowUp");
  }, Promise.resolve());
  await expect.poll(() => topOf("p", "Line 40")).toBeGreaterThanOrEqual(await bottomOfBar());
});

import { runsIn } from "@agentpages/prose";
import { expect, type Locator, type Page } from "@playwright/test";
import type { Agent, Doc } from "./support/agent.ts";
import { openDoc, placeCaret, test } from "./support/test.ts";

test("[SHELL-6] a sign-in link leaves no token in the address or in the browser", async ({ page, command }) => {
  const kept = await page.evaluate(() => JSON.stringify(Object.entries(localStorage)));

  expect(page.url()).toBe(`${command.origin}/signin`);
  expect(kept).toContain("agentpages.session");
  expect(kept).not.toContain(command.token);
});

/** A document that says "First", with the caret at its end. */
const typing = async (page: Page, agent: Agent): Promise<{ doc: Doc; editor: Locator }> => {
  const doc = await agent.publish({ a1: "First" });
  const editor = await openDoc(page, doc);
  await placeCaret(editor.getByText("First"), 5);
  return { doc, editor };
};

test("a person who edits clicks into a link to type there, and opens it in a new tab with Mod", async ({ page, agent, command, context }) => {
  const address = `${command.origin}/elsewhere`;
  const doc = await agent.publish({ a1: { text: "the site", link: address } });
  const editor = await openDoc(page, doc);
  const link = editor.getByRole("link");
  await link.click();
  const opening = context.waitForEvent("page");
  await link.click({ modifiers: ["ControlOrMeta"] });
  const opened = await opening;
  await page.bringToFront();
  await page.keyboard.type("!");

  expect([opened.url(), await opened.evaluate((): unknown => window.opener),context.pages().length]).toEqual([address, null, 2]);
  await expect(link).toHaveText(/^\w+ ?\w*!\w* ?\w*$/u);
  expect((await link.textContent())?.replace("!", "")).toBe("the site");
});

/** What goes wrong in a page and its frames from now on. */
const errorsOf = (page: Page): string[] => {
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
};

test("[STATE-5] what a person types reaches the agent, and stays after a reload", async ({ page, agent }) => {
  const errors = errorsOf(page);
  const { doc, editor } = await typing(page, agent);
  await page.keyboard.type(" thing");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Second");
  await expect.poll(doc.read).toEqual(["paragraph: First thing", "paragraph: Second"]);
  await page.reload();

  await expect(editor.locator("p")).toHaveText(["First thing", "Second"]);
  expect(errors).toEqual([]);
});

test("[STATE-21] what an agent writes appears without a reload, and leaves the caret where it is", async ({ page, agent }) => {
  const doc = await agent.publish({ a2: "First", a3: "Second" });
  const editor = await openDoc(page, doc);
  const loaded = await editor.evaluate(() => performance.timeOrigin);
  await placeCaret(editor.getByText("Second"), 3);
  await doc.write("a2", "First, by the agent");
  await doc.write("a4", "From the agent");
  await expect(editor.locator("p")).toHaveText(["First, by the agent", "Second", "From the agent"]);
  await page.keyboard.type("-");

  await expect(editor.locator("p")).toHaveText(["First, by the agent", "Sec-ond", "From the agent"]);
  await expect.poll(doc.read).toContain("paragraph: Sec-ond");
  expect(await editor.evaluate(() => performance.timeOrigin)).toBe(loaded);
});

/** How many milliseconds each of some paragraphs takes to appear after the agent wrote it. */
const arrivals = async (editor: Locator, [doc, ...ids]: [Doc, ...string[]]): Promise<number[]> => {
  const [id, ...others] = ids;
  if (id === undefined) return [];
  await editor.page().waitForTimeout(300);
  await doc.write(id, `Paragraph ${id}`);
  const written = performance.now();
  await editor.getByText(`Paragraph ${id}`).waitFor();
  return [performance.now() - written, ...(await arrivals(editor, [doc, ...others]))];
};

test("[HOST-14] [HOST-18] what an agent writes appears at once, each time", async ({ page, agent }) => {
  const doc = await agent.publish({ a1: "First" });
  const editor = await openDoc(page, doc);
  const took = await arrivals(editor, [doc, "b1", "b2", "b3", "b4", "b5"]);

  expect(took.toSorted((a, b) => a - b)[2]).toBeLessThan(300);
});

test("a person undoes what they typed, and redoes it", async ({ page, agent }) => {
  const { doc } = await typing(page, agent);
  await page.keyboard.type("!");
  await expect.poll(doc.read).toEqual(["paragraph: First!"]);
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(doc.read).toEqual(["paragraph: First"]);
  await page.keyboard.press("ControlOrMeta+Shift+z");

  await expect.poll(doc.read).toEqual(["paragraph: First!"]);
});

test("undo takes back what the person typed, and nothing the agent wrote meanwhile", async ({ page, agent }) => {
  const doc = await agent.publish({ a1: "First", a2: "Second" });
  const editor = await openDoc(page, doc);
  await placeCaret(editor.getByText("First"), 5);
  await page.keyboard.type("!");
  await expect.poll(doc.read).toContain("paragraph: First!");
  await doc.write("a2", "Second, by the agent");
  await expect(editor.locator("p")).toHaveText(["First!", "Second, by the agent"]);
  await page.keyboard.press("ControlOrMeta+z");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(editor.locator("p")).toHaveText(["First", "Second, by the agent"]);

  await expect.poll(doc.read).toEqual(["paragraph: First", "paragraph: Second, by the agent"]);
});

test("[REL-19] what a person types while the network is down is saved when it is back", async ({ page, agent, context }) => {
  const { doc, editor } = await typing(page, agent);
  const refused = page.waitForEvent("requestfailed", (request) => request.url().endsWith("/view"));
  await context.setOffline(true);
  await page.keyboard.type(" offline");
  await refused;
  await expect(page.getByText("Reconnecting…")).toBeVisible();
  await expect(doc.read()).resolves.toEqual(["paragraph: First"]);
  await context.setOffline(false);

  await expect.poll(doc.read).toEqual(["paragraph: First offline"]);
  await expect(page.getByText("Reconnecting…")).toBeHidden();
  await expect(editor.locator("p")).toHaveText(["First offline"]);
});

const COPIED = `
  <h2>Plan</h2>
  <p>See <a href="https://example.com/">the site</a>, not <a href="javascript:alert(1)">the trap</a>.</p>
  <ul><li>One<ul><li>Inner</li></ul></li><li>Two</li></ul>
`;

test("what a person copied from a web page is pasted as blocks, without a link that runs script", async ({ page, agent, context }) => {
  const doc = await agent.publish();
  const editor = await openDoc(page, doc);
  const source = await context.newPage();
  await source.setContent(COPIED);
  await source.keyboard.press("ControlOrMeta+a");
  await source.keyboard.press("ControlOrMeta+c");
  await page.bringToFront();
  const pasted = editor.evaluate(
    () =>
      new Promise((resolve) => {
        document.addEventListener("paste", (event) => { resolve(event.clipboardData?.getData("text/html")); }, { capture: true });
      }),
  );
  await editor.click();
  await page.keyboard.press("ControlOrMeta+v");

  expect(await pasted).toContain("javascript:alert(1)");
  await expect.poll(doc.read).toEqual([
    "heading: Plan",
    "paragraph: See the site, not the trap.",
    "bullet: One",
    "bullet: Inner < 1",
    "bullet: Two",
  ]);
  const words = JSON.stringify(runsIn(await doc.body()).map(({ ops }) => ops));

  expect(words).toContain("https://example.com/");
  expect(words).not.toContain("javascript");
  await expect(editor.locator("a")).toHaveText(["the site"]);
});

test("two people type in one paragraph, letter by letter, and an agent before them", async ({ page, agent, context }) => {
  const doc = await agent.publish({ a1: "First" });
  const editor = await openDoc(page, doc);
  const other = await context.newPage();
  const theirs = await openDoc(other, doc);
  await placeCaret(theirs.getByText("First"), 5);
  await placeCaret(editor.getByText("First"), 0);
  await page.keyboard.type("The ");
  await other.keyboard.type(" day");
  await expect(theirs.locator("p")).toHaveText(["The First day"]);
  await expect(editor.locator("p")).toHaveText(["The First day"]);
  await other.keyboard.type("!");
  await page.keyboard.type("very ");

  await expect.poll(doc.read).toEqual(["paragraph: The very First day!"]);
});

test("Markdown typed in an empty page makes headings, lists and tasks, numbered and ticked", async ({ page, agent }) => {
  const doc = await agent.publish();
  const editor = await openDoc(page, doc);
  await editor.click();
  await page.keyboard.type("# Plan\n3. three\nfour\n");
  await page.keyboard.press("Tab");
  await page.keyboard.type("a\n\n\n[ ] do it");
  await editor.getByRole("checkbox").click();
  const numbers = await editor.locator("li").evaluateAll((items) => items.map((item) => getComputedStyle(item, "::before").content));

  await expect.poll(doc.read).toEqual(["heading: Plan", "ordered: three", "ordered: four", "ordered: a < 1", "check: do it"]);
  expect(numbers).toEqual(['counter(at0) "."', 'counter(at0) "."', 'counter(at1, lower-alpha) "."', "none"]);
  await expect(editor.getByRole("checkbox")).toHaveAttribute("aria-checked", "true");
});

test("what a person composes is not broken off by what an agent writes in the same paragraph", async ({ page, agent, context }) => {
  const { doc, editor } = await typing(page, agent);
  const devtools = await context.newCDPSession(page);
  await devtools.send("Input.imeSetComposition", { text: "に", selectionStart: 1, selectionEnd: 1 });
  await doc.write("a2", "by the agent");
  await page.waitForTimeout(1500);
  await devtools.send("Input.imeSetComposition", { text: "にほ", selectionStart: 2, selectionEnd: 2 });
  await devtools.send("Input.insertText", { text: "日本" });

  await expect(editor.locator("p")).toHaveText(["First日本", "by the agent"]);
  await expect.poll(doc.read).toEqual(["paragraph: First日本", "paragraph: by the agent"]);
});

/** The button above a document that turns suggesting on. */
const suggestingIn = (page: Page): Locator => page.frameLocator("iframe").getByRole("button", { name: "Suggesting" });

/** Goes past the bar above a document into its editor by key, and out of it by another. */
const passThrough = async (editor: Locator, out: string): Promise<void> => {
  const { keyboard } = editor.page();
  await keyboard.press("Tab");
  await expect(suggestingIn(editor.page())).toBeFocused();
  await keyboard.press("Tab");
  await expect(editor).toBeFocused();
  await keyboard.press("Escape");
  await keyboard.press(out);
};

test("[SHELL-9] a person comments with the keyboard alone, and the agent reads it", async ({ page, agent }) => {
  const doc = await agent.publish({ a1: "First" });
  const editor = await openDoc(page, doc);
  const { keyboard } = page;
  await passThrough(editor, "Shift+Tab");
  await expect(suggestingIn(page)).toBeFocused();
  await keyboard.press("Shift+Tab");
  await expect(page.getByRole("button", { name: "Comments" })).toBeFocused();
  await keyboard.press("Enter");
  await expect(page.getByRole("complementary", { name: "Comments" })).toBeVisible();
  await passThrough(editor, "Tab");
  await expect(page.frameLocator("iframe").getByRole("button", { name: "Page style" })).toBeFocused();
  await keyboard.press("Tab");
  await expect(page.frameLocator("iframe").getByRole("button", { name: "Version history" })).toBeFocused();
  await keyboard.press("Tab");
  await expect(page.frameLocator("iframe").getByRole("button", { name: "Add tab" })).toBeFocused();
  await keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Close" })).toBeFocused();
  await keyboard.press("Tab");
  await expect(page.getByRole("textbox", { name: "Add a comment" })).toBeFocused();
  await keyboard.type("Is this right?");
  await keyboard.press("Tab");
  await keyboard.press("Enter");

  await expect(page.getByRole("listitem").filter({ hasText: "Is this right?" }).first()).toBeVisible();
  expect((await doc.threads()).flatMap(({ entries }) => entries.map(({ body }) => body))).toEqual(["Is this right?"]);
});

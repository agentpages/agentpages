import { expect, type Locator } from "@playwright/test";
import { drag, middleOf } from "./support/edit.ts";
import { editDeck, onStage, type OpenEditor, saidIn } from "./support/deck.ts";
import { test } from "./support/test.ts";

const THREE = ["One", "Two", "Three"].map((title) => `<section style="background:#fef3c7"><h1>${title}</h1></section>`).join("");

const thumb = ({ view }: OpenEditor, number: number): Locator => view.locator("[data-slide] button").nth(number - 1);

const titles = ({ view }: OpenEditor): Promise<(string | null)[]> =>
  view.locator("[data-slide] button").evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label")));

const expectUndone = async (editor: OpenEditor): Promise<void> => {
  await editor.page.keyboard.press("ControlOrMeta+z");
  expect(await titles(editor)).toStrictEqual(["Slide 1 of 3: One", "Slide 2 of 3: Two", "Slide 3 of 3: Three"]);
};

const tool = ({ view }: OpenEditor, name: string): Locator => view.getByRole("group", { name: "Slide", exact: true }).getByRole("button", { name });

test("[DECK-71] a slide is added after the one that a person is at, with the look of that", async ({ page, command }) => {
  const editor = await editDeck(page, { command, html: THREE });
  await tool(editor, "Add").click();

  expect(await titles(editor)).toStrictEqual(["Slide 1 of 4: One", "Slide 2 of 4", "Slide 3 of 4: Two", "Slide 4 of 4: Three"]);
  await expect(editor.view.locator(".count")).toHaveText("2 / 4");
  await expect(editor.view.locator(".box section")).toHaveCSS("background-color", "rgb(254, 243, 199)");
  await expect(saidIn(editor)).toHaveText("Slide added. Slide 2 of 4");
  await expectUndone(editor);
});

test("[DECK-71] a slide is dragged to another place in the strip, and stays picked", async ({ page, command }) => {
  const editor = await editDeck(page, { command, html: THREE });
  const [from, to] = [await middleOf(thumb(editor, 1)), await middleOf(thumb(editor, 3))];
  await drag(page, [from, { x: to.x, y: to.y + 20 }]);

  expect(await titles(editor)).toStrictEqual(["Slide 1 of 3: Two", "Slide 2 of 3: Three", "Slide 3 of 3: One"]);
  await expect(editor.view.locator(".count")).toHaveText("3 / 3");
  await expectUndone(editor);
});

test("[DECK-71] Alt with an arrow moves the slide that has the focus", async ({ page, command }) => {
  const editor = await editDeck(page, { command, html: THREE });
  await thumb(editor, 1).click();
  await page.keyboard.press("Alt+ArrowDown");

  expect(await titles(editor)).toStrictEqual(["Slide 1 of 3: Two", "Slide 2 of 3: One", "Slide 3 of 3: Three"]);
  await expect(thumb(editor, 2)).toBeFocused();
});

test("[DECK-71] a slide is duplicated with all that is on it", async ({ page, command }) => {
  const editor = await editDeck(page, { command, html: THREE });
  await thumb(editor, 2).click();
  await tool(editor, "Duplicate").click();

  expect(await titles(editor)).toStrictEqual(["Slide 1 of 4: One", "Slide 2 of 4: Two", "Slide 3 of 4: Two", "Slide 4 of 4: Three"]);
  await expect(onStage(editor, "Two")).toBeVisible();
});

test("[DECK-71] a slide is skipped and shown again, and deleted with the key", async ({ page, command }) => {
  const editor = await editDeck(page, { command, html: THREE });
  await thumb(editor, 2).click();
  await tool(editor, "Skip").click();
  await expect(tool(editor, "Skip")).toHaveAttribute("aria-pressed", "true");
  const skipped = await titles(editor);
  await tool(editor, "Skip").click();
  await thumb(editor, 2).click();
  await page.keyboard.press("Delete");

  expect(skipped[1]).toBe("Slide 2 of 3, skipped: Two");
  expect(await titles(editor)).toStrictEqual(["Slide 1 of 2: One", "Slide 2 of 2: Three"]);
  await expect(thumb(editor, 2)).toBeFocused();
});

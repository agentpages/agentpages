import { expect, type Page } from "@playwright/test";
import type { Command } from "./support/command.ts";
import { middleOf, pull } from "./support/edit.ts";
import { dragBy, editDeck, onStage, openEditor, type OpenEditor, orderIn, outlinesIn, placeOf, saidIn, sectionOf } from "./support/deck.ts";
import { test } from "./support/test.ts";

const BOX = "position:absolute;width:300px;height:200px;background:#fce7f3;font-size:40px";

const TWO = `<section><shape kind="rect" style="${BOX};left:200px;top:200px">A</shape><shape kind="rect" style="${BOX};left:800px;top:240px">B</shape></section>`;

/** Two windows of one deck. */
const together = async (page: Page, command: Command): Promise<[OpenEditor, OpenEditor]> => {
  const one = await editDeck(page, { command, html: TWO });
  return [one, await openEditor(await page.context().newPage(), one.deck)];
};

test("[DECK-68] two people change one element at the same time, and each change stays", async ({ page, command }) => {
  const [one, two] = await together(page, command);
  const { x, y } = await middleOf(onStage(one, "A"));
  await one.page.keyboard.down("Alt");
  await pull(one.page, [{ x, y }, { x: x + 100, y: y + 100 }]);
  await onStage(two, "A").click();
  await two.page.keyboard.down("Alt");
  await dragBy(two, { what: two.view.locator('[data-handle="e"]'), by: { x: 100, y: 0 } });
  await expect(onStage(one, "A")).toHaveCSS("width", "400px");
  const held = await placeOf(onStage(one, "A"));
  await one.page.mouse.up();
  await expect.poll(() => placeOf(onStage(two, "A"))).toStrictEqual(held);

  expect(held.left).toBeGreaterThan(300);
  expect(await placeOf(onStage(one, "A"))).toStrictEqual(held);
});

test("[DECK-68] when one person deletes what another drags, it is gone for both and the drag ends", async ({ page, command }) => {
  const [one, two] = await together(page, command);
  const { x, y } = await middleOf(onStage(one, "A"));
  await pull(one.page, [{ x, y }, { x: x + 100, y: y + 100 }]);
  await onStage(two, "A").click();
  await two.page.keyboard.press("Delete");
  await expect(saidIn(one)).toHaveText("Someone deleted what you had hold of");
  await one.page.mouse.move(x + 150, y + 150);
  await one.page.mouse.up();
  await dragBy(one, { what: onStage(one, "B"), by: { x: 0, y: 300 } });
  await expect.poll(async () => (await placeOf(onStage(two, "B"))).top).toBeGreaterThan(400);

  expect([await orderIn(sectionOf(one)), await orderIn(sectionOf(two))]).toStrictEqual([["B"], ["B"]]);
  await expect(outlinesIn(one)).toHaveCount(1);
});

test("[DECK-63] an undo takes back what this person did, and not what another did after it", async ({ page, command }) => {
  const [one, two] = await together(page, command);
  await dragBy(one, { what: onStage(one, "A"), by: { x: 0, y: 400 } });
  await expect.poll(async () => (await placeOf(onStage(two, "A"))).top).toBeGreaterThan(500);
  await dragBy(two, { what: onStage(two, "B"), by: { x: 300, y: 400 } });
  const moved = await placeOf(onStage(two, "B"));
  await expect.poll(() => placeOf(onStage(one, "B"))).toStrictEqual(moved);
  await one.page.keyboard.press("ControlOrMeta+z");
  await expect.poll(async () => (await placeOf(onStage(two, "A"))).top).toBe(200);

  expect(await placeOf(onStage(one, "B"))).toStrictEqual(moved);
});

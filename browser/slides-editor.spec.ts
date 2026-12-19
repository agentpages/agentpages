import { expect, type Locator, type Page } from "@playwright/test";
import type { Command } from "./support/command.ts";
import { drag, middleOf, pull } from "./support/edit.ts";
import { dragBy, editDeck, handleOf, onStage, type OpenEditor, orderIn, outlinesIn, placeOf, pointAt, saidIn, sectionOf } from "./support/deck.ts";
import { test } from "./support/test.ts";

const BOX = "position:absolute;width:300px;height:200px;background:#dbeafe;font-size:40px";

/** Three pinned boxes: A and B in a row, C under them. */
const BOXES = `<section><shape kind="rect" style="${BOX};left:200px;top:200px">A</shape><shape kind="rect" style="${BOX};left:800px;top:240px">B</shape><shape kind="rect" style="${BOX};left:500px;top:640px">C</shape></section>`;

const CARD = "flex:1 1 0;padding:40px;background:#dcfce7;font-size:40px";

/** A heading over three cards in a row. */
const ROW = `<section style="padding:100px"><h1 style="font-size:80px">Title</h1><div style="display:flex;gap:40px;margin-top:60px;color:#14532d"><div style="${CARD}"><p>One</p></div><div style="${CARD}"><p>Two</p></div><div style="${CARD}"><p>Three</p></div></div></section>`;

/** The three boxes with the first selected. */
const withBox = async (page: Page, command: Command): Promise<{ editor: OpenEditor; box: Locator }> => {
  const editor = await editDeck(page, { command, html: BOXES });
  const box = onStage(editor, "A");
  await box.click();
  return { editor, box };
};

/** Expects the first box to be where it was made, with nothing to take back. */
const expectUntouched = async ({ view }: OpenEditor, box: Locator): Promise<void> => {
  expect(await placeOf(box)).toStrictEqual({ left: 200, top: 200, width: 300, height: 200 });
  await expect(view.getByRole("button", { name: "Undo" })).toBeDisabled();
};

const UNDO = "ControlOrMeta+z";

const REDO = "ControlOrMeta+Shift+z";

test("[DECK-67] a click selects the outermost element, another goes into it, and Escape comes out", async ({ page, command }) => {
  const editor = await editDeck(page, { command, html: ROW });
  const card = await middleOf(editor.view.locator("p", { hasText: "Two" }).last());
  await page.mouse.click(card.x, card.y);
  await expect(saidIn(editor)).toHaveText("Group of 3, 2 of 2");
  await page.mouse.click(card.x, card.y);
  await expect(saidIn(editor)).toHaveText("Group of 1, 2 of 3");
  await page.mouse.click(card.x, card.y);
  await expect(saidIn(editor)).toHaveText("Text: Two, 1 of 1");
  await page.keyboard.press("Escape");
  await expect(saidIn(editor)).toHaveText("Group of 1, 2 of 3");
  const title = await middleOf(onStage(editor, "Title"));
  await page.mouse.click(title.x, title.y);
  await expect(saidIn(editor)).toHaveText("Heading: Title, 1 of 2");
  const empty = await pointAt(editor, { x: 1000, y: 1000 });
  await page.mouse.click(empty.x, empty.y);

  await expect(saidIn(editor)).toHaveText("Nothing selected");
  await expect(outlinesIn(editor)).toHaveCount(0);
});

test("[DECK-67] Tab walks through the elements and leaves the slide after the last, and Enter goes into one", async ({ page, command }) => {
  const editor = await editDeck(page, { command, html: ROW });
  await page.keyboard.press("Tab");
  await expect(saidIn(editor)).toHaveText("Heading: Title, 1 of 2");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(saidIn(editor)).toHaveText("Group of 1, 1 of 3");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(saidIn(editor)).toHaveText("Group of 1, 3 of 3");
  await page.keyboard.press("Shift+Tab");
  await expect(saidIn(editor)).toHaveText("Group of 1, 2 of 3");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");

  await expect(editor.view.getByRole("application")).not.toBeFocused();
});

test("[DECK-67] a frame selects what it touches, and Shift adds to that and takes from it", async ({ page, command }) => {
  const editor = await editDeck(page, { command, html: BOXES });
  await drag(page, [await pointAt(editor, { x: 100, y: 100 }), await pointAt(editor, { x: 900, y: 300 })]);
  await expect(saidIn(editor)).toHaveText("2 selected");
  const [a, c] = [await middleOf(onStage(editor, "A")), await middleOf(onStage(editor, "C"))];
  await page.keyboard.down("Shift");
  await page.mouse.click(c.x, c.y);
  await expect(saidIn(editor)).toHaveText("3 selected");
  await page.mouse.click(a.x, a.y);
  await page.keyboard.up("Shift");

  await expect(outlinesIn(editor)).toHaveCount(2);
});

test("[DECK-64] [DECK-63] a pinned element goes where it is dragged, in one step that undo takes back and redo does again", async ({ page, command }) => {
  const editor = await editDeck(page, { command, html: BOXES });
  const box = onStage(editor, "A");
  await page.keyboard.down("Alt");
  await dragBy(editor, { what: box, by: { x: 90, y: 60 } });
  await page.keyboard.up("Alt");
  const dragged = await placeOf(box);
  await page.keyboard.press(UNDO);
  const undone = await placeOf(box);
  await page.keyboard.press(REDO);

  expect([dragged, undone, await placeOf(box)]).toStrictEqual([290, 200, 290].map((left) => ({ left, top: left === 290 ? 260 : 200, width: 300, height: 200 })));
  await expect(editor.view.getByRole("button", { name: "Redo" })).toBeDisabled();
});

test("[DECK-62] Escape gives up a drag, and nothing was done", async ({ page, command }) => {
  const editor = await editDeck(page, { command, html: BOXES });
  const box = onStage(editor, "A");
  const { x, y } = await middleOf(box);
  await pull(page, [{ x, y }, { x: x + 100, y: y + 50 }]);
  await expect.poll(async () => (await placeOf(box)).left).toBeGreaterThan(300);
  await page.keyboard.press("Escape");
  await page.mouse.up();

  await expectUntouched(editor, box);
});

test("[DECK-64] a card that is dragged along its row goes to another place in it", async ({ page, command }) => {
  const editor = await editDeck(page, { command, html: ROW });
  const row = onStage(editor, "One");
  const [one, three] = [await middleOf(row.locator("p", { hasText: "One" })), await middleOf(row.locator("p", { hasText: "Three" }))];
  await page.mouse.click(one.x, one.y);
  await page.mouse.click(one.x, one.y);
  await pull(page, [one, { x: three.x + 60, y: three.y }]);
  await expect(editor.view.locator(".box .slot:not([hidden])")).toHaveCount(1);
  await page.mouse.up();
  const dragged = await orderIn(row);
  await page.keyboard.press("ArrowLeft");
  const nudged = await orderIn(row);

  expect([dragged, nudged]).toStrictEqual([["Two", "Three", "One"], ["Two", "One", "Three"]]);
});

test("[DECK-64] a card that is dragged out of its row is pinned where it is dropped, and looks the same", async ({ page, command }) => {
  const editor = await editDeck(page, { command, html: ROW });
  const card = editor.view.locator(".box p", { hasText: "One" });
  const from = await middleOf(card);
  const before = await card.evaluate((element) => [getComputedStyle(element).color, element.parentElement?.offsetWidth]);
  await page.mouse.click(from.x, from.y);
  await page.mouse.click(from.x, from.y);
  await drag(page, [from, await pointAt(editor, { x: 900, y: 800 })]);
  const pinned = onStage(editor, "One").and(editor.view.locator(":not(:has(p + p)):not(:has(:text('Two')))"));

  expect(await card.evaluate((element) => [getComputedStyle(element).color, element.parentElement?.offsetWidth])).toStrictEqual(before);
  await expect(pinned).toHaveCSS("position", "absolute");
  expect(await orderIn(onStage(editor, "Two"))).toStrictEqual(["Two", "Three"]);
  expect((await orderIn(sectionOf(editor))).at(-1)).toBe("One");
});

test("[DECK-65] a handle resizes from its side, and a corner with Shift keeps the ratio", async ({ page, command }) => {
  const { editor, box } = await withBox(page, command);
  await page.keyboard.down("Alt");
  await dragBy(editor, { what: handleOf(editor, "e"), by: { x: 100, y: 50 } });
  await page.keyboard.up("Alt");
  const wider = await placeOf(box);
  await page.keyboard.down("Shift");
  await dragBy(editor, { what: handleOf(editor, "nw"), by: { x: -200, y: 0 } });
  await page.keyboard.up("Shift");

  expect(wider).toStrictEqual({ left: 200, top: 200, width: 400, height: 200 });
  expect(await placeOf(box)).toStrictEqual({ left: 0, top: 100, width: 600, height: 300 });
});

test("[DECK-65] several elements are resized together, each as much", async ({ page, command }) => {
  const editor = await editDeck(page, { command, html: BOXES });
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.down("Shift");
  await dragBy(editor, { what: handleOf(editor, "se"), by: { x: 450, y: 0 } });
  await page.keyboard.up("Shift");

  expect([await placeOf(onStage(editor, "A")), await placeOf(onStage(editor, "B"))]).toStrictEqual([
    { left: 200, top: 200, width: 450, height: 300 },
    { left: 1100, top: 260, width: 450, height: 300 },
  ]);
});

test("[DECK-65] an element is turned by its handle, in steps with Shift, and then resized along its own sides", async ({ page, command }) => {
  const { editor, box } = await withBox(page, command);
  const [middle, handle] = [await middleOf(box), await middleOf(handleOf(editor, "turn"))];
  await page.keyboard.down("Shift");
  await drag(page, [handle, { x: middle.x - (handle.y - middle.y), y: middle.y + 4 }]);
  await page.keyboard.up("Shift");
  const turned = await box.evaluate((element) => element.style.transform);
  await page.keyboard.down("Alt");
  await dragBy(editor, { what: handleOf(editor, "e"), by: { x: 0, y: 100 } });
  await page.keyboard.up("Alt");

  expect(turned).toBe("rotate(90deg)");
  expect(await placeOf(box)).toStrictEqual({ left: 150, top: 250, width: 400, height: 200 });
});

test("[SLIDE-10] an element snaps to what is near and shows the guide, and Alt leaves it free", async ({ page, command }) => {
  const editor = await editDeck(page, { command, html: BOXES });
  const box = onStage(editor, "A");
  const [from, to] = [await middleOf(box), await pointAt(editor, { x: 400, y: 344 })];
  await pull(page, [from, to]);
  await expect(editor.view.locator(".guide:not([hidden])")).toHaveCount(3);
  await expect.poll(async () => (await placeOf(box)).top).toBe(240);
  await page.keyboard.down("Alt");
  await expect(editor.view.locator(".guide:not([hidden])")).toHaveCount(0);
  await expect.poll(async () => (await placeOf(box)).top).toBe(244);
  await page.mouse.up();
  await page.keyboard.up("Alt");

  expect((await placeOf(box)).top).toBe(244);
});

test("[DECK-62] an arrow that is held moves an element in one step, and Shift goes further", async ({ page, command }) => {
  const { editor, box } = await withBox(page, command);
  await page.keyboard.down("ArrowRight");
  await page.keyboard.down("ArrowRight");
  await page.keyboard.down("ArrowRight");
  await page.keyboard.up("ArrowRight");
  await page.keyboard.press("Shift+ArrowDown");
  await expect(saidIn(editor)).toHaveText("At 203, 210, 300 by 200");
  await page.keyboard.press(UNDO);
  await page.keyboard.press(UNDO);

  await expectUntouched(editor, box);
});

test("[DECK-66] elements are grouped and ungrouped where they are", async ({ page, command }) => {
  const editor = await editDeck(page, { command, html: BOXES });
  const seen = async (): Promise<unknown> => [await onStage(editor, "A").boundingBox(), await editor.view.locator("shape", { hasText: "B" }).last().boundingBox()];
  const before = await seen();
  await drag(page, [await pointAt(editor, { x: 100, y: 100 }), await pointAt(editor, { x: 900, y: 300 })]);
  await page.keyboard.press("ControlOrMeta+g");
  await expect(outlinesIn(editor)).toHaveCount(1);
  const group = await placeOf(onStage(editor, "A"));
  const order = await orderIn(sectionOf(editor));
  await page.keyboard.press("ControlOrMeta+Shift+g");

  expect([group, order]).toStrictEqual([{ left: 200, top: 200, width: 900, height: 240 }, ["AB", "C"]]);
  expect([await orderIn(sectionOf(editor)), await seen()]).toStrictEqual([["A", "B", "C"], before]);
});

test("[DECK-62] keys and buttons paint an element over others, or under them", async ({ page, command }) => {
  const editor = await editDeck(page, { command, html: BOXES });
  await onStage(editor, "A").click();
  await editor.view.getByRole("button", { name: "Bring forward" }).click();
  const forward = await orderIn(sectionOf(editor));
  await page.keyboard.press("ControlOrMeta+Shift+BracketRight");
  const front = await orderIn(sectionOf(editor));
  await page.keyboard.press("ControlOrMeta+Shift+BracketLeft");

  expect([forward, front, await orderIn(sectionOf(editor))]).toStrictEqual([["B", "A", "C"], ["B", "C", "A"], ["A", "B", "C"]]);
});

test("[DECK-70] an element is duplicated with its words, and deleted", async ({ page, command }) => {
  const editor = await editDeck(page, { command, html: BOXES });
  await onStage(editor, "A").click();
  await page.keyboard.press("ControlOrMeta+d");
  const order = await orderIn(sectionOf(editor));
  const copy = await placeOf(editor.view.locator(".box section > shape").nth(1));
  await page.keyboard.press("Delete");

  expect([order, copy]).toStrictEqual([["A", "A", "B", "C"], { left: 224, top: 224, width: 300, height: 200 }]);
  expect(await orderIn(sectionOf(editor))).toStrictEqual(["A", "B", "C"]);
});

test("[DECK-70] what is cut from one slide is pasted on another", async ({ page, command }) => {
  const editor = await editDeck(page, { command, html: `${BOXES}<section><h1>Two</h1></section>` });
  await onStage(editor, "B").click();
  await page.keyboard.press("ControlOrMeta+x");
  const left = await orderIn(sectionOf(editor));
  await editor.view.getByRole("button", { name: "Slide 2" }).click();
  await editor.view.getByRole("application").focus();
  await page.keyboard.press("ControlOrMeta+v");

  expect(left).toStrictEqual(["A", "C"]);
  expect(await orderIn(sectionOf(editor))).toStrictEqual(["Two", "B"]);
  expect(await placeOf(onStage(editor, "B"))).toStrictEqual({ left: 800, top: 240, width: 300, height: 200 });
});

test("[SLIDE-10] with Shift an element is dragged along one axis", async ({ page, command }) => {
  const editor = await editDeck(page, { command, html: BOXES });
  await page.keyboard.down("Shift");
  await dragBy(editor, { what: onStage(editor, "C"), by: { x: 150, y: 30 } });
  await page.keyboard.up("Shift");

  expect((await placeOf(onStage(editor, "C"))).top).toBe(640);
  expect((await placeOf(onStage(editor, "C"))).left).toBeGreaterThan(600);
});

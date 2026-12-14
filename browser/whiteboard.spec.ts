import { expect, type FrameLocator, type Locator, type Page } from "@playwright/test";
import { BOARD_COLORS } from "@agentpages/protocol";
import { inserting, PLAN, setting } from "../tests/support/drawn-boards.ts";
import { elementIn, openBoard, publishBoard } from "./support/board.ts";
import { expectSame } from "./support/look.ts";
import { photographerOn } from "./support/render.ts";
import { test } from "./support/test.ts";

const boxOf = async (element: Locator): Promise<{ x: number; y: number; width: number; height: number }> => {
  const box = await element.boundingBox();
  if (box === null) throw new Error("It is not in sight.");
  return box;
};

const sizeIn = (view: FrameLocator): Locator => view.locator(".actual");

const planIn = async (page: Page, deployment: Parameters<typeof publishBoard>[0]) => {
  const board = await publishBoard(deployment, PLAN);
  const view = await openBoard(page, board);
  await view.locator(".picture img[src]").waitFor();
  return { board, view };
};

test("[BOARD-18] a board opens whole, with nothing cut off and nothing larger than it is", async ({ page, command }) => {
  const { view } = await planIn(page, command);
  const [frame, boxes] = [await boxOf(page.locator("iframe")), await Promise.all(PLAN.flatMap(({ id, kind }) => (id === undefined || kind === "group" ? [] : [boxOf(elementIn(view, id))])))];
  const [left, top, right, bottom] = [
    Math.min(...boxes.map(({ x }) => x)) - frame.x,
    Math.min(...boxes.map(({ y }) => y)) - frame.y,
    frame.x + frame.width - Math.max(...boxes.map(({ x, width }) => x + width)),
    frame.y + frame.height - Math.max(...boxes.map(({ y, height }) => y + height)),
  ];

  expect(Math.min(left, top, right, bottom)).toBeGreaterThanOrEqual(47);
  expect(Math.min(left, top)).toBeLessThanOrEqual(49);
  expect(Number((await sizeIn(view).innerText()).replace("%", ""))).toBeLessThanOrEqual(100);
});

test("[WHITEBOARD-13] [BOARD-18] an agent gets the picture of the whole board that a person sees", async ({ page, command }) => {
  const board = await publishBoard(command, PLAN);
  const { png, result } = await (await photographerOn(command)).render(board.pageId);
  await page.setViewportSize({ width: 1280, height: 844 });
  const view = await openBoard(page, board);
  await view.locator(".picture img[src]").waitFor();
  await view.locator(".bar").evaluate((bar) => { bar.remove(); });
  await page.waitForTimeout(200);
  const seen = (await page.locator("iframe").screenshot()).toString("base64");

  expect(result).toMatchObject({ settled: true, diagnostics: [] });
  await expectSame(page, { originals: [seen], others: [png.toString("base64")] });
});

test("[BOARD-17] nothing of a board asks another address for anything", async ({ page, command }) => {
  const asked: string[] = [];
  page.on("request", (request) => { asked.push(new URL(request.url()).origin); });
  const { board, view } = await planIn(page, command);
  await board.edit(inserting({ id: "x", kind: "sticky", set: { text: "<img src='https://a.test/a.png'><script src='https://a.test/a.js'></script>" } }));
  await expect(elementIn(view, "x")).toContainText("<img");

  expect(asked.filter((origin) => !/^null$|localhost/u.test(origin))).toStrictEqual([]);
});

test("[BOARD-22] words are never outside their note or shape, and no smaller than 10", async ({ page, command }) => {
  const many = "All of what people said about it, one after the other. ";
  const view = await openBoard(page, await publishBoard(command, [
    { id: "some", kind: "sticky", set: { text: many.repeat(6) } },
    { id: "much", kind: "sticky", set: { at: [300, 0], text: many.repeat(60) } },
    { id: "long", kind: "sticky", set: { at: [600, 0], text: "x".repeat(40) } },
    { id: "round", kind: "shape", set: { at: [0, 300], shape: "ellipse", text: many } },
    { id: "sharp", kind: "shape", set: { at: [300, 300], shape: "diamond", text: many } },
  ]));
  await view.locator("body").evaluate(() => document.fonts.ready);
  const words = await view.locator(".words").evaluateAll((all) => all.map((one) => {
    const [inner, outer] = [one.getBoundingClientRect(), one.parentElement?.getBoundingClientRect()];
    const isInside = outer !== undefined && inner.top >= outer.top && inner.bottom <= outer.bottom && inner.left >= outer.left && one.scrollWidth <= one.clientWidth;
    return { isInside, size: Number(getComputedStyle(one).fontSize.replace("px", "")) };
  }));

  expect(words.map(({ isInside }) => isInside)).toStrictEqual([true, true, true, true, true]);
  expect(Math.min(...words.map(({ size }) => size))).toBe(10);
  expect(words[0]?.size).toBeGreaterThan(10);
});

test("[BOARD-22] words that have room in an ellipse or a diamond keep their size, however wide it is", async ({ page, command }) => {
  const widths = Array.from({ length: 60 }, (_, at) => 200 + at * 7);
  const view = await openBoard(page, await publishBoard(command, widths.flatMap((width, at) => ["ellipse", "diamond"].map((shape, row) => (
    { id: `${shape}${String(width)}`, kind: "shape", set: { at: [at * 700, row * 200], size: [width, 120], shape, text: "Ship" } }
  )))));
  await view.getByRole("button", { name: "Show all" }).click();
  const sizes = await view.locator(".words").evaluateAll((all) => all.map((one) => getComputedStyle(one).fontSize));

  expect(sizes).toStrictEqual(Array.from({ length: 120 }, () => "20px"));
});

test("[BOARD-19] an agent's change shows in an open board, and the lines follow what it moved", async ({ page, command }) => {
  const { board, view } = await planIn(page, command);
  const before = await boxOf(elementIn(view, "l1"));
  await board.edit(setting("ready", { at: [950, 290], text: "Are we there?" }));
  await expect(elementIn(view, "ready")).toHaveText("Are we there?");

  expect((await boxOf(elementIn(view, "l1"))).width).toBeGreaterThan(before.width + 50);
});

test("[WHITEBOARD-2] a wheel with Ctrl keeps what is under the pointer there, and a drag with Space takes it along", async ({ page, command }) => {
  const { view } = await planIn(page, command);
  const middleOf = async (id: string): Promise<[number, number]> => {
    const { x, y, width, height } = await boxOf(elementIn(view, id));
    return [x + width / 2, y + height / 2];
  };
  await view.locator(".canvas").click({ position: { x: 20, y: 20 } });
  const [x, y] = await middleOf("n2");
  const { width } = await boxOf(elementIn(view, "n2"));
  await page.mouse.move(x, y);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -20);
  await page.keyboard.up("Control");
  await expect.poll(async () => (await boxOf(elementIn(view, "n2"))).width).toBeGreaterThan(width * 1.1);
  const zoomed = await middleOf("n2");
  await page.keyboard.down("Space");
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 30, { steps: 4 });
  await page.mouse.up();
  await page.keyboard.up("Space");
  const dragged = await middleOf("n2");

  expect(Math.hypot(zoomed[0] - x, zoomed[1] - y)).toBeLessThan(2);
  expect(Math.hypot(dragged[0] - x - 60, dragged[1] - y - 30)).toBeLessThan(3);
});

test("[WHITEBOARD-2] a person without a mouse reaches the board and its buttons, and hears what is on it", async ({ page, command }) => {
  const { view } = await planIn(page, command);
  await view.getByRole("button", { name: "Zoom out" }).focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(sizeIn(view)).toHaveText("100%");
  await page.keyboard.press("+");
  await expect(sizeIn(view)).toHaveText("150%");
  const before = await boxOf(elementIn(view, "draft"));
  await page.keyboard.press("ArrowRight");

  await expect.poll(async () => (await boxOf(elementIn(view, "draft"))).x).toBeLessThan(before.x - 50);
  await expect(view.getByRole("list", { name: "On the board" }).getByRole("listitem")).toHaveCount(19);
  await expect(view.getByRole("listitem").nth(1)).toHaveText("Drawing");
});

/** How light a colour is, as WCAG counts it. */
const lightOf = (color: string): number => {
  const [red = 0, green = 0, blue = 0] = (color.match(/[\d.]+/gu) ?? []).map((value) => {
    const share = Number(value) / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};

/** How much the words of an element stand out from what is behind them. */
const contrastOf = async (element: Locator): Promise<number> => {
  const colors = await element.evaluate((one) => [getComputedStyle(one).color, getComputedStyle(one.matches(".sticky") ? one : document.body).backgroundColor]);
  const [dark = 0, light = 0] = colors.map(lightOf).toSorted((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
};

for (const colorScheme of ["light", "dark"] as const) {
  test(`[BOARD-16] words can be read in every colour of the palette when the page is ${colorScheme}`, async ({ page, command }) => {
    const palette = BOARD_COLORS.flatMap((color, at) => [
      { id: `t-${color}`, kind: "text", set: { at: [0, at * 60], text: color, color } },
      { id: `s-${color}`, kind: "sticky", set: { at: [300, at * 210], text: color, fill: color } },
    ]);
    await page.emulateMedia({ colorScheme });
    const view = await openBoard(page, await publishBoard(command, palette));
    const contrasts = await Promise.all(palette.map(({ id }) => contrastOf(elementIn(view, id))));

    expect(contrasts).toHaveLength(20);
    expect(Math.min(...contrasts)).toBeGreaterThanOrEqual(4.5);
  });
}

test("[BOARD-17] a picture that is on its way has a quiet place of its size, without its words", async ({ page, command }) => {
  const view = await openBoard(page, await publishBoard(command, [{ id: "p", kind: "picture", set: { size: [300, 200], file: "dusk", alt: "Dusk over the bay" } }]));
  const picture = view.locator("[data-id=p]");
  await expect(picture).toHaveAttribute("data-picture", "shown");
  const isSeen = await picture.locator("img").isVisible();
  await picture.evaluate((node) => { node.dataset.picture = "late"; });

  expect(isSeen).toBe(true);
  await expect(picture.locator("img")).toBeHidden();
  await expect(picture).toHaveCSS("width", "300px");
  await expect(picture).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
});

import { type CDPSession, expect, type Locator, type Page, type TestInfo } from "@playwright/test";
import { loadavg } from "node:os";

const median = (times: readonly number[]): number => times.toSorted((one, other) => one - other)[Math.floor(times.length / 2)] ?? Infinity;

/** What something may take, in ms. */
interface Budget {
  name: string;
  ms: number;
  measure: () => Promise<number>;
}

const RUNS = 6;

/** Runs until one is within the budget: what else a computer does makes a run slower and never faster. */
const bestOf = async ({ ms, measure }: Budget, runs = RUNS): Promise<number> => {
  const took = await measure();
  return took <= ms || runs === 1 ? took : Math.min(took, await bestOf({ name: "", ms, measure }, runs - 1));
};

/** GitHub Actions runners are shared 2-core VMs, roughly 2-3x slower than a local machine. */
const CI_SCALE = process.env.CI === "true" ? 3 : 1;

/** Expects something to stay within its budget, and notes what it took beside the load of the computer. */
export const expectWithin = async (info: TestInfo, budget: Budget): Promise<void> => {
  const limit = budget.ms * CI_SCALE;
  const took = await bestOf({ ...budget, ms: limit });
  const note = `${budget.name}: ${took.toFixed(1)} of ${String(limit)} ms, load ${loadavg()[0]?.toFixed(0) ?? ""}`;
  info.annotations.push({ type: "speed", description: note });
  expect(took, note).toBeLessThanOrEqual(limit);
};

type Wheel = Pick<WheelEventInit, "deltaX" | "deltaY" | "ctrlKey">;

interface Turn {
  /** How a wheel turns in each frame. */
  wheel: Wheel;
  frames: number;
  /** How many frames before turning back. */
  each: number;
}

/** Turns a wheel over something once in each frame. Gives the time that each turn took itself. */
const turned = (canvas: Locator, turn: Turn): Promise<number[]> =>
  canvas.evaluate((element, { wheel, frames, each }) => new Promise<number[]>((resolve) => {
    const { deltaX = 0, deltaY = 0, ctrlKey = false } = wheel;
    const inside = new Array<number>();
    const next = (): void => {
      requestAnimationFrame(() => {
        if (inside.length === frames) {
          resolve(inside);
          return;
        }
        const way = Math.floor(inside.length / each) % 2 === 0 ? 1 : -1;
        const started = performance.now();
        element.dispatchEvent(new WheelEvent("wheel", { deltaX: deltaX * way, deltaY: deltaY * way, ctrlKey, clientX: 700, clientY: 400, bubbles: true, cancelable: true }));
        inside.push(performance.now() - started);
        next();
      });
    };
    next();
  }), turn);

const FRAMES = 90;

const MOVES = FRAMES - 1;

/** What a view does itself before the browser paints. To paint takes a computer without a graphics chip much longer, and no view can help it. */
const WORK = new Set(["ScriptDuration", "RecalcStyleDuration", "LayoutDuration"]);

const sessionOf = async (canvas: Locator): Promise<CDPSession> => {
  const frame = await (await canvas.elementHandle()).ownerFrame();
  if (!frame) throw new Error("There is no view.");
  return canvas.page().context().newCDPSession(frame);
};

/** How long a view works in each frame while something goes on in it, in ms. */
const workOf = async (canvas: Locator, { frames, act }: { frames: number; act: () => Promise<unknown> }): Promise<number> => {
  const session = await sessionOf(canvas);
  await session.send("Performance.enable");
  const spent = async (): Promise<number> => (await session.send("Performance.getMetrics")).metrics.reduce((sum, { name, value }) => (WORK.has(name) ? sum + value : sum), 0);
  const before = await spent();
  await act();
  const took = (await spent()) - before;
  await session.detach();
  return (took * 1000) / frames;
};

/** How long a view works in each frame while a wheel turns. */
export const turnWork = (canvas: Locator, wheel: Wheel): Promise<number> =>
  workOf(canvas, { frames: FRAMES, act: () => turned(canvas, { wheel, frames: FRAMES, each: FRAMES / 2 }) });

/** How many times the grid is painted while a wheel turns continuously. */
export const gridPaints = async (canvas: Locator, wheel: Wheel): Promise<number> => {
  const session = await sessionOf(canvas);
  await session.send("LayerTree.enable");
  await turned(canvas, { wheel, frames: 2, each: 2 });
  let paints = 0;
  session.on("LayerTree.layerPainted", ({ clip }) => {
    if (clip.width >= 500 && clip.height >= 300) paints += 1;
  });
  await turned(canvas, { wheel, frames: FRAMES, each: FRAMES / 2 });
  await session.detach();
  return paints;
};

/** What one turn of a wheel takes before the browser draws it, going back and forth so the board stays in sight. */
export const turnTime = async (canvas: Locator, wheel: Wheel): Promise<number> => median(await turned(canvas, { wheel, frames: 60, each: 1 }));

interface Point {
  x: number;
  y: number;
}

interface Dragged {
  /** How long the view works in each frame. */
  work: number;
  /** What letting go takes before the browser draws it. */
  drop: number;
}

/** Drags what is selected by one of its elements, 178 px to the right and 89 px down in as many frames, and lets go of it. */
export const dragged = async (page: Page, { canvas, from }: { canvas: Locator; from: Point }): Promise<Dragged> => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  const { x: left = 0, y: top = 0 } = (await page.locator("iframe").boundingBox()) ?? {};
  const start = { x: from.x - left, y: from.y - top };
  const work = await workOf(canvas, {
    frames: MOVES,
    act: () => canvas.evaluate((element, { x, y, moves }) => new Promise<void>((resolve) => {
      const move = (by: number): void => {
        requestAnimationFrame(() => {
          if (by > moves) {
            resolve();
            return;
          }
          element.dispatchEvent(new PointerEvent("pointermove", { clientX: x + by * 2, clientY: y + by, pointerId: 1, pointerType: "mouse", isPrimary: true, buttons: 1, bubbles: true, cancelable: true }));
          move(by + 1);
        });
      };
      move(1);
    }), { ...start, moves: MOVES }),
  });
  const drop = await canvas.evaluate((element, { x, y, by }) => {
    const started = performance.now();
    element.dispatchEvent(new PointerEvent("pointerup", { clientX: x + by * 2, clientY: y + by, pointerId: 1, pointerType: "mouse", isPrimary: true, bubbles: true, cancelable: true }));
    return performance.now() - started;
  }, { ...start, by: MOVES });
  await page.mouse.up();
  return { work, drop };
};

/** When a message came to a view that changed the board, when the board had changed, and when a person saw it, in ms since the view was asked for. */
interface Drawn {
  came: number;
  changed: number;
  painted: number;
}

declare global {
  interface Window {
    drawn: Drawn[];
  }
}

/** Notes in each view of a page how its board is drawn. It starts before the view does. */
export const watchDrawing = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    let came = 0;
    window.drawn = [];
    addEventListener("message", () => { came = performance.now(); });
    new MutationObserver((records) => {
      const isOnBoard = records.some(({ target }) => (target instanceof Element ? target : target.parentElement)?.closest(".world") instanceof Element);
      if (!isOnBoard) return;
      const one = { came, changed: performance.now(), painted: Infinity };
      window.drawn.push(one);
      requestAnimationFrame(() => { setTimeout(() => { one.painted = performance.now(); }); });
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
};

/** How the board of a view was drawn, the first time first. */
export const drawingsIn = (canvas: Locator): Promise<Drawn[]> => canvas.evaluate(() => window.drawn);

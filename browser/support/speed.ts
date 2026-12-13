import { expect, type Locator, type Page, type TestInfo } from "@playwright/test";
import { loadavg } from "node:os";

const p95 = (times: readonly number[]): number => times.toSorted((one, other) => one - other)[Math.floor(times.length * 0.95)] ?? Infinity;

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

/** Expects something to stay within its budget, and notes what it took beside the load of the computer. */
export const expectWithin = async (info: TestInfo, budget: Budget): Promise<void> => {
  const took = await bestOf(budget);
  const note = `${budget.name}: ${took.toFixed(1)} of ${String(budget.ms)} ms, load ${loadavg()[0]?.toFixed(0) ?? ""}`;
  info.annotations.push({ type: "speed", description: note });
  expect(took, note).toBeLessThanOrEqual(budget.ms);
};

type Wheel = Pick<WheelEventInit, "deltaX" | "deltaY" | "ctrlKey">;

interface Turn {
  /** How a wheel turns in each frame, which goes back after half of them. */
  wheel: Wheel;
  frames: number;
}

interface Turned {
  between: number[];
  inside: number[];
}

/** Turns a wheel over something once in each frame. Gives the time between the frames, and that which the turns took themselves. */
const turned = (canvas: Locator, turn: Turn): Promise<Turned> =>
  canvas.evaluate((element, { wheel, frames }) => new Promise<Turned>((resolve) => {
    const { deltaX = 0, deltaY = 0, ctrlKey = false } = wheel;
    const [between, inside] = [new Array<number>(), new Array<number>()];
    const next = (last: number): void => {
      requestAnimationFrame((now) => {
        between.push(now - last);
        if (between.length === frames) {
          resolve({ between, inside });
          return;
        }
        const way = between.length < frames / 2 ? 1 : -1;
        const started = performance.now();
        element.dispatchEvent(new WheelEvent("wheel", { deltaX: deltaX * way, deltaY: deltaY * way, ctrlKey, clientX: 700, clientY: 400, bubbles: true, cancelable: true }));
        inside.push(performance.now() - started);
        next(now);
      });
    };
    requestAnimationFrame(next);
  }), turn);

/** The time between two frames that 95 of 100 stay within while a wheel turns. */
export const frameTime = async (canvas: Locator, wheel: Wheel): Promise<number> => p95((await turned(canvas, { wheel, frames: 90 })).between);

/** What one turn of a wheel takes before the browser draws it. */
export const turnTime = async (canvas: Locator, wheel: Wheel): Promise<number> => median((await turned(canvas, { wheel, frames: 60 })).inside);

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

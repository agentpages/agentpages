import { type RenderResult, TOOL_SCHEMAS } from "@agentpages/protocol";
import type { Driver } from "../contract.js";
import { actingAs, agent, type Cases, page, PUBLISH, reading, times, type Tool, withPage } from "./kit.js";

const RENDER: Tool<RenderResult> = { name: "pages_render", result: TOOL_SCHEMAS.pages_render.result };

/** The largest window a Store renders, made this much larger. */
const window = ({ capability }: Driver, [wider, taller]: [number, number]): { width: number; height: number } => {
  const { maxWidth, maxHeight } = Object.assign({}, capability.render);
  return { width: maxWidth + wider, height: maxHeight + taller };
};

/** What a Store that advertises `render` does with it. */
export const RENDER_CASES: Cases = {
  "[RENDER-1] [RENDER-3] [RENDER-5] pages_render shows the current version of a page, in a window of the size it was given": async (driver) => {
    const { alice } = await withPage(driver);
    const viewport = window(driver, [0, 0]);
    const first = await alice.ok(RENDER, { ...reading(1), viewport });
    await alice.ok(PUBLISH, page(1, 1));
    const second = await alice.ok(RENDER, { ...reading(1), viewport, theme: "dark", y: 10 });
    const image = { mimeType: "image/png", ...viewport };
    return {
      got: [first.version, first.seq, first.image, second.version, second.image],
      want: [1, 0, image, 2, image],
    };
  },

  "[RENDER-9] a viewport that is too large is beyond the limit, and one with a side of 0 is malformed": async (driver) => {
    const { alice } = await withPage(driver);
    const largest = window(driver, [0, 0]);
    const sizes = [window(driver, [1, 0]), window(driver, [0, 1]), window(driver, [0, -largest.height]), window(driver, [-largest.width, 0])];
    const errors = await Promise.all(sizes.map((viewport) => alice.fails(RENDER, { ...reading(1), viewport })));
    const { image } = await alice.ok(RENDER, { ...reading(1), viewport: largest });
    return {
      got: [errors, image.width],
      want: [[...times(2, "LimitExceeded"), ...times(2, "InvalidParams")], largest.width],
    };
  },

  "[ACCESS-2] [RENDER-1] only the owner of a page renders it": async (driver) => {
    const { alice } = await withPage(driver);
    return {
      got: [await actingAs(driver, agent(2)).fails(RENDER, reading(1)), await alice.fails(RENDER, reading(2))],
      want: ["Forbidden", "NotFound"],
    };
  },
};

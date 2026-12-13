import { type RenderResult, TOOL_SCHEMAS } from "@agentpages/protocol";
import type { Driver } from "../contract.js";
import { actingAs, agent, type Cases, page, PUBLISH, reading, times, type Tool, withPage } from "./kit.js";

const RENDER: Tool<RenderResult> = { name: "pages_render", result: TOOL_SCHEMAS.pages_render.result };

/** A window of this size. */
const viewport = (width: number, height: number): { width: number; height: number } => ({ width, height });

/** The largest window a Store renders. */
const largestOf = ({ capability }: Driver): { width: number; height: number } => {
  const { maxWidth, maxHeight } = Object.assign({}, capability.render);
  return viewport(maxWidth, maxHeight);
};

/** What a Store that advertises `render` does with it. */
export const RENDER_CASES: Cases = {
  "[RENDER-1] [RENDER-3] [RENDER-5] pages_render shows the current version of a page, in a window of the size it was given": async (driver) => {
    const { alice } = await withPage(driver);
    const largest = largestOf(driver);
    const first = await alice.ok(RENDER, { ...reading(1), viewport: largest });
    await alice.ok(PUBLISH, page(1, 1));
    const second = await alice.ok(RENDER, { ...reading(1), viewport: largest, theme: "dark", y: 10 });
    const image = { mimeType: "image/png", ...largest };
    return {
      got: [first.version, first.seq, first.image, second.version, second.image],
      want: [1, 0, image, 2, image],
    };
  },

  "[RENDER-9] a viewport that is too large is beyond the limit, and one with a side of 0 is malformed": async (driver) => {
    const { alice } = await withPage(driver);
    const largest = largestOf(driver);
    const sizes = [
      viewport(largest.width + 1, largest.height),
      viewport(largest.width, largest.height + 1),
      viewport(largest.width, 0),
      viewport(0, largest.height),
    ];
    const errors = await Promise.all(sizes.map((size) => alice.fails(RENDER, { ...reading(1), viewport: size })));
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

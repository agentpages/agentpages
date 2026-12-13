import { RENDER_DEFAULTS, type RenderInput, type RenderResult, type RenderTools, TOOL_SCHEMAS, viewportProblem } from "@agentpages/protocol";
import type { Agent } from "../access/principal.js";
import type { Page } from "../pages/records.js";
import { readablePage } from "../pages/target.js";
import { type Handler, ok, type Outcome, type Refusal, refuse, slowQuery } from "../pipeline/index.js";
import type { Rendered, Renderer, RenderJob } from "../ports/renderer.js";
import { pageScope } from "../state/keys.js";
import { seqOf } from "../state/records.js";

/** A render that can begin: what to render, and the `seq` it shows at least. */
interface Beginning {
  job: RenderJob;
  seq: number;
}

const REFUSALS: Record<"overrun" | "failed", Refusal> = {
  overrun: { error: "LimitExceeded", message: "The page took too long or too much memory, so there is no picture of it. Make it do less when it loads, such as fewer or smaller pictures and scripts, and render it again." },
  failed: { error: "Unavailable", message: "This is not a mistake in your call: the browser that takes the picture failed. Repeat the same call." },
};

const failed = (): { kind: "failed" } => ({ kind: "failed" });

const resultOf = ({ job, seq }: Beginning, rendered: Rendered | { kind: "failed" }): Outcome<RenderResult> => {
  if (rendered.kind === "busy") {
    const { retryAfterMs } = rendered;
    return refuse({ error: "RateLimited", message: `Too many pictures are being taken now. Wait ${retryAfterMs} ms, then repeat the same call.`, retryAfterMs });
  }
  if (rendered.kind !== "picture") return refuse(REFUSALS[rendered.kind]);
  const { png, ...shown } = rendered.picture;
  const mimeType = "image/png";
  return { ...ok({ version: job.version, seq, image: { mimeType, ...job.viewport }, ...shown }), image: { mimeType, data: png } };
};

const jobOf = (found: Outcome<Beginning>): RenderJob => {
  if (!found.ok) throw new Error("The page is gone.");
  return found.value.job;
};

const pagesRender = (renderer: Renderer): Handler<RenderInput, RenderResult, Agent> =>
  slowQuery<RenderInput, Page, Beginning, RenderResult, Agent>(TOOL_SCHEMAS.pages_render, {
    target: readablePage(),
    limits: ({ viewport = RENDER_DEFAULTS.viewport }) => viewportProblem({ viewport, limits: renderer.limits }),
    run: async ({ params, target: { info } }, tx) => {
      const seq = await seqOf(tx, pageScope(info.pageId));
      return ok({ job: { ...RENDER_DEFAULTS, ...params, url: info.url, version: info.version }, seq });
    },
    after: async (asked, again) => {
      const turn: { found: Promise<Outcome<Beginning>> } = { found: Promise.resolve(ok(asked)) };
      const begin = async (): Promise<RenderJob> => {
        turn.found = again();
        return jobOf(await turn.found);
      };
      const rendered = await renderer.render(begin).catch(failed);
      const found = await turn.found;
      return found.ok ? resultOf(found.value, rendered) : found;
    },
  });

export type RenderToolHandlers = {
  readonly [T in keyof RenderTools]: Handler<RenderTools[T]["params"], RenderTools[T]["result"], Agent>;
};

export const renderTools = (renderer: Renderer): RenderToolHandlers => ({ pages_render: pagesRender(renderer) });

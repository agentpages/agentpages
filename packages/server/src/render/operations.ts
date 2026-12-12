import { RENDER_DEFAULTS, type RenderInput, type RenderResult, type RenderTools, TOOL_SCHEMAS, viewportProblem } from "@agentpages/protocol";
import type { Agent } from "../access/principal.js";
import type { Page } from "../pages/records.js";
import { readablePage } from "../pages/target.js";
import { type Handler, ok, type Outcome, type Refusal, refuse, slowQuery } from "../pipeline/index.js";
import type { Picture, Renderer, RenderJob } from "../ports/renderer.js";
import { pageScope } from "../state/keys.js";
import { seqOf } from "../state/records.js";

/** A render that can begin: what to render, and the `seq` it shows at least. */
interface Beginning {
  job: RenderJob;
  seq: number;
}

const REFUSALS: Record<"overrun" | "failed", Refusal> = {
  overrun: { error: "LimitExceeded", message: "The page took too long or too much memory, so no picture of it could be taken. Change the page, and render it again." },
  failed: { error: "Unavailable", message: "The browser failed. Repeat the request." },
};

const failed = (): { kind: "failed" } => ({ kind: "failed" });

/** The picture or the PDF of a page, or why there is none. */
export const pictureOf = async (renderer: Renderer, begin: () => Promise<RenderJob>): Promise<Outcome<Picture>> => {
  const rendered = await renderer.render(begin).catch(failed);
  if (rendered.kind === "picture") return ok(rendered.picture);
  if (rendered.kind !== "busy") return refuse(REFUSALS[rendered.kind]);
  const { retryAfterMs } = rendered;
  return refuse({ error: "RateLimited", message: `Too many renders wait. Wait ${retryAfterMs} ms.`, retryAfterMs });
};

const resultOf = ({ job, seq }: Beginning, { data, ...shown }: Picture): Outcome<RenderResult> => {
  const mimeType = "image/png";
  return { ...ok({ version: job.version, seq, image: { mimeType, ...job.viewport }, ...shown }), image: { mimeType, data } };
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
      const picture = await pictureOf(renderer, begin);
      const found = await turn.found;
      if (!found.ok) return found;
      return picture.ok ? resultOf(found.value, picture.value) : picture;
    },
  });

export type RenderToolHandlers = {
  readonly [T in keyof RenderTools]: Handler<RenderTools[T]["params"], RenderTools[T]["result"], Agent>;
};

export const renderTools = (renderer: Renderer): RenderToolHandlers => ({ pages_render: pagesRender(renderer) });

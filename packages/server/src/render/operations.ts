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

const jobOf = (begun: Outcome<RenderJob>): RenderJob => {
  if (!begun.ok) throw new Error("The page is gone.");
  return begun.value;
};

/** The picture or the PDF of a page, or why there is none: also when `begin`, called once its turn has come, refuses. */
export const pictureOf = async (renderer: Renderer, begin: () => Promise<Outcome<RenderJob>>): Promise<Outcome<Picture>> => {
  const turn: { job: Promise<Outcome<unknown>> } = { job: Promise.resolve(ok(null)) };
  const rendered = await renderer
    .render(() => {
      const job = begin();
      turn.job = job;
      return job.then(jobOf);
    })
    .catch(failed);
  const begun = await turn.job;
  if (!begun.ok) return begun;
  if (rendered.kind === "picture") return ok(rendered.picture);
  if (rendered.kind !== "busy") return refuse(REFUSALS[rendered.kind]);
  const { retryAfterMs } = rendered;
  return refuse({ error: "RateLimited", message: `Too many renders wait. Wait ${retryAfterMs} ms.`, retryAfterMs });
};

const resultOf = ({ job, seq }: Beginning, { data, ...shown }: Picture): Outcome<RenderResult> => {
  const mimeType = "image/png";
  return { ...ok({ version: job.version, seq, image: { mimeType, ...job.viewport }, ...shown }), image: { mimeType, data } };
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
      const turn = { beginning: asked };
      const picture = await pictureOf(renderer, async () => {
        const found = await again();
        if (!found.ok) return found;
        turn.beginning = found.value;
        return ok(found.value.job);
      });
      return picture.ok ? resultOf(turn.beginning, picture.value) : picture;
    },
  });

export type RenderToolHandlers = {
  readonly [T in keyof RenderTools]: Handler<RenderTools[T]["params"], RenderTools[T]["result"], Agent>;
};

export const renderTools = (renderer: Renderer): RenderToolHandlers => ({ pages_render: pagesRender(renderer) });

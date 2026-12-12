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
  overrun: { error: "LimitExceeded", message: "The page took too long or too much memory, so no picture of it could be taken. Change the page, and render it again." },
  failed: { error: "Unavailable", message: "The browser failed. Repeat the request." },
};

const noBlock = (block: string): string =>
  `The page shows no block \`${block}\`, which \`part.block\` names. The ids of the blocks of a document are in \`doc_read\`, \`{ "kind": "outline" }\`: send one of them, or leave \`part\` out to see the page.`;

const failed = (): { kind: "failed" } => ({ kind: "failed" });

const resultOf = ({ job, seq }: Beginning, rendered: Rendered | { kind: "failed" }): Outcome<RenderResult> => {
  if (rendered.kind === "busy") {
    const { retryAfterMs } = rendered;
    return refuse({ error: "RateLimited", message: `Too many renders wait. Wait ${retryAfterMs} ms.`, retryAfterMs });
  }
  if (rendered.kind === "no-block") return refuse({ error: "NotFound", message: noBlock(String(job.part?.block)) });
  if (rendered.kind !== "picture") return refuse(REFUSALS[rendered.kind]);
  const { png, size, ...shown } = rendered.picture;
  const mimeType = "image/png";
  return { ...ok({ version: job.version, seq, image: { mimeType, ...size }, ...shown }), image: { mimeType, data: png } };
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

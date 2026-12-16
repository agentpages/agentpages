import { RENDER_DEFAULTS, type RenderInput, type RenderResult, type RenderTools, TOOL_SCHEMAS, viewportProblem } from "@agentpages/protocol";
import type { Agent } from "../access/principal.js";
import { tabWith } from "../documents/text.js";
import type { Page } from "../pages/records.js";
import { readablePage } from "../pages/target.js";
import { type Handler, ok, type Outcome, type Refusal, refuse, slowQuery } from "../pipeline/index.js";
import type { Picture, Renderer, RenderJob } from "../ports/renderer.js";
import { pageScope } from "../state/keys.js";
import { seqOf } from "../state/records.js";
import { anew, type Queue } from "./queue.js";

/** What renders pages, and the queue that a render waits in. */
interface Rendering {
  renderer: Renderer;
  queue: Queue;
}

/** A render that can begin: what to render, and the `seq` it shows at least. */
interface Beginning {
  job: RenderJob;
  seq: number;
}

const REFUSALS: Record<"overrun" | "failed", Refusal> = {
  overrun: { error: "LimitExceeded", message: "The page took too long or too much memory, so there is no picture of it. Make it do less when it loads, such as fewer or smaller pictures and scripts, and render it again." },
  failed: { error: "Unavailable", message: "This is not a mistake in your call: the browser that takes the picture failed. Repeat the same call." },
};

const noBlock = (block: string): string =>
  `The page shows no block \`${block}\`, which \`block.id\` names. The ids of the blocks of a document are in \`doc_read\`, \`{ "kind": "outline" }\`: send one of them, or leave \`block\` out to see the page.`;

const failed = (): { kind: "failed" } => ({ kind: "failed" });

/** The picture or the PDF of a page, or why there is none. */
export const pictureOf = async (renderer: Renderer, job: RenderJob): Promise<Outcome<Picture>> => {
  const rendered = await renderer.render(job).catch(failed);
  if (rendered.kind === "no-block") return refuse({ error: "NotFound", message: noBlock(String(job.block?.id)) });
  return rendered.kind === "picture" ? ok(rendered.picture) : refuse(REFUSALS[rendered.kind]);
};

const resultOf = ({ job, seq }: Beginning, { data, size, ...shown }: Picture): Outcome<RenderResult> => {
  const mimeType = "image/png";
  return { ...ok({ version: job.version, seq, image: { mimeType, ...size }, ...shown }), image: { mimeType, data } };
};

const pagesRender = ({ renderer, queue }: Rendering): Handler<RenderInput, RenderResult, Agent> =>
  slowQuery<RenderInput, Page, Beginning, RenderResult, Agent>(TOOL_SCHEMAS.pages_render, {
    target: readablePage(),
    limits: ({ viewport = RENDER_DEFAULTS.viewport }) => viewportProblem({ viewport, limits: renderer.limits }),
    run: async ({ deps, params, target: page }, tx) => {
      const { pageId, url, version } = page.info;
      const seq = await seqOf(tx, pageScope(pageId));
      const part = params.block && (await tabWith(tx, { deps, page, block: params.block.id }));
      return ok({ job: { ...RENDER_DEFAULTS, ...params, url, version, ...(part !== undefined && { part }) }, seq });
    },
    after: (_asked, again) =>
      queue.take(
        anew(again, async (beginning) => {
          const picture = await pictureOf(renderer, beginning.job);
          return picture.ok ? resultOf(beginning, picture.value) : picture;
        }),
      ),
  });

export type RenderToolHandlers = {
  readonly [T in keyof RenderTools]: Handler<RenderTools[T]["params"], RenderTools[T]["result"], Agent>;
};

export const renderTools = (rendering: Rendering): RenderToolHandlers => ({ pages_render: pagesRender(rendering) });

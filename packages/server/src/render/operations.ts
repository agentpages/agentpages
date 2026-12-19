import { type Inspection, MAX_DIAGNOSTICS, RENDER_DEFAULTS, type RenderInput, type RenderResult, type RenderTools, TOOL_SCHEMAS, viewportProblem } from "@agentpages/protocol";
import type { Agent } from "../access/principal.js";
import type { Page } from "../pages/records.js";
import { readablePage } from "../pages/target.js";
import { type Handler, ok, type Outcome, type Refusal, refuse, slowQuery } from "../pipeline/index.js";
import type { Picture, Renderer, RenderJob } from "../ports/renderer.js";
import { pageScope } from "../state/keys.js";
import { seqOf } from "../state/records.js";
import { anew, type Queue } from "./queue.js";
import { NO_PARTS, shownIn } from "./shown.js";

/** What renders pages, and the queue that a render waits in. */
export interface Rendering {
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

/** A part that the page does not have, by what its view says it has. */
export const absent = (part: string, { parts }: Pick<Inspection, "parts">): Refusal => ({
  error: "NotFound",
  message: parts.length === 0 ? `The page has no part ${part}, nor any other.` : `The page has no part ${part}. Its parts are ${parts.join(", ")}.`,
});

/** Why the part that the render is of is not in the picture, if it is not. */
const partMissing = ({ job: { inspect = [] } }: Beginning, { inspection }: Picture): Refusal | undefined => {
  const [part] = inspect;
  if (part === undefined) return undefined;
  if (inspection === undefined) return NO_PARTS;
  return inspection.reports.length === 0 ? absent(part, inspection) : undefined;
};

/** What went wrong in the page, and then what looks wrong on the part that the picture is of. */
const diagnosed = ({ diagnostics, diagnosticsTruncated, inspection }: Picture): Pick<RenderResult, "diagnostics" | "diagnosticsTruncated"> => {
  const reports = inspection?.reports ?? [];
  const all = [...diagnostics, ...reports.flatMap(({ findings }) => findings)];
  return { diagnostics: all.slice(0, MAX_DIAGNOSTICS), diagnosticsTruncated: diagnosticsTruncated || all.length > MAX_DIAGNOSTICS || reports.some(({ truncated }) => truncated) };
};

const resultOf = (beginning: Beginning, picture: Picture): Outcome<RenderResult> => {
  const missing = partMissing(beginning, picture);
  if (missing !== undefined) return refuse(missing);
  const { data, size, settled, page, inspection } = picture;
  const mimeType = "image/png";
  return { ...ok({ version: beginning.job.version, seq: inspection?.seq ?? beginning.seq, settled, image: { mimeType, ...size }, page, ...diagnosed(picture) }), image: { mimeType, data } };
};

const BOTH: { error: "InvalidParams"; message: string } = { error: "InvalidParams", message: "`part` is a slide and `block` a block of a document: send one of them, not both." };

const pagesRender = ({ renderer, queue }: Rendering): Handler<RenderInput, RenderResult, Agent> =>
  slowQuery<RenderInput, Page, Beginning, RenderResult, Agent>(TOOL_SCHEMAS.pages_render, {
    malformed: ({ part, block }) => (part !== undefined && block !== undefined ? BOTH : undefined),
    target: readablePage(),
    limits: ({ viewport = RENDER_DEFAULTS.viewport }) => viewportProblem({ viewport, limits: renderer.limits }),
    run: async (context, tx) => {
      const { params: { part: _, ...params }, target: { info } } = context;
      const shown = await shownIn(tx, context);
      if (!shown.ok) return shown;
      const seq = await seqOf(tx, pageScope(info.pageId));
      return ok({ job: { ...RENDER_DEFAULTS, ...params, url: info.url, version: info.version, ...shown.value }, seq });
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

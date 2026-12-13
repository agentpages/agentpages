import { type Inspection, MAX_DIAGNOSTICS, RENDER_DEFAULTS, type RenderInput, type RenderResult, type RenderTools, TOOL_SCHEMAS, viewportProblem } from "@agentpages/protocol";
import type { Agent } from "../access/principal.js";
import { currentContent, type Page } from "../pages/records.js";
import { readablePage } from "../pages/target.js";
import { type Handler, ok, type Outcome, type Refusal, refuse, slowQuery } from "../pipeline/index.js";
import type { Picture, Rendered, Renderer, RenderJob } from "../ports/renderer.js";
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

const NO_PARTS: Refusal = { error: "InvalidParams", message: "This page has no parts. Leave `part` out to see all of it." };

const absent = (part: string, { parts }: Inspection): Refusal => ({
  error: "NotFound",
  message: parts.length === 0 ? `The page has no part ${part}, nor any other.` : `The page has no part ${part}. Its parts are ${parts.join(", ")}.`,
});

/** What went wrong in the page, and then what looks wrong on the part that the picture is of. */
const diagnosed = ({ diagnostics, diagnosticsTruncated, inspection }: Picture): Pick<RenderResult, "diagnostics" | "diagnosticsTruncated"> => {
  const reports = inspection?.reports ?? [];
  const all = [...diagnostics, ...reports.flatMap(({ findings }) => findings)];
  return { diagnostics: all.slice(0, MAX_DIAGNOSTICS), diagnosticsTruncated: diagnosticsTruncated || all.length > MAX_DIAGNOSTICS || reports.some(({ truncated }) => truncated) };
};

const pictured = ({ job, seq }: Beginning, picture: Picture): Outcome<RenderResult> => {
  const { png, settled, page, inspection } = picture;
  const [part] = job.parts;
  if (part !== undefined && inspection === undefined) return refuse(NO_PARTS);
  if (part !== undefined && inspection?.reports.length === 0) return refuse(absent(part, inspection));
  const mimeType = "image/png";
  return { ...ok({ version: job.version, seq: inspection?.seq ?? seq, settled, image: { mimeType, ...job.viewport }, page, ...diagnosed(picture) }), image: { mimeType, data: png } };
};

const resultOf = (began: Beginning, rendered: Rendered | { kind: "failed" }): Outcome<RenderResult> => {
  if (rendered.kind === "busy") {
    const { retryAfterMs } = rendered;
    return refuse({ error: "RateLimited", message: `Too many renders wait. Wait ${retryAfterMs} ms.`, retryAfterMs });
  }
  return rendered.kind === "picture" ? pictured(began, rendered.picture) : refuse(REFUSALS[rendered.kind]);
};

const jobOf = (found: Outcome<Beginning>): RenderJob => {
  if (!found.ok) throw new Error("The page is gone.");
  return found.value.job;
};

const pagesRender = (renderer: Renderer): Handler<RenderInput, RenderResult, Agent> =>
  slowQuery<RenderInput, Page, Beginning, RenderResult, Agent>(TOOL_SCHEMAS.pages_render, {
    target: readablePage(),
    limits: ({ viewport = RENDER_DEFAULTS.viewport }) => viewportProblem({ viewport, limits: renderer.limits }),
    run: async ({ params: { part, ...shown }, target: page }, tx) => {
      const { pageId, url, version } = page.info;
      if (part !== undefined && (await currentContent(tx, page)).kind === "html") return refuse(NO_PARTS);
      return ok({ job: { ...RENDER_DEFAULTS, ...shown, parts: part === undefined ? [] : [part], url, version }, seq: await seqOf(tx, pageScope(pageId)) });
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

import { MAX_DIAGNOSTICS, RENDER_DEFAULTS, type RenderInput, type RenderResult, type RenderTools, TOOL_SCHEMAS, viewportProblem } from "@agentpages/protocol";
import type { Agent } from "../access/principal.js";
import { currentContent, type Page } from "../pages/records.js";
import { readablePage } from "../pages/target.js";
import { type Handler, ok, type Outcome, refuse, slowQuery } from "../pipeline/index.js";
import type { Picture, Renderer, RenderJob } from "../ports/renderer.js";
import { pageScope } from "../state/keys.js";
import { seqOf } from "../state/records.js";
import { absent, NO_PARTS, pictureOf } from "./picture.js";

/** A render that can begin: what to render, and the `seq` it shows at least. */
interface Beginning {
  job: RenderJob;
  seq: number;
}

/** What went wrong in the page, and then what looks wrong on the part that the picture is of. */
const diagnosed = ({ diagnostics, diagnosticsTruncated, inspection }: Picture): Pick<RenderResult, "diagnostics" | "diagnosticsTruncated"> => {
  const reports = inspection?.reports ?? [];
  const all = [...diagnostics, ...reports.flatMap(({ findings }) => findings)];
  return { diagnostics: all.slice(0, MAX_DIAGNOSTICS), diagnosticsTruncated: diagnosticsTruncated || all.length > MAX_DIAGNOSTICS || reports.some(({ truncated }) => truncated) };
};

const pictured = ({ job, seq }: Beginning, picture: Picture): Outcome<RenderResult> => {
  const { data, settled, page, inspection } = picture;
  const [part] = job.parts;
  if (part !== undefined && inspection === undefined) return refuse(NO_PARTS);
  if (part !== undefined && inspection?.reports.length === 0) return refuse(absent(part, inspection));
  const mimeType = "image/png";
  return { ...ok({ version: job.version, seq: inspection?.seq ?? seq, settled, image: { mimeType, ...job.viewport }, page, ...diagnosed(picture) }), image: { mimeType, data } };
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
      const picture = await pictureOf(renderer, begin);
      const found = await turn.found;
      if (!found.ok) return found;
      return picture.ok ? pictured(found.value, picture.value) : picture;
    },
  });

export type RenderToolHandlers = {
  readonly [T in keyof RenderTools]: Handler<RenderTools[T]["params"], RenderTools[T]["result"], Agent>;
};

export const renderTools = (renderer: Renderer): RenderToolHandlers => ({ pages_render: pagesRender(renderer) });

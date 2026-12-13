import { type DocNames, type FilesLimits, MAIN, PDF_FORMAT, PROSE } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { tabOf } from "../documents/text.js";
import { found, modelOf } from "../live/find.js";
import { countIn, ok, type Outcome, refuse } from "../pipeline/index.js";
import type { Renderer } from "../ports/renderer.js";
import type { Queue } from "../render/queue.js";
import { pageScope, revisionKey } from "../state/keys.js";
import { declaredExport } from "../types/conform.js";
import { type Asked, type FileMaking, type MadeFile, printed } from "./print.js";

/** What files of pages need: how large one may be, what prints pages, and the queue that they wait in. */
export interface Exporting {
  limits: FilesLimits;
  renderer: Renderer | undefined;
  queue: Queue;
}

const notExported = (format: string, { renderer }: Exporting): Outcome<never> =>
  refuse({
    error: "InvalidParams",
    message: `This page has no export to ${format}. Its formats are the keys of the \`exports\` of its type${renderer === undefined ? ". This server has no browser, so it makes no PDF." : ", and pdf."}`,
  });

/** The names that a viewer sees, who knows their own. */
const seenBy = async ({ deps, principal, target: { info } }: Asked, names: DocNames): Promise<DocNames> => {
  const viewer = await deps.actors.viewerOf({ principal, pageId: info.pageId });
  return viewer?.name === undefined ? names : { ...names, people: [...names.people, { id: viewer.id, name: viewer.name }] };
};

/** Makes a file of a tab as it is now, with the model of its collection. */
const converted = async (tx: Reader, { context, exporting }: { context: Asked; exporting: Exporting }): Promise<Outcome<FileMaking>> => {
  const { deps, params: { format, part = MAIN }, target: page } = context;
  const declared = await declaredExport(tx, { page, format });
  if (declared === undefined) return notExported(format, exporting);
  const text = await tabOf(tx, { deps, page, tab: part });
  if (!text.ok) return text;
  const { named, names } = text.value;
  const scope = pageScope(page.info.pageId);
  const revision = countIn(await tx.get(revisionKey(scope, named)), "revision");
  const { held, document, at } = await found(tx, { deps, sought: { scope, named, revision, models: new Map([[named.collection, PROSE]]) } });
  const files = modelOf(deps, held.model).files;
  if (files?.exports.includes(format) !== true) return notExported(format, exporting);
  const asked = { format, names: await seenBy(context, names), at: at ?? page.info.updatedAt };
  const make = async (): Promise<Outcome<MadeFile>> => {
    const made = await files.export(document, asked);
    return made.ok ? ok({ bytes: made.value.blob, mimeType: declared.mimeType, losses: made.value.losses }) : refuse(made.refusal);
  };
  return ok({ pageId: page.info.pageId, isPrint: false, make });
};

/** What makes a file of a page: the renderer a PDF, the model of its type every other format. */
export const fileOf = (tx: Reader, { context, exporting }: { context: Asked; exporting: Exporting }): Promise<Outcome<FileMaking>> => {
  const { renderer } = exporting;
  return context.params.format === PDF_FORMAT && renderer !== undefined ? printed(tx, { context, renderer }) : converted(tx, { context, exporting });
};

/** A file that was made, unless it is larger than a file may be. */
export const sized = (made: MadeFile, { maxFileBytes }: FilesLimits): Outcome<MadeFile> =>
  made.bytes.length > maxFileBytes
    ? refuse({ error: "LimitExceeded", message: `The file of ${String(made.bytes.length)} bytes is larger than maxFileBytes ${String(maxFileBytes)}.` })
    : ok(made);

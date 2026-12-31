import { type DocNames, type FilesLimits, insteadOf, MAIN, type PagesDownloadParams, PDF_FORMAT, PNG_FORMAT, PROSE } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { tabOf } from "../documents/text.js";
import { found, modelOf } from "../live/find.js";
import { countIn, ok, type Outcome, refuse } from "../pipeline/index.js";
import type { Renderer } from "../ports/renderer.js";
import type { Queue } from "../render/queue.js";
import { pageScope, revisionKey } from "../state/keys.js";
import { exportsOf } from "../types/conform.js";
import { type Asked, type FileMaking, type MadeFile, printed } from "./print.js";

/** What files of pages need: how large one may be, what prints pages, and the queue that they wait in. */
export interface Exporting {
  limits: FilesLimits;
  renderer: Renderer | undefined;
  queue: Queue;
}

const notExported = (format: string, { formats, renderer }: Pick<Exporting, "renderer"> & { formats: Iterable<string> }): Outcome<never> => {
  const all = [...formats, ...(renderer === undefined ? [] : [PDF_FORMAT, PNG_FORMAT])];
  return refuse({ error: "InvalidParams", message: `format: this page is not saved as ${format}. ${insteadOf(format, all)}` });
};

/** The names that a viewer sees, who knows their own. */
const seenBy = async ({ deps, principal, target: { info } }: Asked, names: DocNames): Promise<DocNames> => {
  const viewer = await deps.actors.viewerOf({ principal, pageId: info.pageId });
  return viewer?.name === undefined ? names : { ...names, people: [...names.people, { id: viewer.id, name: viewer.name }] };
};

/** Makes a file of a tab as it is now, with the model of its collection. */
const converted = async (tx: Reader, { context, exporting }: { context: Asked; exporting: Exporting }): Promise<Outcome<FileMaking>> => {
  const { deps, params: { format, part = MAIN }, target: page } = context;
  const exports = await exportsOf(tx, page);
  const declared = exports.get(format);
  const refused = notExported(format, { formats: exports.keys(), renderer: exporting.renderer });
  if (declared === undefined) return refused;
  const text = await tabOf(tx, { deps, page, tab: part });
  if (!text.ok) return text;
  const { named, names } = text.value;
  const scope = pageScope(page.info.pageId);
  const revision = countIn(await tx.get(revisionKey(scope, named)), "revision");
  const { held, document, at } = await found(tx, { deps, sought: { scope, named, revision, models: new Map([[named.collection, PROSE]]) } });
  const files = modelOf(deps, held.model).files;
  if (files?.exports.includes(format) !== true) return refused;
  const asked = { format, names: await seenBy(context, names), at: at ?? page.info.updatedAt };
  const make = async (): Promise<Outcome<MadeFile>> => {
    const made = await files.export(document, asked);
    return made.ok ? ok({ bytes: made.value.blob, mimeType: declared.mimeType, losses: made.value.losses }) : refuse(made.refusal);
  };
  return ok({ pageId: page.info.pageId, isPrint: false, make });
};

/** Refuses `notes: true` for any format other than `pdf`. */
export const notesMismatch = ({ format, notes }: Pick<PagesDownloadParams, "format" | "notes">): { error: "InvalidParams"; message: string } | undefined =>
  notes && format !== PDF_FORMAT ? { error: "InvalidParams", message: "notes: only a pdf has notes. Ask for format pdf, or leave notes out." } : undefined;

const isPrinted = (format: string): boolean => format === PDF_FORMAT || format === PNG_FORMAT;

/** What makes a file of a page: the renderer a PDF or a ZIP of pictures, the model of its type every other format. */
export const fileOf = (tx: Reader, { context, exporting }: { context: Asked; exporting: Exporting }): Promise<Outcome<FileMaking>> => {
  const { renderer } = exporting;
  const { format } = context.params;
  return isPrinted(format) && renderer !== undefined ? printed(tx, { context, renderer }) : converted(tx, { context, exporting });
};

/** A file that was made, unless it is larger than a file may be. */
export const sized = (made: MadeFile, { maxFileBytes }: FilesLimits): Outcome<MadeFile> =>
  made.bytes.length > maxFileBytes
    ? refuse({ error: "LimitExceeded", message: `The file of ${String(made.bytes.length)} bytes is larger than maxFileBytes ${String(maxFileBytes)}. Split the text into more tabs or export one part at a time, and save each.` })
    : ok(made);

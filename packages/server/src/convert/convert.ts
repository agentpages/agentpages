import { type FilesLimits, insteadOf, type PagesDownloadParams, PDF_FORMAT, PNG_FORMAT } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { ok, type Outcome, refuse } from "../pipeline/index.js";
import type { Renderer } from "../ports/renderer.js";
import type { Queue } from "../render/queue.js";
import { exportsOf } from "../types/conform.js";
import { type Asked, type FileMaking, type MadeFile, printed } from "./print.js";
import { modelMade } from "./tab.js";
import { madeByView } from "./viewed.js";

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

const NO_BROWSER = refuse({ error: "InvalidParams", message: "format: the view of the page makes this file in a browser, and this Store has none. Ask for another format." });

/** Whether a model of the Store makes files of this format. The view of a page makes those of any other format of its type. */
const isModelMade = ({ models }: Asked["deps"], format: string): boolean => [...models.values()].some(({ files }) => files?.exports.includes(format) === true);

/** Makes a file of a page in a format of its type: with the model of a tab, or with the view in the renderer. */
const converted = async (tx: Reader, { context, exporting }: { context: Asked; exporting: Exporting }): Promise<Outcome<FileMaking>> => {
  const { deps, params: { format }, target: page } = context;
  const exports = await exportsOf(tx, page);
  const declared = exports.get(format);
  const { renderer } = exporting;
  if (declared === undefined) return notExported(format, { formats: exports.keys(), renderer });
  if (isModelMade(deps, format)) return modelMade(tx, { context, mimeType: declared.mimeType });
  return renderer === undefined ? NO_BROWSER : ok(madeByView(context, { renderer, mimeType: declared.mimeType }));
};

/** Refuses `notes: true` for any format other than `pdf`. */
export const notesMismatch = ({ format, notes }: Pick<PagesDownloadParams, "format" | "notes">): { error: "InvalidParams"; message: string } | undefined =>
  notes && format !== PDF_FORMAT ? { error: "InvalidParams", message: "notes: only a pdf has notes. Ask for format pdf, or leave notes out." } : undefined;

const isPrinted = (format: string): boolean => format === PDF_FORMAT || format === PNG_FORMAT;

/** The renderer prints a PDF or a ZIP of pictures. A model or the view makes other formats. */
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

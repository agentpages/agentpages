import { PDF_FORMAT, type PagesExportParams, type PagesExportResult } from "@agentpages/protocol";
import { saveFile } from "../files/save.js";
import { type Filed, toChange } from "../pages/arrival.js";
import { ok, refuse, slowMutation } from "../pipeline/index.js";
import { converted, type Exporting } from "./convert.js";
import { printed } from "./print.js";

/** `pages/export` of a Store with these limits: a file of a page, which the model of its type or the renderer makes, saved as a file of the page. */
export const pagesExport =
  (exporting: Exporting): Filed<PagesExportParams, PagesExportResult> =>
  (arrival) =>
    slowMutation(arrival.schemas, {
      ...toChange(arrival),
      begin: (context, tx) => {
        const { renderer } = exporting;
        return context.params.format === PDF_FORMAT && renderer !== undefined ? printed(tx, { context, renderer }) : converted(tx, { context, exporting });
      },
      save: async ({ context, made: { bytes, mimeType, losses } }, tx) => {
        const { fileId: id, name } = context.params;
        const { maxFileBytes } = exporting.limits;
        if (bytes.length > maxFileBytes) return refuse({ error: "LimitExceeded", message: `The file of ${String(bytes.length)} bytes is larger than maxFileBytes ${String(maxFileBytes)}.` });
        return ok({ file: await saveFile(tx, { context, named: { id, name, mimeType }, bytes }), losses });
      },
    });

import type { PagesExportParams, PagesExportResult } from "@agentpages/protocol";
import type { Principal } from "../access/principal.js";
import { saveFile } from "../files/save.js";
import { type Filed, toChange } from "../pages/arrival.js";
import { ok, slowMutation } from "../pipeline/index.js";
import { anew } from "../render/queue.js";
import type { Arrival } from "../state/scope.js";
import { taught } from "../types/guides.js";
import { type Exporting, fileOf, notesMismatch, sized } from "./convert.js";
import type { FileMaking } from "./print.js";

/** `pages/export` of a Store with these limits: a file of a page, saved as a file of the page. Saving it checks the access of the caller again. */
export const pagesExport =
  (exporting: Exporting): Filed<PagesExportParams, PagesExportResult> =>
  <P extends PagesExportParams>(arrival: Arrival<P, PagesExportResult>) =>
    slowMutation(arrival.schemas, {
      ...toChange(arrival),
      malformed: notesMismatch,
      begin: taught<P, FileMaking, Principal>((context, tx) => fileOf(tx, { context, exporting })),
      make: ({ isPrint, make }, again) => (isPrint ? exporting.queue.take(anew(again, (now) => now.make())) : make()),
      save: async ({ context, made }, tx) => {
        const file = sized(made, exporting.limits);
        if (!file.ok) return file;
        const { bytes, mimeType, losses } = file.value;
        const { fileId: id, name } = context.params;
        return ok({ file: await saveFile(tx, { context, named: { id, name, mimeType }, bytes }), losses });
      },
    });

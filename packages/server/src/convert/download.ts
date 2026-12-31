import { type PagesDownloadParams, type PagesDownloadResult, toBase64 } from "@agentpages/protocol";
import { type Filed, toRead } from "../pages/arrival.js";
import type { Page } from "../pages/records.js";
import { ok, refuse, slowQuery } from "../pipeline/index.js";
import { anew } from "../render/queue.js";
import type { Arrival } from "../state/scope.js";
import { type Exporting, fileOf, notesMismatch, sized } from "./convert.js";
import type { FileMaking } from "./print.js";

/** `pages/download` of a Store with these limits: the file that `pages/export` would save, for whoever reads the page. */
export const pagesDownload =
  (exporting: Exporting): Filed<PagesDownloadParams, PagesDownloadResult> =>
  <P extends PagesDownloadParams>(arrival: Arrival<P, PagesDownloadResult>) =>
    slowQuery<P, Page, FileMaking,PagesDownloadResult>(arrival.schemas, {
      ...toRead(arrival),
      malformed: notesMismatch,
      run: (context, tx) =>
        context.principal.kind === "render"
          ? Promise.resolve(refuse({ error: "Forbidden", message: "A render downloads nothing." }))
          : fileOf(tx, { context, exporting }),
      after: async ({ pageId }, again) => {
        const made = await exporting.queue.download(pageId, anew(again, ({ make }) => make()));
        const file = made.ok ? sized(made.value, exporting.limits) : made;
        return file.ok ? ok({ blob: toBase64(file.value.bytes), mimeType: file.value.mimeType, losses: file.value.losses }) : file;
      },
    });

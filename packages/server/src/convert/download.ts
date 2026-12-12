import { type PagesDownloadParams, type PagesDownloadResult, toBase64 } from "@agentpages/protocol";
import { type Filed, toRead } from "../pages/arrival.js";
import type { Page } from "../pages/records.js";
import { ok, refuse, slowQuery } from "../pipeline/index.js";
import type { Arrival } from "../state/scope.js";
import { type Exporting, fileOf, sized } from "./convert.js";
import type { MakeFile } from "./print.js";

/** `pages/download` of a Store with these limits: the file that `pages/export` would save, for whoever reads the page. */
export const pagesDownload =
  (exporting: Exporting): Filed<PagesDownloadParams, PagesDownloadResult> =>
  <P extends PagesDownloadParams>(arrival: Arrival<P, PagesDownloadResult>) =>
    slowQuery<P, Page, MakeFile, PagesDownloadResult>(arrival.schemas, {
      ...toRead(arrival),
      run: (context, tx) =>
        context.principal.kind === "render"
          ? Promise.resolve(refuse({ error: "Forbidden", message: "A render downloads nothing." }))
          : fileOf(tx, { context, exporting }),
      after: async (make, again) => {
        const made = await make(again);
        const file = made.ok ? sized(made.value, exporting.limits) : made;
        return file.ok ? ok({ blob: toBase64(file.value.bytes), mimeType: file.value.mimeType, losses: file.value.losses }) : file;
      },
    });

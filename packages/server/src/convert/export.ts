import { type FilesLimits, type LiveFile, MAIN, PROSE, type PagesExportParams, type PagesExportResult } from "@agentpages/protocol";
import type { Reader, Tx } from "@agentpages/storage";
import { type TabText, tabOf } from "../documents/text.js";
import { saveFile } from "../files/save.js";
import { found, modelOf } from "../live/find.js";
import { type Filed, toChange } from "../pages/arrival.js";
import type { Page } from "../pages/records.js";
import { type Context, countIn, type Deps, mutation, ok, type Outcome, refuse } from "../pipeline/index.js";
import { pageScope, revisionKey } from "../state/keys.js";
import { declaredExport } from "../types/conform.js";

const notExported = (format: string): Outcome<never> =>
  refuse({ error: "InvalidParams", message: `The type of this page does not export ${format}. Its formats are the keys of the \`exports\` of its type.` });

/** The file that the model of a tab makes of it as it is now. */
const fileOf = async (tx: Reader, { deps, page, tab, format }: { deps: Deps; page: Page; tab: TabText; format: string }): Promise<Outcome<LiveFile>> => {
  const scope = pageScope(page.info.pageId);
  const { named, names } = tab;
  const revision = countIn(await tx.get(revisionKey(scope, named)), "revision");
  const { held, document } = await found(tx, { deps, sought: { scope, named, revision, models: new Map([[named.collection, PROSE]]) } });
  const files = modelOf(deps, held.model).files;
  if (files?.exports.includes(format) !== true) return notExported(format);
  const made = await files.export(document, { format, names });
  return made.ok ? ok(made.value) : refuse(made.refusal);
};

const tooLarge = ({ blob }: LiveFile, { maxFileBytes }: FilesLimits): Outcome<never> | undefined =>
  blob.length > maxFileBytes ? refuse({ error: "LimitExceeded", message: `The file of ${String(blob.length)} bytes is larger than maxFileBytes ${String(maxFileBytes)}.` }) : undefined;

const exported = async (tx: Tx, { context, limits }: { context: Context<PagesExportParams, Page>; limits: FilesLimits }): Promise<Outcome<PagesExportResult>> => {
  const { params, target: page, deps } = context;
  const declared = await declaredExport(tx, { page, format: params.format });
  if (declared === undefined) return notExported(params.format);
  const tab = await tabOf(tx, { deps, page, tab: params.tab ?? MAIN });
  if (!tab.ok) return tab;
  const made = await fileOf(tx, { deps, page, tab: tab.value, format: params.format });
  if (!made.ok) return made;
  const large = tooLarge(made.value, limits);
  if (large !== undefined) return large;
  const file = await saveFile(tx, { context, named: { id: params.fileId, name: params.name, mimeType: declared.mimeType }, bytes: made.value.blob });
  return ok({ file, losses: made.value.losses });
};

/** `pages/export` of a Store with these limits: a file of a tab that the model of its collection makes, saved as a file of the page. */
export const pagesExport =
  (limits: FilesLimits): Filed<PagesExportParams, PagesExportResult> =>
  (arrival) =>
    mutation(arrival.schemas, { ...toChange(arrival), run: (context, tx) => exported(tx, { context, limits }) });

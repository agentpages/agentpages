import { type FilesLimits, MAIN, PROSE } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { tabOf } from "../documents/text.js";
import { found, modelOf } from "../live/find.js";
import { countIn, ok, type Outcome, refuse } from "../pipeline/index.js";
import type { Renderer } from "../ports/renderer.js";
import { pageScope, revisionKey } from "../state/keys.js";
import { declaredExport } from "../types/conform.js";
import type { Asked, MakeFile } from "./print.js";

/** What exports need: how large a file may be, and what prints pages. */
export interface Exporting {
  limits: FilesLimits;
  renderer: Renderer | undefined;
}

const notExported = (format: string, { renderer }: Exporting): Outcome<never> =>
  refuse({
    error: "InvalidParams",
    message: `This page has no export to ${format}. Its formats are the keys of the \`exports\` of its type${renderer === undefined ? ". This server has no browser, so it makes no PDF." : ", and pdf."}`,
  });

/** Makes a file of a tab as it is now, with the model of its collection. */
export const converted = async (tx: Reader, { context, exporting }: { context: Asked; exporting: Exporting }): Promise<Outcome<MakeFile>> => {
  const { deps, params: { format, tab = MAIN }, target: page } = context;
  const declared = await declaredExport(tx, { page, format });
  if (declared === undefined) return notExported(format, exporting);
  const text = await tabOf(tx, { deps, page, tab });
  if (!text.ok) return text;
  const { named, names } = text.value;
  const scope = pageScope(page.info.pageId);
  const revision = countIn(await tx.get(revisionKey(scope, named)), "revision");
  const { held, document } = await found(tx, { deps, sought: { scope, named, revision, models: new Map([[named.collection, PROSE]]) } });
  const files = modelOf(deps, held.model).files;
  if (files?.exports.includes(format) !== true) return notExported(format, exporting);
  return ok(async () => {
    const made = await files.export(document, { format, names });
    return made.ok ? ok({ bytes: made.value.blob, mimeType: declared.mimeType, losses: made.value.losses }) : refuse(made.refusal);
  });
};

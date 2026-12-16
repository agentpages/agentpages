import { DOC_IMPORT, type LiveImport, PROSE } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { absentFile } from "../files/absent.js";
import { fileKeys } from "../files/keys.js";
import { modelOf } from "../live/find.js";
import type { Page } from "../pages/records.js";
import { bytesOf, type Deps, ok, type Outcome, recordOf, refuse } from "../pipeline/index.js";

/** A new document that the model of documents makes of a file of a page, and the name of the file without its extension. */
export const madeOf = async (tx: Reader, { deps, page, fileId }: { deps: Deps; page: Page; fileId: string }): Promise<Outcome<LiveImport & { name: string }>> => {
  const [file, stored] = await tx.getMany(fileKeys({ pageId: page.info.pageId, id: fileId }));
  if (file === undefined) return absentFile(tx, { pageId: page.info.pageId, id: fileId });
  const files = modelOf(deps, PROSE).files;
  if (files === undefined) return refuse({ error: "InvalidParams", message: "Documents make no tabs of files here." });
  const made = await files.import({ format: DOC_IMPORT, blob: bytesOf(stored) });
  return made.ok ? ok({ ...made.value, name: String(recordOf(file).name).replace(/\.[^.]*$/u, "") }) : refuse(made.refusal);
};


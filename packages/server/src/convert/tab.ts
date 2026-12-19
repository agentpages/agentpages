import { type DocNames, MAIN, PROSE } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { tabOf } from "../documents/text.js";
import { found, modelOf } from "../live/find.js";
import { countIn, ok, type Outcome, refuse } from "../pipeline/index.js";
import { pageScope, revisionKey } from "../state/keys.js";
import type { Asked, FileMaking, MadeFile } from "./print.js";

/** The names that a viewer sees, who knows their own. */
const seenBy = async ({ deps, principal, target: { info } }: Asked, names: DocNames): Promise<DocNames> => {
  const viewer = await deps.actors.viewerOf({ principal, pageId: info.pageId });
  return viewer?.name === undefined ? names : { ...names, people: [...names.people, { id: viewer.id, name: viewer.name }] };
};

/** Makes a file of a tab as it is now, with the model of its collection. */
export const modelMade = async (tx: Reader, { context, mimeType }: { context: Asked; mimeType: string }): Promise<Outcome<FileMaking>> => {
  const { deps, params: { format, part = MAIN }, target: page } = context;
  const text = await tabOf(tx, { deps, page, tab: part });
  if (!text.ok) return text;
  const { named, names } = text.value;
  const scope = pageScope(page.info.pageId);
  const revision = countIn(await tx.get(revisionKey(scope, named)), "revision");
  const { held, document, at } = await found(tx, { deps, sought: { scope, named, revision, models: new Map([[named.collection, PROSE]]) } });
  const files = modelOf(deps, held.model).files;
  if (files?.exports.includes(format) !== true) return refuse({ error: "InvalidParams", message: `format: tab ${part} is not saved as ${format}.` });
  const asked = { format, names: await seenBy(context, names), at: at ?? page.info.updatedAt };
  const make = async (): Promise<Outcome<MadeFile>> => {
    const made = await files.export(document, asked);
    return made.ok ? ok({ bytes: made.value.blob, mimeType, losses: made.value.losses }) : refuse(made.refusal);
  };
  return ok({ pageId: page.info.pageId, isPrint: false, make });
};

import { BODY, type DocImportParams, type DocImportResult, MAIN, type StateLimits, TABS, toBase64 } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { tabRecordsOf } from "../documents/names.js";
import { tabOf } from "../documents/text.js";
import { type Filed, toChange } from "../pages/arrival.js";
import type { Page } from "../pages/records.js";
import { mutation, ok } from "../pipeline/index.js";
import { madeOf } from "./made.js";
import { pageScope } from "../state/keys.js";
import { proposed } from "../state/propose.js";

const nextOrder = async (tx: Reader, page: Page): Promise<number> => (await tabRecordsOf(tx, page)).reduce((last, { data }) => Math.max(last, data.order), 0) + 1;

/** `doc/import` of a Store with these limits: one commit that makes a tab and its text of a file. */
export const docImport =
  (limits: StateLimits): Filed<DocImportParams, DocImportResult> =>
  (arrival) =>
    mutation(arrival.schemas, {
      ...toChange(arrival),
      run: async (context, tx) => {
        const { params, target: page, deps } = context;
        const isDocument = await tabOf(tx, { deps, page, tab: MAIN });
        if (!isDocument.ok) return isDocument;
        const made = await madeOf(tx, { deps, page, fileId: params.fileId });
        if (!made.ok) return made;
        const tab = { name: (params.name ?? made.value.name).slice(0, 100), order: await nextOrder(tx, page) };
        const ops = [
          { op: "put" as const, collection: TABS, id: params.id, data: { ...tab }, ifRevision: 0 },
          { op: "merge" as const, collection: BODY, id: params.id, update: toBase64(made.value.update) },
        ];
        const within = { ...context, target: { page, scope: pageScope(page.info.pageId) } };
        const committed = await proposed(tx, { context: within, scope: "page", limits, ops });
        if (!committed.ok) return committed;
        const { commit } = committed.value;
        return ok({ seq: commit.seq, revision: commit.changes.find(({ collection }) => collection === BODY)?.revision ?? 0, notices: made.value.losses });
      },
    });

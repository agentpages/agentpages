import type { Empty, FilesDeleteParams } from "@agentpages/protocol";
import { mutation, ok } from "../pipeline/index.js";
import { type Filed, toChange } from "../pages/arrival.js";
import { absentFile } from "./absent.js";
import { fileKeys } from "./keys.js";

/** Section 4.4 of the spec: the delete of a missing file succeeds for a view. An agent that names one made a mistake. */
export const filesDelete: Filed<FilesDeleteParams, Empty> = (arrival) =>
  mutation(arrival.schemas, {
    ...toChange(arrival),
    run: async ({ params, principal, target }, tx) => {
      const file = { pageId: target.info.pageId, id: params.id };
      const [info, bytes] = fileKeys(file);
      if (principal.kind === "agent" && (await tx.get(info)) === undefined) return absentFile(tx, file);
      tx.delete(info);
      tx.delete(bytes);
      return ok({});
    },
  });

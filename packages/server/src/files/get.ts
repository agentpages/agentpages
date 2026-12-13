import { type FilesGetParams, type FilesGetResult, toBase64 } from "@agentpages/protocol";
import { bytesOf, ok, parsed, query } from "../pipeline/index.js";
import { type Filed, toRead } from "../pages/arrival.js";
import { absentFile } from "./absent.js";
import { fileKeys } from "./keys.js";

export const filesGet: Filed<FilesGetParams, FilesGetResult> = (arrival) =>
  query(arrival.schemas, {
    ...toRead(arrival),
    run: async ({ params, target }, tx) => {
      const [file, stored] = await tx.getMany(fileKeys({ pageId: target.info.pageId, id: params.id }));
      if (file === undefined) return absentFile(tx, { pageId: target.info.pageId, id: params.id });
      return ok(parsed(arrival.schemas.result, { file, blob: toBase64(bytesOf(stored)) }));
    },
  });

import { type FileInfo, type FilesListResult, fromBase64, type Paging, toBase64 } from "@agentpages/protocol";
import type { Requests } from "../requests/ask.js";
import { mapped } from "../requests/outcomes.js";
import type { CallResult } from "../requests/types.js";

export interface Files {
  /** Saves a file, replacing any with the same `id`. The client chooses the `opId`. */
  put(file: { id: string; name: string; mimeType: string; bytes: Uint8Array }): Promise<CallResult<FileInfo>>;
  get(id: string): Promise<CallResult<{ file: FileInfo; bytes: Uint8Array }>>;
  list(paging: Paging): Promise<CallResult<FilesListResult>>;
  delete(id: string): Promise<CallResult<void>>;
}

export interface FilesPorts {
  requests: Requests;
  opId: () => string;
}

export const createFiles = ({ requests, opId }: FilesPorts): Files => ({
  put: async ({ id, name, mimeType, bytes }) => {
    const params = { opId: opId(), id, name, mimeType, blob: toBase64(bytes) };
    const put = await requests.ask({ method: "agentpages/files/put", params, expiresAt: requests.deadline() });
    return mapped(put, (result) => result.file);
  },
  get: async (id) =>
    mapped(await requests.ask({ method: "agentpages/files/get", params: { id } }), ({ file, blob }) => ({
      file,
      bytes: fromBase64(blob),
    })),
  list: (params) => requests.ask({ method: "agentpages/files/list", params }),
  delete: async (id) => {
    const params = { opId: opId(), id };
    const deleted = await requests.ask({ method: "agentpages/files/delete", params, expiresAt: requests.deadline() });
    return mapped(deleted, () => {});
  },
});

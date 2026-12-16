import { type DocImportParams, type DocImportResult, type FileInfo, type FilesListResult, fromBase64, type PagesDownloadParams, type PagesDownloadResult, type PagesExportParams, type PagesExportResult, type Paging, toBase64 } from "@agentpages/protocol";
import type { Requests } from "../requests/ask.js";
import { mapped } from "../requests/outcomes.js";
import type { CallResult } from "../requests/types.js";

/** A file that the Store made of the page, and what it could not carry. */
export interface Download extends Omit<PagesDownloadResult, "blob"> {
  bytes: Uint8Array;
}

export interface Files {
  /** Saves a file, replacing any with the same `id`. The client chooses the `opId`. */
  put(file: { id: string; name: string; mimeType: string; bytes: Uint8Array }): Promise<CallResult<FileInfo>>;
  get(id: string): Promise<CallResult<{ file: FileInfo; bytes: Uint8Array }>>;
  list(paging: Paging): Promise<CallResult<FilesListResult>>;
  delete(id: string): Promise<CallResult<void>>;
  /** Saves a file that the Store makes of the page, in a format of its type's `exports`. */
  export(file: Omit<PagesExportParams, "opId">): Promise<CallResult<PagesExportResult>>;
  /** Takes the same file without saving it, which a viewer who may only read the page can do. */
  download(file: PagesDownloadParams): Promise<CallResult<Download>>;
  /** Makes a new tab of a document of a file of the page. */
  import(file: Omit<DocImportParams, "opId">): Promise<CallResult<DocImportResult>>;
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
  export: (file) => requests.ask({ method: "agentpages/pages/export", params: { opId: opId(), ...file }, expiresAt: requests.deadline() }),
  download: async (params) =>
    mapped(await requests.ask({ method: "agentpages/pages/download", params }), ({ blob, ...file }) => ({ ...file, bytes: fromBase64(blob) })),
  import: (file) => requests.ask({ method: "agentpages/doc/import", params: { opId: opId(), ...file }, expiresAt: requests.deadline() }),
});

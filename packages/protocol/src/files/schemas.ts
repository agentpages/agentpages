import * as v from "valibot";
import { idOf, MimeTypeSchema, ofPage, OpIdSchema } from "../common/inputs.js";
import {
  Base64Schema,
  CountSchema,
  EmptySchema,
  IdSchema,
  NameSchema,
  pagingEntries,
  PagingSchema,
  type Raw,
  TimestampSchema,
  told,
} from "../common/schemas.js";
import { exchange } from "../common/seal.js";
import type { ExchangeSchemas } from "../common/validate.js";
import type { ToolsOf } from "../extension/names.js";
import { ActorSchema } from "../state/schemas.js";
import type { FilesMethods } from "./methods.js";
import type { FileInfo } from "./types.js";

type FilesTools = ToolsOf<FilesMethods>;

export const FileInfoSchema: Raw<FileInfo> = v.object({
  id: IdSchema,
  name: NameSchema,
  mimeType: NameSchema,
  size: CountSchema,
  updatedAt: TimestampSchema,
  updatedBy: ActorSchema,
});

const put = { opId: OpIdSchema, id: IdSchema, name: NameSchema, mimeType: NameSchema, blob: Base64Schema };
const stored = v.object({ file: FileInfoSchema });
export const StoredIdSchema: Raw<string> = idOf("the id of a file, not its name, as files_list returns it");
const get = { id: StoredIdSchema };
const got = v.object({ file: FileInfoSchema, blob: Base64Schema });
const listed = v.object({ files: v.array(FileInfoSchema), nextCursor: v.exactOptional(v.string()) });
const remove = { opId: OpIdSchema, id: StoredIdSchema };

export const FILES_METHOD_SCHEMAS: ExchangeSchemas<FilesMethods> = {
  "agentpages/files/put": exchange(v.object(put), stored),
  "agentpages/files/get": exchange(v.object(get), got),
  "agentpages/files/list": exchange(PagingSchema, listed),
  "agentpages/files/delete": exchange(v.object(remove), EmptySchema),
};

const FilledSchema: Raw<string> = told(v.pipe(Base64Schema, v.minLength(1)), "the bytes of the file as base64 in the standard alphabet, with padding: at least one byte");

export const FILES_TOOL_PARAMS: { readonly [T in keyof FilesTools]: Raw<FilesTools[T]["params"]> } = {
  files_put: ofPage({ ...put, mimeType: MimeTypeSchema, blob: FilledSchema }),
  files_get: ofPage(get),
  files_list: ofPage(pagingEntries),
  files_delete: ofPage(remove),
};

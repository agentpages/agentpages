import * as v from "valibot";
import { Base64Schema, CountSchema, IdSchema, NameSchema, ofPage, type Raw, UuidSchema } from "../common/schemas.js";
import { exchange } from "../common/seal.js";
import type { ExchangeSchemas } from "../common/validate.js";
import type { ToolsOf } from "../extension/names.js";
import { FileInfoSchema } from "../files/schemas.js";
import type { ConvertMethods, DownloadMethods } from "./methods.js";

type ConvertTools = ToolsOf<ConvertMethods>;

const downloading = { format: IdSchema, part: v.exactOptional(v.string()) };
const losses = v.array(v.string());
const downloaded = v.object({ blob: Base64Schema, mimeType: NameSchema, losses });
const exporting = { opId: UuidSchema, fileId: IdSchema, name: NameSchema, ...downloading };
const exported = v.object({ file: FileInfoSchema, losses });
const importing = { opId: UuidSchema, fileId: IdSchema, id: IdSchema, name: v.exactOptional(NameSchema) };
const imported = v.object({ seq: CountSchema, revision: CountSchema, notices: v.array(v.string()) });

export const CONVERT_METHOD_SCHEMAS: ExchangeSchemas<ConvertMethods> = {
  "agentpages/pages/export": exchange(v.object(exporting), exported),
  "agentpages/doc/import": exchange(v.object(importing), imported),
};

export const DOWNLOAD_METHOD_SCHEMAS: ExchangeSchemas<DownloadMethods> = {
  "agentpages/pages/download": exchange(v.object(downloading), downloaded),
};

export const CONVERT_TOOL_PARAMS: { readonly [T in keyof ConvertTools]: Raw<ConvertTools[T]["params"]> } = {
  pages_export: ofPage(exporting),
  doc_import: ofPage(importing),
};

export const CONVERT_TOOL_SCHEMAS: ExchangeSchemas<ConvertTools> = {
  pages_export: exchange(CONVERT_TOOL_PARAMS.pages_export, exported),
  doc_import: exchange(CONVERT_TOOL_PARAMS.doc_import, imported),
};

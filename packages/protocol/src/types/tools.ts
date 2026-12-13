import type { Paging } from "../common/types.js";
import type { TypeContent, TypeGuides, TypeInfo } from "./types.js";

export interface TypesPublishParams {
  opId: string;
  typeId: string;
  baseVersion: number;
  title: string;
  description: string;
  guides: TypeGuides;
  collections: TypeInfo["collections"];
  exports: TypeInfo["exports"];
  content: TypeContent;
}

export interface TypesGetParams {
  typeId: string;
  version?: number;
}

export type TypesGetResult = TypeInfo & { guides: TypeGuides; content: TypeContent };

export interface TypesGuideParams {
  typeId: string;
  topics: string[];
}

export interface TypesGuideResult {
  guides: TypeGuides;
}

export interface TypesListResult {
  types: TypeInfo[];
  nextCursor?: string;
}

export interface TypesTools {
  types_publish: { params: TypesPublishParams; result: TypeInfo };
  types_get: { params: TypesGetParams; result: TypesGetResult };
  types_list: { params: Paging; result: TypesListResult };
  types_guide: { params: TypesGuideParams; result: TypesGuideResult };
}

import type { TypesPublishParams } from "@agentpages/protocol";
import { COLLECTION } from "../kinds.js";
import { BLOCK_SCHEMA } from "./block-schema.js";
import { INSTRUCTIONS } from "./instructions.js";

/** What publishes the type `doc`, whose pages show `html`: the input of `types_publish` without its `opId` and `baseVersion`. */
export const docType = (html: string): Omit<TypesPublishParams, "opId" | "baseVersion"> => ({
  typeId: "doc",
  title: "Document",
  description: "Text that people and agents write together: headings, paragraphs, lists, quotes, code and links.",
  instructions: INSTRUCTIONS,
  collections: { [COLLECTION]: { tree: true, schema: BLOCK_SCHEMA } },
  exports: {},
  content: { html },
});

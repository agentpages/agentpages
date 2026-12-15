import { BODY } from "@agentpages/prose";
import { DOC_EXPORTS, docCollections, PROSE, type TypesPublishParams } from "@agentpages/protocol";
import { GUIDES } from "./guides/index.js";

/** What publishes the type `doc`, whose pages show `html`: the input of `types_publish` without its `opId` and `baseVersion`. */
export const docType = (html: string): Omit<TypesPublishParams, "opId" | "baseVersion"> => ({
  typeId: "doc",
  title: "Document",
  description: "Text that people and agents write together, in tabs: headings, lists, tasks, tables, links, and chips of dates, people and choices.",
  guides: GUIDES,
  collections: { [BODY]: { live: PROSE }, ...docCollections() },
  exports: DOC_EXPORTS,
  content: { html },
});

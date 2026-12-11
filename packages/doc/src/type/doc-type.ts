import { BODY, MODEL } from "@agentpages/prose";
import type { TypesPublishParams } from "@agentpages/protocol";

/** What publishes the type `doc`, whose pages show `html`: the input of `types_publish` without its `opId` and `baseVersion`. */
export const docType = (html: string): Omit<TypesPublishParams, "opId" | "baseVersion"> => ({
  typeId: "doc",
  title: "Document",
  description: "Text that people and agents write together: headings, paragraphs, lists, tasks, quotes, code and links.",
  instructions: "A document is one live text that people may be typing in.",
  collections: { [BODY]: { live: MODEL } },
  exports: {},
  content: { html },
});

import { BODY } from "@agentpages/prose";
import { PROSE, type TypesPublishParams } from "@agentpages/protocol";
import { SCRIPTS_ORIGIN } from "../dom/visuals/scripts.js";

/** What publishes the type `doc`, whose pages show `html`: the input of `types_publish` without its `opId` and `baseVersion`. */
export const docType = (html: string): Omit<TypesPublishParams, "opId" | "baseVersion"> => ({
  typeId: "doc",
  title: "Document",
  description: "Text that people and agents write together: headings, lists, tasks, tables, code, pictures, charts, drawings, formulas and diagrams.",
  instructions: "Write and change the text of a document with `doc_edit`, and read it with `doc_read`.",
  collections: { [BODY]: { live: PROSE } },
  exports: {},
  content: { html, csp: { resourceDomains: [SCRIPTS_ORIGIN] } },
});

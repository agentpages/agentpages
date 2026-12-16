import { BODY } from "@agentpages/prose";
import { DOC_EXPORTS, docCollections, PROSE, type TypesPublishParams } from "@agentpages/protocol";
import { GUIDES } from "./guides/index.js";
import { withScriptsOrigin } from "./scripts-origin.js";

/** What a deployment says about its documents. */
export interface DocTypeOptions {
  /**
   * The origin that documents load the libraries of their formulas, diagrams and Markdown exhibits from, such as
   * `https://cdn.jsdelivr.net`, or a mirror with the same files at the same paths. It is outside the deployment's own
   * domain, where no page may load code from.
   */
  scriptsOrigin: string;
}

/** What publishes the type `doc`, whose pages show `html`: the input of `types_publish` without its `opId` and `baseVersion`. */
export const docType = (html: string, { scriptsOrigin }: DocTypeOptions): Omit<TypesPublishParams, "opId" | "baseVersion"> => ({
  typeId: "doc",
  title: "Document",
  description: "Text that people and agents write together, in tabs: headings, lists, tasks, tables, pictures, charts, drawings, formulas, diagrams, and chips of dates, people and choices.",
  guides: GUIDES,
  collections: { [BODY]: { live: PROSE }, ...docCollections() },
  exports: DOC_EXPORTS,
  content: { html: withScriptsOrigin(html, scriptsOrigin), csp: { resourceDomains: [scriptsOrigin] } },
});

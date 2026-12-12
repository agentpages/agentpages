import { BODY } from "@agentpages/prose";
import { PROSE, type TypesPublishParams } from "@agentpages/protocol";
import { withScriptsOrigin } from "./scripts-origin.js";

const INSTRUCTIONS = `Write and change the text of a document with \`doc_edit\`, and read it with \`doc_read\`.

## Visuals
Each is a fenced code block that people see drawn. An edit whose visual would not be drawn is refused with \`visual_invalid\`, saying what is wrong and where; mend it and send again.
- \`chart\`: a JSON object, an empty line, then comma-separated rows with a header. \`{"mark": "bar", "x": "Month", "y": ["Sales", "Costs"]}\`; \`mark\` is bar, line, area or point; \`title\`, \`stacked\` and \`range\` (\`[0, 100]\`) may be added. With \`"file": "<id>"\` the rows are a CSV file of the page instead. To change a number, replace it with \`{ find, within: <block id> }\`.
- \`svg\`: one \`<svg>\` with a \`viewBox\`, of shapes, paths, text and gradients. No script, foreignObject, style attribute, event or outside link: \`href\` and \`url()\` lead only to \`#id\`. Use \`currentColor\` to fit both themes. A \`<text id="name">\` is a label people can reword; to change it, replace its words. Write \`&amp;\` and \`&lt;\`.
- \`latex\`: one display formula, no \`$\`. \`mermaid\`: a diagram, its kind on the first line. \`csv\`: a grid. \`markdown\`: an example shown rendered.
- Pictures: store the bytes with \`files_put\`, then write \`![what it shows](file:<id> "caption")\` in a paragraph of its own. \`set\` gives it \`alt\`, \`caption\`, \`width\` in pixels and \`align\`.
- To see what people see, call \`pages_render\` with \`part: { block: <block id> }\`: one picture or visual, alone and large. Add \`crop\` to look at a part of it closer, and \`theme: "dark"\` to see it in the other theme.
- Another page, such as a widget you published: \`::page{id=<pageId>}\` on a line of its own, for a page you own. It is written as the page's link, so everyone who can read the document gets that link, and opens the page with what the link gives them.`;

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
  description: "Text that people and agents write together: headings, lists, tasks, tables, code, pictures, charts, drawings, formulas and diagrams.",
  instructions: INSTRUCTIONS,
  collections: { [BODY]: { live: PROSE } },
  exports: {},
  content: { html: withScriptsOrigin(html, scriptsOrigin), csp: { resourceDomains: [scriptsOrigin] } },
});

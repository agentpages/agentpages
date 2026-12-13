import { attributeFault, type DocumentLayout, type Entries, inRoot, matching } from "@agentpages/things";
import { TOKEN_NAME } from "./theme.js";

/** The root of the layouts. */
export const LAYOUTS = "layouts";

const LAYOUT = matching(/^<section[\s>][\s\S]{0,20000}$/u, "one <section> as HTML, of at most 20,000 characters");

/** The HTML of the slide that each layout makes, by its name. */
export type Layouts = Readonly<Record<string, string>>;

/** How a document holds layouts. */
export const layoutsLayout: DocumentLayout["values"] = new Map([
  [
    LAYOUTS,
    (write) => {
      const [name] = write;
      const names = TOKEN_NAME.allows(name) ? [name] : [`names of ${TOKEN_NAME.allowed}`];
      return attributeFault({ names, rules: { [name]: LAYOUT } }, write);
    },
  ],
]);

export const readLayouts = (entries: Entries): Layouts =>
  Object.fromEntries([...inRoot(entries, LAYOUTS)].flatMap(([name, html]) => (LAYOUT.allows(html) ? [[name, html]] : [])));

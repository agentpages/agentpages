import { loadScript, type ScriptSource } from "./scripts.js";

interface Katex {
  renderToString: (tex: string, options: { displayMode: true; output: "mathml"; throwOnError: true }) => string;
}

interface Mermaid {
  initialize: (config: object) => void;
  render: (id: string, source: string) => Promise<{ svg: string }>;
}

const isKatex = (value: unknown): value is Katex => typeof value === "object" && value !== null && "renderToString" in value && typeof value.renderToString === "function";

const isMermaid = (value: unknown): value is Mermaid => typeof value === "object" && value !== null && "render" in value && typeof value.render === "function";

const UNEXPECTED = "The library that draws it is not what was expected.";

/** A display formula, as MathML that the browser draws in the page's fonts. */
export const formulaOf = async (tex: string, { scriptsOrigin }: ScriptSource): Promise<Node> => {
  const katex = await loadScript("katex", scriptsOrigin);
  if (!isKatex(katex)) throw new Error(UNEXPECTED);
  const html = new DOMParser().parseFromString(katex.renderToString(tex, { displayMode: true, output: "mathml", throwOnError: true }), "text/html");
  const formula = document.createElement("div");
  formula.className = "formula";
  formula.append(...html.body.childNodes);
  return formula;
};

let drawn = 0;

const isDark = (): boolean => globalThis.matchMedia("(prefers-color-scheme: dark)").matches;

/** A diagram that Mermaid draws, shown as a picture, so that nothing in it runs. */
export const diagramOf = async (source: string, { scriptsOrigin }: ScriptSource): Promise<Node> => {
  const loaded = await loadScript("mermaid", scriptsOrigin);
  const mermaid: unknown = isMermaid(loaded) ? loaded : typeof loaded === "object" && loaded !== null ? Reflect.get(loaded, "default") : undefined;
  if (!isMermaid(mermaid)) throw new Error(UNEXPECTED);
  mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: isDark() ? "dark" : "default", flowchart: { htmlLabels: false } });
  drawn += 1;
  const { svg } = await mermaid.render(`diagram-${String(drawn)}`, source);
  const picture = document.createElement("img");
  picture.className = "diagram";
  picture.alt = String(source.split("\n")[0]);
  picture.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return picture;
};

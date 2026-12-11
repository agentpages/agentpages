/** The one origin that a document loads code from, and only for a visual that needs it. */
export const SCRIPTS_ORIGIN = "https://cdn.jsdelivr.net";

/** The libraries that draw visuals. */
export type ScriptName = "katex" | "mermaid" | "marked";

/** A library that draws one kind of visual, pinned to the bytes of one version. */
interface Script {
  path: string;
  integrity: string;
  global: string;
}

/** https://www.srihash.org explains `integrity`. The hashes are those that jsDelivr lists for each file. */
const SCRIPTS: Record<ScriptName, Script> = {
  katex: { path: "/npm/katex@0.19.1/dist/katex.min.js", integrity: "sha256-+hQEmLjPyDAsvl58sb28H5Urw4s/oljt4J5z7b+adLw=", global: "katex" },
  mermaid: { path: "/npm/mermaid@12.4.1/dist/mermaid.min.js", integrity: "sha256-m1KT/UuT7oQQENEIkUfFhdKimn+WBQcNKg2NPDL5CCA=", global: "mermaid" },
  marked: { path: "/npm/marked@18.4.1/lib/marked.umd.js", integrity: "sha256-N8v4bVoxXd7Fv9vkjk+qOB1Y8VvR/I0rME191yrf9rs=", global: "marked" },
};

const loading = new Map<ScriptName, Promise<unknown>>();

const loaded = ({ path, integrity, global }: Script): Promise<unknown> =>
  new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPTS_ORIGIN + path;
    script.integrity = integrity;
    script.crossOrigin = "anonymous";
    script.addEventListener("load", () => {
      resolve(Reflect.get(globalThis, global));
    });
    script.addEventListener("error", () => {
      reject(new Error(`It could not be loaded from ${SCRIPTS_ORIGIN}. Its source is shown instead.`));
    });
    document.head.append(script);
  });

/** Loads a library once, the first time a visual needs it, and gives what it puts on the page. */
export const loadScript = (name: ScriptName): Promise<unknown> => {
  const started = loading.get(name) ?? loaded(SCRIPTS[name]);
  loading.set(name, started);
  started.catch(() => loading.delete(name));
  return started;
};

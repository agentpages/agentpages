/** The libraries that draw visuals. */
export type ScriptName = "katex" | "mermaid" | "marked";

/** Where the libraries are. */
export interface ScriptSource {
  /** The one origin that a document loads code from, and only for a visual that needs it. */
  scriptsOrigin: string;
}

/** A library that draws one kind of visual, pinned to the bytes of one version. */
interface Script {
  /** Where it is on every origin that has the scripts: the paths are those of jsDelivr. */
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

const loading = new Map<string, Promise<unknown>>();

const loaded = (origin: string, { path, integrity, global }: Script): Promise<unknown> =>
  new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = origin + path;
    script.integrity = integrity;
    script.crossOrigin = "anonymous";
    script.addEventListener("load", () => {
      resolve(Reflect.get(globalThis, global));
    });
    script.addEventListener("error", () => {
      reject(new Error(`It could not be loaded from ${origin}. Its source is shown instead.`));
    });
    document.head.append(script);
  });

/** Loads a library from an origin once, the first time a visual needs it, and gives what it puts on the page. */
export const loadScript = (name: ScriptName, origin: string): Promise<unknown> => {
  const key = `${origin} ${name}`;
  const started = loading.get(key) ?? loaded(origin, SCRIPTS[name]);
  loading.set(key, started);
  started.catch(() => loading.delete(key));
  return started;
};

import { LINK_PATTERN } from "@agentpages/prose";
import { loadScript, type ScriptSource } from "./scripts.js";

const TAGS = new Set("p h1 h2 h3 h4 h5 h6 ul ol li em strong del code pre blockquote a hr br table thead tbody tr th td input".split(" "));

interface Marked {
  parse: (markdown: string, options: { async: false }) => string;
}

const isMarked = (value: unknown): value is Marked => typeof value === "object" && value !== null && "parse" in value && typeof value.parse === "function";

const isAllowed = ([name, value]: [string, string]): boolean => name !== "href" || (LINK_PATTERN.test(value) && !value.startsWith("#"));

const copyAttr = (element: Element, [copy, name]: [Element, string]): void => {
  const value = element.getAttribute(name);
  if (value !== null && isAllowed([name, value])) copy.setAttribute(name, value);
};

const copyOf = (element: Element, children: Node[]): Element => {
  const attributes: Record<string, string[]> = { a: ["href"], ol: ["start"], input: ["type", "checked"], th: ["align"], td: ["align"] };
  const tag = element.localName;
  const copy = document.createElement(tag);
  const allowed = attributes[tag];
  if (allowed !== undefined) for (const name of allowed) copyAttr(element, [copy, name]);
  if (tag === "input") copy.setAttribute("disabled", "");
  copy.append(...children);
  return copy;
};

/** A copy of what HTML holds that keeps only the tags and attributes of Markdown, and links out of the page. */
const kept = (node: ChildNode): Node[] => {
  if (node.nodeType === Node.TEXT_NODE) return [document.createTextNode(String(node.textContent))];
  if (!(node instanceof Element) || ["script", "style"].includes(node.localName)) return [];
  const children = [...node.childNodes].flatMap(kept);
  return TAGS.has(node.localName) ? [copyOf(node, children)] : children;
};

/** Markdown as a page shows it, drawn by marked. Nothing in it runs or loads. */
export const exhibitOf = async (markdown: string, { scriptsOrigin }: ScriptSource): Promise<Node> => {
  const marked = await loadScript("marked", scriptsOrigin);
  if (!isMarked(marked)) throw new Error("The library that shows Markdown is not what was expected.");
  const parsed = new DOMParser().parseFromString(marked.parse(markdown, { async: false }), "text/html");
  const exhibit = document.createElement("div");
  exhibit.className = "exhibit";
  exhibit.append(...[...parsed.body.childNodes].flatMap(kept));
  return exhibit;
};

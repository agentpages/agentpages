import { type Attrs, DOMParser, type TagParseRule } from "prosemirror-model";
import { LINK_PATTERN } from "../../kinds.js";
import { type BlockNodeName, schema } from "../../model/schema.js";

type AttrsOf = (element: HTMLElement) => Attrs | false;

const listsAround = (element: Element): number => {
  const list = element.parentElement?.closest("ul, ol");
  return list ? listsAround(list) + 1 : 0;
};

const place: AttrsOf = (element) => {
  const own = element.matches("li, li > :first-child") ? 1 : 0;
  return { depth: Number(element.dataset.depth ?? Math.max(0, listsAround(element) - own)) || 0 };
};

const item: AttrsOf = (element) => ({
  ...place(element),
  list: element.dataset.list === "ordered" || element.parentElement?.closest("ul, ol")?.matches("ol") === true ? "ordered" : "bullet",
});

/** The attributes of an element, unless elements in it are blocks themselves. */
const unless =
  (inner: string, attrsOf: AttrsOf): AttrsOf =>
  (element) => element.querySelector(inner) === null && attrsOf(element);

const block = (tag: string, [node, getAttrs]: [BlockNodeName, AttrsOf]): TagParseRule => ({ tag, node, getAttrs });

const heading: AttrsOf = (element) => ({ ...place(element), level: Math.min(3, Number(element.localName.slice(1))) });

const link: AttrsOf = (element) => {
  const href = String(element.getAttribute("href"));
  return LINK_PATTERN.test(href) && { href };
};

/** Reads what was copied from a web page, another app or a document. An address the Store refuses is left out, and no id is read. */
export const clipboardParser: DOMParser = new DOMParser(schema, [
  { tag: "button, select, svg, textarea", ignore: true },
  block("h1, h2, h3, h4, h5, h6", ["heading", heading]),
  block("li > p:first-child", ["list-item", item]),
  block("blockquote p", ["quote", place]),
  block("p", ["paragraph", place]),
  block("tr", ["paragraph", unless("p, li", place)]),
  block("li", ["list-item", unless(":scope > p:first-child", item)]),
  block("blockquote", ["quote", unless("p", place)]),
  block("pre", ["code-block", place]),
  block("hr", ["divider", place]),
  { tag: "b[style*='font-weight:normal']", skip: true },
  { tag: "b, strong", mark: "bold" },
  { style: "font-weight", mark: "bold", getAttrs: (weight) => /^bold|^[6-9]00/u.test(weight) && null },
  { tag: "i, em", mark: "italic" },
  { style: "font-style=italic", mark: "italic" },
  { tag: "code, kbd, samp", mark: "code" },
  { tag: "a", mark: "link", getAttrs: link },
]);

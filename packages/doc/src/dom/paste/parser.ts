import { DAY_PATTERN, type Kind, KINDS, LINK_PATTERN } from "@agentpages/prose";
import { DOC_ALIGNS, DOC_COLORS } from "@agentpages/protocol";
import { type Attrs, DOMParser, type TagParseRule } from "prosemirror-model";
import { TABLE_RULES } from "../tables/paste.js";
import { shape } from "../schema/blocks.js";
import { schema } from "../schema/schema.js";

type AttrsOf = (element: HTMLElement) => Attrs | false;

const listsAround = (element: Element | null): number =>
  element === null ? 0 : listsAround(element.parentElement) + Number(element.matches("ul, ol"));

const numberIn = (text: string | null | undefined): number => Number(/^\d{1,6}$/u.exec(text ?? "")?.[0] ?? 0);

const alignOf = ({ dataset, style }: HTMLElement): Attrs => {
  const align = DOC_ALIGNS.find((one) => one !== "left" && (one === dataset.align || one === style.textAlign));
  return align === undefined ? {} : { align };
};

const place = (element: HTMLElement): Attrs => {
  const own = element.matches("li, li > :first-child") ? 1 : 0;
  return { ...alignOf(element), depth: numberIn(element.dataset.depth) || Math.max(0, listsAround(element) - own) };
};

/** A block of a kind. */
const being =
  (kind: Kind, more: (element: HTMLElement) => Attrs = () => ({})): AttrsOf =>
  (element) => ({ ...place(element), ...shape(kind, more(element)) });

const BOX = "input[type=checkbox], [role=checkbox]";

/** The box of a task, when the element is one. */
const boxIn = (element: HTMLElement): Element | null =>
  element.closest("li")?.querySelector(`:scope > :is(${BOX}), :scope > :is(p, label, span) > :is(${BOX})`) ?? null;

/** The number that a list starts at, for its first item. */
const startIn = (list: Element, item: Element | null): number | null => (list.firstElementChild === item ? numberIn(list.getAttribute("start")) || null : null);

const item: AttrsOf = (element) => {
  const box = boxIn(element);
  if (box !== null) return being("check", () => ({ checked: box.matches("[checked], [aria-checked=true]") }))(element);
  const list = element.closest("ul, ol");
  if (list?.matches("ol") !== true) return being("bullet")(element);
  return being("ordered", () => ({ start: startIn(list, element.closest("li")) }))(element);
};

/** The attributes of an element, unless elements in it are blocks themselves. */
const unless =
  (inner: string, attrsOf: AttrsOf): AttrsOf =>
  (element) => element.querySelector(inner) === null && attrsOf(element);

const block = (tag: string, getAttrs: AttrsOf): TagParseRule => ({ tag, node: "textblock", getAttrs });

const heading: AttrsOf = being("heading", ({ localName }) => ({ level: Number(localName.slice(1)) }));

const languageOf = (element: HTMLElement): string => element.dataset.language ?? /\blanguage-(?<name>\S+)/u.exec(element.querySelector("code")?.className ?? "")?.groups?.name ?? "";

const code: AttrsOf = being("code", (element) => ({ language: languageOf(element) }));

/** A block of this editor, which says itself what it is. */
const own: AttrsOf = (element) => {
  const { dataset, localName } = element;
  const kind = KINDS.find((one) => one === dataset.kind);
  if (kind === undefined) return false;
  const level = /^h[1-6]$/u.test(localName) ? Number(localName.slice(1)) : 1;
  const start = numberIn(dataset.start) || null;
  return { depth: numberIn(dataset.depth), ...alignOf(element), ...shape(kind, { level, start, checked: dataset.checked === "true", language: dataset.language ?? "" }) };
};

const pending: AttrsOf = ({ dataset }) => ({ depth: numberIn(dataset.depth), intent: dataset.intent ?? "" });

const link: AttrsOf = (element) => {
  const href = String(element.getAttribute("href"));
  return LINK_PATTERN.test(href) && { href };
};

const colorIn = (color: string | undefined): string | undefined => DOC_COLORS.find((one) => one === color);

/** Reads what was copied from a web page, another app or a document. A link that is none is left out, and no id is read. */
export const clipboardParser: DOMParser = new DOMParser(schema, [
  { tag: "button, select, svg, textarea, input, [role=checkbox], [role=button], .back", ignore: true },
  { tag: "nav[data-kind=contents]", node: "contents", getAttrs: place, priority: 60 },
  { tag: "div[data-kind=pending]", node: "pending", getAttrs: pending },
  block("[data-block][data-kind]", own),
  block("h1, h2, h3, h4, h5, h6", heading),
  block("li > p:first-child", item),
  block("blockquote p", being("quote")),
  block("p", being("paragraph")),
  block("li", unless(":scope > p:first-child", item)),
  block("blockquote", unless("p", being("quote"))),
  block("pre", code),
  { tag: "hr", node: "divider", getAttrs: place },
  ...TABLE_RULES,
  { tag: "b[style*='font-weight:normal']", skip: true },
  { tag: "pre code", skip: true },
  { tag: "b, strong", mark: "bold" },
  { style: "font-weight", mark: "bold", getAttrs: (weight) => /bold|[6-9]00/u.test(weight) && null },
  { tag: "i, em", mark: "italic" },
  { style: "font-style=italic", mark: "italic" },
  { tag: "s, del, strike", mark: "strike" },
  { style: "text-decoration=line-through", mark: "strike" },
  { style: "text-decoration-line=line-through", mark: "strike" },
  { tag: "code, kbd, samp", mark: "code" },
  { tag: "a", mark: "link", getAttrs: link },
  { tag: "u", mark: "underline" },
  { tag: "mark", mark: "highlight", getAttrs: ({ dataset }) => ({ color: colorIn(dataset.color) ?? "yellow" }) },
  { tag: "span[data-color]", mark: "color", getAttrs: ({ dataset }) => colorIn(dataset.color) !== undefined && { color: dataset.color } },
  { tag: "sup[data-note]", mark: "footnote", getAttrs: ({ dataset }) => ({ note: dataset.note }) },
  { tag: "span[data-chip=date]", mark: "date", getAttrs: ({ dataset }) => DAY_PATTERN.test(String(dataset.day)) && { day: dataset.day } },
  { tag: "span[data-chip=mention]", mark: "mention", getAttrs: ({ dataset }) => ({ id: String(dataset.id) }) },
  { tag: "span[data-chip=pick]", mark: "pick", getAttrs: ({ dataset }) => ({ enum: String(dataset.enum), option: String(dataset.option) }) },
  { tag: "span[data-chip=tab]", mark: "tab", getAttrs: ({ dataset }) => ({ tab: String(dataset.tab) }) },
]);

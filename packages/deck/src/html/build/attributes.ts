import { type ElementKind, elementFault, slideFault, type SlideAttributes } from "../../elements/elements.js";
import type { ElementAttributes, LineEnd } from "../../properties/attributes.js";
import { cut, type Place } from "../faults/faults.js";
import type { TagNode } from "../source/nodes.js";
import { type HtmlMaking, refuse } from "./making.js";

const OF_ALL = ["id", "class", "style"];

/** Says something to a reader or a script, and nothing about the slide. */
const QUIET = /^(?:data-.+|aria-.+|role|title|tabindex|loading|decoding|xmlns)$/u;

/** What an element of words has beside the rest: a link leads somewhere. */
export const ofWords = ({ tag }: TagNode): readonly string[] => (tag === "a" ? ["href", "target", "rel"] : []);

const INSTEAD: Readonly<Record<string, string>> = {
  href: "A link goes around words, and not around a box: put the <a> in the element that holds the words",
  align: "Use text-align in style",
  bgcolor: "Use background in style",
  width: "Use width in style",
  height: "Use height in style",
  autoplay: 'Write start="auto"',
  controls: "Leave it out: a video has its own controls",
  muted: "Leave it out: a video is silent unless it has sound",
  srcset: "Use one src",
  hidden: "Leave the element out",
};

const unknownAttribute = (name: string, known: readonly string[]): string => {
  if (/^on/iu.test(name)) return `A slide runs no script, so ${name} is not kept. Leave it out`;
  return `There is no ${name} here. ${Object.hasOwn(INSTEAD, name) ? String(INSTEAD[name]) : `It takes ${[...OF_ALL, ...known].join(", ")}`}`;
};

/** Refuses each attribute that nothing reads. One that tells a slide nothing is left out, with a notice. */
export const reportAttributes = (making: HtmlMaking, { node, known }: { node: TagNode; known: readonly string[] }): void => {
  for (const name of node.attributes.keys()) {
    if (OF_ALL.includes(name) || known.includes(name)) continue;
    if (QUIET.test(name)) making.notices.add(`${name} is not kept on a slide and is left out.`);
    else refuse(making, { node, code: "attribute_unknown", property: name, reason: unknownAttribute(name, known) });
  }
};

/** How the text of an attribute is read, and which property it is. */
interface Reading {
  property: keyof ElementAttributes;
  read: (text: string) => unknown;
  /** What to say it takes, when that is not what the property takes. */
  allowed?: string;
}

const plain = (property: keyof ElementAttributes): Reading => ({ property, read: (text) => text });

const flag = (property: keyof ElementAttributes): Reading => ({ property, read: (text) => (text === "" || text === property || text === "true" ? true : text !== "false" && text) });

/** An empty one says that there is nothing to say. */
const ALT: Reading = { property: "alt", read: (text) => (text === "" ? undefined : text) };

const FILE = /^file:(.+)$/u;

const file = (property: "file" | "poster"): Reading => ({ property, read: (text) => FILE.exec(text)?.[1] ?? text, allowed: "file: and the id of a file, such as file:k3f9a" });

const END = /^(?<element>[\w-]+)(?:\.(?<side>top|right|bottom|left))?$/u;
const POINT = /^(?<x>-?\d{1,6}(?:\.\d{1,3})?), ?(?<y>-?\d{1,6}(?:\.\d{1,3})?)$/u;

const isSide = (side: string | undefined): side is "top" | "right" | "bottom" | "left" => side === "top" || side === "right" || side === "bottom" || side === "left";

/** An end that is no point names an element, which is refused when it is no id. */
const endOf = (text: string): LineEnd => {
  const point = POINT.exec(text)?.groups;
  if (point !== undefined) return { x: Number(point["x"]), y: Number(point["y"]) };
  const { element = text, side } = END.exec(text)?.groups ?? {};
  return isSide(side) ? { element, side } : { element };
};

const end = (property: "from" | "to"): Reading => ({ property, read: endOf, allowed: "the id of an element and the side to keep to, such as api.right, or a point such as 640,320" });

const OF_ELEMENTS: Readonly<Record<string, Reading>> = {
  step: { property: "step", read: Number },
  enter: plain("enter"),
  locked: flag("locked"),
  lang: plain("lang"),
  dir: plain("dir"),
};

const OF_KIND: Readonly<Record<ElementKind, Readonly<Record<string, Reading>>>> = {
  text: {},
  group: {},
  picture: { src: file("file"), alt: ALT, "crop-top": plain("crop-top"), "crop-right": plain("crop-right"), "crop-bottom": plain("crop-bottom"), "crop-left": plain("crop-left") },
  video: { src: file("file"), poster: file("poster"), alt: ALT, sound: flag("sound"), loop: flag("loop"), start: plain("start") },
  shape: { kind: plain("shape"), alt: ALT },
  line: { from: end("from"), to: end("to"), route: plain("route"), head: plain("head"), alt: ALT },
  chart: { alt: ALT },
  drawing: { "aria-label": ALT },
  frame: { page: plain("page"), alt: ALT },
};

/** What an element cannot be without, and why. */
const NEEDED: Partial<Record<ElementKind, Readonly<Record<string, string>>>> = {
  picture: { src: "Write src=\"file:<id>\" with the id of a file", alt: 'Write alt="what it shows", or alt="" when it only decorates' },
  video: { src: "Write src=\"file:<id>\" with the id of a file" },
  shape: { kind: "Write kind= with one of rect, rounded, ellipse, diamond, triangle, arrow, star, callout" },
  line: { from: "Write from= with the id of an element and a side, such as api.right, or a point such as 640,320", to: "Write to= with the id of an element and a side, such as db.left, or a point such as 640,320" },
  frame: { page: "Write page= with the pageId of a page" },
};

/** Refuses a file that the page does not have. */
export const missingFile = (making: HtmlMaking, { node, property, id, at }: { node: TagNode; property: string; id: string; at?: { place: Place } | undefined }): void => {
  const ids = [...making.files].map((one) => `file:${one}`);
  const known = ids.length === 0 ? "The page has no files: put the picture there first" : `There are: ${ids.slice(0, 30).join(", ")}`;
  refuse(making, { node, code: "file_none", property, at, reason: `${property} is "${cut(id)}", which is no file of the page. ${known}` });
};

interface Written {
  node: TagNode;
  kind: ElementKind;
}

/** Whether some properties are ones that an element of a kind may have. */
export const isOfKind = (kind: ElementKind, written: Record<string, unknown>): written is Record<string, unknown> & ElementAttributes =>
  Object.entries(written).every((one) => elementFault(kind, one) === undefined);

const isMissingFile = (files: ReadonlySet<string>, { file: id, poster = id }: ElementAttributes): boolean => poster !== undefined && !files.has(poster);

const refuseValue = (making: HtmlMaking, { node, name, text, allowed }: { node: TagNode; name: string; text: string; allowed: string }): void => {
  refuse(making, { node, code: "attribute_value", property: name, reason: `${name} is "${cut(text)}", and takes ${allowed}` });
};

const read = (making: HtmlMaking, { node, kind, name, text, reading }: Written & { name: string; text: string; reading: Reading }): ElementAttributes => {
  const value = reading.read(text);
  if (value === undefined) return {};
  const written = { [reading.property]: value };
  const fault = elementFault(kind, [reading.property, value]);
  if (fault !== undefined) refuseValue(making, { node, name, text, allowed: reading.allowed ?? fault.allowed });
  if (!isOfKind(kind, written)) return {};
  if (isMissingFile(making.files, written)) missingFile(making, { node, property: name, id: text });
  return written;
};

/** The properties that the attributes of an element stand for. */
export const attributesOf = (making: HtmlMaking, { node, kind, known }: Written & { known: readonly string[] }): ElementAttributes => {
  const readings = { ...OF_ELEMENTS, ...OF_KIND[kind] };
  reportAttributes(making, { node, known: [...Object.keys(readings), ...known] });
  for (const [name, reason] of Object.entries(NEEDED[kind] ?? {})) {
    if (!node.attributes.has(name)) refuse(making, { node, code: "attribute_missing", property: name, reason: `<${node.tag}> has no ${name}. ${reason}` });
  }
  const found: ElementAttributes = {};
  for (const [name, reading] of Object.entries(readings)) {
    const text = node.attributes.get(name)?.value;
    if (text !== undefined) Object.assign(found, read(making, { node, kind, name, text, reading }));
  }
  return found;
};

const OF_SLIDE = ["transition", "lang", "dir"] as const;

/** What an attribute says of a slide. A language and a direction are also those of what the slide is in. */
const saidOf = (node: TagNode | undefined, name: (typeof OF_SLIDE)[number]): string | undefined =>
  node?.attributes.get(name)?.value ?? (node === undefined || name === "transition" ? undefined : saidOf(node.parent, name));

const isOfSlide = (found: Record<string, string>): found is Record<string, string> & SlideAttributes => Object.entries(found).every(([name, text]) => slideFault(name, text) === undefined);

/** The properties that the attributes of a `<section>` stand for. */
export const slideAttributesOf = (making: HtmlMaking, node: TagNode): SlideAttributes => {
  reportAttributes(making, { node, known: OF_SLIDE });
  const found: Record<string, string> = {};
  for (const name of OF_SLIDE) {
    const text = saidOf(node, name);
    if (text !== undefined) found[name] = text;
  }
  if (isOfSlide(found)) return found;
  for (const [name, text] of Object.entries(found)) {
    const fault = slideFault(name, text);
    if (fault !== undefined) refuseValue(making, { node, name, text, allowed: fault.allowed });
  }
  return {};
};

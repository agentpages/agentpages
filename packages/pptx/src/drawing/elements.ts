import type { ConnectionSite, LaidOutElement, LaidOutImage, LaidOutLine, Placement, PptxNotice } from "../model/deck.js";
import type { Archive } from "../office/archive.js";
import type { Relationships } from "../office/relationships.js";
import { A, C, clean, emu, measure, tag } from "../office/xml.js";
import { chartOf } from "../chart/chart.js";
import { fillOf, strokeOf } from "./paint.js";
import { tableOf } from "./table.js";
import { body, type TextContext } from "./text.js";

export interface SlideParts {
  archive: Archive;
  links: Relationships;
  slide: string;
  number: number;
  notices: PptxNotice[];
}

interface DrawingContext extends SlideParts, TextContext {
  ids: ReadonlyMap<string, number>;
  key: string;
  name: string;
}

const PRESETS = { rect: "rect", rounded: "roundRect", ellipse: "ellipse", diamond: "diamond", triangle: "triangle", arrow: "rightArrow", star: "star5", callout: "wedgeRectCallout" };
const ROUTES = { straight: "straightConnector1", elbow: "bentConnector3", curve: "curvedConnector3" };

const transform = (item: LaidOutElement, flip: { flipH?: boolean | undefined; flipV?: boolean | undefined } = {}): string => {
  const { box: { x, y, width, height }, rotation = 0, kind } = item;
  const offset = { x: emu(x), y: emu(y) };
  const size = { cx: emu(measure(width, [0, Infinity])), cy: emu(measure(height, [0, Infinity])) };
  const child = kind === "group" ? tag("a:chOff", offset) + tag("a:chExt", size) : "";
  return tag(kind === "chart" || kind === "table" ? "p:xfrm" : "a:xfrm", {
    rot: Math.round(rotation % 360 * 60000), ...flip, $: tag("a:off", offset) + tag("a:ext", size) + child,
  });
};

const geometry = (prst: string, guides?: string): string => tag("a:prstGeom", { prst, $: tag("a:avLst", guides === undefined ? undefined : { $: guides }) });

const radius = ({ width, height }: Placement["box"]): string =>
  tag("a:gd", { name: "adj", fmla: `val ${String(Math.min(50000, Math.round(24 / Math.min(width, height) * 100000)))}` });

const fixed = (type: string, { name, extra }: { name: string; extra: string }): string =>
  tag(`p:nv${type}Pr`, { $: name + extra + "<p:nvPr/>" });

const connection = (context: DrawingContext, [end, binding]: ["start" | "end", ConnectionSite | undefined]): string => {
  if (binding === undefined) return "";
  const id = context.ids.get(binding.element);
  if (id === undefined) {
    context.loss(`Missing ${end} connection to ${binding.element}`);
    return "";
  }
  if (!Number.isInteger(binding.site) || binding.site < 0) throw new RangeError("Invalid connection site");
  return tag(end === "start" ? "a:stCxn" : "a:endCxn", { id, idx: binding.site });
};

const lineOf = (item: Placement & LaidOutLine, context: DrawingContext): string => {
  const { head, from, to, route, stroke } = item;
  const extra = tag("p:cNvCxnSpPr", { $: connection(context, ["start", from]) + connection(context, ["end", to]) });
  const arrow = (end: "start" | "end"): string => head === "both" || head === end ? "triangle" : "none";
  const ends = tag("a:headEnd", { type: arrow("start") }) + tag("a:tailEnd", { type: arrow("end") });
  const props = transform(item, { flipH: item.flipX, flipV: item.flipY }) + geometry(ROUTES[route]) + strokeOf(stroke, { ends });
  return tag("p:cxnSp", { $: fixed("CxnSp", { name: context.name, extra }) + tag("p:spPr", { $: props }) });
};

const percent = (share: number): number => Math.round(measure(share, [0, 1]) * 100000);

const source = ({ mediaType, bytes, kind, crop }: LaidOutImage, { key, loss, links, archive }: DrawingContext): string => {
  if (kind !== "picture") loss(`${kind} exported as a static picture`);
  const path = archive.media(`media/image${key}.${mediaType.slice(6)}`, { type: mediaType, data: bytes });
  const blip = tag("a:blip", { "r:embed": links.add("image", `../${path}`) });
  const rect = crop && { l: percent(crop.left), t: percent(crop.top), r: percent(crop.right), b: percent(crop.bottom) };
  if (rect && (rect.l + rect.r >= 100000 || rect.t + rect.b >= 100000)) throw new RangeError("Empty crop");
  return tag("p:blipFill", { $: blip + tag("a:srcRect", rect) + "<a:stretch><a:fillRect/></a:stretch>" });
};

const graphic = (item: Extract<LaidOutElement, { kind: "chart" | "table" }>, context: DrawingContext): string => {
  const table = item.kind === "table";
  const xml = table ? tableOf(item, context) : tag("c:chart", { "xmlns:c": C, "r:id": context.links.add("chart", chartOf(item, context)) });
  const data = tag("a:graphicData", { uri: table ? A.replace("/main", "/table") : C, $: xml });
  const props = fixed("GraphicFrame", { name: context.name, extra: "<p:cNvGraphicFramePr/>" });
  return tag("p:graphicFrame", { $: props + transform(item) + tag("a:graphic", { $: data }) });
};

const shapeOf = (item: Extract<LaidOutElement, { kind: "text" | "shape" }>, context: DrawingContext): string => {
  const { name, loss } = context;
  const extra = tag("p:cNvSpPr", { txBox: item.kind === "text" });
  const preset = item.kind === "text" ? "rect" : PRESETS[item.shape];
  const guides = preset === "roundRect" ? radius(item.box) : undefined;
  const look = fillOf(item.fill, loss) + strokeOf(item.stroke);
  const props = tag("p:spPr", { $: transform(item) + geometry(preset, guides) + look });
  const text = item.paragraphs === undefined ? "" : tag("p:txBody", { $: body({ ...item, paragraphs: item.paragraphs }, context) });
  return tag("p:sp", { $: fixed("Sp", { name, extra }) + props + text });
};

const drawing = (item: LaidOutElement, context: DrawingContext): string => {
  const { name } = context;
  if (item.kind === "line") return lineOf(item, context);
  if (item.kind === "chart" || item.kind === "table") return graphic(item, context);
  if (item.kind === "text" || item.kind === "shape") return shapeOf(item, context);
  if (item.kind === "group") {
    const props = fixed("GrpSp", { name, extra: "<p:cNvGrpSpPr/>" }) + tag("p:grpSpPr", { $: transform(item) });
    return tag("p:grpSp", { $: props + item.children.map((child) => draw(child, context)).join("") });
  }
  const props = tag("p:spPr", { $: transform(item) + geometry("rect") + strokeOf(item.stroke) });
  return tag("p:pic", { $: fixed("Pic", { name, extra: "<p:cNvPicPr/>" }) + source(item, context) + props });
};

const draw = (item: LaidOutElement, context: SlideParts & Pick<DrawingContext, "ids">): string => {
  const { slide, notices, ids, number } = context;
  const loss = (what: string): void => { notices.push({ slide, element: item.id, loss: what }); };
  item.unsupported?.forEach(loss);
  const id = ids.get(item.id);
  const name = tag("p:cNvPr", { id, name: clean(item.id, loss), descr: clean(item.alt ?? "", loss) });
  return drawing(item, { ...context, key: `${String(number)}-${String(id)}`, name, loss });
};

export const tree = (children = ""): string => tag("p:spTree", {
  $: fixed("GrpSp", { name: '<p:cNvPr id="1" name=""/>', extra: "<p:cNvGrpSpPr/>" }) + "<p:grpSpPr/>" + children,
});

export const elementsOf = (elements: readonly LaidOutElement[], parts: SlideParts): string => {
  const ids = new Map<string, number>();
  const register = (item: LaidOutElement): void => {
    if (ids.has(item.id)) throw new TypeError(`Duplicate element ${item.id}`);
    ids.set(item.id, ids.size + 2);
    if (item.kind === "group") item.children.forEach(register);
  };
  elements.forEach(register);
  return tree(elements.map((item) => draw(item, { ...parts, ids })).join(""));
};

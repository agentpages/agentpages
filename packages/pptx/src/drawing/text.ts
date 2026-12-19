import type { Paragraph, TextFrame, TextRun } from "../model/deck.js";
import type { Relationships } from "../office/relationships.js";
import { clean, emu, escapeXml, type Loss, measure, tag } from "../office/xml.js";
import { solid } from "./paint.js";

export interface TextContext {
  links: Relationships;
  loss: Loss;
}

const link = (href: string, { links, loss }: TextContext): string => {
  if (!/^(?:https?:\/\/|mailto:)\S+$/iu.test(href) || /\p{Cc}/u.test(href) || !URL.canParse(href)) {
    loss("Removed unsafe or invalid link");
    return "";
  }
  return tag("a:hlinkClick", { "r:id": links.add("hyperlink", new URL(href).href) });
};

const baseline = { super: 30000, sub: -25000 };

const tracking = (value?: number): number | undefined => value === undefined ? undefined : measure(Math.round(value * 75), [-400000, 400000]);

const properties = (run: TextRun, context: TextContext): string => {
  const { font = "+mn-lt", size, color = "dk1", href, underline = href !== undefined, script } = run;
  return tag("a:rPr", {
    sz: measure(Math.round(size * 75), [100, 400000]),
    spc: tracking(run.letterSpacing),
    b: run.bold, i: run.italic, u: underline ? "sng" : "none",
    strike: run.strike === true ? "sngStrike" : "noStrike", baseline: script && baseline[script],
    $: solid(color) + tag("a:latin", { typeface: clean(font, context.loss) }) + (href === undefined ? "" : link(href, context)),
  });
};

const words = (run: TextRun, context: TextContext): string => {
  const props = properties(run, context);
  return clean(run.text, context.loss).split(/\r\n?|\n/u).map((line) =>
    line === "" ? "" : tag("a:r", { $: props + tag("a:t", { $: escapeXml(line) }) })).join("<a:br/>");
};

const spacing = (value: Paragraph["lineSpacing"]): string => {
  if (value === undefined) return "";
  const space = "px" in value
    ? tag("a:spcPts", { val: measure(Math.round(value.px * 75), [0, 158400]) })
    : tag("a:spcPct", { val: measure(Math.round(value.multiple * 100000), [0, 13200000]) });
  return tag("a:lnSpc", { $: space });
};

const alignment = { left: "l", center: "ctr", right: "r", justify: "just" };

const paragraph = ({ runs, list, align = "left", lineSpacing }: Paragraph, context: TextContext): string => {
  const algn = alignment[align];
  const leading = spacing(lineSpacing);
  let start = tag("a:pPr", { algn, $: leading + "<a:buNone/>" });
  if (list !== undefined) {
    const { depth, isOrdered } = list;
    if (!Number.isInteger(depth) || depth < 0) throw new RangeError("Invalid list depth");
    if (depth > 8) context.loss("List depth limited to nine levels");
    const bullet = isOrdered ? '<a:buAutoNum type="arabicPeriod"/>' : '<a:buChar char="•"/>';
    const lvl = Math.min(depth, 8);
    start = tag("a:pPr", { algn, lvl, marL: emu(list.marginLeft ?? 24 * (lvl + 1)), indent: emu(-24), $: leading + bullet });
  }
  return tag("a:p", { $: start + runs.map((run) => words(run, context)).join("") });
};

export const anchors = { top: "t", middle: "ctr", bottom: "b" };

interface TextBody extends TextFrame {
  paragraphs: readonly Paragraph[];
  wrap?: boolean | undefined;
}

const inset = (value = 0): number => emu(value);

const written = (paragraphs: readonly Paragraph[], context: TextContext): string =>
  "<a:lstStyle/>" + (paragraphs.length === 0 ? "<a:p/>" : paragraphs.map((p) => paragraph(p, context)).join(""));

/** The text of a table cell. The cell itself has the insets and the anchor. */
export const cellBody = (paragraphs: readonly Paragraph[], context: TextContext): string => "<a:bodyPr/>" + written(paragraphs, context);

export const body = ({ paragraphs, insets = {}, anchor = "top", wrap = true }: TextBody, context: TextContext): string => {
  const props = tag("a:bodyPr", {
    lIns: inset(insets.left), tIns: inset(insets.top), rIns: inset(insets.right), bIns: inset(insets.bottom),
    anchor: anchors[anchor], wrap: wrap ? "square" : "none", $: "<a:noAutofit/>",
  });
  return props + written(paragraphs, context);
};

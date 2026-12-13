import type { Paragraph, TextRun } from "../model/deck.js";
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

const properties = (run: TextRun, context: TextContext): string => {
  const { font = "+mn-lt", size, color = "dk1", href, underline = href !== undefined, script } = run;
  return tag("a:rPr", {
    sz: measure(Math.round(size * 75), [100, 400000]),
    b: run.bold, i: run.italic, u: underline ? "sng" : "none",
    strike: run.strike === true ? "sngStrike" : "noStrike", baseline: script && baseline[script],
    $: solid(color) + tag("a:latin", { typeface: clean(font, context.loss) }) + (href === undefined ? "" : link(href, context)),
  });
};

const words = (run: TextRun, context: TextContext): string => {
  const props = properties(run, context);
  return clean(run.text, context.loss).split(/\r\n?|\n/u).map((line) =>
    tag("a:r", { $: props + tag("a:t", { $: escapeXml(line) }) })).join("<a:br/>");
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
    const { depth, kind } = list;
    if (!Number.isInteger(depth) || depth < 0) throw new RangeError("Invalid list depth");
    if (depth > 8) context.loss("List depth limited to nine levels");
    const bullet = kind === "bullet" ? '<a:buChar char="•"/>' : '<a:buAutoNum type="arabicPeriod"/>';
    const lvl = Math.min(depth, 8);
    start = tag("a:pPr", { algn, lvl, marL: emu(24 * (lvl + 1)), indent: emu(-24), $: leading + bullet });
  }
  return tag("a:p", { $: start + runs.map((run) => words(run, context)).join("") });
};

export const body = (paragraphs: readonly Paragraph[], context: TextContext): string =>
  '<a:bodyPr lIns="0" tIns="0" rIns="0" bIns="0"><a:noAutofit/></a:bodyPr><a:lstStyle/>' +
  (paragraphs.length === 0 ? "<a:p/>" : paragraphs.map((p) => paragraph(p, context)).join(""));

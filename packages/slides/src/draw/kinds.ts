import { type ElementKind, lookOfElement, type SlideElement, type SlideWords, type Style, TAG_OF_KIND, type Theme, themedKindOf } from "@agentpages/deck";
import { make, makeNamed, makeSvg } from "../dom/make.js";
import { itemsOf, rowsOf } from "./blocks.js";
import { drawChart } from "./chart/chart.js";
import { drawingOf } from "./drawing.js";
import { lineOf } from "./line.js";
import { drawPicture, drawVideo } from "./media.js";
import type { Draw, Drawing } from "./source.js";
import { strokeOf } from "./stroke.js";
import { wordsOf } from "./words.js";

/** Words stand in a flex group as one. A text that holds none is still a line high. */
const lineOfWords = (words: readonly SlideWords[], { display }: Style): Node[] => {
  const shown = wordsOf(words);
  if (shown.length === 0) return [make("br")];
  return display === "flex" || display === "grid" ? [make("span", { children: shown })] : shown;
};

const heldBy = (one: SlideElement, { theme, contents, elements }: Drawing): Node[] => {
  const content = contents.get(one.id);
  if (content === undefined) return elements(one.children);
  if ("words" in content) return lineOfWords(content.words, lookOfElement(theme, one));
  if ("items" in content) return itemsOf(content.items);
  return "rows" in content ? [rowsOf(theme, content.rows)] : [];
};

/** The tag of an element, so that what the theme says of its kind is said of it. */
const tagOf = (one: SlideElement): string => {
  const themed = themedKindOf(one);
  return themed === undefined ? "div" : TAG_OF_KIND[themed];
};

const drawHolder: Draw = (one, drawing) => makeNamed(tagOf(one), { children: heldBy(one, drawing) });

const drawLine: Draw = (one, { theme, late }) => {
  const line = makeNamed("line");
  const stroke = strokeOf(lookOfElement(theme, one)["border-top"]);
  late.push(({ boxOf, originOf }) => {
    const drawn = lineOf({ attributes: one.attributes, stroke, origin: originOf(line), boxOf });
    line.replaceChildren(makeSvg("svg", { attributes: { width: 1, height: 1 }, children: drawn === undefined ? [] : [drawn] }));
  });
  return line;
};

/** What a chart or a drawing holds as text. */
const sourceOf = (id: string, { contents }: Drawing): string => {
  const content = contents.get(id) ?? { csv: "" };
  if ("csv" in content) return content.csv;
  return "svg" in content ? content.svg : "";
};

const drawChartOf: Draw = ({ id, attributes }, drawing) => {
  const chart = makeNamed("chart");
  const csv = sourceOf(id, drawing);
  drawing.late.push(() => {
    drawChart(chart, { csv, attributes, theme: drawing.theme });
  });
  return chart;
};

/** A page in a page: its name, as the view does not open it. */
const drawFrame = (one: SlideElement, theme: Theme): HTMLElement => {
  const name = make("span", { children: [one.attributes.alt ?? "Another page"] });
  const frame = make("div", { attributes: { class: "missing" }, children: [name] });
  for (const [property, value] of Object.entries(theme.kinds.frame ?? {})) frame.style.setProperty(property, value);
  return frame;
};

export const DRAWS: Readonly<Record<ElementKind, Draw>> = {
  text: drawHolder,
  group: drawHolder,
  shape: drawHolder,
  picture: drawPicture,
  video: drawVideo,
  line: drawLine,
  chart: drawChartOf,
  drawing: ({ id }, drawing) => drawingOf(sourceOf(id, drawing)),
  frame: (one, { theme }) => drawFrame(one, theme),
};

import { chartOf } from "./chart.js";
import { csvOf } from "./csv.js";
import { drawingOf } from "./svg.js";

/** The languages of code that a document shows drawn, as well as its source. */
export const VISUAL_LANGUAGES = ["chart", "svg", "csv", "latex", "mermaid", "markdown"] as const;

export type VisualLanguage = (typeof VISUAL_LANGUAGES)[number];

export const isVisual = (language: unknown): language is VisualLanguage => VISUAL_LANGUAGES.some((visual) => visual === language);

/** The kinds of diagram that Mermaid draws, as the first word of one. */
const DIAGRAMS =
  /^(?:graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|stateDiagram-v2|erDiagram|journey|gantt|pie|quadrantChart|requirementDiagram|gitGraph|mindmap|timeline|sankey-beta|xychart-beta|block-beta|packet-beta|kanban|architecture-beta|radar-beta|C4Context|C4Container|C4Component)\b/u;

const diagramErrors = (source: string): string[] => {
  const first = source.replace(/^---\n[\s\S]*?\n---\n/u, "").split("\n").map((line) => line.trim()).find((line) => line !== "" && !line.startsWith("%%")) ?? "";
  return DIAGRAMS.test(first) ? [] : [`The first line names no kind of diagram, such as \`flowchart LR\` or \`sequenceDiagram\`: "${first}".`];
};

const braceErrors = (source: string): string[] => {
  let depth = 0;
  for (const [at, letter] of source.replaceAll(/\\./gsu, "  ").split("").entries()) {
    if (letter === "{") depth += 1;
    else if (letter === "}") depth -= 1;
    if (depth < 0) return [`A } at letter ${String(at + 1)} closes no {.`];
  }
  return depth > 0 ? [`${String(depth)} { ${depth === 1 ? "is" : "are"} never closed.`] : [];
};

const environmentErrors = (source: string): string[] => {
  const open: string[] = [];
  for (const [, side, matched] of source.matchAll(/\\(begin|end)\{([^}]*)\}/gu)) {
    const name = String(matched);
    if (side === "begin") open.push(name);
    else if (open.pop() !== name) return [`\\end{${name}} closes no \\begin{${name}}.`];
  }
  return open.map((name) => `\\begin{${name}} is never ended.`);
};

const formulaErrors = (source: string): string[] => [
  ...(/(?<!\\)\$/u.test(source) ? ["Write the formula without $ around it: the block is one formula, shown on its own line."] : []),
  ...braceErrors(source),
  ...environmentErrors(source),
];

const gridErrors = (source: string): string[] => {
  const read = csvOf(source);
  if ("error" in read) return [read.error];
  const [width] = read.rows.map((row) => row.length);
  return read.rows.flatMap((row, at) => (row.length === width ? [] : [`Line ${String(at + 1)} has ${String(row.length)} values, the first ${String(width)}.`]));
};

const errorsOf = (checked: { ok: unknown } | { errors: string[] }): string[] => ("errors" in checked ? checked.errors : []);

const CHECKS: Record<VisualLanguage, (source: string) => string[]> = {
  chart: (source) => errorsOf(chartOf(source)),
  svg: (source) => errorsOf(drawingOf(source)),
  csv: gridErrors,
  latex: formulaErrors,
  mermaid: diagramErrors,
  markdown: () => [],
};

/** What is wrong with the source of a visual, so that it would not be drawn. Empty when nothing is. */
export const visualErrors = (language: VisualLanguage, source: string): string[] => CHECKS[language](source);

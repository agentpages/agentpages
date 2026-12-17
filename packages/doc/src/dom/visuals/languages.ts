/** The languages a person picks from for code, with the name each goes by. Visuals come last. */
export const LANGUAGES: readonly [string, string][] = [
  ["", "Plain text"],
  ["ts", "TypeScript"],
  ["js", "JavaScript"],
  ["python", "Python"],
  ["json", "JSON"],
  ["html", "HTML"],
  ["css", "CSS"],
  ["sql", "SQL"],
  ["bash", "Shell"],
  ["go", "Go"],
  ["rust", "Rust"],
  ["java", "Java"],
  ["c", "C"],
  ["yaml", "YAML"],
  ["chart", "Chart"],
  ["svg", "Drawing (SVG)"],
  ["latex", "Formula (LaTeX)"],
  ["mermaid", "Diagram (Mermaid)"],
  ["csv", "Data grid (CSV)"],
  ["markdown", "Markdown, shown"],
];

/** What a new visual of each language starts as, for a person to change. */
export const STARTERS: Record<string, string> = {
  chart: '{"mark": "bar", "x": "Month", "y": ["Sales"]}\n\nMonth,Sales\nJan,10\nFeb,14\nMar,12',
  svg: '<svg viewBox="0 0 240 80" xmlns="http://www.w3.org/2000/svg">\n  <rect x="4" y="4" width="232" height="72" rx="12" fill="none" stroke="currentColor"/>\n  <text id="label" x="120" y="46" text-anchor="middle" fill="currentColor">A label</text>\n</svg>',
  latex: String.raw`e^{i\pi} + 1 = 0`,
  mermaid: "flowchart LR\n  A[Start] --> B[Finish]",
  csv: "Name,Count\nApples,3\nPears,5",
  markdown: "# A heading\n\nSome *words*, and a list:\n\n- one\n- two",
};

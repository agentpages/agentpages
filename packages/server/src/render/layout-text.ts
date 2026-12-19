import { type AtEdges, type LaidOut, type LayoutFinding, MAX_INSPECTED, type PartReport } from "@agentpages/protocol";
import type { LayoutReport } from "./layout.js";

const sized = ({ width, height }: { width: number; height: number }): string => `${width}x${height}`;

const placed = ({ id, box }: LaidOut): string => `${id} (${sized(box)} at ${box.x},${box.y})`;

const atEdges = (edges: AtEdges, where: string): string => Object.entries(edges).map(([side, px]) => `${px} px ${where} the ${side} edge`).join(" and ");

type AtEdge = Extract<LayoutFinding, { kind: "off_canvas" | "near_edge" }>;

const isAtEdge = (finding: LayoutFinding): finding is AtEdge => finding.kind === "off_canvas" || finding.kind === "near_edge";

const adviceAtEdge = (finding: AtEdge): string =>
  finding.kind === "off_canvas"
    ? `${atEdges(finding.past, "past")} of the slide. Move it in, or make it smaller.`
    : `its words are ${atEdges(finding.gap, "from")} of the slide, which looks like a mistake. Move it in as far as the rest, or give the slide padding.`;

/** What is wrong, and what would mend it. */
const adviceOn = (finding: LayoutFinding): string => {
  if (isAtEdge(finding)) return adviceAtEdge(finding);
  switch (finding.kind) {
    case "overflow":
      return `what it holds needs ${sized(finding.content)}. Enlarge the box, cut words or lower the font-size.`;
    case "overlap":
      return `they share ${finding.area} square px, which hides words. Move or shrink one.`;
    case "touching":
      return `only ${finding.gap} px between their words, which read as one. Add a gap, or shrink one.`;
    case "contrast":
      return `${finding.color} on ${finding.behind} has a ratio of ${finding.ratio}. Change a colour until it is ${finding.least} or more.`;
    case "small_text":
      return `${finding.size} px is too small to read from afar. Use ${finding.least} px or more.`;
    case "empty":
      return "it has no words. Write some, or delete it.";
  }
  return finding;
};

const linesOf = ({ part, findings, truncated }: PartReport): string[] => [
  ...findings.map((finding) => `${part}: ${finding.elements.map(placed).join(" and ")} ${finding.kind}: ${adviceOn(finding)}`),
  ...(truncated ? [`${part}: there is more. Mend these first.`] : []),
];

interface Edited {
  /** The commit that the edit is. */
  seq: number;
  /** The slides that were to be looked at. */
  slides: readonly string[];
}

/** What an agent reads of the slides that it changed: what looks wrong, or why nobody looked. Nothing when all is well. */
export const layoutText = (report: LayoutReport, { seq, slides }: Edited): string | undefined => {
  if ("message" in report) return report.message;
  const unseen = slides.length > MAX_INSPECTED ? [`Only the first ${MAX_INSPECTED} of ${slides.length} slides were checked.`] : [];
  const lines = [...report.reports.flatMap(linesOf), ...unseen];
  const later = report.seq > seq ? ", which is later than this edit: somebody changed the page in between" : "";
  return lines.length === 0 ? undefined : [`Checked at seq ${report.seq}${later}.`, ...lines].join("\n");
};

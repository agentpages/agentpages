import { DOC_COLORS, type DocColor } from "@agentpages/protocol";
import { HighlightColor } from "docx";

/** Each colour of a document as Word has it: for text, behind words, and behind a cell. */
const COLORS: Record<DocColor, { text: string; highlight: (typeof HighlightColor)[keyof typeof HighlightColor]; fill: string }> = {
  red: { text: "C5221F", highlight: HighlightColor.RED, fill: "FCE8E6" },
  orange: { text: "E37400", highlight: HighlightColor.DARK_YELLOW, fill: "FEEFE3" },
  yellow: { text: "B06000", highlight: HighlightColor.YELLOW, fill: "FEF7E0" },
  green: { text: "188038", highlight: HighlightColor.GREEN, fill: "E6F4EA" },
  blue: { text: "1967D2", highlight: HighlightColor.CYAN, fill: "E8F0FE" },
  purple: { text: "8430CE", highlight: HighlightColor.MAGENTA, fill: "F3E8FD" },
  gray: { text: "5F6368", highlight: HighlightColor.LIGHT_GRAY, fill: "F1F3F4" },
};

type Shades = (typeof COLORS)[DocColor];

/** The shades of a colour that a mark or a cell holds. */
export const shadesOf = (value: unknown): Shades | undefined => {
  const color = DOC_COLORS.find((one) => one === value);
  return color === undefined ? undefined : COLORS[color];
};

/** Each highlight of Word as the nearest colour of a document. */
export const WORD_HIGHLIGHTS: Readonly<Record<string, DocColor>> = {
  yellow: "yellow",
  darkYellow: "orange",
  green: "green",
  darkGreen: "green",
  cyan: "blue",
  blue: "blue",
  darkBlue: "blue",
  darkCyan: "blue",
  magenta: "purple",
  darkMagenta: "purple",
  red: "red",
  darkRed: "red",
  lightGray: "gray",
  darkGray: "gray",
  black: "gray",
};

const BLACK = "000000" as const;

const channelsOf = (hex: string): number[] => [0, 2, 4].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));

const distance = (one: string, other: string): number => {
  const [mine, theirs] = [channelsOf(one), channelsOf(other)];
  return mine.map((channel, at) => (channel - (theirs[at] ?? 0)) ** 2).reduce((sum, square) => sum + square, 0);
};

const textOf = (color: DocColor | typeof BLACK): string => (color === BLACK ? BLACK : COLORS[color].text);

/** The colour of a document nearest to a colour of Word's text, or none when black is nearer. */
export const nearestColor = (hex: string): DocColor | undefined => {
  const [nearest] = [BLACK, ...DOC_COLORS].toSorted((one, other) => distance(hex, textOf(one)) - distance(hex, textOf(other)));
  return nearest === BLACK ? undefined : nearest;
};

export type ThemeColor = "dk1" | "lt1" | "dk2" | "lt2" | "accent1" | "accent2" | "accent3" | "accent4" | "accent5" | "accent6" | "hlink" | "folHlink";

export type Ink = ThemeColor | `#${string}`;

export type Fill = Ink | (({ gradient: "linear"; angle: number } | { gradient: "radial" }) & {
  stops: readonly [Ink, Ink, ...Ink[]];
});

export type Edge = "left" | "top" | "right" | "bottom";

export interface Pen {
  width: number;
  color: Ink;
  style?: "solid" | "dashed" | "dotted";
}

export interface TextRun {
  text: string;
  size: number;
  letterSpacing?: number;
  font?: string;
  color?: Ink;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  script?: "super" | "sub";
  href?: string;
}

export interface Paragraph {
  runs: readonly TextRun[];
  align?: "left" | "center" | "right" | "justify";
  lineSpacing?: { px: number } | { multiple: number };
  list?: { kind: "bullet" | "number"; depth: number; marginLeft?: number };
}

/** The distances from the edges of a text box or cell to its text, in slide pixels. */
export interface TextFrame {
  insets?: Partial<Record<Edge, number>>;
  anchor?: "top" | "middle" | "bottom";
}

export interface LaidOutCell extends TextFrame {
  paragraphs: readonly Paragraph[];
  colspan?: number;
  rowspan?: number;
  fill?: Fill;
  borders?: Partial<Record<Edge, Pen>>;
}

export interface TableRow {
  height: number;
  cells: readonly LaidOutCell[];
}

export interface LaidOutTable {
  kind: "table";
  widths: readonly [number, ...number[]];
  rows: readonly [TableRow, ...TableRow[]];
}

export interface ChartSeries {
  name: string;
  values: readonly (number | null)[];
  color: Ink;
}

export interface LaidOutChart {
  kind: "chart";
  mark: "bar" | "line" | "area" | "point";
  title?: string;
  stacked?: boolean;
  labels?: boolean;
  axis?: boolean;
  range?: readonly [number, number];
  category: string;
  categories: readonly [string, ...string[]];
  series: readonly [ChartSeries, ...ChartSeries[]];
}

export interface LaidOutImage {
  kind: "picture" | "drawing" | "frame" | "video";
  bytes: Uint8Array;
  mediaType: "image/png" | "image/jpeg" | "image/gif";
  crop?: Record<Edge, number>;
  alt: string;
  stroke?: Pen;
}

export interface ConnectionSite {
  element: string;
  site: number;
}

export interface LaidOutLine {
  kind: "line";
  route: "straight" | "elbow" | "curve";
  head: "none" | "start" | "end" | "both";
  stroke: Pen;
  flipX?: boolean;
  flipY?: boolean;
  from?: ConnectionSite;
  to?: ConnectionSite;
}

export type ShapePreset = "rect" | "rounded" | "ellipse" | "diamond" | "triangle" | "arrow" | "star" | "callout";

export type TextShape = TextFrame & { fill?: Fill; stroke?: Pen; wrap?: boolean } & (
  | { kind: "text"; paragraphs: readonly Paragraph[] }
  | { kind: "shape"; shape: ShapePreset; paragraphs?: readonly Paragraph[] }
);

export interface Placement {
  id: string;
  box: { x: number; y: number; width: number; height: number };
  rotation?: number;
  alt?: string;
  unsupported?: readonly string[];
}

/** In paint order, with boxes in slide coordinates before rotation. */
export type LaidOutElement = Placement & (TextShape | LaidOutImage | LaidOutLine | LaidOutTable | LaidOutChart | { kind: "group"; children: readonly LaidOutElement[] });

export interface LaidOutSlide {
  id: string;
  elements: readonly LaidOutElement[];
  notes?: string;
  skipped?: boolean;
  transition?: "none" | "fade" | "push" | "move";
  background?: Fill;
  unsupported?: readonly string[];
}

/** All lengths are CSS pixels and rotations are clockwise degrees. */
export interface LaidOutDeck {
  width: number;
  height: number;
  theme: { colors: Record<ThemeColor, `#${string}`>; fonts: { heading: string; body: string } };
  slides: readonly LaidOutSlide[];
}

export interface PptxNotice {
  slide: string;
  element: string | null;
  loss: string;
}

export interface PowerPointFile {
  bytes: Uint8Array;
  notices: PptxNotice[];
}

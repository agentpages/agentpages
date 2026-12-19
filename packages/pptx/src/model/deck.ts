export type ThemeColor = "dk1" | "lt1" | "dk2" | "lt2" | "accent1" | "accent2" | "accent3" | "accent4" | "accent5" | "accent6" | "hlink" | "folHlink";

export type Ink = ThemeColor | `#${string}`;

/** A gradient goes along its angle, in degrees clockwise from the right, or from the middle when it has none. */
export type Fill = Ink | { angle?: number | undefined; stops: readonly [Ink, Ink, ...Ink[]] };

export type PptxSide = "left" | "top" | "right" | "bottom";

export interface Pen {
  width: number;
  color: Ink;
  style?: "solid" | "dashed" | "dotted" | undefined;
}

export interface TextRun {
  text: string;
  size: number;
  letterSpacing?: number | undefined;
  font?: string | undefined;
  color?: Ink | undefined;
  bold?: boolean | undefined;
  italic?: boolean | undefined;
  underline?: boolean | undefined;
  strike?: boolean | undefined;
  script?: "super" | "sub" | undefined;
  href?: string | undefined;
}

export interface Paragraph {
  runs: readonly TextRun[];
  align?: "left" | "center" | "right" | "justify" | undefined;
  lineSpacing?: { px: number } | { multiple: number } | undefined;
  list?: { isOrdered: boolean; depth: number; marginLeft?: number | undefined } | undefined;
}

/** The distances from the edges of a text box or cell to its text, in slide pixels. */
export interface TextFrame {
  insets?: Partial<Record<PptxSide, number>> | undefined;
  anchor?: "top" | "middle" | "bottom" | undefined;
}

export interface LaidOutCell extends TextFrame {
  paragraphs: readonly Paragraph[];
  colspan?: number | undefined;
  rowspan?: number | undefined;
  fill?: Fill | undefined;
  borders?: Partial<Record<PptxSide, Pen>> | undefined;
}

export interface TableRow {
  height: number;
  cells: readonly LaidOutCell[];
}

export interface LaidOutTable {
  kind: "table";
  widths: readonly number[];
  rows: readonly TableRow[];
}

export interface ChartSeries {
  name: string;
  values: readonly (number | null)[];
  color: Ink;
}

export interface LaidOutChart {
  kind: "chart";
  mark: "bar" | "line" | "area" | "point";
  title?: string | undefined;
  stacked?: boolean | undefined;
  labels?: boolean | undefined;
  axis?: boolean | undefined;
  range?: readonly [number, number] | undefined;
  category: string;
  categories: readonly string[];
  series: readonly ChartSeries[];
}

export interface LaidOutImage {
  kind: "picture" | "drawing" | "frame" | "video";
  bytes: Uint8Array;
  mediaType: "image/png" | "image/jpeg" | "image/gif";
  crop?: Record<PptxSide, number> | undefined;
  stroke?: Pen | undefined;
}

export interface ConnectionSite {
  element: string;
  site: number;
}

export interface LaidOutLine {
  kind: "line";
  route: "straight" | "elbow" | "curve";
  head?: "none" | "start" | "end" | "both" | undefined;
  stroke: Pen;
  flipX?: boolean | undefined;
  flipY?: boolean | undefined;
  from?: ConnectionSite | undefined;
  to?: ConnectionSite | undefined;
}

export type ShapePreset = "rect" | "rounded" | "ellipse" | "diamond" | "triangle" | "arrow" | "star" | "callout";

export type TextShape = TextFrame & { fill?: Fill | undefined; stroke?: Pen | undefined; wrap?: boolean | undefined } & (
  | { kind: "text"; paragraphs: readonly Paragraph[] }
  | { kind: "shape"; shape: ShapePreset; paragraphs?: readonly Paragraph[] | undefined }
);

export interface Placement {
  id: string;
  box: { x: number; y: number; width: number; height: number };
  rotation?: number | undefined;
  alt?: string | undefined;
  unsupported?: readonly string[] | undefined;
}

/** In paint order, with boxes in slide coordinates before rotation. */
export type LaidOutElement = Placement & (TextShape | LaidOutImage | LaidOutLine | LaidOutTable | LaidOutChart | { kind: "group"; children: readonly LaidOutElement[] });

export interface LaidOutSlide {
  id: string;
  elements: readonly LaidOutElement[];
  notes?: string | undefined;
  skipped?: boolean | undefined;
  transition?: "none" | "fade" | "push" | "move" | undefined;
  background?: Fill | undefined;
  unsupported?: readonly string[] | undefined;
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

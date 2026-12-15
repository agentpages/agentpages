import { DOC_COLORS, type DocColor } from "@agentpages/protocol";
import { nearestColor } from "./colors.js";

const RUN = /<w:r\b[^>]*>.*?<\/w:r>/gsu;
const COLOR = /<w:color w:val="([0-9A-Fa-f]{6})"/u;

/** The style that marks words of a colour for the style map. */
export const colorStyle = (color: DocColor): string => `AgentpagesColor${color}`;

/** The definitions of the styles of colours, for the styles of a Word file. */
export const COLOR_STYLES: string = DOC_COLORS.map((color) => `<w:style w:type="character" w:styleId="${colorStyle(color)}"><w:name w:val="${colorStyle(color)}"/></w:style>`).join("");

const styled = (run: string, color: DocColor): string =>
  run.replace(/<w:rStyle\b[^>]*\/>/u, "").replace("<w:rPr>", `<w:rPr><w:rStyle w:val="${colorStyle(color)}"/>`);

const runColored = (run: string): string => {
  const hex = COLOR.exec(run)?.[1];
  const color = hex === undefined ? undefined : nearestColor(hex);
  return color === undefined ? run : styled(run, color);
};

/** Words in a colour of Word given the style of the nearest colour of a document. */
export const colorsMarked = (xml: string): string => xml.replaceAll(RUN, runColored);

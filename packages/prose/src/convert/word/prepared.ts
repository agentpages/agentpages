import JSZip from "jszip";
import { COLOR_STYLES, colorsMarked } from "./colored.js";

/** The style that marks a divider for the style map. */
export const DIVIDER_STYLE = "AgentpagesDivider";

const DOCUMENT = "word/document.xml";
const STYLES = "word/styles.xml";
const DEFINED = `<w:style w:type="paragraph" w:styleId="${DIVIDER_STYLE}"><w:name w:val="${DIVIDER_STYLE}"/></w:style>${COLOR_STYLES}</w:styles>`;
const PARAGRAPH = /<w:p\b[^>]*?(?:\/>|>.*?<\/w:p>)/gsu;
const DIVIDER = `<w:p><w:pPr><w:pStyle w:val="${DIVIDER_STYLE}"/></w:pPr></w:p>`;

const isRule = (paragraph: string): boolean => paragraph.includes('o:hr="t"');

const isBottomBorder = (paragraph: string): boolean =>
  /<w:pBdr>.*?<w:bottom\b/su.test(paragraph) && !/<w:t[\s>]/u.test(paragraph) && !/<w:br\b[^>]*w:type="page"/u.test(paragraph);

const marked = async (zip: JSZip, [name, mark]: [string, (xml: string) => string]): Promise<void> => {
  const xml = await zip.file(name)?.async("string");
  if (xml !== undefined) zip.file(name, mark(xml));
};

const dividersMarked = (xml: string): string =>
  xml.replaceAll(PARAGRAPH, (paragraph) => (isRule(paragraph) || isBottomBorder(paragraph) ? DIVIDER : paragraph));

/** A Word file whose rules and empty paragraphs with a line under them have the divider style, and words in colour the style of theirs. */
export const prepared = async (blob: Uint8Array): Promise<Buffer> => {
  const zip = await JSZip.loadAsync(blob);
  await marked(zip, [DOCUMENT, (xml) => colorsMarked(dividersMarked(xml))]);
  await marked(zip, [STYLES, (xml) => xml.replace("</w:styles>", DEFINED)]);
  return zip.generateAsync({ type: "nodebuffer" });
};

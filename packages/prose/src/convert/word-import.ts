import { fromHtml } from "hast-util-from-html";
import { type Handle, toMdast } from "hast-util-to-mdast";
import mammoth from "mammoth";
import { DOC_COLORS } from "@agentpages/protocol";
import { print } from "../markdown/dialect.js";
import { WORD_HIGHLIGHTS } from "./word/colors.js";
import { colorStyle } from "./word/colored.js";
import { DIVIDER_STYLE, prepared } from "./word/prepared.js";
import { CODE_RUN_STYLE, CODE_STYLE, shaped, TASK_STYLE } from "./word/shaped.js";

const IMAGES = "Images were dropped.";

const STYLE_MAP = [
  "u => u",
  `p.${CODE_STYLE} => pre:separator('\\n')`,
  `r.${CODE_RUN_STYLE} => code`,
  `p.${TASK_STYLE} => ul > li:fresh`,
  `p.${DIVIDER_STYLE} => hr`,
  ...DOC_COLORS.map((color) => `r.${colorStyle(color)} => font.${color}`),
  ...Object.entries(WORD_HIGHLIGHTS).map(([word, color]) => `highlight[color='${word}'] => mark.${color}`),
];

/** Underlined words stay underlined, as Markdown writes them. */
const underlined: Handle = (state, element) => [{ type: "html", value: "<u>" }, ...state.all(element), { type: "html", value: "</u>" }];

/** Highlighted words keep their colour, as Markdown writes them. */
const highlighted: Handle = (state, element) => [
  { type: "html", value: `<mark color=${String(element.properties.className)}>` },
  ...state.all(element),
  { type: "html", value: "</mark>" },
];

/** Words in colour keep it, as Markdown writes them. */
const colored: Handle = (state, element) => [
  { type: "html", value: `<font color=${String(element.properties.className)}>` },
  ...state.all(element),
  { type: "html", value: "</font>" },
];

/** Word's footnotes as Markdown's: a numbered link to each, and a numbered item that links back. */
const withFootnotes = (markdown: string): string =>
  markdown
    .replaceAll(/\[\\?\[(\d+)\\?\]\]\(#footnote-\1\)/gu, "[^note$1]")
    .replaceAll(/^(\d+)\. (.*) \[↑\]\(#footnote-ref-\1\)$/gmu, "[^note$1]: $2");

const htmlOf = async (blob: Uint8Array): Promise<{ value: string; losses: string[] }> => {
  const images: string[] = [];
  const convertImage = mammoth.images.imgElement(() => {
    images.push(IMAGES);
    return Promise.resolve({ src: "" });
  });
  const options = { convertImage, styleMap: STYLE_MAP, transformDocument: shaped, ignoreEmptyParagraphs: false, externalFileAccess: false };
  const { value, messages } = await mammoth.convertToHtml({ buffer: await prepared(blob) }, options);
  return { value, losses: [...messages.map(({ message }) => message), ...images] };
};

/** A Word file as Markdown, and what Word warned of. */
export const fromWord = async (blob: Uint8Array): Promise<{ markdown: string; losses: string[] }> => {
  const { value, losses } = await htmlOf(blob);
  const markdown = withFootnotes(print(toMdast(fromHtml(value, { fragment: true }), { handlers: { u: underlined, mark: highlighted, font: colored } })));
  return { markdown, losses: [...new Set(losses)] };
};

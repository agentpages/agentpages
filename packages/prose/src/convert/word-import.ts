import { fromHtml } from "hast-util-from-html";
import { type Handle, toMdast } from "hast-util-to-mdast";
import mammoth from "mammoth";
import { print } from "../markdown/dialect.js";

const OPTIONS = { convertImage: mammoth.images.imgElement(() => Promise.resolve({ src: "" })), styleMap: ["u => u"], externalFileAccess: false };

/** Underlined words stay underlined, as Markdown writes them. */
const underlined: Handle = (state, element) => [{ type: "html", value: "<u>" }, ...state.all(element), { type: "html", value: "</u>" }];

/** Word's footnotes as Markdown's: a numbered link to each, and a numbered item that links back. */
const withFootnotes = (markdown: string): string =>
  markdown
    .replaceAll(/\[\\?\[(\d+)\\?\]\]\(#footnote-\1\)/gu, "[^note$1]")
    .replaceAll(/^(\d+)\. (.*) \[↑\]\(#footnote-ref-\1\)$/gmu, "[^note$1]: $2");

/** A Word file as Markdown, and what Word warned of. */
export const fromWord = async (blob: Uint8Array): Promise<{ markdown: string; losses: string[] }> => {
  const { value, messages } = await mammoth.convertToHtml({ buffer: Buffer.from(blob) }, OPTIONS);
  const markdown = withFootnotes(print(toMdast(fromHtml(value, { fragment: true }), { handlers: { u: underlined } })));
  return { markdown, losses: [...new Set(messages.map(({ message }) => message))] };
};

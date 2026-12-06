const OWN = /data-agentpages-doc=/u;

const CODE = /(<pre\b.*?<\/pre>)/isu;

const AROUND_BLOCKS =
  /\s*(<\/?(?:address|article|aside|blockquote|body|dd|div|dl|dt|figcaption|figure|footer|h[1-6]|header|hr|html|li|main|nav|ol|p|pre|section|table|tbody|td|th|thead|tr|ul)\b[^>]*>)\s*/giu;

/** HTML with only the spaces that a browser shows, and a tab between the cells of a table. */
const collapsed = (html: string): string =>
  html
    .replaceAll(/<!--.*?-->/gsu, "")
    .replaceAll(/[ \t\r\n\f]+/gu, " ")
    .replaceAll(/ ?<br\b[^>]*> ?/giu, "\n")
    .replaceAll(AROUND_BLOCKS, "$1")
    .replaceAll(/(?<!<\/(?:p|div|li|ul|ol)>)(<\/t[dh]>)(?=<t[dh]\b)/giu, "\t$1")
    .replaceAll(/&nbsp;|\u00A0/gu, " ");

const codeLines = (html: string): string => html.replaceAll(/<br\b[^>]*>/giu, "\n");

const tidied = (html: string): string =>
  html
    .split(CODE)
    .map((part) => (CODE.test(part) ? codeLines(part) : collapsed(part)))
    .join("");

/**
 * Makes copied HTML say what it looks like: the text of a block is read as it is, spaces and newlines too. What
 * ProseMirror reads from `data-pm-slice`, any web page can have made up.
 */
export const tidyHtml = (html: string): string => (OWN.test(html) ? html : tidied(html)).replaceAll(/data-pm-slice/giu, "data-slice");

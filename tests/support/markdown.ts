/** The op that writes Markdown at the end of a document. */
export const atEnd = (markdown: string): { op: "insert"; at: { root: true }; side: "end"; content: { markdown: string } } => ({ op: "insert", at: { root: true }, side: "end", content: { markdown } });

/** Code in a language, as Markdown. */
export const fence = (language: string, source: string): string => `\`\`\`${language}\n${source}\n\`\`\``;

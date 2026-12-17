/** What an agent can make a block of text. */
export const DOC_KINDS = ["paragraph", "heading", "bullet", "ordered", "check", "toggle", "quote", "code"] as const;

/** The colours of text and of highlights. */
export const DOC_COLORS = ["red", "orange", "yellow", "green", "blue", "purple", "gray"] as const;

export const DOC_ALIGNS = ["left", "center", "right", "justify"] as const;

/** The fonts of a document, which every system has. */
export const DOC_FONTS = ["sans", "serif", "rounded", "mono"] as const;

/** How wide the page of a document is. */
export const DOC_WIDTHS = ["normal", "wide"] as const;

/** The emoji a person or an agent reacts to a comment with. */
export const REACTIONS = ["👍", "❤️", "😄", "🎉", "👀", "✅"] as const;

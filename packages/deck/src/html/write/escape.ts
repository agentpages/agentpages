/** Words as HTML has them. */
export const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll("\u00A0", "&nbsp;");

/** The value of an attribute, between double quotes. */
export const quoted = (text: string): string => escaped(text).replaceAll('"', "&quot;");

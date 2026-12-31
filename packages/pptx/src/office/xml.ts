export const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
export const A = "http://schemas.openxmlformats.org/drawingml/2006/main";
export const C = "http://schemas.openxmlformats.org/drawingml/2006/chart";
export const P: Record<string, string> = { "xmlns:p": "http://schemas.openxmlformats.org/presentationml/2006/main", "xmlns:a": A, "xmlns:r": R };

export type Loss = (what: string) => void;

const forbidden = /[^\t\n\r -\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu;

export const clean = (value: string, loss: Loss): string => {
  const result = value.replaceAll(forbidden, "�");
  if (result !== value) loss("Replaced characters forbidden in XML");
  return result;
};

export const escapeXml = (value: string): string =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;").replaceAll("\r", "&#13;");

type Attributes = Record<string, number | string | boolean | undefined> & { $?: string };

const attribute = ([key, value]: [string, Attributes[string]]): string => {
  if (typeof value === "number" && !Number.isFinite(value)) throw new RangeError(key);
  return value === undefined ? "" : ` ${key}="${escapeXml(String(value)).replaceAll("\n", "&#10;").replaceAll("\t", "&#9;")}"`;
};

export const tag = (name: string, { $, ...attrs }: Attributes = {}): string => {
  const start = `<${name}${Object.entries(attrs).map(attribute).join("")}`;
  return $ === undefined ? `${start}/>` : `${start}>${$}</${name}>`;
};

export const measure = (value: number, [min, max]: [number, number]): number => {
  if (!(value >= min && value <= max)) throw new RangeError(`${String(value)} outside ${String(min)}…${String(max)}`);
  return value;
};

export const emu = (px: number): number => Math.round(px * 9525);

import type { LaidOutDeck, ThemeColor } from "../model/deck.js";
import { color } from "../drawing/paint.js";
import { A, clean, type Loss, tag } from "../office/xml.js";

const scheme: readonly ThemeColor[] = ["dk1", "lt1", "dk2", "lt2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "hlink", "folHlink"];

const styles = (): string => {
  const fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const lines = [6350, 12700, 19050].map((w) => tag("a:ln", { w, $: fill })).join("");
  const paints = tag("a:fillStyleLst", { $: fill.repeat(3) }) + tag("a:lnStyleLst", { $: lines });
  const effects = tag("a:effectStyleLst", { $: "<a:effectStyle><a:effectLst/></a:effectStyle>".repeat(3) });
  return tag("a:fmtScheme", { name: "Office", $: paints + effects + tag("a:bgFillStyleLst", { $: fill.repeat(3) }) });
};

export const themeOf = ({ colors, fonts }: LaidOutDeck["theme"], loss: Loss): string => {
  const palette = tag("a:clrScheme", { name: "Deck", $: scheme.map((key) => tag(`a:${key}`, { $: color(colors[key]) })).join("") });
  const family = (font: string): string => tag("a:latin", { typeface: clean(font, loss) }) + '<a:ea typeface=""/><a:cs typeface=""/>';
  const faces = tag("a:majorFont", { $: family(fonts.heading) }) + tag("a:minorFont", { $: family(fonts.body) });
  const elements = palette + tag("a:fontScheme", { name: "Deck", $: faces }) + styles();
  return tag("a:theme", { "xmlns:a": A, name: "Deck", $: tag("a:themeElements", { $: elements }) });
};

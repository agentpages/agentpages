import type { Fill, Ink, Pen } from "../model/deck.js";
import { emu, type Loss, measure, tag } from "../office/xml.js";

export const color = (ink: Ink): string => {
  if (!ink.startsWith("#")) return tag("a:schemeClr", { val: ink });
  if (!/^#[\da-f]{6}(?:[\da-f]{2})?$/iu.test(ink)) throw new TypeError(ink);
  const alpha = Number.parseInt(ink.slice(7), 16);
  return tag("a:srgbClr", { val: ink.slice(1, 7), $: ink.length === 7 ? "" : tag("a:alpha", { val: Math.round(alpha * 100000 / 255) }) });
};

export const solid = (ink: Ink): string => tag("a:solidFill", { $: color(ink) });

const angleOf = (degrees: number): number => {
  const angle = Math.round(degrees * 60000) % 21600000;
  return angle < 0 ? angle + 21600000 : angle;
};

export const fillOf = (fill: Fill | undefined, loss: Loss): string => {
  if (fill === undefined) return "<a:noFill/>";
  if (typeof fill === "string") return solid(fill);
  const { stops } = fill;
  if (stops.length > 2) {
    loss("Gradient with more than two stops reduced to its first color");
    return solid(stops[0]);
  }
  const list = stops.map((ink, at) => tag("a:gs", { pos: at * 100000, $: color(ink) })).join("");
  const path = fill.gradient === "linear"
    ? tag("a:lin", { ang: angleOf(fill.angle), scaled: false })
    : '<a:path path="circle"><a:fillToRect l="50000" t="50000" r="50000" b="50000"/></a:path>';
  return tag("a:gradFill", { $: tag("a:gsLst", { $: list }) + path });
};

const DASH = { solid: "solid", dashed: "dash", dotted: "sysDot" };

export const strokeOf = (pen: Pen | undefined, { name = "ln", ends = "" }: { name?: string; ends?: string } = {}): string => {
  if (pen === undefined) return tag(`a:${name}`, { w: 0, $: "<a:noFill/>" });
  const look = solid(pen.color) + tag("a:prstDash", { val: DASH[pen.style ?? "solid"] });
  return tag(`a:${name}`, { w: measure(emu(pen.width), [0, 20116800]), cap: pen.style === "dotted" ? "rnd" : "flat", $: look + ends });
};

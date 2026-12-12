import { isFunction, isOperator, type Part, splitAt, textOfAll, wordOf } from "../css/nodes.js";
import { Unfit } from "../faults/faults.js";
import { amountText, type Surroundings } from "./amount.js";
import { colourText } from "./colour.js";
import { positionText } from "./position.js";
import { printed } from "./print.js";

/** The longhands of a background, each a list of as many as there are layers. */
export type BackgroundParts = Partial<Record<"color" | "image" | "position" | "size" | "repeat", readonly Part[]>>;

/** A picture that something has behind it. */
export interface BackedPicture {
  source: string;
  fit: string;
  at: string;
}

export type Layer = { gradient: string } | { picture: BackedPicture };

/** What is behind something: layers, the first on top, and a colour under them all. */
export interface Backing {
  layers: Layer[];
  colour: string;
}

const FILLS = /^(?:auto(?: auto)?|cover|contain|100%(?: 100%)?|100% auto|auto 100%)$/u;

const sizeText = (parts: readonly Part[], around: Surroundings): string => {
  const text = printed(parts, around);
  return /^(?:cover|contain)$/u.test(text) || text.includes(" ") ? text : `${text} auto`;
};

const repeatText = (parts: readonly Part[]): string => {
  const word = wordOf(parts[0]);
  if (parts.length > 1 || (word !== undefined && !/^(?:no-)?repeat$/u.test(word))) throw new Unfit("A pattern repeats both ways or not at all: write repeat or no-repeat");
  return word === "no-repeat" ? " no-repeat" : "";
};

interface LayerParts {
  image: readonly Part[];
  position: readonly Part[];
  size: readonly Part[];
  repeat: readonly Part[];
}

const gradientText = ({ image, position, size, repeat }: LayerParts, around: Surroundings): string => {
  const wanted = size.length === 0 ? "auto" : sizeText(size, around);
  const tile = FILLS.test(wanted) ? "" : ` ${position.length === 0 ? "0% 0%" : positionText(position, around)} / ${wanted}`;
  return `${printed(image, around)}${tile}${tile === "" ? "" : repeatText(repeat)}`;
};

const pictureOf = ({ position, size }: LayerParts, { source, around }: { source: string; around: Surroundings }): BackedPicture => {
  const wanted = size.length === 0 ? "auto" : printed(size, around);
  if (!/^(?:cover|contain|100%(?: 100%)?)$/u.test(wanted)) throw new Unfit("A picture behind something has the size cover, contain or 100%. For another, place an <img>");
  return { source, fit: wanted.startsWith("100%") ? "fill" : wanted, at: position.length === 0 ? "0% 0%" : positionText(position, around) };
};

const layerOf = (layer: LayerParts, around: Surroundings): Layer[] => {
  const [image] = layer.image;
  if (image === undefined || wordOf(image) === "none") return [];
  if (image.type === "Url") return [{ picture: pictureOf(layer, { source: image.value, around }) }];
  if (!isFunction(image, /^(?:linear|radial)-gradient$/iu)) throw new Unfit(`"${textOfAll(layer.image)}" is no background here: a colour, linear-gradient(), radial-gradient() or url(file:<id>)`);
  return [{ gradient: gradientText(layer, around) }];
};

const listOf = (parts: readonly Part[] = []): Part[][] => splitAt(parts, ",");

const inTurn = (groups: readonly Part[][], at: number): Part[] => groups[at % groups.length] ?? [];

/** The layers that the longhands of a background say. Throws `Unfit`. */
export const backingOf = (parts: BackgroundParts, around: Surroundings): Backing => {
  const [position, size, repeat] = [listOf(parts.position), listOf(parts.size), listOf(parts.repeat)];
  const layers = listOf(parts.image).flatMap((image, at) => layerOf({ image, position: inTurn(position, at), size: inTurn(size, at), repeat: inTurn(repeat, at) }, around));
  const [colour] = parts.color ?? [];
  const text = colour === undefined ? "transparent" : colourText(colour, around.colour);
  if (text === undefined) throw new Unfit(`"${textOfAll(parts.color ?? [])}" is no colour: write a hex one, or var(--name) of the theme`);
  return { layers, colour: text };
};

const IMAGE = /^(?:[\w-]*gradient|url|image-set|element|cross-fade)$/iu;
const PLACES = /^(?:left|right|top|bottom|center)$/u;
const REPEATS = /^(?:no-repeat|repeat|repeat-x|repeat-y|round|space)$/u;
const FITS = /^(?:cover|contain|auto)$/u;
const IGNORED = /^(?:scroll|local|fixed|border-box|padding-box|content-box)$/u;

const kindOfPart = (part: Part, isAfterSlash: boolean): keyof BackgroundParts | "ignored" => {
  const word = wordOf(part) ?? "";
  if (part.type === "Url" || isFunction(part, IMAGE) || word === "none") return "image";
  if (REPEATS.test(word)) return "repeat";
  if (IGNORED.test(word)) return "ignored";
  const isPlace = PLACES.test(word) || FITS.test(word) || ["Number", "Dimension", "Percentage"].includes(part.type) || isFunction(part, /^(?:calc|min|max|clamp)$/iu);
  if (!isPlace) return "color";
  return isAfterSlash ? "size" : "position";
};

/** One layer of the shorthand, sorted by longhand. */
const sorted = (layer: readonly Part[]): Record<keyof BackgroundParts | "ignored", Part[]> => {
  const held: Record<keyof BackgroundParts | "ignored", Part[]> = { color: [], image: [], position: [], size: [], repeat: [], ignored: [] };
  const slash = layer.findIndex((part) => isOperator(part, "/"));
  for (const [at, part] of layer.entries()) {
    if (at !== slash) held[kindOfPart(part, slash !== -1 && at > slash)].push(part);
  }
  return held;
};

const COMMA: Part = { type: "Operator", value: "," };
const word = (name: string): Part => ({ type: "Identifier", name });

const DEFAULTS: Readonly<Record<"image" | "position" | "size" | "repeat", Part[]>> = {
  image: [word("none")],
  position: [word("left"), word("top")],
  size: [word("auto")],
  repeat: [word("repeat")],
};

/** The longhands that the shorthand `background` stands for. */
export const backgroundParts = (parts: readonly Part[]): [string, Part[]][] => {
  const layers = splitAt(parts, ",").map(sorted);
  const names = ["image", "position", "size", "repeat"] as const;
  const lists = names.map((name): [string, Part[]] => [
    `background-${name}`,
    layers.flatMap((layer, at) => [...(at === 0 ? [] : [COMMA]), ...(layer[name].length === 0 ? DEFAULTS[name] : layer[name])]),
  ]);
  const colour = layers.at(-1)?.color ?? [];
  return [["background-color", colour.length === 0 ? [word("transparent")] : colour], ...lists];
};

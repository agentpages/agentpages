import { isFunction, isOperator, type CssPart, splitAt, textOfAll, wordOf } from "../css/nodes.js";
import { Unfit } from "../faults/unfit.js";
import { type Surroundings } from "./amount.js";
import { colourText } from "./colour.js";
import { positionText } from "./position.js";
import { printed } from "./print.js";

/** The longhands of a background, each a list of as many as there are layers. */
export type BackgroundParts = Partial<Record<"color" | "image" | "position" | "size" | "repeat", readonly CssPart[]>>;

/** A picture that something has behind it. */
export interface BackedPicture {
  source: string;
  fit: string;
  at: string;
}

export type Layer = { gradient: string } | { picture: BackedPicture };

/** What is behind something: layers, the first on top, and the colour under them all if one is set. */
export interface Backing {
  layers: Layer[];
  colour: string | undefined;
}

/** Whether a part of a layer is said, and not only filled in because the shorthand leaves it out. */
const isSaid = (parts: readonly CssPart[]): boolean => parts.length > 0 && wordOf(parts[0]) !== "initial";

const sizeText = (parts: readonly CssPart[], around: Surroundings): string | undefined => {
  const text = isSaid(parts) ? printed(parts, around) : "auto";
  if (/^(?:cover|contain|auto)$/u.test(text)) return undefined;
  return text.includes(" ") ? text : `${text} auto`;
};

const repeatText = (parts: readonly CssPart[]): string => {
  const word = wordOf(parts[0]);
  if (parts.length > 1 || (word !== undefined && !/^(?:no-)?repeat$/u.test(word))) throw new Unfit("A pattern repeats both ways or not at all: write repeat or no-repeat");
  return word === "no-repeat" ? " no-repeat" : "";
};

interface LayerParts {
  image: readonly CssPart[];
  position: readonly CssPart[];
  size: readonly CssPart[];
  repeat: readonly CssPart[];
}

const gradientText = ({ image, position, size, repeat }: LayerParts, around: Surroundings): string => {
  const extent = sizeText(size, around);
  const isPlaced = isSaid(position) || extent !== undefined;
  const place = isPlaced ? ` ${isSaid(position) ? positionText(position, around) : "0% 0%"}` : "";
  return `${printed(image, around)}${place}${extent === undefined ? "" : ` / ${extent}`}${isSaid(repeat) ? repeatText(repeat) : ""}`;
};

const pictureOf = ({ position, size }: LayerParts, { source, around }: { source: string; around: Surroundings }): BackedPicture => {
  const wanted = isSaid(size) ? printed(size, around) : "auto";
  if (!/^(?:cover|contain|100%(?: 100%)?)$/u.test(wanted)) throw new Unfit("A picture behind something is url(file:<id>) with the size cover, contain or 100%. For another size, place an <img>");
  return { source, fit: wanted.startsWith("100%") ? "fill" : wanted, at: isSaid(position) ? positionText(position, around) : "0% 0%" };
};

const layerOf = (layer: LayerParts, around: Surroundings): Layer[] => {
  const [image] = layer.image;
  if (image === undefined || /^(?:none|initial)$/u.test(wordOf(image) ?? "")) return [];
  if (image.type === "Url") return [{ picture: pictureOf(layer, { source: image.value, around }) }];
  if (!isFunction(image, /^(?:linear|radial)-gradient$/iu)) throw new Unfit(`"${textOfAll(layer.image)}" is no background here: a colour, linear-gradient(), radial-gradient() or url(file:<id>)`);
  return [{ gradient: gradientText(layer, around) }];
};

const listOf = (parts: readonly CssPart[] = []): CssPart[][] => splitAt(parts, ",");

const inTurn = (groups: readonly CssPart[][], at: number): CssPart[] => groups[at % groups.length] ?? [];

/** The layers that the longhands of a background say. Throws `Unfit`. */
export const backingOf = (parts: BackgroundParts, around: Surroundings): Backing => {
  const [position, size, repeat] = [listOf(parts.position), listOf(parts.size), listOf(parts.repeat)];
  const layers = listOf(parts.image).flatMap((image, at) => layerOf({ image, position: inTurn(position, at), size: inTurn(size, at), repeat: inTurn(repeat, at) }, around));
  const [colour, ...more] = parts.color ?? [];
  if (colour === undefined || wordOf(colour) === "initial") return { layers, colour: undefined };
  const text = more.length === 0 ? colourText(colour, around.colour) : undefined;
  if (text === undefined) throw new Unfit(`"${textOfAll(parts.color ?? [])}" is no colour: write a hex one, or var(--name) of the theme`);
  return { layers, colour: text };
};

const IMAGE = /^(?:[\w-]*gradient|url|image-set|element|cross-fade)$/iu;
const PLACES = /^(?:left|right|top|bottom|center|cover|contain|auto)$/u;
const REPEATS = /^(?:no-repeat|repeat|repeat-x|repeat-y|round|space)$/u;
const ATTACHMENTS = /^(?:scroll|local|fixed)$/u;
const BOXES = /^(?:border-box|padding-box|content-box)$/u;

const isImage = (part: CssPart): boolean => part.type === "Url" || isFunction(part, IMAGE) || wordOf(part) === "none";

const isLength = (part: CssPart): boolean =>
  PLACES.test(wordOf(part) ?? "") || ["Number", "Dimension", "Percentage"].includes(part.type) || isFunction(part, /^(?:calc|min|max|clamp)$/iu);

type LayerPart = keyof BackgroundParts | "attachment" | "box";

const kindOfPart = (part: CssPart, isAfterSlash: boolean): LayerPart => {
  const word = wordOf(part) ?? "";
  if (isImage(part)) return "image";
  if (REPEATS.test(word)) return "repeat";
  if (ATTACHMENTS.test(word)) return "attachment";
  if (BOXES.test(word)) return "box";
  if (!isLength(part)) return "color";
  return isAfterSlash ? "size" : "position";
};

/** One layer of the shorthand, sorted by longhand. */
const sorted = (layer: readonly CssPart[]): Record<LayerPart, CssPart[]> => {
  const held: Record<LayerPart, CssPart[]> = { color: [], image: [], position: [], size: [], repeat: [], attachment: [], box: [] };
  const slash = layer.findIndex((part) => isOperator(part, "/"));
  for (const [at, part] of layer.entries()) {
    if (at !== slash) held[kindOfPart(part, slash !== -1 && at > slash)].push(part);
  }
  return held;
};

const COMMA: CssPart = { type: "Operator", value: "," };
const word = (name: string): CssPart => ({ type: "Identifier", name });

/** What a layer says of how it scrolls and where it ends. Its first box is where it starts, and its last where it is cut. */
const extrasOf = ({ attachment: [attachment], box }: Record<LayerPart, CssPart[]>): [string, CssPart[]][] => {
  const [origin, clip] = [box[0], box.at(-1)];
  return [
    ...(attachment === undefined ? [] : [["background-attachment", [attachment]] satisfies [string, CssPart[]]]),
    ...(origin === undefined ? [] : [["background-origin", [origin]] satisfies [string, CssPart[]]]),
    ...(clip === undefined ? [] : [["background-clip", [clip]] satisfies [string, CssPart[]]]),
  ];
};

/** The longhands that the shorthand `background` stands for. */
export const backgroundParts = (parts: readonly CssPart[]): [string, CssPart[]][] => {
  const layers = splitAt(parts, ",").map(sorted);
  const names = ["image", "position", "size", "repeat"] as const;
  const lists = names.map((name): [string, CssPart[]] => [
    `background-${name}`,
    layers.flatMap((layer, at) => [...(at === 0 ? [] : [COMMA]), ...(layer[name].length === 0 ? [word("initial")] : layer[name])]),
  ]);
  const colour = layers.at(-1)?.color ?? [];
  return [["background-color", colour.length === 0 ? [word("initial")] : colour], ...lists, ...layers.flatMap(extrasOf)];
};

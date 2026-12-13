import { oneOf, type Rule, written } from "@agentpages/things";

const COUNT = String.raw`(?:0|[1-9]\d{0,5})(?:\.\d{1,3})?`;
const PX = `${COUNT}px`;
const SIZE = `${COUNT}(?:px|%)`;
const SHIFT = `-?${SIZE}`;
const COLOR = String.raw`(?:#[0-9a-f]{6}(?:[0-9a-f]{2})?|var\(--[\w-]{1,64}\)|transparent)`;
const COLOR_WORDS = "a hex colour in lowercase such as #1a7fc2, or #1a7fc280 when it is half clear, transparent, or a colour of the theme such as var(--accent)";

const SIDE = "(?:to (?:top|bottom)(?: (?:left|right))?|to (?:left|right))";
const REACH = `(?:(?:closest|farthest)-(?:side|corner)|${SIZE}(?: ${SIZE})?)`;
const CENTRE = `at ${SHIFT} ${SHIFT}`;
const STOPS = `${COLOR}(?: ${SHIFT}){0,2}(?:, ${COLOR}(?: ${SHIFT}){0,2}){1,15}`;
const LINEAR = String.raw`linear-gradient\((?:(?:-?${COUNT}deg|${SIDE}), )?${STOPS}\)`;
const RADIAL = String.raw`radial-gradient\((?:(?:(?:circle|ellipse)(?: ${REACH})?(?: ${CENTRE})?|${CENTRE}), )?${STOPS}\)`;
const EXTENT = `(?:${SIZE}|auto) (?:${SIZE}|auto)`;
const LAYER = `(?:${LINEAR}|${RADIAL})(?: ${SHIFT} ${SHIFT}(?: / ${EXTENT})?)?(?: no-repeat)?`;

const FAMILY = String.raw`(?:"[\p{L}\p{N} .&'_-]{1,64}"|[A-Za-z][A-Za-z0-9 -]{0,63})`;

const FIT = `(?:${SIZE}|auto|min-content|max-content)`;
const TRACK = String.raw`(?:${COUNT}fr|${FIT}|minmax\(${FIT}, (?:${COUNT}fr|${FIT})\))`;
const TRACKS = String.raw`${TRACK}(?: ${TRACK}){0,23}`;
const COLUMN = String.raw`(?:${TRACK}|repeat\([1-9]\d?, ${TRACKS}\))`;

const LINE = String.raw`(?:span [1-9]\d?|-?[1-9]\d?|auto)`;

export const COLOURS: Rule<string> = written(COLOR, COLOR_WORDS);
export const HEX: Rule<string> = written("#[0-9a-f]{6}(?:[0-9a-f]{2})?", "a hex colour in lowercase such as #1a7fc2, or #1a7fc280 when it is half clear");
export const FAMILIES: Rule<string> = written(`${FAMILY}(?:, ${FAMILY}){0,7}`, 'up to 8 names of fonts such as "Gill Sans", sans-serif');
export const FONT: Rule<string> = written(String.raw`var\(--[\w-]{1,64}\)|${FAMILY}(?:, ${FAMILY}){0,7}`, `a font of the theme such as var(--head), or ${FAMILIES.allowed}`);

export const LENGTH: Rule<string> = written(PX, "px, such as 24px");
export const LENGTH_OR_SHARE: Rule<string> = written(SIZE, "px or %, such as 24px or 50%");
export const OFFSET: Rule<string> = written(`auto|${SHIFT}`, "px or %, which may be negative, such as -24px or 50%, or auto");
export const MARGIN: Rule<string> = written(`auto|-?${PX}`, "px, which may be negative, such as -24px, or auto");
export const EXTENTS: Rule<string> = written(`auto|fit-content|${SIZE}`, "px or %, such as 480px or 50%, fit-content or auto");
export const MOST: Rule<string> = written(`none|${SIZE}`, "px or %, such as 960px or 50%, or none");
export const SHARE: Rule<string> = written(COUNT, "a number from 0, such as 1");
export const FACTOR: Rule<string> = written(String.raw`0(?:\.\d{1,3})?|1`, "a number from 0 to 1, such as 0.5");
export const LEVEL: Rule<string> = written(String.raw`auto|0|-?[1-9]\d{0,3}`, "a whole number such as 2, or auto");
export const WEIGHT: Rule<string> = oneOf("100", "200", "300", "400", "500", "600", "700", "800", "900");
export const LEADING: Rule<string> = written(`normal|${COUNT}(?:px)?`, "a number such as 1.2, px or normal");
export const SPACING: Rule<string> = written(`-?${COUNT}(?:px|em)`, "px or em, which may be negative, such as 0.08em");
export const THICKNESS: Rule<string> = written(`auto|${PX}`, "px, such as 4px, or auto");
export const PLACE: Rule<string> = written(`${SHIFT} ${SHIFT}`, "two of px or %, across and down, such as 50% 0%");
export const BACKGROUND: Rule<string> = written(
  `${COLOR}|${LAYER}(?:, ${LAYER}){0,7}(?:, ${COLOR})?`,
  `${COLOR_WORDS}, or up to 8 gradients with a place and a size, such as linear-gradient(90deg, #1a7fc2, #0d2f3a 60%) 0px 0px / 48px 48px, and then a colour`,
);
export const EDGE: Rule<string> = written(`none|${PX} (?:solid|dashed|dotted) ${COLOR}`, "a width, solid, dashed or dotted, and a colour, such as 2px solid #1a7fc2, or none");
export const SHADOW: Rule<string> = written(`none|-?${PX} -?${PX}(?: ${PX}(?: -?${PX})?)? ${COLOR}`, "one shadow: right, down, blur, spread and a colour, such as 0px 8px 24px 0px #00000040, or none");
export const WORD_SHADOW: Rule<string> = written(`none|-?${PX} -?${PX} ${PX} ${COLOR}`, "one shadow: right, down, blur and a colour, such as 0px 2px 4px #00000040, or none");
export const BLUR: Rule<string> = written(String.raw`none|blur\(${PX}\)`, "blur(8px) or none");
export const TURN: Rule<string> = written(String.raw`none|rotate\(-?${COUNT}deg\)`, "rotate(12deg) or none");
export const COLUMNS: Rule<string> = written(`none|${COLUMN}(?: ${COLUMN}){0,23}`, "up to 24 columns, each fr, px, %, auto, min-content, max-content, minmax() or repeat(), such as 2fr 1fr or repeat(3, 1fr), or none");
export const SPAN: Rule<string> = written(`${LINE}(?: / ${LINE})?`, "span 2, or the lines it is between, such as 1 / 3");

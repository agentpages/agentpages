import { Unfit } from "../faults/unfit.js";
import { functionIn, isOperator, type CssPart, splitAt, textOf } from "../css/nodes.js";

/** What a value is read against. */
export interface Surroundings {
  /** The px of 1em. */
  size: number;
  /** What `bolder` and `lighter` are beside: the weight of the words around. */
  weight: string;
  /** What `currentcolor` is. */
  colour: string;
  canvas: { width: number; height: number };
}

/** A length, a share of something or a plain number, or the sum of those. */
interface Amount {
  px: number;
  share: number;
  plain: number;
}

type Unit = keyof Amount;

const NONE: Amount = { px: 0, share: 0, plain: 0 };

const FIXED: Readonly<Record<string, number>> = { px: 1, rem: 16, pt: 4 / 3, pc: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4, q: 96 / 101.6 };

const pxOfUnit = (unit: string, { size, canvas: { width, height } }: Surroundings): number | undefined => {
  const relative: Readonly<Record<string, number>> = { em: size, vw: width / 100, vh: height / 100, vmin: height / 100, vmax: width / 100 };
  return FIXED[unit] ?? relative[unit];
};

const ANGLES: Readonly<Record<string, number>> = { deg: 1, turn: 360, rad: 180 / Math.PI, grad: 0.9 };

/** A number as it is stored: at most three digits after the point. */
export const numberText = (value: number): string => String(Number(value.toFixed(3)) + 0);

const UNITS: readonly Unit[] = ["px", "share", "plain"];

const combined = (one: Amount, { other, sign }: { other: Amount; sign: number }): Amount => ({
  px: one.px + sign * other.px,
  share: one.share + sign * other.share,
  plain: one.plain + sign * other.plain,
});

const scaled = ({ px, share, plain }: Amount, factor: number): Amount => ({ px: px * factor, share: share * factor, plain: plain * factor });

const isPlain = ({ px, share }: Amount): boolean => px === 0 && share === 0;

const needed = (part: CssPart | undefined, around: Surroundings): Amount => {
  const amount = part && amountOf(part, around);
  if (part === undefined) throw new Unfit("A sum ends with a length or a number");
  if (amount === undefined) throw new Unfit(`"${textOf(part)}" is no length in a sum`);
  return amount;
};

const multiplied = (one: Amount, other: Amount): Amount => {
  if (isPlain(one)) return scaled(other, one.plain);
  if (!isPlain(other)) throw new Unfit("A length is multiplied only by a number");
  return scaled(one, other.plain);
};

const divided = (one: Amount, other: Amount): Amount => {
  if (!isPlain(other) || other.plain === 0) throw new Unfit("A length is divided only by a number, and not by 0");
  return scaled(one, 1 / other.plain);
};

/** Parts with `*` and `/` between them. */
const productOf = ([first, sign, ...rest]: readonly CssPart[], around: Surroundings): Amount => {
  let product = needed(first, around);
  let [next, following] = [sign, rest];
  while (next !== undefined) {
    if (!isOperator(next, "*") && !isOperator(next, "/")) throw new Unfit(`There is no sign before "${textOf(next)}" in a sum`);
    const factor = needed(following[0], around);
    product = isOperator(next, "/") ? divided(product, factor) : multiplied(product, factor);
    [next, following] = [following[1], following.slice(2)];
  }
  return product;
};

const isSumSign = (part: CssPart): boolean => isOperator(part, "+") || isOperator(part, "-");

const sumOf = (parts: readonly CssPart[], around: Surroundings): Amount => {
  const signs = [...parts.entries()].filter(([, part]) => isSumSign(part)).map(([at]) => at);
  let total = NONE;
  for (const [position, at] of [-1, ...signs].entries()) {
    const sign = parts[at];
    const other = productOf(parts.slice(at + 1, signs[position]), around);
    total = combined(total, { other, sign: sign !== undefined && isOperator(sign, "-") ? -1 : 1 });
  }
  return total;
};

/** The one unit that some amounts are in. */
const sharedUnit = (amounts: readonly Amount[]): Unit => {
  const used = UNITS.filter((unit) => amounts.some((amount) => amount[unit] !== 0));
  const [unit = "px", ...more] = used;
  if (more.length > 0 && used.includes("plain")) throw new Unfit("A length and a plain number stand together here. Give each a unit, such as 1px");
  if (more.length > 0) throw new Unfit("A size is in px or in %, not in both: use a flex or grid group to share out what is left");
  return unit;
};

const PICKS: Readonly<Record<string, (values: readonly number[]) => number>> = {
  min: (values) => Math.min(...values),
  max: (values) => Math.max(...values),
  clamp: ([least = 0, wanted = 0, most = 0]) => Math.max(least, Math.min(wanted, most)),
};

const picked = (name: string, { parts, around }: { parts: readonly CssPart[]; around: Surroundings }): Amount => {
  const amounts = splitAt(parts, ",").map((part) => sumOf(part, around));
  if (name === "clamp" && amounts.length !== 3) throw new Unfit("clamp() takes three sizes: the least, the one wanted and the most");
  const unit = sharedUnit(amounts);
  const values = amounts.map((amount) => amount[unit]);
  return { ...NONE, [unit]: PICKS[name]?.(values) ?? NaN };
};

const CALCULATED = /^(?:calc|min|max|clamp)$/iu;

const inFunction = (part: CssPart, around: Surroundings): Amount | undefined => {
  if (part.type === "Parentheses") return sumOf(part.children, around);
  const calculation = functionIn(part, CALCULATED);
  if (calculation === undefined) return undefined;
  const name = calculation.name.toLowerCase();
  return name === "calc" ? sumOf(calculation.children, around) : picked(name, { parts: calculation.children, around });
};

/** What a part amounts to, when it is a length, a share, a number or a sum of them. */
function amountOf(part: CssPart, around: Surroundings): Amount | undefined {
  if (part.type === "Number") return { ...NONE, plain: Number(part.value) };
  if (part.type === "Percentage") return { ...NONE, share: Number(part.value) };
  if (part.type !== "Dimension") return inFunction(part, around);
  const factor = pxOfUnit(part.unit.toLowerCase(), around);
  return factor === undefined ? undefined : { ...NONE, px: Number(part.value) * factor };
}

const angleText = (part: CssPart): string | undefined => {
  const factor = part.type === "Dimension" ? ANGLES[part.unit.toLowerCase()] : undefined;
  return part.type === "Dimension" && factor !== undefined ? `${numberText(Number(part.value) * factor)}deg` : undefined;
};

const SUFFIX: Readonly<Record<Unit, string>> = { px: "px", share: "%", plain: "" };

/** A number and a share stay what they are, even when they are 0. */
const UNIT_OF_PART: Readonly<Partial<Record<CssPart["type"], Unit>>> = { Number: "plain", Percentage: "share" };

/** An amount in the one form the store has for it: px, % or a number. An angle is in deg. */
export const amountText = (part: CssPart, around: Surroundings): string | undefined => {
  const amount = amountOf(part, around);
  if (amount === undefined) return angleText(part);
  const unit = UNIT_OF_PART[part.type] ?? sharedUnit([amount]);
  return `${numberText(amount[unit])}${SUFFIX[unit]}`;
};

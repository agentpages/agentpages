import * as fc from "fast-check";

export interface Rule {
  base: "string" | "number";
  accepts: (value: unknown) => boolean;
  valid: fc.Arbitrary<unknown>;
  near: fc.Arbitrary<unknown>;
}

const STRAY_CHARACTERS = Array.from("09afAFgzGZ_-+/=.:TZ \né\u{1F600}");

export const isString = (value: unknown): value is string => typeof value === "string";

interface Edit {
  at: number;
  remove: number;
  insert: string;
}

export const applyEdit = (text: string, { at, remove, insert }: Edit): string => {
  const position = at % (text.length + 1);
  return `${text.slice(0, position)}${insert}${text.slice(position + remove)}`;
};

const edits: fc.Arbitrary<Edit> = fc.record({
  at: fc.nat(),
  remove: fc.constantFrom(0, 1),
  insert: fc.oneof(fc.constant(""), fc.constantFrom(...STRAY_CHARACTERS), fc.string({ maxLength: 2 })),
});

interface StringRule {
  accepts: (text: string) => boolean;
  valid: fc.Arbitrary<string>;
  extremes?: string[];
  also?: fc.Arbitrary<string>;
}

/** Valid values, values one edit away from valid, and arbitrary values. */
export const stringRule = ({ accepts, valid, extremes = [], also = valid }: StringRule): Rule => ({
  base: "string",
  accepts: (value) => isString(value) && accepts(value),
  valid,
  near: fc.oneof(
    valid,
    also,
    fc.tuple(valid, edits).map(([text, edit]) => applyEdit(text, edit)),
    fc.constantFrom("", ...extremes),
    fc.jsonValue(),
  ),
});

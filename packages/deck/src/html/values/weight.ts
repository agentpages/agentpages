/** What `bolder` and `lighter` are beside words of a weight, as CSS has it: from which weight on, the one they stand for. */
const STEPS: Readonly<Record<string, readonly (readonly [from: number, weight: string])[]>> = {
  bolder: [[550, "900"], [350, "700"], [0, "400"]],
  lighter: [[750, "700"], [550, "400"], [0, "100"]],
};

/** The weight that a word stands for beside words of another weight, or nothing when it says a weight by itself. */
export const weightBeside = (word: string | undefined, around: string): string | undefined =>
  word !== undefined && Object.hasOwn(STEPS, word) ? STEPS[word]?.find(([from]) => Number(around) >= from)?.[1] : undefined;

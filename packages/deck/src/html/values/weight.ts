const bolder = (around: number): string => {
  if (around >= 600) return "900";
  return around >= 400 ? "700" : "400";
};

const lighter = (around: number): string => {
  if (around >= 800) return "700";
  return around >= 600 ? "400" : "100";
};

/** The weight that `bolder` or `lighter` stands for beside words of another weight, as CSS has it, or nothing for any other word. */
export const weightBeside = (word: string | undefined, around: string): string | undefined => {
  if (word === "bolder") return bolder(Number(around));
  return word === "lighter" ? lighter(Number(around)) : undefined;
};

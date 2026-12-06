/** The index between two siblings that the texts for agents tell them to choose. Before the first sibling, `first` is empty. */
export const recipeBetween = (first: string, second: string): string => {
  if (!second.startsWith(first)) return `${first}V`;
  const zeros = /^0*/u.exec(second.slice(first.length))?.[0] ?? "";
  return `${first}${zeros}0V`;
};

/** The examples of a text, each an index between two others, beside what the recipe makes of the two. */
export const examplesIn = (text: string): { said: string[]; made: string[] } => {
  const examples = [...text.matchAll(/`(?<index>\w+)` between `(?<first>\w+)` and `(?<second>\w+)`/gu)].map(({ groups }) => groups ?? {});
  return {
    said: examples.map(({ index = "" }) => index),
    made: examples.map(({ first = "", second = "" }) => recipeBetween(first, second)),
  };
};

/** What every text that tells an agent how to choose an index says. */
export const RECIPES: RegExp[] = [
  /`a1` to `a9`, then `b1` to `b9`, and so on\. Otherwise read the siblings/u,
  /After the last (?:one|sibling) use its index plus `V`/u,
  /Between two (?:siblings )?use the index of the first plus `V`/u,
  /starts with all of the first, put zeros before the `V`, one more than the second has there/u,
  /Before the first (?:sibling )?use `0V`, with one more zero than/u,
  /end in `0`|ends in `0`/u,
];

export const oneLine = (text: string): string => text.replaceAll(/\s+/gu, " ").trim();

/** At most so many letters of a text, on one line. */
export const cut = (text: string, length: number): string => {
  const letters = Array.from(oneLine(text));
  return letters.length <= length ? letters.join("") : `${letters.slice(0, length).join("").trimEnd()}…`;
};

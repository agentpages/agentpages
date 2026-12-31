/** The number of a length in px, or 0 for what is none. */
export const lengthOf = (value: string | undefined): number => (value?.endsWith("px") === true ? Number(value.slice(0, -2)) : 0);

/** A length as the model has it: whole px, as a person would say it. */
export const px = (length: number): string => `${String(Math.round(length))}px`;

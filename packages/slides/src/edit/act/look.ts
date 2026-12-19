import type { Style } from "@agentpages/deck";

/** Some looks as one. A later one goes before an earlier one. */
export const joined = (looks: readonly Style[]): Style => Object.fromEntries(looks.flatMap((look) => Object.entries(look)));

/** Whether a property says something other than what it is without saying anything. */
export const isSet = (value: string | undefined, nothing: string): boolean => value !== undefined && value !== nothing;

const NEEDED = "22.16";

/** Throws when this version of Node is too old. */
export const checkNode = (version: string): void => {
  if (version.localeCompare(NEEDED, "en", { numeric: true }) < 0) throw new Error(`Node ${NEEDED} or later is needed, and this is Node ${version}.`);
};

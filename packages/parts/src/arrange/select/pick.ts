/** Something that a pointer is over, from the outermost thing that holds others to the innermost. */
export interface Hover {
  path: readonly string[];
  /** How many of the outermost ones are passed over, as they only hold others. */
  passed: number;
}

const sharedDepth = (path: readonly string[], other: readonly string[]): number => {
  const apart = path.findIndex((id, at) => other[at] !== id);
  return apart === -1 ? path.length : apart;
};

/**
 * What a click picks: the outermost thing under it, or one that stands beside what was selected. `around` is what the
 * selection stands in, from the outside in.
 */
export const pickedBy = ({ path, passed }: Hover, around: readonly string[]): string | undefined => {
  const depth = Math.max(sharedDepth(path, around), passed);
  return path[Math.min(depth, path.length - 1)];
};

/** What another click on a selected thing picks: what is under it one step further in. */
export const pickedWithin = (path: readonly string[], selected: string): string => path[path.indexOf(selected) + 1] ?? selected;

/** Adds something to a selection, or takes it out. */
export const toggled = (selected: readonly string[], id: string): string[] => (selected.includes(id) ? selected.filter((one) => one !== id) : [...selected, id]);

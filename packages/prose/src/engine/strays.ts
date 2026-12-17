import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import { idsOf, itemOf, keyOf, type Letter, lettersIn, yjsOf } from "../model/again.js";
import { lengthOf, type Run, typeIn } from "../model/flat.js";
import { blockOf, groupsIn } from "../model/nested.js";
import { byKey, lastUpTo } from "../model/ranges.js";
import { rootsOf } from "../model/roots.js";

interface Part {
  holds: readonly string[];
  /** What it can stand before in a table. */
  before: readonly string[];
}

const PARTS = new Map<string, Part>([
  ["row", { holds: ["cell", "textblock"], before: ["row", "end"] }],
  ["cell", { holds: ["textblock"], before: ["cell", "row", "end"] }],
]);

/** What some runs are that a row or a cell outside every table begins, or nothing for a block. */
const partOf = ([run]: readonly Run[]): Part | undefined => (run === undefined ? undefined : PARTS.get(typeIn(run)));

/** The blocks of a text, with each row and cell outside every table that a merge brought as one with what it holds. */
const sectionsOf = (groups: readonly Run[][], isBrought: (run: Run) => boolean): Run[][] =>
  groups.reduce<Run[][]>((sections, group) => {
    const last = sections.at(-1) ?? [];
    const isHeld = group.length === 1 && group.every((run) => partOf(last)?.holds.includes(typeIn(run)) === true) && [...last, ...group].every(isBrought);
    if (isHeld) group.forEach((run) => { last.push(run); });
    else sections.push([...group]);
    return sections;
  }, []);

/** The letters of a text in its order, the runs they are in, and those of the runs that go elsewhere. */
interface Standing {
  letters: readonly Letter[];
  runs: readonly Run[];
  moved: ReadonlySet<Run>;
}

/** Finds the run that the nearest letter or marker before one is in now, as whichever copy stands. */
const standingBefore = (text: Y.Text, { letters, runs, moved }: Standing): ((id: Y.ID) => Run | undefined) => {
  const [yjs, rootOf] = [yjsOf(text), rootsOf(yjsOf(text))];
  const standing = new Map(letters.map(({ id, at }) => [keyOf(rootOf(id)), lastUpTo(runs, [at, ({ start }) => start])]));
  const runOf = (item: Y.Item): Run | undefined => idsOf(item).map((id) => standing.get(keyOf(rootOf(id)))).findLast((run) => run !== undefined && !moved.has(run));
  return (id) => {
    let item = itemOf(yjs, id);
    while (item !== null && runOf(item) === undefined) item = item.left;
    return item === null ? undefined : runOf(item);
  };
};

/** The run that a row or a cell goes before in the table of the run it stood after, if that is in one. */
const placeAfter = (groups: readonly Run[][], [stray, run]: [readonly Run[], Run | undefined]): Run | undefined => {
  const group = groups.find((runs) => runs.some((each) => each === run)) ?? [];
  return group.slice(group.findIndex((each) => each === run) + 1).find((each) => partOf(stray)?.before.includes(typeIn(each)) === true);
};

/**
 * The blocks of a text, with the rows and cells that a merge brought outside every table in the table that they stood
 * in, after what they stood after. Who undoes that they removed one brings it where the table was, which a restore may
 * have written anew elsewhere.
 */
export const straysHomed = (text: Y.Text, { blocks, isNew }: { blocks: readonly Node[]; isNew: (id: Y.ID) => boolean }): readonly Node[] => {
  const groups = groupsIn(text);
  if (groups.every((group) => partOf(group) === undefined)) return blocks;
  const [letters, runs] = [lettersIn(text), groups.flat()];
  const markersOf = (of: readonly Run[]): Y.ID[] => of.flatMap(({ start, ops }) => letters.slice(start + lengthOf(ops)).slice(0, 1)).map(({ id }) => id);
  const sections = sectionsOf(groups, (run) => markersOf([run]).some(isNew));
  const strays = sections.filter((section) => partOf(section) !== undefined);
  const before = standingBefore(text, { letters, runs, moved: new Set(strays.flat()) });
  const places = new Map(strays.map((stray) => [stray, markersOf(stray.slice(0, 1)).filter(isNew).map((id) => placeAfter(groups, [stray, before(id)]))[0]]));
  const homes = byKey(strays, (stray) => places.get(stray));
  const withStrays = (section: readonly Run[]): Run[] => section.flatMap((run) => [...(homes.get(run) ?? []).flat(), run]);
  return sections
    .filter((section) => places.get(section) === undefined)
    .flatMap((section) => (places.has(section) ? section.map((run) => [run]) : [withStrays(section)]))
    .map((group) => blockOf(group));
};

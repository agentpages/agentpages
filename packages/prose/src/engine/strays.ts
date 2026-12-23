import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import { idsOf, itemOf, keyOf, type Letter, lettersIn, yjsOf } from "../model/again.js";
import { lengthOf, type Run, typeIn } from "../model/flat.js";
import { blockOf, groupsIn } from "../model/nested.js";
import { byKey, lastUpTo } from "../model/ranges.js";
import { rootsOf } from "../model/roots.js";

const CELL = ["cell", "row", "end"];

/** What a row or a cell can stand before in a table. */
const BEFORE = new Map<string, readonly string[]>([
  ["row", ["row", "end"]],
  ["cell", CELL],
]);

/** What the row or cell outside every table that some runs begin can stand before, or nothing for a block. */
const beforeOf = ([run]: readonly Run[]): readonly string[] | undefined => (run === undefined ? undefined : BEFORE.get(typeIn(run)));

/** The blocks of a text, with each cell outside every table that a merge brought as one with the text it holds. */
const sectionsOf = (groups: readonly Run[][], isBrought: (run: Run) => boolean): Run[][] =>
  groups.reduce<Run[][]>((sections, group) => {
    const last = sections.at(-1) ?? [];
    const isHeld = beforeOf(last) === CELL && group.every((run) => typeIn(run) === "textblock") && [...last, ...group].every(isBrought);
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
  const runOf = (item: Y.Item): Run | undefined => idsOf(item).flatMap((id) => standing.get(keyOf(rootOf(id))) ?? []).findLast((run) => !moved.has(run));
  return (id) => {
    let item = itemOf(yjs, id);
    while (item !== null && runOf(item) === undefined) item = item.left;
    return item === null ? undefined : runOf(item);
  };
};

/** Where the marker of a run is in its text. */
const markerAt = ({ start, ops }: Run): number => start + lengthOf(ops);

/** A section with what it can stand before, if it is a row or a cell outside every table. */
const strayOf = (section: Run[]): [Run[], readonly string[]][] => {
  const before = beforeOf(section);
  return before === undefined ? [] : [[section, before]];
};

/** The run that a row or a cell goes before in the table of the run it stood after, if that is in one. */
const placeAfter = (groups: readonly Run[][], [before, run]: [readonly string[], Run | undefined]): Run | undefined => {
  const group = groups.find((runs) => runs.some((each) => each === run)) ?? [];
  return group.slice(group.findIndex((each) => each === run) + 1).find((each) => before.includes(typeIn(each)));
};

/**
 * The blocks of a text, with the rows and cells that a merge brought outside every table in the table that they stood
 * in, after what they stood after. Who undoes that they removed one brings it where the table was, which a restore may
 * have written anew elsewhere.
 */
export const straysHomed = (text: Y.Text, isNew: (id: Y.ID) => boolean): readonly Node[] => {
  const groups = groupsIn(text);
  const [letters, runs] = [lettersIn(text), groups.flat()];
  const markerOf = (run: Run): Letter[] => letters.slice(markerAt(run), markerAt(run) + 1);
  const brought = new Set(letters.filter(({ id }) => isNew(id)).map(({ at }) => at));
  const sections = sectionsOf(groups, (run) => brought.has(markerAt(run)));
  const parts = new Map(sections.flatMap(strayOf));
  const strays = [...parts.keys()];
  const standing = standingBefore(text, { letters, runs, moved: new Set(strays.flat()) });
  const places = new Map([...parts].map(([stray, before]) => [stray, stray.flatMap(markerOf).map(({ id }) => placeAfter(groups, [before, standing(id)]))[0]]));
  const homes = byKey(strays, (stray) => places.get(stray));
  const withStrays = (section: readonly Run[]): Run[] => section.flatMap((run) => [...(homes.get(run) ?? []).flat(), run]);
  return sections
    .filter((section) => places.get(section) === undefined)
    .flatMap((section) => (places.has(section) ? section.map((run) => [run]) : [withStrays(section)]))
    .map((group) => blockOf(group));
};

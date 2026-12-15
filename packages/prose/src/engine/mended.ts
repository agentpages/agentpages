import type * as Y from "yjs";
import { runsIn } from "../model/flat.js";
import type { Random } from "../model/ids.js";
import { textOf } from "./fold.js";
import { home } from "./home.js";
import { identify, namingOf } from "./identify.js";
import { tablesMended } from "./tables.js";

/** Gives every block an id of its own, and letters that no block holds a paragraph, makes every table whole, and says what it did. */
export const mended = (yjs: Y.Doc, { random, isNew }: { random: Random; isNew?: (id: Y.ID) => boolean }): string[] => {
  const text = textOf(yjs);
  const runs = runsIn(text);
  const naming = namingOf(runs, random);
  const given = identify(runs, naming);
  return [...home(text, [runs, naming]), ...given, ...tablesMended(yjs, { naming, isNew })];
};

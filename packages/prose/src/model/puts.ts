import type * as Y from "yjs";
import { putCovered } from "./cover.js";
import { allWritten, AT_ONCE, type Put, type TextWrite, type YjsWrite } from "./writing.js";

/** What makes each change say at once which spans the letters and markers it puts in have. */
interface Putting {
  /** A change whose puts are to be noted once it is made. */
  noted: (write: TextWrite) => YjsWrite;
  /** Says it of all that was noted. */
  closing: () => void;
}

export const puttingIn = (yjs: Y.Doc): Putting => {
  let puts: Put[] = [];
  return {
    noted: (write) => ({ ...write, act: () => { for (const put of write.act()) puts.push(put); } }),
    closing: () => {
      const all = puts;
      puts = [];
      allWritten(yjs, [putCovered(yjs, all), AT_ONCE]);
    },
  };
};

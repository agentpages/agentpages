import * as Y from "yjs";
import { writtenSince } from "./again.js";
import { putCovered, type Put } from "./cover.js";
import { allWritten, AT_ONCE, type TextWrite } from "./writing.js";

/** What makes each change say at once which spans the letters and markers it puts in have. */
interface Putting {
  /** A change that is to be noted once it is made. */
  noted: (write: TextWrite) => TextWrite;
  /** Says it of all that was noted. */
  closing: () => void;
}

export const puttingIn = (yjs: Y.Doc): Putting => {
  let puts: Put[] = [];
  return {
    noted: (write) => {
      if (!("covers" in write)) return write;
      const noting = (): void => {
        const since = Y.getState(yjs.store, yjs.clientID);
        write.act();
        puts.push({ ids: writtenSince(yjs, since), covers: write.covers });
      };
      return { ...write, act: noting };
    },
    closing: () => {
      const all = puts;
      puts = [];
      allWritten(yjs, [putCovered(yjs, all), AT_ONCE]);
    },
  };
};

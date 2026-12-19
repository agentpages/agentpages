import * as Y from "yjs";

/** The run of the one letter or marker at a place of a text, as `spans` names letters. */
export const runAt = (text: Y.Text, at: number): string => {
  const { client, clock } = Y.createRelativePositionFromTypeIndex(text, at).item ?? Y.createID(0, 0);
  return `${String(client)}.${String(clock)}.1`;
};

import * as Y from "yjs";

type Structs = ReturnType<typeof Y.decodeUpdate>;

type Deletes = Structs["ds"];

interface Letter {
  client: number;
  clock: number;
  letter: string;
}

const lettersIn = (struct: unknown): Letter[] => {
  if (!(struct instanceof Y.Item) || !(struct.content instanceof Y.ContentString)) return [];
  const { id, content } = struct;
  return content.str.split("").map((letter, at) => ({ client: id.client, clock: id.clock + at, letter }));
};

const isIn =
  ({ clients }: Deletes) =>
  ({ client, clock }: Letter): boolean =>
    clients.get(client)?.some((range) => clock >= range.clock && clock < range.clock + range.len) === true;

/** The letters that a transaction removed. */
const removedBy = (transaction: Y.Transaction): Letter[] => {
  const letters: Letter[] = [];
  Y.iterateDeletedStructs(transaction, transaction.deleteSet, (struct) => {
    letters.push(...lettersIn(struct));
  });
  return letters;
};

/** The letters of an update that have no place: their block was removed before they came. */
const homelessIn = ({ doc, beforeState, afterState }: Y.Transaction, { structs }: Structs): Letter[] => {
  const isNew = ({ client, clock }: Letter): boolean => clock >= (beforeState.get(client) ?? 0) && clock < (afterState.get(client) ?? 0);
  const isHomeless = ({ client, clock }: Letter): boolean => Y.getItem(doc.store, Y.createID(client, clock)) instanceof Y.GC;
  return structs.flatMap(lettersIn).filter((letter) => isNew(letter) && isHomeless(letter));
};

const inOrder = (letters: Letter[]): Letter[] => letters.toSorted((one, other) => one.client - other.client || one.clock - other.clock);

/** What each person wrote, in the order it was typed. */
const textsOf = (letters: Letter[]): string[] => {
  const texts = new Map<number, string>();
  for (const { client, letter } of inOrder(letters)) texts.set(client, (texts.get(client) ?? "") + letter);
  return [...texts.values()].filter((text) => text.trim() !== "");
};

/**
 * Merges an update, and returns the texts that are lost by it: letters that are gone though it does not say it
 * deletes them. A person typed them into a block that another one removed, or moved, without having seen them.
 */
export const merged = (yjs: Y.Doc, update: Uint8Array): string[] => {
  const decoded = Y.decodeUpdate(update);
  const lost: Letter[] = [];
  const look = (transaction: Y.Transaction): void => {
    lost.push(...[...removedBy(transaction), ...homelessIn(transaction, decoded)].filter((letter) => !isIn(decoded.ds)(letter)));
  };
  yjs.on("beforeObserverCalls", look);
  Y.applyUpdate(yjs, update);
  yjs.off("beforeObserverCalls", look);
  return textsOf(lost);
};

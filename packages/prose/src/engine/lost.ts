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
    for (const letter of lettersIn(struct)) letters.push(letter);
  });
  return letters;
};

/** The letters of an update that have no place: their block was removed before they came. */
const homelessIn = ({ doc, beforeState }: Y.Transaction, { structs }: Structs): Letter[] => {
  const isNew = ({ client, clock }: Letter): boolean => clock >= (beforeState.get(client) ?? 0) && clock < Y.getState(doc.store, client);
  const isHomeless = ({ client, clock }: Letter): boolean => Y.getItem(doc.store, Y.createID(client, clock)) instanceof Y.GC;
  return structs.flatMap(lettersIn).filter((letter) => isNew(letter) && isHomeless(letter));
};

/** Letters that are lost: the text they are, and where each of them is. */
export interface Lost {
  text: string;
  letters: Letter[];
}

/** What each person wrote, in the order it was typed. */
const textsOf = (letters: Letter[]): Lost[] => {
  const texts = new Map<number, Letter[]>();
  for (const letter of letters) {
    const some = texts.get(letter.client) ?? [];
    some.push(letter);
    texts.set(letter.client, some);
  }
  return [...texts.values()].map((some) => ({ text: some.map(({ letter }) => letter).join(""), letters: some })).filter(({ text }) => text.trim() !== "");
};

/** What merging an update did: the transaction, and the texts that it lost. */
export interface Merged {
  transaction: Y.Transaction;
  lost: Lost[];
}

/**
 * Merges an update. The texts that it loses are letters that are gone though it does not say it deletes them: a person
 * typed them into a block that another one removed, or moved, without having seen them.
 */
export const merged = (yjs: Y.Doc, update: Uint8Array): Merged => {
  const decoded = Y.decodeUpdate(update);
  return yjs.transact((transaction) => {
    Y.applyUpdate(yjs, update);
    const lost = [...removedBy(transaction), ...homelessIn(transaction, decoded)].filter((letter) => !isIn(decoded.ds)(letter));
    return { transaction, lost: textsOf(lost) };
  });
};

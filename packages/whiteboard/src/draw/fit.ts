/** The smallest that words are shown (BOARD-22). */
const SMALLEST = 10;

/** Words, the room that there is for them, and how large they are where that is enough. */
export interface RoomyWords {
  words: HTMLElement;
  room: readonly [width: number, height: number];
  size: number;
}

/** Words whose size is sought: it is `least` at least and `most` at most. */
interface Sought extends RoomyWords {
  least: number;
  most: number;
}

const isFitting = ({ words, room: [, height] }: RoomyWords): boolean => words.offsetHeight <= height && words.scrollWidth <= words.clientWidth;

const triedOf = ({ least, most }: Sought): number => Math.ceil((least + most) / 2);

const write = (one: Sought): void => {
  one.words.style.fontSize = `${String(triedOf(one))}px`;
};

const narrowed = (one: Sought): Sought => {
  const tried = triedOf(one);
  return isFitting(one) ? { ...one, least: tried } : { ...one, most: tried - 1 };
};

/** Looks for the largest size that fits. Gives the words that are as small as they get. */
const search = (all: readonly Sought[]): Sought[] => {
  all.forEach(write);
  const open = all.filter(({ least, most }) => least < most);
  const found = all.filter(({ least, most }) => least >= most && most <= SMALLEST);
  return open.length === 0 ? found : [...found, ...search(open.map(narrowed))];
};

/**
 * Makes words smaller until there is room for them. It writes and then reads all of them at once, so that the browser lays
 * them out a few times in all. The smallest are broken where their box ends, and what is still too much is cut off.
 */
export const fitWords = (all: readonly RoomyWords[]): void => {
  const tooLarge = all.filter((one) => !isFitting(one));
  const smallest = search(tooLarge.map(({ words, room, size }) => ({ words, room, size, least: SMALLEST, most: size - 1 })));
  for (const { words, room: [, height] } of smallest) {
    words.classList.add("tight");
    words.style.maxHeight = `${String(height)}px`;
  }
};

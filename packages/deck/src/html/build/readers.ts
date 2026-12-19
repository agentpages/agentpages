import { Lists } from "./lists.js";
import type { HtmlMaking } from "./making.js";
import { Pictures } from "./pictures.js";
import { Tables } from "./tables.js";
import { Texts } from "./texts.js";
import { Wholes } from "./wholes.js";
import { Wording } from "./words.js";

/** What reads each sort of element. */
export interface Readers {
  wording: Wording;
  texts: Texts;
  wholes: Wholes;
  pictures: Pictures;
}

export const readersOf = (making: HtmlMaking): Readers => {
  const wording = new Wording(making);
  return { wording, texts: new Texts(wording, new Lists(making, wording)), wholes: new Wholes(making, new Tables(making, wording)), pictures: new Pictures(making) };
};

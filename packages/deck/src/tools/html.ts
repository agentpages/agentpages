import { ID_PATTERN } from "@agentpages/protocol";
import { type HtmlInput, type HtmlResult, readHtml } from "../html/read.js";
import type { HtmlSlide } from "../html/share/store.js";
import type { Draft } from "./draft.js";
import { refusedFor } from "./refused.js";
import { addingOps } from "./set-theme.js";
import { within } from "./snapshot.js";

/** Some HTML, and what it is for. */
interface Written {
  html: string;
  as: HtmlInput["as"];
  /** The elements it takes the place of, whose ids it may have. */
  replaced?: ReadonlySet<string>;
}

/** HTML as the deck has it, in which every slide and element has an id. */
export interface ReadIn extends HtmlResult {
  slides: (HtmlSlide & { id: string })[];
  /** The ids of elements to which the HTML gave none. */
  unnamed: ReadonlySet<string>;
}

const CANVAS = { "16:9": { width: 1920, height: 1080 }, "4:3": { width: 1440, height: 1080 } } as const;

const mustBeFree = ({ taken }: Draft, id: string): string => {
  if (!ID_PATTERN.test(id)) throw refusedFor("attribute_value", `<section>: id is ${JSON.stringify(id)}, and takes 1 to 128 letters, digits, _ and -.`);
  if (taken.has(id)) throw refusedFor("id_taken", `<section id="${id}">: something in the deck has or had this id. Give the slide another, or none.`);
  taken.add(id);
  return id;
};

const readWith = (draft: Draft, { html, as, replaced = new Set() }: Written): { read: HtmlResult; unnamed: Set<string> } => {
  const { now: { deck, slides }, files, newId, taken } = draft;
  const unnamed = new Set<string>();
  const naming = (): string => {
    const id = newId();
    unnamed.add(id);
    return id;
  };
  const free = new Set([...taken].filter((id) => !replaced.has(id)));
  const found = readHtml({ html, as, canvas: CANVAS[deck.attributes.size ?? "16:9"], theme: deck.theme, hasSlides: slides.size > 0, taken: free, files, newId: naming });
  if ("ok" in found) return { read: found.ok, unnamed };
  throw refusedFor(found.faults[0]?.code ?? "limit", found.faults.map(({ message }) => message).join("\n"));
};

/** Reads HTML for the deck, and adds to the theme what it brings. `kept` is the id of the slide that the first one is. */
export const readInto = (draft: Draft, { kept, ...written }: Written & { kept?: string }): ReadIn => {
  const { read, unnamed } = readWith(draft, written);
  const { slides, added, notices } = read;
  for (const { id } of slides.flatMap(({ slide }) => within(slide.elements))) draft.taken.add(id);
  const named = slides.map((one, at) => Object.assign({}, one, { id: at === 0 && kept !== undefined ? kept : idFor(draft, one.id) }));
  draft.share(addingOps(added));
  for (const notice of notices) draft.notices.add(notice);
  return { ...read, slides: named, unnamed };
};

const idFor = (draft: Draft, id: string | undefined): string => (id === undefined ? draft.newId() : mustBeFree(draft, id));

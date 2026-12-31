import type { SlideElement } from "@agentpages/deck";
import { wordsOfText } from "../../draw/title.js";
import type { Contents } from "../../words/words.js";
import type { SlideScene } from "../scene/scene.js";

/** What texts are by their tags. Only a text has a tag. */
const TEXTS: ReadonlyMap<string | undefined, string> = new Map([["h1", "Heading"], ["h2", "Heading"], ["h3", "Heading"], ["ul", "List"], ["ol", "List"], ["table", "Table"], ["pre", "Code"]]);

const KINDS = { text: "Text", group: "Group", picture: "Picture", video: "Video", shape: "Shape", line: "Line", chart: "Chart", drawing: "Drawing", frame: "Page" } as const;

const MOST_WORDS = 80;

const kindInWords = ({ kind, children, attributes: { tag } }: SlideElement): string => {
  if (kind === "group") return `${KINDS.group} of ${String(children.length)}`;
  return TEXTS.get(tag) ?? KINDS[kind];
};

/** An element in words, for who does not see it. */
const nameOfElement = (one: SlideElement, contents: Contents): string => {
  const { alt, title, locked } = one.attributes;
  const says = alt ?? title ?? wordsOfText(one, contents);
  return `${kindInWords(one)}${says === "" ? "" : `: ${says.slice(0, MOST_WORDS)}`}${locked === true ? ", locked" : ""}`;
};

/** What is selected, in words. */
export const selectionInWords = (scene: SlideScene, ids: readonly string[]): string => {
  const [first, ...others] = ids;
  if (first === undefined) return "Nothing selected";
  if (others.length > 0) return `${String(ids.length)} selected`;
  const { one, around } = scene.element(first);
  const beside = scene.within(around.at(-1));
  return `${nameOfElement(one, scene.source.contents)}, ${String(beside.findIndex(({ id }) => id === first) + 1)} of ${String(beside.length)}`;
};

/** Where what is selected is, in words. */
export const placeInWords = (scene: SlideScene, ids: readonly string[]): string => {
  const [first] = ids;
  if (first === undefined) return "";
  const { left, top, width, height, angle } = scene.areaOf(first);
  const [x, y, across, down] = [left, top, width, height].map((length) => String(Math.round(length)));
  return `At ${String(x)}, ${String(y)}, ${String(across)} by ${String(down)}${angle === 0 ? "" : `, turned ${String(Math.round(angle))} degrees`}`;
};

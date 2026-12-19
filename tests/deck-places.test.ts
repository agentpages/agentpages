import { readSlide } from "@agentpages/deck";
import { expect, test } from "vitest";
import type * as Y from "yjs";
import { slideWith, SLIDES } from "./support/deck-live.ts";
import { opened, thing } from "./support/things-live.ts";
import { seeded } from "./support/random.ts";

const IDS = ["a", "b", "c", "d"];

/** How many places the things of a slide have among them. */
const placesIn = (yjs: Y.Doc): number => new Set(IDS.map((id) => JSON.stringify(yjs.getMap("elements").get(`${id}/place`)))).size;

/** The things in an order of chance. */
const shuffled = (random: () => number): string[] => IDS.map((id): [string, number] => [id, random()]).toSorted(([, one], [, other]) => one - other).map(([id]) => id);

const lineOf = (yjs: Y.Doc): string => readSlide(yjs).slide.elements.map(({ id }) => id).join("");

test.each([
  ["before", ([id, of]: string[]) => `${String(id)}${String(of)}`],
  ["after", ([id, of]: string[]) => `${String(of)}${String(id)}`],
] as const)("[THING-2] [THING-3] whatever a move to %s another draws, it stands there, and no two things have one order", (side, standing) => {
  const random = seeded(5);
  const yjs = opened(slideWith(...IDS.map((id) => thing(id))));
  const left = Array.from({ length: 2500 }, () => {
    const [id = "", of = ""] = shuffled(random);
    SLIDES.edit(yjs, { ops: [{ op: "move", root: "elements", ids: [id], at: { side, of } }], random });
    return `${String(placesIn(yjs))} places, stands there: ${String(lineOf(yjs).includes(standing([id, of])))}`;
  });

  expect([...new Set(left)]).toStrictEqual(["4 places, stands there: true"]);
});

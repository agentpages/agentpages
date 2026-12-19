import { expect, test } from "vitest";
import { resized, room } from "../support/layout.ts";
import { viewThings } from "../support/slides-things.ts";
import { partsFrom, partsIn, sectionIn, viewDeck } from "../support/slides-view.ts";

const boxOf = (id: string, [left, top]: [number, number]): string => `<shape id="${id}" kind="rect" style="position:absolute;left:${String(left)}px;top:${String(top)}px;width:100px;height:60px"></shape>`;

const between = (said: string, border = "4px solid #ff0000"): Promise<string[]> => partsFrom(`${boxOf("a", [100, 100])}${boxOf("b", [500, 300])}${boxOf("c", [100, 500])}<line ${said} style="border:${border}"></line>`);

const RED = "stroke=#ff0000 stroke-width=4 fill=none";

const PATHS: [said: string, path: string][] = [
  ['from="a" to="b"', "M200 130L500 330"],
  ['from="b" to="a"', "M500 330L200 130"],
  ['from="a" to="c"', "M150 160L150 500"],
  ['from="c" to="a"', "M150 500L150 160"],
  ['from="10,20" to="10,20"', "M10 20L10 20"],
  ['from="a.right" to="b.left" route="elbow"', "M200 130H350V330H500"],
  ['from="a.bottom" to="b.top" route="elbow"', "M150 160V230H550V300"],
  ['from="a.top" to="b.top" route="elbow"', "M150 100V60H550V300"],
  ['from="a.bottom" to="b.bottom" route="elbow"', "M150 160V400H550V360"],
  ['from="a.right" to="b.right" route="elbow"', "M200 130H640V330H600"],
  ['from="b.left" to="a.left" route="elbow"', "M500 330H60V130H100"],
  ['from="a.right" to="b.top" route="elbow"', "M200 130H550V300"],
  ['from="a.bottom" to="b.left" route="elbow"', "M150 160V330H500"],
  ['from="a" to="250,190" route="elbow"', "M150 160V190H250"],
  ['from="a" to="250,220" route="elbow"', "M150 160V220H250"],
  ['from="a" to="250,189" route="elbow"', "M200 130H225V189H250"],
  ['from="250,189" to="a" route="elbow"', "M250 189H225V130H200"],
  ['from="a.right" to="b.left" route="curve"', "M200 130C363.89 130 336.11 330 500 330"],
  ['from="10,20" to="30,20" route="curve"', "M10 20C50 20 -10 20 30 20"],
  ['from="10,20" to="10,40" route="curve"', "M10 20C10 60 10 0 10 40"],
];

test.each(PATHS)("[DECK-27] the line %s goes %s", async (said, path) => {
  expect(await between(`${said} head="none"`)).toStrictEqual([`path d=${path} ${RED}`]);
});

const HEADS: [said: string, parts: string[]][] = [
  ['from="a.right" to="b.left" route="elbow"', [`path d=M200 130H340.1V330H480.2 ${RED}`, "path d=M0 0L22 11V-11Z fill=#ff0000 transform=translate(500 330) rotate(180)"]],
  ['from="a.bottom" to="b.bottom" route="elbow" head="start"', [`path d=M150 179.8V400H550V360 ${RED}`, "path d=M0 0L22 11V-11Z fill=#ff0000 transform=translate(150 160) rotate(90)"]],
  ['from="a" to="b" head="both"', [`path d=M216.47 140.98L483.53 319.02 ${RED}`, "path d=M0 0L22 11V-11Z fill=#ff0000 transform=translate(200 130) rotate(33.69)", "path d=M0 0L22 11V-11Z fill=#ff0000 transform=translate(500 330) rotate(-146.31)"]],
];

test.each(HEADS)("[DECK-27] the line %s has its heads, and stops before their tips", async (said, parts) => {
  expect(await between(said)).toStrictEqual(parts);
});

test("[DECK-25] a line without a border is not drawn, and a thick one has a larger head", async () => {
  expect(await between('from="a" to="b"', "none")).toStrictEqual([]);
  expect((await between('from="a.right" to="b.left"', "8px solid #ff0000")).at(-1)).toContain("M0 0L34 17V-17Z");
});

const drawnLine = (said: string): string => `<section>${boxOf("a", [100, 100])}${boxOf("b", [500, 300])}<div style="position:absolute;left:30px;top:40px"><line ${said} style="border:4px solid #ff0000"></line></div></section>`;

test("[DECK-27] a line in a group is drawn where the group is not", async () => {
  const svg = sectionIn(await viewDeck({ html: drawnLine('from="a" to="b"') })).querySelector("line svg");

  expect([svg?.getAttribute("width"), svg?.getAttribute("height"), svg?.querySelector("g")?.getAttribute("transform")]).toStrictEqual(["1", "1", "translate(-30 -40)"]);
});

const SHAPE = { id: "a", kind: "shape", set: { shape: "rect", position: "absolute", width: "100px", height: "60px" } };

const STROKE = { "border-top": "4px solid #ff0000" };

test.each([
  { from: { element: "a" }, to: { element: "z" } },
  { from: { element: "z" }, to: { element: "a" } },
  { from: { element: "a" } },
  { to: { element: "a" } },
])("[DECK-27] the line %j, which has an end at nothing, is not drawn until it has", async (ends) => {
  const { deck, change } = await viewThings([SHAPE, { id: "l", kind: "line", set: { ...STROKE, head: "none", ...ends } }]);
  const before = partsIn(deck);
  await change({ op: "set", root: "elements", id: "l", set: { from: { element: "a", side: "right" }, to: { x: 300, y: 30 } } });

  expect([before, partsIn(deck), partsIn(deck, ".strip")]).toStrictEqual([[], [`path d=M100 30L300 30 ${RED}`], [`path d=M100 30L300 30 ${RED}`]]);
});

test("[DECK-27] a line follows its ends when a picture has loaded, and waits while the slide has no room", async () => {
  const { stage } = room;
  room.stage = { width: 0, height: 0 };
  const deck = await viewDeck({ html: `<section><img id="p" src="file:dusk" alt="" style="position:absolute;width:100px;height:60px"><line from="p.right" to="300,30" head="none" style="border:4px solid #ff0000"></line></section>` });
  const before = partsIn(deck);
  room.stage = stage;
  resized();
  const after = partsIn(deck);
  const picture = sectionIn(deck).querySelector("img");
  picture?.style.setProperty("width", "200px");
  picture?.dispatchEvent(new Event("load"));

  expect([before, after, partsIn(deck)]).toStrictEqual([[], [`path d=M100 30L300 30 ${RED}`], [`path d=M200 30L300 30 ${RED}`]]);
});

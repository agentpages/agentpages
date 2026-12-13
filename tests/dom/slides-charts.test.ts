import { expect, test } from "vitest";
import { wordsOf } from "../support/slides.ts";
import { partsFrom, onSlideIn, partsIn, sectionIn, type ViewedDeck, viewDeck } from "../support/slides-view.ts";

interface Charted {
  said: object;
  rows: string;
  look?: string;
}

const chart = ({ said, rows, look = "" }: Charted): Promise<string[]> => partsFrom(`<chart style="position:absolute;width:420px;height:200px;font-size:10px;${look}">${JSON.stringify(said)}\n\n${rows}</chart>`);

const chartIn = (deck: ViewedDeck): string => onSlideIn(deck, "chart").dataset.element ?? "";

/** A chart whose rows an agent wrote as they are. */
const written = async (csv: string, said: object = {}): Promise<string[]> => {
  const deck = await viewDeck({ html: `<section><chart style="position:absolute;width:420px;height:200px;font-size:10px">${JSON.stringify({ mark: "point", axis: false, labels: true, ...said })}\n\nm,A\nx,1</chart></section>` });
  await deck.commit(wordsOf(chartIn(deck), { csv }));
  await deck.pass();
  return only(partsIn(deck), "text").map((text) => text.replace(/^.*(?:opacity=0.85|font-weight=600|fill=currentColor) ?/u, ""));
};

/** The parts of a chart with a tag, as what they say without what all of them say. */
const only = (parts: readonly string[], tag: string): string[] => parts.filter((part) => part.startsWith(`${tag} `)).map((part) => part.slice(tag.length + 1));

const numbersOf = async (charted: Charted): Promise<string[]> => only(await chart(charted), "text").filter((text) => text.includes("anchor=end")).map((text) => text.split(" ").at(-1) ?? "");

test("[DECK-25] bars stand on a scale with round steps, over their names", async () => {
  expect(await chart({ said: { mark: "bar" }, rows: "m,A\nx,1\ny,2" })).toMatchInlineSnapshot(`
    [
      "line x1=24 x2=420 y1=182 y2=182 stroke=currentColor stroke-opacity=0.6 stroke-width=2",
      "text x=19 y=185.5 text-anchor=end fill=currentColor opacity=0.75 0",
      "line x1=24 x2=420 y1=138.25 y2=138.25 stroke=currentColor stroke-opacity=0.18 stroke-width=1",
      "text x=19 y=141.75 text-anchor=end fill=currentColor opacity=0.75 0.5",
      "line x1=24 x2=420 y1=94.5 y2=94.5 stroke=currentColor stroke-opacity=0.18 stroke-width=1",
      "text x=19 y=98 text-anchor=end fill=currentColor opacity=0.75 1",
      "line x1=24 x2=420 y1=50.75 y2=50.75 stroke=currentColor stroke-opacity=0.18 stroke-width=1",
      "text x=19 y=54.25 text-anchor=end fill=currentColor opacity=0.75 1.5",
      "line x1=24 x2=420 y1=7 y2=7 stroke=currentColor stroke-opacity=0.18 stroke-width=1",
      "text x=19 y=10.5 text-anchor=end fill=currentColor opacity=0.75 2",
      "text x=123 y=196 text-anchor=middle fill=currentColor opacity=0.85 x",
      "text x=321 y=196 text-anchor=middle fill=currentColor opacity=0.85 y",
      "rect x=51.72 y=94.5 width=139.56 height=87.5 fill=#3366cc",
      "rect x=249.72 y=7 width=139.56 height=175 fill=#3366cc",
    ]
  `);
});

test("[DECK-25] a chart has its title, its names of columns, and the number at each bar, which may be under zero", async () => {
  expect(await chart({ said: { labels: true, title: "T", unit: ["$", "k"] }, rows: "m,A,B\nx,1,2\ny,2,-3" })).toMatchInlineSnapshot(`
    [
      "text x=0 y=10 text-anchor=start fill=currentColor font-weight=600 T",
      "rect x=30 y=21.5 width=8 height=8 rx=3 fill=#3366cc",
      "text x=41 y=29 text-anchor=start fill=currentColor A",
      "rect x=58 y=21.5 width=8 height=8 rx=3 fill=#e07a3f",
      "text x=69 y=29 text-anchor=start fill=currentColor B",
      "line x1=30 x2=420 y1=182 y2=182 stroke=currentColor stroke-opacity=0.18 stroke-width=1",
      "text x=25 y=185.5 text-anchor=end fill=currentColor opacity=0.75 -$3k",
      "line x1=30 x2=420 y1=154.8 y2=154.8 stroke=currentColor stroke-opacity=0.18 stroke-width=1",
      "text x=25 y=158.3 text-anchor=end fill=currentColor opacity=0.75 -$2k",
      "line x1=30 x2=420 y1=127.6 y2=127.6 stroke=currentColor stroke-opacity=0.18 stroke-width=1",
      "text x=25 y=131.1 text-anchor=end fill=currentColor opacity=0.75 -$1k",
      "line x1=30 x2=420 y1=100.4 y2=100.4 stroke=currentColor stroke-opacity=0.6 stroke-width=2",
      "text x=25 y=103.9 text-anchor=end fill=currentColor opacity=0.75 $0k",
      "line x1=30 x2=420 y1=73.2 y2=73.2 stroke=currentColor stroke-opacity=0.18 stroke-width=1",
      "text x=25 y=76.7 text-anchor=end fill=currentColor opacity=0.75 $1k",
      "line x1=30 x2=420 y1=46 y2=46 stroke=currentColor stroke-opacity=0.18 stroke-width=1",
      "text x=25 y=49.5 text-anchor=end fill=currentColor opacity=0.75 $2k",
      "text x=127.5 y=196 text-anchor=middle fill=currentColor opacity=0.85 x",
      "text x=322.5 y=196 text-anchor=middle fill=currentColor opacity=0.85 y",
      "rect x=57.3 y=73.2 width=67.2 height=27.2 fill=#3366cc",
      "rect x=252.3 y=46 width=67.2 height=54.4 fill=#3366cc",
      "rect x=127.5 y=46 width=67.2 height=54.4 fill=#e07a3f",
      "rect x=322.5 y=100.4 width=67.2 height=81.6 fill=#e07a3f",
      "text x=92.4 y=68.2 text-anchor=middle fill=currentColor font-weight=600 $1k",
      "text x=287.4 y=41 text-anchor=middle fill=currentColor font-weight=600 $2k",
      "text x=162.6 y=41 text-anchor=middle fill=currentColor font-weight=600 $2k",
      "text x=357.6 y=95.4 text-anchor=middle fill=currentColor font-weight=600 -$3k",
    ]
  `);
});

test("[DECK-25] stacked bars have their numbers in them, in the ink that reads, and the sum on top", async () => {
  expect(await chart({ said: { stacked: true, labels: true, colors: ["#ffff00", "#000000"] }, rows: "m,A,B\nx,1,2\ny,2,3" })).toMatchInlineSnapshot(`
    [
      "rect x=12 y=2.5 width=8 height=8 rx=3 fill=#ffff00",
      "text x=23 y=10 text-anchor=start fill=currentColor A",
      "rect x=40 y=2.5 width=8 height=8 rx=3 fill=#000000",
      "text x=51 y=10 text-anchor=start fill=currentColor B",
      "line x1=12 x2=420 y1=182 y2=182 stroke=currentColor stroke-opacity=0.6 stroke-width=2",
      "text x=7 y=185.5 text-anchor=end fill=currentColor opacity=0.75 0",
      "line x1=12 x2=420 y1=152.4 y2=152.4 stroke=currentColor stroke-opacity=0.18 stroke-width=1",
      "text x=7 y=155.9 text-anchor=end fill=currentColor opacity=0.75 1",
      "line x1=12 x2=420 y1=122.8 y2=122.8 stroke=currentColor stroke-opacity=0.18 stroke-width=1",
      "text x=7 y=126.3 text-anchor=end fill=currentColor opacity=0.75 2",
      "line x1=12 x2=420 y1=93.2 y2=93.2 stroke=currentColor stroke-opacity=0.18 stroke-width=1",
      "text x=7 y=96.7 text-anchor=end fill=currentColor opacity=0.75 3",
      "line x1=12 x2=420 y1=63.6 y2=63.6 stroke=currentColor stroke-opacity=0.18 stroke-width=1",
      "text x=7 y=67.1 text-anchor=end fill=currentColor opacity=0.75 4",
      "line x1=12 x2=420 y1=34 y2=34 stroke=currentColor stroke-opacity=0.18 stroke-width=1",
      "text x=7 y=37.5 text-anchor=end fill=currentColor opacity=0.75 5",
      "text x=114 y=196 text-anchor=middle fill=currentColor opacity=0.85 x",
      "text x=318 y=196 text-anchor=middle fill=currentColor opacity=0.85 y",
      "rect x=40.56 y=152.4 width=143.88 height=29.6 fill=#ffff00",
      "rect x=244.56 y=122.8 width=143.88 height=59.2 fill=#ffff00",
      "rect x=40.56 y=93.2 width=143.88 height=59.2 fill=#000000",
      "rect x=244.56 y=34 width=143.88 height=88.8 fill=#000000",
      "text x=114 y=170.7 text-anchor=middle fill=#111111 1",
      "text x=318 y=155.9 text-anchor=middle fill=#111111 2",
      "text x=114 y=126.3 text-anchor=middle fill=#ffffff 2",
      "text x=114 y=88.2 text-anchor=middle fill=currentColor font-weight=600 3",
      "text x=318 y=81.9 text-anchor=middle fill=#ffffff 3",
      "text x=318 y=29 text-anchor=middle fill=currentColor font-weight=600 5",
    ]
  `);
});

test("[DECK-25] a line goes past a cell without a number, and stays in the range it was given", async () => {
  expect(await chart({ said: { mark: "line", axis: false, range: [0, 4], labels: true }, rows: 'm,A\n"x, ""q""",1\ny,\nz,9\nw,-5' })).toMatchInlineSnapshot(`
    [
      "text x=52.5 y=196 text-anchor=middle fill=currentColor opacity=0.85 x, "q"",
      "text x=157.5 y=196 text-anchor=middle fill=currentColor opacity=0.85 y",
      "text x=262.5 y=196 text-anchor=middle fill=currentColor opacity=0.85 z",
      "text x=367.5 y=196 text-anchor=middle fill=currentColor opacity=0.85 w",
      "path d=M52.5 140.75L262.5 17L367.5 182 fill=none stroke=#3366cc stroke-width=5 stroke-linejoin=round",
      "circle cx=52.5 cy=140.75 r=7 fill=#3366cc",
      "circle cx=262.5 cy=17 r=7 fill=#3366cc",
      "circle cx=367.5 cy=182 r=7 fill=#3366cc",
      "text x=52.5 y=135.75 text-anchor=middle fill=currentColor font-weight=600 1",
      "text x=262.5 y=12 text-anchor=middle fill=currentColor font-weight=600 9",
      "text x=367.5 y=177 text-anchor=middle fill=currentColor font-weight=600 -5",
    ]
  `);
});

test("[DECK-25] an area reaches down to zero, for the columns that were chosen", async () => {
  expect(await chart({ said: { mark: "area", x: "k", y: ["B"] }, rows: "A,B,k\r\n5,1,x\r\n6,2500.5,y\r\n" })).toMatchInlineSnapshot(`
    [
      "line x1=36 x2=420 y1=182 y2=182 stroke=currentColor stroke-opacity=0.6 stroke-width=2",
      "text x=31 y=185.5 text-anchor=end fill=currentColor opacity=0.75 0",
      "line x1=36 x2=420 y1=123.67 y2=123.67 stroke=currentColor stroke-opacity=0.18 stroke-width=1",
      "text x=31 y=127.17 text-anchor=end fill=currentColor opacity=0.75 1,000",
      "line x1=36 x2=420 y1=65.33 y2=65.33 stroke=currentColor stroke-opacity=0.18 stroke-width=1",
      "text x=31 y=68.83 text-anchor=end fill=currentColor opacity=0.75 2,000",
      "line x1=36 x2=420 y1=7 y2=7 stroke=currentColor stroke-opacity=0.18 stroke-width=1",
      "text x=31 y=10.5 text-anchor=end fill=currentColor opacity=0.75 3,000",
      "text x=132 y=196 text-anchor=middle fill=currentColor opacity=0.85 x",
      "text x=324 y=196 text-anchor=middle fill=currentColor opacity=0.85 y",
      "path d=M132 181.94L324 36.14L324 182L132 182Z fill=#3366cc fill-opacity=0.35",
      "path d=M132 181.94L324 36.14 fill=none stroke=#3366cc stroke-width=5 stroke-linejoin=round",
      "circle cx=132 cy=181.94 r=7 fill=#3366cc",
      "circle cx=324 cy=36.14 r=7 fill=#3366cc",
    ]
  `);
});

test("[DECK-25] points have no line, and stand on the ones before them when they are stacked", async () => {
  const parts = await chart({ said: { mark: "point", stacked: true, axis: false }, rows: "m,A,B\nx,1,1\ny,2,2" });

  expect(parts).toHaveLength(10);
  expect(only(parts, "circle")).toMatchInlineSnapshot(`
    [
      "cx=105 cy=142.5 r=7 fill=#3366cc",
      "cx=315 cy=103 r=7 fill=#3366cc",
      "cx=105 cy=103 r=7 fill=#e07a3f",
      "cx=315 cy=24 r=7 fill=#e07a3f",
    ]
  `);
});

test("[DECK-25] a highlighted bar stands out from the others, which fade", async () => {
  const bars = only(await chart({ said: { highlight: "y" }, rows: "m,A\nx,1\ny,2" }), "rect");

  expect(bars.map((bar) => bar.includes("fill-opacity=0.35"))).toStrictEqual([true, false]);
});

test("[DECK-25] the colours of a chart go round, and may be those of the theme", async () => {
  const rows = "m,A,B,C,D,E,F,G\nx,1,1,1,1,1,1,1";
  const coloursOf = async (said: object): Promise<string[]> => only(await chart({ said: { mark: "point", axis: false, ...said }, rows }), "circle").map((circle) => circle.slice(-7));

  expect(await coloursOf({})).toStrictEqual(["#3366cc", "#e07a3f", "#3a9a6b", "#a24fa3", "#c9a227", "#5b6770", "#3366cc"]);
  expect(await coloursOf({ colors: ["#111111", "#222222"] })).toStrictEqual(["#111111", "#222222", "#111111", "#222222", "#111111", "#222222", "#111111"]);
});

test("[DECK-25] a colour of the theme is the one that the theme says", async () => {
  const deck = await viewDeck({ html: '<style>:root{--sea:#2e86ab}</style><section><chart>{"mark":"point","colors":["var(--sea)"]}\n\nm,A\nx,1</chart></section>' });

  expect(only(partsIn(deck), "circle").map((circle) => circle.slice(-7))).toStrictEqual(["#2e86ab"]);
});

test.each([
  ["#969696", "#ffffff"],
  ["#979797", "#111111"],
  ["#8296ff", "#111111"],
  ["#ff0000", "#ffffff"],
  ["#00c800", "#ffffff"],
  ["#0000ff", "#ffffff"],
])("[DECK-25] a number in a bar of %s is %s", async (colour, ink) => {
  const texts = only(await chart({ said: { stacked: true, labels: true, axis: false, colors: [colour] }, rows: "m,A\nx,1" }), "text");

  expect(texts.map((text) => /fill=(\S+)/u.exec(text)?.[1])).toStrictEqual(["currentColor", ink, "currentColor"]);
});

const placeOf = (part: string): string | undefined => /c?x=\S+ c?y=\S+/u.exec(part)?.[0].replaceAll("c", "");

test("[DECK-25] the numbers of lines stand over their points", async () => {
  const parts = await chart({ said: { mark: "line", labels: true, range: [-4, 4] }, rows: "m,A,B\nx,1,-2" });

  expect(only(parts, "circle").map(placeOf)).toStrictEqual(["x=219 y=89.5", "x=219 y=145"]);
  expect(only(parts, "text").filter((text) => text.includes("weight=600")).map(placeOf)).toStrictEqual(["x=219 y=84.5", "x=219 y=140"]);
});

test("[DECK-25] a chart is a picture that is as large as its room, and a screen reader is told its name alone", async () => {
  const deck = await viewDeck({ html: '<section><chart alt="Sales" style="position:absolute;width:420px;height:200px;font-size:10px">{}\n\nm,A\nx,1</chart></section>' });
  const drawn = sectionIn(deck).querySelector("chart");
  const svg = drawn?.querySelector("svg");

  expect(["width", "height", "font-size", "aria-hidden"].map((name) => svg?.getAttribute(name))).toStrictEqual(["420", "200", "10", "true"]);
  expect(svg?.namespaceURI).toBe("http://www.w3.org/2000/svg");
  expect([drawn?.getAttribute("role"), drawn?.getAttribute("aria-label")]).toStrictEqual(["img", "Sales"]);
});

test.each([
  { csv: "\n m , A \r\n x , 1 \r\n\n", said: {}, shown: ["x", "1"] },
  { csv: 'm,A\n"a ""b"", c",1\n"d"e,2', said: {}, shown: ['a "b", c', '"d"e', "1", "2"] },
  { csv: 'm,A\nf"g",1', said: {}, shown: ['f"g"', "1"] },
  { csv: "m,A\nx,-0.00001\ny,-2\nz,0", said: {}, shown: ["x", "y", "z", "0", "-2", "0"] },
  { csv: "A,k\n1", said: { x: "k" }, shown: ["", "1"] },
  { csv: "m,A\nx,1", said: { x: "other", y: ["A"] }, shown: ["", "1"] },
  { csv: "m,A\nx", said: {}, shown: [] },
])("[DECK-25] the rows $csv of a chart that says $said show $shown", async ({ csv, said, shown }) => {
  expect(await written(csv, said)).toStrictEqual(shown);
});

test("[DECK-25] a chart that nobody wrote rows for says so", async () => {
  const deck = await viewDeck({ html: "<section><chart>{}\n\nm,A\nx,1</chart></section>" });
  await deck.commit({ op: "delete", collection: "words", id: chartIn(deck) });
  await deck.pass();

  expect(partsIn(deck)).toStrictEqual(["p class=missing This chart has no numbers yet."]);
});

test.each([
  ["1", ["0", "0.2", "0.4", "0.6", "0.8", "1"]],
  ["4", ["0", "1", "2", "3", "4"]],
  ["7", ["0", "2", "4", "6", "8"]],
  ["24", ["0", "5", "10", "15", "20", "25"]],
  ["1000", ["0", "200", "400", "600", "800", "1,000"]],
  ["0", ["0", "0.2", "0.4", "0.6", "0.8", "1"]],
  ["-30", ["-30", "-20", "-10", "0"]],
  ["0.0003", ["0", "0.0001", "0.0002", "0.0003"]],
])("[DECK-25] the scale of %s has the steps %s", async (number, steps) => {
  expect(await numbersOf({ said: {}, rows: `m,A\nx,${number}` })).toStrictEqual(steps);
});

test("[DECK-25] the scale of a range begins at its low end and stops before its high one, where no step is", async () => {
  expect(await numbersOf({ said: { range: [5, 12] }, rows: "m,A\nx,6" })).toStrictEqual(["5", "7", "9", "11"]);
});

/** How many names stand along the bottom of a chart of four bars. */
const namesIn = async (look: string): Promise<number> => (await chart({ said: { axis: false }, rows: "m,A\nlong name,1\nb,2\nc,3\nd,4", look })).length - 4;

test("[DECK-25] names along the bottom are left out where they would touch", async () => {
  expect(await namesIn("")).toBe(4);
  expect(await namesIn("width:216px")).toBe(4);
  expect(await namesIn("width:215px")).toBe(2);
});

test("[DECK-25] a chart is as large as its box without the padding", async () => {
  const parts = await chart({ said: { axis: false }, rows: "m,A\nx,1", look: "padding:1px 20px 30px 40px" });

  expect(parts).toMatchInlineSnapshot(`
    [
      "text x=180 y=165 text-anchor=middle fill=currentColor opacity=0.85 x",
      "rect x=50.4 y=7 width=256.2 height=144 fill=#3366cc",
    ]
  `);
});

test.each(["m,A\nx,", "m,A\nx,word"])("[DECK-25] a chart without numbers says so: %j", async (rows) => {
  expect(await chart({ said: {}, rows })).toStrictEqual(["p class=missing This chart has no numbers yet."]);
});

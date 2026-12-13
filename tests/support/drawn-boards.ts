import { createBoardDocument, strokeThrough } from "@agentpages/board";
import { BOARD, BOARD_COLORS, MAIN, type Op } from "@agentpages/protocol";
import type { NewThing, ThingOp } from "@agentpages/things";
import * as Y from "yjs";
import { editOf, merge } from "./live-ops.ts";

const DOCUMENT = createBoardDocument({ maxElements: 5000 });

/** Someone who has all of a board, and writes to it by op. */
export type BoardWriter = (...ops: ThingOp[]) => Op;

export const boardWriter = (): BoardWriter => {
  const yjs = new Y.Doc();
  return (...ops) => merge(BOARD, { id: MAIN, update: editOf(DOCUMENT, { yjs, ops }) });
};

export const inserting = (...things: NewThing[]): ThingOp => ({ op: "insert", root: "elements", things, at: { side: "end" } });

export const setting = (id: string, set: Record<string, unknown>): ThingOp => ({ op: "set", root: "elements", id, set });

const note = (id: string, { at, text, fill = "yellow" }: { at: [number, number]; text: string; fill?: string }): NewThing => ({ id, kind: "sticky", set: { at, text, fill, size: [180, 180] } });

const arrow = (id: string, { from, to, ...set }: { from: string; to: string; [property: string]: unknown }): NewThing => ({ id, kind: "line", set: { from: { element: from }, to: { element: to }, head: "end", ...set } });

const wave = Array.from({ length: 60 }, (_, at) => ({ x: 40 + at * 5, y: 92 + Math.sin(at / 3.2) * 4 }));

/** A board with something of every kind, as a team may have it. */
export const PLAN: readonly NewThing[] = [
  { id: "title", kind: "text", set: { at: [40, 20], size: [620, 60], text: "Spring release", "text-size": "xl" } },
  { id: "under", kind: "pen", set: { ...strokeThrough(wave), color: "orange", "stroke-width": "thick" } },
  { id: "about", kind: "text", set: { at: [40, 120], size: [560, 60], text: "What we heard, what we build, and how it gets out of the door.", color: "gray" } },
  { id: "heard", kind: "text", set: { at: [40, 220], size: [380, 40], text: "What people say", "text-size": "l" } },
  {
    id: "notes",
    kind: "group",
    holds: [
      note("n1", { at: [40, 280], text: "I lose my place when a page reloads" }),
      note("n2", { at: [240, 280], text: "Sharing takes me five clicks", fill: "pink" }),
      note("n3", { at: [40, 480], text: "I want to draw with my agent, not describe the drawing to it, and to see it think while it does", fill: "blue" }),
      note("n4", { at: [240, 480], text: "Love the dark mode!", fill: "green" }),
    ],
  },
  { id: "flow", kind: "text", set: { at: [560, 220], size: [380, 40], text: "How it ships", "text-size": "l" } },
  { id: "draft", kind: "shape", set: { at: [560, 320], size: [180, 90], text: "Draft", fill: "purple", color: "purple" } },
  { id: "ready", kind: "shape", set: { at: [850, 290], size: [220, 150], shape: "diamond", text: "Is it ready?", fill: "yellow", color: "orange" } },
  { id: "ship", kind: "shape", set: { at: [1190, 315], size: [200, 100], shape: "ellipse", text: "Ship it", fill: "green", color: "green", "stroke-width": "thick" } },
  { id: "fix", kind: "shape", set: { at: [870, 560], size: [180, 90], text: "Fix what we found", color: "red", "stroke-style": "dashed" } },
  arrow("l1", { from: "draft", to: "ready" }),
  arrow("l2", { from: "ready", to: "ship", text: "yes", color: "green" }),
  arrow("l3", { from: "ready", to: "fix", text: "not yet", color: "red" }),
  arrow("l4", { from: "fix", to: "draft", "stroke-style": "dotted", color: "gray" }),
  { id: "dusk", kind: "picture", set: { at: [1160, 480], size: [260, 195], file: "dusk", alt: "Dusk over the bay" } },
];

const [ROOM, DOWN] = [240, 200];

const kindsAt = (at: number, { id, x, y }: { id: string; x: number; y: number }): NewThing => {
  const color = BOARD_COLORS[at % BOARD_COLORS.length];
  const words = `Note ${id}: what to do next, and who does it`;
  const kinds: NewThing[] = [
    { id, kind: "sticky", set: { at: [x, y], size: [160, 160], fill: color, text: words } },
    { id, kind: "shape", set: { at: [x, y], size: [180, 100], shape: "diamond", fill: color, color, text: "Ready?" } },
    { id, kind: "sticky", set: { at: [x, y], size: [160, 160], fill: color, text: `${words}, when, and why it matters to all who wait for it. `.repeat(3) } },
    { id, kind: "line", set: { from: { element: `e${String(at - 1)}` }, to: { element: `e${String(at - 2)}` }, head: "end", color } },
    { id, kind: "shape", set: { at: [x, y], size: [180, 100], color, text: words } },
    { id, kind: "pen", set: { ...strokeThrough(Array.from({ length: 80 }, (_, step) => ({ x: x + step * 2, y: y + Math.sin(step / 5) * 40 }))), color } },
    { id, kind: "text", set: { at: [x, y], size: [200, 60], color, text: words } },
  ];
  return kinds[at % kinds.length] ?? { id, kind: "group" };
};

/** So many elements of every kind but pictures, side by side. */
export const crowd = (count: number): NewThing[] => {
  const across = Math.ceil(Math.sqrt(count * 1.4));
  return Array.from({ length: count }, (_, at) => kindsAt(at, { id: `e${String(at)}`, x: (at % across) * ROOM, y: Math.floor(at / across) * DOWN }));
};

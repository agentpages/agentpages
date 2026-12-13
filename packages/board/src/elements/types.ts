import type { BoardPoint, BoardProperties } from "@agentpages/protocol";

/** What an end of a line is at: an element, or a point of the board. */
export type BoardEnd = { element: string } | BoardPoint;

/** What an element is stored with, beside its kind, its place and whether it is gone. Which of them it has depends on its kind. */
export interface StoredProperties extends Omit<BoardProperties, "from" | "to"> {
  at?: [number, number];
  from?: BoardEnd;
  to?: BoardEnd;
}

type Having<N extends keyof StoredProperties> = { [K in N]-?: NonNullable<StoredProperties[K]> };

type Words = Having<"text" | "text-size" | "text-align">;

export interface BoardSticky extends Having<"at" | "size" | "fill">, Words {
  id: string;
  kind: "sticky";
}

export interface BoardText extends Having<"at" | "size" | "color">, Words {
  id: string;
  kind: "text";
}

export interface BoardShape extends Having<"shape" | "at" | "size" | "fill" | "color" | "stroke-width" | "stroke-style">, Words {
  id: string;
  kind: "shape";
}

export interface BoardLine extends Having<"from" | "to" | "head" | "color" | "stroke-width" | "stroke-style" | "text"> {
  id: string;
  kind: "line";
}

export interface BoardPen extends Having<"at" | "points" | "color" | "stroke-width"> {
  id: string;
  kind: "pen";
}

export interface BoardPicture extends Having<"at" | "size" | "file" | "alt"> {
  id: string;
  kind: "picture";
}

/** It has nothing of its own. Its box is that of what it holds. */
export interface BoardGroup {
  id: string;
  kind: "group";
}

/** One thing on a board, with what it is wherever nothing is written. */
export type BoardElement = BoardSticky | BoardText | BoardShape | BoardLine | BoardPen | BoardPicture | BoardGroup;

/** An element that is there with an id, if any is. */
export type ElementById = (id: string) => BoardElement | undefined;

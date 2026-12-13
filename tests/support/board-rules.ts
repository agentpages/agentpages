import * as fc from "fast-check";
import { textIn } from "./spec.ts";

const countIn = (sentence: RegExp): number => Number(textIn(sentence).replaceAll(",", ""));

export const BOARD_STATED = {
  coordinate: countIn(/a coordinate is from −[\d,]+ to ([\d,]+),/u),
  boardSide: countIn(/and a side from 1 to ([\d,]+)\./u),
  gap: countIn(/A `gap` is 0 to ([\d,]+) and/u),
  columns: countIn(/`columns` 1 to ([\d,]+)\./u),
  span: countIn(/A side of the box of a `region` is 1 to ([\d,]+),/u),
  boardText: countIn(/`text` is at most ([\d,]+) characters/u),
  steps: countIn(/`points` is 1 to ([\d,]+) steps/u),
};

const isWhole = (text: string): boolean => Number.isInteger(Number(text)) && String(Number(text)) === text;

const isStep = (text: string): boolean => text.split(",").length === 2 && text.split(",").every(isWhole);

/** Section 6.3: steps `dx,dy` with a space between. */
export const isStroke = (text: string): boolean => text.split(" ").length <= BOARD_STATED.steps && text.split(" ").every(isStep);

const steps: fc.Arbitrary<string> = fc.tuple(fc.integer({ min: -99, max: 99 }), fc.integer({ min: -99, max: 99 })).map((step) => step.join(","));

export const strokes: fc.Arbitrary<string> = fc.array(steps, { minLength: 1, maxLength: 4 }).map((all) => all.join(" "));

export const strokeOf = (count: number): string => Array.from({ length: count }, () => "1,0").join(" ");

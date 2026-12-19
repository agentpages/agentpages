import type { Files } from "@agentpages/client";
import { createPictures, dataOf, type Pictures } from "@agentpages/parts";
import { Inspector } from "../check/inspector.js";
import { Exporter } from "../export/exporter.js";
import { Printer } from "../print/printer.js";
import type { Holder } from "../still/held.js";

/** What a host asks of a deck: how some of its slides look, to lay them out for a file, and to make one. */
export interface DeckAnswers extends Pick<Inspector, "inspect">, Pick<Printer, "print">, Pick<Exporter, "export"> {}

/** The answers of a deck to its host, and the elements where it lays slides out for them. */
export const answersOf = ({ pictures, holder, files }: { pictures: Pictures; holder: Holder; files: Files | undefined }): { answers: DeckAnswers; elements: HTMLElement[] } => {
  const [inspector, printer, exporter] = [new Inspector({ pictures, holder }), new Printer({ pictures: createPictures(files, dataOf), holder }), new Exporter({ holder, files })];
  return {
    answers: { inspect: (parts) => inspector.inspect(parts), print: (asked) => printer.print(asked), export: (asked) => exporter.export(asked) },
    elements: [inspector.element, printer.element],
  };
};

/** The model of what the slides of a deck share, and the collection of its one document, `MAIN`. */
export const DECK = "deck";

/** The model of one slide. */
export const SLIDE = "slide";

/** The collection of the slides of a deck, live under the model `SLIDE`. */
export const SLIDES = "slides";

/** The model of what an element says in words and of the notes of a slide, and the collection of these, by the id of the element or the slide. */
export const WORDS = "words";

/** The collection of what else an element holds, by its id: the rows of a chart as CSV, or the source of a drawing as SVG. */
export const DATA = "data";

/** The files of a deck that its view makes, as the `exports` of the type `slides` declare them. */
export const DECK_EXPORTS = {
  pptx: { title: "PowerPoint", mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation", extension: "pptx" },
} as const;

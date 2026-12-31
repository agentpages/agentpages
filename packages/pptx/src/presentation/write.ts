import type { LaidOutDeck, LaidOutSlide, PowerPointFile, PptxNotice } from "../model/deck.js";
import { Archive } from "../office/archive.js";
import { Relationships } from "../office/relationships.js";
import { clean, emu, type Loss, measure, P, tag } from "../office/xml.js";
import { elementsOf, type SlideParts } from "../drawing/elements.js";
import { fillOf } from "../drawing/paint.js";
import { addNotes, layout, masters, override } from "./master.js";
import { themeOf } from "./theme.js";

const motion = (transition: LaidOutSlide["transition"], loss: Loss): string => {
  if (transition === "move") loss("Move transition omitted");
  if (transition === "fade") return "<p:transition><p:fade/></p:transition>";
  return transition === "push" ? '<p:transition><p:push dir="l"/></p:transition>' : "";
};

const slideData = (slide: LaidOutSlide, parts: SlideParts): string => {
  const { id, notes, skipped = false, background, elements, unsupported, transition } = slide;
  const loss = (what: string): void => { parts.notices.push({ slide: id, element: null, loss: what }); };
  unsupported?.forEach(loss);
  if (notes !== undefined) addNotes(clean(notes, loss), parts);
  const bg = background === undefined ? "" : tag("p:bg", { $: tag("p:bgPr", { $: fillOf(background, loss) }) });
  const content = tag("p:cSld", { name: clean(id, loss), $: bg + elementsOf(elements, parts) });
  return tag("p:sld", { ...P, show: !skipped, $: content + override + motion(transition, loss) });
};

const size = (px: number): number => measure(emu(px), [914400, 51206400]);

const dimensions = ({ width, height }: LaidOutDeck): string => {
  return tag("p:sldSz", { cx: size(width), cy: size(height), type: "custom" }) + '<p:notesSz cx="6858000" cy="9144000"/>';
};

/** Writes a measured deck and lists what PowerPoint could not keep. */
export const writePptx = async (deck: LaidOutDeck): Promise<PowerPointFile> => {
  const archive = new Archive();
  const links = new Relationships();
  const notices: PptxNotice[] = [];
  const loss = (what: string): void => {
    for (const slide of deck.slides) notices.push({ slide: slide.id, element: null, loss: what });
  };
  archive.part("ppt/theme/theme1.xml", { type: "theme+xml", data: themeOf(deck.theme, loss) });
  const start = masters(archive, links);
  const ids = new Set<string>();
  const slides = deck.slides.map((slide, index) => {
    if (ids.has(slide.id)) throw new TypeError(`Duplicate slide ${slide.id}`);
    ids.add(slide.id);
    const number = index + 1;
    const path = `slides/slide${String(number)}.xml`;
    const rels = new Relationships();
    rels.add("slideLayout", `../${layout}`);
    const data = slideData(slide, { archive, links: rels, slide: slide.id, number, notices });
    archive.part(`ppt/${path}`, { type: "presentationml.slide+xml", links: rels, data });
    return tag("p:sldId", { id: index + 256, "r:id": links.add("slide", path) });
  });
  const data = tag("p:presentation", { ...P, $: start + tag("p:sldIdLst", { $: slides.join("") }) + dimensions(deck) });
  const main = "ppt/presentation.xml";
  archive.part(main, { type: "presentationml.presentation.main+xml", data, links });
  return { bytes: await archive.bytes(main), notices };
};

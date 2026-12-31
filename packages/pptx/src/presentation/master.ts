import { tree } from "../drawing/elements.js";
import { type Archive } from "../office/archive.js";
import { Relationships } from "../office/relationships.js";
import { escapeXml, P, tag } from "../office/xml.js";

const colors = '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';
export const override = "<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>";
export const layout = "slideLayouts/slideLayout1.xml";
const master = "slideMasters/slideMaster1.xml";
const notesMaster = "notesMasters/notesMaster1.xml";

const themed = (): Relationships => {
  const links = new Relationships();
  links.add("theme", "../theme/theme1.xml");
  return links;
};

const notesBox = (body: boolean): string =>
  tag("a:off", { x: 457200, y: body ? 4572000 : 457200 }) + tag("a:ext", { cx: 5943600, cy: body ? 4114800 : 3657600 });

const noteBody = (notes: string): string => {
  const lines = notes.split(/\r\n?|\n/u).map((line) => `<a:p><a:r><a:t>${escapeXml(line)}</a:t></a:r></a:p>`).join("");
  return tag("p:txBody", { $: "<a:bodyPr/><a:lstStyle/>" + lines });
};

const notesShape = (type: "sldImg" | "body", notes?: string): string => {
  const body = type === "body";
  const name = tag("p:cNvPr", { id: body ? 3 : 2, name: type });
  const placeholder = tag("p:nvPr", { $: tag("p:ph", { type, idx: body ? 1 : 0 }) });
  const fixed = tag("p:nvSpPr", { $: name + "<p:cNvSpPr/>" + placeholder });
  const props = notes === undefined ? tag("p:spPr", { $: tag("a:xfrm", { $: notesBox(body) }) + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>' }) : "<p:spPr/>";
  const text = body && notes !== undefined ? noteBody(notes) : "";
  return tag("p:sp", { $: fixed + props + text });
};

const notesData = (notes?: string): string => tag("p:cSld", { $: tree(notesShape("sldImg", notes) + notesShape("body", notes)) });

export const addNotes = (notes: string, { archive, number, links }: { archive: Archive; number: number; links: Relationships }): void => {
  const file = `notesSlides/notesSlide${String(number)}.xml`;
  links.add("notesSlide", `../${file}`);
  const back = new Relationships();
  back.add("notesMaster", `../${notesMaster}`);
  back.add("slide", `../slides/slide${String(number)}.xml`);
  archive.part(`ppt/${file}`, { links: back, type: "presentationml.notesSlide+xml", data: tag("p:notes", { ...P, $: notesData(notes) + override }) });
};

export const masters = (archive: Archive, links: Relationships): string => {
  const forward = themed();
  const back = new Relationships();
  back.add("slideMaster", `../${master}`);
  const blank = tag("p:cSld", { $: tree() });
  const id = tag("p:sldLayoutId", { id: 2147483649, "r:id": forward.add("slideLayout", `../${layout}`) });
  archive.part(`ppt/${master}`, {
    links: forward, type: "presentationml.slideMaster+xml",
    data: tag("p:sldMaster", { ...P, $: blank + colors + tag("p:sldLayoutIdLst", { $: id }) }),
  });
  archive.part(`ppt/${layout}`, {
    links: back, type: "presentationml.slideLayout+xml",
    data: tag("p:sldLayout", { ...P, type: "blank", preserve: true, $: blank + override }),
  });
  archive.part(`ppt/${notesMaster}`, {
    links: themed(), type: "presentationml.notesMaster+xml", data: tag("p:notesMaster", { ...P, $: notesData() + colors }),
  });
  const slides = tag("p:sldMasterId", { id: 2147483648, "r:id": links.add("slideMaster", master) });
  const notes = tag("p:notesMasterId", { "r:id": links.add("notesMaster", notesMaster) });
  return tag("p:sldMasterIdLst", { $: slides }) + tag("p:notesMasterIdLst", { $: notes });
};

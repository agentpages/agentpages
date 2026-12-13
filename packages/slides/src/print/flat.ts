import { make, makeSvg } from "@agentpages/parts";

/** A lower one shows steps in a fade. */
const QUALITY = 1;

const BACKGROUND = ["backgroundColor", "backgroundImage", "backgroundPosition", "backgroundSize", "backgroundRepeat"] as const;

/** A drawing of the background of an element, which a canvas takes. */
const drawingOf = (element: HTMLElement): string => {
  const [drawn, look] = [make("div"), getComputedStyle(element)];
  drawn.style.height = "100%";
  for (const name of BACKGROUND) drawn.style[name] = look[name];
  const all = { width: element.offsetWidth, height: element.offsetHeight };
  const drawing = makeSvg("svg", { attributes: all, children: [makeSvg("foreignObject", { attributes: all, children: [drawn] })] });
  return `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(drawing))}`;
};

/** Makes the background of a slide one JPEG. Nothing is behind it, so nothing is lost, and it is far smaller than a picture that lets light through. */
export const flatten = async (section: HTMLElement): Promise<void> => {
  const picture = make("img", { attributes: { src: drawingOf(section) } });
  await picture.decode();
  const canvas = make("canvas", { attributes: { width: section.offsetWidth, height: section.offsetHeight } });
  canvas.getContext("2d")?.drawImage(picture, 0, 0);
  section.style.background = `url("${canvas.toDataURL("image/jpeg", QUALITY)}") 0px 0px / 100% 100% no-repeat`;
};

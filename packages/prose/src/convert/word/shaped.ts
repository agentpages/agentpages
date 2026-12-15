/** The styles that mark code and tasks for the style map. */
export const CODE_STYLE = "AgentpagesCode";
export const CODE_RUN_STYLE = "AgentpagesCodeRun";
export const TASK_STYLE = "AgentpagesTask";

type Raw = Readonly<Record<string, unknown>>;

const CODE_FONT = /mono|courier|consolas|menlo|monaco|lucida console|source code/iu;
const CODE_NAME = /code|preformatted|source/iu;
const BOX = /^([☐☒☑])\s*/u;

const isRaw = (value: unknown): value is Raw => typeof value === "object" && value !== null;

const listOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

const runsOf = (paragraph: Raw): Raw[] => listOf(paragraph.children).filter(isRaw).filter(({ type }) => type === "run");

const isMonospace = ({ font }: Raw): boolean => typeof font === "string" && CODE_FONT.test(font);

const isCode = (paragraph: Raw): boolean => {
  const runs = runsOf(paragraph);
  const named = [paragraph.styleName, paragraph.styleId].some((name) => typeof name === "string" && CODE_NAME.test(name));
  return named || (runs.length > 0 && runs.every(isMonospace));
};

const boxed = (first: Raw): readonly unknown[] | undefined => {
  if (first.type === "checkbox") return [first];
  const glyph = typeof first.value === "string" ? BOX.exec(first.value) : null;
  if (glyph === null || typeof first.value !== "string") return undefined;
  return [{ type: "checkbox", checked: glyph[1] !== "☐" }, { ...first, value: first.value.slice(glyph[0].length) }];
};

const asTask = (paragraph: Raw): Raw | undefined => {
  const [run, ...others] = listOf(paragraph.children).filter(isRaw);
  const [first, ...rest] = listOf(run?.children).filter(isRaw);
  const box = run === undefined || first === undefined ? undefined : boxed(first);
  return box === undefined ? undefined : { ...paragraph, styleId: TASK_STYLE, children: [{ ...run, children: [...box, ...rest] }, ...others] };
};

const asCodeRun = (child: unknown): unknown => (isRaw(child) && child.type === "run" && isMonospace(child) ? Object.assign({}, child, { styleId: CODE_RUN_STYLE }) : child);

const withCodeRuns = (paragraph: Raw): Raw => ({ ...paragraph, children: listOf(paragraph.children).map(asCodeRun) });

const shapedParagraph = (paragraph: Raw): Raw => (isCode(paragraph) ? { ...paragraph, styleId: CODE_STYLE } : (asTask(paragraph) ?? withCodeRuns(paragraph)));

/** A document as mammoth reads it, with code in monospace and paragraphs that start with a box given the styles above. */
export const shaped = (element: unknown): unknown => {
  if (!isRaw(element)) return element;
  if (element.type === "paragraph") return shapedParagraph(element);
  return "children" in element ? { ...element, children: listOf(element.children).map(shaped) } : element;
};

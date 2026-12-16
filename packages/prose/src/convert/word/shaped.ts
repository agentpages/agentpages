export const CODE_STYLE = "AgentpagesCode";
export const CODE_RUN_STYLE = "AgentpagesCodeRun";
export const TASK_STYLE = "AgentpagesTask";

export interface WordNode {
  readonly type: string;
  readonly children?: readonly WordNode[];
  readonly font?: string | null;
  readonly styleName?: string | null;
  readonly styleId?: string | null;
  readonly value?: string;
  readonly checked?: boolean;
}

const CODE_FONT = /mono|courier|consolas|menlo|monaco|lucida console|source code/iu;
const CODE_NAME = /code|preformatted|source/iu;
const BOX = /^([☐☒☑])\s*/u;

const isMonospace = ({ font }: WordNode): boolean => CODE_FONT.test(String(font));

const isCode = (paragraph: WordNode, children: readonly WordNode[]): boolean => {
  const runs = children.filter(({ type }) => type === "run");
  const named = [paragraph.styleName, paragraph.styleId].some((name) => CODE_NAME.test(String(name)));
  return named || (runs.length > 0 && runs.every(isMonospace));
};

const boxed = (first: WordNode): readonly WordNode[] | undefined => {
  if (first.type === "checkbox") return [first];
  const text = String(first.value);
  const glyph = BOX.exec(text);
  if (glyph === null) return undefined;
  return [{ type: "checkbox", checked: glyph[1] !== "☐" }, { ...first, value: text.slice(glyph[0].length) }];
};

const asTask = (paragraph: WordNode, children: readonly WordNode[]): WordNode | undefined => {
  const [run, ...others] = children;
  if (run?.children === undefined) return undefined;
  const [first, ...rest] = run.children;
  const box = first === undefined ? undefined : boxed(first);
  return box === undefined ? undefined : { ...paragraph, styleId: TASK_STYLE, children: [{ ...run, children: [...box, ...rest] }, ...others] };
};

const asCodeRun = (child: WordNode): WordNode => (isMonospace(child) ? { ...child, styleId: CODE_RUN_STYLE } : child);

const shapedParagraph = (paragraph: WordNode, children: readonly WordNode[]): WordNode =>
  isCode(paragraph, children) ? { ...paragraph, styleId: CODE_STYLE } : (asTask(paragraph, children) ?? { ...paragraph, children: children.map(asCodeRun) });

const cleaned = (children: readonly WordNode[], onImage: () => void): WordNode[] => {
  const kept: WordNode[] = [];
  for (const child of children) {
    if (child.type === "image") onImage();
    else kept.push(shaped(child, onImage));
  }
  return kept;
};

export const shaped = (element: WordNode, onImage: () => void): WordNode => {
  if (element.children === undefined) return element;
  const children = cleaned(element.children, onImage);
  return element.type === "paragraph" ? shapedParagraph(element, children) : { ...element, children };
};

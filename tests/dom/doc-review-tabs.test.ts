import { NodeSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { asAgent, type Typist } from "../support/doc-company.ts";
import { caretAfter, click } from "../support/doc-caret.ts";
import { box, press, type } from "../support/doc-editor.ts";
import { docEdit, docRead, inTab } from "../support/documents.ts";
import { hostThreads } from "../support/host-threads.ts";
import type { LiveDoc } from "../support/live-doc.ts";
import { atEnd } from "../support/markdown.ts";
import { openTab, SECOND, withTwoTabs } from "../support/tab-acts.ts";

const tabShown = ({ element }: Typist["opened"]): string | undefined => element.querySelector('nav button[aria-current="page"]')?.textContent;

interface Desk {
  doc: LiveDoc<Typist["opened"]>;
  host: ReturnType<typeof hostThreads>;
  person: Typist;
}

/** A document whose second tab says "We ship", and a person at its first, with a host that shows threads. */
const reviewing = async (): Promise<Desk> => {
  const host = hostThreads();
  const { doc, person } = await withTwoTabs({ threads: host.threads });
  await asAgent(doc, inTab(SECOND, docEdit(7000, atEnd("We ship"))));
  await doc.rest();
  host.tell({ open: [] });
  return { doc, host, person };
};

/** Comments on the first block of the tab the person is at. */
const commentOnFirstBlock = async ({ doc, person: { opened } }: Omit<Desk, "host">): Promise<void> => {
  opened.view.dispatch(opened.view.state.tr.setSelection(NodeSelection.create(opened.view.state.doc, 0)));
  press(opened, "Ctrl-Alt-m");
  await doc.rest();
};

test("[VIEW-11] [COMMENTS-17] a person who comments in a tab tells the host which one it is", async () => {
  const desk = await reviewing();
  openTab(desk.person, SECOND);
  await desk.doc.rest();
  await commentOnFirstBlock(desk);
  const { host } = desk;

  expect(host.composed).toMatchObject([{ quote: "We ship", tab: SECOND }]);
});

test("[VIEW-10] a thread that is newly chosen in another tab opens that tab, and only then", async () => {
  const { doc, host, person } = await reviewing();
  const before = tabShown(person.opened);
  host.tell({ open: ["t9"], selected: "t9", tab: SECOND });
  await doc.rest();
  const shown = tabShown(person.opened);
  openTab(person, "main");
  await doc.rest();
  host.tell({ open: ["t9", "t10"], selected: "t9", tab: SECOND });
  host.tell({ open: ["t9"], tab: SECOND });
  await doc.rest();

  expect([before, shown, tabShown(person.opened)]).toStrictEqual(["Tab 1", "Budget", "Tab 1"]);
});

test("[VIEW-11] a comment on a chip of a tab quotes the name of the tab", async () => {
  const host = hostThreads();
  const { doc, person } = await withTwoTabs({ threads: host.threads });
  await asAgent(doc, docEdit(7000, atEnd(`See :tab[Budget]{id=${SECOND}}`)));
  await doc.rest();
  host.tell({ open: [] });
  await commentOnFirstBlock({ doc, person });

  expect(host.composed).toMatchObject([{ quote: "See Budget" }]);
});

test("[DOC-67] a person who suggests still suggests in the next tab they open, and an agent reads whose it is", async () => {
  const { doc, person } = await reviewing();
  click(person.opened, "Suggesting");
  await doc.rest();
  openTab(person, SECOND);
  await doc.rest();
  box(person.opened).focus();
  caretAfter(person.opened, "ship");
  await type(person.opened, " soon");
  person.opened.flush();
  await doc.rest();

  expect(await asAgent(doc, docRead({ kind: "document" }, SECOND))).toMatch(/We ship <ins s="\w+" by="Person 0">soon<\/ins>/u);
});

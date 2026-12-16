import { chipsIn } from "@agentpages/prose";
import type { DocOp } from "@agentpages/protocol";
import type { Typist } from "./doc-company.ts";
import { actingAsAgent } from "./play-agent.ts";
import { type Act, taking, wholeLetter } from "./play-people.ts";
import { below, type Play } from "./play.ts";
import { openTab } from "./tab-acts.ts";

const twoDigits = (count: number): string => String(count).padStart(2, "0");

const dayIn = (year: string, { random }: Play): string => `${year}-${twoDigits(1 + below(random, 12))}-${twoDigits(1 + below(random, 28))}`;

/** A date of a year that no chip of the play had. */
const newDay = (play: Play): string => {
  const year = String(1000 + play.typed.size);
  play.typed.add(year);
  return dayIn(year, play);
};

/** Puts a date somewhere in the words of a block, as the slash menu does. */
const insertChip: Act = (play, { opened: { view } }) => {
  const { doc, schema } = view.state;
  const places: number[] = [];
  doc.descendants((node, pos) => {
    if (node.isTextblock && node.attrs.kind !== "code") places.push(wholeLetter(doc, pos + 1 + below(play.random, node.content.size + 1)));
  });
  const at = places[below(play.random, places.length)];
  if (at !== undefined) view.dispatch(view.state.tr.insert(at, schema.node("date", { day: newDay(play) })));
};

const someChip = ({ random }: Play, { opened: { view } }: Typist): ReturnType<typeof chipsIn>[number] | undefined => {
  const chips = chipsIn(view.state.doc);
  return chips[below(random, chips.length)];
};

/** Picks another day for a date, as its menu does. */
const changeChip: Act = (play, person) => {
  const { view } = person.opened;
  const chip = someChip(play, person);
  if (chip !== undefined) view.dispatch(view.state.tr.setNodeMarkup(chip.from, null, { day: dayIn(String(chip.node.attrs.day).slice(0, 4), play) }, chip.node.marks));
};

const deleteChip = taking((play, person) => {
  const { view } = person.opened;
  const chip = someChip(play, person);
  if (chip !== undefined) view.dispatch(view.state.tr.delete(chip.from, chip.from + 1));
});

export const CHIP_ACTS: readonly Act[] = [insertChip, insertChip, changeChip, changeChip, changeChip, deleteChip];

/** An agent writes a date, or finds one by its label and picks another day, and takes nothing away. */
export const chipAsAgent = actingAsAgent({
  takes: false,
  opsOf: (play, blocks): DocOp[] => {
    const days = blocks.flatMap((block) => block.days);
    const day = days[below(play.random, days.length)];
    if (day === undefined || play.random() < 0.3) return [{ op: "insert", at: { root: true }, side: "end", content: { markdown: `:date[${newDay(play)}]` } }];
    return [{ op: "replace", target: { find: day }, content: { markdown: `:date[${dayIn(day.slice(0, 4), play)}]` } }];
  },
});

const someTab = ({ random, tabs }: Play): string => tabs[below(random, tabs.length)] ?? "main";

/** A person opens a tab, whatever they have not sent of the one they leave. */
export const changeTab: Act = (play, person) => {
  openTab(person, someTab(play));
};

export const changeTabAsAgent = (play: Play): Promise<void> => {
  play.tab = someTab(play);
  return Promise.resolve();
};

/** An act of a person whose tab was read. Nobody can type in one that was not. */
export const onceOpen =
  (act: Act): Act =>
  (play, person) => {
    if (person.opened.view.editable) act(play, person);
  };

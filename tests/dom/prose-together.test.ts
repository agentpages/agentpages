import { proseModel, read } from "@agentpages/prose";
import type { DocOp, DocTarget } from "@agentpages/protocol";
import * as fc from "fast-check";
import type { Node } from "prosemirror-model";
import { expect, test } from "vitest";
import { type Act, editing, type Editor, KINDS_OF_ACTS } from "../support/prose-editor.ts";
import { type Kept, kept, readText, save, worked } from "../support/prose-live.ts";

interface Person {
  editor: Editor;
  /** The updates on their way to the person. */
  inbox: Uint8Array[];
}

/** What an agent does. The number picks a block. */
interface Edit {
  kind: "add" | "reword" | "replace" | "remove";
  at: number;
}

type Step =
  | { step: "act"; who: number; act: Act }
  | { step: "send"; who: number }
  | { step: "hear"; who: number; at: number; again: boolean }
  | { step: "edit"; edit: Edit }
  | { step: "fold" };

const FIRST_LETTER = 0x34_00;

const lettersIn = (text: string): string[] => text.match(/[㐀-鿿]/gu) ?? [];

const seenBy = (doc: Node): string[] => lettersIn(doc.textContent);

/** Two people and an agent at one live document, who keep count of every letter anyone typed. */
class Meeting {
  readonly document: Kept = kept();
  readonly people: Person[] = [];
  readonly typed: string[] = [];
  readonly deleted: Set<string> = new Set();

  constructor() {
    this.edit([{ op: "insert", at: { root: true }, side: "end", content: { markdown: "# First words\n\nSecond words here\n\n- one\n    - two\n\n> quote\n\n---\n\nlast" } }]);
    const state = proseModel.state(this.document);
    this.people.push(...[101, 102].map((client) => ({ editor: editing(state, client), inbox: [] })));
  }

  run(step: Step): void {
    if (step.step === "edit") this.edit(this.opsOf(step.edit));
    else if (step.step === "fold") this.document.parts = [proseModel.state(this.document)];
    else this.runAs(this.person(step.who), step);
  }

  /** Lets everything that is on its way arrive, however often it makes the Store answer. */
  rest(): void {
    for (const person of [...this.people, ...this.people]) {
      this.send(person);
      this.people.forEach((one) => {
        this.hearAll(one);
      });
    }
  }

  /** The letters that are gone though nobody removed them. */
  lost(): string[] {
    const text = readText(this.document);
    return this.typed.filter((letter) => !text.includes(letter) && !this.deleted.has(letter));
  }

  close(): void {
    for (const { editor } of this.people) editor.close();
  }

  private person(who: number): Person {
    const person = this.people[who];
    if (person === undefined) throw new Error(`There is no person ${who}.`);
    return person;
  }

  private runAs(person: Person, step: Exclude<Step, { step: "edit" | "fold" }>): void {
    if (step.step === "act") this.act(person, step.act);
    else if (step.step === "send") this.send(person);
    else this.hear(person, step);
  }

  private newLetters(count: number): string {
    const letters = Array.from({ length: count }, (_, n) => String.fromCodePoint(FIRST_LETTER + this.typed.length + n));
    this.typed.push(...letters);
    return letters.join("");
  }

  private notice(before: string[], after: string[]): void {
    for (const letter of before) if (!after.includes(letter)) this.deleted.add(letter);
  }

  private act({ editor }: Person, act: Act): void {
    const before = seenBy(editor.doc());
    const isWriting = act.kind === "type" || act.kind === "add";
    editor.act(act, isWriting ? this.newLetters(1 + (act.size % 3)) : "");
    this.notice(before, seenBy(editor.doc()));
  }

  private send({ editor }: Person): void {
    const update = editor.said();
    if (update !== undefined) this.tell(save(this.document, worked(proseModel.merge(this.document, update))));
  }

  private hear({ editor, inbox }: Person, { at, again }: { at: number; again: boolean }): void {
    const index = at % Math.max(1, inbox.length);
    const update = inbox[index];
    if (update === undefined) return;
    editor.hear(update);
    if (!again) inbox.splice(index, 1);
  }

  private hearAll(person: Person): void {
    while (person.inbox.length > 0) this.hear(person, { at: 0, again: false });
  }

  private tell(updates: Uint8Array[]): void {
    for (const { inbox } of this.people) inbox.push(...updates);
  }

  private opsOf({ kind, at }: Edit): DocOp[] {
    const ids = [...readText(this.document, "outline").matchAll(/^@(\w+) [0-9a-f]{8}/gmu)].map(([, id = ""]) => id).filter((id) => id !== "root");
    const id = ids[at % Math.max(1, ids.length)];
    if (id === undefined || kind === "add") return [{ op: "insert", at: { root: true }, side: "end", content: { markdown: `- ${this.newLetters(2)}` } }];
    const target: DocTarget = { blocks: [id] };
    if (kind === "remove") return [{ op: "delete", target, force: true }];
    const content = kind === "reword" ? { text: `${this.newLetters(1)} words` } : { markdown: `**${this.newLetters(1)}**\n\n${this.newLetters(1)}` };
    return [{ op: "replace", target, content, force: true }];
  }

  private edit(ops: DocOp[]): void {
    const before = lettersIn(readText(this.document));
    const { change } = worked(proseModel.edit(this.document, ops));
    this.tell(save(this.document, change));
    this.notice(before, lettersIn(readText(this.document)));
  }
}

const who = fc.constantFrom(0, 1);

const steps: fc.Arbitrary<Step[]> = fc.array(
  fc.oneof<{ weight: number; arbitrary: fc.Arbitrary<Step> }[]>(
    { weight: 8, arbitrary: fc.record({ step: fc.constant("act"), who, act: fc.record({ kind: fc.constantFrom("type", ...KINDS_OF_ACTS), at: fc.nat(60), size: fc.nat(5) }) }) },
    { weight: 4, arbitrary: fc.record({ step: fc.constant("send"), who }) },
    { weight: 6, arbitrary: fc.record({ step: fc.constant("hear"), who, at: fc.nat(9), again: fc.boolean() }) },
    { weight: 2, arbitrary: fc.record({ step: fc.constant("edit"), edit: fc.record({ kind: fc.constantFrom("add", "reword", "replace", "remove"), at: fc.nat(20) }) }) },
    { weight: 1, arbitrary: fc.constant({ step: "fold" }) },
  ),
  { maxLength: 60, size: "max" },
);

/** What a person sees, as an agent would read it. */
const seenAs = (doc: Node): unknown => read(doc, { kind: "document" });

const RUNS = Number(process.env.PROSE_RUNS ?? 150);

test(
  "[LIVE-3] [PROSE-13] two people and an agent write at once, updates come late, twice and out of order, and everyone ends with one document that has all anyone typed",
  () => {
    fc.assert(
      fc.property(steps, (all) => {
        const meeting = new Meeting();
        for (const step of all) meeting.run(step);
        meeting.rest();
        const text = readText(meeting.document);
        const seen = meeting.people.map(({ editor }) => seenAs(editor.doc()));
        meeting.close();
        const ids = [...text.matchAll(/^@(\w+) [0-9a-f]{8}$/gmu)].map(([, id]) => id);

        expect(seen).toStrictEqual([{ text }, { text }]);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids).not.toContain("null");
        expect(meeting.lost()).toStrictEqual([]);
      }),
      { numRuns: RUNS },
    );
  },
  20_000 + RUNS * 100,
);

import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { asAgent, readByAgent, seeded, together, type Typist } from "../support/doc-company.ts";
import { box, page, press, type } from "../support/doc-editor.ts";
import { docEdit } from "../support/documents.ts";
import { inTurn } from "../support/store.ts";

interface Desk {
  person: Typist["opened"];
  /** What the person sees. */
  sees: () => string[];
  /** Types at the end of what the person sees. What is in angle brackets is a key. */
  types: (text: string) => Promise<void>;
  /** An agent's edit, and what the person sees then. */
  agent: (...ops: object[]) => Promise<string[]>;
  /** The Markdown that an agent reads of what the person did. */
  read: () => Promise<string[]>;
}

/** A person and an agent at one empty document. */
const desk = async (): Promise<Desk> => {
  const doc = await together({ viewers: [0], random: seeded(1) });
  const [only] = doc.people;
  if (only === undefined) throw new Error("Nobody opened the document.");
  const person = only.opened;
  let edits = 300;
  const sees = (): string[] => page(person).map((line) => line.replaceAll("|", ""));
  return {
    person,
    sees,
    types: async (text) => {
      box(person).focus();
      person.view.dispatch(person.view.state.tr.setSelection(TextSelection.atEnd(person.view.state.doc)));
      await inTurn(text.split(/(<[\w-]+>)/u), async (part) => {
        if (part.startsWith("<")) press(person, part.slice(1, -1));
        else await type(person, part);
      });
    },
    agent: async (...ops) => {
      edits += 1;
      await asAgent(doc, docEdit(edits, ...ops));
      await doc.rest();
      return sees();
    },
    read: async () => {
      await doc.rest();
      return (await readByAgent(doc)).split("\n").filter((line) => !line.startsWith("@"));
    },
  };
};

const writing = (markdown: string): object => ({ op: "insert", at: { root: true }, side: "end", content: { markdown } });

const rewriting = (find: string, markdown: string): object => ({ op: "replace", target: { find }, content: { markdown } });

test("[DOC-1] a person types, splits and joins paragraphs, and an agent adds, rewords and removes them", async () => {
  const { types, agent, read, sees } = await desk();
  await types("one<Enter>two<Enter>three<Enter><Backspace>");

  await expect(read()).resolves.toStrictEqual(["one", "two", "three"]);
  await expect(agent(writing("four"), { op: "replace", target: { find: "two" }, content: { text: "two words" } }, { op: "delete", target: { find: "one" }, force: true })).resolves.toStrictEqual(["two words", "three", "four"]);
  expect(sees()).toStrictEqual(["two words", "three", "four"]);
});

test("[DOC-2] a person styles words with signs and keys, and an agent with Markdown", async () => {
  const { person, types, agent, read } = await desk();
  await types("a **b** *c* ~~d~~ `e` ");
  await expect(read()).resolves.toStrictEqual(["a **b** *c* ~~d~~ `e`"]);
  await agent(rewriting("a", "**a**"));
  person.view.dispatch(person.view.state.tr.setSelection(TextSelection.create(person.view.state.doc, 1, 2)));
  press(person, "Ctrl-b");
  press(person, "Ctrl-i");

  await expect(read()).resolves.toStrictEqual(["*a* **b** *c* ~~d~~ `e`"]);
});

test("[DOC-8] a person breaks a line in a paragraph, and so does an agent", async () => {
  const { types, agent, read } = await desk();
  await types("one<Shift-Enter>two");

  await expect(read()).resolves.toStrictEqual(["one\\", "two"]);
  await expect(agent(writing("three<br>four"))).resolves.toStrictEqual([String.raw`one\ntwo`, String.raw`three\nfour`]);
});

test("[DOC-12] a person makes headings of six levels, and an agent changes one where it is", async () => {
  const { person, types, agent, read } = await desk();
  await types("# 1<Enter>## 2<Enter>### 3<Enter>#### 4<Enter>##### 5<Enter>###### 6");
  const [first] = person.view.state.doc.children.map(({ attrs }) => String(attrs.id));
  await expect(read()).resolves.toStrictEqual(["# 1", "## 2", "### 3", "#### 4", "##### 5", "###### 6"]);
  const seen = await agent({ op: "replace", target: { blocks: [first] }, content: { markdown: "## 1" }, force: true });

  expect(seen[0]).toBe("## 1");
  expect(person.view.state.doc.child(0).attrs.id).toBe(first);
});

test("[DOC-13] a person nests bullets and takes them out again, and an agent writes nested ones", async () => {
  const { types, agent, read } = await desk();
  await types("- one<Enter><Tab>two<Enter>three<Enter>");
  await types("<Shift-Tab>four");

  await expect(read()).resolves.toStrictEqual(["- one", "  - two", "  - three", "- four"]);
  await expect(agent(writing("- five\n    - six"))).resolves.toStrictEqual(["- one", "  - two", "  - three", "- four", "- five", "  - six"]);
});

test("[DOC-14] a person and an agent start a numbered list at any number", async () => {
  const { person, types, agent, read } = await desk();
  await types("3. three<Enter>four");
  await expect(read()).resolves.toStrictEqual(["3. three", "4. four"]);
  await agent(writing("text\n\n7. seven\n8. eight"));

  expect(person.view.state.doc.child(3).attrs.start).toBe(7);
  await expect(read()).resolves.toStrictEqual(["3. three", "4. four", "text", "7. seven", "8. eight"]);
});

test("[DOC-15] a person ticks a task, and so does an agent", async () => {
  const { types, agent, read } = await desk();
  await types("[ ] one<Ctrl-Enter><Enter>two");

  await expect(read()).resolves.toStrictEqual(["- [x] one", "- [ ] two"]);
  await expect(agent(rewriting("- [ ] two", "- [x] two"))).resolves.toStrictEqual(["[x] one", "[x] two"]);
});

test("[DOC-18] a person and an agent quote a block, and take the quote away", async () => {
  const { person, types, agent, read } = await desk();
  await types("> one");
  await expect(read()).resolves.toStrictEqual(["> one"]);
  await expect(agent(rewriting("one", "one\n\n> two"))).resolves.toStrictEqual(["one", "> two"]);
  person.view.dispatch(person.view.state.tr.setSelection(TextSelection.create(person.view.state.doc, 6)));
  press(person, "Backspace");

  await expect(read()).resolves.toStrictEqual(["one", "two"]);
});

test("[DOC-19] a person and an agent put a line between paragraphs", async () => {
  const { types, agent, read } = await desk();
  await types("one<Enter>---two");

  await expect(read()).resolves.toStrictEqual(["one", "---", "two"]);
  await expect(agent(writing("---"))).resolves.toStrictEqual(["one", "---", "two", "---"]);
});

test("[DOC-72] a person sees the sections an agent plans, removes one, and sees another filled", async () => {
  const { person, agent, read, sees } = await desk();
  const planned = await agent(writing("::pending[Risks: what could slip]\n\n::pending[Costs: what it takes]"));
  const { view } = person;
  view.dispatch(view.state.tr.delete(0, 1));
  await read();
  const [left] = view.state.doc.children.map(({ attrs }) => String(attrs.id));
  const filled = await agent({ op: "replace", target: { blocks: [left] }, content: { markdown: "## Costs\n\nNothing." } });

  expect(planned).toStrictEqual(["::Risks: what could slip", "::Costs: what it takes"]);
  expect([filled, sees()]).toStrictEqual([["## Costs", "Nothing."], ["## Costs", "Nothing."]]);
});

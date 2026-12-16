import { NodeSelection, TextSelection } from "prosemirror-state";
import { expect, onTestFinished, test, vi } from "vitest";
import { agentAt, aloneStoring, seeded, type Typist } from "../support/doc-company.ts";
import type { FrameOpening } from "@agentpages/host";
import { box, press, type } from "../support/doc-editor.ts";
import { atEnd, fence } from "../support/markdown.ts";
import { call, PAGE, uuid } from "../support/store.ts";

interface Desk {
  person: Typist["opened"];
  agent: (...ops: object[]) => Promise<void>;
  /** The Markdown an agent reads, without the lines of ids. */
  read: () => Promise<string>;
  /** Lets everything drawn later be drawn. */
  settle: () => Promise<void>;
  stores: (id: string, bytes: Uint8Array) => Promise<void>;
}

const desk = async (hosted: Parameters<typeof aloneStoring>[1] = {}): Promise<Desk> => {
  const doc = await aloneStoring(seeded(3), hosted);
  const person = doc.people[0]?.opened;
  if (person === undefined) throw new Error("Nobody opened the document.");
  const agent = agentAt(doc, 400);
  const settle = async (): Promise<void> => {
    await doc.rest();
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  };
  return {
    person,
    settle,
    agent: async (...ops) => {
      await agent.edit(...ops);
      await settle();
    },
    read: async () => (await agent.read()).join("\n"),
    stores: async (id, bytes) => {
      await call(doc.target, ["files_put", { opId: uuid(900), pageId: PAGE, id, name: `${id}.png`, mimeType: "image/png", blob: Buffer.from(bytes).toString("base64") }]);
    },
  };
};

const writing = atEnd;

/** The id of a drawing's gradient, and how its rectangle and its copy name it. */
const partsOf = (drawing: Element): (string | null | undefined)[] => [drawing.querySelector("linearGradient")?.id, drawing.querySelector("rect")?.getAttribute("fill"), drawing.querySelector("use")?.getAttribute("href")];

const shown = ({ element }: Typist["opened"], selector: string): Element[] => [...element.querySelectorAll(selector)];

const titlesIn = (person: Typist["opened"]): string[] => shown(person, ".chart .mark > title").map(({ textContent }) => textContent);

/** Sets what a field of the page holds, as a person does who types in it or picks from it, and says so. */
const filled = (field: Element | undefined, { value, event = "change" }: { value: string; event?: string }): void => {
  if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement)) throw new TypeError("There is no field.");
  field.value = value;
  field.dispatchEvent(event === "change" ? new Event("change") : new KeyboardEvent("keydown", { key: event }));
};

const labelIn = (person: Typist["opened"]): Element | undefined => shown(person, ".drawn svg text.label")[0];

/** Clicks the label of a drawing that an agent writes, whose one label says "Start". */
const clickedLabel = async ({ person, agent }: Desk): Promise<void> => {
  await agent(writing(fence("svg", '<svg viewBox="0 0 100 40"><text id="title" x="10" y="25">Start</text></svg>')));
  labelIn(person)?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
};

const caretInto = (person: Typist["opened"], at: number): void => {
  const { view } = person;
  box(person).focus();
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, at)));
};

test("[DOC-40] a person picks a language and sees the code highlighted, and an agent reads it as fenced code", async () => {
  const { person, agent, read } = await desk();
  await agent(writing(fence("", "const a = 1; // one")));
  filled(shown(person, "pre .code-bar select")[0], { value: "ts" });

  await expect(read()).resolves.toBe("```ts\nconst a = 1; // one\n```");
  expect(shown(person, ".tk-keyword").map(({ textContent }) => textContent)).toStrictEqual(["const"]);
  expect(shown(person, ".tk-comment").map(({ textContent }) => textContent)).toStrictEqual(["// one"]);
});

test("[DOC-43] a person sees comma-separated text that an agent writes as a grid", async () => {
  const { person, agent } = await desk();
  await agent(writing(fence("csv", 'name,count\n"Smith, J",3')));

  expect(shown(person, ".drawn table.grid tr").map((row) => [...row.children].map(({ textContent }) => textContent))).toStrictEqual([["name", "count"], ["Smith, J", "3"]]);
});

test("[DOC-47] [DOC-48] a person hovers the values of a chart and opens its data, and sees it follow when an agent changes one number", async () => {
  const { person, agent } = await desk();
  await agent(writing(fence("chart", '{"mark": "bar", "x": "Quarter", "y": ["Revenue"]}\n\nQuarter,Revenue\nQ1,10\nQ2,12')));
  const id = String(person.view.state.doc.child(0).attrs.id);

  expect(titlesIn(person)).toStrictEqual(["Q1 · Revenue: 10", "Q2 · Revenue: 12"]);
  expect(shown(person, ".drawn details table.grid td").map(({ textContent }) => textContent)).toStrictEqual(["Q1", "10", "Q2", "12"]);
  await agent({ op: "replace", target: { find: "12", within: id }, content: { text: "14" } });
  expect(titlesIn(person)).toStrictEqual(["Q1 · Revenue: 10", "Q2 · Revenue: 14"]);
});

test("[DOC-51] a person who breaks the source of a chart keeps seeing the last good one, and what is wrong", async () => {
  const { person, agent } = await desk();
  await agent(writing(fence("chart", '{"mark": "bar", "x": "Q", "y": ["N"]}\n\nQ,N\na,1')));
  caretInto(person, person.view.state.doc.child(0).nodeSize - 1);
  await type(person, "x");
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

  expect(titlesIn(person)).toStrictEqual(["a · N: 1"]);
  expect(shown(person, ".drawn .problem").map(({ textContent }) => textContent)).toStrictEqual(['Row 1, `N`: "1x" is no number.']);
  expect(shown(person, "pre.editing")).toHaveLength(1);
});

test("[DOC-49] [DOC-50] a person reads a drawing and rewords a label in place, and an agent changes one label by name", async () => {
  const sitting = await desk();
  const { person, agent, read, settle } = sitting;
  await clickedLabel(sitting);
  filled(shown(person, ".label-editor")[0], { value: "Go <now>", event: "Enter" });
  await settle();

  await expect(read()).resolves.toBe('```svg\n<svg viewBox="0 0 100 40"><text id="title" x="10" y="25">Go &lt;now&gt;</text></svg>\n```');
  await agent({ op: "replace", target: { find: "Go &lt;now&gt;" }, content: { text: "Stop" } });
  expect(labelIn(person)?.textContent).toBe("Stop");
});

test("[DOC-45] [DOC-53] a person sees a picture an agent placed, and aligns it and changes its caption and alt text", async () => {
  const { person, agent, read, stores, settle } = await desk();
  await stores("dot-png", new Uint8Array([137, 80, 78, 71]));
  await agent(writing('![A dot](file:dot-png "A caption")'));
  const [image] = shown(person, "figure[data-kind=picture] img");

  expect([image?.getAttribute("alt"), image?.getAttribute("src")]).toStrictEqual(["A dot", "data:image/png;base64,iVBORw=="]);
  expect(shown(person, "figcaption").map(({ textContent }) => textContent)).toStrictEqual(["A caption"]);
  person.view.dispatch(person.view.state.tr.setSelection(NodeSelection.create(person.view.state.doc, 0)));
  const [, centre] = shown(person, ".picture-bar button");
  centre?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  const [alt, caption] = shown(person, ".picture-bar input");
  filled(alt, { value: "A red dot" });
  filled(caption, { value: "One dot" });
  await settle();

  await expect(read()).resolves.toBe('![A red dot](file:dot-png "One dot")');
  expect(shown(person, "figure[data-align=center]")).toHaveLength(1);
});

test("[DOC-50] someone who may only read a drawing sees it, and cannot reword its labels", async () => {
  const reading = await desk({ access: "read" });
  await clickedLabel(reading);

  expect(labelIn(reading.person)?.textContent).toBe("Start");
  expect(shown(reading.person, ".label-editor")).toStrictEqual([]);
});

/** Scripts the page asks for, which the test answers: with what the library would put on the page, or as a network that is down. */
const answering = (answer: (script: HTMLScriptElement) => unknown): HTMLScriptElement[] => {
  const asked: HTMLScriptElement[] = [];
  const watcher = new MutationObserver((changes) => {
    for (const script of changes.flatMap(({ addedNodes }) => [...addedNodes]).filter((node) => node instanceof HTMLScriptElement)) {
      asked.push(script);
      const global = answer(script);
      Object.assign(globalThis, global ?? {});
      script.dispatchEvent(new Event(global === null ? "error" : "load"));
    }
  });
  watcher.observe(document.head, { childList: true });
  onTestFinished(() => {
    watcher.disconnect();
  });
  return asked;
};

const KATEX = { katex: { renderToString: (tex: string) => `<math display="block"><mi>${tex}</mi></math>` } };

test("[DOC-41] a person sees the formula an agent writes, drawn by a library loaded once, from one origin, with its hash, and only when there is a formula", async () => {
  const asked = answering(() => KATEX);
  const { person, agent } = await desk();
  await agent(writing("words"));
  const before = asked.length;
  await agent(writing([fence("latex", "x"), fence("latex", "y")].join("\n\n")));

  expect(before).toBe(0);
  expect(asked.map(({ src, integrity, crossOrigin }) => [src, integrity.slice(0, 7), crossOrigin])).toStrictEqual([[expect.stringMatching(/^https:\/\/scripts\.test\/npm\/katex@/u), "sha256-", "anonymous"]]);
  expect(shown(person, ".drawn .formula math").map(({ textContent }) => textContent)).toStrictEqual(["x", "y"]);
});

test("[DOC-42] [DOC-44] without a network, a diagram or an exhibit shows its source and says why it is not drawn", async () => {
  answering(() => null);
  const { person, agent } = await desk();
  await agent(writing([fence("mermaid", "flowchart LR\n  A --> B"), fence("markdown", "# Hi")].join("\n\n")));

  expect(shown(person, ".drawn .problem").map(({ textContent }) => textContent)).toStrictEqual([
    "It could not be loaded from https://scripts.test. Its source is shown instead.",
    "It could not be loaded from https://scripts.test. Its source is shown instead.",
  ]);
});

test("[DOC-44] a Markdown exhibit is shown with only the tags of Markdown, and links out of the page", async () => {
  answering(() => ({ marked: { parse: () => '<h1 onclick="x()">Hi</h1><script>bad()</script><a href="javascript:x()">a</a><a href="https://example.com">b</a><img src="https://example.com/x.png">' } }));
  const { person, agent } = await desk();
  await agent(writing(fence("markdown", "# Hi")));

  expect(shown(person, ".drawn .exhibit")[0]?.innerHTML).toBe('<h1>Hi</h1><a>a</a><a href="https://example.com">b</a>');
});

test("[DOC-49] two drawings with the same ids each lead to their own parts, and to nothing else on the page", async () => {
  const { person, agent } = await desk();
  const svg = '<svg><defs><linearGradient id="g"/></defs><rect fill="url(#g)"/><use href="#g"/></svg>';
  await agent(writing([fence("svg", svg), fence("svg", svg)].join("\n\n")));
  const drawings = shown(person, ".drawn svg");
  const [first, second] = drawings.map(partsOf);

  expect(first).toStrictEqual([expect.stringMatching(/^drawing-\w+-g$/u), `url(#${String(first?.[0])})`, `#${String(first?.[0])}`]);
  expect(second?.[0]).not.toBe(first?.[0]);
  expect(second).toStrictEqual([second?.[0], `url(#${String(second?.[0])})`, `#${String(second?.[0])}`]);
});

const SALES = "https://pages.test/p/sales#secret";

/** A host that opens one page, shared by its link, and no other. */
const opening = (url: string): Promise<FrameOpening> =>
  Promise.resolve(url === SALES ? { page: { title: "Sales", access: "link-read", version: 1 }, access: "read", src: "https://page-2.pages.test/" } : { error: "Forbidden" });

/** Sends a form with one field, as a person does who types in it and presses Enter. */
const sent = (form: Element | undefined, value: string): void => {
  const field = form?.querySelector("input");
  if (field === null || field === undefined) throw new TypeError("There is no form.");
  field.value = value;
  form?.dispatchEvent(new Event("submit", { cancelable: true }));
};

const embedsOf = (person: Typist["opened"]): (string | null | undefined)[][] =>
  shown(person, "[data-kind=embed]").map((embed) => [embed.querySelector(".embed-title")?.textContent, embed.querySelector("iframe")?.getAttribute("src") ?? embed.querySelector(".embed-refused")?.textContent]);

test("[DOC-54] a person sees a page an agent shows under its title and who may open it, in a sandboxed frame of its own, and a page not shared with them says so", async () => {
  const { person, agent, settle } = await desk({ opening });
  await agent(writing(`::page{url="${SALES}"}\n\n::page{url="https://pages.test/p/private"}`));
  await settle();

  expect(embedsOf(person)).toStrictEqual([
    ["Sales · Anyone with the link can view it", "https://page-2.pages.test/"],
    ["https://pages.test/p/private", "This page is not shared with you, or its link no longer works."],
  ]);
  expect(shown(person, "iframe").map((frame) => [frame.getAttribute("sandbox"), frame.getAttribute("referrerpolicy")])).toStrictEqual([["allow-scripts allow-same-origin", "no-referrer"]]);
});

/** The frame of the page that a document shows, and what is in it. */
const frameIn = ({ element }: Typist["opened"]): { frame: HTMLIFrameElement; view: Window } => {
  const frame = element.querySelector("iframe");
  if (!frame?.contentWindow) throw new TypeError("No page is shown.");
  return { frame, view: frame.contentWindow };
};

test("[HOST-27] [HOST-28] the frame of a page is let go to its view once, when it has loaded, and the focus stays where it is", async () => {
  const { person, agent, settle } = await desk({ opening });
  await agent(writing(`::page{url="${SALES}"}`));
  await settle();
  const { frame, view } = frameIn(person);
  const posted = vi.spyOn(view, "postMessage").mockImplementation(() => {});
  const before = document.activeElement;
  frame.dispatchEvent(new Event("load"));
  frame.dispatchEvent(new Event("load"));

  expect([posted.mock.calls, document.activeElement]).toStrictEqual([[["open", "https://page-2.pages.test"]], before]);
});

test("[DOC-54] a person pastes the link of a page after a slash, told that it shares the link, and an agent reads it", async () => {
  const { person, read, settle } = await desk({ opening });
  caretInto(person, 1);
  await type(person, "/page");
  press(person, "Enter");
  const [form] = shown(person, "form.embed-ask");
  sent(form, SALES);
  await settle();

  expect(form?.textContent).toContain("shares its link with everyone who can read this document");
  await expect(read()).resolves.toBe(`::page{url="${SALES}"}`);
  expect(embedsOf(person)).toStrictEqual([["Sales · Anyone with the link can view it", "https://page-2.pages.test/"]]);
});

test("[DOC-54] where the host shows no pages, a page says so and a person is offered none", async () => {
  const { person, agent } = await desk();
  await agent(writing(`::page{url="${SALES}"}`));
  caretInto(person, person.view.state.doc.content.size - 1);
  await type(person, "/page");

  expect(embedsOf(person)).toStrictEqual([[SALES, "Pages can be shown here only where they are hosted."]]);
  expect(shown(person, "[role=option]").map(({ textContent }) => textContent)).not.toContain("Page");
});

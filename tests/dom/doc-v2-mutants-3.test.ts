import { mountDocEditor } from "@agentpages/doc";
import { expect, onTestFinished, test, vi } from "vitest";
import { agentAt, seeded, type Typist } from "../support/doc-company.ts";
import { liveDoc } from "../support/live-doc.ts";
import { atEnd, fence } from "../support/markdown.ts";

interface ScriptDesk {
  person: Typist["opened"];
  agent: (...ops: object[]) => Promise<void>;
}

const scriptDesk = async (scriptsOrigin: string): Promise<ScriptDesk> => {
  const doc = await liveDoc({
    viewers: [0],
    random: seeded(31),
    open: (tools) => {
      const element = document.createElement("main");
      document.body.append(element);
      const editor = mountDocEditor(element, { ...tools, first: "main", access: "write", scriptsOrigin, openLink: () => {} });
      onTestFinished(() => { element.remove(); editor.close(); });
      return { element, ...editor };
    },
  });
  const person = doc.people[0]?.opened;
  if (person === undefined) throw new Error("No editor.");
  const agent = agentAt(doc, 700);
  return {
    person,
    agent: async (...ops) => {
      await agent.edit(...ops);
      await doc.rest();
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });
    },
  };
};

const fulfillScript = (node: Node, { name, value }: { name: string; value: unknown }): void => {
  if (!(node instanceof HTMLScriptElement)) return;
  Reflect.set(globalThis, name, value);
  node.dispatchEvent(new Event("load"));
};

const serveScript = (name: string, value: unknown): void => {
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      for (const added of record.addedNodes) fulfillScript(added, { name, value });
    }
  });
  observer.observe(document.head, { childList: true });
  onTestFinished(() => {
    observer.disconnect();
    Reflect.deleteProperty(globalThis, name);
  });
};

const problemOf = async (origin: string, katexValue: unknown): Promise<string[]> => {
  serveScript("katex", katexValue);
  const { person, agent } = await scriptDesk(origin);
  await agent(atEnd(fence("latex", "x")));
  return [...person.element.querySelectorAll(".drawn .problem")].map(({ textContent }) => textContent);
};

test("[DOC-41] formulaOf passes displayMode, mathml output, and throwOnError options to katex", async () => {
  const renderToString = vi.fn<(tex: string) => string>((tex) => `<math display="block"><mi>${tex}</mi></math>`);
  serveScript("katex", { renderToString });
  const { person, agent } = await scriptDesk("https://katex-opts.test");
  await agent(atEnd(fence("latex", "a+b")));

  expect(renderToString).toHaveBeenCalledWith("a+b", { displayMode: true, output: "mathml", throwOnError: true });
  expect(person.element.querySelector(".drawn .formula math")?.textContent).toBe("a+b");
});

test.each([
  { name: "null", origin: "https://katex-null.test", value: null },
  { name: "number", origin: "https://katex-num.test", value: 42 },
  { name: "empty object", origin: "https://katex-empty.test", value: {} },
  { name: "non-function renderToString", origin: "https://katex-badfn.test", value: { renderToString: 123 } },
])("[DOC-41] formulaOf rejects unexpected katex global ($name) with the expected message", async ({ origin, value }) => {
  const problems = await problemOf(origin, value);

  expect(problems).toStrictEqual(["The library that draws it is not what was expected."]);
});

test("[DOC-42] diagramOf renders with mermaid and picks dark theme when matchMedia matches dark", async () => {
  const initialize = vi.fn<(config: object) => void>();
  const render = vi.fn<() => Promise<{ svg: string }>>(() => Promise.resolve({ svg: "<svg><rect/></svg>" }));
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  serveScript("mermaid", { initialize, render });
  const { person, agent } = await scriptDesk("https://mermaid-dark.test");
  await agent(atEnd(fence("mermaid", "flowchart LR\n  A --> B")));
  const image = person.element.querySelector(".drawn img.diagram");

  expect(initialize).toHaveBeenCalledWith({
    startOnLoad: false,
    securityLevel: "strict",
    theme: "dark",
    flowchart: { htmlLabels: false },
  });
  expect(image?.getAttribute("alt")).toBe("flowchart LR");
  expect(image?.getAttribute("src")).toContain("data:image/svg+xml;charset=utf-8,");
});

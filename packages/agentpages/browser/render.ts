import { mountRender } from "@agentpages/shell";

const { inspect } = mountRender(document);

Object.assign(globalThis, { inspectPage: inspect });

import { mountRender } from "@agentpages/shell";

const { inspect, print } = mountRender(document);

Object.assign(globalThis, { inspectPage: inspect, printPage: print });

import { mountRender } from "@agentpages/shell";

const { inspect, print, export: exported } = mountRender(document);

Object.assign(globalThis, { inspectPage: inspect, printPage: print, exportPage: exported });

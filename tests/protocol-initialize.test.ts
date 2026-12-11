import { EXTENSION_ID, InitializeResultSchema, validate } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { isObject, type JsonObject } from "./support/json.ts";
import { capabilityExample } from "./support/spec.ts";

const HOST_INFO = { name: "host", version: "1.0.0" };

const withoutRender = (capability: JsonObject): JsonObject => Object.fromEntries(Object.entries(capability).filter(([key]) => key !== "render"));

const CAPABILITY = isObject(capabilityExample) ? capabilityExample : {};

const HOST_CAPABILITY: JsonObject = { ...CAPABILITY, access: "read" };

const initializeResult = (experimental: unknown): JsonObject => ({
  protocolVersion: "2026-01-26",
  hostInfo: { ...HOST_INFO, title: "A host" },
  hostCapabilities: { experimental, openLinks: {}, logging: {} },
  hostContext: { theme: "dark" },
  more: true,
});

test("[VER-1] the result of ui/initialize is read without render and without the fields this protocol does not know", () => {
  const read = validate(InitializeResultSchema, initializeResult({ [EXTENSION_ID]: HOST_CAPABILITY, other: {} }));

  expect(read).toStrictEqual({
    ok: true,
    value: {
      protocolVersion: "2026-01-26",
      hostInfo: HOST_INFO,
      hostCapabilities: { openLinks: {}, experimental: { [EXTENSION_ID]: withoutRender(HOST_CAPABILITY) } },
      hostContext: {},
    },
  });
});

const ADVERTISING = initializeResult({ [EXTENSION_ID]: HOST_CAPABILITY });

test.each<[unknown, boolean]>([["read", true], ["write", true], ["owner", false], [undefined, false]])("[EXT-10] a host whose access is %s is one of this protocol: %s", (access, ok) => {
  expect(validate(InitializeResultSchema, initializeResult({ [EXTENSION_ID]: { ...CAPABILITY, access } })).ok).toBe(ok);
});

test.each<[string, unknown]>([
  ["has no experimental capabilities", { ...initializeResult({}), hostCapabilities: {} }],
  ["does not advertise the extension", initializeResult({ other: {} })],
  ["advertises what is not a capability", initializeResult({ [EXTENSION_ID]: { version: "0.1" } })],
  ["names no host", { ...ADVERTISING, hostInfo: { name: "host" } }],
  ["has no version", { ...ADVERTISING, protocolVersion: 1 }],
  ["has no context", { ...ADVERTISING, hostContext: null }],
])("[EXT-2] a result of ui/initialize that %s is not one of a host of this protocol", (_what, result) => {
  expect(validate(InitializeResultSchema, result).ok).toBe(false);
});

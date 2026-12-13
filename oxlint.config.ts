import { defineConfig, type OxlintOverride } from "oxlint";

const packages = ["protocol", "storage", "client", "host", "react", "server", "sqlite", "mcp", "conformance", "shell", "doc", "prose", "things", "board", "deck", "parts", "slides", "whiteboard", "renderer", "agentpages"];
const uiFrameworks = ["react", "react-dom", "vue", "svelte"];

const relativeIntoAnotherPackage = (from: string) => ({
  regex: `^(\\.\\./)+(${packages.filter((name) => name !== from).join("|")})/`,
  message: "Import another package by its name.",
});

const onlyThesePackages = (allowed: string[]) => ({
  group: ["agentpages", "@agentpages/*", ...allowed.map((name) => `!@agentpages/${name}`)],
  message: "This package may not depend on that one. See the package table in README.md.",
});

const noUiFramework = {
  group: uiFrameworks.flatMap((name) => [name, `${name}/*`]),
  message: "This package is framework-free.",
};

const knowsNothingOfSlides = {
  regex: "/(dom|draw|edit|live|place|type|view|words)/",
  message: "arrange/ knows only of boxes and points, so that a whiteboard can use it.",
};

const knowsNothingOfEditing = {
  regex: "/(edit|view)/",
  message: "What draws and reads a deck knows nothing of what changes it.",
};

const restrictImports = (patterns: object[]): NonNullable<OxlintOverride["rules"]> => ({
  "eslint/no-restricted-imports": ["error", { patterns }],
});

const boundary = (name: string, patterns: object[]): OxlintOverride => ({
  files: [`packages/${name}/**`],
  rules: restrictImports([relativeIntoAnotherPackage(name), ...patterns]),
});

const testsUsePublicApi: OxlintOverride = {
  files: ["**/*.test.ts"],
  rules: restrictImports([
    { group: ["./*", "../*", "!./index.js"], message: "Tests import only a package's entry point." },
  ]),
};

export default defineConfig({
  plugins: ["eslint", "typescript", "unicorn", "oxc", "import", "promise", "node", "vitest"],
  options: { typeAware: true, reportUnusedDisableDirectives: "error" },
  categories: { correctness: "error", suspicious: "error", pedantic: "error", perf: "error" },
  ignorePatterns: ["dist", "reports"],
  rules: {
    "typescript/no-explicit-any": "error",
    "typescript/no-non-null-assertion": "error",
    "typescript/no-unnecessary-condition": "error",
    "typescript/ban-ts-comment": ["error", { "ts-expect-error": true, "ts-ignore": true, "ts-nocheck": true }],
    "unicorn/no-array-callback-reference": "off",
    "typescript/prefer-readonly-parameter-types": "off",
    "import/no-cycle": "error",
    "eslint/max-params": ["error", { max: 2 }],
    "eslint/max-lines-per-function": ["error", { max: 40, skipBlankLines: true }],
    "eslint/max-depth": ["error", { max: 2 }],
    "eslint/complexity": ["error", { max: 8 }],
  },
  overrides: [
    boundary("protocol", [onlyThesePackages([])]),
    boundary("storage", [onlyThesePackages([])]),
    boundary("client", [onlyThesePackages(["protocol"])]),
    boundary("host", [onlyThesePackages(["protocol"]), noUiFramework]),
    boundary("server", [onlyThesePackages(["protocol", "storage"]), noUiFramework]),
    boundary("sqlite", [onlyThesePackages(["storage"]), noUiFramework]),
    boundary("react", [onlyThesePackages(["protocol", "host"])]),
    boundary("mcp", [onlyThesePackages(["protocol", "server"])]),
    boundary("conformance", [onlyThesePackages(["protocol", "storage"]), noUiFramework]),
    boundary("shell", [onlyThesePackages(["protocol", "host"]), noUiFramework]),
    boundary("prose", [onlyThesePackages(["protocol"]), noUiFramework]),
    boundary("things", [onlyThesePackages(["protocol"]), noUiFramework]),
    boundary("board", [onlyThesePackages(["protocol", "things"]), noUiFramework]),
    boundary("deck", [onlyThesePackages(["protocol", "prose", "things"]), noUiFramework]),
    boundary("doc", [onlyThesePackages(["protocol", "client", "prose"])]),
    boundary("parts", [onlyThesePackages(["protocol", "client"]), noUiFramework]),
    boundary("slides", [onlyThesePackages(["protocol", "client", "prose", "deck", "parts"]), noUiFramework]),
    boundary("whiteboard", [onlyThesePackages(["protocol", "client", "board", "parts"]), noUiFramework]),
    { files: ["packages/slides/src/arrange/**"], rules: restrictImports([relativeIntoAnotherPackage("slides"), onlyThesePackages(["protocol"]), knowsNothingOfSlides, noUiFramework]) },
    { files: ["packages/slides/src/{draw,live,words,place}/**"], rules: restrictImports([relativeIntoAnotherPackage("slides"), onlyThesePackages(["protocol", "client", "prose", "deck", "parts"]), knowsNothingOfEditing, noUiFramework]) },
    boundary("renderer", [onlyThesePackages(["protocol", "server", "renderer"]), noUiFramework]),
    boundary("agentpages", [onlyThesePackages(["protocol", "storage", "server", "sqlite", "mcp", "doc", "prose", "deck", "slides", "board", "whiteboard", "shell", "renderer"])]),
    testsUsePublicApi,
  ],
});

import type { Issue, Issues, JsonSchema } from "@agentpages/protocol";

export interface CompiledSchema {
  /** What is wrong with `data`. Nothing when it matches the schema. */
  check(data: unknown): Issue[];
}

export interface SchemaCompiler {
  /** What is wrong with `schema`, when `schema` is not valid JSON Schema 2020-12, or refers to anything outside itself. */
  compile(schema: JsonSchema): CompiledSchema | { issues: Issues };
}

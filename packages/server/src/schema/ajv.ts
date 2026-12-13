import type { Issue, Issues, JsonSchema } from "@agentpages/protocol";
import { Ajv2020 } from "ajv/dist/2020.js";
import type { CompiledSchema, SchemaCompiler } from "../ports/compiler.js";
import { issueOf } from "./words.js";

/**
 * Ajv is strict by default: it rejects what JSON Schema 2020-12 does not define. Its opinions about schemas that are
 * valid all the same are turned off, formats are not checked, and every problem of the data is reported.
 */
const OPTIONS = { strictTypes: false, strictTuples: false, validateFormats: false, allErrors: true, verbose: true } as const;

const UNKNOWN_KEYWORD = /unknown keyword: "(?<name>[^"]*)"/u;
const LOST_REFERENCE = /can't resolve reference (?<name>\S+)/u;

/** What Ajv throws at a schema that is of the right form and still has no meaning. */
const thrown = (error: unknown): Issue => {
  const text = String(error);
  const keyword = UNKNOWN_KEYWORD.exec(text)?.groups?.name;
  if (keyword !== undefined) return { message: `"${keyword}" is no keyword of JSON Schema 2020-12. Leave it out, or say it in a description.` };
  const reference = LOST_REFERENCE.exec(text)?.groups?.name;
  if (reference !== undefined) return { message: `$ref names ${reference}, which is not in this schema. Put it under $defs, and name it as #/$defs/<name>.` };
  return { message: `this is no JSON Schema 2020-12 that stands alone: ${text.replace(/^Error: /u, "").replace("strict mode: ", "")}.` };
};

/** Each place in a schema that its dialect does not allow, once: the first finding there says what is wrong. */
const malformed = (ajv: Ajv2020, schema: JsonSchema): Issue[] => {
  void ajv.validateSchema(schema);
  const found = (ajv.errors ?? []).map(issueOf);
  return found.filter(({ path = [] }, at) => found.findIndex((other) => String(other.path) === String(path)) === at);
};

/** A fresh Ajv for every schema, so that no schema can refer to another one. Nothing is ever loaded from a `$ref`. */
const compiled = (ajv: Ajv2020, schema: JsonSchema): CompiledSchema => {
  const validateData = ajv.compile(schema);
  return {
    check: (data) => {
      validateData(data);
      return (validateData.errors ?? []).map(issueOf);
    },
  };
};

const compile = (schema: JsonSchema): CompiledSchema | { issues: Issues } => {
  const [first, ...rest] = malformed(new Ajv2020(OPTIONS), schema);
  return first === undefined ? compiled(new Ajv2020(OPTIONS), schema) : { issues: [first, ...rest] };
};

/** A SchemaCompiler built on Ajv. */
export const ajvSchemaCompiler: SchemaCompiler = {
  compile: (schema) => {
    try {
      return compile(schema);
    } catch (error) {
      return { issues: [thrown(error)] };
    }
  },
};

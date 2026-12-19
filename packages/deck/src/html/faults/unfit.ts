import type { HtmlFaultCode } from "./faults.js";

/** Why a value cannot be kept, thrown by what reads it to what knows where it is, and so what it may be. The message may be empty. */
export class Unfit extends Error {
  readonly code: HtmlFaultCode;

  constructor(message: string, code: HtmlFaultCode = "style_value") {
    super(message);
    this.code = code;
  }
}

/** What a function returns, or why it cannot. */
export const orUnfit = <T>(run: () => T): T | Unfit => {
  try {
    return run();
  } catch (error) {
    if (error instanceof Unfit) return error;
    throw error;
  }
};

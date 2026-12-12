/** Notes until it is stopped what nobody catches, in place of the test runner, which would fail the run and not the test. */
export const notingUncaught = (uncaught: unknown[]): (() => void) => {
  const note = (error: unknown): void => { uncaught.push(error); };
  const noteEvent = (event: ErrorEvent): void => {
    event.preventDefault();
    note(event.error);
  };
  const [thrown, rejected] = [process.listeners("uncaughtException"), process.listeners("unhandledRejection")];
  process.removeAllListeners("uncaughtException").on("uncaughtException", note);
  process.removeAllListeners("unhandledRejection").on("unhandledRejection", note);
  window.addEventListener("error", noteEvent);
  return () => {
    window.removeEventListener("error", noteEvent);
    process.off("uncaughtException", note).off("unhandledRejection", note);
    thrown.forEach((listener) => { process.on("uncaughtException", listener); });
    rejected.forEach((listener) => { process.on("unhandledRejection", listener); });
  };
};

/** Lets Node say which rejections nobody handled. */
export const rejectionsSaid = (): Promise<void> => new Promise((resolve) => { setImmediate(resolve); });

/** Runs code of the page. What it throws goes to `report`, and never changes what the client does next. */
export type CallPage = (run: () => void) => void;

export const pageCaller =
  (report: (error: unknown) => void): CallPage =>
  (run) => {
    try {
      run();
    } catch (error) {
      report(error);
    }
  };

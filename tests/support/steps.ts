import { Session } from "node:inspector";

/** What mutation testing adds to the code to count and to switch its changes. */
const ADDED = /^(?:stry\w+_9fa48|retrieveNS|cover|isActive)$/u;

/** How many functions are called while something is done: its work, the same on every machine and however busy that is. */
export const stepsOf = (act: () => void): number => {
  const session = new Session();
  let steps = 0;
  session.connect();
  session.post("Profiler.enable");
  session.post("Profiler.startPreciseCoverage", { callCount: true, detailed: false });
  act();
  session.post("Profiler.takePreciseCoverage", (...[, { result }]) => {
    const called = result.flatMap(({ functions }) => functions).filter(({ functionName }) => !ADDED.test(functionName));
    steps = called.flatMap(({ ranges }) => ranges).reduce((sum, { count }) => sum + count, 0);
  });
  session.disconnect();
  return steps;
};

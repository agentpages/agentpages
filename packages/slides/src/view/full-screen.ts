import type { Cancel } from "@agentpages/protocol";

/** Asks the browser for all of the screen. Where it gives none, a show fills the view. */
export const enterFullScreen = async (): Promise<void> => {
  if (document.fullscreenEnabled) await document.documentElement.requestFullscreen({ navigationUI: "hide" });
};

export const leaveFullScreen = async (): Promise<void> => {
  if (document.fullscreenElement !== null) await document.exitFullscreen();
};

/** Tells when a person leaves full screen by the browser's own means. */
export const onFullScreenLeft = (left: () => void): Cancel => {
  const changed = (): void => {
    if (document.fullscreenElement === null) left();
  };
  document.addEventListener("fullscreenchange", changed);
  return () => {
    document.removeEventListener("fullscreenchange", changed);
  };
};

/** Asks the browser for all of the screen. Where it gives none, a show fills the view. */
export const enterFullScreen = async (): Promise<void> => {
  if (document.fullscreenEnabled) await document.documentElement.requestFullscreen({ navigationUI: "hide" });
};

export const leaveFullScreen = async (): Promise<void> => {
  if (document.fullscreenElement !== null) await document.exitFullscreen();
};

/** Tells each time that full screen is left, also by the browser's own means. */
export const onFullScreenLeft = (left: () => void): void => {
  document.addEventListener("fullscreenchange", () => {
    if (document.fullscreenElement === null) left();
  });
};

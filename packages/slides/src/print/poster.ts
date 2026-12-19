import { canvasOf } from "./canvas.js";

/** Resolves once a video has a picture to show, or cannot be played. */
const shows = (video: HTMLVideoElement): Promise<boolean> =>
  new Promise((resolve) => {
    video.addEventListener("loadeddata", () => { resolve(true); });
    video.addEventListener("error", () => { resolve(false); });
    if (video.readyState >= video.HAVE_CURRENT_DATA || video.error !== null) resolve(video.error === null);
  });

/** Gives a video without a poster its first picture as one. A file holds no video, and shows the poster. */
export const pose = async (video: HTMLVideoElement): Promise<void> => {
  if (!video.hasAttribute("src") || video.hasAttribute("poster")) return;
  video.preload = "auto";
  if (!(await shows(video))) return;
  video.poster = canvasOf(video, { width: video.videoWidth, height: video.videoHeight }).toDataURL();
};

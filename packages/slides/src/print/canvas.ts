/** Draws a picture, or what a video shows, on a canvas of a size. */
export const canvasOf = (shown: HTMLImageElement | HTMLVideoElement, { width, height, behind }: { width: number; height: number; behind?: string }): HTMLCanvasElement => {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("The browser cannot draw on a canvas.");
  if (behind !== undefined) {
    context.fillStyle = behind;
    context.fillRect(0, 0, width, height);
  }
  context.drawImage(shown, 0, 0);
  return canvas;
};

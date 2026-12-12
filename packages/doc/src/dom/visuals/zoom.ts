/** Shows a picture over the page in its own size. A click or Escape closes it. */
const zoom = ({ src, alt }: HTMLImageElement): void => {
  const [dialog, image] = [document.createElement("dialog"), document.createElement("img")];
  dialog.className = "zoomed";
  dialog.setAttribute("aria-label", alt === "" ? "Picture" : alt);
  Object.assign(image, { src, alt });
  dialog.append(image);
  dialog.addEventListener("click", () => { dialog.close(); });
  dialog.addEventListener("close", () => { dialog.remove(); });
  document.body.append(dialog);
  dialog.showModal();
};

/** A button that shows a picture in its own size. */
export const zoomButton = (image: HTMLImageElement): HTMLButtonElement => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "picture-zoom";
  button.textContent = "Zoom";
  button.addEventListener("click", () => { zoom(image); });
  return button;
};

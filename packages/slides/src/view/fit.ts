/** Keeps the slides in some boxes as large as each box lets them be. The size of a slide is set in CSS. */
export interface Fitting {
  add: (box: HTMLElement) => void;
  /** Fits a slide anew, as when the canvas of the deck changed. */
  fit: (box: HTMLElement) => void;
  drop: (box: HTMLElement) => void;
  close: () => void;
}

const fit = (box: HTMLElement): void => {
  const slide = box.firstElementChild;
  if (!(slide instanceof HTMLElement)) return;
  box.style.setProperty("--scale", String(Math.min(box.clientWidth / slide.offsetWidth, box.clientHeight / slide.offsetHeight)));
};

export const createFitting = (): Fitting => {
  const observer = new ResizeObserver((entries) => {
    for (const { target } of entries) if (target instanceof HTMLElement) fit(target);
  });
  return {
    add: (box) => {
      observer.observe(box);
    },
    fit,
    drop: (box) => {
      observer.unobserve(box);
    },
    close: () => {
      observer.disconnect();
    },
  };
};

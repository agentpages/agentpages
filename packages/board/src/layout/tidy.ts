import type { BoardBox } from "@agentpages/protocol";

const snap = (n: number): number => 8 * Math.round(n / 8);
const beyond = (n: number): number => 8 * Math.ceil(n / 8);

const settle = (box: BoardBox, placed: BoardBox[]): void => {
  box.x = snap(box.x);
  box.y = snap(box.y);
  let vertical = 0;
  const separate = (moved: boolean, fixed: BoardBox): boolean => {
    const right = fixed.x + fixed.w - box.x;
    const down = fixed.y + fixed.h - box.y;
    const up = box.y + box.h - fixed.y;
    if (Math.min(right, down, up, box.x + box.w - fixed.x) <= 0) return moved;
    const direction = up < down ? -1 : 1;
    if (right < Math.min(down, up) || direction === -vertical) box.x += beyond(right);
    else {
      vertical = direction;
      box.y += direction * beyond(Math.min(up, down));
    }
    return true;
  };
  while (placed.reduce(separate, false)) continue;
  placed.push(box);
};

export const tidy = (boxes: BoardBox[]): void => {
  const placed: BoardBox[] = [];
  for (const box of boxes.toSorted((a, b) => a.x - b.x || a.y - b.y)) settle(box, placed);
};

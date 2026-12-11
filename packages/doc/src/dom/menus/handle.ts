import { Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { blocksOf } from "../schema/blocks.js";
import { type BlockMenu, createBlockMenu } from "./block-menu.js";
import { dragBlocks, selectBlock } from "./drag.js";
import { pixels } from "./floating.js";
import { iconButton } from "./make.js";

const SIZE = 24;

/** The handle at the start of a block. */
interface Handle {
  view: EditorView;
  button: HTMLElement;
  menu: BlockMenu;
  /** The block it is beside. */
  element: Element | undefined;
}

const hide = (handle: Handle): void => {
  handle.element = undefined;
  handle.button.hidden = true;
};

const showAt = (handle: Handle, element: Element): void => {
  const { button } = handle;
  const { top, left } = element.getBoundingClientRect();
  const { lineHeight, paddingTop } = getComputedStyle(element);
  handle.element = element;
  button.hidden = false;
  button.style.top = `${top + scrollY + pixels(paddingTop) + (pixels(lineHeight) - SIZE) / 2}px`;
  button.style.left = `${Math.max(0, left + scrollX - SIZE - 2)}px`;
};

const isTouch = (): boolean => matchMedia("(pointer: coarse)").matches;

/** On a phone, where nothing hovers, the handle is beside the block of the caret. */
const followCaret = (handle: Handle): void => {
  const { view } = handle;
  const element = view.dom.children[view.state.selection.$from.index(0)];
  if (view.hasFocus() && view.editable && element !== undefined) showAt(handle, element);
  else hide(handle);
};

/** The block that is as high on the screen as a pointer. */
const elementAt = ({ dom }: EditorView, y: number): Element | undefined => {
  const { left, width } = dom.getBoundingClientRect();
  const found = document.elementFromPoint(left + width / 2, y);
  return [...dom.children].find((block) => found !== null && block.contains(found));
};

const isNear = ({ view: { dom } }: Handle, target: Node): boolean => target === dom || dom.contains(target) || target.contains(dom);

const followPointer = (handle: Handle, { target, clientY }: MouseEvent): void => {
  if (!(target instanceof Node) || handle.button.contains(target) || isTouch()) return;
  if (!handle.view.editable || !isNear(handle, target)) {
    hide(handle);
    return;
  }
  const element = elementAt(handle.view, clientY);
  if (element !== undefined && element !== handle.element) showAt(handle, element);
};

const openMenu = ({ view, menu }: Handle): void => {
  const element = view.dom.children[view.state.selection.$from.index(0)];
  if (element !== undefined) menu.open(element.getBoundingClientRect());
};

/** A press of the handle drags its block, or opens its menu. */
const pressed = async (handle: Handle, press: PointerEvent): Promise<void> => {
  const { view, button, element } = handle;
  const block = element === undefined ? undefined : blocksOf(view.state.doc)[[...view.dom.children].indexOf(element)];
  if (block === undefined || press.button !== 0) return;
  press.preventDefault();
  selectBlock(view, block);
  if (await dragBlocks(view, { handle: button, press })) hide(handle);
  else openMenu(handle);
};

const handleOf = (view: EditorView): Handle => {
  const button = iconButton({ label: "Block menu", icon: "grip", keys: "Mod-/", act: () => false });
  button.className = "handle";
  button.hidden = true;
  view.dom.after(button);
  const handle: Handle = { view, button, menu: createBlockMenu(view), element: undefined };
  button.addEventListener("pointerdown", (press) => {
    void pressed(handle, press);
  });
  return handle;
};

/** A handle at the start of the block under the pointer, to drag it by, with a menu. Mod-/ opens the menu too. */
export const handles = (): Plugin => {
  const shown: { handle?: Handle } = {};
  return new Plugin({
    props: {
      handleKeyDown: (view, { key, metaKey, ctrlKey }) => {
        const isAsking = key === "/" && (metaKey || ctrlKey) && view.editable && shown.handle !== undefined;
        if (isAsking && shown.handle !== undefined) openMenu(shown.handle);
        return isAsking;
      },
    },
    view: (view) => {
      const handle = handleOf(view);
      shown.handle = handle;
      const overs = (event: MouseEvent): void => {
        followPointer(handle, event);
      };
      document.addEventListener("mousemove", overs);
      return {
        update: (_view, before) => {
          if (isTouch()) followCaret(handle);
          else if (before.doc !== view.state.doc) hide(handle);
        },
        destroy: () => {
          document.removeEventListener("mousemove", overs);
          handle.button.remove();
          handle.menu.remove();
        },
      };
    },
  });
};

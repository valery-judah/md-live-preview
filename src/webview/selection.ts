// CodeMirror draws a selection that covers whole lines out to the edges of `.cm-content`, its
// side padding included. So the selection reached about 30px past the text on each side, and out
// of the background of a code block. This clips CodeMirror's selection layer to the text column.

import { type EditorView, ViewPlugin } from '@codemirror/view';

export const clipSelection = ViewPlugin.fromClass(
  class {
    constructor(private readonly view: EditorView) {
      this.measure();
    }

    // On every update, not just geometry changes: turning on line numbers moves the text to the
    // right without changing its width, and CodeMirror doesn't count that as one. The reads run
    // with CodeMirror's own, after layout, so they cost little.
    update() {
      this.measure();
    }

    private measure() {
      this.view.requestMeasure({
        key: this,
        read: (view) => {
          const scroller = view.scrollDOM;
          const content = view.contentDOM;
          const box = content.getBoundingClientRect();
          const style = getComputedStyle(content);
          // The selection layer's (0, 0) is the top left of the scrolled content, as for the
          // positions CodeMirror gives its rectangles.
          const originX = scroller.getBoundingClientRect().left - scroller.scrollLeft;
          return {
            left: box.left + Number.parseFloat(style.paddingLeft) - originX,
            right: box.right - Number.parseFloat(style.paddingRight) - originX,
            height: scroller.scrollHeight,
          };
        },
        write: ({ left, right, height }, view) => {
          const layer = view.scrollDOM.querySelector<HTMLElement>(':scope > .cm-selectionLayer');
          if (!layer) return;
          layer.style.clipPath = `polygon(${left}px 0, ${right}px 0, ${right}px ${height}px, ${left}px ${height}px)`;
        },
      });
    }
  },
);

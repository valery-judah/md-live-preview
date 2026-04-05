// Whether the editor has the keyboard focus. A table cell being edited is a small editor of its
// own inside the text (see tables.ts), so focus in it counts as focus in the editor.

import { StateEffect, StateField } from '@codemirror/state';
import { type EditorView, ViewPlugin } from '@codemirror/view';

const setFocused = StateEffect.define<boolean>();

/** When the editor doesn't have focus, everything is rendered (no raw lines). */
export const focusField = StateField.define<boolean>({
  create: () => false,
  update(value, tr) {
    for (const e of tr.effects) if (e.is(setFocused)) value = e.value;
    return value;
  },
});

/**
 * Follows focus going in and out of the text, a cell editor included. The check waits for the
 * focus to settle: moving it from the text into a cell blurs one and focuses the other.
 */
export const focusTracker = ViewPlugin.fromClass(
  class {
    private destroyed = false;
    private readonly schedule = () => queueMicrotask(() => this.check());

    constructor(private readonly view: EditorView) {
      view.contentDOM.addEventListener('focusin', this.schedule);
      view.contentDOM.addEventListener('focusout', this.schedule);
    }

    private check() {
      if (this.destroyed) return;
      const doc = this.view.dom.ownerDocument;
      const focused = doc.hasFocus() && this.view.contentDOM.contains(doc.activeElement);
      if (focused !== this.view.state.field(focusField)) {
        this.view.dispatch({ effects: setFocused.of(focused) });
      }
    }

    destroy() {
      this.destroyed = true;
      this.view.contentDOM.removeEventListener('focusin', this.schedule);
      this.view.contentDOM.removeEventListener('focusout', this.schedule);
    }
  },
);

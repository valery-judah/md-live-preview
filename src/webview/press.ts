// What the live preview reveals stays as it was while a mouse button is held down in the text.
//
// Clicking a line moves the cursor there, which shows the line's Markdown, and the text moves to
// make room for the marks. During a drag that would move the text under the pointer, so the
// selection would end somewhere else than where the user points. The reveal waits for the button
// to come up, as in Obsidian.
//
// A double-click is two presses, and the first one's release already shows the Markdown. So the
// second press of a double or triple click shows again what was shown before the first one, and
// CodeMirror picks the word or line in the text the user aimed at.

import { type ChangeDesc, type EditorState, StateEffect, StateField } from '@codemirror/state';
import { type EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';
import { focusField } from './focus';

interface Span {
  readonly from: number;
  readonly to: number;
}

const setPress = StateEffect.define<readonly Span[] | null>();

const mapSpans = (spans: readonly Span[], changes: ChangeDesc) =>
  spans.map((s) => ({ from: changes.mapPos(s.from), to: changes.mapPos(s.to) }));

/** While a mouse button is held down in the text: the ranges whose Markdown is shown. */
const pressField = StateField.define<readonly Span[] | null>({
  create: () => null,
  update(value, tr) {
    for (const e of tr.effects) if (e.is(setPress)) return e.value;
    return value && tr.docChanged ? mapSpans(value, tr.changes) : value;
  },
});

/**
 * The ranges whose Markdown is shown: the selection while the editor has focus, nothing when it
 * doesn't, and while a mouse button is held down, what was shown when it went down.
 */
export function revealRanges(state: EditorState): readonly Span[] {
  return state.field(pressField) ?? (state.field(focusField) ? state.selection.ranges : []);
}

/** Whether the reveal is held, or let go, in this update. */
export function pressChanged(state: EditorState, startState: EditorState): boolean {
  return state.field(pressField) !== startState.field(pressField);
}

/** Presses this far apart can't be one double or triple click. */
const CLICK_SEQUENCE_MS = 2000;

const pressTracker = ViewPlugin.fromClass(
  class {
    /** What was shown before the first press of the last click, and when that press was. */
    private beforeClick: readonly Span[] = [];
    private clickTime = Number.NEGATIVE_INFINITY;
    private readonly win: Window;

    constructor(private readonly view: EditorView) {
      this.win = view.dom.ownerDocument.defaultView ?? window;
      // On the window, which hears a mouseup after CodeMirror's listener on the document has set
      // the selection where the button came up, so that's done before the text moves.
      this.win.addEventListener('mouseup', this.release);
      this.win.addEventListener('dragend', this.release);
      this.win.addEventListener('blur', this.release);
      this.win.addEventListener('mousemove', this.move);
      this.win.addEventListener('keydown', this.key, true);
    }

    update(update: ViewUpdate) {
      if (update.docChanged) this.beforeClick = mapSpans(this.beforeClick, update.changes);
    }

    press(event: MouseEvent) {
      if (event.button !== 0) return;
      const { state } = this.view;
      const sameClick = event.detail > 1 && event.timeStamp - this.clickTime < CLICK_SEQUENCE_MS;
      if (!sameClick) {
        this.beforeClick = revealRanges(state);
        this.clickTime = event.timeStamp;
      }
      this.view.dispatch({ effects: setPress.of(this.beforeClick) });
    }

    private readonly release = () => {
      if (this.view.state.field(pressField)) this.view.dispatch({ effects: setPress.of(null) });
    };

    // A mouseup that didn't reach the page, such as one outside the window.
    private readonly move = (event: MouseEvent) => {
      if (event.buttons === 0) this.release();
    };

    private readonly key = (event: KeyboardEvent) => {
      if (!['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) this.release();
    };

    destroy() {
      this.win.removeEventListener('mouseup', this.release);
      this.win.removeEventListener('dragend', this.release);
      this.win.removeEventListener('blur', this.release);
      this.win.removeEventListener('mousemove', this.move);
      this.win.removeEventListener('keydown', this.key, true);
    }
  },
  {
    // An observer runs before CodeMirror's own mousedown handler, which works out the position
    // from the text as this leaves it.
    eventObservers: {
      mousedown(event) {
        this.press(event);
      },
    },
  },
);

export const holdRevealOnPress = [pressField, pressTracker];

import { EditorSelection, EditorState, type StateCommand } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { toggleBold, toggleItalic } from '../../src/webview/commands';

/** Run a command on `doc` with the selection from `from` to `to`; return the new text and selection. */
function run(command: StateCommand, doc: string, from: number, to = from) {
  let state = EditorState.create({ doc, selection: EditorSelection.single(from, to) });
  command({ state, dispatch: (tr) => (state = tr.state) });
  const { main } = state.selection;
  return { text: state.doc.toString(), selected: state.sliceDoc(main.from, main.to) };
}

describe('toggleBold', () => {
  it('wraps the selection', () => {
    expect(run(toggleBold, 'a word b', 2, 6)).toEqual({ text: 'a **word** b', selected: 'word' });
  });

  it('unwraps bold text', () => {
    expect(run(toggleBold, 'a **word** b', 4, 8)).toEqual({ text: 'a word b', selected: 'word' });
  });

  it('inserts markers at an empty cursor', () => {
    expect(run(toggleBold, 'ab', 1).text).toBe('a****b');
  });
});

describe('toggleItalic', () => {
  it('wraps and unwraps', () => {
    expect(run(toggleItalic, 'a word b', 2, 6).text).toBe('a *word* b');
    expect(run(toggleItalic, 'a *word* b', 3, 7).text).toBe('a word b');
  });

  it('wraps bold text instead of removing a star from it', () => {
    expect(run(toggleItalic, '**word**', 2, 6).text).toBe('***word***');
  });

  it('removes italic from bold italic text', () => {
    expect(run(toggleItalic, '***word***', 3, 7).text).toBe('**word**');
  });
});

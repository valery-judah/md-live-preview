import { EditorSelection, type EditorState, type StateCommand } from '@codemirror/state';

/** Count how many `ch` characters are next to `pos`, going left (dir -1) or right (dir 1). */
function runLength(state: EditorState, pos: number, dir: -1 | 1, ch: string): number {
  let n = 0;
  while (true) {
    const p = dir < 0 ? pos - n - 1 : pos + n;
    if (p < 0 || p >= state.doc.length || state.sliceDoc(p, p + 1) !== ch) return n;
    n++;
  }
}

/**
 * Wrap each selection in `marker` (`**` for bold, `*` for italic), or remove
 * the marker when the selection is already wrapped in it.
 */
function toggleWrap(marker: string): StateCommand {
  const ch = marker.charAt(0);
  const len = marker.length;
  // `*` italic must not match the `**` of bold text, and the other way round.
  const isWrapped = (before: number, after: number) =>
    len === 2
      ? before >= 2 && after >= 2
      : (before === 1 || before === 3) && (after === 1 || after === 3);

  return ({ state, dispatch }) => {
    const tr = state.changeByRange((range) => {
      const before = runLength(state, range.from, -1, ch);
      const after = runLength(state, range.to, 1, ch);
      if (isWrapped(before, after)) {
        return {
          changes: [
            { from: range.from - len, to: range.from },
            { from: range.to, to: range.to + len },
          ],
          range: EditorSelection.range(range.from - len, range.to - len),
        };
      }
      return {
        changes: [
          { from: range.from, insert: marker },
          { from: range.to, insert: marker },
        ],
        range: EditorSelection.range(range.from + len, range.to + len),
      };
    });
    dispatch(state.update(tr, { scrollIntoView: true, userEvent: 'input' }));
    return true;
  };
}

export const toggleBold = toggleWrap('**');
export const toggleItalic = toggleWrap('*');

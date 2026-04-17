// The table columns whose cells show all their text: the button in a column's header turns this on
// for a column whose long cells show only their first lines (table-fit.ts).
//
// The columns are kept by the place where their table starts, which follows edits to the text, so
// they stay as they are while the table's cells are edited, and while the whole table shows as
// Markdown. They're kept until the note is closed.

import { type EditorState, MapMode, StateEffect, StateField } from '@codemirror/state';

interface FullColumns {
  /** Where the table starts. */
  table: number;
  /** The columns, by index, in order. */
  cols: readonly number[];
}

/** Turn a column's full text on or off, in the table that starts at `table`. */
export const toggleFullColumn = StateEffect.define<{ table: number; col: number }>();

const noColumns: readonly number[] = [];

export const fullColumnsField = StateField.define<readonly FullColumns[]>({
  create: () => [],
  update(value, tr) {
    let next = value;
    if (tr.docChanged && next.length > 0) {
      next = next.flatMap((entry) => {
        // A table whose start was deleted is gone.
        const table = tr.changes.mapPos(entry.table, 1, MapMode.TrackDel);
        return table === null ? [] : [{ ...entry, table }];
      });
    }
    for (const effect of tr.effects) {
      if (!effect.is(toggleFullColumn)) continue;
      const { table, col } = effect.value;
      const cols = next.find((entry) => entry.table === table)?.cols ?? noColumns;
      const toggled = cols.includes(col)
        ? cols.filter((c) => c !== col)
        : [...cols, col].sort((a, b) => a - b);
      next = [
        ...next.filter((entry) => entry.table !== table),
        ...(toggled.length > 0 ? [{ table, cols: toggled }] : []),
      ];
    }
    return next;
  },
});

/** The columns that show all their text in the table that starts at `table`. */
export function fullColumns(state: EditorState, table: number): readonly number[] {
  return state.field(fullColumnsField).find((entry) => entry.table === table)?.cols ?? noColumns;
}

export function sameColumns(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((col, i) => col === b[i]);
}

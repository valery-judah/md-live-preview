// Column widths for a rendered table that is wider than the text (table-fit.ts measures the table
// and applies them). The browser shares out a table's width in proportion to each column's longest
// cell, so one long cell takes most of the width and squeezes every other column down to a word or
// two per line. Here the widths come from each column's usual cells instead:
//
// - A table that fits keeps the browser's widths, with each cell on one line.
// - A body cell much wider than the rest of its column is a long cell. It doesn't count toward its
//   column's width, and it shows only its first lines (table-fit.ts).
// - The width is shared out evenly: each column gets what its cells need, up to the same limit for
//   all columns, and never less than its longest word. Width left over goes to the columns with
//   long cells.
// - A column whose middle cell would still take more than LONG_CELL_LINES lines is a long column,
//   for when many of its cells are long: the median of the column is then long too, so none of
//   them stands out as a long cell. Each of its cells shows only its first lines, and the column
//   gives way to the other columns down to an even share of the width.

/**
 * A body cell is long when it's this many times as wide as the median cell of its column, and wider
 * than an even share of the table's width.
 */
export const LONG_CELL_RATIO = 3;

/**
 * The lines a long cell shows, at least; a row whose other cells are taller shows more. A column is
 * long when its middle body cell would take more lines than this.
 */
export const LONG_CELL_LINES = 3;

export interface TableWidths {
  /**
   * Each cell's width with its text on one line, padding and border included, by row and then
   * column; row 0 is the header. `null` for a cell whose width isn't known, such as the cell being
   * edited.
   */
  cells: (number | null)[][];
  /** Each column's narrowest width: its longest word or image. */
  min: number[];
  /** The width the table can take. */
  available: number;
}

export interface LongCell {
  row: number;
  col: number;
  /** The cell's width with its text on one line. */
  width: number;
}

export interface TableFit {
  /** Each column's width, or null when the table fits with each cell on one line. */
  columns: number[] | null;
  /**
   * The cells that show only their first lines: the long cells, and the cells of long columns,
   * when they don't fit their column's width on one line.
   */
  long: LongCell[];
  /** The long columns. */
  longColumns: number[];
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

/**
 * Widths that add up to `total`, one for each column between its `low` and `high`: every column
 * gets the same width, raised to its `low` and lowered to its `high`. When the highs fit, each
 * column gets its high; when the lows don't, its low.
 */
export function shareWidth(low: number[], high: number[], total: number): number[] {
  const at = (level: number) => low.map((l, i) => Math.max(l, Math.min(high[i] ?? l, level)));
  if (sum(high) <= total) return [...high];
  if (sum(low) >= total) return [...low];
  let below = 0;
  let above = Math.max(...high);
  for (let i = 0; i < 40; i++) {
    const level = (below + above) / 2;
    if (sum(at(level)) > total) above = level;
    else below = level;
  }
  return at(below);
}

/** The column widths and long cells of a table, from its cells' widths. */
export function fitColumns({ cells, min, available }: TableWidths): TableFit {
  const count = min.length;
  // Whole pixels, rounded up so that text that fits on one line still does, and the widths never
  // add up to more than the table can take.
  const rounded = cells.map((row) => row.map((width) => (width == null ? null : Math.ceil(width))));
  const column = (c: number) =>
    rounded.map((row) => row[c]).filter((width): width is number => width != null);
  const lows = min.map(Math.ceil);
  const natural = lows.map((low, c) => Math.max(low, ...column(c)));
  if (count === 0 || sum(natural) <= available) return { columns: null, long: [], longColumns: [] };

  const share = available / count;
  const longCells: LongCell[] = [];
  const typical = lows.map((low, c) => {
    const limit = LONG_CELL_RATIO * median(column(c));
    let widest = low;
    rounded.forEach((row, r) => {
      const width = row[c];
      if (width == null) return;
      if (r > 0 && width > limit && width > share) longCells.push({ row: r, col: c, width });
      else widest = Math.max(widest, width);
    });
    return widest;
  });

  /** Each column gets what it asks for, if they all fit, and then a share of what's left. */
  const allocate = (wanted: number[]) =>
    (sum(wanted) <= available
      ? shareWidth(wanted, natural, available)
      : shareWidth(lows, wanted, available)
    ).map((width) => Math.floor(width + 1e-6)); // The search stops a hair below the width.

  let columns = allocate(typical);
  // Lines are counted roughly, as the width of a cell's text on one line over its column's width.
  const longColumns =
    count < 2
      ? []
      : lows.flatMap((_, c) => {
          const body = rounded.slice(1).flatMap((row) => (row[c] == null ? [] : [row[c]]));
          const width = columns[c] ?? 0;
          return body.length > 0 && median(body) > LONG_CELL_LINES * width ? [c] : [];
        });
  if (longColumns.length > 0) {
    // A long column asks for no more than an even share; what's left over still goes to it.
    columns = allocate(
      typical.map((width, c) =>
        longColumns.includes(c)
          ? Math.max(lows[c] ?? 0, Math.min(width, Math.floor(share)))
          : width,
      ),
    );
  }

  const long = longCells.filter((cell) => !longColumns.includes(cell.col));
  for (const c of longColumns) {
    rounded.forEach((row, r) => {
      const width = row[c];
      if (r > 0 && width != null) long.push({ row: r, col: c, width });
    });
  }
  long.sort((a, b) => a.row - b.row || a.col - b.col);
  return {
    columns,
    long: long.filter((cell) => cell.width > (columns[cell.col] ?? 0)),
    longColumns,
  };
}

import { describe, expect, it } from 'vitest';
import { fitColumns, shareWidth } from '../../src/webview/table-layout';

describe('shareWidth', () => {
  it('gives each column its high when the highs fit', () => {
    expect(shareWidth([10, 10], [50, 80], 200)).toEqual([50, 80]);
  });

  it('gives each column its low when the lows do not fit', () => {
    expect(shareWidth([60, 70], [100, 100], 100)).toEqual([60, 70]);
  });

  it('gives the same width to the columns that need more', () => {
    const widths = shareWidth([10, 10, 10], [50, 400, 400], 450);
    expect(widths.map(Math.round)).toEqual([50, 200, 200]);
  });

  it('keeps each column at its low', () => {
    const widths = shareWidth([10, 150, 10], [400, 400, 400], 400);
    expect(widths.map(Math.round)).toEqual([125, 150, 125]);
  });
});

/** A table's cells' widths, the header first. */
const notes = [
  [60, 70, 80, 50, 60],
  [210, 130, 100, 70, 190],
  [190, 90, 60, 70, 180],
  [150, 120, 110, 70, 2400],
  [200, 130, 80, 70, 140],
];

describe('fitColumns', () => {
  it('keeps the browser widths for a table that fits', () => {
    expect(fitColumns({ cells: [[50, 60]], min: [40, 40], available: 200 })).toEqual({
      columns: null,
      long: [],
      longColumns: [],
    });
  });

  it('keeps a long cell from taking the width of the other columns', () => {
    const fit = fitColumns({ cells: notes, min: [100, 80, 80, 50, 90], available: 720 });
    // Each column gets its widest cell but the long one, so its cells stay on one line, and the
    // column with the long cell gets the rest.
    expect(fit.columns).toEqual([210, 130, 110, 70, 200]);
    expect(fit.long).toEqual([{ row: 3, col: 4, width: 2400 }]);
  });

  it('gives width left over to the column with a long cell', () => {
    const fit = fitColumns({ cells: notes, min: [100, 80, 80, 50, 90], available: 900 });
    expect(fit.columns).toEqual([210, 130, 110, 70, 380]);
    expect(fit.long).toEqual([{ row: 3, col: 4, width: 2400 }]);
  });

  it('shares the width evenly when the usual cells do not fit', () => {
    const fit = fitColumns({ cells: notes, min: [100, 80, 80, 50, 90], available: 500 });
    const columns = fit.columns ?? [];
    expect(columns.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(500);
    // The narrow columns keep their width; the wide ones get the same.
    expect(columns[3]).toBe(70);
    expect(columns[0]).toBe(columns[1]);
    expect(columns[0]).toBe(columns[4]);
  });

  it('keeps each column at least as wide as its longest word', () => {
    const fit = fitColumns({ cells: notes, min: [100, 80, 80, 50, 90], available: 300 });
    expect(fit.columns).toEqual([100, 80, 80, 50, 90]);
  });

  it('does not cut a column whose cells take a few lines', () => {
    const cells = [
      [60, 80],
      [90, 900],
      [80, 1000],
      [70, 950],
    ];
    const fit = fitColumns({ cells, min: [60, 90], available: 500 });
    expect(fit.long).toEqual([]);
    expect(fit.longColumns).toEqual([]);
    expect(fit.columns).toEqual([90, 410]);
  });

  it('cuts every cell of a column whose middle cell takes more than three lines', () => {
    const cells = [
      [60, 60, 80],
      [90, 200, 2400],
      [80, 260, 2000],
      [70, 150, 150],
    ];
    const fit = fitColumns({ cells, min: [60, 100, 100], available: 500 });
    expect(fit.longColumns).toEqual([2]);
    // Its cells that don't fit on one line show their first lines; the short one is left alone.
    expect(fit.long).toEqual([
      { row: 1, col: 2, width: 2400 },
      { row: 2, col: 2, width: 2000 },
    ]);
  });

  it('makes a long column give way to the other columns, down to an even share', () => {
    const cells = [
      [60, 60, 80],
      [90, 200, 2400],
      [80, 260, 2000],
      [70, 150, 2200],
    ];
    const fit = fitColumns({ cells, min: [60, 100, 100], available: 500 });
    expect(fit.longColumns).toEqual([2]);
    // Without the rule, the second and third columns would get 205 each.
    expect(fit.columns).toEqual([90, 244, 166]);
  });

  it('gives a long column what the other columns leave', () => {
    const cells = [
      [60, 60, 80],
      [90, 120, 2400],
      [80, 100, 2000],
      [70, 110, 2200],
    ];
    const fit = fitColumns({ cells, min: [60, 100, 100], available: 600 });
    expect(fit.longColumns).toEqual([2]);
    expect(fit.columns).toEqual([90, 120, 390]);
  });

  it('does not count the only column as long', () => {
    const fit = fitColumns({ cells: [[80], [2000], [2400]], min: [100], available: 500 });
    expect(fit.longColumns).toEqual([]);
  });

  it('does not count a header as a long cell', () => {
    const cells = [
      [60, 900],
      [90, 50],
      [80, 60],
      [70, 50],
    ];
    expect(fitColumns({ cells, min: [60, 90], available: 500 }).long).toEqual([]);
  });

  it('cuts a cell in a table of one row as a long column', () => {
    const fit = fitColumns({
      cells: [
        [60, 80],
        [90, 2000],
      ],
      min: [60, 90],
      available: 500,
    });
    expect(fit.longColumns).toEqual([1]);
    expect(fit.long).toEqual([{ row: 1, col: 1, width: 2000 }]);
    expect(fit.columns).toEqual([90, 410]);
  });

  it('leaves out cells whose width is not known', () => {
    const cells = notes.map((row, r) => row.map((width, c) => (r === 3 && c === 4 ? null : width)));
    const fit = fitColumns({ cells, min: [100, 80, 80, 50, 90], available: 700 });
    expect(fit.long).toEqual([]);
    // The widest column gets what's left.
    expect(fit.columns).toEqual([200, 130, 110, 70, 190]);
  });

  it('rounds widths up so that text on one line stays on one line', () => {
    const fit = fitColumns({
      cells: [
        [60.4, 80],
        [90.2, 900],
      ],
      min: [40.5, 50],
      available: 500,
    });
    expect(fit.columns?.[0]).toBe(91);
  });
});

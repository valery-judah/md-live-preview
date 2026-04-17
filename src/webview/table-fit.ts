// Column widths and long cells of the rendered tables (tables.ts), from table-layout.ts.
//
// After a table is drawn, a measure reads each cell's width with its text on one line, and the
// width the table can take. When the table is wider than that, its columns get widths of their own
// (a <colgroup>), and each long cell shows only its first lines, ending in "…". Pointing at a long
// cell shows all of it in a box over the cell; clicking the cell or the box edits the cell. A button
// in the header of a column with long cells shows all their text (table-columns.ts), at the
// column's width; the other columns keep theirs.
//
// The widths are kept with the table's text. A table drawn again with the same text, such as after
// a click on another cell, gets them back at once, so it doesn't change shape. While a cell is being
// edited, the widths stay as they were; they're worked out again once the cursor leaves the table,
// or when the text width changes.

import type { Extension } from '@codemirror/state';
import { type EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';
import { iconButton, setPressed } from './controls';
import { clickLink } from './links';
import { sameColumns } from './table-columns';
import { fitColumns, LONG_CELL_LINES, type TableFit } from './table-layout';

/** The widths of a table, kept for when it's drawn again. */
export interface FitCache {
  /** The table's text when it was measured. */
  key: string;
  /** Each cell's Markdown when it was measured: a long cell stays long while its text is the same. */
  rows: string[][];
  /** The width the table could take. */
  available: number;
  fit: TableFit;
  /** The lines each long cell shows, by `row,col`. */
  lines: Map<string, number>;
  /** The columns that showed all their text when the table was measured. */
  full: readonly number[];
  /** The columns with a long cell whose text doesn't all show. */
  cut: Set<number>;
  /** The cell being edited was left out of the measure, or an image loaded since. */
  partial: boolean;
  /** The images that were loaded when the table was measured. */
  images: Set<string>;
}

/** What the measure needs to know about the table drawn in a widget's element. */
export interface FitTarget {
  /** Kept across the widgets that draw the same table. */
  box: { fit: FitCache | null };
  rows: string[][];
  key: string;
  /** The columns whose cells show all their text. */
  full: readonly number[];
  /** The cell being edited. */
  active: { row: number; col: number } | null;
  /** Edit a cell, from a click on the box that shows a long cell. */
  edit: (cell: HTMLElement) => void;
  /** Show all the text of a column's cells, or only their first lines. */
  toggle: (col: number) => void;
}

const targets = new WeakMap<HTMLElement, FitTarget>();

/** One measure request for each table element, so that requests for the same table merge. */
const requestKeys = new WeakMap<HTMLElement, object>();

const LONG_CELL = 'cm-lp-long-cell';
const LONG_TEXT = 'cm-lp-long-text';
const COLUMN_TOGGLE = 'cm-lp-column-toggle';

/**
 * Called each time a table is drawn in `wrap`, or its cells are updated in place (`rebuilt` false):
 * puts back the widths kept for its text, and asks for a measure to check them.
 */
export function fitTable(view: EditorView, wrap: HTMLElement, target: FitTarget, rebuilt = true) {
  targets.set(wrap, target);
  const table = wrap.querySelector('table');
  const cache = target.box.fit;
  if (rebuilt && table && cache && usable(cache, target)) {
    apply(table, cache, target);
    addToggles(table, cache, target);
  }
  requestFit(view, wrap);
}

/** Work out the widths again, for a change that isn't in the table's text, such as the font. */
function refit(view: EditorView, wrap: HTMLElement) {
  const target = targets.get(wrap);
  if (target) target.box.fit = null;
  requestFit(view, wrap);
}

/** An image in the table loaded, or failed to: its cell's width may have changed. */
function imageLoaded(view: EditorView, wrap: HTMLElement, img: HTMLImageElement) {
  const cache = targets.get(wrap)?.box.fit;
  // Drawing the table again loads its images again.
  if (!cache || cache.images.has(img.src)) return;
  // While a cell is being edited, the widths stay; they're worked out once the cursor leaves.
  cache.partial = true;
  requestFit(view, wrap);
}

/** Whether the widths kept in `cache` are right for the table drawn now. */
function usable(cache: FitCache, target: FitTarget): boolean {
  if (cache.fit.columns && cache.fit.columns.length !== (target.rows[0]?.length ?? 0)) return false;
  // Showing all of a column's text changes how many lines the long cells in its rows have room for.
  if (!sameColumns(cache.full, target.full)) return false;
  // While a cell is being edited, the table keeps its widths as its text changes.
  return target.active !== null || (cache.key === target.key && !cache.partial);
}

function requestFit(view: EditorView, wrap: HTMLElement) {
  let key = requestKeys.get(wrap);
  if (!key) {
    key = {};
    requestKeys.set(wrap, key);
  }
  view.requestMeasure({
    key,
    read: () => (wrap.isConnected ? wrap.clientWidth : -1),
    write: (width, view) => {
      const target = targets.get(wrap);
      const table = wrap.querySelector('table');
      if (width < 0 || !target || !table) return;
      const cache = target.box.fit;
      if (cache && usable(cache, target) && Math.abs(cache.available - width) < 1) return;
      measureAndApply(wrap, table, target);
      view.requestMeasure();
    },
  });
}

function cellAt(table: HTMLTableElement, row: number, col: number): HTMLElement | null {
  return table.rows[row]?.cells[col] ?? null;
}

/** Take off the widths, the long cells' clamps, and the buttons in the header. */
function clear(table: HTMLTableElement) {
  table.querySelector(':scope > colgroup')?.remove();
  for (const el of table.querySelectorAll(`.${COLUMN_TOGGLE}`)) el.remove();
  for (const el of table.querySelectorAll<HTMLElement>(`.${LONG_CELL}`)) {
    el.classList.remove(LONG_CELL);
    const text = el.querySelector(`:scope > .${LONG_TEXT}`);
    if (text) text.replaceWith(...text.childNodes);
  }
}

/** Set the columns' widths and clamp the long cells. */
function apply(table: HTMLTableElement, cache: FitCache, target: FitTarget) {
  clear(table);
  const { columns, long } = cache.fit;
  if (!columns) return;
  const group = document.createElement('colgroup');
  for (const width of columns) {
    const col = document.createElement('col');
    col.style.width = `${width}px`;
    group.append(col);
  }
  table.prepend(group);
  for (const { row, col } of long) {
    if (cache.full.includes(col)) continue;
    if (target.active?.row === row && target.active.col === col) continue;
    // A cell whose text changed since the measure isn't known to be long.
    if (target.rows[row]?.[col] !== cache.rows[row]?.[col]) continue;
    const el = cellAt(table, row, col);
    if (!el) continue;
    const text = document.createElement('div');
    text.className = LONG_TEXT;
    text.append(...el.childNodes);
    const lines = cache.lines.get(`${row},${col}`);
    if (lines) text.style.webkitLineClamp = String(lines);
    el.append(text);
    el.classList.add(LONG_CELL);
  }
}

/**
 * Put a button in the header of each column with long cells, to show all their text. A column
 * that shows its first lines gets one only when some text is hidden.
 */
function addToggles(table: HTMLTableElement, cache: FitCache, target: FitTarget) {
  const head = table.rows[0];
  if (!head || !cache.fit.columns) return;
  const columns = new Set(cache.fit.long.map((cell) => cell.col));
  for (const col of columns) {
    const full = cache.full.includes(col);
    if (!full && !cache.cut.has(col)) continue;
    if (target.active?.row === 0 && target.active.col === col) continue;
    const th = head.cells[col];
    if (!th) continue;
    const button = iconButton('unfold', 'Show All Text in Column', () => target.toggle(col));
    button.classList.add(COLUMN_TOGGLE);
    button.tabIndex = -1;
    setPressed(button, full);
    // Not a click on the header cell, which would edit it. The editor keeps the keyboard focus.
    button.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    // It floats at the right, so the header's text goes around it.
    th.prepend(button);
  }
}

const px = (value: string) => Number.parseFloat(value) || 0;

/**
 * Measure the table with each cell's text on one line, work out the widths, and apply them. The
 * table changes shape and back within this call, before the page is drawn again.
 */
function measureAndApply(wrap: HTMLElement, table: HTMLTableElement, target: FitTarget) {
  clear(table);
  const rows = Array.from(table.rows);
  const head = Array.from(rows[0]?.cells ?? []);
  const columnWidths = () => head.map((el) => el.getBoundingClientRect().width);
  const editing = target.active ? cellAt(table, target.active.row, target.active.col) : null;
  // What a cell adds to its text: its padding, and half of each border between cells.
  const extra = head.map((el) => {
    const style = getComputedStyle(el);
    return (
      px(style.paddingLeft) +
      px(style.paddingRight) +
      (px(style.borderLeftWidth) + px(style.borderRightWidth)) / 2
    );
  });

  const range = document.createRange();
  table.style.width = 'max-content';
  const cells = rows.map((tr) =>
    Array.from(tr.cells, (el, c) => {
      if (el === editing) return null;
      range.selectNodeContents(el);
      return range.getBoundingClientRect().width + (extra[c] ?? 0);
    }),
  );
  // The table's own border, outside the cells.
  const frame = table.getBoundingClientRect().width - columnWidths().reduce((a, b) => a + b, 0);
  table.style.width = 'min-content';
  const min = columnWidths();
  table.style.width = '';

  const available = wrap.clientWidth;
  const fit = fitColumns({ cells, min, available: available - Math.max(0, frame) });
  const images = new Set<string>();
  for (const img of table.querySelectorAll('img')) {
    if (img.complete && img.src) images.add(img.src);
  }
  const cache: FitCache = {
    key: target.key,
    rows: target.rows,
    available,
    fit,
    lines: new Map(),
    full: target.full,
    cut: new Set(),
    partial: editing !== null,
    images,
  };
  target.box.fit = cache;
  apply(table, cache, target);
  measureLines(table, cache);
  addToggles(table, cache, target);
}

/**
 * A long cell shows at least LONG_CELL_LINES lines, and as many as its row has room for when the
 * row's other cells are taller. Then note the columns where some of that text is still hidden.
 */
function measureLines(table: HTMLTableElement, cache: FitCache) {
  const texts = table.querySelectorAll<HTMLElement>(`.${LONG_TEXT}`);
  for (const text of texts) {
    const el = text.parentElement;
    if (!el) continue;
    const cell = getComputedStyle(el);
    const height = el.clientHeight - px(cell.paddingTop) - px(cell.paddingBottom);
    const lineHeight = px(getComputedStyle(text).lineHeight) || px(cell.fontSize) * 1.2;
    const lines = Math.max(LONG_CELL_LINES, Math.floor(height / lineHeight + 0.05));
    if (lines === LONG_CELL_LINES) continue;
    text.style.webkitLineClamp = String(lines);
    cache.lines.set(`${el.dataset.row},${el.dataset.col}`, lines);
  }
  for (const text of texts) {
    const col = Number(text.parentElement?.dataset.col);
    if (text.scrollHeight > text.clientHeight + 1) cache.cut.add(col);
  }
}

// ---------------------------------------------------------------------------
// The box that shows all of a long cell

/** How long the pointer rests on a long cell before all of it shows, as VS Code's hovers. */
const PEEK_DELAY = 300;

class CellPeek {
  private dom: HTMLElement | null = null;
  /** The long cell the pointer rests on, before the box shows. */
  private pending: HTMLElement | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(readonly view: EditorView) {}

  /** The pointer moved onto `el` in a table. */
  over(el: EventTarget | null, buttons: number) {
    const cell = el instanceof Element ? el.closest<HTMLElement>(`.${LONG_CELL}`) : null;
    if (cell === this.pending) return;
    this.cancel();
    // Not while a mouse button is down, such as when selecting text.
    if (!cell || buttons !== 0) return;
    this.pending = cell;
    this.timer = setTimeout(() => this.show(cell), PEEK_DELAY);
  }

  /** The pointer left `el` for `to`. */
  out(el: EventTarget | null, to: EventTarget | null) {
    const cell = el instanceof Element ? el.closest(`.${LONG_CELL}`) : null;
    if (cell && to instanceof Node && cell.contains(to)) return;
    this.cancel();
  }

  private cancel() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.pending = null;
  }

  private show(cell: HTMLElement) {
    this.cancel();
    const text = cell.querySelector<HTMLElement>(`:scope > .${LONG_TEXT}`);
    const wrap = cell.closest<HTMLElement>('.cm-lp-table');
    // Nothing is hidden when the cell's text fits its lines.
    if (!text || !wrap || !cell.isConnected || text.scrollHeight <= text.clientHeight + 1) return;
    this.hide();
    const { scrollDOM } = this.view;
    const peek = document.createElement('div');
    peek.className = 'cm-lp-cell-peek';
    peek.append(...Array.from(text.childNodes, (node) => node.cloneNode(true)));
    // The cell's text, as the cell shows it.
    const style = getComputedStyle(cell);
    Object.assign(peek.style, {
      fontFamily: style.fontFamily,
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      fontStyle: style.fontStyle,
      lineHeight: style.lineHeight,
      color: style.color,
      textAlign: style.textAlign,
    });
    // At least as big as the cell, so that it covers it, and wider when the text is long.
    const at = cell.getBoundingClientRect();
    const area = wrap.getBoundingClientRect();
    const scroller = scrollDOM.getBoundingClientRect();
    peek.style.minWidth = `${at.width}px`;
    peek.style.minHeight = `${at.height}px`;
    peek.style.maxWidth = `max(${at.width}px, min(36em, ${area.width}px))`;
    peek.style.maxHeight = `${Math.max(at.height, scroller.bottom - at.top - 8)}px`;
    peek.addEventListener('mouseleave', () => this.hide());
    peek.addEventListener('mousedown', (e) => this.click(e, cell));
    scrollDOM.append(peek);
    // Over the cell, kept within the table's area on the right.
    const width = peek.getBoundingClientRect().width;
    const left = Math.max(area.left, Math.min(at.left, area.right - width));
    peek.style.left = `${left - scroller.left + scrollDOM.scrollLeft - scrollDOM.clientLeft}px`;
    peek.style.top = `${at.top - scroller.top + scrollDOM.scrollTop - scrollDOM.clientTop}px`;
    this.dom = peek;
  }

  private click(e: MouseEvent, cell: HTMLElement) {
    if (e.button !== 0) return;
    if (clickLink(e, this.view)) {
      this.hide();
      return;
    }
    e.preventDefault();
    this.hide();
    targets.get(cell.closest<HTMLElement>('.cm-lp-table') as HTMLElement)?.edit(cell);
  }

  hide() {
    this.cancel();
    this.dom?.remove();
    this.dom = null;
  }
}

const peeks = new WeakMap<EditorView, CellPeek>();

/** The editor of each table element watched for changes of width. */
const resizeViews = new WeakMap<Element, EditorView>();
let resizeObserver: ResizeObserver | null = null;

/** Fit a table again when the text's width changes, from the window's size or the settings. */
function watchWidth(view: EditorView, wrap: HTMLElement) {
  resizeObserver ??= new ResizeObserver((entries) => {
    for (const { target, contentRect } of entries) {
      const view = resizeViews.get(target);
      const cache = targets.get(target as HTMLElement)?.box.fit;
      if (view && cache && Math.abs(cache.available - contentRect.width) >= 1) {
        requestFit(view, target as HTMLElement);
      }
    }
  });
  resizeViews.set(wrap, view);
  resizeObserver.observe(wrap);
}

/** Stop watching a table element that's no longer drawn. */
export function unwatchTable(wrap: HTMLElement) {
  resizeObserver?.unobserve(wrap);
}

/**
 * Watch a table element: fit it again when its width changes or an image in it loads, and show all
 * of a long cell when the pointer rests on it.
 */
export function watchTable(view: EditorView, wrap: HTMLElement) {
  watchWidth(view, wrap);
  wrap.addEventListener('mouseover', (e) => peeks.get(view)?.over(e.target, e.buttons));
  wrap.addEventListener('mouseout', (e) => peeks.get(view)?.out(e.target, e.relatedTarget));
  wrap.addEventListener('mousedown', () => peeks.get(view)?.hide());
  // The box doesn't follow a wide table scrolled sideways.
  wrap.addEventListener('scroll', () => peeks.get(view)?.hide());
  // Load events don't bubble, so they're caught on the way down.
  const onImage = (e: Event) => {
    const img = e.target;
    if (img instanceof HTMLImageElement && !img.closest('.cm-lp-cell-editor')) {
      imageLoaded(view, wrap, img);
    }
  };
  wrap.addEventListener('load', onImage, true);
  wrap.addEventListener('error', onImage, true);
}

/** The tables' elements in the editor. */
function tableElements(view: EditorView) {
  return view.contentDOM.querySelectorAll<HTMLElement>('.cm-lp-table');
}

const tableFitPlugin = ViewPlugin.fromClass(
  class {
    readonly peek: CellPeek;

    constructor(readonly view: EditorView) {
      this.peek = new CellPeek(view);
      peeks.set(view, this.peek);
    }

    update(u: ViewUpdate) {
      if (u.docChanged || u.selectionSet || u.focusChanged) this.peek.hide();
      // New settings can change the font, and so the cells' widths.
      if (u.transactions.some((tr) => tr.reconfigured)) {
        for (const wrap of tableElements(u.view)) refit(u.view, wrap);
      }
    }

    destroy() {
      this.peek.hide();
      peeks.delete(this.view);
    }
  },
);

export function tableFit(): Extension {
  return tableFitPlugin;
}

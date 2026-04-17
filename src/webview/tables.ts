// Tables: drawn as a block widget and edited one cell at a time, as in Obsidian.
//
// The cell with the cursor shows its Markdown in a small editor of its own (a CellEditor) inside
// the rendered table; the rest of the table stays rendered. The cell editor holds the cell's text
// from the document. Each change made in it goes on to the main editor as a change at the cell's
// place, and its selection is copied too, so the main editor's history and the sync with VS Code
// see ordinary edits. A change to the cell made elsewhere (undo, VS Code) is copied back.
//
// The main editor's selection decides which cell is edited: when it's in a cell and the editor has
// focus, that cell gets an editor and the keyboard focus. The whole table shows as Markdown after
// Escape in a cell (until the cursor leaves the table) and while a selection covers more than one
// cell.
//
// In Vim mode the cell editor has Vim mode too. Insert mode goes on from the main editor into the
// cell and back, and the cell's mode shows in the main editor's Vim status bar. Keys that move to
// another cell, and the keys whose command needs the whole document (search, undo, `:`), are
// handled before the cell's Vim sees them.

import { defaultKeymap } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { syntaxHighlighting, syntaxTree } from '@codemirror/language';
import { openSearchPanel } from '@codemirror/search';
import {
  Annotation,
  EditorSelection,
  EditorState,
  type Extension,
  Prec,
  type Range,
  StateEffect,
  StateField,
  Transaction,
} from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  drawSelection,
  EditorView,
  keymap,
  type ViewUpdate,
  WidgetType,
} from '@codemirror/view';
import type { SyntaxNode } from '@lezer/common';
import { getCM, Vim, vim } from '@replit/codemirror-vim';
import { Highlight, WikiLink } from '../markdown/markdown-extensions';
import { fillCell } from './cell-html';
import { focusField } from './focus';
import { clickLink, shownLinkMarks } from './links';
import { escapeTableCellInput, tableAlignment, tableRowCells } from './markdown-text';
import { fullColumns, fullColumnsField, sameColumns, toggleFullColumn } from './table-columns';
import {
  type FitCache,
  type FitTarget,
  fitTable,
  tableFit,
  unwatchTable,
  watchTable,
} from './table-fit';
import { markdownHighlight, obsidianClasses } from './theme';
import { imageOf } from './widgets';

/** Syntax nodes that can hold a table. */
export const blockContainers = new Set([
  'Document',
  'Blockquote',
  'BulletList',
  'OrderedList',
  'ListItem',
]);

// ---------------------------------------------------------------------------
// The table in the document

type Align = 'left' | 'center' | 'right' | null;

/** Positions in the document. */
interface Cell {
  from: number;
  to: number;
  spanFrom: number;
  spanTo: number;
}

interface Table {
  /** The whole lines the widget replaces. */
  from: number;
  to: number;
  /** The header row, then the body rows. Cells past the header's number of cells are left out. */
  rows: { from: number; cells: Cell[] }[];
  aligns: Align[];
}

function readTable(state: EditorState, node: SyntaxNode): Table {
  const { doc } = state;
  const rows: Table['rows'] = [];
  let aligns: Align[] = [];
  for (let c = node.firstChild; c; c = c.nextSibling) {
    const text = doc.sliceString(c.from, c.to);
    if (c.name === 'TableDelimiter') {
      aligns = tableRowCells(text).map((cell) =>
        tableAlignment(text.slice(cell.spanFrom, cell.spanTo)),
      );
    } else if (c.name === 'TableHeader' || c.name === 'TableRow') {
      const at = c.from;
      const cells = tableRowCells(text).map((cell) => ({
        from: at + cell.from,
        to: at + cell.to,
        spanFrom: at + cell.spanFrom,
        spanTo: at + cell.spanTo,
      }));
      rows.push({ from: c.from, cells });
    }
  }
  const columns = rows[0]?.cells.length ?? 0;
  for (const row of rows) row.cells = row.cells.slice(0, columns);
  return {
    from: doc.lineAt(node.from).from,
    to: doc.lineAt(node.to).to,
    rows,
    aligns: Array.from({ length: columns }, (_, i) => aligns[i] ?? null),
  };
}

/** The table on the line of `pos`. */
function tableAt(state: EditorState, pos: number): Table | null {
  const line = state.doc.lineAt(pos);
  const found: { node?: SyntaxNode } = {};
  syntaxTree(state).iterate({
    from: line.from,
    to: line.to,
    enter(ref) {
      if (found.node) return false;
      if (ref.name === 'Table') {
        found.node = ref.node;
        return false;
      }
      return blockContainers.has(ref.name);
    },
  });
  return found.node ? readTable(state, found.node) : null;
}

/** The cell of the row on `pos`'s line that holds `pos`, or the nearest one. */
function cellAt(state: EditorState, table: Table, pos: number) {
  const line = state.doc.lineAt(pos);
  const row = table.rows.findIndex((r) => r.from >= line.from && r.from <= line.to);
  const cells = table.rows[row]?.cells ?? [];
  let col = cells.findIndex((c) => pos <= c.spanTo);
  if (col < 0) col = cells.length - 1;
  const cell = cells[col];
  return cell ? { row, col, cell } : null;
}

/** Escape in a cell: the whole table shows as Markdown, to change its rows or columns. */
const showSource = StateEffect.define<number>();

/** A position in the table shown as Markdown by Escape, until the cursor leaves the table. */
const sourceTableField = StateField.define<number | null>({
  create: () => null,
  update(value, tr) {
    for (const e of tr.effects) if (e.is(showSource)) return e.value;
    if (value === null || (!tr.docChanged && !tr.selection)) return value;
    const pos = tr.changes.mapPos(value);
    const table = tableAt(tr.state, pos);
    const { main } = tr.state.selection;
    return table && main.from <= table.to && main.to >= table.from ? pos : null;
  },
});

/** The cell being edited. `from` and `to` are its text in the document. */
interface ActiveCell {
  row: number;
  col: number;
  from: number;
  to: number;
}

/** How a table shows: rendered, perhaps with one cell being edited, or as Markdown. */
function tableMode(state: EditorState, table: Table): ActiveCell | null | 'source' {
  if (!state.field(focusField)) return null;
  const { ranges, main } = state.selection;
  const touching = ranges.filter((r) =>
    r.empty ? r.from >= table.from && r.from <= table.to : r.from < table.to && r.to > table.from,
  );
  if (touching.length === 0) return null;
  const shown = state.field(sourceTableField);
  if (shown !== null && shown >= table.from && shown <= table.to) return 'source';
  if (touching.length > 1 || touching[0] !== main) return 'source';
  const at = cellAt(state, table, main.from);
  if (!at) return 'source';
  if (!main.empty && (main.from < at.cell.spanFrom || main.to > at.cell.spanTo)) return 'source';
  return { row: at.row, col: at.col, from: at.cell.from, to: at.cell.to };
}

// ---------------------------------------------------------------------------
// The widget

interface TableData {
  /** The Markdown of each cell. */
  rows: string[][];
  aligns: Align[];
  key: string;
  /** The columns whose cells show all their text (table-columns.ts). */
  full: readonly number[];
}

function tableData(state: EditorState, table: Table): TableData {
  const rows = table.rows.map((r) => r.cells.map((c) => state.doc.sliceString(c.from, c.to)));
  return {
    rows,
    aligns: table.aligns,
    key: JSON.stringify([table.aligns, rows]),
    full: fullColumns(state, table.from),
  };
}

function buildTable(data: TableData, view: EditorView): HTMLTableElement {
  const table = document.createElement('table');
  const head = table.createTHead();
  const body = document.createElement('tbody');
  data.rows.forEach((cells, r) => {
    const tr = (r === 0 ? head : body).insertRow();
    data.aligns.forEach((align, c) => {
      const el = document.createElement(r === 0 ? 'th' : 'td');
      el.dataset.row = String(r);
      el.dataset.col = String(c);
      if (align) el.style.textAlign = align;
      fillCell(el, cells[c] ?? '', view);
      tr.append(el);
    });
  });
  if (body.rows.length > 0) table.append(body);
  return table;
}

/** The cell editor in each table's element. */
const editorIn = new WeakMap<HTMLElement, CellEditor>();

/**
 * A table's element on screen, its height, and its column widths (table-fit.ts), shared by the
 * widgets that draw the same table.
 */
interface TableBox {
  dom: HTMLElement | null;
  height: number;
  fit: FitCache | null;
}

/** A GFM table, rendered. Clicking a cell edits that cell. */
class TableWidget extends WidgetType {
  constructor(
    readonly data: TableData,
    readonly active: ActiveCell | null,
    readonly box: TableBox = { dom: null, height: -1, fit: null },
  ) {
    super();
  }

  /**
   * The table's height as drawn now. A table is drawn again when its text or the cell being edited
   * changes, and CodeMirror uses this height until it measures the new drawing. Without it,
   * CodeMirror takes the table for one line until then, and keeps the wrong text in place on
   * screen: clicking a cell of a table whose top is above the screen scrolled the page.
   */
  override get estimatedHeight() {
    const { box } = this;
    if (box.dom?.isConnected) {
      const height = box.dom.getBoundingClientRect().height;
      if (height > 0) box.height = height;
    }
    return box.height;
  }

  override eq(other: TableWidget) {
    return (
      other.data.key === this.data.key &&
      sameColumns(other.data.full, this.data.full) &&
      other.active?.row === this.active?.row &&
      other.active?.col === this.active?.col
    );
  }

  toDOM(view: EditorView) {
    const wrap = document.createElement('div');
    wrap.className = 'cm-lp-table';
    wrap.addEventListener('mousedown', (e) => clickTable(view, wrap, e));
    watchTable(view, wrap);
    this.draw(wrap, view, null);
    return wrap;
  }

  override updateDOM(dom: HTMLElement, view: EditorView, from: TableWidget) {
    this.draw(dom, view, from);
    return true;
  }

  private draw(wrap: HTMLElement, view: EditorView, previous: TableWidget | null) {
    const { data, active, box } = this;
    box.dom = wrap;
    const target: FitTarget = {
      box,
      rows: data.rows,
      key: data.key,
      full: data.full,
      active,
      edit: (el) => editCellElement(view, wrap, el),
      toggle: (col) => toggleColumn(view, wrap, col),
    };
    const editor = editorIn.get(wrap);
    const sameShape =
      previous &&
      previous.data.rows.length === data.rows.length &&
      previous.data.aligns.length === data.aligns.length;
    if (editor && active && previous && sameShape) {
      if (editor.row === active.row && editor.col === active.col) {
        // Typing in the cell: keep its editor (and the keyboard focus), update the other cells.
        for (const el of wrap.querySelectorAll<HTMLElement>('th, td')) {
          const r = Number(el.dataset.row);
          const c = Number(el.dataset.col);
          if (r === active.row && c === active.col) continue;
          const text = data.rows[r]?.[c] ?? '';
          if (text !== (previous.data.rows[r]?.[c] ?? '')) fillCell(el, text, view);
          el.style.textAlign = data.aligns[c] ?? '';
        }
        fitTable(view, wrap, target, false);
        return;
      }
    }
    editor?.destroy();
    editorIn.delete(wrap);
    wrap.replaceChildren(buildTable(data, view));
    fitTable(view, wrap, target);
    if (!active) return;
    const el = wrap.querySelector<HTMLElement>(
      `[data-row="${active.row}"][data-col="${active.col}"]`,
    );
    if (!el) return;
    el.replaceChildren();
    el.classList.add('cm-lp-active-cell');
    editorIn.set(wrap, new CellEditor(view, active, el));
  }

  override destroy(dom: HTMLElement) {
    editorIn.get(dom)?.destroy();
    editorIn.delete(dom);
    unwatchTable(dom);
    if (this.box.dom === dom) this.box.dom = null;
  }

  override ignoreEvent() {
    return true;
  }
}

/** Show all the text of a column's cells, or only their first lines, in the table drawn in `wrap`. */
function toggleColumn(view: EditorView, wrap: HTMLElement, col: number) {
  const table = tableAt(view.state, view.posAtDOM(wrap));
  if (table) view.dispatch({ effects: toggleFullColumn.of({ table: table.from, col }) });
}

/** Where the last click on a cell was, so the cursor can go to that place in the cell's text. */
let pendingClick: { view: EditorView; x: number; y: number } | null = null;

function clickTable(view: EditorView, wrap: HTMLElement, e: MouseEvent) {
  if (e.button !== 0) return;
  const target = e.target as HTMLElement;
  // The cell being edited handles its own clicks.
  if (target.closest('.cm-lp-cell-editor')) return;
  // Below the client area is the scrollbar of a table wider than the text: let it scroll.
  if (target === wrap && e.offsetY >= wrap.clientHeight) return;
  // A link opens with a click. Clicking next to it edits the cell.
  if (clickLink(e, view)) return;
  e.preventDefault();
  editCellElement(view, wrap, target.closest<HTMLElement>('th, td'), {
    x: e.clientX,
    y: e.clientY,
  });
}

/** Edit the cell `el` of the table drawn in `wrap`, with the cursor at `at` or at the cell's end. */
function editCellElement(
  view: EditorView,
  wrap: HTMLElement,
  el: HTMLElement | null,
  at?: { x: number; y: number },
) {
  const table = tableAt(view.state, view.posAtDOM(wrap));
  const cells = table?.rows[Number(el?.dataset.row ?? 0)]?.cells ?? [];
  const cell = cells[Math.min(Number(el?.dataset.col ?? 0), cells.length - 1)];
  if (!cell) return;

  editCell(view, cell.to, at);
  // With the focus already in the editor, the cell editor takes it (see cellSync).
  const doc = view.dom.ownerDocument;
  if (!doc.hasFocus() || !view.contentDOM.contains(doc.activeElement)) view.focus();
}

/** Put the cursor in a cell at `pos`, then, once its editor is open, at the point `at`. */
function editCell(view: EditorView, pos: number, at?: { x: number; y: number }) {
  const click = at ? { view, ...at } : null;
  pendingClick = click;
  view.dispatch({ selection: { anchor: pos }, userEvent: 'select' });
  setTimeout(() => {
    if (click && pendingClick === click) pendingClick = null;
  });
}

/** The table's element on screen, if it's drawn. */
function tableElement(view: EditorView, table: Table): HTMLElement | null {
  for (const el of view.contentDOM.querySelectorAll<HTMLElement>('.cm-lp-table')) {
    if (view.posAtDOM(el) === table.from) return el;
  }
  return null;
}

/**
 * Up and Down from the line next to a table go into its nearest row, in the cell under the
 * cursor. CodeMirror's own cursor motion, which Vim's `j` and `k` use too, would skip the whole
 * table. Up and Down go in only from the line's last (or first) row of text when it wraps; with
 * `byLine`, from anywhere on the line, as Vim's `j` and `k` move by lines.
 */
function enterTable(view: EditorView, forward: boolean, byLine: boolean): boolean {
  const { state } = view;
  const range = state.selection.main;
  if (state.selection.ranges.length > 1 || !range.empty) return false;
  const n = state.doc.lineAt(range.head).number + (forward ? 1 : -1);
  if (n < 1 || n > state.doc.lines) return false;
  const line = state.doc.line(n);
  const table = tableAt(state, line.from);
  if (!table || (forward ? table.from !== line.from : table.to !== line.to)) return false;
  if (!byLine) {
    const moved = view.moveVertically(range, forward);
    if (forward ? moved.head < table.from : moved.head > table.to) return false;
  }

  const row = forward ? 0 : table.rows.length - 1;
  const cells = table.rows[row]?.cells ?? [];
  const x = view.coordsAtPos(range.head)?.left;
  const tr = tableElement(view, table)?.querySelectorAll('tr')[row];
  let col = 0;
  let at: { x: number; y: number } | undefined;
  if (x !== undefined && tr) {
    Array.from(tr.children).forEach((el, i) => {
      if (el.getBoundingClientRect().left <= x) col = i;
    });
    const rect = tr.children[col]?.getBoundingClientRect();
    if (rect) at = { x, y: rect.top + rect.height / 2 };
  }
  const cell = cells[Math.min(col, cells.length - 1)];
  if (!cell) return false;
  editCell(view, cell.from, at);
  return true;
}

// ---------------------------------------------------------------------------
// Vim mode

interface VimState {
  insertMode: boolean;
  visualMode: boolean;
  inputState: {
    prefixRepeat: string[];
    motionRepeat: string[];
    operator: string | null;
    keyBuffer: string[];
  };
}

/** What this file uses of the Vim plugin's editor object. */
interface VimEditor {
  state: {
    vim?: VimState;
    /** The status bar the Vim plugin writes the mode into. */
    statusbar?: HTMLElement | null;
    vimPlugin?: { updateStatus(): void };
  };
}

type VimCM = Parameters<typeof Vim.handleKey>[0];

function vimEditor(view: EditorView): VimEditor | null {
  return getCM(view) as unknown as VimEditor | null;
}

/** The editor's Vim state, or null when Vim mode is off. */
function vimState(view: EditorView): VimState | null {
  return vimEditor(view)?.state.vim ?? null;
}

/** In Normal mode with no count, operator or other keys pending: the next key is a command. */
function vimReady(v: VimState): boolean {
  const input = v.inputState;
  return (
    !v.insertMode &&
    !v.visualMode &&
    !input.operator &&
    input.keyBuffer.length === 0 &&
    input.prefixRepeat.length === 0 &&
    input.motionRepeat.length === 0
  );
}

/** Switch Vim's Insert mode on or off without moving the cursor. */
function setInsertMode(view: EditorView, on: boolean) {
  const v = vimState(view);
  const cm = getCM(view) as VimCM | null;
  if (!v || !cm || v.insertMode === on || v.visualMode) return;
  if (on) Vim.handleKey(cm, 'i', 'mapping');
  else Vim.exitInsertMode(cm as Parameters<typeof Vim.exitInsertMode>[0], true);
}

/** Whether Insert mode goes on to the next cell editor, or back to the main editor. */
const insertModeCarried = new WeakMap<EditorView, boolean>();

/**
 * Give Insert mode (or Normal mode) to the cell being edited, or to the main editor when no cell is.
 * Moving to another cell closes one cell editor and opens another, so this waits for both.
 */
function carryInsertMode(main: EditorView, insert: boolean) {
  insertModeCarried.set(main, insert);
  queueMicrotask(() => {
    const carried = insertModeCarried.get(main);
    if (carried === undefined) return;
    insertModeCarried.delete(main);
    const editor = cellEditors.get(main);
    if (editor) {
      setInsertMode(main, false);
      setInsertMode(editor.view, carried);
    } else {
      setInsertMode(main, carried);
    }
  });
}

/**
 * Whether a key moves the cursor a line down (true) or up (false), or neither (null): Down and Up,
 * and in Vim's Normal mode `j` and `k`.
 */
function verticalKey(e: KeyboardEvent, v: VimState | null): boolean | null {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return null;
  const normal = v !== null && vimReady(v);
  const arrows = v === null || v.insertMode || normal;
  if ((arrows && e.key === 'ArrowDown') || (normal && e.key === 'j')) return true;
  if ((arrows && e.key === 'ArrowUp') || (normal && e.key === 'k')) return false;
  return null;
}

/** Keys that go into a table from the line above or below it. They come before Vim's keys. */
const tableEntryKeys = Prec.highest(
  EditorView.domEventHandlers({
    keydown(e, view) {
      const v = vimState(view);
      const forward = verticalKey(e, v);
      if (forward === null) return false;
      if (!enterTable(view, forward, v !== null && !v.insertMode)) return false;
      e.preventDefault();
      return true;
    },
  }),
);

// ---------------------------------------------------------------------------
// The cell editor

/** A change copied from the main editor into a cell editor. */
const fromMain = Annotation.define<boolean>();
/** A change made in a cell editor, in the main editor. */
const fromCell = Annotation.define<boolean>();

/** Each main editor's cell editor, while a cell is being edited. */
const cellEditors = new WeakMap<EditorView, CellEditor>();

/** A pipe would end the cell and a line break the row: typed or pasted, they become `\|` and `<br>`. */
const cellInput = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged || tr.annotation(fromMain)) return tr;
  const inserts: { from: number; to: number; insert: string }[] = [];
  tr.changes.iterChanges((from, to, _fromB, _toB, inserted) => {
    inserts.push({ from, to, insert: inserted.toString() });
  });
  if (!inserts.some((c) => /[|\n]/.test(c.insert))) return tr;
  const { doc } = tr.startState;
  const changes = tr.startState.changes(
    inserts.map((c) => ({
      ...c,
      insert: escapeTableCellInput(c.insert, doc.sliceString(0, c.from)),
    })),
  );
  return {
    changes,
    selection: EditorSelection.cursor(changes.mapPos(tr.startState.selection.main.to, 1)),
    userEvent: tr.annotation(Transaction.userEvent) ?? 'input',
    scrollIntoView: tr.scrollIntoView,
  };
});

/** Shift+Enter: a line break in the cell, written as `<br>`. */
function insertBreak(view: EditorView): boolean {
  view.dispatch(view.state.replaceSelection('<br>'), { userEvent: 'input' });
  return true;
}

/** Vim keys whose commands need the whole document: search, undo, and `:` commands. */
const MAIN_EDITOR_KEYS = new Set(['/', '?', ':', 'n', 'N', '*', '#', 'u']);

/**
 * A cell editor's links, marked as links whose Markdown is shown, and its images, shown after their
 * Markdown, as on the line being edited in the main editor.
 */
function cellMarks(state: EditorState): DecorationSet {
  const marks = shownLinkMarks(state);
  syntaxTree(state).iterate({
    enter(ref) {
      if (ref.name !== 'Image' && ref.name !== 'WikiEmbed') return undefined;
      const widget = imageOf(ref.node, state.doc);
      if (widget) marks.push(Decoration.widget({ widget, side: 1 }).range(ref.to));
      return false;
    },
  });
  return Decoration.set(marks, true);
}

const cellDecorations = StateField.define<DecorationSet>({
  create: cellMarks,
  update: (marks, tr) =>
    tr.docChanged || syntaxTree(tr.state) !== syntaxTree(tr.startState)
      ? cellMarks(tr.state)
      : marks,
  provide: (field) => EditorView.decorations.from(field),
});

class CellEditor {
  readonly view: EditorView;
  readonly row: number;
  readonly col: number;
  /** Where this editor's text starts in the main document. */
  base: number;
  /** In Vim mode, the cell editor has Vim mode too. */
  private readonly vim: boolean;
  /** The main editor's state this editor was made from, while drawing it. */
  private readonly madeFor: EditorState;
  private destroyed = false;

  constructor(
    readonly main: EditorView,
    cell: ActiveCell,
    parent: HTMLElement,
  ) {
    const { state } = main;
    this.row = cell.row;
    this.col = cell.col;
    this.base = cell.from;
    this.madeFor = state;
    const mainVim = vimState(main);
    this.vim = mainVim !== null;
    const text = state.doc.sliceString(cell.from, cell.to);
    const offset = (pos: number) => Math.min(Math.max(pos - cell.from, 0), text.length);
    const { anchor, head } = state.selection.main;
    this.view = new EditorView({
      parent,
      state: EditorState.create({
        doc: text,
        selection: EditorSelection.single(offset(anchor), offset(head)),
        extensions: this.extensions(),
      }),
      dispatchTransactions: (trs, view) => {
        view.update(trs);
        for (const tr of trs) this.forward(tr);
      },
    });
    cellEditors.set(main, this);
    if (mainVim) {
      this.showVimStatus(true);
      carryInsertMode(main, mainVim.insertMode || insertModeCarried.get(main) === true);
    }
  }

  destroy() {
    this.destroyed = true;
    if (cellEditors.get(this.main) === this) cellEditors.delete(this.main);
    if (this.vim) {
      carryInsertMode(this.main, vimState(this.view)?.insertMode ?? false);
      this.showVimStatus(false);
    }
    this.view.destroy();
    if (this.vim) vimEditor(this.main)?.state.vimPlugin?.updateStatus();
  }

  /** Show this editor's Vim mode in the main editor's status bar, or stop showing it. */
  private showVimStatus(on: boolean) {
    const cell = vimEditor(this.view);
    if (!cell) return;
    cell.state.statusbar = on ? vimEditor(this.main)?.state.statusbar : null;
    if (on) cell.state.vimPlugin?.updateStatus();
  }

  /** Send a change or a selection made here on to the main editor. */
  private forward(tr: Transaction) {
    if (tr.annotation(fromMain) || (!tr.docChanged && !tr.selection)) return;
    const { base } = this;
    const changes: { from: number; to: number; insert: string }[] = [];
    tr.changes.iterChanges((from, to, _fromB, _toB, inserted) => {
      changes.push({ from: base + from, to: base + to, insert: inserted.toString() });
    });
    const { anchor, head } = tr.newSelection.main;
    const userEvent = tr.annotation(Transaction.userEvent);
    this.main.dispatch({
      changes,
      selection: EditorSelection.single(base + anchor, base + head),
      annotations: fromCell.of(true),
      ...(userEvent ? { userEvent } : {}),
    });
  }

  /** Follow a change of the main editor: the cell's place, its text, and the selection. */
  sync(u: ViewUpdate, cell: ActiveCell) {
    if (u.state === this.madeFor) return;
    const own = u.transactions.some((tr) => tr.annotation(fromCell));
    const length = this.view.state.doc.length;
    if (u.docChanged) {
      if (!own && u.changes.touchesRange(this.base, this.base + length)) {
        // The cell changed outside this editor, by undo for example: take its text again.
        this.base = cell.from;
        this.view.dispatch({
          changes: { from: 0, to: length, insert: u.state.doc.sliceString(cell.from, cell.to) },
          annotations: fromMain.of(true),
        });
      } else {
        this.base = u.changes.mapPos(this.base, -1);
      }
    }
    if (own) return;
    const max = this.view.state.doc.length;
    const offset = (pos: number) => Math.min(Math.max(pos - this.base, 0), max);
    const { anchor, head } = u.state.selection.main;
    const selection = EditorSelection.single(offset(anchor), offset(head));
    if (!selection.eq(this.view.state.selection)) {
      this.view.dispatch({ selection, annotations: fromMain.of(true) });
    }
  }

  focus() {
    this.view.focus();
    const { head } = this.view.state.selection.main;
    this.view.dispatch({ effects: EditorView.scrollIntoView(head, { y: 'nearest' }) });
  }

  /** Put the cursor where the cell was clicked. The cell's Markdown replaced its rendered text. */
  placeAt(x: number, y: number) {
    // After the measure, which knows the height of the new editor's lines. A measure can't
    // dispatch, so the cursor moves right after it.
    this.view.requestMeasure({
      read: (view) => view.posAtCoords({ x, y }),
      write: (pos, view) => {
        if (pos === null) return;
        queueMicrotask(() => {
          if (!this.destroyed) view.dispatch({ selection: { anchor: pos }, userEvent: 'select' });
        });
      },
    });
  }

  private extensions(): Extension {
    return [
      // Vim handles keys before key bindings do. These come first.
      this.vim
        ? Prec.highest([
            EditorView.domEventHandlers({ keydown: (e) => this.vimKey(e) }),
            vim({ status: false }),
          ])
        : [],
      Prec.highest(
        keymap.of([
          { key: 'Tab', run: () => this.next(), shift: () => this.previous() },
          { key: 'Enter', run: () => this.below() },
          { key: 'Shift-Enter', run: (view) => insertBreak(view) },
          { key: 'ArrowUp', run: () => this.vertical(false, false) },
          { key: 'ArrowDown', run: () => this.vertical(true, false) },
          { key: 'ArrowLeft', run: () => this.horizontal(false) },
          { key: 'ArrowRight', run: () => this.horizontal(true) },
          { key: 'Escape', run: () => !this.vim && this.showTableSource() },
          // Keys of the main editor that the cell editor doesn't have.
          { key: 'Mod-f', run: () => openSearchPanel(this.main) },
        ]),
      ),
      keymap.of(defaultKeymap),
      drawSelection(),
      EditorView.lineWrapping,
      markdown({ base: markdownLanguage, extensions: [WikiLink, Highlight] }),
      syntaxHighlighting(markdownHighlight),
      syntaxHighlighting(obsidianClasses),
      cellInput,
      // Links and images look as on the line being edited in the main editor, and Cmd/Ctrl+click
      // opens a link.
      cellDecorations,
      EditorView.domEventHandlers({ mousedown: (e) => clickLink(e, this.main) }),
      // The cell's height changes when an image in it loads; the table's height changes with it.
      EditorView.updateListener.of((u) => {
        if (u.geometryChanged) this.main.requestMeasure();
      }),
      EditorView.editorAttributes.of({ class: 'cm-lp-cell-editor' }),
      EditorView.contentAttributes.of({ 'aria-label': 'Table cell' }),
    ];
  }

  /**
   * In Vim mode, a key before Vim sees it. Tab, Enter, and `j` and `k` on the cell's line move to
   * another cell. Search, undo and `:` commands run in the main editor, on the whole document.
   * Escape in Normal mode shows the whole table as Markdown.
   */
  private vimKey(e: KeyboardEvent): boolean {
    const v = vimState(this.view);
    if (!v) return false;
    const ready = vimReady(v);
    const plain = !e.altKey && !e.ctrlKey && !e.metaKey;
    let handled = false;
    if (plain && e.key === 'Tab') {
      handled = e.shiftKey ? this.previous() : this.next();
    } else if (plain && e.key === 'Enter' && (ready || v.insertMode)) {
      // Shift+Enter breaks the line in Insert mode and does nothing in Normal mode.
      handled = !e.shiftKey ? this.below() : !v.insertMode || insertBreak(this.view);
    } else if (plain && !e.shiftKey && e.key === 'Escape' && ready) {
      handled = this.showTableSource();
    } else if (ready && e.ctrlKey && !e.altKey && !e.metaKey && e.key === 'r') {
      handled = this.inMain('<C-r>');
    } else if (ready && plain && MAIN_EDITOR_KEYS.has(e.key)) {
      handled = this.inMain(e.key);
    } else {
      const forward = verticalKey(e, v);
      if (forward !== null) handled = this.vertical(forward, !v.insertMode);
    }
    if (handled) e.preventDefault();
    return handled;
  }

  /** Run a Vim key in the main editor, whose cursor is at the same place. */
  private inMain(key: string): boolean {
    const cm = getCM(this.main) as VimCM | null;
    if (!cm) return false;
    Vim.handleKey(cm, key, 'user');
    return true;
  }

  // Moving to another cell destroys this editor, so it happens after the key is handled.
  private later(move: (table: Table) => void) {
    queueMicrotask(() => {
      if (this.destroyed) return;
      const table = tableAt(this.main.state, this.base);
      if (table) move(table);
    });
  }

  /** Escape: show the whole table as Markdown, with the cursor at the same place. */
  private showTableSource() {
    this.later((t) => {
      this.main.dispatch({ effects: showSource.of(t.from) });
      this.main.focus();
    });
    return true;
  }

  /** Tab: the next cell, with its text selected. After the last cell, a new row. */
  private next() {
    this.later((t) => {
      const cells = t.rows[this.row]?.cells.length ?? 0;
      if (this.col + 1 < cells) this.moveTo(t, this.row, this.col + 1, 'all');
      else if (this.row + 1 < t.rows.length) this.moveTo(t, this.row + 1, 0, 'all');
      else this.addRow(t, 0);
    });
    return true;
  }

  /** Shift+Tab: the previous cell, with its text selected. */
  private previous() {
    this.later((t) => {
      if (this.col > 0) this.moveTo(t, this.row, this.col - 1, 'all');
      else if (this.row > 0) this.moveTo(t, this.row - 1, Number.MAX_SAFE_INTEGER, 'all');
    });
    return true;
  }

  /** Enter: the cell below, with its text selected. Below the last row, a new row. */
  private below() {
    this.later((t) => {
      if (this.row + 1 < t.rows.length) this.moveTo(t, this.row + 1, this.col, 'all');
      else this.addRow(t, this.col);
    });
    return true;
  }

  /**
   * Up and Down on the first or last line of the cell's text go to the cell above or below. With
   * `byLine` (Vim's `j` and `k`), from anywhere in the cell: its text is one line.
   */
  private vertical(forward: boolean, byLine: boolean) {
    const { view } = this;
    const range = view.state.selection.main;
    const moved = view.moveVertically(range, forward);
    if (!byLine && view.coordsAtPos(range.head)?.top !== view.coordsAtPos(moved.head)?.top) {
      return false;
    }
    this.later((t) => {
      const row = this.row + (forward ? 1 : -1);
      if (row >= 0 && row < t.rows.length) this.moveTo(t, row, this.col, forward ? 'start' : 'end');
      else this.leave(t, forward);
    });
    return true;
  }

  /** Left at the start of the cell and Right at its end go to the cell before or after. */
  private horizontal(forward: boolean) {
    const range = this.view.state.selection.main;
    if (!range.empty || range.head !== (forward ? this.view.state.doc.length : 0)) return false;
    this.later((t) => {
      const cells = t.rows[this.row]?.cells.length ?? 0;
      if (forward && this.col + 1 < cells) this.moveTo(t, this.row, this.col + 1, 'start');
      else if (forward && this.row + 1 < t.rows.length) this.moveTo(t, this.row + 1, 0, 'start');
      else if (!forward && this.col > 0) this.moveTo(t, this.row, this.col - 1, 'end');
      else if (!forward && this.row > 0) {
        this.moveTo(t, this.row - 1, Number.MAX_SAFE_INTEGER, 'end');
      } else this.leave(t, forward);
    });
    return true;
  }

  private moveTo(t: Table, row: number, col: number, to: 'start' | 'end' | 'all') {
    const cells = t.rows[row]?.cells ?? [];
    const cell = cells[Math.min(col, cells.length - 1)];
    if (!cell) return;
    // Vim selects text in Visual mode only, so there the cursor goes to the start.
    const place = this.vim && to === 'all' ? 'start' : to;
    const anchor = place === 'end' ? cell.to : cell.from;
    const head = place === 'start' ? cell.from : cell.to;
    this.main.dispatch({ selection: { anchor, head }, userEvent: 'select' });
  }

  /** Add an empty row at the end of the table and move to its cell in column `col`. */
  private addRow(t: Table, col: number) {
    const last = t.rows[t.rows.length - 1];
    const columns = t.aligns.length;
    if (!last || columns === 0) return;
    const { doc } = this.main.state;
    const line = doc.lineAt(last.from);
    // The quote marks or indentation in front of the row, for a table in a quote or a list.
    const prefix = doc.sliceString(line.from, last.from);
    const rowStart = line.to + 1 + prefix.length;
    this.main.dispatch({
      changes: { from: line.to, insert: `\n${prefix}|${'  |'.repeat(columns)}` },
      selection: { anchor: rowStart + 2 + 3 * Math.min(col, columns - 1) },
      userEvent: 'input',
    });
  }

  /** Put the cursor on the line before or after the table, adding one at the document's edge. */
  private leave(t: Table, after: boolean) {
    const { doc } = this.main.state;
    const edge = doc.lineAt(after ? t.to : t.from);
    const next = edge.number + (after ? 1 : -1);
    if (next >= 1 && next <= doc.lines) {
      const line = doc.line(next);
      this.main.dispatch({
        selection: { anchor: after ? line.from : line.to },
        scrollIntoView: true,
        userEvent: 'select',
      });
    } else {
      const at = after ? edge.to : edge.from;
      this.main.dispatch({
        changes: { from: at, insert: '\n' },
        selection: { anchor: after ? at + 1 : at },
        scrollIntoView: true,
        userEvent: 'input',
      });
    }
    this.main.focus();
  }
}

/** Keeps the cell editor in step with the main editor, and the keyboard focus in the cell. */
const cellSync = EditorView.updateListener.of((u) => {
  const editor = cellEditors.get(u.view);
  const { active } = u.state.field(tableField);
  if (editor && active) editor.sync(u, active);
  if (!u.state.field(focusField)) return;

  const doc = u.view.dom.ownerDocument;
  const lost = !doc.activeElement || doc.activeElement === doc.body;
  if (editor) {
    if (!editor.view.hasFocus && (lost || u.view.hasFocus)) editor.focus();
    if (pendingClick?.view === u.view) {
      editor.placeAt(pendingClick.x, pendingClick.y);
      pendingClick = null;
    }
  } else if (lost) {
    // The cell that had the keyboard focus was closed, by moving out of the table for example.
    u.view.focus();
  }
});

// ---------------------------------------------------------------------------
// Tables are block widgets, which CodeMirror only accepts from a state field.

interface TableState {
  decorations: DecorationSet;
  active: ActiveCell | null;
  /** Where the tables that show as Markdown start. */
  source: number[];
}

/** The table widget that starts at `from` in `set`. */
function widgetAt(set: DecorationSet, from: number): TableWidget | null {
  let found: TableWidget | null = null;
  set.between(from, from, (start, _end, deco) => {
    const { widget } = deco.spec as { widget?: unknown };
    if (start !== from || !(widget instanceof TableWidget)) return;
    found = widget;
    return false;
  });
  return found;
}

/**
 * The tables' decorations. `previous` has the tables' decorations before the change, mapped to the
 * new text: a table drawn again keeps its box, with its height (see `estimatedHeight`).
 */
function buildTables(state: EditorState, previous: DecorationSet = Decoration.none): TableState {
  const out: Range<Decoration>[] = [];
  const source: number[] = [];
  const found: { active?: ActiveCell } = {};
  syntaxTree(state).iterate({
    enter(ref) {
      if (ref.name !== 'Table') return blockContainers.has(ref.name);
      const table = readTable(state, ref.node);
      const mode = tableMode(state, table);
      if (mode === 'source') {
        source.push(ref.from);
        return false;
      }
      if (mode) found.active = mode;
      const box = widgetAt(previous, table.from)?.box;
      const widget = new TableWidget(tableData(state, table), mode, box);
      out.push(Decoration.replace({ widget, block: true }).range(table.from, table.to));
      return false;
    },
  });
  return { decorations: Decoration.set(out, true), active: found.active ?? null, source };
}

const tableField = StateField.define<TableState>({
  create: (state) => buildTables(state),
  update(value, tr) {
    if (
      tr.docChanged ||
      tr.selection ||
      syntaxTree(tr.state) !== syntaxTree(tr.startState) ||
      tr.state.field(focusField) !== tr.startState.field(focusField) ||
      tr.state.field(sourceTableField) !== tr.startState.field(sourceTableField) ||
      tr.state.field(fullColumnsField) !== tr.startState.field(fullColumnsField)
    ) {
      return buildTables(tr.state, value.decorations.map(tr.changes));
    }
    return value;
  },
  provide: (field) => EditorView.decorations.from(field, (value) => value.decorations),
});

/** Whether the table whose syntax node starts at `from` shows as Markdown. */
export function tableShowsSource(state: EditorState, from: number): boolean {
  return state.field(tableField).source.includes(from);
}

export function tables(): Extension {
  return [sourceTableField, fullColumnsField, tableField, cellSync, tableEntryKeys, tableFit()];
}

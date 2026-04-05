import { type EditorView, WidgetType } from '@codemirror/view';
import MarkdownIt from 'markdown-it';
import { followLink } from './links';
import { tableCellOffset } from './markdown-text';
import { resolveResource } from './resources';

/** The dot is drawn by CSS (`::after`), as Obsidian's `.list-bullet` is. */
export class BulletWidget extends WidgetType {
  override eq() {
    return true;
  }
  toDOM() {
    const el = document.createElement('span');
    el.className = 'cm-lp-bullet list-bullet';
    return el;
  }
}

export class HrWidget extends WidgetType {
  override eq() {
    return true;
  }
  toDOM() {
    const el = document.createElement('span');
    el.className = 'cm-lp-hr';
    return el;
  }
}

/** Shown in place of the opening ``` line of a code block. */
export class CodeInfoWidget extends WidgetType {
  constructor(readonly lang: string) {
    super();
  }
  override eq(other: CodeInfoWidget) {
    return other.lang === this.lang;
  }
  toDOM() {
    const el = document.createElement('span');
    el.className = 'cm-lp-code-lang';
    el.textContent = this.lang;
    return el;
  }
}

/** Label shown in place of `[!note]` at the top of a callout. */
export class CalloutTitleWidget extends WidgetType {
  constructor(readonly title: string) {
    super();
  }
  override eq(other: CalloutTitleWidget) {
    return other.title === this.title;
  }
  toDOM() {
    const el = document.createElement('span');
    el.className = 'cm-lp-callout-label';
    el.textContent = this.title;
    return el;
  }
}

export class CheckboxWidget extends WidgetType {
  constructor(readonly checked: boolean) {
    super();
  }
  override eq(other: CheckboxWidget) {
    return other.checked === this.checked;
  }
  toDOM(view: EditorView) {
    const wrap = document.createElement('span');
    wrap.className = 'cm-lp-task';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = this.checked;
    // Don't move the cursor into the line (that would show the raw "- [ ]").
    box.addEventListener('mousedown', (e) => e.preventDefault());
    box.addEventListener('click', (e) => {
      e.preventDefault();
      const line = view.state.doc.lineAt(view.posAtDOM(wrap));
      const m = /^(\s*(?:>\s*)*(?:[-+*]|\d+[.)])\s+\[)([ xX])\]/.exec(line.text);
      if (!m?.[1]) return;
      const pos = line.from + m[1].length;
      view.dispatch({
        changes: { from: pos, to: pos + 1, insert: m[2] === ' ' ? 'x' : ' ' },
        userEvent: 'input.toggle',
      });
    });
    wrap.appendChild(box);
    return wrap;
  }
}

export class ImageWidget extends WidgetType {
  constructor(
    readonly target: string,
    readonly kind: 'path' | 'wiki',
    readonly alt: string,
    readonly width: string | null,
  ) {
    super();
  }
  override eq(other: ImageWidget) {
    return (
      other.target === this.target &&
      other.kind === this.kind &&
      other.alt === this.alt &&
      other.width === this.width
    );
  }
  toDOM(view: EditorView) {
    const wrap = document.createElement('span');
    wrap.className = 'cm-lp-image';
    const img = document.createElement('img');
    img.alt = this.alt;
    if (this.width) img.style.width = `${this.width}px`;
    img.addEventListener('load', () => view.requestMeasure());
    img.addEventListener('error', () => this.showMissing(wrap, view));
    wrap.appendChild(img);
    resolveResource(this.target, this.kind).then((uri) => {
      if (uri) img.src = uri;
      else this.showMissing(wrap, view);
    });
    return wrap;
  }
  private showMissing(wrap: HTMLElement, view: EditorView) {
    wrap.className = 'cm-lp-image cm-lp-image-missing';
    wrap.textContent = `Image not found: ${this.target}`;
    view.requestMeasure();
  }
}

const md = new MarkdownIt({ html: false, linkify: true });

/** A GFM table rendered as HTML. Clicking a cell puts the cursor in that cell's source. */
export class TableWidget extends WidgetType {
  constructor(readonly source: string) {
    super();
  }
  override eq(other: TableWidget) {
    return other.source === this.source;
  }
  toDOM(view: EditorView) {
    const wrap = document.createElement('div');
    wrap.className = 'cm-lp-table';
    // markdown-it escapes HTML because html is false.
    wrap.innerHTML = md.render(this.source);

    wrap.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement;
      // Below the client area is the scrollbar of a table wider than the text: let it scroll.
      if (target === wrap && e.offsetY >= wrap.clientHeight) return;
      e.preventDefault();
      const link = target.closest('a');
      const href = link?.getAttribute('href');
      if (href) {
        followLink(view, href, 'url', e.altKey);
        return;
      }
      const cell = target.closest('td, th');
      const row = target.closest('tr');
      const rows = Array.from(wrap.querySelectorAll('tr'));
      const rowIndex = row ? rows.indexOf(row as HTMLTableRowElement) : 0;
      // Source lines: header row, delimiter row, then body rows.
      const lineOffset = rowIndex <= 0 ? 0 : rowIndex + 1;
      const cellIndex = cell && row ? Array.from(row.children).indexOf(cell) : 0;

      const doc = view.state.doc;
      const first = doc.lineAt(view.posAtDOM(wrap));
      const line = doc.line(Math.min(first.number + lineOffset, doc.lines));
      view.dispatch({ selection: { anchor: line.from + tableCellOffset(line.text, cellIndex) } });
      view.focus();
    });
    return wrap;
  }
  override ignoreEvent() {
    return true;
  }
}

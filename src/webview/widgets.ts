import type { Text } from '@codemirror/state';
import { type EditorView, WidgetType } from '@codemirror/view';
import type { SyntaxNode } from '@lezer/common';
import { isImagePath, parseAltSize, parseWikiLink } from './markdown-text';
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
  // The label fills the block's first line. Passing its clicks to the editor puts the cursor
  // there, as a click on any other line does; otherwise clicking that line does nothing.
  override ignoreEvent() {
    return false;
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

/**
 * The image an `Image` node (`![alt|300](path)`) or a `WikiEmbed` node of an image
 * (`![[image.png|300]]`) shows, or null for other nodes.
 */
export function imageOf(node: SyntaxNode, doc: Text): ImageWidget | null {
  if (node.name === 'Image') {
    const url = node.getChild('URL');
    if (!url) return null;
    const close = node.getChildren('LinkMark').find((m) => doc.sliceString(m.from, m.to) === ']');
    const { alt, width } = parseAltSize(close ? doc.sliceString(node.from + 2, close.from) : '');
    return new ImageWidget(doc.sliceString(url.from, url.to), 'path', alt, width);
  }
  if (node.name === 'WikiEmbed') {
    const { target, width } = parseWikiLink(doc.sliceString(node.from + 3, node.to - 2));
    return isImagePath(target) ? new ImageWidget(target, 'wiki', target, width) : null;
  }
  return null;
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

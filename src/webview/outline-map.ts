// The outline map: a mark for each heading at the right edge of the editor, for when the Outline
// view isn't in sight. The marks show when the pointer comes near the right edge. The mark of the
// section at the top of the editor is longer and brighter. Pointing at the marks opens a list of the
// headings; clicking one goes to it. outline-map.css draws it.

import './outline-map.css';
import type { Extension } from '@codemirror/state';
import { EditorView, type PluginValue, ViewPlugin, type ViewUpdate } from '@codemirror/view';
import { findHeadings } from '../markdown/headings';
import { element } from './controls';

/** How close to the right edge of the editor the pointer must be for the marks to show, in pixels. */
const NEAR_EDGE = 64;
/** The most space between two marks, in pixels. Marks move closer when there are too many to fit. */
const MAX_SPACING = 8;
/** Space kept free above and below the marks, in pixels. */
const MARGIN = 24;
/** Find the headings again this long after typing stops, in milliseconds, as the Outline view does. */
const PARSE_DELAY = 300;

interface MapHeading {
  level: number;
  text: string;
  /** Where the heading's line starts. Moved along with edits until the headings are found again. */
  pos: number;
}

/**
 * The heading of the section being read: the last heading at or above `readingLine`, or -1 when
 * every heading is below it. `tops` are the headings' tops, in order down the page.
 */
export function currentHeading(tops: readonly number[], readingLine: number): number {
  let found = -1;
  for (const [index, top] of tops.entries()) {
    if (top > readingLine) break;
    found = index;
  }
  return found;
}

/** The space between marks: up to MAX_SPACING, less when `count` marks don't fit in `height`. */
export function markSpacing(count: number, height: number): number {
  if (count === 0) return MAX_SPACING;
  return Math.max(1, Math.min(MAX_SPACING, Math.floor(height / count)));
}

/** Each heading's depth: 0 for the highest level in the note, 1 for the next, and so on. */
export function headingDepths(levels: readonly number[]): number[] {
  const top = Math.min(...levels);
  return levels.map((level) => level - top);
}

/** Put the cursor at the end of the line at `pos` and scroll the line to the top of the editor. */
export function revealLine(view: EditorView, pos: number) {
  const line = view.state.doc.lineAt(pos);
  view.dispatch({
    selection: { anchor: line.to },
    effects: EditorView.scrollIntoView(line.from, { y: 'start', yMargin: 16 }),
  });
}

interface Measured {
  current: number;
  top: number;
  height: number;
  right: number;
  editorRight: number;
}

class OutlineMap implements PluginValue {
  private headings: MapHeading[] = [];
  private current = -1;
  private hovered = -1;
  private editorRight = Number.POSITIVE_INFINITY;
  private parseTimer: ReturnType<typeof setTimeout> | undefined;

  private readonly root = element('nav', { className: 'lp-outline-map', hidden: true });
  private readonly list = element('div', { className: 'lp-outline-list' });
  private readonly marks = element('div', { className: 'lp-outline-marks' });

  constructor(private readonly view: EditorView) {
    this.root.setAttribute('aria-label', 'Outline');
    this.marks.setAttribute('aria-hidden', 'true');
    this.root.append(this.list, this.marks);
    view.dom.append(this.root);

    this.root.addEventListener('mousedown', (e) => e.preventDefault());
    this.root.addEventListener('click', (e) => {
      const index = this.indexAt(e.target);
      if (index >= 0) this.goTo(index);
    });
    this.root.addEventListener('pointerover', (e) => this.setHovered(this.indexAt(e.target)));
    this.root.addEventListener('pointerout', (e) => {
      if (!(e.relatedTarget instanceof Node && this.root.contains(e.relatedTarget))) {
        this.setHovered(-1);
      }
    });
    this.root.addEventListener('wheel', this.onWheel, { passive: false });
    this.marks.addEventListener('pointerenter', () => this.centerCurrentItem());
    view.dom.addEventListener('pointermove', this.onPointerMove);
    view.dom.addEventListener('pointerleave', this.onPointerLeave);
    view.scrollDOM.addEventListener('scroll', this.onScroll, { passive: true });

    this.findHeadings();
  }

  update(update: ViewUpdate) {
    if (update.docChanged) {
      for (const heading of this.headings) heading.pos = update.changes.mapPos(heading.pos);
      clearTimeout(this.parseTimer);
      this.parseTimer = setTimeout(() => this.findHeadings(), PARSE_DELAY);
    }
    if (update.docChanged || update.geometryChanged || update.viewportChanged) this.measure();
  }

  destroy() {
    clearTimeout(this.parseTimer);
    this.view.dom.removeEventListener('pointermove', this.onPointerMove);
    this.view.dom.removeEventListener('pointerleave', this.onPointerLeave);
    this.view.scrollDOM.removeEventListener('scroll', this.onScroll);
    this.root.remove();
  }

  private findHeadings() {
    this.parseTimer = undefined;
    const { doc } = this.view.state;
    const next = findHeadings(doc.toString()).map((h) => ({
      level: h.level,
      text: h.text,
      pos: doc.line(h.line + 1).from,
    }));
    const same =
      next.length === this.headings.length &&
      next.every(
        (h, i) => h.level === this.headings[i]?.level && h.text === this.headings[i]?.text,
      );
    this.headings = next;
    if (!same) this.render();
    this.measure();
  }

  /** Draw a mark and a list item for each heading. */
  private render() {
    const depths = headingDepths(this.headings.map((h) => h.level));
    this.marks.replaceChildren(
      ...this.headings.map((_, index) => {
        const mark = element('div', { className: `lp-outline-mark lp-depth-${depths[index]}` });
        mark.dataset.index = String(index);
        return mark;
      }),
    );
    this.list.replaceChildren(
      ...this.headings.map((heading, index) => {
        const item = element('button', {
          type: 'button',
          className: 'lp-outline-item',
          textContent: heading.text,
          title: heading.text,
          tabIndex: -1,
        });
        item.dataset.index = String(index);
        item.style.setProperty('--lp-depth', String(depths[index]));
        return item;
      }),
    );
    // A note with one heading or none has nothing to find its way around.
    this.root.hidden = this.headings.length < 2;
    this.current = -1;
    this.hovered = -1;
  }

  private measure() {
    if (this.headings.length < 2) return;
    this.view.requestMeasure<Measured>({
      key: this,
      read: (view) => {
        const scroller = view.scrollDOM;
        const box = scroller.getBoundingClientRect();
        const editorBox = view.dom.getBoundingClientRect();
        const height = scroller.clientHeight;
        // Scrolled to the end, the last heading in sight is the current one, even when it can't
        // reach the reading line. A note too short to scroll keeps the usual reading line.
        const atEnd =
          scroller.scrollTop > 0 && scroller.scrollTop + height >= scroller.scrollHeight - 2;
        const readingLine = box.top + (atEnd ? height : height / 4);
        const documentTop = view.documentTop;
        const tops = this.headings.map((h) => documentTop + view.lineBlockAt(h.pos).top);
        return {
          current: currentHeading(tops, readingLine),
          top: box.top - editorBox.top,
          height,
          // Keep clear of the scroll bar.
          right: editorBox.right - box.right + (scroller.offsetWidth - scroller.clientWidth),
          editorRight: editorBox.right,
        };
      },
      write: (m) => {
        this.editorRight = m.editorRight;
        Object.assign(this.root.style, {
          top: `${m.top}px`,
          height: `${m.height}px`,
          right: `${m.right}px`,
        });
        const spacing = markSpacing(this.headings.length, m.height - 2 * MARGIN);
        this.marks.style.setProperty('--lp-mark-spacing', `${spacing}px`);
        this.setCurrent(m.current);
      },
    });
  }

  private setCurrent(index: number) {
    if (index === this.current) return;
    this.toggleClass(this.current, 'is-current', false);
    this.list.children[this.current]?.removeAttribute('aria-current');
    this.current = index;
    this.toggleClass(index, 'is-current', true);
    this.list.children[index]?.setAttribute('aria-current', 'location');
  }

  private setHovered(index: number) {
    if (index === this.hovered) return;
    this.toggleClass(this.hovered, 'is-hovered', false);
    this.hovered = index;
    this.toggleClass(index, 'is-hovered', true);
    const item = this.list.children[index];
    if (item instanceof HTMLElement) this.scrollListTo(item, false);
  }

  private toggleClass(index: number, name: string, on: boolean) {
    this.marks.children[index]?.classList.toggle(name, on);
    this.list.children[index]?.classList.toggle(name, on);
  }

  /** The heading of a mark or list item, or -1. */
  private indexAt(target: EventTarget | null): number {
    if (!(target instanceof Element)) return -1;
    const index = target.closest<HTMLElement>('[data-index]')?.dataset.index;
    return index === undefined ? -1 : Number(index);
  }

  private goTo(index: number) {
    const heading = this.headings[index];
    if (!heading) return;
    revealLine(this.view, heading.pos);
    this.view.focus();
  }

  /** When the list opens, show the current heading in the middle of it. */
  private centerCurrentItem() {
    // Coming back from the open list, leave it where it was.
    if (getComputedStyle(this.list).visibility !== 'hidden') return;
    const item = this.list.children[this.current];
    if (item instanceof HTMLElement) this.scrollListTo(item, true);
  }

  /** Scroll the list (and only the list) so `item` is in sight. */
  private scrollListTo(item: HTMLElement, center: boolean) {
    const { list } = this;
    const top = item.offsetTop;
    const bottom = top + item.offsetHeight;
    if (center) list.scrollTop = top - (list.clientHeight - item.offsetHeight) / 2;
    else if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight)
      list.scrollTop = bottom - list.clientHeight;
  }

  private readonly onPointerMove = (e: PointerEvent) => {
    this.root.classList.toggle('lp-near', e.clientX >= this.editorRight - NEAR_EDGE);
  };

  private readonly onPointerLeave = () => this.root.classList.remove('lp-near');

  private readonly onScroll = () => this.measure();

  /** The marks and the list sit over the text, so the wheel would not scroll it. Pass it on. */
  private readonly onWheel = (e: WheelEvent) => {
    const { list } = this;
    if (
      e.target instanceof Node &&
      list.contains(e.target) &&
      list.scrollHeight > list.clientHeight
    ) {
      return;
    }
    e.preventDefault();
    const scroller = this.view.scrollDOM;
    const unit =
      e.deltaMode === WheelEvent.DOM_DELTA_LINE
        ? this.view.defaultLineHeight
        : e.deltaMode === WheelEvent.DOM_DELTA_PAGE
          ? scroller.clientHeight
          : 1;
    scroller.scrollBy(e.deltaX * unit, e.deltaY * unit);
  };
}

/** The outline map, as an editor extension. The outlineMap setting turns it on and off. */
export function outlineMap(): Extension {
  return ViewPlugin.fromClass(OutlineMap);
}

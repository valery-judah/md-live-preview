// Obsidian-style live preview for CodeMirror 6.
//
// The document text is never changed. Instead, decorations hide Markdown
// syntax (`**`, `#`, `[`, `](url)` ...) and draw widgets (checkboxes, images,
// tables, horizontal rules) everywhere except where the cursor is. Where the
// cursor is, the raw Markdown is shown so it can be edited.

import { syntaxTree } from '@codemirror/language';
import {
  type EditorState,
  type Extension,
  type Range,
  type RangeSet,
  RangeSetBuilder,
  StateEffect,
  StateField,
} from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  GutterMarker,
  gutterLineClass,
  ViewPlugin,
  type ViewUpdate,
} from '@codemirror/view';
import type { SyntaxNode } from '@lezer/common';
import { followLink } from './links';
import { isImagePath, parseAltSize, parseCallout, parseWikiLink } from './markdown-text';
import {
  BulletWidget,
  CalloutTitleWidget,
  CheckboxWidget,
  CodeInfoWidget,
  HrWidget,
  ImageWidget,
  TableWidget,
} from './widgets';

// ---------------------------------------------------------------------------
// State: reveal mode and focus

export type RevealMode = 'line' | 'element';

export const setRevealMode = StateEffect.define<RevealMode>();

const revealModeField = StateField.define<RevealMode>({
  create: () => 'line',
  update(value, tr) {
    for (const e of tr.effects) if (e.is(setRevealMode)) value = e.value;
    return value;
  },
});

const setFocused = StateEffect.define<boolean>();

/** When the editor doesn't have focus, everything is rendered (no raw lines). */
const focusField = StateField.define<boolean>({
  create: () => false,
  update(value, tr) {
    for (const e of tr.effects) if (e.is(setFocused)) value = e.value;
    return value;
  },
});

const focusTracker = EditorView.focusChangeEffect.of((_state, focusing) => setFocused.of(focusing));

/**
 * Whether the raw Markdown for [from, to] should be shown.
 * `byLine` widens the range to whole lines, so the syntax shows when the
 * cursor is anywhere on those lines.
 */
function isRevealed(state: EditorState, from: number, to: number, byLine: boolean): boolean {
  if (!state.field(focusField)) return false;
  if (byLine) {
    from = state.doc.lineAt(from).from;
    to = state.doc.lineAt(to).to;
  }
  for (const r of state.selection.ranges) {
    if (r.from <= to && r.to >= from) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Decorations

const hidden = Decoration.replace({});
const bullet = Decoration.replace({ widget: new BulletWidget() });
const hr = Decoration.replace({ widget: new HrWidget() });
const inlineCode = Decoration.mark({ class: 'cm-lp-inline-code cm-inline-code' });

const lineDecoCache = new Map<string, Decoration>();
function lineDeco(cls: string): Decoration {
  let deco = lineDecoCache.get(cls);
  if (!deco) {
    deco = Decoration.line({ class: cls });
    lineDecoCache.set(cls, deco);
  }
  return deco;
}

// Class names with a capital letter (`HyperMD-header-1`) and `cm-link`, `cm-inline-code`, and
// `cm-hmd-internal-link` are the names Obsidian's editor uses for the same lines and text. They're
// added next to the editor's own, so CSS snippets written for Obsidian apply here too.

/** Obsidian marks task lines with the character between the brackets: `data-task="x"`. */
const taskLineCache = new Map<string, Decoration>();
function taskLineDeco(task: string): Decoration {
  let deco = taskLineCache.get(task);
  if (!deco) {
    deco = Decoration.line({ class: 'HyperMD-task-line', attributes: { 'data-task': task } });
    taskLineCache.set(task, deco);
  }
  return deco;
}

function linkDeco(href: string, kind: 'url' | 'wiki', rendered: boolean): Decoration {
  const obsidian = kind === 'wiki' ? 'cm-hmd-internal-link' : 'cm-link';
  return Decoration.mark({
    class: `cm-lp-link ${obsidian}${rendered ? ' cm-lp-rendered' : ''}`,
    attributes: { 'data-href': href, 'data-kind': kind },
  });
}

/** How deep a list item is: 1 for a top-level item. */
function listDepth(item: SyntaxNode): number {
  let depth = 0;
  for (let p = item.parent; p; p = p.parent) {
    if (p.name === 'BulletList' || p.name === 'OrderedList') depth++;
  }
  return depth;
}

function buildDecorations(view: EditorView): DecorationSet {
  const { state } = view;
  const { doc } = state;
  const out: Range<Decoration>[] = [];
  const byLine = state.field(revealModeField) === 'line';

  /** Inline elements follow the reveal setting; block syntax always reveals by line. */
  const revealed = (from: number, to: number, lineBased = byLine) =>
    isRevealed(state, from, to, lineBased);
  const text = (node: { from: number; to: number }) => doc.sliceString(node.from, node.to);

  // Decorations from a view plugin may not replace line breaks.
  const replace = (from: number, to: number, deco: Decoration = hidden) => {
    if (to > from && doc.lineAt(from).number === doc.lineAt(to).number) {
      out.push(deco.range(from, to));
    }
  };
  const addLines = (from: number, to: number, cls: string) => {
    const last = doc.lineAt(to).number;
    for (let n = doc.lineAt(from).number; n <= last; n++) {
      out.push(lineDeco(cls).range(doc.line(n).from));
    }
  };
  /** Hide a mark plus one space after it (`# `, `> `). */
  const hideWithSpace = (node: SyntaxNode) => {
    replace(node.from, doc.sliceString(node.to, node.to + 1) === ' ' ? node.to + 1 : node.to);
  };

  const { from, to } = view.viewport;
  syntaxTree(state).iterate({
    from,
    to,
    enter: (ref) => {
      const node = ref.node;
      switch (ref.name) {
        case 'Frontmatter':
          addLines(node.from, node.to, 'cm-lp-frontmatter HyperMD-frontmatter');
          return false;

        case 'ATXHeading1':
        case 'ATXHeading2':
        case 'ATXHeading3':
        case 'ATXHeading4':
        case 'ATXHeading5':
        case 'ATXHeading6': {
          const level = ref.name.slice(-1);
          const cls = `cm-lp-heading cm-lp-h${level} HyperMD-header HyperMD-header-${level}`;
          out.push(lineDeco(cls).range(doc.lineAt(node.from).from));
          if (!revealed(node.from, node.to, true)) {
            for (let c = node.firstChild; c; c = c.nextSibling) {
              if (c.name !== 'HeaderMark') continue;
              if (c.from === node.from) {
                hideWithSpace(c);
              } else {
                // Closing hashes: `## Title ##`
                let start = c.from;
                while (start > node.from && doc.sliceString(start - 1, start) === ' ') start--;
                replace(start, c.to);
              }
            }
          }
          return undefined;
        }

        case 'SetextHeading1':
        case 'SetextHeading2': {
          const underline = node.getChild('HeaderMark');
          const textEnd = underline ? doc.lineAt(underline.from).from - 1 : node.to;
          const level = ref.name.slice(-1);
          const cls = `cm-lp-heading cm-lp-h${level} HyperMD-header HyperMD-header-${level}`;
          addLines(node.from, Math.max(node.from, textEnd), cls);
          if (underline && !revealed(node.from, node.to, true)) {
            replace(underline.from, underline.to);
          }
          return undefined;
        }

        case 'Emphasis':
        case 'StrongEmphasis':
        case 'Strikethrough':
        case 'Highlight': {
          if (!revealed(node.from, node.to)) {
            for (let c = node.firstChild; c; c = c.nextSibling) {
              if (c.name.endsWith('Mark')) replace(c.from, c.to);
            }
          }
          return undefined;
        }

        case 'InlineCode': {
          out.push(inlineCode.range(node.from, node.to));
          if (!revealed(node.from, node.to)) {
            for (const c of node.getChildren('CodeMark')) replace(c.from, c.to);
          }
          return false;
        }

        case 'Escape':
          if (!revealed(node.from, node.to)) replace(node.from, node.from + 1);
          return false;

        case 'Link': {
          const marks = node.getChildren('LinkMark');
          const url = node.getChild('URL');
          const open = marks[0];
          const close = marks.find((m) => text(m) === ']');
          if (!url || !open || !close || text(open) !== '[') return undefined;
          const show = revealed(node.from, node.to);
          if (close.from > open.to) {
            out.push(linkDeco(text(url), 'url', !show).range(open.to, close.from));
          }
          if (!show) {
            replace(open.from, open.to);
            replace(close.from, node.to);
          }
          return undefined;
        }

        case 'Autolink': {
          const url = node.getChild('URL');
          if (!url) return false;
          const show = revealed(node.from, node.to);
          out.push(linkDeco(text(url), 'url', !show).range(url.from, url.to));
          if (!show) {
            replace(node.from, url.from);
            replace(url.to, node.to);
          }
          return false;
        }

        case 'URL': {
          // A bare URL (GFM autolink). URLs inside links and images are handled above.
          const parent = node.parent?.name;
          if (parent === 'Link' || parent === 'Image' || parent === 'Autolink') return false;
          const rendered = !revealed(node.from, node.to);
          out.push(linkDeco(text(node), 'url', rendered).range(node.from, node.to));
          return false;
        }

        case 'Image': {
          const url = node.getChild('URL');
          if (!url) return false;
          const close = node.getChildren('LinkMark').find((m) => text(m) === ']');
          const altText = close ? doc.sliceString(node.from + 2, close.from) : '';
          const { alt, width } = parseAltSize(altText);
          const widget = new ImageWidget(text(url), 'path', alt, width);
          if (revealed(node.from, node.to)) {
            // Keep showing the image under the raw text while editing it.
            out.push(Decoration.widget({ widget, side: 1 }).range(node.to));
          } else {
            replace(node.from, node.to, Decoration.replace({ widget }));
          }
          return false;
        }

        case 'WikiLink':
        case 'WikiEmbed': {
          const markLen = ref.name === 'WikiEmbed' ? 3 : 2;
          const contentFrom = node.from + markLen;
          const link = parseWikiLink(doc.sliceString(contentFrom, node.to - 2));
          const show = revealed(node.from, node.to);

          if (ref.name === 'WikiEmbed' && isImagePath(link.target)) {
            const widget = new ImageWidget(link.target, 'wiki', link.target, link.width);
            if (show) out.push(Decoration.widget({ widget, side: 1 }).range(node.to));
            else replace(node.from, node.to, Decoration.replace({ widget }));
            return false;
          }

          // Rendered with an alias, only the alias shows.
          const textFrom =
            link.aliasStart >= 0 && !show ? contentFrom + link.aliasStart : contentFrom;
          if (node.to - 2 > textFrom) {
            out.push(linkDeco(link.target, 'wiki', !show).range(textFrom, node.to - 2));
          }
          if (!show) {
            replace(node.from, textFrom);
            replace(node.to - 2, node.to);
          }
          return false;
        }

        case 'Paragraph':
          // The paragraphSpacing setting. Paragraphs in list items get listSpacing instead.
          if (node.parent?.name !== 'ListItem') {
            out.push(lineDeco('cm-lp-paragraph-end').range(doc.lineAt(node.to).from));
          }
          return undefined;

        case 'ListItem': {
          // The listSpacing setting: space under the item's own text, above any nested list.
          const nested = node.getChild('BulletList') ?? node.getChild('OrderedList');
          // The nested list starts after its indentation, so its line starts before nested.from.
          const ownEnd = nested ? Math.max(node.from, doc.lineAt(nested.from).from - 1) : node.to;
          out.push(lineDeco('cm-lp-list-item-end').range(doc.lineAt(ownEnd).from));
          // Obsidian's classes for the item's own lines.
          const depth = listDepth(node);
          const first = doc.lineAt(node.from).number;
          const last = doc.lineAt(ownEnd).number;
          for (let n = first; n <= last; n++) {
            const more = n === first ? '' : ' HyperMD-list-line-nobullet';
            const cls = `HyperMD-list-line HyperMD-list-line-${depth}${more}`;
            out.push(lineDeco(cls).range(doc.line(n).from));
          }
          return undefined;
        }

        case 'ListMark': {
          if (revealed(node.from, node.to, true)) return false;
          const item = node.parent;
          const list = item?.parent?.name;
          const taskMarker = item?.getChild('Task')?.getChild('TaskMarker');
          if (list === 'BulletList') {
            // In a task item the checkbox replaces the bullet.
            if (taskMarker) replace(node.from, taskMarker.from);
            else replace(node.from, node.to, bullet);
          }
          return false;
        }

        case 'TaskMarker': {
          const checked = /x/i.test(text(node));
          const lineFrom = doc.lineAt(node.from).from;
          if (checked) out.push(lineDeco('cm-lp-task-done').range(lineFrom));
          out.push(taskLineDeco(text(node).slice(1, -1)).range(lineFrom));
          if (!revealed(node.from, node.to, true)) {
            const widget = new CheckboxWidget(checked);
            replace(node.from, node.to, Decoration.replace({ widget }));
          }
          return false;
        }

        case 'Blockquote': {
          const first = doc.lineAt(node.from);
          const callout = parseCallout(first.text);
          if (!callout) {
            addLines(node.from, node.to, 'cm-lp-blockquote HyperMD-quote');
            return undefined;
          }
          addLines(node.from, node.to, `cm-lp-callout cm-lp-callout-${callout.color}`);
          out.push(lineDeco('cm-lp-callout-title').range(first.from));
          if (!revealed(first.from, first.to, true)) {
            const widget = new CalloutTitleWidget(callout.label);
            replace(
              first.from + callout.labelFrom,
              first.from + callout.labelTo,
              Decoration.replace({ widget }),
            );
          }
          return undefined;
        }

        case 'QuoteMark':
          if (!revealed(node.from, node.to, true)) hideWithSpace(node);
          return false;

        case 'HorizontalRule':
          out.push(lineDeco('HyperMD-hr').range(doc.lineAt(node.from).from));
          if (!revealed(node.from, node.to, true)) replace(node.from, node.to, hr);
          return false;

        case 'FencedCode': {
          const first = doc.lineAt(node.from);
          const last = doc.lineAt(node.to);
          const marks = node.getChildren('CodeMark');
          const closing = marks.length > 1 ? marks[marks.length - 1] : undefined;
          addLines(first.from, last.to, 'cm-lp-codeblock HyperMD-codeblock HyperMD-codeblock-bg');
          out.push(
            lineDeco(
              'cm-lp-codeblock-begin HyperMD-codeblock-begin HyperMD-codeblock-begin-bg',
            ).range(first.from),
          );
          if (closing) {
            out.push(
              lineDeco('cm-lp-codeblock-end HyperMD-codeblock-end HyperMD-codeblock-end-bg').range(
                last.from,
              ),
            );
          }
          if (!revealed(node.from, node.to, true)) {
            const info = node.getChild('CodeInfo');
            const widget = new CodeInfoWidget(info ? text(info) : '');
            replace(node.from, first.to, Decoration.replace({ widget }));
            if (closing) replace(closing.from, last.to);
          }
          return false;
        }

        case 'IndentedCode':
          addLines(node.from, node.to, 'cm-lp-codeblock HyperMD-codeblock HyperMD-codeblock-bg');
          return false;

        case 'Table':
          // Rendered tables come from tableField. This only styles the raw text.
          if (revealed(node.from, node.to, true)) addLines(node.from, node.to, 'cm-lp-table-raw');
          return false;

        default:
          return undefined;
      }
    },
  });

  return Decoration.set(out, true);
}

const livePreviewPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = buildDecorations(view);
    }
    update(u: ViewUpdate) {
      if (
        u.docChanged ||
        u.viewportChanged ||
        u.selectionSet ||
        u.focusChanged ||
        syntaxTree(u.state) !== syntaxTree(u.startState) ||
        u.state.field(focusField) !== u.startState.field(focusField) ||
        u.state.field(revealModeField) !== u.startState.field(revealModeField)
      ) {
        this.decorations = buildDecorations(u.view);
      }
    }
  },
  { decorations: (v) => v.decorations },
);

// ---------------------------------------------------------------------------
// Tables are block widgets, which CodeMirror only accepts from a state field.

const CONTAINERS = new Set(['Document', 'Blockquote', 'BulletList', 'OrderedList', 'ListItem']);

function buildTables(state: EditorState): DecorationSet {
  const { doc } = state;
  const out: Range<Decoration>[] = [];
  syntaxTree(state).iterate({
    enter(ref) {
      if (ref.name === 'Table') {
        const first = doc.lineAt(ref.from);
        const last = doc.lineAt(ref.to);
        if (!isRevealed(state, first.from, last.to, true)) {
          // Remove the indentation of a table inside a list item.
          const indent = ref.from - first.from;
          const source = doc
            .sliceString(first.from, last.to)
            .split('\n')
            .map((l) => l.slice(Math.min(indent, l.length - l.trimStart().length)))
            .join('\n');
          const widget = new TableWidget(source);
          out.push(Decoration.replace({ widget, block: true }).range(first.from, last.to));
        }
        return false;
      }
      return CONTAINERS.has(ref.name);
    },
  });
  return Decoration.set(out, true);
}

const tableField = StateField.define<DecorationSet>({
  create: (state) => buildTables(state),
  update(deco, tr) {
    if (
      tr.docChanged ||
      tr.selection ||
      syntaxTree(tr.state) !== syntaxTree(tr.startState) ||
      tr.state.field(focusField) !== tr.startState.field(focusField)
    ) {
      return buildTables(tr.state);
    }
    return deco;
  },
  provide: (field) => EditorView.decorations.from(field),
});

// ---------------------------------------------------------------------------
// Heading lines are taller and have space above the text, so their line numbers and folding
// arrows get a class that moves them down to the text (see theme.ts).

const headingGutterMarkers = [1, 2, 3, 4, 5, 6].map(
  (level) =>
    new (class extends GutterMarker {
      override elementClass = `cm-lp-gutter-h${level}`;
    })(),
);

function buildHeadingGutterClasses(state: EditorState): RangeSet<GutterMarker> {
  const builder = new RangeSetBuilder<GutterMarker>();
  syntaxTree(state).iterate({
    enter(ref) {
      const level = /^ATXHeading(\d)$/.exec(ref.name)?.[1];
      const marker = level ? headingGutterMarkers[Number(level) - 1] : undefined;
      if (marker) {
        const line = state.doc.lineAt(ref.from);
        builder.add(line.from, line.from, marker);
        return false;
      }
      return CONTAINERS.has(ref.name);
    },
  });
  return builder.finish();
}

const headingGutterField = StateField.define<RangeSet<GutterMarker>>({
  create: (state) => buildHeadingGutterClasses(state),
  update(markers, tr) {
    if (tr.docChanged || syntaxTree(tr.state) !== syntaxTree(tr.startState)) {
      return buildHeadingGutterClasses(tr.state);
    }
    return markers;
  },
  provide: (field) => gutterLineClass.from(field),
});

// ---------------------------------------------------------------------------
// Clicking a rendered link opens it. Cmd/Ctrl-click opens it while it's being edited too.

const linkClicks = EditorView.domEventHandlers({
  mousedown(event, view) {
    if (event.button !== 0) return false;
    const el = (event.target as HTMLElement).closest<HTMLElement>('.cm-lp-link');
    const href = el?.dataset.href;
    if (!el || !href) return false;
    const rendered = el.classList.contains('cm-lp-rendered');
    if (!rendered && !(event.metaKey || event.ctrlKey)) return false;
    event.preventDefault();
    followLink(view, href, el.dataset.kind === 'wiki' ? 'wiki' : 'url', event.altKey);
    return true;
  },
});

export function livePreview(): Extension {
  return [
    revealModeField,
    focusField,
    focusTracker,
    livePreviewPlugin,
    tableField,
    headingGutterField,
    linkClicks,
  ];
}

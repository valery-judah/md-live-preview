import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { EditorSelection, type EditorState, type Range } from '@codemirror/state';
import { Decoration, EditorView } from '@codemirror/view';
import type { SyntaxNode } from '@lezer/common';
import {
  headingSlug,
  headingText,
  isImagePath,
  normalizeHref,
  parseWikiLink,
} from './markdown-text';
import { vscode } from './vscode-api';

export type LinkKind = 'url' | 'wiki';

/**
 * The class names of a link's text. `cm-link` and `cm-hmd-internal-link` are the names Obsidian's
 * editor uses, so CSS snippets written for Obsidian apply here too. A rendered link (its Markdown
 * hidden) opens with a click, the others with Cmd/Ctrl+click.
 */
export function linkClass(kind: LinkKind, rendered: boolean): string {
  const obsidian = kind === 'wiki' ? 'cm-hmd-internal-link' : 'cm-link';
  return `cm-lp-link ${obsidian}${rendered ? ' cm-lp-rendered' : ''}`;
}

/** The mark on a link's text. `href` is what it opens: the address, or a wikilink's note. */
export function linkDeco(href: string, kind: LinkKind, rendered: boolean): Decoration {
  return Decoration.mark({
    class: linkClass(kind, rendered),
    attributes: { 'data-href': href, 'data-kind': kind },
  });
}

/**
 * Marks the links in `state` as links whose Markdown is shown, as on the line being edited. A
 * table cell's editor uses it; the main editor marks links as it renders them (live-preview.ts).
 */
export function shownLinkMarks(state: EditorState): Range<Decoration>[] {
  const marks: Range<Decoration>[] = [];
  const text = (node: SyntaxNode) => state.doc.sliceString(node.from, node.to);
  syntaxTree(state).iterate({
    enter(ref) {
      const { node } = ref;
      switch (ref.name) {
        case 'Link': {
          const url = node.getChild('URL');
          const open = node.getChild('LinkMark');
          const close = node.getChildren('LinkMark').find((m) => text(m) === ']');
          if (url && open && close && text(open) === '[' && close.from > open.to) {
            marks.push(linkDeco(text(url), 'url', false).range(open.to, close.from));
          }
          return false;
        }
        case 'Autolink':
        case 'URL': {
          // A bare URL (GFM autolink) or one in angle brackets. URLs in links and images are
          // handled with them.
          const url = ref.name === 'URL' ? node : node.getChild('URL');
          if (url) marks.push(linkDeco(text(url), 'url', false).range(url.from, url.to));
          return false;
        }
        case 'Image':
          return false;
        case 'WikiLink':
        case 'WikiEmbed': {
          const markLen = ref.name === 'WikiEmbed' ? 3 : 2;
          const from = node.from + markLen;
          const { target } = parseWikiLink(state.doc.sliceString(from, node.to - 2));
          if (ref.name === 'WikiEmbed' && isImagePath(target)) return false;
          if (node.to - 2 > from)
            marks.push(linkDeco(target, 'wiki', false).range(from, node.to - 2));
          return false;
        }
      }
      return undefined;
    },
  });
  return marks;
}

/**
 * Opens the link a mousedown is on, if this click opens it: a rendered link opens with a click, a
 * link whose Markdown is shown with Cmd/Ctrl+click. Alt opens it to the side. Links to a heading
 * go to the heading in `view`. Returns whether it opened a link.
 */
export function clickLink(event: MouseEvent, view: EditorView): boolean {
  if (event.button !== 0 || !(event.target instanceof Element)) return false;
  const el = event.target.closest<HTMLElement>('.cm-lp-link');
  const href = el?.dataset.href;
  if (!el || !href) return false;
  const rendered = el.classList.contains('cm-lp-rendered');
  if (!rendered && !(event.metaKey || event.ctrlKey)) return false;
  event.preventDefault();
  followLink(view, href, el.dataset.kind === 'wiki' ? 'wiki' : 'url', event.altKey);
  return true;
}

/** Open a link: headings in this file are handled here, everything else by the extension. */
export function followLink(view: EditorView, href: string, kind: LinkKind, toSide: boolean) {
  const target = kind === 'url' ? normalizeHref(href) : href.trim();
  if (target.startsWith('#')) {
    scrollToHeading(view, target.slice(1));
    return;
  }
  vscode.postMessage({ type: 'openLink', target, kind, toSide });
}

function scrollToHeading(view: EditorView, anchor: string) {
  let wanted: string;
  try {
    wanted = headingSlug(decodeURIComponent(anchor));
  } catch {
    wanted = headingSlug(anchor);
  }
  const { state } = view;
  const tree = ensureSyntaxTree(state, state.doc.length, 200) ?? syntaxTree(state);
  let found = -1;
  tree.iterate({
    enter(node) {
      if (found >= 0) return false;
      if (/^(ATX|Setext)Heading\d$/.test(node.name)) {
        if (headingSlug(headingText(state.doc.lineAt(node.from).text)) === wanted) {
          found = node.from;
        }
        return false;
      }
      return undefined;
    },
  });
  if (found >= 0) {
    view.dispatch({
      selection: EditorSelection.cursor(found),
      effects: EditorView.scrollIntoView(found, { y: 'start', yMargin: 40 }),
    });
    view.focus();
  }
}

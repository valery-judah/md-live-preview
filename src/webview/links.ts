import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { EditorSelection } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { headingSlug, headingText, normalizeHref } from './markdown-text';
import { vscode } from './vscode-api';

/** Open a link: headings in this file are handled here, everything else by the extension. */
export function followLink(view: EditorView, href: string, kind: 'url' | 'wiki', toSide: boolean) {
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

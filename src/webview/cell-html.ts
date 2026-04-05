// The HTML of a table cell's Markdown, for a table shown rendered (tables.ts). markdown-it renders
// it, with wikilinks and highlights added. Links are the same elements the editor marks links with
// (links.ts), so they look the same, CSS snippets find them, and they open with a click. Images are
// the editor's image widgets (widgets.ts), which load them through the extension.

import type { EditorView } from '@codemirror/view';
import MarkdownIt, { type Delimiter, type StateInline } from 'markdown-it';
import { type LinkKind, linkClass } from './links';
import { isImagePath, parseAltSize, parseWikiLink } from './markdown-text';
import { ImageWidget } from './widgets';

const md = new MarkdownIt({ html: false, linkify: true });

// A link keeps its address as written, as in the editor; the extension finds what it points to.
md.normalizeLink = (url) => url;

function linkOpen(href: string, kind: LinkKind): string {
  const { escapeHtml } = md.utils;
  return `<span class="${linkClass(kind, true)}" data-href="${escapeHtml(href)}" data-kind="${kind}">`;
}

md.renderer.rules.link_open = (tokens, idx) =>
  linkOpen(String(tokens[idx]?.attrGet('href') ?? ''), 'url');
md.renderer.rules.link_close = () => '</span>';

// An image is a placeholder here; fillCell puts the image in its place.
function imageSlot(target: string, kind: 'path' | 'wiki', alt: string, width: string | null) {
  const { escapeHtml } = md.utils;
  const size = width ? ` data-width="${escapeHtml(width)}"` : '';
  return `<span class="cm-lp-cell-image" data-target="${escapeHtml(target)}" data-kind="${kind}" data-alt="${escapeHtml(alt)}"${size}></span>`;
}

md.renderer.rules.image = (tokens, idx) => {
  const token = tokens[idx];
  const { alt, width } = parseAltSize(token?.content ?? '');
  return imageSlot(String(token?.attrGet('src') ?? ''), 'path', alt, width);
};

const CH_BANG = 0x21;
const CH_EQUALS = 0x3d;
const CH_OPEN = 0x5b;

// `[[Note]]`, `[[Note|alias]]`, and `![[Note]]`, read as the editor's parser reads them
// (markdown-extensions.ts). An embed of an image shows the image, other embeds are links.
md.inline.ruler.before('link', 'wikilink', (state, silent) => {
  const { src } = state;
  const embed = src.charCodeAt(state.pos) === CH_BANG;
  const open = embed ? state.pos + 1 : state.pos;
  if (src.charCodeAt(open) !== CH_OPEN || src.charCodeAt(open + 1) !== CH_OPEN) return false;
  const close = src.indexOf(']]', open + 2);
  if (close <= open + 2 || close + 2 > state.posMax) return false;
  const inner = src.slice(open + 2, close);
  if (inner.includes('\n')) return false;
  if (!silent) {
    const { target, aliasStart, width } = parseWikiLink(inner);
    if (embed && isImagePath(target)) {
      const token = state.push('wiki_image', '', 0);
      token.attrSet('src', target);
      if (width) token.attrSet('width', width);
    } else {
      const token = state.push('wikilink', '', 0);
      token.attrSet('href', target);
      token.content = aliasStart >= 0 ? inner.slice(aliasStart) : embed ? target : inner;
    }
  }
  state.pos = close + 2;
  return true;
});

md.renderer.rules.wikilink = (tokens, idx) => {
  const token = tokens[idx];
  const href = String(token?.attrGet('href') ?? '');
  return `${linkOpen(href, 'wiki')}${md.utils.escapeHtml(token?.content ?? '')}</span>`;
};

md.renderer.rules.wiki_image = (tokens, idx) => {
  const src = String(tokens[idx]?.attrGet('src') ?? '');
  const width = tokens[idx]?.attrGet('width');
  return imageSlot(src, 'wiki', src, width ? String(width) : null);
};

// `==highlighted text==`, as in the editor's parser: it works the same way as ~~strikethrough~~,
// so this is markdown-it's strikethrough rule with `==`. Each `==` is a delimiter, and markdown-it
// pairs them as it pairs `~~`.
md.inline.ruler.before('emphasis', 'highlight', (state, silent) => {
  if (silent || state.src.charCodeAt(state.pos) !== CH_EQUALS) return false;
  const scanned = state.scanDelims(state.pos, true);
  if (scanned.length !== 2) return false;
  state.push('text', '', 0).content = '==';
  state.delimiters.push({
    marker: CH_EQUALS,
    length: 0,
    token: state.tokens.length - 1,
    end: -1,
    open: scanned.can_open,
    close: scanned.can_close,
  });
  state.pos += 2;
  return true;
});

/** Turn each pair of `==` into the start and end of a <mark>. */
function pairHighlights(state: StateInline, delimiters: Delimiter[]) {
  for (const start of delimiters) {
    if (start.marker !== CH_EQUALS || start.end === -1) continue;
    const end = delimiters[start.end];
    const open = state.tokens[start.token];
    const close = end && state.tokens[end.token];
    if (!open || !close) continue;
    Object.assign(open, { type: 'mark_open', tag: 'mark', nesting: 1, markup: '==', content: '' });
    Object.assign(close, {
      type: 'mark_close',
      tag: 'mark',
      nesting: -1,
      markup: '==',
      content: '',
    });
    // Obsidian's class for highlighted text in its editor, for CSS snippets.
    open.attrSet('class', 'cm-highlight');
  }
}

md.inline.ruler2.before('emphasis', 'highlight', (state) => {
  pairHighlights(state, state.delimiters);
  for (const meta of state.tokens_meta) {
    if (meta?.delimiters) pairHighlights(state, meta.delimiters);
  }
  return true;
});

/**
 * A cell's Markdown as HTML. `<br>` breaks the line, as on GitHub and in Obsidian. Images are
 * placeholders, which fillCell replaces.
 */
export function cellHtml(text: string): string {
  // `\|` is a pipe that doesn't end the cell. It's a plain pipe in the cell's text, in code too.
  return text
    .replace(/\\\|/g, '|')
    .split(/<br\s*\/?>/i)
    .map((part) => md.renderInline(part))
    .join('<br>');
}

/** Show a cell's Markdown in `el`, with its images. */
export function fillCell(el: HTMLElement, text: string, view: EditorView) {
  el.innerHTML = cellHtml(text);
  for (const slot of el.querySelectorAll<HTMLElement>('.cm-lp-cell-image')) {
    const { target = '', kind, alt = '', width } = slot.dataset;
    const image = new ImageWidget(target, kind === 'wiki' ? 'wiki' : 'path', alt, width ?? null);
    slot.replaceWith(image.toDOM(view));
  }
}

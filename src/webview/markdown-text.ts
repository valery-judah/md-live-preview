// Text helpers for the live preview. No DOM or CodeMirror imports, so the unit tests can load this file.

const IMAGE_EXTENSION = /\.(png|jpe?g|gif|svg|webp|bmp|ico|avif)$/i;

/** True when a wikilink embed target (`photo.png#x`) names an image file. */
export function isImagePath(target: string): boolean {
  return IMAGE_EXTENSION.test(target.split('#')[0]?.trim() ?? '');
}

/** `alt|300` or `alt|300x200` in image alt text sets the width in pixels, like Obsidian. */
export function parseAltSize(alt: string): { alt: string; width: string | null } {
  const m = /^(.*?)\|?\s*(\d+)(?:x\d+)?\s*$/.exec(alt);
  // In a table the pipe is escaped: `![logo\|200](logo.png)`.
  const name = (m?.[1] ?? '').replace(/\\$/, '');
  if (m?.[2] && (name === '' || alt.includes('|'))) return { alt: name, width: m[2] };
  return { alt, width: null };
}

export interface WikiLinkParts {
  /** The note or file the link points to, with any `#heading`. */
  target: string;
  /** Offset of the alias (the text after `|`) in the inner text, or -1 without one. */
  aliasStart: number;
  /** Width from `![[image.png|300]]`, when the alias is a size. */
  width: string | null;
}

/**
 * Split the text between `[[` and `]]`. In a table the pipe before the alias is escaped, as in
 * `[[Note\|alias]]`, so that it doesn't end the cell.
 */
export function parseWikiLink(inner: string): WikiLinkParts {
  const pipe = inner.indexOf('|');
  if (pipe < 0) return { target: inner, aliasStart: -1, width: null };
  const size = /^\s*(\d+)(?:x\d+)?\s*$/.exec(inner.slice(pipe + 1));
  const targetEnd = inner[pipe - 1] === '\\' ? pipe - 1 : pipe;
  return { target: inner.slice(0, targetEnd), aliasStart: pipe + 1, width: size?.[1] ?? null };
}

const CALLOUT_COLORS: Record<string, string> = {
  note: 'blue',
  info: 'blue',
  todo: 'blue',
  abstract: 'cyan',
  summary: 'cyan',
  tldr: 'cyan',
  tip: 'cyan',
  hint: 'cyan',
  important: 'cyan',
  success: 'green',
  check: 'green',
  done: 'green',
  question: 'orange',
  help: 'orange',
  faq: 'orange',
  warning: 'orange',
  caution: 'orange',
  attention: 'orange',
  failure: 'red',
  fail: 'red',
  missing: 'red',
  danger: 'red',
  error: 'red',
  bug: 'red',
  example: 'purple',
  quote: 'gray',
  cite: 'gray',
};

export interface Callout {
  type: string;
  color: string;
  /** Where `[!type]` starts and ends (including the spaces after it), as offsets in the line. */
  labelFrom: number;
  labelTo: number;
  /** The label to show in place of `[!type]`: the type name, or empty when the callout has its own title. */
  label: string;
}

/** Parse the first line of an Obsidian callout: `> [!warning] Optional title`. */
export function parseCallout(line: string): Callout | null {
  const m = /^(\s*>\s*)\[!([\w-]+)\]([+-]?)[ \t]*(.*)$/.exec(line);
  if (!m) return null;
  const prefix = m[1] ?? '';
  const rawType = m[2] ?? '';
  const title = m[4] ?? '';
  const type = rawType.toLowerCase();
  return {
    type,
    color: CALLOUT_COLORS[type] ?? 'blue',
    labelFrom: prefix.length,
    labelTo: line.length - title.length,
    label: title.trim() ? '' : type.charAt(0).toUpperCase() + type.slice(1),
  };
}

/** A cell of a table row, as offsets in the row's text. */
export interface TableRowCell {
  /** The cell's text without the spaces around it. In an empty cell, both are where typing goes. */
  from: number;
  to: number;
  /** Everything between the cell's pipes, spaces included. */
  spanFrom: number;
  spanTo: number;
}

/** Split a table row such as `| a | b |` into its cells. An escaped pipe (`\|`) doesn't split. */
export function tableRowCells(row: string): TableRowCell[] {
  const pipes: number[] = [];
  for (let i = 0; i < row.length; i++) {
    if (row[i] === '\\') i++;
    else if (row[i] === '|') pipes.push(i);
  }
  const cells: TableRowCell[] = [];
  const leadingPipe = pipes.length > 0 && row.slice(0, pipes[0]).trim() === '';
  let start = leadingPipe ? (pipes[0] ?? 0) + 1 : 0;
  for (let k = leadingPipe ? 1 : 0; k <= pipes.length; k++) {
    // After the last pipe there's a cell only if there's text: `| a |` has one cell.
    if (k === pipes.length && pipes.length > 0 && row.slice(start).trim() === '') break;
    const end = pipes[k] ?? row.length;
    let from = start;
    let to = end;
    while (from < to && (row[from] === ' ' || row[from] === '\t')) from++;
    while (to > from && (row[to - 1] === ' ' || row[to - 1] === '\t')) to--;
    if (from === to) from = to = end > start ? start + 1 : start;
    cells.push({ from, to, spanFrom: start, spanTo: end });
    start = end + 1;
  }
  return cells;
}

/** The alignment set by a cell of a table's delimiter row: `:--`, `:-:`, or `--:`. */
export function tableAlignment(delimiter: string): 'left' | 'center' | 'right' | null {
  const d = delimiter.trim();
  const left = d.startsWith(':');
  const right = d.endsWith(':') && d.length > 1;
  if (left && right) return 'center';
  if (left) return 'left';
  if (right) return 'right';
  return null;
}

/**
 * Text typed or pasted into a table cell. A pipe would end the cell and a line break the row, so
 * they become `\|` and `<br>`, as in Obsidian. `before` is the cell's text before the insertion.
 */
export function escapeTableCellInput(text: string, before: string): string {
  let backslashes = before.length - before.replace(/\\+$/, '').length;
  let out = '';
  for (const ch of text.replace(/\r\n?/g, '\n')) {
    if (ch === '\n') out += '<br>';
    else if (ch === '|' && backslashes % 2 === 0) out += '\\|';
    else out += ch;
    backslashes = ch === '\\' ? backslashes + 1 : 0;
  }
  return out;
}

/** The text of a heading line, without the `#` marks. */
export function headingText(line: string): string {
  return line.replace(/^\s*#+\s*/, '').replace(/\s+#+\s*$/, '');
}

/** The anchor for a heading, the way GitHub and VS Code make them: `My Title!` → `my-title`. */
export function headingSlug(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-');
}

/** Turn link text into something the extension can open: `www.x.com` → `https://www.x.com`. */
export function normalizeHref(href: string): string {
  const target = href.trim().replace(/^<(.*)>$/, '$1');
  if (/^www\./i.test(target)) return `https://${target}`;
  const hasScheme = /^[a-z][a-z0-9+.-]+:/i.test(target);
  if (!hasScheme && /^[^\s/@]+@[^\s/@]+\.[a-z]{2,}$/i.test(target)) return `mailto:${target}`;
  return target;
}

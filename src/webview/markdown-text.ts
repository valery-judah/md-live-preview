// Text helpers for the live preview. No DOM or CodeMirror imports, so the unit tests can load this file.

const IMAGE_EXTENSION = /\.(png|jpe?g|gif|svg|webp|bmp|ico|avif)$/i;

/** True when a wikilink embed target (`photo.png#x`) names an image file. */
export function isImagePath(target: string): boolean {
  return IMAGE_EXTENSION.test(target.split('#')[0]?.trim() ?? '');
}

/** `alt|300` or `alt|300x200` in image alt text sets the width in pixels, like Obsidian. */
export function parseAltSize(alt: string): { alt: string; width: string | null } {
  const m = /^(.*?)\|?\s*(\d+)(?:x\d+)?\s*$/.exec(alt);
  if (m?.[2] && (m[1] === '' || alt.includes('|'))) return { alt: m[1] ?? '', width: m[2] };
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

/** Split the text between `[[` and `]]`. */
export function parseWikiLink(inner: string): WikiLinkParts {
  const pipe = inner.indexOf('|');
  if (pipe < 0) return { target: inner, aliasStart: -1, width: null };
  const size = /^\s*(\d+)(?:x\d+)?\s*$/.exec(inner.slice(pipe + 1));
  return { target: inner.slice(0, pipe), aliasStart: pipe + 1, width: size?.[1] ?? null };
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

/** Character offset where cell `index` of a table row starts, after its leading spaces. */
export function tableCellOffset(row: string, index: number): number {
  const pipes: number[] = [];
  for (let i = 0; i < row.length; i++) {
    if (row[i] === '\\') i++;
    else if (row[i] === '|') pipes.push(i);
  }
  const leadingPipe = /^\s*\|/.test(row);
  let start: number;
  if (leadingPipe) start = (pipes[index] ?? pipes[pipes.length - 1] ?? -1) + 1;
  else start = index === 0 ? 0 : (pipes[index - 1] ?? -1) + 1;
  while (start < row.length && row[start] === ' ') start++;
  return Math.min(start, row.length);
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

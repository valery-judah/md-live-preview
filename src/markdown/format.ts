// The Markdown formatter. It's a TypeScript port of format_markdown.py from the Obsidian vault's
// _scripts folder, with the same rules and tests, plus two normalizers from the same folder
// (number-delimiters.ts and list-indents.ts). It works line by line on the text, without a
// syntax tree, and leaves front matter and fenced code alone.
//
// One change from the script: indentation counts tabs (as `tabSize` columns) when it decides
// whether a line belongs to a list, so lists indented with tabs are treated like lists indented
// with spaces.

import { normalizeListIndents } from './list-indents';
import { normalizeNumberDelimiters } from './number-delimiters';

export interface FormatOptions {
  /** Dashes, quotes, ellipses, and arrows become ASCII, with spaces around `--` and arrows. */
  punctuation: boolean;
  /** No blank lines between list items, and a blank line before and after each list. */
  tightLists: boolean;
  /** `1)`, `1:`, `1.)` and `1-` after a list or heading number become `1.`. */
  numberDelimiters: boolean;
  /** Re-indent nested list items one level each; `null` leaves list indentation alone. */
  listIndent: { useTabs: boolean } | null;
  /** How many columns a tab counts as, and how wide one list level is in spaces. */
  tabSize: number;
  /** Two or more blank lines in a row become one. */
  compactBlankLines: boolean;
  /** Remove `---` lines that stand between blank lines (the script's --hr-trim). */
  removeHorizontalRules: boolean;
  /** Remove every blank line (the script's --remove-all-blank-lines). */
  removeAllBlankLines: boolean;
}

export const DEFAULT_FORMAT_OPTIONS: FormatOptions = {
  punctuation: true,
  tightLists: true,
  numberDelimiters: true,
  listIndent: { useTabs: true },
  tabSize: 4,
  compactBlankLines: true,
  removeHorizontalRules: false,
  removeAllBlankLines: false,
};

/** Format a Markdown text. Lines end with `\n` afterwards. */
export function formatMarkdown(text: string, options: FormatOptions = DEFAULT_FORMAT_OPTIONS) {
  const hasTrailingNewline = text.endsWith('\n');
  let lines = splitLines(text);
  if (options.numberDelimiters) lines = normalizeNumberDelimiters(lines);
  if (options.listIndent) {
    lines = normalizeListIndents(lines, {
      useTabs: options.listIndent.useTabs,
      tabWidth: options.tabSize,
      targetStep: options.tabSize,
    });
  }
  const formatted = formatLines(lines, options).join('\n');
  return hasTrailingNewline ? `${formatted}\n` : formatted;
}

// The line breaks Python's str.splitlines() knows.
// biome-ignore lint/suspicious/noControlCharactersInRegex: str.splitlines() breaks lines at these.
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]/;

/** Split text into lines like Python's str.splitlines(): no empty line after a final break. */
export function splitLines(text: string): string[] {
  if (text === '') return [];
  const lines = text.split(LINE_BREAK);
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

// ---------------------------------------------------------------------------
// Characters and tokens within a line

const INVISIBLE = '\\u00a0\\u1680\\u2000-\\u200d\\u202f\\u205f\\u2060\\u3000\\ufeff\\u258c';
const INVISIBLE_ALL = new RegExp(`[${INVISIBLE}]`, 'g');
const INVISIBLE_AT_END = new RegExp(`[${INVISIBLE}]+$`);

/** Remove invisible characters that shouldn't keep a line from being blank. */
export function stripInvisible(line: string): string {
  return line.replace(INVISIBLE_ALL, '');
}

/** True if the line has only whitespace and invisible characters. */
export function isBlank(line: string): boolean {
  return stripInvisible(line).trim() === '';
}

/** Trim trailing whitespace, fix punctuation and list markers; blank lines become empty. */
export function normalizeLine(line: string, punctuation = true): string {
  let trimmed = line.trimEnd().replace(INVISIBLE_AT_END, '');
  trimmed = trimmed.replaceAll('\u00a0', ' ');
  if (punctuation) trimmed = normalizeTokens(trimmed);
  trimmed = normalizeListMarker(trimmed);
  return isBlank(trimmed) ? '' : trimmed;
}

/** Dashes, ellipses, arrows, and quotes. */
export function normalizeTokens(line: string): string {
  let result = replaceEmDashes(line);
  result = applyOutsideProtected(result, replaceEnDashesAndHyphens);
  result = result
    .replaceAll('…', '...')
    .replaceAll('←', '<-')
    .replaceAll('→', '->')
    .replaceAll('↔', '<->')
    .replaceAll('’', "'")
    .replaceAll('‘', "'")
    .replaceAll('“', '"')
    .replaceAll('”', '"');
  result = spaceDoubleDashes(result);
  return ensureArrowSpacing(result);
}

const EM_DASH = /[ \t]*—+[ \t]*/g;

/** An em dash becomes ` -- `, with one space on each side but none at the line's edges. */
function replaceEmDashes(line: string): string {
  if (!line.includes('—')) return line;
  const body = line.trimStart();
  const indent = line.slice(0, line.length - body.length);
  return indent + body.replace(EM_DASH, ' -- ').trim();
}

const WORD = '\\p{L}\\p{N}_';
const SPACED_EN_DASH = /(?<=\S)[ \t]+–[ \t]+(?=[^\s0-9])/gu;
const LOPSIDED_EN_DASH = new RegExp(`(?<=[${WORD}])\\u2013[ \\t]+(?=[${WORD}])`, 'gu');

/**
 * En dashes and Unicode hyphens become ASCII. ` – ` between words is a dash, ` -- `; before a
 * number it's a minus, `-`. `encoder– decoder` becomes `encoder-decoder`, and every other en
 * dash, such as in a range `18–31`, becomes `-`.
 */
function replaceEnDashesAndHyphens(text: string): string {
  const result = text.replaceAll('‐', '-').replaceAll('‑', '-');
  if (!result.includes('–')) return result;
  return result.replace(SPACED_EN_DASH, ' -- ').replace(LOPSIDED_EN_DASH, '-').replaceAll('–', '-');
}

// Spans where `--` isn't a dash between words: inline code, math, wikilinks, Markdown link
// targets, HTML comments and tags, URLs, paths, and file names such as `notes--ae17f84a.md`.
const DASH_PROTECTED = new RegExp(
  [
    '`+[^`]*`+',
    '\\$\\$.*?\\$\\$',
    '\\$[^$\\n]+\\$',
    '\\[\\[[^\\]]*\\]\\]',
    '\\]\\([^)]*\\)',
    '<!--.*?-->',
    '<[^>\\s]*>',
    '\\b[a-z][a-z0-9+.-]*:\\/\\/\\S+',
    '\\S*\\/\\S*',
    // The lookahead only checks that a `.` follows in the same word, which every match has. It
    // keeps long runs of dashes, such as a table's separator row, from taking seconds.
    `(?=[${WORD}-]*\\.)[${WORD}.-]*--[${WORD}.-]*\\.[A-Za-z0-9]{1,5}\\b`,
    `[${WORD}.-]*--(?=[0-9a-f]*[0-9])[0-9a-f]{6,}\\b`,
  ].join('|'),
  'gu',
);

/** Apply `fn` to the parts of the line outside links, code, URLs, and file names. */
function applyOutsideProtected(line: string, fn: (text: string) => string): string {
  let out = '';
  let last = 0;
  for (const match of line.matchAll(DASH_PROTECTED)) {
    out += fn(line.slice(last, match.index)) + match[0];
    last = match.index + match[0].length;
  }
  return out + fn(line.slice(last));
}

// `--` with a word character, closing bracket, quote, or emphasis mark on both sides. Number
// ranges such as `1844--1846` don't count.
const DASH_BEFORE = `[${WORD})\\]"'*.,!?]`;
const UNSPACED_DOUBLE_DASH = new RegExp(
  `(?<=${DASH_BEFORE})(?<![0-9])--(?=[${WORD}(\\["'*])` +
    `|(?<=${DASH_BEFORE})(?<=[0-9])--(?=(?![0-9])[${WORD}]|[(\\["'*])`,
  'gu',
);

/** `a--b` becomes `a -- b`, except in code, math, links, URLs, HTML, and file names. */
function spaceDoubleDashes(line: string): string {
  if (!line.includes('--')) return line;
  return applyOutsideProtected(line, (text) => text.replace(UNSPACED_DOUBLE_DASH, ' -- '));
}

const ARROW = /<-+>|<-+|-+>/g;

/**
 * Arrows get a space on each side. `<-->` becomes `<->`; `<-` and `->` stay, and longer ones
 * become `<--` and `-->`.
 */
function ensureArrowSpacing(line: string): string {
  const matches = [...line.matchAll(ARROW)];
  if (matches.length === 0) return line;
  let out = '';
  let last = 0;
  for (const [i, match] of matches.entries()) {
    out += line.slice(last, match.index);
    if (out !== '' && /\S$/u.test(out)) out += ' ';
    out += normalizeArrow(match[0]);
    last = match.index + match[0].length;
    const next = matches[i + 1];
    const following = line.slice(last, next ? next.index : line.length);
    if (following !== '' && /^\S/u.test(following)) out += ' ';
  }
  return out + line.slice(last);
}

function normalizeArrow(token: string): string {
  if (token.startsWith('<') && token.endsWith('>')) return '<->';
  const dashes = token.length - 1;
  if (token.startsWith('<')) return dashes === 1 ? '<-' : '<--';
  return dashes === 1 ? '->' : '-->';
}

const LEAD = '^(?<lead>[ \\t]*(?:>[ \\t]?)*[ \\t]*)';
const UNICODE_BULLET = new RegExp(`${LEAD}[•◦▪●·][ \\t]*(?=\\S)`);
const ESCAPED_NUMBER =
  /^(?<lead>[ \t]*(?:>[ \t]?)*[ \t]*(?:#{1,6}[ \t]+)?)(?<num>[0-9]{1,3})\\\.[ \t]+(?=\S)/;
const MARKER_SPACING = new RegExp(
  `${LEAD}(?<marker>[-*+]|[0-9]{1,3}[.)])(?:[ \\t]{2,}|\\t)(?=\\S)`,
);
const PAREN_NUMBER = new RegExp(`${LEAD}(?<num>[0-9]{1,3})\\)(?=[ \\t]+\\S)`);
const CHECKBOX = new RegExp(
  `${LEAD}(?<marker>[-*+])(?: ?\\[(?<check>[xX]?)\\]| ?\\[ {2,}\\]|\\[ \\])[ \\t]*(?=[^\\s(])`,
);

/**
 * List markers at the start of a line: `•` and similar bullets become `-`, `1\.` becomes `1.`,
 * `1)` becomes `1.`, extra space after a marker becomes one space, and `-[]` becomes `- [ ]`.
 */
export function normalizeListMarker(line: string): string {
  return line
    .replace(UNICODE_BULLET, '$<lead>- ')
    .replace(ESCAPED_NUMBER, '$<lead>$<num>. ')
    .replace(PAREN_NUMBER, '$<lead>$<num>.')
    .replace(MARKER_SPACING, '$<lead>$<marker> ')
    .replace(CHECKBOX, (...args) => {
      const groups = args.at(-1) as { lead: string; marker: string; check?: string };
      return `${groups.lead}${groups.marker} [${groups.check || ' '}] `;
    });
}

// ---------------------------------------------------------------------------
// Kinds of lines

function isHeaderLine(line: string): boolean {
  return line.trimStart().startsWith('#');
}

function isBlockquoteLine(line: string): boolean {
  return line.trimStart().startsWith('>');
}

function isTableLine(line: string): boolean {
  const stripped = line.trim();
  if (!stripped || !(stripped.startsWith('|') || stripped.endsWith('|'))) return false;
  return stripped.split('|').length - 1 >= 2;
}

/** True if the line starts with a list marker: `-`, `*`, `+`, `1.`, or `1)`, then a space. */
export function isListItem(line: string): boolean {
  const stripped = line.trimStart();
  if (!stripped) return false;
  if ('-*+'.includes(stripped[0] ?? '')) return /\s/u.test(stripped[1] ?? '');
  let i = 0;
  while (i < stripped.length && /[0-9]/.test(stripped[i] ?? '')) i++;
  if (i === 0 || i >= stripped.length) return false;
  if (stripped[i] !== '.' && stripped[i] !== ')') return false;
  return /\s/u.test(stripped[i + 1] ?? '');
}

/** The width of the line's leading spaces and tabs, a tab counting as `tabSize` columns. */
function indentColumns(line: string, tabSize: number): number {
  let columns = 0;
  for (const char of line) {
    if (char === ' ') columns++;
    else if (char === '\t') columns += tabSize;
    else break;
  }
  return columns;
}

// ---------------------------------------------------------------------------
// Blocks

/** The index of the line that closes front matter at the top of the file, if there is any. */
function findFrontmatterEnd(lines: string[]): number | null {
  let start: number | null = null;
  for (const [i, line] of lines.entries()) {
    if (isBlank(line)) continue;
    if (stripInvisible(line).trim() !== '---') return null;
    start = i;
    break;
  }
  if (start === null) return null;
  for (let i = start + 1; i < lines.length; i++) {
    if (stripInvisible(lines[i] ?? '').trim() === '---') return i;
  }
  return null;
}

/** Drop a `---` line that stands between two blank lines, with one of the blank lines. */
function removeRedundantHorizontalRules(lines: string[]): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? '';
    if (
      isBlank(line) &&
      i + 2 < lines.length &&
      stripInvisible(lines[i + 1] ?? '').trim() === '---' &&
      isBlank(lines[i + 2] ?? '')
    ) {
      i += 3;
      continue;
    }
    out.push(line);
    i++;
  }
  return out;
}

function computeNextNonBlank(lines: string[]): (number | null)[] {
  const next: (number | null)[] = new Array(lines.length).fill(null);
  let index: number | null = null;
  for (let i = lines.length - 1; i >= 0; i--) {
    next[i] = index;
    if (!isBlank(lines[i] ?? '')) index = i;
  }
  return next;
}

const FENCE = /^(?<indent>[ \t]*)(?<fence>`{3,}|~{3,})(?<info>.*)$/;
type FenceRole = 'open' | 'close' | null;

/**
 * Which lines open and close fenced code blocks. A closing fence uses the same character as the
 * opening one, is at least as long, and has no info string. Fences in quotes aren't tracked.
 */
export function computeFenceRoles(lines: string[]): FenceRole[] {
  const roles: FenceRole[] = new Array(lines.length).fill(null);
  let open: string | null = null;
  for (const [i, line] of lines.entries()) {
    const groups = FENCE.exec(line)?.groups;
    if (open === null) {
      if (groups && !(groups.fence?.startsWith('`') && groups.info?.includes('`'))) {
        roles[i] = 'open';
        open = groups.fence ?? null;
      }
    } else if (
      groups?.fence &&
      groups.fence[0] === open[0] &&
      groups.fence.length >= open.length &&
      !groups.info?.trim()
    ) {
      roles[i] = 'close';
      open = null;
    }
  }
  return roles;
}

/** Masks of the lines inside fenced code, and of the fence lines themselves. */
export function computeCodeMasks(lines: string[]): [code: boolean[], fence: boolean[]] {
  const roles = computeFenceRoles(lines);
  const code: boolean[] = new Array(lines.length).fill(false);
  const fence: boolean[] = new Array(lines.length).fill(false);
  let inCode = false;
  for (const [i, role] of roles.entries()) {
    if (role !== null) {
      fence[i] = true;
      inCode = role === 'open';
    } else if (inCode) {
      code[i] = true;
    }
  }
  return [code, fence];
}

// A line that opens an HTML block: a tag or `<!--`, indented by at most three spaces.
// Autolinks such as `<https://...>` don't count.
const HTML_BLOCK_START = /^ {0,3}(?:<!--|<\/?[A-Za-z][A-Za-z0-9-]*(?=[\s/>]|$))/;

/**
 * The lines of HTML blocks, which the spacing rules must not split. A block starts with a tag or
 * `<!--` after a blank line, a heading, or the start of the text. A tag block runs to its
 * matching closing tag, blank lines included, or to the next blank line if there's none. A
 * comment ends at the line with `-->`.
 */
function computeHtmlMask(lines: string[], codeMask: boolean[]): boolean[] {
  const mask: boolean[] = new Array(lines.length).fill(false);
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? '';
    const previous = lines[i - 1] ?? '';
    const canStart = i === 0 || isBlank(previous) || isHeaderLine(previous);
    if (codeMask[i] || !canStart || !HTML_BLOCK_START.test(line)) {
      i++;
      continue;
    }
    if (line.trimStart().startsWith('<!--')) {
      while (i < lines.length) {
        mask[i] = true;
        if (lines[i]?.includes('-->')) break;
        i++;
      }
    } else {
      const end = findMatchingCloseTag(lines, i);
      if (end !== null) {
        for (let j = i; j <= end; j++) mask[j] = true;
        i = end;
      } else {
        while (i < lines.length && !isBlank(lines[i] ?? '')) {
          mask[i] = true;
          i++;
        }
      }
    }
    i++;
  }
  return mask;
}

/** The line that closes the tag opened at `lines[start]`, counting nested tags of that name. */
function findMatchingCloseTag(lines: string[], start: number): number | null {
  const name = /^\s*<([A-Za-z][A-Za-z0-9-]*)/.exec(lines[start] ?? '')?.[1];
  if (!name) return null;
  const openTag = new RegExp(`<${name}(?=[\\s>/])[^>]*?(?<!/)>|<${name}$`, 'g');
  const closeTag = new RegExp(`</${name}\\s*>`, 'g');
  let depth = 0;
  for (let j = start; j < lines.length; j++) {
    const line = lines[j] ?? '';
    depth += (line.match(openTag)?.length ?? 0) - (line.match(closeTag)?.length ?? 0);
    if (depth <= 0) return j > start ? j : null;
  }
  return null;
}

const FENCE_LANGUAGE_ALIASES: Record<string, string> = { txt: 'text' };

/** Trim fence lines, remove spaces before the language, and write `txt` as `text`. */
export function normalizeFenceLines(lines: string[]): string[] {
  const roles = computeFenceRoles(lines);
  return lines.map((line, i) => {
    const role = roles[i];
    const groups = role ? FENCE.exec(line.trimEnd())?.groups : undefined;
    if (!groups) return line;
    let info = role === 'open' ? (groups.info ?? '').trim() : '';
    const words = /^(\S+)(?:\s+(.*))?$/su.exec(info);
    const alias = words?.[1] ? FENCE_LANGUAGE_ALIASES[words[1]] : undefined;
    if (alias) info = words?.[2] === undefined ? alias : `${alias} ${words[2]}`;
    return `${groups.indent ?? ''}${groups.fence ?? ''}${info}`;
  });
}

/** A blank line before each opening fence and after each closing fence, except in lists. */
export function ensureFenceSpacing(lines: string[], tabSize = 4): string[] {
  const roles = computeFenceRoles(lines);
  const [code] = computeCodeMasks(lines);
  const [listBlock] = computeListMasks(lines, code, tabSize);
  const out: string[] = [];
  for (const [i, line] of lines.entries()) {
    const role = roles[i];
    if (role === 'open' && !listBlock[i] && out.length > 0 && !isBlank(out.at(-1) ?? '')) {
      out.push('');
    }
    out.push(line);
    if (role === 'close' && !listBlock[i] && i + 1 < lines.length && !isBlank(lines[i + 1] ?? '')) {
      out.push('');
    }
  }
  return out;
}

/** Masks of the lines that belong to lists, and of the lines that start list items. */
function computeListMasks(
  lines: string[],
  codeMask: boolean[],
  tabSize: number,
): [block: boolean[], item: boolean[]] {
  const block: boolean[] = new Array(lines.length).fill(false);
  const item: boolean[] = new Array(lines.length).fill(false);
  let inList = false;
  let baseIndent = 0;
  for (const [i, line] of lines.entries()) {
    if (isBlockquoteLine(line)) {
      if (inList && !isBlank(line) && indentColumns(line, tabSize) <= baseIndent) {
        inList = false;
        baseIndent = 0;
      }
      continue;
    }
    if (isBlank(line)) {
      if (inList) block[i] = true;
      continue;
    }
    const indent = indentColumns(line, tabSize);
    if (inList && indent > baseIndent) {
      block[i] = true;
      continue;
    }
    if (!codeMask[i] && isListItem(line)) {
      block[i] = true;
      item[i] = true;
      if (!inList || indent <= baseIndent) baseIndent = indent;
      inList = true;
      continue;
    }
    inList = false;
    baseIndent = 0;
  }
  return [block, item];
}

type BlockType = 'header' | 'list' | 'code_fence' | 'table' | 'paragraph' | 'blockquote' | 'html';

/** Blank lines around headings, lists, paragraphs, tables, and HTML blocks. */
function ensureSpacing(lines: string[], tightLists: boolean, tabSize: number): string[] {
  const nextNonBlank = computeNextNonBlank(lines);
  const [code, fence] = computeCodeMasks(lines);
  const [listBlock, listItem] = computeListMasks(lines, code, tabSize);
  const html = computeHtmlMask(lines, code);

  const out: string[] = [];
  let previous: BlockType | 'code' | null = null;

  for (const [i, line] of lines.entries()) {
    if (html[i]) {
      if (previous === 'header' && out.length > 0 && out.at(-1) !== '') out.push('');
      out.push(line);
      if (!isBlank(line)) previous = 'html';
      continue;
    }
    if (code[i]) {
      out.push(line);
      if (!isBlank(line)) previous = 'code';
      continue;
    }
    if (isBlank(line)) {
      const nextIndex = nextNonBlank[i] ?? null;
      const nextLine = nextIndex === null ? null : (lines[nextIndex] ?? '');
      // A blank line between two list items goes, nested items included.
      if (
        tightLists &&
        listBlock[i] &&
        previous === 'list' &&
        nextIndex !== null &&
        nextLine !== null &&
        !code[nextIndex] &&
        isListItem(nextLine)
      ) {
        continue;
      }
      // So does a blank line between two headings.
      if (
        previous === 'header' &&
        nextIndex !== null &&
        nextLine !== null &&
        !code[nextIndex] &&
        !isBlockquoteLine(nextLine) &&
        isHeaderLine(nextLine)
      ) {
        continue;
      }
      out.push('');
      continue;
    }
    if (isBlockquoteLine(line)) {
      out.push(line);
      previous = 'blockquote';
      continue;
    }

    const current: BlockType = listBlock[i]
      ? 'list'
      : fence[i]
        ? 'code_fence'
        : isHeaderLine(line)
          ? 'header'
          : isTableLine(line)
            ? 'table'
            : 'paragraph';

    let needsBlank = false;
    if (previous !== null && previous !== 'blockquote') {
      if (previous === 'header' && current === 'header') needsBlank = false;
      else if (current === 'header') needsBlank = true;
      else if (previous === 'header') needsBlank = true;
      else if (tightLists && listBlock[i] && listItem[i] && previous !== 'list') needsBlank = true;
      else if (tightLists && previous === 'list' && current !== 'list') needsBlank = true;
      else if (current === 'table' && previous !== 'table') needsBlank = true;
      else if (previous === 'html') needsBlank = true;
      else if (previous === 'paragraph' && current === 'paragraph') needsBlank = true;
    }
    if (needsBlank && (out.length === 0 || out.at(-1) !== '')) out.push('');
    out.push(line);
    previous = current;
  }
  return out;
}

/** Two or more blank lines in a row become one empty line. */
function compactBlankRuns(lines: string[]): string[] {
  const out: string[] = [];
  let previousBlank = false;
  for (const line of lines) {
    const blank = isBlank(line);
    if (!(blank && previousBlank)) out.push(blank ? '' : line);
    previousBlank = blank;
  }
  return out;
}

/** All of format_markdown.py's rules, in its order. Front matter isn't changed. */
export function formatLines(lines: string[], options: FormatOptions): string[] {
  const frontmatterEnd = findFrontmatterEnd(lines);
  const frontmatter = frontmatterEnd === null ? [] : lines.slice(0, frontmatterEnd + 1);
  let body = frontmatterEnd === null ? lines : lines.slice(frontmatterEnd + 1);

  const [code, fence] = computeCodeMasks(body);
  body = body.map((line, i) =>
    code[i] || fence[i] ? line : normalizeLine(line, options.punctuation),
  );
  body = normalizeFenceLines(body);
  if (options.removeAllBlankLines)
    return [...frontmatter, ...body.filter((line) => !isBlank(line))];
  if (options.removeHorizontalRules) body = removeRedundantHorizontalRules(body);
  body = ensureSpacing(body, options.tightLists, options.tabSize);
  body = ensureFenceSpacing(body, options.tabSize);
  if (options.compactBlankLines) body = compactBlankRuns(body);
  return [...frontmatter, ...body];
}

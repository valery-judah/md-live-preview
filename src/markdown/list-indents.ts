// A TypeScript port of normalize_list_indents.py from the Obsidian vault's _scripts folder.
//
// Each nested list level gets one tab (or `targetStep` spaces). A list block is a run of list
// items; blank lines and indented lines inside it don't end it. Each block gets its own source
// indent step, found from the differences between its indents, so lists indented by 2, 3, or 4
// spaces all map to levels. Bullets `*`, `+`, `•`, and `◦` become `-`.
//
// One change from the script: front matter at the top is skipped, since YAML can't be indented
// with tabs.

export interface ListIndentOptions {
  useTabs: boolean;
  /** How many columns a tab counts as when measuring indents. */
  tabWidth: number;
  /** Spaces per list level. */
  targetStep: number;
  /** The source step used when a block's own step can't be found. */
  defaultSourceStep?: number;
}

const UNORDERED_BULLETS = ['-', '*', '+', '•', '◦'];
const BLOCKQUOTE = /^(?:[ \t]*> ?)+/;
const FENCE = /^[ \t]*(`{3,}|~{3,})(.*)$/;
const MATH_FENCE = '$$';

interface ListItem {
  prefix: string;
  rest: string;
  width: number;
}

function splitBlockquotePrefix(line: string): [prefix: string, rest: string] {
  const prefix = BLOCKQUOTE.exec(line)?.[0] ?? '';
  return [prefix, line.slice(prefix.length)];
}

function indentWidth(indent: string, tabWidth: number): number {
  let width = 0;
  for (const char of indent) width += char === '\t' ? tabWidth : 1;
  return width;
}

function parseListItem(line: string, tabWidth: number): ListItem | null {
  const [prefix, remainder] = splitBlockquotePrefix(line);
  const indent = /^[ \t]*/.exec(remainder)?.[0] ?? '';
  const rest = remainder.slice(indent.length);
  if (!rest) return null;
  const item = { prefix, rest, width: indentWidth(indent, tabWidth) };

  if (UNORDERED_BULLETS.includes(rest[0] ?? '') && /\s/u.test(rest[1] ?? '')) return item;
  let i = 0;
  while (i < rest.length && /[0-9]/.test(rest[i] ?? '')) i++;
  if (i === 0 || i >= rest.length) return null;
  if ((rest[i] === '.' || rest[i] === ')') && /\s/u.test(rest[i + 1] ?? '')) return item;
  return null;
}

function frontmatterEnd(lines: string[]): number {
  if (lines[0]?.trim() !== '---') return -1;
  for (let i = 1; i < lines.length; i++) {
    const trimmed = lines[i]?.trim();
    if (trimmed === '---' || trimmed === '...') return i;
  }
  return -1;
}

/** The list items by line, and the list blocks as lists of line indexes. */
function collectListBlocks(
  lines: string[],
  tabWidth: number,
): [items: Map<number, ListItem>, blocks: number[][]] {
  const items = new Map<number, ListItem>();
  const blocks: number[][] = [];
  let inFence = false;
  let fenceToken = '';
  let inMath = false;
  let current: number[] = [];
  let baseIndent = 0;

  const closeBlock = () => {
    if (current.length > 0) blocks.push(current);
    current = [];
  };

  for (let index = frontmatterEnd(lines) + 1; index < lines.length; index++) {
    const line = lines[index] ?? '';
    let fence = inMath ? null : FENCE.exec(line);
    if (fence) {
      const token = fence[1] ?? '';
      const info = fence[2] ?? '';
      if (!inFence) {
        // A backtick fence can't have backticks in its info string.
        if (token.startsWith('`') && info.includes('`')) {
          fence = null;
        } else {
          inFence = true;
          fenceToken = token;
        }
      } else if (token[0] === fenceToken[0] && token.length >= fenceToken.length && !info.trim()) {
        inFence = false;
        fenceToken = '';
      }
      if (fence) {
        closeBlock();
        continue;
      }
    }
    if (inFence) continue;

    // Display math: lines starting with + or - in it are terms of the formula.
    if (inMath || line.trim().startsWith(MATH_FENCE)) {
      if (line.split(MATH_FENCE).length % 2 === 0) inMath = !inMath;
      closeBlock();
      continue;
    }

    const item = parseListItem(line, tabWidth);
    if (item) {
      items.set(index, item);
      baseIndent = current.length === 0 ? item.width : Math.min(baseIndent, item.width);
      current.push(index);
      continue;
    }
    if (current.length === 0 || !line.trim()) continue;

    const [, remainder] = splitBlockquotePrefix(line);
    const indent = /^[ \t]*/.exec(remainder)?.[0] ?? '';
    if (indentWidth(indent, tabWidth) <= baseIndent) closeBlock();
  }
  closeBlock();
  return [items, blocks];
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/** The indent step a block was written with: its most common indent difference, or their GCD. */
export function inferSourceStep(widths: number[], defaultStep: number): number {
  const unique = [...new Set(widths)].sort((a, b) => a - b);
  const diffs: number[] = [];
  for (let i = 1; i < unique.length; i++) {
    const diff = (unique[i] ?? 0) - (unique[i - 1] ?? 0);
    if (diff > 0) diffs.push(diff);
  }
  if (diffs.length === 0) return defaultStep;
  const counts = new Map<number, number>();
  for (const diff of diffs) counts.set(diff, (counts.get(diff) ?? 0) + 1);
  const [mode] = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0] ?? [0];
  const divisor = diffs.reduce(gcd);
  if (mode >= 2) return mode;
  if (divisor >= 2) return divisor;
  return mode > 0 ? mode : defaultStep;
}

/** The level of each indent width: the smallest is 0, and each larger one is a level or more deeper. */
function relativeLevels(widths: number[], step: number): Map<number, number> {
  const levels = new Map<number, number>();
  const safeStep = step > 0 ? step : 1;
  let previousWidth: number | null = null;
  let previousLevel = 0;
  for (const width of [...new Set(widths)].sort((a, b) => a - b)) {
    if (previousWidth !== null) {
      previousLevel += Math.max(1, Math.floor((width - previousWidth) / safeStep + 0.5));
    }
    levels.set(width, previousLevel);
    previousWidth = width;
  }
  return levels;
}

function normalizeBullet(rest: string): string {
  const marker = rest[0] ?? '';
  if (marker !== '-' && UNORDERED_BULLETS.includes(marker) && /\s/u.test(rest[1] ?? '')) {
    return `-${rest.slice(1)}`;
  }
  return rest;
}

function renderIndent(level: number, options: ListIndentOptions): string {
  const spaces = level * options.targetStep;
  if (!options.useTabs || options.tabWidth <= 0) return ' '.repeat(spaces);
  return '\t'.repeat(Math.floor(spaces / options.tabWidth)) + ' '.repeat(spaces % options.tabWidth);
}

/** Re-indent the list items of a file's lines (without line breaks). */
export function normalizeListIndents(lines: string[], options: ListIndentOptions): string[] {
  const [items, blocks] = collectListBlocks(lines, options.tabWidth);
  const out = [...lines];
  for (const block of blocks) {
    const blockItems = block.map((index) => items.get(index)).filter((item) => item !== undefined);
    const widths = blockItems.map((item) => item.width);
    const levels = relativeLevels(widths, inferSourceStep(widths, options.defaultSourceStep ?? 2));
    for (const index of block) {
      const item = items.get(index);
      if (!item) continue;
      const indent = renderIndent(levels.get(item.width) ?? 0, options);
      out[index] = `${item.prefix}${indent}${normalizeBullet(item.rest)}`;
    }
  }
  return out;
}

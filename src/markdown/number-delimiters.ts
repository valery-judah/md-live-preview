// A TypeScript port of normalize_number_delimiters.py from the Obsidian vault's _scripts folder.
//
// The delimiter after a leading list or heading number, compound forms like `1.2` included,
// becomes a single `.` with one space after it: `1) a`, `1: a`, `1.) a`, `1- a` and `1.  a` all
// become `1. a`. Only real markers change: each part of the number has at most three digits, the
// delimiter is a run of `.`, `)` and `:` or a single `-`, and whitespace follows it. Dates,
// times, amounts, percentages, LaTeX, code blocks, display math, and front matter are left alone.

const BLOCKQUOTE = /^(?:[ \t]*> ?)+/;
const FENCE = /^[ \t]*(`{3,}|~{3,})(.*)$/;
const MATH_FENCE = '$$';
const HEADING = /^\s{0,3}(#{1,6})\s+(.*)$/su;
const NUMBER = /^[0-9]{1,3}(?:\.[0-9]{1,3})*/;
const DELIMITER = /(?:[.):]+|-)(?=[ \t])/y;
const FORMAT_CHARS = new Set(['*', '_', '`']);

function splitBlockquotePrefix(line: string): [prefix: string, rest: string] {
  const prefix = BLOCKQUOTE.exec(line)?.[0] ?? '';
  return [prefix, line.slice(prefix.length)];
}

/** `1) text` becomes `1. text`; returns null when the text doesn't start with a number marker. */
function normalizeNumberContent(text: string): string | null {
  const number = NUMBER.exec(text)?.[0];
  if (!number) return null;
  DELIMITER.lastIndex = number.length;
  const delimiter = DELIMITER.exec(text)?.[0];
  if (!delimiter) return null;

  let contentStart = number.length + delimiter.length;
  while (contentStart < text.length && /\s/u.test(text[contentStart] ?? '')) contentStart++;
  let check = contentStart;
  while (check < text.length && FORMAT_CHARS.has(text[check] ?? '')) check++;
  const first = text[check] ?? '';
  if (!/[\p{L}\p{N}]/u.test(first)) return null;
  // `2- 3 times` is a range, not a list marker.
  if (delimiter === '-' && !/\p{L}/u.test(first)) return null;
  return `${number}. ${text.slice(contentStart)}`;
}

export function normalizeListLine(line: string): string | null {
  const [prefix, rest] = splitBlockquotePrefix(line);
  const indent = /^[ \t]*/.exec(rest)?.[0] ?? '';
  const normalized = normalizeNumberContent(rest.slice(indent.length));
  return normalized === null ? null : `${prefix}${indent}${normalized}`;
}

export function normalizeHeadingLine(line: string): string | null {
  const [prefix, rest] = splitBlockquotePrefix(line);
  const match = HEADING.exec(rest);
  if (!match) return null;
  const normalized = normalizeNumberContent(match[2] ?? '');
  return normalized === null ? null : `${prefix}${match[1]} ${normalized}`;
}

/** The index of the line that closes front matter starting on the first line, or -1. */
function findFrontmatterEnd(lines: string[]): number {
  if (lines[0]?.trim() !== '---') return -1;
  for (let i = 1; i < lines.length; i++) {
    const trimmed = lines[i]?.trim();
    if (trimmed === '---' || trimmed === '...') return i;
  }
  return -1;
}

/** Normalize the number delimiters of a file's lines (without line breaks). */
export function normalizeNumberDelimiters(lines: string[]): string[] {
  const frontmatterEnd = findFrontmatterEnd(lines);
  let inFence = false;
  let fenceToken = '';
  let inMath = false;

  return lines.map((line, index) => {
    if (index <= frontmatterEnd) return line;

    let fence = inMath ? null : FENCE.exec(line);
    if (fence) {
      const token = fence[1] ?? '';
      const info = fence[2] ?? '';
      if (!inFence) {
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
      if (fence) return line;
    }
    if (inFence) return line;

    if (inMath || line.trim().startsWith(MATH_FENCE)) {
      if (line.split(MATH_FENCE).length % 2 === 0) inMath = !inMath;
      return line;
    }

    return normalizeHeadingLine(line) ?? normalizeListLine(line) ?? line;
  });
}

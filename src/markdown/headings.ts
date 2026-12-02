// The headings of a Markdown file, for the Outline view. It uses the same parser and extensions
// as the editor, so the outline lists exactly the lines the editor shows as headings.

import type { SyntaxNode } from '@lezer/common';
import { GFM, parser } from '@lezer/markdown';
import { Frontmatter, Highlight, WikiLink } from './markdown-extensions';

export interface Heading {
  /** 1 to 6. */
  level: number;
  /** The heading text without Markdown marks, as the editor shows it. */
  text: string;
  /** The heading's first line, counted from 0. */
  line: number;
}

export interface OutlineItem {
  heading: Heading;
  /** The heading's position in the list of all headings. */
  index: number;
  /**
   * Built from the texts of the heading and its parents, so it stays the same when other
   * headings change. The Outline view uses it to keep collapsed sections collapsed.
   */
  id: string;
  parent: OutlineItem | undefined;
  children: OutlineItem[];
}

const markdownParser = parser.configure([GFM, WikiLink, Highlight, Frontmatter]);

const HEADING_NODE = /^(?:ATX|Setext)Heading([1-6])$/;

/** Parts of a heading that aren't shown as text: marks, link targets, HTML tags. */
const HIDDEN_NODES = new Set([
  'HeaderMark',
  'EmphasisMark',
  'CodeMark',
  'StrikethroughMark',
  'HighlightMark',
  'LinkMark',
  'LinkTitle',
  'LinkLabel',
  'HTMLTag',
]);

/**
 * The headings of a Markdown file, in order. Only headings at the top level count: headings in
 * quotes, callouts, and lists aren't listed. Headings with no text are left out.
 */
export function findHeadings(text: string): Heading[] {
  // VS Code counts "\r\n", "\r", and "\n" as line breaks; the parser counts only "\n".
  const source = text.replace(/\r\n?/g, '\n');
  const tree = markdownParser.parse(source);
  const headings: Heading[] = [];
  let line = 0;
  let counted = 0;
  for (let node = tree.topNode.firstChild; node; node = node.nextSibling) {
    const level = HEADING_NODE.exec(node.name)?.[1];
    if (!level) continue;
    line += countLineBreaks(source, counted, node.from);
    counted = node.from;
    const headingText = textOf(node, source);
    if (headingText) headings.push({ level: Number(level), text: headingText, line });
  }
  return headings;
}

function countLineBreaks(text: string, from: number, to: number): number {
  let count = 0;
  for (let i = text.indexOf('\n', from); i >= 0 && i < to; i = text.indexOf('\n', i + 1)) count++;
  return count;
}

/** The text of a heading as it reads: `## **Bold** [link](url)` reads "Bold link". */
function textOf(heading: SyntaxNode, source: string): string {
  let out = '';
  let pos = heading.from;
  const skip = (from: number, to: number) => {
    out += source.slice(pos, from);
    pos = to;
  };
  const walk = (node: SyntaxNode) => {
    for (let child = node.firstChild; child; child = child.nextSibling) {
      const inLink = node.name === 'Link' || node.name === 'Image';
      if (HIDDEN_NODES.has(child.name) || (child.name === 'URL' && inLink)) {
        skip(child.from, child.to);
      } else if (child.name === 'Escape') {
        // `\*` reads as `*`.
        skip(child.from, child.from + 1);
      } else if (child.name === 'WikiLink' || child.name === 'WikiEmbed') {
        // `[[Note|alias]]` reads as the alias, `[[Note]]` as the note name.
        const inner = source.slice(child.firstChild?.to ?? child.from, child.lastChild?.from);
        const pipe = inner.indexOf('|');
        skip(child.from, child.to);
        out += pipe >= 0 ? inner.slice(pipe + 1) : inner;
      } else {
        walk(child);
      }
    }
  };
  walk(heading);
  out += source.slice(pos, heading.to);
  return out.replace(/\s+/g, ' ').trim();
}

/** Nest the headings by level: each heading holds the deeper headings that follow it. */
export function buildOutline(headings: readonly Heading[]): OutlineItem[] {
  const roots: OutlineItem[] = [];
  const stack: OutlineItem[] = [];
  // How many times each id has been used, to tell apart headings with the same text.
  const used = new Map<string, number>();
  headings.forEach((heading, index) => {
    while ((stack.at(-1)?.heading.level ?? 0) >= heading.level) stack.pop();
    const parent = stack.at(-1);
    // Heading texts have no line breaks or tabs (whitespace is collapsed), so these separators
    // can't appear in a text.
    const base = `${parent ? `${parent.id}\n` : ''}${heading.text}`;
    const count = (used.get(base) ?? 0) + 1;
    used.set(base, count);
    const item: OutlineItem = {
      heading,
      index,
      id: count > 1 ? `${base}\t${count}` : base,
      parent,
      children: [],
    };
    (parent ? parent.children : roots).push(item);
    stack.push(item);
  });
  return roots;
}

/** The index of the heading whose section holds `line`, or -1 when `line` is above all headings. */
export function headingAtLine(headings: readonly Heading[], line: number): number {
  let found = -1;
  for (const [index, heading] of headings.entries()) {
    if (heading.line > line) break;
    found = index;
  }
  return found;
}

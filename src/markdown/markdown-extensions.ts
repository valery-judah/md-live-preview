// Parser extensions for Obsidian syntax that standard Markdown doesn't have:
// [[wikilinks]], ![[embeds]], ==highlights== and YAML frontmatter.

import { Tag, tags as t } from '@lezer/highlight';
import type { BlockContext, InlineContext, Line, MarkdownConfig } from '@lezer/markdown';

export const highlightTag = Tag.define();

let Punctuation = /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~\xA1‐-‧]/;
try {
  Punctuation = /[\p{S}|\p{P}]/u;
} catch {
  // Older engines without Unicode property escapes keep the ASCII version.
}

const CH_BANG = 33;
const CH_EQUALS = 61;
const CH_OPEN = 91;
const CH_CLOSE = 93;
const CH_NEWLINE = 10;

/** `[[Note]]`, `[[Note|alias]]`, `![[image.png]]` */
export const WikiLink: MarkdownConfig = {
  defineNodes: [
    { name: 'WikiLink', style: t.link },
    { name: 'WikiEmbed', style: t.link },
    { name: 'WikiLinkMark', style: t.processingInstruction },
  ],
  parseInline: [
    {
      name: 'WikiLink',
      before: 'Link',
      parse(cx: InlineContext, next: number, pos: number) {
        const embed = next === CH_BANG;
        const open = embed ? pos + 1 : pos;
        if (cx.char(open) !== CH_OPEN || cx.char(open + 1) !== CH_OPEN) return -1;
        const contentStart = open + 2;
        for (let i = contentStart; i < cx.end - 1; i++) {
          const ch = cx.char(i);
          if (ch === CH_NEWLINE) return -1;
          if (ch === CH_CLOSE && cx.char(i + 1) === CH_CLOSE) {
            if (i === contentStart) return -1;
            return cx.addElement(
              cx.elt(embed ? 'WikiEmbed' : 'WikiLink', pos, i + 2, [
                cx.elt('WikiLinkMark', pos, contentStart),
                cx.elt('WikiLinkMark', i, i + 2),
              ]),
            );
          }
        }
        return -1;
      },
    },
  ],
};

const HighlightDelim = { resolve: 'Highlight', mark: 'HighlightMark' };

/** `==highlighted text==` (works the same way as ~~strikethrough~~). */
export const Highlight: MarkdownConfig = {
  defineNodes: [
    { name: 'Highlight', style: { 'Highlight/...': highlightTag } },
    { name: 'HighlightMark', style: t.processingInstruction },
  ],
  parseInline: [
    {
      name: 'Highlight',
      after: 'Emphasis',
      parse(cx: InlineContext, next: number, pos: number) {
        if (next !== CH_EQUALS || cx.char(pos + 1) !== CH_EQUALS || cx.char(pos + 2) === CH_EQUALS)
          return -1;
        const before = cx.slice(pos - 1, pos);
        const after = cx.slice(pos + 2, pos + 3);
        const sBefore = /\s|^$/.test(before);
        const sAfter = /\s|^$/.test(after);
        const pBefore = Punctuation.test(before);
        const pAfter = Punctuation.test(after);
        return cx.addDelimiter(
          HighlightDelim,
          pos,
          pos + 2,
          !sAfter && (!pAfter || sBefore || pBefore),
          !sBefore && (!pBefore || sAfter || pAfter),
        );
      },
    },
  ],
};

/** YAML frontmatter between `---` lines at the very top of the file. */
export const Frontmatter: MarkdownConfig = {
  defineNodes: [
    { name: 'Frontmatter', block: true, style: { 'Frontmatter/...': t.meta } },
    { name: 'FrontmatterMark', style: t.processingInstruction },
  ],
  parseBlock: [
    {
      name: 'Frontmatter',
      before: 'HorizontalRule',
      parse(cx: BlockContext, line: Line) {
        if (cx.lineStart !== 0 || !/^---\s*$/.test(line.text)) return false;
        const marks = [cx.elt('FrontmatterMark', 0, 3)];
        let end = line.text.length;
        while (cx.nextLine()) {
          end = cx.lineStart + line.text.length;
          if (/^(---|\.\.\.)\s*$/.test(line.text)) {
            marks.push(cx.elt('FrontmatterMark', cx.lineStart, cx.lineStart + 3));
            cx.nextLine();
            break;
          }
        }
        cx.addElement(cx.elt('Frontmatter', 0, end, marks));
        return true;
      },
    },
  ],
};

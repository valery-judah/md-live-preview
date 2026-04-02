import { describe, expect, it } from 'vitest';
import { buildOutline, findHeadings, headingAtLine } from '../../src/markdown/headings';

describe('findHeadings', () => {
  it('finds # headings and underlined headings with their lines', () => {
    const text = ['# One', '', 'Text', '', 'Two', '===', '', '## Three ##', 'Four', '---'].join(
      '\n',
    );
    expect(findHeadings(text)).toEqual([
      { level: 1, text: 'One', line: 0 },
      { level: 1, text: 'Two', line: 4 },
      { level: 2, text: 'Three', line: 7 },
      { level: 2, text: 'Four', line: 8 },
    ]);
  });

  it('shows the text without Markdown marks', () => {
    const lines = [
      '# **Bold** and *italic* `code`',
      '## A [link](https://example.com "title") and ![image](a.png)',
      '## [[Note]] and [[Other note|alias]]',
      '## ==marked== ~~struck~~ <b>tag</b> \\*stars\\*',
      '## https://example.com and <https://example.org>',
    ];
    expect(findHeadings(lines.join('\n')).map((h) => h.text)).toEqual([
      'Bold and italic code',
      'A link and image',
      'Note and alias',
      'marked struck tag *stars*',
      'https://example.com and https://example.org',
    ]);
  });

  it('skips code blocks, frontmatter, quotes, and empty headings', () => {
    const text = [
      '---',
      'title: Not a heading',
      '---',
      '```',
      '# Not a heading',
      '```',
      '> # Not listed',
      '#',
      '# Listed',
    ].join('\n');
    expect(findHeadings(text)).toEqual([{ level: 1, text: 'Listed', line: 8 }]);
  });

  it('counts lines the way VS Code does with CRLF and CR line breaks', () => {
    expect(findHeadings('a\r\n\r\n# One\r## Two')).toEqual([
      { level: 1, text: 'One', line: 2 },
      { level: 2, text: 'Two', line: 3 },
    ]);
  });
});

describe('buildOutline', () => {
  const headings = findHeadings(
    ['# A', '### A.1', '## A.2', '#### A.2.1', '# B', '## Same', '## Same'].join('\n'),
  );
  const outline = buildOutline(headings);

  it('nests each heading under the closest heading of a higher level', () => {
    const shape = (items: ReturnType<typeof buildOutline>): unknown[] =>
      items.map((i) => (i.children.length ? [i.heading.text, shape(i.children)] : i.heading.text));
    expect(shape(outline)).toEqual([
      ['A', ['A.1', ['A.2', ['A.2.1']]]],
      ['B', ['Same', 'Same']],
    ]);
    expect(outline[0]?.children[1]?.children[0]?.parent?.heading.text).toBe('A.2');
  });

  it('gives every item its own id, made from its own and its parents’ texts', () => {
    const ids: string[] = [];
    const collect = (items: ReturnType<typeof buildOutline>) => {
      for (const item of items) {
        ids.push(item.id);
        collect(item.children);
      }
    };
    collect(outline);
    expect(new Set(ids).size).toBe(headings.length);
    expect(outline[1]?.children.map((i) => i.id)).toEqual(['B\nSame', 'B\nSame\t2']);
  });

  it('keeps ids when a heading elsewhere changes', () => {
    const edited = buildOutline(
      findHeadings(['# A', '### Changed', '## A.2', '#### A.2.1'].join('\n')),
    );
    expect(edited[0]?.children[1]?.children[0]?.id).toBe(outline[0]?.children[1]?.children[0]?.id);
  });
});

describe('headingAtLine', () => {
  const headings = findHeadings(['intro', '# One', 'text', '## Two', 'text'].join('\n'));

  it('finds the heading whose section holds the line', () => {
    expect(headingAtLine(headings, 0)).toBe(-1);
    expect(headingAtLine(headings, 1)).toBe(0);
    expect(headingAtLine(headings, 2)).toBe(0);
    expect(headingAtLine(headings, 3)).toBe(1);
    expect(headingAtLine(headings, 99)).toBe(1);
  });
});

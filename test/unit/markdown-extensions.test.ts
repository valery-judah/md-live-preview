import { GFM, parser } from '@lezer/markdown';
import { describe, expect, it } from 'vitest';
import { Frontmatter, Highlight, WikiLink } from '../../src/markdown/markdown-extensions';

const markdown = parser.configure([GFM, WikiLink, Highlight, Frontmatter]);

/** The nodes named `name`, as the text they cover. */
function nodes(source: string, name: string): string[] {
  const found: string[] = [];
  markdown.parse(source).iterate({
    enter(node) {
      if (node.name === name) found.push(source.slice(node.from, node.to));
    },
  });
  return found;
}

describe('WikiLink', () => {
  it('parses links and aliases', () => {
    expect(nodes('See [[Note]] and [[Other|alias]].', 'WikiLink')).toEqual([
      '[[Note]]',
      '[[Other|alias]]',
    ]);
  });

  it('parses embeds separately from links', () => {
    const source = 'Image: ![[photo.png|200]]';
    expect(nodes(source, 'WikiEmbed')).toEqual(['![[photo.png|200]]']);
    expect(nodes(source, 'WikiLink')).toEqual([]);
  });

  it('leaves normal links and empty or unclosed brackets alone', () => {
    expect(nodes('[text](url) [[]] [[open', 'WikiLink')).toEqual([]);
    expect(nodes('[text](url)', 'Link')).toEqual(['[text](url)']);
  });
});

describe('Highlight', () => {
  it('parses ==text==', () => {
    expect(nodes('Some ==marked text== here', 'Highlight')).toEqual(['==marked text==']);
  });

  it('ignores == used as an operator', () => {
    expect(nodes('if a == b then', 'Highlight')).toEqual([]);
  });
});

describe('Frontmatter', () => {
  it('parses YAML at the top of the file', () => {
    const source = '---\ntitle: x\n---\n\n# Heading\n';
    expect(nodes(source, 'Frontmatter')).toEqual(['---\ntitle: x\n---']);
    expect(nodes(source, 'ATXHeading1')).toEqual(['# Heading']);
  });

  it('treats --- elsewhere as a horizontal rule', () => {
    const source = 'Text\n\n---\n';
    expect(nodes(source, 'Frontmatter')).toEqual([]);
    expect(nodes(source, 'HorizontalRule')).toEqual(['---']);
  });
});

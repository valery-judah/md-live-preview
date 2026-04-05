import { describe, expect, it } from 'vitest';
import { cellHtml } from '../../src/webview/cell-html';

const urlLink = (href: string, text: string) =>
  `<span class="cm-lp-link cm-link cm-lp-rendered" data-href="${href}" data-kind="url">${text}</span>`;
const wikiLink = (href: string, text: string) =>
  `<span class="cm-lp-link cm-hmd-internal-link cm-lp-rendered" data-href="${href}" data-kind="wiki">${text}</span>`;

describe('cellHtml', () => {
  it('renders formatting', () => {
    expect(cellHtml('**bold** and `code`')).toBe('<strong>bold</strong> and <code>code</code>');
  });

  it('renders links as the editor marks them, with the address as written', () => {
    expect(cellHtml('[VS Code](https://code.visualstudio.com)')).toBe(
      urlLink('https://code.visualstudio.com', 'VS Code'),
    );
    expect(cellHtml('[the note](Another%20note.md)')).toBe(
      urlLink('Another%20note.md', 'the note'),
    );
    expect(cellHtml('[below](#images)')).toBe(urlLink('#images', 'below'));
    expect(cellHtml('[**bold** link](a.md)')).toBe(urlLink('a.md', '<strong>bold</strong> link'));
  });

  it('renders bare addresses as links', () => {
    expect(cellHtml('see https://example.com')).toBe(
      `see ${urlLink('https://example.com', 'https://example.com')}`,
    );
    expect(cellHtml('<https://obsidian.md>')).toBe(
      urlLink('https://obsidian.md', 'https://obsidian.md'),
    );
  });

  it('renders wikilinks with their alias', () => {
    expect(cellHtml('[[Another note]]')).toBe(wikiLink('Another note', 'Another note'));
    expect(cellHtml('[[Another note#Part]]')).toBe(
      wikiLink('Another note#Part', 'Another note#Part'),
    );
    expect(cellHtml('[[Another note\\|an alias]]')).toBe(wikiLink('Another note', 'an alias'));
    expect(cellHtml('go to [[Note|there]] now')).toBe(`go to ${wikiLink('Note', 'there')} now`);
  });

  it('renders an embed of a note as a link to it', () => {
    expect(cellHtml('![[Another note]]')).toBe(wikiLink('Another note', 'Another note'));
  });

  it('renders images as placeholders for the image, with their size', () => {
    expect(cellHtml('![Diagram\\|120](diagram.svg)')).toBe(
      '<span class="cm-lp-cell-image" data-target="diagram.svg" data-kind="path" data-alt="Diagram" data-width="120"></span>',
    );
    expect(cellHtml('![](a b.png)')).toBe('![](a b.png)');
    expect(cellHtml('![](<a b.png>)')).toBe(
      '<span class="cm-lp-cell-image" data-target="a b.png" data-kind="path" data-alt=""></span>',
    );
    expect(cellHtml('![[diagram.svg\\|200]]')).toBe(
      '<span class="cm-lp-cell-image" data-target="diagram.svg" data-kind="wiki" data-alt="diagram.svg" data-width="200"></span>',
    );
    expect(cellHtml('![[photo.png]]')).toBe(
      '<span class="cm-lp-cell-image" data-target="photo.png" data-kind="wiki" data-alt="photo.png"></span>',
    );
  });

  it('renders highlights', () => {
    expect(cellHtml('==marked== text')).toBe('<mark class="cm-highlight">marked</mark> text');
    expect(cellHtml('a ==**bold** mark== b')).toBe(
      'a <mark class="cm-highlight"><strong>bold</strong> mark</mark> b',
    );
    expect(cellHtml('==not closed')).toBe('==not closed');
    expect(cellHtml('a == b == c')).toBe('a == b == c');
    expect(cellHtml('`==code==`')).toBe('<code>==code==</code>');
  });

  it('leaves text that is not a wikilink', () => {
    expect(cellHtml('[[]]')).toBe('[[]]');
    expect(cellHtml('[[open')).toBe('[[open');
  });

  it('escapes the text and the address', () => {
    expect(cellHtml('[[a <b> & "c"]]')).toBe(
      wikiLink('a &lt;b&gt; &amp; &quot;c&quot;', 'a &lt;b&gt; &amp; &quot;c&quot;'),
    );
    expect(cellHtml('<b>bold</b>')).toBe('&lt;b&gt;bold&lt;/b&gt;');
  });

  it("doesn't link unsafe addresses", () => {
    expect(cellHtml('[x](javascript:alert(1))')).toBe('[x](javascript:alert(1))');
  });

  it('reads an escaped pipe as a pipe, in code too', () => {
    expect(cellHtml('a \\| b `c \\| d`')).toBe('a | b <code>c | d</code>');
  });

  it('breaks lines at <br>', () => {
    expect(cellHtml('one<br>two<br/>three')).toBe('one<br>two<br>three');
  });
});

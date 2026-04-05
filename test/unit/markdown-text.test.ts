import { describe, expect, it } from 'vitest';
import {
  escapeTableCellInput,
  headingSlug,
  headingText,
  isImagePath,
  normalizeHref,
  parseAltSize,
  parseCallout,
  parseWikiLink,
  tableAlignment,
  tableRowCells,
} from '../../src/webview/markdown-text';

describe('parseAltSize', () => {
  it('reads a width after a pipe', () => {
    expect(parseAltSize('logo|200')).toEqual({ alt: 'logo', width: '200' });
    expect(parseAltSize('logo|200x100')).toEqual({ alt: 'logo', width: '200' });
  });

  it('reads a width after an escaped pipe, as in a table', () => {
    expect(parseAltSize('logo\\|200')).toEqual({ alt: 'logo', width: '200' });
  });

  it('reads a width given alone', () => {
    expect(parseAltSize('300')).toEqual({ alt: '', width: '300' });
  });

  it('keeps alt text that only ends in a number', () => {
    expect(parseAltSize('Figure 1')).toEqual({ alt: 'Figure 1', width: null });
  });
});

describe('parseWikiLink', () => {
  it('splits the target and the alias', () => {
    expect(parseWikiLink('Note')).toEqual({ target: 'Note', aliasStart: -1, width: null });
    expect(parseWikiLink('Note#Part|shown text')).toEqual({
      target: 'Note#Part',
      aliasStart: 10,
      width: null,
    });
  });

  it('reads an image size from the alias', () => {
    expect(parseWikiLink('photo.png|250').width).toBe('250');
  });

  it('reads an escaped pipe, as in a table, before the alias', () => {
    expect(parseWikiLink('Note\\|shown text')).toEqual({
      target: 'Note',
      aliasStart: 6,
      width: null,
    });
  });
});

describe('isImagePath', () => {
  it('matches image extensions, ignoring a #fragment', () => {
    expect(isImagePath('photo.PNG')).toBe(true);
    expect(isImagePath('a/b.webp#x')).toBe(true);
    expect(isImagePath('Note')).toBe(false);
    expect(isImagePath('notes.md')).toBe(false);
  });
});

describe('parseCallout', () => {
  it('uses the type as the label when there is no title', () => {
    const line = '> [!note]';
    const callout = parseCallout(line);
    expect(callout).toMatchObject({ type: 'note', color: 'blue', label: 'Note' });
    expect(line.slice(callout?.labelFrom, callout?.labelTo)).toBe('[!note]');
  });

  it('keeps a custom title and hides only the marker', () => {
    const line = '> [!WARNING]- Careful here';
    const callout = parseCallout(line);
    expect(callout).toMatchObject({ type: 'warning', color: 'orange', label: '' });
    expect(line.slice(callout?.labelFrom, callout?.labelTo)).toBe('[!WARNING]- ');
  });

  it('ignores plain quotes', () => {
    expect(parseCallout('> just a quote')).toBeNull();
  });
});

describe('tableRowCells', () => {
  const texts = (row: string) => tableRowCells(row).map((c) => row.slice(c.from, c.to));

  it('finds the text of each cell, without the spaces around it', () => {
    expect(texts('| **Bold** text | yes | `code` |')).toEqual(['**Bold** text', 'yes', '`code`']);
  });

  it('works without the outer pipes and skips escaped pipes', () => {
    expect(texts('a \\| b | c')).toEqual(['a \\| b', 'c']);
    expect(texts('| a | b')).toEqual(['a', 'b']);
    expect(texts('a | b |')).toEqual(['a', 'b']);
  });

  it('puts the place of an empty cell after one space', () => {
    const row = '| a |   || b |';
    const [, empty, tight] = tableRowCells(row);
    expect(empty).toEqual({ from: 6, to: 6, spanFrom: 5, spanTo: 8 });
    expect(tight).toEqual({ from: 9, to: 9, spanFrom: 9, spanTo: 9 });
  });

  it('gives the span between the pipes', () => {
    const [first, second] = tableRowCells('| ab | c |');
    expect(first).toMatchObject({ spanFrom: 1, spanTo: 5 });
    expect(second).toMatchObject({ spanFrom: 6, spanTo: 9 });
  });
});

describe('tableAlignment', () => {
  it('reads the colons of a delimiter cell', () => {
    expect(tableAlignment(' --- ')).toBeNull();
    expect(tableAlignment(':--')).toBe('left');
    expect(tableAlignment(' :-: ')).toBe('center');
    expect(tableAlignment('--:')).toBe('right');
  });
});

describe('escapeTableCellInput', () => {
  it('escapes pipes and turns line breaks into <br>', () => {
    expect(escapeTableCellInput('a|b', '')).toBe('a\\|b');
    expect(escapeTableCellInput('one\ntwo\r\nthree', '')).toBe('one<br>two<br>three');
  });

  it('leaves pipes that are already escaped', () => {
    expect(escapeTableCellInput('|', 'x\\')).toBe('|');
    expect(escapeTableCellInput('\\|', '')).toBe('\\|');
    expect(escapeTableCellInput('|', 'x\\\\')).toBe('\\|');
  });
});

describe('headings', () => {
  it('strips the # marks', () => {
    expect(headingText('## My Title ##')).toBe('My Title');
  });

  it('makes anchors like GitHub', () => {
    expect(headingSlug('My Title!')).toBe('my-title');
    expect(headingSlug('Привет мир')).toBe('привет-мир');
  });
});

describe('normalizeHref', () => {
  it('adds the missing scheme', () => {
    expect(normalizeHref('www.example.com')).toBe('https://www.example.com');
    expect(normalizeHref('me@example.com')).toBe('mailto:me@example.com');
  });

  it('keeps other links as written, without angle brackets', () => {
    expect(normalizeHref('<docs/a b.md>')).toBe('docs/a b.md');
    expect(normalizeHref('https://x.dev')).toBe('https://x.dev');
  });
});

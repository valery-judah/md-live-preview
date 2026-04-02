import { describe, expect, it } from 'vitest';
import {
  headingSlug,
  headingText,
  isImagePath,
  normalizeHref,
  parseAltSize,
  parseCallout,
  parseWikiLink,
  tableCellOffset,
} from '../../src/webview/markdown-text';

describe('parseAltSize', () => {
  it('reads a width after a pipe', () => {
    expect(parseAltSize('logo|200')).toEqual({ alt: 'logo', width: '200' });
    expect(parseAltSize('logo|200x100')).toEqual({ alt: 'logo', width: '200' });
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

describe('tableCellOffset', () => {
  const row = '| **Bold** text | yes | `code` |';

  it('finds the start of each cell', () => {
    expect(row.slice(tableCellOffset(row, 0))).toMatch(/^\*\*Bold/);
    expect(row.slice(tableCellOffset(row, 1))).toMatch(/^yes/);
    expect(row.slice(tableCellOffset(row, 2))).toMatch(/^`code`/);
  });

  it('works without a leading pipe and skips escaped pipes', () => {
    const plain = 'a \\| b | c';
    expect(plain.slice(tableCellOffset(plain, 0))).toBe(plain);
    expect(plain.slice(tableCellOffset(plain, 1))).toBe('c');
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

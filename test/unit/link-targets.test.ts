import { describe, expect, it } from 'vitest';
import {
  escapeGlob,
  isExternalLink,
  linkPath,
  wikiFileNames,
  wikiName,
} from '../../src/extension/link-targets';

describe('isExternalLink', () => {
  it('is true for web and mail links', () => {
    expect(isExternalLink('https://example.com')).toBe(true);
    expect(isExternalLink('mailto:me@example.com')).toBe(true);
  });

  it('is false for files', () => {
    expect(isExternalLink('notes/a.md')).toBe(false);
    expect(isExternalLink('file:///tmp/a.md')).toBe(false);
    // A Windows drive letter is a path, not a scheme.
    expect(isExternalLink('C:\\notes\\a.md')).toBe(false);
  });
});

describe('linkPath', () => {
  it('removes brackets, the heading, and URL encoding', () => {
    expect(linkPath('<my notes/a b.md>')).toBe('my notes/a b.md');
    expect(linkPath('docs/My%20File.md#part')).toBe('docs/My File.md');
    expect(linkPath('a.md?x=1')).toBe('a.md');
  });

  it('keeps text that is not valid URL encoding', () => {
    expect(linkPath('100%.md')).toBe('100%.md');
  });
});

describe('wikilinks', () => {
  it('takes the note name from the target', () => {
    expect(wikiName('Folder/Note#Heading|alias')).toBe('Folder/Note');
    expect(wikiName('  Note  ')).toBe('Note');
  });

  it('tries the .md file first', () => {
    expect(wikiFileNames('Note')).toEqual(['Note.md', 'Note']);
    expect(wikiFileNames('Note.md')).toEqual(['Note.md']);
    expect(wikiFileNames('photo.png')).toEqual(['photo.png.md', 'photo.png']);
  });

  it('escapes glob characters', () => {
    expect(escapeGlob('a[1]*.md')).toBe('a[[]1[]][*].md');
  });
});

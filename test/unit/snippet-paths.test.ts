import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  mergeSnippetEntries,
  resolveSnippetPath,
  snippetEntries,
  withTilde,
} from '../../src/extension/snippet-paths';

const home = resolve('/home/me');
const folder = resolve('/work/notes');

describe('snippetEntries', () => {
  it('keeps non-empty strings once', () => {
    expect(snippetEntries([' a.css ', 'a.css', '', 3, null, 'b.css'])).toEqual(['a.css', 'b.css']);
    expect(snippetEntries('a.css')).toEqual([]);
    expect(snippetEntries(undefined)).toEqual([]);
  });
});

describe('resolveSnippetPath', () => {
  it('finds absolute, home, and workspace paths', () => {
    expect(resolveSnippetPath(resolve('/etc/x.css'), home, folder)).toBe(resolve('/etc/x.css'));
    expect(resolveSnippetPath('~/snippets/a.css', home, folder)).toBe(join(home, 'snippets/a.css'));
    expect(resolveSnippetPath('styles/../a.css', home, folder)).toBe(join(folder, 'a.css'));
  });

  it('skips relative paths without a workspace folder, and files that aren’t CSS', () => {
    expect(resolveSnippetPath('a.css', home, undefined)).toBeUndefined();
    expect(resolveSnippetPath('~/.ssh/id_rsa', home, folder)).toBeUndefined();
    expect(resolveSnippetPath('~/A.CSS', home, folder)).toBe(join(home, 'A.CSS'));
  });
});

describe('withTilde', () => {
  it('writes paths in the home folder with ~', () => {
    expect(withTilde(join(home, 'notes', 'a.css'), home)).toBe('~/notes/a.css');
    expect(withTilde(resolve('/etc/a.css'), home)).toBe(resolve('/etc/a.css'));
  });
});

describe('mergeSnippetEntries', () => {
  const snippets = join(home, 'notes', '.obsidian', 'snippets');

  it('replaces the vault’s snippets and keeps the others', () => {
    const existing = ['~/notes/.obsidian/snippets/old.css', '~/other.css', 'workspace.css'];
    const files = [join(snippets, 'a.css'), join(snippets, 'b.css')];
    expect(mergeSnippetEntries(existing, snippets, files, home)).toEqual([
      '~/other.css',
      'workspace.css',
      '~/notes/.obsidian/snippets/a.css',
      '~/notes/.obsidian/snippets/b.css',
    ]);
  });
});

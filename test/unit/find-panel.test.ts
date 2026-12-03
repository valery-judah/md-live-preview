import { SearchQuery } from '@codemirror/search';
import { EditorSelection, EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { matchCount } from '../../src/webview/find-panel';

function count(doc: string, search: string, from = 0, to = from, regexp = false) {
  const state = EditorState.create({ doc, selection: EditorSelection.single(from, to) });
  return matchCount(state, new SearchQuery({ search, regexp }));
}

describe('matchCount', () => {
  it('shows nothing without a search', () => {
    expect(count('one two', '')).toBe('');
  });

  it('shows nothing for a regular expression that is not valid', () => {
    expect(count('one two', 'o(', 0, 0, true)).toBe('');
  });

  it('says when nothing matches', () => {
    expect(count('one two', 'three')).toBe('No results');
  });

  it('counts the matches and finds the one that is selected', () => {
    expect(count('a b a b a', 'a', 4, 5)).toBe('2 of 3');
  });

  it('shows a question mark when the selection is not a match', () => {
    expect(count('a b a b a', 'a', 1)).toBe('? of 3');
  });

  it('stops counting past 1000 matches', () => {
    expect(count('x'.repeat(1500), 'x', 0, 1)).toBe('1 of 1000+');
  });
});

import { describe, expect, it } from 'vitest';
import { applyChanges, lineChanges } from '../../src/markdown/line-diff';

describe('lineChanges', () => {
  it('changes only the lines that differ', () => {
    const before = 'a\nb\nc\nd\n';
    const after = 'a\nB\nc\n\nd\n';
    expect(lineChanges(before, after)).toEqual([
      { from: 2, to: 3, insert: 'B' },
      { from: 6, to: 6, insert: '\n' },
    ]);
  });

  it('changes only the characters that differ in a line that reads the same', () => {
    const before = 'Intro\n* first\n  * nested\n';
    const after = 'Intro\n\n- first\n\t- nested\n';
    const changes = lineChanges(before, after);
    expect(applyChanges(before, changes)).toBe(after);
    // The end of "  * nested" isn't inside a change, so a cursor there stays there.
    const end = before.indexOf('nested') + 'nested'.length;
    expect(changes.every((c) => c.to < end || c.from > end)).toBe(true);
  });

  it('handles the last line without a line break', () => {
    expect(applyChanges('a\nb', lineChanges('a\nb', 'a\nb\n'))).toBe('a\nb\n');
    expect(applyChanges('a\nb\n', lineChanges('a\nb\n', 'a'))).toBe('a');
    expect(lineChanges('same', 'same')).toEqual([]);
  });

  it('always turns the old text into the new one', () => {
    // A fixed seed, so a failure can be repeated.
    let seed = 7;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const words = ['- a', '', 'b', '# c', '```', 'd d', '\t- e'];
    const text = () =>
      Array.from(
        { length: Math.floor(random() * 30) },
        () => words[Math.floor(random() * words.length)],
      )
        .join('\n')
        .concat(random() < 0.5 ? '\n' : '');
    for (let i = 0; i < 500; i++) {
      const before = text();
      const after = text();
      const changes = lineChanges(before, after);
      expect(applyChanges(before, changes)).toBe(after);
      // In order, and no two changes start at one place (VS Code would order them as it likes).
      for (let c = 1; c < changes.length; c++) {
        expect((changes[c]?.from ?? 0) > (changes[c - 1]?.from ?? 0)).toBe(true);
      }
    }
  });
});

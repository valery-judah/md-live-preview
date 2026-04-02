// The tests of format_markdown.py, normalize_list_indents.py and normalize_number_delimiters.py
// from the Obsidian vault's _scripts/tests folder, ported case for case, plus tests for the
// changes made in the port.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computeCodeMasks,
  DEFAULT_FORMAT_OPTIONS,
  ensureFenceSpacing,
  type FormatOptions,
  formatMarkdown,
  normalizeFenceLines,
  normalizeListMarker,
  normalizeTokens,
  splitLines,
} from '../../src/markdown/format';
import { normalizeListIndents } from '../../src/markdown/list-indents';
import {
  normalizeHeadingLine,
  normalizeListLine,
  normalizeNumberDelimiters,
} from '../../src/markdown/number-delimiters';

/** format_markdown.py on its own, with its default options. */
const SCRIPT_OPTIONS: FormatOptions = {
  ...DEFAULT_FORMAT_OPTIONS,
  numberDelimiters: false,
  listIndent: null,
};
const fmt = (text: string, options: Partial<FormatOptions> = {}) =>
  formatMarkdown(text, { ...SCRIPT_OPTIONS, ...options });

describe('em dashes', () => {
  it('get one space on each side', () => {
    for (const line of ['a—b', 'a — b', 'a —b', 'a—  b', 'a——b']) {
      expect(normalizeTokens(line), line).toBe('a -- b');
    }
  });

  it('get no space at the line’s edges', () => {
    expect(normalizeTokens('— Author')).toBe('-- Author');
    expect(normalizeTokens('  — Author')).toBe('  -- Author');
    expect(normalizeTokens('ends with—')).toBe('ends with --');
  });
});

describe('en dashes and hyphens', () => {
  it('become ASCII dashes', () => {
    const cases: Record<string, string> = {
      'lines 18–31': 'lines 18-31',
      'human–AI collaboration': 'human-AI collaboration',
      'Scaling Your App – Part 1': 'Scaling Your App -- Part 1',
      'between –1 and 1': 'between -1 and 1',
      'between 0 and – 1': 'between 0 and - 1',
      'the encoder– decoder setup': 'the encoder-decoder setup',
      'production‐quality and University‑Level': 'production-quality and University-Level',
    };
    for (const [line, expected] of Object.entries(cases)) {
      expect(normalizeTokens(line), line).toBe(expected);
    }
  });

  it('stay in links and code', () => {
    for (const line of [
      '[[Clippings/Iterative Search – Tabular Data|search]]',
      '[x](Clippings/Iterative%20Search%20–%20Data.md)',
      '`S1–S6`',
    ]) {
      expect(normalizeTokens(line), line).toBe(line);
    }
  });
});

describe('double dashes', () => {
  it('get spaces in prose', () => {
    expect(normalizeTokens('high-impact--for example')).toBe('high-impact -- for example');
    expect(normalizeTokens('**bold**--next')).toBe('**bold** -- next');
    expect(normalizeTokens('"quoted"--and')).toBe('"quoted" -- and');
    expect(normalizeTokens('already -- spaced')).toBe('already -- spaced');
    expect(normalizeTokens('from 1 to 5--the higher')).toBe('from 1 to 5 -- the higher');
    expect(normalizeTokens('word--2 more')).toBe('word -- 2 more');
  });

  it('stay outside prose', () => {
    for (const line of [
      '[Strategy call](book--strategy-call.md)',
      'See [[notes/book--strategy|book]] here',
      '[papers.md](attachments/papers-1--582989cf.md)',
      'the file analysis--ae17f84a.md is attached',
      'the hash run--582989cf here',
      'Run `fix.py --apply` or `a--b`',
      'Pass --apply to write',
      '<!-- comment -->',
      'a --> b and a <-- b',
      '| --- | --- |',
      'see https://example.com/a--b',
      'math $x--y$ here',
      "Arthur's Magazine (1844--1846)",
      'Elements 1--7 manifest',
    ]) {
      expect(normalizeTokens(line), line).toBe(line);
    }
  });

  it('stay in code blocks and front matter', () => {
    const text = '---\ntitle: a--b\n---\n\n```\nx--y\n```\n\nword--word\n';
    expect(fmt(text)).toBe('---\ntitle: a--b\n---\n\n```\nx--y\n```\n\nword -- word\n');
  });
});

describe('fences', () => {
  it('a longer fence holds a shorter one', () => {
    const [code, fence] = computeCodeMasks(['````md', '```python', 'x--y', '```', '````', 'a--b']);
    expect(code).toEqual([false, true, true, true, false, false]);
    expect(fence).toEqual([true, false, false, false, true, false]);
  });

  it('backticks don’t close a tilde fence', () => {
    expect(computeCodeMasks(['~~~', '```', '~~~'])[0]).toEqual([false, true, false]);
  });

  it('a fence with an info string doesn’t close a block', () => {
    expect(computeCodeMasks(['```', '```python', '```'])[0]).toEqual([false, true, false]);
  });

  it('code inside a long fence isn’t formatted', () => {
    const text = '````md\n```\nword--word\n```\n````\n';
    expect(fmt(text)).toBe(text);
  });

  it('fence lines are trimmed and txt becomes text', () => {
    expect(
      normalizeFenceLines([
        '``` python',
        'x = 1',
        '```  ',
        '',
        '```txt',
        'a',
        '```',
        '',
        '```mermaid  ',
        'graph',
        '```',
      ]),
    ).toEqual([
      '```python',
      'x = 1',
      '```',
      '',
      '```text',
      'a',
      '```',
      '',
      '```mermaid',
      'graph',
      '```',
    ]);
  });

  it('indents and code are kept', () => {
    expect(normalizeFenceLines(['  ``` bash  ', '  ls   ', '  ```'])).toEqual([
      '  ```bash',
      '  ls   ',
      '  ```',
    ]);
  });

  it('get blank lines around them', () => {
    expect(fmt('Intro:\n```python\nx = 1\n\n```\nAfter.\n')).toBe(
      'Intro:\n\n```python\nx = 1\n\n```\n\nAfter.\n',
    );
    expect(fmt('## Title\n```\na\n```\n```\nb\n```\n# Next\n')).toBe(
      '## Title\n\n```\na\n```\n\n```\nb\n```\n\n# Next\n',
    );
  });

  it('in a list item stay as they are', () => {
    const text = '- Step one:\n  ```bash\n  ls\n  ```\n- Step two\n';
    expect(fmt(text)).toBe(text);
  });

  it('in a list item indented with a tab stay as they are (a change from the script)', () => {
    const text = '- Step one:\n\t```bash\n\tls\n\t```\n- Step two\n';
    expect(fmt(text)).toBe(text);
  });

  it('get no blank line at the start or end, or inside an empty block', () => {
    expect(ensureFenceSpacing(['```', 'a', '```'])).toEqual(['```', 'a', '```']);
    expect(ensureFenceSpacing(['text', '', '```', '```'])).toEqual(['text', '', '```', '```']);
  });
});

describe('HTML blocks', () => {
  it('keep their lines together', () => {
    const text =
      'Intro paragraph:\n\n<box border radius="xl">\n  <box background="surface-secondary">\n' +
      '    **Assurance objective**\n    <text color="secondary">What needs to be established?</text>\n' +
      '  </box>\n  <row justify="center"><icon name="arrow-down"/></row>\n</box>\n\nAfter the block.\n';
    expect(fmt(text)).toBe(text);
  });

  it('keep a blank line inside a tag block', () => {
    const text =
      '<box border>\n  <box>\n    **Selection**\n\n    <text>Shared fields</text>\n  </box>\n' +
      '  <icon name="arrow-down"/>\n</box>\nNext paragraph.\n';
    expect(fmt(text)).toBe(text.replace('</box>\nNext', '</box>\n\nNext'));
  });

  it('without a closing tag end at a blank line', () => {
    expect(fmt('<div>\nline one\n\nline two\nline three\n')).toBe(
      '<div>\nline one\n\nline two\n\nline three\n',
    );
  });

  it('after a heading get a blank line before them', () => {
    expect(fmt('## Title\n<details>\n<summary>More</summary>\nHidden text\n</details>\n')).toBe(
      '## Title\n\n<details>\n<summary>More</summary>\nHidden text\n</details>\n',
    );
  });

  it('leave a comment over several lines alone', () => {
    const text = 'Text.\n\n<!--\nfirst line\n\nsecond line\n-->\n\nMore text.\n';
    expect(fmt(text)).toBe(text);
  });

  it('don’t start after a paragraph line, or at an autolink', () => {
    expect(fmt('First line\n<span>second</span>\nthird line\n')).toBe(
      'First line\n\n<span>second</span>\n\nthird line\n',
    );
    expect(fmt('Intro\n\n<https://example.com>\nnext line\n')).toBe(
      'Intro\n\n<https://example.com>\n\nnext line\n',
    );
  });

  it('still get their text normalized', () => {
    expect(fmt('<div>\n  It’s here → there   \n</div>\n')).toBe(
      "<div>\n  It's here -> there\n</div>\n",
    );
  });
});

describe('list markers', () => {
  const cases = (all: Record<string, string>) => {
    for (const [line, expected] of Object.entries(all)) {
      expect(normalizeListMarker(line), JSON.stringify(line)).toBe(expected);
    }
  };

  it('Unicode bullets become -', () => {
    cases({
      '• item': '- item',
      '  ◦ sub': '  - sub',
      '▪ **A:**': '- **A:**',
      '●In emails': '- In emails',
      '· The book': '- The book',
      'A · B': 'A · B',
      '✔ Keeps it': '✔ Keeps it',
    });
  });

  it('escaped numbers become list numbers', () => {
    cases({
      '1\\. High confidence': '1. High confidence',
      '  12\\. Nested': '  12. Nested',
      '## 2\\. Title': '## 2. Title',
      '> 3\\. Quoted': '> 3. Quoted',
      '2022\\. Not a list': '2022\\. Not a list',
      'Text 1\\. inside': 'Text 1\\. inside',
    });
  });

  it('one space follows a marker', () => {
    cases({
      '1.  question': '1. question',
      '10)   item': '10. item',
      '-  item': '- item',
      '- \titem': '- item',
      '    -   nested': '    - nested',
      '> -  quoted': '> - quoted',
      '- item  with  spaces': '- item  with  spaces',
      '- - -': '- - -',
      '---': '---',
    });
  });

  it('1) becomes 1.', () => {
    cases({
      '1) First': '1. First',
      '  2) Nested': '  2. Nested',
      '3)No space': '3)No space',
      '2026) year': '2026) year',
      '(1) Reference': '(1) Reference',
    });
  });

  it('checkboxes get their spaces', () => {
    cases({
      '-[] task': '- [ ] task',
      '-[ ] task': '- [ ] task',
      '- [] task': '- [ ] task',
      '- [  ] task': '- [ ] task',
      '-[x] done': '- [x] done',
      '    -[ ] nested': '    - [ ] nested',
      '- [ ] fine': '- [ ] fine',
      '- [x] fine': '- [x] fine',
      '- [link](url)': '- [link](url)',
      '-[[wikilink]]': '-[[wikilink]]',
    });
  });

  it('stay in code blocks', () => {
    const text = '```\n-[] a\n1\\. b\n•  c\n```\n';
    expect(fmt(text)).toBe(text);
  });
});

describe('normalizeListIndents', () => {
  const normalize = (text: string) =>
    normalizeListIndents(splitLines(text), { useTabs: true, tabWidth: 4, targetStep: 4 })
      .map((line) => `${line}\n`)
      .join('');

  it('turns levels into tabs', () => {
    expect(normalize('- a\n  - b\n    - c\n* d\n')).toBe('- a\n\t- b\n\t\t- c\n- d\n');
  });

  it('leaves display math alone', () => {
    expect(normalize('$$\nscore = a\n+ w_l \\cdot b\n- c\n$$\n\n- item\n  - sub\n')).toBe(
      '$$\nscore = a\n+ w_l \\cdot b\n- c\n$$\n\n- item\n\t- sub\n',
    );
  });

  it('skips a fence inside a longer fence', () => {
    const text = '````md\n```\n* a\n  * b\n```\n````\n';
    expect(normalize(text)).toBe(text);
  });

  it('doesn’t close a tilde fence with backticks', () => {
    expect(normalize('~~~\n```\n* a\n~~~\n* b\n')).toBe('~~~\n```\n* a\n~~~\n- b\n');
  });

  it('skips front matter (a change from the script)', () => {
    const text = '---\ntags:\n  - a\n    - b\n---\n- x\n  - y\n';
    expect(normalize(text)).toBe('---\ntags:\n  - a\n    - b\n---\n- x\n\t- y\n');
  });
});

describe('normalizeNumberDelimiters', () => {
  const normalize = (line: string) => normalizeHeadingLine(line) ?? normalizeListLine(line) ?? line;

  it('changes real markers', () => {
    const cases: Record<string, string> = {
      '1) First': '1. First',
      '  2) Nested': '  2. Nested',
      '3: Colon': '3. Colon',
      '4.) Both': '4. Both',
      '5.  Extra space': '5. Extra space',
      '1.2) Compound': '1.2. Compound',
      '### 1) Functional Requirements': '### 1. Functional Requirements',
      '> # 1- Verify the result': '> # 1. Verify the result',
      '6) **Bold** start': '6. **Bold** start',
    };
    for (const [line, expected] of Object.entries(cases))
      expect(normalize(line), line).toBe(expected);
  });

  it('leaves other numbers alone', () => {
    for (const line of [
      '1. Already fine',
      '## 2026-02-01',
      '2026-03-21 AI project taxonomy',
      '40-60 photos + optional body reconstruction',
      '2- 3 times a week',
      '## 11,000 PRs and a 0.5% revert rate',
      '19% of coded tweets',
      '00:00 / 00:00',
      '10:30 meeting',
      '1.5 hours later',
      '600+ likes',
      '8\\times4\\times5',
      '1&1\\\\',
      '2026) year',
    ]) {
      expect(normalize(line), line).toBe(line);
    }
  });

  it('leaves code, math, and front matter alone', () => {
    const text =
      '---\nstep: 1) a\n---\n````md\n```\n1) in code\n```\n````\n$$\n1) in math\n$$\n1) changed\n';
    expect(normalizeNumberDelimiters(splitLines(text)).join('\n')).toBe(
      splitLines(text.replace('1) changed', '1. changed')).join('\n'),
    );
  });
});

describe('formatMarkdown', () => {
  it('runs all three with the default options', () => {
    const text = '# Plan\n1: first — step\n\n* nested?\n  * yes\n';
    expect(formatMarkdown(text)).toBe('# Plan\n\n1. first -- step\n- nested?\n\t- yes\n');
  });

  it('can leave punctuation alone', () => {
    expect(fmt('It’s here — there…\n', { punctuation: false })).toBe('It’s here — there…\n');
  });

  it('keeps blank lines between list items when tightLists is off', () => {
    expect(fmt('- a\n\n- b\n', { tightLists: false })).toBe('- a\n\n- b\n');
    expect(fmt('- a\n\n- b\n')).toBe('- a\n- b\n');
  });

  it('keeps a missing final line break missing', () => {
    expect(fmt('a\n\n\nb')).toBe('a\n\nb');
  });

  it('changes nothing the second time', () => {
    const sample = readFileSync(join(__dirname, '../fixtures/notes/sample.md'), 'utf8');
    const once = formatMarkdown(sample);
    expect(formatMarkdown(once)).toBe(once);
  });
});

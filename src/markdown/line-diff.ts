// The changes from one text to another, kept small so that formatting changes only what it has
// to and the cursor stays where it was. Lines are compared with Myers' diff. Inside a block of
// changed lines, lines that read the same apart from punctuation and markers (`* item` and
// `- item`) are paired, and only the characters that differ between them are replaced.

export interface TextChange {
  /** Character offsets in the old text. */
  from: number;
  to: number;
  insert: string;
}

/** Above this many changed lines, the changed part is replaced as one block. */
const MAX_EDIT_DISTANCE = 2000;

/** Lines with their line breaks: `a\nb` gives `['a\n', 'b']`. */
function linesWithBreaks(text: string): string[] {
  return text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
}

type Op = '=' | '-' | '+';

/** Myers' O(ND) diff: the shortest list of keeps, deletions, and insertions from `a` to `b`. */
function diffOps(a: string[], b: string[]): Op[] | null {
  const n = a.length;
  const m = b.length;
  const max = Math.min(n + m, MAX_EDIT_DISTANCE);
  const offset = max + 1;
  let v = new Int32Array(2 * max + 3);
  // trace[d] holds v as it was before step d.
  const trace: Int32Array[] = [];
  for (let d = 0; d <= max; d++) {
    trace.push(v);
    v = v.slice();
    for (let k = -d; k <= d; k += 2) {
      const down = k === -d || (k !== d && (v[offset + k - 1] ?? 0) < (v[offset + k + 1] ?? 0));
      let x = down ? (v[offset + k + 1] ?? 0) : (v[offset + k - 1] ?? 0) + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        x++;
        y++;
      }
      v[offset + k] = x;
      if (x >= n && y >= m) return backtrack(trace, offset, n, m, d);
    }
  }
  return null;
}

function backtrack(trace: Int32Array[], offset: number, n: number, m: number, steps: number): Op[] {
  const ops: Op[] = [];
  let x = n;
  let y = m;
  for (let d = steps; d > 0; d--) {
    const v = trace[d] ?? new Int32Array();
    const k = x - y;
    const down = k === -d || (k !== d && (v[offset + k - 1] ?? 0) < (v[offset + k + 1] ?? 0));
    const prevK = down ? k + 1 : k - 1;
    const prevX = v[offset + prevK] ?? 0;
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) {
      ops.push('=');
      x--;
      y--;
    }
    ops.push(down ? '+' : '-');
    x = prevX;
    y = prevY;
  }
  while (x > 0 && y > 0) {
    ops.push('=');
    x--;
    y--;
  }
  return ops.reverse();
}

/** What a line reads as, for pairing changed lines: its letters and digits. */
function lineKey(line: string): string {
  return line.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

/** The change from one line to another: only the part between their common start and end. */
function charChange(before: string, after: string, at: number): TextChange {
  const max = Math.min(before.length, after.length);
  let start = 0;
  while (start < max && before[start] === after[start]) start++;
  let end = 0;
  while (end < max - start && before[before.length - 1 - end] === after[after.length - 1 - end]) {
    end++;
  }
  return {
    from: at + start,
    to: at + before.length - end,
    insert: after.slice(start, after.length - end),
  };
}

/** The changes for one block of changed lines, which starts at offset `at`. */
function blockChanges(before: string[], after: string[], at: number): TextChange[] {
  const ops = diffOps(before.map(lineKey), after.map(lineKey));
  if (!ops) return [{ from: at, to: at + before.join('').length, insert: after.join('') }];
  const changes: TextChange[] = [];
  // Changes that touch become one, so no two start at the same place: VS Code may apply an
  // insert and a change at one position in either order.
  const add = (change: TextChange) => {
    const previous = changes.at(-1);
    if (previous && previous.to === change.from) {
      previous.to = change.to;
      previous.insert += change.insert;
    } else {
      changes.push(change);
    }
  };
  let pos = at;
  let i = 0;
  let j = 0;
  for (const op of ops) {
    const old = op === '+' ? '' : (before[i++] ?? '');
    const now = op === '-' ? '' : (after[j++] ?? '');
    if (op !== '=') add({ from: pos, to: pos + old.length, insert: now });
    else if (old !== now) add(charChange(old, now, pos));
    pos += old.length;
  }
  return changes;
}

/** The changes that turn `oldText` into `newText`, in order. */
export function lineChanges(oldText: string, newText: string): TextChange[] {
  if (oldText === newText) return [];
  const a = linesWithBreaks(oldText);
  const b = linesWithBreaks(newText);

  // Lines that are the same at the start and the end needn't go through the diff.
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }

  const offsets = [0];
  for (const line of a) offsets.push((offsets.at(-1) ?? 0) + line.length);
  const at = (line: number) => offsets[line] ?? oldText.length;

  const ops = diffOps(a.slice(start, endA), b.slice(start, endB));
  if (!ops) return [{ from: at(start), to: at(endA), insert: b.slice(start, endB).join('') }];

  const changes: TextChange[] = [];
  let i = start;
  let j = start;
  let k = 0;
  while (k < ops.length) {
    if (ops[k] === '=') {
      i++;
      j++;
      k++;
      continue;
    }
    const fromA = i;
    const fromB = j;
    while (k < ops.length && ops[k] !== '=') {
      if (ops[k] === '-') i++;
      else j++;
      k++;
    }
    changes.push(...blockChanges(a.slice(fromA, i), b.slice(fromB, j), at(fromA)));
  }
  return changes;
}

/** Apply changes made by lineChanges, for tests. */
export function applyChanges(text: string, changes: TextChange[]): string {
  let out = '';
  let last = 0;
  for (const change of changes) {
    out += text.slice(last, change.from) + change.insert;
    last = change.to;
  }
  return out + text.slice(last);
}

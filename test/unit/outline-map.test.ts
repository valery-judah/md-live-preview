import { describe, expect, it } from 'vitest';
import { currentHeading, headingDepths, markSpacing } from '../../src/webview/outline-map';

describe('currentHeading', () => {
  it('is the last heading at or above the reading line', () => {
    expect(currentHeading([0, 100, 200], 150)).toBe(1);
    expect(currentHeading([0, 100, 200], 200)).toBe(2);
    expect(currentHeading([0, 100, 200], 1000)).toBe(2);
  });

  it('is none when every heading is below the reading line', () => {
    expect(currentHeading([100, 200], 50)).toBe(-1);
    expect(currentHeading([], 50)).toBe(-1);
  });

  it('works with headings scrolled above the top', () => {
    expect(currentHeading([-500, -20, 300], 100)).toBe(1);
  });
});

describe('markSpacing', () => {
  it('keeps marks 8 pixels apart when they fit', () => {
    expect(markSpacing(10, 600)).toBe(8);
  });

  it('moves marks closer when there are too many to fit, in whole pixels', () => {
    expect(markSpacing(100, 600)).toBe(6);
    expect(markSpacing(130, 600)).toBe(4);
  });

  it('keeps at least one pixel', () => {
    expect(markSpacing(5000, 600)).toBe(1);
    expect(markSpacing(3, 0)).toBe(1);
  });
});

describe('headingDepths', () => {
  it('counts from the highest level in the note', () => {
    expect(headingDepths([2, 3, 3, 2, 4])).toEqual([0, 1, 1, 0, 2]);
    expect(headingDepths([1, 2, 6])).toEqual([0, 1, 5]);
  });

  it('handles no headings', () => {
    expect(headingDepths([])).toEqual([]);
  });
});

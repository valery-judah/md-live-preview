import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, type EditorConfig } from '../../src/protocol/settings';
import { textWidthCss } from '../../src/webview/text-width';

const width = (settings: Partial<EditorConfig>) => textWidthCss({ ...DEFAULT_CONFIG, ...settings });

describe('textWidthCss', () => {
  it('uses the maximum width alone by default', () => {
    expect(width({})).toBe('760px');
  });

  it('sets no limit when readable line length is off', () => {
    expect(width({ readableLineLength: false, lineWidthPercent: 80, minLineWidth: 500 })).toBe(
      'none',
    );
  });

  it('takes the smaller of the percentage and the maximum', () => {
    expect(width({ lineWidthPercent: 80, maxLineWidth: 1200 })).toBe('min(1200px, 80%)');
  });

  it('keeps the percentage above the minimum', () => {
    expect(width({ lineWidthPercent: 80, minLineWidth: 500, maxLineWidth: 1200 })).toBe(
      'max(500px, min(1200px, 80%))',
    );
  });
});

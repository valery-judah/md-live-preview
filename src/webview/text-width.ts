import type { EditorConfig } from '../protocol/settings';

/**
 * The text column's CSS max-width, from the width settings: the percentage of the editor's
 * width, kept between the minimum and the maximum. The minimum wins over the maximum. The text is
 * never wider than the editor, as the column shrinks to fit it. `none` sets no limit.
 */
export function textWidthCss(config: EditorConfig): string {
  if (!config.readableLineLength) return 'none';
  let width = `${config.maxLineWidth}px`;
  if (config.lineWidthPercent < 100) width = `min(${width}, ${config.lineWidthPercent}%)`;
  if (config.minLineWidth > 0) width = `max(${config.minLineWidth}px, ${width})`;
  return width;
}

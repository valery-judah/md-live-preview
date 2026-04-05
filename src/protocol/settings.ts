// The editor settings, shared by the extension and the webview. Their defaults and limits must
// match the `mdLivePreview.*` settings in package.json; an integration test checks that.

export interface EditorConfig {
  /** Font size in pixels; 0 uses VS Code's editor.fontSize plus 3. */
  fontSize: number;
  /** CSS font family for text; empty uses the VS Code interface font. */
  fontFamily: string;
  /** Line height as a multiple of the font size. */
  lineHeight: number;
  /** Extra space after each paragraph, in em. */
  paragraphSpacing: number;
  /** Extra space after each list item, in em. */
  listSpacing: number;
  /** CSS font family for code; empty uses VS Code's editor.fontFamily. */
  codeFontFamily: string;
  /** Font size of code in pixels; 0 makes code 87% of the text size. */
  codeFontSize: number;
  headingColors: boolean;
  readableLineLength: boolean;
  /** Text width as a percentage of the editor's width, when readable line length is on. */
  lineWidthPercent: number;
  /** The narrowest the text gets, in pixels; 0 sets no minimum. */
  minLineWidth: number;
  /** The widest the text gets, in pixels. */
  maxLineWidth: number;
  lineNumbers: boolean;
  folding: boolean;
  /** Marks for the headings at the right edge of the editor, with a list of them on hover. */
  outlineMap: boolean;
  revealSyntax: 'line' | 'element';
  vimMode: boolean;
  autoPairBrackets: boolean;
  autoPairMarkdown: boolean;
  indentWithTabs: boolean;
  tabSize: number;
}

export type SettingKey = keyof EditorConfig;

/** Settings that only the extension reads, so they aren't part of EditorConfig. */
export const EXTENSION_SETTINGS = [
  'cssSnippets',
  'format.punctuation',
  'format.tightLists',
  'format.numberDelimiters',
  'format.listIndentation',
  'format.exclude',
] as const;

export const DEFAULT_CONFIG: EditorConfig = {
  fontSize: 0,
  fontFamily: '',
  lineHeight: 1.6,
  paragraphSpacing: 0,
  listSpacing: 0,
  codeFontFamily: '',
  codeFontSize: 0,
  headingColors: false,
  readableLineLength: true,
  lineWidthPercent: 100,
  minLineWidth: 0,
  maxLineWidth: 760,
  lineNumbers: false,
  folding: false,
  outlineMap: true,
  revealSyntax: 'line',
  vimMode: false,
  autoPairBrackets: true,
  autoPairMarkdown: true,
  indentWithTabs: true,
  tabSize: 4,
};

/** Limits of the number settings. */
export const LIMITS: Partial<Record<SettingKey, { min: number; max: number }>> = {
  fontSize: { min: 0, max: 48 },
  lineHeight: { min: 1, max: 3 },
  paragraphSpacing: { min: 0, max: 3 },
  listSpacing: { min: 0, max: 2 },
  codeFontSize: { min: 0, max: 48 },
  lineWidthPercent: { min: 10, max: 100 },
  minLineWidth: { min: 0, max: 3000 },
  maxLineWidth: { min: 300, max: 3000 },
  tabSize: { min: 1, max: 8 },
};

/** The smallest font size the quick keys go down to, in pixels. */
export const MIN_FONT_SIZE = 8;

/**
 * Turn raw setting values (from VS Code, or typed by hand in settings.json) into a valid
 * config: wrong types fall back to the default, and numbers are kept within their limits.
 */
export function normalizeConfig(raw: Partial<Record<SettingKey, unknown>>): EditorConfig {
  const config = { ...DEFAULT_CONFIG };
  const target = config as Record<SettingKey, unknown>;
  for (const key of Object.keys(DEFAULT_CONFIG) as SettingKey[]) {
    const value = raw[key];
    const fallback = DEFAULT_CONFIG[key];
    if (typeof value !== typeof fallback) continue;
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) continue;
      const limit = LIMITS[key];
      target[key] = limit ? Math.min(limit.max, Math.max(limit.min, value)) : value;
    } else if (key === 'revealSyntax') {
      if (value === 'line' || value === 'element') target[key] = value;
    } else {
      target[key] = value;
    }
  }
  return config;
}

export type FontSizeAction = 'increase' | 'decrease' | 'reset';

/**
 * The font size setting after a quick font size key. `current` is the setting (0 means the
 * automatic size) and `automatic` is the size in pixels that 0 stands for.
 */
export function nextFontSize(current: number, action: FontSizeAction, automatic: number): number {
  if (action === 'reset') return 0;
  const shown = current > 0 ? current : automatic;
  const next = action === 'increase' ? shown + 1 : shown - 1;
  return Math.min(LIMITS.fontSize?.max ?? 48, Math.max(MIN_FONT_SIZE, Math.round(next)));
}

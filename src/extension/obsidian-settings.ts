// Reading Obsidian's settings files. No VS Code imports, so the unit tests can load this file.

import { join } from 'node:path';
import { type EditorConfig, LIMITS, type SettingKey } from '../protocol/settings';

type Json = Record<string, unknown>;

/**
 * The editor settings that match a vault's Obsidian settings. `appearance` and `app` are the
 * contents of `.obsidian/appearance.json` and `.obsidian/app.json`. Obsidian leaves settings at
 * their default out of these files, so only the settings found in them are returned.
 */
export function settingsFromObsidian(appearance: Json, app: Json): Partial<EditorConfig> {
  const out: Partial<EditorConfig> = {};
  const number = (key: SettingKey, value: unknown) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return;
    const limit = LIMITS[key];
    (out as Record<string, unknown>)[key] = limit
      ? Math.min(limit.max, Math.max(limit.min, value))
      : value;
  };
  const text = (key: SettingKey, value: unknown) => {
    if (typeof value === 'string' && value.trim()) (out as Record<string, unknown>)[key] = value;
  };
  const flag = (key: SettingKey, value: unknown) => {
    if (typeof value === 'boolean') (out as Record<string, unknown>)[key] = value;
  };

  number('fontSize', appearance.baseFontSize);
  text('fontFamily', appearance.textFontFamily);
  text('codeFontFamily', appearance.monospaceFontFamily);
  flag('readableLineLength', app.readableLineLength);
  flag('lineNumbers', app.showLineNumber);
  if (typeof app.foldHeading === 'boolean' || typeof app.foldIndent === 'boolean') {
    out.folding = app.foldHeading === true || app.foldIndent === true;
  }
  flag('vimMode', app.vimMode);
  flag('autoPairBrackets', app.autoPairBrackets);
  flag('autoPairMarkdown', app.autoPairMarkdown);
  flag('indentWithTabs', app.useTab);
  number('tabSize', app.tabSize);
  return out;
}

/**
 * The CSS snippets turned on in a vault (`enabledCssSnippets` in appearance.json), as file names
 * in the vault's `.obsidian/snippets` folder.
 */
export function enabledSnippetFiles(appearance: Json): string[] {
  const names = appearance.enabledCssSnippets;
  if (!Array.isArray(names)) return [];
  return names
    .filter((n): n is string => typeof n === 'string' && n.trim() !== '' && !/[\\/]/.test(n))
    .map((n) => `${n}.css`);
}

/** Where Obsidian keeps its list of vaults (`obsidian.json`) on each platform. */
export function obsidianConfigFile(
  platform: string,
  home: string,
  env: Record<string, string | undefined>,
): string {
  if (platform === 'darwin') {
    return join(home, 'Library', 'Application Support', 'obsidian', 'obsidian.json');
  }
  if (platform === 'win32') {
    return join(env.APPDATA ?? join(home, 'AppData', 'Roaming'), 'obsidian', 'obsidian.json');
  }
  return join(env.XDG_CONFIG_HOME ?? join(home, '.config'), 'obsidian', 'obsidian.json');
}

/** The vault folders listed in `obsidian.json`, the vault that was open last first. */
export function vaultsFromConfig(config: unknown): string[] {
  const vaults = (
    config as { vaults?: Record<string, { path?: unknown; open?: unknown; ts?: unknown }> }
  )?.vaults;
  if (!vaults || typeof vaults !== 'object') return [];
  return Object.values(vaults)
    .filter((v): v is { path: string; open?: unknown; ts?: unknown } => typeof v?.path === 'string')
    .sort(
      (a, b) =>
        Number(b.open === true) - Number(a.open === true) || Number(b.ts ?? 0) - Number(a.ts ?? 0),
    )
    .map((v) => v.path);
}

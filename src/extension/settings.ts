import * as vscode from 'vscode';
import { DEFAULT_FORMAT_OPTIONS, type FormatOptions } from '../markdown/format';
import {
  DEFAULT_CONFIG,
  type EditorConfig,
  EXTENSION_SETTINGS,
  type FontSizeAction,
  nextFontSize,
  normalizeConfig,
  type SettingKey,
} from '../protocol/settings';

const SECTION = 'mdLivePreview';

function isSettingKey(key: string): key is SettingKey {
  return Object.hasOwn(DEFAULT_CONFIG, key);
}

function isKnownSetting(key: string): boolean {
  return isSettingKey(key) || (EXTENSION_SETTINGS as readonly string[]).includes(key);
}

export function readConfig(uri?: vscode.Uri): EditorConfig {
  const config = vscode.workspace.getConfiguration(SECTION, uri);
  const raw: Partial<Record<SettingKey, unknown>> = {};
  for (const key of Object.keys(DEFAULT_CONFIG) as SettingKey[]) raw[key] = config.get(key);
  return normalizeConfig(raw);
}

/**
 * Save settings where they take effect: in the workspace settings if the workspace already sets
 * them (a user setting would be hidden by it), otherwise in the user settings. `null` removes the
 * setting, so it goes back to its default.
 */
export async function saveSettings(values: Partial<Record<string, unknown>>): Promise<void> {
  const config = vscode.workspace.getConfiguration(SECTION);
  for (const [key, value] of Object.entries(values)) {
    if (!isKnownSetting(key)) continue;
    const inspected = config.inspect(key);
    const target =
      inspected?.workspaceValue !== undefined
        ? vscode.ConfigurationTarget.Workspace
        : vscode.ConfigurationTarget.Global;
    await config.update(key, value === null ? undefined : value, target);
  }
}

/** The formatter's options for a file, from the format.* settings and the tab settings. */
export function formatOptions(uri?: vscode.Uri): FormatOptions {
  const config = vscode.workspace.getConfiguration(SECTION, uri);
  const flag = (key: string) => config.get<unknown>(key) !== false;
  const { indentWithTabs, tabSize } = readConfig(uri);
  return {
    ...DEFAULT_FORMAT_OPTIONS,
    punctuation: flag('format.punctuation'),
    tightLists: flag('format.tightLists'),
    numberDelimiters: flag('format.numberDelimiters'),
    listIndent: flag('format.listIndentation') ? { useTabs: indentWithTabs } : null,
    tabSize,
  };
}

/** The font size that the setting value 0 stands for: editor.fontSize plus 3. */
export function automaticFontSize(): number {
  return vscode.workspace.getConfiguration('editor').get<number>('fontSize', 14) + 3;
}

export async function changeFontSize(action: FontSizeAction): Promise<void> {
  const next = nextFontSize(readConfig().fontSize, action, automaticFontSize());
  await saveSettings({ fontSize: next === 0 ? null : next });
}

/** This extension's ID (`publisher.name`), from VS Code when the extension starts. */
let extensionId = '';

export function setExtensionId(id: string) {
  extensionId = id;
}

/** Open VS Code's settings at this extension's settings, or at one of them. */
export async function openSettings(key?: string): Promise<void> {
  const query = key ? `${SECTION}.${key}` : extensionId ? `@ext:${extensionId}` : SECTION;
  await vscode.commands.executeCommand('workbench.action.openSettings', query);
}

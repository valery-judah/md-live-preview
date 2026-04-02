import * as os from 'node:os';
import { basename } from 'node:path';
import * as vscode from 'vscode';
import {
  enabledSnippetFiles,
  obsidianConfigFile,
  settingsFromObsidian,
  vaultsFromConfig,
} from './obsidian-settings';
import { saveSettings } from './settings';
import { mergeSnippetEntries, snippetEntries } from './snippet-paths';

async function readJson(uri: vscode.Uri): Promise<Record<string, unknown> | undefined> {
  try {
    const parsed: unknown = JSON.parse(
      new TextDecoder().decode(await vscode.workspace.fs.readFile(uri)),
    );
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

async function exists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}

/** Vaults Obsidian knows about, and workspace folders that are vaults. */
async function findVaults(): Promise<string[]> {
  const found: string[] = [];
  const list = await readJson(
    vscode.Uri.file(obsidianConfigFile(process.platform, os.homedir(), process.env)),
  );
  if (list) found.push(...vaultsFromConfig(list));
  for (const folder of vscode.workspace.workspaceFolders ?? []) {
    if (await exists(vscode.Uri.joinPath(folder.uri, '.obsidian'))) found.push(folder.uri.fsPath);
  }
  return [...new Set(found)];
}

async function pickVault(): Promise<vscode.Uri | undefined> {
  const vaults = await findVaults();
  const chooseFolder = '$(folder-opened) Choose a vault folder...';
  if (vaults.length > 0) {
    const items: vscode.QuickPickItem[] = [
      ...vaults.map((path) => ({ label: basename(path), description: path })),
      { label: chooseFolder },
    ];
    const picked = await vscode.window.showQuickPick(items, {
      title: 'Use Settings from Obsidian',
      placeHolder: 'Choose the vault to copy settings from',
    });
    if (!picked) return undefined;
    if (picked.label !== chooseFolder && picked.description)
      return vscode.Uri.file(picked.description);
  }
  const folders = await vscode.window.showOpenDialog({
    canSelectFolders: true,
    canSelectFiles: false,
    openLabel: 'Use This Vault',
    title: 'Choose an Obsidian vault',
  });
  return folders?.[0];
}

/** Copy the matching settings of an Obsidian vault into the user's VS Code settings. */
export async function importObsidianSettings(): Promise<void> {
  const vault = await pickVault();
  if (!vault) return;
  const configFolder = vscode.Uri.joinPath(vault, '.obsidian');
  const appearance = await readJson(vscode.Uri.joinPath(configFolder, 'appearance.json'));
  const app = await readJson(vscode.Uri.joinPath(configFolder, 'app.json'));
  if (!appearance && !app) {
    vscode.window.showWarningMessage(
      `"${vault.fsPath}" has no Obsidian settings (.obsidian folder).`,
    );
    return;
  }

  const values: Record<string, unknown> = settingsFromObsidian(appearance ?? {}, app ?? {});
  const lines = Object.entries(values).map(([key, value]) => `${key}: ${JSON.stringify(value)}`);

  // The CSS snippets turned on in Obsidian, if their files are there.
  const snippetsFolder = vscode.Uri.joinPath(configFolder, 'snippets');
  const found: string[] = [];
  const missing: string[] = [];
  for (const file of enabledSnippetFiles(appearance ?? {})) {
    if (await exists(vscode.Uri.joinPath(snippetsFolder, file))) found.push(file);
    else missing.push(file);
  }
  if (found.length > 0) {
    const current = snippetEntries(
      vscode.workspace.getConfiguration('mdLivePreview').get('cssSnippets'),
    );
    values.cssSnippets = mergeSnippetEntries(
      current,
      snippetsFolder.fsPath,
      found.map((file) => vscode.Uri.joinPath(snippetsFolder, file).fsPath),
      os.homedir(),
    );
    lines.push(`cssSnippets: ${found.join(', ')}`);
  }
  if (missing.length > 0) {
    lines.push(`(Turned on in Obsidian but not found: ${missing.join(', ')})`);
  }

  if (Object.keys(values).length === 0) {
    vscode.window.showInformationMessage(
      'This vault uses Obsidian’s default settings and no CSS snippets, so there is nothing to copy.',
      { modal: true },
    );
    return;
  }

  const choice = await vscode.window.showInformationMessage(
    `Use these settings from "${basename(vault.fsPath)}"?`,
    {
      modal: true,
      detail: `${lines.join('\n')}\n\nThey are saved in your VS Code user settings, under mdLivePreview. CSS snippets are used from the vault's snippets folder, so changes you make to them in Obsidian show here too.`,
    },
    'Use Settings',
  );
  if (choice === 'Use Settings') await saveSettings(values);
}

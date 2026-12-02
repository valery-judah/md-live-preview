import * as os from 'node:os';
import * as vscode from 'vscode';
import { escapeGlob, isExternalLink, linkPath, wikiFileNames, wikiName } from './link-targets';

/** The folder that relative links in the document start from. */
export function documentFolder(document: vscode.TextDocument): vscode.Uri | undefined {
  if (document.uri.scheme === 'untitled') {
    return vscode.workspace.workspaceFolders?.[0]?.uri;
  }
  return vscode.Uri.joinPath(document.uri, '..');
}

async function exists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}

/** Resolve a Markdown link or image path, like `../img/a.png` or `/docs/x.md`. */
export async function resolvePath(
  document: vscode.TextDocument,
  target: string,
): Promise<vscode.Uri | undefined> {
  if (/^file:/i.test(target.trim())) {
    return vscode.Uri.parse(target.trim());
  }
  const path = linkPath(target);
  if (!path) return undefined;

  const candidates: vscode.Uri[] = [];
  if (path.startsWith('/')) {
    // Like VS Code's Markdown preview: first relative to the workspace root.
    for (const f of vscode.workspace.workspaceFolders ?? []) {
      candidates.push(vscode.Uri.joinPath(f.uri, path));
    }
    candidates.push(vscode.Uri.file(path));
  } else if (path.startsWith('~/')) {
    candidates.push(vscode.Uri.file(os.homedir() + path.slice(1)));
  } else {
    const folder = documentFolder(document);
    if (folder) candidates.push(vscode.Uri.joinPath(folder, path));
  }

  for (const c of candidates) {
    if (await exists(c)) return c;
  }
  return undefined;
}

/** Resolve an Obsidian wikilink target, like `Note`, `Folder/Note#Heading` or `image.png`. */
export async function resolveWikiTarget(
  document: vscode.TextDocument,
  target: string,
): Promise<vscode.Uri | undefined> {
  const name = wikiName(target);
  if (!name) return undefined;
  const names = wikiFileNames(name);

  const folders = [
    documentFolder(document),
    ...(vscode.workspace.workspaceFolders ?? []).map((f) => f.uri),
  ];
  for (const n of names) {
    for (const folder of folders) {
      if (!folder) continue;
      const c = vscode.Uri.joinPath(folder, n);
      if (await exists(c)) return c;
    }
  }
  // Like Obsidian: a bare name can match a file anywhere in the workspace.
  for (const n of names) {
    const found = await vscode.workspace.findFiles(`**/${escapeGlob(n)}`, '**/node_modules/**', 1);
    if (found[0]) return found[0];
  }
  return undefined;
}

export async function openLink(
  document: vscode.TextDocument,
  target: string,
  kind: 'url' | 'wiki',
  toSide: boolean,
) {
  const options = toSide ? { viewColumn: vscode.ViewColumn.Beside } : undefined;

  if (kind === 'url') {
    if (isExternalLink(target)) {
      await vscode.env.openExternal(vscode.Uri.parse(target));
      return;
    }
    const uri = await resolvePath(document, target);
    if (uri) {
      await vscode.commands.executeCommand('vscode.open', uri, options);
    } else {
      vscode.window.showWarningMessage(`Couldn't find "${target}".`);
    }
    return;
  }

  const uri = await resolveWikiTarget(document, target);
  if (uri) {
    await vscode.commands.executeCommand('vscode.open', uri, options);
    return;
  }

  // Obsidian creates the note when you follow a link to a note that doesn't exist.
  const name = wikiName(target);
  const folder = documentFolder(document);
  if (!name || !folder) return;
  const fileName = /\.md$/i.test(name) ? name : `${name}.md`;
  // A dialog, because Do Not Disturb hides notifications and the click would seem to do nothing.
  const choice = await vscode.window.showInformationMessage(
    `"${fileName}" doesn't exist. Create it?`,
    {
      modal: true,
      detail: `It will be created in the same folder as ${document.uri.path.split('/').pop()}.`,
    },
    'Create',
  );
  if (choice === 'Create') {
    const newUri = vscode.Uri.joinPath(folder, fileName);
    await vscode.workspace.fs.writeFile(newUri, new Uint8Array());
    await vscode.commands.executeCommand('vscode.open', newUri, options);
  }
}

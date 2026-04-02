import * as os from 'node:os';
import { basename, dirname } from 'node:path';
import * as vscode from 'vscode';
import type { CssSnippet } from '../protocol/messages';
import { resolveSnippetPath, snippetEntries } from './snippet-paths';

/** Files larger than this aren't loaded, in bytes. */
const MAX_SIZE = 1024 * 1024;

export interface LoadedSnippets {
  snippets: CssSnippet[];
  /** Entries with no readable `.css` file. */
  missing: string[];
}

/**
 * Loads the CSS files listed in the cssSnippets setting, and watches them. A change to one of the
 * files, or to the setting, fires `onDidChange`, and each editor loads its snippets again.
 */
export class CssSnippets implements vscode.Disposable {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChange = this.changed.event;

  /** File contents by path; `null` when the file can't be read. */
  private readonly files = new Map<string, Promise<string | null>>();
  private readonly watchers = new Map<string, vscode.FileSystemWatcher>();
  private readonly configListener: vscode.Disposable;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.configListener = vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('mdLivePreview.cssSnippets')) this.reset();
    });
  }

  /** The snippets for an editor of `resource`. Relative paths are relative to its workspace folder. */
  async load(resource: vscode.Uri): Promise<LoadedSnippets> {
    const entries = snippetEntries(
      vscode.workspace.getConfiguration('mdLivePreview', resource).get('cssSnippets'),
    );
    const folder =
      vscode.workspace.getWorkspaceFolder(resource) ?? vscode.workspace.workspaceFolders?.[0];
    const folderPath = folder?.uri.scheme === 'file' ? folder.uri.fsPath : undefined;

    const loaded: LoadedSnippets = { snippets: [], missing: [] };
    for (const entry of entries) {
      const path = resolveSnippetPath(entry, os.homedir(), folderPath);
      const css = path ? await this.read(path) : null;
      if (css === null) loaded.missing.push(entry);
      else loaded.snippets.push({ name: entry, css });
    }
    return loaded;
  }

  dispose() {
    clearTimeout(this.timer);
    this.configListener.dispose();
    for (const watcher of this.watchers.values()) watcher.dispose();
    this.changed.dispose();
  }

  private read(path: string): Promise<string | null> {
    let file = this.files.get(path);
    if (!file) {
      file = readCss(path);
      this.files.set(path, file);
      this.watch(path);
    }
    return file;
  }

  private watch(path: string) {
    if (this.watchers.has(path)) return;
    const watcher = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(vscode.Uri.file(dirname(path)), basename(path)),
    );
    const reload = () => {
      this.files.delete(path);
      // Saving a file can fire several events; send the new CSS once.
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.changed.fire(), 100);
    };
    watcher.onDidChange(reload);
    watcher.onDidCreate(reload);
    watcher.onDidDelete(reload);
    this.watchers.set(path, watcher);
  }

  /** The setting changed: forget the files and their watchers, and load again. */
  private reset() {
    this.files.clear();
    for (const watcher of this.watchers.values()) watcher.dispose();
    this.watchers.clear();
    this.changed.fire();
  }
}

async function readCss(path: string): Promise<string | null> {
  try {
    const uri = vscode.Uri.file(path);
    const stat = await vscode.workspace.fs.stat(uri);
    if (stat.type & vscode.FileType.Directory || stat.size > MAX_SIZE) return null;
    return new TextDecoder().decode(await vscode.workspace.fs.readFile(uri));
  } catch {
    return null;
  }
}

// Finding the files named in the cssSnippets setting. No VS Code imports, so the unit tests can
// load this file.

import { isAbsolute, join, relative, resolve } from 'node:path';

/** The entries of the cssSnippets setting: non-empty strings, each once. */
export function snippetEntries(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const entries = value
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.trim())
    .filter(Boolean);
  return [...new Set(entries)];
}

/**
 * The file an entry names. `~` stands for the home folder, and a relative path is relative to
 * the workspace folder. Returns undefined for a relative path with no workspace folder, and for a
 * file that isn't a `.css` file.
 */
export function resolveSnippetPath(
  entry: string,
  home: string,
  folder: string | undefined,
): string | undefined {
  let path: string;
  if (entry === '~' || entry.startsWith('~/') || entry.startsWith('~\\')) {
    path = join(home, entry.slice(1));
  } else if (isAbsolute(entry)) {
    path = entry;
  } else if (folder) {
    path = join(folder, entry);
  } else {
    return undefined;
  }
  path = resolve(path);
  return path.toLowerCase().endsWith('.css') ? path : undefined;
}

/** `path` written with `~` when it's in the home folder, so the setting reads shorter. */
export function withTilde(path: string, home: string): string {
  const inHome = relative(home, path);
  if (!inHome || inHome.startsWith('..') || isAbsolute(inHome)) return path;
  return `~/${inHome.split('\\').join('/')}`;
}

/**
 * The cssSnippets setting after taking a vault's snippets: entries for files in the vault's
 * snippets folder are replaced by `files`, and all other entries are kept.
 */
export function mergeSnippetEntries(
  existing: string[],
  snippetsFolder: string,
  files: string[],
  home: string,
): string[] {
  const inFolder = (entry: string) => {
    const path = resolveSnippetPath(entry, home, undefined);
    if (!path) return false;
    const inside = relative(snippetsFolder, path);
    return !inside.startsWith('..') && !isAbsolute(inside);
  };
  const kept = existing.filter((entry) => !inFolder(entry));
  return [...new Set([...kept, ...files.map((file) => withTilde(file, home))])];
}

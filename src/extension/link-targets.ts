// Link text helpers. No VS Code imports, so the unit tests can load this file.

/** True for links that open outside VS Code: any scheme except file:, such as https: or mailto:. */
export function isExternalLink(target: string): boolean {
  return /^[a-z][a-z0-9+.-]+:/i.test(target) && !/^file:/i.test(target);
}

/** The file path of a Markdown link: without `<>`, `?query` or `#heading`, and URL-decoded. */
export function linkPath(target: string): string {
  let path = target.trim();
  if (path.startsWith('<') && path.endsWith('>')) path = path.slice(1, -1);
  path = path.replace(/[?#].*$/, '');
  try {
    path = decodeURIComponent(path);
  } catch {
    // Keep the text as written.
  }
  return path;
}

/** The note name of a wikilink target: `Folder/Note#Heading|alias` → `Folder/Note`. */
export function wikiName(target: string): string {
  return (target.split('|')[0] ?? '').split('#')[0]?.trim() ?? '';
}

/** File names to try for a wikilink name, in order. `Note` may mean `Note.md` or a file named `Note`. */
export function wikiFileNames(name: string): string[] {
  return /\.md$/i.test(name) ? [name] : [`${name}.md`, name];
}

/** Escape glob characters, so a file name can be searched for with findFiles. */
export function escapeGlob(text: string): string {
  return text.replace(/[[\]{}*?]/g, (c) => `[${c}]`);
}

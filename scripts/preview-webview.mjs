// Shows the live preview editor in a normal browser, without VS Code, for working on the webview.
//
//   pnpm run build && pnpm run preview        then open http://localhost:5181
//
// The start page lists the notes in test/fixtures/notes; each opens in the editor in a dark or a
// light theme. The page stands in for the extension: it answers the editor's messages, keeps edits
// in memory (the files on disk don't change), loads images from the notes folder, and opens
// wikilinks to other notes in the preview. Every message the editor sends is logged to the browser
// console and kept in `window.previewHost.messages`. `window.previewHost.setText(text)` sends a
// change the way VS Code does when the file changes outside the editor.
//
// The Aa button opens the display settings panel (in VS Code it's a button in the editor title
// bar). Settings changed in the preview are kept in the browser's local storage, standing in for
// the user settings; `window.previewHost.resetSettings()` clears them.
//
// CSS snippets: `&snippets=a.css,b.css` loads files from test/fixtures/snippets, the way the
// cssSnippets setting does. `window.previewHost.setSnippets([{ name, css }])` sends any CSS.

import { readdir, readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const notesDir = join(root, 'test/fixtures/notes');
const snippetsDir = join(root, 'test/fixtures/snippets');
const port = Number(process.env.PORT ?? 5181);

// The settings' defaults, from package.json, so the preview starts like VS Code does.
const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const defaults = Object.fromEntries(
  manifest.contributes.configuration.flatMap((section) =>
    Object.entries(section.properties).map(([key, value]) => [
      key.replace(/^mdLivePreview\./, ''),
      value.default,
    ]),
  ),
);

// A subset of the CSS variables VS Code sets in webviews, from its Dark Modern and Light Modern themes.
const themes = {
  dark: {
    bodyClass: 'vscode-dark',
    vars: {
      'editor-background': '#1f1f1f',
      'editor-foreground': '#cccccc',
      'editorCursor-foreground': '#aeafad',
      'editor-selectionBackground': '#264f78',
      'editor-inactiveSelectionBackground': '#3a3d41',
      descriptionForeground: '#9d9d9d',
      'editorLineNumber-foreground': '#6e7681',
      'textLink-foreground': '#4daafc',
      'textLink-activeForeground': '#4daafc',
      'textCodeBlock-background': '#2b2b2b',
      'textPreformat-foreground': '#d0d0d0',
      'textPreformat-background': '#3c3c3c',
      'textBlockQuote-border': '#616161',
      'editorWidget-background': '#202020',
      'editorWidget-foreground': '#cccccc',
      'editorWidget-border': '#454545',
      'input-background': '#313131',
      'input-foreground': '#cccccc',
      'button-secondaryBackground': '#313131',
      'button-secondaryForeground': '#cccccc',
      'button-secondaryHoverBackground': '#3c3c3c',
      'button-background': '#0078d4',
      'button-foreground': '#ffffff',
      foreground: '#cccccc',
      focusBorder: '#0078d4',
      'icon-foreground': '#cccccc',
      'widget-border': '#313131',
      'widget-shadow': 'rgba(0, 0, 0, 0.36)',
      'toolbar-hoverBackground': 'rgba(90, 93, 94, 0.31)',
      'list-hoverBackground': '#2a2d2e',
      'list-inactiveSelectionBackground': '#37373d',
      'checkbox-background': '#313131',
      'checkbox-border': '#3c3c3c',
      'checkbox-foreground': '#cccccc',
      'dropdown-background': '#313131',
      'dropdown-border': '#3c3c3c',
      'dropdown-foreground': '#cccccc',
      'input-border': '#3c3c3c',
      'input-placeholderForeground': '#989898',
      'inputOption-activeBackground': 'rgba(36, 137, 219, 0.51)',
      'inputOption-activeBorder': '#2488db',
      'inputOption-activeForeground': '#ffffff',
      'inputValidation-errorBorder': '#be1100',
      'menu-separatorBackground': '#454545',
      'button-border': 'rgba(255, 255, 255, 0.1)',
      'scrollbarSlider-background': 'rgba(121, 121, 121, 0.4)',
      'editor-findMatchHighlightBackground': 'rgba(234, 92, 0, 0.33)',
      'editor-findMatchBackground': '#9e6a03',
      errorForeground: '#f85149',
      'symbolIcon-keywordForeground': '#cccccc',
      'symbolIcon-functionForeground': '#b180d7',
      'symbolIcon-classForeground': '#ee9d28',
      'symbolIcon-variableForeground': '#75beff',
      'symbolIcon-propertyForeground': '#cccccc',
      'debugTokenExpression-string': '#ce9178',
      'debugTokenExpression-number': '#b5cea8',
    },
  },
  light: {
    bodyClass: 'vscode-light',
    vars: {
      'editor-background': '#ffffff',
      'editor-foreground': '#3b3b3b',
      'editorCursor-foreground': '#000000',
      'editor-selectionBackground': '#add6ff',
      'editor-inactiveSelectionBackground': '#e5ebf1',
      descriptionForeground: '#717171',
      'editorLineNumber-foreground': '#6e7681',
      'textLink-foreground': '#005fb8',
      'textLink-activeForeground': '#005fb8',
      'textCodeBlock-background': '#f2f2f2',
      'textPreformat-foreground': '#3b3b3b',
      'textPreformat-background': 'rgba(0, 0, 0, 0.12)',
      'textBlockQuote-border': '#d0d0d0',
      'editorWidget-background': '#f8f8f8',
      'editorWidget-foreground': '#3b3b3b',
      'editorWidget-border': '#e5e5e5',
      'input-background': '#ffffff',
      'input-foreground': '#3b3b3b',
      'button-secondaryBackground': '#e5e5e5',
      'button-secondaryForeground': '#3b3b3b',
      'button-secondaryHoverBackground': '#cccccc',
      'button-background': '#005fb8',
      'button-foreground': '#ffffff',
      foreground: '#3b3b3b',
      focusBorder: '#005fb8',
      'icon-foreground': '#3b3b3b',
      'widget-border': '#e5e5e5',
      'widget-shadow': 'rgba(0, 0, 0, 0.16)',
      'toolbar-hoverBackground': 'rgba(184, 184, 184, 0.31)',
      'list-hoverBackground': '#e8e8e8',
      'list-inactiveSelectionBackground': '#e4e6f1',
      'checkbox-background': '#f8f8f8',
      'checkbox-border': '#cecece',
      'checkbox-foreground': '#3b3b3b',
      'dropdown-background': '#ffffff',
      'dropdown-border': '#cecece',
      'dropdown-foreground': '#3b3b3b',
      'input-border': '#cecece',
      'input-placeholderForeground': '#767676',
      'inputOption-activeBackground': '#bed6ed',
      'inputOption-activeBorder': '#005fb8',
      'inputOption-activeForeground': '#000000',
      'inputValidation-errorBorder': '#be1100',
      'menu-separatorBackground': '#d4d4d4',
      'button-border': 'rgba(0, 0, 0, 0.1)',
      'scrollbarSlider-background': 'rgba(100, 100, 100, 0.4)',
      'editor-findMatchHighlightBackground': 'rgba(234, 92, 0, 0.33)',
      'editor-findMatchBackground': '#a8ac94',
      errorForeground: '#f85149',
      'symbolIcon-keywordForeground': '#3b3b3b',
      'symbolIcon-functionForeground': '#652d90',
      'symbolIcon-classForeground': '#d67e00',
      'symbolIcon-variableForeground': '#007acc',
      'symbolIcon-propertyForeground': '#3b3b3b',
      'debugTokenExpression-string': '#a31515',
      'debugTokenExpression-number': '#098658',
    },
  },
};

const fonts = {
  'font-family': '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  'editor-font-family': 'Menlo, Monaco, "Courier New", monospace',
  'editor-font-size': '12px',
  'font-size': '13px',
};

const contentTypes = {
  '.js': 'text/javascript; charset=utf-8',
  '.map': 'application/json',
  '.md': 'text/markdown; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
};

const escapeHtml = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function noteNames() {
  return (await readdir(notesDir)).filter((name) => name.endsWith('.md')).sort();
}

async function startPage() {
  const rows = (await noteNames())
    .map((name) => {
      const note = encodeURIComponent(name);
      return `<li>${escapeHtml(name)}: <a href="/view?note=${note}&theme=dark">dark</a> · <a href="/view?note=${note}&theme=light">light</a> · <a href="/view?note=${note}&theme=dark&reveal=element">reveal by element</a> · with the sample CSS snippet: <a href="/view?note=${note}&theme=dark&snippets=obsidian-style.css">dark</a> · <a href="/view?note=${note}&theme=light&snippets=obsidian-style.css">light</a></li>`;
    })
    .join('\n');
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><title>Live preview</title>
<style>body { font: 14px -apple-system, sans-serif; margin: 40px; } li { margin: 6px 0; }</style>
</head><body>
<h1>Markdown Live Preview</h1>
<p>Notes in <code>test/fixtures/notes</code>. Edits stay in this page; the files don't change.</p>
<ul>${rows}</ul>
</body></html>`;
}

function editorPage(note, themeName, reveal, snippets) {
  const theme = themes[themeName] ?? themes.dark;
  const vars = { ...fonts, ...theme.vars };
  const css = Object.entries(vars)
    .map(([name, value]) => `--vscode-${name}: ${value};`)
    .join('\n      ');
  const editorFontSize = Number.parseInt(fonts['editor-font-size'], 10);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(note)}</title>
  <style>
    :root {
      ${css}
    }
    html, body { height: 100%; margin: 0; padding: 0; overflow: hidden; }
    /* VS Code's own style for code in webviews. */
    code {
      color: var(--vscode-textPreformat-foreground);
      background-color: var(--vscode-textPreformat-background);
      padding: 1px 3px;
      border-radius: 4px;
    }
    #editor { height: 100%; }
  </style>
  <link rel="stylesheet" href="/webview.css">
</head>
<body class="${theme.bodyClass}">
  <div id="editor"></div>
  <script>
    const note = ${JSON.stringify(note)};
    const theme = ${JSON.stringify(themeName)};
    const snippetNames = ${JSON.stringify(snippets)};
    const sendSnippets = async () => {
      const snippets = [];
      const missing = [];
      for (const name of snippetNames) {
        const response = await fetch('/snippets/' + encodeURIComponent(name));
        if (response.ok) snippets.push({ name, css: await response.text() });
        else missing.push(name);
      }
      reply({ type: 'cssSnippets', snippets, missing });
    };
    const defaults = ${JSON.stringify(defaults)};
    // Settings changed in the preview are kept in the browser, standing in for the user settings.
    const saved = JSON.parse(localStorage.getItem('previewSettings') ?? '{}');
    const config = { ...defaults, ...saved };
    ${reveal === 'element' ? "config.revealSyntax = 'element';" : ''}
    const saveSettings = (values) => {
      for (const [key, value] of Object.entries(values)) {
        if (value === null) delete saved[key];
        else saved[key] = value;
        config[key] = value === null ? defaults[key] : value;
      }
      localStorage.setItem('previewSettings', JSON.stringify(saved));
      reply({ type: 'config', config: { ...config } });
    };
    const messages = [];
    const reply = (message) => window.postMessage(message, '*');
    const encodePath = (path) => path.split('/').map(encodeURIComponent).join('/');
    const noteUrl = (path) => '/notes/' + encodePath(path);
    // The server answers whether a note exists: fetching a missing one would log a 404 error.
    const exists = async (path) => (await fetch('/exists/' + encodePath(path))).json();

    window.previewHost = {
      messages,
      setText: (text) => reply({ type: 'update', text }),
      toggleSettings: () => reply({ type: 'toggleSettings' }),
      setSnippets: (snippets, missing = []) => reply({ type: 'cssSnippets', snippets, missing }),
      // What clicking a heading in the Outline view sends (the line counts from 0).
      revealLine: (line) => reply({ type: 'revealLine', line }),
      resetSettings: () => saveSettings(Object.fromEntries(Object.keys(saved).map((key) => [key, null]))),
    };

    window.acquireVsCodeApi = () => ({
      getState: () => undefined,
      setState: () => {},
      async postMessage(message) {
        messages.push(message);
        console.log('[webview → extension]', message);
        switch (message.type) {
          case 'ready': {
            const text = await (await fetch(noteUrl(note))).text();
            reply({ type: 'init', text, config });
            await sendSnippets();
            break;
          }
          case 'edit':
            reply({ type: 'ack' });
            break;
          case 'setSettings':
            saveSettings(message.values);
            break;
          case 'fontSize': {
            // The same steps as nextFontSize in src/protocol/settings.ts.
            const shown = config.fontSize > 0 ? config.fontSize : ${editorFontSize} + 3;
            const next = message.action === 'reset' ? null
              : Math.min(48, Math.max(8, shown + (message.action === 'increase' ? 1 : -1)));
            saveSettings({ fontSize: next });
            break;
          }
          case 'command':
            if (message.command === 'format') {
              // The options the extension sends with the default format.* settings.
              reply({
                type: 'format',
                options: {
                  punctuation: true,
                  tightLists: true,
                  numberDelimiters: true,
                  listIndent: { useTabs: config.indentWithTabs },
                  tabSize: config.tabSize,
                  compactBlankLines: true,
                  removeHorizontalRules: false,
                  removeAllBlankLines: false,
                },
              });
            } else {
              console.log('[preview] the extension would run', message.command);
            }
            break;
          case 'resolveResource': {
            const name = message.kind === 'wiki'
              ? message.target.split('|')[0].split('#')[0].trim()
              : decodeURIComponent(message.target);
            reply({ type: 'resource', id: message.id, uri: (await exists(name)) ? noteUrl(name) : null });
            break;
          }
          case 'openLink': {
            if (/^https?:/i.test(message.target)) {
              window.open(message.target, '_blank');
            } else if (message.kind === 'wiki') {
              const name = message.target.split('|')[0].split('#')[0].trim() + '.md';
              if (await exists(name)) {
                location.href = '/view?note=' + encodeURIComponent(name) + '&theme=' + theme;
              } else {
                console.log('[preview] the extension would offer to create', name);
              }
            }
            break;
          }
        }
      },
    });
  </script>
  <button id="preview-settings" title="Display settings (in VS Code: the Aa button in the editor title bar)"
    style="position: fixed; right: 16px; bottom: 16px; z-index: 40; font: 13px sans-serif; padding: 4px 10px; cursor: pointer;"
    onclick="previewHost.toggleSettings()">Aa</button>
  <script src="/webview.js"></script>
</body>
</html>`;
}

/** Resolve a path inside `dir`, or return undefined if it points outside it. */
function inside(dir, path) {
  const full = resolve(dir, `.${sep}${path}`);
  return full.startsWith(dir + sep) ? full : undefined;
}

async function sendFile(response, file, method) {
  try {
    if (!(await stat(file)).isFile()) throw new Error('not a file');
    const type = contentTypes[extname(file).toLowerCase()] ?? 'application/octet-stream';
    response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    response.end(method === 'HEAD' ? undefined : await readFile(file));
  } catch {
    response.writeHead(404).end('Not found');
  }
}

createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', `http://${request.headers.host}`);
  const html = (body) => {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end(body);
  };

  if (url.pathname === '/') return html(await startPage());
  if (url.pathname === '/view') {
    const note = url.searchParams.get('note') ?? 'sample.md';
    const snippets = (url.searchParams.get('snippets') ?? '').split(',').filter(Boolean);
    return html(
      editorPage(
        note,
        url.searchParams.get('theme') ?? 'dark',
        url.searchParams.get('reveal'),
        snippets,
      ),
    );
  }
  if (
    ['/webview.js', '/webview.js.map', '/webview.css', '/webview.css.map', '/codicon.ttf'].includes(
      url.pathname,
    )
  ) {
    return sendFile(response, join(root, 'dist', url.pathname.slice(1)), request.method);
  }
  if (url.pathname.startsWith('/snippets/')) {
    const file = inside(snippetsDir, decodeURIComponent(url.pathname.slice('/snippets/'.length)));
    if (file) return sendFile(response, file, request.method);
  }
  // Whether a file in the notes folder exists, always with status 200, so that a missing image
  // or note doesn't show as an error in the browser console.
  if (url.pathname.startsWith('/exists/')) {
    const file = inside(notesDir, decodeURIComponent(url.pathname.slice('/exists/'.length)));
    const found =
      file !== undefined &&
      (await stat(file).then(
        (s) => s.isFile(),
        () => false,
      ));
    response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return response.end(JSON.stringify(found));
  }
  if (url.pathname.startsWith('/notes/')) {
    const file = inside(notesDir, decodeURIComponent(url.pathname.slice('/notes/'.length)));
    if (file) return sendFile(response, file, request.method);
  }
  response.writeHead(404).end('Not found');
}).listen(port, '127.0.0.1', () => {
  console.log(`Live preview: http://localhost:${port}`);
});

import { vscode } from './vscode-api';

// Only the extension can turn a file path into a URL the webview may load,
// so image paths are sent to it and the answers are cached here.

const cache = new Map<string, Promise<string | null>>();
const waiting = new Map<number, (uri: string | null) => void>();
let nextId = 1;

export function resolveResource(target: string, kind: 'path' | 'wiki'): Promise<string | null> {
  const clean = target.trim().replace(/^<(.*)>$/, '$1');
  if (/^(https?:|data:)/i.test(clean)) {
    return Promise.resolve(clean);
  }
  const key = `${kind}:${clean}`;
  let result = cache.get(key);
  if (!result) {
    result = new Promise((resolve) => {
      const id = nextId++;
      waiting.set(id, resolve);
      vscode.postMessage({ type: 'resolveResource', id, target: clean, kind });
    });
    cache.set(key, result);
  }
  return result;
}

export function receiveResource(id: number, uri: string | null) {
  const resolve = waiting.get(id);
  if (resolve) {
    waiting.delete(id);
    resolve(uri);
  }
}

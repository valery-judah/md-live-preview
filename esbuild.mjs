// Builds the extension host code and the webview into dist/.
//
//   node esbuild.mjs               development build
//   node esbuild.mjs --production  minified build for packaging
//   node esbuild.mjs --watch       rebuild on change
//   node esbuild.mjs --tests       also build integration tests into out/

import { rm } from 'node:fs/promises';
import * as esbuild from 'esbuild';

const args = new Set(process.argv.slice(2));
const production = args.has('--production');
const watch = args.has('--watch');
const tests = args.has('--tests');

/** @type {esbuild.BuildOptions} */
const shared = {
  bundle: true,
  sourcemap: !production,
  minify: production,
  logLevel: 'info',
};

/** @type {esbuild.BuildOptions[]} */
const builds = [
  {
    // Runs in the extension host (Node.js inside VS Code).
    ...shared,
    entryPoints: ['src/extension/extension.ts'],
    outfile: 'dist/extension.js',
    platform: 'node',
    target: 'node22',
    format: 'cjs',
    external: ['vscode'],
  },
  {
    // Runs in the webview, a browser page. The CSS it imports goes into dist/webview.css, and the
    // icon font (codicon.ttf) next to it.
    ...shared,
    entryPoints: ['src/webview/main.ts'],
    outfile: 'dist/webview.js',
    platform: 'browser',
    target: 'es2022',
    format: 'iife',
    loader: { '.ttf': 'file' },
    assetNames: '[name]',
  },
];

if (tests) {
  builds.push({
    ...shared,
    entryPoints: ['test/integration/**/*.test.ts'],
    outdir: 'out/test/integration',
    platform: 'node',
    target: 'node22',
    format: 'cjs',
    external: ['vscode', 'mocha'],
  });
}

// A production build starts from an empty dist/, so no files from development builds (such as
// source maps) end up in the package.
if (production) await rm('dist', { recursive: true, force: true });

if (watch) {
  for (const options of builds) {
    const context = await esbuild.context(options);
    await context.watch();
  }
} else {
  await Promise.all(builds.map((options) => esbuild.build(options)));
}

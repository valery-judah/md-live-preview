// Writes dist/ThirdPartyNotices.txt: the license of every npm package whose code goes into the .vsix.
// That is each package in `dependencies` (bundled into dist/) and the packages they depend on.
// `pnpm run build:prod` runs it, so the file matches the installed versions.

import { existsSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const out = process.argv[2] ?? join(root, 'dist', 'ThirdPartyNotices.txt');

/** Finds a package's folder the way Node does: in node_modules of `fromDir` or of a folder above it. */
function findPackage(name, fromDir) {
  for (let dir = fromDir; ; dir = dirname(dir)) {
    const candidate = join(dir, 'node_modules', name, 'package.json');
    if (existsSync(candidate)) return realpathSync(dirname(candidate));
    if (dirname(dir) === dir) return undefined;
  }
}

const packages = new Map(); // "name@version" → { name, version, dir, manifest }

/** Adds a package and the packages it depends on. */
function add(name, fromDir, optional) {
  // Type packages hold no code.
  if (name.startsWith('@types/')) return;
  const dir = findPackage(name, fromDir);
  if (!dir) {
    if (optional) return;
    throw new Error(`Can't find the package ${name} from ${fromDir}`);
  }
  const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const key = `${manifest.name}@${manifest.version}`;
  if (packages.has(key)) return;
  packages.set(key, { name: manifest.name, version: manifest.version, dir, manifest });
  const deps = [
    ...Object.keys(manifest.dependencies ?? {}).map((dep) => [dep, false]),
    ...Object.keys(manifest.optionalDependencies ?? {}).map((dep) => [dep, true]),
  ];
  for (const [dep, depOptional] of deps) add(dep, dir, depOptional);
}

const own = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
for (const name of Object.keys(own.dependencies ?? {})) add(name, root, false);

function licenseText(dir) {
  const files = readdirSync(dir)
    // Such as LICENSE, LICENSE.md, or LICENSE-MIT.txt.
    .filter((file) => /^(licen[cs]e|copying|notice)(-[\w.]+)?(\.(md|txt))?$/i.test(file))
    .sort();
  return files.map((file) => readFileSync(join(dir, file), 'utf8').trim()).join('\n\n');
}

function homepage(manifest) {
  const repo =
    typeof manifest.repository === 'string' ? manifest.repository : manifest.repository?.url;
  return manifest.homepage ?? repo?.replace(/^git\+/, '').replace(/\.git$/, '');
}

const sections = [...packages.values()]
  .sort((a, b) => a.name.localeCompare(b.name))
  .map(({ name, version, dir, manifest }) => {
    const text = licenseText(dir);
    if (!text)
      throw new Error(`${name}@${version} has no license file; add its license text by hand`);
    const lines = [`${name} ${version}`, `License: ${manifest.license ?? 'see below'}`];
    const url = homepage(manifest);
    if (url) lines.push(url);
    return `${lines.join('\n')}\n\n${text}`;
  });

const rule = `\n\n${'-'.repeat(72)}\n\n`;
const header = [
  `${own.displayName} includes the following third-party software.`,
  'Each one is listed with its version and license.',
].join('\n');

writeFileSync(out, `${header}${rule}${sections.join(rule)}\n`);
console.log(`Wrote ${packages.size} licenses to ${out}`);

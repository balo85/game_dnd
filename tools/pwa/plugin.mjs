// Vite plugin: writes the service worker, with the list of the files of this build.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const hash = (data) => createHash('sha256').update(data).digest('hex');

/** Writes `sw.js` for the files in a folder. */
export function writeWorker(dir) {
  const files = {};
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    const path = join(entry.parentPath, entry.name);
    const file = relative(dir, path).replaceAll('\\', '/');
    if (!entry.isFile() || entry.name.startsWith('.') || file === 'sw.js') continue;
    files[file === 'index.html' ? './' : file] = hash(readFileSync(path));
  }
  const list = JSON.stringify(Object.fromEntries(Object.keys(files).sort().map((file) => [file, files[file]])));
  const entry = /src="\.\/(assets\/[^"]+\.js)"/.exec(readFileSync(join(dir, 'index.html'), 'utf8'))?.[1];
  if (!entry) throw new Error('No entry script in index.html');
  const text = readFileSync(new URL('./sw.js', import.meta.url), 'utf8');
  writeFileSync(join(dir, 'sw.js'), text.replace('__VERSION__', hash(text + list).slice(0, 12)).replace('__FILES__', () => list).replace('__ENTRY__', entry));
}

export function offline() {
  let outDir;
  return {
    name: 'offline',
    apply: 'build',
    configResolved(config) { outDir = resolve(config.root, config.build.outDir); },
    closeBundle() { writeWorker(outDir); },
  };
}

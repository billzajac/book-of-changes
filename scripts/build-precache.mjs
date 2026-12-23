// Write the precache block into app/sw.js: the app id (from <html data-app>), a content version, one
// version per lazy folder, and the files to precache. (Core script.)
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP_DIR = fileURLToPath(new URL('../app/', import.meta.url));
// Never precached: the service worker itself, the page (precached as './'), the dev phone frame, icon sources.
const SKIP = [/^build\.json$/, /^sw\.js$/, /^index\.html$/, /^phone\.(html|js)$/, /^icons\/src\//, /^_headers$/];
// Cached on first use, never at install: the search model, the chapter-search model and its runtime (ort/), the
// search index, audio, and large pictures (sw.js keeps a cache for each).
export const LAZY = ['model/', 'ort/', 'data/search/', 'audio/', 'art/lazy/'];
const MARKERS = /\/\/ <precache>[\s\S]*?\/\/ <\/precache>/;
const posixRel = (from, p) => relative(from, p).split(sep).join('/');

/** The app id in <html data-app="…">; storage keys and cache names start with it. */
export function readApp(indexHtml) {
  const m = /<html\b[^>]*\sdata-app=(["'])([\w.-]+)\1/.exec(indexHtml);
  if (!m) throw new Error('index.html: the <html> tag needs data-app="<app id>"');
  return m[2];
}

/** 8 hex over every file under <root>/<dir> (name and bytes), in a stable order; `skip` names paths inside <dir>. */
function hashDir(root, dir, skip = []) {
  const h = createHash('sha256');
  const walk = (d) => {
    let names;
    try { names = readdirSync(d).sort(); } catch { return; } // no such folder yet
    for (const name of names) {
      if (name.startsWith('.')) continue;
      const p = join(d, name);
      if (skip.includes(posixRel(join(root, dir), p))) continue;
      if (statSync(p).isDirectory()) walk(p);
      else { h.update(posixRel(root, p)); h.update(readFileSync(p)); }
    }
  };
  walk(join(root, dir));
  return h.digest('hex').slice(0, 8);
}

/** The files to precache, relative to the app folder. Names that start with '.' are never deployed, so never listed. */
export function listFiles(dir = APP_DIR) {
  const out = [];
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      if (name.startsWith('.')) continue;
      const p = join(d, name);
      if (statSync(p).isDirectory()) { walk(p); continue; }
      const rel = posixRel(dir, p);
      if (!SKIP.some((re) => re.test(rel)) && !LAZY.some((l) => rel.startsWith(l))) out.push(rel);
    }
  };
  walk(dir);
  return out.sort();
}

/** The checksum of a file, as the browser's `integrity` check takes it (base64 of its SHA-256). */
const sumOf = (p) => createHash('sha256').update(readFileSync(p)).digest('base64');

/**
 * path -> the first 12 characters of its checksum, for the files cached on first use. Not the Listen recordings
 * (audio/listen/): a changed recording has a new address.
 */
export function lazySums(dir = APP_DIR) {
  const out = {};
  const walk = (d) => {
    let names;
    try { names = readdirSync(d).sort(); } catch { return; } // no such folder yet
    for (const name of names) {
      const p = join(d, name);
      const rel = posixRel(dir, p);
      if (name.startsWith('.') || rel === 'audio/listen') continue;
      if (statSync(p).isDirectory()) walk(p); else out[rel] = sumOf(p).slice(0, 12);
    }
  };
  for (const l of LAZY) walk(join(dir, l));
  return out;
}

/** sums: the checksum of each file, in the order of files. lazy: lazySums(). */
export function precacheBlock({ app, version, model, bge, search, audio, art, files, sums, lazy }) {
  return [
    '// <precache>',
    `const APP = '${app}';`,
    `const VERSION = '${version}';`,
    `const MODEL_VERSION = '${model}';`,
    `const BGE_VERSION = '${bge}';`,
    `const SEARCH_VERSION = '${search}';`,
    `const AUDIO_VERSION = '${audio}';`,
    `const ART_VERSION = '${art}';`,
    `const FILES = ${JSON.stringify(files, null, 1)};`,
    `const SUMS = ${JSON.stringify(sums, null, 1)};`,
    `const LAZY_SUMS = ${JSON.stringify(lazy, null, 1)};`,
    '// </precache>',
  ].join('\n');
}

export function build(dir = APP_DIR) {
  const app = readApp(readFileSync(join(dir, 'index.html'), 'utf8'));
  const files = listFiles(dir);
  const h = createHash('sha256');
  for (const f of ['index.html', ...files]) { h.update(f); h.update(readFileSync(join(dir, f))); }
  const version = h.digest('hex').slice(0, 12);
  const block = precacheBlock({
    app, version,
    // The chapter-search model (model/bge/, 34 MB) and its runtime (ort/) share one cache, apart from the 4 MB
    // search model: a change to one does not fetch the other again.
    model: hashDir(dir, 'model', ['bge']), bge: hashDir(dir, 'model/bge') + hashDir(dir, 'ort'),
    search: hashDir(dir, 'data/search'),
    audio: hashDir(dir, 'audio', ['listen']), // Listen recordings have their own cache, pruned by data/listen.json
    art: hashDir(dir, 'art/lazy'),
    files: ['./', ...files],
    sums: ['index.html', ...files].map((f) => sumOf(join(dir, f))),
    lazy: lazySums(dir),
  });
  const swPath = join(dir, 'sw.js');
  const sw = readFileSync(swPath, 'utf8');
  if (!MARKERS.test(sw)) throw new Error('sw.js: the // <precache> and // </precache> markers are missing');
  writeFileSync(swPath, sw.replace(MARKERS, () => block));
  return { app, version, files };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { app, version, files } = build();
  console.log(`precache ${version}: ${files.length + 1} files (app ${app})`);
}

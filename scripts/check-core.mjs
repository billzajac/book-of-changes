// The core boundary. A core file (CORE below) imports only core files and names no text and no app:
// the next text copies the core as it is. No file under app/js uses innerHTML.
// Run directly: prints each problem, then a summary line; exits 1 when there is a problem.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readApp } from './build-precache.mjs';

export const CORE = [
  /^app\/js\/core\/.+\.js$/, /^app\/css\/(core|column)\.css$/, /^app\/css\/journal-browser\.css$/, /^app\/sw\.js$/,
  /^worker\/(index|sync|analytics|body)\.js$/, /^worker\/[\w-]+\.sql$/,
  /^scripts\/(check-core|build-precache)\.mjs$/, /^scripts\/core\/.+\.(mjs|js|sh|py)$/, /^tests\/core\/.+\.js$/,
];
export const isCore = (path) => CORE.some((re) => re.test(path));

// Words that name a text, or that were left over from the app the core came from.
const WORDS = [/\bhexagram\b/i, /\byarrow\b/i, /\btrigram\b/i, /易|卦/, /\btao\b/i, /tao_/i, /tensor\.group/i];
const WORDS_EXEMPT = new Set(['scripts/check-core.mjs', 'tests/core/check-core.test.js']); // they must spell the words out
// The test of these rules holds bad imports as strings: they are its inputs, not its imports.
const IMPORTS_EXEMPT = new Set(['tests/core/check-core.test.js']);
const INNER_HTML = /\.innerHTML\s*=|insertAdjacentHTML|outerHTML\s*=/;
// build-precache writes the app id into this block of sw.js; the rest of sw.js must not name it.
const PRECACHE_BLOCK = /\/\/ <precache>[\s\S]*?\/\/ <\/precache>/;

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Every module a file loads: [specifier, resolved repository path or null for a package]. */
function imports(path, src) {
  const out = [];
  const resolve = (spec, base) => posix.normalize(spec.startsWith('/') ? posix.join('app', spec) : posix.join(base, spec));
  // A module specifier: a relative path, or a package / node: module (null).
  const add = (spec, base) => { spec = spec.split(/[?#]/)[0]; out.push([spec, /^\.{1,2}\//.test(spec) || spec.startsWith('/') ? resolve(spec, base) : null]); };
  const dir = posix.dirname(path);
  for (const m of src.matchAll(/\bfrom\s*['"]([^'"]+)['"]/g)) add(m[1], dir);
  for (const m of src.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) add(m[1], dir);
  for (const m of src.matchAll(/(?:^|[;\n])\s*import\s*['"]([^'"]+)['"]/g)) add(m[1], dir);
  // importScripts takes URLs relative to the worker (app/); one on another host is never a core file.
  for (const m of src.matchAll(/\bimportScripts\s*\(([^)]*)\)/g)) {
    for (const [, spec] of m[1].matchAll(/['"]([^'"]+)['"]/g)) out.push([spec, /^[a-z][\w+.-]*:/i.test(spec) ? spec : resolve(spec.split(/[?#]/)[0], 'app')]);
  }
  return out;
}

/**
 * @param {{path: string, src: string}[]} files  repository paths, with / separators
 * @param {{app?: string}} [o]  the pack's app id: a core file must not quote it
 * @returns {string[]} problems, each "<path>: <reason>"
 */
export function checkCore(files, { app } = {}) {
  const problems = [];
  const appRe = app ? new RegExp(`['"\`]${escape(app)}[-.:_'"\`]`) : null;
  for (const { path, src } of files) {
    if (/^app\/js\/.+\.js$/.test(path) && INNER_HTML.test(src)) problems.push(`${path}: uses innerHTML`);
    if (!isCore(path)) continue;
    if (!WORDS_EXEMPT.has(path)) {
      const words = path === 'app/sw.js' ? src.replace(PRECACHE_BLOCK, '') : src;
      for (const re of WORDS) if (re.test(words)) problems.push(`${path}: names a text or another app (${re})`);
      if (appRe?.test(words)) problems.push(`${path}: quotes the app id "${app}" (pass it in from the pack)`);
    }
    if (IMPORTS_EXEMPT.has(path)) continue;
    for (const [spec, target] of imports(path, src)) if (target !== null && !isCore(target)) problems.push(`${path}: imports ${spec}, which is not a core file`);
  }
  return problems;
}

/** Every core file and every app/js/**\/*.js under the repository root, with its source. */
export function repoFiles(root) {
  const base = fileURLToPath(root);
  const out = [];
  const walk = (rel) => {
    for (const name of readdirSync(posix.join(base, rel)).sort()) {
      if (name.startsWith('.') || name === 'node_modules') continue;
      const p = rel ? `${rel}/${name}` : name;
      if (statSync(posix.join(base, p)).isDirectory()) walk(p);
      else if (isCore(p) || /^app\/js\/.+\.js$/.test(p)) out.push({ path: p, src: readFileSync(posix.join(base, p), 'utf8') });
    }
  };
  for (const top of ['app', 'worker', 'scripts', 'tests']) if (existsSync(posix.join(base, top))) walk(top);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL('../', import.meta.url);
  const app = readApp(readFileSync(new URL('app/index.html', root), 'utf8'));
  const problems = checkCore(repoFiles(root), { app });
  for (const p of problems) console.log(p);
  console.log(problems.length ? `${problems.length} core problem(s).` : 'core OK: text-agnostic, no innerHTML.');
  process.exitCode = problems.length ? 1 : 0;
}

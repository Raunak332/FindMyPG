// Copies the site into dist/, filling {{PLACEHOLDERS}} from site.config.json
// (or from environment variables of the same name, which win).
// Fails if any placeholder in a page is left empty, so an unfinished policy is never deployed.
// Usage: node build.mjs            (strict, for deploys)
//        node build.mjs --preview  (leaves empty values visible as {{NAME}}, for local review)
import { cpSync, readFileSync, writeFileSync, readdirSync, statSync, rmSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const out = join(root, 'dist');
const preview = process.argv.includes('--preview');
const config = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8'));
for (const key of Object.keys(config)) {
  if (process.env[key]) config[key] = process.env[key];
}

rmSync(out, { recursive: true, force: true });
for (const entry of ['index.html', 'privacy', 'delete-account', 'assets']) {
  cpSync(join(root, entry), join(out, entry), { recursive: true });
}

const escapeHtml = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// May be left empty: the deletion page then falls back to the app and email options.
const OPTIONAL = new Set(['API_BASE_URL', 'TURNSTILE_SITE_KEY']);
const missing = new Set();

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const file = join(dir, name);
    if (statSync(file).isDirectory()) { walk(file); continue; }
    const ext = extname(name);
    if (ext !== '.html' && ext !== '.js') continue;
    const text = readFileSync(file, 'utf8').replace(/\{\{([A-Z_]+)\}\}/g, (match, key) => {
      const value = config[key];
      if (value === undefined || value === '') {
        if (OPTIONAL.has(key)) return '';
        if (!(key in config) || !preview) missing.add(key);
        return match;
      }
      return ext === '.html' ? escapeHtml(value) : JSON.stringify(value).slice(1, -1);
    });
    writeFileSync(file, text);
  }
}
walk(out);

if (missing.size) {
  console.error(`Fill these in site.config.json (or as environment variables): ${[...missing].join(', ')}`);
  process.exit(1);
}
console.log(`Built ${out}${preview ? ' (preview)' : ''}`);

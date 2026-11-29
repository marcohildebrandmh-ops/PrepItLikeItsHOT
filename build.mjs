import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ICON_SET = 'lucide-static@0.468.0 (ISC)';
export const APP_VERSION = '1.0.0';
export const LANGS = ['en', 'de', 'fr', 'es'];
export const EMOJI_RE = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{1F1E6}-\u{1F1FF}]|\p{Emoji_Presentation}/u;

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = join(ROOT, 'src');
const TEXT_EXT = /\.(js|mjs|css|json|html|svg|md|txt|webmanifest)$/i;
const PLACEHOLDERS = ['<!--STYLE-->', '<!--PREPAINT-->', '<!--SPRITE-->', '<!--DATA-->', '<!--SCRIPT-->', '<!--CSP-->'];

const rel = (p) => relative(ROOT, p).split(sep).join('/');
const read = (p) => readFileSync(p, 'utf8');
const sha = (s, enc = 'hex') => createHash('sha256').update(s).digest(enc);

function walk(dir, filter = () => true) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p, filter));
    else if (filter(p)) out.push(p);
  }
  return out.sort((a, b) => rel(a).localeCompare(rel(b), 'en'));
}

function list(dir, ext) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((n) => n.endsWith(ext)).sort().map((n) => join(dir, n))
    .filter((p) => statSync(p).isFile());
}

export function findEmoji(text) {
  const hits = [];
  const g = new RegExp(EMOJI_RE.source, 'gu');
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    for (const m of line.matchAll(g)) {
      const cp = [...m[0]].map((c) => 'U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')).join(' ');
      hits.push({ line: i + 1, col: m.index + 1, cp });
    }
  });
  return hits;
}

function flatKeys(obj, prefix = '') {
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) keys.push(...flatKeys(v, path));
    else keys.push(path);
  }
  return keys;
}

function gateEmoji(files, errors) {
  for (const { name, text } of files) {
    for (const h of findEmoji(text)) errors.push(`emoji ${h.cp} in ${name}:${h.line}:${h.col}`);
  }
}

function gateDebug(errors) {
  const re = /\bconsole\.log\s*\(|\bdebugger\b/;
  for (const p of [...walk(join(SRC, 'core'), (f) => f.endsWith('.js')), ...walk(join(SRC, 'modules'), (f) => f.endsWith('.js'))]) {
    read(p).split('\n').forEach((line, i) => {
      if (re.test(line)) errors.push(`console.log/debugger in ${rel(p)}:${i + 1}`);
    });
  }
}

/* Leaflet writes string tooltip/popup content with innerHTML, so content must be a DOM node or a
   function returning one. Raw HTML assignment is not allowed anywhere in core or modules. */
const HTML_SINK_RULES = [
  { re: /\.bind(?:Tooltip|Popup)\(\s*[`'"]/, msg: 'bindTooltip/bindPopup with a string literal (pass a DOM node)' },
  { re: /\.bind(?:Tooltip|Popup)\(\s*t\(/, msg: 'bindTooltip/bindPopup with a translated string (pass a DOM node)' },
  { re: /\.(?:innerHTML|outerHTML)\s*\+?=(?!=)/, msg: 'innerHTML/outerHTML assignment' },
  { re: /\.insertAdjacentHTML\s*\(/, msg: 'insertAdjacentHTML' },
  { re: /\.setContent\(\s*[`'"]/, msg: 'Leaflet setContent with a string literal (pass a DOM node)' },
];

function gateHtmlSinks(errors) {
  for (const p of [...walk(join(SRC, 'core'), (f) => f.endsWith('.js')), ...walk(join(SRC, 'modules'), (f) => f.endsWith('.js'))]) {
    read(p).split('\n').forEach((line, i) => {
      for (const rule of HTML_SINK_RULES) if (rule.re.test(line)) errors.push(`${rule.msg} in ${rel(p)}:${i + 1}`);
    });
  }
}

function loadJson(errors) {
  const json = new Map();
  for (const p of walk(SRC, (f) => f.endsWith('.json'))) {
    try {
      json.set(p, JSON.parse(read(p)));
    } catch (e) {
      errors.push(`invalid JSON in ${rel(p)}: ${e.message}`);
    }
  }
  return json;
}

function loadI18n(json, errors) {
  const bundles = {};
  for (const lang of LANGS) {
    bundles[lang] = {};
    for (const p of list(join(SRC, 'i18n', lang), '.json')) {
      const ns = p.split(sep).pop().replace(/\.json$/, '');
      if (json.has(p)) bundles[lang][ns] = json.get(p);
    }
  }
  const namespaces = [...new Set(LANGS.flatMap((l) => Object.keys(bundles[l])))].sort();
  for (const ns of namespaces) {
    const ref = bundles.en[ns];
    if (!ref) {
      errors.push(`i18n: namespace "${ns}" missing in en`);
      continue;
    }
    const refKeys = new Set(flatKeys(ref));
    for (const lang of LANGS.filter((l) => l !== 'en')) {
      const other = bundles[lang][ns];
      if (!other) {
        errors.push(`i18n: namespace "${ns}" missing in ${lang}`);
        continue;
      }
      const keys = new Set(flatKeys(other));
      for (const k of refKeys) if (!keys.has(k)) errors.push(`i18n: ${lang}/${ns}.json is missing key "${k}"`);
      for (const k of keys) if (!refKeys.has(k)) errors.push(`i18n: ${lang}/${ns}.json has extra key "${k}" (not in en)`);
    }
  }
  return { bundles, namespaces };
}

function srcTextFiles() {
  return walk(SRC, (f) => TEXT_EXT.test(f)).map((p) => ({ name: rel(p), text: read(p) }));
}

export function runGates() {
  const errors = [];
  gateEmoji(srcTextFiles(), errors);
  gateDebug(errors);
  gateHtmlSinks(errors);
  const json = loadJson(errors);
  const i18n = loadI18n(json, errors);
  return { errors, json, i18n };
}

const escScript = (s) => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const escJson = (o) => JSON.stringify(o).replace(/</g, '\\u003c').replace(/[\u2028]/g, '\\u2028').replace(/[\u2029]/g, '\\u2029');

function buildSprite() {
  const files = list(join(SRC, 'icons'), '.svg');
  const symbols = files.map((p) => {
    const name = p.split(sep).pop().replace(/\.svg$/, '');
    const text = read(p);
    const m = text.match(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/);
    if (!m) throw new Error(`icon ${rel(p)} has no <svg> root`);
    const viewBox = (m[1].match(/viewBox="([^"]+)"/) || [, '0 0 24 24'])[1];
    const inner = m[2].replace(/\s*\n\s*/g, '').replace(/\s+\/>/g, '/>').trim();
    return `<symbol id="i-${name}" viewBox="${viewBox}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${inner}</symbol>`;
  });
  const sprite = `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" width="0" height="0" class="icon-sprite">${symbols.join('')}</svg>`;
  return { sprite, count: files.length };
}

function wrapModule(p) {
  return `/* ${rel(p)} */\n;(function () {\n'use strict';\n${read(p).trim()}\n})();`;
}

function buildScript() {
  const vendor = list(join(SRC, 'vendor'), '.js');
  const coreDir = join(SRC, 'core');
  const core = list(coreDir, '.js');
  const registry = join(coreDir, 'registry.js');
  if (!core.includes(registry)) throw new Error('src/core/registry.js is required');
  const coreOrdered = [registry, ...core.filter((p) => p !== registry)];
  const modules = walk(join(SRC, 'modules'), (f) => f.endsWith('.js'));
  const parts = [
    ...vendor.map((p) => `/* ${rel(p)} */\n${read(p).trim()}\n;`),
    ...coreOrdered.map(wrapModule),
    ...modules.map(wrapModule),
  ];
  return { script: escScript(parts.join('\n').replace(/\r\n?/g, '\n')), vendor: vendor.length, core: core.length, modules: modules.length };
}

function buildStyle() {
  const files = [
    ...list(join(SRC, 'styles'), '.css'),
    ...list(join(SRC, 'vendor'), '.css'),
    ...walk(join(SRC, 'modules'), (f) => f.endsWith('.css')),
  ];
  /* line endings are normalised because the HTML parser turns CR LF into LF before the CSP hash is checked */
  return files.map((p) => `/* ${rel(p)} */\n${read(p).trim()}`).join('\n').replace(/\r\n?/g, '\n').replace(/<\/style/gi, '<\\/style');
}

/* Tiny head script that applies the saved design before the first paint (its own CSP hash). */
function buildPrepaint() {
  const p = join(SRC, 'head', 'prepaint.js');
  if (!existsSync(p)) return '';
  return escScript(read(p).trim().replace(/\r\n?/g, '\n'));
}

function buildData(json, bundles, buildInfo) {
  const blocks = [];
  for (const lang of LANGS) {
    blocks.push(`<script type="application/json" id="i18n-${lang}">${escJson(bundles[lang])}</script>`);
  }
  for (const p of list(join(SRC, 'data'), '.json')) {
    const name = p.split(sep).pop().replace(/\.json$/, '');
    if (json.has(p)) blocks.push(`<script type="application/json" id="data-${name}">${escJson(json.get(p))}</script>`);
  }
  blocks.push(`<script type="application/json" id="build-info">${escJson(buildInfo)}</script>`);
  return blocks.join('\n');
}

function fail(errors) {
  process.stderr.write(`\nBuild gates failed (${errors.length}):\n`);
  for (const e of errors) process.stderr.write(`  - ${e}\n`);
  process.stderr.write('\n');
  process.exit(1);
}

function build({ checkOnly }) {
  const { errors, json, i18n } = runGates();
  if (errors.length) fail(errors);
  if (checkOnly) {
    process.stdout.write(`PREPPER gates passed (emoji, debug statements, HTML sinks, JSON, i18n parity across ${LANGS.join('/')}, ${i18n.namespaces.length} namespaces).\n`);
    return;
  }

  const templatePath = join(SRC, 'index.html');
  if (!existsSync(templatePath)) fail(['src/index.html template missing']);
  const template = read(templatePath);
  const missing = PLACEHOLDERS.filter((ph) => !template.includes(ph));
  if (missing.length) fail([`src/index.html is missing placeholders: ${missing.join(', ')}`]);

  const { sprite, count: icons } = buildSprite();
  const style = buildStyle();
  const { script, vendor, core, modules } = buildScript();
  const contentHash = sha([style, script, sprite, JSON.stringify(i18n.bundles)].join('\n')).slice(0, 10);
  const buildInfo = { version: APP_VERSION, hash: contentHash, icons: ICON_SET };
  const data = buildData(json, i18n.bundles, buildInfo);
  const scriptHash = sha(script, 'base64');
  const prepaint = buildPrepaint();
  const prepaintSrc = prepaint ? ` 'sha256-${sha(prepaint, 'base64')}'` : '';
  const styleText = `\n${style}\n`;
  const styleHash = sha(styleText, 'base64');
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'sha256-${scriptHash}'${prepaintSrc}`,
    `style-src 'self' 'sha256-${styleHash}'`,
    "img-src 'self' data: blob: https:",
    "connect-src 'self' https:",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-src 'none'",
  ].join('; ');

  const html = template
    .replace('<!--CSP-->', () => `<meta http-equiv="Content-Security-Policy" content="${csp}">`)
    .replace('<!--STYLE-->', () => `<style>${styleText}</style>`)
    .replace('<!--PREPAINT-->', () => (prepaint ? `<script>${prepaint}</script>` : ''))
    .replace('<!--SPRITE-->', () => sprite)
    .replace('<!--DATA-->', () => data)
    .replace('<!--SCRIPT-->', () => `<script>${script}</script>`);

  const outErrors = [];
  gateEmoji([{ name: 'index.html', text: html }], outErrors);
  if (outErrors.length) fail(outErrors);

  writeFileSync(join(ROOT, 'index.html'), html);

  let swNote = 'skipped (no src/pwa/sw.js)';
  const swSrc = join(SRC, 'pwa', 'sw.js');
  if (existsSync(swSrc)) {
    /* manifest and PWA icons are served cache-first, so they are part of the version */
    const pwaFiles = [join(ROOT, 'manifest.webmanifest'), ...walk(join(ROOT, 'icons'))].filter((f) => existsSync(f));
    const versionHash = createHash('sha256').update(html);
    for (const f of pwaFiles) versionHash.update(`\n${rel(f)}\n`).update(readFileSync(f));
    const version = versionHash.digest('hex').slice(0, 12);
    writeFileSync(join(ROOT, 'sw.js'), read(swSrc).replaceAll('__VERSION__', version));
    swNote = `sw.js written (version ${version})`;
  }

  const kb = (n) => `${(n / 1024).toFixed(1)} KiB`;
  const lines = [
    `PREPPER ${APP_VERSION} build ${contentHash}`,
    `  index.html   ${kb(Buffer.byteLength(html))} (script ${kb(Buffer.byteLength(script))}, style ${kb(Buffer.byteLength(style))})`,
    `  scripts      ${vendor} vendor, ${core} core, ${modules} module files`,
    `  icons        ${icons} from ${ICON_SET}`,
    `  i18n         ${LANGS.join('/')} x ${i18n.namespaces.length} namespaces: ${i18n.namespaces.join(', ')}`,
    `  data         ${list(join(SRC, 'data'), '.json').length} files`,
    `  service      ${swNote}`,
  ];
  process.stdout.write(lines.join('\n') + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    build({ checkOnly: process.argv.includes('--check') });
  } catch (e) {
    fail([e.message]);
  }
}

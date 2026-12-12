import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const EDGEONE_CONFIG_PATH = path.join(ROOT_DIR, 'edgeone.json');
const EXPECTED_ADMIN_URL =
  'https://echo-works-support-20261209.myworkspace-0851.chatgpt.site/admin/sponsors/';

async function exists(filePath) {
  try {
    const stat = await fs.stat(filePath);
    return stat.isFile();
  } catch {
    return false;
  }
}

async function listDistFiles(dir, acc = []) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await listDistFiles(full, acc);
    } else if (entry.isFile()) {
      acc.push(full);
    }
  }
  return acc;
}

async function resolvesInDist(webPath, rewriteMap) {
  const clean = webPath.split('#')[0].split('?')[0].trim();
  const mapped = rewriteMap.get(clean) || clean;
  const rel = mapped.replace(/^\/+/, '');
  if (!rel) {
    return exists(path.join(DIST_DIR, 'index.html'));
  }
  const direct = path.join(DIST_DIR, rel);
  if (await exists(direct)) return true;
  const asIndex = path.join(DIST_DIR, rel, 'index.html');
  if (await exists(asIndex)) return true;
  return false;
}

async function main() {
  const edgeoneConfig = JSON.parse(await fs.readFile(EDGEONE_CONFIG_PATH, 'utf8'));
  const rewrites = Array.isArray(edgeoneConfig.rewrites) ? edgeoneConfig.rewrites : [];
  const rewriteMap = new Map();
  for (const rule of rewrites) {
    if (rule?.source && rule?.destination) {
      rewriteMap.set(rule.source, rule.destination);
    }
  }
  if (rewriteMap.get('/api/supporters') !== '/api/supporters.json') {
    throw new Error('edgeone.json missing /api/supporters -> /api/supporters.json rewrite');
  }

  const requiredFiles = [
    'index.html',
    'resources/index.html',
    'projects/tfd-offline/index.html',
    'support/index.html',
    'api/supporters',
    'api/supporters.json',
    'app.mjs',
    'edgeone.json',
  ];
  for (const rel of requiredFiles) {
    const full = path.join(DIST_DIR, rel);
    if (!(await exists(full))) {
      throw new Error(`Missing required file: dist/${rel}`);
    }
  }

  const supportersJsonRaw = await fs.readFile(path.join(DIST_DIR, 'api', 'supporters.json'), 'utf8');
  const supportersDirectRaw = await fs.readFile(path.join(DIST_DIR, 'api', 'supporters'), 'utf8');
  if (supportersJsonRaw !== supportersDirectRaw) {
    throw new Error('dist/api/supporters and dist/api/supporters.json differ');
  }

  const supporters = JSON.parse(supportersJsonRaw);
  if (
    typeof supporters.publishedAt !== 'string' ||
    !supporters.publishedAt.trim() ||
    !Array.isArray(supporters.supporters) ||
    supporters.supporters.length === 0
  ) {
    throw new Error('dist/api/supporters.json failed schema verification');
  }

  const distEdgeone = JSON.parse(await fs.readFile(path.join(DIST_DIR, 'edgeone.json'), 'utf8'));
  if (!distEdgeone || typeof distEdgeone !== 'object') {
    throw new Error('dist/edgeone.json is invalid');
  }

  const appMjs = await fs.readFile(path.join(DIST_DIR, 'app.mjs'), 'utf8');
  if (!appMjs.includes('/api/supporters.json')) {
    throw new Error('dist/app.mjs must fetch /api/supporters.json');
  }

  const allFiles = await listDistFiles(DIST_DIR);
  const distHeaderMap = new Map(
    (Array.isArray(distEdgeone.headers) ? distEdgeone.headers : []).map((rule) => [
      rule?.source,
      Array.isArray(rule?.headers) ? rule.headers : [],
    ])
  );
  for (const file of allFiles) {
    if (!file.endsWith('.mjs')) continue;
    const rel = path.relative(DIST_DIR, file).split(path.sep).join('/');
    const headerRules = distHeaderMap.get(`/${rel}`) || [];
    const hasJsMime = headerRules.some(
      (h) =>
        String(h?.key || '').toLowerCase() === 'content-type' &&
        String(h?.value || '').toLowerCase().includes('text/javascript')
    );
    if (!hasJsMime) {
      throw new Error(`dist/edgeone.json missing text/javascript Content-Type header for /${rel}`);
    }
  }

  const htmlFiles = allFiles.filter((file) => file.endsWith('.html'));
  const linkRegex = /(?:href|src)=(["'])(\/[^"']*)\1/gi;

  for (const htmlFile of htmlFiles) {
    const html = await fs.readFile(htmlFile, 'utf8');
    if (html.includes('__CF$cv$params')) {
      throw new Error(`Found Cloudflare beacon script in ${path.relative(ROOT_DIR, htmlFile)}`);
    }

    let match;
    while ((match = linkRegex.exec(html)) !== null) {
      const target = match[2];
      if (!target || target.startsWith('//') || target.startsWith('/admin/')) {
        continue;
      }
      const ok = await resolvesInDist(target, rewriteMap);
      if (!ok) {
        throw new Error(
          `Broken internal link "${target}" in ${path.relative(ROOT_DIR, htmlFile)}`
        );
      }
    }
  }

  const supportHtml = await fs.readFile(path.join(DIST_DIR, 'support', 'index.html'), 'utf8');
  if (!supportHtml.includes(EXPECTED_ADMIN_URL)) {
    throw new Error('dist/support/index.html missing rewritten admin URL');
  }
  if (/href=(["'])\/admin\/sponsors/i.test(supportHtml)) {
    throw new Error('dist/support/index.html still contains relative /admin/sponsors link');
  }

  const specialFiles = new Set(['api/supporters', 'api/supporters.json', 'edgeone.json']);
  const assetCount = allFiles.filter((file) => {
    if (file.endsWith('.html')) return false;
    const rel = path.relative(DIST_DIR, file).split(path.sep).join('/');
    return !specialFiles.has(rel);
  }).length;
  console.log(
    `Verified OK: ${htmlFiles.length} HTML pages, ${assetCount} assets, ${supporters.supporters.length} supporters (publishedAt=${supporters.publishedAt}).`
  );
}

main().catch((error) => {
  console.error(error?.stack || String(error));
  process.exit(1);
});

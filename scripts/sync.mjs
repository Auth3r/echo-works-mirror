import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const TMP_DIR = path.join(ROOT_DIR, 'dist.tmp');
const MANIFEST_PATH = path.join(ROOT_DIR, 'sync-manifest.json');

const ORIGIN_URL = (
  process.env.ORIGIN_URL || 'https://echo-works-support-20261209.myworkspace-0851.chatgpt.site'
).replace(/\/+$/, '');

const SEED_ROUTES = ['/', '/resources/', '/projects/tfd-offline/', '/support/'];
const EXCLUDED_PREFIXES = ['/admin', '/signin-with-chatgpt', '/cdn-cgi'];
const MAX_PATHS = 200;
const FETCH_TIMEOUT_MS = 20_000;
const USER_AGENT = 'Mozilla/5.0';

function normalizeWebPath(rawPath, baseWebPath = '/') {
  if (!rawPath || rawPath.startsWith('//')) return null;
  const clean = rawPath.split('#')[0].split('?')[0].trim();
  if (!clean) return null;
  let resolved;
  if (clean.startsWith('/')) {
    resolved = path.posix.normalize(clean);
  } else if (clean.startsWith('./') || clean.startsWith('../')) {
    const baseDir = baseWebPath.endsWith('/') ? baseWebPath : path.posix.dirname(baseWebPath);
    resolved = path.posix.normalize(path.posix.join(baseDir, clean));
  } else {
    return null;
  }
  if (!resolved.startsWith('/')) return null;
  return resolved;
}

function isExcluded(webPath) {
  return EXCLUDED_PREFIXES.some(
    (prefix) => webPath === prefix || webPath.startsWith(`${prefix}/`)
  );
}

function mirrorWebPath(webPath) {
  return webPath.endsWith('.mjs') ? `${webPath.slice(0, -4)}.js` : webPath;
}

function resolveDiskPath(baseDir, webPath, isHtml) {
  const rel = webPath.replace(/^\/+/, '');
  if (isHtml) {
    if (!rel) return path.join(baseDir, 'index.html');
    if (webPath.endsWith('/') || !path.posix.extname(rel)) {
      return path.join(baseDir, rel, 'index.html');
    }
  }
  return path.join(baseDir, rel);
}

async function fetchWithTimeout(url) {
  const response = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  return response;
}

function sanitizeHtml(html) {
  if (!html.includes('<title>')) {
    throw new Error('HTML response missing <title>');
  }
  if (
    /<title>Just a moment/i.test(html) ||
    html.includes('cf-browser-verification') ||
    html.includes('challenge-platform/h/')
  ) {
    throw new Error('Blocked by Cloudflare challenge interstitial');
  }

  let cleaned = html.replace(
    /<script>\(function\(\)\{[\s\S]*?__CF\$cv\$params[\s\S]*?\}\)\(\);<\/script>/gi,
    ''
  );
  cleaned = cleaned.replace(
    /href=(["'])\/admin\/sponsors\/?\1/gi,
    `href="${ORIGIN_URL}/admin/sponsors/"`
  );
  return cleaned;
}

function extractHtmlPaths(html) {
  const found = [];
  const regex = /(?:href|src)=(["'])(\/[^"'#?\s]+)(?:[?#][^"']*)?\1/gi;
  let match;
  while ((match = regex.exec(html)) !== null) {
    const normalized = normalizeWebPath(match[2], '/');
    if (normalized && !isExcluded(normalized)) {
      found.push(normalized);
    }
  }
  return found;
}

function extractCssPaths(css, webPath) {
  const found = [];
  const regex = /url\(\s*(?:["'])?([^"')]+?)(?:["'])?\s*\)/gi;
  let match;
  while ((match = regex.exec(css)) !== null) {
    const target = match[1].trim();
    if (target.startsWith('data:') || /^https?:\/\//i.test(target)) continue;
    const normalized = normalizeWebPath(target, webPath);
    if (normalized && !isExcluded(normalized)) {
      found.push(normalized);
    }
  }
  return found;
}

function extractJsPaths(js, webPath) {
  const found = [];
  const regex = /\bfrom\s+["'](\.\/[^"']+|\/[^"']+)["']/g;
  let match;
  while ((match = regex.exec(js)) !== null) {
    const normalized = normalizeWebPath(match[1], webPath);
    if (normalized && !isExcluded(normalized)) {
      found.push(normalized);
    }
  }
  return found;
}

async function writeTargetFile(filePath, content) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, content);
}

async function collectFiles(dir, baseDir = dir, acc = {}) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await collectFiles(full, baseDir, acc);
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, full).split(path.sep).join('/');
      const buf = await fs.readFile(full);
      acc[rel] = crypto.createHash('sha256').update(buf).digest('hex');
    }
  }
  return acc;
}

async function fetchAndValidateSupporters() {
  const supportersRes = await fetchWithTimeout(`${ORIGIN_URL}/api/supporters`);
  if (supportersRes.status !== 200) {
    throw new Error(`Unexpected status ${supportersRes.status} for /api/supporters`);
  }
  const supportersData = await supportersRes.json();
  if (
    !supportersData ||
    typeof supportersData !== 'object' ||
    typeof supportersData.publishedAt !== 'string' ||
    !supportersData.publishedAt.trim() ||
    !Array.isArray(supportersData.supporters) ||
    supportersData.supporters.length === 0
  ) {
    throw new Error('Invalid /api/supporters payload');
  }
  for (const entry of supportersData.supporters) {
    if (
      !entry ||
      typeof entry.id !== 'string' ||
      typeof entry.displayName !== 'string' ||
      typeof entry.totalCents !== 'number'
    ) {
      throw new Error('Invalid supporter entry in /api/supporters');
    }
  }
  return {
    supportersData,
    supportersPayload: `${JSON.stringify(supportersData)}\n`,
  };
}

async function writeSupportersFiles(targetDir, supportersPayload) {
  await writeTargetFile(path.join(targetDir, 'api', 'supporters.json'), supportersPayload);
  await writeTargetFile(path.join(targetDir, 'api', 'supporters'), supportersPayload);
}

async function writeManifest(supportersData) {
  const hashes = await collectFiles(DIST_DIR);
  const sortedFiles = {};
  for (const key of Object.keys(hashes).sort()) {
    sortedFiles[key] = hashes[key];
  }

  const manifest = {
    origin: ORIGIN_URL,
    publishedAt: supportersData.publishedAt,
    supporterCount: supportersData.supporters.length,
    files: sortedFiles,
  };
  await fs.writeFile(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
}

async function runFullCrawl() {
  await fs.rm(TMP_DIR, { recursive: true, force: true });
  await fs.mkdir(TMP_DIR, { recursive: true });

  const queue = [...SEED_ROUTES];
  const queued = new Set(SEED_ROUTES);
  const fetchedHtmlRoutes = new Set();
  let pageCount = 0;
  let assetCount = 0;

  while (queue.length > 0) {
    if (queued.size > MAX_PATHS) {
      throw new Error(`Crawl exceeded safety cap of ${MAX_PATHS} paths`);
    }
    const webPath = queue.shift();
    if (isExcluded(webPath)) continue;

    const url = `${ORIGIN_URL}${webPath}`;
    const res = await fetchWithTimeout(url);
    if (res.status !== 200) {
      throw new Error(`Unexpected status ${res.status} for ${webPath}`);
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length === 0) {
      throw new Error(`Empty response body for ${webPath}`);
    }

    if (contentType.includes('text/html')) {
      const rawHtml = buffer.toString('utf8');
      const cleanedHtml = sanitizeHtml(rawHtml);
      for (const nextPath of extractHtmlPaths(cleanedHtml)) {
        if (!queued.has(nextPath)) {
          queued.add(nextPath);
          queue.push(nextPath);
        }
      }
      const rewrittenHtml = cleanedHtml.replace(
        /((?:href|src)=["']\/[^"'#?]+)\.mjs([?#][^"']*)?(["'])/gi,
        '$1.js$2$3'
      );
      const diskPath = resolveDiskPath(TMP_DIR, webPath, true);
      await writeTargetFile(diskPath, rewrittenHtml);
      fetchedHtmlRoutes.add(webPath);
      pageCount += 1;
    } else {
      const ext = path.posix.extname(webPath).toLowerCase();
      if (ext === '.css') {
        const cssText = buffer.toString('utf8');
        for (const nextPath of extractCssPaths(cssText, webPath)) {
          if (!queued.has(nextPath)) {
            queued.add(nextPath);
            queue.push(nextPath);
          }
        }
      } else if (ext === '.js' || ext === '.mjs') {
        let jsText = buffer.toString('utf8');
        for (const nextPath of extractJsPaths(jsText, webPath)) {
          if (!queued.has(nextPath)) {
            queued.add(nextPath);
            queue.push(nextPath);
          }
        }
        jsText = jsText.replace(
          /(\bfrom\s+["'](?:\.\/|\.\.\/|\/)[^"'#?]+)\.mjs(["'])/g,
          '$1.js$2'
        );
        if (webPath === '/app.mjs') {
          jsText = jsText.replace(
            /fetch\((["'])\/api\/supporters\1/g,
            'fetch($1/api/supporters.json$1'
          );
        }
        const diskPath = resolveDiskPath(TMP_DIR, mirrorWebPath(webPath), false);
        await writeTargetFile(diskPath, jsText);
        assetCount += 1;
        continue;
      }
      const diskPath = resolveDiskPath(TMP_DIR, webPath, false);
      await writeTargetFile(diskPath, buffer);
      assetCount += 1;
    }
  }

  for (const seed of SEED_ROUTES) {
    if (!fetchedHtmlRoutes.has(seed)) {
      throw new Error(`Missing required seed HTML route: ${seed}`);
    }
  }

  const { supportersData, supportersPayload } = await fetchAndValidateSupporters();
  await writeSupportersFiles(TMP_DIR, supportersPayload);

  await fs.rm(DIST_DIR, { recursive: true, force: true });
  await fs.rename(TMP_DIR, DIST_DIR);
  await writeManifest(supportersData);

  console.log(
    `Synced ${pageCount} HTML pages, ${assetCount} assets, ${supportersData.supporters.length} supporters (publishedAt=${supportersData.publishedAt}).`
  );
}

async function syncSupportersOnly() {
  const stat = await fs.stat(DIST_DIR).catch(() => null);
  if (!stat || !stat.isDirectory()) {
    throw new Error('dist/ directory does not exist; run `node scripts/sync.mjs --full` first.');
  }
  const { supportersData, supportersPayload } = await fetchAndValidateSupporters();
  await writeSupportersFiles(DIST_DIR, supportersPayload);
  await writeManifest(supportersData);
  console.log(
    `Synced supporters only: ${supportersData.supporters.length} supporters (publishedAt=${supportersData.publishedAt}).`
  );
}

async function main() {
  const fullCrawl = process.argv.includes('--full');
  if (fullCrawl) {
    await runFullCrawl();
  } else {
    await syncSupportersOnly();
  }
}

main().catch(async (error) => {
  await fs.rm(TMP_DIR, { recursive: true, force: true }).catch(() => {});
  console.error(error?.stack || String(error));
  process.exit(1);
});

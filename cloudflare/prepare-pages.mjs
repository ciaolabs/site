import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const pagesOrigin = 'https://ciaobang.pages.dev';
const initialPagesDeployment = 'https://c054e759.ciaobang.pages.dev';
const cdnOrigin = 'https://cdn.ciaobang.com';
const output = new URL('../dist/', import.meta.url);
const cdnAssets = /https:\/\/cdn\.ciaobang\.com\/[^"'<>`);,]*?\.(?:png|jpe?g|svg|webp|gif|ico)(?![a-z0-9])/gi;
const textTypes = new Set(['.html', '.css', '.js', '.xml', '.txt']);
const correctedPaths = {
  'image/companies/mirovvvvvv.svg': 'image/companies/miro.svg',
  'image/work/figma-2.jpg': 'image/work/Figma-2.jpg',
};

function assetPath(reference) {
  const asset = decodeURIComponent(new URL(reference).pathname.slice(1));
  if (asset.includes('\\') || asset.split('/').includes('..')) {
    throw new Error(`Invalid CDN asset path: ${asset}`);
  }
  return correctedPaths[asset] ?? asset;
}

function publicPath(asset) {
  return `/cdn-assets/${asset.split('/').map(encodeURIComponent).join('/')}`;
}

async function copyAsset(asset) {
  const path = publicPath(asset);
  const original = `${cdnOrigin}${path.slice('/cdn-assets'.length)}`;
  // Both production and the initial deployment retain copies independent of the CDN.
  for (const url of [`${pagesOrigin}${path}`, `${initialPagesDeployment}${path}`, original]) {
    const response = await fetch(url, { signal: AbortSignal.timeout(10_000), redirect: 'error' })
      .catch(() => undefined);
    if (!response?.ok || !response.headers.get('content-type')?.startsWith('image/')) {
      if (response?.body) await response.body.cancel();
      continue;
    }
    const target = new URL(path.slice(1), output);
    await mkdir(new URL('./', target), { recursive: true });
    await writeFile(target, Buffer.from(await response.arrayBuffer()));
    return;
  }
  throw new Error(`Unable to retrieve ${asset} from Pages or the original CDN`);
}

const paths = await readdir(output, { recursive: true, withFileTypes: true });
const documents = new Map();
const assets = new Set();
for (const path of paths) {
  if (!path.isFile() || !textTypes.has(extname(path.name))) continue;
  const file = join(path.parentPath, path.name);
  const text = await readFile(file, 'utf8');
  for (const match of text.matchAll(cdnAssets)) assets.add(assetPath(match[0]));
  documents.set(file, text);
}

const queue = [...assets];
await Promise.all(Array.from({ length: 10 }, async () => {
  for (let asset = queue.pop(); asset; asset = queue.pop()) await copyAsset(asset);
}));

for (const [file, text] of documents) {
  const result = text
    .replace(cdnAssets, (reference) => publicPath(assetPath(reference)))
    .replace(/<link\s+rel="preconnect"\s+href="https:\/\/cdn\.ciaobang\.com"\s*\/?>/g, '')
    .replace(/https:\/\/(?:www\.)?ciaobang\.com(?=[/?#"\s<]|$)/g, pagesOrigin)
    .replaceAll('https://platform.ciaobang.com', 'https://platform.ciaobang.pages.dev')
    .replace(/src="\/(?:image\/)?ciao-placeholder\.jpg"/g, 'src="/cdn-assets/image/ciao-placeholder.png"')
    .replaceAll('content="/cdn-assets/', `content="${pagesOrigin}/cdn-assets/`);
  if (text !== result) await writeFile(file, result);
}

console.log(`Prepared Pages output with ${assets.size} locally hosted CDN assets.`);

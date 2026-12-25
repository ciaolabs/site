import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import Beasties from 'beasties';

const dist = new URL('../dist/', import.meta.url);
const home = new URL('index.html', dist);
const html = await readFile(home, 'utf8');
const beasties = new Beasties({
  path: fileURLToPath(dist),
  preload: 'media',
  reduceInlineStyles: false,
  mergeStylesheets: false,
  // Keep the original stylesheet for runtime classes and Swup destinations.
  pruneSource: false,
  allowRules: [/\.c--burger-a--is-active/, /body\.nav-active/],
});
const optimized = await beasties.process(html);
if (!optimized.includes('media="print"') || !optimized.includes('<noscript><link')) {
  throw new Error('Expected deferred styles and a no-script fallback on the homepage');
}
// Only replace the head. Swup and the frozen animation code consume the
// original body, including inline SVG, whitespace and template attributes.
await writeFile(home, optimized.slice(0, optimized.indexOf('</head>')) +
  html.slice(html.indexOf('</head>')));

// Assembles the static site into _site/: the app from site/, the shared
// maths from lib/, and the stored history from data/.
// Usage: node scripts/build-site.mjs

import { cp, rm, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = `${ROOT}_site`;

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
await cp(`${ROOT}site`, OUT, { recursive: true });
await cp(`${ROOT}lib`, `${OUT}/lib`, { recursive: true });
await cp(`${ROOT}data`, `${OUT}/data`, { recursive: true });
await cp(`${ROOT}accounts.json`, `${OUT}/accounts.json`);
await cp(`${ROOT}pets.json`, `${OUT}/pets.json`);
// Version stamp on the page's stylesheet and scripts, so browsers and phones
// fetch the new copies after every deploy instead of a cached old one.
const v = Date.now().toString(36);
for (const page of ['index.html', 'map.html']) {
  const file = `${OUT}/${page}`;
  const html = (await readFile(file, 'utf8')).replace(/(href|src)="((?:styles\.css|js\/[\w-]+\.js|vendor\/leaflet\/leaflet\.(?:js|css)))"/g, `$1="$2?v=${v}"`);
  await writeFile(file, html);
}
console.log('Built _site/');

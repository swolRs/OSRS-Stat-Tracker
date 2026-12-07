// Assembles the static site into _site/: the app from site/, the shared
// maths from lib/, and the stored history from data/.
// Usage: node scripts/build-site.mjs

import { cp, rm, mkdir } from 'node:fs/promises';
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
console.log('Built _site/');

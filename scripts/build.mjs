// Builds the static site for Netlify: public/ + shared/ -> dist/
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
fs.rmSync(DIST, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'public'), DIST, { recursive: true });
fs.cpSync(path.join(ROOT, 'shared'), path.join(DIST, 'shared'), { recursive: true });
console.log('Built dist/');

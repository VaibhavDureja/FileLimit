import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';

const source = new URL('../node_modules/pdfjs-dist/', import.meta.url);
const destination = new URL('../public/pdf-assets/', import.meta.url);
await mkdir(destination, { recursive: true });
await cp(new URL('../LICENSE', import.meta.url), new URL('APPLICATION-LICENSE.txt', destination));
await Promise.all(['LICENSE', 'cmaps', 'standard_fonts', 'wasm', 'iccs'].map(name =>
  cp(new URL(name, source), new URL(name, destination), { recursive: true })
));

const licenses = [
  ['PDF.js', 'pdfjs-dist/LICENSE'],
  ['pdf-lib', 'pdf-lib/LICENSE.md'],
  ['pdf-lib standard fonts', '@pdf-lib/standard-fonts/LICENSE.md'],
  ['pdf-lib UPNG', '@pdf-lib/upng/LICENSE'],
  ['pako', 'pako/LICENSE'],
  ['tslib', 'tslib/LICENSE.txt'],
];
const notices = await Promise.all(licenses.map(async ([name, path]) =>
  name + '\n\n' + await readFile(new URL('../node_modules/' + path, import.meta.url), 'utf8')
));
await writeFile(new URL('THIRD-PARTY-NOTICES.txt', destination), notices.join('\n\n'));

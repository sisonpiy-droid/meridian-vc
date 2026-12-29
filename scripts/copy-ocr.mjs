// Serve the text reader from our own site, so checking a file never calls another company's server.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const out = 'public/ocr';
fs.mkdirSync(out, { recursive: true });
const from = (pkg, file) => path.join(path.dirname(require.resolve(`${pkg}/package.json`)), file);
fs.copyFileSync(from('tesseract.js', 'dist/worker.min.js'), `${out}/worker.min.js`);
const core = path.dirname(require.resolve('tesseract.js-core/package.json'));
for (const f of fs.readdirSync(core)) if (/lstm.*\.wasm\.js$/.test(f)) fs.copyFileSync(path.join(core, f), `${out}/${f}`);
const data = ['4.0.0_best_int/eng.traineddata.gz', '4.0.0/eng.traineddata.gz'].map((f) => from('@tesseract.js-data/eng', f)).find((f) => fs.existsSync(f));
fs.copyFileSync(data, `${out}/eng.traineddata.gz`);

/**
 * Copiază din `pdfjs-dist` în `public/pdfjs/<versiune>/` fișierele pe care
 * previzualizarea contractului le cere la rulare: worker-ul și decodoarele.
 * Fără `wasm/`, paginile scanate (JBIG2, JPEG 2000) pot apărea goale.
 * Rulează singur înainte de `npm run dev` și `npm run build`.
 */
import { cpSync, readFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const from = `${root}node_modules/pdfjs-dist`;
const { version } = JSON.parse(readFileSync(`${from}/package.json`, "utf8"));
const to = `${root}public/pdfjs`;

rmSync(to, { recursive: true, force: true });
cpSync(`${from}/legacy/build/pdf.worker.min.mjs`, `${to}/${version}/pdf.worker.min.js`); // .js: orice host îl servește ca JavaScript
for (const dir of ["wasm", "cmaps", "standard_fonts", "iccs"]) cpSync(`${from}/${dir}`, `${to}/${version}/${dir}`, { recursive: true });

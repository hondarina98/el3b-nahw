/**
 * Renders every page of the seven design PDF files in `design files/` to PNG
 * using pdfjs-dist + @napi-rs/canvas (Poppler pdftoppm was not present on PATH).
 * Output: docs/pdf-previews/<slug>-p<page>.png + docs/pdf-previews/manifest.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createCanvas } from '@napi-rs/canvas';

const srcDir = path.resolve('design files');
const outDir = path.resolve('docs/pdf-previews');
fs.mkdirSync(outDir, { recursive: true });

const files = fs
  .readdirSync(srcDir)
  .filter((f) => f.toLowerCase().endsWith('.pdf'))
  .sort();

const manifest = [];
const scale = 1.5;

for (const file of files) {
  const full = path.join(srcDir, file);
  const base = file.replace(/\.pdf$/i, '').replace(/\s+/g, '-').replace(/[^\p{L}\p{N}_-]/gu, '');
  const data = new Uint8Array(fs.readFileSync(full));
  try {
    const doc = await getDocument({ data, useSystemFonts: true, disableFontFace: true }).promise;
    const entry = { file, pages: doc.numPages, previews: [] };
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const viewport = page.getViewport({ scale });
      const width = Math.ceil(viewport.width);
      const height = Math.ceil(viewport.height);
      const canvas = createCanvas(width, height);
      const ctx = canvas.getContext('2d');
      // White paper background so transparent PDF pages remain readable.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      const outName = `${base}-p${p}.png`;
      fs.writeFileSync(path.join(outDir, outName), canvas.toBuffer('image/png'));
      entry.previews.push({ page: p, width, height, file: outName });
      console.log(`${file} p${p}: ${width}x${height} -> ${outName}`);
    }
    manifest.push(entry);
  } catch (err) {
    console.error(`FAILED ${file}:`, err?.message || err);
    manifest.push({ file, error: String(err?.message || err) });
  }
}

fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log('DONE', JSON.stringify(manifest.map((m) => ({ file: m.file, pages: m.pages, error: m.error })), null, 2));

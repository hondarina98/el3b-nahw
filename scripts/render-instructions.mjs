import fs from 'node:fs';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createCanvas } from '@napi-rs/canvas';
const jobs = [
  ['اللعبة 2.pdf', [2, 3]],
  ['اللعبة1.pdf', [2, 3, 4, 5]],
];
const outDir = path.resolve('docs/pdf-previews');
fs.mkdirSync(outDir, { recursive: true });
for (const [file, pages] of jobs) {
  const data = new Uint8Array(fs.readFileSync(path.resolve('design files', file)));
  const doc = await getDocument({ data, useSystemFonts: true, disableFontFace: true }).promise;
  for (const p of pages) {
    const page = await doc.getPage(p);
    const viewport = page.getViewport({ scale: 4 });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    const out = `${file.replace(/\.pdf$/i, '').replace(/\s+/g, '-')}-p${p}@4x.png`;
    fs.writeFileSync(path.join(outDir, out), canvas.toBuffer('image/png'));
    console.log(out, canvas.width, canvas.height);
  }
}

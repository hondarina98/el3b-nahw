/**
 * Extracts the 5x5 card grid from each page of "مونتاج كروت ألعب نحو.pdf"
 * (rendered at 1425x2105 per page) into individual official front-card images.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const srcDir = path.resolve('docs/pdf-previews');
const outDir = path.resolve('public/assets/cards/official');
fs.mkdirSync(outDir, { recursive: true });

const pageFiles = [
  ['p1', 'مونتاج-كروت-ألعب-نحو-p1.png'],
  ['p2', 'مونتاج-كروت-ألعب-نحو-p2.png'],
  ['p3', 'مونتاج-كروت-ألعب-نحو-p3.png'],
  ['p4', 'مونتاج-كروت-ألعب-نحو-p4.png'],
  ['p5', 'مونتاج-كروت-ألعب-نحو-p5.png'],
];

const meta = [];
for (const [pageId, file] of pageFiles) {
  const img = await loadImage(path.join(srcDir, file));
  const cols = 5;
  const rows = 5;
  const cw = img.width / cols;
  const ch = img.height / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      // Crop to the printed card frame (trim the doodle margin around each tile).
      const insetLeft = Math.round(cw * 0.082);
      const insetTop = Math.round(ch * 0.052);
      const sx = Math.round(c * cw) + insetLeft;
      const sy = Math.round(r * ch) + insetTop;
      const sw = Math.round(cw * 0.842);
      const sh = Math.round(ch * 0.854);
      const canvas = createCanvas(sw, sh);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      const name = `official-${pageId}-r${r + 1}c${c + 1}.jpg`;
      fs.writeFileSync(path.join(outDir, name), await canvas.encode('jpeg', 88));
      meta.push({ page: pageId, row: r + 1, col: c + 1, file: name, width: sw, height: sh });
    }
  }
}
fs.writeFileSync(path.join(outDir, 'extraction.json'), JSON.stringify(meta, null, 2));
console.log('Extracted', meta.length, 'tiles');

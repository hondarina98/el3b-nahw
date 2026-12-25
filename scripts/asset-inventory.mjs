import fs from 'node:fs';
import path from 'node:path';
import { loadImage } from '@napi-rs/canvas';

const root = process.cwd();
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'docs/pdf-previews/manifest.json'), 'utf8'));
const bytes = (p) => fs.statSync(p).size;

async function imageInfo(rel) {
  const abs = path.join(root, rel);
  const img = await loadImage(abs);
  return { path: rel, width: img.width, height: img.height, bytes: bytes(abs) };
}

const files = [];
async function walk(dir) {
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) await walk(rel);
    else files.push(rel);
  }
}
for (const dir of ['public/assets/brand', 'public/assets/cards', 'public/assets/characters']) {
  await walk(dir);
}

const images = [];
for (const rel of files.sort()) {
  if (/\.(png|jpe?g)$/i.test(rel)) {
    const info = await imageInfo(rel);
    images.push(info);
  } else if (/\.svg$/i.test(rel)) {
    const text = fs.readFileSync(path.join(root, rel), 'utf8');
    const viewBox = text.match(/viewBox="([^"]+)"/)?.[1] || null;
    images.push({ path: rel, svg: true, viewBox, bytes: bytes(rel) });
  }
}

const designFiles = fs
  .readdirSync(path.join(root, 'design files'), { withFileTypes: true })
  .filter((e) => e.isFile())
  .map((e) => ({ name: e.name, bytes: fs.statSync(path.join(root, 'design files', e.name)).size }));

const sourcePages = fs
  .readdirSync(path.join(root, 'some pages source'), { withFileTypes: true })
  .filter((e) => e.isFile())
  .map((e) => ({ name: e.name, bytes: fs.statSync(path.join(root, 'some pages source', e.name)).size }));

const out = {
  generatedAt: new Date().toISOString(),
  pdfs: manifest.map((m) => ({ file: m.file, pages: m.pages, previewCount: m.previews.length })),
  totalPdfPages: manifest.reduce((s, m) => s + m.pages, 0),
  images,
  designFiles,
  sourcePages,
  helperPdfs: fs
    .readdirSync(path.join(root, 'docs/pdf-previews'), { withFileTypes: true })
    .filter((e) => e.isFile() && /\.pdf$/i.test(e.name))
    .map((e) => e.name),
};
fs.writeFileSync(path.join(root, 'docs/asset-inventory.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify({ pdfs: out.pdfs, totalPdfPages: out.totalPdfPages, imageCount: images.length, images: images.filter((i) => !i.path.includes('/official/')), officialTiles: images.filter((i) => i.path.includes('/official/')).length }, null, 2));

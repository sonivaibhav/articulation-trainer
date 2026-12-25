// Draws the app icons from one SVG, so the logo is defined in a single place.
// Run with: npm run icons
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const ACCENT = "#6f5cf5";
const ACCENT_DEEP = "#5b47f5";

/**
 * The mark is an inverted pyramid: three bars, longest first.
 * @param {number} size   Width and height in pixels.
 * @param {number} radius Corner radius as a share of the size. 0 gives a full-bleed square.
 * @param {number} scale  Size of the bars relative to the canvas. Maskable icons need a smaller mark.
 */
function svg(size, radius, scale) {
  const unit = (size * scale) / 32;
  const offset = (size - 32 * unit) / 2;
  const bar = (x, y, w, opacity) =>
    `<rect x="${offset + x * unit}" y="${offset + y * unit}" width="${w * unit}" height="${3.6 * unit}" rx="${1.8 * unit}" fill="#fff" opacity="${opacity}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#8b7cff"/>
      <stop offset="0.55" stop-color="${ACCENT}"/>
      <stop offset="1" stop-color="${ACCENT_DEEP}"/>
    </linearGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${size * radius}" fill="url(#g)"/>
  ${bar(6, 8.5, 20, 1)}
  ${bar(6, 14.2, 13.5, 0.84)}
  ${bar(6, 19.9, 7.5, 0.66)}
</svg>`;
}

const targets = [
  // Browser tab and general use: rounded corners baked in.
  { file: "src/app/icon.png", size: 256, radius: 0.28, scale: 1 },
  // iOS rounds the corners itself, so this one is a full square.
  { file: "src/app/apple-icon.png", size: 180, radius: 0, scale: 0.86 },
  { file: "public/icons/icon-192.png", size: 192, radius: 0.28, scale: 1 },
  { file: "public/icons/icon-512.png", size: 512, radius: 0.28, scale: 1 },
  // Android crops maskable icons to a circle or squircle: keep the mark inside the safe zone.
  { file: "public/icons/maskable-512.png", size: 512, radius: 0, scale: 0.7 },
];

for (const target of targets) {
  const path = join(root, target.file);
  await mkdir(dirname(path), { recursive: true });
  await sharp(Buffer.from(svg(target.size, target.radius, target.scale))).png().toFile(path);
  console.log(`wrote ${target.file}`);
}

await writeFile(join(root, "public/icons/icon.svg"), svg(512, 0.28, 1));
console.log("wrote public/icons/icon.svg");

// Renders the app icon set from one SVG mark: `node scripts/make-icons.mjs`.
// Uses `sharp` from the repository root's node_modules (run `npm install` there first).
import { fileURLToPath } from "node:url";

import sharp from "sharp";

const OUT = fileURLToPath(new URL("../assets/images/", import.meta.url));
const INK = "#171717";

// A tick over three bars (tasks, health, money), drawn in a 1024 box. `scale` shrinks it about the centre.
const mark = (scale, bars = ["#34d399", "#60a5fa", "#fbbf24"], tick = "#ffffff") => `
  <g transform="translate(512 512) scale(${scale}) translate(-512 -512)">
    <path d="M232 430 L424 612 L792 244" fill="none" stroke="${tick}" stroke-width="104" stroke-linecap="round" stroke-linejoin="round"/>
    ${bars.map((fill, i) => `<rect x="${232 + i * 200}" y="728" width="160" height="72" rx="36" fill="${fill}"/>`).join("")}
  </g>`;

async function render(file, size, body, background) {
  const bg = background ? `<rect width="1024" height="1024" fill="${background}"/>` : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">${bg}${body}</svg>`;
  await sharp(Buffer.from(svg)).png().toFile(OUT + file);
  console.log(`${file} ${size}x${size}`);
}

const white = ["#ffffff", "#ffffff", "#ffffff"];

await render("icon.png", 1024, mark(1), INK);
// Adaptive icons are cropped by the launcher, so the mark stays inside the central two thirds.
await render("android-icon-foreground.png", 512, mark(0.7));
await render("android-icon-background.png", 512, "", INK);
// Also the notification icon: white on transparent.
await render("android-icon-monochrome.png", 432, mark(0.7, white));
await render("splash-icon.png", 288, mark(1));
await render("favicon.png", 48, mark(1), INK);
